import { useEffect, useRef } from 'react'

type Props = {
  title: string
  message: React.ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({ title, message, confirmLabel, danger, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="confirm-title" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm()
        }}
      >
        <h2 id="confirm-title">{title}</h2>
        <div className="confirm-message">{message}</div>
        <div className="dialog-actions">
          {/* 誤操作を防ぐため、キャンセルに最初のフォーカスを置く */}
          <button type="button" className="btn" autoFocus onClick={() => ref.current!.close()}>
            キャンセル
          </button>
          <button type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
