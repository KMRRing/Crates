// Dispatch: a day of meetings with notable people, read once; then your notes of the day come back spoiled (a name swapped for
// another's, a place wrong, a line left blank) and you put them right from memory. The score is the share of slots right.
// The meetings are dispatch-bank.js's, the dealing, spoiling and marking dispatch-engine.js's, the chart that follows the day's
// journey dispatch-map.js's; this file keeps the run and the page.
import { continentOf, MEETINGS, LEVELS, LEVEL_IDS, SLOTS, SLOT_LABEL, meetingOf, textOf, dealDay, dailyDay, takeNotes, options, score } from "./dispatch-engine.js";
import { bindSwitcher, APPS } from "./apps.js";
import "./pwa.js";
import { part, action, line, todayPart, isPaused } from "./menu.js";
import { flags } from "./menu-flags.js";
import { regionOf } from "./region.js";
import * as pile from "./pile.js";
import { ramp } from "./ramp.js";
import { sure } from "./sure.js";
import { today, arrivedForToday, dailyDue, IN_FRAME } from "./suite.js";
import { roundOver } from "./random.js";
import { showPicture, pictureName } from "./pics.js";
import { PLACES } from "./dispatch-bank.js";
import { createChart, sealMark } from "./dispatch-map.js";
import { greet } from "./welcome.js";

const $ = id => document.getElementById(id);
const RUN = "dispatch:run", BEST = "dispatch:best", DAILY = "dispatch:daily";
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { if (IN_FRAME) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// ---------- the run ----------
// S: { v, level, daily, day, ids (the day's meetings), notes, phase: "read" | "notes" | "done", idx (the meeting being read), ms (on it), pct, fixed }
let S = read(RUN, null);
if (S && (S.v !== 1 || !Array.isArray(S.ids) || !S.ids.every(meetingOf))) S = null;
const save = () => write(RUN, S);
const startLevel = () => ramp("dispatch", LEVEL_IDS, { start: "easy" });
const limit = () => LEVELS[S.level].read * 1000;

function newRun(daily = false) {
  const level = daily ? "medium" : startLevel();
  const ids = daily ? dailyDay(today()) : dealDay(level, Math.random, { region: regionOf("dispatch"), prefer: dueMeetings() });
  S = { v: 1, level, daily, day: daily ? today() : null, ids, notes: takeNotes(ids, level), phase: "read", idx: 0, ms: 0, pct: 0, fixed: 0 };
  save(); render();
}

/** The meetings the learning mode would bring back in this day: its own due ones (pile.js), most overdue first. */
function dueMeetings() {
  if (!pile.learning()) return [];
  return pile.picks("dispatch").map(it => it.key).filter(id => meetingOf(id)).slice(0, 3);
}
/** The learning piles: a meeting with a slot wrong or blank at the end comes back as a question about its first such slot (to Deck
 *  and to Dispatch's next days); one with all three right that was on a pile moves up it. Today's day is the same for everyone and
 *  teaches nothing. */
function learn() {
  if (S.daily) return;
  const { marks } = score(S.ids, S.notes);
  S.ids.forEach((id, i) => {
    const x = meetingOf(id), miss = SLOTS.find(slot => !marks[i][slot]);
    const facts = [x.fact];                // the meeting as kb/ holds it: the same pile in the Deck and any game that asks it
    if (!miss) { pile.answer("dispatch", id, true, facts); return; }
    const same = MEETINGS.filter(y => y.id !== id && textOf(miss, y) !== textOf(miss, x));
    const near = [...same.filter(y => continentOf(y) === continentOf(x)), ...same.filter(y => continentOf(y) !== continentOf(x))];
    const pick = near.map((y, k) => [((k + id.length) * 7919) % 997 + (continentOf(y) === continentOf(x) ? 0 : 1000), textOf(miss, y)]).sort((a, b) => a[0] - b[0]);
    const others = [...new Set(pick.map(a => a[1]))].slice(0, 3);
    const prompt = miss === "who" ? `${x.place}, ${x.year}: ${x.what}` : miss === "where" ? `${x.who} ${x.what} (${x.year})` : `${x.who} in ${x.place}, ${x.year}`;
    pile.record("dispatch", id, { ask: `Dispatch · ${miss === "what" ? "what was said" : miss}`, prompt, options: [textOf(miss, x), ...others], right: [0], note: `${x.who} (${x.nat}), ${x.place}, ${x.year}: ${x.why}`,
      facts, about: [x.fact.split("~")[0]] }, "miss");
  });
}

/** A small flag beside a nationality, only where the people are the nation's own today (Danish, Dutch, ...): a Florentine or a Mughal under
 *  a modern flag would be an anachronism. The flags are spyglass-flags.js's (MIT, docs/licences-images-and-engines.md). No portraits of the
 *  people: a likeness is another's image, and the suite's rule is public-domain or our own (Korbi, 9 Nov 2026: "nationality flag somewhere is a good idea"). */
const NAT_FLAG = { Danish: "denmark", Portuguese: "portugal", German: "germany", Dutch: "netherlands", Spanish: "spain", Swedish: "sweden", French: "france", Italian: "italy",
  Moroccan: "morocco", Chinese: "china", Japanese: "japan", Korean: "south-korea", Ethiopian: "ethiopia", Filipino: "philippines" };
async function addFlag(host, nat) {
  const id = NAT_FLAG[nat];
  if (!id) return;
  const svg = (await import("./spyglass-flags.js")).FLAG_SVG[id];
  if (!svg || !host.isConnected) return;
  const f = el("span", "dp-flag"); f.setAttribute("role", "img"); f.setAttribute("aria-label", `Flag of ${id.replace("-", " ")}`); f.innerHTML = svg;
  host.prepend(f);
}

// ---------- the end ----------
function handIn() {
  if (!S || S.phase !== "notes") return;
  S.phase = "done";
  S.pct = score(S.ids, S.notes).pct;
  const best = read(BEST, {});
  if (!(best[S.level] >= S.pct)) { best[S.level] = S.pct; write(BEST, best); }
  if (S.daily) { const d = read(DAILY, {}); if (!(d[S.day] >= S.pct)) { d[S.day] = S.pct; write(DAILY, d); } }
  else { startLevel(); if (S.pct === 100) ramp.won(true); else if (S.pct >= 70) ramp.won(false); else ramp.lost(); }
  roundOver("dispatch");
  learn();
  save(); render();
  setTimeout(showDone, 250);
}
function showDone() {
  if (S?.phase !== "done") return;
  const s = score(S.ids, S.notes), best = read(BEST, {});
  $("doneTitle").textContent = `${s.right} of ${s.total}`;
  const facts = el("p", "dp-facts");
  facts.append(`${S.pct}% of the day's details, ${S.fixed ? `${S.fixed} ${S.fixed === 1 ? "change" : "changes"} made.` : "no changes made."}`);
  const recap = el("ol", "dp-recap");
  S.ids.map(meetingOf).forEach(x => { const li = el("li"); li.append(el("b", "", `${x.who} (${x.nat})`), ` ${x.what}${x.alt ? `, or: ${x.alt}` : ""} (${x.place}, ${x.year}). ${x.why}`); recap.append(li); });
  $("doneBody").replaceChildren(facts, el("p", "dp-best", `Best at ${S.level}: ${best[S.level] ?? "–"}%`), recap, action("Another day", () => { $("doneDlg").close(); newRun(false); }, "primary"));
  if (!$("doneDlg").open) $("doneDlg").showModal();
}

// ---------- drawing ----------
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
// the charts (dispatch-map.js): one that follows the meetings as they are read, flying from place to place, and one of the whole day
// once the notes are in; kept, not remade, so the first can fly on from where it was. None while the notes are written: the map
// would tell you where.
let readMap = null, dayMap = null;
const chartOf = kind => (kind === "read" ? (readMap ||= createChart(el("figure", "dp-chart"))) : (dayMap ||= createChart(el("figure", "dp-chart dp-chart-day"))));
const placesOf = ids => ids.map((id, k) => { const m = meetingOf(id), [lat, lon] = PLACES[m.place]; return { lat, lon, name: m.place, n: k + 1 }; });
function render() {
  if (!S) return;
  const stage = $("stage"), n = S.ids.length, level = `${S.level[0].toUpperCase()}${S.level.slice(1)}${S.daily ? " · today's" : ""}`;
  $("goBtn").hidden = false;
  if (S.phase === "read") {
    const x = meetingOf(S.ids[S.idx]);
    $("where").textContent = `${level} · meeting ${S.idx + 1} of ${n}`;
    const bar = el("div", "dp-time"), fill = el("i"); bar.append(fill); fill.id = "fill";
    const scene = el("article", "dp-scene");
    scene.append(el("p", "dp-place", `${x.place} · ${x.year}`), el("h2", "dp-who", x.who), el("p", "dp-nat", x.nat), el("p", "dp-said", `${x.what[0].toUpperCase()}${x.what.slice(1)}.`), el("p", "dp-why", x.why));
    addFlag(scene.querySelector(".dp-nat"), x.nat);
    const pic = el("figure", "dp-pic");
    pic.hidden = true;
    if (x.pic) scene.prepend(pic);
    // the portrait as a small icon by the name, when the picture above is a work (a map, a book) rather than the face already
    const face = el("figure", "dp-face");
    face.hidden = true;
    if (x.face && x.face !== x.pic) { scene.querySelector(".dp-who").before(face); showPicture(face, x.face, { width: 160, alt: x.who }); }
    const chart = chartOf("read");
    chart.el.setAttribute("aria-label", `${x.place} on the map${S.idx ? `, after ${S.ids.slice(0, S.idx).map(id => meetingOf(id).place).join(", ")}` : ""}`);
    stage.classList.add("reading");
    stage.replaceChildren(bar, chart.el, scene);
    chart.show(placesOf(S.ids.slice(0, S.idx + 1)), "read");
    if (x.pic) showPicture(pic, x.pic, { width: 500, caption: pictureName(x.pic), alt: x.pic });
    $("goBtn").textContent = S.idx + 1 < n ? "Next" : "To my notes";
    drawTime();
  } else {
    const done = S.phase === "done", s = score(S.ids, S.notes);
    $("where").textContent = done ? `${level} · ${s.right} of ${s.total} right` : `${level} · your notes`;
    $("clock").textContent = "";
    const nodes = [];
    stage.classList.remove("reading");
    if (done) { const day = chartOf("day"); day.el.setAttribute("aria-label", `The day on the map: ${S.ids.map(id => meetingOf(id).place).join(", ")}`); nodes.push(day.el); }
    if (!done) nodes.push(el("p", "dp-help", "Your notes were written in a hurry. Some details are wrong and some are blank: tap a detail to change it, then hand the notes in. A person can appear twice, and a fact may be worded another way from how you read it."));
    S.ids.forEach((id, i) => {
      const x = meetingOf(id), card = el("section", "dp-note");
      const wrongYear = done && s.marks[i].year === false, from = wrongYear ? meetingOf(s.marks[i].storyOf) : null;
      // handed in: the person the note was about, as the picture of them (while writing it would give the answer away)
      const head = el("div", "dp-head");
      if (done && x.face) { const f = el("figure", "dp-face"); f.hidden = true; head.append(f); showPicture(f, x.face, { width: 160, alt: x.who }); }
      const h3 = el("h3", wrongYear ? "dp-year-wrong" : "", wrongYear ? `${x.year}: this story is ${from.year}` : `${x.year}`);
      h3.prepend(sealMark(i + 1));
      head.prepend(h3);
      card.append(head);
      for (const slot of SLOTS) {
        const v = S.notes[i][slot], held = v ? meetingOf(v) : null, row = el("div", "dp-row"), b = el("button", "dp-slot", held ? textOf(slot, held) : "—");
        b.type = "button";
        if (!held) b.classList.add("blank");
        if (done) { b.disabled = true; b.classList.add(s.marks[i][slot] ? "right" : "wrong"); } else b.addEventListener("click", () => pick(i, slot));
        row.append(el("span", "", SLOT_LABEL[slot]), b);
        card.append(row);
        if (done && !s.marks[i][slot]) card.append(el("p", "dp-fix", textOf(slot, x)));
      }
      nodes.push(card);
    });
    stage.replaceChildren(...nodes);
    if (done) chartOf("day").show(placesOf(S.ids), "day");
    $("goBtn").textContent = done ? "Another day" : "Hand in";
  }
}
function drawTime() {
  const f = $("fill"); if (!f || S.phase !== "read") return;
  f.style.width = `${Math.min(100, 100 * S.ms / limit())}%`;
  $("clock").textContent = clock(Math.max(0, Math.ceil((limit() - S.ms) / 1000)));
}

// ---------- picking ----------
function pick(i, slot) {
  const list = options(S.ids, slot, S.level, (() => { let a = (S.ids.length * 131 + i * 17 + SLOTS.indexOf(slot)) >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })());
  $("pickTitle").textContent = `${SLOT_LABEL[slot]}, note ${i + 1}`;
  const body = $("pickBody"), set = v => { if (S.notes[i][slot] !== v) { S.notes[i][slot] = v; S.fixed++; save(); } $("pickDlg").close(); render(); };
  body.replaceChildren(...list.map(o => { const b = el("button", `btn${S.notes[i][slot] === o.id ? " primary" : ""}`, o.text); b.type = "button"; b.addEventListener("click", () => set(o.id)); return b; }),
    (() => { const b = el("button", "btn", "Leave blank"); b.type = "button"; b.addEventListener("click", () => set(null)); return b; })());
  $("pickDlg").showModal();
}

// ---------- time ----------
let last = performance.now(), shown = -1;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = now - last; last = now;
  if (!S || S.phase !== "read" || isPaused() || document.visibilityState !== "visible") return;
  S.ms += Math.min(dt, 250);
  if (S.ms >= limit()) { advance(); return; }
  drawTime();
  const s = Math.floor(S.ms / 1000); if (s !== shown) { shown = s; save(); }
}
function advance() {
  if (!S || S.phase !== "read") return;
  S.ms = 0;
  if (S.idx + 1 < S.ids.length) S.idx++; else S.phase = "notes";
  save(); render();
}

// ---------- the menu ----------
const started = () => !!S && S.phase !== "done" && (S.phase === "notes" || S.idx > 0);
function openMenu() {
  const body = $("menuBody");
  startLevel();                                    // the shared level row follows this game's ramp
  body.replaceChildren();
  part(body, "play").append(action("New day", async () => { $("menuDlg").close(); if (started() && !(await sure("Start a new day? This one isn't finished."))) return; newRun(false); }, "primary"));
  const got = read(DAILY, {})[today()];
  todayPart(body, {
    app: "dispatch", done: got != null, result: got != null ? `${got}%` : "",
    play: () => { $("menuDlg").close(); openToday(); }, playing: !!S?.daily && S.day === today() && S.phase !== "done", busy: started(),
  });
  flags(body, { name: "Dispatch", game: "dispatch", region: true, learning: true });   // both are for random days; today's is the same for everyone
  const best = read(BEST, {});
  part(body, "about").append(line(LEVEL_IDS.map(l => `${l[0].toUpperCase()}${l.slice(1)} ${LEVELS[l].n} meetings, ${LEVELS[l].read} s each${best[l] != null ? ` (best ${best[l]}%)` : ""}`).join("; ") + "."),
    line("Read each meeting once: who it was and their nationality, where, and what they said. Then your notes come back with some details wrong or blank, and a fact may be worded another way. Some people turn up twice in a day. Put the notes right from memory."));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}
async function openToday() {
  if (started() && !(S.daily && S.day === today()) && !(await sure("Start today's day? This one isn't finished."))) return;
  if (S?.daily && S.day === today() && S.phase !== "done") return;
  newRun(true);
}

// ---------- wiring ----------
document.querySelector(".dp-mark").innerHTML = APPS.find(a => a.id === "dispatch")?.logo || "";
bindSwitcher($("appsBtn"), "dispatch");
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("doneClose").addEventListener("click", () => $("doneDlg").close());
$("pickClose").addEventListener("click", () => $("pickDlg").close());
$("goBtn").addEventListener("click", () => { if (!S) return; if (S.phase === "read") advance(); else if (S.phase === "notes") handIn(); else newRun(false); });
requestAnimationFrame(tick);
if (arrivedForToday() && !(S?.daily && S.day === today())) setTimeout(() => newRun(true), 0);
else if (!S) newRun(dailyDue("dispatch"));
else { render(); if (S.phase === "done") showDone(); }

// for tests and debugging
window.__dispatch = { get state() { return S; }, newRun, advance, handIn };

// ---------- the first visit ----------
greet("dispatch", {
  ready: () => !!S && !!$("stage").childElementCount,
  again: () => { if (S?.phase === "done") newRun(); },
  steps: () => [
    { say: "A day of meetings with people from history. Remember who it was, where, and what they did: you'll need all three without the card.", hold: true, when: () => S.phase === "read", at: () => $("stage").querySelector(".dp-scene") },
    { say: "The bar is the time for all of them. *Next* when you have it.", hold: true, when: () => S.phase === "read", at: () => [$("stage").querySelector(".dp-time"), $("goBtn")], keep: () => $("stage").querySelector(".dp-scene") },
    { say: () => `${S.ids.length - S.idx - 1} more, then your notes.`, when: () => S.phase === "read", at: () => $("goBtn"), keep: () => $("stage").querySelector(".dp-scene"), until: () => S.phase !== "read" },
    { say: "These are your notes of the day, and some of it is wrong. Tap a name, a place or a line that isn't what you read, and put it right.", at: () => $("stage").querySelector(".dp-note") },
    { say: "Then *Hand in* the notes. Your score is the share that's right.", at: () => $("goBtn") },
  ],
});
