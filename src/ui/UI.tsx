import { useEffect, useRef, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { museumConfig } from '../museum.config';
import { live, useStore, type Action } from '../store';
import { answerQuestion, closeMemory, enterMuseum, interact, startAction } from '../Systems';
import { audio } from '../audio';

const cfg = museumConfig;

function Loader() {
  const { progress, active } = useProgress();
  const phase = useStore((s) => s.phase);
  const set = useStore((s) => s.set);
  const [shown, setShown] = useState(0);
  useEffect(() => { const id = setInterval(() => setShown((v) => Math.min(progress, v + 2)), 30); return () => clearInterval(id); }, [progress]);
  // safety net: never get stuck on the loader if a progress event is missed
  useEffect(() => { const t = setTimeout(() => useStore.getState().phase === 'loading' && set({ phase: 'intro' }), 15000); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (phase === 'loading' && !active && progress >= 100) { const t = setTimeout(() => set({ phase: 'intro' }), 900); return () => clearTimeout(t); }
  }, [active, progress, phase]);
  return (
    <div className={`loader ${phase === 'loading' ? '' : 'gone'}`}>
      <div className="particles">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.37) % 6}s` }} />)}</div>
      <div className="monogram">{cfg.monogram}</div>
      <div className="loader-title">{cfg.museumName}</div>
      <div className="bar"><span style={{ width: `${shown}%` }} /></div>
      <div className="small">{Math.round(shown)}%</div>
    </div>
  );
}

function Invitation() {
  const phase = useStore((s) => s.phase);
  if (phase !== 'intro') return null;
  const days = Math.floor((Date.now() - new Date(cfg.relationshipStart).getTime()) / 864e5);
  return (
    <div className="invite fade-in">
      <div className="eyebrow">An invitation</div>
      <h1>{cfg.museumName}</h1>
      <div className="tag">{cfg.tagline}</div>
      <p>{cfg.invitation}</p>
      <div className="small">{cfg.partners.player} &amp; {cfg.partners.companion} · {days > 0 ? `${days} days together` : ''}</div>
      <button className="btn gold" onClick={enterMuseum}>Enter Our Museum</button>
      <div className="small hint">{useStore.getState().isMobile ? 'Joystick to walk · drag to look · ♥ to interact' : 'WASD to walk · Shift to run · drag to look · E interact · Q couple menu'}</div>
    </div>
  );
}

function HUD() {
  const s = useStore();
  if (!['explore', 'viewing', 'proposal', 'celebrate'].includes(s.phase)) return null;
  const total = cfg.memories.length;
  const near = s.nearMemory && s.phase === 'explore' ? cfg.memories.find((m) => m.id === s.nearMemory) : null;
  return (
    <>
      <div className="hud-top">
        <div className="room-chip">{s.room ? cfg.rooms[s.room as keyof typeof cfg.rooms].title : ''}</div>
        <div className="progress" title="Memories discovered">
          <span>{s.discovered.length}/{total}</span>
          <div className="dots">{cfg.memories.map((m) => <i key={m.id} className={s.discovered.includes(m.id) ? 'on' : ''} />)}</div>
          {!s.unlocked && <span className="small">{Math.max(0, cfg.unlockAfter - s.discovered.length)} until the secret</span>}
        </div>
        <div className="hud-btns">
          <button className="icon" onClick={() => s.set({ muted: !s.muted })} aria-label="mute">{s.muted ? '🔇' : '♪'}</button>
          <button className="icon" onClick={() => s.set({ paused: true })} aria-label="pause">❚❚</button>
        </div>
      </div>
      {near && <div className="prompt fade-in"><kbd>{s.isMobile ? 'Tap E' : 'E'}</kbd> View “{near.title}”</div>}
      {s.toast && <div className="toast fade-in" key={s.toast}>{s.toast}</div>}
    </>
  );
}

const ACTIONS: { a: Action; label: string; icon: string }[] = [
  { a: 'holdHands', label: 'Hold hands', icon: '🤝' }, { a: 'hug', label: 'Hug', icon: '🫂' },
  { a: 'carry', label: 'Carry me', icon: '💞' }, { a: 'dance', label: 'Dance', icon: '💃' }, { a: 'sit', label: 'Sit together', icon: '🪑' },
];
function CoupleMenu() {
  const { menuOpen, action, phase, set } = useStore();
  if (phase !== 'explore') return null;
  return (
    <>
      <button className="heart-btn" onClick={() => set({ menuOpen: !menuOpen })} aria-label="couple menu">♥</button>
      {menuOpen && (
        <div className="menu fade-in">
          <div className="eyebrow">Together</div>
          {ACTIONS.map((x, i) => (
            <button key={x.a} className={`menu-item ${action === x.a ? 'active' : ''}`} onClick={() => startAction(x.a)}>
              <span>{x.icon}</span>{x.label}<kbd>{i + 1}</kbd>
            </button>
          ))}
          {action !== 'none' && <button className="menu-item" onClick={() => startAction('none')}>Let go</button>}
        </div>
      )}
    </>
  );
}

function MemoryViewer() {
  const id = useStore((s) => s.viewing);
  const [show, setShow] = useState<string | null>(null);
  useEffect(() => { if (id) { const t = setTimeout(() => setShow(id), 650); return () => clearTimeout(t); } setShow(null); }, [id]);
  const m = cfg.memories.find((x) => x.id === show);
  if (!m) return null;
  return (
    <div className="viewer fade-in" onClick={closeMemory}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="media">
          {m.video ? <video src={m.video} controls autoPlay playsInline /> : m.photo ? <img src={m.photo} alt={m.title} /> : <div className="ph">♥<span>Photo coming soon</span></div>}
        </div>
        <div className="text">
          <div className="eyebrow">{cfg.rooms[m.room].title}</div>
          <h2>{m.title}</h2>
          <div className="date">{m.date}</div>
          <p>{m.message}</p>
          <button className="btn" onClick={closeMemory}>Return to the museum</button>
        </div>
      </div>
    </div>
  );
}

function Proposal() {
  const { phase, action, answer, letter, set } = useStore();
  if (phase === 'proposal' && action === 'kneel' && answer === 'none')
    return (
      <div className="question fade-in-slow">
        <h2>{cfg.finale.question}</h2>
        <div className="row">
          <button className="btn gold" onClick={() => answerQuestion(true)}>{cfg.finale.yes}</button>
          <button className="btn" onClick={() => answerQuestion(false)}>{cfg.finale.notYet}</button>
        </div>
      </div>
    );
  if (letter)
    return (
      <div className="letter-wrap fade-in-slow">
        <div className="letter">
          <div className="monogram small-mono">{cfg.monogram}</div>
          <pre>{cfg.finale.loveLetter}</pre>
          <button className="btn" onClick={() => { set({ letter: false, phase: 'explore', action: 'hug' }); live.cam.focus = null; }}>Keep exploring together</button>
        </div>
      </div>
    );
  return null;
}

function Pause() {
  const s = useStore();
  if (!s.paused) return null;
  return (
    <div className="pause fade-in">
      <div className="panel">
        <h2>Paused</h2>
        <label>Graphics
          <div className="seg">{(['low', 'medium', 'high'] as const).map((q) => <button key={q} className={s.quality === q ? 'on' : ''} onClick={() => s.set({ quality: q })}>{q}</button>)}</div>
        </label>
        <label>Avatars
          <div className="seg">{(['model', 'procedural'] as const).map((q) => <button key={q} className={s.avatar === q ? 'on' : ''} onClick={() => s.set({ avatar: q })}>{q === 'model' ? 'Our 3D models' : 'Animated rig'}</button>)}</div>
        </label>
        <label>Volume <input type="range" min={0} max={1} step={0.01} value={s.volume} onChange={(e) => s.set({ volume: +e.target.value, muted: false })} /></label>
        <div className="small keys">WASD / arrows move · Shift run · drag look · wheel zoom · E interact · Q / 1–5 couple actions · Esc pause</div>
        <div className="row">
          <button className="btn gold" onClick={() => s.set({ paused: false })}>Resume</button>
          <button className="btn" onClick={() => { if (confirm('Reset discovered memories?')) { localStorage.removeItem('our-museum'); location.reload(); } }}>Reset progress</button>
        </div>
      </div>
    </div>
  );
}

/** Mobile virtual joystick (left) + interact button. Camera rotation = drag anywhere on the canvas. */
function Joystick() {
  const { isMobile, phase } = useStore();
  const knob = useRef<HTMLDivElement>(null);
  const st = useRef<{ id: number; x: number; y: number } | null>(null);
  if (!isMobile || phase !== 'explore') return null;
  const R = 50;
  const move = (e: React.PointerEvent) => {
    if (!st.current || st.current.id !== e.pointerId) return;
    let dx = e.clientX - st.current.x, dy = e.clientY - st.current.y;
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.current!.style.transform = `translate(${dx}px,${dy}px)`;
    live.input.x = dx / R; live.input.y = -dy / R; live.input.run = d > R * 0.95;
    (live.input as { touch?: boolean }).touch = true;
  };
  const end = () => { st.current = null; live.input.x = 0; live.input.y = 0; live.input.run = false; knob.current!.style.transform = ''; };
  return (
    <>
      <div className="joy" onPointerDown={(e) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); st.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }; move(e); }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div ref={knob} className="knob" />
      </div>
      <button className="interact-btn" onClick={interact}>E</button>
    </>
  );
}

export function UI() {
  useEffect(() => {
    const unlockAudio = () => audio.ctx?.resume();
    addEventListener('pointerdown', unlockAudio);
    return () => removeEventListener('pointerdown', unlockAudio);
  }, []);
  return (
    <>
      <Loader />
      <Invitation />
      <HUD />
      <CoupleMenu />
      <MemoryViewer />
      <Proposal />
      <Pause />
      <Joystick />
    </>
  );
}
