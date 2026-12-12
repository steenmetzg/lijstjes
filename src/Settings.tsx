import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ArrowLeft, CircleOff, Cloud, Download, FolderOpen, Mic, RotateCcw, Smartphone, Upload, X } from 'lucide-react'
import { laatsteTekst, type AutoBackup, type AutoMelding, type AutoSoort } from './autoBackup'
import { BEWAAR, DRIVE_MAP } from './drive'
import { backupFileName, contentCount, createBackup, parseBackup } from './backup'
import ConfirmDialog from './ConfirmDialog'
import { IS_TEST } from './storageKey'
import {
  canChooseFolder,
  canPickFileInFolder,
  chooseFolder,
  downloadFile,
  ensureWriteAccess,
  isAbortError,
  pickFileInFolder,
  withTimeout,
  writeFileToFolder,
} from './files'
import { loadStoredFolder, storeFolder } from './folderStore'
import { askAgainFrom, forgetLater, isInstalledApp } from './installPrompt'
import type { Lijstje } from './lists'
import { speechSupported } from './speech'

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

/** Zo lang wachten we op de map voordat de backup naar Downloads gaat. */
const FOLDER_TIMEOUT_MS = 5000

type Message = { kind: 'ok' | 'error'; text: string }

/** Het scherm "Instellingen en backup" (F16 t/m F20, F23, F26), zoals in WoonWerk. */
export default function Settings({
  lijstjes,
  huidig,
  speechEnabled,
  onChangeSpeechEnabled,
  autoBackup,
  onRestore,
  onClose,
}: Props) {
  // Een gekozen backup die na bevestiging wordt ingelezen.
  const [pendingRestore, setPendingRestore] = useState<{ result: ReturnType<typeof parseBackup>; when: string } | null>(
    null,
  )
  const [folder, setFolder] = useState<FileSystemDirectoryHandle | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [askAgain, setAskAgain] = useState(() => (isInstalledApp() ? null : askAgainFrom(new Date())))
  const [installMessage, setInstallMessage] = useState<string | null>(null)
  const [autoMessage, setAutoMessage] = useState<AutoMelding | null>(null)
  const [autoBezig, setAutoBezig] = useState(false)

  useEffect(() => {
    let active = true
    loadStoredFolder().then((stored) => {
      if (active) setFolder(stored)
    })
    return () => {
      active = false
    }
  }, [])

  async function handleChooseFolder() {
    try {
      const chosen = await chooseFolder()
      await storeFolder(chosen)
      setFolder(chosen)
      setMessage({ kind: 'ok', text: `Backups worden opgeslagen in de map "${chosen.name}".` })
    } catch (error) {
      if (!isAbortError(error))
        setMessage({ kind: 'error', text: 'Deze map kan niet worden gebruikt. Kies een andere map.' })
    }
  }

  async function handleBackup() {
    // Met de automatische backup in Google Drive gaat ook deze backup daarheen (F55).
    if (autoBackup.staat.soort === 'drive') {
      setMessage({ kind: 'ok', text: 'Backup maken…' })
      setMessage(await autoBackup.nuNaarDrive())
      return
    }
    const now = new Date()
    const name = backupFileName(now)
    const text = createBackup(lijstjes, huidig, now)
    if (folder) {
      setMessage({ kind: 'ok', text: 'Backup maken…' })
      // Lukt opslaan in de map niet, of antwoordt de telefoon niet, dan gaat de backup naar Downloads (F19).
      let saved: boolean | null
      try {
        saved = await withTimeout(
          (async () => {
            if (!(await ensureWriteAccess(folder))) return false
            await writeFileToFolder(folder, name, text)
            return true
          })(),
          FOLDER_TIMEOUT_MS,
        )
      } catch {
        saved = false
      }
      if (saved) {
        autoBackup.zelfGemaakt(folder.name)
        setMessage({
          kind: 'ok',
          text: `Backup van ${contentCount(lijstjes)} opgeslagen als ${name} in de map "${folder.name}".`,
        })
        return
      }
      downloadFile(name, text)
      autoBackup.zelfGemaakt('Downloads')
      setMessage({
        kind: 'error',
        text: `Opslaan in de map "${folder.name}" lukte niet. De backup van ${contentCount(lijstjes)} staat als ${name} in Downloads. Kies de map opnieuw met Map kiezen.`,
      })
      return
    }
    downloadFile(name, text)
    autoBackup.zelfGemaakt('Downloads')
    setMessage({ kind: 'ok', text: `Backup van ${contentCount(lijstjes)} opgeslagen als ${name} in Downloads.` })
  }

  async function restoreFrom(file: File) {
    let result: ReturnType<typeof parseBackup>
    try {
      result = parseBackup(await file.text())
    } catch (error) {
      setMessage({ kind: 'error', text: (error as Error).message })
      return
    }
    const when = result.gemaakt
      ? ` van ${result.gemaakt.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}`
      : ''
    setMessage(null)
    setPendingRestore({ result, when })
  }

  function confirmRestore() {
    if (!pendingRestore) return
    const { result } = pendingRestore
    onRestore(result.lijstjes, result.huidig)
    setMessage({ kind: 'ok', text: `Backup ingelezen: ${contentCount(result.lijstjes)}.` })
    setPendingRestore(null)
  }

  async function handleRestore() {
    if (!canPickFileInFolder()) {
      fileInput.current?.click()
      return
    }
    try {
      await restoreFrom(await pickFileInFolder(folder))
    } catch (error) {
      if (!isAbortError(error)) setMessage({ kind: 'error', text: 'Het bestand kan niet worden geopend.' })
    }
  }

  async function handleAuto(soort: AutoSoort | null) {
    if (autoBezig || (soort ?? undefined) === autoBackup.staat.soort) return
    setAutoBezig(true)
    if (soort) setAutoMessage({ kind: 'ok', text: 'Backup maken…' })
    try {
      setAutoMessage(await autoBackup.kies(soort))
    } finally {
      setAutoBezig(false)
    }
  }

  const autoSoort = autoBackup.staat.soort
  const laatste = autoSoort ? laatsteTekst(autoBackup.staat) : null
  const autoUitleg =
    autoSoort === 'drive'
      ? `Elke dag maakt Lijstjes vanzelf een backup in de map "${DRIVE_MAP}" in je Google Drive. De laatste ${BEWAAR} backups blijven bewaard.`
      : autoSoort === 'telefoon'
        ? folder
          ? `Elke dag maakt Lijstjes vanzelf een backup in de backupmap "${folder.name}" (hieronder). Lukt dat niet, dan gaat hij naar Downloads.`
          : 'Elke dag maakt Lijstjes vanzelf een backup in Downloads, want er is nog geen backupmap gekozen (hieronder).'
        : 'Lijstjes maakt geen automatische backup. Je moet zelf een backup maken met Nu backup maken (hieronder). Kies Google Drive of Telefoon om elke dag vanzelf een backup te maken.'
  // De backupmap is voor Backup maken, en met Telefoon ook voor de automatische backups (F18, F55).
  const mapUitleg = folder
    ? autoSoort === 'telefoon'
      ? `Map: ${folder.name}. Hier staan je automatische backups en de backups die je zelf maakt.`
      : `Map: ${folder.name}. Hier staan de backups die je zelf maakt.`
    : 'Nog geen map gekozen. Backups gaan dan naar Downloads.'

  function handleShowInstallQuestion() {
    forgetLater()
    setAskAgain(null)
    setInstallMessage(
      'De vraag om de app op je telefoon te installeren staat onderaan in het startscherm als de app geïnstalleerd kan worden.',
    )
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void restoreFrom(file)
  }

  return (
    <main className="app settings">
      <header className="settings-header">
        <button type="button" className="back-button" aria-label="Terug" onClick={onClose}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <h1>Instellingen en backup</h1>
      </header>

      {speechSupported() && (
        <section className="setting">
          <h2>Spraak</h2>
          <p className="muted">
            Met de microfoonknop rechts op de onderste regel van een lijstje spreek je items in. Werkt alleen met
            internet.
          </p>
          <div className="modes single" role="group" aria-label="Spraak">
            <button
              type="button"
              className={speechEnabled ? 'mode selected' : 'mode'}
              aria-pressed={speechEnabled}
              onClick={() => onChangeSpeechEnabled(!speechEnabled)}
            >
              <Mic size={20} strokeWidth={1.75} aria-hidden />
              <span>Microfoon</span>
            </button>
          </div>
        </section>
      )}

      <section className="setting backup-onderdeel">
        <h2>Backup</h2>
        <h3 className="backup-kop">Automatische backup</h3>
        <div className="modes" role="group" aria-label="Automatische backup">
          {(
            [
              [null, 'Uit', CircleOff],
              ['drive', 'Google Drive', Cloud],
              ['telefoon', 'Telefoon', Smartphone],
            ] as const
          ).map(([soort, naam, Icon]) => {
            const gekozen = (autoSoort ?? null) === soort
            return (
              <button
                key={naam}
                type="button"
                className={gekozen ? 'mode selected' : 'mode'}
                aria-pressed={gekozen}
                disabled={autoBezig}
                onClick={() => void handleAuto(soort)}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                <span>{naam}</span>
              </button>
            )
          })}
        </div>
        <p className="muted auto-uitleg" data-testid="autobackup">
          {autoUitleg}
          {laatste && ` Laatste backup: ${laatste}.`}
        </p>
        {autoMessage && (
          <section className={autoMessage.kind === 'error' ? 'voice error setting-melding' : 'voice setting-melding'}>
            <p role="status">{autoMessage.text}</p>
            <button
              type="button"
              className="voice-close"
              aria-label="Melding sluiten"
              onClick={() => setAutoMessage(null)}
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </section>
        )}
        {/* Met Google Drive is een backupmap niet nodig: ook Nu backup maken gaat naar Drive (F55). */}
        {autoSoort !== 'drive' && (
          <>
            <h3 className="backup-kop">Backupmap</h3>
            {canChooseFolder() ? (
              <>
                <p className="muted" data-testid="backupmap">
                  {mapUitleg}
                </p>
                <button type="button" className="wide-button" onClick={handleChooseFolder}>
                  <FolderOpen size={20} strokeWidth={1.75} aria-hidden />
                  {folder ? 'Andere map kiezen' : 'Map kiezen'}
                </button>
              </>
            ) : (
              <p className="muted">
                Deze browser kan geen map onthouden. Backups gaan naar Downloads en bij inlezen kies je zelf het
                bestand.
              </p>
            )}
          </>
        )}
        <h3 className="backup-kop">Zelf een backup maken of terugzetten</h3>
        <div className="backup-buttons">
          <button type="button" className="wide-button" onClick={handleBackup}>
            <Download size={20} strokeWidth={1.75} aria-hidden />
            Nu backup maken
          </button>
          <button type="button" className="wide-button" onClick={handleRestore}>
            <Upload size={20} strokeWidth={1.75} aria-hidden />
            Backup inlezen
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Backupbestand"
          hidden
          onChange={handleFileInput}
        />
        {pendingRestore && (
          <ConfirmDialog
            title="Backup inlezen?"
            text={`Backup${pendingRestore.when} met ${contentCount(pendingRestore.result.lijstjes)} inlezen? Dit vervangt al je huidige lijstjes.`}
            confirmLabel="Inlezen"
            onCancel={() => setPendingRestore(null)}
            onConfirm={confirmRestore}
          />
        )}
        {message && (
          <section className={message.kind === 'error' ? 'voice error setting-melding' : 'voice setting-melding'}>
            <p role="status">{message.text}</p>
            <button type="button" className="voice-close" aria-label="Melding sluiten" onClick={() => setMessage(null)}>
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </section>
        )}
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
