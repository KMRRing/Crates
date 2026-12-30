// Orrery: four brass hoops on an axle round a sun, planets of four colours strung on them (orrery-3d.js draws it; flat,
// in orrery-flat.js, where there's no WebGL), every hoop always going, stepping on a beat. Tap a hoop to choose it (tap
// it again, or anywhere that isn't a hoop or a button, to let it go), and the four buttons under the orrery set it (or,
// with none chosen, every hoop) going
// a slot (a place on the hoop) or two on every beat, clockwise as the hoop is
// seen on the right and anticlockwise on the left. Under them, always there, the four colours: a press of one tips the
// hoop chosen into that colour's plane, or every hoop at once with none chosen, and each shows the hoops in its plane
// now. A swipe along a hoop sets it going the way the finger went, quicker by how fast. − and + set the tempo, from 1
// beat a minute to 20 in twelve steps (planets land and drift by the beat, so the quicker it goes the quicker they come, and
// the tempo creeps up by itself with them); a metronome swings with it, and a tap on it strikes the next beat now. Three or four planets of one colour brought together
// in one direction from the sun, however their hoops are going, are a line (at twelve or six o'clock any colour at any
// tips; anywhere else on hoops in the colour's plane), and the next beat strikes it; a new planet lands every few
// beats, quicker as the game goes on; when there is no place for one, it is over. The rules are orrery-engine.js's;
// this file runs the clock, takes the taps, buttons and swipes and keeps the game. The clock starts at the first hoop
// chosen or button pressed and stops with the menu, with the tab and with the game over.
import { RINGS, PLACES, STEP, FIRST_TEMPO, FIRST_SET, TIP, SPIN, PLANE, COMBO_WINDOW, TICK, newGame, valid, copy, setRing, setPlane, setTempo, setOthers, tapBeat, nextTempo, bpm, step, between, room, multiplier, period, turnOf, planeOf, coloursOf } from "./orrery-engine.js";
import { LEVELS } from "./orrery-levels.js";
import { createOrrery } from "./orrery-3d.js";
import { defaultIs3D } from "./mode3d.js";
import { createFlat, planetSvg } from "./orrery-flat.js";
import { sound } from "./orrery-sound.js";
import { scale } from "./wide.js";
import { bindSwitcher, APPS } from "./apps.js";
import "./pwa.js";
import { part, action, line, toggle, choice, ticks, onPause, volume } from "./menu.js";
import { roundOver } from "./random.js";
import { IN_FRAME } from "./suite.js";                      // a partner watching's frame: it draws a copy, runs no clock and writes nothing
import { greet } from "./welcome.js";
import { walk, walked, walkNow } from "./walk.js";
import { notice } from "./sure.js";
import { createPatterns } from "./campaign.js";

const $ = id => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const RUN = "orrery:run", BEST = "orrery:best", SEEN = "orrery:seen", VIEW = "orrery:view", ERA = "orrery:era", CHOSEN = "orrery:sel", TEMPO = "orrery:tempo";
// the levels (orrery-levels.js), beside today's game, which is kept exactly as it plays (Korbi, 24 November 2026): the mode
// on the screen, the level in play (its game kept apart), and the levels met
const MODE = "orrery:mode", LEVEL_RUN = "orrery:run:levels", LEVEL = "orrery:level", MET = "orrery:levels";
// Infinite play (Korbi, 20 Dec 2026): game after game, each a met level's rules and goal, dealt anew; the levels played are those ticked
// (campaign.js, `orrery:patterns`). Its game is kept apart, as `orrery:run:infinite`.
const INF_RUN = "orrery:run:infinite";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const fmt = n => n.toLocaleString("en-GB");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SAVE_EVERY = 5000;                                    // ms between saves of a game in play (a partner watching sees it that often)
const DEG = Math.PI / 180;
/** The enamels' plain names, as the line says them, in the order of the colours (and of their planes, left to right). */
const COLOUR = ["yellow", "green", "blue", "red"];

let S = null;            // the game (orrery-engine.js's), as saved
let running = false;     // the clock going: from the first hoop chosen or button pressed
let paused = false;      // the menu, the rules or the games screen open
let best = 0;            // the best score, as stored
let chosen = null;       // the hoop the buttons are for: { ring }, or null
const swipes = new Map();// fingers down: pointer id -> { ring (-1: on the sky), x0, y0, x, y, moved, trail }
let savedAt = 0;
let frozen = false;      // for tests: the clock held while a picture is taken
// A first visit opens on level 1 (Korbi, 20 Dec 2026: "all level games, when first started, start on level 1"); a game of the
// orrery kept from before plays on.
let mode = (m => (["levels", "infinite"].includes(m) ? m : "orrery"))(read(MODE, localStorage.getItem(RUN) ? "orrery" : "levels"));
const met = () => read(MET, {}) || {};
const patterns = createPatterns({ game: "orrery", store: { read: (k, d, ok = () => true) => { const v = read(k, d); return ok(v) ? v : d; }, write }, levels: LEVELS, beaten: i => !!met()[LEVELS[i].id] });
if (mode === "infinite" && !patterns.any) mode = "levels";
/** The kept game of a mode. */
const runKey = m => (m === "levels" ? LEVEL_RUN : m === "infinite" ? INF_RUN : RUN);
/** The levels open: every one met, and the first not yet met. */
const openTo = () => { const m = met(), k = LEVELS.findIndex(L => !m[L.id]); return k < 0 ? LEVELS.length - 1 : k; };
const levelNow = () => { const id = read(LEVEL, null), k = LEVELS.findIndex(L => L.id === id); return LEVELS[k >= 0 && k <= openTo() ? k : openTo()]; };
const levelOf = g => LEVELS.find(L => L.id === g?.level);
/** A level's goal, and how far a game has come to it: "4 of 6 lines". */
const goalText = g => (g.goal.lines != null ? `${plural(g.goal.lines, "line")}` : g.goal.fours != null ? `${plural(g.goal.fours, "four")}` : `${fmt(g.goal.score)} points`);
const progress = g => (g.goal.lines != null ? `${g.aligned} of ${plural(g.goal.lines, "line")}` : g.goal.fours != null ? `${g.fours} of ${plural(g.goal.fours, "four")}` : `${fmt(g.score)} of ${fmt(g.goal.score)} points`);

// Bests from earlier orreries mean nothing here, so they go to keys of their own, by the era they were made in: the
// turn-based game's to orrery:turns (era 2), the game of set speeds and five hoops (version 3) to orrery:speeds (era 3),
// the game on a beat whose hoops tipped alike lined up any colour and never drifted (version 4) to orrery:alike (era 4),
// the game whose lines stood only on hoops set still (version 5) to orrery:still (era 5), the game whose hoops went
// as fast as a place every beat, or two (version 6), to orrery:brisk (era 6), and the game of hoops a place every second
// to eighth beat at 20 to 60 beats a minute (version 7) to orrery:eighths (era 7: 23 October 2026, two speeds and tempos
// of 1 to 20 a minute), and the game whose tempo stood where it was set, with planets that could leave nothing to aim
// at (version 8, era 8) to orrery:fixed (3 November 2026: the tempo creeps up with the planets, planets are always
// aimable, a tap on the metronome). The first games' rules show again.
const SET_ASIDE = ["orrery:turns", "orrery:turns", "orrery:speeds", "orrery:alike", "orrery:still", "orrery:brisk", "orrery:eighths", "orrery:fixed"];
const OLD_TEMPOS = [1, 2, 4, 6, 12, 20];                      // the list of version 8: `orrery:tempo` was an index into it
if (!IN_FRAME && read(ERA, 0) < SET_ASIDE.length) {
  const era = Math.floor(Number(read(ERA, 0))) || 0, old = read(BEST, 0);
  if (old) write(SET_ASIDE[Math.max(0, Math.min(SET_ASIDE.length - 1, era))], old);
  write(BEST, 0);
  write(TEMPO, era === SET_ASIDE.length - 1 ? OLD_TEMPOS[read(TEMPO, -1)] ?? FIRST_TEMPO : FIRST_TEMPO);   // the tempo kept is the tempo itself now, not an index
  try { localStorage.removeItem(SEEN); } catch { /* private mode */ }
  write(ERA, SET_ASIDE.length);
}

const stage = $("stage");
let view;
try {
  if (!defaultIs3D()) throw new Error("2D mode (battery saver): the flat orrery");   // Settings; no choice of its own to keep in this game
  view = createOrrery(stage);
} catch (err) {
  if (defaultIs3D()) console.warn("Orrery: no WebGL here, so the orrery is drawn flat.", err);
  view = createFlat(stage);
}
{ const v = read(VIEW, null); if (Array.isArray(v)) view.setView(v[0], v[1]); }

/**
 * Which way a hoop's own turn (its places counted on: what the engine calls a step right) looks on the screen now: 1
 * clockwise, -1 anticlockwise, from its twelve and three o'clock round the sun crossed (screen y runs down, so positive
 * is clockwise). The camera goes round the orrery and the hoops tip, so it's asked each time: the buttons and arrows
 * mean round as the hoop is seen, the right-hand ones clockwise, from wherever it's seen.
 */
function looks(ring) {
  const [cx, cy] = view.sunAt(), [x1, y1] = view.at(ring, 0), [x2, y2] = view.at(ring, Math.PI / 2);
  return (x1 - cx) * (y2 - cy) - (y1 - cy) * (x2 - cx) >= 0 ? 1 : -1;
}
/**
 * A curled arrow, for a hoop sent round: one or two chevrons (a slot a beat, two a beat) on an arc over the top, clockwise or
 * anticlockwise; drawn in a box 30 by 24 put
 * at (x, y) and scaled by k. { arc (the curl and its lines, drawn lighter), heads }, path data.
 */
function curl(n, cw, x = 0, y = 0, k = 1) {
  const R = 10, cx = 15, cy = 16, f = cw ? 1 : -1, sweep = cw ? 1 : 0, HEAD = -20, APART = 42;  // degrees, from three o'clock; the chevrons this far apart stand clear of each other
  const at = (deg, back = 0, inward = 0) => {
    const a = deg * DEG, tx = -Math.sin(a), ty = Math.cos(a);
    const px = cx + R * Math.cos(a) - back * tx - inward * ty, py = cy + R * Math.sin(a) - back * ty + inward * tx;
    return `${(x + k * (15 + f * (px - 15))).toFixed(2)} ${(y + k * py).toFixed(2)}`;
  };
  const r = v => (v * k).toFixed(2);
  let arc = `M${at(-195)}A${r(R)} ${r(R)} 0 0 ${sweep} ${at(HEAD)}`;
  const heads = Array.from({ length: Math.min(3, n) }, (_, i) => { const d = HEAD - APART * i; return `M${at(d, 3.4, 3.2)}L${at(d)}L${at(d, 3.4, -3.2)}`; }).join("");
  return { arc, heads };
}

function save() { if (IN_FRAME) return; write(S.goal ? runKey(mode === "infinite" ? "infinite" : "levels") : RUN, copy(S)); savedAt = performance.now(); }
function newRun() {
  swipes.clear();
  const seed = Math.floor(Math.random() * 2 ** 31), L = mode === "levels" ? levelNow() : mode === "infinite" ? LEVELS[Math.max(0, patterns.pick(seed))] : null;
  S = L ? newGame(seed, L.tempo, L) : newGame(Math.floor(Math.random() * 2 ** 31), read(TEMPO, FIRST_TEMPO));      // (the engine takes a tempo of 1 to 20 and nothing else)
  running = false;
  choose(-1);
  save();
  redrawOver();
  drawTempo();
}

// ---------- over the orrery: what the page says, in the screen's own pixels ----------
const over = $("over");
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const text = (cls, s, x, y, size) => {
  const t = el("text", { class: cls, x: x.toFixed(1), y: y.toFixed(1), "font-size": (size * scale()).toFixed(1) });
  t.textContent = s;
  return t;
};
const plaqueG = el("g"), fxG = el("g");
over.append(plaqueG, fxG);
const HINT = ["Every hoop steps round on the beat. Tap one, and the", "top row sets it going a slot or two a beat, either", "way; tap a speed twice and the others take it.", "Bring three planets of a colour in line with the sun:", "at twelve or six o'clock any colour, elsewhere only", "on hoops in that colour's plane. The next beat strikes", "them. A colour below tips the hoop chosen into its", "plane (every hoop, if none is); each drifts a tip now", "and then. − and + set the beat, and a tap on the", "metronome strikes the next one now."];
/** The words over the orrery while the clock is stopped: the first games' rules, then only how to go on. */
function redrawOver() {
  const w = over.clientWidth || stage.clientWidth, h = over.clientHeight || stage.clientHeight;
  over.setAttribute("viewBox", `0 0 ${w} ${h}`);
  if (!S || running || S.over || IN_FRAME) { plaqueG.replaceChildren(); return; }
  const first = !read(SEEN, false), head = S.t > 0 ? "Tap a hoop to go on" : "Tap a hoop to begin", L = levelOf(S);
  const rows = L && S.t === 0 && !walkNow() && walked("orrery", "first") ? [`${L.n ?? LEVELS.indexOf(L) + 1}. ${L.name}`, ...L.words, head] : first && !L ? [...HINT, head] : [head];
  const u = scale(), lh = 15 * u, bw = (rows.length > 1 ? 338 : 216) * u, bh = rows.length * lh + 24 * u, y0 = h / 2 - bh / 2;
  plaqueG.replaceChildren(
    el("rect", { class: "or-plaque", x: (w / 2 - bw / 2).toFixed(1), y: y0.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), rx: 5 }),
    ...rows.map((t, k) => text(k === rows.length - 1 ? "or-hint head" : "or-hint", t, w / 2, y0 + 12 * u + (k + 1) * lh - 4 * u, k === rows.length - 1 ? 10.5 : 11)),
  );
}
new ResizeObserver(redrawOver).observe(stage);
const animate = (node, frames, opts) => (node?.animate ? node.animate(frames, { fill: "both", ...opts }).finished.catch(() => {}) : Promise.resolve());
/** The score of a line, floating up from where its planets were (the place round it stood at: its hoops have stepped on since). */
function popup(ev) {
  const pts = ev.members.map(m => view.at(m.ring, ev.seat * STEP, 0.4)), x = pts.reduce((a, p) => a + p[0], 0) / pts.length, y = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const big = ev.n >= 4 || ev.combo >= 3, u = scale();
  const t = text(`or-pop${big ? " big" : ""}`, `+${fmt(ev.gain)}`, x, y, big ? 24 : 19), nodes = [t];
  fxG.append(t);
  if (ev.combo > 1) { const c = text("or-pop sub", `×${multiplier(ev.combo)}`, x, y + 17 * u, 13); fxG.append(c); nodes.push(c); }
  for (const n of nodes) animate(n, [{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${-34 * u}px)`, opacity: 0 }], { duration: 1300, easing: "ease-out" }).then(() => n.remove());
}

// ---------- the strip, the tempo and the bar of beats ----------
const shown = {};
const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
// The first level walks a newcomer through it (walk.js; Korbi, 20 Dec 2026: "user should get literally walked through what they
// need to do step by step"): the hoops on the beat, a hoop chosen and set going, a line struck, the goal.
function walkFirst() {
  const first = () => mode === "levels" && levelOf(S)?.id === LEVELS[0].id && !S.over;
  /** A box on the page round some points of the hoops: [hoop, angle]. */
  const roundThe = (points, pad) => {
    const r = $("stage").getBoundingClientRect(), xy = points.map(([k, a]) => view.at(k, a)), xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
    return { x: r.left + Math.min(...xs) - pad, y: r.top + Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  };
  const hoops = [...Array(RINGS).keys()], whole = () => roundThe([...Array(PLACES).keys()].map(i => [RINGS - 1, i * STEP]), 8), pads = () => [$("spinPad"), $("colourPad")];
  walk("orrery", "first", [
    { say: "Planets ride on four brass hoops round the sun, and every hoop steps round on the beat.", at: () => $("stage") },
    { say: "Tap a hoop to choose it.", at: whole, until: () => !!chosen, done: "Chosen: the buttons below are for it now." },
    { say: "Tap a speed: the hoop steps a slot or two each beat, one way or the other.", at: () => $("spinPad"), keep: whole, until: () => S.rings.some(r => r.set !== FIRST_SET) || S.aligned > 0 },
    { say: "Bring three planets of one colour to twelve or six o'clock, one on each hoop: the next beat strikes them as a line.", at: () => [0, Math.PI].map(a => roundThe(hoops.map(k => [k, a]), 16)), keep: () => [...pads(), whole()], until: () => S.aligned > 0, next: true,
      done: "A line: struck, and gone." },
    { say: `Strike ${plural(LEVELS[0].goal.lines, "line")} to clear the level, before the orrery fills.`, at: () => $("best"), keep: () => [...pads(), whole()], until: () => S.aligned >= LEVELS[0].goal.lines, next: true },
  ], { on: first });
}
function drawStrip() {
  if (mode === "levels" && levelOf(S)?.id === LEVELS[0].id && !S.over) walkFirst();
  put("score", fmt(S.score));
  put("bestName", S.goal ? "Goal" : "Best");
  put("best", S.goal ? (S.goal.lines != null ? `${S.aligned}/${S.goal.lines}` : S.goal.fours != null ? `${S.fours}/${S.goal.fours} fours` : `${Math.round(S.score / 100) / 10}k/${S.goal.score / 1000}k`) : fmt(Math.max(best, S.score)));
  put("room", String(room(S)));
  const on = S.combo > 1 && S.beat - S.lockBeat <= COMBO_WINDOW && !S.over;
  put("combo", on ? `×${multiplier(S.combo)}` : "");
  $("combo").classList.toggle("on", on);
}
/** The tempo now, as shown: the setting crept up since, to a tenth (7.3). */
function drawTempo() {
  const now = bpm(S), words = `${now.toFixed(1)} beats a minute`;
  put("tempo", now.toFixed(1));
  $("slowerBtn").disabled = S.over || nextTempo(now, -1) == null;
  $("fasterBtn").disabled = S.over || nextTempo(now, 1) == null;
  $("metroBtn").disabled = S.over;
  if (shown.words !== words) { shown.words = words; $("tempoBox").setAttribute("aria-label", `Tempo: ${words}`); }
}
/** The metronome's arm: on each beat it sets off for the other side, to get there on the next. */
const arm = document.querySelector(".or-metro-arm");
let swing = 1;
function tickArm() {
  swing = -swing;
  arm.style.transitionDuration = `${Math.min(period(S) * 0.98, 1).toFixed(2)}s`;      // a beat is up to a minute long: the arm swings in the second before it, not the whole time
  arm.style.transform = `rotate(${swing * 24}deg)`;
}
function restArm() { arm.style.transitionDuration = "0.3s"; arm.style.transform = "rotate(0deg)"; }
// ---------- the hoop chosen and its speed, and the colours ----------
/** The four settings, as the buttons stand left to right: two slots a beat and one anticlockwise, then one and two clockwise (no still: every hoop is always going). */
const SPINS = Array.from({ length: 2 * SPIN }, (_, k) => (k < SPIN ? k - SPIN : k - SPIN + 1));
const SPEED = ["", "1 slot a beat", "2 slots a beat"];                 // the line's words (a slot is a place on a hoop)
const RHYTHM = ["", "one slot on every beat", "two slots on every beat"];
const SPIN_WORDS = SPINS.map(k => `${k > 0 ? "Clockwise" : "Anticlockwise"}, ${RHYTHM[Math.abs(k)]}`);
const degrees = tip => (tip ? `${tip > 0 ? "+" : "−"}${Math.abs(tip) * 15}°` : "level");
/** A speed button's picture: one or two chevrons (a slot a beat, two) curled the way it sends a hoop round (the right-hand ones clockwise). */
function spinGlyph(level) {
  const { arc, heads } = curl(Math.abs(level), level > 0);
  return `<path class="arc" d="${arc}"/><path d="${heads}"/>`;
}
/**
 * A colour button's picture: the colour's planet, its mark and all, on a hoop seen edge on at the tilt of its plane, as
 * it's seen (`lean` -1 with the camera round behind, where a hoop's three o'clock side is on the left).
 */
const planeGlyph = (c, lean = 1) => `<g transform="rotate(${-PLANE[c] * lean * 15})"><path class="hoop" d="M-17 0H17"/></g><g class="or-planet k${c}">${planetSvg(c, 6.4)}</g>`;
/** Which side of the sun the hoops' three o'clock (the side a positive tip lifts) is on the screen: 1 the right, -1 the left. */
let lean = 1;
function leans() {
  const [cx] = view.sunAt(), [x] = view.at(RINGS - 1, Math.PI / 2), d = x - cx;
  if (Math.abs(d) > 4) lean = d > 0 ? 1 : -1;                              // seen from the side, it's neither: keep the last
  return lean;
}
const spinKeys = SPINS.map(level => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "or-key";
  b.innerHTML = `<svg viewBox="0 0 30 24" aria-hidden="true">${spinGlyph(level)}</svg>`;
  b.addEventListener("click", () => press("spin", level));
  $("spinPad").append(b);
  return b;
});
/** The four colours, under the speeds: each with the hoops in its plane now (1 to 4, lit when in). */
const colourKeys = PLANE.map((_, c) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `or-ckey k${c}`;
  b.innerHTML = `<svg viewBox="-22 -13 44 26" aria-hidden="true"></svg>`;
  b.addEventListener("click", () => press("colour", c));
  $("colourPad").append(b);
  return b;
});
/** The hoops in a colour's plane now. The page doesn't name them: which hoop is in which plane is for the player to read off the orrery. */
const inPlane = c => S.rings.flatMap((r, k) => (r.tip === PLANE[c] ? [k] : []));
/**
 * The colours: each lights the hoops in its plane, and stands pressed while what a press of it is for lies in its plane:
 * the hoop chosen, or with none chosen all four (a drift dims one again). Choosing a hoop so shows at once that the
 * colours are for it alone.
 */
function drawColours() {
  const side = leans(), one = chosen && !S.over ? chosen.ring : -1, k = `${S.rings.map(r => r.tip).join()}|${side}|${one}|${S.over}`;
  if (shown.colours === k) return;
  shown.colours = k;
  if (shown.lean !== side) { shown.lean = side; colourKeys.forEach((b, c) => { b.firstElementChild.innerHTML = planeGlyph(c, side); }); }
  colourKeys.forEach((b, c) => {
    b.hidden = c >= coloursOf(S);                                          // a level with fewer colours has fewer planes to press
    const ins = inPlane(c), words = `${COLOUR[c].replace(/^./, x => x.toUpperCase())}'s plane, ${degrees(PLANE[c])}: tip ${one >= 0 ? "the chosen hoop" : "every hoop"} into it`;
    b.disabled = S.over;
    b.setAttribute("aria-pressed", String(one >= 0 ? ins.includes(one) : ins.length === RINGS));
    b.setAttribute("aria-label", words);
    b.title = words;
  });
}
/** The hoop chosen: its speed's buttons, and the line saying how it goes round and how it's tipped. */
function drawAim(force = false) {
  const r = chosen && !S.over ? S.rings[chosen.ring] : null, seen = r ? looks(chosen.ring) : 1;
  const all = S.rings.map((x, ring) => x.set * looks(ring));                // none chosen: the buttons show the setting all four share, if they do
  const k = `${r ? chosen.ring : -1}|${r ? `${r.set},${r.tip},${seen}` : all.join()}|${S.over}`;
  if (!force && shown.aim === k) return;
  shown.aim = k;
  $("controls").classList.toggle("gone", S.over);
  $("result").hidden = !S.over;
  const spin = r ? r.set * seen : all.every(v => v === all[0]) ? all[0] : null;   // the setting as its button stands for it, round as it's seen
  spinKeys.forEach((b, i) => {
    const words = `${SPIN_WORDS[i]}${r ? "" : " (every hoop)"}`;
    b.disabled = S.over;
    b.setAttribute("aria-pressed", String(spin === SPINS[i]));
    b.setAttribute("aria-label", words);
    b.title = words;
  });
  if (!r) { $("line").textContent = S.over ? "" : S.goal ? `${LEVELS.indexOf(levelOf(S)) + 1}. ${levelOf(S).name} · ${progress(S)}` : "Tap a hoop to choose it, or a speed or colour for all four"; return; }
  const c = planeOf(r.tip);
  $("line").innerHTML = `This hoop · ${spin > 0 ? "↻" : "↺"} ${SPEED[Math.abs(r.set)]} · ${c >= 0 ? `${degrees(r.tip)}, <span class="in k${c}">in ${COLOUR[c]}'s plane</span>` : r.tip ? `tipped ${degrees(r.tip)}` : "level"}`;
}
function drawSide() {
  drawAim();
  drawColours();
  const k = `${S.over}|${S.score}|${S.level}`;
  if (shown.side === k) return;
  shown.side = k;
  const L = levelOf(S), next = L && LEVELS[LEVELS.indexOf(L) + 1];
  $("againBtn").textContent = !L ? "New game" : S.won && next ? "Next level" : "Try again";
  if (S.over) $("verdict").textContent = L ? (S.won ? `Met: ${goalText(S)} in ${Math.round(S.t / 60) || 1} minute${Math.round(S.t / 60) > 1 ? "s" : ""}.${next ? "" : " The last level: the orrery is yours."}` : `No room left: ${progress(S)}.`)
    : `No room left: ${fmt(S.score)}${S.score >= best && S.score > 0 ? ", your best" : ""}`;
}

// ---------- events of the game ----------
/** What a step brought about: shown and sounded, and the game kept at the ends. */
function handle(ev) {
  view.event(ev, S);
  if (ev.type === "beat") {
    sound.play("beat", { power: ev.stepped.length ? 0.35 : 0.5 });
    if (ev.stepped.length) sound.play("step", { n: ev.stepped.reduce((n, x) => n + Math.abs(x.by), 0) });
    tickArm();
  } else if (ev.type === "land") sound.play("land", { ring: ev.ring, pan: Math.sin((S.rings[ev.ring].a + ev.place) * STEP) * 0.5 });
  else if (ev.type === "drift") setTimeout(() => sound.play("drift", { up: Math.sign(ev.tip - ev.from), ring: ev.ring }), TICK * 1000);   // after the hoops' steps, as the tilt is drawn
  else if (ev.type === "lock") {
    sound.play("lock", { n: ev.n, combo: ev.combo });
    popup(ev);
    settle();
    redrawOver();
  } else if (ev.type === "over") {
    sound.play("over");
    restArm();
    settle();
    redrawOver();
    roundOver("orrery");
  }
}
function settle() {
  if (S.goal) { if (S.won && !IN_FRAME) write(MET, { ...met(), [S.level]: true }); }
  else if (S.score > best) { best = S.score; write(BEST, best); }
  if (S.aligned >= 1) write(SEEN, true);
  save();
}

// ---------- the clock ----------
let lastTs = 0;
function tick(ts) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));          // a stalled tab doesn't jump the game on
  lastTs = ts;
  if (!S) return;
  const go = running && !paused && !frozen && !S.over && !IN_FRAME;
  if (go) {
    for (const ev of step(S, dt)) handle(ev);
    if (performance.now() - savedAt > SAVE_EVERY) save();
  }
  view.frame(S, go ? dt : 0);
  drawStrip();
  drawSide();
  drawTempo();
}
function start() {
  if (running || S.over || IN_FRAME) return;
  running = true;
  redrawOver();
  save();
}
function stop() {
  if (!running) return;
  running = false;
  restArm();
  save();
  redrawOver();
}

// ---------- the hoop chosen, the buttons, the tempo, swipes ----------
/** Chooses a hoop (-1: none) for the buttons; the page and the picture both show it. */
function choose(ring) {
  chosen = ring < 0 ? null : { ring };
  firstTap = null;
  if (!IN_FRAME) write(CHOSEN, chosen);
  view.select(ring);
  drawAim(true);
}
/** A tap on a hoop: it's chosen; tapped again, it's let go (both rows of buttons are for it already, so a second tap has nothing else to do). */
function tapHoop(ring) {
  if (S.over) return;
  start();
  if (chosen?.ring === ring) { letGo(); return; }
  choose(ring);
  sound.play("pick", { ring, power: 0.5 });
}
/** Lets the hoop chosen go (tapped again, or a tap anywhere that isn't a hoop or a button): the colours are for every hoop again. */
function letGo() {
  if (!chosen || paused || IN_FRAME) return;
  const { ring } = chosen;
  choose(-1);
  sound.play("pick", { ring, power: 0.3 });
}
/** Milliseconds within which a second tap on a speed makes a double tap (Korbi, 3 November 2026). */
const DOUBLE_TAP = 350;
let firstTap = null;     // the first tap of a double tap that may be coming: { ring, value, was (the hoop's setting before it), at }
/** A button: the chosen hoop set going at the speed it stands for (`spin`), or tipped into a colour's plane (`colour`): the hoop chosen alone, or every hoop with none chosen. */
function press(kind, value) {
  if (S.over || paused || IN_FRAME) return;
  sound.unlock();
  start();
  if (kind === "spin") {
    const now = performance.now(), again = chosen && firstTap && firstTap.ring === chosen.ring && firstTap.value === value && now - firstTap.at <= DOUBLE_TAP;
    if (again) {
      // a double tap on one speed: every other hoop takes it (each the way the button looks from where it is seen) and the hoop chosen goes back to what it had before the first tap
      setOthers(S, chosen.ring, value, firstTap.was, looks);
      firstTap = null;
      sound.play("press", { strength: Math.abs(value) + 1 });
    } else {
      firstTap = chosen ? { ring: chosen.ring, value, was: S.rings[chosen.ring].set, at: now } : null;
      // the right-hand buttons clockwise as each hoop is seen now; with none chosen, for every hoop, as the colours are
      for (const ring of chosen ? [chosen.ring] : S.rings.keys()) setRing(S, ring, value * looks(ring));
      sound.play("press", { strength: Math.abs(value) });
    }
  } else {
    const ring = chosen ? chosen.ring : -1, hoops = S.rings.filter((_, k) => ring < 0 || k === ring), before = hoops.reduce((n, r) => n + r.tip, 0);
    if (setPlane(S, value, ring)) sound.play("tip", { up: Math.sign(PLANE[value] * hoops.length - before) });
    sound.play("press", { strength: 2 });
  }
  drawAim(true);
  drawColours();
}
/** − or +: the next setting below or above the tempo shown, kept for the next game too. */
function nudgeTempo(by) {
  if (S.over || paused || IN_FRAME) return;
  sound.unlock();
  const to = nextTempo(bpm(S), by);
  if (to == null || !setTempo(S, to)) return;
  if (!S.goal) write(TEMPO, to);                                         // a level's tempo is its own
  sound.play("tempo", { up: by, rank: Math.log(to) / Math.log(20) });
  drawTempo();
  save();
}
/** The metronome tapped: the next beat now, as an early beat (the engine's `tapBeat`). */
function strike() {
  if (S.over || paused || IN_FRAME) return;
  sound.unlock();
  start();
  const events = tapBeat(S);
  if (!events.length) return;
  for (const ev of events) handle(ev);
  animate($("metroBtn"), [{ background: "color-mix(in srgb, var(--brass) 45%, var(--sheet))" }, { background: "var(--sheet)" }], { duration: 260, easing: "ease-out", fill: "none" });
  drawTempo();
  save();
}
/** How fast a finger goes round the sun, radians a second, at which a swipe along a hoop sets it going two slots a beat (slower than that, one). */
const SWIPE = [4.5];
/** A finger lifted after moving on a hoop: the way and the speed it went round set the hoop going, and choose it. */
function swipe(g) {
  const a = g.trail[0], b = g.trail[g.trail.length - 1], dt = Math.max(0.03, (b[0] - a[0]) / 1000), ring = g.ring;
  start();
  const p = view.angleAt(ring, a[1], a[2]), q = view.angleAt(ring, b[1], b[2]);
  if (p == null || q == null) return;
  const w = between(p, q) / dt, fast = Math.abs(w), level = 1 + SWIPE.filter(x => fast >= x).length;
  if (!w) return;
  setRing(S, ring, Math.sign(w) * level);
  choose(ring);
  sound.play("press", { strength: level });
}
stage.addEventListener("pointerdown", e => {
  sound.unlock();
  if (e.button > 0 || IN_FRAME || paused) return;
  e.preventDefault();
  try { stage.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
  const ring = S.over ? -1 : view.pick(e.clientX, e.clientY, 20 * scale());
  swipes.set(e.pointerId, { ring, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, trail: [[e.timeStamp, e.clientX, e.clientY]] });
});
addEventListener("pointermove", e => {
  const g = swipes.get(e.pointerId);
  if (!g) return;
  g.trail.push([e.timeStamp, e.clientX, e.clientY]);
  while (g.trail.length > 2 && (g.trail.length > 8 || e.timeStamp - g.trail[0][0] > 160)) g.trail.shift();      // the last moments: how fast it went as it let go
  if (!g.moved && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 10 * scale()) g.moved = true;
  if (g.ring < 0 && g.moved) view.orbit(-(e.clientX - g.x) * 0.0075, (e.clientY - g.y) * 0.0075);               // on the sky a drag turns the view, as freely up and down as round (never below the orrery)
  g.x = e.clientX; g.y = e.clientY;
});
function lift(e) {
  const g = swipes.get(e.pointerId);
  if (!g) return;
  swipes.delete(e.pointerId);
  if (g.ring < 0) { if (g.moved) write(VIEW, view.angles); else if (e.type === "pointerup") letGo(); return; }   // a drag on the sky turns the view, a tap there lets go
  if (e.type === "pointercancel") return;
  if (g.moved) swipe(g); else tapHoop(g.ring);
}
addEventListener("pointerup", lift);
addEventListener("pointercancel", lift);
stage.addEventListener("contextmenu", e => e.preventDefault());
/**
 * Off the orrery, a tap anywhere that isn't a button lets the hoop chosen go too (Korbi's request): the strip, the line,
 * the bar of beats, the page round them. A button keeps the choice (the speeds and colours are for it), and so do the
 * slivers between the buttons of a row and between the rows, where a finger meant one of them. It's taken from the
 * click, which the browser has already given to a button the finger just missed: taken from the pointer, a colour
 * pressed a hair outside its edge would let the hoop go first and then tip every hoop. On the app rather than the
 * document, since Safari on a phone sends no click for a tap on a plain part of the page with no listener above it
 * short of the body.
 */
const KEEPS = "button, .or-pad, .or-tempo";
$("app").addEventListener("click", e => {
  const n = e.target;
  if (!(n instanceof Element) || stage.contains(n) || n.closest(KEEPS) || n.matches("#controls, .or-beat")) return;
  sound.unlock();
  letGo();
});
document.addEventListener("visibilitychange", () => { if (document.hidden && !IN_FRAME) stop(); });
addEventListener("pagehide", () => { if (!IN_FRAME) save(); });

// ---------- the menu ----------
function openMenu() {
  const body = $("menuBody");
  body.replaceChildren();
  part(body, "play").append(action(mode === "levels" ? "Restart this level" : mode === "infinite" ? "Next game" : "New game", newRun, "primary"));
  const content = part(body, "content");
  content.append(choice("Game", [["orrery", "The orrery"], ["levels", "Levels"], ["infinite", "Infinite"]], mode, v => {
    if (v === mode) return;
    if (v === "infinite" && !patterns.any) { notice("Infinite play opens once a level is met."); return; }
    save();
    mode = v;
    write(MODE, v);
    const kept = read(runKey(v), null);
    if (valid(kept) && !!kept.goal === (v !== "orrery") && !kept.over) { S = kept; swipes.clear(); running = false; choose(-1); redrawOver(); drawTempo(); } else newRun();
    openMenu();
  }));
  if (mode === "levels") {
    const open = openTo(), m = met(), L = levelOf(S) || levelNow();
    content.append(choice("Level", LEVELS.filter((x, i) => i <= open).map((x, i) => [x.id, `${i + 1}${m[x.id] ? " ✓" : ""}`]), L.id, v => { write(LEVEL, v); newRun(); openMenu(); }),
      line(`${LEVELS.indexOf(L) + 1}. ${L.name}: ${goalText({ goal: L.goal })} before the orrery fills. Levels met: ${Object.keys(m).length} of ${LEVELS.length}.`));
  } else if (mode === "infinite") {
    const m = met(), won = LEVELS.map((x, i) => i).filter(i => m[LEVELS[i].id]), L = levelOf(S);
    content.append(ticks("Levels to play", won.map(i => [i, String(i + 1)]), patterns.ticked(), now => { for (const i of won) if (now.includes(i) !== patterns.isTicked(i)) patterns.toggle(i); }),
      line(`Game after game, each a level you've met (one of those ticked; all of them if none is), dealt anew.${L ? ` Now: ${LEVELS.indexOf(L) + 1}. ${L.name}, ${goalText({ goal: L.goal })}.` : ""}`));
  } else content.append(line("Levels bring in the orrery's rules one at a time, two colours first; The orrery is the whole game, for the score."));
  const settings = part(body, "settings");
  settings.append(volume(v => { if (v) sound.play("land", { ring: 2 }); }));
  settings.append(action("Reset the view", () => { view.setView(0, null); write(VIEW, null); }, "link"));
  const about = part(body, "about");
  about.append(line(`This game: ${fmt(S.score)}, ${plural(S.aligned, "line")} (${plural(S.fours, "four")}), ${plural(S.cleared, "planet")} cleared${best ? `; your best ${fmt(best)}` : ""}`));
  about.append(line("Tap the metronome to strike the next beat now. With a hoop chosen, tap a speed twice: the other hoops take it, and this one keeps its own."));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- wiring ----------
bindSwitcher($("appsBtn"), "orrery");
document.querySelector(".or-mark").innerHTML = APPS.find(a => a.id === "orrery").logo;
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("againBtn").addEventListener("click", () => {
  const L = levelOf(S), next = L && LEVELS[LEVELS.indexOf(L) + 1];
  if (L && S.won && next) write(LEVEL, next.id);                         // on to the next level
  newRun();
});
$("slowerBtn").addEventListener("click", () => nudgeTempo(-1));
$("fasterBtn").addEventListener("click", () => nudgeTempo(1));
$("metroBtn").addEventListener("click", strike);
onPause(() => { paused = true; sound.hold(); swipes.clear(); save(); }, () => { paused = false; sound.release(); });

// for tests and debugging
window.__orrery = {
  get state() { return S; }, set state(g) { S = g; swipes.clear(); redrawOver(); drawTempo(); }, view, newRun, start, stop,
  get running() { return running; },
  set frozen(v) { frozen = !!v; },
  get chosen() { return chosen; },
  choose, press, tapHoop, letGo, nudgeTempo, strike, looks,
  /** Plays `seconds` of the game at once (as the clock would), events and all. */
  advance(seconds) { for (let t = 0; t < seconds - 1e-9 && !S.over; t += 0.05) { for (const ev of step(S, 0.05)) handle(ev); view.frame(S, 0.05, false); } view.frame(S, 0); drawStrip(); drawSide(); },
  /** Where a place is on the page, in the client coordinates a pointer event carries (the view's own are the canvas's). */
  seatOf(ring, place = 0) { const [x, y] = view.at(ring, (turnOf(S.rings[ring], S.t) + place) * STEP, 0), r = stage.getBoundingClientRect(); return [x + r.left, y + r.top]; },
  /** Where a hoop's angle is on the page. */
  spotOf(ring, angle) { const [x, y] = view.at(ring, angle, 0), r = stage.getBoundingClientRect(); return [x + r.left, y + r.top]; },
  TIP,
};

best = read(BEST, 0);
S = read(runKey(mode), null);
if (!valid(S) || !!S.goal !== (mode !== "orrery") || (S.goal && !levelOf(S))) newRun();
else { redrawOver(); drawTempo(); }
{ const c = read(CHOSEN, null); if (c && Number.isInteger(c.ring) && c.ring >= 0 && c.ring < S.rings.length && !S.over) choose(c.ring); else choose(-1); }
requestAnimationFrame(tick);

// ---------- the first visit: its walk comes with the first level (above); then the settings ----------
greet("orrery", { taught: () => walked("orrery", "first"), replay: () => { if (mode !== "levels") { save(); mode = "levels"; write(MODE, mode); } write(LEVEL, LEVELS[0].id); newRun(); } });
