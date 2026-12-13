// Cena 4: simulacao do controle de roll do drORT (em cascata, como no painel real) e roteiro do cursor.
// Tudo e funcao pura de t (s).
//
// Controle (os mesmos 4 ganhos do painel "Ganhos de roll e pitch"):
//   velocidade desejada  w_alvo = Kp_angulo * (0 - angulo)          (escala ilustrativa A)
//   erro de taxa         e_w = w_alvo - w_medida
//   comando              u = Kp_taxa*e_w + Ki_taxa*integral(e_w) + Kd_taxa*d(e_w)/dt
// Planta (valores ilustrativos): w' = -c*w + G*m + d,  angulo' = w
//   m = diferenca de empuxo entre os lados; segue u com um pequeno atraso (o motor nao muda de rotacao na hora)
//   d = perturbacao constante (a partir do teste 3, em t = 2,5 s do teste)
// Angulo positivo levanta o lado esquerdo (como no painel: roll positivo -> "Para nivelar · M2 e M3").

export const SIM_T = 6.0;        // segundos de simulacao por teste
export const TH0 = 20;           // desvio inicial (graus), igual em todos os testes
export const DIST_T = 2.5;       // quando a perturbacao comeca (s do teste)
const A = 4.0, G = 8, C = 0.5, TM = 0.08, TF = 0.02, ILIM = 60, DIST = -64;
const HZ = 600, NS = Math.round(SIM_T * HZ) + 1;
export const SAMPLE_HZ = HZ;

// estado inicial do painel = o print do painel real
export const DEFAULT = { ka: 0.8, kr: 1, ki: 0, kd: 0 };
export const TESTS = [
  { label: 'Teste 1: Kp de ângulo baixo', edits: [['ka', '0.2']], dist: false,
    line: 'Kp: reage ao erro de agora. Mais Kp, reação mais forte.' },
  { label: 'Teste 2: Kp de ângulo alto', edits: [['ka', '3']], dist: false,
    line: 'Kp: reage ao erro de agora. Mais Kp, reação mais forte.' },
  { label: 'Teste 3: perturbação constante', edits: [['ka', '0.8']], dist: true,
    line: 'Uma força constante empurra o drone, e ele para fora do zero.' },
  { label: 'Teste 4: Ki de taxa corrige o erro', edits: [['ki', '2']], dist: true,
    line: 'Ki: soma o erro ao longo do tempo. Corrige o erro que não some sozinho.' },
  { label: 'Teste 5: Ki de taxa demais', edits: [['ki', '10']], dist: true,
    line: 'Ki: soma o erro ao longo do tempo. Corrige o erro que não some sozinho.' },
  { label: 'Teste 6: Kd de taxa amortece', edits: [['kd', '0.15']], dist: true,
    line: 'Kd: reage à velocidade do erro. Freia a correção e reduz a oscilação.' },
  { label: 'Teste 7: ajuste final', edits: [['ka', '1.2'], ['kr', '1.2'], ['ki', '3'], ['kd', '0.1']], dist: true,
    line: 'Os ganhos juntos: volta rápido, quase sem oscilar, e fica no zero.' },
];
// ganhos em vigor em cada teste
{
  let g = { ...DEFAULT };
  for (const T of TESTS) { for (const [k, v] of T.edits) g = { ...g, [k]: +v }; T.gains = g; }
}

function simulate({ gains: { ka, kr, ki, kd }, dist }) {
  const th = new Float32Array(NS), w = new Float32Array(NS), m = new Float32Array(NS), wt = new Float32Array(NS);
  const dt = 1 / HZ;
  let a = TH0, om = 0, mm = 0, I = 0, df = 0, eprev = null;
  for (let i = 0; i < NS; i++) {
    const t = i * dt;
    const wAlvo = -A * ka * a, er = wAlvo - om;
    th[i] = a; w[i] = om; m[i] = mm; wt[i] = wAlvo;
    if (ki > 0) I = Math.max(-ILIM / ki, Math.min(ILIM / ki, I + er * dt));
    const de = eprev === null ? 0 : (er - eprev) / dt; eprev = er;
    df += (de - df) * dt / TF;
    const u = kr * er + ki * I + kd * df;
    mm += (u - mm) * dt / TM;
    const d = dist && t >= DIST_T ? DIST : 0;
    om += (-C * om + G * mm + d) * dt;
    a += om * dt;
  }
  return { th, w, m, wt };
}
export const RUNS = TESTS.map(simulate);
function simAt(k, tau) {
  const x = Math.min(NS - 1.001, Math.max(0, tau * HZ)), i = Math.floor(x), f = x - i;
  const r = RUNS[k], L = (arr) => arr[i] * (1 - f) + arr[i + 1] * f;
  return { th: L(r.th), w: L(r.w), m: L(r.m), wt: L(r.wt) };
}

export const clamp01 = x => Math.min(1, Math.max(0, x));
export const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const ease = x => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const window4 = (t, a, b, c, d) => Math.min(smooth((t - a) / (b - a)), 1 - smooth((t - c) / (d - c)));

// ------------------------------------------------------------ alvos do cursor (coordenadas do print do painel, 886 x 685)
export const FIELD = {   // linha "Roll" da tabela de ganhos
  ka: [654, 94, 706, 108], kr: [712, 94, 761, 108], ki: [766, 94, 815, 108], kd: [821, 94, 870, 108],
};
export const BTN = { apply: [739, 188, 873, 207], ret: [308, 172, 441, 191] };
const center = ([x0, y0, x1, y1], dx = 0) => [(x0 + x1) / 2 + dx, (y0 + y1) / 2 + 1];

// ------------------------------------------------------------ roteiro
export const INTRO = 4.0, OUTRO = 3.6;
export const FADE_IN = 0.9, FADE_OUT = 1.1;
const MOVE = 0.5, CLICK = 0.14, CHAR = 0.085;
const cursorKeys = [];     // {t, x, y}
const clicks = [];         // {t, target}
const fieldEvents = [];    // {t, key, type: 'focus'|'text'|'commit', text}
export const SCHED = [];   // por teste: {s0, simStart, simEnd}
{
  let t = INTRO - 1.3, pos = [560, 330];
  cursorKeys.push({ t: 0, x: pos[0], y: pos[1] });
  const moveTo = (p) => { cursorKeys.push({ t, x: pos[0], y: pos[1] }); t += MOVE; pos = p; cursorKeys.push({ t, x: p[0], y: p[1] }); };
  TESTS.forEach((T, k) => {
    t += k === 0 ? 1.0 : 0.25;
    const s0 = t;
    for (const [key, text] of T.edits) {
      moveTo(center(FIELD[key], 8));
      clicks.push({ t, target: key });
      fieldEvents.push({ t, key, type: 'focus' });   // clique seleciona o valor inteiro
      t += 0.16;
      for (let c = 1; c <= text.length; c++) { fieldEvents.push({ t, key, type: 'text', text: text.slice(0, c) }); t += CHAR; }
      t += 0.1;
    }
    moveTo(center(BTN.apply, -10));
    clicks.push({ t, target: 'apply' });
    for (const [key, text] of T.edits) fieldEvents.push({ t: t + 0.05, key, type: 'commit', text });
    t += CLICK + 0.1;
    moveTo(center(BTN.ret, 14));
    clicks.push({ t, target: 'ret' });
    const simStart = t + 0.08;
    SCHED.push({ s0, simStart, simEnd: simStart + SIM_T });
    t = simStart + SIM_T;
    // o cursor se afasta um pouco durante o teste, para nao tapar nada
    cursorKeys.push({ t: simStart + 0.3, x: pos[0], y: pos[1] });
    pos = [pos[0] + 40, pos[1] + 64];
    cursorKeys.push({ t: simStart + 1.0, x: pos[0], y: pos[1] });
  });
  cursorKeys.sort((a, b) => a.t - b.t);
}
export const END_TESTS = SCHED[SCHED.length - 1].simEnd;
export const DURATION = END_TESTS + OUTRO;

export function cursorAt(t) {
  let i = 0;
  while (i < cursorKeys.length - 1 && t > cursorKeys[i + 1].t) i++;
  const a = cursorKeys[i], b = cursorKeys[Math.min(i + 1, cursorKeys.length - 1)];
  const f = b.t > a.t ? ease((t - a.t) / (b.t - a.t)) : 1;
  let press = 0;
  for (const c of clicks) { const d = t - c.t; if (d >= 0 && d < 0.35) press = Math.max(press, 1 - d / 0.35); }
  const lastClick = clicks.filter(c => c.t <= t).at(-1);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, press, pressTarget: lastClick && t - lastClick.t < 0.22 ? lastClick.target : null,
    visible: smooth((t - (INTRO - 1.6)) / 0.5) * (1 - smooth((t - END_TESTS - 0.6) / 0.6)) };
}

// valor que o painel mostra depois de salvar (float32, como no painel real: 0.8 -> 0.800000012)
export const f32 = (s) => { const v = Math.fround(+s); return Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(9))); };

// campos da linha Roll em t
export function fieldsAt(t) {
  const F = {};
  for (const key of ['ka', 'kr', 'ki', 'kd']) F[key] = { text: f32(DEFAULT[key]), value: DEFAULT[key], focus: false, select: false, caret: false };
  for (const e of fieldEvents) {
    if (e.t > t) break;
    const f = F[e.key];
    if (e.type === 'focus') { f.focus = true; f.select = true; f.since = e.t; }
    else if (e.type === 'text') { f.text = e.text; f.select = false; f.caret = true; f.since = e.t; }
    else if (e.type === 'commit') { f.text = f32(e.text); f.value = +e.text; f.focus = false; f.caret = false; f.select = false; }
  }
  for (const f of Object.values(F)) if (f.caret) f.caretOn = Math.floor((t - f.since) / 0.5) % 2 === 0;
  return F;
}

// angulo e comando no tempo global (o mesmo valor alimenta o drone, o grafico e o painel)
export function physAt(t) {
  const k = SCHED.findIndex(s => t < s.simEnd);
  const kk = k < 0 ? SCHED.length - 1 : k;
  const S = SCHED[kk];
  if (k >= 0 && t < S.simStart) {
    if (t < S.s0 && kk === 0) return { th: 0, w: 0, m: 0, wt: 0, k: -1, tau: -1 };
    // preparo: o drone e levado ao mesmo desvio inicial e segurado ali ate o "Iniciar retorno a 0°"
    const from = kk === 0 ? 0 : RUNS[kk - 1].th[NS - 1];
    const f = ease((t - S.s0 - 0.1) / Math.max(0.6, S.simStart - S.s0 - 0.5));
    return { th: from + (TH0 - from) * f, w: 0, m: 0, wt: 0, k: kk, tau: -1 };
  }
  const tau = Math.min(SIM_T, t - S.simStart);
  return { ...simAt(kk, tau), k: kk, tau };
}

export function stateAt(t) {
  const p = physAt(t);
  let k = SCHED.findIndex(s => t < s.simEnd + 0.25);
  if (k < 0) k = SCHED.length - 1;
  const S = SCHED[k];
  const nextS0 = k < SCHED.length - 1 ? SCHED[k + 1].s0 : Infinity;
  const last = k === SCHED.length - 1;
  const labelA = t < S.s0 - 0.2 ? 0 : (last ? smooth((t - S.s0 + 0.1) / 0.45) : window4(t, S.s0 - 0.1, S.s0 + 0.35, nextS0 - 0.45, nextS0 - 0.05));
  const lineA = t < S.s0 ? 0 : (last ? window4(t, S.s0 + 0.2, S.s0 + 0.7, END_TESTS - 0.1, END_TESTS + 0.4) : window4(t, S.s0 + 0.2, S.s0 + 0.7, nextS0 - 0.45, nextS0 - 0.05));
  const outro = smooth((t - END_TESTS - 0.1) / 0.6);
  const T = TESTS[k];
  return {
    ...p, test: k, gains: T.gains, labelA, lineA, outro,
    pageZoom: ease((t - 1.0) / 2.4),
    intro: smooth((t - 0.2) / 1.0),
    distOn: T.dist && p.tau >= DIST_T,
    distMark: T.dist ? smooth((t - S.s0 - 0.2) / 0.6) : 0,
    curveFade: smooth((t - S.s0 - 0.05) / 0.6),
    fields: fieldsAt(t), cursor: cursorAt(t),
  };
}

export function fadeAt(t) {
  return Math.min(smooth(t / FADE_IN), 1 - smooth((t - (DURATION - FADE_OUT)) / FADE_OUT));
}

// helices: empuxo de cada lado a partir do comando m (lado esquerdo = +x: motores J2 e J3 do modelo)
const OMEGA0 = 2.6;
export const LEFT = [false, true, true, false];
export function thrustAt(t) {
  const { m } = physAt(t);
  const d = Math.max(-0.42, Math.min(0.42, m / 60));
  return LEFT.map(l => 1 + (l ? d : -d));
}
const SPIN_HZ = 240, NSP = Math.ceil(DURATION * SPIN_HZ) + 2;
const spinTab = Array.from({ length: 4 }, () => new Float32Array(NSP));
{
  const acc = [0, 0, 0, 0], dt = 1 / SPIN_HZ;
  for (let i = 0; i < NSP; i++) {
    const th = thrustAt(i * dt);
    for (let j = 0; j < 4; j++) { spinTab[j][i] = acc[j]; acc[j] += 2 * Math.PI * OMEGA0 * Math.sqrt(th[j]) * dt; }
  }
}
export function spinAt(t) {
  const x = Math.min(NSP - 1.001, Math.max(0, t * SPIN_HZ)), i = Math.floor(x), f = x - i;
  return spinTab.map(a => a[i] * (1 - f) + a[i + 1] * f);
}
