import type { Area } from '../data/areas'
import { dayStart } from '../data/today'
import { supabase } from '../lib/supabase'
import type { Creature } from './sprites'

/*
 * The weekly pet. A new seed every Monday at 4am (when the journal resets),
 * a bean Tuesday to Thursday, and from Friday 4am an adult picked by what you
 * did Monday to Thursday. It grows on schedule no matter what and never dies.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** Monday 4am of this week. */
export function weekStart(now: Date = new Date()): Date {
  const d = dayStart(now)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

/** Friday 4am of this week: the moment the adult is picked. */
export function growUpAt(now: Date = new Date()): Date {
  const d = weekStart(now)
  d.setDate(d.getDate() + 4)
  return d
}

export type Stage = 'seed' | 'bean' | 'adult'

export function stageOf(now: Date = new Date()): Stage {
  const daysIn = Math.round((dayStart(now).getTime() - weekStart(now).getTime()) / DAY_MS)
  return daysIn === 0 ? 'seed' : daysIn < 4 ? 'bean' : 'adult'
}

/** What you did Monday to Thursday. */
export type Week = { finished: (Area | null)[]; journalDays: number }

/**
 * A quiet week (fewer than 3 things finished and fewer than 2 journal days)
 * makes a rock, which is kind about it. Otherwise the biggest pile wins:
 * work and job search make toast, fun and personal make a frog, and each
 * journal day counts double toward the mushroom. Ties go mushroom, frog, toast.
 * A busy week of things without an area makes toast.
 */
export function adultFor(week: Week): Creature {
  if (week.finished.length < 3 && week.journalDays < 2) return 'rock'
  const count = (areas: Area[]) => week.finished.filter((a) => a !== null && areas.includes(a)).length
  const scores: [Creature, number][] = [
    ['mushroom', week.journalDays * 2],
    ['frog', count(['fun', 'personal'])],
    ['toast', count(['work', 'job_search'])],
  ]
  const [winner, score] = scores.reduce((best, next) => (next[1] > best[1] ? next : best))
  return score === 0 ? 'toast' : winner
}

export function creatureFor(now: Date, week: Week | null): Creature {
  const stage = stageOf(now)
  if (stage !== 'adult') return stage
  return week ? adultFor(week) : 'bean'
}

/** Everything the pet needs, read from what's already saved. */
export type PetData = {
  week: Week
  /** Things finished since 4am today, and whether today's journal page has words. */
  finishedToday: number
  journaledToday: boolean
}

/** Asleep until you do the first thing today: finish something or write. */
export const isAsleep = (data: PetData) => data.finishedToday === 0 && !data.journaledToday

function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Reads this week's finished tasks and journal days. Throws if either request fails. */
export async function fetchPetData(now: Date = new Date()): Promise<PetData> {
  const start = weekStart(now)
  const cutoff = growUpAt(now)
  const today = dayStart(now)

  const [tasks, journal] = await Promise.all([
    supabase.from('tasks').select('area, finished_at').eq('status', 'done').gte('finished_at', start.toISOString()),
    supabase.from('journal_entries').select('day, body').gte('day', dayKey(start)),
  ])
  if (tasks.error) throw tasks.error
  if (journal.error) throw journal.error

  const finished = tasks.data.filter((t) => t.finished_at !== null)
  const written = journal.data.filter((j) => j.body.trim() !== '')
  return {
    week: {
      finished: finished.filter((t) => new Date(t.finished_at as string) < cutoff).map((t) => t.area),
      journalDays: written.filter((j) => j.day < dayKey(cutoff)).length,
    },
    finishedToday: finished.filter((t) => new Date(t.finished_at as string) >= today).length,
    journaledToday: written.some((j) => j.day === dayKey(today)),
  }
}
