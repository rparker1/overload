import { motion } from 'motion/react'
import { IconArrowUpRight, IconCalendarCheck, IconChartBar, IconTrendingUp } from '@tabler/icons-react'
import { useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { BandMeter } from '../ui/BandMeter'
import { easeOutExpo } from '../ui/motion'
import { Screen } from './common'
import { headline, rankAll } from './rankings'

export function Rank() {
  const { data, today, derived } = useStore()
  const ranked = rankAll(data, derived.metricsByExercise, today)
  const shown = ranked.filter((r) => r.result.status === 'percentile' || r.result.status === 'band' || r.result.status === 'needs-profile')
  const unranked = ranked.filter((r) => r.result.status === 'no-source').map((r) => r.exercise.name)

  return (
    <Screen>
      <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}><h1 className="h1">Rank and<br />challenges</h1></motion.div>
      <motion.div className="lb" variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}><IconChartBar size={15} />Rankings</motion.div>
      {!ranked.length && <Glass><p className="empty">Log a workout to see where you stand.</p></Glass>}
      {shown.map(({ exercise, result }) => (
        <Glass key={exercise.id}>
          <IconArrowUpRight size={16} className="arrow" />
          <div className="lb">{exercise.name}</div>
          {result.status === 'percentile' && (
            <>
              <div className="num" style={{ fontSize: 30, marginTop: 4 }}>
                {headline(result)}
              </div>
              <div className="rank-bar">
                <motion.div className="rank-fill" initial={{ scaleX: 0 }} animate={{ scaleX: result.percentile / 100 }} transition={{ duration: 1.2, ease: easeOutExpo, delay: 0.2 }} />
                <div className="hatch rank-rest" />
              </div>
              <div className="lb" style={{ marginTop: 8 }}>vs {result.table.population}{exercise.type === 'weighted' ? ' · your estimated max' : ''}</div>
              <div className="source">Source: {result.table.source.citation}, {result.table.source.year}</div>
            </>
          )}
          {result.status === 'band' && (
            <>
              <div className="num or" style={{ fontSize: 26, marginTop: 4 }}>{result.label}</div>
              <BandMeter index={result.index} count={result.count} />
              <div className="lb" style={{ marginTop: 8 }}>{result.table.population} · band rating</div>
              <div className="source">Source: {result.table.source.citation}, {result.table.source.year}</div>
            </>
          )}
          {result.status === 'needs-profile' && <p className="empty" style={{ marginTop: 6 }}>Add your bodyweight in Settings to see this ranking.</p>}
        </Glass>
      ))}
      {unranked.length > 0 && <Glass><div className="lb">No verified comparison data</div><p className="empty" style={{ marginTop: 4 }}>{unranked.join(', ')}</p></Glass>}

      <motion.div className="lb" style={{ marginTop: 6 }} variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}><IconTrendingUp size={15} />This week</motion.div>
      <div className="two">
        {derived.challenges.map((c) => (
          <Glass key={c.id} glow={c.done}>
            <div className="icon-btn" style={{ background: 'rgba(255,255,255,.07)', width: 32, height: 32 }}>{c.id === 'sessions' ? <IconCalendarCheck size={16} /> : <IconChartBar size={16} />}</div>
            <div className="num" style={{ fontSize: 22, marginTop: 12, textAlign: 'right' }}>{c.xp}<span className="u">XP</span></div>
            <div className="lb" style={{ justifyContent: 'flex-end', textAlign: 'right' }}>{c.done ? 'Done · ' : ''}{c.label}</div>
            <div className="mini-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: c.progress }} transition={{ duration: 1, ease: easeOutExpo, delay: 0.3 }} /></div>
          </Glass>
        ))}
      </div>
    </Screen>
  )
}
