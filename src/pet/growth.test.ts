import { afterEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ tasks: { data: [] as unknown[], error: null as unknown }, journal: { data: [] as unknown[], error: null as unknown } }))
vi.mock('../lib/supabase', () => {
  const chain = (result: () => unknown) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'gte']) q[m] = () => q
    q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad)
    return q
  }
  return {
    supabase: { from: (table: string) => chain(() => (table === 'tasks' ? db.tasks : db.journal)) },
  }
})

const { adultFor, creatureFor, fetchPetData, growUpAt, isAsleep, stageOf, weekStart } = await import('./growth')

// Monday 23 November 2026 starts the week.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute)

afterEach(() => {
  db.tasks = { data: [], error: null }
  db.journal = { data: [], error: null }
})

describe('the week', () => {
  it('starts on Monday at 4am and grows up on Friday at 4am', () => {
    expect(weekStart(at(27, 10))).toEqual(at(23, 4))
    expect(growUpAt(at(27, 10))).toEqual(at(27, 4))
  })

  it('is a seed on Monday, a bean Tuesday to Thursday, and grown from Friday 4am', () => {
    expect(stageOf(at(23, 4))).toBe('seed')
    expect(stageOf(at(23, 23))).toBe('seed')
    expect(stageOf(at(24, 3, 59))).toBe('seed') // still Monday until 4am
    expect(stageOf(at(24, 10))).toBe('bean')
    expect(stageOf(at(27, 3, 59))).toBe('bean')
    expect(stageOf(at(27, 4))).toBe('adult')
    expect(stageOf(at(29, 23))).toBe('adult')
    expect(stageOf(at(30, 3))).toBe('adult') // Sunday night, until Monday 4am
    expect(stageOf(at(30, 4))).toBe('seed') // a fresh seed
  })
})

describe('who it grows into', () => {
  it('a quiet week makes a rock: fewer than 3 things done and fewer than 2 journal days', () => {
    expect(adultFor({ finished: ['work', 'fun'], journalDays: 1 })).toBe('rock')
    expect(adultFor({ finished: [], journalDays: 0 })).toBe('rock')
    expect(adultFor({ finished: ['work', 'work', 'work'], journalDays: 0 })).not.toBe('rock')
    expect(adultFor({ finished: [], journalDays: 2 })).not.toBe('rock')
  })

  it('work and job search make toast', () => {
    expect(adultFor({ finished: ['job_search', 'job_search', 'work', 'fun'], journalDays: 1 })).toBe('toast')
  })

  it('fun and personal make a frog', () => {
    expect(adultFor({ finished: ['fun', 'personal', 'personal', 'work'], journalDays: 0 })).toBe('frog')
  })

  it('journal days count double toward the mushroom', () => {
    expect(adultFor({ finished: ['work', 'work', 'work'], journalDays: 2 })).toBe('mushroom')
    expect(adultFor({ finished: ['work', 'work', 'work', 'work', 'work'], journalDays: 2 })).toBe('toast')
  })

  it('ties go mushroom, then frog, then toast', () => {
    expect(adultFor({ finished: ['fun', 'fun', 'work', 'work'], journalDays: 2 })).toBe('mushroom')
    expect(adultFor({ finished: ['fun', 'fun', 'work', 'work'], journalDays: 0 })).toBe('frog')
  })

  it('things done without an area still count, and make toast', () => {
    expect(adultFor({ finished: [null, null, null], journalDays: 0 })).toBe('toast')
  })

  it('shows the stage before Friday, and a bean if the week could not be read', () => {
    const busy = { finished: ['fun', 'fun', 'fun'] as const, journalDays: 0 }
    expect(creatureFor(at(23, 9), { ...busy, finished: [...busy.finished] })).toBe('seed')
    expect(creatureFor(at(25, 9), { ...busy, finished: [...busy.finished] })).toBe('bean')
    expect(creatureFor(at(28, 9), { ...busy, finished: [...busy.finished] })).toBe('frog')
    expect(creatureFor(at(28, 9), null)).toBe('bean')
  })
})

describe('reading the week', () => {
  it('counts Monday to Thursday for growing up, and today for waking up', async () => {
    db.tasks = {
      data: [
        { area: 'work', finished_at: at(23, 10).toISOString() },
        { area: 'fun', finished_at: at(26, 22).toISOString() },
        { area: 'job_search', finished_at: at(27, 5).toISOString() }, // Friday: too late to count
      ],
      error: null,
    }
    db.journal = {
      data: [
        { day: '2026-11-24', body: 'words' },
        { day: '2026-11-25', body: '   ' }, // blank pages don't count
        { day: '2026-11-27', body: 'today' },
      ],
      error: null,
    }
    const data = await fetchPetData(at(27, 9))
    expect(data.week).toEqual({ finished: ['work', 'fun'], journalDays: 1 })
    expect(data.finishedToday).toBe(1)
    expect(data.journaledToday).toBe(true)
    expect(isAsleep(data)).toBe(false)
  })

  it('is asleep until the first thing today', async () => {
    db.tasks = { data: [{ area: 'work', finished_at: at(26, 23).toISOString() }], error: null }
    expect(isAsleep(await fetchPetData(at(27, 9)))).toBe(true)
  })

  it('throws if the data could not be read', async () => {
    db.journal = { data: [], error: new Error('offline') }
    await expect(fetchPetData(at(27, 9))).rejects.toThrow('offline')
  })
})
