// Linha do tempo da montagem. Tudo e funcao pura de t (s): mesmo quadro => mesma imagem.
import * as THREE from 'three';

export const DURATION = 35.0;
export const FADE_IN = 0.6, FADE_OUT = 0.8;
export const TURN_START = 28.6;

const clamp01 = x => Math.min(1, Math.max(0, x));
const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
const easeInOutCubic = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutBack = x => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
// descida: desacelera mas ainda chega com um pouco de velocidade (sente o encaixe)
const descend = p => 0.84 * (1 - Math.pow(1 - p, 3)) + 0.16 * p;

const ORDER = [2, 3, 1, 0]; // braco da frente-direita primeiro (e o que a camera mostra)

export function buildTimeline(parts, nMotors) {
  const items = [];
  const add = (name, t0, dur, o = {}) => { if (parts[name]) items.push({ name, t0, dur, h: 60, bounce: 0.25, impact: 0.02, ...o }); };

  ['Q1', 'Q2', 'Q3', 'Q4'].forEach((n, i) => add(n, 3.0 + i * 0.22, 1.15, { h: 75, rot: [0.08, 0.5, 0.06], impact: 0.03 }));
  ['R1', 'R2', 'R3', 'R4'].forEach((n, i) => add(n, 4.5 + i * 0.12, 0.95, { h: 60, rot: [0, 0.6, 0], bounce: 0.15 }));
  ['C2', 'C3', 'C1', 'FB1'].forEach((n, i) => add(n, 5.55 + i * 0.13, 0.95, { h: 60, rot: [0, -0.6, 0], bounce: 0.15 }));
  add('J5', 6.2, 1.0, { h: 60, rot: [0, 0.5, 0], bounce: 0.15 });
  add('U3', 7.0, 1.25, { h: 70, rot: [0.05, 0.35, 0.04], impact: 0.05, bounce: 0.3 });
  add('U2', 9.0, 1.5, { h: 60, rot: [0.06, 0.28, 0.05], impact: 0.06, bounce: 0.3 });
  add('HDR_L', 11.0, 1.1, { h: 55, rot: [0, 0.15, 0.05], impact: 0.04, bounce: 0.25 });
  add('HDR_R', 11.55, 1.1, { h: 55, rot: [0, -0.15, -0.05], impact: 0.04, bounce: 0.25 });
  add('U1', 13.0, 2.5, { h: 70, rot: [0.03, 0.12, 0.02], impact: 0.12, bounce: 0.22 });

  ORDER.forEach((i, k) => {
    const mp = parts['MOTOR' + i].userData.finalPos;
    const L = Math.hypot(mp.x, mp.z);
    add('PE' + i, 17.3 + k * 0.16, 1.2, { from: [mp.x / L * 14, -46, mp.z / L * 14], impact: 0.03, bounce: 0.2, bounceDir: -1 });
    add('MOTOR' + i, 18.6 + k * 0.16, 1.25, { h: 95, rot: [0, 1.2, 0], impact: 0.05, bounce: 0.3 });
    add('TORRE' + i, 19.85 + k * 0.16, 1.0, { h: 60, rot: [0, 0.4, 0], impact: 0.04, bounce: 0.25 });
    for (let j = 0; j < 3; j++) add(`SCREW${i}_${j}`, 20.9 + k * 0.16 + j * 0.08, 0.75, { h: 14, spin: 3, bounce: 0.05, impact: 0 });
    add('ELASTIC' + i, 21.55 + k * 0.12, 0.6, { h: 7, grow: 1.3, bounce: 0.05, impact: 0 });
    for (let j = 0; j < 2; j++) {
      add(`WIRE${i}_${j}`, 21.9 + k * 0.1 + j * 0.05, 0.7, { kind: 'wire' });
      add(`SOLDER${i}_${j}`, 22.55 + k * 0.1 + j * 0.05, 0.35, { kind: 'pop' });
    }
    add('PROP' + i, 23.0 + k * 0.22, 1.3, { h: 80, rot: [0, 1.8 * (i % 2 ? 1 : -1), 0], impact: 0.03, bounce: 0.35 });
  });
  add('BATTERY', 25.6, 2.2, { from: [0, -48, 22], fromZEarly: true, impact: 0.1, bounce: 0.15, bounceDir: -1 });
  add('PLUG', 27.2, 0.8, { from: [0, 4, 24], bounce: 0.05, impact: 0.01 });
  for (let j = 0; j < 2; j++) add('BATWIRE' + j, 27.75 + j * 0.06, 0.75, { kind: 'wire' });
  const LED_ON = 28.5;

  // cada peca recebe materiais proprios (para o fade-in nao afetar outras pecas)
  for (const it of items) {
    const obj = parts[it.name];
    it.obj = obj;
    it.mats = [];
    obj.traverse(o => {
      if (!o.isMesh) return;
      if (Array.isArray(o.material)) o.material = o.material.map(m => m.clone());
      else o.material = o.material.clone();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.userData.baseOpacity = m.opacity; m.userData.baseTransparent = m.transparent; it.mats.push(m); });
    });
    if (it.kind === 'wire') obj.traverse(o => { if (o.isMesh) it.wireMesh = o; });
  }
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();

  function boardShake(t) {
    let y = 0;
    for (const it of items) {
      if (!it.impact) continue;
      const tau = t - (it.t0 + it.dur);
      if (tau < 0 || tau > 0.6) continue;
      y -= it.impact * Math.exp(-tau / 0.07) * Math.sin(2 * Math.PI * 15 * tau);
    }
    return y;
  }

  function apply(t, parts, boardGroup, droneRoot) {
    for (const it of items) {
      const { obj } = it;
      const fp = obj.userData.finalPos, fq = obj.userData.finalQuat, fs = obj.userData.finalScale;
      const p = clamp01((t - it.t0) / it.dur);
      obj.visible = t >= it.t0;
      if (!obj.visible) continue;
      // fade-in curto no comeco do movimento
      const a = clamp01(p / 0.16);
      for (const m of it.mats) {
        const tr = a < 1 || m.userData.baseTransparent;
        if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
        m.opacity = m.userData.baseOpacity * a;
        m.depthWrite = a > 0.5 || !tr;
      }
      obj.position.copy(fp);
      obj.quaternion.copy(fq);
      obj.scale.copy(fs);
      if (it.kind === 'wire') {
        const g = it.wireMesh.geometry;
        const full = g.userData.fullCount;
        g.setDrawRange(0, Math.max(6, Math.floor(full * easeInOutCubic(p) / 6) * 6));
        continue;
      }
      if (it.kind === 'pop') {
        const s = Math.max(0.001, easeOutBack(p));
        obj.scale.set(fs.x * s, fs.y * s, fs.z * s);
        continue;
      }
      const s = descend(p);
      if (it.from) {
        const sz = it.fromZEarly ? easeOutCubic(clamp01(p / 0.7)) : s;
        obj.position.x += it.from[0] * (1 - s);
        obj.position.y += it.from[1] * (1 - s);
        obj.position.z += it.from[2] * (1 - sz);
      } else {
        obj.position.y += it.h * (1 - s);
      }
      if (it.rot) {
        const r = 1 - easeOutCubic(clamp01(p / 0.9));
        tmpE.set(it.rot[0] * r, it.rot[1] * r, it.rot[2] * r);
        tmpQ.setFromEuler(tmpE);
        obj.quaternion.premultiply(tmpQ);
      }
      if (it.spin) {
        tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -(1 - s) * it.spin * Math.PI * 2);
        obj.quaternion.premultiply(tmpQ);
      }
      if (it.grow) {
        const g = 1 + (it.grow - 1) * (1 - easeOutCubic(p));
        obj.scale.set(fs.x * g, fs.y * g, fs.z * g);
      }
      // pequeno quique depois do encaixe
      const tau = t - (it.t0 + it.dur);
      if (tau > 0 && tau < 0.45) obj.position.y += (it.bounceDir || 1) * it.bounce * Math.exp(-tau / 0.06) * Math.abs(Math.sin(2 * Math.PI * 7 * tau));
    }
    boardGroup.position.y = boardShake(t);

    // LED "ON" do ESP acende quando a bateria encaixa
    const esp = parts['U1'];
    if (esp && esp.userData.ledON) {
      const k = clamp01((t - LED_ON) / 0.35);
      esp.userData.ledON.material.emissiveIntensity = 6 * k * k;
    }

    // giro final, devagar
    const tau = Math.max(0, t - TURN_START);
    const ramp = 2.0, speed = 0.30; // rad/s
    droneRoot.rotation.y = tau < ramp ? 0.5 * speed * tau * tau / ramp : speed * (tau - ramp / 2);
  }

  return { apply, items };
}

export function fadeAt(t) {
  return Math.min(clamp01(t / FADE_IN), clamp01((DURATION - t) / FADE_OUT));
}
