import { useState } from 'react'
import { SignIn } from './auth/SignIn'
import { useSession } from './auth/useSession'
import { Alert } from './components/Alert'
import { finishTask } from './data/today'
import { LaterScreen } from './later/LaterScreen'
import { routeHref, useRoute, type Route } from './lib/useRoute'
import { SettingsScreen } from './settings/SettingsScreen'
import { TimerProvider } from './timer/TimerProvider'
import { useTimerContext } from './timer/timerState'
import { TimerView } from './timer/TimerView'
import { TodayScreen } from './today/TodayScreen'

function todayLabel(now: Date): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .format(now)
    .replace(',', '')
}

const TITLES: Record<Route, string> = { today: 'Today', later: 'Later', settings: 'Settings' }

/** The signed-in app. A running timer takes over the screen, whichever list it started from. */
function SignedInApp({ route, email }: { route: Route; email: string }) {
  const { timer, lot } = useTimerContext()
  const [finishError, setFinishError] = useState<string | null>(null)

  async function finishFromTimer() {
    const taskId = timer.finishTask()
    if (!taskId) return
    setFinishError(null)
    try {
      await finishTask(taskId)
    } catch {
      setFinishError("Couldn't mark that task done. Mark it done from the list once you're back online.")
    }
  }

  if (timer.phase !== 'idle') {
    return <TimerView timer={timer} lot={lot} onFinishTask={() => void finishFromTimer()} />
  }

  return (
    <>
      {finishError ? <Alert>{finishError}</Alert> : null}
      {route === 'later' ? <LaterScreen /> : route === 'settings' ? <SettingsScreen email={email} /> : <TodayScreen />}

      {/* Rarely used, so it sits quietly at the very bottom, after everything else. */}
      {route !== 'settings' ? (
        <footer className="page-end">
          <a className="nav-link label nav-more" href={routeHref('settings')} aria-label="Settings">
            ···
          </a>
        </footer>
      ) : null}
    </>
  )
}

function App() {
  const session = useSession()
  const route = useRoute()
  const signedIn = Boolean(session)
  const screen: Route = signedIn ? route : 'today'

  return (
    <main className="page">
      <div className="topbar">
        <span className="label">{todayLabel(new Date())}</span>
        {signedIn ? (
          <a className="nav-link label" href={routeHref(screen === 'today' ? 'later' : 'today')}>
            {screen === 'today' ? 'Later →' : '← Today'}
          </a>
        ) : null}
      </div>

      <h1 className="wordmark">{TITLES[screen]}</h1>

      {session === undefined ? (
        <p className="label" aria-live="polite">
          Loading…
        </p>
      ) : session === null ? (
        <SignIn />
      ) : (
        <TimerProvider>
          <SignedInApp route={screen} email={session.user.email ?? ''} />
        </TimerProvider>
      )}
    </main>
  )
}

export default App
