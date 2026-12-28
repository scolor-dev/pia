import { useState } from 'react'
import { type HSV, hexToHsv, hsvToHex } from '../color'
import { NumberField } from './NumberField'

type Props = { color: string; onChange: (hex: string) => void }

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const
}
const rgbToHex = (rgb: readonly number[]) => '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('')

/** 彩度・明度の四角 + 色相スライダー + RGB 入力（サイドバー内に常に表示） */
export function ColorPicker({ color, onChange }: Props) {
  // 彩度 0 でも色相を保つため HSV を持ち、外から色が変わったときだけ同期する
  const [state, setState] = useState(() => ({ hsv: hexToHsv(color), hex: color }))
  if (state.hex !== color) setState({ hsv: hexToHsv(color), hex: color })
  const { hsv } = state

  const update = (next: HSV) => {
    const hex = hsvToHex(next)
    setState({ hsv: next, hex })
    onChange(hex)
  }

  const svFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    update({ ...hsv, s: clamp01((e.clientX - r.left) / r.width), v: clamp01(1 - (e.clientY - r.top) / r.height) })
  }

  const onSvKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key]
    if (!d) return
    e.preventDefault()
    update({ ...hsv, s: clamp01(hsv.s + d[0]), v: clamp01(hsv.v + d[1]) })
  }

  const rgb = rgbOf(color)

  return (
    <div className="color-picker">
      <div
        className="sv-area"
        style={{ '--hue': hsv.h } as React.CSSProperties}
        tabIndex={0}
        role="slider"
        aria-label="彩度と明度（矢印キーで調整）"
        aria-valuetext={`彩度 ${Math.round(hsv.s * 100)}%、明度 ${Math.round(hsv.v * 100)}%`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          svFromPointer(e)
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && svFromPointer(e)}
        onKeyDown={onSvKey}
      >
        <span className="sv-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: color }} />
      </div>

      <input
        type="range"
        className="hue-slider"
        aria-label="色相"
        min={0}
        max={359}
        value={Math.round(hsv.h)}
        onChange={(e) => update({ ...hsv, h: e.target.valueAsNumber })}
      />

      <div className="rgb-fields">
        {(['R', 'G', 'B'] as const).map((ch, i) => (
          <label key={ch}>
            <span>{ch}</span>
            <NumberField
              label={ch}
              value={rgb[i]}
              min={0}
              max={255}
              onChange={(n) => onChange(rgbToHex(rgb.map((c, j) => (j === i ? n : c))))}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
