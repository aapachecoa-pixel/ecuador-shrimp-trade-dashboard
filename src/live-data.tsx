import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Radio, RefreshCw, X } from 'lucide-react'
import { clientIdPattern, prepareGoogleIdentity, projectSheetUrl, sheetEditUrl, sheetIdFrom } from './google-sheets.ts'
import { Notice } from './ui.tsx'
import type { SheetSync } from './use-google-sheets.ts'

const settingsKey = 'shrimp-dashboard-google-sheet'
const statusText = {
  idle: 'Google Sheets is disconnected.',
  authorizing: 'Waiting for Google sign-in.',
  connecting: 'Reading the Google Sheet.',
  live: 'Google Sheets is live. Checks for edits run every 5 seconds while the dashboard is visible.',
  retrying: 'Sync needs attention. The dashboard is showing the last valid data and will retry.',
  paused: 'Sync paused. The dashboard is showing the last valid data.',
}

function savedSettings() {
  const fallback = { sheet: projectSheetUrl, clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '' }
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || '{}')
    return {
      sheet: typeof saved.sheet === 'string' ? saved.sheet : fallback.sheet,
      clientId: typeof saved.clientId === 'string' ? saved.clientId : fallback.clientId,
    }
  } catch {
    return fallback
  }
}

export function LiveDataControl({ sync }: { sync: SheetSync }) {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState(savedSettings)
  const [message, setMessage] = useState('')
  const [identity, setIdentity] = useState<'loading' | 'ready' | 'failed'>('loading')
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const { phase, checkedAt, error } = sync.status
  const busy = phase === 'authorizing' || phase === 'connecting'
  const started = phase !== 'idle'
  const label = phase === 'live' ? 'Google Sheets · Live' : phase === 'paused' || phase === 'retrying' ? 'Google Sheets · Check sync' : 'Google Sheets'

  function loadIdentity() {
    setIdentity('loading')
    void prepareGoogleIdentity().then(
      () => setIdentity('ready'),
      () => setIdentity('failed'),
    )
  }

  useEffect(() => {
    if (open) {
      dialog.current?.showModal()
      loadIdentity()
    }
  }, [open])

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    try {
      const id = sheetIdFrom(settings.sheet)
      const clientId = settings.clientId.trim()
      if (!clientIdPattern.test(clientId)) throw new Error('Enter a Google OAuth Web client ID ending in .apps.googleusercontent.com.')
      const next = { sheet: sheetEditUrl(id), clientId }
      setSettings(next)
      try {
        localStorage.setItem(settingsKey, JSON.stringify(next))
      } catch {
        // Session-only preferences when storage is disabled.
      }
      void sync.connect(id, clientId)
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'Check the connection settings.')
    }
  }

  return <>
    <button className={`button sheets-trigger ${phase}`} ref={trigger} type="button" aria-label="Google Sheets connection"
      aria-haspopup="dialog" onClick={() => { setMessage(''); setOpen(true) }}><Radio size={14} aria-hidden="true" />{label}</button>
    {open && <dialog ref={dialog} className="chart-dialog sheets-dialog" aria-labelledby="sheet-dialog-title" onClose={() => {
      setOpen(false)
      trigger.current?.focus()
    }}>
      <div className="dialog-content">
        <header className="panel-head">
          <div><h2 id="sheet-dialog-title">Google Sheets connection</h2><p>Update the dashboard from an editable Google spreadsheet.</p></div>
          <button type="button" className="button icon-only" aria-label="Close Google Sheets connection" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <p className="body-note" aria-live="polite">{statusText[phase]}</p>
        {checkedAt != null && <p className="microcopy">Last successful check at {new Date(checkedAt).toLocaleTimeString('en-US')}</p>}
        {(message || error) && <Notice warning>{message || error}</Notice>}
        <form onSubmit={connect} className="sheets-form">
          <label htmlFor="google-sheet-link">Spreadsheet link</label>
          <input id="google-sheet-link" value={settings.sheet} onChange={event => setSettings({ ...settings, sheet: event.target.value })} required />
          <a className="text-action" href={projectSheetUrl} target="_blank" rel="noreferrer">Open the project’s Google Sheet <ArrowUpRight size={14} aria-hidden="true" /></a>
          <label htmlFor="google-client-id">Google OAuth web client ID</label>
          <input id="google-client-id" value={settings.clientId} onChange={event => setSettings({ ...settings, clientId: event.target.value })}
            placeholder="…apps.googleusercontent.com" spellCheck={false} autoComplete="off" required />
          <p className="microcopy">Use a web client that authorizes {window.location.origin}. The dashboard requests read-only Sheets access.</p>
          <a className="source-link" href="https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid" target="_blank" rel="noreferrer">Google OAuth setup <ArrowUpRight size={13} aria-hidden="true" /></a>
          {identity === 'failed' && <Notice warning>Google sign-in did not load. Check the connection and try again.</Notice>}
          <div className="sheets-actions">
            <button type="submit" className="button primary" disabled={identity !== 'ready' || busy}>
              {identity === 'loading' ? 'Loading Google sign-in…' : busy ? 'Connecting…' : phase === 'idle' ? 'Connect Google Sheets' : 'Reconnect Google Sheets'}
            </button>
            {identity === 'failed' && <button type="button" className="button" onClick={loadIdentity}>Retry sign-in</button>}
            {phase === 'live' || phase === 'retrying' ? <button type="button" className="button" onClick={sync.refresh}><RefreshCw size={15} aria-hidden="true" />Check now</button> : null}
            {started && <button type="button" className="button" onClick={sync.disconnect}>Disconnect</button>}
          </div>
        </form>
      </div>
    </dialog>}
  </>
}
