// Topple: a table of sixty-one hexagons, drawn in 3D (topple-3d.js; flat, in topple-flat.js, where there's no WebGL).
// Drag one of three pieces of standing dominoes onto it; while it's held where it fits, the dominoes it would join are
// ringed with what their best push would fell. A tap on a domino chooses it: a brass handle shows out along its axis, a
// drag on the handle or on the domino turns it a thirty degrees at a time, a tap on it turns it a step, and what its
// best push would fell is ringed as it turns. When a hand's last piece is down the knock may be due: press a domino not
// chosen and slide it along its axis, the way it should fall; what would fall is ringed (what would stay standing
// marked) with its points; let go to push, or back where the finger started to think again. A pinch, the wheel or a
// double tap on the bare table brings it closer; closer, a drag on the bare table moves it, and at its whole size tilts
// it a little, as a watch dial does. The rules are topple-engine.js's; this file plays each move out and keeps the game.
// Three modes (the menu's Mode): Classic, the game as it has always been; Levels (topple-levels.js), nine tables each
// adding a thing to the last, each beaten at a goal score. Levels press nothing: a level can be left and come back to as
// it was, replayed, or skipped back to, beating one only opens the next, and the only word of it is a line at the first win;
// and Infinite (Korbi, 20 Dec 2026): once a level is beaten, game after game on the tables the player ticks among those beaten
// (campaign.js's patterns), each with a deal of its own, played to the table's goal and stars and recorded nowhere but its own run.
// A table of several floors (a stream that goes over an edge, a gallery, a cave) shows one floor whole and the others faint; a
// press, a drag and a laid piece mean the floor in play, which the buttons at the table's side choose (kept as topple:floor).
import { labShapes, CELLS, AXES, WAYS, PIECES, VERSION, rulesOf, newGame, migrate, coverFor, colourAt, lay, knock, skip, canSkip, turn as turnDomino, group, knockOn, fitsAnywhere, longest, untilKnock, axesOf, pushes, hitBy, gateOf } from "./topple-engine.js";
import { LEVELS, levelRules, COLOUR_NAMES } from "./topple-levels.js";
import { mapSvg } from "./topple-map.js";
import { heading, hexAt, SH, ZOOM, bounds, pieceSvg, floorYs, floorName } from "./topple-slab.js";
import { createTable } from "./topple-3d.js";
import { defaultIs3D } from "./mode3d.js";
import { sound } from "./topple-sound.js";
import { scale } from "./wide.js";
import { bindSwitcher, APPS } from "./apps.js";
import "./pwa.js";
import { part, action, line, toggle, choice, onPause, isPaused, volume } from "./menu.js";
import { sure } from "./sure.js";
import { roundOver } from "./random.js";
import { IN_FRAME } from "./suite.js";
import { ORDER, featuresOfRules, featuresOfHand, featuresAtCell } from "./topple-help.js";
import { createHelp } from "./topple-help-ui.js";
import { calm } from "./motion.js";
import { greet } from "./welcome.js";
import { walk, walked } from "./walk.js";
import { createPatterns } from "./campaign.js";

const $ = id => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
// RUN, BEST: Classic's game and best, as they have always been kept. MODE: "classic" or "levels". CAMP: { at (the level
// being played, 0 on), stars (the most stars won in each) }. RUNS: the game of each level begun, by its number (1 on).
// CAMP3, RUNS3: the nine tables' (20 Dec 2026). The fourteen before them kept theirs under topple:camp2 and topple:lruns2: the stars of
// the nine kept from them move across (CUT_FROM), their games under way are let go (four tables have new deals). FLOOR: the floor in play.
// HELP: the features already explained to this player (ids from topple-help.js), so each is explained once.
const RUN = "topple:run", BEST = "topple:best", SEEN = "topple:seen", HELP = "topple:help", SEL = "topple:sel", MODE = "topple:mode", CAMP = "topple:camp3", RUNS = "topple:lruns3", FLOOR = "topple:floor";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
// KNOCKED: set by the first knock ever made. Until then the knock is offered plain, without Skip, and what turning is comes after it.
const KNOCKED = "topple:knocked";
// IRUN: infinite play's game (its table, `level`, and deal its own). The ticked tables are campaign.js's, `topple:patterns`.
const IRUN = "topple:irun";
/** Which of the fourteen tables each of the nine was (their numbers, 0 on), for the stars won before the cut. */
const CUT_FROM = [0, 3, 4, 5, 6, 10, 11, 12, 13];
if (!IN_FRAME && localStorage.getItem("topple:camp2") && !localStorage.getItem(CAMP)) {
  const old = read("topple:camp2", null), was = CUT_FROM.indexOf(old?.at);
  write(CAMP, { at: was >= 0 ? was : 0, stars: CUT_FROM.map(k => old?.stars?.[k] || 0) });
}
if (!IN_FRAME) for (const old of ["topple:camp", "topple:lruns", "topple:camp2", "topple:lruns2"]) try { localStorage.removeItem(old); } catch { /* private mode */ }
const fmt = n => n.toLocaleString("en-GB");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

let S = null;            // the game (topple-engine.js's), as saved
// A first game is level 1 (Korbi, 20 Dec 2026: "all level games, when first started, start on level 1"); Classic is chosen in the menu.
let mode = (m => (["classic", "levels", "infinite"].includes(m) ? m : "levels"))(read(MODE, localStorage.getItem(RUN) ? "classic" : "levels"));   // (a Classic game under way from before plays on)
let camp = readCamp();   // Levels: { at, stars }, as kept
const patterns = createPatterns({ game: "topple", store: { read: (k, d, ok = () => true) => { const v = read(k, d); return ok(v) ? v : d; }, write },
  levels: LEVELS.map(L => ({ id: L.name })), beaten: n => camp.stars[n] >= 1 });
let playing = false;     // a move being played out
let epoch = 0;           // which game is on the table: a new one or another level's makes what a fall left to do (its points, its score) void
let drag = null;         // a piece in hand: { slot, piece, colour (colours, bridge), id, x0, y0, moved, lift, at (where it would go), float }
let sel = -1;            // the domino chosen, to turn: its hexagon (kept as topple:sel, so a partner watching sees it)
let knob = -1;           // the way the chosen domino's handle points: one of the two ways along its axis
let hand = null;         // one finger on the table: { id, kind ("turn", "press", "table", "spent"), x0, y0, x, y, moved, … }
let pinch = null;        // two: { d (how far apart), mid (the point between) }
const fingers = new Map();   // every pointer down on the table: its id and where it is
let marks = {};          // what's drawn over the table: ring, stay, compass, tag, ghost, handle, ax
let floor = 0;           // the floor in play (0 on), kept as topple:floor

const stage = $("stage");
let view;
try {
  if (!defaultIs3D()) throw new Error("2D mode (battery saver): the flat table");   // Settings; no choice of its own to keep in this game
  view = createTable(stage);
} catch (err) {
  if (defaultIs3D()) console.warn("Topple: no WebGL here, so the table is drawn flat.", err);
  view = (await import("./topple-flat.js")).createFlat(stage);
}

const levelOk = g => g.level === undefined || (Number.isInteger(g.level) && g.level >= 0 && g.level < LEVELS.length && Number.isInteger(g.stars) && g.stars >= 0 && g.stars <= 3);
const valid = g => g && g.v === VERSION && Array.isArray(g.cells) && Array.isArray(g.ax) && levelOk(g) && g.cells.length === rulesOf(g).n && g.ax.length === g.cells.length
  && g.cells.every((c, i) => (c >= 0) === (g.ax[i] >= 0 && g.ax[i] < AXES)) && Array.isArray(g.hand) && g.hand.length === 3 && g.hand.every(h => !h || PIECES[h.piece])
  && (!rulesOf(g).mods || (Array.isArray(g.mod) && g.mod.length === g.cells.length));

// ---------- the modes ----------
/** The campaign as kept: the level being played and the stars won in each, mended if it is not what it should be. */
function readCamp() {
  const c = read(CAMP, null), stars = LEVELS.map((_, k) => (Number.isInteger(c?.stars?.[k]) ? Math.max(0, Math.min(3, c.stars[k])) : 0));
  const open = stars.findIndex(s => s < 1);                          // the first level not beaten is the last one open
  return { at: Number.isInteger(c?.at) ? Math.max(0, Math.min(c.at, open < 0 ? LEVELS.length - 1 : open)) : 0, stars };
}
/** Whether level n (0 on) is open: the first, and any whose one before is beaten. */
const isOpen = n => n === 0 || camp.stars[n - 1] >= 1;
/** Whether this player has never made a knock: none noted, no best, no level beaten (anyone from before KNOCKED was kept has one of those). */
const newcomer = () => !read(KNOCKED, false) && !read(BEST, 0) && !camp.stars.some(Boolean);
const inLevels = () => mode === "levels";
const inInfinite = () => mode === "infinite";
/** A game on a level's table, Levels' or infinite play's: its goal, stars and meter are shown. */
const onTable = () => (inLevels() || inInfinite()) && S?.level >= 0;
/** The game saved for the mode being played (and its level), or null. */
function savedGame() {
  const g = migrate(inLevels() ? read(RUNS, {})[camp.at + 1] : read(inInfinite() ? IRUN : RUN, null));
  return valid(g) && (inLevels() ? g.level === camp.at : inInfinite() ? g.level >= 0 : g.level === undefined) ? g : null;
}
function save() {
  if (S.lab) return;                                           // the Lab saves nothing, and leaves the game it came from as it was
  if (inLevels()) write(RUNS, { ...read(RUNS, {}), [camp.at + 1]: S });
  else write(inInfinite() ? IRUN : RUN, S);
}
/** A game begun anew: of the level being played, or Classic's. */
function newRun() {
  epoch++;
  drag?.float.remove();
  drag = null;
  setSel(-1);
  const seed = Math.floor(Math.random() * 2 ** 31);
  // a level's table has its own deal, every time; infinite play a ticked table and a deal of its own; Classic no table
  S = inLevels() ? newGame(levelRules(camp.at).deal, camp.at) : inInfinite() ? newGame(seed, Math.max(0, patterns.pick(seed))) : newGame(seed, -1);
  save();
  setFloor(0);
  render();
  checkHelp();
}
/** The menu's big button, the first thing in the sheet: a game that has scored is asked about before it is thrown away. */
async function restart() {
  if (S && !S.over && S.score > 0) {
    const level = inLevels() ? LEVELS[camp.at].name : "";
    const words = level ? `Replay ${level}? The game in it, at ${fmt(S.score)}, is lost; your stars stay.` : `Start a new game? This one is at ${fmt(S.score)}.`;
    if (!(await sure(words, { yes: level ? "Replay" : "New game" }))) return;
  }
  newRun();
}
/** The game of the mode and level now chosen, as it was left (else a new one). */
function resume() {
  epoch++;
  drag?.float.remove();
  drag = null;
  S = savedGame();
  if (!S) { newRun(); return; }
  const keptSel = read(SEL, -1);
  sel = Number.isInteger(keptSel) && S.cells[keptSel] >= 0 && !S.over ? keptSel : -1;
  const kept = read(FLOOR, 0), layers = rulesOf(S).layers || 1;
  setFloor(sel >= 0 ? Math.floor(sel / CELLS.length) : Number.isInteger(kept) ? Math.max(0, Math.min(layers - 1, kept)) : 0);
  if (sel >= 0) knob = facingYou(sel);
  save();
  render();
  checkHelp();
}
// The first level walks a newcomer through a hand, a knock and a turn (walk.js; Korbi, 20 Dec 2026: "user should get literally
// walked through what they need to do step by step").
function walkParlour() {
  walk("topple", "parlour", [
    { say: "Drag a piece from the tray onto the table, and let go where it fits.", at: () => $("tray"), until: () => S.laid >= 1,
      done: "Laid. Each domino stands facing one way, and falls along it." },
    { say: "Lay the other pieces of the hand. Dominoes of one colour that touch fall together, so build long runs of a colour.", at: () => $("tray"), until: () => S.due || S.laid >= 3,
      done: "The hand is down: time to knock." },
    { say: "Knock: drag a domino over, the way it should fall. It brings down the next one of its colour it falls onto, and on down the run.", at: () => $("stage"), until: () => S.score > 0,
      done: "Each domino that fell scored: the longer the run, the more each is worth." },
    { say: "To aim a run, tap a domino to choose it, then drag its brass handle round to turn it.", at: () => $("stage"), until: () => sel >= 0,
      done: "Turn it so it falls onto the next one of its colour. Tap the table to let it go." },
    { say: "Lay a hand, knock, again: reach the goal to open the next table.", at: () => $("goalBox") },
  ], { on: () => inLevels() && S?.level === 0 && !S.over });
}
function setMode(next) {
  if (next === mode) return;
  if (next === "infinite" && !patterns.any) { toast("Infinite play opens once a level is beaten."); return; }
  mode = next;
  write(MODE, mode);
  setSel(-1);
  resume();
}
/** Plays level n (0 on) as it was left, or new if it was not begun. */
function playLevel(n) {
  if (!isOpen(n)) return;
  camp.at = n;
  write(CAMP, camp);
  mode = "levels";
  write(MODE, mode);
  setSel(-1);
  resume();
}

// ---------- over the table: what the drawing says, in the screen's own pixels ----------
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const over = $("over"), marksG = el("g", { class: "tp-marks" }), fxG = el("g", { class: "tp-fx" });
over.append(marksG, fxG);
const pt = p => p.map(v => v.toFixed(1)).join(" ");
const hullD = hull => `M${hull.map(pt).join("L")}Z`;
/** Pixels to a unit of the table, at its middle. */
const unit = () => { const a = view.project(0, 0, 0), b = view.project(1, 0, 0); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
/** A score short enough to sit on a hexagon: 240, 1.4k, 12k. */
const short = n => (n < 1000 ? String(n) : n < 10000 ? `${(n / 1000).toFixed(1).replace(".0", "")}k` : `${Math.round(n / 1000)}k`);
const text = (cls, s, x, y, size) => {
  const t = el("text", { class: cls, x: x.toFixed(1), y: y.toFixed(1), "font-size": (size * scale()).toFixed(1) });
  t.textContent = s;
  return t;
};
/** Where a point of the table is on the page, in the client pixels a pointer event carries (view.project is the canvas's own). */
function onPage(x, y, z) {
  const [px, py] = view.project(x, y, z), r = view.canvas.getBoundingClientRect();
  return [px + r.left, py + r.top];
}
/**
 * The two ways a domino can be pushed, along its axis round it: the one slid to filled; with `gains`, what each would
 * score (none towards the table's edge, where only the domino itself would go). With the points it covers, to keep
 * words clear of.
 */
function compassEl(at, chosen, gains) {
  const [cx, cz] = view.centre(at), out = [], pts = [];
  for (const w of pushes(S.ax, at)) {
    const [ux, uz] = heading(w), vx = -uz, vz = ux, tip = 0.86, base = 0.5, wing = 0.17;
    const y0 = view.baseOf(at) + 0.01, p = (a, b) => view.project(cx + ux * a + vx * b, y0, cz + uz * a + vz * b), arrow = [p(tip, 0), p(base, wing), p(base, -wing)];
    out.push(el("path", { class: `tp-arrow${w === chosen ? " on" : ""}`, d: `M${arrow.map(pt).join("L")}Z` }));
    pts.push(...arrow);
    if (gains && hitBy(at, w).some(j => j >= 0)) {
      const [x, y] = view.project(cx + ux * 1.32, y0, cz + uz * 1.32);
      out.push(text("tp-gain", short(gains.get(w)), x, y + 4 * scale(), 12.5));
      pts.push([x, y - 9 * scale()], [x, y + 6 * scale()]);
    }
  }
  return { g: el("g", {}, ...out), pts };
}
// The chosen domino's handle: a brass arm out of its face along its axis, to a knob on the table this far out (in
// hexagons): past the domino's own foot, short of the one beside it.
const KNOB = 0.74;
const knobPoint = (at, way) => { const [cx, cz] = view.centre(at), [ux, uz] = heading(way); return [cx + ux * KNOB, view.baseOf(at) + 0.02, cz + uz * KNOB]; };
function handleEl(at, way) {
  const [cx, cz] = view.centre(at), [ux, uz] = heading(way), [x0, y0] = view.project(cx + ux * 0.1, view.baseOf(at) + SH * 0.42, cz + uz * 0.1), [x1, y1] = view.project(...knobPoint(at, way)), r = 7 * scale();
  const arm = cls => el("line", { class: cls, x1: x0.toFixed(1), y1: y0.toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1) });
  return { g: el("g", { class: "tp-handle" }, arm("under"), arm("arm"), el("circle", { cx: x1.toFixed(1), cy: y1.toFixed(1), r: r.toFixed(1) })), pts: [[x0, y0], [x1, y1 - r], [x1, y1 + r]] };
}
/** A line of words over a hexagon: above everything else drawn (`around`, points on the screen), or below it where there's no room above. */
function tagEl(words, i, around) {
  const s = scale(), [cx, cz] = view.centre(i), [x, top] = view.project(cx, view.topOf(i) + 0.15, cz), w = over.clientWidth, h = over.clientHeight || stage.clientHeight;
  const ys = around.map(p => Math.max(0, Math.min(h, p[1]))), half = Math.max(70, words.length * 3.4 * s);       // only what's in view counts
  let y = Math.min(top, ...ys) - 9 * s;
  if (y < 16 * s) y = Math.min(h - 6 * s, Math.max(top, ...ys) + 18 * s);
  let at = Math.min(w - half, Math.max(half, x));
  // the buttons for the floors lie over the table's top right: keep the words clear of them, as far as the left edge allows
  if (!floorsBox.hidden) {
    const f = floorsBox.getBoundingClientRect(), o = over.getBoundingClientRect();
    if (y > f.top - o.top - 14 * s && y < f.bottom - o.top + 4 * s && at + half > f.left - o.left - 4 * s) at = Math.max(half, f.left - o.left - 4 * s - half);
  }
  return text("tp-tag", words, at, y, 13);
}
// What a first game's empty table says, and nothing more once a piece is down: the plaque sits over the middle, where a first
// piece goes, so it comes back over nothing. The rest (the knock, turning) is said when it is due, as a line at the foot.
const HINT = ["Drag a piece onto the table.", "Dominoes of one colour that touch", "fall together when one is knocked.", "Lay them side by side, then knock.", "Past the bell, a fall scores 500 more."];
/** Words broken into lines of at most `width` characters. */
function wrapped(words, width) {
  const out = [];
  for (const word of words.split(" ")) out.push(out.length && out[out.length - 1].length + word.length < width ? `${out.pop()} ${word}` : word);
  return out;
}
/** A plaque in the middle of the table: the lines of words, each as its class says, on a ground of brass-edged sheet. */
function plaqueEl(lines, w, h) {
  const s = scale(), gap = 15 * s, height = lines.length * gap + 22 * s, top = h / 2 - height / 2;
  return [el("rect", { class: "tp-plaque", x: (w / 2 - 128 * s).toFixed(1), y: top.toFixed(1), width: (256 * s).toFixed(1), height: height.toFixed(1), rx: 5 }),
    ...lines.map(([cls, words], k) => text(cls, words, w / 2, top + 20 * s + k * gap, 11))];
}
/** What a new level says on its empty table: its number and name, what it adds, and its goal (and, to someone who has never played, how to begin). Gone when the first piece is down. */
function levelPlaque(w, h, first) {
  const L = LEVELS[S.level];
  return plaqueEl([["tp-ltitle", `${S.level + 1}  ${L.name}`], ...wrapped(L.about, 36).map(t => ["tp-hint", t]), ...(first ? HINT.slice(0, 3).map(t => ["tp-hint", t]) : []), ["tp-ltitle", `Goal ${fmt(L.goal)}`]], w, h);
}
function drawOver() {
  const w = over.clientWidth || stage.clientWidth, h = over.clientHeight || stage.clientHeight;
  over.setAttribute("viewBox", `0 0 ${w} ${h}`);
  if (!S) return;
  const { ring = [], stay = [], compass, tag, ghost, handle, ax = S.ax } = marks, ghostAx = new Map((ghost?.laid || []).map((i, k) => [i, axesOf(ghost.laid)[k]]));
  const axOf = i => ghostAx.get(i) ?? (ax[i] >= 0 ? ax[i] : 0), kids = [], pts = [];
  const add = ({ g, pts: p }) => { kids.push(g); pts.push(...p); };
  for (const [list, cls, grow] of [[stay, "tp-stay", 1.1], [ring, "tp-ring", 1.12]]) for (const i of list) { const hull = view.outlineOf(i, axOf(i), grow); add({ g: el("path", { class: cls, d: hullD(hull) }), pts: hull }); }
  if (compass) add(compassEl(...compass));
  if (handle) add(handleEl(...handle));
  if (tag) kids.push(tagEl(...tag, pts));
  const bare = !ghost && !ring.length && !compass && !handle && !S.over && S.laid === 0;       // nothing laid yet, nothing held
  if (bare && S.level >= 0) kids.push(...levelPlaque(w, h, !read(SEEN, false)));
  else if (bare && !read(SEEN, false)) {
    const lines = HINT.map((t, k) => text("tp-hint", t, w / 2, h / 2 + (k - 2) * 15 * scale() + 4 * scale(), 11));
    kids.push(el("rect", { class: "tp-plaque", x: (w / 2 - 128 * scale()).toFixed(1), y: (h / 2 - 48 * scale()).toFixed(1), width: (256 * scale()).toFixed(1), height: (92 * scale()).toFixed(1), rx: 5 }), ...lines);
  }
  marksG.replaceChildren(...kids);
}
let turned = view.spin;
view.onPaint(() => {
  if (!S) return;
  if (view.spin !== turned) { turned = view.spin; drawTray(); }        // the table turned a quarter, as the screen did: so do the pieces under it
  drawOver();                                                            // a tilt, a zoom or a resize moves everything drawn over it
});

/**
 * The table: as it stands, or with extra: { cells, ax, mod (a table to draw instead), bell (where it hangs, if not where it
 * hangs now), fresh (dominoes just stood up), ghost ({ laid, kinds, mod }: a piece held over it, a colour to each domino), ease (a domino turned eases
 * round), ring (hexagons to ring), stay (hexagons that would stay standing), tag ([text, hexagon]), compass ([hexagon,
 * the way slid to, gains]), handle ([hexagon, way]) }.
 */
function drawBoard(extra = {}) {
  const ghost = extra.ghost, ax = extra.ax || S.ax;
  view.terrain(rulesOf(S));
  view.set({ cells: extra.cells || S.cells, ax, mod: extra.mod || S.mod || null, bell: extra.bell ?? S.bell, fresh: extra.fresh || [], ghost: ghost && { laid: ghost.laid, kinds: ghost.kinds, ax: axesOf(ghost.laid), mod: ghost.mod || 0 }, ease: !!extra.ease });
  setMarks({ ...extra, ax });
}
function setMarks(extra) {
  marks = { ring: extra.ring || [], stay: extra.stay || [], compass: extra.compass || null, tag: extra.tag || null, ghost: extra.ghost || null, handle: extra.handle || null, ax: extra.ax || S.ax };
  drawOver();
}

/** When the knock comes: now, after this hand, or in so many. */
function knockWords() {
  const n = untilKnock(S);
  return n === 0 ? "Knock now" : n === 1 ? "Knock after this hand" : `Knock in ${n} hands`;
}
const STAR = "★", HOLLOW = "☆";
const starsWords = n => STAR.repeat(n) + HOLLOW.repeat(3 - n);
/** How far a score has come on the meter (0 to 1): the three stretches, to the goal and the two stars beyond it, equal. */
function meterAt(stars, score) {
  const cuts = [0, ...stars];
  for (let k = 1; k < cuts.length; k++) if (score < cuts[k]) return (k - 1 + (score - cuts[k - 1]) / (cuts[k] - cuts[k - 1])) / 3;
  return 1;
}
let counting = 0;            // the frame of a score being counted up
/**
 * The strip. `shown` is what its numbers say ({ score, stars, best }): the game's own, but while a fall plays the figures
 * of the game before it, which `landScore` brings up to date as the points rise from the table, so the number moves when
 * the dominoes have fallen and not when the finger lifted.
 */
function drawStrip(shown = { score: S.score, stars: S.stars || 0, best: Math.max(read(BEST, 0), S.score) }) {
  const levels = onTable(), L = levels ? levelRules(S.level) : null;
  if (shown.score === S.score) cancelAnimationFrame(counting);
  $("score").textContent = fmt(shown.score);
  $("best").textContent = fmt(shown.best);
  $("bestBox").hidden = levels;
  $("goalBox").hidden = !levels;
  $("meter").hidden = !levels;
  if (levels) {
    $("goal").textContent = fmt(L.goal);
    $("goalBox").classList.toggle("met", shown.stars >= 1);
    $("lname").textContent = inInfinite() ? `Infinite · ${L.name}` : `${S.level + 1}  ${L.name}`;
    $("fill").style.width = `${(meterAt(L.stars, shown.score) * 100).toFixed(1)}%`;
    $("lstars").textContent = starsWords(shown.stars);
    $("lstars").setAttribute("aria-label", plural(shown.stars, "star"));
  }
  const k = $("knock");
  k.className = `tp-knock${S.due && !S.over ? " now" : ""}`;
  k.textContent = S.over ? "" : S.lab ? "Lab: slide a domino to knock it" : knockWords();
  k.title = S.over ? "" : "A knock: press a domino and slide it along its axis, the way it should fall";
  // a due knock may be skipped, for a hundred per cent more on the next; while that stands, the badge says so (and no second skip)
  $("skipBtn").hidden = S.over || !S.due || !!S.boost || newcomer();            // a first knock is for pushing: Skip comes with the second
  $("skipBtn").disabled = !canSkip(S);
  $("skipBtn").title = canSkip(S) ? "Skip this knock: the next one scores 100% more" : "No piece in hand would fit without the knock";
  $("boost").hidden = S.over || !S.boost;
}
function drawTray() {
  $("tray").hidden = S.over;
  $("result").hidden = !S.over;
  $("levelsBtn").hidden = !inLevels();
  $("againBtn").textContent = inLevels() ? "Replay" : inInfinite() ? "Next table" : "New game";
  if (S.over) {
    const best = read(BEST, 0);
    $("verdict").textContent = onTable() ? levelVerdict() : `No room: ${fmt(S.score)}${S.score >= best && S.score > 0 ? ", your best" : ""}`;
    return;
  }
  $("tray").classList.toggle("waiting", S.due);
  const rules = rulesOf(S);
  for (const b of document.querySelectorAll(".tp-piece")) {
    const slot = Number(b.dataset.slot), h = S.hand[slot];
    b.replaceChildren(...(h ? [pieceSvg(h, false, view.spin, rules.palette === "levels").svg] : []));
    b.disabled = !h;
    b.classList.toggle("cant", !!h && !S.due && !fitsAnywhere(S.cells, h.piece, rules, !!h.bridge));
    b.classList.toggle("lifted", drag?.slot === slot && drag.moved);
    b.setAttribute("aria-label", h ? `A ${pieceWords(h)} of ${PIECES[h.piece].cells.length}${S.due ? ", after the knock" : ": drag it onto the table"}` : "Laid");
  }
}
/** What a piece in hand is, in words: a bridge, a twin, a heavy piece, a gate (and the colours it names), a colour. */
function pieceWords(h) {
  const name = c => (rulesOf(S).palette === "levels" ? COLOUR_NAMES[c] : ["gold", "green", "blue"][c]);
  return h.bridge ? "bridge" : h.colours ? `twin (${h.colours.map(name).join(" and ")})` : h.mod >= 10 ? `gate (${gateOf(h.mod).map(name).join(" and ")})` : h.mod ? `heavy ${name(h.colour)} piece` : `${name(h.colour)} piece`;
}
/** The table as it stands, with the chosen domino shown if there is one. */
function redraw() { if (sel >= 0 && S.cells[sel] >= 0 && !S.over) showChosen(); else drawBoard(); }
function render(extra) { if (extra) drawBoard(extra); else redraw(); drawStrip(); drawTray(); drawFloors(); }

/** What the best push on the dominoes joined to one comes to, in words: how many, how many of them fall, the points. */
function bestWords(best) {
  const extras = `${best.rings ? ", the bell" : ""}${best.gilded ? ", gilded" : ""}${best.crossed ? ", crossing" : ""}`;
  if (best.size === 1 && !best.balls) return `On its own: +${fmt(best.gain)}${extras}`;
  const dominoes = best.fell - best.balls, how = dominoes === best.size ? `all fall in ${best.steps}` : `${dominoes} fall at most`;
  return `${best.size} together: ${how}${best.balls ? `, ${plural(best.balls, "ball")} roll${best.balls > 1 ? "" : "s"}` : ""}, +${fmt(best.gain)}${extras}`;
}
/** How a finished game of a level reads: what it came to, and whether it beat the level. */
function levelVerdict() {
  const L = levelRules(S.level);
  return S.stars >= 1 ? `No room: ${fmt(S.score)}. ${inInfinite() ? "Goal met" : "Beaten"}, ${starsWords(S.stars)}` : `No room: ${fmt(S.score)}, ${fmt(L.goal - S.score)} short of ${fmt(L.goal)}`;
}

// ---------- floors ----------
const floorsBox = $("floors"), floorOf = i => Math.floor(i / CELLS.length);
/** Puts floor l (0 on) in play: the table draws it whole and the others faint, and a press, a drag and a laid piece mean it. */
function setFloor(l) {
  const rules = rulesOf(S);
  view.terrain(rules);
  floor = Math.max(0, Math.min((rules.layers || 1) - 1, l));
  view.setFloor(floor);
  write(FLOOR, floor);
  drawFloors();
}
/** The buttons at the table's side, the highest floor at the top, each with the dominoes standing on it; none where there is one floor. */
function drawFloors() {
  const rules = rulesOf(S), layers = rules.layers || 1, ys = floorYs(rules);
  floorsBox.hidden = layers < 2;
  if (layers < 2) { floorsBox.replaceChildren(); return; }
  const counts = Array.from({ length: layers }, (_, l) => S.cells.filter((c, i) => c >= 0 && floorOf(i) === l).length);
  floorsBox.replaceChildren(...Array.from({ length: layers }, (_, l) => l).sort((a, b) => ys[b] - ys[a]).map(l => {
    const b = document.createElement("button"), name = document.createElement("span"), n = document.createElement("b");
    b.type = "button";
    b.dataset.floor = l;
    b.setAttribute("aria-pressed", String(l === floor));
    b.setAttribute("aria-label", `${floorName(rules, l, ys)} floor, ${plural(counts[l], "domino", "dominoes")}`);
    name.textContent = floorName(rules, l, ys);
    n.textContent = counts[l];
    b.append(name, n);
    return b;
  }));
}
floorsBox.addEventListener("click", e => {
  const b = e.target.closest("button[data-floor]");
  if (!b || drag) return;
  const l = Number(b.dataset.floor);
  if (l === floor) return;
  if (sel >= 0 && floorOf(sel) !== l) setSel(-1);
  setFloor(l);
  redraw();
});
floorsBox.addEventListener("pointerdown", e => e.stopPropagation());

// ---------- choosing a domino, and turning it ----------
function setSel(i) { sel = i; if (!S?.lab) write(SEL, i); }
/** The way along a domino's axis that points down the screen, towards you: where its handle sits, clear of it. */
function facingYou(i) {
  const a = S.ax[i], [cx, cz] = view.centre(i), [, y0] = view.project(cx, 0, cz);
  const down = w => { const [ux, uz] = heading(w), [x, y] = view.project(cx + ux, 0, cz + uz); return y - y0 + x * 1e-4; };
  return down(a) >= down(a + AXES) ? a : a + AXES;
}
/** The hexagons a knock moves, to be ringed: the dominoes that fall and the balls it sets rolling. */
const ringed = k => [...k.fell.map(f => f[0]), ...k.rolls.map(r => r.from)];
/** The chosen domino (turned to `ax` while a finger turns it): its handle, and what the best push on what it's joined to would fell, ringed and written. */
function showChosen(ax = S.ax, ease = false) {
  const rules = rulesOf(S), best = longest(S.cells, ax, sel, S.bell, rules, S.boost, S.mod || null), fell = best.at >= 0 ? ringed(knockOn(S.cells, ax, best.at, best.way, S.bell, rules, S.boost, S.mod || null)) : [];
  const down = new Set(fell), stay = group(S.cells, sel, rules, S.mod || null).filter(j => !down.has(j));
  drawBoard({ ax, ease, handle: [sel, knob], ring: fell, stay, tag: [bestWords(best), sel] });
}
function choose(i) {
  if (Math.floor(i / CELLS.length) !== floor) setFloor(Math.floor(i / CELLS.length));
  setSel(i);
  knob = facingYou(i);
  showChosen();
}
function letGo() {
  if (sel < 0) return;
  setSel(-1);
  drawBoard();
}
/** A tap on the chosen domino: a step of thirty degrees, clockwise. */
function step() {
  knob = (knob + WAYS - 1) % WAYS;
  S = turnDomino(S, sel, knob % AXES);
  save();
  showChosen(S.ax, true);
}
/** Whether a finger is on the chosen domino's knob. */
function onKnob(e) {
  if (sel < 0) return false;
  const [x, y] = onPage(...knobPoint(sel, knob));
  return Math.hypot(e.clientX - x, e.clientY - y) < 22 * scale();
}
/**
 * A finger turning the chosen domino, to the nearest thirty degrees: by its handle, to point where the finger is; by its
 * body, to face the way the finger is dragged, once it's gone a third of a hexagon (a press high on the slab meets the
 * table behind its foot, so where the finger is says nothing until it moves).
 */
function turnTo(h, e) {
  const p = view.pointAt(e.clientX, e.clientY), [cx, cz] = h.onKnob ? view.centre(sel) : h.p0 || [];
  if (!p || cx == null) return;
  h.far = Math.max(h.far || 0, Math.hypot(p[0] - cx, p[1] - cz));
  if (Math.hypot(p[0] - cx, p[1] - cz) < (h.onKnob ? 0.3 : 0.34)) return;
  const way = ((Math.round(-Math.atan2(p[1] - cz, p[0] - cx) / (Math.PI / 6)) % WAYS) + WAYS) % WAYS;
  if (way === knob) return;
  knob = way;
  h.axis = way % AXES;
  const ax = S.ax.slice();
  ax[sel] = h.axis;
  showChosen(ax, true);
}

// ---------- pushing ----------
// A slide counts once it's gone this far along the axis from where the finger pressed (in hexagons, and no less than a
// fingertip's few pixels), and not if the finger is further than REACH from the domino: let go there and nothing happens.
const DEAD = 0.55, REACH = 2.6, NUDGE = 18;
/** The way along the pressed domino's axis the finger has slid it, or -1. */
function slidWay(h, e) {
  const p = view.pointAt(e.clientX, e.clientY);
  if (!p || !h.p0) return -1;
  const a = S.ax[h.at], [ux, uz] = heading(a), along = (p[0] - h.p0[0]) * ux + (p[1] - h.p0[1]) * uz, [cx, cz] = view.centre(h.at);
  if (Math.abs(along) < Math.max(DEAD, (NUDGE * scale()) / unit()) || Math.hypot(p[0] - cx, p[1] - cz) > REACH) return -1;
  return along > 0 ? a : a + AXES;
}
/**
 * A domino pressed: the two ways it could go, each with what it would score, until it's slid one way; then what a push
 * that way would fell ringed, what of its colour would stay standing marked, the steps and the points.
 */
function showPress(h) {
  const { at, way } = h, rules = rulesOf(S), tries = new Map(pushes(S.ax, at).map(w => [w, knockOn(S.cells, S.ax, at, w, S.bell, rules, S.boost, S.mod || null)]));
  if (way < 0) {
    setMarks({ compass: [at, -1, new Map([...tries].map(([w, k]) => [w, k.gain]))], tag: [S.due || S.lab ? "Slide it along its axis to push" : `Slide to see a push: ${knockWords().toLowerCase()}`, at] });
    return;
  }
  const k = tries.get(way), fell = new Set(ringed(k)), stay = group(S.cells, at, rules, S.mod || null).filter(j => !fell.has(j));
  const words = `${k.fell.length}${k.rolls.length ? ` and ${plural(k.rolls.length, "ball")}` : ""} in ${plural(k.steps, "step")}: +${fmt(k.gain)}${k.rings ? ", the bell" : ""}${k.boosted ? ", skipped" : ""}${k.gilded ? ", gilded" : ""}${k.crossed ? ", crossing" : ""}${stay.length ? `; ${stay.length} stand` : ""}`;
  setMarks({ ring: [...fell], stay, compass: [at, way], tag: [S.due || S.lab ? words : `${words} (${knockWords().toLowerCase()})`, at] });
}

// ---------- a piece laid, a knock ----------
// What runs by the page's own clock stands still with the game, as the table does: the menu or a help sheet open, the
// animations (the points rising, the score swelling) are held and the timers (`later`) stop counting, and they go on after.
const running = new Set(), timers = new Set();
const animate = (node, frames, opts) => {
  if (!node?.animate) return Promise.resolve();
  const a = node.animate(frames, { fill: "both", ...opts });
  running.add(a);
  if (isPaused()) a.pause();
  return a.finished.catch(() => {}).finally(() => running.delete(a));
};
function startTimer(t) { t.from = performance.now(); t.id = setTimeout(() => { timers.delete(t); t.fn(); }, t.left); }
/** `fn` after `ms` of the game's time (not counting while it stands still). */
function later(ms, fn) {
  const t = { fn, left: ms, id: 0, from: 0 };
  timers.add(t);
  if (!isPaused()) startTimer(t);
}
onPause(() => {
  for (const a of running) a.pause();
  for (const t of timers) if (t.id) { clearTimeout(t.id); t.id = 0; t.left = Math.max(0, t.left - (performance.now() - t.from)); }
}, () => {
  for (const a of running) a.play();
  for (const t of timers) if (!t.id) startTimer(t);
});
const wait = ms => new Promise(r => setTimeout(r, ms));
function settle() {
  if (S.lab) return;
  if (!inLevels() && S.score > read(BEST, 0)) write(BEST, S.score);          // Classic's best is Classic's: a level's scores are another measure
  if (S.laid >= 3) write(SEEN, true);
  if (inLevels() && S.stars > camp.stars[S.level]) { camp.stars[S.level] = S.stars; write(CAMP, camp); }
  save();
}
/** The one line a level's first win gets: that it is beaten, and what that opened. */
function beatenWords() {
  const next = LEVELS[S.level + 1];
  return `${LEVELS[S.level].name} beaten. ${next ? `${next.name} is open.` : `That is all ${LEVELS.length}.`}`;
}
async function commitLay(slot, q, r, onFloor = floor) {
  if (playing || S.over || S.due) return;
  playing = true;
  setSel(-1);
  const done = lay(S, slot, q, r, onFloor);
  S = done.state;
  settle();
  render({ fresh: done.laid });
  if (done.dealt && !S.over) for (const b of document.querySelectorAll(".tp-piece svg")) animate(b, [{ transform: "scale(.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 220, easing: "ease-out" });
  if (done.due) {
    animate($("knock"), [{ transform: "scale(1.15)" }, { transform: "scale(1)" }], { duration: 360, easing: "ease-out" });
    if (S.sets <= 3) toast(`Knock now: press a domino and slide it along its axis${newcomer() ? "" : ", or Skip it for +100% on the next knock"}`);
  }
  await wait(260);
  playing = false;
  checkHelp();
  if (S.over && !S.lab) roundOver("topple");
}
/** Skips the knock that's due: nothing falls, and the next knock's points are doubled (the bell's 500 comes on top). */
function commitSkip() {
  if (playing || !canSkip(S)) return;
  setSel(-1);
  S = skip(S).state;
  settle();
  render();
  toast("Skipped: the next knock scores double (the bell's 500 still comes on top)");
}
async function commitKnock(i, way) {
  if (playing || S.over || (!S.due && !S.lab)) return;
  playing = true;
  setSel(-1);
  const before = S, first = inLevels() && camp.stars[S.level] < 1, firstEver = newcomer(), shown = { score: S.score, stars: S.stars || 0, best: Math.max(read(BEST, 0), S.score) }, done = knock(S, i, way);
  S = done.state;
  settle();
  if (firstEver && !S.lab) write(KNOCKED, true);
  // the table as it stood, then the dominoes fall one after another, each along its own axis; the bell leaves where it
  // hung when they've passed it; the score stays what it was until they have fallen and the points rise
  drawBoard({ cells: before.cells, ax: before.ax, bell: before.bell });
  drawStrip(shown);
  const falling = view.fall({ fell: done.fell, rolls: done.rolls, bell: { rang: done.rang, to: done.rang ? S.bell : -1 } });
  const times = (1 + (done.boosted ? 1 : 0)) * (done.gilded || done.crossed ? 2 : 1), level = S.level;
  const mine = epoch;
  later(100 + done.steps * 90, () => { if (mine !== epoch) return; popup([...done.fell.map(f => f[0]), ...done.rolls.map(r => r.from)], done.gain, times, done.bell); landScore(shown.score); });
  await falling;
  render();
  playing = false;
  if (first && S.stars >= 1 && S.level === level) toast(beatenWords());
  else if (firstEver && !S.lab && !inLevels()) toast("A domino turns: tap one to choose it, then drag its brass handle round.");   // (Levels walks a newcomer through it)
  checkHelp();
  if (S.over && !S.lab) roundOver("topple");
}
/** The strip's score, brought up to the game's as a fall's points rise: counted up, the number swelling, the meter and stars following. */
function landScore(from) {
  drawStrip();
  if (from === S.score || calm()) return;
  const to = S.score, t0 = performance.now(), D = 480;
  const tick = now => {
    const u = Math.min(1, (now - t0) / D);
    $("score").textContent = fmt(Math.round(from + (to - from) * (1 - (1 - u) ** 3)));
    if (u < 1) counting = requestAnimationFrame(tick);
  };
  tick(t0);
  animate($("score"), [{ transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
}
/** The points of a knock rising from where it fell: with a skip's or the gilding's multiplier (`times`), as the points before it and the times, and the bell's flat sum after them. */
function popup(cells, gain, times, bell = 0) {
  const mids = cells.map(i => view.centre(i)), x = mids.reduce((a, m) => a + m[0], 0) / cells.length, z = mids.reduce((a, m) => a + m[1], 0) / cells.length;
  const rise = cells.reduce((a, i) => a + view.baseOf(i), 0) / cells.length, [px, py] = view.project(x, rise + SH, z), t = text(`tp-pop${cells.length >= 10 || times > 1 || bell ? " big" : ""}`, `${times > 1 ? `+${fmt((gain - bell) / times)} ×${times}` : `+${fmt(gain - bell)}`}${bell ? ` +${fmt(bell)} bell` : ""}`, px, py, cells.length >= 10 || times > 1 || bell ? 24 : 19);
  fxG.append(t);
  animate(t, [{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${-34 * scale()}px)`, opacity: 0 }], { duration: 1200, easing: "ease-out" }).then(() => t.remove());
}

// ---------- dragging a piece ----------
/** Where a piece held with its footprint's middle at a point on the screen would go, or null if it doesn't fit there. */
function spotAt(h, px, py) {
  const p = view.pointAt(px, py), b = bounds(h.piece);
  if (!p) return null;
  const [q, r] = hexAt(p[0] - b.cx, p[1] - b.cz);
  return coverFor(S.cells, h, q, r, rulesOf(S), floor) ? { q, r, floor } : null;
}
function floatEl(h) {
  const d = document.createElement("div"), u = unit(), art = pieceSvg(h, true, view.spin, rulesOf(S).palette === "levels");
  d.className = "tp-float";
  d.style.width = `${u * art.width}px`;
  d.style.height = `${u * art.height}px`;
  d.append(art.svg);
  document.body.append(d);
  // where the footprint's middle lies in the float, so it's that which sits under the finger
  d.foot = [u * art.foot[0], u * art.foot[1]];
  d.reach = u * art.height;
  return d;
}
/** Whether a piece in hand fits somewhere on a floor. */
const fitsOn = (h, l) => CELLS.some(([q, r]) => coverFor(S.cells, h, q, r, rulesOf(S), l));
function startDrag(e, slot) {
  const h = S.hand[slot];
  if (playing || S.over || !h || e.button > 0) return;
  e.preventDefault();
  sound.unlock();
  if (S.due) { toast("Knock a domino first: press one and slide it along its axis"); return; }
  if (!fitsAnywhere(S.cells, h.piece, rulesOf(S), !!h.bridge)) { toast("That piece fits nowhere now"); return; }
  // a piece that fits only on another floor brings that floor into play
  const other = Array.from({ length: rulesOf(S).layers || 1 }, (_, l) => l).find(l => fitsOn(h, l));
  if (other !== undefined && !fitsOn(h, floor)) setFloor(other);
  drag?.float.remove();
  if (sel >= 0) letGo();
  // held above the finger, its foot a hexagon clear of it, so where it's going is in sight (a mouse needs no lift)
  const float = floatEl(h), lift = e.pointerType === "mouse" ? 0 : Math.max(48, float.reach / 2 + unit() * 1.1);
  drag = { slot, ...h, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, lift, at: null, float };
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
  moveDrag(e);
}
function moveDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) { drag.moved = true; drawTray(); }
  const px = e.clientX, py = e.clientY - (drag.moved ? drag.lift : 0), spot = drag.moved ? spotAt(drag, px, py) : null;
  const f = drag.float;
  f.style.left = `${px - f.foot[0]}px`;
  f.style.top = `${py - f.foot[1]}px`;
  f.style.visibility = drag.moved && !spot ? "visible" : "hidden";   // where it fits it's shown in its place
  if (spot?.q === drag.at?.q && spot?.r === drag.at?.r && spot?.floor === drag.at?.floor && drag.drawn) return;
  drag.at = spot;
  drag.drawn = true;
  if (!spot) { drawBoard(); return; }
  // the dominoes it would join, ringed, and what their best push would fell, facing as they stand and as the piece comes
  const rules = rulesOf(S), laid = coverFor(S.cells, drag, spot.q, spot.r, rules, spot.floor), cells = S.cells.slice(), ax = S.ax.slice(), mod = S.mod ? S.mod.slice() : null, faces = axesOf(laid), kinds = laid.map((_, k) => colourAt(drag, k));
  laid.forEach((i, k) => { cells[i] = kinds[k]; ax[i] = faces[k]; if (mod) mod[i] = drag.mod || 0; });
  const joined = group(cells, laid[0], rules, mod), grew = joined.length > laid.length;
  drawBoard({ ghost: { laid, kinds, mod: drag.mod || 0 }, ring: grew ? joined : [], tag: grew ? [bestWords(longest(cells, ax, laid[0], S.bell, rules, S.boost, mod)), laid[0]] : null });
}
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { slot, at: spot, moved } = drag;
  drag.float.remove();
  drag = null;
  if (spot) commitLay(slot, spot.q, spot.r, spot.floor);
  else { render(); if (!moved) toast("Drag a piece onto the table to lay it"); }       // a tap on a piece is a try, not a move
}

// ---------- fingers on the table ----------
// One finger: on the chosen domino or its knob it turns it; on another domino a tap chooses it and a slide along its axis
// pushes it (when the knock is due; else it only shows what the push would do); on the bare table a tap lets the chosen
// one go, a double tap zooms in there (or back out), and a drag moves the table when it's zoomed, else tilts it. A second
// finger makes it a pinch, and whatever the first was doing comes to nothing: a pinch never pushes or turns.
const SLOP = 10, HOLD = 220;                      // a tap may wander this many pixels
const DOUBLE_MS = 420;                            // from the lift of one tap to the lift of the next: a thumb is slower than a mouse
let lastTap = null;
stage.addEventListener("pointerdown", e => {
  sound.unlock();
  if (drag || e.button > 0) return;
  e.preventDefault();
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  try { stage.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
  if (fingers.size === 2) { startPinch(); return; }
  if (fingers.size > 2 || pinch) return;
  const live = !playing && !S.over, i = live ? view.cellAt(e.clientX, e.clientY) : -1, base = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false };
  if (live && sel >= 0 && (onKnob(e) || i === sel)) hand = { ...base, kind: "turn", onKnob: onKnob(e), axis: S.ax[sel], knob0: knob, p0: view.pointAt(e.clientX, e.clientY) };
  else if (i >= 0 && S.cells[i] >= 0) {
    const h = hand = { ...base, kind: "press", at: i, way: -1, p0: view.pointAt(e.clientX, e.clientY) };
    // held without sliding, the two ways it could go come up, to read their scores
    h.hold = setTimeout(() => { if (hand === h && !h.moved) { h.shown = true; showPress(h); } }, HOLD);
  } else hand = { ...base, kind: "table" };
  armHelp(e, () => { const at = view.cellAt(e.clientX, e.clientY); return at >= 0 ? featuresAtCell(S, at, rulesOf(S)) : []; });
});
stage.addEventListener("wheel", e => {
  e.preventDefault();
  view.level();
  view.zoomAt(view.zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), e.clientX, e.clientY);
}, { passive: false });
stage.addEventListener("gesturestart", e => e.preventDefault());       // Safari's own pinch, which would zoom the page
function moveFinger(e) {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch) { movePinch(); return; }
  const h = hand;
  if (!h || h.id !== e.pointerId || h.kind === "spent") return;
  let dx = e.clientX - h.x, dy = e.clientY - h.y;
  h.x = e.clientX; h.y = e.clientY;
  if (!h.moved) {
    if (Math.hypot(e.clientX - h.x0, e.clientY - h.y0) < SLOP * scale()) return;
    h.moved = true;
    dx = e.clientX - h.x0; dy = e.clientY - h.y0;
    clearTimeout(h.hold);
  }
  if (h.kind === "turn") turnTo(h, e);
  else if (h.kind === "press") {
    const way = slidWay(h, e);
    if (way !== h.way || !h.shown) { h.way = way; h.shown = true; showPress(h); }
  } else if (h.kind === "table") {
    if (view.zoom > 1.001) view.panBy(dx, dy);
    else view.tilt((h.y - h.y0) * 0.0016, -(h.x - h.x0) * 0.0016);
  }
}
function lift(e, cancelled = false) {
  if (!fingers.delete(e.pointerId)) return;
  if (pinch) { if (fingers.size < 2) endPinch(); return; }
  const h = hand;
  if (!h || h.id !== e.pointerId) return;
  hand = null;
  clearTimeout(h.hold);
  if (h.kind === "table") { if (h.moved || cancelled) view.level(); else tapTable(e); return; }
  if (h.kind === "spent" || cancelled || playing || S.over) { if (h.kind === "turn") knob = h.knob0; redraw(); return; }
  if (h.kind === "turn") {
    // slid along its own axis with the knock due, it was most likely meant as a push: say how
    const meant = h.moved && !h.onKnob && h.far >= DEAD && h.axis === S.ax[sel] && S.due && !S.lab;
    if (h.moved && h.axis !== S.ax[sel]) { S = turnDomino(S, sel, h.axis); save(); }
    if (!h.moved && !h.onKnob) step();
    else showChosen();
    if (meant) toast("A chosen domino turns: tap the table to let it go, then push it");
  } else if (h.kind === "press") {
    if (!h.moved) choose(h.at);
    else if (h.way >= 0 && (S.due || S.lab)) commitKnock(h.at, h.way);
    else {
      redraw();
      if (h.way >= 0) toast(`The knock comes ${untilKnock(S) === 1 ? "after this hand" : `in ${untilKnock(S)} hands`}`);
    }
  }
}
function tapTable(e) {
  // timed by when the touches happened, not when they're handled, which a busy frame can put off
  const now = e.timeStamp, twice = lastTap && now - lastTap.t < DOUBLE_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40 * scale();
  lastTap = twice ? null : { t: now, x: e.clientX, y: e.clientY };
  letGo();
  view.level();
  if (twice) view.zoomTo(view.zoom > 1.001 ? 1 : ZOOM, e.clientX, e.clientY);
}
function startPinch() {
  clearHelp();
  const h = hand;
  hand = null;
  if (h) { clearTimeout(h.hold); if (h.kind === "turn") knob = h.knob0; if (h.kind !== "table") redraw(); }
  view.level();
  const [a, b] = [...fingers.values()];
  pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
}
function movePinch() {
  const [a, b] = [...fingers.values()];
  if (!a || !b) return;
  const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  view.zoomAt(view.zoom * (d / pinch.d), pinch.mid[0], pinch.mid[1]);
  view.panBy(mid[0] - pinch.mid[0], mid[1] - pinch.mid[1]);
  pinch.d = d;
  pinch.mid = mid;
}
function endPinch() {
  pinch = null;
  // the finger still down does nothing more until it lifts
  const [id] = fingers.keys();
  if (id != null) hand = { id, kind: "spent" };
}

// ---------- messages, the menu ----------
let toastTimer = 0;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  // held upright the pieces lie along the foot, and the words are read just before reaching for one: so above them, not over
  const side = document.querySelector(".tp-side").getBoundingClientRect();
  t.style.bottom = side.width > innerWidth * 0.6 ? `${Math.round(innerHeight - side.top + 8)}px` : "";
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
// ---------- help: what a feature is, with a little scene (topple-help.js, topple-help-ui.js) ----------
// Shown in Levels only (Classic has nothing of its own) and never in a watching frame, which shows and writes nothing. A
// dialog pauses the game (it is a `pauses` dialog), and each feature is explained once on its own, kept as topple:help: all of
// a level's the first time it is played, a piece the first time it is dealt, and on a long press whenever asked.
const help = createHelp({
  dialog: $("tpHelp"),
  seen: () => read(HELP, []),
  mark: ids => write(HELP, [...new Set([...read(HELP, []), ...ids])]),
  allowed: () => onTable() && !IN_FRAME,
});
/** Explains whatever this level has, or this hand holds, that has not been explained: when a level opens and when a hand appears. */
function checkHelp() {
  if (S && inLevels() && S.level === 0 && !S.laid && !S.lab) walkParlour();
  if (!S || S.over || playing || drag || !inLevels() || IN_FRAME || help.isOpen() || $("menuDlg").open) return;
  const have = new Set([...featuresOfRules(rulesOf(S)), ...S.hand.flatMap(featuresOfHand)]), seen = read(HELP, []);
  help.open(ORDER.filter(id => have.has(id) && !seen.includes(id)));
}
// A long press (held HOLD_HELP milliseconds, the finger moving no more than HOLD_MOVE pixels) on a hexagon, a domino or a
// piece in hand explains what is there, if it is anything. It cancels the touch it came from (no piece laid, no domino
// chosen or pushed), and the click after it is let through to nothing. A slide, a drag or a second finger first is no press.
const HOLD_HELP = 500, HOLD_MOVE = 8;
let pressing = null, held = null, muteUntil = 0;     // the finger that may become a long press: { id, x, y, timer }; the one that did; until when clicks are let through to nothing
function armHelp(e, find) {
  clearHelp();
  if (!onTable() || IN_FRAME || !S || S.over) return;
  const p = { id: e.pointerId, x: e.clientX, y: e.clientY };
  p.timer = setTimeout(() => {
    pressing = null;
    if (playing || pinch) return;
    const ids = find();
    if (!ids.length) return;
    held = p.id;
    muteUntil = performance.now() + 2500;
    if (drag) { drag.float.remove(); drag = null; }
    if (hand) { clearTimeout(hand.hold); hand = { id: hand.id, kind: "spent" }; }
    render();
    help.open(ids);
  }, HOLD_HELP);
  pressing = p;
}
function clearHelp() { if (pressing) clearTimeout(pressing.timer); pressing = null; }
/** A finger that has wandered is not holding. */
function strayHelp(e) { if (pressing && e.pointerId === pressing.id && Math.hypot(e.clientX - pressing.x, e.clientY - pressing.y) > HOLD_MOVE * scale()) clearHelp(); }
/** A finger lifted: not held any longer; if it had opened help, the click it ends with is still let through to nothing, a moment more. */
function endHold(e) {
  if (pressing?.id === e.pointerId) clearHelp();
  if (held === e.pointerId) { held = null; muteUntil = performance.now() + 400; }
}

/** The levels, three to a row: each its table in miniature, its number and name, its goal and the stars won. Those not yet open are
 *  dimmed; any open one can be played at any time, as it was left. In infinite play (`ticks`) a tap on a beaten one ticks or
 *  unticks it as a table to play, and the rest are locked. */
function levelList(ticks = false) {
  const list = document.createElement("div");
  list.className = "tp-levels";
  LEVELS.forEach((L, n) => {
    const b = document.createElement("button"), won = camp.stars[n], map = document.createElement("div"), row = document.createElement("div"), num = document.createElement("b"), stars = document.createElement("span"), name = document.createElement("div"), goal = document.createElement("div");
    b.type = "button";
    b.disabled = ticks ? won < 1 : !isOpen(n);
    b.className = `${won ? "done" : ""}${ticks && patterns.isTicked(n) ? " ticked" : ""}`;
    if (n === camp.at && inLevels() && !ticks) b.setAttribute("aria-current", "true");
    if (ticks && won) b.setAttribute("aria-pressed", String(patterns.isTicked(n)));
    b.setAttribute("aria-label", `Level ${n + 1}, ${L.name}${won ? `, ${plural(won, "star")}` : ""}${b.disabled ? ", not open yet" : ""}`);
    map.className = "tp-lmap";
    map.append(mapSvg(levelRules(n)));
    row.className = "tp-lrow";
    num.textContent = n + 1;
    stars.textContent = isOpen(n) ? starsWords(won) : "Locked";
    stars.classList.toggle("lock", !isOpen(n));
    row.append(num, stars);
    name.className = "tp-lnamed";
    name.textContent = L.name;
    goal.className = "tp-lgoal";
    goal.textContent = `Goal ${fmt(L.goal)}`;
    b.append(map, row, name, goal);
    b.addEventListener("click", () => {
      if (!ticks) { $("menuDlg").close(); playLevel(n); return; }
      const on = patterns.toggle(n);
      b.classList.toggle("ticked", on);
      b.setAttribute("aria-pressed", String(on));
    });
    list.append(b);
  });
  return list;
}
// ---------- the Lab: any table, any block (Korbi, 8 November 2026: "test every level and block") ----------
// A testbed reached from the menu: the table of any level (or Classic), the hand always three of the block chosen (any shape,
// plain, rainbow, bridge, twin, heavy or gate, in any of the table's colours), a knock whenever you slide a domino, and
// nothing saved or scored for the stars. Leaving it picks the game up where it was.
const KINDS = [["plain", "Plain"], ["rainbow", "Rainbow"], ["bridge", "Bridge"], ["twin", "Twin"], ["heavy", "Heavy"], ["gate", "Gate"]];
let labPick = { level: -1, kind: "plain", piece: null, colour: 0, colour2: 1 };
const colourName = (rules, c) => (rules.palette === "levels" ? COLOUR_NAMES[c] : ["gold", "green", "blue"][c]);
function startLab() {
  const rules = labPick.level >= 0 ? levelRules(labPick.level) : rulesOf({ level: -1 }), shapes = labShapes(labPick.kind);
  if (!shapes.includes(labPick.piece)) labPick.piece = shapes[0];
  if (!rules.colours.includes(labPick.colour)) labPick.colour = rules.colours[0];
  if (!rules.colours.includes(labPick.colour2) || labPick.colour2 === labPick.colour) labPick.colour2 = rules.colours.find(c => c !== labPick.colour) ?? labPick.colour;
  epoch++;
  drag?.float.remove();
  drag = null;
  sel = -1;
  S = newGame(Math.floor(Math.random() * 2 ** 31), labPick.level, { piece: labPick.piece, kind: labPick.kind, colour: labPick.colour, colour2: labPick.colour2 });
  setFloor(0);
  render();
}
function leaveLab() { resume(); }
function labMenu() {
  const body = $("menuBody"), rules = rulesOf(S), shapes = labShapes(labPick.kind), cols = rules.colours;
  body.replaceChildren();
  const play = part(body, "play");
  play.append(action("Clear the table", startLab, "primary"), action("Leave the lab", leaveLab, "link"));
  const content = part(body, "content"), redo = () => { startLab(); labMenu(); };
  content.append(line("The Lab: nothing here is saved. Slide any domino to knock it, whenever you like."));
  content.append(choice("Table", [[-1, "Classic"], ...LEVELS.map((L, n) => [n, String(n + 1)])].map(([v, t]) => [String(v), t]), String(labPick.level), v => { labPick.level = Number(v); redo(); }));
  if (labPick.level >= 0) content.append(line(`${LEVELS[labPick.level].name}: ${LEVELS[labPick.level].about}`));
  content.append(choice("Block", KINDS, labPick.kind, v => { labPick.kind = v; redo(); }));
  const grid = document.createElement("div");
  grid.className = "tp-shapes";
  for (const k of shapes) {
    const b = document.createElement("button"), art = pieceSvg({ piece: k, colour: labPick.colour }, false, 0, rules.palette === "levels");
    b.type = "button";
    b.className = k === labPick.piece ? "on" : "";
    b.setAttribute("aria-label", `A piece of ${PIECES[k].cells.length}`);
    b.setAttribute("aria-pressed", String(k === labPick.piece));
    b.append(art.svg);
    b.addEventListener("click", () => { labPick.piece = k; redo(); });
    grid.append(b);
  }
  content.append(grid);
  const names = cols.map(c => [String(c), colourName(rules, c)]);
  if (cols.length > 1) content.append(choice(labPick.kind === "twin" || labPick.kind === "gate" ? "First colour" : "Colour", names, String(labPick.colour), v => { labPick.colour = Number(v); redo(); }));
  if (cols.length > 1 && (labPick.kind === "twin" || labPick.kind === "gate")) content.append(choice("Second colour", names, String(labPick.colour2), v => { labPick.colour2 = Number(v); redo(); }));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}
function enterLab() {
  labPick.level = inLevels() ? camp.at : -1;
  startLab();
  labMenu();
}

function openMenu() {
  if (S.lab) return labMenu();
  const body = $("menuBody");
  body.replaceChildren();
  part(body, "play").append(inLevels() ? action(`Replay ${LEVELS[camp.at].name}`, restart, "primary") : action(inInfinite() ? "Next table" : "New game", restart, "primary"));
  const content = part(body, "content");
  content.append(choice("Mode", [["classic", "Classic"], ["levels", "Levels"], ["infinite", "Infinite"]], mode, m => { setMode(m); openMenu(); }));
  if (inLevels()) content.append(levelList());
  if (inInfinite()) {
    const n = patterns.ticked().length;
    content.append(line(n ? `A new deal every game, on one of the ${plural(n, "table")} ticked below. Tap a beaten table to tick it or untick it.`
      : "Nothing is ticked, so every table you've beaten is played. Tap a beaten table to tick it."), levelList(true));
  }
  part(body, "settings").append(volume(v => { if (v) sound.play("clack"); }));
  const best = read(BEST, 0), beaten = camp.stars.filter(Boolean).length, about = part(body, "about");
  about.append(line(inLevels() || inInfinite()
    ? `This game: ${fmt(S.score)}, ${plural(S.felled, "domino", "dominoes")} felled; ${beaten} of ${LEVELS.length} levels beaten, ${plural(camp.stars.reduce((a, b) => a + b, 0), "star")}`
    : `This game: ${fmt(S.score)}, ${plural(S.felled, "domino", "dominoes")} felled, the bell rung ${plural(S.rung, "time")}${best ? `; your best ${fmt(best)}` : ""}`));
  // what this table has, to read again; a plain table (the first level) offers them all
  if (!IN_FRAME) about.append(action("Lab", enterLab, "link"));
  if (inLevels() && !IN_FRAME) about.append(action("How things work", () => { const own = featuresOfRules(rulesOf(S)); help.open(own.length ? own : ORDER); }, "link"));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- wiring ----------
bindSwitcher($("appsBtn"), "topple");
document.querySelector(".tp-mark").innerHTML = APPS.find(a => a.id === "topple").logo;
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
for (const b of document.querySelectorAll(".tp-piece")) {
  const slot = Number(b.dataset.slot);
  b.addEventListener("pointerdown", e => { startDrag(e, slot); if (e.button <= 0) armHelp(e, () => featuresOfHand(S.hand[slot])); });
}
addEventListener("pointermove", e => { strayHelp(e); moveDrag(e); moveFinger(e); });
addEventListener("pointerup", e => { sound.unlock(); endHold(e); endDrag(e); lift(e); });         // an iPhone opens its sound at the end of a touch
addEventListener("pointercancel", e => {
  endHold(e);
  if (drag?.id === e.pointerId) { drag.float.remove(); drag = null; render(); }
  lift(e, true);
});
// a press that opened help is not a tap: the click that follows it is let through to nothing
addEventListener("click", e => { if (performance.now() < muteUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
for (const n of [stage, $("tray")]) n.addEventListener("contextmenu", e => e.preventDefault());       // a long press is help's, not the browser's menu
$("againBtn").addEventListener("click", newRun);
$("skipBtn").addEventListener("click", commitSkip);
$("levelsBtn").addEventListener("click", openMenu);
onPause(() => view.hold(), () => view.release());
// a page that was away (the phone locked, another app) may come back with its canvas blank: paint once more. Nothing else: the game is where it was.
document.addEventListener("visibilitychange", () => { if (!document.hidden) view.redraw?.(); });
addEventListener("pageshow", () => view.redraw?.());

// for tests and debugging
window.__topple = {
  get state() { return S; }, set state(s) { S = s; setSel(-1); render(); }, get sel() { return sel; }, get knob() { return knob; }, get drag() { return drag; },
  commitLay, commitKnock, spotAt, newRun, choose, view, playLevel, setMode, setFloor, help, checkHelp, get floor() { return floor; }, get mode() { return mode; }, get camp() { return camp; },
  cellAt: (px, py) => view.cellAt(px, py),
  screenOf: i => { const [x, z] = view.centre(i); return onPage(x, view.baseOf(i) + SH * 0.45, z); },
  groundOf: i => { const [x, z] = view.centre(i); return onPage(x, view.baseOf(i), z); },
  /** Where a point of the table lies from hexagon i's middle, `along` hexagons the way w, on the page. */
  toward: (i, w, along) => { const [x, z] = view.centre(i), [ux, uz] = heading(w); return onPage(x + ux * along, view.baseOf(i), z + uz * along); },
  knobAt: () => (sel >= 0 ? onPage(...knobPoint(sel, knob)) : null),
};

resume();

// ---------- the first visit: its walk comes with the first level (above); then the settings ----------
greet("topple", { id: "parlour", taught: () => walked("topple", "parlour"), replay: () => { setMode("levels"); playLevel(0); } });
