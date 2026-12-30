// Codex's home: the app opens on the screen of games, with no game open. Crates used to be the front page; a link
// made for it then (a shared board, a room, a run, a pool) still goes to Crates, now at crates.html.
const q = new URLSearchParams(location.search);
if (["b", "room", "run", "cat"].some(k => q.has(k))) location.replace(`crates.html${location.search}${location.hash}`);
else {
  const { bindSwitcher } = await import("./apps.js");
  bindSwitcher(document.getElementById("appsBtn"), null);
  const games = document.querySelector("dialog.apps");
  games.addEventListener("cancel", e => e.preventDefault());   // home has nothing behind it to close back to
  games.showModal();
  document.activeElement?.blur();                              // no focus ring on the first chip: nothing was chosen yet
  // the first time, what is what on this screen (Korbi, 30 Dec 2026: "eased into it with on screen tutorials")
  const { walk } = await import("./walk.js"), at = (...sel) => () => sel.map(q => games.querySelector(q)).filter(Boolean);
  walk("home", "first", [
    { say: "Tap a game to open it. The first time, it shows you how it's played. Its star keeps it at the top of this screen.", at: at(".app-row", ".app-star") },
    { say: "*Random* plays you a round of one game after another. *Choose* says which ones.", at: at(".rd-play", ".rd-choose") },
    { say: "One code for every phone and computer of yours: they share your scores, and the games you've left half played.", at: at("[data-solo]") },
    { say: "And one for two: a partner with the same code can play with you, each on your own phone, and you see how the other does.", at: at("[data-duo]") },
    { say: "Day or night, 2D or 3D, and what the questions are about: that's in *Settings*.", at: at("[aria-label=Settings]") },
  ], { last: "Got it" });
}
import "./pwa.js";
