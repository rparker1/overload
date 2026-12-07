import { motion, useAnimate } from 'motion/react'
import { useEffect, useState } from 'react'
import { easeOutExpo } from '../ui/motion'
import { Logo } from '../ui/Logo'
import { RollingNumber } from '../ui/RollingNumber'

// One scene: a bar draws itself, plates load pair by pair as the kg climbs, the bar flexes, the name lands.
const PLATES = [ // kg per side, drawn size in viewBox units
  { kg: 25, h: 98, w: 13 },
  { kg: 20, h: 84, w: 12 },
  { kg: 15, h: 68, w: 11 },
  { kg: 10, h: 54, w: 10 },
]
const BAR_KG = 20
const KG = PLATES.reduce((acc, p) => [...acc, acc[acc.length - 1] + 2 * p.kg], [BAR_KG]) // 20, 70, 110, 140, 160
const AT = [0, 900, 1250, 1550, 1800, 2150, 2450, 3050] // ms each stage starts
const DONE = AT.length - 1
const BEND = 5, WORD = 6
const CX = 180, CY = 100, IN_L = 116, IN_R = 244 // centre and inner collar faces

const platesX = (side: -1 | 1) => {
  let edge = side < 0 ? IN_L : IN_R
  return PLATES.map((p) => {
    const x = side < 0 ? edge - p.w : edge
    edge += side * (p.w + 2)
    return x
  })
}
const LX = platesX(-1), RX = platesX(1)

function Sparks({ x, dir }: { x: number; dir: -1 | 1 }) {
  return (
    <g>
      {Array.from({ length: 7 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 6) * Math.PI
        return (
          <motion.circle key={i} cx={x} cy={CY} r={1.3} fill="#FF8A50"
            initial={{ opacity: 1, x: 0, y: 0 }} animate={{ opacity: 0, x: dir * Math.cos(a) * 26, y: Math.sin(a) * 34 }}
            transition={{ duration: 0.6, delay: 0.12, ease: easeOutExpo }} />
        )
      })}
    </g>
  )
}

function Plates({ side, stage, calm }: { side: -1 | 1; stage: number; calm: boolean }) {
  const xs = side < 0 ? LX : RX
  return (
    <>
      {PLATES.map((p, i) => stage > i && (
        <motion.g key={i} initial={calm ? false : { x: side * 110, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 30 }}>
          <rect className="plate" x={xs[i]} y={CY - p.h / 2} width={p.w} height={p.h} rx={3} fill="url(#plate)" strokeWidth={0.8} />
          <rect x={xs[i] + p.w / 2 - 0.4} y={CY - p.h / 2 + 5} width={0.8} height={p.h - 10} rx={0.4} fill="rgba(255,255,255,.14)" />
        </motion.g>
      ))}
    </>
  )
}

function Half({ side, stage, calm }: { side: -1 | 1; stage: number; calm: boolean }) {
  const end = side < 0 ? 34 : 326
  const collar = side < 0 ? IN_L + 2 : IN_R - 6
  return (
    <motion.g style={{ transformOrigin: `${CX}px ${CY}px`, transformBox: 'view-box' }}
      animate={{ rotate: stage >= BEND ? side * 2.2 : 0 }} transition={{ type: 'spring', stiffness: 120, damping: 9 }}>
      <motion.line x1={CX} y1={CY} x2={collar + (side < 0 ? 0 : 4)} y2={CY} stroke="url(#steel)" strokeWidth={2.6}
        initial={calm ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease: 'easeIn' }} />
      <motion.line x1={collar + (side < 0 ? 0 : 4)} y1={CY} x2={end} y2={CY} stroke="url(#steel)" strokeWidth={5} strokeLinecap="round"
        initial={calm ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.4, duration: 0.5, ease: easeOutExpo }} />
      <motion.rect x={collar} y={CY - 9} width={4} height={18} rx={1.5} fill="#C9CCD1"
        initial={calm ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.4 }} />
      <Plates side={side} stage={stage} calm={calm} />
      {!calm && stage >= 1 && stage <= PLATES.length && (
        <Sparks key={stage} x={side < 0 ? LX[stage - 1] : RX[stage - 1] + PLATES[stage - 1].w} dir={side} />
      )}
    </motion.g>
  )
}

export function WelcomeIntro({ onStart }: { onStart: () => void }) {
  const [calm] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [stage, setStage] = useState(calm ? DONE : 0)
  const [scope, animate] = useAnimate()

  useEffect(() => {
    if (calm) return
    const ids = AT.slice(1).map((ms, i) => setTimeout(() => setStage((s) => Math.max(s, i + 1)), ms))
    return () => ids.forEach(clearTimeout)
  }, [calm])

  // each plate lands with a small thud through the whole scene
  useEffect(() => {
    if (!calm && stage >= 1 && stage <= PLATES.length && scope.current) animate(scope.current, { y: [0, 3, 0] }, { duration: 0.26, delay: 0.1 })
  }, [stage, calm, animate, scope])

  const kg = KG[Math.min(stage, PLATES.length)]

  return (
    <main className="screen intro">
      <motion.div className="intro-bloom" initial={calm ? false : { opacity: 0, scale: 0.4 }}
        animate={stage >= BEND ? { opacity: 1, scale: 1 } : { opacity: 0.25 + stage * 0.08, scale: 0.4 + stage * 0.08 }}
        transition={{ duration: 1.4, ease: easeOutExpo }} />
      <div className="intro-logo"><div className="logo-tile"><Logo size={46} animated={!calm} hot={stage >= BEND} /></div></div>
      <div ref={scope} className="intro-stage" onClick={() => setStage(DONE)}>
        <div className="intro-kg num"><RollingNumber value={kg} /><span className="u">kg</span></div>
        <svg viewBox="0 0 360 200" className={`intro-bar${stage >= BEND ? ' hot' : ''}`} role="img" aria-label="A barbell being loaded with plates">
          <defs>
            <linearGradient id="steel" gradientUnits="userSpaceOnUse" x1="34" y1="0" x2="326" y2="0">
              <stop offset="0" stopColor="#8A8D93" /><stop offset=".5" stopColor="#E7E9EC" /><stop offset="1" stopColor="#8A8D93" />
            </linearGradient>
            <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2A2A30" /><stop offset=".5" stopColor="#17171B" /><stop offset="1" stopColor="#0E0E11" />
            </linearGradient>
          </defs>
          <Half side={-1} stage={stage} calm={calm} />
          <Half side={1} stage={stage} calm={calm} />
        </svg>
      </div>
      <motion.h1 className="intro-title num" initial={calm ? false : { opacity: 0, letterSpacing: '0.6em', filter: 'blur(10px)' }}
        animate={stage >= WORD ? { opacity: 1, letterSpacing: '0.28em', filter: 'blur(0px)' } : {}}
        transition={{ duration: 1.1, ease: easeOutExpo }}>Overload</motion.h1>
      <motion.p className="intro-sub" initial={calm ? false : { opacity: 0, y: 8 }} animate={stage >= WORD ? { opacity: 1, y: 0 } : {}}
        transition={{ delay: 0.35, duration: 0.8, ease: easeOutExpo }}>Log the work. Watch it add up.</motion.p>
      {stage >= WORD && <div className="intro-embers" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${8 + ((i * 37) % 84)}%`, animationDelay: `${(i * 0.53) % 4}s`, animationDuration: `${4 + (i % 4)}s` }} />)}</div>}
      <motion.button type="button" className="btn-primary intro-cta" initial={calm ? false : { opacity: 0, y: 24 }}
        animate={stage >= DONE ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.7, ease: easeOutExpo }}
        whileTap={{ scale: 0.96 }} onClick={onStart}>Get started</motion.button>
    </main>
  )
}
