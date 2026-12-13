// Componentes feitos a partir das fotos enviadas: a foto (vista de cima, retificada quando estava em angulo)
// vira o topo da placa, e os componentes maiores da foto ganham relevo (caixas com o topo tirado da mesma foto).
// Cada modulo usa o mesmo referencial do modelo da cena 1 que ele substitui, para encaixar no drone montado.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAT } from '../../cena1/src/models.js';
import espUrl from '../assets/esp32_top.jpg?url';
import mpuUrl from '../assets/mpu6050_top.jpg?url';
import regUrl from '../assets/regulador_top.jpg?url';
import batUrl from '../assets/bateria_top.jpg?url';
import META from '../assets/fotos.json';

const loader = new THREE.TextureLoader();
async function tex(url) {
  const t = await loader.loadAsync(url);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// caixa com UV planar vista de cima: u = x da placa, v = z da placa (topo da imagem = -z).
// top: retangulo da foto [u0,v0,u1,v1] para a face de cima (padrao: o proprio contorno da caixa)
function photoBox(w, d, x0, z0, x1, z1, y0, y1, top) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let u = (x + w / 2) / w, v = (z + d / 2) / d;
    if (top && n.getY(i) > 0.5) {
      const fx = (x - x0) / (x1 - x0), fz = (z - z0) / (z1 - z0);
      u = top[0] + (top[2] - top[0]) * fx; v = top[1] + (top[3] - top[1]) * fz;
    }
    uv.setXY(i, u, 1 - v);
  }
  return g;
}

// placa + relevos (u0,v0,u1,v1,altura) em uma malha so
function photoModule(t, w, d, yBoard, thick, reliefs, extra = []) {
  const geos = [photoBox(w, d, -w / 2, -d / 2, w / 2, d / 2, yBoard, yBoard + thick)];
  const yT = yBoard + thick;
  for (const [u0, v0, u1, v1, h, top] of reliefs)
    geos.push(photoBox(w, d, -w / 2 + u0 * w, -d / 2 + v0 * d, -w / 2 + u1 * w, -d / 2 + v1 * d, yT, yT + h, top));
  for (const e of extra) geos.push(e);
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, envMapIntensity: 0.35 });
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function pins(group, xs, zs, yTop, len) {
  const geo = new THREE.BoxGeometry(0.64, len, 0.64);
  for (const x of xs) for (const z of zs) {
    const m = new THREE.Mesh(geo, MAT.pinMetal);
    m.position.set(x, yTop - len / 2, z); m.castShadow = true;
    group.add(m);
  }
}

// ---------------------------------------------------------------- U1: Wemos D1 Mini ESP32 (foto retificada)
// mesmo referencial do espBoard(): centro do footprint, y = 0 na base do plastico dos headers machos
export async function photoEsp() {
  const t = await tex(espUrl);
  const { w, d, can } = META.esp;          // 30.48 x 36.83, antena em -z
  const g = new THREE.Group();
  const yP = 2.5, tP = 1.2, yT = yP + tP;
  const zc = -19.05 + d / 2;              // a placa vai de z = -19.05 ate 17.78
  const toU = (x) => (x + w / 2) / w, toV = (z) => (z - zc + d / 2) / d;
  const rel = [
    [toU(-9), toV(-18.7), toU(9), toV(6.8), 0.8],                                     // base do modulo + antena
    [toU(-8.6), toV(-12.3), toU(8.6), toV(6.3), 3.1, can],                           // blindagem (topo da foto)
    [toU(-4.6), toV(12.2), toU(3.9), toV(17.6), 2.7],                                // micro USB
    [toU(-10.2), toV(8.0), toU(-6.7), toV(11.5), 0.85],                              // conversor USB-serial
  ];
  const mesh = photoModule(t, w, d, yP, tP, rel);
  mesh.position.z = zc;
  g.add(mesh);
  // headers machos por baixo (plastico + pinos), como no modelo da cena 1
  for (const x of [-11.43, 11.43]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 25.4), MAT.blackPlastic);
    b.position.set(x, 1.25, 0); b.castShadow = true; g.add(b);
  }
  pins(g, [-11.43, 11.43], Array.from({ length: 10 }, (_, i) => -11.43 + i * 2.54), yT + 0.6, 6.6);
  g.userData.topY = yT + 3.1;
  return g;
}

// ---------------------------------------------------------------- U2: MPU-6050 GY-521
// mesmo referencial do mpuModule(-6.40, -8.788): centro do modulo, y = 0 no topo da PCB principal
export async function photoMpu() {
  const t = await tex(mpuUrl);
  const { w, d, reliefs } = META.mpu;
  const g = new THREE.Group();
  g.add(photoModule(t, w, d, 2.5, 1.2, reliefs));
  const pinX = -6.4, pinZ0 = -8.788;
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 20.32), MAT.blackPlastic);
  b.position.set(pinX, 1.25, pinZ0 + 3.5 * 2.54); b.castShadow = true; g.add(b);
  pins(g, [pinX], Array.from({ length: 8 }, (_, i) => pinZ0 + i * 2.54), 3.7 + 0.5, 8.4);
  g.userData.pinX = pinX; g.userData.pinZ0 = pinZ0;
  return g;
}

// ---------------------------------------------------------------- U3: conversor 3,3 V
// mesmo referencial do regulatorModule(): centro do modulo, y = 0 no topo da PCB principal
export async function photoReg() {
  const t = await tex(regUrl);
  const { w, d, reliefs } = META.reg;
  const g = new THREE.Group();
  g.add(photoModule(t, w, d, 0.6, 0.8, reliefs));
  pins(g, [-3.81, 3.81], [-2.54, 2.54], 1.4 + 0.3, 5.0);
  return g;
}

// ---------------------------------------------------------------- bateria: troca a etiqueta pela foto
export async function photoBatteryLabel(battery) {
  const t = await tex(batUrl);
  battery.traverse(o => {
    if (o.isMesh && Array.isArray(o.material) && o.material.length === 6) {
      // grupo 3 = face -y (a etiqueta grande); o UV da face -y espelha z
      const m = o.material[3].clone();
      t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;   // a face -y espelha a foto
      m.map = t; m.color.set(0xffffff);
      o.material = o.material.slice(); o.material[3] = m;
    }
  });
}
