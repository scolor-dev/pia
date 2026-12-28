/** 画像（ぼやけた AI ドット絵など）を網目に沿ってドット絵に変換する */

export type SampleMode = 'center' | 'average' | 'mode'

export type Grid = { x: number; y: number; cell: number; cols: number; rows: number }

export type PixelateOptions = {
  mode: SampleMode
  /** セルの中心から何割の範囲を見るか（0.1〜1）。境界のにじみを避けるため */
  sampleRatio: number
  /** これ未満の不透明度は透明にする（0〜255） */
  alphaThreshold: number
  /** 色数をこの数までまとめる（0 ならまとめない） */
  maxColors: number
  /** 指定するとこのパレットの最も近い色に置き換える */
  palette: string[] | null
}

export type PixelateResult = { pixels: Uint8ClampedArray<ArrayBuffer>; colors: string[] }

type RGB = [number, number, number]

export function pixelate(src: ImageData, g: Grid, o: PixelateOptions): PixelateResult {
  const out = new Uint8ClampedArray(g.cols * g.rows * 4)
  const { width: W, height: H, data } = src

  for (let j = 0; j < g.rows; j++) {
    for (let i = 0; i < g.cols; i++) {
      const cx = g.x + (i + 0.5) * g.cell
      const cy = g.y + (j + 0.5) * g.cell
      const o4 = (j * g.cols + i) * 4
      let rgba: [number, number, number, number] | null

      if (o.mode === 'center') {
        const px = Math.floor(cx)
        const py = Math.floor(cy)
        rgba = px < 0 || py < 0 || px >= W || py >= H ? null : read(data, (py * W + px) * 4)
      } else {
        const half = Math.max(0.5, (g.cell * o.sampleRatio) / 2)
        const x0 = Math.max(0, Math.floor(cx - half))
        const x1 = Math.min(W - 1, Math.ceil(cx + half) - 1)
        const y0 = Math.max(0, Math.floor(cy - half))
        const y1 = Math.min(H - 1, Math.ceil(cy + half) - 1)
        rgba = o.mode === 'average' ? average(data, W, x0, y0, x1, y1) : modeColor(data, W, x0, y0, x1, y1, o.alphaThreshold)
      }

      if (rgba && rgba[3] >= o.alphaThreshold) {
        out[o4] = rgba[0]
        out[o4 + 1] = rgba[1]
        out[o4 + 2] = rgba[2]
        out[o4 + 3] = 255
      }
    }
  }

  if (o.maxColors > 0) reduceColors(out, o.maxColors)
  if (o.palette && o.palette.length) mapToPalette(out, o.palette.map(hexToRgb))

  return { pixels: out, colors: usedColors(out) }
}

const read = (d: Uint8ClampedArray, i: number) => [d[i], d[i + 1], d[i + 2], d[i + 3]] as [number, number, number, number]

/** 不透明度で重み付けした平均 */
function average(d: Uint8ClampedArray, W: number, x0: number, y0: number, x1: number, y1: number) {
  let r = 0
  let g = 0
  let b = 0
  let a = 0
  let n = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4
      const al = d[i + 3]
      r += d[i] * al
      g += d[i + 1] * al
      b += d[i + 2] * al
      a += al
      n++
    }
  }
  if (!n) return null
  if (!a) return [0, 0, 0, 0] as [number, number, number, number]
  return [r / a, g / a, b / a, a / n] as [number, number, number, number]
}

/** セル内で一番多い色（近い色はまとめて数え、その平均を返す） */
function modeColor(d: Uint8ClampedArray, W: number, x0: number, y0: number, x1: number, y1: number, alphaMin: number) {
  const buckets = new Map<number, [number, number, number, number]>()
  let total = 0
  let opaque = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4
      total++
      if (d[i + 3] < alphaMin) continue
      opaque++
      const key = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)
      const bk = buckets.get(key)
      if (bk) {
        bk[0] += d[i]
        bk[1] += d[i + 1]
        bk[2] += d[i + 2]
        bk[3]++
      } else buckets.set(key, [d[i], d[i + 1], d[i + 2], 1])
    }
  }
  if (!total) return null
  if (opaque * 2 < total) return [0, 0, 0, 0] as [number, number, number, number]
  let best: [number, number, number, number] | null = null
  for (const bk of buckets.values()) if (!best || bk[3] > best[3]) best = bk
  return [best![0] / best![3], best![1] / best![3], best![2] / best![3], 255] as [number, number, number, number]
}

/** 人の見た目に近い RGB 距離（redmean） */
function dist(a: RGB, b: RGB) {
  const rm = (a[0] + b[0]) / 2
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db
}

/** k-means で色数を減らす（初期値は最も離れた色から順に選ぶので、結果は毎回同じ） */
function reduceColors(px: Uint8ClampedArray, k: number) {
  const counts = new Map<number, number>()
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue
    const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  if (counts.size <= k) return

  const points = [...counts].map(([c, w]) => ({ c: [(c >> 16) & 255, (c >> 8) & 255, c & 255] as RGB, w }))
  points.sort((a, b) => b.w - a.w)

  const centers: RGB[] = [[...points[0].c]]
  const minD = points.map((p) => dist(p.c, centers[0]))
  while (centers.length < k) {
    let bi = 0
    for (let i = 1; i < points.length; i++) if (minD[i] > minD[bi]) bi = i
    centers.push([...points[bi].c])
    for (let i = 0; i < points.length; i++) minD[i] = Math.min(minD[i], dist(points[i].c, centers[centers.length - 1]))
  }

  const assign = new Int32Array(points.length)
  for (let iter = 0; iter < 12; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0])
    points.forEach((p, i) => {
      let best = 0
      let bd = Infinity
      centers.forEach((c, ci) => {
        const d = dist(p.c, c)
        if (d < bd) {
          bd = d
          best = ci
        }
      })
      assign[i] = best
      const s = sums[best]
      s[0] += p.c[0] * p.w
      s[1] += p.c[1] * p.w
      s[2] += p.c[2] * p.w
      s[3] += p.w
    })
    sums.forEach((s, ci) => {
      if (s[3]) centers[ci] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]
    })
  }

  const lookup = new Map<number, RGB>()
  points.forEach((p, i) => lookup.set((p.c[0] << 16) | (p.c[1] << 8) | p.c[2], centers[assign[i]].map(Math.round) as RGB))
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue
    const c = lookup.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])!
    px[i] = c[0]
    px[i + 1] = c[1]
    px[i + 2] = c[2]
  }
}

function mapToPalette(px: Uint8ClampedArray, pal: RGB[]) {
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue
    const c: RGB = [px[i], px[i + 1], px[i + 2]]
    let best = pal[0]
    let bd = Infinity
    for (const p of pal) {
      const d = dist(c, p)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    px[i] = best[0]
    px[i + 1] = best[1]
    px[i + 2] = best[2]
  }
}

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function usedColors(px: Uint8ClampedArray) {
  const set = new Set<string>()
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue
    set.add('#' + [px[i], px[i + 1], px[i + 2]].map((c) => c.toString(16).padStart(2, '0')).join(''))
  }
  return [...set]
}
