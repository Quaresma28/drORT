// drORT - Cena 2: "O que sao roll e pitch, e como o drone corrige cada um"
// Mesmo palco, materiais e drone da cena 1. Tudo e funcao de t (s); a exportacao chama window.__renderFrame(i).
import * as THREE from 'three';
import interUrl from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import {
  scene, camera, renderer, fadeQuad, shadowFloor, buildEnvironment, buildComposer, composer, applyCamera,
  start, showError, W, H, SS, Q,
} from '../../cena1/src/stage.js';
import { buildDrone, MOTORS, TOP } from '../../cena1/src/drone.js';
import { DURATION, stateAt, fadeAt, smooth, T } from './timeline.js';
import { cameraAt } from './camera.js';

shadowFloor.visible = false; // drone no ar: sem chao
scene.environmentRotation.y = Q.has('envrot') ? +Q.get('envrot') : 2.4; // evita o reflexo do softbox estourar a placa quando ela inclina

const AMBER = new THREE.Color('#f3a442');       // cor unica de destaque (motores e empuxo)
const NEUTRAL = new THREE.Color('#d9d7e2');     // eixos, linha de nivel, arco

// hover (sobe e desce de leve) -> att (roll/pitch) -> placa
const hover = new THREE.Group(); scene.add(hover);
const att = new THREE.Group(); hover.add(att);
const boardGroup = new THREE.Group(); att.add(boardGroup);

// ------------------------------------------------------------ elementos de explicacao
const lineMat = (opacity) => new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity, depthWrite: true });

// linha de nivel: fina, horizontal, passa pelo centro do drone
const level = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 300, 8).rotateZ(Math.PI / 2), lineMat(0.5));
hover.add(level);

// eixos de rotacao: uma linha que atravessa o drone; a parte escondida pela placa aparece bem fraca
function axisLine(dir, LEN = 250) {
  // pontas com fade (alpha por vertice), para a linha nao terminar seca
  const g = new THREE.CylinderGeometry(0.32, 0.32, LEN, 8, 40);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const u = Math.abs(pos.getY(i)) / (LEN / 2);
    col.set([1, 1, 1, 1 - smooth((u - 0.62) / 0.38)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  if (dir === 'z') g.rotateX(Math.PI / 2); else if (dir === 'x') g.rotateZ(Math.PI / 2);
  const line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: NEUTRAL, vertexColors: true, transparent: true, opacity: 0.85 }));
  const grp = new THREE.Group(); grp.add(line);
  grp.userData.mats = [[line.material, 0.85]];
  hover.add(grp);
  return grp;
}
const axisRoll = axisLine('z');
const axisPitch = axisLine('x');
const axisYaw = axisLine('y', 150);

// seta curva em volta do eixo (anti-horaria vista da ponta do eixo = giro positivo); a outra e espelhada
function curvedArrow() {
  const r = 13, arc = 1.45 * Math.PI;
  const mat = new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const tor = new THREE.Mesh(new THREE.TorusGeometry(r, 0.42, 8, 72, arc), mat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.0, 20), mat);
  const a = arc;
  head.position.set(r * Math.cos(a), r * Math.sin(a), 0);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(a), Math.cos(a), 0));
  head.position.addScaledVector(new THREE.Vector3(-Math.sin(a), Math.cos(a), 0), 1.6);
  g.add(tor, head);
  g.userData.mat = mat;
  return g;
}
function arrowPair(pos, rot) {
  const pair = new THREE.Group();
  const pos_ = curvedArrow(), neg = curvedArrow(); neg.scale.x = -1;
  pair.add(pos_, neg);
  pair.position.set(...pos); pair.rotation.set(...rot);
  hover.add(pair);
  return { pos: pos_.userData.mat, neg: neg.userData.mat };
}
const rollArrows = arrowPair([0, 0, -100], [0, 0, 0]);          // na ponta de tras do eixo de roll (longe do rotulo)
const pitchArrows = arrowPair([-100, 0, 0], [0, Math.PI / 2, 0]);  // na ponta direita do eixo de pitch (longe do rotulo)
const yawArrows = arrowPair([0, 52, 0], [-Math.PI / 2, 0, 0]);   // em cima do eixo vertical, acima das helices

// arco do angulo + linha do corpo do drone (o quanto saiu do nivel)
const arcMat = new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0 });
const arcMesh = new THREE.Mesh(new THREE.BufferGeometry(), arcMat);
const bodyLine = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1, 8).translate(0, 0.5, 0), arcMat);
const refLine = new THREE.Mesh(bodyLine.geometry, arcMat);
hover.add(arcMesh, bodyLine, refLine);
// raio do arco e trecho das linhas de referencia: roll/pitch por fora das helices; yaw saindo do nariz
const ARC = { roll: [106, 88, 128], pitch: [106, 88, 128], yaw: [84, 34, 112] };
let arcKey = '';

// setas de empuxo: saem do topo de cada helice, para cima no referencial do drone
const thrustMat = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0 });
const HEAD = 7, BASE_Y = TOP + 16 + 8.5, L_HOVER = 30;
const thrustArrows = MOTORS.map(mo => {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1, 16).translate(0, 0.5, 0), thrustMat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(2.7, HEAD, 24).translate(0, HEAD / 2, 0), thrustMat);
  g.add(shaft, head);
  g.position.set(mo.x, BASE_Y, mo.z);
  att.add(g);
  return { g, shaft, head };
});

// brilho suave dos motores
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const halos = MOTORS.map(mo => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: AMBER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  s.scale.setScalar(44); s.position.set(mo.x, TOP + 4, mo.z); s.renderOrder = 4;
  att.add(s);
  return s;
});

// borrao de movimento das helices: rastro escuro atras de cada pa, mais longo quanto mais rapido gira
function blurDisc(dir) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uLen: { value: 0.5 }, uOpacity: { value: 1 }, uDir: { value: dir } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec2 vP; uniform float uLen, uOpacity, uDir;
      void main(){
        float r = length(vP);
        float a = atan(-vP.y * uDir, vP.x);           // angulo no sentido do giro (pa em 0 e pi)
        float d = mod(-a, 3.14159265);                  // quanto ficou para tras da pa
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

// ------------------------------------------------------------ rotulos (desenhados por cima, fora do desfoque)
const overlay = new THREE.Scene();
const ortho = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
function textMesh(text, px, color = '#ecebf2') {
  px *= H / 1080; // tamanho pensado para 1080p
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
  m.userData.w = w / SS; m.userData.h = h / SS;
  overlay.add(m);
  return m;
}
let labels = [];
const degCache = new Map();
function degMesh(n) {
  if (!degCache.has(n)) degCache.set(n, textMesh(`${n}°`, 26, '#dcdae4'));
  return degCache.get(n);
}

// ------------------------------------------------------------ monta tudo
let parts, props = [], motorMats = [], blur = [];
async function init() {
  const ff = new FontFace('Inter', `url(${interUrl})`, { weight: '500' });
  await ff.load(); document.fonts.add(ff);
  await buildEnvironment();
  parts = await buildDrone(boardGroup);
  parts.U1.userData.ledON.material.emissiveIntensity = 6; // drone ligado

  MOTORS.forEach((mo, i) => {
    const p = parts['PROP' + i];
    const d = blurDisc(mo.dir); p.add(d); blur.push(d);
    props.push(p);
    const mats = [];
    parts['MOTOR' + i].traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      mats.push({ m: o.material, color: o.material.color.clone(), env: o.material.envMapIntensity ?? 1 });
    });
    motorMats.push(mats);
  });

  const s = stateAt(0);
  labels = s.labels.map(l => textMesh(l.text, l.big ? 46 : 36));
  buildComposer();
  start({ duration: DURATION, apply, cameraAt, draw });
}

// ------------------------------------------------------------ quadro em t
const tmpV = new THREE.Vector3();
function apply(t) {
  const st = stateAt(t);
  const cam = cameraAt(t);
  applyCamera(cam);
  // linha de nivel: horizontal e sempre de frente para a camera (atravessa a tela de lado a lado)
  level.rotation.y = (st.levelPlaneW * st.levelPlaneYaw + (1 - st.levelPlaneW) * cam.yawDeg) * Math.PI / 180;
  hover.position.y = st.bob;
  att.quaternion.setFromEuler(new THREE.Euler(st.pitch, st.yaw, st.roll, 'YXZ'));

  // helices: sempre girando, cada uma no seu sentido (vizinhas opostas), mais rapido quem acelera
  MOTORS.forEach((mo, i) => {
    props[i].rotation.y = mo.dir * st.spin[i];
    blur[i].material.uniforms.uLen.value = 0.32 * st.omegaRel[i];
    blur[i].material.uniforms.uOpacity.value = Math.min(1, 0.65 + 0.35 * st.omegaRel[i]);
  });

  // linha de nivel
  level.material.opacity = 0.5 * st.level;
  level.visible = st.level > 0.002;

  // eixos e setas curvas
  for (const [grp, a] of [[axisRoll, st.axisRoll], [axisPitch, st.axisPitch], [axisYaw, st.axisYaw]]) {
    grp.visible = a > 0.002;
    for (const [m, o] of grp.userData.mats) m.opacity = o * a;
  }
  const rateA = (r) => smooth(Math.abs(r) / 0.07);
  rollArrows.pos.opacity = st.axisRoll * (st.rollRate > 0 ? rateA(st.rollRate) : 0) * 0.9;
  rollArrows.neg.opacity = st.axisRoll * (st.rollRate < 0 ? rateA(st.rollRate) : 0) * 0.9;
  pitchArrows.pos.opacity = st.axisPitch * (st.pitchRate > 0 ? rateA(st.pitchRate) : 0) * 0.9;
  pitchArrows.neg.opacity = st.axisPitch * (st.pitchRate < 0 ? rateA(st.pitchRate) : 0) * 0.9;
  yawArrows.pos.opacity = st.axisYaw * (st.yawRate > 0 ? rateA(st.yawRate) : 0) * 0.9;
  yawArrows.neg.opacity = st.axisYaw * (st.yawRate < 0 ? rateA(st.yawRate) : 0) * 0.9;

  for (const m of [rollArrows.pos, rollArrows.neg, pitchArrows.pos, pitchArrows.neg, yawArrows.pos, yawArrows.neg]) m.visible = m.opacity > 0.002;

  // arco do angulo
  // A = eixo do giro; D = direcao de referencia (nivel no roll/pitch, nariz no yaw), no lado que a camera ve
  const A = { roll: new THREE.Vector3(0, 0, 1), pitch: new THREE.Vector3(1, 0, 0), yaw: new THREE.Vector3(0, 1, 0) }[st.arc.kind];
  const D = { roll: new THREE.Vector3(1, 0, 0), pitch: new THREE.Vector3(0, 0, -1), yaw: new THREE.Vector3(0, 0, 1) }[st.arc.kind];
  const AxD = new THREE.Vector3().crossVectors(A, D);
  const [ARC_R, BODY_R0, BODY_R1] = ARC[st.arc.kind];
  const ang = st.arc.ang, sgn = ang >= 0 ? 1 : -1;
  const deg = Math.abs(ang) * 180 / Math.PI;
  const arcA = st.arc.a * smooth((deg - 0.15) / 0.8);
  arcMat.opacity = 0.75 * st.arc.a;
  arcMat.visible = arcMat.opacity > 0.002;
  arcMesh.visible = arcA > 0.002; bodyLine.visible = st.arc.a > 0.002;
  const key = st.arc.kind + Math.abs(ang).toFixed(4);
  if (arcMesh.visible && key !== arcKey) {
    arcKey = key;
    arcMesh.geometry.dispose();
    arcMesh.geometry = new THREE.TorusGeometry(ARC_R, 0.3, 6, 64, Math.max(0.001, Math.abs(ang)));
    arcMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(D, AxD.clone().multiplyScalar(sgn), A.clone().multiplyScalar(sgn)));
  }
  const bodyDir = D.clone().multiplyScalar(Math.cos(ang)).addScaledVector(AxD, Math.sin(ang));
  bodyLine.position.copy(bodyDir).multiplyScalar(BODY_R0);
  bodyLine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bodyDir);
  bodyLine.scale.set(1, BODY_R1 - BODY_R0, 1);
  refLine.position.copy(D).multiplyScalar(BODY_R0);
  refLine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D);
  refLine.scale.copy(bodyLine.scale);
  // no roll/pitch a propria linha de nivel e a referencia; no yaw, um traco na direcao inicial do nariz
  refLine.visible = bodyLine.visible && st.arc.kind === 'yaw';

  // empuxo e destaque dos motores
  thrustMat.opacity = 0.92 * st.thrustVis;
  thrustMat.visible = thrustMat.opacity > 0.002;
  MOTORS.forEach((mo, i) => {
    const ar = thrustArrows[i];
    ar.g.visible = st.thrustVis > 0.002;
    const L = L_HOVER * st.thrust[i];
    ar.shaft.scale.y = Math.max(0.01, L - HEAD);
    ar.head.position.y = L - HEAD;
    const h = st.highlight[i];
    const up = Math.max(0, h), down = Math.max(0, -h);
    halos[i].material.opacity = 0.38 * up;
    halos[i].visible = up > 0.002;
    for (const { m, color, env } of motorMats[i]) {
      m.color.copy(color).multiplyScalar(1 - 0.45 * down);
      m.envMapIntensity = env * (1 - 0.45 * down);
      if (m.emissive) m.emissive.copy(AMBER).multiplyScalar(0.32 * up);
    }
  });

  // fade de entrada/saida
  fadeQuad.material.opacity = 1 - fadeAt(t);
  fadeQuad.visible = fadeQuad.material.opacity > 0.001;

  // rotulos: canto superior esquerdo (longe dos eixos e das setas)
  const fade = fadeAt(t);
  st.labels.forEach((l, i) => {
    const m = labels[i];
    m.material.opacity = l.a * fade;
    m.visible = l.a > 0.002;
    m.position.set(W * 0.07 + m.userData.w / 2, H * 0.885, 0);
  });
  // numero de graus junto do arco (projetado na tela)
  for (const m of degCache.values()) m.visible = false;
  if (arcA > 0.002) {
    const n = Math.round(deg);
    const m = degMesh(n);
    camera.updateMatrixWorld(); hover.updateMatrixWorld();
    const mid = D.clone().multiplyScalar(Math.cos(ang / 2)).addScaledVector(AxD, Math.sin(ang / 2)).multiplyScalar(ARC_R + 9);
    tmpV.copy(mid).applyMatrix4(hover.matrixWorld).project(camera);
    m.position.set((tmpV.x * 0.5 + 0.5) * W + m.userData.w / 2 - 4, (tmpV.y * 0.5 + 0.5) * H, 0);
    m.material.opacity = arcA * fade * 0.95;
    m.visible = true;
  }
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
