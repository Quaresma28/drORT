import re, sys, os
src, out = sys.argv[1], sys.argv[2]
headers = ['vector.h','quaternion.h','filter.h','util.h','pid.h','config.h','pagina.h']
inos = ['drORT_voo.ino'] + sorted(f for f in os.listdir(src) if f.endswith('.ino') and f != 'drORT_voo.ino')
sysinc = []
parts = []
def clean(name):
    lines = []
    for l in open(os.path.join(src, name), encoding='utf-8').read().split('\n'):
        m = re.match(r'\s*#include\s+(<[^>]+>|"[^"]+")', l)
        if m and m.group(1) == '"WifiConfig.h"':
            lines.append(l)  # arquivo do usuario: fica na pasta, ao lado do .ino
            continue
        if m:
            inc = m.group(1)
            if inc.startswith('<') and inc not in sysinc: sysinc.append(inc)
            continue
        if l.strip() == '#pragma once': continue
        lines.append(l)
    return '\n'.join(lines).strip('\n')
for f in headers + inos:
    parts.append('// ' + '='*70 + '\n// ' + f + '\n// ' + '='*70 + '\n' + clean(f))
head = """// drORT-Voo - arquivo unico
// Firmware de voo do Flix (C) Oleg Kalachev - https://github.com/okalachev/flix
// portado para o drORT (ESP32 + MPU6500/6050 + PS4 via Bluepad32).
// Placa: esp32-bluepad32 -> ESP32 Dev Module.
// Este arquivo junta todos os arquivos do sketch drORT_voo, na mesma ordem
// em que a Arduino IDE os junta. Partes trocadas para o drORT: "drORT:".
"""
body = head + '\n' + '\n'.join('#include ' + i for i in sysinc) + '\n\n' + '\n\n'.join(parts) + '\n'
open(out, 'w', encoding='utf-8', newline='\n').write(body)
print(len(body.split('\n')), 'linhas;', sysinc)
