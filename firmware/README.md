# Firmware do drORT

Situação em **31/12/2026**. O drone **ainda não está estável**: a versão atual foi gravada e
conferida na bancada, mas ainda não voou.

Outros documentos: [plano de testes](PLANO_DE_TESTES.md), [diário](DIARIO.md),
[parâmetros](PARAMETROS.md) e [medições](registros/).

## Situação atual

| | O que é |
|---|---|
| **TESTADO NO DRONE** | Gravação, painel, sentido dos motores, botão certo para cada motor, calibração de nível, direção das leituras do sensor, 628 segundos ligado sem reiniciar e motores a 20% |
| **FEITO MAS NÃO TESTADO** | Novo padrão de `CTL_YAW_DIR` no código. Está no GitHub, mas não foi gravado no drone |
| **HIPÓTESE** | O zero do giroscópio muda com os motores ligados (principal suspeita) |
| **NÃO SEI** | Correções com os motores armados, comportamento em voo e força máxima dos motores |

Próximo passo: o passo 4 do [plano de testes](PLANO_DE_TESTES.md).

## Versão gravada no drone e versão do GitHub

| | Gravada no drone | No GitHub |
|---|---|---|
| Código | `drORT_voo_unico` do commit `07c62f7`, gravado em 31/12/2026 às 17:29 | Pasta `drORT_voo/` atual |
| Padrão de `CTL_YAW_DIR` | 1 | -1 |
| `CTL_YAW_DIR` em uso | -1, salvo na memória | -1 |
| Textos do painel | Tratam 1 como o padrão | Tratam -1 como o certo para o drORT |
| Controle de voo | Igual | Igual |
| Compilação | Gravada e funcionando | Compilou sem erros em 31/12/2026 (95% do espaço). Não gravada |

Com a memória atual, as duas versões corrigem o giro para o mesmo lado. A diferença aparece ao
restaurar os parâmetros de fábrica: na versão do drone, `CTL_YAW_DIR` volta para 1, que é o lado
errado. **Por isso, não restaure os padrões no drone antes de gravar a versão nova.**

Para saber qual versão está no drone, digite `sys` no "Console do Flix", no fim do painel. A versão
gravada em 31/12/2026 mostra "Build date: Dec 31 2026 17:16:32".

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
| `registros/` | Medições feitas no drone, uma pasta por data. |

`WifiConfig.h` **não está aqui** (tem senhas e está no `.gitignore`). Copie
`WifiConfig.exemplo.h` para a pasta do sketch como `WifiConfig.h` e preencha. O
`drORT_painel_web` não compila sem ele; o `drORT_voo` compila e cria a rede própria.

## Hardware

- ESP32 (Wemos D1 mini ESP32), 4 motores 8520 com MOSFET N low-side TO-252, gate ligado
  ao GPIO com pull-down de 10k. O modelo do MOSFET não consta no KiCad. A documentação do projeto
  cita o 100N03A; a marca e a escrita das peças que estão na placa não foram conferidas.
- MPU6500/MPU6050 em I2C (SDA 21, SCL 22). O pino INT não está ligado.
- PS4 por Bluepad32. Placa na IDE: `esp32-bluepad32` 4.1.0 (núcleo Arduino-ESP32 2.0.x).
- KiCad em `cena1/kicad/`.
- Hélices de 74 mm. Peso com bateria: 88 g. Bateria presa com velcro, centralizada.
- Sensor detectado na placa: família MPU-6500/9250.

Vista de cima, frente = lado do Q3/Q4 (conferido na PCB e confirmado pelo dono):

```
        FRENTE
Q3 GPIO16      Q4 GPIO13
Q2 GPIO17      Q1 GPIO26
```

Sentido de giro, visto de cima, conferido no drone em 31/12/2026: Q1 e Q3 anti-horário, Q2 e Q4
horário. É o contrário do Flix, e por isso `CTL_YAW_DIR` é -1.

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

- Firmware próprio: o dono relatou que não conseguia estabilizar nem controlar bem. Um vídeo de
  22/12/2026 mostra um voo de uns 3 segundos, com um giro de cerca de 135 graus e pouso em pé. Não
  está confirmado qual programa estava no drone.
- `drORT_voo`, primeira versão (sem painel): o dono disse "tudo certo" no teste de bancada
  sem hélices. No voo, saiu para o **lado direito, quase tombando**, visto de trás.
- `drORT_voo`, versão atual: **nenhum voo ainda**.

## Causas investigadas

### Resolvidas

| Causa | O que foi feito | Situação |
|---|---|---|
| Correção do giro para o lado errado | `CTL_YAW_DIR` passou de 1 para -1 | TESTADO NO DRONE com os motores desarmados. Falta conferir com eles armados (passo 6). |
| Memória de ajustes cheia | Foi apagada, e a calibração agora continua salva depois de religar | TESTADO NO DRONE |
| Armar antes de calibrar o giroscópio | A versão atual calibra ao ligar e recusa armar antes disso | FEITO MAS NÃO TESTADO |

A primeira versão do `drORT_voo` corrigia o giro para o lado errado. Isso **pode** explicar parte do
voo que quase tombou, mas não explica tudo: o firmware próprio já corrigia para o lado certo e também
não estabilizava.

### Descartadas

| Causa | Por quê |
|---|---|
| Sensor lendo roll, pitch ou yaw ao contrário | As direções bateram no drone |
| Motores ligados nas posições trocadas | Cada botão do painel gira o motor certo |
| Motor fraco a 20% de força | Os quatro ficaram entre 4,0% abaixo e 5,2% acima da média |
| Bateria fora do centro, na montagem de hoje | O dono confirmou que está centralizada |

### Abertas

| Causa (HIPÓTESE) | O que se sabe | Como conferir |
|---|---|---|
| **Zero do giroscópio muda com os motores ligados. Suspeita principal, não confirmada** | Com os motores desligados, variou de 15,6 a 17,4 graus/s em cinco leituras. Com eles ligados: não medido | Passo 7 |
| Placa reiniciar sozinha | Reiniciou às 18:26 e às 20:00 de 31/12/2026. Cabo ruim e bateria fraca são explicações prováveis, não certezas. Com a bateria carregada, ficou 628 segundos sem reiniciar | Olhar "Reset reason" se acontecer de novo |
| Motor, hélice ou MOSFET fraco em força alta | Só foi testado a 20% | Vídeo e CSV do primeiro voo |
| Pouca sobra de força | Peso de 88 g. Força dos motores: não medida | Acelerador usado no primeiro voo |
| Ganhos do PID | São os do Flix. Não ajustar antes de os passos 4 a 7 passarem | Só depois do passo 7 |
| Decolagem lenta | O acelerador incremental passa muito tempo perto do chão | Vídeo do primeiro voo |
| PWM de 78 kHz (padrão do Flix) com o MOSFET ligado direto no GPIO | O firmware próprio usa 20 kHz | `p MOT_PWM_FREQ 20000`, só se os MOSFETs esquentarem |

### Hipóteses de 29/12/2026 e situação hoje

Lista original para o desvio para a direita, mantida como histórico:

| Hipótese | Situação em 31/12/2026 |
|---|---|
| 1. Giroscópio sem calibrar por armar cedo demais | A versão atual recusa armar antes. Falta testar em voo |
| 2. Motor, hélice ou MOSFET do lado direito mais fraco, ou centro de massa fora do centro | A 20%, nenhum motor fraco. Em força alta: aberta |
| 3. Ganhos do Flix baixos ou altos demais para o peso do drORT | Peso medido: 88 g. Ganhos: aberta |
| 4. Nível calibrado em chão torto | Calibrado de novo e conferido |
| 5. Decolagem lenta | Aberta |
| 6. PWM de 78 kHz | Aberta |

### O que coletar no primeiro voo

- CSV do painel ("Último voo" > "Baixar voo") de um voo curto. Fica na RAM: baixe **antes**
  de desligar. O código permite até 15 s, mas a placa informou só **3 s** ao ligar, em 31/12/2026.
- Roll medido x roll alvo: se o drone tomba e o roll medido fica perto de zero, o erro é de
  estimativa (zero do giroscópio ou nível). Se o roll medido acompanha o tombo, falta correção
  (motor fraco, ganhos ou PWM).
- Vídeo do voo e, com a bateria desconectada, uma foto de perto da escrita dos MOSFETs.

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

No Windows, use `python` no lugar de `python3`. Sempre que mudar algo em `drORT_voo/` ou em
`painel.html`, rode os dois primeiros comandos, nessa ordem.

## Créditos

O Flix é de Oleg Kalachev. Os cabeçalhos originais foram mantidos, e o que mudou para o
drORT está marcado com `drORT:`.
