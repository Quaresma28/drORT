# Medições de 31/12/2026

Tudo aqui foi medido no drone nesse dia. A história completa está no [diário](../../DIARIO.md).

| Arquivo | O que é |
|---|---|
| [gravacao.txt](gravacao.txt) | O que o programa de gravação respondeu. As quatro linhas "Hash of data verified" mostram que o conteúdo chegou certo. O endereço MAC da placa foi retirado. |
| [leituras_sensor.csv](leituras_sensor.csv) | Zero do giroscópio, calibração de nível, temperatura e ângulos, lidos pelo cabo com o drone parado. Campo vazio quer dizer "não lido". |
| [giro_yaw.csv](giro_yaw.csv) | Leitura do giro enquanto o drone era girado na mesa duas vezes, no sentido anti-horário, às 18:30. Os dois picos positivos mostram que o sentido está certo. |
| [motores_som_20pct.csv](motores_som_20pct.csv) | Comparação dos quatro motores a 20% de força, feita pelo som das hélices. |
| [rede_drone.csv](rede_drone.csv) | Há quanto tempo a rede `drORT-Voo` estava no ar, visto pelo PC. Serve para descobrir reinícios da placa. |

## Como ler

**giro_yaw.csv**

- `ms`: tempo desde o começo da gravação, em milésimos de segundo.
- `giro_z_corrigido_rad_s`: velocidade do giro já sem o zero do sensor. Positivo é anti-horário.
- `giro_z_bruto_rad_s`: a mesma leitura antes da correção.
- `placa_ligada_s`: há quantos segundos a placa estava ligada.

**motores_som_20pct.csv**

- O tom da hélice, em Hz, sobe junto com a rotação. Por isso, serve para comparar os motores.
- O volume **não** serve para comparar, porque depende da distância até o microfone.
- Foi uma sequência só, na ordem Q3, Q4, Q1 e Q2.

**rede_drone.csv**

- Se `inicio_calculado` fica igual, a placa não reiniciou. Diferenças de até 10 segundos são atraso
  da leitura.
- "nao" em `vista` quer dizer que o PC não viu a rede naquela busca. Isso acontece mesmo com o drone
  ligado.
- A rede começou às 20:00:13 sem ninguém mexer no drone. Das 20:19:47 às 20:30:14, foram 628 segundos
  sem reiniciar.
- As linhas das 20:11:39 e das 20:40:36 são leituras isoladas e podem ser antigas. Não tire conclusão
  delas.

## O que não está aqui

- **Cópia do que estava no drone antes da gravação:** existe, é de 31/12/2026 e fica só no PC, porque
  pode conter a senha do Wi-Fi.
- **Áudio dos motores e vídeo de 22/12/2026:** ficam só no PC.
- **CSV de voo:** não existe, porque ainda não houve voo com esta versão.
- **Giroscópio com os motores ligados, força dos motores e tensão da bateria:** não medidos.
