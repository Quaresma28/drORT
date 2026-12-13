// Dados "ao vivo" do painel no walkthrough: o drone na gimbal, estabilizado, com pequenas oscilacoes.
// Tudo e funcao de t, para o video sair igual em qualquer maquina. Valores ilustrativos.
export const FIELD = {   // linha "Roll" da tabela de ganhos
  ka: [654, 94, 706, 108], kr: [712, 94, 761, 108], ki: [766, 94, 815, 108], kd: [821, 94, 870, 108],
};
export const BTN = { apply: [739, 188, 873, 207], ret: [308, 172, 441, 191] };
export const DEFAULT = { ka: 0.8, kr: 1, ki: 0, kd: 0 };
export const f32 = (s) => { const v = Math.fround(+s); return Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(9))); };

// ruido suave e deterministico (soma de senos)
export const wob = (t, seed = 0) =>
  0.55 * Math.sin(1.7 * t + seed * 2.1) + 0.3 * Math.sin(3.9 * t + seed * 4.7) + 0.15 * Math.sin(7.3 * t + seed * 1.3);

export function physAt(t) {
  const th = 1.1 * Math.sin(0.63 * t) + 0.45 * Math.sin(1.71 * t + 1) + 0.18 * Math.sin(4.3 * t + 2);
  const w = 1.1 * 0.63 * Math.cos(0.63 * t) + 0.45 * 1.71 * Math.cos(1.71 * t + 1) + 0.18 * 4.3 * Math.cos(4.3 * t + 2);
  const wt = -4 * 0.8 * th;
  const m = Math.max(-40, Math.min(40, 1.0 * (wt - w) * 1.6));
  return { th, w, wt, m, k: 0 };
}
