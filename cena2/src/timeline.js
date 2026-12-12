// Cena 2: linha do tempo e fisica. Tudo e funcao pura de t (s), calculado antes numa tabela de 240 Hz.
//
// Referencial do drone (o mesmo da cena 1): frente (nariz) = +z, lado do conector JST; esquerda = +x; cima = +y.
//   roll  = giro em torno do eixo z (frente-tras). Angulo positivo levanta a esquerda (+x).
//   pitch = giro em torno do eixo x (lado a lado). Angulo positivo abaixa o nariz (+z).
// Motores (cena 1, MOTORS): 0 = J1 tras-direita, 1 = J2 tras-esquerda, 2 = J3 frente-esquerda, 3 = J4 frente-direita.

export const DURATION = 48.0;
export const FADE_IN = 0.8, FADE_OUT = 1.0;
const D2R = Math.PI / 180;

export const clamp01 = x => Math.min(1, Math.max(0, x));
export const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeInOutSine = x => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2;
// sobe de 0 a 1 entre a e b, desce de 1 a 0 entre c e d
export const window4 = (t, a, b, c, d) => Math.min(smooth((t - a) / (b - a)), 1 - smooth((t - c) / (d - c)));

// ------------------------------------------------------------ roteiro
export const T = {
  levelIn: [1.0, 2.2],
  roll1: { axis: [4.0, 4.8, 13.2, 14.0], label: [4.6, 5.4, 12.9, 13.6], move: [5.0, 13.0] },
  pitch1: { axis: [14.4, 15.2, 24.4, 25.2], label: [15.4, 16.2, 24.0, 24.8], move: [16.0, 24.0] },
  thrustIn: [27.0, 28.2],
  roll2: { label: [29.2, 29.9, 36.4, 37.1], kick: 30.0, settle: 34.6 },
  pitch2: { label: [39.4, 40.1, 46.6, 47.3], kick: 40.2, settle: 44.8 },
  thrustOut: [47.0, 47.8],
};
const TILT1 = 15 * D2R;  // parte 1: inclinacao de demonstracao
const TILT2 = 12 * D2R;  // parte 2: quanto o drone sai do nivel antes de corrigir

// parte 1: inclina para um lado (com pausa), passa direto pelo nivel ate o outro lado, pausa, volta
function demo(t, t0, t1, amp) {
  const L = t1 - t0, s = (t - t0) / L;
  if (s <= 0 || s >= 1) return 0;
  const k = [0, 0.225, 0.275, 0.725, 0.775, 1.0];
  const v = [0, amp, amp, -amp, -amp, 0];
  for (let i = 0; i < k.length - 1; i++) {
    if (s <= k[i + 1]) return v[i] + (v[i + 1] - v[i]) * easeInOutSine((s - k[i]) / (k[i + 1] - k[i]));
  }
  return 0;
}

// ------------------------------------------------------------ parte 2: rajada + controle PD (PID bem ajustado)
// planta: I * ang'' = torque_rajada + torque_controle;  controle u = -(Kp*ang + Kd*ang')
// zeta = 0.6, wn = 2.4 rad/s: volta suave, passa ~9% do nivel e assenta em ~3 s
const ZETA = 0.6, WN = 2.4, KP = WN * WN, KD = 2 * ZETA * WN;
const GUST = 0.55; // duracao da rajada (s)

const HZ = 240, N = Math.ceil(DURATION * HZ) + 2;
const roll = new Float32Array(N), pitch = new Float32Array(N), uRoll = new Float32Array(N), uPitch = new Float32Array(N);

function simulate(kick, sign) {
  // simula com rajada unitaria e escala para que o pico seja TILT2 (sistema linear)
  const out = new Float32Array(N), u = new Float32Array(N);
  let a = 0, w = 0, peak = 0;
  const dt = 1 / HZ;
  for (let i = 0; i < N; i++) {
    const t = i * dt - kick;
    out[i] = a;
    const g = t > 0 && t < GUST ? Math.pow(Math.sin(Math.PI * t / GUST), 2) : 0;
    const uc = t > 0 ? -(KP * a + KD * w) : 0;
    u[i] = uc;
    // integra em sub-passos (semi-implicito)
    for (let k = 0; k < 4; k++) {
      const uu = t > 0 ? -(KP * a + KD * w) : 0;
      w += (g + uu) * dt / 4;
      a += w * dt / 4;
    }
    peak = Math.max(peak, Math.abs(a));
  }
  const s = sign * TILT2 / peak;
  for (let i = 0; i < N; i++) { out[i] *= s; u[i] *= s; }
  return { out, u };
}
{
  // roll: o lado esquerdo (+x) baixa -> angulo negativo
  const r = simulate(T.roll2.kick, -1);
  // pitch: o nariz baixa -> angulo positivo
  const p = simulate(T.pitch2.kick, +1);
  for (let i = 0; i < N; i++) {
    const t = i / HZ;
    roll[i] = demo(t, ...T.roll1.move, TILT1) + (t < 38 ? r.out[i] : 0);
    pitch[i] = demo(t, ...T.pitch1.move, TILT1) + (t > 38 ? p.out[i] : 0);
    uRoll[i] = t < 38 ? r.u[i] : 0;
    uPitch[i] = t > 38 ? p.u[i] : 0;
  }
}
let U_MAX = 0;
for (let i = 0; i < N; i++) U_MAX = Math.max(U_MAX, Math.abs(uRoll[i]), Math.abs(uPitch[i]));

// ------------------------------------------------------------ empuxo de cada motor (1 = pairar)
// mixer em X: roll -> esquerda (x>0) contra direita; pitch -> frente (z>0) contra tras.
// torque de roll de um motor = +x * F; de pitch = -z * F (nariz para baixo e positivo).
// quem acelera ganha ate +38% de empuxo; quem desacelera perde um pouco (ate -21%).
export const MOTOR_XZ = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const GAIN = 0.38, DOWN = 0.55;
const thrust = Array.from({ length: 4 }, () => new Float32Array(N));
const spin = Array.from({ length: 4 }, () => new Float32Array(N)); // angulo acumulado da helice (rad)
// velocidade das helices no video (bem abaixo da real, para o giro ser legivel a 60 fps)
const OMEGA0 = 2.6 * 2 * Math.PI;
for (let m = 0; m < 4; m++) {
  const [sx, sz] = MOTOR_XZ[m];
  let ang = [0.5, 2.1, 1.2, 2.7][m];
  for (let i = 0; i < N; i++) {
    let d = GAIN * (sx * uRoll[i] - sz * uPitch[i]) / U_MAX;
    if (d < 0) d *= DOWN;
    thrust[m][i] = 1 + d;
    // rotacao ~ empuxo^1.6 (exagerado de proposito, para a diferenca aparecer)
    ang += OMEGA0 * Math.pow(1 + d, 1.6) / HZ;
    spin[m][i] = ang;
  }
}

function sample(arr, t) {
  const x = clamp01(t / DURATION) * DURATION * HZ;
  const i = Math.min(N - 2, Math.floor(x)), f = x - i;
  return arr[i] * (1 - f) + arr[i + 1] * f;
}

// destaque dos motores durante cada correcao: 1 nos que aceleram, -1 nos que desaceleram
function corrEnv(t, c) { return window4(t, c.kick - 0.1, c.kick + 0.35, c.settle, c.settle + 0.9); }

export function stateAt(t) {
  const st = {
    t,
    roll: sample(roll, t),
    pitch: sample(pitch, t),
    rollRate: (sample(roll, t + 0.02) - sample(roll, t - 0.02)) / 0.04,
    pitchRate: (sample(pitch, t + 0.02) - sample(pitch, t - 0.02)) / 0.04,
    bob: 1.1 * Math.sin(2 * Math.PI * t / 3.4) + 0.4 * Math.sin(2 * Math.PI * t / 1.9 + 1.0),
    thrust: [0, 1, 2, 3].map(m => sample(thrust[m], t)),
    spin: [0, 1, 2, 3].map(m => sample(spin[m], t)),
    omegaRel: [0, 1, 2, 3].map(m => Math.pow(sample(thrust[m], t), 1.6)),
    level: smooth((t - T.levelIn[0]) / (T.levelIn[1] - T.levelIn[0])) * (1 - smooth((t - (DURATION - 1.4)) / 1.0)),
    thrustVis: window4(t, ...T.thrustIn, ...T.thrustOut),
    axisRoll: window4(t, ...T.roll1.axis),
    axisPitch: window4(t, ...T.pitch1.axis),
    labels: [
      { text: 'Roll: inclinação lateral', big: true, a: window4(t, ...T.roll1.label) },
      { text: 'Pitch: inclinação do nariz', big: true, a: window4(t, ...T.pitch1.label) },
      { text: 'Roll', big: false, a: window4(t, ...T.roll2.label) },
      { text: 'Pitch', big: false, a: window4(t, ...T.pitch2.label) },
    ],
    // destaque: roll2 -> esquerda (J2, J3) acelera; pitch2 -> frente (J3, J4) acelera
    highlight: [0, 0, 0, 0],
  };
  const er = corrEnv(t, T.roll2), ep = corrEnv(t, T.pitch2);
  for (let m = 0; m < 4; m++) {
    const [sx, sz] = MOTOR_XZ[m];
    st.highlight[m] = er * (sx > 0 ? 1 : -1) + ep * (sz > 0 ? 1 : -1);
  }
  // arco de angulo: qual giro esta sendo mostrado agora
  if (t < 14.2 || (t > 25.6 && t < 38)) st.arc = { kind: 'roll', ang: st.roll, a: Math.max(window4(t, 4.6, 5.2, 13.2, 13.9), window4(t, 29.6, 30.1, 36.6, 37.2)) };
  else st.arc = { kind: 'pitch', ang: st.pitch, a: Math.max(window4(t, 15.6, 16.2, 24.2, 24.9), window4(t, 39.8, 40.3, 46.6, 47.2)) };
  return st;
}

export function fadeAt(t) {
  return Math.min(clamp01(t / FADE_IN), clamp01((DURATION - t) / FADE_OUT));
}
