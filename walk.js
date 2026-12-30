// A level's walkthrough: the player is shown, one step at a time, what to do, and does it. Korbi, 20 Dec 2026: "make sure that
// the levels are instructive, user should get literally walked through what they need to do step by step ... currently the
// instructions are a bit thin".
// Each step rings the thing it is about, says what to do, and waits: for it to be done (`until`, checked as the player plays) or,
// where there is only something to read, for Next. The game stays live under it and nothing is done for the player. A walk done
// or skipped is kept under the game's own prefix (`<game>:walked`, so it syncs like the game) and not shown again; a watching
// frame shows none. Only style.css tokens; the ring's pulse stops when motion is calmed.
//
//   walk("bridges", "l1", [
//     { say: "Each number is how many bridges its island needs.", at: () => islandEl(0) },
//     { say: "Drag from this island to that one.", at: () => [rectOf(a), rectOf(b)], until: () => S.bridges.length > 0, done: "A bridge." },
//   ]);
// at: an element, a rect { x, y, w, h } or a point { x, y, r } in page pixels, a list of them (each ringed), or nothing (no ring).
// done: a line shown a moment once `until` comes true, before the next step (a function may return none). begin: run as the step comes up (a step about the
// board as it then is works out its target there, a hint's next deduction say), and `say` may be a function read after it.
// keep: what else the bubble leaves uncovered (the keys the step's move needs), given as `at` is, without a ring. with: a control
// shown in the bubble under its words (a setting, in settings-tour.js); note(text) of the handle writes a line under it. title: a
// name over the words. end: run as the step goes, whichever way; the next waits for what it promises. *Words* between stars are set bold.
// The bubble goes where it covers least: never the targets, then the page's own buttons (30 Dec 2026, the audit: at the edge of the
// screen it sat on the very tray its next step asked for). dock: the bottom of the screen, or the top when the target is down there:
// for a run of steps about the board as a whole, where a bubble that moves about is worse than one over the buttons. While a dialog
// is open the walk waits out of sight, unless the step is about something in that dialog: then it is shown there (a modal dialog
// covers everything outside it). next: Next beside an `until`, for a step whose moment may be a while coming, and for a last step that
// sends the player off to play: its Play takes the bubble off the board, and the level done without it ends the walk all the same. when: the step is
// passed over unless this says true as it comes up (what it is about may never happen). hold: the game stands still while the step
// is read (menu.js's pause), for a game with a clock.
import { calm } from "./motion.js";

// suite.js's IN_FRAME (a frame of a partner's watching page, which shows and writes nothing), read from the address as it reads
// it: the walks stay light enough for Node's tests, which can't load the suite
const IN_FRAME = typeof location !== "undefined" && ((q => q.has("watch") && q.has("frame"))(new URLSearchParams(location.search)));

const keyOf = game => `${game}:walked`;
const readDone = game => { try { const v = JSON.parse(localStorage.getItem(keyOf(game))); return Array.isArray(v) ? v : []; } catch { return []; } };
/** Whether a game's walk has been done or skipped. */
export const walked = (game, id) => readDone(game).includes(id);
/** Notes a walk as done (or skipped), so it isn't shown again. */
export function markWalked(game, id) {
  if (IN_FRAME || walked(game, id)) return;
  try { localStorage.setItem(keyOf(game), JSON.stringify([...readDone(game), id])); } catch { /* private mode */ }
}
/** Lets a walk be shown again (a menu's How to play). */
export function forgetWalk(game, id) {
  if (IN_FRAME) return;
  try { localStorage.setItem(keyOf(game), JSON.stringify(readDone(game).filter(x => x !== id))); } catch { /* private mode */ }
}

const TICK = 120;
const readFor = line => Math.max(1500, line.length * 45);                   // ms a line said as a step is done stays up: long enough to be read
// A finger on the page: a step done by a drag ends once it is lifted, so the bubble doesn't move under it, and the next step finds
// the board as the drag leaves it.
let finger = false;
if (typeof addEventListener === "function") {
  addEventListener("pointerdown", () => { finger = true; }, true);
  for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { finger = false; }, true);
  addEventListener("pointermove", e => { if (!e.buttons) finger = false; }, true);          // lifted off the page
}
let live = null;   // the walk on screen: one at a time
const skipped = new Set();                                                 // games whose walk was skipped on this visit
/** Whether a game's walk was skipped on this visit (it is noted as walked either way). */
export const skippedNow = game => skipped.has(game);

/** Where a target is on the page: a rect { x, y, w, h }, or null (gone, hidden, or none). */
function rectOf(t) {
  if (!t) return null;
  if (typeof t.getBoundingClientRect === "function") {
    const r = t.getBoundingClientRect();
    return r.width || r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  }
  if (!Number.isFinite(t.x) || !Number.isFinite(t.y)) return null;
  if (Number.isFinite(t.w) && Number.isFinite(t.h)) return { x: t.x, y: t.y, w: t.w, h: t.h };
  const r = t.r ?? 20;                                                    // a point: ringed r pixels round
  return { x: t.x - r, y: t.y - r, w: 2 * r, h: 2 * r };
}
const listOf = fn => { let t; try { t = fn ? fn() : null; } catch { t = null; } return (Array.isArray(t) ? t : [t]).filter(Boolean); };
const boxesOf = fn => listOf(fn).map(rectOf).filter(Boolean);
const targetsOf = step => boxesOf(step.at);
const targetElements = step => listOf(step.at).filter(t => typeof t.getBoundingClientRect === "function");

/** Scrolls a target into its own scroller's view (a panel's button below the fold), and nothing else: the page never scrolls, and a box that only clips is left alone. */
function bringIn(t) {
  for (let p = t.parentElement; p && p !== document.body; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
    const a = t.getBoundingClientRect(), b = p.getBoundingClientRect(), under = a.bottom + EDGE - b.bottom, over = b.top + EDGE - a.top;
    if (under > 0) p.scrollTop += Math.min(under, a.top - b.top); else if (over > 0) p.scrollTop -= over;
  }
}

/** The screen's height, less a phone's keyboard while one is up (it covers the page without shrinking it). */
const heightNow = () => { const v = window.visualViewport; return v && v.scale <= 1.01 ? Math.min(innerHeight, v.height + v.offsetTop) : innerHeight; };
const GAP = 12, EDGE = 8, GRID = 12;                                        // px: from a target, from the screen's edge, between the places tried
const shared = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/**
 * Where a bubble w × h covers least: the targets first of all, then what the step needs (`kept`), then the page's buttons, its cards
 * and pictures, its words; of equal places the nearest to the target, and the one it was in (`was`) before a change that matters little.
 */
function bestSpot(targets, kept, w, h, was) {
  const W = innerWidth, H = heightNow(), area = Math.max(1, w * h);
  const visible = sel => [...document.querySelectorAll(sel)].map(rectOf).filter(r => r && r.y < H && r.y + r.h > 0 && r.w * r.h < W * H * .5);
  const buttons = visible("#app button, #app input, #app select, #app [role=button], #app a[href]"), things = visible("#app [role=img], #app .cd, #app img, #app canvas, #app svg").filter(r => r.w > 24 && r.h > 24), words = visible("#app .top, #app h1, #app h2, #app p");
  const xs = W >= 700 ? [(W - w) / 2, EDGE, W - w - EDGE, ...targets.slice(0, 1).flatMap(t => [t.x + t.w + GAP, t.x - w - GAP, t.x + t.w / 2 - w / 2])] : [(W - w) / 2];
  const ys = [];
  for (let y = EDGE; y <= H - h - EDGE; y += GRID) ys.push(y);
  ys.push(Math.max(EDGE, H - h - EDGE));
  const mid = targets.length ? { x: targets.reduce((n, t) => n + t.x + t.w / 2, 0) / targets.length, y: targets.reduce((n, t) => n + t.y + t.h / 2, 0) / targets.length } : { x: W / 2, y: H };
  const cost = (x, y) => {
    const me = { x, y, w, h }, near = { x: x - GAP / 2, y: y - GAP / 2, w: w + GAP, h: h + GAP };
    const over = (list, box) => list.reduce((n, t) => n + shared(t, box), 0) / area;
    return 400 * over(targets, near) + 120 * over(kept, near) + 8 * over(buttons, me) + 3 * over(things, me) + 2 * over(words, me)
      + Math.hypot(x + w / 2 - mid.x, y + h / 2 - mid.y) / Math.hypot(W, H) + (was && Math.abs(was.x - x) < GRID && Math.abs(was.y - y) < GRID ? -.35 : 0);
  };
  let best = null;
  for (const x of xs) {
    if (x < EDGE - 1 || x + w > W - EDGE + 1) continue;
    for (const y of ys) { const c = cost(x, y); if (!best || c < best.c) best = { x, y, c }; }
  }
  return best ? { x: Math.round(best.x), y: Math.round(best.y) } : { x: Math.max(EDGE, Math.round((W - w) / 2)), y: EDGE };
}
/** The bottom of the screen, or the top when a target is under it there; `was` (at the top or not) once the target has gone, so a button switched off doesn't move it. */
function docked(targets, w, h, was = null) {
  const x = Math.round(Math.max(EDGE, (innerWidth - w) / 2)), low = Math.round(heightNow() - h - GAP), at = y => targets.reduce((n, t) => n + shared(t, { x, y, w, h }), 0);
  const up = was ?? at(low) > at(GAP);
  return { x, y: up ? GAP : low, up };
}
/** A step's words with *these* in bold, as nodes. */
const boldly = text => String(text).split(/\*([^*]+)\*/).map((t, i) => { if (i % 2 === 0) return document.createTextNode(t); const b = document.createElement("b"); b.textContent = t; return b; });

/**
 * Starts a game's walk `id` unless it has been walked (or `force`): the steps one after another. Returns { stop, next, note } (a
 * no-op where there is no page, in a watching frame, or once walked). `onEnd(finished)` is told when it ends: true when the last
 * step was reached, false when skipped or stopped. `on` says whether the walk still belongs on screen (the level it teaches is the
 * one in play): when it stops being so the walk goes, not kept as walked, to come back with its level. `last` is the last step's
 * button; `keep: false` doesn't note it as walked however it ends (a caller that keeps its own note).
 */
export function walk(game, id, steps, { force = false, onEnd = () => {}, on = () => true, last = "Play", keep: noted = true } = {}) {
  const none = { stop() {}, next() {}, note() {}, get active() { return false; } };
  if (typeof document === "undefined" || IN_FRAME || !steps.length || (!force && walked(game, id))) return none;
  if (live?.active && live.game === game && live.id === id) return live;   // asked again while it runs (a page that redraws): the one on screen
  live?.stop();
  const make = (tag, cls) => { const n = document.createElement(tag); n.className = cls; return n; };
  const layer = make("div", "walk"), bubble = make("div", "walk-say"), title = make("b", "walk-title"), say = make("p", ""), slot = make("div", "walk-with"), under = make("p", "walk-note");
  const row = make("div", "walk-row"), count = make("span", "walk-count"), skip = make("button", "btn walk-skip"), next = make("button", "btn primary walk-next");
  layer.classList.toggle("walk-calm", calm());
  bubble.setAttribute("role", "status");
  bubble.setAttribute("aria-live", "polite");
  skip.type = next.type = "button";
  skip.textContent = "Skip";
  row.append(count, skip, next);
  bubble.append(title, say, slot, under, row);
  layer.append(bubble);
  document.body.append(layer);
  let at = -1, rings = [], timer = 0, waitDone = 0, ended = false, spot = { key: "" }, since = 0, brought = null, making = false;                       // making: a step is being put together, so the bubble isn't placed by half of it
  const holds = fn => { try { return !!fn(); } catch { return false; } };
  const leave = () => { try { return steps[at]?.end?.(); } catch (e) { console.error(e); return undefined; } };
  const finish = (done, keep = true) => {
    if (ended) return;
    leave();
    ended = true;
    clearInterval(timer);
    clearTimeout(waitDone);
    removeEventListener("pointerup", soon, true);
    removeEventListener("keyup", soon, true);
    removeEventListener("resize", resized);
    layer.removeAttribute("open");                                          // (told apart from its removal: menu.js watches the attribute)
    layer.remove();
    if (live === handle) live = null;
    if (keep && noted) markWalked(game, id);
    if (keep && !done) skipped.add(game);
    onEnd(done);
  };
  /** Step k; after the end of the one before, which may take a moment (a promise: the board a setting changed coming back). */
  const show = k => {
    making = true;
    const gone = leave();
    if (!gone?.then) { put(k); return; }
    at = -1;
    next.disabled = true;
    Promise.race([gone, new Promise(late => setTimeout(late, 4000))]).catch(console.error).then(() => { next.disabled = false; put(k); });
  };
  const put = k => {
    if (ended) return;                                                      // the step's end stopped the walk itself
    while (k < steps.length && steps[k].when && !holds(steps[k].when)) k++;
    at = k;
    since = performance.now();
    brought = null;
    if (at >= steps.length) { finish(true); return; }
    const s = steps[at];
    layer.toggleAttribute("open", !!s.hold);
    under.textContent = "";
    try { s.begin?.(handle); } catch (e) { console.error(e); }              // a step that can't make itself up still shows
    if (ended || at !== k) { making = false; return; }
    let control = null;
    try { control = s.with?.(handle) || null; } catch (e) { console.error(e); }
    slot.replaceChildren(...(control ? [control] : []));
    title.textContent = s.title || "";
    say.replaceChildren(...boldly(typeof s.say === "function" ? s.say() : s.say));
    count.textContent = steps.length > 1 ? `${at + 1} / ${steps.length}` : "";
    next.hidden = !!s.until && !s.next;
    next.textContent = at === steps.length - 1 ? last : "Next";
    skip.hidden = at === steps.length - 1 && !next.hidden;
    bubble.classList.remove("walk-ok");
    making = false;
    place(true);
  };
  /** The open modal dialog the page is behind, or null. */
  const dialogOver = () => [...document.querySelectorAll("dialog[open]")].filter(d => { try { return d.matches(":modal"); } catch { return true; } }).pop() || null;
  /** Rings the step's targets, and puts the bubble where it covers least of them and of the page's buttons. */
  function place(fresh = false) {
    if (ended || making || at < 0 || at >= steps.length) return;
    // a dialog over the page: the walk waits, or goes into it when that is where its step is
    const over = dialogOver(), inIt = over && targetElements(steps[at]).some(t => over.contains(t));
    layer.hidden = !!over && !inIt;
    const home = inIt ? over : document.body;
    if (layer.parentNode !== home) home.append(layer);
    if (layer.hidden) return;
    // once, as the step comes up (or its target does), and again if the game draws that anew at once: after that the player scrolls
    const first = waitDone ? null : targetElements(steps[at])[0];
    if (first && first !== brought && (!brought || performance.now() - since < 1500)) { brought = first; bringIn(first); }
    const boxes = waitDone ? [] : targetsOf(steps[at]);
    while (rings.length < boxes.length) { const r = document.createElement("div"); r.className = "walk-ring"; layer.prepend(r); rings.push(r); }
    rings.forEach((r, k) => {
      const b = boxes[k];
      r.hidden = !b;
      if (!b) return;
      const x = Math.max(3, b.x - 4), y = Math.max(3, b.y - 4), right = Math.min(innerWidth - 3, b.x + b.w + 4), foot = Math.min(innerHeight - 3, b.y + b.h + 4);   // a target as wide as the screen keeps its ring on it
      Object.assign(r.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(0, right - x)}px`, height: `${Math.max(0, foot - y)}px` });
    });
    const size = `${at} ${innerWidth}x${heightNow()} ${bubble.offsetWidth}x${bubble.offsetHeight} ${boxes.map(b => `${Math.round(b.x / 16)},${Math.round(b.y / 16)}`).join(" ")}`;
    if (!fresh && size === spot.key) return;                                // nothing has moved: stay where it is
    const kept = waitDone ? [] : boxesOf(steps[at].keep), where = steps[at].dock ? docked(boxes, bubble.offsetWidth, bubble.offsetHeight, spot.step === at && !boxes.length ? spot.up : null) : bestSpot(boxes, kept, bubble.offsetWidth, bubble.offsetHeight, spot.key ? spot : null);
    spot = { ...where, key: size, step: at };
    bubble.style.top = `${where.y}px`;
    bubble.style.left = `${where.x}px`;
  }
  /** Whether the step in hand has been done: then its line, a moment, and the next. */
  function check() {
    if (ended) return;
    let here = true;
    try { here = on(); } catch { here = false; }
    if (!here) { finish(false, false); return; }
    if (waitDone || at < 0 || at >= steps.length) return;
    const s = steps[at];
    let ok = false;
    try { ok = !!s.until && !!s.until(); } catch { ok = false; }
    if (!ok || finger) { place(); return; }
    const well = typeof s.done === "function" ? s.done() : s.done;
    if (well) {
      say.replaceChildren(...boldly(well));
      under.textContent = "";
      bubble.classList.add("walk-ok");
      waitDone = setTimeout(() => { waitDone = 0; show(at + 1); }, readFor(well));
      place(true);
    } else show(at + 1);
  }
  const soon = () => setTimeout(check, 60);
  skip.addEventListener("click", () => finish(false));
  next.addEventListener("click", () => show(at + 1));
  addEventListener("pointerup", soon, true);
  addEventListener("keyup", soon, true);
  const resized = () => place(true);
  addEventListener("resize", resized);
  timer = setInterval(check, TICK);
  const handle = {
    game, id, steps, stop: () => finish(false), next: () => show(at + 1), get active() { return !ended; }, get at() { return at; }, get bubble() { return bubble; },
    /** Another control in the bubble, in place of the one it has. */
    control(node) { if (!ended) { slot.replaceChildren(node); place(true); } },
    /** A line under the step's words and its control ("" takes it away). */
    note(text) { if (ended) return; under.replaceChildren(...boldly(text)); place(true); },
  };
  live = handle;
  show(0);
  return handle;
}
/** One box round several elements, for a step about them all. */
export function around(list) {
  const b = [...list].map(rectOf).filter(Boolean);
  if (!b.length) return null;
  const x = Math.min(...b.map(r => r.x)), y = Math.min(...b.map(r => r.y));
  return { x, y, w: Math.max(...b.map(r => r.x + r.w)) - x, h: Math.max(...b.map(r => r.y + r.h)) - y };
}
/** The page's button that reads `text`, or starts with it, for a step's `at` (null while it isn't there). */
export const button = text => [...document.querySelectorAll("#app button")].find(b => b.offsetParent && b.textContent.trim().toLowerCase().startsWith(text.toLowerCase())) || null;
/** The walk on screen, or null: for another module that must not start one over it, and for the tests. */
export const walkNow = () => (live?.active ? live : null);
if (typeof window !== "undefined") window.__walk = walkNow;
