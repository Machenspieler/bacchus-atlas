/* ============================================================
   Bacchus's Atlas — search-index.js
   Precomputed environment search records and the rules that match and
   rank a query against them (PD-127). Environment data is read-only for
   the life of the page, so the searchable text derived from it is built
   once per environment rather than rebuilt on every filter pass.

   A query matches words, not substrings: it must start a word ("лес" finds
   «лес», «лесу», «лесной», and — as a weaker prefix hit, because the user
   may still be typing — «лестница», but never «всплеск» or «блеск»). Each
   hit is scored by the field it lands in (name > impulses and feature
   names > descriptions, raw text and lore > potential adversaries) and by
   how well it fits (a whole word or one of its inflections > an alias >
   a mere prefix). The catalogue shows the best score first.

   Dependency-free on purpose: no reference to window/document/state, so
   it can be loaded as a plain <script> in the browser and required() as-is
   from a Node test (see tests/search-index.test.js), the same shape as
   js/route-utils.js.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.SearchIndex = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* A group holds names for one and the same place, nothing looser. Everything a
   * wider reading used to sweep in has been taken back out:
   * - the person standing in the place ("торгов"/"merchant" matched 21 of 188
   *   environments, nearly all of them a feast or a casino that merely lists a
   *   Merchant among its adversaries; likewise innkeeper, bartender, barkeep),
   * - the thing kept inside it ("книг"/"book" put Лаборатория, Магическая буря
   *   and Оживлённый рынок under "библиотека"; "алтар"/"altar" put Туманная
   *   Пустошь under "храм"),
   * - a neighbouring but different place — a market is not a shop, a cave is not
   *   a dungeon, a crypt is not a graveyard, so those now sit in groups of their
   *   own,
   * - a word the data only ever uses in another sense ("store" appears solely as
   *   the verb, "store that roll"),
   * - a synonym the data never uses at all, which only lengthens the table. */
  const SEARCH_ALIASES = [
    ['магазин', 'лавк', 'shop'],
    ['рынок', 'базар', 'market'],
    ['таверн', 'трактир', 'кабак', 'tavern'],
    ['кладбищ', 'погост', 'graveyard', 'cemetery'],
    ['склеп', 'гробниц', 'tomb', 'crypt'],
    ['храм', 'церк', 'temple', 'church'],
    ['пещер', 'cave', 'cavern'],
    ['библиотек', 'library'],
  ];

  // Below this length a query is too generic to expand — "ба" would otherwise
  // pull in the whole tavern group.
  const MIN_ALIAS_QUERY = 3;

  // Russian text is written both with and without ё ("утёс" / "утес"): fold it
  // to е on both sides of every match — index and query alike (QA LQA-02).
  // NFC first, so a decomposed ё (е + U+0308) or й (и + U+0306) pasted from
  // another source is the same letter as the typed one (BUG-CAT-106).
  // Apostrophes and quotation marks are folded too: the data is being curled
  // to house style (Witches’ Brew, «…») while a keyboard types ' and ", so the
  // straight and the typographic forms match each other in either direction.
  const APOSTROPHES = /[\u2018\u2019\u201A\u201B\u02BC\u2032\u0060\u00B4]/g;   // ‘ ’ ‚ ‛ ʼ ′ ` ´ -> '
  const QUOTES = /[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033]/g;              // “ ” „ ‟ « » ″ -> "
  function foldText(str) {
    return String(str == null ? '' : str).normalize('NFC').toLowerCase().replace(/ё/g, 'е')
      .replace(APOSTROPHES, "'").replace(QUOTES, '"');
  }

  // Folded, with every whitespace run (a line break inside raw text included)
  // collapsed to one space, so a phrase query reads across it.
  function cleanText(str) {
    return foldText(str).replace(/\s+/g, ' ').trim();
  }

  /* ---------------- word forms ----------------
   * Not a full stemmer — a small, explicit list of inflectional endings, which
   * is all a catalogue of a few hundred places needs. A hit counts as the same
   * word when what follows the query, up to the end of that word, is empty or
   * one of these endings. Russian may also put a short adjective-forming
   * suffix before the ending (лес → лесной, море → морской, храм → храмовый). */
  const RU_ENDINGS = 'ами|ями|ого|его|ому|ему|ыми|ими|ой|ей|ий|ый|ая|яя|ое|ее|ие|ые|ую|юю|ом|ем|ам|ям|ах|ях|ов|ев|ых|их|ым|им|ою|ею|а|я|о|е|и|ы|у|ю|ь|й';
  const RU_INFLECTION = new RegExp('^(?:(?:н|ск|ов|ев)(?:' + RU_ENDINGS + ')|(?:' + RU_ENDINGS + '))$');
  const EN_INFLECTION = /^(?:s|es|'s|s'|'|ed|d|ing|er|ers|y|ies|ly|en)$/;
  const RU_STRIP = new RegExp('(?:(?:н|ск|ов|ев)(?:' + RU_ENDINGS + ')|(?:' + RU_ENDINGS + '))$');
  const MIN_STEM = 3;

  const IS_WORD_CHAR = /[\p{L}\p{N}]/u;
  const WORD_TAIL = /[\p{L}\p{N}']*/uy;

  function isInflection(rest) {
    return rest === '' || RU_INFLECTION.test(rest) || EN_INFLECTION.test(rest);
  }

  /** The query's own stem, when it is a single word that already carries an
   * ending ("леса" → "лес", "болото" → "болот", "forests" → "forest"), so
   * every other form of that word counts too. Null when there is nothing to
   * strip or the stem would be shorter than MIN_STEM. */
  function stemFor(query) {
    if (/\s/.test(query) || query.length <= MIN_STEM) return null;
    let stem = null;
    if (/^[а-я-]+$/.test(query)) {
      const m = query.match(RU_STRIP);
      if (m) stem = query.slice(0, query.length - m[0].length);
    } else if (/^[a-z'-]+$/.test(query) && /[^s]s$/.test(query)) {
      stem = query.slice(0, -1);
    }
    return stem && stem.length >= MIN_STEM && stem !== query ? stem : null;
  }

  // A query expands only as a whole: it must be a prefix of a group term (user
  // typed a stem, "таверн") or start with one (user typed an inflection,
  // "таверной"). Multi-word queries stay literal — someone narrowing to
  // "магазин товаров" wants fewer results than "магазин", not the whole group.
  function aliasTermsFor(query) {
    if (query.length < MIN_ALIAS_QUERY || /\s/.test(query)) return [];
    const terms = new Set();
    for (const group of SEARCH_ALIASES) {
      if (!group.some(term => term.startsWith(query) || query.startsWith(term))) continue;
      for (const term of group) terms.add(term);
    }
    return [...terms];
  }

  /* ---------------- records ---------------- */

  function joinField(parts) {
    return parts.filter(Boolean).map(cleanText).filter(Boolean).join('\n');
  }

  /**
   * Builds the compact search record for one environment, one folded string
   * per field (EN then RU, parts separated by a line break so a phrase never
   * runs from one part into the next):
   * - name,
   * - secondary: impulses and every feature's name,
   * - body: every feature's description and prompt, rawText, lore,
   * - adversaries: potential_adversaries. A roster of stock NPCs says nothing
   *   about what the place is, so an alias never reaches it and a hit there
   *   ranks lowest; typing an adversary's name outright still finds it.
   * Type, biomes, source, tier and difficulty are not searchable text (the
   * filters cover them).
   */
  function buildEnvironmentSearchRecord(env) {
    const features = env.features || [];
    const pair = obj => (obj ? [obj.en, obj.ru] : []);
    const list = obj => (obj ? [...(obj.en || []), ...(obj.ru || [])] : []);
    return {
      name: joinField(pair(env.name)),
      secondary: joinField([...list(env.impulses), ...features.flatMap(feat => pair(feat.name))]),
      body: joinField([
        ...features.flatMap(feat => [...pair(feat.description), ...pair(feat.prompt)]),
        ...pair(env.rawText), ...pair(env.lore),
      ]),
      adversaries: joinField(list(env.potential_adversaries)),
    };
  }

  /** One record per environment, keyed by id — a plain Map, built once. */
  function buildEnvironmentSearchIndex(environments) {
    const index = new Map();
    for (const env of environments) index.set(env.id, buildEnvironmentSearchRecord(env));
    return index;
  }

  /* ---------------- queries ---------------- */

  /**
   * Normalizes, stems and alias-expands a raw query once per filtering pass,
   * not once per environment.
   */
  function prepareSearchQuery(rawQuery) {
    const normalized = cleanText(rawQuery || '');
    if (!normalized) return { normalized: '', empty: true, stem: null, aliasTerms: [] };
    return {
      normalized,
      empty: false,
      stem: stemFor(normalized),
      aliasTerms: aliasTermsFor(normalized).filter(term => term !== normalized),
    };
  }

  /* ---------------- scoring ---------------- */

  const WORD = 3;    // the whole word, or one of its inflections
  const ALIAS = 2;   // a word from the query's alias group
  const PREFIX = 1;  // a longer, different word that starts with the query

  // Points per field and fit. A whole-word hit anywhere in the text outranks
  // a mere prefix in the name, because «лес» means the forest, not «лестница».
  const POINTS = {
    name: { [WORD]: 100, [ALIAS]: 90, [PREFIX]: 35 },
    secondary: { [WORD]: 60, [ALIAS]: 55, [PREFIX]: 25 },
    body: { [WORD]: 40, [ALIAS]: 36, [PREFIX]: 12 },
    adversaries: { [WORD]: 20, [ALIAS]: 0, [PREFIX]: 6 },
  };
  const FIELDS = ['name', 'secondary', 'body', 'adversaries'];
  // A small bonus per extra whole-word hit (capped), never enough to cross
  // from one fit or field into the next — the closest two levels are 1 apart.
  const REPEAT_BONUS = 0.2;
  const REPEAT_CAP = 4;

  /** Scans one field for `needle` at word starts. `mode` is 'query' (a hit is
   * WORD or PREFIX), 'stem' (only an inflected hit counts, as WORD) or
   * 'alias' (any hit counts, as ALIAS). Returns { fit, words }. */
  function scanField(text, needle, mode) {
    let fit = 0;
    let words = 0;
    if (!text) return { fit, words };
    const checkStart = IS_WORD_CHAR.test(needle[0]);
    const checkEnd = IS_WORD_CHAR.test(needle[needle.length - 1]);
    for (let from = 0; ;) {
      const at = text.indexOf(needle, from);
      if (at < 0) break;
      from = at + 1;
      if (checkStart && at > 0 && IS_WORD_CHAR.test(text[at - 1])) continue;
      if (mode === 'alias') { fit = Math.max(fit, ALIAS); continue; }
      let rest = '';
      if (checkEnd) {
        WORD_TAIL.lastIndex = at + needle.length;
        rest = (WORD_TAIL.exec(text) || [''])[0];
      }
      if (isInflection(rest)) { fit = WORD; words++; }
      else if (mode === 'query') fit = Math.max(fit, PREFIX);
    }
    return { fit, words };
  }

  /**
   * How well a record answers a prepared query: 0 for no match, otherwise the
   * best field-and-fit points plus a small repeat bonus. An empty query scores
   * 1 for every record (everything matches, nothing is preferred).
   */
  function score(record, preparedQuery) {
    if (!record) return 0;
    if (preparedQuery.empty) return 1;
    let best = 0;
    let words = 0;
    for (const field of FIELDS) {
      const text = record[field];
      if (!text) continue;
      const hit = scanField(text, preparedQuery.normalized, 'query');
      let fit = hit.fit;
      words += hit.words;
      if (preparedQuery.stem) {
        const stemHit = scanField(text, preparedQuery.stem, 'stem');
        fit = Math.max(fit, stemHit.fit);
        if (!hit.words) words += stemHit.words;
      }
      if (fit < WORD && field !== 'adversaries') {
        for (const term of preparedQuery.aliasTerms) {
          if (scanField(text, term, 'alias').fit) { fit = Math.max(fit, ALIAS); break; }
        }
      }
      if (fit) best = Math.max(best, POINTS[field][fit]);
    }
    if (!best) return 0;
    return best + Math.min(Math.max(words - 1, 0), REPEAT_CAP) * REPEAT_BONUS;
  }

  function matches(record, preparedQuery) {
    return score(record, preparedQuery) > 0;
  }

  return {
    SEARCH_ALIASES: SEARCH_ALIASES,
    MIN_ALIAS_QUERY: MIN_ALIAS_QUERY,
    POINTS: POINTS,
    foldText: foldText,
    isInflection: isInflection,
    stemFor: stemFor,
    aliasTermsFor: aliasTermsFor,
    buildEnvironmentSearchRecord: buildEnvironmentSearchRecord,
    buildEnvironmentSearchIndex: buildEnvironmentSearchIndex,
    prepareSearchQuery: prepareSearchQuery,
    score: score,
    matches: matches,
  };
});
