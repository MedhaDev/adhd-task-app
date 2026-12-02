import { useState } from 'react'
import type { DoneTask } from '../data/today'
import { useTapAway } from '../components/useTapAway'

type Props = {
  done: DoneTask[]
  onUndo: (task: DoneTask) => void
  onDelete: (task: DoneTask) => void
}

/** What's done today, crossed out. Tap one to undo an accidental "done" or delete it. */
export function DoneList({ done, onUndo, onDelete }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="done-list" aria-label="Done today">
      {done.map((task) => (
        <DoneRow
          key={task.id}
          task={task}
          open={open === task.id}
          onOpen={() => setOpen((id) => (id === task.id ? null : task.id))}
          onClose={() => setOpen(null)}
          onUndo={() => {
            setOpen(null)
            onUndo(task)
          }}
          onDelete={() => {
            setOpen(null)
            onDelete(task)
          }}
        />
      ))}
    </ul>
  )
}

type RowProps = {
  task: DoneTask
  open: boolean
  onOpen: () => void
  onClose: () => void
  onUndo: () => void
  onDelete: () => void
}

function DoneRow({ task, open, onOpen, onClose, onUndo, onDelete }: RowProps) {
  const row = useTapAway<HTMLLIElement>(open, onClose)
  return (
    <li ref={row}>
      <button type="button" className="done-name" aria-expanded={open} onClick={onOpen}>
        {task.title}
      </button>
      {open ? (
        <div className="task-actions">
          <button type="button" className="action-word" onClick={onUndo}>
            not done
          </button>
          <button type="button" className="action-word action-danger" onClick={onDelete}>
            delete
          </button>
        </div>
      ) : null}
    </li>
  )
}
