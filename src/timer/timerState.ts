import { createContext, useContext } from 'react'
import type { useParkingLot } from '../data/useParkingLot'
import type { useTimer } from './useTimer'

export type TimerContextValue = { timer: ReturnType<typeof useTimer>; lot: ReturnType<typeof useParkingLot> }

export const TimerContext = createContext<TimerContextValue | null>(null)

/** The app's one timer and parking lot. */
export function useTimerContext(): TimerContextValue {
  const value = useContext(TimerContext)
  if (!value) throw new Error('useTimerContext must be used inside TimerProvider')
  return value
}
