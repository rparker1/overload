import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconBook2, IconChartLine, IconCheck, IconHourglass, IconPlayerPlayFilled, IconPlus, IconSparkles, IconTrash, IconX } from '@tabler/icons-react'
import { guideIdFor } from '../data/guides'
import { elapsed, startSession, tickToWorkSet } from '../domain/schedule'
import { bodyweightOn, sessionMetric } from '../domain/strength'
import { distUnit, fmtDuration, fmtPace, fromMetres, inputWeight, parseDuration, toKg, toMetres, unitOf } from '../domain/units'
import { addRest, pauseSession, pauseTimer, restLeft, restOverMs, resumeTimer, startRest, startTimer, timerDone, timerOverMs, timerSeconds } from '../domain/timer'
import { restFor } from '../domain/rest'
import { nextAim } from '../domain/suggest'
import { routineDiff, routineItems } from '../domain/routine-sync'
import { RoutineOffer, type Offer } from './RoutineOffer'
import { SetTimer, beep, primeAudio } from '../ui/SetTimer'
import { FRESH_MS, TimeUp, buzz, type Flash } from '../ui/TimeUp'
import type { Exercise, Session, SessionSet, Workout } from '../domain/types'
import { newId, useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { GuideSheet } from '../ui/GuideSheet'
import { ExercisePicker } from '../ui/ExercisePicker'
import { spring } from '../ui/motion'
import '../ui/workout.css'
import { clock, kg } from './common'
import { ExerciseHistory } from './ExerciseHistory'

import { Sheet } from '../ui/Sheet'
export { Sheet }

const numOrNull = (v: string) => (v === '' ? null : Number(v))
const REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300]

/** Full-screen focus mode for the workout in progress. Renders nothing unless a session is running. */
export function WorkoutMode({ onXp, onFinish }: { onXp?: (xp: number, pr: string | null) => void; onFinish?: (date: string) => void }) {
  const { data, session, actions } = useStore()
  const [, tick] = useState(0)
  const [menu, setMenu] = useState(false)
  const [offer, setOffer] = useState<Offer | null>(null)
  const [adding, setAdding] = useState(false)
  const [guide, setGuide] = useState<Exercise | null>(null)
  const [history, setHistory] = useState<Exercise | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [drafts, setDrafts] = useState<Record<string, string>>({}) // time fields while being typed, e.g. '25:'
  const onRender = useRef<() => void>(undefined)
  const firing = useRef<string | null>(null) // the timer being logged, so it is only logged once
  const resting = useRef<string | null>(null) // the rest that has beeped, so it only beeps once
  const [flash, setFlash] = useState<Flash | null>(null)
  const clearFlash = useCallback(() => setFlash(null), [])
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id) }, [])
  useEffect(() => onRender.current?.())
  const timing = !!session?.timer && session.runningSince != null
  useEffect(() => {
    if (!timing) return
    let lock: { release: () => Promise<void> } | undefined
    ;(navigator as { wakeLock?: { request: (t: 'screen') => Promise<typeof lock> } }).wakeLock?.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { void lock?.release().catch(() => {}) }
  }, [timing])
  if (!session || session.runningSince == null) return null

  const s = session
  const exOf = (id: string) => data.exercises.find((e) => e.id === id)
  const bw = bodyweightOn(data.profile, s.date)
  const u = unitOf(data.profile)
  const save = (next: Session) => actions.saveSession(next)
  const mapSet = (i: number, j: number, f: (x: SessionSet) => SessionSet, base: Session = s): Session =>
    ({ ...base, items: base.items.map((it, a) => (a !== i ? it : { ...it, sets: it.sets.map((x, b) => (b !== j ? x : f(x))) })) })
  const dayWorkout = () => data.workouts.find((w) => w.date === s.date)
  const done = s.items.reduce((t, it) => t + it.sets.filter((x) => x.done).length, 0)
  const total = s.items.reduce((t, it) => t + it.sets.length, 0)

  /** Ticks or un-ticks a set and returns the session it saved. Ticking by hand also ends that set's timer. */
  const toggle = async (i: number, j: number, ex: Exercise, from: Session = s): Promise<Session> => {
    const set = from.items[i].sets[j]
    const base = from.timer?.setId === set.id ? { ...from, timer: undefined } : from
    const w = dayWorkout()
    if (set.done) {
      const rest = (w?.sets ?? []).filter((x) => x.id !== set.id)
      if (w) await (rest.length ? actions.saveWorkout({ ...w, sets: rest }) : actions.deleteWorkout(w.id))
      const n = mapSet(i, j, (x) => ({ ...x, done: false }), base)
      await save(n)
      return n
    }
    const ws = tickToWorkSet(set, ex, bw)
    if (!ws) {
      const below = ex.addBodyweight && bw != null && set.kg != null && set.kg < bw
      setErrors((e) => ({ ...e, [set.id]: below ? `At least your ${kg(bw, u)} bodyweight` : ex.type === 'distance' ? 'Enter the distance and time first' : 'Enter the weight and reps first' }))
      return from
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
    let n = mapSet(i, j, (x) => ({ ...x, done: true }), base)
    if (!ws.warmup) {
      // live progression: sets still at their old aim (or blank) follow how this one went; ones the user edited stay
      const live = nextAim(ex, { kg: set.kg, reps: set.reps! }, u, bw)
      // "Same again" reads as "same as last time", so on an exercise's first outing the next sets are filled in quietly
      const firstTime = !history.some((h) => h.sets.some((x) => x.exerciseId === ex.id && x.done && !x.warmup))
      const aim = live && firstTime && live.note === 'Same again' ? { ...live, note: '' } : live
      const untouched = (x: SessionSet) => (x.aim ? x.kg === x.aim.kg && x.reps === x.aim.reps : x.reps == null)
      if (aim) n = { ...n, items: n.items.map((it, a) => (a !== i ? it : { ...it, sets: it.sets.map((x, b) => (b > j && !x.done && !x.warmup && untouched(x) ? { ...x, kg: aim.kg ?? x.kg, reps: aim.reps, aim } : x)) })) }
      const secs = restFor(ex)
      resting.current = null
      n = { ...n, rest: secs > 0 ? startRest(set.id, secs, Date.now()) : undefined }
    }
    await save(n)
    if (!ws.warmup) onXp?.(w?.sets.some((x) => x.done && !x.warmup) ? 10 : 35, pr) // first working set of the day also earns the workout XP
    return n
  }

  const addSet = (i: number) => {
    const last = s.items[i].sets[s.items[i].sets.length - 1]
    save({ ...s, items: s.items.map((it, a) => (a !== i ? it : { ...it, sets: [...it.sets, { id: newId(), kg: last?.kg ?? null, reps: last?.reps ?? null, warmup: false, done: false }] })) })
  }
  const addExercise = (ex: Exercise) => {
    // a built-in picked just now isn't in this render's data yet
    const d = data.exercises.some((e) => e.id === ex.id) ? data : { ...data, exercises: [...data.exercises, ex] }
    const item = startSession({ date: s.date, name: '', items: [{ exerciseId: ex.id, sets: ex.type === 'distance' ? 1 : 3 }] }, d, Date.now()).items[0]
    save({ ...s, items: [...s.items, item] })
    setAdding(false)
  }
  const removeExercise = (i: number) => save({ ...s, items: s.items.filter((_, a) => a !== i) })

  const pause = async () => { setMenu(false); await save(pauseSession(s, Date.now())) }

  // set timer
  const where = (setId: string) => { for (const [i, it] of s.items.entries()) { const j = it.sets.findIndex((x) => x.id === setId); if (j >= 0) return [i, j] as const } return null }
  const startFor = async (i: number, j: number) => {
    primeAudio()
    firing.current = null
    const set = s.items[i].sets[j], ex = exOf(s.items[i].exerciseId)
    // only one timer runs: the one already going is logged first
    const base = s.timer && s.timer.setId !== set.id ? await stopTimer(timerSeconds(s.timer, Date.now())) : s
    await save({ ...base, rest: undefined, timer: startTimer(set.id, ex?.type === 'timed' && set.reps ? set.reps : null, Date.now()) })
  }
  /** Ends the timer: time sets are logged and ticked; distance sets get the time filled in and wait for the distance. Returns the session saved. */
  const stopTimer = async (secs: number): Promise<Session> => {
    const at = s.timer && where(s.timer.setId)
    const cleared = { ...s, timer: undefined }
    if (!at || s.items[at[0]].sets[at[1]].done) { await save(cleared); return cleared }
    const [i, j] = at, ex = exOf(s.items[i].exerciseId)!
    const base = mapSet(i, j, (x) => ({ ...x, reps: Math.max(1, secs) }), cleared)
    setDrafts(({ [s.items[i].sets[j].id]: _, ...d }) => d)
    await save(base)
    if (ex.type === 'distance') {
      (document.querySelector(`[aria-label="${ex.name} set ${j + 1} distance (${distUnit(u)})"]`) as HTMLElement | null)?.focus()
      return base
    }
    return toggle(i, j, ex, base)
  }
  onRender.current = () => {
    const now = Date.now()
    // flash only for a timer that ended just now, not one that ran out while the app was closed
    const alert = (title: string, sub: string) => { beep(); buzz(); setFlash({ id: now, title, sub }) }
    if (s.timer && timerDone(s.timer, now) && firing.current !== s.timer.setId) {
      firing.current = s.timer.setId
      const at = where(s.timer.setId)
      if (timerOverMs(s.timer, now) < FRESH_MS) alert("Time's up", at ? `${exOf(s.items[at[0]].exerciseId)?.name ?? 'Set'} set ${at[1] + 1} done` : 'Set done')
      void stopTimer(s.timer.target!)
    } else if (s.rest && restLeft(s.rest, now) === 0 && resting.current !== s.rest.setId) {
      resting.current = s.rest.setId
      if (restOverMs(s.rest, now) < FRESH_MS) alert('Rest over', 'Next set')
      void save({ ...s, rest: undefined })
    }
  }
  const end = async () => {
    setOffer(null)
    const w = dayWorkout()
    if (w && done) {
      // a second session the same day widens the span and adds its time
      const now = Date.now()
      await actions.saveWorkout({ ...w, startedAt: Math.min(w.startedAt ?? s.startedAt, s.startedAt), finishedAt: Math.max(w.finishedAt ?? now, now), activeMs: (w.activeMs ?? 0) + elapsed(s, now) })
    }
    await actions.saveSession(null)
    if (done) onFinish?.(s.date)
  }
  /** Before ending, offers to save the workout as a routine, or to update the routine it came from if it went differently. */
  const finish = async () => {
    setMenu(false)
    const routine = s.routineId ? data.routines?.find((r) => r.id === s.routineId) : undefined
    if (done && routine) {
      const { items, changes } = routineDiff(routine, s, data.exercises)
      if (changes.length) return setOffer({ kind: 'update', routine, items, changes })
    } else if (done) {
      return setOffer({ kind: 'save', items: routineItems(s, data.exercises) })
    }
    await end()
  }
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
          const timed = ex.type === 'timed' || ex.type === 'distance'
          const timerHere = s.timer && it.sets.find((x) => x.id === s.timer!.setId)
          return (
            <Glass key={`${it.exerciseId}-${i}`}>
              <div className="row">
                <h2 style={{ fontSize: 16, fontWeight: 500 }}>{ex.name}</h2>
                <div className="row" style={{ gap: 4 }}>
                  <label className="rest-pick"><IconHourglass size={14} aria-hidden />
                    <select aria-label={`${ex.name} rest`} value={restFor(ex)} onChange={(e) => actions.saveExercise({ ...ex, restSeconds: Number(e.target.value) })}>
                      {[...new Set([...REST_CHOICES, restFor(ex)])].sort((a, b) => a - b).map((v) => <option key={v} value={v}>{v ? fmtDuration(v) : 'No rest'}</option>)}
                    </select>
                    <span aria-hidden="true">{restFor(ex) ? fmtDuration(restFor(ex)) : 'No rest'}</span>
                  </label>
                  <button type="button" className="icon-btn" aria-label={`${ex.name} history`} onClick={() => setHistory(ex)}><IconChartLine size={16} /></button>
                  {guideIdFor(ex) && <button type="button" className="icon-btn" aria-label={`How to do ${ex.name}`} onClick={() => setGuide(ex)}><IconBook2 size={16} /></button>}
                  {!it.sets.some((x) => x.done) && <button type="button" className="icon-btn" aria-label={`Remove ${ex.name}`} onClick={() => removeExercise(i)}><IconTrash size={16} /></button>}
                </div>
              </div>
              {ex.addBodyweight && bw != null && <div className="lb">Weight includes your {kg(bw, u)} bodyweight</div>}
              {(() => { const note = it.sets.find((y) => !y.done && !y.warmup)?.aim?.note; return note ? <p key={note} className="aim-pill"><IconSparkles size={14} aria-hidden />{note}</p> : null /* key: the sheen replays when the suggestion changes */ })()}
              {timerHere && s.timer && <SetTimer t={s.timer} now={Date.now()} name={`${ex.name} set ${it.sets.indexOf(timerHere) + 1}`}
                onPause={() => save({ ...s, timer: pauseTimer(s.timer!, Date.now()) })} onResume={() => save({ ...s, timer: resumeTimer(s.timer!, Date.now()) })}
                onStop={() => stopTimer(timerSeconds(s.timer!, Date.now()))} />}
              <div className={`set-head${timed ? ' timed' : ''}`}><span>Set</span>
                {weighted ? <><span>{u}</span><span>{repsWord}</span></>
                  : ex.type === 'distance' ? <><span>{distUnit(u)}</span><span>time</span></>
                  : <span style={{ gridColumn: '2 / 4' }}>{repsWord}</span>}
                {timed && <span />}<span /></div>
              {it.sets.map((x, j) => {
                const name = `${ex.name} set ${j + 1}`
                return (
                  <div key={x.id} className="set-wrap">
                    <div className={`set-line${x.done ? ' done' : ''}${timed ? ' timed' : ''}`}>
                      <button type="button" className="set-num" aria-label={`Mark ${name} as warm-up`} aria-pressed={x.warmup} disabled={x.done}
                        onClick={() => save(mapSet(i, j, (y) => ({ ...y, warmup: !y.warmup })))}>{x.warmup ? 'W' : j + 1}</button>
                      {weighted && <input aria-label={`${name} weight (${u})`} type="number" inputMode="decimal" min={0} step={0.5} disabled={x.done}
                        value={inputWeight(x.kg, u)} onChange={(e) => { const v = numOrNull(e.target.value); save(mapSet(i, j, (y) => ({ ...y, kg: v == null ? null : toKg(v, u) }))) }} />}
                      {ex.type === 'distance' ? (
                        <>
                          <input aria-label={`${name} distance (${distUnit(u)})`} type="number" inputMode="decimal" min={0} step={0.01} disabled={x.done}
                            value={x.metres != null ? Math.round(fromMetres(x.metres, u) * 100) / 100 : ''}
                            onChange={(e) => { const v = numOrNull(e.target.value); save(mapSet(i, j, (y) => ({ ...y, metres: v == null ? null : Math.round(toMetres(v, u)) }))) }} />
                          <input aria-label={`${name} time`} placeholder="mm:ss" disabled={x.done}
                            value={drafts[x.id] ?? (x.reps != null ? fmtDuration(x.reps) : '')}
                            onChange={(e) => { const t = e.target.value; setDrafts((d) => ({ ...d, [x.id]: t })); const v = parseDuration(t); if (v != null || t === '') save(mapSet(i, j, (y) => ({ ...y, reps: v }))) }} />
                        </>
                      ) : (
                        <input aria-label={`${name} ${repsWord}`} className={weighted ? undefined : 'single'} type="number" inputMode="numeric" min={1} step={1} disabled={x.done}
                          value={x.reps ?? ''} onChange={(e) => save(mapSet(i, j, (y) => ({ ...y, reps: numOrNull(e.target.value) })))} />
                      )}
                      {timed && (x.done || s.timer?.setId === x.id ? <span />
                        : <button type="button" className="play" aria-label={`Start timer for ${name}`} onClick={() => startFor(i, j)}><IconPlayerPlayFilled size={14} /></button>)}
                      <motion.button type="button" className="tick" aria-label={`Complete ${name}`} aria-pressed={x.done} whileTap={{ scale: 0.88 }}
                        onClick={() => toggle(i, j, ex)}><IconCheck size={18} stroke={2.4} /></motion.button>
                    </div>
                    {ex.type === 'distance' && x.metres && x.reps ? <p className="pace-line">{fmtPace(x.reps, x.metres, u)}</p> : null}
                    {errors[x.id] && <p className="set-err" role="alert">{errors[x.id]}</p>}
                  </div>
                )
              })}
              <button type="button" className="ghost-btn" aria-label={`Add set to ${ex.name}`} onClick={() => addSet(i)}><IconPlus size={15} />Add set</button>
            </Glass>
          )
        })}
        <motion.button type="button" className="pill glass" whileTap={{ scale: 0.96 }} onClick={() => setAdding(true)}><IconPlus size={16} />Add an exercise</motion.button>
      </div>
      {s.rest && (
        <div className="rest-bar glass">
          <div className="rest-fill" style={{ transform: `scaleX(${restLeft(s.rest, Date.now()) / s.rest.target})` }} />
          <span className="lb">Rest</span>
          <span className="num" role="timer" aria-label="Rest timer">{fmtDuration(restLeft(s.rest, Date.now()))}</span>
          <button type="button" className="btn-plain" aria-label="Add 30 seconds" onClick={() => save({ ...s, rest: addRest(s.rest!, 30) })}>+30 s</button>
          <button type="button" className="btn-plain" aria-label="Skip rest" onClick={() => save({ ...s, rest: undefined })}>Skip</button>
        </div>
      )}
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
        {adding && <ExercisePicker key="add" mode="single" onClose={() => setAdding(false)} onPick={([ex]) => addExercise(ex)} />}
        {history && <ExerciseHistory key="history" ex={history} before={s.date} onClose={() => setHistory(null)} />}
        {offer && <RoutineOffer key="offer" offer={offer} sessionName={s.name} exercises={data.exercises} unit={u} onClose={() => setOffer(null)} onSkip={end}
          onSave={async (r) => { await actions.saveRoutine(r); await end() }} />}
        {guide && <GuideSheet key="guide" guideId={guideIdFor(guide)!} images={guide.images} onClose={() => setGuide(null)} />}
      </AnimatePresence>
      <TimeUp flash={flash} onDone={clearFlash} />
    </motion.div>
  )
}
