// Apex: a square box on the world map; type the city inside it with the most people. The cities are the UN's urban
// agglomerations of 300,000 or more (kb/urban.js), each with the UN's figure for 2025, so the question names its measure
// and its source. A box is dealt around the city that is to be its answer and kept only if that city clearly leads it:
// a quarter bigger than the second, with nothing bigger hugging the box's edge just outside, and no ring city (New Taipei,
// Al Rayyan) as the answer. The biggest scores in full, the second and the third in part. Korbi, 25 Dec 2026: "Region was
// literally a bit square on the world map previously. So you have to learn where cities are."
// No page here: apex.js draws, apex-engine.js deals, scores and reads what was typed, so the tests run it in Node.
import { URBAN } from "./kb/urban.js";
import { REGION_OF } from "./chart-countries.js";
import { regionsOfPlace } from "./chart-engine.js";

export const PER_RUN = 5;
/** Points for the box's biggest, its second and its third; anything else, or a city outside the box, scores nothing. */
export const POINTS = [100, 50, 25];
export const FULL = POINTS[0];
export const STEPS = ["easy", "medium", "hard"];
/** Today's run is the same for everyone, whatever their level: two easy boxes, two medium, one hard. */
export const DAILY_STEPS = ["easy", "easy", "medium", "medium", "hard"];
export const SOURCE = "Urban area · UN, 2025 (2018 revision)";
export const SHOWN = 5;                               // the box's top five are pinned once it's answered

// a city's continent is its country's, as Chart has it (Russia and Turkey by their side of the Urals and the Bosphorus);
// the few countries the map has no outline for are placed here
const OTHER_REGIONS = { "Hong Kong": ["asia"], Macau: ["asia"], Singapore: ["asia"], Bahrain: ["asia"], "Puerto Rico": ["north-america"],
  "Trinidad and Tobago": ["north-america"], "Bosnia and Herzegovina": ["europe"] };
export const CITIES = URBAN.map(c => ({ ...c, regions: regionsOfPlace(c, REGION_OF).length ? regionsOfPlace(c, REGION_OF) : OTHER_REGIONS[c.country] || [] }));
export const BY_ID = new Map(CITIES.map(c => [c.id, c]));

// ---------- the box: a square on the Mercator map, `s` degrees of longitude across and as tall on screen ----------
const RAD = Math.PI / 180;
export const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));
export const unmerc = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD;
const wrap = d => ((d + 540) % 360) - 180;
/** Whether a city is in a box ({ lon, my, s }), grown `grow` times about its middle. */
export function inside(box, c, grow = 1) {
  const half = box.s * grow / 2;
  return Math.abs(wrap(c.lon - box.lon)) <= half && Math.abs(merc(c.lat) - box.my) <= half * RAD;
}
// the cities in 10° squares, so a box looks only at the squares it covers (dealing tries thousands of boxes)
const CELL = 10, cellOf = (lon, lat) => `${Math.floor(lon / CELL)}:${Math.floor(lat / CELL)}`, CELLS = new Map();
for (const c of CITIES) { const k = cellOf(c.lon, c.lat); (CELLS.get(k) || CELLS.set(k, []).get(k)).push(c); }
/** The cities in a box, biggest first. */
export function ranked(box, grow = 1) {
  const half = box.s * grow / 2, south = unmerc(box.my - half * RAD), north = unmerc(box.my + half * RAD), out = [];
  for (let x = Math.floor((box.lon - half) / CELL); x <= Math.floor((box.lon + half) / CELL); x++)
    for (let y = Math.floor(south / CELL); y <= Math.floor(north / CELL); y++)
      for (const c of CELLS.get(`${((x + 18) % 36 + 36) % 36 - 18}:${y}`) || []) if (inside(box, c, grow)) out.push(c);
  return out.sort((a, b) => b.pop - a.pop);
}
/** The box's edges in degrees: [west, east, south, north]. */
export const edges = box => [box.lon - box.s / 2, box.lon + box.s / 2, unmerc(box.my - box.s / 2 * RAD), unmerc(box.my + box.s / 2 * RAD)];

// ---------- dealing ----------
// lead: the answer's size, in thousands; km: the box's side on the ground at the answer's latitude. Easy boxes are wide and
// answered by famous cities, hard ones small and answered by provincial capitals and ports.
export const SPEC = {
  easy: { lead: [3000, Infinity], km: [700, 1600] },
  medium: { lead: [1000, 6000], km: [450, 1100] },
  hard: { lead: [300, 2000], km: [250, 700] },
};
const CLEAR = 1.25;           // the answer is at least this much bigger than the second
const EDGE = 1.5;             // and the biggest in the box grown this much (a quarter of its side out on each side)
const MIN_IN = { easy: 1, medium: 2, hard: 2 };   // an easy box may hold its answer alone (Perth); others have a second to tell apart
const APART_KM = 1000;        // a run's answers are this far apart at least

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function km(a, b) {
  const x = wrap(b.lon - a.lon) * RAD * Math.cos((a.lat + b.lat) / 2 * RAD), y = (b.lat - a.lat) * RAD;
  return 6371 * Math.hypot(x, y);
}
const inRegion = (c, region) => region === "world" || !region || c.regions.includes(region);
/** The cities that may answer a box of a level in a region. */
export const leaders = (level, region = "world") => CITIES.filter(c => !c.ring && c.pop >= SPEC[level].lead[0] && c.pop < SPEC[level].lead[1] && inRegion(c, region));

/** A box around `L` that L clearly leads, or null. */
export function boxAround(L, level, rand, min = MIN_IN[level]) {
  const { km: [k0, k1] } = SPEC[level], side = k0 + (k1 - k0) * rand(), s = side / (111.32 * Math.cos(L.lat * RAD));
  const box = { lon: L.lon + (rand() - 0.5) * 0.76 * s, my: merc(L.lat) + (rand() - 0.5) * 0.76 * s * RAD, s: +s.toFixed(4) };
  const [w, e, south, north] = edges(box);
  if (w < -180 || e > 180 || south < -70 || north > 75) return null;     // not across the date line, nor off the map's top
  const inBox = ranked(box);
  if (inBox[0] !== L || inBox.length < min || (inBox[1] && inBox[1].pop * CLEAR > L.pop)) return null;
  if (ranked(box, EDGE)[0] !== L) return null;
  return box;
}

/**
 * A pick from the leaders, each country's cities sharing a weight that grows as the root of their number: China's 400
 * don't crowd out the rest of the world, and a country of one city isn't dealt as often as China.
 */
function picker(pool) {
  const per = new Map();
  for (const c of pool) per.set(c.country, (per.get(c.country) || 0) + 1);
  const weights = pool.map(c => 1 / Math.sqrt(per.get(c.country))), total = weights.reduce((a, b) => a + b, 0);
  return rand => { let r = rand() * total; for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i]; } return pool.at(-1); };
}

/**
 * A run of five boxes: today's (the same for everyone: worldwide, DAILY_STEPS) or one of your own at `level` in `region`.
 * `prefer`: cities to answer boxes first, where they can (the learning piles' due ones); `avoid`: cities dealt lately, left
 * out while others will do. A region too small for five boxes at a level (Oceania has two cities of three million) takes
 * its boxes from the region's other levels, then lets its answers sit closer together, then goes worldwide.
 */
export function dealRun(seed, { level = "medium", region = "world", daily = false, prefer = [], avoid = [] } = {}) {
  const rand = rng(seed), steps = daily ? DAILY_STEPS : Array(PER_RUN).fill(level), where = daily ? "world" : region;
  const rounds = [], used = [], shun = new Set(avoid);
  const fits = (L, apart) => !used.includes(L) && !(apart && used.some(u => km(u, L) < APART_KM));
  const levelOf = L => STEPS.find(s => L.pop >= SPEC[s].lead[0] && L.pop < SPEC[s].lead[1]) || "hard";
  const wanted = prefer.map(id => BY_ID.get(id)).filter(c => c && !c.ring);
  const anyLevel = r => CITIES.filter(c => !c.ring && inRegion(c, r));
  for (const step of steps) {
    let made = null;
    for (const L of wanted.filter(c => fits(c, true))) {      // a due city answers a box of its size, or a smaller one if crowded (Lyon)
      for (const lv of STEPS.slice(STEPS.indexOf(levelOf(L))))
        for (let t = 0; t < 60 && !made; t++) { const box = boxAround(L, lv, rand, 1); if (box) made = { L, box, lv }; }
      if (made) { wanted.splice(wanted.indexOf(L), 1); break; }
    }
    // [pool, its answers kept apart, the box's level fixed by the step (else by the answer's own size)]
    const stages = [[leaders(step, where), true, true], [anyLevel(where), true, false], [anyLevel(where), false, false], [leaders(step), true, true]];
    for (const [all, apart, fixed] of stages) {
      if (made) break;
      const fresh = all.filter(c => !shun.has(c.id)), pool = (fresh.length >= 12 ? fresh : all).filter(c => fits(c, apart));
      if (!pool.length) continue;
      const pick = picker(pool);
      // a city picked gets thirty tries at a box: a city among many (Kano, Lyon) fits few boxes and an isolated one
      // (N'Djaména) nearly every one, and one try each would deal the isolated ones over and over
      for (let t = 0; t < 300 && !made; t++) {
        const L = pick(rand), lv = fixed ? step : levelOf(L);
        for (let k = 0; k < 30 && !made; k++) { const box = boxAround(L, lv, rand, fixed ? undefined : 1); if (box) made = { L, box, lv }; }
      }
    }
    if (!made) continue;                                      // never in practice (tests/apex.mjs deals hundreds of runs)
    used.push(made.L);
    rounds.push(freshRound(made.box, made.lv));
  }
  return { rounds, index: 0, total: 0, over: false, daily, level: daily ? null : level, region: where };
}
/** A box as a round: its top five kept as dealt (the figures are the kb's, which may be corrected later). */
export const freshRound = (box, level) => {
  const top = ranked(box);
  return { box, level, top: top.slice(0, SHOWN).map(c => c.id), count: top.length, guess: null, rank: null, points: 0 };
};

// ---------- a guess ----------
/** The rank of a city in a round's box: 1 for the biggest, 0 outside the box. */
export function rankIn(R, id) {
  const c = BY_ID.get(id);
  if (!c || !inside(R.box, c)) return 0;
  return ranked(R.box).indexOf(c) + 1;
}
/** Answers the round on the screen with a city: returns the points, or null if it was already answered. */
export function guessIn(run, id) {
  const R = run.rounds[run.index];
  if (!R || R.guess) return null;
  R.guess = id;
  R.rank = rankIn(R, id);
  R.points = POINTS[R.rank - 1] || 0;
  run.total += R.points;
  return R.points;
}
/** On to the next box; the run is over after the last. */
export function nextIn(run) {
  if (!run.rounds[run.index]?.guess) return;
  if (run.index + 1 < run.rounds.length) run.index++;
  else run.over = true;
}
export const decided = run => run.rounds.length > 0 && run.rounds.every(R => R.guess);

// ---------- what was typed ----------
/** Lower case, no accents, no punctuation: how names are compared. */
export const fold = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’`ʻ.]/g, "")
  .replace(/\bsaint\b/g, "st").replace(/[^a-z0-9]+/g, " ").trim();
const KEYS = new Map();             // a folded name -> the cities it names
for (const c of CITIES) for (const k of new Set([c.name, ...(c.aka || [])].map(fold))) if (k) (KEYS.get(k) || KEYS.set(k, []).get(k)).push(c);
const ALL_KEYS = [...KEYS.keys()];
const COUNTRY_KEYS = new Map(CITIES.map(c => [fold(c.country), c.country]));

function edits(a, b, cap) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...row) > cap) return cap + 1;
    prev = row;
  }
  return prev[b.length];
}
/**
 * The city a typed name means for a box: an exact name first, else one a slip away (a letter for a name of five or more,
 * two for one of nine or more). "Hyderabad, Pakistan" picks by country. Of several, the one in the box (the biggest there),
 * else the nearest to it. null if no city of 300,000 or more goes by that name.
 */
export function lookup(text, box) {
  let [name, country] = String(text || "").split(/,(?=[^,]*$)/).map(fold);
  if (country && !COUNTRY_KEYS.has(country)) { name = fold(text); country = null; }
  if (!name) return null;
  let found = KEYS.get(name) || [];
  if (!found.length) {
    const cap = name.length >= 9 ? 2 : name.length >= 5 ? 1 : 0;
    if (cap) {
      let best = cap + 1;
      for (const k of ALL_KEYS) {
        const d = edits(name, k, Math.min(cap, best));
        if (d < best) { best = d; found = [...KEYS.get(k)]; } else if (d === best && d <= cap) found.push(...KEYS.get(k));
      }
      if (best > cap) found = [];
    }
  }
  if (country) found = found.filter(c => fold(c.country) === country);
  if (!found.length) return null;
  const centre = box ? { lon: box.lon, lat: unmerc(box.my) } : null;
  const inBox = box ? found.filter(c => inside(box, c)).sort((a, b) => b.pop - a.pop) : [];
  if (inBox.length) return inBox[0].id;
  return (centre ? [...found].sort((a, b) => km(centre, a) - km(centre, b)) : [...found].sort((a, b) => b.pop - a.pop))[0].id;
}
/** The suggestions for what's been typed: cities whose name or another name starts with it, then contains it, biggest first. */
export function suggestions(text, n = 6) {
  const t = fold(text);
  if (t.length < 2) return [];
  const starts = [], within = [];
  for (const [k, cs] of KEYS) {
    if (k.startsWith(t)) starts.push(...cs);
    else if (t.length >= 3 && k.includes(` ${t}`)) within.push(...cs);
  }
  const seen = new Set(), out = [];
  for (const c of [...starts.sort((a, b) => b.pop - a.pop), ...within.sort((a, b) => b.pop - a.pop)]) {
    if (seen.has(c.id)) continue;
    seen.add(c.id); out.push(c);
    if (out.length >= n) break;
  }
  return out;
}

// ---------- words ----------
/** A figure in thousands as people say it: "17.2 million", "640,000". */
export const said = k => (k >= 1000 ? `${(k / 1000).toFixed(k >= 10000 ? 1 : 2).replace(/\.?0+$/, "")} million` : `${Math.round(k)},000`);
/** The same, short, for a list or a pin: "17.2m", "640k". */
export const short = k => (k >= 1000 ? `${(k / 1000).toFixed(1)}m` : `${Math.round(k)}k`);
/** The learning piles' question for a box that was missed: which of the box's top four is the biggest. */
export function pileQuestion(R) {
  const top = R.top.slice(0, 4).map(id => BY_ID.get(id)), L = top[0];
  return {
    ask: "Apex · the biggest city", prompt: `Which of these has the most people? (${SOURCE.replace(" · ", ", ")})`,
    options: top.map(c => `${c.name}, ${c.country}`), right: [0],
    note: `${L.name}: about ${said(L.pop)} in its urban area${top[1] ? `; ${top[1].name}, ${said(top[1].pop)}` : ""}.`,
    about: top.map(c => c.about).filter(Boolean),
  };
}
