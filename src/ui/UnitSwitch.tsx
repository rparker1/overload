import type { WeightUnit } from '../domain/types'

/** kg / lb toggle. */
export function UnitSwitch({ value, onChange }: { value: WeightUnit; onChange: (u: WeightUnit) => void }) {
  return (
    <div role="group" aria-label="Weight unit" className="unit-switch">
      {(['kg', 'lb'] as const).map((u) => (
        <button key={u} type="button" aria-pressed={value === u} onClick={() => onChange(u)}>{u}</button>
      ))}
    </div>
  )
}
