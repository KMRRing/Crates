// Lading: every good (kb/trade.js) has its year's figures whole (a total, shares that add up to no more than the whole, flows
// no bigger than their exporter's share), names unique, no customs code counted in two goods; every trader is a place the
// map can show; a run deals eight different goods with four different options each, the right family of options for its
// level, the same for a seed and today's the same for everyone; scoring and the words for money, prices and tonnes.
// Run: node tests/lading.mjs
const { GOODS } = await import("../kb/trade.js");
const { PER_RUN, FULL, STEPS, DAILY_STEPS, BY_ID, dealRun, optionsFor, guessIn, nextIn, decided, rng, money, perTonne, tonnes, factsOf, pileQuestion } = await import("../lading-engine.js");
const { same } = await import("./rtdb.js");
const { CAPITALS } = await import("../lading-places.js");
const { project, WORLD, placeOf, framing, arrowCurves, screen, rolesOf, rampOf } = await import("../lading-map.js");
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };

// ---------- the goods ----------
check(GOODS.length >= 250, `enough goods (${GOODS.length})`);
check(new Set(GOODS.map(g => g.id)).size === GOODS.length && new Set(GOODS.map(g => g.name.toLowerCase())).size === GOODS.length, "every good's id and name is its own");
check(GOODS.every((g, i) => i === 0 || GOODS[i - 1].v >= g.v), "the goods are kept biggest first");
const codes = new Map(), clash = [];
for (const g of GOODS) for (const c of g.hs) {
  for (const [other, owner] of codes) if (owner !== g.id && (other.startsWith(c) || c.startsWith(other)) && !(g.not || []).some(n => other.startsWith(n)) && !(BY_ID.get(owner).not || []).some(n => c.startsWith(n))) clash.push(`${g.id} ${c} / ${owner} ${other}`);
  codes.set(c, g.id);
}
check(!clash.length, `no customs code in two goods (${clash.slice(0, 4).join("; ")})`);
for (const g of GOODS) {
  const sum = xs => xs.reduce((a, [, s]) => a + s, 0);
  check(g.v > 0 && g.ex.length >= 3 && g.im.length >= 3 && sum(g.ex) <= 100.5 && sum(g.im) <= 100.5, `${g.id}: a total and top traders whose shares fit in the whole`);
  check(g.ex.every((x, i) => i === 0 || g.ex[i - 1][1] >= x[1]) && g.im.every((x, i) => i === 0 || g.im[i - 1][1] >= x[1]), `${g.id}: traders biggest first`);
  check(g.flows.length >= 1 && g.flows.every(([a, , v]) => v <= g.v * ((g.ex.find(x => x[0] === a)?.[1] ?? 100) + 0.06) / 100 + 1), `${g.id}: no flow bigger than its exporter's whole share`);
  check(["d", "fam"].every(k => g[k] != null) && [1, 2, 3].includes(g.d), `${g.id}: a family and how famous`);
}
const traders = [...new Set(GOODS.flatMap(g => [...g.ex, ...g.im].map(([c]) => c).concat(g.flows.slice(0, 3).flatMap(([a, b]) => [a, b]))))];
const lost = traders.filter(c => !CAPITALS[c]);
check(!lost.length, `every trader shown has a capital for its pin and arrows (${lost.join(", ")})`);
check(traders.every(c => placeOf(c)?.flag), "every trader shown has a flag for its pin");
check(Object.values(CAPITALS).every(([, lon, lat]) => Math.abs(lon) <= 180 && Math.abs(lat) <= 90), "every capital is on the globe");
const fams = new Map();
for (const g of GOODS) fams.set(g.fam, (fams.get(g.fam) || 0) + 1);
check([...fams.values()].every(n => n >= 4), "every family has four goods at least, so Hard's options are all kin");

// ---------- the map ----------
{
  const [x0] = project(-180, 0), [x1] = project(180, 0), [, top] = project(0, 90), [, foot] = project(0, -90);
  check(Math.abs(x1 - 2.7064) < 1e-3 && Math.abs(x0 + x1) < 1e-9 && Math.abs(top + 1.3173) < 1e-3 && Math.abs(foot - 1.3173) < 1e-3, "Equal Earth: the world ±2.7064 by ±1.3173, north up");
  check(Math.abs(WORLD.w - 2 * x1) < 1e-9, "the world's width is the projection's");
  const view = screen({ cx: 0, cy: 0, z: 1 }, 600, 300);
  check(arrowCurves(placeOf("United States"), placeOf("China"), view).length === 2 && arrowCurves(placeOf("Brazil"), placeOf("China"), view).length === 1,
    "an arrow takes the short way, across the date line where that's shorter (the United States to China over the Pacific)");
  check(framing(BY_ID.get("apples"), 600, 300).z === 1 && framing(BY_ID.get("durians"), 600, 300).z >= 1.8, "a good traded worldwide opens on the world; durians on South-East Asia");
  const r = rolesOf(BY_ID.get("chips"));
  check(r.get("China").shares.ex && r.get("China").shares.im && ["ex", "im"].includes(r.get("China").side), "a country in both lists keeps both shares");
  check(rampOf("ex", 1) !== rampOf("ex", 0.1) && rampOf("im", 1) !== rampOf("ex", 1), "two ramps, deeper for a bigger share");
}

// ---------- dealing ----------
for (const level of STEPS) for (let s = 1; s <= 40; s++) {
  const run = dealRun(s * 7919 + level.length, { level });
  check(run.rounds.length === PER_RUN && new Set(run.rounds.map(R => R.id)).size === PER_RUN, `${level}: eight different goods (seed ${s})`);
  for (const R of run.rounds) {
    const g = BY_ID.get(R.id), others = R.options.filter(id => id !== R.id).map(id => BY_ID.get(id));
    check(R.options.length === 4 && new Set(R.options).size === 4 && R.options.includes(R.id), `${level}: four different options with the answer among them`);
    if (level === "easy") check(g.d === 1 && others.every(o => o.fam !== g.fam && o.d <= 2) && new Set(others.map(o => o.fam)).size === 3, `easy: ${g.name} famous, against known goods of three other families`);
    if (level === "medium") check(g.d <= 2 && others.filter(o => o.fam === g.fam).length === 1, `medium: ${g.name} against one of its own family`);
    if (level === "hard") check(g.d >= 2 && others.every(o => o.fam === g.fam), `hard: ${g.name} against three of its own family`);
  }
  check(Object.values(run.rounds.reduce((m, R) => { const f = BY_ID.get(R.id).fam; m[f] = (m[f] || 0) + 1; return m; }, {})).every(n => n <= 2), `${level}: no family more than twice a run`);
}
check(same(dealRun(42), dealRun(42)) && !same(dealRun(42), dealRun(43)), "a seed deals the same run, another seed another");
{
  const a = dealRun(20261225, { daily: true }), b = dealRun(20261225, { daily: true, level: "hard" });
  check(same(a, b) && same(a.rounds.map(R => R.level), DAILY_STEPS), "today's run is the same whatever your level: easy to hard");
  const want = ["cork", "saffron", "helium"], run = dealRun(5, { level: "easy", prefer: want });
  check(same(run.rounds.slice(0, 3).map(R => R.id), want), "the goods the learning piles want back come first");
  const avoid = dealRun(5, { level: "medium" }).rounds.map(R => R.id);
  check(!dealRun(5, { level: "medium", avoid }).rounds.some(R => avoid.includes(R.id)), "goods dealt lately are left out");
}
check(optionsFor(BY_ID.get("wheat"), "hard", rng(1)).every(id => BY_ID.get(id).fam === "grains"), "Hard puts wheat against other grains");

// ---------- scoring ----------
{
  const run = dealRun(9, { level: "medium" }), R = run.rounds[0], wrong = R.options.find(id => id !== R.id);
  check(guessIn(run, "not-an-option") === null && guessIn(run, wrong) === false && run.total === 0 && guessIn(run, R.id) === null, "a wrong pick scores nothing, and a good is answered once");
  nextIn(run);
  check(guessIn(run, run.rounds[1].id) === true && run.total === FULL, "the right one scores in full");
  for (let i = 2; i < PER_RUN; i++) { nextIn(run); guessIn(run, run.rounds[i].id); }
  check(decided(run) && !run.over, "eight answered decide the run");
  nextIn(run);
  check(run.over && run.total === FULL * (PER_RUN - 1), "the run is over after the eighth");
  const q = pileQuestion(R);
  check(q.options.length === 4 && q.right[0] === 0 && q.options[0] === BY_ID.get(R.id).name, "a missed good goes on the piles with its four options");
}

// ---------- words ----------
check(money(1324233) === "$1.32 trillion" && money(50600) === "$51 billion" && money(8100) === "$8.1 billion" && money(740) === "$740 million", `money as people say it (${money(50600)})`);
check(perTonne(552) === "$552 a tonne" && perTonne(5442) === "$5,400 a tonne" && perTonne(2127428) === "$2.1 million a tonne" && perTonne(63160829) === "$63 million a tonne" && perTonne(null) === null, "the price a tonne");
check(tonnes(2397001) === "2.4 billion tonnes" && tonnes(39696) === "40 million tonnes" && tonnes(7700) === "7.7 million tonnes" && tonnes(373) === "373,000 tonnes", "tonnes a year");
{
  const g = BY_ID.get("coffee");
  check(factsOf(g, "easy").length === 3 && factsOf(g, "hard").length === 1 && factsOf(g, "hard")[0].includes("a tonne"), "Hard keeps back the total and the tonnage, not the price");
}

console.log(bad ? `lading: ${bad} failed` : `lading: all passed (${GOODS.length} goods)`);
process.exit(bad ? 1 : 0);
