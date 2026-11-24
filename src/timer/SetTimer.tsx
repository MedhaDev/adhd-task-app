import { useState, type FormEvent } from 'react'
import { textSymbol } from '../lib/textSymbol'
import { parseMinutes, START_OPTIONS, type Minutes } from './clock'

const KEY = 'today.lastMinutes'

function readLast(): Minutes {
  try {
    return parseMinutes(window.localStorage.getItem(KEY) ?? '') ?? 5
  } catch {
    return 5
  }
}

function storeLast(minutes: Minutes): void {
  try {
    window.localStorage.setItem(KEY, String(minutes))
  } catch {
    // Fine: it just won't remember the length.
  }
}

/** One small box: how long? Pick a length (or type one), then start. Remembers the last choice. */
export function SetTimer({ onStart, taskTitle }: { onStart: (minutes: Minutes) => void; taskTitle: string }) {
  const last = readLast()
  const [chosen, setChosen] = useState<Minutes>(last)
  const [other, setOther] = useState(START_OPTIONS.includes(last) ? '' : String(last))
  const [error, setError] = useState(false)
  const usingOther = other.trim() !== ''

  function start(event: FormEvent) {
    event.preventDefault()
    const minutes = usingOther ? parseMinutes(other) : chosen
    if (minutes === null) {
      setError(true)
      return
    }
    storeLast(minutes)
    onStart(minutes)
  }

  return (
    <form className="set-timer" onSubmit={start} aria-label={`Set a timer for "${taskTitle}"`}>
      <span className="label">How long?</span>
      <div className="set-timer-options" role="group" aria-label="Minutes">
        {START_OPTIONS.map((m) => (
          <button
            key={m}
            type="button"
            className="word-button"
            aria-pressed={!usingOther && chosen === m}
            onClick={() => {
              setChosen(m)
              setOther('')
              setError(false)
            }}
          >
            {m}
          </button>
        ))}
        <input
          className="other-minutes"
          type="text"
          inputMode="numeric"
          placeholder="other"
          aria-label="Other length in minutes"
          maxLength={3}
          value={other}
          onChange={(e) => {
            setOther(e.target.value.replace(/\D/g, ''))
            setError(false)
          }}
        />
      </div>
      {error ? <p className="field-error">1 to 180 minutes</p> : null}
      <button type="submit" className="word-button start-word">
        {textSymbol('▶')} start
      </button>
    </form>
  )
}
