// Cena 2: linha do tempo e fisica. Tudo e funcao pura de t (s), calculado antes numa tabela de 240 Hz.
//
// Referencial do drone (o mesmo da cena 1): frente (nariz) = +z, lado do conector JST; esquerda = +x; cima = +y.
//   roll  = giro em torno do eixo z (frente-tras). Angulo positivo levanta a esquerda (+x).
//   pitch = giro em torno do eixo x (lado a lado). Angulo positivo abaixa o nariz (+z).
//   yaw   = giro em torno do eixo y (vertical). Angulo positivo vira o nariz para a esquerda (anti-horario visto de cima).
// Motores (cena 1, MOTORS): 0 = J1 tras-direita, 1 = J2 tras-esquerda, 2 = J3 frente-esquerda, 3 = J4 frente-direita.
// Sentido das helices (visto de cima): J2 e J4 anti-horario, J1 e J3 horario (vizinhas opostas, diagonais iguais).

export const DURATION = 50.0;
export const FADE_IN = 0.8, FADE_OUT = 1.0;
const D2R = Math.PI / 180;

export const clamp01 = x => Math.min(1, Math.max(0, x));
export const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeInOutSine = x => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2;
// sobe de 0 a 1 entre a e b, desce de 1 a 0 entre c e d
export const window4 = (t, a, b, c, d) => Math.min(smooth((t - a) / (b - a)), 1 - smooth((t - c) / (d - c)));

// ------------------------------------------------------------ roteiro
export const T = {
  levelIn: [0.8, 1.8],
  // parte 1: so os movimentos
  roll1: { axis: [3.0, 3.6, 10.2, 10.8], label: [3.4, 4.0, 10.0, 10.6], move: [3.8, 10.2] },
  pitch1: { axis: [11.0, 11.6, 18.2, 18.8], label: [11.4, 12.0, 18.0, 18.6], move: [11.8, 18.2] },
  yaw1: { axis: [19.0, 19.6, 26.2, 26.8], label: [19.4, 20.0, 26.0, 26.6], move: [19.8, 26.2] },
  // parte 2: correcoes
  thrustIn: [27.6, 28.6],
  roll2: { label: [29.0, 29.6, 33.6, 34.2], kick: 29.4, settle: 32.6 },
  pitch2: { label: [36.2, 36.8, 40.8, 41.4], kick: 36.6, settle: 39.8 },
  yaw2: { label: [43.6, 44.2, 48.4, 49.0], kick: 44.0, settle: 47.4 },
  thrustOut: [49.0, 49.8],
};
const TILT1 = 15 * D2R, TURN1 = 30 * D2R;  // parte 1: amplitude da demonstracao
const TILT2 = 12 * D2R, TURN2 = 20 * D2R;  // parte 2: quanto o drone sai antes de corrigir

// parte 1: vai para um lado (com pausa), passa direto pelo nivel ate o outro lado, pausa, volta
function demo(t, t0, t1, amp) {
  const s = (t - t0) / (t1 - t0);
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

function simulate(kick, peakAng) {
  // simula com rajada unitaria e escala para que o pico seja peakAng (sistema linear)
  const out = new Float32Array(N), u = new Float32Array(N);
  let a = 0, w = 0, peak = 0;
  const dt = 1 / HZ;
  for (let i = 0; i < N; i++) {
    const t = i * dt - kick;
    out[i] = a;
    u[i] = t > 0 ? -(KP * a + KD * w) : 0;
    const g = t > 0 && t < GUST ? Math.pow(Math.sin(Math.PI * t / GUST), 2) : 0;
    for (let k = 0; k < 4; k++) {
      const uu = t > 0 ? -(KP * a + KD * w) : 0;
      w += (g + uu) * dt / 4;
      a += w * dt / 4;
    }
    peak = Math.max(peak, Math.abs(a));
  }
  const s = peakAng / peak;
  let umax = 0;
  for (let i = 0; i < N; i++) { out[i] *= s; u[i] *= s; umax = Math.max(umax, Math.abs(u[i])); }
  for (let i = 0; i < N; i++) u[i] /= umax; // comando normalizado (-1..1)
  return { out, u };
}
const simRoll = simulate(T.roll2.kick, -TILT2);   // o lado esquerdo baixa
const simPitch = simulate(T.pitch2.kick, TILT2);  // o nariz baixa
const simYaw = simulate(T.yaw2.kick, TURN2);      // o nariz vira para a esquerda

const roll = new Float32Array(N), pitch = new Float32Array(N), yaw = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const t = i / HZ;
  roll[i] = demo(t, ...T.roll1.move, TILT1) + simRoll.out[i];
  pitch[i] = demo(t, ...T.pitch1.move, TILT1) + simPitch.out[i];
  yaw[i] = demo(t, ...T.yaw1.move, TURN1) + simYaw.out[i];
}

// ------------------------------------------------------------ empuxo de cada motor (1 = pairar)
// mixer em X:
//   roll  -> esquerda (x>0) contra direita: torque de roll de um motor = +x * F
//   pitch -> frente (z>0) contra tras:     torque de pitch = -z * F (nariz para baixo e positivo)
//   yaw   -> diagonal contra diagonal: a helice que gira anti-horario empurra o corpo no sentido horario
//            (torque de reacao), entao para girar o corpo no sentido horario acelera o par anti-horario
// roll/pitch: quem acelera ganha ate +38%; quem desacelera perde um pouco (ate -21%).
// yaw: as duas diagonais mudam por igual (+-24%), o empuxo total fica constante e o drone nao sobe nem desce.
export const MOTOR_XZ = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export const MOTOR_DIR = [-1, 1, -1, 1]; // +1 = anti-horario visto de cima (igual a MOTORS[i].dir)
const thrust = Array.from({ length: 4 }, () => new Float32Array(N));
const spin = Array.from({ length: 4 }, () => new Float32Array(N)); // angulo acumulado da helice (rad)
// velocidade das helices no video (bem abaixo da real, para o giro ser legivel a 60 fps)
const OMEGA0 = 2.6 * 2 * Math.PI;
for (let m = 0; m < 4; m++) {
  const [sx, sz] = MOTOR_XZ[m];
  let ang = [0.5, 2.1, 1.2, 2.7][m];
  for (let i = 0; i < N; i++) {
    let d = 0.38 * (sx * simRoll.u[i] - sz * simPitch.u[i]);
    if (d < 0) d *= 0.55;
    d += 0.24 * (-MOTOR_DIR[m] * simYaw.u[i]);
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
const rate = (arr, t) => (sample(arr, t + 0.02) - sample(arr, t - 0.02)) / 0.04;

// destaque dos motores durante cada correcao
function corrEnv(t, c) { return window4(t, c.kick - 0.1, c.kick + 0.35, c.settle, c.settle + 0.8); }

export function stateAt(t) {
  const yawPart = Math.max(window4(t, 18.8, 19.6, 26.4, 27.2), window4(t, 41.2, 42.2, 50, 51));
  const st = {
    t,
    roll: sample(roll, t), pitch: sample(pitch, t), yaw: sample(yaw, t),
    rollRate: rate(roll, t), pitchRate: rate(pitch, t), yawRate: rate(yaw, t),
    bob: 1.1 * Math.sin(2 * Math.PI * t / 3.4) + 0.4 * Math.sin(2 * Math.PI * t / 1.9 + 1.0),
    thrust: [0, 1, 2, 3].map(m => sample(thrust[m], t)),
    spin: [0, 1, 2, 3].map(m => sample(spin[m], t)),
    omegaRel: [0, 1, 2, 3].map(m => Math.pow(sample(thrust[m], t), 1.6)),
    // linha de nivel: some no yaw (o giro e no plano horizontal, ela nao ajuda)
    level: smooth((t - T.levelIn[0]) / (T.levelIn[1] - T.levelIn[0])) * (1 - yawPart),
    // direcao da linha de nivel: na parte 1, no plano do giro (x no roll, z no pitch); depois, de frente para a camera
    levelPlaneYaw: 90 * smooth((t - 10.5) / 1.2),
    levelPlaneW: 1 - smooth((t - 26.2) / 1.6),
    thrustVis: window4(t, ...T.thrustIn, ...T.thrustOut),
    axisRoll: window4(t, ...T.roll1.axis),
    axisPitch: window4(t, ...T.pitch1.axis),
    axisYaw: window4(t, ...T.yaw1.axis),
    labels: [
      { text: 'Roll: inclinação lateral', big: true, a: window4(t, ...T.roll1.label) },
      { text: 'Pitch: inclinação do nariz', big: true, a: window4(t, ...T.pitch1.label) },
      { text: 'Yaw: giro em torno do eixo vertical', big: true, a: window4(t, ...T.yaw1.label) },
      { text: 'Roll', big: false, a: window4(t, ...T.roll2.label) },
      { text: 'Pitch', big: false, a: window4(t, ...T.pitch2.label) },
      { text: 'Yaw', big: false, a: window4(t, ...T.yaw2.label) },
    ],
    // destaque: roll2 -> esquerda (J2, J3); pitch2 -> frente (J3, J4); yaw2 -> par anti-horario (J2, J4)
    highlight: [0, 0, 0, 0],
  };
  const er = corrEnv(t, T.roll2), ep = corrEnv(t, T.pitch2), ey = corrEnv(t, T.yaw2);
  for (let m = 0; m < 4; m++) {
    const [sx, sz] = MOTOR_XZ[m];
    st.highlight[m] = er * (sx > 0 ? 1 : -1) + ep * (sz > 0 ? 1 : -1) + ey * (MOTOR_DIR[m] > 0 ? 1 : -1);
  }
  // arco de angulo: qual giro esta sendo mostrado agora
  if (t < 10.6 || (t > 27 && t < 35)) st.arc = { kind: 'roll', ang: st.roll, a: Math.max(window4(t, 3.4, 4.0, 10.2, 10.8), window4(t, 29.0, 29.5, 33.6, 34.2)) };
  else if (t < 18.6 || (t > 35 && t < 42)) st.arc = { kind: 'pitch', ang: st.pitch, a: Math.max(window4(t, 11.4, 12.0, 18.2, 18.8), window4(t, 36.2, 36.7, 40.8, 41.4)) };
  else st.arc = { kind: 'yaw', ang: st.yaw, a: Math.max(window4(t, 19.4, 20.0, 26.2, 26.8), window4(t, 43.6, 44.1, 48.6, 49.2)) };
  return st;
}

export function fadeAt(t) {
  return Math.min(clamp01(t / FADE_IN), clamp01((DURATION - t) / FADE_OUT));
}
