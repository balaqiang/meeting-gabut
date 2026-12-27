'use client'

import { useEffect } from 'react'

export default function HomePage() {
  useEffect(() => {
    let cleanup = null
    let cancelled = false
    import('../src/main.js').then(({ initLakon }) => {
      if (!cancelled) cleanup = initLakon()
    })
    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [])

  return (
    <>
      <canvas id="stage" aria-label="Panggung latihan 3D"></canvas>
      <div id="shade"></div>
      <div id="labels"></div>
      <div id="action" role="group" aria-label="Aksi di sekitar"></div>
      <div id="footprint" hidden></div>
      <header>
        <div className="brand"><i data-i="Drama"></i>Lakon</div>
        <div className="rooms glass">
          <button id="rooms" aria-label="Menu ruang" title="Buat atau gabung ruang">
            <span id="status"></span>
            <strong id="code">······</strong>
            <span id="venueTag" className="venuePill">Teater</span>
            <i data-i="ChevronDown"></i>
          </button>
          <button id="copy" title="Salin kode ruang" aria-label="Salin kode ruang"><i data-i="Copy"></i></button>
        </div>
        <div className="spacer"></div>
        <div className="stats glass">
          <button id="bgm" aria-label="Matikan musik latar" title="Matikan musik latar (M)"><i data-i="Music"></i></button>
          <button id="board" aria-label="Papan skor" title="Papan skor"><i data-i="Trophy"></i><b id="scoreVal">0</b></button>
          <button id="users" aria-label="Daftar pemain" title="Daftar pemain"><i data-i="UsersRound"></i><b id="count">1/10</b></button>
        </div>
        <button id="invite" className="gold" aria-label="Undang pemain"><i data-i="Link"></i><span>Undang</span></button>
        <button id="leave" className="glass" aria-label="Keluar ruang" title="Keluar ruang"><i data-i="DoorOpen"></i></button>
      </header>
      <div id="toast" role="status"></div>
      <div id="touch">
        <div id="stick"><div></div></div>
        <div id="turn">
          <button className="glass" data-dir="q" aria-label="Putar kiri"><i data-i="RotateCcw"></i></button>
          <button className="glass" data-dir="r" aria-label="Putar kanan"><i data-i="RotateCw"></i></button>
        </div>
      </div>
      <footer>
        <button id="guide" className="glass" aria-label="Panduan"><i data-i="CircleHelp"></i><span>Panduan</span></button>
        <div className="center">
          <div id="hints">
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Gerak</span>
            <span><kbd>Q</kbd><kbd>R</kbd> Putar</span>
            <span><kbd>V</kbd> Perspektif</span>
            <span><i data-i="MousePointer2"></i> Klik untuk jalan</span>
          </div>
          <nav className="glass" aria-label="Kontrol panggung">
            <button id="backPlay" className="gold" hidden><i data-i="Play"></i>Kembali bermain</button>
            <button id="wings"><i data-i="ArrowRightFromLine"></i><span>Samping</span></button>
            <button id="floor"><i data-i="ArrowDownFromLine"></i><span>Lt. Bawah</span></button>
            <div className="divider"></div>
            <button id="avatar"><i data-i="Shirt"></i>Karakter</button>
            <button id="pose"><i data-i="PersonStanding"></i>Gestur</button>
            <button id="prop"><i data-i="Armchair"></i>Properti</button>
            <div className="divider"></div>
            <button id="camera"><i data-i="Camera"></i>Kamera</button>
            <button id="jump" hidden title="Loncat (Spasi)" aria-label="Loncat"><i data-i="ArrowBigUp"></i><span>Loncat</span></button>
          </nav>
        </div>
        <button id="expand" className="glass" title="Layar penuh" aria-label="Layar penuh"><i data-i="Maximize"></i></button>
      </footer>
      <section id="panel" aria-label="Menu panggung" hidden></section>
      <dialog id="modal"></dialog>
    </>
  )
}
