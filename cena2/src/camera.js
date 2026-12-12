// Camera da cena 2: mesma curva suave da cena 1, mas em coordenadas esfericas em volta do alvo,
// para as passagens (3/4 -> frente -> lado) orbitarem o drone sem cortar caminho por dentro dele.
// yaw: 0 = de frente (lado do JST, +z); 90 = lado esquerdo do drone (+x). elev: graus acima do horizonte.
import * as THREE from 'three';
import { makeCameraPath } from '../../cena1/src/camera.js';

const K = [
  { t: 0.0, yaw: -38, elev: 24, dist: 330, tgt: [0, 8, 0], fov: 30, range: 220, hold: true },
  { t: 2.8, yaw: 4, elev: 17, dist: 292, tgt: [8, 6, 0] },
  { t: 4.0, yaw: 24, elev: 13, dist: 280, tgt: [16, 6, 0] },                // roll: 3/4 de frente (eixo frente-tras visivel)
  { t: 10.2, yaw: 32, elev: 12, dist: 276, tgt: [16, 6, 0] },
  { t: 12.0, yaw: 56, elev: 15, dist: 270, tgt: [0, 6, 0] },                // pitch: 3/4 de lado (eixo lado a lado visivel)
  { t: 18.4, yaw: 62, elev: 15, dist: 268, tgt: [0, 6, 0] },
  { t: 20.2, yaw: 30, elev: 50, dist: 330, tgt: [0, 0, 24] },                // yaw: de cima, 3/4 (eixo vertical e giro no plano)
  { t: 26.2, yaw: 22, elev: 51, dist: 326, tgt: [0, 0, 24] },
  { t: 29.0, yaw: 0, elev: 5, dist: 292, tgt: [0, 18, 0], hold: true },     // parte 2: de frente, na altura do drone
  { t: 34.0, yaw: 0, elev: 5, dist: 288, tgt: [0, 18, 0], hold: true },
  { t: 36.2, yaw: 90, elev: 5, dist: 292, tgt: [0, 18, 0], hold: true },    // vista lateral (nariz para a esquerda da tela)
  { t: 41.2, yaw: 90, elev: 5, dist: 288, tgt: [0, 18, 0], hold: true },
  { t: 43.6, yaw: 30, elev: 50, dist: 336, tgt: [0, 6, 32], hold: true },   // yaw: de cima e de frente
  { t: 50.0, yaw: 25, elev: 50, dist: 330, tgt: [0, 6, 32], hold: true },
].map(k => ({ t: k.t, pos: [k.yaw, k.elev, k.dist], tgt: k.tgt, fov: k.fov ?? 30, range: k.range ?? 220, hold: k.hold }));

const path = makeCameraPath(K);

export function cameraAt(t) {
  const c = path(t);
  const yaw = c.pos.x * Math.PI / 180, el = c.pos.y * Math.PI / 180, d = c.pos.z;
  const pos = new THREE.Vector3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(d).add(c.target);
  return { ...c, pos, yawDeg: c.pos.x };
}
