// Automatische backup (F55): elke dag, de eerste keer dat je Lijstjes opent (of terugkomt in de app), maakt de app
// vanzelf een backup: in Google Drive, of op de telefoon (de backupmap of Downloads). Een webapp kan niet op de
// achtergrond draaien, dus het gebeurt als de app open is. Heeft Google een nieuw venster nodig (de toegang geldt een
// uur) of moet het bestand naar Downloads, dan wacht de app op je eerste tik.

import { useCallback, useEffect, useRef, useState } from 'react'
import { backupFileName, createBackup, dateKey } from './backup'
import { backupNaarDrive, DRIVE_MAP, loadDriveToken, stopDrive, vergeetDriveToken, vraagDriveToegang } from './drive'
import { downloadFile, withTimeout, writeFileToFolder } from './files'
import { loadStoredFolder } from './folderStore'
import { googleClientId, GoogleFout, laadGoogle } from './google'
import type { Lijstje } from './lists'
import { KEY_PREFIX } from './storageKey'

export const AUTO_KEY = `${KEY_PREFIX}autobackup`

export type AutoSoort = 'drive' | 'telefoon'

export interface AutoStaat {
  /** Waar de dagelijkse backup heen gaat; niet gezet: automatische backup staat uit. */
  soort?: AutoSoort
  /** Wanneer de laatste automatische backup is gemaakt (ISO). */
  laatste?: string
  /** Waar die staat: `drive`, `Downloads` of de naam van de backupmap. */
  waar?: string
  /** Het id van de map in Google Drive. */
  map?: string
  /** Vingerafdruk van de inhoud van de laatste automatische backup: is er sindsdien iets veranderd? */
  inhoud?: string
  /** De laatste backup die je zelf maakte (Nu backup maken): wanneer en waar. Telt niet als de dagelijkse backup. */
  zelf?: { tijd: string; waar: string }
}

export type AutoMelding = { kind: 'ok' | 'error'; text: string }

/** Zo lang wachten we op de backupmap (sommige telefoons antwoorden nooit, zie F19). */
const MAP_WACHT_MS = 5000

export function loadAuto(): AutoStaat {
  try {
    const s = JSON.parse(localStorage.getItem(AUTO_KEY) ?? 'null') as AutoStaat | null
    return s && typeof s === 'object' ? s : {}
  } catch {
    return {}
  }
}

function saveAuto(s: AutoStaat) {
  try {
    localStorage.setItem(AUTO_KEY, JSON.stringify(s))
  } catch {
    // Opslag niet beschikbaar.
  }
}

/** Een korte vingerafdruk van de inhoud van de backup, zonder het tijdstip en het huidige lijstje (zoals WoonWerk). */
export function vingerafdruk(lijstjes: readonly Lijstje[]): string {
  const tekst = createBackup([...lijstjes], '', new Date(0))
  let h1 = 0x811c9dc5
  let h2 = 0
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193)
    h2 = (Math.imul(h2, 31) + c) | 0
  }
  return `${tekst.length}-${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`
}

/** Moet er nu een automatische backup komen? Hoogstens één per dag, en alleen als er iets veranderd is. */
export function backupNodig(s: AutoStaat, now: Date, inhoud?: string): boolean {
  if (!s.soort) return false
  if (inhoud !== undefined && s.inhoud === inhoud) return false
  if (!s.laatste) return true
  const laatste = new Date(s.laatste)
  return isNaN(laatste.getTime()) || dateKey(laatste) !== dateKey(now)
}

/** "vandaag om 20:15 in Google Drive", "gisteren om 8:05 in Downloads", "7 december om …". */
export function laatsteTekst(s: AutoStaat, now: Date = new Date()): string | null {
  // De nieuwste backup, automatisch of zelf gemaakt.
  const kandidaten = [
    s.laatste ? { tijd: s.laatste, waar: s.waar } : null,
    s.zelf ? { tijd: s.zelf.tijd, waar: s.zelf.waar } : null,
  ].filter((k): k is { tijd: string; waar: string | undefined } => !!k && !isNaN(new Date(k.tijd).getTime()))
  if (kandidaten.length === 0) return null
  const nieuwste = kandidaten.reduce((a, b) => (new Date(b.tijd) >= new Date(a.tijd) ? b : a))
  const d = new Date(nieuwste.tijd)
  const gisteren = new Date(now)
  gisteren.setDate(now.getDate() - 1)
  const dag =
    dateKey(d) === dateKey(now)
      ? 'vandaag'
      : dateKey(d) === dateKey(gisteren)
        ? 'gisteren'
        : d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })
  const tijd = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
  const w = nieuwste.waar
  const waar = w === 'drive' ? 'Google Drive' : w === 'Downloads' ? 'Downloads' : `de map "${w}"`
  return `${dag} om ${tijd} in ${waar}`
}

/**
 * Backup op de telefoon: in de backupmap als de telefoon dat zonder vragen toestaat, anders (alleen bij een tik) in
 * Downloads. Geeft waar hij staat, of `null` als er eerst getikt moet worden.
 */
async function opTelefoon(naam: string, tekst: string, metTik: boolean): Promise<string | null> {
  const folder = await loadStoredFolder()
  if (folder) {
    const handle = folder as FileSystemDirectoryHandle & {
      queryPermission?: (o: { mode: 'readwrite' }) => Promise<string>
      requestPermission?: (o: { mode: 'readwrite' }) => Promise<string>
    }
    try {
      const gelukt = await withTimeout(
        (async () => {
          let toegang = handle.queryPermission ? await handle.queryPermission({ mode: 'readwrite' }) : 'granted'
          if (toegang !== 'granted' && metTik && handle.requestPermission)
            toegang = await handle.requestPermission({ mode: 'readwrite' })
          if (toegang !== 'granted') return false
          await writeFileToFolder(folder, naam, tekst)
          return true
        })(),
        MAP_WACHT_MS,
      )
      if (gelukt) return folder.name
    } catch {
      // Dan naar Downloads.
    }
  }
  if (!metTik) return null
  downloadFile(naam, tekst)
  return 'Downloads'
}

export interface AutoBackup {
  staat: AutoStaat
  /** Automatische backup aan (`drive`, `telefoon`) of uit (`null`); aanroepen direct bij een tik. Maakt meteen een backup. */
  kies: (soort: AutoSoort | null) => Promise<AutoMelding>
  /** Nu backup maken met Google Drive gekozen: de backup gaat ook naar de map in Drive. Aanroepen direct bij een tik. */
  nuNaarDrive: () => Promise<AutoMelding>
  /** Onthoudt een backup die je zelf maakte (`waar`: `Downloads` of de naam van de map), voor "Laatste backup". */
  zelfGemaakt: (waar: string) => void
}

/** Een backup die je zelf maakt, met de tijd erbij, zodat hij naast de automatische van die dag staat. */
export function handBackupNaam(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dateKey(now)}-${pad(now.getHours())}${pad(now.getMinutes())}-lijstjes.json`
}

/** `onMelding`: een melding onderaan, zoals "De dagelijkse backup staat in Downloads". */
export function useAutoBackup(
  lijstjes: readonly Lijstje[],
  huidig: string,
  onMelding: (m: AutoMelding) => void,
): AutoBackup {
  const [staat, setStaat] = useState<AutoStaat>(loadAuto)
  const actueel = useRef({ lijstjes, huidig, onMelding, staat })
  useEffect(() => {
    actueel.current = { lijstjes, huidig, onMelding, staat }
  }, [lijstjes, huidig, onMelding, staat])
  const bezig = useRef(false)
  /** Bij de volgende tik opnieuw proberen (venster van Google, of Downloads). */
  const wachtOpTik = useRef(false)
  /** Het venster van Google is sinds het openen al eens geprobeerd: niet bij elke tik opnieuw. */
  const geprobeerd = useRef(false)

  const bewaar = useCallback((s: AutoStaat) => {
    saveAuto(s)
    actueel.current.staat = s
    setStaat(s)
  }, [])

  const probeer = useCallback(
    async (metTik: boolean) => {
      const s = actueel.current.staat
      const now = new Date()
      const { lijstjes: l, huidig: h } = actueel.current
      const inhoud = vingerafdruk(l)
      if (bezig.current || !backupNodig(s, now, inhoud)) return
      const naam = backupFileName(now)
      const tekst = createBackup([...l], h, now)
      bezig.current = true
      try {
        if (s.soort === 'drive') {
          let token = loadDriveToken()
          if (!token) {
            if (!metTik) {
              wachtOpTik.current = true
              return
            }
            if (geprobeerd.current) return
            geprobeerd.current = true
            // Direct bij de tik, anders houdt de browser het venster van Google tegen.
            token = await vraagDriveToegang(true)
          }
          const map = await backupNaarDrive(token, s.map, naam, tekst)
          bewaar({ ...actueel.current.staat, laatste: now.toISOString(), waar: 'drive', map, inhoud })
        } else {
          const waar = await opTelefoon(naam, tekst, metTik)
          if (!waar) {
            wachtOpTik.current = true
            return
          }
          bewaar({ ...actueel.current.staat, laatste: now.toISOString(), waar, inhoud })
          if (waar === 'Downloads')
            actueel.current.onMelding({ kind: 'ok', text: `De dagelijkse backup staat als ${naam} in Downloads.` })
        }
      } catch (e) {
        const geenToegang = e instanceof GoogleFout && (e.status === 401 || e.status === 403)
        if (geenToegang) vergeetDriveToken()
        if (geenToegang && !geprobeerd.current) wachtOpTik.current = true
        else if (metTik || geenToegang)
          actueel.current.onMelding({
            kind: 'error',
            text: 'De dagelijkse backup in Google Drive is niet gelukt. Lijstjes probeert het opnieuw als je de app weer opent.',
          })
        // Anders (geen internet): stil, de volgende keer opnieuw.
      } finally {
        bezig.current = false
      }
    },
    [bewaar],
  )

  // Bij het openen en als je terugkomt in de app.
  useEffect(() => {
    void probeer(false)
    const terug = () => {
      if (document.visibilityState !== 'visible') return
      geprobeerd.current = false
      void probeer(false)
    }
    const tik = () => {
      if (!wachtOpTik.current) return
      wachtOpTik.current = false
      void probeer(true)
    }
    document.addEventListener('visibilitychange', terug)
    window.addEventListener('online', terug)
    document.addEventListener('click', tik, true)
    return () => {
      document.removeEventListener('visibilitychange', terug)
      window.removeEventListener('online', terug)
      document.removeEventListener('click', tik, true)
    }
  }, [probeer])

  // Het script van Google vooraf laden, zodat het venster bij een tik meteen kan openen.
  useEffect(() => {
    if (staat.soort === 'drive' && googleClientId()) laadGoogle().catch(() => {})
  }, [staat.soort])

  const kiesEnMaak = useCallback(
    async (soort: AutoSoort | null): Promise<AutoMelding> => {
      const s = actueel.current.staat
      wachtOpTik.current = false
      if (!soort) {
        if (s.soort === 'drive') stopDrive()
        bewaar({ ...s, soort: undefined })
        return { kind: 'ok', text: 'Automatische backup staat uit.' }
      }
      const now = new Date()
      const { lijstjes: l, huidig: h } = actueel.current
      const naam = backupFileName(now)
      const tekst = createBackup([...l], h, now)
      const inhoud = vingerafdruk(l)
      if (soort === 'telefoon') {
        if (s.soort === 'drive') stopDrive()
        bewaar({ ...s, soort })
        const waar = await opTelefoon(naam, tekst, true)
        bewaar({ ...actueel.current.staat, laatste: now.toISOString(), waar: waar ?? 'Downloads', inhoud })
        return {
          kind: 'ok',
          text: `Automatische backup staat aan. De eerste backup staat als ${naam} in ${waar === 'Downloads' || !waar ? 'Downloads' : `de map "${waar}"`}.`,
        }
      }
      if (!googleClientId()) return { kind: 'error', text: 'Google Drive is in deze versie nog niet ingesteld.' }
      let token = loadDriveToken()
      if (!token) {
        try {
          token = await vraagDriveToegang(false)
        } catch {
          return { kind: 'error', text: 'Inloggen bij Google is niet gelukt. Probeer het opnieuw.' }
        }
      }
      bewaar({ ...s, soort })
      try {
        const map = await backupNaarDrive(token, s.map, naam, tekst)
        bewaar({ ...actueel.current.staat, laatste: now.toISOString(), waar: 'drive', map, inhoud })
        return {
          kind: 'ok',
          text: `Automatische backup staat aan. De eerste backup staat in de map "${DRIVE_MAP}" in je Google Drive.`,
        }
      } catch (e) {
        if (e instanceof GoogleFout && (e.status === 401 || e.status === 403)) vergeetDriveToken()
        return {
          kind: 'error',
          text: 'Automatische backup staat aan, maar de eerste backup in Google Drive is niet gelukt. Lijstjes probeert het opnieuw als je de app weer opent.',
        }
      }
    },
    [bewaar],
  )

  const kies = useCallback(
    async (soort: AutoSoort | null): Promise<AutoMelding> => {
      // Zolang de eerste backup bezig is, maakt terugkomen in de app (bijvoorbeeld als het venster van Google sluit)
      // geen tweede; anders kwamen er twee mappen Lijstjes backups in Drive (bugfix 1.10.2).
      bezig.current = true
      try {
        return await kiesEnMaak(soort)
      } finally {
        bezig.current = false
      }
    },
    [kiesEnMaak],
  )

  const nuNaarDrive = useCallback(async (): Promise<AutoMelding> => {
    const now = new Date()
    const { lijstjes: l, huidig: h } = actueel.current
    const naam = handBackupNaam(now)
    const tekst = createBackup([...l], h, now)
    try {
      // Direct bij de tik, anders houdt de browser het venster van Google tegen.
      const token = loadDriveToken() ?? (await vraagDriveToegang(true))
      const map = await backupNaarDrive(token, actueel.current.staat.map, naam, tekst)
      bewaar({ ...actueel.current.staat, map, zelf: { tijd: now.toISOString(), waar: 'drive' } })
      return {
        kind: 'ok',
        text: `Backup opgeslagen als ${naam} in de map "${DRIVE_MAP}" in je Google Drive.`,
      }
    } catch (e) {
      if (e instanceof GoogleFout && (e.status === 401 || e.status === 403)) vergeetDriveToken()
      return { kind: 'error', text: 'De backup in Google Drive is niet gelukt. Probeer het opnieuw.' }
    }
  }, [bewaar])

  const zelfGemaakt = useCallback(
    (waar: string) => bewaar({ ...actueel.current.staat, zelf: { tijd: new Date().toISOString(), waar } }),
    [bewaar],
  )

  return { staat, kies, nuNaarDrive, zelfGemaakt }
}
