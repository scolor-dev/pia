import { Maximize, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { MAX_ZOOM, MIN_ZOOM } from '../view'

type Props = {
  zoom: number
  width: number
  height: number
  cursor: { x: number; y: number } | null
  onZoom: (z: number) => void
  onStep: (dir: 1 | -1) => void
  onFit: () => void
}

export function ZoomBar({ zoom, width, height, cursor, onZoom, onStep, onFit }: Props) {
  const percent = Math.round(zoom * 100)
  const [draft, setDraft] = useState<string | null>(null)

  const commitDraft = () => {
    const v = Number(draft)
    if (draft !== null && Number.isFinite(v) && v > 0) onZoom(v / 100)
    setDraft(null)
  }

  return (
    <div className="zoom-bar">
      <span className="status-item">
        {width} × {height}
      </span>
      <span className="status-item coords">{cursor ? `${cursor.x}, ${cursor.y}` : ''}</span>

      <div className="zoom-controls">
        <button type="button" className="bar-button" onClick={() => onStep(-1)} aria-label="縮小" title="縮小 (⌘-)">
          <Minus size={14} />
        </button>
        <input
          type="range"
          className="zoom-slider"
          aria-label="表示倍率"
          min={Math.log2(MIN_ZOOM)}
          max={Math.log2(MAX_ZOOM)}
          step={0.01}
          value={Math.log2(zoom)}
          onChange={(e) => onZoom(2 ** Number(e.target.value))}
        />
        <button type="button" className="bar-button" onClick={() => onStep(1)} aria-label="拡大" title="拡大 (⌘+)">
          <Plus size={14} />
        </button>
        <label className="zoom-input">
          <input
            type="text"
            inputMode="numeric"
            aria-label="表示倍率（%）"
            value={draft ?? String(percent)}
            onFocus={(e) => {
              setDraft(String(percent))
              e.target.select()
            }}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ''))}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                setDraft(null)
                e.currentTarget.blur()
              }
            }}
          />
          %
        </label>
        <button type="button" className="bar-button" onClick={onFit} aria-label="全体を表示" title="全体を表示 (⌘0)">
          <Maximize size={14} />
        </button>
      </div>
    </div>
  )
}
