import { type RefObject, useEffect } from 'react'

/**
 * popover="manual" のポップアップを、外側を押したとき / Esc で閉じる。
 * popover="auto" の標準の自動クローズは、右クリックで開いた直後のボタンを離す操作でも
 * 閉じてしまう（macOS は contextmenu が押した瞬間に発生するため）ので使わない。
 * anchor（開いたボタン）上での操作は無視し、開閉はボタン側に任せる。
 */
export function useLightDismiss(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  anchor?: HTMLElement | null,
) {
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (ref.current?.contains(t) || anchor?.contains(t)) return
      // キャンバス上の「閉じるためのクリック」で描いてしまわないよう、そのクリックは消費する
      if ((t as Element).closest?.('.viewport')) {
        e.stopPropagation()
        e.preventDefault()
      }
      onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
      anchor?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onClose)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onClose)
    }
  }, [ref, onClose, anchor])
}
