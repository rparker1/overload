import type { Rest, Session, SetTimer } from './types'

export const READY_MS = 3000

const total = (t: { elapsedMs: number; runningSince: number | null }, now: number) => t.elapsedMs + (t.runningSince != null ? now - t.runningSince : 0)
export const startTimer = (setId: string, target: number | null, now: number): SetTimer => ({ setId, target, elapsedMs: 0, runningSince: now })
/** Whole seconds counted after the get-ready. */
export const timerSeconds = (t: SetTimer, now: number) => Math.floor(Math.max(0, total(t, now) - READY_MS) / 1000)
export const timerDone = (t: SetTimer, now: number) => t.target != null && timerSeconds(t, now) >= t.target
export const inGetReady = (t: SetTimer, now: number) => total(t, now) < READY_MS
/** Ms since a target timer reached its target; negative before, -Infinity with no target. */
export const timerOverMs = (t: SetTimer, now: number) => (t.target == null ? -Infinity : total(t, now) - READY_MS - t.target * 1000)
export const readyLeft = (t: SetTimer, now: number) => Math.ceil((READY_MS - total(t, now)) / 1000)
export const pauseTimer = <T extends SetTimer | Rest>(t: T, now: number): T => (t.runningSince == null ? t : { ...t, elapsedMs: total(t, now), runningSince: null })
export const resumeTimer = <T extends SetTimer | Rest>(t: T, now: number): T => (t.runningSince != null ? t : { ...t, runningSince: now })

export const pauseSession = (s: Session, now: number): Session =>
  ({ ...s, elapsedMs: s.elapsedMs + (s.runningSince != null ? now - s.runningSince : 0), runningSince: null,
    ...(s.timer ? { timer: pauseTimer(s.timer, now) } : {}), ...(s.rest ? { rest: pauseTimer(s.rest, now) } : {}) })
export const resumeSession = (s: Session, now: number): Session =>
  ({ ...s, runningSince: now, ...(s.timer ? { timer: resumeTimer(s.timer, now) } : {}), ...(s.rest ? { rest: resumeTimer(s.rest, now) } : {}) })

export const startRest = (setId: string, target: number, now: number): Rest => ({ setId, target, elapsedMs: 0, runningSince: now })
/** Whole seconds of rest left, never below 0. */
export const restLeft = (r: Rest, now: number) => Math.max(0, Math.ceil(r.target - total(r, now) / 1000))
/** Ms since the rest ran out; negative before. */
export const restOverMs = (r: Rest, now: number) => total(r, now) - r.target * 1000
export const addRest = (r: Rest, secs: number): Rest => ({ ...r, target: r.target + secs })
