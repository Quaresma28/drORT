// drORT - Walkthrough do projeto no KiCad: o esquematico real (Drone.kicad_sch) e depois a placa (Drone.kicad_pcb),
// desenhados a partir dos proprios arquivos, numa janela no estilo do KiCad. Um cursor navega como uma pessoa:
// aproxima cada bloco, seleciona, destaca uma rede, abre o editor de PCB e liga/desliga camadas.
// Na coluna da direita fica a lista de passos com a explicacao do passo atual. Tudo e funcao de t (s).
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import { drawSchematic, SCH, PAGE, glabelPos } from './sch.js';
import { drawPcb, PCB, PCOL, LAYERS, BOARD } from './pcb.js';

// ------------------------------------------------------------ roteiro
const center = r => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
const symC = ref => center(SCH.syms[ref]);
const fpC = ref => PCB.fps.find(f => f.ref === ref).p;

const SCH_STEPS = [
  { name: 'Alimentação', refs: ['J5', 'U3'], rect: [166, 40, 228, 68], click: symC('U3'),
    desc: 'J5 é a entrada da bateria (BAT+). O U3, módulo buck-boost TPS63802, entrega 3,3 V estáveis (+3.3VA) mesmo com a bateria descarregando.' },
  { name: 'Filtragem do 3,3 V', refs: ['FB1', 'C1', 'C2', 'C3'], rect: [90, 46, 154, 72], click: symC('FB1'),
    desc: 'A ferrite FB1 separa o 3,3 V do regulador (+3.3VA) do 3,3 V da lógica (+3.3V). C1, C2 e C3 seguram os picos que os motores causam.' },
  { name: 'ESP32 (U1)', refs: ['U1'], rect: [34, 34, 104, 112], click: symC('U1'),
    desc: 'O cérebro do drone: lê o sensor, roda o controle e gera o PWM dos quatro motores nos GPIO 26, 17, 16 e 13.' },
  { name: 'Sensor MPU-6050 (U2)', refs: ['U2'], rect: [110, 78, 164, 110], click: symC('U2'),
    desc: 'Acelerômetro e giroscópio. Conversa com o ESP32 por I²C através dos rótulos SDA e SCL (GPIO 21 e 22).' },
  { name: 'Conectores dos motores', refs: ['J1', 'J2', 'J3', 'J4'], rect: [164, 64, 214, 122], click: symC('J2'),
    desc: 'J1 a J4 recebem BAT+ direto no positivo de cada motor; o negativo volta pelo MOSFET que liga e desliga o motor.' },
  { name: 'Acionamento (Q1–Q4)', refs: ['Q1', 'Q2', 'Q3', 'Q4', 'R1', 'R2', 'R3', 'R4'], rect: [204, 72, 266, 126], click: symC('Q2'),
    desc: 'MOSFETs canal N recebem o PWM no gate (MOTOR1 a MOTOR4). O resistor de 10 kΩ mantém o motor desligado enquanto o ESP32 inicia.' },
  { name: 'Rótulos e redes', net: 'MOTOR1', rect: [34, 36, 266, 128], click: glabelPos('MOTOR1', 'right'),
    desc: 'Rótulos com o mesmo nome são o mesmo fio. Com o destaque de rede, MOTOR1 acende do GPIO 26 do ESP32 até o gate do Q1.' },
];
const B = BOARD, BPAD = 4;
const PCB_STEPS = [
  { name: 'Contorno = chassi', rect: [B[0] - BPAD, B[1] - BPAD, B[2] + BPAD, B[3] + BPAD],
    desc: 'A placa é o próprio chassi: o contorno em X (camada Edge.Cuts) já desenha os braços e os furos de fixação dos motores.' },
  { name: 'Componentes no centro', rect: [174, 42, 234, 102], click: fpC('U1'),
    desc: 'Tudo fica no centro para equilibrar o peso: ESP32, sensor, regulador, filtros e os quatro MOSFETs a 45°, cada um virado para o seu braço.' },
  { name: 'Trilhas de potência e de sinal', rect: [164, 36, 244, 114],
    desc: 'Trilhas largas (1,5 a 3 mm) levam a corrente da bateria aos motores. As finas (0,3 mm) levam os sinais de I²C e PWM.' },
  { name: 'Duas camadas de cobre', rect: [B[0] - BPAD, B[1] - BPAD, B[2] + BPAD, B[3] + BPAD],
    desc: `Frente em vermelho e verso em azul, ligados por ${PCB.vias.length} vias. O conector da bateria (J5) fica no verso.` },
  { name: 'Plano de terra (GND)', rect: [B[0] - BPAD, B[1] - BPAD, B[2] + BPAD, B[3] + BPAD],
    desc: 'O cobre que sobra vira GND nas duas faces: um caminho curto para a corrente voltar e uma blindagem contra ruído.' },
];

const INTRO = 3.6, STEP = 4.7, STEP_NET = 5.6, TRANS = 3.0, PSTEP = 4.9, OUTRO = 3.8, MOVE = 1.1;
const T_SCH = INTRO;
const T_NET = T_SCH + (SCH_STEPS.length - 1) * STEP;
const T_TR = T_NET + STEP_NET;                // cursor vai ao botao do editor de PCB
const T_PCB = T_TR + TRANS;
const T_OUT = T_PCB + PCB_STEPS.length * PSTEP;
export const DURATION = T_OUT + OUTRO;
const schStart = k => (k < SCH_STEPS.length - 1 ? T_SCH + k * STEP : T_NET);
const pcbStart = k => T_PCB + k * PSTEP;

const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease = x => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, f) => a + (b - a) * f;
const bump = (t, t0, up = 0.08, down = 0.28) => (t < t0 - up || t > t0 + down ? 0 : t < t0 ? 1 - (t0 - t) / up : 1 - (t - t0) / down);

// ------------------------------------------------------------ janela (pixels de 1920 x 1080; janela ocupa 0..1280)
const VW = 1280, VH = 1080;
const TITLE_H = 34, MENU_H = 26, TOOL_H = 40, STATUS_H = 28, MSG_H = 44, LT_W = 38, RT_W = 38, PANEL_W = 236;
const CAN = {
  sch: { x: LT_W, y: TITLE_H + MENU_H + TOOL_H, w: VW - LT_W - RT_W, h: VH - TITLE_H - MENU_H - TOOL_H - STATUS_H - MSG_H },
  pcb: { x: LT_W, y: TITLE_H + MENU_H + TOOL_H, w: VW - LT_W - RT_W - PANEL_W, h: VH - TITLE_H - MENU_H - TOOL_H - STATUS_H - MSG_H },
};
function viewFor(r, c, pad = 0.06) {
  const w = r[2] - r[0], h = r[3] - r[1];
  const s = Math.min(c.w * (1 - pad) / w, c.h * (1 - pad) / h);
  return { s, cx: (r[0] + r[2]) / 2, cy: (r[1] + r[3]) / 2 };
}
const SCH_FULL = viewFor([0, 0, PAGE.w, PAGE.h], CAN.sch, 0.04);
const SCH_VIEWS = SCH_STEPS.map(s => viewFor(s.rect, CAN.sch, 0.1));
const PCB_VIEWS = PCB_STEPS.map(s => viewFor(s.rect, CAN.pcb, 0.06));
const PCB_OUT = viewFor([B[0] - 8, B[1] - 8, B[2] + 8, B[3] + 8], CAN.pcb, 0.04);

function mixView(a, b, f) {
  return { s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), f)), cx: lerp(a.cx, b.cx, f), cy: lerp(a.cy, b.cy, f) };
}
function schView(t) {
  const k = schStepAt(t);
  if (k < 0) return SCH_FULL;
  return mixView(k === 0 ? SCH_FULL : SCH_VIEWS[k - 1], SCH_VIEWS[k], ease((t - schStart(k)) / MOVE));
}
function pcbView(t) {
  if (t < T_PCB) return PCB_VIEWS[0];
  if (t >= T_OUT) return mixView(PCB_VIEWS[PCB_VIEWS.length - 1], PCB_OUT, ease((t - T_OUT) / 1.4));
  const k = Math.min(PCB_STEPS.length - 1, Math.floor((t - T_PCB) / PSTEP));
  const prev = k === 0 ? PCB_VIEWS[0] : PCB_VIEWS[k - 1];
  return mixView(prev, PCB_VIEWS[k], ease((t - pcbStart(k)) / MOVE));
}
const schStepAt = t => { if (t < T_SCH) return -1; for (let i = SCH_STEPS.length - 1; i >= 0; i--) if (t >= schStart(i)) return i; return -1; };
const pcbStepAt = t => (t < T_PCB ? -1 : Math.min(PCB_STEPS.length - 1, Math.floor((t - T_PCB) / PSTEP)));

const w2s = (v, c, p) => [c.x + c.w / 2 + (p[0] - v.cx) * v.s, c.y + c.h / 2 + (p[1] - v.cy) * v.s];
const s2w = (v, c, p) => [v.cx + (p[0] - c.x - c.w / 2) / v.s, v.cy + (p[1] - c.y - c.h / 2) / v.s];

// ------------------------------------------------------------ barras de ferramentas (posicoes dos icones)
const SCH_TOOLS = ['new', 'open', 'save', '|', 'setup', 'print', 'plot', '|', 'paste', 'undo', 'redo', '|', 'find', 'replace', '|', 'refresh', 'zin', 'zout', 'zfit', 'zsel', '|',
  'rotl', 'rotr', 'mirv', 'mirh', '|', 'hier', 'nav', '|', 'symed', 'symlib', '|', 'annot', 'erc', 'sim', 'fpassign', 'bom', '|', 'pcb', 'scripting'];
const PCB_TOOLS = ['new', 'open', 'save', '|', 'setup', 'print', 'plot', '|', 'undo', 'redo', '|', 'find', '|', 'refresh', 'zin', 'zout', 'zfit', 'zsel', '|',
  'rotl', 'rotr', 'flip', '|', 'fped', 'fplib', '|', 'sch', '|', 'drc', '3d', '|', 'layer'];
const LEFT_TOOLS = { sch: ['grid', 'polar', 'mm', 'cross', '|', 'hidden', 'pinsc', 'bus'], pcb: ['grid', 'polar', 'mm', 'cross', '|', 'ratsnest', 'netcolor', '|', 'fill', 'outline'] };
const SCH_RIGHT = ['select', 'hilite', '|', 'symbol', 'power', 'wire', 'bus', 'entry', 'noconn', 'junction', 'label', 'glabel', 'hlabel', 'sheet', '|', 'text', 'tbox', 'line', 'rect', 'circle', 'image'];
const PCB_RIGHT = ['select', 'hilite', 'tune', '|', 'footprint', 'route', 'diffpair', 'tune2', 'via', 'zone', 'rule', '|', 'line', 'arc', 'rect', 'circle', 'poly', 'text', 'tbox', 'dim', '|', 'origin', 'measure'];
function layoutRow(list, x0, y, step) {
  const pos = {}; let x = x0;
  for (const n of list) { if (n === '|') { x += 10; continue; } pos[n] = [x, y]; x += step; }
  return pos;
}
function layoutCol(list, x, y0, step) {
  const pos = {}; let y = y0;
  for (const n of list) { if (n === '|') { y += 10; continue; } pos[n] = [x, y]; y += step; }
  return pos;
}
const TOOLY = TITLE_H + MENU_H + TOOL_H / 2;
const TPOS = { sch: layoutRow(SCH_TOOLS, 22, TOOLY, 30), pcb: layoutRow(PCB_TOOLS, 22, TOOLY, 30) };
const LPOS = { sch: layoutCol(LEFT_TOOLS.sch, LT_W / 2, TITLE_H + MENU_H + TOOL_H + 20, 32), pcb: layoutCol(LEFT_TOOLS.pcb, LT_W / 2, TITLE_H + MENU_H + TOOL_H + 20, 32) };
const RPOS = { sch: layoutCol(SCH_RIGHT, VW - RT_W / 2, TITLE_H + MENU_H + TOOL_H + 20, 32),
  pcb: layoutCol(PCB_RIGHT, VW - PANEL_W - RT_W / 2, TITLE_H + MENU_H + TOOL_H + 20, 32) };
const PANEL_X = VW - PANEL_W, LAYER_Y0 = TITLE_H + MENU_H + TOOL_H + 64, LAYER_DY = 27;
const eyePos = name => [PANEL_X + 22, LAYER_Y0 + LAYERS.findIndex(l => l[0] === name) * LAYER_DY];

// ------------------------------------------------------------ cursor: pontos por onde passa (tela ou mundo)
// { t: chega em t, d: duracao do trajeto, sp: 'sch'|'pcb'|'ui', p }
const WAY = [];
const way = (t, d, sp, p) => WAY.push({ t, d, sp, p });
const CLICKS = [];
way(0, 0, 'ui', [700, 760]);
SCH_STEPS.forEach((s, k) => {
  const t0 = schStart(k);
  if (s.net) {
    way(t0 + 1.0, 0.8, 'ui', RPOS.sch.hilite); CLICKS.push(t0 + 1.15);
    way(t0 + 2.1, 0.9, 'sch', s.click); CLICKS.push(t0 + 2.3);
  } else { way(t0 + 1.25, 0.95, 'sch', s.click); CLICKS.push(t0 + 1.45); }
});
way(T_TR + 1.1, 1.0, 'ui', TPOS.sch.pcb); CLICKS.push(T_TR + 1.75);
way(T_PCB + 0.7, 0.7, 'ui', [CAN.pcb.x + CAN.pcb.w * 0.62, CAN.pcb.y + CAN.pcb.h * 0.78]);
way(pcbStart(1) + 1.25, 0.95, 'pcb', PCB_STEPS[1].click); CLICKS.push(pcbStart(1) + 1.45);
way(pcbStart(2) + 1.2, 0.9, 'pcb', [204, 94]);
way(pcbStart(3) + 1.1, 0.9, 'ui', eyePos('F.Cu')); CLICKS.push(pcbStart(3) + 1.3, pcbStart(3) + 3.1);
way(pcbStart(4) + 1.0, 0.9, 'ui', LPOS.pcb.fill); CLICKS.push(pcbStart(4) + 1.2);
way(T_OUT + 0.9, 0.9, 'ui', [CAN.pcb.x + CAN.pcb.w * 0.82, CAN.pcb.y + CAN.pcb.h * 0.86]);
const HILITE_T = schStart(SCH_STEPS.length - 1) + 2.3;
const FCU_OFF = pcbStart(3) + 1.3, FCU_ON = pcbStart(3) + 3.1, FILL_T = pcbStart(4) + 1.2;

function cursorAt(t, views) {
  const toScr = w => (w.sp === 'ui' ? w.p : w.sp === 'sch' ? w2s(views.sch, CAN.sch, w.p) : w2s(views.pcb, CAN.pcb, w.p));
  let i = 0; while (i + 1 < WAY.length && WAY[i + 1].t - WAY[i + 1].d <= t) i++;
  const cur = WAY[i], nxt = WAY[i + 1];
  if (nxt && t > nxt.t - nxt.d) {
    const f = ease((t - (nxt.t - nxt.d)) / nxt.d);
    const a = toScr(cur), b = toScr(nxt);
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
  }
  return toScr(cur);
}
const pressAt = t => CLICKS.reduce((m, c) => Math.max(m, bump(t, c)), 0);

// ------------------------------------------------------------ desenho
const Q = new URLSearchParams(location.search);
const RENDER = Q.has('render');
const W = +(Q.get('w') || 1920), H = +(Q.get('h') || 1080), FPS = +(Q.get('fps') || 60);
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const g = canvas.getContext('2d');
const F = (w, px) => `${w} ${px}px Inter, "Segoe UI", sans-serif`;
const INK = a => `rgba(236,230,244,${a})`;
const LIME = a => `rgba(175,215,99,${a})`;
const UI = { bar: '#F3F3F3', menu: '#F9F9F9', tool: '#F0F0F0', line: '#D4D4D4', text: '#1E1E1E', icon: '#4B4B4B', dim: '#8A8A8A', press: '#CCE4F7', pressLine: '#5A9BD5' };

function wrap(text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const tryL = line ? line + ' ' + w : w;
    if (g.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL;
  }
  if (line) out.push(line);
  return out;
}

// icones simples e genericos (desenho a traco, 22 px)
function icon(name, x, y, state = 0) {
  g.save(); g.translate(x, y);
  if (state > 0) {
    g.fillStyle = state > 1 ? UI.press : 'rgba(0,0,0,0.07)'; g.strokeStyle = state > 1 ? UI.pressLine : 'rgba(0,0,0,0.12)';
    g.beginPath(); g.roundRect(-13, -13, 26, 26, 4); g.fill(); g.lineWidth = 1; g.stroke();
  }
  g.strokeStyle = UI.icon; g.fillStyle = UI.icon; g.lineWidth = 1.5; g.lineCap = 'round'; g.lineJoin = 'round';
  const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const R = (x0, y0, w, h, fill) => { g.beginPath(); g.rect(x0, y0, w, h); fill ? g.fill() : g.stroke(); };
  const C = (cx, cy, r, fill) => { g.beginPath(); g.arc(cx, cy, r, 0, 7); fill ? g.fill() : g.stroke(); };
  switch (name) {
    case 'new': L(-5, -8, 3, -8, 7, -4, 7, 8, -5, 8, -5, -8); L(3, -8, 3, -4, 7, -4); break;
    case 'open': L(-8, -5, -3, -5, -1, -3, 7, -3, 7, 7, -8, 7, -8, -5); L(-8, 1, 8, 1); break;
    case 'save': R(-7, -7, 14, 14); R(-4, -7, 8, 5); R(-4, 2, 8, 5); break;
    case 'setup': C(0, 0, 3); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; L(Math.cos(a) * 5, Math.sin(a) * 5, Math.cos(a) * 8, Math.sin(a) * 8); } break;
    case 'print': R(-7, -2, 14, 7); R(-4, -8, 8, 6); R(-4, 3, 8, 5); break;
    case 'plot': L(-7, 6, -2, -2, 2, 2, 7, -6); L(-8, 8, 8, 8); break;
    case 'paste': R(-6, -6, 12, 14); R(-3, -8, 6, 4, 1); break;
    case 'undo': g.beginPath(); g.arc(1, 1, 6, Math.PI * 1.1, Math.PI * 0.4); g.stroke(); L(-7, -4, -5, 1, -1, -2); break;
    case 'redo': g.beginPath(); g.arc(-1, 1, 6, Math.PI * 0.6, Math.PI * 1.9, true); g.stroke(); L(7, -4, 5, 1, 1, -2); break;
    case 'find': case 'zin': case 'zout': case 'zfit': case 'zsel': case 'replace':
      C(-2, -2, 5.5); L(2, 2, 7, 7);
      if (name === 'zin') { L(-5, -2, 1, -2); L(-2, -5, -2, 1); }
      if (name === 'zout') L(-5, -2, 1, -2);
      if (name === 'zfit') R(-4.5, -4.5, 5, 5);
      if (name === 'zsel') { g.setLineDash([2, 2]); R(-5, -5, 6, 6); g.setLineDash([]); }
      break;
    case 'refresh': g.beginPath(); g.arc(0, 0, 6, 0.3, Math.PI * 1.8); g.stroke(); L(6, -6, 6, -1, 1, -1); break;
    case 'rotl': case 'rotr': g.beginPath(); g.arc(0, 1, 6, Math.PI, Math.PI * 2.2); g.stroke(); L(name === 'rotl' ? -9 : 9, -2, name === 'rotl' ? -6 : 6, 1, name === 'rotl' ? -3 : 3, -2); break;
    case 'mirv': case 'flip': L(0, -8, 0, 8); L(-7, -4, -3, 0, -7, 4, -7, -4); L(7, -4, 3, 0, 7, 4, 7, -4); break;
    case 'mirh': L(-8, 0, 8, 0); L(-4, -7, 0, -3, 4, -7, -4, -7); L(-4, 7, 0, 3, 4, 7, -4, 7); break;
    case 'hier': R(-7, -7, 6, 5); R(1, 2, 6, 5); L(-4, -2, -4, 4, 1, 4); break;
    case 'nav': R(-7, -6, 14, 12); L(-7, -2, 7, -2); break;
    case 'symed': case 'symlib': g.strokeStyle = '#8B1C1C'; R(-5, -6, 10, 12); L(-9, -3, -5, -3); L(-9, 3, -5, 3); L(5, 0, 9, 0); if (name === 'symlib') { g.strokeStyle = UI.icon; L(-8, 8, 8, 8); } break;
    case 'fped': case 'fplib': case 'footprint': g.fillStyle = '#B23A3A'; R(-7, -5, 4, 4, 1); R(3, -5, 4, 4, 1); R(-7, 3, 4, 4, 1); R(3, 3, 4, 4, 1); g.strokeStyle = '#C9B23A'; R(-4, -3, 8, 8); break;
    case 'annot': g.font = F(700, 10); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('U?', 0, -2); L(-6, 6, 6, 6); break;
    case 'erc': case 'drc': g.strokeStyle = '#2E7D32'; L(-7, 0, -2, 5, 7, -6); g.strokeStyle = UI.icon; break;
    case 'sim': g.beginPath(); for (let i = 0; i <= 16; i++) { const xx = -8 + i, yy = -4 * Math.sin(i / 16 * Math.PI * 2); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); break;
    case 'fpassign': R(-8, -5, 6, 10); g.fillStyle = '#B23A3A'; R(3, -5, 5, 4, 1); R(3, 1, 5, 4, 1); L(-2, 0, 2, 0); break;
    case 'bom': R(-6, -8, 12, 16); L(-3, -4, 3, -4); L(-3, 0, 3, 0); L(-3, 4, 3, 4); break;
    case 'pcb': g.fillStyle = '#2E7D32'; g.beginPath(); g.roundRect(-9, -7, 18, 14, 2); g.fill(); g.fillStyle = '#E0C040'; R(-6, -4, 3, 3, 1); R(3, -4, 3, 3, 1); R(-6, 2, 3, 3, 1); g.strokeStyle = '#E0C040'; g.lineWidth = 1.2; L(-3, -2.5, 3, -2.5); L(-3, 3.5, 2, 3.5, 4, 1); break;
    case 'sch': g.strokeStyle = '#8B1C1C'; R(-4, -5, 8, 10); L(-9, -2, -4, -2); L(4, 2, 9, 2); g.strokeStyle = '#009600'; L(-9, -2, -9, 6); break;
    case '3d': L(-7, -3, 0, -7, 7, -3, 7, 5, 0, 9, -7, 5, -7, -3); L(-7, -3, 0, 1, 7, -3); L(0, 1, 0, 9); break;
    case 'scripting': g.font = F(700, 11); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('>_', 0, 0); break;
    case 'grid': for (let i = -6; i <= 6; i += 4) for (let j = -6; j <= 6; j += 4) C(i, j, 1, 1); break;
    case 'polar': C(0, 0, 7); L(0, 0, 6, -4); break;
    case 'mm': g.font = F(600, 10); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('mm', 0, 0); break;
    case 'cross': L(-8, 0, 8, 0); L(0, -8, 0, 8); break;
    case 'hidden': g.setLineDash([2, 2]); R(-6, -6, 12, 12); g.setLineDash([]); break;
    case 'pinsc': L(-8, 0, -2, 0); R(-2, -5, 9, 10); break;
    case 'bus': g.lineWidth = 3; g.strokeStyle = '#2F6FC0'; L(-8, 4, 8, -4); break;
    case 'fill': g.fillStyle = '#B23A3A'; g.beginPath(); g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(8, 6); g.lineTo(-8, 6); g.fill(); break;
    case 'outline': g.strokeStyle = '#B23A3A'; g.setLineDash([3, 2]); R(-8, -6, 16, 12); g.setLineDash([]); break;
    case 'ratsnest': L(-7, 6, 7, -6); C(-7, 6, 1.5, 1); C(7, -6, 1.5, 1); break;
    case 'netcolor': g.fillStyle = '#C83434'; R(-7, -7, 7, 7, 1); g.fillStyle = '#4D7FC4'; R(0, 0, 7, 7, 1); break;
    case 'select': g.beginPath(); g.moveTo(-5, -8); g.lineTo(-5, 6); g.lineTo(-1, 2); g.lineTo(2, 8); g.lineTo(4, 7); g.lineTo(1, 1); g.lineTo(6, 1); g.closePath(); g.fill(); break;
    case 'hilite': g.strokeStyle = '#D000D0'; g.lineWidth = 2.2; L(-8, 5, -2, 5, -2, -4, 8, -4); g.fillStyle = '#D000D0'; C(-2, 5, 2, 1); break;
    case 'symbol': g.strokeStyle = '#8B1C1C'; g.beginPath(); g.moveTo(-5, -7); g.lineTo(6, 0); g.lineTo(-5, 7); g.closePath(); g.stroke(); break;
    case 'power': L(0, 8, 0, -2); L(-5, -2, 5, -2); L(-3, -5, 3, -5); L(-1, -8, 1, -8); break;
    case 'wire': g.strokeStyle = '#009600'; g.lineWidth = 2; L(-8, 6, -8, -2, 8, -2); break;
    case 'entry': g.strokeStyle = '#2F6FC0'; L(-6, 6, 6, -6); break;
    case 'noconn': g.strokeStyle = '#2F6FC0'; L(-5, -5, 5, 5); L(-5, 5, 5, -5); break;
    case 'junction': g.fillStyle = '#009600'; C(0, 0, 4, 1); break;
    case 'label': g.font = F(700, 11); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A', 0, -1); L(-8, 7, 8, 7); break;
    case 'glabel': case 'hlabel': g.strokeStyle = '#8B1C1C'; g.beginPath(); g.moveTo(-9, 0); g.lineTo(-5, -5); g.lineTo(8, -5); g.lineTo(8, 5); g.lineTo(-5, 5); g.closePath(); g.stroke(); break;
    case 'sheet': g.strokeStyle = '#8B1C1C'; R(-7, -7, 14, 14); L(-7, -3, 7, -3); break;
    case 'text': g.font = F(700, 13); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T', 0, 0); break;
    case 'tbox': R(-8, -6, 16, 12); g.font = F(700, 9); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T', 0, 0); break;
    case 'line': L(-7, 7, 7, -7); break;
    case 'rect': R(-7, -5, 14, 10); break;
    case 'circle': C(0, 0, 7); break;
    case 'arc': g.beginPath(); g.arc(0, 6, 9, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); break;
    case 'poly': g.beginPath(); g.moveTo(-7, 5); g.lineTo(-3, -7); g.lineTo(7, -3); g.lineTo(5, 7); g.closePath(); g.stroke(); break;
    case 'image': R(-8, -6, 16, 12); L(-8, 5, -2, -1, 3, 4, 5, 2, 8, 5); break;
    case 'route': g.strokeStyle = '#C83434'; g.lineWidth = 3; L(-8, 6, -2, 0, 8, 0); break;
    case 'diffpair': g.strokeStyle = '#C83434'; g.lineWidth = 2; L(-8, 4, 0, -3, 8, -3); L(-8, 8, 0, 1, 8, 1); break;
    case 'tune': case 'tune2': g.strokeStyle = '#C83434'; g.lineWidth = 2; L(-8, 0, -5, 0, -5, -5, -1, -5, -1, 5, 3, 5, 3, 0, 8, 0); break;
    case 'via': g.fillStyle = '#C8C8C8'; C(0, 0, 6, 1); g.fillStyle = '#333'; C(0, 0, 2.5, 1); break;
    case 'zone': g.fillStyle = 'rgba(200,52,52,0.55)'; g.beginPath(); g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(8, 6); g.lineTo(-3, 6); g.lineTo(-8, 1); g.closePath(); g.fill(); break;
    case 'rule': g.strokeStyle = '#C83434'; g.setLineDash([3, 2]); R(-8, -6, 16, 12); g.setLineDash([]); break;
    case 'dim': L(-8, 0, 8, 0); L(-8, -5, -8, 5); L(8, -5, 8, 5); break;
    case 'origin': C(0, 0, 4); L(-8, 0, 8, 0); L(0, -8, 0, 8); break;
    case 'measure': L(-8, 5, 8, -5); L(-8, 5, -8, 1); L(8, -5, 8, -1); break;
    case 'layer': break;
    default: R(-6, -6, 12, 12);
  }
  g.restore();
}

// estado de destaque dos icones (2 = pressionado/ativo, 1 = hover)
function toolState(kind, name, t, cur) {
  const pos = kind.pos[name];
  const hover = pos && Math.abs(cur[0] - pos[0]) < 13 && Math.abs(cur[1] - pos[1]) < 13 ? 1 : 0;
  return Math.max(hover, kind.active && kind.active(name, t) ? 2 : 0);
}

function drawChrome(mode, t, cur, info) {
  const pcb = mode === 'pcb';
  // barra de titulo
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, VW, TITLE_H);
  g.save(); g.translate(18, TITLE_H / 2);
  if (pcb) { g.fillStyle = '#2E7D32'; g.beginPath(); g.roundRect(-8, -7, 16, 14, 2); g.fill(); g.fillStyle = '#E0C040'; g.fillRect(-5, -3, 3, 3); g.fillRect(2, 1, 3, 3); }
  else { g.strokeStyle = '#8B1C1C'; g.lineWidth = 1.6; g.strokeRect(-5, -6, 10, 12); g.beginPath(); g.moveTo(-9, -2); g.lineTo(-5, -2); g.moveTo(5, 2); g.lineTo(9, 2); g.stroke(); }
  g.restore();
  g.font = F(400, 14); g.fillStyle = UI.text; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText(pcb ? 'Drone — Editor de PCB' : 'Drone [/] — Editor de Esquemático', 40, TITLE_H / 2 + 1);
  g.strokeStyle = UI.icon; g.lineWidth = 1.2;
  const bx = VW - 46 * 3;
  g.beginPath(); g.moveTo(bx + 18, 17); g.lineTo(bx + 28, 17); g.stroke();
  g.strokeRect(bx + 46 + 18, 12, 10, 10);
  g.beginPath(); g.moveTo(bx + 92 + 18, 12); g.lineTo(bx + 92 + 28, 22); g.moveTo(bx + 92 + 28, 12); g.lineTo(bx + 92 + 18, 22); g.stroke();
  // menus
  g.fillStyle = UI.menu; g.fillRect(0, TITLE_H, VW, MENU_H);
  const menus = pcb ? ['Arquivo', 'Editar', 'Visualizar', 'Posicionar', 'Rotear', 'Inspecionar', 'Ferramentas', 'Preferências', 'Ajuda']
    : ['Arquivo', 'Editar', 'Visualizar', 'Posicionar', 'Inspecionar', 'Ferramentas', 'Preferências', 'Ajuda'];
  g.font = F(400, 13); g.fillStyle = UI.text; let mx = 12;
  for (const m of menus) { g.fillText(m, mx, TITLE_H + MENU_H / 2 + 1); mx += g.measureText(m).width + 22; }
  // barra superior
  g.fillStyle = UI.tool; g.fillRect(0, TITLE_H + MENU_H, VW, TOOL_H);
  g.fillStyle = UI.line; g.fillRect(0, TITLE_H + MENU_H + TOOL_H - 1, VW, 1);
  const tp = TPOS[mode];
  for (const n of Object.keys(tp)) {
    if (n === 'layer') continue;
    icon(n, tp[n][0], tp[n][1], toolState({ pos: tp, active: info.topActive }, n, t, cur));
  }
  for (const list of [pcb ? PCB_TOOLS : SCH_TOOLS]) {
    let x = 22 - 15;
    for (const n of list) { if (n === '|') { g.fillStyle = UI.line; g.fillRect(x + 4, TITLE_H + MENU_H + 9, 1, TOOL_H - 18); x += 10; } else x += 30; }
  }
  if (pcb) { // seletor de camada e de largura de trilha
    const x0 = tp.layer[0] - 10, y0 = TOOLY - 12;
    g.fillStyle = '#FFFFFF'; g.strokeStyle = '#BDBDBD'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(x0, y0, 150, 24, 3); g.fill(); g.stroke();
    g.fillStyle = PCOL.fcu; g.fillRect(x0 + 8, y0 + 7, 10, 10);
    g.font = F(400, 13); g.fillStyle = UI.text; g.fillText('F.Cu (PgUp)', x0 + 26, TOOLY + 1);
    g.beginPath(); g.moveTo(x0 + 134, TOOLY - 2); g.lineTo(x0 + 139, TOOLY + 3); g.lineTo(x0 + 144, TOOLY - 2); g.strokeStyle = UI.icon; g.stroke();
    g.fillStyle = '#FFFFFF'; g.strokeStyle = '#BDBDBD'; g.beginPath(); g.roundRect(x0 + 160, y0, 200, 24, 3); g.fill(); g.stroke();
    g.fillStyle = UI.text; g.fillText('Trilha: usar classe de rede', x0 + 168, TOOLY + 1);
  }
  // barra esquerda
  const ly0 = TITLE_H + MENU_H + TOOL_H;
  g.fillStyle = UI.tool; g.fillRect(0, ly0, LT_W, VH - ly0 - STATUS_H);
  g.fillStyle = UI.line; g.fillRect(LT_W - 1, ly0, 1, VH - ly0 - STATUS_H);
  const lp = LPOS[mode];
  for (const n of Object.keys(lp)) icon(n, lp[n][0], lp[n][1], toolState({ pos: lp, active: info.leftActive }, n, t, cur));
  // barra direita
  const rp = RPOS[mode], rx = rp.select[0] - RT_W / 2;
  g.fillStyle = UI.tool; g.fillRect(rx, ly0, RT_W, VH - ly0 - STATUS_H);
  g.fillStyle = UI.line; g.fillRect(rx, ly0, 1, VH - ly0 - STATUS_H);
  for (const n of Object.keys(rp)) icon(n, rp[n][0], rp[n][1], toolState({ pos: rp, active: info.rightActive }, n, t, cur));
  // painel de aparencia (PCB)
  if (pcb) drawPanel(t, cur, info);
  // painel de mensagens (item selecionado) e barra de status
  const my = VH - STATUS_H - MSG_H;
  g.fillStyle = '#FAFAFA'; g.fillRect(0, my, pcb ? PANEL_X : VW, MSG_H);
  g.fillStyle = UI.line; g.fillRect(0, my, pcb ? PANEL_X : VW, 1);
  if (info.msg && info.msgA > 0.01) {
    g.globalAlpha = info.msgA; let x = 16;
    for (const [k, v] of info.msg) {
      g.font = F(400, 12); g.fillStyle = UI.dim; g.fillText(k, x, my + 14);
      g.font = F(500, 13); g.fillStyle = UI.text; g.fillText(v, x, my + 32);
      x += Math.max(g.measureText(v).width, 60) + 34;
    }
    g.globalAlpha = 1;
  }
  g.fillStyle = UI.tool; g.fillRect(0, VH - STATUS_H, VW, STATUS_H);
  g.fillStyle = UI.line; g.fillRect(0, VH - STATUS_H, VW, 1);
  g.font = F(400, 12.5); g.fillStyle = '#333';
  const st = info.status;
  let sx = 14;
  for (const s of st) { g.fillText(s, sx, VH - STATUS_H / 2 + 1); sx += Math.max(g.measureText(s).width + 26, 0); }
}

function drawPanel(t, cur, info) {
  const y0 = TITLE_H + MENU_H + TOOL_H;
  g.fillStyle = '#F7F7F7'; g.fillRect(PANEL_X, y0, PANEL_W, VH - y0 - STATUS_H);
  g.fillStyle = UI.line; g.fillRect(PANEL_X, y0, 1, VH - y0 - STATUS_H);
  g.font = F(600, 13); g.fillStyle = UI.text; g.textAlign = 'left'; g.fillText('Aparência', PANEL_X + 12, y0 + 16);
  const tabs = ['Camadas', 'Objetos', 'Redes'];
  let tx = PANEL_X + 12;
  g.font = F(400, 12.5);
  tabs.forEach((n, i) => {
    const w = g.measureText(n).width + 18;
    g.fillStyle = i === 0 ? '#FFFFFF' : '#ECECEC'; g.strokeStyle = '#CFCFCF';
    g.beginPath(); g.roundRect(tx, y0 + 28, w, 22, [4, 4, 0, 0]); g.fill(); g.stroke();
    g.fillStyle = UI.text; g.fillText(n, tx + 9, y0 + 40); tx += w + 2;
  });
  LAYERS.forEach(([name, col], i) => {
    const y = LAYER_Y0 + i * LAYER_DY;
    if (name === 'F.Cu') { g.fillStyle = '#D6E6F7'; g.fillRect(PANEL_X + 4, y - LAYER_DY / 2 + 1, PANEL_W - 8, LAYER_DY - 2); }
    const vis = info.vis[name] ?? 1;
    // olho
    g.save(); g.translate(PANEL_X + 22, y);
    const hover = Math.abs(cur[0] - PANEL_X - 22) < 10 && Math.abs(cur[1] - y) < 10;
    if (hover) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.beginPath(); g.roundRect(-10, -10, 20, 20, 3); g.fill(); }
    g.strokeStyle = vis > 0.5 ? '#444' : '#AAA'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(0, -7, 7, 0); g.quadraticCurveTo(0, 7, -7, 0); g.stroke();
    if (vis > 0.5) { g.fillStyle = '#444'; g.beginPath(); g.arc(0, 0, 2.4, 0, 7); g.fill(); }
    else { g.beginPath(); g.moveTo(-6, 6); g.lineTo(6, -6); g.stroke(); }
    g.restore();
    g.fillStyle = col; g.fillRect(PANEL_X + 40, y - 7, 14, 14);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; g.strokeRect(PANEL_X + 40.5, y - 6.5, 13, 13);
    g.font = F(name === 'F.Cu' ? 600 : 400, 13); g.fillStyle = vis > 0.5 ? UI.text : '#9A9A9A';
    g.fillText(name, PANEL_X + 64, y + 1);
  });
  const yb = LAYER_Y0 + LAYERS.length * LAYER_DY + 10;
  g.fillStyle = UI.line; g.fillRect(PANEL_X + 10, yb, PANEL_W - 20, 1);
  g.font = F(400, 12.5); g.fillStyle = UI.text;
  g.fillText('Mostrar camadas:', PANEL_X + 12, yb + 22);
  g.fillText('● Normal   ○ Esmaecer   ○ Ocultar', PANEL_X + 12, yb + 44);
  g.fillText('Predefinição: Todas as camadas', PANEL_X + 12, yb + 74);
}

// ------------------------------------------------------------ cena
function stateAt(t) {
  const sv = schView(t), pv = pcbView(t);
  const views = { sch: sv, pcb: pv };
  const cur = cursorAt(t, views);
  const mode = t < T_TR + 2.0 ? 'sch' : 'pcb';
  const open = smooth((t - (T_TR + 1.85)) / 0.6);        // janela da PCB abrindo
  return { sv, pv, cur, mode, open };
}

function drawSchWindow(t, st) {
  const c = CAN.sch, v = st.sv, k = schStepAt(t);
  const step = k >= 0 ? SCH_STEPS[k] : null, since = k >= 0 ? t - schStart(k) : 0;
  // selecao: a partir do clique, ate o proximo passo
  const selA = step && step.refs ? smooth((since - 1.45) / 0.15) : 0;
  const netA = smooth((t - HILITE_T) / 0.25) * (1 - smooth((t - T_TR - 0.6) / 0.4));
  g.save(); g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip();
  g.fillStyle = '#E9E8E2'; g.fillRect(c.x, c.y, c.w, c.h);
  g.translate(c.x + c.w / 2, c.y + c.h / 2); g.scale(v.s, v.s); g.translate(-v.cx, -v.cy);
  const px = 1 / v.s;
  const view = [v.cx - c.w / 2 * px, v.cy - c.h / 2 * px, v.cx + c.w / 2 * px, v.cy + c.h / 2 * px];
  drawSchematic(g, { px, view, sel: selA > 0 ? new Set(step.refs) : null, selA, net: netA > 0 ? 'MOTOR1' : null, netA, t });
  // destaque do bloco (escurece o resto e contorna)
  const spotIn = k >= 0 && k < SCH_STEPS.length - 1 ? smooth((since - 0.2) / 0.6) : 0;
  const spotOut = k === SCH_STEPS.length - 1 ? 1 - smooth(since / 0.5) : 1;
  let r = null, a = 0;
  if (k >= 0 && k < SCH_STEPS.length - 1) { r = step.rect; a = spotIn; }
  else if (k === SCH_STEPS.length - 1) { r = SCH_STEPS[k - 1].rect; a = spotOut; }
  if (r && a > 0.001) {
    g.beginPath(); g.rect(-500, -500, 1500, 1500); g.roundRect(r[0], r[1], r[2] - r[0], r[3] - r[1], 2);
    g.fillStyle = `rgba(28,22,40,${0.34 * a})`; g.fill('evenodd');
    g.beginPath(); g.roundRect(r[0], r[1], r[2] - r[0], r[3] - r[1], 2);
    g.strokeStyle = `rgba(120,170,40,${0.95 * a})`; g.lineWidth = 2.2 * px; g.stroke();
  }
  g.restore();
  // estado das barras e status
  const w = s2w(v, c, st.cur);
  const ref = step && step.refs ? (step.refs.includes('Q2') ? 'Q2' : step.refs.includes('J2') ? 'J2' : step.refs.includes('FB1') ? 'FB1' : step.refs.includes('U3') ? 'U3' : step.refs[0]) : null;
  const inf = ref && SCH.info[ref];
  const msg = netA > 0.01 ? [['Rede', 'MOTOR1'], ['Itens', 'U1 pino IO26 · R1 · Q1 gate'], ['Rótulos globais', '2']]
    : inf ? [['Referência', ref], ['Valor', inf.val || '—'], ['Símbolo', inf.lib], ['Footprint', inf.fp.split(':')[1] || inf.fp]] : null;
  const toolHilite = t > HILITE_T - 1.2 && t < T_TR + 0.6;
  return {
    status: [`Z ${(v.s / SCH_FULL.s).toFixed(2)}`, `X ${w[0].toFixed(2)}  Y ${w[1].toFixed(2)}`, 'dx 0.00  dy 0.00  dist 0.00', 'grade 1.27 mm', 'mm',
      toolHilite ? 'Destacar rede' : 'Selecionar item(s)'],
    msg, msgA: netA > 0.01 ? netA : selA,
    topActive: (n, tt) => n === 'pcb' && bump(tt, T_TR + 1.75, 0.08, 0.3) > 0.2,
    rightActive: n => (n === 'hilite' ? toolHilite : n === 'select' && !toolHilite),
    leftActive: n => n === 'grid' || n === 'mm',
  };
}

function drawPcbWindow(t, st) {
  const c = CAN.pcb, v = st.pv, k = pcbStepAt(t);
  const since = k >= 0 ? t - pcbStart(k) : 0;
  const vis = {};
  // F.Cu some e volta (passo 4)
  const fcu = 1 - smooth((t - FCU_OFF) / 0.25) + smooth((t - FCU_ON) / 0.25);
  vis['F.Cu'] = clamp01(fcu); vis['F.Silkscreen'] = 0.35 + 0.65 * clamp01(fcu); vis['F.Fab'] = 0.6 * clamp01(fcu);
  vis['F.Courtyard'] = 1;
  const zoneFill = smooth((t - FILL_T - 0.15) / 0.3), zoneSweep = clamp01((t - FILL_T - 0.1) / 1.3);
  // trilhas: no passo 3 primeiro as largas, depois as finas
  const p2 = pcbStart(2);
  const pw = smooth((t - p2 - 1.1) / 0.4) * (1 - smooth((t - p2 - 2.9) / 0.4));
  const sg = smooth((t - p2 - 2.9) / 0.4) * (1 - smooth((t - pcbStart(3) - 0.2) / 0.5));
  const trackHi = tr => (tr.w >= 1.4 ? 1 - 0.8 * sg : 1 - 0.8 * pw);
  // contorno brilha no passo 1
  const edgeGlow = k === 0 ? smooth((since - 0.6) / 0.5) * (1 - smooth((since - 3.6) / 0.8)) : 0;

  g.save(); g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip();
  g.fillStyle = PCOL.bg; g.fillRect(c.x, c.y, c.w, c.h);
  g.translate(c.x + c.w / 2, c.y + c.h / 2); g.scale(v.s, v.s); g.translate(-v.cx, -v.cy);
  const px = 1 / v.s;
  // grade
  g.fillStyle = 'rgba(132,132,132,0.45)';
  const gs = 2.54, x0 = v.cx - c.w / 2 * px, y0 = v.cy - c.h / 2 * px;
  for (let x = Math.floor(x0 / gs) * gs; x < x0 + c.w * px; x += gs) for (let y = Math.floor(y0 / gs) * gs; y < y0 + c.h * px; y += gs) g.fillRect(x - px * 0.6, y - px * 0.6, px * 1.2, px * 1.2);
  drawPcb(g, { px, vis, zoneFill, zoneSweep, trackHi, edgeGlow, t });
  // selecao do U1 (passo 2)
  if (k === 1) {
    const a = smooth((since - 1.45) / 0.15);
    const f = PCB.fps.find(q => q.ref === 'U1');
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (const p of f.pads) { bx0 = Math.min(bx0, p.p[0] - p.w); by0 = Math.min(by0, p.p[1] - p.h); bx1 = Math.max(bx1, p.p[0] + p.w); by1 = Math.max(by1, p.p[1] + p.h); }
    if (a > 0.01) {
      g.fillStyle = `rgba(255,255,255,${0.10 * a})`; g.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
      g.strokeStyle = `rgba(255,255,255,${0.85 * a})`; g.lineWidth = 1.4 * px; g.setLineDash([5 * px, 3 * px]); g.strokeRect(bx0, by0, bx1 - bx0, by1 - by0); g.setLineDash([]);
    }
  }
  g.restore();
  // etiqueta no canto do canvas (passos 3 e 4)
  const tag = (txt, col, a) => {
    if (a <= 0.01) return;
    g.globalAlpha = a; g.font = F(600, 16);
    const w = g.measureText(txt).width + 36;
    g.fillStyle = 'rgba(0,10,25,0.82)'; g.beginPath(); g.roundRect(c.x + 18, c.y + 18, w, 34, 6); g.fill();
    g.fillStyle = col; g.fillRect(c.x + 30, c.y + 30, 10, 10);
    g.fillStyle = '#F0F0F0'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, c.x + 48, c.y + 36);
    g.globalAlpha = 1;
  };
  tag('Potência: trilhas de 1,5 a 3 mm', PCOL.fcu, pw);
  tag('Sinal: trilhas de 0,3 mm', '#F2EDA1', sg);
  tag('Só o verso: B.Cu', PCOL.bcu, 1 - clamp01(fcu));
  tag('Zonas preenchidas: GND', PCOL.fcu, smooth((t - FILL_T - 0.2) / 0.3) * (1 - smooth((t - pcbStart(4) - 4.3) / 0.4)));

  const w = s2w(v, c, st.cur);
  const u1 = PCB.fps.find(q => q.ref === 'U1');
  const selA = k === 1 ? smooth((since - 1.45) / 0.15) : 0;
  return {
    vis,
    status: [`Z ${(v.s / PCB_VIEWS[0].s).toFixed(2)}`, `X ${w[0].toFixed(2)}  Y ${w[1].toFixed(2)}`, 'dx 0.00  dy 0.00  dist 0.00', 'grade 2.54 mm', 'mm', 'Camada ativa: F.Cu'],
    msg: selA > 0 ? [['Footprint', u1.name.split(':')[1]], ['Referência', 'U1'], ['Valor', u1.val], ['Lado', 'Frente'], ['Pads', String(u1.pads.length)]]
      : [['Pads', String(PCB.fps.reduce((n, f) => n + f.pads.length, 0))], ['Vias', String(PCB.vias.length)], ['Trilhas', String(PCB.tracks.length)], ['Redes', '14'], ['Componentes', String(PCB.fps.filter(f => f.ref !== 'REF**').length)]],
    msgA: 1,
    topActive: () => false,
    leftActive: n => n === 'grid' || n === 'mm' || (n === 'fill' ? t > FILL_T : n === 'outline' ? t <= FILL_T : false),
    rightActive: n => n === 'select',
  };
}

function drawWindow(mode, t, st) {
  const info = mode === 'sch' ? drawSchWindow(t, st) : drawPcbWindow(t, st);
  info.vis = info.vis || {};
  drawChrome(mode, t, st.cur, info);
}

function drawColumn(t) {
  g.fillStyle = '#0d0a12'; g.fillRect(VW, 0, 1920 - VW, 1080);
  g.fillStyle = INK(0.14); g.fillRect(VW, 0, 1, 1080);
  const X = VW + 64, MAXW = 1920 - X - 60;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.font = F(600, 38); g.fillStyle = INK(0.96); g.fillText('Projeto no KiCad', X, 122);
  g.font = F(400, 21); g.fillStyle = INK(0.62);
  wrap('O esquemático elétrico e a placa do drORT, abertos direto dos arquivos do projeto.', MAXW).forEach((l, i) => g.fillText(l, X, 162 + i * 30));
  g.fillStyle = INK(0.14); g.fillRect(X, 232, MAXW, 1);

  // qual lista: esquematico ate a transicao, depois placa
  const swap = smooth((t - (T_TR + 1.9)) / 0.7);
  const lists = [
    { kicker: '1 · ESQUEMÁTICO', steps: SCH_STEPS, k: schStepAt(t), start: schStart, a: 1 - swap, inTr: t >= T_TR },
    { kicker: '2 · PLACA (PCB)', steps: PCB_STEPS, k: pcbStepAt(t), start: pcbStart, a: swap, inTr: t >= T_OUT },
  ];
  for (const L of lists) {
    if (L.a <= 0.01) continue;
    g.save(); g.globalAlpha = L.a; g.translate(0, (1 - L.a) * 14);
    g.font = F(600, 16); g.fillStyle = LIME(0.95); g.fillText(L.kicker, X, 282);
    let y = 330;
    L.steps.forEach((s, i) => {
      let open = 0;
      if (!L.inTr && L.k === i) open = smooth((t - L.start(i)) / 0.7);
      else if (L.inTr && L.k === i) open = 1 - smooth((t - (L === lists[0] ? T_TR : T_OUT)) / 0.7);
      const done = L.k > i || L.inTr;
      const nameA = lerp(done ? 0.62 : 0.4, 1, open);
      g.font = F(500, 19); g.fillStyle = open > 0.5 ? LIME(nameA) : INK(nameA * 0.8);
      g.fillText(String(i + 1).padStart(2, '0'), X, y);
      g.font = F(open > 0.5 ? 600 : 500, 25); g.fillStyle = open > 0.5 ? LIME(nameA) : INK(nameA);
      g.fillText(s.name, X + 44, y);
      y += 46;
      if (open > 0.001) {
        g.font = F(400, 21);
        const lines = wrap(s.desc, MAXW - 44);
        const hgt = lines.length * 30 + 14;
        g.save(); g.beginPath(); g.rect(X, y - 26, MAXW, hgt * open); g.clip();
        g.fillStyle = INK(0.82 * open);
        lines.forEach((l, j) => g.fillText(l, X + 44, y - 4 + j * 30));
        g.restore();
        y += hgt * open;
      }
    });
    g.restore();
  }
  // na transicao: chamada para abrir a placa
  const trA = smooth((t - T_TR - 0.3) / 0.5) * (1 - smooth((t - T_TR - 2.1) / 0.4));
  if (trA > 0.01) {
    g.globalAlpha = trA; g.font = F(500, 21); g.fillStyle = INK(0.85);
    wrap('Do esquemático para a placa: o botão “Abrir no editor de PCB” leva as mesmas ligações para o desenho da placa.', MAXW).forEach((l, i) => g.fillText(l, X, 900 + i * 30));
    g.globalAlpha = 1;
  }
}

function drawCursor(x, y, press, alpha) {
  if (alpha <= 0.01) return;
  g.save(); g.globalAlpha = alpha; g.translate(x, y); g.scale(1.5, 1.5);
  if (press > 0) {
    g.strokeStyle = `rgba(120,170,40,${0.9 * press})`; g.lineWidth = 1.8;
    g.beginPath(); g.arc(0, 0, 4 + 10 * (1 - press), 0, Math.PI * 2); g.stroke();
  }
  const k = 1 - 0.08 * press; g.scale(k, k);
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(0, 17); g.lineTo(4.2, 13.2); g.lineTo(7, 19.3); g.lineTo(9.6, 18.2); g.lineTo(6.9, 12.2); g.lineTo(12.2, 12.2); g.closePath();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#000000'; g.lineWidth = 1.1; g.lineJoin = 'round';
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 3; g.shadowOffsetY = 1;
  g.fill(); g.shadowColor = 'transparent'; g.stroke();
  g.restore();
}

function tooltip(x, y, txt, a) {
  if (a <= 0.01) return;
  g.globalAlpha = a; g.font = F(400, 13);
  const w = g.measureText(txt).width + 16;
  g.fillStyle = '#FFFFE6'; g.strokeStyle = '#767676'; g.lineWidth = 1;
  g.beginPath(); g.rect(x, y, w, 24); g.fill(); g.stroke();
  g.fillStyle = '#111'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 8, y + 12.5);
  g.globalAlpha = 1;
}

function draw(t) {
  const st = stateAt(t);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.setTransform(W / 1920, 0, 0, H / 1080, 0, 0);
  g.save(); g.beginPath(); g.rect(0, 0, VW, VH); g.clip();
  if (st.open < 1) drawWindow('sch', t, st);
  if (st.open > 0) {
    g.save();
    g.fillStyle = `rgba(0,0,0,${0.35 * st.open * (1 - st.open)})`; g.fillRect(0, 0, VW, VH);
    const sc = 0.94 + 0.06 * st.open;
    g.globalAlpha = st.open; g.translate(VW / 2, VH / 2); g.scale(sc, sc); g.translate(-VW / 2, -VH / 2);
    drawWindow('pcb', t, st);
    g.restore();
  }
  g.restore();
  // dica do botao
  const tipA = smooth((t - T_TR - 1.15) / 0.2) * (1 - smooth((t - T_TR - 1.9) / 0.15));
  const bp = TPOS.sch.pcb;
  tooltip(bp[0] - 20, bp[1] + 22, 'Abrir no editor de PCB', tipA);
  const curA = smooth((t - 0.8) / 0.5) * (1 - smooth((t - DURATION + 1.6) / 0.6));
  drawCursor(st.cur[0] + 1.6 * Math.sin(t * 1.3), st.cur[1] + 1.2 * Math.sin(t * 1.7 + 1), pressAt(t), curA);
  drawColumn(t);
  const fade = Math.min(smooth(t / 0.8), 1 - smooth((t - (DURATION - 1.0)) / 1.0));
  if (fade < 1) { g.fillStyle = `rgba(0,0,0,${1 - fade})`; g.fillRect(0, 0, 1920, 1080); }
}

// ------------------------------------------------------------ inicio: render (quadro a quadro) ou preview
async function boot() {
  for (const [w, url] of [[400, inter400], [500, inter500], [600, inter600], [700, inter700]]) {
    const ff = new FontFace('Inter', `url(${url})`, { weight: String(w) });
    await ff.load(); document.fonts.add(ff);
  }
  if (RENDER) {
    document.body.classList.add('render');
    window.__renderFrame = (i) => { draw(i / FPS); return true; };
    window.__duration = DURATION;
    window.__ready = true;
    return;
  }
  const fit = () => {
    let w = innerWidth, h = innerWidth * H / W;
    if (h > innerHeight) { h = innerHeight; w = h * W / H; }
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  };
  fit(); addEventListener('resize', fit);
  const ui = document.getElementById('ui'), play = document.getElementById('play');
  const slider = document.getElementById('time'), label = document.getElementById('label');
  slider.max = DURATION;
  let t = +(Q.get('t') || 0), playing = true, last = performance.now();
  play.onclick = () => { playing = !playing; play.textContent = playing ? '❚❚' : '▶'; };
  slider.oninput = () => { t = +slider.value; };
  addEventListener('keydown', e => {
    if (e.code === 'Space') { play.click(); e.preventDefault(); }
    if (e.key === 'h') ui.classList.toggle('hidden');
    if (e.key === 'ArrowRight') t = Math.min(DURATION, t + 1 / FPS);
    if (e.key === 'ArrowLeft') t = Math.max(0, t - 1 / FPS);
  });
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { t += dt; if (t > DURATION) t = 0; }
    draw(t);
    slider.value = t; label.textContent = t.toFixed(2) + ' s';
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
boot().catch(e => { window.__error = String(e && e.stack || e); console.error(e); });
