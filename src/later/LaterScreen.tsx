import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert } from '../components/Alert'
import { EditableTitle } from '../components/EditableTitle'
import { AREA_LABELS, AREAS, type Area } from '../data/areas'
import { useLaterTasks, type LaterItem } from '../data/useLaterTasks'
import { StartButtons } from '../timer/StartButtons'
import { useTimerContext } from '../timer/timerState'
import type { Minutes } from '../timer/clock'
import { AreaPicker } from './AreaPicker'
import { MoveToToday } from './MoveToToday'
import { SortTasks } from './SortTasks'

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

type Open = { id: string; panel: 'area' | 'today' | 'start' } | null

export function LaterScreen() {
  const later = useLaterTasks()
  const { timer } = useTimerContext()
  const [draft, setDraft] = useState('')
  const [filter, setFilter] = useState<Filter>(readFilter)
  const [open, setOpen] = useState<Open>(null)
  const [sorting, setSorting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // On a laptop, N jumps to the add box (not advertised on screen).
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

  // New tasks go into the area you're looking at; "All" means no area yet.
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

  function toggle(id: string, panel: NonNullable<Open>['panel']) {
    setOpen((current) => (current?.id === id && current.panel === panel ? null : { id, panel }))
  }

  function startTimer(item: LaterItem, minutes: Minutes) {
    setOpen(null)
    timer.start({ taskId: item.id, taskTitle: item.title, stepId: null, stepBody: null }, minutes)
  }

  const visible = later.items.filter((item) => filter === 'all' || item.area === filter)
  const hasUnsorted = later.items.some((item) => item.area === null && item.save === 'saved')

  if (sorting) {
    return (
      <SortTasks
        items={later.items.filter((i) => i.save === 'saved')}
        onSort={(id, area) => void later.setArea(id, area)}
        onClose={() => setSorting(false)}
      />
    )
  }

  return (
    <section className="later" aria-labelledby="later-title">
      <h2 id="later-title" className="sr-only">
        Later
      </h2>

      <div className="chips filters" role="group" aria-label="Area">
        <button type="button" className="chip label" aria-pressed={filter === 'all'} onClick={() => chooseFilter('all')}>
          All
        </button>
        {AREAS.map((area) => (
          <button
            key={area}
            type="button"
            className="chip label"
            aria-pressed={filter === area}
            onClick={() => chooseFilter(area)}
          >
            {AREA_LABELS[area]}
          </button>
        ))}
      </div>

      <form className="dump" onSubmit={submit}>
        <label className="field-label">
          <span className="label">Brain dump{newTaskArea ? ` · into ${AREA_LABELS[newTaskArea]}` : ''}</span>
          <input
            ref={inputRef}
            className="field dump-field"
            type="text"
            name="title"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={500}
            placeholder="Reply to the recruiter"
            aria-label="New task"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button className="button" type="submit">
          Add
        </button>
      </form>

      {filter === 'all' && hasUnsorted ? (
        <button type="button" className="link-button sort-link" onClick={() => setSorting(true)}>
          Sort the new ones →
        </button>
      ) : null}

      {later.loadError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={() => void later.reload()}>
              Try again
            </button>
          }
        >
          Couldn't load your Later list. Anything you add is kept on this device until it saves.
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
          <span>Deleted "{later.recentlyDeleted.title}".</span>
          <button type="button" className="link-button" onClick={later.undoDelete}>
            Undo
          </button>
        </div>
      ) : null}

      {later.loading ? (
        <p className="label" aria-live="polite">
          Loading…
        </p>
      ) : visible.length === 0 ? (
        <p className="empty-state">
          {filter === 'all'
            ? 'Your brain dump is empty. Type anything on your mind above.'
            : `Nothing in ${AREA_LABELS[filter]} right now.`}
        </p>
      ) : (
        <ul className="task-list">
          {visible.map((item) => (
            <TaskRow
              key={item.id}
              item={item}
              open={open?.id === item.id ? open.panel : null}
              onToggle={(panel) => toggle(item.id, panel)}
              onSetArea={(area) => {
                void later.setArea(item.id, area)
                setOpen(null)
              }}
              onRename={(title) => later.rename(item.id, title)}
              onRetry={() => later.retry(item.id)}
              onDone={() => void later.markDone(item.id)}
              onDelete={() => later.remove(item.id)}
              onStart={(m) => startTimer(item, m)}
              onMoved={() => {
                setOpen(null)
                later.dropMoved(item.id)
              }}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

type RowProps = {
  item: LaterItem
  open: 'area' | 'today' | 'start' | null
  onToggle: (panel: 'area' | 'today' | 'start') => void
  onSetArea: (area: Area | null) => void
  onRename: (title: string) => Promise<boolean>
  onRetry: () => void
  onDone: () => void
  onDelete: () => void
  onStart: (minutes: Minutes) => void
  onMoved: () => void
}

function TaskRow(props: RowProps) {
  const { item, open, onToggle, onSetArea, onRename, onRetry, onDone, onDelete, onStart, onMoved } = props
  const saved = item.save === 'saved'
  return (
    <li className="task-row">
      <div className="task-line">
        <EditableTitle value={item.title} onSave={onRename} />
        <button
          type="button"
          className="area-tag label"
          aria-expanded={open === 'area'}
          aria-label={`Area: ${item.area ? AREA_LABELS[item.area] : 'none'}. Change area`}
          onClick={() => onToggle('area')}
        >
          {item.area ? AREA_LABELS[item.area] : 'no area'}
        </button>
      </div>

      {saved ? (
        <div className="actions row-actions">
          <button type="button" className="link-button label" aria-expanded={open === 'start'} onClick={() => onToggle('start')}>
            Start
          </button>
          <button
            type="button"
            className="link-button label"
            aria-expanded={open === 'today'}
            aria-label={`Move "${item.title}" to Today`}
            onClick={() => onToggle('today')}
          >
            Today →
          </button>
          <button type="button" className="link-button label" aria-label={`Mark "${item.title}" done`} onClick={onDone}>
            Done ✓
          </button>
          <button type="button" className="link-button label" aria-label={`Delete "${item.title}"`} onClick={onDelete}>
            Delete
          </button>
        </div>
      ) : null}

      {open === 'area' ? <AreaPicker value={item.area} onPick={onSetArea} label="Choose an area" allowNone /> : null}
      {open === 'start' ? <StartButtons taskTitle={item.title} onStart={onStart} showLabel={false} /> : null}
      {open === 'today' ? (
        <MoveToToday taskId={item.id} title={item.title} onMoved={onMoved} onCancel={() => onToggle('today')} />
      ) : null}

      {item.save === 'saving' ? (
        <span className="label" aria-live="polite">
          Saving…
        </span>
      ) : null}
      {item.save === 'failed' ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={onRetry}>
              Try again
            </button>
          }
        >
          Couldn't save this yet. It's kept on this device.
        </Alert>
      ) : null}
    </li>
  )
}
