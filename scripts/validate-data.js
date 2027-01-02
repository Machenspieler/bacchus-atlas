#!/usr/bin/env node
/* ============================================================
   Bacchus's Atlas — validate-data.js
   Dependency-free semantic validator for everything under data/. Runs in CI
   before scripts/build.js (see .github/workflows/deploy.yml) and blocks
   deployment when it finds a broken reference, an unsupported enum value, an
   incomplete Journey roll table, or an i18n key the UI would show raw.

   Read-only: this module only reads files and returns diagnostics. It never
   rewrites a data file, reorders anything, or "repairs" a reference.

   Usable two ways:
     node scripts/validate-data.js         — CLI, exits 1 on any error
     require('./validate-data.js')         — importable by tests; requiring
                                              this file runs nothing by itself
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const DarkheartScenes = require('./lib/darkheart-scenes.js');
const DarkheartSuitability = require('./lib/darkheart-suitability.js');
const ListCoverArt = require('../js/list-cover-art.js');
const CatalogArt = require('../js/catalog-art.js');
const Ambience = require('../js/ambience.js');
const TrapMatch = require('../js/trap-match.js');

/* ---------------- generic helpers ---------------- */

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}
function isFiniteInteger(v) {
  return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v);
}
function describeType(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'an array';
  return typeof v;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function isSlug(v) { return typeof v === 'string' && SLUG_RE.test(v); }

/* Same normalization the item lookup in js/app.js uses (setItemCatalog /
 * normalizeItemKey), duplicated here rather than imported — app.js is a
 * browser script with top-level DOM calls, not a requireable CommonJS
 * module. tests/data-validation.test.js pulls the live function out of
 * js/app.js as a parity check, so the two can't silently drift. */
function normalizeItemKey(str) {
  return String(str ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function normalizeDisplayName(name) {
  return String(name).trim().toLowerCase().replace(/\s+/g, ' ');
}

/* Content fingerprint for the "same environment under two names" check: the
   English impulses plus every feature's type, name and description, with case,
   spacing, quotes and punctuation flattened. Null when the entry has no
   features, so there is nothing to compare and it never collides. */
function environmentContentFingerprint(env) {
  const flat = value => String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const enOf = value => (isPlainObject(value) ? value.en : value);
  const features = Array.isArray(env.features)
    ? env.features.filter(isPlainObject).map(f => [f.type, enOf(f.name), enOf(f.description)].map(flat).join('|'))
    : [];
  const impulses = isPlainObject(env.impulses) && Array.isArray(env.impulses.en)
    ? env.impulses.en.map(flat)
    : [];
  if (features.length === 0) return null;
  return JSON.stringify([features, impulses]);
}

function createReporter(file, diagnostics) {
  return {
    error(jsonPath, message, id) {
      diagnostics.push({ severity: 'error', file, path: jsonPath, message, id: id == null ? null : String(id) });
    },
    warning(jsonPath, message, id) {
      diagnostics.push({ severity: 'warning', file, path: jsonPath, message, id: id == null ? null : String(id) });
    },
  };
}

function checkDangerousKeys(obj, jsonPath, reporter) {
  if (!isPlainObject(obj)) return;
  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) {
      reporter.error(`${jsonPath}.${key}`, `Object key "${key}" is not allowed here.`);
    }
  }
}

/* ---------------- JSON file loading ---------------- */

function extractJsonErrorPosition(message, text) {
  const m = message.match(/position (\d+)/);
  if (!m) return null;
  const pos = Number(m[1]);
  let line = 1, column = 1;
  for (let i = 0; i < pos && i < text.length; i++) {
    if (text[i] === '\n') { line++; column = 1; } else { column++; }
  }
  return { line, column };
}

/** Reads and parses one production JSON file. Returns the parsed value, or
 * null (with a diagnostic already recorded) if the file is missing, unreadable,
 * or not valid JSON. */
function readJsonFile(absPath, relPath, diagnostics) {
  const reporter = createReporter(relPath, diagnostics);
  let text;
  try {
    text = fs.readFileSync(absPath, 'utf8');
  } catch (err) {
    reporter.error('$', `Could not read file: ${err.message}`);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    const pos = extractJsonErrorPosition(err.message, text);
    const where = pos ? ` (line ${pos.line}, column ${pos.column})` : '';
    reporter.error('$', `Invalid JSON${where}: ${err.message}`);
    return null;
  }
}

/* ---------------- shared value validators ---------------- */

/** Bilingual `{ en, ru }` text field. `en` is required non-empty text unless
 * requireEn is false; `ru` may be absent or empty (English-fallback UI). */
function validateBilingualString(value, jsonPath, reporter, { requireEn = true } = {}) {
  if (!isPlainObject(value)) {
    reporter.error(jsonPath, `Expected a bilingual object ({ en, ru }) but got ${describeType(value)}.`);
    return;
  }
  checkDangerousKeys(value, jsonPath, reporter);
  if (requireEn) {
    if (!isNonEmptyString(value.en)) {
      reporter.error(`${jsonPath}.en`, 'English text is required and must be a non-empty string.');
    }
  } else if (value.en !== undefined && typeof value.en !== 'string') {
    reporter.error(`${jsonPath}.en`, 'English text must be a string when present.');
  }
  if (value.ru !== undefined && typeof value.ru !== 'string') {
    reporter.error(`${jsonPath}.ru`, 'Russian text must be a string when present.');
  }
}

function validateStringArrayField(value, jsonPath, reporter, required) {
  if (value === undefined) return !required;
  if (!Array.isArray(value)) {
    reporter.error(jsonPath, `Expected an array but got ${describeType(value)}.`);
    return false;
  }
  let ok = true;
  value.forEach((item, i) => {
    if (!isNonEmptyString(item)) {
      reporter.error(`${jsonPath}[${i}]`, 'Every entry must be a non-empty string.');
      ok = false;
    }
  });
  return ok;
}

/** Bilingual `{ en: [...], ru: [...] }` list field. When both lists are
 * present and Russian is non-empty, the app reads them by matching index, so
 * their lengths must agree. */
function validateBilingualStringArray(value, jsonPath, reporter, { requireEn = true } = {}) {
  if (!isPlainObject(value)) {
    reporter.error(jsonPath, `Expected a bilingual list object ({ en: [...], ru: [...] }) but got ${describeType(value)}.`);
    return;
  }
  checkDangerousKeys(value, jsonPath, reporter);
  if (value.en === undefined) {
    if (requireEn) reporter.error(`${jsonPath}.en`, 'This list is required.');
  } else {
    validateStringArrayField(value.en, `${jsonPath}.en`, reporter, requireEn);
  }
  if (value.ru !== undefined) validateStringArrayField(value.ru, `${jsonPath}.ru`, reporter, false);
  if (Array.isArray(value.en) && Array.isArray(value.ru) && value.ru.length > 0 && value.ru.length !== value.en.length) {
    reporter.error(jsonPath, `English and Russian lists must have the same length when Russian is present (en: ${value.en.length}, ru: ${value.ru.length}).`);
  }
}

/* ---------------- enum constants ---------------- */

const TERRAIN_BIOMES = ['underground', 'aquatic', 'wetland', 'grassland', 'tropical', 'forest', 'drylands', 'rolling', 'mountain', 'frozen', 'badlands'];
const ALL_BIOMES = [...TERRAIN_BIOMES, 'settlement', 'universal'];
// Optional free-form groupings an environment may carry in `tags` (PD-094). Not biomes, not types.
const ENV_TAGS = ['storm'];
const ENV_TYPES = ['traversal', 'social', 'event', 'exploration'];
const FEATURE_TYPES = ['passive', 'action', 'reaction'];
const ADVERSARY_ROLES = ['bruiser', 'horde', 'leader', 'minion', 'ranged', 'skulk', 'social', 'solo', 'standard', 'support'];
const ATTACK_RANGES = ['melee', 'very_close', 'close', 'far', 'very_far'];
const DAMAGE_TYPES = ['physical', 'magic'];
const FEATURED_ADVERSARY_DISPLAYS = ['inline'];
const SANCTUARY_KEYS = ['trade', 'quirk', 'crisis', 'drive', 'politics', 'size', 'population'];

const TIER_MIN = 1, TIER_MAX = 4;

/* js/app.js's own TIER_TABLE covers difficulty ~11-20 (DIFFICULTY_FLOOR=10,
 * DIFFICULTY_CEIL=20), but that pair only clamps a *cross-tier* read — same
 * as damage, a stat block's own native-tier number is allowed to sit outside
 * the printed band (data/environments.json: "planetary-invasion", tier 4,
 * difficulty 21). The floor sits one below DIFFICULTY_FLOOR for Atlas of
 * Adventure's Town Festival, printed at 9; the ceiling leaves headroom above
 * the observed max instead of hard-coding today's data. */
const DIFFICULTY_MIN = 9, DIFFICULTY_MAX = 25;

const DAMAGE_NOTATION_RE = /^\d{0,2}d(?:2|3|4|6|8|10|12|20|100)(?:\s*[+-]\s*\d+)?$/;
function isValidDamageNotation(v) { return typeof v === 'string' && DAMAGE_NOTATION_RE.test(v.trim()); }

/* ---------------- data/environments.json ---------------- */

/* PD-084: an environment written for several tiers carries `tiers` (its own
 * tiers, `tier` being the lowest) and, optionally, `difficulty_by_tier` — one
 * number (or one "10-12" range, PD-142) per own tier, agreeing with
 * `difficulty` at `tier`. Both are optional;
 * a plain environment has neither. */
function validateEnvMultiTier(env, p, reporter, idLabel) {
  const hasTiers = env.tiers !== undefined;
  const hasBy = env.difficulty_by_tier !== undefined;
  if (!hasTiers && !hasBy) return;
  if (!hasTiers) {
    reporter.error(`${p}.difficulty_by_tier`, `Environment "${idLabel}" has difficulty_by_tier but no tiers.`, idLabel);
    return;
  }
  const ok = Array.isArray(env.tiers) && env.tiers.length >= 2
    && env.tiers.every(n => isFiniteInteger(n) && n >= TIER_MIN && n <= TIER_MAX)
    && env.tiers.every((n, i) => i === 0 || n > env.tiers[i - 1]);
  if (!ok) {
    reporter.error(`${p}.tiers`, `Environment "${idLabel}" has invalid tiers ${JSON.stringify(env.tiers)}; expected two or more distinct integers from ${TIER_MIN} to ${TIER_MAX}, ascending.`, idLabel);
    return;
  }
  if (env.tiers[0] !== env.tier) {
    reporter.error(`${p}.tiers`, `Environment "${idLabel}" has tier ${env.tier} but its tiers start at ${env.tiers[0]}; tier must be the lowest.`, idLabel);
  }
  if (!hasBy) return;
  const by = env.difficulty_by_tier;
  if (!isPlainObject(by)) {
    reporter.error(`${p}.difficulty_by_tier`, `Environment "${idLabel}" has an invalid difficulty_by_tier (${describeType(by)}); expected an object keyed by tier.`, idLabel);
    return;
  }
  const keys = Object.keys(by).sort();
  if (keys.join(',') !== env.tiers.map(String).join(',')) {
    reporter.error(`${p}.difficulty_by_tier`, `Environment "${idLabel}" difficulty_by_tier keys [${keys}] do not match its tiers [${env.tiers}].`, idLabel);
  }
  keys.forEach(k => {
    if (typeof by[k] !== 'number' && !isDifficultyRangeString(by[k])) {
      reporter.error(`${p}.difficulty_by_tier.${k}`, `Environment "${idLabel}" needs a numeric difficulty or a "10-12" range for tier ${k}.`, idLabel);
    } else {
      validateEnvDifficulty(by[k], `${p}.difficulty_by_tier.${k}`, reporter, idLabel);
    }
  });
  const kinds = new Set(keys.map(k => typeof by[k]));
  if (kinds.size > 1) {
    reporter.error(`${p}.difficulty_by_tier`, `Environment "${idLabel}" mixes numbers and ranges in difficulty_by_tier; use one form for every tier.`, idLabel);
  }
  if (env.difficulty !== by[env.tier]) {
    reporter.error(`${p}.difficulty`, `Environment "${idLabel}" difficulty must equal difficulty_by_tier[${env.tier}] (${by[env.tier]}).`, idLabel);
  }
}

/* PD-142: a difficulty printed as a range ("10-12") is kept as the source's own
 * "low-high" string — ASCII hyphen, no spaces, low < high, both in bounds. */
const DIFFICULTY_RANGE_RE = /^(\d+)-(\d+)$/;
function isDifficultyRangeString(value) {
  return typeof value === 'string' && DIFFICULTY_RANGE_RE.test(value);
}

function validateEnvDifficulty(value, jsonPath, reporter, idLabel) {
  if (typeof value === 'string') {
    const m = value.match(DIFFICULTY_RANGE_RE);
    const low = m ? Number(m[1]) : NaN, high = m ? Number(m[2]) : NaN;
    if (!m || low >= high || low < DIFFICULTY_MIN || high > DIFFICULTY_MAX) {
      reporter.error(jsonPath, `Environment "${idLabel}" has difficulty "${value}"; a text difficulty must be a "low-high" range (e.g. "10-12") with ${DIFFICULTY_MIN} <= low < high <= ${DIFFICULTY_MAX}, or a bilingual { en, ru } object.`, idLabel);
    }
    return;
  }
  if (typeof value === 'number') {
    if (!isFiniteInteger(value) || value < DIFFICULTY_MIN || value > DIFFICULTY_MAX) {
      reporter.error(jsonPath, `Environment "${idLabel}" has numeric difficulty ${value}; expected an integer between ${DIFFICULTY_MIN} and ${DIFFICULTY_MAX}.`, idLabel);
    }
    return;
  }
  if (isPlainObject(value)) {
    validateBilingualString(value, jsonPath, reporter, { requireEn: true });
    return;
  }
  reporter.error(jsonPath, `Environment "${idLabel}" has an invalid difficulty (${describeType(value)}); expected a number, a "10-12" range or a bilingual { en, ru } object.`, idLabel);
}

/* Roll outcomes are a list, not a paragraph (.claude/rules/data.md "Roll outcomes are bullets"): two or
 * more consecutive sentences that each open with an outcome ("On a success…", "On a failure with Fear…",
 * "With Hope…", RU "При успехе…") must be \n- bullet lines, never run-on prose. Bullet and numbered lines
 * are skipped; a single outcome sentence is ordinary prose. */
const OUTCOME_LEAD_EN = /^(?:On (?:an? )?(?:critical )?(?:success|failure)(?: with (?:Hope|Fear))?|On an? roll with (?:Hope|Fear)|On an? (?:successful|failed) roll|An? (?:critical )?(?:success|failure)(?: with (?:Hope|Fear))?|With (?:Hope|Fear)|(?:Critical )?(?:Success|Failure)(?: with (?:Hope|Fear))?:?)(?:,|\s|—)/i;
const OUTCOME_LEAD_RU = /^(?:При (?:критическом )?(?:успехе|провале|неудаче)(?: (?:с|со) (?:Надеждой|Страхом))?|При броске (?:с|со) (?:Надеждой|Страхом)|При (?:успешном|неудачном) броске|В случае (?:критического )?(?:успеха|провала|неудачи)|(?:С|Со) (?:Надеждой|Страхом)|(?:Критический успех|Успех|Провал|Неудача)(?: (?:с|со) (?:Надеждой|Страхом))?:?)(?:,|\s|—)/i;
function hasUnformattedOutcomeRun(text, lang) {
  if (typeof text !== 'string') return false;
  const re = lang === 'ru' ? OUTCOME_LEAD_RU : OUTCOME_LEAD_EN;
  for (const line of text.split('\n')) {
    if (/^\s*(-|•|\d+\.)\s/.test(line)) continue;
    const flags = line.split(/(?<=[.!?][”’"')]?)\s+(?=[A-ZА-ЯЁ“«])/).map(x => re.test(x));
    for (let i = 1; i < flags.length; i++) if (flags[i] && flags[i - 1]) return true;
  }
  return false;
}

function validateEnvFeature(f, jsonPath, reporter, idLabel, facts) {
  if (!isPlainObject(f)) { reporter.error(jsonPath, `Feature entry must be an object, got ${describeType(f)}.`, idLabel); return; }
  checkDangerousKeys(f, jsonPath, reporter);
  if (!FEATURE_TYPES.includes(f.type)) {
    reporter.error(`${jsonPath}.type`, `Environment "${idLabel}" feature uses unsupported type ${JSON.stringify(f.type)}.`, idLabel);
  } else {
    facts.usedFeatureTypes.add(f.type);
  }
  if (f.name === undefined) reporter.error(`${jsonPath}.name`, 'Feature is missing a name.', idLabel);
  else validateBilingualString(f.name, `${jsonPath}.name`, reporter, { requireEn: true });
  if (f.description === undefined) reporter.error(`${jsonPath}.description`, 'Feature is missing a description.', idLabel);
  else {
    validateBilingualString(f.description, `${jsonPath}.description`, reporter, { requireEn: true });
    if (isPlainObject(f.description)) {
      for (const lang of ['en', 'ru']) {
        if (hasUnformattedOutcomeRun(f.description[lang], lang)) {
          reporter.error(`${jsonPath}.description.${lang}`, `Environment "${idLabel}" feature lists roll outcomes as run-on prose; put each outcome on its own "- **On a success,** …" bullet line (a "\\n- " line in the data).`, idLabel);
        }
      }
    }
  }
  if (f.prompt !== undefined) {
    validateBilingualString(f.prompt, `${jsonPath}.prompt`, reporter, { requireEn: false });
    // An optional field is absent, never a placeholder (docs/data-contracts/environments.md).
    if (isPlainObject(f.prompt) && !isNonEmptyString(f.prompt.en) && !isNonEmptyString(f.prompt.ru)) {
      reporter.error(`${jsonPath}.prompt`, `Environment "${idLabel}" feature has an empty prompt; omit the prompt instead.`, idLabel);
    }
  }
}

/* House style (.claude/rules/data.md): English environment text uses curly apostrophes and quotes
 * (’ “ ”), never straight ones. Every *.en string (or string list) except the raw import text. */
function warnStraightQuotes(node, jsonPath, reporter, idLabel, noun = 'Environment') {
  if (!isPlainObject(node) && !Array.isArray(node)) return;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'rawText' || k === 'ru') continue;
    const p = Array.isArray(node) ? `${jsonPath}[${k}]` : `${jsonPath}.${k}`;
    if (k === 'en' && !Array.isArray(node)) {
      const values = typeof v === 'string' ? [[p, v]] : Array.isArray(v) ? v.map((x, i) => [`${p}[${i}]`, x]) : [];
      for (const [vp, text] of values) {
        if (typeof text === 'string' && /['"]/.test(text)) reporter.warning(vp, `${noun} "${idLabel}" English text has a straight quote or apostrophe; use ’ “ ” (house style).`, idLabel);
      }
    } else if (v && typeof v === 'object') warnStraightQuotes(v, p, reporter, idLabel, noun);
  }
}

/* Range names follow daggerheart.ru/rule/range (docs/translation-glossary.md): Very Close is «Близко» /
 * «Близкая дистанция», Close «Средне» / «Средняя». «Очень Близкая» is not a range; it reads one step too
 * close and was written 92 times before this check. Far is «Далёкая дистанция» (owner's ё; the site writes
 * «Далекой»), never «Дальняя» (136 before the switch). Every *.ru string except the raw import text. */
const RU_RANGE_SLIPS = [
  [/[Оо]чень\s+[Бб]лизк/, '«Очень Близк…»; Very Close is «Близкая дистанция»'],
  [/[Дд]альн(?:ей|юю|яя|ее)\s+дистанц/, '«Дальн… дистанция»; Far is «Далёкая дистанция»'],
];
function checkRuRangeNames(node, jsonPath, reporter, idLabel, noun = 'Environment') {
  if (!isPlainObject(node) && !Array.isArray(node)) return;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'rawText' || k === 'en') continue;
    const p = Array.isArray(node) ? `${jsonPath}[${k}]` : `${jsonPath}.${k}`;
    if (k === 'ru' && !Array.isArray(node)) {
      const values = typeof v === 'string' ? [[p, v]] : Array.isArray(v) ? v.map((x, i) => [`${p}[${i}]`, x]) : [];
      for (const [vp, text] of values) {
        if (typeof text !== 'string') continue;
        for (const [re, what] of RU_RANGE_SLIPS) {
          if (re.test(text)) reporter.error(vp, `${noun} "${idLabel}" Russian text says ${what} (daggerheart.ru/rule/range).`, idLabel);
        }
      }
    } else if (v && typeof v === 'object') checkRuRangeNames(v, p, reporter, idLabel, noun);
  }
}

function validateFeaturedAdversaryEntry(fa, jsonPath, reporter, idLabel, facts) {
  if (!isPlainObject(fa)) { reporter.error(jsonPath, `Entry must be an object, got ${describeType(fa)}.`, idLabel); return; }
  checkDangerousKeys(fa, jsonPath, reporter);
  if (!isNonEmptyString(fa.id)) {
    reporter.error(`${jsonPath}.id`, 'featured_adversaries entry is missing a valid id.', idLabel);
  } else {
    facts.featuredAdversaryRefs.push({ envId: idLabel, advId: fa.id, jsonPath: `${jsonPath}.id` });
  }
  if (fa.display !== undefined && !FEATURED_ADVERSARY_DISPLAYS.includes(fa.display)) {
    reporter.error(`${jsonPath}.display`, `Unsupported display value ${JSON.stringify(fa.display)}.`, idLabel);
  }
  if (fa.expanded !== undefined && typeof fa.expanded !== 'boolean') {
    reporter.error(`${jsonPath}.expanded`, 'expanded must be a boolean when present.', idLabel);
  }
}

function validateStorySeed(seed, jsonPath, reporter, idLabel) {
  if (!isPlainObject(seed)) { reporter.error(jsonPath, `Entry must be an object, got ${describeType(seed)}.`, idLabel); return; }
  checkDangerousKeys(seed, jsonPath, reporter);
  if (seed.title === undefined) reporter.error(`${jsonPath}.title`, 'Story seed is missing a title.', idLabel);
  else validateBilingualString(seed.title, `${jsonPath}.title`, reporter, { requireEn: true });
  if (seed.body === undefined) reporter.error(`${jsonPath}.body`, 'Story seed is missing a body.', idLabel);
  else validateBilingualString(seed.body, `${jsonPath}.body`, reporter, { requireEn: true });
  if (seed.prompt !== undefined) validateBilingualString(seed.prompt, `${jsonPath}.prompt`, reporter, { requireEn: false });
}

function validateEnvironments(data, file, diagnostics) {
  const reporter = createReporter(file, diagnostics);
  const facts = {
    ids: new Set(),
    usedTypes: new Set(),
    usedBiomes: new Set(),
    usedFeatureTypes: new Set(),
    featuredAdversaryRefs: [],
  };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  const list = data.environments;
  if (!Array.isArray(list) || list.length === 0) {
    reporter.error('$.environments', 'Must be a non-empty array.');
    return facts;
  }

  const nameOccurrences = new Map(); // normalized name -> [{ id, index, original }]
  const contentOccurrences = new Map(); // content fingerprint -> first { id, index }

  list.forEach((env, i) => {
    const p = `$.environments[${i}]`;
    if (!isPlainObject(env)) { reporter.error(p, `Environment entry must be an object, got ${describeType(env)}.`); return; }
    checkDangerousKeys(env, p, reporter);

    const id = env.id;
    let idLabel = `#${i}`;
    if (!isNonEmptyString(id)) {
      reporter.error(`${p}.id`, 'Environment id is required and must be a non-empty string.');
    } else if (!isSlug(id)) {
      reporter.error(`${p}.id`, `Environment id "${id}" must be a lowercase slug (letters, digits, single hyphens).`, id);
      idLabel = id;
    } else if (facts.ids.has(id)) {
      reporter.error(`${p}.id`, `Duplicate environment id "${id}".`, id);
      idLabel = id;
    } else {
      facts.ids.add(id);
      idLabel = id;
    }

    if (!isFiniteInteger(env.tier) || env.tier < TIER_MIN || env.tier > TIER_MAX) {
      reporter.error(`${p}.tier`, `Environment "${idLabel}" has invalid tier ${JSON.stringify(env.tier)}; must be an integer from ${TIER_MIN} to ${TIER_MAX}.`, idLabel);
    }

    if (!ENV_TYPES.includes(env.type)) {
      reporter.error(`${p}.type`, `Environment "${idLabel}" uses unsupported type ${JSON.stringify(env.type)}.`, idLabel);
    } else {
      facts.usedTypes.add(env.type);
    }

    if (env.difficulty !== undefined && env.difficulty !== null) {
      validateEnvDifficulty(env.difficulty, `${p}.difficulty`, reporter, idLabel);
    }

    validateEnvMultiTier(env, p, reporter, idLabel);

    const fingerprint = environmentContentFingerprint(env);
    if (fingerprint !== null) {
      const twin = contentOccurrences.get(fingerprint);
      if (twin) {
        reporter.error(p, `Environment "${idLabel}" has the same features and impulses as "${twin.id}" — one environment listed under two names. Keep one.`, idLabel);
      } else {
        contentOccurrences.set(fingerprint, { id: idLabel, index: i });
      }
    }

    if (env.name === undefined) {
      reporter.error(`${p}.name`, `Environment "${idLabel}" is missing a name.`, idLabel);
    } else {
      validateBilingualString(env.name, `${p}.name`, reporter, { requireEn: true });
      if (isPlainObject(env.name) && isNonEmptyString(env.name.en)) {
        const norm = normalizeDisplayName(env.name.en);
        if (!nameOccurrences.has(norm)) nameOccurrences.set(norm, []);
        nameOccurrences.get(norm).push({ id: idLabel, index: i, original: env.name.en });
      }
    }

    // Impulses are optional: an environment whose source names none simply has no field,
    // and the card and overlay print no Impulses row.
    if (env.impulses !== undefined) {
      validateBilingualStringArray(env.impulses, `${p}.impulses`, reporter, { requireEn: true });
    }

    if (env.potential_adversaries === undefined) {
      reporter.error(`${p}.potential_adversaries`, `Environment "${idLabel}" is missing potential_adversaries.`, idLabel);
    } else {
      validateBilingualStringArray(env.potential_adversaries, `${p}.potential_adversaries`, reporter, { requireEn: true });
    }

    if (env.features === undefined) {
      reporter.error(`${p}.features`, `Environment "${idLabel}" is missing features.`, idLabel);
    } else if (!Array.isArray(env.features)) {
      reporter.error(`${p}.features`, 'features must be an array.', idLabel);
    } else {
      env.features.forEach((f, fi) => validateEnvFeature(f, `${p}.features[${fi}]`, reporter, idLabel, facts));
    }

    warnStraightQuotes(env, p, reporter, idLabel);
    checkRuRangeNames(env, p, reporter, idLabel);

    if (env.rawText !== undefined) validateBilingualString(env.rawText, `${p}.rawText`, reporter, { requireEn: false });
    if (env.lore !== undefined) validateBilingualString(env.lore, `${p}.lore`, reporter, { requireEn: false });

    if (env.source !== undefined && !isNonEmptyString(env.source)) {
      reporter.error(`${p}.source`, 'source must be a non-empty string when present.', idLabel);
    }

    if (env.tags !== undefined) {
      if (!Array.isArray(env.tags)) {
        reporter.error(`${p}.tags`, 'tags must be an array.', idLabel);
      } else {
        const seenTags = new Set();
        env.tags.forEach((tag, ti) => {
          const tp = `${p}.tags[${ti}]`;
          if (!ENV_TAGS.includes(tag)) { reporter.error(tp, `Environment "${idLabel}" uses unknown tag ${JSON.stringify(tag)} (known: ${ENV_TAGS.join(', ')}).`, idLabel); return; }
          if (seenTags.has(tag)) { reporter.error(tp, `Environment "${idLabel}" lists tag "${tag}" more than once.`, idLabel); return; }
          seenTags.add(tag);
        });
      }
    }

    if (env.biomes !== undefined) {
      if (!Array.isArray(env.biomes)) {
        reporter.error(`${p}.biomes`, 'biomes must be an array.', idLabel);
      } else {
        const seen = new Set();
        env.biomes.forEach((b, bi) => {
          const bp = `${p}.biomes[${bi}]`;
          if (typeof b !== 'string') { reporter.error(bp, `Biome entry must be a string, got ${describeType(b)}.`, idLabel); return; }
          if (!ALL_BIOMES.includes(b)) { reporter.error(bp, `Environment "${idLabel}" uses unknown biome "${b}".`, idLabel); return; }
          if (seen.has(b)) { reporter.error(bp, `Environment "${idLabel}" lists biome "${b}" more than once.`, idLabel); return; }
          seen.add(b);
          facts.usedBiomes.add(b);
        });
      }
    }

    if (env.featured_adversaries !== undefined) {
      if (!Array.isArray(env.featured_adversaries)) {
        reporter.error(`${p}.featured_adversaries`, 'featured_adversaries must be an array.', idLabel);
      } else {
        const seenAdv = new Set();
        env.featured_adversaries.forEach((fa, fai) => {
          const fp = `${p}.featured_adversaries[${fai}]`;
          const before = facts.featuredAdversaryRefs.length;
          validateFeaturedAdversaryEntry(fa, fp, reporter, idLabel, facts);
          if (facts.featuredAdversaryRefs.length > before) {
            const ref = facts.featuredAdversaryRefs[facts.featuredAdversaryRefs.length - 1];
            if (seenAdv.has(ref.advId)) {
              reporter.error(ref.jsonPath, `Duplicate featured adversary id "${ref.advId}" in environment "${idLabel}".`, idLabel);
            }
            seenAdv.add(ref.advId);
          }
        });
      }
    }

    if (env.story_seeds !== undefined) {
      if (!Array.isArray(env.story_seeds)) {
        reporter.error(`${p}.story_seeds`, 'story_seeds must be an array.', idLabel);
      } else {
        env.story_seeds.forEach((seed, si) => validateStorySeed(seed, `${p}.story_seeds[${si}]`, reporter, idLabel));
      }
    }

    if (env.traversal !== undefined) {
      const tp = `${p}.traversal`;
      if (!isPlainObject(env.traversal)) {
        reporter.error(tp, `traversal must be an object, got ${describeType(env.traversal)}.`, idLabel);
      } else {
        checkDangerousKeys(env.traversal, tp, reporter);
        if (env.traversal.note !== undefined) validateBilingualString(env.traversal.note, `${tp}.note`, reporter, { requireEn: true });
        if (!Array.isArray(env.traversal.features) || env.traversal.features.length === 0) {
          reporter.error(`${tp}.features`, 'traversal.features must be a non-empty array.', idLabel);
        } else {
          env.traversal.features.forEach((f, fi) => validateEnvFeature(f, `${tp}.features[${fi}]`, reporter, idLabel, facts));
        }
      }
    }
  });

  for (const occurrences of nameOccurrences.values()) {
    if (occurrences.length < 2) continue;
    const [first, ...rest] = occurrences;
    rest.forEach(occ => {
      diagnostics.push({
        severity: 'warning',
        file,
        path: `$.environments[${occ.index}].name.en`,
        message: `Normalized name "${occ.original}" is also used by environment "${first.id}".`,
        id: occ.id,
      });
    });
  }

  return facts;
}

/* ---------------- data/regions.json ---------------- */

function validateRegions(data, file, diagnostics, envIds) {
  const reporter = createReporter(file, diagnostics);
  const facts = { ids: new Set() };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  const list = data.regions;
  if (!Array.isArray(list)) { reporter.error('$.regions', 'Must be an array.'); return facts; }

  const envToRegion = new Map();

  list.forEach((region, i) => {
    const p = `$.regions[${i}]`;
    if (!isPlainObject(region)) { reporter.error(p, `Region entry must be an object, got ${describeType(region)}.`); return; }
    checkDangerousKeys(region, p, reporter);

    const id = region.id;
    let idLabel = `#${i}`;
    if (!isNonEmptyString(id) || !isSlug(id)) {
      reporter.error(`${p}.id`, `Region id must be a non-empty lowercase slug (got ${JSON.stringify(id)}).`);
    } else if (facts.ids.has(id)) {
      reporter.error(`${p}.id`, `Duplicate region id "${id}".`, id);
      idLabel = id;
    } else {
      facts.ids.add(id);
      idLabel = id;
    }

    if (region.name === undefined) reporter.error(`${p}.name`, `Region "${idLabel}" is missing a name.`, idLabel);
    else validateBilingualString(region.name, `${p}.name`, reporter, { requireEn: true });

    if (!Array.isArray(region.environments)) {
      reporter.error(`${p}.environments`, `Region "${idLabel}" must have an environments array.`, idLabel);
      return;
    }
    if (region.environments.length < 2) {
      reporter.error(`${p}.environments`, `Region "${idLabel}" must reference at least two environments (has ${region.environments.length}).`, idLabel);
    }
    const seenInRegion = new Set();
    region.environments.forEach((envId, ei) => {
      const ep = `${p}.environments[${ei}]`;
      if (!isNonEmptyString(envId)) { reporter.error(ep, 'Environment id must be a non-empty string.', idLabel); return; }
      if (seenInRegion.has(envId)) { reporter.error(ep, `Region "${idLabel}" lists environment "${envId}" more than once.`, idLabel); return; }
      seenInRegion.add(envId);
      if (!envIds.has(envId)) {
        reporter.error(ep, `Region "${idLabel}" references unknown environment "${envId}".`, idLabel);
        return;
      }
      if (envToRegion.has(envId)) {
        reporter.error(ep, `Environment "${envId}" belongs to more than one region ("${envToRegion.get(envId)}" and "${idLabel}").`, envId);
      } else {
        envToRegion.set(envId, idLabel);
      }
    });
  });

  return facts;
}

/* ---------------- data/adversaries.json ---------------- */

function validateAdversaryFeature(f, jsonPath, reporter, idLabel, facts) {
  if (!isPlainObject(f)) { reporter.error(jsonPath, `Feature entry must be an object, got ${describeType(f)}.`, idLabel); return; }
  checkDangerousKeys(f, jsonPath, reporter);
  if (!FEATURE_TYPES.includes(f.type)) reporter.error(`${jsonPath}.type`, `Unsupported feature type ${JSON.stringify(f.type)}.`, idLabel);
  else facts.usedFeatureTypes.add(f.type);
  if (f.name === undefined) reporter.error(`${jsonPath}.name`, 'Feature is missing a name.', idLabel);
  else validateBilingualString(f.name, `${jsonPath}.name`, reporter, { requireEn: true });
  if (f.description === undefined) reporter.error(`${jsonPath}.description`, 'Feature is missing a description.', idLabel);
  else validateBilingualString(f.description, `${jsonPath}.description`, reporter, { requireEn: true });
}

function validateAdversaries(data, file, diagnostics) {
  const reporter = createReporter(file, diagnostics);
  const facts = { ids: new Set(), usedRoles: new Set(), usedRanges: new Set(), usedDamageTypes: new Set(), usedFeatureTypes: new Set() };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  const list = data.adversaries;
  if (!Array.isArray(list)) { reporter.error('$.adversaries', 'Must be an array.'); return facts; }

  list.forEach((adv, i) => {
    const p = `$.adversaries[${i}]`;
    if (!isPlainObject(adv)) { reporter.error(p, `Adversary entry must be an object, got ${describeType(adv)}.`); return; }
    checkDangerousKeys(adv, p, reporter);

    const id = adv.id;
    let idLabel = `#${i}`;
    if (!isNonEmptyString(id) || !isSlug(id)) {
      reporter.error(`${p}.id`, `Adversary id must be a non-empty lowercase slug (got ${JSON.stringify(id)}).`);
    } else if (facts.ids.has(id)) {
      reporter.error(`${p}.id`, `Duplicate adversary id "${id}".`, id);
      idLabel = id;
    } else {
      facts.ids.add(id);
      idLabel = id;
    }

    if (adv.name === undefined) reporter.error(`${p}.name`, `Adversary "${idLabel}" is missing a name.`, idLabel);
    else validateBilingualString(adv.name, `${p}.name`, reporter, { requireEn: true });

    if (!isFiniteInteger(adv.tier) || adv.tier < TIER_MIN || adv.tier > TIER_MAX) {
      reporter.error(`${p}.tier`, `Adversary "${idLabel}" has invalid tier ${JSON.stringify(adv.tier)}; must be an integer from ${TIER_MIN} to ${TIER_MAX}.`, idLabel);
    }

    if (!isNonEmptyString(adv.role)) {
      reporter.error(`${p}.role`, `Adversary "${idLabel}" is missing a role.`, idLabel);
    } else if (!ADVERSARY_ROLES.includes(adv.role)) {
      reporter.error(`${p}.role`, `Adversary "${idLabel}" uses unsupported role "${adv.role}".`, idLabel);
    } else {
      facts.usedRoles.add(adv.role);
    }

    if (!isFiniteInteger(adv.difficulty)) {
      reporter.error(`${p}.difficulty`, `Adversary "${idLabel}" has invalid difficulty ${JSON.stringify(adv.difficulty)}; must be a finite integer.`, idLabel);
    }
    if (!isFiniteInteger(adv.hp) || adv.hp < 0) {
      reporter.error(`${p}.hp`, `Adversary "${idLabel}" has invalid hp ${JSON.stringify(adv.hp)}; must be a non-negative integer.`, idLabel);
    }
    if (!isFiniteInteger(adv.stress) || adv.stress < 0) {
      reporter.error(`${p}.stress`, `Adversary "${idLabel}" has invalid stress ${JSON.stringify(adv.stress)}; must be a non-negative integer.`, idLabel);
    }
    if (!isFiniteInteger(adv.attack_modifier)) {
      reporter.error(`${p}.attack_modifier`, `Adversary "${idLabel}" has invalid attack_modifier ${JSON.stringify(adv.attack_modifier)}; must be an integer.`, idLabel);
    }

    if (adv.thresholds !== undefined) {
      const tp = `${p}.thresholds`;
      if (!isPlainObject(adv.thresholds)) {
        reporter.error(tp, 'thresholds must be an object.', idLabel);
      } else {
        checkDangerousKeys(adv.thresholds, tp, reporter);
        const { major, severe } = adv.thresholds;
        const majorOk = isFiniteInteger(major) && major >= 0;
        const severeOk = isFiniteInteger(severe) && severe >= 0;
        if (!majorOk) reporter.error(`${tp}.major`, 'major must be a non-negative integer.', idLabel);
        if (!severeOk) reporter.error(`${tp}.severe`, 'severe must be a non-negative integer.', idLabel);
        if (majorOk && severeOk && major > severe) {
          reporter.error(tp, `major threshold (${major}) must not be greater than severe (${severe}).`, idLabel);
        }
      }
    }

    if (adv.attacks !== undefined) {
      if (!Array.isArray(adv.attacks)) {
        reporter.error(`${p}.attacks`, 'attacks must be an array.', idLabel);
      } else {
        adv.attacks.forEach((atk, ai) => {
          const ap = `${p}.attacks[${ai}]`;
          if (!isPlainObject(atk)) { reporter.error(ap, `Attack entry must be an object, got ${describeType(atk)}.`, idLabel); return; }
          checkDangerousKeys(atk, ap, reporter);
          if (atk.name === undefined) reporter.error(`${ap}.name`, 'Attack is missing a name.', idLabel);
          else validateBilingualString(atk.name, `${ap}.name`, reporter, { requireEn: true });
          if (!ATTACK_RANGES.includes(atk.range)) reporter.error(`${ap}.range`, `Unsupported range ${JSON.stringify(atk.range)}.`, idLabel);
          else facts.usedRanges.add(atk.range);
          if (!isNonEmptyString(atk.damage)) reporter.error(`${ap}.damage`, 'damage must be a non-empty string.', idLabel);
          else if (!isValidDamageNotation(atk.damage)) reporter.error(`${ap}.damage`, `damage ${JSON.stringify(atk.damage)} is not valid dice notation.`, idLabel);
          if (!DAMAGE_TYPES.includes(atk.damage_type)) reporter.error(`${ap}.damage_type`, `Unsupported damage type ${JSON.stringify(atk.damage_type)}.`, idLabel);
          else facts.usedDamageTypes.add(atk.damage_type);
        });
      }
    }

    if (adv.experiences !== undefined) {
      if (!Array.isArray(adv.experiences)) {
        reporter.error(`${p}.experiences`, 'experiences must be an array.', idLabel);
      } else {
        adv.experiences.forEach((exp, ei) => {
          const ep = `${p}.experiences[${ei}]`;
          if (!isPlainObject(exp)) { reporter.error(ep, `Experience entry must be an object, got ${describeType(exp)}.`, idLabel); return; }
          checkDangerousKeys(exp, ep, reporter);
          if (exp.name === undefined) reporter.error(`${ep}.name`, 'Experience is missing a name.', idLabel);
          else validateBilingualString(exp.name, `${ep}.name`, reporter, { requireEn: true });
          if (!isFiniteInteger(exp.modifier)) reporter.error(`${ep}.modifier`, 'modifier must be an integer.', idLabel);
        });
      }
    }

    if (adv.features !== undefined) {
      if (!Array.isArray(adv.features)) reporter.error(`${p}.features`, 'features must be an array.', idLabel);
      else adv.features.forEach((f, fi) => validateAdversaryFeature(f, `${p}.features[${fi}]`, reporter, idLabel, facts));
    }
  });

  return facts;
}

/* ---------------- data/items.json ---------------- */

function detectCraftCycles(craftEdges, itemIds, file, diagnostics) {
  const status = new Map(); // id -> 'done' once fully resolved (cyclic or not)
  for (const start of itemIds) {
    if (status.get(start) === 'done') continue;
    const path = [];
    let node = start;
    for (;;) {
      const st = status.get(node);
      if (st === 'done') { path.forEach(n => status.set(n, 'done')); break; }
      if (st === 'visiting') {
        const idx = path.indexOf(node);
        const cycle = path.slice(idx).concat(node);
        diagnostics.push({
          severity: 'error',
          file,
          path: `$.items.${cycle[0]}.craft`,
          message: `Item crafting cycle detected: ${cycle.join(' -> ')}.`,
          id: cycle[0],
        });
        path.forEach(n => status.set(n, 'done'));
        status.set(node, 'done');
        break;
      }
      status.set(node, 'visiting');
      path.push(node);
      const next = craftEdges.get(node);
      if (next === undefined || !itemIds.has(next)) { path.forEach(n => status.set(n, 'done')); break; }
      node = next;
    }
  }
}

function detectAliasCollisions(data, file, diagnostics) {
  const items = data.items || {};
  const sources = [];
  Object.entries(data.aliases || {}).forEach(([alias, id]) => {
    if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(items, id)) {
      sources.push({ text: alias, id, origin: `alias "${alias}"` });
    }
  });
  Object.entries(items).forEach(([id, item]) => {
    if (!isPlainObject(item)) return;
    ['en', 'ru'].forEach(lang => {
      const name = item[lang] && item[lang].name;
      if (isNonEmptyString(name)) sources.push({ text: name, id, origin: `${lang} name of item "${id}"` });
    });
  });
  const byKey = new Map();
  sources.forEach(s => {
    const key = normalizeItemKey(s.text);
    if (!key) return;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(s);
  });
  for (const entries of byKey.values()) {
    const distinctIds = new Set(entries.map(e => e.id));
    if (distinctIds.size > 1) {
      diagnostics.push({
        severity: 'error',
        file,
        path: '$.aliases',
        message: `Normalized lookup key resolves to more than one item: ${entries.map(e => `${e.id} (${e.origin})`).join(', ')}.`,
        id: [...distinctIds].join(','),
      });
    }
  }
}

function validateItems(data, file, diagnostics) {
  const reporter = createReporter(file, diagnostics);
  const facts = { itemIds: new Set(), usedKinds: new Set(), usedSrcs: new Set() };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  if (!isNonEmptyString(data.item_url) || !data.item_url.includes('{id}')) {
    reporter.error('$.item_url', 'item_url must be a non-empty string containing "{id}".');
  }
  if (!isNonEmptyString(data.image_url) || !data.image_url.includes('{img}')) {
    reporter.error('$.image_url', 'image_url must be a non-empty string containing "{img}".');
  }

  if (!isPlainObject(data.items)) {
    reporter.error('$.items', 'items must be an object.');
    return facts;
  }
  checkDangerousKeys(data.items, '$.items', reporter);

  const craftEdges = new Map();

  Object.entries(data.items).forEach(([id, item]) => {
    const p = `$.items.${id}`;
    // Item ids use their own compact form (e.g. "w62", "cc7"), not
    // environment-style hyphenated slugs — just lowercase alphanumerics.
    if (!/^[a-z0-9]+$/.test(id)) {
      reporter.error(p, `Item id "${id}" must be a non-empty lowercase alphanumeric key.`, id);
    }
    facts.itemIds.add(id);
    if (!isPlainObject(item)) { reporter.error(p, `Item "${id}" must be an object, got ${describeType(item)}.`, id); return; }
    checkDangerousKeys(item, p, reporter);

    if (!isNonEmptyString(item.kind)) reporter.error(`${p}.kind`, `Item "${id}" is missing a kind.`, id);
    else facts.usedKinds.add(item.kind);

    if (!isNonEmptyString(item.src)) reporter.error(`${p}.src`, `Item "${id}" is missing a src.`, id);
    else facts.usedSrcs.add(item.src);

    if (!isFiniteInteger(item.roll) || item.roll < 1) {
      reporter.error(`${p}.roll`, `Item "${id}" has invalid roll ${JSON.stringify(item.roll)}; must be a positive integer.`, id);
    }

    if (!isNonEmptyString(item.img)) {
      reporter.error(`${p}.img`, `Item "${id}" is missing an image filename.`, id);
    } else if (item.img.includes('..') || item.img.includes('/') || item.img.includes('\\')) {
      reporter.error(`${p}.img`, `Item "${id}" image filename "${item.img}" must not contain path separators or "..".`, id);
    }

    if (item.en === undefined) {
      reporter.error(`${p}.en`, `Item "${id}" is missing English content.`, id);
    } else if (!isPlainObject(item.en)) {
      reporter.error(`${p}.en`, `Item "${id}" English content must be an object.`, id);
    } else {
      checkDangerousKeys(item.en, `${p}.en`, reporter);
      if (!isNonEmptyString(item.en.name)) reporter.error(`${p}.en.name`, `Item "${id}" is missing an English name.`, id);
      if (!isNonEmptyString(item.en.description)) reporter.error(`${p}.en.description`, `Item "${id}" is missing an English description.`, id);
    }
    if (item.ru !== undefined) {
      if (!isPlainObject(item.ru)) {
        reporter.error(`${p}.ru`, `Item "${id}" Russian content must be an object.`, id);
      } else {
        checkDangerousKeys(item.ru, `${p}.ru`, reporter);
        if (item.ru.name !== undefined && typeof item.ru.name !== 'string') reporter.error(`${p}.ru.name`, 'name must be a string.', id);
        if (item.ru.description !== undefined && typeof item.ru.description !== 'string') reporter.error(`${p}.ru.description`, 'description must be a string.', id);
      }
    }

    if (item.craft !== undefined) {
      if (!isNonEmptyString(item.craft)) {
        reporter.error(`${p}.craft`, `Item "${id}" craft reference must be a non-empty string.`, id);
      } else if (item.craft === id) {
        reporter.error(`${p}.craft`, `Item "${id}" cannot craft into itself.`, id);
      } else {
        craftEdges.set(id, item.craft);
      }
    }
  });

  for (const [from, to] of craftEdges) {
    if (!facts.itemIds.has(to)) {
      diagnostics.push({ severity: 'error', file, path: `$.items.${from}.craft`, message: `Item "${from}" crafts into missing item "${to}".`, id: from });
    }
  }
  detectCraftCycles(craftEdges, facts.itemIds, file, diagnostics);

  if (!isPlainObject(data.aliases)) {
    reporter.error('$.aliases', 'aliases must be an object.');
  } else {
    checkDangerousKeys(data.aliases, '$.aliases', reporter);
    Object.entries(data.aliases).forEach(([alias, targetId]) => {
      const p = `$.aliases["${alias}"]`;
      if (!isNonEmptyString(alias)) reporter.error(p, 'Alias text must be non-empty.');
      if (typeof targetId !== 'string') {
        reporter.error(p, `Alias "${alias}" target must be a string.`);
      } else if (!Object.prototype.hasOwnProperty.call(data.items, targetId)) {
        reporter.error(p, `Alias "${alias}" points to missing item "${targetId}".`, targetId);
      }
    });
    detectAliasCollisions(data, file, diagnostics);
  }

  return facts;
}

/* ---------------- data/prep.json ---------------- */

/** True when `image` (an adversary's local artwork path or an item's bare
 * image filename) has a supported raster extension. Prep adversary
 * art may be PNG, WebP, JPG, JPEG or AVIF (see the "Adversary MVP data"
 * section of the Prep spec in CLAUDE.md); item images always come
 * from the external Loot Generator as .webp. */
const PREP_IMAGE_EXTENSIONS = ['.png', '.webp', '.jpg', '.jpeg', '.avif'];
function hasSupportedImageExtension(filename) {
  const lower = filename.toLowerCase();
  return PREP_IMAGE_EXTENSIONS.some(ext => lower.endsWith(ext));
}

/** Validates one of an adversary's two required `art` paths (`thumb` or
 * `full` — see scripts/generate-adversary-art.js for how both are
 * produced): must be a non-empty local path with no "..", a supported
 * raster extension, and (when `rootPath` is available) point at a file
 * that actually exists. `art` itself is optional on a record, but once
 * present both `thumb` and `full` are required — a one-sided pair is
 * always an error, never silently tolerated. */
function validateAdversaryArtPath(art, key, artPath, idLabel, reporter, rootPath) {
  const p = `${artPath}.${key}`;
  const value = art[key];
  if (!isNonEmptyString(value)) {
    reporter.error(p, `Adversary "${idLabel}" art.${key} must be a non-empty string.`, idLabel);
  } else if (value.includes('..')) {
    reporter.error(p, `Adversary "${idLabel}" art.${key} path "${value}" must not contain "..".`, idLabel);
  } else if (!hasSupportedImageExtension(value)) {
    reporter.error(p, `Adversary "${idLabel}" art.${key} "${value}" must end in one of: ${PREP_IMAGE_EXTENSIONS.join(', ')}.`, idLabel);
  } else if (rootPath && !fs.existsSync(path.join(rootPath, value))) {
    reporter.error(p, `Adversary "${idLabel}" art.${key} path "${value}" does not point to an existing file.`, idLabel);
  }
}

/* The production adversary catalogue's exact required size (all of Daggerheart
 * SRD 2.0's adversaries) and the ten official Adversary Type keys — see the
 * "Prep" adversary catalogue section of CLAUDE.md. Exported so tests
 * build fixtures from the same single source of truth rather than
 * hand-copying "264"/the type list a second time. */
const PREP_ADVERSARY_COUNT = 264;
const ADVERSARY_TYPES = ['bruiser', 'horde', 'leader', 'minion', 'ranged', 'skulk', 'social', 'solo', 'standard', 'support'];

/* The 17 adversary ids from the original Prep MVP — see PD-00x and
 * the "Preserve the existing 17 MVP adversary IDs exactly" rule in
 * CLAUDE.md. A production catalogue that renamed or dropped one of these
 * would silently break every GM's already-saved Prep selections. */
const PREP_MVP_IDS = [
  'acid-burrower', 'ahuizotl', 'atototl', 'bear', 'bugboar', 'cave-ogre', 'common-ruffian',
  'construct', 'courtier', 'darkweave-crawler', 'darkweave-queen', 'darkweave-spinner',
  'darkweave-swarmlings', 'deeproot-defender', 'dire-wolf', 'elk', 'falcon',
];

/* Adversary picker records are picker metadata only — no stat block, no
 * source/book attribution, no Core/Hope & Fear membership. Any of these keys
 * present on a record means stat-block or out-of-scope data leaked in during
 * import; see "ADVERSARY PRODUCTION DATA MODEL" in CLAUDE.md. */
const PREP_ADVERSARY_FORBIDDEN_KEYS = [
  'role', 'source', 'book', 'collection', 'coreOrHopeFear', 'statBlockId', 'statBlock',
  'description', 'freshcutgrassName', 'difficulty', 'thresholds', 'hp', 'stress',
  'attack_modifier', 'attacks', 'experiences', 'features',
  // Retired schema: local artwork is now `art: { thumb, full }` (both
  // pre-generated derivatives — see scripts/generate-adversary-art.js),
  // never a single runtime image path.
  'image',
];

const PLACEHOLDER_TEXT_RE = /\b(TODO|TBD|UNKNOWN|TRANSLATE)\b/i;

function validatePrep(data, file, diagnostics, rootPath, validItemIds) {
  const reporter = createReporter(file, diagnostics);
  const facts = { adversaryIds: new Set(), adversaryTiers: new Map() };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  /* ---- adversaries: picker metadata only (id, tier, type, bilingual name,
     optional local image) — see "ADVERSARY TIER AND TYPE" and "ADVERSARY
     PRODUCTION DATA MODEL" in CLAUDE.md. ---- */

  const advNameOccurrences = new Map();
  if (data.adversaries === undefined) {
    reporter.error('$.adversaries', 'adversaries is required (may be an empty array).');
  } else if (!Array.isArray(data.adversaries)) {
    reporter.error('$.adversaries', `Must be an array, got ${describeType(data.adversaries)}.`);
  } else {
    if (data.adversaries.length !== PREP_ADVERSARY_COUNT) {
      reporter.error('$.adversaries', `Expected exactly ${PREP_ADVERSARY_COUNT} adversaries, got ${data.adversaries.length}.`);
    }

    data.adversaries.forEach((adv, i) => {
      const p = `$.adversaries[${i}]`;
      if (!isPlainObject(adv)) { reporter.error(p, `Adversary entry must be an object, got ${describeType(adv)}.`); return; }
      checkDangerousKeys(adv, p, reporter);

      const id = adv.id;
      let idLabel = `#${i}`;
      if (!isNonEmptyString(id) || !isSlug(id)) {
        reporter.error(`${p}.id`, `Adversary id must be a non-empty lowercase slug (got ${JSON.stringify(id)}).`);
      } else if (facts.adversaryIds.has(id)) {
        reporter.error(`${p}.id`, `Duplicate adversary id "${id}".`, id);
        idLabel = id;
      } else {
        facts.adversaryIds.add(id);
        facts.adversaryTiers.set(id, adv.tier);
        idLabel = id;
      }

      PREP_ADVERSARY_FORBIDDEN_KEYS.forEach(key => {
        if (Object.prototype.hasOwnProperty.call(adv, key)) {
          reporter.error(`${p}.${key}`, `Adversary "${idLabel}" must not carry a "${key}" field — Prep adversaries are picker metadata only, no stat block or source attribution.`, idLabel);
        }
      });

      if (adv.name === undefined) {
        reporter.error(`${p}.name`, `Adversary "${idLabel}" is missing a name.`, idLabel);
      } else {
        validateBilingualString(adv.name, `${p}.name`, reporter, { requireEn: true });
        if (isPlainObject(adv.name)) {
          if (!isNonEmptyString(adv.name.ru)) {
            reporter.error(`${p}.name.ru`, `Adversary "${idLabel}" is missing a Russian name.`, idLabel);
          } else if (PLACEHOLDER_TEXT_RE.test(adv.name.ru)) {
            reporter.error(`${p}.name.ru`, `Adversary "${idLabel}" has a placeholder Russian name ("${adv.name.ru}") in production data.`, idLabel);
          }
          if (isNonEmptyString(adv.name.en) && PLACEHOLDER_TEXT_RE.test(adv.name.en)) {
            reporter.error(`${p}.name.en`, `Adversary "${idLabel}" has a placeholder English name ("${adv.name.en}") in production data.`, idLabel);
          }
          if (isNonEmptyString(adv.name.en)) {
            const norm = normalizeDisplayName(adv.name.en);
            if (!advNameOccurrences.has(norm)) advNameOccurrences.set(norm, []);
            advNameOccurrences.get(norm).push({ id: idLabel, index: i, original: adv.name.en });
          }
        }
      }

      if (!isFiniteInteger(adv.tier) || adv.tier < 1 || adv.tier > 4) {
        reporter.error(`${p}.tier`, `Adversary "${idLabel}" has invalid tier ${JSON.stringify(adv.tier)}; must be an integer 1-4.`, idLabel);
      }

      if (!isNonEmptyString(adv.type) || !ADVERSARY_TYPES.includes(adv.type)) {
        reporter.error(`${p}.type`, `Adversary "${idLabel}" has invalid type ${JSON.stringify(adv.type)}; must be one of: ${ADVERSARY_TYPES.join(', ')}.`, idLabel);
      }

      if (adv.art !== undefined) {
        if (!isPlainObject(adv.art)) {
          reporter.error(`${p}.art`, `Adversary "${idLabel}" art must be an object with "thumb" and "full" paths.`, idLabel);
        } else {
          validateAdversaryArtPath(adv.art, 'thumb', `${p}.art`, idLabel, reporter, rootPath);
          validateAdversaryArtPath(adv.art, 'full', `${p}.art`, idLabel, reporter, rootPath);
        }
      }
    });

    PREP_MVP_IDS.forEach(mvpId => {
      if (!facts.adversaryIds.has(mvpId)) {
        reporter.error('$.adversaries', `Original MVP adversary id "${mvpId}" is missing — Prep adversary ids must never be renamed or removed.`, mvpId);
      }
    });
  }

  for (const occurrences of advNameOccurrences.values()) {
    if (occurrences.length < 2) continue;
    const [first, ...rest] = occurrences;
    rest.forEach(occ => {
      diagnostics.push({
        severity: 'warning',
        file,
        path: `$.adversaries[${occ.index}].name.en`,
        message: `Normalized name "${occ.original}" is also used by adversary "${first.id}".`,
        id: occ.id,
      });
    });
  }

  /* ---- items: no local metadata — just an ordered list of ids into
     data/items.json, which is the one place name/description/kind/source/
     roll/image live for any item. Well-formed, unique, pointing at an item
     that actually exists (cross-file, against validItemIds from
     validateItems()), and — per the "FULL ITEM AND CONSUMABLE CATALOGUE"
     section of CLAUDE.md — covering exactly ci1-60/cc1-60/hi1-60/hc1-60
     once each (240 total), never more, never fewer. ---- */

  const seenItemIds = new Set();
  const itemPrefixCounts = { ci: new Set(), cc: new Set(), hi: new Set(), hc: new Set() };
  if (data.items === undefined) {
    reporter.error('$.items', 'items is required (may be an empty array).');
  } else if (!Array.isArray(data.items)) {
    reporter.error('$.items', `Must be an array, got ${describeType(data.items)}.`);
  } else {
    data.items.forEach((id, i) => {
      const p = `$.items[${i}]`;
      if (!isNonEmptyString(id) || !/^[a-z0-9]+$/.test(id)) {
        reporter.error(p, `Item id must be a non-empty lowercase alphanumeric string (got ${JSON.stringify(id)}).`);
        return;
      }
      if (seenItemIds.has(id)) { reporter.error(p, `Duplicate item id "${id}".`, id); return; }
      seenItemIds.add(id);
      if (validItemIds && !validItemIds.has(id)) {
        reporter.error(p, `Unknown item id "${id}" — not found in data/items.json.`, id);
      }
      const m = id.match(/^(ci|cc|hi|hc)(\d+)$/);
      if (m) itemPrefixCounts[m[1]].add(Number(m[2]));
    });

    if (data.items.length !== 240) {
      reporter.error('$.items', `Expected exactly 240 Prep item references, got ${data.items.length}.`);
    }
    Object.entries(itemPrefixCounts).forEach(([prefix, rolls]) => {
      for (let n = 1; n <= 60; n++) {
        if (!rolls.has(n)) reporter.error('$.items', `Prep item references are missing "${prefix}${n}".`);
      }
      const extra = [...rolls].filter(n => n < 1 || n > 60);
      if (extra.length) reporter.error('$.items', `Prep item references include out-of-range "${prefix}" numbers: ${extra.join(', ')} (expected 1-60 only).`);
    });
  }

  return facts;
}

/* ---------------- data/journey.json ---------------- */

function validateExactRollCoverage(rows, lo, hi, reporter, basePath, label) {
  const seenAt = new Map();
  rows.forEach((row, i) => {
    if (!isPlainObject(row)) return; // already reported by the row validator
    const p = `${basePath}[${i}].roll`;
    const roll = row.roll;
    if (!isFiniteInteger(roll)) { reporter.error(p, `${label} row ${i} has a non-integer roll ${JSON.stringify(roll)}.`); return; }
    if (roll < lo || roll > hi) { reporter.error(p, `${label} roll ${roll} is outside the valid range ${lo}-${hi}.`); return; }
    if (seenAt.has(roll)) { reporter.error(p, `${label} has a duplicate roll ${roll} (also at index ${seenAt.get(roll)}).`); return; }
    seenAt.set(roll, i);
  });
  for (let v = lo; v <= hi; v++) {
    if (!seenAt.has(v)) reporter.error(basePath, `${label} is missing roll ${v}.`);
  }
}

function validateRangeCoverage(rows, lo, hi, reporter, basePath, label) {
  const covered = new Array(hi - lo + 1).fill(null);
  rows.forEach((row, i) => {
    if (!isPlainObject(row)) return;
    const p = `${basePath}[${i}]`;
    const mn = row.min, mx = row.max;
    if (!isFiniteInteger(mn) || !isFiniteInteger(mx)) { reporter.error(p, `${label} row ${i} has non-integer min/max.`); return; }
    if (mn > mx) { reporter.error(p, `${label} row ${i} has min (${mn}) greater than max (${mx}).`); return; }
    if (mn < lo || mx > hi) reporter.error(p, `${label} row ${i} range ${mn}-${mx} is outside ${lo}-${hi}.`);
    for (let v = Math.max(mn, lo); v <= Math.min(mx, hi); v++) {
      if (covered[v - lo] !== null) reporter.error(p, `${label} row ${i} overlaps roll ${v} with row ${covered[v - lo]}.`);
      else covered[v - lo] = i;
    }
  });
  covered.forEach((owner, idx) => { if (owner === null) reporter.error(basePath, `${label} is missing coverage for roll ${idx + lo}.`); });
}

function validateHabitatRow(row, jsonPath, reporter, facts) {
  if (!isPlainObject(row)) { reporter.error(jsonPath, `Row must be an object, got ${describeType(row)}.`); return; }
  checkDangerousKeys(row, jsonPath, reporter);
  if (row.shadowblight === true) return;
  if (!TERRAIN_BIOMES.includes(row.biome)) {
    reporter.error(`${jsonPath}.biome`, `Unsupported or missing terrain biome ${JSON.stringify(row.biome)}.`);
  } else {
    facts.usedBiomes.add(row.biome);
  }
  if (row.examples === undefined) reporter.error(`${jsonPath}.examples`, 'Row is missing examples.');
  else validateBilingualString(row.examples, `${jsonPath}.examples`, reporter, { requireEn: true });
}

function validateEncounterRow(row, jsonPath, reporter) {
  if (!isPlainObject(row)) { reporter.error(jsonPath, `Row must be an object, got ${describeType(row)}.`); return; }
  checkDangerousKeys(row, jsonPath, reporter);
  const hasText = row.text !== undefined;
  const hasCombine = row.combine !== undefined;
  if (hasText && hasCombine) { reporter.error(jsonPath, 'Row must not have both text and combine.'); return; }
  if (!hasText && !hasCombine) { reporter.error(jsonPath, 'Row must have either text or combine.'); return; }
  if (hasCombine && row.combine !== true) reporter.error(`${jsonPath}.combine`, 'combine must be exactly true.');
  if (hasText) validateBilingualString(row.text, `${jsonPath}.text`, reporter, { requireEn: true });
}

function validateTerrainRow(row, jsonPath, reporter) {
  if (!isPlainObject(row)) { reporter.error(jsonPath, `Row must be an object, got ${describeType(row)}.`); return; }
  checkDangerousKeys(row, jsonPath, reporter);
  if (!isFiniteInteger(row.roll)) reporter.error(`${jsonPath}.roll`, 'roll must be an integer.');
  if (!isFiniteInteger(row.days) || row.days <= 0) reporter.error(`${jsonPath}.days`, 'days must be a positive integer.');
  if (row.name === undefined) reporter.error(`${jsonPath}.name`, 'name is required.');
  else validateBilingualString(row.name, `${jsonPath}.name`, reporter, { requireEn: true });
  if (row.text === undefined) reporter.error(`${jsonPath}.text`, 'text is required.');
  else validateBilingualString(row.text, `${jsonPath}.text`, reporter, { requireEn: true });
}

function validateRumorRow(row, jsonPath, reporter) {
  if (!isPlainObject(row)) { reporter.error(jsonPath, `Row must be an object, got ${describeType(row)}.`); return; }
  checkDangerousKeys(row, jsonPath, reporter);
  if (!isFiniteInteger(row.roll)) reporter.error(`${jsonPath}.roll`, 'roll must be an integer.');
  if (row.text === undefined) reporter.error(`${jsonPath}.text`, 'text is required.');
  else validateBilingualString(row.text, `${jsonPath}.text`, reporter, { requireEn: true });
}

function validateSanctuaryRow(row, jsonPath, reporter, tableKey) {
  if (!isPlainObject(row)) { reporter.error(jsonPath, `Row must be an object, got ${describeType(row)}.`); return; }
  checkDangerousKeys(row, jsonPath, reporter);
  const hasText = row.text !== undefined;
  const hasCombine = row.combine !== undefined;
  if (hasCombine && tableKey !== 'politics') {
    reporter.error(`${jsonPath}.combine`, `"combine" is only supported on the "politics" table, not "${tableKey}".`);
    return;
  }
  if (hasText && hasCombine) { reporter.error(jsonPath, 'Row must not have both text and combine.'); return; }
  if (!hasText && !hasCombine) { reporter.error(jsonPath, 'Row must have either text or combine.'); return; }
  if (hasCombine && row.combine !== true) reporter.error(`${jsonPath}.combine`, 'combine must be exactly true.');
  if (hasText) validateBilingualString(row.text, `${jsonPath}.text`, reporter, { requireEn: true });
}

function validateSanctuary(list, reporter) {
  if (!Array.isArray(list)) { reporter.error('$.sanctuary', 'sanctuary must be an array.'); return; }
  const seenKeys = new Map();
  list.forEach((tbl, i) => {
    const p = `$.sanctuary[${i}]`;
    if (!isPlainObject(tbl)) { reporter.error(p, `Table entry must be an object, got ${describeType(tbl)}.`); return; }
    checkDangerousKeys(tbl, p, reporter);
    if (!isNonEmptyString(tbl.key) || !SANCTUARY_KEYS.includes(tbl.key)) {
      reporter.error(`${p}.key`, `Unsupported or missing sanctuary table key ${JSON.stringify(tbl.key)}.`);
    } else if (seenKeys.has(tbl.key)) {
      reporter.error(`${p}.key`, `Duplicate sanctuary table key "${tbl.key}" (also at index ${seenKeys.get(tbl.key)}).`);
    } else {
      seenKeys.set(tbl.key, i);
    }
    if (!isFiniteInteger(tbl.die) || tbl.die < 1) { reporter.error(`${p}.die`, 'die must be a positive integer.'); return; }
    if (!Array.isArray(tbl.rows)) { reporter.error(`${p}.rows`, 'rows must be an array.'); return; }
    tbl.rows.forEach((row, ri) => validateSanctuaryRow(row, `${p}.rows[${ri}]`, reporter, tbl.key));
    validateExactRollCoverage(tbl.rows, 1, tbl.die, reporter, `${p}.rows`, `Sanctuary table "${tbl.key}"`);
  });
  SANCTUARY_KEYS.forEach(k => { if (!seenKeys.has(k)) reporter.error('$.sanctuary', `Missing required sanctuary table "${k}".`); });
}

function validateNameElements(list, reporter) {
  if (!Array.isArray(list)) { reporter.error('$.nameElements', 'nameElements must be an array.'); return; }
  list.forEach((row, i) => {
    const p = `$.nameElements[${i}]`;
    if (!isPlainObject(row)) { reporter.error(p, `Row must be an object, got ${describeType(row)}.`); return; }
    checkDangerousKeys(row, p, reporter);
    if (!isFiniteInteger(row.roll)) reporter.error(`${p}.roll`, 'roll must be an integer.');
    if (!Array.isArray(row.parts) || row.parts.length === 0) {
      reporter.error(`${p}.parts`, 'parts must be a non-empty array.');
    } else {
      row.parts.forEach((part, pi) => { if (!isNonEmptyString(part)) reporter.error(`${p}.parts[${pi}]`, 'Every part must be a non-empty string.'); });
    }
  });
  validateExactRollCoverage(list, 1, 100, reporter, '$.nameElements', 'nameElements');
}

function validateJourney(data, file, diagnostics) {
  const reporter = createReporter(file, diagnostics);
  const facts = { usedBiomes: new Set() };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  if (!isNonEmptyString(data.source)) reporter.error('$.source', 'source must be a non-empty string.');

  if (!Array.isArray(data.habitat)) {
    reporter.error('$.habitat', 'habitat must be an array.');
  } else {
    data.habitat.forEach((row, i) => validateHabitatRow(row, `$.habitat[${i}]`, reporter, facts));
    validateRangeCoverage(data.habitat, 1, 20, reporter, '$.habitat', 'habitat table');
  }

  if (!Array.isArray(data.encounter)) {
    reporter.error('$.encounter', 'encounter must be an array.');
  } else {
    data.encounter.forEach((row, i) => validateEncounterRow(row, `$.encounter[${i}]`, reporter));
    validateExactRollCoverage(data.encounter, 2, 14, reporter, '$.encounter', 'encounter table');
  }

  if (!Array.isArray(data.terrain)) {
    reporter.error('$.terrain', 'terrain must be an array.');
  } else {
    data.terrain.forEach((row, i) => validateTerrainRow(row, `$.terrain[${i}]`, reporter));
    validateExactRollCoverage(data.terrain, 1, 4, reporter, '$.terrain', 'terrain table');
  }

  if (!Array.isArray(data.rumors)) {
    reporter.error('$.rumors', 'rumors must be an array.');
  } else {
    data.rumors.forEach((row, i) => validateRumorRow(row, `$.rumors[${i}]`, reporter));
    validateExactRollCoverage(data.rumors, 1, 100, reporter, '$.rumors', 'rumors table');
  }

  validateSanctuary(data.sanctuary, reporter);

  if (!Array.isArray(data.nameElements)) reporter.error('$.nameElements', 'nameElements must be an array.');
  else validateNameElements(data.nameElements, reporter);

  return facts;
}

/* ---------------- data/i18n.json ---------------- */

function extractPlaceholders(str) {
  return (String(str).match(/\{[A-Za-z0-9_]+\}/g) || []).sort();
}
function arraysEqual(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function validateI18n(data, file, diagnostics) {
  const reporter = createReporter(file, diagnostics);
  const facts = { en: null, ru: null };
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return facts; }
  checkDangerousKeys(data, '$', reporter);

  const enOk = isPlainObject(data.en);
  const ruOk = isPlainObject(data.ru);
  if (!enOk) reporter.error('$.en', 'en must be an object.');
  if (!ruOk) reporter.error('$.ru', 'ru must be an object.');
  if (!enOk || !ruOk) return facts;

  checkDangerousKeys(data.en, '$.en', reporter);
  checkDangerousKeys(data.ru, '$.ru', reporter);

  Object.entries(data.en).forEach(([k, v]) => { if (typeof v !== 'string') reporter.error(`$.en.${k}`, `Value for "${k}" must be a string.`); });
  Object.entries(data.ru).forEach(([k, v]) => { if (typeof v !== 'string') reporter.error(`$.ru.${k}`, `Value for "${k}" must be a string.`); });

  const enKeys = new Set(Object.keys(data.en));
  const ruKeys = new Set(Object.keys(data.ru));
  for (const k of enKeys) if (!ruKeys.has(k)) reporter.error(`$.ru.${k}`, `Key "${k}" exists in English but not Russian.`, k);
  for (const k of ruKeys) if (!enKeys.has(k)) reporter.error(`$.en.${k}`, `Key "${k}" exists in Russian but not English.`, k);

  for (const k of enKeys) {
    if (!ruKeys.has(k) || typeof data.en[k] !== 'string' || typeof data.ru[k] !== 'string') continue;
    const pe = extractPlaceholders(data.en[k]);
    const pr = extractPlaceholders(data.ru[k]);
    if (!arraysEqual(pe, pr)) {
      reporter.error(`$.ru.${k}`, `Placeholders differ between English (${JSON.stringify(pe)}) and Russian (${JSON.stringify(pr)}) for key "${k}".`, k);
    }
  }

  if (isNonEmptyString(data.en.compatibility_label) && isNonEmptyString(data.ru.compatibility_label)
    && data.en.compatibility_label !== data.ru.compatibility_label) {
    reporter.error('$.ru.compatibility_label', 'compatibility_label must be identical in English and Russian.', 'compatibility_label');
  }

  facts.en = data.en;
  facts.ru = data.ru;
  return facts;
}

function checkRequiredI18nKey(key, i18n, diagnostics, usageDescription) {
  const enOk = isNonEmptyString(i18n.en[key]);
  const ruOk = isNonEmptyString(i18n.ru[key]);
  const suffix = usageDescription ? ` (${usageDescription})` : '';
  if (!enOk) diagnostics.push({ severity: 'error', file: 'data/i18n.json', path: `$.en.${key}`, message: `Missing i18n key "${key}"${suffix}.`, id: key });
  if (!ruOk) diagnostics.push({ severity: 'error', file: 'data/i18n.json', path: `$.ru.${key}`, message: `Missing i18n key "${key}"${suffix}.`, id: key });
}

function requireI18nKeysForUsedValues(usedValues, prefix, i18n, diagnostics, describeUsage) {
  for (const val of usedValues) {
    checkRequiredI18nKey(`${prefix}_${val}`, i18n, diagnostics, describeUsage(val));
  }
}

/* ---------------- literal i18n key scan of js/app.js ---------------- */

/** Only two shapes count as "the complete argument is a string literal": a
 * bare literal, or `<condition> ? 'a' : 'b'` where both branches are
 * literals — the condition itself may contain unrelated string literals
 * (`kind === 'region'`) that must not be mistaken for a translation key.
 * Anything else (a bare variable, string concatenation like `'type_' + x`)
 * is a dynamic lookup and is deliberately left alone — see section 12.3. */
function extractCompleteLiterals(arg) {
  const trimmed = arg.trim();
  let m = trimmed.match(/^(['"])([A-Za-z][A-Za-z0-9_]*)\1$/);
  if (m) return [m[2]];
  m = trimmed.match(/^.*?\?\s*(['"])([A-Za-z][A-Za-z0-9_]*)\1\s*:\s*(['"])([A-Za-z][A-Za-z0-9_]*)\3\s*$/);
  if (m) return [m[2], m[4]];
  return [];
}

function scanLiteralI18nKeys(source) {
  const keys = new Set();
  for (let i = 0; i < source.length; i++) {
    if (source[i] === 't' && source[i + 1] === '(' && !/[A-Za-z0-9_$]/.test(source[i - 1] || '')) {
      let depth = 1, j = i + 2;
      while (j < source.length && depth > 0) {
        if (source[j] === '(') depth++;
        else if (source[j] === ')') depth--;
        j++;
      }
      extractCompleteLiterals(source.slice(i + 2, j - 1)).forEach(k => keys.add(k));
    }
  }
  return [...keys];
}

function scanDataI18nAttributes(html) {
  const keys = new Set();
  const re = /data-i18n(?:-[a-z]+)?="([A-Za-z0-9_]+)"/g;
  let m;
  while ((m = re.exec(html))) keys.add(m[1]);
  return [...keys];
}

/* Keys reached only through indirection the static scan above can't resolve:
 * SANCTUARY_ROWS in js/app.js pairs each Journey row key with an i18n key
 * name, then looks it up as t(labelKey) — a variable, not a literal; and
 * recoveryMessageKeys() in js/safe-storage.js returns one of these key names
 * dynamically for reportStorageRecovery() to t(). Both sets are otherwise
 * ordinary required UI strings, so they're listed here by hand instead. */
const EXTRA_REQUIRED_I18N_KEYS = [
  'journey_k_trade', 'journey_k_quirk', 'journey_k_crisis', 'journey_k_drive',
  'journey_k_politics', 'journey_k_settlement_size', 'journey_k_population',
  'journey_k_habitat', 'journey_k_size', 'journey_k_encounter', 'journey_k_terrain', 'journey_k_rumor',
  'storage_unavailable_warning', 'storage_recovery_warning', 'storage_recovery_backup_note',
  // Prep's adversary Type labels: js/app.js looks these up as
  // t('adversary_type_' + adv.type) — a dynamic lookup the literal scan
  // above can't resolve, so every one of the ten allowed Type keys is
  // listed here by hand instead, same as the journey_k_*/storage_* keys.
  ...ADVERSARY_TYPES.map(t => `adversary_type_${t}`),
];

/* ---------------- local biome asset check ---------------- */

const BIOME_ART_WIDTHS = [100, 200, 250, 300];
const BIOME_THUMB_SIZES = [48, 96, 144];   // 1x / 2x / 3x of the 48px Prep thumbnail

function validateBiomeAssets(rootPath, usedBiomes, diagnostics) {
  for (const biome of usedBiomes) {
    for (const w of BIOME_ART_WIDTHS) {
      const rel = `img/biomes/${biome}-${w}.avif`;
      if (!fs.existsSync(path.join(rootPath, rel))) {
        diagnostics.push({ severity: 'error', file: rel, path: '$', message: `Missing biome art asset required by biome "${biome}" (see biomeArtHtml() in js/app.js).`, id: biome });
      }
    }
    for (const size of BIOME_THUMB_SIZES) {
      const rel = `img/biomes/${biome}-thumb-${size}.webp`;
      if (!fs.existsSync(path.join(rootPath, rel))) {
        diagnostics.push({ severity: 'error', file: rel, path: '$', message: `Missing biome Prep thumbnail required by biome "${biome}" (see biomeThumbAttrs() in js/app.js; run scripts/generate-biome-thumbs.js).`, id: biome });
      }
    }
    const relWebp = `img/biomes/${biome}-200.webp`;
    if (!fs.existsSync(path.join(rootPath, relWebp))) {
      diagnostics.push({ severity: 'error', file: relWebp, path: '$', message: `Missing biome art fallback asset required by biome "${biome}" (see biomeArtHtml() in js/app.js).`, id: biome });
    }
  }
}

/* ---------------- data/darkheart-scenes.json ---------------- */

/** Maps the manifest analysis (scripts/lib/darkheart-scenes.js) onto
 * diagnostics. Returns the coverage facts for the CLI summary. */
function validateDarkheartScenes(data, file, diagnostics, rootPath, environments, affinityThemes) {
  const analysis = DarkheartScenes.analyzeManifest(data, {
    environments,
    affinityThemes,
    resolveArt: env => CatalogArt.resolveCatalogArt(env, ListCoverArt),
    biomeAssetExists: biome => fs.existsSync(path.join(rootPath, 'img', 'biomes', `${biome}-200.webp`)),
  });
  for (const p of analysis.problems) {
    diagnostics.push({ severity: p.severity, file, path: p.path, message: p.message, id: p.id });
  }
  return analysis.coverage;
}

/* ---------------- data/darkheart-suitability.json ---------------- */

/** Maps the suitability analysis (js/darkheart-suitability.js) onto diagnostics (PD-104). */
function validateDarkheartSuitability(data, file, diagnostics, environments, affinityThemes) {
  const analysis = DarkheartSuitability.analyze(data, { environments, affinityThemes });
  for (const p of analysis.problems) diagnostics.push({ severity: p.severity, file, path: p.path, message: p.message, id: p.id });
  return analysis.coverage;
}

/* ---------------- data/darkheart-affinity.json ---------------- */

/** The small adversary-theme classification the Darkheart encounter engine reads
 * (PD-099). Every adversary id must exist in the Prep catalogue and every theme
 * must be declared; unknown keys are errors. Returns the declared theme ids. */
function validateDarkheartAffinity(data, file, diagnostics, adversaryIds, adversaryTiers) {
  const err = (p, message, id) => diagnostics.push({ severity: 'error', file, path: p, message, id: id == null ? null : String(id) });
  if (!data || typeof data !== 'object' || Array.isArray(data)) { err('$', 'Affinity file must be an object.'); return []; }
  for (const k of Object.keys(data)) if (!['_note', 'schema', 'themes', 'adversaries'].includes(k)) err(`$.${k}`, `Unknown key "${k}".`);
  if (data.schema !== 1) err('$.schema', 'schema must be 1.');
  const themes = data.themes && typeof data.themes === 'object' && !Array.isArray(data.themes) ? data.themes : null;
  if (!themes || !Object.keys(themes).length) { err('$.themes', 'themes must declare at least one theme.'); return []; }
  const ids = Object.keys(themes);
  for (const [id, t] of Object.entries(themes)) {
    const p = `$.themes.${id}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) err(p, `Theme id "${id}" must be a lowercase slug.`, id);
    if (!t || typeof t !== 'object' || !t.name || typeof t.name.en !== 'string' || !t.name.en.trim() || typeof t.name.ru !== 'string' || !/[Ѐ-ӿ]/.test(t.name.ru)) err(`${p}.name`, 'Theme needs a bilingual name { en, ru } (RU in Cyrillic).', id);
    if (!t || !Array.isArray(t.related)) err(`${p}.related`, 'related must be an array (possibly empty).', id);
    else t.related.forEach((r, i) => { if (!ids.includes(r) || r === id) err(`${p}.related[${i}]`, `related theme "${r}" is unknown or the theme itself.`, id); });
  }
  const advs = data.adversaries && typeof data.adversaries === 'object' && !Array.isArray(data.adversaries) ? data.adversaries : null;
  if (!advs) { err('$.adversaries', 'adversaries must map adversary ids to theme lists.'); return ids; }
  for (const [advId, list] of Object.entries(advs)) {
    const p = `$.adversaries.${advId}`;
    if (adversaryIds && adversaryIds.size && !adversaryIds.has(advId)) err(p, `Unknown adversary id "${advId}" (not in data/prep.json).`, advId);
    if (!Array.isArray(list) || !list.length) err(p, 'Each adversary needs a non-empty theme list.', advId);
    else {
      const seen = new Set();
      list.forEach((th, i) => {
        if (!ids.includes(th)) err(`${p}[${i}]`, `Unknown theme "${th}".`, advId);
        else if (seen.has(th)) err(`${p}[${i}]`, `Theme "${th}" is listed twice.`, advId);
        seen.add(th);
      });
    }
  }
  /* PD-108: the neutral top-up must always be able to give the Master six same-tier candidates. */
  if (themes.neutral && adversaryTiers && adversaryTiers.size) {
    for (const tier of [1, 2, 3, 4]) {
      const n = Object.entries(advs).filter(([advId, list]) => Array.isArray(list) && list.includes('neutral') && adversaryTiers.get(advId) === tier).length;
      if (n < DARKHEART_MIN_POOL) err('$.adversaries', `The neutral theme has ${n} Tier ${tier} adversaries; at least ${DARKHEART_MIN_POOL} are needed (PD-108).`, `tier-${tier}`);
    }
  }
  return ids;
}
const DARKHEART_MIN_POOL = 6;   // js/darkheart-encounter.js MIN_POOL

/* ---------------- orchestration ---------------- */

function sortDiagnostics(diagnostics) {
  diagnostics.sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.path !== b.path) return a.path < b.path ? -1 : 1;
    if (a.message !== b.message) return a.message < b.message ? -1 : 1;
    return 0;
  });
}

const FILES = {
  environments: 'data/environments.json',
  regions: 'data/regions.json',
  adversaries: 'data/adversaries.json',
  items: 'data/items.json',
  prep: 'data/prep.json',
  journey: 'data/journey.json',
  i18n: 'data/i18n.json',
};
/* Optional file: the Darkheart compatibility manifest (PD-097). Validated when
 * present (a fixture repository without it is fine), and a test pins that the
 * production checkout has it. */
const DARKHEART_FILE = 'data/darkheart-scenes.json';
const DARKHEART_AFFINITY_FILE = 'data/darkheart-affinity.json';
const DARKHEART_SUITABILITY_FILE = 'data/darkheart-suitability.json';

function validateRepositoryData(rootPath) {
  const diagnostics = [];

  const loaded = {};
  for (const [key, rel] of Object.entries(FILES)) {
    loaded[key] = readJsonFile(path.join(rootPath, rel), rel, diagnostics);
  }

  const i18nFacts = loaded.i18n !== null ? validateI18n(loaded.i18n, FILES.i18n, diagnostics) : { en: null, ru: null };
  const envFacts = loaded.environments !== null
    ? validateEnvironments(loaded.environments, FILES.environments, diagnostics)
    : { ids: new Set(), usedTypes: new Set(), usedBiomes: new Set(), usedFeatureTypes: new Set(), featuredAdversaryRefs: [] };
  if (loaded.regions !== null) validateRegions(loaded.regions, FILES.regions, diagnostics, envFacts.ids);
  const advFacts = loaded.adversaries !== null
    ? validateAdversaries(loaded.adversaries, FILES.adversaries, diagnostics)
    : { ids: new Set(), usedRoles: new Set(), usedRanges: new Set(), usedDamageTypes: new Set(), usedFeatureTypes: new Set() };
  const itemFacts = loaded.items !== null
    ? validateItems(loaded.items, FILES.items, diagnostics)
    : { itemIds: new Set(), usedKinds: new Set(), usedSrcs: new Set() };
  const prepFacts = loaded.prep !== null
    ? validatePrep(loaded.prep, FILES.prep, diagnostics, rootPath, itemFacts.itemIds)
    : { adversaryIds: new Set(), adversaryTiers: new Map() };
  const journeyFacts = loaded.journey !== null
    ? validateJourney(loaded.journey, FILES.journey, diagnostics)
    : { usedBiomes: new Set() };

  // Darkheart compatibility manifest (optional file; references environment ids, features and artwork)
  let darkheartCoverage = null;
  let darkheartSuitability = null;
  if (fs.existsSync(path.join(rootPath, DARKHEART_FILE))) {
    const darkheart = readJsonFile(path.join(rootPath, DARKHEART_FILE), DARKHEART_FILE, diagnostics);
    const envList = loaded.environments && Array.isArray(loaded.environments.environments) ? loaded.environments.environments : [];
    let affinityThemes;
    if (fs.existsSync(path.join(rootPath, DARKHEART_AFFINITY_FILE))) {
      const affinity = readJsonFile(path.join(rootPath, DARKHEART_AFFINITY_FILE), DARKHEART_AFFINITY_FILE, diagnostics);
      if (affinity !== null) affinityThemes = validateDarkheartAffinity(affinity, DARKHEART_AFFINITY_FILE, diagnostics, prepFacts.adversaryIds, prepFacts.adversaryTiers);
    }
    if (darkheart !== null) darkheartCoverage = validateDarkheartScenes(darkheart, DARKHEART_FILE, diagnostics, rootPath, envList, affinityThemes);
    if (fs.existsSync(path.join(rootPath, DARKHEART_SUITABILITY_FILE))) {
      const suitability = readJsonFile(path.join(rootPath, DARKHEART_SUITABILITY_FILE), DARKHEART_SUITABILITY_FILE, diagnostics);
      if (suitability !== null) darkheartSuitability = validateDarkheartSuitability(suitability, DARKHEART_SUITABILITY_FILE, diagnostics, envList, affinityThemes);
    }
  }

  // Ambience list (optional file, PD-124): references environment ids only
  let ambienceSummary = null;
  if (fs.existsSync(path.join(rootPath, AMBIENCE_FILE))) {
    const ambience = readJsonFile(path.join(rootPath, AMBIENCE_FILE), AMBIENCE_FILE, diagnostics);
    if (ambience !== null) {
      ambienceSummary = validateAmbience(ambience, AMBIENCE_FILE, diagnostics, envFacts.ids, prepFacts.adversaryIds);
      const envList = loaded.environments && Array.isArray(loaded.environments.environments) ? loaded.environments.environments : [];
      envList.forEach(env => {
        if (isPlainObject(env) && typeof env.id === 'string' && Array.isArray(ambience.tracks) && Ambience.candidates(ambience, env).length < 3) {
          diagnostics.push({ severity: 'warning', file: AMBIENCE_FILE, path: '$.environments.' + env.id, message: 'Environment "' + env.id + '" has fewer than three suitable recordings.', id: env.id });
        }
      });
    }
  }

  // Trap base (optional file, PD-143): self-contained, references nothing else
  let trapSummary = null;
  let trapMapSummary = null;
  if (fs.existsSync(path.join(rootPath, TRAPS_FILE))) {
    const traps = readJsonFile(path.join(rootPath, TRAPS_FILE), TRAPS_FILE, diagnostics);
    if (traps !== null) trapSummary = validateTraps(traps, TRAPS_FILE, diagnostics);
    // Environment -> trap mapping (PD-144): needs the base, references environment and trap ids
    if (traps !== null && fs.existsSync(path.join(rootPath, ENVIRONMENT_TRAPS_FILE))) {
      const map = readJsonFile(path.join(rootPath, ENVIRONMENT_TRAPS_FILE), ENVIRONMENT_TRAPS_FILE, diagnostics);
      const envList = loaded.environments && Array.isArray(loaded.environments.environments) ? loaded.environments.environments : [];
      if (map !== null) trapMapSummary = validateEnvironmentTraps(map, ENVIRONMENT_TRAPS_FILE, diagnostics, envList, traps);
    }
  }

  // cross-file: featured adversary references
  envFacts.featuredAdversaryRefs.forEach(ref => {
    if (!advFacts.ids.has(ref.advId)) {
      diagnostics.push({ severity: 'error', file: FILES.environments, path: ref.jsonPath, message: `Environment "${ref.envId}" references unknown featured adversary "${ref.advId}".`, id: ref.advId });
    }
  });

  // cross-file: i18n key requirements (literal app usage + data-driven enums)
  if (i18nFacts.en && i18nFacts.ru) {
    let appJsSource = '';
    let indexHtmlSource = '';
    try { appJsSource = fs.readFileSync(path.join(rootPath, 'js', 'app.js'), 'utf8'); } catch { /* optional for fixtures */ }
    try { indexHtmlSource = fs.readFileSync(path.join(rootPath, 'index.html'), 'utf8'); } catch { /* optional for fixtures */ }

    const literalKeys = new Set([
      ...scanLiteralI18nKeys(appJsSource),
      ...scanDataI18nAttributes(indexHtmlSource),
      ...EXTRA_REQUIRED_I18N_KEYS,
    ]);
    literalKeys.forEach(key => checkRequiredI18nKey(key, i18nFacts, diagnostics, 'referenced by js/app.js'));

    requireI18nKeysForUsedValues(envFacts.usedTypes, 'type', i18nFacts, diagnostics, v => `used as environment type "${v}"`);
    const usedBiomes = new Set([...envFacts.usedBiomes, ...journeyFacts.usedBiomes]);
    requireI18nKeysForUsedValues(usedBiomes, 'biome', i18nFacts, diagnostics, v => `used as biome "${v}"`);
    const usedFeatureTypes = new Set([...envFacts.usedFeatureTypes, ...advFacts.usedFeatureTypes]);
    requireI18nKeysForUsedValues(usedFeatureTypes, 'feature', i18nFacts, diagnostics, v => `used as feature type "${v}"`);
    requireI18nKeysForUsedValues(advFacts.usedRoles, 'role', i18nFacts, diagnostics, v => `used as adversary role "${v}"`);
    requireI18nKeysForUsedValues(advFacts.usedRanges, 'range', i18nFacts, diagnostics, v => `used as attack range "${v}"`);
    requireI18nKeysForUsedValues(advFacts.usedDamageTypes, 'damage', i18nFacts, diagnostics, v => `used as damage type "${v}"`);
    // Prep's items are just ids into data/items.json now, so every
    // kind/src they could use is already covered by the itemFacts checks
    // above — nothing prep-specific left to require here.
    requireI18nKeysForUsedValues(itemFacts.usedKinds, 'item_kind', i18nFacts, diagnostics, v => `used as item kind "${v}"`);
    requireI18nKeysForUsedValues(itemFacts.usedSrcs, 'item_src', i18nFacts, diagnostics, v => `used as item src "${v}"`);
  }

  validateBiomeAssets(rootPath, envFacts.usedBiomes, diagnostics);

  sortDiagnostics(diagnostics);
  const errorCount = diagnostics.filter(d => d.severity === 'error').length;
  const warningCount = diagnostics.filter(d => d.severity === 'warning').length;
  return { diagnostics, errorCount, warningCount, darkheartCoverage, darkheartSuitability, ambience: ambienceSummary, traps: trapSummary, environmentTraps: trapMapSummary };
}


/* ---------------- data/ambience.json ---------------- */

const AMBIENCE_FILE = 'data/ambience.json';
const AMBIENCE_KINDS = ['ambience', 'music', 'song'];
const AMBIENCE_SKIP_REASONS = ['combat', 'off-theme', 'not a track', 'out of scope'];

/** The ambience list (PD-124): tracks and environment profiles share one fixed tag vocabulary; every id is real, no
 * recording is listed twice, and an environment with no listed profile is only a warning (the matcher derives one). */
function validateAmbience(data, file, diagnostics, envIds, adversaryIds) {
  const err = (p, message, id) => diagnostics.push({ severity: 'error', file, path: p, message, id });
  const warn = (p, message, id) => diagnostics.push({ severity: 'warning', file, path: p, message, id });
  if (!isPlainObject(data)) { err('$', 'Must be an object.'); return null; }
  if (data.version !== 1) err('$.version', 'Must be 1.');
  const voc = isPlainObject(data.vocabulary) ? data.vocabulary : {};
  const vocab = new Set();
  ['places', 'moods'].forEach(group => {
    if (!Array.isArray(voc[group]) || !voc[group].length) { err('$.vocabulary.' + group, 'Must be a non-empty array.'); return; }
    voc[group].forEach((t, i) => {
      if (!isSlug(t)) err('$.vocabulary.' + group + '[' + i + ']', 'Tag "' + t + '" must be a lowercase slug.');
      else if (vocab.has(t)) err('$.vocabulary.' + group + '[' + i + ']', 'Tag "' + t + '" is listed twice.');
      else vocab.add(t);
    });
  });
  const channels = isPlainObject(data.channels) ? data.channels : {};
  if (!Object.keys(channels).length) err('$.channels', 'Must list at least one channel.');
  Object.entries(channels).forEach(([k, c]) => {
    if (!isPlainObject(c) || !isNonEmptyString(c.name) || !isNonEmptyString(c.handle)) err('$.channels.' + k, 'Needs a name and a handle.');
  });
  const checkTags = (p, tags, max) => {
    if (!Array.isArray(tags) || tags.length < 1 || tags.length > max) { err(p, 'Must hold 1 to ' + max + ' tags.'); return; }
    const seen = new Set();
    tags.forEach((t, i) => {
      if (!vocab.has(t)) err(p + '[' + i + ']', 'Unknown tag "' + t + '" (not in the vocabulary).');
      if (seen.has(t)) err(p + '[' + i + ']', 'Tag "' + t + '" repeats.');
      seen.add(t);
    });
  };
  const trackIds = new Set();
  if (!Array.isArray(data.tracks) || !data.tracks.length) err('$.tracks', 'Must be a non-empty array.');
  (Array.isArray(data.tracks) ? data.tracks : []).forEach((t, i) => {
    const p = '$.tracks[' + i + ']';
    if (!isPlainObject(t)) { err(p, 'Must be an object.'); return; }
    if (typeof t.id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(t.id)) err(p + '.id', 'Must be an 11-character YouTube video id.', t.id);
    else if (trackIds.has(t.id)) err(p + '.id', 'Recording "' + t.id + '" is listed twice.', t.id);
    else trackIds.add(t.id);
    if (!channels[t.ch]) err(p + '.ch', 'Unknown channel "' + t.ch + '".', t.id);
    if (!isNonEmptyString(t.title)) err(p + '.title', 'Must be a non-empty string.', t.id);
    if (!isFiniteInteger(t.min) || t.min < 1) err(p + '.min', 'Must be a positive whole number of minutes.', t.id);
    if (!AMBIENCE_KINDS.includes(t.kind)) err(p + '.kind', 'Must be one of ' + AMBIENCE_KINDS.join(', ') + '.', t.id);
    checkTags(p + '.tags', t.tags, 4);
  });
  const profiles = isPlainObject(data.environments) ? data.environments : {};
  Object.entries(profiles).forEach(([id, tags]) => {
    if (envIds.size && !envIds.has(id)) err('$.environments.' + id, 'Unknown environment id "' + id + '".', id);
    checkTags('$.environments.' + id, tags, 4);
  });
  const skippedIds = new Set();
  (Array.isArray(data.skipped) ? data.skipped : []).forEach((s, i) => {
    const p = '$.skipped[' + i + ']';
    if (!isPlainObject(s) || typeof s.id !== 'string') { err(p, 'Needs an id.'); return; }
    if (trackIds.has(s.id)) err(p + '.id', 'Recording "' + s.id + '" is both listed and skipped.', s.id);
    if (skippedIds.has(s.id)) err(p + '.id', 'Recording "' + s.id + '" is skipped twice.', s.id);
    skippedIds.add(s.id);
    if (!channels[s.ch]) err(p + '.ch', 'Unknown channel "' + s.ch + '".', s.id);
    if (!AMBIENCE_SKIP_REASONS.includes(s.reason)) err(p + '.reason', 'Must be one of ' + AMBIENCE_SKIP_REASONS.join(', ') + '.', s.id);
  });
  // One fight recording per adversary (PD-141): ids are real Prep adversaries, tracks are listed fight music.
  const advTracks = isPlainObject(data.adversaries) ? data.adversaries : {};
  const combatIds = new Set((Array.isArray(data.tracks) ? data.tracks : []).filter(t => isPlainObject(t) && Array.isArray(t.tags) && t.tags.includes('combat')).map(t => t.id));
  Object.entries(advTracks).forEach(([id, trackId]) => {
    if (adversaryIds && adversaryIds.size && !adversaryIds.has(id)) err('$.adversaries.' + id, 'Unknown adversary id "' + id + '" (not in data/prep.json).', id);
    if (!combatIds.has(trackId)) err('$.adversaries.' + id, 'Must name a listed recording tagged combat, got "' + trackId + '".', id);
  });
  if (adversaryIds && adversaryIds.size && Object.keys(advTracks).length) {
    adversaryIds.forEach(id => { if (!advTracks[id]) warn('$.adversaries', 'Adversary "' + id + '" has no fight recording yet.', id); });
  }
  let unlisted = 0;
  envIds.forEach(id => {
    if (!profiles[id]) { unlisted++; warn('$.environments', 'Environment "' + id + '" has no ambience profile yet (a profile is derived from its biomes and type).', id); }
  });
  return { adversaries: Object.keys(advTracks).length, tracks: trackIds.size, profiles: Object.keys(profiles).length, skipped: skippedIds.size, unlisted };
}

/* ---------------- data/traps.json ---------------- */

const TRAPS_FILE = 'data/traps.json';
const TRAP_TYPES = ['damaging', 'weakening', 'binding', 'barring', 'displacing', 'social', 'mechanism'];
const TRAP_TRIGGER_KINDS = ['tripwire', 'pressure_plate', 'proximity', 'adversary', 'continuous', 'specific'];
const TRAP_FEATURE_TYPES = ['on_trigger', 'passive', 'action', 'reaction', 'weakness', 'condition'];
const CYRILLIC_DICE_RE = /\d[кдКД]\d/;

/** The trap base (PD-143, docs/data-contracts/traps.md): every text is bilingual on both sides, triggers and features use
 * fixed vocabularies. */
function validateTraps(data, file, diagnostics) {
  const reporter = createReporter(file, diagnostics);
  if (!isPlainObject(data)) { reporter.error('$', `Top-level value must be an object, got ${describeType(data)}.`); return null; }
  checkDangerousKeys(data, '$', reporter);
  if (data.version !== 1) reporter.error('$.version', 'Must be 1.');

  const text = (value, p, id) => {
    if (!isPlainObject(value) || !isNonEmptyString(value.en) || !isNonEmptyString(value.ru)) { reporter.error(p, 'Must be { en, ru } with both texts.', id); return; }
    if (CYRILLIC_DICE_RE.test(value.ru)) reporter.error(`${p}.ru`, 'Dice notation must stay Latin (2d4, never 2к4).', id);
    for (const lang of ['en', 'ru']) {
      if (hasUnformattedOutcomeRun(value[lang], lang)) reporter.error(`${p}.${lang}`, 'Roll outcomes are run-on prose; put each on its own "- **On a success,** …" bullet line.', id);
    }
  };
  const textList = (value, p, id) => {
    const ok = v => Array.isArray(v) && v.length > 0 && v.every(isNonEmptyString);
    if (!isPlainObject(value) || !ok(value.en) || !ok(value.ru)) { reporter.error(p, 'Must be { en, ru } with two non-empty string lists.', id); return; }
    if (value.en.length !== value.ru.length) reporter.error(p, `English and Russian lists differ in length (${value.en.length} and ${value.ru.length}).`, id);
  };
  const feature = (f, p, id, typeRequired) => {
    if (!isPlainObject(f)) { reporter.error(p, `Must be an object, got ${describeType(f)}.`, id); return; }
    if ((typeRequired || f.type !== undefined) && !TRAP_FEATURE_TYPES.includes(f.type)) reporter.error(`${p}.type`, `Unsupported trap feature type ${JSON.stringify(f.type)}.`, id);
    text(f.name, `${p}.name`, id);
    text(f.description, `${p}.description`, id);
  };
  const ids = new Set();
  const byTier = {};
  if (!Array.isArray(data.traps) || !data.traps.length) reporter.error('$.traps', 'Must be a non-empty array.');
  (Array.isArray(data.traps) ? data.traps : []).forEach((trap, i) => {
    const p = `$.traps[${i}]`;
    if (!isPlainObject(trap)) { reporter.error(p, `Trap entry must be an object, got ${describeType(trap)}.`); return; }
    const id = trap.id;
    if (!isSlug(id)) reporter.error(`${p}.id`, `Trap id must be a non-empty lowercase slug (got ${JSON.stringify(id)}).`);
    else if (ids.has(id)) reporter.error(`${p}.id`, `Duplicate trap id "${id}".`, id);
    else ids.add(id);
    if (!isFiniteInteger(trap.tier) || trap.tier < TIER_MIN || trap.tier > TIER_MAX) reporter.error(`${p}.tier`, `Must be an integer from ${TIER_MIN} to ${TIER_MAX}.`, id);
    else byTier[trap.tier] = (byTier[trap.tier] || 0) + 1;
    if (!TRAP_TYPES.includes(trap.type)) reporter.error(`${p}.type`, `Unsupported trap type ${JSON.stringify(trap.type)}.`, id);
    if (!isFiniteInteger(trap.difficulty) || trap.difficulty < DIFFICULTY_MIN || trap.difficulty > DIFFICULTY_MAX) reporter.error(`${p}.difficulty`, `Must be an integer from ${DIFFICULTY_MIN} to ${DIFFICULTY_MAX}.`, id);
    // Stress is the older books' rule (Ghosts!); Traps 2.0 traps have none and say how they are disarmed instead.
    if (trap.stress !== undefined && (!isFiniteInteger(trap.stress) || trap.stress < 1)) reporter.error(`${p}.stress`, 'Must be a positive integer when present.', id);
    if (trap.disarm !== undefined) text(trap.disarm, `${p}.disarm`, id);
    text(trap.name, `${p}.name`, id);
    text(trap.description, `${p}.description`, id);
    textList(trap.motives, `${p}.motives`, id);
    textList(trap.tells, `${p}.tells`, id);
    if (!isNonEmptyString(trap.source)) reporter.error(`${p}.source`, 'Must be a non-empty string.', id);

    if (!Array.isArray(trap.triggers) || !trap.triggers.length) reporter.error(`${p}.triggers`, 'Must be a non-empty array.', id);
    else trap.triggers.forEach((t, ti) => {
      const tp = `${p}.triggers[${ti}]`;
      if (!isPlainObject(t)) { reporter.error(tp, `Must be an object, got ${describeType(t)}.`, id); return; }
      if (!TRAP_TRIGGER_KINDS.includes(t.kind)) reporter.error(`${tp}.kind`, `Unsupported trigger kind ${JSON.stringify(t.kind)}.`, id);
      text(t.text, `${tp}.text`, id);
    });
    if (!Array.isArray(trap.features) || !trap.features.length) reporter.error(`${p}.features`, 'Must be a non-empty array.', id);
    else trap.features.forEach((f, fi) => feature(f, `${p}.features[${fi}]`, id, true));
    if (trap.increase_difficulty !== undefined) {
      if (!Array.isArray(trap.increase_difficulty) || !trap.increase_difficulty.length) reporter.error(`${p}.increase_difficulty`, 'Must be a non-empty array when present.', id);
      else trap.increase_difficulty.forEach((f, fi) => feature(f, `${p}.increase_difficulty[${fi}]`, id, false));
    }
    warnStraightQuotes(trap, p, reporter, id, 'Trap');
    checkRuRangeNames(trap, p, reporter, id, 'Trap');
  });
  return { traps: ids.size, byTier };
}

/* ---------------- data/environment-traps.json ---------------- */

const ENVIRONMENT_TRAPS_FILE = 'data/environment-traps.json';

/** The environment -> trap mapping (PD-144, docs/data-contracts/traps.md): every environment is listed (an empty list is
 * the reviewed answer "none fits"), every trap of the base was weighed against them all (reviewed_traps), every id is real, and a trap the environment's own author names is in its list. */
function validateEnvironmentTraps(data, file, diagnostics, environments, base) {
  const reporter = createReporter(file, diagnostics);
  if (!isPlainObject(data) || !isPlainObject(data.environments)) { reporter.error('$', 'Must be an object with an "environments" object.'); return null; }
  checkDangerousKeys(data, '$', reporter);
  if (data.version !== 1) reporter.error('$.version', 'Must be 1.');
  const traps = (isPlainObject(base) && Array.isArray(base.traps) ? base.traps : []).filter(isPlainObject);
  const trapIds = new Set(traps.map(t => t.id));
  const envs = new Map(environments.filter(isPlainObject).map(e => [e.id, e]));
  const used = new Set();
  // A trap counts as linked only once it was weighed against every environment (/add-trap): the list says which ones were.
  const reviewed = Array.isArray(data.reviewed_traps) ? data.reviewed_traps : [];
  if (!Array.isArray(data.reviewed_traps)) reporter.error('$.reviewed_traps', `Must be an array of trap ids, got ${describeType(data.reviewed_traps)}.`);
  if (new Set(reviewed).size !== reviewed.length) reporter.error('$.reviewed_traps', 'Lists a trap twice.');
  reviewed.forEach((id, i) => { if (!trapIds.has(id)) reporter.error(`$.reviewed_traps[${i}]`, `Unknown trap id ${JSON.stringify(id)} (not in ${TRAPS_FILE}).`); });
  trapIds.forEach(id => { if (!reviewed.includes(id)) reporter.error('$.reviewed_traps', `Trap "${id}" has not been weighed against the environments yet: run node scripts/trap-review-report.js --trap ${id}, add it where it fits, then list it here.`, id); });
  let empty = 0;
  Object.entries(data.environments).forEach(([envId, list]) => {
    const p = `$.environments.${envId}`;
    const env = envs.get(envId);
    if (!env) reporter.error(p, `Unknown environment id "${envId}".`, envId);
    if (!Array.isArray(list)) { reporter.error(p, `Must be an array of trap ids, got ${describeType(list)}.`, envId); return; }
    if (!list.length) empty++;
    if (list.length > TrapMatch.MAX_PER_ENVIRONMENT) reporter.error(p, `At most ${TrapMatch.MAX_PER_ENVIRONMENT} traps per environment, got ${list.length}.`, envId);
    if (new Set(list).size !== list.length) reporter.error(p, `Environment "${envId}" lists a trap twice.`, envId);
    list.forEach((id, i) => {
      if (!trapIds.has(id)) { reporter.error(`${p}[${i}]`, `Unknown trap id ${JSON.stringify(id)} (not in ${TRAPS_FILE}).`, envId); return; }
      used.add(id);
      if (env && TrapMatch.HIGH_TIER_TRAPS.includes(id) && env.tier < TrapMatch.HIGH_TIER_MIN) reporter.error(`${p}[${i}]`, `Trap "${id}" needs an environment of Tier ${TrapMatch.HIGH_TIER_MIN} or higher; "${envId}" is Tier ${env.tier}.`, envId);
    });
  });
  envs.forEach((env, envId) => {
    if (!Object.prototype.hasOwnProperty.call(data.environments, envId)) { reporter.error('$.environments', `Environment "${envId}" has no trap list yet (use [] when no trap fits).`, envId); return; }
    const list = data.environments[envId];
    const named = isPlainObject(env.potential_adversaries) && Array.isArray(env.potential_adversaries.en) ? env.potential_adversaries.en : [];
    traps.forEach(t => {
      const name = isPlainObject(t.name) ? t.name.en : null;
      if (Array.isArray(list) && name && !list.includes(t.id) && named.some(n => n === name || n === `${name} (Trap)`)) reporter.error(`$.environments.${envId}`, `The environment's own Potential Adversaries name "${name}", so its list must contain "${t.id}".`, envId);
    });
  });
  trapIds.forEach(id => { if (!used.has(id)) reporter.warning('$.environments', `Trap "${id}" is offered by no environment.`, id); });
  return { environments: Object.keys(data.environments).length, empty };
}

/* ---------------- CLI ---------------- */

function formatDiagnostics(diagnostics) {
  return diagnostics.map(d => `${d.severity.toUpperCase()} ${d.file} ${d.path}\n  ${d.message}`).join('\n');
}

function main() {
  const rootPath = path.join(__dirname, '..');
  const result = validateRepositoryData(rootPath);
  if (result.diagnostics.length) {
    console.log(formatDiagnostics(result.diagnostics));
    console.log('');
  }
  const dh = result.darkheartCoverage;
  if (dh) {
    console.log(`Darkheart manifest: ${dh.selectable} of ${dh.scenes} scenes selectable (${Object.entries(dh.byMatch).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'}), ${Object.keys(dh.byOutcome).length} of 12 outcomes covered; environments reviewed ${dh.reviewed}, reviewed-none ${dh.reviewedNone}, pending ${dh.pending}, not yet listed ${dh.unlisted} of ${dh.environments}.`);
  }
  const su = result.darkheartSuitability;
  if (su) {
    console.log(`Darkheart suitability: ${su.profiles} profiled environments, ${su.exclusions} excluded, ${su.overrides} overrides; environments per outcome: ${Object.entries(su.byOutcome).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  }
  if (result.ambience) console.log(`Ambience: ${result.ambience.tracks} recordings, ${result.ambience.profiles} environment profiles, ${result.ambience.skipped} skipped (combat, off-theme, out of scope), ${result.ambience.unlisted} environments without a profile.`);
  if (result.traps) console.log(`Traps: ${result.traps.traps} traps (${Object.entries(result.traps.byTier).map(([k, v]) => `tier ${k}: ${v}`).join(', ')}).`);
  if (result.environmentTraps) console.log(`Environment traps: ${result.environmentTraps.environments} environments mapped, ${result.environmentTraps.empty} of them with no fitting trap.`);
  console.log(`Data validation complete: ${result.errorCount} errors, ${result.warningCount} warnings.`);
  process.exitCode = result.errorCount > 0 ? 1 : 0;
}

if (require.main === module) main();

module.exports = {
  validateRepositoryData,
  validateEnvironments,
  validateRegions,
  validateAdversaries,
  validateItems,
  validatePrep,
  validateJourney,
  validateI18n,
  validateDarkheartScenes,
  validateDarkheartAffinity,
  validateDarkheartSuitability,
  validateAmbience,
  validateTraps,
  validateEnvironmentTraps,
  readJsonFile,
  normalizeItemKey,
  normalizeDisplayName,
  isSlug,
  isPlainObject,
  isNonEmptyString,
  isFiniteInteger,
  scanLiteralI18nKeys,
  scanDataI18nAttributes,
  EXTRA_REQUIRED_I18N_KEYS,
  PREP_ADVERSARY_COUNT,
  ADVERSARY_TYPES,
  PREP_MVP_IDS,
};
