// Topple's table in 3D, drawn with three.js (vendor/three.js, kept on the device, so it plays offline): a hexagonal table
// of mahogany and birch, its sixty-one hexagons inlaid in the birch, and the dominoes standing on it as lacquered
// slabs with pips. Everything is built in code, no models and no textures: the wood is worked out in the table's
// shader (birch whose grain turns with each hexagon, mahogany whose grain runs along each side and meets at the
// mitres, a brass line between them), and a domino is a bevelled slab with a groove across it and its pips.
// A knock plays out as a fall: each domino tips over its foot along its own axis, the way the engine says, like a thing
// with weight, hits the table, lies a moment and sinks into it; each hit and landing is a sound (topple-sound.js). A
// domino turned eases round to its new axis. The table tilts a little under a finger and eases back, as Rosette's dial
// does, and zooms in (up to ZOOM) by narrowing the camera's window within the whole table's, so whatever the page
// projects over it follows. It draws only while something moves. The page (topple.js) drives it: set, fall, project,
// cellAt, pointAt, tilt, zoomAt, panBy, zoomTo, and for a level's table (topple-levels.js) terrain: stones, pools, steps
// up, gilded inlay and hexagons with no table, hedges, springs, marsh, cups, portals and stairs, nine enamels and the rainbow,
// heavy dominoes (thick, banded in brass) and gates (two colours, a band between); and balls (lacquered spheres) that roll when
// a fall reaches them, over the same table, to a stop, a domino, the water or the edge. A table of several floors draws them
// apart (floorYs in topple-slab.js): the floor in play whole, the others faint, a press and a laid piece meaning that one.
import * as THREE from "./vendor/three.js";
import { CELLS, FREE, BALL, at as cellNumber, next as neighbour, gateOf } from "./topple-engine.js";
import { ROCK, WATER, VOID, CUP } from "./topple-levels.js";
import { sound } from "./topple-sound.js";
import { ROW, mid, SW, SH, ST, PIPSETS, pipSize, thickOf, ZOOM, heading, yawOf, hexAt, hull, PLANK, floorYs, featuresOf } from "./topple-slab.js";

// ---------- measures ----------
const SIZE = CELLS.length, FLOORS_MAX = 3;
const MID = Array.from({ length: SIZE * FLOORS_MAX }, (_, i) => mid(...CELLS[i % SIZE]));      // a hexagon of any floor stands where its own table's does
const DEG = Math.PI / 180;
const FIELD = 4.17, OUTER = 4.85, TOP = 0.32, APRON = 0.42;   // the birch's and the table's size (a hexagon's distance to its sides)
const TILT = 0.13;                                      // the most the table tilts, as a watch dial does
const DOUBLE = 2, PCF = 1;                              // THREE.DoubleSide and THREE.PCFShadowMap (not in the bundle's exports)
const CORNER = 1 / Math.sqrt(3);                        // a hexagon's corner from its middle
const KINDS = 10;                                       // the enamels: Classic's three, or a level's nine colours and the rainbow
const DECK = 0.3;                                       // the thickness of an upper floor
const FADE = 0.28, FADE_KNOCK = 0.55;                   // how much of a floor not in play shows, and while a knock plays out

// ---------- the skins ----------
// The wood and the light, for each theme and day or night. The enamels come from the theme's own colours.
const SKINS = {
  codex: {
    day: { birch: [0xe6cd9f, 0xdfc392, 0xebd7b0], mahoL: 0x68250f, mahoD: 0x2c0e06, brass: 0xcaa040, inlay: 0x3f160c, sun: 0xfff0d6, sunI: 2.9, sunAt: [-6, 13, 8], fill: 0xdce6ff, fillI: 0.7, sky: 0xfff4de, ground: 0x7a6650, hemi: 0.95, exposure: 1.12 },
    night: { birch: [0xcdb487, 0xc6aa7c, 0xd2bc93], mahoL: 0x58200f, mahoD: 0x260c06, brass: 0xc09638, inlay: 0x33120a, sun: 0xb9cdee, sunI: 1.7, sunAt: [-6, 13, 7], fill: 0xffc98a, fillI: 0.85, sky: 0x8fa6d4, ground: 0x2a2a30, hemi: 0.75, exposure: 1.18 },
  },
};
// What the table is made of, for each scene (topple-levels.js: a level's `scene`): the field's three tones, the frame's light and
// dark, the metal of the bands and studs, the line between the dominoes' hexagons (`line`) and the bands' dark (`inlay`), by day
// and by night, and how the shader draws it (`style`: 1 marble, 2 planks, 3 flagstones, 4 gravel; 0 is the birch and mahogany of
// Classic, which this leaves exactly as it was) and how glossy field and frame are (`rough`). Water and stone take the scene's too.
// The theme still sets the light and the enamels, so a scene follows Codex and Office, and day and night.
const SCENES = {
  marble: {
    style: 1, rough: [0.2, 0.24],
    day: { birch: [0x77747a, 0x807d83, 0x6c696f], mahoL: 0xece8de, mahoD: 0xb5b0a4, brass: 0xd4ab4a, inlay: 0x8a6f2e, line: 0x9a7b30, shallow: 0x5aa0c2, deep: 0x2a6a92, stone: 0x9a948a },
    night: { birch: [0x5a5860, 0x625f68, 0x504e56], mahoL: 0xc9c5ba, mahoD: 0x8e8a80, brass: 0xc09638, inlay: 0x6e5a28, line: 0x7e6828, shallow: 0x4a86a8, deep: 0x1f4a6a, stone: 0x7a756c },
  },
  jetty: {
    style: 2, rough: [0.86, 0.7],
    day: { birch: [0xa89c88, 0x9a8e7a, 0xb3a792], mahoL: 0x4b3b2c, mahoD: 0x1e1710, brass: 0x8c9498, inlay: 0x2a2218, line: 0xefe8d8, shallow: 0x4f9fb0, deep: 0x1c5873, stone: 0x8f8a80 },
    night: { birch: [0x867b6a, 0x7a705f, 0x908473], mahoL: 0x3a2e22, mahoD: 0x16110b, brass: 0x7a8286, inlay: 0x1c160f, line: 0xc9c2b2, shallow: 0x3f8496, deep: 0x153f55, stone: 0x77726a },
  },
  cliff: {
    style: 3, rough: [0.92, 0.95],
    day: { birch: [0xcdbb9a, 0xc3b08c, 0xd4c4a5], mahoL: 0x9a9387, mahoD: 0x57514a, brass: 0x7e9650, inlay: 0x4a4036, line: 0x6a5a45, shallow: 0x6ab0c8, deep: 0x2f7595, stone: 0x8a8378 },
    night: { birch: [0xaa9a7e, 0xa29072, 0xb3a58b], mahoL: 0x7a7469, mahoD: 0x403c36, brass: 0x667a42, inlay: 0x3a322a, line: 0x54483a, shallow: 0x4f93ad, deep: 0x1f566f, stone: 0x6f6a60 },
  },
  garden: {
    style: 4, rough: [0.95, 0.26],
    day: { birch: [0xbfb5a2, 0xb5ab97, 0xc8bfae], mahoL: 0x2d2c30, mahoD: 0x131316, brass: 0xb89a4a, inlay: 0x1d1c1e, line: 0x8f8571, shallow: 0x6aa592, deep: 0x265a4c, stone: 0x7d786f },
    night: { birch: [0x6f7686, 0x666d7e, 0x7a8191], mahoL: 0x1f2026, mahoD: 0x0b0c10, brass: 0x9a8038, inlay: 0x101116, line: 0x4b5060, shallow: 0x4d8a85, deep: 0x16403c, stone: 0x5d5a58 },
  },
};
// A level's nine colours and the rainbow, by day and by night (Classic keeps the theme's own three), and the ink of each one's pips.
const LEVEL_ENAMEL = {
  day: ["#E0AE2A", "#A8382B", "#2C5B8A", "#24272C", "#F3F0E8", "#CC6A22", "#2F7D5B", "#6B4C8A", "#8A8F95", "#FFFFFF"],
  night: ["#E2B544", "#D06A58", "#4A7FB8", "#3A3E45", "#D8D2C4", "#E08440", "#4E9E7C", "#8E70B3", "#A3A8AE", "#FFFFFF"],
};
const LEVEL_INK = ["#2A2005", "#F7F1E3", "#F7F1E3", "#F7F1E3", "#1C2A34", "#F7F1E3", "#F7F1E3", "#F7F1E3", "#1C2A34", "#1C2A34"];
/** The skin in force: the suite's theme and day or night (as set, else as the device), the enamels of the palette ("classic" or "levels"), and a scene's materials. */
export function skinNow(scene = "birch", palette = "classic") {
  const root = document.documentElement, theme = SKINS[root.dataset.theme] ? root.dataset.theme : "codex";
  const night = root.dataset.mode ? root.dataset.mode === "night" : matchMedia("(prefers-color-scheme: dark)").matches;
  const css = getComputedStyle(root), pick = (name, or) => (css.getPropertyValue(name) || "").trim() || or;
  const made = SCENES[scene]?.[night ? "night" : "day"];
  const classic = [pick("--c0", "#D49A22"), pick("--c1", "#3D7A66"), pick("--c2", "#2C5B8A")], classicInk = [pick("--on-c0", "#2A2005"), pick("--on-c", "#F7F1E3"), pick("--on-c", "#F7F1E3")];
  return {
    name: `${theme} ${night ? "night" : "day"}`, night, ...SKINS[theme][night ? "night" : "day"],
    enamel: palette === "levels" ? LEVEL_ENAMEL[night ? "night" : "day"] : [...classic, ...LEVEL_ENAMEL[night ? "night" : "day"].slice(3)],
    pips: palette === "levels" ? LEVEL_INK : [...classicInk, ...LEVEL_INK.slice(3)],
    // a level's terrain: stone, and water shallow to deep
    stone: night ? 0x7a756c : 0x948d80, shallow: night ? 0x4a86a8 : 0x5aa0c2, deep: night ? 0x1f4a6a : 0x2a6a92,
    line: SKINS[theme][night ? "night" : "day"].inlay, style: SCENES[scene]?.style || 0, rough: SCENES[scene]?.rough || [0.58, 0.3], scene,
    hedge: night ? 0x3d6a3e : 0x4c7d3f, marsh: night ? 0x3b4a30 : 0x5b6b3e, reed: night ? 0x8b9a5a : 0x7c8c3c,
    ...made,
  };
}

// ---------- the wood, in the table's shader ----------
const NOISE = `
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.02 + 11.7; a *= .5; } return s; }`;
const WOOD_DECLARE = `
uniform vec3 uBirch0; uniform vec3 uBirch1; uniform vec3 uBirch2; uniform vec3 uMahoL; uniform vec3 uMahoD; uniform vec3 uBrass; uniform vec3 uInlay; uniform vec3 uLine; uniform float uStyle; uniform vec2 uRough;
varying vec3 vP;
varying vec3 vN;
${NOISE}
vec2 cubeRound(vec2 a) {
  float x = a.x, z = a.y, y = -x - z;
  float rx = floor(x + .5), ry = floor(y + .5), rz = floor(z + .5);
  float dx = abs(rx - x), dy = abs(ry - y), dz = abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  return vec2(rx, rz);
}
// mahogany: long dark and light streaks along a side, a ribbon figure, fine pores
vec3 mahogany(float along, float across, float seed) {
  float w = fbm(vec2(along * .55 + seed * 9., across * 3.2));
  float figure = .5 + .5 * sin(across * 29. + w * 12. + along * .5);
  float ribbon = smoothstep(.1, 1., figure * (.55 + .6 * w));
  float pores = n2(vec2(along * 70. + seed * 5., across * 9.));
  vec3 c = mix(uMahoD, uMahoL, clamp(ribbon * .8 + (w - .35) * .6, 0., 1.));
  return c * (.86 + .26 * pores);
}`;
const WOOD_MAIN = `
float tpRough = .5; float tpMetal = 0.;
{
  vec2 p = vP.xz;
  vec3 nn = normalize(vN);
  float top = step(.35, nn.y);
  float d = max(abs(p.y), .8660254 * abs(p.x) + .5 * abs(p.y));
  float aa = max(fwidth(d), 1e-4);
  float e = d - ${FIELD.toFixed(3)};
  // the birch: each hexagon its own piece, three tones, its grain turned a third of a turn from its neighbours'
  vec2 c = cubeRound(vec2(p.x - p.y / 1.7320508, p.y / .8660254));
  vec2 lp = p - vec2(c.x + c.y * .5, c.y * .8660254);
  float edge = .5 - max(abs(lp.x), .5 * abs(lp.x) + .8660254 * abs(lp.y));
  float onBoard = 1. - step(4.5, max(max(abs(c.x), abs(c.y)), abs(c.x + c.y)));
  float tone = mod(c.x - c.y, 3.);
  vec3 base = tone < .5 ? uBirch0 : (tone < 1.5 ? uBirch1 : uBirch2);
  float ang = tone * 1.0471975 + .3 * h21(c);
  vec2 gp = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * lp + vec2(h21(c + 3.), h21(c + 9.)) * 23.;
  float w = fbm(vec2(gp.x * 1.4, gp.y * 2.2));
  float fine = .5 + .5 * sin(gp.y * 34. + w * 6.);
  float fleck = n2(vec2(gp.x * 6., gp.y * 80.));
  vec3 birch = base * (.95 + .1 * w - .09 * fine * fine + .1 * (fleck - .5)) * (.98 + .04 * h21(c + 1.));
  float line = (1. - smoothstep(.011, .011 + 1.5 * fwidth(edge) + .003, edge)) * onBoard;
  // the mahogany frame: its grain along each side, meeting at the mitres
  float a = atan(p.y, p.x);
  float k = floor(a / 1.0471975);
  float na = (k + .5) * 1.0471975;
  vec2 nrm = vec2(cos(na), sin(na));
  vec2 tng = vec2(-nrm.y, nrm.x);
  vec3 frame = top > .5 ? mahogany(dot(p, tng), dot(p, nrm), k) : mahogany(dot(p, tng), vP.y * 3., k);
  float da = a - k * 1.0471975;
  frame *= .7 + .3 * smoothstep(0., .02, length(p) * sin(min(da, 1.0471975 - da)));
  if (uStyle > .5) {
    // a scene: the same hexagons and frame, made of something else
    float al = dot(p, tng), ac = top > .5 ? dot(p, nrm) : vP.y * 3.;
    if (uStyle < 1.5) {
      // marble: black with gold veins in each hexagon, a white frame veined grey
      float cloud = fbm(gp * .8 + w * 2.);
      float v1 = 1. - smoothstep(0., .016 + .014 * w, abs(fbm(gp * 1.5 + 4.2) - .5));
      float v2 = 1. - smoothstep(0., .01, abs(fbm(gp * 2.8 + 9.1) - .5));
      birch = base * (.8 + .6 * cloud) + uBrass * (v1 * .34 + v2 * .12);
      float mw = fbm(vec2(al * .9 + k * 7., ac * 1.4 + k));
      float fv = 1. - smoothstep(0., .03, abs(fbm(vec2(al * 1.3 + k * 3., ac * 2.2) + 2.) - .5));
      frame = mix(uMahoL, uMahoD, smoothstep(.35, .85, mw) * .55) * (.96 + .08 * fbm(p * 7.)) - fv * .13;
    } else if (uStyle < 2.5) {
      // planks: boards along the table, each its own tone, seams and butt joints; the frame tarred timber
      float bw = .26, board = floor(p.y / bw), jo = h21(vec2(board, 1.)) * 5.;
      float seed = h21(vec2(board, floor(p.x / 2.1 + jo)));
      vec3 pl = seed < .33 ? uBirch0 : (seed < .66 ? uBirch1 : uBirch2);
      float grain = fbm(vec2((p.x * 2.2 + seed * 40.) * .5, p.y * 9. + seed * 13.));
      pl *= (.84 + .3 * grain) * (.94 + .1 * n2(vec2(p.x * 40., p.y * 3.))) * (.9 + .16 * fbm(p * .7));
      float seam = smoothstep(.44, .5, abs(fract(p.y / bw) - .5)), butt = smoothstep(.485, .5, abs(fract(p.x / 2.1 + jo) - .5));
      birch = mix(pl, pl * .45, max(seam, butt) * .8);
    } else if (uStyle < 3.5) {
      // flagstones: sandstone with grain and bedding lines, moss gathering at the joints; the frame bare rock
      float g = fbm(gp * 2.4), speck = n2(gp * 55.);
      vec3 st = base * (.88 + .24 * g) * (.92 + .16 * speck) * (.96 + .06 * sin(gp.y * 22. + g * 6.));
      float moss = smoothstep(.55, .85, fbm(lp * 3.2 + c * 3.7)) * smoothstep(.34, .06, edge);
      birch = mix(st, uBrass * (.8 + .4 * speck), moss * .85);
      float rk = fbm(vec2(al * 1.3 + k * 5., ac * 2.6)), bands = top > .5 ? .5 : .5 + .5 * sin(vP.y * 38. + rk * 5.);
      frame = mix(uMahoD, uMahoL, smoothstep(.25, .75, rk) * .7 + bands * .3) * (.84 + .3 * n2(vec2(al * 14., ac * 14.)));
    } else {
      // gravel raked in rings about each hexagon's middle, a patch of moss on some; the frame black lacquer
      float rake = sin(length(lp) * 44. + w * 3.) * .5 + .5, grains = n2(gp * 70.);
      vec3 gr = base * (.9 + .12 * rake) * (.88 + .24 * grains);
      float mo = smoothstep(.6, .8, fbm(lp * 2.6 + c * 5.)) * step(.78, h21(c + 7.));
      birch = mix(gr, vec3(.3, .4, .2) * (.8 + .4 * grains) * dot(base, vec3(1.4)), mo * .8);
      frame = mix(uMahoD, uMahoL, .45 + .35 * fbm(vec2(al * .6 + k * 4., ac * .9))) * (.96 + .06 * n2(p * 30.));
    }
  }
  birch = mix(birch, uStyle > .5 ? uLine : uInlay, line * .9);
  // the bands between: dark, brass, dark
  float mField = (1. - smoothstep(-aa, aa, e)) * top;
  float mDark = (smoothstep(-aa, aa, e) * (1. - smoothstep(.05 - aa, .05 + aa, e)) + smoothstep(.09 - aa, .09 + aa, e) * (1. - smoothstep(.14 - aa, .14 + aa, e))) * top;
  float mBrass = smoothstep(.05 - aa, .05 + aa, e) * (1. - smoothstep(.09 - aa, .09 + aa, e)) * top;
  float mFrame = max(0., 1. - mField - mDark - mBrass);
  diffuseColor.rgb = birch * mField + uInlay * mDark + uBrass * mBrass + frame * mFrame;
  tpRough = uStyle > .5 ? mField * uRough.x + mDark * .4 + mBrass * .3 + mFrame * uRough.y : mField * .58 + mDark * .4 + mBrass * .3 + mFrame * .3;
  tpMetal = mBrass * .75;
}`;
function woodMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;\nvarying vec3 vN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;\nvN = normal;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${WOOD_DECLARE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${WOOD_MAIN}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = tpRough;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = tpMetal;");
  };
  return m;
}
/** The soft shadow the table throws on the page: a plane under it, clear at its edges. */
function shadowMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 q = vP.xz - vec2(.15, -.2);
        float d = max(abs(q.y), .8660254 * abs(q.x) + .5 * abs(q.y));
        diffuseColor.a *= .3 * pow(1. - smoothstep(${(OUTER - 0.8).toFixed(2)}, ${(OUTER + 0.35).toFixed(2)}, d), 1.3);`);
  };
  return m;
}

// ---------- the parts ----------
const geos = new Map();
const geo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2;
  s.moveTo(x + r, 0); s.lineTo(x + w - r, 0); s.quadraticCurveTo(x + w, 0, x + w, r); s.lineTo(x + w, h - r); s.quadraticCurveTo(x + w, h, x + w - r, h);
  s.lineTo(x + r, h); s.quadraticCurveTo(x, h, x, h - r); s.lineTo(x, r); s.quadraticCurveTo(x, 0, x + r, 0);
  return s;
}
/** A thin ring (the vendored three.js has no TorusGeometry: the bundle holds only what the pages use, and a missing one made the whole table fall back to the flat drawing): in the xy plane, `R` out to the middle of its tube, `r` its radius. */
function ring(R, r, tube, around) {
  const pos = [], idx = [];
  for (let i = 0; i <= around; i++) for (let j = 0; j <= tube; j++) {
    const u = (i / around) * Math.PI * 2, v = (j / tube) * Math.PI * 2;
    pos.push((R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v));
  }
  for (let i = 0; i < around; i++) for (let j = 0; j < tube; j++) { const a = i * (tube + 1) + j, b = a + tube + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Lists of geometries put into one, flat-shaded as they are, each list a group of its own (a material each); `paint` gives the vertices of a list a colour by their height, for the rainbow. */
function joined(lists, paint = null) {
  const pos = [], nor = [], col = [], out = new THREE.BufferGeometry();
  let at = 0;
  lists.forEach((list, n) => {
    let count = 0;
    for (const g0 of list) {
      const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, q = g.attributes.normal.array;
      for (let k = 0; k < p.length; k += 3) {
        pos.push(p[k], p[k + 1], p[k + 2]); nor.push(q[k], q[k + 1], q[k + 2]);
        const c = paint && n === 0 ? paint(p[k + 1]) : [1, 1, 1];
        col.push(...c);
      }
      count += p.length / 3;
    }
    out.addGroup(at, count, n);
    at += count;
  });
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  if (paint) out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const RAINBOW_BANDS = [[0.78, 0.2, 0.17], [0.92, 0.45, 0.13], [0.95, 0.8, 0.2], [0.25, 0.62, 0.34], [0.2, 0.45, 0.8], [0.45, 0.28, 0.65]];
/** A rainbow slab's body: bands of colour up it, red at the foot to violet at the top. */
const rainbowAt = y => RAINBOW_BANDS[Math.max(0, Math.min(RAINBOW_BANDS.length - 1, Math.floor((y / SH) * RAINBOW_BANDS.length)))];
/**
 * A domino of a colour: its body, bevelled, and its groove and pips on both faces. Its foot is on the table, its faces square to z.
 * A heavy one (`mod` 1) is thicker, with a brass band across its middle in place of the groove; a gate (`mod` 10 + 10a + b) is
 * two bodies, colour a below and colour b above, a brass band between. The geometry's groups are the materials it wants, in
 * order: body, marks, [brass]; or lower body, upper body, lower marks, upper marks, brass.
 */
function slabGeometry(kind, mod = 0) {
  return geo(`slab${kind}:${mod}`, () => {
    const b = 0.02, T = thickOf(mod), depth = T - 2 * b, H = SH, gate = mod >= 10 ? gateOf(mod) : null;
    const body = (y0, h) => {
      const g = new THREE.ExtrudeGeometry(roundedRect(SW - 2 * b, h - 2 * b, 0.05), { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 5 });
      g.translate(0, y0 + b, -depth / 2);
      return g;
    };
    const marks = (k, y, list) => {
      const set = PIPSETS[k], r = pipSize(set);
      for (const side of [-1, 1]) for (const p of set) {
        const z = side * (T / 2 + 0.002);
        const pip = p.ring ? ring(r * 0.95, 0.014, 6, 18) : new THREE.CylinderGeometry(r, r, 0.012, 16).rotateX(Math.PI / 2);
        pip.translate(p.x, y + p.y, z);
        list.push(pip);
      }
    };
    const band = () => new THREE.BoxGeometry(SW + 0.02, gate ? 0.06 : 0.1, T + 0.02).translate(0, H / 2, 0);
    if (gate) {
      const lower = [], upper = [];
      marks(gate[0], H * 0.26, lower); marks(gate[1], H * 0.74, upper);
      return joined([[body(0, H / 2 - 0.02)], [body(H / 2 + 0.02, H / 2 - 0.02)], lower, upper, [band()]]);
    }
    const m = [];
    if (!mod) for (const side of [-1, 1]) m.push(new THREE.BoxGeometry(SW * 0.8, 0.018, 0.008).translate(0, H / 2, side * (T / 2 + 0.002)));
    marks(kind, H * 0.74, m); marks(kind, H * 0.26, m);
    return joined(mod ? [[body(0, H)], m, [band()]] : [[body(0, H)], m], kind === 9 ? rainbowAt : null);
  });
}
/** A bell turned from a profile: a lip, a waist, a crown (three.js's lathe isn't in the bundle). */
function lathe(profile, segments = 22) {
  const pos = [], idx = [];
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
    for (const [r, y] of profile) pos.push(r * c, y, r * n);
  }
  const m = profile.length;
  for (let s = 0; s < segments; s++) for (let i = 0; i < m - 1; i++) {
    const a = s * m + i, b = a + m;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- a level's terrain, in parts ----------
/** A hexagon of a table's cells (corners at thirty degrees, a flat side to the east and west), with a hexagonal hole if `hole` is given: in the table's plane, facing up. */
function cellFlat(r, hole = 0, depth = 0) {
  const ring = radius => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return [radius * Math.cos(a), radius * Math.sin(a)]; });
  const s = new THREE.Shape(), outer = ring(r);
  outer.forEach(([x, y], k) => (k ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  if (hole) {
    const h = new THREE.Path();
    ring(hole).reverse().forEach(([x, y], k) => (k ? h.lineTo(x, y) : h.moveTo(x, y)));
    h.closePath();
    s.holes.push(h);
  }
  const g = depth ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}
/** Copies of a geometry set at some places ([x, y, z] each), fused into one, flat-shaded as they are, keeping its material groups. */
function fused(source, places) {
  const g = source.index ? source.toNonIndexed() : source, pos = g.attributes.position.array, nor = g.attributes.normal.array;
  const P = [], N = [], groups = [];
  for (const [x, y, z] of places) {
    for (let k = 0; k < pos.length; k += 3) { P.push(pos[k] + x, pos[k + 1] + y, pos[k + 2] + z); N.push(nor[k], nor[k + 1], nor[k + 2]); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  if (g.groups.length) {
    const per = pos.length / 3;
    places.forEach((_, n) => { for (const gr of g.groups) groups.push([n * per + gr.start, gr.count, gr.materialIndex]); });
    for (const [start, count, materialIndex] of groups) out.addGroup(start, count, materialIndex);
  }
  return out;
}
/** A bridge's plank for one hexagon: three boards across it with a hair between, the outer two shorter as the hexagon narrows. */
function boards() {
  const P = [], N = [];
  for (const [z, length] of [[-0.31, 0.7], [0, 0.93], [0.31, 0.7]]) {
    const box = new THREE.BoxGeometry(length, PLANK, 0.27).toNonIndexed(), pos = box.attributes.position, nor = box.attributes.normal;
    for (let k = 0; k < pos.count; k++) { P.push(pos.getX(k), pos.getY(k) + PLANK / 2, pos.getZ(k) + z); N.push(nor.getX(k), nor.getY(k), nor.getZ(k)); }
    box.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  return g;
}
/** A boulder: a rough icosphere, each stone's own (by the hexagon it stands on), squat, its corners knocked about. */
function boulder(seed, size) {
  const ico = new THREE.IcosahedronGeometry(size, 1), g = ico.index ? ico.toNonIndexed() : ico, pos = g.attributes.position, seen = new Map();   // the bundle's is flat already, and says so loudly if asked again
  const rnd = k => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 0.78 + 0.4 * rnd(seen.size + 1));
    const k = seen.get(key);
    pos.setXYZ(i, pos.getX(i) * k * 1.12, pos.getY(i) * k * 0.72, pos.getZ(i) * k * 1.12);
  }
  g.computeVertexNormals();
  return g;
}
// water: the pool's own light, rippled by the table's position and the time (which moves only while something else does)
function waterMaterial(uniforms, sea = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.25 });
  if (sea) { m.transparent = true; m.depthWrite = false; }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;\nuniform vec3 uShallow; uniform vec3 uDeep; uniform float uTime;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float rip = sin(vP.x * 7.0 + sin(vP.z * 5.0 + uTime * 0.9) * 1.6 + uTime * 1.1) * 0.5 + 0.5;
        rip *= sin(vP.z * 9.0 - vP.x * 3.0 + uTime * 0.7) * 0.5 + 0.5;
        diffuseColor.rgb = mix(uDeep, uShallow, 0.25 + 0.75 * smoothstep(0.35, 0.95, rip));${sea ? `
        float sd = max(abs(vP.z), .8660254 * abs(vP.x) + .5 * abs(vP.z));
        diffuseColor.a *= .9 * (1. - smoothstep(${(OUTER - 0.2).toFixed(2)}, ${(OUTER + 1.5).toFixed(2)}, sd));` : ""}`);
  };
  return m;
}
// rock that fades to mist with depth: under a table on a cliff, and down the walls of a pit (`fadeLen`: how far below the apron it is gone)
function rockMaterial(uniforms, fadeLen) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, side: DOUBLE });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP;\nuniform vec3 uRockL; uniform vec3 uRockD; uniform vec3 uMoss; uniform vec3 uMist;${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float depth = clamp((-vP.y - ${(TOP + APRON).toFixed(2)}) / ${fadeLen.toFixed(2)}, 0., 1.);
        float bed = fbm(vec2(vP.x * .9 + vP.z * .7, vP.y * 3.5));
        vec3 rock = mix(uRockD, uRockL, smoothstep(.25, .85, bed)) * (.8 + .4 * n2(vec2(vP.x * 5. + vP.z * 4., vP.y * 9.)));
        rock = mix(rock, uMoss, smoothstep(.62, .9, fbm(vP.xz * 2.2)) * (1. - depth) * .55);
        diffuseColor.rgb = mix(rock, uMist, smoothstep(.15, 1., depth) * .85);
        diffuseColor.a *= 1. - smoothstep(.5, 1., depth);`);
  };
  return m;
}
/** A hexagonal rock prism below a table: its outline roughened, narrowing as it goes down, in rows so the strata can show. */
function rockPrism(apothem, depth, narrowing) {
  const rows = 8, segs = 24, pos = [], idx = [], hash = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
  for (let r = 0; r <= rows; r++) {
    const y = -(TOP + APRON) - (depth * r) / rows, scale = 1 - narrowing * (r / rows);
    for (let k = 0; k <= segs; k++) {
      const a = (k % segs) / segs * Math.PI * 2, face = Math.round(a / (Math.PI / 3)) * (Math.PI / 3);
      const rad = apothem / Math.cos(a - face) * scale * (r === 0 ? 1 : 0.84 + 0.16 * hash(k % segs, r, 1));
      pos.push(rad * Math.cos(a), y, -rad * Math.sin(a));
    }
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < segs; k++) { const a = r * (segs + 1) + k, b = a + segs + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- the table ----------
export function createTable(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });            // throws where there's no WebGL: the page draws flat
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCF;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.className = "tp-gl";
  host.prepend(canvas);

  const scene = new THREE.Scene(), tilter = new THREE.Group(), table = new THREE.Group();     // the tilter leans; the table turns on it, a sixth of a turn either way round
  tilter.add(table);
  scene.add(tilter);
  // a perspective camera from an orthographic one's parts (the bundle has no perspective camera): its matrix is set by hand
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.isOrthographicCamera = false;
  camera.isPerspectiveCamera = true;
  camera.updateProjectionMatrix = () => {};
  const ray = new THREE.Raycaster();

  // light
  const sun = new THREE.DirectionalLight(0xffffff, 2.5), fill = new THREE.DirectionalLight(0xffffff, 0.6), hemi = new THREE.HemisphereLight(0xffffff, 0x666666, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6.8, right: 6.8, top: 6.8, bottom: -6.8, near: 1, far: 50 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target, fill, hemi);

  // the wood
  const U = { uBirch0: { value: new THREE.Color() }, uBirch1: { value: new THREE.Color() }, uBirch2: { value: new THREE.Color() }, uMahoL: { value: new THREE.Color() }, uMahoD: { value: new THREE.Color() }, uBrass: { value: new THREE.Color() }, uInlay: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uStyle: { value: 0 }, uRough: { value: new THREE.Vector2(0.58, 0.3) } };
  // a material for a floor in play, and its faint twin for a floor not in play (see `shade`)
  const duals = [];
  let fade = FADE;
  const dual = make => { const n = make(), f = make(); f.transparent = true; f.opacity = fade; f.depthWrite = false; const d = { n, f }; duals.push(d); return d; };
  const both = (d, fn) => { fn(d.n); fn(d.f); };
  const wood = dual(() => woodMaterial(U));
  const brass = new THREE.MeshStandardMaterial({ color: 0xcaa040, roughness: 0.3, metalness: 0.7 });
  const hexShape = apothem => {
    const s = new THREE.Shape(), R = apothem / ROW;
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; (k ? s.lineTo : s.moveTo).call(s, R * Math.cos(a), R * Math.sin(a)); }
    s.closePath();
    return s;
  };
  const BEV = 0.06;
  const top = new THREE.Mesh(), apron = new THREE.Mesh();
  top.material = apron.material = wood.n;
  top.receiveShadow = true;
  top.castShadow = true;
  apron.receiveShadow = true;
  /**
   * The edges round a set of hexagons of the table, each from one corner to the next counter-clockwise about its hexagon, [x0, z0, x1, z1]
   * in the table's plane: those that border a hexagon outside the set, so two hexagons side by side are one hole and not two.
   */
  function rim(set) {
    const inside = new Set(set), out = [];
    for (const i of set) for (let d = 0; d < 6; d++) {
      if (inside.has(neighbour(i, d))) continue;
      const a0 = (d * Math.PI) / 3 - Math.PI / 6, a1 = a0 + Math.PI / 3, [cx, cz] = MID[i];
      out.push([cx + CORNER * Math.cos(a0), cz - CORNER * Math.sin(a0), cx + CORNER * Math.cos(a1), cz - CORNER * Math.sin(a1)]);
    }
    return out;
  }
  /** The rim's edges chained into closed loops of [x, -z] points (the shapes' own plane), one for each hole. */
  function loops(edges) {
    const key = (x, z) => `${x.toFixed(3)},${z.toFixed(3)}`, from = new Map(edges.map(e => [key(e[0], e[1]), e])), used = new Set(), out = [];
    for (const e of edges) {
      if (used.has(e)) continue;
      const loop = [];
      let at = e;
      while (at && !used.has(at)) { used.add(at); loop.push([at[0], -at[1]]); at = from.get(key(at[2], at[3])); }
      out.push(loop);
    }
    return out;
  }
  /** The table's top and apron, with a hole through both for each hexagon of no table (a pit, where a scene has them) and none otherwise. */
  function body(pits = []) {
    top.geometry?.dispose();
    apron.geometry?.dispose();
    const upper = hexShape(OUTER - BEV), lower = hexShape(OUTER - 0.3);
    for (const loop of loops(rim(pits))) for (const shape of [upper, lower]) {
      const hole = new THREE.Path();
      loop.forEach(([x, y], k) => (k ? hole.lineTo(x, y) : hole.moveTo(x, y)));
      hole.closePath();
      shape.holes.push(hole);
    }
    const slab = new THREE.ExtrudeGeometry(upper, { depth: TOP - 2 * BEV, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelSegments: 3 });
    slab.rotateX(-Math.PI / 2);
    slab.translate(0, -(TOP - 2 * BEV) - BEV, 0);
    top.geometry = slab;
    const under = new THREE.ExtrudeGeometry(lower, { depth: APRON, bevelEnabled: false });
    under.rotateX(-Math.PI / 2);
    under.translate(0, -TOP - APRON, 0);
    apron.geometry = under;
  }
  body();
  table.add(top, apron);
  // brass studs where the mitres meet
  const studs = [];
  for (let k = 0; k < 6; k++) {
    const stud = new THREE.Mesh(geo("stud", () => new THREE.SphereGeometry(0.1, 14, 8)), brass), a = k * Math.PI / 3, r = 5.18;
    stud.scale.set(1, 0.45, 1);
    stud.position.set(r * Math.cos(a), 0.004, -r * Math.sin(a));
    stud.castShadow = true;
    studs.push(stud);
    table.add(stud);
  }
  const ground = new THREE.Mesh(new THREE.BoxGeometry(18, 0.01, 18), shadowMaterial());
  ground.position.y = -TOP - APRON - 0.5;
  scene.add(ground);
  ground.renderOrder = -1;
  let spin = 0;                                                         // which way the table sits: corners left and right (0), or at the top and bottom

  // the dominoes: one slab for every hexagon of every floor, shown where a domino stands there. Three sets of materials: as they
  // stand on the floor in play, held faint over the table (a piece in hand), and on a floor not in play.
  const matSets = [0, 1, 2].map(mode => {
    const make = props => {
      const m = new THREE.MeshStandardMaterial(props);
      if (mode) { m.transparent = true; m.opacity = mode === 1 ? 0.62 : fade; m.depthWrite = false; }
      return m;
    };
    return {
      enamel: Array.from({ length: KINDS }, (_, k) => make(k === 4 || k === 9 ? { roughness: 0.2, metalness: 0.22, ...(k === 9 ? { vertexColors: true } : {}) } : { roughness: 0.34, metalness: 0.04 })),    // white and the rainbow have a sheen
      ink: Array.from({ length: KINDS }, () => make({ roughness: 0.5, metalness: 0 })),
      brass: make({ roughness: 0.3, metalness: 0.7 }),
    };
  });
  /** The materials a slab of a colour and modifier wants, in the order slabGeometry's groups are: for the set (0 in play, 1 held, 2 not in play). */
  function matsFor(kind, mod, set) {
    const m = matSets[set];
    if (mod >= 10) { const [a, b] = gateOf(mod); return [m.enamel[a], m.enamel[b], m.ink[a], m.ink[b], m.brass]; }
    return mod ? [m.enamel[kind], m.ink[kind], m.brass] : [m.enamel[kind], m.ink[kind]];
  }
  // what a level's rules make of the table: its terrain, how high each hexagon's floor stands (a step is the level's `rise`, a floor
  // is its own height above the table) and which floor is in play
  let rules = FREE, base = new Array(SIZE).fill(0), steps = false, ys = [0], active = 0, knocking = false;
  const floorOf = i => Math.floor(i / SIZE);
  const features = new THREE.Group(), stand = new THREE.Group(), ghosts = new THREE.Group();
  table.add(features, stand, ghosts);
  class Slab {
    constructor(cell, parent, ghost) {
      this.cell = cell; this.ghost = ghost; this.kind = -1; this.mod = 0; this.thick = ST;
      this.place = new THREE.Group(); this.hinge = new THREE.Group();
      this.mesh = new THREE.Mesh(slabGeometry(0), matsFor(0, 0, 0));
      this.mesh.userData.cell = cell;
      this.mesh.castShadow = !ghost;
      this.place.add(this.hinge);
      this.hinge.add(this.mesh);
      this.place.visible = false;
      parent.add(this.place);
    }
    /** Its materials: faint on a floor not in play, held faint if a ghost, else whole. */
    dress() {
      if (this.kind < 0) return;
      const set = this.ghost ? 1 : floorOf(this.cell) === active ? 0 : 2;
      this.mesh.material = matsFor(this.kind, this.mod, set);
      this.mesh.castShadow = !this.ghost && set === 0;
    }
    /**
     * Stood on its hexagon (or another, for a ghost), along an axis. Already standing so it's left be (a drop or a turn
     * under way goes on); turned where it stands, with `ease`, it eases round the short way (a slab is the same both ways).
     */
    stand(cell, kind, ax, ease = false, mod = 0) {
      const [x, z] = MID[cell], jitter = (((cell * 37) % 11) - 5) * 0.4 * DEG, rest = yawOf(ax) + jitter, key = `${cell}:${kind}:${ax}:${mod}:${base[cell]}:${floorOf(cell) === active}`;
      if (this.standing === key && this.place.visible && !this.busy) return;
      const turning = ease && this.place.visible && !this.busy && this.cell === cell && this.kind === kind && this.mod === mod, from = this.place.rotation.y;
      this.cell = cell; this.mesh.userData.cell = cell;
      if (kind !== this.kind || mod !== this.mod) { this.kind = kind; this.mod = mod; this.thick = thickOf(mod); this.mesh.geometry = slabGeometry(kind, mod); }
      this.dress();
      this.rest = rest;
      this.standing = key;
      this.place.position.set(x, base[cell], z);
      this.place.rotation.set(0, rest, 0);
      this.place.scale.setScalar(1);
      this.hinge.position.set(0, 0, 0);
      this.hinge.rotation.set(0, 0, 0);
      this.mesh.position.set(0, 0, 0);
      this.place.visible = true;
      this.busy = false;
      if (turning) {
        const d = rest - from - Math.round((rest - from) / Math.PI) * Math.PI, t0 = clock();
        this.place.rotation.y = from;
        go(t => {
          if (this.standing !== key || this.busy) return false;
          const u = clamp01((t - t0) / 140);
          this.place.rotation.y = from + d * ease3(u);
          return u < 1;
        });
      }
    }
    hide() { this.place.visible = false; this.busy = false; this.standing = null; }
  }
  const slabs = Array.from({ length: SIZE * FLOORS_MAX }, (_, i) => new Slab(i, stand, false));
  const ghostSlabs = Array.from({ length: 5 }, () => new Slab(0, ghosts, true));
  // a bridge's planks: under a domino standing on water (one for each hexagon, and five faint for a piece held)
  const plankGeo = boards(), plank = dual(() => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 }));
  const plankGhost = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  plankGhost.transparent = true; plankGhost.opacity = 0.62; plankGhost.depthWrite = false;
  const planks = slabs.map((_, i) => { const m = new THREE.Mesh(plankGeo, plank.n); m.position.set(MID[i][0], 0, MID[i][1]); m.castShadow = m.receiveShadow = true; m.visible = false; stand.add(m); return m; });
  const ghostPlanks = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(plankGeo, plankGhost); m.visible = false; ghosts.add(m); return m; });

  // the bell: brass, on an empty hexagon on the table, on a domino's top where one stands
  const bell = new THREE.Group(), swing = new THREE.Group();
  const bellMat = new THREE.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.26, metalness: 0.55, emissive: 0x2a1c04 });
  const bellBody = new THREE.Mesh(lathe([[0.25, 0], [0.255, 0.02], [0.225, 0.055], [0.17, 0.13], [0.135, 0.22], [0.11, 0.3], [0.08, 0.36], [0.045, 0.4], [0, 0.415]]), bellMat);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), bellMat), knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), bellMat);
  clapper.position.y = 0.01; knob.position.y = 0.43;
  bellBody.castShadow = true; clapper.castShadow = true;
  bellBody.material = bellMat.clone(); bellBody.material.side = DOUBLE;
  swing.add(bellBody, clapper, knob);
  bell.add(swing);
  bell.visible = false;
  table.add(bell);

  // the balls (a level's): lacquered oxblood spheres with two brass seams, so a roll shows; a pool of them, set where the cells say
  const BALL_R = 0.22, BALLS = 6;
  const ballMat = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.25 }), seamMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.7 });
  const ballGeo = new THREE.SphereGeometry(BALL_R, 24, 16), seamGeo = ring(BALL_R * 1.003, 0.012, 6, 32);
  const balls = Array.from({ length: BALLS }, () => {
    const g = new THREE.Group(), body = new THREE.Mesh(ballGeo, ballMat), a = new THREE.Mesh(seamGeo, seamMat), b = new THREE.Mesh(seamGeo, seamMat);
    b.rotation.x = Math.PI / 2;
    body.castShadow = true;
    g.add(body, a, b);
    g.visible = false;
    stand.add(g);
    return g;
  });
  let ballOn = new Map();                                                  // hexagon → the ball standing on it

  // sparks: little motes thrown up where dominoes land and when a bell rings
  const MOTES = 120, motes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), MOTES);
  motes.frustumCulled = false;
  table.add(motes);
  const mote = Array.from({ length: MOTES }, () => ({ life: 0 }));
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), vec = new THREE.Vector3(), size = new THREE.Vector3(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MOTES; i++) { motes.setMatrixAt(i, hide); motes.setColorAt(i, new THREE.Color(0xffffff)); }
  const tint = new THREE.Color();

  // ---------- a level's terrain ----------
  // Stones are boulders, water a rippled pool set in the birch, a step up a hexagon of wood standing proud with a dark line
  // round it, gilded a brass line round the hexagon, and no table a dark tile laid flush; hedges, springs, marsh, cups, portals
  // and the lips of the floors are the level's own pieces (topple-slab.js says where).
  const UW = { uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uTime: { value: 0 } };
  const std = props => () => new THREE.MeshStandardMaterial(props);
  const stoneMat = dual(std({ roughness: 0.92, metalness: 0, flatShading: true }));
  const waterMat = dual(() => waterMaterial(UW));
  const voidMat = dual(std({ roughness: 0.8, metalness: 0 }));
  const terraceTops = [0, 1, 2].map(() => dual(std({ roughness: 0.58, metalness: 0 })));
  const terraceSide = dual(std({ roughness: 0.5, metalness: 0 }));
  const gildMat = dual(std({ roughness: 0.3, metalness: 0.7 }));
  const gildFill = dual(std({ roughness: 0.4, metalness: 0.5, transparent: true, opacity: 0.3, depthWrite: false }));
  const inlayMat = dual(std({ roughness: 0.7, metalness: 0 }));
  const hedgeMat = dual(std({ roughness: 0.95, metalness: 0 }));
  const marshMat = dual(std({ roughness: 1, metalness: 0 })), reedMat = dual(std({ roughness: 0.9, metalness: 0 }));
  const cupMat = dual(std({ roughness: 0.9, metalness: 0 }));
  const fallMat = dual(std({ roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.55, side: DOUBLE, depthWrite: false }));
  // ---------- a scene's surround ----------
  // What a table stands on, beyond its top (a level's `scene`; birch, Classic's, has none): a marble plinth, timber piles in
  // a sea, a rock pillar over a drop with the pits of no table opened into it, a stone base with a lantern at each corner.
  const props = new THREE.Group();
  table.add(props);
  const ROCK_FADE = { uRockL: { value: new THREE.Color() }, uRockD: { value: new THREE.Color() }, uMoss: { value: new THREE.Color() }, uMist: { value: new THREE.Color() } };
  const cliffMat = rockMaterial(ROCK_FADE, 3.2), pitMat = rockMaterial(ROCK_FADE, 1.9), seaMat = waterMaterial(UW, true);
  const timberMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), plinthMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffa640, emissiveIntensity: 0.4, roughness: 0.5 });
    let madeProps = [];
  /** The walls of a pit: down from the apron's underside along its whole rim. */
  function pitWalls(holes) {
    const P = [], floor = -(TOP + APRON), bottom = floor - 2.2;
    for (const [x0, z0, x1, z1] of rim(holes)) P.push(x0, floor, z0, x1, floor, z1, x1, bottom, z1, x0, floor, z0, x1, bottom, z1, x0, bottom, z0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return g;
  }
  /** A stone lantern standing on the frame, its lamp lit. */
  function lantern(x, z) {
    const g = new THREE.Group(), add = (geometry, material, y, shadow = true) => { const m = new THREE.Mesh(geometry, material); m.position.y = y; m.castShadow = shadow; g.add(m); madeProps.push(geometry); return m; };
    add(new THREE.CylinderGeometry(0.12, 0.15, 0.1, 8), plinthMat, 0.05);
    add(new THREE.CylinderGeometry(0.045, 0.055, 0.2, 8), plinthMat, 0.2);
    add(new THREE.BoxGeometry(0.17, 0.15, 0.17), lampMat, 0.37, false);
    add(new THREE.ConeGeometry(0.17, 0.13, 4).rotateY(Math.PI / 4), plinthMat, 0.505);
    g.position.set(x, 0.004, z);
    return g;
  }
  /** Lays a scene's surround for a level's rules (the pits of no table, the pillar, piles, plinth, lanterns). */
  function scenery(next) {
    for (const g of madeProps) g.dispose();
    madeProps = [];
    props.clear();
    const kind = next.scene, voids = CELLS.flatMap((_, i) => (next.terrain[i] === VOID ? [i] : [])), pits = kind !== "birch" && voids.length ? voids : [];
    body(pits);
    studs.forEach(st => { st.visible = kind === "birch" || kind === "marble" || kind === "jetty"; });
    const add = (geometry, material, shadow = false) => { const m = new THREE.Mesh(geometry, material); m.castShadow = shadow; m.receiveShadow = true; madeProps.push(geometry); props.add(m); return m; };
    const lower = OUTER - 0.3, corner = lower / ROW;
    if (pits.length) { const walls = add(pitWalls(pits), pitMat); walls.renderOrder = 1; }
    if (kind === "marble") {
      const plinth = new THREE.ExtrudeGeometry(hexShape(OUTER - 0.1), { depth: 0.5, bevelEnabled: false });
      plinth.rotateX(-Math.PI / 2);
      plinth.translate(0, -(TOP + APRON) - 0.5, 0);
      add(plinth, wood.n, true);
    } else if (kind === "jetty") {
      const pile = new THREE.CylinderGeometry(0.17, 0.2, 2.2, 9);
      pile.translate(0, -(TOP + APRON) - 1.1 + 0.05, 0);
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6, rad = k % 2 ? lower * 0.98 - 0.12 : corner * 0.93, m = add(pile, timberMat, true);
        m.position.set(rad * Math.cos(a), 0, -rad * Math.sin(a));
        m.scale.set(1, 1 + 0.08 * (k % 3), 1);
      }
      const sea = new THREE.ShapeGeometry(hexShape(OUTER + 1.6));
      sea.rotateX(-Math.PI / 2);
      sea.translate(0, -(TOP + APRON) - 1.5, 0);
      add(sea, seaMat).renderOrder = 2;
    } else if (kind === "cliff") {
      add(rockPrism(lower, 3.4, 0.26), cliffMat).renderOrder = 1;
    } else if (kind === "garden") {
      const base = new THREE.ExtrudeGeometry(hexShape(OUTER - 0.12), { depth: 0.38, bevelEnabled: false });
      base.rotateX(-Math.PI / 2);
      base.translate(0, -(TOP + APRON) - 0.38, 0);
      add(base, plinthMat, true);
      for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3, l = lantern(5.18 * Math.cos(a), -5.18 * Math.sin(a)); props.add(l); }
    }
  }
  let made = [];                                                         // the geometries of the terrain now standing, to let go of when it changes
  const layerItems = [[], [], []];                                       // what each floor is made of: { mesh, mats (a dual, or a list of them), shadow }
  const matsOf = (m, on) => (Array.isArray(m) ? m.map(d => (on ? d.n : d.f)) : on ? m.n : m.f);
  /** Dresses every floor for the one in play: whole, or faint (and casting no shadow). */
  function shade() {
    layerItems.forEach((items, l) => {
      const on = l === active;
      for (const it of items) { it.mesh.material = matsOf(it.mats, on); it.mesh.castShadow = on && it.shadow; }
    });
    for (const sl of slabs) sl.dress();
    planks.forEach((m, i) => { m.material = matsOf(plank, floorOf(i) === active); });
    // the pillar under a table, and the rock round a pit, would hide a floor below it, and show through the faint ground floor under one above
    props.visible = active === 0;
    if ((rules.layers || 1) > 1) setFade(restFade());
    invalidate();
  }
  /** Lays the table's terrain from a level's rules (topple-levels.js; FREE for none). The page sets the dominoes after. */
  function terrain(next) {
    if (next === rules) return;
    rules = next;
    for (const g of made) g.dispose();
    made = [];
    features.clear();
    layerItems.forEach(l => { l.length = 0; });
    layerItems[0].push({ mesh: top, mats: wood, shadow: true }, { mesh: apron, mats: wood, shadow: false });
    ys = floorYs(rules);
    const n = rules.n, layers = rules.layers || 1;
    base = Array.from({ length: n }, (_, g) => ys[floorOf(g)] + rules.height[g] * rules.rise + (rules.bridges && rules.terrain[g] === WATER ? PLANK : 0));          // a bridge's plank raises the water it spans
    steps = base.some((b, g) => b !== ys[floorOf(g)]);
    active = Math.min(active, layers - 1);
    const put = (geometry, mats, x, y, z, shadows = true, layer = 0) => {
      made.push(geometry);
      const m = new THREE.Mesh(geometry, matsOf(mats, layer === active));
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = shadows;
      features.add(m);
      layerItems[layer].push({ mesh: m, mats, shadow: shadows });
      return m;
    };
    const everywhere = Array.from({ length: n }, (_, g) => g);
    const lay = (list, y = () => 0) => list.map(g => [MID[g][0], y(g), MID[g][1]]);
    const edgeBar = (geometry, mats, edge, y, layer) => {
      const [x0, z0, x1, z1] = edge, m = put(geometry, mats, (x0 + x1) / 2, y, (z0 + z1) / 2, true, layer);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      return m;
    };
    scenery(rules);
    // a spring: a brass plate with a coil on it; a marsh: a patch of dark ground with reeds; a cup: a dark mouth in a brass rim; a portal: a brass ring with a glow in it
    const flatRing = (R, r) => ring(R, r, 6, 28).rotateX(-Math.PI / 2);
    const springGeo = joined([[new THREE.CylinderGeometry(0.3, 0.3, 0.04, 20).translate(0, 0.02, 0), flatRing(0.23, 0.028).translate(0, 0.1, 0), flatRing(0.19, 0.028).translate(0, 0.18, 0), flatRing(0.15, 0.028).translate(0, 0.26, 0)]]);
    const reedGeo = joined([[[-0.2, 0.1], [0.12, -0.15], [0.22, 0.18], [-0.1, -0.22], [0.0, 0.25]].map(([x, z], k) => new THREE.ConeGeometry(0.03, 0.3 + 0.06 * (k % 3), 5).translate(x, 0.15 + 0.03 * (k % 3), z))]);
    const mouthGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.02, 24).translate(0, 0.012, 0), rimGeo = flatRing(0.31, 0.03).translate(0, 0.02, 0);
    const portalRing = flatRing(0.3, 0.035).translate(0, 0.03, 0), portalGlow = new THREE.CylinderGeometry(0.27, 0.27, 0.012, 24).translate(0, 0.02, 0);
    const f = featuresOf(rules);
    for (let l = 0; l < layers; l++) {
      const mine = everywhere.filter(g => floorOf(g) === l && rules.terrain[g] !== VOID);
      const none = everywhere.filter(g => floorOf(g) === l && rules.terrain[g] === VOID), pools = mine.filter(g => rules.terrain[g] === WATER), stones = mine.filter(g => rules.terrain[g] === ROCK);
      const raised = mine.filter(g => rules.height[g] > 0), gilt = mine.filter(g => rules.gilded[g]), y0 = ys[l];
      if (l > 0) put(fused(cellFlat(CORNER * 0.995, 0, DECK), lay(mine, () => y0 - DECK)), wood, 0, 0, 0, true, l).receiveShadow = true;          // an upper floor is a deck of its own hexagons
      if (l === 0 && none.length && rules.scene === "birch") put(fused(cellFlat(CORNER * 0.99), lay(none, () => 0.006)), voidMat, 0, 0, 0, false);
      if (pools.length) put(fused(cellFlat(CORNER * 0.9), lay(pools, () => y0 + 0.005)), waterMat, 0, 0, 0, false, l).receiveShadow = true;
      for (const g of stones) {
        put(boulder(g + 1, 0.36), stoneMat, MID[g][0], y0 + 0.17, MID[g][1], true, l);
        put(boulder(g + 71, 0.15), stoneMat, MID[g][0] + 0.27 * Math.cos(g * 2.1), y0 + 0.07, MID[g][1] + 0.27 * Math.sin(g * 2.1), true, l);
      }
      for (const g of raised) {
        const [q, r] = CELLS[g % SIZE], tone = rules.scene === "birch" ? (((q - r) % 3) + 3) % 3 : rules.height[g] % 3;
        put(cellFlat(CORNER * 0.985, 0, rules.height[g] * rules.rise), [terraceTops[tone], terraceSide], MID[g][0], y0, MID[g][1], true, l);
      }
      if (raised.length) put(fused(cellFlat(CORNER * 0.985, CORNER * 0.94), lay(raised, g => base[g] + 0.003)), inlayMat, 0, 0, 0, false, l);
      if (gilt.length) {
        put(fused(cellFlat(CORNER * 0.82, CORNER * 0.7), lay(gilt, g => base[g] + 0.009)), gildMat, 0, 0, 0, false, l);
        put(fused(cellFlat(CORNER * 0.7), lay(gilt, g => base[g] + 0.006)), gildFill, 0, 0, 0, false, l);
      }
      const springs = f.springs.filter(g => floorOf(g) === l), marsh = f.marsh.filter(g => floorOf(g) === l), cups = f.cups.filter(g => floorOf(g) === l);
      if (springs.length) put(fused(springGeo, lay(springs, g => base[g])), gildMat, 0, 0, 0, true, l);
      if (marsh.length) {
        put(fused(cellFlat(CORNER * 0.9), lay(marsh, g => base[g] + 0.004)), marshMat, 0, 0, 0, false, l);
        put(fused(reedGeo, lay(marsh, g => base[g])), reedMat, 0, 0, 0, true, l);
      }
      if (cups.length) {
        put(fused(mouthGeo, lay(cups, g => base[g])), cupMat, 0, 0, 0, false, l);
        put(fused(rimGeo, lay(cups, g => base[g])), gildMat, 0, 0, 0, true, l);
      }
    }
    // hedges on the edges; a brass lip on the edge a fall leaves a floor by (and a sheet of water where a stream goes over); links
    for (const h of f.hedges) edgeBar(new THREE.BoxGeometry(CORNER * 1.04, 0.3, 0.09), hedgeMat, h.edge, base[h.i] + 0.15, floorOf(h.i));
    for (const lip of f.lips) {
      const l = floorOf(lip.i);
      edgeBar(new THREE.BoxGeometry(CORNER, 0.05, 0.07), gildMat, lip.edge, base[lip.i] + 0.025, l);
      if (lip.water && base[lip.j] < base[lip.i]) {
        const [x0, z0, x1, z1] = lip.edge, a = base[lip.i], b = base[lip.j], sheet = new THREE.BufferGeometry();
        sheet.setAttribute("position", new THREE.Float32BufferAttribute([x0, a, z0, x1, a, z1, x1, b, z1, x0, a, z0, x1, b, z1, x0, b, z0], 3));
        sheet.computeVertexNormals();
        put(sheet, fallMat, 0, 0, 0, false, l);
      }
    }
    for (const { a, b } of f.links) {
      for (const g of [a, b]) {
        put(fused(portalRing, lay([g], k => base[k])), gildMat, 0, 0, 0, true, floorOf(g));
        put(fused(portalGlow, lay([g], k => base[k])), gildFill, 0, 0, 0, false, floorOf(g));
      }
      if (floorOf(a) !== floorOf(b)) {
        const lo = Math.min(base[a], base[b]), hi = Math.max(base[a], base[b]);
        put(new THREE.CylinderGeometry(0.2, 0.2, hi - lo, 14), gildFill, MID[a][0], (lo + hi) / 2, MID[a][1], false, floorOf(base[a] < base[b] ? a : b));
      }
    }
    applySkin();
    const highest = Math.max(...base) + SH;
    crown(highest, Math.min(0, ...ys));
    shade();
    resize();
  }

  // ---------- the skin ----------
  let skin = skinNow(rules.scene, rules.palette);
  function applySkin() {
    skin = skinNow(rules.scene, rules.palette);
    skin.birch.forEach((c, i) => U[`uBirch${i}`].value.set(c));
    U.uMahoL.value.set(skin.mahoL); U.uMahoD.value.set(skin.mahoD); U.uBrass.value.set(skin.brass); U.uInlay.value.set(skin.inlay); U.uLine.value.set(skin.line); U.uStyle.value = skin.style; U.uRough.value.set(...skin.rough);
    brass.color.set(skin.brass);
    sun.color.set(skin.sun); sun.intensity = skin.sunI; sun.position.set(...skin.sunAt);
    fill.color.set(skin.fill); fill.intensity = skin.fillI; fill.position.set(7, 6, 3);
    hemi.color.set(skin.sky); hemi.groundColor.set(skin.ground); hemi.intensity = skin.hemi;
    renderer.toneMappingExposure = skin.exposure;
    for (const set of matSets) {
      for (let k = 0; k < KINDS; k++) { set.enamel[k].color.set(k === 9 ? "#ffffff" : skin.enamel[k]); set.ink[k].color.set(skin.pips[k]); }
      set.brass.color.set(skin.brass);
    }
    both(stoneMat, m => m.color.set(skin.stone));
    ROCK_FADE.uRockL.value.set(skin.mahoL); ROCK_FADE.uRockD.value.set(skin.mahoD); ROCK_FADE.uMoss.value.set(skin.brass); ROCK_FADE.uMist.value.set(skin.night ? 0x44546e : 0xdde5ee);
    timberMat.color.set(skin.mahoL).multiplyScalar(0.85); plinthMat.color.set(skin.stone).multiplyScalar(skin.scene === "garden" ? 0.85 : 1);
    lampMat.emissiveIntensity = skin.night ? 1.7 : 0.35;
    UW.uShallow.value.set(skin.shallow); UW.uDeep.value.set(skin.deep);
    skin.birch.forEach((c, i) => both(terraceTops[i], m => m.color.set(c).multiplyScalar(1.06)));
    both(plank, m => m.color.set(0x8c6038).lerp(new THREE.Color(skin.birch[1]), 0.12)); plankGhost.color.copy(plank.n.color);       // weathered oak, darker than the birch it lies on
    both(terraceSide, m => m.color.set(skin.style === 3 ? skin.mahoD : skin.mahoL)); both(voidMat, m => m.color.set(skin.mahoD).multiplyScalar(0.55));
    both(gildMat, m => m.color.set(skin.brass)); both(gildFill, m => m.color.set(skin.brass));
    both(hedgeMat, m => m.color.set(skin.hedge)); both(marshMat, m => m.color.set(skin.marsh)); both(reedMat, m => m.color.set(skin.reed)); both(cupMat, m => m.color.set(skin.night ? 0x0b0907 : 0x1d1510));
    both(fallMat, m => m.color.set(skin.shallow));
    ballMat.color.set(skin.night ? 0xe8806f : 0xb8402e); seamMat.color.set(skin.brass);
    invalidate();
  }

  // ---------- the camera ----------
  const DIST = 32, LOOK = new THREE.Vector3(0, -0.2, 0);
  const outline = [];
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, R = OUTER / ROW; outline.push([R * Math.cos(a), 0.05, R * Math.sin(a)], [(R - 0.35) * Math.cos(a), -TOP - APRON, (R - 0.35) * Math.sin(a)]); }
  /** The outline's crown: the highest a domino's top can be, all round, and the lowest a floor goes (the camera leaves room for both). */
  function crown(top, low = 0) {
    outline.length = 12;
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; outline.push([4.6 * Math.cos(a), top + 0.25, 4.6 * Math.sin(a)]); }
    if (low < 0) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; outline.push([4.6 * Math.cos(a), low - DECK - 0.1, 4.6 * Math.sin(a)]); }
  }
  crown(SH);
  let width = 1, height = 1, elev = 55 * DEG;
  function pose(e) {
    camera.position.set(0, Math.sin(e) * DIST, Math.cos(e) * DIST).add(LOOK);
    camera.up.set(0, 1, 0);
    camera.lookAt(LOOK);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }
  /** Where the outline falls on the view (in units of the distance), with the table turned by `yaw`, at an elevation. */
  function extent(e, yaw) {
    pose(e);
    const c = Math.cos(yaw), n = Math.sin(yaw);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y, z] of outline) {
      vec.set(x * c + z * n, y, -x * n + z * c).applyMatrix4(camera.matrixWorldInverse);
      const u = vec.x / -vec.z, v = vec.y / -vec.z;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    return { u0, u1, v0, v1 };
  }
  /**
   * The camera and the way the table sits, for the room there is: whichever of the two (a corner at either side, or at
   * the top and the bottom) and whatever height from 50° to 66° fills it best. A phone upright is taller than wide, and
   * the table is nearly as tall as it is wide with a corner at the top.
   */
  function fit() {
    let best = { scale: 0 };
    for (const yaw of [0, Math.PI / 2]) for (let deg = 50; deg <= 66; deg += 1) {
      const x = extent(deg * DEG, yaw), scale = Math.min(width / (x.u1 - x.u0), height / (x.v1 - x.v0));
      if (scale > best.scale * 1.002) best = { scale, yaw, deg };
    }
    spin = best.yaw;
    table.rotation.y = spin;
    ground.rotation.y = spin;
    elev = best.deg * DEG;
    const x = extent(elev, spin), pad = 0.09, aspect = width / height;
    const cu = (x.u0 + x.u1) / 2, cv = (x.v0 + x.v1) / 2;
    let hu = ((x.u1 - x.u0) / 2) * (1 + pad), hv = ((x.v1 - x.v0) / 2) * (1 + pad);
    if (hu / hv < aspect) hu = hv * aspect; else hv = hu / aspect;
    whole = { cu, cv, hu, hv };
    lens();
  }

  // ---------- zoom: a part of the whole table's window, as large as 1 / zoom and kept inside it ----------
  let whole = { cu: 0, cv: 0, hu: 1, hv: 1 }, zoom = 1, pu = 0, pv = 0;
  function lens() {
    const hu = whole.hu / zoom, hv = whole.hv / zoom;
    pu = Math.max(hu - whole.hu, Math.min(whole.hu - hu, pu));
    pv = Math.max(hv - whole.hv, Math.min(whole.hv - hv, pv));
    const cu = whole.cu + pu, cv = whole.cv + pv;
    camera.projectionMatrix.makePerspective(cu - hu, cu + hu, cv + hv, cv - hv, 1, 200);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    invalidate();
  }
  /** Zooms to z (1 the whole table, to ZOOM), keeping what's under the screen's point (px, py) where it is. */
  function zoomAt(z, px, py) {
    const r = canvas.getBoundingClientRect(), sx = (px - r.left) / (r.width || 1), sy = (py - r.top) / (r.height || 1);
    const hu = whole.hu / zoom, hv = whole.hv / zoom, u = whole.cu + pu + hu * (2 * sx - 1), v = whole.cv + pv - hv * (2 * sy - 1);
    zoom = Math.max(1, Math.min(ZOOM, z));
    pu = u - whole.cu - (whole.hu / zoom) * (2 * sx - 1);
    pv = v - whole.cv + (whole.hv / zoom) * (2 * sy - 1);
    lens();
  }
  /** Moves the zoomed table with a finger, by (dx, dy) pixels, as far as its edge. */
  function panBy(dx, dy) {
    pu -= (dx * 2 * whole.hu) / zoom / (width || 1);
    pv += (dy * 2 * whole.hv) / zoom / (height || 1);
    lens();
  }
  /** Zooms to z about a point over a moment (a double tap's). */
  function zoomTo(z, px, py, ms = 220) {
    const from = zoom, t0 = clock();
    go(t => {
      const u = clamp01((t - t0) / ms);
      zoomAt(from + (z - from) * ease(u), px, py);
      return u < 1;
    });
  }
  function resize() {
    const r = host.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width)); height = Math.max(1, Math.round(r.height));
    renderer.setSize(width, height, false);
    fit();
    invalidate();
  }

  // ---------- drawing, only while something moves ----------
  let frameId = 0, heldAt = null, held = 0, painted = () => {}, tx = 0, tz = 0;
  const anims = [];
  const clock = () => (heldAt ?? performance.now()) - held;
  // Held (the menu is open) the clock stands still but the table still paints once when it changes: a resize clears the canvas.
  function invalidate() { if (!frameId) frameId = requestAnimationFrame(frame); }
  function go(fn) { anims.push(fn); invalidate(); }
  function frame() {
    frameId = 0;
    const t = clock();
    for (let i = anims.length - 1; i >= 0; i--) if (!anims[i](t)) anims.splice(i, 1);
    stepMotes(t);
    UW.uTime.value = t / 1000;                                         // the pools ripple while the table moves, and stand still with it
    tilter.rotation.set(tx + shakeX, 0, tz + shakeZ);
    tilter.updateMatrixWorld(true);
    renderer.render(scene, camera);
    painted();
    if (heldAt === null && (anims.length || motesLive || shakeV)) invalidate();
  }

  // ---------- the table's shake: each landing thumps it a hair ----------
  let shakeX = 0, shakeZ = 0, shakeVX = 0, shakeVZ = 0, shakeV = false, lastShake = 0;
  function thump(x, z, power) {
    shakeVX += (z / 5) * power * 0.006; shakeVZ -= (x / 5) * power * 0.006;
    shakeV = true;
    go(shaker);
  }
  function shaker(t) {
    const dt = Math.max(0, Math.min(0.04, (t - lastShake) / 1000));
    lastShake = t;
    shakeVX += -shakeX * 260 * dt; shakeVZ += -shakeZ * 260 * dt;
    shakeVX *= 1 - 9 * dt; shakeVZ *= 1 - 9 * dt;
    shakeX += shakeVX * dt; shakeZ += shakeVZ * dt;
    if (Math.abs(shakeX) + Math.abs(shakeZ) + Math.abs(shakeVX) + Math.abs(shakeVZ) < 1e-5) { shakeX = shakeZ = shakeVX = shakeVZ = 0; shakeV = false; return false; }
    return true;
  }

  // ---------- motes ----------
  let motesLive = false, lastMote = 0;
  function spark(x, y, z, colour, count, power = 1) {
    for (let n = 0; n < count; n++) {
      const m = mote.find(k => k.life <= 0);
      if (!m) return;
      const a = Math.random() * Math.PI * 2, s = (0.5 + Math.random()) * power;
      Object.assign(m, { x, y, z, vx: Math.cos(a) * s * 0.7, vy: (1.2 + Math.random() * 1.4) * power, vz: Math.sin(a) * s * 0.7, life: 0.45 + Math.random() * 0.35, max: 0.8, r: 0.6 + Math.random() * 0.8, colour });
    }
    motesLive = true;
    invalidate();
  }
  function stepMotes(t) {
    if (!motesLive) return;
    const dt = Math.max(0, Math.min(0.05, (t - lastMote) / 1000));
    lastMote = t;
    let live = false;
    for (let i = 0; i < MOTES; i++) {
      const m = mote[i];
      if (m.life <= 0) continue;
      m.life -= dt;
      if (m.life <= 0) { motes.setMatrixAt(i, hide); continue; }
      live = true;
      m.vy -= 6 * dt;
      m.x += m.vx * dt; m.y = Math.max(0.02, m.y + m.vy * dt); m.z += m.vz * dt;
      const s = m.r * Math.min(1, m.life / 0.25);
      matrix.compose(vec.set(m.x, m.y, m.z), quat, size.set(s, s, s));
      motes.setMatrixAt(i, matrix);
      motes.setColorAt(i, tint.set(m.colour));
    }
    motes.instanceMatrix.needsUpdate = true;
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
    motesLive = live;
  }

  // ---------- setting the table ----------
  /** Eases a value from a to b as time t runs from 0 to 1. */
  const ease = u => u * u * (3 - 2 * u), clamp01 = u => Math.max(0, Math.min(1, u));
  /** Out of a turn: quick, then settling. */
  const ease3 = u => 1 - (1 - u) ** 3;
  let bellAt = -1;
  /** How high the top of a domino of a colour stands on hexagon i: its floor and its height (a domino's, if there's none there). */
  const topOf = i => base[i] + SH;
  function placeBell(cell, covered) {
    bellAt = cell;
    bell.visible = cell >= 0;
    if (cell < 0) return;
    bell.position.set(MID[cell][0], covered ? topOf(cell) + 0.005 : base[cell], MID[cell][1]);
    bell.scale.setScalar(covered ? 0.7 : 1);
    bell.rotation.set(0, 0, 0);
    swing.rotation.set(0, 0, 0);
  }
  /** What shows of the floors not in play at rest: a floor above the one in play is a faint one; the ground over a cave fainter still, or it would hide the cave. */
  const restFade = () => (ys[active] < 0 ? FADE / 2 : FADE);
  /** How much shows of a floor not in play: a little more while a knock plays out, which goes over all of them. */
  function setFade(v) {
    fade = v;
    for (const d of duals) d.f.opacity = v;
    for (const m of [...matSets[2].enamel, ...matSets[2].ink, matSets[2].brass]) m.opacity = v;
    invalidate();
  }
  let current = { cells: [], ax: [], bell: -1 }, fallId = 0;
  /**
   * The table as the page says: cells (a colour a hexagon, -1 empty, one array for all the floors), ax (each one's axis, 0–5), mod (each one's modifier: 0, heavy, a gate; or none), bell (its hexagon),
   * fresh (the hexagons just laid: they drop on), ghost ({ laid, kinds (a colour to each), ax, mod }: a piece held over the table, shown faint),
   * ease (a domino turned where it stands eases round to its new axis).
   */
  function set({ cells, ax, mod = null, bell: bellCell, fresh = [], ghost = null, ease = false }) {
    cancelFall();
    current = { cells, ax, mod, bell: bellCell };
    slabs.forEach((sl, i) => { if (i >= cells.length) { sl.hide(); planks[i].visible = false; } });
    cells.forEach((c, i) => { if (c >= 0) slabs[i].stand(i, c, ax[i] >= 0 ? ax[i] : 0, ease, mod?.[i] || 0); else slabs[i].hide(); planks[i].visible = c >= 0 && rules.terrain[i] === WATER; planks[i].position.y = ys[floorOf(i)]; });
    placeBell(bellCell, bellCell >= 0 && cells[bellCell] >= 0);
    balls.forEach(b => { b.visible = false; });
    ballOn = new Map();
    cells.forEach((c, i) => {
      const b = c === BALL ? balls[ballOn.size] : null;
      if (!b) return;
      b.position.set(MID[i][0], base[i] + BALL_R, MID[i][1]);
      b.scale.setScalar(1);
      b.rotation.set(i * 0.7, i * 1.3, 0);                                 // each rests another way up, so two balls aren't twins
      b.visible = true;
      ballOn.set(i, b);
    });
    ghostSlabs.forEach(g => g.hide());
    ghostPlanks.forEach(g => { g.visible = false; });
    if (ghost) ghost.laid.forEach((i, k) => {
      ghostSlabs[k].stand(i, ghost.kinds[k], ghost.ax[k], false, ghost.mod || 0);
      if (rules.terrain[i] === WATER) { ghostPlanks[k].position.set(MID[i][0], ys[floorOf(i)], MID[i][1]); ghostPlanks[k].visible = true; }
    });
    if (fresh.length) dropIn(fresh);
    tilter.updateMatrixWorld(true);
    invalidate();
  }
  /** Dominoes just laid drop on from above, one after another, each landing with a tap. */
  function dropIn(list) {
    const t0 = clock();
    list.forEach((cell, k) => {
      const s = slabs[cell], delay = k * 55;
      const floor = base[cell];
      s.place.position.y = floor + 0.6;
      go(t => {
        const e = t - t0 - delay;
        if (e < 0) return true;
        const fall = 190, u = clamp01(e / fall);
        s.place.position.y = floor + (e < fall ? 0.6 * (1 - u * u) : 0.05 * Math.sin(Math.PI * clamp01((e - fall) / 110)));
        if (e >= fall + 110) { s.place.position.y = floor; return false; }
        return true;
      });
    });
    const power = Math.min(1, 0.4 + list.length * 0.1);
    sound.run(list.map((cell, k) => ({ kind: "tap", at: (k * 55 + 190) / 1000, power: power * 0.8, pitch: 0.9 + ((cell * 7) % 5) * 0.05, pan: MID[cell][0] / 5 })));
  }

  // ---------- a fall ----------
  const A = 1800 * DEG;                                                   // how hard gravity pulls a toppling domino over, in radians a second squared
  const PUSH = 130 * DEG, HIT = 450 * DEG;                                // how fast the first, and the rest, begin to go
  const CONTACT = 53 * DEG, FAR_CONTACT = 80 * DEG;                      // the lean at which a falling domino reaches the next, and a spring's the one beyond it
  const timeTo = (angle, v0) => (-v0 + Math.sqrt(v0 * v0 + 2 * A * angle)) / A;
  /** The lean at which a domino on hexagon `by` reaches the one on `cell`: the next one's, or a spring's far reach, nearly flat. */
  const contactAngle = (by, cell) => CONTACT + (FAR_CONTACT - CONTACT) * clamp01((Math.hypot(MID[by][0] - MID[cell][0], MID[by][1] - MID[cell][1]) - 1.1) / 0.6);
  const LINGER = 0.42, SINK = 0.26;
  // Korbi, 20 Dec 2026: on the tables with floors "the animations didn't always make sense". A fall that leaves a floor now goes
  // over the brink and drops onto the domino below, which falls as it is struck; a stair or a pair of portals sends a glow from
  // the domino that fell on one to the other, which falls as it arrives; a spring throws its domino the hexagon further on; and a
  // domino on a faint floor shows whole once it begins to fall, so the knock can be followed from floor to floor.
  const GRAV = 26, OVER_SLIDE = 0.16;                                      // a drop off a floor: gravity (table units a second squared), the slide off the brink
  const linkRun = (a, b) => 0.14 + 0.05 * Math.hypot(MID[a][0] - MID[b][0], MID[a][1] - MID[b][1], base[a] - base[b]);
  const pulses = new THREE.Group(), pulseGeo = new THREE.SphereGeometry(0.13, 14, 10);
  const pulseMat = new THREE.MeshBasicMaterial({ color: "#ffe39a", transparent: true, opacity: 0.95, depthWrite: false });
  table.add(pulses);
  let falling = null;
  function cancelFall() { if (falling) { const f = falling; falling = null; f.stop(); f.resolve(); } }
  /**
   * A ball's route over the table, for its roll: the points [x, z, floor] it passes (hexagon centres; the last of a lost ball
   * is the water or the hexagon beyond the edge, a ball that knocked something goes a little past its last, and one with nowhere
   * to go is nudged), how far along the route each is, and how it moves: starting speed, its deceleration and the speed it still
   * has at the end of the route (a ball that knocked something, or is lost, arrives with some).
   */
  function routeOf(r) {
    const [hx, hz] = heading(2 * r.dir), pts = [];
    for (const i of [r.from, ...r.path]) {
      if (i >= 0) pts.push({ x: MID[i][0], z: MID[i][1], y: base[i] });
      else { const q = pts[pts.length - 1]; pts.push({ x: q.x + hx, z: q.z + hz, y: q.y }); }
    }
    const strikes = r.hit >= 0 || r.meets >= 0, bump = strikes ? 0.55 : !r.lost && !r.path.length ? 0.12 : 0;
    if (bump) { const q = pts[pts.length - 1]; pts.push({ x: q.x + hx * bump, z: q.z + hz * bump, y: q.y }); }
    const cum = [0];
    for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z));
    const total = cum[cum.length - 1], v0 = 3 + 0.8 * r.m;
    // the speed it arrives with is what momentum it had left, as a speed (energy goes as its square)
    const vEnd = strikes || r.lost ? v0 * Math.min(0.8, Math.sqrt(Math.max(0.5, r.left) / r.m)) : 0;
    const a = (v0 * v0 - vEnd * vEnd) / (2 * total);
    return { pts, cum, total, bump, v0, vEnd, a, tEnd: (v0 - vEnd) / a, edge: r.lost ? total - 0.5 : -1 };
  }
  /** How far along its route a ball is at time t after it was hit: decelerating to the end, then (lost) on at the speed it had, or (struck) back to rest. */
  function reached(b, t) {
    const R = b.route;
    if (t < R.tEnd) return R.v0 * t - 0.5 * R.a * t * t;
    if (b.r.lost) return R.total + R.vEnd * (t - R.tEnd);
    return R.total - R.bump * ease(clamp01((t - R.tEnd) / REBOUND));
  }
  /** The time after it was hit at which a ball (decelerating) has gone s along its route. */
  const timeAt = (R, s) => (s >= R.total ? R.tEnd : (R.v0 - Math.sqrt(Math.max(0, R.v0 * R.v0 - 2 * R.a * s))) / R.a);
  const REBOUND = 0.22;
  /** Puts a ball where it is s along its route, rolling as it goes. */
  function placeBall(b, s, t) {
    const R = b.route, last = R.pts.length - 1;
    let j = 0;
    while (j < last - 1 && s > R.cum[j + 1]) j++;
    const p = R.pts[j], q = R.pts[j + 1], len = R.cum[j + 1] - R.cum[j] || 1, u = (s - R.cum[j]) / len;
    const k = clamp01((u - 0.25) / 0.5), lift = k * k * (3 - 2 * k);          // a step up or down is made over the middle of the way
    const x = p.x + (q.x - p.x) * u, z = p.z + (q.z - p.z) * u;
    let y = p.y + (q.y - p.y) * (u < 0 ? 0 : u > 1 ? 1 : lift) + BALL_R, scale = 1;
    if (b.r.lost && R.edge >= 0 && s > R.edge) {
      // over the brink: into the water and gone, or off the table and down
      const tau = t - timeAt(R, R.edge), edgeY = R.pts[last - 1].y + BALL_R;
      if (b.water) { const w = clamp01(tau / 0.35); y = edgeY - 0.35 * w; scale = 1 - 0.5 * w; if (w >= 1) b.mesh.visible = false; }
      else { y = edgeY - 8 * tau * tau; if (y < -2.5) b.mesh.visible = false; }
      if (!b.gone) { b.gone = true; if (b.water) spark(x, edgeY, z, "#9fd0f0", 6, 0.8); }
    }
    b.mesh.position.set(x, y, z);
    b.mesh.scale.setScalar(scale);
    const ds = s - b.at;
    b.at = s;
    if (Math.abs(ds) > 1e-5) {
      const dx = q.x - p.x, dz = q.z - p.z, n = Math.hypot(dx, dz) || 1;
      rollBy.setFromAxisAngle(rollAxis.set(dz / n, 0, -dx / n), ds / BALL_R);
      b.mesh.quaternion.premultiply(rollBy);
    }
  }
  const rollBy = new THREE.Quaternion(), rollAxis = new THREE.Vector3();
  /**
   * Plays out a knock: `fell` and `rolls` as the engine gives them ([hexagon, step, by, way]: each domino falls along its own
   * axis, the way given; each ball is set going by what hit it), and the bell: { rang, to (the hexagon it moves to, -1 if none) }.
   * Resolves when the last has sunk.
   */
  function fall({ fell, rolls = [], bell: bellMove = { rang: false, to: -1 } }) {
    cancelFall();
    const mine = ++fallId;
    if (rules.layers > 1) setFade(FADE_KNOCK);
    return new Promise(resolve => {
      const start = clock() + 30, T = new Map(), plan = [], events = [], rollPlan = [], timed = new Map(), pulseRuns = [];
      const knockedBy = new Map(rolls.filter(r => r.hit >= 0).map(r => [r.hit, r])), metBy = new Map(rolls.filter(r => r.meets >= 0).map(r => [r.meets, r]));
      // each domino and ball is timed once what moves it is, which isn't always the order the engine gives (a ball's roll comes between)
      const waiting = [...fell.map(f => ({ f })), ...rolls.map(r => ({ r }))];
      while (waiting.length) {
        const n = waiting.findIndex(w => (w.f ? w.f[2] < 0 || T.has(w.f[2]) || timed.has(knockedBy.get(w.f[0])) : T.has(w.r.by) || timed.has(metBy.get(w.r.from))));
        if (n < 0) break;
        const { f, r } = waiting.splice(n, 1)[0];
        if (f) {
          const [cell, , by, way] = f, v0 = by < 0 ? PUSH : HIT, jitter = 1 + (((cell * 53) % 13) - 6) * 0.008;
          const pBy = by >= 0 && T.has(by) ? plan.find(p => p.cell === by) : null;
          const linked = !!pBy && !!rules.links?.[by]?.includes(cell), gap = pBy ? base[by] - base[cell] : 0;
          const over = !!pBy && !linked && floorOf(by) !== floorOf(cell) && gap > 0.3;
          const reach = pBy ? Math.hypot(MID[by][0] - MID[cell][0], MID[by][1] - MID[cell][1]) : 0, thrown = !!pBy && !linked && !over && !!rules.spring?.[by] && reach > 1.5;
          let t;
          if (by < 0) t = 0;
          else if (!pBy) t = timed.get(knockedBy.get(cell)).hitAt;
          else if (linked) { const at = T.get(by) + pBy.land; t = at + linkRun(by, cell); pulseRuns.push({ from: by, to: cell, at, until: t }); }
          else if (over) {
            // it lies flat at the brink, slides off and drops: what it falls on goes when it is struck
            pBy.over ??= { to: base[cell] };
            pBy.over.to = Math.max(pBy.over.to, base[cell]);
            t = T.get(by) + pBy.land + OVER_SLIDE * 0.5 + Math.sqrt((2 * Math.max(0, gap - SH * 0.85)) / GRAV);
          } else if (thrown) { pBy.hop = Math.max(pBy.hop || 0, reach - 1); t = T.get(by) + pBy.land * 0.94; }
          else t = T.get(by) + timeTo(contactAngle(by, cell), pBy.v0) * jitter;
          T.set(cell, t);
          const s = slabs[cell];
          // over its foot along its axis, front or back as the way says; the hair it stood off true straightens as it goes
          const want = yawOf(way), turn = want - s.rest, k = Math.round(turn / Math.PI), delta = turn - k * Math.PI;
          const flip = Math.abs(k) % 2 === 1 ? -1 : 1;
          plan.push({ cell, s, way, v0, t, land: timeTo(Math.PI / 2, v0), delta: Math.atan2(Math.sin(delta), Math.cos(delta)), flip, landed: false, sunk: false });
          events.push({ kind: by < 0 ? "shove" : "clack", at: 0.03 + t, power: by < 0 ? 0.75 : 0.62, pitch: 0.92 + (((cell * 11) % 7) * 0.025), pan: MID[cell][0] / 5 });
          events.push({ kind: "land", at: 0.03 + t + timeTo(Math.PI / 2, v0), power: 0.5, pitch: 0.9 + (((cell * 5) % 7) * 0.03), pan: MID[cell][0] / 5 });
          s.busy = true;
        } else {
          const mesh = ballOn.get(r.from);
          if (!mesh) continue;
          const t0 = T.has(r.by) ? T.get(r.by) + timeTo(contactAngle(r.by, r.from), plan.find(p => p.cell === r.by).v0) : timed.get(metBy.get(r.from)).hitAt;
          const route = routeOf(r), b = { r, mesh, route, t0, at: 0, gone: false, water: r.lost && r.path.at(-1) >= 0 && rules.terrain[r.path.at(-1)] === WATER };
          b.hitAt = t0 + route.tEnd;
          b.end = r.lost ? t0 + timeAt(route, route.edge) + 0.7 : b.hitAt + (route.bump ? REBOUND : 0) + 0.1;
          timed.set(r, b);
          rollPlan.push(b);
          if (r.hit >= 0 || r.meets >= 0) events.push({ kind: "clack", at: 0.03 + b.hitAt, power: 0.58, pitch: 1.18, pan: MID[r.end >= 0 ? r.end : r.from][0] / 5 });
          if (r.lost) events.push({ kind: "land", at: 0.03 + t0 + timeAt(route, route.edge), power: 0.4, pitch: b.water ? 0.7 : 0.8, pan: MID[r.from][0] / 5 });
        }
      }
      // when each lies still: flat on its own hexagon, or on the floor below once it has dropped there
      for (const p of plan) p.still = p.over ? p.land + OVER_SLIDE * 0.5 + Math.sqrt((2 * Math.max(0, base[p.cell] - p.over.to)) / GRAV) : p.land;
      for (const r of pulseRuns) { const m = new THREE.Mesh(pulseGeo, pulseMat); m.visible = false; pulses.add(m); r.mesh = m; }
      const sunk = Math.max(...plan.map(p => p.t + p.still + LINGER + SINK), ...rollPlan.map(b => b.end));
      // the bell, if it was on a domino that fell: it drops off when that domino goes over, and rings
      const onBell = plan.find(p => p.cell === bellAt);
      // a ball that rolls over the bell knocks it off its hexagon as it passes; otherwise it goes when everything has settled
      const struck = bellMove.rang && !onBell ? rollPlan.map(b => ({ b, j: [b.r.from, ...b.r.path].indexOf(bellAt) })).find(x => x.j > 0) : null;
      const knockedAt = struck ? struck.b.t0 + timeAt(struck.b.route, struck.b.route.cum[struck.j]) : -1;
      const fly = bellMove.to >= 0 ? (struck ? knockedAt : sunk + 0.08) : -1;
      if (struck) events.push({ kind: "ring", at: 0.03 + knockedAt, power: 0.8, pitch: 1, pan: MID[bellAt][0] / 5 });
      if (bellMove.rang && onBell) { events.push({ kind: "ring", at: 0.03 + onBell.t + 0.05, power: 0.8, pitch: 1, pan: MID[bellAt][0] / 5 }); }
      if (fly >= 0) events.push({ kind: "ring", at: 0.03 + fly + 0.5, power: 0.45, pitch: 1.12, pan: MID[bellMove.to][0] / 5 });
      sound.run(events);
      const bellFrom = bellAt >= 0 ? [MID[bellAt][0], MID[bellAt][1]] : null, floor0 = bellAt >= 0 ? base[bellAt] : 0, floor1 = bellMove.to >= 0 ? base[bellMove.to] : 0;
      const bellUp = onBell ? topOf(bellAt) + 0.005 : floor0;                // where it sits: on the domino's top, or on its hexagon
      let ended = false;
      falling = { stop: () => { ended = true; for (const r of pulseRuns) pulses.remove(r.mesh); }, resolve };
      go(now => {
        if (ended) return false;
        const e = (now - start) / 1000;
        for (const p of plan) {
          const s = p.s, t = e - p.t;
          if (t < 0) continue;
          // the straightening comes with the first lean, over a tenth of a second
          const turned = clamp01(t / 0.11);
          s.place.rotation.y = s.rest + p.delta * (1 - (1 - turned) ** 2);
          s.hinge.position.z = (p.flip * s.thick) / 2;
          s.mesh.position.z = (-p.flip * s.thick) / 2;
          if (!p.lit) { p.lit = true; if (floorOf(p.cell) !== active) { s.mesh.material = matsFor(s.kind, s.mod, 0); s.mesh.castShadow = true; } }
          let th = p.v0 * t + 0.5 * A * t * t, lie = base[p.cell];
          const [hx, hz] = heading(p.way), [x0, z0] = MID[p.cell];
          if (p.hop) {
            // a spring's throw: lifted as it goes over, landing a hexagon on
            const u = clamp01(t / p.land);
            s.place.position.set(x0 + hx * p.hop * ease(u), base[p.cell] + 0.5 * Math.sin(Math.PI * u), z0 + hz * p.hop * ease(u));
            if (u > 0 && u < 1 && !p.sprung) { p.sprung = true; spark(x0, base[p.cell] + 0.1, z0, "#ffd36a", 4, 0.6); }
          }
          if (p.over && t >= p.land) {
            // over the brink: off the edge, nose down, and down to the floor below
            const tau = t - p.land, slide = clamp01(tau / OVER_SLIDE), dropT = Math.max(0, tau - OVER_SLIDE * 0.5);
            lie = Math.max(p.over.to, base[p.cell] - 0.5 * GRAV * dropT * dropT);
            th = Math.PI / 2 + 0.5 * ease(clamp01(tau / (OVER_SLIDE + 0.3)));
            s.place.position.set(x0 + hx * 0.5 * slide, lie, z0 + hz * 0.5 * slide);
            if (lie <= p.over.to && !p.landed) {
              p.landed = true;
              spark(x0 + hx * 0.9, p.over.to + 0.05, z0 + hz * 0.9, skin.enamel[current.cells[p.cell]] || "#ffffff", 5, 0.9);
              thump(x0 + hx * 0.9, z0 + hz * 0.9, 1.1);
            }
          } else if (th >= Math.PI / 2) {
            // on the table: a small bounce, then still
            const b = clamp01((t - p.land) / 0.09);
            th = Math.PI / 2 - 0.1 * Math.sin(Math.PI * b) * (1 - b);
            if (!p.landed) {
              p.landed = true;
              const [x, z] = MID[p.cell], [hx, hz] = heading(p.way);
              spark(x + hx * 0.5, base[p.cell] + 0.04, z + hz * 0.5, skin.enamel[current.cells[p.cell]] || "#ffffff", 4, 0.85);
              thump(x, z, 1.1);
            }
          }
          s.hinge.rotation.x = p.flip * th;
          s.hinge.position.y = th > 1.5 ? 0.002 : 0;
          // lying a moment, then sinking into the wood
          const gone = t - p.still - LINGER;
          if (gone > 0) {
            const u = clamp01(gone / SINK);
            s.place.position.y = (p.over ? p.over.to : base[p.cell]) - 0.3 * u * u;
            if (u >= 1 && !p.sunk) { p.sunk = true; s.place.visible = false; }
          }
        }
        for (const b of rollPlan) {
          const t = e - b.t0;
          if (t >= 0 && b.mesh.visible) placeBall(b, reached(b, t), t);
        }
        // a stair's or a portal's glow, from the domino that fell on one end to the one it brings down at the other
        for (const r of pulseRuns) {
          const u = (e - r.at) / (r.until - r.at), m = r.mesh;
          m.visible = u >= 0 && u <= 1;
          if (u >= 0 && !r.left) { r.left = true; spark(MID[r.from][0], base[r.from] + 0.1, MID[r.from][1], "#ffe39a", 5, 0.7); }
          if (u > 1 && !r.came) { r.came = true; spark(MID[r.to][0], base[r.to] + 0.1, MID[r.to][1], "#ffe39a", 6, 0.8); }
          if (!m.visible) continue;
          const [ax, az] = MID[r.from], [bx, bz] = MID[r.to], k = ease(u), span = Math.hypot(bx - ax, bz - az);
          m.position.set(ax + (bx - ax) * k, base[r.from] + (base[r.to] - base[r.from]) * k + 0.25 + 0.35 * Math.sqrt(span) * Math.sin(Math.PI * u), az + (bz - az) * k);
          m.scale.setScalar(0.8 + 0.4 * Math.sin(Math.PI * u));
        }
        if (onBell) {
          const t = e - onBell.t - 0.05;
          if (t >= 0) {
            const drop = clamp01(t / 0.18), y = floor0 + (bellUp - floor0) * (1 - drop * drop), b = clamp01((t - 0.18) / 0.12);
            bell.position.y = y + 0.06 * Math.sin(Math.PI * b) * (1 - b);
            bell.scale.setScalar(0.7 + 0.3 * drop);
            swing.rotation.z = Math.exp(-4 * t) * Math.sin(t * 38) * 0.5;
            swing.rotation.x = Math.exp(-4 * t) * Math.cos(t * 31) * 0.3;
            if (t > 0.18 && !onBell.rung) { onBell.rung = true; spark(bell.position.x, 0.3, bell.position.z, "#ffd36a", 7, 0.9); }
          }
        }
        if (fly >= 0 && e > fly) {
          // the bell hops to its new hexagon in an arc
          const u = clamp01((e - fly) / 0.55), [x1, z1] = MID[bellMove.to], from = onBell ? bellFrom : bellFrom || [x1, z1];
          const b = clamp01((e - fly - 0.55) / 0.14);
          bell.position.set(from[0] + (x1 - from[0]) * ease(u), floor0 + (floor1 - floor0) * ease(u) + 1.5 * Math.sin(Math.PI * u) + 0.05 * Math.sin(Math.PI * b) * (1 - b), from[1] + (z1 - from[1]) * ease(u));
          swing.rotation.z = Math.sin(u * 14) * 0.4 * (1 - u);
          bell.scale.setScalar(1);
          if (u >= 1 && !bellMove.landed) { bellMove.landed = true; spark(x1, 0.2, z1, "#ffd36a", 6, 0.8); }
        }
        if (e > (fly >= 0 ? Math.max(sunk + 0.05, fly + 0.82) : sunk + 0.05)) {
          for (const r of pulseRuns) pulses.remove(r.mesh);
          falling = null;
          resolve();
          return false;
        }
        return true;
      });
    }).then(() => { if (mine === fallId && rules.layers > 1) setFade(restFade()); });
  }

  // ---------- looking at it ----------
  /** The table's point (x, y, z) on the view, in pixels from the top left. */
  function project(x, y, z) {
    vec.set(x, y, z).applyMatrix4(table.matrixWorld).project(camera);
    return [((vec.x + 1) / 2) * width, ((1 - vec.y) / 2) * height];
  }
  function rayAt(px, py) {
    const r = canvas.getBoundingClientRect();
    const x = ((px - r.left) / r.width) * 2 - 1, y = -(((py - r.top) / r.height) * 2 - 1);
    const o = camera.position.clone(), d = new THREE.Vector3(x, y, 0.5).unproject(camera).sub(o).normalize();
    return { o, d };
  }
  /** The point on the floor in play (x, z) under a point of the screen, or null (on a level with steps, the top of the step it falls on). */
  function pointAt(px, py) {
    tilter.updateMatrixWorld(true);
    const { o, d } = rayAt(px, py), inv = new THREE.Matrix4().copy(table.matrixWorld).invert();
    o.applyMatrix4(inv); d.transformDirection(inv);
    if (Math.abs(d.y) < 1e-6) return null;
    const onto = y => { const t = (y - o.y) / d.y; return t > 0 ? [o.x + d.x * t, o.z + d.z * t] : null; };
    let p = onto(ys[active]);
    if (p && steps) for (let k = 0; k < 2; k++) {
      const i = cellNumber(...hexAt(p[0], p[1])), q = onto(i >= 0 ? base[active * SIZE + i] : ys[active]);
      if (!q) break;
      p = q;
    }
    return p;
  }
  /** The hexagon of the floor in play under a point of the screen, a standing domino taking the points that fall on it: its number, or -1. */
  function cellAt(px, py) {
    tilter.updateMatrixWorld(true);
    const { o, d } = rayAt(px, py);
    ray.set(o, d);
    const hit = ray.intersectObjects(slabs.filter(s => s.place.visible && !s.busy && floorOf(s.cell) === active).map(s => s.mesh), false)[0];
    if (hit) return hit.object.userData.cell;
    const p = pointAt(px, py), c = p ? cellNumber(...hexAt(p[0], p[1])) : -1;
    return c < 0 ? -1 : active * SIZE + c;
  }
  /**
   * The outline on the view of a domino standing on hexagon i facing along axis `ax`, grown by a little: [[x, y]…] (a
   * convex hull). Of a colour `kind` if it is not the one standing there now (a piece held over the table).
   */
  function outlineOf(i, ax, grow = 1.12) {
    tilter.updateMatrixWorld(true);
    const yaw = yawOf(ax), c = Math.cos(yaw), s = Math.sin(yaw), pts = [], H = SH, T = thickOf(current.mod?.[i] || 0);
    for (const lx of [-SW / 2, SW / 2]) for (const y of [base[i], base[i] + H]) for (const lz of [-T / 2, T / 2]) {
      vec.set(MID[i][0] + lx * c + lz * s, y, MID[i][1] - lx * s + lz * c).applyMatrix4(table.matrixWorld).project(camera);
      pts.push([((vec.x + 1) / 2) * width, ((1 - vec.y) / 2) * height]);
    }
    return hull(pts, grow);
  }

  // ---------- tilt, as a watch dial does ----------
  function tilt(ax, az) {
    tx = Math.max(-TILT, Math.min(TILT, ax)); tz = Math.max(-TILT, Math.min(TILT, az));
    invalidate();
  }
  /** Lets go of the tilt: it eases back over a third of a second. */
  function level() {
    const t0 = clock(), from = [tx, tz];
    go(t => {
      const e = t - t0, k = Math.max(0, 1 - (e / 420) ** 2);
      tx = from[0] * k; tz = from[1] * k;
      return e < 420;
    });
  }

  // ---------- holding still with the game ----------
  function hold() { if (heldAt === null) { heldAt = performance.now(); sound.hold(); } }
  function release() { if (heldAt !== null) { held += performance.now() - heldAt; heldAt = null; sound.release(); invalidate(); } }

  new ResizeObserver(resize).observe(host);
  new MutationObserver(applySkin).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-mode"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applySkin);
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", invalidate);
  applySkin();
  resize();

  return {
    canvas, set, fall, project, pointAt, cellAt, outlineOf, tilt, level, hold, release, applySkin, cancelFall, zoomAt, panBy, zoomTo, terrain, topOf, baseOf: i => base[i],
    /** How close the table is drawn: 1 whole, up to ZOOM. */
    get zoom() { return zoom; },
    get skin() { return skin; },
    /** The table's turn about the vertical (0, or a quarter turn): a piece is drawn in the tray turned the same. */
    get spin() { return spin; },
    get tilted() { return Math.abs(tx) + Math.abs(tz) > 1e-4; },
    get busy() { return !!falling; },
    /** The floor in play (0 on): the one a press, a drag and a laid piece mean; the others are drawn faint. */
    get floor() { return active; },
    setFloor(l) { active = Math.max(0, Math.min((rules.layers || 1) - 1, l)); shade(); },
    /** How high each floor stands. */
    get floorYs() { return ys; },
    onPaint(fn) { painted = fn; },
    centre: i => MID[i],
    redraw: invalidate,
    /** The table's current tilt, for tests. */
    get tiltNow() { return [tx, tz]; },
    /** How many ms of the table's own time have run (for tests). */
    get now() { return clock(); },
  };
}
