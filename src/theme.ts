import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

export type ColorSchemePref = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'color-scheme'

function readPref(): ColorSchemePref {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function applyPref(pref: ColorSchemePref) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  if (meta) meta.content = pref === 'system' ? 'light dark' : pref
}

/** テーマ設定（システム / ライト / ダーク）。localStorage に保存し、他タブとも同期する */
export function useColorScheme() {
  const [pref, setPref] = useState<ColorSchemePref>(readPref)

  useEffect(() => applyPref(pref), [pref])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) setPref(readPref())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const update = useCallback((next: ColorSchemePref) => {
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // 保存できなくても表示には反映する
    }
    setPref(next)
  }, [])

  return [pref, update] as const
}

const darkQuery = '(prefers-color-scheme: dark)'

/** OS 側の現在の配色（"システム" の表示用） */
export function useSystemIsDark() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(darkQuery)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(darkQuery).matches,
  )
}
