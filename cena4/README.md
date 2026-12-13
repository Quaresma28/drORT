# drORT — Cena 4: "Ajuste de Kp, Ki e Kd no painel web"

A tela é dividida assim:
- À esquerda, o painel web, com os três controles do PID.
- À direita, em cima, o drone 3D pairando ao ar livre, com gramado, árvores e céu.
- À direita, embaixo, o gráfico do ângulo de roll.

**O drone, o gráfico e o número do painel saem da mesma simulação**, quadro a quadro.

Usa o mesmo drone montado e o mesmo pós-processamento das cenas anteriores (`../cena1/src` e `../cena1/public`).
Por isso **a pasta `cena1` precisa estar ao lado da `cena4`**. A luz de estúdio foi trocada por sol e céu de dia, e o cenário (céu, gramado e árvores) é gerado no código.

O painel é **genérico**. Ele segue o visual do painel do drORT que aparece no vídeo do ensaio: fundo escuro e cabeçalho "drORT · Bancada de estabilização". A parte dos ganhos do PID não aparece no vídeo, então foi reconstruída nesse estilo.

## Como rodar (Windows, PowerShell)

Na pasta `cena4`:

```
npm.cmd install
npm.cmd run dev
```

`npm.cmd run dev` abre o preview no navegador (normalmente http://localhost:5176).

Para gerar o vídeo final (1920x1080, 60 fps, quadro a quadro) use o comando abaixo. A saída é `out/drORT_cena4_1080p60.mp4`.

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_cena4_1080p60
```

## Simulação (valores ilustrativos)

Um eixo (roll), simulado de verdade a 600 passos por segundo. A equação é `I·θ'' = −c·θ' + m + d`:
- `θ` é o ângulo. Positivo levanta o lado esquerdo.
- `c = 3` é o amortecimento natural do ar.
- `m` é o torque dos motores, ou seja, a diferença de empuxo entre os lados.
  - Ele segue o comando do PID com 0,08 s de atraso.
  - Tem limite, que é o empuxo máximo.
- `d = −12` é a perturbação constante. Ela liga em t = 2,5 s, do teste 3 em diante.

O PID é `u = Kp·e + Ki·∫e − Kd·θ'`, com `e = 0 − θ`. O termo integral tem limite, como nos controladores de voo.
Todo teste começa com o mesmo desvio de 20°. As hélices do lado que precisa subir giram mais rápido, e o borrão delas fica mais longo.

| Teste | Kp | Ki | Kd | O que acontece |
|---|---|---|---|---|
| 1: Kp baixo | **1,0** | 0 | 0 | volta devagar (ainda ~2° depois de 7 s) |
| 2: Kp alto | **35** | 0 | 0 | passa do zero e oscila |
| 3: perturbação constante | **5** | 0 | 0 | volta, mas fica parado em ~−2,4° |
| 4: Ki corrige o erro | 5 | **4** | 0 | o erro persistente some |
| 5: Ki demais | 5 | **25** | 0 | passa do ponto e oscila em volta do zero |
| 6: Kd amortece | 5 | 25 | **1,5** | a oscilação cai |
| 7: ajuste final | **10** | **8** | **2** | volta rápido, pouca oscilação, fica no zero |

No fim, o painel mostra os três ganhos selecionados. Na tela aparece "Kp 10,0 · Ki 8,0 · Kd 2,00 — esses três ganhos juntos estabilizam o drone nesta simulação", e logo abaixo a observação de que os ganhos reais do drORT serão definidos nos ensaios na gimbal.

## Roteiro (66 s)

- 0–3 s: o layout aparece, com o drone pairando nivelado.
- Cada teste dura 8,5 s:
  - 1,5 s de preparo: o rótulo aparece com fade, o controle do teste se move e o drone é levado a 20°;
  - 7 s de simulação, com a curva sendo desenhada em tempo real;
  - as curvas anteriores ficam esmaecidas ao fundo.
- 62,5–66 s: os ganhos finais ficam em destaque, depois vem o fade.

## Arquivos

- `src/timeline.js`: simulação PID, testes, ganhos e roteiro.
- `src/ui.js`: painel, gráfico e rótulos (canvas 2D por quadro).
- `src/outdoor.js`: céu, gramado e árvores.
- `src/main.js`: drone, câmera e montagem do quadro.
- `render/render.mjs` (vídeo final) e `render/snap.mjs` (quadros soltos para conferência).
