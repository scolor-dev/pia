import { Grid3x3, X } from 'lucide-react'
import type { Files } from '../workspace'

type Props = {
  files: Files
  tabs: string[]
  activeId: string | null
  onSelect: (id: string) => void
  onClose: (id: string) => void
}

export function EditorTabs({ files, tabs, activeId, onSelect, onClose }: Props) {
  return (
    <div className="tabs" role="tablist" aria-label="開いているファイル">
      {tabs.map((id) => {
        const file = files[id]
        const active = id === activeId
        return (
          <div
            key={id}
            className="tab"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(id)}
            onAuxClick={(e) => e.button === 1 && onClose(id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelect(id)
            }}
          >
            <Grid3x3 className="file-icon" size={16} />
            <span className="tab-label">{file.name}</span>
            <button
              type="button"
              className="tab-close"
              aria-label={`${file.name} を閉じる`}
              onClick={(e) => {
                e.stopPropagation()
                onClose(id)
              }}
            >
              <X size={16} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
