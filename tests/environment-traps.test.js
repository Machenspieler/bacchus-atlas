/* ============================================================
   Bacchus's Atlas — tests/environment-traps.test.js
   The environment -> trap mapping, data/environment-traps.json, and the pure picker
   js/trap-match.js (PD-144, docs/data-contracts/traps.md).

     node --test tests/environment-traps.test.js
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const TrapMatch = require('../js/trap-match.js');
const { validateEnvironmentTraps } = require('../scripts/validate-data.js');

const read = rel => JSON.parse(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'));
const MAP = read('data/environment-traps.json');
const BASE = read('data/traps.json');
const ENVS = read('data/environments.json').environments;

function check(mutate = () => {}) {
  const map = structuredClone(MAP);
  mutate(map);
  const diagnostics = [];
  validateEnvironmentTraps(map, 'data/environment-traps.json', diagnostics, ENVS, BASE);
  return diagnostics;
}
function fails(mutate, re) {
  const diagnostics = check(mutate);
  assert.ok(diagnostics.some(d => d.severity === 'error' && re.test(`${d.path} ${d.message}`)), JSON.stringify(diagnostics));
}

test('the production mapping is clean: every environment listed, every trap used', () => {
  assert.deepEqual(check(), []);
  assert.equal(Object.keys(MAP.environments).length, ENVS.length);
});

test('a missing environment, an unknown id, a repeat and a fourth trap fail', () => {
  fails(m => { delete m.environments['endless-catacombs']; }, /has no trap list yet/);
  fails(m => { m.environments['no-such-place'] = []; }, /Unknown environment id/);
  fails(m => { m.environments.duel = ['lava-bucket']; }, /Unknown trap id/);
  fails(m => { m.environments.duel = ['snare', 'snare']; }, /twice/);
  fails(m => { m.environments.duel = ['snare', 'bear-trap', 'pit-trap', 'bindings']; }, /At most 3/);
});

test('a new trap fails until it was weighed against the environments', () => {
  const diagnostics = [];
  const base = structuredClone(BASE);
  base.traps.push({ ...base.traps[0], id: 'lava-bucket' });
  validateEnvironmentTraps(MAP, 'data/environment-traps.json', diagnostics, ENVS, base);
  assert.deepEqual(diagnostics.filter(d => d.severity === 'error').map(d => d.path), ['$.reviewed_traps']);
  assert.match(diagnostics[0].message, /"lava-bucket" has not been weighed/);

  fails(m => { delete m.reviewed_traps; }, /Must be an array/);
  fails(m => { m.reviewed_traps.push('no-such-trap'); }, /Unknown trap id/);
  fails(m => { m.reviewed_traps.push('snare'); }, /twice/);
});

test('a trap whose cost cannot scale stays out of a Tier 1-2 environment', () => {
  fails(m => { m.environments['endless-catacombs'] = ['soul-siphon']; }, /Tier 3 or higher/);
});

test('a trap the author names in Potential Adversaries must be listed', () => {
  fails(m => { m.environments['haunted-house'] = ['seizing-spirits', 'forgery']; }, /"poisoned-food"/);
  fails(m => { m.environments['the-squealing-boar-tavern-brawl'] = []; }, /"faux-pas"/);
  fails(m => { m.environments['long-journey'] = []; }, /"pit-trap"/);
});

test('candidates() reads the list as it is; an empty or unlisted environment has none', () => {
  assert.deepEqual(TrapMatch.candidates(MAP, BASE, 'haunted-house').map(t => t.id), MAP.environments['haunted-house']);
  assert.deepEqual(TrapMatch.candidates(MAP, BASE, 'lightning'), []);
  assert.deepEqual(TrapMatch.candidates(MAP, BASE, 'no-such-place'), []);
  assert.deepEqual(TrapMatch.candidates(MAP, BASE, 'constructor'), []);
  assert.deepEqual(TrapMatch.candidates(null, null, 'duel'), []);
});

test('a dealer can deal every listed trap, and keeps the first one it dealt', () => {
  const env = 'haunted-house';
  const reachable = [0, 0.34, 0.67].map(n => TrapMatch.createDealer(() => n).deal(MAP, BASE, env).id);
  assert.deepEqual(reachable, MAP.environments[env]);

  const rolls = [0.99, 0, 0.5];
  const dealer = TrapMatch.createDealer(() => rolls.shift());
  const first = dealer.deal(MAP, BASE, env);
  assert.equal(first.id, MAP.environments[env][2]);
  assert.equal(dealer.deal(MAP, BASE, env), first);
  assert.equal(rolls.length, 2, 'a kept trap rolls nothing');
});

test('below Tier 3 a high-tier trap gives way to another of the list, or to nothing, and returns at Tier 3', () => {
  const map = { environments: { mixed: ['soul-siphon', 'cave-in'], only: ['soul-siphon'] } };
  const dealer = TrapMatch.createDealer(() => 0);
  const at = (env, tier) => dealer.deal(map, BASE, env, tier)?.id ?? null;
  assert.deepEqual([4, 1, 2, 3].map(t => at('mixed', t)), ['soul-siphon', 'cave-in', 'cave-in', 'soul-siphon']);
  assert.deepEqual([4, 2, 3].map(t => at('only', t)), ['soul-siphon', null, 'soul-siphon']);
  assert.equal(at('mixed', undefined), 'soul-siphon');
});

test('an environment with no fitting trap deals null', () => {
  assert.equal(TrapMatch.createDealer().deal(MAP, BASE, 'beach-day'), null);
});
