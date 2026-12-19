import { MAX_NAAM, MAX_TEKST } from './lists'
import { KEY_PREFIX } from './storageKey'

// Inspreken (F15): met de microfoonknop zeg je bijvoorbeeld "melk komma brood komma twee pakken koffie".
// Alles van de spraakbediening staat in dit bestand, zodat het makkelijk weer weg kan.
// Het luisteren zelf (useSpraak, spraakMogelijk) en de foutmeldingen komen uit pwa-basis; hier staat wat Lijstjes
// met de verstane tekst doet en of de microfoon aan staat.

// Het woord "komma" zoals Chrome het soms verstaat: komma, comma, koma of coma.
const KOMMA = /\b[kc]omm?a\b[.!?]?/gi

/**
 * Een ingesproken zin wordt opgesplitst bij het woord "komma" en bij komma's, niet bij "en", zodat
 * "Jan en Piet ophalen" één item blijft; de eerste letter wordt een kleine letter.
 */
export function splitSpoken(text: string): string[] {
  return text
    .replace(KOMMA, ',')
    .split(/[,;]/)
    .map((t) => t.replace(/[.!?]+$/, '').trim())
    .filter((t) => t.length > 0)
    .map((t) => (t.charAt(0).toLocaleLowerCase('nl') + t.slice(1)).slice(0, MAX_TEKST).trim())
}

export const SPEECH_KEY = `${KEY_PREFIX}spraak-aan`

/** Staat de microfoonknop aan in de instellingen (F16)? Standaard wel. */
export function loadSpeechEnabled(): boolean {
  try {
    return localStorage.getItem(SPEECH_KEY) !== 'nee'
  } catch {
    return true
  }
}

export function saveSpeechEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SPEECH_KEY)
    else localStorage.setItem(SPEECH_KEY, 'nee')
  } catch {
    // Opslag niet beschikbaar; de instelling geldt dan alleen zolang de app open is.
  }
}

/**
 * De naam van een ingesproken nieuw lijstje (F31): de hele zin, niet opgesplitst bij "komma", zonder punt
 * aan het eind en met een hoofdletter, zoals "Verjaardag Anne".
 */
export function spokenName(alternatives: string[]): string {
  const text = (alternatives[0] ?? '')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim()
  return (text.charAt(0).toLocaleUpperCase('nl') + text.slice(1)).slice(0, MAX_NAAM).trim()
}

/**
 * Wat je in het vak van een item inspreekt: in zijn geheel de omschrijving, ook met "komma", zonder punt aan het eind
 * en met een kleine letter, zoals een ingesproken item (F46).
 */
export function spokenTekst(alternatives: string[]): string {
  const text = (alternatives[0] ?? '')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim()
  return (text.charAt(0).toLocaleLowerCase('nl') + text.slice(1)).slice(0, MAX_TEKST).trim()
}

/**
 * Kiest uit wat Chrome mogelijk heeft verstaan (beste eerst) de versie met de meeste items, zodat een
 * "komma" die alleen in een andere versie goed verstaan is, toch telt (F15).
 */
export function bestSpoken(alternatives: string[]): string[] {
  let best: string[] = []
  for (const alternative of alternatives) {
    const items = splitSpoken(alternative)
    if (items.length > best.length) best = items
  }
  return best
}
