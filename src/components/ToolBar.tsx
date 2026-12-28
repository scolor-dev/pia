import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useLightDismiss } from '../useLightDismiss'
import { NumberField } from './NumberField'
import { MAX_BRUSH_SIZE, TOOLBAR, type BrushShape, type ToolId, type ToolOptions } from '../model'

type Props = {
  tool: ToolId
  options: ToolOptions
  onChange: (t: ToolId) => void
  onOptionsChange: <K extends keyof ToolOptions>(tool: K, patch: Partial<ToolOptions[K]>) => void
}

export function ToolBar({ tool, options, onChange, onOptionsChange }: Props) {
  const [panel, setPanel] = useState<{ tool: ToolId; anchor: HTMLElement } | null>(null)
  const closePanel = useCallback(() => setPanel(null), [])

  return (
    <nav className="tool-bar" aria-label="ツール">
      {TOOLBAR.map((t, i) =>
        t === null ? (
          <hr key={`sep-${i}`} aria-hidden="true" />
        ) : (
          <button
            key={t.id}
            type="button"
            className="tool-button"
            aria-pressed={tool === t.id}
            aria-label={t.label}
            title={`${t.label} (${t.shortcut})${t.id in options ? '\n右クリックで設定' : ''}`}
            onClick={() => onChange(t.id)}
            onContextMenu={(e) => {
              e.preventDefault()
              onChange(t.id)
              const anchor = e.currentTarget
              setPanel((p) => (p?.anchor === anchor ? null : { tool: t.id, anchor }))
            }}
          >
            <t.icon size={20} strokeWidth={1.75} />
          </button>
        ),
      )}
      {panel && (
        <ToolOptionsPanel
          tool={panel.tool}
          anchor={panel.anchor}
          options={options}
          onOptionsChange={onOptionsChange}
          onClose={closePanel}
        />
      )}
    </nav>
  )
}

type PanelProps = Pick<Props, 'options' | 'onOptionsChange'> & {
  tool: ToolId
  anchor: HTMLElement
  onClose: () => void
}

/** ツールを右クリックしたときに左側に開く設定パネル */
function ToolOptionsPanel({ tool, anchor, options, onOptionsChange, onClose }: PanelProps) {
  const ref = useRef<HTMLDivElement>(null)
  const label = anchor.getAttribute('aria-label') ?? ''
  useLightDismiss(ref, onClose, anchor)

  useLayoutEffect(() => {
    const el = ref.current!
    if (!el.matches(':popover-open')) el.showPopover()
    const a = anchor.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    el.style.left = `${a.left - r.width - 6}px`
    el.style.top = `${Math.max(4, Math.min(a.top, window.innerHeight - r.height - 4))}px`
    el.querySelector<HTMLElement>('input')?.focus({ preventScroll: true })
  }, [anchor, tool])

  const sizeField = (value: number, set: (n: number) => void) => (
    <div className="option-row">
      <span>サイズ</span>
      <input
        type="range"
        aria-label="サイズ（スライダー）"
        min={1}
        max={MAX_BRUSH_SIZE}
        value={value}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
      <NumberField label="サイズ" value={value} min={1} max={MAX_BRUSH_SIZE} onChange={set} suffix="px" />
    </div>
  )

  const shapeField = (value: BrushShape, set: (s: BrushShape) => void) => (
    <fieldset className="option-row">
      <legend>形</legend>
      <div className="segmented">
        {(['square', 'circle'] as const).map((s) => (
          <label key={s}>
            <input type="radio" name="brush-shape" checked={value === s} onChange={() => set(s)} />
            {s === 'square' ? '四角' : '丸'}
          </label>
        ))}
      </div>
    </fieldset>
  )

  const filledField = (value: boolean, set: (v: boolean) => void) => (
    <label className="option-row checkbox">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
      内側も塗りつぶす
    </label>
  )

  let body: React.ReactNode
  switch (tool) {
    case 'pen':
    case 'eraser': {
      const o = options[tool]
      body = (
        <>
          {sizeField(o.size, (size) => onOptionsChange(tool, { size }))}
          {shapeField(o.shape, (shape) => onOptionsChange(tool, { shape }))}
        </>
      )
      break
    }
    case 'line':
      body = sizeField(options.line.size, (size) => onOptionsChange('line', { size }))
      break
    case 'rect':
    case 'ellipse': {
      const o = options[tool]
      body = (
        <>
          {sizeField(o.size, (size) => onOptionsChange(tool, { size }))}
          {filledField(o.filled, (filled) => onOptionsChange(tool, { filled }))}
        </>
      )
      break
    }
    case 'fill':
      body = (
        <fieldset className="option-row">
          <legend>範囲</legend>
          <div className="radio-list">
            {[
              { v: true, label: 'つながった同じ色' },
              { v: false, label: '画像内の同じ色すべて' },
            ].map(({ v, label }) => (
              <label key={label} className="radio-row">
                <input
                  type="radio"
                  name="fill-mode"
                  checked={options.fill.contiguous === v}
                  onChange={() => onOptionsChange('fill', { contiguous: v })}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )
      break
    default:
      body = <p className="option-empty">このツールに設定項目はありません</p>
  }

  return (
    <div
      ref={ref}
      className="tool-options"
      popover="manual"
      role="dialog"
      aria-label={`${label}の設定`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="tool-options-title">{label}</header>
      {body}
    </div>
  )
}
