// Monte Zero's moves off the page's thread (gambit-zero.js). A request { id, fen, moves, elo } is answered { id, move } or
// { id, error }. The net (4 MB, kept offline with the app) is read once, at the first request.
import { loadNet } from "./gambit-zero-net.js";
import { zeroMove } from "./gambit-zero.js";

let net = null;
const ready = () => net || (net = fetch(new URL("./gambit-zero-g29b.json", import.meta.url)).then(r => {
  if (!r.ok) throw new Error(`the net didn't load (${r.status})`);
  return r.json();
}).then(loadNet).catch(e => { net = null; throw e; }));

onmessage = async e => {
  const { id, fen, moves, elo } = e.data;
  try { postMessage({ id, move: zeroMove(await ready(), fen, moves, { elo }) }); }
  catch (err) { postMessage({ id, error: String(err?.message || err) }); }
};
