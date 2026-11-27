import { useState } from 'react'
import { pick } from '../lib/lines'

const KEY = 'today.lastSeen'
const AWAY_MS = 3 * 24 * 60 * 60 * 1000

/**
 * After three or more days away, one kind line instead of the usual snark.
 * No mention of the gap: coming back is the hard part.
 */
export function useWelcomeBack(now: number = Date.now()): string | null {
  const [line] = useState(() => {
    let last: number | null = null
    try {
      const raw = window.localStorage.getItem(KEY)
      last = raw ? Number(raw) : null
      window.localStorage.setItem(KEY, String(now))
    } catch {
      return null
    }
    return last !== null && now - last >= AWAY_MS ? pick('welcomeBack') : null
  })
  return line
}
