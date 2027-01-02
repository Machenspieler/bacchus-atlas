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
  assert.match(block, /if \(trap && !built\.has\(trap\.id\)\) built\.set\(trap\.id, buildTrapDrawer\(/);
});

test('the trap follows the tier the card is read at', () => {
  assert.match(block, /trapDealer\.deal\(state\.traps\.map, state\.traps\.base, env\.id, getTier\(\)\)/);
  assert.match(block, /overlay\._repaintTrap = sync;/);
});

test('the hints are written before they are shown, through SafeStorage, one flag per drawer, and step in front of the tier hint', () => {
  assert.match(block, /SafeStorage\.writeRaw\(lsStorage, LS_KEYS\[hint\.flag\], '1'\)\.ok/);
  assert.match(block, /trap: +\{ flag: 'trapHintSeen'/);
  assert.match(block, /ambience: \{ flag: 'ambienceHintSeen'/);
  assert.match(app, /if \(!maybeShowSideHints\(overlay, !!carry, kinds\)\) maybeShowTierHint\(overlay, !!carry\);/);
});

test('script and stylesheet switch between drawer and sheet at the same width', () => {
  const px = Number(/SIDE_DRAWER_WIDE = '\(min-width: (\d+)px\)'/.exec(block)[1]);
  assert.ok(css.includes(`@media (min-width: ${px}px) { .env-trap-btn { display: none; } }`));
  assert.ok(css.includes(`@media (max-width: ${px - 1}px) { .side-rail { display: none; } }`));
});

test('every label the drawer asks for exists in both languages, feature types included', () => {
  const keys = new Set([...block.matchAll(/\b(?:t|section)\('([a-z_]+)'/g)].map(m => m[1]).filter(k => !k.endsWith('_')));
  traps.forEach(t => keys.add(`trap_type_${t.type}`));
  traps.forEach(t => [...t.features, ...(t.increase_difficulty || [])].forEach(f => f.type && keys.add(`feature_${f.type}`)));
  assert.ok(keys.has('trap_label') && keys.has('feature_on_trigger'));
  ['en', 'ru'].forEach(lang => keys.forEach(k => assert.ok(i18n[lang][k], `${lang}.${k}`)));
});

test('trap damage going up keeps its surplus over the tier instead of multiplying it; everything else reads like an environment', () => {
  const from = app.indexOf('const TIER_TABLE = {');
  const code = app.slice(from, app.indexOf('/** A scaled roll always prints its count', from));
  const { TIER_TABLE, diceAvg, retierDamage, retierTrapDamage } = new Function(`${code}; return { TIER_TABLE, diceAvg, retierDamage, retierTrapDamage };`)();
  const avg = r => diceAvg(r.count, r.sides, r.mod);

  const caveIn = { count: 2, sides: 12, mod: 4 };
  assert.deepEqual(retierTrapDamage(1, 4, caveIn), { count: 5, sides: 12, mod: 5, changed: true });
  assert.deepEqual(retierTrapDamage(1, 1, caveIn), { ...caveIn, changed: false });

  // The book's own ladder (Traps 2.0): a tier 1 hit is 2d10, a tier 2 one 3d10 (Swinging Blades, Dangerous Knowledge) and Pit Trap's
  // printed "Increased Damage" is 3d10 as well. The surplus rule lands on exactly those dice, so no per-trap table is needed.
  const fallIn = { count: 2, sides: 10, mod: 0 };
  assert.deepEqual(retierTrapDamage(1, 2, fallIn), { count: 3, sides: 10, mod: 0, changed: true });
  assert.deepEqual(retierTrapDamage(1, 3, fallIn), { count: 4, sides: 10, mod: 0, changed: true });

  let above = 0;
  traps.forEach(t => [...t.features, ...(t.increase_difficulty || [])].forEach(f => {
    for (const m of f.description.en.matchAll(/(\d*)d(\d+)(?:\+(\d+))?(?=[^.;:]{0,40}damage)/g)) {
      const roll = { count: Number(m[1] || 1), sides: Number(m[2]), mod: Number(m[3] || 0) };
      let last = 0;
      for (const to of [1, 2, 3, 4]) {
        const got = retierTrapDamage(t.tier, to, roll);
        assert.ok(avg(got) > last, `${t.id} ${m[0]} at tier ${to} hits harder than a tier below`);
        last = avg(got);
        if (to > t.tier && avg(roll) > TIER_TABLE[t.tier].band[1]) {
          above++;
          assert.ok(Math.abs(avg(got) - (TIER_TABLE[to].mid + avg(roll) - TIER_TABLE[t.tier].mid)) <= 1, `${t.id} ${m[0]} at tier ${to}`);
        } else {
          assert.deepEqual(got, retierDamage(t.tier, to, roll));
        }
      }
    }
  }));
  assert.ok(above > 10);
});

test('a number with punctuation around it is not read as a change at another tier', () => {
  const re = new RegExp(app.match(/const SHOWN_NUMBER_RE = \/(.+)\/g;/)[1], 'g');
  assert.deepEqual('Countdown (5). It takes 5d20+12'.match(re), ['5', '5d20+12']);
  assert.deepEqual('(5)'.match(re), ['5']);
});

test('the sections keep the order of the stat block', () => {
  const body = block.slice(block.indexOf('function trapBodyHtml'), block.indexOf('function mountTrapDrawer'));
  const at = key => body.indexOf(`'${key}'`);
  const order = ['trap_motives_label', 'trap_trigger_label', 'trap_tells_label', 'trap_features_label', 'trap_harder_label'].map(at);
  assert.ok(order.every(i => i > 0));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});
