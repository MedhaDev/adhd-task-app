import type { ReactNode } from 'react'
import { textSymbol } from '../lib/textSymbol'
import { EditLine } from './EditLine'

export type TaskAction = { symbol: ReactNode; label: string; onClick: () => void }

type Props = {
  title: string
  open: boolean
  /** Tap the name: it opens, already editable, with the symbols underneath. */
  onOpen: () => void
  onClose: () => void
  onRename: (title: string) => void
  actions: TaskAction[]
  /** Shown at the end of the actions line (for example, the task's area). */
  trailing?: ReactNode
  /** Extra things under the task (its steps, a timer box…). */
  children?: ReactNode
  className?: string
  strong?: boolean
  /** A faint note after the name when closed, like "· 3" for things left inside. */
  hint?: string
}

/**
 * A task is just its name. Tap it to edit the words right there and to show
 * one quiet line of symbols. Return closes it again.
 */
export function TaskItem(props: Props) {
  const { title, open, onOpen, onClose, onRename, actions, trailing, children, className, strong, hint } = props
  const nameClass = `task-name${strong ? ' task-name-strong' : ''}`
  return (
    <li className={`task-row ${className ?? ''}`}>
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
              key={a.label}
              type="button"
              className="symbol-button"
              aria-label={a.label}
              title={a.label}
              // Keep the name's text box from losing focus before the tap lands.
              onMouseDown={(e) => e.preventDefault()}
              onClick={a.onClick}
            >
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
