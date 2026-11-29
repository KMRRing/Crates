// Trumps' 3D view (Menu, View): the card games' shared tipped cloth with seat plates and a lane for each seat's card (trumps-3d.js, as
// Hearts); the flat table stays the other choice, the choice is the device's own (table3d-view.js). Korbi, 7 Nov 2026.
import { readFileSync } from "node:fs";
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const js = readFileSync(new URL("../trumps.js", import.meta.url), "utf8"), css = readFileSync(new URL("../trumps-3d.css", import.meta.url), "utf8"), html = readFileSync(new URL("../trumps.html", import.meta.url), "utf8");
check(/tableView\("trumps"\)/.test(js) && /view\.choice\(/.test(js), "the menu offers View through the shared tableView");
check(/view\.get\(\) === "3d"\) drawCloth/.test(js) && /createTrumps3d\(/.test(js), "the 3D view draws the shared cloth");
check(/\.tr-table\.tr3c \.tk-field/.test(css), "the cloth fills the table's box");
check(html.includes("trumps-3d.css"), "the page links the 3D stylesheet");
check(!/[^\d.]([3-9]|\d\d+)px/.test(css.replace(/\d+px solid/g, "").replace(/\((max|min)-height: \d+px\)/g, "").replace(/\(min-width: 700px\)/g, "")), "sizes in rem, not px (a query's px are a screen's, not a size)");
// Korbi's father, 29 Nov 2026: whose turn it is said on every plate, the dealer's backs marked, the declarer's game over his backs
const { plateOf } = await import("../trumps-3d.js");
const p = plateOf({ name: "Sepp", seat: 3, count: 8, showCount: false, dealer: true, turn: true, now: "leads", flag: '<b class="tr-game su2">Gras</b>' });
check(p.meta.includes('class="tr3-now">leads<') && /\bon\b/.test(p.state) && /\bdealer\b/.test(p.state) && p.tally.includes("tr-game") && p.label.includes("dealer, leads"),
  "a plate says whose turn it is, marks the dealer for his backs' colour, and carries the game over the declarer's backs");
check(/\.tk-plate\.dealer \.tk-fb \{[^}]*--cd-back:/.test(css) && /\.tr3c \.tr-game \{[^}]*position: absolute/.test(css), "the dealer's backs another colour, the game laid over the backs");
check(/turnWord\(s, seat\)/.test(js) && /gameTag\(s, seat\)/.test(js) && /centre\.style\.top = /.test(js), "both tables say the turn and the game; the trick's middle finds its height (sideways it was tiny)");
if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log("all passed");
