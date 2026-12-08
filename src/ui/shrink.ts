const MAX_SIDE = 1600
const MAX_BYTES = 2 * 1024 * 1024 // the bucket refuses anything bigger

/** The size to draw at: same shape, long side at most 1600 px, never enlarged. */
export function fit(w: number, h: number): { w: number; h: number } {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h))
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

/** Redraws a chosen photo as a JPEG of at most 1600 px. Redrawing also drops the location and other details in the original. */
/** Decodes a photo the right way up; a browser that refuses the orientation option still gets a plain decode. */
export async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (e) {
    if (!(e instanceof TypeError)) throw e
    return createImageBitmap(file)
  }
}

export async function shrinkImage(file: Blob): Promise<{ bytes: ArrayBuffer; w: number; h: number }> {
  const bmp = await decode(file)
  const { w, h } = fit(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  for (const quality of [0.82, 0.6, 0.4]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality))
    if (!blob) break
    if (blob.size <= MAX_BYTES) return { bytes: await blob.arrayBuffer(), w, h }
  }
  throw new Error('Could not make the photo small enough')
}
