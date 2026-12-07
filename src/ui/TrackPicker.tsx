import { MEASURES } from '../domain/body'
import type { TrackKey } from '../domain/types'

/** Tick-box chips for the optional measurements; keeps the MEASURES order. */
export function TrackPicker({ value, onChange }: { value: TrackKey[]; onChange: (v: TrackKey[]) => void }) {
  const toggle = (k: TrackKey) => onChange(MEASURES.map((m) => m.key).filter((x) => (x === k ? !value.includes(k) : value.includes(x))))
  return (
    <div className="chips" role="group" aria-label="Measurements to track" style={{ flexWrap: 'wrap', margin: 0, padding: 0 }}>
      {MEASURES.map((m) => (
        <button key={m.key} type="button" className={value.includes(m.key) ? 'chip on' : 'chip'} aria-pressed={value.includes(m.key)} onClick={() => toggle(m.key)}>{m.label}</button>
      ))}
    </div>
  )
}
