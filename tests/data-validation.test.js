/* ============================================================
   Bacchus's Atlas — tests/data-validation.test.js
   Regression tests for scripts/validate-data.js. Run with:

     node --test tests/data-validation.test.js

   Each test builds a small fixture repository under a temp directory (real
   production data is never touched) and calls the exported
   validateRepositoryData() directly — no shelling out, no duplicated
   validation logic.
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  validateRepositoryData,
  normalizeItemKey,
  scanLiteralI18nKeys,
  EXTRA_REQUIRED_I18N_KEYS,
  PREP_MVP_IDS,
  ADVERSARY_TYPES,
} = require('../scripts/validate-data.js');

/* ---------------- fixture builders ---------------- */

const TERRAIN_BIOMES = ['underground', 'aquatic', 'wetland', 'grassland', 'tropical', 'forest', 'drylands', 'rolling', 'mountain', 'frozen', 'badlands'];

function bi(en, ru) { return { en, ru }; }

function defaultEnvironment(overrides = {}) {
  const base = {
    id: 'test-env',
    tier: 1,
    type: 'traversal',
    name: bi('Test Env', 'Тест'),
    impulses: { en: ['Do a thing'], ru: ['Сделать что-то'] },
    potential_adversaries: { en: ['Sellsword'], ru: ['Наёмник'] },
    features: [],
  };
  return Object.assign(base, overrides);
}

/** Fully covering Journey tables, generated rather than hand-written so the
 * fixture stays valid even though the real tables run to 100 rows. */
function defaultJourney() {
  const habitat = [{ min: 1, max: 1, shadowblight: true }];
  for (let roll = 2, i = 0; roll <= 20; roll++, i++) {
    habitat.push({ min: roll, max: roll, biome: TERRAIN_BIOMES[i % TERRAIN_BIOMES.length], examples: bi('Examples', 'Примеры') });
  }
  const encounter = [];
  for (let r = 2; r <= 14; r++) {
    encounter.push(r === 2 ? { roll: r, combine: true } : { roll: r, text: bi(`Encounter ${r}`, `Встреча ${r}`) });
  }
  const terrain = [];
  for (let r = 1; r <= 4; r++) terrain.push({ roll: r, days: r, name: bi(`Terrain ${r}`, `Местность ${r}`), text: bi(`Text ${r}`, `Текст ${r}`) });
  const rumors = [];
  for (let r = 1; r <= 100; r++) rumors.push({ roll: r, text: bi(`Rumor ${r}`, `Слух ${r}`) });
  const sanctuaryDefs = [['trade', 20], ['quirk', 12], ['crisis', 10], ['drive', 10], ['politics', 8], ['size', 6], ['population', 4]];
  const sanctuary = sanctuaryDefs.map(([key, die]) => ({
    key,
    die,
    rows: Array.from({ length: die }, (_, i) => {
      const roll = i + 1;
      if (key === 'politics' && roll === die) return { roll, combine: true };
      return { roll, text: bi(`${key} ${roll}`, `${key} ${roll}`) };
    }),
  }));
  const nameElements = Array.from({ length: 100 }, (_, i) => ({ roll: i + 1, parts: ['Ash', 'Thorn'] }));
  return { source: 'Test Source', habitat, encounter, terrain, rumors, sanctuary, nameElements };
}

/** Every i18n key required unconditionally regardless of what data the
 * fixture uses (see EXTRA_REQUIRED_I18N_KEYS), plus the enum keys the
 * default fixture's own data needs (type_traversal). Individual tests add
 * more keys — or delete one — through the `i18n` override. */
function defaultI18nKeys() {
  // The default Journey fixture's habitat table cycles through all eleven
  // terrain biomes (see defaultJourney), so every fixture needs their
  // biome_<id> keys regardless of what the test itself is exercising.
  // The default prep fixture (see defaultPrepAdversaries/
  // prepLootItemsFixture below) cycles every Tier/Type and both
  // item kinds/sources, so their i18n keys are unconditional too —
  // EXTRA_REQUIRED_I18N_KEYS already includes adversary_type_*.
  const keys = new Set([
    ...EXTRA_REQUIRED_I18N_KEYS, 'type_traversal', ...TERRAIN_BIOMES.map(b => `biome_${b}`),
    'item_kind_item', 'item_kind_consumable', 'item_src_core', 'item_src_hnf',
  ]);
  const en = {}, ru = {};
  keys.forEach(k => { en[k] = `EN ${k}`; ru[k] = `RU ${k}`; });
  return { en, ru };
}

/** Exactly 264 valid Prep adversary picker records: index 0 is a
 * dedicated, non-MVP mutation target ('test-adversary', safe for
 * individual tests to rename/duplicate/corrupt), followed by the 17 real
 * MVP ids (PREP_MVP_IDS — validatePrep() requires every one
 * of these to be present) and enough generated filler to reach 264,
 * cycling every Tier (1-4) and every Type so both enums are exercised.
 * Generated rather than hand-written for the same reason defaultJourney()
 * is. */
function defaultPrepAdversaries() {
  const list = [{ id: 'test-adversary', name: bi('Test Adversary', 'Тестовый противник'), tier: 1, type: ADVERSARY_TYPES[0] }];
  PREP_MVP_IDS.forEach((id, i) => {
    list.push({ id, name: bi(`MVP Adversary ${i}`, `МВП Противник ${i}`), tier: (i % 4) + 1, type: ADVERSARY_TYPES[i % ADVERSARY_TYPES.length] });
  });
  for (let i = list.length; i < 264; i++) {
    list.push({ id: `filler-adversary-${i}`, name: bi(`Filler Adversary ${i}`, `Заполнитель ${i}`), tier: (i % 4) + 1, type: ADVERSARY_TYPES[i % ADVERSARY_TYPES.length] });
  }
  return list;
}

/** The 240 canonical Prep loot ids, in required order (ci1-60,
 * cc1-60, hi1-60, hc1-60) — mirrors data/prep.json's real `items`
 * list. */
function prepItemIds() {
  const ids = [];
  ['ci', 'cc', 'hi', 'hc'].forEach(prefix => { for (let n = 1; n <= 60; n++) ids.push(`${prefix}${n}`); });
  return ids;
}

/** A minimal-but-valid data/items.json `items` object covering every one of
 * the 240 canonical Prep loot ids, so a fixture referencing all of
 * them (see prepItemIds()) cross-validates cleanly. kind/src are
 * derived from the id's own prefix, matching the real catalogue's
 * convention (ci/hi = item, cc/hc = consumable; ci/cc = core, hi/hc =
 * hnf). */
function prepLootItemsFixture() {
  const items = {};
  prepItemIds().forEach(id => {
    const prefix = id.slice(0, 2);
    const roll = Number(id.slice(2));
    items[id] = {
      kind: (prefix === 'cc' || prefix === 'hc') ? 'consumable' : 'item',
      src: (prefix === 'ci' || prefix === 'cc') ? 'core' : 'hnf',
      roll,
      img: `${id}.webp`,
      en: { name: `Item ${id}`, description: `Description ${id}.` },
      ru: { name: `Предмет ${id}`, description: `Описание ${id}.` },
    };
  });
  return items;
}

function prepLootItemsFileFixture() {
  return {
    item_url: 'https://example.test/i/{id}.html', image_url: 'https://example.test/img/{img}',
    aliases: {}, items: prepLootItemsFixture(),
  };
}

function writeJSON(dir, rel, value) {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, JSON.stringify(value, null, 2));
}

/** Builds a minimal, fully valid fixture repository and returns its root
 * path. `overrides.<file>` may be a full replacement value, or a function
 * that mutates the default value in place before it's written. */
function buildFixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-validate-'));

  const defaults = {
    environments: { environments: [defaultEnvironment()] },
    regions: { regions: [] },
    adversaries: { adversaries: [] },
    items: prepLootItemsFileFixture(),
    prep: { adversaries: defaultPrepAdversaries(), items: prepItemIds() },
    journey: defaultJourney(),
    i18n: defaultI18nKeys(),
  };

  for (const [key, rel] of Object.entries({
    environments: 'data/environments.json',
    regions: 'data/regions.json',
    adversaries: 'data/adversaries.json',
    items: 'data/items.json',
    prep: 'data/prep.json',
    journey: 'data/journey.json',
    i18n: 'data/i18n.json',
  })) {
    let value = defaults[key];
    const override = overrides[key];
    if (typeof override === 'function') override(value);
    else if (override !== undefined) value = override;
    writeJSON(dir, rel, value);
  }

  return dir;
}

function errorsOf(result) { return result.diagnostics.filter(d => d.severity === 'error'); }
function warningsOf(result) { return result.diagnostics.filter(d => d.severity === 'warning'); }
function messages(diags) { return diags.map(d => d.message).join('\n'); }

/* ---------------- 1: minimal valid fixture passes ---------------- */

test('a minimal valid repository fixture passes with zero errors', () => {
  const dir = buildFixture();
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
});

/* ---------------- 2: missing required data file ---------------- */

test('a missing required data file fails', () => {
  const dir = buildFixture();
  fs.rmSync(path.join(dir, 'data/environments.json'));
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/environments.json' && /could not read/i.test(d.message)));
});

/* ---------------- 3: malformed JSON ---------------- */

test('malformed JSON fails with a useful diagnostic', () => {
  const dir = buildFixture();
  fs.writeFileSync(path.join(dir, 'data/environments.json'), '{ "environments": [ ');
  const result = validateRepositoryData(dir);
  const diag = errorsOf(result).find(d => d.file === 'data/environments.json');
  assert.ok(diag, 'expected a diagnostic for the broken file');
  assert.match(diag.message, /invalid json/i);
});

/* ---------------- 4: wrong top-level shape ---------------- */

test('wrong top-level shape fails', () => {
  const dir = buildFixture({ environments: { environments: 'not-an-array' } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.environments'));
});

/* ---------------- 5: duplicate environment id ---------------- */

test('duplicate environment id fails', () => {
  const dir = buildFixture({
    environments: v => v.environments.push(defaultEnvironment({ id: 'test-env' })),
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /Duplicate environment id/.test(d.message)));
});

test('an environment without impulses is valid', () => {
  const noImpulses = defaultEnvironment({ id: 'quiet-env' });
  delete noImpulses.impulses;
  const dir = buildFixture({ environments: v => v.environments.push(noImpulses) });
  assert.equal(errorsOf(validateRepositoryData(dir)).length, 0);
});

/* ---------------- 5b: same content under two names ---------------- */

const twinFeatures = () => [{
  type: 'passive',
  name: bi('Evil Bargain', 'Дьявольская Сделка'),
  description: bi('When a PC rolls with Fear, they may mark a Stress.', 'Когда персонаж выбрасывает Страх, он может отметить Стресс.'),
}];

test('two environments with different names but identical content fail', () => {
  const dir = buildFixture({
    environments: v => {
      v.environments[0].features = twinFeatures();
      v.environments.push(defaultEnvironment({
        id: 'other-name',
        name: bi('Something Else', 'Что-то другое'),
        features: twinFeatures(),
      }));
      // Case, spacing and curly quotes must not hide the copy.
      v.environments[1].features[0].description.en = 'when a pc rolls with  FEAR, they may mark a stress';
    },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /same features and impulses as "test-env"/.test(d.message)));
});

test('environments with different feature text pass the content check', () => {
  const dir = buildFixture({
    environments: v => {
      v.environments[0].features = twinFeatures();
      const other = twinFeatures();
      other[0].description.en = 'When a PC rolls with Hope, they may clear a Stress.';
      v.environments.push(defaultEnvironment({ id: 'other-name', name: bi('Something Else', 'Что-то другое'), features: other }));
    },
  });
  const result = validateRepositoryData(dir);
  assert.ok(!errorsOf(result).some(d => /same features and impulses/.test(d.message)));
});

/* ---------------- 6: invalid environment tier ---------------- */

test('invalid environment tier fails', () => {
  const dir = buildFixture({ environments: v => { v.environments[0].tier = 5; } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.environments[0].tier'));
});

/* Atlas of Adventure prints Town Festival at Difficulty 9 — the lowest value
   the validator accepts. */
test('environment difficulty accepts 9 and rejects 8', () => {
  const ok = validateRepositoryData(buildFixture({ environments: v => { v.environments[0].difficulty = 9; } }));
  assert.equal(errorsOf(ok).length, 0);
  const low = validateRepositoryData(buildFixture({ environments: v => { v.environments[0].difficulty = 8; } }));
  assert.ok(errorsOf(low).some(d => d.path === '$.environments[0].difficulty'));
});

/* PD-084: an environment written for several tiers. */
test('multi-tier environment: valid tiers + difficulty_by_tier pass', () => {
  const ok = validateRepositoryData(buildFixture({ environments: v => {
    const e = v.environments[0];
    e.tier = 2; e.tiers = [2, 3, 4]; e.difficulty = 13;
    e.difficulty_by_tier = { 2: 13, 3: 16, 4: 19 };
  } }));
  assert.equal(errorsOf(ok).length, 0);
});

test('multi-tier environment: bad tiers, mismatched keys and difficulty fail', () => {
  const bad = (mut, pathRe) => {
    const r = validateRepositoryData(buildFixture({ environments: v => {
      const e = v.environments[0];
      e.tier = 2; e.tiers = [2, 3, 4]; e.difficulty = 13;
      e.difficulty_by_tier = { 2: 13, 3: 16, 4: 19 };
      mut(e);
    } }));
    assert.ok(errorsOf(r).some(d => pathRe.test(d.path)), JSON.stringify(errorsOf(r)));
  };
  bad(e => { e.tiers = [3, 2]; }, /\.tiers$/);
  bad(e => { e.tiers = [3, 4]; }, /\.tiers$/);
  bad(e => { delete e.difficulty_by_tier[4]; }, /\.difficulty_by_tier$/);
  bad(e => { e.difficulty = 14; }, /\.difficulty$/);
  bad(e => { delete e.tiers; }, /\.difficulty_by_tier$/);
});

/* PD-142: a difficulty printed per tier as a range ("10-12 / 13-15 / 16-18 / 19-21"). */
test('multi-tier environment: per-tier ranges pass', () => {
  const ok = validateRepositoryData(buildFixture({ environments: v => {
    const e = v.environments[0];
    e.tier = 1; e.tiers = [1, 2, 3, 4]; e.difficulty = '10-12';
    e.difficulty_by_tier = { 1: '10-12', 2: '13-15', 3: '16-18', 4: '19-21' };
  } }));
  assert.equal(errorsOf(ok).length, 0, JSON.stringify(errorsOf(ok)));
});

test('difficulty ranges: malformed, inverted, out-of-bounds and mixed forms fail', () => {
  const bad = (mut, pathRe) => {
    const r = validateRepositoryData(buildFixture({ environments: v => {
      const e = v.environments[0];
      e.tier = 1; e.tiers = [1, 2, 3, 4]; e.difficulty = '10-12';
      e.difficulty_by_tier = { 1: '10-12', 2: '13-15', 3: '16-18', 4: '19-21' };
      mut(e);
    } }));
    assert.ok(errorsOf(r).some(d => pathRe.test(d.path)), JSON.stringify(errorsOf(r)));
  };
  bad(e => { e.difficulty_by_tier[2] = '15-13'; }, /\.difficulty_by_tier\.2$/);
  bad(e => { e.difficulty_by_tier[4] = '19-26'; }, /\.difficulty_by_tier\.4$/);
  bad(e => { e.difficulty_by_tier[3] = '16 to 18'; }, /\.difficulty_by_tier\.3$/);
  bad(e => { e.difficulty_by_tier[2] = 14; }, /\.difficulty_by_tier$/);
  bad(e => { e.difficulty = '10-13'; }, /\.difficulty$/);
  bad(e => { delete e.tiers; delete e.difficulty_by_tier; e.difficulty = '10-12 / 13-15'; }, /\.difficulty$/);
});

/* ---------------- 7: invalid environment type ---------------- */

test('invalid environment type fails', () => {
  const dir = buildFixture({ environments: v => { v.environments[0].type = 'travel'; } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.environments[0].type' && /unsupported type/.test(d.message)));
});

/* ---------------- 8: invalid feature type ---------------- */

test('invalid feature type fails', () => {
  const dir = buildFixture({
    environments: v => { v.environments[0].features = [{ type: 'trigger', name: bi('N', 'Н'), description: bi('D', 'Д') }]; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.environments[0].features[0].type'));
});

/* ---------------- 9: unknown biome ---------------- */

test('unknown biome fails', () => {
  const dir = buildFixture({ environments: v => { v.environments[0].biomes = ['space-station']; } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /unknown biome/.test(d.message)));
});

/* ---------------- tags (PD-094) ---------------- */

test('a known tag passes; an unknown, duplicated or non-array tag fails', () => {
  const ok = validateRepositoryData(buildFixture({ environments: v => { v.environments[0].tags = ['storm']; } }));
  assert.ok(!errorsOf(ok).some(d => /tag/.test(d.path)));
  const unknown = validateRepositoryData(buildFixture({ environments: v => { v.environments[0].tags = ['weather']; } }));
  assert.ok(errorsOf(unknown).some(d => /unknown tag/.test(d.message)));
  const dup = validateRepositoryData(buildFixture({ environments: v => { v.environments[0].tags = ['storm', 'storm']; } }));
  assert.ok(errorsOf(dup).some(d => /more than once/.test(d.message)));
  const bad = validateRepositoryData(buildFixture({ environments: v => { v.environments[0].tags = 'storm'; } }));
  assert.ok(errorsOf(bad).some(d => d.path === '$.environments[0].tags'));
});

/* ---------------- 10: duplicate biome in one environment ---------------- */

test('duplicate biome in one environment fails', () => {
  const dir = buildFixture({ environments: v => { v.environments[0].biomes = ['drylands', 'drylands']; } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /more than once/.test(d.message) && d.path.includes('biomes')));
});

/* ---------------- 11: potential-adversary length mismatch ---------------- */

test('a non-empty RU/EN potential-adversary length mismatch fails', () => {
  const dir = buildFixture({
    environments: v => { v.environments[0].potential_adversaries = { en: ['A', 'B'], ru: ['А'] }; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.environments[0].potential_adversaries'));
});

/* BUG-DAT-559: an empty prompt is a placeholder, not an optional field. */
test('an empty feature prompt fails; an absent or one-sided prompt passes', () => {
  const feature = prompt => Object.assign({ type: 'passive', name: bi('N', 'Н'), description: bi('D', 'Д') }, prompt === undefined ? {} : { prompt });
  const run = prompt => validateRepositoryData(buildFixture({ environments: v => { v.environments[0].features = [feature(prompt)]; } }));
  assert.ok(errorsOf(run(bi('', ''))).some(d => d.path === '$.environments[0].features[0].prompt'));
  assert.ok(errorsOf(run(bi('  ', ''))).some(d => d.path === '$.environments[0].features[0].prompt'));
  for (const ok of [undefined, bi('Why?', 'Почему?'), bi('Why?', '')]) {
    assert.ok(!errorsOf(run(ok)).some(d => d.path === '$.environments[0].features[0].prompt'), JSON.stringify(ok));
  }
});

/* BUG-DAT-562: house style is curly apostrophes and quotes in English text. */
test('a straight apostrophe or quote in English environment text warns; curly ones and Russian text do not', () => {
  const result = validateRepositoryData(buildFixture({
    environments: v => {
      const env = v.environments[0];
      env.lore = bi('The PCs\' camp', 'Лагерь "героев"');
      env.impulses = { en: ['Say "hi"'], ru: ['Сказать'] };
      env.features = [{ type: 'passive', name: bi('Witches’ Brew', 'Н'), description: bi('They shout “Blade!”', 'Д') }];
    },
  }));
  const paths = warningsOf(result).filter(d => /straight quote/.test(d.message)).map(d => d.path).sort();
  assert.deepEqual(paths, ['$.environments[0].impulses.en[0]', '$.environments[0].lore.en']);
});

/* Very Close is «Близкая дистанция» (daggerheart.ru/rule/range); «Очень Близкая» fails in any Russian field. */
test('«Очень Близкая» in Russian environment text fails; «Близкой», English text and rawText pass', () => {
  const result = validateRepositoryData(buildFixture({
    environments: v => {
      const env = v.environments[0];
      env.lore = bi('Very close by', 'Совсем рядом');
      env.impulses = { en: ['Close in'], ru: ['Подойти на Очень Близкую дистанцию'] };
      env.rawText = bi('', 'на Очень Близкой дистанции');
      env.features = [
        { type: 'passive', name: bi('A', 'А'), description: bi('Within Very Close range.', 'В пределах Очень Близкой дистанции.') },
        { type: 'passive', name: bi('B', 'Б'), description: bi('Within Very Close range.', 'В пределах Близкой дистанции.') },
      ];
    },
  }));
  const paths = errorsOf(result).filter(d => /Очень Близк/.test(d.message)).map(d => d.path).sort();
  assert.deepEqual(paths, ['$.environments[0].features[0].description.ru', '$.environments[0].impulses.ru[0]']);
});

/* Far is «Далёкая дистанция»; «Дальняя дистанция» fails, «дальние атаки» / «Дальнобойный» are not ranges. */
test('«Дальней дистанции» in Russian environment text fails; «Далёкой», ranged attacks and «дальнейший» pass', () => {
  const result = validateRepositoryData(buildFixture({
    environments: v => {
      v.environments[0].features = [
        { type: 'passive', name: bi('A', 'А'), description: bi('Within Far range.', 'В пределах Очень Дальней дистанции.') },
        { type: 'passive', name: bi('B', 'Б'), description: bi('Ranged attacks within Far range.', 'Дальние атаки в пределах Далёкой дистанции; Дальнобойные бойцы; дальнейший путь.') },
        { type: 'passive', name: bi('C', 'В'), description: bi('Pushed to Far range.', 'Отброшены на Дальнюю дистанцию.') },
      ];
    },
  }));
  const paths = errorsOf(result).filter(d => /Далёкая дистанция/.test(d.message)).map(d => d.path).sort();
  assert.deepEqual(paths, ['$.environments[0].features[0].description.ru', '$.environments[0].features[2].description.ru']);
});

/* ---------------- 12: unknown featured adversary reference ---------------- */

test('unknown featured adversary reference fails', () => {
  const dir = buildFixture({
    environments: v => { v.environments[0].featured_adversaries = [{ id: 'nobody', display: 'inline' }]; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /unknown featured adversary/.test(d.message)));
});

/* ---------------- 13: duplicate region id ---------------- */

test('duplicate region id fails', () => {
  const dir = buildFixture({
    environments: v => v.environments.push(defaultEnvironment({ id: 'env-2' })),
    regions: {
      regions: [
        { id: 'r1', name: bi('R1', 'Р1'), environments: ['test-env', 'env-2'] },
        { id: 'r1', name: bi('R1b', 'Р1б'), environments: ['test-env', 'env-2'] },
      ],
    },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /Duplicate region id/.test(d.message)));
});

/* ---------------- 14: unknown environment in a region ---------------- */

test('unknown environment in a region fails', () => {
  const dir = buildFixture({
    environments: v => v.environments.push(defaultEnvironment({ id: 'env-2' })),
    regions: { regions: [{ id: 'r1', name: bi('R1', 'Р1'), environments: ['test-env', 'ghost-env'] }] },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /references unknown environment/.test(d.message)));
});

/* ---------------- 15: same environment in two regions ---------------- */

test('the same environment in two regions fails', () => {
  const dir = buildFixture({
    environments: v => v.environments.push(...['env-2', 'env-3'].map(id => defaultEnvironment({ id }))),
    regions: {
      regions: [
        { id: 'r1', name: bi('R1', 'Р1'), environments: ['test-env', 'env-2'] },
        { id: 'r2', name: bi('R2', 'Р2'), environments: ['test-env', 'env-3'] },
      ],
    },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /belongs to more than one region/.test(d.message)));
});

/* ---------------- 16: duplicate adversary id ---------------- */

function defaultAdversary(overrides = {}) {
  return Object.assign({
    id: 'test-adv',
    name: bi('Test Adversary', 'Тестовый противник'),
    tier: 1,
    role: 'standard',
    difficulty: 11,
    hp: 5,
    stress: 3,
    attack_modifier: 1,
  }, overrides);
}

test('duplicate adversary id fails', () => {
  const dir = buildFixture({
    adversaries: { adversaries: [defaultAdversary(), defaultAdversary()] },
    i18n: v => { v.en.role_standard = 'Standard'; v.ru.role_standard = 'Стандарт'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /Duplicate adversary id/.test(d.message)));
});

/* ---------------- 17: invalid adversary role ---------------- */

test('invalid adversary role fails', () => {
  const dir = buildFixture({ adversaries: { adversaries: [defaultAdversary({ role: 'boss' })] } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /unsupported role/.test(d.message)));
});

/* ---------------- 18: invalid attack range ---------------- */

test('invalid attack range fails', () => {
  const dir = buildFixture({
    adversaries: {
      adversaries: [defaultAdversary({
        attacks: [{ name: bi('Hit', 'Удар'), range: 'medium', damage: '1d6', damage_type: 'physical' }],
      })],
    },
    i18n: v => {
      v.en.role_standard = 'Standard'; v.ru.role_standard = 'Стандарт';
      v.en.damage_physical = 'Physical'; v.ru.damage_physical = 'Физический';
    },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /Unsupported range/.test(d.message)));
});

/* ---------------- 19: threshold major > severe ---------------- */

test('threshold major greater than severe fails', () => {
  const dir = buildFixture({
    adversaries: { adversaries: [defaultAdversary({ thresholds: { major: 20, severe: 10 } })] },
    i18n: v => { v.en.role_standard = 'Standard'; v.ru.role_standard = 'Стандарт'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /must not be greater than severe/.test(d.message)));
});

/* ---------------- 20: item alias pointing to a missing item ---------------- */

function itemsFixtureBase() {
  return {
    item_url: 'https://example.test/i/{id}.html',
    image_url: 'https://example.test/img/{img}',
    aliases: {},
    items: {
      w1: { kind: 'item', src: 'core', roll: 1, img: 'w1.webp', en: { name: 'Widget', description: 'A widget.' } },
    },
  };
}

test('item alias pointing to a missing item fails', () => {
  const items = itemsFixtureBase();
  items.aliases.Ghost = 'no-such-item';
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /points to missing item/.test(d.message)));
});

/* ---------------- 21: item craft reference pointing to a missing item ---------------- */

test('item craft reference pointing to a missing item fails', () => {
  const items = itemsFixtureBase();
  items.items.w1.craft = 'no-such-item';
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /crafts into missing item/.test(d.message)));
});

/* ---------------- 22: item crafting self-reference ---------------- */

test('item crafting self-reference fails', () => {
  const items = itemsFixtureBase();
  items.items.w1.craft = 'w1';
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /cannot craft into itself/.test(d.message)));
});

/* ---------------- 23: multi-item crafting cycle ---------------- */

test('a multi-item crafting cycle fails', () => {
  const items = itemsFixtureBase();
  items.items.w2 = { kind: 'item', src: 'core', roll: 2, img: 'w2.webp', en: { name: 'Gadget', description: 'A gadget.' } };
  items.items.w3 = { kind: 'item', src: 'core', roll: 3, img: 'w3.webp', en: { name: 'Gizmo', description: 'A gizmo.' } };
  items.items.w1.craft = 'w2';
  items.items.w2.craft = 'w3';
  items.items.w3.craft = 'w1';
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /crafting cycle detected/.test(d.message)));
});

/* ---------------- 24: normalized item lookup collision ---------------- */

test('a normalized item lookup collision between different ids fails', () => {
  const items = itemsFixtureBase();
  items.items.w2 = { kind: 'item', src: 'core', roll: 2, img: 'w2.webp', en: { name: 'Widget!', description: 'Also a widget.' } };
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /resolves to more than one item/.test(d.message)));
});

/* ---------------- 24a: items.json's own field validation ---------------- */
/* Prep used to duplicate roll/kind/src validation for its own copy
   of an item's fields; now that its items are just ids into this file (see
   24b below), that coverage belongs here instead. */

test('a missing item kind fails', () => {
  const items = itemsFixtureBase();
  delete items.items.w1.kind;
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.items.w1.kind'));
});

test('a missing item src fails', () => {
  const items = itemsFixtureBase();
  delete items.items.w1.src;
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.items.w1.src'));
});

test('an invalid item roll fails', () => {
  const items = itemsFixtureBase();
  items.items.w1.roll = 0;
  const dir = buildFixture({
    items,
    i18n: v => { v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет'; v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /invalid roll/.test(d.message)));
});

/* ---------------- 24b: data/prep.json ---------------- */

/** The default 264-adversary/240-item fixture (see defaultPrepAdversaries()/
 * prepItemIds()) — a fresh deep-ish copy each call so a test mutating
 * `sp.adversaries[0]` or pushing an entry never leaks into another test. */
function prepFixtureBase() {
  return {
    adversaries: defaultPrepAdversaries(),
    items: prepItemIds(),
  };
}

function prepI18n(v) {
  v.en.item_kind_item = 'Item'; v.ru.item_kind_item = 'Предмет';
  v.en.item_src_core = 'Core'; v.ru.item_src_core = 'Базовая';
}

test('a valid prep fixture passes with zero errors', () => {
  const dir = buildFixture({ i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
});

test('duplicate prep adversary id fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries.push({ id: 'test-adversary', name: bi('Again', 'Опять'), tier: 1, type: ADVERSARY_TYPES[0] });
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /Duplicate adversary id/.test(d.message)));
});

test('an adversary count other than 264 fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries.pop();
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /Expected exactly 264 adversaries, got 263/.test(d.message)));
});

test('a missing original MVP adversary id fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries = sp.adversaries.filter(a => a.id !== 'acid-burrower');
  sp.adversaries.push({ id: 'replacement-adversary', name: bi('Replacement', 'Замена'), tier: 1, type: ADVERSARY_TYPES[0] });
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /Original MVP adversary id "acid-burrower" is missing/.test(d.message)));
});

test('an adversary with an invalid tier fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].tier = 5;
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].tier'));
});

test('an adversary with an invalid type fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].type = 'not-a-real-type';
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].type'));
});

test('an adversary missing a Russian name fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].name.ru = '';
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].name.ru' && /missing a Russian name/.test(d.message)));
});

test('a placeholder Russian adversary name fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].name.ru = 'TRANSLATE';
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].name.ru' && /placeholder Russian name/.test(d.message)));
});

test('a forbidden stat-block-shaped field on an adversary fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].source = 'Core Rulebook';
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].source' && /must not carry a "source" field/.test(d.message)));
});

test('duplicate prep item id fails', () => {
  const sp = prepFixtureBase();
  sp.items = ['w1', 'w1'];
  const dir = buildFixture({ prep: sp, items: itemsFixtureBase(), i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /Duplicate item id/.test(d.message)));
});

test('an unknown prep item id fails', () => {
  const sp = prepFixtureBase();
  sp.items = ['nosuchitem'];
  const dir = buildFixture({ prep: sp, items: itemsFixtureBase(), i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /not found in data\/items\.json/.test(d.message)));
});

test('a prep item reference count other than 240 fails', () => {
  const sp = prepFixtureBase();
  sp.items.pop();
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /Expected exactly 240 Prep item references, got 239/.test(d.message)));
});

test('a missing hc-prefixed roll number in prep items fails', () => {
  const sp = prepFixtureBase();
  sp.items = sp.items.filter(id => id !== 'hc37');
  sp.items.push('ci1'); // keep the total at 240 so only the coverage check fires
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/prep.json' && /missing "hc37"/.test(d.message)));
});

test('a malformed prep bilingual name fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].name = 'Not bilingual';
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].name'));
});

test('a missing referenced local prep adversary art file fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].art = {
    thumb: 'img/adversaries/prep/generated/thumbs/does-not-exist.webp',
    full: 'img/adversaries/prep/generated/full/does-not-exist.webp',
  };
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].art.thumb' && /does not point to an existing file/.test(d.message)));
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].art.full' && /does not point to an existing file/.test(d.message)));
});

test('an adversary art object missing "full" fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].art = { thumb: 'img/adversaries/prep/generated/thumbs/test.webp' };
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].art.full' && /must be a non-empty string/.test(d.message)));
});

test('an adversary art path with ".." fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].art = {
    thumb: '../outside/thumb.webp',
    full: 'img/adversaries/prep/generated/full/test.webp',
  };
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].art.thumb' && /must not contain "\.\."/.test(d.message)));
});

test('a legacy "image" field on a prep adversary fails', () => {
  const sp = prepFixtureBase();
  sp.adversaries[0].image = 'img/adversaries/prep/acid-burrower.png';
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.adversaries[0].image' && /must not carry a "image" field/.test(d.message)));
});

test('an existing local prep adversary art (thumb + full) passes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-validate-'));
  fs.mkdirSync(path.join(dir, 'img/adversaries/prep/generated/thumbs'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'img/adversaries/prep/generated/full'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'img/adversaries/prep/generated/thumbs/test.webp'), 'fake-webp-bytes');
  fs.writeFileSync(path.join(dir, 'img/adversaries/prep/generated/full/test.webp'), 'fake-webp-bytes');
  const sp = prepFixtureBase();
  sp.adversaries[0].art = {
    thumb: 'img/adversaries/prep/generated/thumbs/test.webp',
    full: 'img/adversaries/prep/generated/full/test.webp',
  };
  const defaults = {
    environments: { environments: [defaultEnvironment()] },
    regions: { regions: [] },
    adversaries: { adversaries: [] },
    items: prepLootItemsFileFixture(),
    prep: sp,
    journey: defaultJourney(),
    i18n: (() => { const v = defaultI18nKeys(); prepI18n(v); return v; })(),
  };
  for (const [key, rel] of Object.entries({
    environments: 'data/environments.json',
    regions: 'data/regions.json',
    adversaries: 'data/adversaries.json',
    items: 'data/items.json',
    prep: 'data/prep.json',
    journey: 'data/journey.json',
    i18n: 'data/i18n.json',
  })) {
    writeJSON(dir, rel, defaults[key]);
  }
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
});

test('a duplicate normalized prep adversary name is a warning, not an error', () => {
  const sp = prepFixtureBase();
  // Mutate an existing filler entry's name rather than pushing a new one,
  // so the total stays at 264 and only the duplicate-name warning fires.
  sp.adversaries[1].name = bi('Test  Adversary', 'Другое');
  const dir = buildFixture({ prep: sp, i18n: prepI18n });
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
  assert.ok(warningsOf(result).some(d => d.file === 'data/prep.json' && /also used by adversary/.test(d.message)));
});

/* ---------------- 25: Journey habitat overlap ---------------- */

test('a Journey habitat overlap fails', () => {
  const dir = buildFixture({
    journey: v => { v.habitat[1].max = v.habitat[2].min; }, // rows 2 and 3 now both claim one roll
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /overlaps roll/.test(d.message)));
});

/* ---------------- 26: Journey habitat gap ---------------- */

test('a Journey habitat gap fails', () => {
  const dir = buildFixture({
    journey: v => { v.habitat.splice(5, 1); },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /missing coverage/.test(d.message)));
});

/* ---------------- 27: duplicate Journey encounter roll ---------------- */

test('a duplicate Journey encounter roll fails', () => {
  const dir = buildFixture({
    journey: v => { v.encounter[2].roll = v.encounter[1].roll; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /duplicate roll/.test(d.message)));
});

/* ---------------- 28: missing Journey rumor roll ---------------- */

test('a missing Journey rumor roll fails', () => {
  const dir = buildFixture({
    journey: v => { v.rumors = v.rumors.filter(r => r.roll !== 50); },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /rumors table is missing roll 50/.test(d.message)));
});

/* ---------------- 29: sanctuary table missing one die result ---------------- */

test('a sanctuary table missing one die result fails', () => {
  const dir = buildFixture({
    journey: v => { const trade = v.sanctuary.find(s => s.key === 'trade'); trade.rows = trade.rows.filter(r => r.roll !== 5); },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /is missing roll 5/.test(d.message)));
});

/* ---------------- 30: duplicate name-element roll ---------------- */

test('a duplicate name-element roll fails', () => {
  const dir = buildFixture({
    journey: v => { v.nameElements[1].roll = v.nameElements[0].roll; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path.startsWith('$.nameElements') && /duplicate roll/.test(d.message)));
});

/* ---------------- 31: missing i18n key in one language ---------------- */

test('a missing i18n key in one language fails', () => {
  const dir = buildFixture({ i18n: v => { delete v.ru.type_traversal; } });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/i18n.json' && d.path === '$.ru.type_traversal'));
});

/* ---------------- 32: placeholder mismatch ---------------- */

test('a placeholder mismatch fails', () => {
  const dir = buildFixture({
    i18n: v => { v.en.count_showing = 'Showing {n} of {total}'; v.ru.count_showing = 'Показано {n}'; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => /Placeholders differ/.test(d.message) && d.path === '$.ru.count_showing'));
});

/* ---------------- 33: missing dynamic enum translation key ---------------- */

test('a missing dynamic enum translation key fails', () => {
  const dir = buildFixture({
    environments: v => { v.environments[0].biomes = ['drylands']; },
    // The default fixture's i18n already carries every biome_<id> key (its
    // Journey habitat table uses all eleven) — delete this one so the
    // environment's own use of "drylands" is what's actually under test.
    i18n: v => { delete v.en.biome_drylands; delete v.ru.biome_drylands; },
  });
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.path === '$.en.biome_drylands' || d.path === '$.ru.biome_drylands'));
});

/* ---------------- 34: missing required biome asset ---------------- */

test('a missing required biome asset fails', () => {
  const dir = buildFixture({
    environments: v => { v.environments[0].biomes = ['drylands']; },
    i18n: v => { v.en.biome_drylands = 'Drylands'; v.ru.biome_drylands = 'Пустоши'; },
  });
  // No img/biomes directory exists in this fixture at all.
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file.startsWith('img/biomes/drylands-') && /Missing biome art/.test(d.message)));
});

/* ---------------- 35: optional fields may be absent ---------------- */

test('optional fields may be absent without error', () => {
  const dir = buildFixture(); // lore, biomes, source, featured_adversaries, story_seeds, rawText all omitted
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
});

/* ---------------- 36: unknown additional fields are accepted ---------------- */

test('unknown additional fields on known objects are accepted', () => {
  const dir = buildFixture({
    environments: v => {
      v.environments[0].future_field = { anything: 'goes' };
      v.environments[0]._note = 'internal note';
    },
  });
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
});

/* ---------------- 37: multiline Markdown-style descriptions remain valid ---------------- */

test('multiline Markdown-style descriptions remain valid', () => {
  const markdown = 'Intro line.\n- **Critical Success:** Tick down 3\n- **Success with Hope:** Tick down 2\n\nA second paragraph with *emphasis* and a 1d4 roll.';
  const dir = buildFixture({
    environments: v => {
      v.environments[0].features = [{
        type: 'passive',
        name: bi('Countdown', 'Отсчёт'),
        description: bi(markdown, markdown),
      }];
    },
    i18n: v => { v.en.feature_passive = 'Passive'; v.ru.feature_passive = 'Пассивное'; },
  });
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
});

/* ---------------- 38: current production repository data passes ---------------- */

test('the current production repository data passes with zero errors', () => {
  const rootPath = path.join(__dirname, '..');
  const result = validateRepositoryData(rootPath);
  assert.equal(result.errorCount, 0, formatForFailure(result));
});

function formatForFailure(result) {
  return errorsOf(result).map(d => `${d.file} ${d.path}: ${d.message}`).join('\n');
}

/* ---------------- additional coverage: warnings don't block ---------------- */

test('a duplicate normalized environment display name is a warning, not an error', () => {
  const dir = buildFixture({
    environments: v => {
      v.environments.push(defaultEnvironment({ id: 'test-env-2', name: bi('Test Env', 'Тест 2') }));
    },
  });
  const result = validateRepositoryData(dir);
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
  assert.ok(warningsOf(result).some(d => /also used by environment/.test(d.message)));
});

test('diagnostics are sorted deterministically by file, path, then message', () => {
  const dir = buildFixture({
    environments: v => {
      v.environments[0].tier = 9;
      v.environments[0].type = 'nope';
    },
  });
  const a = validateRepositoryData(dir).diagnostics;
  const b = validateRepositoryData(dir).diagnostics;
  assert.deepEqual(a, b);
  for (let i = 1; i < a.length; i++) {
    const prevKey = `${a[i - 1].file}\u0000${a[i - 1].path}\u0000${a[i - 1].message}`;
    const key = `${a[i].file}\u0000${a[i].path}\u0000${a[i].message}`;
    assert.ok(prevKey <= key, 'diagnostics must be sorted by file, path, message');
  }
});

/* ---------------- normalizeItemKey parity with js/app.js ---------------- */

/** Pulls the live `normalizeItemKey` function body out of js/app.js by name
 * (balanced-brace scan) rather than requiring the whole file — app.js is a
 * browser script with top-level DOM calls that would throw under Node. This
 * is the "parity test" called for in CLAUDE.md: if the two implementations
 * drift, this test — not just code review — catches it. */
function extractFunctionSource(filePath, functionName) {
  const src = fs.readFileSync(filePath, 'utf8');
  const marker = `function ${functionName}(`;
  const start = src.indexOf(marker);
  assert.ok(start !== -1, `could not find function ${functionName} in ${filePath}`);
  const bodyStart = src.indexOf('{', start);
  let depth = 1, i = bodyStart + 1;
  while (depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(start, i);
}

test('normalizeItemKey matches the live implementation in js/app.js', () => {
  const appJsPath = path.join(__dirname, '..', 'js', 'app.js');
  const source = extractFunctionSource(appJsPath, 'normalizeItemKey');
  const liveNormalizeItemKey = new Function(`'use strict'; ${source}; return normalizeItemKey;`)();

  const samples = [
    'Nursewood', 'Nursewood Sap', "Liar's Bane", 'Ё-mail', 'Ёлка', 'ёлка',
    '  Spaced  Out  ', 'Punctuation!!! Here?', 'Дефис-слово', '', 'w62', 'МИКС-123',
  ];
  for (const s of samples) {
    assert.equal(normalizeItemKey(s), liveNormalizeItemKey(s), `mismatch for ${JSON.stringify(s)}`);
  }
});

/* ---------------- literal i18n key scan sanity ---------------- */

test('literal i18n key scan ignores dynamic prefix concatenation', () => {
  const keys = scanLiteralI18nKeys("t('type_' + env.type); t('plain_key'); t(cond ? 'branch_a' : 'branch_b'); t(kind === 'region' ? 'x' : 'y');");
  assert.ok(keys.includes('plain_key'));
  assert.ok(keys.includes('branch_a') && keys.includes('branch_b'));
  assert.ok(keys.includes('x') && keys.includes('y'));
  assert.ok(!keys.includes('type_'));
  assert.ok(!keys.includes('region'));
});

/* ---------------- Darkheart compatibility manifest (PD-097) ---------------- */

test('a fixture repository without data/darkheart-scenes.json is still valid (the file is optional)', () => {
  const result = validateRepositoryData(buildFixture());
  assert.equal(errorsOf(result).length, 0, messages(errorsOf(result)));
  assert.equal(result.darkheartCoverage, null);
});

test('a malformed data/darkheart-scenes.json fails the repository validation', () => {
  const dir = buildFixture();
  fs.writeFileSync(path.join(dir, 'data/darkheart-scenes.json'), '{ not json');
  const result = validateRepositoryData(dir);
  assert.ok(errorsOf(result).some(d => d.file === 'data/darkheart-scenes.json' && /invalid json/i.test(d.message)));
});

test('a manifest pointing at an unknown environment fails; an empty valid one passes', () => {
  const dir = buildFixture();
  writeJSON(dir, 'data/darkheart-scenes.json', { schema: 1, fingerprintVersion: 1, scenes: [], reviews: [{ envId: 'no-such-env', status: 'pending' }] });
  const bad = validateRepositoryData(dir);
  assert.ok(errorsOf(bad).some(d => d.file === 'data/darkheart-scenes.json' && /unknown environment/i.test(d.message)));
  writeJSON(dir, 'data/darkheart-scenes.json', { schema: 1, fingerprintVersion: 1, scenes: [], reviews: [{ envId: 'test-env', status: 'pending' }] });
  const ok = validateRepositoryData(dir);
  assert.equal(errorsOf(ok).filter(d => d.file === 'data/darkheart-scenes.json').length, 0);
  assert.equal(ok.darkheartCoverage.pending, 1);
});

test('PD-108: the Darkheart neutral top-up needs at least six adversaries of every tier', () => {
  const { validateDarkheartAffinity } = require('../scripts/validate-data.js');
  const tiers = new Map();
  const advs = {};
  for (const tier of [1, 2, 3, 4]) for (let i = 0; i < 6; i++) { const id = `n${tier}-${i}`; tiers.set(id, tier); advs[id] = ['neutral']; }
  const themes = { neutral: { name: { en: 'Neutral forest adversaries', ru: 'Нейтральные противники леса' }, related: [] } };
  const run = adversaries => { const d = []; validateDarkheartAffinity({ schema: 1, themes, adversaries }, 'aff.json', d, new Set(tiers.keys()), tiers); return d.filter(x => x.severity === 'error'); };
  assert.deepEqual(run(advs), []);
  const short = Object.assign({}, advs); delete short['n4-0'];
  const errs = run(short);
  assert.equal(errs.length, 1);
  assert.match(errs[0].message, /5 Tier 4 adversaries; at least 6/);
});

/* Roll outcomes are bullets: consecutive outcome sentences in one paragraph fail (.claude/rules/data.md). */
test('roll outcomes written as run-on prose fail; bullets, a single outcome and other prose pass', () => {
  const runWith = (en, ru) => validateRepositoryData(buildFixture({
    environments: v => {
      v.environments[0].features = [{ type: 'passive', name: bi('Gust', 'Порыв'), description: bi(en, ru) }];
    },
  }));
  const outcomeErrors = r => errorsOf(r).filter(d => /roll outcomes/.test(d.message)).map(d => d.path);
  const prose = runWith('Make an Agility Roll. On a success, take half. On a failure, take 2d6.', 'Бросок. При успехе половина. При провале 2d6.');
  assert.deepEqual(outcomeErrors(prose).sort(), ['$.environments[0].features[0].description.en', '$.environments[0].features[0].description.ru']);
  const hopeFear = runWith('Roll. With Hope, gain a clue. With Fear, lose one.', 'Бросок. С Надеждой — подсказка. Со Страхом — потеря.');
  assert.equal(outcomeErrors(hopeFear).length, 2);
  const bullets = runWith('Make an Agility Roll.\n- **On a success,** take half.\n- **On a failure,** take 2d6.', 'Бросок.\n- **При успехе** половина.\n- **При провале** 2d6.');
  assert.deepEqual(outcomeErrors(bullets), []);
  const single = runWith('Roll. On a success, gain Hope. Then the wind drops.', 'Бросок. При успехе Надежда. Ветер стихает.');
  assert.deepEqual(outcomeErrors(single), []);
});
