// Apex: the cities (kb/urban.js) are whole and their names unique where it matters; every box dealt is clearly led by its
// answer (a quarter bigger than the second, nothing bigger just outside its edge, never a ring city), the same seed deals the
// same run and today's is everyone's; every level and region fills a run; what's typed is read for the box (a name, another
// name, a slip, a city outside it); scoring for the biggest, the second, the third and the rest. Run: node tests/apex.mjs
const { URBAN } = await import("../kb/urban.js");
const { PER_RUN, POINTS, STEPS, DAILY_STEPS, SPEC, CITIES, BY_ID, dealRun, ranked, inside, edges, guessIn, nextIn, decided, rankIn, lookup, suggestions,
  said, short, pileQuestion, fold } = await import("../apex-engine.js");
const { REGIONS } = await import("../region-core.js");
const { same } = await import("./rtdb.js");
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };

// ---------- the cities ----------
check(URBAN.length >= 1800 && URBAN.every(c => c.pop >= 250 && Number.isFinite(c.lat) && Number.isFinite(c.lon) && c.name && c.country),
  `every city has a name, a country, a place and a figure (${URBAN.length})`);
check(new Set(URBAN.map(c => c.id)).size === URBAN.length, "every city's id is its own");
check(URBAN.every((c, i) => i === 0 || URBAN[i - 1].pop >= c.pop), "the cities are kept biggest first");
check(URBAN.every(c => !/[()]|M\.M\.A|  /.test(c.name)), "no name keeps the UN's brackets or abbreviations");
check(CITIES.every(c => c.regions.length), `every city is on a continent (${CITIES.filter(c => !c.regions.length).map(c => c.country).join(", ")})`);
for (const [name, want] of [["Tokyo", 30000], ["Osaka", 15000], ["New York", 15000], ["Mumbai", 15000]]) {
  const c = URBAN.find(x => x.name === name);
  check(c && c.pop > want, `${name} is in, at its UN size`);
}

// ---------- dealing ----------
const regions = REGIONS.map(([k]) => k);
let boxes = 0;
for (const level of STEPS) for (const region of regions) for (let s = 1; s <= 6; s++) {
  const run = dealRun(s * 104729 + level.length, { level, region });
  check(run.rounds.length === PER_RUN, `${level} ${region} fills a run of ${PER_RUN} (seed ${s})`);
  check(new Set(run.rounds.map(R => R.top[0])).size === run.rounds.length, `${level} ${region}: five different answers`);
  for (const R of run.rounds) {
    boxes++;
    const inBox = ranked(R.box), L = inBox[0], [w, e, south, north] = edges(R.box);
    check(L.id === R.top[0] && !L.ring, `the answer leads its box and is no ring city (${L.name})`);
    check(!inBox[1] || inBox[1].pop * 1.25 <= L.pop, `${L.name} is a quarter bigger than the second in its box (${inBox[1]?.name})`);
    check(ranked(R.box, 1.5)[0] === L, `nothing bigger than ${L.name} just outside its box`);
    check(w >= -180 && e <= 180 && R.box.s > 0, "a box keeps off the date line");
    check(same(R.top, inBox.slice(0, 5).map(c => c.id)) && R.count === inBox.length, "a round keeps its box's top five");
    if (region !== "world" && R.level === level) check(L.regions.includes(region), `${level} ${region}: ${L.name} is in the region`);
  }
}
check(boxes === STEPS.length * regions.length * 6 * PER_RUN, "every run dealt in full");
check(same(dealRun(42, { level: "hard" }), dealRun(42, { level: "hard" })) && !same(dealRun(42), dealRun(43)), "a seed deals the same run, another seed another");
{
  const a = dealRun(20261225, { daily: true }), b = dealRun(20261225, { daily: true, level: "hard", region: "europe" });
  check(same(a, b) && same(a.rounds.map(R => R.level), DAILY_STEPS), "today's run is the same whatever your level and region: easy to hard");
  const sizes = a.rounds.map(R => BY_ID.get(R.top[0]).pop);
  check(sizes[0] >= SPEC.easy.lead[0] && sizes[4] < SPEC.hard.lead[1], "today's starts on a big city and ends on a smaller one");
}
{
  const want = ["perth", "lagos", "lyon"], run = dealRun(9, { level: "medium", prefer: want });
  check(want.every(id => run.rounds.some(R => R.top[0] === id)), "the cities the learning piles want back answer boxes first");
  const avoid = leadersOf(dealRun(9, { level: "hard" })), again = dealRun(9, { level: "hard", avoid });
  check(!again.rounds.some(R => avoid.includes(R.top[0])), "cities dealt lately are left out");
}
function leadersOf(run) { return run.rounds.map(R => R.top[0]); }

// ---------- a guess ----------
{
  const run = dealRun(5, { level: "easy" }), R = run.rounds[0], top = R.top;
  check(rankIn(R, top[0]) === 1 && rankIn(R, top[1]) === 2, "the biggest ranks first, the second second");
  const far = CITIES.find(c => !inside(R.box, c));
  check(rankIn(R, far.id) === 0, "a city outside the box ranks nowhere");
  check(guessIn(run, top[1]) === POINTS[1] && run.total === POINTS[1] && guessIn(run, top[0]) === null, "the second scores in part, and a box is answered once");
  nextIn(run);
  check(run.index === 1 && guessIn(run, run.rounds[1].top[0]) === POINTS[0] && run.total === POINTS[0] + POINTS[1], "the biggest scores in full");
  for (let i = 2; i < PER_RUN; i++) { nextIn(run); guessIn(run, far.id); }
  check(decided(run) && !run.over, "five answered decide the run");
  nextIn(run);
  check(run.over && run.total === POINTS[0] + POINTS[1], "a city outside its box scores nothing, and the run is over after the fifth");
}

// ---------- what's typed ----------
{
  const box = dealRun(1, { level: "easy" }).rounds[0].box, near = (lon, lat) => ({ lon, my: Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)), s: 8 });
  check(lookup("Tokyo", box) === "tokyo" && lookup("tokio", box) === "tokyo" && lookup("  TOKYO ", box) === "tokyo", "a name, another name, any case");
  check(lookup("Bombay", box) === "mumbai" && lookup("Sao Paulo", box) === "sao-paulo" && lookup("München", box) === "munich", "old names, no accents and local ones");
  check(lookup("Kinshasha", box) === "kinshasa" && lookup("Lagoss", box) === "lagos" && lookup("Xx", box) === null, "a slip of a letter is forgiven; nonsense is no city");
  check(lookup("Hyderabad", near(78.5, 17.4)) === "hyderabad" && lookup("Hyderabad", near(68.4, 25.4)) === "hyderabad-pakistan", "of two cities by one name, the one in the box");
  check(lookup("Hyderabad, Pakistan", near(78.5, 17.4)) === "hyderabad-pakistan", "a country after a comma picks between them");
  check(lookup("San Jose", near(-84.1, 9.9)) === "san-jose-costa-rica" || BY_ID.get(lookup("San Jose", near(-84.1, 9.9)))?.country === "Costa Rica", "San José in Costa Rica's box is Costa Rica's");
  check(suggestions("Lag")[0]?.id === "lagos" && suggestions("L").length === 0, "suggestions from two letters, biggest first");
  check(fold("Saint-Étienne") === fold("St Etienne"), "Saint and St are the same");
}
check(said(17156) === "17.2 million" && said(1591) === "1.59 million" && said(3000) === "3 million" && said(640) === "640,000" && short(640) === "640k",
  "figures as people say them");
{
  const R = dealRun(3, { level: "medium" }).rounds[0], q = pileQuestion(R);
  check(q.options.length === Math.min(4, R.top.length) && q.right[0] === 0 && q.options[0].startsWith(BY_ID.get(R.top[0]).name), "a missed box goes on the piles as which of its top four is biggest");
}

console.log(bad ? `apex: ${bad} failed` : `apex: all passed (${boxes} boxes)`);
process.exit(bad ? 1 : 0);
