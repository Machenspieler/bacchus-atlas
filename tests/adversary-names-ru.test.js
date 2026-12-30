'use strict';
/* A Russian adversary name on an environment card follows data/prep.json
 * (docs/product-decisions.md, "Decision (adversary names, 2026-10-28)").
 * Case, hyphens and plural forms may differ, so names are compared by word
 * stems, and a group label counts as part of its member's name
 * ("Культисты (Адепт)" is «Адепт Культа»). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePotentialAdversaryEntry, fullAdversaryName } = require('../js/potential-adversary-utils.js');
const environments = require('../data/environments.json').environments || require('../data/environments.json');
const { adversaries } = require('../data/prep.json');

const lower = s => s.toLowerCase().replace(/ё/g, 'е').replace(/’/g, "'");
const words = ru => lower(ru).replace(/[^а-я]+/g, ' ').trim().split(' ');
const stem = w => w.slice(0, Math.max(2, Math.min(4, w.length - 2)));
const prepName = new Map(adversaries.map(a => [lower(a.name.en), a.name.ru]));

/** Every word of the Prep name must start a word of the text on the card. */
function missingWords(prepRu, cardText) {
  const card = words(cardText);
  return words(prepRu).filter(w => w.length > 2 && !card.some(c => c.startsWith(stem(w))));
}

test('Potential Adversaries: Russian names match Prep', () => {
  const wrong = [];
  let checked = 0;
  for (const env of environments) {
    const { en = [], ru = [] } = env.potential_adversaries || {};
    en.forEach((entry, i) => {
      const a = parsePotentialAdversaryEntry(entry);
      const b = parsePotentialAdversaryEntry(ru[i]);
      if (a.members.length !== b.members.length) return;
      a.members.forEach((member, k) => {
        const name = prepName.get(lower(member));
        if (!name) return;
        checked++;
        const label = b.isGroup ? `${b.label} ` : '';
        if (missingWords(name, label + b.members[k]).length) wrong.push(`${env.id}: ${member} is «${name}» in Prep, «${b.members[k]}» on the card`);
      });
    });
  }
  assert.ok(checked > 900, `only ${checked} names compared`);
  assert.deepEqual(wrong, []);
});

test('Groups with bare members use the word Prep uses', () => {
  const wrong = [];
  /* The member word that tells one adversary of a family from another. */
  const distinct = {
    'Fallen Shock Troop': 'Пехотинец', 'Hallowed Archer': 'Свят', 'Hallowed Soldier': 'Свят',
    'Outer Realms Corrupter': 'Искуситель', 'Red Ooze': 'Ал', 'Tiny Red Ooze': 'Ал', 'Spectral Captain': 'Командующий',
  };
  for (const env of environments) {
    const { en = [], ru = [] } = env.potential_adversaries || {};
    en.forEach((entry, i) => {
      const a = parsePotentialAdversaryEntry(entry);
      if (!a.isGroup) return;
      for (const member of a.members) {
        const word = distinct[fullAdversaryName(a.label, member)];
        if (word && !ru[i].includes(word)) wrong.push(`${env.id}: ${ru[i]}`);
      }
    });
  }
  assert.deepEqual(wrong, []);
});

test('Secret-Keeper is «Хранитель Тайн» in Prep too (glossary, 2026-10-28)', () => {
  assert.equal(prepName.get('secret-keeper'), 'Хранитель Тайн');
});

test('A Russian group mirrors the printed English one: short where it is short, full where it is full', () => {
  /* The family's own word, English and Russian: a member either has it in both languages or in neither. */
  const families = {
    Elementals: [/elemental(?! spark)/i, /элементал/i], Oozes: [/ooze/i, /слиз/i], Demons: [/demon/i, /демон/i], Guards: [/guard/i, /страж/i],
    Cultists: [/cult/i, /культ/i], Skeletons: [/skelet/i, /скелет/i], Zombies: [/zombie/i, /зомби/i], Zombie: [/zombie/i, /зомби/i],
    Pirates: [/pirate/i, /пират/i], Assassins: [/assassin/i, /убийца (?!ростом)/i], 'Jagged Knife Bandits': [/jagged/i, /зазубр/i],
    Giants: [/giant/i, /великан/i], Titans: [/titan/i, /титан/i], 'Vault Guardians': [/vault/i, /хранилищ/i],
  };
  const wrong = [];
  let seen = 0;
  for (const env of environments) {
    const { en = [], ru = [] } = env.potential_adversaries || {};
    en.forEach((entry, i) => {
      const a = parsePotentialAdversaryEntry(entry);
      const b = parsePotentialAdversaryEntry(ru[i]);
      const family = a.isGroup && Object.keys(families).find(f => a.label === f || a.label.endsWith(` ${f}`));
      if (!family) return;
      seen++;
      const [inEn, inRu] = families[family];
      if (a.members.some((m, k) => inEn.test(m) !== inRu.test(b.members[k] || ''))) wrong.push(`${env.id}: ${entry} / ${ru[i]}`);
    });
  }
  assert.ok(seen > 60, `only ${seen} groups checked`);
  assert.deepEqual(wrong, []);
});
