# drORT

Projeto final do curso técnico de Eletrônica: um quadricóptero pequeno, com placa própria, que
usa um ESP32 para ler o sensor de movimento, receber os comandos de um controle de PS4 e
controlar quatro motores.

## Situação em 31/12/2026

- **O drone ainda não está estável.** O programa atual foi gravado e conferido na bancada, mas
  **ainda não voou**.
- Dos 9 passos até o primeiro voo, **3 estão feitos**. Os passos 4 a 7 precisam da gimbal (o
  suporte giratório de teste).
- **Problema já corrigido:** o drone reagia ao giro para o lado errado (`CTL_YAW_DIR`).
- **Principal suspeita em aberto:** o zero do giroscópio mudar com os motores ligados. Ainda é
  hipótese.
- **Próximo passo:** o passo 4 do [plano de testes](firmware/PLANO_DE_TESTES.md).

## Documentos

| Documento | Para que serve |
|---|---|
| [firmware/README.md](firmware/README.md) | Situação do programa, versão gravada no drone e causas investigadas |
| [firmware/PLANO_DE_TESTES.md](firmware/PLANO_DE_TESTES.md) | Os 9 passos até o primeiro voo, com espaço para anotar |
| [firmware/DIARIO.md](firmware/DIARIO.md) | O que foi feito em cada dia |
| [firmware/PARAMETROS.md](firmware/PARAMETROS.md) | Ajustes do drone, ao lado do padrão do código |
| [firmware/registros/](firmware/registros/) | Medições guardadas por data |
| [firmware/drORT_voo/LEIA-ME.txt](firmware/drORT_voo/LEIA-ME.txt) | Como compilar, pilotar e usar o painel |

## Pastas

| Pasta | O que tem |
|---|---|
| [firmware/](firmware/) | Programas do drone, ferramentas e documentos de teste |
| [cena1/](cena1/) | Vídeo 3D: da placa vazia ao drone montado. Também guarda o projeto da placa em [cena1/kicad/](cena1/kicad/) |
| [cena2/](cena2/) | Vídeo 3D: o que são roll e pitch, e como o drone corrige cada um |
| [cena3/](cena3/) | Vídeo 3D: a gimbal de teste. Também guarda as peças da gimbal em [cena3/cad/](cena3/cad/) |
| [cena4/](cena4/) | Vídeo 3D: ajuste de Kp, Ki e Kd |
| [esquematico/](esquematico/) | Vídeo 3D do esquemático |
| [kicad_walkthrough/](kicad_walkthrough/) | Vídeo do projeto no KiCad |
| [painel/](painel/) | Vídeo do painel web |

## Segurança

- Com hélices, não armar o drone na mão. Teste armado só na gimbal ou sem hélices.
- Bateria desconectada sempre que o cabo USB estiver ligado.
- As senhas de Wi-Fi ficam no `WifiConfig.h`, que não vai para o GitHub.

## Créditos

O programa de voo é adaptado do [Flix](https://github.com/okalachev/flix), de Oleg Kalachev.
