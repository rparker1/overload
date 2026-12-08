import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cloud, type AuthApi, type AuthUser } from '../data/cloud'
import * as db from '../data/db'
import { createSync, type SyncStatus } from '../sync/engine'

type Sync = ReturnType<typeof createSync>
type Auth = {
  user: AuthUser | null
  auth: AuthApi
  sync: Sync | null
  status: SyncStatus
  /** The store registers its reload here, so records arriving from the account show at once. */
  setOnApplied(fn: () => void): void
  /** Sign out and clear this phone; the app shows nothing until both are done. */
  signOut(): Promise<void>
  deleteAccount(): Promise<void>
}

const IDLE: SyncStatus = { state: 'synced', waiting: 0 }
const Ctx = createContext<Auth>({
  user: null, auth: cloud.auth, sync: null, status: IDLE,
  setOnApplied() {}, async signOut() {}, async deleteAccount() {},
})
export const INTRO_SEEN = 'overload:intro'
const FIRST_PULL_WAIT_MS = 4000

export function AuthProvider({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  const [sync, setSync] = useState<Sync | null>(null)
  const [readyFor, setReadyFor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<SyncStatus>(IDLE)
  const applied = useRef<(() => void) | null>(null), missed = useRef(false)

  useEffect(() => {
    let live = true
    cloud.auth.current().then((u) => { if (live) setUser((was) => was === undefined ? u : was) })
    const off = cloud.auth.onChange((u) => setUser(u))
    return () => { live = false; off() }
  }, [])

  const uid = user?.id
  useEffect(() => {
    setStatus(IDLE)
    if (!uid) { setSync(null); return }
    const onApplied = () => { if (applied.current) applied.current(); else missed.current = true }
    const s = createSync({ remote: cloud.remote, userId: uid, onApplied })
    const off = s.onStatus(setStatus)
    setSync(s)
    let live = true
    // wait briefly for the account's data so a new phone doesn't flash the setup screen; slow networks catch up after
    Promise.race([s.start(), new Promise((r) => setTimeout(r, FIRST_PULL_WAIT_MS))])
      .catch(() => {}).finally(() => { if (live) setReadyFor(uid) })
    return () => { live = false; off(); s.stop() }
  }, [uid])

  const setOnApplied = useCallback((fn: () => void) => {
    applied.current = fn
    if (missed.current) { missed.current = false; fn() }
  }, [])

  const leave = useCallback(async (step: () => Promise<void>) => {
    setBusy(true)
    try {
      sync?.stop()
      await step()
      localStorage.setItem(INTRO_SEEN, '1')
    } finally { setBusy(false) }
  }, [sync])
  const signOut = useCallback(() => leave(async () => { await cloud.auth.signOut(); await db.clearAllLocal() }), [leave])
  const deleteAccount = useCallback(() => leave(async () => {
    await cloud.auth.deleteAccount()
    await db.clearAllLocal()
    await cloud.auth.signOut().catch(() => {}) // the account is already gone; this only forgets it on the phone
  }), [leave])

  const value = useMemo<Auth>(() => ({ user: user ?? null, auth: cloud.auth, sync, status, setOnApplied, signOut, deleteAccount }),
    [user, sync, status, setOnApplied, signOut, deleteAccount])
  if (user === undefined || busy || (user && readyFor !== user.id)) return <>{fallback}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
