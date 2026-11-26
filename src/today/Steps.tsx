import { useState, type FormEvent } from 'react'
import { EditLine } from '../components/EditLine'
import type { Step } from '../data/today'

type Props = {
  steps: Step[]
  onToggle: (step: Step) => void
  onAdd: (body: string) => Promise<boolean>
  /** New words for a step; empty words remove it. */
  onEdit?: (step: Step, body: string) => void
}

/**
 * A task's steps: the square ticks one off, tapping its words edits them
 * (clear them and press Return to remove it), "+ step" adds the next one.
 */
export function StepList({ steps, onToggle, onAdd, onEdit }: Props) {
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<string | null>(null)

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
            <li key={step.id} className="step" data-done={step.done_at !== null}>
              <input
                type="checkbox"
                aria-label={step.body}
                checked={step.done_at !== null}
                onChange={() => onToggle(step)}
              />
              {editing === step.id && onEdit ? (
                <EditLine
                  value={step.body}
                  label={`Edit step "${step.body}"`}
                  onSave={(body) => onEdit(step, body)}
                  onDone={() => setEditing(null)}
                  closeOnBlur
                  className="step-edit"
                />
              ) : (
                <button
                  type="button"
                  className="step-text"
                  onClick={() => (onEdit ? setEditing(step.id) : onToggle(step))}
                >
                  {step.body}
                </button>
              )}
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
