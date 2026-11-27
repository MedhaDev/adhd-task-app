/*
 * Finishing a task or writing in the journal tells the pet straight away, so
 * it can hop. A plain browser event keeps the data code from knowing about it.
 */
const ACTIVITY = 'today:activity'
export type Activity = 'task' | 'journal'

export function notifyActivity(kind: Activity): void {
  window.dispatchEvent(new CustomEvent<Activity>(ACTIVITY, { detail: kind }))
}

export function onActivity(listener: (kind: Activity) => void): () => void {
  const handle = (event: Event) => listener((event as CustomEvent<Activity>).detail)
  window.addEventListener(ACTIVITY, handle)
  return () => window.removeEventListener(ACTIVITY, handle)
}
