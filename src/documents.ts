import type { BrushShape, PixelFile } from './model'

/** 1ファイル分のピクセルデータ（RGBA）と履歴 */
export type PixelDoc = {
  id: string
  width: number
  height: number
  pixels: Uint8ClampedArray<ArrayBuffer>
  /** pixels と同じバッファを 1px = 32bit で見るビュー */
  u32: Uint32Array<ArrayBuffer>
  undo: Uint8ClampedArray<ArrayBuffer>[]
  redo: Uint8ClampedArray<ArrayBuffer>[]
}

const MAX_HISTORY = 100
const docs = new Map<string, PixelDoc>()

// ---------- 変更の通知（ローカル保存用） ----------

type DocListener = (doc: PixelDoc) => void
let listener: DocListener | null = null

/** ピクセルが変わるたびに呼ばれる関数を登録 */
export function onDocChange(fn: DocListener) {
  listener = fn
}

const changed = (doc: PixelDoc) => listener?.(doc)

function makeDoc(id: string, width: number, height: number, pixels: Uint8ClampedArray<ArrayBuffer>): PixelDoc {
  return { id, width, height, pixels, u32: new Uint32Array(pixels.buffer), undo: [], redo: [] }
}

export function getDoc(file: PixelFile): PixelDoc {
  let doc = docs.get(file.id)
  if (!doc) {
    doc = makeDoc(file.id, file.width, file.height, new Uint8ClampedArray(file.width * file.height * 4))
    docs.set(file.id, doc)
  }
  return doc
}

/** 保存済みのデータを読み込む（起動時） */
export function hydrateDoc(id: string, width: number, height: number, pixels: Uint8ClampedArray<ArrayBuffer>) {
  docs.set(id, makeDoc(id, width, height, pixels))
}

export function deleteDoc(id: string) {
  docs.delete(id)
}

/** 編集前の状態を履歴に積む（変化がなければ積まない） */
export function commitHistory(doc: PixelDoc, before: Uint8ClampedArray<ArrayBuffer>) {
  if (before.every((v, i) => v === doc.pixels[i])) return
  doc.undo.push(before)
  if (doc.undo.length > MAX_HISTORY) doc.undo.shift()
  doc.redo = []
  changed(doc)
}

export function undo(doc: PixelDoc) {
  const prev = doc.undo.pop()
  if (!prev) return false
  doc.redo.push(doc.pixels.slice())
  doc.pixels.set(prev)
  changed(doc)
  return true
}

export function redo(doc: PixelDoc) {
  const next = doc.redo.pop()
  if (!next) return false
  doc.undo.push(doc.pixels.slice())
  doc.pixels.set(next)
  changed(doc)
  return true
}

// ---------- 色 ----------

/** '#rrggbb' → リトルエンディアンの RGBA 32bit 値 */
export function hexToU32(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
}

/** 透明なら null */
export function u32ToHex(v: number): string | null {
  if (v >>> 24 === 0) return null
  const r = v & 255
  const g = (v >> 8) & 255
  const b = (v >> 16) & 255
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')
}

export const TRANSPARENT = 0

// ---------- 描画プリミティブ ----------

export function setPixel(doc: PixelDoc, x: number, y: number, color: number) {
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return
  doc.u32[y * doc.width + x] = color
}

export function getPixel(doc: PixelDoc, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null
  return doc.u32[y * doc.width + x]
}

export type Plot = (x: number, y: number) => void

const stampCache = new Map<string, [number, number][]>()

/** ブラシの形（中心からのオフセット一覧） */
function stampOffsets(size: number, shape: BrushShape): [number, number][] {
  const key = `${size}:${shape}`
  let offs = stampCache.get(key)
  if (!offs) {
    offs = []
    const start = -Math.floor((size - 1) / 2)
    const r2 = (size / 2 - 0.25) ** 2
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const cx = i - (size - 1) / 2
        const cy = j - (size - 1) / 2
        if (shape === 'square' || cx * cx + cy * cy <= r2) offs.push([start + i, start + j])
      }
    }
    stampCache.set(key, offs)
  }
  return offs
}

/** 指定サイズ・形のブラシで 1 点を打つ関数を返す */
export function brush(doc: PixelDoc, color: number, size: number, shape: BrushShape): Plot {
  if (size <= 1) return (x, y) => setPixel(doc, x, y, color)
  const offs = stampOffsets(size, shape)
  return (x, y) => {
    for (const [dx, dy] of offs) setPixel(doc, x + dx, y + dy, color)
  }
}

/** ブラシの左上オフセット（カーソル表示用） */
export const brushOrigin = (size: number) => -Math.floor((size - 1) / 2)

/** ブレゼンハムの直線 */
export function drawLine(x0: number, y0: number, x1: number, y1: number, plot: Plot) {
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (;;) {
    plot(x0, y0)
    if (x0 === x1 && y0 === y1) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x0 += sx
    }
    if (e2 <= dx) {
      err += dx
      y0 += sy
    }
  }
}

/** 矩形。fill を渡すと内側も塗る */
export function drawRect(x0: number, y0: number, x1: number, y1: number, plot: Plot, fill?: Plot) {
  const [l, r] = x0 < x1 ? [x0, x1] : [x1, x0]
  const [t, b] = y0 < y1 ? [y0, y1] : [y1, y0]
  if (fill) {
    for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) fill(x, y)
  }
  for (let x = l; x <= r; x++) {
    plot(x, t)
    plot(x, b)
  }
  for (let y = t; y <= b; y++) {
    plot(l, y)
    plot(r, y)
  }
}

/** 矩形に内接する楕円。fill を渡すと内側も塗る */
export function drawEllipse(x0: number, y0: number, x1: number, y1: number, plot: Plot, fill?: Plot) {
  const points: [number, number][] = []
  ellipsePoints(x0, y0, x1, y1, (x, y) => points.push([x, y]))
  if (fill) {
    const rows = new Map<number, [number, number]>()
    for (const [x, y] of points) {
      const r = rows.get(y)
      rows.set(y, r ? [Math.min(r[0], x), Math.max(r[1], x)] : [x, x])
    }
    for (const [y, [l, r]] of rows) for (let x = l; x <= r; x++) fill(x, y)
  }
  for (const [x, y] of points) plot(x, y)
}

/** Alois Zingl のアルゴリズム */
function ellipsePoints(x0: number, y0: number, x1: number, y1: number, plot: Plot) {
  let a = Math.abs(x1 - x0)
  const b = Math.abs(y1 - y0)
  let b1 = b & 1
  let dx = 4 * (1 - a) * b * b
  let dy = 4 * (b1 + 1) * a * a
  let err = dx + dy + b1 * a * a
  if (x0 > x1) {
    x0 = x1
    x1 += a
  }
  if (y0 > y1) y0 = y1
  y0 += (b + 1) >> 1
  y1 = y0 - b1
  a = 8 * a * a
  b1 = 8 * b * b
  do {
    plot(x1, y0)
    plot(x0, y0)
    plot(x0, y1)
    plot(x1, y1)
    const e2 = 2 * err
    if (e2 <= dy) {
      y0++
      y1--
      err += dy += a
    }
    if (e2 >= dx || 2 * err > dy) {
      x0++
      x1--
      err += dx += b1
    }
  } while (x0 <= x1)
  while (y0 - y1 <= b) {
    plot(x0 - 1, y0)
    plot(x1 + 1, y0++)
    plot(x0 - 1, y1)
    plot(x1 + 1, y1--)
  }
}

/** 塗りつぶし。contiguous=false なら同じ色をすべて置き換える */
export function floodFill(doc: PixelDoc, x: number, y: number, color: number, contiguous = true) {
  const target = getPixel(doc, x, y)
  if (target === null || target === color) return
  const { width, height, u32 } = doc
  if (!contiguous) {
    for (let i = 0; i < u32.length; i++) if (u32[i] === target) u32[i] = color
    return
  }
  const stack = [y * width + x]
  while (stack.length) {
    const i = stack.pop()!
    if (u32[i] !== target) continue
    u32[i] = color
    const px = i % width
    if (px > 0) stack.push(i - 1)
    if (px < width - 1) stack.push(i + 1)
    if (i >= width) stack.push(i - width)
    if (i < width * (height - 1)) stack.push(i + width)
  }
}

// ---------- 作成・読み書き ----------

/** ピクセルデータを指定してドキュメントを作る（画像変換・.pia 読み込み用） */
export function createDoc(file: PixelFile, pixels: Uint8ClampedArray<ArrayBuffer>) {
  const doc = makeDoc(file.id, file.width, file.height, new Uint8ClampedArray(pixels))
  docs.set(file.id, doc)
  changed(doc)
}

/**
 * .pia ファイル形式（JSON）
 * { "format": "pia", "version": 1, "width": 16, "height": 16, "pixels": "<RGBA を base64>" }
 */
export function serializePia(doc: PixelDoc): string {
  let bin = ''
  const bytes = new Uint8Array(doc.pixels.buffer)
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return JSON.stringify({ format: 'pia', version: 1, width: doc.width, height: doc.height, pixels: btoa(bin) })
}

export function parsePia(text: string): { width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer> } {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('.pia ファイルとして読み込めませんでした')
  }
  const o = json as { format?: unknown; width?: unknown; height?: unknown; pixels?: unknown }
  if (o.format !== 'pia') throw new Error('.pia ファイルではありません')
  const { width, height, pixels } = o
  if (!Number.isInteger(width) || !Number.isInteger(height) || typeof pixels !== 'string') {
    throw new Error('.pia ファイルの内容が壊れています')
  }
  const w = width as number
  const h = height as number
  if (w < 1 || h < 1 || w > 4096 || h > 4096) throw new Error('サイズが大きすぎるか不正です')
  const bin = atob(pixels)
  if (bin.length !== w * h * 4) throw new Error('ピクセルデータの長さがサイズと合いません')
  const out = new Uint8ClampedArray(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return { width: w, height: h, pixels: out }
}

// ---------- 拡大・縮小 ----------

export const MAX_DOC_SIZE = 4096

export type ScaleSpec =
  | { direction: 'up'; factor: number }
  | { direction: 'down'; factor: number; method: 'mode' | 'topleft' }

/** 1px を factor×factor px に拡大（最近傍なのでドットはぼやけない） */
function scaleUp(doc: PixelDoc, f: number) {
  const w = doc.width * f
  const h = doc.height * f
  const out = new Uint32Array(w * h)
  for (let y = 0; y < h; y++) {
    const row = ((y / f) | 0) * doc.width
    for (let x = 0; x < w; x++) out[y * w + x] = doc.u32[row + ((x / f) | 0)]
  }
  return out
}

/** factor×factor のブロックを 1px にまとめる */
function scaleDown(doc: PixelDoc, f: number, method: 'mode' | 'topleft') {
  const w = doc.width / f
  const h = doc.height / f
  const out = new Uint32Array(w * h)
  const counts = new Map<number, number>()
  for (let by = 0; by < h; by++) {
    for (let bx = 0; bx < w; bx++) {
      const first = doc.u32[by * f * doc.width + bx * f]
      if (method === 'topleft') {
        out[by * w + bx] = first
        continue
      }
      counts.clear()
      let best = first
      let bestN = 0
      for (let y = 0; y < f; y++) {
        for (let x = 0; x < f; x++) {
          const c = doc.u32[(by * f + y) * doc.width + bx * f + x]
          const n = (counts.get(c) ?? 0) + 1
          counts.set(c, n)
          if (n > bestN) {
            bestN = n
            best = c
          }
        }
      }
      out[by * w + bx] = best
    }
  }
  return out
}

export function scaledSize(doc: { width: number; height: number }, s: ScaleSpec) {
  return s.direction === 'up'
    ? { width: doc.width * s.factor, height: doc.height * s.factor }
    : { width: doc.width / s.factor, height: doc.height / s.factor }
}

export function scaledPixels(doc: PixelDoc, s: ScaleSpec): Uint8ClampedArray<ArrayBuffer> {
  const out = s.direction === 'up' ? scaleUp(doc, s.factor) : scaleDown(doc, s.factor, s.method)
  return new Uint8ClampedArray(out.buffer)
}

/** 縮小できる倍率（幅と高さの公約数、2 以上） */
export function downFactors(width: number, height: number): number[] {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const g = gcd(width, height)
  const out: number[] = []
  for (let f = 2; f <= g; f++) if (g % f === 0) out.push(f)
  return out
}

/** 複数の色が混ざっているブロックの数 */
export function mixedBlocks(doc: PixelDoc, f: number): number {
  let mixed = 0
  for (let by = 0; by < doc.height / f; by++) {
    for (let bx = 0; bx < doc.width / f; bx++) {
      const first = doc.u32[by * f * doc.width + bx * f]
      outer: for (let y = 0; y < f; y++) {
        for (let x = 0; x < f; x++) {
          if (doc.u32[(by * f + y) * doc.width + bx * f + x] !== first) {
            mixed++
            break outer
          }
        }
      }
    }
  }
  return mixed
}

/** すべてのブロックが 1 色になる最大の倍率（拡大された絵の元の倍率） */
export function detectScale(doc: PixelDoc): number | null {
  const fs = downFactors(doc.width, doc.height).reverse()
  return fs.find((f) => mixedBlocks(doc, f) === 0) ?? null
}

/** ドキュメント自体のサイズを変える（元に戻す履歴はリセット） */
export function resizeDocInPlace(file: PixelFile, s: ScaleSpec) {
  const doc = getDoc(file)
  const pixels = scaledPixels(doc, s)
  const { width, height } = scaledSize(doc, s)
  Object.assign(doc, makeDoc(doc.id, width, height, pixels))
  changed(doc)
}

/** PNG として書き出す */
export async function toPng(doc: PixelDoc): Promise<Blob> {
  const canvas = new OffscreenCanvas(doc.width, doc.height)
  canvas.getContext('2d')!.putImageData(new ImageData(doc.pixels.slice(), doc.width, doc.height), 0, 0)
  return canvas.convertToBlob({ type: 'image/png' })
}
