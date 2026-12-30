// Traverse (once Landfall, so the files and keys keep that name): the page. A window onto the sky above a chart table; the sextant when it is in the hand. The voyage itself is
// landfall-engine.js (pure, seeded, saved whole under `landfall:run`); this file puts it on the screen, runs the twilight's clock while the
// navigator looks about, and keeps what the player has learned (`landfall:mastery`, `landfall:best`). Everything the screen shows is
// in the voyage or in `landfall:` keys, so a partner watching in a frame draws the same page from them.
import {
  newVoyage, apply, moves, restore, save, forecast, conditions, sextantTruth, swellAt, sightNoise, levelOf, truePlace, estPlace, sceneJd, hintFor, routeOf,
  masteryAfter, cloudsNow, bellsBetween, shipClock, lookSun, sunStage, reckonedNoonJd, expectedCatchJd, bodyOf, maxWait, regionWords, CLOCK, MAX_WAIT, POLARIS_HR, SUN, BY_HR, EYE,
} from "./landfall-engine.js";
import { LEVELS, levelById } from "./landfall-levels.js";
import { playable, chapterOf } from "./landfall-chapters.js";
import { lessonById } from "./landfall-atlas-lessons.js";
import { STARS } from "./landfall-stars.js";
import { FIGURES } from "./landfall-figures.js";
import { starAltAz, sunAltAz, moonAltAz, sextantReading, sunReading, sunSemidiameter } from "./landfall-sky.js";
import { bearing, vec, norm180 } from "./landfall-model.js";
import { makeView, project, unproject, degPx, pick, drawSky, landColour, skyColours } from "./landfall-skyview.js";
import * as sx from "./landfall-sextant.js";
import { fitCamera, ellipsePoints, toWorld, toScreen, palette, drawChart, drawBed } from "./landfall-chart.js";
import { sound } from "./landfall-sound.js";
import { lightOn, lightColour, charWords } from "./landfall-lights.js";
import { skyline, AZS, drawSkyline, viewOf, hillLook, SHAPE_WORDS } from "./landfall-land.js";
import { FIND } from "./landfall-finds.js";
import { BIRDS, drawBird } from "./landfall-birds.js";
import { NOTES, GROUPS, earn, fillable, textOf, capOf, filledOf, tally, fromCourse, noteById } from "./landfall-notes.js";
import { MASTERY, LORE, HOW, HOW_SUN, HOW_STAR, HOW_LEAD, HOW_LIGHTS, HOW_LAND, HOW_CLOUD, HOW_BIRDS, HOW_KELVIN, monthsText } from "./landfall-lore.js";
import {
  fmtLat, fmtCourse, fmtHours, fmtNm, starLabel, dateWords, watchWords, slateLines, bookLines, revealWords, refusedWords, logRows, almanacPage, endWords,
  sunTaskWords, sunAlmanac, fmtGmt, fmtSecs, lopFindWords, steerHead, starTable, soundWords,
} from "./landfall-words.js";
import { scale, sideways } from "./wide.js";
import { wants3D, onDefaultChange } from "./mode3d.js";
import { calendar } from "./landfall-sky.js";
import { windOf } from "./landfall-look.js";
import { bindSwitcher, APPS } from "./apps.js";
import "./pwa.js";
import { part, choice, toggle, action, line, onPause, volume, todayPart } from "./menu.js";
import { sure } from "./sure.js";
import { IN_FRAME, today, arrivedForToday } from "./suite.js";             // a partner watching's frame: it draws a copy, runs no clock and writes nothing
import { calm } from "./motion.js";
import { greet } from "./welcome.js";

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- what is kept ----------
const KEY = { mode: "landfall:mode", run: "landfall:run", level: "landfall:level", best: "landfall:best", mastery: "landfall:mastery", seen: "landfall:seen", seenSun: "landfall:seen-noon", seenStar: "landfall:seen-star", seenLead: "landfall:seen-lead", seenLights: "landfall:seen-lights", seenLand: "landfall:seen-land", seenCloud: "landfall:seen-cloud", seenBirds: "landfall:seen-birds", seenKelvin: "landfall:seen-kelvin", notes: "landfall:notes", view: "landfall:view" };
const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const write = (k, v) => { if (IN_FRAME) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

let stage = null;                                // the 3D deck (landfall-stage.js), or null while the page is flat
let S = null;                                    // the voyage, with `S.ui` (what the page keeps about it)
let paused = false;
let atlasOn = false, atlas = null;                 // the Atlas shown in the voyage's place (setMode), and its module once loaded
let note = "";                                   // a line the last move earned, shown in the task line until the next
let reveal = null;                               // the latitude reveal under way
let ff = 0;                                      // game minutes still to run fast (the Wait button)
const freshUi = () => ({ tier: 4, lamp: false, d: 0, course: 0, credited: false, bell: null });

const seed = () => (Math.random() * 4294967296) >>> 0;
/** The help a level starts a watch with (tier 0 names Polaris, 4 says only "find the pole star"). */
const tierFor = L => clamp(L.hint, 0, 4);

function persist() {
  if (IN_FRAME || !S) return;
  try { localStorage.setItem(KEY.run, save(S)); } catch { /* private mode */ }
}

// ---------- the notebook: what the voyage teaches in passing (landfall-notes.js) ----------
/** The old Navigation course is retired: a lesson done there stands for the notes that carry it here (never lowers one). */
function carryCourse() {
  if (IN_FRAME) return;
  let done = null;
  try { done = JSON.parse(localStorage.getItem("navigation:course") || "null")?.done; } catch { /* none */ }
  if (!done || !Object.keys(done).length) return;
  const have = read(KEY.notes, {}), next = fromCourse(have, done);
  if (NOTES.some(n => next[n.id] !== have[n.id])) write(KEY.notes, next);
}
const capQ = [];                                 // [term, words] waiting to be shown
let capTimer = 0, capUntil = 0;
const capBlocked = () => !!sxs || (!stage && !$("chartBox").offsetParent) || !!document.querySelector("dialog[open]") || $("pass").classList.contains("on");
/** One caption at a time, in the chart's corner; it waits while the sextant, a sheet or the full sky is up. */
function pumpCap() {
  clearTimeout(capTimer);
  const c = $("cap"), now = performance.now();
  if (now < capUntil) { capTimer = setTimeout(pumpCap, capUntil - now + 20); return; }
  c.classList.remove("on");
  if (!capQ.length) return;
  if (capBlocked()) { capTimer = setTimeout(pumpCap, 700); return; }
  const [term, words] = capQ.shift();
  c.replaceChildren(el("b", null, `${term}. `), document.createTextNode(words));
  c.classList.add("on");
  capUntil = now + 6500;
  capTimer = setTimeout(pumpCap, 6520);
}
/**
 * Something happened that a navigator would know the word for: earn the first note it can that the player has not yet, and fill the
 * blank of one already heard. At most two captions for one happening, so the sea is not a lecture. Returns whether a note came.
 */
function learn(...evs) {
  if (IN_FRAME || !S) return false;
  const have = read(KEY.notes, {}), ctx = { lat: estPlace(S).lat };
  let shown = 0;
  for (const ev of evs) {
    if (shown >= 2) break;
    const f = fillable(have, ev);
    if (f) { have[f.id] = 2; capQ.push([f.term, filledOf(f)]); shown++; }
    const n = shown < 2 ? earn(have, ev) : null;
    if (n) { have[n.id] = n.fill ? 1 : 2; capQ.push([n.term, capOf(n, ctx)]); shown++; }
  }
  if (shown) { write(KEY.notes, have); pumpCap(); }
  return shown > 0;
}

function begin(levelId) {
  S = newVoyage(levelId, seed());
  S.ui = freshUi();
  write(KEY.level, levelId);
  arrive(null);
  persist();
  if (!learn("start")) learn("ritual");
}

// ---------- the sizes of the canvases ----------
const box = new Map();                           // canvas -> { w, h, dpr, ctx }
const dirty = { sky: true, chart: true };
const fixedSize = new Map();                     // a canvas that is not on the page (the chart on the 3D table): its size is its own
function fit(cv) {
  const f = fixedSize.get(cv), r = f || cv.getBoundingClientRect(), dpr = f ? f.dpr : Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  let b = box.get(cv);
  if (!b || b.w !== w || b.h !== h || b.dpr !== dpr) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    b = { w, h, dpr, ctx: cv.getContext("2d") };
    box.set(cv, b);
    if (cv === chartCv) retarget();
    dirty.sky = dirty.chart = true;
  }
  b.ctx.setTransform(b.dpr, 0, 0, b.dpr, 0, 0);
  return b;
}
const skyCv = $("skyCv"), flatChart = $("chartCv"), scopeCv = $("scopeCv");
let chartCv = flatChart;                         // the page's chart canvas, or in 3D the one laid on the table

// ---------- the sky ----------
const view = { az: 0, alt: 40, fov: 80 };        // the window held upright: the north, from the horizon to near the zenith
const free = { az: 0, alt: 40, fov: 100 };       // the whole sky, or the sky beside the desk
let full = false;
const freeMode = () => full || sideways();
const curView = (w, h) => { const v = freeMode() ? free : view; return makeView(v.az, v.alt, v.fov, w, h); };

const hrOf = new Map(STARS.map(s => [s[2], s[0]]));
const figureOf = key => {
  const F = FIGURES[key];
  return { lines: F.lines.map(l => l.map(d => hrOf.get(d))), keys: F.key.map(d => hrOf.get(d)), label: F.asterism[0].toUpperCase() + F.asterism.slice(1) };
};
const FIGS = { UMa: figureOf("UMa"), UMi: figureOf("UMi"), Cas: figureOf("Cas") };

let skyCache = { key: "", stars: [], sun: null, lim: 0 };
/** The sky now, from the true ship: every star above the horizon, and which of them can be seen. Remade every quarter minute of game time. */
function skyData() {
  const key = `${S.seed}|${S.w}|${Math.round(S.watch.min * 4)}`;
  if (key === skyCache.key) return skyCache;
  const jd = sceneJd(S), p = truePlace(S), c = conditions(S), clouds = cloudsNow(S), stars = [];
  for (const s of STARS) {
    const a = starAltAz(s, jd, p.lat, p.lon);
    if (a.alt < -1) continue;
    const hidden = a.alt > 0 && clouds.some(cl => {
      const r = Math.PI / 180, x = Math.sin(a.alt * r) * Math.sin(cl.alt * r) + Math.cos(a.alt * r) * Math.cos(cl.alt * r) * Math.cos((a.az - cl.az) * r);
      return Math.acos(clamp(x, -1, 1)) / r < cl.r;
    });
    stars.push({ hr: s[0], az: a.az, alt: a.alt, mag: s[5], vis: a.alt > 0.5 && s[5] <= c.limMag && !hidden });
  }
  const L = levelOf(S), land = L.hills && skyCache.landFor === `${S.seed}|${S.w}` ? skyCache.land : L.hills ? Float32Array.from(skyline(L, S.T, AZS), x => x.alt) : null;
  skyCache = { key, stars, sun: sunAltAz(jd, p.lat, p.lon), moon: moonAltAz(jd, p.lat, p.lon), lim: c.limMag, clouds, land, landFor: `${S.seed}|${S.w}` };
  return skyCache;
}
const isDay = () => S.watch.kind === "noon";
const help = () => (S.phase === "find" && !isDay() && S.ui.tier < 4 ? hintFor(S, S.ui.tier) : null);

function drawSkyNow(now) {
  const b = fit(skyCv);
  if (!S) return;
  const d = skyData(), h = help(), W = S.watch;
  drawSky(b.ctx, curView(b.w, b.h), {
    sunAlt: d.sun.alt, sunAz: d.sun.az, stars: d.stars, limMag: d.lim, lamp: S.ui.lamp, clouds: d.clouds, land: d.land, birds: birdsNow(),
    figure: h?.figure ? FIGS[h.figure] : null, ring: h?.ring ?? null, picked: W.picked, t: now / 1000, k: scale(),
  });
  dirty.sky = false;
}

// gestures on the window: tap a star to choose it; drag to turn; pull down to open the whole sky; pinch to look closer
const ptrs = new Map();
let gesture = null;
skyCv.addEventListener("pointerdown", e => {
  sound.unlock();
  if (IN_FRAME || !S) return;
  skyCv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  gesture = ptrs.size === 1 ? { x0: e.clientX, y0: e.clientY, moved: 0, used: false } : { ...(gesture || {}), pinch: spread(), fov0: free.fov, used: true };
});
skyCv.addEventListener("pointermove", e => {
  const p = ptrs.get(e.pointerId);
  if (!p || !gesture) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  const b = box.get(skyCv), r = skyCv.getBoundingClientRect();
  if (ptrs.size >= 2) {
    if (gesture.pinch > 10) { free.fov = clamp(gesture.fov0 * gesture.pinch / Math.max(10, spread()), 24, 140); dirty.sky = true; wake(); }
    return;
  }
  gesture.moved += Math.hypot(dx, dy);
  if (gesture.moved < 6) return;
  const cv = curView(b.w, b.h), px = e.clientX - r.left, py = e.clientY - r.top, ppd = Math.max(0.5, degPx(cv, px, py));
  const v = freeMode() ? free : view;
  // a degree of azimuth is shorter by the cosine of the altitude, so the same drag turns the view further high up
  v.az = (v.az - dx / ppd / Math.max(0.3, Math.cos(unproject(cv, px, py).alt * Math.PI / 180)) + 360) % 360;
  if (freeMode()) v.alt = clamp(v.alt + dy / ppd, -4, 88);
  else if (e.clientY - gesture.y0 > 34 * scale() && Math.abs(e.clientY - gesture.y0) > Math.abs(e.clientX - gesture.x0) * 1.2) { setFull(true); gesture.used = true; }
  gesture.used = gesture.used || gesture.moved > 10;
  dirty.sky = true; wake();
});
const endPointer = e => {
  const had = ptrs.delete(e.pointerId);
  if (!had || !gesture) return;
  if (e.type === "pointerup" && ptrs.size === 0 && !gesture.used && gesture.moved < 8) tapSky(e.clientX, e.clientY);
  if (ptrs.size === 0) gesture = null;
};
skyCv.addEventListener("pointerup", endPointer);
skyCv.addEventListener("pointercancel", endPointer);
skyCv.addEventListener("wheel", e => { if (!freeMode()) return; e.preventDefault(); free.fov = clamp(free.fov * Math.exp(e.deltaY * 0.001), 24, 140); dirty.sky = true; wake(); }, { passive: false });
function spread() { const [a, b] = [...ptrs.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }

function tapSky(cx, cy) {
  if (!S || S.phase !== "find" || paused) return;
  const r = skyCv.getBoundingClientRect(), v = curView(r.width, r.height), s = pick(v, skyData().stars.filter(t => t.vis), cx - r.left, cy - r.top, 18 * scale());
  if (s) choose(s.hr);
  else { note = ""; renderText(); }
}
function choose(hr) {
  const r = go({ t: "pick", hr });
  if (!r.ok) return;
  sound.tick();
  learn(`pick:${starLabel(BY_HR.get(hr))}`);
  // finding Polaris earns the constellations that led to it, by how little help it took
  if (hr === POLARIS_HR && !S.ui.credited && !levelOf(S).lop) {
    S.ui.credited = true;
    const M = read(KEY.mastery, {}), fig = routeOf(S) === "plough" ? "UMa" : "Cas";
    for (const k of ["UMi", fig]) M[k] = masteryAfter(M[k], S.ui.tier, true);
    write(KEY.mastery, M);
  }
  renderAll();
}
function setFull(on) {
  if (sideways()) on = false;
  if (on === full) return;
  full = on;
  if (on) free.az = view.az;
  $("app").classList.toggle("lf-full", full);
  dirty.sky = true; dirty.chart = true; wake();
  requestAnimationFrame(() => { dirty.sky = true; wake(); });
}
$("zoomIn").addEventListener("click", () => { if (stage) return stage.zoom(1 / 1.35); free.fov = clamp(free.fov / 1.35, 24, 140); dirty.sky = true; wake(); });
$("zoomOut").addEventListener("click", () => { if (stage) return stage.zoom(1.35); free.fov = clamp(free.fov * 1.35, 24, 140); dirty.sky = true; wake(); });
$("northBtn").addEventListener("click", () => { if (stage) return stage.resetNorth(); free.az = 0; free.alt = 40; free.fov = 100; dirty.sky = true; wake(); });
// the pull handle: a tap opens or closes the whole sky, and so does a drag on it
{
  let y0 = null, dragged = false;
  $("pull").addEventListener("pointerdown", e => { y0 = e.clientY; dragged = false; $("pull").setPointerCapture(e.pointerId); });
  $("pull").addEventListener("pointerup", e => { if (y0 !== null && Math.abs(e.clientY - y0) > 20 * scale()) { setFull(e.clientY > y0); dragged = true; } y0 = null; });
  $("pull").addEventListener("click", () => { if (dragged) { dragged = false; return; } setFull(!full); });
}

// ---------- the chart ----------
const pal = palette($("app"));
let cam = null, camTo = null;
const harbourOf = () => { const H = levelOf(S).harbour; return [H.x, H.y]; };
/** The points the chart should hold in this phase: the ritual's course, the fog while a sight is taken, the way to the harbour while steering. */
function camPoints() {
  const L = levelOf(S), pts = [];
  if (S.phase === "end") return [...S.truth, ...S.trail.map(t => t.p), harbourOf()];
  if (reveal) return [...ellipsePoints(reveal.before.E, reveal.before.P), ...ellipsePoints(reveal.after.E, reveal.after.P)];
  if (S.phase === "ritual") {
    const v = vec(S.leg.course), run = S.leg.run * 1.12;
    return [...ellipsePoints(S.E, S.P), [S.E[0] + v[0] * run, S.E[1] + v[1] * run]];
  }
  if (S.phase === "steer") {
    const f = forecast(S, S.ui.course), r = f.run * 1.05;
    return [S.E, [S.E[0] + r, S.E[1] + r], [S.E[0] - r, S.E[1] - r], harbourOf(), ...(L.shoals || []).filter(s => Math.hypot(s.x - S.E[0], s.y - S.E[1]) < r * 1.3).map(s => [s.x, s.y])];
  }
  return ellipsePoints(S.E, S.P);
}
function retarget() {
  const b = box.get(chartCv);
  if (!S || !b) return;
  camTo = fitCamera(camPoints(), b.w, b.h, 36 * scale(), 0.6, 70);
  if (!cam) cam = { ...camTo };
  dirty.chart = true; wake();
}
function stepCam(dt) {
  if (!cam || !camTo) return false;
  const f = 1 - Math.exp(-dt * 5.5), ls = Math.log(cam.s), lt = Math.log(camTo.s);
  const moving = Math.abs(lt - ls) > 0.002 || Math.hypot(camTo.cx - cam.cx, camTo.cy - cam.cy) * cam.s > 0.4;
  if (!moving) { cam = { ...camTo }; return false; }
  cam.s = Math.exp(ls + (lt - ls) * f); cam.cx += (camTo.cx - cam.cx) * f; cam.cy += (camTo.cy - cam.cy) * f;
  return true;
}
const mixP = (A, B, t) => A.map((r, i) => r.map((x, j) => x + (B[i][j] - x) * t));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function drawChartNow(now) {
  const b = fit(chartCv);
  if (!S || !cam) return;
  const L = levelOf(S), sc = { L, cam, pal, k: stage ? 1.1 * Math.max(1, scale() * 0.9) : scale(), trail: S.trail, E: S.E, P: S.P, ghost: null, lop: null, dividers: null, steer: null, end: null };
  if (S.phase === "ritual") sc.dividers = { from: S.E, course: S.leg.course, d: S.ui.d };
  if (S.phase === "steer" || (reveal && S.phase !== "end")) {
    const p = S.watch.plot;
    if (p?.accepted && p.lat !== undefined) sc.lop = { y: (p.lat - L.origin.lat) * 60, t: 1 };
    if (p?.accepted && p.lon !== undefined) sc.lopLon = { lon: p.lon, t: 1 };
  }
  if (S.watch.lines?.length && S.phase !== "ritual" && S.phase !== "end") { sc.lines = S.watch.lines; sc.lineT = 1; }
  if (S.phase === "steer" && !reveal) sc.steer = { course: S.ui.course, forecast: forecast(S, S.ui.course) };
  if (S.phase === "end") sc.end = { truth: S.truth, T: S.T };
  if (reveal) {
    const u = reveal.hold ?? (now - reveal.t0) / 1000, s = smooth((u - 0.55) / 1.3);
    sc.lop = reveal.lat === undefined ? null : { y: (reveal.lat - L.origin.lat) * 60, t: smooth(u / 0.8) };
    if (sc.lines) sc.lineT = smooth(u / 0.8);
    sc.lopLon = reveal.lon === undefined ? null : { lon: reveal.lon, t: smooth(u / 0.8) };
    sc.E = [reveal.before.E[0] + (reveal.after.E[0] - reveal.before.E[0]) * s, reveal.before.E[1] + (reveal.after.E[1] - reveal.before.E[1]) * s];
    sc.P = mixP(reveal.before.P, reveal.after.P, s);
    sc.ghost = s < 0.98 ? reveal.before : null;
    sc.trail = S.trail.slice(0, -1);
  }
  drawChart(b.ctx, b.w, b.h, sc);
  dirty.chart = false;
  if (stage) {                                   // the dividers and the parallel rules are things on the table, standing on the chart
    const P = p => toScreen(cam, b.w, b.h, p);
    if (S.phase === "ritual") { const v = vec(S.leg.course); stage.setDividers({ a: P(S.E), b: P([S.E[0] + v[0] * S.ui.d, S.E[1] + v[1] * S.ui.d]) }); } else stage.setDividers(null);
    stage.setRules(S.phase === "steer" && !reveal ? { course: S.ui.course, at: P(S.E) } : null);
  }
}

// the chart answers a finger in two phases: the dividers are set along the course, the course to steer is pointed at
const worldAt = (x, y) => { const b = box.get(chartCv); return toWorld(cam, b.w, b.h, x, y); };
let chartDrag = false;
const canChart = () => !IN_FRAME && !!S && !!cam && !paused && !reveal && (S.phase === "ritual" || S.phase === "steer");
flatChart.addEventListener("pointerdown", e => {
  sound.unlock();
  if (!canChart()) return;
  chartDrag = true; flatChart.setPointerCapture(e.pointerId); const r = flatChart.getBoundingClientRect(); chartPoint(e.clientX - r.left, e.clientY - r.top);
});
flatChart.addEventListener("pointermove", e => { if (chartDrag) { const r = flatChart.getBoundingClientRect(); chartPoint(e.clientX - r.left, e.clientY - r.top); } });
flatChart.addEventListener("pointerup", () => { chartDrag = false; });
flatChart.addEventListener("pointercancel", () => { chartDrag = false; });
function chartPoint(x, y) {
  const p = worldAt(x, y);
  if (S.phase === "ritual") {
    const v = vec(S.leg.course);
    setDividers((p[0] - S.E[0]) * v[0] + (p[1] - S.E[1]) * v[1]);
  } else if (S.phase === "steer") {
    const dx = p[0] - S.E[0], dy = p[1] - S.E[1];
    if (Math.hypot(dx, dy) * cam.s > 10) setCourse(bearing([dx, dy]));
  }
}
const tolOf = () => 0.012 * S.leg.run + 0.25;
function setDividers(d) {
  const was = Math.abs(S.ui.d - S.leg.run) <= tolOf();
  S.ui.d = Math.round(clamp(d, 0, S.leg.run * 1.6) * 10) / 10;
  if (!was && Math.abs(S.ui.d - S.leg.run) <= tolOf()) sound.tick();
  dirty.chart = true; renderTools(); wake();
}
function setCourse(c) {
  S.ui.course = Math.round(((c % 360) + 360) % 360) % 360;
  dirty.chart = true; renderTools(); renderText(); wake();
}

// ---------- the moves ----------
/** One move of the voyage, with what the page does about it. */
function go(m) {
  const prev = S.phase, r = apply(S, m);
  if (!r.ok) { note = r.why[0].toUpperCase() + r.why.slice(1) + "."; renderText(); return r; }
  note = "";
  after(m, prev, r);
  persist();
  return r;
}
function after(m, prev, r) {
  switch (m.t) {
    case "step": case "skip": {
      const W = S.watch.ritual;
      learn("step");
      note = W.skipped ? "The dividers are skipped: the reckoning keeps a little more doubt." : Math.abs(W.err) <= W.tol ? "The dividers agree with the log." : `The dividers are ${fmtNm(Math.abs(W.err))} out. The reckoning takes it.`;
      break;
    }
    case "bearing": {
      learn("bearing");
      const b = S.watch.bearing, L = levelOf(S);
      if (L.unnamed && b.wrong) { note = `Compass bearing ${fmtCourse(b.observed)}, but ${starLabel(BY_HR.get(S.watch.as))} should stand at ${fmtCourse(b.expected)}: the star is not ${starLabel(BY_HR.get(S.watch.as))}. Name it again.`; break; }
      note = b.wrong ? `Compass bearing ${fmtCourse(b.observed)}, but Polaris should stand at ${fmtCourse(b.expected)}: this is not the pole star.`
        : `Compass ${fmtCourse(b.observed)} against ${fmtCourse(b.expected)} expected: the compass reads ${b.diff > 0 ? "high" : "low"} by ${Math.abs(b.diff).toFixed(1)}°. Steering is corrected.`;
      break;
    }
    case "plot":
      if (r.accepted) {
        startReveal();
        const p = S.watch.plot;
        // a longitude is the rarer thing: its notes come before the common ones (two captions at most)
        learn(...(p.lonOk ? ["lon", ...(p.latOk ? ["fix"] : [])] : []), ...(p.lop ? [...(S.clock ? ["plot:clock"] : []), ...(p.more ? [] : ["fix:lop"])] : []), "plot", p.sun ? "plot:sun" : p.lop ? "plot:lop" : "plot:star");
      }
      break;
    case "light":
      if (r.accepted) { startReveal(); learn("light"); } else note = refusedWords(S);
      break;
    case "landmark":
      if (r.accepted) { startReveal(); learn("landmark"); } else note = refusedWords(S);
      break;
    case "name": learn("name"); break;
    case "birds":
      if (r.accepted) { startReveal(); learn("birdline"); } else note = refusedWords(S);
      break;
    case "trace":
      if (r.accepted) startReveal(); else note = refusedWords(S);
      break;
    case "sound":
      learn("sound");
      note = soundWords(S, r);
      sound.lead(S.watch.sound?.none ? null : S.watch.sound?.depth);
      if (r.accepted) startReveal();
      break;
    case "read":
      if (isDay() && r.stage) {
        const s = S.watch.sun, rec = r.stage === "morning" ? s.m1 : r.stage === "noon" ? s.noon : s.aft;
        learn(r.stage === "noon" ? "noon" : r.stage === "afternoon" ? "catch" : "morning");
        note = r.stage === "afternoon" ? `Called at ${fmtGmt(rec.jd)} GMT by the chronometer.` : `${r.stage === "morning" ? "Morning" : "Noon"} altitude ${sx.formatReading(rec.hs)} at ${fmtGmt(rec.jd)} GMT is in the sight book.`;
      }
      break;
    case "skipstage": note = "That sight is given up."; break;
    case "sail": case "heave": if (m.t === "sail") learn("sail"); passing(m, r); break;
    default: break;
  }
  if (S.phase !== prev) arrive(prev);
  renderAll();
}
/** What happens when a phase begins. */
function arrive(prev) {
  const L = levelOf(S), ui = S.ui;
  const day = isDay();
  $("app").classList.toggle("lf-day", day && S.phase !== "end");
  if (S.phase === "ritual" && day) { const sun = skyData().sun; view.az = free.az = Math.round(sun.az); free.alt = 35; }       // look where the sun is
  if (day && prev === "ritual" && !read(KEY.seenSun, 0)) setTimeout(() => { if (isDay() && S.phase === "find") openHelp(true); }, 350);
  if (!day && L.lop && prev === "ritual" && !read(KEY.seenStar, 0)) setTimeout(() => { if (!isDay() && S.phase === "find") openHelp("star"); }, 350);
  else if (L.bed && prev === "ritual" && !read(KEY.seenLead, 0)) setTimeout(() => { if (S.phase === "find") openHelp("lead"); }, 350);
  else if (L.kelvin && prev === "ritual" && !read(KEY.seenKelvin, 0)) setTimeout(() => { if (S.phase === "find") openHelp("kelvin"); }, 350);
  else if (L.colonies && prev === "ritual" && !read(KEY.seenBirds, 0)) setTimeout(() => { if (S.phase === "find") openHelp("birds"); }, 350);
  else if (L.unnamed && prev === "ritual" && !read(KEY.seenCloud, 0)) setTimeout(() => { if (S.phase === "find") openHelp("cloud"); }, 350);
  else if (L.hills && prev === "ritual" && !read(KEY.seenLand, 0)) setTimeout(() => { if (S.phase === "find") openHelp("land"); }, 350);
  else if (L.lights && prev === "ritual" && !read(KEY.seenLights, 0)) setTimeout(() => { if (S.phase === "find") openHelp("lights"); }, 350);
  if (S.phase === "ritual" && prev !== "ritual") { if (L.origin.lat < 0) learn("south"); if (S.watch.weather === "storm") learn("gale"); }
  sound.place(L.origin.lat); sound.conditions(S.watch.weather);
  sound.day(day && S.phase !== "end");
  switch (S.phase) {
    case "ritual": ui.d = 0; ui.lamp = true; ui.credited = false; ui.tier = 4; break;
    case "find":
      ui.lamp = day;
      if (prev === "ritual" && !day) {
        ui.tier = tierFor(L); ui.credited = false;
        const M = read(KEY.mastery, {}), fig = routeOf(S) === "plough" ? "UMa" : "Cas";
        if (ui.tier <= 1 && !L.lop) { for (const k of ["UMi", fig]) M[k] = Math.max(M[k] || 0, 1); write(KEY.mastery, M); }
      }
      break;
    case "sight": ui.lamp = false; openScope(); break;
    case "book": ui.lamp = true; closeScope(); openBook(); break;
    case "steer": ui.lamp = true; if (prev !== "steer") ui.course = Math.round(bearing([levelOf(S).harbour.x - S.E[0], levelOf(S).harbour.y - S.E[1]])); break;
    case "end": finishVoyage(); learn("end"); break;
    default: break;
  }
  if (S.phase !== "sight") closeScope();
  if (!reveal) retarget();
  dirty.sky = dirty.chart = true;
  if (stage) lookFor(prev);
}
/** In 3D the head goes where the work is: down to the table for the dividers and the course, up to the sky to find a star. */
function lookFor(prev) {
  if (S.phase === "ritual" || S.phase === "steer" || S.phase === "end") stage.lookTable();
  else if (S.phase === "find" && prev !== "sight" && prev !== "book") stage.lookSky(isDay() ? skyData().sun.az : 0, isDay() ? 32 : 40);
}
function startReveal() {
  const p = S.watch.plot;
  reveal = { t0: performance.now(), before: p.before, after: p.after, lat: p.latOk === false || p.lop || p.light || p.hill || p.birds || p.sound || p.trace ? undefined : p.lat, lon: p.lonOk ? p.lon : undefined, chimed: false };
  retarget();
}

/** The dark between one watch and the next. */
let passTimer = 0;
function passing(m, r) {
  const g = S.leg, ended = S.phase === "end";
  $("passTxt").textContent = m.t === "heave" ? "Hove to, and waiting for the light to change." : `Sailing ${fmtHours(g.hours)} on ${fmtCourse(g.course)}${ended ? "" : "."}`;
  $("pass").classList.add("on");
  clearTimeout(passTimer);
  passTimer = setTimeout(() => { $("pass").classList.remove("on"); dirty.chart = dirty.sky = true; wake(); if (S.phase === "end") showEnd(); }, ended ? 1500 : 1400);
}

// ---------- the clock of the twilight ----------
const strikes = ["", "One bell", "Two bells", "Three bells", "Four bells", "Five bells", "Six bells", "Seven bells", "Eight bells"];
let bellShown = { text: "", until: 0 };
let ranW = -1;                                   // the watch whose sky has been seen to turn
/** Whether the sky's clock runs: in the window, and in the eyepiece while the sun is watched for its peak or its return. */
const clockRuns = () => S.phase === "find" || (S.phase === "sight" && isDay() && S.watch.stage !== "morning");
function tickClock(dt, now) {
  if (!S || !clockRuns() || paused || document.hidden || IN_FRAME || S.watch.min >= maxWait(S)) return false;
  let dm = dt * CLOCK / 60;
  if (ff > 0) { const take = Math.min(ff, dt * 30); ff -= take; dm += take; }
  const jdA = sceneJd(S), lon = estPlace(S).lon;
  apply(S, { t: "wait", min: dm });
  if (S.watch.min >= 20 && ranW !== S.w) { ranW = S.w; learn("wait"); }
  const bells = bellsBetween(jdA, sceneJd(S), lon);
  if (bells.length) { const n = bells.at(-1).bells; bellShown = { text: strikes[n], until: now + 5000 }; if (!sxs) sound.bell(n); }       // silence while the sextant is up
  return true;
}
/** Runs the clock on, fast, to a Julian date (the Wait buttons of a noon watch). */
function waitUntil(jd) { ff = Math.max(ff, (jd - sceneJd(S)) * 1440 - 0.01); wake(); }

// ---------- the sextant ----------
let sxs = null;                                  // { st, exact, truth, t0, pid, lastY, fine, A }
function openScope(instant = false) {
  ff = 0;
  learn(...(isDay() ? ["raise:sun", "raise"] : ["raise"]));
  const W = S.watch, est = estPlace(S), jd = sceneJd(S), day = isDay(), locked = day && W.stage === "afternoon";
  // the drum starts where the reckoning says the body is (the sun's lower limb for the sun); for the catch it is left where the morning sight set it
  let r0;
  if (locked) r0 = sx.quantise(W.sun.m1.hs);
  else if (day) { const a = sunAltAz(jd, est.lat, est.lon); r0 = sx.quantise(a.alt > 0 ? sunReading(a.alt, jd, EYE) * 60 : 0); }
  else { const a = starAltAz(BY_HR.get(W.picked), jd, est.lat, est.lon); r0 = sx.quantise(a.alt > 0 ? sextantReading(a.alt, EYE) * 60 : 0); }
  const truth = sextantTruth(S), st = sx.newSextant(r0);
  st.lens = sx.lensFor(truth - r0, 0);
  sxs = { st, exact: r0, truth, t0: performance.now(), pid: null, lastY: 0, fine: false, A: sightNoise(S, bodyOf(S)).swell, day, locked, stage: W.stage, sd: day ? sunSemidiameter(jd) : 0, cloud: false };
  $("scope").dataset.stage = day ? W.stage : "star";
  if (stage) {                                   // the sextant is lifted to the eye and the head turns to the body; then the eyepiece opens
    const d = skyData(), t = day ? d.sun : d.stars.find(x => x.hr === W.picked) || { az: 0, alt: 40 };
    stage.raise(t.az, t.alt, instant).then(() => { if (sxs) $("scope").hidden = false; wake(); });
  } else $("scope").hidden = false;
  $("readTxt").textContent = sx.formatReading(st.reading);
  sound.hush(true);
  refreshScope();
  requestAnimationFrame(() => wake());
}
function closeScope() {
  if (!sxs && $("scope").hidden) return;
  sxs = null; $("scope").hidden = true; sound.hush(false);
  stage?.lower();
}
function refreshScope() {
  if (!sxs) return;
  const { st } = sxs, ol = $("marks");
  $("readTxt").textContent = sx.formatReading(st.reading);
  ol.replaceChildren(...st.marks.map(m => { const li = document.createElement("li"); li.textContent = sx.formatReading(m); return li; }));
  const { day, locked, cloud, stage } = sxs;
  $("markBtn").disabled = locked ? cloud : st.marks.length >= sx.MAX_MARKS || cloud;
  $("markBtn").textContent = locked ? "Now" : st.marks.length >= sx.MAX_MARKS ? "Three marks" : `Mark${st.marks.length ? ` (${st.marks.length + 1})` : ""}`;
  $("readBtn").disabled = !st.marks.length || cloud;
  $("readBtn").textContent = day ? "Keep it" : "Read it";
  $("clearBtn").disabled = !st.marks.length;
  $("chronoTxt").hidden = !day;
  let note;
  if (cloud) note = "Cloud is across the sun. Wait for it to pass.";
  else if (locked) note = "The drum is left where the morning sight set it. The sun is falling: press Now the moment its lower edge touches the horizon.";
  else if (st.marks.length) note = "Three marks, averaged, beat one.";
  else if (stage === "morning") note = `Lens ${sx.MAGNIFY[st.lens]}. The sun is climbing. Bring its lower edge to the horizon and mark: the chronometer notes the time.`;
  else if (stage === "noon") note = `Lens ${sx.MAGNIFY[st.lens]}. The sun hangs near its peak. Keep its lower edge on the horizon and mark when it has stopped rising.`;
  else note = `Lens ${sx.MAGNIFY[st.lens]}. Bring the star to the horizon and let it swing evenly about it.`;
  $("scopeNote").textContent = note;
}
function settleReading() {
  const { st } = sxs;
  sxs.exact = Math.max(0, sxs.exact);
  st.reading = sx.quantise(sxs.exact);
  st.lens = sx.lensFor(sxs.truth - sxs.exact, st.lens);
  refreshScope(); wake();
}
scopeCv.addEventListener("pointerdown", e => {
  sound.unlock();
  if (!sxs || sxs.pid !== null || IN_FRAME || sxs.locked) return;
  const r = scopeCv.getBoundingClientRect(), L = sx.layout(r.width, r.height);
  sxs.pid = e.pointerId; sxs.lastY = e.clientY; sxs.fine = sx.inDrum(L, e.clientX - r.left, e.clientY - r.top);
  scopeCv.setPointerCapture(e.pointerId); e.preventDefault();
});
scopeCv.addEventListener("pointermove", e => {
  if (!sxs || e.pointerId !== sxs.pid) return;
  const r = scopeCv.getBoundingClientRect(), L = sx.layout(r.width, r.height), dy = e.clientY - sxs.lastY;
  sxs.lastY = e.clientY;
  sxs.exact += dy / sx.pxPerArcmin(sxs.st.lens, L.rho) * (sxs.fine ? sx.FINE : 1);
  settleReading();
});
const scopeUp = e => { if (sxs && e.pointerId === sxs.pid) sxs.pid = null; };
scopeCv.addEventListener("pointerup", scopeUp);
scopeCv.addEventListener("pointercancel", scopeUp);
const nudge = d => { if (!sxs || sxs.locked) return; sxs.exact = sx.quantise(sxs.exact + d); settleReading(); };
$("nudgeDown").addEventListener("click", () => nudge(-0.1));
$("nudgeUp").addEventListener("click", () => nudge(0.1));
$("markBtn").addEventListener("click", () => {
  if (!sxs || sxs.cloud) return;
  if (sxs.locked) { sound.mark(); go({ t: "read", marks: [] }); return; }          // the catch: the moment is the reading
  if (sx.mark(sxs.st)) { sound.mark(); refreshScope(); wake(); }
});
$("clearBtn").addEventListener("click", () => { if (sxs) { sx.clearMarks(sxs.st); refreshScope(); } });
$("lowerBtn").addEventListener("click", () => { go({ t: "lower" }); });
$("readBtn").addEventListener("click", () => { if (sxs?.st.marks.length) go({ t: "read", marks: sxs.st.marks.slice() }); });

function drawScopeNow(now) {
  if (!sxs || $("scope").hidden) return;                // not on the screen yet: the sextant is still being lifted to the eye
  const b = fit(scopeCv);
  const sec = (now - sxs.t0) / 1000, sw = swellAt(S, sec), st = sxs.st;
  st.flash = Math.max(0, st.flash - 0.07);
  if (sxs.day) {
    // the sun moves while it is watched (the clock runs in the eyepiece after the morning sight): the truth, the lens, the chronometer and the cloud follow it
    if (clockRuns()) { sxs.truth = sextantTruth(S) ?? sxs.truth; if (sxs.locked) st.lens = sx.lensFor(sxs.truth - sxs.exact, st.lens); }
    const cloud = lookSun(S).cloud;
    if (cloud !== sxs.cloud) { sxs.cloud = cloud; refreshScope(); }
    const gmt = `${fmtGmt(sceneJd(S))} GMT`;
    if ($("chronoTxt").textContent !== gmt) $("chronoTxt").textContent = gmt;
  }
  const veil = sxs.cloud ? 1 : 0;
  sx.drawSextant(b.ctx, b.w, b.h, st, { offset: sx.offsetOf(sxs.truth, sxs.exact, sw), swellPhase: clamp(sw / Math.max(0.05, sxs.A), -1, 1), sunAlt: conditions(S).sun, t: sec, k: scale(), mono: pal.mono, sun: sxs.day && !veil, sd: sxs.sd, locked: sxs.locked });
}

// ---------- the sight book and the reveal ----------
/** The lines of the sight book that name a thing the notebook explains: tap one for its note. */
const TIPS = [["Dip", "dip"], ["Refraction", "refraction"], ["True altitude", "ho"], ["Almanac: declination", "declination"], ["Latitude =", "noonlat"], ["Longitude =", "lontime"], ["Intercept", "intercept"]];
function openBook() {
  const dl = $("bookLines"), rows = bookLines(S);
  dl.replaceChildren(...rows.map(r => {
    const d = document.createElement("div"), t = document.createElement("dt"), v = document.createElement("dd"); t.textContent = r.label; v.textContent = r.value; if (r.key) d.className = "key";
    const tip = TIPS.find(([p]) => r.label.startsWith(p)); if (tip) d.dataset.note = tip[1];
    d.append(t, v); return d;
  }));
  learn("book");
  $("bookMsg").textContent = ""; $("bookMsg").className = "lf-bookmsg";
  $("plotBtn").disabled = false;
  $("retakeBtn").textContent = isDay() ? "Noon again" : "Take it again";
  $("retakeBtn").disabled = isDay() && !S.watch.sun.noon;
  const gap = Math.min(230, 2200 / Math.max(1, rows.length));
  [...dl.children].forEach((d, i) => setTimeout(() => d.classList.add("on"), 120 + i * gap));
  setTimeout(() => { if ($("bookDlg").open && !S.watch.plot) if (!$("bookMsg").textContent) $("bookMsg").textContent = isDay() ? "The almanac has turned the sights into a latitude and a longitude. Plot them to see what they do to the fog. Tap an underlined line to see what it is." : S.watch.book?.kind === "lop" ? "The almanac has turned the reading into a line of position. Plot it to see what it does to the fog. Tap an underlined line to see what it is." : "The almanac has turned the reading into a latitude. Plot it to see what it does to the fog. Tap an underlined line to see what it is."; }, 120 + rows.length * gap);
  if (!$("bookDlg").open) $("bookDlg").showModal();
}
$("bookClose").addEventListener("click", () => $("bookDlg").close());
$("bookLines").addEventListener("click", e => {
  const n = noteById(e.target.closest("[data-note]")?.dataset.note);
  if (!n) return;
  const have = read(KEY.notes, {});
  if (!have[n.id] && !IN_FRAME) { have[n.id] = n.fill ? 1 : 2; write(KEY.notes, have); }
  $("bookMsg").className = "lf-bookmsg";
  $("bookMsg").textContent = textOf(n, have, { lat: estPlace(S).lat });
});
$("plotBtn").addEventListener("click", () => {
  const r = go({ t: "plot" });
  if (r.ok && r.accepted) $("bookDlg").close();
  else if (r.ok) { $("bookMsg").textContent = refusedWords(S); $("bookMsg").className = "lf-bookmsg off"; $("plotBtn").disabled = true; sound.off(); }
});
$("retakeBtn").addEventListener("click", () => { $("bookDlg").close(); const day = isDay(); if (go({ t: "retake" }).ok) { note = day ? "The noon altitude again: the sun is further from its peak now, so be quick." : "You take it again, four minutes on."; renderText(); } });
$("discardBtn").addEventListener("click", () => { $("bookDlg").close(); go({ t: "discard" }); });

// ---------- the end ----------
function finishVoyage() {
  const e = S.end, L = levelOf(S);
  if (e.kind === "arrived") {
    const best = read(KEY.best, {});
    if ((best[L.id] || 0) < e.stars) { best[L.id] = e.stars; write(KEY.best, best); }
    sound.good();
  } else sound.hollow();
  closeScope();
}
function showEnd() {
  const w = endWords(S);
  if (!w) return;
  $("endTitle").textContent = w.title;
  $("endStars").textContent = w.kind === "arrived" ? "★".repeat(w.stars) + "☆".repeat(3 - w.stars) : "";
  $("endStars").setAttribute("aria-label", w.kind === "arrived" ? `${w.stars} of 3 stars` : "");
  $("endStars").hidden = w.kind !== "arrived";
  $("endBody").replaceChildren(...w.lines.map(t => { const p = document.createElement("p"); p.className = "lf-endline"; p.textContent = t; return p; }), (() => { const p = document.createElement("p"); p.className = "lf-note-p"; p.textContent = `${levelOf(S).name}, ${dateWords(S)}. The red track on the chart is where the ship really went.`; return p; })());
  if (!$("endDlg").open) $("endDlg").showModal();
}
$("endClose").addEventListener("click", () => $("endDlg").close());
$("endAgain").addEventListener("click", () => { $("endDlg").close(); begin(S.level); renderAll(); });
$("endMenu").addEventListener("click", () => { $("endDlg").close(); openMenu(); });

// ---------- the words and the buttons ----------
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
function button(text, fn, cls = "lf-btn", { disabled = false, label } = {}) {
  const b = el("button", cls, text);
  b.type = "button"; b.disabled = disabled || IN_FRAME;
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", () => { sound.unlock(); fn(); });
  return b;
}
function renderTools() {
  if (!S) return;
  const acts = $("acts"), aux = $("aux"), M = new Set(moves(S)), W = S.watch, can = m => M.has(m) && !reveal;
  acts.replaceChildren(); aux.replaceChildren();
  const stepper = (labels, fn, readout) => {
    for (const [txt, d, lab] of labels) aux.append(button(txt, () => fn(d), "lf-mini", { label: lab }));
    const r = el("button", "lf-mini read", readout); r.type = "button"; r.disabled = true;
    aux.insertBefore(r, aux.children[2]);
  };
  switch (S.phase) {
    case "ritual":
      acts.append(button("Skip", () => go({ t: "skip" })), button("Step off", () => go({ t: "step", d: S.ui.d }), "lf-btn go", { disabled: S.ui.d <= 0 }));
      stepper([["−1", -1, "One mile less"], ["−0.1", -0.1, "A tenth less"], ["+0.1", 0.1, "A tenth more"], ["+1", 1, "One mile more"]], d => setDividers(S.ui.d + d), `${S.ui.d.toFixed(1)} nm`);
      break;
    case "find":
      if (isDay()) {
        const st = sunStage(S), spent = W.min >= maxWait(S);
        const label = { morning: "Morning sight", noon: "Noon altitude", afternoon: "Catch the sun", done: "Sextant" }[st];
        const [wt, wf] = st === "noon" ? ["To noon", () => waitUntil(reckonedNoonJd(S) - 3 / 1440)] : st === "afternoon" ? ["To the catch", () => waitUntil(expectedCatchJd(S) - 8 / 1440)] : ["Wait", () => { ff += 5; wake(); }];
        acts.append(button(wt, wf, "lf-btn", { disabled: spent }), ...leadButton(), button(label, () => go({ t: "raise" }), "lf-btn go", { disabled: !can("raise") || st === "done" }));
        auxFixed();
        break;
      }
      acts.append(
        button("Wait", () => { ff += 5; wake(); }, "lf-btn", { disabled: W.min >= MAX_WAIT + 30 }),
        ...(levelOf(S).unnamed ? [button(W.as != null ? "Named" : "Name", openNaming, "lf-btn", { disabled: !can("name"), label: "Say which star it is" })] : []),
        button(W.bearing ? "Compass ✓" : "Compass", () => go({ t: "bearing" }), "lf-btn", { disabled: !can("bearing") }),
        ...leadButton(),
        button("Sextant", () => go({ t: "raise" }), "lf-btn go", { disabled: !can("raise") }),
      );
      auxFixed();
      break;
    case "sight":
      acts.append(button("Lower the sextant", () => go({ t: "lower" }), "lf-btn go"));
      auxFixed();
      break;
    case "book":
      acts.append(button("Open the sight book", openBook, "lf-btn go"));
      auxFixed();
      break;
    case "steer":
      acts.append(
        ...leadButton(),
        button("Heave to", () => go({ t: "heave", course: S.ui.course }), "lf-btn", { disabled: !can("heave") }),
        button("Sail", () => go({ t: "sail", course: S.ui.course }), "lf-btn go", { disabled: !can("sail") }),
      );
      stepper([["−5°", -5, "Five degrees to port"], ["−1°", -1, "One degree to port"], ["+1°", 1, "One degree to starboard"], ["+5°", 5, "Five degrees to starboard"]], d => setCourse(S.ui.course + d), fmtCourse(S.ui.course));
      break;
    case "end":
      acts.append(button("Sail again", () => { begin(S.level); renderAll(); }, "lf-btn go"), button("The result", showEnd));
      auxFixed();
      break;
    default: break;
  }
  /** The lead, on a level whose bottom is charted (cast once a watch, ticked once it has been); the land, on a coast with summits. */
  function leadButton() {
    const L = levelOf(S), out = [];
    if (L.kelvin && W.line) out.push(button(W.traced ? "Line ✓" : "Line", openTrace, "lf-btn", { disabled: !can("trace"), label: "Lay the line of soundings on the chart" }));
    if (L.bed) out.push(button(W.sound ? "Lead ✓" : "Lead", () => go({ t: "sound" }), "lf-btn", { disabled: !can("sound"), label: "Heave to and cast the lead" }));
    if (L.colonies && S.phase === "find") out.push(button(W.colonies?.some(c => c.seen && c.done) ? "Birds ✓" : "Birds", openBirds, "lf-btn", { disabled: !W.colonies?.some(c => c.seen), label: "The birds in sight: which rock are they bound for?" }));
    if (L.hills && S.phase === "find") out.push(button(W.hills?.some(h => h.seen) && W.hills.every(h => !h.seen || h.done) ? "Land ✓" : "Land", openLand, "lf-btn", { disabled: !W.hills?.some(h => h.seen), label: "The land in sight: tell the summits by their shapes" }));
    return out;
  }
  function auxFixed() {
    const L = levelOf(S), lit = !isDay() && (L.light || L.lights) && S.phase === "find";
    const allDone = L.lights ? !!W.lights?.some(l => l.seen) && W.lights.every(l => !l.seen || l.done) : W.light?.done;
    aux.append(
      button("Almanac", openAlmanac, "lf-mini"), button("Log", openLog, "lf-mini"),
      // on a coast with a light the Codex gives way to the light's bearing, once it is in sight; on a coast of several, to the lights' sheet
      lit ? button(allDone ? "Light ✓" : "Light", () => (L.lights ? openLights() : go({ t: "light" })), "lf-mini", { disabled: !can("light"), label: L.lights ? "The lights in sight: tell them by their flashes" : "Take the bearing of the lighthouse" }) : button("Codex", openCodex, "lf-mini"),
    );
    // by day there is no lamp to put out: the fourth button gives up the sight that is next
    const lamp = isDay() ? button("Skip", () => go({ t: "skipstage" }), "lf-mini", { disabled: S.phase !== "find" || !can("skipstage"), label: "Give up this sight of the sun" })
      : button("Lamp", () => { S.ui.lamp = !S.ui.lamp; renderAll(); dirty.sky = true; }, "lf-mini");
    if (!isDay()) lamp.setAttribute("aria-pressed", String(!!S.ui.lamp));
    aux.append(lamp, button("Hint", () => { S.ui.tier = clamp(S.ui.tier - 1, 0, 4); persist(); renderAll(); dirty.sky = true; }, "lf-mini", { disabled: S.phase !== "find" || S.ui.tier <= 0 || isDay() }));
  }
}
function renderText() {
  if (!S) return;
  const W = S.watch, L = levelOf(S), est = estPlace(S);
  const lines = [];
  switch (S.phase) {
    case "ritual": lines.push(`<b>${L.name}.</b> Set the dividers to the log's distance, then step them off.`); break;
    case "find": {
      const c = conditions(S);
      if (isDay()) lines.push(W.min >= maxWait(S) ? "The day is spent. Sail on by the reckoning." : sunTaskWords(S, lookSun(S).cloud));
      else if (W.min >= MAX_WAIT && !c.horizon) lines.push("The horizon has gone with the light. No sight is possible: sail on by the reckoning.");
      else if (W.picked === null && L.lop) lines.push(lopFindWords(S, S.ui.tier));
      else if (W.picked === null) lines.push("Look north for the pole star, and tap a star to choose it.");
      else {
        const s = BY_HR.get(W.picked), p = skyData().stars.find(t => t.hr === s[0]), where = p ? `, ${Math.round(p.alt)}° up, bearing about ${fmtCourse(Math.round(p.az / 5) * 5)}` : "";
        if (L.unnamed) lines.push(W.as != null ? `A star in a gap, named as <b>${starLabel(BY_HR.get(W.as))}</b>. Check the name with the compass.` : "A star in a gap. Which is it? Name it by its neighbours.");
        else lines.push(`<b>${starLabel(s)}</b>${where}${p && !p.vis ? (p.alt <= 0.5 ? " (below the horizon)" : " (not yet visible)") : ""}.`);
      }
      break;
    }
    case "sight": lines.push("The sextant is raised."); break;
    case "book": lines.push("The reading is in the sight book."); break;
    case "steer": {
      const f = forecast(S, S.ui.course);
      const head = steerHead(S);
      lines.push(`${head}Steer <b>${fmtCourse(S.ui.course)}</b>: ${fmtHours(f.hours)} to the next twilight, ${fmtNm(f.run)} on.`);
      break;
    }
    case "end": lines.push(`<b>${endWords(S)?.title ?? "The voyage is over"}.</b>`); break;
    default: break;
  }
  if (reveal) { lines.length = 0; lines.push(revealWords(S)); }
  if (note) lines.push(note);
  $("task").innerHTML = lines.join(" ");
  // the window: which watch, the ship's time and the bell; the help in words
  $("watchTxt").textContent = S.phase === "end" ? L.name : watchWords(S);
  $("clockTxt").textContent = `${shipClock(sceneJd(S), est.lon)}${isDay() ? ` · ${fmtGmt(sceneJd(S))} GMT` : ""}${bellShown.text && performance.now() < bellShown.until ? ` · ${bellShown.text}` : ""}`;
  const h = help();
  $("skyNote").textContent = h ? h.text : "";
  $("desk").classList.toggle("dark", !S.ui.lamp && !isDay());
  $("app").classList.toggle("lf-day", isDay() && S.phase !== "end");
  const sl = $("slate");
  sl.hidden = S.phase !== "ritual";
  if (!sl.hidden) sl.replaceChildren(...slateLines(S).map(t => el("p", null, t)));
}
function renderAll() { renderTools(); renderText(); dirty.sky = dirty.chart = true; wake(); }

// ---------- the sheets ----------
/** The almanac's page for the sun: what the date gives, and when noon should be by the reckoning. */
function openSunAlmanac() {
  learn("sunalmanac");
  const A = sunAlmanac(S), body = $("almanacBody"), t = el("table", "lf-alm"), tb = el("tbody");
  t.innerHTML = "<thead><tr><th>The sun, " + A.date + "</th><th></th></tr></thead>";
  const row = (a, b, cls) => { const tr = el("tr", cls); tr.append(el("td", null, a), el("td", null, b)); tb.append(tr); };
  row("Declination at noon", fmtLat(A.dec));
  row("Semi-diameter", `${A.sd.toFixed(1)}′`);
  row("Equation of time", `${fmtSecs(A.eot)}`);
  row("Noon by your reckoning, ship", A.noonShip, "now");
  row("...and on the chronometer", `${A.noonGmt} GMT`);
  if (A.catchShip) row("The catch, by the morning drum", A.catchShip, "now");
  t.append(tb);
  body.replaceChildren(
    el("p", "lf-note-p", "The sun is the one body whose time you can see: it stops climbing at apparent noon. A positive equation of time means the sun is ahead of the clock and noon comes early. Your reckoned longitude puts noon at the time below; if the ship is east or west of where you think, noon comes earlier or later by four minutes a degree, and that difference is the longitude."),
    t,
    el("p", "lf-note-p", "The morning altitude and the catch are two times at which the sun stood equally high: noon is half way between them. The page gives the declination for the latitude and the equation of time for the longitude."),
  );
  $("almanacDlg").showModal();
}
/** The almanac's page for the any-star levels: the bright stars up now as the reckoning has them. */
function openStarTable() {
  learn("starfinder");
  const rows = starTable(S), t = el("table", "lf-alm"), tb = el("tbody");
  t.innerHTML = "<thead><tr><th>Star</th><th>Bearing</th><th>Height</th></tr></thead>";
  for (const r of rows) {
    const tr = el("tr", r.done ? "done" : r.target ? "now" : ""); tr.append(el("td", null, `${r.name}${r.done ? " ✓" : ""}`), el("td", null, fmtCourse(r.az)), el("td", null, `${Math.round(r.alt)}°`));
    tb.append(tr);
  }
  t.append(tb);
  $("almanacBody").replaceChildren(
    el("p", "lf-note-p", `The brightest stars up now, by the reckoned place (${dateWords(S)}, ship's time ${shipClock(sceneJd(S), estPlace(S).lon)}). The marked ones stand well apart and are the best to take. Take any two, a quarter of the sky from each other; a star below fifteen degrees or above seventy is hard to take.`),
    t,
    el("p", "lf-note-p", "The almanac also gives each star's altitude for the reckoned place; the game works that out for you in the sight book. The difference from your sextant is the intercept."),
  );
  $("almanacDlg").showModal();
}
function openAlmanac() {
  if (isDay()) return openSunAlmanac();
  if (levelOf(S).lop) return openStarTable();
  const A = almanacPage(S), body = $("almanacBody");
  const head = el("p", "lf-note-p", `Polaris, ${A.date}. It stands ${A.pd.toFixed(2)}° (${Math.round(A.pd * 60)}′) from the pole and circles it once a day. The correction below is added to the true altitude to give the latitude. The pole star stands as high as you are far north, less or more by that much.`);
  const t = el("table", "lf-alm");
  t.innerHTML = "<thead><tr><th>Hour angle</th><th>Add</th></tr></thead>";
  const tb = el("tbody");
  const nowRow = A.rows.reduce((b, r) => (Math.abs(norm180(r.lha - A.lha)) < Math.abs(norm180(b.lha - A.lha)) ? r : b));
  for (const r of A.rows) {
    const tr = el("tr"); if (r === nowRow) tr.className = "now";
    tr.append(el("td", null, `${r.lha}°`), el("td", null, `${r.corr >= 0 ? "+" : "−"}${Math.abs(r.corr).toFixed(1)}′`));
    tb.append(tr);
  }
  t.append(tb);
  body.replaceChildren(head, t, el("p", "lf-note-p", `Now (ship's time ${A.ship}) Polaris is at ${Math.round(A.lha)}° by the reckoned longitude: ${A.corr >= 0 ? "+" : "−"}${Math.abs(A.corr).toFixed(1)}′. The page gives latitude only: Polaris says nothing about how far east or west you are.`));
  $("almanacDlg").showModal();
}
function openLog() {
  const body = $("logBody"), rows = logRows(S), ul = el("ul", "lf-logrows");
  for (const r of rows) ul.append(el("li", r.kind === "fix" ? "fix" : "", `${r.watch ? `W${r.watch}  ` : ""}${r.text}`));
  const intro = el("p", "lf-note-p", `${levelOf(S).name}, ${dateWords(S)}. Where the ship has been reckoned to be at each watch, and where a sight fixed her latitude.`);
  body.replaceChildren(intro, ul);
  $("logDlg").showModal();
}
/** A constellation's line figure as a small drawing, from the catalogue's own positions (east to the left, as the sky is seen). */
function figureSvg(key) {
  const F = FIGURES[key], rows = new Map([...new Set(F.lines.flat())].map(d => [d, STARS.find(s => s[2] === d)]));
  const R = Math.PI / 180, all = [...rows.values()];
  const centre = { UMi: [215, 80] }[key] || [all.reduce((t, s) => t + s[3], 0) / all.length, all.reduce((t, s) => t + s[4], 0) / all.length];
  const pt = s => {
    const da = (s[3] - centre[0]) * R, d = s[4] * R, d0 = centre[1] * R;
    return [-Math.cos(d) * Math.sin(da), -(Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(da))];
  };
  const P = new Map([...rows].map(([d, s]) => [d, pt(s)])), xs = [...P.values()].map(p => p[0]), ys = [...P.values()].map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 76 / Math.max(x1 - x0, y1 - y0, 1e-6);
  const X = p => 12 + (p[0] - x0) * k + (76 - (x1 - x0) * k) / 2, Y = p => 12 + (p[1] - y0) * k + (76 - (y1 - y0) * k) / 2;
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("class", "lf-fig"); svg.setAttribute("aria-hidden", "true");
  for (const l of F.lines) for (let i = 1; i < l.length; i++) {
    const a = P.get(l[i - 1]), b = P.get(l[i]), n = document.createElementNS(NS, "line");
    n.setAttribute("x1", X(a)); n.setAttribute("y1", Y(a)); n.setAttribute("x2", X(b)); n.setAttribute("y2", Y(b)); svg.append(n);
  }
  for (const [d, p] of P) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", X(p)); c.setAttribute("cy", Y(p)); c.setAttribute("r", d === "α UMi" ? 3.4 : 2.4); svg.append(c);
    if (d === "α UMi") { const ring = document.createElementNS(NS, "circle"); ring.setAttribute("cx", X(p)); ring.setAttribute("cy", Y(p)); ring.setAttribute("r", 7); ring.setAttribute("class", "pole"); svg.append(ring); }
  }
  return svg;
}
function openCodex() {
  const M = read(KEY.mastery, {}), body = $("codexBody");
  body.replaceChildren(...["UMa", "UMi", "Cas"].map(k => {
    const F = FIGURES[k], T = LORE[k], card = el("article", "lf-card");
    card.append(figureSvg(k), el("h3", null, F.name), el("p", "sub", `${F.asterism[0].toUpperCase()}${F.asterism.slice(1)}, ${F.english}. ${monthsText(k)[0].toUpperCase()}${monthsText(k).slice(1)}.`));
    card.append(el("p", null, T.rule), el("p", null, T.story), el("p", null, T.fact), el("p", null, T.german));
    const m = M[k] || 0;
    card.append(el("span", `mastery m${m}`, MASTERY[m]));
    return card;
  }));
  $("codexDlg").showModal();
}
/** The notebook: every note heard so far, by group, with the blanks still to fill; the ones not yet met are only counted. */
function openNotes() {
  const have = read(KEY.notes, {}), ctx = { lat: S ? estPlace(S).lat : 55 }, t = tally(have), body = $("notesBody");
  body.replaceChildren(el("p", "lf-note-p", `${t.got} of ${t.of} noted. The rest you will meet at sea; a blank (___) is filled by sailing on.`));
  for (const [g, title] of GROUPS) {
    const sec = el("section", "lf-nb"), all = NOTES.filter(n => n.g === g), heard = all.filter(n => have[n.id]);
    sec.append(el("h3", null, `${title} ${heard.length}/${all.length}`));
    for (const n of heard) {
      const p = el("p", have[n.id] === 1 ? "gap" : null);
      p.append(el("b", null, `${n.term}. `), document.createTextNode(textOf(n, have, ctx)));
      sec.append(p);
    }
    if (heard.length < all.length) sec.append(el("p", "blank", `${all.length - heard.length} still to find`));
    body.append(sec);
  }
  $("notesDlg").showModal();
}
/** How a sight works; `sun` for the sun's three sights (shown by itself the first time a noon watch begins, and from the menu). */
function openHelp(sun = false) {
  const kind = sun === true ? "sun" : sun || "how", T = { sun: [HOW_SUN, "How the sun is taken", KEY.seenSun], star: [HOW_STAR, "Any star, and the intercept", KEY.seenStar],
    lead: [HOW_LEAD, "The lead", KEY.seenLead], lights: [HOW_LIGHTS, "Lights by their character", KEY.seenLights], land: [HOW_LAND, "The lie of the land", KEY.seenLand], cloud: [HOW_CLOUD, "Stars through cloud", KEY.seenCloud], birds: [HOW_BIRDS, "Birds and the land", KEY.seenBirds], kelvin: [HOW_KELVIN, "Kelvin's machine", KEY.seenKelvin],
    how: [HOW, "How a sight works", KEY.seen] }[kind];
  $("helpTitle").textContent = T[1];
  $("helpBody").replaceChildren(...T[0].map(([h, t]) => { const li = el("li"); li.append(el("b", null, h), el("span", null, t)); return li; }));
  write(T[2], 1);
  $("helpDlg").showModal();
}
for (const [btn, dlg] of [["notesClose", "notesDlg"], ["almanacClose", "almanacDlg"], ["logClose", "logDlg"], ["codexClose", "codexDlg"], ["helpClose", "helpDlg"], ["helpOk", "helpDlg"]]) $(btn).addEventListener("click", () => $(dlg).close());

// ---------- the lights in sight ----------
// Each light in sight is shown as a lamp flashing in its own character, in real seconds, with its compass bearing to the nearest five
// degrees; the navigator names it from the chart's list and takes its bearing. The twilight runs on while the flashes are counted.
let lightsRaf = 0;
function openLights() {
  const L = levelOf(S), W = S.watch, body = $("lightsBody"), lamps = [], est = estPlace(S);
  learn("lights");
  const rows = [];
  for (const [at, l] of (W.lights || []).entries()) {
    if (!l.seen) continue;
    const g = L.lights[at], az = (bearing([g.x - S.T[0], g.y - S.T[1]]) + S.compass.err + 360) % 360, row = el("div", "lf-seen");
    const lamp = el("span", "lf-lamp"); lamp.style.setProperty("--lamp", lightColour(g.ch).join(", ")); lamps.push([lamp, g.ch, at * 3.7]);
    const what = el("p", "lf-note-p", l.done ? `A light bearing ${fmtCourse(l.bearing)}, taken for ${L.lights[l.as].name}${l.off ? ": its line was not plotted" : ""}.` : `A light bearing about ${fmtCourse(Math.round(az / 5) * 5)}. Count its flashes; which is it?`);
    row.append(lamp, what);
    if (!l.done) {
      let as = null;
      const names = el("div", "lf-names"), take = button("Take its bearing", () => { $("lightsDlg").close(); go({ t: "light", at, as }); }, "btn primary lf-take", { disabled: true });
      for (const [i, c] of L.lights.entries()) {
        const b = button(`${c.name} · ${c.ch}`, () => { as = i; for (const x of names.children) x.setAttribute("aria-pressed", String(x === b)); take.disabled = false; }, "lf-mini");
        b.setAttribute("aria-pressed", "false"); names.append(b);
      }
      row.append(names, take);
    }
    rows.push(row);
  }
  const list = el("table", "lf-alm");
  list.innerHTML = "<thead><tr><th>Light</th><th>Character</th><th>Range</th></tr></thead>";
  const tb = el("tbody");
  for (const g of L.lights) { const tr = el("tr"); tr.append(el("td", null, g.name), el("td", null, charWords(g.ch)), el("td", null, `${g.range} nm`)); tb.append(tr); }
  list.append(tb);
  body.replaceChildren(el("p", "lf-note-p", rows.length ? "A light is told by its character: how many flashes, how long, how often." : "No light is in sight yet."), ...rows, list);
  cancelAnimationFrame(lightsRaf);
  const tick = now => { for (const [lamp, ch, off] of lamps) lamp.style.opacity = String(0.06 + 0.94 * lightOn(ch, now / 1000 + off)); if ($("lightsDlg").open) lightsRaf = requestAnimationFrame(tick); };
  lightsRaf = requestAnimationFrame(tick);
  if (!$("lightsDlg").open) $("lightsDlg").showModal();
  void est;
}
$("lightsClose").addEventListener("click", () => $("lightsDlg").close());

// ---------- naming a star under cloud ----------
// The gap as it is now (the stars that show round the one tapped, as the eye sees them, the zenith up), and the star finder: the bright
// stars up now where the reckoning puts them, each with the neighbours it has on a clear night. Matching the few stars the gap shows
// against a constellation's pattern is how the star is named; the compass then checks the name.
const D2R_ = Math.PI / 180, unit = (az, alt) => [Math.sin(az * D2R_) * Math.cos(alt * D2R_), Math.sin(alt * D2R_), Math.cos(az * D2R_) * Math.cos(alt * D2R_)];
/** Draws the sky round a centre (az, alt), `deg` degrees to the edge, zenith up: `stars` [{ az, alt, mag }]. */
function starPatch(ctx, size, centre, stars, deg) {
  const c = unit(centre.az, centre.alt), z = [0, 1, 0], dz = z[0] * c[0] + z[1] * c[1] + z[2] * c[2];
  let up = [z[0] - dz * c[0], z[1] - dz * c[1], z[2] - dz * c[2]]; const ul = Math.hypot(...up) || 1; up = up.map(x => x / ul);
  const right = [up[1] * c[2] - up[2] * c[1], up[2] * c[0] - up[0] * c[2], up[0] * c[1] - up[1] * c[0]], k = size / 2 / Math.tan(deg * D2R_);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.7);
  g.addColorStop(0, "#1b2338"); g.addColorStop(1, "#0b0f19"); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  for (const s of stars) {
    const d = unit(s.az, s.alt), dc = d[0] * c[0] + d[1] * c[1] + d[2] * c[2];
    if (dc < Math.cos(deg * 1.5 * D2R_)) continue;
    const x = size / 2 - k * (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / dc, y = size / 2 - k * (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / dc;
    if (x < -4 || x > size + 4 || y < -4 || y > size + 4) continue;
    const r = Math.max(0.7, 3.4 - 0.62 * s.mag);
    ctx.fillStyle = "rgba(255,244,220,.95)"; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  ctx.strokeStyle = "rgba(226,190,120,.85)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(size / 2, size / 2, 7, 0, 6.283); ctx.stroke();
}
function openNaming() {
  const W = S.watch, est = estPlace(S), jd = sceneJd(S), body = $("namingBody"), d = skyData(), seen = d.stars.find(t => t.hr === W.picked);
  learn("name");
  const dpr = Math.min(2, devicePixelRatio || 1), patch = (centre, stars, deg, size) => { const c = el("canvas", "lf-patch"); c.width = c.height = size * dpr; c.style.width = c.style.height = `${size / 16}rem`; const ctx = c.getContext("2d"); ctx.scale(dpr, dpr); starPatch(ctx, size, centre, stars, deg); return c; };
  // what the gap shows: the stars round the one tapped that the cloud does not hide
  const gap = seen ? patch(seen, d.stars.filter(t => t.vis), 16, 176) : null;
  // the star finder: every catalogue star where the reckoning puts it, for the neighbourhoods
  const all = STARS.filter(s => s[5] < 4.6).map(s => ({ s, ...starAltAz(s, jd, est.lat, est.lon) })).filter(x => x.alt > -5);
  const rows = all.filter(x => x.s[5] < 2.05 && x.s[8] && x.alt > 8).sort((a, b) => a.s[5] - b.s[5]).slice(0, 14);
  const list = el("div", "lf-names lf-stars");
  for (const x of rows) {
    const b = el("button", "lf-mini lf-starpick"); b.type = "button";
    const words = el("span", "lf-starwords");
    words.append(el("b", null, starLabel(x.s)), el("span", null, `, ${regionWords(x.az, x.alt)}`), el("small", null, FIND[x.s[0]] ? `: ${FIND[x.s[0]]}` : ""));
    b.append(patch(x, all.map(y => ({ az: y.az, alt: y.alt, mag: y.s[5] })), 16, 96), words);
    b.setAttribute("aria-pressed", String(W.as === x.s[0]));
    b.addEventListener("click", () => { $("namingDlg").close(); go({ t: "name", hr: x.s[0] }); });
    list.append(b);
  }
  body.replaceChildren(...(gap ? [el("p", "lf-note-p", "The gap: the star you tapped in the ring, and what else shows round it."), gap] : [el("p", "lf-note-p", "Tap a star in a gap first.")]),
    el("h3", "lf-sub", "The star finder: the bright stars up now, each with its neighbours"), list);
  if (!$("namingDlg").open) $("namingDlg").showModal();
}
$("namingClose").addEventListener("click", () => $("namingDlg").close());

// ---------- Kelvin's machine: the line of soundings ----------
// The leg's soundings on tracing paper over a piece of the chart round the reckoning: the navigator slides the paper (drag it) until its
// depths agree with the chart's and lays it down there. The last sounding is the ship now.
let traceOff = [0, 0];
function openTrace() {
  const L = levelOf(S), W = S.watch, body = $("traceBody"), pal = palette($("app")), dpr = Math.min(2, devicePixelRatio || 1);
  learn("trace");
  sound.wire();
  traceOff = [0, 0];
  const size = 340, cv = el("canvas", "lf-trace"); cv.width = cv.height = size * dpr;
  const sx = Math.sqrt(S.P[0][0]), sy = Math.sqrt(S.P[1][1]), sounds = W.line.sounds;
  const pts = [...sounds.map(x => [S.E[0] + x.rel[0], S.E[1] + x.rel[1]]), [S.E[0] - 3 * sx, S.E[1] - 3 * sy], [S.E[0] + 3 * sx, S.E[1] + 3 * sy]];
  const cam = fitCamera(pts, size, size, 26, 0.5, 40);
  const draw = () => {
    const ctx = cv.getContext("2d"), q = cv.width / size; ctx.setTransform(q, 0, 0, q, 0, 0);
    ctx.fillStyle = pal.paper; ctx.fillRect(0, 0, size, size);
    drawBed(ctx, L, cam, size, size, 1, pal, true);
    const Sc = p => toScreen(cam, size, size, p), e = Sc(S.E);
    // the fog round the reckoning
    ctx.save(); ctx.strokeStyle = pal.fog; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    const pp = ellipsePoints(S.E, S.P, 2.45).map(Sc); ctx.beginPath(); pp.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(e[0] - 6, e[1]); ctx.lineTo(e[0] + 6, e[1]); ctx.moveTo(e[0], e[1] - 6); ctx.lineTo(e[0], e[1] + 6); ctx.stroke(); ctx.restore();
    // the tracing paper: a pale strip along the line, its soundings in red ink, the last one ringed
    const at = sounds.map(x => Sc([S.E[0] + traceOff[0] + x.rel[0], S.E[1] + traceOff[1] + x.rel[1]])), a = at[0], b = at.at(-1), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    ctx.save(); ctx.translate(a[0], a[1]); ctx.rotate(ang); ctx.fillStyle = "rgba(255,252,240,.55)"; ctx.strokeStyle = "rgba(120,100,70,.5)"; ctx.lineWidth = 1;
    ctx.fillRect(-14, -16, len + 28, 32); ctx.strokeRect(-14, -16, len + 28, 32); ctx.restore();
    ctx.save(); ctx.strokeStyle = pal.blood; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.fillStyle = pal.blood; ctx.font = `italic 12px ${pal.serif}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    sounds.forEach((x, i) => { const q = at[i]; ctx.beginPath(); ctx.arc(q[0], q[1], 2.2, 0, 6.283); ctx.fill(); ctx.fillText(x.depth === null ? "no bottom" : String(x.depth), q[0] + 9 * Math.sin(ang), q[1] - 9 * Math.cos(ang)); });
    ctx.beginPath(); ctx.arc(b[0], b[1], 6, 0, 6.283); ctx.stroke(); ctx.restore();
  };
  let drag = null;
  cv.addEventListener("pointerdown", ev => { drag = [ev.clientX, ev.clientY]; cv.setPointerCapture(ev.pointerId); });
  cv.addEventListener("pointermove", ev => {
    if (!drag) return;
    const r = cv.getBoundingClientRect(), k = size / r.width;
    traceOff = [traceOff[0] + (ev.clientX - drag[0]) * k / cam.s, traceOff[1] - (ev.clientY - drag[1]) * k / cam.s]; drag = [ev.clientX, ev.clientY]; draw();
  });
  cv.addEventListener("pointerup", () => { drag = null; });
  cv.style.touchAction = "none";
  draw();
  const lay = button("Lay it here", () => { $("traceDlg").close(); go({ t: "trace", off: traceOff }); }, "btn primary lf-take"), back = button("Back to the reckoning", () => { traceOff = [0, 0]; draw(); }, "btn");
  body.replaceChildren(
    el("p", "lf-note-p", `The machine sounded ${sounds.length} times on the last leg, the last just now (ringed). On tracing paper the line lies as the log and the compass have it; slide it over the chart until its depths agree with the chart's, then lay it down.`),
    cv, el("div", "lf-sheet-acts", null),
  );
  body.lastChild.append(back, lay);
  if (!$("traceDlg").open) $("traceDlg").showModal();
  // drawn in 340 units and shown as large as the sheet allows: sharp at whatever size that is
  const shown = cv.getBoundingClientRect().width;
  if (shown > 0) { cv.width = cv.height = Math.round(shown * dpr); draw(); }
}
$("traceClose").addEventListener("click", () => $("traceDlg").close());

// ---------- the birds ----------
/** The flight in sight this watch, as the ship sees it: its true course (home at dusk, out at dawn) and its kind; none outside the find. */
function birdsNow() {
  const W = S?.watch, L = S && levelOf(S), at = W?.colonies?.findIndex(c => c.seen) ?? -1;
  if (!L?.colonies || at < 0 || S.phase !== "find") return null;
  const c = L.colonies[at], home = bearing([c.x - S.T[0], c.y - S.T[1]]);
  return { heading: (home + (W.kind === "dawn" ? 180 : 0)) % 360, kind: c.bird };
}
/** The flight in sight, and the colonies of the chart: say which rock the birds are bound for (or come from), and take the line. */
function openBirds() {
  const L = levelOf(S), W = S.watch, body = $("birdsBody"), B = birdsNow(), at = W.colonies.findIndex(c => c.seen), st = W.colonies[at];
  learn("birds");
  if (B) sound.call(B.kind);
  const pic = el("canvas", "lf-birdpic"), r = Math.min(2, devicePixelRatio || 1); pic.width = 320 * r; pic.height = 80 * r; pic.style.width = "100%"; pic.style.aspectRatio = "4 / 1";
  const ctx = pic.getContext("2d"); ctx.scale(r, r);
  const g = ctx.createLinearGradient(0, 0, 0, 80); g.addColorStop(0, "#56607a"); g.addColorStop(0.8, "#c9a184"); g.addColorStop(0.8, "#26313c"); g.addColorStop(1, "#1a222b");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 80);
  if (B) for (let i = 0; i < 6; i++) drawBird(ctx, B.kind, 40 + i * 46, 46 - (i % 2) * 8, 34, i % 3 === 0 ? 0.8 : -0.2);
  const words = el("p", "lf-note-p");
  const flown = B ? (B.heading + S.compass.err + 360) % 360 : 0;
  words.textContent = !B ? "No birds this watch." : st.done ? `A flight of ${BIRDS[B.kind].name}, put to ${L.colonies[st.as].name}${st.off ? ": its line was not plotted" : ""}.`
    : `A flight of ${BIRDS[B.kind].name} (${BIRDS[B.kind].words}), flying about ${fmtCourse(Math.round(flown / 5) * 5)} by the compass at ${W.kind}. Where is their rock?`;
  const rows = [pic, words];
  if (B && !st.done) {
    let as = null;
    const names = el("div", "lf-names"), take = button("Take the line", () => { $("birdsDlg").close(); go({ t: "birds", as }); }, "btn primary lf-take", { disabled: true });
    for (const [i, c] of L.colonies.entries()) {
      const b = button(`${c.name} · ${BIRDS[c.bird].name}`, () => { as = i; for (const x of names.children) x.setAttribute("aria-pressed", String(x === b)); take.disabled = false; }, "lf-mini");
      b.setAttribute("aria-pressed", "false"); names.append(b);
    }
    rows.push(names, take);
  }
  const list = el("table", "lf-alm");
  list.innerHTML = "<thead><tr><th>Colony</th><th>Birds</th><th>Range</th></tr></thead>";
  const tb = el("tbody");
  for (const c of L.colonies) { const tr = el("tr"); tr.append(el("td", null, c.name), el("td", null, BIRDS[c.bird].name), el("td", null, `${c.range} nm`)); tb.append(tr); }
  list.append(tb);
  body.replaceChildren(...rows, el("p", "lf-note-p", "Seabirds fly out to their fishing at dawn and home to their rock at dusk: at dusk the rock lies ahead of their course, at dawn astern."), list);
  if (!$("birdsDlg").open) $("birdsDlg").showModal();
}
$("birdsClose").addEventListener("click", () => $("birdsDlg").close());

// ---------- the land in sight ----------
// Each summit in sight is shown as the skyline round its bearing looks now, the heights stretched as the views are; below are the views
// of the coast's summits as the Sailing Directions draw them. The navigator names the summit and takes its bearing.
function openLand() {
  const L = levelOf(S), W = S.watch, body = $("landBody"), d = skyData(), col = skyColours(d.sun.alt), css = c => `rgb(${c.map(Math.round).join(",")})`;
  learn("land");
  const sky = [css(col.top), css(col.hor)], land = css(landColour(col.hor, d.sun.alt)), sea = css(col.hor.map(x => x * 0.22 + 4));
  const maxAlt = Math.max(0.5, ...L.hills.map(h => viewOf(h, 40).reduce((m, x) => Math.max(m, x), 0)));
  const canvas = (cls, wCss, hCss, drawIt) => { const c = el("canvas", cls), r = Math.min(2, devicePixelRatio || 1); c.width = wCss * r; c.height = hCss * r; c.style.width = "100%"; c.style.aspectRatio = `${wCss} / ${hCss}`; const ctx = c.getContext("2d"); ctx.scale(r, r); drawIt(ctx); return c; };
  const rows = [];
  for (const [at, hs] of (W.hills || []).entries()) {
    if (!hs.seen) continue;
    const look = hillLook(L.hills[at], S.T), az = (look.az + S.compass.err + 360) % 360, span = 30, n = 240, row = el("div", "lf-seen lf-land");
    // sampled finely round the summit, and scaled to fill the frame: a far summit is low, but its shape is what tells it
    const heights = skyline(L, S.T, Array.from({ length: n }, (_, i) => (((look.az - span / 2 + span * i / (n - 1)) % 360) + 360) % 360)).map(x => x.alt);
    const top = Math.max(0.15, ...heights);
    row.append(canvas("lf-view", 320, 90, ctx => drawSkyline(ctx, 320, 90, heights, { scale: 50 / top, horizon: 72, sky, land, sea, marks: [160] })));
    row.append(el("p", "lf-note-p", hs.done ? `A summit bearing ${fmtCourse(hs.bearing)}, taken for ${L.hills[hs.as].name}${hs.off ? ": its line was not plotted" : ""}.` : `The summit marked below, bearing about ${fmtCourse(Math.round(az / 5) * 5)}. Which is it?`));
    if (!hs.done) {
      let as = null;
      const names = el("div", "lf-names"), take = button("Take its bearing", () => { $("landDlg").close(); go({ t: "landmark", at, as }); }, "btn primary lf-take", { disabled: true });
      for (const [i, c] of L.hills.entries()) {
        const b = button(c.name, () => { as = i; for (const x of names.children) x.setAttribute("aria-pressed", String(x === b)); take.disabled = false; }, "lf-mini");
        b.setAttribute("aria-pressed", "false"); names.append(b);
      }
      row.append(names, take);
    }
    rows.push(row);
  }
  const views = el("div", "lf-views");
  for (const h of L.hills) {
    const v = el("figure", "lf-viewcard");
    v.append(canvas("lf-view", 160, 60, ctx => drawSkyline(ctx, 160, 60, viewOf(h, 120, 30), { scale: 40 / maxAlt, horizon: 50, sky: ["#efe6cf", "#efe6cf"], land: "#5b4a34", sea: "#d9cdb0" })),
      el("figcaption", null, `${h.name}, ${Math.round(h.h * 3.281).toLocaleString("en-GB")} ft: ${SHAPE_WORDS[h.shape]}.`));
    views.append(v);
  }
  body.replaceChildren(el("p", "lf-note-p", rows.length ? "The land as it stands now round each summit, its heights stretched as the old views' were, so that the shapes can be told." : "No land is in sight yet."), ...rows, el("h3", "lf-sub", "The Sailing Directions' views, from seaward"), views);
  if (!$("landDlg").open) $("landDlg").showModal();
}
$("landClose").addEventListener("click", () => $("landDlg").close());

// ---------- the menu ----------
function inProgress() { return S && S.phase !== "end" && (S.w > 1 || S.phase !== "ritual" || S.watch.min > 0); }
async function startLevel(id) {
  if (inProgress() && !(await sure("Leave this voyage and start another?", { yes: "New voyage" }))) return;
  begin(id); renderAll();
}
let menuChapter = 0;                             // the chapter the menu is showing (0: the one being sailed)
function openMenu() {
  const body = $("menuBody"), L = levelOf(S), best = read(KEY.best, {}), here = chapterOf(S.level), ch = menuChapter || here || 1;
  body.replaceChildren();
  part(body, "play").append(atlasOn ? action(({ lesson: "The lesson again", test: "Next fix" })[atlas?.kind()] || "A new start", () => { $("menuDlg").close(); atlas?.newStart(); }, "primary")
    : action(S.phase === "end" ? "Sail again" : "A new voyage", () => startLevel(S.level), "primary"));
  // today's start: the Atlas's, the same for everyone (landfall-atlas.js startDaily), counted at its first fix
  const daily = read("landfall:daily", {})[today()];
  if (!IN_FRAME) todayPart(body, { done: daily != null, result: daily == null ? "" : daily ? "★".repeat(daily) : "no stars", play: () => setMode("atlas", "today"), playing: atlasOn && !!atlas?.isDaily() });
  const content = part(body, "content");
  if (!IN_FRAME) content.append(choice("Play", [["campaign", "Campaign"], ["atlas", "Atlas"]], atlasOn ? "atlas" : "campaign", v => { $("menuDlg").close(); setMode(v); }));
  if (atlasOn) atlas?.menuInto(content, again => { if (again) openMenu(); else $("menuDlg").close(); });
  else {
    const chapters = playable(), shown = chapters.find(c => c.n === ch) || chapters[0];
    content.append(choice("Chapter", chapters.map(c => [String(c.n), `${c.n} ${c.name}`]), String(shown.n), v => { menuChapter = Number(v); openMenu(); }));
    // chapters 7 and 8 are lessons on the Atlas's ground (landfall-atlas-lessons.js): choosing one opens the Atlas on it
    content.append(choice(shown.n >= 7 ? "Lesson" : "Voyage", shown.levels.map((id, i) => { const l = levelById(id) || lessonById(id); return [id, `${i + 1} ${l.name}${best[id] ? ` ${"★".repeat(best[id])}` : ""}`]; }), shown.n === here ? S.level : "",
      v => { $("menuDlg").close(); if (lessonById(v)) { menuChapter = shown.n; setMode("atlas", v); } else startLevel(v); }));
  }
  const set = part(body, "settings");
  set.append(volume(v => { if (v) { sound.unlock(); sound.bed(!!S && S.phase !== "end"); sound.day(!!S && isDay() && S.phase !== "end"); } }));
  if (!atlasOn) set.append(choice("View", [["3d", "3D"], ["flat", "Flat"]], stage ? "3d" : "flat", v => { $("menuDlg").close(); setView(v); }));
  const about = part(body, "about");
  if (atlasOn) { atlas?.credit().then(c => c && about.append(line(c))); if (!$("menuDlg").open) $("menuDlg").showModal(); return; }
  about.append(action("Notebook", openNotes, "link"), action("Codex", openCodex, "link"), action("Almanac", openAlmanac, "link"), action("How a sight works", () => openHelp(false), "link"), action("How the sun is taken", () => openHelp(true), "link"), action("Any star, and the intercept", () => openHelp("star"), "link"), action("The lead", () => openHelp("lead"), "link"), action("Lights by their character", () => openHelp("lights"), "link"), action("The lie of the land", () => openHelp("land"), "link"), action("Stars through cloud", () => openHelp("cloud"), "link"), action("Birds and the land", () => openHelp("birds"), "link"), action("Kelvin's machine", () => openHelp("kelvin"), "link"));
  about.append(line(`${L.name}: ${L.lesson}`));
  about.append(line("The stars are the Yale Bright Star Catalogue (NASA data), checked against Hipparcos (ESA). The sun and the sky are our own arithmetic, checked against an independent library. The sea, its coasts and its harbours are invented."));
  if (!$("menuDlg").open) $("menuDlg").showModal();
}
$("menuBtn").addEventListener("click", () => { menuChapter = 0; openMenu(); });
$("menuClose").addEventListener("click", () => $("menuDlg").close());

// ---------- the deck in 3D ----------
const reducedMotion = () => calm();
let worldKey = "", dialSec = -1, deskH = 0;
/** What the scene is told every frame: the sky as the true ship sees it, the weather, the ship's heading and what is picked. */
function pushWorld(now) {
  const d = skyData(), h = help(), W = S.watch, L = levelOf(S), wx = W.weather, sc = stage.scene.S, sun = d.sun;
  const picked = W.picked, fig = h?.figure ? FIGS[h.figure] : null;
  const name = !(picked > 0) ? "" : L.unnamed ? (W.as != null ? `${starLabel(BY_HR.get(W.as))}?` : "?") : starLabel(BY_HR.get(picked));
  const key = `${d.key}|${S.ui.lamp}|${picked}|${h?.ring ?? ""}|${h?.figure ?? ""}|${S.phase}`;
  const clouds = cloudsNow(S);
  Object.assign(sc, {
    headingTo: S.leg ? S.leg.course : 0, sunAlt: sun.alt, sunAz: sun.az, limMag: d.lim, lamp: !!S.ui.lamp || isDay(), day: isDay(), stars: d.stars, clouds,
    weather: wx, swell: L.swell * (wx === "swell" ? 2 : wx === "storm" ? 2.4 : 1), storm: wx === "storm" ? 1 : 0, picked, pickedName: name, figure: fig, ring: h?.ring ?? null,
    sunHidden: isDay() && lookSun(S).cloud, moon: d.moon ? { alt: d.moon.alt, az: d.moon.az, lit: d.moon.lit, waxing: d.moon.waxing } : null,
    light: !isDay() && L.light && W.light?.seen ? { az: bearing([L.light.x - S.T[0], L.light.y - S.T[1]]) } : null,
    lights: !isDay() && L.lights ? L.lights.map((g, i) => ({ az: bearing([g.x - S.T[0], g.y - S.T[1]]), ch: g.ch, off: i * 3.7, seen: !!W.lights?.[i]?.seen })).filter(g => g.seen) : null,
    land: d.land, birds: birdsNow(),
  });
  const c = calendar(sceneJd(S)), sec = c.h * 3600 + c.mi * 60 + c.s;
  if (sec !== dialSec) { dialSec = sec; sc.gmt = `${c.h}:${c.mi}:${c.s}`; }
  if (key !== worldKey) { worldKey = key; stage.refreshSky(); }
  if (clouds.length || sc._clouds) { stage.setClouds(); sc._clouds = clouds.length; }
}
let lastRoll = 0, rollDir = 0, lastPitch = 0, pitchDir = 0, weatherSent = -1;
/** The sea's sound follows the deck: the weather sets the wind, and each extreme of the roll may bring a creak. */
let lastCall = 0;
function soundOfSea() {
  const sc = stage.scene.S, w = windOf(sc.swell, sc.weather);
  if (sc.birds && performance.now() - lastCall > 18000) { lastCall = performance.now(); sound.call(sc.birds.kind); }
  if (Math.abs(w - weatherSent) > 0.02) { weatherSent = w; sound.weather(w); }
  const r = stage.scene.motion.roll, dir = Math.sign(r - lastRoll);
  if (dir && rollDir && dir !== rollDir) sound.roll(Math.abs(lastRoll));
  if (dir) rollDir = dir;
  lastRoll = r;
  // the bow at the bottom of its dip: the bow wave surges
  const p = stage.scene.motion.pitch, pd = Math.sign(p - lastPitch);
  if (pd > 0 && pitchDir < 0 && lastPitch < -0.2) sound.surge(Math.min(1, -lastPitch / 1.5));
  if (pd) pitchDir = pd;
  lastPitch = p;
}
const stageHooks = {
  reduced: reducedMotion,
  unlock: () => sound.unlock(),
  bottom: () => $("desk").offsetHeight,
  canChart, canPick: () => !!S && S.phase === "find" && !paused && !IN_FRAME && !isDay(),
  stars: () => skyData().stars.filter(t => t.vis),
  pick: s => choose(s.hr),
  tapEmpty: () => { if (S && S.phase === "find") { note = ""; renderText(); } },
  chart(kind, x, y) {
    if (kind === "up") { chartDrag = false; return; }
    if (kind === "down") { sound.unlock(); if (!canChart()) return; chartDrag = true; }
    if (chartDrag && canChart()) chartPoint(x, y);
  },
  chartResized(c) { fixedSize.set(c.canvas, { width: c.w, height: c.h, dpr: c.dpr }); chartCv = c.canvas; box.delete(chartCv); retarget(); dirty.chart = true; },
  drawChart: () => drawChartNow(performance.now()),
  prop(id) {
    if (!S || paused || IN_FRAME) return;
    if (id === "log") openLog();
    else if (id === "sextant") { if (moves(S).includes("raise") && !reveal) go({ t: "raise" }); }
    else if (id === "lamp" && !isDay() && S.phase !== "sight") { S.ui.lamp = !S.ui.lamp; renderAll(); }
    else if (id === "chrono") { note = `The chronometer reads ${fmtGmt(sceneJd(S))} GMT, the time at Greenwich.`; renderText(); }
  },
};
const lookLabel = () => {
  const dh = $("desk").offsetHeight; if (dh && dh !== deskH) { deskH = dh; $("app").style.setProperty("--lf-desk", `${dh}px`); }
  const b = $("lookBtn"), down = stage?.isDown(), t = down ? "Sky" : "Chart"; if (b.textContent !== t) { b.textContent = t; b.setAttribute("aria-label", down ? "Look up at the sky" : "Look down at the chart table"); } };
/** Moves the page's loose parts between the flat window and the 3D stage. */
function dress(on) {
  const st = $("stage");
  for (const id of ["hud", "skyNote", "skyBar", "lookBtn", "slate", "cap"]) { const n = $(id); if (!n) continue; if (on) st.append(n); else (id === "slate" || id === "cap" ? $("chartBox") : id === "lookBtn" ? st : $("windowBox")).append(n); }
  $("app").classList.toggle("lf-3d", on); $("app").classList.toggle("over", on);
  st.hidden = !on;
  if (on && full) setFull(false);
}
let viewBusy = false;
/** Where the sextant is raised to: the picked star, or the sun, as the true sky has it. */
const sightTarget = () => { const d = skyData(), W = S.watch; return isDay() ? d.sun : d.stars.find(x => x.hr === W.picked) || { az: 0, alt: 40 }; };
/** Goes to the 3D deck, or back to the flat window. Returns whether 3D is up. */
async function setView(v, remember = true) {
  if (viewBusy) return !!stage;
  const want = v === "3d" && !atlasOn;              // the Atlas draws its own view: no deck behind it
  if (want === !!stage) { if (remember) write(KEY.view, v); return !!stage; }
  viewBusy = true;
  try {
    if (want) {
      let made = null;
      try { made = (await import("./landfall-stage.js")).createStage($("stageGl"), stageHooks); } catch (e) { made = null; console.warn("Landfall: no 3D here, staying flat", e); }
      if (made && atlasOn) { made.dispose(); made = null; }   // the Atlas was opened while the deck loaded
      if (!made) return false;
      stage = made;
      dress(true);
      lookLabel();
      requestAnimationFrame(() => {
        stage.resize();
        if (sxs) { const t = sightTarget(); stage.raise(t.az, t.alt, true); }
        else if (S.phase === "ritual" || S.phase === "steer" || S.phase === "end") { stage.look.pitch = -78; stage.look.az = 0; }
        else { stage.look.pitch = 40; stage.look.az = isDay() ? skyData().sun.az : 0; }
        dirty.chart = true; owed = 4; wake();
      });
    } else {
      const old = stage;
      stage = null;
      dress(false);
      chartCv = flatChart; box.delete(chartCv);
      old.dispose();
      retarget();
    }
    if (remember) write(KEY.view, v);
    dirty.sky = dirty.chart = true; owed = 4; wake();
  } finally { viewBusy = false; }
  return !!stage;
}
$("lookBtn").addEventListener("click", () => { sound.unlock(); stage?.toggleLook(); wake(); });
onDefaultChange(is3D => { if (read(KEY.view, null) == null) setView(is3D ? "3d" : "flat", false); });

// ---------- the frame loop: draws only while something moves ----------
let raf = 0, lastT = 0, lastPersist = 0, lastSky = 0, lastText = 0;
let owed = 0;                                    // pictures to draw even while the game stands still: the view has just changed (the settings tour), or its size has
function wake() { if (!raf && !document.hidden && (!paused || owed) && !atlasOn) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0;
  if (!S || (paused && !owed) || document.hidden) return;
  if (owed) owed--;
  const dt = Math.min(0.25, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  let more = false;
  if (tickClock(dt, now)) { more = true; if (!sxs) dirty.sky = true; }
  if (stepCam(dt)) { more = true; dirty.chart = true; }
  if (reveal) {
    more = true; dirty.chart = true;
    const u = reveal.hold ?? (now - reveal.t0) / 1000;
    if (!reveal.chimed && u > 0.75) { reveal.chimed = true; sound.good(); }
    if (u > 2.4) { reveal = null; retarget(); renderAll(); }
  }
  if (sxs) { more = true; drawScopeNow(now); }
  if (stage) {                                   // the deck: drawn every frame, for the sea and the ship are never still
    pushWorld(now); lookLabel(); soundOfSea();
    if (dirty.chart) { stage.chartChanged(); dirty.chart = false; }
    stage.tick(now);
    more = true;
  } else {
    const skyLive = S.phase === "find" || full || (sideways() && S.phase === "find");
    if (dirty.sky || (skyLive && now - lastSky > 45)) { drawSkyNow(now); lastSky = now; }
    if (skyLive) more = true;
    if (dirty.chart) drawChartNow(now);
  }
  if (S.phase === "find" && now - lastText > 500) { lastText = now; renderText(); }          // the ship's time, the bell and the star's height
  if ((S.phase === "find" || sxs) && now - lastPersist > 3000) { lastPersist = now; persist(); }
  if (more) raf = requestAnimationFrame(frame);
}

// ---------- start up ----------
function fitTop() {
  const app = $("app"), head = app.querySelector(".top");
  app.style.setProperty("--lf-top", `${head.getBoundingClientRect().bottom - app.getBoundingClientRect().top}px`);
}
function resized() {
  fitTop();
  if (sideways() && full) setFull(false);
  box.delete(skyCv); box.delete(chartCv); box.delete(scopeCv);
  dirty.sky = dirty.chart = true;
  owed = 2; wake();
}
new ResizeObserver(() => { fitTop(); dirty.sky = dirty.chart = true; owed ||= 2; wake(); }).observe($("app"));
for (const c of [skyCv, chartCv, scopeCv]) new ResizeObserver(() => { dirty.sky = dirty.chart = true; owed ||= 2; wake(); }).observe(c);
addEventListener("resize", resized);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { sound.pause(); persist(); } else { if (!paused && !atlasOn) sound.resume(); wake(); }
});
addEventListener("pagehide", persist);
onPause(() => { paused = true; sound.pause(); persist(); }, () => { paused = false; if (!atlasOn) sound.resume(); wake(); });

// ---------- the Atlas: real places to master (landfall-atlas.js), in the voyage's place while Play is Atlas ----------
/** Campaign or Atlas; `next` opens the Atlas on a lesson (its id) or today's start ("today"). */
async function setMode(m, next = "") {
  if (!IN_FRAME) write(KEY.mode, m);
  atlasOn = m === "atlas";
  $("app").classList.toggle("lf-atlas-on", atlasOn);
  if (atlasOn) {
    sound.pause(); persist();
    if (stage) await setView("flat", false);       // `want` is false now the Atlas is on, so this takes the deck down
    atlas ||= await import("./landfall-atlas.js");
    atlas.show(next);
  } else {
    atlas?.hide();
    if (!paused) sound.resume();
    if (wants3D(read(KEY.view, null), "3d") && !IN_FRAME) setView("3d", false);
    dirty.sky = dirty.chart = true; wake();
  }
}
document.addEventListener("pointerdown", () => sound.unlock(), { capture: true });

bindSwitcher($("appsBtn"), "landfall");
document.querySelector(".lf-mark").innerHTML = APPS.find(a => a.id === "landfall")?.logo ?? "";

sound.setMuted(false);   // how loud is the app's volume (volume.js)
{
  const raw = (() => { try { return localStorage.getItem(KEY.run); } catch { return null; } })();
  carryCourse();
  S = raw ? restore(raw) : null;
  if (S) S.ui = { ...freshUi(), ...(S.ui || {}) };
  else begin(LEVELS.some(l => l.id === read(KEY.level, "")) ? read(KEY.level, "") : LEVELS[0].id);
}
fitTop();
renderAll();
if (!IN_FRAME && wants3D(read(KEY.view, null), "3d") && read(KEY.mode, "campaign") !== "atlas") setView("3d", false);
if (S.phase === "sight") openScope(true);
else if (S.phase === "book") openBook();
else if (S.phase === "end") showEnd();
if (!IN_FRAME) { sound.bed(S.phase !== "end"); sound.day(isDay() && S.phase !== "end"); }
wake();
if (!IN_FRAME && arrivedForToday()) setMode("atlas", "today");
else if (!IN_FRAME && read(KEY.mode, "campaign") === "atlas") setMode("atlas");

// for tests and debugging
window.__landfall = {
  get stage() { return stage; }, setView, setMode,
  get S() { return S; }, set S(v) { S = v; S.ui = { ...freshUi(), ...(S.ui || {}) }; retarget(); renderAll(); },
  get sxs() { return sxs; }, get view() { return full ? free : view; }, get cam() { return cam; }, get reveal() { return reveal; },
  go, begin, choose, setFull, openScope, closeScope, openMenu, openCodex, openNotes, learn, openAlmanac, openLog, openHelp, openBook, showEnd, renderAll, setDividers, setCourse,
  advance(seconds) { for (let t = 0; t < seconds; t += 0.25) tickClock(0.25, performance.now()); dirty.sky = true; renderAll(); },
  skyData, layout: () => { const b = fit(scopeCv); return sx.layout(b.w, b.h); },
  starAt(hr) { const s = skyData().stars.find(t => t.hr === hr), r = skyCv.getBoundingClientRect(); const p = project(curView(r.width, r.height), s.az, s.alt); return p && [p.x + r.left, p.y + r.top]; },
  frame: () => { lastT = performance.now() - 16; frame(performance.now()); },
  tickClock, waitUntil,
  setDrum(v) { if (sxs) { sxs.exact = v; settleReading(); } },
  /** Stands the reveal still at `u` seconds (a look at it), or lets it run again with no argument. */
  holdReveal(u) { if (reveal) { reveal.hold = u ?? undefined; dirty.chart = true; wake(); } },
};

// ---------- the first visit ----------
// The first watch, on the instruments themselves (it was a sheet of four paragraphs, How a sight works, which stays in the menu).
const atSea = () => !!S && !atlasOn && S.phase !== "end";
const logged = () => /Log ([\d.]+) nm/.exec($("slate").textContent)?.[1] || "";
const act = text => [...$("acts").children].find(b => b.textContent.startsWith(text));
const polarOut = () => !!skyData().stars.find(t => t.hr === POLARIS_HR)?.vis;
/** The pole star on the screen, or the button that turns to it when it is out of sight. */
function polar() {
  const s = skyData().stars.find(t => t.hr === POLARIS_HR), r = skyCv.getBoundingClientRect();
  let p = null;
  if (s && stage) p = stage.screenOf(s.az, s.alt);
  else if (s) { p = project(curView(r.width, r.height), s.az, s.alt); if (p) p = { x: p.x + r.left, y: p.y + r.top }; }
  return p && p.x > 10 && p.x < innerWidth - 10 && p.y > 10 && p.y < $("task").getBoundingClientRect().top ? { ...p, r: 24 } : $("northBtn");
}
/** How far the star stands from the horizon in the eyepiece, in minutes of arc. */
const offBy = () => (sxs && !$("scope").hidden ? Math.abs(sxs.truth - sxs.exact) : Infinity);
const chartMiddle = () => ({ x: 0, y: innerHeight * .22, w: innerWidth, h: innerHeight * .24 });
greet("landfall", {
  ready: () => atSea() && S.phase === "ritual" && !levelOf(S).noon && !levelOf(S).lop,
  on: atSea,
  again: () => { setMode("campaign"); begin(LEVELS[0].id); renderAll(); },
  steps: [
    { say: () => `You're out of sight of land, and don't know quite where. The slate has what the log says: *${logged()} miles* since the last watch.`, at: () => $("slate") },
    { say: () => `Open the dividers to *${logged()}* along the ship's course: drag on the chart, then set it finer with these. *Step off* lays it down.`, at: () => [$("aux"), act("Step off")], keep: chartMiddle, until: () => S.phase !== "ritual" },
    { say: "Now the sky. It's still too light for stars: *Wait* a few minutes at a time, until the pole star comes out.", at: () => act("Wait"), when: () => S.phase === "find" && !polarOut(), until: () => S.phase !== "find" || polarOut() },
    { say: "There it is, the *pole star*, ringed. It stands as high as you are far north. Tap it.", at: polar, when: () => S.phase === "find", until: () => S.phase !== "find" || S.watch.picked === POLARIS_HR },
    { say: "Raise the *Sextant* to measure how high it stands.", at: () => act("Sextant"), when: () => S.phase === "find", until: () => S.phase !== "find" },
    { say: "Drag up or down in the eyepiece until the star sits on the horizon. It bobs with the swell: let it swing evenly above and below.", at: () => $("scopeCv"), dock: true, when: () => S.phase === "sight", until: () => S.phase !== "sight" || offBy() < 1 || sxs?.st.marks.length > 0 },
    { say: "Now *Mark* it as it touches. Three marks, averaged, beat one.", at: () => $("markBtn"), when: () => S.phase === "sight", until: () => S.phase !== "sight" || sxs?.st.marks.length > 0 },
    { say: "Mark again if you like, then *Read it*.", at: () => $("readBtn"), keep: () => $("markBtn"), when: () => S.phase === "sight", until: () => S.phase !== "sight" },
    { say: "The almanac turns the reading into your latitude. *Plot* it.", at: () => $("plotBtn"), when: () => S.phase === "book" || $("bookDlg").open, until: () => S.phase !== "book" },
    { say: "The fog has gone but for a strip along that latitude: you're somewhere in it. Steer for the landfall on the chart, then *Sail* to the next watch.", at: () => [$("aux"), act("Sail")], keep: chartMiddle, when: () => S.phase === "steer", next: true, until: () => S.phase !== "steer" },
  ],
});
