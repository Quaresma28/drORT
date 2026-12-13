// drORT - Cena 3: "A gimbal de teste: os eixos livres e a recuperacao do drone"
// Pecas da gimbal exportadas do gimbal_drone.scad (cad/exporta_montado.scad) na posicao de montagem.
// Mesmo palco, materiais e drone das cenas 1 e 2. Tudo e funcao de t (s); a exportacao chama window.__renderFrame(i).
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { toCreasedNormals, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import interUrl from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import {
  scene, camera, renderer, fadeQuad, shadowFloor, key, buildEnvironment, buildComposer, composer, applyCamera,
  start, showError, W, H, SS, Q,
} from '../../cena1/src/stage.js';
import { buildDrone, MOTORS } from '../../cena1/src/drone.js';
import { MAT } from '../../cena1/src/models.js';
import { DURATION, stateAt, fadeAt, smooth } from './timeline.js';
import { cameraAt } from './camera.js';

const STL = {
  base: new URL('../gimbal/base.stl', import.meta.url).href,
  tampa: new URL('../gimbal/tampa.stl', import.meta.url).href,
  cubo: new URL('../gimbal/cubo.stl', import.meta.url).href,
  braco_a: new URL('../gimbal/braco_a.stl', import.meta.url).href,
  braco_b: new URL('../gimbal/braco_b.stl', import.meta.url).href,
  anel_externo: new URL('../gimbal/anel_externo.stl', import.meta.url).href,
  anel_interno: new URL('../gimbal/anel_interno.stl', import.meta.url).href,
  suporte: new URL('../gimbal/suporte.stl', import.meta.url).href,
  sapata_a: new URL('../gimbal/sapata_a.stl', import.meta.url).href,
  sapata_b: new URL('../gimbal/sapata_b.stl', import.meta.url).href,
};

// medidas do .scad (mm)
const RI_IN = 99, RI_OUT = 107, RO_IN = 111, RO_OUT = 119, X_BRACO = 122.2, BRACO_E = 10, FOLGA = 0.8;
const Z_BARRA_TOPO = -(RO_OUT + 6);       // topo da barra dos bracos (-125)
const FLOOR_Y = -186;                     // fundo da base
const SLOT_X = 34.6, SLOT_Z = 15;         // rasgos dos enforca-gatos (no referencial do suporte)
const DRONE_OFS = new THREE.Vector3(0, 5.95, -2); // centro da caixa da bateria no pivo

// scad (Z para cima) -> three (Y para cima): x = Y, y = Z, z = X (permutacao ciclica, nao espelha)
const SCAD2THREE = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);

// ------------------------------------------------------------ palco
shadowFloor.position.y = FLOOR_Y;
shadowFloor.geometry.dispose(); shadowFloor.geometry = new THREE.CircleGeometry(1400, 64);
Object.assign(key.shadow.camera, { left: -290, right: 290, top: 290, bottom: -290, near: 20, far: 900 });
key.shadow.camera.updateProjectionMatrix();
if (Q.has('envrot')) scene.environmentRotation.y = +Q.get('envrot');
const halo = scene.getObjectByName('halo');

const AMBER = new THREE.Color('#f3a442');
const NEUTRAL = new THREE.Color('#d9d7e2');

const pla = (color, sheen) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.58, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color(sheen) });
const GMAT = {
  purple: pla(0x6a3cb0, 0xc0a2f0),
  green: pla(0x2b9a45, 0x9ff0b0),
  yellow: new THREE.MeshPhysicalMaterial({ color: 0xf0c419, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
  screw: new THREE.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.3, metalness: 1 }),
  socket: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.6, metalness: 0.6 }),
  washer: new THREE.MeshStandardMaterial({ color: 0xd6d9de, roughness: 0.24, metalness: 1 }),
};

// hierarquia das juntas
const baseG = new THREE.Group(); scene.add(baseG);           // base + tampa (parados)
const yawG = new THREE.Group(); scene.add(yawG);             // cubo + bracos (eixo 3, yaw)
const outerG = new THREE.Group(); yawG.add(outerG);          // anel externo (eixo 1, roll)
const innerG = new THREE.Group(); outerG.add(innerG);        // anel interno (eixo 2, pitch)
const mountG = new THREE.Group(); innerG.add(mountG);        // suporte + drone (pivo proprio, parado)
const droneG = new THREE.Group(); droneG.position.copy(DRONE_OFS); mountG.add(droneG);

// ------------------------------------------------------------ pecas
const stlLoader = new STLLoader();
async function gimbalPart(name, mat, parent) {
  const geo = await stlLoader.loadAsync(STL[name]);
  geo.deleteAttribute('normal');
  geo.applyMatrix4(SCAD2THREE);
  const g = toCreasedNormals(mergeVertices(geo, 1e-3), 32 * Math.PI / 180);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  m.name = name;
  parent.add(m);
  return m;
}

// parafuso M3 de cabeca cilindrica (allen): a base da cabeca em pos, virada para dir
const headGeo = new THREE.CylinderGeometry(2.75, 2.75, 3, 28).translate(0, 1.5, 0);
const sockGeo = new THREE.CylinderGeometry(1.3, 1.3, 0.4, 6).translate(0, 3.0, 0);
const shankGeo = new THREE.CylinderGeometry(1.45, 1.45, 1, 16).translate(0, -0.5, 0);
function screw(parent, pos, dir, shank = 0) {
  const g = new THREE.Group();
  const h = new THREE.Mesh(headGeo, GMAT.screw), s = new THREE.Mesh(sockGeo, GMAT.socket);
  h.castShadow = h.receiveShadow = true;
  g.add(h, s);
  if (shank > 0) { const k = new THREE.Mesh(shankGeo, GMAT.screw); k.scale.y = shank; k.castShadow = true; g.add(k); }
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(g);
  return g;
}
// arruela M3 (d 7, espessura 0.8) centrada em pos, eixo dir
const washerGeo = new THREE.LatheGeometry([[1.7, -0.4], [3.5, -0.4], [3.5, 0.4], [1.7, 0.4], [1.7, -0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
function washer(parent, pos, dir) {
  const m = new THREE.Mesh(washerGeo, GMAT.washer);
  m.castShadow = m.receiveShadow = true;
  m.position.copy(pos);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(m);
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function hardware() {
  // tampa -> eixo da base (M3x20 por cima)
  screw(baseG, V(0, -132.1, 0), V(0, 1, 0));
  // bracos -> cubo: 4 parafusos por cima da barra
  for (const s of [-1, 1]) for (const x of [19, 35]) screw(yawG, V(0, Z_BARRA_TOPO, s * x), V(0, 1, 0));
  for (const s of [-1, 1]) {
    // pivo braco -> anel externo (eixo z): cabeca por fora do braco, arruela entre bloco e braco
    screw(yawG, V(0, 0, s * (X_BRACO + BRACO_E)), V(0, 0, s));
    washer(outerG, V(0, 0, s * (X_BRACO - FOLGA / 2)), V(0, 0, 1));
    // pivo anel externo -> anel interno (eixo x)
    screw(outerG, V(s * RO_OUT, 0, 0), V(s, 0, 0));
    washer(innerG, V(s * (RO_IN - FOLGA / 2), 0, 0), V(1, 0, 0));
    // pivo anel interno -> suporte do drone (eixo z)
    screw(innerG, V(0, 0, s * RI_OUT), V(0, 0, s));
    washer(mountG, V(0, 0, s * (RI_IN - FOLGA / 2)), V(0, 0, 1));
    // parafusos de aperto da moldura (M3x25, eixo x), empurram as sapatas
    screw(mountG, V(s * 41.1, 0, 0), V(s, 0, 0), 4.2);
  }
  // emendas dos aneis: 2 parafusos M3x8 por emenda, de cima para baixo
  for (const [parent, rm] of [[innerG, (RI_IN + RI_OUT) / 2], [outerG, (RO_IN + RO_OUT) / 2]]) {
    const dh = (20 / 4) / (Math.PI * rm / 180);
    for (const j of [45, 135, 225, 315]) for (const s of [-1, 1]) {
      const a = (j + s * dh) * Math.PI / 180;
      screw(parent, V(rm * Math.sin(a), 4, rm * Math.cos(a)), V(0, 1, 0));
    }
  }
}

// enforca-gatos: laco justo (envoltoria convexa) por cima do drone e por baixo da caixa, passando pelos rasgos
function zipTies() {
  mountG.updateMatrixWorld(true);
  const targets = [];
  const skip = new Set();
  for (let i = 0; i < 4; i++) parts['PROP' + i].traverse(o => skip.add(o));
  droneG.traverse(o => { if (o.isMesh && !skip.has(o)) targets.push(o); });
  const rc = new THREE.Raycaster();
  const inv = new THREE.Matrix4().copy(mountG.matrixWorld).invert();
  for (const zc of [-SLOT_Z, SLOT_Z]) {
    const pts = [];
    for (let x = -33; x <= 33; x += 0.5) {
      for (const dz of [-1.8, 0, 1.8]) {
        for (const [y0, dy] of [[80, -1], [-80, 1]]) {
          const o = V(x, y0, zc + dz).applyMatrix4(mountG.matrixWorld);
          const d = V(0, dy, 0).transformDirection(mountG.matrixWorld);
          rc.set(o, d); rc.far = 160;
          const hit = rc.intersectObjects(targets, false)[0];
          if (hit) { const p = hit.point.clone().applyMatrix4(inv); pts.push(new THREE.Vector2(x, p.y)); }
        }
      }
    }
    for (const s of [-1, 1]) for (const y of [-5.2, 5.2]) pts.push(new THREE.Vector2(s * (SLOT_X - 0.6), y));
    // envoltoria convexa (monotone chain)
    pts.sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [], upper = [];
    for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
    for (const p of [...pts].reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
    const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
    // reamostra o contorno e arredonda os cantos
    let per = 0; const segs = hull.map((p, i) => { const q = hull[(i + 1) % hull.length]; const l = p.distanceTo(q); per += l; return [p, q, l]; });
    const M = Math.ceil(per / 0.5);
    let ring = [];
    for (let k = 0, si = 0, acc = 0; k < M; k++) {
      const d = k * per / M;
      while (si < segs.length - 1 && d > acc + segs[si][2]) { acc += segs[si][2]; si++; }
      const [p, q, l] = segs[si];
      ring.push(p.clone().lerp(q, (d - acc) / l));
    }
    for (let it = 0; it < 6; it++) ring = ring.map((p, i) => p.clone().multiplyScalar(0.5).addScaledVector(ring[(i + M - 1) % M], 0.25).addScaledVector(ring[(i + 1) % M], 0.25));
    // desloca para fora: meia espessura da fita (sentido anti-horario -> normal para fora = (dy, -dx))
    const off = ring.map((p, i) => {
      const a = ring[(i + M - 1) % M], b = ring[(i + 1) % M];
      const t = b.clone().sub(a).normalize();
      return p.clone().add(new THREE.Vector2(t.y, -t.x).multiplyScalar(0.75));
    });
    tieMesh(off, zc);
  }
}
// fita: secao retangular 1.2 x 3.6 ao longo de um laco fechado no plano z = zc
function tieMesh(path, zc) {
  const n = path.length, pos = [], idx = [];
  const T2 = 0.6, W2 = 1.8;
  for (let i = 0; i < n; i++) {
    const a = path[(i + n - 1) % n], b = path[(i + 1) % n], p = path[i];
    const t = b.clone().sub(a).normalize(), nr = new THREE.Vector2(t.y, -t.x);
    for (const [u, w] of [[-T2, -W2], [T2, -W2], [T2, W2], [-T2, W2]]) pos.push(p.x + nr.x * u, p.y + nr.y * u, zc + w);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      const a = i * 4 + k, b = i * 4 + k2, c = j * 4 + k2, d = j * 4 + k;
      idx.push(a, d, b, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = toCreasedNormals(g.toNonIndexed(), 50 * Math.PI / 180);
  const m = new THREE.Mesh(flat, GMAT.yellow);
  m.castShadow = m.receiveShadow = true;
  mountG.add(m);
  // cabeca da trava: em cima, um pouco para o lado
  let best = 0;
  path.forEach((p, i) => { if (p.y > 0 && Math.abs(p.x + 22) < Math.abs(path[best].x + 22)) best = i; });
  const p = path[best], q = path[(best + 1) % n];
  const head = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.2, 5.4), GMAT.yellow);
  head.castShadow = head.receiveShadow = true;
  const t = q.clone().sub(p).normalize();
  head.position.set(p.x + t.y * -2.4, p.y - t.x * -2.4, zc);
  head.rotation.z = Math.atan2(t.y, t.x);
  mountG.add(head);
}

// ------------------------------------------------------------ eixos (linha fina com pontas esmaecidas, como na cena 2)
function axisLine(parent, dir, LEN, center = [0, 0, 0]) {
  const g = new THREE.CylinderGeometry(0.9, 0.9, LEN, 10, 40);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const u = Math.abs(pos.getY(i)) / (LEN / 2);
    col.set([1, 1, 1, 1 - smooth((u - 0.66) / 0.34)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  if (dir === 'z') g.rotateX(Math.PI / 2); else if (dir === 'x') g.rotateZ(Math.PI / 2);
  const line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: NEUTRAL, vertexColors: true, transparent: true, opacity: 0.9 }));
  line.position.set(...center);
  parent.add(line);
  return line;
}
// cada eixo mora no grupo de cima da junta (fica parado enquanto a peca gira em volta dele)
const axisRoll = axisLine(yawG, 'z', 540);
const axisPitch = axisLine(outerG, 'x', 500);
const axisYaw = axisLine(scene, 'y', 380, [0, -70, 0]);

// ------------------------------------------------------------ helices (borrao) e brilho dos motores
function blurDisc(dir) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uLen: { value: 0.5 }, uOpacity: { value: 1 }, uDir: { value: dir } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec2 vP; uniform float uLen, uOpacity, uDir;
      void main(){
        float r = length(vP);
        float a = atan(-vP.y * uDir, vP.x);
        float d = mod(-a, 3.14159265);
        float trail = exp(-d / uLen) * smoothstep(0.0, 0.05, d);
        float radial = smoothstep(3.0, 7.0, r) * (1.0 - smoothstep(31.0, 37.0, r));
        float alpha = (0.5 * trail + 0.05) * radial * uOpacity;
        gl_FragColor = vec4(vec3(0.012), alpha);
      }`,
  });
  const m = new THREE.Mesh(new THREE.RingGeometry(2.5, 37.5, 96, 1).rotateX(-Math.PI / 2), mat);
  m.position.y = 2.9; m.renderOrder = 3;
  return m;
}
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

// ------------------------------------------------------------ rotulos (desenhados por cima, fora do desfoque)
const overlay = new THREE.Scene();
const ortho = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
function textMesh(text, px, color = '#ecebf2') {
  px *= H / 1080;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `500 ${px * SS}px Inter, "Segoe UI", sans-serif`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width + px * SS * 0.4), h = Math.ceil(px * SS * 1.5);
  c.width = w; c.height = h;
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle';
  g.fillText(text, px * SS * 0.2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w / SS, h / SS), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  m.userData.w = w / SS;
  overlay.add(m);
  return m;
}

// ------------------------------------------------------------ monta tudo
let parts, props = [], blur = [], halos = [];
async function init() {
  const ff = new FontFace('Inter', `url(${interUrl})`, { weight: '500' });
  await ff.load(); document.fonts.add(ff);
  await buildEnvironment();
  await Promise.all([
    gimbalPart('base', GMAT.purple, baseG), gimbalPart('tampa', GMAT.purple, baseG),
    gimbalPart('cubo', GMAT.green, yawG), gimbalPart('braco_a', GMAT.green, yawG), gimbalPart('braco_b', GMAT.green, yawG),
    gimbalPart('anel_externo', GMAT.purple, outerG), gimbalPart('anel_interno', GMAT.purple, innerG),
    gimbalPart('suporte', GMAT.green, mountG), gimbalPart('sapata_a', GMAT.green, mountG), gimbalPart('sapata_b', GMAT.green, mountG),
  ]);
  hardware();
  parts = await buildDrone(droneG);
  parts.U1.userData.ledON.material.emissiveIntensity = 6; // drone ligado na gimbal
  zipTies();

  MOTORS.forEach((mo, i) => {
    const p = parts['PROP' + i];
    const d = blurDisc(mo.dir); p.add(d); blur.push(d);
    props.push(p);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: AMBER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(40); s.position.set(mo.x, 6, mo.z); s.renderOrder = 4;
    droneG.add(s); halos.push(s);
  });

  labels = stateAt(0).labels.map(l => textMesh(l.text, l.big ? 46 : 36));
  buildComposer();
  start({ duration: DURATION, apply, cameraAt, draw });
}
let labels = [];

// ------------------------------------------------------------ quadro em t
function apply(t) {
  const st = stateAt(t);
  const cam = cameraAt(t);
  applyCamera(cam);
  // fundo: o halo fica sempre atras do alvo, de frente para a camera
  const back = cam.target.clone().sub(cam.pos).normalize();
  halo.position.copy(cam.target).addScaledVector(back, 1100);
  halo.lookAt(cam.pos);

  yawG.rotation.y = st.yaw;
  outerG.rotation.z = st.outer;
  innerG.rotation.x = st.pitch;
  mountG.rotation.z = st.mount;

  // helices: paradas na demonstracao, giram quando os motores ligam
  MOTORS.forEach((mo, i) => {
    props[i].rotation.y = [0.5, 2.1, 1.2, 2.7][i] + mo.dir * st.spin[i];
    blur[i].visible = st.motorsOn > 0.002;
    blur[i].material.uniforms.uLen.value = 0.32 * st.omegaRel[i];
    blur[i].material.uniforms.uOpacity.value = st.motorsOn * Math.min(1, 0.65 + 0.35 * st.omegaRel[i]);
    const up = Math.max(0, st.thrust[i] - 1) / 0.45;
    halos[i].material.opacity = 0.4 * smooth(up);
    halos[i].visible = halos[i].material.opacity > 0.002;
  });

  // eixos
  for (const [line, a] of [[axisRoll, st.axisRoll], [axisPitch, st.axisPitch], [axisYaw, st.axisYaw]]) {
    line.material.opacity = 0.9 * a;
    line.visible = a > 0.002;
  }

  // fade de entrada/saida
  const fade = fadeAt(t);
  fadeQuad.material.opacity = 1 - fade;
  fadeQuad.visible = fadeQuad.material.opacity > 0.001;

  // rotulos: canto superior esquerdo
  st.labels.forEach((l, i) => {
    const m = labels[i];
    m.material.opacity = l.a * fade;
    m.visible = l.a > 0.002;
    m.position.set(W * 0.07 + m.userData.w / 2, H * 0.885, 0);
  });
}

function draw(dt) {
  composer.render(dt);
  const ac = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(null);
  renderer.render(overlay, ortho);
  renderer.autoClear = ac;
}

init().catch(showError);
