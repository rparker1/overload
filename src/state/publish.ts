import { useEffect, useMemo } from 'react'
import { cloud } from '../data/cloud'
import * as db from '../data/db'
import { publicStats } from '../domain/public'
import { rankAll } from '../screens/rankings'
import { useAuth } from './auth'
import { useStore } from './store'

const SETTLE_MS = 1500

/** What friends see of you, computed from this phone's data. */
export function useMyStats() {
  const { data, derived, today } = useStore()
  return useMemo(() => publicStats(data, derived, rankAll(data, derived.metricsByExercise, today)), [data, derived, today])
}

/** Keep `public_stats` in step with the phone: sent a moment after a change, only when it differs from the last send. */
export function usePublishStats() {
  const { user } = useAuth()
  const stats = useMyStats()
  useEffect(() => {
    if (!user) return
    const json = JSON.stringify(stats)
    let live = true
    const send = async () => {
      if (!live || (await db.getSyncMeta('stats')) === json) return
      try {
        await cloud.social.publishStats(user.id, stats)
        await db.setSyncMeta('stats', json)
      } catch { /* offline or signed out: tried again on the next change or when back online */ }
    }
    const t = setTimeout(send, SETTLE_MS)
    window.addEventListener('online', send)
    return () => { live = false; clearTimeout(t); window.removeEventListener('online', send) }
  }, [user, stats])
}
