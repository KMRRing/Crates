// Reduce motion: Codex's own switch (Settings on the games screen), off unless the player turns it on. The phone's Reduce
// Motion (iOS Settings, Accessibility) is NOT followed: it was on Korbi's mum's iPhone and a Carrom shot, a die, a card
// or a piece jumped straight to where it ended, so the game itself went missing (Korbi, 20 Dec 2026: "go through the
// entire app ... and rectify it"). With the switch on, what the games had done for the phone's setting is done again:
// ambient movement still, transitions short. theme.js sets `html.calm` before a page draws; the stylesheets' calm rules
// hang on that class, never on @media (prefers-reduced-motion). Key `settings:calm`, one device's (suite.js's LOCAL).
const KEY = "settings:calm";
export const calm = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function setCalm(on) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* private mode */ }
  document.documentElement.classList.toggle("calm", !!on);
  dispatchEvent(new Event("settings:calm"));
}
/** In the shape of matchMedia's answer, for code written for one: `.matches`, and change events when the switch moves. */
export const calmQuery = {
  get matches() { return calm(); },
  addEventListener(type, fn) { if (type === "change") addEventListener("settings:calm", fn); },
  removeEventListener(type, fn) { if (type === "change") removeEventListener("settings:calm", fn); },
  addListener(fn) { addEventListener("settings:calm", fn); },
  removeListener(fn) { removeEventListener("settings:calm", fn); },
};
