import { AREA_WORDS, AREAS, type Area } from '../data/areas'

/** Pick an area with plain words on one line; the current one is underlined. */
export function AreaWords({ value, onPick }: { value: Area | null; onPick: (area: Area | null) => void }) {
  return (
    <div className="area-words" role="group" aria-label="Choose an area">
      {AREAS.map((area) => (
        <button key={area} type="button" className="word-button" aria-pressed={value === area} onClick={() => onPick(area)}>
          {AREA_WORDS[area]}
        </button>
      ))}
      <button type="button" className="word-button" aria-pressed={value === null} onClick={() => onPick(null)}>
        none
      </button>
    </div>
  )
}
