/**
 * The app's voice: dry, a bit mean, never cruel. The jokes are about the task
 * or the situation, never about you, and they go quiet on bad moments
 * (sending things back, coming back after a gap, errors).
 */
export const LINES = {
  todayEmpty: [
    'Nothing planned. Bold strategy.',
    'An empty page. Very zen. Suspicious.',
    'No tasks. Just vibes and dread.',
    'Today is empty. Later is not.',
  ],
  allDone: [
    'All done. Who even are you.',
    'Look at you, functioning.',
    'Everything done. Go lie down.',
    "That's all of it. Don't let it go to your head.",
  ],
  welcomeBack: ['Oh hey. Pick one thing.', "You're back. One thing. That's it."],
  timerStart: [
    "You've scrolled longer for less.",
    'Phone face down. I can tell.',
    'Just start badly. Fix it later.',
    'Five minutes. You can do anything for five minutes.',
    'The task is not as scary as it looks.',
  ],
  stoppedStarter: ['You started. Annoyingly, that counts.', 'You started. That counts.'],
  stoppedFocus: ["That wasn't so bad. Don't tell anyone.", 'Good round. Stopping is allowed.'],
  finishedTask: ['Done. One less thing yelling at you.', 'Done. That one is off your plate.'],
  parked: ['Noted. Back to it.', 'Parked. Eyes up.', 'Got it. Focus.'],
  deleted: ['Gone. Never happened.', 'Deleted. Nobody saw.'],
  goalDone: ['A whole goal. Frame it.', 'Goal done. Insufferable now, probably.'],
  noGoals: ['No goals. Living on the edge.', 'No goals yet. Very spontaneous.'],
  journal: ['Go on. Complain.', 'What now.', 'Spill.', 'Dear diary, so anyway…'],
} as const

export type Moment = keyof typeof LINES

/** A random line for a moment, for things that happen once (a tap, a timer stopping). */
export function pick(moment: Moment, random: () => number = Math.random): string {
  const pool = LINES[moment]
  return pool[Math.floor(random() * pool.length) % pool.length]
}

/** The same line for the same seed (a date, a timer id), so it doesn't change while you look at it. */
export function pickFor(moment: Moment, seed: string): string {
  let hash = 0
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const pool = LINES[moment]
  return pool[hash % pool.length]
}
