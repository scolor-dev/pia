import { ArrowLeftRight, Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ColorPicker } from './ColorPicker'
import { HexField } from './HexField'

type Props = {
  palette: string[]
  primary: string
  secondary: string
  onPrimary: (c: string) => void
  onSecondary: (c: string) => void
  onSwap: () => void
  onPaletteAdd: (c: string) => number
  onPaletteChange: (index: number, c: string) => void
  onPaletteRemove: (index: number) => void
}

/** ピッカーが編集している対象 */
type Target = 'primary' | 'secondary' | number

export function ColorPanel(p: Props) {
  const { palette, primary, secondary } = p
  const [target, setTarget] = useState<Target>('primary')
  const [editMode, setEditMode] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(true)

  const editingPalette = typeof target === 'number' && target < palette.length
  const targetColor = editingPalette ? palette[target] : target === 'secondary' ? secondary : primary
  const targetLabel = editingPalette ? `パレット ${target + 1}` : target === 'secondary' ? 'サブカラー' : 'メインカラー'

  const setTargetColor = (c: string) => {
    if (typeof target === 'number') {
      // 選択中の描画色がこのパレット色なら一緒に変える
      const old = palette[target]
      p.onPaletteChange(target, c)
      if (primary === old) p.onPrimary(c)
      if (secondary === old) p.onSecondary(c)
    } else if (target === 'secondary') p.onSecondary(c)
    else p.onPrimary(c)
  }

  const exitEditMode = () => {
    setEditMode(false)
    if (typeof target === 'number') setTarget('primary')
  }

  const addColor = () => {
    const index = p.onPaletteAdd(targetColor)
    if (editMode) setTarget(index)
  }

  const removeColor = (index: number) => {
    p.onPaletteRemove(index)
    const next = Math.min(index, palette.length - 2)
    setTarget(next >= 0 ? next : 'primary')
  }

  const selectSlot = (slot: 'primary' | 'secondary') => {
    setEditMode(false)
    setTarget(slot)
  }

  return (
    <section className="pane color-panel" aria-labelledby="color-title">
      <header className="pane-title color-title">
        <span id="color-title">カラー</span>
        <button
          type="button"
          className="icon-button"
          aria-expanded={pickerOpen}
          aria-controls="color-picker"
          title={pickerOpen ? 'ピッカーをたたむ' : 'ピッカーを開く'}
          aria-label="カラーピッカー"
          onClick={() => setPickerOpen((o) => !o)}
        >
          <ChevronDown size={16} className="collapse-icon" />
        </button>
      </header>

      <div className="color-body">
        {/* 現在の色：クリックでピッカーの編集対象に */}
        <div className="current-colors">
          <div className="swatch-stack">
            <button
              type="button"
              className="swatch swatch-secondary"
              style={{ background: secondary }}
              aria-label={`サブカラー ${secondary.toUpperCase()}`}
              aria-pressed={target === 'secondary'}
              title="サブカラー（右クリックで描画）"
              onClick={() => selectSlot('secondary')}
            />
            <button
              type="button"
              className="swatch swatch-primary"
              style={{ background: primary }}
              aria-label={`メインカラー ${primary.toUpperCase()}`}
              aria-pressed={target === 'primary'}
              title="メインカラー（左クリックで描画）"
              onClick={() => selectSlot('primary')}
            />
          </div>
          <div className="current-meta">
            <span className="target-label">{targetLabel}</span>
            <HexField label={`${targetLabel}の HEX`} value={targetColor} onChange={setTargetColor} />
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={p.onSwap}
            title="メインとサブを入れ替え (X)"
            aria-label="メインとサブを入れ替え"
          >
            <ArrowLeftRight size={16} />
          </button>
        </div>

        {pickerOpen && (
          <div id="color-picker">
            <ColorPicker key={String(target)} color={targetColor} onChange={setTargetColor} />
          </div>
        )}

        {/* パレット */}
        <div className="palette-header">
          <span>パレット</span>
          <div className="palette-actions">
            {editMode && editingPalette && (
              <button
                type="button"
                className="icon-button"
                onClick={() => removeColor(target)}
                title={`パレット ${target + 1} を削除 (Delete)`}
                aria-label="選択中の色をパレットから削除"
              >
                <Trash2 size={14} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              onClick={addColor}
              title={`${targetColor.toUpperCase()} をパレットに追加`}
              aria-label="今の色をパレットに追加"
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-pressed={editMode}
              title={editMode ? 'パレットの編集を終了' : 'パレットを編集'}
              aria-label="パレットを編集"
              onClick={() => (editMode ? exitEditMode() : setEditMode(true))}
            >
              {editMode ? <Check size={16} /> : <Pencil size={14} />}
            </button>
          </div>
        </div>

        <p className="palette-hint">
          {editMode ? '色をクリックして上のピッカーで変更' : '左: メイン ／ 右: サブ ／ ダブルクリック: 編集'}
        </p>

        <div className="palette" data-editing={editMode || undefined} role="group" aria-label="パレット">
          {palette.map((c, i) => (
            <button
              key={i}
              type="button"
              className="palette-cell"
              style={{ background: c }}
              aria-label={c.toUpperCase()}
              aria-pressed={editMode ? target === i : c === primary}
              data-secondary={!editMode && c === secondary ? true : undefined}
              title={c.toUpperCase()}
              onClick={() => {
                if (editMode) setTarget(i)
                else {
                  p.onPrimary(c)
                  setTarget('primary')
                }
              }}
              onDoubleClick={() => {
                setEditMode(true)
                setTarget(i)
                setPickerOpen(true)
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                if (editMode) return
                p.onSecondary(c)
                setTarget('secondary')
              }}
              onKeyDown={(e) => {
                if (editMode && (e.key === 'Delete' || e.key === 'Backspace')) {
                  e.preventDefault()
                  removeColor(i)
                }
              }}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
