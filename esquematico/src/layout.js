// Esquematico 3D: posicao de cada peca na "folha", ligacoes (redes) e roteiro.
// A disposicao segue o esquematico do KiCad (Drone.kicad_sch): ESP32 a esquerda, filtragem e conversor em cima,
// MPU no meio, acionamento e motores a direita. Unidades em mm (o drone montado tem ~150 mm).
// Ligacoes conferidas no netlist do .kicad_sch:
//   BAT+  : J5.1 -> U3 VIN e o + de J1..J4 (motores)
//   3,3VA : U3 VOUT -> FB1 ; +3,3V : FB1 -> C1, C2, C3, U1 3V3, U2 VCC
//   I2C   : U1 IO21 (SDA) e IO22 (SCL) -> U2
//   PWM   : U1 IO26/IO17/IO16/IO13 -> gate de Q1..Q4 (R1..R4 de 10k para o GND)
//   motor : dreno de Qn -> - de Jn ; fontes de Q, R, C, U1, U2, U3 e J5.2 no GND
export const SY = 0;            // altura da "folha" onde ficam as pecas e os fios
export const WY = 0.9;          // altura dos fios
export const TABLE_Y = -26;     // mesa (sombra)
export const ROWS = [14, 40, 66, 92];   // linhas dos 4 canais de motor (z)

const D2R = Math.PI / 180;
// pose de cada peca no esquematico: [x, y, z, escala, rotX, rotY, rotZ]
export const POSE = {
  BATTERY: [162, 0, -62, 1, Math.PI, Math.PI / 2, 0],
  PLUG: [106, 6.6, -62, 2.2, 0, -Math.PI / 2, 0],
  J5: [90, 0, -62, 2.2, 0, Math.PI / 2, 0],
  U3: [52, 0, -62, 2.6, 0, 0, 0],
  FB1: [12, 0, -50, 5, 0, 0, 0],
  C1: [-62, 0, -60, 5, 0, 90 * D2R, 0],
  C2: [-44, 0, -60, 5, 0, 90 * D2R, 0],
  C3: [-26, 0, -60, 5, 0, 90 * D2R, 0],
  U1: [-135, 0, 0, 2.2, 0, 0, 0],
  U2: [-55, 4.4 * 2.2, -20, 2.2, 0, 0, 0],
};
// rotacao de cada footprint na PCB (graus, do .kicad_pcb): a pose do esquematico desfaz esse giro
const FP = { Q1: 135, Q2: 45, Q3: -45, Q4: -135, R1: 45, R2: -45, R3: -135, R4: 135 };
ROWS.forEach((z, i) => {
  // MOSFET: aba (dreno) para a direita, gate e fonte para a esquerda; resistor em pe
  POSE['Q' + (i + 1)] = [5, 0, z, 3, 0, -FP['Q' + (i + 1)] * D2R, 0];
  POSE['R' + (i + 1)] = [-20, 0, z + 2, 5, 0, (90 - FP['R' + (i + 1)]) * D2R, 0];
  POSE['MOTOR' + i] = [52, 0, z, 1.8, 0, 0, 0];
  // helices maiores; as de linhas impares ficam um pouco mais altas para as pontas nao se cruzarem
  POSE['PROP' + i] = [52, 20.6 * 1.8 + 1 + (i % 2) * 2.2, z, 0.46, 0, 0, 0];
});

// ---------------------------------------------------------------- redes (polilinhas no plano dos fios)
// cada rede: cor, caminhos [[x,z],...], juncoes, simbolos de GND [x,z]
const P = (...pts) => pts;
const U1R = -101.5, U1B = 40.5;             // borda direita e de baixo do ESP32 no esquematico
const MPUX = -55 - 6.4 * 2.2;               // coluna de pinos do MPU (x)
const mpuPin = (i) => -20 + (-8.788 + i * 2.54) * 2.2;   // 0 VCC, 1 GND, 2 SCL, 3 SDA
export const NETS = [
  {
    key: 'bat', name: 'Bateria (BAT+)', color: 0xe5483b,
    text: 'Sai do J5, entra no conversor (U3) e vai direto para o + dos quatro motores.',
    paths: [
      P([82, -62], [65.5, -62]),
      P([76, -62], [76, ROWS[3] - 3]),
      ...ROWS.map(z => P([76, z - 3], [60, z - 3])),
    ],
    joints: [[76, -62], ...ROWS.slice(0, 3).map(z => [76, z - 3])],
    flow: 1,
  },
  {
    key: 'v33', name: '3,3 V', color: 0xf3a442,
    text: 'Sai do conversor, passa pela ferrite (FB1) e pelos capacitores e alimenta o ESP32 e o MPU-6050.',
    paths: [
      P([38.5, -62], [30, -62], [30, -50], [20, -50]),
      P([4, -50], [-90, -50], [-90, -30], [U1R, -30]),
      ...[-62, -44, -26].map(x => P([x, -55], [x, -50])),
      P([-75, -50], [-75, mpuPin(0)], [MPUX, mpuPin(0)]),
    ],
    joints: [[-62, -50], [-44, -50], [-26, -50], [-75, -50]],
    flow: 1,
  },
  {
    key: 'i2c', name: 'I²C', color: 0x4fa3ff,
    text: 'SDA no GPIO 21 e SCL no GPIO 22: por aqui o ESP32 lê o acelerômetro e o giroscópio do MPU-6050.',
    paths: [
      P([U1R, -10], [-80, -10], [-80, mpuPin(3)], [MPUX, mpuPin(3)]),
      P([U1R, -16], [-84, -16], [-84, mpuPin(2)], [MPUX, mpuPin(2)]),
    ],
    joints: [],
    flow: -1, data: true,
    tags: [['GPIO 21 · SDA', [U1R, -10]], ['GPIO 22 · SCL', [U1R, -16]]],
  },
  {
    key: 'pwm', name: 'PWM', color: 0xafd763,
    text: 'Os GPIO 26, 17, 16 e 13 comandam o gate de Q1 a Q4. Cada MOSFET fecha o − do seu motor.',
    paths: [
      P([U1R, ROWS[0] - 3], [-10, ROWS[0] - 3]),
      P([U1R, ROWS[1] - 3], [-10, ROWS[1] - 3]),
      P([-130, U1B], [-130, ROWS[2] - 3], [-10, ROWS[2] - 3]),
      P([-150, U1B], [-150, ROWS[3] - 3], [-10, ROWS[3] - 3]),
      ...ROWS.map(z => P([18, z], [32, z], [32, z + 3], [44, z + 3])),
    ],
    joints: ROWS.map(z => [-20, z - 3]),
    flow: 1, pulsed: true,
    tags: [['GPIO 26', [U1R, ROWS[0] - 3]], ['GPIO 17', [U1R, ROWS[1] - 3]], ['GPIO 16', [-130, U1B]], ['GPIO 13', [-150, U1B]]],
  },
  {
    key: 'gnd', name: 'GND', color: 0x8b94a6,
    text: 'Todos dividem o mesmo terra. Como no KiCad, cada ligação ao GND aparece com o símbolo de terra.',
    paths: [
      P([86, -58], [86, -52]),
      P([52, -72], [52, -76]),
      ...[-62, -44, -26].map(x => P([x, -65], [x, -68])),
      P([U1R, -36], [-96, -36]),
      P([MPUX, mpuPin(1)], [-73, mpuPin(1)]),
      ...ROWS.flatMap(z => [P([-10, z + 3], [-10, z + 7]), P([-20, z + 7], [-20, z + 9])]),
    ],
    // simbolos: [x, z, direcao] (direcao: 1 = aponta para baixo da tela (+z), -1 = para cima)
    grounds: [[86, -52, 1], [52, -76, -1], [-62, -68, -1], [-44, -68, -1], [-26, -68, -1], [-96, -36, 1], [-73, mpuPin(1), 1],
      ...ROWS.flatMap(z => [[-10, z + 7, 1], [-20, z + 9, 1]])],
    joints: [],
    flow: 0,
  },
];

// ---------------------------------------------------------------- grupos de pecas (ordem em que aparecem)
export const GROUPS = [
  { title: 'J5 · Bateria LiPo 1S', text: '3,7 V. Alimenta os motores direto e a eletrônica através do conversor.',
    parts: ['BATTERY', 'PLUG', 'J5'], at: [128, -62], dist: 230 },
  { title: 'U3 · Conversor TPS63802', text: 'Buck-boost: transforma a tensão da bateria em 3,3 V estáveis para a eletrônica.',
    parts: ['U3'], at: [52, -62], dist: 190 },
  { title: 'C1–C3 e FB1 · Filtragem', text: 'A ferrite e os capacitores (100 nF e 2 × 10 µF) seguram o ruído dos motores longe do ESP32 e do sensor.',
    parts: ['C1', 'C2', 'C3', 'FB1'], at: [-25, -58], dist: 220 },
  { title: 'U1 · Wemos D1 Mini ESP32', text: 'O cérebro: roda o firmware, lê o sensor e gera o PWM dos quatro motores. Recebe o controle de PS4 por Bluetooth.',
    parts: ['U1'], at: [-135, 0], dist: 250 },
  { title: 'U2 · MPU-6050', text: 'Acelerômetro e giroscópio de 3 eixos: mede a inclinação e a rotação do drone.',
    parts: ['U2'], at: [-55, -20], dist: 200 },
  { title: 'Q1–Q4 e R1–R4 · Acionamento', text: 'Cada MOSFET 100N03A liga e desliga um motor conforme o PWM. O resistor de 10 kΩ mantém o motor desligado sem comando.',
    parts: ['Q1', 'Q2', 'Q3', 'Q4', 'R1', 'R2', 'R3', 'R4'], at: [-5, 53], dist: 270 },
  { title: 'M1–M4 · Motores 8520', text: 'Motores coreless de 3,7 V: o + vai direto na bateria e o MOSFET fecha o caminho até o GND.',
    parts: ['MOTOR0', 'MOTOR1', 'MOTOR2', 'MOTOR3', 'PROP0', 'PROP1', 'PROP2', 'PROP3'], at: [52, 53], dist: 260 },
];

// rotulos de referencia (aparecem junto com a peca): [texto, peca, deslocamento x, z, altura]
export const REFS = [
  ['J5', 'J5', 0, 14, 8], ['Bateria', 'BATTERY', 0, 22, 12], ['U3', 'U3', 0, 16, 6],
  ['C1', 'C1', 0, -12, 6], ['C2', 'C2', 0, -12, 6], ['C3', 'C3', 0, -12, 6], ['FB1', 'FB1', 0, -8, 6],
  ['U1 · ESP32', 'U1', 0, -48, 10], ['U2 · MPU-6050', 'U2', 14, 30, 8],
  ...[0, 1, 2, 3].flatMap(i => [[`Q${i + 1}`, `Q${i + 1}`, 6, -10, 8], [`R${i + 1}`, `R${i + 1}`, -9, -1, 6], [`M${i + 1}`, `MOTOR${i}`, 14, 0, 30]]),
];

// ---------------------------------------------------------------- roteiro (s)
export const T_INTRO = 4.0, T_GROUP = 4.0, T_NET = 3.2, T_LIVE = 13, T_ASM = 17, T_END = 7;
export const T_GROUPS0 = T_INTRO;
export const T_NETS0 = T_GROUPS0 + GROUPS.length * T_GROUP;
export const T_LIVE0 = T_NETS0 + NETS.length * T_NET;
export const T_ASM0 = T_LIVE0 + T_LIVE;
export const T_END0 = T_ASM0 + T_ASM;
export const DURATION = T_END0 + T_END;
