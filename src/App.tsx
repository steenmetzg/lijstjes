import { useCallback, useEffect, useRef, useState } from 'react'
import Info from './Info'
import Lists, { type Deleted } from './Lists'
import ListView, { type Notice } from './ListView'
import {
  addItems,
  addMessage,
  editItem,
  loadCurrent,
  loadLijstjes,
  move,
  nameError,
  moveItem,
  newId,
  heeftTijd,
  heeftZonderJaar,
  saveCurrent,
  saveLijstjes,
  zetGoogleUit,
  zetInAgendaGezet,
  capitalize,
  MAX_AANTAL,
  MAX_NOTITIE,
  MAX_TEKST,
  sameText,
  setDetails,
  splitAantal,
  splitTyped,
  staatInAgenda,
  type Details,
  type Kenmerken,
  type Item,
  type Lijstje,
} from './lists'
import { GOOGLE_AUTO, isAgenda, PER_ITEM, volgendeKeer, zetInAgenda, zichtbaar, type AgendaKeuze } from './agenda'
import GoogleMelding from './GoogleMelding'
import type { Terug } from './google'
import { useGoogle } from './useGoogle'
import NewVersion, { Welkom } from './NewVersion'
import { markVersionSeen, teMeldenBijOpenen, welkomGezien, welkomTonen } from './newVersion'
import Reminders from './Reminders'
import { dueItems } from './reminders'
import Settings from './Settings'
import { spraakMogelijk, useAutoBackup, useInstallatieVraag, useSpraak } from 'pwa-basis'
import { backupConfig } from './backup'
import { KEY_PREFIX } from './storageKey'
import { loadSpeechEnabled, saveSpeechEnabled, bestSpoken, spokenName } from './speech'

// Zo lang blijft een melding onderaan het lijstje staan, in milliseconden.
const NOTICE_MS = 5000

export default function App() {
  const [lijstjes, setLijstjes] = useState<Lijstje[]>(loadLijstjes)
  // Het laatst geopende lijstje; `null` zolang er nog nooit een lijstje is geopend.
  const [huidig, setHuidig] = useState<string | null>(() => loadCurrent(lijstjes))
  // De app start met het laatst gebruikte lijstje, of met Mijn lijstjes als er nog geen is (F1).
  const [screen, setScreen] = useState<'lijst' | 'lijstjes' | 'settings' | 'info'>(() =>
    huidig ? 'lijst' : 'lijstjes',
  )
  const [notice, setNotice] = useState<Notice | null>(null)
  // Een lijstje dat op Mijn lijstjes is weggegooid; Mijn lijstjes toont dan Ongedaan maken (F12).
  const [justDeleted, setJustDeleted] = useState<Deleted | null>(null)
  const [speechEnabled, setSpeechEnabled] = useState(loadSpeechEnabled)
  const installPrompt = useInstallatieVraag(KEY_PREFIX)
  // Inspreken in het vak van een item: wat je zegt, komt in het veld Omschr (F46).
  const dicteer = useRef<((gezegd: string) => void) | null>(null)
  const speech = useSpraak(
    'Lijstjes',
    // Op Mijn lijstjes is wat je zegt de naam van een nieuw lijstje (F31), op een lijstje zijn het items (F15).
    (alternatives) => {
      if (dicteer.current) dicteer.current(alternatives[0] ?? '')
      else if (screen === 'lijstjes') createSpoken(spokenName(alternatives))
      else addTexts(bestSpoken(alternatives), true)
    },
    (text) => setNotice({ kind: 'error', text }),
  )
  const lijstje = lijstjes.find((l) => l.id === huidig) ?? lijstjes[0]
  // Google Agenda en Google Tasks gelijk houden met de lijstjes (F48, F49).
  // Bij het openen van een lijstje: items die je bij Google zelf hebt verwijderd, gaan uit (F48).
  const googleVerdwenen = useCallback((ids: string[]) => setLijstjes((all) => zetGoogleUit(all, ids)), [])
  // Het hele lijstje in Google Tasks: in Google afgevinkt of nieuw toegevoegd komt terug in Lijstjes (F52).
  const googleVanLijst = useCallback(
    (lijstjeId: string, wijzig: Terug[], nieuw: Item[]) =>
      setLijstjes((all) =>
        all.map((l) =>
          l.id !== lijstjeId
            ? l
            : {
                ...l,
                items: [
                  ...l.items.map((i) => {
                    const w = wijzig.find((x) => x.itemId === i.id)
                    if (!w) return i
                    const { aantal: _a, notitie: _n, ...rest } = i
                    const aantal = w.aantal !== undefined ? w.aantal.slice(0, MAX_AANTAL) : i.aantal
                    const notitie = w.notitie !== undefined ? w.notitie.slice(0, MAX_NOTITIE) : i.notitie
                    return {
                      ...rest,
                      ...(w.af !== undefined && { af: w.af }),
                      ...(w.tekst && { tekst: w.tekst.slice(0, MAX_TEKST) }),
                      ...(aantal && { aantal }),
                      ...(notitie && { notitie }),
                    }
                  }),
                  ...nieuw,
                ],
              },
        ),
      ),
    [],
  )
  const google = useGoogle(lijstjes, screen === 'lijst' ? (lijstje?.id ?? null) : null, googleVerdwenen, googleVanLijst)
  const [googleMeldingWeg, setGoogleMeldingWeg] = useState(false)
  // Elke dag vanzelf een backup, de eerste keer dat je de app opent (F55).
  const autoBackupMelding = useCallback((m: { kind: 'ok' | 'error'; text: string }) => setNotice(m), [])
  const autoBackup = useAutoBackup(backupConfig(lijstjes, huidig ?? lijstje?.id ?? ''), autoBackupMelding)
  useEffect(() => {
    if (!google.inloggenNodig) setGoogleMeldingWeg(false)
  }, [google.inloggenNodig])
  // Herinneringen (F36): bij het openen van de app, en als je terugkomt in de app, tot je ze sluit.
  const [showReminders, setShowReminders] = useState(true)
  const due = showReminders ? dueItems(lijstjes) : []

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') setShowReminders(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // Welkom bij de allereerste keer openen, tot je hem sluit (F47). Eerst bepalen: daarna wordt er opgeslagen.
  const [welkom, setWelkom] = useState(welkomTonen)
  // Melding na het bijwerken van de app, tot je hem sluit (F45).
  const [newVersion, setNewVersion] = useState(() => {
    const meldingen = teMeldenBijOpenen(__APP_VERSION__)
    return meldingen.length > 0 ? meldingen : null
  })
  useEffect(() => {
    if (newVersion === null) markVersionSeen(__APP_VERSION__)
  }, [newVersion])

  const dueMelding =
    due.length > 0 ? (
      <Reminders
        due={due}
        onOpen={(id) => {
          setShowReminders(false)
          openList(id)
        }}
        onToggle={(lijstjeId, itemId) =>
          update(lijstjeId, (l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, af: true } : i)) }))
        }
        onClose={() => setShowReminders(false)}
      />
    ) : null

  const googleMelding =
    google.inloggenNodig && !googleMeldingWeg ? (
      <GoogleMelding
        ingelogd={google.ingelogd}
        onInloggen={() => void google.inloggen()}
        onClose={() => setGoogleMeldingWeg(true)}
      />
    ) : null

  // Onderaan het scherm: eerst het welkom of de melding van een nieuwe versie, dan Google, dan de herinneringen.
  const reminders =
    welkom || newVersion || googleMelding || dueMelding ? (
      <>
        {welkom && (
          <Welkom
            onInfo={() => setScreen('info')}
            onClose={() => {
              welkomGezien()
              setWelkom(false)
            }}
          />
        )}
        {newVersion && <NewVersion meldingen={newVersion} onClose={() => setNewVersion(null)} />}
        {googleMelding}
        {dueMelding}
      </>
    ) : null

  useEffect(() => saveLijstjes(lijstjes), [lijstjes])
  useEffect(() => {
    if (huidig) saveCurrent(huidig)
  }, [huidig])
  useEffect(() => saveSpeechEnabled(speechEnabled), [speechEnabled])

  useEffect(() => {
    // Een melding bij wat je typte blijft staan tot je weer typt of inspreekt (AC43).
    if (!notice || notice.vast || notice.bijInvoer || notice.kind === 'error') return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  function update(id: string, change: (l: Lijstje) => Lijstje) {
    // Een wijziging op een lijstje met Google, automatisch: is de toegang verlopen, dan nu (bij de tik) opnieuw
    // vragen, zodat Google meteen kan worden bijgewerkt (F49).
    if (lijstjes.find((l) => l.id === id)?.agenda === GOOGLE_AUTO) google.bijTik()
    setLijstjes((all) => all.map((l) => (l.id === id ? change(l) : l)))
  }

  function addTexts(texts: string[], spoken: boolean) {
    if (texts.length === 0) {
      if (spoken) setNotice({ kind: 'error', text: 'Ik verstond geen item. Probeer het opnieuw.' })
      return
    }
    const result = addItems(lijstje, texts)
    update(lijstje.id, () => result.lijstje)
    const text = addMessage(result, spoken)
    // Getypt: de melding staat direct onder de invoerregel (AC43).
    // Staat er iets al op, dan is het een (rode) foutmelding.
    const kind = !spoken && result.already.length > 0 ? 'error' : 'ok'
    setNotice(text ? { kind, text, ...(!spoken && { bijInvoer: true }) } : null)
  }

  function openList(id: string) {
    setJustDeleted(null)
    setHuidig(id)
    setNotice(null)
    setScreen('lijst')
  }

  function create(naam: string) {
    const id = newId()
    // Een nieuw lijstje is altijd een gewoon lijstje; kenmerken kies je daarna met de schuifjesknop (F10, F41).
    setLijstjes((all) => [...all, { id, naam, items: [] }])
    openList(id)
  }

  /** Maakt een lijstje met de ingesproken naam, of meldt waarom dat niet kan (F31). */
  function createSpoken(naam: string) {
    const problem = nameError(lijstjes, naam)
    if (problem) setNotice({ kind: 'error', text: naam ? problem : 'Ik verstond geen naam. Probeer het opnieuw.' })
    else create(naam)
  }

  function remove(id: string): Deleted | null {
    const index = lijstjes.findIndex((l) => l.id === id)
    if (index === -1 || lijstjes.length <= 1) return null
    const rest = lijstjes.filter((l) => l.id !== id)
    setLijstjes(rest)
    const wasCurrent = id === lijstje.id
    // Gooi je het huidige lijstje weg, dan wordt het eerste lijstje het huidige.
    if (wasCurrent && huidig) setHuidig(rest[0].id)
    return { lijstje: lijstjes[index], index, wasCurrent }
  }

  function undoRemove({ lijstje: back, index, wasCurrent }: Deleted) {
    setLijstjes((all) => {
      if (all.some((l) => l.id === back.id)) return all
      const copy = [...all]
      copy.splice(Math.min(index, copy.length), 0, back)
      return copy
    })
    if (wasCurrent) setHuidig(back.id)
  }

  /**
   * Bewaart tekst en kenmerken van een item (F42). Stond het item met de oude datum in de agenda, dan moet je dat
   * agenda-item zelf weghalen (F35).
   */
  function saveDetails(id: string, tekst: string, details: Details): boolean {
    const item = lijstje.items.find((i) => i.id === id)
    if (!item) return true
    const tijd = heeftTijd(lijstje)
    let next = setDetails(lijstje, id, details)
    let error: string | null = null
    if (tekst.trim() !== item.tekst) {
      const result = editItem(next, id, tekst)
      // Staat de nieuwe tekst al als ander item op het lijstje, dan blijft het vak open met de melding (AC43).
      if (result.error) {
        setNotice({ kind: 'error', text: result.error })
        return false
      }
      next = result.lijstje
      error = result.error
    }
    update(lijstje.id, () => next)
    const nieuw = next.items.find((i) => i.id === id)
    if (staatInAgenda(item, tijd) && nieuw && !staatInAgenda(nieuw, tijd)) {
      setNotice({
        kind: 'error',
        vast: true,
        text: `${nieuw.tekst} staat nog met de oude datum${tijd ? ' en tijd' : ''} in je agenda. Verwijder dat agenda-item zelf.`,
      })
    } else {
      setNotice(error ? { kind: 'error', text: error } : null)
    }
    return true
  }

  /**
   * Een nieuw item uit het vak Nieuw item, met zijn kenmerken (F42). Met Aantal en een leeg aantal wordt een getal
   * vooraan het aantal (F43). Staat het item er al, dan blijft het vak open met de melding (F5).
   */
  function addWithDetails(tekst: string, details: Details): { id: string; tekst: string } | null {
    const t = tekst.trim().slice(0, MAX_TEKST).trim()
    if (!t) {
      setNotice({ kind: 'error', text: 'Typ eerst wat het item is.' })
      return null
    }
    const split =
      lijstje.kenmerken?.aantal && !details.aantal?.trim() ? splitAantal(t) : { tekst: t, aantal: details.aantal }
    const bestaand = lijstje.items.find((i) => sameText(i.tekst, split.tekst))
    if (bestaand) {
      setNotice({ kind: 'error', text: `${capitalize(bestaand.tekst)} staat er al op.` })
      return null
    }
    const id = newId()
    const next = setDetails({ ...lijstje, items: [...lijstje.items, { id, tekst: split.tekst, af: false }] }, id, {
      ...details,
      aantal: split.aantal,
    })
    update(lijstje.id, () => next)
    setNotice(null)
    return { id, tekst: split.tekst }
  }

  /** Nieuwe naam en kenmerken van het huidige lijstje; `false` als de naam niet kan (F37, F41). */
  function instellen(naam: string, kenmerken: Kenmerken, googleAlle?: boolean, schermAan?: boolean): boolean {
    const l = lijstje
    const anders = naam.trim() !== l.naam
    const problem = anders ? nameError(lijstjes, naam, l.id) : null
    if (problem) {
      setNotice({ kind: 'error', text: problem })
      return false
    }
    const aan: Kenmerken = Object.fromEntries(
      Object.entries(kenmerken)
        .filter(([, v]) => v)
        .map(([k]) => [k, true]),
    )
    update(l.id, (x) => {
      const { kenmerken: _oud, googleAlle: _alle, schermAan: _scherm, ...rest } = x
      const alle = googleAlle ?? x.googleAlle !== false
      const scherm = schermAan ?? x.schermAan === true
      return {
        ...rest,
        naam: anders ? naam.trim() : x.naam,
        ...(Object.keys(aan).length > 0 && { kenmerken: aan }),
        ...(!alle && { googleAlle: false as const }),
        ...(scherm && { schermAan: true as const }),
      }
    })
    // Een kenmerk uitzetten verbergt de ingevulde waarden, maar gooit ze niet weg (F41).
    const oud = l.kenmerken ?? {}
    const verborgen = (
      [
        ['datum', l.items.some((i) => i.wanneer)],
        ['tijd', l.items.some((i) => i.wanneer && i.wanneer.length > 10)],
        ['notitie', l.items.some((i) => i.notitie)],
        ['aantal', l.items.some((i) => i.aantal)],
      ] as const
    ).some(([k, gevuld]) => gevuld && oud[k] && !aan[k] && !(k === 'tijd' && !oud.datum))
    if (verborgen) {
      const inAgenda = oud.datum && !aan.datum ? l.items.filter((i) => i.inAgenda).length : 0
      const agendaTekst =
        inAgenda === 0
          ? ''
          : ` ${inAgenda === 1 ? '1 item staat' : `${inAgenda} items staan`} nog in je agenda; verwijder ${inAgenda === 1 ? 'het' : 'ze'} daar zelf als je ${inAgenda === 1 ? 'het' : 'ze'} niet meer nodig hebt.`
      setNotice({
        kind: 'ok',
        text: `Wat je bij de uitgezette kenmerken had ingevuld, blijft bewaard en komt terug als je ze weer aanzet.${agendaTekst}`,
        ...(inAgenda > 0 && { vast: true }),
      })
    } else {
      setNotice(null)
    }
    return true
  }

  /**
   * Kiest de agenda van het lijstje en zet zo nodig een item erin (F34), met de datum (en tijd) die je ziet: zonder
   * tijd als het kenmerk Tijd uit staat (dan een agenda-item voor de hele dag).
   */
  function agenda(keuze: AgendaKeuze | null, itemId: string | null, nieuweDatum?: string, nieuweTitel?: string) {
    const l = lijstje
    const tijd = heeftTijd(l)
    // Bij Per item kiezen blijft dat de keuze van het lijstje; de agenda geldt alleen voor dit item (F34).
    const voorLijstje = !(itemId && l.agenda === PER_ITEM)
    if (keuze && keuze !== l.agenda && voorLijstje) update(l.id, (x) => ({ ...x, agenda: keuze }))
    const item = l.items.find((i) => i.id === itemId)
    const welke = keuze ?? l.agenda
    if (!welke || !isAgenda(welke)) return
    // Net bewaard in het vak met de kenmerken: die datum, ook al staat hij nog niet in `lijstje`.
    const wanneer = nieuweDatum ?? (item?.wanneer && zichtbaar(item.wanneer, tijd))
    // Een net gemaakt of gewijzigd item staat nog niet (zo) in `lijstje`: dan de tekst uit het vak.
    const titel = nieuweTitel ?? item?.tekst
    if (!itemId || !wanneer || !titel) return
    // Niet wachten vóór het openen: anders houdt de browser het nieuwe venster tegen.
    // Zonder jaar: de eerstvolgende keer, en elk jaar terug (F44).
    const jaarlijks = heeftZonderJaar(l)
    const afspraak = {
      id: itemId,
      titel,
      lijstje: l.naam,
      wanneer: jaarlijks ? volgendeKeer(wanneer) : wanneer,
      jaarlijks,
    }
    void zetInAgenda(welke, afspraak).then((ok) => {
      if (ok) {
        update(l.id, (x) => ({
          ...x,
          items: x.items.map((i) =>
            i.id === itemId && i.wanneer && zichtbaar(i.wanneer, tijd) === wanneer ? { ...i, inAgenda: wanneer } : i,
          ),
        }))
      } else if (welke === 'delen' && typeof navigator.share !== 'function') {
        setNotice({
          kind: 'error',
          text: 'Delen kan niet op deze telefoon. Kies een andere agenda met de schuifjesknop bovenaan het lijstje.',
        })
      }
    })
  }

  if (screen === 'settings') {
    return (
      <Settings
        lijstjes={lijstjes}
        huidig={lijstje.id}
        speechEnabled={speechEnabled}
        onChangeSpeechEnabled={setSpeechEnabled}
        autoBackup={autoBackup}
        onRestore={(restored, current) => {
          setLijstjes(restored)
          setHuidig(current)
        }}
        onClose={() => setScreen('lijstjes')}
      />
    )
  }

  if (screen === 'info') return <Info onClose={() => setScreen('lijstjes')} />

  if (screen === 'lijstjes') {
    return (
      <Lists
        lijstjes={lijstjes}
        huidig={huidig ?? ''}
        onSelect={openList}
        onCreate={create}
        onRename={(id, naam) => update(id, (l) => ({ ...l, naam }))}
        onDelete={remove}
        onMove={(from, to) => setLijstjes((all) => move(all, from, to))}
        onUndoDelete={undoRemove}
        onOpenInfo={() => {
          setJustDeleted(null)
          setScreen('info')
        }}
        onOpenSettings={() => {
          setJustDeleted(null)
          setScreen('settings')
        }}
        install={installPrompt}
        justDeleted={justDeleted}
        notice={notice}
        onCloseNotice={() => setNotice(null)}
        reminders={reminders}
        mic={{
          show: speechEnabled && spraakMogelijk(),
          listening: speech.listening,
          start: () => {
            setNotice(null)
            dicteer.current = null
            speech.start()
          },
          stop: speech.stop,
        }}
      />
    )
  }

  return (
    <ListView
      // Een ander lijstje begint met een leeg tekstveld en zonder open keuze om leeg te maken.
      key={lijstje.id}
      lijstje={lijstje}
      notice={notice}
      onCloseNotice={() => setNotice(null)}
      onAdd={(text) => addTexts(splitTyped(text), false)}
      onToggle={(id) =>
        update(lijstje.id, (l) => ({ ...l, items: l.items.map((i) => (i.id === id ? { ...i, af: !i.af } : i)) }))
      }
      onEdit={(id, text) => {
        const result = editItem(lijstje, id, text)
        update(lijstje.id, () => result.lijstje)
        // De melding staat onder het item dat je aanpaste (AC43).
        setNotice(result.error ? { kind: 'error', text: result.error, itemId: id } : null)
        return !result.error
      }}
      onMove={(from, to) => update(lijstje.id, (l) => moveItem(l, from, to))}
      onRemove={(id) => update(lijstje.id, (l) => ({ ...l, items: l.items.filter((i) => i.id !== id) }))}
      onClear={(which) =>
        update(lijstje.id, (l) => ({ ...l, items: which === 'alles' ? [] : l.items.filter((i) => !i.af) }))
      }
      // Terug zoals het was; wat je sindsdien toevoegde, blijft erbij (F8).
      onUndoClear={(items) =>
        update(lijstje.id, (l) => ({
          ...l,
          items: [...items, ...l.items.filter((i) => !items.some((o) => o.id === i.id))],
        }))
      }
      onBack={() => {
        setNotice(null)
        setScreen('lijstjes')
      }}
      reminders={reminders}
      onInstellen={instellen}
      onDetails={saveDetails}
      onAddDetails={addWithDetails}
      onFout={(text, veld) => setNotice({ kind: 'error', text, ...(veld && { veld }) })}
      onAgenda={agenda}
      onGoogleLijst={(heel) =>
        update(lijstje.id, (x) => {
          const { googleLijst: _heel, ...rest } = x
          return heel ? { ...rest, googleLijst: true as const } : rest
        })
      }
      onGoogleAlle={(alle) =>
        update(lijstje.id, (x) => {
          const { googleAlle: _alle, ...rest } = x
          return alle ? rest : { ...rest, googleAlle: false as const }
        })
      }
      google={{
        ...google,
        // Bij het omzetten in Google laten staan: niet meer bijhouden, wel onthouden dat ze in je agenda staan (F48).
        laatStaan: (ids) => {
          google.vergeet(ids)
          setLijstjes((all) => zetInAgendaGezet(all, ids))
        },
      }}
      mic={{
        show: speechEnabled && spraakMogelijk(),
        listening: speech.listening,
        start: (inVak) => {
          setNotice(null)
          dicteer.current = inVak ?? null
          speech.start()
        },
        stop: speech.stop,
      }}
    />
  )
}
