import { useEffect, useState } from 'react'
import { journalDay } from '../data/journal'
import { moveErrorMessage } from '../data/today'
import { routeHref } from '../lib/useRoute'
import {
  checkIn,
  CoachError,
  fetchCheckin,
  logCoach,
  putOnTop,
  saveChoice,
  type Brain,
  type CheckinPick,
  type Choice,
  type Minutes,
} from './coach'

const BRAINS: Brain[] = ['rough', 'foggy', 'okay', 'sharp']
const SKIP = 'today.coachSkip'

type Stage =
  | { name: 'loading' }
  | { name: 'ask' }
  | { name: 'thinking' }
  | { name: 'pick'; pick: CheckinPick }
  | { name: 'settled' }

/**
 * The coach on Today: two quick questions once a day, then one thing to do.
 * "too much" shrinks it, "something else" swaps it once, "start" puts it at
 * the top of Today. After that it steps back to a single word.
 */
export function CheckIn({ onTodayChanged }: { onTodayChanged: () => void }) {
  const [stage, setStage] = useState<Stage>({ name: 'loading' })
  const [brain, setBrain] = useState<Brain | null>(null)
  const [view, setView] = useState<'main' | 'smaller' | 'other'>('main')
  const [why, setWhy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    const skipped = readSkip() === journalDay()
    fetchCheckin()
      .then((c) => {
        if (!live) return
        if (c?.pick && !c.choice) setStage({ name: 'pick', pick: c.pick })
        else setStage(c?.choice || skipped ? { name: 'settled' } : { name: 'ask' })
      })
      // Couldn't look: ask again rather than hide the coach. Today's check-in is kept once per day.
      .catch(() => live && setStage(skipped ? { name: 'settled' } : { name: 'ask' }))
    return () => {
      live = false
    }
  }, [])

  async function answer(b: Brain, minutes: Minutes) {
    setError(null)
    setStage({ name: 'thinking' })
    try {
      const pick = await checkIn(b, minutes)
      setView('main')
      setWhy(false)
      setStage({ name: 'pick', pick })
      void logCoach('coach_checkin', { brain: b, minutes })
    } catch (e) {
      setError(e instanceof CoachError ? e.message : "Coach couldn't answer. Your tasks are fine.")
      setStage({ name: 'ask' })
    }
  }

  function notNow() {
    writeSkip(journalDay())
    setStage({ name: 'settled' })
    void logCoach('coach_skipped')
  }

  if (stage.name === 'loading') return null

  if (stage.name === 'settled') {
    return (
      <p className="coach-talk">
        <a className="action-word" href={routeHref('coach')}>
          talk to the coach
        </a>
      </p>
    )
  }

  if (stage.name === 'thinking') {
    return (
      <section className="coach" aria-label="Coach">
        <p className="coach-voice" role="status">
          Thinking about it…
        </p>
      </section>
    )
  }

  if (stage.name === 'ask') {
    return (
      <section className="coach" aria-label="Coach">
        {error ? (
          <p className="coach-error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="coach-voice">How's your brain right now?</p>
        <p className="coach-words">
          {BRAINS.map((b) => (
            <button
              key={b}
              type="button"
              className={`action-word${brain === b ? ' action-on' : ''}`}
              aria-pressed={brain === b}
              onClick={() => (b === 'rough' ? void answer(b, 15) : setBrain(b))}
            >
              {b}
            </button>
          ))}
        </p>
        {brain && brain !== 'rough' ? (
          <>
            <p className="coach-voice">How long have you got?</p>
            <p className="coach-words">
              <button type="button" className="action-word" onClick={() => void answer(brain, 15)}>
                15 min
              </button>
              <button type="button" className="action-word" onClick={() => void answer(brain, 60)}>
                an hour or more
              </button>
            </p>
          </>
        ) : null}
        <p className="coach-words">
          <button type="button" className="action-word coach-quiet" onClick={notNow}>
            not now
          </button>
        </p>
      </section>
    )
  }

  const { pick } = stage
  const current = view === 'other' ? pick.other : pick.main
  const title = view === 'smaller' ? pick.main.smaller : current.title

  async function start() {
    setError(null)
    setBusy(true)
    const choice: Choice = view === 'main' ? 'start' : view
    try {
      await putOnTop(view === 'smaller' ? { taskId: null, title, area: pick.main.area } : current)
      await saveChoice(choice).catch(() => undefined) // the task is already on Today; this is only for the record
      void logCoach('coach_pick', { choice })
      setStage({ name: 'settled' })
      onTodayChanged()
    } catch (e) {
      setError(moveErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="coach" aria-label="Coach">
      {error ? (
        <p className="coach-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="coach-label">your one thing</p>
      <p className="coach-pick">{title}</p>
      {why && view !== 'smaller' ? <p className="coach-voice">{current.why}</p> : null}
      {view === 'smaller' ? <p className="coach-voice">Smaller is fine. Starting is the hard part.</p> : null}
      {view === 'other' ? <p className="coach-voice">Fine. The first one is still first in line tomorrow.</p> : null}
      <p className="coach-words">
        <button type="button" className="action-word" disabled={busy} onClick={() => void start()}>
          start
        </button>
        {!why && view !== 'smaller' ? (
          <button type="button" className="action-word" onClick={() => setWhy(true)}>
            why
          </button>
        ) : null}
        {view === 'main' ? (
          <button type="button" className="action-word" onClick={() => setView('smaller')}>
            too much
          </button>
        ) : null}
        {view === 'main' ? (
          <button
            type="button"
            className="action-word"
            onClick={() => {
              setWhy(false)
              setView('other')
            }}
          >
            something else
          </button>
        ) : null}
        <a className="action-word" href={routeHref('coach')}>
          talk
        </a>
      </p>
    </section>
  )
}

function readSkip(): string | null {
  try {
    return window.localStorage.getItem(SKIP)
  } catch {
    return null
  }
}

function writeSkip(day: string) {
  try {
    window.localStorage.setItem(SKIP, day)
  } catch {
    // Private mode: it just asks again next time.
  }
}
