// The whole game, no DOM. S is plain JSON so saving is JSON.stringify.
import { T, REG, WORLD, setWorld } from './world.js';
export const YOU = 0;
export const PEOPLE = [
  { name: 'You', short: 'You' },
  { name: 'Marta Voss', short: 'Voss', kind: 'grudge', about: 'Never forgets who hit her. Not this game, and not the last one.' },
  { name: 'Old Bram', short: 'Bram', kind: 'turtle', about: 'Picks a corner, builds a wall, and waits for everyone else to get tired.' },
  { name: 'Pim Fenwick', short: 'Pim', kind: 'vulture', about: 'Shows up wherever someone is already losing, mostly for their cards.' },
  { name: 'Lady Sable', short: 'Sable', kind: 'snake', about: 'Offers lovely truces, and keeps them. Watch her the moment one runs out.' },
];
export const NP = 5;
export function rnd(S) { S.rs = S.rs + 0x6D2B79F5 | 0; let t = Math.imul(S.rs ^ S.rs >>> 15, 1 | S.rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const shuffle = (S, a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(S) * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const cashValue = n => n < 6 ? [4, 6, 8, 10, 12, 15][n] : 15 + (n - 5) * 5;

export function newGame(seed, memory, map) {
  if (map) setWorld(map);
  const S = { v: 1, map: WORLD, rs: seed | 0, owner: Array(T.length).fill(0), armies: Array(T.length).fill(1), turn: 0, round: 1, phase: 'place', pool: 0, cashes: 0, took: false, move: null, over: null,
    truce: null, arrived: {}, playOn: false, plan: null, p: [], stats: [], tally: { took: Array(NP).fill(0), lost: Array(NP).fill(0) } };
  for (let i = 0; i < NP; i++) S.p.push({ cards: [], alive: true, out: 0, by: -1, grudge: Array(NP).fill(0) });
  if (memory) for (let i = 1; i < NP; i++) S.p[i].grudge[YOU] = memory[i]?.grudge || 0;
  const ids = shuffle(S, T.map((_, i) => i)); ids.forEach((t, k) => { S.owner[t] = k % NP; });
  for (let i = 0; i < NP; i++) { const own = mine(S, i); for (let k = 0; k < 9; k++) S.armies[own[rnd(S) * own.length | 0]]++; }
  S.order = shuffle(S, [0, 1, 2, 3, 4]); S.turn = S.order[0];
  // going later costs tempo, so later seats start a little stronger
  S.order.forEach((p, k) => { const own = mine(S, p); for (let j = 0; j < k; j++) S.armies[own[rnd(S) * own.length | 0]]++; });
  S.deck = shuffle(S, [...T.map((_, i) => ({ t: i, s: i % 3 })), { t: -1, s: 3 }, { t: -1, s: 3 }]); S.discard = [];
  record(S); startTurn(S); return S;
}
export const mine = (S, p) => { const o = []; for (let i = 0; i < T.length; i++) if (S.owner[i] === p) o.push(i); return o; };
export const armiesOf = (S, p) => S.armies.reduce((a, n, i) => a + (S.owner[i] === p ? n : 0), 0);
export const holder = (S, r) => { const o = S.owner[REG[r].t[0]]; return REG[r].t.every(t => S.owner[t] === o) ? o : -1; };
export function income(S, p) {
  const land = Math.max(3, mine(S, p).length / 3 | 0), regs = REG.map((_, r) => r).filter(r => holder(S, r) === p);
  return { land, regs, total: land + regs.reduce((a, r) => a + REG[r].bonus, 0) };
}
const record = S => { const row = []; for (let p = 0; p < NP; p++) row.push([mine(S, p).length, armiesOf(S, p)]); S.stats.push(row); };
function startTurn(S) { S.phase = 'place'; S.took = false; S.plan = null; S.move = null; S.pool = income(S, S.turn).total; }

// ---- cards: s 0..2 are suits, 3 is wild
export const isSet = c => { const s = c.filter(x => x.s < 3).map(x => x.s); return s.length < 3 || new Set(s).size === 1 || new Set(s).size === 3; };
export function bestSet(S, p) { // prefer land you own (+2 there), then keeping wilds
  const c = S.p[p].cards; let b = null, bs = -1e9;
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) for (let k = j + 1; k < c.length; k++) {
    const h = [c[i], c[j], c[k]]; if (!isSet(h)) continue;
    const s = (h.some(x => x.t >= 0 && S.owner[x.t] === p) ? 2 : 0) - h.filter(x => x.s === 3).length * 3; if (s > bs) { bs = s; b = [i, j, k]; } }
  return b;
}
export const mustCash = (S, p = S.turn) => S.p[p].cards.length >= 5;
export const canCash = S => (S.phase === 'place' || (S.phase === 'attack' && mustCash(S))) && !!bestSet(S, S.turn);
export function cash(S, idx) {
  const p = S.turn, h = idx.map(i => S.p[p].cards[i]); if (!isSet(h) || !canCash(S)) return null;
  const v = cashValue(S.cashes++); S.p[p].cards = S.p[p].cards.filter((_, i) => !idx.includes(i)); S.discard.push(...h);
  S.pool += v; S.phase = 'place'; const at = h.find(x => x.t >= 0 && S.owner[x.t] === p); if (at) S.armies[at.t] += 2;
  return { v, at: at ? at.t : -1 };
}
function draw(S, p) { if (!S.deck.length) { S.deck = shuffle(S, S.discard); S.discard = []; } if (S.deck.length) S.p[p].cards.push(S.deck.pop()); }

// ---- moves. Each checks its own legality and returns null when refused.
export function place(S, t, n) {
  if (S.phase !== 'place' || S.owner[t] !== S.turn || n < 1 || n > S.pool) return null;
  S.armies[t] += n; S.pool -= n; if (!S.pool && !mustCash(S)) S.phase = 'attack'; return { t, n };
}
export const canAttack = (S, a, b) => S.phase === 'attack' && !mustCash(S) && S.owner[a] === S.turn && S.owner[b] !== S.turn && S.armies[a] > 1 && T[a].n.includes(b) && !truceWith(S, S.turn, S.owner[b]);
// A truce binds both sides: no attacks either way until you have finished `left` more turns.
export const truceWith = (S, p, q) => !!S.truce && ((p === YOU && q === S.truce.with) || (q === YOU && p === S.truce.with));
export function roll(S, a, b) {
  if (!canAttack(S, a, b)) return null;
  const p = S.turn, q = S.owner[b], ev = { a, b, p, q, won: false, out: -1 };
  const die = () => 1 + (rnd(S) * 6 | 0), many = n => Array.from({ length: n }, die).sort((x, y) => y - x);
  ev.ad = many(Math.min(3, S.armies[a] - 1)); ev.dd = many(Math.min(2, S.armies[b])); ev.la = ev.ld = 0;
  for (let i = 0; i < Math.min(ev.ad.length, ev.dd.length); i++) ev.ad[i] > ev.dd[i] ? ev.ld++ : ev.la++;
  S.armies[a] -= ev.la; S.armies[b] -= ev.ld; S.p[q].grudge[p] += .25;
  if (S.armies[b] === 0) {
    const r = T[b].r, had = holder(S, r) === q; ev.won = true; S.owner[b] = p; S.took = true; S.p[q].grudge[p] += had ? 4 : 1.5; ev.region = had ? r : -1;
    if (p === YOU) S.tally.took[q]++; else if (q === YOU) S.tally.lost[p]++;
    const min = Math.min(ev.ad.length, S.armies[a] - 1); S.armies[a] -= min; S.armies[b] = min; // the dice that won it march in
    S.move = { from: a, to: b, min }; ev.held = holder(S, r) === p ? r : -1;
    if (!mine(S, q).length) { ev.out = q; const x = S.p[q]; x.alive = false; x.out = S.round; x.by = p; S.p[p].cards.push(...x.cards); x.cards = []; if (S.truce && (q === S.truce.with || q === YOU || S.p.filter(x => x.alive).length < 3)) S.truce = null; }
    if (mine(S, p).length === T.length) finish(S, p, 'conquest');
    else if (q === YOU && ev.out === YOU) finish(S, -1, 'eliminated');
  }
  return ev;
}
export function occupy(S, n) { // extra armies following into the land just taken
  if (!S.move) return; const { from, to } = S.move; n = Math.max(0, Math.min(n, S.armies[from] - 1)); S.armies[from] -= n; S.armies[to] += n; S.move = null; return n;
}
// End-of-turn moves: as many as you like, one step each. Armies that have moved stay put, so nothing walks across the map.
export const spare = (S, t) => Math.max(0, Math.min(S.armies[t] - 1, S.armies[t] - (S.arrived[t] || 0)));
export const friends = (S, a) => T[a].n.filter(n => S.owner[n] === S.owner[a]);
export function endAttack(S) { if (S.phase === 'attack' && !mustCash(S)) { S.move = null; S.arrived = {}; S.phase = 'fortify'; } }
export function fortify(S, a, b, n) {
  if (S.phase !== 'fortify' || S.owner[a] !== S.turn || n < 1 || n > spare(S, a) || !friends(S, a).includes(b)) return null;
  S.armies[a] -= n; S.armies[b] += n; S.arrived[b] = (S.arrived[b] || 0) + n; return { a, b, n };
}
export function unfortify(S, m) { S.armies[m.a] += m.n; S.armies[m.b] -= m.n; S.arrived[m.b] -= m.n; } // newest first
export function endTurn(S) {
  if (S.over) return; if (S.phase === 'attack') endAttack(S); if (S.phase !== 'fortify') return;
  if (S.took) draw(S, S.turn);
  if (S.truce && S.turn === YOU && --S.truce.left < 1) S.truce = null;
  let i = S.order.indexOf(S.turn);
  do { i++; if (i === NP) { i = 0; S.round++; record(S); S.p.forEach((x, k) => { x.grudge = x.grudge.map(g => g * (k === 1 ? .97 : .82)); }); } } while (!S.p[S.order[i]].alive);
  S.turn = S.order[i]; startTurn(S);
}
export function finish(S, who, how) { S.over = { who, how, round: S.round }; record(S); }
// Rivals fold together once you plainly have it won.
export const wouldSurrender = S => !S.over && !S.playOn && S.turn === YOU && S.phase === 'place' && mine(S, YOU).length >= T.length * .6 && armiesOf(S, YOU) > 1.25 * S.p.reduce((a, _, i) => a + (i ? armiesOf(S, i) : 0), 0);
export function acceptTruce(S, who) { S.truce = { with: who, left: 3 }; }
// Games saved before 2026-12-29 kept truces by round and had no record of moved armies.
export function modernize(S) { S.arrived ||= {}; if (S.truce && S.truce.left == null) S.truce.left = Math.max(1, Math.min(3, S.truce.until - S.round + 1)); return S; }

// ---- memory across games
export function remember(mem, S) {
  const m = mem || {}; m.games = (m.games || 0) + 1; const won = S.over.who === YOU; if (won) m.wins = (m.wins || 0) + 1;
  for (let i = 1; i < NP; i++) { const x = m[i] || { grudge: 0, took: 0, outs: 0, outed: 0 };
    x.took += S.tally.took[i]; if (S.p[i].by === YOU) x.outs++; if (S.over.how === 'eliminated' && S.p[YOU].by === i) x.outed++;
    x.last = S.p[i].by === YOU ? 'out' : S.p[YOU].by === i ? 'beat' : S.tally.took[i] >= 6 ? 'hurt' : won ? 'lost' : 'even';
    x.grudge = Math.min(i === 1 ? 5 : 2, x.grudge * .5 + S.p[i].grudge[YOU] * .3 + (S.p[i].by === YOU ? 3 : 0)); if (S.p[YOU].by === i) x.grudge *= .3; m[i] = x; }
  return m;
}
