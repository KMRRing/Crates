// Entry point: solo by default; together when the address carries ?room=CODE;
// ?b=CODE opens a specific board, ?cat=classic opens Lots (Crates' other half), any other ?cat= is countries,
// ?run=CODE makes this device follow a solo run synced from another device.
import { parsePool, POOL_PARAM } from "./core.js";
import { createSolo } from "./solo.js";
import { createCoop } from "./coop.js";
import { bindSwitcher, APPS } from "./apps.js";
import { busy } from "./loading.js";
import "./pwa.js";
import { greet } from "./welcome.js";

function setParam(key, value) {
  const u = new URL(location.href);
  if (value) u.searchParams.set(key, value); else u.searchParams.delete(key);
  history.replaceState(null, "", u);
}
const setPoolParam = pool => setParam("cat", POOL_PARAM[pool]);
const setRoomParam = code => setParam("room", code);
const setBoardParam = code => setParam("b", code);

bindSwitcher(document.getElementById("appsBtn"), "crates");
document.querySelector(".cr-mark").innerHTML = APPS.find(a => a.id === "crates").logo;

const solo = createSolo({ setPoolParam, setBoardParam });
const coop = createCoop({ onLeave: () => solo.start(), setRoomParam, mySettings: () => solo.settings() });

const params = new URLSearchParams(location.search);
const pool = parsePool(params.get("cat"));
const room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const runCode = params.get("run");
if (runCode) setParam("run", null);

// a room in the address: the room's board from the first moment, never your own while the room is joined (your
// partner would be on another board until it was), and your own only if the join doesn't come off
if (room.length === 4) {
  const joined = busy("Joining your partner", { delay: 0 });
  coop.join(room).then(ok => { joined(); if (!ok) { setRoomParam(null); solo.start(pool, params.get("b"), runCode); } });
} else solo.start(pool === "classic" ? null : pool, params.get("b"), runCode);

// ---------- the first visit ----------
const tile = w => [...document.querySelectorAll("#board button, #board .tile")].find(b => b.textContent.replace(/[?\s]+$/, "").trim().toLowerCase() === w.toLowerCase()) || null;
let pair = [], judged = 0;
if (room.length !== 4) greet("crates", {
  ready: () => !!solo.now && !!document.querySelector("#board button, #board .tile"),
  again: () => { if (solo.now?.done) solo.fresh(); },
  steps: () => [
    { say: () => (solo.pool() === "country" || !solo.pool() ? "Sixteen words from four crates. The four words in a crate all belong to one country." : "Sixteen words from four crates. The four words in a crate belong together."), at: () => document.getElementById("board") },
    { say: () => `*${pair[0]}* and *${pair[1]}* are from one crate. Tap both, and the two words you think came with them.`,
      begin: () => { const g = solo.now.groups.find(x => !x.words.some(w => solo.now.picked.has(w))) || solo.now.groups[0]; pair = g.words.slice(0, 2); }, at: () => pair.map(tile), keep: () => document.getElementById("board"), until: () => solo.now.picked.size === 4 },
    { say: "Now *Submit* them.", at: () => document.getElementById("submitBtn"), begin: () => { judged = solo.now.found + solo.now.mistakes; }, until: () => solo.now.found + solo.now.mistakes > judged || solo.now.naming,
      done: () => (solo.now.naming || solo.now.found ? "That's a crate." : "Not those four. You may be wrong four times.") },
    { say: "Name what the four have in common, for a second point.", when: () => solo.now.naming, at: () => document.getElementById("controls"), until: () => !solo.now.naming },
    { say: "Four mistakes end the board. Picked a word you don't know? Tap its *?* for the clue: you have four.", at: () => document.getElementById("count") },
  ],
});
