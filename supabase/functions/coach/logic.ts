/**
 * The coach's pure logic: what it's told about you, and checking what the
 * model sends back. No network or database here, so it's easy to test.
 */

export type Area = 'work' | 'job_search' | 'personal' | 'fun'
export type Brain = 'rough' | 'foggy' | 'okay' | 'sharp'

export type Profile = { situation: string; aiming_for: string; hard_things: string; weekly_job_target: number }
export type OpenTask = { id: string; title: string; area: Area | null; status: 'today' | 'later' | 'goal'; this_week: boolean; created_at: string }
export type Finished = { area: Area | null; finished_at: string }
export type Chat = { role: 'me' | 'coach'; body: string }

export type Facts = {
  now: Date
  weekStart: Date
  profile: Profile | null
  tasks: OpenTask[]
  finishedThisWeek: Finished[]
  lastJobSearchDone: string | null
  /** How many times each task has been sent from Today back to Later. */
  sentBack: Record<string, number>
  notes: string[]
}

/** One suggestion: an existing task (by id) or a new small one. */
export type Pick = { taskId: string | null; title: string; area: Area | null; why: string; smaller: string }
export type CheckinPick = { main: Pick; other: Pick }
export type ChatReply = { reply: string; suggestion: Pick | null; note: string | null }

const AREAS: Area[] = ['work', 'job_search', 'personal', 'fun']
const DAY = 24 * 60 * 60 * 1000

/** What the coach knows, written out plainly for the model. */
export function brief(f: Facts): string {
  const lines: string[] = []
  const p = f.profile
  lines.push('About them (in their words):')
  lines.push(`- Situation: ${p?.situation || 'not written yet'}`)
  lines.push(`- Aiming for: ${p?.aiming_for || 'not written yet'}`)
  lines.push(`- What's hard: ${p?.hard_things || 'not written yet'}`)

  const target = p?.weekly_job_target ?? 3
  const jobDone = f.finishedThisWeek.filter((t) => t.area === 'job_search').length
  lines.push('', 'This week so far:')
  lines.push(`- Job-search tasks finished: ${jobDone} of a target of ${target}.`)
  for (const area of AREAS.filter((a) => a !== 'job_search')) {
    lines.push(`- ${label(area)} tasks finished: ${f.finishedThisWeek.filter((t) => t.area === area).length}.`)
  }
  lines.push(
    f.lastJobSearchDone
      ? `- Days since they last finished a job-search task: ${Math.floor((f.now.getTime() - new Date(f.lastJobSearchDone).getTime()) / DAY)}.`
      : '- They have not finished a job-search task in this app yet.',
  )

  const group = (status: OpenTask['status']) => f.tasks.filter((t) => t.status === status)
  lines.push('', 'On Today now:', ...list(group('today'), f), '', 'Later (waiting):', ...list(group('later'), f))
  lines.push('', 'Goals (plans, not tasks; pick a small step toward one, never the goal itself):')
  lines.push(...(group('goal').length ? group('goal').map((t) => `- ${t.title}`) : ['- none']))

  lines.push('', 'Your notes about them from before:', ...(f.notes.length ? f.notes.map((n) => `- ${n}`) : ['- none yet']))
  return lines.join('\n')
}

function list(tasks: OpenTask[], f: Facts): string[] {
  if (!tasks.length) return ['- nothing']
  return tasks.slice(0, 60).map((t) => {
    const bits = [label(t.area)]
    const age = Math.floor((f.now.getTime() - new Date(t.created_at).getTime()) / DAY)
    if (age >= 2) bits.push(`waiting ${age} days`)
    if (t.this_week) bits.push('marked for this week')
    const back = f.sentBack[t.id] ?? 0
    if (back >= 2) bits.push(`sent back to Later ${back} times`)
    return `- [${t.id}] ${t.title} (${bits.join(', ')})`
  })
}

function label(area: Area | null): string {
  return area === 'job_search' ? 'job search' : (area ?? 'no area')
}

/** The ask for a daily check-in. */
export function checkinAsk(brain: Brain, minutes: 15 | 60): string {
  const time = minutes === 15 ? 'about 15 minutes' : 'an hour or more'
  return `Check-in. Their brain right now: ${brain}. Time they have: ${time}.
Pick ONE thing for them to do now, and one alternative if they don't want it. For an existing task, give its id in brackets as task_id and keep its title; otherwise task_id is null and you write a new small task title (under 80 characters) with an area.
"why" is one or two sentences in your voice using their real numbers. "smaller" is a smaller first step of the main pick, as a task title.
On a rough day the main pick is a basic like water or food, and other is something equally small.`
}

/** Checks a check-in reply. Unknown task ids become new tasks; anything malformed throws. */
export function parseCheckin(raw: unknown, ids: Set<string>): CheckinPick {
  const o = asObject(raw)
  return { main: parsePick(o.main, ids), other: parsePick(o.other, ids) }
}

/** Checks a chat reply. */
export function parseChat(raw: unknown, ids: Set<string>): ChatReply {
  const o = asObject(raw)
  const reply = text(o.reply, 1200)
  if (!reply) throw new Error('empty reply')
  const suggestion = o.suggestion == null ? null : parsePick(o.suggestion, ids)
  const note = typeof o.note === 'string' && o.note.trim() ? text(o.note, 300) : null
  return { reply, suggestion, note }
}

function parsePick(raw: unknown, ids: Set<string>): Pick {
  const o = asObject(raw)
  const title = text(o.title, 200)
  if (!title) throw new Error('pick without a title')
  const id = typeof o.task_id === 'string' && ids.has(o.task_id) ? o.task_id : null
  const area = AREAS.includes(o.area as Area) ? (o.area as Area) : null
  return { taskId: id, title, area, why: text(o.why, 600), smaller: text(o.smaller, 200) || title }
}

function asObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not an object')
  return raw as Record<string, unknown>
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

const CRISIS =
  /\b(kill(ing)? myself|suicid\w*|end (it all|my life)|want(ed)? to die|don'?t want to (be alive|live|exist)|self[- ]?harm\w*|hurt(ing)? myself|cut(ting)? myself|better off dead|no reason to live)\b/i

/** A plain check that runs before the model, so a crisis never gets a coaching reply. */
export function looksLikeCrisis(message: string): boolean {
  return CRISIS.test(message)
}

export const CRISIS_REPLY =
  "I'm really glad you told me. This is bigger than task coaching, and you deserve a real person right now. Please contact a crisis line (findahelpline.com lists them by country), or local emergency services if you're in danger. Your tasks can wait."

/** The reply shapes, for the model's structured output. */
const PICK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    task_id: { type: 'STRING', nullable: true },
    title: { type: 'STRING' },
    area: { type: 'STRING', enum: AREAS, nullable: true },
    why: { type: 'STRING' },
    smaller: { type: 'STRING' },
  },
  required: ['task_id', 'title', 'area', 'why', 'smaller'],
}

export const CHECKIN_SCHEMA = {
  type: 'OBJECT',
  properties: { main: PICK_SCHEMA, other: PICK_SCHEMA },
  required: ['main', 'other'],
}

export const CHAT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING' },
    suggestion: { ...PICK_SCHEMA, nullable: true },
    note: { type: 'STRING', nullable: true },
  },
  required: ['reply', 'suggestion', 'note'],
}

export const CHAT_RULES = `Reply to their last message in your voice. If a concrete next step would help, put it in "suggestion" (task_id for an existing task, else null with a new small title); "smaller" is an even smaller version. Otherwise suggestion is null. Put a short lasting note in "note" only if you learned something that will help next time; otherwise null.`
