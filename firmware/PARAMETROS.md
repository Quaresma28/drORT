# Parâmetros do drone

Parâmetros são os ajustes que o programa usa para voar. O **padrão** vem no código. O valor **no
drone** fica salvo na memória da placa e continua lá depois de desligar.

Situação em 31/12/2026. A coluna "No drone" só tem valores lidos da placa nesse dia.

## Mudados no drone

| Parâmetro | No drone | Padrão no GitHub | Motivo |
|---|---|---|---|
| `CTL_YAW_DIR` | **-1** (às 19:52) | -1 | Lado da correção do giro. O padrão era 1, que está errado para os nossos motores: Q1 e Q3 giram no anti-horário, e Q2 e Q4 no horário. |
| `IMU_ACC_BIAS_X` | 0.256238 (às 18:05) | 0 | Calibração de nível, feita com o drone no chão plano |
| `IMU_ACC_BIAS_Y` | 0.319471 (às 18:05) | 0 | Calibração de nível |
| `IMU_ACC_BIAS_Z` | 0.781129 (às 18:05) | 0 | Calibração de nível |

**Atenção:** o programa gravado no drone hoje ainda tem 1 como padrão de `CTL_YAW_DIR`. Enquanto a
versão nova não for gravada, **não restaure os parâmetros de fábrica** pelo painel nem com `preset`.
Se isso acontecer, coloque -1 de novo e refaça a calibração de nível antes de qualquer teste.

## Lidos e iguais ao padrão

| Parâmetro | No drone | Padrão no GitHub |
|---|---|---|
| `IMU_ACC_SCALE_X`, `_Y`, `_Z` | 1, 1, 1 (às 18:05) | 1, 1, 1 |

## Não lidos

A memória de ajustes foi apagada antes da gravação, e nenhuma outra mudança foi registrada. Por isso,
estes **devem** estar no padrão, mas os valores **não foram lidos** do drone.

| Parâmetro | No drone | Padrão no GitHub | Para que serve |
|---|---|---|---|
| `CTL_RATE_R_P`, `CTL_RATE_P_P` | não lido | 0.05 | Ganho P da velocidade de roll e pitch |
| `CTL_RATE_R_I`, `CTL_RATE_P_I` | não lido | 0.2 | Ganho I da velocidade de roll e pitch |
| `CTL_RATE_R_D`, `CTL_RATE_P_D` | não lido | 0.001 | Ganho D da velocidade de roll e pitch |
| `CTL_RATE_R_WU`, `CTL_RATE_P_WU` | não lido | 0.3 | Limite do I |
| `CTL_RATE_R_D_A`, `CTL_RATE_P_D_A` | não lido | 0.2 | Filtro do D |
| `CTL_RATE_Y_P` | não lido | 0.3 | Ganho P da velocidade de yaw |
| `CTL_RATE_Y_I`, `CTL_RATE_Y_D` | não lido | 0 | Ganhos I e D do yaw |
| `CTL_RATE_Y_WU` | não lido | 0.3 | Limite do I do yaw |
| `CTL_RATE_Y_D_A` | não lido | 1 | Filtro do D do yaw |
| `CTL_RATE_R_MAX`, `CTL_RATE_P_MAX`, `CTL_RATE_Y_MAX` | não lido | 6.28319 rad/s (360 graus/s) | Velocidade máxima de giro |
| `CTL_ATT_R_P`, `CTL_ATT_P_P` | não lido | 6 | Ganho do ângulo de roll e pitch |
| `CTL_ATT_Y_P` | não lido | 3 | Ganho para manter o rumo |
| `CTL_ATT_MAX` | não lido | 0.523599 rad (30 graus) | Inclinação máxima |
| `CTL_TRIM_R`, `CTL_TRIM_P` | não lido | 0 | Correção fina de roll e pitch |
| `IMU_MODEL` | não lido | -1 (detecta sozinho) | Modelo do sensor. A placa detectou MPU-6500/9250. |
| `IMU_PIN_SDA`, `IMU_PIN_SCL` | não lido | 21, 22 | Pinos do sensor |
| `IMU_ROT_ROLL`, `IMU_ROT_PITCH`, `IMU_ROT_YAW` | não lido | 0, 0, 1.5708 rad (90 graus) | Posição do sensor na placa |
| `IMU_GYRO_BIAS_A` | não lido | 0.001 | Velocidade com que o drone aprende o zero do giroscópio no chão |
| `EST_ACC_WEIGHT` | não lido | 0.003 | Peso do acelerômetro no chão |
| `EST_LVL_WEIGHT` | não lido | 0.0002 | Força que puxa para o nível em voo |
| `EST_RATES_LPF_A` | não lido | 0.2 | Filtro do giroscópio |
| `MOT_PIN_FL`, `_FR`, `_RL`, `_RR` | não lido | 16, 13, 17, 26 | Pinos dos motores Q3, Q4, Q2 e Q1 |
| `MOT_PWM_FREQ` | não lido | 78000 Hz | Rapidez do liga-desliga que dosa a força (PWM) |
| `MOT_PWM_RES` | não lido | 10 bits | Resolução do PWM |
| `MOT_PWM_STOP`, `MOT_PWM_MIN`, `MOT_PWM_MAX` | não lido | 0, 0, -1 | Limites do PWM |
| `RC_DEADZONE` | não lido | 25 (de 512) | Folga no centro dos analógicos |
| `RC_THR_UP`, `RC_THR_DOWN` | não lido | 0.6, 0.7 por segundo | Rapidez do acelerador |
| `RC_TRIM_STEP` | não lido | 0.5 grau | Passo do trim no controle |
| `SF_RC_LOSS_TIME` | não lido | 1 s | Tempo sem controle até começar a descer |
| `SF_DESCEND_TIME` | não lido | 10 s | Tempo de descida, saindo da força máxima |
| `SF_DISARM_TILT` | não lido | 2.0944 rad (120 graus) | Inclinação que desarma sozinha |
| `WEB_ENABLE` | não lido | 1 | Liga o painel web |

## Zero do giroscópio

O zero do giroscópio não é um parâmetro salvo. O drone aprende de novo cada vez que liga, e por isso
precisa ficar **parado** até a luz do controle ficar azul. As leituras do dia estão em
[leituras_sensor.csv](registros/2026-12-31/leituras_sensor.csv).

## Como ler e mudar

- **Ler:** no painel (`http://192.168.4.1`, na rede `drORT-Voo`), na lista de parâmetros. Em amarelo
  fica o que está diferente do padrão.
- **Mudar:** só com o drone desarmado. Mude uma coisa por vez e anote aqui a data, o valor antigo, o
  novo e o motivo.
- **Não mexa nos ganhos (P, I e D)** antes de os passos 4 a 7 do [plano](PLANO_DE_TESTES.md) passarem.

## Histórico de mudanças

| Data | Parâmetro | Antes | Depois | Onde | Motivo |
|---|---|---|---|---|---|
| 31/12/2026 | `CTL_YAW_DIR` | 1 | -1 | No drone, pelo painel | Os motores giram ao contrário do que o Flix espera |
| 31/12/2026 | `IMU_ACC_BIAS_X`, `_Y`, `_Z` | 0, 0, 0 | 0.256238, 0.319471, 0.781129 | No drone, pelo painel | Calibração de nível |
| 31/12/2026 | `CTL_YAW_DIR` | 1 | -1 | No padrão do código | Para restaurar os padrões não trazer o erro de volta. **Ainda não gravado no drone.** |
