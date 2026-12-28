import { useEffect, useRef, useState } from 'react'

type Props = {
  kind: 'file' | 'folder'
  location: string
  existingNames: string[]
  onSubmit: (name: string, width: number, height: number) => void
  onClose: () => void
}

const PRESETS = [8, 16, 24, 32, 48, 64, 128]
const MAX_SIZE = 1024

export function NewItemDialog({ kind, location, existingNames, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [width, setWidth] = useState(16)
  const [height, setHeight] = useState(16)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // アンマウントで要素ごと消えるので、ここで close() はしない（close イベントで二重に閉じるため）
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
  }, [])

  const isFile = kind === 'file'
  const title = isFile ? '新しいファイル' : '新しいフォルダー'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const base = name.trim().replace(/\.pia$/i, '')
    if (!base) return setError('名前を入力してください')
    if (/[\\/:*?"<>|]/.test(base)) return setError('使えない文字が含まれています（\\ / : * ? " < > |）')
    const full = isFile ? `${base}.pia` : base
    if (existingNames.some((n) => n.toLowerCase() === full.toLowerCase())) {
      return setError(`「${full}」はこの場所に既にあります`)
    }
    if (isFile && !(width >= 1 && width <= MAX_SIZE && height >= 1 && height <= MAX_SIZE)) {
      return setError(`サイズは 1〜${MAX_SIZE} で指定してください`)
    }
    onSubmit(full, width, height)
  }

  const sizeInput = (label: string, value: number, set: (v: number) => void) => (
    <input
      type="number"
      aria-label={label}
      min={1}
      max={MAX_SIZE}
      required
      value={Number.isNaN(value) ? '' : value}
      onChange={(e) => set(Math.floor(e.target.valueAsNumber))}
    />
  )

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="new-item-title" onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id="new-item-title">{title}</h2>
        <p className="dialog-location">場所: {location}</p>

        <label className="field">
          <span>名前</span>
          <span className="name-input">
            <input
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
              placeholder={isFile ? 'sprite' : 'folder'}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'new-item-error' : undefined}
            />
            {isFile && <span className="ext">.pia</span>}
          </span>
        </label>

        {isFile && (
          <fieldset className="field">
            <legend>サイズ（ピクセル）</legend>
            <div className="size-inputs">
              {sizeInput('幅', width, setWidth)}
              <span aria-hidden="true">×</span>
              {sizeInput('高さ', height, setHeight)}
            </div>
            <div className="size-presets">
              {PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="chip"
                  aria-pressed={width === n && height === n}
                  onClick={() => {
                    setWidth(n)
                    setHeight(n)
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <p className="dialog-error" id="new-item-error" role="alert">
          {error}
        </p>

        <div className="dialog-actions">
          <button type="button" className="btn" onClick={() => ref.current!.close()}>
            キャンセル
          </button>
          <button type="submit" className="btn btn-primary">
            作成
          </button>
        </div>
      </form>
    </dialog>
  )
}
