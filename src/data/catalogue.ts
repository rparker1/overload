import type { BuiltInEquipment, Equipment, Exercise, Muscle, Profile } from '../domain/types'

// Chosen from StrengthLog's 2025 usage data (see docs/sources.md) plus core, bodyweight and cardio staples.
type Tags = { muscle: Muscle; equipment: Equipment; guideId?: string; icon?: string }
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const base = (name: string, t: Tags, id = slug(name)) => ({ id, name, muscle: t.muscle, equipment: t.equipment, ...(t.guideId ? { guideId: t.guideId } : {}), ...(t.icon ? { icon: t.icon } : {}) })
const weight = (name: string, muscle: Muscle, equipment: Equipment, guideId?: string): Exercise =>
  ({ ...base(name, { muscle, equipment, guideId }), type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5 })
const loaded = (name: string, muscle: Muscle, guideId: string): Exercise =>
  ({ ...base(name, { muscle, equipment: 'bodyweight', guideId }), type: 'weighted', addBodyweight: true, repMin: 5, repMax: 12, incrementKg: 2.5 })
const other = (type: 'bodyweight-reps' | 'timed' | 'distance') => (name: string, muscle: Muscle, equipment: Equipment, guideId?: string, icon?: string): Exercise =>
  ({ ...base(name, { muscle, equipment, guideId, icon }), type, repMin: 0, repMax: 0, incrementKg: 0 })
const reps = other('bodyweight-reps')
const time = other('timed')
const distance = other('distance')

const RAW: Exercise[] = [
  // chest
  weight('Bench press', 'chest', 'barbell', '0042'),
  weight('Incline bench press', 'chest', 'barbell', '0043'),
  weight('Dumbbell bench press', 'chest', 'dumbbell', '0055'),
  weight('Incline dumbbell press', 'chest', 'dumbbell', '0061'),
  weight('Close-grip bench press', 'chest', 'barbell', '0049'),
  weight('Machine chest press', 'chest', 'machine', '0066'),
  weight('Cable chest fly', 'chest', 'cable', '0048'),
  weight('Dumbbell fly', 'chest', 'dumbbell', '0056'),
  weight('Pec deck', 'chest', 'machine', '0047'),
  reps('Push-up', 'chest', 'bodyweight', '0077'),
  loaded('Dip', 'chest', '0054'),
  // back
  weight('Deadlift', 'back', 'barbell', '0099'),
  weight('Lat pulldown', 'back', 'cable'), // wide-grip guide has no drawing; underhand one borrowed in images
  loaded('Pull-up', 'back', '0087'),
  loaded('Chin-up', 'back', '0089'),
  weight('Barbell row', 'back', 'barbell', '0298'),
  weight('Dumbbell row', 'back', 'dumbbell'),
  weight('Seated cable row', 'back', 'cable', '0025'),
  weight('T-bar row', 'back', 'machine', '0029'),
  weight('Straight-arm pulldown', 'back', 'cable', '0092'),
  reps('Back extension', 'back', 'bodyweight', '0103'),
  weight('Barbell shrug', 'back', 'barbell', '0030'),
  // shoulders
  weight('Overhead press', 'shoulders', 'barbell'), // no standing press in Everkinetic; drawing borrowed in images
  weight('Dumbbell shoulder press', 'shoulders', 'dumbbell', '0012'),
  weight('Machine shoulder press', 'shoulders', 'machine', '0003'),
  weight('Arnold press', 'shoulders', 'dumbbell', '0006'),
  weight('Lateral raise', 'shoulders', 'dumbbell', '0018'),
  weight('Front raise', 'shoulders', 'dumbbell', '0033'),
  weight('Rear delt fly', 'shoulders', 'dumbbell', '0032'),
  weight('Face pull', 'shoulders', 'cable'),
  weight('Upright row', 'shoulders', 'barbell', '0014'),
  // arms
  weight('Barbell curl', 'biceps', 'barbell', '0211'),
  weight('Dumbbell curl', 'biceps', 'dumbbell', '0223'),
  weight('Hammer curl', 'biceps', 'dumbbell', '0213'),
  weight('Preacher curl', 'biceps', 'barbell', '0239'),
  weight('Cable curl', 'biceps', 'cable'),
  weight('Tricep pushdown', 'triceps', 'cable', '0205'),
  weight('Rope pushdown', 'triceps', 'cable', '0206'),
  weight('Skull crusher', 'triceps', 'barbell', '0183'),
  weight('Overhead tricep extension', 'triceps', 'dumbbell', '0173'),
  // legs
  weight('Squat', 'quads', 'barbell', '0122'),
  weight('Front squat', 'quads', 'barbell', '0138'),
  weight('Goblet squat', 'quads', 'dumbbell'),
  weight('Leg press', 'quads', 'machine', '0127'),
  weight('Hack squat', 'quads', 'machine', '0123'),
  weight('Romanian deadlift', 'hamstrings', 'barbell', '0118'),
  weight('Hip thrust', 'glutes', 'barbell'),
  weight('Bulgarian split squat', 'quads', 'dumbbell'),
  weight('Lunge', 'quads', 'dumbbell', '0115'),
  weight('Step-up', 'quads', 'dumbbell', '0137'),
  weight('Leg extension', 'quads', 'machine', '0142'),
  weight('Lying leg curl', 'hamstrings', 'machine', '0117'),
  weight('Seated leg curl', 'hamstrings', 'machine', '0119'),
  weight('Hip abduction', 'glutes', 'machine', '0156'),
  weight('Standing calf raise', 'calves', 'machine', '0282'),
  weight('Seated calf raise', 'calves', 'machine', '0279'),
  // core
  time('Plank', 'core', 'bodyweight'),
  time('Side plank', 'core', 'bodyweight', '0113'),
  reps('Crunch', 'core', 'bodyweight', '0291'),
  weight('Cable crunch', 'core', 'cable', '0288'),
  reps('Leg raise', 'core', 'bodyweight', '0021'),
  reps('Ab rollout', 'core', 'barbell', '0286'),
  // cardio
  distance('Treadmill run', 'cardio', 'cardio-machine', undefined, 'treadmill'),
  distance('Outdoor run', 'cardio', 'none', undefined, 'run'),
  distance('Rowing machine', 'cardio', 'cardio-machine', undefined, 'rowing'),
  distance('Exercise bike', 'cardio', 'cardio-machine', undefined, 'bike'),
  distance('Walk', 'cardio', 'none', undefined, 'walk'),
  time('Sprints', 'cardio', 'cardio-machine', undefined, 'run'),
  time('Elliptical', 'cardio', 'cardio-machine', undefined, 'treadmill'),
  time('Stair climber', 'cardio', 'cardio-machine', undefined, 'stairs'),
  time('Skipping', 'cardio', 'none', undefined, 'rope'),
  reps('Burpee', 'full-body', 'bodyweight'),
]

/** Drawings from elsewhere where the exercise's own guide has none (sources in docs/sources.md). */
const IMAGES: Record<string, string[]> = {
  'lat-pulldown': ['0093-relaxation.svg','0093-tension.svg'],
  'overhead-press': ['0004-relaxation.svg','0004-tension.svg'],
  'chin-up': ['wger-73.png','wger-75.png'],
  'barbell-row': ['wger-84.png','wger-90.png'],
  'dumbbell-shoulder-press': ['wger-173.png','wger-174.png'],
  'machine-shoulder-press': ['wger-196.png','wger-195.png'],
  'pec-deck': ['wger-112.png','wger-111.png'],
  'cable-curl': ['wger-19.png','wger-20.png'],
}
export const CATALOGUE: Exercise[] = RAW.map((e) => (IMAGES[e.id] ? { ...e, images: IMAGES[e.id] } : e))

export type BodyGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core' | 'cardio'
export const BODY_GROUPS: { key: BodyGroup; label: string; muscles: Muscle[] }[] = [
  { key: 'chest', label: 'Chest', muscles: ['chest'] },
  { key: 'back', label: 'Back', muscles: ['back'] },
  { key: 'shoulders', label: 'Shoulders', muscles: ['shoulders'] },
  { key: 'arms', label: 'Arms', muscles: ['biceps', 'triceps'] },
  { key: 'legs', label: 'Legs', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { key: 'core', label: 'Core', muscles: ['core'] },
  { key: 'cardio', label: 'Cardio', muscles: ['cardio', 'full-body'] },
]
export const groupOf = (m?: Muscle) => BODY_GROUPS.find((g) => m && g.muscles.includes(m))

export const EQUIPMENT_LABELS: Record<BuiltInEquipment, string> = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell', band: 'Band', 'cardio-machine': 'Cardio machine', none: 'No equipment',
}
/** What the equipment list holds until the user changes it. 'No equipment' is always offered when creating, so it isn't listed. */
export const DEFAULT_EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'cardio-machine']
export const EQUIPMENT_NAME_MAX = 30
/** Built-in keys get their label; anything else is a name the user typed. */
export const equipmentLabel = (k: Equipment) => (EQUIPMENT_LABELS as Record<string, string>)[k] ?? k
export const myEquipment = (p: Profile | null | undefined): Equipment[] => p?.equipment ?? DEFAULT_EQUIPMENT

/** Adds by name. Typing a built-in's label ('barbell') brings back the built-in key. Returns null if blank, too long or already listed. */
export function addEquipment(list: Equipment[], name: string): Equipment[] | null {
  const n = name.trim().replace(/\s+/g, ' ')
  if (!n || n.length > EQUIPMENT_NAME_MAX) return null
  const same = (k: Equipment) => equipmentLabel(k).toLowerCase() === n.toLowerCase() || k.toLowerCase() === n.toLowerCase()
  if (list.some(same) || same('none')) return null
  const built = (Object.keys(EQUIPMENT_LABELS) as BuiltInEquipment[]).find(same)
  return [...list, built ?? n]
}
export const removeEquipment = (list: Equipment[], k: Equipment) => list.filter((x) => x !== k)

export type Listed = Exercise & { custom: boolean }

/** Built-ins in catalogue order (the user's saved copy wins), then the user's own exercises. */
export function allExercises(saved: Exercise[]): Listed[] {
  const mine = new Map(saved.map((e) => [e.id, e]))
  const built = CATALOGUE.map((e) => ({ ...e, ...mine.get(e.id), custom: false }))
  const ids = new Set(CATALOGUE.map((e) => e.id))
  return [...built, ...saved.filter((e) => !ids.has(e.id)).map((e) => ({ ...e, custom: true }))]
}

export function filterExercises<T extends Exercise>(list: T[], f: { q?: string; group?: BodyGroup; equipment?: Equipment }): T[] {
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  const muscles = f.group && BODY_GROUPS.find((g) => g.key === f.group)!.muscles
  return list.filter((e) => words.every((w) => e.name.toLowerCase().includes(w))
    && (!muscles || (e.muscle != null && muscles.includes(e.muscle)))
    && (!f.equipment || e.equipment === f.equipment))
}
