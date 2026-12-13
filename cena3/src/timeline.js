// Cena 3: linha do tempo da gimbal. Tudo e funcao pura de t (s); a recuperacao e simulada antes numa tabela.
//
// Referencial (o mesmo das cenas 1 e 2): frente do drone (lado do JST) = +z, esquerda = +x, cima = +y.
// Juntas da gimbal (do .scad, eixo X do scad = z aqui, eixo Y do scad = x aqui):
//   yaw   = cubo + bracos giram na base, em torno de y              (eixo 3)
//   roll  = anel externo gira nos bracos, em torno de z (frente-tras) (eixo 1)
//   pitch = anel interno gira no anel externo, em torno de x        (eixo 2)
//   o suporte do drone ainda tem o pivo dele no anel interno (mesmo eixo do roll); fica parado aqui.
// Motores (cena 1): 0 = J1 tras-direita, 1 = J2 tras-esquerda, 2 = J3 frente-esquerda, 3 = J4 frente-direita.

export const DURATION = 33.5;
export const FADE_IN = 0.9, FADE_OUT = 1.2;
const D2R = Math.PI / 180;

export const clamp01 = x => Math.min(1, Math.max(0, x));
export const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const smoother = x => { x = clamp01(x); return x * x * x * (x * (6 * x - 15) + 10); };
const easeInOutSine = x => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2;
// sobe de 0 a 1 entre a e b, desce de 1 a 0 entre c e d
export const window4 = (t, a, b, c, d) => Math.min(smooth((t - a) / (b - a)), 1 - smooth((t - c) / (d - c)));

// ------------------------------------------------------------ roteiro
export const T = {
  // abertura: gimbal inteira e detalhes
  capBase: [4.7, 5.1, 6.9, 7.3],
  capMount: [7.5, 7.9, 9.7, 10.1],
  capPivot: [10.3, 10.7, 12.3, 12.7],
  // um eixo por vez
  roll: { axis: [13.2, 13.7, 17.0, 17.5], label: [13.4, 13.9, 16.9, 17.4], move: [13.9, 16.9] },
  pitch: { axis: [17.7, 18.2, 21.5, 22.0], label: [17.9, 18.4, 21.4, 21.9], move: [18.4, 21.4] },
  yaw: { axis: [22.2, 22.7, 26.0, 26.5], label: [22.4, 22.9, 25.9, 26.4], move: [22.9, 25.9] },
  // de cabeca para baixo e recuperacao
  flip: [26.6, 28.3],                    // anel interno leva o drone a ~172 graus (motores desligados)
  capFlip: [26.8, 27.2, 28.9, 29.2],
  spinUp: [28.6, 29.2],                  // motores ligam
  recover: 29.05,                        // controle comeca a agir
  capRecover: [29.3, 29.7, 32.0, 32.5],
};
const ROLL_AMP = 30 * D2R, PITCH_AMP = 40 * D2R, YAW_AMP = 45 * D2R;
const FLIP_P = 172 * D2R;   // nao exatamente 180: o controle escolhe o caminho mais curto de volta
const FLIP_R = 6 * D2R;     // o anel externo sai um pouquinho do nivel junto

// vai para um lado (pausa), passa pelo nivel ate o outro lado (pausa), volta ao nivel
function demo(t, [t0, t1], amp) {
  const s = (t - t0) / (t1 - t0);
  if (s <= 0 || s >= 1) return 0;
  const k = [0, 0.24, 0.3, 0.7, 0.76, 1.0];
  const v = [0, amp, amp, -amp, -amp, 0];
  for (let i = 0; i < k.length - 1; i++) {
    if (s <= k[i + 1]) return v[i] + (v[i + 1] - v[i]) * easeInOutSine((s - k[i]) / (k[i + 1] - k[i]));
  }
  return 0;
}

// ------------------------------------------------------------ recuperacao: controle PD com torque limitado
// I*ang'' = sat(-(Kp*ang + Kd*ang'))  -> acelera no maximo, freia, passa um pouco do nivel e assenta
// (como no video: o anel interno levanta, passa pela vertical e deita de novo com o drone de pe em ~2 s)
const HZ = 600, N = Math.ceil(DURATION * HZ) + 2;
const WN = 3.7, ZETA = 0.6, AMAX = 9;  // rad/s^2 no maximo (empuxo dos motores)
function simulate(start, a0) {
  const ang = new Float32Array(N), u = new Float32Array(N);
  let a = a0, w = 0;
  const dt = 1 / HZ;
  for (let i = 0; i < N; i++) {
    const t = i * dt;
    if (t < start) { ang[i] = a0; continue; }
    const cmd = -(WN * WN * a + 2 * ZETA * WN * w);
    const uu = Math.max(-AMAX, Math.min(AMAX, cmd));
    w += uu * dt; a += w * dt;
    ang[i] = a; u[i] = uu / AMAX;
  }
  return { ang, u };
}
const simP = simulate(T.recover, FLIP_P);
const simR = simulate(T.recover + 0.05, FLIP_R);
const sample = (arr, t) => {
  const x = Math.min(N - 1.001, Math.max(0, t * HZ)), i = Math.floor(x), f = x - i;
  return arr[i] * (1 - f) + arr[i + 1] * f;
};

// pequeno tremido depois de assentar (o video mostra uma leve oscilacao)
const wobble = (t, t0, amp, f, ph) => t < t0 ? 0 : amp * Math.sin(2 * Math.PI * f * (t - t0) + ph) * Math.exp(-(t - t0) / 1.4) * smooth((t - t0) / 0.4);

// helices: velocidade visual (rev/s) cresce com o empuxo; giro acumulado integrado numa tabela
const OMEGA0 = 2.6;
const MOTOR_SIDE = [[-1, -1], [1, -1], [1, 1], [-1, 1]];      // [esquerda(+x)?, frente(+z)?] de cada motor
const MOTOR_DIR = [-1, 1, -1, 1];
function thrustAt(t) {
  const on = smooth((t - T.spinUp[0]) / (T.spinUp[1] - T.spinUp[0]));
  if (on <= 0) return { on, thrust: [0, 0, 0, 0] };
  const p = sample(simP.ang, t);
  const up = sample(simP.u, t), ur = sample(simR.u, t);
  // pitch: torque em x vem de frente/tras (frente empurra -> nariz sobe -> pitch negativo)
  // roll do anel externo: eixo z do anel externo visto do drone = (0, sin p, cos p): parte esquerda/direita, parte giro (yaw)
  const thrust = MOTOR_SIDE.map(([lx, fz], i) => {
    const d = -0.3 * up * fz + 0.3 * ur * Math.cos(p) * lx - 0.2 * ur * Math.sin(p) * MOTOR_DIR[i];
    return on * Math.max(0.55, Math.min(1.45, 1 + d));
  });
  return { on, thrust };
}
const spinTab = Array.from({ length: 4 }, () => new Float32Array(N));
{
  const dt = 1 / HZ, acc = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    const { thrust } = thrustAt(i * dt);
    for (let m = 0; m < 4; m++) {
      spinTab[m][i] = acc[m];
      acc[m] += 2 * Math.PI * OMEGA0 * Math.pow(thrust[m], 1.6 / 2) * dt;
    }
  }
}

// ------------------------------------------------------------ estado em t
export const LABELS = [
  { key: 'capBase', text: 'Base com cubo giratório' },
  { key: 'capMount', text: 'Suporte ajustável do drone' },
  { key: 'capPivot', text: 'Pivô: parafuso M3 e arruela' },
  { key: 'roll', text: 'Eixo 1: inclinação lateral (roll)', big: true },
  { key: 'pitch', text: 'Eixo 2: inclinação do nariz (pitch)', big: true },
  { key: 'yaw', text: 'Eixo 3: giro em volta do próprio eixo (yaw)', big: true },
  { key: 'capFlip', text: 'Drone de cabeça para baixo', big: true },
  { key: 'capRecover', text: 'Motores ligados: o controle volta o drone ao nível', big: true },
];

export function stateAt(t) {
  const roll = demo(t, T.roll.move, ROLL_AMP);
  let pitch = demo(t, T.pitch.move, PITCH_AMP);
  const yaw = demo(t, T.yaw.move, YAW_AMP);
  let outer = roll;

  // vira de cabeca para baixo (girado devagar, como se fosse a mao) e depois o controle traz de volta
  if (t >= T.flip[0]) {
    const f = smoother((t - T.flip[0]) / (T.flip[1] - T.flip[0]));
    pitch = t < T.recover ? FLIP_P * f : sample(simP.ang, t);
    outer = t < T.recover ? FLIP_R * f : sample(simR.ang, t);
    pitch += wobble(t, T.recover + 1.7, 1.2 * D2R, 1.6, 0.4);
    outer += wobble(t, T.recover + 1.5, 0.9 * D2R, 1.3, 1.9);
  }

  const { on, thrust } = thrustAt(t);
  const spin = spinTab.map(tab => sample(tab, t));

  const labels = LABELS.map(l => {
    const w = T[l.key].label || T[l.key];
    return { text: l.text, big: !!l.big, a: window4(t, ...w) };
  });

  return {
    yaw, outer, pitch, mount: 0,
    axisRoll: window4(t, ...T.roll.axis),
    axisPitch: window4(t, ...T.pitch.axis),
    axisYaw: window4(t, ...T.yaw.axis),
    motorsOn: on, thrust, spin,
    omegaRel: thrust.map(x => Math.sqrt(x)),
    labels,
  };
}

export function fadeAt(t) {
  return Math.min(smooth(t / FADE_IN), 1 - smooth((t - (DURATION - FADE_OUT)) / FADE_OUT));
}
