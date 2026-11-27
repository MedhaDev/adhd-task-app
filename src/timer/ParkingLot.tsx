import { pick } from '../lib/lines'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert } from '../components/Alert'
import type { useParkingLot } from '../data/useParkingLot'

type Lot = ReturnType<typeof useParkingLot>

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * During a timer: catch a stray thought in one line, so it stops pulling at you.
 * It disappears from view right away; you decide what to do with it afterwards.
 */
export function ParkBox({ lot, sessionId }: { lot: Lot; sessionId: string | null }) {
  const [draft, setDraft] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Press P to park a thought without touching the mouse.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'p' || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!confirm) return
    const id = window.setTimeout(() => setConfirm(null), 2500)
    return () => window.clearTimeout(id)
  }, [confirm])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    lot.park(draft, sessionId)
    setDraft('')
    setConfirm(pick('parked'))
    inputRef.current?.blur()
  }

  return (
    <form className="park" onSubmit={submit}>
      <input
        ref={inputRef}
        className="quiet-field park-field"
        type="text"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={500}
        placeholder="park a thought"
        aria-label="Park a thought"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <p className="muted park-confirm" aria-live="polite">
        {confirm ?? ''}
      </p>
    </form>
  )
}

/** After the timer: keep each parked thought as a task in Later, or let it go. */
export function ParkedReview({ lot }: { lot: Lot }) {
  if (lot.items.length === 0 && !lot.error) return null
  return (
    <section className="parked-review" aria-label="Parked thoughts">
      <span className="label">Parked</span>
      {lot.error ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={lot.dismissError}>
              OK
            </button>
          }
        >
          {lot.error}
        </Alert>
      ) : null}
      <ul className="task-list">
        {lot.items.map((item) => (
          <li key={item.id} className="task-row parked-row">
            <span className="task-title">{item.body}</span>
            <button type="button" className="word-button" aria-label={`Keep "${item.body}" in Later`} onClick={() => void lot.keep(item)}>
              keep
            </button>
            <button type="button" className="symbol-button" aria-label={`Delete "${item.body}"`} onClick={() => void lot.discard(item)}>
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
