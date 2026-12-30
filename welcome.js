// A game's first visit. Korbi, 30 Dec 2026: "Each game should have the user be eased into it with on screen tutorials. For the
// complex games like chess, the onscreen tutorials pop should ask if the user wants to do the lessons, and then walks the user
// through all the settings with animated view showing what it changes if it is a visual change".
// Every game calls greet() once, when its page is set up:
//   greet("mines", { steps: [ … walk.js's steps … ] })                       a walk on the board itself, then the settings if it has its own
//   greet("solitaire", { lessons: course, controls: [ … ], fresh })          a game with a course: a pop-up offers the lessons, then,
//                                                                             whichever is chosen, how the table is worked and every setting
// Each part is shown once, kept in <game>:walked with the level walks (so it syncs, and starting a game over brings it back), and
// is one tap away again in the menu: How to play, and Show me the settings.
// Not at a table, in a party, a room or a partner's watching frame, nor over a link to one thing (a lesson, a kept position): the
// people at a table are waiting. In random mode the settings wait for a visit of your own.
import { walk, walked, markWalked, forgetWalk, walkNow, skippedNow } from "./walk.js";
import { tour, resumePoint } from "./settings-tour.js";
import { setGuide } from "./menu.js";
import { IN_FRAME } from "./suite.js";
import { progressOf } from "./course.js";
import { runOf } from "./random-core.js";

const QUIET = ["party", "room", "table", "watch", "lan", "coop", "learn", "moves", "lesson", "new", "code", "board"];
const alone = () => { const q = new URLSearchParams(location.search); return !IN_FRAME && !QUIET.some(k => q.has(k)); };
const inRandom = () => { try { return !!runOf(sessionStorage.getItem("suite:random-run")); } catch { return false; } };

/** Once the page has drawn, nothing is loading and no dialog is over it (`ready()`, the game's own word that its board is there). */
function settled(ready) {
  return new Promise(done => {
    let good = 0;
    const timer = setInterval(() => {
      const root = document.documentElement;
      let ok = root.classList.contains("ready") && !root.classList.contains("busy") && !document.hidden && !document.querySelector("dialog[open]") && !walkNow();
      if (ok && ready) try { ok = !!ready(); } catch { ok = false; }
      good = ok ? good + 1 : 0;
      if (good >= 3) { clearInterval(timer); done(); }        // three looks running, a third of a second: a page that opens a dialog of its own does it by then
    }, 120);
  });
}
/** When fn() comes true, looked at twice a second. */
const until = fn => new Promise(done => { const look = () => { let ok = false; try { ok = !!fn(); } catch { ok = false; } if (ok && !walkNow()) done(); else setTimeout(look, 500); }; look(); });
const closed = dlg => new Promise(done => dlg.addEventListener("close", () => done(), { once: true }));

/** The game stands still, as when its menu is open (menu.js), until the function returned is called; a page that never settles goes on by itself. */
function standStill(most = 12000) {
  const still = document.createElement("div");
  still.className = "walk";
  still.hidden = true;
  document.body.append(still);
  still.setAttribute("open", "");                              // once it is on the page: menu.js watches the attribute
  const release = () => { still.removeAttribute("open"); still.remove(); };
  setTimeout(release, most);
  return release;
}
/** Walks each of a game's moments as it comes, once. */
function watch(game, moments, on) {
  const timer = setInterval(() => {
    const left = moments.filter(m => !walked(game, m.id));
    if (!left.length) { clearInterval(timer); return; }
    if (walkNow() || document.hidden) return;
    const m = left.find(m => { try { return !!m.when(); } catch { return false; } });
    if (m) walk(game, m.id, typeof m.steps === "function" ? m.steps() : m.steps, { on, onEnd: through => { if (!through && skippedNow(game)) pass(game, moments); } });
  }, 250);
}
/** A player who skips the walk is spared the rest of it. */
const pass = (game, moments) => { for (const m of moments) markWalked(game, m.id); };

/** The pop-up that offers the lessons. Resolves true for the lessons, false for "I know how to play". */
function offer({ name, logo, blurb, done, of, chapters }) {
  return new Promise(resolve => {
    const dlg = document.createElement("dialog"), make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    dlg.className = "welcome pauses";
    dlg.setAttribute("aria-label", name);
    const mark = make("div", "welcome-logo"), yes = make("button", "btn primary wide", done ? "Go on with the lessons" : "Start the lessons"), no = make("button", "btn wide", "I know how to play");
    mark.innerHTML = logo || "";
    yes.type = no.type = "button";
    const answer = v => { dlg.returnValue = v ? "yes" : "no"; dlg.close(); };
    yes.addEventListener("click", () => answer(true));
    no.addEventListener("click", () => answer(false));
    dlg.append(mark, make("h2", "welcome-name", name), make("p", "welcome-say", blurb),
      make("p", "welcome-more", done ? `You've done ${done} of its ${of} lessons.` : `${of} short lessons: ${chapters}`), yes, no, make("p", "welcome-foot", "They stay in the menu."));
    dlg.addEventListener("close", () => { dlg.remove(); resolve(dlg.returnValue === "yes"); }, { once: true });
    document.body.append(dlg);
    dlg.showModal();
    yes.focus({ preventScroll: true });
  });
}

/**
 * A game's first visit, and its two entries in the menu.
 *   steps     a walk on the board (walk.js): a game without lessons, or one whose first round is played with it; an array, or a
 *             function read when the board is there
 *   lessons   its course, as createCourse gives it ({ open(), course, id, dialog }), for a game with one
 *   blurb     what the game is, in a sentence, for the pop-up
 *   controls  steps on how this table is worked, for someone who knows the game (before its settings); a function when they
 *             depend on what is dealt
 *   fresh()   nothing has been played yet: a setting that deals again may be shown on the board
 *   trial()   puts the board being played aside, so that setting may be shown after all, and returns what puts it back
 *   ready()   the board is there to point at
 *   idle()    the settings may be shown now: a game with a run against the clock shows them once it is over
 *   again()   puts the game where the walk can be taken again (a new deal, when the last is over)
 *   on()      the walk still belongs on screen
 *   id        the walk's name, when the game kept one before this
 *   moments   parts of the walk that wait for their moment (your first turn at a table, the first claim made at you): [{ id, when(),
 *             steps, late }], each shown once, as it comes; the settings follow the last of them that isn't `late`
 *   hold      the game stands still from the start until the first step is up: for a table where the computer players move first
 *   taught()  for a game that teaches its first round itself (a walk it starts with its first level, a coach, a lesson): that this is
 *             done. The settings follow it; replay() goes back to that first round, for the menu's How to play
 *   spots     { label: () => where on the page that setting shows }, for the tour's ring (settings-tour.js)
 *   app       its tile on the games screen (its name and logo), where that isn't `game`
 */
export function greet(game, { steps = null, lessons = null, blurb = "", controls = [], fresh = () => false, ready = null, again = null, on = () => true, id = "first", app = game, spots = {}, trial = null, idle = null, moments = [], hold = false, taught = null, replay = null } = {}) {
  if (typeof document === "undefined" || IN_FRAME) return;
  const stepsNow = () => (typeof steps === "function" ? steps() : steps) || [];
  const lead = () => (typeof controls === "function" ? controls() : controls) || [];
  const settings = (more = {}) => tour(game, { fresh, spots, trial, ...more });
  if (moments.length) taught ||= () => moments.every(m => m.late || walked(game, m.id));
  setGuide({
    play: replay ? () => { forgetWalk(game, id); replay(); }
      : steps ? async () => {
        for (const m of moments) forgetWalk(game, m.id);
        await again?.();
        await settled(ready);
        walk(game, id, stepsNow(), { force: true, on, onEnd: through => (through ? watch(game, moments, on) : pass(game, moments)) });
      } : null,
    settings: () => settings({ every: true }),
  });
  if (!alone()) return;
  const release = hold && steps && !walked(game, id) ? standStill() : () => {};
  (async () => {
    const from = resumePoint(game);
    await settled(ready);
    if (from) { await settings({ from }); markWalked(game, "settings"); return; }      // a setting reloaded the page: the tour goes on from it
    if (lessons && !walked(game, "offer")) {
      const { done, of, next } = progressOf(lessons.id, lessons.course);
      if (done < of) {
        // (fetched here: apps.js loads menu.js, and a page that reads it at start-up stops in Safari; menu.js, 5 Nov 2026)
        const tile = (await import("./apps.js")).APPS.find(a => a.id === app);
        const wants = await offer({ name: tile?.name || lessons.course.title, logo: tile?.logo, blurb, done, of, chapters: lessons.course.chapters.map(c => c.title).join(" · ") });
        markWalked(game, "offer");
        if (wants) { lessons.open(next?.lesson.id); await closed(lessons.dialog); }      // straight into the first one still to do; its arrow leads to them all
        await settled(ready);
      } else markWalked(game, "offer");
    }
    if (stepsNow().length && !walked(game, id)) {
      const through = await new Promise(done => { const h = walk(game, id, stepsNow(), { on, onEnd: done }); release(); if (!h.active) done(false); });
      if (!through) { if (skippedNow(game)) pass(game, moments); return; }     // skipped, or its level left: the settings another time
      await settled(lessons && ready);                        // at once, whatever the game shows by now; a game with lessons is pointed at again
    }
    release();
    watch(game, moments, on);
    if (taught && !walked(game, "settings")) {
      await until(taught);
      if (skippedNow(game)) return;
      await settled();
    }
    if (idle && !walked(game, "settings")) { await until(idle); await settled(); }
    if (!walked(game, "settings") && !inRandom() && (lessons || taught || walked(game, id))) {
      await settings({ lead: lessons ? lead() : [] });
      markWalked(game, "settings");
    }
  })().catch(e => { release(); console.error(e); });
}
