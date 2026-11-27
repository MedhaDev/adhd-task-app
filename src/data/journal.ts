import { supabase } from '../lib/supabase'
import { dayStart } from './today'

export type JournalEntry = { day: string; body: string; updated_at?: string }

function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The journal day as YYYY-MM-DD. Like Today, a new day starts at 4am. */
export function journalDay(now: Date = new Date()): string {
  return dayKey(dayStart(now))
}

/** Monday of this journal week, as YYYY-MM-DD. The week starts fresh on Monday at 4am. */
export function journalWeekStart(now: Date = new Date()): string {
  const d = dayStart(now)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return dayKey(d)
}

/** A new entry starts when you come back to the page after this long away. */
export const ENTRY_GAP_MS = 60 * 60 * 1000

/** The quiet line that starts a new entry, like "— 3:40 pm". */
export function timeMark(at: Date): string {
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(at)
  return `— ${time.toLowerCase().replace(/\s/g, ' ')}`
}

export const isTimeMark = (line: string) => /^— \d{1,2}:\d{2} [ap]m$/.test(line.trim())

/**
 * If you come back after a while and carry on writing at the end of the page,
 * your new words start under a time mark, so separate entries stay separate.
 * Edits in the middle of the page never get a mark.
 */
export function withTimeMark(before: string, after: string, lastTouched: number | null, now: Date): string {
  if (lastTouched === null || now.getTime() - lastTouched < ENTRY_GAP_MS) return after
  if (!before.trim() || after.length <= before.length || !after.startsWith(before)) return after
  const added = after.slice(before.length).replace(/^\s+/, '')
  return `${before.trimEnd()}\n\n${timeMark(now)}\n${added}`
}

/**
 * This week's pages (Monday to today), newest first. Older weeks stay saved,
 * they just aren't shown. Throws if the request fails.
 */
export async function fetchJournal(since: string = journalWeekStart()): Promise<JournalEntry[]> {
  const { data, error } = await supabase
    .from('journal_entries')
    .select('day, body, updated_at')
    .gte('day', since)
    .order('day', { ascending: false })
  if (error) throw error
  return data
}

/** Saves a whole day's page (one page per day). Throws if it fails. */
export async function saveJournal(day: string, body: string): Promise<void> {
  const { data: auth } = await supabase.auth.getSession()
  const userId = auth.session?.user.id
  if (!userId) throw new Error('Not signed in')
  const { error } = await supabase
    .from('journal_entries')
    .upsert({ user_id: userId, day, body }, { onConflict: 'user_id,day' })
  if (error) throw error
}

/*
 * Until the database confirms a save, the words also wait on this device,
 * so closing the tab or losing signal never loses what you wrote.
 */
const draftKey = (day: string) => `today.journal.${day}`
const offlineKey = (day: string) => `today.journal.${day}.offline`

export const journalDrafts = {
  read(day: string): string | null {
    try {
      return window.localStorage.getItem(draftKey(day))
    } catch {
      return null
    }
  },
  write(day: string, body: string): void {
    try {
      window.localStorage.setItem(draftKey(day), body)
    } catch {
      // Storage blocked: the words are still on screen and retried from there.
    }
  },
  /** Words written before the saved page could be loaded get added to it, never replace it. */
  markOffline(day: string): void {
    try {
      window.localStorage.setItem(offlineKey(day), '1')
    } catch {
      // Fine: the words are still on screen.
    }
  },
  wasOffline(day: string): boolean {
    try {
      return window.localStorage.getItem(offlineKey(day)) === '1'
    } catch {
      return false
    }
  },
  clear(day: string): void {
    try {
      window.localStorage.removeItem(draftKey(day))
      window.localStorage.removeItem(offlineKey(day))
    } catch {
      // Nothing to clear.
    }
  },
}
