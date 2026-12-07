import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as db from '../data/db'
import { importJson } from '../data/backup'
import { dayNumber } from '../domain/predict'
import { sessionMetric } from '../domain/strength'
import type { AppData, Exercise, Plan, Profile, Routine, Session, Workout } from '../domain/types'
import { computeXp, isoWeekStart, levelFor, weeklyChallenges } from '../domain/xp'

export const todayLocal = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD in the phone's time zone

export function useDerived(data: AppData, today: string) {
  return useMemo(() => {
    const xp = computeXp(data, today)
    const metricsByExercise = new Map<string, { day: number; date: string; value: number }[]>()
    for (const ex of data.exercises) {
      const pts = data.workouts
        .map((w) => ({ w, v: sessionMetric(w, ex, data.profile) }))
        .filter((p): p is { w: Workout; v: number } => p.v != null)
        .map(({ w, v }) => ({ day: dayNumber(w.date), date: w.date, value: v }))
        .sort((a, b) => a.day - b.day)
      if (pts.length) metricsByExercise.set(ex.id, pts)
    }
    return { xp, level: levelFor(xp.total), challenges: weeklyChallenges(data, isoWeekStart(today)), metricsByExercise }
  }, [data, today])
}

type Store = {
  data: AppData
  today: string
  derived: ReturnType<typeof useDerived>
  /** The workout in progress (running or paused), if any. */
  session: Session | null
  actions: {
    saveRoutine(r: Routine): Promise<void>
    deleteRoutine(id: string): Promise<void>
    savePlan(p: Plan): Promise<void>
    deletePlan(date: string): Promise<void>
    saveSession(s: Session | null): Promise<void>
    saveWorkout(w: Workout): Promise<void>
    deleteWorkout(id: string): Promise<void>
    saveProfile(p: Profile): Promise<void>
    saveExercise(e: Exercise): Promise<void>
    importBackup(text: string): Promise<AppData>
    applyBackup(d: AppData): Promise<void>
    markBackedUp(): Promise<void>
  }
}

const Ctx = createContext<Store | null>(null)
const EMPTY: AppData = { version: 1, profile: null, exercises: [], workouts: [] }

export function StoreProvider({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)
  const [today, setToday] = useState(todayLocal)
  const [session, setSession] = useState<Session | null>(null)
  useEffect(() => { Promise.all([db.loadAll(), db.loadSession()]).then(([d, s]) => { setSession(s); setData(d) }) }, [])
  useEffect(() => {
    // iOS resumes a home-screen app without reloading, so "today" must be re-read on return and after midnight
    const tick = () => setToday(todayLocal())
    document.addEventListener('visibilitychange', tick)
    const id = setInterval(tick, 60_000)
    return () => { document.removeEventListener('visibilitychange', tick); clearInterval(id) }
  }, [])
  const derived = useDerived(data ?? EMPTY, today)

  const upsert = <T extends { id: string }>(list: T[], item: T) =>
    list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]

  const actions = useMemo<Store['actions']>(() => ({
    async saveRoutine(r) {
      await db.saveRoutine(r)
      setData((d) => d && { ...d, routines: upsert(d.routines ?? [], r) })
    },
    async deleteRoutine(id) {
      await db.deleteRoutine(id)
      setData((d) => d && { ...d, routines: (d.routines ?? []).filter((r) => r.id !== id) })
    },
    async savePlan(p) {
      await db.savePlan(p)
      setData((d) => d && { ...d, plans: [...(d.plans ?? []).filter((x) => x.date !== p.date), p] })
    },
    async deletePlan(date) {
      await db.deletePlan(date)
      setData((d) => d && { ...d, plans: (d.plans ?? []).filter((x) => x.date !== date) })
    },
    async saveSession(s) {
      setSession(s) // first, so ticking feels instant; the write follows
      await db.saveSession(s)
    },
    async saveWorkout(w) {
      await db.saveWorkout(w)
      setData((d) => d && { ...d, workouts: upsert(d.workouts, w).sort((a, b) => a.date.localeCompare(b.date)) })
      db.requestPersist()
    },
    async deleteWorkout(id) {
      await db.deleteWorkout(id)
      setData((d) => d && { ...d, workouts: d.workouts.filter((w) => w.id !== id) })
    },
    async saveProfile(p) {
      await db.saveProfile(p)
      setData((d) => d && { ...d, profile: p })
      db.requestPersist()
    },
    async saveExercise(e) {
      await db.saveExercise(e)
      setData((d) => d && { ...d, exercises: upsert(d.exercises, e) })
    },
    async importBackup(text) { return importJson(text) },
    async applyBackup(next) {
      await db.replaceAll(next)
      setSession(null)
      setData(next)
    },
    async markBackedUp() {
      setData((d) => {
        if (!d?.profile) return d
        const profile = { ...d.profile, lastBackup: todayLocal() }
        db.saveProfile(profile)
        return { ...d, profile }
      })
    },
  }), [])

  const value = useMemo(() => (data ? { data, today, derived, session, actions } : null), [data, today, derived, session, actions])
  if (!value) return <>{fallback}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}

export const newId = () => crypto.randomUUID()
