import type { Session, SetTimer } from './types'

export const READY_MS = 3000

const total = (t: SetTimer, now: number) => t.elapsedMs + (t.runningSince != null ? now - t.runningSince : 0)
export const startTimer = (setId: string, target: number | null, now: number): SetTimer => ({ setId, target, elapsedMs: 0, runningSince: now })
/** Whole seconds counted after the get-ready. */
export const timerSeconds = (t: SetTimer, now: number) => Math.floor(Math.max(0, total(t, now) - READY_MS) / 1000)
export const timerDone = (t: SetTimer, now: number) => t.target != null && timerSeconds(t, now) >= t.target
export const inGetReady = (t: SetTimer, now: number) => total(t, now) < READY_MS
export const readyLeft = (t: SetTimer, now: number) => Math.ceil((READY_MS - total(t, now)) / 1000)
export const pauseTimer = (t: SetTimer, now: number): SetTimer => (t.runningSince == null ? t : { ...t, elapsedMs: total(t, now), runningSince: null })
export const resumeTimer = (t: SetTimer, now: number): SetTimer => (t.runningSince != null ? t : { ...t, runningSince: now })

export const pauseSession = (s: Session, now: number): Session =>
  ({ ...s, elapsedMs: s.elapsedMs + (s.runningSince != null ? now - s.runningSince : 0), runningSince: null, ...(s.timer ? { timer: pauseTimer(s.timer, now) } : {}) })
export const resumeSession = (s: Session, now: number): Session =>
  ({ ...s, runningSince: now, ...(s.timer ? { timer: resumeTimer(s.timer, now) } : {}) })
