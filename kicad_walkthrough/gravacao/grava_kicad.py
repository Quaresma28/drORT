# Gravacao de tela do KiCad 10 de verdade (imagem oficial kicad/kicad:10.0 no Docker, em portugues),
# numa tela virtual (Xvfb :99). Este script move o mouse e aperta teclas como uma pessoa,
# enquanto o ffmpeg grava a tela. Gera tres trechos: esquematico, placa e visualizador 3D.
#
# Uso: python3 grava_kicad.py <pasta_saida>
# Antes: Xvfb :99 + openbox rodando, e o script run_kicad.sh (abre eeschema/pcbnew no container).
import math, os, subprocess, sys, time

OUT = sys.argv[1]
KC = os.environ.get('KC', '/tmp/claude-0/s/005029940623/scratchpad/kc')
FPS = int(os.environ.get('FPS', '60'))
ENV = dict(os.environ, DISPLAY=':99')
os.makedirs(OUT, exist_ok=True)
LOG = open(os.path.join(OUT, 'eventos.txt'), 'w')


def xdo(*a):
    subprocess.run(['xdotool', *map(str, a)], env=ENV, check=False)


def log(msg):
    LOG.write(f'{time.time():.3f} {msg}\n'); LOG.flush(); print(msg, flush=True)


# ------------------------------------------------------------ mouse com movimento suave
cur = [960.0, 700.0]


def ease(u):
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def move(x, y, dur=0.8, curve=0.08):
    x0, y0 = cur
    n = max(2, int(dur * 90))
    dx, dy = x - x0, y - y0
    nx, ny = -dy * curve, dx * curve          # leve curva, como a mao
    t0 = time.time()
    for i in range(1, n + 1):
        u = ease(i / n)
        b = math.sin(math.pi * u)
        px, py = x0 + dx * u + nx * b, y0 + dy * u + ny * b
        xdo('mousemove', int(round(px)), int(round(py)))
        wait_until = t0 + dur * i / n
        d = wait_until - time.time()
        if d > 0: time.sleep(d)
    cur[0], cur[1] = x, y


def click(btn=1):
    xdo('click', btn)


def key(*k):
    xdo('key', *k)


def wheel(n, dt=0.16):
    b = 4 if n > 0 else 5
    for _ in range(abs(n)):
        xdo('click', b); time.sleep(dt)


def drag(btn, x, y, dur=0.7):
    xdo('mousedown', btn); time.sleep(0.05)
    move(x, y, dur, curve=0.02)
    time.sleep(0.05); xdo('mouseup', btn)


def pause(s):
    time.sleep(s)


# ------------------------------------------------------------ vista (mm -> pixel) acompanhada pelo script
class View:
    def __init__(self, s, ox, oy, cx, cy):
        self.s0, self.ox0, self.oy0 = s, ox, oy
        self.s, self.ox, self.oy, self.cx, self.cy = s, ox, oy, cx, cy

    def reset(self):
        self.s, self.ox, self.oy = self.s0, self.ox0, self.oy0

    def scr(self, x, y):
        return self.ox + x * self.s, self.oy + y * self.s

    def zoom(self, n):                       # roda do mouse na posicao atual do cursor
        f = 1.2 ** n
        self.ox = cur[0] - (cur[0] - self.ox) * f
        self.oy = cur[1] - (cur[1] - self.oy) * f
        self.s *= f
        wheel(n)

    def pan_to_center(self, dur=0.8):        # arrasta com o botao do meio o ponto do cursor para o centro
        dx, dy = self.cx - cur[0], self.cy - cur[1]
        drag(2, self.cx, self.cy, dur)
        self.ox += dx; self.oy += dy

    def goto(self, x, y, dur=0.8):
        move(*self.scr(x, y), dur)


# ------------------------------------------------------------ gravacao (ffmpeg x11grab)
def rec_start(name):
    f = os.path.join(OUT, name + '.mkv')
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'x11grab', '-draw_mouse', '1', '-framerate', str(FPS),
                          '-video_size', '1920x1080', '-i', ':99', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '0', f],
                         stdin=subprocess.PIPE, env=ENV)
    time.sleep(0.6)
    log('gravando ' + name)
    return p


def rec_stop(p):
    p.stdin.write(b'q'); p.stdin.flush(); p.wait(timeout=60)
    log('parou')


def window(name, timeout=90):
    t0 = time.time()
    while time.time() - t0 < timeout:
        r = subprocess.run(['xdotool', 'search', '--name', name], env=ENV, capture_output=True, text=True)
        if r.stdout.strip(): return r.stdout.split()[0]
        time.sleep(0.5)
    raise RuntimeError('janela nao abriu: ' + name)


def kicad(*args):
    subprocess.run([os.path.join(KC, 'run_kicad.sh'), *args], check=True)


# ============================================================ 1. esquematico
kicad('eeschema', '/proj/Drone.kicad_sch')
w = window('Editor esquem')
time.sleep(14)
xdo('windowactivate', w); time.sleep(0.5)
xdo('mousemove', *map(int, cur)); time.sleep(0.5)
SCH = View(4.3, 476, 102, 1113, 553)        # vista "caber na tela" (Z 1,20), medida na tela

r = rec_start('1_esquematico')
pause(2.0)
# 1) alimentacao: U3 e J5
SCH.goto(198, 57, 1.4); pause(0.3)
SCH.zoom(6); pause(0.4)
SCH.pan_to_center(0.9); pause(0.5)
SCH.goto(176.4, 58.6, 0.8); pause(0.3); click(); log('U3 selecionado'); pause(3.0)
SCH.goto(220.0, 61.6, 0.9); pause(0.3); click(); log('J5'); pause(2.2)
key('Escape'); pause(0.4)
# 2) filtragem: FB1, C1-C3
SCH.zoom(-3); pause(0.3)
SCH.goto(122, 61, 1.1); pause(0.2)
SCH.zoom(3); pause(0.3)
SCH.pan_to_center(0.8); pause(0.4)
SCH.goto(138.4, 59.7, 0.8); pause(0.2); click(); log('FB1'); pause(2.6)
SCH.goto(114.3, 63.5, 0.8); pause(0.2); click(); log('C2'); pause(2.0)
key('Escape'); pause(0.3)
# 3) ESP32
SCH.zoom(-3); pause(0.3)
SCH.goto(64, 76, 1.2); pause(0.2)
SCH.zoom(2); pause(0.3)
SCH.pan_to_center(0.8); pause(0.4)
SCH.goto(66, 70, 0.8); pause(0.2); click(); log('U1'); pause(3.0)
key('Escape'); pause(0.3)
# 4) MPU-6050
SCH.zoom(-2); pause(0.3)
SCH.goto(142, 94.5, 1.2); pause(0.2)
SCH.zoom(3); pause(0.3)
SCH.pan_to_center(0.8); pause(0.4)
SCH.goto(144, 94.5, 0.7); pause(0.2); click(); log('U2'); pause(2.6)
key('Escape'); pause(0.3)
# 5) motores e MOSFETs
SCH.zoom(-3); pause(0.3)
SCH.goto(212, 95, 1.2); pause(0.2)
SCH.zoom(2); pause(0.3)
SCH.pan_to_center(0.8); pause(0.4)
SCH.goto(238.5, 80.0, 0.9); pause(0.2); click(); log('Q1'); pause(2.6)
SCH.goto(179, 73.6, 1.0); pause(0.2); click(); log('J1'); pause(2.0)
key('Escape'); pause(0.3)
# 6) visao geral e destaque da rede MOTOR1 (do ESP32 ate o Q1)
key('Home'); SCH.reset(); pause(1.2)
SCH.goto(254.6, 80.0, 1.3); pause(0.4)
key('grave'); log('destaque MOTOR1'); pause(1.6)
SCH.goto(45.0, 104.1, 2.2); pause(2.2)
SCH.goto(150, 150, 1.0); pause(0.2); key('grave'); pause(0.8)
# 7) abre a placa
move(1270, 62, 1.3); pause(1.4)
click(); log('abrir PCB'); pause(0.5)
rec_stop(r)

# ============================================================ 2. placa
w = window('Editor da PCI')
time.sleep(14)
xdo('windowactivate', w); time.sleep(0.8)
cur[:] = [1270, 62]
PCB = View(8.915, 540 - 154.911 * 8.915, 139 - 25.887 * 8.915, 972, 572)

r = rec_start('2_placa')
pause(1.6)
# 1) contorno: passa pelo braco
PCB.goto(176, 47, 1.4); pause(0.2)
PCB.goto(166, 37, 0.9); pause(0.6)
# 2) clica numa trilha de potencia (3 mm)
PCB.goto(226.5, 49.5, 1.4); pause(0.3); click(); log('trilha 3 mm'); pause(3.0)
key('Escape'); pause(0.3)
# 3) aproxima o centro
PCB.goto(203.7, 72, 1.1); pause(0.2)
PCB.zoom(3); pause(0.3)
PCB.pan_to_center(0.8); pause(0.6)
# 4) destaca a rede MOTOR1 (mesma do esquematico) e a SDA
PCB.goto(188.2, 65.15, 1.0); pause(0.3); key('grave'); log('MOTOR1 na placa'); pause(2.6)
PCB.goto(204.92, 74.52, 1.0); pause(0.3); key('grave'); log('SDA'); pause(2.4)
PCB.goto(212, 100, 0.8); key('grave'); pause(0.4)
key('Home'); PCB.reset(); pause(1.0)
# 5) camadas: esconde a frente (F.Cu), mostra; esconde o verso (B.Cu), mostra
move(1692, 189, 1.3); pause(0.4); click(); log('F.Cu oculta'); pause(2.4)
click(); pause(1.0)
move(1692, 207, 0.6); pause(0.3); click(); log('B.Cu oculta'); pause(2.2)
click(); pause(1.0)
# 6) zonas: esvazia e preenche de novo (o KiCad calcula na hora)
PCB.goto(203, 110, 1.2); pause(0.4)
key('ctrl+b'); log('zonas vazias'); pause(2.2)
key('b'); log('preenchendo zonas'); pause(3.5)
# 7) visualizador 3D
key('alt+3'); log('3D'); pause(0.6)
rec_stop(r)

# ============================================================ 3. visualizador 3D
w = window('Visualizador 3D')
time.sleep(6)
xdo('windowactivate', w); time.sleep(0.3)
xdo('windowmove', w, 0, 0); xdo('windowsize', w, 1920, 1080); time.sleep(4)
cur[:] = [960, 540]
xdo('mousemove', 960, 540)
r = rec_start('3_3d')
pause(1.5)
move(800, 600, 0.8); pause(0.2)
drag(1, 1150, 420, 3.2); pause(0.6)
drag(1, 950, 380, 2.4); pause(0.4)
wheel(2, 0.3); pause(1.5)
rec_stop(r)
log('fim')
