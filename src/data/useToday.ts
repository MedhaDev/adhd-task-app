import { useCallback, useEffect, useState } from 'react'
import { deleteTask, updateTaskTitle } from './tasks'
import {
  addStep,
  dayStart,
  deleteStep,
  updateStepBody,
  fetchToday,
  finishTask,
  resetToday,
  sendBackToLater,
  setStepDone,
  startHere,
  undoDone,
  type DoneTask,
  type Step,
  type TodayTask,
  type UndoneTo,
} from './today'

export function useToday() {
  const [active, setActive] = useState<TodayTask[]>([])
  const [done, setDone] = useState<DoneTask[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const load = useCallback(async () => {
    // No "Loading…" flash on reloads after an action: the list stays in place.
    setLoadError(false)
    const since = dayStart()
    try {
      await resetToday(since)
      const result = await fetchToday(since)
      setActive(result.active)
      setDone(result.done)
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const run = useCallback(
    async (action: () => Promise<void>, failure: string) => {
      setActionError(null)
      setNote(null)
      try {
        await action()
      } catch {
        setActionError(failure)
      }
      await load()
    },
    [load],
  )

  const patchSteps = useCallback((taskId: string, change: (steps: Step[]) => Step[]) => {
    setActive((tasks) => tasks.map((t) => (t.id === taskId ? { ...t, steps: change(t.steps) } : t)))
  }, [])

  /** Tick or untick a step right away; put it back and say so if saving fails. */
  const toggleStep = useCallback(
    async (task: TodayTask, step: Step) => {
      const nowDone = step.done_at === null
      const doneAt = nowDone ? new Date().toISOString() : null
      setActionError(null)
      patchSteps(task.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, done_at: doneAt } : s)))
      try {
        await setStepDone(step.id, nowDone)
      } catch {
        patchSteps(task.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, done_at: step.done_at } : s)))
        setActionError(`Couldn't save the tick on "${step.body}". Try again.`)
      }
    },
    [patchSteps],
  )

  /** Adds a step. Returns false if it couldn't be saved, so the typed text can stay. */
  const addStepTo = useCallback(
    async (task: TodayTask, body: string): Promise<boolean> => {
      const trimmed = body.trim()
      if (!trimmed) return false
      const position = task.steps.reduce((max, s) => Math.max(max, s.position), -1) + 1
      const step: Step = { id: crypto.randomUUID(), body: trimmed, position, done_at: null }
      setActionError(null)
      patchSteps(task.id, (steps) => [...steps, step])
      try {
        await addStep({ id: step.id, taskId: task.id, body: trimmed, position })
        return true
      } catch {
        patchSteps(task.id, (steps) => steps.filter((s) => s.id !== step.id))
        setActionError(`Couldn't add the step "${trimmed}". It's still in the box; try again.`)
        return false
      }
    },
    [patchSteps],
  )

  /** Change a step's words; clearing them removes the step. Puts it back and says so if saving fails. */
  const editStep = useCallback(
    async (task: TodayTask, step: Step, body: string) => {
      const trimmed = body.trim()
      if (trimmed === step.body) return
      setActionError(null)
      if (!trimmed) {
        patchSteps(task.id, (steps) => steps.filter((s) => s.id !== step.id))
        try {
          await deleteStep(step.id)
        } catch {
          patchSteps(task.id, (steps) => [...steps, step].sort((a, b) => a.position - b.position))
          setActionError(`Couldn't remove "${step.body}". Try again.`)
        }
        return
      }
      patchSteps(task.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, body: trimmed } : s)))
      try {
        await updateStepBody(step.id, trimmed)
      } catch {
        patchSteps(task.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, body: step.body } : s)))
        setActionError(`Couldn't save "${trimmed}". Try again.`)
      }
    },
    [patchSteps],
  )

  /** Rename a task in place; put the old name back and say so if saving fails. */
  const rename = useCallback(async (task: TodayTask, title: string): Promise<boolean> => {
    const trimmed = title.trim()
    if (!trimmed || trimmed === task.title) return true
    setActionError(null)
    setActive((tasks) => tasks.map((t) => (t.id === task.id ? { ...t, title: trimmed } : t)))
    try {
      await updateTaskTitle(task.id, trimmed)
      return true
    } catch {
      setActive((tasks) => tasks.map((t) => (t.id === task.id ? { ...t, title: task.title } : t)))
      setActionError(`Couldn't rename "${task.title}". Try again.`)
      return false
    }
  }, [])

  return {
    active,
    rename,
    done,
    loading,
    loadError,
    actionError,
    reload: load,
    toggleStep,
    addStepTo,
    editStep,
    finish: (task: TodayTask) => run(() => finishTask(task.id), `Couldn't mark "${task.title}" done. Try again.`),
    putFirst: (task: TodayTask) => run(() => startHere(task.id), `Couldn't move "${task.title}" to the top. Try again.`),
    backToLater: (task: TodayTask) =>
      run(() => sendBackToLater(task.id), `Couldn't move "${task.title}" back to Later. Try again.`),
    /** Undo an accidental "done". Says where it went when that isn't back on Today. */
    undo: (task: DoneTask) =>
      run(async () => {
        const to = await undoDone(task.id)
        setNote(undoneNote(task.title, to))
      }, `Couldn't undo "${task.title}". Try again.`),
    remove: (task: DoneTask) => run(() => deleteTask(task.id), `Couldn't delete "${task.title}". Try again.`),
    note,
    dismissError: () => setActionError(null),
  }
}

function undoneNote(title: string, to: UndoneTo): string | null {
  if (to === 'later') return `"${title}" is back in Later.`
  if (to === 'goal') return `"${title}" is back on Plan.`
  if (to === 'later_full') return `Today's full, so "${title}" went back to Later.`
  return null
}
