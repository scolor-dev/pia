import { hydrateDoc, onDocChange } from './documents'
import {
  DEFAULT_PALETTE,
  DEFAULT_TOOL_OPTIONS,
  INITIAL_FILES,
  INITIAL_TREE,
  type ToolId,
  type ToolOptions,
  type TreeNode,
} from './model'
import { loadAll, remove, save } from './storage'
import type { Files } from './workspace'

export type Workspace = { files: Files; tree: TreeNode[] }
export type Colors = { palette: string[]; primary: string; secondary: string }
export type UiState = { tabs: string[]; activeId: string | null; tool: ToolId; toolOptions: ToolOptions }
export type InitialState = { workspace: Workspace; colors: Colors; ui: UiState }

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)

/** ツリーから、ファイル一覧にないファイルを取り除く（壊れた保存データ対策） */
const cleanTree = (nodes: TreeNode[], files: Files): TreeNode[] =>
  nodes
    .filter((n) => n.kind === 'folder' || files[n.fileId])
    .map((n) => (n.kind === 'folder' ? { ...n, children: cleanTree(n.children, files) } : n))

/** 保存データを読み込み、ピクセルも復元する。無いものは初期値 */
export async function loadInitialState(): Promise<InitialState> {
  const data = await loadAll()

  for (const [key, value] of data) {
    if (!key.startsWith('doc:')) continue
    const v = value as { width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer> }
    if (v?.pixels instanceof Uint8ClampedArray && v.pixels.length === v.width * v.height * 4) {
      hydrateDoc(key.slice(4), v.width, v.height, v.pixels)
    }
  }

  const ws = data.get('workspace') as Workspace | undefined
  const workspace =
    ws && typeof ws.files === 'object' && Array.isArray(ws.tree)
      ? { files: ws.files, tree: cleanTree(ws.tree, ws.files) }
      : { files: INITIAL_FILES, tree: INITIAL_TREE }

  const c = data.get('colors') as Partial<Colors> | undefined
  const colors: Colors = {
    palette: Array.isArray(c?.palette) && c.palette.every(isHex) ? c.palette : DEFAULT_PALETTE,
    primary: isHex(c?.primary) ? c.primary : '#000000',
    secondary: isHex(c?.secondary) ? c.secondary : '#ffffff',
  }

  const u = data.get('ui') as Partial<UiState> | undefined
  const tabs = (Array.isArray(u?.tabs) ? u.tabs : ws ? [] : ['player']).filter((id) => workspace.files[id])
  const ui: UiState = {
    tabs,
    activeId: u?.activeId && tabs.includes(u.activeId) ? u.activeId : (tabs[0] ?? null),
    tool: u?.tool ?? 'pen',
    toolOptions: { ...DEFAULT_TOOL_OPTIONS, ...u?.toolOptions },
  }

  return { workspace, colors, ui }
}

// ---------- 保存 ----------

onDocChange((doc) =>
  save(`doc:${doc.id}`, () => ({ width: doc.width, height: doc.height, pixels: doc.pixels.slice() })),
)

export const saveWorkspace = (w: Workspace) => save('workspace', () => w)
export const saveColors = (c: Colors) => save('colors', () => c)
export const saveUi = (u: UiState) => save('ui', () => u)
export const removeDocData = (id: string) => remove(`doc:${id}`)
