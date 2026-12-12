// Drone montado (compartilhado entre as cenas): placa do KiCad, componentes, suportes impressos,
// motores, helices, bateria. Cada peca fica em parts[nome], ja na posicao final.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { mergeGeometries, toCreasedNormals, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as M from './models.js';

// ------------------------------------------------------------ constantes da placa (mm)
export const TOP = 1.56;          // topo da PCB (KiCad GLB: corpo 0..1.51, mascara 1.56)
export const BOT = -0.05;                // face de baixo
export const MOTORS = [                  // centro dos furos dos motores (ajuste de circulo no Edge.Cuts)
  // pads M+ / M- de cada footprint MotorA-MotorB (pad 1, pad 2), lidos do .kicad_pcb
  { ref: 'J1', x: -43.044, z: -43.068, dir: -1, wires: ['wireWhite', 'wireBlack'], pads: [[-27.060, -30.799], [-30.652, -27.207]] },
  { ref: 'J2', x: 43.048, z: -43.068, dir: 1, wires: ['wireRed', 'wireBlue'], pads: [[30.486, -26.942], [26.894, -30.534]] },
  { ref: 'J3', x: 43.046, z: 43.020, dir: -1, wires: ['wireWhite', 'wireBlack'], pads: [[27.257, 30.834], [30.849, 27.242]] },
  { ref: 'J4', x: -43.045, z: 43.019, dir: 1, wires: ['wireRed', 'wireBlue'], pads: [[-30.671, 26.866], [-27.079, 30.458]] },
];

const gltf = new GLTFLoader();
const stl = new STLLoader();
let boardGroup;
const BOARD_MATS = {
  copper: new THREE.MeshStandardMaterial({ color: 0xc4c7cc, metalness: 1, roughness: 0.34 }),
  silk: new THREE.MeshStandardMaterial({ color: 0xdcdcd8, roughness: 0.85, envMapIntensity: 0.5 }),
  mask: new THREE.MeshPhysicalMaterial({ color: 0x43146f, roughness: 0.55, specularIntensity: 0.3, clearcoat: 0.15, clearcoatRoughness: 0.5, transparent: true, opacity: 0.9, envMapIntensity: 0.25 }),
  body: new THREE.MeshStandardMaterial({ color: 0x2a1840, roughness: 0.7 }),
};
function classifyBoardMat(m) {
  const c = m.color;
  if (c.r > 0.9 && c.g > 0.9) return 'silk';
  if (c.r > 0.5 && c.b < 0.1) return 'copper';
  if (c.g > c.r && c.r < 0.2) return 'mask';
  return 'body';
}
function cleanGeo(g, matrix) {
  let h = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal') h.deleteAttribute(k);
  h.applyMatrix4(matrix);
  if (!h.attributes.normal) h.computeVertexNormals();
  return h;
}
async function loadBoard() {
  const g = await gltf.loadAsync('models/board.glb');
  const root = g.scene; root.scale.setScalar(1000); root.updateMatrixWorld(true);
  const lists = { copper: [], silk: [], mask: [], body: [] };
  root.traverse(o => { if (o.isMesh) lists[classifyBoardMat(o.material)].push(cleanGeo(o.geometry, o.matrixWorld)); });
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), BOARD_MATS[k]);
    mesh.castShadow = k !== 'mask';
    mesh.receiveShadow = true;
    mesh.name = 'board_' + k;
    if (k === 'mask') mesh.renderOrder = 1;
    boardGroup.add(mesh);
  }
}

const COMP_MATS = {
  tin: new THREE.MeshStandardMaterial({ color: 0xd5d8dc, metalness: 1, roughness: 0.3 }),
  black: new THREE.MeshPhysicalMaterial({ color: 0x111112, roughness: 0.52, clearcoat: 0.1 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0x8f6c48, roughness: 0.6 }),
  ferrite: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.55 }),
  cream: new THREE.MeshPhysicalMaterial({ color: 0xcfc8b2, roughness: 0.55 }),
};
function compMat(ref, m) {
  const c = m.color;
  const lum = (c.r + c.g + c.b) / 3;
  if (lum < 0.05) return COMP_MATS.black;
  if (c.r > 0.1 && c.r < 0.2 && c.b < 0.06) return ref.startsWith('FB') ? COMP_MATS.ferrite : COMP_MATS.ceramic;
  if (lum > 0.7 && (ref.startsWith('R') || ref.startsWith('J'))) return COMP_MATS.cream;
  return COMP_MATS.tin;
}
async function loadComponent(ref) {
  const g = await gltf.loadAsync(`models/comp_${ref}.glb`);
  const root = g.scene; root.scale.setScalar(1000); root.updateMatrixWorld(true);
  let node = null; root.traverse(o => { if (o.name === ref) node = o; });
  const inv = node.matrixWorld.clone().invert();
  const byMat = new Map();
  node.traverse(o => {
    if (!o.isMesh) return;
    const mat = compMat(ref, o.material);
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(cleanGeo(o.geometry, inv.clone().multiply(o.matrixWorld)));
  });
  const grp = new THREE.Group();
  node.matrixWorld.decompose(grp.position, grp.quaternion, grp.scale);
  for (const [mat, list] of byMat) {
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    grp.add(mesh);
  }
  grp.name = ref;
  return grp;
}

async function loadSTL(url) {
  const geo = await stl.loadAsync(url);
  geo.deleteAttribute('normal');
  const merged = mergeVertices(geo, 1e-4);
  return toCreasedNormals(merged, 35 * Math.PI / 180);
}

// suporte: transforma do referencial do .scad (z=0 no topo da PCB, +X para o centro) para a placa
function supportFrame(mx, mz) {
  const ux = -mx, uz = -mz; const L = Math.hypot(ux, uz);
  const u = new THREE.Vector3(ux / L, 0, uz / L);           // scad +X
  const v = new THREE.Vector3(u.z, 0, -u.x);                 // scad +Y (sem espelhar)
  const up = new THREE.Vector3(0, 1, 0);                     // scad +Z
  const m = new THREE.Matrix4().makeBasis(u, v, up);
  m.setPosition(mx, TOP, mz);
  return m;
}

// ------------------------------------------------------------ monta todas as pecas
export const parts = {}; // nome -> Object3D (posicao final guardada em userData.final)
function place(obj, name) {
  obj.userData.finalPos = obj.position.clone();
  obj.userData.finalQuat = obj.quaternion.clone();
  obj.userData.finalScale = obj.scale.clone();
  obj.name = name;
  parts[name] = obj;
  boardGroup.add(obj);
  return obj;
}

async function buildParts() {
  // componentes com modelo da biblioteca KiCad
  const refs = ['Q1', 'Q2', 'Q3', 'Q4', 'R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'FB1', 'J5'];
  const comps = await Promise.all(refs.map(loadComponent));
  // J5 vai na face de cima, deitado com a boca virada para a frente (+z), como no drone real
  // (no arquivo esta em B.Cu, vertical): espelha para cima e deita 90 graus
  const j5 = comps[refs.indexOf('J5')];
  j5.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI));
  j5.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
  j5.position.set(0, 0, 0); j5.updateMatrixWorld(true);
  const j5box = new THREE.Box3().setFromObject(j5);
  const J5_MOUTH_Z = 19.4; // boca do conector quase na borda da frente (borda em z = 19.76)
  j5.position.set(0.174 - (j5box.min.x + j5box.max.x) / 2, TOP - j5box.min.y, J5_MOUTH_Z - j5box.max.z);
  const J5_CY = TOP + (j5box.max.y - j5box.min.y) / 2; // altura do centro da boca
  comps.forEach((c, i) => place(c, refs[i]));
  // marcacao do MOSFET (topo do encapsulamento TO-252, 2.32 mm) e do resistor (0.45 mm)
  for (const q of ['Q1', 'Q2', 'Q3', 'Q4']) {
    const d = decalMesh(['100N03A', 'UMW 2020'], 5.6, 4.2, 0.62);
    d.position.set(-0.7 / 1000, 2.322 / 1000, 0); d.scale.setScalar(1 / 1000); d.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    parts[q].add(d);
  }
  for (const r of ['R1', 'R2', 'R3', 'R4']) {
    const d = decalMesh(['103'], 1.3, 0.9, 0.55);
    d.position.set(0, 0.452 / 1000, 0); d.scale.setScalar(1 / 1000); d.rotation.set(-Math.PI / 2, 0, 0);
    parts[r].add(d);
  }

  // U3 regulador (modelado a mao)
  const u3 = M.regulatorModule(); u3.position.set(0.555, TOP, -14.584); place(u3, 'U3');
  // U2 MPU-6050 (modelado a mao): centro do modulo (0.22, 1.14)
  const u2 = M.mpuModule(-6.181 - 0.219, -7.648 - 1.142); u2.position.set(0.219, TOP, 1.142); place(u2, 'U2');
  // barras de pino femea (1x10), uma de cada lado do MPU, nos pinos do U1
  const hL = M.femaleHeader(10, 6.0); hL.position.set(-11.261, TOP, 0.456); place(hL, 'HDR_L');
  const hR = M.femaleHeader(10, 6.0); hR.position.set(11.599, TOP, 0.456); place(hR, 'HDR_R');
  // U1 ESP32 mini (modelado a mao) em cima das barras
  const u1 = M.espBoard(); u1.position.set(0.169, TOP + 6.0, 0.456); place(u1, 'U1');

  // suportes impressos (STL), motores, parafusos, elasticos, helices
  const [torreG, peG] = await Promise.all([loadSTL('stl/torre.stl'), loadSTL('stl/pe.stl')]);
  // pe: impresso de cabeca para baixo -> volta para a posicao de montagem
  peG.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI));
  peG.translate(0, 0, -1.6);
  const elastic = M.elasticLoop();
  MOTORS.forEach((mo, i) => {
    const F = supportFrame(mo.x, mo.z);
    const fq = new THREE.Quaternion(); F.decompose(new THREE.Vector3(), fq, new THREE.Vector3());
    const mk = (geo, mat, name) => {
      const m = new THREE.Mesh(geo, mat.clone()); m.castShadow = m.receiveShadow = true;
      const grp = new THREE.Group(); grp.add(m);
      F.decompose(grp.position, grp.quaternion, grp.scale);
      return place(grp, name);
    };
    mk(peG, M.MAT.pla, 'PE' + i);
    mk(torreG, M.MAT.pla, 'TORRE' + i);
    const el = mk(elastic, M.MAT.rubber, 'ELASTIC' + i);
    el.children[0].position.z = -5.2; // altura no bloco do pe (scad z)
    // motor: fundo da carcaca em z = -4.5 (scad)
    const mot = M.motor8520(); mot.position.set(mo.x, TOP - 4.5, mo.z); mot.rotation.y = i * 1.3; place(mot, 'MOTOR' + i);
    // parafusos: 2x M2x8 na base da torre, 1x M2x5 no furo do meio
    const local = [[6.93, -3.26, 1.8, 8], [6.96, 3.24, 1.8, 8], [11.53, 0.01, 0.0, 5]];
    local.forEach(([sx, sy, sz, len], j) => {
      const p = new THREE.Vector3(sx, sy, sz).applyMatrix4(F);
      const s = M.screwM2(len); s.position.copy(p); s.rotation.y = j * 0.7 + i; place(s, `SCREW${i}_${j}`);
    });
    // helice: base do cubo 0.5 mm acima do topo do motor (scad z = 16)
    const pr = M.propeller(mo.dir); pr.position.set(mo.x, TOP + 16.0, mo.z); pr.rotation.y = [0.5, 2.1, 1.2, 2.7][i]; place(pr, 'PROP' + i);
    // fios do motor: sobem pelos furos ao lado da torre e vao ate os pads M+ / M- (J1..J4)
    const holes = [[11.47, -3.30], [11.51, 3.28]].map(([sx, sy]) => new THREE.Vector3(sx, sy, 0).applyMatrix4(F));
    const pads = motorPads(mo, holes);
    pads.forEach((pad, j) => {
      const h = holes[j];
      const mid = h.clone().lerp(pad, 0.5);
      const pts = [[h.x, TOP - 1.0, h.z], [h.x, TOP + 1.6, h.z], [mid.x, TOP + 3.4, mid.z], [pad.x, TOP + 1.8, pad.z], [pad.x, TOP + 0.2, pad.z]];
      const w = new THREE.Mesh(M.wireGeo(pts, 0.45, 90), M.MAT[mo.wires[j]]);
      w.castShadow = w.receiveShadow = true;
      w.geometry.userData.fullCount = w.geometry.index.count;
      const grp = new THREE.Group(); grp.add(w); place(grp, `WIRE${i}_${j}`);
      const blob = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.MAT.solder);
      blob.scale.y = 0.55; blob.position.set(pad.x, TOP, pad.z); blob.castShadow = true;
      place(blob, `SOLDER${i}_${j}`);
    });
  });

  // bateria + velcro (por baixo, eixo longo de tras para a frente, ponta dos fios virada para o J5)
  const bat = M.batteryPack(); bat.position.set(0, BOT, 2.0); bat.rotation.y = -Math.PI / 2; place(bat, 'BATTERY');
  // plugue JST entra no J5 pela frente; os fios saem para a frente, passam pela borda e descem ate a bateria
  const plug = M.jstPlug(); plug.position.set(0.174, J5_CY, J5_MOUTH_Z - 3.6); plug.rotation.x = -Math.PI / 2; place(plug, 'PLUG');
  [[1.424, 'wireRed', 1.3], [-1.076, 'wireBlack', -1.3]].forEach(([x, mat, xe], j) => {
    const z0 = J5_MOUTH_Z + 1.0;
    const pts = [[x, J5_CY, z0], [x, J5_CY, z0 + 3.5], [(x + xe) / 2, J5_CY - 1.2, z0 + 7.5], [xe, -1.5, 31.2],
      [xe, -6.5, 32.2], [xe, -9.6, 31.2], [xe, -8.2, 29.4], [xe, -6.4, 28.2], [xe, -6.0, 26.8]];
    const w = new THREE.Mesh(M.wireGeo(pts, 0.55, 140), M.MAT[mat]);
    w.castShadow = w.receiveShadow = true;
    w.geometry.userData.fullCount = w.geometry.index.count;
    const grp = new THREE.Group(); grp.add(w); place(grp, 'BATWIRE' + j);
  });
}

function motorPads(mo, holes) {
  // cada furo de fio vai para o pad mais proximo
  const pads = mo.pads.map(([x, z]) => new THREE.Vector3(x, TOP, z));
  const d0 = holes[0].distanceTo(pads[0]) + holes[1].distanceTo(pads[1]);
  const d1 = holes[0].distanceTo(pads[1]) + holes[1].distanceTo(pads[0]);
  return d0 <= d1 ? pads : [pads[1], pads[0]];
}

function decalMesh(lines, w, d, size) {
  const c = document.createElement('canvas');
  const px = 64; c.width = w * px; c.height = d * px;
  const g = c.getContext('2d');
  g.fillStyle = '#121213'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#9a9a9a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${size * px}px Arial, "Liberation Sans", sans-serif`;
  lines.forEach((s, i) => g.fillText(s, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * size * px * 1.3));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
  m.receiveShadow = true;
  return m;
}

// monta o drone inteiro dentro de boardGroup (frente = +z, lado do conector JST)
export async function buildDrone(group) {
  boardGroup = group;
  await loadBoard();
  await buildParts();
  return parts;
}
