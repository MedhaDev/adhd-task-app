/*
 * A Home Screen app on iPhone or iPad doesn't reload when you open it again:
 * it carries on with whatever version it had. So when you come back to the
 * app, it asks the site which version is live and quietly reloads if it's
 * newer. Nothing on screen; it never reloads while you're typing or while a
 * timer runs, and everything you'd typed is already kept on the device.
 */

const SCRIPT = /assets\/index-[\w-]+\.js/

/** The app's script name in a page, like "assets/index-AbC123.js". */
export function scriptIn(html: string): string | null {
  return html.match(SCRIPT)?.[0] ?? null
}

/** The script this page is running. */
export function runningScript(doc: Document = document): string | null {
  for (const s of Array.from(doc.querySelectorAll('script[src]'))) {
    const name = scriptIn(s.getAttribute('src') ?? '')
    if (name) return name
  }
  return null
}

/** The script the live site serves now, or null if it couldn't be checked. */
export async function liveScript(base: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const res = await fetcher(`${base}?fresh=${Date.now()}`, { cache: 'no-store' })
  return res.ok ? scriptIn(await res.text()) : null
}

/** Not while typing (a reload would drop the cursor) or while a timer runs (its sound would stop). */
export function safeToReload(doc: Document = document): boolean {
  const el = doc.activeElement
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return false
  if (el instanceof HTMLElement && el.isContentEditable) return false
  try {
    return window.localStorage.getItem('today.timer') === null
  } catch {
    return true
  }
}

// Remembers which version a reload was for, so a slow update never reloads in a loop.
const TRIED = 'today.reloadedFor'

type Options = {
  enabled?: boolean
  base?: string
  fetcher?: typeof fetch
  reload?: () => void
  everyMs?: number
}

/** Starts checking. Returns a function that stops it. */
export function startFreshVersionCheck({
  enabled = import.meta.env.PROD,
  base = import.meta.env.BASE_URL,
  fetcher = fetch,
  reload = () => window.location.reload(),
  everyMs = 30 * 60 * 1000,
}: Options = {}): () => void {
  const running = runningScript()
  if (!enabled || !running) return () => undefined

  let lastCheck = 0
  async function check() {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 60 * 1000) return
    lastCheck = Date.now()
    try {
      const live = await liveScript(base, fetcher)
      if (!live || live === running || !safeToReload()) return
      if (window.sessionStorage.getItem(TRIED) === live) return
      window.sessionStorage.setItem(TRIED, live)
      reload()
    } catch {
      // Offline or blocked: try again next time.
    }
  }

  const onVisible = () => void check()
  document.addEventListener('visibilitychange', onVisible)
  const timer = window.setInterval(() => void check(), everyMs) // the iPad buddy page stays open for days
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    window.clearInterval(timer)
  }
}
