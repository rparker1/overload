import { IconActivity, IconHistory } from '@tabler/icons-react'
import { bodyweightOn, setLoad, workingSets } from '../domain/strength'
import type { Exercise, Profile, WeightUnit, WorkSet, Workout } from '../domain/types'
import { unitOf } from '../domain/units'
import { useStore } from '../state/store'
import { Sheet } from '../ui/Sheet'
import { TrendChart } from '../ui/TrendChart'
import { fmt, kg, metricName, setLabel, shortDate, unit } from './common'

/** One workout's sets of `ex` in a line: "3 × 8 @ 80 kg" when they match, else the top set and the count. */
export function summary(w: Workout, ex: Exercise, profile: Profile | null, u: WeightUnit) {
  const sets = workingSets(w, ex.id)
  const bw = bodyweightOn(profile, w.date)
  const labels = sets.map((x) => setLabel(x, ex, bw, u))
  if (sets.length === 1) return labels[0]
  if (labels.every((l) => l === labels[0])) {
    const load = setLoad(sets[0], ex, bw)
    return ex.type === 'weighted' ? `${sets.length} × ${sets[0].reps} @ ${load == null ? `BW + ${kg(sets[0].kg, u)}` : kg(load, u)}` : `${sets.length} × ${labels[0]}`
  }
  const key = (x: WorkSet) => (ex.type === 'weighted' ? setLoad(x, ex, bw) ?? x.kg : ex.type === 'timed' ? x.seconds ?? 0 : ex.type === 'distance' ? x.metres ?? 0 : x.reps)
  const top = sets.reduce((a, b) => (key(b) > key(a) || (key(b) === key(a) && b.reps > a.reps) ? b : a))
  return `Top set ${setLabel(top, ex, bw, u)} · ${sets.length} sets`
}

/** Sheet with the exercise's progression and its last 5 sessions before `before` (the workout in progress). */
export function ExerciseHistory({ ex, before, onClose }: { ex: Exercise; before: string; onClose: () => void }) {
  const { data, derived } = useStore()
  const u = unitOf(data.profile)
  const pts = (derived.metricsByExercise.get(ex.id) ?? []).filter((p) => p.date < before)
  const past = data.workouts.filter((w) => w.date < before && workingSets(w, ex.id).length)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
  return (
    <Sheet label={`${ex.name} history`} onClose={onClose}>
      {!past.length ? <p className="empty">No past sessions of {ex.name} yet.</p> : <>
        {pts.length > 0 && <>
          <div className="lb"><IconActivity size={15} />{metricName(ex)}</div>
          <div className="num" style={{ fontSize: 26, marginTop: 2 }}>{fmt(ex, pts[pts.length - 1].value, u)}<span className="u">{unit(ex, u)}</span></div>
          <div style={{ margin: '8px 0 14px' }}><TrendChart history={pts} /></div>
        </>}
        <div className="lb"><IconHistory size={15} />Last sessions</div>
        <ul className="history-list">
          {past.map((w) => <li key={w.id} className="list-row"><span className="history-date">{shortDate(w.date)}</span><span>{summary(w, ex, data.profile, u)}</span></li>)}
        </ul>
      </>}
    </Sheet>
  )
}
