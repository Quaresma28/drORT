import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
const walk = (n, d) => {
  const m = n.getMesh();
  let info = '';
  if (m) {
    for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION'); const mat = p.getMaterial();
      info += ` [${pos.getCount()}v mat=${mat?.getName()} col=${mat?.getBaseColorFactor().map(v=>v.toFixed(2))} min=${pos.getMinNormalized? '':''}${pos.getMin([]).map(v=>v.toFixed(4))} max=${pos.getMax([]).map(v=>v.toFixed(4))}]`;
    }
  }
  console.log(' '.repeat(d) + n.getName() + ' t=' + n.getTranslation().map(v=>v.toFixed(4)) + ' r=' + n.getRotation().map(v=>v.toFixed(3)) + ' s=' + n.getScale() + info);
  n.listChildren().forEach(c => walk(c, d + 1));
};
root.listScenes().forEach(s => s.listChildren().forEach(n => walk(n, 0)));
