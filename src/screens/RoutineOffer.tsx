import { useState } from 'react'
import type { RoutineChange } from '../domain/routine-sync'
import type { Exercise, PlanItem, Routine, WeightUnit } from '../domain/types'
import { fmtDistance, fmtDuration, fmtWeight } from '../domain/units'
import { newId } from '../state/store'
import { Sheet } from '../ui/Sheet'

export type Offer = { kind: 'save'; items: PlanItem[] } | { kind: 'update'; routine: Routine; items: PlanItem[]; changes: RoutineChange[] }

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function describeChange(c: RoutineChange, ex: Exercise | undefined, u: WeightUnit): string {
  const name = ex?.name ?? 'Unknown exercise'
  if (!('from' in c)) return `${c.kind === 'added' ? 'Added' : 'Removed'} ${name}`
  if (c.kind === 'sets') return `${name}: ${c.from} → ${plural(c.to, 'set')}`
  if (c.kind === 'kg') return `${name}: ${fmtWeight(c.from, u)} → ${fmtWeight(c.to, u)}`
  if (c.kind === 'metres') return `${name}: ${fmtDistance(c.from, u)} → ${fmtDistance(c.to, u)}`
  return ex?.type === 'timed' || ex?.type === 'distance' ? `${name}: ${fmtDuration(c.from)} → ${fmtDuration(c.to)}` : `${name}: ${c.from} → ${c.to} reps`
}

/**
 * Asked on Finish. A workout not from a routine can be saved as one; a routine workout that went differently can update it.
 * "Not now" finishes without saving; closing the sheet goes back to the workout.
 */
export function RoutineOffer({ offer, sessionName, exercises, unit, onSave, onSkip, onClose }: {
  offer: Offer; sessionName: string; exercises: Exercise[]; unit: WeightUnit
  onSave: (r: Routine) => void; onSkip: () => void; onClose: () => void
}) {
  const [name, setName] = useState(sessionName && sessionName !== 'Workout' ? sessionName : '')
  const exOf = (id: string) => exercises.find((e) => e.id === id)

  if (offer.kind === 'update') {
    const r = offer.routine
    return (
      <Sheet label={`Update ${r.name}?`} onClose={onClose}>
        <p className="empty">This workout went differently from the routine.</p>
        <ul className="change-list" aria-label="Changes">
          {offer.changes.map((c, i) => <li key={i}>{describeChange(c, exOf(c.exerciseId), unit)}</li>)}
        </ul>
        <div className="sheet-actions">
          <button type="button" className="btn-primary" onClick={() => onSave({ ...r, items: offer.items })}>Update routine</button>
          <button type="button" className="btn-plain" onClick={onSkip}>Keep routine as it was</button>
        </div>
      </Sheet>
    )
  }
  const ok = name.trim() !== ''
  return (
    <Sheet label="Save as a routine?" onClose={onClose}>
      <p className="empty">Save this workout to repeat it: {offer.items.map((it) => exOf(it.exerciseId)?.name).filter(Boolean).join(', ')}.
        Weights and reps are left open, so each time fills in the suggestion.</p>
      <div className="field" style={{ marginTop: 12 }}><label className="lb" htmlFor="ro-name">Routine name</label>
        <input id="ro-name" value={name} maxLength={40} placeholder="e.g. Push day" autoComplete="off" onChange={(e) => setName(e.target.value)} /></div>
      <div className="sheet-actions" style={{ marginTop: 14 }}>
        <button type="button" className="btn-primary" disabled={!ok} style={{ opacity: ok ? 1 : 0.4 }}
          onClick={() => onSave({ id: newId(), name: name.trim(), items: offer.items, repeat: [] })}>Save routine</button>
        <button type="button" className="btn-plain" onClick={onSkip}>Not now</button>
      </div>
    </Sheet>
  )
}
