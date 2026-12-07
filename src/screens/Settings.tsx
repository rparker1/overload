import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { IconDownload, IconPlus, IconUpload, IconUser } from '@tabler/icons-react'
import { todayLocal, useStore } from '../state/store'
import { exportJson } from '../data/backup'
import { ImportError } from '../data/backup'
import { RANK_TABLES } from '../data/rankings'
import { GUIDE_CREDIT, WGER_CREDIT, loadGuides, type Guide } from '../data/guides'
import { bodyweightOn } from '../domain/strength'
import type { ExerciseType, Sex } from '../domain/types'
import { Glass } from '../ui/Glass'
import { Screen } from './common'
import { DateWheel } from '../ui/DateWheel'
import { TrackPicker } from '../ui/TrackPicker'
import { HEIGHT_RANGE } from '../domain/body'
import { LB, fmtWeight, fromKg, inputWeight, toKg, unitOf } from '../domain/units'
import { UnitSwitch } from '../ui/UnitSwitch'

export function Settings() {
  const { data, actions } = useStore()
  const p = data.profile!
  const [sex, setSex] = useState<Sex>(p.sex)
  const [dob, setDob] = useState(p.dob)
  const u = unitOf(p)
  const [bw, setBw] = useState(String(inputWeight(bodyweightOn(p, todayLocal()), u)))
  const [target, setTarget] = useState(String(p.weeklyTarget))
  const [height, setHeight] = useState(p.heightCm ? String(p.heightCm) : '')
  const [msg, setMsg] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<ExerciseType>('weighted')
  const [guideId, setGuideId] = useState<string>()
  const [library, setLibrary] = useState<Guide[]>()
  useEffect(() => { if (name.trim().length >= 2 && !library) loadGuides().then(setLibrary) }, [name, library])
  const q = name.trim().toLowerCase()
  const matches = !guideId && q.length >= 2 ? (library ?? []).filter((g) => g.title.toLowerCase().includes(q)).slice(0, 6) : []
  const pick = (g: Guide) => { setName(g.title); setType(g.type); setGuideId(g.id) }
  const file = useRef<HTMLInputElement>(null)

  const saveProfile = async () => {
    const kgNum = bw === '' ? NaN : toKg(Number(bw), u)
    const t = Number(target)
    const h = height === '' ? undefined : Number(height)
    if (!(kgNum >= 25 && kgNum <= 350) || !(t >= 1 && t <= 7) || !dob || (h !== undefined && !(h >= HEIGHT_RANGE.min && h <= HEIGHT_RANGE.max))) return setMsg('Check the profile values.')
    const today = todayLocal()
    const bodyweights = inputWeight(bodyweightOn(p, today), u) === Number(bw) ? p.bodyweights : [...p.bodyweights.filter((b) => b.date !== today), { date: today, kg: kgNum }]
    const { heightCm: _old, ...rest } = p
    await actions.saveProfile({ ...rest, sex, dob, weeklyTarget: t, bodyweights, ...(h !== undefined ? { heightCm: h } : {}) })
    setMsg('Profile saved.')
  }

  const exportBackup = async () => {
    const name = `overload-backup-${todayLocal()}.json`
    const blob = new Blob([exportJson(data)], { type: 'application/json' })
    const f = new File([blob], name, { type: 'application/json' })
    try {
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: 'Overload backup' })
      else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }
      await actions.markBackedUp()
      setMsg('Backup saved. Keep it somewhere safe, like iCloud Drive.')
    } catch {
      setMsg('Backup cancelled.')
    }
  }

  const importBackup = async (f: File | undefined) => {
    if (!f) return
    try {
      const next = await actions.importBackup(await f.text())
      if (!confirm(`Replace everything on this phone with this backup (${next.workouts.length} workouts)? This can't be undone.`)) return
      await actions.applyBackup(next)
      if (next.profile) { // otherwise Save profile would write the pre-import values back
        setSex(next.profile.sex); setDob(next.profile.dob); setTarget(String(next.profile.weeklyTarget))
        setBw(String(bodyweightOn(next.profile, todayLocal()) ?? ''))
        setHeight(next.profile.heightCm ? String(next.profile.heightCm) : '')
      }
      setMsg('Backup restored.')
    } catch (e) {
      setMsg(e instanceof ImportError ? e.message : 'That file could not be read.')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  const addExercise = async () => {
    const n = name.trim()
    if (!n) return
    const id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || crypto.randomUUID()
    if (data.exercises.some((e) => e.id === id)) return setMsg(`${n} already exists.`)
    const link = guideId ? { guideId } : {}
    await actions.saveExercise(type === 'weighted'
      ? { id, name: n, type, repMin: 8, repMax: 12, incrementKg: 2.5, ...link }
      : { id, name: n, type, repMin: 0, repMax: 0, incrementKg: 0, ...link })
    setName('')
    setGuideId(undefined)
    setMsg(`${n} added.`)
  }

  const sources = [...new Map(RANK_TABLES.map((t) => [t.source.citation, t.source])).values(), GUIDE_CREDIT, WGER_CREDIT]

  return (
    <Screen>
      <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}><h1 className="h1">Settings</h1></motion.div>
      {msg && <motion.div className="toast-inline" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>{msg}</motion.div>}
      <Glass>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="lb"><IconUser size={15} />Profile</div>
          <UnitSwitch value={u} onChange={async (next) => {
            if (next === u) return
            if (bw !== '') setBw(String(Math.round(fromKg(toKg(Number(bw), u), next) * 10) / 10))
            await actions.saveProfile({ ...p, unit: next })
          }} />
        </div>
        <div className="two">
          <div className="field"><label className="lb" htmlFor="s-sex">Sex</label>
            <select id="s-sex" value={sex} onChange={(e) => setSex(e.target.value as Sex)}><option value="male">Male</option><option value="female">Female</option></select></div>
          <div className="field"><label className="lb" htmlFor="s-bw">Bodyweight ({u})</label>
            <input id="s-bw" type="number" inputMode="decimal" step={0.1} value={bw} onChange={(e) => setBw(e.target.value)} /></div>
          <div className="field"><label className="lb" htmlFor="s-t">Workouts a week</label>
            <input id="s-t" type="number" inputMode="numeric" min={1} max={7} value={target} onChange={(e) => setTarget(e.target.value)} /></div>
          <div className="field"><label className="lb" htmlFor="s-h">Height (cm)</label>
            <input id="s-h" type="number" inputMode="decimal" min={HEIGHT_RANGE.min} max={HEIGHT_RANGE.max} step={0.5} value={height} onChange={(e) => setHeight(e.target.value)} /></div>
        </div>
        <div className="lb" style={{ margin: '12px 0 6px' }}>Date of birth</div>
        <DateWheel label="Date of birth" value={dob} onChange={setDob} />
        <motion.button type="button" className="btn-primary" style={{ marginTop: 12 }} whileTap={{ scale: 0.96 }} onClick={saveProfile}>Save profile</motion.button>
      </Glass>
      <Glass>
        <div className="lb" style={{ marginBottom: 6 }}>Body tracking</div>
        <p className="empty" style={{ marginBottom: 10 }}>Bodyweight is always tracked. Pick anything else you measure.{p.track?.includes('bmi') && !p.heightCm ? ' BMI needs your height above.' : ''}</p>
        <TrackPicker value={p.track ?? []} onChange={(track) => actions.saveProfile({ ...p, track })} />
      </Glass>
      <Glass>
        <div className="lb" style={{ marginBottom: 6 }}>Backup</div>
        <p className="empty">Your data lives only on this phone. Export a backup regularly.{p.lastBackup ? ` Last backup: ${new Date(p.lastBackup).toLocaleDateString('en-GB')}.` : ''}</p>
        <div className="two" style={{ marginTop: 10 }}>
          <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={exportBackup}><IconDownload size={16} />Export</motion.button>
          <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={() => file.current?.click()}><IconUpload size={16} />Import</motion.button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => importBackup(e.target.files?.[0])} />
      </Glass>
      <Glass>
        <div className="lb" style={{ marginBottom: 8 }}>Exercises</div>
        {data.exercises.map((e) => <div key={e.id} className="list-row"><span>{e.name}</span><span className="lb">{e.type === 'weighted' ? `${e.repMin}–${e.repMax} reps · +${fmtWeight(u === 'lb' ? 5 * LB : e.incrementKg, u)}` : e.type === 'timed' ? 'timed' : 'reps'}</span></div>)}
        <div className="two" style={{ marginTop: 10 }}>
          <div className="field"><label className="lb" htmlFor="n-name">New exercise</label><input id="n-name" value={name} autoComplete="off" onChange={(e) => { setName(e.target.value); setGuideId(undefined) }} placeholder="Search or type a name" /></div>
          <div className="field"><label className="lb" htmlFor="n-type">Type</label>
            <select id="n-type" value={type} onChange={(e) => setType(e.target.value as ExerciseType)}><option value="weighted">Weights</option><option value="bodyweight-reps">Reps only</option><option value="timed">Timed</option></select></div>
        </div>
        {matches.length > 0 && <div className="suggest">{matches.map((g) => <button key={g.id} type="button" onClick={() => pick(g)}>{g.title}</button>)}</div>}
        <motion.button type="button" className="pill glass" style={{ marginTop: 10, width: '100%' }} whileTap={{ scale: 0.95 }} onClick={addExercise}><IconPlus size={16} />Add exercise</motion.button>
      </Glass>
      <Glass>
        <div className="lb" style={{ marginBottom: 6 }}>Sources</div>
        {sources.length ? sources.map((s) => s.url
          ? <a key={s.citation} className="source" href={s.url} target="_blank" rel="noreferrer">{s.citation} ({s.year}) <span>{new URL(s.url).hostname.replace(/^www\./, '')} ↗</span></a>
          : <p key={s.citation} className="source">{s.citation} ({s.year})</p>)
          : <p className="empty">No verified ranking sources bundled yet.</p>}
      </Glass>
    </Screen>
  )
}
