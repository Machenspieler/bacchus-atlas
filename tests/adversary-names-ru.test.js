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

test('No clipped names: these groups never leave a member as a bare adjective or genitive', () => {
  /* Families whose members are told apart by an adjective or a genitive («Зелёная», «Гнева»). Elsewhere a word with
   * such an ending is a noun («Командующий», «Дозорный»). */
  const families = /(?:^| )(?:Элементали|Слизи|Демоны|Великаны|Титаны|Крокодилы|Мерцекрылк[аи]|Трэнты?|Зомби|Черви)$/;
  const bare = m => m.split(' ').every(w => /(?:ый|ий|ой|ая|яя|ые|ие)$/.test(w)) || /^[а-яё]+$/i.test(m);
  const oneWordNames = new Set(['любые']);
  const clipped = [];
  let seen = 0;
  for (const env of environments) {
    for (const entry of env.potential_adversaries?.ru || []) {
      const { label, members, isGroup } = parsePotentialAdversaryEntry(entry);
      if (!isGroup || !families.test(label)) continue;
      seen++;
      clipped.push(...members.filter(m => bare(m) && !oneWordNames.has(m.replace('Любые', 'любые'))).map(m => `${env.id}: ${label} (${m})`));
    }
  }
  assert.ok(seen > 30, `only ${seen} groups checked`);
  assert.deepEqual(clipped, []);
});
