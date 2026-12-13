# drORT — Cena 3: "A gimbal de teste: os eixos livres e a recuperação do drone"

A gimbal é montada a partir dos arquivos de CAD (`cad/gimbal_drone.scad`), com o drone preso nela.
Primeiro a cena mostra, um de cada vez, os três eixos livres que a gimbal permite simular: roll, pitch e yaw.
Depois o drone fica de cabeça para baixo, os motores ligam e o controle o traz de volta ao nível, como no vídeo do ensaio.
A simulação é deitada (16:9), mesmo o vídeo real tendo sido gravado em pé.

Usa o mesmo drone montado, os mesmos materiais, a mesma iluminação e o mesmo fundo das cenas 1 e 2. O código
do drone e do "palco" fica em `../cena1/src` e os modelos em `../cena1/public`. Por isso **a pasta `cena1`
precisa estar ao lado da `cena3`**, como no repositório.

## Como rodar (Windows, PowerShell)

Na pasta `cena3`:

```
npm.cmd install
npm.cmd run dev
```

`npm.cmd run dev` abre o preview no navegador (normalmente http://localhost:5175). Ele tem play/pausa,
barra de tempo, câmera livre, H para esconder os controles e as setas para andar quadro a quadro.

Para gerar o vídeo final (1920x1080, 60 fps, quadro a quadro) use o comando abaixo. A saída é
`out/drORT_cena3_1080p60.mp4`.

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_cena3_1080p60
```

## Roteiro (33,5 s)

| Tempo | O que acontece | Câmera |
|---|---|---|
| 0–4,5 s | A gimbal inteira com o drone preso, motores desligados | órbita lenta em volta |
| 4,5–7 s | "Base com cubo giratório": base, cubo, parafusos dos braços | baixa, perto da base |
| 7,5–10 s | "Suporte ajustável do drone": moldura, sapatas, parafusos de aperto e enforca-gatos | de cima, perto do drone |
| 10–12,5 s | "Pivô: parafuso M3 e arruela": pivô do anel interno no anel externo e emenda do anel | bem perto do pivô |
| 13–17,5 s | **Eixo 1: inclinação lateral (roll)**: linha do eixo frente-trás; o anel externo inclina 30° para um lado, passa ao outro e volta | quase de frente |
| 17,5–22 s | **Eixo 2: inclinação do nariz (pitch)**: linha do eixo lado a lado; o anel interno (com o drone) inclina 40° para um lado e para o outro | quase de lado |
| 22–26,5 s | **Eixo 3: giro em volta do próprio eixo (yaw)**: linha vertical; cubo, braços, anéis e drone giram 45° na base | de cima, 3/4 |
| 26,5–29 s | "Drone de cabeça para baixo": o anel interno leva o drone a 172° (motores desligados) | 3/4, mais perto |
| 29–32,5 s | "Motores ligados: o controle volta o drone ao nível": as hélices giram, o anel interno levanta, passa pela vertical e deita de novo com o drone de pé; passa um pouco do nível e assenta | 3/4 |
| 32,3–33,5 s | Fade de saída | |

## Gimbal (dos arquivos de CAD)

- As peças em `gimbal/*.stl` foram exportadas com `cad/exporta_montado.scad`, já na posição de montagem
  (o `.scad` original exporta deitadas, na posição de impressão; essas estão em `cad/stl_impressao`).
  Para exportar de novo: `openscad -o gimbal/base.stl -D 'p="base"' cad/exporta_montado.scad` (troque o nome da peça).
- Conversão de eixos: o `.scad` tem Z para cima; aqui Y é para cima. x = Y do scad, y = Z do scad, z = X do scad.
- Juntas, de fora para dentro:
  - **Yaw:** cubo e braços giram no eixo da base (vertical).
  - **Roll:** o anel externo gira nos braços (eixo X do scad = eixo frente-trás do drone).
  - **Pitch:** o anel interno gira no anel externo (eixo Y do scad = eixo lado a lado).
  - O suporte do drone ainda tem um pivô próprio no anel interno, no mesmo eixo do roll. Na cena ele fica parado: com as hélices deste drone, a ponta passaria raspando no anel interno se ele girasse muito.
- O drone fica com o centro da caixa da bateria no centro dos pivôs. A viga do suporte segue o eixo frente-trás.
- Cores como na foto do ensaio: anéis e base roxos; braços, cubo, suporte e sapatas verdes; enforca-gatos amarelos.
- Parafusos (cabeça allen) e arruelas modelados à parte, nos lugares do guia de montagem do `LEIA-ME.txt`:
  pivôs, emendas dos anéis (2 por emenda), braços no cubo, tampa e os 2 parafusos de aperto da moldura.
- Enforca-gatos: laço justo por cima do drone e por baixo da caixa da bateria, passando pelos rasgos das orelhas do suporte (calculado a partir da forma do drone).

## Recuperação

- O drone começa a 172° (não exatamente 180°, para o controle escolher o caminho mais curto de volta).
- Controle PD com o torque limitado pelo empuxo dos motores: o anel acelera no máximo, freia, passa um pouco do nível e assenta em cerca de 2 s (como no vídeo).
- Depois sobra um leve tremido, que some sozinho.
- As hélices seguem o comando: no pitch, a frente trabalha contra a traseira. O brilho âmbar aparece nos motores que estão acelerando.

## Arquivos

- `src/main.js`: carrega a gimbal, monta as juntas, parafusos e enforca-gatos, prende o drone e desenha cada quadro.
- `src/timeline.js`: roteiro, ângulos de cada junta, simulação da recuperação e rótulos.
- `src/camera.js`: câmera.
- `cad/`: `.scad` original, `LEIA-ME.txt`, STLs de impressão e o `exporta_montado.scad`.
- `render/render.mjs` (vídeo final) e `render/snap.mjs` (quadros soltos para conferência).
