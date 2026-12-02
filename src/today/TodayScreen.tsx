import { useState } from 'react'
import { Alert } from '../components/Alert'
import { EditLine } from '../components/EditLine'
import { TaskItem } from '../components/TaskItem'
import { textSymbol } from '../lib/textSymbol'
import type { TodayTask } from '../data/today'
import { useToday } from '../data/useToday'
import { routeHref } from '../lib/useRoute'
import { ParkedReview } from '../timer/ParkingLot'
import { SetTimer } from '../timer/SetTimer'
import { useTimerContext } from '../timer/timerState'
import type { Minutes } from '../timer/clock'
import { StepList } from './Steps'
import { journalDay } from '../data/journal'
import { pickFor } from '../lib/lines'
import { useWelcomeBack } from './useWelcomeBack'
import { useTapAway } from '../components/useTapAway'
import { DoneList } from './DoneList'
import { CheckIn } from '../coach/CheckIn'

type Open = { id: string; panel: 'actions' | 'timer' } | null

export function TodayScreen() {
  const today = useToday()
  const { timer, lot } = useTimerContext()
  const [open, setOpen] = useState<Open>(null)
  const welcome = useWelcomeBack()
  const [top, ...rest] = today.active
  const topBox = useTapAway<HTMLElement>(Boolean(top) && open?.id === top?.id, () => setOpen(null))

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

      {today.note ? (
        <p className="timer-note" role="status">
          {today.note}
        </p>
      ) : null}

      <ParkedReview lot={lot} />

      {welcome ? <p className="voice-line">{welcome}</p> : null}

      <CheckIn onTodayChanged={() => void today.reload()} />

      {!top ? (
        <div className="empty-state">
          <p className="voice-line">{pickFor(today.done.length > 0 ? 'allDone' : 'todayEmpty', journalDay())}</p>
          {today.done.length > 0 ? null : <a href={routeHref('later')}>Pick something from Later →</a>}
        </div>
      ) : (
        <>
          <article ref={topBox} className="today-top" aria-label={`Now: ${top.title}`}>
            <h2 className="today-top-title">
              {is(top.id, 'actions') ? (
                <EditLine
                  value={top.title}
                  label={`Edit "${top.title}"`}
                  onSave={(t) => void today.rename(top, t)}
                  onDone={() => setOpen(null)}
                  className="task-name task-name-strong"
                />
              ) : (
                <button type="button" className="task-name task-name-strong" onClick={() => toggle(top.id, 'actions')}>
                  {top.title}
                </button>
              )}
            </h2>
            {is(top.id, 'actions') ? (
              <div className="task-actions">
                <button
                  type="button"
                  className="action-word"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void today.finish(top)}
                >
                  done
                </button>
                <button
                  type="button"
                  className="action-word"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void today.backToLater(top)}
                >
                  later
                </button>
              </div>
            ) : null}
            <StepList
              steps={top.steps}
              onToggle={(step) => void today.toggleStep(top, step)}
              onAdd={(body) => today.addStepTo(top, body)}
              onEdit={(step, body) => void today.editStep(top, step, body)}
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
                  onOpen={() => setOpen({ id: task.id, panel: 'actions' })}
                  onClose={() => setOpen(null)}
                  onRename={(t) => void today.rename(task, t)}
                  actions={[
                    { word: 'timer', onClick: () => toggle(task.id, 'timer') },
                    { word: 'first', onClick: () => void today.putFirst(task) },
                    { word: 'done', onClick: () => void today.finish(task) },
                    { word: 'later', onClick: () => void today.backToLater(task) },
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
        <DoneList done={today.done} onUndo={(t) => void today.undo(t)} onDelete={(t) => void today.remove(t)} />
      ) : null}
    </section>
  )
}
