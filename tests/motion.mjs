// Codex's own Reduce motion (motion.js, Korbi 20 Dec 2026): the phone's setting is followed nowhere, in script or in a stylesheet,
// so a shot, a die or a card always moves unless the player turns the app's switch on; the switch is on the games screen's Settings
// and theme.js puts html.calm on before a page draws.
import fs from "fs";
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const root = new URL("../", import.meta.url).pathname;
const files = fs.readdirSync(root).filter(f => /\.(js|css|html)$/.test(f) && f !== "motion.js" && f !== "sw.js");
const follows = files.filter(f => /prefers-reduced-motion/.test(fs.readFileSync(root + f, "utf8")));
check(!follows.length, `nothing follows the phone's Reduce Motion${follows.length ? `: ${follows.join(", ")}` : ""}`);
check(/settings:calm/.test(fs.readFileSync(root + "theme.js", "utf8")) && /classList\.add\("calm"\)/.test(fs.readFileSync(root + "theme.js", "utf8")), "theme.js sets html.calm from the switch before the page draws");
check(/toggle\("Reduce motion", calm\(\), setCalm\)/.test(fs.readFileSync(root + "apps.js", "utf8")), "the switch is in Settings");
check(/settings:calm/.test(fs.readFileSync(root + "suite.js", "utf8")), "the switch is one device's, not synced");
if (bad) { console.log(`${bad} FAILED`); process.exitCode = 1; } else console.log("motion: the app's own Reduce motion, never the phone's");
