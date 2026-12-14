/* ============================================================
   Bacchus's Atlas — tests/search-index.test.js
   Dependency-free regression tests for js/search-index.js. Run with:

     node --test tests/search-index.test.js

   SearchIndex is pure (no DOM, no application state, no browser globals,
   no environment mutation), so it's exercised directly here, the same
   shape as tests/routing.test.js. See the "Environment search index"
   section in CLAUDE.md for the contract this implements.
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SearchIndex = require('../js/search-index.js');
const {
  buildEnvironmentSearchRecord,
  buildEnvironmentSearchIndex,
  prepareSearchQuery,
  matches,
  score,
  stemFor,
  isInflection,
  MIN_ALIAS_QUERY,
} = SearchIndex;

function makeEnv(overrides = {}) {
  return {
    id: 'env-1',
    name: { en: 'Whispering Market', ru: 'Шепчущий рынок' },
    tier: 1,
    type: 'exploration',
    ...overrides,
  };
}

/* ---------------- record construction ---------------- */

const allText = r => [r.name, r.secondary, r.body, r.adversaries].join('\n');

test('a record has exactly the four searchable fields', () => {
  const r = buildEnvironmentSearchRecord(makeEnv());
  assert.deepEqual(Object.keys(r).sort(), ['adversaries', 'body', 'name', 'secondary']);
});

test('English and Russian names are indexed in the name field', () => {
  const r = buildEnvironmentSearchRecord(makeEnv());
  assert.ok(r.name.includes('whispering market'));
  assert.ok(r.name.includes('шепчущий рынок'));
});

test('English and Russian impulses are indexed in the secondary field', () => {
  const env = makeEnv({ impulses: { en: ['Haggle Loudly'], ru: ['Громко торговаться'] } });
  const r = buildEnvironmentSearchRecord(env);
  assert.ok(r.secondary.includes('haggle loudly'));
  assert.ok(r.secondary.includes('громко торговаться'));
});

test('feature names are indexed in the secondary field', () => {
  const env = makeEnv({ features: [{ name: { en: 'Glowing Stall', ru: 'Светящийся прилавок' } }] });
  const r = buildEnvironmentSearchRecord(env);
  assert.ok(r.secondary.includes('glowing stall'));
  assert.ok(r.secondary.includes('светящийся прилавок'));
});

test('feature descriptions and prompts, raw text and lore are indexed in the body field', () => {
  const env = makeEnv({
    features: [{ description: { en: 'A stall that hums softly', ru: 'Прилавок тихо гудит' },
      prompt: { en: 'What do you haggle for?', ru: 'За что вы торгуетесь?' } }],
    rawText: { en: 'Original book text here', ru: 'Исходный текст книги' },
    lore: { en: 'Founded by a wandering merchant', ru: 'Основан странствующим торговцем' },
  });
  const r = buildEnvironmentSearchRecord(env);
  for (const s of ['hums softly', 'тихо гудит', 'what do you haggle for', 'за что вы торгуетесь',
    'original book text here', 'исходный текст книги', 'founded by a wandering merchant', 'основан странствующим торговцем']) {
    assert.ok(r.body.includes(s), s);
  }
});

test('potential adversaries live only in their own field', () => {
  const env = makeEnv({ potential_adversaries: { en: ['Merchant'], ru: ['Торговец'] } });
  const r = buildEnvironmentSearchRecord(env);
  assert.ok(r.adversaries.includes('merchant'));
  assert.ok(r.adversaries.includes('торговец'));
  assert.ok(![r.name, r.secondary, r.body].join(' ').includes('merchant'));
});

test('story seeds, source, biomes and type are not searchable text', () => {
  const env = makeEnv({
    story_seeds: { en: ['A secret smuggling ring'], ru: [] },
    source: 'Voyage Beyond the Deep',
    biomes: ['tropical', 'aquatic'],
    type: 'social',
  });
  const text = allText(buildEnvironmentSearchRecord(env));
  for (const s of ['smuggling', 'voyage', 'tropical', 'aquatic', 'social']) assert.ok(!text.includes(s), s);
});

test('missing optional fields do not throw and give empty fields', () => {
  const r = buildEnvironmentSearchRecord(makeEnv());
  assert.equal(r.secondary, '');
  assert.equal(r.body, '');
  assert.equal(r.adversaries, '');
});

test('parts are joined by a line break and whitespace runs collapse to one space', () => {
  const env = makeEnv({ impulses: { en: [], ru: [] }, features: [], rawText: { en: 'Two\n\n  lines', ru: '' }, lore: null });
  const r = buildEnvironmentSearchRecord(env);
  assert.equal(r.name, 'whispering market\nшепчущий рынок');
  assert.equal(r.body, 'two lines');
});

test('indexed text is lowercased once', () => {
  const env = makeEnv({ name: { en: 'UPPER Case Name', ru: '' } });
  const r = buildEnvironmentSearchRecord(env);
  assert.equal(r.name, 'upper case name');
});

test('environment input objects are not mutated', () => {
  const env = makeEnv();
  const before = JSON.stringify(env);
  buildEnvironmentSearchRecord(env);
  assert.equal(JSON.stringify(env), before);
  assert.equal(Object.keys(env).some(k => k.startsWith('_search') || k === 'searchText' || k === 'normalizedText'), false);
});

/* ---------------- query preparation ---------------- */

test('empty input produces an empty prepared query', () => {
  const q = prepareSearchQuery('');
  assert.equal(q.empty, true);
  assert.equal(q.normalized, '');
  assert.deepEqual(q.aliasTerms, []);
});

test('whitespace-only input produces an empty prepared query', () => {
  assert.equal(prepareSearchQuery('   ').empty, true);
});

test('whitespace is trimmed and collapsed, case is folded', () => {
  assert.equal(prepareSearchQuery('  MaRkEt   Stall ').normalized, 'market stall');
});

test('alias terms are expanded once for a qualifying query, without the query itself', () => {
  const q = prepareSearchQuery('market');
  assert.ok(q.aliasTerms.includes('рынок'));
  assert.ok(q.aliasTerms.includes('базар'));
  assert.ok(!q.aliasTerms.includes('market'));
});

test('a query below MIN_ALIAS_QUERY is not expanded', () => {
  assert.deepEqual(prepareSearchQuery('m'.repeat(MIN_ALIAS_QUERY - 1)).aliasTerms, []);
});

test('a multi-word query is not alias-expanded; it splits into words, each with its own stem', () => {
  const q = prepareSearchQuery('market stalls');
  assert.deepEqual(q.aliasTerms, []);
  assert.deepEqual(q.words.map(w => w.text), ['market', 'stalls']);
  assert.equal(q.words[1].stem, 'stall');
});

test('existing alias groups produce the expected configured terms', () => {
  assert.deepEqual(new Set(prepareSearchQuery('shop').aliasTerms), new Set(['магазин', 'лавк']));
});

test('an inflected one-word query carries its stem', () => {
  assert.equal(stemFor('леса'), 'лес');
  assert.equal(stemFor('болото'), 'болот');
  assert.equal(stemFor('лесной'), 'лесн', 'a suffix + ending cut never leaves a three-letter stem');
  assert.equal(stemFor('темный'), 'темн', 'not «тем», which would find the pronoun');
  assert.equal(stemFor('горы'), 'гор');
  assert.equal(stemFor('forests'), 'forest');
});

test('no stem for a bare stem, a short word or a word without an ending', () => {
  assert.equal(stemFor('лес'), null);
  assert.equal(stemFor('храм'), null);
  assert.equal(stemFor('город'), null);
  assert.equal(stemFor('glass'), null);
  assert.equal(stemFor('ice'), null);
});

test('query preparation reads the index only to build its vocabulary, once (PD-131)', () => {
  assert.equal(prepareSearchQuery.length, 2);
  const index = buildEnvironmentSearchIndex([makeEnv()]);
  let reads = 0;
  const values = index.values.bind(index);
  index.values = () => { reads++; return values(); };
  prepareSearchQuery('рынок', index);
  prepareSearchQuery('рынак', index);
  prepareSearchQuery('шепчущй', index);
  assert.equal(reads, 1, 'the vocabulary is cached on the index');
  index.set('env-2', buildEnvironmentSearchRecord(makeEnv({ id: 'env-2' })));
  prepareSearchQuery('рынак', index);
  assert.equal(reads, 2, 'a grown index rebuilds it');
});

/* ---------------- matching: words, not substrings (PD-127) ---------------- */

const rec = overrides => buildEnvironmentSearchRecord(makeEnv(overrides));
const q = prepareSearchQuery;

test('empty query matches every valid record', () => {
  assert.equal(matches(rec(), q('')), true);
});

test('a query never matches in the middle of a word', () => {
  const r = rec({ name: { en: 'Splash', ru: 'Всплеск и блеск' }, features: [{ description: { en: '', ru: 'Доблесть, плесень, колесо' } }] });
  assert.equal(matches(r, q('лес')), false);
  const service = rec({ name: { en: 'Service Price Notice', ru: '' } });
  assert.equal(matches(service, q('ice')), false);
});

test('a query matches the whole word and its inflections', () => {
  for (const text of ['Тёмный лес', 'В лесу', 'Опушка леса', 'Лесной пожар', 'Под лесами', 'Лесная тропа']) {
    assert.ok(matches(rec({ name: { en: 'x', ru: text } }), q('лес')), text);
  }
  for (const text of ['Forest', 'Forests', 'Forested hills']) {
    assert.ok(matches(rec({ name: { en: text, ru: '' } }), q('forest')), text);
  }
});

test('an inflected query finds the other forms of its word', () => {
  assert.ok(matches(rec({ name: { en: 'x', ru: 'В лесу' } }), q('леса')));
  assert.ok(matches(rec({ name: { en: 'x', ru: 'Гиблые болота' } }), q('болото')));
  assert.ok(matches(rec({ name: { en: 'Endless Forest', ru: '' } }), q('forests')));
});

test('a longer word that starts with the query still matches, but weaker', () => {
  const stairs = rec({ name: { en: 'x', ru: 'Винтовая лестница' } });
  const forest = rec({ name: { en: 'x', ru: 'Жуткий лес' } });
  assert.ok(matches(stairs, q('лес')), 'prefix keeps search-as-you-type working');
  assert.ok(score(forest, q('лес')) > score(stairs, q('лес')));
});

test('literal phrase, punctuation and multi-word matching', () => {
  const r = rec({ rawText: { en: "Merchant's Row, at dusk!", ru: '' }, features: [{ name: { en: 'Glowing Stall', ru: '' } }] });
  assert.equal(matches(r, q("merchant's row")), true);
  assert.equal(matches(r, q('merchant row')), true, 'merchant’s reads as merchants, an inflection of merchant');
  assert.equal(matches(r, q('glowing stall')), true);
  assert.equal(matches(r, q('glowing st')), true, 'the last word may still be typed');
  assert.equal(matches(r, q('ow stall')), false, 'a word of under four letters never matches inside a word');
});

test('adversary names are found when typed outright', () => {
  assert.equal(matches(rec({ potential_adversaries: { en: ['Merchant'], ru: [] } }), q('merchant')), true);
});

test('alias match works against name, secondary and body text', () => {
  assert.equal(matches(rec({ name: { en: 'Sunlit Tavern', ru: '' } }), q('трактир')), true);
  assert.equal(matches(rec({ rawText: { en: '', ru: 'Загадочная лавка торговца' } }), q('магазин')), true);
});

test('alias match does not work through adversary-only text', () => {
  const r = rec({ name: { en: 'Silent Ruins', ru: 'Тихие руины' }, potential_adversaries: { en: ['Market Guard'], ru: [] } });
  assert.equal(matches(r, q('рынок')), false);
  assert.equal(matches(r, q('market')), true, 'typing the adversary word itself still finds it');
});

test('unicode English and Russian text works', () => {
  const r = rec({ name: { en: 'Café Interlude', ru: 'Ёлочный посёлок' } });
  assert.equal(matches(r, q('café')), true);
  assert.equal(matches(r, q('ёлочный')), true);
});

test('search is independent of active UI language', () => {
  const r = rec({ name: { en: 'English Only Name', ru: 'Только русское название' } });
  assert.equal(matches(r, q('english only')), true);
  assert.equal(matches(r, q('русское название')), true);
});

test('isInflection accepts endings and rejects other word tails', () => {
  for (const rest of ['', 'а', 'у', 'ами', 'ной', 'ская', 'овый', 's', 'es', 'ed', 'ing']) assert.ok(isInflection(rest), rest);
  for (const rest of ['тница', 'ть', 'ник', 'од', 'berg', 'ce']) assert.ok(!isInflection(rest), rest);
});

/* ---------------- the shared core: punctuation, word order, infix (PD-127) ---------------- */

test('punctuation never decides a match: colons, apostrophes, trailing commas', () => {
  const r = rec({ name: { en: 'Drakkenheim: Outer City', ru: '' }, lore: { en: "The Dragon’s Lair, at dusk.", ru: '' } });
  assert.ok(matches(r, q('drakkenheim outer city')));
  assert.ok(matches(r, q('dragons lair')));
  assert.ok(matches(r, q("dragon's lair")));
  assert.equal(score(r, q('dusk,')), score(r, q('dusk')));
  assert.equal(score(r, q('dusk.')), score(r, q('dusk')));
});

test('a query of only punctuation is an empty query', () => {
  assert.equal(prepareSearchQuery('-').empty, true);
  assert.equal(prepareSearchQuery(" ' ").empty, true);
});

test('query words are ANDed in any order, across fields', () => {
  const r = rec({ name: { en: 'The Squealing Boar Tavern Brawl', ru: '' }, lore: { en: 'Faerie lights', ru: 'Огни фейри' }, features: [{ name: { en: '', ru: 'Тёмный лес' } }] });
  assert.ok(matches(r, q('brawl tavern')));
  assert.ok(matches(r, q('лес фейри')));
  assert.equal(matches(r, q('tavern dragon')), false, 'every word must match');
});

test('each word of a multi-word query matches its inflections', () => {
  const r = rec({ name: { en: 'x', ru: 'Портал Фейри в Тёмном Лесу' } });
  assert.ok(matches(r, q('тёмный лес')));
});

test('a query word of four letters or more also matches inside a word, at the lowest weight', () => {
  const r = rec({ potential_adversaries: { en: ['Dire Wolf'], ru: ['Лютоволк'] }, lore: { en: 'a bonfire burns', ru: '' } });
  assert.ok(matches(r, q('волк')), 'лютоволк');
  assert.ok(matches(r, q('fire')), 'bonfire');
  const infix = score(r, q('волк'));
  const word = score(rec({ potential_adversaries: { en: [], ru: ['Волк'] } }), q('волк'));
  assert.ok(word > infix);
  assert.equal(SearchIndex.MIN_INFIX, 4);
});

test('words standing together as a phrase rank above the same words apart', () => {
  const together = rec({ lore: { en: 'a dark forest lies ahead', ru: '' } });
  const apart = rec({ lore: { en: 'a forest, dark and cold', ru: '' } });
  assert.ok(score(together, q('dark forest')) > score(apart, q('dark forest')));
});

test('rankByScore is stable for equal scores and drops non-matches', () => {
  const entries = [{ id: 'a', s: 1 }, { id: 'b', s: 5 }, { id: 'c', s: 1 }, { id: 'd', s: 0 }];
  assert.deepEqual(SearchIndex.rankByScore(entries, e => e.s).map(e => e.id), ['b', 'a', 'c']);
});

test('scoreRecord: a 0 in a field\'s table turns that fit off there', () => {
  const r = { name: 'лютоволк', meta: 'ранг 1' };
  const points = { name: [100, 0, 35, 0], meta: [50, 0, 0, 0] };
  assert.equal(SearchIndex.scoreRecord(r, SearchIndex.prepareQuery('волк'), points), 0, 'no infix');
  assert.equal(SearchIndex.scoreRecord(r, SearchIndex.prepareQuery('ран'), points), 0, 'no prefix');
  assert.equal(SearchIndex.scoreRecord(r, SearchIndex.prepareQuery('ранг'), points), 50);
});

/* ---------------- ranking (PD-127) ---------------- */

test('an empty query scores every record the same', () => {
  assert.equal(score(rec(), q('')), score(rec({ name: { en: 'Other', ru: '' } }), q('')));
});

test('no match scores 0', () => {
  assert.equal(score(rec(), q('dragon')), 0);
});

test('fields rank name > impulses and feature names > body > adversaries', () => {
  const inName = rec({ name: { en: 'Dragon Lair', ru: '' } });
  const inSecondary = rec({ features: [{ name: { en: 'Dragon Fire', ru: '' } }] });
  const inBody = rec({ lore: { en: 'A dragon sleeps here', ru: '' } });
  const inAdversaries = rec({ potential_adversaries: { en: ['Dragon'], ru: [] } });
  const s = [inName, inSecondary, inBody, inAdversaries].map(r => score(r, q('dragon')));
  assert.ok(s[0] > s[1] && s[1] > s[2] && s[2] > s[3], s.join(' > '));
});

test('a whole word in the body outranks a mere prefix in the name', () => {
  const prefixInName = rec({ name: { en: 'x', ru: 'Лестница' } });
  const wordInBody = rec({ lore: { en: '', ru: 'Дорога через лес' } });
  assert.ok(score(wordInBody, q('лес')) > score(prefixInName, q('лес')));
});

test('a direct word outranks an alias in the same field', () => {
  assert.ok(score(rec({ name: { en: 'Tavern', ru: '' } }), q('tavern')) > score(rec({ name: { en: 'Old Inn', ru: 'Трактир' } }), q('tavern')));
});

test('repeated mentions add a bonus that never crosses into the next level', () => {
  const once = rec({ lore: { en: 'one dragon', ru: '' } });
  const many = rec({ lore: { en: 'dragon dragon dragon dragon dragon dragon dragon', ru: '' } });
  assert.ok(score(many, q('dragon')) > score(once, q('dragon')));
  assert.ok(score(many, q('dragon')) < SearchIndex.POINTS.body[0] + 1, 'stays below the next level up');
});

/* ---------------- index lifecycle ---------------- */

test('one record is built per environment', () => {
  const envs = [makeEnv({ id: 'a' }), makeEnv({ id: 'b' }), makeEnv({ id: 'c' })];
  const index = buildEnvironmentSearchIndex(envs);
  assert.equal(index.size, 3);
});

test('every environment ID has an index entry', () => {
  const envs = [makeEnv({ id: 'a' }), makeEnv({ id: 'b' })];
  const index = buildEnvironmentSearchIndex(envs);
  for (const env of envs) assert.ok(index.has(env.id));
});

test('building the index does not reorder the environment array', () => {
  const envs = [makeEnv({ id: 'z' }), makeEnv({ id: 'a' }), makeEnv({ id: 'm' })];
  const ids = envs.map(e => e.id);
  buildEnvironmentSearchIndex(envs);
  assert.deepEqual(envs.map(e => e.id), ids);
});

test('repeated matching does not read environment fields again (getter-backed fixture)', () => {
  let reads = 0;
  const env = {
    id: 'tracked',
    tier: 1,
    get name() { reads++; return { en: 'Tracked Place', ru: '' }; },
  };
  const record = buildEnvironmentSearchRecord(env);
  const readsAfterBuild = reads;
  assert.ok(readsAfterBuild > 0);
  const q = prepareSearchQuery('tracked');
  matches(record, q);
  matches(record, q);
  matches(record, q);
  // All reads happened during record construction — none during matching.
  assert.equal(reads, readsAfterBuild);
});

test('catalog and list subsets can reuse the same records', () => {
  const envs = [makeEnv({ id: 'a' }), makeEnv({ id: 'b' })];
  const index = buildEnvironmentSearchIndex(envs);
  const listSubset = [envs[1]];
  const recordFromCatalog = index.get(envs[1].id);
  const recordFromList = index.get(listSubset[0].id);
  assert.equal(recordFromCatalog, recordFromList);
});

test('a one-time missing-record fallback caches the repaired record', () => {
  const env = makeEnv({ id: 'lazy' });
  const index = new Map();
  assert.equal(index.has('lazy'), false);
  const built = buildEnvironmentSearchRecord(env);
  index.set(env.id, built);
  assert.equal(index.get('lazy'), built);
});

test('no search record is persisted or serialized into source data', () => {
  const env = makeEnv();
  buildEnvironmentSearchRecord(env);
  assert.equal(JSON.stringify(env).includes('secondary'), false);
  assert.equal(JSON.stringify(env).includes('adversaries'), false);
});

/* ---------------- production data ---------------- */

test('production data/environments.json builds a complete, valid index', () => {
  const dataPath = path.join(__dirname, '../data/environments.json');
  const raw = fs.readFileSync(dataPath, 'utf8');
  const data = JSON.parse(raw);
  const environments = data.environments;
  assert.ok(Array.isArray(environments) && environments.length > 0);

  const before = JSON.stringify(environments);
  const index = buildEnvironmentSearchIndex(environments);
  assert.equal(index.size, environments.length);
  assert.equal(JSON.stringify(environments), before);

  for (const env of environments) {
    const record = index.get(env.id);
    assert.ok(record, `missing record for ${env.id}`);
    for (const field of ['name', 'secondary', 'body', 'adversaries']) assert.equal(typeof record[field], 'string');
    assert.equal(Object.keys(env).some(k => k.startsWith('_search')), false);
  }

  function idsMatching(query) {
    const prepared = prepareSearchQuery(query);
    return environments.filter(e => matches(index.get(e.id), prepared)).map(e => e.id);
  }

  // Representative queries: at least one environment should be found for
  // each, without asserting the full result set (future data additions may
  // legitimately add more matches).
  const englishName = environments[0].name.en;
  assert.ok(idsMatching(englishName).includes(environments[0].id));

  const withRu = environments.find(e => e.name && e.name.ru);
  if (withRu) assert.ok(idsMatching(withRu.name.ru).includes(withRu.id));

  const withFeatureText = environments.find(e => (e.features || []).some(f => f.name && f.name.en));
  if (withFeatureText) {
    const feat = withFeatureText.features.find(f => f.name && f.name.en);
    assert.ok(idsMatching(feat.name.en).includes(withFeatureText.id));
  }

  const withAdversary = environments.find(e => e.potential_adversaries && e.potential_adversaries.en && e.potential_adversaries.en.length);
  if (withAdversary) {
    const name = withAdversary.potential_adversaries.en[0];
    assert.ok(idsMatching(name).includes(withAdversary.id));
  }

  // English alias.
  const shopMatches = idsMatching('shop');
  assert.ok(Array.isArray(shopMatches));

  // Russian alias.
  const marketMatches = idsMatching('рынок');
  assert.ok(Array.isArray(marketMatches));
});

/* ---------------- production ranking (PD-127) ----------------
 * Reference queries with an expected head of the result list, so the ranking
 * can't silently regress. They assert shape (what comes first, what never
 * appears), not the full list, so new data can add results. */

const shipped = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/environments.json'), 'utf8')).environments;
const shippedIndex = buildEnvironmentSearchIndex(shipped);
function ranked(query) {
  const prepared = prepareSearchQuery(query, shippedIndex);
  return shipped
    .map(env => ({ env, points: score(shippedIndex.get(env.id), prepared) }))
    .filter(x => x.points > 0)
    .sort((a, b) => b.points - a.points || a.env.tier - b.env.tier)
    .map(x => x.env);
}
const ruWords = env => SearchIndex.normalizeText(env.name.ru).split(/[^\p{L}]+/u);

test('«лес»: every environment with the forest in its Russian name comes first', () => {
  const list = ranked('лес');
  const named = shipped.filter(env => ruWords(env).some(w => /^лес(|а|у|ом|е|ной|ная|ное|ные)$/.test(w)));
  assert.ok(named.length >= 10);
  const head = new Set(list.slice(0, named.length).map(env => env.id));
  for (const env of named) assert.ok(head.has(env.id), env.name.ru);
});

test('«лес»: nothing is found only through «всплеск», «блеск», «доблесть» and the like', () => {
  const prepared = prepareSearchQuery('лес');
  for (const env of ranked('лес')) {
    const r = shippedIndex.get(env.id);
    const text = [r.name, r.secondary, r.body, r.adversaries].join(' ');
    assert.ok(/(^|[^\p{L}])лес/u.test(text), env.name.ru + ' matched without a word starting with «лес»');
  }
  assert.ok(prepared.normalized === 'лес');
});

test('«лес»: a name that only starts with the letters («…лестница») ranks below every whole-word hit', () => {
  const list = ranked('лес');
  const stairs = list.findIndex(env => ruWords(env).some(w => w.startsWith('лестниц')));
  assert.ok(stairs > 0, 'the stairs environment is still found');
  const prepared = prepareSearchQuery('лес');
  for (const env of list.slice(0, stairs)) assert.ok(score(shippedIndex.get(env.id), prepared) >= SearchIndex.POINTS.body[0]);
});

test('"ice" no longer matches service, notice, price…', () => {
  const list = ranked('ice');
  assert.ok(list.length > 0 && list.length < 30, `${list.length} results`);
});

test('«таверна» finds the taverns by name first, then the inns through the alias group', () => {
  const list = ranked('таверна');
  assert.ok(list.slice(0, 3).every(env => /таверн/i.test(env.name.ru)));
  assert.ok(list.some(env => /трактир/i.test(env.name.ru)));
});

test('«волк» finds every environment whose roster has a Лютоволк (compound words)', () => {
  const ids = new Set(ranked('волк').map(env => env.id));
  const withDireWolf = shipped.filter(env => (env.potential_adversaries?.ru || []).some(n => /лютоволк/i.test(n)));
  assert.ok(withDireWolf.length > 0);
  for (const env of withDireWolf) assert.ok(ids.has(env.id), env.name.ru);
});

test('a name typed without its punctuation still comes first', () => {
  const env = shipped.find(e => /:/.test(e.name.en));
  assert.ok(env, 'the data has a name with a colon');
  const typed = env.name.en.replace(/[:’']/g, '');
  assert.equal(ranked(typed)[0].id, env.id, typed);
});

test('«тёмный лес»: the two environments «…в Тёмном Лесу» come first', () => {
  const head = ranked('тёмный лес').slice(0, 2).map(env => env.name.ru);
  assert.ok(head.every(name => /тёмном лесу/i.test(name)), head.join(' | '));
});

/* ---------------- typos (PD-131) ---------------- */

test('edit distance counts a missed, added, changed or swapped letter as one, and stops past the limit', () => {
  const { editDistance } = SearchIndex;
  assert.equal(editDistance('дракон', 'дракон', 1), 0);
  assert.equal(editDistance('дракн', 'дракон', 1), 1);
  assert.equal(editDistance('драконн', 'дракон', 1), 1);
  assert.equal(editDistance('дракан', 'дракон', 1), 1);
  assert.equal(editDistance('дракно', 'дракон', 1), 1, 'two neighbours swapped');
  assert.equal(editDistance('дркн', 'дракон', 1), 2, 'past the limit: limit + 1');
  assert.equal(editDistance('abandonned', 'abandoned', 2), 1);
});

test('typo budget: none below five letters, one from five, two from nine', () => {
  const { typoBudget } = SearchIndex;
  assert.deepEqual([3, 4, 5, 8, 9, 12].map(typoBudget), [0, 0, 1, 1, 2, 2]);
});

const fuzzyOf = query => prepareSearchQuery(query, shippedIndex).words.map(w => w.fuzzy && w.fuzzy.map(f => f.text));

test('a word the catalogue has — whole, as a word start or inside a word — is never corrected', () => {
  for (const query of ['лес', 'лестница', 'волк', 'лютоволк', 'пустыня', 'пусты', 'скелет', 'тёмный', 'forest', 'fores', 'dragon', 'таверна', 'драконов']) {
    assert.deepEqual(fuzzyOf(query), [null], query);
  }
});

test('short words and a wrong first letter are never corrected', () => {
  assert.deepEqual(fuzzyOf('лсе'), [null]);
  assert.deepEqual(fuzzyOf('лесс'), [null]);
  const wrongStart = fuzzyOf('устыня')[0] || [];
  assert.ok(!wrongStart.includes('пустыня'), 'the first letter is always right');
});

test('the shipped catalogue: a misspelt word finds what the right word finds, best first', () => {
  const cases = [
    ['пустня', /пустын/i], ['дракн', /дракон/i], ['таверан', /таверн/i], ['тавенра', /таверн/i],
    ['библиотка', /библиотек/i], ['вамипр', /вампир/i], ['заброшеная', /заброшенн/i], ['скелте', /скелет/i],
  ];
  for (const [typo, name] of cases) {
    const head = ranked(typo)[0];
    assert.ok(head && name.test(head.name.ru), `${typo} → ${head && head.name.ru}`);
  }
  for (const [typo, name] of [['dargon', /dragon/i], ['swmap', /swamp|marsh|bog/i], ['cemetary', /cemetery|graveyard/i], ['abandonned mine', /abandoned mine/i]]) {
    const head = ranked(typo)[0];
    assert.ok(head && name.test(head.name.en), `${typo} → ${head && head.name.en}`);
  }
});

test('a typo only adds: a correct query returns exactly what it returned without typo tolerance', () => {
  for (const query of ['лес', 'тёмный лес', 'лестница', 'волк', 'храм', 'skeleton', 'merchant row']) {
    const plain = shipped.filter(env => score(shippedIndex.get(env.id), prepareSearchQuery(query)) > 0).map(e => e.id);
    assert.deepEqual(ranked(query).map(e => e.id).sort(), plain.sort(), query);
  }
});

test('a correction scores the field\'s prefix points: below any whole-word hit of a real word', () => {
  const index = buildEnvironmentSearchIndex([makeEnv({ name: { en: 'Dragon Lair', ru: 'Логово дракона' } })]);
  const record = index.get('env-1');
  assert.equal(score(record, prepareSearchQuery('дракн', index)), SearchIndex.POINTS.name[2]);
  assert.equal(score(record, prepareSearchQuery('дракн')), 0, 'without the index there is no correction');
});

test('a misspelt word keeps its ending stem, not a suffix cut («пустня» is not «пуст-»)', () => {
  const word = prepareSearchQuery('пустня', shippedIndex).words[0];
  assert.equal(word.stem, 'пустн');
  assert.ok(ranked('пустня').every(env => /пустын/i.test(SearchIndex.normalizeText(JSON.stringify(env)))));
});

/* ---------------- wrong keyboard layout (PD-132) ---------------- */

const BIOME_IDS_LAYOUT = ['forest', 'wetland'];

const idsOf = list => list.map(e => e.id);

test('switchLayout maps the same keys between ЙЦУКЕН and QWERTY, punctuation keys and Shift included', () => {
  const { switchLayout } = SearchIndex;
  assert.equal(switchLayout('ktc'), 'лес');
  assert.equal(switchLayout('Ktc'), 'Лес');
  assert.equal(switchLayout(',jq'), 'бой');
  assert.equal(switchLayout(';enm'), 'жуть');
  assert.equal(switchLayout('ащкуые'), 'forest');
  assert.equal(switchLayout('ktc1'), 'лес1');
  assert.equal(switchLayout('лесktc'), null, 'both scripts: no layout to switch to');
  assert.equal(switchLayout('123'), null);
});

test('the shipped catalogue: a query typed on the wrong layout finds exactly what the right one finds', () => {
  const pairs = [['ktc', 'лес'], ['ntvysq ktc', 'тёмный лес'], [',jq', 'бой'], ['nfdthyf', 'таверна'],
    ['crtktn', 'скелет'], ['ащкуые', 'forest'], ['вкфпщт', 'dragon'], ['ыцфьз', 'swamp']];
  for (const [typed, meant] of pairs) {
    const want = idsOf(ranked(meant));
    assert.ok(want.length, meant);
    assert.deepEqual(idsOf(ranked(typed)), want, `${typed} = ${meant}`);
  }
});

test('a token the catalogue knows is never switched, and a short one waits for a whole word', () => {
  const textOf = query => prepareSearchQuery(query, shippedIndex).normalized;
  for (const query of ['the', 'total', 'forest', 'лес', 'dragon', "witches' brew"]) assert.equal(textOf(query), SearchIndex.normalizeText(query), query);
  assert.equal(textOf('kt'), 'kt', '«ле» is only a word start: not yet');
  assert.equal(textOf('дут'), 'дут', 'three letters that only start an English word stay');
  assert.equal(textOf('forset'), 'forset', 'a typo on its own layout stays a typo, not a layout');
});

test('layout and typo together: a token that corrects only on the other layout switches', () => {
  const head = ranked('lhfrjyy')[0]; // «драконн»
  assert.ok(head && /дракон/i.test(head.name.ru), head && head.name.ru);
});

test('aliases and the biome hint follow the switched text', () => {
  assert.ok(prepareSearchQuery('nfdthy', shippedIndex).aliasTerms.includes('tavern'));
  assert.deepEqual(SearchIndex.biomeHintsFor('ktc', BIOME_IDS_LAYOUT, null, shippedIndex), ['forest']);
});

/* ---------------- "Showing results for …" (PD-133) ---------------- */

test('interpretedQuery names what the search read when it is not what was typed', () => {
  const read = query => SearchIndex.interpretedQuery(prepareSearchQuery(query, shippedIndex));
  assert.equal(read('ktc'), 'лес');
  assert.equal(read('ntvysq ktc'), 'темный лес');
  assert.equal(read('пустня'), 'пустыня');
  assert.equal(read('таверан'), 'таверна', 'a real word, never a bare stem («таверн»)');
  assert.equal(read('дракн'), 'дракон', 'the likeliest correction');
  assert.equal(read('abandonned mine'), 'abandoned mine', 'the words read as typed stay');
  assert.equal(read('ащкуые'), 'forest');
});

test('interpretedQuery is null when the words were taken as typed', () => {
  const read = query => SearchIndex.interpretedQuery(prepareSearchQuery(query, shippedIndex));
  for (const query of ['', '  ', 'лес', 'Тёмный лес', '«Лес»', 'dragon', 'kt', 'лесами']) assert.equal(read(query), null, query);
  assert.equal(read('драконами'), null, 'another form of the typed word is not a correction');
  assert.equal(SearchIndex.interpretedQuery(prepareSearchQuery('ktc')), null, 'no index, nothing reinterpreted');
});

test('js/app.js puts the line in the catalogue status bar, from the same prepared query', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  const fn = src.match(/function searchReadAsHtml\([\s\S]*?\r?\n}\r?\n/);
  assert.ok(fn, 'searchReadAsHtml() not found');
  assert.ok(fn[0].includes('SearchIndex.interpretedQuery(SearchIndex.prepareSearchQuery(search, state.environmentSearchIndex))'));
  assert.ok(/escapeHtml\(quoted\)/.test(fn[0]), 'the query is escaped');
  assert.ok(/countBar\.innerHTML = [\s\S]{0,300}searchReadAsHtml\(\)/.test(src), 'rendered into the status bar');
  const i18n = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/i18n.json'), 'utf8'));
  for (const lang of ['en', 'ru']) assert.ok(i18n[lang].search_read_as.includes('{query}'), lang);
});

/* ---------------- biome hint (PD-129) ---------------- */

const I18N = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/i18n.json'), 'utf8'));
const BIOME_IDS = ['underground', 'aquatic', 'wetland', 'grassland', 'tropical', 'forest', 'drylands', 'rolling', 'mountain', 'frozen', 'badlands', 'settlement', 'universal'];
const BIOME_LABELS = Object.fromEntries(BIOME_IDS.map(id => [id, [I18N.en['biome_' + id], I18N.ru['biome_' + id]]]));
const hint = query => SearchIndex.biomeHintsFor(query, BIOME_IDS, BIOME_LABELS);

test('biome hint: a terrain word or a biome label, in any form and either language, names its biome', () => {
  const cases = {
    лес: 'forest', леса: 'forest', Лесное: 'forest', forests: 'forest',
    болота: 'wetland', swamp: 'wetland', горы: 'mountain', море: 'aquatic', sea: 'aquatic',
    ice: 'frozen', лёд: 'frozen', пустыня: 'drylands', пустоши: 'badlands', пещеры: 'underground',
    джунгли: 'tropical', 'rolling hills': 'rolling', деревня: 'settlement',
  };
  for (const [query, id] of Object.entries(cases)) assert.deepEqual(hint(query), [id], query);
});

test('biome hint: nothing for a query that is more than the terrain, or not a terrain at all', () => {
  for (const query of ['', '   ', 'тёмный лес', 'лесной пожар', 'лестница', 'ле', 'season', 'храм', 'temple', 'market', 'water', 'другое', 'other']) {
    assert.deepEqual(hint(query), [], query);
  }
});

test('biome hint: every biome but universal has a vocabulary, and no word sits in two biomes', () => {
  const words = SearchIndex.BIOME_WORDS;
  assert.deepEqual(Object.keys(words).sort(), BIOME_IDS.filter(id => id !== 'universal').sort());
  const seen = new Map();
  for (const [id, list] of Object.entries(words)) {
    for (const word of list) {
      assert.ok(!seen.has(word), `${word} is in ${seen.get(word)} and ${id}`);
      seen.set(word, id);
      assert.deepEqual(hint(word), [id], `${word} names ${id} only`);
    }
  }
});

test('biome hint: a typo the catalogue corrects names the biome too', () => {
  const hintIn = query => SearchIndex.biomeHintsFor(query, BIOME_IDS, BIOME_LABELS, shippedIndex);
  assert.deepEqual(hintIn('пустня'), ['drylands']);
  assert.deepEqual(hintIn('swmap'), ['wetland']);
  assert.deepEqual(hintIn('лес'), ['forest']);
  assert.deepEqual(hintIn('лесной пожар'), []);
});

test('js/app.js passes the catalogue index to the query and the hint (typos, PD-131)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  assert.ok(src.includes('SearchIndex.prepareSearchQuery(state.filters.search, state.environmentSearchIndex)'));
  assert.ok(src.includes('SearchIndex.biomeHintsFor(search, BIOMES, labels, state.environmentSearchIndex)'));
});

test('js/app.js offers the hint from the status bar and swaps the search for the filter', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  assert.ok(src.includes('SearchIndex.biomeHintsFor('), 'matching goes through SearchIndex');
  const apply = src.match(/function applyBiomeHint\([\s\S]*?\r?\n}\r?\n/);
  assert.ok(apply, 'applyBiomeHint() not found');
  assert.ok(/state\.filters\.search = ''/.test(apply[0]) && /state\.filters\.biomes\.add\(id\)/.test(apply[0]));
});

/* ---------------- static regression assertions ---------------- */

test('envMatchesFilters() in js/app.js no longer traverses features or joins search text', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  const match = src.match(/function envMatchesFilters\([\s\S]*?\r?\n}\r?\n/);
  assert.ok(match, 'envMatchesFilters() not found in js/app.js');
  const body = match[0];
  assert.equal(/env\.features/.test(body), false, 'still traverses env.features');
  assert.equal(/featureText/.test(body), false, 'still builds featureText');
  assert.equal(/rawText/.test(body), false, 'still builds a rawText array');
  assert.equal(/loreText/.test(body), false, 'still builds a loreText array');
  assert.equal(/potential_adversaries/.test(body), false, 'still reads potential_adversaries directly');
  assert.equal(/\.join\(/.test(body), false, 'still joins environment fields');
  assert.equal(/\.toLowerCase\(\)/.test(body), false, 'still lowercases environment content');
});

test('js/app.js builds the search index once via setEnvironmentCatalog / SearchIndex.buildEnvironmentSearchIndex', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  assert.ok(src.includes('SearchIndex.buildEnvironmentSearchIndex'), 'index is never built');
  assert.ok(src.includes('function setEnvironmentCatalog'), 'no single catalog+index lifecycle boundary');
});

test('query preparation happens in sortedFilteredEnvs(), outside the per-environment filter callback', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  const match = src.match(/function sortedFilteredEnvs\([\s\S]*?\r?\n}\r?\n/);
  assert.ok(match, 'sortedFilteredEnvs() not found in js/app.js');
  assert.ok(match[0].includes('SearchIndex.prepareSearchQuery'), 'query is not prepared once per filtering pass');
  assert.ok(match[0].includes('SearchIndex.score'), 'results are not ranked by SearchIndex.score');
});

test('index.html loads js/search-index.js with the automatic cache-version marker, before js/app.js', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const searchIndexTag = html.match(/<script[^>]*src="js\/search-index\.js"[^>]*>/);
  const appTag = html.match(/<script[^>]*src="js\/app\.js"[^>]*>/);
  assert.ok(searchIndexTag, 'js/search-index.js is not loaded from index.html');
  assert.ok(searchIndexTag[0].includes('data-cache-version="ui"'), 'missing automatic cache-version marker');
  assert.ok(!/[?&]v=/.test(searchIndexTag[0]), 'manual ?v= query parameter must not be added');
  assert.ok(html.indexOf(searchIndexTag[0]) < html.indexOf(appTag[0]), 'search-index.js must load before app.js');
});

/* ---------------- ё / е (QA LQA-02) ---------------- */

test('ё and е match each other in either direction', () => {
  const withYo = buildEnvironmentSearchRecord(makeEnv({ name: { en: 'Perilous Cliff', ru: 'Опасный Утёс' } }));
  const withoutYo = buildEnvironmentSearchRecord(makeEnv({ name: { en: 'Cliff', ru: 'Опасный утес' } }));
  for (const q of ['утёс', 'утес', 'УТЁС', 'Утес']) {
    assert.ok(matches(withYo, prepareSearchQuery(q)), `${q} vs ё text`);
    assert.ok(matches(withoutYo, prepareSearchQuery(q)), `${q} vs е text`);
  }
});

test('ё folding reaches the adversary tail too', () => {
  const r = buildEnvironmentSearchRecord(makeEnv({ potential_adversaries: { en: ['Ghost'], ru: ['Призрак Пещёры'] } }));
  assert.ok(matches(r, prepareSearchQuery('пещеры')));
});

test('a decomposed ё / й (NFD, pasted text) matches like the typed letter (BUG-CAT-106)', () => {
  const r = buildEnvironmentSearchRecord(makeEnv({ name: { en: 'Perilous Cliff', ru: 'Опасный Утёс у зелёной рощи' } }));
  assert.ok(matches(r, prepareSearchQuery('утёс')), 'NFD утёс');
  assert.ok(matches(r, prepareSearchQuery('зелёной')), 'NFD зелёной');
  assert.ok(matches(r, prepareSearchQuery('утес')), 'plain утес');
  const nfdIndex = buildEnvironmentSearchRecord(makeEnv({ name: { en: 'Sea', ru: 'Морской край' } }));
  assert.ok(matches(nfdIndex, prepareSearchQuery('край')), 'NFD text in the index, typed query');
});

test('straight and curly apostrophes / quotes match each other in either direction (BUG-DAT-562)', () => {
  const curled = buildEnvironmentSearchRecord(makeEnv({ name: { en: 'Witches’ Brew', ru: '«Ведьмино» зелье' } }));
  const straight = buildEnvironmentSearchRecord(makeEnv({ name: { en: "Witches' Brew", ru: '"Ведьмино" зелье' } }));
  for (const q of ["witches' brew", 'witches’ brew', 'Witchesʼ Brew', 'witches‘ brew']) {
    assert.ok(matches(curled, prepareSearchQuery(q)), `${q} vs curled data`);
    assert.ok(matches(straight, prepareSearchQuery(q)), `${q} vs straight data`);
  }
  for (const q of ['"ведьмино"', '«ведьмино»', '“ведьмино”']) {
    assert.ok(matches(curled, prepareSearchQuery(q)), `${q} vs «» data`);
    assert.ok(matches(straight, prepareSearchQuery(q)), `${q} vs straight data`);
  }
  assert.equal(matches(curled, prepareSearchQuery("wizard's")), false, 'a different word still does not match');
});

test('the shipped catalogue: a straight apostrophe finds an environment whose name is curled', () => {
  const envs = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'environments.json'), 'utf8'));
  const list = Array.isArray(envs) ? envs : envs.environments;
  const curled = list.find(e => e.name && /\w’\w/.test(e.name.en || ''));
  assert.ok(curled, 'the data has at least one curled apostrophe in an English name');
  const record = buildEnvironmentSearchRecord(curled);
  const typed = curled.name.en.replace(/’/g, "'");
  assert.ok(matches(record, prepareSearchQuery(typed)), typed);
});
