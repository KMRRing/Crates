// Lading: a good's trade is shown (who exports it, who imports it, the biggest shipments, what a year of it is worth and
// what a tonne costs) and you pick which of four goods it is. The figures are CEPII's BACI for 2024 (kb/trade.js), the
// world's customs returns reconciled. Korbi, 25 Dec 2026: "A trade flow is shown, and the user can see which country
// exports/imports the good. Then the user has to choose between 4 goods what good has those trade figures."
// Easy deals well-known goods against goods of other kinds; Hard deals any good against three of its own family (wheat
// against barley, oats and rye) and hides the world total, leaving the price a tonne and the map. No page here: lading.js
// draws, lading-engine.js deals and scores, so the tests run it in Node.
import { GOODS } from "./kb/trade.js";

export const PER_RUN = 8;
export const FULL = 100;
export const STEPS = ["easy", "medium", "hard"];
/** Today's run is the same for everyone, whatever their level: two easy goods, three medium, three hard. */
export const DAILY_STEPS = ["easy", "easy", "medium", "medium", "medium", "hard", "hard", "hard"];
export const SOURCE = "World trade, 2024 · CEPII BACI";
export const BY_ID = new Map(GOODS.map(g => [g.id, g]));
export const SHOWN = 8;              // exporters and importers listed and shaded (a phone lists five, a short one four)
export const ARCS = 3;               // the biggest shipments drawn

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pickFrom = (list, rand) => list[Math.floor(rand() * list.length)];
function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- dealing ----------
/** The goods a level asks about: Easy the famous, Medium the known, Hard the rest (and some of the known). */
export const answers = level => GOODS.filter(g => (level === "easy" ? g.d === 1 : level === "medium" ? g.d <= 2 : g.d >= 2));
/**
 * The three wrong options for a good. Easy: well-known goods of other families, no two of one; Medium: one of its own family,
 * two of others; Hard: three of its own family where it has them (wheat: barley, oats, rye), else the nearest by value.
 */
export function optionsFor(g, level, rand) {
  const kin = GOODS.filter(o => o !== g && o.fam === g.fam), strangers = GOODS.filter(o => o.fam !== g.fam);
  const out = [];
  const take = (pool, n) => {
    for (const o of shuffle(pool, rand)) {
      if (out.length >= n) return;
      if (!out.includes(o) && (level !== "easy" || !out.some(x => x.fam === o.fam))) out.push(o);
    }
  };
  if (level === "hard") {
    take(kin, 3);
    if (out.length < 3) take([...strangers].sort((a, b) => Math.abs(Math.log(a.v / g.v)) - Math.abs(Math.log(b.v / g.v))).slice(0, 12), 3);
  } else if (level === "medium") {
    take(kin.filter(o => o.d <= 2), 1);
    take(strangers.filter(o => o.d <= 2), 3);
  } else take(strangers.filter(o => o.d <= 2), 3);
  return out.map(o => o.id);
}
/**
 * A run of eight goods: today's (the same for everyone: DAILY_STEPS) or one of your own at `level`. No two answers of a
 * family more than twice; `prefer`: goods to ask first (the learning piles' due ones); `avoid`: goods dealt lately, left out
 * while others will do.
 */
export function dealRun(seed, { level = "medium", daily = false, prefer = [], avoid = [] } = {}) {
  const rand = rng(seed), steps = daily ? DAILY_STEPS : Array(PER_RUN).fill(level), shun = new Set(avoid), used = [];
  const fits = g => !used.includes(g) && used.filter(u => u.fam === g.fam).length < 2;
  const wanted = prefer.map(id => BY_ID.get(id)).filter(Boolean);
  const rounds = steps.map(step => {
    let g = wanted.find(fits);
    if (g) wanted.splice(wanted.indexOf(g), 1);
    else {
      const all = answers(step).filter(fits), fresh = all.filter(x => !shun.has(x.id));
      g = pickFrom(fresh.length >= 4 ? fresh : all.length ? all : GOODS.filter(fits), rand);
    }
    used.push(g);
    return { id: g.id, level: step, options: shuffle([g.id, ...optionsFor(g, step, rand)], rand), pick: null, right: null };
  });
  return { rounds, index: 0, total: 0, over: false, daily, level: daily ? null : level };
}
/** Answers the round on the screen: true if right, null if it was already answered. */
export function guessIn(run, id) {
  const R = run.rounds[run.index];
  if (!R || R.pick || !R.options.includes(id)) return null;
  R.pick = id;
  R.right = id === R.id;
  if (R.right) run.total += FULL;
  return R.right;
}
/** On to the next good; the run is over after the last. */
export function nextIn(run) {
  if (!run.rounds[run.index]?.pick) return;
  if (run.index + 1 < run.rounds.length) run.index++;
  else run.over = true;
}
export const decided = run => run.rounds.length > 0 && run.rounds.every(R => R.pick);

// ---------- words ----------
/** $ million as people say it: "$1.32 trillion", "$50.6 billion", "$740 million". */
export function money(m) {
  if (m >= 1e6) return `$${(m / 1e6).toFixed(2).replace(/\.?0+$/, "")} trillion`;
  if (m >= 1000) return `$${(m / 1000).toFixed(m >= 1e4 ? 0 : 1).replace(/\.0$/, "")} billion`;
  return `$${Math.round(m)} million`;
}
/** What a tonne costs: "$552 a tonne", "$5,400 a tonne", "$2.1 million a tonne". */
export function perTonne(u) {
  if (u == null) return null;
  if (u >= 1e6) return `$${(u / 1e6).toFixed(u >= 1e7 ? 0 : 1).replace(/\.0$/, "")} million a tonne`;
  const r = u >= 1e4 ? Math.round(u / 1000) * 1000 : u >= 1000 ? Math.round(u / 100) * 100 : Math.round(u);
  return `$${r.toLocaleString("en")} a tonne`;
}
/** Tonnes a year, in thousands: "2.4 billion tonnes", "39.7 million tonnes", "373,000 tonnes". */
export function tonnes(k) {
  if (k == null) return null;
  if (k >= 1e6) return `${(k / 1e6).toFixed(1).replace(/\.0$/, "")} billion tonnes`;
  if (k >= 1000) return `${(k / 1000).toFixed(k >= 1e4 ? 0 : 1).replace(/\.0$/, "")} million tonnes`;
  return `${Math.max(1, Math.round(k)).toLocaleString("en")},000 tonnes`;
}
/** The facts line of a round: the world total and tonnage, except on Hard, and the price a tonne. */
export function factsOf(g, level) {
  return [level !== "hard" && `${money(g.v)} a year`, level !== "hard" && tonnes(g.t), perTonne(g.unit)].filter(Boolean);
}
/** The learning piles' question for a good that was missed: its traders, and the four goods. */
export function pileQuestion(R) {
  const g = BY_ID.get(R.id), list = xs => xs.slice(0, 3).map(([c, s]) => `${c} ${s}%`).join(", ");
  return {
    ask: "Lading · which good", prompt: `Exporters: ${list(g.ex)}. Importers: ${list(g.im)}. ${perTonne(g.unit) ?? ""} (2024)`.trim(),
    options: [g.name, ...R.options.filter(id => id !== g.id).map(id => BY_ID.get(id).name)], right: [0],
    note: `${g.name}: ${money(g.v)} traded in 2024; ${g.ex[0][0]} exported ${g.ex[0][1]}%, ${g.im[0][0]} imported ${g.im[0][1]}%.`,
    about: g.about ? [g.about] : [],
  };
}
