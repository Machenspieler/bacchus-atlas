/* ============================================================
   Bacchus's Atlas — prep-utils.js
   Pure, dependency-free helpers for the Prep page (#/prep):
   the default persisted shape, active-prep lookup, environment/adversary/
   item selection rules (the three-environment cap, toggle-on-select) and
   search-query normalization.

   Every selection — environment, adversary, item — is binary: selected or
   not. There is no primary environment and no quantity anywhere in this
   file; see the "Prep" sections in CLAUDE.md.

   No DOM, no application state, no i18n, no persistence — same shape as
   js/route-utils.js and js/list-utils.js, loaded as a plain <script> in the
   browser (after js/search-index.js, whose search core the three pickers
   use, and before js/app.js, data-cache-version="ui") and required() as-is
   from a Node test (see tests/prep-utils.test.js).

   js/safe-storage.js validates a stored value's *shape* independently (its
   own sanitizePrep, mirroring sanitizeLists/sanitizeRegionEntry, and
   owns the v1->v2 schema migration) — this file is about the *rules* the UI
   applies while the page is open, not about recovering or upgrading a
   stored localStorage value.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./search-index.js'));
  else root.PrepUtils = factory(root.SearchIndex);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SearchIndex) {
  'use strict';

  var MAX_ENVIRONMENTS = 3;
  var SCHEMA_VERSION = 2;
  var DEFAULT_PREP_ID = 'default';

  /* ---------------- default shape ---------------- */

  function createDefaultPrep(id, now) {
    var timestamp = now || new Date().toISOString();
    return {
      id: id || DEFAULT_PREP_ID,
      title: '',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
      environmentIds: [],
      adversaryIds: [],
      itemIds: [],
    };
  }

  function createDefaultStore(now) {
    return {
      schemaVersion: SCHEMA_VERSION,
      activeSessionId: DEFAULT_PREP_ID,
      sessions: [createDefaultPrep(DEFAULT_PREP_ID, now)],
    };
  }

  /** The prep the UI operates on for this MVP. Never mutates `store`. */
  function getActivePrep(store) {
    if (!store || !Array.isArray(store.sessions)) return null;
    var found = null;
    for (var i = 0; i < store.sessions.length; i++) {
      if (store.sessions[i] && store.sessions[i].id === store.activeSessionId) { found = store.sessions[i]; break; }
    }
    return found || store.sessions[0] || null;
  }

  /** Replaces the active prep in `store` with `prep`, returning a new
   * store object. `store` and `prep` are never mutated in place. */
  function withActivePrep(store, prep) {
    var preps = store.sessions.map(function (s) { return s.id === prep.id ? prep : s; });
    return Object.assign({}, store, { sessions: preps });
  }

  /** Sets one prep's Session Notes. The text is stored exactly as given —
   * line breaks and surrounding whitespace included, never trimmed — and only
   * the prep named by `prepId` changes (so a late write can never land on
   * whichever prep happens to be active by then). Returns `store` itself,
   * not a copy, when nothing would change (unknown id, or identical text),
   * so a caller can skip a write by identity. A non-string `value` is
   * treated as empty. Never mutates `store`. */
  function setPrepNotes(store, prepId, value, now) {
    var notes = typeof value === 'string' ? value : '';
    var target = null;
    for (var i = 0; i < store.sessions.length; i++) {
      if (store.sessions[i].id === prepId) { target = store.sessions[i]; break; }
    }
    if (!target || target.notes === notes) return store;
    var updated = Object.assign({}, target, { notes: notes, updatedAt: now || new Date().toISOString() });
    return Object.assign({}, store, {
      sessions: store.sessions.map(function (s) { return s === target ? updated : s; }),
    });
  }

  /* ---------------- prep lifecycle (create / switch / duplicate / delete) ----------------
   * These are the pure, storage-shape half of Prep's multi-prep
   * lifecycle — id generation, timestamps, and the "never end up with zero
   * preps" guarantee are the caller's job (js/app.js), same division as
   * updatePrep() already draws for a same-prep edit: this
   * file decides what the resulting `preps`/`activeSessionId` look like,
   * never how an id or a timestamp is produced. */

  /** Appends `prep` (built by the caller, e.g. via createDefaultPrep())
   * and makes it the active prep. Used for both "new prep" and
   * "duplicate prep" — the caller decides `prep`'s starting fields,
   * this just handles the store-level append + activate. Never mutates
   * `store` or its `preps` array. */
  function addPrep(store, prep) {
    return Object.assign({}, store, {
      sessions: store.sessions.concat([prep]),
      activeSessionId: prep.id,
    });
  }

  /** Switches the active prep to `prepId`. A no-op (returns `store`
   * itself, not a copy) when `prepId` doesn't match any prep in the
   * store, so a caller can tell "nothing changed" apart from "switched" by
   * identity comparison. */
  function setActivePrep(store, prepId) {
    if (!store || !Array.isArray(store.sessions)) return store;
    if (store.activeSessionId === prepId) return store;
    var exists = store.sessions.some(function (s) { return s.id === prepId; });
    if (!exists) return store;
    return Object.assign({}, store, { activeSessionId: prepId });
  }

  /** Removes the prep `prepId` from `store`. If it was the active
   * prep, activates the next prep in list order, falling back to the
   * previous one for the last entry — never leaves `activeSessionId`
   * pointing at a prep that no longer exists. Deliberately allows the
   * result to end up with an empty `preps` array (deleting the only
   * remaining prep): guaranteeing at least one prep always exists
   * again afterward is the caller's job (see js/app.js's
   * deletePrep()), the same way this file never invents an id
   * or timestamp for a prep it creates. A no-op (returns `store` itself)
   * when `prepId` isn't found. */
  function removePrep(store, prepId) {
    if (!store || !Array.isArray(store.sessions)) return store;
    var idx = -1;
    for (var i = 0; i < store.sessions.length; i++) {
      if (store.sessions[i] && store.sessions[i].id === prepId) { idx = i; break; }
    }
    if (idx === -1) return store;
    var remaining = store.sessions.slice(0, idx).concat(store.sessions.slice(idx + 1));
    if (store.activeSessionId !== prepId) {
      return Object.assign({}, store, { sessions: remaining });
    }
    var replacement = remaining.length ? (store.sessions[idx + 1] || store.sessions[idx - 1]) : null;
    return Object.assign({}, store, {
      sessions: remaining,
      activeSessionId: replacement ? replacement.id : null,
    });
  }

  /* ---------------- another tab's write (PD-114 item 1) ----------------
   * The pure half of adopting the stored Prep before this tab writes again —
   * on another tab's `storage` event AND right before every write of this tab
   * (an event can still be queued when the user acts, QA BUG-PRP-103). The
   * stored store wins for everything (sessions, selections, titles): this tab
   * keeps only its own active session (when that session still exists there)
   * and, while `notesDirty`, the notes typed into it but not yet written.
   * Returns { store, notesKept } and never mutates either argument. */
  function adoptStoredPrep(localStore, storedStore, options) {
    var notesDirty = !!(options && options.notesDirty);
    var local = getActivePrep(localStore);
    var next = storedStore;
    if (local && storedStore && Array.isArray(storedStore.sessions)
      && storedStore.sessions.some(function (s) { return s && s.id === local.id; })) {
      next = setActivePrep(next, local.id);
      if (notesDirty) next = setPrepNotes(next, local.id, local.notes, local.updatedAt);
      return { store: next, notesKept: notesDirty };
    }
    return { store: next, notesKept: false };
  }

  /* ---------------- prep title ---------------- */

  /** Resolves a raw title edit to what should actually be stored: trims
   * surrounding whitespace, and falls back to `fallback` (the caller's
   * localized default prep name) when that leaves nothing — a prep
   * title is never persisted as empty/whitespace-only. Mirrors
   * ListUtils.resolveListRename()'s trim-and-decide role for list renames,
   * but a Prep title has no "invalid" case of its own to reject: any
   * non-empty trimmed value is accepted as-is, duplicates included. */
  // Bidi controls in a title would reverse how it and the text after it are
  // drawn (BUG-SEC-564) — same set as ListUtils.stripBidiControls().
  var BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
  function stripBidiControls(value) {
    return typeof value === 'string' ? value.replace(BIDI_CONTROLS, '') : '';
  }

  function resolvePrepTitle(rawValue, fallback) {
    var trimmed = stripBidiControls(String(rawValue == null ? '' : rawValue)).trim();
    return trimmed || fallback;
  }

  /** Resolves an inline rename attempt (the Prep Bar's Rename
   * menu item) against the title the bar currently shows. Unlike
   * resolvePrepTitle() above — which substitutes the localized default for
   * an empty value — an empty rename here is rejected outright so the caller
   * restores the previous name instead of silently overwriting it with the
   * placeholder. Same status vocabulary as ListUtils.resolveListRename():
   * 'invalid' (trims to nothing; `value` is `currentTitle`), 'unchanged'
   * (trims to exactly `currentTitle`), 'changed' (`value` is the trimmed new
   * title, clamped to `maxLength`). `currentTitle` is the *displayed* title,
   * so a prep whose stored title is still '' (showing the placeholder)
   * compares equal to that placeholder rather than persisting it. */
  function resolvePrepRename(currentTitle, rawValue, maxLength) {
    var trimmed = stripBidiControls(String(rawValue == null ? '' : rawValue)).trim();
    if (!trimmed) return { status: 'invalid', value: currentTitle };
    if (typeof maxLength === 'number' && trimmed.length > maxLength) trimmed = trimmed.slice(0, maxLength).trim();
    if (trimmed === currentTitle) return { status: 'unchanged', value: currentTitle };
    return { status: 'changed', value: trimmed };
  }

  /* ---------------- id-list normalization ---------------- */

  /** Drops duplicates, keeping the first occurrence's position. Used for
   * environment/adversary/item id lists alike — plain arrays of strings,
   * nothing more. */
  function normalizeIdList(ids) {
    var seen = Object.create(null);
    var out = [];
    (ids || []).forEach(function (id) {
      if (typeof id !== 'string' || !id) return;
      if (seen[id]) return;
      seen[id] = true;
      out.push(id);
    });
    return out;
  }

  /** Checkbox semantics for a plain id array: absent -> add; present ->
   * remove. Generic — used for environments, adversaries, and items alike.
   * Never mutates `ids`. */
  function toggleId(ids, id) {
    return ids.indexOf(id) === -1 ? ids.concat([id]) : ids.filter(function (x) { return x !== id; });
  }

  /** Explicit removal (the central list's Remove button, or an unchecked
   * source checkbox) — always removes. Never mutates `ids`. */
  function removeId(ids, id) {
    return ids.filter(function (x) { return x !== id; });
  }

  /* ---------------- ids the catalogue no longer has (BUG-PRP-569) ----------------
   * A saved session can still name an environment, adversary or item that a
   * later catalogue dropped. Such an id is never rendered, so it must not
   * count either — left in, it filled a slot of the three-environment cap with
   * nothing the GM could see or remove. `known` is { environments, adversaries,
   * items }, each an iterable of the ids the loaded catalogue has; a kind whose
   * catalogue is missing or empty (not loaded, a failed load) is left exactly
   * as stored, so a load failure can never wipe a selection. The remaining ids
   * keep their order (PD-012 manual order). Every session is pruned, not only
   * the active one; updatedAt is not touched (this is not the GM's edit).
   * Returns { store, changed } and never mutates `store`. */
  var PRUNE_FIELDS = [
    ['environments', 'environmentIds'],
    ['adversaries', 'adversaryIds'],
    ['items', 'itemIds'],
  ];

  function pruneMissingSelections(store, known) {
    if (!store || !Array.isArray(store.sessions)) return { store: store, changed: false };
    var sets = PRUNE_FIELDS.map(function (pair) {
      var ids = known && known[pair[0]];
      var set = ids ? new Set(ids) : null;
      return set && set.size ? set : null;
    });
    var changed = false;
    var sessions = store.sessions.map(function (session) {
      if (!session) return session;
      var patch = null;
      PRUNE_FIELDS.forEach(function (pair, i) {
        var set = sets[i];
        var ids = session[pair[1]];
        if (!set || !Array.isArray(ids)) return;
        var kept = ids.filter(function (id) { return set.has(id); });
        if (kept.length === ids.length) return;
        patch = patch || {};
        patch[pair[1]] = kept;
      });
      if (!patch) return session;
      changed = true;
      return Object.assign({}, session, patch);
    });
    return changed ? { store: Object.assign({}, store, { sessions: sessions }), changed: true } : { store: store, changed: false };
  }

  /* ---------------- environments ---------------- */

  /** Checkbox semantics: absent + room -> add; present -> remove; absent +
   * at the cap -> rejected, `prep` returned unchanged alongside
   * `limitReached: true` so the caller can show the localized explanation
   * without mutating anything. No primary-environment concept — order is
   * preserved but carries no special meaning. */
  function toggleEnvironment(prep, envId) {
    if (prep.environmentIds.indexOf(envId) !== -1) return removeEnvironment(prep, envId);
    if (prep.environmentIds.length >= MAX_ENVIRONMENTS) {
      return { prep: prep, changed: false, limitReached: true };
    }
    return {
      prep: Object.assign({}, prep, { environmentIds: toggleId(prep.environmentIds, envId) }),
      changed: true,
      limitReached: false,
    };
  }

  /** What a quick "add to / remove from the current Prep" control should
   * offer for one environment: 'selected' (already in — always removable,
   * even at the cap), 'full' (absent and the cap is reached — unavailable),
   * or 'available' (absent, room left). Derived from the same length check
   * toggleEnvironment() uses, so a control and the mutation it triggers can
   * never disagree about the limit. */
  function environmentActionState(prep, envId) {
    if (prep.environmentIds.indexOf(envId) !== -1) return 'selected';
    return prep.environmentIds.length >= MAX_ENVIRONMENTS ? 'full' : 'available';
  }

  /** Explicit removal — the central list's Remove button, or an unchecked
   * source checkbox. Always removes, never reports a limit. */
  function removeEnvironment(prep, envId) {
    return {
      prep: Object.assign({}, prep, { environmentIds: removeId(prep.environmentIds, envId) }),
      changed: true,
      limitReached: false,
    };
  }

  /* The three Prep pickers search through the site's one search core
   * (js/search-index.js, PD-127): the same normalization (NFKC, ё→е,
   * apostrophes dropped, punctuation to spaces), words ANDed in any order,
   * whole word / inflection > prefix > infix (four letters or more), and a
   * relevance order. A picker's record has up to four fields:
   * - `name` (EN + RU);
   * - `meta`: its type, biome or kind vocabulary — a hit here ranks below one
   *   in the name, so "лес" lists «Жуткий Лес» before every environment that
   *   is merely tagged Forest;
   * - `tier`: the tier aliases ("1", "tier", "ранг", "t1"…), each word once —
   *   whole words only, so "ран" no longer matches every record through
   *   «ранг», and a multi-tier record is not favoured for repeating them;
   * - `source`: an item's book vocabulary ("core", "hope and fear") — the
   *   weakest, so "hope" lists Hopekeeper Locket before the 120 items that
   *   merely come from Hope & Fear. */
  var NAME_META_POINTS = {
    name: [100, 0, 35, 10],
    meta: [50, 0, 30, 0],
    tier: [50, 0, 0, 0],
    source: [20, 0, 10, 0],
  };

  /** A field of distinct words (the tier aliases), each kept once. */
  function uniqueWordsField(parts) {
    var seen = [];
    SearchIndex.joinField(parts).split(/\s+/).forEach(function (word) {
      if (word && seen.indexOf(word) === -1) seen.push(word);
    });
    return seen.join(' ');
  }

  /** Given the picker's `index`, a misspelt word is read past (PD-131). */
  function prepareToolbarQuery(query, index) {
    return SearchIndex.prepareQuery(query, null, SearchIndex.vocabularyFor(index));
  }

  function toolbarScore(record, prepared) {
    return SearchIndex.scoreRecord(record, prepared, NAME_META_POINTS);
  }

  /** Stable relevance order for an already display-sorted list: best match
   * first, equal scores keeping the caller's order. A blank query returns the
   * list unchanged (a copy). Entries that do not match are dropped. */
  function rankBySearch(entries, index, query, idOf) {
    var byIndex = index || new Map();
    var prepared = query && query.words ? query : prepareToolbarQuery(query, byIndex);
    var list = (entries || []).slice();
    if (prepared.empty) return list;
    var keyOf = idOf || function (entry) { return entry.id; };
    return SearchIndex.rankByScore(list, function (entry) { return toolbarScore(byIndex.get(keyOf(entry)), prepared); });
  }

  /** The raw (unnormalized) fields one environment contributes to its
   * compact-toolbar search record: bilingual name; as `meta` its canonical
   * type + EN/RU label and every biome id it carries plus its EN/RU label;
   * as `tier` its tier as a bare number and every "tier N"/"rank N"/"ранг N"
   * alias (see the Prep header spec). `i18nEn`/`i18nRu` are plain
   * `{ key: value }` dictionaries (e.g. `state.i18n.en`/`state.i18n.ru` in
   * js/app.js) — this stays a pure function of its arguments, with no access
   * to application state itself. Lore, features, story seeds, source text,
   * and adversaries are deliberately excluded — the catalogue's own search
   * covers those. See "Biome tagging" in CLAUDE.md for the fixed set of
   * biome ids. */
  function environmentIndexRawFields(env, i18nEn, i18nRu) {
    var enDict = i18nEn || {};
    var ruDict = i18nRu || {};
    var ownTiers = Array.isArray(env.tiers) && env.tiers.length ? env.tiers : (env.tier === 0 || env.tier ? [env.tier] : []);
    var tierFields = ownTiers.reduce(function (acc, tier) {
      return acc.concat([String(tier), 'tier ' + tier, 'rank ' + tier, 'ранг ' + tier]);
    }, []);
    var typeFields = env.type ? [env.type, enDict['type_' + env.type], ruDict['type_' + env.type]] : [];
    var biomeFields = (env.biomes || []).flatMap(function (id) {
      return [id, enDict['biome_' + id], ruDict['biome_' + id]];
    });
    return {
      name: [env.name && env.name.en, env.name && env.name.ru],
      meta: [].concat(typeFields, biomeFields),
      tier: tierFields,
    };
  }

  /** The precomputed, locale-independent search record for one environment. */
  function buildEnvironmentSearchRecord(env, i18nEn, i18nRu) {
    var raw = environmentIndexRawFields(env, i18nEn, i18nRu);
    return { name: SearchIndex.joinField(raw.name), meta: SearchIndex.joinField(raw.meta), tier: uniqueWordsField(raw.tier) };
  }

  /** One record per environment, keyed by id — built once when the catalogue
   * loads (or changes), never rebuilt per keystroke or per filter pass. See
   * "Precomputed Search Index" in the compact-header spec. */
  function buildEnvironmentSearchIndex(environments, i18nEn, i18nRu) {
    var index = new Map();
    (environments || []).forEach(function (env) {
      index.set(env.id, buildEnvironmentSearchRecord(env, i18nEn, i18nRu));
    });
    return index;
  }

  /** The compact toolbar's full filter: a Tier multiselect (`options.tiers`,
   * OR within the set, no restriction when empty) ANDed with the text query,
   * matched against the precomputed `index` (`buildEnvironmentSearchIndex()`).
   * Never mutates `environments`; keeps their order — the caller sorts for
   * display, then applies rankBySearch() for the relevance order. */
  function filterEnvironmentsByToolbar(environments, index, options) {
    var opts = options || {};
    var tiers = toSet(opts.tiers);
    var byIndex = index || new Map();
    var prepared = prepareToolbarQuery(opts.search, byIndex);
    return (environments || []).filter(function (env) {
      if (tiers.size) {
        var own = Array.isArray(env.tiers) && env.tiers.length ? env.tiers : [env.tier];
        if (!own.some(function (n) { return tiers.has(n); })) return false;
      }
      return prepared.empty || toolbarScore(byIndex.get(env.id), prepared) > 0;
    });
  }

  /* ---------------- adversary filters (Tier / Type) ---------------- */

  var ADVERSARY_TIERS = [1, 2, 3, 4];
  var ADVERSARY_TYPES = ['bruiser', 'horde', 'leader', 'minion', 'ranged', 'skulk', 'social', 'solo', 'standard', 'support'];

  function toSet(value) {
    if (value instanceof Set) return value;
    var s = new Set();
    (value || []).forEach(function (v) { s.add(v); });
    return s;
  }

  /* ---------------- adversary search (compact "All Adversaries" toolbar) ----------------
   * Same precomputed-index shape as the environment toolbar's own
   * buildEnvironmentSearchIndex()/filterEnvironmentsByToolbar() above (built
   * once, reused across every keystroke/filter pass), scored by the same
   * search core with the same name/meta points. Kept as a
   * separate index/builder rather than folding adversaries into the
   * environment one because the alias set a bare "1"/"tier1"/"t1"/"тир 1"
   * adversary query needs is richer than what the environment toolbar's own
   * "tier N"/"rank N"/"ранг N" aliases cover — see
   * adversaryTierAliasFields() below — and changing the environment
   * aliases to match would be an unrelated behavior change to that picker. */

  /** Every alias form a bare Tier query should hit for adversary search:
   * the bare digit, "tier N"/"tierN"/"tN" (English, spaced and unspaced),
   * "ранг N"/"рангN" (the RU UI's own word for Tier — see tier_label), and
   * "тир N"/"тирN" (a common RU transliteration of "tier", requested
   * separately from "ранг" in the search spec). Every literal form is
   * indexed as its own field rather than relying on suffix stripping, so a
   * query token only ever needs a plain substring match against the
   * precomputed searchText. */
  function adversaryTierAliasFields(tier) {
    return [
      String(tier),
      'tier ' + tier, 'tier' + tier, 't' + tier,
      'ранг ' + tier, 'ранг' + tier,
      'тир ' + tier, 'тир' + tier,
    ];
  }

  /** The raw (unnormalized) fields one adversary contributes to its
   * compact-toolbar search record: bilingual name, the raw Type key and its
   * EN/RU Type label (`meta`), and every Tier alias above (`tier`). `i18nEn`/`i18nRu` are plain
   * `{ key: value }` dictionaries (e.g. state.i18n.en/state.i18n.ru) —
   * stays a pure function of its arguments, no application state access. */
  function adversaryIndexRawFields(adv, i18nEn, i18nRu) {
    var enDict = i18nEn || {};
    var ruDict = i18nRu || {};
    var tier = adv.tier;
    var tierFields = (tier === 0 || tier) ? adversaryTierAliasFields(tier) : [];
    var typeFields = adv.type ? [adv.type, enDict['adversary_type_' + adv.type], ruDict['adversary_type_' + adv.type]] : [];
    return { name: [adv.name && adv.name.en, adv.name && adv.name.ru], meta: typeFields, tier: tierFields };
  }

  /** The precomputed, locale-independent search record for one adversary. */
  function buildAdversarySearchRecord(adv, i18nEn, i18nRu) {
    var raw = adversaryIndexRawFields(adv, i18nEn, i18nRu);
    return { name: SearchIndex.joinField(raw.name), meta: SearchIndex.joinField(raw.meta), tier: uniqueWordsField(raw.tier) };
  }

  /** One record per adversary, keyed by id — built once when the Prep
   * Prep catalogue loads, never rebuilt per keystroke or per filter pass. */
  function buildAdversarySearchIndex(adversaries, i18nEn, i18nRu) {
    var index = new Map();
    (adversaries || []).forEach(function (adv) {
      index.set(adv.id, buildAdversarySearchRecord(adv, i18nEn, i18nRu));
    });
    return index;
  }

  /** The compact toolbar's full adversary filter: a Tier multiselect
   * (`options.tiers`, OR within the set) and a Type multiselect
   * (`options.types`, OR within the set) each AND the text query, matched
   * against the precomputed `index` (buildAdversarySearchIndex()). An empty
   * Tier/Type group imposes no restriction. Never mutates `adversaries`;
   * keeps their order — the caller sorts for display, then applies
   * rankBySearch() for the relevance order. */
  function filterAdversariesByToolbar(adversaries, index, options) {
    var opts = options || {};
    var tiers = toSet(opts.tiers);
    var types = toSet(opts.types);
    var byIndex = index || new Map();
    var prepared = prepareToolbarQuery(opts.search, byIndex);
    return (adversaries || []).filter(function (adv) {
      if (tiers.size && !tiers.has(adv.tier)) return false;
      if (types.size && !types.has(adv.type)) return false;
      return prepared.empty || toolbarScore(byIndex.get(adv.id), prepared) > 0;
    });
  }

  /* ---------------- display sort (pickers + central lists) ----------------
   * The Prep environment/adversary tables (both the "All
   * Environments"/"All Adversaries" pickers and the central Selected lists)
   * share one order: Tier ascending (1 -> 4) first, then alphabetically by
   * the caller's already-localized name. Locale-aware name comparison
   * (Intl.Collator) lives in js/app.js, not here — this file stays free of
   * any i18n/Intl dependency, so `compareNames(a, b)` is injected the same
   * way filterEntries() injects `getFields`. Never mutates `entries`. */
  function sortByTierThenName(entries, getTier, compareNames) {
    return (entries || []).slice().sort(function (a, b) {
      var diff = getTier(a) - getTier(b);
      return diff !== 0 ? diff : compareNames(a, b);
    });
  }

  /* ---------------- recommended adversaries ----------------
   * Environment → Recommended Adversaries is advisory, derived UI state (see
   * PotentialAdversaryUtils.aggregateRecommendations() for the
   * { adversaryId => { environmentIds, sourceCount } } map these take). It
   * never selects or deselects anything by itself; the only mutation here is
   * the explicit bulk add below. Nothing in this section is persisted. */

  /** Splits the already-filtered adversaries into the recommended group and
   * everything else. Recommended rows sort by how many selected environments
   * recommend them (descending), then Tier, then the caller's localized name
   * comparison; the rest keep the plain Tier-then-name order. A recommended
   * adversary the filters already removed is simply not in `filtered`, so it
   * is never force-shown. Never mutates `filtered`. */
  function partitionRecommendedAdversaries(filtered, recommendations, getTier, compareNames) {
    var recommended = [];
    var rest = [];
    (filtered || []).forEach(function (adv) {
      (recommendations && recommendations.has(adv.id) ? recommended : rest).push(adv);
    });
    recommended.sort(function (a, b) {
      var diff = recommendations.get(b.id).sourceCount - recommendations.get(a.id).sourceCount;
      if (diff !== 0) return diff;
      diff = getTier(a) - getTier(b);
      return diff !== 0 ? diff : compareNames(a, b);
    });
    return { recommended: recommended, rest: sortByTierThenName(rest, getTier, compareNames) };
  }

  /** The recommended ids the prep does not hold yet, deduplicated, in the
   * order given. Independent of any picker search/Tier/Type filter. */
  function missingRecommendedIds(adversaryIds, recommendedIds) {
    var have = Object.create(null);
    (adversaryIds || []).forEach(function (id) { have[id] = true; });
    return normalizeIdList(recommendedIds).filter(function (id) { return !have[id]; });
  }

  /** The explicit "add all recommended" action: appends only the missing ids
   * after the existing selection (which is preserved as-is), never duplicates,
   * and never mutates `prep`. `changed` is false (and `prep` is returned
   * untouched) when nothing was missing. */
  function addRecommendedAdversaries(prep, recommendedIds) {
    var addedIds = missingRecommendedIds(prep.adversaryIds, recommendedIds);
    if (!addedIds.length) return { prep: prep, addedIds: [], changed: false };
    return {
      prep: Object.assign({}, prep, { adversaryIds: prep.adversaryIds.concat(addedIds) }),
      addedIds: addedIds,
      changed: true,
    };
  }

  /** Book source rank for the Items table sort below: 'core' before 'hnf',
   * anything else (there is no third source today) sorts after both rather
   * than throwing. */
  function itemSourceRank(src) {
    if (src === 'core') return 0;
    if (src === 'hnf') return 1;
    return 2;
  }

  /** Item Kind rank for the same sort: plain items before consumables. */
  function itemKindRank(kind) {
    return kind === 'consumable' ? 1 : 0;
  }

  /** The Items table's own sort order (deliberately different from
   * sortByTierThenName() above — items carry no Tier): book roll number
   * ascending (1 -> 99) first, then book Source (core -> Hope and Fear),
   * then Kind (item -> consumable), then alphabetically by the caller's
   * already-localized name. `compareNames(a, b)` is injected for the same
   * reason as sortByTierThenName(). Never mutates `items`. */
  function sortItemsForPrep(items, compareNames) {
    return (items || []).slice().sort(function (a, b) {
      if (a.roll !== b.roll) return a.roll - b.roll;
      var sourceDiff = itemSourceRank(a.src) - itemSourceRank(b.src);
      if (sourceDiff !== 0) return sourceDiff;
      var kindDiff = itemKindRank(a.kind) - itemKindRank(b.kind);
      if (kindDiff !== 0) return kindDiff;
      return compareNames(a, b);
    });
  }

  /* ---------------- session summary (clipboard export) ----------------
   * Pure plain-text formatter for "Copy session summary". The caller resolves
   * ids to display strings in the central panel's order; Session Notes are
   * deliberately not an input. Empty sections are omitted. */
  function buildSessionSummary(summary) {
    const sections = [
      [summary.headings.environments, summary.environments],
      [summary.headings.adversaries, summary.adversaries],
      [summary.headings.items, summary.items],
    ];
    const blocks = [String(summary.name)];
    sections.forEach(function (section) {
      const lines = section[1] || [];
      if (!lines.length) return;
      blocks.push(section[0] + '\n' + lines.map(function (line) { return '\u2022 ' + line; }).join('\n'));
    });
    return blocks.join('\n\n');
  }

  /** Plural category for the toast counts: "one" | "few" | "many" (RU), or
   * "one" | "many" (EN, where "many" is the plain plural). */
  function pluralForm(n, lang) {
    if (lang === 'ru') {
      const mod10 = n % 10, mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11) return 'one';
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
      return 'many';
    }
    return n === 1 ? 'one' : 'many';
  }

  /** Roll span of a set of items as one inclusive "min–max" range, e.g.
   * [4,5,6,10,11] -> "4–11"; a single distinct roll renders bare ("4").
   * Returns '' when there is no valid roll. */
  function formatRollCoverage(rolls) {
    var valid = (rolls || []).filter(function (r) { return Number.isFinite(r); });
    if (!valid.length) return '';
    var min = Math.min.apply(null, valid);
    var max = Math.max.apply(null, valid);
    return min === max ? String(min) : min + '–' + max;
  }

  /** The one item meta line: "#roll · Kind · Source". Roll-first on purpose
   * — an ellipsis truncates from the end, so the shortest and most useful
   * field (the one the dice-roll filter matches on) survives narrow rows
   * and longer RU strings; Source, the longest, is the one to lose. Every
   * surface that shows these three facts uses this order. */
  function formatItemMeta(roll, kindLabel, sourceLabel) {
    return '#' + roll + ' · ' + kindLabel + ' · ' + sourceLabel;
  }

  /* ---------------- item search + filters (compact "All Items" toolbar) ----------------
   * Reuses the same precomputed-index + search-core scoring the
   * environment/adversary toolbars above already established. The one
   * genuinely new piece is
   * numeric/range extraction (an exact book roll number, "#30", "1-10",
   * a reversed range): it has to run on a *lightly* normalized copy of
   * the raw query — case-folded and with every Unicode dash variant
   * collapsed to a plain "-" — before the core's normalization gets a
   * chance to erase that dash into a bare space, which would make "1-10"
   * and "1 10" indistinguishable by the time a range regex saw it. */

  var ITEM_KIND_ALIASES = {
    item: ['item', 'items', 'предмет', 'предметы'],
    consumable: ['consumable', 'consumables', 'расходник', 'расходники'],
  };
  var ITEM_SOURCE_ALIASES = {
    core: ['core'],
    hnf: ['hope and fear', 'hope & fear'],
  };

  /** The raw (unnormalized) fields one item contributes to its
   * compact-toolbar search record: bilingual name, every EN/RU alias word
   * for its own Kind (`meta`) and for its Source (`source`). `item.kind`/`item.src` are always
   * one of the fixed keys above, so — unlike the environment/adversary
   * indexes — this never needs an i18n dictionary; the alias lists above
   * already are the localized vocabulary. */
  function itemIndexRawFields(item) {
    var kindAliases = ITEM_KIND_ALIASES[item.kind] || [];
    var srcAliases = ITEM_SOURCE_ALIASES[item.src] || [];
    return { name: [item.en && item.en.name, item.ru && item.ru.name], meta: kindAliases, source: srcAliases };
  }

  /** The precomputed, locale-independent search record for one item. */
  function buildItemSearchRecord(item) {
    var raw = itemIndexRawFields(item);
    return { name: SearchIndex.joinField(raw.name), meta: SearchIndex.joinField(raw.meta), source: SearchIndex.joinField(raw.source) };
  }

  /** One record per item, keyed by id — built once when the Prep
   * catalogue loads, never rebuilt per keystroke or per filter pass. */
  function buildItemSearchIndex(items) {
    var index = new Map();
    (items || []).forEach(function (item) { index.set(item.id, buildItemSearchRecord(item)); });
    return index;
  }

  /** Collapses only case and Unicode dash variants — deliberately not the
   * core's full punctuation strip, which would erase the
   * "-" a range query needs before extractItemNumberCriteria() below ever
   * sees it. */
  function lightlyNormalizeItemQuery(value) {
    var str = String(value == null ? '' : value);
    if (typeof str.normalize === 'function') str = str.normalize('NFKC');
    return str.toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-');
  }

  /** Pulls every numeric/range criterion out of a raw item-browser query,
   * returning what's left (`rest`) for keyword tokenizing. A range
   * ("1-10", "#1-10", "1 - 10", any Unicode dash) is captured as
   * `[lo, hi]`, swapped into ascending order when typed reversed
   * ("10-1"); a bare or "#"-prefixed number left standing alone afterward
   * is an exact criterion. Never throws on malformed input ("1-",
   * "abc-def") — every step is a regex replace against an
   * already-matched run of digits, never an unguarded parseInt. */
  function extractItemNumberCriteria(rawQuery) {
    var exacts = [];
    var ranges = [];
    var working = lightlyNormalizeItemQuery(rawQuery);
    working = working.replace(/#?(\d+)\s*-\s*(\d+)/g, function (match, a, b) {
      var lo = Number(a), hi = Number(b);
      ranges.push(lo <= hi ? [lo, hi] : [hi, lo]);
      return ' ';
    });
    working = working.replace(/#(\d+)/g, function (match, a) {
      exacts.push(Number(a));
      return ' ';
    });
    working = working.replace(/\b(\d+)\b/g, function (match, a) {
      exacts.push(Number(a));
      return ' ';
    });
    return { exacts: exacts, ranges: ranges, rest: working };
  }

  /** True when `roll` satisfies the numeric half of a parsed query: no
   * numeric criteria at all imposes no restriction; otherwise `roll` must
   * equal one of the exact numbers or fall inside one of the ranges — OR
   * within the numeric group, the same convention every other multiselect
   * filter in this file already uses. */
  function itemNumberCriteriaMatches(criteria, roll) {
    if (!criteria.exacts.length && !criteria.ranges.length) return true;
    if (criteria.exacts.indexOf(roll) !== -1) return true;
    return criteria.ranges.some(function (range) { return roll >= range[0] && roll <= range[1]; });
  }

  /** The compact toolbar's full item filter: a Kind multiselect
   * (`options.types`, values 'item'/'consumable', OR within the set), a
   * Source multiselect (`options.sources`, values 'core'/'hnf', OR within
   * the set), an active dice-roll filter (`options.rollTotal`, exact
   * `item.roll` equality), and the search query — itself split into
   * numeric/range criteria (OR within that group) ANDed with whatever
   * keyword text remains (scored by the search core against the precomputed
   * `haystackIndex`, words ANDed) — every group ANDs with every
   * other. An empty Kind/Source group or a `null` `rollTotal` imposes no
   * restriction of its own. Never mutates `items`; ordering is
   * preserved — the caller still applies its own sort
   * (sortItemsForPrep()) afterward, same as filterAdversariesByToolbar()
   * leaves sorting to its own caller. */
  function filterItemsByToolbar(items, haystackIndex, options) {
    var opts = options || {};
    var types = toSet(opts.types);
    var sources = toSet(opts.sources);
    var criteria = extractItemNumberCriteria(opts.search);
    var byIndex = haystackIndex || new Map();
    var prepared = prepareToolbarQuery(criteria.rest, byIndex);
    var rollTotal = opts.rollTotal == null ? null : opts.rollTotal;
    return (items || []).filter(function (item) {
      if (types.size && !types.has(item.kind)) return false;
      if (sources.size && !sources.has(item.src)) return false;
      if (rollTotal != null && item.roll !== rollTotal) return false;
      if (!itemNumberCriteriaMatches(criteria, item.roll)) return false;
      return prepared.empty || toolbarScore(byIndex.get(item.id), prepared) > 0;
    });
  }

  /** The item picker's relevance order: rankBySearch() on the keyword part of
   * the query only (a roll number or range filters, it does not rank). */
  function rankItemsBySearch(items, haystackIndex, search) {
    return rankBySearch(items, haystackIndex, extractItemNumberCriteria(search).rest);
  }

  /** Sum of `diceCount` independent 1-12 draws — the item browser's dice
   * roll-and-filter buttons. `randomFn` defaults to Math.random and is
   * injectable so a caller (a test) can supply a deterministic sequence
   * without monkeypatching the global. */
  function rollNd12(diceCount, randomFn) {
    var rf = randomFn || Math.random;
    var total = 0;
    for (var i = 0; i < diceCount; i++) total += 1 + Math.floor(rf() * 12);
    return total;
  }

  /** The one-time "session controls are here" hint is only ever shown with the
   * session popover closed, and only until it has been dismissed once. */
  function shouldShowSessionHint(mode, hintSeen) {
    return mode === 'compact' && !hintSeen;
  }

  /** Which state the header's session control shows, from the same facts the
   * Prep Bar's save line reads: a failed write wins, then a pending (debounced,
   * not yet written) Session Notes edit as 'saving', then a confirmed write as
   * 'ok', else 'ready' (autosave on, nothing written yet this visit). */
  function sessionSaveKind(saveFailed, notesPending, lastSavedAt) {
    if (saveFailed) return 'error';
    if (notesPending) return 'saving';
    return lastSavedAt ? 'ok' : 'ready';
  }

  return {
    shouldShowSessionHint: shouldShowSessionHint,
    sessionSaveKind: sessionSaveKind,
    MAX_ENVIRONMENTS: MAX_ENVIRONMENTS,
    SCHEMA_VERSION: SCHEMA_VERSION,
    DEFAULT_PREP_ID: DEFAULT_PREP_ID,
    createDefaultPrep: createDefaultPrep,
    createDefaultStore: createDefaultStore,
    getActivePrep: getActivePrep,
    withActivePrep: withActivePrep,
    setPrepNotes: setPrepNotes,
    addPrep: addPrep,
    setActivePrep: setActivePrep,
    removePrep: removePrep,
    adoptStoredPrep: adoptStoredPrep,
    resolvePrepTitle: resolvePrepTitle,
    resolvePrepRename: resolvePrepRename,
    stripBidiControls: stripBidiControls,
    normalizeIdList: normalizeIdList,
    toggleId: toggleId,
    removeId: removeId,
    pruneMissingSelections: pruneMissingSelections,
    toggleEnvironment: toggleEnvironment,
    environmentActionState: environmentActionState,
    removeEnvironment: removeEnvironment,
    NAME_META_POINTS: NAME_META_POINTS,
    rankBySearch: rankBySearch,
    buildEnvironmentSearchRecord: buildEnvironmentSearchRecord,
    buildEnvironmentSearchIndex: buildEnvironmentSearchIndex,
    filterEnvironmentsByToolbar: filterEnvironmentsByToolbar,
    ADVERSARY_TIERS: ADVERSARY_TIERS,
    ADVERSARY_TYPES: ADVERSARY_TYPES,
    adversaryTierAliasFields: adversaryTierAliasFields,
    buildAdversarySearchRecord: buildAdversarySearchRecord,
    buildAdversarySearchIndex: buildAdversarySearchIndex,
    filterAdversariesByToolbar: filterAdversariesByToolbar,
    sortByTierThenName: sortByTierThenName,
    partitionRecommendedAdversaries: partitionRecommendedAdversaries,
    missingRecommendedIds: missingRecommendedIds,
    addRecommendedAdversaries: addRecommendedAdversaries,
    itemSourceRank: itemSourceRank,
    itemKindRank: itemKindRank,
    sortItemsForPrep: sortItemsForPrep,
    formatRollCoverage: formatRollCoverage,
    formatItemMeta: formatItemMeta,
    buildSessionSummary: buildSessionSummary,
    pluralForm: pluralForm,
    ITEM_KIND_ALIASES: ITEM_KIND_ALIASES,
    ITEM_SOURCE_ALIASES: ITEM_SOURCE_ALIASES,
    buildItemSearchRecord: buildItemSearchRecord,
    buildItemSearchIndex: buildItemSearchIndex,
    extractItemNumberCriteria: extractItemNumberCriteria,
    itemNumberCriteriaMatches: itemNumberCriteriaMatches,
    filterItemsByToolbar: filterItemsByToolbar,
    rankItemsBySearch: rankItemsBySearch,
    rollNd12: rollNd12,
  };
});
