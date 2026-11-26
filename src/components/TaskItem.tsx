import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { textSymbol } from '../lib/textSymbol'

export type TaskAction = { symbol: ReactNode; label: string; onClick: () => void }

type Props = {
  title: string
  open: boolean
  onToggle: () => void
  actions: TaskAction[]
  /** Shown at the end of the actions line (for example, the task's area). */
  trailing?: ReactNode
  editing: boolean
  onRename: (title: string) => void
  onStopEditing: () => void
  /** Extra things under the task (a timer box, a first-step box…). */
  children?: ReactNode
  className?: string
  strong?: boolean
  /** A faint note after the name when closed, like "· 3" for things left inside. */
  hint?: string
}

/**
 * A task is just its name. Tap it to show a single quiet line of symbols;
 * tap again to hide them.
 */
export function TaskItem(props: Props) {
  const { title, open, onToggle, actions, trailing, editing, onRename, onStopEditing, children, className, strong, hint } = props
  return (
    <li className={`task-row ${className ?? ''}`}>
      {editing ? (
        <RenameInput value={title} onSave={onRename} onDone={onStopEditing} />
      ) : (
        <button
          type="button"
          className={`task-name${strong ? ' task-name-strong' : ''}`}
          aria-expanded={open}
          onClick={onToggle}
        >
          {title}
          {hint && !open ? <span className="task-hint"> {hint}</span> : null}
        </button>
      )}
      {open && !editing ? (
        <div className="task-actions">
          {actions.map((a) => (
            <button key={a.label} type="button" className="symbol-button" aria-label={a.label} title={a.label} onClick={a.onClick}>
              {typeof a.symbol === 'string' ? textSymbol(a.symbol) : a.symbol}
            </button>
          ))}
          {trailing ? <span className="task-trailing">{trailing}</span> : null}
        </div>
      ) : null}
      {children}
    </li>
  )
}

/** Rename in place: Return or tapping away saves, Escape cancels. */
export function RenameInput({ value, onSave, onDone }: { value: string; onSave: (v: string) => void; onDone: () => void }) {
  const [draft, setDraft] = useState(value)

  function finish() {
    const next = draft.trim()
    if (next && next !== value) onSave(next)
    onDone()
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      finish()
    } else if (event.key === 'Escape') {
      onDone()
    }
  }

  return (
    <input
      className="field rename-field"
      type="text"
      autoFocus
      maxLength={500}
      aria-label={`Rename "${value}"`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={onKey}
      onBlur={finish}
    />
  )
}
