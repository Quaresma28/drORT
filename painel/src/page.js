// Painel web real do drORT ("Bancada de estabilizacao"), recriado em vetor a partir do print (886 x 685).
// Coordenadas e textos seguem o print; os valores ao vivo saem de live.js (ilustrativos).
import { physAt, FIELD, BTN, DEFAULT, f32, wob } from './live.js';

export const PAGE_W = 886, PAGE_H = 685;
const C = {
  page: '#17121f', card: '#21192b', inner: '#181220', input: '#110d17', row: '#2a2236',
  text: '#ece6f4', muted: '#bdb3cb', dim: '#8d829c', line: 'rgba(255,255,255,0.075)', border: 'rgba(255,255,255,0.055)',
  btn: '#2a2135', btnText: '#7f7491', green: '#6c8150', greenText: '#15170e', red: '#3a2430', redText: '#7d5a67',
  lime: '#afd763', yellow: '#d3ad70', purple: '#b48cf0', limeDim: 'rgba(175,215,99,0.55)',
};
const FONT = 'Inter, "Segoe UI", sans-serif';
let g;
const font = (s, w = 400) => { g.font = `${w} ${s}px ${FONT}`; };
function T(str, x, y, { s = 6.3, w = 400, c = C.text, a = 'left' } = {}) {
  font(s, w); g.fillStyle = c; g.textAlign = a; g.textBaseline = 'alphabetic'; g.fillText(str, x, y);
}
function rr(x0, y0, x1, y1, r, fill, stroke, lw = 0.6) {
  g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
const hl = (x0, x1, y) => { g.fillStyle = C.line; g.fillRect(x0, y, x1 - x0, 0.5); };
function card(x0, y0, x1, y1, title, right) {
  rr(x0, y0, x1, y1, 6, C.card, C.border);
  T(title, x0 + 8.5, y0 + 17, { s: 7.6, w: 600 });
  if (right) T(right, x1 - 8.5, y0 + 17, { s: 5.9, c: C.muted, a: 'right' });
}
function button(x0, y0, x1, y1, label, kind = 'dis', press = 0) {
  const sty = {
    dis: [C.btn, null, C.btnText, 400], green: [C.green, null, C.greenText, 600], red: [C.red, null, C.redText, 400],
    lime: ['#181220', C.lime, C.lime, 600],
  }[kind];
  rr(x0, y0, x1, y1, 3.5, sty[0], sty[1], 0.8);
  if (press > 0) rr(x0, y0, x1, y1, 3.5, `rgba(0,0,0,${0.28 * press})`);
  T(label, (x0 + x1) / 2, (y0 + y1) / 2 + 2.3, { s: 6.4, w: sty[3], c: sty[2], a: 'center' });
}
function input(x0, y0, x1, y1, text, { align = 'left', focus = false, select = false, caret = false, s = 6.6, c = C.text } = {}) {
  rr(x0, y0, x1, y1, 2.5, C.input, focus ? C.lime : C.border, focus ? 0.9 : 0.6);
  font(s, 400);
  const tw = g.measureText(text).width;
  const tx = align === 'right' ? x1 - 4 : x0 + 4, ty = (y0 + y1) / 2 + 2.4;
  if (select) { g.fillStyle = 'rgba(70,110,230,0.75)'; const sx = align === 'right' ? tx - tw : tx; g.fillRect(sx - 0.5, ty - 6.2, tw + 1, 8); }
  T(text, tx, ty, { s, c, a: align });
  if (caret) { g.fillStyle = C.text; g.fillRect(align === 'right' ? tx + 0.6 : tx + tw + 0.6, ty - 6, 0.6, 7.5); }
}
// desenho de lado do drone (como no painel): barra com dois motores, inclinada
function sideDrone(cx, cy, ang, col) {
  g.save(); g.translate(cx, cy); g.rotate(-ang * Math.PI / 180);
  g.strokeStyle = col; g.lineWidth = 1.3; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-22, 0); g.lineTo(22, 0); g.stroke();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 20, 0); g.lineTo(s * 20, -3.5); g.moveTo(s * 15, -3.5); g.lineTo(s * 25, -3.5); g.stroke(); }
  g.fillStyle = '#5a3d8f'; g.strokeStyle = col; g.lineWidth = 0.9;
  g.beginPath(); g.roundRect(-6, -2.4, 12, 4.8, 1); g.fill(); g.stroke();
  g.restore();
}

const fmt = (v, d) => v.toFixed(d);

export function drawPage(ctx, st, t) {
  g = ctx;
  const ph = physAt(t);
  const roll = ph.th;
  const pitch = 0.15 * Math.sin(t * 0.9) + 0.08 * Math.sin(t * 2.3);
  const yaw = 16.1 + 0.4 * Math.sin(t * 0.21);

  // pagina e cabecalho
  g.fillStyle = C.page; g.fillRect(0, 0, PAGE_W, PAGE_H);
  const hg = g.createLinearGradient(0, 0, PAGE_W, 0);
  hg.addColorStop(0, '#2b1d3d'); hg.addColorStop(0.45, '#1a1424'); hg.addColorStop(1, '#17121f');
  g.fillStyle = hg; g.fillRect(0, 0, PAGE_W, 42);
  g.fillStyle = '#2b2236'; g.fillRect(0, 42, PAGE_W, 1);
  rr(5, 5, 28, 28, 4, '#100c17');
  const lg = g.createLinearGradient(10, 10, 22, 22); lg.addColorStop(0, '#b48cf0'); lg.addColorStop(1, C.lime);
  g.strokeStyle = lg; g.lineWidth = 1.6; g.beginPath(); g.arc(16.5, 16.5, 6.2, 0, Math.PI * 2); g.stroke();
  T('drORT', 36, 20, { s: 12.5, w: 700 });
  T('Bancada de estabilização', 36, 30, { s: 5.8, c: C.muted });
  rr(811, 11, 879, 26, 7.5, 'rgba(175,215,99,0.06)', C.limeDim, 0.7);
  T('Telemetria ao vivo', 845, 21, { s: 5.7, c: C.lime, a: 'center' });

  // ---------------------------------------------------------- coluna 1: atitude
  card(5, 50, 292, 428, 'Atitude em tempo real', 'Últimos 20 s');
  const stat = (x0, x1, label, val, col) => {
    rr(x0, 75, x1, 116, 2.5, C.inner);
    g.fillStyle = col; g.fillRect(x0, 114.6, x1 - x0, 1.4);
    T(label, x0 + 5, 88, { s: 5.6, c: C.muted });
    T(val, x0 + 5, 106, { s: 12, w: 500, c: col });
  };
  stat(13, 101, 'Roll', `${fmt(roll, 2)}°`, C.lime);
  stat(105, 193, 'Pitch · + nariz para cima', `${fmt(pitch, 2)}°`, C.yellow);
  stat(196, 284, 'Yaw relativo', `${fmt(yaw, 2)}°`, C.purple);
  // grafico dos ultimos 20 s
  const cy = v => 165 - v * 2;
  for (const v of [20, 10, 0, -10, -20]) { hl(30, 281, cy(v)); T(`${v}°`, 14, cy(v) + 2, { s: 4.6, c: C.dim }); }
  T('-20 s', 30, 213, { s: 4.6, c: C.dim }); T('agora', 281, 213, { s: 4.6, c: C.dim, a: 'right' });
  const series = (fn, col) => {
    g.strokeStyle = col; g.lineWidth = 0.8; g.beginPath();
    for (let i = 0; i <= 160; i++) {
      const tt = t - 20 + 20 * i / 160; if (tt < 0) continue;
      const x = 30 + 251 * i / 160, y = cy(Math.max(-22, Math.min(22, fn(tt))));
      if (i === 0 || tt - 20 / 160 < 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  };
  g.save(); g.beginPath(); g.rect(30, 118, 251, 92); g.clip();
  series(tt => 16.1 + 0.4 * Math.sin(tt * 0.21), C.purple);
  series(tt => 0.15 * Math.sin(tt * 0.9) + 0.08 * Math.sin(tt * 2.3), C.yellow);
  series(tt => physAt(tt).th, C.lime);
  g.restore();
  T(`Inclinação total ${fmt(Math.hypot(roll, pitch), 2)}° · Taxa de yaw ${fmt(0.4 * 0.21 * Math.cos(t * 0.21), 2)} °/s.`, 13, 223, { s: 5.6, c: C.muted });
  T('Aceleração vertical estimada 0.03 m/s²', 13, 232.5, { s: 5.6, c: C.muted });
  T(`Taxa alvo / medida (°/s) · Roll ${fmt(ph.wt, 1)} / ${fmt(ph.w, 1)} · Pitch ${fmt(-0.1, 1)} / ${fmt(0.0, 1)}`, 13, 242, { s: 5.6, c: C.muted });
  T('Comparação dos filtros', 13, 260, { s: 7.6, w: 600 }); T('Mahony ativo', 284, 260, { s: 5.9, c: C.muted, a: 'right' });
  T('Filtro', 16, 278, { s: 5.8, c: C.muted }); T('Roll', 161, 278, { s: 5.8, c: C.muted, a: 'right' });
  T('Pitch', 184, 278, { s: 5.8, c: C.muted }); T('Yaw relativo', 282, 278, { s: 5.8, c: C.muted, a: 'right' });
  hl(13, 284, 282);
  T('Mahony · 6 eixos', 16, 294, { s: 5.8 }); T(`${fmt(roll, 2)}°`, 161, 294, { s: 5.8, a: 'right' });
  T(`${fmt(pitch, 2)}°`, 184, 294, { s: 5.8 }); T(`${fmt(yaw, 2)}°`, 282, 294, { s: 5.8, a: 'right' });
  hl(13, 284, 298);
  T('Complementar', 16, 309, { s: 5.8 }); T(`${fmt(roll + 0.31, 2)}°`, 161, 309, { s: 5.8, a: 'right' });
  T(`${fmt(pitch + 0.7, 2)}°`, 184, 309, { s: 5.8 }); T(`${fmt(yaw + 20.8, 2)}°`, 282, 309, { s: 5.8, a: 'right' });
  hl(13, 284, 313);
  button(13, 320, 147, 338, 'Usar Mahony'); button(151, 320, 284, 338, 'Usar complementar');
  T('Kp do Mahony', 13, 352, { s: 6, w: 500 }); T('Alpha do complementar', 151, 352, { s: 6, w: 500 });
  input(13, 356, 147, 373, '2'); input(151, 356, 284, 373, '0.995000005');
  T('Kp menor e alpha maior reduzem o peso do acelerômetro na faixa usual. Aplicar salva os', 13, 383, { s: 5.6, c: C.muted });
  T('ajustes na flash.', 13, 392, { s: 5.6, c: C.muted });
  button(13, 401, 284, 420, 'Aplicar ajustes dos filtros');

  card(5, 437, 292, 566, 'Leituras da IMU', 'MPU6500');
  // leituras atualizam ~8 vezes por segundo, como no painel real
  const tq = Math.floor(t * 8) / 8;
  const cnt = [714 + Math.round(9 * wob(tq, 1)), -150 + Math.round(8 * wob(tq, 2)), 17316 + Math.round(14 * wob(tq, 3))];
  const gx = physAt(tq).w;
  const imu = [['Sensor', 'X', 'Y', 'Z'], ['Acel. / contagens', ...cnt.map(String)], ['Acel. / g', ...cnt.map(c => fmt(c / 16384, 2))],
    ['Acel. corrigida / g', ...cnt.map((c, i) => fmt(c / 16384 + [0.0, 0.0, -0.003][i], 3))],
    ['Giro / contagens', String(Math.round(gx * 16.4)), String(Math.round(16.4 * 0.3 * wob(tq, 5))), String(Math.round(3 + 2 * wob(tq, 6)))],
    ['Giro / °/s', fmt(gx, 2), fmt(0.3 * wob(tq, 5), 2), fmt(0.02 + 0.1 * wob(tq, 6), 2)]];
  imu.forEach((r, i) => {
    const y = 472 + i * 15.8, c = i === 0 ? C.muted : C.text;
    T(r[0], 16, y, { s: 5.8, c }); T(r[1], 182, y, { s: 5.8, c, a: 'right' }); T(r[2], 233, y, { s: 5.8, c, a: 'right' }); T(r[3], 282, y, { s: 5.8, c, a: 'right' });
    hl(13, 284, y + 4.5);
  });

  card(5, 573, 292, 682, 'Loop de controle', 'Controle 1 / Web 0');
  [['Taxa da IMU', '200 Hz'], ['Intervalo atual', `${fmt(5.0 + 0.03 * Math.abs(wob(tq, 7)), 2)} ms`], ['Pior intervalo', '5.07 ms'], ['Pior execução', '1.90 ms'], ['Ciclos perdidos', '8'], ['Falhas de leitura', '0']]
    .forEach(([l, v], i) => { const x = 13 + (i % 3) * 92, y = 606 + Math.floor(i / 3) * 24; T(l, x, y, { s: 5.6, c: C.muted }); T(v, x, y + 10, { s: 6.4, w: 700 }); });
  T('Máximos na última janela de atualização. Alvo do controle: 200 Hz.', 13, 656, { s: 5.6, c: C.muted });
  T(`Última inicialização · Energizacao · ligado há ${Math.floor((144 + t) / 60)} min ${String(Math.floor((144 + t) % 60)).padStart(2, '0')} s`, 13, 671, { s: 5.6, c: C.muted });

  // ---------------------------------------------------------- coluna 2: motores
  const cur = st.cursor, pressOn = (k) => (cur.pressTarget === k ? cur.press : 0);
  card(299, 50, 587, 518, 'Motores');
  rr(517, 60, 578, 76, 8, C.inner, C.border); T('Aguardando PS4', 547.5, 70.5, { s: 5.6, c: C.muted, a: 'center' });
  button(308, 86, 578, 104, 'Parear com PS4');
  T('Desarme e pareie para liberar os comandos.', 308, 116, { s: 5.6, c: C.muted });
  button(308, 124, 441, 143, 'Voo gimbal', 'lime'); button(445, 124, 578, 143, 'Voo livre');
  button(308, 148, 395, 167, 'Roll · Ligado', 'lime'); button(399, 148, 487, 167, 'Pitch · Ligado', 'lime'); button(490, 148, 578, 167, 'Yaw · Ligado', 'lime');
  button(BTN.ret[0], BTN.ret[1], BTN.ret[2], BTN.ret[3], 'Iniciar retorno a 0°', 'green', pressOn('ret'));
  button(445, 172, 578, 191, 'Desativar', 'red');
  T('Com throttle zerado, X arma e R1 inicia o pilotado. Círculo corta. O voo livre aceita', 308, 202, { s: 5.6, c: C.muted });
  T('referência temporária. Na gimbal, Quadrado inicia o retorno a 0°.', 308, 211.5, { s: 5.6, c: C.muted });
  button(308, 220, 578, 239, 'Pulso de referência · 1,4 s');
  button(308, 244, 578, 263, 'Testar modo pilotado');
  button(308, 268, 441, 287, 'Taxa · roll + / pitch −'); button(445, 268, 578, 287, 'Taxa · roll − / pitch +');
  T('O stick esquerdo regula o throttle. No Voo livre, soltar o stick ativa a compensação de', 308, 298, { s: 5.6, c: C.muted });
  T('aceleração vertical sobre a base pedida. L1 + X seleciona voo livre no PS4.', 308, 307.5, { s: 5.6, c: C.muted });
  T('↑ Frente do drone · Base 0.0 · Teto 200/255', 443, 323, { s: 5.6, c: C.muted, a: 'center' });
  // motores: o lado que precisa subir recebe mais (mesma simulacao das helices)
  const on = ph.k >= 0 || t > 0 ? 1 : 0;
  const diff = Math.max(-60, Math.min(60, ph.m * 0.9));
  const base = 150 * on;
  const mval = { M4: base + diff, M1: base + diff, M3: base - diff, M2: base - diff };   // M4/M1 = esquerda
  const mbox = (x0, y0, name, key) => {
    rr(x0, y0, x0 + 123, y0 + 30, 3, C.inner, C.border);
    T(name, x0 + 4.5, y0 + 10.5, { s: 5.6, c: C.muted });
    T(fmt(mval[key], 1), x0 + 4.5, y0 + 20.5, { s: 6.4, w: 700 });
    rr(x0 + 4.5, y0 + 24.5, x0 + 118.5, y0 + 26.3, 1, '#3d3150');
    rr(x0 + 4.5, y0 + 24.5, x0 + 4.5 + 114 * Math.max(0, Math.min(1, mval[key] / 255)), y0 + 26.3, 1, '#9a86c4');
  };
  mbox(308, 331, 'M4 · Frente esq.', 'M4'); mbox(455, 331, 'M3 · Frente dir.', 'M3');
  mbox(308, 368, 'M1 · Trás esq.', 'M1'); mbox(455, 368, 'M2 · Trás dir.', 'M2');
  // icone central do drone visto de cima
  g.save(); g.translate(443, 364);
  g.fillStyle = '#5a3d8f'; g.strokeStyle = '#8f6bd0'; g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(-9, -12); g.lineTo(9, -12); g.lineTo(12, -8); g.lineTo(12, 8); g.lineTo(9, 12); g.lineTo(-9, 12); g.lineTo(-12, 8); g.lineTo(-12, -8); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = C.lime; g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -6); g.moveTo(-3, -3); g.lineTo(0, -6.5); g.lineTo(3, -3); g.stroke();
  g.restore();
  T('Roll', 308, 412, { s: 7.6, w: 600 }); T('Pitch', 445, 412, { s: 7.6, w: 600 });
  sideDrone(375, 427, roll, C.lime); sideDrone(511, 427, pitch, C.yellow);
  T(`Para nivelar · ${roll >= 0 ? 'M2 e M3' : 'M1 e M4'}`, 308, 446, { s: 5.6, c: C.muted });
  T('Para nivelar · M1 e M2', 445, 446, { s: 5.6, c: C.muted });
  T('O desenho indica qual lado levantar para nivelar. O PID também pode inverter a correção', 308, 459, { s: 5.6, c: C.muted });
  T('para frear o movimento.', 308, 468.5, { s: 5.6, c: C.muted });
  T('Giroscopio recalibrado. Referencia temporaria ativa', 308, 482, { s: 5.6, c: C.muted });

  card(299, 526, 587, 594, 'Ensaio de ganhos');
  g.fillStyle = C.muted; g.fillRect(570, 539, 8, 0.8);
  T('A captura começa ao iniciar um ensaio.', 308, 557, { s: 5.6, c: C.muted });
  button(308, 566, 578, 585, 'Baixar CSV do ensaio');

  // ---------------------------------------------------------- coluna 3: ganhos
  card(594, 50, 882, 322, 'Ganhos de roll e pitch', 'Salvos na flash');
  const cols = [['Kp de ângulo', 'ka'], ['Kp de taxa', 'kr'], ['Ki de taxa', 'ki'], ['Kd de taxa', 'kd']];
  T('Eixo', 605, 84, { s: 5.6, c: C.muted });
  cols.forEach(([n, k]) => T(n, FIELD[k][2] - 1, 84, { s: 5.6, c: C.muted, a: 'right' }));
  hl(603, 873, 89);
  rr(603, 134, 873, 157, 2, C.row);
  const F = st.fields;
  const defaults = { ka: f32(DEFAULT.ka), kr: f32(DEFAULT.kr), ki: f32(DEFAULT.ki), kd: f32(DEFAULT.kd) };
  [['Roll', 0], ['Pitch', 22], ['Roll + Pitch', 44]].forEach(([name, dy], r) => {
    T(name, 605, 103.5 + dy, { s: 5.8, w: r === 2 ? 700 : 500, c: r === 2 ? C.lime : C.text });
    cols.forEach(([, k]) => {
      const [x0, y0, x1, y1] = FIELD[k];
      if (r === 0) {
        const f = F[k];
        input(x0, y0, x1, y1, f.text, { align: 'right', focus: f.focus || st.outro > 0.5, select: f.select, caret: f.caret && f.caretOn });
      } else if (r === 1) input(x0, y0 + dy, x1, y1 + dy, defaults[k], { align: 'right' });
      else {
        const same = F[k].value === DEFAULT[k] && !F[k].focus;
        input(x0, y0 + dy, x1, y1 + dy, same ? defaults[k] : 'Diferem', { align: 'right', c: same ? C.text : C.muted });
      }
    });
    if (r < 2) hl(603, 873, 111.5 + dy);
  });
  font(5.6); g.fillStyle = C.muted; g.textAlign = 'left';
  g.fillText('Edite um campo em ', 603, 169); let x = 603 + g.measureText('Edite um campo em ').width;
  font(5.6, 700); g.fillStyle = C.text; g.fillText('Roll + Pitch', x, 169); x += g.measureText('Roll + Pitch').width;
  font(5.6); g.fillStyle = C.muted; g.fillText(' para copiar esse ganho aos dois eixos. “Diferem” indica', x, 169);
  T('valores distintos.', 603, 178.5, { s: 5.6, c: C.muted });
  button(603, 188, 735, 207, 'Parear para aplicar');
  button(BTN.apply[0], BTN.apply[1], BTN.apply[2], BTN.apply[3], 'Aplicar ganhos', 'green', pressOn('apply'));
  T('Você pode editar. Conecte o PS4 para aplicar.', 603, 219, { s: 5.6, c: C.muted });
  T('Aplique com os motores desarmados. Os ganhos salvos são carregados ao ligar.', 603, 234, { s: 5.6, c: C.muted });
  hl(603, 873, 243);
  const defs = [['Kp de ângulo', ['Converte o erro de inclinação em uma velocidade angular desejada.']],
    ['Kp de taxa', ['Controla a correção proporcional à diferença entre a velocidade angular', 'desejada e a medida.']],
    ['Ki de taxa', ['Controla a correção baseada no erro de velocidade angular acumulado ao', 'longo do tempo.']],
    ['Kd de taxa', ['Amortece mudanças rápidas na velocidade angular medida.']]];
  let yy = 257;
  for (const [n, lines] of defs) {
    T(n, 603, yy, { s: 5.8, w: 700 });
    lines.forEach((l, i) => T(l, 648, yy + i * 9.5, { s: 5.6, c: C.muted }));
    yy += lines.length > 1 ? 22.5 : 13.5;
  }

  card(594, 330, 882, 615, 'Referência de nível', 'Referência temporária ativa');
  ['Salve o zero com o drone desarmado, imóvel e no chão nivelado. Esse zero vale na gimbal e',
    'após reiniciar. Triângulo recalibra apenas o giroscópio.',
    'Luz do PS4 durante a calibração: roxa ao salvar o nível, ciano ao recalibrar o giroscópio. Azul',
    'ao concluir, vermelha em caso de falha.'].forEach((l, i) => T(l, 603, 360 + i * 9.6, { s: 5.6, c: C.muted }));
  button(603, 399, 735, 418, 'Salvar nível do chão'); button(739, 399, 873, 418, 'Recalibrar giroscópio');
  button(603, 424, 873, 443, 'Capturar posição 1 de 2');
  T('Para calibrar em duas posições, apoie o drone desarmado e imóvel no chão.', 603, 451, { s: 5.6, c: C.muted });
  [['Offset X', 603, 689], ['Offset Y', 694, 780], ['Offset Z', 785, 873]].forEach(([l, x0, x1]) => {
    T(l, x0, 465, { s: 6, w: 500 }); input(x0, 469, x1, 486, '0');
  });
  T('O filtro subtrai esses offsets da linha Acel. / contagens. Depois de alterar os valores, salve', 603, 498, { s: 5.6, c: C.muted });
  T('novamente o nível do chão se quiser reutilizá-lo ao ligar.', 603, 507.5, { s: 5.6, c: C.muted });
  button(603, 516, 873, 535, 'Salvar offsets do acelerômetro');
  T('Correção de roll (°)', 603, 547, { s: 6, w: 500 }); T('Correção de pitch (°)', 739, 547, { s: 6, w: 500 });
  input(603, 551, 735, 568, '6'); input(739, 551, 873, 568, '4');
  T('O ajuste é somado ao ângulo usado pelo painel e pelo controle.', 603, 580, { s: 5.6, c: C.muted });
  button(603, 588, 873, 607, 'Salvar correções angulares');
}

// cursor do mouse (em pixels de tela)
export function drawCursor(ctx, x, y, s, press, alpha) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(s, s);
  if (press > 0) {
    ctx.strokeStyle = `rgba(175,215,99,${0.8 * press})`; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 4 + 10 * (1 - press), 0, Math.PI * 2); ctx.stroke();
  }
  const k = 1 - 0.08 * press;
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.2, 13.2); ctx.lineTo(7, 19.3); ctx.lineTo(9.6, 18.2); ctx.lineTo(6.9, 12.2); ctx.lineTo(12.2, 12.2); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.1; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
  ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke();
  ctx.restore();
}
