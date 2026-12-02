import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { journalDay } from '../data/journal'
import { weekStart } from '../pet/growth'
import { insertTask } from '../data/tasks'
import type { Area } from '../data/areas'
import { moveToToday, startHere } from '../data/today'

export type Brain = 'rough' | 'foggy' | 'okay' | 'sharp'
export type Minutes = 15 | 60
/** One suggestion: an existing task (by id) or a new small one. */
export type Pick = { taskId: string | null; title: string; area: Area | null; why: string; smaller: string }
export type CheckinPick = { main: Pick; other: Pick }
export type Choice = 'start' | 'smaller' | 'other'
export type Checkin = { brain: Brain; minutes: Minutes; pick: CheckinPick | null; choice: Choice | null }
export type Message = { id: string; role: 'me' | 'coach'; body: string; suggestion: Pick | null }

/** A plain sentence for anything that goes wrong talking to the coach. Tasks are never touched by a failure. */
export class CoachError extends Error {}

async function callCoach<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('coach', {
    body: { ...body, weekStart: weekStart().toISOString() },
  })
  if (!error) return data as T
  let code = ''
  if (error instanceof FunctionsHttpError) {
    code = ((await (error.context as Response).json().catch(() => ({}))) as { error?: string }).error ?? ''
  }
  throw new CoachError(coachErrorMessage(code))
}

export function coachErrorMessage(code: string): string {
  if (code === 'daily_limit') return "That's the coach's limit for today. Your tasks are fine."
  if (code === 'busy') return 'The coach is busy. Try again in a minute. Your tasks are fine.'
  if (code === 'not_set_up') return "The coach isn't switched on yet."
  if (code === 'signed_out') return 'Sign in again to talk to the coach.'
  return "Coach couldn't answer. Your tasks are fine."
}

/** Today's check-in, if you've done it. */
export async function fetchCheckin(day = journalDay()): Promise<Checkin | null> {
  const { data, error } = await supabase
    .from('coach_checkins')
    .select('brain, minutes, pick, choice')
    .eq('day', day)
    .maybeSingle()
  if (error) throw error
  return data as Checkin | null
}

/** Answers the two questions; the coach picks one thing (and keeps it for the day). */
export async function checkIn(brain: Brain, minutes: Minutes): Promise<CheckinPick> {
  const { pick } = await callCoach<{ pick: CheckinPick }>({ kind: 'checkin', brain, minutes, day: journalDay() })
  return pick
}

export async function saveChoice(choice: Choice, day = journalDay()): Promise<void> {
  const { error } = await supabase.from('coach_checkins').update({ choice }).eq('day', day)
  if (error) throw error
}

/**
 * Puts a pick at the top of Today: an existing task moves there; a new one is
 * added first. Throws with the usual Today errors (like "Three. The limit is three.").
 */
export async function putOnTop(pick: { taskId: string | null; title: string; area: Area | null }): Promise<void> {
  let id = pick.taskId
  let status: string | null = null
  if (id) {
    const { data, error } = await supabase.from('tasks').select('status').eq('id', id).maybeSingle()
    if (error) throw error
    status = data?.status ?? null
    if (status !== 'today' && status !== 'later') id = null // gone, done, or a goal: add it as a new task
  }
  if (!id) {
    id = crypto.randomUUID()
    await insertTask({ id, title: pick.title.slice(0, 200), area: pick.area })
    status = 'later'
  }
  if (status === 'later') await moveToToday(id, '')
  await startHere(id)
}

export async function fetchMessages(): Promise<Message[]> {
  const { data, error } = await supabase
    .from('coach_messages')
    .select('id, role, body, suggestion')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data as Message[]).reverse()
}

/** Sends a message. Yours is saved even if the coach can't answer. */
export async function say(message: string): Promise<{ reply: string; suggestion: Pick | null }> {
  return callCoach({ kind: 'chat', message })
}

/** Coach moments for the experiment data (never message text). */
export async function logCoach(name: string, details: Record<string, string | number> = {}): Promise<void> {
  await supabase.from('events').insert({ name, details })
}

export type Profile = { situation: string; aiming_for: string; hard_things: string; weekly_job_target: number }
export const EMPTY_PROFILE: Profile = { situation: '', aiming_for: '', hard_things: '', weekly_job_target: 3 }

export async function fetchProfile(): Promise<Profile> {
  const { data, error } = await supabase
    .from('coach_profile')
    .select('situation, aiming_for, hard_things, weekly_job_target')
    .maybeSingle()
  if (error) throw error
  return data ?? EMPTY_PROFILE
}

/** Saves the whole profile (one row per person). */
export async function saveProfile(profile: Profile): Promise<void> {
  const { error } = await supabase.from('coach_profile').upsert(profile, { onConflict: 'user_id' })
  if (error) throw error
}

export type Note = { id: string; body: string }

export async function fetchNotes(): Promise<Note[]> {
  const { data, error } = await supabase.from('coach_notes').select('id, body').order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function deleteNote(id: string): Promise<void> {
  const { error } = await supabase.from('coach_notes').delete().eq('id', id)
  if (error) throw error
}
