# Diário do firmware

Um registro por data, do mais novo para o mais antigo.

Como ler os textos:

- **TESTADO NO DRONE:** foi feito ou medido no drone de verdade.
- **FEITO MAS NÃO TESTADO:** está pronto, mas ainda não foi conferido no drone.
- **HIPÓTESE:** uma explicação possível, sem prova.
- **NÃO SEI:** falta o dado.

## 31/12/2026

Os horários são do PC. As medições estão em [registros/2026-12-31](registros/2026-12-31/).

### TESTADO NO DRONE

**Gravação**

- Antes de hoje, o drone tinha a primeira versão deste programa, a drORT-Flix, sem Wi-Fi.
- Foi feita uma cópia do que estava no drone. Ela existe, é de 31/12/2026 e fica fora do GitHub,
  porque pode conter a senha do Wi-Fi.
- A memória de ajustes estava cheia de registros antigos (`drort-bench`). Por isso, a versão
  anterior não tinha espaço para salvar a calibração. Essa memória foi apagada.
- Às 17:29, foi gravado o arquivo único `drORT_voo_unico`, igual ao do commit `07c62f7`. No PC, ele
  estava com o nome `drORT_voo_unico00`. O programa de gravação conferiu tudo: "Hash of data
  verified".
- O painel abriu pela rede do próprio drone, a `drORT-Voo`.

**Correção do yaw (giro do drone)**

- Sentido dos motores, visto de cima: Q1 e Q3 anti-horário, Q2 e Q4 horário.
- Isso é o contrário do que o código esperava. `CTL_YAW_DIR` passou de 1 para -1 pelo painel e
  continuou em -1 depois de religar.

**Calibração e sensor**

- Nível calibrado. Às 18:05, com o drone parado: roll perto de 0,3 grau e pitch perto de -0,3.
  Às 19:52: 0,4 e -0,4.
- Direção das leituras certa: lado direito para baixo dá roll positivo, e nariz para baixo dá pitch
  positivo. Dois giros anti-horários de cerca de 90 graus foram lidos como anti-horários.
- O sensor é da família MPU-6500, sem erros de comunicação e com o ciclo em 1000 Hz.
- O zero do giroscópio no eixo Y do sensor variou de 15,6 a 17,4 graus/s em cinco leituras do dia,
  com os motores desligados.
- Às 18:32, a placa ficou mais de 2 minutos sendo balançada e tocada, pela USB, sem reiniciar.

**Peso, bateria e placa**

- Peso com bateria: 88 g. A bateria está presa com velcro e centralizada.
- A bateria foi carregada. Depois disso, a placa ficou ligada das 20:19:47 até pelo menos 20:30:14
  sem reiniciar: 628 segundos, com os motores parados.

**Motores**

- Cada botão do painel gira o motor certo.
- Teste a 20% de força, um motor por vez, medido pelo som:

| Motor | Velocidade em relação à média |
|---|---|
| Q3, frente esquerda | 1,6% mais lento |
| Q4, frente direita | 0,4% mais rápido |
| Q1, trás direita | 4,0% mais lento |
| Q2, trás esquerda | 5,2% mais rápido |

- Nenhum motor está fraco a 20%. O teste foi feito uma vez só, e a força de voo não foi testada.

**Reinícios da placa**

| Hora | O que se sabe | Explicações possíveis (HIPÓTESE) |
|---|---|---|
| 18:26 | Ligada na USB. O Windows não registrou o cabo saindo. Depois, a placa informou o motivo 1, que é "ligou pela energia ou pelo reset". | Cabo ruim (depois, ele não carregou uma lanterna e outro cabo carregou), botão de reset apertado sem querer ou a Arduino IDE abrindo a conexão |
| 20:00 | Sem USB, com a bateria ainda não carregada. A rede do drone começou de novo às 20:00:13, e ninguém tinha mexido nele. | Bateria fraca ou mau contato no conector |

O reinício das 20:00 foi concluído pelo tempo da rede Wi-Fi, medido pelo PC. A placa não confirmou o
motivo. Na hora, o dono achou que era o celular que não mostrava a rede, e isso também pode ter
acontecido.

### FEITO MAS NÃO TESTADO

- No código, o padrão de `CTL_YAW_DIR` mudou de 1 para -1. Antes, restaurar os parâmetros de fábrica
  traria o erro de volta. **Essa versão ainda não foi gravada no drone.**
- A versão nova compilou sem erros no PC, tanto a pasta `drORT_voo/` quanto o arquivo único: 1.248.809
  bytes, 95% do espaço para o programa.
- O painel e o `LEIA-ME.txt` agora explicam -1 como o valor certo para o drORT.
- `merge.py` e `mkpage.py` agora geram arquivos iguais no Windows e no Linux.

### HIPÓTESE

- **Principal suspeita:** o zero do giroscópio muda com os motores ligados. Em voo, o programa quase
  não corrige esse erro. O passo 7 do [plano](PLANO_DE_TESTES.md) serve para medir isso.
- Numa simulação no PC, com peso real e força dos motores estimada, um erro de 0,17 grau/s levou a
  4,5 graus de inclinação em 30 segundos, e um erro de 2 graus/s derrubou o drone em 19 segundos.
  Simulação não prova o que acontece no drone.

### NÃO SEI

- Se o drone corrige roll, pitch e yaw para o lado certo com os motores armados.
- Quanto o giroscópio muda com os motores ligados: não medido.
- Força máxima dos motores: não medida. Tensão da bateria cheia: não medida.
- Marca do MOSFET e valor real dos capacitores que estão na placa.

## 29/12/2026

- O firmware entrou no GitHub e a pasta `drORT_flix` passou a se chamar `drORT_voo`.
- Até essa data, a primeira versão do `drORT_voo`, sem painel, tinha voado e saído para o lado
  direito, quase tombando, segundo o dono. A data desse voo não foi registrada.

## 23/12/2026

- Versão do firmware próprio guardada em `drORT_painel_web/`. O dono relatou que não conseguia
  estabilizar nem controlar bem.

## 22/12/2026

Vídeo de um voo curto sobre a cama. A data vem do nome do arquivo.

- **O que o vídeo mostra:** o drone decola em cerca de 2,5 segundos, voa uns 3 segundos, gira cerca
  de 135 graus no sentido horário, vai para um lado e volta, e pousa em pé. Não treme nem tomba.
  Pela imagem, a inclinação chega a uns 7 a 10 graus.
- **HIPÓTESE:** o programa desse voo era o firmware próprio, por causa da data.
- **NÃO SEI:** se o piloto estava mexendo nos analógicos. Por isso, o giro não prova um defeito.

O vídeo não está no GitHub.

## 21/12/2026

- Versão 2.9.3 do firmware próprio, guardada em `antigo_v2.9.3/`. As mudanças estão em
  [MUDANCAS.txt](antigo_v2.9.3/drORT_painel_web/MUDANCAS.txt).

## 09/12/2026

- Ensaio na gimbal com o firmware próprio, segundo os slides da pré-banca: depois de um desvio, o
  protótipo voltou para perto da posição inicial. Não há números guardados desse ensaio.
- A foto mostra o drone de cabeça para baixo. O texto da [cena 3](../cena3/README.md) indica que essa
  era a posição de partida do ensaio.
