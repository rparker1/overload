import type { PhotoFiles } from '../data/cloud'
import * as db from '../data/db'

let running: Promise<void> | null = null
let next: { files: PhotoFiles; userId: string } | null = null
let paused = false

/** Send waiting images and removals to the account. A job that fails (offline, signed out) waits for the next drain. */
export function drainPhotos(files: PhotoFiles, userId: string): Promise<void> {
  if (paused) return Promise.resolve()
  next = { files, userId }
  return (running ??= (async () => {
    while (next && !paused) {
      const { files, userId } = next
      next = null
      await once(files, userId)
    }
  })().finally(() => {
    running = null
    if (next && !paused) void drainPhotos(next.files, next.userId) // asked for just as the last pass ended
  }))
}

/** Stop sending (while the account is being deleted, say). Resolves once a pass under way has finished, with a function to start again. */
export async function pausePhotos(): Promise<() => void> {
  paused = true
  next = null
  await running
  return () => { paused = false }
}

async function once(files: PhotoFiles, userId: string) {
  for (const j of await db.photoJobs()) {
    if (paused) return
    try {
      if (j.state === 'upload') {
        const bytes = await db.photoBytes(j.id)
        if (bytes) await files.upload(userId, j.id, bytes)
      } else await files.remove(userId, j.id)
      await db.photoJobDone(j.id, j.state)
    } catch {
      // offline, signed out or a server hiccup: this one waits for the next drain, the rest still go
    }
  }
}

const MAX_DOWNLOADS = 4
let downloading = 0
const queue: (() => void)[] = []
/** A grid of photos on a new phone shouldn't fetch them all at once. */
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (downloading >= MAX_DOWNLOADS) await new Promise<void>((r) => queue.push(r))
  downloading++
  try { return await fn() } finally { downloading--; queue.shift()?.() }
}

/** The image from the phone, else from the account (then kept); null if neither has it right now. */
export async function photoImage(files: PhotoFiles, userId: string, id: string): Promise<ArrayBuffer | null> {
  const local = await db.photoBytes(id)
  if (local) return local
  try {
    const bytes = await limited(() => files.download(userId, id))
    await db.cachePhoto(id, bytes)
    return bytes
  } catch {
    return null
  }
}
