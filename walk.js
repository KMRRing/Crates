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
// done: a line shown a moment once `until` comes true, before the next step. begin: run as the step comes up (a step about the
// board as it then is works out its target there, a hint's next deduction say), and `say` may be a function read after it.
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

const TICK = 120, DONE_FOR = 1500;
let live = null;   // the walk on screen: one at a time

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
const targetsOf = step => {
  let t;
  try { t = step.at ? step.at() : null; } catch { t = null; }
  return (Array.isArray(t) ? t : [t]).map(rectOf).filter(Boolean);
};

/**
 * Starts a game's walk `id` unless it has been walked (or `force`): the steps one after another. Returns { stop, next } (a no-op
 * where there is no page, in a watching frame, or once walked). `onEnd(finished)` is told when it ends: true when the last step
 * was reached, false when skipped or stopped. `on` says whether the walk still belongs on screen (the level it teaches is the one
 * in play): when it stops being so the walk goes, not kept as walked, to come back with its level.
 */
export function walk(game, id, steps, { force = false, onEnd = () => {}, on = () => true } = {}) {
  const none = { stop() {}, next() {}, get active() { return false; } };
  if (typeof document === "undefined" || IN_FRAME || !steps.length || (!force && walked(game, id))) return none;
  if (live?.active && live.game === game && live.id === id) return live;   // asked again while it runs (a page that redraws): the one on screen
  live?.stop();
  const layer = document.createElement("div"), bubble = document.createElement("div"), say = document.createElement("p"), row = document.createElement("div");
  const count = document.createElement("span"), skip = document.createElement("button"), next = document.createElement("button");
  layer.className = "walk";
  layer.classList.toggle("walk-calm", calm());
  bubble.className = "walk-say";
  bubble.setAttribute("role", "status");
  bubble.setAttribute("aria-live", "polite");
  row.className = "walk-row";
  count.className = "walk-count";
  skip.type = next.type = "button";
  skip.className = "btn walk-skip";
  next.className = "btn primary walk-next";
  skip.textContent = "Skip";
  row.append(count, skip, next);
  bubble.append(say, row);
  layer.append(bubble);
  document.body.append(layer);
  let at = -1, rings = [], timer = 0, waitDone = 0, ended = false;
  const finish = (done, keep = true) => {
    if (ended) return;
    ended = true;
    clearInterval(timer);
    clearTimeout(waitDone);
    removeEventListener("pointerup", soon, true);
    removeEventListener("keyup", soon, true);
    removeEventListener("resize", place);
    layer.remove();
    if (live === handle) live = null;
    if (keep) markWalked(game, id);
    onEnd(done);
  };
  const show = k => {
    at = k;
    if (at >= steps.length) { finish(true); return; }
    const s = steps[at];
    try { s.begin?.(); } catch { /* a step that can't make itself up still shows */ }
    say.textContent = typeof s.say === "function" ? s.say() : s.say;
    count.textContent = `${at + 1} / ${steps.length}`;
    next.hidden = !!s.until;
    next.textContent = at === steps.length - 1 ? "Play" : "Next";
    skip.hidden = at === steps.length - 1 && !s.until;
    bubble.classList.remove("walk-ok");
    place();
  };
  /** Rings the step's targets, and puts the bubble at the edge of the screen away from them (the bottom with none). */
  function place() {
    if (ended || at < 0 || at >= steps.length) return;
    const boxes = waitDone ? [] : targetsOf(steps[at]);
    while (rings.length < boxes.length) { const r = document.createElement("div"); r.className = "walk-ring"; layer.prepend(r); rings.push(r); }
    rings.forEach((r, k) => {
      const b = boxes[k];
      r.hidden = !b;
      if (b) Object.assign(r.style, { left: `${b.x - 4}px`, top: `${b.y - 4}px`, width: `${b.w + 8}px`, height: `${b.h + 8}px` });
    });
    const H = innerHeight, W = innerWidth, bh = bubble.offsetHeight, bw = bubble.offsetWidth;
    const mid = boxes.length ? (Math.min(...boxes.map(b => b.y)) + Math.max(...boxes.map(b => b.y + b.h))) / 2 : 0;
    bubble.style.top = `${mid < H * 0.5 ? H - bh - 12 : 12}px`;
    bubble.style.left = `${Math.max(8, (W - bw) / 2)}px`;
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
    if (!ok) { place(); return; }
    if (s.done) {
      say.textContent = s.done;
      bubble.classList.add("walk-ok");
      waitDone = setTimeout(() => { waitDone = 0; show(at + 1); }, DONE_FOR);
      place();
    } else show(at + 1);
  }
  const soon = () => setTimeout(check, 60);
  skip.addEventListener("click", () => finish(false));
  next.addEventListener("click", () => show(at + 1));
  addEventListener("pointerup", soon, true);
  addEventListener("keyup", soon, true);
  addEventListener("resize", place);
  timer = setInterval(check, TICK);
  const handle = { game, id, stop: () => finish(false), next: () => show(at + 1), get active() { return !ended; } };
  live = handle;
  show(0);
  return handle;
}
