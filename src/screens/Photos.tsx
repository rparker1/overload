import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { IconCamera, IconPhotoOff } from '@tabler/icons-react'
import { cloud } from '../data/cloud'
import * as db from '../data/db'
import type { Photo } from '../domain/types'
import { useAuth } from '../state/auth'
import { todayLocal, useStore } from '../state/store'
import { drainPhotos, photoImage } from '../sync/photos'
import { Glass } from '../ui/Glass'
import { Sheet } from '../ui/Sheet'
import { shrinkImage } from '../ui/shrink'

const day = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const longDay = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const blobUrl = (b: ArrayBuffer) => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))

/** A photo's image as a URL: from the phone, else downloaded. undefined while looking, null if it isn't anywhere yet. */
function useImage(id: string, uid: string | null) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let live = true, made: string | null = null
    void (uid ? photoImage(cloud.photos, uid, id) : db.photoBytes(id)).then((b) => {
      if (!live) return
      made = b && blobUrl(b)
      setUrl(made)
    })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [id, uid])
  return url
}

function Tile({ p, uid, onOpen }: { p: Photo; uid: string | null; onOpen(): void }) {
  const url = useImage(p.id, uid)
  return (
    <li>
      <button type="button" className="photo-tile" aria-label={`Photo from ${day(p.date)}`} onClick={onOpen}>
        {url ? <img src={url} alt="" loading="lazy" decoding="async" />
          : url === null && <span className="photo-missing"><IconPhotoOff size={18} />Not here yet</span>}
        <span className="photo-date">{day(p.date)}</span>
      </button>
    </li>
  )
}

function Viewer({ p, uid, onDelete, onClose }: { p: Photo; uid: string | null; onDelete(): void; onClose(): void }) {
  const url = useImage(p.id, uid)
  return (
    <Sheet label={longDay(p.date)} onClose={onClose}>
      <div className="photo-full" style={{ aspectRatio: `${p.w} / ${p.h}` }}>
        {url ? <img src={url} alt={`Progress photo, ${longDay(p.date)}`} />
          : url === null && <span className="photo-missing"><IconPhotoOff size={22} />This photo hasn't reached this phone yet. Check your connection.</span>}
      </div>
      <button type="button" className="btn-primary danger" style={{ marginTop: 14 }} onClick={onDelete}>Delete photo</button>
    </Sheet>
  )
}

/** Progress photos: kept on the phone and in the account's private storage, never shown to friends. */
export function Photos() {
  const { data, actions } = useStore()
  const { user, owner } = useAuth()
  const uid = user?.id ?? owner
  const [photos, setPhotos] = useState<Photo[]>([])
  const [draft, setDraft] = useState<{ bytes: ArrayBuffer; w: number; h: number; url: string; date: string } | null>(null)
  const [open, setOpen] = useState<Photo | null>(null)
  const [error, setError] = useState(false)
  const today = todayLocal()

  // the store reloads when records arrive from the account, so photos from another phone show up too
  useEffect(() => { void db.loadPhotos().then(setPhotos) }, [data])
  const refresh = async () => {
    setPhotos(await db.loadPhotos())
    if (user) void drainPhotos(cloud.photos, user.id)
  }

  const choose = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still fires
    if (!file) return
    setError(false)
    try {
      const s = await shrinkImage(file)
      setDraft({ ...s, url: blobUrl(s.bytes), date: today })
    } catch {
      setError(true)
    }
  }
  const closeDraft = () => { if (draft) URL.revokeObjectURL(draft.url); setDraft(null) }
  const save = async () => {
    if (!draft || draft.date > today) return
    await actions.savePhoto({ id: crypto.randomUUID(), date: draft.date, w: draft.w, h: draft.h }, draft.bytes)
    closeDraft()
    await refresh()
  }
  const remove = async (p: Photo) => {
    if (!confirm(`Delete the photo from ${longDay(p.date)}? This can't be undone.`)) return
    await actions.deletePhoto(p.id)
    setOpen(null)
    await refresh()
  }

  return (
    <Glass>
      <div className="row" style={{ marginBottom: 10 }}>
        <div className="lb"><IconCamera size={15} />Photos</div>
        <label className="pill photo-add">
          Add photo
          <input type="file" accept="image/*" className="visually-hidden" onChange={choose} />
        </label>
      </div>
      {error && <p role="alert" className="auth-error">That photo couldn't be read. Try another.</p>}
      {photos.length
        ? <ul className="photo-grid" aria-label="Photos">{photos.map((p) => <Tile key={p.id} p={p} uid={uid} onOpen={() => setOpen(p)} />)}</ul>
        : <p className="empty">Only you can see these. They're kept on this phone and in your account.</p>}
      {draft && (
        <Sheet label="New photo" onClose={closeDraft}>
          <div className="photo-full" style={{ aspectRatio: `${draft.w} / ${draft.h}` }}><img src={draft.url} alt="The photo you chose" /></div>
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="photo-date" className="lb">Date</label>
            <input id="photo-date" type="date" max={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
          </div>
          <motion.button type="button" className="btn-primary" style={{ marginTop: 12 }} whileTap={{ scale: 0.97 }}
            disabled={!draft.date || draft.date > today} onClick={save}>Save photo</motion.button>
        </Sheet>
      )}
      {open && <Viewer p={open} uid={uid} onDelete={() => remove(open)} onClose={() => setOpen(null)} />}
    </Glass>
  )
}
