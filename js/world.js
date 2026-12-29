// The maps. setWorld(id) swaps what T, REG and friends point at; everything else reads those live.
import world from './maps/world.js'; import earth from './maps/earth.js'; import shores from './maps/shores.js'; import isles from './maps/isles.js'; import ring from './maps/ring.js';
const name = (D, lands, regs) => { D.terr.forEach((t, i) => { t.name = lands[i]; }); D.regions.forEach((r, i) => { [r.name, r.bonus] = regs[i]; }); };
name(shores, ['Skarn', 'Ulmere', 'Hawkness', 'Brannoch', 'Tarn', 'Lantern', 'Highspire', 'Wexmoor', 'Dunmarrow', 'Fallow', 'Cairn', 'Ashmere', 'Kestrel', 'Crossing', 'Corrin Point', 'Loam', 'Barrow', 'Saltgate', 'Marrow', 'Eastering', 'Lowfen', 'Quill', 'Osk', 'Pellam', 'Smolder', 'Gorse', 'Heddle', 'Thornby', 'Ember', 'Ashfall'],
  [['Frosthold', 5], ['Vermeil', 5], ['The Sallows', 3], ['Midholt', 4], ['Auric', 3], ['Cinder', 2]]);
name(isles, ['Petrel Head', 'Limpet', 'Cormorant', 'Gannet', 'Saffron Bay', 'Clove', 'Whitecap', 'Breaker', 'Mooring', 'Gull Rock', 'Kittiwake', 'Nutmeg', 'Ginger Quay', 'Foam', 'Undertow', 'Riptide', 'Anchorage', 'Halyard', 'Mango Point', 'Tamarind', 'Coral Gate', 'Pearl', 'Bosun', 'Keel', 'Rudder', 'Papaya', 'Guava', 'Breadfruit', 'Lagoon', 'Conch'],
  [['Harbor', 4], ['Storm Coast', 4], ['Orchard', 4], ['Seabird', 3], ['Shell', 3], ['Spice', 3], ['Haven', 2]]);
name(ring, ['Flint', 'Hammerfell', 'Heron', 'Willow', 'Sedge', 'Summit', 'Forge', 'Bellows', 'Reed', 'Lily', 'Eyrie', 'Granite', 'Ridgeway', 'Lookout', 'Anvil', 'Scree', 'Goat Pass', 'Westgate', 'Millbrook', 'Orchardton', 'Dune', 'Oasis', 'Mirage', 'Copper', 'Tin', 'Furrow', 'Haywick', 'Barley', 'Rye', 'Caravan', 'Salt Pan', 'Sirocco', 'Camel Rock', 'Silver', 'Lead'],
  [['Farmlands', 6], ['Sands', 5], ['Highlands', 4], ['Ironworks', 3], ['Marsh', 3], ['Mines', 3]]);
// `old` maps are hidden from the picker but still load, so a saved game can be finished
export const MAPS = { world: { name: 'The World', note: '45 lands, eight regions', D: world }, earth: { old: true, D: earth }, shores: { name: 'Four Shores', note: '30 lands, a quicker game', D: shores }, isles: { name: 'Six Isles', note: '30 lands, all sea routes', D: isles }, ring: { name: 'The Horseshoe', note: '35 lands, one long front', D: ring } };
Object.values(MAPS).forEach(({ D }) => D.terr.forEach((t, i) => { t.id = i; t.rad ??= .6; }));
export let T, REG, LANES, LANEPTS, WRAP, BW, BH, WORLD;
export function setWorld(id) { if (!MAPS[id]) id = 'shores'; const D = MAPS[id].D; WORLD = id; T = D.terr; REG = D.regions; LANES = D.lanes; LANEPTS = D.lanePts; WRAP = D.wrap || []; BW = D.w; BH = D.h; return id; }
setWorld('world');
export const laneOf = (a, b) => LANES.findIndex(l => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a));
