import { START_OPTIONS, type Minutes } from './clock'

/** Start a timer: pick how long. 5 is first, for the days when starting is hardest. */
export function StartButtons({
  onStart,
  taskTitle,
  showLabel = true,
}: {
  onStart: (minutes: Minutes) => void
  taskTitle: string
  showLabel?: boolean
}) {
  return (
    <div className="start-buttons" role="group" aria-label={`Start a timer on "${taskTitle}"`}>
      {showLabel ? <span className="label start-label">Start a timer</span> : null}
      {START_OPTIONS.map((m) => (
        <button key={m} type="button" className="button start-choice" onClick={() => onStart(m)}>
          {m} min
        </button>
      ))}
    </div>
  )
}
