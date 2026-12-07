import { motion } from 'motion/react'
import { useId } from 'react'
import { easeOutExpo } from './motion'

type Pt = { day: number; value: number }
type Proj = { day: number; mid: number; lo: number; hi: number }

const W = 250
const H = 110
const PAD = 8

export function TrendChart({ history, projection = [] }: { history: Pt[]; projection?: Proj[] }) {
  const id = useId()
  if (!history.length) return null
  const days = [...history.map((p) => p.day), ...projection.map((p) => p.day)]
  const vals = [...history.map((p) => p.value), ...projection.flatMap((p) => [p.lo, p.hi])]
  const [d0, d1] = [Math.min(...days), Math.max(...days)]
  let [v0, v1] = [Math.min(...vals), Math.max(...vals)]
  if (v1 - v0 < 1e-9) { v0 -= 1; v1 += 1 }
  const x = (d: number) => (d1 === d0 ? W / 2 : PAD + ((d - d0) / (d1 - d0)) * (W - 2 * PAD))
  const y = (v: number) => H - PAD - ((v - v0) / (v1 - v0)) * (H - 2 * PAD)
  const line = history.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ')
  const last = history[history.length - 1]
  const area = `${line} L${x(last.day).toFixed(1)} ${H} L${x(history[0].day).toFixed(1)} ${H} Z`
  const band = projection.length
    ? [[last.day, last.value, last.value], ...projection.map((p) => [p.day, p.lo, p.hi])]
    : []
  const bandPath = band.length
    ? `M${band.map(([d, lo]) => `${x(d).toFixed(1)} ${y(lo).toFixed(1)}`).join(' L')} L${[...band].reverse().map(([d, , hi]) => `${x(d).toFixed(1)} ${y(hi).toFixed(1)}`).join(' L')} Z`
    : ''
  const projLine = projection.length
    ? `M${x(last.day).toFixed(1)} ${y(last.value).toFixed(1)} ${projection.map((p) => `L${x(p.day).toFixed(1)} ${y(p.mid).toFixed(1)}`).join(' ')}`
    : ''
  const end = projection[projection.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF4A1C" stopOpacity=".45" />
          <stop offset="1" stopColor="#FF4A1C" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="rgba(255,255,255,.07)">
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} />)}
      </g>
      {history.length > 1 && <motion.path d={area} fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 0.6 }} />}
      {bandPath && <motion.path d={bandPath} fill="rgba(255,74,28,.18)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 0.5 }} />}
      {history.length > 1 && <motion.path d={line} fill="none" stroke="#F4F4F5" strokeWidth="2" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: easeOutExpo, delay: 0.15 }} />}
      {projLine && <motion.path d={projLine} fill="none" stroke="#FF8A50" strokeWidth="2" strokeDasharray="4 4"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 0.5 }} />}
      {history.slice(0, -1).map((p) => <circle key={p.day} cx={x(p.day)} cy={y(p.value)} r="2.5" fill="#F4F4F5" />)}
      <motion.circle cx={x(last.day)} cy={y(last.value)} r="5" fill="#FF4A1C" stroke="#09090A" strokeWidth="2"
        initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1, type: 'spring', stiffness: 400, damping: 18 }} />
      {end && <circle cx={x(end.day)} cy={y(end.mid)} r="4" fill="none" stroke="#FF8A50" strokeWidth="1.5" />}
    </svg>
  )
}
