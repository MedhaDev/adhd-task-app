import { supabase } from '../lib/supabase'
import { dayStart } from './today'

export type JournalEntry = { day: string; body: string }

/** The journal day as YYYY-MM-DD. Like Today, a new day starts at 4am. */
export function journalDay(now: Date = new Date()): string {
  const d = dayStart(now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Recent pages, newest first. Throws if the request fails. */
export async function fetchJournal(limit = 60): Promise<JournalEntry[]> {
  const { data, error } = await supabase
    .from('journal_entries')
    .select('day, body')
    .order('day', { ascending: false })
    .limit(limit)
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
