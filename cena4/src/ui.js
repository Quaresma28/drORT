// Painel web (esquerda), rotulos (em cima do drone) e grafico (embaixo), desenhados num canvas 2D por quadro.
// Pensado em 1920x1080 e escalado. Uma familia de fonte (Inter) e tres cores: claro, ambar e o roxo do drORT.
import { TESTS, RANGE, SIM_T, TH0, DIST_T, RUNS, SAMPLE_HZ, smooth } from './timeline.js';

export const LAYOUT = { panelW: 640, splitY: 640 };     // painel | drone em cima, grafico embaixo
const INK = (a) => `rgba(236,234,242,${a})`;
const AMBER = (a) => `rgba(243,164,66,${a})`;
const PURPLE = (a) => `rgba(132,92,214,${a})`;
const BG = '#0e0b14';
const F = (w, px) => `${w} ${px}px Inter, "Segoe UI", sans-serif`;
const num = (v, d) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d).replace('.', ',');
const sgn = (v, d) => (v > 0.05 ? '+' : '') + num(Math.abs(v) < 0.05 ? 0 : v, d);

export function makeUI(canvas) {
  const g = canvas.getContext('2d');
  return function draw(st, fade) {
    const sc = canvas.width / 1920;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(sc, 0, 0, sc, 0, 0);
    const { panelW: PW, splitY: SY } = LAYOUT;

    // fundos e divisoes (linhas finas)
    g.fillStyle = BG; g.fillRect(0, 0, PW, 1080); g.fillRect(PW, SY, 1920 - PW, 1080 - SY);
    g.fillStyle = INK(0.16); g.fillRect(PW, 0, 1, 1080); g.fillRect(PW, SY, 1920 - PW, 1);

    // sombra suave no alto da area do drone, so para o texto ler bem sobre o ceu (sem caixa)
    const sh = g.createLinearGradient(0, 0, 0, 230);
    sh.addColorStop(0, 'rgba(8,6,12,0.55)'); sh.addColorStop(1, 'rgba(8,6,12,0)');
    g.fillStyle = sh; g.fillRect(PW + 1, 0, 1920 - PW, 230);

    panel(g, st);
    graph(g, st);
    labels(g, st);

    // fade de entrada/saida nas areas do painel e do grafico (a parte 3D tem o fade proprio)
    if (fade < 1) {
      g.fillStyle = `rgba(0,0,0,${1 - fade})`;
      g.fillRect(0, 0, PW + 1, 1080); g.fillRect(PW, SY, 1920 - PW, 1080 - SY);
    }
  };
}

function hline(g, y, x0 = 64, x1 = 576) { g.fillStyle = INK(0.12); g.fillRect(x0, y, x1 - x0, 1); }

function panel(g, st) {
  const a = st.intro;
  g.textBaseline = 'alphabetic';
  // cabecalho como o painel do drORT
  g.strokeStyle = PURPLE(0.95 * a); g.lineWidth = 3;
  g.beginPath(); g.arc(84, 80, 17, 0, Math.PI * 2); g.stroke();
  g.fillStyle = PURPLE(0.5 * a); g.beginPath(); g.arc(84, 80, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = INK(a); g.font = F(600, 34); g.textAlign = 'left'; g.fillText('drORT', 116, 92);
  g.fillStyle = INK(0.55 * a); g.font = F(400, 18); g.fillText('Bancada de estabilização', 116, 120);
  hline(g, 162);

  g.fillStyle = INK(0.55 * a); g.font = F(500, 19); g.fillText('Ganhos do PID · eixo roll', 64, 212);
  const rows = [['kp', 'Kp', 1], ['ki', 'Ki', 1], ['kd', 'Kd', 2]];
  rows.forEach(([key, name, dec], i) => {
    const y = 278 + i * 112, v = st.gains[key], mv = st.moving[key];
    const [lo, hi] = RANGE[key];
    const f = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    g.font = F(600, 30); g.textAlign = 'left';
    g.fillStyle = INK(a); g.fillText(name, 64, y);
    g.textAlign = 'right'; g.font = F(500, 30);
    g.fillStyle = mix(INK, AMBER, mv, a); g.fillText(num(v, dec), 576, y);
    const ty = y + 32, x0 = 64, x1 = 576, kx = x0 + (x1 - x0) * f;
    g.fillStyle = INK(0.14 * a); g.fillRect(x0, ty - 1.5, x1 - x0, 3);
    g.fillStyle = mv > 0.01 ? mixRaw(PURPLE, AMBER, mv, 0.9 * a) : PURPLE(0.9 * a);
    g.fillRect(x0, ty - 1.5, kx - x0, 3);
    g.fillStyle = BG; g.beginPath(); g.arc(kx, ty, 11, 0, Math.PI * 2); g.fill();
    g.lineWidth = 3; g.strokeStyle = mv > 0.01 ? mixRaw(INK, AMBER, mv, a) : INK(0.8 * a);
    g.beginPath(); g.arc(kx, ty, 10, 0, Math.PI * 2); g.stroke();
    g.font = F(400, 14); g.fillStyle = INK(0.35 * a);
    g.textAlign = 'left'; g.fillText(num(lo, 0), x0, ty + 30);
    g.textAlign = 'right'; g.fillText(num(hi, 0), x1, ty + 30);
  });
  if (st.outro > 0.01) {
    g.font = F(500, 16); g.fillStyle = AMBER(0.95 * st.outro); g.textAlign = 'right';
    g.fillText('ganhos selecionados', 576, 212);
  }
  hline(g, 612);

  g.textAlign = 'left'; g.fillStyle = INK(0.55 * a); g.font = F(500, 19); g.fillText('Atitude em tempo real', 64, 662);
  g.fillStyle = INK(0.7 * a); g.font = F(500, 24); g.fillText('Roll', 64, 732);
  g.textAlign = 'right'; g.fillStyle = INK(a); g.font = F(500, 54); g.fillText(sgn(st.th, 1) + '°', 576, 736);
  g.textAlign = 'left'; g.fillStyle = INK(0.55 * a); g.font = F(400, 19); g.fillText('Perturbação constante', 64, 800);
  g.textAlign = 'right'; g.font = F(500, 19);
  g.fillStyle = st.distOn ? AMBER(a) : INK(0.55 * a); g.fillText(st.distOn ? 'ligada' : 'desligada', 576, 800);
  hline(g, 852);
  g.textAlign = 'left'; g.fillStyle = INK(0.55 * a); g.font = F(400, 19); g.fillText('Teste', 64, 900);
  g.textAlign = 'right'; g.fillStyle = INK(0.85 * a); g.font = F(500, 19);
  g.fillText(st.labelA > 0.01 || st.test > 0 ? `${st.test + 1} de ${TESTS.length}` : '—', 576, 900);
  g.textAlign = 'left'; g.fillStyle = INK(0.55 * a); g.font = F(400, 19); g.fillText('Desvio inicial', 64, 940);
  g.textAlign = 'right'; g.fillStyle = INK(0.85 * a); g.font = F(500, 19); g.fillText(`${TH0}°`, 576, 940);
  g.textAlign = 'left'; g.fillStyle = INK(0.4 * a); g.font = F(400, 16);
  g.fillText('valores ilustrativos da simulação', 64, 1030);
}

// cor que vai de A para B
function mixRaw(A, B, f, a) {
  const pa = A(1).match(/[\d.]+/g).map(Number), pb = B(1).match(/[\d.]+/g).map(Number);
  const c = [0, 1, 2].map(i => Math.round(pa[i] + (pb[i] - pa[i]) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
const mix = (A, B, f, a) => mixRaw(A, B, f, a);

// ------------------------------------------------------------ grafico
const GX0 = 760, GX1 = 1850, GY0 = 702, GY1 = 1004, YMIN = -15, YMAX = 22;
const gx = t => GX0 + (GX1 - GX0) * t / SIM_T;
const gy = v => GY1 - (GY1 - GY0) * (v - YMIN) / (YMAX - YMIN);

function curve(g, k, upTo) {
  const th = RUNS[k].th, n = Math.min(th.length - 1, Math.floor(upTo * SAMPLE_HZ));
  const step = 4;
  g.beginPath();
  for (let i = 0; i <= n; i += step) {
    const v = Math.max(YMIN - 2, Math.min(YMAX + 2, th[i]));
    if (i === 0) g.moveTo(gx(i / SAMPLE_HZ), gy(v)); else g.lineTo(gx(i / SAMPLE_HZ), gy(v));
  }
  const vEnd = Math.max(YMIN - 2, Math.min(YMAX + 2, th[n]));
  g.lineTo(gx(n / SAMPLE_HZ), gy(vEnd));
  g.stroke();
  return [gx(n / SAMPLE_HZ), gy(vEnd)];
}

function graph(g, st) {
  const a = st.intro;
  g.save();
  // eixos e grade
  g.textBaseline = 'middle';
  g.font = F(400, 15); g.textAlign = 'right';
  for (const v of [-10, 10, 20]) {
    g.fillStyle = INK(0.07 * a); g.fillRect(GX0, gy(v), GX1 - GX0, 1);
    g.fillStyle = INK(0.45 * a); g.fillText(`${num(v, 0)}°`, GX0 - 12, gy(v));
  }
  g.fillStyle = INK(0.8 * a); g.fillRect(GX0, gy(0) - 1, GX1 - GX0, 2);
  g.fillStyle = INK(0.9 * a); g.font = F(500, 15); g.fillText('0° alvo', GX0 - 12, gy(0));
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = F(400, 15);
  for (let s = 0; s <= SIM_T; s++) {
    g.fillStyle = INK(0.12 * a); g.fillRect(gx(s), GY1 + 2, 1, 6);
    g.fillStyle = INK(0.45 * a); g.fillText(String(s), gx(s), GY1 + 28);
  }
  g.textAlign = 'left'; g.fillStyle = INK(0.55 * a); g.font = F(500, 17);
  g.fillText('Ângulo de roll (°)', GX0 - 70, 676);
  g.textAlign = 'right'; g.fillText('tempo do teste (s)', GX1, 1060);
  g.textAlign = 'left'; g.fillStyle = INK(0.4 * a); g.font = F(400, 15);
  g.fillText('valores ilustrativos da simulação', GX0 - 70, 1060);

  // marca discreta do inicio da perturbacao constante
  if (st.distMark > 0.01) {
    const x = gx(DIST_T);
    g.strokeStyle = INK(0.4 * st.distMark); g.lineWidth = 1.5; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(x, GY0 - 6); g.lineTo(x, GY1); g.stroke(); g.setLineDash([]);
    g.fillStyle = INK(0.6 * st.distMark); g.font = F(400, 15); g.textAlign = 'left';
    g.fillText('perturbação constante', x + 10, GY0 + 4);
  }

  // curvas: anteriores esmaecidas, atual em ambar desenhada em tempo real
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.rect(GX0 - 2, GY0 - 14, GX1 - GX0 + 14, GY1 - GY0 + 18); g.clip();
  for (let k = 0; k < st.test; k++) {
    const last = k === st.test - 1;
    const f = last ? st.curveFade : 1;
    g.lineWidth = 3 - f;
    g.strokeStyle = last && f < 1 ? mixRaw(AMBER, INK, f, 0.95 - 0.73 * f) : INK(0.22);
    curve(g, k, SIM_T);
  }
  if (st.tau >= 0 && st.k >= 0) {
    g.lineWidth = 3; g.strokeStyle = AMBER(0.98);
    const [x, y] = curve(g, st.k, st.tau);
    g.fillStyle = AMBER(1); g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

// ------------------------------------------------------------ rotulos em cima do drone
function labels(g, st) {
  const X = LAYOUT.panelW + 64;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const T = TESTS[st.test];
  const keep = 1 - st.outro;
  if (st.labelA > 0.01) {
    g.fillStyle = INK(st.labelA * keep); g.font = F(500, 42); g.fillText(T.label, X, 92);
  }
  if (st.lineA > 0.01) {
    g.fillStyle = INK(0.78 * st.lineA * keep); g.font = F(400, 26); g.fillText(T.line, X, 136);
  }
  if (st.outro > 0.01) {
    const o = st.outro, fin = TESTS[TESTS.length - 1];
    g.fillStyle = INK(o); g.font = F(500, 42);
    g.fillText(`Kp ${num(fin.kp, 1)} · Ki ${num(fin.ki, 1)} · Kd ${num(fin.kd, 2)}`, X, 92);
    g.fillStyle = INK(0.82 * o); g.font = F(400, 26);
    g.fillText('Esses três ganhos juntos estabilizam o drone nesta simulação.', X, 136);
    g.fillStyle = INK(0.55 * o); g.font = F(400, 20);
    g.fillText('Valores ilustrativos: os ganhos reais do drORT serão definidos nos ensaios na gimbal.', X, 172);
  }
}
