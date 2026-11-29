import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createBackup, parseBackup } from './backup'
import { KENMERKEN_KEY, loadLijstjes } from './lists'
import { list, storeLists } from './test/helpers'

vi.mock('./folderStore', () => ({
  loadStoredFolder: async () => null,
  storeFolder: async () => {},
}))

/** Een nagemaakte Screen Wake Lock API die bijhoudt hoeveel wake locks er vastgehouden worden. */
function nepWakeLock() {
  const locks: { released: boolean; release: () => Promise<void> }[] = []
  const request = vi.fn(async () => {
    const lock = {
      released: false,
      release: async () => {
        lock.released = true
      },
    }
    locks.push(lock)
    return lock
  })
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  return { request, vast: () => locks.filter((l) => !l.released).length, locks }
}

function zichtbaar(ja: boolean) {
  Object.defineProperty(document, 'visibilityState', { value: ja ? 'visible' : 'hidden', configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
  delete (navigator as { wakeLock?: unknown }).wakeLock
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
})

async function openInstellen(user: ReturnType<typeof userEvent.setup>, naam: string) {
  await user.click(screen.getByRole('button', { name: `Naam en kenmerken van ${naam}` }))
  return screen.getByRole('region', { name: 'Lijstje aanpassen' })
}

describe('AC59: scherm aan houden per lijstje', () => {
  it('staat standaard uit; aan houdt het scherm aan zolang het lijstje open is', async () => {
    const wl = nepWakeLock()
    storeLists([list('a', 'AH', ['melk']), list('b', 'Klussen', ['schuur'])], 'a')
    const user = userEvent.setup()
    render(<App />)

    let box = await openInstellen(user, 'AH')
    const knop = within(box).getByRole('switch', { name: 'Scherm aan houden' })
    expect(knop).not.toBeChecked()
    expect(knop).toBeEnabled()
    expect(within(box).getByText(/Het scherm gaat niet uit zolang dit lijstje open is/)).toBeInTheDocument()
    expect(wl.request).not.toHaveBeenCalled()

    await user.click(knop)
    // Pas na Bewaren.
    expect(wl.request).not.toHaveBeenCalled()
    await user.click(within(box).getByRole('button', { name: 'Bewaren' }))
    expect(wl.request).toHaveBeenCalledWith('screen')
    expect(wl.vast()).toBe(1)
    expect(JSON.parse(localStorage.getItem(KENMERKEN_KEY)!).lijstjes.a.schermAan).toBe(true)
    expect(loadLijstjes().find((l) => l.id === 'a')?.schermAan).toBe(true)

    // Uit beeld laat de telefoon hem los; terug in beeld vraagt Lijstjes hem opnieuw.
    wl.locks[0].released = true
    await act(async () => zichtbaar(false))
    expect(wl.request).toHaveBeenCalledTimes(1)
    await act(async () => zichtbaar(true))
    expect(wl.request).toHaveBeenCalledTimes(2)
    expect(wl.vast()).toBe(1)

    // Terug naar Mijn lijstjes: losgelaten. Een ander lijstje (schakelaar uit) vraagt hem niet.
    await user.click(screen.getByRole('button', { name: 'Terug naar Mijn lijstjes' }))
    expect(wl.vast()).toBe(0)
    await user.click(screen.getByRole('button', { name: /^Klussen,/ }))
    expect(wl.request).toHaveBeenCalledTimes(2)

    // Weer uitzetten.
    await user.click(screen.getByRole('button', { name: 'Terug naar Mijn lijstjes' }))
    await user.click(screen.getByRole('button', { name: /^AH,/ }))
    expect(wl.vast()).toBe(1)
    box = await openInstellen(user, 'AH')
    expect(within(box).getByRole('switch', { name: 'Scherm aan houden' })).toBeChecked()
    await user.click(within(box).getByRole('switch', { name: 'Scherm aan houden' }))
    await user.click(within(box).getByRole('button', { name: 'Bewaren' }))
    expect(wl.vast()).toBe(0)
    expect(JSON.parse(localStorage.getItem(KENMERKEN_KEY)!).lijstjes.a.schermAan).toBeUndefined()
  })

  it('zonder Screen Wake Lock is de schakelaar uit en grijs, met uitleg', async () => {
    storeLists([list('a', 'AH', ['melk'])], 'a')
    const user = userEvent.setup()
    render(<App />)
    const box = await openInstellen(user, 'AH')
    expect(within(box).getByRole('switch', { name: 'Scherm aan houden' })).toBeDisabled()
    expect(within(box).getByText('Dit kan niet op dit toestel of in deze browser.')).toBeInTheDocument()
  })

  it('gaat mee in de backup', () => {
    const l = { ...list('a', 'AH', ['melk']), schermAan: true as const }
    const terug = parseBackup(createBackup([l], 'a', new Date()))
    expect(terug.lijstjes[0].schermAan).toBe(true)
  })
})
