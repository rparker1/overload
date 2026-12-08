import { motion } from 'motion/react'
import { useState } from 'react'
import { IconActivity, IconCrown, IconHistory, IconX } from '@tabler/icons-react'
import { useStore } from '../state/store'
import { fitTrend, project } from '../domain/predict'
import type { Exercise, WeightUnit } from '../domain/types'
import { distUnit, fmtDistance, fmtPace, fromKg, fromMetres, unitOf } from '../domain/units'
import { Glass } from '../ui/Glass'
import { RollingNumber } from '../ui/RollingNumber'
import { TrendChart } from '../ui/TrendChart'
import { spring } from '../ui/motion'
import { Screen, half } from './common'
import { BodyProgress } from './Body'

const unit = (ex: Exercise, u: WeightUnit) => (ex.type === 'distance' ? distUnit(u) : ex.type === 'timed' ? 's' : ex.type === 'bodyweight-reps' ? 'reps' : u)
const metricName = (ex: Exercise) => (ex.type === 'distance' ? 'Longest distance' : ex.type === 'timed' ? 'Best hold' : ex.type === 'bodyweight-reps' ? 'Best set' : 'Estimated max')
const fmt = (ex: Exercise, v: number, u: WeightUnit) =>
  ex.type === 'distance' ? Math.round(fromMetres(v, u) * 100) / 100 : ex.type === 'weighted' ? half(fromKg(v, u)) : Math.round(v)
const decimals = (ex: Exercise, v: number) => (ex.type === 'distance' ? 2 : ex.type === 'weighted' && v % 1 ? 1 : 0)

export function Progress() {
  const { data, derived, actions } = useStore()
  const u = unitOf(data.profile)
  const withData = data.exercises.filter((e) => derived.metricsByExercise.has(e.id))
  const [exId, setExId] = useState(withData[0]?.id)
  const ex = withData.find((e) => e.id === exId) ?? withData[0]
  const [view, setView] = useState<'lifts' | 'body'>('lifts')
  const header = (
    <motion.div className="row" variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}>
      <h1 className="h1">Progress</h1>
      <div className="chips" role="group" aria-label="Progress view" style={{ margin: 0, padding: 0 }}>
        {(['lifts', 'body'] as const).map((v) => <button key={v} type="button" className={view === v ? 'chip on' : 'chip'} aria-pressed={view === v} onClick={() => setView(v)}>{v === 'lifts' ? 'Lifts' : 'Body'}</button>)}
      </div>
    </motion.div>
  )

  if (view === 'body') return <Screen>{header}<BodyProgress /></Screen>
  if (!ex) return (
    <Screen>
      {header}
      <Glass><p className="empty">Log a workout and your trends and predictions appear here.</p></Glass>
    </Screen>
  )

  const pts = derived.metricsByExercise.get(ex.id)!
  const trend = fitTrend(pts)
  const lastDay = pts[pts.length - 1].day
  const proj = trend ? [28, 56].map((d) => ({ day: lastDay + d, ...project(trend, lastDay + d) })) : []
  const current = pts[pts.length - 1].value
  const sixWeeksAgo = pts.find((p) => p.day >= lastDay - 42)!
  const change = current - sixWeeksAgo.value
  const best = Math.max(...pts.map((p) => p.value))
  // pace only over runs of at least one display unit, so a sprint doesn't count as the best pace
  const paced = ex.type === 'distance'
    ? data.workouts.flatMap((w) => w.sets).filter((x) => x.exerciseId === ex.id && x.metres && x.seconds && fromMetres(x.metres, u) >= 1)
    : []
  const bestPace = paced.length ? paced.reduce((a, b) => (b.seconds! / b.metres! < a.seconds! / a.metres! ? b : a)) : null
  const shortDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

  // removes only this exercise's sets; XP, PRs and levels are derived, so they recompute
  const removeSession = async (date: string) => {
    const w = data.workouts.find((x) => x.date === date)
    if (!w || !confirm(`Delete ${ex.name} on ${shortDate(date)}? This can't be undone.`)) return
    const rest = w.sets.filter((x) => x.exerciseId !== ex.id)
    if (rest.length) await actions.saveWorkout({ ...w, sets: rest })
    else await actions.deleteWorkout(w.id)
  }

  return (
    <Screen>
      {header}
      <motion.div className="chips" variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}>
        {withData.map((e) => (
          <button key={e.id} type="button" className={e.id === ex.id ? 'chip on' : 'chip'} onClick={() => setExId(e.id)}>
            {e.id === ex.id && <motion.span layoutId="prog-chip" className="chip-pill" transition={spring} />}
            <span style={{ position: 'relative' }}>{e.name}</span>
          </button>
        ))}
      </motion.div>
      <Glass key={ex.id}>
        <div className="lb"><IconActivity size={15} />{metricName(ex)}</div>
        <div className="num" style={{ fontSize: 34, marginTop: 4 }}><RollingNumber value={fmt(ex, current, u)} decimals={decimals(ex, fmt(ex, current, u))} /><span className="u">{unit(ex, u)}</span></div>
        {pts.length > 1 && <div className="or" style={{ fontSize: 12 }}>{change >= 0 ? '+' : '−'}{fmt(ex, Math.abs(change), u)} {unit(ex, u)} since {new Date(sixWeeksAgo.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>}
        <div style={{ marginTop: 10 }}><TrendChart history={pts} projection={proj} /></div>
      </Glass>
      {trend ? (
        <div className="two">
          {proj.map((p, i) => (
            <Glass key={p.day}>
              <div className="lb">In {i ? 8 : 4} weeks</div>
              <div className={`num${i ? ' or' : ''}`} style={{ fontSize: 22, marginTop: 4 }}>~{fmt(ex, p.mid, u)}<span className="u">{unit(ex, u)}</span></div>
              <div className="lb">{fmt(ex, Math.max(0, p.lo), u)}–{fmt(ex, p.hi, u)}</div>
            </Glass>
          ))}
        </div>
      ) : (
        <Glass><div className="lb">Prediction</div><p className="empty" style={{ marginTop: 4 }}>Not enough data yet. Needs 4 sessions spread over at least 2 weeks.</p></Glass>
      )}
      <Glass>
        <div className="lb" style={{ marginBottom: 6 }}><IconCrown size={15} />Records</div>
        {ex.type === 'distance' ? (
          <div className="list-row"><span>Furthest</span><span className="num">{fmtDistance(best, u)}</span></div>
        ) : (
          <div className="list-row"><span>Best {metricName(ex).toLowerCase()}</span><span className="num">{fmt(ex, best, u)} {unit(ex, u)}</span></div>
        )}
        {bestPace && <div className="list-row"><span>Best pace</span><span className="num">{fmtPace(bestPace.seconds!, bestPace.metres!, u)}</span></div>}
        <div className="list-row" style={{ color: 'var(--muted)' }}><span>Sessions logged</span><span className="num">{pts.length}</span></div>
      </Glass>
      <Glass>
        <div className="lb" style={{ marginBottom: 6 }}><IconHistory size={15} />Sessions</div>
        {[...pts].reverse().map((p) => (
          <div key={p.date} className="list-row">
            <span>{shortDate(p.date)}</span>
            <span className="row" style={{ gap: 8 }}><span className="num">{fmt(ex, p.value, u)} {unit(ex, u)}</span>
              <button type="button" className="icon-btn" aria-label={`Delete ${ex.name} on ${shortDate(p.date)}`} onClick={() => removeSession(p.date)}><IconX size={16} /></button></span>
          </div>
        ))}
      </Glass>
    </Screen>
  )
}
