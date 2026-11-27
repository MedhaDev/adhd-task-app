import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyActivity } from '../pet/activity'
import { fetchJournal, journalDay, journalDrafts, saveJournal, withTimeMark, type JournalEntry } from './journal'

export type JournalSave = 'saved' | 'saving' | 'failed'

const SAVE_AFTER_MS = 800

/** Today's page (saved as you type) and the pages before it. */
export function useJournal() {
  const day = useRef(journalDay()).current
  const [body, setBody] = useState('')
  const [earlier, setEarlier] = useState<JournalEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [save, setSave] = useState<JournalSave>('saved')
  const timer = useRef<number | null>(null)
  const latest = useRef('')
  const lastSaved = useRef('')
  // Until the saved page has loaded, saving could overwrite it, so words only wait on the device.
  const loaded = useRef(false)
  // When the page was last written to, here or on another device: a long gap starts a new entry.
  const lastTouched = useRef<number | null>(null)

  const flush = useCallback(async () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    const text = latest.current
    if (!loaded.current) {
      if (text !== '') setSave('failed')
      return
    }
    if (text === lastSaved.current) return
    setSave('saving')
    try {
      await saveJournal(day, text)
      const firstWords = lastSaved.current.trim() === '' && text.trim() !== ''
      lastSaved.current = text
      if (firstWords) notifyActivity('journal')
      if (latest.current === text) {
        journalDrafts.clear(day)
        setSave('saved')
      }
    } catch {
      setSave('failed')
    }
  }, [day])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    const draft = journalDrafts.read(day)
    try {
      const pages = await fetchJournal()
      const page = pages.find((p) => p.day === day)
      const saved = page?.body ?? ''
      lastTouched.current = page?.updated_at ? Date.parse(page.updated_at) : null
      const offline = draft !== null && journalDrafts.wasOffline(day)
      const merged = offline && saved.trim() !== '' && !draft.startsWith(saved) ? `${saved}\n\n${draft}` : draft
      loaded.current = true
      lastSaved.current = saved
      latest.current = merged ?? saved
      setBody(latest.current)
      setEarlier(pages.filter((p) => p.day !== day && p.body.trim() !== ''))
      if (merged !== null && merged !== saved) void flush()
      else journalDrafts.clear(day)
    } catch {
      // Show what's on this device; it saves once the connection is back.
      if (draft !== null) {
        latest.current = draft
        setBody(draft)
      }
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [day, flush])

  useEffect(() => {
    void load()
  }, [load])

  // Save straight away when leaving the page or hiding the app.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      void flush()
    }
  }, [flush])

  const write = useCallback(
    (typed: string) => {
      const now = new Date()
      const text = withTimeMark(latest.current, typed, lastTouched.current, now)
      lastTouched.current = now.getTime()
      latest.current = text
      setBody(text)
      journalDrafts.write(day, text)
      if (!loaded.current) journalDrafts.markOffline(day)
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), SAVE_AFTER_MS)
    },
    [day, flush],
  )

  const retry = useCallback(() => (loaded.current ? flush() : load()), [flush, load])

  return { day, body, earlier, loading, loadError, save, write, retry }
}
