#!/usr/bin/env node
/* ============================================================
   Bacchus's Atlas — scripts/trace-soundboard-icon.js
   Dev-only, offline. Traces a soundboard icon's source artwork
   (img/soundboard-icons-source/<name>.svg, on the 24px grid, with a
   `silhouette` layer and `linework` / `linework-solid` layers) into the
   two evenodd polygon paths that traced() in js/soundboard-icons.js takes,
   and prints them as JSON. White is ink and black erases; layers must not
   nest <g> elements (put transforms on the shapes). Paste the pair into ICONS; never edit the
   numbers by hand — change the source SVG and trace again.

     node scripts/trace-soundboard-icon.js img/soundboard-icons-source/owl.svg

   Each layer is rasterised (sharp) at 40 px per grid unit, thresholded,
   followed along the pixel cracks into closed loops (outer edges and holes
   alike — evenodd keeps the counters open) and simplified with
   Douglas-Peucker. Requires the dev dependency `sharp`; nothing here is
   copied to dist/.
   ============================================================ */
'use strict';

const fs = require('fs');
const sharp = require('sharp');

const SCALE = 40;           // px per grid unit
const SIZE = 24 * SCALE;
const TOLERANCE = 1.1;      // Douglas-Peucker tolerance, px

function layers(svg, ids) {
  const head = svg.match(/<svg[^>]*>/)[0];
  const body = ids.map(id => {
    const m = svg.match(new RegExp('<g id="' + id + '"[\\s\\S]*?</g>'));
    if (!m) { if (id === 'linework-solid') return ''; throw new Error('missing layer ' + id); }
    return m[0];
  }).join('');
  return head.replace(/<svg/, '<svg width="' + SIZE + '" height="' + SIZE + '"') + body + '</svg>';
}

async function mask(svgText) {
  const { data, info } = await sharp(Buffer.from(svgText)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = new Uint8Array(info.width * info.height);
  // ink = opaque AND light: white draws, black painted over it erases (so a
  // shape can be outlined by a wide white stroke under a narrower black one)
  for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3] >= 128 && data[i * 4] >= 128 ? 1 : 0;
  return { m, w: info.width, h: info.height };
}

/* Directed crack edges with the inside on the right (y down); chained into
 * loops. At a saddle vertex the walk turns right, so diagonal pixels stay
 * separate shapes. */
function trace({ m, w, h }) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0);
  const out = new Map(); // vertex key -> array of [dx, dy]
  const add = (x, y, dx, dy) => {
    const k = y * (w + 1) + x;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push([dx, dy]);
  };
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      // horizontal crack between (x, y-1) above and (x, y) below
      if (x < w) {
        const a = at(x, y - 1), b = at(x, y);
        if (a && !b) add(x + 1, y, -1, 0);
        else if (!a && b) add(x, y, 1, 0);
      }
      // vertical crack between (x-1, y) left and (x, y) right
      if (y < h) {
        const l = at(x - 1, y), r = at(x, y);
        if (l && !r) add(x, y, 0, 1);
        else if (!l && r) add(x, y + 1, 0, -1);
      }
    }
  }
  const loops = [];
  for (const [startKey] of out) {
    while (out.has(startKey) && out.get(startKey).length) {
      let x = startKey % (w + 1), y = Math.floor(startKey / (w + 1));
      const pts = [[x, y]];
      let prev = null;
      for (;;) {
        const k = y * (w + 1) + x;
        const list = out.get(k);
        if (!list || !list.length) break;
        let idx = 0;
        if (list.length > 1 && prev) {
          // prefer the right turn: (dx, dy) -> (-dy, dx)
          const right = list.findIndex(d => d[0] === -prev[1] && d[1] === prev[0]);
          if (right >= 0) idx = right;
        }
        const d = list.splice(idx, 1)[0];
        if (!list.length) out.delete(k);
        x += d[0]; y += d[1];
        prev = d;
        if (y * (w + 1) + x === startKey) break; // closed; any edges left here start another loop
        pts.push([x, y]);
      }
      if (pts.length > 3) loops.push(pts);
    }
  }
  return loops;
}

function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  const len = Math.hypot(bx - ax, by - ay) || 1;
  let best = -1, bi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
    if (d > best) { best = d; bi = i; }
  }
  if (best <= tol) return [pts[0], pts[pts.length - 1]];
  return dp(pts.slice(0, bi + 1), tol).slice(0, -1).concat(dp(pts.slice(bi), tol));
}

function simplifyLoop(pts) {
  // split the closed loop at its two farthest-apart points, simplify each half
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > fd) { fd = d; far = i; }
  }
  const a = dp(pts.slice(0, far + 1), TOLERANCE);
  const b = dp(pts.slice(far).concat([pts[0]]), TOLERANCE);
  return a.slice(0, -1).concat(b.slice(0, -1));
}

const num = v => String(Math.round((v / SCALE) * 100) / 100);

function toPath(loops) {
  return loops
    .map(simplifyLoop)
    .filter(l => l.length >= 3)
    .map(l => 'M' + l.map(p => num(p[0]) + ' ' + num(p[1])).join('L') + 'Z')
    .join('');
}

async function main() {
  const file = process.argv[2];
  if (!file) { console.error('usage: node scripts/trace-soundboard-icon.js <source.svg>'); process.exit(2); }
  const svg = fs.readFileSync(file, 'utf8');
  const silhouette = toPath(trace(await mask(layers(svg, ['silhouette']))));
  const linework = toPath(trace(await mask(layers(svg, ['linework', 'linework-solid']))));
  process.stdout.write(JSON.stringify({ silhouette, linework }, null, 2) + '\n');
}

main().catch(err => { console.error(err); process.exit(1); });
