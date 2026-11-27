import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { liveScript, runningScript, safeToReload, scriptIn, startFreshVersionCheck } from './freshVersion'

const page = (script: string) =>
  `<!doctype html><html><head><script type="module" crossorigin src="/adhd-task-app/assets/${script}"></script>` +
  `<link rel="stylesheet" href="/adhd-task-app/assets/index-Css1.css"></head><body><div id="root"></div></body></html>`

function serve(script: string | null, ok = true) {
  return vi.fn(async () => new Response(script ? page(script) : 'oops', { status: ok ? 200 : 500 })) as unknown as typeof fetch
}

let stop: () => void = () => undefined

beforeEach(() => {
  const s = document.createElement('script')
  s.setAttribute('src', '/adhd-task-app/assets/index-Old111.js')
  document.head.appendChild(s)
})

afterEach(() => {
  stop()
  document.head.querySelectorAll('script[src]').forEach((s) => s.remove())
  window.localStorage.clear()
  window.sessionStorage.clear()
})

async function cameBack() {
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise((r) => setTimeout(r, 0))
}

describe('fresh version', () => {
  it('reads the script name from a page and from the running app', async () => {
    expect(scriptIn(page('index-New222.js'))).toBe('assets/index-New222.js')
    expect(runningScript()).toBe('assets/index-Old111.js')
    expect(await liveScript('/adhd-task-app/', serve('index-New222.js'))).toBe('assets/index-New222.js')
    expect(await liveScript('/adhd-task-app/', serve(null, false))).toBeNull()
  })

  it('reloads when you come back and a newer version is live', async () => {
    const reload = vi.fn()
    const fetcher = serve('index-New222.js')
    stop = startFreshVersionCheck({ enabled: true, base: '/adhd-task-app/', fetcher, reload })
    await cameBack()
    expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/^\/adhd-task-app\/\?fresh=\d+$/), { cache: 'no-store' })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the live version is the one running', async () => {
    const reload = vi.fn()
    stop = startFreshVersionCheck({ enabled: true, base: '/', fetcher: serve('index-Old111.js'), reload })
    await cameBack()
    expect(reload).not.toHaveBeenCalled()
  })

  it('never reloads while you are typing or a timer runs', async () => {
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    expect(safeToReload()).toBe(false)
    input.remove()
    expect(safeToReload()).toBe(true)
    window.localStorage.setItem('today.timer', '{}')
    expect(safeToReload()).toBe(false)

    const reload = vi.fn()
    stop = startFreshVersionCheck({ enabled: true, base: '/', fetcher: serve('index-New222.js'), reload })
    await cameBack()
    expect(reload).not.toHaveBeenCalled()
  })

  it('tries a new version once, so a slow update never reloads in a loop', async () => {
    window.sessionStorage.setItem('today.reloadedFor', 'assets/index-New222.js')
    const reload = vi.fn()
    stop = startFreshVersionCheck({ enabled: true, base: '/', fetcher: serve('index-New222.js'), reload })
    await cameBack()
    expect(reload).not.toHaveBeenCalled()
  })

  it('stays quiet offline, and is off while developing', async () => {
    const reload = vi.fn()
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    stop = startFreshVersionCheck({ enabled: true, base: '/', fetcher: offline, reload })
    await cameBack()
    expect(reload).not.toHaveBeenCalled()
    stop()

    const fetcher = serve('index-New222.js')
    stop = startFreshVersionCheck({ enabled: false, fetcher, reload })
    await cameBack()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
