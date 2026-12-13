// Camera da cena 3: mesma curva suave das outras cenas, em coordenadas esfericas em volta do alvo
// (orbita a gimbal sem cortar caminho por dentro dela).
// yaw: 0 = de frente (lado do JST, +z); 90 = lado esquerdo do drone (+x). elev: graus acima do horizonte.
import * as THREE from 'three';
import { makeCameraPath } from '../../cena1/src/camera.js';

const K = [
  // abertura: a gimbal inteira, girando devagar no quadro
  { t: 0.0, yaw: -48, elev: 24, dist: 620, tgt: [0, -66, 0], range: 380, hold: true },
  { t: 4.3, yaw: -4, elev: 19, dist: 580, tgt: [0, -70, 0], range: 380 },
  // base e cubo
  { t: 5.4, yaw: 28, elev: 13, dist: 330, tgt: [0, -150, 0], range: 150 },
  { t: 7.0, yaw: 44, elev: 15, dist: 310, tgt: [0, -148, 0], range: 150 },
  // suporte do drone: moldura, sapatas, enforca-gatos
  { t: 8.2, yaw: 66, elev: 38, dist: 270, tgt: [8, 4, 0], range: 120 },
  { t: 9.8, yaw: 78, elev: 34, dist: 256, tgt: [8, 4, 0], range: 120 },
  // pivo anel interno -> anel externo (parafuso, arruela) e emenda do anel
  { t: 11.0, yaw: 64, elev: 16, dist: 200, tgt: [104, 0, 38], range: 90 },
  { t: 12.4, yaw: 54, elev: 18, dist: 196, tgt: [104, 0, 38], range: 90 },
  // eixo 1 (roll): quase de frente, um pouco de lado para o eixo aparecer e o braco nao tapar o drone
  { t: 13.6, yaw: 28, elev: 12, dist: 620, tgt: [0, -55, 0], range: 400 },
  { t: 17.2, yaw: 22, elev: 12, dist: 610, tgt: [0, -55, 0], range: 400 },
  // eixo 2 (pitch): quase de lado
  { t: 18.2, yaw: 68, elev: 13, dist: 620, tgt: [0, -55, 0], range: 400 },
  { t: 21.7, yaw: 74, elev: 13, dist: 610, tgt: [0, -55, 0], range: 400 },
  // eixo 3 (yaw): de cima, 3/4
  { t: 22.7, yaw: 40, elev: 40, dist: 650, tgt: [0, -62, 0], range: 420 },
  { t: 26.2, yaw: 32, elev: 41, dist: 640, tgt: [0, -62, 0], range: 420 },
  // de cabeca para baixo e recuperacao: 3/4, perto o bastante para ver as helices
  { t: 27.6, yaw: 50, elev: 26, dist: 620, tgt: [0, 4, 0], range: 360 },
  { t: 33.5, yaw: 34, elev: 20, dist: 600, tgt: [0, 2, 0], range: 360, hold: true },
].map(k => ({ t: k.t, pos: [k.yaw, k.elev, k.dist], tgt: k.tgt, fov: k.fov ?? 30, range: k.range ?? 300, hold: k.hold }));

const path = makeCameraPath(K);

export function cameraAt(t) {
  const c = path(t);
  const yaw = c.pos.x * Math.PI / 180, el = c.pos.y * Math.PI / 180, d = c.pos.z;
  const pos = new THREE.Vector3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(d).add(c.target);
  return { ...c, pos, yawDeg: c.pos.x };
}
