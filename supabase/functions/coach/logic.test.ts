import { describe, expect, it, vi } from 'vitest'
import { brief, CHECKIN_SCHEMA, looksLikeCrisis, parseChat, parseCheckin, type Facts } from './logic'
import { askModel, ModelError, MODELS } from './model'
import { PLAYBOOK } from './playbook'

const now = new Date('2026-12-02T10:00:00Z')
const facts: Facts = {
  now,
  weekStart: new Date('2026-11-30T04:00:00Z'),
  profile: { situation: 'Part-time research job', aiming_for: 'Full-time data analyst role', hard_things: 'Starting', weekly_job_target: 3 },
  tasks: [
    { id: 't1', title: 'Apply to one role', area: 'job_search', status: 'later', this_week: true, created_at: '2026-11-20T10:00:00Z' },
    { id: 't2', title: 'Laundry', area: 'personal', status: 'today', this_week: false, created_at: '2026-12-02T08:00:00Z' },
    { id: 'g1', title: 'Get a full-time job', area: null, status: 'goal', this_week: false, created_at: '2026-11-01T10:00:00Z' },
  ],
  finishedThisWeek: [{ area: 'work', finished_at: '2026-12-01T10:00:00Z' }],
  lastJobSearchDone: '2026-11-11T10:00:00Z',
  sentBack: { t1: 6 },
  notes: ['Short timers work better than long ones.'],
}

describe('what the coach is told', () => {
  it('uses their real numbers, tasks, dread signals and notes', () => {
    const text = brief(facts)
    expect(text).toContain('Job-search tasks finished: 0 of a target of 3.')
    expect(text).toContain('Days since they last finished a job-search task: 21.')
    expect(text).toContain('[t1] Apply to one role (job search, waiting 12 days, marked for this week, sent back to Later 6 times)')
    expect(text).toContain('[t2] Laundry (personal)')
    expect(text).toContain('- Get a full-time job')
    expect(text).toContain('- Short timers work better than long ones.')
    expect(text).toContain('Part-time research job')
  })

  it('works before you have written anything about yourself', () => {
    const text = brief({ ...facts, profile: null, tasks: [], notes: [], lastJobSearchDone: null })
    expect(text).toContain('Situation: not written yet')
    expect(text).toContain('not finished a job-search task in this app yet')
    expect(text).toContain('a target of 3')
  })

  it('never sends journal text: the brief has no journal in it', () => {
    expect(brief(facts).toLowerCase()).not.toContain('journal')
  })

  it('has a playbook that keeps it to one thing, no guilt, and real limits', () => {
    expect(PLAYBOOK).toContain('pick one thing')
    expect(PLAYBOOK).toContain('Never guilt')
    expect(PLAYBOOK).toContain('not a therapist')
    expect(PLAYBOOK).toContain("can't delete anything")
  })
})

describe('checking what the model sends back', () => {
  const ids = new Set(['t1', 't2'])

  it('keeps known task ids and turns unknown ones into new tasks', () => {
    const pick = parseCheckin(
      {
        main: { task_id: 't1', title: 'Apply to one role', area: 'job_search', why: 'Zero this week.', smaller: 'Open the posting' },
        other: { task_id: 'made-up', title: 'Drink water', area: 'nonsense', why: 'Basics.', smaller: '' },
      },
      ids,
    )
    expect(pick.main).toEqual({ taskId: 't1', title: 'Apply to one role', area: 'job_search', why: 'Zero this week.', smaller: 'Open the posting' })
    expect(pick.other).toEqual({ taskId: null, title: 'Drink water', area: null, why: 'Basics.', smaller: 'Drink water' })
  })

  it('refuses a reply with no title instead of showing something broken', () => {
    expect(() => parseCheckin({ main: { title: '' }, other: { title: 'x' } }, ids)).toThrow()
    expect(() => parseCheckin('not json', ids)).toThrow()
    expect(() => parseChat({ reply: '  ' }, ids)).toThrow()
  })

  it('reads a chat reply with or without a suggestion and note', () => {
    expect(parseChat({ reply: 'Fine.', suggestion: null, note: null }, ids)).toEqual({ reply: 'Fine.', suggestion: null, note: null })
    const full = parseChat(
      { reply: 'Ten minutes.', suggestion: { task_id: null, title: 'Search for one role', area: 'job_search', why: '', smaller: 'Open the site' }, note: 'Mornings work.' },
      ids,
    )
    expect(full.suggestion?.title).toBe('Search for one role')
    expect(full.note).toBe('Mornings work.')
  })
})

describe('crisis check', () => {
  it('catches crisis words before the model sees them', () => {
    expect(looksLikeCrisis("honestly I don't want to be alive anymore")).toBe(true)
    expect(looksLikeCrisis('I keep thinking about suicide')).toBe(true)
    expect(looksLikeCrisis('I want to hurt myself')).toBe(true)
  })

  it('leaves ordinary frustration alone', () => {
    expect(looksLikeCrisis('this job search is killing me lol')).toBe(false)
    expect(looksLikeCrisis("I'm so tired of applying")).toBe(false)
  })

  it('errs on the safe side: "want to die" always gets the crisis reply, even said as a joke', () => {
    expect(looksLikeCrisis('I want to die of embarrassment about my resume')).toBe(true)
  })
})

describe('the model call', () => {
  it('sends the playbook, the ask and the reply shape to Gemini, and reads JSON back', async () => {
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }), { status: 200 }),
    ) as unknown as typeof fetch
    const out = await askModel({ system: 'sys', prompt: 'hi', schema: CHECKIN_SCHEMA, apiKey: 'test-key', fetcher })
    expect(out).toEqual({ ok: true })
    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit]
    expect(url).toContain(':generateContent')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key')
    const body = JSON.parse(init.body as string)
    expect(body.systemInstruction.parts[0].text).toBe('sys')
    expect(body.generationConfig.responseMimeType).toBe('application/json')
  })

  it('reports a busy model separately, so the app can say "try again in a bit"', async () => {
    const busy = vi.fn(async () => new Response('quota', { status: 429 })) as unknown as typeof fetch
    await expect(askModel({ system: '', prompt: '', schema: {}, apiKey: 'k', fetcher: busy, retryWaitMs: 0 })).rejects.toMatchObject({ busy: true })
    const broken = vi.fn(async () => new Response(JSON.stringify({ candidates: [] }), { status: 200 })) as unknown as typeof fetch
    await expect(askModel({ system: '', prompt: '', schema: {}, apiKey: 'k', fetcher: broken })).rejects.toBeInstanceOf(ModelError)
  })

  it('when the newest model is busy, tries again, then falls back to the lighter one', async () => {
    const ok = new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] }), { status: 200 })
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('high demand', { status: 503 }))
      .mockResolvedValueOnce(new Response('high demand', { status: 503 }))
      .mockResolvedValueOnce(ok) as unknown as typeof fetch
    expect(await askModel({ system: '', prompt: '', schema: {}, apiKey: 'k', fetcher, retryWaitMs: 0 })).toEqual({ ok: 1 })
    const urls = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0] as string)
    expect(urls[0]).toContain(MODELS[0])
    expect(urls[1]).toContain(MODELS[0])
    expect(urls[2]).toContain(MODELS[1])
  })

  it("doesn't retry a real error, like a bad key", async () => {
    const fetcher = vi.fn(async () => new Response('bad key', { status: 400 })) as unknown as typeof fetch
    await expect(askModel({ system: '', prompt: '', schema: {}, apiKey: 'k', fetcher, retryWaitMs: 0 })).rejects.toMatchObject({ busy: false })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
