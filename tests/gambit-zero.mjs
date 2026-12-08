// Chess's Monte Zero (gambit-zero.js, Korbi 7 Dec 2026): its net loads, it answers a legal move from the start and from a game
// in progress, a mate in one is taken at the page's search, an illegal game is refused, and the Elo slider's slip runs from none at full strength
// to the table's last at the floor. A short search (64 simulations) keeps the test quick; the page searches SIMS (4,800).
// The mate in one is checked at SIMS: g29b (8 Dec 2026) at 1,600 plays h3, still winning, as both moves score near a win to it.
import fs from "fs";
import { loadNet } from "../gambit-zero-net.js";
import { zeroMove, slipFor, SLIP, SIMS, FULL_ELO, FLOOR_ELO, positionOf } from "../gambit-zero.js";
import { uci } from "../gambit-zero-board.js";
import * as G from "../gambit-rules.js";

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const net = loadNet(JSON.parse(fs.readFileSync(new URL("../gambit-zero-g29b.json", import.meta.url), "utf8")));
const legal = (fen, moves, m) => positionOf(fen, moves).b.moves().some(x => uci(x) === m);
const at = (fen, moves) => zeroMove(net, fen, moves, { sims: 64 });

const first = at(G.START, []);
check(legal(G.START, [], first), `a legal first move (${first})`);
const line = ["e2e4", "e7e5", "g1f3", "b8c6"], reply = at(G.START, line);
check(legal(G.START, line, reply), `a legal reply in a game in progress (${reply})`);
const mateIn1 = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
check(zeroMove(net, mateIn1, [], { sims: SIMS }) === "a1a8", "a back-rank mate in one is taken");
let refused = false;
try { at(G.START, ["e2e5"]); } catch { refused = true; }
check(refused, "a game with a move that isn't legal is refused, not played on");
check(slipFor(FULL_ELO) === 0 && slipFor(FULL_ELO + 100) === 0, "no slip at full strength");
check(slipFor(FLOOR_ELO) === SLIP.at(-1)[0] && slipFor(0) === SLIP.at(-1)[0] && slipFor(FULL_ELO - 100) < slipFor(FULL_ELO - 300), "more slip as the Elo falls, the table's last at the floor");
const glance = zeroMove(net, G.START, line, { elo: FLOOR_ELO, rng: (() => { let i = 0; return () => (i++ ? 0.5 : 0); })() });
check(legal(G.START, line, glance), "a glance (an unsearched move) is legal too");
if (bad) { console.log(`gambit-zero: ${bad} failed`); process.exit(1); }
console.log("gambit-zero: Monte Zero's net, moves, mate in one and Elo slip");
