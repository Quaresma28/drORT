# drORT — Walkthrough do projeto no KiCad

Vídeo de cerca de 69 s (1920x1080, 60 fps) que mostra o projeto do drORT no KiCad: primeiro o esquemático, depois o editor de PCB.

O desenho não é print nem gravação de tela. O esquemático e a placa são desenhados a partir dos próprios arquivos do projeto (`cena1/kicad/Drone.kicad_sch` e `Drone.kicad_pcb`), com as cores padrão do KiCad. Por isso tudo o que aparece é o projeto real: símbolos, fios, rótulos, footprints, trilhas, vias e zonas.

Os arquivos são do KiCad 10 e não abrem no KiCad 7 do Linux. Por isso o vídeo é desenhado por este projeto, sem usar o `kicad-cli`.

## Roteiro

Um cursor navega como uma pessoa usando o KiCad. Na coluna da direita fica a lista de passos, com a explicação do passo atual.

**1 · Esquemático**

| # | Passo | O que acontece |
|---|---|---|
| 1 | Alimentação | aproxima J5 e U3 e seleciona o U3 |
| 2 | Filtragem do 3,3 V | FB1, C1, C2 e C3 |
| 3 | ESP32 (U1) | GPIO dos motores |
| 4 | Sensor MPU-6050 (U2) | SDA e SCL |
| 5 | Conectores dos motores | J1 a J4 com BAT+ |
| 6 | Acionamento | Q1 a Q4 e R1 a R4 |
| 7 | Rótulos e redes | ferramenta de destaque de rede em MOTOR1 (do U1 até o Q1) |

Depois o cursor clica em “Abrir no editor de PCB” e a janela da placa abre.

**2 · Placa (PCB)**

| # | Passo | O que acontece |
|---|---|---|
| 1 | Contorno = chassi | contorno em X (Edge.Cuts) destacado |
| 2 | Componentes no centro | seleciona o U1 |
| 3 | Trilhas | destaca primeiro as de potência (largas), depois as de sinal (finas) |
| 4 | Duas camadas de cobre | desliga e religa a F.Cu no painel de camadas |
| 5 | Plano de terra | preenche as zonas de GND |

## Como rodar (Windows, PowerShell)

Na pasta `kicad_walkthrough` (não depende das outras cenas):

```
npm.cmd install
npm.cmd run dev
```

Para gerar o vídeo:

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_kicad_walkthrough_1080p60
```

Se o esquemático ou a placa mudarem no KiCad, gere os dados de novo (precisa de Python 3):

```
python tools/exporta_kicad.py ../cena1/kicad/Drone.kicad_sch ../cena1/kicad/Drone.kicad_pcb src
```

## Arquivos

- `tools/exporta_kicad.py`: lê o `.kicad_sch` e o `.kicad_pcb` e grava `src/sch.json` e `src/pcb.json`. Os dados já saem transformados (rotação e espelho dos símbolos, rotação dos footprints, curvas do contorno) e com as redes do esquemático identificadas.
- `src/sch.js`: desenho do esquemático (folha A4, carimbo, símbolos, fios, rótulos, destaque de rede).
- `src/pcb.js`: desenho da placa (cobre, zonas, pads, vias, serigrafia, contorno).
- `src/main.js`: roteiro (passos, textos, tempos), janela no estilo do KiCad, câmera, cursor e coluna de texto. Os textos e tempos ficam no topo: `SCH_STEPS`, `PCB_STEPS`, `STEP`, `PSTEP`.

## Gravação de tela do KiCad real (`gravacao/`)

Versão "screen recording": o KiCad 10 de verdade (imagem Docker `kicad/kicad:10.0`, com o locale pt_BR
gerado) roda num Xvfb 1920x1080 com openbox. O `grava_kicad.py` controla mouse e teclado via `xdotool`
e grava com `ffmpeg -f x11grab` três trechos: esquemático → editor da PCI → visualizador 3D.
O `monta_video.sh` junta tudo, corta as esperas de carregamento e gera `out/drORT_kicad_gravacao_1080p60.mp4`.

Ajustes usados na gravação (somente na cópia de trabalho do projeto, sem mexer em `cena1/kicad`):
- `eeschema.json`: `system.units = 1` (mm). `kicad_common.json`: `input.center_on_zoom = false` (zoom no cursor).
- Empilhamento com máscara `Purple` e acabamento ENIG no `.kicad_pcb`, e `3d_viewer.json: use_stackup_colors = true`
  para o 3D sair roxo como a placa real.
- `KICAD10_3DMODEL_DIR=/proj/3dmodels` para carregar os modelos 3D da pasta do projeto.
