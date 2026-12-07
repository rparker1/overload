import { motion } from 'motion/react'
import { easeOutExpo } from './motion'

// The Overload mark, "Rank up": three stacked chevrons, the top one lit. Same drawing as public/icon.svg.
const CHEVRONS = [
  { y: 78, colour: '#5A5A64' },
  { y: 58, colour: '#8A8A94' },
  { y: 38, colour: '#FF4A1C' },
]

/** `animated`: chevrons rise in from the bottom one after another; `hot`: the top chevron glows. */
export function Logo({ size = 40, animated = false, hot = false }: { size?: number; animated?: boolean; hot?: boolean }) {
  return (
    <svg className={`logo${hot ? ' hot' : ''}`} viewBox="16 12 68 74" height={size} width={(size * 68) / 74} role="img" aria-label="Overload">
      {CHEVRONS.map((c, i) => (
        <motion.path key={c.y} className={i === CHEVRONS.length - 1 ? 'logo-ember' : undefined}
          d={`M24 ${c.y} L50 ${c.y - 18} L76 ${c.y}`} fill="none" stroke={c.colour} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"
          {...(animated ? { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.15 + i * 0.12, duration: 0.7, ease: easeOutExpo } } : {})} />
      ))}
    </svg>
  )
}
