'use strict';
/* PD-113: NPC names follow the ancestry and the portrait's gender. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Names = require('../js/darkheart-names.js');
const Npc = require('../js/darkheart-npc.js');

test('every ancestry the generator can roll has its own names, in both languages', () => {
  assert.deepEqual([...Names.ANCESTRY_IDS].sort(), Npc.ANCESTRIES.map(a => a.id).sort());
  for (const id of Names.ANCESTRY_IDS) {
    for (const g of ['m', 'f']) {
      const l = Names.givenNames(id, g);
      assert.ok(l.length >= 10, `${id} ${g}: at least ten names`);
      assert.equal(new Set(l.map(n => n.en)).size, l.length, `${id} ${g}: no duplicate English name`);
      for (const n of l) {
        assert.match(n.en, /^[A-Z][A-Za-z' -]*$/, `${id} ${n.en}`);
        assert.match(n.ru, /^[А-ЯЁ][а-яё' -]*$/, `${id} ${n.en} -> ${n.ru}`);
      }
    }
    assert.equal(Names.givenNames(id, 'n').length, Names.givenNames(id, 'm').length + Names.givenNames(id, 'f').length);
  }
  assert.deepEqual(Names.givenNames('nonsense', 'm'), []);
  assert.deepEqual(Names.givenNames('__proto__', 'm'), []);
});

test('each ancestry declares the gender of its portrait; a name is drawn from the matching pool', () => {
  for (const a of Npc.ANCESTRIES) assert.ok(['m', 'f', 'n'].includes(a.gender), a.id);
  const seen = new Set();
  for (let seed = 0; seed < 4000; seed++) {
    const npc = Npc.generateNpc({ seed, role: 'in-peril' });
    const a = Npc.ANCESTRIES.find(x => x.id === npc.ancestry.id);
    seen.add(a.id);
    const pool = Names.givenNames(a.id, a.gender);
    const given = npc.name.en.split(' ')[0];
    assert.ok(pool.some(n => n.en === given && npc.name.ru.split(' ')[0] === n.ru), `${a.id}/${a.gender}: ${npc.name.en}`);
    assert.equal(npc.name.en.includes(' '), Names.takesSurname(a.id), `${a.id} surname`);
  }
  assert.equal(seen.size, Npc.ANCESTRIES.length, 'every ancestry is reachable');
});

test('the masculine and feminine pools of one ancestry share no name', () => {
  for (const a of Npc.ANCESTRIES.filter(x => x.gender !== 'n')) {
    const other = Names.givenNames(a.id, a.gender === 'm' ? 'f' : 'm').map(n => n.en);
    const own = new Set(Names.givenNames(a.id, a.gender).map(n => n.en));
    for (const n of other) assert.ok(!own.has(n), `${a.id}: ${n} sits in both pools`);
  }
});

test('the same seed still gives the same NPC', () => {
  assert.deepEqual(Npc.generateNpc({ seed: 42, role: 'side-quest' }), Npc.generateNpc({ seed: 42, role: 'side-quest' }));
});
