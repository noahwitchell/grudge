import { T, REG, MAPS, WORLD, setWorld } from './world.js';
import * as G from './sim.js';
import * as V from './view.js';
import { step, wantsTruce } from './ai.js';
import { odds } from './odds.js';
import { face } from './faces.js';
import { line } from './lines.js';
import { sfx, wake, setSound } from './sound.js';
const $ = s => document.querySelector(s), YOU = G.YOU, P = G.PEOPLE, C = V.TILE, wait = ms => new Promise(r => setTimeout(r, ms));
const test = new URLSearchParams(location.search).get('test'), KEY = 'grudge.' + (test ? 'test.' : ''), load = k => { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } }, store = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { } };
let S, mem = load('memory') || {}, opt = { speed: 1, sound: true, ...load('options') }, ui = { sel: -1, tgt: -1, amt: 1, move: 0, undo: [], busy: false, stop: false, lost: [] }, run = 0;
const save = () => store('game', S), you = () => S.turn === YOU && !S.over;
const esc = s => s, tr = t => T[t].name;

// ---- header chips, badges, talk
function mood(i) { if (!S.p[i].alive) return 'out'; const a = G.armiesOf(S, i), all = S.armies.reduce((x, y) => x + y, 0); if (i !== YOU && S.p[i].grudge[YOU] > 5) return 'angry'; return a < all * .09 ? 'worried' : a > all * .31 ? 'smug' : 'calm'; }
const chips = P.map((p, i) => { const b = document.createElement('button'); b.className = 'chip'; b.style.setProperty('--c', C[i]); b.onclick = () => profile(i); $('#chips').append(b); return b; });
let badges = []; const useWorld = id => { setWorld(id); V.build(); $('#badges').replaceChildren(); badges = T.map(() => { const d = document.createElement('div'); $('#badges').append(d); return d; }); fit(); };
const wide = () => innerWidth > innerHeight;
function hud() {
  chips.forEach((b, i) => { const p = S.p[i], key = [mood(i), p.alive, G.mine(S, i).length, G.armiesOf(S, i), p.cards.length, G.truceWith(S, i, YOU) && S.truce.left].join(); b.classList.toggle('on', S.turn === i && !S.over); if (b.k === key) return; b.k = key; b.classList.toggle('dead', !p.alive);
    b.setAttribute('aria-label', `${P[i].name}: ${G.mine(S, i).length} lands, ${G.armiesOf(S, i)} armies, ${p.cards.length} cards`);
    b.innerHTML = face(i, mood(i)) + `<b>${P[i].short}</b><i>${p.alive ? `${G.mine(S, i).length} · ${G.armiesOf(S, i)}` : 'Out'}</i>` + (p.cards.length ? `<em>${p.cards.length}</em>` : '') + (G.truceWith(S, i, YOU) ? `<u>Truce&nbsp;${S.truce.left}</u>` : ''); });
  badges.forEach((d, i) => { d.textContent = S.armies[i]; d.style.setProperty('--c', ['#7db4ee', '#ee7a70', '#a5d88c', '#f6cd62', '#c495ea'][S.owner[i]]); d.classList.toggle('big', S.armies[i] >= 20); });
}
const placeBadges = () => badges.forEach((d, i) => { const [x, y] = V.screen(i, .5 * Math.min(1, Math.max(.7, T[i].rad / .5)), .4); d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; });
let sayT; function say(i, key) { const s = line(i, key); if (!s) return; const el = $('#say'), r = chips[i].getBoundingClientRect(), mid = r.left + r.width / 2; el.style.left = '0px'; el.textContent = s; if (wide()) { el.style.left = r.right + 11 + 'px'; el.style.top = Math.max(6, Math.min(r.top + 8, $('#bar').offsetTop - el.offsetHeight - 8)) + 'px'; el.style.setProperty('--ty', Math.min(el.offsetHeight - 20, Math.max(10, r.top + 28 - parseFloat(el.style.top))) + 'px'); } else { el.style.top = ''; const w = el.offsetWidth, x = Math.max(10, Math.min(mid - w / 2, innerWidth - w - 10)); el.style.left = x + 'px'; el.style.setProperty('--tail', Math.max(12, Math.min(w - 24, mid - x - 6)) + 'px'); } el.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => el.classList.remove('on'), 2600); }
function pop(t, text, good) { const [x, y] = V.screen(t), d = document.createElement('div'); d.className = 'pop' + (good ? ' good' : ''); d.textContent = text; d.style.left = x + 'px'; d.style.top = y - 14 + 'px'; $('#fx').append(d); setTimeout(() => d.remove(), 900); }
const PIP = [[], [[14, 14]], [[8, 8], [20, 20]], [[8, 8], [14, 14], [20, 20]], [[8, 8], [20, 8], [8, 20], [20, 20]], [[8, 8], [20, 8], [14, 14], [8, 20], [20, 20]], [[8, 7], [20, 7], [8, 14], [20, 14], [8, 21], [20, 21]]];
let diceEl; function dice(ev) { diceEl?.remove(); if (!ev) return; const d = diceEl = document.createElement('div'); d.className = 'dice'; const row = (r, who, o, att) => `<p style="--c:${C[who]}">` + r.map((n, i) => `<svg class="die${i < Math.min(r.length, o.length) && (att ? n <= o[i] : n < o[i]) ? ' lost' : ''}" viewBox="0 0 28 28">${PIP[n].map(c => `<circle cx="${c[0]}" cy="${c[1]}" r="2.700"/>`).join('')}</svg>`).join('') + '</p>'; d.innerHTML = row(ev.ad, ev.p, ev.dd, true) + row(ev.dd, ev.q, ev.ad, false);
  const a = V.screen(ev.a), b = V.screen(ev.b); $('#fx').append(d); let x = (a[0] + b[0]) / 2, y = Math.min(a[1], b[1]) - 62; x += x < innerWidth / 2 ? 58 : -58; d.style.left = Math.max(62, Math.min(innerWidth - 62, x)) + 'px'; d.style.top = Math.max((wide() ? 0 : $('#top').offsetHeight) + 44, y) + 'px'; }

// ---- bottom panel: three fixed rows, contents change but nothing moves
const seg = (opts, val, cb) => { const d = document.createElement('div'); d.className = 'seg'; opts.forEach(([v, l]) => { const b = document.createElement('button'); b.textContent = l; b.className = v === val ? 'on' : ''; b.setAttribute('aria-pressed', v === val); b.onclick = () => { cb(v); }; d.append(b); }); return d; };
const btn = (l, cb, cls = '', off) => { const b = document.createElement('button'); b.textContent = l; b.className = cls; b.disabled = !!off; b.onclick = cb; return b; };
const hint = s => { const d = document.createElement('div'); d.className = 'hint'; d.textContent = s; return d; };
const slider = (max, val, word) => { const d = document.createElement('div'), min = word === 'Send' ? 1 : 0; d.className = 'slide'; d.innerHTML = `<input type="range" min="${min}" max="${max}" value="${val}" aria-label="Armies to ${word.toLowerCase()}"><b></b>`; const show = () => { d.lastChild.textContent = `${word} ${ui.move}`; }; d.firstChild.oninput = e => { ui.move = +e.target.value; show(); }; show(); return d; };
const text = (a, b, cls = '') => { $('#t1').textContent = a; const e = $('#t2'); e.textContent = b; e.className = cls; };
function bar() {
  const mid = $('#mid'), go = $('#go'), cards = $('#cards'), n = S.p[YOU].cards.length, set = G.bestSet(S, YOU); mid.replaceChildren(); go.className = 'main';
  cards.textContent = set ? `Cards ${n} · +${G.cashValue(S.cashes)}` : `Cards ${n}`; cards.disabled = !S.p[YOU].alive;
  const act = (l, f, off) => { go.textContent = l; go.onclick = f; go.disabled = !!off; };
  if (S.over) { text('Game over', ''); mid.append(hint('')); return act('See results', overSheet); }
  if (!you()) { text(`${P[S.turn].name}'s turn`, ui.note || ' '); mid.append(seg([[1, 'Watch'], [.35, 'Fast'], [0, 'Skip']], ui.skip ? 0 : opt.speed, v => { if (v) { opt.speed = v; ui.skip = false; store('options', opt); } else ui.skip = true; bar(); })); return act('Waiting', null, true); }
  if (ui.rolling) { text(`Attacking ${tr(ui.tgt)}`, `${S.armies[ui.sel]} against ${S.armies[ui.tgt]}`); mid.append(btn('Stop', () => { ui.stop = true; }, 'hot')); return act('Rolling', null, true); }
  if (S.move) { const free = S.armies[S.move.from] - 1; text(`${tr(S.move.to)} is yours`, `How many more follow from ${tr(S.move.from)}?`, 'ok'); mid.append(slider(free, ui.move, 'Move')); return act('Move in', () => { if (!ui.busy) commitMove(); }); }
  if (S.phase === 'place') {
    if (G.mustCash(S)) { text('Trade in your cards', 'Five or more cards means you must trade a set'); mid.append(hint('Trading gets you ' + G.cashValue(S.cashes) + ' armies')); return act('Choose a set', cardSheet); }
    text(`Place ${S.pool} ${S.pool === 1 ? 'army' : 'armies'}`, ui.lost.length ? summary() : 'Tap your lands, or hold to add fast', ui.lost.length ? 'warn' : ''); mid.append(seg([[1, '1 per tap'], [5, '5'], [999, 'All']], ui.amt, v => { ui.amt = v; bar(); })); return act('Undo', undo, !ui.undo.length);
  }
  if (S.phase === 'attack') {
    if (ui.tgt >= 0 && G.canAttack(S, ui.sel, ui.tgt)) { const o = odds(S.armies[ui.sel], S.armies[ui.tgt]), w = o.win > .995 ? '99%+' : o.win < .005 ? 'Under 1%' : Math.round(o.win * 100) + '%';
      text(wide() ? `${w} · ${tr(ui.tgt)}` : `${w} to take ${tr(ui.tgt)}`, `Expect to lose about ${Math.round(o.loss)} of ${S.armies[ui.sel] - 1} attackers`, o.win < .5 ? 'warn' : ''); mid.append(btn(wide() ? 'Roll' : 'Roll once', () => attack(false)), btn('All in', () => attack(true), 'hot')); return act('Cancel', () => { pickSel(-1); }); }
    text(ui.sel >= 0 ? `Attack from ${tr(ui.sel)}` : 'Attack', ui.sel >= 0 ? 'Tap a glowing neighbor' : S.took ? 'You have earned a card this turn' : 'Take one land this turn to earn a card'); mid.append(ui.undo.length ? btn('Undo last placement', undo) : hint(ui.sel >= 0 ? 'Or tap another of your lands' : 'Tap one of your lands, or a target')); return act('Done attacking', () => { G.endAttack(S); ui.undo = []; pickSel(-1); save(); });
  }
  if (ui.tgt >= 0) { text(`${tr(ui.sel)} to ${tr(ui.tgt)}`, 'They stay there until next turn'); mid.append(slider(G.spare(S, ui.sel), ui.move, 'Send')); return act('Send', doFortify); }
  text(ui.sel >= 0 ? `Move from ${tr(ui.sel)}` : 'Move armies', ui.sel >= 0 ? 'Tap a glowing neighbor' : 'As many moves as you like, one step each'); mid.append(ui.undo.length ? btn('Undo last move', undo) : hint(ui.sel >= 0 ? `${G.spare(S, ui.sel)} can move` : 'Tap the land to move from')); act('End turn', () => finishTurn());
}
const summary = () => { const l = ui.lost.filter(x => S.owner[x.t] !== YOU); if (!l.length) return 'You held everything. Tap your lands to add them'; const by = [...new Set(l.map(x => P[x.p].short))].join(' and '); return `Lost ${l.length > 2 ? l.length + ' lands' : l.map(x => tr(x.t)).join(' and ')} to ${by}`; };
function refresh() { V.sync(S); hud(); bar(); }
const hits = a => T[a].n.filter(n => S.owner[n] !== YOU && !G.truceWith(S, YOU, S.owner[n])), canHit = a => S.armies[a] > 1 && hits(a).length > 0;
function pickSel(a, b = -1) { ui.sel = a; ui.tgt = b; let tg = [], soft = []; if (a >= 0) { if (S.phase === 'attack') tg = b >= 0 ? [b] : hits(a); else if (S.phase === 'fortify') b >= 0 ? tg = [b] : soft = G.friends(S, a); } V.select(a, tg, soft); bar(); }

// ---- your turn
function tap(t) {
  if (!you() || ui.busy || t < 0) return; if (S.move) commitMove();
  const own = S.owner[t] === YOU;
  if (S.phase === 'place') { if (G.mustCash(S)) return cardSheet(); if (!own) return peek(t); const n = Math.min(ui.amt, S.pool); if (G.place(S, t, n)) { ui.undo.push({ t, n }); ui.lost = []; sfx.place(); pop(t, '+' + n, true); save(); refresh(); if (S.phase === 'attack') pickSel(canHit(t) ? t : -1); } return; }
  if (S.phase === 'attack') {
    if (own) return canHit(t) ? pickSel(t === ui.sel && ui.tgt < 0 ? -1 : t) : (pop(t, S.armies[t] < 2 ? 'Needs 2+' : 'No one to attack'), 0);
    if (G.truceWith(S, YOU, S.owner[t])) { say(S.owner[t], 'bound'); return peek(t); }
    if (ui.sel >= 0 && G.canAttack(S, ui.sel, t)) return pickSel(ui.sel, t);
    const from = T[t].n.filter(n => S.owner[n] === YOU && S.armies[n] > 1).sort((a, b) => S.armies[b] - S.armies[a])[0]; return from === undefined ? peek(t) : pickSel(from, t);
  }
  if (!own) return peek(t); if (t === ui.sel) return pickSel(-1);
  if (ui.sel < 0 || !G.friends(S, ui.sel).includes(t)) { if (!G.spare(S, t) || !G.friends(S, t).length) return pop(t, S.arrived[t] && S.armies[t] > 1 ? 'Already moved' : 'Nothing to move'); return pickSel(t); }
  ui.move = G.spare(S, ui.sel); pickSel(ui.sel, t);
}
const left = () => S.truce.left === 1 ? 'last turn' : `${S.truce.left} more turns`;
const peek = t => { const r = T[t].r; text(tr(t), G.truceWith(S, YOU, S.owner[t]) ? `Truce with ${P[S.owner[t]].short}: ${left()}` : `${P[S.owner[t]].name} · ${REG[r].name}, worth +${REG[r].bonus}`); };
function undo() { const u = ui.undo.pop(); if (!u) return; if (S.phase === 'fortify') { G.unfortify(S, u); save(); pickSel(-1); return refresh(); } S.armies[u.t] -= u.n; S.pool += u.n; S.phase = 'place'; save(); pickSel(-1); refresh(); }
async function attack(all) {
  if (ui.busy || !G.canAttack(S, ui.sel, ui.tgt)) return; const id = run, a = ui.sel, b = ui.tgt; ui.busy = true; ui.stop = false; ui.undo = []; ui.rolling = all; let ev;
  do { ev = G.roll(S, a, b); if (!ev) break; if (S.move) ui.move = S.armies[a] - 1; save(); sfx.dice(); dice(ev); V.clash(a, b, all ? 150 : 320); if (ev.la) pop(a, '-' + ev.la); if (ev.ld) pop(b, '-' + ev.ld, true); if (ev.won) V.puff(b); refresh(); react(ev); await wait(all ? 170 : 420); if (id !== run) return; } while (all && !ev.won && !ui.stop && G.canAttack(S, a, b));
  ui.busy = ui.rolling = false; setTimeout(() => { if (!ui.busy) dice(null); }, 700); if (ev?.won) sfx.take(); else if (!G.canAttack(S, a, b)) sfx.lose();
  if (S.over) { refresh(); return overSheet(); }
  if (S.move) { ui.move = S.armies[a] - 1; if (!ui.move) commitMove(); else { V.select(b); bar(); } } else pickSel(S.armies[a] > 1 ? a : -1, G.canAttack(S, a, b) ? b : -1);
}
function commitMove() { const m = S.move; if (!m) return; const n = G.occupy(S, ui.move); V.march(m.from, m.to, n || 1, YOU, 380); save(); refresh(); if (G.mustCash(S)) { pickSel(-1); return cardSheet(); } const next = canHit(m.to) ? m.to : canHit(m.from) ? m.from : -1; pickSel(next); }
function doFortify() { const a = ui.sel, b = ui.tgt, r = G.fortify(S, a, b, ui.move); if (r) { ui.undo.push(r); V.march(a, b, r.n, YOU, 450); sfx.place(); save(); pickSel(G.spare(S, a) ? a : -1); refresh(); } }
function finishTurn() { const had = S.truce?.with; G.endTurn(S); if (had && !S.truce) say(had, 'over'); ui.sel = ui.tgt = -1; ui.undo = []; ui.lost = []; V.select(-1); save(); refresh(); rivals(); }

// ---- rivals
function react(ev) {
  const { p, q } = ev; if (ev.out > 0) return say(ev.out, 'out');
  if (!ev.won) return; if (p === YOU) { if (ev.region >= 0) say(q, 'region'); else if (Math.random() < .3) say(q, 'lost'); } else if (q === YOU && (ev.region >= 0 || Math.random() < .5)) say(p, S.p[p].grudge[YOU] > 3 ? 'hityou' : 'hityou0');
}
async function rivals() {
  const id = ++run; ui.busy = false; ui.skip = false; let prev = -1;
  while (S.turn !== YOU && !S.over) {
    const p = S.turn, sp = () => ui.skip ? 0 : opt.speed; if (p !== prev) { prev = p; ui.note = ' '; bar(); hud(); if (sp()) await wait(320 * sp()); if (id !== run) return; }
    if (wantsTruce(S)) { S.asked = S.lastAsk = S.round; await truceSheet(); if (id !== run) return; }
    const ev = step(S), s = sp(), show = f => s && f(); save();
    if (ev.e === 'cash') { ui.note = `Trades cards for ${ev.v} armies`; show(() => { sfx.cards(); say(p, 'cash'); }); }
    if (ev.e === 'place') { ui.note = `Adds ${ev.n} to ${tr(ev.t)}`; show(() => { sfx.place(); pop(ev.t, '+' + ev.n, true); }); }
    if (ev.e === 'roll') { const mineHit = ev.q === YOU; ui.note = ev.won ? `Takes ${tr(ev.b)} from ${mineHit ? 'you' : P[ev.q].short}` : `Attacks ${tr(ev.b)}`; if (ev.won && mineHit) ui.lost.push({ t: ev.b, p }); if (ev.out > 0) react(ev); else show(() => react(ev)); show(() => { sfx.dice(); V.clash(ev.a, ev.b, 200 * s); if (ev.ld) pop(ev.b, '-' + ev.ld); if (ev.won) { V.puff(ev.b); mineHit ? sfx.lose() : sfx.take(); } }); }
    if (s && (ev.e === 'move' || ev.e === 'fort') && ev.n) V.march(ev.from ?? ev.a, ev.to ?? ev.b, ev.n, p, 380 * s + 80);
    if (s || S.turn === YOU || S.over) refresh();
    const d = { cash: 700, place: 430, roll: ev.won ? 480 : 190, move: 260, fort: 460, end: 60 }[ev.e] || 0; if (s) { await wait(d * s); if (id !== run) return; }
  }
  refresh(); if (S.over) return overSheet(); yourTurn();
}
function yourTurn() { ui.sel = ui.tgt = -1; V.select(-1); bar(); if (G.wouldSurrender(S)) surrenderSheet(); }

// ---- sheets
let closeCb; function sheet(html, buttons, cls = '', locked) { $('#sheet').innerHTML = html + `<div class="btns ${cls}"></div>`; const b = $('#sheet .btns'); return new Promise(res => { const done = v => { $('#veil').hidden = true; closeCb = null; res(v); }; buttons.forEach(([l, v, c, off]) => b.append(btn(l, () => done(v), c, off))); closeCb = locked ? null : () => done(null); $('#veil').hidden = false; $('#sheet').scrollTop = 0; }); }
const who = (i, m, h, p) => `<div class="who">${face(i, m)}<div><h2>${h}</h2><p>${p}</p></div></div>`;
async function profile(i) {
  const inc = G.income(S, i), g = S.p[i].grudge[YOU], x = mem[i], hist = i === YOU ? `${mem.wins || 0} of ${mem.games || 0}` : x ? `You took ${x.took} of their lands` : 'First meeting';
  await sheet(who(i, mood(i), P[i].name, i === YOU ? 'Take every land on the table, or enough that the rest give up.' : P[i].about) + `<div class="facts"><span>Armies next turn</span><b>${S.p[i].alive ? inc.total : 0}</b><span>Regions held</span><b>${inc.regs.map(r => REG[r].name).join(', ') || 'None'}</b>` + (i === YOU ? `<span>Games won</span><b>${hist}</b>` : `<span>Grudge</span><b>${g < 1 ? 'None' : g < 3 ? 'Mild' : g < 6 ? 'Real' : 'Bitter'}</b><span>Past games</span><b>${hist}</b>`) + '</div>', [['Close', 0]]);
}
const ICON = ['<path d="M12 3l3 5v9H9V8zM7 21h10M10 11h4"/>', '<circle cx="7" cy="16" r="4"/><circle cx="17" cy="16" r="3"/><path d="M4 11l16-5v4L9 14"/>', '<path d="M5 21V9h14v12zM5 9V4h3v3h2.500V4h3v3H16V4h3v5M10 21v-5h4v5"/>', '<path d="M12 3l2.600 6 6.400.500-5 4.200 1.600 6.300L12 16.500 6.400 20 8 13.700l-5-4.200L9.400 9z"/>'], SUIT = ['Foot', 'Cannon', 'Tower', 'Wild'];
async function cardSheet() {
  const c = S.p[YOU].cards; let pickd = G.bestSet(S, YOU) || []; const must = you() && G.mustCash(S);
  const body = () => `<h2>Your cards</h2><p>${must ? 'You hold five or more, so you must trade a set now.' : 'Trade three alike, or one of each. Take a land in a turn to earn one card.'}</p><div class="hand">${c.map((x, i) => `<button class="card${pickd.includes(i) ? ' pick' : ''}" data-i="${i}" aria-pressed="${pickd.includes(i)}"><span>${x.t >= 0 ? tr(x.t) : 'Any'}</span><svg viewBox="0 0 24 24" fill="none" stroke="#5b3a18" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round">${ICON[x.s]}</svg><span>${SUIT[x.s]}</span><small>${x.t >= 0 && S.owner[x.t] === YOU ? '+2 there' : ''}</small></button>`).join('') || '<p>None yet.</p>'}</div>`;
  const ok = () => you() && !ui.busy && !S.move && G.canCash(S) && pickd.length === 3 && G.isSet(pickd.map(i => c[i])), label = () => `Trade for ${G.cashValue(S.cashes)} armies`;
  const p = sheet(body(), [[label(), 1, 'main', !ok()], [must ? 'Look at the map' : 'Close', 0]]);
  $('#sheet .hand').onclick = e => { const b = e.target.closest('.card'); if (!b) return; const i = +b.dataset.i; pickd = pickd.includes(i) ? pickd.filter(x => x !== i) : [...pickd, i].slice(-3); document.querySelectorAll('#sheet .card').forEach((x, k) => { x.classList.toggle('pick', pickd.includes(k)); x.setAttribute('aria-pressed', pickd.includes(k)); }); $('#sheet .btns button').disabled = !ok(); };
  if (await p) { const r = G.cash(S, pickd); if (r) { sfx.cards(); ui.undo = []; if (r.at >= 0) pop(r.at, '+2', true); save(); pickSel(-1); refresh(); } }
}
async function truceSheet() { const yes = await sheet(who(4, 'smug', 'A truce?', `“${line(4, 'offer')}”`) + '<p>Neither of you can attack the other until you have finished three more turns. Nobody can break it early.</p>', [['Refuse', 0], ['Accept', 1, 'main']], 'two', true); if (yes) G.acceptTruce(S, 4); else S.p[4].grudge[YOU] += .5; say(4, yes ? 'yes' : 'no'); save(); hud(); }
async function surrenderSheet() { const n = S.p.filter((p, i) => i && p.alive).length; const y = await sheet(`<h2>${n > 1 ? 'They surrender' : 'Your last rival surrenders'}</h2><p>You hold ${G.mine(S, YOU).length} of ${T.length} lands and more armies than everyone else put together. Take the win, or finish it by hand.</p>`, [['Fight on', 0], ['Accept', 1, 'main']], 'two', true); if (y) { G.finish(S, YOU, 'surrender'); save(); refresh(); overSheet(); } else { S.playOn = true; save(); } }
function graph() { const s = S.stats, m = Math.max(...s.flatMap(r => r.map(x => x[1]))), W = 340, H = 120; return `<svg viewBox="0 0 ${W} ${H + 4}" style="width:100%;display:block;background:#140e09;border-radius:10px" role="img" aria-label="Armies over the game">${P.map((_, i) => `<path d="M${s.map((r, k) => `${(8 + (W - 16) * k / Math.max(1, s.length - 1)).toFixed(1)} ${(H - 4 - (H - 14) * r[i][1] / m).toFixed(1)}`).join('L')}" fill="none" stroke="${['#5fa3e8', '#e05a50', '#8cc977', '#efbd45', '#b07fdb'][i]}" stroke-width="2.500" stroke-linejoin="round"/>`).join('')}</svg><div class="leg">${P.map((p, i) => `<span><i style="background:${['#5fa3e8', '#e05a50', '#8cc977', '#efbd45', '#b07fdb'][i]}"></i>${p.short}</span>`).join('')}</div>`; }
async function overSheet() {
  if (!S.logged) { S.logged = true; mem = G.remember(mem, S); store('memory', mem); save(); if (S.over.who === YOU) sfx.win(); else sfx.lose(); }
  const won = S.over.who === YOU, by = won ? YOU : S.p[YOU].by; const v = await sheet(who(by, 'smug', won ? 'The table is yours' : `${P[by].name} finished you`, won ? `Won in ${S.over.round} ${S.over.round === 1 ? 'round' : 'rounds'}${S.over.how === 'surrender' ? ', by surrender' : ''}.` : `You lasted ${S.over.round} ${S.over.round === 1 ? 'round' : 'rounds'}.`) + `<p>Armies over the game</p>${graph()}`, [['New game', 1, 'main'], ['Look at the map', 0]]); if (v) pickMap();
}
$('#menu').onclick = async () => { const v = await sheet(`<h2>Grudge</h2><p>Hold every land in a region to earn its bonus each turn. Glowing brass means someone holds it all. Brass dots and bridges are sea routes. Press and hold a land to add armies quickly. At the end of your turn, move armies between neighbors as often as you like; each army moves once. Your game saves itself.</p>`, [['Keep playing', 0, 'main'], [`Sound: ${opt.sound ? 'on' : 'off'}`, 's'], ['Start a new game', 'n']]); if (v === 's') { opt.sound = !opt.sound; setSound(opt.sound); store('options', opt); sfx.place(); } if (v === 'n' && (S.over || await sheet('<h2>Give up this game?</h2><p>This map and your progress on it will be gone. Rivals keep their memories of earlier games.</p>', [['Keep playing', 0], ['Choose a map', 1, 'hot']], 'two'))) pickMap(); };
$('#cards').onclick = cardSheet; $('#veil').onclick = e => { if (e.target.id === 'veil') closeCb?.(); };

// ---- start, touch, loop
const thumb = D => `<svg viewBox="${-D.w / 2} ${-D.h / 2} ${D.w} ${D.h}" aria-hidden="true">${D.terr.map(t => [t, ...(t.x || [])].map(q => `<path d="M${q.p.map(p => p.join(' ')).join('L')}Z" fill="${['#d08a72', '#7fb0dd', '#98c484', '#dcb25e', '#b48ad6', '#6fc0b8', '#d983a8', '#b9b59d'][t.r]}" stroke="#143a48" stroke-width=".08"/>`).join('')).join('')}</svg>`;
const lastMap = () => { const m = load('map'); return MAPS[m] && !MAPS[m].old ? m : 'world'; };
async function pickMap(first) { // tapping a map starts it
  const last = lastMap(), p = sheet(`<h2>Choose a map</h2><div class="maps">${Object.entries(MAPS).filter(([, m]) => !m.old).map(([id, m]) => `<button data-id="${id}"${id === last ? ' class="on"' : ''}>${thumb(m.D)}<b>${m.name}</b><small>${m.note}</small></button>`).join('')}</div>`, first ? [] : [['Back', 0]], '', first);
  $('#sheet .maps').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#veil').hidden = true; closeCb = null; store('map', b.dataset.id); start(b.dataset.id); }; await p; }
function start(map, seed) { endHold(); run++; wake(); ui = { sel: -1, tgt: -1, amt: 1, move: 0, undo: [], busy: false, lost: [] }; dice(null); S = G.newGame(seed || (Math.random() * 1e9 | 0), mem, map); useWorld(map); save(); V.select(-1); refresh();
  const g = [1, 2, 3, 4].sort((a, b) => (mem[b]?.grudge || 0) - (mem[a]?.grudge || 0))[0], m = mem[g]; setTimeout(() => say(g, m?.last === 'out' ? 'hello_out' : m?.last === 'hurt' && g === 1 ? 'hello_hurt' : m?.last === 'beat' && g === 1 ? 'hello_beat' : 'hello'), 500); S.turn === YOU ? yourTurn() : rivals(); }
const c = $('#c'); V.init(c); setSound(opt.sound); let down = null;
// Press and hold one of your lands to pour armies in: slow at first, then faster. The whole hold is one Undo.
let hold = null;
function startHold(t) {
  if (!you() || ui.busy || t < 0 || S.phase !== 'place' || S.owner[t] !== YOU || G.mustCash(S)) return;
  const h = hold = { t, n: 0, gap: 230, ticks: 0, tag: null };
  const tick = () => { if (hold !== h) return; if (!you() || S.phase !== 'place' || !$('#veil').hidden) return endHold(); const n = Math.min(S.pool, Math.max(1, h.ticks++ - 26 >> 2)); if (!G.place(S, t, n)) return endHold(); h.n += n; ui.lost = []; sfx.place();
    if (!h.tag) { const [x, y] = V.screen(t); h.tag = document.createElement('div'); h.tag.className = 'pop good held'; h.tag.style.left = x + 'px'; h.tag.style.top = (y < 64 ? y + 36 : y - 34) + 'px'; $('#fx').append(h.tag); } h.tag.textContent = '+' + h.n;
    refresh(); if (S.phase !== 'place' || !S.pool) return endHold(); h.gap = Math.max(38, h.gap * .87); h.timer = setTimeout(tick, h.gap); };
  h.timer = setTimeout(tick, 360);
}
function endHold() { const h = hold; hold = null; if (!h) return false; clearTimeout(h.timer); if (!h.n) return false; h.tag?.classList.remove('held'); setTimeout(() => h.tag?.remove(), 900); down = null; ui.undo.push({ t: h.t, n: h.n }); save(); refresh(); if (S.phase === 'attack') pickSel(canHit(h.t) ? h.t : -1); return true; }
c.oncontextmenu = e => e.preventDefault(); c.onpointercancel = () => { endHold(); down = null; }; addEventListener('blur', endHold); document.addEventListener('visibilitychange', () => { if (document.hidden) endHold(); });
c.onpointermove = e => { if (hold && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 26) endHold(); };
c.onpointerdown = e => { if (hold) return; wake(); down = [e.clientX, e.clientY]; try { c.setPointerCapture(e.pointerId); } catch { } startHold(V.pick(e.clientX, e.clientY)); }; c.onpointerup = e => { if (endHold()) return; if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 14) tap(V.pick(e.clientX, e.clientY)); down = null; };
document.addEventListener('gesturestart', e => e.preventDefault());
function fit() { const b = $('#bar').getBoundingClientRect(), c = $('#chips').getBoundingClientRect(), sr = parseFloat(getComputedStyle($('#top')).paddingRight) || 0; V.resize(innerWidth, innerHeight, wide() ? { l: c.right + 4, t: 3, r: Math.max(4, sr), b: b.height + 2 } : { l: 0, t: $('#top').offsetHeight + 4, r: 0, b: b.height }); placeBadges(); }
S = load('game'); if (S) S.map ||= 'shores'; if (S?.v !== 1 || !Array.isArray(S.owner) || S.owner.length !== MAPS[S.map]?.D.terr.length) S = null; if (S) G.modernize(S); const fresh = !S; useWorld(S?.map || lastMap()); if (fresh) S = G.newGame(+test || Math.random() * 1e9 | 0, mem, WORLD); hud(); addEventListener('resize', fit); fit();
if (fresh) { V.sync(S); pickMap(true); } else { refresh(); if (S.move && you()) ui.move = S.armies[S.move.from] - 1, bar(); if (S.over) overSheet(); else if (S.turn === YOU) yourTurn(); else rivals(); }
const loop = t => { if (V.frame(t)) placeBadges(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
if (test) window.__g = { get S() { return S; }, set S(v) { S = v; refresh(); }, V, G, ui: () => ui, tap, refresh, step, rivals, start, useWorld };
