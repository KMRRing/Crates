// Lading's map: the world on the Equal Earth projection (an atlas's rounded world, areas true, Šavrič, Patterson and Jenny
// 2018), drawn once into paths in the projection's own units and laid down at any zoom by the canvas's transform. Korbi,
// 25 Dec 2026: "The map needs to be much prettier maybe arrows need to start at capitals". The traders are shaded by share
// in two ramps (exporters warm, importers blue), the biggest shipments are curved arrows from capital to capital that draw
// themselves in, each end a pin with the country's flag, and a tap on a trader names it with its shares. The land is
// Chart's (world.js, chart-islands.js, chart-countries.js: Natural Earth, public domain); the capitals are lading-places.js.
// No page here: lading.js owns the canvas, the touches and when to draw.
import { LAND, BORDERS } from "./world.js";
import { ISLANDS } from "./chart-islands.js";
import { COUNTRIES } from "./chart-countries.js";
import { CAPITALS, HUB_FLAGS } from "./lading-places.js";

const RAD = Math.PI / 180, A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
/** A place on the Equal Earth plane: [x, y], x east, y down, the world about ±2.71 by ±1.32. */
export function project(lon, lat) {
  const l = lon * RAD, t = Math.asin(M * Math.sin(Math.max(-90, Math.min(90, lat)) * RAD)), t2 = t * t, t6 = t2 * t2 * t2;
  return [l * Math.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), -t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}
const [XMAX] = project(180, 0), [, YMAX] = project(0, -90);
export const WORLD = { w: 2 * XMAX, h: 2 * YMAX };

// ---------- the world, once, in the plane's units ----------
const trace = (p, ring, close = true) => { ring.forEach(([lon, lat], i) => { const [x, y] = project(lon, lat); if (i) p.lineTo(x, y); else p.moveTo(x, y); }); if (close) p.closePath(); };
let shapes = null;
function world() {
  if (shapes) return shapes;
  const sphere = new Path2D(), land = new Path2D(), borders = new Path2D(), grid = new Path2D();
  const edge = [];
  for (let lat = -90; lat <= 90; lat += 2) edge.push([180, lat]);
  for (let lat = 90; lat >= -90; lat -= 2) edge.push([-180, lat]);
  trace(sphere, edge);
  for (const poly of LAND) for (const ring of poly) trace(land, ring);
  for (const poly of ISLANDS) trace(land, poly[0]);
  for (const line of BORDERS) trace(borders, line, false);
  for (let lon = -150; lon <= 150; lon += 30) { const pts = []; for (let lat = -88; lat <= 88; lat += 4) pts.push([lon, lat]); trace(grid, pts, false); }
  for (let lat = -60; lat <= 60; lat += 30) { const pts = []; for (let lon = -180; lon <= 180; lon += 5) pts.push([lon, lat]); trace(grid, pts, false); }
  shapes = { sphere, land, borders, grid };
  return shapes;
}
const OUTLINES = new Map(COUNTRIES.map(c => [c.name, c]));
const countryPaths = new Map();
function countryPath(name) {
  if (countryPaths.has(name)) return countryPaths.get(name);
  const c = OUTLINES.get(name);
  let p = null;
  if (c?.rings?.length) { p = new Path2D(); for (const ring of c.rings) trace(p, ring); }
  countryPaths.set(name, p);
  return p;
}
/** Where a trader's pins and arrows go: its capital, else the middle of its outline. */
export function placeOf(name) {
  const cap = CAPITALS[name], c = OUTLINES.get(name);
  if (cap) return { name, city: cap[0], lon: cap[1], lat: cap[2], flag: c?.flag || HUB_FLAGS[name] || "", outline: !!c };
  return c ? { name, city: null, lon: c.lon, lat: c.lat, flag: c.flag || "", outline: true } : null;
}

// ---------- the camera: { cx, cy } the plane's point at the canvas's middle, z the zoom (1: the whole world fits) ----------
export const Z_MAX = 14;
const fitScale = (w, h) => Math.min((w - 12) / WORLD.w, (h - 12) / WORLD.h);
export const wholeWorld = () => ({ cx: 0, cy: 0.06, z: 1 });
/** Where a good's map opens: on the whole world, or closer in on a good whose top shipments and main traders (a twentieth of
 *  the trade or more) all lie in one part of it (durians: South-East Asia and China), never more than Z_FRAME times. */
export const Z_FRAME = 3.2;
export function framing(g, w, h) {
  const names = new Set([...g.flows.slice(0, 3).flatMap(([a, b]) => [a, b]), ...[...g.ex, ...g.im].filter(([, s]) => s >= 5).map(([n]) => n)]);
  const pts = [...names].map(placeOf).filter(Boolean).map(p => project(p.lon, p.lat));
  if (!pts.length) return clampCam(wholeWorld(), w, h);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), pad = 0.32;
  const bw = Math.max(...xs) - Math.min(...xs) + 2 * pad, bh = Math.max(...ys) - Math.min(...ys) + 2 * pad;
  const z = Math.max(1, Math.min(Z_FRAME, Math.min(WORLD.w / bw, WORLD.h / bh)));
  if (z < 1.8) return clampCam(wholeWorld(), w, h);             // spread over much of the world: all of it
  return clampCam({ cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, z }, w, h);
}
/** The camera kept on the world: no further out than all of it, no further in than Z_MAX, never panned off its edge. */
export function clampCam(cam, w, h) {
  const z = Math.max(1, Math.min(Z_MAX, cam.z)), s = fitScale(w, h) * z;
  const room = (span, view) => Math.max(0, (span - view / s) / 2);
  const rx = room(WORLD.w, w), ry = room(WORLD.h, h);
  return { cx: Math.max(-rx, Math.min(rx, cam.cx)), cy: Math.max(-ry, Math.min(ry, cam.cy)), z };
}
/** Screen <-> plane for a camera on a w × h canvas. */
export function screen(cam, w, h) {
  const s = fitScale(w, h) * cam.z, ox = w / 2 - cam.cx * s, oy = h / 2 - cam.cy * s;
  return { s, ox, oy, toXY: (lon, lat) => { const [x, y] = project(lon, lat); return [ox + x * s, oy + y * s]; }, toPlane: (x, y) => [(x - ox) / s, (y - oy) / s] };
}
/** The camera after a pan of (dx, dy) pixels. */
export const panned = (cam, dx, dy, w, h) => { const s = fitScale(w, h) * cam.z; return clampCam({ ...cam, cx: cam.cx - dx / s, cy: cam.cy - dy / s }, w, h); };
/** The camera zoomed by `factor` about a screen point, which stays where it is. */
export function zoomed(cam, factor, [px, py], w, h) {
  const before = screen(cam, w, h).toPlane(px, py), next = clampCam({ ...cam, z: cam.z * factor }, w, h), after = screen(next, w, h).toPlane(px, py);
  return clampCam({ ...next, cx: next.cx + before[0] - after[0], cy: next.cy + before[1] - after[1] }, w, h);
}

// ---------- colours ----------
// two ramps, light to deep, one step a fifth of the top share's root: exporters amber to rust, importers ice to navy
const RAMPS = { ex: ["#F6D8AC", "#F1B672", "#E78F4A", "#D6662F", "#B44A22"], im: ["#D3E4F1", "#A6C8E3", "#72A2CE", "#4379AF", "#285B8E"] };
export const rampOf = (side, t) => RAMPS[side][Math.min(4, Math.max(0, Math.floor(t * 5 - 1e-9)))];
export const RAMP_TOP = { ex: RAMPS.ex[3], im: RAMPS.im[3] };
/** Who is shaded how: the eight top exporters and importers, each by its share against the biggest; a country in both lists
 *  takes the side it has more of, and keeps both shares for its label. */
export function rolesOf(g) {
  const out = new Map(), top = Math.max(g.ex[0]?.[1] || 1, g.im[0]?.[1] || 1);
  const put = (list, side) => list.forEach(([name, share]) => {
    const was = out.get(name) || { shares: {} };
    was.shares[side] = share;
    if (!was.side || was.shares[was.side] < share) Object.assign(was, { side, t: Math.sqrt(share / top) });
    out.set(name, was);
  });
  put(g.im, "im"); put(g.ex, "ex");
  return out;
}

// ---------- the arrows: a curve from the exporter's capital to the importer's, bowed north, the short way round ----------
function bezierAt([a, c, b], t) {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}
/** The first part (0..t) of a quadratic curve, as a curve. */
function cut([a, c, b], t) {
  const ac = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], cb = [c[0] + (b[0] - c[0]) * t, c[1] + (b[1] - c[1]) * t];
  return [a, ac, [ac[0] + (cb[0] - ac[0]) * t, ac[1] + (cb[1] - ac[1]) * t]];
}
const bow = (a, b, k = 0.22) => {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
  let nx = -dy, ny = dx;
  if (ny > 0) { nx = -nx; ny = -ny; }                      // bowed up the map (north), whichever way it runs
  return [mx + nx * k, my + ny * k];
};
/** An arrow's curves in screen space: one, or two where the short way crosses the date line (out of one side, in at the other). */
export function arrowCurves(from, to, view) {
  const dLon = to.lon - from.lon;
  if (Math.abs(dLon) <= 180) { const a = view.toXY(from.lon, from.lat), b = view.toXY(to.lon, to.lat); return [[a, bow(a, b), b]]; }
  const side = dLon > 0 ? -180 : 180, run = 360 - Math.abs(dLon), f = (Math.abs(side - from.lon)) / run;
  const lat = from.lat + (to.lat - from.lat) * f;
  const a = view.toXY(from.lon, from.lat), e1 = view.toXY(side, lat), e2 = view.toXY(-side, lat), b = view.toXY(to.lon, to.lat);
  return [[a, bow(a, e1, 0.12), e1], [e2, bow(e2, b, 0.12), b]];
}

// ---------- drawing ----------
/**
 * Draws the map into a w × h context. g: the good (kb/trade.js) or null; arrows: how far each of the top shipments has drawn
 * itself in (0..1 each); tapped: { name, at: [x, y] } for the label of a trader tapped, or null; css(name): a colour of the page.
 */
export function draw(ctx, w, h, cam, { g = null, arrows = [], tapped = null, css }) {
  const v = screen(cam, w, h), { sphere, land, borders, grid } = world();
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  const dpr = ctx.getTransform().a;                            // the caller's device pixel ratio
  ctx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * v.ox, dpr * v.oy);
  const px = n => n / v.s;                                     // a width in screen pixels, in the plane's units
  // the sea: the world's rounded outline, shadowed onto the card, lighter at its heart
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, .22)"; ctx.shadowBlur = 10 * dpr; ctx.shadowOffsetY = 3 * dpr;
  ctx.fillStyle = css("--ch-sea"); ctx.fill(sphere);
  ctx.restore();
  const glow = ctx.createRadialGradient(0, -0.2, 0.2, 0, 0, WORLD.w / 2);
  glow.addColorStop(0, "rgba(255, 255, 255, .22)"); glow.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = glow; ctx.fill(sphere);
  ctx.save(); ctx.clip(sphere);
  ctx.strokeStyle = css("--ch-grid"); ctx.lineWidth = px(0.8); ctx.stroke(grid);
  ctx.fillStyle = css("--ch-land"); ctx.fill(land, "evenodd");
  const roles = g ? rolesOf(g) : new Map();
  for (const [name, r] of roles) { const p = countryPath(name); if (p) { ctx.fillStyle = rampOf(r.side, r.t); ctx.fill(p, "evenodd"); } }
  ctx.lineJoin = "round";
  ctx.strokeStyle = css("--ch-border"); ctx.globalAlpha = 0.55; ctx.lineWidth = px(0.6); ctx.stroke(borders); ctx.globalAlpha = 1;
  ctx.strokeStyle = css("--ch-coast"); ctx.lineWidth = px(0.8); ctx.stroke(land);
  ctx.restore();
  ctx.strokeStyle = css("--ch-coast"); ctx.lineWidth = px(1.2); ctx.stroke(sphere);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!g) { ctx.restore(); return; }
  // the hubs with no outline (Hong Kong, Singapore): a dot in their shade
  for (const [name, r] of roles) {
    const p = placeOf(name);
    if (!p || p.outline) continue;
    const [x, y] = v.toXY(p.lon, p.lat);
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 2 * Math.PI); ctx.fillStyle = rampOf(r.side, Math.max(r.t, 0.45)); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = css("--sheet"); ctx.stroke();
  }
  // the shipments, thickest the biggest, each from the exporter's shade to the importer's
  const flows = g.flows.slice(0, arrows.length), top = flows[0]?.[2] || 1, pins = new Map();
  const pin = Math.max(5.5, Math.min(10, WORLD.w * v.s / 46));     // a pin's radius: smaller on a phone's world, never a dot
  flows.forEach(([from, to, value], i) => {
    const a = placeOf(from), b = placeOf(to), t = arrows[i] ?? 1;
    if (!a || !b || t <= 0) return;
    const curves = arrowCurves(a, b, v), width = (1.6 + 4 * Math.sqrt(value / top)) * pin / 9;
    const lens = curves.map(([p, , q]) => Math.hypot(q[0] - p[0], q[1] - p[1])), total = lens.reduce((s, l) => s + l, 0) || 1;
    let left = t * total;
    const start = v.toXY(a.lon, a.lat), end = v.toXY(b.lon, b.lat);
    const grad = ctx.createLinearGradient(start[0], start[1], end[0], end[1]);
    grad.addColorStop(0, RAMP_TOP.ex); grad.addColorStop(1, RAMP_TOP.im);
    let tip = null;
    for (const [k, c] of curves.entries()) {
      if (left <= 0) break;
      const part = Math.min(1, left / lens[k]), shown = part < 1 ? cut(c, part) : c;
      left -= lens[k];
      const path = new Path2D(); path.moveTo(...shown[0]); path.quadraticCurveTo(...shown[1], ...shown[2]);
      ctx.lineCap = "round";
      ctx.strokeStyle = css("--sheet"); ctx.globalAlpha = 0.85; ctx.lineWidth = width + 3; ctx.stroke(path); ctx.globalAlpha = 1;
      ctx.strokeStyle = curves.length > 1 ? (k ? RAMP_TOP.im : RAMP_TOP.ex) : grad; ctx.lineWidth = width; ctx.stroke(path);
      tip = { at: shown[2], from: bezierAt(shown, 0.92) };
    }
    if (t >= 1 && tip) {                                    // the head, once the arrow is all there, stopping short of the pin
      const ang = Math.atan2(tip.at[1] - tip.from[1], tip.at[0] - tip.from[0]), L = pin * 0.6 + width * 1.3, back = pin + 1;
      const [hx, hy] = [tip.at[0] - back * Math.cos(ang), tip.at[1] - back * Math.sin(ang)];
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.lineTo(hx - L * Math.cos(ang - 0.5), hy - L * Math.sin(ang - 0.5)); ctx.lineTo(hx - L * Math.cos(ang + 0.5), hy - L * Math.sin(ang + 0.5)); ctx.closePath();
      ctx.fillStyle = RAMP_TOP.im; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = css("--sheet"); ctx.stroke();
    }
    pins.set(from, a); if (t >= 1) pins.set(to, b);
  });
  // a pin at each end: the flag on a white disc, ringed in its side's colour
  for (const [name, p] of pins) {
    const [x, y] = v.toXY(p.lon, p.lat), side = roles.get(name)?.side || "ex";
    ctx.beginPath(); ctx.arc(x, y, pin, 0, 2 * Math.PI); ctx.fillStyle = "#FFFFFF"; ctx.fill();
    ctx.lineWidth = Math.max(1.5, pin / 4); ctx.strokeStyle = RAMP_TOP[side]; ctx.stroke();
    ctx.font = `${Math.round(pin * 1.25)}px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#1C2A34"; ctx.fillText(p.flag || "•", x, y + 0.5);
  }
  if (tapped) label(ctx, tapped, roles, w, h, css);
  ctx.restore();
}
/** A tapped trader's label: its flag and name, and its share each way, in a chip above the finger, kept on the canvas. */
function label(ctx, { name, at: [x, y] }, roles, w, h, css) {
  const r = roles.get(name), p = placeOf(name);
  const shares = [r?.shares.ex != null && `exports ${r.shares.ex}%`, r?.shares.im != null && `imports ${r.shares.im}%`].filter(Boolean).join(" · ");
  const top = `${p?.flag ? `${p.flag} ` : ""}${name}`, text = shares || "not among the top traders";
  ctx.font = "700 12px Archivo, Arial, sans-serif"; const w1 = ctx.measureText(top).width;
  ctx.font = "500 11px Archivo, Arial, sans-serif"; const w2 = ctx.measureText(text).width;
  const bw = Math.max(w1, w2) + 16, bh = 38, bx = Math.max(4, Math.min(w - bw - 4, x - bw / 2)), by = Math.max(4, y - bh - 14);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, .25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.fillStyle = css("--sheet"); ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 4); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = r ? RAMP_TOP[r.side] : css("--tile-edge"); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 4); ctx.stroke();
  ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = css("--ink");
  ctx.font = "700 12px Archivo, Arial, sans-serif"; ctx.fillText(top, bx + 8, by + 12);
  ctx.fillStyle = css("--ink-soft"); ctx.font = "500 11px Archivo, Arial, sans-serif"; ctx.fillText(text, bx + 8, by + 27);
}
/** The trader under a tap at (x, y): a shaded country whose outline holds it, or a hub or a pin within a finger's width. */
export function traderAt(ctx, w, h, cam, g, x, y) {
  if (!g) return null;
  const v = screen(cam, w, h), roles = rolesOf(g), names = [...roles.keys(), ...g.flows.slice(0, 3).flatMap(([a, b]) => [a, b])];
  let best = null, bestD = 16;
  for (const name of new Set(names)) {
    const p = placeOf(name);
    if (!p) continue;
    const [px, py] = v.toXY(p.lon, p.lat), d = Math.hypot(px - x, py - y);
    if (d < bestD) { best = name; bestD = d; }
  }
  if (best) return best;
  const [qx, qy] = v.toPlane(x, y);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const hit = [...roles.keys()].find(name => { const p = countryPath(name); return p && ctx.isPointInPath(p, qx, qy, "evenodd"); });
  ctx.restore();
  if (hit) return hit;
  const c = COUNTRIES.find(c => { const p = countryPath(c.name); if (!p) return false; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const ok = ctx.isPointInPath(p, qx, qy, "evenodd"); ctx.restore(); return ok; });
  return c?.name ?? null;
}
