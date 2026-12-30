// What each setting does, in a line or two, for the tour of a game's settings (settings-tour.js). Keyed by the label its row
// carries in the menu; SAID holds what is said wherever a label means the same thing, GAMES what a game says itself.
// tests/welcome.mjs reads every game's menu and fails on a label with no words here.
//   say      what it does (*bold* between stars)
//   options  a line per choice, shown while the board shows it, or once it is tapped
//   show     "live": the choices are played on the board, safe at any moment; "fresh": only before anything has been played (it
//            deals again); left out: the words say it (nothing to see, or it waits for the next game)
//   when     a media query the show needs (a setting that only counts with the phone held sideways)
//   at       a selector for what it changes, ringed; a game gives `spots` where a selector can't say it (welcome.js)
//   stay     how long each choice is shown, ms (a 3D scene needs longer than a colour)
//   title    the bubble's name for it, when the label says more than a name
//   skip     left out of the tour: a list to pick a level from, which says what it is

/** Settings that are the same row in every game: shown once, in whichever game comes first, and from then on only from the menu. */
export const SHARED = new Set(["Volume", "Level, from the next game", "Learning", "Region"]);

const LOOK = 2600;                                            // a 3D scene has to be built, then looked at
const LEVELS_ROW = { say: "", skip: true };
const SAID = {
  Volume: { say: "How loud every game is, down to silent. One volume for the whole app." },
  "Level, from the next game": { title: "Level", say: "How hard the next game is. *Auto* follows you: win and it gets harder, lose and it eases off." },
  Learning: { say: "What comes back. *No repeats* keeps to what you haven't seen lately, *Revise* mixes in what you missed, *Learn* asks it until it sticks. One choice for every knowledge game." },
  Region: { say: "Which part of the world the questions come from." },
  View: {
    say: "How it is drawn. The game is the same either way.", show: "live", stay: LOOK,
    options: { "3D": "drag to turn it, pinch to zoom.", Table: "seen from above.", Flat: "seen from above, and easy on the battery.", Board: "seen from above, as in a book.", "2D": "seen from above, and easy on the battery." },
  },
  Coach: { say: "Puts a *Hint* button beside you: the move the computer would make, and why.", show: "live", options: { On: "the Hint button is there.", Off: "no Hint button, no advice." } },
  "Table talk": { say: "The language the other players call their moves in, or silence." },
  Players: { say: "How many sit at the table, you included. From the next game." },
  Opponent: { say: "The computer, or someone beside you on this phone. From the next game." },
  Chapter: LEVELS_ROW, Level: LEVELS_ROW, Lesson: LEVELS_ROW, Voyage: LEVELS_ROW, Area: LEVELS_ROW, "Levels to play": LEVELS_ROW,
};

const PLAY_TRACKS = { say: "*Levels* go step by step. *Free play* deals any puzzle. *Infinite* deals new ones like the levels you tick, once you have beaten one." };
const TILT = { say: "Lean the phone and the pieces lean with it, so you see round them. It asks for the phone's motion sensor." };

const GAMES = {
  // ---------- knowledge ----------
  crates: {
    Learning: { say: "What comes back. *Learn* deals groups you got wrong before, *No repeats* only new ones, *Clue learn* gives the clue first. *Off* deals anything." },
    "Countries from": { say: "Which countries may be on a board. Untick a part of the world to leave it out." },
  },
  punt: { Length: { say: "Questions in a run: *15*, *100*, or *Endless* until your money is gone." } },
  order: { Order: { say: "What you put in order: *Dates*, *Quantities* such as heights and sizes, or *History*, the steps of one story." } },
  chart: { Map: { say: "Where the pins go: a flat map, or a globe you turn.", show: "live", stay: LOOK, options: { "2D map": "the whole world at once.", "3D globe": "drag to turn it, pinch to zoom." } } },
  spyglass: {
    Pictures: { say: "What you look at: everything, or only art, buildings, flags or the outlines of countries." },
    "Flags and outlines": { say: "Makes flags harder: *Black and white* takes the colour out, *Ink* leaves only the lines." },
  },
  crossword: { Clues: { say: "*Classic* clues are about words, *Almanac* clues about the world. *Both* mixes them, *Numbers* has you work figures out." } },
  lode: { View: { say: "A flat board, or a small planet you turn, with words running over its edges.", show: "fresh", stay: LOOK, options: { Planet: "drag to turn it.", Flat: "the whole board at once." } } },
  nonogram: { Mode: { say: "What you uncover: *Flags*, *Countries*, countries on six-sided cells, a woven *Cloth*, or *Survey*, which is dug out of a block in 3D." } },
  survey: {
    Mode: { say: "What you uncover: *Flags*, *Countries*, countries on six-sided cells, a woven *Cloth*, or *Survey*, dug out of a block in 3D." },
    Play: { say: "*Levels* go step by step. *Free play* deals any block." },
  },
  // ---------- puzzles ----------
  sudoku: {
    Mode: { say: "*Calcudoku* is the same idea with sums: cages of squares and what they come to." },
    Kind: { say: "*Diagonals*: the two long diagonals hold 1 to 9 too. *Jigsaw*: crooked boxes. *Killer*: cages with sums, and few numbers given. From the next puzzle." },
    View: { say: "The grid as it is, or on a sheet of paper on a desk.", show: "live", stay: LOOK, options: { Desk: "drag to turn it.", Flat: "easy on the battery." } },
    "Mark repeats": { say: "The same number twice in a row, a column or a box turns red." },
  },
  calcudoku: {
    Mode: { say: "*Nonet* is the plain grid: 1 to 9 once in every row, column and box." },
    Kind: { say: "*Hidden* shows what a cage comes to but not whether to add, take, multiply or divide. *Products* only multiplies. From the next puzzle." },
    "Mark clashes": { say: "The same number twice in a row or column turns red, and so does a full cage that doesn't come out." },
  },
  kakuro: {
    Kind: { say: "Each run adds up to its clue, or multiplies to it. From the next puzzle." },
    "Mark mistakes": { say: "A digit that isn't the answer's turns red as you write it." },
  },
  mines: { Shape: { say: "What the mines lie under. A cell counts the mines it touches, whatever its shape.", show: "fresh", stay: 2200, options: { Squares: "up to eight neighbours.", Hexes: "up to six neighbours.", "Cube 3D": "drag to turn it.", "Football 3D": "five and six-sided cells. Drag to turn it." } } },
  assay: { Play: { say: "What you guess: *Words*, *Primes* (five-digit prime numbers) or *Equations*. *Levels* mixes them, step by step." } },
  bridges: { Play: PLAY_TRACKS, Board: { say: "Islands on squares, or on hexes with six directions. It deals a new puzzle." } },
  nurikabe: { Play: PLAY_TRACKS, Twists: { say: "Extra rules for free play: numbers that give a range, numbers that hide, bridges between fields." } },
  lanterns: { Play: PLAY_TRACKS, Board: { say: "Light runs along rows and columns, or six ways on hexes. It deals a new puzzle." }, Twists: { say: "Extra rules for free play: clues that give a range, lanterns that reach only so far, mirrors that bend the light." } },
  moor: { Play: PLAY_TRACKS, Board: { say: "Docks on squares or on hexes. It deals a new puzzle." }, Twists: { say: "Extra rules for free play: sea walls, docks that take two barges, counts that give a range." } },
  slitherlink: {
    Play: { say: "*Levels* go step by step. *Free play* deals any puzzle." },
    Board: { say: "Squares, or hexes with six sides. From the next puzzle." },
    Twist: { say: "Extra rules: *Ranges* gives a number as from and to, *Tunnels* let the line leave at one edge and come back at another." },
    View: { say: "Ink on a chart, or a fence built on the land.", show: "live", stay: LOOK },
  },
  asterism: {
    Shape: { say: "Stars on one flat sheet, or on hexes stacked in depth." },
    View: { say: "Stars hanging in space, or the same puzzle on a plain grid.", show: "live", stay: LOOK, options: { Space: "drag to turn it.", "Flat grid": "easy on the battery." } },
  },
  // ---------- cards and dice ----------
  tribute: {
    "Your cards, held sideways": { title: "Your cards sideways", say: "With the phone held sideways, 27 cards stand in columns of one rank, or in one long row.", show: "live", when: "(orientation: landscape) and (min-width: 700px)", options: { Stacked: "a column for each rank.", "Spread out": "one row, every card showing." } },
  },
  contract: { View: { say: "Everything flat on one sheet, or the four hands round a table.", show: "live", stay: LOOK, options: { Table: "partners sit across from each other.", Flat: "seen from above, and easy on the battery." } } },
  tarot: { "On this phone": { say: "How many of the players share this phone. It is passed round, and each hand is covered until its owner has it." } },
  bones: { Game: { say: "*Partnership*: two against two, to 100. *Gaple*: everyone for themselves. *Fives and Threes*: score when the ends add to a multiple of five or three. From the next game." } },
  solitaire: {
    Game: {
      say: "Six games. The one on the table is kept for when you come back to it.", show: "fresh", stay: 2100,
      options: {
        "Klondike · draw one": "seven columns, one card turned at a time.", "Klondike · draw three": "three cards turned at a time.",
        FreeCell: "every card face up, four free cells.", "Spider · one suit": "ten columns, one suit.",
        "Spider · two suits": "spades and hearts.", "Spider · four suits": "the hard one.",
      },
    },
    "Stock on the right": { say: "In Klondike the deck and the cards turned from it move to the right, so a right hand doesn't cover the table.", show: "live", stay: 2200, options: { On: "the deck on the right.", Off: "the deck on the left." } },
  },
  // ---------- board games ----------
  hong: {
    Rules: { say: "*Hong Kong* counts fan, points for the kind of hand, and needs three to win. *Simple* has no fan: any full hand wins, and everyone starts on 30." },
    "Tile labels": { say: "A number or letter in the corner of each tile, for tiles you can't read yet.", show: "live", options: { On: "4萬 says 4, 東 says E.", Off: "the tiles as they are made." } },
    View: { say: "How the table is drawn.", show: "live", stay: 3200, options: { Table: "seen from above.", Angled: "tipped back a little.", "3D": "you sit at it. Drag to look round." } },
    Coach: { say: "Marks the tile it would let go on each of your turns, and says so when you chose a worse one.", show: "live", options: { On: "its tile is marked.", Off: "no advice." } },
  },
  gambit: {
    Opponent: { say: "The computer, or two players passing this phone. From the next game." },
    Engine: { say: "*Arasan* is a classical chess program. *Monte Zero* taught itself, from its own games alone. From the next game." },
    Elo: { say: "How strong the computer is. 1,000 is a beginner, 1,500 a club player, 2,500 a grandmaster." },
    Auto: { say: "The strength follows your results: up after a win, down after a loss. Off, it stays where you put it." },
    View: { say: "The board as a diagram, or carved pieces on a wooden one.", show: "live", stay: LOOK, options: { "3D": "drag to turn it, pinch to zoom.", Board: "the diagram, seen from above." } },
  },
  river: { Pieces: { say: "Each piece by its Chinese character, or by a small picture of what it is.", show: "live", stay: 2200, options: { Pictures: "a horse for a horse.", Characters: "as the pieces are made." } } },
  crown: { Rules: { say: "*English*: short kings on 8×8. *International*: 10×10 with kings that fly. *Brazilian* and *Russian* play the flying kings on 8×8. From the next game." } },
  go: {
    Strength: { say: "How strong the computer is. *Adaptive* follows your results." },
    Board: { say: "Lines each way. 9×9 takes ten minutes and is where to start; 19×19 is the full game. From the next game." },
    "You play": { say: "Black moves first, White gets 7.5 points for it. Or two of you on this phone. From the next game." },
    Coach: { say: "*Hint button* advises when you ask. *Always show* marks the best points on every turn.", options: {} },
  },
  factor: { View: { say: "The board in 3D, with the houses and ships standing on it, or flat.", show: "live", stay: 3200 } },
  rack: { "Players in a new game": { title: "Players", say: "How many sit down to the next game, you included." } },
  carrack: {
    "Powers at the table": { title: "Powers", say: "How many powers trade against each other, you included. From the next game." },
    "Coach help": { title: "Coach", say: "*Hint* advises when you ask, *Check* says a word after your orders, *Always* sets its own beside yours." },
    Map: { say: "The world as a globe or a flat chart.", show: "live", stay: LOOK, options: { Globe: "drag to turn it, pinch to zoom.", Flat: "all the ports at once." } },
  },
  coup: { Table: { say: "Cards on a flat table, or a table you sit at.", show: "live", stay: LOOK, options: { "3D": "you sit at it.", Flat: "seen from above, and easy on the battery." } } },
  // ---------- minigames ----------
  speedmaths: {
    Mode: { say: "*Sprint*: sums against a minute. *Estimate*: close enough counts. *Chains*: one long sum, step by step." },
    "Sprint topics": { say: "Which kinds of sum come up. *bp* are basis points, hundredths of a per cent." },
    Topics: { say: "Which kinds of sum come up." },
  },
  manifest: { Play: { say: "*Random* deals crates for as long as you last. *Levels* go step by step. *Infinite* deals new ones like the levels you tick, once you have passed one." } },
  pipes: { View: { say: "A watch movement in 3D, or the same gears on a flat plate.", show: "live", stay: LOOK, options: { "Movement (3D)": "drag to turn it.", "Flat plate": "seen from above." } }, "Tilt with the phone": TILT },
  shunt: { Play: { say: "*Levels* go step by step. *Infinite* deals new ones like the levels you tick, once you have solved one." }, "Tilt with the phone": TILT },
  topple: { Mode: { say: "*Classic* is one table and a high score. *Levels* set a goal each. *Infinite* deals new tables like the levels you tick, once you have beaten one." } },
  orrery: { Game: { say: "*The orrery* goes on until it is full. *Levels* set a goal each. *Infinite* deals new ones like the levels you tick, once you have passed one." } },
  drift: { Game: { say: "*Voyage* is a run of levels, each with its own weather. *Open sail* goes on until the quay is full." } },
  bulls: { Play: { say: "*Break* a hidden code, *Bulls and Cows* with digits, a *Duel* against the computer, or a *Lock* opened by reasoning alone." } },
  landfall: { Play: { say: "The *Campaign* teaches finding your way at sea and on land, voyage by voyage. The *Atlas* drills knowing a place by its shape." }, Mix: { say: "What the atlas asks about in this region." }, Region: { say: "Which part of the world you learn by its shape." } },
  ingot: { Mode: { say: "Five games with the same swipe: written levels, a bigger mould, one with slag in it, orders to fill, and a foundry that never closes." } },
  // ---------- party ----------
  cue: { Words: { say: "What the words to act come from. Untick what doesn't suit the room." }, Countdown: { say: "A clock for each word, or none." } },
  shoe: { Decks: { say: "How many packs are shuffled together." }, Jokers: { say: "Two jokers go in with each pack." } },
  rush: { Mode: { say: "*3* or *5 minutes* against the clock, or *Survival*: no clock, and three mistakes end it." }, View: { say: "The board as a diagram, or in 3D.", show: "live", stay: LOOK } },
};

/** What is said of a setting in a game: its own words over the shared ones. Never null: a label nobody wrote for has none. */
export function wordsOf(game, label) {
  return { say: "", ...SAID[label], ...GAMES[game]?.[label] };
}
/** Whether a label has words, or is left out on purpose (the test's question). */
export const hasWords = (game, label) => { const w = wordsOf(game, label); return !!w.say || !!w.skip; };
