import { motion } from 'motion/react'
import { IconCalendarCheck, IconChartBar } from '@tabler/icons-react'
import { useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { BandMeter } from '../ui/BandMeter'
import { Ring } from '../ui/Ring'
import { RollingNumber } from '../ui/RollingNumber'
import { easeOutExpo, fadeRise } from '../ui/motion'
import { Screen } from './common'
import { headline, overall, rankAll } from './rankings'

export function Rank() {
  const { data, today, derived } = useStore()
  const ranked = rankAll(data, derived.metricsByExercise, today)
  const rows = ranked.filter((r) => r.result.status === 'percentile' || r.result.status === 'band')
  const needsProfile = ranked.some((r) => r.result.status === 'needs-profile')
  const total = overall(ranked)

  return (
    <Screen>
      <motion.div variants={fadeRise}><h1 className="h1">Rank</h1></motion.div>
      <motion.div variants={fadeRise} className="rank-hero">
        <Ring value={total ? 1 - total.topPercent / 100 : 0} size={210} stroke={6}>
          {total ? (
            <>
              <div className="hero-cap">TOP</div>
              <div className="num rank-hero-num"><RollingNumber value={total.topPercent} /><span className="rank-hero-pct">%</span></div>
              <div className="hero-cap">OVERALL</div>
            </>
          ) : <div className="lb" style={{ maxWidth: 120 }}>Log squat, bench or deadlift to get ranked</div>}
        </Ring>
      </motion.div>
      {needsProfile && <Glass><p className="empty">Add your bodyweight in Settings to rank your lifts.</p></Glass>}
      {rows.length > 0 && (
        <Glass style={{ padding: '6px 15px' }}>
          {rows.map(({ exercise, result }) => (
            <div key={exercise.id} className="rank-row">
              <div className="row">
                <div><div>{exercise.name}</div><div className="rank-tag">{result.status !== 'needs-profile' && result.status !== 'no-source' ? result.table.tag ?? result.table.population : ''}</div></div>
                <div className={`num rank-val${result.status === 'band' ? ' or' : ''}`}>{result.status === 'percentile' ? headline(result) : result.status === 'band' ? result.label : ''}</div>
              </div>
              {result.status === 'percentile' && (
                <div className="mini-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: result.percentile / 100 }} transition={{ duration: 1.1, ease: easeOutExpo, delay: 0.3 }} /></div>
              )}
              {result.status === 'band' && <BandMeter index={result.index} count={result.count} />}
            </div>
          ))}
        </Glass>
      )}
      <motion.div className="lb" style={{ marginTop: 6 }} variants={fadeRise}>This week</motion.div>
      <div className="two">
        {derived.challenges.map((c) => (
          <Glass key={c.id} glow={c.done}>
            <div className="row">
              <div className="icon-btn" style={{ background: 'rgba(255,255,255,.07)', width: 32, height: 32 }}>{c.id === 'sessions' ? <IconCalendarCheck size={16} /> : <IconChartBar size={16} />}</div>
              <div className="num" style={{ fontSize: 20 }}>{c.xp}<span className="u">XP</span></div>
            </div>
            <div className="lb" style={{ marginTop: 10 }}>{c.done ? 'Done' : c.label}</div>
            <div className="mini-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: c.progress }} transition={{ duration: 1, ease: easeOutExpo, delay: 0.3 }} /></div>
          </Glass>
        ))}
      </div>
    </Screen>
  )
}
