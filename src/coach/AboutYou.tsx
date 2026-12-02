import { useEffect, useRef, useState } from 'react'
import { deleteNote, EMPTY_PROFILE, fetchNotes, fetchProfile, saveProfile, type Note, type Profile } from './coach'

type Field = 'situation' | 'aiming_for' | 'hard_things'
const QUESTIONS: { field: Field; label: string; example: string }[] = [
  { field: 'situation', label: 'Your situation', example: 'Part-time job, looking for full-time' },
  { field: 'aiming_for', label: "What you're aiming for", example: 'A research data analyst role' },
  { field: 'hard_things', label: 'What gets in the way', example: "I never feel ready, so I don't start" },
]

/** What the coach knows about you: your words, a weekly target, and what it has noticed (which you can delete). */
export function AboutYou() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE)
  const [notes, setNotes] = useState<Note[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // What's saved, so a failed save can tell what's still unsaved.
  const saved = useRef<Profile>(EMPTY_PROFILE)

  useEffect(() => {
    Promise.all([fetchProfile(), fetchNotes()])
      .then(([p, n]) => {
        saved.current = p
        setProfile(p)
        setNotes(n)
        setLoaded(true)
      })
      .catch(() => setLoadError(true))
  }, [])

  async function save(next: Profile, failure: string) {
    setError(null)
    try {
      await saveProfile(next)
      saved.current = next
    } catch {
      setError(failure)
    }
  }

  function changeTarget(by: number) {
    const target = Math.min(20, Math.max(0, profile.weekly_job_target + by))
    if (target === profile.weekly_job_target) return
    const next = { ...profile, weekly_job_target: target }
    setProfile(next)
    void save(next, "Couldn't save the weekly number. Try again.").then(() => {
      if (saved.current.weekly_job_target !== target) setProfile((p) => ({ ...p, weekly_job_target: saved.current.weekly_job_target }))
    })
  }

  async function removeNote(note: Note) {
    setError(null)
    setNotes((n) => n.filter((x) => x.id !== note.id))
    try {
      await deleteNote(note.id)
    } catch {
      setNotes((n) => [note, ...n])
      setError(`Couldn't delete "${note.body}". Try again.`)
    }
  }

  if (loadError) {
    return (
      <p className="coach-error" role="alert">
        Couldn't load what the coach knows about you. Check your connection.
      </p>
    )
  }
  if (!loaded) return null

  return (
    <section className="about-you" aria-label="About you, for the coach">
      <p className="label">about you, for the coach</p>
      {error ? (
        <p className="coach-error" role="alert">
          {error}
        </p>
      ) : null}
      {QUESTIONS.map((q) => (
        <label key={q.field} className="about-question">
          <span>{q.label}</span>
          <textarea
            className="about-answer"
            rows={2}
            maxLength={2000}
            placeholder={q.example}
            value={profile[q.field]}
            onChange={(e) => setProfile((p) => ({ ...p, [q.field]: e.target.value }))}
            onBlur={() => {
              if (profile[q.field] !== saved.current[q.field]) {
                void save(profile, `Couldn't save "${q.label}". Your words are still here; try again.`)
              }
            }}
          />
        </label>
      ))}
      <div className="about-question">
        <span id="job-target">Job-search tasks a week</span>
        <p className="about-target" aria-labelledby="job-target">
          <button type="button" className="action-word" aria-label="One fewer" onClick={() => changeTarget(-1)}>
            −
          </button>
          <span aria-live="polite">{profile.weekly_job_target}</span>
          <button type="button" className="action-word" aria-label="One more" onClick={() => changeTarget(1)}>
            +
          </button>
        </p>
      </div>
      {notes.length > 0 ? (
        <>
          <p className="label about-notes-label">what the coach has noticed</p>
          <ul className="about-notes">
            {notes.map((note) => (
              <li key={note.id}>
                <span>{note.body}</span>
                <button type="button" className="action-word action-danger" onClick={() => void removeNote(note)}>
                  delete
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="coach-privacy">While testing, Google can read this.</p>
    </section>
  )
}
