import { NodeIO } from '@gltf-transform/core';
const doc = await new NodeIO().read(process.argv[2]);
for (const n of doc.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m) continue;
  let v=0, ymin=1e9,ymax=-1e9; const mats=new Set();
  for (const p of m.listPrimitives()) { const pos=p.getAttribute('POSITION'); v+=pos.getCount(); ymin=Math.min(ymin,pos.getMin([])[1]); ymax=Math.max(ymax,pos.getMax([])[1]); const mt=p.getMaterial(); mats.add(mt.getName()+':'+mt.getBaseColorFactor().map(x=>x.toFixed(2)).join(',')+' met'+mt.getMetallicFactor()+' rgh'+mt.getRoughnessFactor()); }
  console.log(n.getName(), m.listPrimitives().length+'prims', v+'v', 'y', (ymin*1000).toFixed(4), (ymax*1000).toFixed(4), [...mats].join(' | '));
}
