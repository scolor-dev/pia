import { useLayoutEffect, useRef } from 'react'
import { useLightDismiss } from '../useLightDismiss'

export type MenuItem = {
  label: string
  icon?: React.ReactNode
  separator?: boolean
  danger?: boolean
  onSelect: () => void
}

type Props = { x: number; y: number; items: MenuItem[]; label: string; onClose: () => void }

/** 右クリック位置に出るメニュー */
export function ContextMenu({ x, y, items, label, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useLightDismiss(ref, onClose)

  useLayoutEffect(() => {
    const el = ref.current!
    if (!el.matches(':popover-open')) el.showPopover()
    // 画面からはみ出さないように補正
    const r = el.getBoundingClientRect()
    el.style.left = `${Math.min(x, window.innerWidth - r.width - 4)}px`
    el.style.top = `${Math.min(y, window.innerHeight - r.height - 4)}px`
    el.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
  }, [x, y])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const list = [...ref.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    const i = list.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => {
      e.preventDefault()
      list[(n + list.length) % list.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(list.length - 1)
    else if (e.key === 'Tab') onClose()
  }

  return (
    <div
      ref={ref}
      className="context-menu"
      popover="manual"
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => [
        item.separator && <hr key={`${item.label}-sep`} aria-hidden="true" />,
        <button
          key={item.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-danger={item.danger || undefined}
          onPointerMove={(e) => e.currentTarget.focus({ preventScroll: true })}
          onClick={() => {
            onClose()
            item.onSelect()
          }}
        >
          <span className="menu-icon" aria-hidden="true">
            {item.icon}
          </span>
          {item.label}
        </button>,
      ])}
    </div>
  )
}
