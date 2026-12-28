/**
 * ブラウザ内（IndexedDB）への自動保存。
 * - workspace: ファイル一覧とフォルダー構成
 * - colors: パレット・メイン/サブカラー
 * - ui: 開いているタブ・ツール設定
 * - doc:<id>: 各ファイルのピクセル
 */

const DB_NAME = 'pia'
const STORE = 'kv'
const DELAY = 300

let dbPromise: Promise<IDBDatabase> | null = null

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

/** 保存されているすべての値を読み込む（失敗したら空） */
export async function loadAll(): Promise<Map<string, unknown>> {
  const out = new Map<string, unknown>()
  try {
    const store = (await db()).transaction(STORE).objectStore(STORE)
    await new Promise<void>((resolve, reject) => {
      const req = store.openCursor()
      req.onsuccess = () => {
        const c = req.result
        if (!c) return resolve()
        out.set(c.key as string, c.value)
        c.continue()
      }
      req.onerror = () => reject(req.error)
    })
  } catch (e) {
    console.warn('保存データを読み込めませんでした', e)
  }
  return out
}

const pending = new Map<string, { timer: number; get: () => unknown }>()

async function write(key: string, value: unknown) {
  try {
    const tx = (await db()).transaction(STORE, 'readwrite')
    if (value === undefined) tx.objectStore(STORE).delete(key)
    else tx.objectStore(STORE).put(value, key)
    await done(tx)
  } catch (e) {
    console.warn(`保存に失敗しました: ${key}`, e)
  }
}

/** 少し待ってまとめて保存する。get は保存時点の最新値を返す関数 */
export function save(key: string, get: () => unknown) {
  const p = pending.get(key)
  if (p) clearTimeout(p.timer)
  const timer = window.setTimeout(() => {
    pending.delete(key)
    write(key, get())
  }, DELAY)
  pending.set(key, { timer, get })
}

export function remove(key: string) {
  const p = pending.get(key)
  if (p) clearTimeout(p.timer)
  pending.delete(key)
  write(key, undefined)
}

/** 待機中の保存をすぐ実行（タブを閉じる・隠すとき） */
export function flush() {
  for (const [key, p] of pending) {
    clearTimeout(p.timer)
    write(key, p.get())
  }
  pending.clear()
}

window.addEventListener('pagehide', flush)
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
