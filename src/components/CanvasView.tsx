import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  brush,
  brushOrigin,
  commitHistory,
  drawEllipse,
  drawLine,
  drawRect,
  floodFill,
  getDoc,
  getPixel,
  hexToU32,
  type Plot,
  setPixel,
  redo,
  TRANSPARENT,
  u32ToHex,
  undo,
} from '../documents'
import type { PixelFile, ToolId, ToolOptions } from '../model'
import { fitView, savedViews, stepZoom, type View, zoomAt } from '../view'
import { ZoomBar } from './ZoomBar'

type Props = {
  file: PixelFile
  tool: ToolId
  options: ToolOptions
  primary: string
  secondary: string
  onPick: (color: string, slot: 'primary' | 'secondary') => void
}

type Stroke =
  | { kind: 'pan'; startX: number; startY: number; viewX: number; viewY: number }
  | {
      kind: 'draw'
      tool: ToolId
      color: number
      slot: 'primary' | 'secondary'
      plot: Plot
      fill?: Plot
      start: { x: number; y: number }
      last: { x: number; y: number }
      before: Uint8ClampedArray<ArrayBuffer>
    }

export function CanvasView({ file, tool, options, primary, secondary, onPick }: Props) {
  const doc = getDoc(file)
  const viewportRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokeRef = useRef<Stroke | null>(null)

  const [view, setView] = useState<View | null>(() => savedViews.get(file.id) ?? null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [panning, setPanning] = useState(false)

  // 最新の view をイベントハンドラから参照するため
  const viewRef = useRef(view)
  useLayoutEffect(() => {
    viewRef.current = view
  })

  const render = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) ctx.putImageData(new ImageData(doc.pixels, doc.width, doc.height), 0, 0)
  }, [doc])

  const viewportCenter = () => {
    const r = viewportRef.current!.getBoundingClientRect()
    return [r.width / 2, r.height / 2] as const
  }

  const fit = useCallback(() => {
    const r = viewportRef.current!.getBoundingClientRect()
    setView(fitView(doc.width, doc.height, r.width, r.height))
  }, [doc])

  const setZoom = (z: number) => {
    const [cx, cy] = viewportCenter()
    setView((v) => v && zoomAt(v, z, cx, cy))
  }

  const step = (dir: 1 | -1) => {
    const [cx, cy] = viewportCenter()
    setView((v) => v && zoomAt(v, stepZoom(v.zoom, dir), cx, cy))
  }

  // 初回表示：全体が収まるように
  useLayoutEffect(() => {
    if (!viewRef.current) fit()
  }, [fit])

  // canvas 要素が作られたら中身を描画
  const hasView = view !== null
  useLayoutEffect(() => {
    if (hasView) render()
  }, [hasView, render])

  useEffect(() => {
    if (view) savedViews.set(file.id, view)
  }, [file.id, view])

  // ホイール：⌘/Ctrl（またはトラックパッドのピンチ）で拡大縮小、それ以外は移動
  useEffect(() => {
    const el = viewportRef.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 16 : 1
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * unit * 0.01)
        setView((v) => v && zoomAt(v, v.zoom * factor, e.clientX - r.left, e.clientY - r.top))
      } else {
        const dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit
        const dy = (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * unit
        setView((v) => v && { ...v, x: v.x - dx, y: v.y - dy })
      }
    }

    // Safari のピンチ
    let baseZoom = 1
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      baseZoom = viewRef.current?.zoom ?? 1
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      const g = e as Event & { scale: number; clientX: number; clientY: number }
      const r = el.getBoundingClientRect()
      setView((v) => v && zoomAt(v, baseZoom * g.scale, g.clientX - r.left, g.clientY - r.top))
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', onGestureStart)
    el.addEventListener('gesturechange', onGestureChange)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', onGestureStart)
      el.removeEventListener('gesturechange', onGestureChange)
    }
  }, [])

  // キーボード：元に戻す / やり直し / 拡大縮小 / スペースで移動
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.('input, textarea, [contenteditable], dialog')
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey ? redo(doc) : undo(doc)) render()
      } else if (mod && key === 'y') {
        e.preventDefault()
        if (redo(doc)) render()
      } else if (mod && (key === '=' || key === '+' || key === ';')) {
        step(1)
      } else if (mod && key === '-') {
        step(-1)
      } else if (mod && key === '0') {
        fit()
      } else if (e.key === ' ') {
        e.preventDefault()
        setSpaceHeld(true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault()
        setSpaceHeld(false)
      }
    }
    const onBlur = () => setSpaceHeld(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  })

  const toPixel = (e: React.PointerEvent) => {
    const v = viewRef.current!
    const r = viewportRef.current!.getBoundingClientRect()
    return {
      x: Math.floor((e.clientX - r.left - v.x) / v.zoom),
      y: Math.floor((e.clientY - r.top - v.y) / v.zoom),
    }
  }

  const inBounds = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < doc.width && p.y < doc.height

  const pick = (p: { x: number; y: number }, slot: 'primary' | 'secondary') => {
    const v = getPixel(doc, p.x, p.y)
    const hex = v === null ? null : u32ToHex(v)
    if (hex) onPick(hex, slot)
  }

  /** ドラッグ中の描画。図形ツールは開始時の状態に戻してから描き直す */
  const applyStroke = (s: Extract<Stroke, { kind: 'draw' }>, p: { x: number; y: number }) => {
    switch (s.tool) {
      case 'pen':
      case 'eraser':
        drawLine(s.last.x, s.last.y, p.x, p.y, s.plot)
        break
      case 'line':
        doc.pixels.set(s.before)
        drawLine(s.start.x, s.start.y, p.x, p.y, s.plot)
        break
      case 'rect':
        doc.pixels.set(s.before)
        drawRect(s.start.x, s.start.y, p.x, p.y, s.plot, s.fill)
        break
      case 'ellipse':
        doc.pixels.set(s.before)
        drawEllipse(s.start.x, s.start.y, p.x, p.y, s.plot, s.fill)
        break
      case 'eyedropper':
        pick(p, s.slot)
        return
      default:
        return
    }
    s.last = p
    render()
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (strokeRef.current || !viewRef.current) return
    const v = viewRef.current

    // 移動：中ボタン / スペース+ドラッグ / 手のひらツール
    if (e.button === 1 || spaceHeld || tool === 'hand') {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      strokeRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, viewX: v.x, viewY: v.y }
      setPanning(true)
      return
    }
    if (e.button !== 0 && e.button !== 2) return

    const p = toPixel(e)
    const slot = e.button === 2 ? 'secondary' : 'primary'
    const color = tool === 'eraser' ? TRANSPARENT : hexToU32(slot === 'primary' ? primary : secondary)

    if (tool === 'fill') {
      if (!inBounds(p)) return
      const before = doc.pixels.slice()
      floodFill(doc, p.x, p.y, color, options.fill.contiguous)
      commitHistory(doc, before)
      render()
      return
    }
    if (tool === 'select') return

    e.currentTarget.setPointerCapture(e.pointerId)
    const { size, shape } = brushOf(tool, options)
    const filled = (tool === 'rect' || tool === 'ellipse') && options[tool].filled
    const stroke: Stroke = {
      kind: 'draw',
      tool,
      color,
      slot,
      plot: brush(doc, color, size, shape),
      fill: filled ? (x, y) => setPixel(doc, x, y, color) : undefined,
      start: p,
      last: p,
      before: doc.pixels.slice(),
    }
    strokeRef.current = stroke
    applyStroke(stroke, p)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const s = strokeRef.current
    if (s?.kind === 'pan') {
      const dx = e.clientX - s.startX
      const dy = e.clientY - s.startY
      setView((v) => v && { ...v, x: s.viewX + dx, y: s.viewY + dy })
      return
    }
    if (!viewRef.current) return
    const p = toPixel(e)
    setHover((h) => {
      const next = inBounds(p) ? p : null
      return h?.x === next?.x && h?.y === next?.y ? h : next
    })
    if (s?.kind === 'draw' && (p.x !== s.last.x || p.y !== s.last.y)) applyStroke(s, p)
  }

  const endStroke = () => {
    const s = strokeRef.current
    strokeRef.current = null
    if (s?.kind === 'pan') setPanning(false)
    if (s?.kind === 'draw') commitHistory(doc, s.before)
  }

  const canPan = spaceHeld || tool === 'hand' || panning
  const cursorBrush = brushOf(tool, options)
  const cursor = panning ? 'grabbing' : canPan ? 'grab' : 'crosshair'

  return (
    <div className="canvas-view">
      <div
        ref={viewportRef}
        className="viewport"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {view && (
          <div
            className="canvas-frame"
            data-grid={view.zoom >= 6 || undefined}
            style={
              {
                '--zoom': `${view.zoom}px`,
                width: doc.width * view.zoom,
                height: doc.height * view.zoom,
                transform: `translate(${view.x}px, ${view.y}px)`,
              } as React.CSSProperties
            }
          >
            <canvas ref={canvasRef} width={doc.width} height={doc.height} aria-label={`${file.name} のキャンバス`} />
            {hover && !canPan && (
              <div
                className="pixel-cursor"
                data-round={(cursorBrush.shape === 'circle' && cursorBrush.size >= 3) || undefined}
                style={{
                  left: (hover.x + brushOrigin(cursorBrush.size)) * view.zoom,
                  top: (hover.y + brushOrigin(cursorBrush.size)) * view.zoom,
                  width: cursorBrush.size * view.zoom,
                  height: cursorBrush.size * view.zoom,
                }}
              />
            )}
          </div>
        )}
      </div>
      {view && (
        <ZoomBar
          zoom={view.zoom}
          width={doc.width}
          height={doc.height}
          cursor={hover}
          onZoom={setZoom}
          onStep={step}
          onFit={fit}
        />
      )}
    </div>
  )
}


/** ツールごとのブラシ（直線・楕円は丸、矩形は四角） */
function brushOf(tool: ToolId, o: ToolOptions): { size: number; shape: 'square' | 'circle' } {
  switch (tool) {
    case 'pen':
    case 'eraser':
      return o[tool]
    case 'line':
    case 'ellipse':
      return { size: o[tool].size, shape: 'circle' }
    case 'rect':
      return { size: o.rect.size, shape: 'square' }
    default:
      return { size: 1, shape: 'square' }
  }
}
