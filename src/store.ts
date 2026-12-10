import { create } from 'zustand';
import { museumConfig } from './museum.config';

export type Phase = 'loading' | 'intro' | 'entering' | 'explore' | 'viewing' | 'proposal' | 'celebrate';
export type Action = 'none' | 'holdHands' | 'hug' | 'carry' | 'sit' | 'dance' | 'kneel';
export type Quality = 'low' | 'medium' | 'high';

const saved = (() => {
  try { return JSON.parse(localStorage.getItem('our-museum') || '{}'); } catch { return {}; }
})();
const isMobile = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

interface State {
  phase: Phase;
  paused: boolean;
  quality: Quality;
  volume: number;
  muted: boolean;
  discovered: string[];
  nearMemory: string | null;
  viewing: string | null;
  action: Action;
  room: string;
  unlocked: boolean;
  bubble: { who: 'player' | 'companion'; text: string } | null;
  toast: string | null;
  answer: 'none' | 'yes' | 'notyet';
  menuOpen: boolean;
  letter: boolean;
  avatar: 'model' | 'procedural';
  isMobile: boolean;
  set: (p: Partial<State>) => void;
  discover: (id: string) => void;
  say: (who: 'player' | 'companion', text: string, ms?: number) => void;
  notify: (text: string, ms?: number) => void;
}

const persist = (s: Partial<State>) => {
  try {
    const cur = JSON.parse(localStorage.getItem('our-museum') || '{}');
    localStorage.setItem('our-museum', JSON.stringify({ ...cur, ...s }));
  } catch { /* private mode */ }
};

let bubbleT: number | undefined, toastT: number | undefined;

export const useStore = create<State>((set, get) => ({
  phase: 'loading',
  paused: false,
  quality: saved.quality ?? (isMobile ? 'low' : 'high'),
  volume: saved.volume ?? museumConfig.audio.volume,
  muted: false,
  discovered: saved.discovered ?? [],
  nearMemory: null,
  viewing: null,
  action: 'none',
  room: '',
  unlocked: (saved.discovered?.length ?? 0) >= museumConfig.unlockAfter,
  bubble: null,
  toast: null,
  answer: 'none',
  menuOpen: false,
  letter: false,
  avatar: saved.avatar ?? 'model',
  isMobile,
  set: (p) => {
    set(p);
    if ('quality' in p || 'volume' in p || 'avatar' in p) persist({ quality: get().quality, volume: get().volume, avatar: get().avatar });
  },
  discover: (id) => {
    const d = get().discovered;
    if (d.includes(id)) return;
    const discovered = [...d, id];
    persist({ discovered });
    const unlock = !get().unlocked && discovered.length >= museumConfig.unlockAfter;
    set({ discovered, unlocked: get().unlocked || unlock });
    if (unlock) setTimeout(() => get().notify('A hidden door has opened somewhere in “Our Story”…', 6000), 900);
  },
  say: (who, text, ms = 3800) => {
    clearTimeout(bubbleT);
    set({ bubble: { who, text } });
    bubbleT = window.setTimeout(() => set({ bubble: null }), ms);
  },
  notify: (text, ms = 3500) => {
    clearTimeout(toastT);
    set({ toast: text });
    toastT = window.setTimeout(() => set({ toast: null }), ms);
  },
}));

/** Mutable per-frame data shared between systems without React re-renders. */
export const live = {
  input: { x: 0, y: 0, run: false },
  cam: { yaw: Math.PI, pitch: 0.28, dist: 4.2, focus: null as null | { pos: [number, number, number]; look: [number, number, number] } },
  player: { x: 0, z: -5, rot: Math.PI, speed: 0 },
  companion: { x: 0.9, z: -4, rot: Math.PI, speed: 0 },
  trail: [] as { x: number; z: number }[],
  doorOpen: 0,
  intro: 0, // 0..1 progress of entrance cinematic
};
