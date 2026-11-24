import { useState, type KeyboardEvent } from 'react'

type Props = {
  value: string
  onSave: (next: string) => Promise<boolean> | boolean | void
  className?: string
  as?: 'p' | 'h2'
}

/** Tap a task's name to edit it. Enter or tapping away saves; Escape cancels. */
export function EditableTitle({ value, onSave, className = 'task-title', as = 'p' }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const Tag = as

  function start() {
    setDraft(value)
    setEditing(true)
  }

  async function finish() {
    const next = draft.trim()
    setEditing(false)
    if (!next || next === value) return
    await onSave(next)
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      void finish()
    } else if (event.key === 'Escape') {
      setEditing(false)
    }
  }

  if (editing) {
    return (
      <input
        className={`field title-field ${className}`}
        type="text"
        autoFocus
        maxLength={500}
        aria-label={`Edit "${value}"`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => void finish()}
      />
    )
  }

  return (
    <Tag className={className}>
      <button type="button" className="title-button" onClick={start} aria-label={`${value}. Edit name`}>
        {value}
      </button>
    </Tag>
  )
}
