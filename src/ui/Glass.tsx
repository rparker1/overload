import { motion, type HTMLMotionProps } from 'motion/react'
import { fadeRise } from './motion'

type Props = HTMLMotionProps<'div'> & { glow?: boolean }

/** Frosted card. Inherits stagger timing from a parent using the `stagger` variants. */
export function Glass({ glow, className = '', ...rest }: Props) {
  return <motion.div variants={fadeRise} className={`glass${glow ? ' glass-glow' : ''} ${className}`} {...rest} />
}
