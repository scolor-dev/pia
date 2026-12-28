import type { LucideIcon } from 'lucide-react'
import {
  Circle,
  Eraser,
  Hand,
  PaintBucket,
  Pencil,
  Pipette,
  Slash,
  Square,
  SquareDashed,
} from 'lucide-react'

export type ToolId = 'pen' | 'eraser' | 'fill' | 'line' | 'rect' | 'ellipse' | 'eyedropper' | 'select' | 'hand'

export type Tool = { id: ToolId; label: string; shortcut: string; icon: LucideIcon }

/** 右端のツールバーに並ぶ順番。null は区切り線 */
export const TOOLBAR: (Tool | null)[] = [
  { id: 'pen', label: 'ペン', shortcut: 'B', icon: Pencil },
  { id: 'eraser', label: '消しゴム', shortcut: 'E', icon: Eraser },
  { id: 'fill', label: '塗りつぶし', shortcut: 'G', icon: PaintBucket },
  null,
  { id: 'line', label: '直線', shortcut: 'L', icon: Slash },
  { id: 'rect', label: '矩形', shortcut: 'U', icon: Square },
  { id: 'ellipse', label: '楕円', shortcut: 'O', icon: Circle },
  null,
  { id: 'eyedropper', label: 'スポイト', shortcut: 'I', icon: Pipette },
  { id: 'select', label: '範囲選択（未実装）', shortcut: 'M', icon: SquareDashed },
  { id: 'hand', label: '手のひら（移動）', shortcut: 'H', icon: Hand },
]

export const TOOLS = TOOLBAR.filter((t): t is Tool => t !== null)

export type PixelFile = { id: string; name: string; width: number; height: number }

export type TreeNode =
  | { kind: 'folder'; id: string; name: string; children: TreeNode[] }
  | { kind: 'file'; fileId: string }

// 仮のワークスペース（保存機能を作るまでの初期データ）
export const INITIAL_FILES: Record<string, PixelFile> = {
  player: { id: 'player', name: 'player.pia', width: 16, height: 16 },
  enemy: { id: 'enemy', name: 'enemy.pia', width: 16, height: 16 },
  grass: { id: 'grass', name: 'grass.pia', width: 32, height: 32 },
  water: { id: 'water', name: 'water.pia', width: 32, height: 32 },
  logo: { id: 'logo', name: 'logo.pia', width: 64, height: 32 },
}

export const INITIAL_TREE: TreeNode[] = [
  {
    kind: 'folder',
    id: 'sprites',
    name: 'sprites',
    children: [
      { kind: 'file', fileId: 'enemy' },
      { kind: 'file', fileId: 'player' },
    ],
  },
  {
    kind: 'folder',
    id: 'tiles',
    name: 'tiles',
    children: [
      { kind: 'file', fileId: 'grass' },
      { kind: 'file', fileId: 'water' },
    ],
  },
  { kind: 'file', fileId: 'logo' },
]

// ---------- ツール設定 ----------

export type BrushShape = 'square' | 'circle'

export type ToolOptions = {
  pen: { size: number; shape: BrushShape }
  eraser: { size: number; shape: BrushShape }
  fill: { contiguous: boolean }
  line: { size: number }
  rect: { size: number; filled: boolean }
  ellipse: { size: number; filled: boolean }
}

export const DEFAULT_TOOL_OPTIONS: ToolOptions = {
  pen: { size: 1, shape: 'square' },
  eraser: { size: 1, shape: 'square' },
  fill: { contiguous: true },
  line: { size: 1 },
  rect: { size: 1, filled: false },
  ellipse: { size: 1, filled: false },
}

export const MAX_BRUSH_SIZE = 32

export const DEFAULT_PALETTE = [
  '#000000', '#3a3a3a', '#7a7a7a', '#b8b8b8', '#ffffff', '#6b4226',
  '#5c1a1a', '#b3261e', '#f05a4f', '#8a4b14', '#e07b24', '#ffb15c',
  '#c9a227', '#ffe066', '#f2c6a0', '#1f5e2e', '#3aa655', '#9be07a',
  '#1b2f6b', '#2f6fdb', '#7fb8ff', '#4a2470', '#8e4fd6', '#d6a8ff',
]
