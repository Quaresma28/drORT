# drORT — Walkthrough do painel web

Vídeo curto (~46 s, 1920x1080, 60 fps) para o slide do painel web. Ele usa o painel real do drORT, recriado a partir do print (o mesmo da cena 4).
- Uma câmera virtual passa por cada área do painel: aproxima, destaca a área com um contorno e escurece o resto.
- Na coluna da direita fica a lista das áreas, e a área atual aparece aberta com a sua função.
- Os números do painel (atitude, gráfico, IMU, motores, loop) se mexem como se o drone estivesse estabilizado na gimbal. São valores ilustrativos.

| # | Área | Função mostrada |
|---|---|---|
| 1 | Atitude em tempo real | roll, pitch e yaw, gráfico de 20 s, taxa alvo × medida |
| 2 | Comparação dos filtros | Mahony × complementar, escolha e parâmetros |
| 3 | Leituras da IMU | acelerômetro e giroscópio do MPU6500 |
| 4 | Loop de controle | 200 Hz, intervalos, ciclos perdidos, falhas |
| 5 | Motores: comandos | PS4, voo gimbal/livre, eixos, retorno a 0° |
| 6 | Motores: saídas | M1–M4 ao vivo e lado que precisa subir |
| 7 | Ensaio de ganhos | captura do ensaio e CSV |
| 8 | Ganhos de roll e pitch | Kp de ângulo, Kp/Ki/Kd de taxa, salvos na flash |
| 9 | Referência de nível | zero, giroscópio, offsets e correções |

## Como rodar (Windows, PowerShell)

Na pasta `painel` (não depende das outras cenas):

```
npm.cmd install
npm.cmd run dev
```

Para gerar o vídeo:

```
npm.cmd run render -- --w 1920 --h 1080 --fps 60 --name drORT_painel_walkthrough_1080p60
```

## Arquivos

- `src/main.js`: roteiro (áreas, tempos, textos), câmera virtual, destaque e coluna de texto.
- `src/page.js`: painel recriado (cópia do da cena 4, com dados de `live.js`).
- `src/live.js`: dados ao vivo ilustrativos.
- Textos e tempos ficam no topo de `src/main.js`: `AREAS`, `INTRO`, `STEP`.
