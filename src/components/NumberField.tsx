import { useState } from 'react'

type Props = {
  value: number
  min: number
  max: number
  onChange: (n: number) => void
  label: string
  suffix?: string
  className?: string
  /** 小数点以下の桁数（0 なら整数） */
  precision?: number
}

/** 入力途中の値を許しつつ、確定時に範囲内へ丸める数値入力。↑↓ キーで増減（Shift で 10 倍） */
export function NumberField({ value, min, max, onChange, label, suffix, className, precision = 0 }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const factor = 10 ** precision
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * factor) / factor))
  const allowed = new RegExp(`[^\\d${precision > 0 ? '.' : ''}${min < 0 ? '-' : ''}]`, 'g')

  const commit = () => {
    if (draft !== null) {
      const n = Number(draft)
      if (draft.trim() !== '' && Number.isFinite(n)) onChange(clamp(n))
    }
    setDraft(null)
  }

  return (
    <span className={`number-field ${className ?? ''}`}>
      <input
        type="text"
        inputMode={precision > 0 ? 'decimal' : 'numeric'}
        aria-label={label}
        value={draft ?? String(clamp(value))}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const v = e.target.value.replace(allowed, '')
          setDraft(v)
          const n = Number(v)
          if (v !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(clamp(n))
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const unit = precision > 0 ? 1 / factor : 1
            const step = (e.shiftKey ? 10 : 1) * unit * (e.key === 'ArrowUp' ? 1 : -1)
            setDraft(null)
            onChange(clamp(value + step))
          }
        }}
      />
      {suffix && <span className="number-suffix">{suffix}</span>}
    </span>
  )
}
