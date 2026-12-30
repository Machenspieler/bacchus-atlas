/* ============================================================
   Bacchus's Atlas — tests/trap-drawer.test.js
   The trap drawer's wiring in js/app.js (PD-145). What it looks like is checked in the browser
   (docs/manual-qa.md "Trap drawer").

     node --test tests/trap-drawer.test.js
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const app = read('js/app.js');
const css = read('css/styles.css');
const block = app.slice(app.indexOf('/* ---------------- Trap drawer'), app.indexOf('/* ---------------- Ambience links'));
const i18n = JSON.parse(read('data/i18n.json'));
const traps = JSON.parse(read('data/traps.json')).traps;

test('the trap data is fetched with the first card, never at startup', () => {
  assert.match(block, /'data\/environment-traps\.json', 'data\/traps\.json'/);
  assert.equal(app.split('data/traps.json').length, 2, 'one place fetches it');
  assert.ok(!/traps\.json/.test(read('index.html')));
});

test('an environment with no fitting trap builds nothing', () => {
  assert.match(block, /if \(trap\) buildTrapDrawer\(/);
});

test('the hint is written before it is shown, through SafeStorage, and steps in front of the tier hint', () => {
  assert.match(block, /SafeStorage\.writeRaw\(lsStorage, LS_KEYS\.trapHintSeen, '1'\)\.ok/);
  assert.match(app, /if \(!\(hasTrap && maybeShowTrapHint\(overlay, !!carry\)\)\) maybeShowTierHint\(overlay, !!carry\);/);
});

test('script and stylesheet switch between drawer and sheet at the same width', () => {
  const px = Number(/TRAP_DRAWER_WIDE = '\(min-width: (\d+)px\)'/.exec(block)[1]);
  assert.ok(css.includes(`@media (min-width: ${px}px) { .env-trap-btn { display: none; } }`));
  assert.ok(css.includes(`@media (max-width: ${px - 1}px) { .side-rail { display: none; } }`));
});

test('every label the drawer asks for exists in both languages, feature types included', () => {
  const keys = new Set([...block.matchAll(/\b(?:t|section)\('([a-z_]+)'/g)].map(m => m[1]).filter(k => k !== 'feature_'));
  traps.forEach(t => [...t.features, ...(t.increase_difficulty || [])].forEach(f => f.type && keys.add(`feature_${f.type}`)));
  assert.ok(keys.has('trap_label') && keys.has('feature_on_trigger'));
  ['en', 'ru'].forEach(lang => keys.forEach(k => assert.ok(i18n[lang][k], `${lang}.${k}`)));
});
