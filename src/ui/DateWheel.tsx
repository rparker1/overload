import { useEffect, useRef } from 'react'

const ITEM = 40
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

type Opt = { value: number; label: string }

/** One scroll-snap column. Tap an option or scroll; it settles on the centred one. */
function Wheel({ label, options, value, onChange }: { label: string; options: Opt[]; value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef({ value, options, onChange })
  latest.current = { value, options, onChange }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const mounted = useRef(false)
  const idx = Math.max(0, options.findIndex((o) => o.value === value))

  useEffect(() => {
    const el = ref.current
    if (el && Math.abs(el.scrollTop - idx * ITEM) > 1) el.scrollTo?.({ top: idx * ITEM, behavior: mounted.current ? 'smooth' : 'auto' })
    mounted.current = true
  }, [idx])

  const onScroll = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const el = ref.current
      if (!el) return
      const { options: o, value: v, onChange: fn } = latest.current
      const i = Math.min(o.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM)))
      if (o[i].value !== v) fn(o[i].value)
    }, 110)
  }

  return (
    <div ref={ref} className="wheel" role="listbox" aria-label={label} tabIndex={0} onScroll={onScroll}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
        if (!step) return
        e.preventDefault()
        const next = options[Math.min(options.length - 1, Math.max(0, idx + step))]
        onChange(next.value)
      }}>
      {options.map((o) => (
        <div key={o.value} role="option" aria-selected={o.value === value} className="wheel-item" onClick={() => onChange(o.value)}>{o.label}</div>
      ))}
    </div>
  )
}

/** Themed day / month / year picker; value and onChange use YYYY-MM-DD. */
export function DateWheel({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [y, m, d] = value.split('-').map(Number)
  const now = new Date().getFullYear()
  const emit = (yy: number, mm: number, dd: number) => onChange(`${yy}-${pad(mm)}-${pad(Math.min(dd, daysIn(yy, mm)))}`)
  const days = Array.from({ length: daysIn(y, m) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
  const months = MONTHS.map((label, i) => ({ value: i + 1, label }))
  const years = Array.from({ length: 91 }, (_, i) => ({ value: now - 100 + i, label: String(now - 100 + i) }))

  return (
    <div className="datewheel glass" role="group" aria-label={label}>
      <div className="datewheel-band" aria-hidden="true" />
      <Wheel label="Day" options={days} value={d} onChange={(v) => emit(y, m, v)} />
      <Wheel label="Month" options={months} value={m} onChange={(v) => emit(y, v, d)} />
      <Wheel label="Year" options={years} value={y} onChange={(v) => emit(v, m, d)} />
    </div>
  )
}
