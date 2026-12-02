/**
 * The coach's server function. The app calls it for a daily check-in and for
 * each message on the Coach page.
 *
 * It runs as the signed-in person (their own sign-in token, the public key),
 * so Row Level Security applies to every read and write: it can only ever see
 * their rows, and no secret database key is used. The AI key stays here on the
 * server and never reaches the browser.
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  brief,
  CHAT_RULES,
  CHAT_SCHEMA,
  CHECKIN_SCHEMA,
  checkinAsk,
  CRISIS_REPLY,
  looksLikeCrisis,
  parseChat,
  parseCheckin,
  type Brain,
  type Facts,
  type OpenTask,
} from './logic.ts'
import { askModel, ModelError } from './model.ts'
import { PLAYBOOK } from './playbook.ts'

const DAILY_CAP = 40
const ALLOWED = ['https://medhadev.github.io', 'http://localhost:5173', 'http://localhost:4173']

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? ''
  const cors = {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)

  const authorization = req.headers.get('Authorization')
  if (!authorization) return reply({ error: 'signed_out' }, 401)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!,
    { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } },
  )
  const { data: who, error: whoError } = await supabase.auth.getUser()
  if (whoError || !who.user) return reply({ error: 'signed_out' }, 401)

  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) return reply({ error: 'not_set_up' }, 503)

  const input = parseInput(await req.json().catch(() => null))
  if (!input) return reply({ error: 'bad_request' }, 400)

  try {
    // A daily cap keeps the free tier free.
    const { count } = await supabase
      .from('events')
      .select('id', { count: 'exact', head: true })
      .eq('name', 'coach_call')
      .gte('occurred_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    if ((count ?? 0) >= DAILY_CAP) return reply({ error: 'daily_limit' }, 429)

    const facts = await gather(supabase, new Date(input.weekStart))
    const ids = new Set(facts.tasks.map((t) => t.id))
    const ask = (prompt: string, schema: object) =>
      askModel({ system: `${PLAYBOOK}\n\n${brief(facts)}`, prompt, schema, apiKey, model: Deno.env.get('COACH_MODEL') ?? undefined })

    if (input.kind === 'checkin') {
      await logCall(supabase, 'checkin')
      const pick = parseCheckin(await ask(checkinAsk(input.brain, input.minutes), CHECKIN_SCHEMA), ids)
      const { error } = await supabase
        .from('coach_checkins')
        .upsert(
          { day: input.day, brain: input.brain, minutes: input.minutes, pick, choice: null },
          { onConflict: 'user_id,day' },
        )
      if (error) throw error
      return reply({ pick })
    }

    // Chat: their message is saved first, so it's never lost even if the model fails.
    await save(supabase, { role: 'me', body: input.message })
    if (looksLikeCrisis(input.message)) {
      await save(supabase, { role: 'coach', body: CRISIS_REPLY })
      return reply({ reply: CRISIS_REPLY, suggestion: null, crisis: true })
    }
    await logCall(supabase, 'chat')
    const history = await recentChat(supabase)
    const prompt = `Recent conversation (oldest first):\n${history}\n\n${CHAT_RULES}`
    const answer = parseChat(await ask(prompt, CHAT_SCHEMA), ids)
    await save(supabase, { role: 'coach', body: answer.reply, suggestion: answer.suggestion })
    if (answer.note) await supabase.from('coach_notes').insert({ body: answer.note })
    return reply({ reply: answer.reply, suggestion: answer.suggestion })
  } catch (error) {
    console.error(error)
    if (error instanceof ModelError && error.busy) return reply({ error: 'busy' }, 503)
    return reply({ error: 'coach_failed' }, 502)
  }
})

type Input =
  | { kind: 'checkin'; brain: Brain; minutes: 15 | 60; day: string; weekStart: string }
  | { kind: 'chat'; message: string; weekStart: string }

function parseInput(raw: unknown): Input | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.weekStart !== 'string' || Number.isNaN(Date.parse(o.weekStart))) return null
  if (o.kind === 'checkin') {
    const brains = ['rough', 'foggy', 'okay', 'sharp']
    if (!brains.includes(o.brain as string) || (o.minutes !== 15 && o.minutes !== 60)) return null
    if (typeof o.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.day)) return null
    return { kind: 'checkin', brain: o.brain as Brain, minutes: o.minutes, day: o.day, weekStart: o.weekStart }
  }
  if (o.kind === 'chat' && typeof o.message === 'string') {
    const message = o.message.trim().slice(0, 4000)
    return message ? { kind: 'chat', message, weekStart: o.weekStart } : null
  }
  return null
}

async function gather(supabase: SupabaseClient, weekStart: Date): Promise<Facts> {
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const [profile, open, finished, lastJob, moves, notes] = await Promise.all([
    supabase.from('coach_profile').select('situation, aiming_for, hard_things, weekly_job_target').maybeSingle(),
    supabase
      .from('tasks')
      .select('id, title, area, status, this_week, created_at')
      .in('status', ['today', 'later', 'goal'])
      .order('created_at', { ascending: true })
      .limit(200),
    supabase.from('tasks').select('area, finished_at').eq('status', 'done').gte('finished_at', weekStart.toISOString()),
    supabase
      .from('tasks')
      .select('finished_at')
      .eq('status', 'done')
      .eq('area', 'job_search')
      .order('finished_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from('events').select('task_id, details').eq('name', 'task_moved').gte('occurred_at', monthAgo).limit(1000),
    supabase.from('coach_notes').select('body').order('created_at', { ascending: false }).limit(30),
  ])
  for (const r of [profile, open, finished, lastJob, moves, notes]) if (r.error) throw r.error

  const sentBack: Record<string, number> = {}
  for (const e of moves.data ?? []) {
    const d = e.details as { from?: string; to?: string }
    if (e.task_id && d.from === 'today' && d.to === 'later') sentBack[e.task_id] = (sentBack[e.task_id] ?? 0) + 1
  }
  return {
    now: new Date(),
    weekStart,
    profile: profile.data,
    tasks: (open.data ?? []) as OpenTask[],
    finishedThisWeek: finished.data ?? [],
    lastJobSearchDone: lastJob.data?.finished_at ?? null,
    sentBack,
    notes: (notes.data ?? []).map((n) => n.body),
  }
}

async function recentChat(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase
    .from('coach_messages')
    .select('role, body')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return (data ?? [])
    .reverse()
    .map((m) => `${m.role === 'me' ? 'Them' : 'You'}: ${m.body}`)
    .join('\n')
}

async function save(supabase: SupabaseClient, row: { role: 'me' | 'coach'; body: string; suggestion?: unknown }) {
  const { error } = await supabase.from('coach_messages').insert(row)
  if (error) throw error
}

async function logCall(supabase: SupabaseClient, kind: string) {
  const { error } = await supabase.from('events').insert({ name: 'coach_call', details: { kind } })
  if (error) throw error
}
