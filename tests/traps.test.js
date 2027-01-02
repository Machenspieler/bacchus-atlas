/* ============================================================
   Bacchus's Atlas — tests/traps.test.js
   The trap base, data/traps.json (PD-143, docs/data-contracts/traps.md):
   production data is valid, and validateTraps() catches what it claims to.

     node --test tests/traps.test.js
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { validateTraps } = require('../scripts/validate-data.js');

const read = rel => JSON.parse(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'));
const PRODUCTION = read('data/traps.json');

/** Diagnostics for a deep copy of the production base after `mutate`. */
function check(mutate = () => {}) {
  const data = structuredClone(PRODUCTION);
  mutate(data);
  const diagnostics = [];
  const summary = validateTraps(data, 'data/traps.json', diagnostics);
  return { diagnostics, summary };
}
const trap = (data, id) => data.traps.find(t => t.id === id);
function fails(mutate, re) {
  const { diagnostics } = check(mutate);
  assert.ok(diagnostics.some(d => d.severity === 'error' && re.test(`${d.path} ${d.message}`)), JSON.stringify(diagnostics));
}

test('the production base is clean and complete: 29 traps', () => {
  const { diagnostics, summary } = check();
  assert.deepEqual(diagnostics, []);
  assert.deepEqual(summary, { traps: 29, byTier: { 1: 10, 2: 7, 3: 6, 4: 6 } });
});

test('a duplicate id, an unknown type, trigger kind or feature type fails', () => {
  fails(d => { d.traps[1].id = d.traps[0].id; }, /Duplicate trap id/);
  fails(d => { d.traps[0].type = 'deadly'; }, /Unsupported trap type/);
  fails(d => { d.traps[0].triggers[0].kind = 'lever'; }, /Unsupported trigger kind/);
  fails(d => { d.traps[0].features[0].type = 'trap'; }, /Unsupported trap feature type/);
});

test('out-of-range numbers fail', () => {
  fails(d => { d.traps[0].tier = 5; }, /\.tier/);
  fails(d => { d.traps[0].difficulty = 0; }, /\.difficulty/);
  fails(d => { d.traps[0].stress = 0; }, /\.stress/);
});

test('a missing translation and lists of different length fail', () => {
  fails(d => { d.traps[0].features[0].description.ru = ''; }, /both texts/);
  fails(d => { d.traps[0].tells.ru.pop(); }, /differ in length/);
});

test('Cyrillic dice, wrong range names and run-on outcomes fail', () => {
  fails(d => { d.traps[0].features[0].description.ru = 'Урон 2к4.'; }, /Latin/);
  fails(d => { d.traps[0].features[0].description.ru = 'На Дальней дистанции.'; }, /Trap "bear-trap".*Дальн/);
  fails(d => { trap(d, 'poisoned-food').features[0].description.en = 'Roll. On a failure, they fall. On a success, they stand.'; }, /run-on prose/);
});

test('a straight quote in English text is a warning, not an error', () => {
  const { diagnostics } = check(d => { d.traps[0].tells.en[0] = "It's here."; });
  assert.deepEqual(diagnostics.map(d => d.severity), ['warning']);
});

/* The drawer re-reads a trap at the card's tier (PD-145). It finds damage by the word after the dice and a DC by "Difficulty to N" /
 * «Сложность до N», so any other word order would leave that number at its printed tier. */
test('every damage roll and raised Difficulty is worded so that it follows the tier', () => {
  const texts = PRODUCTION.traps.flatMap(t => [...t.features, ...(t.increase_difficulty || [])].flatMap(f => [f.description.en, f.description.ru].map(x => [t.id, x])));
  const bad = /(damage|урон\p{L}*)[^.]{0,40}\s(to|до)\s\d*d\d|Сложност\p{L}*(?!\p{L}|\s+до\s)[^.]{0,20}\sдо\s\d/iu;
  assert.deepEqual(texts.filter(([, x]) => bad.test(x)), []);
  assert.ok(bad.test('Увеличьте урон «Обрушения» до 2d10') && bad.test('Increase the damage to 2d10') && bad.test('а Сложность Ямы — до 12'));
});
