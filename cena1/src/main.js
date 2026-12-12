// drORT - Cena 1: "Da PCB vazia ao drone completo"
// Linha do tempo deterministica: tudo e funcao de t (segundos). O preview toca em tempo real;
// a exportacao chama window.__renderFrame(i) quadro a quadro.
import * as THREE from 'three';
import { scene, fadeQuad, buildEnvironment, buildComposer, applyCamera, start, showError } from './stage.js';
import { buildDrone } from './drone.js';
import { buildTimeline, DURATION, fadeAt } from './timeline.js';
import { cameraAt } from './camera.js';

const droneRoot = new THREE.Group();   // gira no final
const boardGroup = new THREE.Group();  // recebe a vibracao dos impactos
droneRoot.add(boardGroup);
scene.add(droneRoot);

let timeline, parts;
function apply(t) {
  timeline.apply(t, parts, boardGroup, droneRoot);
  fadeQuad.material.opacity = 1 - fadeAt(t);
  fadeQuad.visible = fadeQuad.material.opacity > 0.001;
  applyCamera(cameraAt(t));
}

async function init() {
  await buildEnvironment();
  parts = await buildDrone(boardGroup);
  timeline = buildTimeline(parts);
  buildComposer();
  start({ duration: DURATION, apply, cameraAt });
}

init().catch(showError);
