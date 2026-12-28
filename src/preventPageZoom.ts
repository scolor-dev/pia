/**
 * ブラウザ自体の拡大縮小（ピンチ・⌘/Ctrl+ホイール・⌘/Ctrl +/-/0）を無効にする。
 * キャンバスの拡大縮小は CanvasView 側で独自に処理する。
 */
export function preventPageZoom() {
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault()
    },
    { passive: false },
  )

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0', ';'].includes(e.key)) e.preventDefault()
  })

  // Safari のピンチジェスチャー
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false })
  }
}
