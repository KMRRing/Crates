// Everyone new to a game is eased into it (Korbi, 30 Dec 2026: "Each game should have the user be eased into it with on screen
// tutorials. For the complex games like chess, the onscreen tutorials pop should ask if the user wants to do the lessons, and then
// walks the user through all the settings with animated view showing what it changes"). welcome.js does it, each game calls it once:
// this fails when a game on the games screen doesn't, when a setting in a menu has nothing said of it (settings-words.js), when a
// party game has no round to show (party-how.js), and when a 3D table that is closed could take its own closing for a failure.
import fs from "fs";
import { hasWords } from "../settings-words.js";

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const root = new URL("..", import.meta.url).pathname, read = f => fs.readFileSync(root + f, "utf8");
const files = fs.readdirSync(root), scripts = files.filter(f => f.endsWith(".js"));

// ---------- every game greets its players ----------
const apps = [...read("apps.js").matchAll(/^\s*\{ id: "([^"]+)", sec: "([^"]+)", name: "([^"]+)", href: "\.\/([^"?]+)(?:\?([^"]*))?"/gm)].map(([, id, , name, page, query]) => ({ id, name, page, query }));
check(apps.length > 80, `the games screen's tiles are read (${apps.length})`);
const greets = new Map(scripts.filter(f => f !== "welcome.js").map(f => [f, [...read(f).matchAll(/^\s*(?:[\w".=!() ]*\b(?:if|else)\b[^;]*?)?greet\((?:"(\w+)"|`(\w+):|(id)\b)/gm)].map(m => m[1] || m[2] || m[3])]).filter(([, keys]) => keys.length));
const moduleOf = page => [...read(page).matchAll(/<script type="module" src="(?:\.\/)?([^"]+)"/g)].map(m => m[1]).filter(m => !["pwa.js", "sfx.js"].includes(m));
/** The modules a page's own module names, one step in: a page's work may be in a file it shares (Speed maths). */
const near = page => moduleOf(page).flatMap(m => [m, ...[...read(m).matchAll(/from "\.\/([^"]+\.js)"/g)].map(x => x[1])]);
const silent = apps.filter(a => a.page !== "party.html" && !near(a.page).some(m => greets.has(m)));
check(!silent.length, `every game calls greet() on its page (welcome.js)${silent.length ? `: not ${silent.map(a => `${a.name} (${a.page})`).join(", ")}` : ""}`);

// ---------- every setting is explained ----------
// the rows a page's own modules put in its menu, by the names they carry there; but not those of a table's menu, or of a sheet of the
// game's own, which the settings tour doesn't walk through
const APART = new Set(["Split numbers (bridges.js)", "Game (bulls.js)", "Board (bulls.js)", "Play (crossword.js)", "Games (deck-row.js)", "Topics (deck-row.js)", "This game (ladder-room.js)", "Next game (ladder-room.js)",
  "Next board (lode.js)", "Next game (manifest.js)", "Next (mines.js)", "Next match (nonogram.js)", "Board (pipes.js)", "Purses (punt.js)", "Play (quote.js)", "Run (rush-menu.js)", "This phone is (shoe.js)", "Mode (spot.js)",
  "Table (topple.js)", "Block (topple.js)", "Second colour (topple.js)"]);
const ROW = /(?<![\w.])(?:choice|toggle|ticks)\(\s*"([^"]+)"/g;
const wordless = [];
for (const [file, [key]] of greets) {
  const game = key === "id" ? file.replace(/-ui\.js$/, "") : key, stem = file.replace(/\.js$/, "");
  for (const f of scripts.filter(f => f === file || f.startsWith(`${stem}-`))) for (const [, label] of read(f).matchAll(ROW)) if (!hasWords(game, label) && !APART.has(`${label} (${f})`)) wordless.push(`${label} (${f})`);
}
check(!wordless.length, `every setting in a game's menu has its words in settings-words.js${wordless.length ? `: none for ${[...new Set(wordless)].join(", ")} (a table's own row goes in APART here)` : ""}`);

// ---------- every party game shows a round ----------
const how = read("party-how.js"), rounds = new Set([...how.slice(how.indexOf("export const ROUNDS")).matchAll(/^ {2}(\w+): \[/gm)].map(m => m[1]));
const party = [...(/export const GAMES = \[([^\]]+)\]/.exec(read("party-core.js"))?.[1] || "").matchAll(/\w+/g)].map(m => m[0]);
const idOf = name => { const f = new RegExp(`import ${name} from "\\./([^"]+)"`).exec(read("party-core.js"))?.[1]; return f ? /^\s*id: "(\w+)"/m.exec(read(f))?.[1] : null; };
const without = party.filter(n => !rounds.has(idOf(n)));
check(party.length >= 14 && !without.length, `each of Party's ${party.length} games has a round to show (party-how.js)${without.length ? `: not ${without.join(", ")}` : ""}`);

// ---------- 3D, flat and 3D again ----------
// a 3D table gives its graphics context back as it closes, and the browser reports that as a context lost: taken for a failure, it
// left Backgammon, Dominoes, Cartel and Yacht flat for good once they had been flat once (the audit, 30 Dec 2026)
const loose = scripts.filter(f => { const t = read(f); return /forceContextLoss/.test(t) && [...t.matchAll(/addEventListener\("webglcontextlost",([^\n]*)/g)].some(([, h]) => /[lL]ost\w*\??\.?\(/.test(h.replace(/clearTimeout\([^)]*\)/g, "")) && !/if \(!?(?:dead|shown|gone|closed)\b/.test(h) && !(/signal: ac\.signal/.test(h) && t.indexOf("ac.abort()") >= 0 && t.lastIndexOf("ac.abort()") < t.lastIndexOf("forceContextLoss"))); });
check(!loose.length, `a 3D table that closes doesn't take its own closing for a failure${loose.length ? `: ${loose.join(", ")}` : ""}`);

// ---------- a newcomer's first board is their own, not today's ----------
const suite = read("suite.js");
check(/export const PLAYED_BEFORE = /.test(suite) && /return PLAYED_BEFORE;/.test(suite) && /pageGame\(\) && !PLAYED_BEFORE\) return false/.test(suite), "a game's first visit never opens today's puzzle (suite.js, PLAYED_BEFORE)");

console.log(bad ? `welcome: ${bad} failed` : "welcome: every game shows its players in");
process.exit(bad ? 1 : 0);
