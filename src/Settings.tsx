import { useState } from 'react'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import {
  type AutoBackup,
  BackupInstellingen,
  isGeinstalleerd,
  SpraakInstelling,
  spraakMogelijk,
  vergeetLater,
  vraagWeerVanaf,
} from 'pwa-basis'
import { backupConfig, leesBackup } from './backup'
import { IS_TEST, KEY_PREFIX } from './storageKey'
import type { Lijstje } from './lists'

interface Props {
  lijstjes: Lijstje[]
  huidig: string
  speechEnabled: boolean
  onChangeSpeechEnabled: (on: boolean) => void
  /** Automatische backup (F55). */
  autoBackup: AutoBackup
  onRestore: (lijstjes: Lijstje[], huidig: string) => void
  onClose: () => void
}

/** Het scherm "Instellingen en backup" (F16 t/m F20, F23, F26, F55); het onderdeel Backup komt uit pwa-basis. */
export default function Settings({
  lijstjes,
  huidig,
  speechEnabled,
  onChangeSpeechEnabled,
  autoBackup,
  onRestore,
  onClose,
}: Props) {
  const [askAgain, setAskAgain] = useState(() => (isGeinstalleerd() ? null : vraagWeerVanaf(KEY_PREFIX, new Date())))
  const [installMessage, setInstallMessage] = useState<string | null>(null)

  function handleShowInstallQuestion() {
    vergeetLater(KEY_PREFIX)
    setAskAgain(null)
    setInstallMessage(
      'De vraag om de app op je telefoon te installeren staat onderaan in het startscherm als de app geïnstalleerd kan worden.',
    )
  }

  return (
    <main className="app settings">
      <header className="settings-header">
        <button type="button" className="back-button" aria-label="Terug" onClick={onClose}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <h1>Instellingen en backup</h1>
      </header>

      {spraakMogelijk() && (
        <section className="setting">
          <h2>Spraak</h2>
          <p className="muted">
            Met de microfoonknop rechts op de onderste regel van een lijstje spreek je items in. Werkt alleen met
            internet.
          </p>
          <SpraakInstelling aan={speechEnabled} onWijzig={onChangeSpeechEnabled} />
        </section>
      )}

      <section className="setting backup-onderdeel">
        <h2>Backup</h2>
        <BackupInstellingen
          c={backupConfig(lijstjes, huidig)}
          auto={autoBackup}
          lees={(tekst) => leesBackup(tekst, onRestore)}
          vervangt="al je huidige lijstjes"
        />
      </section>

      {(askAgain || installMessage) && (
        <section className="setting">
          <h2>App installeren</h2>
          {askAgain ? (
            <>
              <p className="muted">
                Je koos "Niet nu". De vraag om te installeren komt terug op{' '}
                {askAgain.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })}.
              </p>
              <button type="button" className="wide-button" onClick={handleShowInstallQuestion}>
                <RotateCcw size={20} strokeWidth={1.75} aria-hidden />
                Vraag weer tonen
              </button>
            </>
          ) : (
            <p className="message" role="status">
              {installMessage}
            </p>
          )}
        </section>
      )}

      <p className="version">
        Versie: {__APP_VERSION__}
        {IS_TEST ? ' (testversie)' : ''}
      </p>
    </main>
  )
}
