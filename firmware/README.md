# Firmware do drORT

Ponto de partida para discutir a estabilização. Situação em 29/12/2026.

## Nomes

`drORT_voo` é o firmware de voo adaptado do projeto aberto Flix, de Oleg Kalachev. Até
29/12/2026 ele se chamava `drORT_flix`. A área de memória do drone onde ficam as
calibrações ainda se chama `drortflix`, de propósito, para não perder o que já foi salvo.

## Pastas

| Pasta | O que é |
|---|---|
| `drORT_voo/` | Port do [Flix](https://github.com/okalachev/flix) (commit b4ccba2) para o drORT, com PS4, painel web, trim e gravador de voo. **Fonte principal**: edite aqui. Guia de uso e testes no `LEIA-ME.txt`. |
| `drORT_voo_unico/` | O mesmo código num `.ino` só. É gerado, não edite (ver Ferramentas). |
| `drORT_painel_web/` | Firmware próprio do drORT, como estava em 23/12/2026: cascata PID, Mahony, PID vertical, freio lateral, teste guiado. |
| `antigo_v2.9.3/` | Versão anterior do firmware próprio (21/12/2026), com `MUDANCAS.txt`. Só histórico. |
| `ferramentas/` | Scripts e página do painel do Flix. |

`WifiConfig.h` **não está aqui** (tem senhas e está no `.gitignore`). Copie
`WifiConfig.exemplo.h` para a pasta do sketch como `WifiConfig.h` e preencha. O
`drORT_painel_web` não compila sem ele; o `drORT_voo` compila e cria a rede própria.

## Hardware

- ESP32 (Wemos D1 mini ESP32), 4 motores 8520 com MOSFET N low-side TO-252, gate ligado
  ao GPIO com pull-down de 10k. O modelo do MOSFET não consta no KiCad.
- MPU6500/MPU6050 em I2C (SDA 21, SCL 22). O pino INT não está ligado.
- PS4 por Bluepad32. Placa na IDE: `esp32-bluepad32` 4.1.0 (núcleo Arduino-ESP32 2.0.x).
- KiCad em `cena1/kicad/`.

Vista de cima, frente = lado do Q3/Q4 (conferido na PCB e confirmado pelo dono):

```
        FRENTE
Q3 GPIO16      Q4 GPIO13
Q2 GPIO17      Q1 GPIO26
```

## Eixos

| | `drORT_voo` | `drORT_painel_web` |
|---|---|---|
| Roll positivo | lado direito desce | lado **esquerdo** desce (`STICK_SIGN_ROLL = -1`) |
| Velocidade de roll | `-gy` | `+gy` |
| Velocidade de pitch | `+gx` (nariz para baixo +) | `-gx` |
| Yaw | `+gz` (anti-horário +) | `+gz` |

Os ganhos **não** podem ser copiados de um para o outro: unidades e escalas diferentes
(Flix: rad, rad/s e motor de 0 a 1; próprio: graus, graus/s e PWM de 0 a 255).

## O que se sabe dos voos

- Firmware próprio: o dono relatou que não conseguia estabilizar nem controlar bem.
- `drORT_voo`, primeira versão (sem painel): o dono disse "tudo certo" no teste de bancada
  sem hélices. No voo, saiu para o **lado direito, quase tombando**, visto de trás.
- `drORT_voo`, versão atual: **nenhum resultado de voo ainda**. Compila; painel conferido
  só no navegador com dados simulados.

### Causa do desvio para a direita: em aberto

Hipóteses, nenhuma confirmada:

1. Giroscópio sem calibrar por armar cedo demais. A versão atual calibra ao ligar e recusa
   armar antes disso.
2. Motor, hélice ou MOSFET do lado direito mais fraco, ou centro de massa fora do centro.
3. Ganhos do Flix baixos ou altos demais para o peso do drORT (peso não informado).
4. Nível calibrado em chão torto. Em voo o Flix quase não usa o acelerômetro.
5. Decolagem lenta: o acelerador incremental passa muito tempo perto do chão.
6. PWM de 78 kHz (padrão do Flix) com o MOSFET ligado direto no GPIO. O firmware próprio
   usa 20 kHz. Dá para testar com `p MOT_PWM_FREQ 20000`.

### O que coletar primeiro

- CSV do painel ("Último voo" > "Baixar voo") de um voo curto. Fica na RAM: baixe **antes**
  de desligar. Guarda no máximo os últimos 15 s.
- Roll medido x roll alvo: se o drone tomba e o roll medido fica perto de zero, o erro é de
  estimativa (hipóteses 1 e 4). Se o roll medido acompanha o tombo, falta correção
  (hipóteses 2, 3 e 6).
- Peso com bateria, modelo do MOSFET, sentido de giro de cada motor, vídeo do voo.

## Ferramentas

Rode a partir de `firmware/`:

```bash
# painel.html -> pagina.h
python3 ferramentas/mkpage.py ferramentas/painel.html drORT_voo/pagina.h
# drORT_voo/ -> arquivo único
python3 ferramentas/merge.py drORT_voo drORT_voo_unico/drORT_voo_unico.ino
# abre o painel com dados falsos em http://127.0.0.1:8765
python3 ferramentas/painel_simulado.py ferramentas/painel.html
```

## Créditos

O Flix é de Oleg Kalachev. Os cabeçalhos originais foram mantidos, e o que mudou para o
drORT está marcado com `drORT:`.
