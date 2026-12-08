import { AnimatePresence } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { IconCheck, IconPlus, IconSearch } from '@tabler/icons-react'
import { BODY_GROUPS, EQUIPMENT_LABELS, allExercises, filterExercises, groupOf, type BodyGroup, type Listed } from '../data/catalogue'
import { loadGuides, type Guide } from '../data/guides'
import type { Equipment, Exercise } from '../domain/types'
import { useStore } from '../state/store'
import { CreateExercise } from './CreateExercise'
import { ExerciseThumb } from './ExerciseThumb'
import { Sheet } from './Sheet'

const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'cardio-machine']
const strip = ({ custom: _, ...ex }: Listed): Exercise => ex

/**
 * Search and filter the built-in list plus the user's own exercises.
 * `multi`: tick several then add them together (routine editors). `single`: one tap adds and closes (live workout).
 */
export function ExercisePicker({ mode, exclude = [], onPick, onClose }:
  { mode: 'multi' | 'single'; exclude?: string[]; onPick: (exs: Exercise[]) => void; onClose: () => void }) {
  const { data, actions } = useStore()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<BodyGroup>()
  const [equipment, setEquipment] = useState<Equipment>()
  const [picked, setPicked] = useState<string[]>([])
  const [creating, setCreating] = useState<string | null>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  useEffect(() => { loadGuides().then(setGuides) }, [])

  const all = useMemo(() => allExercises(data.exercises), [data.exercises])
  const shown = filterExercises(all, { q, group, equipment })
  const sections = [
    ...BODY_GROUPS.map((g) => ({ label: g.label, items: shown.filter((e) => groupOf(e.muscle)?.key === g.key) })),
    { label: 'Yours', items: shown.filter((e) => !groupOf(e.muscle)) },
  ].filter((s) => s.items.length)

  const done = async (exs: Exercise[]) => {
    const saved = new Set(data.exercises.map((e) => e.id))
    for (const ex of exs) if (!saved.has(ex.id)) await actions.saveExercise(ex) // built-ins are saved the first time they're used
    onPick(exs)
    onClose()
  }
  const tap = (e: Listed) => {
    if (mode === 'single') return done([strip(e)])
    setPicked(picked.includes(e.id) ? picked.filter((x) => x !== e.id) : [...picked, e.id])
  }
  const chips = <T extends string>(label: string, options: { key: T; label: string }[], value: T | undefined, set: (v: T | undefined) => void) => (
    <div className="chips picker-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" className={value === o.key ? 'chip on' : 'chip'} aria-pressed={value === o.key}
          onClick={() => set(value === o.key ? undefined : o.key)}>{o.label}</button>
      ))}
    </div>
  )

  return (
    <Sheet label="Add an exercise" onClose={onClose}>
      <label className="picker-search">
        <IconSearch size={16} aria-hidden="true" />
        <input type="search" aria-label="Search exercises" placeholder="Search exercises" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} />
      </label>
      {chips('Body part', BODY_GROUPS.map((g) => ({ key: g.key, label: g.label })), group, setGroup)}
      {chips('Equipment', EQUIPMENT.map((k) => ({ key: k, label: EQUIPMENT_LABELS[k] })), equipment, setEquipment)}
      <div className="picker-list">
        {sections.map((s) => (
          <section key={s.label}>
            <div className="picker-group">{s.label}</div>
            {s.items.map((e) => {
              const already = exclude.includes(e.id)
              const on = already || picked.includes(e.id)
              return (
                <button key={e.id} type="button" className="picker-row" aria-label={e.name} disabled={already}
                  {...(mode === 'multi' ? { 'aria-pressed': on } : {})} onClick={() => tap(e)}>
                  <ExerciseThumb ex={e} guides={guides} />
                  <span className="picker-name">{e.name}
                    <span className="lb">{[groupOf(e.muscle)?.label, e.equipment && EQUIPMENT_LABELS[e.equipment], e.custom && 'Yours'].filter(Boolean).join(' · ')}</span>
                  </span>
                  {mode === 'multi' && <span className={on ? 'picker-tick on' : 'picker-tick'}>{on && <IconCheck size={15} />}</span>}
                </button>
              )
            })}
          </section>
        ))}
        {!shown.length && (
          <div className="picker-empty">
            <p className="empty">No match in the list.</p>
            {q.trim() && <button type="button" className="pill glass" onClick={() => setCreating(q.trim())}><IconPlus size={16} />Create "{q.trim()}"</button>}
          </div>
        )}
      </div>
      <div className="picker-foot">
        {mode === 'multi' && picked.length > 0 && (
          <button type="button" className="btn-primary" onClick={() => done(picked.map((id) => strip(all.find((e) => e.id === id)!)))}>
            Add {picked.length} exercise{picked.length === 1 ? '' : 's'}
          </button>
        )}
        <button type="button" className="btn-plain" onClick={() => setCreating('')}><IconPlus size={16} />Create exercise</button>
      </div>
      <AnimatePresence>
        {creating != null && <CreateExercise key="create" initialName={creating} submitLabel="Create and add" onClose={() => setCreating(null)}
          onCreated={(ex) => { setCreating(null); done(mode === 'multi' ? [...picked.map((id) => strip(all.find((e) => e.id === id)!)), ex] : [ex]) }} />}
      </AnimatePresence>
    </Sheet>
  )
}
