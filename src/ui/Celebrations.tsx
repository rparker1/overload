import { AnimatePresence, motion } from 'motion/react'
import { IconCrown } from '@tabler/icons-react'
import { spring } from './motion'

export type Float = { id: number; xp: number }
export type Banner = { id: number; title: string; xp: number }

/** "+10 XP" chips that rise and fade above the nav. */
export function XpFloats({ floats }: { floats: Float[] }) {
  return (
    <div className="xp-floats" aria-live="polite">
      <AnimatePresence>
        {floats.map((f) => (
          <motion.div key={f.id} className="xp-float num" initial={{ opacity: 0, y: 10, scale: 0.8 }} animate={{ opacity: [0, 1, 1, 0], y: -70, scale: 1 }}
            exit={{ opacity: 0 }} transition={{ duration: 1.2, ease: 'easeOut', times: [0, 0.15, 0.7, 1] }}>+{f.xp} XP</motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

/** Personal-best banner that drops from the top. */
export function PrBanner({ banner }: { banner: Banner | null }) {
  return (
    <AnimatePresence>
      {banner && (
        <motion.div key={banner.id} className="pr-banner glass glass-glow" role="status"
          initial={{ y: -90, opacity: 0, scale: 0.95 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -90, opacity: 0 }} transition={spring}>
          <motion.span className="pr-icon" animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 0.6, delay: 0.2 }}><IconCrown size={16} /></motion.span>
          <div style={{ flex: 1 }}><div style={{ fontSize: 13 }}>New personal best</div><div className="lb">{banner.title}</div></div>
          <div className="num or" style={{ fontSize: 17 }}>+{banner.xp}<span className="u">XP</span></div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
