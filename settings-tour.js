// A game's settings, shown one at a time over the game: the setting's name, what it does, the control itself, and, where it changes
// how the game looks, the change played on the board there and then. Korbi, 30 Dec 2026: "walks the user through all the settings
// with animated view showing what it changes if it is a visual change like solitaire moving cards to right".
// It reads the game's own menu (every row of its Content, Settings and own parts), so a setting added to a menu is in the tour the
// day it is added; what each one does is said in settings-words.js, and tests/welcome.mjs fails on a setting that has no words.
//   tour("solitaire", { fresh: () => !S.log.length })
// The menu is filled out of sight: the game's own button is pressed with its dialog kept from opening. The row in the bubble is the
// game's own row, so a tap there is a tap in the menu. The show runs through the row's other choices and comes back to the player's;
// a tap on the row ends it and is kept. What a show wrote is taken back, so a view nobody chose stays the suite's default
// (mode3d.js: "2D mode" reaches every game without a choice of its own).
import { walk, walked, markWalked } from "./walk.js";
import { wordsOf, SHARED } from "./settings-words.js";
import { calm } from "./motion.js";
import { waiting } from "./loading.js";

const KEPT = "tour:shown";                                    // the settings every game shares, once shown in any game: said once, not ninety times
const RESUME = "tour:resume";                                 // sessionStorage: a setting that reloads the page, and where the tour goes on
const read = (store, key, none) => { try { return JSON.parse(store.getItem(key)) ?? none; } catch { return none; } };
const shownNow = () => read(localStorage, KEPT, []);
const noteShown = label => { const was = shownNow(); if (!was.includes(label)) try { localStorage.setItem(KEPT, JSON.stringify([...was, label])); } catch { /* private mode */ } };
const wait = ms => new Promise(done => setTimeout(done, ms));
const nextFrame = () => new Promise(done => requestAnimationFrame(() => done()));

const dlg = () => document.getElementById("menuDlg"), body = () => document.getElementById("menuBody");
let shut = 0;                                                 // tours holding the menu's dialog closed
function hold() {
  const d = dlg();
  if (!d || shut++) return;
  d.showModal = d.show = () => {};                            // the instance's own, over the prototype's
}
function release() {
  const d = dlg();
  if (!d || --shut) return;
  delete d.showModal;
  delete d.show;
}

const labelOf = row => (row.querySelector(".menu-label")?.textContent || "").trim();
/** The rows of the menu as the game has just filled it: its settings, one node each, those inside a wrapper too. */
function rowsNow() {
  const parts = [...(body()?.querySelectorAll(':scope > [data-part="content"], :scope > [data-part="settings"], :scope > [data-part="own"]') || [])];
  const rows = parts.flatMap(p => [...p.querySelectorAll(".menu-row, .menu-grid-wrap")]);
  return rows.filter(r => !r.hidden && !r.parentElement.closest(".menu-row, .menu-grid-wrap") && labelOf(r));
}
/** Fills the game's menu without opening it, and gives its rows. */
async function fill() {
  document.getElementById("menuBtn")?.click();
  await nextFrame();                                          // menu.js lays it out (and adds the level) once the game has filled it
  await nextFrame();
  return rowsNow();
}

const optionsOf = row => [...row.querySelectorAll("[role=radio]")];
const switchOf = row => row.querySelector("[role=switch]");

/**
 * Plays a setting on the game: each other choice in turn (four at most), long enough to look at, and back. `hold`, for a setting that
 * deals again: called first, it puts the game aside, and what it returns puts it back. `done()` when the show is over by itself.
 * Returns { stop(kept) }: kept, the player's own tap took over and nothing is put back; else a promise of the game as it was. A
 * choice may take a while to come (a board loaded, a deal looked for), so each is taken back only once it has.
 */
function play(game, row, words, note, hold, done) {
  const before = new Map(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]));
  let on = true, left = false, back = () => {}, putBack = null, restoring = null, pressed = 0;      // left: the step has gone, so nothing more is said in the bubble
  const press = b => { pressed = performance.now(); b.click(); };
  const taken = async () => { for (let i = 0; i < 100 && (performance.now() - pressed < 300 || waiting()); i++) await wait(50); };
  const tidy = () => {                                        // a choice the show made isn't the player's: what it wrote for the first time goes
    for (const k of Object.keys(localStorage)) if (!before.has(k) && /view|look|3d|flat/i.test(k)) localStorage.removeItem(k);
    dispatchEvent(new CustomEvent("tour:tidy", { detail: { before } }));
  };
  const restore = () => (restoring ||= (async () => { await taken(); if (putBack) await putBack(); else back(); await taken(); tidy(); })());
  const stop = async kept => {
    left = true;
    if (on) { on = false; note(""); if (!kept) restore(); }
    await restoring;
  };
  const run = async () => {
    const radios = optionsOf(row), sw = switchOf(row), stay = words.stay || 1900;
    await wait(1100);
    if (!on) return;
    putBack = hold?.() || null;
    if (radios.length) {
      const was = radios.find(b => b.getAttribute("aria-checked") === "true");
      back = () => { if (was && was.getAttribute("aria-checked") !== "true") press(was); };
      for (const b of radios.filter(b => b !== was && !b.disabled).slice(0, 4)) {
        if (!on) return;
        press(b);
        note(sayOption(words, b.textContent));
        await wait(stay);
      }
    } else if (sw) {
      const was = sw.getAttribute("aria-checked");
      back = () => { if (sw.getAttribute("aria-checked") !== was) press(sw); };
      press(sw);
      note(sayOption(words, was === "true" ? "Off" : "On"));
      await wait(stay);
    }
    if (!on) return;
    on = false;
    await restore();
    if (left) return;                                         // Next was pressed while the board was coming back
    done();
    note("Your pick: tap one.");
  };
  run().catch(e => { console.error(e); stop(false); });
  return { stop, get on() { return on; } };
}
/** "3D: turn the table with a finger.", or the option's bare name where nothing is said of it. */
function sayOption(words, name) {
  const said = words.options?.[name.trim()];
  return said ? `*${name.trim()}*: ${said}` : `*${name.trim()}*`;
}

/** Whether a game's menu has a setting worth a tour: one of its own, or a shared one not yet shown. */
export async function hasTour(game) {
  hold();
  try { return (await fill()).some(r => { const l = labelOf(r); return !wordsOf(game, l).skip && (!SHARED.has(l) || !shownNow().includes(l)); }); } finally { release(); }
}

/**
 * Walks through the game's settings. `every`: the shared ones too, though another game has shown them (the menu's own button);
 * `fresh()`: nothing has been played yet, so a setting that deals again may be shown on the board; `trial()`: puts what is being played
 * aside for such a show, and returns what puts it back; `lead`: steps before the
 * settings (how the table is worked); `spots`: { label: fn }, where on the page a setting shows, given as a step's `at` is, when a
 * selector in settings-words.js can't say it. Resolves true when the player reached the end.
 */
export async function tour(game, { every = false, fresh = () => false, trial = null, lead = [], from = null, spots = {}, onEnd = () => {} } = {}) {
  if (!dlg() || !body()) return false;
  hold();
  document.activeElement?.blur?.();                           // a phone's keyboard, up for a game's own line, would cover the bubble
  let done = false;
  try {
    const seen = shownNow(), all = (await fill()).map(labelOf), start = from ? all.indexOf(from) + 1 : 0;
    const labels = all.slice(Math.max(0, start)).filter((l, i, list) => list.indexOf(l) === i && !wordsOf(game, l).skip && (every || !SHARED.has(l) || !seen.includes(l)));
    if (!labels.length && !lead.length) return true;
    const rows = new Map(rowsNow().map(r => [labelOf(r), r]));
    let show = null;
    /** A setting's row for the bubble: the newest the menu has, and listening for the player's own tap. */
    const rowFor = (label, words, handle) => {
      for (const r of rowsNow()) rows.set(labelOf(r), r);                       // as the game last drew them; one it hasn't drawn again still works
      const row = rows.get(label);
      if (!row || row.dataset.tour) return row;
      row.dataset.tour = "1";
      row.addEventListener("pointerdown", () => { show?.stop(true); show = null; }, { capture: true });
      row.addEventListener("click", e => {                                      // the player's own pick: what it is, in its words
        const b = e.isTrusted && words.options && e.target.closest("[role=radio], [role=switch]");
        if (b) handle.note(sayOption(words, b.getAttribute("role") === "switch" ? (b.getAttribute("aria-checked") === "true" ? "On" : "Off") : b.textContent));
      });
      return row;
    };
    const steps = labels.map(label => {
      const words = wordsOf(game, label);
      return {
        title: words.title || label,
        say: words.say,
        dock: true,
        hold: !words.show,                                    // the game stands still while there is only something to read
        at: spots[label] || (words.at ? () => [...document.querySelectorAll(words.at)].slice(0, 6) : null),
        with: handle => rowFor(label, words, handle),
        begin(handle) {
          noteWhere(game, label);
          if (SHARED.has(label)) noteShown(label);
          const row = rowFor(label, words, handle), again = words.show === "fresh", seen = !words.when || matchMedia(words.when).matches;
          if (!row || calm() || !seen || !(words.show === "live" || (again && (fresh() || trial)))) return;
          handle.note("\u00a0");                              // its line's room from the start, so the bubble keeps its size
          show = play(game, row, words, t => handle.note(t || "\u00a0"), again && !fresh() ? trial : null, () => {
            document.getElementById("menuBtn")?.click();      // the menu as the game now stands, and its row in the bubble
            const now = rowFor(label, words, handle);
            if (now) handle.control(now);
          });
        },
        end() {
          const anew = () => { if (shut) document.getElementById("menuBtn")?.click(); };      // the row went into the bubble, and a change may hide or add others: the menu anew (not once the tour is over: it would open)
          const was = show;
          show = null;
          if (!was) { anew(); return undefined; }
          return was.stop(false).then(anew);
        },
      };
    });
    const menuStep = { say: "That's all of them. They are in here.", at: () => document.getElementById("menuBtn"), dock: true, hold: true };
    done = await new Promise(resolve => {
      const h = walk(game, "settings", [...lead.map(x => ({ dock: true, hold: !x.until, ...x })), ...steps, ...(labels.length ? [menuStep] : [])], { force: true, onEnd: resolve });
      if (!h.active) resolve(false);
    });
  } finally {
    noteWhere(null);
    release();
    onEnd(done);
  }
  return done;
}

/** Where the tour is, in case the setting in hand reloads the page: it goes on after it (resumeTour). */
function noteWhere(game, label) {
  try { if (game) sessionStorage.setItem(RESUME, JSON.stringify({ game, label })); else sessionStorage.removeItem(RESUME); } catch { /* private mode */ }
}
/** The setting a tour of this game stood at when the page went, or null; asked once. */
export function resumePoint(game) {
  const at = read(sessionStorage, RESUME, null);
  noteWhere(null);
  return at?.game === game ? at.label : null;
}
export { walked, markWalked };
