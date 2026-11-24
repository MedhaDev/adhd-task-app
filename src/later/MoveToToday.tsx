import { useState, type FormEvent } from 'react'
import { Alert } from '../components/Alert'
import { moveErrorMessage, moveToToday } from '../data/today'

type Props = { taskId: string; title: string; onMoved: () => void; onCancel: () => void }

/** Move into Today, with an optional first tiny step. Return (or →) moves it. */
export function MoveToToday({ taskId, title, onMoved, onCancel }: Props) {
  const [step, setStep] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await moveToToday(taskId, step.trim())
      onMoved()
    } catch (caught) {
      setError(moveErrorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate>
      <div className="inline-line">
        <input
          className="quiet-field"
          type="text"
          autoFocus
          autoComplete="off"
          enterKeyHint="go"
          maxLength={500}
          placeholder="first tiny step (optional)"
          aria-label={`First step for "${title}" (optional)`}
          value={step}
          onChange={(e) => {
            setStep(e.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        />
        <button className="word-button" type="submit" aria-label={`Move "${title}" to Today`} aria-busy={busy}>
          → today
        </button>
      </div>
      {error ? <Alert>{error}</Alert> : null}
    </form>
  )
}
