// Trumps: the trick-taking games of a Swiss, a French and a Bavarian table, four players, against the computer or with
// friends each on their own phone: Jass (the Schieber), Belote and Schafkopf. The games are trumps-games.js's,
// the running seats.js's, the computer trumps-bot.js's. This page sets the table out the game's way round (Jass and
// Belote pass to the right, Schafkopf to the left), deals your hand along the foot, the trick in the middle, and the
// bidding under your hand: a tap on a card you may play plays it. The cards are as large as the screen allows, your
// hand the trick's size (fitTable); Full screen (the menu) gives them the header's row too.
import { rules } from "./trumps-rules.js";
import { GAMES, teamOf, laufende, sortHand } from "./trumps-games.js";
import { LEVEL_NAMES, MONTE_LEVEL, aheadKey, remember, THINK, thinksAhead } from "./trumps-bot.js";
import { weighCards, bidOptions, signalFirst } from "./trumps-think.js";
import { adviceWords, verdictOf, cardRows, bidAdvice, bidVerdict, bidRows, pct, signed } from "./trumps-coach.js";
import { waitMark } from "./loading.js";
import { PACKS, JASS_FRENCH, suitOf, rankOf, cardName, packCard, suitIcon, LOOK } from "./trumps-cards.js";
import { deckPics } from "./trumps-deck.js";
import { cardHtml, backHtml } from "./cards.js";
import { plateHtml, drawHandBox, tall } from "./cardroom.js";
import { createTrumps3d, plateOf as plate3 } from "./trumps-3d.js";
import { seatPage } from "./seats-ui.js";
import { bindSwitcher, APPS } from "./apps.js";
import { part, choice, toggle, action, line } from "./menu.js";
import { sure } from "./sure.js";
import { ramp } from "./ramp.js";
import { tableView } from "./table3d-view.js";
import { seatRounds } from "./random.js";
import { IN_FRAME, noteStreak } from "./suite.js";
import { TILES, tileOf, gameInAddress } from "./trumps-tiles.js";
import { createCourse, progressOf } from "./course.js";
import { greet } from "./welcome.js";
import { button } from "./walk.js";
import { COURSE, cardStage } from "./trumps-course.js";
import { createRush } from "./trumps-rush-ui.js";
import { bestsLine } from "./rush-core.js";
import { sideways } from "./wide.js";
import "./pwa.js";

const $ = id => document.getElementById(id);
const FLAT_TABLE = $("table").innerHTML;                          // the flat table's places, put back when the view goes back to it
let three = null;                                                 // the cloth (trumps-3d.js), while the view is 3D
const OPTS = "trumps:opts", RUN = "trumps:game";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// the computer players, by the game's country
const BOTS = { jass: ["Ueli", "Vreni", "Beat"], belote: ["Gérard", "Martine", "Didier"], schafkopf: ["Sepp", "Resi", "Xaver"] };

let opts = { game: "jass", level: "medium", full: false, jass: { pack: "swiss", count: "simple", target: 1000, weis: true }, belote: { target: 1000 }, schafkopf: { deals: 8 }, ...read(OPTS, {}) };
if (!GAMES[opts.game]) opts.game = "jass";
// Korbi, 4 November 2026: the menu is the minimum it needs to be. Each game by its classic rules and length (Jass: Swiss
// cards, every card single, 1000, Weis and Stöck; Belote 1000; Schafkopf 8 deals, Bavarian cards), no full
// screen, whatever an older save chose (a game in hand keeps its own rules, in its state). The computer's strength is the
// hidden ramp, one for each game, its first step the old saved choice; the coach is on or off.
const OLD_LEVEL = opts.level;
// 7 Nov 2026 (Korbi): Schafkopf's cards are the Bavarian pack, drawn (trumps-deck.js), by default; the German pack is only Schafkopf's.
Object.assign(opts, { full: false, look: "pictures", jass: { pack: "swiss", count: "simple", target: 1000, weis: true }, belote: { target: 1000 }, schafkopf: { deals: 8 } });
let lesson = null, lessonNext = null;                                // a lesson's game names its own level, once
const saveOpts = () => write(OPTS, opts);

// ---------- Jass, Belote and Schafkopf: four tiles, one page ----------
// The address says which (?game=), else it's the game of the run in progress, else the one last chosen. One run is kept
// at a time (trumps:game): a tile for another game puts it away under its tile (trumps:game:<tile>) and takes that
// tile's own back, so opening Jass never throws away a Schafkopf hand. At a table or in a partner's frame the run isn't ours.
const readRun = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
{
  const here = readRun(RUN), asked = gameInAddress(location.search);
  const inRoom = /[?&](table|room)=/.test(location.search);
  const game = asked || (GAMES[here?.state?.game] ? here.state.game : opts.game);
  if (!IN_FRAME && !inRoom && here?.state?.game && tileOf(here.state.game) !== tileOf(game)) {
    write(`${RUN}:${tileOf(here.state.game)}`, here);
    const back = readRun(`${RUN}:${tileOf(game)}`);
    if (back) { write(RUN, back); try { localStorage.removeItem(`${RUN}:${tileOf(game)}`); } catch { /* private mode */ } }
    else try { localStorage.removeItem(RUN); } catch { /* private mode */ }
  }
  opts.game = game;
  if (!IN_FRAME && asked) saveOpts();
}
let wore = null;                                                // the tile the page wears now (wearTile)
const tileNow = () => tileOf(V?.state?.game || opts.game) || "jass";
// Schafkopf alone offers Monte zero after Hard (Korbi, 25 Nov 2026), picked from the level row, never reached by Auto
const levelNow = () => { const game = V?.state?.game || opts.game; return lesson || ramp("trumps", LEVEL_NAMES.map(([k]) => k), { id: game, start: OLD_LEVEL, extra: game === "schafkopf" ? [MONTE_LEVEL] : [] }); };
/** This tile's own record (its streak is noteStreak's, trumps:<tile>:streak). */
const recordKey = () => `trumps:${tileNow()}:record`;
// Schafkopf's cards simple (the suits' marks, the rank in the corner) or as the whole Bavarian pack, drawn
// (trumps-deck.js), at the table and in the course and the rush alike
const applyLook = () => { LOOK.german = opts.look === "pictures" ? deckPics() : null; };
applyLook();

let toastTimer = 0;
function toast(msg, ms = 2600) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), ms);
}

// ---------- the cards ----------
const packOf = s => GAMES[s.game].pack(s.opts);
/** A card as markup, in its game's pack. */
function card(id, s, { cls = "", data = {} } = {}) {
  const pack = packOf(s), p = PACKS[pack];
  if (pack === "french") {
    const suit = s.game === "jass" ? JASS_FRENCH[suitOf(id)] : suitOf(id);
    return cardHtml({ rank: p.rank[rankOf(id)], suit }, { cls, data, label: cardName(id, "french", s.game === "jass" ? JASS_FRENCH : null) });
  }
  return packCard(id, pack, { cls, data });
}
/** A suit's mark and name in the game's pack. */
function suitMark(s, suit) {
  const pack = packOf(s);
  if (pack === "french") { const f = s.game === "jass" ? JASS_FRENCH[suit] : suit; return { mark: `<span class="tr-fs${f === 0 || f === 2 ? " red" : ""}">${PACKS.french.suits[f]}</span>`, name: PACKS.french.en[f] }; }
  return { mark: `<span class="tr-icon">${suitIcon(pack, suit)}</span>`, name: PACKS[pack].suits[suit] };
}

// ---------- the computer players and the coach, each in a worker ----------
// Schafkopf's Hard players think for up to a second or two a card (trumps-think.js), so they think in a worker
// (trumps-worker.js) while the table waits its pace, and the table's move takes what they worked out; the coach in a
// second one, so its look at your cards never holds up a move. Where a worker can't run, they think here, briefly.
const PACE = 650;
const workers = { players: null, coach: null };
let asked = 0;
const answers = new Map();                                       // id → [the worker's role, its answer's callback]
function workerFor(role) {
  if (workers[role] === null) {
    try {
      const w = new Worker(new URL("./trumps-worker.js", import.meta.url), { type: "module" });
      w.onmessage = e => { const [, done] = answers.get(e.data.id) || []; answers.delete(e.data.id); done?.(e.data.error ? null : e.data.answer); };
      w.onerror = () => {
        workers[role] = false;
        for (const [id, [r, done]] of answers) if (r === role) { answers.delete(id); done(null); }
      };
      workers[role] = w;
    } catch { workers[role] = false; }
  }
  return workers[role];
}
/** A worker's answer, or null (no worker, or it failed): the caller then thinks here. */
function ask(role, msg) {
  const w = workerFor(role);
  if (!w) return Promise.resolve(null);
  return new Promise(res => { const id = ++asked; answers.set(id, [role, res]); w.postMessage({ id, ...msg }); });
}
THINK.ms = 600;                                                  // a move not worked out ahead thinks here this long at most
// The computer's move worked out ahead: the decision the table waits on now (want), and the one asked for (ahead).
// Solo, the table holds the move until it's in; at a table with others, this phone runs it and takes it if it's in
// by the pace, else thinks briefly itself.
let want = null, ahead = { key: null, since: 0, done: true };
function lookAhead(v) {
  want = null;
  if (!v?.G || v.over || v.toMove == null || !v.seats[v.toMove]?.bot || (v.state.step !== "play" && v.state.step !== "bid")) return;
  if (!thinksAhead(v.state.game, levelNow()) || IN_FRAME || (v.mode !== "solo" && !v.me?.driver)) return;
  want = aheadKey(v.state, v.toMove, levelNow());
  if (ahead.key === want) return;
  const a = ahead = { key: want, since: Date.now(), done: false };
  ask("players", { kind: "move", state: v.state, seat: v.toMove, level: levelNow() }).then(move => {
    a.done = true;
    if (move) remember(a.key, move);
    if (ahead === a) page?.runner.kick();
  });
}
const holding = () => (want != null && !(ahead.key === want && ahead.done)) || awaitingDeal();
/** The table's pace, the computer's thinking counted in it. */
const paceNow = () => (want != null && ahead.key === want ? Math.max(120, PACE - (Date.now() - ahead.since)) : PACE);

// ---------- the table ----------
let V = null, page = null;

// Solo, a hand's score stays up until you deal the next (Next hand, or a tap on the score): the table holds its clock
// till then. At a table with others it moves on by itself after a few seconds, so nobody's tap holds up the rest.
let dismissed = null;                                            // the hand whose score you've put away
const handKey = v => `${v.G.seq}:${v.state.handNo}`;
const awaitingDeal = () => V?.mode === "solo" && V.seat != null && V.state?.step === "scored" && dismissed !== handKey(V);
function nextHand() {
  if (!awaitingDeal()) return;
  dismissed = handKey(V);
  page.runner.kick();
}
const nextLabel = s => (GAMES[s.game].done(s) ? "The result" : "Next hand");
const randomRounds = { jass: seatRounds("jass", ["scored"]), belote: seatRounds("belote", ["scored"]), schafkopf: seatRounds("schafkopf", ["scored"]) };   // random mode's round: a hand, by the tile
page = seatPage({
  // app 2: the table's coach is the table's (house), kept on every phone; an older page at the table updates first
  rules, id: "trumps", app: 2, pace: paceNow, hold: holding, botName: s => (BOTS[V?.state?.game || opts.game] || BOTS.jass)[(s + 3) % 3] || `Seat ${s + 1}`,
  level: () => levelNow(), onView: v => { V = v; lookAhead(v); draw(); randomRounds[tileNow()](v); }, onOver, toast, newGame,
});
const me = () => V?.seat ?? 0;
const nameOf = seat => V?.seats?.[seat]?.name ?? `Seat ${seat + 1}`;
const isMe = seat => V?.seat != null && seat === V.seat;
/** Where a seat sits from mine: the next to play on my right in Jass and Belote, on my left in Schafkopf. */
function placeOf(s, seat) {
  const d = (seat - me() + 4) % 4;
  if (d === 0) return "me";
  if (d === 2) return "top";
  return (d === 1) === GAMES[s.game].ccw ? "right" : "left";
}
const seatAt = (s, place) => [0, 1, 2, 3].find(i => placeOf(s, i) === place);

let coachWas = null;
function draw() {
  if (!page) return;
  if (coach() !== coachWas) { coachWas = coach(); advice = said = null; }   // the table's coach changed: its words go
  const v = V;
  $("table").classList.toggle("tk-mahogany", tileNow() === "schafkopf" && view.get() !== "3d");   // the flat table's mahogany frame (table3d.css); the cloth is mahogany itself
  $("app").classList.toggle("tr-sk", tileNow() === "schafkopf");                                   // Schafkopf's 3D trick, larger and nearer you (trumps-3d.css)
  placeFull();
  wearTile();
  if (!v?.G) { $("info").innerHTML = ""; for (const id of ["seatTop", "seatLeft", "seatRight", "centre"]) $(id)?.replaceChildren(); three?.dispose(); three = null; $("table").classList.remove("tr3c"); $("hand").innerHTML = ""; $("controls").innerHTML = `<button class="btn primary tr-go" type="button" data-act="new">New game</button>`; return; }
  if (coach() === "on" && !v.over) { const a = adviceNow(); if (a) a.shown = true; }
  drawInfo(v.state);
  if (view.get() === "3d") drawCloth(v.state);
  else {
    if (three) { three.dispose(); three = null; $("table").classList.remove("tr3c"); $("table").innerHTML = FLAT_TABLE; }
    for (const [id, place] of [["seatTop", "top"], ["seatLeft", "left"], ["seatRight", "right"]]) drawSeat($(id), v.state, seatAt(v.state, place));
    drawCentre(v.state);
  }
  drawHand(v.state);
  drawControls(v.state);
  fitTable();
}

// ---------- the sizes ----------
// The cards as large as the screen lets them be, your hand the size of the trick's: one size for both (a card is 2.5
// by 3.5 of it), the largest at which the trick's cross (8.4 by 8.6) fits the table's middle and your hand fits along
// its box with each card showing its corner, for as many cards as the deal gives, so the hand keeps its size as it's
// played out; the others' backs as large as their places let them be. The rest (the header, the line across the top,
// the names, your status or the coach's line) keeps its size, and the cards take what's left: upright the middle and
// your hand share the table's height, sideways your hand has the side column. Sized for the play: the bidding's
// buttons, taller than the play's line, take their room from the table, not from the cards.
const DEALT = { jass: 9, belote: 8, schafkopf: 8 };
const SHOW = 0.9, BACK_SHOW = 0.62, LIFT = 0.45;       // in a card's size: how much of each card a hand shows; a lifted card's rise
let cardPx = 0;
function fitTable() {
  const s = V?.state;
  if (!s) return;
  if (three) { fitTrick3d(); return; }                           // (the cloth's cards are sized by its own CSS, but for Schafkopf's trick)
  const app = $("app"), centre = $("centre"), hand = $("hand"), side = $("side"), n = DEALT[s.game] || 8, beside = sideways() && !tall();   // (a tablet sideways: your hand under the table, as upright)
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const room = Math.min(...["seatTop", "seatLeft", "seatRight"].map(id => $(id).clientWidth * 0.92));
  // twice: the backs are capped by the cards' size, and the cards then have what the backs leave
  for (let pass = 0; pass < 2; pass++) {
    // the others' backs, each fanned along its place, no larger than half your cards
    const back = Math.min(room / (2.5 + (n - 1) * BACK_SHOW), cardPx ? cardPx * 0.5 : Infinity);
    app.style.setProperty("--tr-back", `${back.toFixed(2)}px`);
    // the play's line under your hand, measured as it would be drawn in the play
    const probe = playProbe(s), spare = Math.max(0, $("controls").offsetHeight - probe);
    const byHand = hand.clientWidth / (2.5 + (n - 1) * SHOW);
    let byTable = centre.clientWidth / 8.4;
    if (beside) {
      const gap = parseFloat(getComputedStyle(side).rowGap) || 0;
      byTable = Math.min(byTable, centre.clientHeight / 8.6, (side.clientHeight - probe - gap) / (3.5 + LIFT));
    } else byTable = Math.min(byTable, (centre.clientHeight + spare + hand.offsetHeight) / (8.6 + 3.5 + LIFT));
    const size = Math.max(rem, Math.min(byHand, byTable, 6 * rem));
    // a pixel either way isn't worth redrawing the table for (and keeps a measure from chasing its own tail)
    if (Math.abs(size - cardPx) >= 0.5) {
      cardPx = Math.floor(size * 4) / 4;
      app.style.setProperty("--tr-card", `${cardPx}px`);
    }
  }
}
// Korbi, 12 Nov 2026: Schafkopf's trick on the 3D table "as big as the cards in hand", then, the hand grown to the screen's width,
// "increase the size of cards that are played by another 5%": the size (--sk-line, trumps-3d.css) at which the trick's middle pair
// stands 5% wider on the screen than the hand's cards did (cardroom.js's `big` 2.1; 1.15 on a short screen held sideways), smaller
// only where a card would come within a hair of a player's medallion, name, badges or backs, or leave the table. Worked out again
// only when the table changes size (the bidding's buttons take the table's room, the play gives it back), so the cards never change
// size while they lie there. Korbi, 29 Nov 2026: held sideways (a phone, an iPad) the trick was "tiny", its middle pinned at 60%
// of the table where your own medallion stood under it: the middle is now set at whichever height lets the cards be largest,
// between the player across and you (trumps-3d.css also stands the player across as a row there, and you lower).
const skTrick = rem => 1.05 * 2.25 * rem * (matchMedia("(max-height: 520px)").matches ? 1.15 : 2.1 * (tall() ? 1.3 : 1));
let trickFit = "";
function fitTrick3d() {
  const table = $("table"), centre = table.querySelector(".tk-centre"), field = table.querySelector(".tk-field");
  if (tileNow() !== "schafkopf" || !centre || !field || centre.classList.contains("res")) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, wide = skTrick(rem);
  const key = `${field.clientWidth}x${field.clientHeight}:${wide}`;
  if (key === trickFit && centre.style.getPropertyValue("--sk-line")) return;     // (a new cloth, from a change of view, is fitted afresh)
  trickFit = key;
  const lanes = [...centre.querySelectorAll(".tr3-lane")], mat = table.querySelector(".tk-mat").getBoundingClientRect();
  const parts = [...table.querySelectorAll(".tk-plate :is(.tk-med, .tk-name, .tk-fan, .tk-meta, .tr3-role, .tr3-deal)")].map(p => p.getBoundingClientRect()).filter(q => q.width);
  const gap = 0.35 * rem;                                                              // (a little air round each player's things)
  const apart = (r, q) => r.right <= q.left - gap || q.right <= r.left - gap || r.bottom <= q.top - gap || q.bottom <= r.top - gap;
  const at = px => { centre.style.setProperty("--sk-line", `${px}px`); return lanes.map(l => l.getBoundingClientRect()); };
  const fits = rs => (rs[0].width + rs[2].width) / 2 <= wide && rs.every(r => r.left >= mat.left && r.right <= mat.right && r.top >= mat.top && r.bottom <= mat.bottom && parts.every(q => apart(r, q)));
  const largest = () => { let lo = 8, hi = 160; while (hi - lo > 0.5) { const mid = (lo + hi) / 2; if (fits(at(mid))) lo = mid; else hi = mid; } return lo; };
  let best = { px: 0, top: 60 };
  for (let top = 44; top <= 76; top += 4) {                                           // the middle's height, as a share of the table
    centre.style.top = `${top}%`;
    const px = largest();
    if (px > best.px + 0.5 || (Math.abs(px - best.px) <= 0.5 && Math.abs(top - 60) < Math.abs(best.top - 60))) best = { px, top };
  }
  centre.style.top = `${best.top}%`;
  at(Math.floor(best.px * 4) / 4);
}
/** How tall the controls are in the play (your status, or the coach's line): drawn once, unseen, beside the real ones. */
function playProbe(s) {
  let probe = $("ctlProbe");
  if (!probe) {
    probe = document.createElement("div");
    probe.id = "ctlProbe";
    probe.className = "tr-controls tr-probe";
    probe.setAttribute("aria-hidden", "true");
    $("controls").after(probe);
  }
  const html = coaching() ? coachBar(s, "Your card", false) : s.game === "schafkopf" ? playBar(s, "Your card") : "";
  if (probe.dataset.html !== html) { probe.innerHTML = html; probe.dataset.html = html; }
  return probe.offsetHeight;
}

// ---------- full screen ----------
/**
 * Full screen (Menu): the line across the top goes into the header, between the game's mark and the menu, so the two
 * rows are one and the cards have the other's room (Learn is in the menu too). Where the browser can, the page goes
 * full screen as well (an app on the home screen already is); the setting stays when the browser leaves it.
 */
const view = tableView("trumps");                                  // Menu, View: the flat table or the cloth tipped away from you (trumps-3d.css)
const applyView = () => $("app").classList.toggle("tr3", view.get() === "3d");
function placeFull() {
  applyView();
  const app = $("app"), top = document.querySelector("header.top"), info = $("info"), on = !!opts.full;
  app.classList.toggle("ontable", on);   // the table-filling mode, the Full screen choice in the menu (not the shared frame, #app.full)
  if (on && info.parentElement !== top) top.querySelector(".top-right").before(info);
  if (!on && info.parentElement === top) top.after(info);
}
function fullScreen(on) {
  try {
    if (on && document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  } catch { /* a browser without it: the layout alone */ }
}

const sign = n => `${n > 0 ? "+" : ""}${n}`;                     // a score, signed (the coach's signed() is for a worth in tariffs)
/** The contract and the scores, along the top (Schafkopf's is the total, carried from match to match). */
function drawInfo(s) {
  const g = GAMES[s.game];
  let contract = "";
  const c = s.contract;
  if (c) {
    if (s.game === "jass") contract = c.mode === "trump" ? `${suitMark(s, c.suit).mark} ${esc(suitMark(s, c.suit).name)}` : c.mode === "obe" ? "Obenabe ▼" : "Undenufe ▲";
    else if (s.game === "schafkopf") contract = c.type === "sau" ? `Sauspiel ${suitMark(s, c.ace).mark}` : c.type === "wenz" ? "Wenz" : `Solo ${suitMark(s, c.trump).mark}`;
    else contract = suitMark(s, c.suit).mark;
    const who = s.game === "jass" ? c.chooser : s.game === "schafkopf" ? c.declarer : c.taker;
    contract += ` <small>${esc(isMe(who) ? "you" : nameOf(who))}${s.game === "jass" && c.mult > 1 ? ` · ×${c.mult}` : ""}</small>`;
  }
  // the brass plate across the top (cardroom.js): the contract, each side's score, the target or the deal (the game's name is the
  // page's title, not the plate's: Korbi, 10 Nov 2026)
  let items, tail, title = "";
  if (g.teams === "fixed") {
    const mine = teamOf(me());
    items = [{ k: "Us", v: s.scores[mine] }, { k: "Them", v: s.scores[1 - mine] }];
    tail = `to ${s.opts.target}`;
  } else {
    items = [{ k: "You", v: sign(s.scores[me()]) }];
    title = `<small>Deal</small><b>${s.handNo}/${s.opts.deals}</b>`;
  }
  $("info").innerHTML = plateHtml({ lead: contract ? `<span class="tr-contract">${contract}</span>` : "", title, items, tail });
}

/** What a seat last said this hand, for its bubble. */
function bidWords(s, b) {
  if (!b) return "";
  if (s.game === "jass") return b.t === "push" ? "Schiebe" : b.mode === "obe" ? "Obenabe" : b.mode === "unde" ? "Undenufe" : suitMark(s, b.suit).name;
  if (s.game === "belote") return b.t === "pass" ? "Passe" : b.suit != null ? `À ${suitMark(s, b.suit).name}` : "Je prends";
  return b.t === "pass" ? "Weiter" : b.type === "sau" ? "I spui" : b.type === "wenz" ? "Wenz" : "Solo";
}
/**
 * Korbi's father, 29 Nov 2026: when one of the others plays, the game "dick mit Farbe" (big, in its colour) on his cards,
 * not only in the small line across the top where you have to read the name: Sauspiel and the called Sau's suit, a Solo and
 * its trumps, a Wenz. Over the declarer's backs, on either table; not on yours, which the line across the top already names.
 */
function gameTag(s, seat) {
  const c = s.game === "schafkopf" && s.contract;
  if (!c || seat !== c.declarer || isMe(seat)) return "";
  if (c.type === "wenz") return `<b class="tr-game"><span>Wenz</span></b>`;
  const suit = c.type === "sau" ? c.ace : c.trump, { mark, name } = suitMark(s, suit);
  return `<b class="tr-game su${suit}"><small>${c.type === "sau" ? "Sauspiel" : "Solo"}</small><span>${mark}${esc(name)}</span></b>`;
}
/** Whose turn it is, said on their place (Korbi's father, 29 Nov 2026: just after the deal you guessed who led, as only
 *  your own turn showed plainly): who speaks while the game is bid, who leads a trick, who plays to one. */
const turnWord = (s, seat) => (rules.toMove(s) !== seat || s.step === "scored" || s.step === "over" ? "" : s.step === "bid" ? "to speak" : s.trick.length ? "to play" : "leads");
/** The part a seat plays this hand, once the contract is made. */
const roleOf = (s, seat) => (!s.contract ? "" : s.game === "schafkopf" && seat === s.contract.declarer ? "plays" : s.game === "jass" && seat === s.contract.chooser ? "trump" : s.game === "belote" && seat === s.contract.taker ? "took" : "");
function drawSeat(box, s, seat) {
  const turn = rules.toMove(s) === seat, n = s.hands[seat].length;
  const last = [...s.bidlog].reverse().find(b => b.seat === seat);
  const bubble = s.step === "bid" && last ? `<span class="tr-bubble">${esc(bidWords(s, last))}</span>` : "";
  const team = GAMES[s.game].teams === "fixed" ? (teamOf(seat) === teamOf(me()) ? " partner" : "") : "";
  const role = roleOf(s, seat) ? `<span class="tr-role">${roleOf(s, seat)}</span>` : "";
  const dealer = seat === s.dealer ? `<span class="tr-dealer" title="dealer">D</span>` : "";
  box.className = `tr-seat ${box.classList[1]}${turn ? " turn" : ""}${team}${seat === s.dealer ? " dealer" : ""}`;
  const back = LOOK.german && s.game === "schafkopf" ? `<span class="cd tr-cd pic tr-back"><img src="${LOOK.german.back}" alt="" draggable="false"></span>` : backHtml();
  // the name, the dealer's mark and the role on one line; the backs; what's said in a bubble over the table below
  const now = turnWord(s, seat) ? `<span class="tr-turn">${turnWord(s, seat)}</span>` : "";
  box.innerHTML = `<span class="tr-who"><span class="tr-name">${esc(nameOf(seat))}</span>${dealer}${role}${now}</span><span class="tr-backs">${Array.from({ length: Math.min(n, 9) }, () => back).join("")}${gameTag(s, seat)}</span>${bubble}${weisLine(s, seat)}`;
}
/** A Jass player's Weis, said during the first trick (the side with the best one scores all of its own). */
function weisTotal(s, seat) {
  if (s.game !== "jass" || !s.weis || !s.contract || s.tricks.length > 1 || (s.tricks.length === 0 && s.trick.length === 0)) return 0;
  return (s.weis[seat] || []).reduce((a, x) => a + x.value, 0);
}
const weisLine = (s, seat) => (weisTotal(s, seat) ? `<span class="tr-weis">Weis ${weisTotal(s, seat)}</span>` : "");

// ---------- the 3D table ----------
/** The cloth (trumps-3d.js): the four seats as plates, each one's card in its lane, a hand's score over the middle. */
function drawCloth(s) {
  const table = $("table"), mine = me(), over = s.step === "scored" || s.step === "over";
  table.classList.add("tr3c");
  three ||= createTrumps3d(table, { quiet: () => IN_FRAME });
  const sides = GAMES[s.game].teams === "fixed";
  const plates = [0, 1, 2, 3].map(seat => {
    const last = [...s.bidlog].reverse().find(b => b.seat === seat), weis = weisTotal(s, seat), turn = rules.toMove(s) === seat;
    return plate3({ name: nameOf(seat), seat, mine: seat === mine, turn, count: s.hands[seat].length, role: roleOf(s, seat), dealer: seat === s.dealer, showCount: s.game !== "schafkopf",   // (Korbi, 8 Nov 2026: Schafkopf, everyone holds the same)
      now: turnWord(s, seat), flag: gameTag(s, seat),
      word: s.step === "bid" && last ? bidWords(s, last) : weis ? `Weis ${weis}` : "", mate: sides && seat !== mine && teamOf(seat) === teamOf(mine), think: turn && seat !== mine && !over });
  });
  const trick = s.step === "bid" || over ? [] : s.trick, win = s.step === "trick" ? s.tricks.at(-1)?.winner : null;
  const lanes = [0, 1, 2, 3].map(seat => { const t = trick.find(x => x.seat === seat); return t ? card(t.card, s, { cls: seat === win ? "lit" : "" }) : ""; });
  const top = s.step === "bid" && s.game === "belote" ? `${card(s.turned, s)}<small>${s.round === 1 ? "turned up" : "round two"}</small>` : "";
  three.draw({ me: mine, plates, lanes, top, result: over ? handResult(s) : "", winner: s.tricks.length ? s.tricks.at(-1).winner : null });
}

/** The middle: the trick, each card on its player's side; the turned card while Belote is bid; a hand's score. */
function drawCentre(s) {
  const box = $("centre");
  if (s.step === "scored" || s.step === "over") { box.innerHTML = handResult(s); return; }
  const trick = s.step === "bid" ? [] : s.trick;
  const win = s.step === "trick" ? s.tricks.at(-1)?.winner : null;
  const cards = trick.map(t => `<span class="tr-play at-${placeOf(s, t.seat)}${t.seat === win ? " win" : ""}">${card(t.card, s)}</span>`).join("");
  let middle = "";
  if (s.step === "bid" && s.game === "belote") middle = `<span class="tr-turned">${card(s.turned, s)}<small>${s.round === 1 ? "turned up" : "round two"}</small></span>`;
  else if (s.step === "bid") middle = `<span class="tr-bidding">${esc(bidPrompt(s))}</span>`;
  box.innerHTML = `<div class="tr-trick">${cards}${middle}</div>${s.tricks.length && s.step === "play" && !s.trick.length ? `<span class="tr-count">trick ${s.tricks.length + 1}</span>` : ""}`;
}
function bidPrompt(s) {
  const who = isMe(s.turn) ? "you" : nameOf(s.turn);
  if (s.game === "jass") return `${s.pushed ? "Pushed: " : ""}${who} ${isMe(s.turn) ? "choose" : "chooses"} trumps`;
  if (s.game === "schafkopf") return s.call ? `${isMe(s.call.seat) ? "You play" : `${nameOf(s.call.seat)} plays`} ${s.call.type === "sau" ? "a Sauspiel" : s.call.type === "wenz" ? "a Wenz" : "a Solo"}` : "Who plays?";
  return "";
}
function handResult(s) {
  const r = s.result;
  if (!r) return "";
  const mine = teamOf(me());
  if (s.game === "schafkopf") {
    const c = s.contract, side = r.side.map(nameOf).join(" and ");
    return `<div class="tr-result"><b>${esc(side)} ${r.side.length > 1 ? (r.won ? "win" : "lose") : r.won ? "wins" : "loses"}</b><span>${r.pts[0]} to ${r.pts[1]}${r.schwarz ? " · schwarz" : r.schneider ? " · Schneider" : ""}${r.laufende ? ` · ${r.laufende} Laufende` : ""}</span>
      <span class="tr-delta ${r.delta[me()] >= 0 ? "up" : "down"}">${r.delta[me()] >= 0 ? "+" : ""}${r.delta[me()]} for you</span><small>${c.type === "sau" ? "Sauspiel" : c.type === "wenz" ? "Wenz" : "Solo"}, ${r.amount} a player</small></div>`;
  }
  if (s.game === "jass") {
    const extra = t => [r.weis[t] ? `Weis ${r.weis[t]}` : "", r.stoeck[t] ? "Stöck 20" : "", r.match === t ? "match 100" : ""].filter(Boolean).join(", ");
    return `<div class="tr-result"><b>Us ${r.delta[mine]} · them ${r.delta[1 - mine]}</b><span>cards ${r.pts[mine]}${extra(mine) ? ` + ${extra(mine)}` : ""}${r.mult > 1 ? ` · ×${r.mult}` : ""}</span><small>them: cards ${r.pts[1 - mine]}${extra(1 - mine) ? ` + ${extra(1 - mine)}` : ""}</small></div>`;
  }
  const att = teamOf(s.contract.taker);
  return `<div class="tr-result"><b>${att === mine ? "We" : "They"} ${r.made ? "made it" : "went down"}</b><span>us ${r.delta[mine]} · them ${r.delta[1 - mine]}</span><small>cards ${r.pts[mine]} to ${r.pts[1 - mine]}${r.bel[mine] ? " · belote ours" : r.bel[1 - mine] ? " · belote theirs" : ""}</small></div>`;
}

/** Your hand along the foot: the cards you may play lifted on your turn. */
function drawHand(s) {
  const box = $("hand"), seat = V.seat;
  if (seat == null) { box.innerHTML = `<p class="tr-status">Watching: you sit down at the next game.</p>`; box.style.height = ""; return; }
  const g = GAMES[s.game], hand = sortHand(s, s.hands[seat]);
  const mine = s.step === "play" && s.turn === seat, ok = mine ? new Set(g.legal(s, seat)) : null;
  // the coach's card, once asked for (or always)
  const a = mine && coaching() && advice?.shown && advice.kind === "play" && advice.list && advice.key === aheadKey(s, seat, "coach") ? advice : null;
  const best = a?.list?.[0]?.card;
  // Guandan's fan (cardroom.js), in the game's own pack: a run to a suit, the cards you may play lifted on your turn
  const cols = [];
  for (const id of hand) { const last = cols.at(-1); if (last && suitOf(last[0]) === suitOf(id)) last.push(id); else cols.push([id]); }
  drawHandBox(box, { cols, fan: true, big: s.game === "jass" ? 1.8 : s.game === "schafkopf" ? skHand(box) : 2.1, html: (id, o) => card(id, s, o), label: id => id, classes: id => (mine ? `${ok.has(id) ? "ok" : "dim"}${id === best ? " coach" : ""}` : "") });
}
// Korbi, 12 Nov 2026: Schafkopf's hand "as big as is possible, possibly having them overlapping a bit more and getting right to the edge,
// even touching the screen horizontally a bit": eight cards across the screen's whole width (trumps.css), a third of each showing, and
// no taller than the table can spare and still hold its trick 5% larger (fitTrick3d): under a fifth of the screen's height (less held
// sideways, where the table is shortest). The same size all the hand long (worked out for eight), as `big`, cardroom.js's measure (a
// card 2.25 rem wide, a tablet sideways's a third larger).
const SK_SHOWS = 0.34;
function skHand(box) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, tallest = sideways() ? 0.175 : 0.185;
  const byWidth = (box.clientWidth - 3 * 0.22 * rem) / (1 + 7 * SK_SHOWS), byHeight = innerHeight * tallest / (3.2 / 2.25);
  return Math.min(byWidth, byHeight) / (2.25 * rem) / (tall() ? 1.3 : 1);
}
// a tap on a hand's score puts it away too, and deals the next; on a Schafkopf trick taken, says you've seen it
$("table").addEventListener("click", () => { if (awaitingDeal()) nextHand(); else see(); });
$("hand").addEventListener("click", async e => {
  const el = e.target.closest("[data-id]");
  const s = V?.state;
  if (!el || !s || s.step !== "play" || s.turn !== V.seat) return;
  const id = Number(el.dataset.id);
  if (!GAMES[s.game].legal(s, V.seat).includes(id)) { toast(followHint(s)); return; }
  noteMove(s, { t: "card", card: id });
  const why = await page.move({ t: "card", card: id });
  if (why) toast(why);
});
function followHint(s) {
  if (s.game === "schafkopf" && s.contract.type === "sau" && s.hands[V.seat].some(id => rankOf(id) === "A" && suitOf(id) === s.contract.ace)) return "The called ace: it must come when its suit is led, and can't be thrown away";
  if (s.game === "belote") return "Follow suit; if you can't, trump (and beat a trump in), unless your partner holds the trick";
  if (s.game === "jass") return "Follow suit or trump; never under a trump already in, unless you've nothing else";
  return "Follow suit if you can";
}

// ---------- the coach ----------
// Schafkopf's coach, as the menu sets it: off; hints, its card (or game) when you ask; check, a hint when you ask and a
// word after each card or bid of yours it would have made otherwise, by how much and why; on (Always), its card marked
// at each of your turns as well. Its look is trumps-think.js's (a card weighed over deals of the cards you can't see,
// in the coach's worker; a game by the bidding's fit, trumps-bids.js), its words trumps-coach.js's. While it's on, its
// line keeps its room under your cards, so the table doesn't change size as it speaks.
const COACH = [["off", "Off"], ["hints", "Hints"], ["check", "Check"], ["on", "Always"]];
if (!COACH.some(([k]) => k === opts.coach)) opts.coach = "hints";
// At a table the coach is the table's (its house rules, kept on the table), set by its host, a party's host: the same on
// every phone, so the host's Off is everyone's. Solo, it's yours.
const house = () => (page?.atTable ? page.runner.table.data?.house || {} : {});
const coach = () => (COACH.some(([k]) => k === house().coach) ? house().coach : opts.coach);
/** Whether this phone sets the coach: solo, or the table's host. */
const setsRules = () => !page?.atTable || !!page.runner.table.me?.host;
let advice = null;          // its look at your decision now: { key, kind, list, shown, ready }
let said = null;            // its word on your last move it would have made otherwise: { hand, words, kind, state, list, mine, best }
const coaching = () => V?.state?.game === "schafkopf" && coach() !== "off" && V.seat != null && !IN_FRAME;
const checking = () => coaching() && (coach() === "check" || coach() === "on");
const myTurn = s => (s.step === "play" || s.step === "bid") && s.turn === V?.seat;
/** The coach's look at a decision: a card's weighed in its worker (here, more briefly, without one), a game's by the fit. */
function lookAt(s, seat) {
  const a = { key: aheadKey(s, seat, "coach"), kind: s.step, list: null, shown: false };
  if (s.step === "bid") { a.list = bidOptions(s, seat); a.ready = Promise.resolve(a.list); return a; }
  a.ready = ask("coach", { kind: "weigh", state: s, seat }).then(list => (a.list = list || signalFirst(s, seat, weighCards(s, seat, { deals: 12, ms: 700, keep: true }))));
  return a;
}
/** The coach's look at your decision now, asked for once. */
function adviceNow() {
  const s = V?.state;
  if (!coaching() || !s || !myTurn(s)) return null;
  if (advice?.key !== aheadKey(s, V.seat, "coach")) {
    const a = advice = lookAt(s, V.seat);
    a.ready.then(() => { if (advice === a && a.shown) draw(); });
  }
  return advice;
}
function showHint() {
  const a = adviceNow();
  if (!a) return;
  a.shown = true;
  draw();
}
/** Your move set against the coach's (Check, Always), from the table as it was: its word when it would have made another. */
function noteMove(s, move) {
  if (!checking() || !myTurn(s)) return;
  const snap = JSON.parse(JSON.stringify(s)), seat = V.seat, key = aheadKey(snap, seat, "coach");
  const a = advice?.key === key ? advice : lookAt(snap, seat), note = { hand: snap.handNo, pending: true };
  said = note;
  a.ready.then(list => {
    if (said !== note) return;
    const v = list && (snap.step === "bid" ? bidVerdict(snap, seat, list, move) : verdictOf(snap, seat, list, move.card));
    if (!v) said = null;
    else Object.assign(note, { pending: false, words: v.words, best: v.best, kind: snap.step, state: snap, list, mine: move });
    draw();
  });
}
/** The coach's line: its advice on your turn, its word on your last move, or the table's status. */
function coachLine(s, status) {
  const a = advice?.shown && advice.key === (myTurn(s) ? aheadKey(s, V.seat, "coach") : null) ? advice : null;
  const word = said && !said.pending && said.hand === s.handNo ? said : null;
  let text = esc(status), why = false;
  if (a && !a.list) text = `<span class="tr-wait"></span>The coach is looking…`;
  else if (a) { text = `<b class="tr-coach">Coach</b> ${esc(a.kind === "bid" ? bidAdvice(s, V.seat, a.list) : adviceWords(s, V.seat, a.list))}`; why = true; }
  else if (word && !myTurn(s)) { text = `<b class="tr-coach miss">Coach</b> ${esc(word.words)}`; why = true; }
  return { text, why };
}
function coachBar(s, status, next = awaitingDeal()) {
  const { text, why } = coachLine(s, status), turn = myTurn(s) && s.step === "play";
  // Always marks its card unasked: no Hint to ask with; between hands, solo, the next hand is dealt from here; a trick taken
  // waits here for you to have seen it (its button kept, unseen, through the play, so the table never changes size for it)
  const hint = next ? `<button class="btn primary tr-hint" type="button" data-act="next">${nextLabel(s)}</button>`
    : toSee(s) ? seeButton(s, true) : coach() === "on" ? seeButton(s, false) : `<button class="btn tr-hint" type="button" data-act="hint"${turn ? "" : " disabled"}>Hint</button>`;
  return `<div class="tr-coachbar"><p class="tr-say">${text}</p><span class="tr-coachgo">${hint}${why ? `<button class="link tr-why-btn" type="button" data-act="why">Why?</button>` : ""}</span></div>`;
}
/** Schafkopf's trick taken, still waiting for you to have seen it (trumps-rules.js). */
const toSee = s => !!s && s.step === "trick" && !!s.seen && V?.seat != null && !s.seen[V.seat];
const seeButton = (s, on) => `<button class="btn primary tr-hint tr-see${on ? "" : " idle"}" type="button" data-act="seen"${on ? "" : ' tabindex="-1" aria-hidden="true"'}>${s.hands.some(h => h.length) ? "Next trick" : "The score"}</button>`;
/** Schafkopf's line under your hand with the coach off: whose card it is, and the trick taken's button. */
const playBar = (s, status) => `<div class="tr-coachbar"><p class="tr-say">${esc(status)}</p><span class="tr-coachgo">${seeButton(s, toSee(s))}</span></div>`;
async function see() {
  if (!toSee(V?.state)) return;
  const why = await page.move({ t: "seen" });
  if (why) toast(why);
}
/** The coach's reasons, in a sheet: each card (or game) it weighed, what it wins and comes to, what it does. */
function showWhy() {
  const s = V?.state;
  if (!s) return;
  const turn = myTurn(s) && advice?.shown && advice.list ? advice : null;
  const src = turn ? { kind: advice.kind, state: s, list: advice.list, mine: null, words: null } : said?.words ? said : null;
  if (!src) return;
  const st = src.state, seat = V.seat;
  let rows, lead;
  if (src.kind === "bid") {
    rows = bidRows(st, seat, src.list);
    lead = src.words || bidAdvice(st, seat, src.list);
  } else {
    rows = cardRows(st, seat, src.list);
    lead = src.words || adviceWords(st, seat, src.list);
  }
  const mine = src.mine, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const items = rows.map((r, i) => {
    const isMine = mine && (src.kind === "bid" ? same(r.bid, mine) : r.card === mine.card);
    const face = src.kind === "bid" ? "" : `<span class="tr-why-card">${card(r.card, st)}</span>`;
    return `<li class="${i === 0 ? "best" : ""}${isMine ? " mine" : ""}">${face}<span class="tr-why-text"><b>${esc(r.name)}</b>${isMine ? " <small>yours</small>" : ""}${r.what ? `<span>${esc(r.what)}</span>` : ""}</span><span class="tr-why-num">${r.win != null ? `<b>${pct(r.win)}</b>` : "<b>–</b>"}<small>${signed(r.score)}</small></span></li>`;
  }).join("");
  const n = src.list[0]?.n;
  const note = src.kind === "bid"
    ? "Wins: how often a game like it, from a hand like yours, is won; on average: what it comes to on your score. Fitted to tens of thousands of games played out with every card seen, then to the computer's own play (tools/trumps-bids.mjs)."
    : `Wins: how often your side won the game when the cards you can't see were dealt ${n ? `${n} ways` : "the ways"} they could lie (each hand's size, the Farben shown out of, the call, every card played so far legal) and as the bidding makes likely, each deal played to the end with every card seen and both sides at their best; on average: what that came to on your score.`;
  $("whyBody").innerHTML = `<p class="tr-why-lead">${esc(lead)}</p><ol class="tr-why-list">${items}</ol><p class="tr-why-note">${esc(note)}</p>`;
  if (!$("whyDlg").open) $("whyDlg").showModal();
}

// ---------- bidding ----------
function drawControls(s) {
  const box = $("controls"), seat = V.seat;
  if (seat == null) { box.innerHTML = ""; return; }
  if (s.step === "over") {
    const won = s.winners.includes(seat);
    box.innerHTML = `<button class="btn primary tr-go" type="button" data-act="${page.host ? "new" : "result"}">${page.host ? "New game" : "The result"}</button>`;
    return;
  }
  if (s.step === "scored" && awaitingDeal() && !coaching()) {
    box.innerHTML = `<button class="btn primary tr-go" type="button" data-act="next">${nextLabel(s)}</button>`;
    return;
  }
  if (s.step !== "bid") {
    // (a Schafkopf trick you've seen waits on whoever at the table hasn't: the computer players see it at once)
    const late = s.step === "trick" && s.seen?.[seat] ? [0, 1, 2, 3].filter(k => !s.seen[k] && !V.seats[k]?.bot).map(nameOf) : [];
    const who = s.step === "play" ? (isMe(s.turn) ? "Your card" : `${nameOf(s.turn)}…`) : s.step === "trick" ? `${isMe(s.tricks.at(-1).winner) ? "You take" : `${nameOf(s.tricks.at(-1).winner)} takes`} it${late.length ? `: waiting for ${late.join(" and ")}` : ""}` : "";
    box.innerHTML = coaching() ? coachBar(s, who) : s.game === "schafkopf" ? playBar(s, who) : "";
    box.querySelector(".tr-wait")?.append(waitMark());
    return;
  }
  if (s.turn !== seat) {
    const status = `${nameOf(s.turn)} ${s.game === "jass" ? "chooses" : "bids"}…`;
    box.innerHTML = coaching() ? coachBar(s, status) : "";
    return;
  }
  // the coach's game, once asked for (or always): its button ringed, its words where the question was
  const a = coaching() && advice?.shown && advice.kind === "bid" && advice.key === aheadKey(s, seat, "coach") ? advice : null, coachBid = a?.list?.[0]?.bid || null;
  const bids = GAMES[s.game].bids(s, seat), btn = (b, text, cls = "") => `<button class="btn tr-bid${cls ? ` ${cls}` : ""}${coachBid && JSON.stringify(b) === JSON.stringify(coachBid) ? " coach" : ""}" type="button" data-bid='${esc(JSON.stringify(b))}'>${text}</button>`;
  let html = "";
  if (s.game === "jass") {
    html = `<div class="tr-bids six">${bids.filter(b => b.t === "trump").map(b => {
      const mult = s.opts.count === "swiss" ? ` <small>×${multOf(s, b)}</small>` : "";
      return btn(b, b.mode === "trump" ? `${suitMark(s, b.suit).mark}<span>${esc(suitMark(s, b.suit).name)}${mult}</span>` : `<span>${b.mode === "obe" ? "Obenabe ▼" : "Undenufe ▲"}${mult}</span>`);
    }).join("")}</div>${bids.some(b => b.t === "push") ? `<div class="tr-bids one">${btn({ t: "push" }, "Schiebe<small>push to your partner</small>")}</div>` : ""}`;
  } else if (s.game === "belote") {
    html = s.round === 1 ? `<div class="tr-bids two">${btn({ t: "pass" }, "Passe")}${btn({ t: "take" }, `Je prends ${suitMark(s, suitOf(s.turned)).mark}`, "primary")}</div>`
      : `<div class="tr-bids four">${bids.map(b => btn(b, b.t === "pass" ? "Passe" : suitMark(s, b.suit).mark)).join("")}</div>`;
  } else {
    const sau = bids.filter(b => b.type === "sau"), solo = bids.filter(b => b.type === "solo"), wenz = bids.find(b => b.type === "wenz");
    const ask = s.call ? `Over ${s.call.type === "sau" ? "a Sauspiel" : s.call.type === "wenz" ? "a Wenz" : "a Solo"}?` : "Play, or pass (weiter)?";
    const say = coaching() ? `<p class="tr-say tr-bidsay">${a ? `<b class="tr-coach">Coach</b> ${esc(bidAdvice(s, seat, a.list))} <button class="link tr-why-btn" type="button" data-act="why">Why?</button>` : ""}</p>` : ""; void ask;
    html = `${say}
      ${sau.length ? `<div class="tr-bids three">${sau.map(b => btn(b, `Sauspiel ${suitMark(s, b.ace).mark}<small>auf die ${esc(PACKS.german.suits[b.ace])}-Sau</small>`)).join("")}</div>` : ""}
      <div class="tr-bids five">${wenz ? btn(wenz, "Wenz") : ""}${solo.map(b => btn(b, `Solo ${suitMark(s, b.suit).mark}`)).join("")}</div>
      <div class="tr-bids ${coaching() && coach() !== "on" ? "hint-row" : "one"}">${coaching() && coach() !== "on" ? `<button class="btn tr-hint" type="button" data-act="hint">Hint</button>` : ""}${btn({ t: "pass" }, "Weiter")}</div>`;
  }
  box.innerHTML = html;
}
const multOf = (s, b) => (b.mode === "obe" ? 3 : b.mode === "unde" ? 4 : s.opts.pack === "french" ? [2, 1, 2, 1][b.suit] : [2, 2, 1, 1][b.suit]);

$("controls").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b || b.disabled || !V?.G) return;
  if (b.dataset.act === "new") { newGame(); return; }
  if (b.dataset.act === "next") { nextHand(); return; }
  if (b.dataset.act === "seen") { see(); return; }
  if (b.dataset.act === "result") { showEnd(V); return; }
  if (b.dataset.act === "hint") { showHint(); return; }
  if (b.dataset.act === "why") { showWhy(); return; }
  if (b.dataset.bid) {
    const m = JSON.parse(b.dataset.bid);
    noteMove(V.state, m);
    const why = await page.move(m);
    if (why) toast(why);
  }
});

// ---------- the end ----------
function onOver(v) {
  // page is still being made when the page opens on a game already over: that one was counted when it ended (this was an
  // error in the console on every such load, which happened to keep it from being counted twice)
  if (v.seat == null || IN_FRAME || !page) return;
  const won = v.state.winners.includes(v.seat);
  if (!page.atTable && !lesson) { levelNow(); won ? ramp.won(true) : ramp.lost(); }
  const r = read(recordKey(), { played: 0, won: 0 });
  r.played++;
  if (won) r.won++;
  write(recordKey(), r);
  noteStreak(`trumps:${tileNow()}`, won);
  setTimeout(() => { if (V?.over) showEnd(V); }, 1500);
}
function showEnd(v) {
  const s = v.state, won = s.winners.includes(v.seat ?? -1), g = GAMES[s.game];
  $("endHead").textContent = won ? "You win" : `${s.winners.map(nameOf).join(" and ")} ${s.winners.length > 1 ? "win" : "wins"}`;
  const rows = g.teams === "fixed"
    ? [0, 1].map(t => `<li class="${s.winners.includes(t) ? "won" : ""}${teamOf(me()) === t ? " me" : ""}"><span class="nm">${esc(nameOf(t))} and ${esc(nameOf(t + 2))}</span><b>${s.scores[t]}</b></li>`)
    : [0, 1, 2, 3].sort((a, b) => s.scores[b] - s.scores[a]).map(i => {
      const run = s.start && s.start.some(Boolean) ? ` <small>${sign(s.scores[i] - s.start[i])} this game</small>` : "";   // a total carried in: what this one added
      return `<li class="${s.winners.includes(i) ? "won" : ""}${isMe(i) ? " me" : ""}"><span class="nm">${esc(nameOf(i))}</span><b>${sign(s.scores[i])}${run}</b></li>`;
    });
  const carries = s.game === "schafkopf" ? " The totals carry on into the next game; the menu resets them." : "";
  $("endBody").innerHTML = `<ol class="tr-standings">${rows.join("")}</ol><p class="tr-end-note">${g.name}, ${s.handNo} ${s.handNo === 1 ? "hand" : "hands"}.${carries}</p>`;
  $("endAgain").hidden = !page.host;
  if (!$("endDlg").open) $("endDlg").showModal();
}
function newGame({ fresh = false } = {}) {
  $("endDlg").open && $("endDlg").close();
  advice = said = null;                                          // the coach's words were the last game's
  lesson = lessonNext; lessonNext = null;
  page.deal({ game: opts.game, ...opts[opts.game], ...(fresh ? { fresh: true } : {}) }, 4);
}
/** Schafkopf's total back to nothing: a new game from zero for every seat (the one in play is left). */
async function resetTotal() {
  $("menuDlg").close();
  if (await sure("Set everyone's total back to zero and deal a new game?", { yes: "Reset" })) newGame({ fresh: true });
}
$("endAgain").addEventListener("click", () => newGame());
$("endTable").addEventListener("click", () => $("endDlg").close());

// ---------- rules, menu ----------
const RULES = {
  jass: `<p>The Schieber, Switzerland's Jass: four players, partners sitting across, 36 cards (Swiss: bells, shields, roses, acorns; Under, Ober, King, Ace, the ten is the Banner), nine each. Play passes to the right.</p>
    <h3>Trumps</h3><p>The player after the dealer chooses: a suit as trumps, Obenabe (no trumps, the highest card of the suit led wins) or Undenufe (no trumps, the lowest wins: the six is highest); or pushes (schiebt) the choice to the partner, who must then choose. They lead the first trick either way.</p>
    <p>In trumps the Under (the Bauer, 20) is highest, then the nine (the Nell, 14), then the ace (11), king (4), Ober (3), Banner (10), 8, 7, 6. Other suits: ace (11), king (4), Ober (3), Under (2), Banner (10), 9, 8, 7, 6. In Obenabe and Undenufe each 8 is worth 8, and in Undenufe the six is worth 11 and the ace nothing. The last trick adds 5: 157 in all, and taking all nine tricks (a match) 100 more.</p>
    <h3>Playing</h3><p>Follow suit, or trump: you may always trump, but never under a trump already in the trick (unless you've only trumps). The Bauer never has to be played: holding it as your only trump, you needn't follow trumps.</p>
    <h3>Weis and Stöck</h3><p>Runs of three or more in a suit (20, 50, 100, then 50 more a card) and four alike (Unders 200, nines 150, aces, kings, Obers and Banners 100) are counted in the first trick; only the side with the best single Weis scores, all of its own. The king and Ober of trumps in one hand (Stöck) score 20.</p>
`,
  belote: `<p>Belote, the classic: four players, partners across, 32 cards, play to the right. Five cards each, and one turned up: in turn, take its suit as trumps (the taker gets the turned card and two more) or pass; if all pass, each may name another suit; if all pass again, it's dealt anew. Everyone else gets three more: eight each.</p>
    <h3>The cards</h3><p>Trumps: jack (20), nine (14), ace (11), ten (10), king (4), queen (3), 8, 7. Other suits: ace (11), ten (10), king (4), queen (3), jack (2), 9, 8, 7. The last trick adds 10 (dix de der): 162. King and queen of trumps in one hand (belote, rebelote): 20.</p>
    <h3>Playing</h3><p>Follow suit. If you can't, trump, over any trump already in, unless your partner holds the trick (then play anything). When trumps are led, beat the best trump in if you can.</p>
    <h3>Scoring</h3><p>The takers must make more than the others; if they do, each side scores its points, else the others score 162. All eight tricks (capot): 250. The first side to the target wins.</p>`,
  schafkopf: `<p>Schafkopf, Bavaria's: four players, 32 German-suited cards (acorns, leaves, hearts, bells; Unter, Ober, King, Sau, the ace), eight each. Play passes to the left. Each player in turn says whether they'd play, and what; a Solo beats a Wenz, a Wenz a Sauspiel; if all pass, it's thrown in.</p>
    <h3>The games</h3><p>Sauspiel: hearts and all Obers and Unters are trumps; you call an ace (Sau) you don't hold, of a suit you do, and its holder is your secret partner. Wenz: only the four Unters are trumps, you alone against three. Solo: the Obers, Unters and your suit are trumps, you alone. Among trumps the Obers come first, then the Unters (each acorns, leaves, hearts, bells), then the suit's ace, ten, king, 9, 8, 7.</p>
    <h3>Playing</h3><p>Follow the suit led (trumps are one suit: an Ober or Unter is a trump, whatever its suit); if you can't, play anything. The called Sau must be played when its suit is first led, can't be thrown away before the last trick, and its holder can't lead another card of that suit (unless holding four of it).</p>
    <h3>Scoring</h3><p>Aces 11, tens 10, kings 4, Obers 3, Unters 2: 120. The players win with 61. A Sauspiel is worth the tariff (10), a Solo or Wenz 50, with 10 more for Schneider (the players under 31 when they lose, the others under 30 when the players win: 91 makes it, 90 doesn't), 10 more for schwarz (no trick) and 10 for each Laufende (the top trumps one side holds unbroken, three or more, two in a Wenz). In a Sauspiel each of the losing pair pays one of the winners; a soloist is paid by, or pays, all three.</p>`,
};
function showRules() {
  const g = V?.state?.game || opts.game;
  $("rulesBody").innerHTML = RULES[g];
  $("rulesDlg").showModal();
}
// ---------- the course ----------
// Learn (the header): Schafkopf taught from nothing (trumps-course.js) on the course's sheet (course.js), the German
// cards drawn as the table draws them and every rule the rules' own; its last lesson starts a Schafkopf against Easy.
// The Rules sheet opens from the course's map and the menu.
const course = createCourse({
  id: "trumps", course: COURSE, cls: "tr", inFrame: IN_FRAME, stage: cardStage(),
  onRules: () => { $("rulesBody").innerHTML = RULES.schafkopf; $("rulesDlg").showModal(); },
  onPlay: step => {
    const level = step?.level || "easy", name = LEVEL_NAMES.find(([k]) => k === level)?.[1] || level;
    if (page.atTable) { toast(`Your table plays on: try a Schafkopf against ${name} when you're back to solo`); return; }
    opts.game = "schafkopf";
    lessonNext = level;
    saveOpts();
    newGame();
  },
});

// Puzzle rush (the menu): Schafkopf's best card in positions from the computer players' own games, against the clock,
// with every game's rush settings, on a sheet of its own (trumps-rush-ui.js); the game waits under it.
const rush = createRush({ inFrame: IN_FRAME });

function openMenu() {
  const body = $("menuBody");
  body.replaceChildren();
  levelNow();   // this game's ramp, read before the shared level row is made (Korbi, 22 Nov 2026: no row while it was his turn to play first)
  const play = part(body, "play");
  if (page.host) play.append(action("New game", () => newGame(), "primary"));
  page.menu(play);
  const cp = progressOf("trumps", COURSE), schafkopf = tileNow() === "schafkopf";
  if (schafkopf) {
    play.append(action(cp.done ? `Learn Schafkopf: ${cp.done} of ${cp.of} lessons done` : "Learn Schafkopf, from the rules", () => course.open()));
    if (!IN_FRAME) play.append(action("Puzzle rush", () => rush.open()));
  }
  play.append(action("The rules on one page", showRules, "link"));
  const set = part(body, "settings");
  set.append(view.choice(() => draw()));
  // the coach changes at once; at a table the host's choice goes on the table for every phone, and the others see it
  if (opts.game === "schafkopf") {
    if (setsRules()) set.append(toggle("Coach", coach() !== "off", on => {
      const v = on ? "hints" : "off";
      opts.coach = v; saveOpts(); advice = null; said = null;
      if (page.atTable) page.runner.table.act(cur => { cur.house = { ...(cur.house || {}), coach: v }; });
      draw();
    }));
    else set.append(line(`Coach: ${coach() === "off" ? "off" : "on"}, as the host set it for the table.`));
  }
  // the running total: shown with its reset, which only whoever deals (solo, or the table's host) can do
  const st = V?.state;
  if (schafkopf && st?.game === "schafkopf") {
    set.append(line(`Your total: ${sign(st.scores[me()])}, carried from game to game.`));
    if (page.host && st.scores.some(Boolean)) set.append(action("Reset the total", resetTotal));
  }
  const r = read(recordKey(), { played: 0, won: 0 });
  const rushBests = schafkopf ? bestsLine(rush.bests()) : "", about = part(body, "about");
  about.append(line(r.played ? `Won ${r.won} of ${r.played} games.` : "No games finished yet."), ...(rushBests ? [line(rushBests)] : []));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- wiring ----------
bindSwitcher($("appsBtn"), tileOf(opts.game));
/** The page wears its tile: Jass, Belote or Schafkopf, with that tile's logo; Learn is Schafkopf's course, the others' rules. */
function wearTile() {
  const t = tileNow();
  if (t === wore) return;
  wore = t;
  $("trName").textContent = TILES[t].name;
  document.title = TILES[t].name;
  document.querySelector(".tr-mark").innerHTML = APPS.find(a => a.id === t)?.logo || "";
  $("learnBtn").textContent = t === "schafkopf" ? "Learn" : "Rules";
}
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("learnBtn").addEventListener("click", () => (tileNow() === "schafkopf" ? course.open() : showRules()));
$("rulesClose").addEventListener("click", () => $("rulesDlg").close());
$("whyClose").addEventListener("click", () => $("whyDlg").close());
addEventListener("resize", () => fitTable());
document.addEventListener("fullscreenchange", () => fitTable());
wearTile();
window.__trumps = { page, get view() { return V; }, opts, laufende, course, rush };
if (!page.view.G && !page.atTable && !IN_FRAME && !new URLSearchParams(location.search).get("table")) newGame();
draw();

// ---------- the first visit ----------
// Schafkopf has its lessons; Jass and Belote are walked at the table.
const held = () => V.state.hands[V.seat]?.length ?? 0;
let heldThen = 0;
const playOne = { say: "On your turn tap a card to play it. The ones you may not play now are dimmed.", at: () => $("hand"), begin: () => { heldThen = held(); }, until: () => held() < heldThen, next: true, done: "Highest card takes the trick, and the trick's cards are your points." };
const WALKS = {
  jass: [
    { say: "Swiss *Jass*, the Schieber. Four players, nine cards each, and the player across from you is your partner: your points count together.", at: () => $("seatTop") },
    { say: "Someone first names trumps: a suit, *Obenabe* (no trumps, aces high) or *Undenufe* (no trumps, sixes high). Or they push the choice to their partner.", at: () => $("centre") },
    playOne,
    { say: "In trumps the *Under* is highest and worth 20, then the *nine*, 14. A trump may always be played, even when you could follow suit.", at: () => $("hand") },
    { say: "Your side's points and theirs. The last trick adds 5, all nine tricks 100.", at: () => $("info") },
  ],
  belote: [
    { say: "French *Belote*. Four players, eight cards each, and the player across from you is your partner: your points count together.", at: () => $("seatTop") },
    { say: "A card is turned up. Whoever takes it makes its suit trumps, and their side must then score more than the other.", at: () => $("centre") },
    playOne,
    { say: "In trumps the *jack* is highest and worth 20, then the *nine*, 14. If you can't follow suit you must trump, unless your partner is winning the trick.", at: () => $("hand") },
    { say: "Your side's points and theirs. The last trick adds 10; king and queen of trumps in one hand add 20.", at: () => $("info") },
  ],
};
const firstTile = tileNow();
greet(`trumps:${firstTile}`, {
  app: firstTile, ready: () => !!V?.G,
  ...(firstTile === "schafkopf" ? {
    lessons: course, blurb: "Bavaria's game: the Obers and Unters are always trumps, and your partner is a secret until their ace falls.",
    controls: [
      { say: "First each of you may call a game: tap one, or *Weiter* to pass. In a *Sauspiel* you call an ace, and whoever holds it is your partner.", at: () => $("controls") },
      { say: "Then tap a card to play it. The ones you may not play now are dimmed. The players need 61 of the 120 points.", at: () => $("hand") },
    ],
    spots: { Coach: () => button("Hint") },
  } : { steps: WALKS[firstTile] }),
});
