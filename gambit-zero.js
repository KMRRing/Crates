// Monte Zero's chess (Korbi 7 Dec 2026: "I want to play monte zero"): the Dandan lab's from-scratch engine (self-play only: no
// book, no human games). Net g29b since 8 Dec 2026 (Korbi: "sure can replace"): it beat g27, the first net here, 54.3% ± 0.7
// over 1,500 pairs (lab ch-m33-gate, about +30 Elo). FULL_ELO is still g27's reading, 1,637 at the 4,800 simulations it searches
// here (55.3% ± 2.5 over 150 pairs against Club (1,600), lab ch-r27-s4800-arasan4): against Arasan at 1,600 simulations g29b
// scored as g27 did within noise (0.748 ± 0.015 against 0.773), so the head-to-head gain isn't yet shown on Arasan's ladder.
// Its search is the lab's (lab/chess/ch-search.mjs, copied unchanged from keyOf to the
// end of search), played as the lab plays its matches: no noise, the most visited move. Below full strength it slips: at a
// move, with chance `slip`, it plays the move it sees at a glance (drawn from the net's own move prior, no search), and SLIP
// is what that costs (lab/chess/ch-slip-calib.mjs, measured on g27). Pure: gambit-zero-worker.js runs it, tests/gambit-zero.mjs
// checks it.
import { Board, uci } from "./gambit-zero-board.js";
import { evaluate } from "./gambit-zero-net.js";

export const DEFAULTS = { keep: 0, sims: 160, cpuct: 1.5, alpha: 0.3, noise: 0.25, temperatureFor: 30, cap: 300, resign: -0.9, resignAfter: 3, noResign: 0.1 };
/** How hard Monte Zero looks: three times the lab's usual 1,600 (Korbi, 7 Dec 2026: "if it thought 3x longer it wouldn't be
 *  a problem at all"), where FULL_ELO was read. */
export const SIMS = 4800;
export const FULL_ELO = 1637;
/** [slip, Elo below full] (lab/chess/ch-slip-calib.mjs, 7 Dec 2026: g27 at 160 simulations against itself, 100 pairs a row:
 *  0.1 34.0% ± 2.8, 0.25 22.3%, 0.5 13.3%, 1 12.5%). Against its search at 1,600, as the page plays, a glance costs more, so the
 *  Elo shown below full strength is if anything too high. Every move a glance is the floor, about 1,300. */
const SLIP_TABLE = [[0, 0], [0.1, 115], [0.25, 217], [0.5, 326], [1, 338]];

/** A position's key for repetition: placement, side, castling, en passant square. */
export const keyOf = b => { let k = ""; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } k += String.fromCharCode(48 + b.sq[s]); } return k + b.side + b.castle + b.ep; };

/** Whether the game is over here, from the side to move: null (it goes on), or its score (-1 mated, 0 a draw). */
export function ended(b, moves, history) {
  const k = endKind(b, moves, history);
  return k === null ? null : k === "mate" ? -1 : 0;
}

/** How the game ended here, or null: mate, stalemate, fifty (moves), bare (kings), repetition (third time). */
export function endKind(b, moves, history) {
  if (!moves.length) return b.inCheck() ? "mate" : "stalemate";
  if (b.half >= 100) return "fifty";
  if (b.bare()) return "bare";
  const k = keyOf(b);
  let seen = 0;
  for (const x of history) if (x === k) seen++;
  return seen >= 2 ? "repetition" : null;
}

class Node {
  constructor(prior) { this.P = prior; this.N = 0; this.W = 0; this.kids = null; }
  get Q() { return this.N ? this.W / this.N : 0; }
}

function gamma(rng, a) {                                // Marsaglia–Tsang, a < 1 by boosting
  if (a < 1) return gamma(rng, a + 1) * rng() ** (1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { const u1 = rng(), u2 = rng(); x = Math.sqrt(-2 * Math.log(u1 || 1e-12)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0);
    v = v ** 3;
    if (Math.log(rng() || 1e-12) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

/** One search from the board's position: the root's moves, their visits, and the root's value for the side to move. */
export function search(b, net, history, opts = DEFAULTS, rng = Math.random, noise = true) {
  const root = new Node(1), path = [];
  const expand = (node, hist) => {
    const moves = b.moves(), end = ended(b, moves, hist);
    if (end !== null) { node.end = end; return end; }
    const { priors, value } = evaluate(net, b, moves, hist.includes(keyOf(b)));
    node.moves = moves;
    node.kids = priors.map(p => new Node(p));
    return value;
  };
  let rootValue = expand(root, history);
  if (root.end !== undefined) return { moves: [], visits: [], value: root.end, end: root.end };
  if (noise && opts.noise) {
    const g = root.kids.map(() => gamma(rng, opts.alpha)), t = g.reduce((a, x) => a + x, 0);
    root.kids.forEach((k, i) => { k.P = (1 - opts.noise) * k.P + opts.noise * g[i] / t; });
  }
  root.N = 1; root.W = rootValue;
  for (let s = 0; s < opts.sims; s++) {
    let node = root;
    const hist = history.slice();
    path.length = 0;
    path.push(node);
    let v;
    for (;;) {
      if (node.end !== undefined) { v = node.end; break; }
      if (!node.kids) { v = expand(node, hist); break; }
      const sq = Math.sqrt(node.N);
      let best = -Infinity, bi = 0;
      for (let i = 0; i < node.kids.length; i++) {
        const k = node.kids[i], u = (k.N ? -k.Q : 0) + opts.cpuct * k.P * sq / (1 + k.N);   // a child's Q is its mover's
        if (u > best) { best = u; bi = i; }
      }
      hist.push(keyOf(b));
      b.make(node.moves[bi]);
      node = node.kids[bi];
      path.push(node);
    }
    // back up: v is the value for the side to move at the leaf; each ply above turns it over
    for (let i = path.length - 1; i >= 0; i--) { path[i].N++; path[i].W += v; v = -v; }
    for (let i = 1; i < path.length; i++) b.unmake();
  }
  return { moves: root.moves, visits: root.kids.map(k => k.N), value: root.Q };
}

// ---------- this page's side ----------
export const SLIP = SLIP_TABLE;
/** The slip that brings Monte Zero down to `target` Elo: 0 at full strength, the table's last at its floor and below. */
export function slipFor(target) {
  const drop = FULL_ELO - target;
  if (drop <= 0) return 0;
  for (let i = 1; i < SLIP.length; i++) {
    const [s0, d0] = SLIP[i - 1], [s1, d1] = SLIP[i];
    if (drop <= d1) return s0 + (s1 - s0) * (drop - d0) / (d1 - d0);
  }
  return SLIP[SLIP.length - 1][0];
}
export const FLOOR_ELO = FULL_ELO - SLIP_TABLE[SLIP_TABLE.length - 1][1];

/** The position after `moves` (UCI) from `fen`, with the keys of the positions before it (for repetitions), or null if a move isn't legal. */
export function positionOf(fen, moves) {
  const b = new Board(fen), hist = [];
  for (const u of moves) {
    const m = b.moves().find(x => uci(x) === u);
    if (m === undefined) return null;
    hist.push(keyOf(b));
    b.make(m);
  }
  return { b, hist };
}
/** Monte Zero's move (UCI) at `elo`: a search, or below full strength now and then a glance. rng for the tests. */
export function zeroMove(net, fen, moves, { elo = FULL_ELO, sims = SIMS, rng = Math.random } = {}) {
  const pos = positionOf(fen, moves);
  if (!pos) throw new Error("a move of the game isn't legal");
  const { b, hist } = pos, legal = b.moves();
  if (!legal.length) return null;
  if (rng() < slipFor(elo)) {
    const { priors } = evaluate(net, b, legal, hist.includes(keyOf(b)));
    let x = rng();
    for (let i = 0; i < legal.length; i++) { x -= priors[i]; if (x <= 0) return uci(legal[i]); }
    return uci(legal[legal.length - 1]);
  }
  const r = search(b, net, hist, { ...DEFAULTS, sims }, rng, false);
  return uci(r.moves[r.visits.indexOf(Math.max(...r.visits))]);
}
