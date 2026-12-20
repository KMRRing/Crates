// walk.js, the levels' walkthroughs (Korbi, 20 Dec 2026: "user should get literally walked through what they need to do step by
// step"): what is kept of them, and that a page without a document, or a walk already walked, shows nothing. The walks themselves
// are drawn by the games' pages; this holds the part every game shares to account. Run: node tests/walk.mjs
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const { walk, walked, markWalked, forgetWalk } = await import("../walk.js");

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };

check(!walked("bridges", "first"), "a walk not yet shown is not walked");
markWalked("bridges", "first");
check(walked("bridges", "first") && JSON.parse(store["bridges:walked"]).join() === "first", "once done or skipped it is kept under the game's own prefix (bridges:walked), so it syncs like the game");
markWalked("bridges", "first");
check(JSON.parse(store["bridges:walked"]).length === 1, "and kept once");
check(!walked("topple", "first"), "one game's walk is not another's");
forgetWalk("bridges", "first");
check(!walked("bridges", "first"), "the menu's How to play can bring it back");
store["moor:walked"] = "{broken";
check(!walked("moor", "first"), "a kept list that can't be read is no walk done");

const h = walk("bridges", "first", [{ say: "A step." }]);
check(!h.active && typeof h.stop === "function" && typeof h.next === "function", "with no page to draw on (Node), a walk is nothing, and can be stopped all the same");
check(!walked("bridges", "first"), "and is not kept as walked");

if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log("walk: walks are kept once done, per game, and nothing is drawn where there is no page");
