import { useEffect, useMemo, useRef, useState } from 'react'
import { detectScale, downFactors, getDoc, MAX_DOC_SIZE, mixedBlocks, type ScaleSpec, scaledSize } from '../documents'
import type { PixelFile } from '../model'
import { NumberField } from './NumberField'

type Props = {
  file: PixelFile
  direction: 'up' | 'down'
  onSubmit: (spec: ScaleSpec, asNewFile: boolean) => void
  onClose: () => void
}

const UP_PRESETS = [2, 3, 4, 8]

export function ScaleDialog({ file, direction, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const doc = getDoc(file)
  const isUp = direction === 'up'

  // 縮小：使える倍率と、拡大されたままの絵ならその倍率を自動で選ぶ
  const factors = useMemo(() => (isUp ? [] : downFactors(doc.width, doc.height)), [isUp, doc])
  const detected = useMemo(() => (isUp ? null : detectScale(doc)), [isUp, doc])

  const [factor, setFactor] = useState(() => (isUp ? 2 : (detected ?? factors[0] ?? 2)))
  const [method, setMethod] = useState<'mode' | 'topleft'>('mode')
  const [asNew, setAsNew] = useState(false)

  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])

  const spec: ScaleSpec = isUp ? { direction: 'up', factor } : { direction: 'down', factor, method }
  const { width: w, height: h } = scaledSize(doc, spec)
  const valid = isUp ? w <= MAX_DOC_SIZE && h <= MAX_DOC_SIZE : factors.includes(factor)
  const mixed = useMemo(() => (!isUp && valid ? mixedBlocks(doc, factor) : 0), [isUp, valid, doc, factor])

  const error = isUp
    ? valid
      ? ''
      : `大きすぎます（最大 ${MAX_DOC_SIZE} × ${MAX_DOC_SIZE}）`
    : factors.length === 0
      ? `${doc.width} × ${doc.height} は割り切れる倍率がないため縮小できません`
      : ''

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="scale-title" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSubmit(spec, asNew)
        }}
      >
        <h2 id="scale-title">{isUp ? 'スケールアップ' : 'スケールダウン'}</h2>
        <p className="dialog-location">{file.name}</p>

        {(isUp || factors.length > 0) && (
          <fieldset className="field">
            <legend>
              {isUp ? `倍率（1px を ${factor}×${factor}px に）` : `倍率（${factor}×${factor}px を 1px に）`}
            </legend>
            {isUp ? (
              <div className="size-inputs">
                <NumberField label="倍率" value={factor} min={2} max={16} suffix="倍" onChange={setFactor} />
                <div className="size-presets">
                  {UP_PRESETS.map((n) => (
                    <button key={n} type="button" className="chip" aria-pressed={factor === n} onClick={() => setFactor(n)}>
                      {n}倍
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="size-presets">
                {factors.map((n) => (
                  <button key={n} type="button" className="chip" aria-pressed={factor === n} onClick={() => setFactor(n)}>
                    1/{n}
                    {n === detected ? '（推奨）' : ''}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
        )}

        {valid && (
          <p className="scale-result">
            {doc.width} × {doc.height} → <strong>{w} × {h}</strong>
          </p>
        )}

        {!isUp && valid && (
          <fieldset className="field">
            <legend>ブロックの色</legend>
            {mixed === 0 ? (
              <p className="field-hint">すべてのブロックが 1 色なので、そのまま元に戻せます</p>
            ) : (
              <>
                <p className="field-hint warn">{mixed} 個のブロックに複数の色が混ざっています</p>
                <label className="radio-row">
                  <input type="radio" name="down-method" checked={method === 'mode'} onChange={() => setMethod('mode')} />
                  ブロック内で一番多い色
                </label>
                <label className="radio-row">
                  <input type="radio" name="down-method" checked={method === 'topleft'} onChange={() => setMethod('topleft')} />
                  ブロックの左上の色
                </label>
              </>
            )}
          </fieldset>
        )}

        <fieldset className="field">
          <legend>保存のしかた</legend>
          <label className="radio-row">
            <input type="radio" name="scale-target" checked={!asNew} onChange={() => setAsNew(false)} />
            このファイルを変更
          </label>
          <label className="radio-row">
            <input type="radio" name="scale-target" checked={asNew} onChange={() => setAsNew(true)} />
            新しいファイルとして作成（元のファイルは残す）
          </label>
          {!asNew && <p className="field-hint">サイズが変わるため、このファイルの「元に戻す」履歴はリセットされます</p>}
        </fieldset>

        <p className="dialog-error" role="alert">
          {error}
        </p>

        <div className="dialog-actions">
          <button type="button" className="btn" onClick={() => ref.current!.close()}>
            キャンセル
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            {asNew ? '作成' : isUp ? '拡大' : '縮小'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
