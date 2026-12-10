import { museumConfig, type RoomId } from '../museum.config';

export const WALL_H = 7;
export const WALL_T = 0.4;
export const DOOR_W = 4;

export interface Room { id: RoomId; x0: number; x1: number; z0: number; z1: number; accent: string; wall: string; light: string; floor: string }

// Floor plan (top view, -z is "into" the museum):
//  R1 Beginning [-8,8]x[-16,0]   R6 Forever  [8,24]x[-16,0]  (hidden)
//  R2 First     [-8,8]x[-32,-16] R5 Story    [8,24]x[-32,-16]
//  R3 Adventure [-8,8]x[-48,-32] R4 Little   [8,24]x[-48,-32]
export const rooms: Room[] = [
  { id: 'beginning', x0: -8, x1: 8, z0: -16, z1: 0, wall: '#efe9df', accent: '#d9c7a3', light: '#ffe2b8', floor: '#d9d2c6' },
  { id: 'first', x0: -8, x1: 8, z0: -32, z1: -16, wall: '#f2e8e4', accent: '#d9a6a6', light: '#ffd9cc', floor: '#d8cfc8' },
  { id: 'adventures', x0: -8, x1: 8, z0: -48, z1: -32, wall: '#ebe6dd', accent: '#1d1c1b', light: '#ffe6c0', floor: '#4a4643' },
  { id: 'little', x0: 8, x1: 24, z0: -48, z1: -32, wall: '#f1eadb', accent: '#d8c08a', light: '#fff0d0', floor: '#d6ccb8' },
  { id: 'story', x0: 8, x1: 24, z0: -32, z1: -16, wall: '#e9e4dc', accent: '#232120', light: '#ffdcae', floor: '#3a3633' },
  { id: 'forever', x0: 8, x1: 24, z0: -16, z1: 0, wall: '#2a2220', accent: '#c9a96e', light: '#ffc98a', floor: '#2b2523' },
];

export const roomAt = (x: number, z: number) => rooms.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

/** Wall lines: axis 'x' runs along x at fixed z; axis 'z' runs along z at fixed x. gaps = door centres. */
type Line = { axis: 'x' | 'z'; at: number; from: number; to: number; gaps: number[]; tint?: string };
const lines: Line[] = [
  { axis: 'x', at: 0, from: -8, to: 8, gaps: [0] }, // front facade (main door)
  { axis: 'x', at: 0, from: 8, to: 24, gaps: [] },
  { axis: 'x', at: -16, from: -8, to: 8, gaps: [0] },
  { axis: 'x', at: -16, from: 8, to: 24, gaps: [16] }, // hidden door to Forever
  { axis: 'x', at: -32, from: -8, to: 8, gaps: [0] },
  { axis: 'x', at: -32, from: 8, to: 24, gaps: [16] },
  { axis: 'x', at: -48, from: -8, to: 24, gaps: [] },
  { axis: 'z', at: -8, from: -48, to: 0, gaps: [] },
  { axis: 'z', at: 8, from: -16, to: 0, gaps: [] },
  { axis: 'z', at: 8, from: -32, to: -16, gaps: [] },
  { axis: 'z', at: 8, from: -48, to: -32, gaps: [-40] },
  { axis: 'z', at: 24, from: -48, to: 0, gaps: [] },
];

export interface Box { cx: number; cz: number; sx: number; sz: number; sy?: number; cy?: number; id?: string }

export const walls: Box[] = [];
for (const l of lines) {
  const cuts = [l.from, ...l.gaps.flatMap((g) => [g - DOOR_W / 2, g + DOOR_W / 2]), l.to];
  for (let i = 0; i < cuts.length; i += 2) {
    const a = cuts[i], b = cuts[i + 1], len = b - a, c = (a + b) / 2;
    if (len <= 0.01) continue;
    walls.push(l.axis === 'x' ? { cx: c, cz: l.at, sx: len + WALL_T, sz: WALL_T } : { cx: l.at, cz: c, sx: WALL_T, sz: len + WALL_T });
  }
  // lintel above each door gap
  for (const g of l.gaps) {
    walls.push(l.axis === 'x'
      ? { cx: g, cz: l.at, sx: DOOR_W, sz: WALL_T, sy: WALL_H - 3.6, cy: 3.6 + (WALL_H - 3.6) / 2, id: 'lintel' }
      : { cx: l.at, cz: g, sx: WALL_T, sz: DOOR_W, sy: WALL_H - 3.6, cy: 3.6 + (WALL_H - 3.6) / 2, id: 'lintel' });
  }
}

export const HIDDEN_DOOR: Box = { cx: 16, cz: -16, sx: DOOR_W, sz: WALL_T * 0.8, id: 'hidden' };
export const FRONT_DOOR: Box = { cx: 0, cz: 0.1, sx: DOOR_W, sz: WALL_T, id: 'front' };

/** Furniture colliders get appended by the scene. */
export const props: Box[] = [];

export const benches: { x: number; z: number; rot: number }[] = [
  { x: 0, z: -8, rot: 0 }, { x: 0, z: -24, rot: 0 }, { x: 0, z: -40, rot: 0 },
  { x: 16, z: -40, rot: 0 }, { x: 16, z: -24, rot: Math.PI / 2 },
];
benches.forEach((b) => props.push(b.rot ? { cx: b.x, cz: b.z, sx: 0.5, sz: 2 } : { cx: b.x, cz: b.z, sx: 2, sz: 0.5 }));

export const sculptures = [
  { x: -5.5, z: -3.5, kind: 'heart' }, { x: 5.5, z: -26, kind: 'knot' }, { x: -5.5, z: -44, kind: 'globe' },
  { x: 21, z: -44, kind: 'heart' },
] as const;
sculptures.forEach((s) => props.push({ cx: s.x, cz: s.z, sx: 1.1, sz: 1.1 }));

museumConfig.busts.forEach((b) => props.push({ cx: b.x, cz: b.z, sx: 0.9, sz: 0.9 }));

export const displayCases = [{ x: 12, z: -35 }, { x: 20, z: -35 }];
displayCases.forEach((d) => props.push({ cx: d.x, cz: d.z, sx: 1.3, sz: 1.3 }));

/** Frame placement: memories of a room are spread across its side walls. */
export interface Slot { id: string; x: number; y: number; z: number; rot: number }
export const slots: Slot[] = [];
for (const r of rooms) {
  if (r.id === 'forever') continue;
  const mems = museumConfig.memories.filter((m) => m.room === r.id);
  const cz = (r.z0 + r.z1) / 2;
  // candidate positions: left wall, right wall, back/side segments
  const cand: Omit<Slot, 'id'>[] = [
    { x: r.x0 + 0.25, y: 2.4, z: cz - 3.5, rot: Math.PI / 2 },
    { x: r.x1 - 0.25, y: 2.4, z: cz - 3.5, rot: -Math.PI / 2 },
    { x: r.x0 + 0.25, y: 2.4, z: cz + 3.5, rot: Math.PI / 2 },
    { x: r.x1 - 0.25, y: 2.4, z: cz + 3.5, rot: -Math.PI / 2 },
    { x: r.x0 + 5, y: 2.4, z: r.z0 + 0.25, rot: 0 },
    { x: r.x1 - 5, y: 2.4, z: r.z0 + 0.25, rot: 0 },
  ].filter((c) => {
    // skip slots that sit on a doorway or the hidden door
    const blocked = walls.length && (Math.abs(c.z - -40) < 3 && Math.abs(c.x - 8) < 1);
    return !blocked;
  });
  // Our Story room: use timeline order along the long walls
  mems.forEach((m, i) => cand[i] && slots.push({ id: m.id, ...cand[i] }));
}

export const solids = () => walls.filter((w) => w.id !== 'lintel').concat(props);
