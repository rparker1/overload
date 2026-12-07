import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconX } from '@tabler/icons-react'
import { guideImage, loadGuides, type Guide } from '../data/guides'
import { spring } from './motion'

/** Bottom sheet with an Everkinetic drawing (start/end poses cross-fading) and numbered steps. */
export function GuideSheet({ guideId, images, onClose }: { guideId: string; images?: string[]; onClose: () => void }) {
  const [g, setG] = useState<Guide | null>(null)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => { loadGuides().then((all) => setG(all.find((x) => x.id === guideId) ?? null)) }, [guideId])
  useEffect(() => {
    close.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  // portal: the tab transition puts a transform on the screen, which would trap a fixed overlay inside it
  return createPortal(
    <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={g?.title ?? 'Exercise guide'} className="sheet glass"
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={spring} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="row">
          <h2 className="h1" style={{ fontSize: 20 }}>{g?.title ?? ''}</h2>
          <button ref={close} type="button" className="icon-btn" aria-label="Close" onClick={onClose}><IconX size={18} /></button>
        </div>
        {g && (
          <>
            <div className={`guide-fig n${(images ?? g.images).length}`}>
              {(images ?? g.images).map((f, i) => <img key={f} src={guideImage(f)} alt={i ? 'End position' : 'Start position'} />)}
            </div>
            <div className="tags">
              {g.primary.map((m) => <span key={m} className="tag on">{m}</span>)}
              {g.secondary.map((m) => <span key={m} className="tag">{m}</span>)}
            </div>
            <ol className="steps">{g.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            <p className="credit">Drawings and steps: Everkinetic, CC BY-SA {images?.some((f) => f.startsWith('wger-')) ? '3.0 (drawing via wger.de) and 4.0' : '4.0'}</p>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  )
}
