import { IconBarbell, IconBike, IconRipple, IconRun, IconStairs, IconStretching, IconTreadmill, IconWalk, IconJumpRope } from '@tabler/icons-react'
import { guideImage, imagesFor, type Guide } from '../data/guides'
import type { BuiltInEquipment, Exercise } from '../domain/types'

const ICONS = { treadmill: IconTreadmill, bike: IconBike, run: IconRun, walk: IconWalk, stairs: IconStairs, rope: IconJumpRope, rowing: IconRipple, stretch: IconStretching, barbell: IconBarbell }
const BY_EQUIPMENT: Record<BuiltInEquipment, keyof typeof ICONS> = {
  barbell: 'barbell', dumbbell: 'barbell', machine: 'barbell', cable: 'barbell', kettlebell: 'barbell', band: 'stretch',
  bodyweight: 'stretch', 'cardio-machine': 'treadmill', none: 'run',
}

/** The exercise's start-pose drawing, or an icon when there isn't one. */
export function ExerciseThumb({ ex, guides, size = 46 }: { ex: Exercise; guides: Guide[]; size?: number }) {
  const img = imagesFor(ex, guides)[0]
  const Icon = ICONS[(ex.icon as keyof typeof ICONS) ?? BY_EQUIPMENT[(ex.equipment ?? 'barbell') as BuiltInEquipment]] ?? IconBarbell
  return (
    <span className="ex-thumb" style={{ width: size, height: size }} aria-hidden="true">
      {img ? <img src={guideImage(img)} alt="" loading="lazy" /> : <Icon size={size * 0.5} stroke={1.5} />}
    </span>
  )
}
