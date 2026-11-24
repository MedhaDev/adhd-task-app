import { AREA_LABELS, AREAS, type Area } from '../data/areas'

type Props = {
  value: Area | null
  onPick: (area: Area | null) => void
  label: string
  /** Show a "No area" choice too (for changing an existing task). */
  allowNone?: boolean
}

/** Big, thumb-sized buttons to put a task in an area with one tap. */
export function AreaPicker({ value, onPick, label, allowNone = false }: Props) {
  return (
    <div className="area-picker" role="group" aria-label={label}>
      {AREAS.map((area) => (
        <button
          key={area}
          type="button"
          className="area-choice"
          aria-pressed={value === area}
          onClick={() => onPick(area)}
        >
          {AREA_LABELS[area]}
        </button>
      ))}
      {allowNone ? (
        <button type="button" className="area-choice area-choice-none" aria-pressed={value === null} onClick={() => onPick(null)}>
          No area
        </button>
      ) : null}
    </div>
  )
}
