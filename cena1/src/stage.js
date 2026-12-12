// Palco compartilhado entre as cenas: renderizador, fundo, HDRI de estudio, luzes, pos-processamento,
// fade, redimensionamento e a UI do preview (play, barra de tempo, camera livre).
import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, DepthOfFieldEffect, ToneMappingEffect,
  ToneMappingMode, SMAAEffect, SMAAPreset, VignetteEffect, ShaderPass, CopyMaterial,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

export const Q = new URLSearchParams(location.search);
export const RENDER = Q.has('render');
export const W = +(Q.get('w') || 1920), H = +(Q.get('h') || 1080);
export const SS = +(Q.get('ss') || (RENDER ? 1 : Math.min(2, window.devicePixelRatio || 1)));
export const FPS = +(Q.get('fps') || 60);

// ------------------------------------------------------------ renderer
export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: RENDER });
renderer.setPixelRatio(SS);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040506);
export const camera = new THREE.PerspectiveCamera(30, W / H, 2, 3000);
scene.add(camera);
// fade de entrada/saida (plano preto colado na camera)
export const fadeQuad = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1, depthTest: false, depthWrite: false }));
fadeQuad.position.z = -3; fadeQuad.renderOrder = 999; fadeQuad.frustumCulled = false;
camera.add(fadeQuad);

// ------------------------------------------------------------ ambiente: HDRI de estudio + softboxes
export async function buildEnvironment() {
  const exr = await new EXRLoader().loadAsync('hdri/studio.exr');
  exr.mapping = THREE.EquirectangularReflectionMapping;
  const envScene = new THREE.Scene();
  envScene.background = exr;
  envScene.backgroundIntensity = 0.45;
  const box = (w, h, pos, look, inten, col = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(inten), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); envScene.add(m);
  };
  box(7, 3.5, [-4, 6, 4], [0, 0, 0], 3.0, 0xfff3e6);   // softbox principal
  box(8, 1.0, [4, 7, -6], [0, 0, 0], 1.6, 0xdfe8ff);  // faixa de recorte
  box(10, 10, [0, 9, 0], [0, 0, 0], 0.35, 0xffffff); // teto difuso
  box(4, 1.5, [6, 2, 5], [0, 0, 0], 0.9, 0xffffff);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.0, 0.1, 100);
  scene.environment = rt.texture;
  scene.environmentIntensity = 0.7;
}

// ------------------------------------------------------------ luzes
export const key = new THREE.DirectionalLight(0xfff0e0, 1.9);
key.position.set(-110, 230, 150);
key.castShadow = true;
key.shadow.mapSize.set(4096, 4096);
Object.assign(key.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 50, far: 700 });
key.shadow.bias = -0.00015;
key.shadow.normalBias = 0.03;
key.shadow.radius = 3;
scene.add(key, key.target);
export const rim = new THREE.SpotLight(0xcfe0ff, 2600, 0, 0.45, 0.8, 1.2);
rim.position.set(40, 320, -220);
scene.add(rim, rim.target);
export const fill = new THREE.HemisphereLight(0x9aa8c8, 0x120c18, 0.25);
scene.add(fill);

// chao: so recebe sombra (fundo escuro e limpo)
export const shadowFloor = new THREE.Mesh(new THREE.CircleGeometry(420, 64), new THREE.ShadowMaterial({ opacity: 0.5, color: 0x000000 }));
shadowFloor.rotation.x = -Math.PI / 2;
shadowFloor.position.y = -26;
shadowFloor.material.depthWrite = false;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);
// leve halo de fundo atras do drone (gradiente radial), para separar do preto
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(60,52,80,1)'); gr.addColorStop(0.5, 'rgba(25,22,34,1)'); gr.addColorStop(1, 'rgba(4,5,6,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.MeshBasicMaterial({ map: t, depthWrite: false, fog: false }));
  halo.position.set(0, 0, -900);
  halo.name = 'halo';
  scene.add(halo);
}

// ------------------------------------------------------------ pos-processamento
export let composer, dof, aoPass, bloom;
export function buildComposer() {
  composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
  composer.addPass(new RenderPass(scene, camera));
  aoPass = new N8AOPostPass(scene, camera, W, H);
  Object.assign(aoPass.configuration, { aoRadius: 3.5, distanceFalloff: 1.2, intensity: 2.2, color: new THREE.Color(0, 0, 0), screenSpaceRadius: false, gammaCorrection: false });
  aoPass.setQualityMode(RENDER ? 'Ultra' : 'High');
  if (Q.has('notrans')) aoPass.configuration.transparencyAware = false;
  if (Q.has('half')) aoPass.configuration.halfRes = true;
  if (!Q.has('noao')) {
    composer.addPass(aoPass);
    // devolve a imagem ao buffer que tem a textura de profundidade (evita loop de leitura/escrita no DOF)
    composer.addPass(new ShaderPass(new CopyMaterial()));
  }
  dof = new DepthOfFieldEffect(camera, { worldFocusDistance: 200, worldFocusRange: 80, bokehScale: 2.0, resolutionScale: 0.75 });
  dof.target = new THREE.Vector3();
  if (!Q.has('nodof')) composer.addPass(new EffectPass(camera, dof));
  bloom = new BloomEffect({ intensity: 0.22, luminanceThreshold: 0.92, luminanceSmoothing: 0.08, mipmapBlur: true, radius: 0.55 });
  const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.62 });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  composer.addPass(new EffectPass(camera, bloom, vignette, tone));
  composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.ULTRA })));
}

// camera da linha do tempo (pos, alvo, fov, faixa de foco), ou camera livre no preview
export let freeCam = false, controls;
export function applyCamera(c) {
  if (!freeCam) {
    if (window.__camOverride) Object.assign(c, window.__camOverride(THREE)); // so para conferencia
    camera.position.copy(c.pos);
    camera.lookAt(c.target);
    camera.fov = c.fov;
    camera.updateProjectionMatrix();
    dof.target.copy(c.focus);
    dof.cocMaterial.worldFocusRange = c.range;
  } else {
    dof.target.copy(controls.target);
    dof.cocMaterial.worldFocusRange = 120;
  }
}

export function resize() {
  if (RENDER) { renderer.setSize(W, H, false); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; composer.setSize(W, H); return; }
  const vw = window.innerWidth, vh = window.innerHeight;
  let w = vw, h = vw * H / W;
  if (h > vh) { h = vh; w = vh * W / H; }
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  composer.setSize(w, h);
  camera.aspect = W / H; camera.updateProjectionMatrix();
}

// ------------------------------------------------------------ inicio: render (quadro a quadro) ou preview
// apply(t) monta o quadro; draw(dt) desenha (por padrao, so o composer)
export function start({ duration, apply, cameraAt, draw = (dt) => composer.render(dt) }) {
  camera.aspect = W / H;
  resize();
  // compila shaders antes do primeiro quadro
  apply(duration - 0.5);
  renderer.compile(scene, camera);
  draw(0);
  apply(0);
  if (RENDER) {
    window.__renderFrame = (i) => { apply(i / FPS); draw(1 / FPS); return true; };
    window.__duration = duration;
    window.__ready = true;
    document.body.classList.add('render');
    return;
  }
  setupUI({ duration, apply, cameraAt, draw });
}

// ------------------------------------------------------------ UI do preview
function setupUI({ duration, apply, cameraAt, draw }) {
  const DURATION = duration;
  const ui = document.getElementById('ui');
  const play = document.getElementById('play');
  const slider = document.getElementById('time');
  const label = document.getElementById('label');
  const free = document.getElementById('free');
  slider.max = DURATION;
  let t = +(Q.get('t') || 0), playing = true, last = performance.now();
  controls = new OrbitControls(camera, canvas);
  controls.enabled = false;
  controls.target.set(0, 5, 0);
  play.onclick = () => { playing = !playing; play.textContent = playing ? '❚❚' : '▶'; };
  slider.oninput = () => { t = +slider.value; };
  free.onclick = () => {
    freeCam = !freeCam; controls.enabled = freeCam; free.classList.toggle('on', freeCam);
    if (freeCam) { const c = cameraAt(t); controls.target.copy(c.target); }
  };
  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { play.click(); e.preventDefault(); }
    if (e.key === 'h') ui.classList.toggle('hidden');
    if (e.key === 'ArrowRight') t = Math.min(DURATION, t + 1 / FPS);
    if (e.key === 'ArrowLeft') t = Math.max(0, t - 1 / FPS);
  });
  window.addEventListener('resize', resize);
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { t += dt; if (t > DURATION) t = 0; }
    apply(t);
    if (freeCam) controls.update();
    draw(dt);
    slider.value = t;
    label.textContent = t.toFixed(2) + ' s';
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function showError(e) {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="color:#f66">${e.stack}</pre>`);
  window.__error = String(e.stack || e);
}
