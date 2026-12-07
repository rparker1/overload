import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { easeOutExpo, useReducedMotionSafe } from './motion'

const fmt = (v: number, decimals: number) => v.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

/** Number that rolls up to its value. */
export function RollingNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const calm = useReducedMotionSafe()
  const mv = useMotionValue(calm ? value : 0)
  const text = useTransform(mv, (v) => fmt(v, decimals))
  useEffect(() => {
    const c = animate(mv, value, { duration: calm ? 0 : 1.1, ease: easeOutExpo })
    return () => c.stop()
  }, [value, calm, mv])
  return <motion.span aria-label={fmt(value, decimals)}>{text}</motion.span>
}
