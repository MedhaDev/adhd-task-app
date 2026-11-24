import { useState } from 'react'
import type { Area } from '../data/areas'
import type { LaterItem } from '../data/useLaterTasks'
import { AreaPicker } from './AreaPicker'

type Props = {
  items: LaterItem[]
  onSort: (id: string, area: Area) => void
  onClose: () => void
}

/**
 * Dump now, sort later: one unsorted task at a time, four big buttons.
 * No counts, just the next one.
 */
export function SortTasks({ items, onSort, onClose }: Props) {
  const [skipped, setSkipped] = useState<string[]>([])
  const next = items.find((i) => i.area === null && !skipped.includes(i.id))

  if (!next) {
    return (
      <section className="sort" aria-label="Sort the new ones">
        <p className="sort-done">All sorted.</p>
        <button type="button" className="button" onClick={onClose}>
          Back to the list
        </button>
      </section>
    )
  }

  return (
    <section className="sort" aria-label="Sort the new ones">
      <span className="label">Which area?</span>
      <p className="sort-title">{next.title}</p>
      <AreaPicker value={null} onPick={(area) => area && onSort(next.id, area)} label={`Area for "${next.title}"`} />
      <div className="actions">
        <button type="button" className="link-button" onClick={() => setSkipped((s) => [...s, next.id])}>
          Skip
        </button>
        <button type="button" className="link-button" onClick={onClose}>
          Done sorting
        </button>
      </div>
    </section>
  )
}
