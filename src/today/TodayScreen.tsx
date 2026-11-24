import { useState } from 'react'
import { Alert } from '../components/Alert'
import { PencilIcon } from '../components/PencilIcon'
import { RenameInput, TaskItem } from '../components/TaskItem'
import { textSymbol } from '../lib/textSymbol'
import type { TodayTask } from '../data/today'
import { useToday } from '../data/useToday'
import { routeHref } from '../lib/useRoute'
import { ParkedReview } from '../timer/ParkingLot'
import { SetTimer } from '../timer/SetTimer'
import { useTimerContext } from '../timer/timerState'
import type { Minutes } from '../timer/clock'
import { StepList } from './Steps'

type Open = { id: string; panel: 'actions' | 'timer' | 'edit' } | null

export function TodayScreen() {
  const today = useToday()
  const { timer, lot } = useTimerContext()
  const [open, setOpen] = useState<Open>(null)
  const [top, ...rest] = today.active

  function startTimer(task: TodayTask, minutes: Minutes) {
    const step = task.steps.find((s) => s.done_at === null) ?? null
    setOpen(null)
    timer.start({ taskId: task.id, taskTitle: task.title, stepId: step?.id ?? null, stepBody: step?.body ?? null }, minutes)
  }

  function toggle(id: string, panel: NonNullable<Open>['panel']) {
    setOpen((current) => (current?.id === id && current.panel === panel ? null : { id, panel }))
  }

  const is = (id: string, panel: NonNullable<Open>['panel']) => open?.id === id && open.panel === panel

  if (today.loading) {
    return (
      <p className="muted" aria-live="polite">
        …
      </p>
    )
  }

  return (
    <section className="today" aria-label="Today">
      {today.loadError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={() => void today.reload()}>
              Try again
            </button>
          }
        >
          Couldn't load Today. Your tasks are safe.
        </Alert>
      ) : null}

      {today.actionError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={today.dismissError}>
              OK
            </button>
          }
        >
          {today.actionError}
        </Alert>
      ) : null}

      {timer.note ? (
        <p className="timer-note" role="status">
          {timer.note}
        </p>
      ) : null}

      <ParkedReview lot={lot} />

      {!top ? (
        <p className="empty-state">
          <a href={routeHref('later')}>Pick something from Later →</a>
        </p>
      ) : (
        <>
          <article className="today-top" aria-label={`Now: ${top.title}`}>
            {is(top.id, 'edit') ? (
              <RenameInput value={top.title} onSave={(t) => void today.rename(top, t)} onDone={() => setOpen(null)} />
            ) : (
              <h2 className="today-top-title">
                <button
                  type="button"
                  className="task-name task-name-strong"
                  aria-expanded={is(top.id, 'actions')}
                  onClick={() => toggle(top.id, 'actions')}
                >
                  {top.title}
                </button>
              </h2>
            )}
            {is(top.id, 'actions') ? (
              <div className="task-actions">
                <button type="button" className="symbol-button" aria-label="Mark done" title="Mark done" onClick={() => void today.finish(top)}>
                  {textSymbol('✓')}
                </button>
                <button type="button" className="symbol-button" aria-label="Rename" title="Rename" onClick={() => toggle(top.id, 'edit')}>
                  <PencilIcon />
                </button>
                <button type="button" className="symbol-button" aria-label="Back to Later" title="Back to Later" onClick={() => void today.backToLater(top)}>
                  {textSymbol('←')}
                </button>
              </div>
            ) : null}
            <StepList
              steps={top.steps}
              onToggle={(step) => void today.toggleStep(top, step)}
              onAdd={(body) => today.addStepTo(top, body)}
            />
            {is(top.id, 'timer') ? (
              <SetTimer taskTitle={top.title} onStart={(m) => startTimer(top, m)} />
            ) : (
              <button type="button" className="word-button set-timer-button" onClick={() => toggle(top.id, 'timer')}>
                {textSymbol('▶')} set timer
              </button>
            )}
          </article>

          {rest.length > 0 ? (
            <ul className="task-list" aria-label="Also today">
              {rest.map((task) => (
                <TaskItem
                  key={task.id}
                  title={task.title}
                  open={is(task.id, 'actions') || is(task.id, 'timer')}
                  onToggle={() => toggle(task.id, 'actions')}
                  editing={is(task.id, 'edit')}
                  onRename={(t) => void today.rename(task, t)}
                  onStopEditing={() => setOpen(null)}
                  actions={[
                    { symbol: '▶', label: 'Set timer', onClick: () => toggle(task.id, 'timer') },
                    { symbol: '↑', label: 'Do this first', onClick: () => void today.putFirst(task) },
                    { symbol: '✓', label: 'Mark done', onClick: () => void today.finish(task) },
                    { symbol: <PencilIcon />, label: 'Rename', onClick: () => toggle(task.id, 'edit') },
                    { symbol: '←', label: 'Back to Later', onClick: () => void today.backToLater(task) },
                  ]}
                >
                  {is(task.id, 'timer') ? <SetTimer taskTitle={task.title} onStart={(m) => startTimer(task, m)} /> : null}
                </TaskItem>
              ))}
            </ul>
          ) : null}
        </>
      )}

      {today.done.length > 0 ? (
        <ul className="done-list" aria-label="Done today">
          {today.done.map((task) => (
            <li key={task.id}>{task.title}</li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
