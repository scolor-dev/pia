/** キャンバスの表示状態。zoom は「1ピクセルを何px で表示するか」、x/y はビューポート内の左上位置 */
export type View = { zoom: number; x: number; y: number }

export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 64
const STEPS = [0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]

export const clampZoom = (z: number, min = MIN_ZOOM) => Math.min(MAX_ZOOM, Math.max(min, z))

/** ボタン用：次の段階の倍率 */
export function stepZoom(zoom: number, dir: 1 | -1) {
  if (dir > 0) return STEPS.find((s) => s > zoom + 1e-6) ?? MAX_ZOOM
  return [...STEPS].reverse().find((s) => s < zoom - 1e-6) ?? MIN_ZOOM
}

/** (cx, cy) を中心に拡大縮小 */
export function zoomAt(v: View, zoom: number, cx: number, cy: number, min = MIN_ZOOM): View {
  const z = clampZoom(zoom, min)
  const k = z / v.zoom
  return { zoom: z, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
}

/** ビューポートに収まる最大の倍率で中央に配置 */
export function fitView(
  w: number,
  h: number,
  vw: number,
  vh: number,
  { pad = 48, integer = true, min = MIN_ZOOM } = {},
): View {
  let zoom = Math.min((vw - pad * 2) / w, (vh - pad * 2) / h)
  zoom = clampZoom(integer && zoom >= 1 ? Math.floor(zoom) : zoom, min)
  return { zoom, x: Math.round((vw - w * zoom) / 2), y: Math.round((vh - h * zoom) / 2) }
}

/** タブを切り替えても表示位置を保つ */
export const savedViews = new Map<string, View>()
