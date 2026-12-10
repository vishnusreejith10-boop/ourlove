import { museumConfig } from './museum.config';
import { useStore } from './store';

/**
 * Audio engine. Starts only after a user gesture.
 * If config.audio.music is set, that file plays; otherwise a soft generated
 * ambient pad is synthesized (no external assets required).
 */
class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicGain!: GainNode;
  padNodes: AudioNode[] = [];
  musicEl: HTMLAudioElement | null = null;
  noise!: AudioBuffer;

  start() {
    if (this.ctx) return void this.ctx.resume();
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0;
    this.musicGain.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolume();
    useStore.subscribe(() => this.applyVolume());
    this.playMusic(museumConfig.audio.music);
    this.musicGain.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 4);
    this.ambience();
  }

  applyVolume() {
    if (!this.ctx) return;
    const { volume, muted } = useStore.getState();
    this.master.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.1);
    if (this.musicEl) this.musicEl.volume = muted ? 0 : volume * 0.8;
  }

  playMusic(src: string, romantic = false) {
    const ctx = this.ctx!;
    this.padNodes.forEach((n) => { try { (n as OscillatorNode).stop?.(); } catch { /* noop */ } n.disconnect(); });
    this.padNodes = [];
    if (this.musicEl) { this.musicEl.pause(); this.musicEl = null; }
    if (src) {
      const el = new Audio(src);
      el.loop = true;
      el.volume = useStore.getState().volume * 0.8;
      el.play().catch(() => { /* file missing → silent */ });
      this.musicEl = el;
      return;
    }
    // Generated pad: slow evolving chord progression.
    const chords = romantic
      ? [[261.6, 329.6, 392.0, 493.9], [220.0, 277.2, 329.6, 415.3], [174.6, 220.0, 261.6, 329.6], [196.0, 246.9, 293.7, 370.0]]
      : [[220.0, 277.2, 329.6], [196.0, 246.9, 293.7], [174.6, 220.0, 261.6], [196.0, 246.9, 329.6]];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = romantic ? 1600 : 900;
    filter.connect(this.musicGain);
    const voices = chords[0].map(() => {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o2.type = 'triangle'; o2.detune.value = 7;
      g.gain.value = 0.045;
      o.connect(g); o2.connect(g); g.connect(filter);
      o.start(); o2.start();
      this.padNodes.push(o, o2, g);
      return [o, o2];
    });
    this.padNodes.push(filter);
    let step = 0;
    const tick = () => {
      if (!this.padNodes.length || !voices[0][0].context) return;
      const ch = chords[step++ % chords.length];
      voices.forEach(([a, b], i) => {
        const f = ch[i % ch.length] * (i === 0 ? 0.5 : 1);
        a.frequency.setTargetAtTime(f, ctx.currentTime, 1.2);
        b.frequency.setTargetAtTime(f, ctx.currentTime, 1.2);
      });
      // gentle melody bell
      this.bell(ch[(step * 3) % ch.length] * 2, 0.04);
    };
    tick();
    const id = setInterval(() => (this.padNodes.length ? tick() : clearInterval(id)), romantic ? 4000 : 6000);
  }

  ambience() {
    // Faint room tone.
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const g = ctx.createGain(); g.gain.value = 0.012;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  }

  burst(freq: number, q: number, dur: number, gain: number, sweepTo?: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  bell(freq: number, gain = 0.08) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 2.3);
  }

  footstep(run: boolean) { this.burst(run ? 1400 : 1100, 1.2, run ? 0.07 : 0.09, run ? 0.16 : 0.11); }
  door() { this.burst(220, 8, 2.2, 0.25, 90); this.burst(600, 14, 1.6, 0.08, 300); setTimeout(() => this.burst(120, 2, 0.4, 0.3), 2300); }
  chime() { this.bell(880, 0.06); setTimeout(() => this.bell(1318.5, 0.05), 120); }
  open() { this.bell(659.3, 0.05); }
  romance() { this.playMusic(museumConfig.audio.finaleMusic, true); }
  pop() { this.burst(2400, 0.8, 0.25, 0.12); setTimeout(() => this.burst(500, 0.5, 0.9, 0.05), 60); }
}

export const audio = new AudioEngine();
