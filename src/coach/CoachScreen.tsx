import { useEffect, useRef, useState, type FormEvent } from 'react'
import { moveErrorMessage } from '../data/today'
import { CoachError, fetchMessages, logCoach, putOnTop, say, type Message, type Pick } from './coach'

/**
 * Talk it through: say what's in the way, and the coach argues with the excuse
 * (never with you) and offers a small next step you can put on Today.
 */
export function CoachScreen() {
  const [messages, setMessages] = useState<Message[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [empty, setEmpty] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchMessages()
      .then(setMessages)
      .catch(() => setLoadError(true))
      .finally(() => setLoaded(true))
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' })
  }, [messages.length])

  async function send(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) {
      setEmpty(true)
      return
    }
    setEmpty(false)
    setError(null)
    setSending(true)
    setDraft('')
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: 'me', body: text, suggestion: null }])
    try {
      const answer = await say(text)
      setMessages((m) => [...m, { id: `local-${Date.now()}-c`, role: 'coach', body: answer.reply, suggestion: answer.suggestion }])
    } catch (e) {
      setError(e instanceof CoachError ? e.message : "Coach couldn't answer. Your tasks are fine.")
      // Show what was really saved. If your message didn't make it, it goes back in the box.
      const saved = await fetchMessages().catch(() => null)
      const mine = saved?.filter((m) => m.role === 'me') ?? []
      const last = mine[mine.length - 1]
      if (saved) setMessages(saved)
      if (!saved || last?.body !== text) {
        if (!saved) setMessages((m) => m.filter((x) => !(x.role === 'me' && x.body === text && x.id.startsWith('local-'))))
        setDraft(text)
      }
    } finally {
      setSending(false)
    }
  }

  const lastCoach = [...messages].reverse().find((m) => m.role === 'coach')

  return (
    <section className="coach-page" aria-label="Coach">
      {loadError ? (
        <p className="coach-error" role="alert">
          Couldn't load the conversation. You can still write.
        </p>
      ) : null}
      <p className="coach-voice">What's in the way? Be honest, I've seen your Later list.</p>
      {loaded
        ? messages.map((m) => (
            <div key={m.id} className={m.role === 'me' ? 'coach-me' : 'coach-reply'}>
              <p className={m.role === 'me' ? '' : 'coach-voice'}>{m.body}</p>
              {m === lastCoach && m.suggestion ? <Suggestion pick={m.suggestion} /> : null}
            </div>
          ))
        : null}
      {sending ? (
        <p className="coach-voice coach-quiet" role="status">
          …
        </p>
      ) : null}
      {error ? (
        <p className="coach-error" role="alert">
          {error}
        </p>
      ) : null}
      <form className="coach-form" onSubmit={(e) => void send(e)}>
        <textarea
          className="coach-input"
          aria-label="Write to the coach"
          placeholder="I keep putting it off because…"
          rows={2}
          maxLength={4000}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setEmpty(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
        />
        <button type="submit" className="action-word" disabled={sending}>
          send
        </button>
      </form>
      {empty ? <p className="coach-error">Write something first.</p> : null}
      <p className="coach-privacy">While testing, Google can read what you write here.</p>
      <div ref={end} />
    </section>
  )
}

/** The coach's suggested next step: put it on Today, or make it smaller first. */
function Suggestion({ pick }: { pick: Pick }) {
  const [small, setSmall] = useState(false)
  const [added, setAdded] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const title = small ? pick.smaller : pick.title

  async function add() {
    setError(null)
    try {
      await putOnTop(small ? { taskId: null, title, area: pick.area } : pick)
      setAdded(title)
      void logCoach('coach_suggestion_added', { smaller: small ? 1 : 0 })
    } catch (e) {
      setError(moveErrorMessage(e))
    }
  }

  if (added) return <p className="coach-label">Added to Today: {added}</p>
  return (
    <>
      <p className="coach-pick">{title}</p>
      <p className="coach-words">
        <button type="button" className="action-word" onClick={() => void add()}>
          add to today
        </button>
        {!small && pick.smaller !== pick.title ? (
          <button type="button" className="action-word" onClick={() => setSmall(true)}>
            smaller
          </button>
        ) : null}
      </p>
      {error ? (
        <p className="coach-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  )
}
