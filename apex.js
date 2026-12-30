// Apex: a square box on the world map; type the city inside it with the most people (apex-engine.js deals, scores and
// reads what was typed). Five boxes a run, your own at your level and region or today's, the same for everyone. Once a
// box is answered its top five are pinned on the map with the UN's figures, and the city you typed with them, wherever it
// is: the point is to learn where the cities are. The map is Origin's flat one (origin-globe.js), Chart's land and borders.
import { PER_RUN, FULL, STEPS, SOURCE, BY_ID, dealRun, guessIn, nextIn, decided, edges, lookup, suggestions, said, short, pileQuestion,
  merc } from "./apex-engine.js";
import { drawFlat, flatFor } from "./origin-globe.js";
import { fingers, clampView, viewWindow, worldView } from "./chart-engine.js";
import { regionOf } from "./region.js";
import { flags } from "./menu-flags.js";
import * as pile from "./pile.js";
import { bindSwitcher, APPS } from "./apps.js";
import { part, action, line, todayPart } from "./menu.js";
import { sure } from "./sure.js";
import { today, arrivedForToday, dailyDue, IN_FRAME } from "./suite.js";
import { roundOver } from "./random.js";
import { ramp } from "./ramp.js";
import { greet } from "./welcome.js";
import { walk, walked } from "./walk.js";
import "./pwa.js";

const $ = id => document.getElementById(id);
const RUN = "apex:run", BEST = "apex:best", DAILY = "apex:daily";
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { if (IN_FRAME) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const RAD = Math.PI / 180;

let S = read(RUN, null);
const save = () => write(RUN, S);
const round = () => S?.rounds[S.index];

// ---------- the map: drag to look around, pinch, scroll or the buttons to zoom, □ back to the box ----------
let view = worldView(), framed = null, drawQueued = false;
const size = () => { const r = $("map").getBoundingClientRect(); return [Math.max(1, r.width), Math.max(1, r.height)]; };
/** The view that shows a box at about half the map's shorter side, with the land round it; once answered, wide enough
 *  for the city typed too, if it is outside. */
function viewFor(R, [w, h]) {
  const [west, east, south, north] = edges(R.box), pts = [[west, south], [east, north]];
  const g = R.guess && BY_ID.get(R.guess);
  if (g) pts.push([g.lon, g.lat]);
  const lons = pts.map(p => p[0]), mys = pts.map(p => merc(p[1]));
  const lon0 = Math.min(...lons), lon1 = Math.max(...lons), my0 = Math.min(...mys), my1 = Math.max(...mys);
  const fill = 0.45 * Math.min(w, h);                      // the box's side on screen, or what holds it and the guess
  const span = Math.max((lon1 - lon0) * w / Math.min(fill, w * 0.8), (my1 - my0) / RAD * w / Math.min(fill * h / Math.min(w, h), h * 0.8));
  return clampView({ lon: (lon0 + lon1) / 2, my: (my0 + my1) / 2, span }, w, h);
}
function frame(force = false) {
  const R = round(), key = R ? `${S.index}:${R.box.lon}:${R.box.my}:${!!R.guess}` : null;
  if (!R || (!force && key === framed)) return;
  framed = key;
  view = viewFor(R, size());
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
    drawFlat(ctx, w, h, view, { fills: new Map(), chosen: null, answer: null }, css);
    const R = round();
    if (R) { drawBox(ctx, R, w, h); if (R.guess) drawPins(ctx, R, w, h); }
    $("zoomIn").disabled = view.span <= 1.5 + 1e-6;
    $("zoomOut").disabled = view.span >= 360 - 1e-6;
  });
}
/** The box: the world outside it dimmed a little, its edge in brass over a dark line so it reads on land and sea alike. */
function drawBox(ctx, R, w, h) {
  const g = flatFor(view, w, h), [west, east, south, north] = edges(R.box);
  const [x0, y0] = g.toXY(west, north), [x1, y1] = g.toXY(east, south);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = "rgba(20, 30, 40, .16)"; ctx.fill("evenodd");
  ctx.lineJoin = "miter";
  ctx.strokeStyle = css("--ink"); ctx.lineWidth = 4.5; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.strokeStyle = css("--brass"); ctx.lineWidth = 2.5; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}
/** The box's top five, each a dot its size by rank with its name and figure, and the city typed, ringed: green if it was the
 *  biggest, brass if second or third, red if not. Labels go right of their dot, or left, above or below where that's taken. */
function drawPins(ctx, R, w, h) {
  const g = flatFor(view, w, h), taken = [];
  const zoom = $("mapBox").getBoundingClientRect(), z = document.querySelector(".ax-zoom").getBoundingClientRect();
  const buttons = [z.left - zoom.left - 4, w, 0, z.bottom - zoom.top + 4];     // no label under the zoom buttons
  ctx.save();
  ctx.font = "700 11px Archivo, Arial, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  const pins = R.top.map((id, i) => ({ c: BY_ID.get(id), rank: i + 1 }));
  if (R.guess && !R.top.includes(R.guess)) pins.push({ c: BY_ID.get(R.guess), rank: R.rank || null });
  const at = pins.map(p => ({ ...p, xy: g.toXY(p.c.lon, p.c.lat) }));
  for (const p of at) {                                           // the dots first, so no label hides one
    const [x, y] = p.xy, r = p.rank === 1 ? 7 : p.rank && p.rank <= 5 ? 5 : 4.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = p.rank === 1 ? css("--brass") : p.rank && p.rank <= 5 ? css("--ink") : css("--ch-bad");
    ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = css("--sheet"); ctx.stroke();
    if (p.c.id === R.guess) {
      ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 2 * Math.PI); ctx.lineWidth = 2.5;
      ctx.strokeStyle = R.rank === 1 ? css("--ch-good") : R.rank && R.rank <= 3 ? css("--brass") : css("--ch-bad"); ctx.stroke();
    }
    taken.push([x - r - 2, x + r + 2, y - r - 2, y + r + 2]);
  }
  at.forEach((p, i) => {
    const [x, y] = p.xy, r = taken[i][1] - x - 2, text = `${p.rank ? `${p.rank} ` : ""}${p.c.name} ${short(p.c.pop)}`, tw = ctx.measureText(text).width;
    const spots = [[x + r + 4, y], [x - r - 4 - tw, y], [x - tw / 2, y - r - 9], [x - tw / 2, y + r + 9]];
    const box = ([lx, ly]) => [lx - 2, lx + tw + 2, ly - 7, ly + 7];
    const fits = spot => { const b = box(spot); return b[0] >= 0 && b[1] <= w && b[2] >= 0 && b[3] <= h && ![...taken, buttons].some(t => b[0] < t[1] && b[1] > t[0] && b[2] < t[3] && b[3] > t[2]); };
    const spot = spots.find(fits) ?? (p.rank === 1 || p.c.id === R.guess ? spots[0] : null);   // the answer and yours are named even crowded
    if (!spot) return;                                            // the list below says it anyway
    taken.push(box(spot));
    ctx.lineWidth = 3.5; ctx.strokeStyle = css("--ch-land"); ctx.strokeText(text, spot[0], spot[1]);
    ctx.fillStyle = css("--ink"); ctx.fillText(text, spot[0], spot[1]);
  });
  ctx.restore();
}
function zoomBy(factor, at) {
  const [w, h] = size(), [px, py] = at || [w / 2, h / 2], before = flatFor(view, w, h).toLonLat(px, py);
  view = clampView({ ...view, span: view.span / factor }, w, h);
  const after = flatFor(view, w, h).toLonLat(px, py);              // zoom about the point, so it stays under the fingers
  view = clampView({ ...view, lon: view.lon + before[0] - after[0], my: view.my + merc(before[1]) - merc(after[1]) }, w, h);
  redraw();
}
function wireMap() {
  const canvas = $("map"), touch = fingers();
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) canvas.addEventListener(type, e => e.preventDefault(), { passive: false });
  canvas.addEventListener("pointerdown", e => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    touch.down(e.pointerId, ...at(e), e.isPrimary);
  });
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
  $("frameBtn").addEventListener("click", () => { frame(true); redraw(); });
  new ResizeObserver(() => { frame(true); redraw(); }).observe($("mapBox"));
}

// ---------- the suggestions, as you type: the app's own list, not the browser's ----------
let active = -1, hits = [], arrowed = false;
function suggest() {
  const text = $("guessIn").value, list = $("suggest");
  hits = suggestions(text);
  if (!hits.length) { hideSuggest(); return; }
  active = 0; arrowed = false;
  list.replaceChildren(...hits.map((c, i) => {
    const li = el("li", i === active ? "on" : "");
    li.setAttribute("role", "option"); li.id = `sg-${c.id}`;
    li.append(el("span", "", c.name), el("small", "", c.country));
    li.addEventListener("pointerdown", e => { e.preventDefault(); hideSuggest(); answer(c.id); });
    return li;
  }));
  list.hidden = false;
}
function hideSuggest() { $("suggest").hidden = true; active = -1; hits = []; arrowed = false; }
function moveActive(step) {
  const items = [...$("suggest").children];
  if (!items.length) return;
  active = (active + step + items.length) % items.length;
  arrowed = true;
  items.forEach((li, i) => li.classList.toggle("on", i === active));
  $("guessIn").setAttribute("aria-activedescendant", items[active].id);
}

// ---------- the run ----------
/** The cities the learning piles want back: Apex's own due ones, then what other games found you weak on. */
function dueCities(region) {
  if (!pile.learning()) return [];
  const pool = [...BY_ID.values()].filter(c => !c.ring && (region === "world" || c.regions.includes(region))).map(c => ({ key: c.id, about: c.about ? [c.about] : [] }));
  return pile.dealDue("apex", pool, pile.picks("apex").map(it => it.key), Math.ceil(PER_RUN / 2));
}
function newRun(daily) {
  const region = regionOf("apex"), level = ramp("apex", STEPS, { start: "medium" });
  const seed = daily ? today() * 7919 + 4241 : Math.floor(Math.random() * 2 ** 31);
  S = { ...dealRun(seed, { level, region, daily, prefer: daily ? [] : dueCities(region), avoid: daily ? [] : [...pile.recent("apex")] }), day: daily ? today() : null };
  if (!daily) pile.dealt("apex", S.rounds.map(R => R.top[0]));
  framed = null;
  save(); render();
}
function answer(id) {
  const R = round();
  if (!R || R.guess || IN_FRAME) return;
  guessIn(S, id);
  $("guessIn").value = "";
  learn(R);
  if (decided(S)) count();
  save(); render();
}
function typed(text) {
  const R = round();
  if (!R || R.guess) return;
  const id = lookup(text, R.box);
  if (!id) { if (text.trim()) toast("No city of 300,000 or more by that name"); return; }
  answer(id);
}
/** The learning piles (pile.js): a box missed comes back as a question to Deck and to Apex's next runs (its biggest city to
 *  answer again); one answered cleanly that was on a pile moves up it. Today's run is everyone's and stays off them. */
function learn(R) {
  if (S.daily) return;
  const id = R.top[0];
  if (R.rank === 1) { pile.answer("apex", id, true); return; }
  pile.record("apex", id, pileQuestion(R), "miss");
}
/** The last box answered: the run's total is final, so it counts at once, for your best, today's and the level. */
function count() {
  if (S.daily) { const d = read(DAILY, {}), day = S.day ?? today(); if (!(d[day] >= S.total)) { d[day] = S.total; write(DAILY, d); } }
  else {
    if (S.total > read(BEST, 0)) write(BEST, S.total);
    if (S.total >= 0.6 * PER_RUN * FULL) ramp.won(S.rounds.every(R => R.rank === 1));
    else if (S.total < 0.3 * PER_RUN * FULL) ramp.lost();
  }
  roundOver("apex");
}
async function openToday() {
  if (S && !S.over && S.rounds.some(R => R.guess) && !(await sure("Start today's run? This one isn't finished."))) return;
  newRun(true);
}
function next() {
  nextIn(S); save();
  if (S.over) finish();
  render();
}

// ---------- drawing ----------
const ord = n => ["first", "second", "third"][n - 1];
function render() {
  if (!S) { newRun(false); return; }
  const R = round();
  $("where").textContent = `Box ${S.index + 1} of ${S.rounds.length}${S.daily ? " · today's" : ""}`;
  $("score").innerHTML = `Score <b>${S.total}</b>`;
  $("source").textContent = SOURCE;
  const playing = !R.guess;
  $("guessForm").hidden = !playing;
  $("result").hidden = playing;
  if (!playing) {
    const g = BY_ID.get(R.guess), top = R.top.map(id => BY_ID.get(id));
    $("verdict").className = `ax-verdict${R.rank === 1 ? " good" : ""}`;
    $("verdict").textContent = R.rank === 1 ? `${g.name}: +${R.points}`
      : R.rank && R.rank <= 3 ? `${g.name} is ${ord(R.rank)}: +${R.points}`
      : R.rank ? `${g.name} is ${R.rank}th of ${R.count}. ${top[0].name} has the most`
      : `${g.name} is outside the box. ${top[0].name} has the most`;
    const rows = top.map((c, i) => [i + 1, c]);
    if (!R.top.includes(R.guess)) rows.push([R.rank || null, g]);
    $("top").replaceChildren(...rows.map(([n, c]) => {
      const li = el("li", c.id === R.guess ? `mine${n ? "" : " out"}` : "");
      const name = el("span", "c", c.name); name.append(el("small", "", c.country));
      li.append(el("span", "n", n ? String(n) : "–"), name, el("span", "v", said(c.pop)));
      li.setAttribute("aria-label", `${n ? `${n}: ` : "Outside the box: "}${c.name}, ${c.country}, ${said(c.pop)}`);
      return li;
    }));
    $("nextBtn").textContent = S.index + 1 < S.rounds.length ? "Next box" : "Finish";
  }
  frame();
  redraw();
  if (playing && S.index === 0) walkFirst();
}
function finish() {
  const body = $("doneBody"), right = S.rounds.filter(R => R.rank === 1).length;
  body.replaceChildren(el("p", "ax-sum", `${S.total} of ${PER_RUN * FULL}: the biggest city in ${right} of ${S.rounds.length} boxes.`),
    ...(dailyDue("apex") ? [action("Today's run", () => { $("doneDlg").close(); newRun(true); }, "primary")] : []),
    action("Another run", () => { $("doneDlg").close(); newRun(false); }, dailyDue("apex") ? "" : "primary"));
  $("doneDlg").showModal();
}
let toastTimer;
function toast(text) { const t = $("toast"); t.textContent = text; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2200); }

// the first box of a first visit: what the box asks, how to look round, how to answer, what comes back
function walkFirst() {
  const boxRect = () => {
    const r = $("map").getBoundingClientRect(), R = round(), [w, h] = size(), g = flatFor(view, w, h), [west, east, south, north] = edges(R.box);
    const [x0, y0] = g.toXY(west, north), [x1, y1] = g.toXY(east, south);
    return { x: r.left + x0, y: r.top + y0, w: x1 - x0, h: y1 - y0 };
  };
  walk("apex", "first", [
    { say: "One city in this box has more people than any other in it. Which?", at: boxRect },
    { say: "Drag the map to look round and pinch or use + and − to zoom: country names show as you come closer. □ brings the box back.", at: () => $("mapBox") },
    { say: "Type the city here and press Guess. The biggest scores 100, the second 50, the third 25.", at: () => $("guessForm"), until: () => !!round()?.guess,
      done: "The box's top five are pinned on the map now, with the UN's figures: that's where they are." },
    { say: "Next box when you're ready: five boxes a run.", at: () => $("nextBtn") },
  ], { on: () => !!S && S.index === 0 });
}

// ---------- the menu ----------
function openMenu() {
  const body = $("menuBody");
  body.replaceChildren();
  part(body, "play").append(action("New run", () => { $("menuDlg").close(); newRun(false); }, "primary"));
  flags(body, { name: "Apex", game: "apex", region: true, learning: true });
  todayPart(body, { app: "apex", play: openToday, playing: !!S?.daily && !S.over });
  const best = read(BEST, 0), day = read(DAILY, {})[today()];
  part(body, "about").append(line(`${best ? `Best ${best}` : "No finished run yet"}${day != null ? `, today ${day}` : ""}`),
    line(`${BY_ID.size.toLocaleString("en")} cities of 300,000 or more: the UN's World Urbanization Prospects, 2018 revision, its figures for 2025`));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- wiring ----------
ramp("apex", STEPS, { start: "medium" });                       // asked at once, so the menu has its Level row before a run is dealt
document.querySelector(".ax-mark").innerHTML = APPS.find(a => a.id === "apex").logo;
bindSwitcher($("appsBtn"), "apex");
wireMap();
$("guessIn").addEventListener("input", suggest);
$("guessIn").addEventListener("blur", () => setTimeout(hideSuggest, 150));
$("guessIn").addEventListener("keydown", e => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); moveActive(e.key === "ArrowDown" ? 1 : -1); }
  else if (e.key === "Escape") hideSuggest();
});
// Guess takes the name typed, read for this box (a San José in the box is Costa Rica's); a suggestion arrowed to, or the first
// one when what's typed names no city yet ("Lag"), otherwise
$("guessForm").addEventListener("submit", e => {
  e.preventDefault();
  const text = $("guessIn").value, pick = active >= 0 ? hits[active] : null, chose = arrowed;
  hideSuggest();
  const R = round(), id = R && !chose ? lookup(text, R.box) : null;
  if (id) answer(id);
  else if (pick) answer(pick.id);
  else typed(text);
});
$("nextBtn").addEventListener("click", next);
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("doneClose").addEventListener("click", () => $("doneDlg").close());
if (arrivedForToday() && !(S?.daily && S.day === today())) { if (S && !S.over) render(); setTimeout(openToday, 0); }
else if (!S || S.over) newRun(dailyDue("apex"));
else render();

// for tests and debugging
window.__apex = { get state() { return S; }, get view() { return view; }, answer, typed, next, newRun };

// ---------- the first visit: its walk comes with the first round (above); then the settings ----------
greet("apex", { taught: () => walked("apex", "first"), replay: () => newRun(false) });
