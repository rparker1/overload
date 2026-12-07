import { IconBolt, IconCalendarWeek, IconClock, IconCloudUpload, IconCrown, IconFlame, IconStretching, IconSparkles, IconTrophy, IconWeight } from '@tabler/icons-react'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { loadGuides, type Guide } from '../data/guides'
import { fatigue } from '../domain/fatigue'
import { BodyMap } from '../ui/BodyMap'
import { useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { Gauge } from '../ui/Gauge'
import { Ring } from '../ui/Ring'
import { RollingNumber } from '../ui/RollingNumber'
import { TickBar } from '../ui/TickBar'
import { fadeRise } from '../ui/motion'
import { isoWeekStart, volume } from '../domain/xp'
import { Screen, daysBetween, greeting } from './common'
import { bestRank, headline, rankAll } from './rankings'
import type { Tab } from '../ui/Nav'

export function Home({ go }: { go: (t: Tab) => void }) {
  const { data, today, derived } = useStore()
  const { level, xp } = derived
  const week = isoWeekStart(today)
  const thisWeek = data.workouts.filter((w) => isoWeekStart(w.date) === week && w.sets.some((s) => s.done && !s.warmup))
  const weekXp = xp.events.filter((e) => isoWeekStart(e.date) === week).reduce((t, e) => t + e.xp, 0)
  const target = data.profile?.weeklyTarget ?? 3
  const best = bestRank(rankAll(data, derived.metricsByExercise, today))
  const last = data.profile?.lastBackup
  const backupAge = last ? daysBetween(last, today) : null
  const nudge = data.workouts.length > 0 && (backupAge == null || backupAge > 14)
  const [guides, setGuides] = useState<Guide[]>([])
  useEffect(() => { loadGuides().then(setGuides) }, [])
  const scores = useMemo(() => fatigue(data, guides, today), [data, guides, today])
  const worked = [...new Set([...scores].sort((a, b) => b[1] - a[1]).map(([r]) => REGION_NAMES[r] ?? r))].slice(0, 3)
  const trained = new Set(thisWeek.map((w) => w.date))
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(Date.parse(week) + i * 864e5).toISOString().slice(0, 10))
  const records = xp.events.filter((e) => e.kind === 'pr').slice(-3).reverse()
  const shortDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

  return (
    <Screen>
      <motion.div variants={fadeRise}><h1 className="h1">{greeting()}</h1></motion.div>
      <motion.div variants={fadeRise} className="hero">
        <Ring value={level.into / level.needed} size={168} stroke={7}>
          <div className="num hero-level"><RollingNumber value={level.level} /></div>
          <div className="hero-cap">LEVEL</div>
        </Ring>
        <motion.div className="pill glass float-a" animate={{ y: [0, -4, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
          <IconFlame size={15} className="or" />{thisWeek.length} {thisWeek.length === 1 ? 'workout' : 'workouts'}
        </motion.div>
        <motion.div className="pill glass float-b" animate={{ y: [0, 4, 0] }} transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}>
          <IconBolt size={15} className="or" />+{weekXp} XP
        </motion.div>
      </motion.div>
      <Glass>
        <div className="row"><span className="lb"><IconSparkles size={15} />Level {level.level} → {level.level + 1}</span>
          <span className="lb">{Math.round((level.into / level.needed) * 100)}%</span></div>
        <div style={{ margin: '10px 0 6px' }}><TickBar value={level.into / level.needed} /></div>
        <div className="row lb"><span>{level.into} / {level.needed} XP</span>
          <span data-testid="xp-total"><RollingNumber value={xp.total} /> XP total</span></div>
      </Glass>
      <div className="two">
        <Glass>
          <div className="lb"><IconClock size={15} />Sessions</div>
          <Gauge value={thisWeek.length / target} />
          <div className="num" style={{ fontSize: 24 }}>{thisWeek.length}<span className="u">/ {target} this week</span></div>
        </Glass>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Glass style={{ flex: 1 }}>
            <div className="lb"><IconWeight size={15} />Volume</div>
            <div className="num" style={{ fontSize: 24, marginTop: 6 }}><RollingNumber value={volume(data, thisWeek) / 1000} decimals={1} /><span className="u">t</span></div>
          </Glass>
          <Glass style={{ flex: 1 }} onClick={() => go('rank')}>
            <div className="lb"><IconTrophy size={15} />Best rank</div>
            {best ? (
              <>
                <div className="or" style={{ fontSize: 15, marginTop: 6 }}>
                  {best.result.status === 'percentile' ? headline(best.result) : best.result.status === 'band' ? best.result.label : ''}
                </div>
                <div className="lb">{best.exercise.name}</div>
              </>
            ) : <div className="lb" style={{ marginTop: 6 }}>None yet</div>}
          </Glass>
        </div>
      </div>
      <Glass>
        <div className="lb"><IconCalendarWeek size={15} />This week</div>
        <div className="week">
          {days.map((d) => {
            const name = new Date(d).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
            return (
              <div key={d} className={`day${trained.has(d) ? ' on' : ''}${d === today ? ' today' : ''}`} aria-label={`${name}, ${trained.has(d) ? 'trained' : 'rest'}`}>
                <span className="day-dot" />{name[0]}
              </div>
            )
          })}
        </div>
      </Glass>
      <Glass>
        <div className="lb"><IconStretching size={15} />Muscle fatigue</div>
        <BodyMap scores={scores} />
        <div className="heat-legend"><span>Fresh</span><i /><span>Worked</span></div>
        <p className="empty" style={{ marginTop: 6 }}>{worked.length ? `Most worked: ${worked.join(', ')}` : 'All fresh. Nothing logged in the last 7 days.'}</p>
      </Glass>
      <Glass onClick={() => go('progress')}>
        <div className="lb" style={{ marginBottom: 4 }}><IconCrown size={15} />Recent records</div>
        {records.length ? records.map((r, i) => (
          <div key={i} className="list-row"><span>{r.label.replace(/ record$/, '')}</span><span className="lb">{shortDate(r.date)} · <span className="or">+{r.xp} XP</span></span></div>
        )) : <p className="empty">Beat a previous best to set your first record.</p>}
      </Glass>
      {nudge && (
        <Glass onClick={() => go('settings')}>
          <div className="row"><span className="lb"><IconCloudUpload size={15} />{backupAge == null ? 'Not backed up yet' : `Last backup ${backupAge} days ago`}</span>
            <span className="or" style={{ fontSize: 13 }}>Back up</span></div>
        </Glass>
      )}
    </Screen>
  )
}

const REGION_NAMES: Record<string, string> = {
  chest: 'Chest', 'front-deltoids': 'Front delts', 'back-deltoids': 'Rear delts', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms',
  abs: 'Abs', obliques: 'Obliques', trapezius: 'Traps', 'upper-back': 'Lats', 'lower-back': 'Lower back', gluteal: 'Glutes',
  quadriceps: 'Quads', hamstring: 'Hamstrings', calves: 'Calves', 'left-soleus': 'Calves', 'right-soleus': 'Calves', adductor: 'Adductors', abductors: 'Abductors',
}
