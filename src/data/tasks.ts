import { supabase } from '../lib/supabase'
import type { TableRow } from '../lib/database.types'
import type { Area } from './areas'
import type { Step } from './today'

export type Task = Pick<TableRow<'tasks'>, 'id' | 'title' | 'area' | 'status' | 'created_at'> & { steps: Step[] }

// Each task comes with its steps, so a list inside a task shows in Later too.
const TASK_COLUMNS = 'id, title, area, status, created_at, steps(id, body, position, done_at)'

/**
 * Which list a task sits in: Later (the brain dump), this week's bigger tasks,
 * or a goal on the Plan page (its steps are the plan of action).
 */
export type TaskList = 'later' | 'week' | 'goal'

/** All tasks in one list, newest first. Throws if the request fails. */
export async function fetchTasks(list: TaskList): Promise<Task[]> {
  const query = supabase.from('tasks').select(TASK_COLUMNS)
  const filtered =
    list === 'goal' ? query.eq('status', 'goal') : query.eq('status', 'later').eq('this_week', list === 'week')
  const { data, error } = await filtered.order('created_at', { ascending: false })
  if (error) throw error
  return data.map((t) => ({ ...t, steps: [...(t.steps ?? [])].sort((a, b) => a.position - b.position) }))
}

/**
 * Saves a new task. The id is made on the device, so retrying after a failure
 * can never create a duplicate: if the row already exists, that counts as saved.
 */
export async function insertTask(task: {
  id: string
  title: string
  area: Area | null
  list?: TaskList
}): Promise<void> {
  const { list = 'later', ...row } = task
  const extra = list === 'goal' ? { status: 'goal' as const } : list === 'week' ? { this_week: true } : {}
  const { error } = await supabase.from('tasks').insert({ ...row, ...extra })
  if (error && error.code !== '23505') throw error
}

export async function updateTaskArea(id: string, area: Area | null): Promise<void> {
  const { error } = await supabase.from('tasks').update({ area }).eq('id', id)
  if (error) throw error
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) throw error
}

export async function updateTaskTitle(id: string, title: string): Promise<void> {
  const { error } = await supabase.from('tasks').update({ title }).eq('id', id)
  if (error) throw error
}

/** Put a Later task on this week's list (or take it off again). */
export async function updateTaskWeek(id: string, thisWeek: boolean): Promise<void> {
  const { error } = await supabase.from('tasks').update({ this_week: thisWeek }).eq('id', id)
  if (error) throw error
}
