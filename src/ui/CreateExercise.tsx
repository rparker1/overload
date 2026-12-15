import { useEffect, useState } from 'react'
import { BODY_GROUPS, allExercises, equipmentLabel, myEquipment, type BodyGroup } from '../data/catalogue'
import { loadGuides, type Guide } from '../data/guides'
import type { Equipment, Exercise, ExerciseType, Muscle } from '../domain/types'
import { useStore } from '../state/store'
import { Sheet } from './Sheet'

const TYPES: { type: ExerciseType; label: string; hint: string }[] = [
  { type: 'weighted', label: 'Weight and reps', hint: 'Bench press, curls' },
  { type: 'bodyweight-reps', label: 'Reps only', hint: 'Push-ups, burpees' },
  { type: 'timed', label: 'Time', hint: 'Plank, sprints' },
  { type: 'distance', label: 'Distance and time', hint: 'Runs, rowing, bike' },
]
/** A body-part group's main muscle, used when the user picks a group rather than a muscle. */
const GROUP_MUSCLE: Record<BodyGroup, Muscle> = { chest: 'chest', back: 'back', shoulders: 'shoulders', arms: 'biceps', legs: 'quads', core: 'core', cardio: 'cardio' }

/** Everkinetic tags → ours, so picking a drawing also fills in body part and equipment. */
const GUIDE_MUSCLE: Record<string, Muscle> = {
  'pectoralis major': 'chest', 'latissimus dorsi': 'back', trapezius: 'back', 'erector spinae': 'back', deltoid: 'shoulders',
  'biceps brachii': 'biceps', 'triceps brachii': 'triceps', quadriceps: 'quads', 'ischiocrural muscles': 'hamstrings',
  'glutaeus maximus': 'glutes', gastrocnemius: 'calves', soleus: 'calves', abdominals: 'core', obliques: 'core',
}
const guideEquipment = (kit: string[]): Equipment => {
  const k = kit.join(' ')
  return /barbell/.test(k) ? 'barbell' : /dumbbell/.test(k) ? 'dumbbell' : /cable/.test(k) ? 'cable' : /machine/.test(k) ? 'machine' : /band/.test(k) ? 'band' : 'bodyweight'
}
const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function CreateExercise({ initialName = '', submitLabel = 'Create exercise', onCreated, onClose }:
  { initialName?: string; submitLabel?: string; onCreated: (ex: Exercise) => void; onClose: () => void }) {
  const { data, actions } = useStore()
  const [name, setName] = useState(initialName)
  const [type, setType] = useState<ExerciseType>('weighted')
  const [muscle, setMuscle] = useState<Muscle>()
  const [equipment, setEquipment] = useState<Equipment>()
  const [guide, setGuide] = useState<Guide>()
  const [find, setFind] = useState('')
  const [library, setLibrary] = useState<Guide[]>()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (find.trim().length >= 2 && !library) loadGuides().then(setLibrary) }, [find, library])
  const q = find.trim().toLowerCase()
  const matches = q.length >= 2 ? (library ?? []).filter((g) => g.title.toLowerCase().includes(q)).slice(0, 6) : []

  const pickGuide = (g: Guide) => {
    setGuide(g); setFind('')
    if (!name.trim()) setName(g.title)
    if (!muscle) setMuscle(g.primary.map((m) => GUIDE_MUSCLE[m]).find(Boolean))
    if (!equipment) setEquipment(guideEquipment(g.equipment))
    setType(g.type)
  }
  const save = async () => {
    const n = name.trim()
    if (!n) return setError('Give it a name.')
    const id = slug(n) || crypto.randomUUID()
    if (allExercises(data.exercises).some((e) => e.id === id)) return setError(`${n} already exists.`)
    const tags = { ...(muscle ? { muscle } : {}), ...(equipment ? { equipment } : {}), ...(guide ? { guideId: guide.id } : {}) }
    const ex: Exercise = type === 'weighted'
      ? { id, name: n, type, repMin: 8, repMax: 12, incrementKg: 2.5, ...tags }
      : { id, name: n, type, repMin: 0, repMax: 0, incrementKg: 0, ...tags }
    await actions.saveExercise(ex)
    onCreated(ex)
  }
  const group = BODY_GROUPS.find((g) => muscle && g.muscles.includes(muscle))?.key
  // the user's list, plus 'No equipment', plus whatever a drawing filled in that they've since taken off the list
  const kit = [...new Set<Equipment>([...myEquipment(data.profile), 'none', ...(equipment ? [equipment] : [])])]

  return (
    <Sheet label="Create exercise" onClose={onClose}>
      <div className="field"><label className="lb" htmlFor="cx-name">Name</label>
        <input id="cx-name" value={name} maxLength={40} autoComplete="off" onChange={(e) => { setName(e.target.value); setError(null) }} /></div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="lb" style={{ margin: '10px 0 6px' }}>What do you log?</div>
      <div className="type-grid" role="group" aria-label="What do you log?">
        {TYPES.map((t) => (
          <button key={t.type} type="button" className={type === t.type ? 'type-card on' : 'type-card'} aria-pressed={type === t.type} onClick={() => setType(t.type)}>
            <b>{t.label}</b><span>{t.hint}</span>
          </button>
        ))}
      </div>
      <div className="lb" style={{ margin: '10px 0 6px' }}>Body part</div>
      <div className="chips" role="group" aria-label="Body part">
        {BODY_GROUPS.map((g) => (
          <button key={g.key} type="button" className={group === g.key ? 'chip on' : 'chip'} aria-pressed={group === g.key}
            onClick={() => setMuscle(group === g.key ? undefined : GROUP_MUSCLE[g.key])}>{g.label}</button>
        ))}
      </div>
      <div className="lb" style={{ margin: '10px 0 6px' }}>Equipment</div>
      <div className="chips" role="group" aria-label="Equipment">
        {kit.map((k) => (
          <button key={k} type="button" className={equipment === k ? 'chip on' : 'chip'} aria-pressed={equipment === k}
            onClick={() => setEquipment(equipment === k ? undefined : k)}>{equipmentLabel(k)}</button>
        ))}
      </div>
      <div className="field" style={{ marginTop: 10 }}><label className="lb" htmlFor="cx-guide">Find a drawing</label>
        <input id="cx-guide" value={find} autoComplete="off" placeholder={guide ? `Linked: ${guide.title}` : 'Search 289 guides (optional)'} onChange={(e) => setFind(e.target.value)} /></div>
      {matches.length > 0 && <div className="suggest">{matches.map((g) => <button key={g.id} type="button" onClick={() => pickGuide(g)}>{g.title}</button>)}</div>}
      <button type="button" className="btn-primary" style={{ marginTop: 14, width: '100%' }} onClick={save}>{submitLabel}</button>
    </Sheet>
  )
}
