/* BUG-PRP-569 (owner decision 2026-12-01): a saved Prep id the catalogue no
 * longer has is pruned — it does not count toward the three-environment cap
 * and is removed from the saved session. The rest keep their manual order
 * (PD-012); a kind whose catalogue did not load is never pruned. */
const test = require('node:test');
const assert = require('node:assert/strict');

const SPU = require('../js/prep-utils.js');

function storeWith(sessions) {
  return { schemaVersion: SPU.SCHEMA_VERSION, activeSessionId: sessions[0].id, sessions };
}

test('a removed environment is pruned, so it no longer fills the cap', () => {
  const prep = Object.assign(SPU.createDefaultPrep('p1', '2026-01-01T00:00:00.000Z'), {
    environmentIds: ['bandit-hideout', 'collapsing-floor', 'acid-burrows'],
  });
  const store = storeWith([prep]);
  assert.equal(SPU.environmentActionState(prep, 'harsh-desert'), 'full', 'precondition: the stale id fills the cap');
  const out = SPU.pruneMissingSelections(store, { environments: ['acid-burrows', 'bandit-hideout', 'harsh-desert'] });
  assert.equal(out.changed, true);
  const pruned = SPU.getActivePrep(out.store);
  assert.deepEqual(pruned.environmentIds, ['bandit-hideout', 'acid-burrows'], 'manual order of the rest is kept (PD-012)');
  assert.equal(pruned.updatedAt, prep.updatedAt, 'pruning is not the GM editing the session');
  assert.equal(SPU.environmentActionState(pruned, 'harsh-desert'), 'available', 'a third environment can be added again');
  assert.deepEqual(prep.environmentIds, ['bandit-hideout', 'collapsing-floor', 'acid-burrows'], 'input is not mutated');
});

test('adversaries and items are pruned too, in every session, keeping order and the active session', () => {
  const a = Object.assign(SPU.createDefaultPrep('a', 'x'), { adversaryIds: ['wolf', 'gone', 'bear'], itemIds: ['i1', 'old'] });
  const b = Object.assign(SPU.createDefaultPrep('b', 'x'), { adversaryIds: ['bear', 'wolf'], itemIds: ['old-2'] });
  const out = SPU.pruneMissingSelections(storeWith([a, b]), { adversaries: ['bear', 'wolf'], items: ['i1'] });
  assert.equal(out.changed, true);
  assert.deepEqual(out.store.sessions[0].adversaryIds, ['wolf', 'bear']);
  assert.deepEqual(out.store.sessions[0].itemIds, ['i1']);
  assert.deepEqual(out.store.sessions[1].adversaryIds, ['bear', 'wolf']);
  assert.deepEqual(out.store.sessions[1].itemIds, []);
  assert.equal(out.store.activeSessionId, 'a');
});

test('a kind whose catalogue is missing or empty is left as stored (a failed load never wipes a selection)', () => {
  const prep = Object.assign(SPU.createDefaultPrep('p', 'x'), { environmentIds: ['e1'], adversaryIds: ['a1'], itemIds: ['i1'] });
  const store = storeWith([prep]);
  const out = SPU.pruneMissingSelections(store, { environments: ['e1'], adversaries: [], items: null });
  assert.equal(out.changed, false);
  assert.equal(out.store, store, 'same object when nothing changes');
  assert.equal(SPU.pruneMissingSelections(store, undefined).store, store);
  assert.equal(SPU.pruneMissingSelections(null, { environments: ['e1'] }).changed, false);
});

test('a session whose ids all exist is returned unchanged (same object)', () => {
  const prep = Object.assign(SPU.createDefaultPrep('p', 'x'), { environmentIds: ['e2', 'e1'] });
  const store = storeWith([prep]);
  const out = SPU.pruneMissingSelections(store, { environments: new Set(['e1', 'e2']) });
  assert.equal(out.changed, false);
  assert.equal(out.store, store);
});
