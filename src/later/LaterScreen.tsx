import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert } from '../components/Alert'
import { TaskItem } from '../components/TaskItem'
import { AREA_LABELS, AREA_WORDS, AREAS, type Area } from '../data/areas'
import { useLaterTasks, type LaterItem } from '../data/useLaterTasks'
import { SetTimer } from '../timer/SetTimer'
import { useTimerContext } from '../timer/timerState'
import type { Minutes } from '../timer/clock'
import { AreaWords } from './AreaWords'
import { MoveToToday } from './MoveToToday'
import { StepList } from '../today/Steps'
import { moveErrorMessage, moveToToday } from '../data/today'

type Filter = Area | 'all'
const FILTER_KEY = 'today.laterFilter'

function readFilter(): Filter {
  try {
    const value = window.localStorage.getItem(FILTER_KEY)
    return value && (AREAS as readonly string[]).includes(value) ? (value as Area) : 'all'
  } catch {
    return 'all'
  }
}

function storeFilter(filter: Filter) {
  try {
    window.localStorage.setItem(FILTER_KEY, filter)
  } catch {
    // Fine: the filter just won't be remembered.
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

type Panel = 'actions' | 'area' | 'timer' | 'today'
type Open = { id: string; panel: Panel } | null

export function LaterScreen() {
  const later = useLaterTasks()
  const { timer } = useTimerContext()
  const [draft, setDraft] = useState('')
  const [filter, setFilter] = useState<Filter>(readFilter)
  const [open, setOpen] = useState<Open>(null)
  const [moveError, setMoveError] = useState<{ id: string; message: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // On a laptop, N jumps to the add box (not shown on screen).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'n' || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // New tasks go into the area you're looking at; "all" means no area yet.
  const newTaskArea: Area | null = filter === 'all' ? null : filter

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    later.add(draft, newTaskArea)
    setDraft('')
    inputRef.current?.focus()
  }

  function chooseFilter(next: Filter) {
    setFilter(next)
    storeFilter(next)
  }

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
      later.dropMoved(item.id)
    } catch (caught) {
      setMoveError({ id: item.id, message: moveErrorMessage(caught) })
    }
  }

  const visible = later.items.filter((item) => filter === 'all' || item.area === filter)

  return (
    <section className="later" aria-labelledby="later-title">
      <h2 id="later-title" className="sr-only">
        Later
      </h2>

      <div className="area-words filters" role="group" aria-label="Area">
        <button type="button" className="word-button" aria-pressed={filter === 'all'} onClick={() => chooseFilter('all')}>
          all
        </button>
        {AREAS.map((area) => (
          <button
            key={area}
            type="button"
            className="word-button"
            aria-pressed={filter === area}
            onClick={() => chooseFilter(area)}
          >
            {AREA_WORDS[area]}
          </button>
        ))}
      </div>

      <form className="dump" onSubmit={submit}>
        <input
          ref={inputRef}
          className="field dump-field"
          type="text"
          name="title"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={500}
          placeholder="+ new"
          aria-label={newTaskArea ? `New task in ${AREA_LABELS[newTaskArea]}` : 'New task'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </form>

      {later.loadError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={() => void later.reload()}>
              Try again
            </button>
          }
        >
          Couldn't load Later. New tasks wait on this device until they save.
        </Alert>
      ) : null}

      {later.actionError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={later.dismissError}>
              OK
            </button>
          }
        >
          {later.actionError}
        </Alert>
      ) : null}

      {later.recentlyDeleted ? (
        <div className="undo-bar" role="status">
          <span>Deleted.</span>
          <button type="button" className="link-button" onClick={later.undoDelete}>
            Undo
          </button>
        </div>
      ) : null}

      {later.loading ? (
        <p className="muted" aria-live="polite">
          …
        </p>
      ) : visible.length === 0 ? null : (
        <ul className="task-list">
          {visible.map((item) => {
            const isOpen = open?.id === item.id
            const panel = isOpen ? open.panel : null
            const saved = item.save === 'saved'
            return (
              <TaskItem
                key={item.id}
                title={item.title}
                hint={(() => {
                  const left = item.steps.filter((st) => st.done_at === null).length
                  return left > 0 ? `· ${left}` : undefined
                })()}
                open={isOpen}
                onOpen={() => setOpen({ id: item.id, panel: 'actions' })}
                onClose={() => setOpen(null)}
                onRename={(t) => void later.rename(item.id, t)}
                actions={
                  saved
                    ? [
                        { symbol: '▶', label: 'Set timer', onClick: () => toggle(item.id, 'timer') },
                        {
                          symbol: '→',
                          label: 'Move to Today',
                          onClick: () => (item.steps.length > 0 ? void moveWithSteps(item) : toggle(item.id, 'today')),
                        },
                        {
                          symbol: '✓',
                          label: 'Mark done',
                          onClick: () => {
                            setOpen(null)
                            void later.markDone(item.id)
                          },
                        },
                        {
                          symbol: '×',
                          label: 'Delete',
                          onClick: () => {
                            setOpen(null)
                            later.remove(item.id)
                          },
                        },
                      ]
                    : []
                }
                trailing={
                  <button
                    type="button"
                    className="word-button area-word"
                    aria-label={`Area: ${item.area ? AREA_LABELS[item.area] : 'none'}. Change`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggle(item.id, 'area')}
                  >
                    {item.area ? AREA_WORDS[item.area] : 'no area'}
                  </button>
                }
              >
                {panel === 'actions' && saved ? (
                  <StepList
                    steps={item.steps}
                    onToggle={(st) => void later.toggleStep(item, st)}
                    onAdd={(body) => later.addStepTo(item, body)}
                    onEdit={(st, body) => void later.editStep(item, st, body)}
                  />
                ) : null}
                {moveError?.id === item.id ? <Alert>{moveError.message}</Alert> : null}
                {panel === 'area' ? (
                  <AreaWords
                    value={item.area}
                    onPick={(area) => {
                      void later.setArea(item.id, area)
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
                      later.dropMoved(item.id)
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
                      <button type="button" className="link-button" onClick={() => later.retry(item.id)}>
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
    </section>
  )
}
