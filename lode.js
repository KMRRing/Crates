// Lode: Strands' genre on the knowledge base. A board of 48 letters hides a country's words, each a
// path of touching letters, every letter used once; the word that spans the board names the theme, the mother lode.
// Trace a word by dragging through its letters, or tap them and tap the last again. Other English words of four letters
// or more earn hints, three a hint. Your time plus 30 seconds a hint is your score. The boards and rules are
// lode-engine.js's, the table lode-table.js's, the drawing and the finger lode-board.js's; this file keeps the run, the
// clock, the menu and the table. Together (together.js): one board for the table, as a team with the letters shared out
// (each sees only theirs) or as a race, everyone on their own phone.
import { REGION_LIST } from "./lode-continents.js";
import { CELLS, geometry, MIN_WORD, LEVELS, SHAPES, PER_HINT, HINT_COST, SHOW_COST, THEMES, TOPIC_LIST, topicsOf, dealMix, themeById, boardFor, dailyDeal, newRun, tidyRun, submit, useHint, giveUp,
  scoreOf, missesOf } from "./lode-engine.js";
import { MODES, isTable, tidy, tidyBoard, freshTable, readable, presentSlots, traceText, tracesOf, submitAt, hintAt, giveUpAt, runOf, beginAt, reportAt,
  standingsOf, raceOver, newGameAt, resultOf } from "./lode-table.js";
import { createBoardView } from "./lode-board.js";
import { createPlanetView } from "./lode-planet.js";
import { wants3D, onDefaultChange, onTried } from "./mode3d.js";
import { BANK } from "./core.js";
import { subjectPreset, even, mixParam, mixFromParam } from "./topics.js";
import { subjectsOn } from "./topics-on.js";
import { flags } from "./menu-flags.js";
import { bindSwitcher, APPS } from "./apps.js";
import "./pwa.js";
import { dropdown } from "./dropdown.js";
import { ramp } from "./ramp.js";
import { part, choice, ticks, action, line, mirror, onPause, isPaused, todayPart } from "./menu.js";
import { sure } from "./sure.js";
import { today, noteDayTime, arrivedForToday, IN_FRAME } from "./suite.js";   // the day, the same for everyone (UTC); a watching frame runs no clock and writes nothing
import { roundOver } from "./random.js";
import { createTogether } from "./together.js";
import { roomInAddress, joiningWords, branchPath } from "./rooms.js";
import { busy, waitMark } from "./loading.js";
import { leaderboard } from "./standings.js";
import * as pile from "./pile.js";
import { greet } from "./welcome.js";
const clueFact = (clue, answer) => (clue && answer ? [`${clue}>clue>${answer}`] : []);   // the fact a clue pair is (kb/graph.js), for the shared pile

dropdown(document.getElementById("region"));

const $ = id => document.getElementById(id);
const RUN = "lode:run", SET = "lode:settings", TIMES = "lode:times", SEEN = "lode:seen", TABLE = "lode:table";
const APP = 1;                       // the table's version: a phone with older code is updated before it sits down
const SAVE_EVERY = 5000;             // ms between saves of a board in play (a partner watching sees it that often)
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const fmt = secs => { const s = Math.max(0, Math.round(secs)), m = Math.floor(s / 60), p = n => String(n).padStart(2, "0"); return m >= 60 ? `${Math.floor(m / 60)}:${p(m % 60)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const inWords = n => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][n] ?? String(n);
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);
const first = name => String(name || "Player").trim().split(/\s+/)[0];

// ---------- settings: what the next board deals, and how it's shown ----------
const CLUES = { title: "Title", every: "Every word" };
function cleanSettings(s) {
  return {
    level: LEVELS[s?.level] ? s.level : "medium",
    shape: SHAPES[s?.shape] ? s.shape : "square",
    clues: CLUES[s?.clues] ? s.clues : "title",
    view: s?.view === "planet" || s?.view === "flat" ? s.view : undefined,                  // kept only when the player picks one (mode3d.js)
    region: REGION_LIST.some(([k]) => k === s?.region) ? s.region : "world",       // a pool or sectors an older save chose are gone (7 Nov 2026: countries only)
  };
}
let settings = cleanSettings(read(SET, {}));
// Korbi, 4 November 2026: the menu is the minimum it needs to be. The board is square and the clues are the titles, whatever
// an older save chose; the level is the hidden ramp (`lode:ramp`, up after a board solved without a hint; first step the saved level).
const OLD_LEVEL = settings.level;
settings.shape = wants3D(settings.view, "planet") ? "cube" : "square";   // the planet is a board of its own (a cube of 54 squares), dealt when the planet is the view
settings.clues = "title";
const levelNow = () => (settings.level = ramp("lode", Object.keys(LEVELS), { start: OLD_LEVEL }));
levelNow();
const saveSettings = () => { if (!IN_FRAME) write(SET, settings); };
onTried(SET, "view", () => { delete settings.view; saveSettings(); });
$("region").value = settings.region;
// The topics are the suite's one set (Settings; topics-on.js), not kept here: read when a board is dealt, never once at
// start-up, so a change reaches the next board and one already dealt keeps what it was dealt. An old settings object that
// still carries a mix of its own is read as any other and its mix never used.
const mixNow = () => dealMix(topicsOf(subjectsOn()));
/** Whether a board of your own counts for your best: on one of the presets of the topics (All on, Culture, STEM, Trade,
 *  All off), not a mix of your own. */
const onPreset = () => subjectPreset(subjectsOn()) !== "custom";

// ---------- the solo board ----------
// S: { deal ({ seed, theme, level, shape, mix }), mode ("random", "daily" or "link"), day (a daily's), board (the board
// itself, kept so a reload or a new version never re-deals it), run (the engine's), clues,
// ranked (counts for your best; absent in a run kept before topics were Settings', which did), fresh (a new best),
// }
let S = null;
let clockFrom = null, savedAt = 0, paused = false;
let message = null;                  // { text, tone }: what the line under the board says until the next trace
let lastFound = null;                // the word just found, drawn fresh
let peek = -1;                       // the clue the banner shows in place of the title (-1: the title)
let clueAt = 0;                      // the clue showing, in Every word
let spare = null;                    // the next random board, dealt ahead for the settings it was dealt with

// The board: flat (lode-board.js), or the planet (lode-planet.js: a cube of 54 squares drawn as a world; Korbi, 7 Nov 2026), by the
// board's own shape. `settings.view` is the player's choice for the boards to come, "planet" or "flat", written only when they make
// one; with none the suite's 2D / 3D default applies (mode3d.js). A daily is always the flat board, the same for everyone.
const fingers = { onTrace, onSubmit, usable: cell => usable(cell), auto: cells => lockedIn(cells) };
const flat = createBoardView($("stage"), fingers), planet = createPlanetView($("stage"), fingers);
planet.show(false);
let shownView = flat, frozenNow = false;
const view = {
  set(b, v) {
    const next = b.shape === "cube" ? planet : flat;
    if (next !== shownView) { shownView.clear(); shownView.show(false); shownView = next; shownView.show(true); shownView.freeze(frozenNow); }
    next.set(b, v);
  },
  freeze(on) { frozenNow = !!on; shownView.freeze(on); },
  clear() { shownView.clear(); },
  trace: cells => shownView.trace(cells),
  get path() { return shownView.path; },
};
/** The view for the boards to come; a board in hand of the other kind is dealt again at once if it's not begun, else on a yes. */
async function setView(v, remember = true) {
  settings.shape = v === "planet" ? "cube" : "square";
  if (remember) { settings.view = v; saveSettings(); }
  spare = null;
  if (!S || IN_FRAME || G || S.mode !== "random" || S.board.shape === settings.shape) return;
  if (!started() || await sure(`Switch to ${v === "planet" ? "the planet" : "the flat board"} now? The board in hand is left.`)) start("random");
}
onDefaultChange(is3D => { if (!settings.view) setView(is3D ? "planet" : "flat", false); });   // Settings' 2D mode, live
const viewChoice = () => choice("View", [["planet", "Planet"], ["flat", "Flat"]], settings.shape === "cube" ? "planet" : "flat", v => setView(v));

const validS = s => !!s && !!s.board?.letters && s.board.letters.length === geometry(SHAPES[s.board.shape] ? s.board.shape : "square").n && Array.isArray(s.board.words) && !!s.run && !!s.deal;
function save() {
  if (IN_FRAME || !S) return;
  write(RUN, S);
  savedAt = performance.now();
}
const started = () => !!S && !S.run.done && (S.run.found.length > 0 || S.run.extra.length > 0 || S.run.ms > 20000);

// ---------- the clock: a solo board counts the time it's on screen; a table's runs on the database's clock ----------
function clockRun() {
  if (IN_FRAME || G || !S || S.run.done || clockFrom != null || document.hidden || isPaused()) return;
  clockFrom = performance.now();
}
function clockPause() {
  if (clockFrom == null || !S) return;
  S.run.ms += performance.now() - clockFrom;
  clockFrom = null;
  save();
}
onPause(() => { paused = true; clockPause(); }, () => { paused = false; clockRun(); });   // the menu, the rules, the games screen
const soloMs = () => (S ? S.run.ms + (clockFrom != null ? performance.now() - clockFrom : 0) : 0);
const serverNow = () => Date.now() + offset;

// ---------- what's on screen: the solo board, or the table's ----------
// at a table in Team: the table's run; in Race: this phone's own run of the table's board
let G = null, myRace = null, joining = null, offset = 0, stopOffset = null, nextMode = null;
function context() {
  if (G) {
    const team = G.mode === "team";
    return { board: G.board, run: team ? G.team : myRace?.run || newRun(), table: true, team, race: !team, clues: G.clues || "title", level: G.board.level };
  }
  return S ? { board: S.board, run: S.run, table: false, team: false, race: false, clues: S.clues, level: S.deal.level } : null;
}
/** How long the board in front of you has run, in ms: a solo board's own clock, a team's from the table's start, a race
 *  run's from its own start. */
function elapsed(ctx = context()) {
  if (!ctx) return 0;
  if (!ctx.table) return soloMs();
  if (ctx.team) return G.team.done ? G.team.ms : Math.max(0, serverNow() - G.start);
  return myRace?.run.done ? myRace.run.ms : raceMs();
}
/** This phone's race run so far, on the database's clock from its own start. */
const raceMs = () => { const begun = G && runOf(G, together.slot)?.begun; return begun ? Math.max(0, serverNow() - begun) : 0; };
const counting = () => !!G && serverNow() < G.start;           // a table's countdown before its board opens
function usable(cell) {
  const ctx = context();
  if (!ctx || ctx.run.done || IN_FRAME || counting() || (ctx.race && !runOf(G, together.slot)?.begun)) return false;
  return true;                      // found words' letters can still spell the words that earn hints
}

// ---------- tracing ----------
function onTrace(cells) {
  const ctx = context();
  if (!ctx) return;
  message = null;
  const sealed = ctx.team ? sealedCells() : null;
  const text = cells.map(c => (sealed?.[c] ? "?" : ctx.board.letters[c])).join("");
  drawWord(text);
  if (ctx.team) shareTrace(cells);
}
/**
 * Whether a trace is already an answer to lock in without letting go (Korbi, 8 Nov 2026): it spells a word of the board still to find, and no
 * other word still to find goes on from it (PORT on the way to PORTUGAL waits for the finger to lift). Words that only earn a hint still wait for it.
 */
function lockedIn(cells) {
  const ctx = context();
  if (!ctx || ctx.run.done || IN_FRAME || cells.length < MIN_WORD) return false;
  const text = cells.map(c => ctx.board.letters[c]).join(""), words = ctx.board.words, left = i => !ctx.run.found.includes(i) && !ctx.run.revealed.includes(i);
  const w = words.findIndex(x => x.text === text);
  return w >= 0 && left(w) && !words.some((x, i) => i !== w && left(i) && x.text.length > text.length && x.text.startsWith(text));
}
function onSubmit(cells) {
  const ctx = context();
  if (!ctx || ctx.run.done || cells.length === 0) return;
  if (ctx.team) { shareTrace([], true); submitTeam(cells); return; }
  if (ctx.race) ctx.run.ms = raceMs();                         // the run's time as it stands, so the last word stops it right
  const out = submit(ctx.board, ctx.run, cells);
  said(out, ctx);
  if (out.kind === "span" || out.kind === "theme") {
    lastFound = out.w;
    peek = -1;                                  // the title again: the clue just answered is off the banner's list
    if (ctx.clues === "every") clueAt = nextClue(ctx);
    navigator.vibrate?.(18);
  }
  if (ctx.race) { keepRace(); tellRace(); if (ctx.run.done) finishRace(); }
  else if (ctx.run.done) finishSolo();
  else save();
  render();
}
/** What a trace came to, in the line under the board. */
function said(out, ctx, who = null) {
  const b = ctx.board, by = who ? `${who} found ` : "";
  const w = out.w != null ? b.words[out.w] : null;
  const t = {
    span: () => [`${by}${w?.text}, the mother lode: the theme is ${b.name}.`, "gold"],
    theme: () => [`${by}${w?.text}${out.moved ? " (it runs here)" : ""}: ${lower(w?.hint)}`, "good"],
    word: () => [out.earned ? `${out.text}: a hint earned.` : `${out.text}: ${plural(PER_HINT - ctx.run.meter, "more word")} for a hint.`, ""],
    had: () => [`${out.text} counted already.`, ""],
    again: () => [`${out.text} is found already.`, ""],
    short: () => ["Four letters or more.", "bad"],
    not: () => [`${out.text} isn't in the word list.`, "bad"],
    moved: () => ["The table has moved on to another board.", "bad"],
  }[out.kind];
  if (!t) return;
  const [text, tone] = t();
  message = { text, tone };
  if (tone === "bad") navigator.vibrate?.(10);
}
const lower = s => String(s || "").replace(/^./, c => c.toLowerCase());

// ---------- drawing ----------
function sealedCells() {
  if (!G || G.mode !== "team" || together.slot == null) return null;
  const open = readable(G, together.slot, present());
  return Uint8Array.from(open, x => (x ? 0 : 1));
}
let taught = null;                     // the first visit's word, its letters numbered as a hint numbers them, and free
function drawBoard(ctx) {
  // at a team's table each word takes its finder's colour; until a table's board opens, its letters stay sealed, so
  // nobody starts early
  const found = ctx.run.found.map(w => ({ w, kind: w === 0 ? "span" : "theme", fresh: w === lastFound, slot: ctx.team && w ? G.by[`w${w}`] ?? null : null }));
  const shown = ctx.run.revealed.map(w => ({ w, kind: "shown" }));
  view.set(ctx.board, {
    found: [...found, ...shown],
    hint: ctx.run.hint || taught,
    sealed: counting() ? new Uint8Array(ctx.board.letters.length).fill(1) : ctx.team ? sealedCells() : null,
    others: ctx.team && together.room ? tracesOf(G, together.room.here, together.room.uid) : [],
  });
  view.freeze(IN_FRAME || ctx.run.done || counting());
}
const kindWords = { country: "a country" };
function drawTheme(ctx) {
  const b = ctx.board, spanFound = ctx.run.found.includes(0) || ctx.run.done;
  const every = ctx.clues === "every";
  $("clueNav").hidden = !every;
  const open = openClues(ctx);
  $("peekPrev").hidden = $("peekNext").hidden = every || !open.length;
  if (!every) {
    $("kind").textContent = spanFound ? `Theme · ${b.name}` : ctx.level === "hard" ? "Theme" : `Theme · ${kindWords[b.kind]}`;
    // Korbi, 7 Nov 2026: a title shows the item it is about, its topic, and the description (not the description alone). A board
    // from before the item was kept shows the description alone.
    const t = b.title, label = TOPIC_LIST.find(([id]) => id === t.topic)?.[1];
    $("title").classList.remove("lo-clue");
    $("title").classList.toggle("lo-item", !!t.word);
    const head = el("div", "lo-head");
    const k = peek >= 0 && open.length ? peek % open.length : -1;
    if (k >= 0) {
      // Korbi, 8 Nov 2026: the banner's ends step through the clues still to answer, each with its length, in the title's own box
      const word = b.words[open[k]];
      head.append(el("b", "", `${word.text.length} letters`), el("small", "", `Clue ${k + 1} of ${open.length}`));
      $("title").classList.add("lo-item");
      $("title").replaceChildren(head, el("span", "lo-desc", `“${word.hint}”`));
      return;
    }
    head.append(el("b", "", t.word || ""), ...(label ? [el("small", "", label)] : []));
    if (t.word) $("title").replaceChildren(head, el("span", "lo-desc", `“${t.text}”`));
    else $("title").textContent = `“${t.text}”`;
    return;
  }
  const order = clueOrder(ctx), k = Math.min(clueAt, order.length - 1), w = order[k], word = b.words[w];
  const got = ctx.run.found.includes(w) || ctx.run.revealed.includes(w);
  $("kind").textContent = spanFound ? `Theme · ${b.name}` : `Clues · ${kindWords[b.kind]}`;
  $("clueAt").textContent = `${k + 1} of ${order.length}`;
  $("title").classList.remove("lo-item");
  $("title").classList.add("lo-clue");
  $("title").textContent = w === 0 ? `${got ? word.text : `${word.text.length} letters`}: the theme, from side to side`
    : `${got ? word.text : `${word.text.length} letters`}: ${word.hint}`;
}
/** The clues the banner steps through: each word still to find but the spanning one, whose clue is the title. */
const openClues = ctx => [...ctx.board.words.keys()].filter(i => i && !ctx.run.found.includes(i) && !ctx.run.revealed.includes(i));
/** Every word's clue, the spanning word's last. */
const clueOrder = ctx => [...ctx.board.words.keys()].filter(i => i).concat(0);
function nextClue(ctx) {
  const order = clueOrder(ctx), open = i => !ctx.run.found.includes(order[i]) && !ctx.run.revealed.includes(order[i]);
  for (let k = 1; k <= order.length; k++) { const i = (clueAt + k) % order.length; if (open(i)) return i; }
  return clueAt;
}
function drawStrip(ctx) {
  const n = ctx.board.words.length;
  $("count").textContent = String(ctx.run.found.length);
  $("total").textContent = String(n);
  const pen = HINT_COST * ctx.run.hints + SHOW_COST * ctx.run.revealed.length;
  $("clock").textContent = counting() ? `${Math.ceil((G.start - serverNow()) / 1000)}` : fmt(elapsed(ctx) / 1000 + pen);
  $("penalty").textContent = pen ? `+${pen} s` : "";
  drawOthers(ctx);
}
/** The line beside the count: the others at a table. */
function drawOthers(ctx) {
  const box = $("others");
  const bits = [];
  if (ctx.race) {
    for (const p of others()) { const r = runOf(G, p.slot); bits.push([first(p.name), r?.done ? `done ${fmt(r.score)}` : r?.begun ? `${r.found || 0} of ${ctx.board.words.length}` : p.here ? "ready" : "away", p.slot, p.here]); }
  } else if (ctx.team) {
    for (const p of others()) bits.push([first(p.name), p.here ? "here" : "away", p.slot, p.here]);
  }
  box.hidden = !bits.length;
  box.replaceChildren(...bits.flatMap(([who, what, slot, here = true], i) => {
    const s = el("span", `lo-who${here ? "" : " away"}`);
    if (slot != null) { const dot = el("i", "lo-dot"); dot.style.background = `var(--p${slot % 6})`; s.append(dot); }
    s.append(el("b", "", who), ` ${what}`);
    return i ? [" · ", s] : [s];
  }));
}
function drawWord(tracing = null) {
  const w = $("word"), ctx = context();
  let text, tone = "";
  if (tracing != null && tracing.length) { text = tracing; tone = "tracing"; }
  else if (message) { text = message.text; tone = message.tone; }
  else if (!ctx) text = "";
  else if (counting()) text = "Get ready: the board opens for everyone at once.";
  else if (ctx.run.done) text = "";
  else if (ctx.team && G) text = "Trace through any letters. A sealed one is a team mate's: ask what it is, by where it is (C4).";
  else text = "Drag through touching letters, or tap them and tap the last again.";
  if (w.textContent !== text) w.textContent = text;
  w.className = `lo-word${tone ? ` ${tone}` : ""}`;
}
/** The words found so far with what links each to the theme, the newest first (shown held sideways, in the room the
 *  side column has). */
function drawFound(ctx) {
  const list = $("found"), b = ctx.board;
  const items = [...ctx.run.found].reverse().map(w => {
    const li = el("li", w ? "" : "span");
    if (ctx.team && w && G.by[`w${w}`] != null) li.style.setProperty("--vein", `var(--p${G.by[`w${w}`] % 6})`);
    li.append(el("b", "", b.words[w].text), el("span", "", w ? b.words[w].hint : `The mother lode: ${b.name}`));
    return li;
  });
  list.replaceChildren(...items);
}
function drawTools(ctx) {
  const r = ctx.run, done = r.done;
  $("tools").hidden = done;
  $("word").hidden = done;                                     // the result takes the line's room, so the board keeps its size
  $("result").hidden = !done;
  const hint = $("hintBtn");
  hint.disabled = done || r.charges <= 0 || IN_FRAME || counting();
  $("hintText").textContent = r.charges > 1 ? `Hint ×${r.charges}` : "Hint";
  [...$("meter").children].forEach((pip, k) => pip.classList.toggle("on", k < r.meter));
  $("meter").setAttribute("aria-label", `${r.meter} of ${PER_HINT} words towards a hint${r.charges ? `, ${plural(r.charges, "hint")} in hand` : ""}`);
  if (done) drawResult(ctx);
}
function drawResult(ctx) {
  const r = ctx.run, sc = scoreOf(r), bits = [];
  if (r.gaveUp) bits.push(`${plural(r.revealed.length, "word")} shown`);
  if (r.hints) bits.push(plural(r.hints, "hint"));
  let head;
  const took = ms => `${r.gaveUp ? "Shown" : "Found"} in ${fmt(ms / 1000)}${bits.length ? `, ${bits.join(", ")}: ${fmt(sc)}` : ""}.`;
  if (ctx.team) {
    const by = {};
    for (const [k, slot] of Object.entries(G.by || {})) by[slot] = (by[slot] || 0) + (k === "w0" ? 0 : 1);
    const names = people().map(p => `${p.me ? "you" : first(p.name)} ${by[p.slot] || 0}`);
    head = `Together: ${lower(took(G.team.ms))}${names.length ? ` Words: ${names.join(", ")}.` : ""}`;
  } else if (ctx.race) {
    head = took(r.ms);
  } else {
    const best = read(TIMES, {})[bestKey(S)];
    head = took(r.ms);
    if (!r.gaveUp && S.ranked !== false) head += S.fresh ? " A new best." : best != null ? ` Your best here: ${fmt(best)}.` : "";
  }
  $("verdict").textContent = head;
  $("verdict").className = `lo-verdict${r.gaveUp ? "" : " good"}`;
  $("nextBtn").textContent = ctx.race ? "The race" : "New board";
}
function render() {
  const ctx = context();
  if (!ctx) { drawWord(); return; }
  drawTheme(ctx); drawStrip(ctx); drawBoard(ctx); drawWord(); drawTools(ctx); drawFound(ctx);
}

// ---------- the solo board's life ----------
const bestKey = s => `${s.deal.level}:${s.deal.shape}`;
/** A finished board's score as the best for its level and shape (lowest wins); true if it's a new best. Kept in
 *  lode:times, not lode:best, which the games screen would read as highest-is-best. */
function recordBest(sc) {
  const times = read(TIMES, {}), k = bestKey(S), fresh = times[k] == null || sc < times[k];
  if (fresh) { times[k] = sc; write(TIMES, times); }
  return fresh;
}
/** Puts a board on the table: made = { deal, board }. */
function begin(made, mode, day = null) {
  // today's board is the same for everyone, shown by its title too 
  // a best is today's board, a linked one that deals every topic, or a random one dealt on a preset of the topics
  const ranked = mode === "daily" || (mode === "link" ? !made.deal.mix : onPreset());
  S = { deal: made.deal, mode, day, board: made.board, run: newRun(), clues: mode === "daily" ? "title" : settings.clues, ranked, fresh: false };
  lastFound = null; clueAt = 0; peek = -1; message = null; clockFrom = null;
  view.clear();
  if (mode !== "daily") write(SEEN, [...read(SEEN, []).filter(id => id !== made.deal.theme), made.deal.theme].slice(-30));
  history.replaceState(null, "", hashFor(S));
  save();
  clockRun();
  render();
  setTimeout(dealSpare, 1500);
}
const spareKey = s => JSON.stringify([s.level, s.shape, s.region, mixNow()]);
/** A random board for the settings: the one dealt ahead if it's for them, else a new one. Nothing in the region
 *  chosen can fill a board: every country. */
function dealRandom(set = settings) {
  if (spare?.key === spareKey(set)) { const m = spare.made; spare = null; return m; }
  const deal = { seed: randomSeed(), level: set.level, shape: set.shape, mix: mixNow(), region: set.region, avoid: read(SEEN, []) };
  return boardFor(deal) || { ...boardFor({ ...deal, region: "world" }), fell: true };
}
/** The next board, dealt while you play this one, so Another board is at once. */
function dealSpare() {
  if (IN_FRAME || G || (spare && spare.key === spareKey(settings))) return;
  const key = spareKey(settings), made = dealRandom();
  spare = { key, made };
}
function start(mode) {
  const done = busy("Dealing a board");
  try {
    if (mode === "daily") { const d = today(), made = boardFor(dailyDeal(d)); begin(made, "daily", d); return; }
    const made = dealRandom();
    begin(made, "random");
    if (made.fell) toast("No country left in the region chosen: this board is from every country", 3600);
  } finally { done(); }
}
async function confirmStart(mode) {
  if (started() && !(await sure("Start a new board? This one isn't finished."))) return false;
  start(mode);
  return true;
}
function finishSolo() {
  clockPause();
  const sc = scoreOf(S.run);
  if (!S.run.gaveUp && S.ranked !== false) S.fresh = recordBest(sc);
  if (S.mode === "random" && !S.run.gaveUp) { ramp.won(!S.run.hints); levelNow(); }
  if (S.mode === "daily") noteDayTime("lode", sc, S.day);          // today's board: the first finish counts
  learnFrom(S.board, S.run);
  save();
  render();
  roundOver("lode");
}
/** The pile (Deck): a word you needed a hint for, or were shown, comes back as a question; one found unaided that
 *  was due counts as known. */
function learnFrom(b, run) {
  if (IN_FRAME) return;
  const t = themeById(b.theme), missed = new Set(missesOf(b, run));
  const others = BANK.filter(a => a.cat === b.kind && a.entity !== b.theme).map(a => a.name);
  const three = () => { const a = [...others]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 3); };
  b.words.forEach((w, i) => {
    if (!i || !t) return;
    const key = `${b.theme}|${w.text}`;
    if (missed.has(i)) {
      const options = [b.name, ...three()];                   // Deck deals fresh wrong ones each time
      pile.record("lode", key, { ask: `Lode · which ${b.kind}`, prompt: `${w.shown}: ${w.hint}`, options, right: [0], note: `${b.name}: ${w.shown}, ${lower(w.hint)}`,
        about: [w.entity, b.theme].filter(Boolean), facts: clueFact(w.entity, b.theme) }, run.revealed.includes(i) ? "miss" : "hint");
    } else if (run.found.includes(i)) pile.answer("lode", key, true, clueFact(w.entity, b.theme));   // its own item, or another game's on the same fact
  });
}
function useHintNow() {
  const ctx = context();
  if (!ctx || ctx.run.done || ctx.run.charges <= 0 || IN_FRAME) return;
  if (ctx.team) { together.act(g => hintAt(tidy(g), { n: G.n }) != null); return; }
  const h = useHint(ctx.board, ctx.run);
  if (!h) return;
  message = { text: h.step === 2 ? "Hint: the lit word's letters, numbered in order." : `Hint: the ringed letters are a word${h.w === 0 ? ", the spanning one" : ""}. Another hint numbers them.`, tone: "good" };
  if (ctx.race) { keepRace(); tellRace(); } else save();
  render();
}
async function giveUpNow() {
  const ctx = context();
  if (!ctx || ctx.run.done) return;
  if (!(await sure(`Show the words still hidden? Each adds ${SHOW_COST} seconds.`))) return;
  if (ctx.team) { together.act(g => giveUpAt(tidy(g), { n: G.n, now: serverNow() })); return; }
  if (ctx.race) { ctx.run.ms = raceMs(); giveUp(ctx.board, ctx.run); finishRace(); return; }
  clockPause();
  giveUp(S.board, S.run);
  finishSolo();
}
// ---------- links ----------
function hashFor(s) {
  const d = s.deal, m = d.mix ? `&m=${mixParam(TOPIC_LIST, d.mix)}` : "";
  return `#${s.mode === "daily" ? "d" : "s"}=${d.seed}&t=${d.theme}&l=${d.level}&b=${d.shape}${m}`;
}
/** The board a link names, or null. */
function hashDeal() {
  const h = new URLSearchParams(location.hash.slice(1)), seed = Number(h.get("d") || h.get("s")), theme = h.get("t");
  if (!seed || !themeById(theme)) return null;
  const mix = h.get("m") ? mixFromParam(TOPIC_LIST, h.get("m")) : null;
  return { seed, theme, level: LEVELS[h.get("l")] ? h.get("l") : "medium", shape: SHAPES[h.get("b")] ? h.get("b") : "square", mix: mix && !even(TOPIC_LIST, mix) ? mix : null, daily: h.has("d") };
}
const sameDeal = (s, d) => !!s && s.deal.seed === d.seed && s.deal.theme === d.theme && s.deal.level === d.level && s.deal.shape === d.shape;
function startLinked(d) {
  const made = boardFor(d);
  if (!made) { start("random"); return; }
  begin(made, d.daily && d.seed === today() ? "daily" : "link", d.daily ? d.seed : null);
}
async function copyLink() {
  const link = `${location.origin}${location.pathname}${S ? hashFor(S) : ""}`;
  try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast(link, 6000); }
}

// ---------- the words, with what links them to the theme ----------
function openWords() {
  const ctx = context();
  if (!ctx) return;
  const b = ctx.board, r = ctx.run, over = r.done, body = $("wordsBody");
  $("wordsHead").textContent = over || r.found.includes(0) ? `${b.name}: the words` : "The words";
  const list = el("ol", "lo-wlist");
  b.words.forEach((w, i) => {
    const got = r.found.includes(i), shown = r.revealed.includes(i), open = got || shown || over;
    const li = el("li", `${i ? "" : "span "}${got ? "got" : shown ? "shown" : "hidden"}`);
    li.append(el("b", "lo-wtext", open ? w.text : "•".repeat(w.text.length)));
    // every word's clue shows, found or not (Korbi, 8 November 2026); a clue that names its own word has it starred out
    const mask = txt => (txt || "").replace(new RegExp(w.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "****");
    const why = i ? `${open ? "" : `${w.text.length} letters · `}${mask(w.hint)}` : open ? `the theme, ${b.name}, from side to side` : `${w.text.length} letters, from side to side: the theme`;
    const tags = [];
    if (G?.mode === "team" && G.by[`w${i}`] != null) tags.push(nameOfSlot(G.by[`w${i}`]));
    if (r.hinted.includes(i)) tags.push("a hint");
    if (shown) tags.push("shown");
    li.append(el("span", "lo-why", why));
    if (tags.length) li.append(el("small", "lo-tags", tags.join(" · ")));
    list.append(li);
  });
  const extra = r.extra.length ? el("p", "lo-extra", `Other words: ${r.extra.map(x => x.toLowerCase()).join(", ")}.`) : null;
  body.replaceChildren(list, ...(extra ? [extra] : []));
  if (over && b.title.word) body.append(el("p", "lo-extra", `The title was ${b.title.word}'s clue: “${b.title.text}”`));
  if (!$("wordsDlg").open) $("wordsDlg").showModal();
}

// ---------- the menu ----------
function openMenu() {
  const body = $("menuBody");
  body.replaceChildren();
  if (G || joining) menuTable(body);
  else menuSolo(body);
  part(body, "play").append(action("The rules", showRules, "link"));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}
function menuSolo(body) {
  part(body, "play").append(action("New board", () => confirmStart("random"), "primary"));
  // the region is the header's dropdown, mirrored; the topics and the region are for random boards (today's is the same for everyone)
  flags(body, { name: "Lode", game: "lode", region: { mirror: $("region") }, topics: true, learning: true, own: [viewChoice()] });
  todayPart(body, { app: "lode", play: () => start("daily"), playing: S?.mode === "daily" && S.day === today(), busy: started() });
  if (S && !S.run.done) part(body, "play").append(action("Show the words still hidden", giveUpNow, "link"));
  const about = part(body, "about"), times = read(TIMES, {});
  about.append(line(S ? `${LEVELS[S.deal.level].label}, ${SHAPES[S.deal.shape].toLowerCase()}: ${times[bestKey(S)] != null ? `best ${fmt(times[bestKey(S)])}` : "no best yet"}. A hint adds ${HINT_COST} s.` : ""),
    action("Copy a link to this board", copyLink, "link"));
}
function menuTable(body) {
  const table = part(body, "together");
  if (!G) { const wait = line(joiningWords()); wait.prepend(waitMark()); table.append(wait); return; }
  const here = people().filter(p => p.here || p.me).map(p => (p.me ? "you" : first(p.name)));
  table.append(line(`${MODES[G.mode]}: ${here.join(", ")}${G.mode === "team" ? ". Each sees only their own letters." : ", each on their own board."}`));
  nextMode ??= G.mode;
  table.append(choice("Next board", Object.entries(MODES), nextMode, v => { nextMode = v; openMenu(); }));
  table.append(action("A new board", dealForTable, "primary"));
  flags(body, { name: "Lode", game: "lode", region: { mirror: $("region") }, own: [viewChoice()] });
  if (!context()?.run.done) part(body, "play").append(action("Show the words still hidden", giveUpNow, "link"));
  part(body, "together").append(action("Back to solo", () => together.leave(), "link"));
}

// ---------- the rules ----------
// The header's Rules and the menu's The rules: Lode as it's played here, its numbers the engine's own, so the sheet
// can't drift from the game. A solo clock stands still while it's open, as for the menu (menu.js).
function showRules() {
  $("rulesBody").innerHTML = `
    <p>A board of ${CELLS} letters hides a theme's words. Each word is a path of touching letters (sideways, up and down, or diagonally), no letter used twice, and between them the words use every letter on the board exactly once. One of them, the mother lode, names the theme and spans the board, touching two opposite sides. On the planet (Menu, Board) the board is a cube of ${geometry("cube").n} squares wrapped round a world, three by three on each of six faces; a letter touches those it shares a corner with, round the edges too, and the mother lode runs from a face to the one opposite. Turn the planet with a finger on the sea, trace on the letters.</p>
    <p><b>The theme.</b> A country from the knowledge base, and its words are its own clues: a city, a dish, a person, a firm. The title over the board is a clue to the theme.</p>
    <p><b>Playing.</b> Drag a finger through a word's letters, or tap them one at a time and tap the last again; a theme word locks in the moment its last letter is traced (no need to lift); slide back to take a letter off, and tap away from the letters to clear. A theme word found turns blue, the mother lode gold, and the line under the board says what links it to the theme. Words lists what you've found, and how long the rest are.</p>
    <p><b>Hints.</b> Any other English word of ${inWords(MIN_WORD)} letters or more counts towards a hint, ${inWords(PER_HINT)} words to a hint, as in Strands: the dots on the Hint button fill as they come. A hint rings the letters of the hardest word still hidden; a second while they're ringed numbers them in order. Each hint adds ${HINT_COST} seconds.</p>
    <p><b>Score.</b> Your time plus the hints' seconds, lower being better. Show the words still hidden, in the menu, ends the board at ${SHOW_COST} seconds a word, more than a hint ever costs. Playing alone, the clock stands still while the menu or these rules are open.</p>
    <p><b>Levels.</b> Easy deals well-known links whose paths run straight and read rightwards or down; Hard leans on specialists' links, turns its paths and runs them backwards. The menu chooses the region the countries come from (the world or a continent); which topics the words are of is set once for every game, in Settings.</p>
    <p><b>Settings.</b> Board: ${SHAPES.square}, or ${SHAPES.hex}, a honeycomb where each letter touches six. Clues: ${CLUES.title}, or ${CLUES.every}, each word's clue with its length in place of the title, one at a time with the arrows, the mother lode's last. They apply from the next board.</p>
    <p><b>Today's board.</b> Medium and square, from every theme, the same for everyone, and a new one at midnight UTC. It counts the moment its last word is found.</p>
    <p><b>Together.</b> As a team, one board with its letters shared out: you see only yours, and a sealed letter is a team mate's, marked with where it is (C4, the third column's fourth letter) so you can ask for it. Anyone traces through any letters, and what you trace shows on the others' boards as it grows. Or a race: the same board on every phone from the same moment, the lowest score winning.</p>`;
  if (!$("rulesDlg").open) $("rulesDlg").showModal();
}

// ---------- together: one board for the table (together.js) ----------
// The pair's duo match, or a party's table of up to six. Team (a pair's first board): one run for the table, the
// letters shared out, each phone showing its own and sealing the rest; a word anyone finds opens for all, in its finder's
// colour. Race (a party's first board): the same board on every phone from the same moment, the lowest score winning.
// The menu chooses the next board's mode. Your solo board, bests and today's
// stay as they were.
const seated = () => { joining?.(); joining = null; };
function people() {
  if (!together.room || together.slot == null) return [];
  return [{ slot: together.slot, name: together.room.name, me: true, here: true }, ...together.others()].sort((a, b) => a.slot - b.slot);
}
const others = () => people().filter(p => !p.me);
const present = () => (G && together.room ? presentSlots(G, together.room.here, together.room.uid) : []);
const nameOfSlot = slot => { const p = people().find(x => x.slot === slot); return p?.me ? "you" : first(p?.name); };
async function askName() {
  try { const saved = localStorage.getItem("crates:name"); if (saved) return saved; } catch { /* private mode */ }
  const dlg = $("nameDlg");
  dlg.showModal();
  $("nameInput").focus();
  const name = await new Promise(res => dlg.addEventListener("close", () => res($("nameInput").value.trim()), { once: true }));
  if (name) try { localStorage.setItem("crates:name", name); } catch { /* private mode */ }
  return name;
}
/** A board for the table, from this phone's settings: a deal and its board, the board kept in the room itself. */
function tableBoard() {
  const made = dealRandom();
  return { board: made.board, clues: settings.clues };
}
const together = createTogether({
  game: "lode",
  app: APP,
  toast,
  askName,
  valid: isTable,
  slots: g => g?.people || 2,
  fresh: (players, { ask } = {}) => {
    const people = ask?.people || 2, { board, clues } = tableBoard();
    return { ...freshTable(players, { board, mode: people > 2 ? "race" : "team", people, app: APP, now: serverNow() }), clues };
  },
  onState,
  onPresence: () => { if (G) render(); },
  onLeave: () => { seated(); G = null; myRace = null; stopOffset?.(); stopOffset = null; closeRace(); solo(); },
  result: g => { try { const t = tidy(structuredClone(g)); return resultOf(t, together.slot, presentSlots(t, together.room?.here, together.room?.uid)); } catch { return null; } },
});
function onState(val) {
  seated();
  const was = G;
  G = tidy(structuredClone(val));
  if (!stopOffset) stopOffset = together.room?.sync.serverOffset?.(ms => { offset = ms || 0; }) || (() => {});
  if (was && was.n !== G.n) { lastFound = null; clueAt = 0; peek = -1; message = null; view.clear(); closeRace(); toast(`A new board: ${MODES[G.mode].toLowerCase()}`); }
  if (was && G.mode === "team" && was.n === G.n) {           // what the others just found, in the line under the board
    const fresh = G.team.found.filter(w => !was.team.found.includes(w));
    for (const w of fresh) { lastFound = w; const by = G.by[`w${w}`]; if (by !== together.slot) said({ kind: w ? "theme" : "span", w }, context(), nameOfSlot(by)); }
    if (G.team.hint && G.team.hints > was.team.hints) message = { text: "A hint: the ringed letters are a word.", tone: "good" };
  }
  if (G.mode === "race") startRace();
  clockFrom = null;
  render();
  if (G.mode === "race" && raceOver(G, present()) && myRace?.run.done) openRace();
}
async function submitTeam(cells) {
  const n = G.n;
  let out = null;
  const ok = await together.act(g => { out = submitAt(tidy(g), { n, slot: together.slot, cells, now: serverNow() }); return ["span", "theme", "word"].includes(out.kind) ? undefined : false; });
  if (!out) return;
  said(out, context());
  if (ok && (out.kind === "span" || out.kind === "theme")) { lastFound = out.w; navigator.vibrate?.(18); }
  render();
}
// the trace under your finger, written to your seat as it grows (at most every 90 ms), so the others see it
let sentTrace = null, traceTimer = 0;
function shareTrace(cells, now = false) {
  const room = together.room;
  if (!room || G?.mode !== "team") return;
  const text = traceText(G.n, cells);
  clearTimeout(traceTimer);
  if (text === sentTrace) return;
  const send = () => {
    if (!together.room?.data?.players?.[room.uid]) return;      // not seated (any more): a write would leave a stray entry
    sentTrace = text;
    room.sync.update(`${branchPath(room.code, "lode")}/players/${room.uid}`, { trace: text })?.catch?.(e => console.error(e));
  };
  if (now) send(); else traceTimer = setTimeout(send, 90);
}
async function dealForTable() {
  if (!G) return;
  const under = !context()?.run.done && (G.team.found.length || Object.keys(G.runs || {}).length);
  if (under && !(await sure("Deal a new board for the table? This one isn't finished."))) return;
  const { board, clues } = tableBoard(), n = G.n, mode = nextMode || G.mode;
  together.act(g => { const t = tidy(g); if (!newGameAt(t, { n, board, mode, now: serverNow() })) return false; t.clues = clues; return undefined; });
}
// ---------- the race: this phone's run of the table's board ----------
const raceKey = () => `${together.room?.code}/${G.created}/${G.n}`;
function startRace() {
  const kept = read(TABLE, null);
  if (!myRace || myRace.key !== raceKey()) myRace = kept?.key === raceKey() ? { key: kept.key, run: tidyRun(kept.run) } : { key: raceKey(), run: newRun() };
  if (!runOf(G, together.slot)) together.act(g => beginAt(tidy(g), { n: G.n, slot: together.slot, now: serverNow() }));
}
function keepRace() { if (myRace && !IN_FRAME) write(TABLE, myRace); }
/** This phone's run as the table sees it. */
function tellRace() {
  if (!G || !myRace) return;
  const r = myRace.run, n = G.n;
  const run = r.done ? { found: r.found.length, hints: r.hints, done: true, ms: r.ms, score: scoreOf(r), gave: r.gaveUp } : { found: r.found.length, hints: r.hints };
  together.act(g => reportAt(tidy(g), { n, slot: together.slot, run }));
}
function finishRace() {
  const r = myRace.run;
  r.ms = Math.round(r.ms || raceMs());
  keepRace();
  tellRace();
  learnFrom(G.board, r);
  render();
  setTimeout(openRace, 400);
}
function openRace() {
  if (!G || G.mode !== "race") return;
  const over = raceOver(G, present()), rows = standingsOf(G), names = Object.fromEntries(people().map(p => [p.slot, p]));
  $("raceHead").textContent = over ? (rows[0]?.slot === together.slot && rows.filter(r => r.rank === 1).length === 1 ? "You win" : `${first(names[rows[0]?.slot]?.name)} wins`) : "The race so far";
  const list = leaderboard(rows.map(r => ({
    name: names[r.slot]?.me ? "You" : first(names[r.slot]?.name), seat: r.slot, me: r.slot === together.slot,
    value: r.done ? r.score : 1e9 - r.found, shown: r.done ? fmt(r.score) : `${r.found} found, playing`, note: r.gave ? "gave up" : null,
  })), { lower: true });
  const body = $("raceBody");
  body.replaceChildren(list);
  if (!over) { const wait = el("p", "duel-note"); wait.append(waitMark(), "Waiting for the others to finish"); body.append(wait); }
  const again = el("button", "btn wide primary", "Another board"), solo = el("button", "link duel-link", "Back to solo");
  again.type = solo.type = "button";
  again.addEventListener("click", () => { closeRace(); dealForTable(); });
  solo.addEventListener("click", () => { closeRace(); together.leave(); });
  body.append(...(over ? [again] : []), solo);
  if (!$("raceDlg").open) $("raceDlg").showModal();
}
function closeRace() { if ($("raceDlg").open) $("raceDlg").close(); }

// ---------- messages ----------
let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}

// ---------- wiring ----------
bindSwitcher($("appsBtn"), "lode");
const logo = APPS.find(a => a.id === "lode")?.logo;
if (logo) document.querySelector(".lo-mark").innerHTML = logo;
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("rulesBtn").addEventListener("click", showRules);
$("rulesClose").addEventListener("click", () => $("rulesDlg").close());
$("wordsClose").addEventListener("click", () => $("wordsDlg").close());
$("wordsDlg").addEventListener("click", e => { if (e.target === $("wordsDlg")) $("wordsDlg").close(); });
$("raceClose").addEventListener("click", closeRace);
$("raceDlg").addEventListener("click", e => { if (e.target === $("raceDlg")) closeRace(); });
$("hintBtn").addEventListener("click", useHintNow);
$("wordsBtn").addEventListener("click", openWords);
$("seeBtn").addEventListener("click", openWords);
$("nextBtn").addEventListener("click", () => { if (G?.mode === "race") openRace(); else if (G) dealForTable(); else start("random"); });
/** The banner's ends: the title, then each word's clue and length, round and round. */
function peekBy(d) {
  const ctx = context(); if (!ctx || ctx.clues === "every") return;
  const n = openClues(ctx).length + 1, at = peek + 1;
  peek = ((at + d + n) % n) - 1;
  drawTheme(ctx);
}
$("peekPrev").addEventListener("click", () => peekBy(-1));
$("peekNext").addEventListener("click", () => peekBy(1));
$("cluePrev").addEventListener("click", () => { const ctx = context(); if (!ctx) return; clueAt = (clueAt - 1 + ctx.board.words.length) % ctx.board.words.length; drawTheme(ctx); });
$("clueNext").addEventListener("click", () => { const ctx = context(); if (!ctx) return; clueAt = (clueAt + 1) % ctx.board.words.length; drawTheme(ctx); });
$("region").addEventListener("change", () => {
  settings.region = $("region").value;
  saveSettings();
  if (G) return;                                            // at a table the next board deals from it
  if (!S || S.mode === "daily" || started()) toast(`${$("region").selectedOptions[0].textContent}: from the next board`);
  else start("random");
});
document.addEventListener("visibilitychange", () => { if (document.hidden) clockPause(); else { clockRun(); together.resync(); } });
window.addEventListener("pageshow", e => { if (e.persisted) together.resync(); });
window.addEventListener("pagehide", () => clockPause());
window.addEventListener("hashchange", () => { const d = hashDeal(); if (!G && d && !sameDeal(S, d)) startLinked(d); });
document.addEventListener("keydown", e => { if (e.key === "Escape") view.clear(); });
let wasCounting = false;
setInterval(() => {
  const ctx = context();
  if (!ctx) return;
  const now = counting();
  if (wasCounting && !now) render();                           // a table's board opens: unseal it, everyone at once
  wasCounting = now;
  drawStrip(ctx);
  if (!G && clockFrom != null && performance.now() - savedAt > SAVE_EVERY) { clockPause(); clockRun(); }
}, 250);

// for tests and debugging
window.__lode = {
  get state() { return S; }, get table() { return G; }, get context() { return context(); }, get settings() { return settings; },
  start, submitCells: onSubmit, useHint: useHintNow, giveUp: giveUpNow, together, view, setView, get planet() { return planet; },
};

/** The solo board: a link's, today's (from the games screen's tile while it's still to play), the saved one, or a new one. */
const forToday = arrivedForToday();
async function solo() {
  S = read(RUN, null);
  if (!validS(S)) S = null;
  else { S.run = tidyRun(S.run); tidyBoard(S.board); }
  const linked = hashDeal();
  if (linked && !sameDeal(S, linked)) { startLinked(linked); return; }
  if (forToday && !IN_FRAME && !(S?.mode === "daily" && S.day === today())) {
    if (!started() || await sure("Today's board is waiting. Leave the one you've started?")) { start("daily"); return; }
  }
  if (S) { history.replaceState(null, "", hashFor(S)); clockRun(); render(); setTimeout(dealSpare, 1500); }
  else if (IN_FRAME) render();
  else start("random");
}
// a table in the address: its board, under the mark, with no solo board dealt beneath it
const code = roomInAddress();
if (code && !IN_FRAME) { joining = busy(joiningWords(), { delay: 0 }); together.join(code).then(ok => { if (!ok) { seated(); solo(); } }); }
else solo();

// ---------- the first visit ----------
const onPlanet = () => S.board.shape === "cube";
/** A word to trace first: a short one, or on the planet the one whose letters lie closest together, turned to face you. */
function firstWord() {
  const open = S.board.words.map((w, i) => ({ i, cells: w.cells })).filter(x => x.i && !S.run.found.includes(x.i));
  if (!onPlanet()) return open.sort((a, z) => a.cells.length - z.cells.length)[0] ?? null;
  const w = open.sort((a, z) => planet.together(z.cells) - planet.together(a.cells))[0] ?? null;
  if (w) planet.face(w.cells);
  return w;
}
let turnThen = "";
let foundThen = 0;
greet("lode", {
  fresh: () => !!S && !started(),
  trial: () => {
    clockPause();
    const kept = structuredClone(S), was = { ...settings };
    S.run = { ...S.run, found: [], extra: [], ms: 0 };         // nothing begun, so the other board needn't ask
    return () => { Object.assign(settings, was); saveSettings(); S = kept; message = null; save(); clockRun(); render(); };
  },
  ready: () => !!S && !S.run.done && !counting(),
  again: () => { if (S?.run.done) start("random"); },
  steps: () => [
    { say: "Words are hidden in these letters. Each runs from a letter to one it touches, in any direction, and they all belong to one country.", at: () => $("stage") },
    { say: "The words run round to the other side, too. Drag the sky beside the planet to turn it.", when: onPlanet, at: () => $("stage"), begin: () => { turnThen = planet.camera.q.join(); }, until: () => planet.camera.q.join() !== turnThen, next: true },
    { say: () => (taught ? `Here is one, numbered: *${S.board.words[taught.w].shown || S.board.words[taught.w].text}*. Drag through its letters in order, or tap them and tap the last one again.` : "Drag through a word's letters in order, or tap them and tap the last one again."),
      begin: () => { const w = firstWord(); foundThen = S.run.found.length; taught = w ? { w: w.i, step: 2 } : null; render(); }, end: () => { taught = null; render(); }, at: () => $("stage"), until: () => S.run.found.length > foundThen || S.run.done, done: "Found: its letters stay lit." },
    { say: "This clue is for the country itself. One word gives its name and runs right across the board.", at: () => $("title").parentElement },
    { say: "Any other word of four letters or more counts towards a hint. Three of them make one.", at: () => $("hintBtn") },
  ],
});
