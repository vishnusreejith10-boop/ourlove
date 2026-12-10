import * as THREE from 'three';
import { Component, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useAnimations, useGLTF } from '@react-three/drei';
import { museumConfig } from '../museum.config';
import { live, useStore, type Action } from '../store';
import { damp } from '../util';
import { audio } from '../audio';

type Role = 'player' | 'companion';

/** Joint pose — every value is smoothly damped toward its target each frame, so state changes blend instead of snapping. */
const POSE_KEYS = ['lHip', 'rHip', 'lKnee', 'rKnee', 'lSh', 'rSh', 'lShZ', 'rShZ', 'lElb', 'rElb', 'spine', 'height', 'tiltX', 'tiltZ', 'head', 'sway'] as const;
type Pose = Record<(typeof POSE_KEYS)[number], number>;
const zero = (): Pose => Object.fromEntries(POSE_KEYS.map((k) => [k, 0])) as Pose;

/** Animation state machine: resolves the current state + locomotion into a target pose. */
function targetPose(role: Role, action: Action, speed: number, phase: number, t: number, celebrate: boolean): Pose {
  const p = zero();
  const isP = role === 'player';
  const breathe = Math.sin(t * 1.6) * 0.025;
  p.spine = breathe; p.head = Math.sin(t * 0.4 + (isP ? 0 : 2)) * 0.05;
  p.lShZ = 0.08; p.rShZ = -0.08; p.lElb = -0.15; p.rElb = -0.15;

  // locomotion (stride driven by distance travelled → no foot sliding)
  const k = Math.min(1, speed / 2.1), run = THREE.MathUtils.clamp((speed - 2.4) / 2, 0, 1);
  const s = Math.sin(phase), c = Math.cos(phase), amp = 0.42 * k + 0.22 * run;
  p.lHip = s * amp; p.rHip = -s * amp;
  // knee bends only during the swing (leg moving forward), plus a small contact flex
  p.lKnee = Math.max(0, -c) * (0.75 * k + 0.55 * run) + 0.06 * k;
  p.rKnee = Math.max(0, c) * (0.75 * k + 0.55 * run) + 0.06 * k;
  p.lSh = -s * amp * 0.85; p.rSh = s * amp * 0.85;
  p.lShZ = 0.08 + 0.04 * k; p.rShZ = -0.08 - 0.04 * k;
  p.lElb = -0.18 - 0.25 * k - run * 0.85 + Math.max(0, s) * -0.2 * k; p.rElb = -0.18 - 0.25 * k - run * 0.85 + Math.max(0, -s) * -0.2 * k;
  // body rises at mid-stance (twice per cycle), sways over the planted foot
  p.height = (Math.abs(c) * 0.03 - 0.015) * k + (Math.abs(c) * 0.04) * run;
  p.sway = s * 0.035 * k;
  p.tiltX = 0.04 * k + 0.13 * run;
  p.head -= s * 0.06 * k; // keep gaze steady against the torso twist

  switch (action) {
    case 'holdHands':
      if (isP) { p.rShZ = -0.35; p.rSh = -0.1; p.rElb = -0.1; } else { p.lShZ = 0.35; p.lSh = -0.1; p.lElb = -0.1; }
      p.head += isP ? -0.08 : 0.08;
      break;
    case 'hug':
      Object.assign(p, { lSh: -1.35, rSh: -1.35, lShZ: -0.55, rShZ: 0.55, lElb: -1.2, rElb: -1.2, tiltX: 0.12, head: isP ? 0.35 : -0.35, lHip: 0, rHip: 0, lKnee: 0, rKnee: 0 });
      break;
    case 'carry':
      if (isP) Object.assign(p, { lSh: -1.1, rSh: -1.1, lShZ: -0.2, rShZ: 0.2, lElb: -0.9, rElb: -0.9, tiltX: -0.04 });
      else Object.assign(p, { lHip: -1.5, rHip: -1.45, lKnee: 1.4, rKnee: 1.5, lSh: -2.2, rSh: -0.6, lShZ: -0.4, rShZ: 0.1, lElb: -1.2, rElb: -1.1, head: 0.2 });
      break;
    case 'sit':
      Object.assign(p, { lHip: -1.55, rHip: -1.55, lKnee: 1.55, rKnee: 1.55, height: -0.47, tiltX: -0.05, lSh: -0.3, rSh: -0.3, lElb: -0.8, rElb: -0.8 });
      if (isP) { p.rShZ = -0.5; p.rSh = -0.5; } else { p.head = 0.35; p.tiltZ = 0.08; }
      break;
    case 'dance': {
      const d = Math.sin(t * 2.2);
      Object.assign(p, { lSh: -1.5, rSh: -0.9, lShZ: -0.3, rShZ: 0.3, lElb: -0.9, rElb: -1.3, sway: d * 0.12, lHip: d * 0.15, rHip: -d * 0.15, lKnee: Math.max(0, d) * 0.3, rKnee: Math.max(0, -d) * 0.3, height: Math.abs(d) * 0.02, head: isP ? 0.15 : -0.15 });
      break;
    }
    case 'kneel':
      if (isP) Object.assign(p, { lHip: -1.5, lKnee: 1.55, rHip: 0.15, rKnee: 1.7, height: -0.48, rSh: -1.3, rElb: -0.4, lSh: -0.2, lElb: -0.6, tiltX: 0.05, head: -0.15 });
      else Object.assign(p, { lSh: -0.4, rSh: -0.4, lShZ: -0.4, rShZ: 0.4, lElb: -2.0, rElb: -2.0, head: 0.3, tiltX: -0.08 });
      break;
  }
  if (celebrate && action !== 'hug' && action !== 'kneel') Object.assign(p, { lSh: -2.8, rSh: -2.8, lShZ: 0.3 + Math.sin(t * 6) * 0.15, rShZ: -0.3 - Math.sin(t * 6) * 0.15, lElb: -0.2, rElb: -0.2, height: Math.max(0, Math.sin(t * 5)) * 0.1 });
  return p;
}

/* ─────────────── Procedural fallback avatar (temporary — replace with rigged GLBs) ─────────────── */
function ProceduralBody({ role, pose }: { role: Role; pose: React.MutableRefObject<Pose> }) {
  const cfg = museumConfig.characters[role];
  const H = cfg.height / 1.75;
  const m = useMemo(() => ({
    cloth: new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.7 }),
    skin: new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.55 }),
    hair: new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.8 }),
    pants: new THREE.MeshStandardMaterial({ color: role === 'player' ? '#1a2238' : '#222', roughness: 0.8 }),
    accent: new THREE.MeshStandardMaterial({ color: role === 'player' ? '#a9c4e8' : '#d9a6a6', roughness: 0.6 }),
  }), [role]);
  const j = useRef<Record<string, THREE.Group>>({});
  const reg = (k: string) => (g: THREE.Group | null) => { if (g) j.current[k] = g; };
  useFrame(() => {
    const p = pose.current, J = j.current;
    J.lHip.rotation.x = p.lHip; J.rHip.rotation.x = p.rHip;
    J.lKnee.rotation.x = p.lKnee; J.rKnee.rotation.x = p.rKnee;
    J.lSh.rotation.set(p.lSh, 0, p.lShZ); J.rSh.rotation.set(p.rSh, 0, p.rShZ);
    J.lElb.rotation.x = p.lElb; J.rElb.rotation.x = p.rElb;
    J.spine.rotation.set(p.spine, 0, p.sway); J.spine.scale.set(1 + p.spine * 0.6, 1, 1 + p.spine * 0.8);
    J.head.rotation.set(0, p.head, 0);
  });
  const limb = (r: number, l: number, mat: THREE.Material) => <mesh material={mat} position-y={-l / 2} castShadow><capsuleGeometry args={[r, l - r * 2, 4, 10]} /></mesh>;
  const her = role === 'companion';
  return (
    <group scale={H}>
      {/* legs */}
      {(['l', 'r'] as const).map((s) => (
        <group key={s} ref={reg(s + 'Hip')} position={[s === 'l' ? 0.1 : -0.1, 0.92, 0]}>
          {limb(0.075, 0.46, m.pants)}
          <group ref={reg(s + 'Knee')} position-y={-0.46}>
            {limb(0.06, 0.44, m.pants)}
            <mesh material={m.hair} position={[0, -0.45, 0.05]} castShadow><boxGeometry args={[0.1, 0.07, 0.24]} /></mesh>
          </group>
        </group>
      ))}
      <group ref={reg('spine')} position-y={0.92}>
        <mesh material={m.cloth} position-y={0.27} castShadow><capsuleGeometry args={[her ? 0.15 : 0.17, 0.32, 4, 12]} /></mesh>
        {her && <mesh material={m.cloth} position-y={-0.02} castShadow><cylinderGeometry args={[0.17, 0.27, 0.42, 16]} /></mesh>}
        {!her && <mesh material={m.accent} position={[0, 0.42, 0.12]}><boxGeometry args={[0.1, 0.18, 0.04]} /></mesh>}
        <group ref={reg('head')} position-y={0.62}>
          <mesh material={m.skin} position-y={-0.06}><cylinderGeometry args={[0.05, 0.06, 0.1]} /></mesh>
          <mesh material={m.skin} position-y={0.08} castShadow><sphereGeometry args={[0.11, 20, 16]} /></mesh>
          <mesh material={m.hair} position={[0, 0.14, -0.015]} scale={[1.08, her ? 0.95 : 0.75, 1.1]}><sphereGeometry args={[0.112, 20, 16, 0, Math.PI * 2, 0, Math.PI / 1.7]} /></mesh>
          {her && <mesh material={m.hair} position={[0, -0.02, -0.06]}><capsuleGeometry args={[0.12, 0.25, 4, 12]} /></mesh>}
        </group>
        {(['l', 'r'] as const).map((s) => (
          <group key={s} ref={reg(s + 'Sh')} position={[s === 'l' ? 0.21 : -0.21, 0.48, 0]}>
            {limb(0.055, 0.3, m.cloth)}
            <group ref={reg(s + 'Elb')} position-y={-0.3}>
              {limb(0.045, 0.28, her ? m.skin : m.cloth)}
              <mesh material={m.skin} position-y={-0.3}><sphereGeometry args={[0.045, 10, 8]} /></mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ─────────────── GLB avatar ─────────────── */
function ModelBody({ role, pose }: { role: Role; pose: React.MutableRefObject<Pose> }) {
  const cfg = museumConfig.characters[role];
  const { scene, animations } = useGLTF(cfg.model);
  const root = useRef<THREE.Group>(null!);
  const { actions } = useAnimations(animations, root);
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const s = cfg.height / size.y;
    return { s, y: -box.min.y * s, x: -((box.min.x + box.max.x) / 2) * s, z: -((box.min.z + box.max.z) / 2) * s };
  }, [scene]);
  useLayoutEffect(() => scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } }), [scene]);
  const current = useRef('');
  const body = useRef<THREE.Group>(null!);
  useFrame(() => {
    const p = pose.current;
    // Rigged model: crossfade clips via AnimationMixer.
    if (animations.length) {
      const st = role === 'player' ? live.player : live.companion;
      const a = useStore.getState().action;
      const want = a !== 'none' && a !== 'holdHands' ? a : st.speed > 2.6 ? 'run' : st.speed > 0.2 ? 'walk' : 'idle';
      const clip = actions[museumConfig.characters.clips[want]] ?? actions[museumConfig.characters.clips.idle];
      if (clip && current.current !== want) {
        const prev = actions[museumConfig.characters.clips[current.current]];
        clip.reset().fadeIn(0.35).play();
        prev?.fadeOut(0.35);
        current.current = want;
      }
      return;
    }
    // Static sculpted model: whole-body secondary motion derived from the same pose.
    const g = body.current;
    g.rotation.x = p.spine * 0.6 + (p.lHip + p.rHip) * -0.06;
    g.rotation.z = p.sway + (p.lHip - p.rHip) * 0.04;
    g.rotation.y = p.head * 0.5;
    g.scale.set(1 + p.spine * 0.25, 1 + (p.lKnee + p.rKnee > 2.5 ? -0.28 : 0) + p.spine * 0.15, 1 + p.spine * 0.25);
  });
  return (
    <group ref={body}>
      <group ref={root} scale={fit.s} position={[fit.x, fit.y, fit.z]}><primitive object={scene} /></group>
    </group>
  );
}

class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/* ─────────────── Character wrapper: transform + pose blending + speech ─────────────── */
export function Character({ role }: { role: Role }) {
  const group = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  const pose = useRef<Pose>(zero());
  const phase = useRef(0);
  const lastStep = useRef(0);
  const avatar = useStore((s) => s.avatar);
  const bubble = useStore((s) => (s.bubble?.who === role ? s.bubble.text : null));
  const cfg = museumConfig.characters[role];

  useFrame(({ clock }, dt) => {
    const st = role === 'player' ? live.player : live.companion;
    const s = useStore.getState();
    // advance the gait by distance actually travelled (cycle length grows with speed) → feet don't slide
    const cycle = Math.max(0.7, 0.55 + st.speed * 0.42);
    phase.current += (Math.PI * 2 * st.speed * dt) / cycle;
    const step = Math.floor(phase.current / Math.PI);
    if (step !== lastStep.current) { lastStep.current = step; if (role === 'player' && st.speed > 0.5) audio.footstep(st.speed > 2.6); }
    const tgt = targetPose(role, s.action, st.speed, phase.current, clock.elapsedTime, s.answer === 'yes' && s.phase === 'celebrate');
    const k = s.action === 'none' ? 12 : 6; // locomotion tracks tightly; pose changes blend slowly
    for (const key of POSE_KEYS) pose.current[key] = damp(pose.current[key], tgt[key], k, dt);
    const p = pose.current;
    group.current.position.set(st.x, 0, st.z);
    group.current.rotation.y = st.rot;
    // carried partner: lifted horizontally into arms
    const carried = role === 'companion' && s.action === 'carry';
    const lift = carried ? 1 : 0;
    inner.current.userData.lift = damp(inner.current.userData.lift ?? 0, lift, 6, dt);
    const L = inner.current.userData.lift as number;
    inner.current.position.set(0, p.height + L * 0.95, 0);
    inner.current.rotation.set(p.tiltX - L * 0.25, 0, p.tiltZ + L * 1.35);
  });

  return (
    <group ref={group}>
      <group ref={inner}>
        {avatar === 'model' && cfg.model ? (
          <ModelBoundary fallback={<ProceduralBody role={role} pose={pose} />}>
            <Suspense fallback={<ProceduralBody role={role} pose={pose} />}>
              <ModelBody role={role} pose={pose} />
            </Suspense>
          </ModelBoundary>
        ) : <ProceduralBody role={role} pose={pose} />}
      </group>
      {bubble && (
        <Html position={[0, cfg.height + 0.45, 0]} center distanceFactor={3.2} zIndexRange={[20, 0]}>
          <div className="bubble">{bubble}</div>
        </Html>
      )}
    </group>
  );
}

museumConfig.characters.player.model && useGLTF.preload(museumConfig.characters.player.model);
museumConfig.characters.companion.model && useGLTF.preload(museumConfig.characters.companion.model);
