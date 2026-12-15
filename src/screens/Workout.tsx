import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { IconCalendarWeek, IconChevronLeft, IconChevronRight, IconPlayerPlayFilled, IconPlus, IconStack2, IconX } from '@tabler/icons-react'
import { loadGuides, type Guide } from '../data/guides'
import { REGION_NAMES, regionsFor } from '../domain/fatigue'
import { addDays, elapsed, lastTopSet, planFor, startSession } from '../domain/schedule'
import { bodyweightOn, workingSets } from '../domain/strength'
import type { Exercise, PlanItem, Routine, WeightUnit } from '../domain/types'
import { distUnit, fmtDuration, fromMetres, inputWeight, parseDuration, toKg, toMetres, unitOf } from '../domain/units'
import { isoWeekStart } from '../domain/xp'
import { resumeSession } from '../domain/timer'
import { newId, useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { spring } from '../ui/motion'
import '../ui/workout.css'
import { Screen, WorkoutTimes, clock, kg, setLabel } from './common'
import { Sheet } from './WorkoutMode'
import { ExercisePicker } from '../ui/ExercisePicker'

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const at = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + 'T12:00').toLocaleDateString('en-GB', o)
const longDate = (d: string) => at(d, { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = (d: string) => at(d, { day: 'numeric', month: 'short' })
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const fade = { hidden: { opacity: 0 }, show: { opacity: 1 } }

type Editing = { kind: 'routine'; routine?: Routine } | { kind: 'plan'; date: string; name: string; items: PlanItem[] }

export function Workout() {
  const { data, today, session, actions } = useStore()
  const [guides, setGuides] = useState<Guide[]>([])
  useEffect(() => { loadGuides().then(setGuides) }, [])
  const [week, setWeek] = useState(() => isoWeekStart(today))
  const [sel, setSel] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const plans = data.plans ?? []
  const routines = data.routines ?? []
  const exOf = (id: string) => data.exercises.find((e) => e.id === id)
  const trainedOn = (d: string) => data.workouts.find((w) => w.date === d && w.sets.some((x) => x.done && !x.warmup))
  const start = (p: { name: string; items: PlanItem[]; routineId?: string }) => actions.saveSession(startSession({ date: today, name: p.name, items: p.items, routineId: p.routineId }, data, Date.now()))

  const plan = planFor(today, plans, routines)
  const planned = plan && plan.items.length ? plan : null
  const muscles = planned
    ? [...new Set(planned.items.flatMap((it) => { const ex = exOf(it.exerciseId); return (ex && regionsFor(ex, guides)?.primary) ?? [] }).map((r) => REGION_NAMES[r] ?? r))]
    : []
  const doneToday = trainedOn(today)
  const days = DAY_NAMES.map((_, i) => addDays(week, i))
  const pick = (d: string) => { setSel(sel === d ? null : d); setAdding(false) }

  return (
    <Screen>
      <motion.div variants={fade}><div className="lb">{longDate(today)}</div><h1 className="h1">Workout</h1></motion.div>

      <Glass className="today-card glass-glow" role="region" aria-label="Today">
        <div className="lb">Today</div>
        {session ? (
          <>
            <h2>{session.name || 'Workout'}</h2>
            <p className="empty">Paused at {clock(elapsed(session, Date.now()))}.</p>
            <motion.button type="button" className="btn-primary" style={{ marginTop: 14 }} whileTap={{ scale: 0.96 }}
              onClick={() => actions.saveSession(resumeSession(session, Date.now()))}><IconPlayerPlayFilled size={15} /> Resume</motion.button>
          </>
        ) : planned ? (
          <>
            <h2>{planned.name || 'Workout'}</h2>
            <div className="lb">{plural(planned.items.length, 'exercise')}</div>
            {muscles.length > 0 && <div className="tags" style={{ marginTop: 10 }}>{muscles.slice(0, 6).map((m) => <span key={m} className="tag on">{m}</span>)}</div>}
            <motion.button type="button" className="btn-primary" style={{ marginTop: 14 }} whileTap={{ scale: 0.96 }} onClick={() => start(planned)}>Start workout</motion.button>
          </>
        ) : (
          <>
            <h2>Rest day</h2>
            <p className="empty">Nothing planned today. Recover, or start a workout anyway.</p>
            <motion.button type="button" className="btn-plain" style={{ marginTop: 14 }} whileTap={{ scale: 0.96 }} onClick={() => start({ name: 'Workout', items: [] })}>Start a workout</motion.button>
          </>
        )}
        {doneToday && <div className="lb or" style={{ marginTop: 10 }}>Done today: {plural(doneToday.sets.filter((x) => x.done && !x.warmup).length, 'set')}</div>}
      </Glass>

      <Glass style={{ touchAction: 'pan-y' }} onPanEnd={(_, i) => { if (Math.abs(i.offset.x) > 60 && Math.abs(i.offset.x) > Math.abs(i.offset.y)) setWeek(addDays(week, i.offset.x < 0 ? 7 : -7)) }}>
        <div className="row" style={{ marginBottom: 8 }}>
          <div className="lb"><IconCalendarWeek size={15} />{week === isoWeekStart(today) ? 'This week' : `${shortDate(week)} – ${shortDate(addDays(week, 6))}`}</div>
          {week !== isoWeekStart(today) && <button type="button" className="lb" onClick={() => setWeek(isoWeekStart(today))}>Back to today</button>}
        </div>
        <div className="cal">
          <button type="button" className="cal-arrow" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}><IconChevronLeft size={18} /></button>
          {days.map((d, i) => {
            const p = planFor(d, plans, routines)
            const done = !!trainedOn(d)
            const has = done || !!p?.items.length
            const what = done ? ', trained' : p?.items.length ? `, planned: ${p.name || 'workout'}` : ''
            return (
              <button key={d} type="button" className={`cal-day${has ? ' has' : ''}${done ? ' done' : ''}${d === today ? ' today' : ''}`}
                aria-label={`${longDate(d)}${what}`} aria-pressed={sel === d} onClick={() => pick(d)}>
                <span>{DAY_NAMES[i][0]}</span><span className="n">{Number(d.slice(8))}</span>
              </button>
            )
          })}
          <button type="button" className="cal-arrow" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}><IconChevronRight size={18} /></button>
        </div>
        <AnimatePresence initial={false}>
          {sel && (
            <motion.div key={sel} className="day-panel" role="region" aria-label={`Plan for ${longDate(sel)}`}
              initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              <DayPanel date={sel} adding={adding} setAdding={setAdding} onStart={start} onEdit={setEditing} />
            </motion.div>
          )}
        </AnimatePresence>
      </Glass>

      <Glass>
        <div className="lb" style={{ marginBottom: 4 }}><IconStack2 size={15} />Routines</div>
        {!routines.length && <p className="empty" style={{ margin: '6px 0 10px' }}>Save the workouts you repeat, then drop them onto any day. A routine can repeat on set weekdays.</p>}
        {routines.map((r) => (
          <button key={r.id} type="button" className="routine-row" onClick={() => setEditing({ kind: 'routine', routine: r })}>
            <span style={{ fontSize: 15 }}>{r.name}</span>
            <span className="lb">{plural(r.items.length, 'exercise')}{r.repeat.length ? ` · ${r.repeat.map((n) => DAY_NAMES[n - 1]).join(', ')}` : ''}</span>
          </button>
        ))}
        <motion.button type="button" className="pill glass" style={{ marginTop: 10, width: '100%' }} whileTap={{ scale: 0.96 }} onClick={() => setEditing({ kind: 'routine' })}>
          <IconPlus size={16} />New routine
        </motion.button>
      </Glass>

      <AnimatePresence>
        {editing && <PlanEditor key="editor" editing={editing} onClose={() => setEditing(null)} />}
      </AnimatePresence>
    </Screen>
  )
}

function DayPanel({ date, adding, setAdding, onStart, onEdit }: {
  date: string; adding: boolean; setAdding: (b: boolean) => void
  onStart: (p: { name: string; items: PlanItem[]; routineId?: string }) => void; onEdit: (e: Editing) => void
}) {
  const { data, today, session, actions } = useStore()
  const plans = data.plans ?? []
  const routines = data.routines ?? []
  const p = planFor(date, plans, routines)
  const exOf = (id: string) => data.exercises.find((e) => e.id === id)
  const w = data.workouts.find((x) => x.date === date)
  const doneEx = w ? data.exercises.map((ex) => ({ ex, n: workingSets(w, ex.id).length })).filter((x) => x.n) : []
  const canPlan = date >= today
  const describe = (it: PlanItem) => {
    const ex = exOf(it.exerciseId)
    const unit = ex?.type === 'timed' ? ' s' : ''
    return [`${it.sets} × ${it.reps ?? '–'}${unit}`, it.kg != null && ex?.type === 'weighted' ? kg(it.kg, unitOf(data.profile)) : null].filter(Boolean).join(' · ')
  }
  // a weekday routine needs an empty plan to skip it; a one-off plan can just go
  const removeSmart = () => (planFor(date, [], routines) ? actions.savePlan({ date, name: '', items: [] }) : actions.deletePlan(date))

  return (
    <div style={{ paddingTop: 12 }}>
      {doneEx.length > 0 && w && (
        <>
          <WorkoutTimes w={w} />
          <div className="lb">Done</div>
          {doneEx.map(({ ex, n }) => <div key={ex.id} className="plan-line"><span>{ex.name}</span><span className="lb">{plural(n, 'set')}</span></div>)}
        </>
      )}
      {p && p.items.length > 0 ? (
        <>
          <div className="lb" style={{ marginTop: doneEx.length ? 10 : 0 }}>Planned · {p.name || 'Workout'}</div>
          {p.items.map((it, i) => <div key={i} className="plan-line"><span>{exOf(it.exerciseId)?.name ?? 'Unknown'}</span><span className="lb">{describe(it)}</span></div>)}
          <div className="btn-row">
            {date === today && !session && <button type="button" className="btn-primary" onClick={() => onStart(p)}>Start workout</button>}
            {canPlan && <button type="button" className="btn-plain" onClick={() => onEdit({ kind: 'plan', date, name: p.name, items: p.items })}>Edit</button>}
            {canPlan && <button type="button" className="btn-plain" onClick={removeSmart}>Remove</button>}
          </div>
        </>
      ) : (
        <>
          {!doneEx.length && <p className="empty">{date < today || p ? 'Rest day.' : 'Nothing planned.'}</p>}
          {canPlan && (adding ? (
            <div className="btn-row">
              <button type="button" className="btn-plain" onClick={() => { setAdding(false); onEdit({ kind: 'plan', date, name: 'Workout', items: [] }) }}>From scratch</button>
              {routines.map((r) => (
                <button key={r.id} type="button" className="btn-plain" onClick={() => { setAdding(false); actions.savePlan({ date, name: r.name, items: r.items, routineId: r.id }) }}>{r.name}</button>
              ))}
            </div>
          ) : (
            <motion.button type="button" className="btn-primary" style={{ marginTop: 10 }} whileTap={{ scale: 0.96 }} onClick={() => setAdding(true)}><IconPlus size={15} /> Add Workout</motion.button>
          ))}
        </>
      )}
    </div>
  )
}

/** Editor fields as typed. Distance rows: `dist` in km or miles, `reps` as a time like 25:00. */
type Row = { exerciseId: string; sets: string; kg: string; reps: string; dist: string }
const isDist = (exs: Exercise[], id: string) => exs.find((e) => e.id === id)?.type === 'distance'
const toRow = (u: WeightUnit, exs: Exercise[]) => (it: PlanItem): Row => ({
  exerciseId: it.exerciseId, sets: String(it.sets), kg: String(inputWeight(it.kg, u)),
  reps: it.reps == null ? '' : isDist(exs, it.exerciseId) ? fmtDuration(it.reps) : String(it.reps),
  dist: it.metres != null ? String(Math.round(fromMetres(it.metres, u) * 100) / 100) : '',
})
const toItem = (u: WeightUnit, exs: Exercise[]) => (r: Row): PlanItem => {
  const secs = isDist(exs, r.exerciseId) ? parseDuration(r.reps) : r.reps !== '' ? Number(r.reps) : null
  return {
    exerciseId: r.exerciseId,
    sets: Math.min(20, Math.max(1, Math.round(Number(r.sets)) || 1)),
    ...(r.kg !== '' && Number(r.kg) >= 0 ? { kg: toKg(Number(r.kg), u) } : {}),
    ...(secs != null && secs >= 1 ? { reps: Math.round(secs) } : {}),
    ...(r.dist !== '' && Number(r.dist) > 0 ? { metres: Math.round(toMetres(Number(r.dist), u)) } : {}),
  }
}

/** Sheet for building a routine or one day's plan. */
function PlanEditor({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { data, today, actions } = useStore()
  const isRoutine = editing.kind === 'routine'
  const base = isRoutine ? editing.routine : editing
  const [name, setName] = useState(base?.name ?? '')
  const [repeat, setRepeat] = useState<number[]>(isRoutine ? editing.routine?.repeat ?? [] : [])
  const [rows, setRows] = useState<Row[]>((base?.items ?? []).map(toRow(unitOf(data.profile), data.exercises)))
  const [picking, setPicking] = useState(false)
  const [history, setHistory] = useState<Exercise | null>(null)
  const exOf = (id: string) => data.exercises.find((e) => e.id === id)
  const set = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const ok = name.trim() !== '' && rows.length > 0
  const title = isRoutine ? (editing.routine ? 'Edit routine' : 'New routine') : `${editing.items.length ? 'Edit' : 'New'} workout`

  const save = async () => {
    if (!ok) return
    const items = rows.map(toItem(unitOf(data.profile), data.exercises))
    if (isRoutine) await actions.saveRoutine({ id: editing.routine?.id ?? newId(), name: name.trim(), items, repeat: [...repeat].sort() })
    else await actions.savePlan({ date: editing.date, name: name.trim(), items })
    onClose()
  }
  const del = async () => {
    if (!isRoutine || !editing.routine || !confirm(`Delete the ${editing.routine.name} routine? Days already planned from it keep their plan.`)) return
    await actions.deleteRoutine(editing.routine.id)
    onClose()
  }
  const last = (ex: Exercise) => {
    const top = lastTopSet(ex, data.workouts, today)
    return top ? `Last: ${setLabel(top, ex, bodyweightOn(data.profile, top.date), unitOf(data.profile))} on ${shortDate(top.date)}` : 'Not done yet'
  }

  return (
    <Sheet label={title} onClose={onClose}>
      <div className="field"><label className="lb" htmlFor="ed-name">{isRoutine ? 'Routine name' : 'Workout name'}</label>
        <input id="ed-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
      {isRoutine && (
        <>
          <div className="lb" style={{ margin: '12px 0 6px' }}>Repeat on</div>
          <div className="chips" role="group" aria-label="Repeat on" style={{ margin: 0, padding: 0, flexWrap: 'wrap' }}>
            {DAY_NAMES.map((d, i) => (
              <button key={d} type="button" className={repeat.includes(i + 1) ? 'chip on' : 'chip'} aria-pressed={repeat.includes(i + 1)}
                onClick={() => setRepeat(repeat.includes(i + 1) ? repeat.filter((x) => x !== i + 1) : [...repeat, i + 1])}>{d}</button>
            ))}
          </div>
        </>
      )}
      <div style={{ marginTop: 8 }}>
        {rows.map((r, i) => {
          const ex = exOf(r.exerciseId)
          if (!ex) return null
          const repsWord = ex.type === 'timed' ? 'seconds' : 'reps'
          const u = unitOf(data.profile)
          return (
            <div key={i} className="ed-item">
              <div className="row">
                <button type="button" className="link-btn" aria-label={`${ex.name} history`} onClick={() => setHistory(ex)}>{ex.name}</button>
                <button type="button" className="icon-btn" aria-label={`Remove ${ex.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><IconX size={16} /></button>
              </div>
              <div className="lb">{last(ex)}</div>
              <div className="three">
                <div className="field"><label className="lb" htmlFor={`ed-s-${i}`}>Sets</label>
                  <input id={`ed-s-${i}`} aria-label={`${ex.name} sets`} type="number" inputMode="numeric" min={1} max={20} value={r.sets} onChange={(e) => set(i, 'sets', e.target.value)} /></div>
                {ex.type === 'weighted' && <div className="field"><label className="lb" htmlFor={`ed-k-${i}`}>{unitOf(data.profile)}</label>
                  <input id={`ed-k-${i}`} aria-label={`${ex.name} weight (${unitOf(data.profile)})`} type="number" inputMode="decimal" min={0} step={0.5} placeholder="Any" value={r.kg} onChange={(e) => set(i, 'kg', e.target.value)} /></div>}
                {ex.type === 'distance' ? (
                  <>
                    <div className="field"><label className="lb" htmlFor={`ed-d-${i}`}>{distUnit(u)}</label>
                      <input id={`ed-d-${i}`} aria-label={`${ex.name} distance (${distUnit(u)})`} type="number" inputMode="decimal" min={0} step={0.1} placeholder="Any" value={r.dist} onChange={(e) => set(i, 'dist', e.target.value)} /></div>
                    <div className="field"><label className="lb" htmlFor={`ed-r-${i}`}>Time</label>
                      <input id={`ed-r-${i}`} aria-label={`${ex.name} time`} placeholder="Any" value={r.reps} onChange={(e) => set(i, 'reps', e.target.value)} /></div>
                  </>
                ) : (
                  <div className="field"><label className="lb" htmlFor={`ed-r-${i}`}>{repsWord === 'reps' ? 'Reps' : 'Seconds'}</label>
                    <input id={`ed-r-${i}`} aria-label={`${ex.name} ${repsWord}`} type="number" inputMode="numeric" min={1} placeholder="Any" value={r.reps} onChange={(e) => set(i, 'reps', e.target.value)} /></div>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <motion.button type="button" className="pill glass" style={{ marginTop: 12, width: '100%' }} whileTap={{ scale: 0.96 }} onClick={() => setPicking(true)}>
        <IconPlus size={16} />Add an exercise
      </motion.button>
      <p className="empty" style={{ marginTop: 8 }}>Leave weight or reps empty and the workout fills in today's suggestion.</p>
      <div className="sheet-actions" style={{ marginTop: 14 }}>
        <button type="button" className="btn-primary" disabled={!ok} style={{ opacity: ok ? 1 : 0.4 }} onClick={save}>Save</button>
        {isRoutine && editing.routine && <button type="button" className="btn-danger" onClick={del}>Delete routine</button>}
      </div>
      <AnimatePresence>
        {history && <HistorySheet key="hist" ex={history} onClose={() => setHistory(null)} />}
        {picking && <ExercisePicker key="pick" mode="multi" exclude={rows.map((r) => r.exerciseId)} onClose={() => setPicking(false)}
          onPick={(exs) => setRows((rs) => [...rs, ...exs.map((e) => ({ exerciseId: e.id, sets: e.type === 'distance' ? '1' : '3', kg: '', reps: '', dist: '' }))])} />}
      </AnimatePresence>
    </Sheet>
  )
}

function HistorySheet({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const { data } = useStore()
  const sessions = data.workouts.filter((w) => workingSets(w, ex.id).length).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Sheet label={`${ex.name} history`} onClose={onClose}>
      {!sessions.length && <p className="empty">No sessions yet.</p>}
      {sessions.map((w) => (
        <div key={w.id} className="plan-line" style={{ alignItems: 'flex-start' }}>
          <span>{shortDate(w.date)}</span>
          <span className="lb" style={{ whiteSpace: 'normal', textAlign: 'right', display: 'block' }}>
            {workingSets(w, ex.id).map((x) => <div key={x.id}>{setLabel(x, ex, bodyweightOn(data.profile, w.date), unitOf(data.profile))}</div>)}
          </span>
        </div>
      ))}
    </Sheet>
  )
}
