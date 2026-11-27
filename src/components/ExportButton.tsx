import { useState } from 'react'
import { CSV_COLUMNS, eventsToRows, exportFileName, fetchAllEvents, toCsv } from '../data/exportCsv'
import { fetchAllJournal, journalFileName, journalToText } from '../data/exportJournal'
import { Alert } from './Alert'

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type Props = {
  label: string
  failMessage: string
  make: () => Promise<{ blob: Blob; name: string }>
}

/** A quiet download link that says plainly when it worked and when it didn't. */
function DownloadButton({ label, failMessage, make }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function download() {
    setBusy(true)
    setError(null)
    setDone(false)
    try {
      const { blob, name } = await make()
      saveFile(blob, name)
      setDone(true)
    } catch {
      setError(failMessage)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="export">
      <button type="button" className="link-button label" onClick={() => void download()} aria-busy={busy} disabled={busy}>
        {busy ? 'Preparing…' : label}
      </button>
      {done ? (
        <span className="muted label" role="status">
          Downloaded
        </span>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}
    </div>
  )
}

/** Downloads the whole events log as a CSV for the self-experiment. */
export function ExportButton() {
  return (
    <DownloadButton
      label="Download my data (CSV)"
      failMessage="Couldn't download your data. Check your connection and try again."
      make={async () => {
        const csv = toCsv(CSV_COLUMNS, eventsToRows(await fetchAllEvents()))
        // A byte-order mark so Excel reads accents and symbols correctly.
        return { blob: new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }), name: exportFileName() }
      }}
    />
  )
}

/** Downloads every journal page, including weeks the app no longer shows. */
export function JournalExportButton() {
  return (
    <DownloadButton
      label="Download my journal"
      failMessage="Couldn't download your journal. Check your connection and try again."
      make={async () => {
        const text = journalToText(await fetchAllJournal())
        return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), name: journalFileName() }
      }}
    />
  )
}
