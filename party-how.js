// How a round of a party game goes, shown: four small phones play one through, a line of words under them, moving on by itself.
// Korbi, 30 Dec 2026: "Each game should have the user be eased into it with on screen tutorials." Every party game opened on its
// rules as a page of text, which nobody reads at a table. This stands on a game's start page, at the head of its rules, and in the
// lobby of whoever waits for the host to choose.
// The phones show what the real ones do (a word, a clue, a vote, a drawing growing line by line) and the bubbles what is said
// aloud. A tap goes on, a dot goes to its scene; with motion calmed nothing moves on by itself. It says the shape of a round, not
// every rule: the full rules are a tap away wherever it stands.
import { h } from "./party-kit.js";
import { calm } from "./motion.js";
import { emblemNode, NAMES as COURT } from "./party-coup-art.js";
import { BANDS } from "./party-gauge.js";

const YOU = "You", ADA = "Ada", BEN = "Ben", CLEO = "Cleo";
const NS = "http://www.w3.org/2000/svg";
const svg = (box, cls, ...parts) => { const n = document.createElementNS(NS, "svg"); n.setAttribute("viewBox", box); n.setAttribute("class", cls); n.setAttribute("aria-hidden", "true"); n.append(...parts); return n; };
const shape = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

// ---------- what a phone shows ----------
/** How long the longest word of a text is: what decides the size it can be set in on a small phone, so none is broken. */
const longest = text => Math.max(...text.split(" ").map(w => w.length));
/** A word, as large as fits a small phone. */
const word = (text, cls = "") => { const n = longest(text); return h("b", { class: `how-word${n > 9 ? " xs" : n > 7 ? " sm" : n > 5 ? " md" : ""} ${cls}`.trim() }, text); };
const small = text => h("span", { class: "how-small" }, text);
/** A phone's screen: its parts one under another. */
const face = (...parts) => h("div", { class: "how-face" }, ...parts);
/** Choices, one of them picked. */
const list = (items, picked = -1) => h("ul", { class: "how-list" }, ...items.map((t, i) => h("li", { class: `${i === picked ? "on" : ""}${longest(t) > 9 ? " xs" : ""}` }, t)));
/** What is being typed. */
const typed = text => h("span", { class: "how-typed" }, text);
/** Who everyone is, as one phone shows it: its own player's line unknown. */
const crib = rows => h("dl", { class: "how-crib" }, ...rows.flatMap(([who, name]) => [h("dt", {}, who), h("dd", { class: name === "?" ? "unknown" : "" }, name)]));
/** A line drawing, each stroke growing after the one before; `inks` colours them one by one. */
function drawing(strokes, { inks = [], still = 0 } = {}) {
  return svg("0 0 100 100", "how-draw", ...strokes.map((d, i) => {
    const p = shape("path", { d, pathLength: "1", style: `--k:${Math.max(0, i - still)};${inks[i] ? `stroke:var(${inks[i]})` : ""}` });
    if (i < still) p.setAttribute("class", "still");
    return p;
  }));
}
const LIGHTHOUSE = ["M40 88L45 40H55L60 88Z", "M42 40V29H58V40", "M40 29L50 18L60 29Z", "M43 62H57M42 75H58", "M62 32L90 24M62 37L90 45", "M14 90Q27 83 40 90T66 90T92 90"];
const WORRIED = [...LIGHTHOUSE, "M47 48v3M53 48v3M46 57Q50 53 54 57", "M32 22q-5 7 0 9q5-2 0-9M28 40q-5 7 0 9q5-2 0-9"];
const SKIING_CAT = ["M40 34a10 10 0 1 0 20 0a10 10 0 1 0-20 0", "M42 27L41 16L49 24M51 24L59 16L58 27", "M41 35L29 32M41 37L30 40M59 35L71 32M59 37L70 40", "M38 46Q32 62 40 66H60Q68 62 62 46", "M44 66V78M56 66V78", "M18 80H74Q82 80 84 73", "M38 50L22 76M62 50L80 70"];
const GIRAFFE = ["M28 57Q44 48 58 55L70 19", "M70 19L85 25L73 31", "M12 88H88", "M28 57V87M36 60V87M52 58V87M58 55V87"];
/** A scale between two opposites: where the target is (its bands shown), and needles on it. */
function dial({ target = null, needles = [], covered = false }) {
  const at = (v, r) => { const a = Math.PI * (1 - v / 100); return [50 + r * Math.cos(a), 52 - r * Math.sin(a)]; };
  const wedge = (a, b, cls) => { const [x0, y0] = at(a, 42), [x1, y1] = at(b, 42); return shape("path", { d: `M50 52L${x0} ${y0}A42 42 0 0 1 ${x1} ${y1}Z`, class: cls }); };
  const parts = [shape("path", { d: "M8 52A42 42 0 0 1 92 52Z", class: "how-dial-face" })];
  if (target != null) parts.push(...[...BANDS].reverse().map(([w, p]) => wedge(target - w, target + w, `b${p}`)));
  if (covered) parts.push(shape("path", { d: "M8 52A42 42 0 0 1 92 52Z", class: "how-dial-cover" }));
  for (const [v, ink] of needles) { const [x, y] = at(v, 40); parts.push(shape("line", { x1: 50, y1: 52, x2: x, y2: y, class: "how-needle", style: `stroke:var(${ink})` })); }
  return svg("0 0 100 56", "how-dial", ...parts, shape("circle", { cx: 50, cy: 52, r: 3.5, class: "how-hub" }));
}
const scale = more => face(dial(more), h("span", { class: "how-ends" }, h("i", {}, "Cold"), h("i", {}, "Hot")));
/** Coins: s silver, l lead, b lying face down. */
const coins = (row, cls = "") => h("span", { class: `how-coins ${cls}`.trim() }, ...[...row].map(c => h("i", { class: { s: "silver", l: "lead", b: "back" }[c] })));
/** Two cards of the court, the lost ones turned over. */
const court = (...cards) => h("span", { class: "how-court" }, ...cards.map(([id, gone]) => h("i", { class: gone ? "gone" : id ? id : "back" }, id ? emblemNode(id, "how-emblem") : null, id ? h("small", {}, COURT[id]) : null)));
/** A playing card, and what comes after it. */
const card = (rank, suit, cls = "") => h("span", { class: `how-card${"♥♦".includes(suit) ? " red" : ""} ${cls}`.trim() }, rank, h("i", {}, suit));
/** The key to a board of 25: whose each word is (a the crew's, b the others', x the reef, . nobody's), hidden (?) on the crew's own phones. */
const key = cells => h("span", { class: "how-key" }, ...[...cells].map(c => h("i", { class: { a: "a", b: "b", x: "x", "?": "q" }[c] || "" })));
/** The 25 words, most of them only lines here; `open` are the ones uncovered. */
const board = (words, open = {}) => h("span", { class: "how-board" }, ...Array.from({ length: 25 }, (_, i) => h("i", { class: open[i] || "" }, words[i] || h("u", {}))));

/** One player: their phone's screen, what they say aloud, how they stand at the end of the scene. */
const seat = (who, screen, more = {}) => ({ who, screen, ...more });
/** The same screen for several players. */
const all = (names, make) => names.map(who => seat(who, make(who)));

const KEY = "ab.a.bab.aabx.ab.abb.ab.a";                          // nine, eight, seven and the reef, as Cryptic deals them
const seen = (...open) => [...KEY].map((c, i) => (open.includes(i) ? c : "?")).join("");   // what the crew see of it
const SEA = { 3: "WAVE", 10: "RIVER", 6: "HARE", 12: "DRUM", 19: "BANK" };

// ---------- the rounds ----------
/** Each game's round: scenes of { say, seats, top } (top: what all of them look at, over the phones). */
export const ROUNDS = {
  undercover: [
    { say: "Everyone gets a word. It's the same for all but one of you, and that one isn't told.", seats: () => [seat(YOU, face(word("TEA"))), seat(ADA, face(word("TEA"))), seat(BEN, face(word("COFFEE")), { odd: true }), seat(CLEO, face(word("TEA")))] },
    { say: "In turn, each says one thing about their word, aloud. Not too much: the others are listening for a wrong note.", seats: () => [seat(YOU, face(word("TEA")), { aloud: "It's hot" }), seat(ADA, face(word("TEA")), { aloud: "Goes with milk" }), seat(BEN, face(word("COFFEE")), { aloud: "Keeps me up", odd: true }), seat(CLEO, face(word("TEA")), { aloud: "Four o'clock" })] },
    { say: "Everyone votes. The most votes is out.", seats: () => [seat(YOU, face(small("Your vote"), list([ADA, BEN, CLEO], 1))), seat(ADA, face(small("Your vote"), list([YOU, BEN, CLEO], 1))), seat(BEN, face(small("Your vote"), list([YOU, ADA, CLEO], 2))), seat(CLEO, face(small("Your vote"), list([YOU, ADA, BEN], 2)))] },
    { say: "Find the undercover and the rest of you win. If they're still in when only two are left, they do.", seats: () => [seat(YOU, face(word("TEA")), { mark: "✓" }), seat(ADA, face(word("TEA")), { mark: "✓" }), seat(BEN, face(word("COFFEE"), small("undercover")), { mark: "out", gone: true }), seat(CLEO, face(word("TEA")), { mark: "✓" })] },
  ],
  whoami: [
    { say: "Everyone is somebody. Your phone shows who the others are, and never who you are.", seats: () => [seat(YOU, face(crib([[YOU, "?"], [ADA, "Cleopatra"], [BEN, "Mozart"]]))), seat(ADA, face(crib([[ADA, "?"], [BEN, "Mozart"], [YOU, "Einstein"]]))), seat(BEN, face(crib([[BEN, "?"], [YOU, "Einstein"], [ADA, "Cleopatra"]])))] },
    { say: "On your turn, ask the table yes-or-no questions about yourself, aloud.", seats: () => [seat(YOU, face(small("Your turn"), word("?")), { aloud: "Am I alive?", on: true }), seat(ADA, face(small("You:"), word("Einstein")), { aloud: "No" }), seat(BEN, face(small("You:"), word("Einstein")), { aloud: "No" })] },
    { say: "At the first no, tap Next: it's the next player's turn.", seats: () => [seat(YOU, face(small("Ada:"), word("Cleopatra")), { aloud: "Yes" }), seat(ADA, face(small("Your turn"), word("?")), { aloud: "Am I a queen?", on: true }), seat(BEN, face(small("Ada:"), word("Cleopatra")), { aloud: "Yes" })] },
    { say: "Think you know? Say it aloud: the table tells you.", seats: () => [seat(YOU, face(small("Your turn"), word("?")), { aloud: "Einstein?", on: true, mark: "✓" }), seat(ADA, face(small("You:"), word("Einstein")), { aloud: "Yes!" }), seat(BEN, face(small("You:"), word("Einstein")), { aloud: "Yes!" })] },
  ],
  cue: [
    { say: "A card comes up on every phone: a question to answer, a word to act, a sentence to finish.", seats: () => all([YOU, ADA, BEN, CLEO], () => face(small("Describe"), word("An airport"))) },
    { say: "One player is X. With *No cue* X's card is blank, and they work it out from the rest of you.", seats: () => [seat(YOU, face(small("Describe"), word("An airport")), { aloud: "You queue there" }), seat(ADA, face(small("Describe"), word("An airport")), { aloud: "Runways!" }), seat(BEN, face(small("You're X"), word("?")), { on: true, aloud: "An airport?" }), seat(CLEO, face(small("Describe"), word("An airport")), { aloud: "Passport" })] },
    { say: "With *A different cue* X gets a twin of the card, and nobody knows who has it. Talk, and find them.", seats: () => [seat(YOU, face(small("Describe"), word("An airport")), { aloud: "I hate queues" }), seat(ADA, face(small("Describe"), word("An airport")), { aloud: "Long goodbyes" }), seat(BEN, face(small("Describe"), word("A station")), { odd: true, aloud: "Mind the gap" }), seat(CLEO, face(small("Describe"), word("An airport")), { aloud: "Hm…" })] },
    { say: "*Reveal* shows who it was. Anyone taps *Next* for another card.", seats: () => [seat(YOU, face(small("X was Ben"), word("A station"))), seat(ADA, face(small("X was Ben"), word("A station"))), seat(BEN, face(small("You were X"), word("A station")), { on: true }), seat(CLEO, face(small("X was Ben"), word("A station")))] },
  ],
  echo: [
    { say: "You all play together. One of you guesses; the others are shown the word.", seats: () => [seat(YOU, face(small("You guess"), word("?")), { on: true }), ...all([ADA, BEN, CLEO], () => face(word("MOON")))] },
    { say: "Each writes a clue of one word, without seeing anyone else's.", seats: () => [seat(YOU, face(small("You guess"), word("?")), { on: true }), seat(ADA, face(word("MOON"), typed("night"))), seat(BEN, face(word("MOON"), typed("cheese"))), seat(CLEO, face(word("MOON"), typed("night")))] },
    { say: "The same clue twice cancels out, both of them. So don't write the obvious one.", seats: () => [seat(YOU, face(small("You guess"), word("?")), { on: true }), seat(ADA, face(word("MOON"), h("s", {}, "night"))), seat(BEN, face(word("MOON"), typed("cheese"))), seat(CLEO, face(word("MOON"), h("s", {}, "night")))] },
    { say: "You see what's left and have one guess. Right, and you've all won the card.", seats: () => [seat(YOU, face(word("cheese")), { on: true, aloud: "The Moon!", mark: "✓" }), ...all([ADA, BEN, CLEO], () => face(word("MOON")))] },
  ],
  decoy: [
    { say: "A question hardly anyone can answer. Everyone writes a lie that might pass for the truth.", top: () => h("p", { class: "how-question" }, "A group of flamingos is called a …"), seats: () => [seat(YOU, face(typed("ballet"))), seat(ADA, face(typed("blush"))), seat(BEN, face(typed("parade"))), seat(CLEO, face(typed("stilt")))] },
    { say: "The lies and the truth are shown together. Pick the one you believe.", top: () => h("p", { class: "how-question" }, "A group of flamingos is called a …"), seats: () => [seat(YOU, face(list(["BLUSH", "FLAMBOYANCE", "PARADE", "STILT"], 1))), seat(ADA, face(list(["BALLET", "FLAMBOYANCE", "PARADE", "STILT"], 0))), seat(BEN, face(list(["BALLET", "BLUSH", "FLAMBOYANCE", "STILT"], 2))), seat(CLEO, face(list(["BALLET", "BLUSH", "FLAMBOYANCE", "PARADE"], 0)))] },
    { say: "Finding the truth is worth 1,000. Every player your lie fooled is worth 500.", top: () => h("p", { class: "how-question" }, "A group of flamingos is called a ", h("b", {}, "flamboyance")), seats: () => [seat(YOU, face(small("Truth found"), small("2 fooled")), { mark: "+2,000" }), seat(ADA, face(small("Fell for yours")), { mark: "0" }), seat(BEN, face(small("Truth found")), { mark: "+1,000" }), seat(CLEO, face(small("Fell for yours")), { mark: "0" })] },
  ],
  gauge: [
    { say: "One of you is shown a target on a scale between two opposites. The others see only the scale.", seats: () => [seat(YOU, scale({ target: 38 }), { on: true }), ...all([ADA, BEN, CLEO], () => scale({ covered: true }))] },
    { say: "They write a clue that sits just there, and say no more.", seats: () => [seat(YOU, scale({ target: 38 }), { on: true, aloud: "Lukewarm tea" }), ...all([ADA, BEN, CLEO], () => scale({ covered: true }))] },
    { say: "Everyone else turns their dial to where they think the clue belongs.", seats: () => [seat(YOU, scale({ target: 38 }), { on: true }), seat(ADA, scale({ needles: [[40, "--p1"]] })), seat(BEN, scale({ needles: [[60, "--p2"]] })), seat(CLEO, scale({ needles: [[31, "--p3"]] }))] },
    { say: "4 points in the middle of the target, then 3, then 2. The clue-giver gets the others' average.", seats: () => [seat(YOU, scale({ target: 38, needles: [[40, "--p1"], [60, "--p2"], [31, "--p3"]] }), { on: true, mark: "+2.3" }), seat(ADA, scale({ target: 38, needles: [[40, "--p1"]] }), { mark: "+4" }), seat(BEN, scale({ target: 38, needles: [[60, "--p2"]] }), { mark: "0" }), seat(CLEO, scale({ target: 38, needles: [[31, "--p3"]] }), { mark: "+3" })] },
  ],
  sketch: [
    { say: "One of you draws. Choose one of three words.", seats: () => [seat(YOU, face(list(["Teapot", "Lighthouse", "Gravity"], 1)), { on: true }), ...all([ADA, BEN, CLEO], () => face(small("You are choosing a word")))] },
    { say: "The drawing shows on every phone as you make it. No letters, no numbers.", seats: () => all([YOU, ADA, BEN, CLEO], () => face(drawing(LIGHTHOUSE))).map((s, i) => ({ ...s, on: !i })) },
    { say: "The others type guesses, as many as they like.", seats: () => [seat(YOU, face(drawing(LIGHTHOUSE, { still: 9 })), { on: true }), seat(ADA, face(drawing(LIGHTHOUSE, { still: 9 }), typed("tower"))), seat(BEN, face(drawing(LIGHTHOUSE, { still: 9 }), typed("lighthouse")), { mark: "✓" }), seat(CLEO, face(drawing(LIGHTHOUSE, { still: 9 }), typed("rocket")))] },
    { say: "The sooner they get it, the more it's worth: 300 at once, 50 on the bell. You score their average.", seats: () => [seat(YOU, face(word("Lighthouse")), { on: true, mark: "+130" }), seat(ADA, face(word("Lighthouse")), { mark: "+120" }), seat(BEN, face(word("Lighthouse")), { mark: "+270" }), seat(CLEO, face(word("rocket", "wrong")), { mark: "0" })] },
  ],
  whispers: [
    { say: "Everyone writes something to draw, the odder the better, on the first page of their own book.", seats: () => [seat(YOU, face(small("Your book"), typed("A cat on skis"))), seat(ADA, face(small("Your book"), typed("A sad toaster"))), seat(BEN, face(small("Your book"), typed("Two moons")))] },
    { say: "The books go round. You draw the words you're passed.", seats: () => [seat(YOU, face(word("A cat on skis")), { mark: "→" }), seat(ADA, face(small("A cat on skis"), drawing(SKIING_CAT)), { on: true }), seat(BEN, face(small("…")))] },
    { say: "The next player sees only your drawing, and writes what they make of it.", seats: () => [seat(YOU, face(small("…"))), seat(ADA, face(drawing(SKIING_CAT, { still: 9 })), { mark: "→" }), seat(BEN, face(drawing(SKIING_CAT, { still: 9 }), typed("A fox ironing")), { on: true })] },
    { say: "When every book has been all the way round, you read them out. No points: there's what your words became.", seats: () => [seat("First", face(word("A cat on skis"))), seat("Then", face(drawing(SKIING_CAT, { still: 9 }))), seat("Last", face(word("A fox ironing")))] },
  ],
  forger: [
    { say: "Everyone sees the same word, except one: the forger, who only knows it's an animal.", seats: () => [seat(YOU, face(small("An animal"), word("Giraffe"))), seat(ADA, face(small("An animal"), word("Giraffe"))), seat(BEN, face(small("An animal"), word("Forger")), { odd: true }), seat(CLEO, face(small("An animal"), word("Giraffe")))] },
    { say: "In turn, twice round, each adds one line to the same drawing. Show that you know, but don't give it away.", seats: () => all([YOU, ADA, BEN, CLEO], () => face(drawing(GIRAFFE, { inks: ["--p0", "--p1", "--p2", "--p3"] }))) },
    { say: "Then everyone votes for the forger.", seats: () => [seat(YOU, face(small("Your vote"), list([ADA, BEN, CLEO], 1))), seat(ADA, face(small("Your vote"), list([YOU, BEN, CLEO], 1))), seat(BEN, face(small("Your vote"), list([YOU, ADA, CLEO], 0))), seat(CLEO, face(small("Your vote"), list([YOU, ADA, BEN], 2)))] },
    { say: "Caught, the forger can still win by naming the word.", seats: () => [seat(YOU, face(word("Giraffe"))), seat(ADA, face(word("Giraffe"))), seat(BEN, face(small("Name it"), typed("giraffe")), { on: true, aloud: "A giraffe!", mark: "✓" }), seat(CLEO, face(word("Giraffe")))] },
  ],
  gallery: [
    { say: "Everyone is given a strange title, and draws it without telling.", seats: () => [seat(YOU, face(small("A nervous lighthouse"), drawing(WORRIED)), { on: true }), ...all([ADA, BEN, CLEO], () => face(small("Drawing their own")))] },
    { say: "The drawings are hung one at a time. The others each write a title that might be the real one.", seats: () => [seat(YOU, face(drawing(WORRIED, { still: 9 })), { on: true }), seat(ADA, face(drawing(WORRIED, { still: 9 }), typed("Late for work"))), seat(BEN, face(drawing(WORRIED, { still: 9 }), typed("Rocket in the rain"))), seat(CLEO, face(drawing(WORRIED, { still: 9 }), typed("Afraid of ships")))] },
    { say: "All the titles are shown together. Pick the real one.", seats: () => [seat(YOU, face(drawing(WORRIED, { still: 9 })), { on: true }), seat(ADA, face(list(["A nervous lighthouse", "Afraid of ships", "Rocket in the rain"], 0))), seat(BEN, face(list(["A nervous lighthouse", "Afraid of ships", "Late for work"], 1))), seat(CLEO, face(list(["A nervous lighthouse", "Late for work", "Rocket in the rain"], 0)))] },
    { say: "Finding it is worth 1,000, and 500 to the artist. Every player your title fooled is worth 500.", seats: () => [seat(YOU, face(word("A nervous lighthouse")), { on: true, mark: "+1,000" }), seat(ADA, face(small("Found it")), { mark: "+1,000" }), seat(BEN, face(small("Fell for Cleo's")), { mark: "0" }), seat(CLEO, face(small("Found it"), small("1 fooled")), { mark: "+1,500" })] },
  ],
  hilo: [
    { say: "One deck of cards. Say whether the next is higher or lower, then tap.", top: () => h("div", { class: "how-cards" }, card("8", "♣"), card("", "", "back")), seats: () => [seat(YOU, null, { aloud: "Higher", on: true }), seat(ADA, null), seat(BEN, null)] },
    { say: "Right, and it's the next player's go.", top: () => h("div", { class: "how-cards" }, card("8", "♣"), card("K", "♥")), seats: () => [seat(YOU, null, { mark: "✓" }), seat(ADA, null, { aloud: "Lower", on: true }), seat(BEN, null)] },
    { say: "Wrong, and you lose. The same rank again and you lose too. Aces are high.", top: () => h("div", { class: "how-cards" }, card("K", "♥"), card("K", "♠")), seats: () => [seat(YOU, null), seat(ADA, null, { mark: "✕", gone: true }), seat(BEN, null)] },
  ],
  coup: [
    { say: "Everyone has two secret cards and two coins. Lose both cards and you're out.", seats: () => [seat(YOU, face(court(["duke"], ["contessa"]), coins("ss"))), ...all([ADA, BEN], () => face(court([], []), coins("ss")))] },
    { say: "On your turn, take one action. Some belong to a card: the Syndic takes 3 coins.", seats: () => [seat(YOU, face(court(["duke"], ["contessa"]), coins("sssss")), { on: true, aloud: "I'm the Syndic: 3 coins" }), ...all([ADA, BEN], () => face(court([], []), coins("ss")))] },
    { say: "You may claim a card you don't have. Anyone may say so.", seats: () => [seat(YOU, face(court(["duke"], ["contessa"]), coins("sssss")), { aloud: "You're lying!" }), seat(ADA, face(court([], []), coins("ss")), { on: true, aloud: "I'm the Privateer: I take 2 of Ben's" }), seat(BEN, face(court([], []), coins("ss")))] },
    { say: "If they were lying, they lose a card. If they weren't, you do. The last one with a card wins.", seats: () => [seat(YOU, face(court(["duke"], ["contessa"]), coins("sssss")), { mark: "✓" }), seat(ADA, face(court([], ["assassin", true]), coins("ss")), { mark: "−1 card" }), seat(BEN, face(court([], []), coins("ss")))] },
  ],
  pewter: [
    { say: "Everyone has four coins: three silver and one lead.", seats: () => all([YOU, ADA, BEN], () => face(coins("sssl", "wide"))) },
    { say: "Each lays one face down. Then, in turn, add another on top, or open the bidding.", seats: () => [seat(YOU, face(coins("bb", "stack"), small("2 laid"))), seat(ADA, face(coins("b", "stack"), small("1 laid"))), seat(BEN, face(coins("bb", "stack"), small("2 laid")))] },
    { say: "A bid is how many coins you'll turn over without finding lead. The highest bidder has to do it.", seats: () => [seat(YOU, face(coins("bb", "stack"), small("2 laid")), { aloud: "Three", on: true }), seat(ADA, face(coins("b", "stack"), small("1 laid")), { aloud: "Pass" }), seat(BEN, face(coins("bb", "stack"), small("2 laid")), { aloud: "Pass" })] },
    { say: "Your own stack first, then anyone's. All silver wins the round, and two rounds win. Lead costs you a coin.", seats: () => [seat(YOU, face(coins("ss", "stack"), small("turned")), { on: true, mark: "✓" }), seat(ADA, face(coins("s", "stack"), small("turned"))), seat(BEN, face(coins("bb", "stack"), small("2 laid")))] },
  ],
  beacon: [
    { say: "Two crews and 25 words. Only each crew's pilot sees whose words are whose.", top: () => board(SEA), seats: () => [seat("Pilot", face(key(KEY)), { on: true }), ...all([YOU, ADA], () => face(key(seen())))] },
    { say: "The pilot gives one word, and how many of your words it points to.", top: () => board(SEA), seats: () => [seat("Pilot", face(key(KEY)), { on: true, aloud: "Water, 2" }), seat(YOU, face(key(seen())), { aloud: "River?" }), seat(ADA, face(key(seen())), { aloud: "Wave!" })] },
    { say: "Tap the words you think it means. One of your own, and you may go on.", top: () => board(SEA, { 3: "a", 10: "a" }), seats: () => [seat("Pilot", face(key(KEY)), { on: true, mark: "✓ ✓" }), ...all([YOU, ADA], () => face(key(seen(3, 10))))] },
    { say: "The other crew's word ends your turn. The reef, one black word, loses the game at once.", top: () => board(SEA, { 3: "a", 10: "a", 19: "b" }), seats: () => [seat("Pilot", face(key(KEY)), { on: true }), ...all([YOU, ADA], () => face(key(seen(3, 10, 19))))] },
  ],
};
/** Whether a game has its round to show. */
export const hasRound = id => !!ROUNDS[id];

const boldly = text => text.split(/\*([^*]+)\*/).map((t, i) => (i % 2 ? h("b", {}, t) : t));
const LOOK = 100, SHOWN = say => 2600 + say.length * 48;            // ms: between looks at the clock; how long a scene stands, by its words
const kept = new Map();                                             // "place:game" -> its show: the lobby redraws whenever someone joins, and the show goes on

/**
 * The round of game `id`, as an element that plays by itself while it is on the page; null for a game that has none. One for each
 * `place` it stands in (the page, the rules' sheet), given again when that place is redrawn.
 */
export function howItGoes(id, place = "page") {
  const scenes = ROUNDS[id], name = `${place}:${id}`;
  if (!scenes) return null;
  if (kept.has(name)) { kept.get(name).wake(); return kept.get(name).el; }
  const top = h("div", { class: "how-top" }), stage = h("div", { class: "how-stage" }), say = h("p", { class: "how-say" });
  const dots = h("div", { class: "how-dots" }, ...scenes.map((_, i) => h("button", { type: "button", "aria-label": `Part ${i + 1} of ${scenes.length}`, onclick: e => { e.stopPropagation(); show(i); } })));
  const el = h("div", { class: "how", "data-game": id, role: "group", "aria-label": "How a round goes" }, h("h3", { class: "pa-h how-h" }, "How a round goes"),
    h("div", { class: "how-frame", onclick: () => show(at + 1) }, top, stage, say), dots);
  let at = 0, since = 0, timer = 0, away = 0;
  // a part that is as it was in the scene before stays where it is; a new one comes in
  const put = (box, node) => { const was = box.firstElementChild; if (was && node && was.outerHTML === node.outerHTML) return; box.replaceChildren(...(node ? [node] : [])); };
  function show(k) {
    at = (k + scenes.length) % scenes.length;
    since = performance.now();
    const s = scenes[at], seats = s.seats();
    put(top, s.top?.() || null);
    top.hidden = !s.top;
    while (stage.children.length > seats.length) stage.lastElementChild.remove();
    while (stage.children.length < seats.length) stage.append(h("div", { class: "how-seat" }, h("div", { class: "how-aloud" }), h("div", { class: "how-phone" }), h("div", { class: "how-foot" }, h("span", { class: "how-name" }), h("span", { class: "how-mark" }))));
    seats.forEach((p, i) => {
      const box = stage.children[i], [aloud, phone, foot] = box.children, [name, mark] = foot.children;
      box.className = `how-seat${p.on ? " on" : ""}${p.odd ? " odd" : ""}${p.gone ? " gone" : ""}${p.screen ? "" : " bare"}`;
      box.style.setProperty("--i", i);
      put(aloud, p.aloud ? h("span", {}, p.aloud) : null);
      put(phone, p.screen);
      name.textContent = p.who;
      put(mark, p.mark ? h("b", { class: /^(0|✕|out|−)/.test(p.mark) ? "bad" : "" }, p.mark) : null);
    });
    say.replaceChildren(...boldly(s.say));
    [...dots.children].forEach((d, i) => d.setAttribute("aria-current", String(i === at)));
  }
  const look = () => {
    if (!el.isConnected) { if ((away += 1) > 20) { clearInterval(timer); timer = 0; } return; }    // off the page for two seconds: asleep until it is wanted again
    away = 0;
    if (calm() || document.hidden || !el.offsetParent) { since = performance.now(); return; }
    if (performance.now() - since > SHOWN(scenes[at].say)) show(at + 1);
  };
  const wake = () => { away = 0; if (!timer) { since = performance.now(); timer = setInterval(look, LOOK); } };
  show(0);
  wake();
  kept.set(name, { el, wake });
  return el;
}
