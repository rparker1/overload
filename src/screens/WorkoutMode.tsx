import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconBook2, IconCheck, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { guideIdFor } from '../data/guides'
import { elapsed, startSession, tickToWorkSet } from '../domain/schedule'
import { bodyweightOn, sessionMetric } from '../domain/strength'
import { inputWeight, toKg, unitOf } from '../domain/units'
import type { Exercise, Session, SessionSet, Workout } from '../domain/types'
import { newId, useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { GuideSheet } from '../ui/GuideSheet'
import { spring } from '../ui/motion'
import '../ui/workout.css'
import { clock, kg } from './common'

/** Bottom sheet shell shared by the workout screens. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(
    <motion.div className="sheet-backdrop" style={{ zIndex: 40 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={label} className="sheet glass"
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={spring} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 className="h1" style={{ fontSize: 20 }}>{label}</h2>
          <button ref={close} type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconX size={18} /></button>
        </div>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  )
}

const numOrNull = (v: string) => (v === '' ? null : Number(v))

/** Full-screen focus mode for the workout in progress. Renders nothing unless a session is running. */
export function WorkoutMode({ onXp, onFinish }: { onXp?: (xp: number, pr: string | null) => void; onFinish?: (date: string) => void }) {
  const { data, session, actions } = useStore()
  const [, tick] = useState(0)
  const [menu, setMenu] = useState(false)
  const [adding, setAdding] = useState(false)
  const [guide, setGuide] = useState<Exercise | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id) }, [])
  if (!session || session.runningSince == null) return null

  const s = session
  const exOf = (id: string) => data.exercises.find((e) => e.id === id)
  const bw = bodyweightOn(data.profile, s.date)
  const u = unitOf(data.profile)
  const save = (next: Session) => actions.saveSession(next)
  const mapSet = (i: number, j: number, f: (x: SessionSet) => SessionSet): Session =>
    ({ ...s, items: s.items.map((it, a) => (a !== i ? it : { ...it, sets: it.sets.map((x, b) => (b !== j ? x : f(x))) })) })
  const dayWorkout = () => data.workouts.find((w) => w.date === s.date)
  const done = s.items.reduce((t, it) => t + it.sets.filter((x) => x.done).length, 0)
  const total = s.items.reduce((t, it) => t + it.sets.length, 0)

  const toggle = async (i: number, j: number, ex: Exercise) => {
    const set = s.items[i].sets[j]
    const w = dayWorkout()
    if (set.done) {
      const rest = (w?.sets ?? []).filter((x) => x.id !== set.id)
      if (w) await (rest.length ? actions.saveWorkout({ ...w, sets: rest }) : actions.deleteWorkout(w.id))
      return save(mapSet(i, j, (x) => ({ ...x, done: false })))
    }
    const ws = tickToWorkSet(set, ex, bw)
    if (!ws) {
      const below = ex.addBodyweight && bw != null && set.kg != null && set.kg < bw
      return setErrors((e) => ({ ...e, [set.id]: below ? `At least your ${kg(bw, u)} bodyweight` : 'Enter the weight and reps first' }))
    }
    setErrors(({ [set.id]: _, ...e }) => e)
    const next: Workout = w ? { ...w, sets: [...w.sets.filter((x) => x.id !== ws.id), ws] } : { id: newId(), date: s.date, sets: [ws] }
    const history = data.workouts.filter((h) => h.date < s.date)
    const prior = Math.max(-Infinity, ...history.map((h) => sessionMetric(h, ex, data.profile) ?? -Infinity))
    const before = (w && sessionMetric(w, ex, data.profile)) ?? -Infinity
    const now = sessionMetric(next, ex, data.profile)
    // computeXp pays one PR per exercise per day, so only the first set past the old best reports it
    const pr = !ws.warmup && Number.isFinite(prior) && now != null && now > prior && before <= prior ? ex.name : null
    await actions.saveWorkout(next)
    await save(mapSet(i, j, (x) => ({ ...x, done: true })))
    if (!ws.warmup) onXp?.(w?.sets.some((x) => x.done && !x.warmup) ? 10 : 35, pr) // first working set of the day also earns the workout XP
  }

  const addSet = (i: number) => {
    const last = s.items[i].sets[s.items[i].sets.length - 1]
    save({ ...s, items: s.items.map((it, a) => (a !== i ? it : { ...it, sets: [...it.sets, { id: newId(), kg: last?.kg ?? null, reps: last?.reps ?? null, warmup: false, done: false }] })) })
  }
  const addExercise = (ex: Exercise) => {
    const item = startSession({ date: s.date, name: '', items: [{ exerciseId: ex.id, sets: 3 }] }, data, Date.now()).items[0]
    save({ ...s, items: [...s.items, item] })
    setAdding(false)
  }
  const removeExercise = (i: number) => save({ ...s, items: s.items.filter((_, a) => a !== i) })

  const pause = async () => { setMenu(false); await save({ ...s, elapsedMs: elapsed(s, Date.now()), runningSince: null }) }
  const finish = async () => { setMenu(false); await actions.saveSession(null); if (done) onFinish?.(s.date) }
  const remove = async () => {
    if (!confirm("Delete this workout? Sets you've ticked will be removed. This can't be undone.")) return
    const ids = new Set(s.items.flatMap((it) => it.sets.filter((x) => x.done).map((x) => x.id)))
    const w = dayWorkout()
    if (w) {
      const rest = w.sets.filter((x) => !ids.has(x.id))
      await (rest.length ? actions.saveWorkout({ ...w, sets: rest }) : actions.deleteWorkout(w.id))
    }
    setMenu(false)
    await actions.saveSession(null)
  }

  return (
    <motion.div className="wm" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
      <header className="wm-head">
        <div>
          <div className="lb">{s.name || 'Workout'} · {done} of {total} sets</div>
          <div className="num wm-timer" role="timer" aria-label="Workout time">{clock(elapsed(s, Date.now()))}</div>
        </div>
        <button type="button" className="icon-btn glass" aria-label="Exit workout" onClick={() => setMenu(true)}><IconX size={18} /></button>
      </header>
      <div className="wm-body">
        {!s.items.length && <p className="empty">Add your first exercise to get going.</p>}
        {s.items.map((it, i) => {
          const ex = exOf(it.exerciseId)
          if (!ex) return null
          const weighted = ex.type === 'weighted'
          const repsWord = ex.type === 'timed' ? 'seconds' : 'reps'
          return (
            <Glass key={`${it.exerciseId}-${i}`}>
              <div className="row">
                <h2 style={{ fontSize: 16, fontWeight: 500 }}>{ex.name}</h2>
                <div className="row" style={{ gap: 4 }}>
                  {guideIdFor(ex) && <button type="button" className="icon-btn" aria-label={`How to do ${ex.name}`} onClick={() => setGuide(ex)}><IconBook2 size={16} /></button>}
                  {!it.sets.some((x) => x.done) && <button type="button" className="icon-btn" aria-label={`Remove ${ex.name}`} onClick={() => removeExercise(i)}><IconTrash size={16} /></button>}
                </div>
              </div>
              {ex.addBodyweight && bw != null && <div className="lb">Weight includes your {kg(bw, u)} bodyweight</div>}
              <div className="set-head"><span>Set</span>{weighted ? <><span>{u}</span><span>{repsWord}</span></> : <span style={{ gridColumn: '2 / 4' }}>{repsWord}</span>}<span /></div>
              {it.sets.map((x, j) => {
                const name = `${ex.name} set ${j + 1}`
                return (
                  <div key={x.id}>
                    <div className={`set-line${x.done ? ' done' : ''}`}>
                      <button type="button" className="set-num" aria-label={`Mark ${name} as warm-up`} aria-pressed={x.warmup} disabled={x.done}
                        onClick={() => save(mapSet(i, j, (y) => ({ ...y, warmup: !y.warmup })))}>{x.warmup ? 'W' : j + 1}</button>
                      {weighted && <input aria-label={`${name} weight (${u})`} type="number" inputMode="decimal" min={0} step={0.5} disabled={x.done}
                        value={inputWeight(x.kg, u)} onChange={(e) => { const v = numOrNull(e.target.value); save(mapSet(i, j, (y) => ({ ...y, kg: v == null ? null : toKg(v, u) }))) }} />}
                      <input aria-label={`${name} ${repsWord}`} className={weighted ? undefined : 'single'} type="number" inputMode="numeric" min={1} step={1} disabled={x.done}
                        value={x.reps ?? ''} onChange={(e) => save(mapSet(i, j, (y) => ({ ...y, reps: numOrNull(e.target.value) })))} />
                      <motion.button type="button" className="tick" aria-label={`Complete ${name}`} aria-pressed={x.done} whileTap={{ scale: 0.88 }}
                        onClick={() => toggle(i, j, ex)}><IconCheck size={18} stroke={2.4} /></motion.button>
                    </div>
                    {errors[x.id] && <p className="set-err" role="alert">{errors[x.id]}</p>}
                  </div>
                )
              })}
              <button type="button" className="ghost-btn" aria-label={`Add set to ${ex.name}`} onClick={() => addSet(i)}><IconPlus size={15} />Add set</button>
            </Glass>
          )
        })}
        <motion.button type="button" className="pill glass" whileTap={{ scale: 0.96 }} onClick={() => setAdding(true)}><IconPlus size={16} />Add exercise</motion.button>
      </div>
      <AnimatePresence>
        {menu && (
          <Sheet key="menu" label="End workout?" onClose={() => setMenu(false)}>
            <p className="empty">{done ? `${done} ${done === 1 ? 'set' : 'sets'} done in ${clock(elapsed(s, Date.now()))}.` : 'No sets ticked yet.'} Unticked sets are dropped when you finish.</p>
            <div className="sheet-actions">
              <button type="button" className="btn-primary" onClick={finish}>Finish workout</button>
              <button type="button" className="btn-plain" onClick={pause}>Pause</button>
              <button type="button" className="btn-danger" onClick={remove}>Delete workout</button>
            </div>
          </Sheet>
        )}
        {adding && (
          <Sheet key="add" label="Add exercise" onClose={() => setAdding(false)}>
            <div className="pick-list">{data.exercises.map((e) => <button key={e.id} type="button" onClick={() => addExercise(e)}>{e.name}</button>)}</div>
          </Sheet>
        )}
        {guide && <GuideSheet key="guide" guideId={guideIdFor(guide)!} images={guide.images} onClose={() => setGuide(null)} />}
      </AnimatePresence>
    </motion.div>
  )
}
