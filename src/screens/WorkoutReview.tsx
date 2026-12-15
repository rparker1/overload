import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { IconCrown, IconMedal, IconTarget } from '@tabler/icons-react'
import { workoutReview, type Milestone } from '../domain/achievements'
import type { Exercise, WeightUnit } from '../domain/types'
import { fmtDistance, fromKg, unitOf } from '../domain/units'
import { useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { useSparks } from '../ui/LevelUp'
import { Ring } from '../ui/Ring'
import { easeOutExpo, spring } from '../ui/motion'
import '../ui/workout.css'
import { WorkoutTimes, kg } from './common'

const metric = (ex: Exercise, v: number, u: WeightUnit) =>
  ex.type === 'distance' ? `${fmtDistance(v, u)} longest distance` : ex.type === 'bodyweight-reps' ? `${v} reps` : ex.type === 'timed' ? `${v} s` : `${Math.round(fromKg(v, u))} ${u} est. max`

const progress = (m: Milestone, u: WeightUnit) =>
  m.kind === 'kg' ? kg(m.best, u) : m.kind === 'bw' ? `${m.best.toFixed(2)} × bodyweight` : m.kind === 'reps' ? `${m.best} reps` : `${m.best} s`

/** Full-screen burst for milestones broken in this workout. Tap to continue. */
function MilestoneParty({ broken, onDone }: { broken: Milestone[]; onDone: () => void }) {
  const sparks = useSparks()
  return (
    <motion.div className="levelup" style={{ zIndex: 31 }} role="dialog" aria-modal="true" aria-label="Milestone reached" onClick={onDone}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div className="levelup-glow" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.2, ease: easeOutExpo }} />
      <div className="levelup-core">
        {sparks}
        <Ring value={1} size={200} stroke={6}>
          <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.5, type: 'spring', stiffness: 260, damping: 14 }}>
            <IconMedal size={84} stroke={1.2} className="or party-medal" />
          </motion.div>
        </Ring>
      </div>
      <motion.div className="levelup-title" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.6, ease: easeOutExpo }}>
        {broken.length === 1 ? 'Milestone' : `${broken.length} milestones`}
      </motion.div>
      <motion.ul className="party-list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>
        {broken.map((m) => <li key={m.id}><span className="lb">{m.exercise.name}</span> <span>{m.label}</span></li>)}
      </motion.ul>
      <motion.div className="lb" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }}>Tap to continue</motion.div>
    </motion.div>
  )
}

/** End-of-workout summary: personal bests, milestones broken, and ones within 5%. */
export function WorkoutReview({ date, onClose }: { date: string; onClose: () => void }) {
  const { data } = useStore()
  const u = unitOf(data.profile)
  const [r] = useState(() => workoutReview(data, date)) // frozen at finish so later edits don't reshuffle it
  const [w] = useState(() => data.workouts.find((x) => x.date === date))
  const [party, setParty] = useState(r.broken.length > 0)
  const nothing = !r.prs.length && !r.broken.length && !r.nearly.length
  return createPortal(
    <>
      <motion.div className="wm" style={{ zIndex: 30 }} role="dialog" aria-modal="true" aria-label="Workout review"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
        <header className="wm-head">
          <div>
            <div className="lb">{r.sets} {r.sets === 1 ? 'set' : 'sets'} logged</div>
            <h1 className="h1" style={{ fontSize: 26 }}>Workout done</h1>
          </div>
        </header>
        <div className="wm-body">
          {w && <Glass><WorkoutTimes w={w} /></Glass>}
          {r.prs.length > 0 && (
            <section aria-label="Personal bests">
              <div className="lb" style={{ marginBottom: 8 }}>Personal bests</div>
              <Glass glow style={{ padding: '6px 15px' }}>
                {r.prs.map((p) => (
                  <div key={p.exercise.id} className="rank-row row">
                    <span className="row" style={{ gap: 10 }}><IconCrown size={16} className="or" />{p.exercise.name}</span>
                    <span className="num" style={{ textAlign: 'right' }}>{metric(p.exercise, p.after, u)}<div className="rank-tag">was {metric(p.exercise, p.before, u)}</div></span>
                  </div>
                ))}
              </Glass>
            </section>
          )}
          {r.broken.length > 0 && (
            <section aria-label="Milestones broken">
              <div className="lb" style={{ marginBottom: 8 }}>Milestones broken</div>
              <Glass glow style={{ padding: '6px 15px' }}>
                {r.broken.map((m) => (
                  <div key={m.id} className="rank-row row">
                    <span className="row" style={{ gap: 10 }}><IconMedal size={16} className="or" />{m.label}</span>
                    <span className="lb">{m.exercise.name}</span>
                  </div>
                ))}
              </Glass>
            </section>
          )}
          {r.nearly.length > 0 && (
            <section aria-label="Nearly there">
              <div className="lb" style={{ marginBottom: 8 }}>Nearly there</div>
              <Glass style={{ padding: '6px 15px' }}>
                {r.nearly.map((m) => (
                  <div key={m.id} className="rank-row">
                    <div className="row">
                      <span className="row" style={{ gap: 10 }}><IconTarget size={16} />{m.label}</span>
                      <span className="lb">{m.exercise.name}</span>
                    </div>
                    <div className="rank-tag">Best today {progress(m, u)}</div>
                    <div className="mini-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: m.best / m.target }} transition={{ duration: 1, ease: easeOutExpo, delay: 0.3 }} /></div>
                  </div>
                ))}
              </Glass>
            </section>
          )}
          {nothing && <Glass><p className="empty">No records today. Every set still counts towards the next one.</p></Glass>}
          <button type="button" className="btn-primary" onClick={onClose}>Done</button>
        </div>
      </motion.div>
      <AnimatePresence>{party && <MilestoneParty key="party" broken={r.broken} onDone={() => setParty(false)} />}</AnimatePresence>
    </>,
    document.body,
  )
}
