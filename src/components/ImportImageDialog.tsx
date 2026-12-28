import { ImageUp, Maximize, X } from 'lucide-react'
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Grid, pixelate, type PixelateOptions, type SampleMode } from '../pixelate'
import { fitView, type View, zoomAt } from '../view'
import { baseNameOf, validateName } from '../workspace'
import { NumberField } from './NumberField'

export type ImportResult = {
  name: string
  width: number
  height: number
  pixels: Uint8ClampedArray<ArrayBuffer>
  /** パレットに追加する色（追加しないなら空） */
  addColors: string[]
}

type Props = {
  location: string
  existingNames: string[]
  palette: string[]
  onSubmit: (r: ImportResult) => void
  onClose: () => void
}

type Source = { name: string; url: string; data: ImageData }

type Drag =
  | { kind: 'move'; sx: number; sy: number; grid: Grid }
  | { kind: 'resize'; corner: Corner; grid: Grid }
  | { kind: 'pan'; cx: number; cy: number; view: View }

type Corner = 'nw' | 'ne' | 'sw' | 'se'

const MAX_CELLS = 256
const MAX_SOURCE = 8192
const HANDLE = 6
const SOURCE_MIN_ZOOM = 0.05

const SAMPLE_MODES: { value: SampleMode; label: string; hint: string }[] = [
  { value: 'center', label: '中心', hint: 'セルの中心の 1px をそのまま使う' },
  { value: 'average', label: '平均', hint: 'セル内（サンプル範囲）の平均色' },
  { value: 'mode', label: '最頻色', hint: 'セル内で一番多い色。にじみに強い' },
]

export function ImportImageDialog({ location, existingNames, palette, onSubmit, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<Drag | null>(null)

  const [source, setSource] = useState<Source | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 })
  const [grid, setGrid] = useState<Grid>({ x: 0, y: 0, cell: 32, cols: 32, rows: 32 })
  const [mode, setMode] = useState<SampleMode>('mode')
  const [sampleRatio, setSampleRatio] = useState(60)
  const [alphaThreshold, setAlphaThreshold] = useState(128)
  const [reduce, setReduce] = useState(true)
  const [maxColors, setMaxColors] = useState(16)
  const [usePalette, setUsePalette] = useState(false)
  const [overlay, setOverlay] = useState(false)
  const [name, setName] = useState('')
  const [addToPalette, setAddToPalette] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)

  useEffect(() => {
    const d = dialogRef.current!
    if (!d.open) d.showModal()
  }, [])

  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source.url)
    },
    [source],
  )

  // ---------- 画像の読み込み ----------

  const fitGridToImage = useCallback((data: ImageData, cols: number, rows: number) => {
    const cell = Math.min(data.width / cols, data.height / rows)
    return { cols, rows, cell, x: (data.width - cols * cell) / 2, y: (data.height - rows * cell) / 2 }
  }, [])

  const fitViewToImage = useCallback((data: ImageData) => {
    const r = viewportRef.current!.getBoundingClientRect()
    setView(fitView(data.width, data.height, r.width, r.height, { pad: 24, integer: false, min: SOURCE_MIN_ZOOM }))
  }, [])

  const loadFile = useCallback(
    async (file: File) => {
      setLoadError(null)
      if (!file.type.startsWith('image/')) return setLoadError('画像ファイルを選んでください')
      try {
        const bitmap = await createImageBitmap(file)
        if (bitmap.width > MAX_SOURCE || bitmap.height > MAX_SOURCE) {
          bitmap.close()
          return setLoadError(`画像が大きすぎます（最大 ${MAX_SOURCE}px）`)
        }
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(bitmap, 0, 0)
        bitmap.close()
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
        setSource({ name: file.name, url: URL.createObjectURL(file), data })
        setGrid((g) => fitGridToImage(data, g.cols, g.rows))
        fitViewToImage(data)
        setName((n) => n || baseNameOf(file.name))
      } catch {
        setLoadError('画像を読み込めませんでした')
      }
    },
    [fitGridToImage, fitViewToImage],
  )

  // クリップボードからの貼り付け
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (file) {
        e.preventDefault()
        loadFile(file)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [loadFile])

  // ---------- 変換 ----------

  const deferredGrid = useDeferredValue(grid)
  const options: PixelateOptions = useMemo(
    () => ({
      mode,
      sampleRatio: sampleRatio / 100,
      alphaThreshold,
      maxColors: reduce ? maxColors : 0,
      palette: usePalette ? palette : null,
    }),
    [mode, sampleRatio, alphaThreshold, reduce, maxColors, usePalette, palette],
  )
  const result = useMemo(
    () => (source ? pixelate(source.data, deferredGrid, options) : null),
    [source, deferredGrid, options],
  )

  const previewRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (!result) return
    const img = new ImageData(result.pixels, deferredGrid.cols, deferredGrid.rows)
    for (const c of [previewRef.current, overlayRef.current]) c?.getContext('2d')?.putImageData(img, 0, 0)
  }, [result, deferredGrid.cols, deferredGrid.rows, overlay])

  // ---------- 網目・表示の操作 ----------

  const toSource = (clientX: number, clientY: number) => {
    const r = viewportRef.current!.getBoundingClientRect()
    return { x: (clientX - r.left - view.x) / view.zoom, y: (clientY - r.top - view.y) / view.zoom }
  }

  const hitTest = (clientX: number, clientY: number): 'move' | 'pan' | Corner => {
    const r = viewportRef.current!.getBoundingClientRect()
    const px = clientX - r.left
    const py = clientY - r.top
    const l = view.x + grid.x * view.zoom
    const t = view.y + grid.y * view.zoom
    const rr = l + grid.cols * grid.cell * view.zoom
    const b = t + grid.rows * grid.cell * view.zoom
    const near = (a: number, v: number) => Math.abs(a - v) <= HANDLE + 2
    if (near(px, l) && near(py, t)) return 'nw'
    if (near(px, rr) && near(py, t)) return 'ne'
    if (near(px, l) && near(py, b)) return 'sw'
    if (near(px, rr) && near(py, b)) return 'se'
    if (px >= l && px <= rr && py >= t && py <= b) return 'move'
    return 'pan'
  }

  const [hoverKind, setHoverKind] = useState<ReturnType<typeof hitTest>>('pan')
  const [panning, setPanning] = useState(false)

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!source || (e.button !== 0 && e.button !== 1)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    const hit = e.button === 1 ? 'pan' : hitTest(e.clientX, e.clientY)
    setPanning(hit === 'pan')
    if (hit === 'pan') dragRef.current = { kind: 'pan', cx: e.clientX, cy: e.clientY, view }
    else if (hit === 'move') {
      const s = toSource(e.clientX, e.clientY)
      dragRef.current = { kind: 'move', sx: s.x, sy: s.y, grid }
    } else dragRef.current = { kind: 'resize', corner: hit, grid }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) {
      if (source) setHoverKind(hitTest(e.clientX, e.clientY))
      return
    }
    if (d.kind === 'pan') {
      setView({ ...d.view, x: d.view.x + e.clientX - d.cx, y: d.view.y + e.clientY - d.cy })
      return
    }
    const s = toSource(e.clientX, e.clientY)
    if (d.kind === 'move') {
      setGrid({ ...d.grid, x: d.grid.x + s.x - d.sx, y: d.grid.y + s.y - d.sy })
      return
    }
    // 角をつかんでリサイズ（反対側の角を固定、セルは正方形のまま）
    const g = d.grid
    const w = g.cols * g.cell
    const h = g.rows * g.cell
    const fx = d.corner.includes('w') ? g.x + w : g.x
    const fy = d.corner.includes('n') ? g.y + h : g.y
    const cell = Math.max(0.5, Math.max(Math.abs(s.x - fx) / g.cols, Math.abs(s.y - fy) / g.rows))
    setGrid({
      ...g,
      cell,
      x: d.corner.includes('w') ? fx - g.cols * cell : fx,
      y: d.corner.includes('n') ? fy - g.rows * cell : fy,
    })
  }

  const onPointerUp = () => {
    dragRef.current = null
    setPanning(false)
  }

  // ホイール：⌘/Ctrl で拡大縮小、それ以外は移動
  useEffect(() => {
    const el = viewportRef.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        setView((v) => zoomAt(v, v.zoom * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top, SOURCE_MIN_ZOOM))
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // 矢印キーで網目を 1px（Shift で 10px）ずつ移動
  const onViewportKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    setGrid((g) => ({ ...g, x: g.x + d[0], y: g.y + d[1] }))
  }

  const setCount = (key: 'cols' | 'rows', n: number) => setGrid((g) => ({ ...g, [key]: n }))

  // ---------- 作成 ----------

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!result) return
    const full = `${name.trim().replace(/\.pia$/i, '')}.pia`
    const err = validateName(full, existingNames)
    if (err) return setNameError(err)
    onSubmit({
      name: full,
      width: grid.cols,
      height: grid.rows,
      pixels: result.pixels,
      addColors: addToPalette ? result.colors.filter((c) => !palette.includes(c)) : [],
    })
  }

  const cursor = !source
    ? 'default'
    : panning
      ? 'grabbing'
      : hoverKind === 'nw' || hoverKind === 'se'
        ? 'nwse-resize'
        : hoverKind === 'ne' || hoverKind === 'sw'
          ? 'nesw-resize'
          : hoverKind === 'move'
            ? 'move'
            : 'grab'

  const gl = view.x + grid.x * view.zoom
  const gt = view.y + grid.y * view.zoom
  const cellPx = grid.cell * view.zoom
  const gw = grid.cols * cellPx
  const gh = grid.rows * cellPx

  // 網目の線（セルが小さすぎるときは間引く）
  const lineStep = Math.max(1, Math.ceil(4 / cellPx))
  const lines = useMemo(() => {
    let d = ''
    for (let i = 0; i <= grid.cols; i += lineStep) d += `M${i * cellPx} 0V${gh}`
    for (let j = 0; j <= grid.rows; j += lineStep) d += `M0 ${j * cellPx}H${gw}`
    return d
  }, [grid.cols, grid.rows, cellPx, gw, gh, lineStep])

  const previewScale = Math.max(1, Math.floor(220 / Math.max(grid.cols, grid.rows)))

  return (
    <dialog ref={dialogRef} className="dialog import-dialog" aria-labelledby="import-title" onClose={onClose}>
      <form className="import-layout" onSubmit={submit}>
        <header className="import-header">
          <h2 id="import-title">画像からドット絵を作成</h2>
          <button type="button" className="icon-button" aria-label="閉じる" onClick={() => dialogRef.current!.close()}>
            <X size={16} />
          </button>
        </header>

        {/* 元画像と網目 */}
        <div
          ref={viewportRef}
          className="import-viewport"
          tabIndex={0}
          aria-label="元画像（ドラッグで網目を移動、角でサイズ変更、矢印キーで 1px 移動）"
          style={{ cursor }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onViewportKey}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files[0]
            if (f) loadFile(f)
          }}
        >
          {source ? (
            <>
              <img
                src={source.url}
                alt=""
                draggable={false}
                className="import-source"
                data-pixelated={view.zoom >= 2 || undefined}
                style={{
                  width: source.data.width * view.zoom,
                  height: source.data.height * view.zoom,
                  transform: `translate(${view.x}px, ${view.y}px)`,
                }}
              />
              {overlay && (
                <canvas
                  ref={overlayRef}
                  className="import-overlay"
                  width={grid.cols}
                  height={grid.rows}
                  style={{ width: gw, height: gh, transform: `translate(${gl}px, ${gt}px)` }}
                />
              )}
              <svg
                className="import-grid"
                width={gw + HANDLE * 2}
                height={gh + HANDLE * 2}
                style={{ transform: `translate(${gl - HANDLE}px, ${gt - HANDLE}px)` }}
                aria-hidden="true"
              >
                <g transform={`translate(${HANDLE} ${HANDLE})`}>
                  <path d={lines} className="grid-shadow" />
                  <path d={lines} className="grid-line" />
                  <rect width={gw} height={gh} className="grid-border" />
                  {[
                    [0, 0],
                    [gw, 0],
                    [0, gh],
                    [gw, gh],
                  ].map(([x, y]) => (
                    <rect key={`${x}-${y}`} x={x - HANDLE / 2 - 1} y={y - HANDLE / 2 - 1} width={HANDLE + 2} height={HANDLE + 2} className="grid-handle" />
                  ))}
                </g>
              </svg>
            </>
          ) : (
            <button type="button" className="import-drop" onClick={() => fileInputRef.current!.click()}>
              <ImageUp size={40} strokeWidth={1.25} />
              <span>画像をドロップ / 貼り付け（⌘V）/ クリックして選択</span>
              {loadError && <span className="dialog-error">{loadError}</span>}
            </button>
          )}
          {source && (
            <div className="import-view-tools">
              <span>{Math.round(view.zoom * 100)}%</span>
              <button
                type="button"
                className="bar-button"
                title="画像全体を表示"
                aria-label="画像全体を表示"
                onClick={() => fitViewToImage(source.data)}
              >
                <Maximize size={14} />
              </button>
            </div>
          )}
        </div>

        {/* 設定 */}
        <div className="import-settings">
          <section>
            <h3>画像</h3>
            <div className="import-file-row">
              <span className="import-file-name" title={source?.name}>
                {source ? `${source.name}（${source.data.width} × ${source.data.height}）` : '未選択'}
              </span>
              <button type="button" className="btn" onClick={() => fileInputRef.current!.click()}>
                選択...
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) loadFile(f)
                e.target.value = ''
              }}
            />
          </section>

          <section>
            <h3>ドット数</h3>
            <div className="inline-fields">
              <NumberField label="横のドット数" value={grid.cols} min={1} max={MAX_CELLS} onChange={(n) => setCount('cols', n)} />
              <span aria-hidden="true">×</span>
              <NumberField label="縦のドット数" value={grid.rows} min={1} max={MAX_CELLS} onChange={(n) => setCount('rows', n)} />
              <button
                type="button"
                className="btn btn-small"
                disabled={!source}
                onClick={() => source && setGrid((g) => fitGridToImage(source.data, g.cols, g.rows))}
              >
                画像に合わせる
              </button>
            </div>
          </section>

          <section>
            <h3>網目の位置とサイズ（元画像の px）</h3>
            <div className="labeled-grid">
              <label>
                X
                <NumberField label="網目の X" value={grid.x} min={-MAX_SOURCE} max={MAX_SOURCE} precision={2} onChange={(x) => setGrid((g) => ({ ...g, x }))} />
              </label>
              <label>
                Y
                <NumberField label="網目の Y" value={grid.y} min={-MAX_SOURCE} max={MAX_SOURCE} precision={2} onChange={(y) => setGrid((g) => ({ ...g, y }))} />
              </label>
              <label>
                1ドット
                <NumberField label="1ドットの大きさ" value={grid.cell} min={0.5} max={MAX_SOURCE} precision={2} suffix="px" onChange={(cell) => setGrid((g) => ({ ...g, cell }))} />
              </label>
            </div>
          </section>

          <section>
            <h3>ドットの色の取り方</h3>
            <div className="segmented" role="radiogroup" aria-label="色の取り方">
              {SAMPLE_MODES.map((m) => (
                <label key={m.value} title={m.hint}>
                  <input type="radio" name="sample-mode" checked={mode === m.value} onChange={() => setMode(m.value)} />
                  {m.label}
                </label>
              ))}
            </div>
            <p className="field-hint">{SAMPLE_MODES.find((m) => m.value === mode)!.hint}</p>
            {mode !== 'center' && (
              <div className="option-row">
                <span>範囲</span>
                <input type="range" aria-label="サンプル範囲（スライダー）" min={10} max={100} value={sampleRatio} onChange={(e) => setSampleRatio(e.target.valueAsNumber)} />
                <NumberField label="サンプル範囲" value={sampleRatio} min={10} max={100} suffix="%" onChange={setSampleRatio} />
              </div>
            )}
          </section>

          <section>
            <h3>色</h3>
            <div className="option-row">
              <label className="checkbox-label">
                <input type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} />
                まとめる
              </label>
              <input type="range" aria-label="色数（スライダー）" min={2} max={64} value={maxColors} disabled={!reduce} onChange={(e) => setMaxColors(e.target.valueAsNumber)} />
              <NumberField label="色数" value={maxColors} min={2} max={256} suffix="色" onChange={setMaxColors} />
            </div>
            <label className="checkbox-label">
              <input type="checkbox" checked={usePalette} onChange={(e) => setUsePalette(e.target.checked)} />
              今のパレットの色に合わせる（{palette.length}色）
            </label>
            <div className="option-row">
              <span>透明</span>
              <input type="range" aria-label="透明のしきい値（スライダー）" min={0} max={255} value={alphaThreshold} onChange={(e) => setAlphaThreshold(e.target.valueAsNumber)} />
              <NumberField label="透明のしきい値" value={alphaThreshold} min={0} max={255} onChange={setAlphaThreshold} />
            </div>
          </section>

          <section>
            <h3 className="preview-title">
              プレビュー
              {result && <span className="field-hint">{result.colors.length}色</span>}
              <label className="checkbox-label">
                <input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} />
                元画像に重ねる
              </label>
            </h3>
            <div className="import-preview">
              {result ? (
                <canvas
                  ref={previewRef}
                  width={grid.cols}
                  height={grid.rows}
                  style={{ width: grid.cols * previewScale, height: grid.rows * previewScale }}
                />
              ) : (
                <span className="field-hint">画像を選ぶとここに結果が出ます</span>
              )}
            </div>
          </section>

          <section>
            <h3>保存先</h3>
            <p className="dialog-location">場所: {location}</p>
            <span className="name-input">
              <input
                value={name}
                aria-label="ファイル名"
                placeholder="sprite"
                onChange={(e) => {
                  setName(e.target.value)
                  setNameError(null)
                }}
                aria-invalid={nameError ? true : undefined}
              />
              <span className="ext">.pia</span>
            </span>
            <label className="checkbox-label">
              <input type="checkbox" checked={addToPalette} onChange={(e) => setAddToPalette(e.target.checked)} />
              使った色をパレットに追加
            </label>
            <p className="dialog-error" role="alert">
              {nameError}
            </p>
          </section>

          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => dialogRef.current!.close()}>
              キャンセル
            </button>
            <button type="submit" className="btn btn-primary" disabled={!result}>
              {grid.cols} × {grid.rows} で作成
            </button>
          </div>
        </div>
      </form>
    </dialog>
  )
}

