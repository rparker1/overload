import { fromKg, toKg, unitOf } from '../domain/units'
import { motion } from 'motion/react'
import { useState } from 'react'
import { IconHistory, IconRuler2, IconX } from '@tabler/icons-react'
import { todayLocal, useStore } from '../state/store'
import { MEASURES, measureInfo, recordMeasure, removeMeasure, series, type BodyKey } from '../domain/body'
import { dayNumber } from '../domain/predict'
import { Glass } from '../ui/Glass'
import { RollingNumber } from '../ui/RollingNumber'
import { TrendChart } from '../ui/TrendChart'
import { Photos } from './Photos'

const shortDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const one = (v: number) => Math.round(v * 10) / 10

/** Bodyweight plus the measurements chosen at setup: trend, today's entry and history. */
export function BodyProgress() {
  const { data, actions } = useStore()
  const p = data.profile!
  const keys: BodyKey[] = ['bodyweight', ...MEASURES.map((m) => m.key).filter((k) => p.track?.includes(k))]
  const [sel, setSel] = useState<BodyKey>('bodyweight')
  const key = keys.includes(sel) ? sel : 'bodyweight'
  const u = unitOf(p)
  const lb = key === 'bodyweight' && u === 'lb'
  // Bodyweight is stored in kg; pound users see and type pounds.
  const info = lb ? { ...measureInfo(key), unit: 'lb', min: 55, max: 772 } : measureInfo(key)
  const pts = lb ? series(p, key).map((x) => ({ ...x, value: fromKg(x.value, 'lb') })) : series(p, key)
  const [entry, setEntry] = useState('')
  const value = Number(entry)
  const ok = entry !== '' && value >= info.min && value <= info.max
  const unit = info.unit ? ` ${info.unit}` : ''

  const save = async () => {
    if (!ok || key === 'bmi') return
    await actions.saveProfile(recordMeasure(p, key, lb ? toKg(value, 'lb') : value, todayLocal()))
    setEntry('')
  }
  const remove = async (date: string) => {
    if (key === 'bmi' || !confirm(`Delete ${info.label.toLowerCase()} on ${shortDate(date)}? This can't be undone.`)) return
    await actions.saveProfile(removeMeasure(p, key, date))
  }
  const last = pts[pts.length - 1]
  const change = pts.length > 1 ? last.value - pts[0].value : null

  return (
    <>
      <div className="chips" role="group" aria-label="Measurements">
        {keys.map((k) => <button key={k} type="button" className={k === key ? 'chip on' : 'chip'} aria-pressed={k === key} onClick={() => { setSel(k); setEntry('') }}>{measureInfo(k).label}</button>)}
      </div>
      <Glass key={key}>
        <div className="lb"><IconRuler2 size={15} />{info.label}</div>
        {last ? (
          <>
            <div className="num" style={{ fontSize: 34, marginTop: 4 }}><RollingNumber value={one(last.value)} decimals={one(last.value) % 1 ? 1 : 0} /><span className="u">{info.unit}</span></div>
            {change != null && <div className="or" style={{ fontSize: 12 }}>{change >= 0 ? '+' : '−'}{one(Math.abs(change))}{unit} since {shortDate(pts[0].date)}</div>}
            {pts.length > 1 && <div style={{ marginTop: 10 }}><TrendChart history={pts.map((x) => ({ day: dayNumber(x.date), value: x.value }))} /></div>}
          </>
        ) : <p className="empty" style={{ marginTop: 4 }}>{key === 'bmi' ? 'Add your height in Settings to see BMI.' : 'No entries yet. Add today\'s below.'}</p>}
        {key === 'bmi'
          ? p.heightCm && <p className="empty" style={{ marginTop: 8 }}>Worked out from your bodyweight and height ({p.heightCm} cm).</p>
          : (
            <div className="row" style={{ marginTop: 12, alignItems: 'flex-end' }}>
              <div className="field" style={{ flex: 1 }}><label htmlFor="m-entry" className="lb">{info.label} today ({info.unit})</label>
                <input id="m-entry" type="number" inputMode="decimal" min={info.min} max={info.max} step={0.1} value={entry} onChange={(e) => setEntry(e.target.value)} /></div>
              <motion.button type="button" className="btn-primary" style={{ width: 'auto', opacity: ok ? 1 : 0.4 }} whileTap={{ scale: 0.95 }} onClick={save}>Save</motion.button>
            </div>
          )}
      </Glass>
      {pts.length > 0 && (
        <Glass>
          <div className="lb" style={{ marginBottom: 6 }}><IconHistory size={15} />History</div>
          {[...pts].reverse().map((x) => (
            <div key={x.date} className="list-row">
              <span>{shortDate(x.date)}</span>
              <span className="row" style={{ gap: 8 }}><span className="num">{one(x.value)}{unit}</span>
                {/* the last bodyweight stays: rankings and pull-ups need one */}
                {key !== 'bmi' && !(key === 'bodyweight' && pts.length === 1) &&
                  <button type="button" className="icon-btn" aria-label={`Delete ${info.label.toLowerCase()} on ${shortDate(x.date)}`} onClick={() => remove(x.date)}><IconX size={16} /></button>}</span>
            </div>
          ))}
        </Glass>
      )}
      <Photos />
    </>
  )
}
