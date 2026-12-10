import * as THREE from 'three';

export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angleDamp = (a: number, b: number, k: number, dt: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-k * dt));
};

type TextOpts = { w?: number; h?: number; bg?: string; color?: string; font?: string; lines: { text: string; size: number; font?: string; color?: string; gap?: number }[] };

/** Draws centred text into a canvas texture (no external font fetches at runtime beyond the page font). */
export function textTexture({ w = 1024, h = 256, bg = 'transparent', color = '#c9a96e', font = 'Cormorant Garamond', lines }: TextOpts) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.clearRect(0, 0, w, h);
    if (bg !== 'transparent') { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const total = lines.reduce((s, l) => s + l.size * (l.gap ?? 1.35), 0);
    let y = h / 2 - total / 2;
    for (const l of lines) {
      const lh = l.size * (l.gap ?? 1.35);
      g.fillStyle = l.color ?? color;
      g.font = `${l.size}px "${l.font ?? font}", Georgia, serif`;
      wrap(g, l.text, w * 0.9).forEach((t, i, arr) => g.fillText(t, w / 2, y + lh / 2 + (i - (arr.length - 1) / 2) * l.size * 1.1));
      y += lh;
    }
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  draw();
  document.fonts?.ready.then(draw);
  return tex;
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(' '), out: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (g.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t;
  }
  out.push(cur);
  return out;
}

/** Elegant placeholder artwork for memories without a photo yet. */
export function placeholderTexture(title: string, date: string, hue = 0) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 960;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const grd = g.createLinearGradient(0, 0, 768, 960);
    grd.addColorStop(0, `hsl(${30 + hue},35%,88%)`);
    grd.addColorStop(1, `hsl(${350 + hue},30%,78%)`);
    g.fillStyle = grd; g.fillRect(0, 0, 768, 960);
    g.strokeStyle = 'rgba(160,120,60,.5)'; g.lineWidth = 3; g.strokeRect(40, 40, 688, 880);
    g.fillStyle = 'rgba(120,80,60,.25)';
    g.font = '220px "Cormorant Garamond", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('♥', 384, 400);
    g.fillStyle = '#4a3a30'; g.font = '600 64px "Cormorant Garamond", Georgia, serif';
    g.fillText(title, 384, 640);
    g.font = 'italic 40px "Cormorant Garamond", Georgia, serif'; g.fillStyle = '#7a6250';
    g.fillText(date, 384, 715);
    g.font = '26px Inter, sans-serif'; g.fillStyle = 'rgba(74,58,48,.6)';
    g.fillText('add your photo in museum.config.ts', 384, 860);
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.ready.then(draw);
  return tex;
}
