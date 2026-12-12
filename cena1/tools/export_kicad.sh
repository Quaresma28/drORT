#!/usr/bin/env bash
# Exporta a placa nua e cada componente do Drone.kicad_pcb como GLB separado.
# Uso: tools/export_kicad.sh            (usa kicad-cli local, se existir; senao a imagem docker kicad/kicad:10.0)
# Origem = centro do contorno da placa (Edge.Cuts): 203.534 x 74.535 mm. Unidade do GLB: metro, Y para cima.
set -euo pipefail
cd "$(dirname "$0")/.."
ORIGIN=203.534x74.535mm
OUT=public/models
mkdir -p "$OUT"
REFS="C1 C2 C3 FB1 R1 R2 R3 R4 Q1 Q2 Q3 Q4 J5"   # componentes do arquivo que tem modelo 3D da biblioteca KiCad
run() {
  if command -v kicad-cli >/dev/null; then (cd kicad && KICAD10_3DMODEL_DIR="$PWD/3dmodels" kicad-cli "$@");
  else docker run --rm -v "$PWD/kicad:/w" -v "$PWD/$OUT:/out" -w /w --user "$(id -u):$(id -g)" kicad/kicad:10.0 kicad-cli "$@"; fi
}
if command -v kicad-cli >/dev/null; then O=../$OUT; M="$PWD/kicad/3dmodels"; else O=/out; M=/w/3dmodels; fi
run pcb export glb -f -o $O/board.glb --user-origin $ORIGIN -D KICAD10_3DMODEL_DIR=$M \
    --no-components --include-tracks --include-pads --include-zones --include-silkscreen --include-soldermask Drone.kicad_pcb
for r in $REFS; do
  run pcb export glb -f -o $O/comp_$r.glb --user-origin $ORIGIN -D KICAD10_3DMODEL_DIR=$M \
      --no-board-body --component-filter $r Drone.kicad_pcb
done
ls -la "$OUT"
