// Recolours Everkinetic's PNG drawings (kept on wger.de, CC BY-SA 3.0) to match the bundled SVGs:
// light lines on a transparent sheet, shrunk to at most 480 px.
// Usage: node scripts/recolour-png.mjs in.png out.png
import { readFileSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const LINE = [0xf4, 0xf4, 0xf5] // the app's text colour, as in build-guides.mjs

/** 8-bit RGB or RGBA, non-interlaced — all the drawings use these. */
export function decodePng(buf) {
  if (!Buffer.from(buf.subarray(0, 8)).equals(SIG)) throw new Error('not a PNG')
  let width = 0, height = 0, channels = 0
  const idat = []
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4)
      const [depth, colour, , , interlace] = data.subarray(8)
      channels = { 2: 3, 6: 4 }[colour]
      if (depth !== 8 || !channels || interlace) throw new Error(`unsupported PNG (depth ${depth}, colour ${colour}, interlace ${interlace})`)
    }
    if (type === 'IDAT') idat.push(data)
    p += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels
  const px = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[y * stride + x - channels] : 0
      const b = y ? px[(y - 1) * stride + x] : 0
      const c = x >= channels && y ? px[(y - 1) * stride + x - channels] : 0
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]
      px[y * stride + x] = (row[x] + pred) & 255
    }
  }
  const rgba = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = px[i * channels + k]
    rgba[i * 4 + 3] = channels === 4 ? px[i * 4 + 3] : 255
  }
  return { width, height, rgba }
}

export function encodePng({ width, height, rgba }) {
  const chunk = (type, data) => {
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0); td.copy(out, 4); out.writeUInt32BE(crc32(td), 8 + data.length)
    return out
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr.set([8, 6, 0, 0, 0], 8)
  const raw = Buffer.alloc(height * (width * 4 + 1))
  for (let y = 0; y < height; y++) Buffer.from(rgba.subarray(y * width * 4, (y + 1) * width * 4)).copy(raw, y * (width * 4 + 1) + 1)
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

/** Darkness becomes opacity: white → transparent, black → solid light line. */
export function recolourPixels(rgba) {
  const out = new Uint8Array(rgba.length)
  for (let i = 0; i < rgba.length; i += 4) {
    const lum = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
    out.set(LINE, i)
    out[i + 3] = Math.round(((255 - lum) * rgba[i + 3]) / 255)
  }
  return out
}

/** Box-average down by a whole-number factor so the longest side is at most `max`. */
export function shrink(img, max) {
  const f = Math.ceil(Math.max(img.width, img.height) / max)
  if (f <= 1) return img
  const width = Math.floor(img.width / f), height = Math.floor(img.height / f), rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < 4; k++) {
    let t = 0
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) t += img.rgba[((y * f + dy) * img.width + x * f + dx) * 4 + k]
    rgba[(y * width + x) * 4 + k] = Math.round(t / (f * f))
  }
  return { width, height, rgba }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, output] = process.argv.slice(2)
  const img = shrink(decodePng(readFileSync(input)), 480)
  writeFileSync(output, encodePng({ ...img, rgba: recolourPixels(img.rgba) }))
  console.log(`${output}: ${img.width}×${img.height}`)
}
