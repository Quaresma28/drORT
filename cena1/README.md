# drORT · Cena 1: "Da PCB vazia ao drone completo"

Esta é uma animação 3D em Three.js da montagem do drORT. A sequência começa na PCB vazia e termina com o drone montado girando devagar. Duração: 35 s.

## Como rodar no seu PC

Você precisa do Node.js 18 ou mais recente e do ffmpeg (este só para gerar o MP4).

```bash
cd cena1
npm install
```

### Preview em tempo real

```bash
npm run dev
```

Depois abra o endereço que aparecer no terminal, por exemplo `http://localhost:5173`.

Controles do preview:
- **Espaço**: pausa ou continua.
- **Barra de tempo**: arraste para ir a qualquer ponto da cena.
- **← e →**: avançam ou voltam um quadro.
- **Câmera livre**: deixa você orbitar com o mouse.
- **H**: esconde os controles.

Para abrir já num instante específico, use `?t=15.5` no endereço.

### Exportar o MP4 (1920x1080, 60 fps, quadro a quadro)

```bash
npm run render
```

O script abre o navegador sem interface (no Windows, usa o Edge e a placa de vídeo). Para cada quadro `i`, a cena é calculada em `t = i/60`, renderizada e salva como PNG em `out/frames`. Nada é gravação de tela, então nenhum quadro se perde. No final, o ffmpeg gera `out/cena1.mp4` (H.264, CRF 14).

Opções:
- `npm run render -- --ss 2` renderiza em 4K e reduz para 1080p. Fica com bordas mais limpas e demora uns 4x mais.
- `npm run render -- --from 900 --to 1000` renderiza só um trecho.
- Se você interromper a exportação, rode o mesmo comando de novo: os quadros que já existem são pulados.
- `npm run render -- --encode-only` só junta os PNG que já estão prontos.
- Se o Edge não abrir: `npm run render -- --channel chrome`, ou instale o Chromium do Playwright com `npx playwright install chromium`.

## De onde vem cada peça

| Peça | Origem |
|---|---|
| PCB nua (contorno em X, furos, pads, trilhas, máscara, serigrafia) | `kicad-cli pcb export glb` do `Drone.kicad_pcb` → `public/models/board.glb` |
| Q1–Q4 (Q_NMOS_GDS, TO-252), R1–R4 (10K, 0805), C1 (220nF), C2/C3 (220uF), FB1 (120R), J5 (JST XH, lado de baixo) | `kicad-cli`, um GLB por referência (`comp_<REF>.glb`), com os modelos STEP da biblioteca oficial do KiCad |
| Suporte do motor: torre (em cima da PCB) e pé (embaixo) | `torre.stl` e `pe.stl`, posicionados pelo referencial do `torre_e_pe.scad` |
| **Feitos à mão** (procedurais, em `src/models.js`) | U1 ESP32 mini (o modelo 3D do footprint aponta para um arquivo que não existe), U2 MPU-6050 GY-521 e U3 regulador XL63020 (os footprints não têm modelo 3D), barras de pino fêmea 1x10 e headers machos, motores coreless 8520, hélices de 2 pás com 74 mm, bateria LiPo 1S 3,7 V 2000 mAh 25C (903052: 52 x 30 x 9 mm) com velcro, plugue JST e fios, fios dos motores, parafusos M2 e elásticos |

Posições usadas, todas tiradas do `.kicad_pcb`:
- **Origem**: centro do contorno da placa (203,534 ; 74,535 mm no KiCad).
- **Motores**: centro dos 4 furos dos braços, obtido por ajuste de círculo no Edge.Cuts. A distância motor a motor na diagonal é de **121,7 mm**.
- **Barras de pino**: ficam nas colunas de pinos do U1. O ESP fica 8,5 mm acima da PCB (barra fêmea de 6 mm + plástico do header macho de 2,5 mm). O topo do módulo fica a 12,8 mm, perto dos 13 mm usados no `torre_e_pe.scad`.

Para refazer a exportação do KiCad, rode `tools/export_kicad.sh`. O script usa o `kicad-cli` local ou, se não houver, a imagem Docker `kicad/kicad:10.0`.

## Arquivos

- `src/main.js`: junta tudo e aplica a linha do tempo da cena 1.
- `src/stage.js`: renderizador, fundo, luzes, HDRI, pós-processamento (AO, profundidade de campo, bloom, ACES, vinheta, SMAA) e a UI do preview. Também é usado pela cena 2.
- `src/drone.js`: monta o drone (placa e componentes do KiCad, suportes STL, peças feitas à mão) na posição final. Também é usado pela cena 2.
- `src/timeline.js`: ordem e tempo de entrada de cada peça, descida com desaceleração, quique no encaixe e vibração da placa.
- `src/camera.js`: quadros-chave da câmera, interpolados por spline (`makeCameraPath` é reaproveitado pela cena 2).
- `src/models.js` e `src/textures.js`: modelos e texturas feitos à mão.
- `public/hdri/studio.exr`: HDRI de estúdio do Poly Haven, licença CC0, via `@pmndrs/assets`.
