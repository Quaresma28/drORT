// Desenho da placa (dados de pcb.json, em mm) com as cores padrao do editor de PCB do KiCad.
import P from './pcb.json';
import { text } from './sch.js';

export const PCB = P;
export const PCOL = {
  bg: '#001023', fcu: '#C83434', bcu: '#4D7FC4', fsilk: '#F2EDA1', bsilk: '#E8B2A7', edge: '#D0D2CD',
  ffab: '#AFAFAF', pth: '#C2A436', via: '#C8C8C8', hole: '#0B1A2A', npth: '#D8D8D8',
};
export const LAYERS = [
  ['F.Cu', PCOL.fcu], ['B.Cu', PCOL.bcu], ['F.Paste', '#B4A09E'], ['B.Paste', '#00C2C2'], ['F.Silkscreen', PCOL.fsilk], ['B.Silkscreen', PCOL.bsilk],
  ['F.Mask', '#D864FF'], ['B.Mask', '#02FFEE'], ['User.Drawings', '#C2C2C2'], ['User.Comments', '#5994DC'], ['Edge.Cuts', PCOL.edge],
  ['Margin', '#FF26E2'], ['F.Courtyard', '#FF26E2'], ['B.Courtyard', '#26E9FF'], ['F.Fab', PCOL.ffab], ['B.Fab', '#585D84'],
];

// limites da placa (contorno)
export const BOARD = (() => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const gr of P.gr) if (gr.l === 'Edge.Cuts') for (const [x, y] of gr.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
})();

function poly(g, pts, close) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
}
function arc3(g, a, m, b) {
  // arco que passa por a, m, b
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-9) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); return; }
  const s1 = a[0] ** 2 + a[1] ** 2, s2 = m[0] ** 2 + m[1] ** 2, s3 = b[0] ** 2 + b[1] ** 2;
  const cx = (s1 * (m[1] - b[1]) + s2 * (b[1] - a[1]) + s3 * (a[1] - m[1])) / d;
  const cy = (s1 * (b[0] - m[0]) + s2 * (a[0] - b[0]) + s3 * (m[0] - a[0])) / d;
  const r = Math.hypot(a[0] - cx, a[1] - cy);
  const A = Math.atan2(a[1] - cy, a[0] - cx), M = Math.atan2(m[1] - cy, m[0] - cx), B = Math.atan2(b[1] - cy, b[0] - cx);
  const norm = x => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = norm(M - A) < norm(B - A);
  g.moveTo(a[0], a[1]); g.arc(cx, cy, r, A, B, !ccw);
}

function padPath(g, p, grow = 0) {
  const w = p.w + grow * 2, h = p.h + grow * 2;
  g.save(); g.translate(p.p[0], p.p[1]); g.rotate(-p.rot * Math.PI / 180);
  g.beginPath();
  if (p.shape === 'circle') g.arc(0, 0, w / 2, 0, 7);
  else if (p.shape === 'oval') g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) / 2);
  else if (p.shape === 'roundrect') g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * (p.rr || 0.25));
  else g.rect(-w / 2, -h / 2, w, h);
  g.restore();
}
const padOn = (p, L) => p.layers.includes(L) || p.layers.includes('*.Cu') && L.endsWith('.Cu');

// o: { px, vis:{F.Cu:1,...}, zoneFill (0..1), zoneSweep (0..1), trackHi: fn(track)->alpha, hiNet, t }
export function drawPcb(g, o) {
  const px = o.px, vis = o.vis;
  const v = k => vis[k] ?? 1;
  g.lineCap = 'round'; g.lineJoin = 'round';

  const copper = (L, col) => {
    const a = v(L); if (a <= 0.01) return;
    g.save(); g.globalAlpha = a;
    // zonas: contorno fino antes de preencher, preenchimento depois
    for (const z of P.zones) {
      if (z.l !== L) continue;
      if (o.zoneFill > 0.001) {
        g.save();
        if (o.zoneSweep < 1) { // revela da esquerda para a direita
          const [x0, , x1] = BOARD, xs = x0 + (x1 - x0 + 20) * o.zoneSweep - 10;
          g.beginPath(); g.rect(x0 - 20, BOARD[1] - 20, xs - x0 + 20, BOARD[3] - BOARD[1] + 40); g.clip();
        }
        g.globalAlpha = a * 0.62 * o.zoneFill; poly(g, z.pts, true); g.fillStyle = col; g.fill('nonzero');
        g.restore();
      }
      if (o.zoneFill < 0.999) {
        g.globalAlpha = a * 0.5 * (1 - o.zoneFill); poly(g, z.pts, true); g.strokeStyle = col; g.lineWidth = px * 1.1; g.stroke();
        g.globalAlpha = a;
      }
    }
    for (const t of P.tracks) {
      if (t.l !== L) continue;
      const ta = o.trackHi ? o.trackHi(t) : 1;
      g.globalAlpha = a * ta;
      g.beginPath(); g.moveTo(t.a[0], t.a[1]); g.lineTo(t.b[0], t.b[1]); g.strokeStyle = col; g.lineWidth = Math.max(t.w, px); g.stroke();
    }
    g.globalAlpha = a;
    // pads SMD desta camada
    for (const f of P.fps) for (const p of f.pads) {
      if (p.type !== 'smd' || !padOn(p, L)) continue;
      padPath(g, p); g.fillStyle = col; g.fill();
    }
    g.restore();
  };
  copper('B.Cu', PCOL.bcu);
  copper('F.Cu', PCOL.fcu);

  // pads com furo, vias, furos sem metalizacao
  const cuA = Math.max(v('F.Cu'), v('B.Cu'));
  if (cuA > 0.01) {
    g.save(); g.globalAlpha = cuA;
    for (const f of P.fps) for (const p of f.pads) {
      if (p.type === 'thru_hole') {
        padPath(g, p); g.fillStyle = PCOL.pth; g.fill();
        g.beginPath(); g.arc(p.p[0], p.p[1], p.drill / 2, 0, 7); g.fillStyle = PCOL.hole; g.fill();
      }
    }
    for (const vi of P.vias) {
      g.beginPath(); g.arc(vi.p[0], vi.p[1], vi.s / 2, 0, 7); g.fillStyle = PCOL.via; g.fill();
      g.beginPath(); g.arc(vi.p[0], vi.p[1], vi.d / 2, 0, 7); g.fillStyle = PCOL.hole; g.fill();
    }
    g.restore();
  }
  for (const f of P.fps) for (const p of f.pads) {
    if (p.type !== 'np_thru_hole') continue;
    g.beginPath(); g.arc(p.p[0], p.p[1], p.drill / 2, 0, 7); g.fillStyle = PCOL.hole; g.fill();
    g.strokeStyle = PCOL.npth; g.lineWidth = Math.max(0.08, px); g.stroke();
  }

  // serigrafia e fabricacao
  const silk = (L, col, key) => {
    const a = v(key); if (a <= 0.01) return;
    g.save(); g.globalAlpha = a; g.strokeStyle = col; g.fillStyle = col;
    for (const f of P.fps) {
      for (const s of f.g) {
        if (s.l !== L) continue;
        g.lineWidth = Math.max(s.w, px);
        if (s.c) { g.beginPath(); g.arc(s.c[0], s.c[1], s.r, 0, 7); g.stroke(); }
        else if (s.arc) { g.beginPath(); arc3(g, s.pts[0], s.pts[1], s.pts[2]); g.stroke(); }
        else { poly(g, s.pts); if (s.fill) g.fill(); else g.stroke(); }
      }
      if (f.ref === 'REF**') continue;
      for (const t of f.t) {
        if (t.l !== L) continue;
        let r = ((t.rot % 360) + 360) % 360; if (r > 90 && r <= 270) r -= 180;
        const mir = L.startsWith('B.');
        g.save(); g.translate(t.p[0], t.p[1]); if (mir) g.scale(-1, 1);
        text(g, t.txt, 0, 0, t.s * 0.9, col, 'center', 'middle', -r * Math.PI / 180 * (mir ? -1 : 1));
        g.restore();
      }
    }
    for (const t of P.texts) {
      if (t.l !== L) continue;
      g.save(); g.translate(t.p[0], t.p[1]); g.scale(-1, 1);
      text(g, t.txt.replace(/\\n/g, ''), 0, 0, t.s * 0.9, col, 'center', 'middle');
      g.restore();
    }
    g.restore();
  };
  silk('B.SilkS', PCOL.bsilk, 'B.Silkscreen');
  silk('F.Fab', PCOL.ffab, 'F.Fab');
  silk('F.SilkS', PCOL.fsilk, 'F.Silkscreen');

  // contorno da placa
  const ea = v('Edge.Cuts');
  if (ea > 0.01) {
    g.save(); g.globalAlpha = ea; g.strokeStyle = PCOL.edge; g.lineWidth = Math.max(0.1, px * 1.3);
    g.beginPath();
    for (const gr of P.gr) {
      if (gr.l !== 'Edge.Cuts') continue;
      if (gr.k === 'gr_arc') arc3(g, gr.pts[0], gr.pts[1], gr.pts[2]);
      else { g.moveTo(gr.pts[0][0], gr.pts[0][1]); for (let i = 1; i < gr.pts.length; i++) g.lineTo(gr.pts[i][0], gr.pts[i][1]); }
    }
    g.stroke();
    if (o.edgeGlow > 0.001) { g.globalAlpha = o.edgeGlow * 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = px * 5; g.stroke(); }
    g.restore();
  }
}
