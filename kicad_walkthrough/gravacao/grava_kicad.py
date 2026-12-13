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

    def center_mm(self):
        return (self.cx - self.ox) / self.s, (self.cy - self.oy) / self.s

    def pan_view(self, x, y, dur=1.5, approach=0.45):
        """arrasta (botao do meio) para que o ponto (x, y) em mm fique no centro da tela"""
        px, py = self.center_mm()
        dx, dy = -(x - px) * self.s, -(y - py) * self.s
        sx, sy = self.cx - dx / 2, self.cy - dy / 2
        move(sx, sy, approach)
        drag(2, sx + dx, sy + dy, dur)
        self.ox += dx; self.oy += dy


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
pause(1.4)
# passeio continuo pelo esquematico, sem clicar em nada: ESP32 -> filtro -> regulador/bateria -> motores -> IMU
SCH.goto(66, 76, 1.0); pause(0.1)
SCH.zoom(5); pause(0.5)
SCH.pan_view(70, 78, 0.7); log('ESP32'); pause(0.9)
SCH.pan_view(124, 62, 1.5); log('filtro'); pause(0.9)
SCH.pan_view(200, 62, 1.5); log('regulador e bateria'); pause(0.9)
SCH.pan_view(222, 96, 1.4); log('motores'); pause(1.0)
SCH.pan_view(146, 96, 1.5); log('IMU'); pause(0.9)
key('Home'); SCH.reset(); pause(1.2)
# abre a placa pelo botao da barra de ferramentas
move(1270, 62, 1.0); pause(0.9)
click(); log('abrir PCB'); pause(0.4)
rec_stop(r)

# ============================================================ 2. placa
w = window('Editor da PCI')
time.sleep(14)
xdo('windowactivate', w); time.sleep(0.8)
cur[:] = [1270, 62]
PCB = View(8.915, 540 - 154.911 * 8.915, 139 - 25.887 * 8.915, 972, 572)

r = rec_start('2_placa')
pause(1.3)
# aproxima o centro e percorre os quatro bracos, sem clicar em nada
PCB.goto(203.7, 72, 1.0); pause(0.1)
PCB.zoom(3); pause(0.4)
PCB.pan_view(203.7, 74, 0.6); log('centro'); pause(0.8)
PCB.pan_view(176, 47, 1.4); log('braco 1'); pause(0.6)
PCB.pan_view(232, 47, 1.4); log('braco 2'); pause(0.6)
PCB.pan_view(232, 101, 1.4); log('braco 3'); pause(0.6)
PCB.pan_view(176, 101, 1.4); log('braco 4'); pause(0.6)
key('Home'); PCB.reset(); pause(1.2)
# visualizador 3D
key('alt+3'); log('3D'); pause(0.5)
rec_stop(r)

# ============================================================ 3. visualizador 3D
w = window('Visualizador 3D')
time.sleep(6)
xdo('windowactivate', w); time.sleep(0.3)
xdo('windowmove', w, 0, 0); xdo('windowsize', w, 1920, 1080); time.sleep(4)
cur[:] = [960, 540]
xdo('mousemove', 960, 540)
r = rec_start('3_3d')
pause(1.0)
move(800, 600, 0.6); pause(0.1)
drag(1, 1150, 420, 2.6); pause(0.4)
drag(1, 950, 380, 1.8); pause(0.3)
wheel(2, 0.25); pause(1.2)
rec_stop(r)
log('fim')
