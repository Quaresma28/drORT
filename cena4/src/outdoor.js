// Ao ar livre: ceu de dia, gramado e arvores em volta (tudo gerado aqui, sem arquivos de fora).
// Unidades em mm, como o drone. O drone paira na origem, a 1,5 m do chao.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const GROUND_Y = -1500;
export const SUN_DIR = new THREE.Vector3(-0.55, 0.62, -0.56).normalize(); // sol alto, atras e a esquerda da camera

// gerador pseudoaleatorio fixo (a cena sai igual em todo quadro e em todo PC)
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

const skyVert = 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }';
const skyFrag = `
  varying vec3 vDir; uniform vec3 uSun; uniform float uGain;
  void main(){
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 zen = vec3(0.16, 0.34, 0.78), hor = vec3(0.72, 0.82, 0.92), grd = vec3(0.30, 0.34, 0.26);
    vec3 c = mix(hor, zen, pow(clamp(h, 0.0, 1.0), 0.45));
    c = mix(c, grd, smoothstep(0.0, -0.08, h));
    float s = max(dot(d, uSun), 0.0);
    c += vec3(1.0, 0.92, 0.78) * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 0.8 + smoothstep(0.9993, 0.9997, s) * 18.0);
    gl_FragColor = vec4(c * uGain, 1.0);
  }`;
function skyMesh(radius, gain) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), new THREE.ShaderMaterial({
    vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, uGain: { value: gain } },
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

function grassTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(7);
  g.fillStyle = '#4d6b2c'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26000; i++) {
    const x = r() * S, y = r() * S, l = 28 + r() * 30, hue = 78 + r() * 30;
    g.strokeStyle = `hsla(${hue}, ${38 + r() * 25}%, ${l}%, ${0.25 + r() * 0.4})`;
    g.lineWidth = 0.8 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 7); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// arvore: tronco + copa feita de varios "tufos" deformados, cor por vertice (mais escura embaixo e por dentro)
function tree(r, x, z, scale) {
  const trunkH = (1500 + r() * 1300) * scale, trunkR = (130 + r() * 110) * scale;
  const trunk = new THREE.CylinderGeometry(trunkR * 0.7, trunkR, trunkH, 10, 1).translate(x, GROUND_Y + trunkH / 2, z);
  const crowns = [];
  const cy = GROUND_Y + trunkH * (0.8 + r() * 0.15), R = (2100 + r() * 1400) * scale;
  const n = 9 + Math.floor(r() * 7);
  const hueBase = 0.22 + r() * 0.08;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, rr = R * (0.15 + r() * 0.6), up = R * (r() * 1.2 - 0.35);
    const rad = R * (0.45 + r() * 0.35);
    const g = new THREE.IcosahedronGeometry(rad, 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    const cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr, cyy = cy + R * 0.5 + up;
    const ph = r() * 10;
    for (let v = 0; v < p.count; v++) {
      const vx = p.getX(v), vy = p.getY(v), vz = p.getZ(v);
      const k = 1 + 0.18 * Math.sin(vx * 0.004 + ph) * Math.sin(vy * 0.005 + ph * 1.7) * Math.sin(vz * 0.0045 + ph * 0.6) + (r() - 0.5) * 0.12;
      p.setXYZ(v, cx + vx * k, cyy + vy * k * 0.85, cz + vz * k);
      const shade = 0.55 + 0.45 * (vy / rad * 0.5 + 0.5);
      const c = new THREE.Color().setHSL(hueBase + (r() - 0.5) * 0.04, 0.45 + r() * 0.15, (0.15 + r() * 0.07) * shade);
      col.set([c.r, c.g, c.b], v * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    crowns.push(g);
  }
  return { trunk, crowns };
}

export function buildOutdoor(scene, renderer) {
  scene.add(skyMesh(150000, 1.0));
  scene.fog = new THREE.Fog(new THREE.Color(0.62, 0.72, 0.82), 25000, 140000);

  const grass = grassTexture(); grass.repeat.set(500, 500);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(200000, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95, color: 0xbfcaa8 }));
  ground.position.y = GROUND_Y; ground.receiveShadow = true;
  scene.add(ground);

  // arvores: anel em volta (mais densas no fundo da camera), algumas mais perto para o desfoque
  const r = rng(42);
  const trunks = [], crowns = [];
  const add = (x, z, s) => { const t = tree(r, x, z, s); trunks.push(t.trunk); crowns.push(...t.crowns); };
  // a camera olha para +z: nessa direcao as arvores ficam mais longe (clareira com ceu), dos lados algumas mais perto
  const ang = (x, z) => Math.abs(Math.atan2(x, z));          // 0 = bem atras do drone, na linha da camera
  let placed = 0, tries = 0;
  while (placed < 110 && tries < 4000) {
    tries++;
    const a = r() * Math.PI * 2, d = 6000 + Math.pow(r(), 0.7) * 42000;
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    const off = ang(x, z);
    if (off < 0.75 && d < 16000) continue;                  // clareira atras do drone
    add(x, z, 0.8 + r() * 0.7); placed++;
  }
  const trunkMesh = new THREE.Mesh(mergeGeometries(trunks), new THREE.MeshStandardMaterial({ color: 0x5d4c3c, roughness: 0.95 }));
  const crownMesh = new THREE.Mesh(mergeGeometries(crowns), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  scene.add(trunkMesh, crownMesh);

  // ambiente (reflexos e luz difusa) a partir do mesmo ceu
  const env = new THREE.Scene();
  env.add(skyMesh(100, 1.0));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0, 0.1, 1000).texture;
  scene.environmentIntensity = 1.15;
}
