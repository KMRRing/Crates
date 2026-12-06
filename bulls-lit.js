// Conjunction's bodies, lit: the eight (a lava world, the Sun, ringed Saturn, the Moon, a comet, Jupiter, an ice world and a
// cloud-wrapped world, as unlike as a silhouette, a colour and a surface can make them) are each shaded pixel by pixel as a real sphere (its surface a procedural map on the
// sphere, one key light from the upper left, a specular glint, a soft night side, a gilt rim light from behind), and the
// rings are planes that cast a shadow on the globe and take one from it. Pure maths: the pixels come back as RGBA, so Node
// tests them; `spinBodies` (browser only, 3D mode) turns them on the pegs, on small 2D canvases (no WebGL: nothing to lose a
// context, and the same on every phone). Without a canvas, or in 2D mode, the pegs keep bulls-bodies.js's flat drawings.

const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The key light (toward the light, screen space: x right, y down, z at the viewer): upper left, a little in front. */
export const LIGHT = norm([-0.56, -0.62, 0.55]);
const RIM = norm([0.78, 0.5, -0.25]);                 // the gilt rim light, from behind and below right
const HALF = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const WARM = [1, 0.96, 0.88], NIGHT = [0.05, 0.07, 0.15], GILT = [1, 0.8, 0.42];

// value noise in 3D: smooth, seeded by integers only, so every device paints the same planet
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, H = (i, j, k) => hash(ix + i, iy + j, iz + k);
  return L(L(L(H(0, 0, 0), H(1, 0, 0), u), L(H(0, 1, 0), H(1, 1, 0), u), v), L(L(H(0, 0, 1), H(1, 0, 1), u), L(H(0, 1, 1), H(1, 1, 1), u), v), w);
}
const fbm = (p, f, o = 3) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(p[0] * f + i * 7.3, p[1] * f - i * 3.1, p[2] * f + i * 5.7); n += a; a /= 2; f *= 2.03; } return s / n; };

// craters of the Moon: a centre, an angular radius
const CRATERS = [[-0.35, -0.3, 0.88, 0.3], [0.5, -0.45, 0.74, 0.17], [0.28, 0.4, 0.87, 0.34], [-0.62, 0.35, 0.7, 0.2], [0.12, -0.78, 0.62, 0.15], [0.78, 0.15, 0.6, 0.18], [-0.1, 0.1, 0.99, 0.09], [-0.75, -0.2, 0.62, 0.12], [0.45, 0.75, 0.48, 0.14]]
  .map(([x, y, z, r]) => [...norm([x, y, z]), r]);

// Each body: the sphere's radius (a fraction of the picture's half width: a ringed or rayed one is smaller, so it reads by its
// shape), its look, and a ring if it has one { tilt from face-on, major axis angle, inner and outer radius in planet radii }.
export const SPECS = [
  { S: 0.72, ks: 0.1, sh: 10, atmo: [1, 0.3, 0.06, 0.8] },                                                                        // 0 Vulcan: a lava world, mid-sized and dark
  { S: 0.56, sun: true },                                                                                                          // 1 Sun: rays
  { S: 0.5, ks: 0.25, sh: 22, atmo: [0.8, 0.7, 0.45, 0.4], ring: { tilt: 1.12, rot: -0.35, r1: 1.28, r2: 1.9 } },              // 2 Saturn: a broad ring
  { S: 0.6, ks: 0.04, sh: 8, atmo: null },                                                                                         // 3 Moon: small and grey
  { S: 0.42, ks: 0.7, sh: 40, atmo: [0.5, 0.8, 1, 0.9], comet: true, c: [-0.4, -0.4] },                                          // 4 Comet: a small head, a long tail
  { S: 0.95, ks: 0.2, sh: 18, atmo: [0.95, 0.7, 0.45, 0.35] },                                                                    // 5 Jupiter: the biggest
  { S: 0.82, ks: 0.9, sh: 60, atmo: [0.55, 0.85, 1, 0.6] },                                                                        // 6 Europa: an ice world
  { S: 0.7, ks: 0.15, sh: 14, atmo: [0.9, 0.55, 1, 1.4] },                                                                     // 7 Venus: wrapped in violet cloud, small and hazy
];

/** The surface of body i at the point p of the unit sphere (turned by `rot` about its axis): [albedo r,g,b, shininess scale, cloud]. */
function surface(i, p) {
  switch (i) {
    case 0: {                                                    // Vulcan: black crust split by glowing lava
      const n = fbm(p, 2.2, 3), ridge = 1 - Math.abs(2 * fbm(p, 3.1, 3) - 1), ridge2 = 1 - Math.abs(2 * fbm([p[0] + 4, p[1] - 2, p[2]], 6.5, 2) - 1);
      const crack = Math.max(smooth(0.82, 0.93, ridge), smooth(0.9, 0.96, ridge2) * 0.7);
      const c = mixc([0.1, 0.075, 0.07], [0.2, 0.15, 0.13], n);
      const em = mixc([0.95, 0.28, 0.05], [1, 0.8, 0.3], smooth(0.93, 1, ridge)).map(x => x * crack * 1.15);
      return [...mixc(c, [0.05, 0.03, 0.03], crack), 0.5, 0, em];
    }
    case 2: {                                                    // Saturn: pale gold with fine belts
      const b = 0.5 + 0.5 * Math.sin(p[1] * 13 + fbm(p, 2.5, 2) * 2.4);
      return [...mixc([0.78, 0.62, 0.34], [0.98, 0.9, 0.66], b * 0.85), 1];
    }
    case 3: {                                                    // Moon: grey regolith and craters
      const n = fbm(p, 3, 3);
      let c = mixc([0.56, 0.56, 0.55], [0.8, 0.8, 0.78], n);
      c = mixc(c, [0.4, 0.4, 0.4], smooth(0.5, 0.66, fbm([p[0] - 5, p[1], p[2]], 1.5, 2)) * 0.55);
      for (const k of CRATERS) {
        const t = Math.acos(clamp(dot(p, k))) / k[3];
        if (t < 1) c = mixc(c, [0.3, 0.3, 0.3], (1 - t * t) * 0.7);
        else if (t < 1.22) c = mixc(c, [0.93, 0.93, 0.9], (1 - (t - 1) / 0.22) * 0.5);
      }
      return [...c, 1];
    }
    case 4: {                                                    // the comet's head: dirty ice, white and blue
      const n = fbm(p, 4, 3);
      return [...mixc([0.8, 0.88, 0.97], [1, 1, 1], n), 1];
    }
    case 5: {                                                    // Jupiter: belts and the great red spot
      const warp = fbm(p, 3, 3) * 0.7, s = Math.sin(p[1] * 11 + warp * 4), s2 = Math.sin(p[1] * 27 + warp * 6);
      let c = mixc([0.95, 0.8, 0.58], [0.58, 0.28, 0.12], smooth(-0.3, 0.45, s));
      c = mixc(c, [0.98, 0.9, 0.75], smooth(0.2, 1, s2) * 0.35);
      const lon = Math.atan2(p[0], p[2]), lat = Math.asin(clamp(p[1]));
      const dl = (lon - 0.5) / 0.4, da = (lat - 0.3) / 0.17, q = dl * dl + da * da;
      c = mixc(c, [0.62, 0.17, 0.1], smooth(1, 0.35, q) * 0.95);
      c = mixc(c, [0.95, 0.75, 0.55], smooth(1.9, 1.1, q) * smooth(0.9, 1.1, q) * 0.5);
      return [...c, 1];
    }
    case 6: {                                                    // Europa: pale cyan ice crossed by long dark cracks
      const n = fbm(p, 2.5, 3);
      let c = mixc([0.76, 0.9, 0.96], [0.93, 0.98, 1], n);
      const l1 = 1 - Math.abs(2 * fbm(p, 2.0, 2) - 1), l2 = 1 - Math.abs(2 * fbm([p[0] + 6, p[1] + 1, p[2]], 3.6, 2) - 1);
      const crack = Math.max(smooth(0.88, 0.95, l1), smooth(0.9, 0.96, l2) * 0.8);
      c = mixc(c, [0.16, 0.3, 0.46], crack * 0.9);
      return [...c, 1];
    }
    case 7: {                                                    // Venus: rose cloud in slow swirls, no surface at all
      const w = fbm(p, 2.2, 3) * 3.2, b = 0.5 + 0.5 * Math.sin(p[1] * 7 + w + Math.sin(p[0] * 3 + w) * 0.9);
      return [...mixc([0.42, 0.16, 0.5], [0.86, 0.6, 0.86], smooth(0.2, 0.85, b)), 0.6, 1];
    }
  }
  return [0.8, 0.8, 0.8, 1];
}

/** The ring's colour and opacity at ρ planet radii from the centre: [r,g,b,a]. */
function ringAt(i, rho, r1, r2, p) {
  const t = (rho - r1) / (r2 - r1);
  const gap = smooth(0.43, 0.46, t) * smooth(0.55, 0.52, t);   // the Cassini division
  const dens = (0.45 + 0.55 * noise(t * 38, 0, 3)) * (1 - gap * 0.92) * smooth(0, 0.04, t) * smooth(1, 0.94, t);
  const col = mixc([0.72, 0.56, 0.34], [0.96, 0.85, 0.6], noise(t * 17, 5, 1));
  return [...col, clamp(dens * (t < 0.32 ? 0.55 : 1) * 1.15)];
}

// ---------- turning ----------
// (6 Dec 2026, Korbi: "the celestial bodies are actually 3d renderings when in 3D mode": they were, but each was painted once and
// stood still, so they read as pictures.) A body turns about its axis, and only its surface moves: the light on the globe, the
// rim, the ring and its shadow, the corona and the tail stay where they are. So a body is prepared once, its surface sampled on a
// grid of longitude and latitude (TW by TH) and, for each pixel of its picture, everything that does not turn; a frame is then a
// lookup and a few sums a pixel, cheap enough for every body on the board to turn at once.
const TW = 384, TH = 192, TAU = Math.PI * 2;
/** Body i's surface on the grid: albedo r,g,b, shininess scale, glow r,g,b (seven numbers a point), or for the Sun its granulation. */
function surfaceGrid(i) {
  const sun = !!SPECS[i].sun, ch = sun ? 1 : 7, t = new Float32Array(TW * TH * ch);
  for (let y = 0; y < TH; y++) {
    const lat = (y / (TH - 1) - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < TW; x++) {
      const lon = (x / TW) * TAU, p = [cl * Math.sin(lon), sl, cl * Math.cos(lon)], o = (y * TW + x) * ch;
      if (sun) { t[o] = fbm(p, 6, 3); continue; }
      const [r, g, b, sk, , em] = surface(i, p);
      t[o] = r; t[o + 1] = g; t[o + 2] = b; t[o + 3] = sk ?? 1;
      if (em) { t[o + 4] = em[0]; t[o + 5] = em[1]; t[o + 6] = em[2]; }
    }
  }
  return { t, ch };
}
/** The grid at longitude `lon` and latitude `lat` (radians), bilinear, into `out`. */
function sample({ t, ch }, lon, lat, out) {
  const fx = (((lon / TAU) % 1) + 1) % 1 * TW, fy = clamp((lat / Math.PI + 0.5) * (TH - 1), 0, TH - 1);
  const x0 = Math.floor(fx) % TW, x1 = (x0 + 1) % TW, y0 = Math.floor(fy), y1 = Math.min(TH - 1, y0 + 1), ax = fx - Math.floor(fx), ay = fy - y0;
  const a = (y0 * TW + x0) * ch, b = (y0 * TW + x1) * ch, c = (y1 * TW + x0) * ch, d = (y1 * TW + x1) * ch;
  for (let k = 0; k < ch; k++) out[k] = (t[a + k] * (1 - ax) + t[b + k] * ax) * (1 - ay) + (t[c + k] * (1 - ax) + t[d + k] * ax) * ay;
  return out;
}

/** What body i keeps to be drawn turning in an n by n picture: plain arrays, so a worker can make them (bulls-lit-worker.js). */
export function prepareData(i, n) {
  const sp = SPECS[i], S = sp.S, [cx, cy] = sp.c || [0, 0], grid = surfaceGrid(i), N2 = n * n;
  // what each pixel keeps: the globe's edge (its alpha), where on the globe it looks, the light on it (lit), the shine before the
  // surface scales it, what the air and the rim add; the Sun's limb and highlight; what is behind (corona, tail) and in front (ring)
  const edgeA = new Float32Array(N2), lon0 = new Float32Array(N2), lat = new Float32Array(N2), lit = new Float32Array(N2 * 3), shine = new Float32Array(N2);
  const add = new Float32Array(N2 * 3), behind = new Float32Array(N2 * 4), front = new Float32Array(N2 * 4);
  let nr = null;
  if (sp.ring) {                                                 // the ring's plane: its major axis e1 in the picture, tilted by `tilt` from face-on
    const { tilt, rot: phi } = sp.ring, c = Math.cos(phi), s = Math.sin(phi);
    const e1 = [c, s, 0], e2 = [-s, c, 0], ew = [e2[0] * Math.cos(tilt), e2[1] * Math.cos(tilt), Math.sin(tilt)];
    nr = [e1[1] * ew[2] - e1[2] * ew[1], e1[2] * ew[0] - e1[0] * ew[2], e1[0] * ew[1] - e1[1] * ew[0]];
    if (nr[2] < 0) nr = nr.map(x => -x);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x, u0 = ((x + 0.5) / n) * 2 - 1, v0 = ((y + 0.5) / n) * 2 - 1, u = u0 - cx, v = v0 - cy;
    const d = Math.hypot(u, v) / S, inside = d <= 1, edge = clamp((1 - d) * S * n * 0.5 + 0.5);
    let a = 0;                                                   // the globe's own alpha, for what is composed behind it
    if (edge > 0 && !sp.sun) {
      const nx = u / S / Math.max(d, 1), ny = v / S / Math.max(d, 1), nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), N = [nx, ny, nz];
      lon0[k] = Math.atan2(nx, nz); lat[k] = Math.asin(clamp(ny, -1, 1));
      let lam = dot(N, LIGHT);
      if (nr) {                                                  // a ring across the light shades the globe
        const ql = [N[0] * S, N[1] * S, nz * S], den = dot(nr, LIGHT);
        if (Math.abs(den) > 1e-3) {
          const s = -dot(nr, ql) / den;
          if (s > 0) { const q = [ql[0] + s * LIGHT[0], ql[1] + s * LIGHT[1], ql[2] + s * LIGHT[2]], rho = Math.hypot(...q) / S;
            if (rho > sp.ring.r1 && rho < sp.ring.r2) lam -= ringAt(i, rho, sp.ring.r1, sp.ring.r2)[3] * 0.85 * clamp(lam * 4 + 0.5); }
        }
      }
      const diff = Math.pow(smooth(-0.14, 1, lam), 0.9), light = clamp(diff);
      lit[k * 3] = NIGHT[0] + diff * WARM[0]; lit[k * 3 + 1] = NIGHT[1] + diff * WARM[1]; lit[k * 3 + 2] = NIGHT[2] + diff * WARM[2];
      shine[k] = Math.pow(Math.max(0, dot(N, HALF)), sp.sh) * sp.ks * light;
      const fres = Math.pow(1 - nz, 2.6);
      let ad = [0, 0, 0];
      if (sp.atmo) { const q = fres * sp.atmo[3] * (0.25 + 0.75 * clamp(lam + 0.35)); ad = [sp.atmo[0] * q, sp.atmo[1] * q, sp.atmo[2] * q]; }
      const rim = Math.pow(1 - nz, 3) * clamp(dot(N, RIM) + 0.45) * (sp.gilt ? 2.4 : 1.05) + (sp.gilt ? Math.pow(1 - nz, 5) * 1.2 : 0);
      add[k * 3] = ad[0] + GILT[0] * rim; add[k * 3 + 1] = ad[1] + GILT[1] * rim; add[k * 3 + 2] = ad[2] + GILT[2] * rim;
      edgeA[k] = edge; a = edge;
    }
    if (sp.sun) {
      const dd = Math.hypot(u, v), ang = Math.atan2(v, u);
      if (inside) {
        const nz = Math.sqrt(Math.max(0, 1 - d * d));
        lon0[k] = Math.atan2(u / S, nz); lat[k] = Math.asin(clamp(v / S, -1, 1));
        lit[k * 3] = 0.55 + 0.45 * Math.pow(nz, 0.6); lit[k * 3 + 1] = Math.pow(nz, 3);                 // the limb, the core
        shine[k] = Math.pow(Math.max(0, dot([u / S, v / S, nz], HALF)), 24) * 0.35;
        edgeA[k] = edge; a = edge;
      }
      // the corona and sixteen rays, long and short, drawn over the dark: a gilt glow that fades out
      const o = dd - S, glow = o > -0.02 ? Math.exp(-Math.max(0, o) * 7.5) * 0.62 : 0;
      const long = Math.pow(Math.abs(Math.cos(ang * 4)), 46), short = Math.pow(Math.abs(Math.sin(ang * 4)), 54) * 0.62;
      const reach = (dd > S * 0.9) ? Math.max(long * smooth(S + 0.42, S + 0.02, dd), short * smooth(S + 0.27, S + 0.02, dd)) : 0;
      const ga = clamp(glow + reach * 0.95) * smooth(1, 0.78, dd);
      if (ga > 0 && a < 1) behind.set([1, 0.74 + reach * 0.1, 0.26 + reach * 0.1, ga], k * 4);
    }
    if (sp.comet) {                                              // the tail: dust, curved and cream; ions, straight and blue; both away from the light
      // (the tail and the glow fade out before the picture's edge, which cut them off square)
      const along = (u + v) * Math.SQRT1_2, across = (u - v) * Math.SQRT1_2, L = 2.1, fade = smooth(1, 0.8, Math.max(Math.abs(u0), Math.abs(v0)));
      const coma = Math.exp(-Math.max(0, Math.hypot(u, v) - S) * 9) * 0.5 * fade;
      if (along > 0) {
        const f = clamp(1 - along / L), dust = Math.exp(-(((across - along * 0.14) / (0.36 * f + 0.05)) ** 2)) * Math.pow(f, 0.9) * 0.8 * smooth(0, 0.3, along);
        const ion = Math.exp(-(((across + along * 0.08) / (0.12 * f + 0.03)) ** 2)) * Math.pow(f, 0.7) * smooth(0, 0.3, along);
        const ta = clamp((dust + ion) * fade + coma), tc = mixc(mixc([1, 0.92, 0.74], [0.45, 0.78, 1], ion / (ion + dust + 1e-6)), [0.9, 0.97, 1], coma / (ta + 1e-6) * 0.6);
        if (ta > 0.01) behind.set([...tc, ta], k * 4);
      } else if (coma > 0.01) behind.set([0.85, 0.95, 1, coma], k * 4);
    }
    if (nr) {                                                    // the ring, in front of the globe or past it
      const z = -(nr[0] * u + nr[1] * v) / nr[2], rho = Math.hypot(u, v, z) / S;
      if (rho > sp.ring.r1 && rho < sp.ring.r2 && (d > 1 || z > Math.sqrt(Math.max(0, 1 - d * d)) * S)) {
        const [rr, rg, rb, ra] = ringAt(i, rho, sp.ring.r1, sp.ring.r2, null);
        // the globe's shadow, and the ring's own side to the light
        const P = [u, v, z], b = dot(P, LIGHT), cc = dot(P, P) - S * S, disc = b * b - cc;
        const shade = (disc > 0 && b < 0 && cc > 0) ? 0.22 : 1, side = 0.55 + 0.45 * Math.abs(dot(nr, LIGHT)) ** 0.5;
        const kk = ra * smooth(0, 0.03, Math.min(rho - sp.ring.r1, sp.ring.r2 - rho) / (sp.ring.r2 - sp.ring.r1));
        front.set([rr * side * shade + 0.04, rg * side * shade + 0.05, rb * side * shade + 0.08, kk], k * 4);
      }
    }
  }
  return { i, n, t: grid.t, ch: grid.ch, edgeA, lon0, lat, lit, shine, add, behind, front };
}
/** The arrays' buffers, to hand over from a worker rather than copy. */
export const buffersOf = d => [d.t, d.edgeA, d.lon0, d.lat, d.lit, d.shine, d.add, d.behind, d.front].map(a => a.buffer);
/** Body i's painter from its arrays: `paint(rot, px?)` gives the RGBA picture with its surface turned `rot` radians. */
export function painterOf({ i, n, t, ch, edgeA, lon0, lat, lit, shine, add, behind, front }) {
  const sp = SPECS[i], grid = { t, ch }, N2 = n * n, tex = new Float32Array(7);
  function paint(rot = 0.5, px = new Uint8ClampedArray(N2 * 4)) {
    for (let k = 0; k < N2; k++) {
      let r = 0, g = 0, b = 0, a = edgeA[k];
      if (a > 0) {
        sample(grid, lon0[k] + rot, lat[k], tex);
        if (sp.sun) {
          const gran = tex[0], limb = lit[k * 3], core = lit[k * 3 + 1], hl = shine[k];
          let c = mixc([1, 0.62, 0.14], [1, 0.86, 0.34], gran * 0.8 + 0.2);
          c = mixc(c, [1, 0.97, 0.78], core * 0.65);
          r = c[0] * limb * 1.08 + hl; g = c[1] * limb * 1.04 + hl; b = c[2] * limb + hl;
        } else {
          const sh = shine[k] * tex[3];
          r = tex[0] * lit[k * 3] + sh + tex[4] + add[k * 3];
          g = tex[1] * lit[k * 3 + 1] + sh * 0.98 + tex[5] + add[k * 3 + 1];
          b = tex[2] * lit[k * 3 + 2] + sh * 0.94 + tex[6] + add[k * 3 + 2];
        }
      }
      const ba = behind[k * 4 + 3];
      if (ba > 0) {                                              // the corona or the tail, behind the globe
        const br = behind[k * 4], bg = behind[k * 4 + 1], bb = behind[k * 4 + 2];
        if (a > 0) { r = br + (r - br) * a; g = bg + (g - bg) * a; b = bb + (b - bb) * a; } else { r = br; g = bg; b = bb; }
        a = sp.sun ? Math.max(a, ba) : a + (1 - a) * ba;
      }
      const fa = front[k * 4 + 3];
      if (fa > 0) {                                              // the ring in front
        const fr = front[k * 4], fg = front[k * 4 + 1], fb = front[k * 4 + 2];
        if (a > 0) { r += (fr - r) * fa; g += (fg - g) * fa; b += (fb - b) * fa; } else { r = fr; g = fg; b = fb; }
        a = a + (1 - a) * fa;
      }
      const o = k * 4;
      px[o] = clamp(r) * 255; px[o + 1] = clamp(g) * 255; px[o + 2] = clamp(b) * 255; px[o + 3] = clamp(a) * 255;
    }
    return px;
  }
  return { n, paint };
}

/** Body i made ready to turn in an n by n picture. */
export const prepareBody = (i, n) => painterOf(prepareData(i, n));
/** Body i drawn into an n by n RGBA picture, its surface turned `rot` radians about its axis. */
export const renderBody = (i, n, rot = 0.5) => prepareBody(i, n).paint(rot);

// ---------- on the page ----------
// Every body on the board turns (its own speed; Venus the other way, as it does), and every peg of a body shows the same picture,
// so a frame paints each body once and copies it to its pegs' canvases. The arrays are made in a worker, one body after another;
// until a body's are there its pegs keep their flat drawing. Battery, as Asterism: frames only while the page is in use, for
// twenty seconds after the last touch or key or new peg, fifteen a second, none while paused or hidden; then the last one stands.
// Reduced motion: each peg is drawn once and stays still.
const FRAME = 96;                                                // pixels to a body's picture: a peg is at most 48 CSS pixels
const TURN = [24, 40, 14, 30, 18, 12, 28, -50];                  // seconds a turn, by colour (Venus turns backwards)
export function spinBodies({ paused = () => false } = {}) {
  const painters = [], pictures = [], pegs = new Set(), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let clock = 0, last = 0, poked = performance.now(), running = false;
  const ready = d => {
    const p = painterOf(d), cv = document.createElement("canvas");
    cv.width = cv.height = FRAME;
    painters[d.i] = p; pictures[d.i] = { cv, ctx: cv.getContext("2d"), img: new ImageData(FRAME, FRAME) };
    document.documentElement.classList.add(`bu-spin${d.i}`);
    paintBody(d.i); for (const g of pegs) if (g.sym === d.i) copy(g);
  };
  const rotOf = i => 0.5 + (clock / TURN[i]) * TAU;
  function paintBody(i) { const q = pictures[i]; painters[i].paint(rotOf(i), q.img.data); q.ctx.putImageData(q.img, 0, 0); }
  function copy(g) { const q = pictures[g.sym]; if (!q) return; g.ctx.clearRect(0, 0, FRAME, FRAME); g.ctx.drawImage(q.cv, 0, 0); }
  function frame(now) {
    running = false;
    if (still || paused() || document.hidden || now - poked > 20000) return;
    running = true; requestAnimationFrame(frame);
    if (now - last < 66) return;
    clock += Math.min(0.2, (now - last) / 1000); last = now;
    const shown = new Set();
    for (const g of pegs) { if (g.cv.isConnected) { g.seen = true; shown.add(g.sym); } else if (g.seen) pegs.delete(g); }
    for (const i of shown) if (painters[i]) paintBody(i);
    for (const g of pegs) if (g.seen && painters[g.sym]) copy(g);
  }
  const poke = () => { poked = performance.now(); if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, poke, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poke(); });
  // the arrays: from a worker, or here between frames where a module worker cannot be had
  let next = 0;
  const here = () => { if (next < SPECS.length) { ready(prepareData(next++, FRAME)); setTimeout(here, 40); } };
  try {
    const worker = new Worker(new URL("./bulls-lit-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = e => { ready(e.data); if (e.data.i === SPECS.length - 1) worker.terminate(); };
    worker.onerror = () => { worker.terminate(); next = painters.filter(Boolean).length; here(); };
    worker.postMessage({ n: FRAME, count: SPECS.length });
  } catch { setTimeout(here, 0); }
  poke();
  return {
    /** A canvas for a peg of body `sym`, drawn now if the body is ready. */
    canvasFor(sym) {
      const cv = document.createElement("canvas"), g = { cv, ctx: null, sym, seen: false };
      cv.className = "bu-spin"; cv.width = cv.height = FRAME; cv.setAttribute("aria-hidden", "true");
      g.ctx = cv.getContext("2d"); pegs.add(g); copy(g); poke();
      return cv;
    },
    resume: poke,
  };
}

