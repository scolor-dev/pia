import {
  ChevronRight,
  Download,
  FileArchive,
  FileImage,
  FilePlus,
  FileUp,
  FolderPlus,
  Grid3x3,
  ImagePlus,
  Maximize2,
  Minimize2,
  Trash2,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { getDoc, parsePia, type ScaleSpec, serializePia, toPng } from '../documents'
import type { TreeNode } from '../model'
import {
  childrenOf,
  type Files,
  filesUnder,
  findFolder,
  findParentId,
  folderPath,
  type NodeRef,
  nodeName,
  uniqueName,
} from '../workspace'
import { downloadBlob, makeZip } from '../zip'
import { ConfirmDialog } from './ConfirmDialog'
import { type MenuItem, ContextMenu } from './ContextMenu'
import { ImportImageDialog } from './ImportImageDialog'
import { NewItemDialog } from './NewItemDialog'
import { ScaleDialog } from './ScaleDialog'

type Props = {
  tree: TreeNode[]
  files: Files
  activeId: string | null
  onOpen: (fileId: string) => void
  palette: string[]
  onCreateFile: (
    parentId: string | null,
    name: string,
    width: number,
    height: number,
    pixels?: Uint8ClampedArray<ArrayBuffer>,
  ) => void
  onCreateFolder: (parentId: string | null, name: string) => void
  onAddPaletteColors: (colors: string[]) => void
  onScaleFile: (fileId: string, spec: ScaleSpec, asNewFile: boolean) => void
  onDelete: (ref: NodeRef) => void
}

type DialogKind = 'file' | 'folder' | 'image'
type MenuState = { x: number; y: number; target: NodeRef | null }

export function Explorer(props: Props) {
  const { tree, files, activeId, onOpen, onCreateFile, onCreateFolder } = props
  const [selected, setSelected] = useState<NodeRef | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [dialog, setDialog] = useState<{ kind: DialogKind; parentId: string | null } | null>(null)
  const [scaling, setScaling] = useState<{ fileId: string; direction: 'up' | 'down' } | null>(null)
  const [deleting, setDeleting] = useState<NodeRef | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const piaInputRef = useRef<HTMLInputElement>(null)
  const piaTargetRef = useRef<string | null>(null)

  /** 作成先：選択中のフォルダー、またはファイルの親フォルダー */
  const folderFor = (ref: NodeRef | null) =>
    !ref ? null : ref.kind === 'folder' ? ref.id : (findParentId(tree, ref) ?? null)

  const setOpen = (id: string, open: boolean) =>
    setCollapsed((s) => {
      if (open !== s.has(id)) return s
      const next = new Set(s)
      if (open) next.delete(id)
      else next.add(id)
      return next
    })

  const openContextMenu = (e: React.MouseEvent, ref: NodeRef | null) => {
    e.preventDefault()
    e.stopPropagation()
    setSelected(ref)
    setMenu({ x: e.clientX, y: e.clientY, target: ref })
  }

  const namesIn = (parentId: string | null) => (childrenOf(tree, parentId) ?? []).map((n) => nodeName(n, files))

  const startCreate = (kind: DialogKind, parentId: string | null) => {
    if (parentId) setOpen(parentId, true)
    setDialog({ kind, parentId })
  }

  /** .pia を開く（複数可）。同名があれば「名前 (2).pia」にする */
  const openPia = (parentId: string | null) => {
    piaTargetRef.current = parentId
    setImportError(null)
    piaInputRef.current!.click()
  }

  const onPiaSelected = async (list: FileList) => {
    const parentId = piaTargetRef.current
    const names = namesIn(parentId)
    const errors: string[] = []
    for (const f of list) {
      if (!/\.pia$/i.test(f.name)) {
        errors.push(`${f.name}: .pia ファイルではありません`)
        continue
      }
      try {
        const { width, height, pixels } = parsePia(await f.text())
        const name = uniqueName(f.name, names)
        names.push(name)
        onCreateFile(parentId, name, width, height, pixels)
      } catch (err) {
        errors.push(`${f.name}: ${(err as Error).message}`)
      }
    }
    if (parentId) setOpen(parentId, true)
    setImportError(errors.length ? errors.join('\n') : null)
  }

  // ---------- ダウンロード ----------

  const downloadPia = (fileId: string) => {
    const file = files[fileId]
    downloadBlob(file.name, new Blob([serializePia(getDoc(file))], { type: 'application/json' }))
  }

  const downloadPng = async (fileId: string) => {
    const file = files[fileId]
    downloadBlob(file.name.replace(/\.pia$/i, '.png'), await toPng(getDoc(file)))
  }

  /** フォルダー（null ならすべて）を .pia の ZIP でダウンロード */
  const downloadZip = (folderId: string | null) => {
    const folder = folderId ? findFolder(tree, folderId) : null
    const nodes = folder ? folder.children : tree
    const enc = new TextEncoder()
    const entries = filesUnder(nodes, files).map(({ fileId, path }) => ({
      path,
      data: enc.encode(serializePia(getDoc(files[fileId]))),
    }))
    downloadBlob(`${folder?.name ?? 'pia'}.zip`, makeZip(entries))
  }

  // ---------- 右クリックメニュー ----------

  const menuItems = (target: NodeRef | null): MenuItem[] => {
    const parentId = folderFor(target)
    const items: MenuItem[] = [
      { label: '新しいファイル...', icon: <FilePlus size={16} />, onSelect: () => startCreate('file', parentId) },
      { label: '新しいフォルダー...', icon: <FolderPlus size={16} />, onSelect: () => startCreate('folder', parentId) },
      { label: '.pia ファイルを開く...', icon: <FileUp size={16} />, separator: true, onSelect: () => openPia(parentId) },
      { label: '画像からドット絵を作成...', icon: <ImagePlus size={16} />, onSelect: () => startCreate('image', parentId) },
    ]
    if (target?.kind === 'file') {
      const id = target.id
      items.push(
        { label: 'スケールアップ...', icon: <Maximize2 size={16} />, separator: true, onSelect: () => setScaling({ fileId: id, direction: 'up' }) },
        { label: 'スケールダウン...', icon: <Minimize2 size={16} />, onSelect: () => setScaling({ fileId: id, direction: 'down' }) },
        { label: 'ダウンロード (.pia)', icon: <Download size={16} />, separator: true, onSelect: () => downloadPia(id) },
        { label: 'PNG としてダウンロード', icon: <FileImage size={16} />, onSelect: () => downloadPng(id) },
      )
    } else {
      const folderId = target?.kind === 'folder' ? target.id : null
      items.push({
        label: folderId ? 'フォルダーをダウンロード (ZIP)' : 'すべてダウンロード (ZIP)',
        icon: <FileArchive size={16} />,
        separator: true,
        onSelect: () => downloadZip(folderId),
      })
    }
    if (target) items.push({ label: '削除...', icon: <Trash2 size={16} />, separator: true, danger: true, onSelect: () => setDeleting(target) })
    return items
  }

  const deleteMessage = (ref: NodeRef) => {
    if (ref.kind === 'file') return <p>「{files[ref.id].name}」を削除しますか？</p>
    const folder = findFolder(tree, ref.id)!
    const count = filesUnder(folder.children, files).length
    return (
      <p>
        フォルダー「{folder.name}」{count > 0 && <>と、中の {count} 個のファイル</>}を削除しますか？
      </p>
    )
  }

  const renderNodes = (nodes: TreeNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      const indent = { '--depth': depth } as React.CSSProperties
      if (node.kind === 'folder') {
        const ref: NodeRef = { kind: 'folder', id: node.id }
        return (
          <details
            key={node.id}
            className="tree-folder"
            open={!collapsed.has(node.id)}
            onToggle={(e) => setOpen(node.id, e.currentTarget.open)}
          >
            <summary
              className="tree-row"
              style={indent}
              aria-selected={selected?.kind === 'folder' && selected.id === node.id}
              onClick={() => setSelected(ref)}
              onContextMenu={(e) => openContextMenu(e, ref)}
            >
              <ChevronRight className="chevron" size={16} />
              {node.name}
            </summary>
            {renderNodes(node.children, depth + 1)}
          </details>
        )
      }
      const file = files[node.fileId]
      return (
        <button
          key={file.id}
          type="button"
          className="tree-row tree-file"
          style={indent}
          aria-current={activeId === file.id ? 'true' : undefined}
          aria-selected={selected?.kind === 'file' && selected.id === file.id}
          onClick={() => {
            setSelected({ kind: 'file', id: file.id })
            onOpen(file.id)
          }}
          onContextMenu={(e) => openContextMenu(e, { kind: 'file', id: file.id })}
        >
          <Grid3x3 className="file-icon" size={16} />
          {file.name}
        </button>
      )
    })

  return (
    <section className="pane explorer" aria-label="ファイル">
      <header className="pane-title">
        <div className="pane-actions">
          <button
            type="button"
            className="icon-button"
            title="新しいファイル..."
            aria-label="新しいファイル"
            onClick={() => startCreate('file', folderFor(selected))}
          >
            <FilePlus size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="新しいフォルダー..."
            aria-label="新しいフォルダー"
            onClick={() => startCreate('folder', folderFor(selected))}
          >
            <FolderPlus size={16} />
          </button>
          <span className="pane-actions-sep" aria-hidden="true" />
          <button
            type="button"
            className="icon-button"
            title=".pia ファイルを開く..."
            aria-label=".pia ファイルを開く"
            onClick={() => openPia(folderFor(selected))}
          >
            <FileUp size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="画像からドット絵を作成..."
            aria-label="画像からドット絵を作成"
            onClick={() => startCreate('image', folderFor(selected))}
          >
            <ImagePlus size={16} />
          </button>
        </div>
        <input
          ref={piaInputRef}
          type="file"
          accept=".pia"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onPiaSelected(e.target.files)
            e.target.value = ''
          }}
        />
      </header>

      {importError && (
        <div className="explorer-error" role="alert">
          <pre>{importError}</pre>
          <button type="button" className="icon-button" aria-label="閉じる" onClick={() => setImportError(null)}>
            ×
          </button>
        </div>
      )}

      <div
        className="tree"
        onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        onContextMenu={(e) => openContextMenu(e, null)}
        onKeyDown={(e) => {
          if (selected && (e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey))) {
            e.preventDefault()
            setDeleting(selected)
          }
        }}
      >
        {renderNodes(tree, 0)}
      </div>

      {menu && (
        // menuItems はクリック時に ref を使う関数を作るだけで、描画中には ref を読まない
        // oxlint-disable-next-line react/refs
        <ContextMenu x={menu.x} y={menu.y} label="ファイル操作" onClose={() => setMenu(null)} items={menuItems(menu.target)} />
      )}

      {deleting && (
        <ConfirmDialog
          title="削除"
          message={
            <>
              {deleteMessage(deleting)}
              <p className="field-hint warn">この操作は元に戻せません。</p>
            </>
          }
          confirmLabel="削除"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            props.onDelete(deleting)
            if (selected && selected.kind === deleting.kind && selected.id === deleting.id) setSelected(null)
            setDeleting(null)
          }}
        />
      )}

      {scaling && files[scaling.fileId] && (
        <ScaleDialog
          file={files[scaling.fileId]}
          direction={scaling.direction}
          onClose={() => setScaling(null)}
          onSubmit={(spec, asNew) => {
            props.onScaleFile(scaling.fileId, spec, asNew)
            setScaling(null)
          }}
        />
      )}

      {dialog?.kind === 'image' && (
        <ImportImageDialog
          location={folderPath(tree, dialog.parentId)}
          existingNames={namesIn(dialog.parentId)}
          palette={props.palette}
          onClose={() => setDialog(null)}
          onSubmit={(r) => {
            onCreateFile(dialog.parentId, r.name, r.width, r.height, r.pixels)
            if (r.addColors.length) props.onAddPaletteColors(r.addColors)
            setDialog(null)
          }}
        />
      )}

      {dialog && dialog.kind !== 'image' && (
        <NewItemDialog
          kind={dialog.kind}
          location={folderPath(tree, dialog.parentId)}
          existingNames={namesIn(dialog.parentId)}
          onClose={() => setDialog(null)}
          onSubmit={(name, w, h) => {
            if (dialog.kind === 'file') onCreateFile(dialog.parentId, name, w, h)
            else onCreateFolder(dialog.parentId, name)
            setDialog(null)
          }}
        />
      )}
    </section>
  )
}
