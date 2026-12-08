import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { IconSearch, IconUserPlus } from '@tabler/icons-react'
import { cloud, type FriendLists, type FriendWorkout, type Person } from '../data/cloud'
import type { PublicStats } from '../domain/public'
import { unitOf } from '../domain/units'
import { useAuth } from '../state/auth'
import { useMyStats } from '../state/publish'
import { useStore } from '../state/store'
import { Glass } from '../ui/Glass'
import { FriendSheet, WorkoutLines, rankText } from './Profile'
import { shortDate } from './common'

type Entry = { person: Person; stats: PublicStats | null; me: boolean }
const SEARCH_WAIT_MS = 250

export function Friends() {
  const { user } = useAuth()
  const { data } = useStore()
  const u = unitOf(data.profile)
  const mine = useMyStats()
  const [lists, setLists] = useState<FriendLists | null>(null)
  const [stats, setStats] = useState<Record<string, PublicStats>>({})
  const [recent, setRecent] = useState<FriendWorkout[]>([])
  const [failed, setFailed] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Person[]>([])
  const [sort, setSort] = useState('level')
  const [open, setOpen] = useState<Entry | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    try {
      const l = await cloud.social.lists(user.id)
      const ids = l.friends.map((f) => f.id)
      const [st, wk] = await Promise.all([cloud.social.stats(ids), cloud.social.workouts(ids, 10)])
      setLists(l); setStats(st); setRecent(wk); setFailed(false)
    } catch { setFailed(true) }
  }, [user])
  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (!user || !query.trim()) { setHits([]); return }
    const t = setTimeout(() => { cloud.social.search(query, user.id).then(setHits, () => setHits([])) }, SEARCH_WAIT_MS)
    return () => clearTimeout(t)
  }, [query, user])

  // kept apart from load failures: the reload after a failed action succeeds and would hide the error
  const act = (job: () => Promise<unknown>) => async () => {
    setActionError(false)
    try { await job() } catch { setActionError(true) }
    await load()
  }

  const entries = useMemo<Entry[]>(() => {
    if (!lists) return []
    const me: Entry = { person: lists.me ?? { id: user?.id ?? '', username: user?.username ?? '', displayName: user?.username ?? 'You' }, stats: mine, me: true }
    return [me, ...lists.friends.map((p) => ({ person: p, stats: stats[p.id] ?? null, me: false }))]
  }, [lists, stats, mine, user])
  const lifts = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of entries) for (const [id, r] of Object.entries(e.stats?.ranks ?? {})) m.set(id, r.name)
    return [...m].sort((a, b) => a[1].localeCompare(b[1]))
  }, [entries])
  const ranked = useMemo(() => {
    const liftScore = (e: Entry) => { const r = e.stats?.ranks[sort]; return !r ? -2 : r.status === 'percentile' ? r.percentile : -1 + (r.index + 1) / (r.count + 1) }
    return [...entries].sort((a, b) => sort === 'level'
      ? (b.stats?.level ?? 0) - (a.stats?.level ?? 0) || (b.stats?.xp ?? 0) - (a.stats?.xp ?? 0)
      : liftScore(b) - liftScore(a))
  }, [entries, sort])

  if (failed && !lists) return <Glass><p className="empty">Can't reach friends right now. Check your connection.</p></Glass>
  if (!lists) return <Glass><p className="empty">Loading friends…</p></Glass>
  const known = (id: string) => lists.friends.some((f) => f.id === id) ? 'Friends' : lists.outgoing.some((f) => f.id === id) ? 'Requested' : null
  const value = (e: Entry) => {
    if (sort === 'level') return e.stats ? `Lv ${e.stats.level} · ${e.stats.xp.toLocaleString('en-GB')} XP` : '—'
    const r = e.stats?.ranks[sort]
    return r ? rankText(r) : '—'
  }

  return (
    <>
      {failed && <p className="toast-inline">Can't reach friends right now. Check your connection.</p>}
      {actionError && <p role="alert" className="auth-error">That didn't go through. Try again.</p>}
      <Glass>
        <div className="lb" style={{ marginBottom: 8 }}><IconUserPlus size={15} />Add friend</div>
        <div className="field search-field">
          <IconSearch size={16} aria-hidden="true" />
          <input aria-label="Find by username" placeholder="Find by username" autoCapitalize="none" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {hits.length > 0 && (
          <ul className="people" aria-label="Search results">
            {hits.map((p) => (
              <li key={p.id}><span><b>{p.displayName}</b> <span className="lb">@{p.username}</span></span>
                {known(p.id) ? <span className="lb">{known(p.id)}</span>
                  : <button type="button" className="pill glass" onClick={act(() => cloud.social.request(p.username))}>Add</button>}</li>
            ))}
          </ul>
        )}
        {query.trim() && hits.length === 0 && <p className="empty" style={{ marginTop: 8 }}>No one with that username yet.</p>}
      </Glass>
      {lists.incoming.length > 0 && (
        <Glass glow>
          <div className="lb" style={{ marginBottom: 6 }}>Friend requests</div>
          <ul className="people" aria-label="Friend requests">
            {lists.incoming.map((p) => (
              <li key={p.id}><span><b>{p.displayName}</b> <span className="lb">@{p.username}</span></span>
                <span className="row" style={{ gap: 6 }}>
                  <button type="button" className="pill on" aria-label={`Accept ${p.displayName}`} onClick={act(() => cloud.social.accept(user!.id, p.id))}>Accept</button>
                  <button type="button" className="pill glass" aria-label={`Decline ${p.displayName}`} onClick={act(() => cloud.social.remove(user!.id, p.id))}>Decline</button>
                </span></li>
            ))}
          </ul>
        </Glass>
      )}
      {lists.outgoing.length > 0 && (
        <Glass>
          <div className="lb" style={{ marginBottom: 6 }}>Sent requests</div>
          <ul className="people" aria-label="Sent requests">
            {lists.outgoing.map((p) => (
              <li key={p.id}><span><b>{p.displayName}</b> <span className="lb">@{p.username}</span></span>
                <span className="row" style={{ gap: 8 }}><span className="lb">Requested</span>
                  <button type="button" className="pill glass" aria-label={`Cancel request to ${p.displayName}`} onClick={act(() => cloud.social.remove(user!.id, p.id))}>Cancel</button></span></li>
            ))}
          </ul>
        </Glass>
      )}
      <Glass>
        <div className="row" style={{ marginBottom: 6 }}>
          <div className="lb">Leaderboard</div>
          <select aria-label="Sort by" className="sort-pick" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="level">Level</option>
            {lifts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <ol className="board" aria-label="Leaderboard">
          {ranked.map((e, i) => (
            <li key={e.person.id} data-name={e.person.displayName}>
              <button type="button" className={`board-row${e.me ? ' me' : ''}`} onClick={() => setOpen(e)}>
                <span className="num board-pos">{i + 1}</span>
                <span className="board-name">{e.person.displayName}{e.me && <span className="lb"> (you)</span>}</span>
                <span className="num board-val">{value(e)}</span>
              </button>
            </li>
          ))}
        </ol>
        {lists.friends.length === 0 && <p className="empty" style={{ marginTop: 8 }}>Add friends by username to see how you compare.</p>}
      </Glass>
      {recent.length > 0 && (
        <Glass>
          <div className="lb" style={{ marginBottom: 6 }}>Recent from friends</div>
          {recent.map(({ userId, workout }) => {
            const who = lists.friends.find((f) => f.id === userId)
            return (
              <div key={`${userId}:${workout.id}`} className="profile-wk">
                <div className="row"><b>{who?.displayName ?? 'A friend'}</b><span className="lb">{shortDate(workout.date)}</span></div>
                <WorkoutLines workout={workout} exercises={[]} u={u} />
              </div>
            )
          })}
        </Glass>
      )}
      <AnimatePresence>
        {open && (
          <FriendSheet key={open.person.id} person={open.person} stats={open.stats} u={u} onClose={() => setOpen(null)}
            onRemove={open.me ? undefined : act(async () => { await cloud.social.remove(user!.id, open.person.id); setOpen(null) })} />
        )}
      </AnimatePresence>
      <motion.p className="empty" style={{ textAlign: 'center', margin: '4px 0 12px' }}>Friends see your level, ranks, records and workouts. Never your bodyweight or photos. Ranks can hint at your weight class and age bracket.</motion.p>
    </>
  )
}
