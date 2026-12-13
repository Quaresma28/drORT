// Cena 4: simulacao PID de um eixo (roll) e linha do tempo. Tudo e funcao pura de t (s).
//
// Planta (valores ilustrativos): I*th'' = -c*th' + m + d
//   th = angulo de roll (graus); positivo levanta o lado esquerdo (+x), como nas cenas 2 e 3
//   c  = amortecimento natural (ar nas helices e no corpo)
//   m  = torque dos motores = diferenca de empuxo entre os lados; segue o comando do PID com um pequeno atraso
//        (motor nao muda de rotacao na hora) e tem limite (empuxo maximo)
//   d  = perturbacao constante (a partir do teste 3, em t = 2,5 s do teste)
// PID: u = Kp*e + Ki*integral(e) - Kd*th'   (e = 0 - th; derivada medida no giroscopio)
//      o termo integral tem limite (como nos controladores de voo), para nao acumular demais.

export const SIM_T = 7.0;        // segundos de simulacao por teste
export const TH0 = 20;           // desvio inicial (graus), igual em todos os testes
export const DIST_T = 2.5;       // quando a perturbacao comeca (s do teste)
const C = 3.0, TM = 0.08, UMAX = 600, ILIM = 16, DIST = -12;
const HZ = 600, NS = Math.round(SIM_T * HZ) + 1;

export const TESTS = [
  { label: 'Teste 1: Kp baixo', kp: 1.0, ki: 0, kd: 0, dist: false, moves: ['kp'],
    line: 'Kp: reage ao erro de agora. Mais Kp, reação mais forte.' },
  { label: 'Teste 2: Kp alto', kp: 35, ki: 0, kd: 0, dist: false, moves: ['kp'],
    line: 'Kp: reage ao erro de agora. Mais Kp, reação mais forte.' },
  { label: 'Teste 3: perturbação constante', kp: 5, ki: 0, kd: 0, dist: true, moves: ['kp'],
    line: 'Uma força constante empurra o drone e ele para fora do zero.' },
  { label: 'Teste 4: Ki corrige o erro', kp: 5, ki: 4, kd: 0, dist: true, moves: ['ki'],
    line: 'Ki: soma o erro ao longo do tempo. Corrige o erro que não some sozinho.' },
  { label: 'Teste 5: Ki demais', kp: 5, ki: 25, kd: 0, dist: true, moves: ['ki'],
    line: 'Ki: soma o erro ao longo do tempo. Corrige o erro que não some sozinho.' },
  { label: 'Teste 6: Kd amortece', kp: 5, ki: 25, kd: 1.5, dist: true, moves: ['kd'],
    line: 'Kd: reage à velocidade do erro. Freia a correção e reduz a oscilação.' },
  { label: 'Teste 7: ajuste final', kp: 10, ki: 8, kd: 2.0, dist: true, moves: ['kp', 'ki', 'kd'],
    line: 'Os três juntos: volta rápido, quase sem oscilar, e fica no zero.' },
];
export const RANGE = { kp: [0, 40], ki: [0, 30], kd: [0, 3] };

function simulate({ kp, ki, kd, dist }) {
  const th = new Float32Array(NS), m = new Float32Array(NS);
  const dt = 1 / HZ;
  let a = TH0, w = 0, mm = 0, I = 0;
  for (let i = 0; i < NS; i++) {
    th[i] = a; m[i] = mm;
    const t = i * dt, e = -a;
    if (ki > 0) I = Math.max(-ILIM / ki, Math.min(ILIM / ki, I + e * dt));
    let u = kp * e + ki * I - kd * w;
    u = Math.max(-UMAX, Math.min(UMAX, u));
    mm += (u - mm) * dt / TM;
    const d = dist && t >= DIST_T ? DIST : 0;
    w += (-C * w + mm + d) * dt;
    a += w * dt;
  }
  return { th, m };
}
export const RUNS = TESTS.map(simulate);
export function simAt(k, tau) {
  const x = Math.min(NS - 1.001, Math.max(0, tau * HZ)), i = Math.floor(x), f = x - i;
  const r = RUNS[k];
  return { th: r.th[i] * (1 - f) + r.th[i + 1] * f, m: r.m[i] * (1 - f) + r.m[i + 1] * f };
}
export const SAMPLE_HZ = HZ;

// ------------------------------------------------------------ roteiro
export const INTRO = 3.0, SETUP = 1.5, SLOT = SETUP + SIM_T, OUTRO = 3.5;
export const DURATION = INTRO + TESTS.length * SLOT + OUTRO;   // 66 s
export const FADE_IN = 0.9, FADE_OUT = 1.1;

export const clamp01 = x => Math.min(1, Math.max(0, x));
export const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease = x => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const window4 = (t, a, b, c, d) => Math.min(smooth((t - a) / (b - a)), 1 - smooth((t - c) / (d - c)));

const start = k => INTRO + k * SLOT;           // comeco do preparo do teste k
const gainsBefore = k => k === 0 ? { kp: 0, ki: 0, kd: 0 } : TESTS[k - 1];

// angulo e torque no tempo global (o mesmo valor alimenta o drone, o grafico e o painel)
export function physAt(t) {
  if (t < INTRO) return { th: 0, m: 0, k: -1, tau: -1 };
  const k = Math.min(TESTS.length - 1, Math.floor((t - INTRO) / SLOT));
  const s = t - start(k);
  if (s < SETUP && !(k === TESTS.length - 1 && t >= start(TESTS.length))) {
    // preparo: o drone e levado ao mesmo desvio inicial
    const from = k === 0 ? 0 : RUNS[k - 1].th[NS - 1];
    const f = ease((s - 0.15) / (SETUP - 0.3));
    return { th: from + (TH0 - from) * f, m: 0, k, tau: -1, f };
  }
  const tau = Math.min(SIM_T, s - SETUP);
  return { ...simAt(k, tau), k, tau };
}

export function stateAt(t) {
  const p = physAt(t);
  const k = Math.max(0, Math.min(TESTS.length - 1, Math.floor((t - INTRO) / SLOT)));
  const s = t - start(k);
  // controles do painel: so o(s) do teste se move(m)
  const prev = gainsBefore(k), cur = TESTS[k];
  const g = {};
  const moveF = t < INTRO ? 0 : ease((s - 0.25) / 1.0);
  for (const key of ['kp', 'ki', 'kd']) g[key] = prev[key] + (cur[key] - prev[key]) * moveF;
  const moving = { kp: 0, ki: 0, kd: 0 };
  if (t >= INTRO) for (const key of cur.moves) moving[key] = window4(s, 0.05, 0.3, SLOT - 0.4, SLOT);
  const final = smooth((t - (start(TESTS.length) - 0.2)) / 0.6);   // fim: os tres ganhos selecionados
  if (final > 0) for (const key of ['kp', 'ki', 'kd']) moving[key] = Math.max(moving[key], final);

  const last = TESTS.length - 1;
  const labelA = t < INTRO ? 0 : (k === last ? smooth((s - 0.05) / 0.45) : window4(s, 0.05, 0.5, SLOT - 0.45, SLOT - 0.05));
  const lineA = t < INTRO ? 0 : (k === last ? window4(s, 0.35, 0.85, SLOT - 0.4, SLOT) : window4(s, 0.35, 0.85, SLOT - 0.45, SLOT - 0.05));
  const outro = smooth((t - start(TESTS.length) - 0.1) / 0.6);
  const distOn = cur.dist && t >= INTRO && (p.tau >= DIST_T);
  return {
    ...p, test: k, gains: g, moving, labelA, lineA, outro,
    intro: smooth((t - 0.3) / 1.2),
    distOn, distMark: cur.dist && t >= INTRO ? smooth((s - 0.2) / 0.6) * (k === 2 ? 1 : 1) : 0,
    curveFade: t >= INTRO ? smooth((s - 0.05) / 0.6) : 0,   // a curva do teste anterior vai para o fundo
  };
}

export function fadeAt(t) {
  return Math.min(smooth(t / FADE_IN), 1 - smooth((t - (DURATION - FADE_OUT)) / FADE_OUT));
}

// helices: empuxo de cada lado a partir do torque m (o lado esquerdo e +x: motores J2 e J3)
const OMEGA0 = 2.6;
export const LEFT = [false, true, true, false];
export function thrustAt(t) {
  const { m } = physAt(t);
  const d = Math.max(-0.42, Math.min(0.42, m / 140));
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
