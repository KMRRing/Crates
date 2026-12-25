// Lading: a good's year of world trade, and which of four goods it is (lading-engine.js deals and scores). The map shades
// the top exporters warm and the top importers blue, each by its share, and draws the biggest shipments as arrows; beside it
// the world total and tonnage (not on Hard), the price a tonne and the top five each way. Eight goods a run, your own at your
// level or today's, the same for everyone. The map is Origin's flat one (origin-globe.js), Chart's land and borders.
import { PER_RUN, FULL, STEPS, SOURCE, ARCS, BY_ID, dealRun, guessIn, nextIn, decided, factsOf, money, pileQuestion } from "./lading-engine.js";
import { GOODS } from "./kb/trade.js";
import { drawFlat, flatFor } from "./origin-globe.js";
import { COUNTRIES } from "./chart-countries.js";
import { greatCircle } from "./chart-globe.js";
import { fingers, clampView, viewWindow, worldView, merc } from "./chart-engine.js";
import { flags } from "./menu-flags.js";
import * as pile from "./pile.js";
import { bindSwitcher, APPS } from "./apps.js";
import { part, action, line, todayPart } from "./menu.js";
import { sure } from "./sure.js";
import { today, arrivedForToday, dailyDue, IN_FRAME } from "./suite.js";
import { roundOver } from "./random.js";
import { ramp } from "./ramp.js";
import { walk } from "./walk.js";
import "./pwa.js";

const $ = id => document.getElementById(id);
const RUN = "lading:run", BEST = "lading:best", DAILY = "lading:daily";
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { if (IN_FRAME) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
/** A #rrggbb colour as [r, g, b] (the map's shades are mixed here: a canvas reads no color-mix()). */
const rgb = hex => { const h = hex.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); };

// the countries by the name the trade figures use: the map's own, and the few hubs it has no outline for, as dots
const LAND = new Map(COUNTRIES.map(c => [c.name, { id: c.about || c.id, lon: c.lon, lat: c.lat, flag: c.flag || "" }]));
const HUBS = { "Hong Kong": [114.17, 22.32, "🇭🇰"], Singapore: [103.82, 1.35, "🇸🇬"], "Marshall Islands": [171.2, 7.1, "🇲🇭"], "Cayman Islands": [-81.25, 19.3, "🇰🇾"],
  Malta: [14.4, 35.9, "🇲🇹"], Bahrain: [50.55, 26.07, "🇧🇭"], Macau: [113.55, 22.2, "🇲🇴"], "French Polynesia": [-149.4, -17.65, "🇵🇫"], Maldives: [73.2, 3.2, "🇲🇻"],
  Bermuda: [-64.8, 32.3, "🇧🇲"], "New Caledonia": [165.5, -21.3, "🇳🇨"], Comoros: [43.3, -11.7, "🇰🇲"], Greenland: [-40, 72, "🇬🇱"], Mauritius: [57.55, -20.3, "🇲🇺"],
  "British Virgin Islands": [-64.62, 18.43, "🇻🇬"] };
const place = name => LAND.get(name) || (HUBS[name] && { id: null, lon: HUBS[name][0], lat: HUBS[name][1], flag: HUBS[name][2] }) || null;

let S = read(RUN, null);
const save = () => write(RUN, S);
const round = () => S?.rounds[S.index];

// ---------- the map ----------
let view = worldView(), drawQueued = false;
const size = () => { const r = $("map").getBoundingClientRect(); return [Math.max(1, r.width), Math.max(1, r.height)]; };
const whole = () => { const [w, h] = size(); view = clampView({ ...worldView(), my: 0.25 }, w, h); };    // the world, a little north of the equator
/** Who is shaded how: each of the top eight exporters warm and importers blue, strong for a big share; a country in both lists
 *  takes the side it has more of. */
function roles(g) {
  const out = new Map(), top = Math.max(g.ex[0]?.[1] || 1, g.im[0]?.[1] || 1);
  const put = (list, side) => list.forEach(([name, share]) => {
    const was = out.get(name);
    if (!was || was.share < share) out.set(name, { side, share, alpha: 0.3 + 0.7 * Math.sqrt(share / top) });
  });
  put(g.im, "im"); put(g.ex, "ex");
  return out;
}
function redraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => {
    drawQueued = false;
    const canvas = $("map"), [w, h] = size(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = round(), g = R && BY_ID.get(R.id), shades = g ? roles(g) : new Map();
    const ex = rgb(css("--ld-ex")), im = rgb(css("--ld-im")), land = rgb(css("--ch-land"));
    const tint = (side, alpha) => `rgb(${(side === "ex" ? ex : im).map((v, i) => Math.round(land[i] + (v - land[i]) * alpha)).join(",")})`;
    const fills = new Map();
    for (const [name, s] of shades) { const p = place(name); if (p?.id) fills.set(p.id, tint(s.side, s.alpha)); }
    drawFlat(ctx, w, h, view, { fills, chosen: null, answer: null }, css);
    if (g) { drawHubs(ctx, shades, tint, w, h); drawArcs(ctx, g, w, h); }
    $("zoomIn").disabled = view.span <= 1.5 + 1e-6;
    $("zoomOut").disabled = view.span >= 360 - 1e-6;
  });
}
/** The traders the map has no outline for (Hong Kong, Singapore), as dots in their colour. */
function drawHubs(ctx, shades, tint, w, h) {
  const g = flatFor(view, w, h);
  for (const [name, s] of shades) {
    const p = place(name);
    if (!p || p.id) continue;
    const [x, y] = g.toXY(p.lon, p.lat);
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 2 * Math.PI); ctx.fillStyle = tint(s.side, s.alpha); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = css("--ink"); ctx.stroke();
  }
}
/** The biggest shipments, each a great circle from exporter to importer, as thick as its share of the biggest, with a head. */
function drawArcs(ctx, g, w, h) {
  const cam = flatFor(view, w, h), top = g.flows[0]?.[2] || 1;
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [from, to, v] of g.flows.slice(0, ARCS)) {
    const a = place(from), b = place(to);
    if (!a || !b) continue;
    const pts = greatCircle(a, b, 40).map(([lon, lat]) => cam.toXY(lon, lat)), width = 1.6 + 3.4 * Math.sqrt(v / top);
    const runs = [[pts[0]]];                                   // split where the circle crosses the map's edge
    for (let i = 1; i < pts.length; i++) (Math.abs(pts[i][0] - pts[i - 1][0]) > w / 2 ? runs.push([pts[i]]) : runs.at(-1).push(pts[i]));
    for (const [stroke, lw] of [[css("--sheet"), width + 2.5], [css("--ink"), width]]) {
      ctx.strokeStyle = stroke; ctx.lineWidth = lw;
      for (const run of runs) { ctx.beginPath(); run.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    }
    const last = runs.at(-1), [x1, y1] = last.at(-1), [x0, y0] = last.at(-Math.min(4, last.length)) || last[0], ang = Math.atan2(y1 - y0, x1 - x0), L = 5 + width * 1.6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - L * Math.cos(ang - 0.45), y1 - L * Math.sin(ang - 0.45)); ctx.lineTo(x1 - L * Math.cos(ang + 0.45), y1 - L * Math.sin(ang + 0.45)); ctx.closePath();
    ctx.fillStyle = css("--ink"); ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = css("--sheet"); ctx.stroke();
  }
  ctx.restore();
}
function zoomBy(factor, at) {
  const [w, h] = size(), [px, py] = at || [w / 2, h / 2], before = flatFor(view, w, h).toLonLat(px, py);
  view = clampView({ ...view, span: view.span / factor }, w, h);
  const after = flatFor(view, w, h).toLonLat(px, py);
  view = clampView({ ...view, lon: view.lon + before[0] - after[0], my: view.my + merc(before[1]) - merc(after[1]) }, w, h);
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
    if (g.zoom) zoomBy(g.zoom, g.about);
    const win = viewWindow(view, w, h), [dx, dy] = g.pan;
    view = clampView({ lon: view.lon - dx / w * (win.lon1 - win.lon0), my: view.my + dy / h * (merc(win.lat1) - merc(win.lat0)), span: view.span }, w, h);
    redraw();
  });
  const up = e => touch.up(e.pointerId, e.type !== "pointerup");
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", e => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, at(e)); }, { passive: false });
  $("zoomIn").addEventListener("click", () => zoomBy(1.6));
  $("zoomOut").addEventListener("click", () => zoomBy(1 / 1.6));
  $("frameBtn").addEventListener("click", () => { whole(); redraw(); });
  let first = true;
  new ResizeObserver(() => { if (first) { whole(); first = false; } else view = clampView(view, ...size()); redraw(); }).observe($("mapBox"));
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
  whole();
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
  else whole();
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
    li.append(el("span", "", `${place(name)?.flag ? `${place(name).flag} ` : ""}${name}`), el("span", "", `${share < 1 ? share.toFixed(1) : Math.round(share)}%`));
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
    { say: "On the map, its exporters are warm and its importers blue, deeper for a bigger share. The arrows are the three biggest shipments.", at: () => $("mapBox") },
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
window.__lading = { get state() { return S; }, answer, next, newRun };
