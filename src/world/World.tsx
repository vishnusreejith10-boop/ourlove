import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer, Sparkles, useGLTF } from '@react-three/drei';
import { museumConfig, type Memory } from '../museum.config';
import { live, useStore } from '../store';
import { benches, displayCases, rooms, sculptures, slots, walls, WALL_H, HIDDEN_DOOR, type Box } from './layout';
import { placeholderTexture, textTexture } from '../util';

const C = { ivory: '#efe9df', gold: '#c9a96e', charcoal: '#1d1c1b', rose: '#d9a6a6', marble: '#f4f1ec' };

/* ───────────────────────── Materials (shared) ───────────────────────── */
const mats = {
  wall: new THREE.MeshStandardMaterial({ color: C.ivory, roughness: 0.92 }),
  marble: new THREE.MeshStandardMaterial({ color: C.marble, roughness: 0.35 }),
  gold: new THREE.MeshStandardMaterial({ color: C.gold, metalness: 1, roughness: 0.28 }),
  wood: new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.55 }),
  darkWood: new THREE.MeshStandardMaterial({ color: '#3a2416', roughness: 0.5 }),
  black: new THREE.MeshStandardMaterial({ color: C.charcoal, roughness: 0.4 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.18, metalness: 0, clearcoat: 1 }),
  ceiling: new THREE.MeshStandardMaterial({ color: '#f6f1e8', roughness: 1 }),
  skylight: new THREE.MeshBasicMaterial({ color: '#fff4e0' }),
  mat: new THREE.MeshStandardMaterial({ color: '#fbf8f2', roughness: 0.9 }),
};

/** Unit-box instanced mesh driven by AABB list. */
function BoxInstances({ boxes, material, height = WALL_H, cast = true }: { boxes: Box[]; material: THREE.Material; height?: number; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    boxes.forEach((b, i) => {
      const sy = b.sy ?? height;
      ref.current.setMatrixAt(i, m.compose(new THREE.Vector3(b.cx, b.cy ?? sy / 2, b.cz), q, new THREE.Vector3(b.sx, sy, b.sz)));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [boxes, height]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, boxes.length]} material={material} castShadow={cast} receiveShadow>
      <boxGeometry />
    </instancedMesh>
  );
}

/* ───────────────────────── Sky & Exterior ───────────────────────── */
function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#0b1024') }, mid: { value: new THREE.Color('#3b2a4a') }, bottom: { value: new THREE.Color('#e7a77a') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top,mid,bottom; varying vec3 vP; void main(){ float h=vP.y; vec3 c = h>0.08 ? mix(mid,top,smoothstep(0.08,0.6,h)) : mix(bottom,mid,smoothstep(-0.05,0.08,h)); gl_FragColor=vec4(c,1.); }',
  }), []);
  return <mesh material={mat} scale={300}><sphereGeometry args={[1, 32, 16]} /></mesh>;
}

function Exterior() {
  const sign = useMemo(() => textTexture({ w: 2048, h: 256, color: '#e8cf98', lines: [{ text: museumConfig.museumName.toUpperCase(), size: 150, font: 'Cormorant Garamond' }] }), []);
  const sub = useMemo(() => textTexture({ w: 2048, h: 160, color: '#e8d9b8', lines: [{ text: museumConfig.tagline, size: 90 }] }), []);
  const doorL = useRef<THREE.Group>(null!), doorR = useRef<THREE.Group>(null!);
  useFrame(() => {
    const a = live.doorOpen * 1.6;
    doorL.current.rotation.y = -a; doorR.current.rotation.y = a;
  });
  const columns = useMemo<Box[]>(() => [-7, -5, -3, 3, 5, 7].map((x) => ({ cx: x, cz: 2.4, sx: 0.8, sz: 0.8 })), []);
  const pediment = useMemo(() => {
    const s = new THREE.Shape(); s.moveTo(-9, 0); s.lineTo(9, 0); s.lineTo(0, 2.6); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: false });
  }, []);
  return (
    <group>
      {/* plaza */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.72, 30]} receiveShadow><planeGeometry args={[140, 60]} /><meshStandardMaterial color="#5d5a55" roughness={0.9} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.71, 14]} receiveShadow><planeGeometry args={[6, 22]} /><meshStandardMaterial color="#c8bfb0" roughness={0.6} /></mesh>
      {/* steps */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} material={mats.marble} position={[0, -0.6 + i * 0.24, 0.2 + (4.6 - i * 0.8) / 2]} receiveShadow castShadow>
          <boxGeometry args={[20 - i, 0.24, 4.6 - i * 0.8]} />
        </mesh>
      ))}
      {/* portico */}
      <BoxInstances boxes={columns} material={mats.marble} height={WALL_H - 0.3} />
      {[-7, -5, -3, 3, 5, 7].map((x) => (
        <group key={x}>
          <mesh material={mats.marble} position={[x, 0.15, 2.4]}><boxGeometry args={[1.1, 0.3, 1.1]} /></mesh>
          <mesh material={mats.marble} position={[x, WALL_H - 0.15, 2.4]}><boxGeometry args={[1.1, 0.3, 1.1]} /></mesh>
        </group>
      ))}
      <mesh material={mats.marble} position={[0, WALL_H + 0.3, 2]} castShadow><boxGeometry args={[18.4, 0.6, 3.4]} /></mesh>
      <mesh geometry={pediment} material={mats.marble} position={[0, WALL_H + 0.6, 0.3]} castShadow />
      <mesh material={mats.gold} position={[0, WALL_H + 0.75, 3.75]}><boxGeometry args={[17.5, 0.05, 0.04]} /></mesh>
      {/* sign */}
      <mesh material={mats.black} position={[0, WALL_H + 0.3, 3.705]}><planeGeometry args={[11.4, 0.56]} /></mesh>
      <mesh position={[0, WALL_H + 0.3, 3.71]}><planeGeometry args={[11, 1.4]} /><meshBasicMaterial map={sign} transparent toneMapped={false} /></mesh>
      <mesh position={[0, 4.6, 0.52]}><planeGeometry args={[7, 0.55]} /><meshBasicMaterial map={sub} transparent toneMapped={false} /></mesh>
      {/* door frame + doors */}
      <mesh material={mats.gold} position={[0, 3.7, 0.5]}><boxGeometry args={[4.4, 0.18, 0.12]} /></mesh>
      {[-2.15, 2.15].map((x) => <mesh key={x} material={mats.gold} position={[x, 1.85, 0.5]}><boxGeometry args={[0.12, 3.7, 0.12]} /></mesh>)}
      <group ref={doorL} position={[-2, 0, 0.45]}>
        <mesh material={mats.wood} position={[1, 1.8, 0]} castShadow><boxGeometry args={[2, 3.6, 0.14]} /></mesh>
        {[0.9, 2.6].map((y) => <mesh key={y} material={mats.darkWood} position={[1, y, 0.08]}><boxGeometry args={[1.5, 1.3, 0.04]} /></mesh>)}
        <mesh material={mats.gold} position={[1.8, 1.7, 0.12]}><cylinderGeometry args={[0.03, 0.03, 0.6]} /></mesh>
      </group>
      <group ref={doorR} position={[2, 0, 0.45]}>
        <mesh material={mats.wood} position={[-1, 1.8, 0]} castShadow><boxGeometry args={[2, 3.6, 0.14]} /></mesh>
        {[0.9, 2.6].map((y) => <mesh key={y} material={mats.darkWood} position={[-1, y, 0.08]}><boxGeometry args={[1.5, 1.3, 0.04]} /></mesh>)}
        <mesh material={mats.gold} position={[-1.8, 1.7, 0.12]}><cylinderGeometry args={[0.03, 0.03, 0.6]} /></mesh>
      </group>
      {/* lamp posts */}
      {[-4.5, 4.5].flatMap((x) => [10, 18].map((z) => (
        <group key={`${x}${z}`} position={[x, -0.72, z]}>
          <mesh material={mats.black} position={[0, 1.6, 0]}><cylinderGeometry args={[0.06, 0.09, 3.2]} /></mesh>
          <mesh position={[0, 3.3, 0]}><sphereGeometry args={[0.22, 16, 12]} /><meshBasicMaterial color="#ffd9a0" toneMapped={false} /></mesh>
        </group>
      )))}
      <pointLight position={[0, 3.2, 8]} color="#ffcf94" intensity={60} distance={22} decay={2} />
      <spotLight position={[0, 14, 14]} target-position={[0, 3, 0]} angle={0.6} penumbra={0.8} color="#ffe0b0" intensity={400} distance={40} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <Sparkles count={60} scale={[30, 8, 20]} position={[0, 4, 12]} size={2} speed={0.2} color="#ffe3b0" opacity={0.5} />
    </group>
  );
}

/* ───────────────────────── Memory frames ───────────────────────── */
function usePhoto(m: Memory, idx: number) {
  const [state, setState] = useState<{ tex: THREE.Texture; aspect: number }>(() => ({ tex: placeholderTexture(m.title, m.date, idx * 12), aspect: 0.8 }));
  useEffect(() => {
    if (!m.photo) return;
    new THREE.TextureLoader().load(m.photo, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const img = t.image as HTMLImageElement;
      setState({ tex: t, aspect: img.width / img.height });
    });
  }, [m.photo]);
  return state;
}

function Frame({ m, idx }: { m: Memory; idx: number }) {
  const s = slots.find((x) => x.id === m.id);
  const { tex, aspect } = usePhoto(m, idx);
  const glow = useRef<THREE.MeshBasicMaterial>(null!);
  const plaque = useMemo(() => textTexture({ w: 512, h: 256, bg: "#f7f2ea", color: "#3a2e26", lines: [{ text: m.title, size: 52 }, { text: m.date, size: 34, color: "#8a6d4f" }] }), [m.title, m.date]);
  const discovered = useStore((st) => st.discovered.includes(m.id));
  useFrame((_, dt) => {
    const near = useStore.getState().nearMemory === m.id;
    glow.current.opacity += ((near ? 0.55 : 0) - glow.current.opacity) * Math.min(1, dt * 6);
  });
  if (!s) return null;
  const h = aspect > 1 ? 1.5 : 1.9, w = h * aspect;
  const black = m.room === 'adventures' || m.room === 'story';
  return (
    <group position={[s.x, s.y, s.z]} rotation-y={s.rot}>
      <mesh material={black ? mats.black : mats.gold} position-z={0.03} castShadow><boxGeometry args={[w + 0.36, h + 0.36, 0.08]} /></mesh>
      <mesh material={mats.mat} position-z={0.075}><planeGeometry args={[w + 0.22, h + 0.22]} /></mesh>
      <mesh position-z={0.08}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.08} roughness={0.6} />
      </mesh>
      {/* picture-light glow cone on the wall */}
      <mesh position={[0, 0.2, 0.01]}><planeGeometry args={[w + 2.2, h + 2.6]} /><meshBasicMaterial map={coneTex} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
      <mesh material={mats.gold} position={[0, h / 2 + 0.45, 0.12]}><boxGeometry args={[0.7, 0.06, 0.1]} /></mesh>
      {/* proximity highlight */}
      <mesh position-z={0.02}><planeGeometry args={[w + 0.6, h + 0.6]} /><meshBasicMaterial ref={glow} color="#ffd79a" transparent opacity={0} depthWrite={false} toneMapped={false} /></mesh>
      {/* label plaque */}
      <mesh position={[w / 2 + 0.55, -h / 2 + 0.15, 0.02]}>
        <planeGeometry args={[0.6, 0.3]} />
        <meshBasicMaterial map={plaque} />
      </mesh>
      {discovered && <mesh position={[w / 2 + 0.55, -h / 2 + 0.38, 0.025]}><circleGeometry args={[0.04, 16]} /><meshBasicMaterial color="#c9a96e" toneMapped={false} /></mesh>}
    </group>
  );
}

const coneTex = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 40, 4, 64, 120, 140);
  grd.addColorStop(0, 'rgba(255,214,160,0.55)'); grd.addColorStop(0.5, 'rgba(255,200,140,0.18)'); grd.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

/* ───────────────────────── Furniture & decor ───────────────────────── */
function Benches() {
  return (
    <>
      {benches.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation-y={b.rot}>
          <mesh material={mats.wood} position-y={0.45} castShadow receiveShadow><boxGeometry args={[2, 0.1, 0.5]} /></mesh>
          {[-0.85, 0.85].map((x) => <mesh key={x} material={mats.black} position={[x, 0.2, 0]} castShadow><boxGeometry args={[0.08, 0.4, 0.44]} /></mesh>)}
        </group>
      ))}
    </>
  );
}

function Sculpture({ x, z, kind }: { x: number; z: number; kind: string }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => { ref.current.rotation.y += dt * 0.25; });
  const heart = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.35); s.bezierCurveTo(-0.6, 0.05, -0.35, 0.55, 0, 0.25); s.bezierCurveTo(0.35, 0.55, 0.6, 0.05, 0, -0.35);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 24 });
    g.center(); return g;
  }, []);
  return (
    <group position={[x, 0, z]}>
      <mesh material={mats.marble} position-y={0.55} castShadow receiveShadow><boxGeometry args={[0.8, 1.1, 0.8]} /></mesh>
      <mesh material={mats.gold} position-y={1.11}><boxGeometry args={[0.84, 0.03, 0.84]} /></mesh>
      <mesh ref={ref} position-y={1.65} castShadow geometry={kind === 'heart' ? heart : undefined} material={kind === 'globe' ? mats.gold : kind === 'heart' ? new THREE.MeshStandardMaterial({ color: C.rose, roughness: 0.25, metalness: 0.2 }) : mats.marble}>
        {kind === 'knot' && <torusKnotGeometry args={[0.28, 0.08, 128, 16]} />}
        {kind === 'globe' && <icosahedronGeometry args={[0.38, 1]} />}
      </mesh>
    </group>
  );
}

function DisplayCase({ x, z, i }: { x: number; z: number; i: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh material={mats.black} position-y={0.5} castShadow receiveShadow><boxGeometry args={[1.1, 1, 1.1]} /></mesh>
      <mesh material={mats.glass} position-y={1.45}><boxGeometry args={[1, 0.9, 1]} /></mesh>
      <mesh material={mats.gold} position-y={1.91}><boxGeometry args={[1.04, 0.03, 1.04]} /></mesh>
      {i === 0
        ? <mesh material={mats.gold} position-y={1.2} rotation-x={Math.PI / 2.4}><torusGeometry args={[0.12, 0.025, 16, 48]} /></mesh>
        : <mesh position-y={1.15}><boxGeometry args={[0.3, 0.22, 0.04]} /><meshStandardMaterial color="#f4e9e1" /></mesh>}
    </group>
  );
}

function Bust({ model, title, x, z, rotationY }: (typeof museumConfig.busts)[number]) {
  const { scene } = useGLTF(model);
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
    const s = 0.8 / size.y;
    return { s, x: -((box.min.x + box.max.x) / 2) * s, y: -box.min.y * s, z: -((box.min.z + box.max.z) / 2) * s };
  }, [scene]);
  useLayoutEffect(() => scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; }), [scene]);
  const label = useMemo(() => textTexture({ w: 512, h: 128, color: "#3a2e26", lines: [{ text: title, size: 70 }] }), [title]);
  return (
    <group position={[x, 0, z]}>
      <mesh material={mats.marble} position-y={0.6} castShadow receiveShadow><cylinderGeometry args={[0.36, 0.42, 1.2, 32]} /></mesh>
      <mesh material={mats.gold} position-y={1.21}><cylinderGeometry args={[0.38, 0.38, 0.03, 32]} /></mesh>
      <group position-y={1.22} rotation-y={rotationY}><primitive object={scene} scale={fit.s} position={[fit.x, fit.y, fit.z]} /></group>
      <mesh position={[0, 0.85, 0.43]}><planeGeometry args={[0.5, 0.125]} /><meshBasicMaterial map={label} transparent /></mesh>
      <pointLight position={[0, 2.8, 1.2]} intensity={6} distance={4} color="#ffe2b8" />
    </group>
  );
}

/* ───────────────────────── Interior rooms ───────────────────────── */
function Rooms() {
  const titles = useMemo(() => rooms.map((r) => textTexture({ w: 1024, h: 320, color: r.id === 'forever' || r.wall === '#2a2220' ? '#e8cf98' : '#3a2e26', lines: [{ text: museumConfig.rooms[r.id].title, size: 96 }, { text: museumConfig.rooms[r.id].subtitle, size: 44, color: '#a07f55' }] })), []);
  return (
    <>
      {rooms.map((r, i) => {
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0;
        return (
          <group key={r.id}>
            <mesh rotation-x={-Math.PI / 2} position={[cx, 0.001, cz]} receiveShadow>
              <planeGeometry args={[w, d]} />
              <meshStandardMaterial color={r.floor} roughness={0.16} metalness={0.05} envMapIntensity={1.2} />
            </mesh>
            {/* inlaid floor border */}
            <mesh rotation-x={-Math.PI / 2} position={[cx, 0.004, cz]}><ringGeometry args={[2.2, 2.28, 64]} /><meshStandardMaterial color={C.gold} metalness={1} roughness={0.3} /></mesh>
            {/* accent wall: back (-z) inner face */}
            <mesh position={[cx, WALL_H / 2, r.z0 + 0.21]}><planeGeometry args={[w - 0.4, WALL_H]} /><meshStandardMaterial color={r.accent} roughness={0.85} /></mesh>
            {r.id === 'forever' && (
              <>
                <mesh position={[r.x0 + 0.21, WALL_H / 2, cz]} rotation-y={Math.PI / 2}><planeGeometry args={[d, WALL_H]} /><meshStandardMaterial color={r.wall} roughness={0.9} /></mesh>
                <mesh position={[r.x1 - 0.21, WALL_H / 2, cz]} rotation-y={-Math.PI / 2}><planeGeometry args={[d, WALL_H]} /><meshStandardMaterial color={r.wall} roughness={0.9} /></mesh>
              </>
            )}
            {/* skylight */}
            <mesh material={mats.skylight} rotation-x={Math.PI / 2} position={[cx, WALL_H - 0.02, cz]}><planeGeometry args={[w * 0.45, d * 0.45]} /></mesh>
            {/* title plaque near entrance of room (on the +z wall, inside) */}
            {r.id !== 'forever' && (
              <mesh position={[r.id === 'little' ? r.x0 + 0.22 : cx + (r.id === 'story' ? 4.5 : 4.5), 4.6, r.id === 'little' ? cz + 4 : r.z1 - 0.22]} rotation-y={r.id === 'little' ? Math.PI / 2 : Math.PI}>
                <planeGeometry args={[3.6, 1.12]} /><meshBasicMaterial map={titles[i]} transparent />
              </mesh>
            )}
            <pointLight position={[cx, 5.2, cz]} color={r.light} intensity={r.id === "forever" ? 30 : 38} distance={20} decay={1.6} />
          </group>
        );
      })}
      {/* ceiling */}
      <mesh material={mats.ceiling} rotation-x={Math.PI / 2} position={[8, WALL_H, -24]}><planeGeometry args={[32.4, 48.4]} /></mesh>
      {/* baseboards via thin gold line on walls is implied by the dark skirting */}
      <BoxInstances boxes={walls} material={mats.wall} />
      <BoxInstances boxes={walls.filter((w) => !w.id).map((w) => ({ ...w, sx: w.sx + 0.04, sz: w.sz + 0.04 }))} material={mats.black} height={0.18} cast={false} />
      {/* Story room timeline strip */}
      {[8.22, 23.78].map((x) => <mesh key={x} material={mats.gold} position={[x, 1.05, -24]}><boxGeometry args={[0.03, 0.04, 14]} /></mesh>)}
    </>
  );
}

/* ───────────────────────── Hidden door & Forever Room ───────────────────────── */
function HiddenDoor() {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => {
    const open = useStore.getState().unlocked;
    const target = open ? -3.7 : 1.8;
    ref.current.position.y += (target - ref.current.position.y) * Math.min(1, dt * 0.8);
  });
  return (
    <mesh ref={ref} material={mats.wall} position={[HIDDEN_DOOR.cx, 1.8, HIDDEN_DOOR.cz]} castShadow>
      <boxGeometry args={[HIDDEN_DOOR.sx, 3.6, HIDDEN_DOOR.sz]} />
    </mesh>
  );
}

export const SCREEN = { x: 16, y: 3.6, z: -0.3 };

function ForeverRoom() {
  const phase = useStore((s) => s.phase);
  const answer = useStore((s) => s.answer);
  const tex = useMemo(() => {
    if (phase === 'proposal' || answer !== 'none')
      return textTexture({ w: 2048, h: 1024, bg: '#120d0c', color: '#f1d9a8', lines: [
        { text: answer === 'yes' ? 'Forever starts now.' : museumConfig.finale.question, size: 112 },
        { text: answer === 'yes' ? `${museumConfig.partners.player} ♥ ${museumConfig.partners.companion}` : museumConfig.finale.message, size: 62, color: '#d9a6a6', gap: 2.2 },
      ] });
    return textTexture({ w: 2048, h: 1024, bg: '#120d0c', color: '#e8cf98', lines: [{ text: museumConfig.rooms.forever.title, size: 140 }, { text: museumConfig.finale.message, size: 60, color: '#bfa58a', gap: 2 }] });
  }, [phase, answer]);
  const bulbs = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    let i = 0;
    for (let k = 0; k < 40; k++) {
      const t = k / 39, x = 8.6 + t * 14.8;
      m.makeTranslation(x, 6.2 - Math.sin(t * Math.PI * 3) ** 2 * 0.6, -15.4 + (k % 2) * 0.2);
      bulbs.current.setMatrixAt(i++, m);
      m.makeTranslation(x, 6.2 - Math.sin(t * Math.PI * 3) ** 2 * 0.6, -0.8);
      bulbs.current.setMatrixAt(i++, m);
    }
    bulbs.current.instanceMatrix.needsUpdate = true;
  }, []);
  const light = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const yes = useStore.getState().answer === 'yes';
    light.current.color.lerp(new THREE.Color(yes ? '#ff9db0' : '#ffc98a'), 0.02);
    light.current.intensity = (yes ? 80 : 45) + Math.sin(clock.elapsedTime * 2) * 4;
  });
  return (
    <group>
      <mesh position={[SCREEN.x, SCREEN.y, SCREEN.z - 0.05]}><boxGeometry args={[10.4, 5.4, 0.1]} /><meshStandardMaterial color="#0c0908" /></mesh>
      <mesh position={[SCREEN.x, SCREEN.y, SCREEN.z - 0.24]} rotation-y={Math.PI}><planeGeometry args={[10, 5]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
      <mesh material={mats.gold} position={[SCREEN.x, SCREEN.y - 2.75, SCREEN.z - 0.2]}><boxGeometry args={[10.6, 0.08, 0.08]} /></mesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, 80]}><sphereGeometry args={[0.05, 8, 6]} /><meshBasicMaterial color="#ffd48a" toneMapped={false} /></instancedMesh>
      <pointLight ref={light} position={[16, 4.5, -7]} intensity={45} distance={18} decay={1.5} color="#ffc98a" />
      {/* rose carpet */}
      <mesh rotation-x={-Math.PI / 2} position={[16, 0.006, -8]} receiveShadow><planeGeometry args={[3, 14]} /><meshStandardMaterial color="#7a2e3a" roughness={0.95} /></mesh>
      <Petals />
    </group>
  );
}

/** Instanced rose petals drifting down (Forever Room, + celebration burst). */
export function Petals({ count = 220, area = [15, 15], center = [16, -8] as [number, number] }: { count?: number; area?: number[]; center?: [number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const data = useMemo(() => Array.from({ length: count }, () => ({
    x: center[0] + (Math.random() - 0.5) * area[0], y: Math.random() * 7, z: center[1] + (Math.random() - 0.5) * area[1],
    s: 0.3 + Math.random() * 0.6, r: Math.random() * 6, v: 0.25 + Math.random() * 0.35,
  })), [count]);
  const geo = useMemo(() => { const g = new THREE.CircleGeometry(0.06, 6); g.scale(1, 0.7, 1); return g; }, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }, dt) => {
    // only animate when someone can see them (player near the Forever Room)
    if (ref.current.userData.primed && (Math.abs(live.player.x - center[0]) > 14 || Math.abs(live.player.z - center[1]) > 14)) return;
    ref.current.userData.primed = true;
    const t = clock.elapsedTime;
    data.forEach((p, i) => {
      p.y -= p.v * dt; if (p.y < 0.02) p.y = 7;
      o.position.set(p.x + Math.sin(t * 0.7 + p.r) * 0.4, p.y, p.z + Math.cos(t * 0.5 + p.r) * 0.4);
      o.rotation.set(t * p.v * 2 + p.r, t * 0.8 + p.r, p.r);
      o.scale.setScalar(p.s);
      o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, undefined, count]} frustumCulled={false}><meshStandardMaterial color="#c9475f" side={THREE.DoubleSide} roughness={0.6} emissive="#5a1020" /></instancedMesh>;
}

/* ───────────────────────── Scene root ───────────────────────── */
export function World() {
  const q = useStore((s) => s.quality);
  return (
    <>
      <Sky />
      <hemisphereLight args={['#fff3e0', '#5a4a3a', 0.55]} />
      <Environment resolution={q === 'low' ? 64 : 256} frames={1}>
        <Lightformer intensity={2} color="#fff2dc" position={[0, 5, -5]} scale={[10, 2, 1]} />
        <Lightformer intensity={1.2} color="#ffd9b0" position={[-5, 2, 0]} rotation-y={Math.PI / 2} scale={[10, 3, 1]} />
        <Lightformer intensity={0.8} color="#ffffff" position={[5, 2, 0]} rotation-y={-Math.PI / 2} scale={[10, 3, 1]} />
      </Environment>
      <Exterior />
      <Rooms />
      <Benches />
      {sculptures.map((s, i) => <Sculpture key={i} {...s} />)}
      {displayCases.map((d, i) => <DisplayCase key={i} {...d} i={i} />)}
      {museumConfig.memories.map((m, i) => <Frame key={m.id} m={m} idx={i} />)}
      {museumConfig.busts.map((b) => <Bust key={b.model} {...b} />)}
      <HiddenDoor />
      <ForeverRoom />
    </>
  );
}
