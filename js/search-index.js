/* ============================================================
   Bacchus's Atlas — search-index.js
   The site's one search core (PD-127) and the catalogue's environment
   index built on it. Every search box — the catalogue (and a list view,
   which shares it) and Prep's environment, adversary and item pickers —
   normalizes, matches and ranks through the functions here; each page only
   decides which fields its records have and what a hit in each is worth.

   Rules, the same everywhere:
   - Normalization: Unicode NFKC, lower case, ё→е, an apostrophe inside a
     word dropped (dragon’s = dragons), every other run of punctuation,
     separators or whitespace becomes one space. Index text and query alike.
   - A query is a set of words, ANDed, in any order. Each word must start a
     word of the text: a WORD hit when the rest of that word is empty or an
     inflection from a short list (лес → лесу, лесной; forest → forests); a
     PREFIX hit when the word just goes on («лес» → «лестница» — still found,
     the user may still be typing). A query word of four letters or more may
     also sit inside a word (INFIX: «волк» → «лютоволк», fire → bonfire), at
     the lowest weight; a shorter one never does («лес» never finds «всплеск»).
   - A one-word query that carries an ending is also searched by its stem
     («леса» finds «лесу»); a page may add alias groups (the catalogue's
     place names); WORD > ALIAS > PREFIX > INFIX.
   - Typos (PD-131): a query word of five letters or more that the corpus
     does not contain itself — not as a word, a word start or (four letters
     on) inside a word — is also read as the nearest words the corpus does
     contain: one typo from five letters, two from nine (a letter missed,
     added, changed, or two neighbours swapped), the first letter always
     right; its stem then loses any suffix cut («пустня» is not «пуст-»).
     A FUZZY hit is worth the field's prefix points (or its own fifth
     column). A word the corpus has is never "corrected".
   - Wrong keyboard layout (PD-132): a typed token (a run between spaces)
     the corpus does not know, typed on the other layout of the same keys
     (ЙЦУКЕН ↔ QWERTY: «ktc» = «лес», «ащкуые» = forest), is read as that
     other text when the corpus knows it — as a whole word or a form of
     one, or from four letters as any word start. Before typos.
   - Score: each query word takes its best field-and-fit points, the record
     scores their mean, plus small bonuses (repeated whole-word hits, the
     words standing together as a phrase) that never reach the next level.
     A page shows the best score first; ties keep its own order.

   Dependency-free on purpose: no reference to window/document/state, so
   it can be loaded as a plain <script> in the browser (before
   js/prep-utils.js, which uses it) and required() as-is from a Node test.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.SearchIndex = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- normalization ---------------- */

  // Russian text is written both with and without ё ("утёс" / "утес"): fold it
  // to е on both sides of every match (QA LQA-02). NFKC also composes a
  // decomposed ё (е + U+0308) or й pasted from another source (BUG-CAT-106).
  // Every apostrophe form is one apostrophe, dropped inside a word, so
  // "Witches’ Brew", "witches' brew" and "witches brew" are the same words
  // (BUG-DAT-562); quotation marks are punctuation like any other.
  const APOSTROPHES = /['‘’‚‛ʼ′`´]/g;
  function normalizeText(str) {
    return String(str == null ? '' : str).normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
      .replace(APOSTROPHES, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  /** One searchable field from a list of raw parts: each part normalized,
   * parts joined by a line break (a separator that is never part of a word). */
  function joinField(parts) {
    return (parts || []).filter(Boolean).map(normalizeText).filter(Boolean).join('\n');
  }

  /* ---------------- word forms ----------------
   * Not a full stemmer — a small, explicit list of inflectional endings, which
   * is all a catalogue of a few hundred entries needs. Russian may also put a
   * short adjective-forming suffix before the ending (лес → лесной, море →
   * морской, храм → храмовый). The apostrophe is gone by now, so "dragon’s"
   * reads as "dragons" and "s" covers it. */
  const RU_ENDINGS = 'ами|ями|ого|его|ому|ему|ыми|ими|ой|ей|ий|ый|ая|яя|ое|ее|ие|ые|ую|юю|ом|ем|ам|ям|ах|ях|ов|ев|ых|их|ым|им|ою|ею|а|я|о|е|и|ы|у|ю|ь|й';
  const RU_INFLECTION = new RegExp('^(?:(?:н|ск|ов|ев)(?:' + RU_ENDINGS + ')|(?:' + RU_ENDINGS + '))$');
  const EN_INFLECTION = /^(?:s|es|ed|d|ing|er|ers|y|ies|ly|en)$/;
  const RU_STRIP = new RegExp('(?:(?:н|ск|ов|ев)(?:' + RU_ENDINGS + ')|(?:' + RU_ENDINGS + '))$');
  const RU_ENDING_ONLY = new RegExp('^(?:' + RU_ENDINGS + ')$');
  const RU_ENDING_TAIL = new RegExp('(?:' + RU_ENDINGS + ')$');
  const MIN_STEM = 3;
  // A query word this long may also match inside a word (INFIX). Below it the
  // noise wins: «лес» would find «всплеск», «ice» would find «service».
  const MIN_INFIX = 4;

  const IS_WORD_CHAR = /[\p{L}\p{N}]/u;
  const WORD_TAIL = /[\p{L}\p{N}]*/uy;

  function isInflection(rest) {
    return rest === '' || RU_INFLECTION.test(rest) || EN_INFLECTION.test(rest);
  }

  /** A word's own stem, when it already carries an ending ("леса" → "лес",
   * "болото" → "болот", "forests" → "forest"), so every other form of that
   * word counts too. Null when there is nothing to strip or the stem would be
   * shorter than MIN_STEM. */
  function stemFor(word) {
    if (!word || /\s/.test(word) || word.length <= MIN_STEM) return null;
    let stem = null;
    if (/^[а-я]+$/.test(word)) {
      const m = word.match(RU_STRIP);
      if (m) stem = word.slice(0, word.length - m[0].length);
      // A suffix + ending cut that leaves a three-letter stem goes too far
      // («тёмный» → «тем», which finds the pronoun «тем»): cut the ending only
      // («темн», «лесн», «морск»).
      if (stem && stem.length < MIN_STEM + 1 && /^(?:н|ск|ов|ев)/.test(m[0]) && !RU_ENDING_ONLY.test(m[0])) {
        const e = word.match(RU_ENDING_TAIL);
        stem = e ? word.slice(0, word.length - e[0].length) : null;
      }
    } else if (/^[a-z]+$/.test(word) && /[^s]s$/.test(word)) {
      stem = word.slice(0, -1);
    }
    return stem && stem.length >= MIN_STEM && stem !== word ? stem : null;
  }

  /* ---------------- queries ---------------- */

  /**
   * Normalizes a raw query once per filtering pass, not once per record.
   * `aliasGroups` (optional) is a page's table of synonym groups; a query
   * expands only as a whole and only when it is a single word of at least
   * MIN_ALIAS_QUERY letters (see aliasTermsFor()).
   */
  function prepareQuery(rawQuery, aliasGroups, vocabulary) {
    const typed = normalizeText(rawQuery || '');
    if (!typed) return { normalized: '', typed: '', empty: true, words: [], aliasTerms: [] };
    const normalized = vocabulary ? fixLayout(rawQuery, vocabulary) : typed;
    const words = normalized.split(' ').map(text => {
      const word = { text, stem: stemFor(text), fuzzy: null };
      const fuzzy = vocabulary ? correctionsFor(word, vocabulary) : null;
      // A misspelt word's suffix stem is noise («пустня» → «пуст»): keep only
      // its ending stem («заброшеная» → «заброшен», still every form) beside
      // the corrections, each with its own forms.
      if (fuzzy) {
        word.fuzzy = fuzzy;
        word.stem = endingStem(text);
        // What the line "Showing results for …" names: the likeliest real word
        // (a bare stem such as «таверн» is not one) — unless that is only
        // another form of what was typed («драконами» → «дракона»: not a fix).
        const shown = (fuzzy.find(f => vocabulary.counts.has(f.text)) || fuzzy[0]).text;
        if (!(word.stem && shown.startsWith(word.stem))) word.shown = shown;
      }
      return word;
    });
    return {
      normalized,
      typed,
      empty: false,
      words,
      aliasTerms: aliasGroups ? aliasTermsFor(normalized, aliasGroups) : [],
    };
  }

  /** The query as the search read it, when that is not what was typed
   * (PD-133): the other keyboard layout, the likeliest correction of each
   * misspelt word. Null when the search took the words as typed. */
  function interpretedQuery(preparedQuery) {
    if (!preparedQuery || preparedQuery.empty) return null;
    const read = preparedQuery.words.map(w => w.shown || w.text).join(' ');
    return read === preparedQuery.typed ? null : read;
  }

  /* ---------------- typos (PD-131) ----------------
   * The corpus's vocabulary — every distinct word of every record — is built
   * once per index (cached on the index object, rebuilt only if its size
   * changes) and is what a query word is checked against. */
  const TYPO_ONE = 5;          // one typo from this many letters
  const TYPO_TWO = 9;          // two typos from this many letters
  const MAX_CORRECTIONS = 5;   // the most frequent of the nearest words
  const vocabularyCache = new WeakMap();

  function typoBudget(length) {
    return length >= TYPO_TWO ? 2 : length >= TYPO_ONE ? 1 : 0;
  }

  /** Edit distance with adjacent transpositions (optimal string alignment),
   * cut short: anything above `max` returns max + 1. */
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null;
    let prev = [];
    for (let j = 0; j <= b.length; j++) prev.push(j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur.push(v);
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev;
      prev = cur;
    }
    return prev[b.length];
  }

  /** Every distinct word of `records` (plain `{ field: normalized text }`
   * objects): `text` — the words one per line, scanned like a field;
   * `counts` — in how many records each word occurs; `byFirst` — what a
   * typo could stand for, grouped by first letter: every word of four letters
   * on and its ending stem («дракона» → «дракон», so «дракн» is near even
   * where only the genitive occurs); `formCounts` — how often each. */
  function buildVocabulary(records) {
    const counts = new Map();
    for (const record of records || []) {
      if (!record) continue;
      const seen = new Set();
      for (const key of Object.keys(record)) {
        const text = record[key];
        if (typeof text !== 'string' || !text) continue;
        for (const w of text.split(/\s+/)) if (w) seen.add(w);
      }
      for (const w of seen) counts.set(w, (counts.get(w) || 0) + 1);
    }
    const formCounts = new Map();
    const addForm = (form, n) => formCounts.set(form, (formCounts.get(form) || 0) + n);
    for (const [w, n] of counts) {
      if (w.length < TYPO_ONE - 1 || !/^\p{L}+$/u.test(w)) continue;
      addForm(w, n);
      const stem = endingStem(w);
      if (stem && stem !== w && stem.length >= TYPO_ONE - 1) addForm(stem, n);
    }
    const byFirst = new Map();
    for (const form of formCounts.keys()) {
      if (!byFirst.has(form[0])) byFirst.set(form[0], []);
      byFirst.get(form[0]).push(form);
    }
    return { text: '\n' + [...counts.keys()].join('\n'), counts, byFirst, formCounts };
  }

  /** The vocabulary of an index (a Map of records), built on first use. */
  function vocabularyFor(index) {
    if (!index || typeof index.values !== 'function') return null;
    let vocabulary = vocabularyCache.get(index);
    if (!vocabulary || vocabulary.size !== index.size) {
      vocabulary = buildVocabulary(index.values());
      vocabulary.size = index.size;
      vocabularyCache.set(index, vocabulary);
    }
    return vocabulary;
  }

  /** A word's stem with the inflectional ending cut and nothing more
   * («лесами» → «лес», but «пустня» → «пустн», not «пуст»). */
  function endingStem(text) {
    if (/^[а-я]+$/.test(text)) {
      const e = text.match(RU_ENDING_TAIL);
      const stem = e ? text.slice(0, text.length - e[0].length) : '';
      return stem.length >= MIN_STEM ? stem : null;
    }
    return stemFor(text);
  }

  /** True when the corpus has `text` itself: as a word, a word start, or
   * (four letters on) inside a word. A form the corpus lacks is not known —
   * a typo often looks like a form («заброшеная» = «заброшен» + «ая») — and
   * keeps its ending stem beside the corrections instead. */
  function isKnownWord(text, vocabulary) {
    return scanField(vocabulary.text, text, 'query', text.length >= MIN_INFIX).fit > 0;
  }

  /* ---------------- wrong keyboard layout (PD-132) ----------------
   * The same keys on the Russian ЙЦУКЕН and the English QWERTY layouts,
   * shifted keys included, so «,jq» (бой) and «;enm» (жуть) read right: the
   * punctuation is converted before normalization would drop it. */
  const EN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>~";
  const RU_KEYS = 'йцукенгшщзхъфывапролджэячсмитьбюёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁ';
  const EN_TO_RU = new Map();
  const RU_TO_EN = new Map();
  for (let i = 0; i < EN_KEYS.length; i++) {
    EN_TO_RU.set(EN_KEYS[i], RU_KEYS[i]);
    if (/\p{L}/u.test(EN_KEYS[i])) RU_TO_EN.set(RU_KEYS[i], EN_KEYS[i]);
  }
  const HAS_LATIN = /[a-z]/i;
  const HAS_CYRILLIC = /[а-яё]/i;

  /** `token` as typed on the other layout, or null when it holds both
   * scripts or neither. */
  function switchLayout(token) {
    const latin = HAS_LATIN.test(token);
    const cyrillic = HAS_CYRILLIC.test(token);
    if (latin === cyrillic) return null;
    const map = latin ? EN_TO_RU : RU_TO_EN;
    let out = '';
    for (const ch of token) out += map.get(ch) || ch;
    return out;
  }

  /** The other layout is taken only on firmer ground than the token it
   * replaces: a whole word or a form of one, or from four letters any word
   * start («kt» stays until «ktc» = «лес»; «дут» never becomes "len…"). */
  function isFirmWord(text, vocabulary) {
    const fit = scanField(vocabulary.text, text, 'query', false).fit;
    return fit === WORD || (fit > 0 && text.length >= MIN_INFIX);
  }

  /** The normalized query with every unknown token that the corpus knows on
   * the other layout switched to it. A token that is a typo on both layouts
   * («kjujdj» typed «kfujdj» = «лагово») switches when only the other layout
   * has a correction; one that corrects on its own layout ("forset") stays. */
  function fixLayout(rawQuery, vocabulary) {
    const out = [];
    const corrects = w => !!correctionsFor({ text: w }, vocabulary);
    for (const token of String(rawQuery).split(/\s+/)) {
      const own = normalizeText(token);
      if (!own) continue;
      const words = own.split(' ');
      if (!words.every(w => isKnownWord(w, vocabulary))) {
        const other = normalizeText(switchLayout(token.normalize('NFKC')) || '');
        const otherWords = other ? other.split(' ') : [];
        if (other && (otherWords.every(w => isFirmWord(w, vocabulary)) ||
            (!words.some(corrects) && otherWords.every(w => isFirmWord(w, vocabulary) || corrects(w))))) {
          out.push(other);
          continue;
        }
      }
      out.push(own);
    }
    return out.join(' ') || normalizeText(rawQuery);
  }

  /** The words a misspelt query word most likely meant: null for a short or
   * a known word or when nothing is near enough; else the nearest words (the
   * smallest distance found), most frequent first, at most MAX_CORRECTIONS,
   * each `{ text, stem }` — the stem an ending stem only, so «пустыня»
   * reaches «пустыне», never «пустые». */
  function correctionsFor(word, vocabulary) {
    const text = word.text;
    const budget = typoBudget(text.length);
    if (!budget || !/^\p{L}+$/u.test(text) || isKnownWord(text, vocabulary)) return null;
    let best = budget + 1;
    let found = [];
    for (const candidate of vocabulary.byFirst.get(text[0]) || []) {
      const d = editDistance(text, candidate, Math.min(budget, best));
      if (d < best) { best = d; found = [candidate]; }
      else if (d === best && d <= budget) found.push(candidate);
    }
    if (!found.length) return null;
    return found
      .sort((a, b) => vocabulary.formCounts.get(b) - vocabulary.formCounts.get(a) || (a < b ? -1 : 1))
      .slice(0, MAX_CORRECTIONS)
      .map(c => {
        const stem = endingStem(c);
        return { text: c, stem: stem && stem !== c ? stem : null };
      });
  }

  /* ---------------- scoring ---------------- */

  const WORD = 4;    // the whole word, or one of its inflections
  const ALIAS = 3;   // a word from the query's alias group
  const PREFIX = 2;  // a longer, different word that starts with the query word
  const INFIX = 1;   // the query word inside a longer word (four letters or more)
  const FIT_INDEX = { [WORD]: 0, [ALIAS]: 1, [PREFIX]: 2, [INFIX]: 3 };
  // A typo correction (PD-131) takes a table's optional fifth column, else its
  // prefix points: a near word is about as sure as a word the user is still
  // typing. Each later (rarer) correction gives up a hair, so the likelier word
  // leads among equals («дракн»: «дракон» before «драка»).
  const FUZZY_COLUMN = 4;
  const FUZZY_STEP = 0.01;
  function fuzzyPoints(table) {
    return table.length > FUZZY_COLUMN ? table[FUZZY_COLUMN] : table[FIT_INDEX[PREFIX]];
  }

  // Bonuses stay below 1 together, and the closest two levels of any page's
  // table are at least 1 apart, so a bonus never lifts a record a level.
  const REPEAT_BONUS = 0.1;
  const REPEAT_CAP = 4;
  const PHRASE_BONUS = 0.5;

  /** Scans one field for `needle`. `mode` is 'query' (WORD, PREFIX, or INFIX
   * when `infix` is allowed), 'stem' (only an inflected word-start hit counts,
   * as WORD) or 'alias' (any word-start hit counts, as ALIAS).
   * Returns { fit, words } — words = the number of WORD hits. */
  function scanField(text, needle, mode, infix) {
    let fit = 0;
    let words = 0;
    if (!text || !needle) return { fit, words };
    for (let from = 0; ;) {
      const at = text.indexOf(needle, from);
      if (at < 0) break;
      from = at + 1;
      if (at > 0 && IS_WORD_CHAR.test(text[at - 1])) {
        if (infix) fit = Math.max(fit, INFIX);
        continue;
      }
      if (mode === 'alias') { fit = Math.max(fit, ALIAS); continue; }
      WORD_TAIL.lastIndex = at + needle.length;
      const rest = (WORD_TAIL.exec(text) || [''])[0];
      if (isInflection(rest)) { fit = WORD; words++; }
      else if (mode === 'query') fit = Math.max(fit, PREFIX);
    }
    return { fit, words };
  }

  /** True when `phrase` (several words) stands together, at a word start, in `text`. */
  function hasPhrase(text, phrase) {
    for (let at = text.indexOf(phrase); at >= 0; at = text.indexOf(phrase, at + 1)) {
      if (at === 0 || !IS_WORD_CHAR.test(text[at - 1])) return true;
    }
    return false;
  }

  /**
   * How well `record` (a plain `{ field: normalized text }` object) answers a
   * prepared query, given `points`: `{ field: [word, alias, prefix, infix,
   * fuzzy?] }` (fuzzy defaults to the prefix points). A field listed with 0
   * for a fit never takes that fit (0 alias = aliases never reach it; 0 infix
   * = no infix there). 0 = no match; an empty query
   * scores 1 for every record (everything matches, nothing is preferred).
   */
  function scoreRecord(record, preparedQuery, points) {
    if (!record) return 0;
    if (preparedQuery.empty) return 1;
    const fields = Object.keys(points);
    const single = preparedQuery.words.length === 1;
    let total = 0;
    let wordHits = 0;
    for (const word of preparedQuery.words) {
      let best = 0;
      const allowInfix = word.text.length >= MIN_INFIX;
      for (const field of fields) {
        const text = record[field];
        if (!text) continue;
        const table = points[field];
        const hit = scanField(text, word.text, 'query', allowInfix && table[FIT_INDEX[INFIX]] > 0);
        let fit = hit.fit;
        wordHits += hit.words;
        if (word.stem && fit < WORD) {
          const stemHit = scanField(text, word.stem, 'stem', false);
          if (stemHit.fit) { fit = WORD; wordHits += stemHit.words; }
        }
        if (single && fit < ALIAS && table[FIT_INDEX[ALIAS]] > 0) {
          for (const term of preparedQuery.aliasTerms) {
            if (scanField(text, term, 'alias', false).fit) { fit = ALIAS; break; }
          }
        }
        if (fit) best = Math.max(best, table[FIT_INDEX[fit]] || 0);
        else if (word.fuzzy && fuzzyPoints(table) > 0) {
          const at = word.fuzzy.findIndex(term =>
            scanField(text, term.text, 'stem', false).fit || (term.stem && scanField(text, term.stem, 'stem', false).fit));
          if (at >= 0) best = Math.max(best, fuzzyPoints(table) - at * FUZZY_STEP);
        }
      }
      if (!best) return 0;
      total += best;
    }
    const n = preparedQuery.words.length;
    let bonus = Math.min(Math.max(wordHits - n, 0), REPEAT_CAP) * REPEAT_BONUS;
    if (n > 1 && fields.some(field => record[field] && hasPhrase(record[field], preparedQuery.normalized))) bonus += PHRASE_BONUS;
    return total / n + bonus;
  }

  /**
   * Stable relevance order: `entries` sorted by `scoreOf(entry)` descending,
   * entries with equal scores keeping their incoming order. Entries scoring 0
   * are dropped. The caller sorts `entries` in its own display order first.
   */
  function rankByScore(entries, scoreOf) {
    return (entries || [])
      .map((entry, i) => ({ entry, i, points: scoreOf(entry) }))
      .filter(x => x.points > 0)
      .sort((a, b) => b.points - a.points || a.i - b.i)
      .map(x => x.entry);
  }

  /* ============================================================
     The catalogue's environment index
     ============================================================ */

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

  // A query expands only as a whole: it must be a prefix of a group term (user
  // typed a stem, "таверн") or start with one (user typed an inflection,
  // "таверной"). Multi-word queries stay literal — someone narrowing to
  // "магазин товаров" wants fewer results than "магазин", not the whole group.
  function aliasTermsFor(query, groups) {
    const table = groups || SEARCH_ALIASES;
    if (query.length < MIN_ALIAS_QUERY || /\s/.test(query)) return [];
    const terms = new Set();
    for (const group of table) {
      if (!group.some(term => term.startsWith(query) || query.startsWith(term))) continue;
      for (const term of group) if (term !== query) terms.add(term);
    }
    return [...terms];
  }

  // Points per field and fit [word, alias, prefix, infix]. A whole-word hit
  // anywhere in the text outranks a mere prefix in the name, because «лес»
  // means the forest, not «лестница». Aliases never reach the adversary
  // roster: a stock NPC says nothing about what the place is.
  const POINTS = {
    name: [100, 90, 35, 10],
    secondary: [60, 55, 25, 8],
    body: [40, 36, 12, 4],
    adversaries: [20, 0, 6, 2],
  };

  /**
   * Builds the compact search record for one environment, one normalized
   * string per field (EN then RU):
   * - name,
   * - secondary: impulses and every feature's name,
   * - body: every feature's description and prompt, rawText, lore,
   * - adversaries: potential_adversaries (typing an adversary's name outright
   *   finds it, at the lowest weight).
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

  /** The catalogue's query: normalized, stemmed, expanded by SEARCH_ALIASES,
   * and — given the catalogue's `index` — read past typos. */
  function prepareSearchQuery(rawQuery, index) {
    return prepareQuery(rawQuery, SEARCH_ALIASES, vocabularyFor(index));
  }

  /** The catalogue's score for one environment record (0 = no match). */
  function score(record, preparedQuery) {
    return scoreRecord(record, preparedQuery, POINTS);
  }

  function matches(record, preparedQuery) {
    return score(record, preparedQuery) > 0;
  }

  /* ============================================================
     Biome hint (PD-129)
     ============================================================
   * When the whole query names a terrain, the catalogue offers the biome
   * filter beside the results ("лес" → "Show the Forest biome"). A biome is
   * named by its own label in either language (passed in from i18n) or by one
   * of these place words — the terrains the biome table in
   * docs/data-contracts/environments.md says it covers, nothing looser: no
   * building or room ("temple", "market" are searches, not terrain), no word
   * that names another biome's label (the heath is rolling land, but
   * «пустошь» is the Badlands label in Russian), no word with a common other
   * sense ("wood", "mine"). `universal` ("Other") is never offered. */
  const BIOME_WORDS = {
    underground: ['cave', 'cavern', 'подземелье', 'подземный', 'пещера', 'шахта', 'рудник'],
    aquatic: ['lake', 'sea', 'ocean', 'reef', 'delta', 'озеро', 'море', 'океан', 'риф', 'дельта'],
    wetland: ['swamp', 'marsh', 'bog', 'fen', 'болото', 'топь', 'трясина'],
    grassland: ['plain', 'plains', 'veldt', 'savannah', 'steppe', 'meadow', 'равнина', 'степь', 'саванна', 'луг'],
    tropical: ['jungle', 'rainforest', 'mangrove', 'джунгли', 'тропики', 'мангры'],
    forest: ['forest', 'woods', 'grove', 'лес', 'роща', 'чаща', 'бор'],
    drylands: ['desert', 'canyon', 'prairie', 'dune', 'пустыня', 'каньон', 'прерия', 'дюна'],
    rolling: ['hill', 'moor', 'heath', 'chaparral', 'холм'],
    mountain: ['mountain', 'peak', 'alpine', 'plateau', 'гора', 'плато'],
    frozen: ['tundra', 'taiga', 'glacier', 'ice', 'snow', 'arctic', 'тундра', 'тайга', 'ледник', 'лед', 'снег'],
    badlands: ['volcano', 'wasteland', 'barren', 'вулкан', 'пустошь'],
    settlement: ['city', 'town', 'village', 'город', 'деревня', 'поселок', 'село'],
  };
  // Whole words and their forms only — and a typo the catalogue corrected.
  const BIOME_HINT_POINTS = { words: [1, 0, 0, 0, 1] };
  const MAX_BIOME_HINTS = 2;

  /**
   * The biomes a raw query names, in the order of `biomeIds`, at most
   * MAX_BIOME_HINTS. Every word of the query must be a whole word (or a form
   * of one) of that biome's vocabulary: "тёмный лес" offers nothing, "rolling
   * hills" offers Rolling. `labels` is `{ id: [labelEn, labelRu] }`. Given
   * the catalogue's `index`, a misspelt word is read exactly as the
   * catalogue reads it («пустня» → «пустыня» → Drylands).
   */
  function biomeHintsFor(rawQuery, biomeIds, labels, index) {
    const prepared = prepareQuery(rawQuery, null, vocabularyFor(index));
    if (prepared.empty) return [];
    const hits = [];
    for (const id of biomeIds || []) {
      if (!BIOME_WORDS[id]) continue;
      const record = { words: joinField([id, ...((labels && labels[id]) || []), ...BIOME_WORDS[id]]) };
      if (scoreRecord(record, prepared, BIOME_HINT_POINTS) > 0) hits.push(id);
      if (hits.length === MAX_BIOME_HINTS) break;
    }
    return hits;
  }

  return {
    // the core
    normalizeText: normalizeText,
    joinField: joinField,
    isInflection: isInflection,
    stemFor: stemFor,
    prepareQuery: prepareQuery,
    interpretedQuery: interpretedQuery,
    scoreRecord: scoreRecord,
    rankByScore: rankByScore,
    MIN_INFIX: MIN_INFIX,
    // wrong keyboard layout
    switchLayout: switchLayout,
    // typos
    editDistance: editDistance,
    buildVocabulary: buildVocabulary,
    vocabularyFor: vocabularyFor,
    correctionsFor: correctionsFor,
    typoBudget: typoBudget,
    // the catalogue's environment index
    SEARCH_ALIASES: SEARCH_ALIASES,
    MIN_ALIAS_QUERY: MIN_ALIAS_QUERY,
    POINTS: POINTS,
    aliasTermsFor: aliasTermsFor,
    buildEnvironmentSearchRecord: buildEnvironmentSearchRecord,
    buildEnvironmentSearchIndex: buildEnvironmentSearchIndex,
    prepareSearchQuery: prepareSearchQuery,
    score: score,
    matches: matches,
    // the biome hint
    BIOME_WORDS: BIOME_WORDS,
    biomeHintsFor: biomeHintsFor,
  };
});
