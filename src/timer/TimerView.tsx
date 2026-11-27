import { pickFor } from '../lib/lines'
import { useEffect } from 'react'
import { Alert } from '../components/Alert'
import { textSymbol } from '../lib/textSymbol'
import type { useParkingLot } from '../data/useParkingLot'
import { formatClock } from './clock'
import { NoiseControls } from './NoiseControls'
import { ParkBox, ParkedReview } from './ParkingLot'
import { useNoise } from './useNoise'
import type { useTimer } from './useTimer'

type Timer = ReturnType<typeof useTimer>
type Lot = ReturnType<typeof useParkingLot>

const KIND_LABEL = { starter: 'starter', focus: 'focus', break: 'break' } as const
const KEEP_GOING = [15, 25, 45] as const

/** The countdown, or one quiet question when time is up. */
export function TimerView({ timer, lot, onFinishTask }: { timer: Timer; lot: Lot; onFinishTask: () => void }) {
  const active = timer.active
  const kind = active?.session.kind ?? 'starter'
  // Noise plays during starters and focus rounds; breaks and "time's up" are quiet.
  const noise = useNoise(timer.phase === 'running' && kind !== 'break')

  // Show the countdown in the browser tab, so it's visible from any other tab.
  useEffect(() => {
    if (!active) return
    const title = active.taskTitle
    document.title = timer.phase === 'ended' ? `Time's up · ${title}` : `${formatClock(timer.remaining)} · ${title}`
  }, [active, timer.phase, timer.remaining])
  useEffect(() => () => void (document.title = 'Today'), [])

  if (!active) return null

  return (
    <section className="timer" aria-label="Timer">
      {timer.saveWarning ? <Alert>Not saved yet. The timer keeps running.</Alert> : null}

      <div className="timer-top">
        <span className="label">
          {KIND_LABEL[kind]} · {active.session.plannedMinutes} min
        </span>
        {timer.phase === 'running' && kind !== 'break' ? <NoiseControls noise={noise} /> : null}
      </div>

      <div className="timer-middle">
        <p className="timer-task">{kind === 'break' ? 'break · stand up, drink water' : active.taskTitle}</p>
        {timer.phase === 'running' && kind !== 'break' ? (
          <p className="voice-line timer-line">{pickFor('timerStart', active.session.id)}</p>
        ) : null}
        {timer.phase === 'running' ? (
          <p className="timer-clock" role="timer" aria-live="off" aria-label={`${formatClock(timer.remaining)} left`}>
            {formatClock(timer.remaining)}
          </p>
        ) : null}
      </div>

      {timer.phase === 'running' ? (
        <>
          <ParkBox lot={lot} sessionId={active.session.id} />
          <div className="timer-actions">
            <button type="button" className="word-button" onClick={timer.stop}>
              stop
            </button>
            {kind !== 'break' ? (
              <button type="button" className="word-button" aria-label="Done with this task" onClick={onFinishTask}>
                {textSymbol('✓')} done
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <div className="timer-ended" role="status">
          <ParkedReview lot={lot} />
          {kind === 'focus' ? (
            <>
              <p className="timer-message">break?</p>
              <div className="timer-actions">
                <button type="button" className="word-button" onClick={timer.takeBreak}>
                  5 min
                </button>
                <button type="button" className="word-button" onClick={timer.stop}>
                  stop
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="timer-message">keep going?</p>
              <div className="timer-actions">
                {KEEP_GOING.map((m) => (
                  <button key={m} type="button" className="word-button" aria-label={`Keep going ${m} min`} onClick={() => timer.keepGoing(m)}>
                    {m}
                  </button>
                ))}
                <button type="button" className="word-button" onClick={timer.stop}>
                  stop
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
