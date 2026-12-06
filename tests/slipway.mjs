// Slipway's rules (slipway-rules.js): each level has exactly one answer, the published answer is it, kinds and tools do what they say.
// Run: node tests/slipway.mjs
const R = await import("../slipway-rules.js");
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
// two cuts are the same when two cubes share a piece in one exactly when they do in the other
const same = (a, b) => a.every((v, i) => a.every((w, k) => (v === w) === (b[i] === b[k])));

// the cuts that make an answer: every joint between cubes that are in different pieces of it
const cutsFor = (lv, sol) => { const s = new Set(); R.neighbours(lv).forEach((nb, c) => nb.forEach(o => { if (c < o && sol[c] !== sol[o]) s.add(R.joint(c, o)); })); return s; };
for (const lv of R.LEVELS) {
  check(lv.sol.length === lv.n ** 3, `${lv.id} ${lv.name}: an answer for every cube`);
  check(R.judge(lv, new Set()).done === false, `${lv.id}: the whole block is not the answer`);
  check(R.judge(lv, cutsFor(lv, lv.sol)).done, `${lv.id}: cutting the published answer satisfies every clue`);
  const s = R.solutions(lv, 2);
  check(!s.aborted && s.sols.length === 1, `${lv.id}: exactly one answer (${s.nodes} steps)`);
  check(s.sols[0] && same(s.sols[0], lv.sol), `${lv.id}: the solver's answer is the published cut`);
}
// a shaped block (13 Nov 2026): air is no cube, so no tool reaches across it and no piece holds it
{
  const lv = R.LEVELS.find(l => l.sol.some(v => v < 0)), air = lv.sol.findIndex(v => v < 0), all = R.cubesOf(lv);
  check(!all.includes(air) && R.pieces(lv, new Set()).length === 1 && R.pieces(lv, new Set())[0].length === all.length, `shapes: ${lv.name}'s air is no cube, and its timber is one piece to start`);
  check(R.neighbours(lv)[air].length === 0 && R.neighbours(lv).every(o => !o.includes(air)), "shapes: air has no neighbours and is no one's neighbour");
  const ups = all.map(k => R.useTool(lv, "bore", 2, 1, k, new Set())).filter(Boolean);
  check(ups.every(op => op.add.every(j => R.jointCubes(j).every(c => all.includes(c)))), "shapes: a tool only ever cuts joints between cubes that are there");
  check(R.LEVELS.slice(0, 50).every((l, i, a) => !i || l.chapter >= a[i - 1].chapter), "the levels come chapter by chapter");
}
{
  const n = 3, k = cells => R.kindOf(n, cells.map(([x, y, z]) => R.at(n, x, y, z)));
  check(k([[0, 0, 0]]) === "cube" && k([[0, 0, 0], [1, 0, 0], [2, 0, 0]]) === "bar" && k([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]]) === "plank", "kinds: single, bar, plank");
  check(k([[0, 0, 0], [1, 0, 0], [0, 1, 0]]) === "bend" && k([[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]]) === "knot", "kinds: bends are flat, knots are not");
  check(k([...Array(8).keys()].map(i => [i & 1, i >> 1 & 1, i >> 2 & 1])) === "block", "kinds: a 2×2×2 is a block");
}
{
  const n = 3, c = R.at(n, 1, 1, 1), top = R.at(n, 1, 1, 2), none = new Set();
  // the chisel goes on a seam (22 Nov 2026): the edge of the top face toward +x is the joint to the cube beside it, once
  const beside = R.at(n, 2, 1, 2), chisel = R.useTool(n, "chisel", 2, 1, top, none, [1, 0, 0]);
  check(chisel.add.length === 1 && chisel.add[0] === R.joint(top, beside), "tools: a chisel on a seam of the top face breaks the joint to the cube beside it");
  check(R.useTool(n, "chisel", 2, 1, top, new Set(chisel.add), [1, 0, 0]) === null, "tools: and then has nothing left to break there");
  check(R.useTool(n, "chisel", 2, 1, top, none) === null && R.useTool(n, "chisel", 2, 1, top, none, [0, 0, 1]) === null, "tools: a chisel needs a seam across the face");
  check(R.useTool(n, "chisel", 2, 1, R.at(n, 2, 1, 2), none, [1, 0, 0]) === null, "tools: a seam on the block's own edge is no joint");
  // the saw goes on a seam too (23 Nov 2026) and cuts the whole plane under it, however deep, straight through the block
  const saw = R.useTool(n, "saw", 2, 1, top, none, [1, 0, 0]);
  check(saw.add.length === 9 && saw.add.every(k => { const [a, b] = k.split("-").map(Number).map(c => R.xyz(n, c)); return Math.min(a[0], b[0]) === 1 && Math.abs(a[0] - b[0]) === 1; }), "tools: a saw on a seam of the top face breaks the nine joints of the plane through it");
  check(R.useTool(n, "saw", 2, 1, top, new Set(saw.add), [1, 0, 0]) === null && R.useTool(n, "saw", 2, 1, top, none) === null && R.useTool(n, "saw", 2, 1, beside, none, [1, 0, 0]) === null, "tools: a saw needs a seam over a joint, and a plane not yet cut");
  const bore = R.useTool(n, "bore", 2, 1, c, none);
  check(bore.add.length === 12, `tools: a bore through the middle of a 3-block breaks the 12 joints beside its rod (${bore.add.length})`);
  check(R.pieces(n, new Set(bore.add)).length === 2 && R.pieces(n, new Set(bore.add)).some(p => p.length === 3), "tools: after a bore the rod is a piece of its own");
  // glue goes on a seam too (6 Dec 2026): the joint under it if cut, else the first cut one straight in behind it
  const edge = R.at(n, 2, 1, 2), below = new Set([R.joint(top, c)]), glue = R.useTool(n, "glue", 0, 1, edge, below, [0, 0, -1]);
  check(glue?.remove[0] === R.joint(top, c) && R.useTool(n, "glue", 0, 1, edge, none, [0, 0, -1]) === null && R.useTool(n, "glue", 0, 1, edge, below) === null,
    "tools: glue on a seam mends the first cut joint from it straight in, nothing where none is cut, and needs a seam");
  const under = new Set([R.joint(edge, R.at(n, 2, 1, 1)), R.joint(top, c)]);
  check(R.useTool(n, "glue", 0, 1, edge, under, [0, 0, -1]).remove[0] === R.joint(edge, R.at(n, 2, 1, 1)), "tools: glue mends the seam's own joint before any behind it");
  // the saw stopped part of the way (6 Dec 2026): the plane's joints from the tapped face in, that many layers deep and no deeper
  const shallow = R.useTool(n, "saw", 2, 1, top, none, [1, 0, 0], 1), two = R.useTool(n, "saw", 2, 1, top, none, [1, 0, 0], 2);
  const layer = k => Math.min(...k.split("-").map(Number).map(q => R.xyz(n, q)[2]));
  check(shallow.add.length === 3 && shallow.add.every(k => layer(k) === 2) && two.add.length === 6 && two.add.every(k => layer(k) >= 1), "tools: a saw dragged one cube in cuts the top layer of its plane, two cubes in the top two");
  check(R.useTool(n, "saw", 2, 1, top, none, [1, 0, 0], 3).add.length === 9 && R.useTool(n, "saw", 0, -1, R.at(n, 0, 1, 1), none, [0, 0, 1], 1).add.length === 3, "tools: as deep as the block is the whole plane; from a side face it goes in from that side");
}
// the tools come one at a time (11 Nov 2026, Korbi): each level has the tools met so far and at most one more (or, as a first
// lesson, only the new one), and a level that brings one in says what it does in its rule
{
  let met = new Set();
  for (const lv of R.LEVELS) {
    const offered = R.toolsOf(lv), fresh = offered.filter(t => !met.has(t));
    check(offered.length > 0 && (!lv.tools || lv.tools.every(t => R.TOOLS.includes(t))), `${lv.id}: offers known tools (${offered.join(", ")})`);
    check(fresh.length <= 1 && ([...met].every(t => offered.includes(t)) || offered.join() === fresh.join()), `${lv.id}: keeps the tools met so far, or has only its new one, and brings in at most one`);
    check(R.newTool(lv) === (fresh[0] ?? null) && (!fresh.length || new RegExp(fresh[0], "i").test(lv.rule || "")), `${lv.id}: a new tool is picked and its rule names it`);
    met = new Set([...met, ...offered]);
  }
  check(R.toolsOf(R.LEVELS[0]).length === 1, "the first level has one tool");
  check(met.size === R.TOOLS.length, "every tool is met");
  // the two cube tutorials are still cut with their one tool in a tap or three (since 13 Nov 2026 they come after the shaped book)
  const top = R.LEVELS.find(l => l.id === "s7"), corner = R.LEVELS.find(l => l.id === "s8"), n3 = top.n, saw = R.useTool(n3, "saw", 0, -1, R.at(n3, 0, 1, 2), new Set(), [0, 0, -1]);
  check(R.judge(top, new Set(saw.add)).done, `${top.id}: one saw on the seam under the top row cuts it`);
  let c = new Set();
  for (const side of [[-1, 0, 0], [0, 1, 0]]) for (const k of R.useTool(corner.n, "chisel", 2, 1, R.at(2, 1, 0, 1), c, side).add) c.add(k);
  for (const k of R.useTool(corner.n, "chisel", 1, -1, R.at(2, 1, 0, 1), c, [0, 0, -1]).add) c.add(k);
  check(R.judge(corner, c).done, `${corner.id}: three chisels on the 1's three inner seams cut it`);
}
// every level can be cut with the tools it offers (22 Nov 2026, Korbi: "some levels are actually impossible to solve"; Steps was one),
// and where a saw or a bore is to hand the chisel has strokes enough for the plan and SPARE more; that plan saws whole planes only
// (6 Dec 2026: a saw stopped part of the way is a cleverer way through, not a cut in every level's strokes)
for (const lv of R.LEVELS) {
  const p = R.plan(lv), whole = R.plan(lv, R.toolsOf(lv), { partial: false }), allow = R.chiselAllowance(lv), big = R.toolsOf(lv).some(t => t === "saw" || t === "bore");
  check(p.ok && whole.ok, `${lv.id} ${lv.name}: its tools can cut the answer, and so can they sawing whole planes only`);
  check(allow === (R.toolsOf(lv).includes("chisel") && big ? whole.chisel + R.SPARE : Infinity), `${lv.id}: the chisel has ${allow} strokes`);
}
// hints: doing what they say cuts the block; a cut through a piece is glued back first
for (const lv of R.LEVELS) {
  let now = new Set(), steps = 0; const texts = [];
  for (; steps < 20; steps++) {
    const h = R.hint(lv, now);
    if (!h) break;
    texts.push(h.text);
    for (const k of h.op.add) now.add(k);
    for (const k of h.op.remove) now.delete(k);
  }
  check(steps > 0 && R.judge(lv, now).done, `${lv.id}: following the hints cuts the block in ${steps} steps`);
  check(texts.every(t => /says|No number/.test(t)), `${lv.id}: every hint says which clue it uses`);
  // a cut through a piece of the answer: every joint of its first cube broken, so the cube is alone (when its piece has others)
  const sol = lv.sol, c0 = R.cubesOf(lv)[0], wrong = new Set(R.neighbours(lv)[c0].map(o => R.joint(c0, o)));
  if (sol.some((v, c) => c !== c0 && v === sol[c0])) { const h = R.hint(lv, wrong); check(h && /split|cut has/.test(h.text) && h.op.remove.length > 0, `${lv.id}: a cut through a piece is named before anything else`); }
}
if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log("all ok");
