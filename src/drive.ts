// De dagelijkse backup in Google Drive (F55). Lijstjes vraagt daarvoor alleen het recht `drive.file`: het ziet en
// wijzigt dan alleen de map en de bestanden die het zelf in je Drive zette, verder niets. Een eigen token, los van
// Google Agenda en Google Tasks, zodat wie alleen de backup gebruikt geen toestemming voor de agenda hoeft te geven.

import { gis, googleClientId, GoogleFout, laadGoogle, type TokenClient } from './google'
import { IS_TEST, KEY_PREFIX } from './storageKey'

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
/** De toegang tot Google Drive (geldt een uur). Niet in de backup. */
export const DRIVE_TOKEN_KEY = `${KEY_PREFIX}drive-token`
/** De naam van de map in je Google Drive. */
export const DRIVE_MAP = IS_TEST ? 'Lijstjes backups (testversie)' : 'Lijstjes backups'
/** Zoveel backups blijven er in de map staan; oudere gooit Lijstjes weg. */
export const BEWAAR = 7

const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id'

export function loadDriveToken(now: number = Date.now()): string | null {
  try {
    const t = JSON.parse(localStorage.getItem(DRIVE_TOKEN_KEY) ?? 'null') as { token?: unknown; tot?: number } | null
    return t && typeof t.token === 'string' && typeof t.tot === 'number' && t.tot > now + 60000 ? t.token : null
  } catch {
    return null
  }
}

export function vergeetDriveToken(): void {
  try {
    localStorage.removeItem(DRIVE_TOKEN_KEY)
  } catch {
    // Opslag niet beschikbaar.
  }
}

let client: TokenClient | null = null

/**
 * Vraagt Google om toegang tot Google Drive. Roep dit aan direct bij een tik, anders houdt de browser het venster van
 * Google tegen. `opnieuw`: al eerder toestemming gegeven, dan sluit het venster meestal vanzelf.
 */
export function vraagDriveToegang(opnieuw: boolean): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const start = () => {
      const g = gis()
      if (!g?.accounts?.oauth2) return reject(new Error('geen Google'))
      client ??= g.accounts.oauth2.initTokenClient({
        client_id: googleClientId(),
        scope: DRIVE_SCOPE,
        callback: () => {},
      })
      client.callback = (r) => {
        if (r.access_token) {
          try {
            const seconden = Number(r.expires_in) || 3600
            localStorage.setItem(
              DRIVE_TOKEN_KEY,
              JSON.stringify({ token: r.access_token, tot: Date.now() + seconden * 1000 }),
            )
          } catch {
            // Opslag niet beschikbaar: dan alleen deze keer.
          }
          resolve(r.access_token)
        } else reject(new Error(r.error ?? 'geweigerd'))
      }
      client.error_callback = (e) => reject(e instanceof Error ? e : new Error('venster gesloten'))
      client.requestAccessToken({ prompt: opnieuw ? '' : 'consent' })
    }
    if (gis()?.accounts?.oauth2) start()
    else laadGoogle().then(start, reject)
  })
}

/** De toegang tot Google Drive intrekken en vergeten (automatische backup uit). Wat in Drive staat, blijft staan. */
export function stopDrive(): void {
  const token = loadDriveToken(0)
  if (token) gis()?.accounts?.oauth2?.revoke(token)
  vergeetDriveToken()
}

async function roep(token: string, method: string, url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, { ...init, method, headers: { Authorization: `Bearer ${token}`, ...init.headers } })
  if (!r.ok) throw new GoogleFout(r.status)
  return r
}

async function maakMap(token: string): Promise<string> {
  const r = await roep(token, 'POST', `${FILES}?fields=id`, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_MAP, mimeType: 'application/vnd.google-apps.folder' }),
  })
  const { id } = (await r.json()) as { id?: string }
  if (!id) throw new GoogleFout(500)
  return id
}

/** Bestaat de map nog (niet in de prullenbak)? */
async function mapBestaat(token: string, map: string): Promise<boolean> {
  try {
    const r = await roep(token, 'GET', `${FILES}/${encodeURIComponent(map)}?fields=id,trashed`)
    return !((await r.json()) as { trashed?: boolean }).trashed
  } catch (e) {
    if (e instanceof GoogleFout && e.status === 404) return false
    throw e
  }
}

/** Zoekt een map met de naam van de backupmap die Lijstjes eerder maakte (met drive.file ziet het alleen die). */
async function zoekMap(token: string): Promise<string | null> {
  const naam = DRIVE_MAP.replace(/'/g, "\\'")
  const q = encodeURIComponent(
    `name = '${naam}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  )
  const r = await roep(token, 'GET', `${FILES}?q=${q}&orderBy=createdTime&pageSize=10&fields=files(id)`)
  const { files = [] } = (await r.json()) as { files?: { id: string }[] }
  return files[0]?.id ?? null
}

async function upload(token: string, map: string, naam: string, tekst: string): Promise<void> {
  const grens = `lijstjes-${Date.now().toString(36)}`
  const body =
    `--${grens}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: naam, parents: [map], mimeType: 'application/json' }) +
    `\r\n--${grens}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    tekst +
    `\r\n--${grens}--`
  await roep(token, 'POST', UPLOAD, { headers: { 'Content-Type': `multipart/related; boundary=${grens}` }, body })
}

/** Gooit in de map alle backups weg behalve de nieuwste `BEWAAR`. */
async function ruimOp(token: string, map: string): Promise<void> {
  const q = encodeURIComponent(`'${map}' in parents and trashed = false`)
  const r = await roep(token, 'GET', `${FILES}?q=${q}&orderBy=createdTime desc&pageSize=100&fields=files(id)`)
  const { files = [] } = (await r.json()) as { files?: { id: string }[] }
  for (const f of files.slice(BEWAAR)) await roep(token, 'DELETE', `${FILES}/${encodeURIComponent(f.id)}`)
}

/**
 * Zet een backup in de map in Google Drive en ruimt oude op. Geeft het id van de map (die Lijstjes maakt als hij er
 * nog niet is, of als je hem zelf weggooide).
 */
export async function backupNaarDrive(
  token: string,
  map: string | undefined,
  naam: string,
  tekst: string,
): Promise<string> {
  // Eerst de onthouden map; is die weg (of nog niet bekend), dan een bestaande map met dezelfde naam, en pas
  // anders een nieuwe. Zo komt er nooit een tweede map Lijstjes backups bij (bugfix 1.10.2).
  const id = (map && (await mapBestaat(token, map)) ? map : await zoekMap(token)) ?? (await maakMap(token))
  await upload(token, id, naam, tekst)
  await ruimOp(token, id)
  return id
}
