import { motion } from 'motion/react'
import { IconBarbell, IconChartLine, IconHome, IconSettings, IconTrophy } from '@tabler/icons-react'
import { spring } from './motion'

export type Tab = 'home' | 'log' | 'progress' | 'rank' | 'settings'

const ITEMS = [
  { tab: 'home', label: 'Home', Icon: IconHome },
  { tab: 'log', label: 'Workout', Icon: IconBarbell },
  { tab: 'progress', label: 'Progress', Icon: IconChartLine },
  { tab: 'rank', label: 'Rank', Icon: IconTrophy },
  { tab: 'settings', label: 'Settings', Icon: IconSettings },
] as const

export function Nav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="nav glass">
      {ITEMS.map(({ tab: t, label, Icon }) => (
        <motion.button key={t} type="button" aria-label={label} aria-current={t === tab ? 'page' : undefined}
          className={t === tab ? 'nav-btn on' : 'nav-btn'} onClick={() => onChange(t)} whileTap={{ scale: 0.88 }} transition={spring}>
          {t === tab && <motion.span layoutId="nav-pill" className="nav-pill" transition={spring} />}
          <Icon size={20} stroke={1.6} />
        </motion.button>
      ))}
    </nav>
  )
}
