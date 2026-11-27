import { useState, type FormEvent } from 'react'
import { Alert } from '../components/Alert'
import { useLaterTasks } from '../data/useLaterTasks'
import { TaskRows } from '../later/TaskRows'
import { pickFor } from '../lib/lines'

function monthName(now: Date): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(now).toLowerCase()
}

/** A quiet "+ something" line that adds to a list. */
function AddLine({ placeholder, label, onAdd }: { placeholder: string; label: string; onAdd: (text: string) => void }) {
  const [draft, setDraft] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    onAdd(draft)
    setDraft('')
  }
  return (
    <form onSubmit={submit}>
      <input
        className="quiet-field"
        type="text"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={500}
        placeholder={placeholder}
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
    </form>
  )
}

/**
 * The bigger picture: this month's goals (each one's steps are its plan) and
 * this week's bigger tasks. Unfinished goals simply carry into next month.
 */
export function PlanScreen() {
  const goals = useLaterTasks('goal')
  const week = useLaterTasks('week')
  const loadFailed = goals.loadError || week.loadError

  return (
    <section className="plan" aria-label="Plan">
      {loadFailed ? (
        <Alert
          action={
            <button
              type="button"
              className="link-button"
              onClick={() => {
                if (goals.loadError) void goals.reload()
                if (week.loadError) void week.reload()
              }}
            >
              Try again
            </button>
          }
        >
          Couldn't load your plan. New things wait on this device until they save.
        </Alert>
      ) : null}

      <div className="plan-section">
        <h2 className="label">{monthName(new Date())}</h2>
        {!goals.loading && !goals.loadError && goals.items.length === 0 ? (
          <p className="voice-line">{pickFor('noGoals', monthName(new Date()))}</p>
        ) : null}
        <TaskRows tasks={goals} items={goals.items} list="goal" />
        <AddLine placeholder="+ goal" label="New goal" onAdd={(t) => goals.add(t, null)} />
      </div>

      <div className="plan-section">
        <h2 className="label">this week</h2>
        <TaskRows tasks={week} items={week.items} list="week" />
        <AddLine placeholder="+ this week" label="New task for this week" onAdd={(t) => week.add(t, null)} />
      </div>
    </section>
  )
}
