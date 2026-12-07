import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { IconBarbell, IconBook2, IconCheck, IconTrendingUp, IconX } from '@tabler/icons-react'
import { guideIdFor } from '../data/guides'
import { GuideSheet } from '../ui/GuideSheet'
import { newId, useStore } from '../state/store'
import { bodyweightOn, sessionMetric } from '../domain/strength'
import { totalToAdded } from '../domain/body'
import { suggestNext } from '../domain/suggest'
import type { Exercise, WorkSet, Workout } from '../domain/types'
import { Glass } from '../ui/Glass'
import { spring } from '../ui/motion'
import { Screen, kg } from './common'

/** `bw` turns a bodyweight exercise's added weight into the total moved. */
export function setLabel(s: WorkSet, ex: Exercise, bw: number | null = null) {
  if (ex.type === 'timed') return `${s.seconds ?? 0} s`
  if (ex.type === 'bodyweight-reps') return `${s.reps} reps`
  if (ex.addBodyweight) return `${bw != null ? kg(bw + s.kg) : `BW + ${kg(s.kg)}`} × ${s.reps}`
  return `${kg(s.kg)} × ${s.reps}`
}

export function Log({ onXp }: { onXp?: (xp: number, pr: string | null) => void }) {
  const { data, today, actions } = useStore()
  const [exId, setExId] = useState(data.exercises[0]?.id ?? '')
  const ex = data.exercises.find((e) => e.id === exId) ?? data.exercises[0]
  const todays = data.workouts.find((w) => w.date === today)
  const history = useMemo(() => data.workouts.filter((w) => w.date < today).sort((a, b) => b.date.localeCompare(a.date)), [data.workouts, today])
  const suggestion = ex ? suggestNext(ex, history) : null
  // pull-ups and dips: the box holds total weight; only the added part is stored
  const bw = ex?.addBodyweight ? bodyweightOn(data.profile, today) : null
  const shown = (added: number) => (bw != null ? Number((bw + added).toFixed(2)) : added)
  const [weight, setWeight] = useState('')
  const [reps, setReps] = useState('')
  const [warmup, setWarmup] = useState(false)
  const chips = useRef<HTMLDivElement>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  useEffect(() => { chips.current?.querySelector('.chip.on')?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }, [exId])

  useEffect(() => {
    setWeight(suggestion?.kg != null ? String(shown(suggestion.kg)) : bw != null ? String(bw) : '')
    setReps(suggestion?.targetReps != null ? String(suggestion.targetReps) : suggestion?.targetSeconds != null ? String(suggestion.targetSeconds) : '')
    setWarmup(false)
    // only when the exercise changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exId])

  if (!ex) return <Screen><p className="empty">Add an exercise in Settings to start logging.</p></Screen>
  const timed = ex.type === 'timed'
  const needsWeight = ex.type === 'weighted'
  const w = Number(weight || 0)
  const added = bw != null ? totalToAdded(w, bw) : w
  const r = Number(reps)
  const valid = (!needsWeight || (weight !== '' && added != null && w >= 0 && w <= 1000)) && Number.isInteger(r) && r >= 1 && r <= (timed ? 3600 : 200)
  const sets = todays?.sets.filter((s) => s.exerciseId === ex.id) ?? []
  const idx = data.exercises.findIndex((e) => e.id === ex.id)
  const swipe = (dx: number, dy: number) => { // swipe the card sideways to move between exercises
    const next = data.exercises[idx + (dx < 0 ? 1 : -1)]
    if (next && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) setExId(next.id)
  }

  const log = async () => {
    if (!valid) return
    const set: WorkSet = { id: newId(), exerciseId: ex.id, kg: needsWeight ? added! : 0, reps: timed ? 0 : r, ...(timed ? { seconds: r } : {}), done: true, warmup }
    const workout: Workout = todays ? { ...todays, sets: [...todays.sets, set] } : { id: newId(), date: today, sets: [set] }
    const prior = Math.max(-Infinity, ...history.map((h) => sessionMetric(h, ex, data.profile) ?? -Infinity))
    const before = (todays && sessionMetric(todays, ex, data.profile)) ?? -Infinity
    const now = sessionMetric(workout, ex, data.profile)
    // computeXp pays one PR per exercise per session, so only the first set past the old best reports it
    const pr = !warmup && Number.isFinite(prior) && now != null && now > prior && before <= prior ? ex.name : null
    await actions.saveWorkout(workout)
    if (!warmup) onXp?.(todays?.sets.some((x) => x.done && !x.warmup) ? 10 : 35, pr) // first working set of the day also earns the workout XP
  }

  const remove = async (id: string) => {
    if (!todays) return
    const rest = todays.sets.filter((s) => s.id !== id)
    if (rest.length) await actions.saveWorkout({ ...todays, sets: rest })
    else await actions.deleteWorkout(todays.id)
  }

  return (
    <Screen>
      <motion.div className="row" variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}>
        <div><div className="lb">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1 className="h1">Today</h1></div>
      </motion.div>
      <motion.div ref={chips} className="chips" variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}>
        {data.exercises.map((e) => (
          <motion.button key={e.id} type="button" className={e.id === ex.id ? 'chip on' : 'chip'} whileTap={{ scale: 0.92 }} onClick={() => setExId(e.id)}>{e.name}</motion.button>
        ))}
      </motion.div>
      <Glass key={ex.id} style={{ touchAction: 'pan-y' }} onPanEnd={(_, i) => swipe(i.offset.x, i.offset.y)}>
        <div className="row">
          <div className="lb"><IconBarbell size={15} />{ex.name}</div>
          {guideIdFor(ex) && <button type="button" className="icon-btn guide-btn" aria-label={`How to do ${ex.name}`} onClick={() => setGuideOpen(true)}><IconBook2 size={16} /></button>}
        </div>
        {suggestion ? (
          <>
            <div className="lb" style={{ marginTop: 10 }}>Suggested today</div>
            <div className="num" style={{ fontSize: 28 }}>
              {suggestion.kg != null && <>{bw == null && ex.addBodyweight ? 'BW + ' : ''}{shown(Number(suggestion.kg.toFixed(2)))}<span className="u">kg</span> </>}
              <span style={{ fontSize: 16, color: 'var(--muted)' }}>
                {suggestion.targetSeconds != null ? `${suggestion.targetSeconds} s` : suggestion.kg != null ? `× ${ex.repMin}–${ex.repMax}` : `${suggestion.targetReps} reps`}
              </span>
            </div>
            <div className="or row" style={{ justifyContent: 'flex-start', fontSize: 12, marginTop: 6 }}><IconTrendingUp size={14} />{suggestion.reason}</div>
          </>
        ) : <p className="empty" style={{ marginTop: 8 }}>First time logging this. Pick a weight you can do cleanly for {needsWeight ? `${ex.repMin}–${ex.repMax} reps` : 'a solid set'}.</p>}
      </Glass>
      <Glass>
        <div className={needsWeight ? 'two' : ''}>
          {needsWeight && (
            <div className="field"><label htmlFor="w" className="lb">{ex.addBodyweight && bw == null ? 'Added weight (kg)' : 'Weight (kg)'}</label>
              <input id="w" type="number" inputMode="decimal" min={bw ?? 0} step={0.5} value={weight} onChange={(e) => setWeight(e.target.value)} aria-describedby={bw != null ? 'w-hint' : undefined} />
              {bw != null && <span id="w-hint" className={`lb${weight !== '' && added == null ? ' or' : ''}`} style={{ marginTop: 4 }}>{weight !== '' && added == null ? `At least your ${kg(bw)} bodyweight` : `Includes your ${kg(bw)} bodyweight`}</span>}</div>
          )}
          <div className="field"><label htmlFor="r" className="lb">{timed ? 'Seconds' : 'Reps'}</label>
            <input id="r" type="number" inputMode="numeric" min={1} step={1} value={reps} onChange={(e) => setReps(e.target.value)} /></div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <motion.button type="button" className={warmup ? 'chip on' : 'chip'} whileTap={{ scale: 0.92 }} aria-pressed={warmup} onClick={() => setWarmup(!warmup)}>Warm-up</motion.button>
          <motion.button type="button" className="btn-primary" style={{ width: 'auto', flex: 1, opacity: valid ? 1 : 0.4 }} whileTap={{ scale: 0.95 }} onClick={log}>Log set</motion.button>
        </div>
      </Glass>
      {sets.length > 0 && (
        <Glass style={{ padding: 6 }}>
          <AnimatePresence initial={false}>
            {sets.map((s, i) => (
              <motion.div key={s.id} layout className={`set-row${s.warmup ? ' warm' : ''}`}
                initial={{ opacity: 0, y: -10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={spring}>
                <span className="set-n">{s.warmup ? 'W' : sets.filter((x, j) => j <= i && !x.warmup).length}</span>
                <span className="num">{setLabel(s, ex, bw)}</span>
                <motion.span className={s.warmup ? 'set-ck' : 'set-ck on'} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }}>
                  <IconCheck size={14} stroke={2.4} />
                </motion.span>
                <button type="button" className="icon-btn" aria-label={`Delete set ${i + 1}`} onClick={() => remove(s.id)}><IconX size={16} /></button>
              </motion.div>
            ))}
          </AnimatePresence>
        </Glass>
      )}
      <AnimatePresence>{guideOpen && guideIdFor(ex) && <GuideSheet guideId={guideIdFor(ex)!} onClose={() => setGuideOpen(false)} />}</AnimatePresence>
    </Screen>
  )
}
