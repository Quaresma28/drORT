// drORT - Esquematico 3D: as pecas (feitas a partir das fotos e dos modelos do KiCad) aparecem na disposicao
// do esquematico, as ligacoes sao desenhadas rede por rede, tudo funciona junto numa vista planificada e,
// no fim, cada peca voa para o seu lugar e monta o drone. Tudo e funcao de t (s).
import * as THREE from 'three';
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import fotoReal from '../assets/drone_real_lado.jpg?url';
import {
  scene, camera, renderer, fadeQuad, shadowFloor, key, rim, fill, buildEnvironment, buildComposer, composer, dof, bloom,
  applyCamera, start, showError, W, H, SS,
} from '../../cena1/src/stage.js';
import { buildDrone, MOTORS } from '../../cena1/src/drone.js';
import { MAT } from '../../cena1/src/models.js';
import { photoEsp, photoMpu, photoReg, photoBatteryLabel } from './fotos.js';
import {
  POSE, NETS, GROUPS, REFS, WY, TABLE_Y, DURATION, T_INTRO, T_GROUP, T_NET, T_GROUPS0, T_NETS0, T_LIVE0, T_ASM0, T_END0, T_LIVE, T_ASM,
} from './layout.js';

const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease = x => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const backOut = x => { x = clamp01(x); const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const win = (t, a, b, fi = 0.4, fo = 0.4) => smooth((t - a) / fi) * (1 - smooth((t - b + fo) / fo));
const D2R = Math.PI / 180;

// ------------------------------------------------------------ palco
scene.background = new THREE.Color(0x06070a);
scene.getObjectByName('halo').visible = false;
shadowFloor.position.y = TABLE_Y;
shadowFloor.geometry = new THREE.CircleGeometry(700, 64);
shadowFloor.material.opacity = 0.42;
Object.assign(key.shadow.camera, { left: -230, right: 230, top: 230, bottom: -230, near: 50, far: 900 });
key.position.set(-160, 420, 260); key.intensity = 1.25;
rim.intensity = 900; fill.intensity = 0.2;
key.shadow.camera.updateProjectionMatrix();
camera.far = 6000;

// mesa: folha escura com pontos de grade (como a folha do KiCad), sumindo nas bordas
{
  const c = document.createElement('canvas'); c.width = c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#07080c'; g.fillRect(0, 0, 2048, 2048);
  const px = 2048 / 1000;   // 1000 mm de lado
  for (let x = 0; x <= 1000; x += 10) for (let z = 0; z <= 1000; z += 10) {
    const r = Math.hypot(x - 500, z - 500) / 500;
    const a = 0.5 * (1 - smooth((r - 0.35) / 0.6));
    if (a <= 0.01) continue;
    g.fillStyle = `rgba(120,132,160,${a * (x % 50 === 0 && z % 50 === 0 ? 0.9 : 0.45)})`;
    const s = x % 50 === 0 && z % 50 === 0 ? 2.6 : 1.6;
    g.fillRect(x * px - s / 2, z * px - s / 2, s, s);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.rotation.x = -Math.PI / 2; m.position.set(-8, TABLE_Y - 0.2, 14);
  m.name = 'table';
  scene.add(m);
}

const boardGroup = new THREE.Group(); scene.add(boardGroup);
const wiresGroup = new THREE.Group(); scene.add(wiresGroup);

// ------------------------------------------------------------ redes (fios, juncoes, simbolos de terra, pulsos)
const NET = [];   // por rede: {meshes:[{mesh, count}], joints:[], grounds:[], mat, curves:[{curve,len}], pulses}
function buildNets() {
  for (const n of NETS) {
    const col = new THREE.Color(n.color);
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.4, metalness: 0.1, transparent: true });
    const N = { def: n, mat, tubes: [], joints: [], grounds: [], curves: [] };
    for (const path of n.paths) {
      const cp = new THREE.CurvePath();
      for (let i = 0; i < path.length - 1; i++)
        cp.add(new THREE.LineCurve3(new THREE.Vector3(path[i][0], WY, path[i][1]), new THREE.Vector3(path[i + 1][0], WY, path[i + 1][1])));
      const len = cp.getLength();
      const geo = new THREE.TubeGeometry(cp, Math.max(8, Math.round(len * 1.5)), n.key === 'gnd' ? 0.7 : 0.85, 8, false);
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true;
      wiresGroup.add(mesh);
      N.tubes.push({ mesh, count: geo.index.count });
      N.curves.push({ curve: cp, len });
    }
    for (const [x, z] of n.joints) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 12), mat); s.position.set(x, WY, z); s.castShadow = true;
      wiresGroup.add(s); N.joints.push(s);
    }
    for (const [x, z, dir] of n.grounds || []) {
      // simbolo de terra deitado na folha: tres barras cada vez menores
      const grp = new THREE.Group(); grp.position.set(x, WY, z);
      [[8, 0], [5.2, 2.1], [2.4, 4.2]].forEach(([w, dz]) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, 1.1), mat); b.position.z = dir * dz; b.castShadow = true; grp.add(b);
      });
      wiresGroup.add(grp); N.grounds.push(grp);
    }
    if (n.flow) {
      const per = N.curves.map(c => Math.max(1, Math.round(c.len / 16)));
      const total = per.reduce((a, b) => a + b, 0);
      const pm = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(3.2), transparent: true, depthWrite: false });
      const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1.55, 14, 10), pm, total);
      inst.frustumCulled = false; wiresGroup.add(inst);
      N.pulses = { inst, per, mat: pm };
    }
    NET.push(N);
  }
}

// fios da bateria ate o plugue (so no esquematico): mesmas pontas dos fios do drone montado,
// levadas para a pose do esquematico da bateria e do plugue, ligadas por uma curva suave
const batLeads = new THREE.Group(); scene.add(batLeads);
function toSchem(name, v, isDir) {
  const S = SCHEM[name], F = parts[name].userData;
  const q = S.quat.clone().multiply(F.finalQuat.clone().invert());
  if (isDir) return v.clone().applyQuaternion(q).normalize();
  return v.clone().sub(F.finalPos).applyQuaternion(q).multiplyScalar(S.scale.x / F.finalScale.x).add(S.pos);
}
function buildLeads() {
  [0, 1].forEach(j => {
    const src = parts['BATWIRE' + j].children[0];
    const path = src.geometry.parameters.path;
    const a = toSchem('PLUG', path.getPoint(0)), ta = toSchem('PLUG', path.getTangent(0), true);
    const b = toSchem('BATTERY', path.getPoint(1)), tb = toSchem('BATTERY', path.getTangent(1), true);
    const k = a.distanceTo(b) * 0.42;
    const curve = new THREE.CubicBezierCurve3(a, a.clone().addScaledVector(ta, k).add(new THREE.Vector3(0, -2, 0)),
      b.clone().addScaledVector(tb, -k).add(new THREE.Vector3(0, -2, 0)), b);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.85, 10), src.material);
    mesh.castShadow = true; mesh.geometry.userData.fullCount = mesh.geometry.index.count;
    batLeads.add(mesh);
  });
}

// ------------------------------------------------------------ pecas
let parts, boardMeshes = [], blur = [];
const SCHEM = {};        // nome -> {pos, quat, scale}
const ROLE = {};         // nome -> {appear, fly0, flyDur, kind}

function setupParts() {
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  for (const [name, [x, y, z, s, rx, ry, rz]] of Object.entries(POSE)) {
    const p = parts[name]; if (!p) continue;
    e.set(rx, ry, rz, 'YXZ'); q.setFromEuler(e);
    SCHEM[name] = { pos: new THREE.Vector3(x, y, z), quat: q.clone().multiply(p.userData.finalQuat), scale: p.userData.finalScale.clone().multiplyScalar(s) };
  }
  // o plugue fica encaixado no J5, na mesma posicao relativa do drone montado
  {
    const J = SCHEM.J5, jf = parts.J5.userData, pf = parts.PLUG.userData;
    const ext = J.quat.clone().multiply(jf.finalQuat.clone().invert()), k = J.scale.x / jf.finalScale.x;
    SCHEM.PLUG = { pos: pf.finalPos.clone().sub(jf.finalPos).applyQuaternion(ext).multiplyScalar(k).add(J.pos),
      quat: ext.clone().multiply(pf.finalQuat), scale: pf.finalScale.clone().multiplyScalar(k) };
  }
  // quando cada peca aparece no esquematico
  GROUPS.forEach((G, gi) => G.parts.forEach((name, k) => {
    ROLE[name] = { appear: T_GROUPS0 + gi * T_GROUP + 0.25 + k * 0.12 };
  }));
  // montagem: ordem e instante (relativo ao inicio da montagem)
  const order = [
    [['C1', 'C2', 'C3', 'FB1'], 2.6, 0.15], [['Q1', 'Q2', 'Q3', 'Q4', 'R1', 'R2', 'R3', 'R4'], 3.3, 0.1], [['U3'], 4.3, 0],
    [['HDR_L', 'HDR_R'], 5.0, 0.15], [['U2'], 5.6, 0], [['U1'], 6.5, 0],
    [[0, 1, 2, 3].flatMap(i => ['PE' + i, 'TORRE' + i, 'ELASTIC' + i]), 7.4, 0.05], [['MOTOR0', 'MOTOR1', 'MOTOR2', 'MOTOR3'], 8.4, 0.12],
    [Object.keys(parts).filter(n => n.startsWith('SCREW')), 9.3, 0.025], [Object.keys(parts).filter(n => n.startsWith('WIRE') || n.startsWith('SOLDER')), 10.0, 0.04],
    [['PROP0', 'PROP1', 'PROP2', 'PROP3'], 10.9, 0.12], [['J5', 'PLUG', 'BATTERY'], 12.0, 0.12], [['BATWIRE0', 'BATWIRE1'], 13.2, 0.1],
  ];
  for (const [names, t0, step] of order) names.forEach((n, k) => {
    if (!parts[n]) return;
    ROLE[n] = ROLE[n] || {};
    ROLE[n].fly0 = T_ASM0 + t0 + k * step;
    ROLE[n].flyDur = n.startsWith('WIRE') || n.startsWith('BATWIRE') ? 1.0 : 1.5;
  });
  // pecas so da montagem: de onde vem
  for (const n of Object.keys(parts)) {
    if (SCHEM[n]) continue;
    const p = parts[n];
    const f = p.userData.finalPos;
    const out = new THREE.Vector3(f.x, 0, f.z).normalize().multiplyScalar(60);
    let from = f.clone().add(new THREE.Vector3(0, 70, 0));
    if (/^(PE|TORRE|ELASTIC|SCREW)/.test(n)) from = f.clone().add(out).add(new THREE.Vector3(0, n.startsWith('SCREW') ? 40 : -20, 0));
    SCHEM[n] = { pos: from, quat: p.userData.finalQuat.clone(), scale: p.userData.finalScale.clone(), offstage: true };
  }
}

const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3();
function placePart(name, t) {
  const p = parts[name], S = SCHEM[name], R = ROLE[name] || {};
  const F = p.userData;
  // antes de aparecer
  const appearAt = S.offstage ? R.fly0 : R.appear;
  if (appearAt === undefined || t < appearAt) { p.visible = false; return; }
  p.visible = true;
  if (!S.offstage && (R.fly0 === undefined || t < R.fly0)) {
    // no esquematico: cai e cresce com um pequeno quique
    const a = (t - R.appear) / 0.7;
    const k = backOut(a);
    p.position.copy(S.pos); p.position.y += 26 * (1 - smooth(a * 1.2));
    p.scale.copy(S.scale).multiplyScalar(Math.max(0.001, k));
    p.quaternion.copy(S.quat);
    tmpQ.setFromAxisAngle(tmpV.set(0, 1, 0), (1 - smooth(a)) * 0.8); p.quaternion.premultiply(tmpQ);
    return;
  }
  // voando para o lugar no drone
  const u = ease((t - R.fly0) / R.flyDur);
  if (S.offstage && (name.startsWith('WIRE') || name.startsWith('BATWIRE'))) {
    // fios: crescem no lugar
    p.position.copy(F.finalPos); p.quaternion.copy(F.finalQuat); p.scale.copy(F.finalScale);
    const m = p.children[0]; const full = m.geometry.userData.fullCount;
    m.geometry.setDrawRange(0, Math.max(0, Math.floor(full * u / 6) * 6));
    return;
  }
  p.position.lerpVectors(S.pos, F.finalPos, u);
  const lift = S.offstage ? 0 : Math.sin(Math.PI * u) * (40 + 0.15 * S.pos.distanceTo(F.finalPos));
  p.position.y += lift;
  p.quaternion.slerpQuaternions(S.quat, F.finalQuat, u);
  p.scale.lerpVectors(S.scale, F.finalScale, u);
  if (S.offstage) p.scale.multiplyScalar(Math.max(0.001, smooth(u * 2.5)));
}

// ------------------------------------------------------------ helices: rotacao (esquematico e voo final)
const PROP_BASE = [0.5, 2.1, 1.2, 2.7];
const DUTY_W = [0.9, 1.3, 0.7, 1.1];
function liveDuty(i, t) { return 0.55 + 0.35 * Math.sin(t * DUTY_W[i] + i * 1.7); }   // ciclo de trabalho ilustrativo
function propAngle(i, t) {
  // integral analitica de uma velocidade suave (rad)
  const a = clamp01((t - T_LIVE0) / 1.5);
  const live = t > T_LIVE0 ? (t - T_LIVE0) * 9 + (0.35 * 9 / DUTY_W[i]) * (Math.cos(T_LIVE0 * DUTY_W[i] + i * 1.7) - Math.cos(t * DUTY_W[i] + i * 1.7)) : 0;
  const end = t > T_ASM0 + 14 ? (t - T_ASM0 - 14) * (t - T_ASM0 - 14) * 6 : 0;
  const stopLive = t > T_ASM0 ? Math.min(t - T_ASM0, 1.2) : 0;
  return PROP_BASE[i] + MOTORS[i].dir * (live * a - 0 * stopLive + end);
}

// ------------------------------------------------------------ camera
const C = (tx, tz, az, el, dist, fov = 30, range = 260, ty = 0, offY = 0) => ({ t: new THREE.Vector3(tx, ty, tz), az: az * D2R, el: el * D2R, dist, fov, range, offY });
const CAM_KEYS = [];
{
  CAM_KEYS.push([0, C(-8, 14, 8, 52, 700), 0.01]);
  CAM_KEYS.push([0.6, C(-8, 14, 0, 50, 520), 3.2]);
  GROUPS.forEach((G, i) => CAM_KEYS.push([T_GROUPS0 + i * T_GROUP - 0.3, C(G.at[0], G.at[1], (i % 2 ? -6 : 6), 44, G.dist, 30, 160, 0, -110), 1.4]));
  CAM_KEYS.push([T_NETS0 - 0.2, C(-8, 16, 0, 58, 450, 30, 400, 0, -70), 1.8]);
  CAM_KEYS.push([T_LIVE0, C(-8, 24, 0, 89.4, 470, 30, 600), 2.4]);
  CAM_KEYS.push([T_ASM0 + 0.6, C(0, 0, 28, 36, 330, 30, 220, -4, -60), 3.0]);
  CAM_KEYS.push([T_ASM0 + 9, C(0, 0, -12, 30, 300, 30, 200, -4, -60), 6.0]);
  CAM_KEYS.push([T_END0, C(0, 0, -34, 22, 290, 30, 200, -2, -40), 7]);
}
function camState(t) {
  let s = null;
  for (const [t0, k, dur] of CAM_KEYS) {
    if (!s) { s = { t: k.t.clone(), az: k.az, el: k.el, dist: k.dist, fov: k.fov, range: k.range, offY: k.offY }; continue; }
    if (t <= t0) break;
    const f = ease((t - t0) / dur);
    s.t.lerp(k.t, f); s.az += (k.az - s.az) * f; s.el += (k.el - s.el) * f;
    s.dist = Math.exp(Math.log(s.dist) + (Math.log(k.dist) - Math.log(s.dist)) * f);
    s.fov += (k.fov - s.fov) * f; s.range += (k.range - s.range) * f; s.offY += (k.offY - s.offY) * f;
  }
  return s;
}
function cameraAt(t) {
  const s = camState(t);
  const pos = new THREE.Vector3(Math.sin(s.az) * Math.cos(s.el), Math.sin(s.el), Math.cos(s.az) * Math.cos(s.el)).multiplyScalar(s.dist).add(s.t);
  return { pos, target: s.t.clone(), focus: s.t.clone(), fov: s.fov, range: s.range, offY: s.offY };
}

// ------------------------------------------------------------ camada 2D (legendas, rotulos, foto real)
const uiCanvas = document.createElement('canvas');
uiCanvas.width = Math.round(W * SS); uiCanvas.height = Math.round(H * SS);
const ui = uiCanvas.getContext('2d');
const uiTex = new THREE.CanvasTexture(uiCanvas);
uiTex.colorSpace = THREE.SRGBColorSpace; uiTex.minFilter = THREE.LinearFilter; uiTex.generateMipmaps = false;
const overlay = new THREE.Scene();
const ortho = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
const uiQuad = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: uiTex, transparent: true, depthTest: false, depthWrite: false }));
uiQuad.position.set(W / 2, H / 2, 0); overlay.add(uiQuad);
const photo = new Image();
const F = (w, px) => `${w} ${px}px Inter, "Segoe UI", sans-serif`;
const INK = a => `rgba(238,234,244,${a})`;
const hex = (c, a) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
function wrap(text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const tl = line ? line + ' ' + w : w;
    if (ui.measureText(tl).width > maxW && line) { out.push(line); line = w; } else line = tl;
  }
  if (line) out.push(line);
  return out;
}
function wrapCount(text) { ui.font = F(400, 26); return wrap(text, 900).length; }
const proj = new THREE.Vector3();
function toScreen(v) { proj.copy(v).project(camera); return [(proj.x + 1) / 2 * 1920, (1 - proj.y) / 2 * 1080, proj.z]; }

function caption(kicker, title, text, a, color, bottom = false) {
  if (a <= 0.001) return;
  const x = 84, y0 = bottom ? 1080 - 150 - 36 * (wrapCount(text) - 1) : 92;
  const sh = bottom ? ui.createLinearGradient(0, 1080, 0, 1080 - 330) : ui.createLinearGradient(0, 0, 0, 330);
  sh.addColorStop(0, `rgba(4,5,8,${0.86 * a})`); sh.addColorStop(0.55, `rgba(4,5,8,${0.5 * a})`); sh.addColorStop(1, 'rgba(4,5,8,0)');
  ui.fillStyle = sh; ui.fillRect(0, bottom ? 1080 - 330 : 0, 1920, 330);
  ui.textAlign = 'left'; ui.textBaseline = 'alphabetic';
  let y = y0;
  if (kicker) { ui.font = F(500, 21); ui.fillStyle = INK(0.55 * a); ui.fillText(kicker, x, y); y += 48; }
  if (color !== undefined) { ui.fillStyle = hex(color, a); ui.fillRect(x, y - 30, 6, 34); }
  ui.font = F(600, 42); ui.fillStyle = INK(0.97 * a); ui.fillText(title, x + (color !== undefined ? 22 : 0), y);
  ui.font = F(400, 26); ui.fillStyle = INK(0.8 * a);
  wrap(text, 900).forEach((l, i) => ui.fillText(l, x, y + 46 + i * 36));
}

function drawUI(t) {
  ui.setTransform(1, 0, 0, 1, 0, 0);
  ui.clearRect(0, 0, uiCanvas.width, uiCanvas.height);
  ui.setTransform(uiCanvas.width / 1920, 0, 0, uiCanvas.height / 1080, 0, 0);

  // abertura
  const ia = win(t, 0.8, T_INTRO, 0.8, 0.7);
  if (ia > 0) {
    ui.textAlign = 'center';
    ui.font = F(600, 58); ui.fillStyle = INK(0.97 * ia); ui.fillText('Esquemático do drORT em 3D', 960, 500);
    ui.font = F(400, 28); ui.fillStyle = INK(0.7 * ia); ui.fillText('Cada peça, cada ligação e o drone montado', 960, 552);
  }
  // rotulos das pecas
  const refA = 1 - smooth((t - T_ASM0) / 0.8);
  if (refA > 0) {
    ui.textAlign = 'center'; ui.font = F(500, 19);
    for (const [txt, name, dx, dz, dy] of REFS) {
      const R = ROLE[name]; if (!R || t < R.appear + 0.4) continue;
      const a = smooth((t - R.appear - 0.4) / 0.5) * refA;
      const P0 = SCHEM[name].pos;
      const [sx, sy] = toScreen(tmpV.set(P0.x + dx, P0.y + dy, P0.z + dz));
      ui.fillStyle = `rgba(0,0,0,${0.55 * a})`; ui.fillText(txt, sx + 1.5, sy + 1.5);
      ui.fillStyle = INK(0.92 * a); ui.fillText(txt, sx, sy);
    }
    // etiquetas dos GPIO
    NETS.forEach((n, ni) => {
      if (!n.tags) return;
      const a = smooth((t - (T_NETS0 + ni * T_NET) - 0.6) / 0.5) * refA;
      if (a <= 0) return;
      ui.font = F(600, 16); ui.textAlign = 'left';
      for (const [txt, [x, z]] of n.tags) {
        const [sx, sy] = toScreen(tmpV.set(x, WY, z));
        const up = z === 40.5 ? 18 : -8;
        ui.fillStyle = `rgba(0,0,0,${0.6 * a})`; ui.fillText(txt, sx + 7.5, sy + up + 1.5);
        ui.fillStyle = hex(n.color, a); ui.fillText(txt, sx + 6, sy + up);
      }
    });
  }
  // legendas
  GROUPS.forEach((G, i) => {
    const a = T_GROUPS0 + i * T_GROUP;
    caption(`Componentes · ${i + 1} de ${GROUPS.length}`, G.title, G.text, win(t, a + 0.15, a + T_GROUP + 0.1, 0.4, 0.35));
  });
  NETS.forEach((n, i) => {
    const a = T_NETS0 + i * T_NET;
    caption(`Ligações · ${i + 1} de ${NETS.length}`, n.name, n.text, win(t, a + 0.1, a + T_NET + 0.1, 0.4, 0.35), n.color);
  });
  caption('Tudo junto', 'O circuito funcionando', 'A bateria alimenta tudo. O MPU-6050 mede, o ESP32 calcula e manda o PWM, e cada MOSFET dosa a energia do seu motor.',
    win(t, T_LIVE0 + 1.6, T_ASM0 + 0.3, 0.5, 0.5), undefined, true);
  caption('Montagem', 'Do esquemático para o drone', 'Na PCB, cada ligação vira uma trilha de cobre. As peças vão para o seu lugar na placa roxa, que também é o chassi.',
    win(t, T_ASM0 + 0.8, T_END0 + 0.4, 0.5, 0.5));
  // final: foto do drone real ao lado
  const fa = smooth((t - T_END0 - 0.8) / 1.0);
  if (fa > 0 && photo.complete && photo.naturalWidth) {
    const h = 780, w = h * photo.naturalWidth / photo.naturalHeight;
    const x = 1920 - 110 - w, y = (1080 - h) / 2 + 30 * (1 - fa);
    ui.globalAlpha = fa;
    ui.fillStyle = INK(0.16); ui.fillRect(x - 1, y - 1, w + 2, h + 2);
    ui.drawImage(photo, x, y, w, h);
    ui.globalAlpha = 1;
    ui.textAlign = 'left'; ui.font = F(500, 22); ui.fillStyle = INK(0.8 * fa);
    ui.fillText('O drORT de verdade', x, y + h + 40);
    ui.textAlign = 'left'; ui.font = F(600, 46); ui.fillStyle = INK(0.97 * fa);
    ui.fillText('drORT montado', 84, 140);
    ui.font = F(400, 26); ui.fillStyle = INK(0.78 * fa);
    ui.fillText('Do esquemático à placa, e da placa ao voo.', 84, 188);
  }
  const fade = Math.min(smooth(t / 1.0), 1 - smooth((t - (DURATION - 1.2)) / 1.2));
  if (fade < 1) { ui.fillStyle = `rgba(0,0,0,${1 - fade})`; ui.fillRect(0, 0, 1920, 1080); }
}

// ------------------------------------------------------------ quadro em t
function apply(t) {
  const cam = cameraAt(t);
  applyCamera(cam);
  // no final, o drone vai para a esquerda para dar lugar a foto
  const shift = 330 * ease((t - T_END0 - 0.4) / 1.6);
  camera.setViewOffset(W, H, shift * W / 1920, cam.offY * H / 1080, W, H);

  for (const n of Object.keys(parts)) placePart(n, t);
  // fios da bateria: crescem do plugue ate a bateria depois que os dois aparecem
  const leadT0 = Math.max(ROLE.BATTERY.appear, ROLE.PLUG.appear) + 0.55;
  batLeads.visible = t > leadT0 && t < ROLE.J5.fly0;
  for (const m of batLeads.children) {
    const full = m.geometry.userData.fullCount;
    m.geometry.setDrawRange(0, Math.floor(full * smooth((t - leadT0) / 0.7) / 6) * 6);
  }

  // placa: sobe e aparece no comeco da montagem
  const b = smooth((t - T_ASM0 - 1.0) / 1.8);
  for (const m of boardMeshes) {
    m.visible = b > 0.001;
    m.position.y = -40 * (1 - ease((t - T_ASM0 - 1.0) / 2.0));
    m.material.opacity = (m.userData.baseOpacity ?? 1) * b;
  }

  // fios do esquematico: crescem na sua vez, brilham no "tudo junto" e somem na montagem
  const gone = smooth((t - T_ASM0) / 1.4);
  NET.forEach((N, i) => {
    const t0 = T_NETS0 + i * T_NET;
    const grow = ease((t - t0 - 0.2) / 1.6);
    const vis = grow > 0.001 && gone < 0.999;
    for (const tb of N.tubes) {
      tb.mesh.visible = vis;
      tb.mesh.geometry.setDrawRange(0, Math.floor(tb.count * grow * (1 - gone) / 3) * 3);
    }
    for (const j of N.joints) { j.visible = vis && grow > 0.95; j.scale.setScalar(Math.max(0.001, smooth((grow - 0.9) / 0.1))); }
    for (const g of N.grounds) { g.visible = vis; g.scale.setScalar(Math.max(0.001, backOut(grow) * (1 - gone))); }
    const live = win(t, T_LIVE0 + 0.5, T_ASM0 + 0.4, 1.0, 0.8);
    const focus = win(t, t0, t0 + T_NET + 0.2, 0.3, 0.6);
    N.mat.emissiveIntensity = 0.25 + 0.9 * focus + 0.5 * live;
    N.mat.opacity = 1 - gone;
    // pulsos: corrente (bateria e 3,3 V), dados (I2C, nos dois sentidos) e PWM (pacotes por canal)
    if (N.pulses) {
      const P = N.pulses; P.mat.opacity = live;
      P.inst.visible = live > 0.01;
      let k = 0; const m4 = new THREE.Matrix4();
      N.curves.forEach((c, ci) => {
        const n = P.per[ci];
        for (let j = 0; j < n; j++) {
          let u = ((t * 34 / c.len + j / n) % 1 + 1) % 1;
          let s = 1;
          if (N.def.data && j % 2) u = 1 - u;
          if (N.def.pulsed) {
            const ch = ci % 4;
            const duty = liveDuty(ch, t);
            const ph = (t * 3 + ch * 0.25 + j / n) % 1;
            s = ph < duty ? 1 : 0.001;
          }
          c.curve.getPointAt(u, tmpV);
          m4.makeScale(s, s, s).setPosition(tmpV.x, tmpV.y + 0.6, tmpV.z);
          P.inst.setMatrixAt(k++, m4);
        }
      });
      P.inst.instanceMatrix.needsUpdate = true;
    }
  });

  // helices: giram no "tudo junto" (velocidade de cada uma segue o PWM) e no final
  MOTORS.forEach((mo, i) => {
    const p = parts['PROP' + i];
    const R = ROLE['PROP' + i];
    // gira em torno do proprio eixo vertical, mantendo a pose atual
    tmpQ.setFromAxisAngle(tmpV.set(0, 1, 0), propAngle(i, t));
    p.quaternion.multiply(tmpQ);
    const spinEnd = smooth((t - T_ASM0 - 14) / 1.5);
    blur[i].visible = spinEnd > 0.01;
    blur[i].material.uniforms.uOpacity.value = spinEnd;
  });

  // mesa some um pouco no final, so o drone fica
  scene.getObjectByName('table').material.opacity = 1 - 0.6 * smooth((t - T_ASM0 - 6) / 4);

  fadeQuad.visible = false;
  camera.updateMatrixWorld();
  drawUI(t);
  uiTex.needsUpdate = true;
}

function draw(dt) {
  composer.render(dt);
  const ac = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(null);
  renderer.render(overlay, ortho);
  renderer.autoClear = ac;
}

// borrao das helices (como nas cenas 2 e 4)
function blurDisc(dir) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uLen: { value: 0.9 }, uOpacity: { value: 0 }, uDir: { value: dir } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec2 vP; uniform float uLen, uOpacity, uDir;
      void main(){
        float r = length(vP);
        float a = atan(-vP.y * uDir, vP.x);
        float d = mod(-a, 3.14159265);
        float trail = exp(-d / uLen) * smoothstep(0.0, 0.05, d);
        float radial = smoothstep(3.0, 7.0, r) * (1.0 - smoothstep(31.0, 37.0, r));
        float alpha = (0.5 * trail + 0.06) * radial * uOpacity;
        gl_FragColor = vec4(vec3(0.012), alpha);
      }`,
  });
  const m = new THREE.Mesh(new THREE.RingGeometry(2.5, 37.5, 96, 1).rotateX(-Math.PI / 2), mat);
  m.position.y = 2.9; m.renderOrder = 3;
  return m;
}

// ------------------------------------------------------------ monta tudo
async function init() {
  for (const [w, url] of [[400, inter400], [500, inter500], [600, inter600]]) {
    const ff = new FontFace('Inter', `url(${url})`, { weight: String(w) });
    await ff.load(); document.fonts.add(ff);
  }
  photo.src = fotoReal; await photo.decode();
  await buildEnvironment();
  scene.environmentIntensity = 0.42;
  parts = await buildDrone(boardGroup);
  // troca U1, U2 e U3 pelos modelos feitos das fotos (mesma pose final)
  for (const [name, make] of [['U1', photoEsp], ['U2', photoMpu], ['U3', photoReg]]) {
    const old = parts[name], neu = await make();
    neu.name = name;
    neu.position.copy(old.position); neu.quaternion.copy(old.quaternion); neu.scale.copy(old.scale);
    Object.assign(neu.userData, { finalPos: old.userData.finalPos, finalQuat: old.userData.finalQuat, finalScale: old.userData.finalScale });
    boardGroup.remove(old); boardGroup.add(neu); parts[name] = neu;
  }
  await photoBatteryLabel(parts.BATTERY);
  // metais menos espelhados (vista de cima refletia o teto claro do estudio)
  for (const k of ['brushed', 'silver', 'steel', 'solder', 'foil']) MAT[k].envMapIntensity = 0.45;
  boardGroup.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  for (const c of boardGroup.children) if (c.name.startsWith('board_')) {
    c.userData.baseOpacity = c.material.transparent ? c.material.opacity : 1;
    c.material.transparent = true;
    boardMeshes.push(c);
  }
  MOTORS.forEach((mo, i) => { const d = blurDisc(mo.dir); parts['PROP' + i].add(d); blur.push(d); });
  buildNets();
  setupParts();
  buildLeads();
  buildComposer();
  dof.bokehScale = 2.0;
  bloom.intensity = 0.16; bloom.luminanceMaterial.threshold = 0.97;
  start({ duration: DURATION, apply, cameraAt, draw });
}
init().catch(showError);
