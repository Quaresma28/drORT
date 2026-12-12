// Movimentos de camera: curva Hermite (Catmull-Rom nao uniforme) entre quadros-chave.
// Cada chave: t (s), pos, alvo (tambem e o ponto de foco), fov, faixa de foco (mm, profundidade de campo).
import * as THREE from 'three';

const K = [
  { t: 0.0, pos: [-120, 102, 148], tgt: [0, 0, 0], fov: 30, range: 160, hold: true },  // PCB vazia, plano aberto
  { t: 2.6, pos: [-100, 86, 120], tgt: [-6, 0, -4], fov: 30, range: 120 },
  { t: 4.4, pos: [-92, 58, 30], tgt: [-20, 2, -18], fov: 30, range: 50 },              // MOSFET Q1 / R1
  { t: 6.0, pos: [-40, 62, 38], tgt: [-2, 2, -14], fov: 30, range: 50 },               // capacitores e ferrite
  { t: 7.6, pos: [22, 40, 22], tgt: [0.5, 2, -14], fov: 30, range: 32 },               // regulador U3
  { t: 9.7, pos: [42, 30, 50], tgt: [0.5, 4, 0], fov: 30, range: 32 },                 // MPU
  { t: 11.6, pos: [60, 24, 40], tgt: [0, 5, 0], fov: 30, range: 36 },                  // barras de pino
  { t: 13.6, pos: [52, 26, 56], tgt: [0, 8, 2], fov: 30, range: 36 },                  // ESP descendo
  { t: 15.7, pos: [14, 15, 72], tgt: [0, 6, 2], fov: 30, range: 34, hold: true },      // sanduiche, de frente e baixo: MPU entre as barras, ESP por cima
  { t: 17.0, pos: [52, 42, 66], tgt: [0, 6, 2], fov: 30, range: 46 },
  { t: 18.4, pos: [118, 55, 118], tgt: [36, 4, 36], fov: 30, range: 52 },             // braco: pe e motor
  { t: 20.3, pos: [106, 36, 112], tgt: [40, 6, 41], fov: 30, range: 40 },               // torre e parafusos
  { t: 22.2, pos: [80, 48, 72], tgt: [36, 8, 36], fov: 30, range: 40 },                // fios soldados
  { t: 23.9, pos: [150, 118, 190], tgt: [0, 8, 0], fov: 30, range: 110 },              // helices
  { t: 25.3, pos: [90, 30, 190], tgt: [0, 0, 6], fov: 30, range: 95 },
  { t: 26.9, pos: [-14, -17, 175], tgt: [0, -6, 4], fov: 30, range: 75 },               // bateria por baixo
  { t: 28.5, pos: [128, 62, 172], tgt: [0, 6, 0], fov: 30, range: 190 },
  { t: 35.0, pos: [112, 74, 178], tgt: [0, 5, 0], fov: 30, range: 200, hold: true },   // plano aberto final
];

// caminho de camera a partir de quadros-chave (reaproveitado pelas outras cenas)
export function makeCameraPath(K) {
const vec = k => [...k.pos, ...k.tgt, k.fov, k.range];
const V = K.map(vec);
const N = V[0].length;
const TAN = K.map((k, i) => {
  if (k.hold || i === 0 || i === K.length - 1) return new Array(N).fill(0);
  const a = V[i - 1], b = V[i + 1], dt = K[i + 1].t - K[i - 1].t;
  return a.map((_, j) => (b[j] - a[j]) / dt);
});

return function cameraAt(t) {
  t = Math.min(Math.max(t, K[0].t), K[K.length - 1].t);
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1].t) i++;
  const h = K[i + 1].t - K[i].t;
  const s = (t - K[i].t) / h;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const out = V[i].map((p0, j) => h00 * p0 + h10 * h * TAN[i][j] + h01 * V[i + 1][j] + h11 * h * TAN[i + 1][j]);
  return {
    pos: new THREE.Vector3(out[0], out[1], out[2]),
    target: new THREE.Vector3(out[3], out[4], out[5]),
    focus: new THREE.Vector3(out[3], out[4], out[5]),
    fov: out[6],
    range: out[7],
  };
};
}

export const cameraAt = makeCameraPath(K);
