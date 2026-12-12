# drORT — Cena 2: "O que são roll e pitch, e como o drone corrige cada um"

Usa o mesmo drone montado, os mesmos materiais, a mesma iluminação e o mesmo fundo da cena 1. O código do
drone e do "palco" fica em `../cena1/src` (`drone.js`, `stage.js`, `models.js`, `textures.js`) e os
modelos em `../cena1/public`. Por isso **a pasta `cena1` precisa estar ao lado da `cena2`**, como no repositório.

## Como rodar (Windows, PowerShell)

Na pasta `cena2`:

```
npm.cmd install
npm.cmd run dev
```

`npm.cmd run dev` abre o preview no navegador (normalmente http://localhost:5174). Ele tem play/pausa,
barra de tempo, câmera livre, H para esconder os controles e as setas para andar quadro a quadro.

Para gerar o vídeo final (1920x1080, 60 fps, quadro a quadro) use o comando abaixo. A saída é
`out/drORT_cena2_1080p60.mp4`.

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_cena2_1080p60
```

## Roteiro (48 s)

| Tempo | O que acontece | Câmera |
|---|---|---|
| 0–4 s | Drone parado no ar, nivelado, hélices girando devagar; aparece a linha de nível | 3/4, aproximando |
| 4–14 s | **Roll**: eixo frente→trás, seta curva, rótulo "Roll: inclinação lateral"; inclina 15° para a direita, passa pelo nível até a esquerda, volta | 3/4 de frente |
| 14–25 s | **Pitch**: eixo lado→lado, rótulo "Pitch: inclinação do nariz"; abaixa o nariz 15°, levanta, volta | 3/4 de lado |
| 25–29 s | Transição contínua; aparecem as setas de empuxo (iguais, pairando) | gira até ficar de frente |
| 29–37 s | **Correção de roll**: o lado esquerdo baixa 12°; J3 e J2 (esquerda) aceleram, J4 e J1 (direita) desaceleram um pouco | de frente |
| 37–40 s | Transição contínua | gira até a vista lateral |
| 40–47 s | **Correção de pitch**: o nariz baixa 12°; J3 e J4 (frente) aceleram, J2 e J1 (trás) desaceleram um pouco | lateral |
| 47–48 s | Drone estável, fade de saída | |

## Física

- **Referencial:** a frente (nariz) é o lado do conector JST (+z) e a esquerda é +x.
  - Roll é o giro em torno do eixo frente-trás (z).
  - Pitch é o giro em torno do eixo lado a lado (x).
- **Correção:** o drone é tratado como inércia pura com controle PD (o "P" e o "D" de um PID bem ajustado), com ζ = 0,6 e ωn = 2,4 rad/s.
  - A rajada tira o drone do nível em cerca de 0,5 s.
  - Depois ele volta suave, passa uns 9% do nível e assenta em cerca de 3 s.
- **Mixer em X:**
  - Roll: o lado esquerdo trabalha contra o direito.
  - Pitch: a frente trabalha contra a traseira.
  - Quem acelera ganha até +38% de empuxo; quem desacelera perde só um pouco (até −21%).
  - Quando o drone passa do nível, a diferença de empuxo inverte de leve, como num drone real.
- **Setas de empuxo:** o comprimento é proporcional ao empuxo de cada motor. As setas saem do topo das hélices e inclinam junto com o drone.
- **Hélices:**
  - Giram sempre, cada uma no seu sentido. As vizinhas giram em sentidos opostos e as diagonais no mesmo sentido.
  - A rotação segue o empuxo (exagerada de propósito, para a diferença aparecer).
  - O borrão de movimento atrás de cada pá fica mais longo quando a hélice gira mais rápido.
  - A velocidade de giro no vídeo é bem menor que a real, para o giro ficar legível a 60 fps.

| Motor | Posição | Acelera em |
|---|---|---|
| J1 | trás-direita | — |
| J2 | trás-esquerda | roll (esquerda baixou) |
| J3 | frente-esquerda | roll e pitch |
| J4 | frente-direita | pitch (nariz baixou) |

## Arquivos

- `src/timeline.js`: roteiro, simulação da correção e empuxo de cada motor (tudo em função de t).
- `src/main.js`: eixos, setas curvas, linha de nível, arco do ângulo, setas de empuxo, brilho dos
  motores, borrão das hélices e rótulos. Os rótulos são desenhados por cima, sem desfoque, com a fonte Inter.
- `src/camera.js`: câmera em coordenadas esféricas, que orbita o drone sem cortes.
- `render/render.mjs`: exportação quadro a quadro. Os quadros já prontos são pulados, então dá para parar e continuar depois.
