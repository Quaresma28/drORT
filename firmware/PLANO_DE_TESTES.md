# Plano de testes até o primeiro voo

Situação em 31/12/2026: passos 1 a 3 feitos, **passos 4 a 9 faltam**.

Só passe para o próximo quando o atual der certo. Se um passo falhar, pare nele, anote e mude uma
coisa só antes de repetir.

| Passo | O que é | Situação |
|---|---|---|
| 1 | Bateria e conector | FEITO |
| 2 | Placa ligada 10 minutos | FEITO |
| 3 | Motores a 20% | FEITO |
| 4 | Folga das hélices na gimbal | FALTA |
| 5 | Paradas de emergência | FALTA |
| 6 | Correção para o lado certo | FALTA |
| 7 | Giroscópio com motores ligados | FALTA |
| 8 | Preparar o voo | FALTA |
| 9 | Primeiro voo | FALTA |

## Regras de segurança

- Com hélices e desarmado: um motor por vez, até 20% de força, drone bem preso e ninguém perto.
- Armado (depois de apertar X): só na gimbal ou sem hélices. **Nunca na mão com hélices.**
- Bateria desconectada sempre que o USB estiver ligado e sempre que for mexer no drone.
- Círculo desarma na hora. Só aproxime a mão com as hélices totalmente paradas.
- Não ajuste o PID antes de os passos 4 a 7 passarem.
- Se a placa reiniciar em qualquer passo, não voe. Sem desligar, digite `sys` no "Console do Flix",
  no fim do painel, e anote o número de "Reset reason" (motivo do reinício).

---

## Em casa, sem voar

### Passo 1. Bateria e conector: FEITO em 31/12/2026

- **Como fazer:** carregar a bateria por completo e olhar o conector.
- **Resultado esperado:** bateria cheia e conector firme.
- **Para passar:** encaixa sem folga e sem fio solto.
- **Se der errado:** não use bateria estufada, quente ou com fio solto. Troque ou conserte antes.
- **Anotação:** bateria carregada. Tensão: não medida. Conector: nenhum problema relatado.

Recarregue antes de cada dia de teste.

### Passo 2. Placa ligada por 10 minutos: FEITO em 31/12/2026

- **Como fazer:** ligar o drone só na bateria e deixar parado, sem armar.
- **Resultado esperado:** a rede `drORT-Voo` fica no ar o tempo todo.
- **Para passar:** 10 minutos sem reiniciar.
- **Se der errado:** conferir o conector e a bateria. Depois, conferir os capacitores da placa.
- **Anotação:** 628 segundos sem reiniciar, das 20:19:47 às 20:30:14, com os motores parados.

### Passo 3. Motores a 20%: FEITO em 31/12/2026

- **Como fazer:** com o drone preso na mesa e desarmado, girar um motor por vez pelo painel e gravar
  o som.
- **Resultado esperado:** quatro sons parecidos.
- **Para passar:** nenhum motor mais de 10% mais lento que a média.
- **Se der errado:** conferir a hélice, depois o motor, depois o MOSFET daquele braço.
- **Anotação:** Q3 -1,6%, Q4 +0,4%, Q1 -4,0%, Q2 +5,2% em relação à média. Uma sequência só.

---

## Com o drone em pé na gimbal

O programa atual desarma se o drone inclinar mais de 120 graus. Por isso, ele precisa começar em pé.

### Passo 4. Folga das hélices: FALTA

- **Antes:** o suporte da gimbal foi desenhado para prender a **caixa da bateria**, e hoje a bateria
  está no velcro. Leve a caixa impressa ou confirme outro jeito firme de prender o drone.
- **Como fazer:** com a bateria **desconectada**, prender o drone em pé. Girar cada hélice com o dedo
  e mover os anéis com a mão, em todas as posições.
- **Resultado esperado:** as hélices giram livres.
- **Para passar:** nada encosta e sobram pelo menos 5 mm em qualquer posição.
- **Se der errado:** não ligue os motores na gimbal. Será preciso mudar a gimbal ou fazer os passos 5
  e 6 sem hélices.
- **Atenção:** a gimbal foi desenhada para hélice de 55 mm, e as do drone têm 74 mm. Pela conta do
  desenho, a ponta pode encostar no anel.

| Data | Menor folga (mm) | Encostou em algo? | Passou? |
|---|---|---|---|
| | | | |

### Passo 5. Paradas de emergência: FALTA

- **Como fazer:** drone preso, ninguém com a mão perto.
  1. Ligar o drone parado, conectar o controle e esperar a luz ficar **azul**.
  2. Apertar X. Os motores giram devagar. Apertar **Círculo**.
  3. Armar de novo, subir o acelerador até uns 15% a 20% e **desligar o controle**.
- **Resultado esperado:** com Círculo, os motores param na hora. Sem o controle, depois de 1 segundo a
  força começa a diminuir aos poucos, até o drone desarmar sozinho. Pelo código, saindo de 15% a 20%
  de força, isso leva cerca de 3 segundos no total.
- **Para passar:** as duas paradas funcionam, 3 vezes cada.
- **Se der errado:** desconecte a bateria quando for seguro e não siga para o passo 6.

| Data | Círculo parou na hora? (3x) | Sem controle, desarmou? (3x) | Tempo até parar (s) | Passou? |
|---|---|---|---|---|
| | | | | |

### Passo 6. Correção para o lado certo: FALTA

- **Como fazer:** um eixo livre por vez, acelerador de 15% a 20%. Abaixo de 10%, a correção fica
  desligada. Incline com um bastão, nunca com a mão, e olhe os motores no painel.
- **Resultado esperado:**

| O que o drone faz | Motores que devem acelerar |
|---|---|
| Lado direito desce | Q4 e Q1 |
| Lado esquerdo desce | Q3 e Q2 |
| Nariz desce | Q3 e Q4 |
| Nariz sobe | Q2 e Q1 |
| Gira anti-horário, visto de cima | Q3 e Q1 |
| Gira horário, visto de cima | Q4 e Q2 |

- **Para passar:** os seis casos aceleram os motores certos, e o drone tenta voltar.
- **Se der errado:** desarme e **não voe**. Se só o giro estiver errado, confira se `CTL_YAW_DIR` está
  em -1. Anote qual caso falhou.

| Data | Direita | Esquerda | Nariz desce | Nariz sobe | Anti-horário | Horário | Passou? |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

### Passo 7. Giroscópio com os motores ligados: FALTA

- **Como fazer:** travar os anéis da gimbal. Deixar o drone parado por 10 segundos. Apertar X, **não
  tocar no acelerador** e anotar roll, pitch e yaw no começo e depois de 20 segundos. Desarmar com
  Círculo.
- **Resultado esperado:** os ângulos quase não mudam.
- **Para passar:** roll e pitch mudam no máximo 3 graus em 20 segundos, 3 vezes seguidas.
- **Se der errado:** os motores atrapalham o sensor, e a principal suspeita fica mais forte. Não voe.
  Anote os números: uma mudança de 20 graus em 20 segundos é um erro de 1 grau/s.

| Data | Roll início / fim | Pitch início / fim | Yaw início / fim | Passou? |
|---|---|---|---|---|
| | | | | |
| | | | | |
| | | | | |

---

## Primeiro voo

### Passo 8. Preparar: FALTA

- **Como fazer:** conferir a lista no local do voo.
- **Resultado esperado:** todos os itens marcados.
- **Para passar:** todos os itens marcados.
- **Se der errado:** não voe até resolver o item que faltou.

- [ ] Passos 4 a 7 aprovados
- [ ] Bateria cheia e conector firme
- [ ] Hélices firmes e sem trinca
- [ ] Chão plano, espaço livre e ninguém perto
- [ ] No painel: roll e pitch perto de 0 e `CTL_YAW_DIR` em -1
- [ ] Drone imóvel até a luz do controle ficar azul
- [ ] Alguém filmando de longe

### Passo 9. Primeiro voo: FALTA

- **Como fazer:** apertar X, subir devagar até uns 50 cm, ficar de 3 a 5 segundos, descer e apertar
  Círculo. Se inclinar muito ou girar sozinho, Círculo na hora.
- **Resultado esperado:** sobe reto, fica no ar sem tombar e pousa em pé. Ele pode escorregar para os
  lados, porque não mede a posição.
- **Para passar:** 3 voos curtos sem tombar e sem girar sozinho.
- **Se der errado:** não repita logo em seguida. Guarde o vídeo e os dados, e anote para que lado foi.
- **Depois de cada voo:** baixe o CSV no painel, em "Último voo", **antes de desligar**. Hoje, a placa
  guarda só os últimos 3 segundos.

| Data | Voo | Tempo no ar (s) | Para que lado foi | Girou sozinho? | CSV salvo? | Passou? |
|---|---|---|---|---|---|---|
| | 1 | | | | | |
| | 2 | | | | | |
| | 3 | | | | | |

## Depois do primeiro voo

A meta de "estável" é pairar 30 segundos com os analógicos soltos, com roll e pitch a até 5 graus do
alvo e sem girar sozinho, em 3 voos seguidos.
