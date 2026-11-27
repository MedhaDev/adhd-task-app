import { useEffect, useState } from 'react'
import { Alert } from '../components/Alert'
import { TaskItem, type TaskAction } from '../components/TaskItem'
import { AREA_LABELS, AREA_WORDS } from '../data/areas'
import { moveErrorMessage, moveToToday } from '../data/today'
import type { TaskList } from '../data/tasks'
import type { LaterItem, useLaterTasks } from '../data/useLaterTasks'
import { SetTimer } from '../timer/SetTimer'
import { useTimerContext } from '../timer/timerState'
import type { Minutes } from '../timer/clock'
import { StepList } from '../today/Steps'
import { pick, pickFor } from '../lib/lines'
import { AreaWords } from './AreaWords'
import { MoveToToday } from './MoveToToday'

type Panel = 'actions' | 'area' | 'timer' | 'today'
type Open = { id: string; panel: Panel } | null

type Props = {
  tasks: ReturnType<typeof useLaterTasks>
  /** The tasks to show (Later may filter by area). */
  items: LaterItem[]
  list: TaskList
}

/**
 * A list of tasks you tap open: the name becomes editable, with one line of
 * symbols and the task's steps underneath. Used by Later and by the Plan page.
 */
export function TaskRows({ tasks, items, list }: Props) {
  const { timer } = useTimerContext()
  const [open, setOpen] = useState<Open>(null)
  const [moveError, setMoveError] = useState<{ id: string; message: string } | null>(null)
  const [cheer, setCheer] = useState<string | null>(null)
  const deletedLine = tasks.recentlyDeleted ? pickFor('deleted', tasks.recentlyDeleted.id) : ''

  useEffect(() => {
    if (!cheer) return
    const id = window.setTimeout(() => setCheer(null), 4000)
    return () => window.clearTimeout(id)
  }, [cheer])

  /** Switch a task's extra box (timer, area, Today); tapping it again goes back to its list. */
  function toggle(id: string, panel: Panel) {
    setOpen((current) => (current?.id === id && current.panel === panel ? { id, panel: 'actions' } : { id, panel }))
  }

  function startTimer(item: LaterItem, minutes: Minutes) {
    setOpen(null)
    timer.start({ taskId: item.id, taskTitle: item.title, stepId: null, stepBody: null }, minutes)
  }

  /** A task that already has steps goes straight to Today: no first-step question. */
  async function moveWithSteps(item: LaterItem) {
    setMoveError(null)
    try {
      await moveToToday(item.id, '')
      setOpen(null)
      tasks.dropMoved(item.id)
    } catch (caught) {
      setMoveError({ id: item.id, message: moveErrorMessage(caught) })
    }
  }

  function closeThen(action: () => void) {
    return () => {
      setOpen(null)
      action()
    }
  }

  function actionsFor(item: LaterItem): TaskAction[] {
    if (item.save !== 'saved') return []
    const finish = {
      symbol: '✓',
      label: 'Mark done',
      onClick: closeThen(() => {
        if (list === 'goal') setCheer(pick('goalDone'))
        void tasks.markDone(item.id)
      }),
    }
    const remove = { symbol: '×', label: 'Delete', onClick: closeThen(() => tasks.remove(item.id)) }
    if (list === 'goal') return [finish, remove]
    return [
      { symbol: '▶', label: 'Set timer', onClick: () => toggle(item.id, 'timer') },
      {
        symbol: '→',
        label: 'Move to Today',
        onClick: () => (item.steps.length > 0 ? void moveWithSteps(item) : toggle(item.id, 'today')),
      },
      finish,
      remove,
    ]
  }

  function trailingFor(item: LaterItem) {
    if (list === 'goal') return undefined
    return (
      <>
        <button
          type="button"
          className="word-button area-word"
          aria-label={`Area: ${item.area ? AREA_LABELS[item.area] : 'none'}. Change`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggle(item.id, 'area')}
        >
          {item.area ? AREA_WORDS[item.area] : 'no area'}
        </button>
        {item.save === 'saved' ? (
          <button
            type="button"
            className="word-button area-word"
            aria-label="This week"
            aria-pressed={list === 'week'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={closeThen(() => void tasks.setWeek(item.id, list !== 'week'))}
          >
            week
          </button>
        ) : null}
      </>
    )
  }

  return (
    <>
      {tasks.actionError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={tasks.dismissError}>
              OK
            </button>
          }
        >
          {tasks.actionError}
        </Alert>
      ) : null}

      {cheer ? (
        <p className="voice-line" role="status">
          {cheer}
        </p>
      ) : null}

      {tasks.recentlyDeleted ? (
        <div className="undo-bar" role="status">
          <span>{deletedLine}</span>
          <button type="button" className="link-button" onClick={tasks.undoDelete}>
            Undo
          </button>
        </div>
      ) : null}

      {tasks.loading ? (
        <p className="muted" aria-live="polite">
          …
        </p>
      ) : items.length === 0 ? null : (
        <ul className="task-list">
          {items.map((item) => {
            const isOpen = open?.id === item.id
            const panel = isOpen ? open.panel : null
            const left = item.steps.filter((st) => st.done_at === null).length
            return (
              <TaskItem
                key={item.id}
                title={item.title}
                hint={left > 0 ? `· ${left}` : undefined}
                open={isOpen}
                onOpen={() => setOpen({ id: item.id, panel: 'actions' })}
                onClose={() => setOpen(null)}
                onRename={(t) => void tasks.rename(item.id, t)}
                actions={actionsFor(item)}
                trailing={trailingFor(item)}
              >
                {panel === 'actions' && item.save === 'saved' ? (
                  <StepList
                    steps={item.steps}
                    onToggle={(st) => void tasks.toggleStep(item, st)}
                    onAdd={(body) => tasks.addStepTo(item, body)}
                    onEdit={(st, body) => void tasks.editStep(item, st, body)}
                  />
                ) : null}
                {moveError?.id === item.id ? <Alert>{moveError.message}</Alert> : null}
                {panel === 'area' ? (
                  <AreaWords
                    value={item.area}
                    onPick={(area) => {
                      void tasks.setArea(item.id, area)
                      setOpen(null)
                    }}
                  />
                ) : null}
                {panel === 'timer' ? <SetTimer taskTitle={item.title} onStart={(m) => startTimer(item, m)} /> : null}
                {panel === 'today' ? (
                  <MoveToToday
                    taskId={item.id}
                    title={item.title}
                    onMoved={() => {
                      setOpen(null)
                      tasks.dropMoved(item.id)
                    }}
                    onCancel={() => setOpen(null)}
                  />
                ) : null}
                {item.save === 'saving' ? (
                  <span className="muted saving" aria-live="polite">
                    saving…
                  </span>
                ) : null}
                {item.save === 'failed' ? (
                  <Alert
                    action={
                      <button type="button" className="link-button" onClick={() => tasks.retry(item.id)}>
                        Try again
                      </button>
                    }
                  >
                    Not saved yet. It's kept on this device.
                  </Alert>
                ) : null}
              </TaskItem>
            )
          })}
        </ul>
      )}
    </>
  )
}
