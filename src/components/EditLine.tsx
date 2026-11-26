import { useState, type KeyboardEvent } from 'react'

type Props = {
  value: string
  label: string
  onSave: (next: string) => void
  /** Called after Return or Escape (and after tapping away, if closeOnBlur). */
  onDone: () => void
  closeOnBlur?: boolean
  className?: string
}

/**
 * Text you edit in place, looking like the words it replaces.
 * Return saves and finishes; Escape finishes without saving; tapping away saves.
 */
export function EditLine({ value, label, onSave, onDone, closeOnBlur = false, className = '' }: Props) {
  const [draft, setDraft] = useState(value)

  function save() {
    if (draft.trim() !== value) onSave(draft)
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      save()
      onDone()
    } else if (event.key === 'Escape') {
      setDraft(value)
      onDone()
    }
  }

  return (
    <input
      className={`edit-line ${className}`}
      type="text"
      autoFocus
      enterKeyHint="done"
      maxLength={500}
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={onKey}
      onBlur={() => {
        save()
        if (closeOnBlur) onDone()
      }}
    />
  )
}
