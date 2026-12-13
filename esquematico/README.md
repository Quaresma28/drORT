# drORT — Esquemático 3D

Vídeo (~85 s, 1920x1080, 60 fps) para apresentar o esquemático sem precisar abrir o KiCad. Tem cinco partes:

1. **Componentes:** as peças aparecem uma a uma, na mesma disposição do esquemático do KiCad, cada uma com nome e função.
2. **Ligações:** as ligações são desenhadas rede por rede: bateria (BAT+), 3,3 V, I²C, PWM e GND (com o símbolo de terra).
3. **Tudo junto:** vista planificada de cima, com o circuito funcionando. Corrente, dados e PWM correm pelos fios e os motores giram.
4. **Montagem:** cada peça voa para o seu lugar na PCB e monta o drone.
5. **Final:** o drone montado ao lado da foto do drORT real.

## Peças feitas a partir das fotos

- U1 (ESP32), U2 (MPU-6050) e U3 (conversor) foram feitos a partir das fotos enviadas. A foto vira o topo da placa, e os componentes maiores da foto ganham relevo.
- A foto do ESP32 estava em ângulo e foi retificada para a vista de cima.
- A etiqueta da bateria é a foto real.
- Os outros componentes saem dos modelos 3D do KiCad (MOSFETs, resistores, capacitores, ferrite, J5) e da cena 1 (motores, hélices, suportes).

As texturas estão em `assets/`. O script que as gera a partir das fotos originais não está no repositório; basta trocar os `.jpg` em `assets/`.

## Ligações (conferidas no `cena1/kicad/Drone.kicad_sch`)

| Rede | Ligação |
|---|---|
| BAT+ | J5 → U3 VIN e + dos motores J1–J4 |
| 3,3 V | U3 VOUT → FB1 → C1, C2, C3, U1 3V3, U2 VCC |
| I²C | U1 GPIO 21 (SDA) e GPIO 22 (SCL) → U2 |
| PWM | U1 GPIO 26 / 17 / 16 / 13 → gate de Q1 / Q2 / Q3 / Q4 (R1–R4 de 10 kΩ para o GND) |
| Motor − | dreno de Qn → − do motor n |

Os valores escritos (TPS63802, C1 100 nF, C2 e C3 10 µF, FB1 120 Ω) seguem a documentação do projeto.

## Como rodar (Windows, PowerShell)

A pasta `cena1` precisa estar ao lado (drone, modelos e palco). Na pasta `esquematico`:

```
npm.cmd install
npm.cmd run dev
```

Para gerar o vídeo:

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_esquematico_1080p60
```

## Arquivos

- `src/layout.js`: posição de cada peça no esquemático, redes (fios), textos e tempos.
- `src/fotos.js`: componentes feitos a partir das fotos.
- `src/main.js`: cena, câmera, animação, legendas e foto final.
