// Cartel: you against computer players, or friends round one table, each on their own phone, the computer in the
// seats nobody has. Rules and the referee are in cartel-engine.js, the players in cartel-ai.js, and the game as a few
// seats' game in cartel-rules.js, which seats.js runs solo or at a table (README, Seats). Your view is built the same
// way the computer players' is: a Mind follows the events as your seat sees them, so the table shows exactly what you
// could know, no more.
import { seen, mustHit, ROLES, ABILITIES, RULES, totalDice } from "./cartel-engine.js";
import { Mind, PERSONAS } from "./cartel-ai.js";
import { rules } from "./cartel-rules.js";
import { seatPage } from "./seats-ui.js";
import { bindSwitcher, APPS } from "./apps.js";
// the rules text names roles in spans, so ROLES (cartel-engine.js) is the one place a name is spelled
document.querySelectorAll("[data-role]").forEach(el => { el.textContent = ROLES[el.dataset.role]; });
import "./pwa.js";
import { part, choice, action, ticks } from "./menu.js";
import { sure } from "./sure.js";
import { seatRounds } from "./random.js";
import { ramp } from "./ramp.js";
import { noteStreak, IN_FRAME } from "./suite.js";
import { scale } from "./wide.js";
import { tableView } from "./table3d-view.js";
import { load3d } from "./loading.js";
import { greet } from "./welcome.js";

const $ = id => document.getElementById(id);
const STORE = "cartel:game", TABLE = "cartel:table", PACE = "cartel:pace", COUNTED = "cartel:counted";
// How the computer players' moves come: each shown for a while, or each held until you tap.
const PACES = {
  fast: { label: "Fast", ms: 700 },
  steady: { label: "Steady", ms: 1600 },
  tap: { label: "Tap to continue", ms: null },
};

let V = null;                 // the runner's view: { G, state, seat, seats, mode, toMove, over, code }
let g = null;                 // the game (the referee's truth), as the view has it
let ME = 0;                   // your seat (solo, 0); null while watching a table's game you'll sit down at next
let mind = null;              // what you know
let publicMind = null;        // what everyone knows (to show which of your dice the table has seen)
let followed = "";            // the game and seat the minds follow
let ui = null;                // your choices in progress
// Menu, View: the flat table (the page's own boxes) or the 3D one (cartel-3d.js: Guandan's cloth), which stands the same boxes on
// it and replaces only the drawing; the default is the suite's (mode3d.js), written only when the player picks
const view = tableView("cartel", ["flat", "Flat"]);
let T3 = null, T3loading = false;
const ghost = () => view.get() === "3d";     // 3D is wanted (the table is on the cloth once T3 has loaded)

const freshUi = () => ({ panel: null, reroll: new Set(), free: null, ask: { target: null, type: "count", f: 4, n: 15 }, claim: { ability: "bank", target: null, face: 4 }, hit: null, bid: null });
/** A seat's name: yours "You"; at a table, whoever sits there, else the computer's personality. */
const name = i => (i === ME ? "You" : V?.seats?.[i]?.name || g.players[i].name);
/** "You take" / "Quant takes". */
const verb = (i, base) => (i === ME ? base : base.endsWith("s") || base.endsWith("sh") ? `${base}es` : `${base}s`);
const myPlain = () => g.players[ME].dice.filter(d => d.kind === "plain").length;
const others = () => g.players.filter(p => !p.out && p.i !== ME);
const faceLabel = f => `${f}s`;
/** Whether a person sits in a seat (at a table), rather than the computer. */
const person = i => V?.mode === "table" && V.seats?.[i] && !V.seats[i].bot;

// ---------- games ----------
/** Three different opponents (personality ids) drawn at random for each game (Korbi, 4 November 2026: the menu is the
 *  minimum it needs to be; you no longer pick them). */
function chosenOpponents() {
  const ids = Object.keys(PERSONAS).sort(() => Math.random() - 0.5);
  return ids.slice(0, 3);
}
/** A new game with these opponents (at a table, the host's: the others' seats are theirs, the computer in the rest). */
function startGame(opponents = chosenOpponents()) {
  try { localStorage.setItem(TABLE, JSON.stringify(opponents)); } catch { /* private mode */ }
  for (const id of ["overDlg", "challengeDlg", "proofDlg"]) if ($(id).open) $(id).close();
  page.deal({ opponents }, 1 + opponents.length);
}

// a game kept before Cartel ran on seats.js, the referee's state alone: carried on as the runner keeps one (a finished
// one isn't, the next game starts fresh)
try {
  const old = JSON.parse(localStorage.getItem(STORE));
  if (old?.players && !old.state) {
    if (old.over) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify({ seq: 1, seed: old.seed, n: old.events.length, seats: old.players.length,
      options: { opponents: old.players.slice(1).map(p => p.persona) }, started: Date.now(),
      state: { ...old, players: old.players.map(p => ({ ...p, persona: p.persona || "quant" })) } }));
  }
} catch { /* nothing kept, or nothing readable */ }

// ---------- the pace of the computer's moves ----------
/** The pace of the computer's moves: steady. */
function pace() { return "steady"; }                         // fixed (it was a choice in the menu until 4 November 2026)
/** How long the computer's next move stays: the pace chosen; once you're out, the rest of the game plays itself quickly. */
const moveMs = st => (ME != null && st?.players?.[ME]?.out ? 120 : PACES[pace()].ms ?? 120);
// Tap to continue (solo): the computer's next move waits for a tap anywhere on the table, then comes at once
let tapped = false, movesSeen = -1;
const holding = () => !!V?.G && V.mode === "solo" && !V.over && pace() === "tap" && !tapped && V.toMove != null
  && !!V.seats[V.toMove]?.bot && !(ME != null && g?.players?.[ME]?.out);
function tapOn(e) {
  if (!holding() || e.target.closest("header, dialog")) return;
  tapped = true;
  renderControls();
  page.runner.kick();
}

// ---------- the table: solo, or with friends (seats.js) ----------
/** Each state the runner has: what you know brought up to date, the table drawn, your answer asked for when it's yours. */
function onView(v) {
  V = v;
  g = v.state;
  randomRounds(v);
  if (!v.G) {
    for (const id of ["seats", "centre", "mine", "notes"]) $(id).replaceChildren();
    $("controls").replaceChildren();
    if (v.mode === "solo") setTimeout(() => { if (page && !page.view.G) startGame(); }, 0);   // a first visit: a game at once
    else { const w = document.createElement("p"); w.className = "ct-waiting"; w.textContent = "Waiting for the host to deal"; $("controls").appendChild(w); }
    return;
  }
  ME = v.seat;
  if (v.G.n !== movesSeen) { movesSeen = v.G.n; tapped = false; }
  // what you know, followed event by event: afresh for a new game, or a seat changed (a friend took over a computer's)
  const key = `${v.code || "solo"}:${v.G.seq}:${v.G.started}:${ME}`;
  if (followed !== key) { followed = key; mind = new Mind(ME, g.players.length); publicMind = new Mind(null, g.players.length); ui = freshUi(); T3?.reset(); }
  mind.follow(g, e => seen(e, ME));
  publicMind.follow(g, e => ({ ...e, priv: undefined }));
  render();
  // your answer, when it's asked of you: a claim or block to challenge, a proven die to keep or put back
  const c = g.pending, mine = !v.over && ME != null && v.toMove === ME && c;
  if (mine && c.type === "proof") showProof(); else if ($("proofDlg").open) $("proofDlg").close();
  if (mine && c.type !== "proof") showChallenge(); else if ($("challengeDlg").open) $("challengeDlg").close();
}
// The computer players' level (Korbi, 8 Nov 2026: a game's computer players get all three levels): the shared row in the
// menu, Auto climbing after a game won alone and falling after one lost; at a table together it is the host's.
const levelNow = () => ramp("cartel", ["easy", "medium", "hard"], { start: "medium" });
/** A game over: the streak counted once (for the seat you played), and how it went. */
function onOver(v) {
  const key = `${v.code || "solo"}:${v.G.seq}:${v.G.started}`;
  if (v.seat != null && !IN_FRAME) {
    let counted = null;
    try { counted = localStorage.getItem(COUNTED); } catch { /* private mode */ }
    if (counted !== key) {
      try { localStorage.setItem(COUNTED, key); } catch { /* private mode */ }
      noteStreak("cartel", v.state.over.winner === v.seat);
      if (!page.atTable) { levelNow(); v.state.over.winner === v.seat ? ramp.won(true) : ramp.lost(); }
    }
  }
  showOver();
}

/** Your move or answer, through the referee on the table; a refusal shows as a message. */
async function play(move) {
  const why = await page.move(move);
  if (why) { toast(why); return; }
  ui = freshUi();
  render();
}

// ---------- rendering ----------
function render() {
  $("table").classList.toggle("ct3", !!T3);
  renderSeats();
  renderCentre();
  renderMine();
  renderControls();
  T3?.sync(snapshot());
}

// ---------- dice ----------
// Pips on a 3×3 grid; a die you can't see is a dark cup.
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
}
/** A die: { face (null = hidden), kind, how ("peek" = only you know), seen (everyone has seen it) }. */
function dieSvg({ face, kind, how, seen }, size) {
  const gold = kind === "gold";
  const svg = svgEl("svg", { viewBox: "0 0 24 24", width: size, height: size, class: "ct-die", role: "img" });
  svg.setAttribute("aria-label", face == null ? `hidden ${kind} die` : `${kind} ${face}${gold ? `, ${ROLES[face]}` : ""}${how === "peek" ? ", only you know" : ""}`);
  if (face == null) {
    svgEl("rect", { x: 1.2, y: 1.2, width: 21.6, height: 21.6, rx: 5, fill: "#1A0B0F", stroke: gold ? "#C9A23B" : "#6B4B52", "stroke-width": 1.6 }, svg);
    svgEl("text", { x: 12, y: 16.2, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: gold ? "#C9A23B" : "#8C6E75", "font-family": "Archivo, Arial, sans-serif" }, svg).textContent = "?";
    return svg;
  }
  svgEl("rect", { x: 1.2, y: 1.2, width: 21.6, height: 21.6, rx: 5, fill: gold ? "#EBC768" : "#F6EEE6", stroke: gold ? "#A47A17" : "#C9BBAA",
    "stroke-width": 1.6, ...(how === "peek" ? { "stroke-dasharray": "2.4 1.8" } : {}) }, svg);
  for (const [c, r] of PIPS[face]) svgEl("circle", { cx: 6 + 6 * c, cy: 6 + 6 * r, r: face === 1 ? 3 : 2.1, fill: face === 1 ? "#8E2C3B" : "#2A1015" }, svg);
  if (seen) svgEl("circle", { cx: 20.5, cy: 3.5, r: 3, fill: "#8E2C3B", stroke: "#F6EEE6", "stroke-width": 1.2 }, svg);
  return svg;
}
const byKind = list => [...list].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "gold" ? -1 : 1));

// ---------- what a role does (tap a gold die) ----------
const blockedBy = ability => (ABILITIES[ability].blockers || []).map(r => ROLES[r]).join(" or ");
function roleInfo(face) {
  const blocks = Object.entries(ABILITIES).filter(([, x]) => x.blockers?.includes(face)).map(([id]) => ({ steal: "steals", sanction: "fines" }[id] || id));
  return {
    1: [`Counts as any face in bids.`, `Free move, once a turn: reroll one of your dice in secret (say, one that landed face up).`],
    2: [`Take ${RULES.banker} dice from the bank. They land face up, for everyone to see.`],
    3: [`Steal ${RULES.steal} plain dice from a player.`, `${blockedBy("steal")} blocks it.`],
    4: [`The player you pick shows you all their dice; only you see them.`, `Works as a bluff too: they can't check whether you're a real ${ROLES[4]}.`],
    5: [`Blocks ${blocks.join(" and ")} aimed at you.`],
    6: [`Inquiry: the referee tells you how many dice on the table show a face. Only a real ${ROLES[6]} gets an answer.`,
      `Fine: pay ${RULES.sanction} dice and a player loses a gold die. ${blockedBy("sanction")} blocks it; the dice are spent either way.`],
  }[face];
}
function showRole(face, whose) {
  const head = $("roleHead");
  head.replaceChildren(dieSvg({ face, kind: "gold" }, 40));
  const t = document.createElement("div");
  const h = document.createElement("h2"), sub = document.createElement("p");
  h.id = "roleName";
  h.textContent = ROLES[face];
  sub.textContent = whose === ME ? "One of your gold dice" : whose != null ? `${name(whose)}'s gold die` : "A gold die";
  t.append(h, sub);
  head.appendChild(t);
  const lines = [...roleInfo(face), "Anyone can claim any role, true or not. If they're challenged, a gold die showing it proves them right."];
  $("roleBody").replaceChildren(...lines.map((line, k) => { const p = document.createElement("p"); p.textContent = line; if (k === lines.length - 1) p.className = "ct-note"; return p; }));
  $("roleDlg").showModal();
}

// ---------- the seats ----------
// Each seat keeps its player's whole last turn (their move and what came of it, their question with both answers
// when you're part of it, their bid or call) until their next turn starts, so a round played fast can still be read.
const ACTS = new Set(["pass", "take", "reroll", "hit", "claim", "ask", "bid", "call"]);
/**
 * The game's events cut into turns, oldest first: { p, events }. A turn runs from its player's first move to their
 * bid or call and what that cost; challenges, blocks and payments in between belong to it.
 */
function turnsOf(events) {
  const turns = [];
  let cur = null, closed = true;
  for (const e of events) {
    if (ACTS.has(e.t) && (closed || e.p !== cur.p)) { cur = { p: e.p, events: [] }; turns.push(cur); closed = false; }
    cur?.events.push(e);
    if (e.t === "bid" || e.t === "call") closed = true;
  }
  return turns;
}
/** A question in a few words: "how many 4s?", "any 6s?", "odd total?", "total 15+?". */
const shortQuestion = q => ({ count: `how many ${q.f}s?`, any: `any ${q.f}s?`, odd: "odd total?", atLeast: `total ${q.n}+?` }[q.type]);
const answerWord = a => (typeof a === "number" ? String(a) : a ? "yes" : "no");
/**
 * Both answers to a question you're part of: what the asker said about their hand and what the one asked said
 * about theirs (each learned the other's). Null when you're not part of it: those answers stay private.
 */
function bothAnswers(e) {
  if (e.p !== ME && e.target !== ME) return null;
  const aboutTarget = e.priv?.[e.p]?.answer, aboutAsker = e.priv?.[e.target]?.answer;
  if (aboutTarget == null || aboutAsker == null) return null;
  const who = i => (i === ME ? "you" : name(i));
  return `${who(e.p)} ${answerWord(aboutAsker)} · ${who(e.target)} ${answerWord(aboutTarget)}`;
}
// How much each kind of line matters when a turn has more than its seat can show: losses first, then the move and what
// came of it, then a question with its answers (they go together), then the bid (the middle of the table shows it too),
// and last an Envoy reroll.
const KEEP = { bad: 6, act: 5, answer: 4, ask: 4, bid: 3, free: 2 };
const MAX_LINES = 7;
/** Where the least telling of a turn's lines starts, by their kinds, and how many go with it: a question takes its
 * answers along, so neither is left without the other. */
function weakest(kinds) {
  const i = kinds.reduce((lo, k, j) => (KEEP[k] < KEEP[kinds[lo]] ? j : lo), 0);
  if (kinds[i] === "ask" && kinds[i + 1] === "answer") return [i, 2];
  if (kinds[i] === "answer" && kinds[i - 1] === "ask") return [i - 1, 2];
  return [i, 1];
}
/** A turn as at most seven short lines, { text, cls }, in the order things happened. */
function turnLines(turn) {
  const who = i => (i === ME ? "you" : name(i));
  const out = [];
  let move = null, fixer = false;                    // the move's line, which its outcome finishes; an Envoy reroll before it
  const finish = more => { if (move) move.text += more; };
  for (const raw of turn.events) {
    const e = seen(raw, ME);
    switch (e.t) {
      case "claim":
        if (e.free) { out.push(move = { text: `${ROLES[1]} reroll`, cls: "free" }); fixer = true; break; }
        // a claim aimed at a player names them; the others name the role
        out.push(move = { text: e.target != null ? `${{ steal: ROLES[3], audit: ROLES[4], sanction: "Fine" }[e.ability] || ROLES[e.role]} on ${who(e.target)}`
          : e.ability === "inquiry" ? "Inquiry" : ROLES[e.role], cls: "act" });
        break;
      case "take": out.push(move = { text: `Took a ${e.dice[0].face}`, cls: "act" }); break;
      case "reroll": out.push(move = { text: `Rerolled ${e.dice.length}`, cls: "act" }); break;
      case "pass": out.push(move = { text: "Passed", cls: "act" }); break;
      case "hit": out.push(move = { text: `Verhansung: ${who(e.target)}`, cls: "act" }); break;
      case "challenge": finish(e.held ? ": true" : ": a bluff, caught"); if (!e.held && move) move.cls = "bad"; break;
      case "kept": finish(", kept shown"); break;
      case "putBack": finish(", put back"); break;
      case "block": finish(`: blocked (${ROLES[e.role]})`); break;
      case "banker": finish(" +3"); break;
      case "trader": finish(e.none ? ": nothing" : `: stole ${e.lost.length}`); break;
      case "inquiry": finish(`: ${e.face}s${e.count != null ? ` = ${e.count}` : ""}`); break;
      case "ask": {
        const both = bothAnswers(raw);
        out.push({ text: `Asked ${who(e.target)}: ${shortQuestion(e.question)}`, cls: "ask" });
        if (both) out.push({ text: both, cls: "answer" });   // between two others, the answers are theirs: no line for them
        break;
      }
      case "bid": out.push({ text: `Bid ${e.q}×${faceLabel(e.f)}`, cls: "bid" }); break;
      case "call": out.push({ text: `Call ${e.bid.q}×${faceLabel(e.bid.f)}: ${e.held ? "held" : "bust"}`, cls: "bid" }); break;
      case "loseGold": if (e.p === turn.p) out.push({ text: `Lost a gold ${ROLES[e.die.face]}`, cls: "bad" }); break;
      case "out": if (e.p === turn.p) out.push({ text: "Out", cls: "bad" }); break;
    }
  }
  // an Envoy reroll that went through quietly rides on the move's line
  if (fixer && out[0]?.cls === "free" && out[0].text === `${ROLES[1]} reroll` && out[1]?.cls === "act") { out[1].text = `${ROLES[1]} · ${out[1].text}`; out.shift(); }
  while (out.length > MAX_LINES) out.splice(...weakest(out.map(ln => ln.cls)));
  return out;
}
/** Each player's latest turn, by seat. */
function lastTurns() {
  const last = {};
  for (const t of turnsOf(g.events)) last[t.p] = t;
  return last;
}
const shownLines = {};                                // per seat, the turn last drawn and how many lines it had
/** A seat's log of its player's last turn; lines that weren't there when the table was last drawn pop in. */
function turnLog(turn, p) {
  const box = document.createElement("div");
  box.className = "ct-log";
  if (!turn) return box;
  const lines = turnLines(turn), start = turn.events[0].n;
  const before = shownLines[p]?.start === start ? shownLines[p].count : 0;
  lines.forEach((ln, k) => {
    const row = document.createElement("div");
    row.className = `ct-log-line ${ln.cls}${k >= before ? " fresh" : ""}`;
    row.dataset.kind = ln.cls;
    row.textContent = row.title = ln.text;
    box.appendChild(row);
  });
  shownLines[p] = { start, count: lines.length };
  return box;
}

/** When the open panel wants a target, who's picked and how to pick: the seats on the table do the choosing. */
function targeting() {
  if (!g || g.over || g.turn !== ME || g.pending) return null;
  const first = others()[0]?.i;
  if (g.step === "act" && ui.panel === "claim" && ABILITIES[ui.claim.ability]?.target) return { picked: ui.claim.target ??= first, pick: i => { ui.claim.target = i; render(); } };
  if (g.step === "act" && ui.panel === "hit") return { picked: ui.hit ??= first, pick: i => { ui.hit = i; render(); } };
  if (g.step === "bid" && ui.panel === "ask") return { picked: ui.ask.target ??= first, pick: i => { ui.ask.target = i; render(); } };
  return null;
}
function renderSeats() {
  const aim = targeting(), turns = lastTurns();
  // the dice at every seat take two rows: as the biggest hand grows, all of them shrink to fit (the seats keep their height)
  const opponents = g.players.filter(p => p.i !== ME), most = Math.max(1, ...opponents.map(p => mind.known(p.i).length));
  const k = scale(), width = ($("seats").clientWidth || 340) / Math.max(1, opponents.length) - 14 * k, perRow = Math.ceil(most / 2);
  $("seats").style.setProperty("--seat-die", `${Math.max(13 * k, Math.min(18 * k, Math.floor((width - (perRow - 1) * 3 * k) / perRow)))}px`);
  $("seats").replaceChildren(...g.players.filter(p => p.i !== ME).map(p => {
    const seat = document.createElement("div");
    const canTarget = aim && !p.out;
    seat.dataset.seat = p.i;
    seat.className = `ct-seat${g.turn === p.i && !g.over ? " turn" : ""}${p.out ? " out" : ""}${canTarget ? " targetable" : ""}${canTarget && aim.picked === p.i ? " picked" : ""}`;
    if (canTarget) { seat.setAttribute("role", "button"); seat.addEventListener("click", () => aim.pick(p.i)); }
    const plaque = document.createElement("div");
    plaque.className = "ct-plaque";
    const b = document.createElement("b");
    b.textContent = p.out ? `${name(p.i)} · out` : name(p.i);
    plaque.title = person(p.i) ? "" : PERSONAS[p.persona]?.trait || "";
    plaque.appendChild(b);
    const dice = document.createElement("div");
    dice.className = "ct-dice";
    dice.append(...byKind(mind.known(p.i)).map(d => {
      const svg = dieSvg(d, 20);
      svg.style.width = svg.style.height = "var(--seat-die, 20px)";
      if (d.kind === "gold" && d.face != null) { svg.classList.add("ct-tappable"); svg.addEventListener("click", e => { e.stopPropagation(); showRole(d.face, p.i); }); }
      return svg;
    }));
    seat.append(plaque, dice, turnLog(turns[p.i], p.i));
    return seat;
  }));
  // a long line wraps onto two: rather than cut the last one off part-way, drop whole lines, least telling first, until it fits
  for (const box of $("seats").querySelectorAll(".ct-log"))
    while (box.scrollHeight > box.clientHeight + 1 && box.children.length > 1) {
      const [at, n] = weakest([...box.children].map(r => r.dataset.kind));
      for (let k = 0; k < n; k++) box.children[at].remove();
    }
}

// ---------- the middle of the table ----------
function renderCentre() {
  const box = $("centre"), b = g.bid;
  box.innerHTML = "";
  const marker = document.createElement("div");
  marker.className = `ct-marker${b ? "" : " open"}`;
  const by = document.createElement("small");
  // with no bid standing, the last call's verdict sits where the bid stood, until someone bids again
  const lastBidOrCall = [...g.events].reverse().find(e => e.t === "bid" || e.t === "call");
  if (b) {
    marker.append(`${b.q} ×`, dieSvg({ face: b.f, kind: "plain", id: "bid" }, 24));
    marker.dataset.state = "bid";
    by.textContent = `${b.by === ME ? "your bid" : `${name(b.by)}'s bid`} · ${totalDice(g)} dice`;
  } else if (lastBidOrCall?.t === "call") {
    const c = lastBidOrCall, loser = c.held ? c.p : c.bid.by;
    marker.classList.add(c.held ? "held" : "broke");
    marker.dataset.state = c.held ? "held" : "broke";
    marker.append(`${c.bid.q} × ${faceLabel(c.bid.f)} ${c.held ? "held" : "busted"}`);
    by.textContent = `${name(loser)} ${verb(loser, "pay")} · ${totalDice(g)} dice`;
  } else {
    marker.append("No bid yet");
    marker.dataset.state = "open";
    by.textContent = `${totalDice(g)} dice on the table`;
  }
  marker.appendChild(by);
  box.appendChild(marker);
  const lines = g.events.map(e => line(seen(e, ME))).filter(Boolean);
  if (lines.length) {
    const ticker = document.createElement("button");
    ticker.type = "button";
    ticker.className = "ct-ticker";
    ticker.textContent = lines[lines.length - 1];
    ticker.title = "Everything so far";
    ticker.addEventListener("click", () => { $("history").replaceChildren(...lines.map(t => { const x = document.createElement("li"); x.textContent = t; return x; })); $("historyDlg").showModal(); });
    box.appendChild(ticker);
  }
}

// ---------- you ----------
let shookAt = -1;
function renderMine() {
  const box = $("mine");
  if (ME == null) {
    box.className = "ct-mine";
    box.innerHTML = "";
    const p = document.createElement("p");
    p.className = "ct-mine-ask";
    p.textContent = "Watching: you sit down at the next game.";
    box.appendChild(p);
    $("notes").replaceChildren();
    return;
  }
  const me = g.players[ME];
  box.className = `ct-mine${g.turn === ME && !g.over ? " turn" : ""}`;
  box.innerHTML = "";
  const plaque = document.createElement("div");
  plaque.className = "ct-plaque";
  const b = document.createElement("b"), t = document.createElement("span");
  b.textContent = "You";
  const seenByAll = new Set(publicMind.known(ME).filter(d => d.face != null).map(d => d.id));
  t.textContent = me.out ? "out" : `${myPlain()} plain${seenByAll.size ? `, ${seenByAll.size} seen by everyone` : ""}`;
  plaque.append(b, t);
  // your last question, with both answers, stays with you until your next turn
  const myTurn = lastTurns()[ME], asked = myTurn?.events.find(e => e.t === "ask");
  const mine = document.createElement("p");
  mine.className = "ct-mine-ask";
  if (asked) mine.textContent = `You asked ${name(asked.target)}: ${shortQuestion(asked.question)} ${bothAnswers(asked) || ""}`.trim();
  // dice that just changed under you shake once
  const last = g.events[g.events.length - 1];
  const shaken = last && (last.t === "reroll" || last.t === "freeReroll") && last.p === ME && shookAt < last.n
    ? new Set([].concat(last.dice || last.die)) : new Set();
  if (shaken.size) shookAt = last.n;
  const fixing = ui.panel === "claim" && ui.claim.ability === "reroll", picking = ui.panel === "reroll" || fixing;
  // one row of dice, always: they shrink as your hand grows
  // (sizes in px on a phone, larger where the page is drawn larger)
  const k = scale(), count = me.dice.length, room = (box.clientWidth || 340) - 8 * k, gap = (count > 7 ? 4 : 7) * k;
  box.style.setProperty("--mine-gap", `${gap}px`);
  box.style.setProperty("--mine-die", `${Math.max(22 * k, Math.min(36 * k, Math.floor((room - (count - 1) * gap) / count)))}px`);
  const dice = document.createElement("div");
  dice.className = "ct-dice";
  dice.append(...byKind(me.dice).map(d => {
    const fig = document.createElement("figure");
    const svg = dieSvg({ face: d.face, kind: d.kind, seen: seenByAll.has(d.id), id: d.id }, 36);
    svg.style.width = svg.style.height = "var(--mine-die, 36px)";
    if (shaken.has(d.id)) svg.classList.add("shake");
    const chosen = fixing ? ui.free === d.id : ui.reroll.has(d.id);
    if (picking) { svg.classList.add("pickable"); if (chosen) svg.classList.add("picked"); }
    fig.appendChild(svg);
    if (d.kind === "gold") { const cap = document.createElement("figcaption"); cap.textContent = ROLES[d.face]; fig.appendChild(cap); }
    if (!picking && d.kind === "gold") { fig.classList.add("ct-tappable"); fig.addEventListener("click", e => { e.stopPropagation(); showRole(d.face, ME); }); }
    if (picking) fig.addEventListener("click", () => {
      if (fixing) ui.free = ui.free === d.id ? null : d.id;
      else if (ui.reroll.has(d.id)) ui.reroll.delete(d.id); else ui.reroll.add(d.id);
      render();
    });
    return fig;
  }));
  box.append(plaque, dice, mine);
  $("notes").replaceChildren(...mind.notes().map(nt => { const li = document.createElement("li"); li.textContent = `${nt.p == null ? "Table" : name(nt.p)}: ${nt.text}`; return li; }));
}

function line(e) {
  const n = name, x = e;
  switch (x.t) {
    case "start": return `${n(x.turn)} ${verb(x.turn, "start")}.`;
    case "pass": return `${n(x.p)} ${verb(x.p, "pass")}.`;
    case "take": return `${n(x.p)} ${verb(x.p, "take")} a die from the bank: a ${x.dice[0].face}.`;
    case "reroll": return `${n(x.p)} ${verb(x.p, "reroll")} ${x.dice.length} ${x.dice.length === 1 ? "die" : "dice"}.`;
    case "ask": return `${n(x.p)} ${verb(x.p, "ask")} ${x.target === ME ? "you" : n(x.target)}: ${questionText(x.question)}${x.answer != null ? ` ${answerText(x, x.answer)}` : ""}`;
    case "hit": return `${n(x.p)} ${verb(x.p, "put")} ${x.target === ME ? "you" : n(x.target)} under Verhansung.`;
    case "claim": return `${n(x.p)} ${verb(x.p, "claim")} ${ROLES[x.role]} to ${purpose(x)}.`;
    case "challenge": return x.held
      ? `${n(x.p)} ${verb(x.p, "challenge")}: true, a gold ${x.die.face}.`
      : `${n(x.p)} ${verb(x.p, "challenge")}: a bluff!`;
    case "allow": return `${n(x.p)} ${verb(x.p, "let")} it go.`;
    case "block": return `${n(x.p)} ${verb(x.p, "block")} the ${x.ability === "sanction" ? "fine" : "steal"} as ${ROLES[x.role]}.`;
    case "blocked": return `${n(x.p)} ${verb(x.p, "accept")} the block.`;
    case "banker": return `${n(x.p)} ${verb(x.p, "take")} ${x.dice.length} dice from the bank: ${x.dice.map(d => d.face).join(", ")}.`;
    case "trader": return x.none ? `${n(x.p)} ${verb(x.p, "get")} nothing.` : `${n(x.p)} ${verb(x.p, "steal")} ${x.lost.length} from ${x.target === ME ? "you" : n(x.target)}.`;
    case "audit": return `${n(x.p)} ${verb(x.p, "look")} at all of ${x.target === ME ? "your" : `${n(x.target)}'s`} dice${x.faces ? `: ${Object.values(x.faces).join(", ")}` : ""}.`;
    case "freeReroll": return `${n(x.p)} ${verb(x.p, "reroll")} a die.`;
    case "kept": return `${n(x.p)} ${verb(x.p, "keep")} the proven ${ROLES[x.role]} shown.`;
    case "putBack": return `${n(x.p)} ${verb(x.p, "put")} the proven ${ROLES[x.role]} back in the cup, rerolled unseen.`;
    case "inquiry": return x.unanswered
      ? `The referee doesn't answer: your gold dice don't show the ${ROLES[6]}.`
      : `${n(x.p)} ${verb(x.p, "ask")} the referee how many ${faceLabel(x.face)} are out${x.count != null ? `: ${x.count}` : ""}.`;
    case "sanction": return `${n(x.p)} ${verb(x.p, "fine")} ${x.target === ME ? "you" : n(x.target)}.`;
    case "bid": return `${n(x.p)} ${verb(x.p, "bid")} ${x.q} × ${faceLabel(x.f)}.`;
    case "call": return `${n(x.p)} ${verb(x.p, "call")} ${x.bid.q} × ${faceLabel(x.bid.f)}: ${x.held ? "it holds" : "it doesn't hold"}.`;
    case "loseGold": return `${n(x.p)} ${verb(x.p, "lose")} a gold die (${x.die.face}, ${ROLES[x.die.face]}).`;
    case "out": return `${n(x.p)} ${x.p === ME ? "are" : "is"} out.`;
    case "win": return x.p === ME ? "You win the table!" : `${n(x.p)} wins.`;
    default: return null;
  }
}
/** What a claim is for, in words: "steal from you", "fine Quant, paying 4". */
function purpose(e) {
  const t = e.target === ME ? "you" : e.target != null ? name(e.target) : "";
  return {
    bank: "take 3 dice from the bank", steal: `steal 2 dice from ${t}`, audit: `look at all of ${e.target === ME ? "your" : `${t}'s`} dice`,
    reroll: "reroll one of their dice (a free move)", inquiry: "count a face on the table", sanction: `fine ${t}, paying ${RULES.sanction} dice`,
  }[e.ability];
}
const questionText = q => ({ odd: "is the total odd?", atLeast: `is the total at least ${q.n}?`, any: `any ${faceLabel(q.f)}?`, count: `how many ${faceLabel(q.f)}?` }[q.type]);
/** An answer as you saw it: about them if you asked, about the asker if you were asked. */
function answerText(e, a) {
  const about = e.p === ME ? (e.target === ME ? "you" : name(e.target)) : name(e.p);
  const v = typeof a === "number" ? String(a) : a ? "yes" : "no";
  return `(${about}: ${v})`;
}

// ---------- your turn: the tray under the table ----------
// One card: a title, then on your move four equal action tiles and a panel for whatever the chosen move needs; on
// your bid, the bid itself with the question beside it. Built from equal-width grids, each panel ending in the
// button that commits it, and sized so the whole screen never needs to scroll.
const ICONS = {
  take: '<rect x="3" y="7" width="12" height="12" rx="3"/><path d="M19 3v7M15.5 6.5h7"/>',
  reroll: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
  claim: '<path d="M12 3.5l2.5 5.1 5.6.8-4 3.9.9 5.6L12 16.3 7 18.9l.9-5.6-4-3.9 5.6-.8z"/>',
  hit: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
};
/** Each claim in a few words, for the role cards (tap a gold die for the whole story). */
const POWER = { reroll: "Free: reroll a die", bank: "Take 3", steal: "Steal 2", audit: "See a hand", inquiry: "Count a face", sanction: `Pay ${RULES.sanction}: a gold die` };

/** Elements for the tray: el("div", "class", parent, text). */
function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  parent?.appendChild(n);
  return n;
}
function button(cls, parent, content, fn, pressed = null) {
  const b = el("button", cls, parent);
  b.type = "button";
  if (typeof content === "string") b.textContent = content; else b.append(...content);
  if (pressed != null) b.setAttribute("aria-pressed", String(pressed));
  b.addEventListener("click", fn);
  return b;
}
const icon = id => { const t = document.createElement("template"); t.innerHTML = `<svg class="ct-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`; return t.content.firstChild; };
/** A grid of columns: a number of equal ones, or a template. */
const grid = (parent, cols) => { const g2 = el("div", "ct-grid", parent); g2.style.gridTemplateColumns = typeof cols === "number" ? `repeat(${cols}, minmax(0, 1fr))` : cols; return g2; };
/** The faces to pick from, as dice in a grid. */
function faces(parent, from, picked, pick) {
  const row = grid(parent, 7 - from);
  for (let f = from; f <= 6; f++) {
    const b = button("ct-choice ct-face", row, [dieSvg({ face: f, kind: "plain" }, 24)], () => pick(f), picked === f);
    b.setAttribute("aria-label", `${f}s`);
  }
}
/** A − number + stepper. */
function stepper(parent, value, down, up, note) {
  const row = el("div", "ct-stepper", parent);
  button("ct-step-btn", row, "−", down).setAttribute("aria-label", "fewer");
  el("b", "ct-count", row, String(value));
  button("ct-step-btn", row, "+", up).setAttribute("aria-label", "more");
  if (note) el("span", "ct-note", row, note);
}
const go = (parent, text, fn, disabled = false, small = null) => {
  const b = button("ct-go", parent, small ? [document.createTextNode(text), el("small", null, null, small)] : text, fn);
  b.disabled = disabled;
  return b;
};
const toggle = id => { ui.panel = ui.panel === id ? null : id; render(); };

function renderControls() {
  const box = $("controls");
  box.innerHTML = "";
  if (!g || g.over) return;
  if (ME == null) { el("p", "ct-waiting", box, "Watching: you sit down at the next game."); return; }
  if (g.players[ME].out) { el("p", "ct-waiting", box, "You're out: the others play on."); return; }
  if (holding()) {
    el("p", "ct-waiting", box, "Tap anywhere for the next move");
    button("ct-go", box, "Next move", () => {});            // its click reaches the table's tap handler
    return;
  }
  if (g.turn !== ME || g.pending) {
    const c = g.pending;
    el("p", "ct-waiting", box, c?.type === "proof" ? `${name(c.claimant)} ${verb(c.claimant, "decide")} whether to keep the ${ROLES[c.role]} shown…`
      : c ? `${name(c.challenger)} ${verb(c.challenger, "decide")} whether to challenge…` : `${name(g.turn)} ${person(g.turn) ? "is to move" : "is thinking"}…`);
    return;
  }
  const tray = el("section", "ct-tray", box);
  const b = g.bid, forced = g.step === "act" && mustHit(g);
  if (g.step === "bid" || forced || !ui.panel) el("h3", "ct-tray-title", tray, g.step === "bid" ? (ui.panel === "ask" ? "Ask before you bid" : b ? "Your bid" : "Open the bidding") : forced ? "Your hand is full: Verhansung on someone" : "Your move");
  if (g.step === "act") {
    // no Pass: taking a die is always at least as good, and rerolling a face-up die covers the rest
    const tiles = grid(tray, "");                // (four across, or two by two in a tall column: cartel.css)
    tiles.classList.add("ct-actions");
    for (const [id, text] of [["take", "Take"], ["reroll", "Reroll"], ["claim", "Claim"], ["hit", "Verhan\u00ADsung"]]) {
      const t = button("ct-action", tiles, [icon(id), el("span", null, null, text)], () => {
        if (id === "take") play({ t: "act", action: { type: "take" } });
        else toggle(id);
      }, ui.panel === id);
      t.disabled = (forced && id !== "hit") || (id === "take" && myPlain() >= RULES.cap) || (id === "hit" && myPlain() < RULES.hit);
    }
    if (ui.panel === "claim") claimPanel(el("div", "ct-panel", tray));
    if (ui.panel === "reroll") rerollPanel(el("div", "ct-panel", tray));
    if (ui.panel === "hit") hitPanel(el("div", "ct-panel", tray));
    return;
  }
  if (ui.panel === "ask" && !g.askUsed) { askPanel(el("div", "ct-panel", tray)); return; }
  bidPanel(el("div", "ct-panel ct-panel-bid", tray));
}

function bidPanel(panel) {
  const b = g.bid;
  if (!ui.bid) {
    const mineOf = f => g.players[ME].dice.filter(d => d.face === f || d.face === 1).length;
    const best = [2, 3, 4, 5, 6].sort((x, y) => mineOf(y) - mineOf(x))[0];
    ui.bid = b ? { f: b.f, q: b.q + 1 } : { f: best, q: Math.max(1, Math.round(totalDice(g) / 3) - 2) };
  }
  const minFor = f => (!b ? 1 : f > b.f ? b.q : b.q + 1);
  if (ui.bid.q < minFor(ui.bid.f)) ui.bid.q = minFor(ui.bid.f);
  el("p", "ct-context", panel, b ? `${b.by === ME ? "Your" : `${name(b.by)}'s`} ${b.q} × ${faceLabel(b.f)} stands: raise it or call it.` : "Bid any number of any face.");
  faces(panel, 2, ui.bid.f, f => { ui.bid.f = f; if (ui.bid.q < minFor(f)) ui.bid.q = minFor(f); render(); });
  const mine = g.players[ME].dice.filter(d => d.face === ui.bid.f || d.face === 1).length;
  stepper(panel, ui.bid.q, () => { if (ui.bid.q > minFor(ui.bid.f)) { ui.bid.q--; render(); } }, () => { if (ui.bid.q < totalDice(g)) { ui.bid.q++; render(); } },
    `You hold ${mine}, 1s included`);
  // the free question sits beside the bid: once a turn, after your move
  const row = grid(panel, g.askUsed ? "repeat(2, minmax(0, 1fr))" : "minmax(0, .7fr) repeat(2, minmax(0, 1fr))");
  if (!g.askUsed) button("ct-go ct-go-quiet", row, "Ask", () => { ui.panel = "ask"; render(); }).title = "One free question, about one player's whole hand";
  const call = button("ct-go ct-go-quiet", row, b ? `Call ${b.q} × ${faceLabel(b.f)}` : "Call", () => play({ t: "bid", call: true }));
  call.disabled = !b;
  go(row, `Bid ${ui.bid.q} × ${faceLabel(ui.bid.f)}`, () => play({ t: "bid", q: ui.bid.q, f: ui.bid.f }));
}

/**
 * Claims, three to a row: the Envoy's free reroll (before your move) and the five powers. A role's name is green
 * when one of your gold dice shows it, red when claiming it would be a bluff.
 */
function claimPanel(panel) {
  const c = ui.claim, mine = g.players[ME].dice.filter(d => d.kind === "gold").map(d => d.face);
  if (c.ability === "reroll" && g.freeUsed) c.ability = "bank";
  const roles = grid(panel, 3);
  for (const [id, x] of Object.entries(ABILITIES).sort((a, b) => a[1].role - b[1].role)) {
    const held = mine.includes(x.role), used = id === "reroll" && g.freeUsed;
    const card = button(`ct-role${x.free ? " free" : ""}`, roles, [dieSvg({ face: x.role, kind: "gold" }, 22), (() => {
      const t = el("span", "ct-role-text");
      el("b", held ? "held" : "bluff", t, ROLES[x.role]);
      el("span", null, t, used ? "Used this turn" : id === "inquiry" && !held ? "No answer if bluffed" : POWER[id]);
      return t;
    })()], () => { c.ability = id; ui.free = null; render(); }, c.ability === id);
    card.setAttribute("aria-label", `${ROLES[x.role]}: ${POWER[id]}. ${held ? "You hold it." : "A bluff: you don't hold it."}`);
    if (used || (x.cost && myPlain() < x.cost)) card.disabled = true;
  }
  const x = ABILITIES[c.ability];
  if (c.ability === "reroll") {
    // the card just picked already says what the Envoy does; the button only claims it, like every other claim
    go(panel, ui.free != null ? `Claim ${ROLES[x.role]}` : "Tap one of your dice", () => play({ t: "free", die: ui.free }), ui.free == null);
    return;
  }
  const claim = () => play({ t: "act", action: { type: "claim", ability: c.ability, ...(x.target ? { target: c.target } : {}), picks: myPicks(c) } });
  if (c.ability === "inquiry") {
    // the face to count and the claim share one row, so the inquiry is no taller than any other claim
    const row = grid(panel, "repeat(5, minmax(0, 1fr)) minmax(0, 1.9fr)");
    for (let f = 2; f <= 6; f++) button("ct-choice ct-face", row, [dieSvg({ face: f, kind: "plain" }, 22)], () => { c.face = f; render(); }, c.face === f).setAttribute("aria-label", `count ${f}s`);
    go(row, `Count ${c.face}s`, claim);
    return;
  }
  if (x.target) c.target ??= others()[0]?.i;
  const small = x.blockers ? `${x.blockers.map(r => ROLES[r]).join(" or ")} can block it${c.ability === "sanction" ? `; the ${RULES.sanction} dice are spent either way` : ""}` : null;
  go(panel, `Claim ${ROLES[x.role]}${x.target ? ` against ${name(c.target)}` : ""}`, claim, !!(x.cost && myPlain() < x.cost), small);
}

function askPanel(panel) {
  const a = ui.ask;
  a.target ??= others()[0]?.i;
  const kinds = grid(panel, 2);
  for (const [type, text] of [["count", "How many …?"], ["any", "Any …?"], ["odd", "Odd total?"], ["atLeast", "Total at least …?"]]) button("ct-choice", kinds, text, () => { a.type = type; render(); }, a.type === type);
  if (a.type === "count" || a.type === "any") faces(panel, 1, a.f, f => { a.f = f; render(); });
  if (a.type === "atLeast") stepper(panel, a.n, () => { a.n = Math.max(2, a.n - 1); render(); }, () => { a.n = Math.min(60, a.n + 1); render(); });
  const row = grid(panel, "minmax(0, .45fr) minmax(0, 1fr)");
  button("ct-go ct-go-quiet", row, "Back", () => { ui.panel = null; render(); });
  go(row, `Ask ${name(a.target)}: ${questionText(a)}`, () => play({ t: "ask", target: a.target, question: { type: a.type, f: a.f, n: a.n } }));
}

function rerollPanel(panel) {
  el("p", "ct-note", panel, "Tap the dice to reroll, secretly. Rerolling a gold die changes your role.");
  const n = ui.reroll.size;
  go(panel, n ? `Reroll ${n} ${n === 1 ? "die" : "dice"}` : "Tap your dice", () => play({ t: "act", action: { type: "reroll", dice: [...ui.reroll] } }), !n);
}

function hitPanel(panel) {
  ui.hit ??= others()[0]?.i;
  el("p", "ct-note", panel, `Verhansung, the League's expulsion of a town: pay ${RULES.hit} dice and they lose a gold die. Tap a player on the table to choose.`);
  go(panel, `Verhansung: ${name(ui.hit)}`, () => play({ t: "act", action: { type: "hit", target: ui.hit } }));
}

/** Your picks for an ability: which face an inquiry counts. (A steal takes dice you can't see, at random.) */
function myPicks(c) {
  return c.ability === "inquiry" ? { face: c.face } : {};
}

// ---------- claims and blocks you answer ----------
function showChallenge() {
  const c = g.pending, theirs = mind.known(c.claimant).filter(d => d.kind === "gold");
  const known = theirs.filter(d => d.face != null).map(d => d.face);
  const knowText = known.length ? `You know ${known.length === theirs.length ? "their gold dice" : "one of their gold dice"}: ${known.join(", ")}.` : "You haven't seen their gold dice.";
  const blockBtns = $("blockBtns");
  blockBtns.replaceChildren();
  if (c.type === "block") {
    const what = c.base.ability === "sanction" ? "fine" : "steal";
    $("challengeText").textContent = `${name(c.claimant)} ${verb(c.claimant, "block")} your ${what}, claiming ${ROLES[c.role]}.`;
    $("challengeKnow").textContent = knowText;
    $("allowBtn").textContent = "Accept the block";
    stakes($("challengeBtn"), "Challenge the block");
  } else {
    const x = ABILITIES[c.ability], blockers = c.target === ME ? x.blockers || [] : [];
    $("challengeText").textContent = `${name(c.claimant)} ${verb(c.claimant, "claim")} ${ROLES[x.role]} to ${purpose(c)}.`;
    $("challengeKnow").textContent = knowText;
    // what each answer costs is on its button, not in a paragraph of rules (Korbi, 10 Nov 2026, the UI audit)
    $("allowBtn").innerHTML = c.ability === "sanction" && c.target === ME ? "Let it go<small>you lose a gold die</small>" : "Let it go";
    stakes($("challengeBtn"), "Challenge");
    if (blockers.length) {
      const mine = g.players[ME].dice.filter(d => d.kind === "gold").map(d => d.face);
      for (const role of blockers) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ct-go ct-go-quiet";
        b.textContent = `Block as ${ROLES[role]}${mine.includes(role) ? "" : " (bluff)"}`;
        b.addEventListener("click", () => answer({ block: role }));
        blockBtns.appendChild(b);
      }
    }
  }
  if (!$("challengeDlg").open) $("challengeDlg").showModal();
}
/** Your claim (or block) was proven: keep the gold die shown, or put it back in the cup. */
function showProof() {
  const c = g.pending, role = ROLES[c.role];
  $("proofText").textContent = `Your ${role} is proven.`;
  $("proofKnow").textContent = `Keep it shown and nobody will challenge your ${role} while it stays; but everyone knows one of your gold dice. ` +
    `Put it back and it's rerolled unseen: your gold dice are hidden again, and it may come up as another role.`;
  if (!$("proofDlg").open) $("proofDlg").showModal();
}
function answerProof(keep) {
  $("proofDlg").close();
  play({ t: "proof", keep });
}
/** What losing a challenge costs, in words: "pay 3 dice (a gold die if short)". */
function stakeText(verbForm, challenger = false) {
  if (RULES.goldStakes) return `lose a gold die`;
  return `${verbForm} ${challenger ? RULES.challengeStake : RULES.bluffStake} dice`;      // (a gold die if short: the rules say so)
}
/** A challenge button with its stakes under its name: what a bluff costs them, what the truth costs you. */
function stakes(btn, word) {
  btn.replaceChildren(word, Object.assign(document.createElement("small"), { textContent: RULES.goldStakes || RULES.bluffStake === RULES.challengeStake ? `bluff: they ${stakeText("pay")} · true: you do` : `bluff: they ${stakeText("pay")} · true: you ${stakeText("pay", true)}` }));
}

function answer(decision) {
  $("challengeDlg").close();
  play(g.pending?.type === "block" ? { t: "block", challenge: decision === true } : { t: "answer", decision });
}

// ---------- the end ----------
function showOver() {
  const w = g.over.winner;
  $("overTitle").textContent = w === ME ? "You win the table" : `${name(w)} wins`;
  const order = g.events.filter(e => e.t === "out").map(e => name(e.p));
  $("overText").textContent = `Out, in order: ${order.join(", ")}. ${g.moves} turns.`;
  if (!$("overDlg").open) $("overDlg").showModal();
}

// ---------- menu ----------
// the menu: Play (a new game, its opponents drawn; Invite players, or the table's line)
function openMenu() {
  levelNow();   // the ramp read before the shared level row is made
  const body = $("menuBody");
  body.replaceChildren();
  const top = part(body, "play");
  if (page.host) top.append(action("New game", async () => {
    if (g && !g.over && g.moves > 2 && !(await sure("Start a new game? This one isn't finished."))) return;
    startGame();
  }, "primary"));
  page.menu(top);
  part(body, "settings").append(view.choice(() => { if (g && mind) render(); use3D(); }));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- the 3D table ----------
/** Where each new die came from and each gone one went, read off the events (an id the scene has not seen takes its flight from here). */
function movesOf() {
  const from = {}, to = {}, at = i => (i === ME ? "me" : i);
  for (const e of g.events) {
    if (e.t === "take" || e.t === "banker" || e.t === "receive") for (const d of e.dice || []) from[d.id] = "bank";
    else if (e.t === "trader") { for (const d of e.dice || []) from[d.id] = at(e.target); for (const id of e.lost || []) to[id] = at(e.p); }
    else if (e.t === "pay") for (const d of e.dice || []) to[d.id] = "bank";
    else if (e.t === "loseGold" && e.die) to[e.die.id] = "bank";
  }
  return { from, to };
}
/** The table as the page has laid it out, for the scene: every box's rectangle from the stage's top left, and what each says. */
function snapshot() {
  return { n: g.players.length, me: ME ?? 0, seats: [...$("seats").children], centre: $("centre"), mine: $("mine"), scale: scale(), die: $("seats").style.getPropertyValue("--seat-die") };
}
/** Starts or stops the 3D table to match the View choice (cartel-3d.js loads only when it's wanted; where there's no WebGL the flat table stays and says why). */
async function use3D() {
  if (ghost() && !T3 && !T3loading) {
    T3loading = true;
    try {
      const m = await load3d(import("./cartel-3d.js"));
      if (ghost() && !T3) {
        T3 = m.createCartel3d($("stage"), { onLost: () => { view.fail(); toast("The 3D table lost its graphics: drawing the flat table"); use3D(); } });
        if (g && mind) render();
      }
    } catch (err) {
      console.warn("Cartel: no 3D here, so the table is drawn flat.", err);
      view.fail();
      if (!IN_FRAME) toast("3D isn't available on this device: the table stays flat");
      if (g && mind) render();
    }
    T3loading = false;
  } else if (!ghost() && T3) {
    T3.dispose();
    T3 = null;
    if (g && mind) render();
  }
}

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
bindSwitcher($("appsBtn"), "cartel");
document.querySelector(".ct-mark").innerHTML = APPS.find(a => a.id === "cartel").logo;
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("helpBtn").addEventListener("click", () => $("helpDlg").showModal());
$("roleClose").addEventListener("click", () => $("roleDlg").close());
$("roleDlg").addEventListener("click", e => { if (e.target === $("roleDlg")) $("roleDlg").close(); });   // tap outside closes
$("helpClose").addEventListener("click", () => $("helpDlg").close());
$("historyClose").addEventListener("click", () => $("historyDlg").close());
$("overClose").addEventListener("click", () => $("overDlg").close());
$("overNew").addEventListener("click", () => { $("overDlg").close(); startGame(); });
$("challengeBtn").addEventListener("click", () => answer(true));
$("keepBtn").addEventListener("click", () => answerProof(true));
$("putBackBtn").addEventListener("click", () => answerProof(false));
$("proofDlg").addEventListener("cancel", e => e.preventDefault());   // a choice has to be made: Escape doesn't skip it
$("allowBtn").addEventListener("click", () => answer(false));
$("challengeDlg").addEventListener("cancel", e => e.preventDefault());   // a claim against you needs an answer
$("app").addEventListener("click", tapOn);
// the dice are sized to their seats in script: turning the screen (or the page drawn larger) sizes them again
let refit = 0;
addEventListener("resize", () => { cancelAnimationFrame(refit); refit = requestAnimationFrame(() => { if (g && mind) render(); }); });

// the game itself, last: its first view is drawn as it's made, with everything above in place
const randomRounds = seatRounds("cartel");   // random mode's round: a game
const page = seatPage({
  rules, id: "cartel", app: 1, pace: moveMs, toast, level: () => levelNow(),
  botName: (s, G) => PERSONAS[G?.state?.players?.[s]?.persona]?.name || "Quant",
  onView, onOver, hold: holding, newGame: () => startGame(),
});
use3D();
window.__cartel = { snapshot, get t3() { return T3; }, get game() { return g; }, get mind() { return mind; }, get view() { return V; }, page };

// ---------- the first visit ----------
const mineNow = () => !!g && !g.over && ME != null && g.turn === ME && !g.pending;
/** Your gold dice or your plain ones, where they lie: on the 3D cloth, or on the flat table. */
const diceOf = gold => { const f = [...(document.querySelector(".ct3-mine") || $("mine")).querySelectorAll("figure")]; return f.length ? f.filter(x => !!x.querySelector("figcaption")?.textContent.trim() === gold) : $("mine"); };
const tile = text => [...document.querySelectorAll("#controls .ct-action")].find(b => b.textContent.replace(/\u00AD/g, "").startsWith(text));
greet("cartel", {
  hold: true,
  ready: () => !!g && !g.over && ME != null && $("mine").childElementCount > 0 && !T3loading,
  again: () => { if (!g || g.over) startGame(); },
  steps: () => {
    const roles = g.players[ME].dice.filter(d => d.kind === "gold").map(d => ROLES[d.face]);
    return [
      { hold: true, say: `Everyone hides five dice. The two *gold* ones are your lives: lose both and you're out. Their faces are roles, too: yours are the *${roles.join("* and the *")}*.`, at: () => diceOf(true) },
      { hold: true, say: "The plain dice are money, and every die counts in the bidding. The last player with a gold die wins.", at: () => diceOf(false) },
    ];
  },
  moments: [
    { id: "turn", when: () => mineNow() && g.step === "act" && !ui.panel && !mustHit(g), steps: [
      { say: "Your turn has two halves. First, one move: *Take* a die from the bank, or *Reroll* any of yours, unseen.", at: () => [tile("Take"), tile("Reroll")] },
      { say: "Or *Claim* a role to use its power: steal, look at a hand, take 3 dice. You can claim one you don't have, but if a player challenges and you were bluffing, you pay them 3 dice.", at: () => tile("Claim") },
      { say: "*Verhansung* was the League's expulsion of a town: pay 7 dice and a player loses a gold one. Now make your move.", at: () => $("controls").querySelector(".ct-actions"), keep: () => $("mine"), until: () => !mineNow() || g.step !== "act" },
      { say: "Then you bid: how many dice on the whole table show this face. 1s count as any face. Each bid has to be higher than the last.", at: () => $("controls").querySelector(".ct-panel-bid"), when: () => mineNow() && g.step === "bid" },
      { say: "Don't believe the bid before you? *Call* it: whoever is wrong pays 3 dice. *Ask* is one free question about a player's hand. Now bid.", at: () => $("controls").querySelector(".ct-panel-bid"), when: () => mineNow() && g.step === "bid", until: () => !mineNow() || g.step !== "bid" },
    ] },
    { id: "claim", late: true, when: () => $("challengeDlg").open, steps: () => [
      { say: "They may not have the role they claim. *Challenge*, and whoever is wrong pays the other 3 dice. *Let it go*, and it happens.", at: () => [$("allowBtn"), $("challengeBtn")], keep: () => [$("challengeText"), $("challengeKnow")], until: () => !$("challengeDlg").open },
    ] },
  ],
});
