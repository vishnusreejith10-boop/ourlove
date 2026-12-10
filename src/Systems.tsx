import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { museumConfig } from './museum.config';
import { live, useStore, type Action } from './store';
import { benches, FRONT_DOOR, HIDDEN_DOOR, roomAt, slots, solids, walls, type Box } from './world/layout';
import { audio } from './audio';
import { angleDamp, damp } from './util';

const R = 0.32; // body radius
const WALK = 2.1, RUN = 4.6, CARRY = 1.5;
const SOLIDS = solids();

function collide(p: { x: number; z: number }) {
  const s = useStore.getState();
  const list: Box[] = s.unlocked ? SOLIDS : [...SOLIDS, HIDDEN_DOOR];
  for (const b of [...list, FRONT_DOOR]) {
    const hx = b.sx / 2, hz = b.sz / 2;
    const cx = Math.max(b.cx - hx, Math.min(p.x, b.cx + hx)), cz = Math.max(b.cz - hz, Math.min(p.z, b.cz + hz));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < R * R) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = R - d; p.x += (dx / d) * push; p.z += (dz / d) * push; }
      else { // centre inside box: push along smallest axis
        const ox = hx - Math.abs(p.x - b.cx), oz = hz - Math.abs(p.z - b.cz);
        if (ox < oz) p.x += Math.sign(p.x - b.cx) * (ox + R); else p.z += Math.sign(p.z - b.cz) * (oz + R);
      }
    }
  }
}

/** Ray (xz) vs wall AABBs → nearest hit fraction, for camera clipping avoidance. */
const CAM_BLOCKERS = walls.filter((w) => w.id !== 'lintel');
function rayHit(ox: number, oz: number, dx: number, dz: number) {
  let best = 1;
  const pad = 0.25;
  const list = useStore.getState().unlocked ? CAM_BLOCKERS : [...CAM_BLOCKERS, HIDDEN_DOOR];
  for (const b of list) {
    const minx = b.cx - b.sx / 2 - pad, maxx = b.cx + b.sx / 2 + pad, minz = b.cz - b.sz / 2 - pad, maxz = b.cz + b.sz / 2 + pad;
    let t0 = 0, t1 = 1;
    for (const [o, d, mn, mx] of [[ox, dx, minx, maxx], [oz, dz, minz, maxz]] as const) {
      if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) { t0 = 2; break; } continue; }
      let a = (mn - o) / d, c = (mx - o) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 < best && t0 > 0) best = t0;
  }
  return best;
}

/* ───────────── Public actions (used by UI) ───────────── */
let pairCentre = { x: 0, z: 0, a: 0 };
let seat: { p: [number, number]; c: [number, number]; rot: number } | null = null;

export function startAction(a: Action) {
  const s = useStore.getState();
  if (s.phase !== 'explore') return;
  s.set({ menuOpen: false });
  if (a === s.action) a = 'none';
  if (a === 'sit') {
    const b = benches.map((b) => ({ b, d: Math.hypot(b.x - live.player.x, b.z - live.player.z) })).sort((x, y) => x.d - y.d)[0];
    if (!b || b.d > 5) { s.notify('Find a bench to sit together.'); return; }
    const along = b.b.rot ? [0, 1] : [1, 0];
    seat = { p: [b.b.x - along[0] * 0.42, b.b.z - along[1] * 0.42], c: [b.b.x + along[0] * 0.42, b.b.z + along[1] * 0.42], rot: b.b.rot ? Math.PI / 2 : 0 };
    // sit facing away from the bench's back → choose side toward player
    if (b.b.rot ? live.player.x < b.b.x : live.player.z < b.b.z) seat.rot += Math.PI;
    const off = 0.08 * (seat.rot % (2 * Math.PI) === 0 || b.b.rot ? 1 : -1);
    if (!b.b.rot) { seat.p[1] += Math.cos(seat.rot) * off; seat.c[1] += Math.cos(seat.rot) * off; }
  }
  if (a === 'dance') pairCentre = { x: (live.player.x + live.companion.x) / 2, z: (live.player.z + live.companion.z) / 2, a: Math.atan2(live.player.z - live.companion.z, live.player.x - live.companion.x) };
  s.set({ action: a });
  if (a !== 'none') audio.chime();
  const lines: Partial<Record<Action, [string, 'player' | 'companion']>> = {
    holdHands: ['Never letting go.', 'companion'], hug: ['Stay like this a little longer.', 'companion'],
    carry: ['Put me down! …Actually, don’t.', 'companion'], dance: ['No music needed.', 'player'], sit: ['Let’s just look at us for a while.', 'player'],
  };
  const l = lines[a]; if (l) s.say(l[1], l[0]);
}

export function openMemory(id: string) {
  const sl = slots.find((x) => x.id === id); if (!sl) return;
  const s = useStore.getState();
  const nx = Math.sin(sl.rot), nz = Math.cos(sl.rot);
  live.cam.focus = { pos: [sl.x + nx * 2.6, 2.35, sl.z + nz * 2.6], look: [sl.x, 2.3, sl.z] };
  s.discover(id);
  s.set({ phase: 'viewing', viewing: id });
  audio.open();
}
export function closeMemory() {
  live.cam.focus = null;
  useStore.getState().set({ phase: 'explore', viewing: null });
}

export function enterMuseum() {
  const s = useStore.getState();
  audio.start();
  s.set({ phase: 'entering' });
  audio.door();
  gsap.to(live, { doorOpen: 1, duration: 3, ease: 'power2.inOut', delay: 0.4 });
  gsap.to(live, { intro: 1, duration: 6.5, ease: 'power1.inOut', delay: 0.6, onComplete: () => {
    s.set({ phase: 'explore' });
    setTimeout(() => useStore.getState().say('companion', museumConfig.dialogue[0]), 800);
  } });
}

export function answerQuestion(yes: boolean) {
  const s = useStore.getState();
  if (!yes) {
    s.set({ answer: 'notyet', phase: 'explore', action: 'none' });
    live.cam.focus = null;
    s.say('companion', museumConfig.finale.notYetReply, 6000);
    armed = false;
    return;
  }
  s.set({ answer: 'yes', phase: 'celebrate', action: 'none' });
  audio.romance(); audio.pop();
  // stand up, step together, then hug
  gsap.to(live.player, { x: 16, z: -4.9, duration: 1.6, ease: 'power2.inOut', delay: 0.6 });
  gsap.to(live.companion, { x: 16, z: -4.45, duration: 1.6, ease: 'power2.inOut', delay: 0.6, onComplete: () => useStore.getState().set({ action: 'hug' }) });
  setTimeout(() => useStore.getState().set({ letter: true }), 9000);
}

let armed = true;
function startProposal() {
  const s = useStore.getState();
  s.set({ phase: 'proposal', action: 'none', answer: 'none' });
  audio.romance();
  live.cam.focus = { pos: [20.2, 2.1, -9.2], look: [16, 1.7, -3.6] };
  live.player.speed = 1.2; live.companion.speed = 1.2;
  gsap.to(live.companion, { x: 16, z: -4.2, duration: 2.4, ease: 'power1.inOut' });
  gsap.to(live.player, { x: 16, z: -5.5, duration: 2.4, ease: 'power1.inOut', onComplete: () => {
    live.player.speed = 0; live.companion.speed = 0;
    useStore.getState().set({ action: 'kneel' });
    useStore.getState().say('player', museumConfig.finale.message, 7000);
  } });
}

let lastDrag = -10;
/* ───────────── Input ───────────── */
function useInput() {
  const { gl } = useThree();
  useEffect(() => {
    const keys = new Set<string>();
    const sync = () => {
      const s = useStore.getState();
      if (s.isMobile && (live.input as { touch?: boolean }).touch) return;
      live.input.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      live.input.y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      live.input.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    };
    const down = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.code === 'Escape') {
        if (s.phase === 'viewing') return closeMemory();
        if (s.menuOpen) return s.set({ menuOpen: false });
        if (['explore', 'proposal', 'celebrate'].includes(s.phase)) s.set({ paused: !s.paused });
        return;
      }
      if (s.paused) return;
      keys.add(e.code); sync();
      if (e.code === 'KeyE') interact();
      if (e.code === 'KeyQ' || e.code === 'KeyF') s.phase === 'explore' && s.set({ menuOpen: !s.menuOpen });
      if (e.code.startsWith('Digit')) {
        const map: Action[] = ['holdHands', 'hug', 'carry', 'dance', 'sit'];
        const a = map[+e.code.slice(5) - 1]; if (a) startAction(a);
      }
    };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); sync(); };
    const blur = () => { keys.clear(); sync(); };
    // camera drag (mouse or touch on the canvas)
    let drag: { id: number; x: number; y: number } | null = null;
    lastDrag = -10;
    const pd = (e: PointerEvent) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
    const pm = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const k = e.pointerType === 'touch' ? 0.006 : 0.004;
      live.cam.yaw -= (e.clientX - drag.x) * k;
      live.cam.pitch = THREE.MathUtils.clamp(live.cam.pitch + (e.clientY - drag.y) * k * 0.7, -0.1, 1.1);
      drag.x = e.clientX; drag.y = e.clientY;
      lastDrag = performance.now() / 1000;
    };
    const pu = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null; };
    const wheel = (e: WheelEvent) => { live.cam.dist = THREE.MathUtils.clamp(live.cam.dist + e.deltaY * 0.003, 2.2, 7.5); };
    const el = gl.domElement;
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    el.addEventListener('pointerdown', pd); addEventListener('pointermove', pm); addEventListener('pointerup', pu); addEventListener('pointercancel', pu);
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur);
      el.removeEventListener('pointerdown', pd); removeEventListener('pointermove', pm); removeEventListener('pointerup', pu); removeEventListener('pointercancel', pu);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl]);
}

export function interact() {
  const s = useStore.getState();
  if (s.phase === 'viewing') return closeMemory();
  if (s.phase !== 'explore') return;
  if (s.nearMemory) return openMemory(s.nearMemory);
  if (roomAt(live.player.x, live.player.z)?.id === 'forever' && s.answer !== 'yes') { armed = true; return startProposal(); }
  s.set({ menuOpen: !s.menuOpen });
}

/* ───────────── Main per-frame system ───────────── */
export function Systems() {
  useInput();
  const { camera } = useThree();
  const tmp = useMemo(() => ({ look: new THREE.Vector3(0, 3, 0), v: { px: 0, pz: 0, cx: 0, cz: 0 }, lastRoom: '', chatT: 0 }), []);
  const introCurve = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.6, 15), new THREE.Vector3(0, 2.3, 8), new THREE.Vector3(0, 2.1, 2.4), new THREE.Vector3(0, 2.2, -0.5), new THREE.Vector3(0, 2.86, -0.97),
  ]), []);
  const spot = useRef<THREE.SpotLight>(null!);
  const quality = useStore((s) => s.quality);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const s = useStore.getState();
    const t = clock.elapsedTime;
    const P = live.player, Cm = live.companion;

    /* intro cinematic */
    if (s.phase === 'loading' || s.phase === 'intro') {
      camera.position.set(Math.sin(t * 0.12) * 2.5, 2.4 + Math.sin(t * 0.2) * 0.15, 17);
      tmp.look.set(0, 4.2, 0); camera.lookAt(tmp.look);
      return;
    }
    if (s.phase === 'entering') {
      const k = live.intro;
      const pos = introCurve.getPoint(Math.min(k, 0.999));
      camera.position.copy(pos);
      // end framing: behind the player
      const endLook = new THREE.Vector3(P.x, 1.45, P.z - 2);
      tmp.look.lerpVectors(new THREE.Vector3(0, 3.2, -4), endLook, THREE.MathUtils.smoothstep(k, 0.6, 1));
      camera.lookAt(tmp.look);
      return;
    }
    if (s.paused) return;

    /* player locomotion */
    const free = s.phase === 'explore' && !s.menuOpen;
    const lockAct = s.action === 'hug' || s.action === 'dance' || s.action === 'sit' || s.action === 'kneel';
    let ix = free ? live.input.x : 0, iy = free ? live.input.y : 0;
    const mag = Math.min(1, Math.hypot(ix, iy));
    if (lockAct && mag > 0.2 && s.phase === 'explore') { s.set({ action: 'none' }); seat = null; }
    if (lockAct) { ix = 0; iy = 0; }
    const yaw = live.cam.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let dx = fx * iy + rx * ix, dz = fz * iy + rz * ix;
    const dl = Math.hypot(dx, dz); if (dl > 1) { dx /= dl; dz /= dl; }
    const max = s.action === 'carry' ? CARRY : live.input.run ? RUN : WALK;
    const tvx = dx * max * (dl > 0 ? Math.min(1, mag) : 0), tvz = dz * max * (dl > 0 ? Math.min(1, mag) : 0);
    const accel = dl > 0.01 ? 7 : 9;
    tmp.v.px = damp(tmp.v.px, tvx, accel, dt); tmp.v.pz = damp(tmp.v.pz, tvz, accel, dt);
    if (s.phase === 'explore' && !lockAct) {
      const ox = P.x, oz = P.z;
      P.x += tmp.v.px * dt; P.z += tmp.v.pz * dt;
      collide(P);
      const moved = Math.hypot(P.x - ox, P.z - oz);
      // collision-aware velocity: if a wall blocked us, bleed the velocity so we slide instead of pushing
      const realVx = (P.x - ox) / dt, realVz = (P.z - oz) / dt;
      tmp.v.px = damp(tmp.v.px, realVx, 20, dt); tmp.v.pz = damp(tmp.v.pz, realVz, 20, dt);
      P.speed = damp(P.speed, moved / dt, 14, dt);
      const vmag = Math.hypot(tmp.v.px, tmp.v.pz);
      // turn faster when nearly stopped, smoother at speed
      if (vmag > 0.2 && dl > 0.01) P.rot = angleDamp(P.rot, Math.atan2(dx, dz), vmag > 3 ? 7 : 10, dt);
      // camera gently swings behind the player while walking (unless the user is steering it)
      if (vmag > 0.6 && performance.now() / 1000 - lastDrag > 1.2 && iy > 0.3 && Math.abs(ix) < 0.5)
        live.cam.yaw = angleDamp(live.cam.yaw, P.rot, 1.1 * Math.min(1, vmag / WALK), dt);
      // breadcrumb trail for the companion's pathing
      const last = live.trail[live.trail.length - 1];
      if (!last || Math.hypot(last.x - P.x, last.z - P.z) > 0.25) { live.trail.push({ x: P.x, z: P.z }); if (live.trail.length > 80) live.trail.shift(); }
    } else if (s.phase === 'explore') P.speed = damp(P.speed, 0, 8, dt);

    /* companion */
    const pf = { x: Math.sin(P.rot), z: Math.cos(P.rot) }, pr = { x: -Math.cos(P.rot), z: Math.sin(P.rot) };
    let target: { x: number; z: number; rot?: number } | null = null;
    let pinned = false;
    if (s.phase === 'explore' || s.phase === 'viewing') {
      switch (s.action) {
        case 'holdHands': target = { x: P.x + pr.x * 0.6, z: P.z + pr.z * 0.6, rot: P.rot }; break;
        case 'hug': target = { x: P.x + pf.x * 0.42, z: P.z + pf.z * 0.42, rot: P.rot + Math.PI }; break;
        case 'carry': target = { x: P.x + pf.x * 0.12 - pr.x * 0.1, z: P.z + pf.z * 0.12 - pr.z * 0.1, rot: P.rot - Math.PI / 2 }; pinned = true; break;
        case 'kneel': target = { x: P.x + pf.x * 1.1, z: P.z + pf.z * 1.1, rot: P.rot + Math.PI }; break;
        case 'dance': {
          pairCentre.a += dt * 0.7;
          const ca = Math.cos(pairCentre.a), sa = Math.sin(pairCentre.a);
          const px = pairCentre.x + ca * 0.24, pz = pairCentre.z + sa * 0.24;
          P.x = damp(P.x, px, 5, dt); P.z = damp(P.z, pz, 5, dt);
          P.rot = angleDamp(P.rot, Math.atan2(-ca, -sa), 6, dt);
          target = { x: pairCentre.x - ca * 0.24, z: pairCentre.z - sa * 0.24, rot: Math.atan2(ca, sa) };
          break;
        }
        case 'sit':
          if (seat) {
            P.x = damp(P.x, seat.p[0], 4, dt); P.z = damp(P.z, seat.p[1], 4, dt); P.rot = angleDamp(P.rot, seat.rot, 5, dt);
            target = { x: seat.c[0], z: seat.c[1], rot: seat.rot };
          }
          break;
      }
    }
    const ox = Cm.x, oz = Cm.z;
    if (target) {
      const k = pinned ? 14 : 6;
      Cm.x = damp(Cm.x, target.x, k, dt); Cm.z = damp(Cm.z, target.z, k, dt);
      if (target.rot !== undefined) Cm.rot = angleDamp(Cm.rot, target.rot, pinned ? 12 : 6, dt);
      Cm.speed = pinned ? 0 : damp(Cm.speed, Math.min(Math.hypot(Cm.x - ox, Cm.z - oz) / dt, 2), 10, dt);
      if (s.action === 'sit' || s.action === 'dance') P.speed = 0;
    } else if (s.phase === 'explore' || s.phase === 'viewing') {
      // follow the breadcrumb trail ~1.3m behind the player (natural obstacle avoidance)
      let acc = 0, goal = live.trail[0] ?? { x: P.x, z: P.z };
      for (let i = live.trail.length - 1, prev = { x: P.x, z: P.z }; i >= 0; i--) {
        const p = live.trail[i]; acc += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p;
        if (acc >= 1.3) { goal = p; break; }
      }
      const gx = goal.x - Cm.x, gz = goal.z - Cm.z, gd = Math.hypot(gx, gz);
      const pd = Math.hypot(P.x - Cm.x, P.z - Cm.z);
      // speed eases in/out with distance → no stop-start stutter; catches up if left far behind
      const cap = P.speed > 2.6 ? RUN * 1.1 : WALK * 1.15;
      const want = gd > 0.15 ? THREE.MathUtils.clamp((pd - 1.15) * 2.4, 0, cap) + (pd > 4 ? 1.5 : 0) : 0;
      tmp.v.cx = damp(tmp.v.cx, gd > 0.01 ? (gx / gd) * want : 0, 4.5, dt);
      tmp.v.cz = damp(tmp.v.cz, gd > 0.01 ? (gz / gd) * want : 0, 4.5, dt);
      Cm.x += tmp.v.cx * dt; Cm.z += tmp.v.cz * dt;
      // personal space
      if (pd < 0.7) { const k = (0.7 - pd) / Math.max(pd, 0.01); Cm.x -= (P.x - Cm.x) * k * 0.5; Cm.z -= (P.z - Cm.z) * k * 0.5; }
      collide(Cm);
      Cm.speed = damp(Cm.speed, Math.hypot(Cm.x - ox, Cm.z - oz) / dt, 10, dt);
      if (Cm.speed > 0.3) Cm.rot = angleDamp(Cm.rot, Math.atan2(tmp.v.cx, tmp.v.cz), 7, dt);
      else Cm.rot = angleDamp(Cm.rot, Math.atan2(P.x - Cm.x, P.z - Cm.z), 1.8, dt);
      // teleport catch-up if somehow stuck far away (e.g. behind a closed door)
      if (pd > 9) { const b = live.trail[Math.max(0, live.trail.length - 5)] ?? P; Cm.x = b.x; Cm.z = b.z; }
    } else if (s.phase === 'proposal' || s.phase === 'celebrate') {
      // face each other during the finale
      P.rot = angleDamp(P.rot, Math.atan2(Cm.x - P.x, Cm.z - P.z), 5, dt);
      Cm.rot = angleDamp(Cm.rot, Math.atan2(P.x - Cm.x, P.z - Cm.z), 5, dt);
    }

    /* proximity: memories, rooms, finale trigger */
    if (s.phase === 'explore') {
      let best: string | null = null, bd = 2.8;
      for (const sl of slots) {
        const nx = Math.sin(sl.rot), nz = Math.cos(sl.rot);
        const vx = P.x - sl.x, vz = P.z - sl.z;
        const front = vx * nx + vz * nz, d = Math.hypot(vx, vz);
        if (front > 0.3 && d < bd) { bd = d; best = sl.id; }
      }
      if (best !== s.nearMemory) s.set({ nearMemory: best });
      const room = roomAt(P.x, P.z)?.id ?? '';
      if (room && room !== tmp.lastRoom) {
        tmp.lastRoom = room;
        s.set({ room });
        s.notify(`${museumConfig.rooms[room as keyof typeof museumConfig.rooms].title} — ${museumConfig.rooms[room as keyof typeof museumConfig.rooms].subtitle}`, 3200);
      }
      if (room !== 'forever') armed = true;
      if (room === 'forever' && armed && s.answer !== 'yes' && P.z > -10) { armed = false; startProposal(); }
      tmp.chatT += dt;
      if (tmp.chatT > 28 && s.action === 'none') { tmp.chatT = 0; const d = museumConfig.dialogue; s.say(Math.random() > 0.5 ? 'companion' : 'player', d[Math.floor(Math.random() * d.length)]); }
    }

    /* camera */
    let camX: number, camY: number, camZ: number, lx: number, ly: number, lz: number;
    if (s.phase === 'celebrate') {
      const a = t * 0.18;
      camX = 16 + Math.sin(a) * 5.2; camY = 2.4 + Math.sin(t * 0.3) * 0.4; camZ = -4.7 + Math.cos(a) * 5.2;
      // keep the orbit inside the room
      camZ = Math.min(camZ, -0.9); camX = THREE.MathUtils.clamp(camX, 8.8, 23.2);
      lx = 16; ly = 1.4; lz = -4.7;
    } else if (live.cam.focus) {
      [camX, camY, camZ] = live.cam.focus.pos; [lx, ly, lz] = live.cam.focus.look;
    } else {
      const dist = live.cam.dist, pitch = live.cam.pitch;
      lx = P.x; ly = 1.45; lz = P.z;
      const hx = -Math.sin(yaw) * Math.cos(pitch) * dist, hz = -Math.cos(yaw) * Math.cos(pitch) * dist;
      const hit = rayHit(lx, lz, hx, hz);
      const k = Math.max(0.18, hit - 0.04);
      camX = lx + hx * k; camZ = lz + hz * k; camY = Math.min(ly + Math.sin(pitch) * dist * k + 0.25, 6.5);
    }
    const ck = live.cam.focus || s.phase === 'celebrate' ? 2.6 : 6;
    camera.position.x = damp(camera.position.x, camX, ck, dt);
    camera.position.y = damp(camera.position.y, camY, ck, dt);
    camera.position.z = damp(camera.position.z, camZ, ck, dt);
    tmp.look.x = damp(tmp.look.x, lx, ck * 1.8, dt); tmp.look.y = damp(tmp.look.y, ly, ck * 1.8, dt); tmp.look.z = damp(tmp.look.z, lz, ck * 1.8, dt);
    camera.lookAt(tmp.look);

    // soft shadow spotlight follows the couple
    if (spot.current) {
      spot.current.position.set(P.x + 1.5, 6.6, P.z + 1.5);
      spot.current.target.position.set(P.x, 0, P.z);
      spot.current.target.updateMatrixWorld();
    }
  });

  return quality === 'low' ? null : (
    <spotLight ref={spot} angle={0.7} penumbra={1} intensity={45} distance={14} decay={1.6} color="#ffe6c4" castShadow
      shadow-mapSize={quality === 'high' ? [1024, 1024] : [512, 512]} shadow-bias={-0.0005} shadow-radius={6} />
  );
}

/* ───────────── Celebration FX: hearts + fireworks ───────────── */
export function Celebration() {
  const on = useStore((s) => s.answer === 'yes');
  const hearts = useRef<THREE.InstancedMesh>(null!);
  const fw = useRef<THREE.Points>(null!);
  const N = 70, F = 600;
  const heartGeo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.35); sh.bezierCurveTo(-0.6, 0.05, -0.35, 0.55, 0, 0.25); sh.bezierCurveTo(0.35, 0.55, 0.6, 0.05, 0, -0.35);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    g.center(); g.scale(0.3, 0.3, 0.3); return g;
  }, []);
  const hd = useMemo(() => Array.from({ length: N }, () => ({ x: 16 + (Math.random() - 0.5) * 12, y: -Math.random() * 6, z: -8 + (Math.random() - 0.5) * 12, v: 0.4 + Math.random() * 0.6, r: Math.random() * 6, s: 0.5 + Math.random() })), []);
  const fwData = useMemo(() => {
    const pos = new Float32Array(F * 3), vel = new Float32Array(F * 3), col = new Float32Array(F * 3);
    return { pos, vel, col, life: new Float32Array(F), bursts: 0 };
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const timer = useRef(0);
  useFrame(({ clock }, dt) => {
    if (!on) return;
    const t = clock.elapsedTime;
    hd.forEach((h, i) => {
      h.y += h.v * dt; if (h.y > 7) h.y = -0.5;
      o.position.set(h.x + Math.sin(t + h.r) * 0.3, h.y, h.z);
      o.rotation.set(0, t * h.v + h.r, Math.sin(t + h.r) * 0.2);
      o.scale.setScalar(h.s * Math.min(1, Math.max(0, h.y + 0.5)));
      o.updateMatrix(); hearts.current.setMatrixAt(i, o.matrix);
    });
    hearts.current.instanceMatrix.needsUpdate = true;
    if (!museumConfig.finale.fireworks) return;
    // fireworks under the ceiling
    timer.current -= dt;
    const { pos, vel, col, life } = fwData;
    if (timer.current < 0) {
      timer.current = 0.9 + Math.random() * 0.8;
      const cx = 10 + Math.random() * 12, cy = 4.6 + Math.random() * 1.6, cz = -14 + Math.random() * 10;
      const c = new THREE.Color().setHSL([0.95, 0.1, 0.0, 0.12][Math.floor(Math.random() * 4)], 0.8, 0.65);
      const start = (fwData.bursts++ % 6) * 100;
      for (let i = start; i < start + 100; i++) {
        const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = 1.6 + Math.random() * 0.6;
        pos.set([cx, cy, cz], i * 3);
        vel.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], i * 3);
        col.set([c.r, c.g, c.b], i * 3); life[i] = 1.6;
      }
      audio.pop();
    }
    for (let i = 0; i < F; i++) {
      if (life[i] <= 0) { pos[i * 3 + 1] = -50; continue; }
      life[i] -= dt;
      vel[i * 3 + 1] -= 0.9 * dt;
      for (let k = 0; k < 3; k++) { vel[i * 3 + k] *= 0.985; pos[i * 3 + k] += vel[i * 3 + k] * dt; }
      const f = Math.max(0, life[i] / 1.6);
      col[i * 3] *= 0.995; col[i * 3 + 1] *= 0.995; col[i * 3 + 2] *= 0.995;
      if (f <= 0) pos[i * 3 + 1] = -50;
    }
    fw.current.geometry.attributes.position.needsUpdate = true;
    fw.current.geometry.attributes.color.needsUpdate = true;
  });
  if (!on) return null;
  return (
    <>
      <instancedMesh ref={hearts} args={[heartGeo, undefined, N]} frustumCulled={false}>
        <meshStandardMaterial color="#e0607a" emissive="#ff3060" emissiveIntensity={0.6} roughness={0.3} />
      </instancedMesh>
      <points ref={fw} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[fwData.pos, 3]} />
          <bufferAttribute attach="attributes-color" args={[fwData.col, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.09} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>
    </>
  );
}
