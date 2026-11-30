// The water puzzles' shared sea (sea-3d.js): its sparks. Korbi, 30 Nov 2026: "the water is fuzzy when viewed from above". The
// glinting facets were picked by hashing the normal, which flat shading works out per pixel, so single pixels lit at random and
// crawled as the water moved; each spark is now a small round point at a place of its own in a patch of the water.
import { readFileSync } from "node:fs";
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const src = readFileSync(new URL("../sea-3d.js", import.meta.url), "utf8");
check(!/dot\(normal\.xy, vec2\(12\.9898/.test(src), "no spark is chosen by hashing the per-pixel normal");
check(/floor\(patchAt\)/.test(src) && /length\(fract\(patchAt\) - sparkAt\)/.test(src), "a spark is chosen by its patch of water, and is a small round point in it");
if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log("sea-3d: every check passed");
