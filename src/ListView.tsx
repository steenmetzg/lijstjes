import { useEffect, useRef, useState, type FormEvent, type ReactNode, type TouchEvent } from 'react'
import {
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  GripVertical,
  ListChecks,
  Mic,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import {
  AGENDAS,
  datumTekst,
  GEEN,
  GOOGLE_AUTO,
  keuzeLabel,
  leesDagMaand,
  formatWanneer,
  leesDatum,
  leesTijd,
  isVoorbij,
  opDatum,
  PER_ITEM,
  zichtbaar,
  type AgendaKeuze,
} from './agenda'
import {
  heeftDatum,
  heelInGoogle,
  heeftKenmerken,
  heeftTijd,
  heeftZonderJaar,
  KENMERKEN,
  limitTyped,
  MAX_AANTAL,
  MAX_NAAM,
  MAX_NOTITIE,
  MAX_TEKST,
  staatInAgenda,
  type Details,
  type Item,
  type Kenmerken,
  type Lijstje,
} from './lists'
import { doelen, IN_LIJST, LIJST_PREFIX, staatInGoogle, type GoogleOpslag, type Soort } from './google'
import { MoreAbove, MoreBelow } from './MoreItems'
import { SyncKeuze } from './SyncKeuze'
import { useScrollList, type Grip } from './scrollList'
import { schermAanKan, useSchermAan } from './schermAan'
import { gesprokenMoment } from './spraakDatum'
import { spokenTekst } from './speech'

// Zo ver (in pixels) veeg je een item naar links om het weg te gooien (F7).
const SWIPE_DELETE = 80
// Pas na zoveel pixels beslissen we of de vinger horizontaal (vegen) of verticaal (scrollen) beweegt.
const SWIPE_LOCK = 10

/** Een melding onderaan; `vast` blijft staan tot je hem sluit (F35). */
/** Hoe lang je weggooien van items ongedaan kunt maken (F8), zoals een lijstje (F12). */
const UNDO_SECONDEN = 10

/** Een veld in het vak van een item waarin je kunt inspreken (F46). */
type Veld = 'tekst' | 'aantal' | 'datum' | 'notitie'

const VELD_NAAM: Record<Veld, string> = {
  tekst: 'Omschrijving',
  aantal: 'Aantal',
  datum: 'Datum',
  notitie: 'Notitie',
}

const VELD_UITLEG: Record<Veld, string> = {
  tekst: 'Zeg wat het item is',
  aantal: 'Zeg het aantal, bijvoorbeeld 3 of 500 gram',
  datum: 'Zeg de datum, bijvoorbeeld morgen of 25 november om 14:30',
  notitie: 'Zeg je notitie',
}

export type Notice = {
  kind: 'ok' | 'error'
  text: string
  vast?: boolean
  /** Hoort bij wat je net typte: de melding staat direct onder het veld (AC43). */
  bijInvoer?: boolean
  /** Hoort bij dit item, dat je in de regel aanpaste: de melding staat eronder (AC43). */
  itemId?: string
  /** Hoort bij het datumveld in het vak van een item (AC43). */
  veld?: 'datum'
}

interface Props {
  lijstje: Lijstje
  notice: Notice | null
  onCloseNotice: () => void
  onAdd: (text: string) => void
  onToggle: (id: string) => void
  /** `false`: de nieuwe tekst staat er al op. */
  onEdit: (id: string, text: string) => boolean
  onRemove: (id: string) => void
  onMove: (from: number, to: number) => void
  onClear: (which: 'af' | 'alles') => void
  /** Zet de items terug zoals ze waren vóór het weggooien (F8). */
  onUndoClear: (items: Item[]) => void
  onBack: () => void
  mic: {
    show: boolean
    listening: boolean
    /** Met `inVak` gaat wat je zegt naar een veld van het open vak (F46). */
    start: (inVak?: (gezegd: string) => void) => void
    stop: () => void
  }
  /** Tekst en kenmerken van een item bewaren uit het vak met de kenmerken (F42). */
  /** `false`: niet bewaard (de tekst staat er al op); het vak blijft open. */
  onDetails: (id: string, tekst: string, details: Details) => boolean
  /**
   * Een nieuw item met kenmerken uit het vak Nieuw item (F42); geeft id en tekst van het nieuwe item, of `null` als
   * het niet kan (de melding staat dan onderaan).
   */
  onAddDetails: (tekst: string, details: Details) => { id: string; tekst: string } | null
  /** Een foutmelding onderaan, bijv. bij een datum die de app niet kent (F33). */
  /** Een foutmelding in het vak; `veld` zegt onder welk veld hij staat (AC43). */
  onFout: (text: string, veld?: 'datum') => void
  /**
   * De agenda van het lijstje kiezen en, met een item, dat item erin zetten met de datum (en tijd) die je ziet (F34).
   * `titel` is de tekst van het item, ook als die net is gewijzigd of het item net is gemaakt.
   */
  onAgenda: (agenda: AgendaKeuze | null, itemId: string | null, wanneer?: string, titel?: string) => void
  /** De melding met herinneringen (F36). */
  reminders?: ReactNode
  /**
   * Nieuwe naam en kenmerken voor het lijstje, en met Google, automatisch de schakelaar Alle items met een datum;
   * `false` als de naam niet kan (de melding staat dan onderaan) (F37, F41, F48).
   */
  onInstellen: (naam: string, kenmerken: Kenmerken, googleAlle?: boolean, schermAan?: boolean) => boolean
  /** Google, automatisch: de schakelaar Items met een datum (F48). */
  onGoogleAlle: (alle: boolean) => void
  /** Google, automatisch: de schakelaar Het hele lijstje (F52). */
  onGoogleLijst: (heel: boolean) => void
  /** Google, automatisch (F48, F49). */
  google: {
    /** Is Google, automatisch in deze versie ingesteld? */
    beschikbaar: boolean
    ingelogd: boolean
    opslag: GoogleOpslag
    /** Inloggen bij een tik; `true` als het gelukt is. */
    inloggen: () => Promise<boolean>
    uitloggen: () => void
    /** Bij het omzetten: deze items in Google laten staan (F48). */
    laatStaan: (itemIds: string[]) => void
  }
}

interface RowProps {
  item: Item
  /** Hoeveel pixels de regel omhoog of omlaag staat tijdens het verslepen. */
  shift: number
  dragging: boolean
  onToggle: () => void
  onEdit: (text: string) => boolean
  /** Een foutmelding onder dit item (AC43). */
  fout: ReactNode
  onRemove: () => void
  grip: Grip
  /** Een item met een datum op een lijstje op datum: geen greep om te verplaatsen (F33). */
  opDatum: boolean
  /** De kenmerken die aan staan (Tijd alleen samen met Datum). */
  kenmerken: Required<Kenmerken>
  /** Opent het vak met de kenmerken (F42); zonder kenmerken pas je de tekst in de regel zelf aan (F27). */
  onOpen: (() => void) | null
  /** Het opengeschoven kaartje van dit item, met de velden van de kenmerken (F42); `null` als het dicht is. */
  vak: ReactNode
  /** Staat het item zo in Google Agenda of Google Tasks (F48)? */
  inGoogle: Soort | null
}

/**
 * Eén item: vastpakken om te verplaatsen (F28), het rondje om af te vinken (F6), de tekst om aan te passen (F27,
 * F42), het kruisje of naar links vegen om weg te gooien (F7). Met kenmerken ook het aantal, de datum en de notitie.
 */
function ItemRow({
  item,
  shift,
  dragging,
  onToggle,
  onEdit,
  onRemove,
  grip,
  opDatum: gesorteerd,
  kenmerken,
  onOpen,
  fout,
  vak,
  inGoogle,
}: RowProps) {
  const [dx, setDx] = useState(0)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(item.tekst)
  const touch = useRef<{ x: number; y: number; dir: 'h' | 'v' | null } | null>(null)
  const wanneer = kenmerken.datum && item.wanneer ? zichtbaar(item.wanneer, kenmerken.tijd) : undefined
  const jaarlijks = kenmerken.zonderJaar
  const inAgenda = kenmerken.datum && staatInAgenda(item, kenmerken.tijd)
  const aantal = kenmerken.aantal ? item.aantal : undefined
  const notitie = kenmerken.notitie ? item.notitie : undefined

  function onTouchStart(e: TouchEvent) {
    if (editing) return
    const t = e.touches[0]
    touch.current = { x: t.clientX, y: t.clientY, dir: null }
  }

  function onTouchMove(e: TouchEvent) {
    const start = touch.current
    if (!start) return
    const t = e.touches[0]
    const x = t.clientX - start.x
    const y = t.clientY - start.y
    if (!start.dir) {
      if (Math.abs(x) < SWIPE_LOCK && Math.abs(y) < SWIPE_LOCK) return
      start.dir = Math.abs(x) > Math.abs(y) ? 'h' : 'v'
    }
    if (start.dir === 'h') setDx(Math.min(0, x))
  }

  function onTouchEnd() {
    const swiped = touch.current?.dir === 'h' && dx <= -SWIPE_DELETE
    touch.current = null
    setDx(0)
    if (swiped) onRemove()
  }

  function startEditing() {
    setText(item.tekst)
    setEditing(true)
  }

  function save(e?: FormEvent) {
    e?.preventDefault()
    if (!editing) return
    // Met Enter en een tekst die er al op staat blijft het veld open, met de melding eronder (AC43).
    const goed = text.trim() === item.tekst || onEdit(text)
    if (goed || !e) setEditing(false)
  }

  if (vak) {
    // Het kaartje van het item is opengeschoven: de regel zelf is het vak (F42).
    return (
      <li className="item open" data-id={item.id}>
        {vak}
      </li>
    )
  }

  const style = dx
    ? { transform: `translateX(${dx}px)`, transition: 'none' }
    : dragging
      ? { transform: `translateY(${shift}px)`, transition: 'none' }
      : shift
        ? { transform: `translateY(${shift}px)` }
        : undefined

  return (
    <li
      className={['item', item.af && 'done', dragging && 'dragging'].filter(Boolean).join(' ')}
      data-id={item.id}
      style={style}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        touch.current = null
        setDx(0)
      }}
    >
      {gesorteerd ? (
        // Het item staat op datum; verplaatsen kan dan niet (F33).
        <span className="item-grip" aria-hidden />
      ) : (
        <button
          type="button"
          className="item-grip"
          aria-label={`${item.tekst} verplaatsen`}
          aria-description="Sleep omhoog of omlaag, of gebruik de pijltjestoetsen"
          // Vastpakken is geen vegen om weg te gooien.
          onTouchStart={(e) => e.stopPropagation()}
          {...grip}
        >
          <GripVertical size={18} strokeWidth={1.75} aria-hidden />
        </button>
      )}
      <button type="button" className="item-check" aria-label={item.tekst} aria-pressed={item.af} onClick={onToggle}>
        <span className="check" aria-hidden>
          {item.af && <Check size={16} strokeWidth={2.5} />}
        </span>
      </button>
      <div className="item-body">
        {editing ? (
          <form className="item-edit" onSubmit={save}>
            <input
              type="text"
              aria-label="Item aanpassen"
              enterKeyHint="done"
              autoComplete="off"
              autoFocus
              maxLength={MAX_TEKST}
              value={text}
              // Ook hier zelf afkappen: het toetsenbord van Android houdt zich niet altijd aan maxLength (F27).
              onChange={(e) => setText(e.target.value.slice(0, MAX_TEKST))}
              onBlur={() => save()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false)
              }}
            />
          </form>
        ) : (
          <button
            type="button"
            className="item-text"
            aria-label={`${item.tekst} aanpassen`}
            onClick={onOpen ?? startEditing}
          >
            <span className="item-line">
              {aantal && <span className="item-aantal">{aantal}</span>}
              <span className="item-tekst">{item.tekst}</span>
            </span>
            {wanneer && (
              <span className={isVoorbij(wanneer, undefined, jaarlijks) ? 'item-when past' : 'item-when'}>
                {/* Vóór de datum: staat het item in Google Agenda, Google Tasks of je agenda (F34, F48)? */}
                {inGoogle === 'agenda' && (
                  <CalendarCheck
                    className="item-in-agenda"
                    size={14}
                    strokeWidth={2}
                    aria-label="staat in Google Agenda"
                  />
                )}
                {inGoogle === 'tasks' && (
                  <ListChecks className="item-in-agenda" size={14} strokeWidth={2} aria-label="staat in Google Tasks" />
                )}
                {inAgenda && !inGoogle && (
                  <CalendarCheck className="item-in-agenda" size={14} strokeWidth={2} aria-label="staat in je agenda" />
                )}
                {formatWanneer(wanneer, undefined, jaarlijks)}
              </span>
            )}
            {notitie && <span className="item-note">{notitie}</span>}
          </button>
        )}
        {fout}
      </div>
      <button type="button" className="item-delete" aria-label={`${item.tekst} weggooien`} onClick={onRemove}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </li>
  )
}

/** Het vak met de kenmerken van een item: wat er in de velden staat. `id` is `null` bij een nieuw item. */
interface Detail {
  id: string | null
  tekst: string
  datum: string
  tijd: string
  notitie: string
  aantal: string
  /** Afgevinkt; wordt bewaard met Bewaren (F42, vanaf versie 1.8.2). */
  af: boolean
  /** Met Google, automatisch: de schakelaar In Google Agenda / In Google Tasks (F48). */
  google: boolean
}

/**
 * Een veld om een datum of tijd te typen, met rechts in het veld een icoontje dat de kiezer van de telefoon opent
 * (F33). De kiezer hoort bij een onzichtbaar datum- of tijdveld eronder.
 */
function MomentVeld({
  soort,
  waarde,
  onChange,
  disabled,
  zonderJaar = false,
  kruisje,
}: {
  soort: 'datum' | 'tijd'
  /** Een kruisje in het veld, vóór het kalendertje (vanaf versie 1.8.1). */
  kruisje?: ReactNode
  /** Datum zonder jaar: alleen dag en maand (F44). */
  zonderJaar?: boolean
  waarde: string
  onChange: (tekst: string) => void
  disabled?: boolean
}) {
  const picker = useRef<HTMLInputElement>(null)
  const datum = soort === 'datum'
  const gelezen = datum ? (zonderJaar ? leesDagMaand(waarde) : leesDatum(waarde)) : leesTijd(waarde)
  return (
    <span className="moment-veld">
      <input
        type="text"
        inputMode="numeric"
        aria-label={datum ? 'Datum' : 'Tijd'}
        placeholder={datum ? (zonderJaar ? 'dd-mm' : 'dd-mm-jjjj') : 'uu:mm'}
        autoComplete="off"
        enterKeyHint="done"
        maxLength={datum ? 10 : 5}
        disabled={disabled}
        value={waarde}
        onChange={(e) => onChange(e.target.value)}
        // Netjes schrijven zodra je het veld verlaat: "2511" wordt "25-11-2026", "930" wordt "09:30".
        onBlur={() => {
          if (gelezen) onChange(datum ? datumTekst(gelezen, zonderJaar) : gelezen)
        }}
      />
      <input
        ref={picker}
        className="moment-kiezer"
        type={datum ? 'date' : 'time'}
        tabIndex={-1}
        aria-hidden
        disabled={disabled}
        value={gelezen ?? ''}
        onChange={(e) =>
          onChange(e.target.value ? (datum ? datumTekst(e.target.value, zonderJaar) : e.target.value) : '')
        }
      />
      {kruisje}
      <button
        type="button"
        className="moment-open"
        aria-label={datum ? 'Datum kiezen' : 'Tijd kiezen'}
        disabled={disabled}
        onClick={() => openPicker(picker.current)}
      >
        {datum ? (
          <CalendarDays size={17} strokeWidth={1.75} aria-hidden />
        ) : (
          <Clock size={17} strokeWidth={1.75} aria-hidden />
        )}
      </button>
    </span>
  )
}

/** Opent de kiezer van de telefoon (F33). */
function openPicker(input: HTMLInputElement | null) {
  if (!input) return
  try {
    input.showPicker()
  } catch {
    input.focus()
  }
}

/** Het scherm van één lijstje (F1 t/m F8, F15, F27, F28, F41, F42). */
export default function ListView({
  lijstje,
  notice,
  onCloseNotice,
  onAdd,
  onToggle,
  onEdit,
  onRemove,
  onMove,
  onClear,
  onUndoClear,
  onBack,
  mic,
  onDetails,
  onAddDetails,
  onFout,
  onAgenda,
  reminders,
  onInstellen,
  onGoogleAlle,
  onGoogleLijst,
  google,
}: Props) {
  const [text, setText] = useState('')
  // Naam en kenmerken van het lijstje, via de schuifjesknop (F37, F41).
  const [instellen, setInstellen] = useState<{
    naam: string
    kenmerken: Kenmerken
    schermAan: boolean
  } | null>(null)
  // Scherm aan houden zolang dit lijstje open is (F54).
  useSchermAan(lijstje.schermAan === true)
  // De vraag om in te loggen bij Google, voordat Google, automatisch de agenda wordt (F49).
  const [googleVraag, setGoogleVraag] = useState(false)
  // Omzetten van Google, automatisch naar een andere keuze, of Datum uit: wat met de items die in Google staan (F48)?
  // `verder` doet daarna het omzetten zelf.
  const [omzetVraag, setOmzetVraag] = useState<{ keys: string[]; aantal: number; verder: () => void } | null>(null)
  /** Wat van dit lijstje in Google staat: met `heel` ook de eigen takenlijst en de taken daarin (F52). */
  const inGoogleVan = (heel: boolean) => {
    const keys = Object.keys(google.opslag).filter((k) =>
      heel
        ? k === LIJST_PREFIX + lijstje.id || lijstje.items.some((i) => k === i.id || k === i.id + IN_LIJST)
        : lijstje.items.some((i) => k === i.id),
    )
    const aantal = lijstje.items.filter((i) => keys.includes(i.id) || keys.includes(i.id + IN_LIJST)).length
    return { keys, aantal }
  }
  const googleAuto = lijstje.agenda === GOOGLE_AUTO
  const googleAlle = lijstje.googleAlle !== false
  // De keuze van de agenda: `voor` is het item dat daarna in de agenda gaat (met `wanneer`), of `null` (F34).
  const [choosing, setChoosing] = useState<{
    voor: string | null
    wanneer?: string
    titel?: string
  } | null>(null)
  // Het vak met de kenmerken van een item (F42).
  const [detail, setDetail] = useState<Detail | null>(null)
  const detailItem = detail ? lijstje.items.find((i) => i.id === detail.id) : undefined
  const datum = heeftDatum(lijstje)
  const tijd = heeftTijd(lijstje)
  const zonderJaar = heeftZonderJaar(lijstje)
  const kenmerken: Required<Kenmerken> = {
    datum,
    zonderJaar,
    tijd,
    notitie: lijstje.kenmerken?.notitie === true,
    aantal: lijstje.kenmerken?.aantal === true,
  }
  const metKenmerken = heeftKenmerken(lijstje)
  // Met Datum staat een lijstje op datum (F33).
  const items = datum ? opDatum(lijstje.items, zonderJaar) : lijstje.items
  const hasDone = items.some((i) => i.af)
  const input = useRef<HTMLInputElement>(null)
  const invoerKlaarzetten = useRef(false)
  // Met Datum staan de items met een datum vast bovenaan; de items zonder datum versleep je onder elkaar (F28, F33).
  const vast = datum ? items.filter((i) => i.wanneer).length : 0
  function verplaats(from: number, to: number) {
    if (!datum) return onMove(from, to)
    // Van de plek op het scherm naar de plek in het lijstje: de items met een datum staan er tussendoor.
    onMove(lijstje.items.indexOf(items[from]), lijstje.items.indexOf(items[to]))
  }
  const scroll = useScrollList(items, verplaats, vast)
  const { header, list, addRow, bottom, hidden } = scroll

  function submit(e: FormEvent) {
    e.preventDefault()
    if (text.trim()) onAdd(text)
    setText('')
    // Het veld blijft geselecteerd, zodat je meteen het volgende item typt (F3).
    input.current?.focus()
  }

  /** Sluit de open keuzes in de titelbalk; er staat er steeds hoogstens één open. */
  function closeAll() {
    setChoosing(null)
    setDetail(null)
    setInstellen(null)
    setGoogleVraag(false)
  }

  function openDetail(item: Item) {
    closeAll()
    const w = item.wanneer ?? ''
    setDetail({
      id: item.id,
      tekst: item.tekst,
      datum: w ? datumTekst(w.slice(0, 10), zonderJaar) : '',
      tijd: w.slice(11, 16),
      notitie: item.notitie ?? '',
      aantal: item.aantal ?? '',
      af: item.af,
      google: item.google ?? googleAlle,
    })
  }

  /**
   * De datum en tijd uit het vak; met Tijd uit blijft een eerder ingevulde tijd bewaard (F41, F42). `null` als je
   * een datum of tijd typte die de app niet kent.
   */
  function detailWanneer(d: Detail): string | undefined | null {
    // Zonder jaar: dag en maand van dit jaar; het jaar zie en gebruik je niet (F44).
    const dag = zonderJaar ? leesDagMaand(d.datum) : leesDatum(d.datum)
    const uur = tijd ? leesTijd(d.tijd) : (detailItem?.wanneer?.slice(11, 16) ?? '')
    if (dag === null || uur === null) return null
    if (!dag) return undefined
    return uur ? `${dag}T${uur}` : dag
  }

  /**
   * Bewaart het vak met de kenmerken (of maakt het nieuwe item) en zet het item zo nodig meteen in de agenda
   * (F34, F42).
   */
  function saveDetail(enAgenda: boolean) {
    if (!detail) return
    const wanneer = detailWanneer(detail)
    if (wanneer === null) {
      // Het vak blijft open, zodat je het verbetert.
      onFout(
        (zonderJaar ? leesDagMaand(detail.datum) : leesDatum(detail.datum)) === null
          ? `Die datum ken ik niet. Typ bijvoorbeeld ${zonderJaar ? '25-11' : `25-11-${new Date().getFullYear()}`}.`
          : 'Die tijd ken ik niet. Typ bijvoorbeeld 09:30.',
        'datum',
      )
      return
    }
    const details = {
      wanneer,
      notitie: detail.notitie,
      aantal: detail.aantal,
      ...(googleAuto && { google: detail.google }),
    }
    let item: { id: string; tekst: string }
    if (detail.id === null) {
      // Een leeg veld of een item dat er al op staat: het vak blijft open, met de melding onderaan.
      const nieuw = onAddDetails(detail.tekst, details)
      if (!nieuw) return
      item = nieuw
      if (detail.af) onToggle(nieuw.id)
      // Klaar voor het volgende item (F3): de invoerregel komt terug zodra het kaartje dicht is.
      invoerKlaarzetten.current = true
    } else {
      if (!onDetails(detail.id, detail.tekst, details)) return
      if (detailItem && detail.af !== detailItem.af) onToggle(detail.id)
      item = {
        id: detail.id,
        tekst: detail.tekst.trim() || (detailItem?.tekst ?? ''),
      }
    }
    setDetail(null)
    if (enAgenda && wanneer) {
      const zien = zichtbaar(wanneer, tijd)
      // Een vaste agenda: meteen erin; nog niets gekozen of Per item kiezen: eerst vragen welke (F34).
      if (lijstje.agenda && lijstje.agenda !== PER_ITEM) onAgenda(lijstje.agenda, item.id, zien, item.tekst)
      else setChoosing({ voor: item.id, wanneer: zien, titel: item.tekst })
    }
  }

  /** Begin je te typen op een lijstje met kenmerken, dan opent het vak Nieuw item met wat je typte (F42). */
  /** Gooit items weg; 10 seconden lang kan dat ongedaan worden (F8). */
  function clear(which: 'af' | 'alles') {
    const weg = which === 'alles' ? lijstje.items.length : lijstje.items.filter((i) => i.af).length
    setWeggegooid({ items: lijstje.items, aantal: weg })
    onClear(which)
  }

  function startNew(value: string) {
    closeAll()
    setDetail({
      id: null,
      tekst: value.slice(0, MAX_TEKST),
      datum: '',
      tijd: '',
      notitie: '',
      aantal: '',
      af: false,
      google: googleAlle,
    })
  }

  function choose(agenda: AgendaKeuze) {
    const voor = choosing?.voor ?? null
    const wanneer = choosing?.wanneer
    const titel = choosing?.titel
    setChoosing(null)
    if (agenda === GOOGLE_AUTO && !google.beschikbaar) {
      onFout('Google, automatisch is in deze versie nog niet ingesteld.')
      return
    }
    // Nog niet ingelogd: eerst vragen (F49).
    if (agenda === GOOGLE_AUTO && !google.ingelogd) {
      setGoogleVraag(true)
      return
    }
    // Van Google, automatisch naar iets anders, met items in Google: eerst vragen wat ermee moet (F48).
    if (voor === null && googleAuto && agenda !== GOOGLE_AUTO) {
      const { keys, aantal } = inGoogleVan(true)
      if (keys.length > 0) {
        setOmzetVraag({ keys, aantal, verder: () => onAgenda(agenda, null) })
        return
      }
    }
    onAgenda(agenda, voor, wanneer, titel)
  }

  /** Antwoord op de vraag bij het omzetten: de items in Google laten staan of weghalen (F48). */
  function omzetten(laten: boolean) {
    if (!omzetVraag) return
    if (laten) google.laatStaan(omzetVraag.keys)
    omzetVraag.verder()
    setOmzetVraag(null)
  }

  /** Inloggen bij Google vanuit de vraag; gelukt, dan wordt Google, automatisch de agenda van het lijstje (F49). */
  function googleInloggen() {
    setGoogleVraag(false)
    void google.inloggen().then((ok) => {
      if (ok) onAgenda(GOOGLE_AUTO, null)
      else onFout('Inloggen bij Google is niet gelukt. Probeer het opnieuw.')
    })
  }

  const detailZien = detail ? (detailWanneer(detail) ?? undefined) : undefined

  // Staat er een vak open in de titelbalk, dan scrolt het lijstje erachter niet mee. Het kaartje van een item staat
  // in het lijstje zelf; dan scrolt het lijstje gewoon (F42).
  const vakOpen = instellen !== null || choosing !== null || googleVraag || omzetVraag !== null
  useEffect(() => {
    if (!vakOpen) return
    document.documentElement.classList.add('vak-open')
    return () => document.documentElement.classList.remove('vak-open')
  }, [vakOpen])
  useEffect(() => {
    if (detail === null && invoerKlaarzetten.current) {
      invoerKlaarzetten.current = false
      input.current?.focus()
    }
  }, [detail])

  // Het open kaartje helemaal in beeld: onder de titelbalk en boven de meldingen (of het toetsenbord) (F42).
  const kaartjeOpen = detail === null ? null : (detail.id ?? 'nieuw')
  useEffect(() => {
    if (kaartjeOpen === null) return
    function inBeeld() {
      const el = list.current?.querySelector('.item.open')
      const pagina = document.scrollingElement
      if (!el || !pagina) return
      const r = el.getBoundingClientRect()
      const boven = (header.current?.getBoundingClientRect().bottom ?? 0) + 8
      const onder = (window.visualViewport?.height ?? window.innerHeight) - 8
      if (r.bottom > onder) pagina.scrollTop += Math.min(r.bottom - onder, r.top - boven)
      else if (r.top < boven) pagina.scrollTop -= boven - r.top
    }
    const frame = requestAnimationFrame(inBeeld)
    // Gaat het toetsenbord open, dan wordt het scherm kleiner: nog eens in beeld brengen.
    window.visualViewport?.addEventListener('resize', inBeeld)
    return () => {
      cancelAnimationFrame(frame)
      window.visualViewport?.removeEventListener('resize', inBeeld)
    }
  }, [kaartjeOpen, list, header])

  const detailInAgenda =
    !googleAuto && detailItem?.inAgenda && detailZien && zichtbaar(detailZien, tijd) === detailItem.inAgenda
  // Met een tijd naar Google Agenda, anders naar Google Tasks (F48).
  const googleNaarAgenda = Boolean(detail && tijd && detail.datum && detail.tijd)
  const gewenst = googleAuto ? doelen([lijstje], undefined, google.opslag) : null
  const heel = heelInGoogle(lijstje)

  // Een korte foutmelding staat bij het veld waarin je typt: in het open vak, anders onder de invoerregel (F5).
  const fout = notice && ((notice.kind === 'error' && !notice.vast) || notice.bijInvoer) ? notice.text : null
  const foutRegel = fout && (
    <p className={notice?.kind === 'error' ? 'invoer-fout' : 'invoer-fout ok'} role="status" aria-live="polite">
      {fout}
    </p>
  )
  const foutInVak = instellen !== null || detail !== null
  const datumFout = notice?.veld === 'datum'
  // Luistert de microfoon voor het veld Omschr in het vak (F46)?
  const [dicteert, setDicteert] = useState<Veld | null>(null)
  // De items van vóór het weggooien, voor Ongedaan maken; na 10 seconden is het definitief (F8).
  const [weggegooid, setWeggegooid] = useState<{
    items: Item[]
    aantal: number
  } | null>(null)
  const [nog, setNog] = useState(UNDO_SECONDEN)
  useEffect(() => {
    if (!weggegooid) return
    setNog(UNDO_SECONDEN)
    const start = Date.now()
    const tick = setInterval(() => setNog(Math.max(0, Math.ceil(UNDO_SECONDEN - (Date.now() - start) / 1000))), 250)
    const timer = setTimeout(() => setWeggegooid(null), UNDO_SECONDEN * 1000)
    return () => {
      clearInterval(tick)
      clearTimeout(timer)
    }
  }, [weggegooid])
  useEffect(() => {
    if (!mic.listening) setDicteert(null)
  }, [mic.listening])
  const onderaan = fout ? null : notice

  /** Verwerkt wat je in een veld van het vak insprak (F46). */
  function gezegd(veld: Veld, tekst: string) {
    const t = tekst.trim()
    if (!t) {
      onFout('Ik verstond niets. Probeer het opnieuw.', veld === 'datum' ? 'datum' : undefined)
      return
    }
    if (veld === 'datum') {
      const m = gesprokenMoment(t, zonderJaar)
      if (!m) {
        onFout(
          `Die datum verstond ik niet. Zeg bijvoorbeeld ${tijd ? '25 november om 14:30' : 'morgen of 25 november'}.`,
          'datum',
        )
        return
      }
      setDetail((d) =>
        d
          ? {
              ...d,
              ...(m.datum && { datum: datumTekst(m.datum, zonderJaar) }),
              ...(tijd && m.tijd && { tijd: m.tijd }),
            }
          : d,
      )
      return
    }
    const zonderPunt = t.replace(/[.!?]+$/, '').trim()
    setDetail((d) => {
      if (!d) return d
      if (veld === 'tekst') return { ...d, tekst: spokenTekst([t]) }
      if (veld === 'aantal') return { ...d, aantal: zonderPunt.slice(0, MAX_AANTAL) }
      // Een notitie vult aan wat er al stond; een nieuwe notitie begint met een hoofdletter.
      const oud = d.notitie.trim()
      const zin = oud ? t : t.charAt(0).toLocaleUpperCase('nl') + t.slice(1)
      return {
        ...d,
        notitie: (oud ? `${oud} ${zin}` : zin).slice(0, MAX_NOTITIE),
      }
    })
  }

  /** Een kruisje rechts in een veld van het kaartje, dat het veld leegmaakt (F42). */
  function leegKnop(label: string, leeg: boolean, onClick: () => void) {
    return (
      <button type="button" className="veld-leeg" aria-label={label} disabled={leeg} onClick={onClick}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    )
  }

  /** Een kleine microfoon in een veld van het vak (F46). */
  function veldMic(veld: Veld) {
    if (!mic.show) return null
    const luistert = mic.listening && dicteert === veld
    return (
      <button
        type="button"
        className={luistert ? 'tekst-mic listening' : 'tekst-mic'}
        aria-label={luistert ? 'Stoppen met luisteren' : `${VELD_NAAM[veld]} inspreken`}
        aria-pressed={luistert}
        onClick={(e) => {
          e.preventDefault()
          if (mic.listening) mic.stop()
          else {
            if (fout) onCloseNotice()
            setDicteert(veld)
            mic.start((t) => gezegd(veld, t))
          }
        }}
      >
        <Mic size={17} strokeWidth={2} aria-hidden />
      </button>
    )
  }

  /** Het open kaartje van een item of van een nieuw item, met de velden van de kenmerken (F42). */
  function itemVak() {
    if (!detail) return null
    return (
      <section
        className="item-vak"
        aria-label={detailItem ? `Details van ${detailItem.tekst}` : 'Nieuw item'}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDetail(null)
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveDetail(false)
          }}
        >
          {/* De regel van het item zelf: de tekst wordt een veld, zoals bij een gewoon lijstje (F27). */}
          <div className="vak-rij">
            <span className="item-grip" aria-hidden />
            {/* Afvinken kan ook in het kaartje; het wordt bewaard met Bewaren (F42). */}
            <button
              type="button"
              className="item-check"
              aria-label="Afvinken"
              aria-pressed={detail.af}
              onClick={() => setDetail({ ...detail, af: !detail.af })}
            >
              <span className={detail.af ? 'check aan' : 'check'} aria-hidden>
                {detail.af && <Check size={16} strokeWidth={2.5} />}
              </span>
            </button>
            <span className="tekst-veld">
              <input
                type="text"
                aria-label="Tekst"
                enterKeyHint="done"
                autoComplete="off"
                maxLength={MAX_TEKST}
                // Een nieuw item: verder typen in dit veld (F42).
                autoFocus={detail.id === null}
                value={detail.tekst}
                onChange={(e) =>
                  setDetail({
                    ...detail,
                    tekst: e.target.value.slice(0, MAX_TEKST),
                  })
                }
              />
              {leegKnop('Tekst weghalen', !detail.tekst, () => setDetail({ ...detail, tekst: '' }))}
              {veldMic('tekst')}
            </span>
          </div>
          {!datumFout && foutRegel}
          {/* Daaronder schuiven de velden van de kenmerken open (F42). */}
          <div className="uitklap">
            {kenmerken.aantal && (
              <label className="field">
                <span>Aantal</span>
                <span className="tekst-veld">
                  <input
                    type="text"
                    aria-label="Aantal"
                    placeholder="bijv. 2 of 500 g"
                    enterKeyHint="done"
                    autoComplete="off"
                    maxLength={MAX_AANTAL}
                    value={detail.aantal}
                    onChange={(e) =>
                      setDetail({
                        ...detail,
                        aantal: e.target.value.slice(0, MAX_AANTAL),
                      })
                    }
                  />
                  {leegKnop('Aantal weghalen', !detail.aantal, () => setDetail({ ...detail, aantal: '' }))}
                  {veldMic('aantal')}
                </span>
              </label>
            )}
            {datum && (
              // Datum en tijd op één regel; tikken op een veld opent de kiezer van de telefoon (F33).
              <div className="field">
                <span>Datum</span>
                <div className={tijd ? 'date-field met-tijd' : 'date-field'}>
                  <MomentVeld
                    soort="datum"
                    zonderJaar={zonderJaar}
                    kruisje={leegKnop(
                      tijd ? 'Datum en tijd weghalen' : 'Datum weghalen',
                      !detail.datum && !detail.tijd,
                      () => setDetail({ ...detail, datum: '', tijd: '' }),
                    )}
                    waarde={detail.datum}
                    onChange={(datum) => setDetail({ ...detail, datum })}
                  />
                  {tijd && (
                    <MomentVeld
                      soort="tijd"
                      waarde={detail.tijd}
                      // Een tijd hoort bij een datum (F41).
                      disabled={!detail.datum}
                      onChange={(t) => setDetail({ ...detail, tijd: t })}
                    />
                  )}
                  {veldMic('datum')}
                </div>
              </div>
            )}
            {datum && datumFout && foutRegel}
            {kenmerken.notitie && (
              <label className="field">
                <span>Notitie</span>
                <span className="tekst-veld notitie-veld">
                  <textarea
                    aria-label="Notitie"
                    rows={3}
                    maxLength={MAX_NOTITIE}
                    value={detail.notitie}
                    onChange={(e) =>
                      setDetail({
                        ...detail,
                        notitie: e.target.value.slice(0, MAX_NOTITIE),
                      })
                    }
                  />
                  {leegKnop('Notitie weghalen', !detail.notitie, () => setDetail({ ...detail, notitie: '' }))}
                  {veldMic('notitie')}
                </span>
              </label>
            )}
            {detailInAgenda && detailItem?.inAgenda && (
              <p>
                Staat al in je agenda op {formatWanneer(detailItem.inAgenda, undefined, zonderJaar)}
                {zonderJaar && ' (elk jaar)'}.
              </p>
            )}
            {datum && googleAuto && !(heel && !googleNaarAgenda) && (
              // Google, automatisch: een schakelaar in plaats van In agenda zetten (F48).
              <div className="kenmerken google-kenmerk">
                <label className={detail.datum ? 'kenmerk' : 'kenmerk off'}>
                  {googleNaarAgenda ? (
                    <CalendarCheck size={20} strokeWidth={1.9} aria-hidden />
                  ) : (
                    <ListChecks size={20} strokeWidth={1.9} aria-hidden />
                  )}
                  <span>{googleNaarAgenda ? 'In Google Agenda' : 'In Google Tasks'}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="herinnering-switch"
                    aria-label={googleNaarAgenda ? 'In Google Agenda' : 'In Google Tasks'}
                    checked={Boolean(detail.datum) && detail.google}
                    disabled={!detail.datum}
                    onChange={(e) => setDetail({ ...detail, google: e.target.checked })}
                  />
                </label>
              </div>
            )}
            <div className="confirm-buttons">
              {datum && !googleAuto && lijstje.agenda !== GEEN && (
                <button
                  type="button"
                  className="wide"
                  // Zonder datum kan het niet; met dezelfde datum zou er een tweede agenda-item komen (F34).
                  disabled={!detail.datum || Boolean(detailInAgenda)}
                  onClick={() => saveDetail(true)}
                >
                  In agenda zetten
                </button>
              )}
              <button type="button" className="cancel-half" onClick={() => setDetail(null)}>
                Annuleren
              </button>
              <button type="submit" className="confirm-yes">
                Bewaren
              </button>
            </div>
          </div>
        </form>
      </section>
    )
  }

  return (
    <main
      className="app list-screen"
      // Een melding bij wat je typte blijft staan tot je weer typt (AC43).
      onInput={() => {
        if (fout) onCloseNotice()
      }}
    >
      <header ref={header} className="list-header">
        <button type="button" className="back-button" aria-label="Terug naar Mijn lijstjes" onClick={onBack}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <h1>
          <span className="title-text">{lijstje.naam}</span>
        </h1>
        <div className="header-actions">
          {/* Naam en kenmerken van het lijstje, links van het prullenbakje (F37, F41). */}
          <button
            type="button"
            className="icon-button"
            aria-label={`Naam en kenmerken van ${lijstje.naam}`}
            aria-expanded={instellen !== null}
            onClick={() => {
              const open = instellen !== null
              closeAll()
              if (!open)
                setInstellen({
                  naam: lijstje.naam,
                  schermAan: lijstje.schermAan === true,
                  kenmerken: {
                    ...kenmerken,
                    tijd: lijstje.kenmerken?.tijd === true,
                    zonderJaar: lijstje.kenmerken?.zonderJaar === true,
                  },
                })
            }}
          >
            <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden />
          </button>
          {/* Weggooien zonder vraag, zoals F7: eerst de afgevinkte, dan alle items (F8). */}
          <button
            type="button"
            className="icon-button met-kruisje"
            aria-label="Afgevinkte items weggooien"
            disabled={!hasDone}
            onClick={() => {
              closeAll()
              clear('af')
            }}
          >
            <CircleCheck size={20} strokeWidth={1.75} aria-hidden />
            <span className="kruisje" aria-hidden>
              <X size={10} strokeWidth={3.5} />
            </span>
          </button>
          <button
            type="button"
            className="icon-button met-kruisje"
            aria-label="Alle items weggooien"
            disabled={items.length === 0}
            onClick={() => {
              closeAll()
              clear('alles')
            }}
          >
            <Trash2 size={20} strokeWidth={1.75} aria-hidden />
            <span className="kruisje" aria-hidden>
              <X size={10} strokeWidth={3.5} />
            </span>
          </button>
        </div>
        {instellen && !omzetVraag && (
          <section className="confirm clear-choice instellen" aria-label="Lijstje aanpassen">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                // Een goede naam: bewaren en sluiten; anders blijft het vak open met de melding onderaan (F37).
                const bewaar = () => {
                  if (onInstellen(instellen.naam, instellen.kenmerken, undefined, instellen.schermAan)) setInstellen(null)
                }
                // Datum uit bij Google, automatisch met items in Google: eerst vragen wat ermee moet (F48).
                const { keys, aantal } =
                  googleAuto && heeftDatum(lijstje) && !instellen.kenmerken.datum
                    ? inGoogleVan(false)
                    : { keys: [], aantal: 0 }
                if (keys.length > 0) setOmzetVraag({ keys, aantal, verder: bewaar })
                else bewaar()
              }}
            >
              <label className="field">
                <span>Naam</span>
                <input
                  type="text"
                  aria-label="Naam van het lijstje"
                  enterKeyHint="done"
                  autoComplete="off"
                  maxLength={MAX_NAAM}
                  value={instellen.naam}
                  onChange={(e) =>
                    setInstellen({
                      ...instellen,
                      naam: e.target.value.slice(0, MAX_NAAM),
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setInstellen(null)
                  }}
                />
              </label>
              {instellen && foutRegel}
              <p className="instellen-uitleg">Extra kenmerken per item</p>
              <div className="kenmerken">
                {KENMERKEN.map((k) => {
                  // Tijd hoort bij een datum: zonder Datum is Tijd uit en niet te kiezen (F41).
                  const uit = (k.id === 'tijd' || k.id === 'zonderJaar') && !instellen.kenmerken.datum
                  return (
                    <label key={k.id} className={uit ? 'kenmerk off' : 'kenmerk'}>
                      <span>{k.label}</span>
                      <input
                        type="checkbox"
                        role="switch"
                        className="herinnering-switch"
                        aria-label={k.label}
                        checked={!uit && instellen.kenmerken[k.id] === true}
                        disabled={uit}
                        onChange={(e) =>
                          setInstellen({
                            ...instellen,
                            kenmerken: {
                              ...instellen.kenmerken,
                              [k.id]: e.target.checked,
                            },
                          })
                        }
                      />
                    </label>
                  )
                })}
              </div>
              <div className="kenmerken scherm-aan">
                <label className={schermAanKan() ? 'kenmerk' : 'kenmerk off'}>
                  <span>Scherm aan houden</span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="herinnering-switch"
                    aria-label="Scherm aan houden"
                    checked={schermAanKan() && instellen.schermAan}
                    disabled={!schermAanKan()}
                    onChange={(e) => setInstellen({ ...instellen, schermAan: e.target.checked })}
                  />
                </label>
              </div>
              <p className="scherm-aan-uitleg">
                {schermAanKan()
                  ? 'Het scherm gaat niet uit zolang dit lijstje open is, bijvoorbeeld in de winkel. Dat kost wat extra batterij.'
                  : 'Dit kan niet op dit toestel of in deze browser.'}
              </p>
              {(instellen.kenmerken.datum || lijstje.agenda === GOOGLE_AUTO) && (
                <p className="instellen-agenda">
                  Synchroniseren of delen: {lijstje.agenda ? keuzeLabel(lijstje.agenda) : 'nog niet gekozen'}{' '}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      setInstellen(null)
                      setChoosing({ voor: null })
                    }}
                  >
                    {lijstje.agenda ? 'Wijzigen' : 'Kiezen'}
                  </button>
                </p>
              )}
              <div className="confirm-buttons">
                <button type="button" className="cancel-half" onClick={() => setInstellen(null)}>
                  Annuleren
                </button>
                <button type="submit" className="confirm-yes">
                  Bewaren
                </button>
              </div>
            </form>
          </section>
        )}
        {choosing && !choosing.voor && (
          // Synchroniseren of delen: drie hoofdkeuzes (F34, F48, F50).
          <SyncKeuze
            naam={lijstje.naam}
            huidig={lijstje.agenda}
            googleAlle={googleAlle}
            heel={heel}
            datum={datum}
            ingelogd={google.ingelogd}
            onInloggen={() => void google.inloggen()}
            onUitloggen={google.uitloggen}
            onAnnuleren={() => setChoosing(null)}
            onBewaren={(keuze, alle, heelLijstje) => {
              if (keuze === GOOGLE_AUTO && alle !== googleAlle) onGoogleAlle(alle)
              if (keuze === GOOGLE_AUTO && heelLijstje !== heel) {
                // Het hele lijstje uit, terwijl het in Google Tasks staat: eerst vragen wat ermee moet (F52).
                const lijst = LIJST_PREFIX + lijstje.id
                const keys = Object.keys(google.opslag).filter(
                  (k) => k === lijst || lijstje.items.some((i) => k === i.id + IN_LIJST),
                )
                if (!heelLijstje && keys.length > 0) {
                  const aantal = lijstje.items.filter((i) => keys.includes(i.id + IN_LIJST)).length
                  setChoosing(null)
                  setOmzetVraag({
                    keys,
                    aantal,
                    verder: () => {
                      onGoogleLijst(false)
                      onAgenda(GOOGLE_AUTO, null)
                    },
                  })
                  return
                }
                onGoogleLijst(heelLijstje)
              }
              choose(keuze)
            }}
          />
        )}
        {choosing?.voor && (
          <section className="confirm clear-choice agenda-choice" aria-label="Agenda kiezen">
            <strong>In welke agenda?</strong>
            <p>
              {lijstje.agenda === PER_ITEM
                ? 'Kies waar je dit item ook op wilt nemen.'
                : `Datums worden altijd in Lijstjes getoond. Kies hieronder waar je ze ook op wilt nemen. Je keuze geldt alleen voor dit lijstje (${lijstje.naam}).`}
            </p>
            <div className="confirm-buttons">
              {AGENDAS.map((a) => (
                <button key={a.id} type="button" onClick={() => choose(a.id)}>
                  {a.label}
                </button>
              ))}
              <button type="button" className="cancel-half" onClick={() => setChoosing(null)}>
                Annuleren
              </button>
            </div>
          </section>
        )}
        {googleVraag && (
          <section className="confirm clear-choice agenda-choice" aria-label="Inloggen bij Google">
            <strong>Inloggen bij Google</strong>
            <p>
              Lijstjes zet je items in Google Agenda en Google Tasks en past ze daar aan als je ze wijzigt, afvinkt of
              weggooit. Log daarvoor één keer in met je Google-account. Je items gaan dan naar Google, verder nergens
              heen.
            </p>
            <div className="confirm-buttons">
              <button type="button" className="cancel-half" onClick={() => setGoogleVraag(false)}>
                Annuleren
              </button>
              <button type="button" className="confirm-yes" onClick={googleInloggen}>
                Inloggen
              </button>
            </div>
          </section>
        )}
        {omzetVraag && (
          <section className="confirm clear-choice agenda-choice" aria-label="Items in Google">
            <strong>Items in Google</strong>
            <p>
              {omzetVraag.aantal === 1
                ? '1 item van dit lijstje staat in Google Agenda of Google Tasks.'
                : `${omzetVraag.aantal} items van dit lijstje staan in Google Agenda of Google Tasks.`}{' '}
              Laat je ze staan, dan past Lijstjes ze daar niet meer aan. Haal je ze weg, dan verdwijnen ze uit Google.
            </p>
            <div className="confirm-buttons drie">
              <button type="button" className="cancel-half" onClick={() => setOmzetVraag(null)}>
                Annuleren
              </button>
              <button type="button" className="cancel-half" onClick={() => omzetten(false)}>
                Weghalen
              </button>
              <button type="button" className="confirm-yes" onClick={() => omzetten(true)}>
                Laten staan
              </button>
            </div>
          </section>
        )}
      </header>

      <MoreAbove
        count={hidden.above}
        words={['item', 'items']}
        headerHeight={scroll.headerHeight}
        onClick={() => scroll.scrollPage(-1)}
      />

      <ul
        ref={list}
        className={detail ? 'items kaartje-open' : 'items'}
        aria-label={`Items op ${lijstje.naam}`}
        // Na verplaatsen schuiven de regels nog even naar hun plek; daarna opnieuw tellen (F29).
        onTransitionEnd={scroll.measure}
      >
        {items.map((item, index) => (
          <ItemRow
            key={item.id}
            item={item}
            shift={scroll.shiftFor(index)}
            dragging={scroll.draggingId === item.id}
            onToggle={() => onToggle(item.id)}
            onEdit={(t) => onEdit(item.id, t)}
            fout={notice?.itemId === item.id && foutRegel}
            onRemove={() => onRemove(item.id)}
            grip={scroll.gripFor(item.id, index)}
            opDatum={datum && !!item.wanneer}
            kenmerken={kenmerken}
            onOpen={metKenmerken ? () => openDetail(item) : null}
            vak={detail?.id === item.id && itemVak()}
            inGoogle={
              gewenst
                ? (staatInGoogle(google.opslag, item.id, gewenst.get(item.id)) ??
                  staatInGoogle(google.opslag, item.id + IN_LIJST, gewenst.get(item.id + IN_LIJST)))
                : null
            }
          />
        ))}
        {/* De invoerregel staat als laatste regel in het lijstje (F3, F15). */}
        {detail?.id === null ? (
          // Het kaartje van het nieuwe item: de invoerregel schuift open (F42).
          <li ref={addRow} className="item add-row open">
            {itemVak()}
          </li>
        ) : (
          <li
            ref={addRow}
            className={hidden.below > 0 ? 'item add-row covering' : 'item add-row'}
            style={{ bottom: scroll.bottomHeight }}
          >
            <MoreBelow count={hidden.below} words={['item', 'items']} onClick={() => scroll.scrollPage(1)} />
            <span className="item-grip" aria-hidden />
            <span className="item-check" aria-hidden>
              <span className="check" />
            </span>
            <form className="add-item" onSubmit={submit}>
              <input
                ref={input}
                type="text"
                aria-label="Item toevoegen"
                placeholder="Item toevoegen"
                enterKeyHint="enter"
                autoComplete="off"
                value={text}
                // Elk item mag maximaal 60 tekens hebben, ook als je er meerdere met komma's typt (F3, F4). Met kenmerken
                // opent het eerste teken het vak Nieuw item, waarin je verder typt (F42).
                onChange={(e) => {
                  if (metKenmerken && e.target.value.trim()) {
                    setText('')
                    startNew(e.target.value)
                  } else setText(limitTyped(e.target.value))
                }}
                // Met kenmerken opent tikken in de invoerregel meteen het vak Nieuw item (F42).
                onClick={() => {
                  if (metKenmerken) startNew('')
                }}
              />
              {mic.show && (
                <button
                  type="button"
                  className={mic.listening ? 'icon-button mic listening' : 'icon-button mic'}
                  aria-label={mic.listening ? 'Stoppen met luisteren' : 'Inspreken'}
                  aria-pressed={mic.listening}
                  onClick={() => {
                    // Inspreken haalt de melding bij wat je typte weg (AC43).
                    if (mic.listening) mic.stop()
                    else if (metKenmerken) {
                      // Met kenmerken opent het vak Nieuw item en wat je zegt, komt in Omschr (F46).
                      if (fout) onCloseNotice()
                      startNew('')
                      setDicteert('tekst')
                      mic.start((t) => gezegd('tekst', t))
                    } else {
                      if (fout) onCloseNotice()
                      mic.start()
                    }
                  }}
                >
                  <Mic size={16} strokeWidth={2} aria-hidden />
                </button>
              )}
            </form>
            {!foutInVak && !notice?.itemId && foutRegel}
          </li>
        )}
      </ul>

      <div ref={bottom} className="bottom">
        {reminders}
        {mic.listening ? (
          <section className="voice" aria-live="polite">
            <p>
              {dicteert ? (
                <>
                  <strong>Luisteren…</strong> {VELD_UITLEG[dicteert]}
                </>
              ) : (
                <>
                  <strong>Luisteren…</strong> Zeg bijvoorbeeld: melk komma brood komma twee pakken koffie
                </>
              )}
            </p>
          </section>
        ) : (
          onderaan && (
            <section className={onderaan.kind === 'error' ? 'voice error' : 'voice'} aria-live="polite">
              <p role="status">{onderaan.text}</p>
              <button type="button" className="voice-close" aria-label="Melding sluiten" onClick={onCloseNotice}>
                <X size={18} strokeWidth={1.75} aria-hidden />
              </button>
            </section>
          )
        )}
        {weggegooid && (
          <section className="voice" aria-live="polite">
            <p role="status">{weggegooid.aantal === 1 ? '1 item' : `${weggegooid.aantal} items`} weggegooid</p>
            <button
              type="button"
              className="undo-button"
              onClick={() => {
                onUndoClear(weggegooid.items)
                setWeggegooid(null)
              }}
            >
              <Undo2 size={18} strokeWidth={1.75} aria-hidden />
              Ongedaan maken
              <span className="undo-count" aria-hidden>
                {nog}
              </span>
            </button>
          </section>
        )}
      </div>
    </main>
  )
}
