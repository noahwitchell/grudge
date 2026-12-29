// Rivals. step(S) makes one move for whoever's turn it is and returns what happened, so the table can show it.
import { T, REG } from './world.js';
import { odds } from './odds.js';
import * as G from './sim.js';
// need: win chance wanted. push: how greedy past the first card. region: pull toward finishing regions. hate: grudge weight.
// kill: pull toward finishing players off. wall: how much of the reinforcements go to defense.
const K = {
  grudge: { need: .60, push: 1.0, region: 1.0, hate: 1.0, kill: 1.0, wall: .25 },
  turtle: { need: .72, push: .35, region: 1.5, hate: .3, kill: .7, wall: .6 },
  vulture: { need: .66, push: 1.0, region: .8, hate: .25, kill: 2.2, wall: .15, weak: 1 },
  snake: { need: .66, push: .9, region: 1.2, hate: .4, kill: 1.2, wall: .3 },
  you: { need: .64, push: 1.0, region: 1.2, hate: .3, kill: 1.3, wall: .3 }, // only for headless tests
};
const kind = p => K[G.PEOPLE[p].kind || 'you'];
const foes = (S, t) => T[t].n.filter(n => S.owner[n] !== S.owner[t]);
const threat = (S, t) => foes(S, t).reduce((a, n) => a + (G.truceWith(S, S.owner[t], S.owner[n]) && S.truce.left > 1 ? 0 : Math.max(0, S.armies[n] - 1)), 0);

// Walk outward from `a` with `army`, taking targets while the numbers allow. Returns the order and what is left.
function sweep(S, a, army, set) {
  const left = new Set(set), path = []; let at = a, n = army;
  while (left.size) {
    let next = -1, bs = -1; T[at].n.forEach(x => { if (left.has(x)) { const onward = T[x].n.filter(y => left.has(y)).length, s = 10 - onward * 2 - S.armies[x] * .1; if (s > bs) { bs = s; next = x; } } });
    if (next < 0) break; n -= S.armies[next] * .9 + 1.2; if (n < 1.5) break; path.push(next); left.delete(next); at = next;
  }
  return { path, left: left.size, n };
}
function makePlan(S, p, extra) { // the one big thing to try this turn
  const k = kind(p), own = G.mine(S, p), goals = [];
  REG.forEach((r, i) => { const h = G.holder(S, i), need = r.t.filter(t => S.owner[t] !== p);
    if (need.length && need.length <= 5) goals.push({ set: need, v: r.bonus * 2.2 * k.region * (.5 + (r.t.length - need.length) / r.t.length), why: 'region', r: i });
    if (h >= 0 && h !== p) r.t.forEach(t => { if (T[t].n.some(n => S.owner[n] === p)) goals.push({ set: [t], v: r.bonus * 1.3 + S.p[p].grudge[h] * k.hate * .3, why: 'break', r: i }); }); });
  for (let q = 0; q < G.NP; q++) if (q !== p && S.p[q].alive) { const l = G.mine(S, q); if (l.length <= 6) goals.push({ set: l, v: (3 + S.p[q].cards.length * 2.2 + S.p[p].grudge[q] * k.hate * .25) * k.kill, why: 'kill', q }); }
  let best = null, bs = 1.2;
  for (const g of goals) { if (g.set.some(t => shy(S, p, t))) continue;
    for (const a of own) { if (!T[a].n.some(n => g.set.includes(n))) continue; const w = sweep(S, a, S.armies[a] + extra, g.set); if (w.left) continue;
      const s = g.v * Math.min(1, .55 + w.n * .06) - g.set.length * .35; if (s > bs) { bs = s; best = { from: a, set: g.set, path: w.path, why: g.why, r: g.r, q: g.q }; } } }
  return best;
}
const shy = (S, p, t) => G.truceWith(S, p, S.owner[t]);
const YOU = G.YOU;
function value(S, p, a, b) {
  const k = kind(p), q = S.owner[b], n = S.armies[a], d = S.armies[b], o = odds(n, d).win, pl = S.plan; let v = S.took ? -1.2 + k.push : 3.2, need = k.need;
  if (pl && pl.set.includes(b)) { v += 3; need -= .12; }
  const r = T[b].r, own = REG[r].t.filter(t => S.owner[t] === p).length; if (own === REG[r].t.length - 1) { v += REG[r].bonus * k.region; need -= .08; } else v += own / REG[r].t.length * k.region;
  if (G.holder(S, r) === q) { v += REG[r].bonus * .8; need -= .08; }
  const ql = G.mine(S, q).length; if (ql === 1) { v += (3 + S.p[q].cards.length * 2) * k.kill; need -= .15; }
  v += Math.min(4, S.p[p].grudge[q] * .35) * k.hate; if (k.weak) v += (ql <= 4 ? 1.2 : 0) + (d === 1 ? .6 : 0);
  if (G.mine(S, q).length > T.length * .4) v += 1.5; // everyone leans on a runaway leader
  v -= d * .12; const rest = n - 1 - odds(n, d).loss; if (rest < 2 && S.took) v -= 1.5;
  // don't strip a region gate
  const hr = T[a].r; if (G.holder(S, hr) === p && foes(S, a).length > 1 && rest < threat(S, a) * .5) v -= 2;
  return o < need || shy(S, p, b) ? -9 : v + (o - need) * 2;
}
function bestAttack(S, p) { let b = null, bs = 0; G.mine(S, p).forEach(a => { if (S.armies[a] > 1) T[a].n.forEach(t => { if (S.owner[t] !== p) { const v = value(S, p, a, t); if (v > bs) { bs = v; b = [a, t]; } } }); }); return b; }
function weakGate(S, p) { let b = -1, bs = -1e9; G.mine(S, p).forEach(t => { const f = foes(S, t); if (!f.length) return; const r = T[t].r, own = REG[r].t.filter(x => S.owner[x] === p).length / REG[r].t.length;
  const s = threat(S, t) - S.armies[t] * 1.1 + own * 6 + (own === 1 ? REG[r].bonus * 1.5 : 0); if (s > bs) { bs = s; b = t; } }); return b; }

export function step(S) {
  const p = S.turn, k = kind(p);
  if (S.over) return { e: 'over' };
  if (S.move) { const { from, to } = S.move, free = S.armies[from] - 1, f = foes(S, from).length, t = foes(S, to).length, chase = S.plan && T[to].n.some(x => S.plan.set.includes(x) && S.owner[x] !== p);
    let n = free; if (!t && f) n = 0; else if (t && f && !chase) n = Math.round(free * threat(S, to) / Math.max(1, threat(S, to) + threat(S, from))); G.occupy(S, n); return { e: 'move', p, from, to, n }; }
  if (G.canCash(S) && (G.mustCash(S) || k !== K.turtle || S.p[p].cards.length >= 4)) { const r = G.cash(S, G.bestSet(S, p)); if (r) return { e: 'cash', p, ...r }; }
  if (S.phase === 'place') {
    if (!S.plan) S.plan = makePlan(S, p, S.pool);
    const wall = Math.floor(S.pool * k.wall);
    if (S.plan && S.pool) { const a = S.plan.from; if (S.owner[a] === p) { const need = S.plan.set.reduce((x, t) => x + (S.owner[t] === p ? 0 : S.armies[t] * 1.15 + 1.4), 2), n = Math.max(1, Math.min(S.pool, Math.ceil(Math.max(need - S.armies[a], S.pool - wall)))); if (S.armies[a] < need * 1.6 || S.pool <= 2) return { e: 'place', p, ...G.place(S, a, n) }; } }
    let spot = -1, bs = -1e9; const gate = weakGate(S, p);
    if (S.pool > wall || gate < 0) G.mine(S, p).forEach(a => T[a].n.forEach(b => { if (S.owner[b] === p) return; const A = S.armies[a]; S.armies[a] += S.pool; const v = value(S, p, a, b) + A * .05; S.armies[a] = A; if (v > bs) { bs = v; spot = a; } }));
    const useGate = gate >= 0 && (spot < 0 || bs < 0 || S.pool <= wall); const n = useGate ? S.pool : Math.max(1, S.pool - wall);
    return { e: 'place', p, ...G.place(S, useGate ? gate : spot, n) };
  }
  if (S.phase === 'attack') { const b = bestAttack(S, p); if (b) return { e: 'roll', ...G.roll(S, b[0], b[1]) }; G.endAttack(S); }
  // fortify: every idle stack takes one step toward the front, and to the neediest gate once it is there
  const own = G.mine(S, p), far = {}, q = own.filter(t => foes(S, t).length); q.forEach(t => { far[t] = 0; }); for (let i = 0; i < q.length; i++) G.friends(S, q[i]).forEach(n => { if (!(n in far)) { far[n] = far[q[i]] + 1; q.push(n); } });
  const want = t => { const r = T[t].r, h = REG[r].t.filter(x => S.owner[x] === p).length / REG[r].t.length; return threat(S, t) - S.armies[t] + h * 5; };
  for (const a of own) { const n = G.spare(S, a); if (!n || !far[a]) continue; const b = G.friends(S, a).filter(t => far[t] < far[a]).sort((x, y) => far[x] - far[y] || want(y) - want(x))[0]; if (b !== undefined) return { e: 'fort', p, ...G.fortify(S, a, b, n) }; }
  G.endTurn(S); return { e: 'end', p };
}
// Sable comes to you on her turn, before she places anything.
export function wantsTruce(S) {
  const p = 4; if (S.turn !== p || S.phase !== 'place' || S.truce || S.over || S.asked === S.round || S.round < 2 || !S.p[YOU].alive || S.p.filter(x => x.alive).length < 3) return false;
  if (!G.mine(S, p).some(t => T[t].n.some(n => S.owner[n] === YOU))) return false;
  if (S.lastAsk && S.round - S.lastAsk < 4) return false; const leader = [0, 1, 2, 3, 4].sort((a, b) => G.armiesOf(S, b) - G.armiesOf(S, a))[0];
  return leader !== p && G.rnd(S) < .5;
}
