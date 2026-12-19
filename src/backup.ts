import type { BackupConfig, GelezenBackup } from 'pwa-basis'
import { googleClientId } from './google'
import { IS_TEST, KEY_PREFIX } from './storageKey'
import {
  basisLijstjes,
  itemsText,
  mergeHerinneringen,
  parseLijstjes,
  splitHerinneringen,
  splitKenmerken,
  type Herinneringen,
  type KenmerkenOpslag,
  type Lijstje,
} from './lists'

const APP_ID = 'lijstjes'

export interface Backup {
  app: typeof APP_ID
  versie: 1
  gemaakt: string
  lijstjes: Lijstje[]
  /** Het id van het huidige lijstje. */
  huidig: string
  /** Herinneringslijstjes (F32): apart, zodat een oudere versie de backup ook kan terugzetten (§8). */
  herinneringen?: Herinneringen
  /** Kenmerken van de lijstjes en de waarden van de items (vanaf versie 1.7, §8). */
  kenmerken?: KenmerkenOpslag
}

export function createBackup(lijstjes: Lijstje[], huidig: string, now: Date): string {
  const backup: Backup = {
    app: APP_ID,
    versie: 1,
    gemaakt: now.toISOString(),
    lijstjes: basisLijstjes(lijstjes),
    huidig,
    herinneringen: splitHerinneringen(lijstjes),
    kenmerken: splitKenmerken(lijstjes),
  }
  return JSON.stringify(backup, null, 2)
}

/** Bijv. "3 lijstjes en 12 items". */
export function contentCount(lijstjes: readonly Lijstje[]): string {
  const items = lijstjes.reduce((n, l) => n + l.items.length, 0)
  return `${lijstjes.length === 1 ? '1 lijstje' : `${lijstjes.length} lijstjes`} en ${itemsText(items)}`
}

/** Leest een backupbestand. Gooit een fout met een Nederlandse melding als het geen geldige backup is. */
export function parseBackup(text: string): { gemaakt: Date | null; lijstjes: Lijstje[]; huidig: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Dit bestand is geen backup van Lijstjes.')
  }
  const backup = data as Partial<Backup> | null
  if (!backup || backup.app !== APP_ID) throw new Error('Dit bestand is geen backup van Lijstjes.')
  if (backup.versie !== 1) throw new Error('Deze backup is gemaakt met een onbekende versie van de app.')
  const basis = parseLijstjes(backup.lijstjes)
  if (!basis) throw new Error('Deze backup is beschadigd.')
  const lijstjes = mergeHerinneringen(basis, backup.herinneringen, backup.kenmerken)
  const gemaakt = backup.gemaakt ? new Date(backup.gemaakt) : null
  const huidig = typeof backup.huidig === 'string' && lijstjes.some((l) => l.id === backup.huidig) ? backup.huidig : lijstjes[0].id
  return { gemaakt: gemaakt && !isNaN(gemaakt.getTime()) ? gemaakt : null, lijstjes, huidig }
}

/**
 * Wat pwa-basis nodig heeft voor de backup en de automatische backup (F18 t/m F20, F55): de naam van de app, de
 * bestandsnaam (2026-11-06-lijstjes.json), de map "Lijstjes backups" in Google Drive en wat er in de backup zit.
 */
export function backupConfig(lijstjes: readonly Lijstje[], huidig: string): BackupConfig {
  return {
    app: 'Lijstjes',
    bestand: APP_ID,
    voorvoegsel: KEY_PREFIX,
    test: IS_TEST,
    clientId: googleClientId(),
    // Voor de vingerafdruk ("is er iets veranderd?") maakt pwa-basis de backup op tijdstip 0. Het huidige lijstje telt
    // daarin niet mee, zoals vanaf 1.10.1: alleen een ander lijstje openen geeft geen nieuwe automatische backup.
    maak: (nu) => createBackup([...lijstjes], nu.getTime() === 0 ? '' : huidig, nu),
    inhoud: () => contentCount(lijstjes),
  }
}

/** Leest een backupbestand voor Backup inlezen; `zetTerug` vervangt na bevestiging alle lijstjes. */
export function leesBackup(
  tekst: string,
  zetTerug: (lijstjes: Lijstje[], huidig: string) => void,
): GelezenBackup {
  const b = parseBackup(tekst)
  return { gemaakt: b.gemaakt, inhoud: contentCount(b.lijstjes), zetTerug: () => zetTerug(b.lijstjes, b.huidig) }
}
