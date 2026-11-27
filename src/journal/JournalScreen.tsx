import { useLayoutEffect, useRef, useState } from 'react'
import { Alert } from '../components/Alert'
import { isTimeMark } from '../data/journal'
import { useJournal } from '../data/useJournal'
import { pickFor } from '../lib/lines'

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(y, m - 1, d))
    .replace(',', '')
    .toLowerCase()
}

/** Today's page, written straight onto ruled lines, and the pages before it. */
export function JournalScreen() {
  const journal = useJournal()
  const [reading, setReading] = useState<string | null>(null)
  const pageRef = useRef<HTMLTextAreaElement>(null)

  // The page grows with what you write instead of scrolling inside a box.
  useLayoutEffect(() => {
    const el = pageRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [journal.body, journal.loading])

  return (
    <section className="journal" aria-label="Journal">
      {journal.save === 'failed' || journal.loadError ? (
        <Alert
          action={
            <button type="button" className="link-button" onClick={() => void journal.retry()}>
              Try again
            </button>
          }
        >
          Couldn't save. It's kept on this device. Not your fault, for once.
        </Alert>
      ) : null}

      {journal.loading ? (
        <p className="muted" aria-live="polite">
          …
        </p>
      ) : (
        <textarea
          ref={pageRef}
          className="journal-page"
          aria-label="Today's journal page"
          placeholder={pickFor('journal', journal.day)}
          value={journal.body}
          onChange={(e) => journal.write(e.target.value)}
          maxLength={20000}
        />
      )}

      {journal.earlier.length > 0 ? (
        <div className="journal-earlier">
          <h2 className="label">this week</h2>
          <ul className="task-list">
            {journal.earlier.map((page) => {
              const open = reading === page.day
              const firstLine = page.body.trim().split('\n')[0]
              return (
                <li key={page.day} className="task-row">
                  <button
                    type="button"
                    className="task-name journal-day"
                    aria-expanded={open}
                    onClick={() => setReading(open ? null : page.day)}
                  >
                    <span className="journal-date">{dayLabel(page.day)}</span>
                    {open ? null : <span className="task-hint"> · {firstLine}</span>}
                  </button>
                  {open ? (
                    <div className="journal-read">
                      {page.body.split('\n').map((line, i) =>
                        isTimeMark(line) ? (
                          <p key={i} className="journal-mark">
                            {line}
                          </p>
                        ) : (
                          <p key={i}>{line || '\u00A0'}</p>
                        ),
                      )}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
