// drORT - Cena 4: "Ajuste de Kp, Ki e Kd no painel web"
// Painel (esquerda), drone ao ar livre (direita, em cima) e grafico (embaixo) saem da mesma simulacao PID.
// Mesmo drone, materiais e pos-processamento das cenas 1 a 3. Tudo e funcao de t (s).
import * as THREE from 'three';
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import {
  scene, camera, renderer, fadeQuad, shadowFloor, key, rim, fill, buildComposer, composer, dof, applyCamera,
  start, showError, W, H, SS,
} from '../../cena1/src/stage.js';
import { buildDrone, MOTORS } from '../../cena1/src/drone.js';
import { DURATION, stateAt, fadeAt, thrustAt, spinAt, smooth } from './timeline.js';
import { buildOutdoor, SUN_DIR } from './outdoor.js';
import { makeUI, LAYOUT } from './ui.js';

// ------------------------------------------------------------ palco ao ar livre
shadowFloor.visible = false;
scene.getObjectByName('halo').visible = false;
camera.far = 400000; camera.near = 3;
key.color.set(0xfff1dc); key.intensity = 3.6;
key.position.copy(SUN_DIR).multiplyScalar(700);
Object.assign(key.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 200, far: 1400 });
key.shadow.camera.updateProjectionMatrix();
rim.position.set(80, 320, 420); rim.intensity = 1400; rim.color.set(0xeaf2ff);
fill.color.set(0xbcd2ff); fill.groundColor.set(0x3e4a26); fill.intensity = 0.45;

const AMBER = new THREE.Color('#f3a442');

// hover (sobe e desce de leve) -> att (roll) -> placa
const hover = new THREE.Group(); scene.add(hover);
const att = new THREE.Group(); hover.add(att);
const boardGroup = new THREE.Group(); att.add(boardGroup);

// borrao das helices (como na cena 2)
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

// ------------------------------------------------------------ camera: atras e um pouco ao lado (a esquerda do drone fica a esquerda da tela)
// a vista e deslocada para o drone ficar no centro da area da direita, acima do grafico
const VIEW_CX = (LAYOUT.panelW + 1920) / 2, VIEW_CY = LAYOUT.splitY / 2;
function cameraAt(t) {
  const u = t / DURATION;
  const yaw = (196 + 10 * smooth(u)) * Math.PI / 180, el = (1 + 2 * Math.sin(u * Math.PI)) * Math.PI / 180, d = 540 - 30 * smooth(u);
  const target = new THREE.Vector3(0, 8, 0);
  const pos = new THREE.Vector3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(d).add(target);
  return { pos, target, focus: target.clone(), fov: 30, range: 170 };
}

// ------------------------------------------------------------ monta tudo
const uiCanvas = document.createElement('canvas');
uiCanvas.width = Math.round(W * SS); uiCanvas.height = Math.round(H * SS);
const drawUI = makeUI(uiCanvas);
const uiTex = new THREE.CanvasTexture(uiCanvas);
uiTex.colorSpace = THREE.SRGBColorSpace; uiTex.minFilter = THREE.LinearFilter; uiTex.generateMipmaps = false;
const overlay = new THREE.Scene();
const ortho = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
const uiQuad = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: uiTex, transparent: true, depthTest: false, depthWrite: false }));
uiQuad.position.set(W / 2, H / 2, 0);
overlay.add(uiQuad);

let parts, props = [], blur = [], halos = [];
async function init() {
  for (const [w, url] of [[400, inter400], [500, inter500], [600, inter600]]) {
    const ff = new FontFace('Inter', `url(${url})`, { weight: String(w) });
    await ff.load(); document.fonts.add(ff);
  }
  buildOutdoor(scene, renderer);
  parts = await buildDrone(boardGroup);
  parts.U1.userData.ledON.material.emissiveIntensity = 6;
  boardGroup.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  MOTORS.forEach((mo, i) => {
    const p = parts['PROP' + i];
    const d = blurDisc(mo.dir); p.add(d); blur.push(d);
    props.push(p);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: AMBER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(40); s.position.set(mo.x, 6, mo.z); s.renderOrder = 4;
    att.add(s); halos.push(s);
  });

  buildComposer();
  dof.bokehScale = 4.0;
  start({ duration: DURATION, apply, cameraAt, draw });
}

// ------------------------------------------------------------ quadro em t
function apply(t) {
  const st = stateAt(t);
  const cam = cameraAt(t);
  applyCamera(cam);
  camera.setViewOffset(W, H, (960 - VIEW_CX) * W / 1920, (540 - VIEW_CY) * H / 1080, W, H);

  hover.position.y = 1.6 * Math.sin(t * 1.3) + 0.8 * Math.sin(t * 2.9 + 1);
  att.rotation.z = st.th * Math.PI / 180;

  // helices: o lado que precisa subir gira mais rapido (mais empuxo)
  const th = thrustAt(t), spin = spinAt(t);
  MOTORS.forEach((mo, i) => {
    props[i].rotation.y = [0.5, 2.1, 1.2, 2.7][i] + mo.dir * spin[i];
    const w = Math.sqrt(th[i]);
    blur[i].material.uniforms.uLen.value = 0.32 * w * w;
    blur[i].material.uniforms.uOpacity.value = Math.min(1, 0.55 + 0.45 * w);
    const up = Math.max(0, th[i] - 1) / 0.42;
    halos[i].material.opacity = 0.2 * smooth(up);
    halos[i].visible = halos[i].material.opacity > 0.002;
  });

  const fade = fadeAt(t);
  fadeQuad.material.opacity = 1 - fade;
  fadeQuad.visible = fadeQuad.material.opacity > 0.001;

  drawUI(st, t, fade);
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

init().catch(showError);
