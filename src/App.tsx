import './App.css'

function App() {
  return (
    <div className="app">
      <aside className="sidebar">
        <header className="panel-title">EXPLORER</header>
      </aside>
      <main className="editor">
        <div className="tabs" />
        <div className="canvas-area">
          <p className="placeholder">ファイルを開くか新規作成してください</p>
        </div>
      </main>
      <aside className="inspector">
        <header className="panel-title">PALETTE</header>
      </aside>
    </div>
  )
}

export default App
