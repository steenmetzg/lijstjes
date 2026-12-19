import { CalendarDays, Clock, Info, Mic, SlidersHorizontal, Trash2, X, type LucideIcon } from 'lucide-react'
import type { ReleaseMelding } from 'pwa-basis'

// De iconen die in een releasetekst tussen blokhaken mogen staan (zie releaseTekst.ts).
const ICONEN: Record<string, { Icon: LucideIcon; naam: string }> = {
  schuifjes: { Icon: SlidersHorizontal, naam: 'schuifjes' },
  kalender: { Icon: CalendarDays, naam: 'kalendertje' },
  klok: { Icon: Clock, naam: 'klokje' },
  microfoon: { Icon: Mic, naam: 'microfoon' },
  prullenbak: { Icon: Trash2, naam: 'prullenbakje' },
  info: { Icon: Info, naam: 'i-icoontje' },
}

/** Zet "[schuifjes]" in de tekst om in het icoon zelf. */
function metIconen(tekst: string, onInfo?: () => void) {
  return tekst.split(/(\[[a-z]+\])/).map((deel, i) => {
    const icoon = ICONEN[deel.slice(1, -1)]
    if (!deel.startsWith('[') || !icoon) return deel
    const { Icon, naam } = icoon
    // Het i-icoontje opent de informatie, net als de knop rechtsboven (F47).
    if (deel === '[info]' && onInfo) {
      return (
        <button
          key={i}
          type="button"
          className="inline-icon inline-button"
          aria-label="Helptekst openen"
          onClick={onInfo}
        >
          <Icon size={16} strokeWidth={1.75} aria-hidden />
        </button>
      )
    }
    return (
      <span key={i} className="inline-icon" role="img" aria-label={naam}>
        <Icon size={16} strokeWidth={1.75} aria-hidden />
      </span>
    )
  })
}

/**
 * Melding na het bijwerken van de app (F45): titel met het versienummer en de teksten van de releases die je nog niet
 * zag (met "Nieuw in x.y" als het er meer zijn), en de extra tekst van deze versie.
 */
export default function NewVersion({ meldingen, onClose }: { meldingen: ReleaseMelding[]; onClose: () => void }) {
  return (
    <section className="voice new-version" aria-label="Nieuwe versie">
      <div className="new-version-body">
        <strong>Nieuwe versie geïnstalleerd (v{__APP_VERSION__})</strong>
        {meldingen.map((m) => (
          <div key={m.release}>
            {meldingen.length > 1 && <h3 className="new-version-release">Nieuw in {m.release}</h3>}
            {m.tekst && <p>{metIconen(m.tekst)}</p>}
            {m.extra && <p>{metIconen(m.extra)}</p>}
          </div>
        ))}
      </div>
      <button type="button" className="voice-close" aria-label="Melding nieuwe versie sluiten" onClick={onClose}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </section>
  )
}

/** De tekst van het welkom (F47), van Greco. */
export const WELKOM_TEKST =
  'Hou eenvoudig verschillende lijstjes op je telefoon bij. Lees de helptekst [info] om te zien wat je kan doen met Lijstjes.'

/** Welkom bij de allereerste keer openen (F47), opgemaakt als de melding van een nieuwe versie. */
export function Welkom({ onClose, onInfo }: { onClose: () => void; onInfo: () => void }) {
  return (
    <section className="voice new-version" aria-label="Welkom">
      <div className="new-version-body">
        <strong>Welkom bij Lijstjes!</strong>
        <p>{metIconen(WELKOM_TEKST, onInfo)}</p>
      </div>
      <button type="button" className="voice-close" aria-label="Welkom sluiten" onClick={onClose}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </section>
  )
}
