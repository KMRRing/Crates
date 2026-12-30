// Lading: a good's year of world trade, and which of four goods it is (lading-engine.js deals and scores). The map shades
// the top exporters warm and the top importers blue, each by its share, and draws the biggest shipments as arrows; beside it
// the world total and tonnage (not on Hard), the price a tonne and the top five each way. Eight goods a run, your own at your
// level or today's, the same for everyone. The map is Origin's flat one (origin-globe.js), Chart's land and borders.
import { PER_RUN, FULL, STEPS, SOURCE, ARCS, BY_ID, dealRun, guessIn, nextIn, decided, factsOf, money, pileQuestion } from "./lading-engine.js";
import { GOODS } from "./kb/trade.js";
import { draw as drawMap, placeOf, traderAt, framing, clampCam, zoomed, panned, Z_MAX } from "./lading-map.js";
import { fingers } from "./chart-engine.js";
import { calm } from "./motion.js";
import { flags } from "./menu-flags.js";
import * as pile from "./pile.js";
import { bindSwitcher, APPS } from "./apps.js";
import { part, action, line, todayPart, onPause } from "./menu.js";
import { sure } from "./sure.js";
import { today, arrivedForToday, dailyDue, IN_FRAME } from "./suite.js";
import { roundOver } from "./random.js";
import { ramp } from "./ramp.js";
import { greet } from "./welcome.js";
import { walk, walked } from "./walk.js";
import "./pwa.js";

const $ = id => document.getElementById(id);
const RUN = "lading:run", BEST = "lading:best", DAILY = "lading:daily";
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { if (IN_FRAME) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let S = read(RUN, null);
const save = () => write(RUN, S);
const round = () => S?.rounds[S.index];

// ---------- the map (lading-map.js): drag to look around, pinch, scroll or the buttons to zoom, ○ back to the world; a tap
// names a trader. A good's arrows draw themselves in, one after another, when it comes up (at once with motion calmed, and
// finished at once if the menu opens) ----------
let cam = { cx: 0, cy: 0, z: 1 }, drawQueued = false, tapped = null, tappedTimer = 0;
const size = () => { const r = $("map").getBoundingClientRect(); return [Math.max(1, r.width), Math.max(1, r.height)]; };
/** Back to where the good's map opens: the world, or the part of it its trade is in. */
const frame = () => { const R = round(); cam = R ? framing(BY_ID.get(R.id), ...size()) : clampCam(cam, ...size()); };
const ARROW_MS = 900, ARROW_GAP = 260;
let arrows = [], shownFor = null, growing = 0;
/** Starts a good's arrows drawing in (or shows them whole under calmed motion). */
function growArrows(key) {
  if (shownFor === key) return;
  shownFor = key;
  cancelAnimationFrame(growing);
  if (calm()) { arrows = Array(ARCS).fill(1); return; }
  arrows = Array(ARCS).fill(0);
  const t0 = performance.now();
  const step = now => {
    arrows = arrows.map((_, i) => { const f = Math.max(0, Math.min(1, (now - t0 - i * ARROW_GAP) / ARROW_MS)); return 1 - (1 - f) ** 3; });
    redraw();
    if (arrows.some(a => a < 1)) growing = requestAnimationFrame(step);
  };
  growing = requestAnimationFrame(step);
}
const finishArrows = () => { cancelAnimationFrame(growing); arrows = arrows.map(() => 1); redraw(); };
function redraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => {
    drawQueued = false;
    const canvas = $("map"), [w, h] = size(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = round();
    drawMap(ctx, w, h, cam, { g: R ? BY_ID.get(R.id) : null, arrows, tapped, css });
    $("zoomIn").disabled = cam.z >= Z_MAX - 1e-6;
    $("zoomOut").disabled = cam.z <= 1 + 1e-6;
  });
}
function zoomBy(factor, at) { const [w, h] = size(); cam = zoomed(cam, factor, at || [w / 2, h / 2], w, h); redraw(); }
function tap(x, y) {
  const R = round(), [w, h] = size(), name = traderAt($("map").getContext("2d"), w, h, cam, R && BY_ID.get(R.id), x, y);
  clearTimeout(tappedTimer);
  tapped = name ? { name, at: [x, y] } : null;
  if (tapped) tappedTimer = setTimeout(() => { tapped = null; redraw(); }, 3500);
  redraw();
}
function wireMap() {
  const canvas = $("map"), touch = fingers();
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) canvas.addEventListener(type, e => e.preventDefault(), { passive: false });
  canvas.addEventListener("pointerdown", e => { try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ } touch.down(e.pointerId, ...at(e), e.isPrimary); });
  canvas.addEventListener("pointermove", e => {
    const g = touch.move(e.pointerId, ...at(e));
    if (!g) return;
    const [w, h] = size();
    if (g.zoom) cam = zoomed(cam, g.zoom, g.about, w, h);
    cam = panned(cam, ...g.pan, w, h);
    if (tapped) tapped = null;
    redraw();
  });
  const up = e => { const t = touch.up(e.pointerId, e.type !== "pointerup")?.tap; if (t) tap(...t); };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", e => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, at(e)); }, { passive: false });
  $("zoomIn").addEventListener("click", () => zoomBy(1.6));
  $("zoomOut").addEventListener("click", () => zoomBy(1 / 1.6));
  $("frameBtn").addEventListener("click", () => { frame(); redraw(); });
  let sized = false;
  new ResizeObserver(() => { if (sized) cam = clampCam(cam, ...size()); else { frame(); sized = true; } redraw(); }).observe($("mapBox"));
  onPause(finishArrows, () => {});
}

// ---------- the run ----------
/** The goods the learning piles want back: Lading's own due ones, then what other games found you weak on. */
function dueGoods() {
  if (!pile.learning()) return [];
  const pool = GOODS.map(g => ({ key: g.id, about: g.about ? [g.about] : [] }));
  return pile.dealDue("lading", pool, pile.picks("lading").map(it => it.key), Math.ceil(PER_RUN / 2));
}
function newRun(daily) {
  const level = ramp("lading", STEPS, { start: "medium" }), seed = daily ? today() * 7919 + 5309 : Math.floor(Math.random() * 2 ** 31);
  S = { ...dealRun(seed, { level, daily, prefer: daily ? [] : dueGoods(), avoid: daily ? [] : [...pile.recent("lading")] }), day: daily ? today() : null };
  if (!daily) pile.dealt("lading", S.rounds.map(R => R.id));
  frame();
  save(); render();
}
function answer(id) {
  const R = round();
  if (!R || R.pick || IN_FRAME) return;
  guessIn(S, id);
  learn(R);
  if (decided(S)) count();
  save(); render();
}
/** The learning piles (pile.js): a good missed comes back as a question to Deck and to Lading's next runs; one got right that was
 *  on a pile moves up it. Today's run is everyone's and stays off them. */
function learn(R) {
  if (S.daily) return;
  if (R.right) pile.answer("lading", R.id, true);
  else pile.record("lading", R.id, pileQuestion(R), "miss");
}
/** The last good answered: the run's total is final, so it counts at once, for your best, today's and the level. */
function count() {
  if (S.daily) { const d = read(DAILY, {}), day = S.day ?? today(); if (!(d[day] >= S.total)) { d[day] = S.total; write(DAILY, d); } }
  else {
    if (S.total > read(BEST, 0)) write(BEST, S.total);
    if (S.total >= 0.75 * PER_RUN * FULL) ramp.won(S.rounds.every(R => R.right));
    else if (S.total < 0.4 * PER_RUN * FULL) ramp.lost();
  }
  roundOver("lading");
}
async function openToday() {
  if (S && !S.over && S.rounds.some(R => R.pick) && !(await sure("Start today's run? This one isn't finished."))) return;
  newRun(true);
}
function next() {
  nextIn(S); save();
  if (S.over) finish();
  else frame();
  render();
}

// ---------- drawing ----------
function render() {
  if (!S) { newRun(false); return; }
  const R = round(), g = BY_ID.get(R.id), done = !!R.pick;
  $("where").textContent = `Good ${S.index + 1} of ${S.rounds.length}${S.daily ? " · today's" : ""}`;
  $("score").innerHTML = `Score <b>${S.total}</b>`;
  $("source").textContent = SOURCE;
  $("facts").replaceChildren(...factsOf(g, R.level).map(f => el("span", "", f)));
  const rows = list => list.map(([name, share]) => {
    const li = el("li");
    const flag = placeOf(name)?.flag;
    li.append(el("span", "", `${flag ? `${flag} ` : ""}${name}`), el("span", "", `${share < 1 ? share.toFixed(1) : Math.round(share)}%`));
    return li;
  });
  $("exList").replaceChildren(...rows(g.ex));
  $("imList").replaceChildren(...rows(g.im));
  $("options").replaceChildren(...R.options.map(id => {
    const b = el("button", done ? (id === R.id ? "right" : id === R.pick ? "wrong" : "faded") : "", BY_ID.get(id).name);
    b.type = "button"; b.disabled = done;
    b.addEventListener("click", () => answer(id));
    return b;
  }));
  $("result").hidden = !done;
  if (done) {
    $("verdict").className = `ld-verdict${R.right ? " good" : ""}`;
    $("verdict").textContent = R.right ? `${g.name}: +${FULL}` : `It was ${g.name}`;
    if (R.level === "hard") $("facts").append(el("span", "", `${money(g.v)} a year`));     // the total Hard kept back
    $("nextBtn").textContent = S.index + 1 < S.rounds.length ? "Next good" : "Finish";
  }
  growArrows(`${S.day ?? ""}:${S.index}:${R.id}`);
  redraw();
  if (!done && S.index === 0) walkFirst();
}
function finish() {
  const body = $("doneBody"), right = S.rounds.filter(R => R.right).length;
  body.replaceChildren(el("p", "ld-sum", `${S.total} of ${PER_RUN * FULL}: ${right} of ${S.rounds.length} goods named.`),
    ...(dailyDue("lading") ? [action("Today's run", () => { $("doneDlg").close(); newRun(true); }, "primary")] : []),
    action("Another run", () => { $("doneDlg").close(); newRun(false); }, dailyDue("lading") ? "" : "primary"));
  $("doneDlg").showModal();
}

// the first good of a first visit: what each part says, then pick
function walkFirst() {
  walk("lading", "first", [
    { say: "A year of one good's world trade. This is what it was worth and what a tonne of it cost.", at: () => $("facts") },
    { say: "On the map, its exporters are warm and its importers blue, deeper for a bigger share; the arrows are the three biggest shipments, capital to capital. Tap a country to name it.", at: () => $("mapBox") },
    { say: "The top five each way, with their share of the world's trade.", at: () => document.querySelector(".ld-lists") },
    { say: "Which good is it? Pick one.", at: () => $("options"), until: () => !!round()?.pick, done: "Eight goods a run: the price a tonne is often the best clue." },
  ], { on: () => !!S && S.index === 0 });
}

// ---------- the menu ----------
function openMenu() {
  const body = $("menuBody");
  body.replaceChildren();
  part(body, "play").append(action("New run", () => { $("menuDlg").close(); newRun(false); }, "primary"));
  flags(body, { name: "Lading", game: "lading", learning: true });
  todayPart(body, { app: "lading", play: openToday, playing: !!S?.daily && !S.over });
  const best = read(BEST, 0), day = read(DAILY, {})[today()];
  part(body, "about").append(line(`${best ? `Best ${best}` : "No finished run yet"}${day != null ? `, today ${day}` : ""}`),
    line(`${GOODS.length} goods: what the world traded in 2024, from CEPII's BACI (the countries' own customs returns, reconciled)`));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- wiring ----------
ramp("lading", STEPS, { start: "medium" });                    // asked at once, so the menu has its Level row before a run is dealt
document.querySelector(".ld-mark").innerHTML = APPS.find(a => a.id === "lading").logo;
bindSwitcher($("appsBtn"), "lading");
wireMap();
$("nextBtn").addEventListener("click", next);
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("doneClose").addEventListener("click", () => $("doneDlg").close());
if (arrivedForToday() && !(S?.daily && S.day === today())) { if (S && !S.over) render(); setTimeout(openToday, 0); }
else if (!S || S.over) newRun(dailyDue("lading"));
else render();

// for tests and debugging
window.__lading = { get state() { return S; }, get cam() { return cam; }, answer, next, newRun };

// ---------- the first visit: its walk comes with the first round (above); then the settings ----------
greet("lading", { taught: () => walked("lading", "first"), replay: () => newRun(false) });
