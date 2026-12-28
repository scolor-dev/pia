import { useEffect, useRef, useState } from 'react'
import './App.css'
import { ActivityBar } from './components/ActivityBar'
import { CanvasView } from './components/CanvasView'
import { ColorPanel } from './components/ColorPanel'
import { EditorTabs } from './components/EditorTabs'
import { Explorer } from './components/Explorer'
import { ToolBar } from './components/ToolBar'
import { createDoc, deleteDoc, getDoc, resizeDocInPlace, type ScaleSpec, scaledPixels, scaledSize } from './documents'
import { TOOLS, type ToolId, type ToolOptions, type TreeNode } from './model'
import { type InitialState, removeDocData, saveColors, saveUi, saveWorkspace } from './persist'
import { clampZoom, savedViews } from './view'
import {
  childrenOf,
  type Files,
  filesUnder,
  findFolder,
  findParentId,
  insertNode,
  type NodeRef,
  nodeName,
  removeNode,
  uniqueName,
} from './workspace'

function App({ initial }: { initial: InitialState }) {
  const [files, setFiles] = useState<Files>(initial.workspace.files)
  // 連続で作成したときも最新の一覧で並べ替えられるよう、同期的に持つ
  const filesRef = useRef<Files>(initial.workspace.files)
  const [tree, setTree] = useState<TreeNode[]>(initial.workspace.tree)
  const [tabs, setTabs] = useState<string[]>(initial.ui.tabs)
  const [activeId, setActiveId] = useState<string | null>(initial.ui.activeId)
  const [tool, setTool] = useState<ToolId>(initial.ui.tool)
  const [toolOptions, setToolOptions] = useState<ToolOptions>(initial.ui.toolOptions)
  const [palette, setPalette] = useState<string[]>(initial.colors.palette)
  const [primary, setPrimary] = useState(initial.colors.primary)
  const [secondary, setSecondary] = useState(initial.colors.secondary)

  // ブラウザ内に自動保存
  useEffect(() => saveWorkspace({ files, tree }), [files, tree])
  useEffect(() => saveColors({ palette, primary, secondary }), [palette, primary, secondary])
  useEffect(() => saveUi({ tabs, activeId, tool, toolOptions }), [tabs, activeId, tool, toolOptions])

  const openFile = (id: string) => {
    setTabs((t) => (t.includes(id) ? t : [...t, id]))
    setActiveId(id)
  }

  const closeFile = (id: string) => {
    const idx = tabs.indexOf(id)
    const next = tabs.filter((t) => t !== id)
    setTabs(next)
    if (activeId === id) setActiveId(next[Math.min(idx, next.length - 1)] ?? null)
  }

  const createFile = (
    parentId: string | null,
    name: string,
    width: number,
    height: number,
    pixels?: Uint8ClampedArray<ArrayBuffer>,
  ) => {
    const id = crypto.randomUUID()
    const file = { id, name, width, height }
    if (pixels) createDoc(file, pixels)
    filesRef.current = { ...filesRef.current, [id]: file }
    setFiles(filesRef.current)
    setTree((t) => insertNode(t, parentId, { kind: 'file', fileId: id }, filesRef.current))
    openFile(id)
  }

  /** 拡大・縮小。asNewFile なら同じフォルダーに別ファイルとして作る */
  const scaleFile = (fileId: string, spec: ScaleSpec, asNewFile: boolean) => {
    const file = filesRef.current[fileId]
    const size = scaledSize(file, spec)
    if (asNewFile) {
      const parentId = findParentId(tree, { kind: 'file', id: fileId }) ?? null
      const siblings = (childrenOf(tree, parentId) ?? []).map((n) => nodeName(n, filesRef.current))
      const suffix = spec.direction === 'up' ? `@${spec.factor}x` : `@÷${spec.factor}`
      const name = uniqueName(file.name.replace(/\.pia$/i, `${suffix}.pia`), siblings)
      createFile(parentId, name, size.width, size.height, scaledPixels(getDoc(file), spec))
      return
    }
    resizeDocInPlace(file, spec)
    // 画面上の見た目の大きさを保つ
    const v = savedViews.get(fileId)
    if (v) {
      const k = spec.direction === 'up' ? 1 / spec.factor : spec.factor
      savedViews.set(fileId, { ...v, zoom: clampZoom(v.zoom * k) })
    }
    filesRef.current = { ...filesRef.current, [fileId]: { ...file, ...size } }
    setFiles(filesRef.current)
    openFile(fileId)
  }

  /** ファイル・フォルダーの削除（フォルダーは中身ごと） */
  const deleteNode = (ref: NodeRef) => {
    const ids =
      ref.kind === 'file'
        ? [ref.id]
        : filesUnder(findFolder(tree, ref.id)?.children ?? [], filesRef.current).map((f) => f.fileId)
    const removed = new Set(ids)
    const nextFiles = { ...filesRef.current }
    for (const id of ids) {
      delete nextFiles[id]
      deleteDoc(id)
      removeDocData(id)
      savedViews.delete(id)
    }
    filesRef.current = nextFiles
    setFiles(nextFiles)
    setTree((t) => removeNode(t, ref))
    const nextTabs = tabs.filter((t) => !removed.has(t))
    setTabs(nextTabs)
    if (activeId && removed.has(activeId)) {
      const idx = tabs.indexOf(activeId)
      setActiveId(nextTabs[Math.min(idx, nextTabs.length - 1)] ?? null)
    }
  }

  const createFolder = (parentId: string | null, name: string) => {
    setTree((t) =>
      insertNode(t, parentId, { kind: 'folder', id: crypto.randomUUID(), name, children: [] }, filesRef.current),
    )
  }

  const updateToolOptions = <K extends keyof ToolOptions>(t: K, patch: Partial<ToolOptions[K]>) =>
    setToolOptions((o) => ({ ...o, [t]: { ...o[t], ...patch } }))

  const swapColors = () => {
    setPrimary(secondary)
    setSecondary(primary)
  }

  /** パレットの末尾に追加し、その位置を返す */
  const addToPalette = (c: string) => {
    setPalette((p) => [...p, c])
    return palette.length
  }

  const addPaletteColors = (colors: string[]) =>
    setPalette((p) => [...p, ...colors.filter((c) => !p.includes(c))])

  const changePaletteColor = (index: number, c: string) => setPalette((p) => p.map((v, i) => (i === index ? c : v)))
  const removePaletteColor = (index: number) => setPalette((p) => p.filter((_, i) => i !== index))

  // キーボードショートカット（ツール切り替え・色の入れ替え）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable], dialog')) return
      const key = e.key.toUpperCase()
      if (key === 'X') return swapColors()
      const t = TOOLS.find((t) => t.shortcut === key)
      if (t) setTool(t.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="app">
      <ActivityBar />
      <aside className="side-bar">
        <Explorer
          tree={tree}
          files={files}
          activeId={activeId}
          onOpen={openFile}
          onCreateFile={createFile}
          onCreateFolder={createFolder}
          palette={palette}
          onAddPaletteColors={addPaletteColors}
          onScaleFile={scaleFile}
          onDelete={deleteNode}
        />
        <ColorPanel
          palette={palette}
          primary={primary}
          secondary={secondary}
          onPrimary={setPrimary}
          onSecondary={setSecondary}
          onSwap={swapColors}
          onPaletteAdd={addToPalette}
          onPaletteChange={changePaletteColor}
          onPaletteRemove={removePaletteColor}
        />
      </aside>
      <main className="editor">
        <EditorTabs files={files} tabs={tabs} activeId={activeId} onSelect={setActiveId} onClose={closeFile} />
        {activeId ? (
          <CanvasView
            key={`${activeId}:${files[activeId].width}x${files[activeId].height}`}
            file={files[activeId]}
            tool={tool}
            options={toolOptions}
            primary={primary}
            secondary={secondary}
            onPick={(c, slot) => (slot === 'primary' ? setPrimary(c) : setSecondary(c))}
          />
        ) : (
          <div className="canvas-view empty">
            <p>左のファイル一覧からファイルを開いてください</p>
          </div>
        )}
      </main>
      <ToolBar tool={tool} options={toolOptions} onChange={setTool} onOptionsChange={updateToolOptions} />
    </div>
  )
}

export default App

