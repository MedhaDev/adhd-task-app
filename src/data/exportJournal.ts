import { supabase } from '../lib/supabase'

export type JournalPage = { day: string; body: string }

const PAGE = 1000

/** Every journal page ever written, oldest first, in pages so nothing is cut off. */
export async function fetchAllJournal(): Promise<JournalPage[]> {
  const all: JournalPage[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('journal_entries')
      .select('day, body')
      .order('day', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw error
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

function longDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(y, m - 1, d))
    .replace(',', '')
}

/** The whole journal as plain text: one dated section per day, easy to read or paste anywhere. */
export function journalToText(pages: JournalPage[]): string {
  const written = pages.filter((p) => p.body.trim() !== '')
  if (written.length === 0) return 'No journal pages yet.\n'
  return written.map((p) => `${longDate(p.day)}\n\n${p.body.trim()}\n`).join('\n———\n\n')
}

export function journalFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `today-journal-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.txt`
}
