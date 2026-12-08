import { useEffect, useState } from 'react'
import { cloud, type Person } from '../data/cloud'
import { CATALOGUE } from '../data/catalogue'
import type { PublicPr, PublicRank, PublicStats } from '../domain/public'
import type { Exercise, WeightUnit, Workout } from '../domain/types'
import { fmtDistance, fmtDuration } from '../domain/units'
import { Sheet } from '../ui/Sheet'
import { kg, shortDate } from './common'
import { summary } from './ExerciseHistory'
import { topPercent } from './rankings'

export const rankText = (r: PublicRank) => (r.status === 'band' ? r.label : `Top ${topPercent(r.percentile)}%`)

export function prText(p: PublicPr, u: WeightUnit) {
  if (p.kind === 'added') return `+${kg(p.value, u)} × ${p.reps}`
  if (p.kind === 'e1rm') return `${kg(p.value, u)} est. 1RM`
  if (p.kind === 'reps') return `${p.value} reps`
  if (p.kind === 'seconds') return fmtDuration(p.value)
  return fmtDistance(p.value, u)
}

/** One line per exercise, with no bodyweight: loaded lifts read "BW + 20 kg". */
export function WorkoutLines({ workout, exercises, u }: { workout: Workout; exercises: Exercise[]; u: WeightUnit }) {
  const ids = [...new Set(workout.sets.filter((s) => s.done && !s.warmup).map((s) => s.exerciseId))]
  return (
    <ul className="wk-lines">
      {ids.flatMap((id) => {
        const ex = exercises.find((e) => e.id === id) ?? CATALOGUE.find((e) => e.id === id)
        return ex ? [<li key={id}><span>{ex.name}</span><span className="lb">{summary(workout, ex, null, u)}</span></li>] : []
      })}
    </ul>
  )
}

/** Exactly what friends see: level, ranks, records and recent workouts. */
export function ProfileCard({ person, stats, workouts, exercises, u }:
  { person: Person; stats: PublicStats | null; workouts: Workout[]; exercises: Exercise[]; u: WeightUnit }) {
  const ranks = Object.entries(stats?.ranks ?? {}), prs = Object.entries(stats?.prs ?? {})
  return (
    <div className="profile-card">
      <div className="profile-head">
        <div className="avatar" aria-hidden="true">{person.displayName.slice(0, 1).toUpperCase()}</div>
        <div><div className="profile-name">{person.displayName}</div><div className="lb">@{person.username}</div></div>
        {stats && <div className="num profile-level">Lv {stats.level}<span className="lb">{stats.xp.toLocaleString('en-GB')} XP</span></div>}
      </div>
      {!stats && <p className="empty">Nothing shared yet.</p>}
      {ranks.length > 0 && <><div className="lb profile-sec">Ranks</div>
        <ul className="wk-lines">{ranks.map(([id, r]) => <li key={id}><span>{r.name}</span><span className="or">{rankText(r)}</span></li>)}</ul></>}
      {prs.length > 0 && <><div className="lb profile-sec">Records</div>
        <ul className="wk-lines">{prs.map(([id, p]) => <li key={id}><span>{p.name}</span><span>{prText(p, u)}</span></li>)}</ul></>}
      {workouts.length > 0 && <><div className="lb profile-sec">Recent workouts</div>
        {workouts.map((w) => <div key={w.id} className="profile-wk"><div className="lb">{shortDate(w.date)}</div><WorkoutLines workout={w} exercises={exercises} u={u} /></div>)}</>}
    </div>
  )
}

/** A friend's profile, loaded when opened. */
export function FriendSheet({ person, stats, u, onRemove, onClose }:
  { person: Person; stats: PublicStats | null; u: WeightUnit; onRemove?: () => void; onClose: () => void }) {
  const [workouts, setWorkouts] = useState<Workout[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  useEffect(() => {
    let live = true
    Promise.all([cloud.social.workouts([person.id], 10), cloud.social.exercises(person.id)])
      .then(([w, e]) => { if (live) { setWorkouts(w.map((x) => x.workout)); setExercises(e) } }, () => {})
    return () => { live = false }
  }, [person.id])
  return (
    <Sheet label={person.displayName} onClose={onClose}>
      <ProfileCard person={person} stats={stats} workouts={workouts} exercises={exercises} u={u} />
      {onRemove && <button type="button" className="pill glass danger" style={{ width: '100%', marginTop: 14 }} onClick={onRemove}>Remove friend</button>}
    </Sheet>
  )
}
