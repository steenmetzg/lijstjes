import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { LISTS_KEY } from './lists'
import { LAATSTE_VERSIE_KEY } from './newVersion'
import { RELEASE_TEKSTEN } from './releaseTekst'
import { list, rememberFirstList, storeLists } from './test/helpers'
import pkg from '../package.json'

vi.mock('./folderStore', () => ({
  loadStoredFolder: async () => null,
  storeFolder: async () => {},
}))

const VERSIE = pkg.version

function melding() {
  return screen.queryByRole('region', { name: 'Nieuwe versie' })
}

describe('AC40: melding na een nieuwe versie', () => {
  it('toont titel met versienummer en de tekst met het icoon, en blijft weg na sluiten', () => {
    localStorage.setItem(LAATSTE_VERSIE_KEY, '1.6.2')
    const { unmount } = render(<App />)
    expect(melding()).toHaveTextContent(`Nieuwe versie geïnstalleerd (v${VERSIE})`)
    // De tekst van release 1.9 heeft het icoon van de schuifjes.
    expect(screen.getAllByRole('img', { name: 'schuifjes' }).length).toBeGreaterThan(0)
    expect(melding()).not.toHaveTextContent('[')
    fireEvent.click(screen.getByRole('button', { name: 'Melding nieuwe versie sluiten' }))
    expect(melding()).toBeNull()
    expect(localStorage.getItem(LAATSTE_VERSIE_KEY)).toBe(VERSIE)
    unmount()
    render(<App />)
    expect(melding()).toBeNull()
  })

  it('komt terug als je de app sluit zonder de melding te sluiten, ook op een lijstje', () => {
    localStorage.setItem(LAATSTE_VERSIE_KEY, '1.6.2')
    rememberFirstList()
    const { unmount } = render(<App />)
    expect(melding()).not.toBeNull()
    unmount()
    render(<App />)
    expect(melding()).not.toBeNull()
  })

  it('verschijnt ook bij wie de app al gebruikte voordat er een melding was', () => {
    storeLists([list('l1', 'AH', ['melk'])])
    render(<App />)
    expect(melding()).not.toBeNull()
  })
})

describe('AC41: geen melding bij een nieuwe installatie', () => {
  it('toont niets de eerste keer en ook niet daarna', () => {
    const { unmount } = render(<App />)
    expect(melding()).toBeNull()
    expect(localStorage.getItem(LAATSTE_VERSIE_KEY)).toBe(VERSIE)
    unmount()
    // Ook nadat de app intussen lijstjes heeft bewaard.
    expect(localStorage.getItem(LISTS_KEY)).not.toBeNull()
    render(<App />)
    expect(melding()).toBeNull()
  })
})

describe('AC42: releasetekst per release, en eventueel per versie', () => {
  const release = VERSIE.split('.').slice(0, 2).join('.')

  it('heeft een (eventueel lege) tekst voor de huidige release', () => {
    expect(RELEASE_TEKSTEN.releases).toHaveProperty([release])
  })

  it('toont bij overgeslagen releases de teksten van elke release, de nieuwste eerst, met Nieuw in', () => {
    localStorage.setItem(LAATSTE_VERSIE_KEY, '1.8.6')
    render(<App />)
    const kopjes = within(melding()!)
      .getAllByRole('heading')
      .map((h) => h.textContent)
    expect(kopjes.indexOf('Nieuw in 1.10')).toBeLessThan(kopjes.indexOf('Nieuw in 1.9'))
    expect(kopjes).not.toContain('Nieuw in 1.8')
    expect(melding()).toHaveTextContent(RELEASE_TEKSTEN.releases['1.10'])
  })

  it('toont de extra tekst van een versie alleen bij die versie, ook als je de release al zag', () => {
    const oud = { ...RELEASE_TEKSTEN.versies }
    RELEASE_TEKSTEN.versies = { ...oud, [VERSIE]: 'Een extra tekst.' }
    // Een eerdere versie van dezelfde release (bij x.y.0 de vorige release).
    localStorage.setItem(LAATSTE_VERSIE_KEY, VERSIE.endsWith('.0') ? '1.10.2' : `${release}.0`)
    render(<App />)
    expect(melding()).toHaveTextContent('Een extra tekst.')
    RELEASE_TEKSTEN.versies = oud
  })

  it('geeft geen melding als er voor de release en de versie geen tekst is', () => {
    localStorage.setItem(LAATSTE_VERSIE_KEY, `${release}.0`)
    const oud = RELEASE_TEKSTEN.releases[release]
    const oudeVersies = RELEASE_TEKSTEN.versies
    RELEASE_TEKSTEN.releases[release] = ''
    RELEASE_TEKSTEN.versies = {}
    render(<App />)
    expect(melding()).toBeNull()
    expect(localStorage.getItem(LAATSTE_VERSIE_KEY)).toBe(VERSIE)
    RELEASE_TEKSTEN.releases[release] = oud
    RELEASE_TEKSTEN.versies = oudeVersies
  })
})

describe('AC46: welkom bij de allereerste keer openen', () => {
  function welkom() {
    return screen.queryByRole('region', { name: 'Welkom' })
  }

  it('toont het welkom met het i-icoontje tot je het sluit, en daarna nooit meer', () => {
    localStorage.clear()
    const { unmount } = render(<App />)
    expect(welkom()).toHaveTextContent('Welkom bij Lijstjes!')
    expect(welkom()).toHaveTextContent('Hou eenvoudig verschillende lijstjes op je telefoon bij.')
    // Het i-icoontje in de tekst opent de informatie.
    expect(within(welkom()!).getByRole('button', { name: 'Helptekst openen' })).toBeInTheDocument()
    expect(melding()).toBeNull()
    unmount()
    // Niet gesloten: de volgende keer staat het er weer.
    const tweede = render(<App />)
    expect(welkom()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Welkom sluiten' }))
    expect(welkom()).toBeNull()
    tweede.unmount()
    render(<App />)
    expect(welkom()).toBeNull()
  })

  it('het i-icoontje in het welkom opent de informatie', () => {
    localStorage.clear()
    render(<App />)
    fireEvent.click(within(welkom()!).getByRole('button', { name: 'Helptekst openen' }))
    expect(screen.getByRole('heading', { name: 'Over Lijstjes' })).toBeInTheDocument()
  })

  it('toont geen welkom aan wie de app al gebruikte', () => {
    rememberFirstList()
    render(<App />)
    expect(welkom()).toBeNull()
  })
})
