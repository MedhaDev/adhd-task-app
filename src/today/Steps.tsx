import { useState, type FormEvent } from 'react'
import type { Step } from '../data/today'

type Props = {
  steps: Step[]
  onToggle: (step: Step) => void
  onAdd: (body: string) => Promise<boolean>
}

/** The open task's steps: tick them off, or add the next small one. The ticks are the progress. */
export function StepList({ steps, onToggle, onAdd }: Props) {
  const [draft, setDraft] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    const text = draft
    setDraft('')
    const saved = await onAdd(text)
    if (!saved) setDraft(text)
  }

  return (
    <div className="steps">
      {steps.length > 0 ? (
        <ul className="step-list">
          {steps.map((step) => (
            <li key={step.id}>
              <label className="step" data-done={step.done_at !== null}>
                <input type="checkbox" checked={step.done_at !== null} onChange={() => onToggle(step)} />
                <span className="step-text">{step.body}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      <form onSubmit={submit}>
        <input
          className="quiet-field"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={500}
          placeholder="+ step"
          aria-label="Add a step"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </form>
    </div>
  )
}
