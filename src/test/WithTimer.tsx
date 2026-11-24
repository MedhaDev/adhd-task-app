import type { ReactNode } from 'react'
import { TimerProvider } from '../timer/TimerProvider'
import { TimerView } from '../timer/TimerView'
import { useTimerContext } from '../timer/timerState'

/** Mirrors the app: a running timer takes over the screen. For tests only. */
function Shell({ children }: { children: ReactNode }) {
  const { timer, lot } = useTimerContext()
  if (timer.phase !== 'idle') return <TimerView timer={timer} lot={lot} onFinishTask={() => timer.finishTask()} />
  return <>{children}</>
}

export function WithTimer({ children }: { children: ReactNode }) {
  return (
    <TimerProvider>
      <Shell>{children}</Shell>
    </TimerProvider>
  )
}
