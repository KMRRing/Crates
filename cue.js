// Cue: a party game. Tap anywhere and a simple word pops up, an animal, a thing, an action, to act, draw or describe;
// no word comes twice until every one has (cue-deck.js), and the deck is kept, so a reload or tomorrow's party carries
// on where it was. Under the word, a second to read it, then three counted down (cue-clock.js). The kinds of word, the
// kind shown over the word and the countdown (how long, in seconds) are in the menu; Menu, "Play on several phones",
// is the same cards on every phone at a party (party-cue.js).
import { KINDS } from "./cue-words.js";
import { deal, next, back, current, valid, wordsOf } from "./cue-deck.js";
import { READ, COUNT, PRESETS, LEAST, MOST, clockAt, seconds } from "./cue-clock.js";
import { part, ticks, choice, toggle, action, line, onPause, isPaused } from "./menu.js";
import { typed, notice } from "./sure.js";
import { bindSwitcher, APPS } from "./apps.js";
import "./pwa.js";
import { greet } from "./welcome.js";

const $ = id => document.getElementById(id);
const DECK = "cue:deck", OPTS = "cue:opts";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const ALL = KINDS.map(k => k.id);
/** Plays a CSS animation again from its start: the class off and back on, with a layout between so it counts. */
const again = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

let opts = { kinds: ALL, kind: true, clock: true, count: COUNT / 1000, ...read(OPTS, {}) };
// Korbi, 4 November 2026: the menu is the minimum it needs to be. The kind is always shown over the word.
opts.kind = true;
opts.count = seconds(opts.count);
/** The cooldown in ms, as the host set it. */
const cooldown = () => opts.count * 1000;
opts.kinds = opts.kinds.filter(id => ALL.includes(id));
if (!opts.kinds.length) opts.kinds = ALL;
let deck = read(DECK, null);
if (!valid(deck) || deck.kinds.join() !== opts.kinds.join()) deck = deal(opts.kinds);
let shown = 0;                                                   // when the last word came, so a double tap counts once

// ---------- the countdown ----------
// A word's countdown runs from the moment it came up: `since`, on this page's clock, moved on by any pause (null: no
// countdown for the word up). The moment is kept with the deck as well (deck.when, the time of day), so a reload,
// another of your devices or a partner watching draws the same countdown.
let since = null, rung = false, frame = 0;
{
  const ago = Date.now() - (deck.when || 0);
  if (current(deck) && ago >= 0 && ago < READ + cooldown()) since = performance.now() - ago;
}
/** The dial as the countdown stands, and again each frame until it reaches nought (not while the game stands still). */
function drawClock() {
  cancelAnimationFrame(frame);
  const dial = $("dial");
  if (dial.hidden) return;
  const now = performance.now(), c = since === null ? { phase: "idle", n: null, left: 0 } : clockAt(now - since, cooldown());
  dial.dataset.phase = c.phase;
  dial.dataset.count = String(opts.count);
  $("dialArc").style.strokeDashoffset = String(100 * (1 - c.left));
  const num = $("dialNum"), n = c.n === null ? "" : String(c.n);
  if (num.textContent !== n) { num.textContent = n; if (n) again(num, "tick"); }
  if (c.phase === "over") {
    // the card flashes as the count reaches nought, not when the page comes back to a count long over
    if (!rung && now - since - READ - cooldown() < 500) again($("stage"), "ding");
    rung = true;
  } else if (since !== null && !isPaused()) frame = requestAnimationFrame(drawClock);
}
onPause(() => cancelAnimationFrame(frame), ms => {
  // a count the menu or the games screen stopped goes on where it stood
  if (since !== null && clockAt(performance.now() - ms - since, cooldown()).phase !== "over") {
    since += ms;
    if (deck.when) { deck = { ...deck, when: deck.when + ms }; write(DECK, deck); }
  }
  drawClock();
});

// ---------- the word ----------
/** The word up, drawn as large as the card allows; `pop`, with the burst behind it as it comes. */
function draw(pop = false) {
  const w = current(deck), word = $("word"), kind = $("kind");
  $("hint").hidden = !!w;
  word.textContent = w ? w.word : "";
  kind.textContent = w && opts.kind ? KINDS.find(k => k.id === w.kind)?.one || "" : "";
  kind.hidden = !kind.textContent;
  $("dial").hidden = !(w && opts.clock);
  $("back").disabled = deck.at <= 1;
  $("count").textContent = w ? `${deck.at} of ${deck.order.length}${deck.round > 1 ? `, round ${deck.round}` : ""}` : `${deck.order.length} words`;
  fit();
  if (pop && w) { again(word, "pop"); again($("stage"), "burst"); }
  drawClock();
}
/** The word as large as the card holds: a third of its height at most, no more than the kind and the dial leave of it,
 *  and no wider than nine tenths of it; a word that would come out under 3rem in the wide capitals takes the narrower
 *  letters first, a quarter larger for it. */
function fit() {
  const word = $("word"), stage = $("stage"), card = word.parentElement;
  if (!word.textContent) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, css = getComputedStyle(card);
  const others = [...card.children].filter(el => el !== word && !el.hidden);
  const taken = others.reduce((h, el) => h + el.offsetHeight, 0) + others.length * parseFloat(css.rowGap) + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
  const size = Math.min(stage.clientHeight * 0.32, rem * 9, (stage.clientHeight - taken) / 1.05), room = stage.clientWidth * 0.88;
  word.classList.remove("narrow");
  word.style.fontSize = `${size}px`;
  if ((size * room) / word.scrollWidth < rem * 3) word.classList.add("narrow");
  const need = word.scrollWidth;
  if (need > room) word.style.fontSize = `${(size * room) / need}px`;
}
/** A step through the deck, and the word it comes to gets its second to read and its countdown afresh. */
function step(move) {
  const was = deck;
  deck = move(deck);
  if (deck === was) return;                                      // nothing before the first word
  deck = { ...deck, when: Date.now() };
  write(DECK, deck);
  since = performance.now();
  rung = false;
  draw(move === next);
}
/** A tap anywhere on the card: the next word (a second tap within a third of a second is the same tap). */
function tap() {
  const now = performance.now();
  if (now - shown < 330) return;
  shown = now;
  step(next);
}

// ---------- the menu ----------
function openMenu() {
  const body = $("menuBody"), about = line("");
  const say = () => { about.textContent = `${wordsOf(opts.kinds).length} words in play; none comes twice until every one has.`; };
  const dealt = d => { deck = d; since = null; write(DECK, deck); draw(); };
  body.replaceChildren();
  part(body, "play").append(action("Shuffle them all again", () => dealt(deal(opts.kinds, Math.random, deck.order[deck.at - 1] || null)), "primary"));
  part(body, "content").append(ticks("Words", KINDS.map(k => [k.id, k.name]), opts.kinds, kinds => {
    opts.kinds = kinds.length ? kinds : ALL;                       // none ticked: all of them
    write(OPTS, opts);
    dealt(deal(opts.kinds));
    say();
  }));
  part(body, "settings").append(
    // turned on, it counts from the next word: the one up has been read
    choice("Countdown", [["off", "Off"], ...PRESETS.map(n => [String(n), `${n} s`]), ["custom", PRESETS.includes(opts.count) ? "Custom" : `${opts.count} s`]],
      !opts.clock ? "off" : PRESETS.includes(opts.count) ? String(opts.count) : "custom", async v => {
        if (v === "custom") {
          const typedIn = await typed(`Seconds to count down, ${LEAST} to ${MOST}:`, { value: String(opts.count), yes: "Set" });
          if (typedIn === null) return openMenu();
          const n = seconds(typedIn, 0);
          if (!n) await notice(`A whole number of seconds from ${LEAST} to ${MOST}.`);
          else opts.count = n;
        } else if (v !== "off") opts.count = Number(v);
        opts.clock = v !== "off";
        write(OPTS, opts);
        since = null;
        draw();
        openMenu();
      }));
  part(body, "together").append(action("Play on several phones", () => { location.href = "party.html?game=cue&invite=1"; }, "link"));
  part(body, "about").append(about);
  say();
  if (!$("menuDlg").open) $("menuDlg").showModal();
}

// ---------- wiring ----------
bindSwitcher($("appsBtn"), "cue");
document.querySelector(".cu-mark").innerHTML = APPS.find(a => a.id === "cue")?.logo || "";
$("menuBtn").addEventListener("click", openMenu);
$("menuClose").addEventListener("click", () => $("menuDlg").close());
$("stage").addEventListener("click", tap);
$("stage").addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tap(); } });
$("back").addEventListener("click", () => step(back));
addEventListener("keydown", e => {
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "ArrowRight") tap();
  else if (e.key === "ArrowLeft") step(back);
});
let resizing = null;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(fit, 60); });
window.__cue = { get deck() { return deck; }, tap, back: () => step(back) };
draw();

// ---------- the first visit ----------
greet("cue", {
  ready: () => $("word").isConnected,
  steps: () => [
    { say: "One phone in the middle of the room. Tap for a word: act it, draw it or describe it, and the others guess.", at: () => $("stage"), when: () => !current(deck), until: () => !!current(deck) },
    { say: "They have until the ring runs out. Tap again for the next word.", at: () => $("dial"), when: () => !$("dial").hidden },
    { say: "Everyone has a phone? *Play on several phones*, in the menu, shows the cards on all of them at once.", at: () => $("menuBtn") },
  ],
});
