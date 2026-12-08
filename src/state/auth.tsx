import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cloud, type AuthApi, type AuthUser } from '../data/cloud'
import * as db from '../data/db'
import { OwnerConflict, createSync, type SyncStatus } from '../sync/engine'
import { drainPhotos, pausePhotos } from '../sync/photos'

type Sync = ReturnType<typeof createSync>
type Auth = {
  /** The signed-in user; null while signed out or while the session can't be refreshed (offline). */
  user: AuthUser | null
  /** The account this phone's data belongs to; the app stays open for it even without a live session. */
  owner: string | null
  auth: AuthApi
  sync: Sync | null
  status: SyncStatus
  /** A reason the last sign-in was turned away, shown on the sign-in screen. */
  notice: string | null
  /** True when the user asked to sign in again from Settings. */
  wantSignIn: boolean
  setWantSignIn(v: boolean): void
  /** The store registers its reload here, so records arriving from the account show at once. */
  setOnApplied(fn: () => void): void
  /** Sign out and clear this phone; the app shows nothing until both are done. */
  signOut(): Promise<void>
  deleteAccount(): Promise<void>
  /** Send waiting photo images, once this phone is confirmed as the signed-in account's. */
  sendPhotos(): Promise<void>
}

const IDLE: SyncStatus = { state: 'synced', waiting: 0 }
const Ctx = createContext<Auth>({
  user: null, owner: null, auth: cloud.auth, sync: null, status: IDLE, notice: null, wantSignIn: false,
  setWantSignIn() {}, setOnApplied() {}, async signOut() {}, async deleteAccount() {}, async sendPhotos() {},
})
export const INTRO_SEEN = 'overload:intro'
const FIRST_PULL_WAIT_MS = 4000

export function AuthProvider({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  const [owner, setOwner] = useState<string | null | undefined>(undefined)
  const [sync, setSync] = useState<Sync | null>(null)
  const [readyFor, setReadyFor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<SyncStatus>(IDLE)
  const [notice, setNotice] = useState<string | null>(null)
  const [wantSignIn, setWantSignIn] = useState(false)
  const applied = useRef<(() => void) | null>(null), missed = useRef(false), engine = useRef<Sync | null>(null)

  useEffect(() => {
    let live = true
    db.getSyncMeta('owner').then((o) => { if (live) setOwner(o) })
    cloud.auth.current().then((u) => { if (live) setUser((was) => was === undefined ? u : was) })
    const off = cloud.auth.onChange((u) => { setUser(u); if (u) { setWantSignIn(false); setNotice(null) } })
    return () => { live = false; off() }
  }, [])

  // a phone that owns data keeps syncing as that account; pushes simply wait until the session is back
  const uid = user?.id ?? owner ?? undefined
  useEffect(() => {
    setStatus(IDLE)
    if (!uid) { setSync(null); return }
    const onApplied = () => { if (applied.current) applied.current(); else missed.current = true }
    const s = createSync({ remote: cloud.remote, userId: uid, onApplied })
    engine.current = s
    const off = s.onStatus(setStatus)
    setSync(s)
    let live = true
    const started = s.start().then(() => { if (live) setOwner(uid) }, async (e) => {
      if (!(e instanceof OwnerConflict)) return
      setNotice(e.message)
      setWantSignIn(true)
      await cloud.auth.signOut()
    })
    // wait briefly for the account's data so a new phone doesn't flash the setup screen; slow networks catch up after
    Promise.race([started, new Promise((r) => setTimeout(r, FIRST_PULL_WAIT_MS))]).finally(() => { if (live) setReadyFor(uid) })
    return () => { live = false; off(); void s.stop() }
  }, [uid])

  // images need a session, and only go once the sync engine has confirmed this phone's data is that account's
  const mine = user && owner === user.id ? user.id : null
  const sendPhotos = useCallback(async () => { if (mine) await drainPhotos(cloud.photos, mine) }, [mine])
  useEffect(() => {
    if (!mine) return
    const go = () => { if (document.visibilityState !== 'hidden') void sendPhotos() }
    go()
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', go)
    return () => { window.removeEventListener('online', go); document.removeEventListener('visibilitychange', go) }
  }, [mine, sendPhotos])
  useEffect(() => { if (status.state === 'synced') void sendPhotos() }, [status.state, sendPhotos]) // after each good sync

  const setOnApplied = useCallback((fn: () => void) => {
    applied.current = fn
    if (missed.current) { missed.current = false; fn() }
  }, [])

  const forget = async () => {
    setOwner(null) // first, so signing out doesn't start an engine for the old owner
    await cloud.auth.signOut()
    await engine.current?.stop()
    await db.clearAllLocal()
    localStorage.setItem(INTRO_SEEN, '1')
  }
  const signOut = useCallback(async () => {
    setBusy(true)
    try { await forget() } finally { setBusy(false) }
  }, [])
  const deleteAccount = useCallback(async () => {
    const resume = await pausePhotos() // no upload may land after the files are removed
    try {
      await cloud.auth.deleteAccount() // if this fails nothing else has changed, and the user sees why
      setBusy(true)
      await forget()
    } finally { resume(); setBusy(false) }
  }, [])

  const value = useMemo<Auth>(() => ({
    user: user ?? null, owner: owner ?? null, auth: cloud.auth, sync, status, notice, wantSignIn, setWantSignIn, setOnApplied, signOut, deleteAccount, sendPhotos,
  }), [user, owner, sync, status, notice, wantSignIn, setOnApplied, signOut, deleteAccount, sendPhotos])
  // with an owner the app opens at once; finding the session can take a while with no signal
  if (owner === undefined || (user === undefined && !owner) || busy || (uid && readyFor !== uid)) return <>{fallback}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
