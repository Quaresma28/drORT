// Modelos feitos a mao (procedurais) para as pecas que nao tem modelo 3D no KiCad
// ou que nao estao nos arquivos: ESP32 mini (U1), MPU-6050 GY-521 (U2), regulador XL63020 (U3),
// barras de pino femea, headers machos, motores 8520, helices 74 mm, bateria 903052 2000 mAh,
// velcro, plugue JST XH, fios, parafusos M2 e elasticos.
// Unidade: milimetro. Y para cima. Cada funcao devolve um THREE.Group com origem no ponto de encaixe.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js';

// ---------------------------------------------------------------- materiais
export const MAT = {
  blackPlastic: new THREE.MeshPhysicalMaterial({ color: 0x0d0d0e, roughness: 0.5, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.5 }),
  darkHole: new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.9 }),
  pinMetal: new THREE.MeshStandardMaterial({ color: 0xc9b27a, roughness: 0.32, metalness: 1 }), // pinos dourados
  silver: new THREE.MeshStandardMaterial({ color: 0xd4d7db, roughness: 0.26, metalness: 1 }),
  solder: new THREE.MeshStandardMaterial({ color: 0xb9bcc1, roughness: 0.3, metalness: 1 }),
  brushed: new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.36, metalness: 1 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a25a, roughness: 0.3, metalness: 1 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb5b9bf, roughness: 0.2, metalness: 1 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe3b75a, roughness: 0.25, metalness: 1 }),
  bluePcbEdge: new THREE.MeshStandardMaterial({ color: 0x24406e, roughness: 0.6 }),
  bluePcb: new THREE.MeshPhysicalMaterial({ color: 0x1d56b3, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.35 }),
  blackPcb: new THREE.MeshPhysicalMaterial({ color: 0x111111, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0x9c7a55, roughness: 0.55 }),
  resistor: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.45 }),
  tantalum: new THREE.MeshStandardMaterial({ color: 0xe3a41b, roughness: 0.4 }),
  ferrite: new THREE.MeshStandardMaterial({ color: 0x4a4a4c, roughness: 0.65, metalness: 0.2 }),
  whitePlastic: new THREE.MeshPhysicalMaterial({ color: 0xd8d4c6, roughness: 0.55 }),
  propPlastic: new THREE.MeshPhysicalMaterial({ color: 0x0e0e0f, roughness: 0.5, metalness: 0, specularIntensity: 0.4, side: THREE.DoubleSide }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.85 }),
  wireRed: new THREE.MeshPhysicalMaterial({ color: 0xc8141a, roughness: 0.35, clearcoat: 0.4 }),
  wireBlack: new THREE.MeshPhysicalMaterial({ color: 0x141414, roughness: 0.35, clearcoat: 0.4 }),
  wireBlue: new THREE.MeshPhysicalMaterial({ color: 0x1c3fb8, roughness: 0.35, clearcoat: 0.4 }),
  wireWhite: new THREE.MeshPhysicalMaterial({ color: 0xe8e8e4, roughness: 0.4, clearcoat: 0.3 }),
  foil: new THREE.MeshStandardMaterial({ color: 0xcfd2d6, roughness: 0.32, metalness: 0.9 }),
  shrinkGreen: new THREE.MeshPhysicalMaterial({ color: 0x1f5a44, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
  ledRed: new THREE.MeshStandardMaterial({ color: 0xff2a1a, roughness: 0.3, emissive: 0xff1a0a, emissiveIntensity: 0 }),
  ledGreen: new THREE.MeshStandardMaterial({ color: 0x2fd25a, roughness: 0.3 }),
  pla: new THREE.MeshPhysicalMaterial({ color: 0x5e35a8, roughness: 0.55, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xb79bea) }),
};

// ---------------------------------------------------------------- utilitarios
const D2R = Math.PI / 180;
function mtx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  return m;
}
function norm(g) {
  let h = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k);
  if (!h.attributes.normal) h.computeVertexNormals();
  if (!h.attributes.uv) h.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(h.attributes.position.count * 2), 2));
  h.clearGroups();
  return h;
}
// Junta muitas geometrias pequenas por material (menos draw calls)
export class Kit {
  constructor() { this.byMat = new Map(); }
  add(mat, geo, m = null) {
    const g = norm(geo);
    if (m) g.applyMatrix4(m);
    if (!this.byMat.has(mat)) this.byMat.set(mat, []);
    this.byMat.get(mat).push(g);
    return this;
  }
  box(mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), mtx(x, y, z, rx, ry, rz));
  }
  rbox(mat, w, h, d, r, x, y, z, ry = 0) {
    return this.add(mat, new RoundedBoxGeometry(w, h, d, 2, r), mtx(x, y, z, 0, ry, 0));
  }
  cyl(mat, rt, rb, h, x, y, z, seg = 24, rx = 0, rz = 0) {
    return this.add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), mtx(x, y, z, rx, 0, rz));
  }
  build(group = new THREE.Group()) {
    for (const [mat, list] of this.byMat) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

// placa (PCB) extrudada a partir de um contorno 2D no plano XZ (sy = -z), com furos
function pcbSlab(outline, holes, y0, thick, topMat, edgeMat, bottomMat) {
  const mk = (t, capMat) => {
    const sh = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const [hx, hz, r] of holes) {
      const p = new THREE.Path();
      p.absarc(hx, -hz, r, 0, Math.PI * 2, true);
      sh.holes.push(p);
    }
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 16 });
    g.rotateX(-Math.PI / 2);
    return new THREE.Mesh(g, [capMat, edgeMat]);
  };
  const grp = new THREE.Group();
  const top = mk(thick / 2, topMat); top.position.y = y0 + thick / 2;
  const bot = mk(thick / 2, bottomMat); bot.position.y = y0;
  for (const m of [top, bot]) { m.castShadow = m.receiveShadow = true; grp.add(m); }
  return grp;
}
function texMat(tex, base, wMM, hMM, x0, z0) {
  // mapeia coordenadas do contorno (mm) para a textura: u = (x - x0)/w, v = 1 - (z - z0)/h  ->  sy = -z
  const t = tex.clone();
  t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(1 / wMM, 1 / hMM);
  t.offset.set(-x0 / wMM, 1 + z0 / hMM);
  const m = base.clone();
  m.map = t;
  m.color = new THREE.Color(0xffffff);
  return m;
}
function ring(kit, mat, x, y, z, rIn, rOut) {
  kit.add(mat, new THREE.RingGeometry(rIn, rOut, 24), mtx(x, y, z, -Math.PI / 2));
}
function decal(tex, w, d, x, y, z, ry = 0, rough = 0.5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: rough }));
  m.rotation.set(-Math.PI / 2, 0, ry);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}
function smd0603(kit, x, y, z, ry, body = MAT.ceramic) {
  kit.box(body, 1.0, 0.45, 0.8, x, y + 0.225, z, 0, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const e of [-0.6, 0.6]) kit.box(MAT.silver, 0.3, 0.47, 0.82, x + e * c, y + 0.235, z - e * s, 0, ry);
}

// ---------------------------------------------------------------- barra de pino femea 1x10
// origem: centro da base, apoiada no topo da PCB. Eixo longo = Z.
export function femaleHeader(n = 10, h = 6.0) {
  const k = new Kit();
  const L = n * 2.54;
  k.rbox(MAT.blackPlastic, 2.5, h, L, 0.18, 0, h / 2, 0);
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + 1.27 + i * 2.54;
    k.box(MAT.darkHole, 1.0, 0.05, 1.0, 0, h + 0.005, z);
    k.box(MAT.pinMetal, 0.5, 3.2, 0.3, 0, -1.6, z); // terminal que atravessa a PCB
    k.cyl(MAT.solder, 0.35, 0.95, 0.7, 0, -1.95, z, 16, Math.PI); // solda por baixo
  }
  return k.build();
}

// ---------------------------------------------------------------- ESP32 mini (U1)
// origem: centro do footprint, y = 0 na base do plastico dos headers machos (que apoia no topo da barra femea)
export function espBoard() {
  const g = new THREE.Group();
  const k = new Kit();
  const W = 15.24, ZT = -19.05, ZB = 17.78, C = 2.54;
  const outline = [[-W, ZT + C], [-W + C, ZT], [W - C, ZT], [W, ZT + C], [W, ZB], [-W, ZB]];
  const holes = [];
  const pins = [];
  for (const x of [-13.97, -11.43, 11.43, 13.97]) for (let i = 0; i < 10; i++) {
    const z = -11.43 + i * 2.54;
    holes.push([x, z, 0.5]);
    if (Math.abs(x) < 12) pins.push([x, z]);
  }
  const yP = 2.5; // fundo da placa do ESP
  const tP = 1.2;
  const topMat = texMat(TX.espTopTexture(), MAT.bluePcb, 30.48, 36.83, -15.24, -19.05);
  g.add(pcbSlab(outline, holes, yP, tP, topMat, MAT.bluePcbEdge, MAT.bluePcb));
  const yT = yP + tP;
  // aneis metalizados dos furos
  for (const [x, z] of holes) {
    ring(k, MAT.silver, x, yT + 0.012, z, 0.5, 0.85);
    ring(k, MAT.silver, x, yP - 0.012, z, 0.5, 0.85);
  }
  // headers machos (embaixo do ESP): plastico preto + pinos
  for (const x of [-11.43, 11.43]) {
    k.rbox(MAT.blackPlastic, 2.5, 2.5, 25.4, 0.15, x, 1.25, 0);
    for (let i = 0; i < 10; i++) {
      const z = -11.43 + i * 2.54;
      k.box(MAT.pinMetal, 0.64, 11.0, 0.64, x, yT + 1.4 - 5.5, z); // de y=-5.9 (dentro da femea) ate yT+1.4
      k.cyl(MAT.solder, 0.38, 0.95, 0.75, x, yT + 0.37, z, 16);
    }
  }
  // modulo ESP-WROOM: placa base + antena + blindagem
  const mZ0 = -18.7, mZ1 = 6.8, mW = 18;
  k.box(MAT.blackPcb, mW, 0.8, mZ1 - mZ0, 0, yT + 0.4, (mZ0 + mZ1) / 2);
  const ant = decal(TX.antennaTexture(), mW, 6.2, 0, yT + 0.81, mZ0 + 3.1);
  ant.material.roughness = 0.4;
  g.add(ant);
  const canZ0 = -12.3, canZ1 = 6.3;
  k.rbox(MAT.brushed, 17.2, 2.3, canZ1 - canZ0, 0.25, 0, yT + 0.8 + 1.15, (canZ0 + canZ1) / 2);
  const canTop = decal(TX.wroomCanTexture(), 17.2 - 0.5, canZ1 - canZ0 - 0.5, 0, yT + 0.8 + 2.3 + 0.006, (canZ0 + canZ1) / 2, 0, 0.32);
  canTop.material.metalness = 0.85;
  g.add(canTop);
  // terminais castelados do modulo
  for (let i = 0; i < 13; i++) {
    const z = -8.0 + i * 1.27;
    for (const s of [-1, 1]) k.box(MAT.gold, 0.6, 0.82, 0.55, s * (mW / 2 - 0.05), yT + 0.41, z);
  }
  for (let i = 0; i < 10; i++) k.box(MAT.gold, 0.55, 0.82, 0.6, -5.7 + i * 1.27, yT + 0.41, mZ1 - 0.05);
  // micro USB
  k.rbox(MAT.silver, 7.6, 2.7, 5.4, 0.4, 1.0, yT + 1.35, ZB - 2.6);
  k.box(MAT.darkHole, 6.0, 1.5, 0.4, 1.0, yT + 1.35, ZB + 0.02);
  k.box(MAT.blackPlastic, 5.0, 0.5, 0.6, 1.0, yT + 1.35, ZB - 0.1);
  // botao RST
  k.box(MAT.silver, 3.2, 1.0, 2.2, -12.1, yT + 0.5, 14.5);
  k.box(MAT.whitePlastic, 1.6, 0.6, 1.0, -12.1, yT + 1.25, 14.5);
  // conversor USB-serial (QFN) com marcacao
  k.box(MAT.resistor, 4.0, 0.85, 4.0, -4.2, yT + 0.425, 11.2);
  g.add(decal(TX.markingTexture(['CH9102X', '2316'], 3.6, 3.6, { size: 0.55 }), 3.6, 3.6, -4.2, yT + 0.856, 11.2));
  // regulador (SOT-23-5)
  k.box(MAT.resistor, 2.9, 1.1, 1.6, 6.2, yT + 0.55, 9.6);
  for (const dx of [-0.95, 0, 0.95]) k.box(MAT.silver, 0.4, 0.2, 0.6, 6.2 + dx, yT + 0.1, 8.6);
  for (const dx of [-0.95, 0.95]) k.box(MAT.silver, 0.4, 0.2, 0.6, 6.2 + dx, yT + 0.1, 10.6);
  // LEDs (IO e ON)
  k.box(MAT.silver, 1.6, 0.3, 0.8, 9.6, yT + 0.15, 11.15);
  k.box(MAT.silver, 1.6, 0.3, 0.8, 9.6, yT + 0.15, 14.55);
  const ledIO = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.75), MAT.ledRed.clone());
  ledIO.position.set(9.6, yT + 0.45, 11.15);
  const ledON = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.75), MAT.ledRed.clone());
  ledON.position.set(9.6, yT + 0.45, 14.55);
  g.add(ledIO, ledON);
  g.userData.ledON = ledON;
  // passivos 0603 espalhados
  const pass = [[-8.6, 8.6, 0], [-8.6, 10.2, 0], [2.6, 9.0, 90], [4.2, 12.6, 0], [-1.2, 12.8, 90], [6.4, 13.4, 0], [-7.6, 13.6, 90], [8.8, 8.4, 90], [-1.0, 8.6, 0], [3.6, 7.8, 0]];
  pass.forEach(([x, z, r], i) => smd0603(k, x, yT, z, r * D2R, i % 3 === 0 ? MAT.resistor : MAT.ceramic));
  k.build(g);
  g.userData.topY = yT + 3.1;
  return g;
}

// ---------------------------------------------------------------- MPU-6050 GY-521 (U2)
// origem: centro do modulo (x,z), y = 0 no topo da PCB principal
export function mpuModule(pinX = -6.40, pinZ0 = -8.788) {
  const g = new THREE.Group();
  const k = new Kit();
  const W = 7.62, H = 10.16;
  const outline = [[-W, -H], [W, -H], [W, H], [-W, H]];
  const holes = [];
  for (let i = 0; i < 8; i++) holes.push([pinX, pinZ0 + i * 2.54, 0.5]);
  holes.push([5.3, -7.86, 1.5], [5.3, 7.86, 1.5]);
  const yP = 2.5, tP = 1.2, yT = yP + tP;
  const topMat = texMat(TX.mpuTopTexture(), MAT.bluePcb, 15.24, 20.32, -7.62, -10.16);
  g.add(pcbSlab(outline, holes, yP, tP, topMat, MAT.bluePcbEdge, MAT.bluePcb));
  for (const [x, z, r] of holes) {
    ring(k, r > 1 ? MAT.gold : MAT.silver, x, yT + 0.012, z, r, r + (r > 1 ? 0.9 : 0.35));
  }
  // header macho: espacador preto entre as placas + pinos
  k.rbox(MAT.blackPlastic, 2.5, 2.5, 20.32, 0.15, pinX, 1.25, pinZ0 + 3.5 * 2.54);
  for (let i = 0; i < 8; i++) {
    const z = pinZ0 + i * 2.54;
    k.box(MAT.pinMetal, 0.64, 7.9, 0.64, pinX, yT + 1.4 - 3.95, z); // atravessa a PCB principal
    k.cyl(MAT.solder, 0.38, 0.9, 0.7, pinX, yT + 0.35, z, 16);
    k.cyl(MAT.solder, 0.9, 0.38, 0.7, pinX, -1.6 - 0.35 - 0.04, z, 16); // solda embaixo da PCB principal
  }
  // MPU-6050 (QFN 4x4)
  k.box(MAT.resistor, 4.0, 0.9, 4.0, 0.6, yT + 0.45, 0.5);
  g.add(decal(TX.markingTexture(['INVENSENSE', 'MPU-6050', 'D4M073L81'], 3.7, 3.7, { size: 0.42 }), 3.7, 3.7, 0.6, yT + 0.906, 0.5));
  // capacitor de tantalo amarelo
  k.box(MAT.tantalum, 2.8, 1.9, 3.5, 4.4, yT + 0.95, 0.6);
  k.box(MAT.silver, 2.2, 0.4, 0.5, 4.4, yT + 0.2, -1.3);
  k.box(MAT.silver, 2.2, 0.4, 0.5, 4.4, yT + 0.2, 2.5);
  // regulador SOT-23
  k.box(MAT.resistor, 2.9, 1.0, 1.4, 1.0, yT + 0.5, -7.4);
  // passivos
  [[-1.4, -4.4, 0], [2.4, -4.4, 0], [-1.4, -2.7, 0], [2.4, -2.7, 0]].forEach(([x, z, r]) => smd0603(k, x, yT, z, r, MAT.resistor));
  [[-1.4, 5.0, 0], [2.4, 5.0, 0], [-1.4, 6.7, 0], [2.4, 6.7, 0], [2.4, -6.0, 0]].forEach(([x, z, r]) => smd0603(k, x, yT, z, r, MAT.ceramic));
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.75), MAT.ledGreen);
  led.position.set(-2.2, yT + 0.23, 8.6);
  g.add(led);
  k.build(g);
  g.userData.topY = yT + 1.9;
  return g;
}

// ---------------------------------------------------------------- Regulador XL63020 (U3)
// origem: centro do modulo, y = 0 no topo da PCB principal
export function regulatorModule() {
  const g = new THREE.Group();
  const k = new Kit();
  const W = 5.2, H = 3.95;
  const outline = [[-W, -H], [W, -H], [W, H], [-W, H]];
  const hp = [[-3.81, -2.54], [-3.81, 2.54], [3.81, -2.54], [3.81, 2.54]];
  const holes = hp.map(([x, z]) => [x, z, 0.5]);
  const yP = 0.6, tP = 0.8, yT = yP + tP;
  const topMat = texMat(TX.regTopTexture(), MAT.blackPcb, 10.4, 7.9, -5.2, -3.95);
  g.add(pcbSlab(outline, holes, yP, tP, topMat, MAT.blackPcb, MAT.blackPcb));
  for (const [x, z] of hp) {
    ring(k, MAT.gold, x, yT + 0.012, z, 0.5, 1.25);
    k.box(MAT.pinMetal, 0.6, 5.2, 0.6, x, yT + 1.0 - 2.6, z);
    k.cyl(MAT.solder, 0.35, 0.95, 0.7, x, yT + 0.35, z, 16);
  }
  // indutor (ferrite cinza)
  k.rbox(MAT.ferrite, 3.6, 1.9, 2.4, 0.3, 0, yT + 0.95, -2.3);
  k.box(MAT.silver, 0.6, 1.0, 2.5, -1.9, yT + 0.5, -2.3);
  k.box(MAT.silver, 0.6, 1.0, 2.5, 1.9, yT + 0.5, -2.3);
  // CI
  k.box(MAT.resistor, 2.8, 0.85, 2.2, 0, yT + 0.425, 0.5);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(MAT.silver, 0.3, 0.2, 0.5, -1.05 + i * 0.7, yT + 0.1, 0.5 + s * 1.3);
  // capacitores ceramicos nas pontas
  for (const x of [-4.3, -2.9, 2.9, 4.3]) {
    k.box(MAT.ceramic, 1.2, 1.0, 1.8, x, yT + 0.5, 0);
    k.box(MAT.silver, 1.22, 1.02, 0.35, x, yT + 0.51, -0.85);
    k.box(MAT.silver, 1.22, 1.02, 0.35, x, yT + 0.51, 0.85);
  }
  smd0603(k, -0.9, yT, 2.9, 0, MAT.resistor);
  smd0603(k, 0.9, yT, 2.9, 0, MAT.ceramic);
  k.build(g);
  return g;
}

// ---------------------------------------------------------------- Motor coreless 8520
// origem: eixo do motor, y = 0 no fundo da carcaca
export function motor8520() {
  const k = new Kit();
  k.cyl(MAT.brushed, 4.25, 4.25, 19.2, 0, 9.6, 0, 48);
  k.cyl(MAT.brushed, 3.95, 4.25, 0.5, 0, 19.45, 0, 48); // chanfro de cima
  k.cyl(MAT.brushed, 3.9, 3.9, 0.3, 0, 19.85, 0, 48);
  for (const y of [1.2, 17.6]) k.add(MAT.steel, new THREE.TorusGeometry(4.25, 0.12, 6, 48), mtx(0, y, 0, Math.PI / 2));
  k.cyl(MAT.brass, 1.5, 1.6, 1.1, 0, 20.55, 0, 24);
  k.cyl(MAT.steel, 0.5, 0.5, 5.2, 0, 23.6, 0, 16);
  k.cyl(MAT.blackPlastic, 4.0, 4.0, 0.6, 0, -0.3, 0, 40);
  return k.build();
}

// ---------------------------------------------------------------- Helice 74 mm, 2 pas
// origem: eixo, y = 0 na base do cubo. dir = +1 (anti-horario visto de cima) ou -1
export function propeller(dir = 1) {
  const R = 37, r0 = 2.2, NR = 44, NC = 18;
  const pos = [], idx = [];
  const P = 42; // passo em mm
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const ring = [];
  for (let i = 0; i <= NR; i++) {
    const u = i / NR;
    const r = r0 + (R - r0) * (1 - Math.pow(1 - u, 1.15));
    let c = 3.6 + 7.4 * sm(r0, R * 0.5, r);
    const tipStart = R - 8.5;
    if (r > tipStart) c *= Math.sqrt(Math.max(0, 1 - Math.pow((r - tipStart) / (R - tipStart), 2)));
    c = Math.max(c, 0.25);
    const th = Math.min(38 * D2R, Math.atan(P / (2 * Math.PI * r)));
    const thick = 1.25 - 0.75 * (r - r0) / (R - r0);
    const sweep = 3.2 * Math.pow((r - r0) / (R - r0), 2); // pa curvada para tras
    ring.push({ r, c, th, thick, sweep });
  }
  // superficie de cima (s de 0..1, LE -> TE) e de baixo
  for (const side of [1, -1]) {
    for (const q of ring) {
      for (let j = 0; j <= NC; j++) {
        const s = j / NC;
        const cc = (s - 0.42) * q.c; // posicao ao longo da corda (LE em s=0)
        const camber = 0.055 * q.c * (1 - Math.pow(2 * s - 1, 2));
        const half = 0.5 * q.thick * Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 2)) ) + 0.04;
        const n = camber + side * half; // deslocamento normal a corda
        // corda no plano (t,y) rotacionada pelo angulo de passo: LE mais alto e para -t
        const tt = cc * Math.cos(q.th) - n * Math.sin(q.th) + q.sweep;
        const yy = -cc * Math.sin(q.th) + n * Math.cos(q.th);
        pos.push(q.r, yy, tt);
      }
    }
  }
  const row = NC + 1, sideOff = (NR + 1) * row;
  for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
    const a = i * row + j, b = a + row, c = a + 1, d = b + 1;
    idx.push(a, c, b, b, c, d); // cima
    idx.push(sideOff + a, sideOff + b, sideOff + c, sideOff + b, sideOff + d, sideOff + c); // baixo
  }
  // fecha a ponta e a raiz
  for (let j = 0; j < NC; j++) {
    const a = NR * row + j;
    idx.push(a, sideOff + a, a + 1, a + 1, sideOff + a, sideOff + a + 1);
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setIndex(idx);
  if (dir < 0) { blade.scale(1, 1, -1); const ix = blade.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  blade.computeVertexNormals();
  const k = new Kit();
  const yb = 2.4;
  k.add(MAT.propPlastic, blade, mtx(0, yb, 0));
  k.add(MAT.propPlastic, blade, mtx(0, yb, 0, 0, Math.PI, 0));
  k.cyl(MAT.propPlastic, 2.6, 2.8, 4.6, 0, 2.3, 0, 32);
  k.cyl(MAT.propPlastic, 1.6, 2.6, 1.0, 0, 5.1, 0, 32);
  k.cyl(MAT.darkHole, 0.55, 0.55, 0.2, 0, 5.62, 0, 12);
  return k.build();
}

// ---------------------------------------------------------------- Parafuso M2 (cabeca)
export function screwM2(len = 8) {
  const k = new Kit();
  k.cyl(MAT.silver, 1.8, 1.8, 1.2, 0, 0.6, 0, 32);
  k.add(MAT.silver, new THREE.SphereGeometry(1.8, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), mtx(0, 1.2, 0, 0, 0, 0, 1).multiply(new THREE.Matrix4().makeScale(1, 0.35, 1)));
  k.add(MAT.darkHole, new THREE.CylinderGeometry(0.75, 0.75, 0.5, 6), mtx(0, 1.62, 0));
  k.cyl(MAT.steel, 0.95, 0.95, len, 0, -len / 2, 0, 16);
  return k.build();
}

// ---------------------------------------------------------------- Elastico em volta do pe (contorno do bloco)
// no referencial do suporte (scad): +X para o centro do drone. Devolve geometria em mm, plano XY do scad.
export function elasticLoop() {
  const pts = [];
  const r = 5.56 + 0.45, yh = 5.58 + 0.45, xr = 13.86 + 0.45, cr = 1.2;
  for (let a = 90; a <= 270; a += 6) pts.push(new THREE.Vector3(r * Math.cos(a * D2R), r * Math.sin(a * D2R), 0));
  // lado de baixo ate o canto direito
  for (let a = 270; a <= 360; a += 15) pts.push(new THREE.Vector3(xr - cr + cr * Math.cos(a * D2R), -yh + cr + cr * Math.sin(a * D2R), 0));
  for (let a = 0; a <= 90; a += 15) pts.push(new THREE.Vector3(xr - cr + cr * Math.cos(a * D2R), yh - cr + cr * Math.sin(a * D2R), 0));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  return new THREE.TubeGeometry(curve, 160, 0.42, 10, true);
}

// ---------------------------------------------------------------- Fio (tubo ao longo de pontos)
export function wireGeo(points, radius = 0.42, seg = 80) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  return new THREE.TubeGeometry(curve, seg, radius, 10, false);
}

// ---------------------------------------------------------------- Bateria LiPo 1S 3,7 V 2000 mAh 25C (903052)
// 52 x 30 x 9 mm. Origem: centro do topo do velcro (encosta na face de baixo da PCB).
export function batteryPack() {
  const g = new THREE.Group();
  const L = 52, Wd = 30, T = 9, V = 1.4;
  const yC = -V - T / 2;
  // corpo com etiqueta: 6 materiais (BoxGeometry: +x,-x,+y,-y,+z,-z)
  const body = new RoundedBoxGeometry(L, T, Wd, 3, 1.2);
  const lab = TX.batteryLabelTexture();
  const plain = TX.plainLabelTexture(52, 30, []);
  const sideTex = TX.plainLabelTexture(52, 9, ['903052  3.7V 2000mAh']);
  const labelMat = (t) => new THREE.MeshPhysicalMaterial({ map: t, color: 0xd6d6d2, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.45 });
  const mats = [MAT.shrinkGreen, MAT.foil, labelMat(plain), labelMat(lab), labelMat(sideTex), labelMat(sideTex)];
  const mesh = new THREE.Mesh(body, mats);
  // a etiqueta grande fica virada para baixo (vista por baixo do drone)
  mesh.position.set(0, yC, 0);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  // RoundedBoxGeometry nao preserva grupos: monta grupos por normal dominante
  assignBoxGroups(body);
  const k = new Kit();
  // termo-retratil verde na ponta +x (onde saem os fios)
  k.rbox(MAT.shrinkGreen, 4.6, T + 0.3, Wd + 0.3, 1.3, L / 2 - 2.1, yC, 0);
  // velcro: duas camadas
  const fz = TX.fuzzTexture();
  fz.wrapS = fz.wrapT = THREE.RepeatWrapping; fz.repeat.set(3, 1.5);
  const velA = new THREE.Mesh(new RoundedBoxGeometry(40, 0.7, 20, 2, 0.25), new THREE.MeshPhysicalMaterial({ map: fz, color: 0xffffff, roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x404040) }));
  velA.position.set(0, -0.35, 0);
  const velB = new THREE.Mesh(new RoundedBoxGeometry(40, 0.7, 20, 2, 0.25), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.95 }));
  velB.position.set(0, -1.05, 0);
  for (const m of [velA, velB]) { m.castShadow = m.receiveShadow = true; g.add(m); }
  k.build(g);
  return g;
}
function assignBoxGroups(geo) {
  // reordena os triangulos em 6 grupos pela normal dominante (+x,-x,+y,-y,+z,-z)
  const ng = geo.index ? geo.toNonIndexed() : geo;
  const pos = ng.attributes.position, nor = ng.attributes.normal, uv = ng.attributes.uv;
  const buckets = [[], [], [], [], [], []];
  const n = new THREE.Vector3();
  for (let t = 0; t < pos.count; t += 3) {
    n.set(0, 0, 0);
    for (let v = 0; v < 3; v++) n.add(new THREE.Vector3().fromBufferAttribute(nor, t + v));
    const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const a = ax.indexOf(Math.max(...ax));
    const s = (a === 0 ? n.x : a === 1 ? n.y : n.z) >= 0 ? 0 : 1;
    buckets[a * 2 + s].push(t);
  }
  const P = [], N = [], U = [];
  const box = new THREE.Box3().setFromBufferAttribute(pos);
  const size = box.getSize(new THREE.Vector3());
  geo.clearGroups();
  let start = 0;
  buckets.forEach((list, gi) => {
    for (const t of list) for (let v = 0; v < 3; v++) {
      const i = t + v;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      P.push(x, y, z); N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      // UV planar por face
      let u = 0, w = 0;
      const fx = (x - box.min.x) / size.x, fy = (y - box.min.y) / size.y, fz = (z - box.min.z) / size.z;
      if (gi === 2) { u = fx; w = fz; }            // +y
      else if (gi === 3) { u = fx; w = 1 - fz; }   // -y (vista por baixo)
      else if (gi === 4) { u = fx; w = fy; }       // +z
      else if (gi === 5) { u = 1 - fx; w = fy; }   // -z
      else if (gi === 0) { u = 1 - fz; w = fy; }
      else { u = fz; w = fy; }
      U.push(u, w);
    }
    geo.addGroup(start, list.length * 3, gi);
    start += list.length * 3;
  });
  geo.setIndex(null);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
}

// ---------------------------------------------------------------- Plugue JST XH femea (lado da bateria)
// origem: centro do topo do plugue (a face que entra no conector J5)
export function jstPlug() {
  const k = new Kit();
  k.rbox(MAT.whitePlastic, 6.3, 6.0, 4.1, 0.3, 0, -3.0, 0);
  k.box(MAT.whitePlastic, 1.6, 1.2, 0.8, 0, -1.4, 2.35);
  for (const x of [-1.25, 1.25]) k.box(MAT.darkHole, 1.0, 0.05, 1.0, x, 0.005, 0);
  return k.build();
}
