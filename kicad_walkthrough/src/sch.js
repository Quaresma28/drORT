// Desenho do esquematico (dados de sch.json, em mm) com as cores do tema padrao do KiCad.
// O chamador ja aplicou a transformacao mundo (mm) -> tela; `px` = tamanho de 1 pixel em mm.
import S from './sch.json';

export const SCH = S;
export const PAGE = { w: 297, h: 210 };
export const COL = {
  bg: '#F5F4EF', grid: '#C9C7BE', wire: '#009600', body: '#840000', fill: '#FFFFC2', pin: '#840000',
  pinname: '#006464', pinnum: '#A90000', ref: '#006464', val: '#006464', pwr: '#840000', glabel: '#840000',
  note: '#0000C2', frame: '#840000', hi: '#E000E0', sel: 'rgba(40,130,255,0.30)',
};

// texto em mm: o canvas nao lida bem com fontes de 1-2 px, entao escala 20x e reduz
const K = 20;
export function text(g, str, x, y, size, color, align = 'left', base = 'middle', rot = 0, weight = 400) {
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(1 / K, 1 / K);
  g.font = `${weight} ${size * K * 1.32}px "Inter", "Segoe UI", sans-serif`;
  g.fillStyle = color; g.textAlign = align; g.textBaseline = base;
  g.fillText(str, 0, size * K * 0.06);
  g.restore();
}
export function textW(g, str, size, weight = 400) {
  g.save(); g.font = `${weight} ${size * K * 1.32}px "Inter", "Segoe UI", sans-serif`;
  const w = g.measureText(str).width / K; g.restore(); return w;
}
const fmt = s => s.replace(/\{slash\}/g, '/').replace(/^~\{(.*)\}$/, '$1');

// ---------------------------------------------------------------- folha A4 com margem, grade de referencia e carimbo
function drawFrame(g, px) {
  const { w, h } = PAGE;
  g.fillStyle = COL.bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = COL.frame; g.lineWidth = Math.max(0.15, px);
  g.strokeRect(10, 10, w - 20, h - 20); g.strokeRect(12, 12, w - 24, h - 24);
  // divisoes de referencia (1..6, A..D)
  const nx = 6, ny = 4;
  for (let i = 0; i < nx; i++) {
    const x0 = 12 + (w - 24) * i / nx, x1 = 12 + (w - 24) * (i + 1) / nx;
    if (i) { g.beginPath(); g.moveTo(x0, 10); g.lineTo(x0, 12); g.moveTo(x0, h - 12); g.lineTo(x0, h - 10); g.stroke(); }
    text(g, String(i + 1), (x0 + x1) / 2, 11, 1.1, COL.frame, 'center');
    text(g, String(i + 1), (x0 + x1) / 2, h - 11, 1.1, COL.frame, 'center');
  }
  for (let j = 0; j < ny; j++) {
    const y0 = 12 + (h - 24) * j / ny, y1 = 12 + (h - 24) * (j + 1) / ny;
    if (j) { g.beginPath(); g.moveTo(10, y0); g.lineTo(12, y0); g.moveTo(w - 12, y0); g.lineTo(w - 10, y0); g.stroke(); }
    text(g, 'ABCD'[j], 11, (y0 + y1) / 2, 1.1, COL.frame, 'center');
    text(g, 'ABCD'[j], w - 11, (y0 + y1) / 2, 1.1, COL.frame, 'center');
  }
  // carimbo
  const x0 = w - 12 - 110, y0 = h - 12 - 32, x1 = w - 12, y1 = h - 12;
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  const hl = (y) => { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };
  hl(y0 + 6); hl(y0 + 14); hl(y0 + 22); hl(y0 + 27);
  g.beginPath(); g.moveTo(x0 + 62, y0 + 22); g.lineTo(x0 + 62, y0 + 27); g.moveTo(x0 + 86, y0 + 22); g.lineTo(x0 + 86, y1); g.stroke();
  const tc = '#202020';
  text(g, 'Folha: /', x0 + 1.5, y0 + 3, 1.2, tc);
  text(g, 'Arquivo: Drone.kicad_sch', x0 + 1.5, y0 + 10, 1.2, tc);
  text(g, 'Título: ' + (S.title || 'Drone'), x0 + 1.5, y0 + 18, 1.9, tc, 'left', 'middle', 0, 600);
  text(g, 'Tamanho: ' + S.paper, x0 + 1.5, y0 + 24.5, 1.1, tc);
  text(g, 'Data: ' + S.date, x0 + 64, y0 + 24.5, 1.1, tc);
  text(g, 'Rev:', x0 + 88, y0 + 24.5, 1.1, tc);
  text(g, 'drORT · Escola Ort', x0 + 1.5, y0 + 29.5, 1.1, tc);
  text(g, 'Id: 1/1', x0 + 88, y0 + 29.5, 1.1, tc);
}

// ---------------------------------------------------------------- grade de pontos (1,27 mm, so quando aproximado)
function drawGrid(g, px, view) {
  const step = px > 0.3 ? 12.7 : px > 0.12 ? 5.08 : 2.54;
  const a = Math.min(1, Math.max(0, (0.35 - px) / 0.25)) * 0.9;
  if (a <= 0.02) return;
  g.fillStyle = COL.grid; g.globalAlpha = a;
  const [x0, y0, x1, y1] = view;
  const r = Math.max(px * 0.9, 0.06);
  for (let x = Math.max(0, Math.floor(x0 / step) * step); x <= Math.min(PAGE.w, x1); x += step)
    for (let y = Math.max(0, Math.floor(y0 / step) * step); y <= Math.min(PAGE.h, y1); y += step) g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.globalAlpha = 1;
}

function path(g, pts, close) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
}

// campo de simbolo (referencia, valor, nome de alimentacao): caixa montada no sistema do simbolo
function drawField(g, it, color) {
  const w = textW(g, it.txt, it.s), h = it.s * 1.1;
  const [m00, m01, m10, m11] = it.M, det = m00 * m11 - m01 * m10;
  const dx = it.A[0] - it.P[0], dy = it.A[1] - it.P[1];
  const ax = (m11 * dx - m01 * dy) / det, ay = (-m10 * dx + m00 * dy) / det;     // ancora no sistema do simbolo
  const j = it.just.includes('left') ? 'l' : it.just.includes('right') ? 'r' : 'c';
  let bx0, bx1, by0, by1;
  if (Math.round(it.fa) % 180 === 0) {
    bx0 = j === 'l' ? ax : j === 'r' ? ax - w : ax - w / 2; bx1 = bx0 + w; by0 = ay - h / 2; by1 = ay + h / 2;
  } else {
    by0 = j === 'l' ? ay - w : j === 'r' ? ay : ay - w / 2; by1 = by0 + w; bx0 = ax - h / 2; bx1 = ax + h / 2;
  }
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
  const sx = it.P[0] + m00 * cx + m01 * cy, sy = it.P[1] + m10 * cx + m11 * cy;
  const vert = (Math.round(it.fa) % 180 !== 0) !== (Math.abs(m00) < 0.5);
  text(g, it.txt, sx, sy, it.s, color, 'center', 'middle', vert ? -Math.PI / 2 : 0);
}

function drawGlabel(g, it, color, lw) {
  const s = it.s, w = textW(g, it.txt, s), h = s * 2.0, pad = s * 0.45;
  const dir = Math.round(it.rot) === 180 ? -1 : 1;                // 0: corpo para a direita; 180: para a esquerda
  const [x, y] = it.p, tip = h / 2;
  const pts = [[x, y], [x + dir * tip, y - h / 2], [x + dir * (tip + w + 2 * pad), y - h / 2], [x + dir * (tip + w + 2 * pad), y + h / 2], [x + dir * tip, y + h / 2]];
  path(g, pts, true); g.lineWidth = lw; g.strokeStyle = color; g.stroke();
  text(g, it.txt, x + dir * (tip + pad), y, s, color, dir > 0 ? 'left' : 'right');
  return pts;
}

// opts: { px, view:[x0,y0,x1,y1], sel:Set(refs), net, netA, dim }
export function drawSchematic(g, o) {
  const px = o.px;
  drawFrame(g, px);
  drawGrid(g, px, o.view);
  const LW = w => Math.max(w, px * 1.25);
  const hiOn = o.net && o.netA > 0.001;
  const isHi = it => hiOn && it.net === o.net;

  // selecao: halo azul atras do simbolo
  if (o.sel && o.sel.size) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const it of S.items) {
      if (!o.sel.has(it.g)) continue;
      g.strokeStyle = COL.sel; g.fillStyle = COL.sel;
      if (it.t === 'poly' || it.t === 'pin') { path(g, it.pts, it.close); g.lineWidth = LW(0.254) + px * 7 * (o.selA ?? 1); g.stroke(); }
      if (it.t === 'circle') { g.beginPath(); g.arc(it.c[0], it.c[1], it.r, 0, 7); g.lineWidth = px * 7; g.stroke(); }
    }
  }
  // corpos preenchidos primeiro
  for (const it of S.items) {
    if ((it.t === 'poly' || it.t === 'circle') && it.fill === 'background') {
      g.fillStyle = COL.fill;
      if (it.t === 'poly') { path(g, it.pts, true); g.fill(); } else { g.beginPath(); g.arc(it.c[0], it.c[1], it.r, 0, 7); g.fill(); }
    }
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const it of S.items) {
    if (it.t === 'wire') {
      path(g, it.pts); g.strokeStyle = isHi(it) ? COL.hi : COL.wire; g.lineWidth = LW(isHi(it) ? 0.3 : 0.1524); g.stroke();
    } else if (it.t === 'poly') {
      path(g, it.pts, it.close);
      if (it.fill === 'outline') { g.fillStyle = COL.body; g.fill(); }
      g.strokeStyle = COL.body; g.lineWidth = LW(it.w || 0.1524); g.stroke();
    } else if (it.t === 'circle') {
      g.beginPath(); g.arc(it.c[0], it.c[1], it.r, 0, 7);
      if (it.fill === 'outline') { g.fillStyle = COL.body; g.fill(); }
      g.strokeStyle = COL.body; g.lineWidth = LW(it.w || 0.1524); g.stroke();
    } else if (it.t === 'pin') {
      path(g, it.pts); g.strokeStyle = isHi(it) ? COL.hi : COL.pin; g.lineWidth = LW(isHi(it) ? 0.3 : 0.1524); g.stroke();
    }
  }
  // textos
  for (const it of S.items) {
    if (it.t === 'text') {
      const c = COL[it.c] || COL.body;
      const al = it.just.includes('right') ? 'right' : it.just.includes('left') ? 'left' : 'center';
      if (it.c === 'pinname') {
        text(g, fmt(it.txt), it.p[0], it.p[1], it.s * 1.0, c, al, 'middle', it.rot ? -Math.PI / 2 : 0);
      } else if (it.c === 'pinnum') {
        text(g, it.txt, it.p[0], it.p[1], it.s * 0.85, c, 'center', 'middle', it.rot ? -Math.PI / 2 : 0);
      } else text(g, fmt(it.txt), it.p[0], it.p[1], it.s, c, al, 'middle', it.rot ? -Math.PI / 2 : 0);
    } else if (it.t === 'field') {
      drawField(g, it, COL[it.c] || COL.ref);
    }
  }
  for (const it of S.items) {
    if (it.t === 'glabel') drawGlabel(g, it, isHi(it) ? COL.hi : COL.glabel, LW(isHi(it) ? 0.3 : 0.1524));
    else if (it.t === 'dot') { g.beginPath(); g.arc(it.p[0], it.p[1], 0.46, 0, 7); g.fillStyle = isHi(it) ? COL.hi : COL.wire; g.fill(); }
  }
  // destaque de rede: brilho pulsante sobre os itens da rede
  if (hiOn) {
    g.save(); g.globalAlpha = o.netA * (0.35 + 0.2 * Math.sin((o.t || 0) * 6));
    g.strokeStyle = COL.hi; g.lineWidth = px * 9; g.lineCap = 'round';
    for (const it of S.items) if (isHi(it) && (it.t === 'wire' || it.t === 'pin')) { path(g, it.pts); g.stroke(); }
    g.restore();
  }
}

// posicao do rotulo global (para o cursor clicar)
export function glabelPos(name, side) {
  const all = S.items.filter(i => i.t === 'glabel' && i.txt === name);
  const it = side === 'left' ? all.reduce((a, b) => (b.p[0] < a.p[0] ? b : a)) : all.reduce((a, b) => (b.p[0] > a.p[0] ? b : a));
  const dir = Math.round(it.rot) === 180 ? -1 : 1;
  return [it.p[0] + dir * 4.5, it.p[1]];
}
