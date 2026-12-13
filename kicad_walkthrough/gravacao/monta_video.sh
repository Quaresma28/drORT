#!/usr/bin/env bash
# Junta os tres trechos gravados (esquematico -> PCB -> 3D) num MP4 1080p60
# com transicoes curtas, cortando as esperas de carregamento.
# uso: bash monta_video.sh <pasta_da_gravacao> <saida.mp4>
set -euo pipefail
D=${1:?pasta}; OUT=${2:?saida.mp4}
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
d1=$(dur "$D/1_esquematico.mkv"); d2=$(dur "$D/2_placa.mkv")
X=0.45                                    # duracao de cada transicao (s)
# o fim de cada trecho e o momento em que a proxima janela e chamada: corta 0.3 s
o1=$(python3 -c "print(round($d1-0.3-$X,3))")
o2=$(python3 -c "print(round($o1+$d2-0.3-$X,3))")
ffmpeg -y -v error -stats \
  -i "$D/1_esquematico.mkv" -i "$D/2_placa.mkv" -i "$D/3_3d.mkv" \
  -filter_complex "\
[0:v]settb=1/60,setpts=PTS-STARTPTS,trim=0:$(python3 -c "print($d1-0.3)")[a];\
[1:v]settb=1/60,setpts=PTS-STARTPTS,trim=0:$(python3 -c "print($d2-0.3)")[b];\
[2:v]settb=1/60,setpts=PTS-STARTPTS[c];\
[a][b]xfade=transition=fade:duration=$X:offset=$o1[ab];\
[ab][c]xfade=transition=fade:duration=$X:offset=$o2,fade=t=in:d=0.5,format=yuv420p[v]" \
  -map "[v]" -r 60 -c:v libx264 -preset slow -crf 16 -movflags +faststart "$OUT"
echo "ok: $OUT ($(dur "$OUT") s)"
