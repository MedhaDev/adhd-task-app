import { describe, expect, it } from 'vitest'
import { LINES, pick, pickFor, type Moment } from './lines'

describe('lines', () => {
  it('always picks a line from the right pool', () => {
    for (const moment of Object.keys(LINES) as Moment[]) {
      for (const r of [0, 0.5, 0.999]) expect(LINES[moment]).toContain(pick(moment, () => r))
      expect(LINES[moment]).toContain(pickFor(moment, '2026-11-26'))
    }
  })

  it('gives the same line for the same seed, so it does not flicker', () => {
    expect(pickFor('todayEmpty', 'abc')).toBe(pickFor('todayEmpty', 'abc'))
  })

  it('keeps every line short enough to read at a glance', () => {
    for (const pool of Object.values(LINES)) for (const line of pool) expect(line.length).toBeLessThanOrEqual(60)
  })

  it('stays kind where it matters: coming back is never mocked', () => {
    for (const line of LINES.welcomeBack) expect(line).not.toMatch(/finally|where were you|days|again\?/i)
  })
})
