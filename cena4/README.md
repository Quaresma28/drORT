# drORT — Cena 4: "Ajuste de Kp, Ki e Kd no painel web"

A tela é dividida assim:
- À esquerda, o **painel web do drORT**, recriado a partir do print do painel real. Os blocos são: Atitude em tempo real, Motores, Ganhos de roll e pitch e Referência de nível.
- À direita, em cima, o drone 3D pairando ao ar livre, com gramado, árvores e céu.
- À direita, embaixo, o gráfico do ângulo de roll.

Um **cursor simulado** edita os ganhos na tabela "Ganhos de roll e pitch". Ele clica no campo, digita o valor e clica em "Aplicar ganhos" e em "Iniciar retorno a 0°". Depois disso o drone reage em tempo real.

**O drone, o gráfico e os números vivos do painel saem da mesma simulação**, quadro a quadro. Os números vivos são Roll, a taxa alvo/medida, os motores M1–M4 e o giroscópio.

Usa o mesmo drone montado e o mesmo pós-processamento das cenas anteriores (`../cena1/src` e `../cena1/public`). Por isso **a pasta `cena1` precisa estar ao lado da `cena4`**.

## Como rodar (Windows, PowerShell)

Na pasta `cena4`:

```
npm.cmd install
npm.cmd run dev
```

Para gerar o vídeo final (1920x1080, 60 fps, quadro a quadro). A saída é `out/drORT_cena4_1080p60.mp4`.

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_cena4_1080p60
```

## Simulação (valores ilustrativos)

O controle é em cascata, igual aos campos do painel real:
- `taxa alvo = 4 · Kp de ângulo · (0 − θ)`
- `u = Kp de taxa · e + Ki de taxa · ∫e + Kd de taxa · ė`, onde `e = taxa alvo − taxa medida`. O integral tem limite.
- Planta de roll: `ω' = −0,5·ω + 8·m + d`. O motor tem atraso de 0,08 s.
- A perturbação constante `d` liga em 2,5 s, do teste 3 em diante.
- Simulação a 600 passos/s. Todo teste começa com 20° de desvio e dura 6 s.

| Teste | Kp ângulo | Kp taxa | Ki taxa | Kd taxa | O que acontece |
|---|---|---|---|---|---|
| 1: Kp de ângulo baixo | **0,2** | 1 | 0 | 0 | volta devagar |
| 2: Kp de ângulo alto | **3** | 1 | 0 | 0 | passa do zero e oscila |
| 3: perturbação constante | **0,8** | 1 | 0 | 0 | fica parado fora do zero (~−2,5°) |
| 4: Ki corrige o erro | 0,8 | 1 | **2** | 0 | o erro persistente some |
| 5: Ki demais | 0,8 | 1 | **10** | 0 | passa do ponto e oscila |
| 6: Kd amortece | 0,8 | 1 | 10 | **0,15** | a oscilação cai |
| 7: ajuste final | **1,2** | **1,2** | **3** | **0,1** | volta rápido e fica no zero |

Como o firmware real grava os valores em float32, os campos mostram, por exemplo, `0.800000012`.

No final aparecem os ganhos que estabilizam o drone nesta simulação, com o aviso de que os ganhos reais do drORT serão definidos nos ensaios na gimbal.

## Roteiro (~69,7 s)

- 0–4 s: o painel aparece inteiro e dá zoom nas colunas Motores e Ganhos.
- Cada teste tem duas partes:
  - **preparo:** o cursor edita o campo, clica em "Aplicar ganhos" e depois em "Iniciar retorno a 0°";
  - **simulação:** dura 6 s, com a curva sendo desenhada ao vivo. As curvas anteriores ficam esmaecidas.
- Últimos ~3,6 s: os ganhos finais ficam em destaque, depois vem o fade.

## Arquivos

- `src/timeline.js`: simulação, testes, roteiro do cursor e estado dos campos.
- `src/page.js`: recriação vetorial do painel web real.
- `src/ui.js`: enquadramento do painel, gráfico e rótulos.
- `src/outdoor.js`: céu, gramado e árvores.
- `src/main.js`: drone, câmera e montagem do quadro.
