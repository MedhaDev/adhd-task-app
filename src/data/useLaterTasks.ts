import { useCallback, useEffect, useRef, useState } from 'react'
import type { Area } from './areas'
import { outbox, type PendingTask } from './outbox'
import { addStep, deleteStep, finishTask, setStepDone, updateStepBody, type Step } from './today'
import {
  deleteTask,
  fetchTasks,
  insertTask,
  updateTaskArea,
  updateTaskTitle,
  updateTaskWeek,
  type Task,
  type TaskList,
} from './tasks'

export type SaveState = 'saved' | 'saving' | 'failed'
export type LaterItem = {
  id: string
  title: string
  area: Area | null
  createdAt: string
  save: SaveState
  steps: Step[]
}

const UNDO_MS = 5000

function fromTask(t: Task): LaterItem {
  return { id: t.id, title: t.title, area: t.area, createdAt: t.created_at, save: 'saved', steps: t.steps }
}

function fromPending(p: PendingTask, save: SaveState): LaterItem {
  return { id: p.id, title: p.title, area: p.area, createdAt: p.createdAt, save, steps: [] }
}

function newId(): string {
  return crypto.randomUUID()
}

/** Pending tasks made before lists existed belong to Later. */
const listOf = (p: PendingTask): TaskList => p.list ?? 'later'

/** One list of tasks (Later, this week, or goals), saved safely: see outbox.ts. */
export function useLaterTasks(list: TaskList = 'later') {
  const [items, setItems] = useState<LaterItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [recentlyDeleted, setRecentlyDeleted] = useState<LaterItem | null>(null)
  const deleteTimer = useRef<number | null>(null)

  const patch = useCallback((id: string, change: Partial<LaterItem>) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)))
  }, [])

  const save = useCallback(
    async (pending: PendingTask) => {
      patch(pending.id, { save: 'saving' })
      try {
        await insertTask({ id: pending.id, title: pending.title, area: pending.area, list: listOf(pending) })
        outbox.remove(pending.id)
        patch(pending.id, { save: 'saved' })
      } catch {
        patch(pending.id, { save: 'failed' })
      }
    },
    [patch],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    const waiting = outbox.list().filter((p) => listOf(p) === list)
    try {
      const saved = (await fetchTasks(list)).map(fromTask)
      const savedIds = new Set(saved.map((s) => s.id))
      const unsent = waiting.filter((p) => !savedIds.has(p.id))
      waiting.filter((p) => savedIds.has(p.id)).forEach((p) => outbox.remove(p.id))
      setItems([...unsent.map((p) => fromPending(p, 'saving')), ...saved])
      unsent.forEach((p) => void save(p))
    } catch {
      // Still show tasks waiting on this device, so nothing looks lost.
      setItems(waiting.map((p) => fromPending(p, 'failed')))
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [save, list])

  useEffect(() => {
    void load()
  }, [load])

  const add = useCallback(
    (title: string, area: Area | null) => {
      const trimmed = title.trim()
      if (!trimmed) return
      const pending: PendingTask = { id: newId(), title: trimmed, area, createdAt: new Date().toISOString(), list }
      outbox.add(pending)
      setItems((list) => [fromPending(pending, 'saving'), ...list])
      void save(pending)
    },
    [save, list],
  )

  const retry = useCallback(
    (id: string) => {
      const pending = outbox.list().find((p) => p.id === id)
      if (pending) void save(pending)
    },
    [save],
  )

  const setArea = useCallback(
    async (id: string, area: Area | null) => {
      const before = items.find((i) => i.id === id)
      if (!before) return
      setActionError(null)
      patch(id, { area })
      if (before.save !== 'saved') {
        // Not in the database yet: update the copy waiting on this device.
        const pending = outbox.list().find((p) => p.id === id)
        if (pending) outbox.add({ ...pending, area })
        return
      }
      try {
        await updateTaskArea(id, area)
      } catch {
        patch(id, { area: before.area })
        setActionError(`Couldn't change the area of "${before.title}". Try again.`)
      }
    },
    [items, patch],
  )

  /** Rename a task. Unsaved tasks are renamed in the copy waiting on this device. */
  const rename = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      const trimmed = title.trim()
      const before = items.find((i) => i.id === id)
      if (!before || !trimmed || trimmed === before.title) return true
      setActionError(null)
      patch(id, { title: trimmed })
      if (before.save !== 'saved') {
        const pending = outbox.list().find((p) => p.id === id)
        if (pending) outbox.add({ ...pending, title: trimmed })
        return true
      }
      try {
        await updateTaskTitle(id, trimmed)
        return true
      } catch {
        patch(id, { title: before.title })
        setActionError(`Couldn't rename "${before.title}". Try again.`)
        return false
      }
    },
    [items, patch],
  )

  const patchSteps = useCallback((id: string, change: (steps: Step[]) => Step[]) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, steps: change(item.steps) } : item)))
  }, [])

  /** Tick or untick a step inside a Later task; put it back and say so if saving fails. */
  const toggleStep = useCallback(
    async (item: LaterItem, step: Step) => {
      const nowDone = step.done_at === null
      setActionError(null)
      patchSteps(item.id, (steps) =>
        steps.map((s) => (s.id === step.id ? { ...s, done_at: nowDone ? new Date().toISOString() : null } : s)),
      )
      try {
        await setStepDone(step.id, nowDone)
      } catch {
        patchSteps(item.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, done_at: step.done_at } : s)))
        setActionError(`Couldn't save the tick on "${step.body}". Try again.`)
      }
    },
    [patchSteps],
  )

  /** Add a step (or a list item) to a Later task. Returns false if it couldn't be saved. */
  const addStepTo = useCallback(
    async (item: LaterItem, body: string): Promise<boolean> => {
      const trimmed = body.trim()
      if (!trimmed || item.save !== 'saved') return false
      const position = item.steps.reduce((max, s) => Math.max(max, s.position), -1) + 1
      const step: Step = { id: crypto.randomUUID(), body: trimmed, position, done_at: null }
      setActionError(null)
      patchSteps(item.id, (steps) => [...steps, step])
      try {
        await addStep({ id: step.id, taskId: item.id, body: trimmed, position })
        return true
      } catch {
        patchSteps(item.id, (steps) => steps.filter((s) => s.id !== step.id))
        setActionError(`Couldn't add "${trimmed}". It's still in the box; try again.`)
        return false
      }
    },
    [patchSteps],
  )

  /** Change a step's words; clearing them removes the step. Puts it back and says so if saving fails. */
  const editStep = useCallback(
    async (item: LaterItem, step: Step, body: string) => {
      const trimmed = body.trim()
      if (trimmed === step.body) return
      setActionError(null)
      if (!trimmed) {
        patchSteps(item.id, (steps) => steps.filter((s) => s.id !== step.id))
        try {
          await deleteStep(step.id)
        } catch {
          patchSteps(item.id, (steps) => [...steps, step].sort((a, b) => a.position - b.position))
          setActionError(`Couldn't remove "${step.body}". Try again.`)
        }
        return
      }
      patchSteps(item.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, body: trimmed } : s)))
      try {
        await updateStepBody(step.id, trimmed)
      } catch {
        patchSteps(item.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, body: step.body } : s)))
        setActionError(`Couldn't save "${trimmed}". Try again.`)
      }
    },
    [patchSteps],
  )

  /** Move a task onto this week's list, or back to Later. It leaves the list you're looking at. */
  const setWeek = useCallback(
    async (id: string, thisWeek: boolean) => {
      const item = items.find((i) => i.id === id)
      if (!item || item.save !== 'saved') return
      setActionError(null)
      setItems((list) => list.filter((i) => i.id !== id))
      try {
        await updateTaskWeek(id, thisWeek)
      } catch {
        setItems((list) => [item, ...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
        setActionError(`Couldn't move "${item.title}". It's still here; try again.`)
      }
    },
    [items],
  )

  /** Tick a task off straight from Later; it shows up in Done today. */
  const markDone = useCallback(
    async (id: string) => {
      const item = items.find((i) => i.id === id)
      if (!item || item.save !== 'saved') return
      setActionError(null)
      setItems((list) => list.filter((i) => i.id !== id))
      try {
        await finishTask(id)
      } catch {
        setItems((list) => [item, ...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
        setActionError(`Couldn't mark "${item.title}" done, so it's back in the list. Try again.`)
      }
    },
    [items],
  )

  const finishDelete = useCallback(async (item: LaterItem) => {
    deleteTimer.current = null
    setRecentlyDeleted(null)
    try {
      // Remove the device copy first so an unsaved task isn't retried, then
      // delete from the database (a no-op if it never got there).
      outbox.remove(item.id)
      await deleteTask(item.id)
    } catch {
      setItems((list) => [item, ...list])
      setActionError(`Couldn't delete "${item.title}", so it's back in the list. Try again.`)
    }
  }, [])

  const remove = useCallback(
    (id: string) => {
      const item = items.find((i) => i.id === id)
      if (!item) return
      // Only one undo at a time: finish any earlier delete straight away.
      if (deleteTimer.current !== null && recentlyDeleted) {
        window.clearTimeout(deleteTimer.current)
        void finishDelete(recentlyDeleted)
      }
      setItems((list) => list.filter((i) => i.id !== id))
      setRecentlyDeleted(item)
      deleteTimer.current = window.setTimeout(() => void finishDelete(item), UNDO_MS)
    },
    [items, recentlyDeleted, finishDelete],
  )

  const undoDelete = useCallback(() => {
    if (deleteTimer.current !== null) window.clearTimeout(deleteTimer.current)
    deleteTimer.current = null
    if (recentlyDeleted) {
      const restored = recentlyDeleted
      setItems((list) => [restored, ...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    }
    setRecentlyDeleted(null)
  }, [recentlyDeleted])

  return {
    items,
    loading,
    loadError,
    actionError,
    recentlyDeleted,
    reload: load,
    add,
    retry,
    setArea,
    rename,
    markDone,
    setWeek,
    toggleStep,
    addStepTo,
    editStep,
    remove,
    undoDelete,
    dismissError: () => setActionError(null),
    /** Take a task off this list after it moved to Today (it isn't deleted). */
    dropMoved: (id: string) => setItems((list) => list.filter((i) => i.id !== id)),
  }
}
