// De lijstjes en hun items: de gegevens, bewaren en ophalen, en de regels voor toevoegen (F3 t/m F5).

import { GOOGLE_AUTO, isAgendaKeuze, isMoment, isVoorbij, isWanneer, momentGelijk, zichtbaar, type AgendaKeuze } from './agenda'
import { KEY_PREFIX } from './storageKey'

export interface Item {
  id: string
  tekst: string
  /** Afgevinkt (F6): doorgestreept, maar het item blijft op zijn plek staan. */
  af: boolean
  /**
   * Kenmerk Datum (en Tijd): "2026-11-08" of met tijd "2026-11-08T14:00" (F33). Staat Tijd uit, dan blijft een
   * eerder ingevulde tijd bewaard maar onzichtbaar.
   */
  wanneer?: string
  /** De datum (en tijd) waarmee het item in de agenda is gezet (F34, F35). */
  inAgenda?: string
  /** Kenmerk Notitie: een of meer regels extra tekst (F42). */
  notitie?: string
  /** Kenmerk Aantal: vrije tekst, bijv. "2" of "500 g" (F42). */
  aantal?: string
  /**
   * Met Google, automatisch (F48): `true` of `false` als je bij dit item zelf koos of het in Google komt; zonder
   * keuze geldt de schakelaar Alle items met een datum van het lijstje.
   */
  google?: boolean
}

/** De extra kenmerken die een lijstje per item kan hebben (F41). Tijd werkt alleen samen met Datum. */
export interface Kenmerken {
  datum?: boolean
  /** Datum zonder jaar: dag en maand, elk jaar (F44). Alleen samen met Datum. */
  zonderJaar?: boolean
  tijd?: boolean
  notitie?: boolean
  aantal?: boolean
}

export const KENMERKEN: readonly { id: keyof Kenmerken; label: string }[] = [
  { id: 'aantal', label: 'Aantal' },
  { id: 'datum', label: 'Datum' },
  { id: 'zonderJaar', label: 'Zonder jaar' },
  { id: 'tijd', label: 'Tijd' },
  { id: 'notitie', label: 'Notitie' },
]

export interface Lijstje {
  id: string
  naam: string
  items: Item[]
  /** De extra kenmerken van de items (F41); zonder kenmerken is het een gewoon lijstje. */
  kenmerken?: Kenmerken
  /** De agenda van dit lijstje, gekozen bij de eerste keer in de agenda zetten (F34). */
  agenda?: AgendaKeuze
  /** Met Google, automatisch: `false` als de schakelaar Alle items met een datum uit staat (F48). */
  googleAlle?: false
  /** Met Google, automatisch: het hele lijstje staat als eigen lijst in Google Tasks (F52). */
  googleLijst?: true
  /** Het scherm blijft aan zolang dit lijstje open is (F54). */
  schermAan?: true
}

/** Staat het hele lijstje als eigen lijst in Google Tasks (F52)? */
export function heelInGoogle(l: Lijstje): boolean {
  return l.agenda === GOOGLE_AUTO && l.googleLijst === true
}

/** Komt dit item in Google Agenda of Google Tasks (F48)? Alleen met een datum. */
export function naarGoogle(l: Lijstje, item: Item): boolean {
  if (l.agenda !== GOOGLE_AUTO || !heeftDatum(l) || !item.wanneer) return false
  return item.google ?? l.googleAlle !== false
}

/** Items die je bij Google zelf hebt verwijderd: de schakelaar In Google gaat uit (F48). */
export function zetGoogleUit(lijstjes: Lijstje[], itemIds: readonly string[]): Lijstje[] {
  return lijstjes.map((l) =>
    l.items.some((i) => itemIds.includes(i.id))
      ? {
          ...l,
          items: l.items.map((i) => {
            if (!itemIds.includes(i.id)) return i
            const { google: _, ...rest } = i
            return l.googleAlle === false ? rest : { ...rest, google: false }
          }),
        }
      : l,
  )
}

/**
 * Items die in Google blijven staan als je het lijstje omzet: Lijstjes houdt ze niet meer bij, maar onthoudt dat ze in
 * je agenda staan, zoals bij In agenda zetten (F34, F48).
 */
export function zetInAgendaGezet(lijstjes: Lijstje[], itemIds: readonly string[]): Lijstje[] {
  return lijstjes.map((l) =>
    l.items.some((i) => itemIds.includes(i.id))
      ? {
          ...l,
          items: l.items.map((i) =>
            itemIds.includes(i.id) && i.wanneer ? { ...i, inAgenda: zichtbaar(i.wanneer, heeftTijd(l)) } : i,
          ),
        }
      : l,
  )
}

/** Staat Datum aan? Tijd telt alleen samen met Datum (F41). */
export function heeftDatum(l: Lijstje): boolean {
  return l.kenmerken?.datum === true
}

/** Datum zonder jaar: dag en maand komen elk jaar terug (F44). */
export function heeftZonderJaar(l: Lijstje): boolean {
  return heeftDatum(l) && l.kenmerken?.zonderJaar === true
}

export function heeftTijd(l: Lijstje): boolean {
  return heeftDatum(l) && l.kenmerken?.tijd === true
}

/** Heeft het lijstje minstens één extra kenmerk? Dan opent tikken op een item het vak met de kenmerken (F42). */
export function heeftKenmerken(l: Lijstje): boolean {
  return heeftDatum(l) || l.kenmerken?.notitie === true || l.kenmerken?.aantal === true
}

/** Alle sleutels beginnen met "lijstjes-", omdat WoonWerk dezelfde opslag van de browser deelt (AC16). */
export const LISTS_KEY = `${KEY_PREFIX}data`
export const CURRENT_KEY = `${KEY_PREFIX}huidig`
/**
 * Wat bij herinneringslijstjes hoort (F32 t/m F35) staat apart van de lijstjes zelf. Een oudere versie van de app
 * (1.3 en eerder) kijkt hier niet naar en ziet een herinneringslijstje als gewoon lijstje; met een nieuwere versie
 * komen de datums terug (§8).
 */
export const HERINNERINGEN_KEY = `${KEY_PREFIX}herinneringen`
/**
 * De kenmerken van de lijstjes en de waarden van de items (vanaf versie 1.7, §8). Versie 1.6 en eerder kijken hier
 * niet naar; voor die versies blijft `lijstjes-herinneringen` ook bijgewerkt.
 */
export const KENMERKEN_KEY = `${KEY_PREFIX}kenmerken`

export interface KenmerkenOpslag {
  lijstjes: Record<
    string,
    { kenmerken: Kenmerken; agenda?: AgendaKeuze; googleAlle?: false; googleLijst?: true; schermAan?: true }
  >
  items: Record<string, { wanneer?: string; inAgenda?: string; notitie?: string; aantal?: string; google?: boolean }>
}

export interface Herinneringen {
  /** `uit`: de herinnering van dit lijstje is uitgezet, de datums blijven bewaard (F38). */
  lijstjes: Record<string, { agenda?: AgendaKeuze; uit?: true }>
  items: Record<string, { wanneer?: string; inAgenda?: string }>
}

export const MAX_NAAM = 50
export const MAX_TEKST = 60
export const MAX_AANTAL = 12
export const MAX_NOTITIE = 300

/** Een nieuwe installatie begint met één leeg lijstje (F13). */
export const DEFAULT_LIJSTJES: Lijstje[] = [{ id: 'l1', naam: 'Mijn 1e lijstje', items: [] }]

let counter = 0
export function newId(): string {
  counter += 1
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

/** Vergelijken zonder hoofdletters en spaties aan begin en eind (F5, F10). */
export function sameText(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('nl') === b.trim().toLocaleLowerCase('nl')
}

/** "melk" wordt "Melk", voor het begin van een melding. */
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('nl') + text.slice(1)
}

export function openCount(lijstje: Lijstje): number {
  return lijstje.items.filter((i) => !i.af).length
}

/**
 * Het aantal verlopen items: niet afgevinkt, met een datum (en tijd) die voorbij is, zoals de rode datum in het
 * lijstje (F33). Alleen bij lijstjes met het kenmerk Datum; Zonder jaar is nooit verlopen (F44).
 */
export function verlopenCount(lijstje: Lijstje, now: Date = new Date()): number {
  if (!heeftDatum(lijstje)) return 0
  const jaarlijks = heeftZonderJaar(lijstje)
  return lijstje.items.filter((i) => !i.af && i.wanneer && isVoorbij(i.wanneer, now, jaarlijks)).length
}

export function itemsText(n: number): string {
  return n === 1 ? '1 item' : `${n} items`
}

/** Bijv. "melk, brood en kaas". */
export function joinNl(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}`
}

/** Getypte tekst wordt bij komma's opgesplitst in items (F4). */
export function splitTyped(text: string): string[] {
  return text
    .split(',')
    .map((t) => t.trim().slice(0, MAX_TEKST).trim())
    .filter((t) => t.length > 0)
}

/**
 * Houdt elk item in het tekstveld op maximaal MAX_TEKST tekens (F3, F4): de tekens tussen twee komma's,
 * zonder de spaties aan het begin. Wat je meer typt of plakt, valt weg.
 */
export function limitTyped(text: string): string {
  return text
    .split(',')
    .map((part) => {
      const lead = part.length - part.trimStart().length
      return part.slice(0, lead + MAX_TEKST)
    })
    .join(',')
}

export interface AddResult {
  lijstje: Lijstje
  /** Nieuw op het lijstje gezet. */
  added: string[]
  /** Stond er al op (niet afgevinkt). */
  already: string[]
  /** Was afgevinkt en is weer aangevinkt, op dezelfde plek. */
  revived: string[]
}

const GETALLEN: Record<string, string> = {
  twee: '2',
  drie: '3',
  vier: '4',
  vijf: '5',
  zes: '6',
  zeven: '7',
  acht: '8',
  negen: '9',
  tien: '10',
  twaalf: '12',
}

const AANTAL = /^(\d+(?:[.,]\d+)?(?:\s*(?:x|×|g|gr|gram|kg|kilo|ml|cl|dl|l|liter|st|stuks?)(?=\s))?)\s+(\S.*)$/i

/**
 * Een aantal vooraan de tekst wordt het aantal van het item, als het lijstje het kenmerk Aantal heeft (F43):
 * "3 appels" wordt aantal "3" en tekst "appels", "500 g gehakt" aantal "500 g". Ingesproken "twee" telt ook.
 */
export function splitAantal(text: string): { tekst: string; aantal?: string } {
  const woorden = text.trim().split(/\s+/)
  const getal = GETALLEN[woorden[0]?.toLocaleLowerCase('nl')]
  const tekst = getal && woorden.length > 1 ? [getal, ...woorden.slice(1)].join(' ') : text.trim()
  const m = AANTAL.exec(tekst)
  if (!m) return { tekst: text.trim() }
  return { tekst: m[2].trim(), aantal: m[1].replace(/\s+/g, ' ').slice(0, MAX_AANTAL) }
}

/** Zet items onderaan het lijstje, zonder dubbele (F3, F5); met het kenmerk Aantal ook het aantal (F43). */
export function addItems(lijstje: Lijstje, texts: string[]): AddResult {
  const items = [...lijstje.items]
  const added: string[] = []
  const already: string[] = []
  const revived: string[] = []
  const metAantal = lijstje.kenmerken?.aantal === true
  for (const invoer of texts) {
    const { tekst, aantal } = metAantal ? splitAantal(invoer) : { tekst: invoer, aantal: undefined }
    const index = items.findIndex((i) => sameText(i.tekst, tekst))
    if (index === -1) {
      items.push({ id: newId(), tekst, af: false, ...(aantal && { aantal }) })
      added.push(aantal ? `${aantal} ${tekst}` : tekst)
    } else if (items[index].af) {
      items[index] = { ...items[index], af: false, ...(aantal && { aantal }) }
      revived.push(items[index].tekst)
    } else {
      if (aantal) items[index] = { ...items[index], aantal }
      if (!already.some((t) => sameText(t, tekst)) && !added.some((t) => sameText(t, tekst))) already.push(items[index].tekst)
    }
  }
  return { lijstje: { ...lijstje, items }, added, already, revived }
}

/** De melding na het toevoegen van items, of `null` als er niets te melden is. */
export function addMessage(result: AddResult, spoken: boolean): string | null {
  const parts: string[] = []
  if (spoken && result.added.length > 0) parts.push(`Toegevoegd: ${result.added.join(', ')}.`)
  if (result.revived.length > 0) {
    parts.push(`${capitalize(joinNl(result.revived))} ${result.revived.length === 1 ? 'staat' : 'staan'} weer op je lijstje.`)
  }
  if (result.already.length > 0) {
    parts.push(`${capitalize(joinNl(result.already))} ${result.already.length === 1 ? 'staat' : 'staan'} er al op.`)
  }
  return parts.length > 0 ? parts.join(' ') : null
}

/** Een foutmelding voor een naam van een lijstje, of `null` als de naam goed is (F10, F11). */
export function nameError(lijstjes: readonly Lijstje[], naam: string, exceptId?: string): string | null {
  const trimmed = naam.trim()
  if (!trimmed) return 'Geef het lijstje een naam.'
  const existing = lijstjes.find((l) => l.id !== exceptId && sameText(l.naam, trimmed))
  return existing ? `Er is al een lijstje ${existing.naam}.` : null
}

function parseItem(value: unknown): Item | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Partial<Item>
  if (typeof v.id !== 'string' || typeof v.tekst !== 'string' || !v.tekst.trim()) return null
  return { id: v.id, tekst: v.tekst.trim().slice(0, MAX_TEKST), af: v.af === true }
}

/** Haalt geldige lijstjes uit willekeurige gegevens; `null` als het geen bruikbare lijst is. */
export function parseLijstjes(value: unknown): Lijstje[] | null {
  if (!Array.isArray(value)) return null
  const result: Lijstje[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) return null
    const l = entry as Partial<Lijstje>
    if (typeof l.id !== 'string' || typeof l.naam !== 'string' || !l.naam.trim() || !Array.isArray(l.items)) return null
    if (result.some((r) => r.id === l.id)) return null
    const items = l.items.map(parseItem)
    if (items.some((i) => i === null)) return null
    result.push({ id: l.id, naam: l.naam.trim().slice(0, MAX_NAAM), items: items as Item[] })
  }
  return result.length > 0 ? result : null
}

/** De lijstjes zoals versie 1.3 ze kent: alleen id, naam en items met id, tekst en af (§8). */
export function basisLijstjes(lijstjes: readonly Lijstje[]): Lijstje[] {
  return lijstjes.map((l) => ({ id: l.id, naam: l.naam, items: l.items.map((i) => ({ id: i.id, tekst: i.tekst, af: i.af })) }))
}

/**
 * Wat versie 1.4 t/m 1.6 als herinneringslijstje kennen, om apart te bewaren (§8): een lijstje met Datum is daar
 * een herinneringslijstje; alleen datums met tijd kennen die versies.
 */
export function splitHerinneringen(lijstjes: readonly Lijstje[]): Herinneringen {
  const result: Herinneringen = { lijstjes: {}, items: {} }
  for (const l of lijstjes) {
    const datums = l.items.filter((i) => isWanneer(i.wanneer) || isWanneer(i.inAgenda))
    if (!heeftDatum(l) && !l.agenda && datums.length === 0) continue
    result.lijstjes[l.id] = { ...(l.agenda && { agenda: l.agenda }), ...(!heeftDatum(l) && { uit: true as const }) }
    for (const i of datums) {
      result.items[i.id] = {
        ...(isWanneer(i.wanneer) && { wanneer: i.wanneer }),
        ...(isWanneer(i.inAgenda) && { inAgenda: i.inAgenda }),
      }
    }
  }
  return result
}

/** De kenmerken van alle lijstjes en de waarden van de items, om apart te bewaren (§8). */
export function splitKenmerken(lijstjes: readonly Lijstje[]): KenmerkenOpslag {
  const result: KenmerkenOpslag = { lijstjes: {}, items: {} }
  for (const l of lijstjes) {
    // Elk lijstje staat erin, ook zonder kenmerken: zo weet een volgende keer laden dat het niet uit een oudere versie komt.
    const k = l.kenmerken ?? {}
    const kenmerken: Kenmerken = Object.fromEntries(KENMERKEN.filter((x) => k[x.id]).map((x) => [x.id, true]))
    result.lijstjes[l.id] = {
      kenmerken,
      ...(l.agenda && { agenda: l.agenda }),
      ...(l.googleAlle === false && { googleAlle: false as const }),
      ...(l.googleLijst === true && { googleLijst: true as const }),
      ...(l.schermAan === true && { schermAan: true as const }),
    }
    for (const i of l.items) {
      const extra = {
        ...(i.wanneer && { wanneer: i.wanneer }),
        ...(i.inAgenda && { inAgenda: i.inAgenda }),
        ...(i.notitie && { notitie: i.notitie }),
        ...(i.aantal && { aantal: i.aantal }),
        ...(typeof i.google === 'boolean' && { google: i.google }),
      }
      if (Object.keys(extra).length > 0) result.items[i.id] = extra
    }
  }
  return result
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function tekstOf(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const t = value.trim().slice(0, max)
  return t || undefined
}

/**
 * Zet de apart bewaarde kenmerken en herinneringen terug bij de lijstjes; onbruikbare gegevens worden genegeerd (§8).
 * Een lijstje dat niet in `kenmerken` staat, komt uit versie 1.6 of eerder: een (aan staand) herinneringslijstje
 * wordt dan een lijstje met Datum en Tijd.
 */
export function mergeHerinneringen(lijstjes: Lijstje[], herinneringen: unknown, kenmerkenData?: unknown): Lijstje[] {
  const h = record(herinneringen)
  const hLijstjes = record(h.lijstjes)
  const hItems = record(h.items)
  const k = record(kenmerkenData)
  const kLijstjes = record(k.lijstjes)
  const kItems = record(k.items)
  return lijstjes.map((l) => {
    const nieuw = Object.hasOwn(kLijstjes, l.id) ? record(kLijstjes[l.id]) : null
    const oud = Object.hasOwn(hLijstjes, l.id) ? record(hLijstjes[l.id]) : null
    let kenmerken: Kenmerken | undefined
    if (nieuw) {
      const kk = record(nieuw.kenmerken)
      const aan = KENMERKEN.filter((x) => kk[x.id] === true)
      if (aan.length > 0) kenmerken = Object.fromEntries(aan.map((x) => [x.id, true]))
    } else if (oud && oud.uit !== true) {
      kenmerken = { datum: true, tijd: true }
    }
    const agenda = nieuw && Object.hasOwn(nieuw, 'agenda') ? nieuw.agenda : nieuw ? undefined : oud?.agenda
    const items = l.items.map((i) => {
      const o = Object.hasOwn(hItems, i.id) ? record(hItems[i.id]) : {}
      const n = Object.hasOwn(kItems, i.id) ? record(kItems[i.id]) : {}
      const wanneer = isMoment(n.wanneer) ? n.wanneer : isWanneer(o.wanneer) ? o.wanneer : undefined
      const inAgenda = isMoment(n.inAgenda) ? n.inAgenda : isWanneer(o.inAgenda) ? o.inAgenda : undefined
      const notitie = tekstOf(n.notitie, MAX_NOTITIE)
      const aantal = tekstOf(n.aantal, MAX_AANTAL)
      return {
        ...i,
        ...(wanneer && { wanneer }),
        ...(inAgenda && { inAgenda }),
        ...(notitie && { notitie }),
        ...(aantal && { aantal }),
        ...(typeof n.google === 'boolean' && { google: n.google }),
      }
    })
    return {
      ...l,
      items,
      ...(kenmerken && { kenmerken }),
      ...(isAgendaKeuze(agenda) && { agenda }),
      ...(nieuw?.googleAlle === false && { googleAlle: false as const }),
      ...(nieuw?.googleLijst === true && { googleLijst: true as const }),
      ...(nieuw?.schermAan === true && { schermAan: true as const }),
    }
  })
}

/** Leest apart bewaarde gegevens; beschadigd of afwezig geeft `null`, de lijstjes zelf zijn er dan nog. */
function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

export function loadLijstjes(): Lijstje[] {
  try {
    const raw = localStorage.getItem(LISTS_KEY)
    if (!raw) return DEFAULT_LIJSTJES
    const lijstjes = parseLijstjes(JSON.parse(raw))
    if (!lijstjes) return DEFAULT_LIJSTJES
    return mergeHerinneringen(lijstjes, readJson(HERINNERINGEN_KEY), readJson(KENMERKEN_KEY))
  } catch {
    return DEFAULT_LIJSTJES
  }
}

export function saveLijstjes(lijstjes: Lijstje[]): void {
  try {
    localStorage.setItem(LISTS_KEY, JSON.stringify(basisLijstjes(lijstjes)))
    localStorage.setItem(HERINNERINGEN_KEY, JSON.stringify(splitHerinneringen(lijstjes)))
    localStorage.setItem(KENMERKEN_KEY, JSON.stringify(splitKenmerken(lijstjes)))
  } catch {
    // Opslag niet beschikbaar (bijv. privévenster); de app werkt dan zonder onthouden.
  }
}

export interface Details {
  wanneer?: string
  notitie?: string
  aantal?: string
  /** De schakelaar In Google Agenda / In Google Tasks in het kaartje (F48); `undefined` laat het zoals het was. */
  google?: boolean
}

/**
 * Bewaart de kenmerken van een item uit het vak met de kenmerken (F42). Alleen de kenmerken die aan staan, worden
 * gewijzigd; de rest blijft bewaard. Verandert de datum (of tijd) die je ziet, dan staat het item niet meer met de
 * goede datum in de agenda (F35).
 */
export function setDetails(lijstje: Lijstje, id: string, details: Details): Lijstje {
  const k = lijstje.kenmerken ?? {}
  const tijd = heeftTijd(lijstje)
  return {
    ...lijstje,
    items: lijstje.items.map((i) => {
      if (i.id !== id) return i
      const next: Item = { ...i }
      if (k.datum) {
        const nieuw = details.wanneer && isMoment(details.wanneer) ? details.wanneer : undefined
        if (nieuw) next.wanneer = nieuw
        else delete next.wanneer
        if (next.inAgenda && !momentGelijk(next.inAgenda, next.wanneer, tijd)) delete next.inAgenda
      }
      if (k.notitie) {
        const n = details.notitie?.trim().slice(0, MAX_NOTITIE)
        if (n) next.notitie = n
        else delete next.notitie
      }
      if (k.aantal) {
        const a = details.aantal?.trim().slice(0, MAX_AANTAL)
        if (a) next.aantal = a
        else delete next.aantal
      }
      // Alleen bewaren als het afwijkt van de schakelaar van het lijstje; anders volgt het item die (F48).
      if (details.google !== undefined) {
        if (details.google === (lijstje.googleAlle !== false)) delete next.google
        else next.google = details.google
      }
      return next
    }),
  }
}

/** Staat het item met de datum (en tijd) die je ziet in de agenda (F34)? */
export function staatInAgenda(item: Item, tijd: boolean): boolean {
  return Boolean(item.wanneer && item.inAgenda && momentGelijk(item.inAgenda, item.wanneer, tijd))
}

/** De datum (en tijd) zoals je die ziet: zonder tijd als het kenmerk Tijd uit staat (F41). */
export function zichtbaarMoment(item: Item, tijd: boolean): string | undefined {
  return item.wanneer ? zichtbaar(item.wanneer, tijd) : undefined
}

/** Het laatst geopende lijstje (F1, F14); `null` als er nog nooit een lijstje is geopend. */
export function loadCurrent(lijstjes: readonly Lijstje[]): string | null {
  try {
    const id = localStorage.getItem(CURRENT_KEY)
    if (!id) return null
    // Bestaat het lijstje niet meer (bijv. na een backup), dan het eerste.
    return lijstjes.some((l) => l.id === id) ? id : lijstjes[0].id
  } catch {
    return null
  }
}

export function saveCurrent(id: string): void {
  try {
    localStorage.setItem(CURRENT_KEY, id)
  } catch {
    // Opslag niet beschikbaar.
  }
}

export interface EditResult {
  lijstje: Lijstje
  /** Een melding als de nieuwe tekst niet kan, of `null`. */
  error: string | null
}

/** Geeft een item een nieuwe tekst (F27); leeg laat het item zoals het was, dubbel geeft een melding (F5). */
export function editItem(lijstje: Lijstje, id: string, tekst: string): EditResult {
  const nieuw = tekst.trim().slice(0, MAX_TEKST).trim()
  if (!nieuw) return { lijstje, error: null }
  const other = lijstje.items.find((i) => i.id !== id && sameText(i.tekst, nieuw))
  if (other) return { lijstje, error: `${capitalize(other.tekst)} staat er al op.` }
  return { lijstje: { ...lijstje, items: lijstje.items.map((i) => (i.id === id ? { ...i, tekst: nieuw } : i)) }, error: null }
}

/** Verplaatst het element op plek `from` naar plek `to`; bij een ongeldige plek blijft alles hetzelfde (F28, F30). */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list]
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length || from === to) return copy
  const [moved] = copy.splice(from, 1)
  copy.splice(to, 0, moved)
  return copy
}

/** Verplaatst het item op plek `from` naar plek `to` (F28). */
export function moveItem(lijstje: Lijstje, from: number, to: number): Lijstje {
  if (from < 0 || from >= lijstje.items.length || to < 0 || to >= lijstje.items.length || from === to) return lijstje
  return { ...lijstje, items: move(lijstje.items, from, to) }
}

/**
 * De nieuwe plek van een item dat `dy` pixels is versleept (F28): het aantal andere items
 * waarvan het midden boven het midden van het versleepte item ligt.
 */
export function dropIndex(from: number, dy: number, heights: readonly number[]): number {
  let top = 0
  const centers = heights.map((h) => {
    const c = top + h / 2
    top += h
    return c
  })
  const center = centers[from] + dy
  return centers.filter((c, i) => i !== from && c < center).length
}
