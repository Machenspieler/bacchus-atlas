#!/usr/bin/env node
/* ============================================================
   Bacchus's Atlas — check-journey2-build.js
   Runs after scripts/build.js in CI. Fails if dist/ contains development-only
   Journey 2 material (source/reference PDFs, the handoff ZIP, mockup HTML,
   review and implementation evidence) or if a Journey 2 runtime resource is
   missing. The exclusion list is scripts/build.js's own isExcluded(); this
   check additionally verifies the output tree itself, so a second copy route
   that bypassed build.js would still be caught.

   The guard is scoped to Journey development inputs. It does NOT ban PDF/ZIP
   files as a class: an unrelated public document that the build deliberately
   keeps (e.g. docs/public-guide.pdf) is allowed.
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const { isExcluded, isPublished, normalizeRelPath } = require('./build.js');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const RUNTIME = [
  'js/journey2-geometry.js', 'js/journey2-model.js', 'js/journey2-store.js', 'js/journey2-biome-tint.js', 'js/journey2-projection.js', 'js/journey2-print.js', 'js/journey2-share.js', 'js/journey2-locate.js', 'js/journey2-nav.js','js/journey2-shadow-marks.js', 'js/journey2-route.js', 'js/journey2-env-deal.js', 'js/journey2-encounter-roll.js', 'js/journey2-ruin-fx.js', 'js/journey2-shadowblight-fx.js', 'js/journey2-view.js', 'css/journey2.css',
  'data/journey2/map-template.json', 'data/journey2/map-anchors.json', 'data/journey2/symbols.json',
  'img/journey2/valloren-world.webp', 'img/journey2/valloren-world-light.webp', 'img/journey2/void-nebula.webp', 'img/journey2/legend-shadowblight.webp',
];

/* The full set of Journey runtime files dist/ must hold, derived from the source tree rather than a hand
 * list: every published file under img/journey2/ and data/journey2/, every js/journey2-*.js, css/journey2.css,
 * plus every complete literal img/journey2/... or data/journey2/... path named in index.html, js/, css/ or
 * data/journey2/*.json (so a referenced file missing from the sources fails too). RUNTIME stays as a floor. */
const JOURNEY_DIRS = ['img/journey2', 'data/journey2'];
const REF_RE = /\b(?:img|data)\/journey2\/[A-Za-z0-9_\/.-]+\.(?:png|webp|avif|jpe?g|svg|json)\b/g;
function walkFiles(dir, base) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p, base));
    else out.push(normalizeRelPath(path.relative(base, p)));
  }
  return out;
}
function referencedJourneyPaths(text) {
  return [...new Set(String(text).match(REF_RE) || [])];
}
function requiredJourneyRuntimeFiles(root) {
  const req = new Set(RUNTIME);
  for (const d of JOURNEY_DIRS) for (const f of walkFiles(path.join(root, d), root)) if (isPublished(f)) req.add(f);
  const sources = ['index.html'];
  for (const d of ['js', 'css']) for (const f of walkFiles(path.join(root, d), root)) if (/\.(js|css)$/.test(f)) sources.push(f);
  for (const f of walkFiles(path.join(root, 'data/journey2'), root)) if (/\.json$/.test(f)) sources.push(f);
  for (const f of sources) {
    if (/^js\/journey2-[^/]+\.js$/.test(f) || f === 'css/journey2.css') req.add(f);
    const full = path.join(root, f);
    if (fs.existsSync(full)) for (const ref of referencedJourneyPaths(fs.readFileSync(full, 'utf8'))) req.add(ref);
  }
  return [...req].sort();
}

/* Known Journey 2 source / reference / mockup files, matched by basename wherever they appear in dist/
 * (a second copy route could drop them outside docs/journey2-*). Provenance: the Task 01 handoff package. */
const KNOWN_SOURCE_BASENAMES = new Set([
  'journey-rules-reference.pdf', 'original-map-pages-07-08.pdf', 'approved-ui.html', 'approved-ui.png',
  'asset-index.html', 'asset-index.png', 'book-printed-page-170.png', 'book-region-placement-example.png',
  'book-using-hex-symbols.png', 'shadowblight-hex-example.png', 'journey2-print-proof.pdf', 'journey2-print-proof-nobg.pdf',
]);

/* Files (relative, any separator) that are Journey development material and must not be in dist/. Pure. */
function findForbiddenJourneyFiles(files) {
  const bad = [];
  for (const raw of files) {
    const f = normalizeRelPath(raw);
    const base = f.slice(f.lastIndexOf('/') + 1).toLowerCase();
    if (isExcluded(f)) bad.push({ file: f, reason: 'excluded development path' });
    else if (KNOWN_SOURCE_BASENAMES.has(base)) bad.push({ file: f, reason: 'known Journey source/reference file' });
    else if (/^docs\//.test(f) && /journey2/i.test(f) && /\.(pdf|zip|html)$/i.test(f)) bad.push({ file: f, reason: 'Journey 2 PDF/ZIP/HTML under docs/' });
  }
  return bad;
}

function listFiles(dir) {
  const all = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else all.push(normalizeRelPath(path.relative(dir, p))); } })(dir);
  return all;
}

function run(dist, argv, root = ROOT) {
  let failed = false;
  const results = [];
  const fail = m => { console.error('FAIL: ' + m); results.push({ ok: false, msg: m }); failed = true; };
  const pass = m => { console.log('PASS: ' + m); results.push({ ok: true, msg: m }); };

  if (!fs.existsSync(dist)) { console.error('dist/ does not exist — run scripts/build.js first.'); return 1; }
  const required = requiredJourneyRuntimeFiles(root);
  const missing = required.filter(f => !fs.existsSync(path.join(dist, f)));
  missing.length
    ? missing.forEach(f => fail('dist/' + f + ' is a Journey 2 runtime resource but is missing'))
    : pass('all ' + required.length + ' Journey 2 runtime files present (img/journey2/, data/journey2/, js/journey2-*, css/journey2.css and every literal reference)');

  const all = listFiles(dist);
  const leaked = findForbiddenJourneyFiles(all);
  leaked.length
    ? fail('Journey development material reached dist/: ' + leaked.slice(0, 10).map(l => l.file + ' (' + l.reason + ')').join(', ') + (leaked.length > 10 ? ' (+' + (leaked.length - 10) + ' more)' : ''))
    : pass('no Journey development material in dist/ (' + all.length + ' files scanned)');

  if (argv.includes('--json')) console.log(JSON.stringify({ ok: !failed, results }, null, 1));
  if (failed) { console.error('\nJourney 2 build check FAILED.'); return 1; }
  console.log('\nJourney 2 build check passed.');
  return 0;
}

if (require.main === module) process.exit(run(DIST, process.argv));

module.exports = { findForbiddenJourneyFiles, listFiles, run, requiredJourneyRuntimeFiles, referencedJourneyPaths, RUNTIME, KNOWN_SOURCE_BASENAMES };
