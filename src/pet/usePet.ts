import { useCallback, useEffect, useRef, useState } from 'react'
import { onActivity } from './activity'
import { creatureFor, fetchPetData, isAsleep, stageOf, weekStart, type PetData } from './growth'
import type { Creature } from './sprites'

/*
 * Remembers this week's adult on the device, so a bad connection on a
 * Friday doesn't turn it back into a bean.
 */
const CACHE = 'today.pet'

function cached(now: Date): Creature | null {
  try {
    const raw = window.localStorage.getItem(CACHE)
    const saved = raw ? (JSON.parse(raw) as { week: string; creature: Creature }) : null
    return saved && saved.week === weekStart(now).toISOString() ? saved.creature : null
  } catch {
    return null
  }
}

function remember(now: Date, creature: Creature): void {
  try {
    window.localStorage.setItem(CACHE, JSON.stringify({ week: weekStart(now).toISOString(), creature }))
  } catch {
    // Fine: it's worked out again next time.
  }
}

export type Pet = {
  creature: Creature
  asleep: boolean
  /** Goes up by one each time the pet should hop because you did something. */
  cheers: number
}

/**
 * The pet's state, worked out from what's already saved. Checks again when
 * you come back to the app, every `everyMs`, and straight after you finish
 * something or write. Reading is all it does, so a failed check just keeps
 * the last known pet.
 */
export function usePet(everyMs: number): Pet {
  const [now, setNow] = useState(() => new Date())
  const [data, setData] = useState<PetData | null>(null)
  const [cheers, setCheers] = useState(0)
  const last = useRef<PetData | null>(null)

  const check = useCallback(async (cheerIfMore: boolean) => {
    const at = new Date()
    setNow(at)
    try {
      const next = await fetchPetData(at)
      const before = last.current
      if (
        cheerIfMore &&
        before &&
        (next.finishedToday > before.finishedToday || (next.journaledToday && !before.journaledToday))
      ) {
        setCheers((n) => n + 1)
      }
      last.current = next
      setData(next)
      if (stageOf(at) === 'adult') remember(at, creatureFor(at, next.week))
    } catch {
      // Keep the last known pet. It's only reading, so nothing is lost.
    }
  }, [])

  useEffect(() => {
    void check(false)
    const timer = window.setInterval(() => void check(true), everyMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    const stop = onActivity(() => {
      setCheers((n) => n + 1)
      void check(false)
    })
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      stop()
    }
  }, [check, everyMs])

  const creature = data ? creatureFor(now, data.week) : stageOf(now) === 'adult' ? (cached(now) ?? 'bean') : stageOf(now)
  return { creature: creature as Creature, asleep: data ? isAsleep(data) : false, cheers }
}
