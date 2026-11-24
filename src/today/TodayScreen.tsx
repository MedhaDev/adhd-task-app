import { Alert } from '../components/Alert'
import { EditableTitle } from '../components/EditableTitle'
import { AREA_LABELS } from '../data/areas'
import type { TodayTask } from '../data/today'
import { useToday } from '../data/useToday'
import { routeHref } from '../lib/useRoute'
import { ParkedReview } from '../timer/ParkingLot'
import { StartButtons } from '../timer/StartButtons'
import { useTimerContext } from '../timer/timerState'
import type { Minutes } from '../timer/clock'
import { ProgressLine, StepList } from './Steps'

/** The first step not yet ticked, so each task shows where to pick it up. */
function nextStep(task: TodayTask): string | null {
  return task.steps.find((s) => s.done_at === null)?.body ?? null
}

export function TodayScreen() {
  const today = useToday()
  const { timer, lot } = useTimerContext()
  const [top, ...rest] = today.active
  const regularCount = today.active.filter((t) => t.area !== 'fun').length

  function startTimer(task: TodayTask, minutes: Minutes) {
    const step = task.steps.find((s) => s.done_at === null) ?? null
    timer.start({ taskId: task.id, taskTitle: task.title, stepId: step?.id ?? null, stepBody: step?.body ?? null }, minutes)
  }

  if (today.loading) {
    return (
      <p className="label" aria-live="polite">
        Loading…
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
          Couldn't load Today. Your tasks are safe; this is only the connection.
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
          Nothing in Today yet. <a href={routeHref('later')}>Pick up to 3 from Later →</a>
        </p>
      ) : (
        <>
          <article className="today-top" aria-label={`Start here: ${top.title}`}>
            <span className="label">Start here{top.area ? ` · ${AREA_LABELS[top.area]}` : ''}</span>
            <EditableTitle
              as="h2"
              className="today-top-title"
              value={top.title}
              onSave={(title) => today.rename(top, title)}
            />
            <StepList
              steps={top.steps}
              onToggle={(step) => void today.toggleStep(top, step)}
              onAdd={(body) => today.addStepTo(top, body)}
            />
            <StartButtons taskTitle={top.title} onStart={(m) => startTimer(top, m)} />
            <div className="actions">
              <button type="button" className="link-button" onClick={() => void today.finish(top)}>
                Done
              </button>
              <button type="button" className="link-button" onClick={() => void today.backToLater(top)}>
                Back to Later
              </button>
            </div>
          </article>

          {rest.length > 0 ? (
            <ul className="task-list" aria-label="Also today">
              {rest.map((task) => (
                <li key={task.id} className="task-row">
                  <div className="task-line">
                    <EditableTitle value={task.title} onSave={(title) => today.rename(task, title)} />
                    {task.area ? <span className="label">{AREA_LABELS[task.area]}</span> : null}
                  </div>
                  {nextStep(task) ? <p className="muted step-hint">next: {nextStep(task)}</p> : null}
                  <ProgressLine steps={task.steps} />
                  <div className="actions">
                    <button type="button" className="link-button label" onClick={() => void today.putFirst(task)}>
                      Start here
                    </button>
                    <button type="button" className="link-button label" onClick={() => void today.finish(task)}>
                      Done
                    </button>
                    <button type="button" className="link-button label" onClick={() => void today.backToLater(task)}>
                      Later
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {regularCount < 3 ? (
            <p className="muted">
              <a href={routeHref('later')}>Room for one more → pick from Later</a>
            </p>
          ) : null}
        </>
      )}

      {timer.minutesToday > 0 ? (
        <p className="muted shown-up">You showed up for {timer.minutesToday} min today.</p>
      ) : null}

      {today.done.length > 0 ? (
        <section className="done-today" aria-label="Done today">
          <span className="label">Done today</span>
          <ul className="done-list">
            {today.done.map((task) => (
              <li key={task.id}>{task.title}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  )
}
