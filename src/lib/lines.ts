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

  // The pet. It says one line when you tap it.
  petSeed: [
    "It's Monday. I'm a seed. We're both starting from nothing.",
    'Water me with one finished task.',
    'New week. No pressure. Some pressure.',
  ],
  petBean: [
    "I'm a bean. I have a sprout. Respect the sprout.",
    'Growing. Unlike that email nobody has sent.',
    'Friday I turn into something. Make it interesting.',
  ],
  petToast: [
    'Toasted by work stuff. Crispy, but proud.',
    'Golden brown, thanks to your inbox.',
    "All that work. I'm basically a career now.",
  ],
  petMushroom: [
    'Grew in the dark, like all your best thoughts.',
    'You wrote a lot. I absorbed it. Spooky.',
    'A mushroom. Deep. Damp. Thoughtful.',
  ],
  petFrog: ['You had fun. Disgusting. Do it again.', 'Ribbit means go outside.', 'Fun week. Look at this grin.'],
  petRock: [
    "Quiet week. I'm a rock. Rocks don't mind.",
    'Still here. Still growing a flower. Slowly.',
    "One small thing tomorrow. That's plenty.",
  ],
  petAsleep: ["Zzz. Do one thing and I'll wake up.", 'Sleeping. One task, then we talk.', 'Zzz. Wake me with a tick.'],
  petCheer: ['Ooh. Again.', 'Did a thing. I felt that.', 'Nice. Do it again, I like hopping.'],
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
