// Spyglass: only pictures that may be shown are in the pools (no painter who died after 1955, none painted after 1930);
// a run is five pictures dealt by level, the same for a seed, no answer twice; a picture sharpens steadily from a blurred
// small crop to the whole; a right answer is worth less the later it comes, and there is one answer to a picture; typed guesses
// are forgiving of case, accents, surnames and the usual short names, and of nothing else, and a typed name that names nothing of
// its kind is a slip, not an answer.
// Run: node tests/spyglass.mjs
const E = await import("../spyglass-engine.js");
const { MATHS: ART } = await import("../art-bank.js");
const { MATHS: FLAGS } = await import("../flags-bank.js");
const { COUNTRIES, REGION_OF } = await import("../chart-countries.js");
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };

// ---------- the pools ----------
const paint = E.paintings(ART), flag = E.flags(FLAGS), outline = E.outlines(COUNTRIES, REGION_OF), pools = { painting: paint, flag, outline };
check(paint.length >= 150, `paintings left after the licence filter (${paint.length})`);
check(paint.every(p => p.year <= 1930 && !E.LATE.has(p.answer)), "no painting after 1930 or by a painter in LATE");
for (const name of ["Pablo Picasso", "Salvador Dalí", "Andy Warhol", "Frida Kahlo", "Edward Hopper"]) check(!paint.some(p => p.answer === name), `${name} is out`);
for (const name of ["Leonardo da Vinci", "Claude Monet", "Vincent van Gogh", "Henri Matisse", "Wassily Kandinsky"]) check(paint.some(p => p.answer === name), `${name} is in`);
check(paint.every(p => p.options.includes(p.answer) && new Set(p.options).size === p.options.length), "every painting's options hold its answer once");
check(flag.length >= 110 && flag.every(f => f.options.includes(f.answer)), `flags (${flag.length}), each among its options`);
check(outline.length >= 60 && outline.length <= 160, `outlines (${outline.length}): the larger countries only`);
check(outline.some(o => o.name === "France") && !outline.some(o => o.name === "Luxembourg"), "France has an outline worth showing, Luxembourg not");
check(new Set(outline.map(o => o.name)).size === outline.length, "no outline twice");

// ---------- a deal ----------
for (const level of E.LEVELS) for (const seed of [1, 2, 3, 99]) {
  const run = E.dealRun(seed, level, pools), again = E.dealRun(seed, level, pools);
  check(run.items.length === E.ROUNDS, `${level} ${seed}: five pictures`);
  check(JSON.stringify(run) === JSON.stringify(again), `${level} ${seed}: the same seed, the same run`);
  const kinds = run.items.map(i => i.kind).sort().join();
  check(kinds === "flag,flag,outline,painting,painting", `${level} ${seed}: two paintings, two flags, an outline (${kinds})`);
  check(new Set(run.items.map(i => i.answer)).size === E.ROUNDS, `${level} ${seed}: no answer twice`);
  for (const i of run.items) {
    check(i.options.length === E.CHOICES[level], `${level}: ${i.answer} has ${i.options.length} options`);
    check(!E.CHOICES[level] || (i.options.includes(i.answer) && new Set(i.options).size === i.options.length), `${level}: ${i.answer} is among its options once`);
    check(i.cx >= 0.3 && i.cx <= 0.7 && i.cy >= 0.3 && i.cy <= 0.7, `${level}: the first look is near the middle`);
  }
}
check(E.dealRun(1, "medium", pools).items.every(i => i.options.length === 4), "medium: four options");
check(E.names(pools, "flag", "Germany") && E.names(pools, "outline", "france") && E.names(pools, "painting", "Monet"), "a country or a painter is an answer");
check(!E.names(pools, "flag", "Germny") && !E.names(pools, "painting", "Monnet"), "a misspelt name is not, and costs nothing");
check(E.dealRun(1, "hard", pools).items.every(i => i.options.length === 0), "hard: none, typed");
check(JSON.stringify(E.dealRun(1, "easy", pools)) !== JSON.stringify(E.dealRun(2, "easy", pools)), "another seed, another run");
check(E.dealRun(5, "easy", pools).items.filter(i => i.kind === "flag").every(i => i.lv === "ea"), "easy flags are the well known ones");
check(E.dealRun(5, "hard", pools).items.filter(i => i.kind === "flag").every(i => i.lv !== "ea"), "hard flags are not");

// ---------- sharpening ----------
let last = E.focus(0);
check(last.res <= 8 && last.zoom <= 0.31, `it starts blurred and close (${last.res} px, ${last.zoom})`);
for (let k = 1; k <= 20; k++) { const f = E.focus(k / 20); check(f.res >= last.res && f.zoom >= last.zoom, `sharpening never reverses (${k}/20)`); last = f; }
check(last.res === 640 && Math.abs(last.zoom - 1) < 1e-9, "at the end it is sharp and whole");
check(E.focus(-1).res === E.focus(0).res && E.focus(9).res === 640, "outside its time it stays at its ends");
check(E.fraction(E.DEAD, "easy") === 0 && E.fraction(E.DEAD + (25 - E.DEAD) / 2, "easy") === 0.5 && E.fraction(1, "easy") === 0 && E.fraction(99, "hard") === 1 && E.fraction(-3, "easy") === 0, "the fraction of the time gone, 0 to 1");

// ---------- scoring ----------
check(E.spent(0, "easy", 0.6) === 0.6 && E.spent(E.DEAD + (25 - E.DEAD) * 0.5, "easy", 0.6) === 1 && E.spent(E.DEAD + (25 - E.DEAD) * 0.2, "easy", 0.6) === 0.8, "a push is charged at once, then the clock adds to it up to the whole");
check(E.worth(0) === 100 && E.worth(1) === 10 && E.worth(0.5) === 55, "100 falling to 10");
// one answer to a picture, and fewer to choose from (6 Dec 2026, Korbi: guessing "too cheap", "too many options")
check(E.CHOICES.easy === 3 && E.CHOICES.medium === 4 && E.CHOICES.hard === 0, "three options on Easy, four on Medium, typed on Hard");
check(E.worth(0.2) > E.worth(0.4), "earlier is worth more");

// ---------- typed answers ----------
const who = name => ({ kind: "painting", answer: name }), country = name => ({ kind: "flag", answer: name });
check(E.matches(who("Leonardo da Vinci"), "leonardo da vinci") && E.matches(who("Leonardo da Vinci"), "da Vinci") && E.matches(who("Leonardo da Vinci"), "Leonardo") && E.matches(who("Leonardo da Vinci"), "vinci"), "Leonardo by full name, da Vinci, Leonardo or vinci");
check(E.matches(who("Vincent van Gogh"), "Van Gogh") && E.matches(who("Vincent van Gogh"), "gogh") && E.matches(who("Vincent van Gogh"), "Vincent van Gogh"), "van Gogh");
check(E.matches(who("Albrecht Dürer"), "durer") && E.matches(who("Albrecht Dürer"), "Dürer"), "Dürer with or without the umlaut");
check(E.matches(who("Hans Holbein the Younger"), "Holbein") && E.matches(who("Pieter Bruegel the Elder"), "bruegel"), "the Younger and the Elder are optional");
check(paint.every(p => E.matches(p, p.answer) && p.options.filter(o => E.matches(p, o)).length === 1), "every option is accepted as itself, and only the right one: a painter named with \"the Elder\" or \"the Younger\" included (Bruegel was once marked wrong)");
check(E.matches(who("Henri de Toulouse-Lautrec"), "Toulouse-Lautrec") && E.matches(who("Henri de Toulouse-Lautrec"), "lautrec"), "Toulouse-Lautrec");
check(E.matches(who("Jean-Auguste-Dominique Ingres"), "Ingres"), "Ingres");
check(E.matches(who("Michelangelo"), "Michelangelo") && !E.matches(who("Michelangelo"), "Michel"), "a single name must be whole");
check(!E.matches(who("Claude Monet"), "Claude") && !E.matches(who("Claude Monet"), "Manet") && !E.matches(who("Claude Monet"), ""), "a first name alone is not enough; a near miss is a miss");
check(!E.matches(who("Pieter de Hooch"), "pieter") && E.matches(who("Pieter de Hooch"), "de Hooch") && E.matches(who("Pieter de Hooch"), "hooch"), "de Hooch");
check(E.matches(country("United States"), "USA") && E.matches(country("United States"), "the united states") && E.matches(country("Czech Republic"), "Czechia") && E.matches(country("Czechia"), "Czech Republic"), "the usual short names of countries");
check(E.matches(country("Côte d'Ivoire"), "cote d'ivoire") && E.matches(country("Côte d'Ivoire"), "Ivory Coast"), "Côte d'Ivoire either way");
check(!E.matches(country("Niger"), "Nigeria") && !E.matches(country("Guinea"), "Guinea-Bissau") && !E.matches(country("Sudan"), "South Sudan"), "countries that are almost each other are not");
check(E.matches(country("Turkey"), "  TURKEY  "), "case and spaces don't matter");
// every painter in the pool can be typed by surname, and no two painters in it share a typed name
const owner = new Map();
for (const p of paint) for (const n of E.painterNames(p.answer)) { const had = owner.get(n); check(!had || had === p.answer, `"${n}" names two painters (${had}, ${p.answer})`); owner.set(n, p.answer); }

// buildings (Punt's architecture bank), and the Pictures row and the narrowed pools (Korbi, 9 Nov 2026)
const { MATHS: ARCH } = await import("../arch-bank.js");
const build = E.buildings(ARCH), allPools = { painting: paint, building: build, flag, outline };
check(build.length >= 60 && build.every(b => b.pic && b.answer && b.kind === "building") && new Set(build.map(b => b.answer)).size === build.length, `${build.length} buildings, each with a picture and its name`);
for (const level of E.LEVELS) {
  const mixed = E.dealRun(5, level, allPools), kinds = mixed.items.map(i => i.kind).sort().join();
  check(mixed.items.length === 5 && kinds === "building,flag,flag,outline,painting", `a run of every kind at ${level}: ${kinds}`);
  for (const only of ["painting", "building", "flag", "outline"]) check(E.dealRun(9, level, allPools, only).items.every(i => i.kind === only) && E.dealRun(9, level, allPools, only).items.length === 5, `Pictures: only ${only} at ${level}`);
}
// museum objects (Korbi, 20 Nov 2026; 6 Dec 2026: most of them gone, the famous pieces named directly, the rest by culture, all under Art):
// pictures from sources that waive every right, each with a caption; a famous piece typed by its other names; its options other famous
// pieces, a culture's other cultures; a run of all six kinds is five of them, never the same answer twice
const { OBJECTS, ALSO } = await import("../spyglass-objects.js");
const obj = E.objects(OBJECTS, ALSO), named = obj.filter(o => o.named), cultures = new Set(obj.filter(o => !o.named).map(o => o.answer));
const FREE = /^https:\/\/(openaccess-cdn\.clevelandart\.org\/|upload\.wikimedia\.org\/wikipedia\/commons\/|quod\.lib\.umich\.edu\/cgi\/i\/image\/api\/image\/aict:|www\.livius\.org\/storage\/)/;
check(obj.every(o => FREE.test(o.pic) && o.caption && o.region && [1, 2, 3].includes(o.d)) && new Set(obj.map(o => o.id)).size === obj.length, `${obj.length} objects, each a free picture with a caption, none twice`);
check(named.length >= 12 && ["Bust of Nefertiti", "Rosetta Stone", "Ishtar Gate"].every(n => named.some(o => o.answer === n)) && cultures.size >= 8, `${named.length} famous pieces (Nefertiti, the Rosetta Stone, the Ishtar Gate among them) and ${cultures.size} cultures`);
const gate = named.find(o => o.answer === "Ishtar Gate");
check(E.matches(gate, "gate of Babylon") && E.matches(gate, "the Ishtar Gate") && !E.matches(gate, "Babylonian"), "a famous piece is named, by its other names too, not by its culture");
for (const level of ["easy", "medium"]) for (const seed of [1, 2, 3]) {
  const run = E.dealRun(seed, level, { object: obj }, "object").items;
  check(run.every(i => i.options.every(o => obj.some(p => p.answer === o && !!p.named === !!i.named))), `${level} ${seed}: a famous piece's options are famous pieces, a culture's cultures`);
}
check(E.dealRun(5, "medium", { painting: paint, object: obj }, ["painting", "object"]).items.map(i => i.kind).sort().join() === "object,object,painting,painting,painting", "Art deals paintings and objects in turn");
const egypt = obj.find(o => o.answer === "Ancient Egypt");
check(E.matches(egypt, "egyptian") && E.matches(egypt, "Ancient Egypt") && !E.matches(egypt, "Greek"), "an object's culture typed by its other names, and not another's");
for (const level of E.LEVELS) {
  const six = E.dealRun(11, level, { ...allPools, object: obj }), kinds = new Set(six.items.map(i => i.kind));
  check(six.items.length === 5 && kinds.size >= 4 && new Set(six.items.map(i => i.answer)).size === 5, `a run of all six kinds at ${level}: ${[...kinds]}`);
  const only = E.dealRun(12, level, { object: obj }, "object").items;
  check(only.length === 5 && only.every(i => i.kind === "object" && (i.options.includes(i.answer) && new Set(i.options).size === i.options.length || !i.options.length)) && new Set(only.map(i => i.answer)).size === 5, `Pictures: only objects at ${level}, five cultures, no option twice`);
}
const noArt = E.dealRun(3, "easy", { ...allPools, painting: [], building: [] });
check(noArt.items.length === 5 && noArt.items.every(i => i.kind === "flag" || i.kind === "outline"), "a pool left empty (a region has no paintings) leaves the mix");
check(E.dealRun(3, "easy", allPools, "painting").items.map(i => i.answer).join() === E.dealRun(3, "easy", allPools, "painting").items.map(i => i.answer).join(), "the same seed deals the same run");

// the museums' paintings (Korbi, 24 Nov 2026: "more art for spyglass"; 20 Dec 2026: "as much art from recent artists as possible"): CC0
// images from Cleveland and the National Gallery of Art by painters a player may know, painted by 1930 by a painter who died by 1955, none
// twice, nor a painting Punt's bank already shows; typed by the painter's names; dealt with the bank's
const { PAINTINGS } = await import("../spyglass-art.js");
const museum = E.museumPaintings(PAINTINGS), bankTitles = new Set(paint.map(p => p.caption.split(",")[0].toLowerCase()));
check(museum.length >= 500 && museum.every(p => /^https:\/\/(openaccess-cdn\.clevelandart\.org\/|api\.nga\.gov\/iiif\/[0-9a-f-]+\/full\/!640,640\/0\/default\.jpg$)/.test(p.pic) && p.direct && p.caption && p.year <= 1930 && !E.LATE.has(p.answer) && [3, 4, 5].includes(p.d)),
  `${museum.length} museum paintings, each a CC0 museum image painted by 1930 by a painter out of copyright`);
check(museum.filter(p => p.year >= 1860).length >= 400, "most of them from the last 150 years");
check(new Set(museum.map(p => p.id)).size === museum.length && new Set(museum.map(p => p.pic)).size === museum.length && museum.every(p => !bankTitles.has(p.caption.split(",")[0].toLowerCase())),
  "no museum painting twice, nor one the bank already shows");
check(museum.every(p => E.matches(p, p.answer) && E.matches(p, E.painterNames(p.answer).at(-1))), "a museum painting's painter typed in full or by surname");
const both = { painting: [...paint, ...museum] };
for (const level of E.LEVELS) {
  const run = E.dealRun(21, level, both, "painting").items;
  check(run.length === 5 && new Set(run.map(i => i.answer)).size === 5 && run.every(i => !i.options.length || i.options.includes(i.answer) && new Set(i.options).size === i.options.length), `paintings from the bank and the museum dealt together at ${level}`);
}
// on Medium a painting's options are painters of its own time where there are any (20 Dec 2026)
const yearOf = name => both.painting.filter(p => p.answer === name).map(p => p.year);
const monet = museum.find(p => p.answer === "Claude Monet"), opts = E.choicesFor({ ...monet, options: undefined }, 4, both.painting, () => 0.5, true);
check(opts.includes("Claude Monet") && opts.filter(o => o !== "Claude Monet").every(o => yearOf(o).some(y => Math.abs(y - monet.year) <= 40)), `a Monet's options on Medium are of its time: ${opts.join(", ")}`);

if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log(`spyglass: ${paint.length} paintings and ${museum.length} from the museum, ${flag.length} flags, ${outline.length} outlines and ${obj.length} objects, runs dealt at every level, sharpening and scoring and typed answers checked`);
