import type { ReactNode } from 'react'
import { useParkingLot } from '../data/useParkingLot'
import { TimerContext } from './timerState'
import { useTimer } from './useTimer'

/** One timer and parking lot for the whole app, so a timer can start from Today or Later. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const timer = useTimer()
  const lot = useParkingLot()
  return <TimerContext.Provider value={{ timer, lot }}>{children}</TimerContext.Provider>
}
