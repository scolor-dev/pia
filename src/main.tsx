import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadInitialState } from './persist'
import { preventPageZoom } from './preventPageZoom'

preventPageZoom()

// 保存データを読み込んでから表示する
loadInitialState().then((initial) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App initial={initial} />
    </StrictMode>,
  )
})
