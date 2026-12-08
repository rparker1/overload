import type { PhotoFiles } from '../data/cloud'
import * as db from '../data/db'

let running: Promise<void> | null = null
let next: { files: PhotoFiles; userId: string } | null = null

/** Send waiting images and removals to the account. A job that fails (offline, signed out) waits for the next drain. */
export function drainPhotos(files: PhotoFiles, userId: string): Promise<void> {
  next = { files, userId }
  return (running ??= (async () => {
    while (next) {
      const { files, userId } = next
      next = null
      await once(files, userId)
    }
  })().finally(() => {
    running = null
    if (next) void drainPhotos(next.files, next.userId) // asked for just as the last pass ended
  }))
}

async function once(files: PhotoFiles, userId: string) {
  for (const j of await db.photoJobs()) {
    try {
      if (j.state === 'upload') {
        const bytes = await db.photoBytes(j.id)
        if (bytes) await files.upload(userId, j.id, bytes)
      } else await files.remove(userId, j.id)
      await db.photoJobDone(j.id, j.state)
    } catch {
      return // most likely offline or signed out; everything left is tried again next time
    }
  }
}

/** The image from the phone, else from the account (then kept); null if neither has it right now. */
export async function photoImage(files: PhotoFiles, userId: string, id: string): Promise<ArrayBuffer | null> {
  const local = await db.photoBytes(id)
  if (local) return local
  try {
    const bytes = await files.download(userId, id)
    await db.cachePhoto(id, bytes)
    return bytes
  } catch {
    return null
  }
}
