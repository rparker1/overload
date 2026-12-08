import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { IconArrowRight, IconGenderFemale, IconGenderMale } from '@tabler/icons-react'
import { useStore, todayLocal } from '../state/store'
import { Glass } from '../ui/Glass'
import { spring } from '../ui/motion'
import type { Sex, TrackKey, WeightUnit } from '../domain/types'
import { toKg } from '../domain/units'
import { UnitSwitch } from '../ui/UnitSwitch'
import { HEIGHT_RANGE } from '../domain/body'
import { TrackPicker } from '../ui/TrackPicker'
import { WelcomeIntro } from './WelcomeIntro'
import { INTRO_SEEN } from '../state/auth'
import { DateWheel } from '../ui/DateWheel'

type Step = 'intro' | 'sex' | 'dob' | 'bw' | 'track'
const ORDER: Step[] = ['intro', 'sex', 'dob', 'bw', 'track']
const STEPS = ORDER.length - 1

export function Welcome() {
  const { actions } = useStore()
  // the intro already played before sign-in
  const [step, setStep] = useState<Step>(() => localStorage.getItem(INTRO_SEEN) === '1' ? 'sex' : 'intro')
  const [sex, setSex] = useState<Sex | null>(null)
  const [dob, setDob] = useState(`${new Date().getFullYear() - 30}-01-01`)
  const [bw, setBw] = useState('')
  const dobOk = /^\d{4}-\d{2}-\d{2}$/.test(dob) && dob < todayLocal() && dob > '1900-01-01'
  const [unit, setUnit] = useState<WeightUnit>('kg')
  const bwNum = bw === '' ? NaN : toKg(Number(bw), unit)
  const bwOk = bwNum >= 25 && bwNum <= 350
  const [track, setTrack] = useState<TrackKey[]>([])
  const [height, setHeight] = useState('')
  const heightNum = Number(height)
  const heightOk = heightNum >= HEIGHT_RANGE.min && heightNum <= HEIGHT_RANGE.max
  const trackOk = !track.includes('bmi') || heightOk

  const finish = () => {
    if (!sex || !dobOk || !bwOk || !trackOk) return
    actions.saveProfile({ sex, dob, weeklyTarget: 3, bodyweights: [{ date: todayLocal(), kg: bwNum }], track, unit, ...(heightOk ? { heightCm: heightNum } : {}) })
  }

  if (step === 'intro') return <WelcomeIntro onStart={() => { localStorage.setItem(INTRO_SEEN, '1'); setStep('sex') }} />

  const n = ORDER.indexOf(step)
  return (
    <main className="screen welcome">
      <div className="steps">
        <div className="steps-track" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={n}>
          <motion.i initial={false} animate={{ scaleX: n / STEPS }} transition={{ type: 'spring', stiffness: 120, damping: 22 }} />
        </div>
        <span className="lb">Step {n} of {STEPS}</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} className="welcome-step"
          initial={{ opacity: 0, x: 40, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -40, scale: 0.96 }} transition={spring}>
          {step === 'sex' && (
            <>
              <h1 className="h1">Who's training?</h1>
              <p className="empty">Used only to pick the right comparison tables. Stays on this phone.</p>
              <div className="two">
                {(['male', 'female'] as const).map((s) => (
                  <motion.button key={s} type="button" className={`glass choice${sex === s ? ' glass-glow' : ''}`} whileTap={{ scale: 0.95 }}
                    onClick={() => { setSex(s); setStep('dob') }}>
                    {s === 'male' ? <IconGenderMale size={28} stroke={1.4} /> : <IconGenderFemale size={28} stroke={1.4} />}
                    <span>{s === 'male' ? 'Male' : 'Female'}</span>
                  </motion.button>
                ))}
              </div>
            </>
          )}
          {step === 'dob' && (
            <>
              <h1 className="h1">When were you born?</h1>
              <p className="empty">Age bands decide which norms you're compared with.</p>
              <DateWheel label="Date of birth" value={dob} onChange={setDob} />
              <motion.button type="button" className="btn-primary" whileTap={{ scale: 0.96 }} disabled={!dobOk} style={{ opacity: dobOk ? 1 : 0.4 }}
                onClick={() => dobOk && setStep('bw')}>Continue <IconArrowRight size={16} /></motion.button>
            </>
          )}
          {step === 'bw' && (
            <>
              <h1 className="h1">And your bodyweight?</h1>
              <p className="empty">Needed for pull-ups, dips and weight-class rankings. We'll track it over time.</p>
              <Glass className="field" initial={false}>
                <div className="row">
                  <label htmlFor="bw" className="lb">Bodyweight ({unit})</label>
                  <UnitSwitch value={unit} onChange={setUnit} />
                </div>
                <input id="bw" type="number" inputMode="decimal" step={0.1} value={bw} onChange={(e) => setBw(e.target.value)} />
              </Glass>
              <motion.button type="button" className="btn-primary" whileTap={{ scale: 0.96 }} disabled={!bwOk} style={{ opacity: bwOk ? 1 : 0.4 }}
                onClick={() => bwOk && setStep('track')}>Continue <IconArrowRight size={16} /></motion.button>
            </>
          )}
          {step === 'track' && (
            <>
              <h1 className="h1">What else do you want to track?</h1>
              <p className="empty">Bodyweight is always tracked. Pick only what you can measure. Change it any time in Settings.</p>
              <TrackPicker value={track} onChange={setTrack} />
              {track.includes('bmi') && (
                <Glass className="field" initial={false}>
                  <label htmlFor="height" className="lb">Height (cm)</label>
                  <input id="height" type="number" inputMode="decimal" min={HEIGHT_RANGE.min} max={HEIGHT_RANGE.max} step={0.5} value={height} onChange={(e) => setHeight(e.target.value)} />
                </Glass>
              )}
              <motion.button type="button" className="btn-primary" whileTap={{ scale: 0.96 }} disabled={!trackOk} style={{ opacity: trackOk ? 1 : 0.4 }}
                onClick={finish}>Start</motion.button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </main>
  )
}
