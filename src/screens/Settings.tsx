import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { IconCloud, IconDownload, IconPlus, IconUpload, IconUser, IconX } from '@tabler/icons-react'
import { useAuth } from '../state/auth'
import { cloud, type Person } from '../data/cloud'
import { useMyStats } from '../state/publish'
import { ProfileCard } from './Profile'
import { Sheet } from '../ui/Sheet'
import * as db from '../data/db'
import type { SyncStatus } from '../sync/engine'
import { todayLocal, useStore } from '../state/store'
import { exportJson } from '../data/backup'
import { ImportError } from '../data/backup'
import { RANK_TABLES } from '../data/rankings'
import { EQUIPMENT_NAME_MAX, addEquipment, equipmentLabel, myEquipment, removeEquipment } from '../data/catalogue'
import { GUIDE_CREDIT, WGER_CREDIT } from '../data/guides'
import { bodyweightOn } from '../domain/strength'
import type { Sex } from '../domain/types'
import { CreateExercise } from '../ui/CreateExercise'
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
  const [creating, setCreating] = useState(false)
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
      if (!confirm(`Restore this backup (${next.workouts.length} workouts)? It adds and updates; nothing on this phone is deleted.`)) return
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


  const sources = [...new Map(RANK_TABLES.map((t) => [t.source.citation, t.source])).values(), GUIDE_CREDIT, WGER_CREDIT]

  return (
    <Screen>
      <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}><h1 className="h1">Settings</h1></motion.div>
      {msg && <motion.div className="toast-inline" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>{msg}</motion.div>}
      <MyProfile />
      <Account onMessage={setMsg} />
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
        <p className="empty">Your data is saved to your account. A backup file is an extra copy you keep yourself.{p.lastBackup ? ` Last backup: ${new Date(p.lastBackup).toLocaleDateString('en-GB')}.` : ''}</p>
        <div className="two" style={{ marginTop: 10 }}>
          <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={exportBackup}><IconDownload size={16} />Export</motion.button>
          <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={() => file.current?.click()}><IconUpload size={16} />Import</motion.button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => importBackup(e.target.files?.[0])} />
      </Glass>
      <EquipmentCard />
      <Glass>
        <div className="lb" style={{ marginBottom: 8 }}>Exercises</div>
        {data.exercises.map((e) => <div key={e.id} className="list-row"><span>{e.name}</span><span className="lb">{e.type === 'weighted' ? `${e.repMin}–${e.repMax} reps · +${fmtWeight(u === 'lb' ? 5 * LB : e.incrementKg, u)}` : e.type === 'timed' ? 'time' : e.type === 'distance' ? 'distance and time' : 'reps'}</span></div>)}
        <motion.button type="button" className="pill glass" style={{ marginTop: 10, width: '100%' }} whileTap={{ scale: 0.95 }} onClick={() => setCreating(true)}><IconPlus size={16} />Create exercise</motion.button>
        <p className="empty" style={{ marginTop: 8 }}>Built-in exercises are picked from "Add an exercise" when you build a routine or workout.</p>
      </Glass>
      <Glass>
        <div className="lb" style={{ marginBottom: 6 }}>Sources</div>
        {sources.length ? sources.map((s) => s.url
          ? <a key={s.citation} className="source" href={s.url} target="_blank" rel="noreferrer">{s.citation} ({s.year}) <span>{new URL(s.url).hostname.replace(/^www\./, '')} ↗</span></a>
          : <p key={s.citation} className="source">{s.citation} ({s.year})</p>)
          : <p className="empty">No verified ranking sources bundled yet.</p>}
      </Glass>
      <AnimatePresence>
        {creating && <CreateExercise key="create" onClose={() => setCreating(false)} onCreated={(ex) => { setCreating(false); setMsg(`${ex.name} added.`) }} />}
      </AnimatePresence>
    </Screen>
  )
}

const plural = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`
function statusText({ state, waiting }: SyncStatus) {
  if (state === 'synced') return 'Everything is saved to your account'
  if (state === 'syncing') return 'Saving to your account…'
  return `${state === 'offline' ? 'Offline' : 'Can\'t reach your account'}. ${plural(waiting)} waiting, sent when you're back online`
}

function Account({ onMessage }: { onMessage: (m: string) => void }) {
  const { user, owner, auth, sync, status, signOut, deleteAccount, setWantSignIn, sendPhotos } = useAuth()
  const [sheet, setSheet] = useState<'delete' | 'password' | 'privacy' | null>(null)
  const [typed, setTyped] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (!user) return owner ? (
    <Glass>
      <div className="lb" style={{ marginBottom: 8 }}><IconCloud size={15} />Account</div>
      <p className="empty" style={{ marginBottom: 10 }}>Not signed in. Your changes stay on this phone and sync once you sign in again.</p>
      <motion.button type="button" className="pill glass" style={{ width: '100%' }} whileTap={{ scale: 0.95 }} onClick={() => setWantSignIn(true)}>Sign in</motion.button>
    </Glass>
  ) : null
  const close = () => { setSheet(null); setTyped(''); setPassword(''); setError(null) }

  const leave = async () => {
    await Promise.all([sync?.flush(), sendPhotos()])
    const n = await db.unsentCount()
    if (n && !confirm(`${plural(n)} ${n === 1 ? "hasn't" : "haven't"} synced yet and will be lost. Sign out anyway?`)) return
    try { await signOut() } catch (e) { onMessage(e instanceof Error ? e.message : 'Could not sign out. Try again') }
  }
  const remove = async () => {
    try { await deleteAccount() } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete the account. Try again') }
  }
  const changePassword = async () => {
    if (password.length < 8) return setError('Use at least 8 characters for the password')
    try { await auth.updatePassword(password); close(); onMessage('Password changed.') }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not change the password') }
  }

  return (
    <Glass>
      <div className="lb" style={{ marginBottom: 8 }}><IconCloud size={15} />Account</div>
      <div className="list-row"><span>{user.email}</span><span className="lb">@{user.username}</span></div>
      <p className="empty" style={{ margin: '8px 0 10px' }}>{statusText(status)}</p>
      <div className="two">
        <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={leave}>Sign out</motion.button>
        <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={() => setSheet('password')}>Change password</motion.button>
        <motion.button type="button" className="pill glass" whileTap={{ scale: 0.95 }} onClick={() => setSheet('privacy')}>Privacy</motion.button>
        <motion.button type="button" className="pill glass danger" whileTap={{ scale: 0.95 }} onClick={() => setSheet('delete')}>Delete account</motion.button>
      </div>
      <AnimatePresence>
        {sheet === 'delete' && (
          <Sheet key="delete" label="Delete account" onClose={close}>
            <h2 className="sheet-title">Delete account</h2>
            <p className="empty">This deletes your account, every workout, record and photo in it, and the data on this phone. Friends will no longer see you. It can't be undone. Export a backup first if you want a copy.</p>
            <div className="field" style={{ marginTop: 12 }}><label className="lb" htmlFor="del-typed">Type DELETE to confirm</label>
              <input id="del-typed" autoCapitalize="characters" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
            {error && <p role="alert" className="auth-error">{error}</p>}
            <button type="button" className="btn-primary danger" style={{ marginTop: 12 }} disabled={typed !== 'DELETE'} onClick={remove}>Delete my account</button>
          </Sheet>
        )}
        {sheet === 'password' && (
          <Sheet key="password" label="Change password" onClose={close}>
            <h2 className="sheet-title">Change password</h2>
            <div className="field"><label className="lb" htmlFor="new-pass">New password</label>
              <input id="new-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            {error && <p role="alert" className="auth-error">{error}</p>}
            <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={changePassword}>Save password</button>
          </Sheet>
        )}
        {sheet === 'privacy' && (
          <Sheet key="privacy" label="Privacy" onClose={close}>
            <h2 className="sheet-title">Your data and who sees it</h2>
            <div className="privacy">
              <p><b>What's stored.</b> Your email, username, profile, workouts, routines, plans, exercises and, if you take them, progress photos. Everything is kept on this phone first and copied to your account.</p>
              <p><b>Who sees what.</b> Accepted friends see your username, ranks, personal records (as weight added on top of your bodyweight for bodyweight lifts) and workouts. Nobody else sees them. Your bodyweight, body measurements and photos are only ever visible to you. Some ranks are worked out against your weight class or age, so a friend could tell roughly which weight class and age bracket you're in, but not your exact bodyweight or birthday.</p>
              <p><b>Where it lives.</b> Your account is hosted by Supabase. Data is protected by access rules in the database, so other people's apps can't read it.</p>
              <p><b>Export or delete.</b> Export a backup file at any time under Backup. Delete account removes your account and everything in it.</p>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
    </Glass>
  )
}

function MyProfile() {
  const { user } = useAuth()
  const { data } = useStore()
  const stats = useMyStats()
  const [me, setMe] = useState<Person | null>(null)
  const [name, setName] = useState('')
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    if (!user) return
    let live = true
    cloud.social.lists(user.id).then((l) => { if (live && l.me) { setMe(l.me); setName(l.me.displayName) } }, () => {})
    return () => { live = false }
  }, [user])
  if (!user) return null
  const person = me ?? { id: user.id, username: user.username, displayName: user.username }
  const recent = [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
  const save = async () => {
    const n = name.trim()
    if (n.length < 1 || n.length > 40) return setNote('Use 1 to 40 characters.')
    try { await cloud.social.setDisplayName(user.id, n); setMe({ ...person, displayName: n }); setNote(null) }
    catch { setNote("Couldn't save. Check your connection.") }
  }
  return (
    <Glass>
      <div className="lb" style={{ marginBottom: 10 }}>This is what friends see</div>
      <ProfileCard person={person} stats={stats} workouts={recent} exercises={data.exercises} u={unitOf(data.profile)} />
      <div className="row" style={{ gap: 8, marginTop: 12, alignItems: 'flex-end' }}>
        <div className="field" style={{ flex: 1 }}><label className="lb" htmlFor="s-name">Display name</label>
          <input id="s-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button type="button" className="pill glass" onClick={save} disabled={name.trim() === person.displayName}>Save name</button>
      </div>
      {note && <p role="alert" className="auth-error">{note}</p>}
    </Glass>
  )
}

/** The gym's kit: shown as filters in "Add an exercise" and as choices when creating one. */
function EquipmentCard() {
  const { data, actions } = useStore()
  const p = data.profile!
  const list = myEquipment(p)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const next = addEquipment(list, name)
    if (!next) return setError(name.trim() ? `${name.trim()} is already on the list.` : 'Type a name first.')
    await actions.saveProfile({ ...p, equipment: next })
    setName(''); setError(null)
  }
  return (
    <Glass>
      <div className="lb" style={{ marginBottom: 6 }}>Equipment</div>
      <p className="empty" style={{ marginBottom: 10 }}>What your gym has. Used to filter exercises and when you create one.</p>
      <ul className="kit-list" aria-label="Your equipment">
        {list.map((k) => (
          <li key={k} className="kit-chip">{equipmentLabel(k)}
            <button type="button" aria-label={`Remove ${equipmentLabel(k)}`} onClick={() => actions.saveProfile({ ...p, equipment: removeEquipment(list, k) })}><IconX size={13} /></button>
          </li>
        ))}
        {!list.length && <li className="empty">Nothing listed.</li>}
      </ul>
      <form className="kit-add" onSubmit={add}>
        <input aria-label="Equipment name" placeholder="e.g. Smith machine" value={name} maxLength={EQUIPMENT_NAME_MAX} autoComplete="off"
          onChange={(e) => { setName(e.target.value); setError(null) }} />
        <button type="submit" className="pill glass"><IconPlus size={16} />Add</button>
      </form>
      {error && <p className="field-error" role="alert">{error}</p>}
    </Glass>
  )
}
