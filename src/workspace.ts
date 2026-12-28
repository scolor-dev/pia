import type { PixelFile, TreeNode } from './model'

export type Files = Record<string, PixelFile>

export const nodeName = (n: TreeNode, files: Files) => (n.kind === 'folder' ? n.name : files[n.fileId].name)

/** VSCode と同じく フォルダー → ファイル、名前順 */
function sortNodes(nodes: TreeNode[], files: Files) {
  return [...nodes].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
    return nodeName(a, files).localeCompare(nodeName(b, files), 'ja', { numeric: true })
  })
}

/** parentId のフォルダー（null ならルート）に node を追加した新しいツリー */
export function insertNode(tree: TreeNode[], parentId: string | null, node: TreeNode, files: Files): TreeNode[] {
  if (parentId === null) return sortNodes([...tree, node], files)
  return tree.map((n) =>
    n.kind !== 'folder'
      ? n
      : n.id === parentId
        ? { ...n, children: sortNodes([...n.children, node], files) }
        : { ...n, children: insertNode(n.children, parentId, node, files) },
  )
}

export function childrenOf(tree: TreeNode[], parentId: string | null): TreeNode[] | null {
  if (parentId === null) return tree
  for (const n of tree) {
    if (n.kind !== 'folder') continue
    if (n.id === parentId) return n.children
    const found = childrenOf(n.children, parentId)
    if (found) return found
  }
  return null
}

export type NodeRef = { kind: 'folder'; id: string } | { kind: 'file'; id: string }

export const matches = (n: TreeNode, ref: NodeRef) =>
  ref.kind === 'folder' ? n.kind === 'folder' && n.id === ref.id : n.kind === 'file' && n.fileId === ref.id

/** ノードの親フォルダー ID（ルート直下なら null、見つからなければ undefined） */
export function findParentId(tree: TreeNode[], ref: NodeRef, parentId: string | null = null): string | null | undefined {
  for (const n of tree) {
    if (matches(n, ref)) return parentId
    if (n.kind === 'folder') {
      const found = findParentId(n.children, ref, n.id)
      if (found !== undefined) return found
    }
  }
  return undefined
}

/** フォルダーのパス表示（例: /sprites/chars） */
export function folderPath(tree: TreeNode[], folderId: string | null): string {
  if (folderId === null) return '/'
  const walk = (nodes: TreeNode[], prefix: string): string | null => {
    for (const n of nodes) {
      if (n.kind !== 'folder') continue
      const path = `${prefix}/${n.name}`
      if (n.id === folderId) return path
      const found = walk(n.children, path)
      if (found) return found
    }
    return null
  }
  return walk(tree, '') ?? '/'
}

const INVALID_CHARS = /[\\/:*?"<>|]/

/** 名前の検証。問題なければ null */
export function validateName(name: string, existing: string[]): string | null {
  if (!name.replace(/\.pia$/i, '').trim()) return '名前を入力してください'
  if (INVALID_CHARS.test(name)) return '使えない文字が含まれています（\\ / : * ? " < > |）'
  if (existing.some((n) => n.toLowerCase() === name.toLowerCase())) return `「${name}」はこの場所に既にあります`
  return null
}

/** 重複しない名前にする（例: sprite.pia → sprite (2).pia） */
export function uniqueName(name: string, existing: string[]): string {
  const lower = new Set(existing.map((n) => n.toLowerCase()))
  if (!lower.has(name.toLowerCase())) return name
  const m = name.match(/^(.*?)(\.pia)?$/i)!
  for (let i = 2; ; i++) {
    const candidate = `${m[1]} (${i})${m[2] ?? ''}`
    if (!lower.has(candidate.toLowerCase())) return candidate
  }
}

/** ファイル名から拡張子を外し、使えない文字を置き換える */
export const baseNameOf = (fileName: string) =>
  fileName.replace(/\.[^.]+$/, '').replace(new RegExp(INVALID_CHARS, 'g'), '_') || 'image'

/** ノードを取り除いた新しいツリー */
export function removeNode(tree: TreeNode[], ref: NodeRef): TreeNode[] {
  return tree
    .filter((n) => !matches(n, ref))
    .map((n) => (n.kind === 'folder' ? { ...n, children: removeNode(n.children, ref) } : n))
}

export function findFolder(tree: TreeNode[], id: string): Extract<TreeNode, { kind: 'folder' }> | null {
  for (const n of tree) {
    if (n.kind !== 'folder') continue
    if (n.id === id) return n
    const f = findFolder(n.children, id)
    if (f) return f
  }
  return null
}

/** ノード以下のすべてのファイル ID と、ノードからの相対パス */
export function filesUnder(nodes: TreeNode[], files: Files, prefix = ''): { fileId: string; path: string }[] {
  return nodes.flatMap((n) =>
    n.kind === 'file'
      ? [{ fileId: n.fileId, path: prefix + files[n.fileId].name }]
      : filesUnder(n.children, files, `${prefix}${n.name}/`),
  )
}
