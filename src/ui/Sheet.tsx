import { motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { IconX } from '@tabler/icons-react'
import { spring } from './motion'

/** Bottom sheet shell shared by the workout screens. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef<HTMLButtonElement>(null)
  const latest = useRef(onClose)
  latest.current = onClose
  // mount only: parents re-render every second during a workout, and refocusing would steal the keyboard
  useEffect(() => {
    close.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return createPortal(
    <motion.div className="sheet-backdrop" style={{ zIndex: 40 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={label} className="sheet glass"
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={spring} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 className="h1" style={{ fontSize: 20 }}>{label}</h2>
          <button ref={close} type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconX size={18} /></button>
        </div>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  )
}
