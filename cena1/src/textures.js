// Texturas desenhadas em canvas (serigrafia, marcacoes de componentes, etiqueta da bateria).
// Tudo procedural: nenhum arquivo de imagem externo.
import * as THREE from 'three';

const FONT = 'Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
const PX_PER_MM = 40;

function canvasTex(wMM, hMM, draw, { srgb = true, pxmm = PX_PER_MM } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.round(wMM * pxmm);
  c.height = Math.round(hMM * pxmm);
  const g = c.getContext('2d');
  g.scale(pxmm, pxmm); // desenha em milimetros
  draw(g, wMM, hMM);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function text(g, s, x, y, size, { align = 'center', weight = 'bold', color = '#fff', rot = 0, font = FONT } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(s, 0, 0);
  g.restore();
}

// ---------- ESP32 mini (placa azul) : face de cima ----------
// coordenadas do canvas = (x local + 15.24, z local + 19.05) em mm
export function espTopTexture() {
  return canvasTex(30.48, 36.83, (g, w, h) => {
    g.fillStyle = '#1d56b3';
    g.fillRect(0, 0, w, h);
    // leve variacao de brilho da mascara
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, 'rgba(255,255,255,0.05)');
    grd.addColorStop(1, 'rgba(0,0,0,0.08)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    // trilhas sutis
    g.strokeStyle = 'rgba(120,170,255,0.22)';
    g.lineWidth = 0.25;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.moveTo(5 + i * 0.6, 27 + i * 0.5);
      g.lineTo(10 + i * 0.6, 29 + i * 0.5);
      g.lineTo(10 + i * 0.6, 34);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(20 + i * 0.6, 26.5);
      g.lineTo(22 + i * 0.6, 30);
      g.lineTo(22 + i * 0.6, 33);
      g.stroke();
    }
    // serigrafia
    text(g, 'RST', 3.2, 33.6, 1.3);
    text(g, 'MINI32', 15.2, 26.6, 1.5);
    text(g, 'V1.0.0', 15.2, 28.3, 1.2, { weight: 'normal' });
    text(g, 'IO', 26.6, 30.2, 1.0);
    text(g, 'ON', 26.6, 33.6, 1.0, { rot: Math.PI });
    g.strokeStyle = '#fff';
    g.lineWidth = 0.15;
    g.strokeRect(1.2, 31.6, 4.0, 3.9);
  });
}

// ---------- Blindagem do modulo WROOM ----------
export function wroomCanTexture() {
  return canvasTex(17.2, 18.6, (g, w, h) => {
    g.fillStyle = '#c9ccd0';
    g.fillRect(0, 0, w, h);
    const col = '#2b2d31';
    text(g, 'ESP-32', w / 2, 4.2, 2.6, { color: col });
    text(g, 'CE', w / 2 - 1.5, 8.0, 2.2, { color: col, weight: 'bold' });
    g.strokeStyle = col;
    g.lineWidth = 0.18;
    g.strokeRect(w / 2 + 1.0, 7.1, 1.8, 1.8);
    text(g, 'R', w / 2 + 1.9, 8.0, 1.3, { color: col });
    text(g, 'FCC ID:2A53N-ESP32', w / 2, 11.0, 1.05, { color: col, weight: 'normal' });
    text(g, '211-161007', w / 2, 12.6, 0.9, { color: col, weight: 'normal' });
    g.fillStyle = '#2b2d31';
    g.beginPath();
    g.arc(w - 2.2, h - 2.4, 0.45, 0, Math.PI * 2);
    g.fill();
  }, { pxmm: 60 });
}

// ---------- Antena do modulo (trilha dourada em zigue-zague) ----------
export function antennaTexture() {
  return canvasTex(18, 6.2, (g, w, h) => {
    g.fillStyle = '#10223f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b88a3c';
    g.lineWidth = 0.45;
    g.beginPath();
    let x = 1.5;
    g.moveTo(x, h - 0.6);
    g.lineTo(x, 1.0);
    for (let i = 0; i < 6; i++) {
      g.lineTo(x + 1.2, 1.0);
      g.lineTo(x + 1.2, h - 1.6);
      g.lineTo(x + 2.4, h - 1.6);
      g.lineTo(x + 2.4, 1.0);
      x += 2.4;
    }
    g.stroke();
  });
}

// ---------- MPU-6050 (GY-521) : face de cima ----------
// canvas = (x local + 7.62, z local + 10.16)
export function mpuTopTexture() {
  return canvasTex(15.24, 20.32, (g, w, h) => {
    g.fillStyle = '#1b4fa8';
    g.fillRect(0, 0, w, h);
    const labels = ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'];
    labels.forEach((s, i) => text(g, s, 2.8, 1.25 + i * 2.54, 1.25, { align: 'left' }));
    text(g, 'ITG/MPU', 13.6, 9.0, 1.15, { rot: -Math.PI / 2 });
    text(g, 'GY-521', 9.6, 18.4, 0.9, { weight: 'normal' });
    g.strokeStyle = '#fff';
    g.lineWidth = 0.12;
    // eixos X / Y desenhados como na placa real
    g.beginPath();
    g.moveTo(8.0, 17.0); g.lineTo(11.0, 17.0);
    g.moveTo(8.0, 17.0); g.lineTo(8.0, 14.5);
    g.stroke();
    text(g, 'X', 11.6, 17.0, 0.9);
    text(g, 'Y', 8.0, 13.9, 0.9);
  });
}

// ---------- Regulador XL63020 (placa preta) ----------
export function regTopTexture() {
  return canvasTex(10.4, 7.9, (g, w, h) => {
    g.fillStyle = '#121212';
    g.fillRect(0, 0, w, h);
    text(g, '−', 1.4, h / 2, 1.6);
    text(g, '+', w - 1.5, h / 2 - 1.3, 1.4);
    text(g, '+', w - 1.5, h / 2 + 1.5, 1.4);
  });
}

// ---------- Marcacao de topo de CI (texto cinza sobre preto) ----------
export function markingTexture(lines, wMM, hMM, { bg = '#141414', color = '#8d8d8d', size = 0.9 } = {}) {
  return canvasTex(wMM, hMM, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const n = lines.length;
    lines.forEach((s, i) => text(g, s, w / 2, h / 2 + (i - (n - 1) / 2) * size * 1.25, size, { color, weight: 'bold' }));
  }, { pxmm: 80 });
}

// ---------- Etiqueta da bateria 903052 (face grande) ----------
export function batteryLabelTexture() {
  return canvasTex(52, 30, (g, w, h) => {
    g.fillStyle = '#f4f4f2';
    g.fillRect(0, 0, w, h);
    // faixa preta com a especificacao
    g.fillStyle = '#121212';
    g.fillRect(0, 1.6, w, 5.4);
    text(g, '3.7v 2000mAh LiPo 25c 903052', w / 2, 4.3, 3.4, { color: '#fff' });
    // selo 1S
    g.fillStyle = '#1f6fd1';
    g.beginPath(); g.arc(4.2, 11.0, 2.0, 0, Math.PI * 2); g.fill();
    text(g, '1S', 4.2, 11.05, 1.7, { color: '#fff' });
    // codigo de barras
    let x = 8.5;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#111';
    while (x < 44) {
      const bw = 0.25 + Math.floor(rnd() * 3) * 0.25;
      g.fillRect(x, 8.6, bw, 8.4);
      x += bw + 0.25 + Math.floor(rnd() * 2) * 0.25;
    }
    text(g, '7     906855     748339', w / 2, 19.0, 2.1, { color: '#111', weight: 'normal' });
    // faixa vermelha
    g.fillStyle = '#c4161c';
    g.fillRect(0, 21.2, w, 4.2);
    text(g, 'Li-Po  1S  3.7V', w / 2, 23.3, 2.0, { color: '#fff' });
    text(g, '2000 mAh  ·  25C', w / 2, 27.6, 1.5, { color: '#222', weight: 'normal' });
  }, { pxmm: 30 });
}

export function plainLabelTexture(wMM, hMM, lines = []) {
  return canvasTex(wMM, hMM, (g, w, h) => {
    g.fillStyle = '#f2f2f0';
    g.fillRect(0, 0, w, h);
    lines.forEach((s, i) => text(g, s, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 2.2, 1.6, { color: '#333', weight: 'normal' }));
  }, { pxmm: 30 });
}

// Textura de "felpa" para o velcro (ruido)
export function fuzzTexture() {
  return canvasTex(16, 16, (g, w, h) => {
    g.fillStyle = '#161616';
    g.fillRect(0, 0, w, h);
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2500; i++) {
      const v = 20 + Math.floor(rnd() * 40);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(rnd() * w, rnd() * h, 0.15, 0.15);
    }
  }, { pxmm: 16 });
}
