import { useState } from 'react'
import { normalizeHex } from '../color'

/** HEX 入力。6桁そろった時点で即反映、確定時に #rgb なども受け付ける */
export function HexField({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const hex = draft === null ? null : normalizeHex(draft)
    if (hex) onChange(hex)
    setDraft(null)
  }
  return (
    <input
      className="hex-input"
      aria-label={label}
      value={draft ?? value.toUpperCase()}
      spellCheck={false}
      maxLength={7}
      aria-invalid={draft !== null && !normalizeHex(draft) ? true : undefined}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setDraft(e.target.value)
        const hex = normalizeHex(e.target.value)
        if (hex && e.target.value.replace('#', '').length === 6) onChange(hex)
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}
