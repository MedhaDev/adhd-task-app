import type { ReactNode } from 'react'
import { EditLine } from './EditLine'
import { useTapAway } from './useTapAway'

/** One plain word under an open task. `danger` (delete) sits apart, on the right, in red. */
export type TaskAction = { word: string; onClick: () => void; danger?: boolean }

type Props = {
  title: string
  open: boolean
  /** Tap the name: it opens, already editable, with a few words underneath. */
  onOpen: () => void
  onClose: () => void
  onRename: (title: string) => void
  actions: TaskAction[]
  /** Extra things under the task (its steps, a timer box…). */
  children?: ReactNode
  className?: string
  strong?: boolean
  /** A faint note after the name when closed, like "· 3" for things left inside. */
  hint?: string
}

/**
 * A task is just its name. Tap it to edit the words right there and to show
 * one quiet line of words. Return, or a tap anywhere else, closes it again.
 */
export function TaskItem(props: Props) {
  const { title, open, onOpen, onClose, onRename, actions, children, className, strong, hint } = props
  const nameClass = `task-name${strong ? ' task-name-strong' : ''}`
  const row = useTapAway<HTMLLIElement>(open, onClose)
  return (
    <li ref={row} className={`task-row ${className ?? ''}`}>
      {open ? (
        <EditLine value={title} label={`Edit "${title}"`} onSave={onRename} onDone={onClose} className={nameClass} />
      ) : (
        <button type="button" className={nameClass} aria-expanded={false} onClick={onOpen}>
          {title}
          {hint ? <span className="task-hint"> {hint}</span> : null}
        </button>
      )}
      {open ? (
        <div className="task-actions">
          {actions.map((a) => (
            <button
              key={a.word}
              type="button"
              className={a.danger ? 'action-word action-danger' : 'action-word'}
              // Keep the name's text box from losing focus before the tap lands.
              onMouseDown={(e) => e.preventDefault()}
              onClick={a.onClick}
            >
              {a.word}
            </button>
          ))}
        </div>
      ) : null}
      {children}
    </li>
  )
}
