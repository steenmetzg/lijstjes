// Automatische backup (F55, AC60 t/m AC62).

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { backupNodig, laatsteTekst, loadAuto as loadAutoBasis, vingerafdruk as vingerafdrukBasis } from 'pwa-basis'
import { backupConfig } from './backup'
import type { Lijstje } from './lists'
import { zetMap } from './test/indexedDb'
import { list, storeLists } from './test/helpers'

// De sleutels die pwa-basis gebruikt; precies dezelfde als in Lijstjes 1.10, zodat de instelling blijft staan.
const AUTO_KEY = 'lijstjes-autobackup'
const DRIVE_TOKEN_KEY = 'lijstjes-drive-token'
const loadAuto = () => loadAutoBasis(backupConfig([], ''))
/** De vingerafdruk van de lijstjes, zoals de automatische backup hem onthoudt (zonder huidig lijstje). */
const vingerafdruk = (l: Lijstje[], huidig = '') => vingerafdrukBasis(backupConfig(l, huidig).maak(new Date(0)))

function fakeFolder(name: string, permission = 'granted') {
  const files: Record<string, string> = {}
  return {
    files,
    handle: {
      name,
      queryPermission: async () => permission,
      requestPermission: async () => permission,
      getFileHandle: async (fileName: string) => ({
        createWritable: async () => ({
          write: async (text: string) => {
            files[fileName] = text
          },
          close: async () => {},
        }),
      }),
    },
  }
}

/** Het venster van Google, nagebootst: geeft een token (of weigert) en onthoudt met welk recht en welke prompt. */
const gis = vi.hoisted(() => ({
  geef: true,
  vragen: [] as { scope: string; prompt?: string }[],
  ingetrokken: [] as string[],
}))

function installGoogle() {
  ;(window as unknown as { google: unknown }).google = {
    accounts: {
      oauth2: {
        initTokenClient: (o: { scope: string }) => {
          const client = {
            callback: (_: unknown) => {},
            error_callback: (_: unknown) => {},
            requestAccessToken: (r?: { prompt?: string }) => {
              gis.vragen.push({ scope: o.scope, prompt: r?.prompt })
              if (gis.geef) client.callback({ access_token: 'drive-token', expires_in: 3600 })
              else client.error_callback(new Error('popup_closed'))
            },
          }
          return client
        },
        revoke: (token: string) => gis.ingetrokken.push(token),
      },
    },
  }
}

/** Google Drive, nagebootst: een map, de bestanden erin, en welke verzoeken er kwamen. */
function fakeDrive(bestaand: string[] = [], mappen: string[] = []) {
  const files = bestaand.map((name, n) => ({ id: `oud${n}`, name, created: n }))
  /** De mappen Lijstjes backups in Drive (hun id). */
  const folders = [...mappen]
  const calls: string[] = []
  /** Wordt aangeroepen bij elk verzoek, om iets te laten gebeuren terwijl de backup bezig is. */
  const tijdens = { bijVerzoek: () => {} }
  let teller = 100
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    calls.push(`${method} ${url.replace(/\?.*/, '')}`)
    tijdens.bijVerzoek()
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
    if (method === 'POST' && url.includes('/upload/')) {
      const name = /"name":"([^"]+)"/.exec(String(init.body))![1]
      files.push({ id: `f${teller}`, name, created: teller++ })
      return json({ id: `f${teller}` })
    }
    if (method === 'POST') {
      const id = folders.length === 0 ? 'map1' : `map${folders.length + 1}`
      folders.push(id)
      return json({ id })
    }
    if (method === 'DELETE') {
      const id = decodeURIComponent(url.split('/').pop()!)
      files.splice(
        files.findIndex((f) => f.id === id),
        1,
      )
      return new Response(null, { status: 204 })
    }
    if (url.includes('?q=') && decodeURIComponent(url).includes('vnd.google-apps.folder'))
      return json({ files: folders.map((id) => ({ id })) })
    if (url.includes('?q=')) return json({ files: [...files].sort((a, b) => b.created - a.created) })
    return json({ id: 'map1', trashed: false })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { files, folders, calls, fetchMock, tijdens }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 8, 30))
  gis.geef = true
  gis.vragen = []
  gis.ingetrokken = []
  installGoogle()
  storeLists([list('l1', 'AH', ['melk', 'brood'])], 'l1')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  const back = screen.queryByRole('button', { name: 'Terug naar Mijn lijstjes' })
  if (back) await user.click(back)
  await user.click(screen.getByRole('button', { name: 'Instellingen en backup' }))
}

describe('F55: wanneer de automatische backup nodig is', () => {
  it('één keer per dag, alleen als hij aan staat', () => {
    const now = new Date(2026, 11, 9, 8, 30)
    expect(backupNodig({}, now)).toBe(false)
    expect(backupNodig({ soort: 'drive' }, now)).toBe(true)
    expect(backupNodig({ soort: 'drive', laatste: new Date(2026, 11, 9, 0, 5).toISOString() }, now)).toBe(false)
    expect(backupNodig({ soort: 'telefoon', laatste: new Date(2026, 11, 8, 23, 59).toISOString() }, now)).toBe(true)
    expect(laatsteTekst({ laatste: new Date(2026, 11, 8, 20, 15).toISOString(), waar: 'drive' }, now)).toBe(
      'gisteren om 20:15 in Google Drive',
    )
    expect(AUTO_KEY.startsWith('lijstjes-')).toBe(true)
    expect(DRIVE_TOKEN_KEY.startsWith('lijstjes-')).toBe(true)
  })
})

describe('AC60: Automatische backup naar Google Drive', () => {
  it('aanzetten vraagt Google om toegang tot Drive en zet meteen een backup in de map', async () => {
    const drive = fakeDrive()
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    expect(screen.getByRole('button', { name: 'Uit' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Google Drive' }))

    expect(gis.vragen).toEqual([{ scope: 'https://www.googleapis.com/auth/drive.file', prompt: 'consent' }])
    expect(
      await screen.findByText(/De eerste backup staat in de map "Lijstjes backups" in je Google Drive/),
    ).toBeVisible()
    expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-lijstjes.json'])
    expect(screen.getByRole('button', { name: 'Google Drive' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('autobackup')).toHaveTextContent(
      'Elke dag maakt Lijstjes vanzelf een backup in de map "Lijstjes backups" in je Google Drive. De laatste 7 backups blijven bewaard. Laatste backup: vandaag om 08:30 in Google Drive.',
    )
    expect(loadAuto()).toMatchObject({ soort: 'drive', waar: 'drive', map: 'map1' })
  })

  it('maakt de volgende dag bij het openen vanzelf een backup en bewaart alleen de laatste 7', async () => {
    const oud = ['01', '02', '03', '04', '05', '06', '07', '08'].map((d) => `2026-12-${d}-lijstjes.json`)
    const drive = fakeDrive(oud)
    localStorage.setItem(
      AUTO_KEY,
      JSON.stringify({ soort: 'drive', laatste: new Date(2026, 11, 8, 9).toISOString(), map: 'map1' }),
    )
    localStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({ token: 'drive-token', tot: Date.now() + 3600_000 }))
    render(<App />)

    await waitFor(() => expect(drive.files).toHaveLength(7))
    expect(drive.files.map((f) => f.name)).toEqual([...oud.slice(2), '2026-12-09-lijstjes.json'])
    // Geen venster van Google: het token gold nog.
    expect(gis.vragen).toEqual([])
    await waitFor(() => expect(loadAuto().laatste).toBe(new Date(2026, 11, 9, 8, 30).toISOString()))

    // Dezelfde dag nog eens terug in de app: geen tweede backup.
    const voor = drive.calls.length
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await act(async () => {})
    expect(drive.calls.length).toBe(voor)
  })

  it('zonder geldige toegang wacht hij op de eerste tik en vraagt dan Google opnieuw (zonder toestemmingsvraag)', async () => {
    const drive = fakeDrive()
    localStorage.setItem(
      AUTO_KEY,
      JSON.stringify({ soort: 'drive', laatste: new Date(2026, 11, 8, 9).toISOString(), map: 'map1' }),
    )
    const user = userEvent.setup()
    render(<App />)
    await act(async () => {})
    expect(drive.fetchMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Terug naar Mijn lijstjes' }))

    expect(gis.vragen).toEqual([{ scope: 'https://www.googleapis.com/auth/drive.file', prompt: '' }])
    await waitFor(() => expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-lijstjes.json']))
  })

  it('lukt het venster van Google niet, dan een melding en geen nieuwe poging bij elke tik', async () => {
    fakeDrive()
    gis.geef = false
    localStorage.setItem(AUTO_KEY, JSON.stringify({ soort: 'drive' }))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Terug naar Mijn lijstjes' }))
    expect(await screen.findByText(/De dagelijkse backup in Google Drive is niet gelukt/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Instellingen en backup' }))
    expect(gis.vragen).toHaveLength(1)
  })

  it('uitzetten trekt de toegang tot Drive in', async () => {
    fakeDrive()
    localStorage.setItem(AUTO_KEY, JSON.stringify({ soort: 'drive', laatste: new Date().toISOString() }))
    localStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({ token: 'drive-token', tot: Date.now() + 3600_000 }))
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Uit' }))
    expect(screen.getByText('Automatische backup staat uit.')).toBeVisible()
    expect(gis.ingetrokken).toEqual(['drive-token'])
    expect(loadAuto().soort).toBeUndefined()
    expect(localStorage.getItem(DRIVE_TOKEN_KEY)).toBeNull()
  })
})

describe('AC60: nooit twee mappen Lijstjes backups (bugfix 1.10.2)', () => {
  it('terugkomen in de app terwijl de eerste backup bezig is, maakt geen tweede map', async () => {
    const drive = fakeDrive()
    // Het venster van Google sluit: de app komt weer in beeld terwijl de eerste backup al bezig is.
    let eenKeer = true
    drive.tijdens.bijVerzoek = () => {
      if (!eenKeer) return
      eenKeer = false
      document.dispatchEvent(new Event('visibilitychange'))
    }
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Google Drive' }))
    expect(await screen.findByText(/De eerste backup staat in de map "Lijstjes backups"/)).toBeVisible()
    await act(async () => {})
    expect(drive.folders).toEqual(['map1'])
    expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-lijstjes.json'])
  })

  it('zonder onthouden map gebruikt hij een bestaande map Lijstjes backups', async () => {
    const drive = fakeDrive([], ['bestaand'])
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Google Drive' }))
    expect(await screen.findByText(/De eerste backup staat in de map "Lijstjes backups"/)).toBeVisible()
    expect(drive.folders).toEqual(['bestaand'])
    expect(loadAuto().map).toBe('bestaand')
  })
})

describe('AC60: Nu backup maken met Google Drive', () => {
  it('zet de backup in de map in Drive en toont geen backupmap', async () => {
    const drive = fakeDrive()
    localStorage.setItem(AUTO_KEY, JSON.stringify({ soort: 'drive', laatste: new Date().toISOString(), map: 'map1' }))
    localStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({ token: 'drive-token', tot: Date.now() + 3600_000 }))
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    expect(screen.queryByRole('button', { name: 'Map kiezen' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Nu backup maken' }))
    expect(
      await screen.findByText(
        'Backup opgeslagen als 2026-12-09-0830-lijstjes.json in de map "Lijstjes backups" in je Google Drive.',
      ),
    ).toBeVisible()
    expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-0830-lijstjes.json'])
    // Laatste backup toont ook een backup die je zelf maakte.
    expect(screen.getByTestId('autobackup')).toHaveTextContent('Laatste backup: vandaag om 08:30 in Google Drive.')
  })

  it('Laatste backup is de nieuwste, automatisch of zelf gemaakt', () => {
    const now = new Date(2026, 11, 9, 12, 0)
    const s = {
      laatste: new Date(2026, 11, 9, 8, 30).toISOString(),
      waar: 'drive',
      zelf: { tijd: new Date(2026, 11, 9, 11, 16).toISOString(), waar: 'drive' },
    }
    expect(laatsteTekst(s, now)).toBe('vandaag om 11:16 in Google Drive')
    expect(laatsteTekst({ ...s, zelf: { tijd: new Date(2026, 11, 8, 9).toISOString(), waar: 'Downloads' } }, now)).toBe(
      'vandaag om 08:30 in Google Drive',
    )
  })
})

describe('AC63: alleen een automatische backup als er iets veranderd is', () => {
  it('geen nieuwe backup als de lijstjes sinds de vorige niet veranderd zijn, wel als ze veranderd zijn', async () => {
    const drive = fakeDrive()
    const ah = [list('l1', 'AH', ['melk', 'brood'])]
    localStorage.setItem(
      AUTO_KEY,
      JSON.stringify({
        soort: 'drive',
        laatste: new Date(2026, 11, 8, 9).toISOString(),
        map: 'map1',
        inhoud: vingerafdruk(ah),
      }),
    )
    localStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({ token: 'drive-token', tot: Date.now() + 3600_000 }))
    const { unmount } = render(<App />)
    await act(async () => {})
    expect(drive.fetchMock).not.toHaveBeenCalled()
    unmount()

    // Iets veranderd: wel een backup.
    storeLists([list('l1', 'AH', ['melk', 'brood', 'kaas'])], 'l1')
    render(<App />)
    await waitFor(() => expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-lijstjes.json']))
    await waitFor(() => expect(loadAuto().inhoud).toBe(vingerafdruk([list('l1', 'AH', ['melk', 'brood', 'kaas'])])))
  })

  it('de vingerafdruk hangt niet af van het tijdstip of het huidige lijstje', () => {
    expect(vingerafdruk([list('l1', 'AH', ['melk'])])).toBe(vingerafdruk([list('l1', 'AH', ['melk'])], 'l1'))
    expect(vingerafdruk([list('l1', 'AH', ['melk'])])).not.toBe(vingerafdruk([list('l1', 'AH', ['kaas'])]))
    expect(backupNodig({ soort: 'telefoon', inhoud: 'x' }, new Date(), 'x')).toBe(false)
  })
})

describe('AC61: Automatische backup op de telefoon', () => {
  it('met een backupmap zet hij de backup bij het openen stil in de map', async () => {
    const folder = fakeFolder('Backups')
    zetMap(folder.handle)
    localStorage.setItem(AUTO_KEY, JSON.stringify({ soort: 'telefoon' }))
    render(<App />)
    await waitFor(() => expect(Object.keys(folder.files)).toEqual(['2026-12-09-lijstjes.json']))
    expect(JSON.parse(folder.files['2026-12-09-lijstjes.json']).lijstjes[0].naam).toBe('AH')
    await waitFor(() => expect(loadAuto().waar).toBe('Backups'))
  })

  it('zonder map (of zonder toestemming) gaat hij bij de eerste tik naar Downloads, met een melding', async () => {
    zetMap(fakeFolder('Backups', 'prompt').handle)
    const createObjectURL = vi.fn(() => 'blob:backup')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    localStorage.setItem(AUTO_KEY, JSON.stringify({ soort: 'telefoon' }))
    const user = userEvent.setup()
    render(<App />)
    await act(async () => {})
    expect(createObjectURL).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Terug naar Mijn lijstjes' }))

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce())
    expect(
      await screen.findByText('De dagelijkse backup staat als 2026-12-09-lijstjes.json in Downloads.'),
    ).toBeVisible()
    expect(loadAuto().waar).toBe('Downloads')
  })

  it('aanzetten maakt meteen een backup en toont waar die staat', async () => {
    const folder = fakeFolder('Backups')
    zetMap(folder.handle)
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Telefoon' }))
    expect(
      await screen.findByText(
        'Automatische backup staat aan. De eerste backup staat als 2026-12-09-lijstjes.json in de map "Backups".',
      ),
    ).toBeVisible()
    expect(Object.keys(folder.files)).toEqual(['2026-12-09-lijstjes.json'])
    expect(screen.getByTestId('autobackup')).toHaveTextContent('Laatste backup: vandaag om 08:30 in de map "Backups".')
  })
})

describe('AC62: zonder automatische backup gebeurt er niets', () => {
  it('maakt geen backup en vraagt Google niets', async () => {
    const drive = fakeDrive()
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Terug naar Mijn lijstjes' }))
    expect(drive.fetchMock).not.toHaveBeenCalled()
    expect(gis.vragen).toEqual([])
  })
})
