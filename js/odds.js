// Exact classic-dice odds. odds(a, d): attack until one side is spent, with `a` armies on the attacking
// territory (one stays home) against `d` defenders. Returns { win, loss } = chance to take it, average armies lost.
const P1 = {}; // single roll: P1[ad][dd] = [[attLoss, defLoss, prob], ...]
for (let ad = 1; ad <= 3; ad++) { P1[ad] = {}; for (let dd = 1; dd <= 2; dd++) {
  const c = new Map(), n = 6 ** (ad + dd);
  for (let i = 0; i < n; i++) { const r = []; let x = i; for (let k = 0; k < ad + dd; k++) { r.push(x % 6); x = x / 6 | 0; }
    const A = r.slice(0, ad).sort((p, q) => q - p), B = r.slice(ad).sort((p, q) => q - p); let la = 0, ld = 0;
    for (let k = 0; k < Math.min(ad, dd); k++) A[k] > B[k] ? ld++ : la++;
    const key = la * 10 + ld; c.set(key, (c.get(key) || 0) + 1); }
  P1[ad][dd] = [...c].map(([k, v]) => [k / 10 | 0, k % 10, v / n]); } }
const MAX = 160, win = [], loss = [];
for (let a = 0; a <= MAX; a++) { win.push(new Float64Array(MAX + 1)); loss.push(new Float64Array(MAX + 1)); }
for (let a = 0; a <= MAX; a++) for (let d = 0; d <= MAX; d++) { // a = armies free to fight
  if (!d) { win[a][d] = 1; continue; } if (!a) continue;
  for (const [la, ld, p] of P1[Math.min(3, a)][Math.min(2, d)]) { win[a][d] += p * win[a - la][d - ld]; loss[a][d] += p * (la + loss[a - la][d - ld]); }
}
export function odds(a, d) {
  let f = a - 1; if (f < 1) return { win: 0, loss: 0 };
  const m = Math.max(f, d); if (m > MAX) { const k = MAX / m, o = odds(Math.max(2, Math.round(f * k) + 1), Math.max(1, Math.round(d * k))); return { win: o.win, loss: o.loss / k }; }
  return { win: win[f][d], loss: loss[f][d] };
}
