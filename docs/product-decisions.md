# Product decisions

This file is the source of truth for **current product behavior** in
Bacchus's Atlas. When older prose documentation (a comment, a README section,
a stray note) disagrees with a decision recorded here, this file wins —
update or remove the stale text instead of following it.

This is not a changelog and not a feature list. It records decisions that
were explicitly made and that an agent could otherwise get wrong by guessing
"reasonably." Routine, uncontested behavior belongs in
[docs/architecture.md](architecture.md), a data contract, or the code itself
— not here.

Format: each decision gets a stable `PD-NNN` id (never reused, never
renumbered), a status, a date, the decision itself, its implications,
what it explicitly rules out, and — when identifiable — what it replaced.

---

## PD-001: Prep environments have no primary state

- **Status:** Active
- **Date:** 2026-09-28
- **Decision:** Selected environments in Prep (`#/prep`) are
  an unordered-in-meaning collection of selections. No environment is ever
  "the" primary, main, or default one.
- **Implications:**
  - Selected environments are stored as a plain array of ids
    (`prep.environmentIds` in `data/prep` schema v2) with no
    primary-id field alongside it.
  - Selection order is the GM's own manual order (PD-012) and exists for
    presentation only; it must never be read as priority, importance, or a
    default choice. Dragging an environment to the front is not "making it
    primary".
  - The interface exposes exactly one control per environment — the
    selection checkbox (`.prep-select-checkbox`) — and never a "Make
    primary" action, star, or promotion affordance.
  - The three-environment cap (`PrepUtils.toggleEnvironment()`) is the
    only limit Prep enforces on environment selection; there is no
    promotion logic when an environment is added, removed, or reordered.
  - Loaders and validators must treat a legacy `primaryEnvironmentId` field
    as dead data: `js/safe-storage.js`'s v1 → v2 migration
    (`migratePrepV1ToV2()`) drops it silently rather than
    erroring or trying to preserve it as a hint.
- **Explicitly excluded:** `primaryEnvironmentId`, "primary environment",
  "main environment", first-selected-becomes-primary behavior, a "Make
  primary" control, and any rendering that visually distinguishes one
  selected environment from the others as more important.
- **Supersedes:** Schema v1 (`data/prep` local storage, pre this
  decision) carried `primaryEnvironmentId` on a prep. That field, and any
  UI that read or set it, no longer exists in the shipped product; only the
  migration path in `js/safe-storage.js` still references it, to consume and
  discard it safely from old browser storage.

## PD-002: Prep items have no quantity

- **Status:** Active
- **Date:** 2026-09-28
- **Decision:** A Prep item selection is binary — selected or not
  selected. There is no concept of "how many" of an item is prepared.
- **Implications:**
  - Selected items are stored as a deduplicated array of ids
    (`prep.itemIds`), never as `{ id, quantity }` pairs.
  - Selecting an already-selected item is a no-op with respect to count —
    `PrepUtils.toggleId()` adds an id at most once and `.length` is
    always the count of unique items, never a summed quantity.
  - The interface has exactly one control per item card — the selection
    checkbox — and never a stepper, +/- button, or a quantity badge.
  - "Selected: {n}" counters (`prep_selected_count`) always mean unique
    selected items, never a summed quantity.
  - A legacy persisted quantity is normalized away, not preserved: the v1 →
    v2 migration in `js/safe-storage.js` reads a v1 `{ id, quantity }[]`
    entry and keeps only the id, tolerating arrays that mix plain strings
    and `{ id, quantity }` objects from a partially-migrated store.
- **Explicitly excluded:** an `itemQuantity`/`itemQuantities` field anywhere
  in the persisted schema or the UI, increment/decrement controls, a
  quantity badge on a selected item card, and any "total items" count that
  is not simply the number of unique selected item ids.
- **Does not apply to:** adversary counts, dice quantities in rules text
  (`2d4`, "spend a Fear"), or any other legitimate quantity concept in the
  app outside Prep's own item selections — those are unaffected by
  this decision.
- **Supersedes:** Schema v1 stored `adversaries`/`items` as
  `{ id, quantity }[]` arrays with increment/decrement UI. That storage
  shape and UI no longer exist in the shipped product; only the migration
  path in `js/safe-storage.js` still references the old shape, to consume
  and discard the quantity field safely from old browser storage.

## PD-003: Public-but-unlisted deployment

- **Status:** Active
- **Date:** 2025 (see README.md "Unlisted public deployment"; date of
  original decision predates this file)
- **Decision:** The site is deployed reachable by direct link but not meant
  to be found by search engines or AI crawlers browsing for content. This is
  a request to well-behaved crawlers, not access control.
- **Implications:**
  - `index.html` ships a static `noindex, nofollow, nosnippet, noimageindex`
    robots meta tag, present before any JavaScript runs.
  - The initial HTML never contains the environment catalog — it renders
    client-side only, after `data/environments.json` loads.
  - `scripts/build.js` stays a plain copy step; it must never grow into a
    prerenderer that bakes catalog content into `dist/index.html`.
  - `scripts/check-unlisted-build.js` runs in CI on every build and fails it
    if any of the above regresses.
  - The static `og:type`/`og:site_name`/`og:title`/`og:description` tags in
    `index.html` exist only so a link pasted into a messenger (Telegram) shows
    "Атлас Бахуса" instead of the bare host. They carry no catalog content and
    a single static `og:image` (`img/og-card.jpg`, 1200×630, forest artwork + title; the same card for every route, since the hash never reaches a crawler) and no `og:url`; they are a link-preview card, not discovery output.
- **Explicitly excluded:** `llms.txt`, `sitemap.xml`, a project-level
  `robots.txt`, JSON-LD environment listings, or any other crawler-discovery
  file or server-side prerendering — none of these belong in this repo
  unless the repository owner explicitly decides the site should become
  discoverable again.
- **Supersedes:** n/a — this has been the deployment model since the
  catalog was moved to client-side rendering; there is no earlier indexed
  version to migrate away from.

## PD-004: "Daggerheart" is not part of the project's brand name

- **Status:** Active
- **Date:** predates this file; consolidated here from CLAUDE.md's
  "Branding" section
- **Decision:** The project's name is "Bacchus's Atlas" / "Атлас Бахуса".
  "Daggerheart™ Compatible" is a separate compatibility statement, not part
  of the brand — it is never translated, never inside the `<h1>` or the
  logo's accessible name, and always visually secondary to the title.
- **Implications:**
  - `app_title`/`app_subtitle`/`app_subtitle_compact` (the brand) and
    `compatibility_label` (the compatibility statement) stay distinct keys
    in `data/i18n.json` and distinct elements in `renderHeader()`.
  - The word "Daggerheart" is still correct and expected in the
    compatibility label itself, `source` attributions, rules terminology,
    and any documentation describing system compatibility — this decision
    is about the brand name, not the word itself.
- **Explicitly excluded:** "Daggerheart" as part of the project title,
  logo, or main brand name anywhere; imitating the official Daggerheart
  logo or artwork.
- **Supersedes:** n/a.

## PD-005: Prep's adversary catalogue is full-SRD, picker-metadata-only

- **Status:** Active
- **Date:** 2026-09-28 (art schema amended 2026-09-29 — see below)
- **Decision:** Prep's adversary picker (`data/prep.json`'s
  `adversaries` array) covers all 264 adversaries in the official Daggerheart
  SRD 2.0, each carrying only picker metadata — id, English/Russian name,
  Tier (1-4), official Adversary Type (one of ten fixed keys: bruiser,
  horde, leader, minion, ranged, skulk, social, solo, standard, support),
  and optional local artwork (`art: { thumb, full }`, both pre-generated
  WebP derivatives — see `scripts/generate-adversary-art.js` and
  "Prep's compact 'All Adversaries' toolbar" in
  [architecture.md](architecture.md); a bare `image` string is a retired
  shape, now a forbidden field). It never carries a full stat block, a
  source/book attribution, or Core-vs-Hope & Fear membership.
- **Implications:**
  - `scripts/validate-data.js` hard-fails the build if the array isn't
    exactly 264 records, if any record is missing Tier/Type/a non-empty
    English or Russian name, if `art` is present without both `thumb` and
    `full`, or if a record carries a forbidden stat-block-shaped field
    (`role`, `source`, `book`, `difficulty`, `hp`, `stress`, `attacks`,
    `features`, `description`, the retired `image`, etc. — see
    `PREP_ADVERSARY_FORBIDDEN_KEYS`).
  - The 17 adversary ids from the original MVP
    (`PREP_MVP_IDS`/`scripts/validate-data.js`) are permanent and
    must never be renamed or removed — a GM's already-saved Prep
    selection must keep resolving.
  - English name/Tier/Type were sourced from a GitHub mirror of the
    official Daggerheart SRD 2.0 text (matthttam/daggerheart-srd-2.0),
    cross-checked against each adversary's own stat-block header line
    ("Tier N <Type>.").
  - Russian names come from whichever is available first: (1)
    daggerheart.ru's own adversary listing (`https://daggerheart.ru/adversary`)
    with its "На Русском" language toggle switched on — a session-scoped
    cookie, not a URL prefix, which is why an initial archive.org-only
    research pass wrongly concluded the site had no adversary translations
    at all; it covers 129 of the 264 (confirmed directly by the project
    owner: the site doesn't cover all of them), matched by the site's own
    `/adversary/<slug>` English URL, with zero Tier/Type discrepancies
    against the canonical SRD source for every match, (2) a non-empty
    translation already in the project's existing data (the original MVP's
    own translations — all 7 that overlap with daggerheart.ru's listing
    matched it byte-for-byte, confirming that's where they originally came
    from), (3) `data/adversary-translations-manual.json`, this project's
    own literary translations for the ids daggerheart.ru doesn't cover. No
    adversary ships with an empty or placeholder Russian name.
  - `scripts/import-prep-adversaries.js` is the one-time,
    dependency-free tool that (re)builds the array from these sources and
    writes a translation-status audit report; it refuses to write anything
    if a record is left unresolved/ambiguous.
  - Adding a filter (Tier, Type, "Selected only") to the adversary picker
    is in scope; adding a Core/Hope & Fear source filter, full stat blocks,
    or any other book-attribution UI is not — see the "OUT OF SCOPE"
    boundary this decision inherits from PD-001/PD-002's binary-selection
    spirit.
- **Explicitly excluded:** a `role`/`source`/`book` field on any adversary
  record, a Core-vs-Hope & Fear filter or badge for adversaries, importing
  or displaying Difficulty/HP/Stress/attacks/features/Experiences/
  descriptions, renaming any of the 17 original MVP ids.
- **Supersedes:** the original Prep MVP's 17-adversary hand-picked
  subset (no Tier/Type fields at all) — see git history predating this
  decision for that shape.

## PD-006: Prep's item catalogue is the full 240-entry loot table

- **Status:** Active
- **Date:** 2026-09-28
- **Decision:** Prep's item picker (`data/prep.json`'s
  `items` array) references exactly 240 ids: `ci1`-`ci60` (Core Items),
  `cc1`-`cc60` (Core Consumables), `hi1`-`hi60` (Hope & Fear Items),
  `hc1`-`hc60` (Hope & Fear Consumables) — the Daggerheart Loot Generator's
  complete roll-table loot, not just the original MVP's `ci1`-`ci10`
  subset. The full metadata for every one of these ids is merged into the
  shared `data/items.json` catalogue (which keeps its other, non-Prep-
  Prep entries — aliases, environment-linked items — unchanged);
  `prep.json` itself still only ever stores the ordered id list.
- **Implications:**
  - `scripts/validate-data.js` hard-fails the build if the array isn't
    exactly 240 entries, or if any of the four prefix groups is missing a
    roll number 1-60 or has one outside that range.
  - Prep's item picker gained a Category toggle (Items/
    Consumables) and a Source toggle (All/Core/Hope & Fear), each
    combining with the existing name-or-exact-roll-number search — see
    `PrepUtils.filterItems()`.
  - The `ci1`-`ci10` ids from the original MVP resolve exactly as before
    (same metadata, unchanged) — nothing about them was touched by this
    expansion.
- **Explicitly excluded:** item quantities (still PD-002), a second
  storage key or duplicated item metadata inside `prep.json`.
- **Supersedes:** the original Prep MVP's `ci1`-`ci10` subset.

## PD-007: Prep shows Battle Points in the Adversaries header, always

- **Status:** Active
- **Date:** 2026-09-30
- **Decision:** The Prep Adversaries section header carries a Battle Points
  summary (Daggerheart Battle Guide budgeting): a character stepper
  (`Characters [−] 4 [+]`, 1-20, default 4) and a `BP spent / available`
  button opening a breakdown popover (base budget, encounter style,
  manual and automatic adjustments, cost per adversary type). It is shown
  **always**, including `BP 0 / 14` with no adversaries selected, and the
  empty encounter never receives the "no Bruiser/Horde/Leader/Solo" +1.
  Chosen after comparing three prototypes (inline stepper, segmented
  control, summary-first popover): the stepper is directly visible and
  editable, at a cost of the widest header footprint.
- **Implications:**
  - Battle Points are advisory. Exceeding the budget shows a restrained
    amber warning and never blocks adding adversaries, disables a control,
    asks for confirmation, or marks the prep invalid.
  - Only the character count persists (its own raw key, not the Prep
    schema); style and the two manual checkboxes reset on reload. Nothing is
    part of the saved Prep, duplication, or the FreshCutGrass export.
  - No adversary quantity is introduced (PD-002): each selected adversary
    counts once, so a Minion group is priced as 1 ÷ characters per Minion.
  - Adversary types are the canonical `adv.type` ids, never translated labels.
- **Explicitly excluded:** per-prep character counts, persisted manual
  adjustments, and any blocking behaviour.

## PD-008: Prep recommends adversaries from the selected environments, advisorily

- **Status:** Active
- **Date:** 2026-10-01
- **Decision:** In Prep (`#/prep`), the selected environments' English
  `potential_adversaries` text produces *recommended adversaries*: those
  names that resolve to an adversary in `data/prep.json`. They are surfaced
  in the All Adversaries picker (a "Recommended for selected environments"
  group at the top, each row marked with a gold ★ naming its source
  environments) and through one explicit `★ +N` bulk-add button in the
  central Adversaries header. The GM always makes the final selection.
- **Implications:**
  - **Advisory only.** Selecting an environment never selects an adversary;
    removing an environment never removes one. Adding an environment can
    only make an already-selected adversary gain a ★; removing one can only
    take it away. The only path from recommendation to selection is the
    user's own checkbox or the `★ +N` click.
  - **`data/prep.json` is the whitelist.** Only a name that matches a
    catalogue adversary is ever recommended; unsupported, custom,
    third-party or unknown names are silently ignored — no placeholder rows,
    no warnings, no validation failure. No adversary is added to the
    catalogue for the sake of this feature.
  - **Canonical English names, conservative matching.** Matching compares
    `adversary.name.en` with the English text only (never Russian), after
    trim, NFKC, case folding, whitespace collapsing and folding of Unicode
    apostrophe/dash variants — nothing fuzzier. Names that differ by
    punctuation or a subtitle stay different.
  - **One parser.** The Potential Adversaries parsing/alias/family rules
    live in `js/potential-adversary-utils.js` and are shared with the
    environment card's FreshCutGrass links; Prep adds only the catalogue
    match.
  - **Generic Bandits mean the Jagged Knife family.** `Bandit`, `Bandits`,
    `Bandits (tier 2)`, `any Bandit(s)`, `Jagged Knife Bandits`, `Jagged Knives`, `any Jagged
    Knife` and `any Jagged Knife Bandit` all expand to the complete
    seven-adversary Jagged Knife roster (Bandit, Hexer, Kneebreaker, Lackey,
    Lieutenant, Shadow, Sniper) through explicit family entries, not name
    guessing. The plural forms (`Bandits`, `Jagged Knife Bandits`) also mean
    the family when listed as a member of some other group (e.g. `Outlaws
    (Bandits, Pirates, …)`); the singular `Bandit` inside a group stays the
    one Jagged Knife Bandit (`Jagged Knife Bandits (Bandit, Hexer, …)`).
  - **Short group members find their full names** (added 2026-12-30): `Zombies
    (Brawny, Pack)`, `Flickerflies (Adult, Juvenile)`, `Cephiliths (Priest, …)`,
    `Titans (Fire, Storm)` and the like stay as the books print them (PD-082);
    the parser's alias tables know which catalogue adversary each one is, by
    explicit entry only. A member the catalogue doesn't hold stays plain text.
  - **Bare Zombie(s) means the seven-zombie roster** (added 2026-10-28:
    Possessed Abode lists a bare `Zombie` that matched no adversary, so
    nothing rendered; showing every zombie beats showing none). Same rules as
    the next bullet.
  - **Bare Guards, Skeletons, Assassins and Cultists mean their rosters**
    (added 2026-10-05, so the FreshCutGrass support gate of PD-014 doesn't
    leave them as plain text). Only as a whole entry; inside another group
    they stay as written. This also widens Prep's recommendations for the
    environments that list them.
  - **"Beasts (any)" is a tiered family.** The exact entry `Beasts (any)` (RU
    `Звери (любые)`) renders as four links — Beasts Tier 1 … Tier 4 (RU
    `Звери Ранг N`) — each opening its own FreshCutGrass encounter, and
    resolves for Prep to all 32 SRD 2.0 beasts (those FreshCutGrass tags
    `Beasts` that `data/prep.json` holds, plus Glass Snake, Giant Scorpion and
    Giant Mosquitoes, which environments' explicit Beasts lists use). The rosters are explicit in
    `BEAST_TIER_ROSTERS`; a test cross-checks them against `data/prep.json`.
    Explicit lists such as `Beasts (Bear, Dire Wolf)` are unchanged.
  - **Derived, never persisted.** Recommendations are recomputed from the
    active Prep's `environmentIds`; nothing is stored and the Prep schema is
    unchanged.
  - **Bulk add ignores the picker filters.** `★ +N` counts and adds every
    supported recommendation the Prep lacks, regardless of the picker's
    search/Tier/Type filters, which stay as they were. The picker itself
    never force-shows a recommendation the filters hide. With nothing
    supported to recommend the button is absent; with everything already
    selected it reads `★ ✓` and is inert (`aria-disabled`, still focusable).
- **Explicitly excluded:** automatic selection/removal, custom adversaries,
  fuzzy matching, recommendations from Russian text, stored weights, a
  Recommended-only filter, stars in the central selected list or on
  environment cards, and any change to the Prep persistence schema.

---

## PD-009: Atlas of Adventure environments scale between Tier 1 and 2 by their own rule

- **Status:** Active
- **Date:** 2026-10-01
- **Decision:** An environment whose `source` is `"Atlas of Adventure"`,
  read through the detail card's "view as tier" pills at the *other* of
  Tier 1/Tier 2, uses the book's own "Scaling" rule instead of the Core
  Rulebook tier table: difficulty (and every in-text check DC) moves by a
  flat 3 — up to Tier 2, down to Tier 1 — and a damage roll of exactly one
  die becomes two dice (up) or exactly two dice become one (down), keeping
  the die size and the `+N` modifier.
- **Implications:**
  - The rule is keyed on `env.source` and applies to that one tier pair
    only. Every other environment, and every other tier pair of an Atlas
    environment (Tier 1↔3, 2↔3, anything involving Tier 4), keeps the
    original table-based scaling. The environment's own tier is never
    rewritten.
  - A damage roll that doesn't fit the one-die/two-dice shape (Raging
    Fire's 2d10+2 going up, Wretched Mire's 1d10 going down) is not covered
    by the book's rule and falls back to the original table scaling for
    that roll.
  - No clamping to 10–20 on the Atlas rule (the table path clamps; the
    book's rule is a plain ±3).
  - Code: `retierFor()`, `retierValue()`, `retierDamage()` in `js/app.js`.
- **Explicitly excluded:** changing how any non-Atlas environment scales,
  and a per-environment override field in the data.

## PD-010: Prep sessions are shared as serverless snapshot links

- **Decision:** "Copy session link" (Prep actions menu) puts a
  `?prep=<payload>#/prep` URL on the clipboard. The payload is a compact
  JSON snapshot — title, Session Notes, and the environment/adversary/item
  id lists — as UTF-8, unpadded URL-safe Base64 (`js/prep-share-utils.js`,
  `PrepShareUtils`). No backend, shortener or account.
- **Import is always a confirmed copy:** opening a link never overwrites
  anything; a confirmation dialog (Cancel focused) appends a *new* prep with
  a fresh id and timestamps and makes it active. The `prep` parameter is
  stripped with `replaceState` on every outcome, so a refresh can't import
  twice. Duplicate titles are fine; sessions are never merged.
- **Never in the payload:** local prep id, timestamps, `activeSessionId`,
  other sessions, search/filter state, display mode, UI language, Battle
  Points state (character count is a global preference; style/adjustments
  are transient).
- **Unknown ids are dropped, not fatal:** ids missing from the loaded
  catalogues (and environments beyond the cap of three) are omitted with a
  warning toast; the rest imports. A malformed/oversized/unsupported payload
  changes nothing and shows one generic "invalid or damaged" toast.
- **No silent truncation on export:** a link longer than
  `PrepShareUtils.MAX_URL_LENGTH` is refused with an explanation.
- Code: `copyPrepShareLink()`, `handleSharedPrepLink()`,
  `openSharedPrepDialog()` in `js/app.js`; read only after the catalogues
  load (`init()` and `retryPrepCatalog()`).

## PD-011: The soundboard is a global, icon-only, one-shot effects panel

- **Decision:** one soundboard, reachable from the header on every route,
  with fourteen bundled effects. It plays *effects only*, over whatever music
  the GM runs elsewhere — no music, uploads, playlists, looping, ordering,
  per-session sound sets, hotkeys or output-device handling.
- **Icon-only:** a sound button shows an icon and nothing else — no caption,
  filename or tooltip, in the panel or in settings mode. Names exist only as
  localized `aria-label`s. Do not add visible names without a new decision.
- **Sorted by meaning (2026-12-10):** the grid is four wide and each row is one
  group — fire and blasts, creatures, signals and doors. The order is the
  manifest order; a new sound joins its group rather than the end. Amended
  2026-12-18: the creaking door (13th) joins the door knock, so footsteps moved
  to an incomplete fourth row. Amended 2026-12-20: the fourth row is `something
  approaching` — footsteps and the portal hum (14th: 3 s of pure sub-bass, 44–82 Hz,
  ONE swell — about 1 s in, then dying away — for a Fear countdown that opens portals; cut
  from a 27.5 s Pixabay recording whose close low tones beat about twice a second, so the
  beating is flattened by an envelope follower before the swell is laid on: one pulse,
  never five. Deliberately near-silent on laptop speakers). No visible
  headings or dividers: grouping is by position only, so icons stay caption-free.
- **Every sound is a one-shot,** including `footsteps-in-a-tunnel-loop` and
  `big-fire-burning`: a filename never implies looping.
- **One instance per sound:** replaying a sound restarts it; different sounds
  overlap. A sound that is still loading refuses the click — a click is never
  queued, so nothing fires late.
- **Levels are global preferences** (master 35%, each sound 100%, max unity),
  not part of a Prep session, and playback never resumes after a reload.
- Mechanics: [docs/architecture.md](architecture.md) "Global soundboard".

## PD-012: Prep's selected cards keep a manual order — the arrays are the order

- **Status:** Active
- **Date:** 2026-10-02
- **Decision:** The GM can drag the selected Environments, Adversaries and
  Items into any order, and drag an unselected catalog entry straight to a
  position. `prep.environmentIds` / `adversaryIds` / `itemIds` are the
  canonical display order and are rendered without sorting; the catalogs
  keep their automatic sort. There is no separate order field.
- **Everywhere the session is read, the order is the same:** the central
  panel, autosave/reload, session switch and duplicate, Copy session link,
  Copy session summary and the FreshCutGrass export. Existing saved sessions
  keep their stored (selection) order, which now shows as-is rather than
  Tier-sorted.
- **Desktop pointers only.** Whole-card drag with a fine pointer; no grip or
  handle of any kind (the grab cursor is the cue). Keyboard: Alt+↑/↓ (one step) and
  Alt+Shift+↑/↓ (start/end — not Home/End, which MacBooks lack). Touch and
  phone reordering are out of scope.
- **Explicitly excluded:** Reset order / restore default order / automatic
  re-sort, undo, drag-to-delete (dragging outside is *cancel*), visible
  Move earlier/later menus, a `+` placeholder that occupies a grid cell
  (layout must not jump), a new schema, a server.
- **Constraints preserved:** same-section drops only, no duplicates, the
  three-environment cap (cards already selected stay reorderable at 3/3),
  checkbox selection and the × remove are unchanged.
- Code: `js/prep-reorder-utils.js`, `js/prep-reorder-ui.js`,
  `commitPrepOrder()`/`initPrepReorder()` in `js/app.js`; see
  [architecture.md](architecture.md) "Prep manual ordering".

## PD-013: One item meta line everywhere — "#roll · Kind · Source"
- **Date:** 2026-10-02
- **Decision:** Wherever Prep shows an item's roll number, kind and source
  together, they appear in this one order: `#19 · Consumable · Core`. The
  picker row's second line, the gallery tile's tooltip and the selected item
  card all use it, built by `PrepUtils.formatItemMeta()` via `itemMetaText()`
  in `js/app.js`.
- **Why roll-first:** an ellipsis truncates from the end. The roll is the
  shortest field and the one the dice-roll filter matches on, so it must
  survive narrow rows and longer RU strings; Source ("Hope & Fear") is the
  longest and least useful when picking, so it is the one allowed to lose.
- **How to apply:** a new surface that shows these facts calls
  `itemMetaText()` — never a second inline template.

## PD-014: FreshCutGrass links exist only for adversaries FreshCutGrass supports
- **Date:** 2026-10-05
- **Decision:** An adversary is linked to, or exported to, FreshCutGrass only
  if it is in the supported dataset: the English names of the adversary
  catalogue `data/prep.json` (official adversaries, spelled as FreshCutGrass
  spells them). Anything absent is unsupported — fail closed, never "probably
  supported". The decision is never inferred from source, book, tier or
  homebrew status, and never from a localized label; RU/EN do not change it.
- **Why:** FreshCutGrass opens an effectively empty encounter for a name it
  does not know, so a link for it looks broken.
- **Behaviour:** an unsupported adversary renders as plain text — no `<a>`, no
  icon, not greyed out (the adversary is valid; only the integration is
  missing). The environment overlay's "Open Encounter" exports the supported
  subset; when that is a strict subset it shows a small count badge and a
  tooltip naming what is left out (long lists are cut with "and N more");
  with no supported adversary the action and the "Adversary names open a
  prepared encounter" hint are absent (the hint shows only when at least one
  encounter link is rendered). All-supported and
  no-adversary environments are unchanged. Group links ("Beasts", a family)
  export their supported members and are plain text when none remain.
- **How to apply:** ask `FreshCutGrassUtils.isFreshCutGrassSupported()` and
  build URLs only through `buildFreshCutGrassEncounterUrl()` in `js/app.js`
  (which gates through `buildSupportedEncounterUrl()`); never add a second
  allowlist or an `if (source === …)` check. Supported names are sent under
  the catalogue spelling. Making an adversary linkable means adding it to
  `data/prep.json`.

## PD-015: Journey 2 is a separate experimental route on the original Valloren map
- **Status:** Historical in its route and "experimental" framing — superseded by PD-029 (the editor became the canonical `#/journey`; `#/journey2` is only a legacy redirect). The geometry, immutable-marker and legacy-isolation rules below still stand.
- **Date:** 2026-10-06
- **Decision:** `#/journey2` is a GM-only map workspace built on the
  *original* Journey to Horizon artwork (two native panels assembled into one
  world raster), with one measured hex grid and an immutable catalogue of the
  fixed original markers. `#/journey` and its saved data are untouched;
  there is no migration and no navigation entry yet. Stage 0 delivered only
  geometry, a read-only diagnostic surface and a print proof. (Phase 1 added
  the editor, inventory and its own storage — see PD-016; the immutability
  and legacy-isolation rules here are unchanged.)
- **Immutable by design:** marker positions/artwork live in
  `data/journey2/map-anchors.json` (template), never in campaign state; there
  is no create/move/delete/re-icon control. Marrogate and Horizon are *named
  destinations* with lettering in the artwork (no duplicate text, no sanctuary
  mechanics). The other 56 repeated glyphs are catalogued as kind
  "sanctuary" — the source artwork does not name them, so this follows the
  handoff's convention and is flagged for owner confirmation.
- **Valid cells:** a cell is valid iff its centre lies inside the printed
  frame interior; water and old coastlines never invalidate a cell, and the
  title/compass/legend areas stay valid but are protected from overlays.
- **Gate:** `readyForInteractivePlacement` may be true only when the four
  verification slots (assets, geometry, browser, print proof) all pass; the
  view shows "Unverified" otherwise and never substitutes guessed geometry.
- **Where:** [architecture.md](architecture.md) "Journey 2 diagnostic view"; the Stage 0 evidence folder was removed (recoverable from git history before `b8b386f`).

## PD-016: Journey 2 Phase 1 — a batch/tile map editor with its own storage
- **Status:** Active as the editor's foundation (route since renamed by PD-029). Note, not a new decision: the "full GM JSON backup" below is still the document format, but the toolbar Backup menu has since been removed — see [docs/architecture.md](architecture.md) "Journey 2 map editor" → Backup for where export and import are reachable today.
- **Date:** 2026-10-06
- **Decision:** `#/journey2` becomes a usable GM tile editor: generate a
  *batch* (one card per generated region, not per hex), place it one hex at a
  time or all remaining hexes in one drag, move individual tiles, return a
  tile to stock, Undo/Redo, local saving, full GM JSON backup. The map owns
  its data: a batch is copied by value from the generator, so editing or
  deleting a legacy `#/journey` entry never changes a Journey 2 batch.
- **Batches, not merged regions:** two forests are two batches even with equal
  habitat and terrain. A batch is placed in any order; Phase A (PD-017) later
  made every batch one connected shape (the d12 limit is the rolled quantity).
- **Quantity (superseded by PD-017 — the quantity is now always the rolled d12):** any positive integer up to 1000 (about a fifth of the map's
  ~4,670 placeable cells; it must stay placeable by one "All N" drop). Zero,
  negative, fractional and non-numeric input, and anything over the limit, is
  *rejected with an inline error — never clamped*. Leaving the field empty
  rolls the legacy d12. A chosen habitat/terrain/quantity is recorded as
  `manual`; no die result is fabricated for it.
- **"All N" means the unplaced stock**, as one atomic, all-or-nothing
  transaction with one Undo entry. The footprint is a random connected
  shape of exactly N cells (PD-032), frozen for the drag; one occupied,
  outside or decorative cell rejects the whole drop (no truncation, no
  nearest-free fill, no overwrite). Moving an already placed batch as a unit
  is deliberately out of scope.
- **Placement policy:** water/coast cells are usable; a cell holding a printed sanctuary or destination (Horizon/Marrogate) icon is refused for new placement/moves (`checkCells`, reason `sanctuary`; saved tiles already there still load); terrain is refused
  on cells overlapping the title, compass or scale/credit furniture (the cells
  stay valid template cells). One policy serves preview, commit, load and
  import. Fixed markers and labels are protected in the *renderer* — a glyph
  that cannot fit without covering one is withheld, never drawn over it.
- **Preparation is not discovery.** Generating, placing, moving and returning
  tiles never touch any discovered-cell state (there is none yet).
- **History:** Undo/Redo covers batch creation, placement, "All N", move,
  return and notes edits (grouped per commit, not per keystroke); it is in
  memory, bounded (100), survives re-renders but not route changes/reload.
  Importing a backup clears it. The map data always persists.
- **Backup/import:** the export is the versioned document, no assets. Import
  validates everything before replacing anything, rejects unknown schema or
  template versions and unknown fields as a whole, asks for confirmation before
  replacing a non-empty map, and keeps the replaced map as a recovery copy
  (plus a download offer). A corrupt saved map is never autosaved over.
- **Click-to-place** (arm a stock handle, click a cell; Esc exits) exists as a
  supplement to, never a replacement for, the two drag targets.
- **Where:** [architecture.md](architecture.md) "Journey 2 map editor"; the Stage 1 evidence folder was removed (recoverable from git history before `b8b386f`).

## PD-017: Journey 2 Phase A — random, immutable, connected regions
- **Date:** 2026-10-06
- **Decision:** supersedes the manual-input parts of PD-016. Journey 2 has one
  generator action: every value (habitat, size, terrain, encounter, rumor) is
  rolled; there is no habitat picker, hex-count field or terrain override, and
  the rolled d12 is the region's quantity. A generated region is immutable
  (no reroll, no editing) except its GM notes, and can be deleted whole (with
  all its placed tiles, confirmed, one Undo entry). Raw dice results are never
  shown, only the generated result.
- **Connected regions:** all placed tiles of a region form one edge-connected
  shape (enforced in the model for place, move and return). Different regions
  may touch. This replaces PD-016's "a batch may be disconnected".
- **Enclosed empty hexes are a warning, not a rule:** a toast after the edit
  and a persistent badge on the card; the GM may keep the shape.
- **UI:** the sidebar is an animated overlay with a 44px rail (explicit toggle
  only, persisted separately from the document, never refits the map); one
  compact card is expanded at a time; zoom uses fixed steps including exactly
  100%. Fog of war, sanctuaries, player preview and printing are later phases;
  `#/journey` is not replaced yet.
- **Where:** [architecture.md](architecture.md) "Journey 2 map editor".

## PD-018: Journey 2 Phase B — the map is the inspection surface (Region Inspector)
- **Date:** 2026-10-06
- **Decision:** the sidebar is for **generating, placing, deleting and opening
  the inspector**; reading a region is done in one **Region Inspector**, a
  large floating panel over the map. Clicking any placed hex opens it, and
  every card has an **Inspect region** button (also for an unplaced region,
  also while the card is collapsed). Cards no longer carry Encounter / Rumor /
  Notes tabs. (GM notes were later removed — PD-019.)
- **Generated details are region-level:** Habitat, Terrain, Encounter and Rumor
  belong to the region, never to a hex. Clicking any hex of region #6
  shows the same panel; the clicked hex is only the visual anchor and the
  selected tile. Nothing is copied into tile records.
- **Independent state:** the card expanded for placement (`activeBatchId`) and
  the inspected region (`inspector`) are separate. A map click never expands,
  collapses, opens or scrolls the sidebar; the inspected card only gets a
  subtle `is-inspected` look. The inspector is transient view state — never
  persisted (not in `dhcodex_journey2_ui`), never in the document, backups or
  Undo history; Undo of a region's creation or a deletion closes it and Redo /
  Undo-of-delete never reopens it; import and route exit clear it.
- **Read-only:** no dice, reroll, Keep/Discard or value editing. (There used to
  be one editable field, GM notes; PD-019 removed it, so the inspector is now
  purely read-only apart from Return to stock.)
- **Priority:** open dialog > active drag or pan > armed Place > (future map
  tools, e.g. fog) > neutral inspection. Escape: menu, then drag/armed
  placement, then the inspector. The inspector and the Diagnostics drawer are
  mutually exclusive.
- **Camera rule:** opening or closing any transient UI (inspector, sidebar,
  Diagnostics drawer) never changes pan or zoom; only an explicit Fit does.
  The Inspect button never toggles: same region keeps it open, another region
  replaces it, closing is explicit (Close, Escape, empty-map click). Hexes
  covered by the panel are not click-through.
- **Still GM-only and out of scope:** fog of war, player-facing output,
  printing, sanctuaries, region reroll and editing are later phases.
- **Where:** [architecture.md](architecture.md) "Region Inspector (Phase B)".

## PD-019: Journey 2 — no GM notes, tile info inside the inspector, environments on the card
- **Date:** 2026-10-06
- **Decision (GM notes removed):** the Region Inspector no longer has a GM notes
  field, the card no longer shows a notes dot, and there is no pending-notes
  pipeline (`notesDirty`/`flushNotes`) any more. The **document keeps** the
  `notes` field and the `setNotes` command: removing them would make every
  already-saved map or backup that carries notes fail validation (and a map that
  fails validation is never autosaved over). Old notes therefore survive in
  saves and exports but are no longer shown or editable.
- **Decision (one panel for a hex):** the separate bottom "selected tile" bar is
  gone. Its content lives in the inspector's footer — "Hex q,r" and **Return to
  stock** — shown only while the inspector is anchored on a placed hex (opened
  by clicking one) and hidden when it was opened from a card's Inspect button.
  The bar's Deselect button went with it (the inspector's Close is the same
  action). A hex dragged to a new cell stays selected only while the inspector
  is anchored on it; otherwise nothing is selected afterwards (Undo remains).
- **Decision (environments on the card — superseded by PD-020, they now live in the
  Region Inspector):** an *expanded* region card had an **Environments (N)** disclosure listing every catalog environment whose
  `biomes` contains the region's biome, sorted by tier then name. Each row is a
  plain link to that environment's overlay on `#/journey2/env/<id>` (the same
  route-driven overlay as everywhere else), so the map and the open card are
  untouched. Matching is exact: `universal` and `settlement` environments are
  *not* mixed into a terrain's list. An overtaken region has no biome and shows
  no dropdown.
- **Where:** [architecture.md](architecture.md) "Region Inspector (Phase B)" and
  "Journey 2 map editor".

## PD-020: Journey 2 Phase C — Fog of War and Player Preview
- **Date:** 2026-10-06
- **Decision (fog is cell data):** what the players have explored is a set of **map cells**
  (`doc.playerVisibility.revealedCells`), not a property of regions or tiles. Every cell is
  **hidden by default** (`[]`); nothing is revealed automatically — not Marrogate, not the
  neighbours of a region, not a whole region at once (a "reveal region" action is out of scope).
  Generating, placing, moving, returning and deleting regions never change fog; content moved into
  a revealed cell becomes visible, into a hidden cell becomes hidden; hiding a cell deletes nothing.
  Only placeable cells (inside the frame, not title/compass/scale furniture) can be revealed.
- **Decision (the base map is never fogged away):** the original Old Valloren raster, its printed
  MARROGATE and HORIZON labels and every sanctuary icon embedded in it stay visible in every view.
  The fog hides only *generated New Valloren content* (Habitat glyphs, Terrain dots, Shadowblight
  marks, overtaken marks, and later points of interest and other cell-bound overlays). The veil is
  masked around the icon/label protection rectangles; the raster is not modified. Sanctuary
  generation, sanctuary names and their visibility remain a future, independent state.
- **Decision (GM vs players, one document):** the GM view always shows all generated content; a
  subtle hatched veil only marks
  unexplored cells (Player Preview only since PD-036; the GM view never draws it). **Player Preview** renders the *same* document through the pure player
  projection (`js/journey2-projection.js`): content in hidden cells is not produced at all (a data
  rule, not CSS), and Encounter, Rumor, notes, suggested environments, region ids, coordinates,
  warnings, selection and diagnostics are never in it. A region spanning revealed and hidden cells
  shows only its revealed hexes.
- **Decision (tools):** Reveal and Hide are map tools that paint by click or drag (one hex wide);
  one pointer stroke is **one Undo/Redo entry** and one autosave; Space (or the middle button) pans
  while a tool is active; a tool outranks the Region Inspector and tile selection but not armed
  placement, a drag/pan or Player Preview. The active tool, the preview, the hover cell and the stroke
  are transient (never in the document, history, backup or storage); no fog preference is stored.
  Fog edits are campaign data: autosaved, exported/imported, validated and undoable.
- **Decision (print):** printing is not part of this phase, but Player Preview is the print
  renderer's first customer: the future print phase draws `buildPlayerProjection(doc)` (via the
  shared `overlayMarkup` routine; the fog has no cut-outs since PD-024) into the two original A4 map halves — never a
  clipped screen, CSS-hidden GM markup or a cloned interactive DOM.
- **Decision (cleanup in the same phase):** suggested environments moved from the sidebar card
  (where a long list swamped it) into a read-only, collapsed-by-default section of the Region
  Inspector, after Rumor, with the same data and order. **GM notes stay removed** (PD-019 was
  reaffirmed when this phase was specified: the brief's "restore GM Notes if omitted" was answered
  "keep them removed"); the document still carries `notes`. The inspector footer no longer shows the
  raw "Hex q,r" — coordinates are Diagnostics-only; Return to stock stays.
- **Out of scope (unchanged):** printing/PDF/A4 splitting, sanctuary generation and names, visited
  sanctuary state, Soul Echo, points-of-interest creation, automatic or region-wide reveal, brushes
  larger than one hex, live player view or accounts, replacing `#/journey`, mobile redesign.
- **Where:** [architecture.md](architecture.md) "Fog of War and Player Preview (Phase C, PD-020)".

## PD-021: Journey 2 — a connected prepared map and a derived region perimeter
- **Status:** Active — the adjacency, move/return and override decisions below are superseded by PD-024 (global component count, confirmation dialog); the perimeter and player decisions stand
- **Date:** 2026-10-06
- **Decision (adjacency):** a Journey 2 map is one prepared area, not scattered islands. The first
  region may begin in any valid empty cell. Every later region's **first placed tile(s)** must share a
  **full hex edge** with a tile of *another* region; one touching tile is enough (a *Place all* footprint
  must be internally connected, free of occupied/prohibited cells and touch the map at least once). The
  remaining tiles only have to stay connected to their own region (Phase A rule). On the flat-top hex
  grid contact at a corner alone cannot occur (cells meeting at a corner already share an edge); a cell
  two steps away is simply rejected. The rule applies when a region has **no tile placed yet** — once it
  is on the map, more tiles only need to join it.
- **Decision (moves and returns):** an ordinary **move** or **return to stock** must not split a region
  internally (unchanged) and must not leave a region that was attached to the prepared map entirely
  detached — neither the edited region nor a neighbour that leaned on the moved tile. A region that was
  never attached (the first region, a separate area, an old save) stays freely editable. Returning the
  last tile of a region is allowed whenever it does not strand another region. **Delete region** is an
  explicit destructive action and is not restricted. Undo/Redo restore snapshots and never re-check.
- **Decision (override):** isolated preparation is allowed only through the explicit **Start separate
  area** toggle on an unplaced region's card — a transient, one-shot choice (`separate: true` on that
  one `place` command; never stored in the document, history, backup or `localStorage`; it turns itself
  off after the placement). Its absence means "must touch". Loading or importing a document does **not**
  re-validate adjacency: separate areas and older saves load as they are.
- **Decision (feedback):** the preview, the tooltip, the rejection hint and the model all use the same
  check (`Model.checkPlacement` → `attachmentCheck`); the messages are localized
  (`journey2_reason_not_adjacent`, `…_detaches_region`, `…_detaches_other`).
- **Decision (perimeter):** every placed region is outlined by a thick near-black cartographic line,
  drawn in a dedicated pointer-transparent SVG layer between the tiles and the fog (selection gold and
  the placement preview stay above it). It is **derived** on every render from the tiles
  (`Model.regionBoundarySegments`, chained by `Geo.chainEdgeSegments`) and is never stored in the
  document, backup, history or UI storage: same-region neighbours draw no edge, an empty neighbour or the
  map edge draws an outer edge, a different region draws one shared divider; a split legacy region is
  outlined per component, an enclosed hole gets an inner outline (the hole warning stays), an unplaced
  region draws nothing.
- **Decision (players):** the perimeter is generated New Valloren content. In Player Preview (and the
  future print output) it comes from the player projection, which emits an edge only when the tile's cell
  *and* the cell on the other side are both revealed (a neighbour the fog never covers — off-map or
  title/compass/scale furniture — needs only the tile). A line therefore never ends falsely against fog and
  never reveals the shape of a hidden region; the GM view always shows the complete perimeter.
- **Explicitly excluded:** storing perimeter geometry or a "separate area" flag, a thick border on every
  tile, and restricting delete/import/Undo by adjacency.
- **Where:** [architecture.md](architecture.md) "Connected placement and region perimeter (PD-021)".

## PD-022: Journey 2 — Soul Echoes are GM-only, placed by one button
- **Status:** Active. **Amended by PD-052 (implemented):** a *collected* Echo — and only that, only on a revealed sanctuary cell — becomes visible to players; an Available Echo stays secret.
- **Date:** 2026-10-07
- **Context:** the *Journey to Horizon* campaign frame says the GM chooses nine sanctuaries before the first
  session to hold a Soul Echo: far enough apart that the PCs cross all of Valloren, not predictable (no
  coastline line, not "every third sanctuary"), and spread **evenly from west to east** so the first Echoes
  come early and the last lies near Horizon. Randomness is inspiration, not edict.
- **Decision (what it is):** `doc.soulEchoes = { anchorIds: ["mk-012", …] }` — **at most nine** distinct
  `kind: "sanctuary"` anchor stable ids (never HORIZON/MARROGATE), canonical string order. It is **GM campaign
  data**: autosaved, in the full JSON backup, validated on load/import and undoable, like Fog of War. The
  hard limit of nine is enforced by the model (validator and command), not just the UI.
- **Decision (how it is placed):** there is **no manual click-to-place**. One toolbar button, **Soul Echoes**,
  rolls the book's rule once (`Model.planSoulEchoes`: the 56 sanctuaries are split into nine equal-count
  west-to-east bands and one is drawn from each, with bounded retries until the picks are far apart, not
  confined to one latitude and not collinear) and commits those exact ids as **one** `setSoulEchoes` command
  — one Undo entry, and Redo never re-rolls. When Echoes already exist the button asks before replacing them
  (Cancel focused). **Remove Echoes** clears them all (confirmed, undoable, disabled when there are none).
- **Decision (look):** *(the marker's drawing is superseded by PD-071 — placement and layer below still hold)* a small blue floating diamond with a pale core, drawn
  **right above the printed sanctuary icon** (centred on the icon, just over its top edge; deliberately **not**
  tied to a hex) so the icon stays visible, in a dedicated pointer-transparent SVG layer above the fog and
  below selection; the bobbing and the pulsing glow are CSS and are disabled under
  `prefers-reduced-motion`.
- **Decision (players):** Echoes are a secret. The layer is **emptied** (not CSS-hidden) in Player Preview, the
  toolbar group is hidden there, and `buildPlayerProjection` has no field for them — so neither Player Preview
  nor a future player print can show them. The future print renderer must keep using the projection only.
- **Decision (schema):** the field is **optional with a default** (missing = none), so `schemaVersion` stays 1
  and every existing save/backup loads unchanged — the same approach as `playerVisibility` (PD-020), chosen
  deliberately instead of the "bump on schema change" default because nothing existing is reinterpreted.
  Consequence: a backup *with* Echoes is rejected by an older build as an unknown field (never silently dropped).
- **Explicitly excluded:** manual placing/moving of single Echoes, a "collected/found" state, Echo names or
  effects, showing Echoes to players, and any sanctuary state other than "holds an Echo" (generated
  settlement data is the separate, GM-only PD-023).
- **Where:** [architecture.md](architecture.md) "Soul Echoes (PD-022)".

## PD-023: Journey 2 — generated sanctuaries are GM-only, made by one button, opened by clicking the icon
- **Status:** Active
- **Date:** 2026-10-07
- **Context:** `#/journey` already rolls the book's "Creating Sanctuaries" tables (trade & exports d20, quirk
  d12, crisis d10, drive d10, political system d8, size d6, population d4, plus a name from two d100 elements).
  The GM wants the same generator on the Journey 2 map, attached to the 56 printed sanctuary icons.
- **Decision (what it is):** `doc.sanctuaries = { entries: [{ anchorId, name, trade, quirk, crisis, drive,
  politics: { rolls }, size, population }] }` — at most **one entry per printed sanctuary** (`kind: "sanctuary"`
  anchor stable id, never HORIZON/MARROGATE), sorted by id. It stores the **numbers that came up**, not the table
  sentences, so a save reads back in either language; the only free text is the generated `name`. It is **GM
  campaign data**: autosaved, in the full JSON backup, validated on load/import and undoable.
- **Decision (how it is made):** one toolbar button, **Generate 56 sanctuaries** (the count is the map's own),
  rolls a settlement for every sanctuary through the **same** rolls as `#/journey` (`journey2Generator
  .rollSanctuary()` over `rollSanctuary()`), re-rolling a name another sanctuary already took a few times
  (`Model.planSanctuaries`), and commits those exact entries as **one** `setSanctuaries` command — one Undo entry,
  Redo never re-rolls. When sanctuaries already exist the button asks before replacing all of them (Cancel
  focused). There is no per-sanctuary "generate", no manual editing of rolls and no number the GM chooses.
- **Decision (the overlay):** clicking a generated sanctuary icon opens a screen-space overlay (not the
  `#/journey` card design) with the name and the seven tables as *label → result* rows (short neighbours share a line: **drive | political system** and **size | population**; the rest are full-width, in the book's order), and these
  actions: **×** closes it; one player-facing button beside the name (PD-027; plus the Soul Echo strip under the header, PD-030, only for an Echo sanctuary); **Delete sanctuary** (confirmed, undoable) removes that entry — the printed icon
  always stays; **Reroll sanctuary** re-throws the name and all seven tables at once (`setSanctuary`, undoable,
  no confirm). A generated icon is marked by a ring so the GM can see which ones are clickable; it outranks the
  hex under it. The overlay never shares the map with the Region Inspector or the diagnostics drawer. Keyboard:
  `S` / `Shift+S` step through the generated sanctuaries west to east.
- **Decision (players):** sanctuaries are GM prep. The ring layer is **emptied** (not CSS-hidden) in Player
  Preview, the toolbar group is hidden there, the overlay cannot open, and `buildPlayerProjection` has no field
  for them — so neither Player Preview nor the printed player map can show one.
- **Decision (schema):** optional with a default (missing = none), so `schemaVersion` stays 1 — the same approach
  as PD-020/PD-022. A backup *with* sanctuaries is rejected by an older build as an unknown field.
- **Decision (Russian):** wording is the official one on daggerheart.ru/frame/journey-to-horizon — all table rows
  match `data/journey.json`; the *Drive* row label is «Движущая сила» (it was «Стремление» before this check).
- **Explicitly excluded:** editing or pinning a single roll, a number of sanctuaries to generate, notes on a
  sanctuary, sanctuaries on hexes without a printed icon, showing sanctuaries to players or in print.
- **Where:** [architecture.md](architecture.md) "Sanctuaries (PD-023)".

## PD-024: Journey 2 Phase D — a continuous prepared map and dynamic region boundaries
- **Status:** Active
- **Date:** 2026-10-06
- **Decision (two kinds of connectivity):** *region connectivity* (all placed tiles of one batch form one
  edge-connected component — Phase A, unchanged) and *prepared-map connectivity* (the placed tiles of ALL
  batches form edge-connected "prepared areas") are independent rules; every command must satisfy both.
  Adjacency always means a full shared hex edge.
- **Decision (continuous placement):** the first placed region may start in any valid empty cell. Every later
  region's first tile / footprint must share a full edge with ANY placed tile (not only the latest region);
  one touching tile is enough. Otherwise the placement is rejected with the specific reason
  `detached-prepared-map` — never the generic `blocked` / `disconnected-region`.
- **Decision (non-worsening):** an ordinary place, move or return may not increase the number of prepared
  areas beyond `max(1, before)`. A move or return that would cut the map is rejected with
  `would-split-prepared-map` (a split of the region itself stays `disconnected-region`). An already
  disconnected (legacy or intentionally separated) map stays editable: an edit may keep or reduce the count,
  never increase it. There is no override for moves and returns.
- **Decision (Start separate area):** the only way to prepare a distant area is an explicit confirmation. It is
  offered only for a batch with nothing placed, an otherwise valid and internally connected candidate whose
  only failed rule is `detached-prepared-map`. Releasing/clicking such a candidate (the preview shows an amber
  dashed outline, a broken-link marker and a hint — not colour alone) opens a dialog (*Start a separate
  area?* — Cancel / Start separate area). Confirming commits **exactly the attempted candidate** (no reroll,
  no re-anchored Place-all footprint) with the transient command flag `allowDetached`, which may add exactly
  one prepared area. The flag is never stored (no `isSeparateArea` on a batch or the document, nothing in the
  backup); it is one Undo entry and Redo never reopens the dialog. This replaces PD-021's per-card toggle.
- **Decision (delete):** deleting a region stays an explicit destructive action even when it is a bridge; if it
  would raise the number of areas the existing confirmation adds "Deleting this region will also split the
  prepared map into N separate areas." One Undo entry restores region, tiles and topology.
- **Decision (boundaries):** every placed region has a permanent, dark, thick cartographic boundary
  (about 2.8x the hex outline), always derived from the current tile coordinates and never persisted.
  Same-batch shared edges stay thin and internal; an empty or off-map neighbour draws an outer edge; two
  different batches share exactly one divider; concave shapes, enclosed holes and legacy split regions follow
  their real outlines. It is recomputed after every committed document change (place, move, return, delete,
  Undo/Redo, import, reset, load) without a history entry. GM mode shows the complete boundary above the
  subtle fog state; selection gold stays above it; it never takes pointer events or focus and is aria-hidden.
- **Decision (players):** boundaries are generated New Valloren content and follow visibility: the player
  projection emits an edge only between revealed cells (a never-fogged neighbour needs only the tile), so a
  hidden neighbour never produces a false ending line and a hidden region's shape cannot be inferred. Fog
  painting changes only visibility, never topology or the GM boundary. The future print renderer reuses the
  projected segments.
- **Decision (fog and the base map):** Player Preview fog is translucent and passes over the whole base-map image,
  including the printed MARROGATE / HORIZON labels and the fixed sanctuary icons; the large rectangular
  cut-outs are removed (they read as stickers). The original base-map asset is never modified, and the labels
  and icons stay readable under the fog.
- **Explicitly excluded:** sanctuary generation or naming, printing, GM Notes (still out of scope), region reroll,
  storing boundaries / component counts / the override flag, and rejecting an imported map for having several
  prepared areas.
- **Where:** [architecture.md](architecture.md) "Prepared-map connectivity and region boundaries (PD-021, PD-024)".

## PD-025: Journey 2 — one optional Environment per placed hex (GM-only)
- **Status:** Active (manual assignment and Detach are superseded by PD-033: the Environment is now dealt at placement and the Inspector only offers Change)
- **Date:** 2026-10-07
- **Decision (region data vs tile data):** the generated batch still owns Habitat, Terrain, size, Encounter,
  Rumor and the perimeter. A *placed tile* may additionally own **zero or one** catalog Environment. Nothing
  else is assigned: no second Environment, no stock tile, no sanctuary anchor, no Soul Echo, no free text, no
  GM Notes (still out of scope, PD-019).
- **Decision (stored by id only):** the tile gains an optional `environmentId` (a stable catalog id: lowercase
  kebab-case, at most 64 characters, never empty). A missing key means "none"; `null`, names, Tier, biome and
  URLs are never stored, so old documents load unchanged and RU/EN switching never rewrites the document. An
  id the catalog no longer knows (or that no longer matches the habitat) is **kept** and shown as
  *Environment unavailable* with *Stored id: …*; it can be changed or detached, never silently cleared.
- **Decision (follows the tile):** the id belongs to the tile object, not the coordinate. Moving a tile keeps
  it; returning a tile to stock or deleting its region removes it; Undo restores it exactly; a stock tile placed
  again starts clean. The fog is cell-based and independent: assigning, moving or detaching never reveals or
  hides anything, and fog commands never touch the id.
- **Decision (one command):** `setTileEnvironment { tileId, environmentId | null }` assigns, replaces and
  detaches. Change is ONE history entry (Undo restores the previous id directly); assigning the stored id is a
  no-op (no history, no `updatedAt`, no autosave, no announcement). Catalog/biome eligibility is the view's
  check, so the model stays independent of localized content.
- **Decision (which Environments):** exactly the list the existing `environmentsForBiome` adapter (app.js)
  returns for the region's biome, in its order — no second index, no fetch of `environments.json`, no
  hand-built overlay URLs. A Shadowblighted region uses its surviving base biome; a **fully overtaken** region
  has no base biome and offers no picker ("No habitat-specific environments are available for this region") —
  never a fall-back to all / universal / settlement lists. No search and no cross-biome browsing.
- **Decision (surface):** the Region Inspector shows *Hex Environment* only when opened from a placed hex
  (source `map`), between the summary and Encounter, ; opened from a card (no hex) it shows no
  environment section (the generic Suggested Environments disclosure was removed entirely). Unassigned: *Choose Environment*;
  assigned: Tier + name (a real link to the **existing** Environment Overlay) with *Change* / *Detach*; the
  picker is inline, vertically scrollable, one row per Environment (name link and a separate *Assign* button;
  the current one reads *Assigned*). Detach needs no confirmation (Undo recovers). Picker state is transient
  (never stored, never in history) and closes on any inspector change, Undo/Redo, fog tool or preview.
- **Decision (GM-only):** a small card-shaped marker sits in the upper-left of every assigned hex on the GM
  map (decorative, `aria-hidden`, no pointer events) and neutral hover shows the name in the shared tooltip.
  The player projection is a field whitelist without `environmentId`; Player Preview and the future print show
  no marker, name, id, picker or tooltip even for a revealed cell.
- **Consequences:** the backup (v1, unchanged) carries `environmentId`; `TILE_KEYS` gained it; a malformed id
  fails import like any other schema error. Out of scope: several Environments per tile, custom/random/automatic
  assignment, player-visible points of interest, encounter tracking, routes, printing.

## PD-026: Journey 2 — Biome Tint (derived, GM display preference, revealed-only for players)
- **Status:** Active
- **Date:** 2026-10-07
- **Decision (what it is):** a translucent, saturated watercolour-like fill (`fill-opacity` about 0.26–0.30, tuned per hue; raised from 0.06–0.10 on 2026-10-14 for richer colour while the map terrain still shows through) inside every placed generated
  hex, taken from the region's Habitat. It is presentation of existing data, never campaign data: nothing is stored in the document, backup,
  history or geometry, and it is recomputed on every render, so place / move / return / delete / Undo / Redo / import need no extra code.
- **Decision (palette):** one table, `js/journey2-biome-tint.js` (`PALETTE`): the eleven Habitats plus `overtaken`. The four greens (Grassland,
  Tropical, Forest, Wetland) must stay distinct in hue. No gradients, glow, colored outline or animation; the layer is `aria-hidden`,
  `pointer-events: none`, painted after the feathered glyph lift and before the hex outlines and black symbols (so it is one even colour over them; there is no separate tinted box over the glyph).
- **Decision (Shadowblight):** it never replaces the Habitat colour (a blighted Wetland is Wetland-tinted; the X mark carries the corruption).
  Only a **fully overtaken** region (no base Habitat) uses the neutral violet-grey fallback.
- **Decision (independence):** the tint comes only from Habitat. Hex Environment, Tier, Encounter, Rumor, Soul Echoes, sanctuaries and Terrain
  never affect it; fixed sanctuary icons, Marrogate, Horizon and empty Old Valloren cells are never tinted.
- **Decision (GM preference):** **Biome colors**, default ON, stored only as `showBiomeColors` in `dhcodex_journey2_ui` (a toggle beside **Fog**,
  as no secondary options menu exists in the toolbar). Toggling is a pure display change: no command, no Undo entry, no autosave, no fog,
  visibility or camera change.
- **Decision (Player Preview):** follows Fog of War. The player projection puts `tint` only on overlays of revealed cells, so hidden cells leak
  neither colour nor shape through opacity, DOM or accessibility output. The GM preference does not control the preview.
- **Decision (print):** black-and-white print omits the tint entirely — not grayscale, not desaturated, not gray fills, not hatch density.
  `Journey2Projection.buildPrintProjection(doc, ctx)` returns overlays without `tint` and takes no UI state; `{ color: true }` is reserved for a
  future colour print that may reuse the same keys. Colour printing is **not** implemented; the tint is never baked into the base map raster.
- **Decision (paper tone, 2026-10-14):** the "sepia" map paper (`--j2-paper` in `css/journey2.css`) was lightened from `#e4d3ab` to `#f1e8d2` so the stronger tint reads true on it, mostly the greens.
- **Where:** `js/journey2-biome-tint.js`, `js/journey2-projection.js`, `js/journey2-view.js` (`overlayMarkup`, `toggleBiomeColors`),
  tests in `tests/journey2-biome-tint.test.js`.

## PD-027: Journey 2 — a sanctuary's generated name can be revealed to players (manual, independent of fog)
- **Status:** Active
- **Date:** 2026-10-07
- **Decision (what players always see):** the 56 fixed sanctuary icons, the printed MARROGATE and HORIZON labels — they are part of the immutable base map.
- **Decision (what is hidden):** the generated name of a sanctuary is hidden from players by default. Only an explicit GM action reveals it
  (one button beside the name in the Sanctuary Overlay's header: **Reveal to players** / **Hide from players** — its label is the next action, the icon is an eye / crossed eye, no `aria-pressed`, no separate status text or heading; the lettered name on the map is the state cue). Visibility is never inferred from fog, nearby revealed cells,
  the party's position, Soul Echoes, generation, clicking or opening the overlay. There is no generic "visited" flag.
- **Decision (storage):** `playerVisibility.revealedSanctuaryNameAnchorIds` — a sorted, duplicate-free list of stable anchor ids, each of a
  printed sanctuary (never Marrogate/Horizon) that currently has a generated entry (cross-checked on load/import; an orphan or malformed id rejects the
  document). Missing = none, so `schemaVersion` stays 1. No names, coordinates, label geometry or UI state are stored.
- **Decision (command):** `setSanctuaryNameRevealed { anchorId, revealed }` — one Undo entry; already in that state is a pure no-op.
  Reroll (`setSanctuary`) keeps the state (a visible name becomes the new name). `deleteSanctuary` removes the id in the same command.
  `setSanctuaries` keeps ids only for anchors that still have an entry and never reveals a new one; an empty set clears all.
- **Decision (confirmations):** rerolling a visible sanctuary asks first (and rolls only after the confirmation); deleting one adds the
  line "its visible name will also disappear from the player map"; replacing all adds the count of currently visible names.
- **Decision (what players get):** the projection's `sanctuaryLabels: [{ anchorId, name }]` — exactly those two fields, only for revealed
  sanctuaries with a non-empty name, sorted. Trade, Quirk, Crisis, Drive, Politics, Size, Population, rolls, Soul Echoes and GM marker state
  never enter it. A revealed name appears even while its surrounding cells are under fog. Soul Echoes stay entirely secret.
- **Decision (look):** ink on the map, lettered like the printed book's place names — hand-lettered capitals (`--font-map`, Architects Daughter,
  `text-transform: uppercase`), tight light halo (`paint-order: stroke fill`), no box, no glow, no tint; up to two lines;
  placed in world px by `Journey2Geometry.layoutSanctuaryLabels` (below, right, left, above; inside the map; clear of every printed icon and
  of other labels; deterministic). The same projection and layout helper serve Player Preview and the future black-and-white print.
- **Decision (GM view):** the GM map letters every revealed name exactly as Player Preview does (same list — `Journey2Projection.sanctuaryLabelsOf` —
  same layout, same lettering), so the GM sees what the players were given; a hidden name is not drawn. The visually-hidden "Known sanctuaries" list
  stays Player Preview only. A visible-name sanctuary shows no ring dot at all (the lettered name is the cue; amended 2026-10-07), and the hover
  tooltip reads "Name · Name visible/hidden to players". (Amended 2026-10-07: the first version drew names in Player Preview only.)
- **Out of scope:** auto-reveal, party token/route, a visited system, notes, name editing, other sanctuary data for players, print UI.
- **Where:** `js/journey2-model.js`, `js/journey2-projection.js`, `js/journey2-geometry.js`, `js/journey2-view.js`, `css/journey2.css`,
  tests in `tests/journey2-sanctuary-names.test.js`, browser checks in `scripts/journey2/lib/sanctuary-name-checks.js`.

## PD-028: Journey 2 — the player map prints as two A4 portrait pages, black and white, with no printed fog
- **Status:** Active, except the page layout — superseded by PD-073 (eight butt-joined A4 portrait sheets, 2026-10-20); the "two pages" and "no page count / tiling" bullets below are historical
- **Date:** 2026-10-07
- **Decision (screen fog vs print fog):** Player Preview on screen may keep its fog hatch — it helps the GM verify what is revealed. The
  physical print and the Print Preview draw **no fog at all**: no hatch, wash, grey, dark layer or translucent polygon. Fog of War is a **data
  filter** there: generated New Valloren content exists in the print only for cells in `playerVisibility.revealedCells`; an unrevealed cell is
  the untouched Old Valloren map (nothing is hidden by CSS — it is absent from the model and the DOM).
- **Decision (two pages):** the print is always exactly two A4 portrait pages — the west and the east half of the original map
  (`template.composition.panels`; each page is a 1:1 crop of the lossless world raster, never resampled, stretched or re-tiled). The camera, zoom, pan, sidebar and viewport
  are irrelevant; the pages are built from map data, not a screenshot. The user cannot pick a page count.
- **Decision (black and white):** Biome Tint is **omitted**, not converted to grey (the print model has no tint field, and takes no UI preference).
  Soul Echoes, generated-sanctuary data, per-hex Environments, Encounter/Rumor, ids, selection and every GM marker are omitted. A sanctuary name
  prints only when the GM revealed it by hand (PD-027), as `{ anchorId, name }`, laid out on the page holding its icon (clamped inside that page, never split).
  Generated symbols and Terrain dots print in black; Shadowblight X's print on every revealed hex that holds one, where it stands now (PD-072, 2026-10-19 — reversing the 2026-10-16 amendment that had removed them: on paper the X is the only mark of the corruption, the screen's living shadow never prints), and the print overlays carry the anonymous `region` number so the "Regions" switch draws one icon per region there too; region boundaries are black and use the same player-safe edge rule as Player
  Preview (no edge toward an unrevealed neighbour, so no false ending line leaks the hidden shape).
- **Decision (one renderer):** the on-screen Print Preview and the physical print are the same DOM (`.j2-print-root` → two `.j2-print-page`, each a vector SVG over the map raster);
  `@media print` only hides everything else. Entry is the "Print player map" button in Player Preview; Back returns to Player Preview (never to the GM view). The
  preview is transient: not stored, not in `dhcodex_journey2_ui`, not in history; printing or cancelling changes nothing.
- **Decision (native printing is safe, Audit 07 / O-01):** the browser's own Print command (Cmd/Ctrl+P, the Print menu) on the ordinary Journey page — GM view or screen Player Preview — prints
  **one localized instruction line** ("To print the player map, open Player Preview and select “Print player map”." / RU equivalent, `journey2_pp_native_safe`) and nothing else: no drawer, cards,
  Environments, Soul Echoes, Shadowblight, tools or fog. It is print-CSS only, scoped to `body[data-j2]` (set only while the Journey page is mounted; the Catalog, Prep and Lists never match) and
  excludes the official print (`body.j2-printpreview-mode`) and the legacy proof (`.j2-print-mode`), whose output is unchanged. The official two-page flow stays the only way to print the map.
- **Decision (label ink, Audit 07 / F-01):** a printed sanctuary name is clamped inside its page by its *rendered* width — real glyph advances of the uppercase map lettering plus the full 3 px halo,
  a 6 % safety factor and 1 px rounding (`Journey2Geometry.inkLineWidth`, opt-in `ink` option of `layoutSanctuaryLabels`, constant `LABEL_STROKE_PX` in `journey2-print.js` mirrors the print halo) —
  never the flat 0.6 em estimate. Screen Player Preview keeps the flat estimate. The screen fog hatch over Old Valloren stays (Audit 07 F-02 closed as intended design).
- **Out of scope:** a party marker, auto-reveal, travel history, colour print, one-page or poster tiling, PDF/PNG export, printer settings, manual label placement, GM notes.
- **Where:** `js/journey2-print.js`, `js/journey2-view.js` (`openPrintPreview`, `printPageMarkup`), `css/journey2.css`, tests in `tests/journey2-print.test.js`,
  browser checks in `scripts/journey2/lib/print-checks.js`.

## PD-029: Journey — the map editor becomes the canonical `#/journey`; `#/journey2` is a legacy redirect
- **Status:** Active
- **Date:** 2026-10-07
- **Decision (route):** the interactive map editor is the final Journey product and lives at `#/journey` with the overlay route `#/journey/env/:id`. `#/journey2`
  and `#/journey2/env/:id` stay valid forever as compatibility redirects, repaired in place with `replaceState` (no extra history entry, no Back loop).
  Nothing emits `#/journey2` any more (header, region-card Environment links, docs). Player Preview, Print Preview and the sanctuary overlay remain transient modes — no new routes.
- **Decision (retirement):** the standalone wilderness/sanctuary generator page and the V1/V2 switch are removed. Shared generation code (habitat/encounter/rumor/terrain/sanctuary tables,
  name rolls, `journey2Generator`) is kept because the editor uses it. The legacy `dhcodex_journey_regions` / `dhcodex_journey_sanctuaries` browser data is no longer used or deleted.
- **Decision (names/storage):** the `journey2` prefix (modules, `.j2-*` CSS, `data-boot-route`, and the four `dhcodex_journey2_*` storage keys) is a retained internal name. Keys are **not**
  renamed or duplicated, so a campaign prepared before the cutover loads unchanged; a future rename needs an explicit migration plan. Public text says "Journey" / "Путешествие"
  (title "Journey · map editor — Bacchus's Atlas"); the GM backup file is now `bacchus-atlas-journey-map-<date>.json` (same JSON schema/kind, import unchanged).
- **Out of scope:** renaming internals, any editor behaviour change, removing the legacy redirect.
- **Where:** `js/route-utils.js`, `js/app.js` (`render`, `routeTitle`, `renderJourneyPage`), `index.html` boot script, `tests/routing.test.js`, `tests/journey-route-cutover.test.js`,

## PD-030: Journey — "Locate Soul Echoes" is a GM-only map tool with a magic compass, and Echoes can be collected
- **Status:** Active. **Amended by PD-052 (implemented):** the Collected state is no longer GM-only (see PD-022); the compass and everything else stay GM-only.
- **Date:** 2026-10-07
- **Decision (what it is):** the campaign's downtime move "Locate Soul Echoes" becomes a GM-only toolbar action beside **Soul Echoes** / **Remove Echoes**. The GM picks the party's
  hex on the map; the app answers with an animated magical compass pointing toward the **nearest uncollected Soul Echo** and one text line (`NNE · North-northeast`).
  It is a product enhancement, not a book rule: the book says the Vessel reveals the general direction; the sixteen-point rose and the animation are ours.
- **Decision (what it reveals):** **direction only.** Never the sanctuary, its name (even when already revealed to players), the target hex, a route or line, the distance, travel days or
  difficult terrain. It never reveals the origin or any cell, never changes Fog of War or sanctuary-name visibility, and never highlights the destination. The initial Echo already in the
  Vessel (the one Marrogate starts with) is not one of the nine map candidates; Horizon and Marrogate are not sanctuaries and can never be candidates.
- **Decision (math):** the origin is the world-space centre of the picked hex (never the pointer, pan or zoom); the target is the canonical `worldPixelAnchor` of the fixed sanctuary.
  Map north is treated as geographic north (no declination). Bearing `atan2(dx, originY - targetY)`, 0° = north, clockwise; sixteen 22.5° sectors with half-sector rounding
  (`floor((bearing + 11.25) / 22.5) % 16`); the needle stops at the exact bearing, the text uses the sector. Distance is straight-line map-world distance — no hex path, terrain,
  roads, rivers, Fog or revealed cells. Equal distances (within `NEAREST_TIE_EPSILON` = 0.5 world px, far below one hex) pick **one** candidate with an injectable RNG, frozen for the
  animation and the text. If the party's hex is the Echo sanctuary's mapped hex the answer is **"The nearest Soul Echo is here."** — no random direction, the centre crystal pulses.
- **Decision (collected state):** `doc.soulEchoes = { anchorIds, collectedAnchorIds }`. Collected is a sorted subset of the distribution, missing = every Echo Available (`schemaVersion`
  stays 1). It belongs to the **fixed anchor**, not to generated sanctuary data: rerolling or deleting a sanctuary's characteristics changes nothing. The sanctuary overlay shows a GM-only
  **Soul Echo** strip (one real button, *Mark Echo collected* / *Unmark Echo collected* (it names the Echo since 2026-12-30), whose label is the next action — the spent marker on the map (PD-071; originally the dimmed crystal) is the state cue; no heading or status text; one command, one Undo entry, overlay and camera stay) only for a sanctuary that holds
  an Echo. Because the state lives on the anchor, the overlay also opens for an Echo sanctuary whose characteristics were deleted (it then shows just that row). Generating or removing Echoes
  clears the collected state in the same command; Undo restores both. A collected Echo is drawn as its own static, spent marker on the GM map (look: PD-071; originally a smaller, flat, dim crystal). Locate only offers **Available** Echoes: the button
  is unavailable (with a reason) with no distribution ("Generate Soul Echoes first.") or when all are collected.
- **Decision (transience):** the tool state (selecting / animating / result, hover hex, frozen bearing and target) and the compass popover are transient — never in the document, history,
  autosave, JSON backup or storage, and Undo/Redo never reopens or restores a result. A result computed from a different Echo set (regenerate, remove, collect, restore, Undo, Redo) is closed as
  stale; import, reset, Player Preview, another map tool (Reveal / Hide / placement), route change and unmount cancel it and its pending timer. Escape and Close leave the tool.
- **Decision (isolation):** Locate, the Available/Collected state, the target and the reminder never reach Player Preview, the player projection, Print Preview or print — the same rule as
  PD-022. The line "GM reminder: Nearby Seekers-in-Shadow may sense the Vessel's general direction." is narrative only: no Seeker marker, Fear change or encounter.
- **Decision (interaction):** while selecting, any valid non-decorative hex can be picked (wilderness, ungenerated Old Valloren, sanctuary, coast); a click on a sanctuary icon picks the hex
  under it instead of opening the overlay; tiles, markers and Environment badges do not intercept; a drag above the pan slope (or Space + drag) pans. The popover is a screen-space dialog (not
  modal, `clamp(280px, 28vw, 380px)`), anchored beside the party's hex. Reduced motion: the needle goes straight to the bearing in ~0.2 s with identical text.
- **Out of scope:** party token or persisted location, auto-reveal of the origin/neighbours, routes, distance or day counts, destination highlighting, sound, Seeker automation, GM notes,
  keyboard hex selection (the map has no keyboard cell selection).
- **Where:** `js/journey2-model.js` (`validateSoulEchoes`, `setSoulEchoes`, `setSoulEchoCollected`, `getCollectedEchoSet`, `availableEchoIds`), `js/journey2-locate.js` (pure),
  `js/journey2-view.js` ("Locate Soul Echoes" block, overlay row), `css/journey2.css`, `data/i18n.json` (`journey2_loc_*`, `journey2_echo_*`), `tests/journey2-locate.test.js`,
  browser check `scripts/journey2/lib/locate-checks.js`.

## PD-031: Journey — the Route Planner is a GM-only, transient, navigator-style map tool that never invents terrain
- **Status:** Active
- **Date:** 2026-10-08
- **Decision (what it is):** a GM-only toolbar action **Plan route** (RU «Проложить маршрут») beside the Soul Echo / sanctuary tools. The GM picks hex **A**, then hex **B**; the app draws the
  routes **on the map only** — like a car navigator, with a **bubble** above each route — and has no permanent panel. It is a planning aid: it never moves the party, never changes the campaign
  document and creates no Undo entry. There are no on-screen swap / new-point / close buttons: Escape (or the toolbar button) closes it, and starting again picks new points.
- **Decision (two routes, side by side):** **Fastest** (a golden blue line; the selected one by default) minimizes total travel days, the cost of entering a hex being its Terrain Rating (1-4).
  **Shortest** (a reddish-gold line) minimizes the number of hexes entered, whatever the terrain. The lines have the same thickness and run side by side (shifted sideways by a constant number
  of screen pixels, mitred at corners) so they never hide each other. Each has a bubble above it: its name and "12 hexes · 15 days"; Shortest across an unknown-terrain hex says "days unknown".
  When both are the same path, only one line and one bubble remain ("Fastest and shortest"). **Amended 2026-10-15:** Shortest breaks hex-count ties by fewer travel days (a tiny per-day cost weight in the A*, never part of the reported cost), and the two collapse into one "Fastest and shortest" bubble whenever they are the same path OR both complete with equal hexes and equal days — a route that is no better on any number shown is never offered. The cost belongs to the hex **entered**: the start is free, so A -> B and B -> A can differ.
  Clicking a bubble selects that route (drawn on top, with chevrons); clicking the selected bubble toggles a small **details** popover (hex count, travel days, expected encounter triggers as an
  estimate, the terrain breakdown, a Fastest-vs-Shortest comparison); Escape closes the details first. With nothing to draw (A = B, no route) the popover opens by itself with the reason.
- **Decision (dropped: "Fewer encounters"):** the original spec's third strategy, minimizing expected encounter triggers, was removed by the product owner on 2026-10-08 — it almost always gave the
  Fastest route. The "expected encounter triggers" figure stays as an informational estimate in the details (`sum(1 - (5/6)^rating)`; an encounter is never described as danger, and the planner is
  never "safest" / "least dangerous"). Also dropped: the Swap A / B, Choose new destination / start and Close controls and the strategy tabs.
- **Decision (unknown terrain):** a Terrain Rating exists only where the GM generated a region (a placed tile's region). Fastest may enter **only** cells with a known rating (the start may
  lack one); it never assumes 1, an average or a biome default. When no fully known path exists Fastest is not drawn and **Shortest** (which ignores terrain and may cross any valid cell) is
  shown; its statistics then say **Unknown** for travel days and expected encounters rather than a partial total (an optional "Known portion: N travel days (partial)" line is labelled partial).
  Segments entering an unknown hex are drawn dashed.
- **Decision (settlement hexes):** a hex holding a printed sanctuary, Marrogate or Horizon icon never gets generated terrain, so it is *known*, not unknown: rating 0, i.e. 0 travel days and 0
  expected encounter triggers (no Encounter Dice), shown as a "Sanctuary" row in the terrain breakdown. A product decision (2026-10-08), not a book rule. With such cells the A* heuristic bound
  drops to 0 (Dijkstra).
- **Decision (what it does not read):** Fog of War, revealed cells, sanctuary names, Soul Echoes, generated sanctuary data, per-hex Environments, Shadowblight and region boundaries. A route
  crosses fog freely and never reveals or hides anything. Routeable = the editor's own valid, non-decorative cell set (the same one Reveal / Hide and Locate use); a click on a sanctuary icon
  selects its hex instead of opening the overlay.
- **Decision (transience / isolation):** planner state (A, B, selected route, details, hover) is never in the document, history, autosave, JSON backup or storage and survives no reload. Undo / Redo
  or any edit **recomputes** an open result (never a stale one) and never reopens a closed planner. The lines, A / B pins, bubbles, statistics and details never reach Player Preview, the player
  projection, Print Preview or print. Route Planner, Locate Soul Echoes, Reveal / Hide and armed placement are mutually exclusive map tools; Player Preview, import and reset close it.
- **Amended by PD-051 (2026-10-12):** the A and B pins can be dragged. **Amended by PD-052:** the planner also runs on the read-only player page and in Player Preview, over the cells the players know (so "GM-only" and "never reaches Player Preview" below no longer hold there; the print still never carries it).
- **Decision (interaction):** while choosing A or B the planner owns the map (no tile drag, inspector, overlay or tile selection; a drag above the pan slope, or Space + drag, still pans). Escape
  steps back (details -> closed; choosing B -> choosing A -> closed). In the result the map behaves normally. Bubbles stay on screen (clamped to the map edge, nudged apart when they overlap) and
  follow pan and zoom. No draw-in or looping animation: the routes appear immediately (nothing to reduce for `prefers-reduced-motion`).
- **Out of scope:** saved routes, a party token or automatic movement, a travel calendar, encounter rolls or simulation, resources, user-weighted costs, "safest" or danger ratings, Environment
  or adversary difficulty as cost, a Shadowblight penalty, sharing or printing a route for players, automatic fog reveal, assumed terrain for unknown cells, roads / rivers / blocked hexes,
  multi-stop routes, keyboard hex selection (the map has none), "Plan route here" from the sanctuary overlay.
- **Where:** `js/journey2-route.js` (pure engine + planner state machine), `js/journey2-view.js` ("Route Planner" block), `css/journey2.css`, `data/i18n.json` (`journey2_route_*`),
  `tests/journey2-route.test.js`.

- **Addendum (2026-10-15):** a Shortest route is dropped as redundant whenever Fastest is complete (every hex rated) and has the same hex count, even if Shortest's own days are unknown (it crosses ungenerated hexes): same length plus known days dominates it (`sameRoute`).
## PD-032: Journey — "Place all N" rolls a fresh random footprint on every press
- **Status:** Active (supersedes the "deterministic compact ring walk" footprint wording of the "All N" decision; every other "All N" rule — all-or-nothing, atomic, one Undo entry, no truncation — is unchanged)
- **Date:** 2026-10-08
- **Decision:** pressing **Place all N** (drag or click-to-arm) rolls a random connected footprint of exactly N cells, so two batches of the same size rarely look alike. The shape is rolled **once, at press**, and frozen until drop or cancel: moving the pointer, zooming, a rejected drop or a "Start separate area" confirmation never changes it (the dialog still commits exactly the attempted candidate). There is **no reroll control**; the only way to a different shape is to press Place all again.
- **Decision (shape):** each roll draws a raggedness and grows the shape one cell at a time, weighting a frontier cell by (touching shape cells)^p — low raggedness gives round blobs, high raggedness gives arms and peninsulas, so some rolls are round and some spiky. The reach from the seed is capped at the compact ring radius + 2 (no worms); a straight line (N >= 3) or an enclosed hole is re-rolled; after bounded attempts the compact footprint is used. The cell under the pointer is the member nearest the shape's centroid.
- **Decision (persistence):** nothing about the shape is stored; tiles are saved as concrete cells, so Undo/Redo replay the exact placed cells and Redo never re-rolls.
- **Where:** `Model.randomFootprint(n, rng)` in `js/journey2-model.js` (pure, RNG injectable; `compactFootprint` remains as the fallback), called from `js/journey2-view.js` where the stock drag / armed placement start; `tests/journey2-model.test.js`.

## PD-033: Journey — a placed hex gets an Environment automatically; the Inspector only offers Change
- **Status:** Active (supersedes the manual-assignment parts of PD-025: *Choose Environment* and *Detach* are gone and "automatic assignment" is no longer out of scope; every other PD-025
  rule — one optional id per tile, stored by id only, follows the tile, GM-only, never in Player Preview or print — stands)
- **Date:** 2026-10-08
- **Decision (when):** every hex placed from a region's stock — one hex, Place all N, a "Start separate area" confirmation — immediately receives one catalog Environment of that region's
  habitat. There is no switch: it is always on. A region with no habitat list (**fully overtaken**) places hexes without one; nothing is borrowed from other habitats, settlement or universal.
- **Decision (which):** the pool is exactly the list the existing `environmentsForBiome` adapter returns for the region's biome (PD-025). **No Tier filter.** Nothing is dealt across regions:
  "used" is counted inside the region (batch) only, so two neighbouring regions of one habitat may share an Environment.
- **Decision (the rule — least used first, random among equals):** each hex takes an Environment with the lowest running use count in its region and draws at random among the tied ones. So:
  fewer hexes than Environments never repeats one; as many hexes as Environments uses each exactly once in a random order; more hexes than Environments uses every Environment `floor(N/K)` or
  `ceil(N/K)` times (3 Environments on 6 hexes: two each). The cap is therefore *derived*, not a fixed "twice": a habitat with two Environments (grassland) must repeat each of them on a long region.
- **Decision (what already stands counts):** the counts start from the hexes already placed in the region, including ones whose Environment the GM changed by hand. One-by-one placement thus
  spreads exactly like a batch, and a manual change is respected by every later placement. Returning a hex or deleting a region lowers the counts naturally.
- **Decision (one history entry):** the ids are dealt once, at the moment of placement, and travel inside the single atomic `place` command (`tiles[i].environmentId`); one Undo removes the
  hexes and their Environments together and Redo restores the same ids, never re-rolling. An Environment is never dealt to a moved hex (it keeps its own, PD-025).
- **Decision (Inspector):** *Hex Environment* shows the assigned Environment (a link to the existing overlay) and **one** button, *Change*, which opens the inline picker (one *Assign* per
  listed Environment). *Choose Environment* and *Detach* no longer exist; a hex always has an Environment unless its region has no habitat list. A stored id the catalog no longer offers still
  reads *Environment unavailable* and can be changed, never silently cleared.
- **Out of scope:** a "Fill empty hexes" button for older saved hexes without an Environment (none are expected), a Tier or party-level filter, map-wide balancing, an off switch.
- **Where:** `js/journey2-env-deal.js` (pure `dealEnvironments({ pool, used, count, random })`), `placeTiles` / `dealEnvironmentsTo` in `js/journey2-view.js`, `Model.apply` `place`,
  `tests/journey2-env-deal.test.js`, `tests/journey2-hex-environment.test.js`.

## PD-034: Journey — Reveal / Hide live in Player Preview, and the map camera is remembered
- **Status:** Active (amends PD-020: Reveal / Hide are no longer GM-toolbar tools, and Player Preview is no longer read-only; every other PD-020 rule — cell-based visibility, one stroke = one
  Undo entry, the projection as the only thing players are shown — stands)
- **Date:** 2026-10-08
- **Decision (where):** **Reveal** and **Hide** are in the Player Preview bar, beside the picture they change. The GM toolbar keeps **Fog** (the veil overlay toggle), Biome colors and
  **Player Preview**. A tool is armed only inside the preview; leaving the preview, opening Print Preview or pressing Esc turns it off (Esc: stroke → tool → leave the preview).
  Undo / Redo stay in the toolbar while previewing and undo whatever the shared history holds. The sanctuary-name reveal stays in the GM sanctuary overlay.
- **Decision (one fog brush, 2026-10-08):** the two buttons became ONE button in the Player Preview bar showing two schematic mice — left button gold + "Reveal", right button gold + "Hide".
  Arming it gives a single brush (`fogTool` is `null | 'paint'`): the **left** button paints Reveal, the **right** button paints Hide (the stroke's mode is fixed by the button that
  started it), the middle button or Space + left drag still pans. The right button does nothing outside the armed brush (the context menu stays suppressed). With no button held the
  brush outline is neutral (no glyph); the reveal circle / hide cross appear once a stroke starts.
- **Decision (hidden-hex outline):** while a tool is armed in the preview, every placed hex still hidden from the players is outlined with a dashed line — no symbol, Environment or text — so
  the GM can find what there is to reveal. It is a GM aid: drawn only while a tool is armed, never part of the projection, Print Preview, print or any stored value. Without it the preview
  shows nothing under the fog, and painting there would be blind.
- **Decision (camera):** the camera is a view preference in `dhcodex_journey2_ui` (`view: { fit, cx, cy, scale }`): the WORLD point at the viewport centre plus the zoom, or `fit: true` for a map
  that was fitted to the window (so a different window size still fits / lands on the same spot). It is restored once the viewport has a real size, with the zoom and position clamped as for any
  camera change, and written debounced (400 ms) and when the page is hidden or the view is left. A missing or malformed value means Fit. No new storage key.
- **Decision (what is *not* remembered):** Player Preview mode, an armed Reveal / Hide tool, strokes, the Region Inspector, the sanctuary overlay, Locate and Route Planner state, expanded card
  and diagnostics stay transient. A reload lands in the GM view with nothing armed, so a stray press can never paint fog.
- **Where:** `js/journey2-view.js` (`setFogTool`, `renderFogGhost`, `applyPreviewChrome`, `restoreCamera` / `currentView` / `flushCameraSave`), `js/journey2-store.js` (`loadUi` / `saveUi`
  `view`), `css/journey2.css` (`.j2-tb-tools`, `.j2-fog-ghost`), `tests/journey2-fog.test.js`.

## PD-035: Journey — a reload reopens Player Preview

- **Decision:** Player Preview on/off is a remembered view preference (`playerPreview` in `dhcodex_journey2_ui`), like the camera. Reloading `#/journey` while in Player Preview reopens it at the restored camera; Back-to-GM clears it. Supersedes the "Player Preview mode stays transient" line of PD-034.
- **Still transient:** an armed Reveal / Hide tool, strokes, Region Inspector, sanctuary overlay, Locate / Route Planner, expanded card, diagnostics. Entering Player Preview already closes these, so a reload into Preview can never paint fog.
- **Where:** `js/journey2-view.js` (`enterPreview`, `leavePreview`, `maybeResumePreview`, `saveUiPrefs`), `js/journey2-store.js` (`loadUi` / `saveUi`), `tests/journey2-fog.test.js`.

## PD-036: Journey — the GM view never draws the fog veil

- **Decision:** the **Fog** toolbar button (a view-only veil toggle) is removed. Since PD-034 Reveal / Hide live in Player Preview, so the button edited nothing and duplicated the preview. The GM view always shows the bare map; the veil (and the dashed hidden-hex outline while a brush is armed) is drawn only in Player Preview. Amends PD-020 / PD-034.
- **Storage:** `showFogState` is gone from `dhcodex_journey2_ui`; an old stored value is ignored and dropped on the next save. No migration, no new key. i18n keys `journey2_fog_label`, `journey2_fog_show`, `journey2_fog_hide_state` removed.
- **Where:** `js/journey2-view.js` (`renderFog`, `updateFogUi`), `js/journey2-store.js` (`loadUi` / `saveUi`), `tests/journey2-fog.test.js`.

## PD-037: Journey — "Place all" fits the shape to the border it is brought to

- **Decision:** while a "Place all" block is dragged (or armed) and a placed tile lies within two cells of the cell under the pointer, the dashed block is not the rolled random shape but the best fit for the notch, bay or pocket under the pointer, recomputed live as the pointer moves. Always on, no toggle. Away from placed tiles, with a single hex, or when no valid fit exists, the PD-032 random footprint is used unchanged. Extends PD-032 (the random roll still happens on press; it is the open-field shape).
- **Rules:** the shape always contains the seed cell (the cell under the pointer, or the nearest free cell when the pointer is on a placed tile). A pocket smaller than N is filled and the rest spills out connected; a pocket larger than N is filled inside with N cells, any form. Among attempts a valid placement ranks first, then fewest NEW enclosed holes, then least exposed perimeter. Preview and commit use the same cells (`checkPlacement`, same cell policy and prepared-map rule); nothing is stored. Shapes for more than 60 hexes are not fitted.
- **Stability:** the shape is a pure function of the document, the anchor cell, N and a per-drag seed, cached per (document, anchor cell), so it never flickers and returning to a cell restores the same shape.
- **Where:** `js/journey2-model.js` (`fitFootprint`), `js/journey2-view.js` (`computePreview`, `seededRandom`, `tr.seed`), `tests/journey2-model.test.js`.

## PD-038: Journey — fully shadowblighted regions are impassable to the Route Planner

- **Decision:** a region rolled 1-then-1 on the habitat table ("completely overtaken and nigh impossible to traverse") cannot be crossed: neither Fastest nor Shortest ever enters one of its hexes, and one cannot be the start or destination. When that is the only thing between A and B the planner says so ("a fully shadowblighted region cannot be crossed") instead of "no route". Ordinary Shadowblighted regions (a 1 followed by a habitat) stay passable. Extends PD-031.
- **Where:** `js/journey2-route.js` (`isBlockedCell`, reason `impassable`), `js/journey2-view.js` (`blockedCells`, `planRoutesFor`), `tests/journey2-route.test.js`.

## PD-039: Journey — the Encounter Roll in the Region Inspector

- **Decision:** the book's rule — "when the party enters a hex, roll a number of d6s equal to the hex's terrain rating; if any die shows a 1, activate an encounter you designed during region creation; otherwise you can spend a Fear to activate one" — is one button in the Region Inspector's Encounter header (moved there from the Terrain line: the dice and the Fear hint appear directly under it, inside the same red frame), labelled "Nd6" (N = the region's Terrain Rating, 1-4; the die size is fixed at d6 — the book's d4 / d8 variant is deliberately not offered yet, though `rollEncounterDice` already takes `sides`). One click rolls and re-rolling is always allowed (never disabled, never debounced), as on Prep. The same button appears whether the inspector was opened from a hex or from a card, because the rating belongs to the region.
- **Result:** the rolled faces stay visible (they are not a 1.2 s flash as on Prep — the GM has to read them), ones in Fear red, with a verdict: "Encounter!" when any die is a 1, otherwise "No 1s" plus a muted reminder that a Fear may be spent to activate one. A miss is not "no encounter", because of that Fear option. A second 1 changes nothing, so no count is shown. On a hit the Encounter section gets a Fear-red frame and a text flag ("Triggered") — red is the "dangerous game state" colour; gold stays affirmative-only and colour is never the only cue. A miss leaves the section untouched.
- **State:** transient GM view state (`encRoll`): never stored, never in Undo, never in Player Preview or print; dropped when the inspector closes or the region / hex changes. Announced through the live region.
- **Fully overtaken regions:** a region rolled 1-then-1 (PD-038) has nothing to read or roll for, so its inspector shows only the title, the "Fully shadowblighted" badge and the hex's Return action — no Terrain, no roll button, no Encounter, no Rumor — and its card has no Inspect button.
- **Not decided here:** no chance (percentage) in the tooltip (not in the book; Route Planner already shows an estimate), no "encounter used" tracking, no d4 / d8 selector.
- **Where:** `js/journey2-encounter-roll.js` (pure `rollEncounterDice({ count, sides, random })`), `js/journey2-view.js` (`renderEncounterRoll`, `rollEncounter`, the `encRoll` state, `setRollRandom` on the debug API), `css/journey2.css` (`.j2-roll-*`, `.j2-die`, `.j2-enc-sec.is-triggered`), `data/i18n.json` (`journey2_roll_*`), `tests/journey2-encounter-roll.test.js`.
- **Dice art:** the roll button shows `img/journey2/dice/d6-3d.png`; each rolled die is `d6-<face>.png` (160px derivatives of the originals; the 1 face carries a red pip). The numeric text is gone from the die, so the accessible name stays on the `.j2-roll-dice` container (`journey2_roll_dice_aria`).

## PD-040: Journey — the toolbar lives in the side panel; Player Preview is the same screen

- **Status:** the toolbar-in-the-panel half is superseded by PD-057 (an always-visible rail, a mode segment and a Campaign menu); the "Player Preview is the same screen" half stands.
- **Decision:** the horizontal toolbar above the map is gone. Its buttons sit at the top of the left side panel, in logical rows, all labelled except Undo / Redo (self-evident): (1) Undo, Redo, zoom − 100% +, Fit, collapse; (2) Biome colors, Player Preview; (3) Plan route, Locate Soul Echoes; (4) Soul Echoes, Remove Echoes; (5) Generate sanctuaries. Below them New region, then Hex stock (only these two scroll). The site header stays where it is. Reason: the map is a wide rectangle, so a Fit is height-limited on wide windows and the strip above it cost 48-90 px of map height (the toolbar used to wrap); the panel is an overlay and takes no map width.
- **Collapsed:** the 44px rail repeats every button, same order and groups, without labels (tooltip + accessible name = the label). The panel can always be collapsed; nothing is reachable only from the expanded half.
- **Player Preview:** one screen, two modes. The same panel stays in place and keeps its collapsed / expanded state; its row 1 (Undo / Redo / zoom / Fit) is unchanged, and the rest is replaced by the preview controls (flag, hint, Reveal / Hide brush, Print player map, Back to GM) in a panel only as tall as its content. New region, the stock and the GM tools are not shown in the preview. Camera and zoom are shared: entering or leaving never saves, restores or refits them (a pan made in the preview is still there after Back to GM). Biome colors is untouched (not offered in the preview, as before).
- **Not decided here:** mobile / narrow layouts keep the same panel (it is already almost full width there); no horizontal toolbar is kept as a fallback.
- **Where:** `js/journey2-view.js` (`buildSurface`, `setupRail` / `syncRail` / `focusTool`, `applyPreviewChrome`, `sideInset`), `css/journey2.css` (`.j2-controls`, `.j2-ctl-*`, `.j2-rail-*`), `index.html` (skeleton), `tests/journey2-controls-panel.test.js`.

## PD-041: Journey — Locate Soul Echoes also opens a Shadowblight control that moves the X's across the map

- **Status:** Active (amends PD-030: the compass stays transient and direction-only, but a Locate result now also opens this control, and the "Out of scope: Seeker automation" / "no Seeker marker" lines no longer hold; every other PD-030 rule stands)
- **Date:** 2026-10-08
- **Decision (what it is):** the book says that, at the GM's discretion, using the move alerts nearby Seekers-in-Shadow. Right after a Locate result starts, the party's hex gets a **red dashed frame** (Fear colour) and a small **bubble under it: [−] N [+] [×]**. Each **+** moves the nearest block of Shadowblight X's one hex closer to that hex; **−** takes the step back; **×** closes the bubble. The compass popover stays as it was, but the two are independent: **closing the compass (Close, Esc, the toolbar button) keeps the red frame and the bubble**, so the GM can keep stepping the Shadowblight with the map clear; only × closes the bubble. Choosing another hex replaces the control; another tool, Player Preview, import, a stale Locate result or any other document change closes it. When the map holds no X and no unreleased skull, nothing happens and no extra UI appears.
- **Decision (blocks):** a block is an edge-connected group of X hexes, or an edge-connected group of fully overtaken ("skull") hexes that still hold their X. X blocks and skull blocks never merge. The block(s) at the minimum **hex distance** from the party's hex move, every block tied at that distance together; all others stand still for the whole session, even when the moving block has stopped. "Nearby" is "anywhere on the map". The block is chosen once, when the bubble opens. (2026-10-20: a proposal to move every block was tried and rolled back — too much Shadowblight; this rule stands.) Performance: the Shadowblight FX keeps every shadow area whose cells did not change (canvas, texture, animation clock) and caches distance fields, so a step rebuilds only the areas that really moved.
- **Decision (movement):** deterministic (no RNG, so − is the exact inverse of + and Redo can never differ). A breadth-first path field from the party's hex over the hexes an X may enter; each X steps onto a free neighbouring hex strictly closer by that field, nearer X's first, ties by cell id; with no such hex it first waits for the others to move, then **slides sideways** onto a free hex at the same distance — but only when that hex has a free way closer, and never straight back to the hex it came from (2026-10-20: a blocked X used to stay for good, so a column queued behind its front X while hexes beside it stood free); otherwise it stays; a hex never holds two X's. The nearest X ends on the party's hex, the others pack right behind it. An X may enter any valid, non-decorative hex — an empty (ungenerated) one or a tile of another region included — but **not** a printed sanctuary / Marrogate / Horizon hex and not a skull tile. **Water is not an obstacle yet** (there is no land / water mask in the map template; add one before making it one). The count of steps per session is capped at 20, and **+** is unavailable as soon as a step would change nothing. The disabled **+** says why (2026-10-20): "The Shadowblight has reached the party" when an X stands on or next to the party's hex, "The way is blocked — the Shadowblight cannot get any closer" when none can get closer and none has arrived, and the old "No further steps available" only at the 20-step cap (plan field `settled`: `arrived` / `blocked` / `limit`).
- **Decision (placement, 2026-12-10):** the bubble's buttons are never covered. Beside the hex (wide windows) the compass already kept clear of the bubble. In a narrow window (641–900 px), where the compass takes the column beside the open sidebar, it keeps its bottom spot when that leaves the hex and the bubble clear, else moves up to end just above the hex; when the column has no room for either, the compass stays at the bottom and the bubble is drawn **over** it (`.j2-seek.is-lifted`, z 7, only while the two overlap; closing the compass drops it). The bubble also never slides under the open sidebar / rail: it is clamped to their right edge like it is to the map's edges.
- **Decision (skulls):** an overtaken region keeps its skull for ever. Each skull hex releases **exactly one** X, once, which then walks like any other X; the released hex is recorded as suppressed. The skull never receives an X.
- **Decision (the map changes):** unlike the compass, this is campaign data. X positions are stored as a delta over what the regions already imply: `doc.shadowMarks = { added, suppressed }` (optional on load, `schemaVersion` stays 1). Shown X's = (blighted-tile cells − suppressed) + added. Every step is one `setShadowMarks` command, and **one bubble session is one Undo entry** (Undo returns to step 0 and closes the bubble; Redo restores the last step). **Closing the bubble (×) leaves the X's where they are.** Any other document change (an edit, Undo, Redo, import) closes the bubble; it never reopens by itself. A tile edit (place, move, return, delete batch) keeps the lists canonical: a suppression for a cell with no blighted / overtaken tile is dropped, an added X where a blighted tile now stands is absorbed.
- **Decision (what an X means):** a moved X is a mark on the map, not a region attribute. The "Shadowblighted" badge, the inspector, the Biome Tint, the Route Planner and the Environment deal still depend on the region (batch), never on an X standing on the hex.
- **Decision (players and print):** the X's are fog-filtered like everything else: Player Preview and the print show a moved X only on a **revealed** cell (on a tile through its overlay's `blightMark`, on open ground through the projection's `shadowMarks: [{ q, r }]`, per print page `marks`). The compass, the bubble, the frame and the plan never reach Player Preview or print.
- **Out of scope:** water as an obstacle, X's that persist a step counter between sessions, Fear / encounter automation, moving X's in Player Preview, a "return home" action beyond Undo, more than one party hex at a time.
- **Where:** `js/journey2-model.js` (`shadowMarks`, `getShadowXSet`, `getPendingSkullSet`, `normalizeShadowMarks`, `setShadowMarks`), `js/journey2-shadow-marks.js` (pure planner `createSeekerPlan`), `js/journey2-projection.js` + `js/journey2-print.js`, `js/journey2-view.js` (`openSeekers` / `stepSeekers` / `renderSeekers`, `blightXMarkup`), `css/journey2.css` (`.j2-seek*`), `data/i18n.json` (`journey2_seek_*`), `tests/journey2-shadow-marks.test.js`.

## PD-042: Journey — responsive release polish (details close, scroll cue, scroll handoff, resize context)

- **Status:** Active (refinement only; no new feature)
- **Date:** 2026-10-08
- **Decision:** (1) *(Superseded by PD-064: the Journey-only close dock is gone.)* The Environment details card opened over `#/journey` carried a zero-height sticky close dock. (2) The hex inspector's scroll cue is a faint parchment-tinted fade (not a darker shadow), only on the edge that still has content. (3) The Environment picker list is still a bounded 14rem scroller but no longer traps the wheel: at its top/bottom native scroll chaining continues into the inspector. (4) On an explicit **window resize**, an open hex inspector whose hex left the map area gets the least pan that brings it back (zoom kept, never Fit), then the usual inspector-clearance pan; a hex still in view is not moved. Drawer collapse/expand and other camera flows are untouched (they do not fire window resize).
- **Where:** `js/app.js` (`openDetailOverlay`), `css/styles.css` (`.modal-header`), `css/journey2.css` (`.j2-insp-scroll`, `.j2-hexenv-list`), `js/journey2-view.js` (`reconcileInspectorAfterResize`).

## PD-043: Journey — side drawer UX pass (zones, pinned Generate, count = hexes left, compact finished cards, brush)

- **Status:** Active (refines PD-040; the Player-Preview-is-the-same-screen rule stands; the toolbar-in-the-panel rule is superseded by PD-057).
- **Date:** 2026-10-09
- **Decision (D1):** the Hex stock heading keeps its name; the number beside it is the hexes still to place ("6 to place", muted "all placed" at 0, gold-soft while above 0). The region total lives in that number's tooltip / accessible name, and in the rail count's aria text. The rail count shows the same hexes-left number.
- **Decision (D2):** Remove Echoes is neutral at rest (it is confirmed and undoable); only hover / focus show the fear-red remove treatment.
- **Decision (D3):** no "needs placing only" filter and no re-sort of the stock. Stock order and the `#N` ordinals never change; compact finished cards plus the existing unplaced highlight do the scanning work.
- **Decision (D4):** "Generate region" is one pinned full-width primary row under the toolbar; only the Hex stock heading (sticky) and the cards scroll. The hint is the button's tooltip / description and the empty-state copy.
- **Decision (D5):** the fog brush is not armed automatically on entering Player Preview. The brush button carries a visible name ("Fog brush") and an On / Off state next to the gold pressed fill; "Back to GM" sits on the same row as the mode flag.
- **Also:** tool rows are drawn as the rail's three zones (View / Tools / Echoes + sanctuaries) with hairlines; a finished, collapsed card is a compact two-line row with a dimmed tile; the inspect control is a quiet `.icon-btn` with a magnifier (never the info glyph); terrain dots carry a tooltip ("Terrain N - N days per hex"). Desktop and laptop only; no touch or mobile work.
- **Where:** `js/journey2-view.js` (`buildSurface`, `createCard`, `updateCard`, `renderInventory`, `applyPreviewChrome`), `css/journey2.css` (`.j2-controls`, `.j2-ctl-gm`, `.j2-gen`, `.j2-stock`, `.j2-card*`, `.j2-paint-*`), `data/i18n.json` (`journey2_stock_*`, `journey2_fog_brush*`, `journey2_terrain_tip`), `tests/journey2-drawer.test.js`.

## PD-044: Journey — fully shadowblighted regions: no Terrain dots, red chip and Inspect like any other region; Inspect centres the map

- **Status:** Active (refines PD-038/PD-039: the bare inspector — title, badge, Return — stands).
- **Date:** 2026-10-09
- **Decision:** a fully overtaken region shows no Terrain Rating dots (card, inspector, and its hexes on the GM map, Player Preview and print — the projection emits `dots: 0`). Its card carries the same red "Shadowblighted" chip as a partly blighted region and keeps the Inspect button. Opening Inspect from a card eases the camera (600 ms, instant under reduced motion) to the middle of the region's hexes at exactly 100%.
- **Where:** `js/journey2-view.js` (`updateCard`, `renderInspector`, `specOfBatch`, `focusRegion`, `animateCameraToWorld`), `js/journey2-projection.js`.

## PD-045: Journey — the party marker (a golden four-pointed star that lights seven hexes)

- **Status:** Active (implemented 2026-10-09). Amends PD-030 (Locate starts from the marker when it is shown) and PD-031 (Route Planner point A defaults to it); lifts the "more than one party hex" limit of PD-041 only in the sense that the marker is the one party. Desktop and laptop with a mouse / trackpad only; no touch support.
- **Date:** 2026-10-09
- **Decision (what it is):** one **party marker** — a concave four-pointed star (not the straight-sided blue Soul Echo rhombus), gold with a dark outline and, on top of that, a thin white pixel outline so it separates from any hex content. One "Party location" toggle button (same star icon; in the side panel and repeated icon-only on the rail) exists in **both** the GM view and Player Preview, since they are one screen (PD-040).
- **Decision (show / hide):** hide removes the marker **and its light** for everyone, players and print included; the position is remembered and the next show puts the marker back where it was. A first show with no saved position attaches the marker to the cursor (it snaps to the hex under it) until a click drops it; Esc cancels and leaves it unplaced.
- **Decision (moving):** the marker is dragged hex to hex and snaps to hex centres. It may stand on **any** map cell: a fully overtaken hex, Marrogate, Horizon, a sanctuary. **The marker always has input priority** over every other interactive element (tile drag, Reveal / Hide brush, Locate, Route Planner, Inspector); a pointer-down on it starts its drag. **One exception (PD-051):** while the Route Planner is open, a press on its A or B pin outranks the marker; the marker is still dragged anywhere a pin is not.
- **Decision (drawing):** above everything else on the map (tile symbols, dots, X's, Echo crystals, sanctuary icons). Every piece of information on its hex stays; the marker never hides or replaces it.
- **Decision (placing, in detail):** pressing the button with no saved position makes the marker follow the cursor (it is gone while the pointer is off the map); a left click on a hex drops it (one `setParty` command, one Undo entry) and Esc / the chip's Cancel / the button again cancels. A drag of a placed marker is previewed live (Player Preview re-lights as it snaps from hex to hex) and committed once on release; Esc, a cancelled pointer, another tool or Undo restore it. A held Space (temporary pan) is the only press the marker lets through. Placing is mutually exclusive with the fog brush, Locate, the Route Planner and the inspectors; a placed marker coexists with them.
- **Decision (the light — temporary, derived):** while the marker is shown and placed, the **seven cells** (its hex and its six neighbours) count as revealed to players. This is derived, never stored in `playerVisibility`: moving the marker moves the light, hiding it removes the light, and nothing is written into the Fog of War. The union (hand-revealed ∪ the seven cells) is computed in one place, the pure projection, so Player Preview and the print agree; tiles, perimeter and X's inside those cells reach players like any revealed cell. A Hide-brush stroke on a lit cell changes only the stored reveal underneath; the cell stays lit while the party stands there. A Reveal stroke is stored as usual.
- **Decision (storage / history):** the position (a cell id) and the shown flag are campaign data in the map document (optional on load, `schemaVersion` stays 1), so they survive reload, backup and import. A completed drag, and a drop, are one Undo entry each; toggling show / hide is one Undo entry.
- **Decision (print):** the marker is in the player print (black star with a white outline; the print has no colour) and its seven cells are present as in Player Preview.
- **Decision (Locate and Route Planner):** when the marker is placed **and** shown, **Locate Soul Echoes** starts from its hex (no "pick the party's hex" step; the PD-041 Shadowblight control opens on that hex as before) and the **Route Planner** takes it as **point A**; the GM may still change A by hand. When the marker is hidden or unplaced both tools behave exactly as before. The marker is only a source of the starting hex: neither tool moves it, reads its light or writes the fog.
- **Out of scope:** more than one party, a trail of past positions, a permanent reveal along the path, touch / mobile placement, free (non-hex) positioning.
- **Not done (known):** the marker is a mouse interaction (placing and dragging); there is no keyboard way to move it, only to show / hide it with the button.
- **Where:** `js/journey2-model.js` (`party`, `validateParty`, `setParty`, `getPartyCell`, `getPartyLightSet`, `getVisibleCellSet`), `js/journey2-projection.js` (`revealedCells` ∪ light, `party`) + `js/journey2-print.js` (per-page `party`), `js/journey2-view.js` (the "party marker" section: `toggleParty`, `startPartyDrag` / `finishPartyDrag` / `cancelPartyDraft`, `partyMarkup`, `projectionDoc`; the hooks in `startLocate` / `startRoute`; `printPageMarkup`), `css/journey2.css` (`.j2-party-*`, `.j2-ctl-party`), `data/i18n.json` (`journey2_party_*`, `journey2_live_party_*`), `tests/journey2-party.test.js`.

## PD-046: Journey — a "Placed hexes" outline toggle in Player Preview

- **Status:** Active (implemented 2026-10-09). Extends PD-034 (the hidden-hex outline was only a Reveal/Hide aid).
- **Date:** 2026-10-09
- **Decision:** Player Preview has a "Placed hexes" toggle (panel button + rail icon). On, it draws a faint dashed outline (`.j2-fog-ghost.is-soft`) round every placed hex still hidden from players, so the GM can see where prepared hexes are while using the Party marker. Only hidden placed hexes (same set as the brush aid); revealed hexes need none. While the Reveal/Hide brush is armed the stronger outline is always drawn, whatever the toggle says.
- **Decision (default / storage):** **off by default** — Player Preview is often shown to players, and the outline betrays prepared-but-undiscovered hexes. The flag is a view preference, `showPlacedOutline` in `dhcodex_journey2_ui` (no new key); never in the document, history, projection or print.
- **Where:** `js/journey2-view.js` (`renderFogGhost`, `toggleOutline`), `js/journey2-store.js` (`loadUi`/`saveUi`), `css/journey2.css`.

## PD-047: One compact header with four bookmark-ribbon tabs; sticky catalogue filters

- **Status:** Active (implemented 2026-10-09). Supersedes the Prep chrome's expanded / compact header toggle (`data-sp-header-mode`, see `docs/architecture.md` "Prep") and the large header on the catalogue and Lists routes.
- **Date:** 2026-10-09
- **Decision (header):** every route (`#/`, `#/lists`, `#/prep`, `#/journey`) has the same compact, sticky header, 45 px tall, full width with the page's own side gutter (no 1180 px cap). The brand is the logo icon plus the title on one line; the subtitle and the compatibility line leave the header. Prep keeps its session pill in the header's free middle; the session panel becomes a popover from that pill (nothing reflows), replacing the push-down session bar.
- **Decision (navigation):** four bookmark ribbons hang from the top edge: Catalogue, Lists, Prep, Journey. The catalogue gets a tab for the first time (the home page had none, so no tab was ever "current" there). A ribbon is a page identity, not a state. The active page is shown by length, brightness and `aria-current="page"`, never by colour alone.
- **Decision (ribbon look):** satin-ribbon rendering (selvedge edge lines, light from the top left, swallow-tail cut, two-layer cast shadow), the label pinned to the ribbon's bottom so it slides down as the ribbon lengthens. Four states: inactive (short), hover on inactive, active, active + hover (longest). Starting tails below the header: 10 / 22 / 28 / 42 px, tunable. A short spring on the length, a swing on activation and a faint sway on hover; all of it off under `prefers-reduced-motion`. Inactive ribbons are dimmed only lightly so the colour stays visible at rest.
- **Decision (colours):** taken from the real ribbons of the books (sampled from product photos, so approximate, not manufacturer values): Catalogue gold `#c9952f` and Lists purple `#6c3698` (Core Set); Prep green `#2e8062` and Journey red `#b70c28` (Hope & Fear). Core marks the two reference pages, Hope & Fear the two working pages.
- **Decision (exception to the colour rules):** `.claude/rules/ui.md` reserves gold (`--hope*`) for the affirmative state and Fear-red for destructive / error states. The Catalogue ribbon (gold) and the Journey ribbon (red) are a deliberate exception: they are book-ribbon identity, never a state. Do not reuse these ribbon hues for anything else, and do not promote the ribbon red to a Fear / danger token.
- **Decision (compatibility line):** "Daggerheart™ Compatible" is **not shown on Prep and Journey** (they have no footer; only the logo and title identify the project there). It stays in the footer of the catalogue and Lists, with the existing legal copy. The line is still never part of the brand name or the `<h1>` (CLAUDE.md "Branding").
- **Decision (catalogue filters):** the filter row is sticky directly under the header and about 10 % smaller (controls 36 px instead of 40, tighter padding, left-aligned with the card grid). While scrolling 95 px stay pinned (header + filters) instead of 76 px, in return the filters never scroll away. The results counter sits left of the ribbons so they never cover it.
- **Decision (no covering):** the ribbons may overlap page content while extended and sit above it (z-index 30). The result counter is placed right after the filter controls, not under the ribbons. The Prep popover sits just under the header (z-index 29), so a ribbon always draws over it. Journey's screen-space panels are positioned by the map code and are not shifted for the ribbons; an extended ribbon can briefly cover the top edge of a panel in the upper right.
- **Decision (phone, <= 640 px):** the title comes off, the ribbons narrow to 40 px with icons only (the accessible name stays), the tails shorten to 6 / 12 / 14 / 20 px, and the filter row starts below the longest tail.
- **Decision (footer):** the footer is pinned to the bottom of short pages (body is a flex column, the footer takes `margin-top: auto`) and carries the "Daggerheart™ Compatible" line before the legal note.
- **Decision (Prep popover):** its state is transient (always starts closed, not persisted; the old `dhcodex_session_prep_header_mode` key is no longer read or written and may linger harmlessly in storage), and it closes on Escape, on a press outside, and when Prep is left.
- **Open:** the four ribbon colours are CSS tokens (`--rb-*`) but their ink and shadow colours are set per ribbon in `css/styles.css`; a measured contrast check of the label on the gold ribbon is still to do.
- **Fix (2026-10-12):** `ribbon-drop` used to end on the resting length (`--rb-t2`), so a ribbon clicked while the cursor stayed on it snapped from t2 to the hovered t3 when the 0.7s animation finished. Its target is now `--rb-end` (default `--rb-t2`; `.ribbon.drop:hover` sets `--rb-t3`). Timing, easing and the unhovered path are unchanged.
- **Where:** `renderHeader()`, `RIBBONS`, `ribbonHtml()` and the Prep chrome functions in `js/app.js`; `.site-header`, `.header-inner`, `.ribbon*`, `.catalog-bar*`, `.prep-bar`, `.site-footer` and the `--hdr-h` / `--rb-*` tokens in `css/styles.css`; `--j2-header-h` fallbacks in `css/journey2.css`; `data/i18n.json` (`nav_catalog`); `tests/prep-session-control.test.js`, `tests/prep-notes.test.js`, `tests/journey-route-cutover.test.js`.

## PD-048: Journey is not offered on touch-only devices

- **Status:** Active (implemented 2026-10-09). Replaces the earlier "mobile / narrow layouts keep the same panel" note in the Journey toolbar decision: the editor is desktop/laptop with a mouse or trackpad (PD-018, PD-040, PD-045), so a phone no longer gets a broken copy of it.
- **Decision:** when `matchMedia('(pointer: coarse) and (hover: none)')` matches, `#/journey` (and `#/journey/env/<id>`) renders an explanation (title, one sentence, "Back to the catalogue") instead of the editor. Decided by input capability, never by width or user agent, so a narrow desktop window keeps the editor and an iPad without a mouse does not.
- **Decision:** the editor is never mounted there, so no `dhcodex_journey2_*` key is read, written or recovered; a saved map is untouched. The Journey ribbon stays in the header so the section is discoverable; the explanation lives on the page.
- **Also (QA round, same date):** an unknown `#/env/<id>` still drops the suffix but now shows a one-line "environment not found" toast; the catalogue empty state no longer suggests adding a stat block and shows one reset control, not two.
- **Not decided:** a read-only Player Preview for phones (view the revealed map, no editing) — possible later as its own feature.
- **Where:** `journeyUnsupportedHere()`, `renderJourneyUnsupported()` in `js/app.js`; `journey_unsupported_*`, `env_not_found` in `data/i18n.json`; `tests/journey-route-cutover.test.js`.
- **Amends PD-047 (counter vs ribbons, 2026-10-09):** at desktop widths the "Showing N of M" status stays on the first row right after the controls, but starts one ribbon width + the ribbon gap + `--s-7` further on (`margin-left` on `.catalog-bar .result-count`, divided by the bar's 0.9 zoom) **only while the bar is 981–1700px wide** — on a wider bar (e.g. 1920px) it has room and sits right after the controls with no offset — so it clears the current page's ribbon, which hangs down into that row (on a 1536 px window the ribbon spans x 934–1038 and the status now starts at x 1048). It is not wrapped to a second row (that made the sticky bar 32 px taller). Below the container breakpoint, where the controls wrap, the margin is 0. Journey's saved camera (a view preference, clamped to keep 120 px of the map on screen) and the Lists cover-first layout were checked and are by design.
- **Amends PD-047 (filter-row breathing room, 2026-10-29):** the sticky bar's vertical air is two tokens, `--bar-pad-top` / `--bar-pad-bottom` (`css/styles.css` `:root`, built from `--s-4`, `--s-1` and `--bar-zoom`, the single source of the bar's 0.9 zoom). Drawn, header → controls = controls → first card row = 16px (`--s-4`, the grid's own gap); the bottom token is 4px short because `#grid-wrap` keeps `--s-1` for a hovered card's lift. Never put a raw margin on a bar control for this.
- **Prep header on phones and small tablets (QA round, 2026-10-09):** up to 900 px the Prep header drops the brand mark (the Catalogue ribbon is home) and the session pill shrinks to its status icon and chevron (label and name stay in its accessible name), because the ribbons plus the sound and language buttons need 278 px (≈570 px with labels); the Items dice buttons wrap under 1100 px of panel width. Before, the Prep page scrolled sideways at 375 px and the language switch ran off the screen. A disabled environment checkbox (three already chosen) now carries the reason as a tooltip; list names are capped at 80 characters; toasts break long unbroken words.

## PD-049: Journey — illustrated Region Inspector header for every terrain

- **Status:** Active (implemented 2026-10-09). Extends the Forest / Drylands prototype to all terrains with horizontal artwork.
- **Decision:** the shared Region Inspector (`#j2-region-inspector`, opened from a placed hex or from a Hex Stock card's `i` button — one element, so one implementation) shows a decorative 960x540 WebP of the region's terrain behind its header: min-height 88 px, `center 25%` crop, dark left-to-right gradient for legibility, the original hand-drawn terrain icon, the unchanged title / meta / close button. Hex Stock cards, the vertical catalogue artwork and the hand-drawn icons are untouched and remain separate assets.
- **Decision (one map):** `REGION_ART` in `js/journey2-view.js` is the only terrain -> artwork map (exactly the eleven Journey terrains; `img/journey2/headers/<biome>.webp`, optional per-terrain `pos`). `applyArt()` sets `data-art` and the `--j2-art` / `--j2-art-pos` custom properties on a panel (`applyHeaderArt()` for the Region Inspector); the CSS holds one rule set, no per-terrain blocks. A fully overtaken region (`habitat.overtaken`, never the Shadowblighted badge alone) uses the dedicated `OVERTAKEN_ART` = `fully-shadowblighted` (`img/journey2/headers/fully-shadowblighted.webp`, 1280x480, `center 55%`; Stock card: `img/biomes/fully-shadowblighted-{300.avif,200.webp}`, the right 69% of the source; master in `img/biome-artwork-source/`); a failed image load leaves the plain ink header under the gradient.
- **Decision (Universal and Settlement):** Universal and Settlement are Environment-catalogue categories, not Journey regions (never generated, never in Hex Stock). Universal therefore needs **no** Journey artwork — its absence is intentional, not a missing asset. The Settlement illustration belongs to **Sanctuaries**: `SANCTUARY_ART` gives the GM-only sanctuary overlay (`#j2-sanctuary`, same `.j2-region-inspector` panel and `[data-art]` styling) the same illustrated header (`center 25%`). Purely decorative: no marker, position, discovery state, fog, Player Preview or print is touched, and the art is cleared when the overlay closes.
- **Decision (crops):** `center 25%` is the default; Aquatic, Wetland and Rolling use `center 40%` and Grassland `center 50%` (at 25% the plain is mostly sky). Compared at 25 / 40 / 50 % (screenshots in `qa/biome-headers/`, since removed; see git history before `f4d3287`). Forest and Drylands are unchanged.
- **Decision (meta line):** the region meta (`Region N · examples`) flows inline with no-break spaces around the dot, so the separator never starts a wrapped line.
- **Decision (readability):** the shared gradient was strengthened slightly in the text zone (0.82 at 54 %, 0.4 at 78 %, 0.1 at 100 %) for the bright Aquatic / Grassland / Drylands art; no per-terrain gradients. The prototype's dev-only `?hdr=` switch is gone.
- **Where:** `REGION_ART` / `SANCTUARY_ART` / `applyArt()` / `applyHeaderArt()` in `js/journey2-view.js`; the `[data-art]` rules in `css/journey2.css`; `img/journey2/headers/`; test `tests/journey2-header-art.test.js`.

## PD-050: Journey — biome artwork on Hex Stock region cards (A+ Refined)

- **Status:** Active (implemented 2026-10-09; the extended "A+ Refined" treatment became the permanent design 2026-10-12). Chosen from a current / A / A2 / B comparison (vertical art won), then from A / A+ / A+h / A+ Refined (A+ Refined approved).
- **Decision:** every Hex Stock region card for one of the eleven natural Journey biomes carries the Environment catalogue's vertical illustration (`img/biomes/<biome>-300.avif`, `-200.webp` fallback via `image-set()`), spread over the whole card and fading smoothly into the card's ink. A `::before` layer (`pointer-events: none`, `z-index: -1`) behind the unchanged content — no change to card size, padding, gap, panel width, controls or the hand-drawn icon tile. Card geometry is identical to the pre-artwork cards (measured, 0.0 px difference, before and after the prototype was removed).
- **Decision (mapping):** `applyStockArt()` in `js/journey2-view.js` only sets `data-art="<biome>"` (membership = `REGION_ART`, so Universal / Settlement keep the plain card; a fully overtaken region gets `data-art="fully-shadowblighted"`); the eleven biome `--j2-card-art` rules plus the fully-shadowblighted one live in `css/journey2.css`. No JS image URLs, no new assets, no storage, no query parameter.
- **Decision (Fully Shadowblighted card framing):** its Hex Stock card uses a dedicated 2.46:1 crop of the approved painting (`img/biomes/fully-shadowblighted-{300.avif,200.webp}`, cut from `img/biome-artwork-source/fully-shadowblighted.png`; the Region Inspector header keeps `img/journey2/headers/fully-shadowblighted.webp` untouched) so cliffs, rupture and spiral galaxy all read. It reuses the shared wash, mask direction and open-card fade; the only per-art overrides are a lighter wash (0.3), a higher mask tail (the painting's galaxy sits where the shared mask is near zero) and the framing (`cover` anchored low collapsed; full width shifted up on the open head row). No dedicated gradient layer.
- **Decision (readability):** two shared artwork-intensity profiles, no per-biome CSS. One ink wash (clear to 8 %, ramping to full strength at 16 %, held to 80 %, released by 94 %) sits over the art and one shared mask (opaque at the icon, 0.46 at 44 %, nearly gone from 72 %) lets the art go before the right-hand `#number`. Only the wash strength differs: **Dark** art (forest, wetland, frozen, underground) `--j2-wash-mid/end: 0.4 / 0.4`; **Bright** art (aquatic, rolling, grassland, tropical, drylands, mountain, badlands) `0.6 / 0.5`; aquatic's middle is `0.76` (its Shadowblighted badge sits on the brightest painting). The open card also fades the art vertically so the Place controls stay on plain dark ground.
- **Decision (completed regions):** a fully placed collapsed card draws the art at opacity 0.6 (0.92 otherwise) on top of the existing compact row and dimmed icon; the card itself, its text, status and controls are never faded.
- **Rejected:** horizontal crop (A2), full-card background (B), the original 96 px strip (A) and the un-refined A+ (one wash for every biome: dark art lost its colour, bright art lost contrast), and horizontal header art on the card (A+h; blurry, ~3x the bytes). The dev-only `?stockArt=` switch and its comparison scripts are gone; the parameter is ignored.
- **Where:** `applyStockArt()` in `js/journey2-view.js`; the `.j2-card[data-art]` rules at the end of `css/journey2.css`; verification `scripts/journey2/verify-hex-stock-art.js` (`--part shots|interact|extra|all`: real pointer drags, invalid drops, saved-data checks, keyboard focus, blocked artwork, a 15-card list) (results were in `qa/hex-stock-art-final/`, since removed; see git history before `f4d3287`).

## PD-051: Journey — the Route Planner's A and B pins can be dragged, and outrank the party marker

- **Status:** Active (implemented 2026-10-12). Amends PD-031 (pins were fixed once placed) and PD-045 ("the marker always has input priority").
- **Decision:** while the Route Planner is open, a press on the A pin (while choosing the destination and in the result) or the B pin (result only) drags that pin. It snaps from hex to hex, the routes follow it live, and releasing it keeps the new hex. Esc or a cancelled pointer puts it back where the drag began. A pin never lands on the other pin; off the map it keeps its last valid hex. Grab area: 18 px around the pin (it is a constant screen size).
- **Decision (priority):** a pin outranks the party marker, so A standing on the marker (the default, PD-045) is the pin that moves and the party stays. Anywhere a pin is not, the marker is still dragged as before. To move the marker that sits under a pin, leave the planner (Esc) first. No modifier key.
- **Decision (transience):** unchanged from PD-031 — no document write, no Undo entry, no storage; the drag is a planner state change (`moveEndpoint`) only.
- **Where:** `js/journey2-route.js` (`moveEndpoint`), `js/journey2-view.js` (`routePinAt`, `startRoutePinDrag` / `moveRoutePinDrag` / `finishRoutePinDrag` / `cancelRoutePinDrag`, the order in `onViewportDown`), `css/journey2.css` (`.is-route-pin-hover`, `.is-route-pin-dragging`), `data/i18n.json` (`journey2_route_live_pin_moved`), `tests/journey2-route.test.js`.

## PD-052: Journey — a shareable read-only player link (a snapshot of Player Preview)

- **Status:** Active (implemented 2026-10-12). Fulfils the "read-only Player Preview" left open in PD-048; amends PD-022 / PD-030 (collected Echoes), PD-031 (planner on the player page and in Player Preview) and PD-045 (the same marker and light). **Player copy:** a string may have a `<key>_pl` variant (`journey2_route_unknown_pl`, ...) written without the GM's vocabulary — "generated Terrain" / "Known terrain" become "unexplored" / "explored hexes", "GM only; nothing is saved" is dropped, the load error loses its developer wording. The view's `t()` picks it on the player page for every string and in the GM's Player Preview for the `journey2_route_*` strings players also read; a key without a variant is unchanged, and every variant needs both languages and the base key's placeholders. Known gap: no printed player map from a link.
- **Decision (what it is):** the GM copies a link from Player Preview; a player opens it — most often on a phone (PD-067) — and sees the map exactly as Player Preview shows it at that moment: fog, the revealed hexes' tiles, the party marker and its six lit neighbours, the sanctuary names the GM revealed, and collected Soul Echoes. It is a **snapshot** — a later change needs a new link; there is no server and no live sync.
- **Decision (the link):** everything is in the URL fragment (never sent to a server, so it is compatible with PD-003): a one-byte format version, then a compressed binary snapshot (base64url). Only data a player may already see is encoded — it is filtered like the player projection, so hidden hexes, regions and sanctuaries are not in the link at all. The decoder rebuilds a synthetic map document from the snapshot and runs it through the existing projection, perimeter and route code (spike 2026-10-12: the projection is byte-identical to the GM's). Target length: up to about 2000 characters (Discord without Nitro); a live campaign is a few hundred, half the map revealed about 2000, all of it 3-5 thousand. The GM's copy button shows the length and warns above 2000.
- **Decision (camera, format version 2, 2026-10-12):** the link also carries the GM's camera from the Player Preview it was copied in — the world point at the centre of the map and how much world width is on screen — so the player first sees the same spot at the same zoom (a different screen gets the same *width* of world, not the same scale; a fitted map stays "fit"). After that the player pans and zooms freely; nothing about the camera is saved. **Amended 2026-12-30, phones only:** when that width would leave a hex under 12 px (a link copied with most of the map in view), the page opens with hexes of 24 px instead: on the party if it is inside the GM's frame, else on the frame's centre; for a fitted map without a party, on the land the party knows (`Geo.phoneStart`). Fit still shows the whole map. A readable framing is never changed. Version 1 links (no camera) still open; the writer emits `2.<payload>`; an unknown version is refused with the "newer version" sentence.
- **Decision (first paint):** `#/map/…` boots on the same static map skeleton as the editor (`html[data-boot-route="journey2"]`), never the catalogue's card tiles.
- **Decision (fog first):** a collected Soul Echo (the static spent marker, PD-071) is drawn only on a **revealed** sanctuary hex; under fog nothing is drawn; an Available Echo is never drawn or encoded. Fog beats every other layer.
- **Decision (isolation):** the player page never reads or writes any `dhcodex_journey2_*` key (the view is mounted with no storage) and has no GM controls; "Back to the GM view", the fog brush, Undo / Redo and Print are not on it.
- **Decision (language):** a small RU / EN switch at the top right. Sanctuary names are stored in the English name-element tables and do not change with the language, so the link does not grow; only the interface strings are translated. The GM's language rides in the link as one bit and is only the default for a player with no saved choice.
- **Decision (touch):** touch support is added **only** for this page — one-finger pan, two-finger pinch zoom with the held point kept between the fingers, tap to pick (10 px tap slop instead of 4), pins with a 56 px grab area. The editor stays mouse-only (PD-048); `#/journey` is still not offered on a touch-only device.
- **Decision (Plan Route for players):** the player picks A and B (A defaults to the shown party marker); the same pure planner runs on the synthetic document, so a hex is **known** only if it is revealed and has a tile, or holds a printed sanctuary / Marrogate / Horizon icon. Fastest enters known hexes only; Shortest may cross the fog and then says "days unknown"; a fully overtaken region under fog does not exist for it. Points may be placed under fog. The details show hexes, travel days and the terrain breakdown but **not** the expected-encounter estimate. The route is the player's own transient state and is never part of the link. The GM gets the same tool in Player Preview.
- **Decision (GM side):** a **Player link** button in Player Preview (panel and rail) builds the link from the same document Player Preview draws (the party's light included, even mid-drag), puts this page's address plus `#/map/<link>` on the clipboard and always shows its length. Above 2000 characters a note warns that some chats cut longer links. If the clipboard is unavailable the link is shown in a read-only field, selected, to copy by hand; a success message appears only after a real copy. The button is absent from the player page.
- **Decision (language, wired):** the language switch on the player page is the site's own (same stored choice as every other page); the GM's language in the link is applied only when the reader has never chosen one, is not saved, and is offered once per visit.
- **Decision (errors):** a link that cannot be opened (empty, damaged or cut, a newer format version, another map template) shows a localized sentence and nothing else; the raw error goes to the console only. Decoding is strict and never throws.
- **Out of scope:** live updates, accounts, a password, a short-link service, editing on the player page, a printed player map from the link.
- **Where:** `js/journey2-share.js` (codec, snapshot, synthetic document), `js/journey2-projection.js` (`collectedEchoes`), `js/journey2-view.js` (`playerMode`, `copyPlayerLink`, touch, `routeIndex` from the projection), `js/route-utils.js` (`#/map/<link>`), `js/app.js` (`renderPlayerMapPage`, the header), `css/journey2.css`, `data/i18n.json` (`journey2_pl_*`, `journey2_share*`), tests `journey2-share`, `journey2-player-page`.

## PD-053: Journey — a stale tab never overwrites a newer saved map; a cancelled import keeps the editing context

- **Status:** Active (implemented 2026-10-09; Undo/Redo Audit 06, findings H-04 and H-03).
- **Decision (H-04):** the map lives whole in `dhcodex_journey2_map` and every tab keeps its own document and Undo history, so a second tab could silently overwrite a newer save. `Journey2Store` now remembers the raw text of the map key as it last read or wrote it; before every write it re-reads the key and refuses (`{ ok:false, reason:'conflict' }`) when it differs. The view checks the same thing before every edit path (`dispatch`, Undo, Redo, import, Start-empty, `replaceDocument`) and on `storage` events for the map key and window focus — never only on events.
- **Decision (what a conflict does):** the tab keeps showing its own map, read-only (`editLocked`), with a persistent banner (EN/RU `journey2_banner_conflict`) offering **Export backup** and **Reload this tab**. Nothing is merged, nothing is reloaded silently, the in-memory document and history are not discarded, and there is deliberately **no "overwrite anyway"**. Only a reload clears it (the new instance loads the latest valid map with empty history). It is sticky for the instance: view-preference writes (`dhcodex_journey2_ui`), import, Start-empty and edits can never clear it. The tab that saved first wins; the other one is the stale tab.
- **Decision (not a storage failure):** `conflict` is its own state (`saveState.status === 'conflict'`, `debugState().conflict`); quota/unavailable/corrupt behaviour and the recovery / previous-map backups are unchanged. An unreadable store is never a conflict.
- **Known limit:** a read-then-compare in front of `localStorage.setItem` is **not** atomic. Two tabs writing within the same few milliseconds can both pass the check (Chrome propagates localStorage between renderer processes asynchronously); the later write wins and each tab is warned by the `storage` event right afterwards, so the loser's edit survives in that tab's memory and is exportable, but the persisted map holds only one of them. Closing that window needs a cross-tab lock (Web Locks) around check+write, not done here. This is protection against ordinary stale-tab use, not collaborative editing.
- **Decision (H-03):** a cancelled import (and an import-validation error) changes nothing — document, storage, history, selection, open Region Inspector, camera and drawer all stay. The "a replaced map never keeps a stale inspector" cleanup lives only in `replaceDocument()` (the confirmed path), which also clears selection and history.
- **Where:** `js/journey2-store.js` (`isStale`, guarded `save`), `js/journey2-view.js` (`enterConflict`, `conflictBlocks`, `renderBanner`, `handleImportText`), `data/i18n.json`; tests `tests/journey2-conflict-guard.test.js`.

## PD-054: Header — the photographic fabric skin for the bookmark ribbons (default; `?ribbonSkin=css` opts out)

- **Status:** Default since 2026-10-12 (implemented 2026-10-12: Catalogue gold, Lists purple, Prep emerald, Journey crimson — all four; final QA passed). Extends PD-047; does not change it.
- **Decision (default, opt-out):** `data-ribbon-skin="fabric"` is set on `<html>` unless the query string has `?ribbonSkin=css`, which gives the original CSS ribbons (`?ribbonSkin=fabric` is still accepted and is the same as no parameter). It is a query parameter, not part of the hash, so it survives every route change. There is no settings control. The CSS ribbons stay as the fallback and are never removed.
- **Decision (paint only):** the skin swaps the *background* of `.ribbon-fab` and hides `.ribbon-cut` (the photo has its own stitched hem). Height transition, `ribbon-sway` / `ribbon-drop`, transform origin, drop shadow, swallow-tail `clip-path`, dim overlay, label and icon, hit area and reduced-motion handling are the originals, so the cloth moves and grows as part of the same element. Labels and icons stay live HTML (RU/EN, accessibility); nothing is baked into an image. A rule in this block may not set animation, transition, transform, height or clip-path (`tests/ribbon-fabric-skin.test.js`).
- **Decision (one continuous cloth):** each ribbon is two layers cut from ONE full-length photographed master in `img/ribbon-fabric-source/` (Catalogue `G-Banner-long.png`, Lists `p-Banner.png`, Prep `E-Banner.png`, Journey `C-banner.png`): a **body** (the top of the master, pinned at the top, never scaled vertically, taller than the longest ribbon plus spring overshoot, so a longer ribbon reveals more of the same cloth) and a **hem** (only the sewn swallow-tail band, pinned at the bottom, its top edge feathered into the body). No tiling, mirroring, warping, procedural folds or synthesised middle; each master keeps its own folds, weave and stitching. Never recolour one master to make another.
- **Decision (pipeline):** `scripts/generate-ribbon-fabric.js` (dev-only, needs `sharp`, offline) holds one `FABRICS` entry per ribbon: source, crop box, V depth, stitch offset, hem start, optional `purgeRadius`. Output is `img/ui/ribbon-fabric/<id>-body.webp` and `<id>-hem.webp` (lossless, 208 px wide = 2x the ribbon). The cut-out's matte colour is replaced by the surrounding cloth colour (alpha kept, so threads and edge irregularity stay); `purgeRadius` additionally clears isolated background specks (used for purple and emerald; the emerald cut-out has the same faint alpha haze). Adding a fabric = one `FABRICS` entry, one master, one CSS rule pair for `data-ribbon="<id>"`, and the test counts. Run the generator with just the new id (`node scripts/generate-ribbon-fabric.js prep`); the approved output of the other fabrics must stay byte-identical — check their MD5s before and after (verified when Prep and Journey were added). The emerald master's measurements: silhouette x 110..727, rows 71..1822, V apex 1691 vs corners ~1821 (depth 130), stitch ~34px above the edge; crop 624 px wide so the 729/730 flare is not clipped (0.16% scale difference to purple, invisible).
- **Crimson master (Journey):** `C-banner.png`, silhouette x 111..728 (flares to 108..733 at the hem rows), rows 73..1830, V apex 1693 vs corners ~1826 (depth 133), stitch ~34px above the edge; crop 629 px wide (0.96% scale difference to purple). Its cut-out has a bright red/pink alpha haze, cleaned by the defringe + `purgeRadius`. Colour is untouched: the four fabrics' colours are to be judged together in a later calibration pass.
- **Decision (build):** the masters are excluded from `dist/` (`scripts/build.js`); the site serves only the `.webp` layers.
- **Not done / known gaps:** a measured label-contrast check on purple; the skin has been checked in the browser at 1440 and 1280 wide, not on touch or phone widths (out of scope for the experiment).
- **Where:** `js/app.js` (the flag, next to `ribbonHtml()`), "Fabric ribbon skin" block in `css/styles.css`, `scripts/generate-ribbon-fabric.js`, `img/ui/ribbon-fabric/`, `tests/ribbon-fabric-skin.test.js`.

## PD-055: Journey — the GM can rename a generated sanctuary from its overlay

A pencil beside the sanctuary name in the overlay ("Change sanctuary name") turns the name into a text field holding the old name, fully selected; the pencil is replaced by a tick (save) and an X (discard), and either returns the view to the pencil (Enter / Esc do the same, and Esc never closes the overlay while editing). Saving is one Undo entry through the existing `setSanctuary` command (name up to `MAX_SANCTUARY_NAME`). An **empty name is valid**: the overlay title and the revealed map label show nothing (the projection already skips blank names). The edit state is transient — it ends on save, cancel, close or opening another sanctuary. Reroll still replaces the name; reveal/hide state is untouched.

## PD-056: Journey — the page names its campaign ("Journey to Horizon" / «Путешествие к Горизонту»)

A visitor arriving on `#/journey` (or a player on `#/map/<link>`) used to see an unlabelled hex map: the campaign was never named in visible text. The top of the side panel now carries a permanent two-line header (`.j2-about`): the campaign title (`journey2_about_title`) and a one-line purpose (`journey2_about_sub`, "Interactive campaign map"). On the player page the second line is the player-friendly `journey2_about_sub_pl` ("What your party knows of the map so far"), via the existing `_pl` mechanism (PD-052). The document title (`journey_title`) became "Journey to Horizon · campaign map". The nav tab stays the short "Journey" / «Путешествие».

- **Russian name:** «Путешествие к Горизонту», as on daggerheart.ru/frame/journey-to-horizon (see [docs/translation-glossary.md](translation-glossary.md)).
- **Not a brand:** the campaign name is a descriptive label of the map's subject, never part of the project's brand (see CLAUDE.md "Branding"); "Daggerheart" is not added to it.
- **Where:** `js/journey2-view.js` (`buildSurface`), `css/journey2.css` (`.j2-about*`), `data/i18n.json`; the title string is pinned in `tests/journey-route-cutover.test.js`. No author or publisher attribution was added (the source page names designers but no publisher; an attribution line is a separate decision).

## PD-057: Journey — an always-visible tool rail, a GM | Players segment and a Campaign menu replace the panel's toolbar

- **Status:** Active (supersedes the toolbar half of PD-040; PD-043's zones, pinned Generate and compact cards stand)
- **Date:** 2026-10-13
- **Why:** the panel's toolbar held eleven labelled buttons in six rows of changing widths, grouped by when each was added; a GM who knows the page still had to read every label. The frequent tools were mixed with once-per-campaign actions, and the rail was only a collapsed, unlabelled copy.
- **Decision (rail):** the rail is a permanent column left of the panel, and the panel collapses without touching it. Its buttons are the real tools (no proxies): **Party** (P), **Route** (R) and **Find Echo** (E) in fixed slots; in Player Preview the third slot becomes **Brush** (E) and a second group adds **Print** and **Link** (the placed-hex **Outline** is a Display-menu switch, Player Preview only); at the bottom sit the **Campaign** menu and, only while the panel is collapsed, the hexes-left count and a **Players** switch (V). Each button carries an icon, a one-word label and its key as a corner keycap (`aria-keyshortcuts`); the full explanation is the tooltip. Shared tools keep their slot between modes.
- **Decision (shortcuts):** P, R, E, V and [ (fold the panel) are matched by the physical key (`event.code`) so they work on a Russian layout; each just clicks the rail button, so every existing guard (hidden, disabled, locked, dialog open, typing) applies unchanged. Tab is never taken.
- **Decision (mode):** the panel header holds a two-state segment **GM | Players** (Players = Player Preview). It replaces both the old "Player Preview" button and the "Back to GM" button. The preview's panel shows only the hint, the mouse-button legend and the copy-by-hand link field.
- **Decision (Campaign menu):** the rare, whole-campaign actions live in one menu opened from the rail (the shared `.j2-menu` machinery, arrow keys, Esc returns focus): the **Biome colors** switch, **Place the nine Echoes**, **Remove Echoes** (red only on hover / focus, still confirmed and undoable) and **Create sanctuaries: N**. It is GM-only and hidden in Player Preview. The Locate tool stays on the rail because the GM uses it during play.
- **Decision (map bar):** Undo / Redo, zoom, the zoom readout and Fit are icon-only buttons in one bar floating over the map's bottom edge, right of the rail and the panel (`--j2-inset-left`). They are not part of the panel any more. Placement: with the panel folded the bar sits flush on the rail's left margin (`--j2-bar-left` = the side gap, since the rail only fills the top of the strip); with the panel open it sits right of it (`--j2-inset-left`); on a window shorter than 700px it keeps clear of the tall rail as well; between 641px and 710px an open panel leaves no room beside it, so the bar goes back to the left margin and the panel column stops above it.
- **Decision (icons):** one set — Lucide (ISC, lucide-static 0.468) inlined in `LI` in `js/journey2-view.js`, one 24px grid and one stroke (`.j2-li`) — for the rail, bar, segment, menu and the party / route / locate map chips. The party icon is the `sparkle` star that matches the marker on the map; likewise the Soul Echo icon and Find Echo are drawn in the same grid and stroke from the map's Echo marker (PD-071; Find Echo was `radar`), Remove Echoes `eraser` (not a trash can), sanctuaries `castle`, Campaign `scroll-text`.
- **Decision (player page):** `#/map/<link>` has no panel: a title chip over the map, the rail holds the one tool (Route), the bar holds zoom and Fit. On a phone (≤640px) the rail becomes a bottom bar with 52px targets and the keycaps are hidden on touch.
- **Not decided here:** no drag-to-reorder of the rail, no user-configurable shortcuts, no tool palette for the editor on touch devices (PD-048 stands).
- **Where:** `js/journey2-view.js` (`buildSurface`, `LI`, `railBtn`, `applyPreviewChrome`, `syncSideToggle`, `focusTool`, `onToolHotkey`), `css/journey2.css` (`.j2-rail`, `.j2-rb*`, `.j2-seg*`, `.j2-camp*`, `.j2-mapbar`, `.j2-li`), `data/i18n.json` (`journey2_rail_*`, `journey2_mode_*`, `journey2_menu_*`, `journey2_campaign_aria`), `tests/journey2-controls-panel.test.js`.

## PD-058: Journey — one button deletes every unplaced region

- **Status:** Active
- **Date:** 2026-10-13
- **Why:** generating regions in bulk leaves a long stock of untouched cards; deleting them one by one (each with its own dialog) was tedious.
- **Decision:** a small trash button sits in the Hex stock header beside the count; it is hidden while no region is fully unplaced. "Unplaced" means a region with **no** placed hex — a partly placed region stays. A confirmation dialog states the count; Cancel is the default focus. The deletion is one atomic model command (`deleteUnplacedBatches`), so one Undo restores all of them. It never touches tiles, Fog, Echoes or sanctuaries.
- **Where:** `js/journey2-model.js` (`deleteUnplacedBatches`), `js/journey2-view.js` (`confirmClearUnplaced`), `data/i18n.json` (`journey2_clear_unplaced*`), `tests/journey2-inspector.test.js`.

## PD-059: Journey — the camera is bounded to the map (24 px slack) and zooms out no further than Fit

- **Status:** Active (amends the "clamped to keep 120 px of the map on screen" note in PD-047's amendment)
- **Date:** 2026-10-13
- **Why:** zooming out around a corner hex left the whole map in one corner of an empty brown viewport — the old clamp only kept 120 px of the map visible, and minimum zoom was 0.8 × Fit.
- **Decision:** per axis, inside the area the left sidebar/rail and the open diagnostics drawer leave free: a map smaller than the area is **centred**; a larger one may never leave more than **24 px** of empty space beside its edges. Minimum zoom is exactly **Fit**. Cursor-anchored wheel/pinch zoom is unchanged; the bounds correction is applied on top.
- **Where:** `js/journey2-geometry.js` (`clampCamera`), `js/journey2-view.js` (`minScale`, `setCamera`), `tests/journey2-geometry.test.js`.

## PD-060: Journey — the screen map is sepia by default, with a "Sepia map" switch

- **Status:** Active
- **Date:** 2026-10-13
- **Why:** the Old Valloren raster is black line art on pure white, which glared against the dark UI and clashed with the atlas look. A first version (parchment ground only) left the overlay's white tile covers and glyph halos as bright patches on the paper and could not be turned off; both were fixed the same day.
- **Decision:** on screen only, `.j2[data-sepia]` gives `.j2-world` a parchment ground (`--j2-paper`) and draws `.j2-base` with `mix-blend-mode: multiply`, so white becomes paper and the ink stays. Everything the overlay paints white to hide or lift the raster (tile cover, glyph halo, Shadowblight halo, party halo, sanctuary-label stroke) takes the paper colour too. The look is pure CSS: the raster file, its hash, the template, the print path (`js/journey2-print.js` / `.j2-pp-svg` draw the untouched raster, black and white; the sepia rules are scoped to `.j2-overlay` and never match it) and every stored/shared datum are unchanged.
- **Follow-up (2026-10-14):** hard-edged opaque boxes still showed as lighter rectangles / flattened hatching. The glyph lift is now a blurred (feathered) patch drawn below the tint, and the printed-label cover (MARROGATE, HORIZON) was removed altogether: a placed hex is a translucent wash over the finished map, so the lettering shows through it like the rest of the artwork.
- **Switch:** a "Sepia map / Сепия" item in the GM's Campaign menu beside "Biome colors", default ON, stored as `sepiaMap` in `dhcodex_journey2_ui` (a view preference like `showBiomeColors`; a non-boolean falls back to ON). The preference also governs Player Preview; the shared `#/map/<link>` page has no storage and is always sepia.
- **Where:** `css/journey2.css` (`.j2[data-sepia]`), `js/journey2-view.js` (`toggleSepia`), `js/journey2-store.js`, `data/i18n.json` (`journey2_sepia_*`), `tests/journey2-biome-tint.test.js`.

## PD-061: Prep — the item browser's Gallery / Compact view is remembered

- **Status:** Active
- **Date:** 2026-10-13
- **Why:** the toggle only changes density, not what is shown, and a GM who prefers Compact had to re-pick it on every visit. It was "transient" by default, not by a product decision.
- **Decision:** `prepUI.itemViewMode` is stored globally (not per Prep session) in its own key `dhcodex_prep_item_view` as the bare JSON string `"gallery"` or `"compact"`, via `SafeStorage` (`validators.prepItemView`; anything else falls back to Gallery). Written on every toggle. Filters, search and dice rolls stay transient.
- **Where:** `js/app.js` (`LS_KEYS.prepItemView`, `setItemViewMode`), `js/safe-storage.js`, `tests/storage.test.js`.

## PD-062: Journey — a "Regions" display switch draws one icon per region, as in the book
- **Status:** Active (experimental; default OFF)
- **Date:** 2026-10-14
- **Why:** the printed book marks a region with ONE symbol (plus its terrain dots), not one per hex; the map reads far cleaner that way.
- **Decision:** a "Regions / Регионы" item in the GM's Campaign menu beside "Biome colors" (a display preference `regionIcons` in `dhcodex_journey2_ui`, default OFF; no command, no history, no document write). When ON, every region (per edge-connected piece of its DRAWN hexes) gets one symbol on the hex nearest the piece's centre of mass that has room for the glyph (pure `Geo.pickRegionIconCells`); the other hexes keep their Biome tint and Shadowblight X (on screen the X is the living shadow, PD-072) but carry no symbol and no per-hex outline — the thick region outline is the only line. The same rule serves every view: the GM draws all of a region's hexes, Player Preview and the player page draw only the revealed ones, so a region with one revealed hex shows its own icon (with its dots) there, and from two connected revealed hexes on they share one icon (its position follows the revealed part as more is revealed). Two revealed patches that do not touch never share an icon.
- **Players:** the projection's overlays carry an anonymous `region` number (first appearance in cell order, never an id) so the renderer can group them. Player Preview follows the GM's switch; the player link carries it as flag bit 4 of format version 3 (3 = 2 plus this flag; 1 and 2 are still read and mean "off"), so the page draws exactly what Preview showed.
- **Not changed:** the player map print (PD-028) still draws one symbol per hex.
- **Where:** `js/journey2-geometry.js` (`pickRegionIconCells`), `js/journey2-view.js` (`overlayMarkup`, `toggleRegions`), `js/journey2-projection.js`, `js/journey2-share.js`, `js/journey2-store.js`, `data/i18n.json` (`journey2_regions_*`), `tests/journey2-region-icons.test.js`.

## PD-063: Journey — Player Preview fog looks like the book's: flat grey, fine grain, feathered edge
- **Status:** Active (refines the look from PD-020/PD-024; the "translucent, nothing cut out, no animation" rules stand)
- **Date:** 2026-10-14
- **Why:** the printed book draws unexplored ground as a flat mid-grey with a faint grain, the base map still faintly legible through it, and the lit area ends in a soft, bleeding edge — not a diagonal hatch with hard hex borders.
- **Decision:** the Player Preview veil (`#j2-fog-player`) is a flat grey wash (`#707070` at 0.68) with a 4 px hairline grain, blurred by one SVG filter (`#j2-fog-soft`, σ = 6 world px) so the revealed area glows softly into the fog. The blur is the only filter allowed in fog CSS (`tests/journey2-fog.test.js`). The GM view's subtle hatch, the print (no fog at all, PD-028) and the projection are unchanged.
- **Where:** `js/journey2-view.js` (`buildFogLayer`), `css/journey2.css` (`.j2-fogp-*.is-player`, `.j2-fog-veil`).
- **Addendum (2026-10-15):** the printed title, compass and scale lettering are the one exception to "nothing cut out": the veil leaves them clear as plain rectangles (the template's `decorativeAreas` padded by half a hex, overlaps merged into disjoint slabs because the veil is even-odd) instead of the old hex-shaped holes, whose zigzag glow looked ragged around the lettering. The lettering stays unfogged, not re-drawn above the veil.

## PD-064: One overlay behaviour — sticky modal header on every page

- **Status:** Active
- **Date:** 2026-10-14
- **Decision:** Every `.modal-header` (title, tier pills, actions and the close ×) is `position: sticky; top: 0` inside the scrolling overlay, on all routes and widths, instead of a Journey-only floating "close dock" outside the card. The same card no longer behaves differently per route; the × never scrolls out of reach and never hangs outside the card. Backdrop click and Escape still close it as a complement.
- **Where:** `css/styles.css` (`.modal-header`), `js/app.js` (`openDetailOverlay`), `js/soundboard-ui.js` (`position()`).
- **Amended by PD-080 (2026-10-21):** at <=640px the environment card pins only a slim bar; the name and tier row scroll.
- **Addendum (2026-10-14):** the detail card's bottom "Add to…" button and the expanded destination dialog (Current Prep row + Lists) are removed: the sticky header always carries the same `[Prep][bookmark]` pair as every catalogue card, with state visible on the icons. The footer is now biome at the start, source at the end (wrapping, left-aligned ≤480px). The bookmark popup stays list-only.

## PD-065: Player page — title and legend live in the panel; Legend is a rail tool

- **Status:** Active
- **Date:** 2026-10-14
- **Why:** the player page's title floated over the map as a chip and its zoom bar hung off the rail with a gap; players (mostly on a phone) also had no key to the map's marks. The page reuses the GM view's own components (design.md: no new panel widths or patterns) and spends no vertical space on a header.
- **Decision:** `.j2-side` stays on `#/map/<link>` as title + one-line purpose (`journey2_about_*_pl`) + a **legend** (party, sanctuary, Shadowblight, collected Echo, unknown ground) + controls hint. A labelled **Legend** tool in the rail (icon `info` — the system's help glyph, key I) folds it; Escape closes it. Desktop: open at load (folded up to 900px since 2026-12-30, PD-147); the zoom bar is the same horizontal bar as the GM view's, right of the legend (amended by the Journey UI unification pass — it was a column under the rail). Phone (≤640px): the bottom bar of labelled tools (Route, Legend), the legend opens above it at map width and starts folded, the map bar keeps only Fit (a pinch zooms). The state is never stored (the page touches no storage).
- **Where:** `js/journey2-view.js` (`buildSurface`, `isPhoneWidth`, `syncSideToggle`, `onToolHotkey`), `css/journey2.css` (`.j2-legend*`, `.j2[data-player]`), `data/i18n.json` (`journey2_rail_legend`, `journey2_legend_*`), `tests/journey2-player-page.test.js`.

- **Addendum (2026-10-14):** the legend's glyphs are the map's own, not look-alikes: the party star and Shadowblight X reuse the map's drawing code and classes' values (`partyStarPath`, halo + ink; since PD-072 the Shadowblight and Fully Shadowblighted rows show the screen FX swatches instead, the X / skull only where the FX cannot draw), the Echo is `ECHO_CRYSTAL` with the map's gradients, "unknown" is the Player Preview veil's grey, and the sanctuary is the printed icon itself — a transparent ink crop of mk-001 from the base map (`img/journey2/legend-sanctuary.webp`). All sit on the same parchment tile as a region card's symbol. If a map glyph changes, change it here too.
- **Addendum 2 (2026-10-14):** players rarely read the book and the GM announces each new hex's biome aloud, so the legend also explains the terrain dots ("Terrain: 1–4 dots, days to cross a hex" — the number behind the route planner's days) and lists, under "Biomes on your map", **only the biomes already on the revealed map** (symbol + name, `renderLegendBiomes`, rebuilt on every preview render and language change; hidden when none; the fully shadowblighted state is named like the rest). No full 12-biome table.
- **Addendum 3 (2026-10-14):** the biome list is two columns of 24px tiles (all twelve fit without scrolling in a ~440px-tall panel); the controls hint is shown only on touch / ≤640px (`.j2-legend-touch`; the mouse variant and its key are gone); the legend scrolls with the Region Inspector's soft edge cue. Biomes stay open by default — folding them would hide what the GM has just announced.
- **Addendum 4 (2026-10-14):** the two Shadowblight states that a picture alone does not explain carry a one-line meaning, always visible (no tooltip: a phone has no hover) — the X ("The habitat has been corrupted by fallen stars.") and the fully shadowblighted biome ("The entire region has been completely overtaken and is nigh impossible to traverse."), which is a full-width entry in the biome list. Russian wording follows the d20 habitat table on daggerheart.ru/frame/journey-to-horizon («искажён павшими звёздами», «весь регион полностью захвачен порчей и пройти через него почти невозможно»).

## PD-066: Journey — a Display menu holds Biome colors, Sepia map and Regions in every view; the link carries the GM's choice as defaults
- **Status:** Active (supersedes the "Biome colors / Sepia / Regions in the GM-only Campaign menu" placement of PD-057, PD-060 and PD-062; their behaviour stands)
- **Date:** 2026-10-15
- **Why:** the three switches change only how the map looks, yet sat in the GM-only Campaign menu beside the whole-campaign actions (Soul Echoes, sanctuaries). That hid them from Player Preview — where the GM judges what players will see — and gave the player page no say at all.
- **Decision (menu):** one rail menu, **Display / Вид** (`data-j2-menu="display"`, the shared `.j2-menu` machinery, a Lucide `sliders-horizontal` icon), holds **Biome colors**, **Sepia map** and **Regions**. It is visible in the GM view, in Player Preview and on the player page (`#/map/<link>`); it sits directly above Campaign (which keeps only Echoes and sanctuaries and stays GM-only). On the phone bottom bar of the player page the menu opens upward. Choosing an item keeps the menu open.
- **Amendment (2026-11-10, GM view):** the one-surface rule now holds on desktop too — opening a rail menu (Display / Campaign) folds the GM panel away first (the existing slide animation), and reopening the panel closes the menu; before, the Campaign menu opened underneath the panel.
- **Decision (what each controls):** Sepia and Regions are as before (PD-060, PD-062). **Biome colors** now also governs Player Preview and the player page: the preview's projection is built with `{ biomeTint: showBiome }`, so players see the tint exactly when the GM's preview does. The print is unchanged (never tinted, PD-028).
- **Decision (persistence):** the GM view and Player Preview use the stored view preferences (`dhcodex_journey2_ui`: `showBiomeColors`, `sepiaMap`, `regionIcons`), unchanged. The player page still never touches storage: it starts from the link's values and keeps a viewer's change for that page load only (a reload returns to the GM's defaults).
- **Decision (link format 4):** the share format gains two flag bits in the existing flags byte — bit 5 sepia on, bit 6 biome colors on (`snap.sepiaMap`, `snap.biomeColors`, both default on) — so a link costs no extra byte. Version 4 is written; 1–3 are still read, and a link older than 4 reads as sepia on and biome colors on, which is how the page always drew them. Formats 1–4 are frozen.
- **Not decided here:** no stored viewer preference on the player page (a separate key would need its own decision), no new display switches, no change to what the projection reveals — a toggle only changes how already-revealed cells are drawn.
- **Where:** `js/journey2-view.js` (`buildSurface`, `toggleSepia` / `toggleRegions` / `toggleBiomeColors`, `renderTiles`, `copyPlayerLink`, `focusTool`), `js/journey2-share.js`, `css/journey2.css` (`.j2-disp`, the `.j2[data-player] .j2-camp` rules), `data/i18n.json` (`journey2_rail_display`, `journey2_display_aria`), `tests/journey2-controls-panel.test.js`, `tests/journey2-share.test.js`.

## PD-067: Player page — phones are the primary platform; mobile quality is a requirement

- **Status:** Active
- **Date:** 2026-10-15
- **Why:** the GM shares `#/map/<link>` in a chat (PD-052) and most players open it on a phone, usually in portrait, one-handed, mid-session. The GM editor stays desktop-only (PD-048); the player page is the opposite — it is the one Journey surface where mobile is the *first* target, not an afterthought. PD-052's wording "a computer or a tablet" and PD-065's "players (mostly on a phone)" are refined here: the phone is the primary device.
- **Decision:** the player page (`Journey2View` in `playerMode`) must be designed, built and verified **phone-first**. Any change that touches it is checked at 375px and 360px portrait, a short landscape phone, and then tablet and desktop — in English and Russian — before desktop polish. In practice:
  - The page fits the viewport with no sideways scroll and no clipped control; the map gets as much of the screen as possible (panel folded by default on a phone, PD-065).
  - Touch is a complete input, not a fallback: one-finger pan, two-finger pinch, tap to pick, drag pins (PD-052); targets are at least 44px (56px grab for pins) and nothing relies on hover, a right-click, a hotkey or a tooltip (the legend's meanings are always visible, PD-065 addendum 4).
  - Respect the phone chrome: `viewport-fit=cover` safe areas for the bottom tool bar, the dynamic browser toolbar (use `dvh`-style sizing, not a fixed `100vh`), and no page-level scroll or pull-to-refresh fighting the map pan (`touch-action` on the map).
  - Text stays readable at phone size (no sub-12px copy; Russian strings checked for wrap and clipping); overlays and the legend are bottom-anchored and reachable by thumb.
  - Weight and first paint matter on a mobile connection: the link is a fragment (no request), and the page must not load GM-only code paths or heavy assets it does not draw.
  - A new feature on the player page ships with its phone behaviour, or it does not ship there.
- **Not decided here:** a phone version of the GM editor, printing from a link, or an installable / offline player page.
- **Where:** `js/journey2-view.js` (`playerMode`, `isPhoneWidth`), `css/journey2.css` (`.j2[data-player]`, ≤640px rules), `tests/journey2-player-page.test.js`; QA: [docs/manual-qa.md](manual-qa.md) "Shareable player link", sub-list "Phone-first".

## PD-068: The catalogue's filters live in the address, so a filtered view can be shared
- **Status:** Active
- **Date:** 2026-10-15
- **Why:** search, Rank, Type, Biome and Source filters were transient state only. A GM who narrowed the catalogue to "Rank 2, forest" could not send that view to anyone, and a reload or an accidental navigation lost it. Found in exploratory testing; not covered by any earlier decision.
- **Decision (format):** the catalogue route carries them as a hash query: `#/?q=wolf&tier=1&tier=2&type=social&type=region&biome=forest&src=Court%20%26%20Shadow`. Keys: `q` (search, at most 200 characters), `tier` (1–4), `type` (a type id, or `region` for the Region pill), `biome` (a biome id), `src` (the English source name, exactly as in the data). A group repeats its key — never a comma list, because source names contain commas. The language-independent ids are used, so a link opens the same view in RU and EN. The query is canonical (fixed key order, each group sorted, each value encoded once) and omitted when nothing is active, so an unfiltered catalogue stays at `#/`.
- **Decision (open card):** an environment overlay stays a suffix after the query: `#/?tier=1&biome=forest/env/bastion`, so a shared card link reopens on the same filtered catalogue and closing the card returns to it. An encoded `/` can never fake the suffix.
- **Decision (direction of flow):** the address follows the state. A filter change rewrites it with `history.replaceState()` — no history entry, no `hashchange`, and the search is written after its existing debounce. An address that arrives carrying a query (a link, Back/Forward, a pasted address) is adopted into `state.filters`. An address with **no** query leaves the filters as they are, as before — the Catalog ribbon keeps them — and the address is then rewritten to show them; "Clear filters" is the way to clear them. *Amended 2026-11-30:* the brand is "home" and opens the bare catalogue with every filter cleared (commit `5fe86a8`); the Catalog ribbon still keeps them.
- **Decision (untrusted input):** parsed and built only in `RouteUtils.parseCatalogQuery()` / `buildCatalogQuery()` (the one decoder, PD-spirit of "Hash routing"). Each bad piece (a rank outside 1–4, an undecodable value, an unknown key) is dropped alone; a query over 1000 characters is ignored whole; at most 40 values per group. The app keeps only types and biomes it knows, and the existing `renderToolbar()` pruning drops a source the catalogue does not have — the address is then repaired to match.
- **Not decided here:** Lists (`#/lists/<id>`) keep their transient filters and write nothing to the address; the Prep pickers, the "Show more" count, scroll position and the open filter disclosure are not part of the address; no new setting or UI.
- **Where:** `js/route-utils.js` (`parseCatalogQuery`, `buildCatalogQuery`, `baseHash`, `parseRouteHash`), `js/app.js` (`adoptRouteFilters`, `syncFiltersToUrl`, `sameBase`, the `hashchange` handler, `renderGrid`), `tests/routing.test.js`.

## PD-069: Player page — a viewer can hide the party marker from the Display menu

- **Status:** Active (implemented 2026-10-16). Extends PD-066 (Display menu) and PD-052 (shareable player link); touches PD-045 only in what the player page draws.
- **Why:** the star is drawn above every other symbol (PD-045), so on a phone it can cover a sanctuary icon, an X or an Echo crystal that the player wants to read.
- **Decision:** a fourth Display item, **Party marker / Маркер отряда**, exists **on the player page only** (hidden in the GM view and Player Preview, where the rail's own Party tool does this job). It hides or shows the drawn star. It is on by default, so a link looks exactly as before.
- **Decision (what it does not do):** the seven lit cells stay revealed — they are already in the snapshot and hiding the star never closes the map. Route Planner point A still follows the projection's party, not the star's visibility.
- **Decision (persistence):** a display switch for this page load only: no storage, no link flag (format 4 stays frozen), a reload returns to shown. The GM chooses whether the party is in the link by hiding the marker in Player Preview before copying it.
- **Where:** `js/journey2-view.js` (`showPartyMark`, `togglePartyMark`, `paintPartyMarker`, `updateFogUi`), `data/i18n.json` (`journey2_party_mark_*`), `tests/journey2-controls-panel.test.js`.

## PD-070: Journey — destroyed sanctuaries (five printed sanctuaries burnt out), visible to players on revealed hexes and in print

- **Status:** Active (implemented 2026-10-16). Sits beside PD-022 (Soul Echoes: same "one button, random, GM campaign data" shape) but differs on the player side; extends PD-023 (a destroyed sanctuary may still have a generated settlement), PD-027 (its name can still be revealed by hand), PD-028 (the print keeps it) and PD-052 (the link grows to format 5).
- **Why:** the campaign's Old Valloren may have lost some of its refuges; the GM wants a few of the 56 printed sanctuary icons to read as burnt-out ruins the party finds, without changing the printed icon.
- **Decision (what it is):** `doc.destroyedSanctuaries = { anchorIds: [...] }` — at most **five** distinct `kind: "sanctuary"` stable ids (never Marrogate / Horizon), sorted. Optional with a default (missing = none, `schemaVersion` stays 1; a backup *with* the field is rejected by an older build as an unknown field). It is independent of generated settlements (`doc.sanctuaries`), needs none, and uses no new storage key.
- **Decision (never both):** a sanctuary that holds a Soul Echo can never be destroyed and the reverse. The model enforces it both ways — the validator rejects a document with an overlap, `setDestroyedSanctuaries` refuses an Echo id (`destroyed-with-echo`) and `setSoulEchoes` refuses a destroyed id (`echo-on-destroyed`). The two planners cooperate: `planSoulEchoes(ctx, rng, exclude)` cuts its nine west-to-east bands from the sanctuaries that are not destroyed, `planDestroyedSanctuaries(ctx, rng, exclude)` draws from those without an Echo. Each button leaves the other set untouched.
- **Decision (how it is placed):** one button in the Campaign menu's third group, **Generate 5 destroyed sanctuaries / Создать 5 уничтоженных убежищ**, and **Remove destroyed / Убрать уничтоженные**. Five is a constant (no number to choose) and there is no manual "destroy / restore" on a single sanctuary. Unlike the Echoes the five are a plain random draw with a minimum separation (16 % of the sanctuaries' bounding-box diagonal, bounded retries, best attempt wins) — ruin is not "evenly spread west to east". One command = one Undo entry, Redo never re-rolls; replacing asks first (Cancel focused), removing asks first.
- **Decision (look):** every destroyed sanctuary on the screen map (GM view, Player Preview, player page) is the procedural canvas effect of `js/journey2-ruin-fx.js` (see the V2–V4 entries below; rolled out to all ruins 2026-10-16): fire on the printed icon (the icon is never touched) — one tall blaze by the central tower, lower, uneven pockets that now and then die down and flare up, dark gaps between them — and a smoke plume the wind carries up and to the right over the two neighbouring hexes; fixed map colours; one still frame under `prefers-reduced-motion`. The original CSS-animated SVG look (flickering tongues, embers, wisps) is retired on screen; its still black-and-white drawing remains the print (below) and the on-screen fallback where canvas is missing, and the legend swatch keeps the static gradient tongues. The layer `data-j2-g="ruins"` sits above the fog (like the Echoes), is pointer-transparent and `aria-hidden`.
- **Prototype V2 (2026-10-16, approved; history):** the SVG-blob look (V1 and the first prototype) was retired as a technique: stacked translucent shapes can only read as separate balloons. The prototype ruin now renders a per-pixel **smoke density field** and a small fire on two Canvas 2D textures (`js/journey2-ruin-fx.js`, pure core + one throttled shared rAF loop, off-screen instances skipped, a single still frame under `prefers-reduced-motion`): domain-warped fractal noise advected up and right over time, a widening drifting envelope that merges three chimney sources, charcoal base to warm grey aloft, ragged top, volumetric self-shading, fire underlight on the smoke; flame tongues with noise-eroded silhouettes, a deep red castle glow, flickering window combustion points, rare embers. Procedural only (no assets, no services); the canvases sit in pointer-transparent `foreignObject`s inside the same icon-centred group, so map space, camera, fog, visibility and clicks are untouched. `RUIN_V2_COUNT = 1` still limits it to the FIRST ruin of the screen layer for comparison; the print and the legend never use it; without canvas the old SVG ruin is drawn. On approval: set the count to all, retire the old tongues/puffs on screen, keep the print drawing.
- **Decision (per-glyph fire, 2026-10-19):** the five are still drawn from all 56 printed sanctuaries, and the fire now fits whichever icon it lands on. `js/journey2-ruin-fx.js` keeps one layout per `glyphClass` (`LAYOUTS` G1–G7: flames, hot windows, smoke sources and the roof line `srcY`, underlight centre, embers; G1 is the original hand-tuned one, an unknown class falls back to it), the model's `ctx.sanctuaries[].glyph` carries the class, the screen group has `data-glyph`, the print model's `ruins[]` carry `glyph`, and the print's static flame is derived from the layout (`stillOf`; G1 keeps its hand-drawn one in the view). Restricting ruins to the 12 G1 icons was rejected: players would learn that only the two-dome castles burn. The fire canvas grew to y -28..28 for the tall spires.
- **Decision (who sees it):** the GM view shows all five always. **Player Preview and the player page show a destroyed sanctuary only while its own hex is revealed** (hand-revealed or lit by the party marker — fog wins; how many exist is never emitted): the projection's `destroyedSanctuaries` is the only source, so the layer is rebuilt, not CSS-hidden. The legend's "Destroyed sanctuary" line exists only while one can be seen, so it never says such places exist. The overlay of a destroyed sanctuary with a generated settlement carries a small GM-only "Destroyed" note; the name-reveal button still works (a revealed name reads as the ruin's name).
- **Decision (print):** the black-and-white print **keeps** the revealed destroyed sanctuaries (the print projection blanks only Echoes): static white tongues with a fine black outline and core, and a wavy dashed smoke strand, drawn before the labels; hidden ones are absent like every hidden thing in the print. A ruin is on every page its glyph box touches (`ruins: [{ id, x, y }]` in the print model; the page clips it).
- **Decision (link):** format **5** appends `varint count + sanctuary indexes` (at most five, distinct, never an Echo sanctuary) after the Echoes; formats 1–4 still read (no ruins), a version-4 reader never sees a 5. The snapshot carries only the revealed ones, so a link never reveals a hidden ruin or the count.
- **Explicitly excluded:** a chosen count, manual per-sanctuary toggles, a mechanical effect (it is narrative only — the sanctuary hex is still "known" for the Route Planner), a toggle to hide the flame on the player page, Marrogate / Horizon, and showing a destroyed sanctuary on a hex the players have not revealed.
- **Where:** `js/journey2-model.js` (`validateDestroyedSanctuaries`, `planDestroyedSanctuaries`, `setDestroyedSanctuaries`), `js/journey2-projection.js` (`destroyedSanctuariesOf`), `js/journey2-share.js` (format 5), `js/journey2-print.js` (`ruins`), `js/journey2-view.js` (`ruinMarkup`, `renderRuins`, `placeDestroyedSanctuaries`), `css/journey2.css` (`.j2-ruin*`), `data/i18n.json` (`journey2_*ruin*`), `tests/journey2-destroyed-sanctuaries.test.js`.
- **Prototype V3 fire (2026-10-16):** smoke V2 approved and untouched. Thin horizontal orange strokes came from the old fire pass: in the band just above a tongue's tip the vertical factor (1 − v^1.35) and the width factor (1 − u²) were both negative and multiplied to a positive heat across the whole bed width — a bug, not a compositing/texture effect (smoke-only and fire-only renders isolated it). The fire is now several tapering tongues per pocket in the castle's openings (gaps between the legs, arch, tower window, dome crack), bent by advected noise and eroded by fast fine noise toward the tip, deep red → dark orange → amber with a very small hot yellow-orange core, bounded local glow; every term is clamped before multiplication (regression test). Embers, smoke and underlight unchanged.
- **Prototype V4 fire — procedural with level of detail (2026-10-16):** V3 failed at map scale for measured reasons: at 100 % its whole fire was ~55 CSS px² of solid flame split over seven 2–5 px pockets, its noise drew sub-pixel detail (aliased into shimmer by a 3.3× canvas downsample) and its colours were darker than the parchment (median luminance 0.14 against ~0.80), so it read as orange specks, not light. V4 is designed for the map at 100 % (1 unit = 1.2 CSS px), not for a close-up: five large flame clusters placed on the castle itself — a blaze rising out of the gap between the buildings to the tower's height, the domed hall burning between its legs, flames climbing the tower's right side, at the hall's left wall and in the arch — each a burning bed plus a few tongues UNITED into one connected mass (broad merging foot, snaking noise-bent axis, sharp torn tips, ragged foot line), plus one very hot window. Shape (opacity) and temperature (colour) are separate: a dark saturated red rim separates the silhouette from the paper and a hot amber-to-yellow core sits low on the axis (≈ 600 CSS px² of solid flame at 100 %, about a third of it lighter than L 0.5). **Level of detail** follows the real on-screen size (`lodOf`, CSS px per unit): at 100 % and below the tongues are wider and barely eroded and no noise feature is smaller than about two screen pixels; from ~135 % the contours get finer, the tips tear and two detail flames (through the dome, off the tower roof) fade in, fully from ~225 %. The fire canvas is re-sized to the device pixels it covers (`firePpu`, 2–6 px/unit; a zoomed-in fire draws at 15 fps). The flames are now drawn **in front of** their smoke (its dark base is what makes them glow); the smoke itself is byte-for-byte V2. On-screen culling and the scale come from the ruin group's `getScreenCTM()` — `getBoundingClientRect()` inside the camera-scaled SVG ignores the camera's CSS scale in Chromium, which had silently frozen the V2/V3 prototype at most camera positions. V3's clamp-before-multiply rule and its stroke regression test stay (now at four scales).
- **V4 fire distribution (2026-10-16):** V4 is the approved visual base (algorithm, colours, animation, smoke and effect size unchanged); only the distribution was corrected so it no longer reads as a continuous wall of fire. One tall blaze by the central tower (unchanged: same height, ~234 CSS px² at 100 %); lower, uneven pockets to its left and right (inside the hall, at its left wall, in the arch, up the tower side) with the castle's dark ink showing between them. Measured at 100 % on a DPR-2 screen, averaged over time: solid flame 606 → ~474 CSS px² (−22 %), the secondary pockets 372 → ~240 (−35 %), separate masses 3 → ~6. Each FLAMES entry now carries its own bed and a `breathe` amplitude: every secondary pocket, on its own slow noise clock, now and then dies down to a small ember (same heat and colour, lower and narrower) for a few seconds and flares up again — roughly 10–20 % of the time each, never in step; the blaze never does.
- **Rollout (2026-10-16):** V4 (with the corrected distribution) is approved and drawn on every destroyed sanctuary the viewer may see; `RUIN_V2_COUNT` and the old screen tongues/puffs/embers and their CSS animation are gone; the print drawing is unchanged. To keep five live ruins cheap, both canvases follow the device pixels they cover: the smoke keeps its designed 2 px/unit wherever it covers ≥ 1 device px per unit (≈ 85 % and up on any screen — byte-identical there) and drops to 1 or 0.5 only on a zoomed-out map; the fire rounds its resolution up (0.5–6 px/unit). Off-screen ruins are not drawn; Player Preview no longer rebuilds the canvases while its visible set is unchanged. Measured in Chromium on a DPR-2 120 Hz screen: Fit (all five visible, 22 %) and 50 % keep a steady 8.3 ms frame (p95 ≤ 9.2 ms), no long tasks.

## PD-071: Journey — Soul Echo marker redrawn as "Echo Resonance" (live and spent)

- **Status:** Active (implemented 2026-10-16). Supersedes the *look* of PD-022 (the blue diamond crystal); PD-022's placement (right above the printed sanctuary icon, centred on it, `ECHO_LIFT` = 26 world px over its top edge, not tied to a hex), its pointer-transparent layer above the fog and below selection, and every data / visibility rule of PD-022, PD-030 (collected state) and PD-052 (players see only a Collected Echo on a revealed hex; the print and link carry no Available one) are unchanged. Nothing in the document, storage, projection, link format or print changed.
- **Why:** the diamond read as a generic game waypoint and its collected state was the same diamond at half opacity. Four concepts (soul flame, fractured crystal, echo resonance, ancient sigil) were compared on the real map raster at 75 / 100 / 125 / 200 % in a development-only lab (`.claude/mockups/soul-echo-fx-lab.html`, never deployed); the user chose Concept C, "Echo Resonance".
- **Decision (available):** a small luminous core (white → icy blue → sapphire orb with a thin dark-blue ring) and three **broken** ripple rings of tapered, slightly wobbled brush arcs — three arcs per ring with uneven gaps, each ring turned so the gaps never line up (water rings, not a radar or Wi-Fi glyph). The rings bloom outward in sequence (scale 0.8 → 1.14 with a slight turn), each fading as it grows; a faint halo (r 15 before scaling) breathes with the cycle; neighbouring Echoes are phase-shifted. Drawn at `ECHO_SCALE` 1.3 so it covers about the old crystal's footprint at 100 %; at full bloom the outer ring stays clear of the icon.
- **Decision (collected):** its **own static drawing**, never the live marker dimmed — a hollow ring where the core was, the first ripple frozen with one of its three arcs gone, one faint arc of the second; muted blue-grey, no halo, no class that animates. It is the same drawing on the GM map, in Player Preview, on the player page and as the legend swatch ("Soul Echo collected").
- **Decision (motion):** CSS only, transform and opacity on four small groups per Echo (halo, three rings, core); no filter, no JavaScript loop, no per-frame DOM write. Each animated group carries an invisible circle on the centre so its `fill-box` origin is the core. Under `prefers-reduced-motion` all of it stops on a still frame that keeps the three rings (each ring's strength sits on its path, so the falloff survives without the animation).
- **Decision (icons):** the static UI icons follow the marker, as the party icon follows the party star: `LI.echo` (Campaign menu "Place the nine Echoes", the sanctuary card's Mark / Unmark collected button) is the core plus two broken rings turned like the marker's, and `LI.locate` (the Find Echo rail button and its chip) is the same glyph with a needle leaving through the rings' aligned gap — the tool answers with a direction only (PD-030). Same 24 px grid and `.j2-li` stroke as the Lucide set; the old diamond and the Lucide `radar` are gone. The legend swatch is the collected drawing itself (above). The Locate compass's centre diamond is part of the instrument, not an Echo icon, and is unchanged.
- **Explicitly excluded:** the other three concepts, any new state beyond Available / Collected, showing an Available Echo to players, and any change to placement, coordinates, fog, link or print.
- **Where:** `js/journey2-view.js` (`ECHO_DEFS`, `echoArc`, `echoRing`, `ECHO_LIVE`, `ECHO_SPENT`, `ECHO_SCALE`, `renderEchoes`, the legend row), `css/journey2.css` (`.j2-echo-*`), `tests/journey2-soul-echoes.test.js`, `tests/journey2-player-page.test.js`.

- **Addendum (2026-10-19):** the legend's "Destroyed sanctuary" swatch is the map's own burning castle, not a generic flame glyph: `img/journey2/legend-ruin.webp`, baked offline by `scripts/generate-ruin-legend.js` from the real `journey2-ruin-fx.js` fire and smoke renderers over the printed sanctuary silhouette. If the ruin's look changes, re-run the script.

## PD-072: Journey — Shadowblight on the screen map: living shadows and torn holes onto a screen-locked Nebula; X and skull glyphs only in print

- **Status:** Active (implemented 2026-10-19). Changes the *screen* presentation of the two Shadowblight states (PD-041 X marks, the fully overtaken skull) and amends PD-028's print rule (the Shadowblight X prints again). No gameplay rule, document field, storage key, projection field, link format, camera or print layout changed.
- **Why:** on the interactive map the X and the repeated skulls were cartographic shorthand; the corruption should be read from the map itself. Designed and reviewed in a development-only lab (`.claude/mockups/shadowblight-fx-lab.html`, never deployed; two iterations: four motion styles compared on the real raster, then the approved Nebula artwork); the user approved **Hybrid** and the torn-hole look.
- **Decision (Shadowblighted — screen):** the approved **Hybrid** living shadow — liquid, iridescent indigo / violet / midnight-blue darkness whose structures *travel* across the land (three noise layers transported at three velocities, mildly stretched along one wind direction), drawn as ONE continuous field per connected area (touching regions share it; separate areas stay separate; no per-hex origin, no seam at internal hex edges). There is one style; no selector, no alternative modes. No Shadowblight X is drawn on screen, on a tile or on open ground. Biome tint, glyphs, hex outlines and the region outline stay readable above / through it.
- **Decision (which hexes):** the GM view darkens every tile of a Shadowblighted region **and** every hex that holds an X right now (`Model.getShadowXSet`): a mark that walked off its region (Locate '+', PD-041) carries its shadow with it and leaves no trail; its home tile stays dark only because its region is Shadowblighted. Player Preview and the player page use the player projection only — an X on a revealed tile (`blightMark`) or on revealed open ground (`shadowMarks`) — so a hidden cell can never shape, start or end a shadow. (A tile whose X walked away is therefore dark for the GM but not for players: the projection and the link carry the X, not the region's blight; showing it would need a projection and link-format change, deliberately not made.)
- **Decision (Fully Shadowblighted — screen):** a tear through the parchment onto the approved Nebula artwork (`img/journey2/void-nebula.webp`, the uncropped WebP of the approved master, q92). Connected overtaken hexes are one uninterrupted opening; separate ones are separate tears that show different parts of the SAME image. No skull, no biome tint and no hex outline is drawn inside it, and the region's own thick outline is replaced by the torn rim (a straight hex border round a tear read as a window frame). The rim is static and quiet: an uneven band of worn, darker parchment, a thin dark tear line, a small inner contact shadow (High: plus a gentle depth falloff); no light outline, no glow, no animation. The torn outline is visual treatment only — inward-only, always inside the overtaken cells — never a gameplay shape.
- **Decision (screen-locked cosmos):** the artwork lives in viewport space, outside the camera transform: it is laid out to cover the viewport (centred, uniform scale, whole px) and never moves or scales when the map is panned or zoomed; only a viewport resize changes its crop. No parallax, no animation, no per-tear texture. The camera, Fit, pan / zoom, camera storage and the link's camera are untouched (the FX receive the camera, never write it).
- **Decision (mutually exclusive):** no living shadow is ever drawn inside a tear: overtaken cells are never members of a shadow area, so the shadow ends at the tear's hex edge (exclusion by geometry, no cover). The tear is clean and still.
- **Decision (Old Valloren):** the base raster, its lettering and the printed icons are never altered. A tear masks only the ground (paper + raster) of its own cells; a printed icon or built-in label whose box overhangs a tear is redrawn above it from the same raster at the same place (a softly torn parchment patch), so it never falls into the void.
- **Decision (print — amends PD-028):** the print draws no FX at all (no shadow, no tear, no Nebula, no rim) and shows the cartographic symbols instead: the **Shadowblight X on every revealed hex that holds one, where it stands now** (on a tile or open ground; fog-filtered as before) and the skull on every revealed overtaken hex. This reverses the 2026-10-16 amendment "Shadowblight X's never print" — on paper the X is the only mark of the corruption. Two A4 halves, black and white, no tint, region outlines and every other print rule unchanged.
- **Decision (legend):** the player page's interactive legend shows the effects, not the old glyphs: a static still frame of the living shadow (`img/journey2/legend-shadowblight.webp`, baked from the map's own renderer by `scripts/generate-shadowblight-legend.js`) and a softly torn hex of the same Nebula. No WebGL or animation in the legend. Without the FX (see fallback) the legend keeps the X and skull.
- **Decision (motion, quality, fallback):** throttled updates (30 / 20 / 10 Hz by an internal High / Balanced / Low level chosen from capabilities — WebGL, pointer, device pixels, memory, cores; never the user agent — and stepped by a slow frame-time governor); suspended while the camera moves, off-screen, in a hidden tab and behind the Print Preview. `prefers-reduced-motion`: one still frame, tears unchanged, still no X / skull. No WebGL: a static shadow. No 2D canvas or CSS masks, or the module missing: no FX and every glyph exactly as before. No user-facing quality setting.
- **Explicitly excluded:** a style selector, Fluid / Wind-swept modes, any new gameplay state or persistent data, residual corruption trails, FX in print, a parallax or animated cosmos, legend animation, and any change to the camera, the link format or the projection fields.
- **Where:** `js/journey2-shadowblight-fx.js` (the renderer, pure core + `create`), `js/journey2-view.js` (`createShadowFx`, `syncShadowFx`, `overlayParts(…, screenFx)`, the `.j2-ground` / `.j2-cosmos` DOM, the `tint` / `blight` / `tear` layers, `renderPerimeter`, `scheduleApply`, the legend swatches), `js/journey2-projection.js` (`buildPrintProjection` keeps the X), `css/journey2.css` (`.j2-ground`, `.j2-cosmos`, `.j2-sbfx-*`), `img/journey2/void-nebula.webp`, `img/journey2/legend-shadowblight.webp`, `tests/journey2-shadowblight-fx.test.js`, `scripts/journey2/verify-shadowblight-fx.js` (real-browser check).

- **Addendum (2026-10-21): torn-paper rim.** The worn band's outer edge was a smooth offset of the hex outline, so at 150–200 % the rim read as a beige outline round a neat cut. Now the outer edge has its own small contour and a slow width swell (about ±20 %), some stretches of the tear are rougher than others, and two tapering tone overlays (aged brown, ivory — static paths, no filter, no extra pass) vary the band's colour. Mask and rim still come from the same loops, so they stay aligned; everything is a function of map coordinates (deterministic, never rebuilt by the camera); the hole's logical cells, hit areas, print and player projection are untouched. Cost: about +28 % rim path vertices and +0.06 ms per rebuild for a 40-hex tear; the median band width is unchanged. Do not make it more dramatic.

## PD-073: Journey — the player map prints as eight A4 portrait sheets, cut like the campaign frame's own printable

- **Status:** Active (implemented 2026-10-20). **Supersedes** PD-028's "exactly two A4 portrait pages", "the user cannot pick a page count" and the "one-page or poster tiling" out-of-scope line. Everything else in PD-028 stands: black and white, no printed fog (fog is a data filter), no tint, no GM data, names only when revealed by hand, one renderer for the preview and the print, native print safety, Back to Player Preview.
- **Why:** a real print of the two-page version had hexes 4.7 mm across the flats (60.5 world px) and icons too small to read at the table, with 18 mm side margins and a 35 mm empty strip at the bottom of each sheet. Each half of the map (2424 x 3185 px, ratio 0.76) does not fill an A4 portrait (0.71), so two sheets were width-limited and could not be made larger. The PDF was also Letter, not A4: Chrome shrank the A4 sheet by about 6 % to fit.
- **History (same day):** (1) four A4 landscape sheets, 2 x 2, hex 7 mm: still too small on paper; (2) eight A4 portrait sheets, 4 x 2, with a one-hex overlap and trim ticks (hex 9.1 mm); (3) the same 4 x 2 cut with no overlap, because the campaign frame's own printable (`CampaignFrameMaterialsTile_HF`, the source of the Old Valloren raster) cuts the same map exactly so — 8 Letter portrait tiles, 4 across and 2 down, a thin frame on each, butt-joined (≈ 10.7 mm hex) — and the overlap cost ≈ 9 % of the scale; (4) **the current form: that cut with no frame either** (see "cutting" below). Six sheets was rejected: the map is 1.52 : 1 and no 6-sheet grid matches that shape (3 x 2 landscape gains only ≈ 8 %).
- **Decision (layout):** always exactly eight sheets, a 4 x 2 grid of equal tiles over the original map, **A4 portrait**, row-major (1–4 the top row west to east, 5–8 the bottom row). A page is exactly its tile (`rect` = `core`): no overlap, no shared strip. One uniform scale (≈ 0.165 mm/px, a hex about 10 mm across the flats, ~2.1x the first two-page print) for all eight; the scale is width-limited, so the bottom of each sheet keeps a blank band besides the label. No switch, no page-count choice: the earlier prints are gone.
- **Decision (cutting, no frame):** a sheet carries **no frame and no marks**. The user trims each sheet to the edge of the printed map (the tile is grey ocean or land to its edge, so the edge is visible on white paper) and joins the sheets edge to edge. A frame was tried first, as in the developers' file, and removed the same day: it was a separate SVG layer, and on a real print it did not line up with the map by up to about 1 mm (the printed sheet is 296 mm tall, not 297, so rounding never adds a page, which skewed the frame's mm viewBox against the map's percentage placement). Corner marks were declined: any second layer can drift from the map again. A hex or boundary crossing a seam is drawn on both sheets and clipped by each, so it meets across the join.
- **Decision (margins, label):** map box inset 5 mm at the sides and top (from the paper edge); the bottom 16 mm carries the **printed** sheet label ("Sheet n of 8 · Trim to the edge of the map", 8 pt), which PD-028 hid in print. The Print Preview bar explains the assembly and tells the user to print at 100 % on A4.
- **Decision (labels):** a sanctuary name is laid out on the one sheet whose tile holds its icon, inside that tile, so it is never printed twice or split across a seam. Overlays, boundaries, ruins and the party marker are drawn on every sheet they touch, clipped by that sheet's viewport.
- **Out of scope:** a choice of 1, 2, 4, 6 or 9 sheets, an overlap option, other paper sizes, colour print, PDF/PNG export. Letter paper is not supported by design (the sheet is A4 and the browser will scale it); the manual QA says to choose A4.
- **Where:** `js/journey2-print.js` (`pagesFromTemplate`, `pageOfPoint`, `A4_MM`, `COLS`, `ROWS`), `js/journey2-view.js` (`printPageMarkup`), `css/journey2.css` (`@page j2player`, `.j2-print-page`), `data/i18n.json` (`journey2_pp_*`), tests in `tests/journey2-print.test.js` and `tests/journey2-print-safety.test.js`, browser checks in `scripts/journey2/lib/print-checks.js`.
- **Note:** PD-072's print paragraph says "Two A4 halves"; read that as the eight sheets of this decision — its print rules (X and skull shown, no FX) are unchanged.

## PD-074: Journey — Campaign menu gets "Return Shadowblight home" and "Clear the whole map"

- **Status:** Active (implemented 2026-10-20). Extends PD-041 (Shadowblight control) and the Campaign menu of PD-023 / PD-070. No document field, storage key, projection field or link format changed.
- **Why:** an X walked off its region by the PD-041 control lives in `doc.shadowMarks.added` and is not tied to any hex, so deleting hexes never removes it; and there was no way to empty a map short of an import or the corrupt-save recovery.
- **Decision (Return Shadowblight home):** Campaign → a **Shadowblight** group with one item. It dispatches `setShadowMarks { added: [], suppressed: [] }`: every X that moved away goes back to the hex its blighted region implies, and a wandering X with no home left (its region was deleted) vanishes. **Both** lists are reset (the GM chose this over "drop only `added`", which would have left the shadow permanently thinner). One undoable command behind a Cancel-first confirmation; disabled when both lists are empty or edits are locked. An open Shadowblight bubble closes like on any other document change.
- **Decision (Clear the whole map):** Campaign → a last **Whole map** group with one red item. It empties every campaign field (regions, hexes, Fog of War, Echoes, sanctuaries, destroyed sanctuaries, Shadowblight, party) by `replaceDocument(Model.emptyDocument(ctx))`. It **cannot be undone** (replacing a document clears Undo, as in an import), so it takes two dialogs: (1) counts, what goes and what stays, "Download current map" (backup; the dialog stays open), Cancel focused; (2) "Are you sure?", Cancel focused, red confirm. Before the replacement a recovery copy of the current map is stored through `store.savePrevious` (the same safety net as an import; if it cannot be stored, nothing is cleared). Camera, Display switches, language and every other storage key (Prep, Lists) stay; already shared player links keep working (they are snapshots). Disabled on an empty map or while edits are locked.
- **Out of scope:** Undo for the clear (declined: the history deliberately never spans two documents), a typed confirmation word, a clear that keeps part of the map, a button that drops only the wandering X's without returning the home ones.
- **Where:** `js/journey2-view.js` (the two Campaign groups, `updateShadowUi`, `confirmResetShadow`, `confirmClearMap`), `css/journey2.css` (`.j2-mi-danger`), `data/i18n.json` (`journey2_shadow_*`, `journey2_clearmap_*`), `tests/journey2-clear-map.test.js`.

## PD-075: Environments — names need not be unique

- **Status:** Active (decided 2026-10-20). No schema, validator or rendering change.
- **Decision:** two environments may share a `name.ru` (or `name.en`). Only `id` identifies a record. The validator's normalized-name check stays a warning, never an error, and an importer does not invent a variant name to avoid it.
- **Why:** a search for «город» should return every city-festival-like environment, and the cards stay distinguishable by tier, type and features (Town Festival, tier 1 event, and City Festival, tier 2 social, are both «Городской фестиваль»).
- **Where:** [docs/data-contracts/environments.md](data-contracts/environments.md) (`name`), `.claude/skills/add-environment/SKILL.md` step 5.

## PD-076: Journey — a "Static effects" switch in the Display menu (Soul Echo, destroyed sanctuaries, Shadowblight as one still frame)

- **Status:** Active (decided 2026-10-21). Extends PD-066 (Display menu); builds on the existing reduced-motion still frames of PD-071 / PD-070 / PD-072.
- **Decision:** the Display menu (GM view, Player Preview and the player page alike) gets **Static effects / Статичные эффекты**. On, the three decorative effects stop: Soul Echo shows its authored still (core and all three rings at once), a destroyed sanctuary its one still frame (`still`), Shadowblight its one still frame (`STILL_TIME`). It is deliberately **not** "all animation": the Locate compass, route draw-in, camera easing, dice and panel transitions are unchanged and keep following `prefers-reduced-motion` alone.
- **Default and override:** no stored choice follows the system's `prefers-reduced-motion`; the first click stores an explicit `'static'` / `'animated'`, which then wins over the system (a user may re-enable animation against it). A system change applies live only while no choice is stored.
- **Storage:** a device preference, not map data, in its own key `dhcodex_motion` (bare JSON string, `SafeStorage.validators.motionPref`, `js/motion-pref.js`). It is **not** a `dhcodex_journey2_*` key, which is why the player page, that touches none of those, may read and write it (handed over as `motionStorage`; `storage` stays `null`). It is not in the share link (no format change, formats 1-5 stay frozen), the map document, Undo history or print (print is already static).
- **Where:** `js/motion-pref.js`, `js/safe-storage.js`, `js/journey2-view.js` (`applyMotion`, `toggleStaticFx`, `data-motion` on `.j2`), `js/journey2-ruin-fx.js` (`setStill`), `css/journey2.css` (Echo rule), `js/app.js` (`motionStorage`), `data/i18n.json` (`journey2_static_*`), `tests/motion-pref.test.js`.

## PD-077: Journey print — the collected Echo and the destroyed sanctuary are the screen's static icons, in black and white

- **Status:** Active (decided 2026-10-21). Supersedes the "the print carries no Soul Echo" part of PD-028 and replaces the hand-drawn print flame of PD-070; the rest of PD-028 / PD-070 stands.
- **Decision:** on the player print, a **Collected Echo** (revealed sanctuary hex only, as for players; an Available one is never printed) and a **destroyed sanctuary** are exactly the static icons the "Static effects" mode draws on screen (PD-076) — same shapes, same still frame (same time and seed per sanctuary, same level of detail) — only black and white instead of colour.
- **How:** the Echo is the same `ECHO_SPENT` drawing, recoloured by `.j2-pp-svg` CSS rules; the ruin is `Journey2RuinFx.stillImages` — the screen's smoke and fire renderers run once into canvases and are embedded as grayscale PNG data URIs (the fire's grey darkened by a gamma so its pale tips survive white paper). The old tongues-and-dashes drawing remains only where there is no canvas. Sizes follow the print scale (ruin 1.6, Echo scaled alike).
- **Data:** `buildPrintProjection` keeps `collectedEchoes`; each print-model page carries `spent: [{ id, x, top }]` next to `ruins`. Nothing else about Echoes (no Available, no count, no Locate) reaches the print.
- **Where:** `js/journey2-projection.js`, `js/journey2-print.js`, `js/journey2-ruin-fx.js` (`stillImages`), `js/journey2-view.js` (`ruinMarkup`, `printPageMarkup`), `css/journey2.css`, `tests/journey2-destroyed-sanctuaries.test.js`.

## PD-078: Journey — the printed "additional versions … daggerheart.com/downloads" line is retouched off the world map

- **Status:** Active (decided 2026-10-21). Amends the "pure crop + translate, no redraw" rule of `scripts/journey2/composition.json`; PD-063's decorative rectangles are unchanged.
- **Decision:** the line "FOR ADDITIONAL VERSIONS OF THIS MAP, VISIT DAGGERHEART.COM/DOWNLOADS." (bottom right, under the scale statement) is removed from `img/journey2/valloren-world.webp` and its half-resolution `valloren-world-light.webp`. The "1 HEX = APPROX. 24 MILES" line, title, compass and every other pixel stay bit-identical. Source attribution to the book stays in `source` fields and the compatibility statement, not on the raster.
- **How:** `scripts/journey2/retouch-credit-line.js` copies the clean hex-lattice background 121 px higher over the letters and their halo (about 48,600 px; a small patch next to the compass uses the cell 105 px to the left). It is the single post-step of `prepare-map.js` (`composition.json` `postProcess`). The native panels are not in the repo, so the shipped raster was retouched in place; `pixelSha256`, `fileSha256`, `bytes` and both `cacheKey`s in `data/journey2/map-template.json` were regenerated. The light copy is rebuilt from the new raster with `quality 85, effort 6`.
- **Known residue:** at 4x zoom a faint wave-texture kink remains at the line's right end (about world x 4400). The `scale-statement` decorative rectangle (PD-063's clear window in the fog) was shrunk to the remaining scale line, `[3860, 3021, 550, 45]` (kind `scale-lettering`), so the veil no longer shows an empty strip where the credit line was; the few cells under that strip are placeable now.
- **Where:** `scripts/journey2/retouch-credit-line.js`, `scripts/journey2/prepare-map.js`, `scripts/journey2/composition.json`, `data/journey2/map-template.json`, `img/journey2/valloren-world*.webp`.

## PD-079: Route Planner — a water-travel disclaimer in the route overlay

- **Status:** Active (decided 2026-10-21). Replaces a short-lived "Traveling over Water" rules popover (reverted the same day).
- **Decision:** the Route Planner's details overlay (GM view, Player Preview, public player map) ends with one note: water travel duration is calculated separately by the GM; the Route Planner does not account for river currents or ocean weather. No rules text, pill, popover or table; no route calculation changes. Russian says «ведущий» (project terminology).
- **Where:** `journey2_route_water_note` in `data/i18n.json`, `.j2-route-water-note` in the `.j2-route` aside of `js/journey2-view.js`.

## PD-080: Environment card on a phone — a slim sticky bar, the name scrolls with the text

- **Status:** Active (decided 2026-10-21). Amends PD-064 for widths <=640px only; PD-064 stands for >=641px and for every other card.
- **Why:** on a phone the sticky header (name + Prep/bookmark + tier pills + ×) shared a 100px-wide name column with the buttons and with the ~116px the floating language/sound pill reserved over the whole header height. A long Russian name broke mid-word over 6-8 lines and the header took 41-50% of a 360x640 screen (67% at 320x568; at 320 the × even wrapped onto its own row). Mobile use of this card is expected to be rare, so the fix is deliberately CSS-only.
- **Decision:** at <=640px `#detail-modal` becomes a grid; only a 56px bar (+ safe-area inset) is sticky: the Prep action and bookmark at the start, the × just left of the floating pill (which is `position: fixed` in the same corner). The name (full width, `hyphens: auto`) and the tier row scroll away with the body. The rules live in the `@media (max-width: 640px)` block of `css/styles.css`, scoped to `#detail-modal`; the DOM is unchanged and no script is involved (`display: contents` on the header and title row, controls `position: sticky` over the whole card). Tier switching is therefore not reachable mid-scroll on a phone; accepted.
- **Amended 2026-12-14 (phone review of the card):** (1) the × moves to the bar's start edge, with the Prep / list buttons after it, so it no longer shares a corner with the floating pill (only the on-screen order changes; the DOM and tab order do not); (2) while a card is open at <=640px `html { scrollbar-gutter: auto }` and the overlay's scrollbar is thin — the stable gutter showed as an empty black strip beside the card's bar on a narrow desktop window; (3) the tier row carries a visible caption, the group's own accessible name ("Read as tier" / «Читать как ранг») drawn by `::before` with an empty alt, since the hover tooltip never reaches a finger. CSS only.
- **Out of scope:** the item card and the small dialogs keep the PD-064 header; no collapse animation, no hide-on-scroll, no overflow "..." menu (it would hide the Prep / list state that PD-064 wants visible on the icons).
- **Where:** `css/styles.css` (`#detail-modal` rules in the <=640px block), `tests/journey-overlay-fixes.test.js` (source guard), `docs/manual-qa.md` "Environment overlay".

## PD-081: Journey — sanctuaries and the two destinations each carry one catalog Environment (GM-only)

- **Status:** Active (decided and implemented 2026-10-21). Extends PD-023 (generated sanctuaries) and PD-033 (the hex Environment deal); reuses PD-025's "stored by id only, GM-only" rules. No schema version, storage key, projection field, link format or print change.
- **Decision (what):** every generated sanctuary has one optional catalog Environment, `entry.environmentId` (a stable catalog id, never a name or stat block; missing = none). Horizon and Marrogate (`kind: "destination"`, not sanctuaries) each get one too, in `doc.sanctuaries.destinations = [{ anchorId, environmentId }]` (optional, missing = none, sorted by anchor id, only the two destination ids, each at most once). It is GM prep: players, the link and the print never see it (the projection has no field for it).
- **Decision (which):** the pool is every catalog Environment tagged `settlement` — exactly what the existing `environmentsForBiome('settlement')` adapter returns. **No Tier filter and no other filter**: an event-like or setting-specific entry is as eligible as a city, and Marrogate / Horizon get no special rule. Destroyed and Soul Echo sanctuaries get an Environment like any other (the GM decides what to play).
- **Decision (when):** inside the one **Generate 56 sanctuaries** press. One deal of 58 slots (56 sanctuaries + Horizon + Marrogate) from the whole pool by the PD-033 rule (`dealEnvironments`: least used first, random among equals); since 58 is less than the pool, none repeats. The deal is carried by the same single `setSanctuaries { entries, destinations }` command — one Undo entry, Redo restores the same ids and never re-deals. The replace dialog now says the Environments (and Horizon / Marrogate) are replaced too.
- **Decision (Reroll):** **Reroll sanctuary** re-deals the Environment together with the name and the seven tables (the current Environment counts as used, so a reroll prefers one nobody on the map holds). One Undo entry, no confirmation, as before. A catalog that offers nothing keeps the stored id.
- **Decision (Change):** the sanctuary overlay's Environment section shows the assigned Environment as a link to the existing Environment overlay plus **Change**, which opens the very same inline scrollable picker as the Hex Environment (the hex row is shared; one *Assign* per listed Environment, no search). Assign is `setSanctuary` with the new id (one Undo entry). An id the catalog no longer knows reads *Environment unavailable* with *Stored id: …* and can be changed, never silently cleared. A sanctuary saved before this decision shows *No Environment assigned* with Change; nothing backfills it (Reroll, Change or a new generation do).
- **Decision (Horizon / Marrogate):** clicking either printed icon (marked by the same small dot as a generated sanctuary, only once it has an Environment) opens a mini overlay in the sanctuary panel: the printed name, the Environment link and one **Reroll Environment** button (`setDestinationEnvironment`, one Undo entry, refused for a destination that has none). **Amended 2026-10-22:** the Environment section also carries **Change**, the same inline settlement picker a sanctuary has (assigning dispatches `setDestinationEnvironment`, one Undo entry). No Delete, no name toggle, no tables; the `S` keyboard cycle stays the 56 sanctuaries.
- **Decision (delete):** *Delete sanctuary* removes the entry together with its Environment (atomically, undoable). The destinations' Environments are kept by every sanctuary command and removed only by a new generation or by clearing the whole map (`isEmptyDocument` counts them).
- **Decision (description, 2026-10-22):** the Horizon / Marrogate mini overlay shows one sentence under the name (`journey2_dest_horizon_desc` / `journey2_dest_marrogate_desc`, a paraphrase of the Journey to Horizon frame: Marrogate = the south-west refuge where Saraya found the first Soul Echo; Horizon = the north-east cliffs of Aurelia's last ritual). Russian follows daggerheart.ru; the English line is our own wording, not a book quote. GM-only like the rest of the overlay.
- **Out of scope:** an Environment filter or Tier preference for any slot, a search box in the picker, a backfill of older saves, showing any of this to players or in print.
- **Where:** `js/journey2-model.js` (`validateSanctuaries` / `validateSanctuaryEntry` / `validateDestinations`, `setSanctuaries` / `setSanctuary` / `deleteSanctuary` / `setDestinationEnvironment`, `ctx.destinations`), `js/journey2-view.js` (`renderSanctuaryEnv`, `onSancEnvClick`, `rerollDestination`, `dealSanctuaryEnvironment`, `generateSanctuaries`), `tests/journey2-sanctuary-environments.test.js`, [architecture.md](architecture.md) "Sanctuaries (PD-023)", [manual-qa.md](manual-qa.md).

## PD-082: Environment data audits — fix obvious defects, items follow the catalogue, a missing difficulty is intentional

- **Status:** Active (decided 2026-10-27, during the first full EN/RU proofreading pass over all 309 environments).
- **Decision (audits fix):** a review of environment text fixes every obvious defect (typo, punctuation, agreement, stray characters, house style, a clear EN/RU mismatch) in the same pass and reports it; it does not hand the owner a list to approve. Only real ambiguity (needs the printed book, changes mechanics, a terminology choice) is asked about, with a recommendation; "decide logically" is answered with a decision.
- **Decision (items):** `data/items.json` is the source of truth for an item named inside an environment — name, Russian name, wording of its properties. A mismatch is corrected towards the catalogue, never by aligning EN and RU with each other (Orphanmaker River's Lakestrider Boots: "soft ground" / «мягкой земле»).
- **Decision (difficulty):** an environment may have no `difficulty` (Epic Duel). It is not a defect and gets no placeholder.
- **Decision (structure):** merged features, misplaced prompt text, empty prompts with the question in the description, merged impulses, dead feature references (Prophetic Nightmare → "Once More, With Feeling") and a countdown stated twice with two sizes (Dark Forest Revel keeps the header's `#PCs + 2`) are fixed structurally. An "(Any)" adversary placeholder is otherwise left as the book wrote it, because the app already expands it (PD-008 family rosters, the per-tier Beasts roster); where no roster exists and the owner asks, it is made explicit from `data/prep.json` (Prophetic Nightmare, Time Loop Atlas: the five Tier 3 demons).
- **Decision (adversary names, 2026-10-28):** a Russian adversary name in an environment follows `data/prep.json`, whose names for the SRD adversaries equal the daggerheart.su adversary pages (Алая Слизь, Гигантские Комары, Охотник на Живых, Молодой Древень, Рыцарь Короны, Владыка Вампиров, Боевой Куб, Провальный Эксперимент, Падший Пехотинец, …). Differences in capitalisation or plural/collective form («Стая Электрических Угрей» vs «Электрические Угри») are left as written. Adversaries absent from daggerheart.su (Hope & Fear, Dread, community) keep the `prep.json` rendering.
- **Decision (GM term, 2026-10-28):** Russian text says «Мастер» everywhere (daggerheart.su, ~90 environment strings); the earlier interface-only «ведущий» (audit 05 L5-04) is retired so the site has one style. Other unifications the same day: "Oozes" are «Слизи» / «Слизь», region names take sentence case, Marrogate's "sanctuary" is «убежище» («святилище» is a shrine), "HP" is «Раны», and the Journey proof-print footer with developer text was removed.
- **Decision (potential adversaries, 2026-10-28):** an adversary a feature tells the GM to summon or to use the stat block of must be in the environment's `potential_adversaries`, so the GM can open the encounter from the list. 20 environments gained 24 entries (Court of Hounds: Oak Treant, Stag Knight; Tower of Slime: Huge Green Ooze; Cult Ritual: Minor Demon; Hallowed Temple: High Seraph; Planar Incursion: the three Outer Realms; Zombie Pack in Blood Marsh and Cursed Valley; …) and two group forms the Prep resolver could not expand became ones it can (Upscale Casino → "Vault Guardians (Gaoler, Sentinel, Turret)", Shipwreck → "Spectral (Archer, Captain, Guardian)"). A name that only occurs in a prompt as a person, place or ingredient ("Mother Hydra", "Phantom Ferns", "Merchant") is not a stat-block reference and is left alone.
- **Decision (terms, 2026-10-28, from daggerheart.su's terms table):** «Отсчёт» (never «Счётчик»), «Продолжительный Отдых», PC = «персонаж», Hit Points = «Раны» / «Ячейка Ран», Secret-Keeper = «Хранитель Тайн»; the GM in environment text is «Мастер». Applied across the catalogue (45 «Игрок»→«персонаж» fields, 9 HP phrases, 4 «Счётчик», 4 «Ведущий», 8 «Культист-Хранитель Тайн»). Details: [translation-glossary.md](translation-glossary.md).
- **Decision (book wording, owner, 2026-12-30):** environment text keeps the book's own wording and style wherever it makes sense; only typos and punctuation are corrected. So a group is written as printed, in both languages ("Oozes (Green, Red)" / «Слизи (Зелёная, Алая)»), and a group the parser cannot expand is solved in the parser: Shipwreck is "Spectral Forces (…)" and Upscale Casino "Automated Security (Vault Guardians)" again, and Slay Bells' two skeleton groups are back (`COMPLETE_MEMBER_NAMES` in `js/potential-adversary-utils.js`). This replaces the two rewordings of 2026-10-28 above; every card links to the same adversaries as before.
- **Out of scope / still open:** how "(any)" should expand for families without a roster (Demons at Prison City Pyrrhexis, Vampires in Time Loop Atlas, Giants, Flickerflies, …) — now decided case by case by the owner; the earlier proposal was the environment's tier, all tiers when that tier has 0-2 adversaries, tier-only for big pools like Beasts, and 6-7 different adversaries per environment, 8 at most, never 9+ (36 environments already list more; they are untouched) — and Fractus' "personal gliders" (leave as is) wait for the owner or the printed book.
- **Where:** [.claude/rules/data.md](../.claude/rules/data.md), [.claude/skills/audit-environments](../.claude/skills/audit-environments/SKILL.md), `scripts/apply-text-patches.js`, `scripts/check-item-references.js`, [data-contracts/environments.md](data-contracts/environments.md), [translation-glossary.md](translation-glossary.md).

## PD-083: Player page on a phone — one family of bottom sheets, a docked route summary, a compact planning chip

- **Status:** Active
- **Date:** 2026-10-28
- **Why:** real Android screenshots of `#/map/<link>` showed the Route Planner's chip taking ~110px, route bubbles floating over the middle of the map and hiding the route, a route-details header that wrapped, a terrain breakdown of dots and bare numbers, and a Legend / Display pair that did not share a layout.
- **Decision (sheets):** below 641px the Legend, Display menu and route details share one skin, width, anchor (`--j2-sheet-bottom`), height cap (`--j2-sheet-max`), one-line header with a 44px close, and independent scrolling (design.md). Non-modal: no focus trap, no backdrop; Esc and the existing close paths still apply. Android back is NOT hooked (it would need a history entry per sheet and a router change).
- **Decision (route):** the planning chip is one row — step badge (A, then B with a second ring like its pin), the prompt, an icon-only 44px cancel — and Fit moves to the top right so the whole bottom stays for the map. The camera's bottom limit (`bottomInset()`) therefore counts Fit only while it floats over the lower half of the map (fixed 2026-12-04: counting the top-right Fit let the map's south edge be dragged up to the top of the screen, leaving most of a phone empty). The route bubbles dock as one row above the bar (the selected one has a chevron; tap = details) instead of floating over the line. Details: title "Route", sub "Fastest & shortest · A → B", hexes and travel days as two tiles, and terrain rows that say what they are: dots, "Terrain 2 · 2 days/hex", "5 hexes" (a rating is the days one hex costs). The water-travel note and the Fastest/Shortest comparison are unchanged. Desktop and tablet keep their floating bubbles and popover.
- **Amendment (2026-10-28, final polish):** the docked route summary and the route-details sheet are ONE surface in two states — `data-route-panel="open"` on the root hides the summary row and drops the sheets to the bar, closing the details brings it back (focus follows both ways). Every sheet closes the same ways: its own 44px X (Display gained one, `data-j2-menu-close`), its bar button again, Esc, or a press outside; the legend, a rail menu and the details never stack (opening one closes the others, whichever path opens it), and a drawn route survives opening the legend (only an unfinished A/B pick ends). The summary's old full 2px route-colour frame (the "blue border") is now a 1px sheet border with a 4px left key in the route colour; a finger tap leaves no focus ring, the keyboard keeps the gold `--focus-ring`. The planning chip keeps a 12px gap to Fit. `<meta name="theme-color">` is already the site's `#14110f`; a Custom Tab's toolbar colour is chosen by the opening app, not the page.
- **Amendment (2026-10-28, one active destination):** the bottom bar shows exactly one active tab. The route is persistent map state; Legend / Display are the sheet being looked at, and while one is open it outranks the route: the pure `Journey2Nav.activeDestination` (`js/journey2-nav.js`) feeds `data-nav` on the root and the Route tab's `aria-pressed` (phone width only), CSS hides the docked summary and drops the sheet to the bar, and closing the sheet brings the summary back — no recalculation, no camera move. Pressing Route while a sheet covers it closes the sheet and keeps the route; only a press on the visible Route tab ends it. The Display rows keep the shared palette icon for Biome colors and Sepia (no better glyph exists in the icon set; none is added).
- **Amendment (2026-12-10, summary wrapping):** two docked cards side by side leave ~115px of text at 360px, so their line wraps. It now breaks only between its parts: `routeBubbleText()` binds a number to its word with a no-break space ("232 km", "6 hexes", "days: 9") and keeps "·" at the end of a line, never the start (it had shown "(232 / km)"). A card is `min-height: var(--j2-dock-h)`, not a fixed height, so at 320px a two-line label plus a three-line value grows the card instead of spilling over its border. The legend sheet follows the same rule in its strings: a no-break space (` ` in `data/i18n.json`) before every " — " and " · " of `journey2_legend_terrain` / `journey2_legend_controls_touch`, and inside the button name «Вся карта», so no line opens with a dash or a dot and a quoted button name never splits.
- **Amendment (2026-12-14, the route above its details):** opening the route details hid the very route they describe — the sheet takes most of a phone's lower half, the camera never moved, and near the map's south edge the camera limit stopped a hand drag from lifting it. Not a decision, a side effect of the invariants below; now the one exception to them. When the details open and the drawn route (its lines, hexes and A / B pins) is not wholly visible between the top of the map and the sheet's resting top, the camera glides vertically (250ms, instant under reduced motion; never a zoom, never sideways) just enough to show it with a margin — a route taller than that band is centred in it; a route already in view does not move. While the details are open `bottomInset()` counts the sheet, so a southern route can rise above it; when they close the camera glides back inside the ordinary limit (only if it was beyond it), so the next drag never jumps. The pure step is `Geo.revealShift()`. The details now also close on a press outside the sheet and the bar, as the amendment above already promised and the legend and menus did (the press still pans the map). Phone layout of the player page only; desktop, tablet and the GM view are unchanged.
- **Not changed (invariants):** the shared camera (no fit, no re-centre on open/close of any sheet or on a display switch — except the route lift above), the route algorithm, fog, the link format, storage, the page gutter and loading skeleton.
- **Where:** `css/journey2.css` (phone block under "a touch phone on the player page"), `js/journey2-view.js` (`routeStatsHtml`, `routeBubbleText`, the chip step, `data-j2-legend-close`, `revealRouteAboveSheet`, `settleCamera`, `bottomInset`), `js/journey2-geometry.js` (`revealShift`), `data/i18n.json` (`journey2_route_terrain_name`, `_perhex`, `_hexcount`, `journey2_route_title_pl`, `journey2_legend_close`), `tests/journey2-phone-sheets.test.js`.

## PD-084: An environment written for several tiers, and tables inside a feature

- **Status:** Active
- **Date:** 2026-10-29
- **Why:** the Dungeons of Drakkenheim May 2026 playtest packet prints "Search the Ruins" as "Tier 2-4 Exploration Event, Difficulty 13/16/19" — one stat block that is native to three tiers at once, with a difficulty per tier — and its Delerium Hunt and We’re Not Alone features carry real tables.
- **Decision (tiers):** an environment may carry `tiers: [2, 3, 4]` (two or more ascending integers 1–4; `tier` stays the lowest, so sorting, Prep, Journey lists and the tier a plain read uses are unchanged) and `difficulty_by_tier: { "2": 13, "3": 16, "4": 19 }` (one number per own tier; `difficulty` equals the entry for `tier`). In the detail card every own tier carries the native dot, switching among them shows that tier’s printed difficulty and never rescales damage or DCs (nothing is "retiered"); a foreign tier scales from the nearest own tier (the lower one on a tie) and its tooltip names that original. The catalogue filters by ANY own tier, the card badge reads "2–4" (a non-consecutive set reads "1, 3"), Prep’s tier filter/search and region badges follow. Pure helpers: `js/env-tier-utils.js` (`EnvTierUtils`); validator: `validateEnvMultiTier()`.
- **Decision (tables):** a feature `description` may contain a table written as consecutive `| a | b |` lines — the first row is the header, a `| --- | --- |` rule is optional, the first cell of every body row is a row header. Cells take the same rich text as a paragraph (dice buttons, bold). It renders as `.feature-table` in `renderFeatureBody()`; no other markup (merged cells, alignment) exists. Search and exports treat it as plain text.
- **Where:** `js/env-tier-utils.js`, `js/app.js` (`retierFor`, `retierDifficulty`, the tier pills, `buildFeatureTable`), `js/prep-utils.js`, `css/styles.css` (`.feature-table`), `scripts/validate-data.js`, `tests/env-tier-utils.test.js`, `tests/data-validation.test.js`.

## PD-085: Adaptive My Lists covers — every card wears one, from honest pictures only

- **Status:** Active
- **Date:** 2026-10-30
- **Why:** only 3 of 329 environments have a painting, so most list cards had no cover and stood shorter than the few that did (the grid was reordered "covered first" to hide the seam). The Artwork Crop Labs, the biome source audit and the archetype classification settled what art exists and how it crops.
- **Decision (cover):** every list card has a 90px cover. One distinct picture is full width, two are halves, three or more are thirds — never more than three tiles, never the same picture twice, no `+N` badge, no mosaic. A list with nothing honest to draw (empty, or only environments no picture suits) gets a quiet neutral panel (ink, fine ruling, one small ornament), the same size, aria-hidden. `listsCoveredFirst()` is gone: lists render in creation order.
- **Decision (sources, first match per environment):** its own painting (`ENV_ART`) → explicit override → the thematic archetype picture it is judged to *fit* (`ARCHETYPE_FIT`, strong or acceptable) → its biome's picture → nothing. Taxonomy is not artwork: the classification says what an environment is about, `ARCHETYPE_FIT` says whether a picture actually shows it, and "poor" fits (moors, passes, plazas, water, bones, Forced Penance) fall to biome. No runtime keyword or AI matching.
- **Decision (biome art):** the Journey 16:9 landscapes, re-cut from the 1672px masters (`img/list-covers/`), never the 1:3 Catalog strips. `universal` has no picture and `settlement` (a sunset harbour) is drawn only for explicit overrides (`port-city`, `raiding-party`) — 130 of 329 environments therefore add no tile.
- **Decision (selection):** group by picture identity; score = class (painting 100, strong 60, acceptable 50, biome 40) + 20 × share of the list; keep the best three, shown in catalogue order of their first member; ties by share, first member, id. Derived on every render from the current members, never stored.
- **Not changed:** Catalog art, Prep thumbnails, Journey art, `ENV_ART` / the detail-card backdrop, the classification dataset, list data and storage.
- **Where:** `js/list-cover-art.js` (registry), `js/list-cover-utils.js` (rules), `js/app.js` (`listCoverHtml`), `css/styles.css` (`.list-card-cover`), `scripts/generate-list-covers.js`, [docs/research/adaptive-list-covers-implementation.md](research/adaptive-list-covers-implementation.md).


## PD-086: List covers, Phase 2 — seven more archetype pictures, mapped one environment at a time

- **Status:** Active (amends PD-085's picture set; its rules are unchanged)
- **Date:** 2026-10-30
- **Decision:** `storms-and-calamity`, `infernal-and-profane`, `drowned-depths`, `strongholds-and-sieges`, `monster-lairs`, `cursed-and-blighted-lands` and `fey-and-enchanted` join the registry, each with a single variant. Only 22 environments are mapped (`ARCHETYPE_FIT`); every other environment in those taxonomy groups keeps its biome picture or none. The pictures are specific scenes (a tornado, a fortress-city of Hell, a dragon's bone cavern…), so a shared archetype id is never enough. `starfaring`, `sacred-sanctuaries` and `streets-and-towns` have no approved picture: they stay out of the registry, `SOURCES` and `ARCHETYPE_FIT` until new art is approved.
- **Where:** `js/list-cover-art.js`, `scripts/generate-list-covers.js [stem…]`, [docs/research/adaptive-list-covers-phase2.md](research/adaptive-list-covers-phase2.md).

## PD-087: List covers, Phase 3 — the revised Starfaring, Sacred Sanctuaries and Streets & Towns pictures

- **Status:** Active (amends PD-086's picture set and its "not approved" clause; PD-085's rules are unchanged)
- **Date:** 2026-11-02
- **Decision:** The revised (V2) `starfaring`, `sacred-sanctuaries` and `streets-and-towns` illustrations are eligible for My Lists, each with a single variant, subject to explicit environment-by-environment `ARCHETYPE_FIT` mappings. Only 9 environments are mapped; a shared taxonomy archetype is never enough (a spaceport is not a warship, a Marian-style statue temple is not a stone circle, a cheerful market street is not a slum). Catalog, Prep and Journey artwork are unchanged. The registry holds fourteen archetype pictures.
- **Where:** `js/list-cover-art.js`, `scripts/generate-list-covers.js`, [docs/research/adaptive-list-covers-phase3.md](research/adaptive-list-covers-phase3.md).

## PD-088: List covers, Phase 4 — the complete 28-picture library

- **Status:** Active (amends PD-087's picture set; PD-085's rules are unchanged)
- **Date:** 2026-11-02
- **Decision:** The remaining fourteen archetype illustrations (crypts & tombs, taverns & inns, blighted mires, archives & libraries, planar rifts, arenas & duels, chase & ambush, intrigue & underworld, time & dream (V2), dungeon delves, perilous passages, seafaring, sinister woods, sky realms (V2)) are eligible for My Lists, one variant each, through explicit environment-by-environment `ARCHETYPE_FIT` mappings: 53 environments, of which `local-tavern` (from streets & towns) and `gnarled-glen` (from cursed & blighted lands) move to the picture that shows them exactly. The registry holds all 28 taxonomy archetypes. Where a place's lore names no setting (`universal`) a picture is used only if the lore itself names the scene it shows (an ambush, a blocked road, a time loop). Catalog, Prep and Journey artwork are unchanged and stay on their existing art pending a separate decision.
- **Where:** `js/list-cover-art.js`, `scripts/generate-list-covers.js`, [docs/research/adaptive-list-covers-complete-library.md](research/adaptive-list-covers-complete-library.md).

## PD-089: Catalog strips — conservative, context-adaptive thematic artwork

- **Status:** Active (the Catalog-only rollout the Artwork Lab V3 evidence pointed to; PD-085's My Lists rules and PD-088's picture set are unchanged)
- **Date:** 2026-11-02
- **Decision:** The Catalog card's 95px vertical strip may wear a thematic picture instead of its biome strip, but only when two independent gates both pass. **Semantic:** the environment is mapped to that picture in `ARCHETYPE_FIT` (never loosened, never inferred from a taxonomy id). **Contextual:** the picture was reviewed *in the real strip* and is recorded in `js/catalog-art.js` as `all` (any mapped fit may wear it), `strong` (it reads, but weakly — dark, generic or small-subject — so only a `strong` fit may) or `none` (it fails the strip; the biome keeps the card); a picture with no entry is never used. Order: own painting → explicit override (the harbour) → approved thematic picture → the unchanged biome strip. The three paintings (Cauldera Valley, Field of Dreams, Ouroborean Pass) now wear their own strips here, since an environment's own picture outranks a shared one. Unreviewed, ambiguous and strip-failing cases keep the biome: Time & Dream (a strip holds one of three seasons), Monster Lairs, Chase & Ambush and Intrigue & Underworld (marginal, and no environment has a strong fit), every acceptable fit of a `strong`-only picture. No score, brightness measure or randomness decides anything; no CSS blur, darkening or tint is applied. Every thematic strip is cut once per picture as a dedicated 1:3 window of its master (full height, `x` set per picture, independent of the My Lists crops) at 100/200/250/300 px AVIF + a 200 px WebP, so the card's markup, `sizes`, lazy loading and geometry are exactly the biome strip's. Session Prep thumbnails, the central column, Journey and My Lists are untouched and stay on their existing art pending a separate decision.
- **Where:** `js/catalog-art.js`, `scripts/generate-catalog-art.js`, `catalogArtHtml()` in `js/app.js`, `img/catalog-art/`, `tests/catalog-art.test.js`, [docs/research/catalog-context-adaptive-artwork-integration.md](research/catalog-context-adaptive-artwork-integration.md).

## PD-090: Semantic Artwork Reuse — a small curated override table, not a framework

- **Status:** Active (applies the LIMITED GO of the Semantic Artwork Reuse Labs V1/V2; PD-085, PD-088 and PD-089 are unchanged)
- **Date:** 2026-11-03
- **Decision:** Semantic Artwork Reuse is supported **only** through a small set of explicitly approved, environment-specific overrides: `SEMANTIC_OVERRIDES` in `js/list-cover-art.js` (environment id → one of four pre-cut crops of an archetype master, per context `catalog` / `lists`). Six environments are approved (`bustling-marketplace`, `city-festival`, `resting-dagger-inn`, `the-dungeoneer`, `chapel-of-st-brenna` in the Catalog; the first four plus `garden-of-the-tranquil-order` in My Lists). A generalized semantic-region production framework (crop editor, region registry, runtime or AI region discovery, scoring, a second taxonomy) is **not authorized**; a new crop is a new reviewed table row plus a generator entry, judged on semantic correctness AND visual improvement (neither alone). Rejected (`chthon-verlies`, `gang-hideout`, `pitched-battle`) and deferred (`heist`, `murder-mystery`) candidates keep their previous artwork. Precedence: the environment's own painting, then `ENV_IMAGE_OVERRIDES`, then the crop (this context only), then `ARCHETYPE_FIT`, the biome and the neutral fallback; `ARCHETYPE_FIT` is never reclassified for a crop, and a missing or failing derivative falls back to the previous artwork. My Lists deduplicates by **parent artwork**: a crop and its parent's whole picture, or two crops of one parent, are one cover tile; `COVER_MAX`, scoring and geometry are unchanged. Session Prep and Journey do not read the table.
- **Where:** `js/list-cover-art.js`, `js/list-cover-utils.js`, `js/catalog-art.js`, `catalogArtHtml()` / `bindCropFallback()` in `js/app.js`, `scripts/generate-semantic-crops.js`, `tests/semantic-overrides.test.js`, [docs/research/curated-semantic-artwork-overrides.md](research/curated-semantic-artwork-overrides.md).

## PD-091: Session Prep — conservative, context-adaptive environment thumbnails

- **Status:** Active (the Prep rollout of PD-089's rules at the 48 px size; PD-085, PD-088, PD-089 and PD-090 are unchanged)
- **Date:** 2026-11-03
- **Decision:** Session Prep environment thumbnails (the 48 px picker row and the 40–44 px selected-environment tile) may wear a thematic archetype picture instead of the biome tile, but only when two independent gates pass. **Semantic:** the environment is mapped to the picture in `ARCHETYPE_FIT` (mandatory, never loosened). **Contextual:** the picture was reviewed *at 48×48* and is recorded in `js/prep-art.js` as `all`, `strong` (reads weakly — only a `strong` fit may wear it), `rejected` or `deferred` (the biome keeps the row); no entry = never used. Order: own painting (now also shown in Prep) → approved thematic picture → the unchanged biome tile. Recognizability at the real size outranks coverage: 90 thematic + 3 painted of 329 environments, 236 stay biome; Chase & Ambush, Cursed & Blighted Lands, Intrigue & Underworld and Monster Lairs fail the tile, Time & Dream is deferred. Catalog and My Lists keep their own independent suitability and crops; `ENV_IMAGE_OVERRIDES` and `SEMANTIC_OVERRIDES` (PD-090) are **not** read in Prep and are not automatically eligible — enabling any needs a separate approval. Each picture is cut once from its original master as a dedicated square (48/96/144 px WebP, the biome tile ladder), never from a Catalog or My Lists derivative; no sharpening, blur, tint or CSS filter. Both Prep views resolve through one function, a failing file falls back to the biome tile, and resolution is deterministic (no random alternates, no diversification engine). Row geometry, the three-column layout, adversary and item art, session behaviour, Journey, Catalog and My Lists are unchanged.
- **Where:** `js/prep-art.js`, `scripts/generate-prep-art.js`, `prepEnvThumbAttrs()` / `prepEnvThumbHtml()` / `centralEnvCardHtml()` in `js/app.js`, `img/prep-art/`, `tests/prep-art.test.js`, [docs/research/session-prep-context-adaptive-artwork-integration.md](research/session-prep-context-adaptive-artwork-integration.md).


## PD-092: My Lists uses Adaptive 3-or-2 cover composition

- **Status:** Active (applies the Cover Composition Lab V2 recommendation; PD-085's selection rules, PD-088, PD-090 are unchanged)
- **Date:** 2026-11-03
- **Decision:** After the existing selector has chosen up to three distinct, family-deduplicated pictures, a list cover keeps the three-panel triptych only when **all three pictures read at about one-third width and at most one is visually busy** (`PANEL_REVIEWS`, one `{ readsAtThird, busy }` record per `IMAGES` id, crops included). Otherwise it shows two equal-width panels: the picture that fails at a third is dropped, else a busy one, ties going to the lowest existing rank, survivors in catalogue order. Empty, single-image and two-image covers are unchanged. A picture with no review keeps the triptych (never a silent default).
- **Invariants:** artwork selection stays independent of composition (eligibility, ranking and parent-source dedup run first and are untouched); no new ranking or classifier; no randomization (a cover is a pure function of the list's members); no new layout type, public control, stored field or image generation; Catalog, Session Prep and Journey never read the reviews.
- **Where:** `composeCover()` in `js/list-cover-utils.js`, `PANEL_REVIEWS` in `js/list-cover-art.js`, `tests/adaptive-cover-composition.test.js`, [docs/research/my-lists-adaptive-cover-composition-v2-integration.md](research/my-lists-adaptive-cover-composition-v2-integration.md).

## PD-093: The tier formula "T" in a multi-tier card, and one record per printed variant

- **Status:** Active (extends PD-084; PD-075's shared names are unchanged)
- **Date:** 2026-11-05
- **Why:** Fractus, the Broken World prints its eleven storms once for several tiers and writes the scaling into the text — `Td6+T` damage, "Spend up to (T) Fear", `Challenge Countdown (T+2, T+1)`, "(T)x2 BP" — where T is the tier the storm is run at. The same book also prints some environments more than once (Collapsing Floor for the Pirates and for the Dread/Rift adventure variants; Dread Mire and Heart of the Mire as "slightly modified" reprints of Incredible Creatures).
- **Decision (tier formula):** in an environment that carries `tiers` (PD-084), a bare `T` in a feature's `description` means the tier the detail card is read at (the tier pill). `EnvTierUtils.substituteTier()` spells it out before dice, countdowns and DCs are looked for, so `Td6+T` at tier 3 is the ordinary dice button "3d6+3", `(T)` is the number (no parentheses), `T+2` is 5 at tier 3 and `(T)x2` is the product. A marker such as `T3/4` in a feature name (a feature that only applies at those tiers) is not a formula and stays text; so does a "T" inside a word. The formula is opt-in per environment (only a card with `tiers` reads it, so no existing text changes), and text that carries it scales itself, so it is never retiered a second time by the foreign-tier rule. `prompt` text and feature names are not substituted. A two-number countdown such as "(6, 5)" is plain text, not a button (the countdown parser reads one number).
- **Decision (variants):** an environment the book prints in several versions is one **record per printed version**, never a merged card with a long union of features and never a version switch in the overlay: `collapsing-floor-pirates` / `collapsing-floor-dread` (names "Collapsing Floor (Pirates)" / "(Dread)"), and `dread-mire-fractus` next to the Incredible Creatures `dread-mire` (same display name, PD-075; the `source` tells them apart). Fractus' Heart of the Mire is a mechanically identical reprint of the Incredible Creatures one (only the Primary Combatant's default and a shorter adversary list differ), so by the "one environment, one entry" rule it was deleted and `heart-of-the-mire` stays (owner decision, 2026-11-05). Tier-scaled storms stay one record each (PD-084). A version switcher is revisited only if several more cases appear.
- **Decision (storms):** each storm also carries the book's two Traversal features, "See You on the Other Side" and "Welcome to My Domain!". They are not in `features`: they live in the optional `traversal` field (`{ note, features }`) and render as a collapsed "Traversal (2)" section at the very bottom of the overlay, reusing the Story Seeds disclosure, with a one-line note saying when to use them (the PCs must travel through the storm). The type stays `event`.
- **Decision (countdown pairs):** a countdown written with two sizes, "Challenge Countdown (6, 5)", renders as two countdown buttons one after the other: the first reads "Countdown (6)" (the label starts at the keyword, as for any countdown), the second "(5)" (full name as its accessible name). Any list of integers is handled the same way (`COUNTDOWN_PAREN_RE` group 4, `findCountdownMatches().values`); "(X)" stays plain text. This also reaches The Metal Throne of Sin's "Countdown (6, 3)".
- **Where:** `js/env-tier-utils.js` (`usesTierFormula`, `substituteTier`), `renderRichBlocks()` in `js/app.js`, `tests/env-tier-utils.test.js`, [docs/data-contracts/environments.md](data-contracts/environments.md).


## PD-094: A "Storms" pill in the Type filter, driven by an optional `tags` field

- **Status:** Active (2026-11-06)
- **Why:** a GM looking for weather had no way to find it: 16 of the 18 storms sit in the catch-all `universal` biome among 50 unrelated events, and their names do not share a word (Hail, Lightning, Magical Storm, Tornado).
- **Decision:** an environment may carry `tags: ["storm"]`. The Type dropdown offers **Storms** (`type=storm` in the address, `stormOnly` in the filter state), exactly like the Region pill: a pseudo-type in the same group, shown only where the environments in view hold a storm. It is not a biome (never add a biome id; storms would be dealt to Journey hexes) and not a type (`event` stays, PD-093).
- **The 18:** Fractus' eleven (torrential-rain, hail, blizzard-cold, lightning, violent-winds, elemental-chaos, life-draining, plague-poison, searing-light, spatial-rifts, reality-time-altering) plus magical-storm, megastorm, unbound-arcanostorm, thunderstorm, tornado, snow-squall, flickerstorm. Not tagged on purpose: stinging-winds, volcanic-eruption, forest-wildfire, raging-fire, rain-ritual.
- **Where:** `data/environments.json`, `scripts/validate-data.js` (`ENV_TAGS`), `js/route-utils.js`, `js/app.js` (`renderToolbar`, `envMatchesFilters`), `data/i18n.json` (`type_storm`).


## PD-095: Storm pictures — eight weather pictures as variants of `storms-and-calamity`

- **Status:** Proposed (local review 2026-11-11, not committed; needs the owner's approval)
- **Decision:** eight generated 16:9 masters (`img/cover-archetypes-source/storm-*.png`: downpour, lightning, hail, blizzard, miasma, lifedrain, radiance, arcane) are extra variants of `storms-and-calamity`, mapped one environment at a time (thunderstorm, torrential-rain, lightning, hail, blizzard-cold, snow-squall, plague-poison, life-draining, searing-light, magical-storm, unbound-arcanostorm, elemental-chaos). The original tornado picture and its environments are unchanged; violent-winds, flickerstorm, spatial-rifts, reality-time-altering and Rondolo stay unmapped. Every picture passed the Catalog, Prep and My Lists reviews of the real components; hail (Catalog, Prep) and downpour (Prep) are `strong`-fit only. Evidence: [docs/research/storm-art-review/REPORT.md](research/storm-art-review/REPORT.md).
- **Where:** `js/list-cover-art.js`, `js/catalog-art.js`, `js/prep-art.js`, `scripts/generate-list-covers.js`, `img/list-covers/`, `img/catalog-art/`, `img/prep-art/`.


## PD-096: The open card's ground is a compositor layer of its own

- **Status:** Active (2026-11-11)
- **Why:** while a stat block scrolled, the catalogue behind it sometimes flickered through the card itself (Thunderstorm, Chrome; never caught on a screenshot). The card lives in the overlay's scrolling layer; on a fast scroll Chrome can show that layer before its tiles are rastered, and for that frame the card is missing and only the translucent `--ink-overlay` (0.80) stands between the reader and the catalogue.
- **Decision:** `.modal::after` repaints the card's `--ink-card` as a plain rectangle (no radius, stopping short of the rounded corners) on its own layer (`will-change: transform`). One solid fill on its own layer is drawn without raster, so the card's ground is always present even when its text is a frame late. The overlay keeps its translucent dim; making it opaque (tried first, same day) removed the flicker but also the dimmed catalogue the card is meant to sit over, and was reverted.
- **Follow-up (same day, from a screen recording, Chrome 157 on a Retina Mac):** the flicker that remained was a different failure. Frame-by-frame, right after opening a section (Traversal) or while scrolling, Chrome presented single frames with every layer above the catalogue missing — overlay dim, card, header, filter bar and language pill all blank, the catalogue alone at full brightness. The filter bar's glass (`.catalog-bar-wrap::before`, a live `backdrop-filter`) was still blurring under the open card; the header's was already switched off for the same reason. While any card is open the filter bar's ground is now solid `--ink` with no blur (`body:has(.modal-overlay) .catalog-bar-wrap::before`) — under the 0.80 dim the difference is invisible. Rule: no live `backdrop-filter` under an open overlay.
- **Where:** `css/styles.css` (`.modal`, `.modal::after`, `body:has(.modal-overlay) .catalog-bar-wrap::before`).


## PD-097: Darkheart Forest compatibility — a curated sidecar manifest, never an edit of the catalogue

- **Status:** Active as a data foundation (2026-11-16); no route, dashboard or scene generator exists yet.
- **Why:** a planned campaign companion page for The Darkheart Forest (a hexcrawl by DNGN CLUB GAMES) needs to deal one of twelve outcomes (the Hope/Fear parity table: Creature, Landmark, Hazard or Resource, each failure/success with Hope/Fear) and dress it with an existing environment, or a fragment of one. The catalogue cannot say which environments fit which outcome, and a fragment shown alone can mislead (a hostile feature in a safe scene, a countdown that contradicts the outcome's, a setting name from another book).
- **Decisions (owner, 2026-11-16):**
  1. Forest-first, not forest-only.
  2. An eligible environment is `native-forest` (tagged forest), `naturally-compatible` (terrain-neutral, nothing in the shown text contradicts a forest hex) or `conditionally-adaptable` (only through a reviewed adaptation).
  3. The original catalogue's content stays unchanged.
  4. Existing environment ids are used.
  5. A feature is referenced by environment id, English feature name and type, plus a content fingerprint; **no feature ids are added across the catalogue**.
  6. The mapping lives in its own `data/darkheart-scenes.json`.
  7. A scene is FULL, PARTIAL or explicitly curated ADAPTED.
  8. The twelve outcomes stay distinct.
  9. The Darkheart encounter rules take precedence over a conflicting source mechanic.
  10. Source rules are never rewritten, stripped or substituted automatically; a change exists only as a reviewed adaptation shown beside the source.
  11. No runtime AI: all mappings are curated build-time data.
- **Behaviour chosen on top of those:** a scene whose source changed meaningfully (a changed English word, number or feature type; case, punctuation, quotes and Russian-only edits do not count) is withheld from play and fails `validate-data` until a person re-reads it and re-pins or suspends it. Environment-level drift is only a warning. An environment is reviewed individually: `reviewed`, `reviewed-none` (with a reason) or `pending`; an environment not in the ledger is simply unreviewed, not an error. `potential_adversaries` is a GM suggestion list, never part of a scene unless the scene says `adversaries: "source"` (whole-environment scenes only).
- **Not decided here (open questions):** a measurable meaning of the outcomes' "deadly" and "neutral" (since settled by PD-106: the environment is chosen for its theme, and the Master sets how deadly it is, with suggested dual countdowns in GM Guidance); the generator's display of the separated Darkheart text; whether Darkheart hexes other than forest exist and are wanted.
- **Where:** `data/darkheart-scenes.json`, `js/darkheart-scenes.js`, `scripts/validate-data.js`, `scripts/darkheart-review-report.js`, `tests/darkheart-scenes.test.js`, [docs/data-contracts/darkheart-scenes.md](data-contracts/darkheart-scenes.md).

## PD-098: Darkheart is a flexible improvisation assistant; encounters are assembled by a pure, advisory engine

- **Status:** Active (2026-11-16). Data and pure logic when decided; PD-099 now builds the page on it and amends decision 7 (relevance of source adversaries is the scene's, not the environment's).
- **Why:** the first compatibility audit treated Darkheart like an exact-match simulator and deferred good sources because they did not match an outcome word for word or hinged on "deadly"/"neutral". A Master improvises terrain, scale, NPCs, hostility, countdowns and difficulty as a matter of course.
- **Decisions (owner, 2026-11-16):**
  1. ADAPTED is a first-class, normal match kind; FULL, PARTIAL and ADAPTED all stay. The source must still carry meaningful narrative material; no scene is added to raise coverage.
  2. Concise bilingual GM guidance (`guidance`, any match kind) records *what the Master may adjust* without touching the source; recorded changes to source wording stay explicit `adaptation` records with an exact quote. Original catalogue content is never changed or substituted.
  3. Every strict check stays (structure, references, fingerprints, stale quotes, recorded adaptations, terrain/tier, bilingual text). Flexibility is in what may be authored, not in what is checked.
  4. No numeric definition of "deadly" or "neutral" is required for compatibility.
  5. The Scene Composer has four independently regenerable components (Darkheart Outcome, Environment Selection, NPC, Encounter Composition). Darkheart rules stay authoritative for the outcome; nothing here may modify GM Fear, Forest Difficulty, quest countdowns or expedition state.
  6. The encounter engine reuses `BattlePoints.calculate()` for every cost, budget and modifier, the existing Potential Adversaries parser for environment adversaries, and the single FreshCutGrass encoder for hand-off. It invents no stat block, rescales nothing, calls no external API and adds nothing to the adversary database.
  7. Adversary priority: (1) the environment's resolved Potential Adversaries, (2) narratively compatible catalogue adversaries (an explicit name-theme table, not a guess at stats), (3) same-tier role fillers, never unrelated enemies; "optional" outcomes never use fillers. Same tier is preferred; one tier below is allowed only because the Battle Guide's lower-tier adjustment covers it, and is flagged; above-tier is excluded unless the Master locks it (then warned). *Superseded by PD-108: only the party's tier.* Minions are taken as full groups equal to the party size (a group costs 1).
  8. Battle Points are guidance, not a guarantee. A recommendation that cannot fill the budget with fitting adversaries is returned *partial* with a warning rather than padded.
  9. Combat posture follows the outcome: hostile creature recommended; neutral creature prepared, never forced; NPC in peril, hazards and guarded resources optional; side quests, landmarks and useful resources none unless the Master locks adversaries.
- **Not decided here:** the dashboard UI; NPC generation (only its integration contract is defined); whether Minion quantity should be exposed in Prep (Prep stays binary, PD-001/PD-002; only the new optional `quantities` argument of `buildFreshCutGrassEncounterUrl` carries counts, and nothing in Prep passes it); whether FreshCutGrass reads `q` for a Minion as individuals or groups (untested).
- **Where:** `js/darkheart-encounter.js`, `tests/darkheart-encounter.test.js`, `js/darkheart-scenes.js` (`guidance`, new adaptation kinds), [docs/data-contracts/darkheart-scenes.md](data-contracts/darkheart-scenes.md), [docs/data-contracts/scene-composer.md](data-contracts/scene-composer.md).

## PD-099: The Darkheart Forest page — a playable expedition loop on the pure modules

- **Status:** Active (2026-11-16). First vertical slice: `#/darkheart`, the fifth bookmark. Not deployed.
- **Why:** the Darkheart Hexcrawl needs its own table companion: a Master rolls the Wayfinder, travels, and needs a scene, an NPC and (sometimes) a fight that belong together, with the mechanical bookkeeping done. No runtime AI, no backend, no change to the catalogues.
- **Rules (the printed book, verified against its page 3, plus the Duality Dice):** FD starts at 15, +1 per new hex, never below 15, 30 = trapped; the Wayfinder rolls Hope d12 + Fear d12 + modifier against FD; matching dice are a critical success (a success with Hope that keeps its parity); parity picks Creature (both odd), Landmark (both even) or Hazard on a failure / Resource on a success (mixed); a Landmark of a failed roll costs +2 FD (with Fear) or +1 FD (with Hope), or that much GM Fear instead; "Whisper in the Dark" rests lower FD by 1 (short) or 1d2+1 (long), never below 15.
- **Decisions (owner, 2026-11-16, and the choices taken to implement them):**
  1. The roll is a **pure preview**; only **Confirm Arrival** commits, and it consumes the dice, so it cannot apply twice. Editing a die, regenerating a scene, an NPC or an encounter never changes the campaign. Every committed change (arrival, rest, a Fear/FD correction, a reset) keeps the state before it: **Undo** is exact, 20 deep; a new expedition is itself undoable, so a reset needs no backup file.
  2. **GM Fear is automatic in one place only:** a roll *with Fear* (not a critical) gives the GM 1 Fear, the standard Duality rule for an action roll, shown before confirming with a checkbox to decline. The pool is capped at 12 (Daggerheart's). The Landmark cost is the players' choice (FD or Fear), asked at confirmation. Manual ±1 correction of Fear and FD is always available. **For GM review:** the book states "players choose" only for the dark omen; the tragic place is treated the same; and the Fear on a Fear roll is the core rule, not the book's own words.
  3. The scene is dealt only from `getSelectableScenes()` for the outcome and tier, and **not repeated until the eligible pool is spent**. An outcome with no scene shows its Darkheart rule and a clear no-match state; nothing unrelated is substituted.
  4. **Compatibility is enforced at the composition boundary** (`DarkheartComposer`): a scene is dealt only for an outcome its manifest entry maps, and `encounterFor()` refuses any other outcome or tier. The low-level engine stays reusable.
  5. **Narrative coherence is the scene's.** A manifest scene may declare `encounter.themes`; `data/darkheart-affinity.json` files the adversaries the pilot needs under eight themes (a small, explicit, reviewable layer, validated against `data/prep.json`). Source adversaries count only where the shown material names them (a whole environment shown with its list), or where their themes match the scene's; an adversary hidden because its source was left out is not assumed to fit. A scene with no theme suggests no enemies. Role fillers come from a theme's declared `related` themes only, never for optional combat. Budget is never spent on unrelated enemies: a shortfall is a partial recommendation.
  6. The page shows the book's rule (`OUTCOME_RULES`, bilingual) in its own gold-framed block, apart from the environment's text, which is read by reference from the catalogue and never copied; adaptation and guidance sit beside, labelled as this site's.
  7. The NPC generator is deterministic tables (name, ancestry, one look, one line of situation-specific dialogue, one need), EN and RU, with a drawn silhouette avatar; no biography. The NPC and each adversary can be locked; regenerating the scene leaves both alone.
  8. **FreshCutGrass ignores a quantity in a shared link** (verified 2026-11-16: `q: 3` and `q: 4` showed one of each), so the export carries one entry per adversary, as Prep does, and the page says to set quantities there. `encounterBuilderUrl` keeps its optional quantities argument for a day that changes.
  9. State is one key, `dhcodex_darkheart`, through `SafeStorage` with its own validator; scene data is fetched lazily on the first visit through the versioned-data URLs and analysed with the same `analyzeManifest` as CI, so a stale mapping is withheld in the browser too.
  10. The fifth bookmark is **ember orange** (`--rb-darkheart`), a recolour of the existing gold cloth master (the generator's `tint`), sharing every length, motion and `aria-current` rule. The brand title steps aside below 1040px (was 900px) to make room for five ribbons; on a phone the header still fits at 375px.
- **Coverage:** all twelve outcomes now have a reviewed scene (15 scenes): four were added (briar-thicket-snapping-vines, faestone-wode-guarded-lore, mother-o-gold-golden-judge, unsettling-forest-warning-totem) under the flexible model.
- **Not in this slice:** the hex map, Bastion merchants, quest management, more scenes (394 environments are unreviewed), tier 3–4 scenes (only tiers 1–2 exist; a tier-3 party sees the no-match state), a Forest Difficulty reduction from Bastion, touch-first tuning, and sound.
- **Where:** `js/darkheart-{expedition,composer,encounter,npc,view,scenes}.js`, `css/darkheart.css`, `data/darkheart-{scenes,affinity}.json`, `js/app.js` (`darkheartData`, `renderDarkheartPage`), `js/safe-storage.js` (`sanitizeDarkheart`), `tests/darkheart-*.test.js`.

## PD-100: Environment tier never filters a Darkheart scene; the page reads the card at the Party Tier against the Forest Difficulty

- **Status:** Active (2026-11-16). Corrects PD-099's first slice, which restricted scenes to the environment's own tiers.
- **Why:** DARKHEART HEXCRAWL V1.1 uses the **Forest Difficulty** (15, +1 per new hex) for every Action and Reaction while exploring. It is independent of Party Tier and of an environment's original tier and difficulty, so none of the three may decide what can be dealt.
- **Decisions (owner):**
  1. The manifest has **no `tiers` field** (a leftover one is an error) and the runtime does not filter by tier: every reviewed scene is selectable at Tier I–IV, whatever tier its source was written for. The earlier plan to find separate Tier III–IV coverage is cancelled; coverage is reported **by outcome**.
  2. The page shows the environment's own text through the card's shared renderer: damage dice scale with the card's existing `retierFor`/`retierDamage` (no second algorithm), every check DC is replaced by the **current Forest Difficulty**, and nothing is written back to `data/environments.json` or the manifest.
  3. The environment is read at the **Party Tier by default**, with an optional GM override (`envTier`, a segmented control under the source text, persisted, not a campaign event). Changing the Party Tier never changes the Forest Difficulty.
  4. Adversary selection and Battle Points stay tied to the **Party Tier**; the environment's tier is a different concept.
  5. Provenance and structure are untouched: fingerprints still pin the environment's tier and difficulty (an edit re-pins its reviews), source quotes, sibling checks and the ledger are as before.
- **Where:** `js/darkheart-scenes.js` (no tier check), `js/darkheart-composer.js` (`eligibleScenes(selectable, outcome)`), `js/app.js` (`renderEnvTextForDarkheart`, the `fd` field of the shared `retier` object), `js/darkheart-view.js`, `tests/darkheart-playable.test.js`.

## PD-101: Darkheart V1 hardening — rests, Fear, Bastion, expeditions and a wider scene pool

- **Status:** Active (2026-11-16). Sources: DARKHEART HEXCRAWL V1.1 (verified against its pages 1–3) and the Daggerheart SRD 2.0 as the project knows it. **The SRD is not in this repository**, so the rest rules below are the standard ones from memory and each is a switchable house rule, not a hidden one.
- **Rules corrections:**
  1. A normal roll *with Fear* gives the GM 1 Fear; a critical success is a Hope result and gives none; the pool holds at most 12. House rule `fearOnRoll` (default on) switches it off; manual ±1 correction always exists.
  2. **Rests.** Short rest: FD −1. Long rest: FD −(1d2+1), the d2 rolled by the page with the Master's own number accepted instead. Never below 15. **Whisper in the Dark is the campaign's additional downtime move and the only place FD drops**: there is no separate Bastion reduction. Standard Daggerheart also gives the GM Fear from a rest (1d4 short, 1d4 + heroes long, cap 12; house rule `fearOnRest`) and forces a long rest after three short ones in a row (`shortRestLimit`, the tally persists across expeditions and resets on a long rest or a new campaign).
  3. **Outcome limits on resting.** Dark omen: no rest at all. Tragic place: rest allowed, FD cannot be reduced, so the Whisper is off. Foreshadowed danger ("only 1 downtime move"): *ambiguous* whether Whisper in the Dark counts inside that one move; the page keeps the rest and makes the Whisper an explicit checkbox, on by default, reversible. Campfire ("rest without fear"): read as "without danger"; whether the SRD Fear still applies is the per-rest checkbox.
  4. **Traversal.** The roll is made against FD as it stands; only the arrival raises it by 1 (tested). One confirmation applies once and consumes the dice. The dark omen's "players choose" is explicit in the book; the tragic place's FD-or-Fear choice is **not** assigned in the book, so the page states "the book does not say who chooses: decide at your table" and leaves it a reversible radio.
  5. **Return to Bastion.** "May retreat at any time": no danger → a declaration; danger present → a Group Roll against FD (the Master says whether danger is present); a failed roll is used on the Traversal tables for a random adjacent hex, shown abstractly (a new arrival, FD +1, outcome from the roll, flagged "failed retreat"), no map invented. A Group Roll with Fear gives the GM 1 Fear like any action roll. Bastion changes nothing by itself.
  6. **Three resets.** *Continue* the expedition; *Return to Bastion* (phase only); *New expedition* (FD 15, hexes 0, log cleared; **GM Fear, party, house rules and the short-rest tally stay**; scenes already shown are remembered); *New campaign* (everything, Fear included). All are committed and undoable.
- **Content:** 41 scenes added over 21 newly reviewed environments (and 3 existing ones untouched), taking the pool from 15 to 56 scenes and every outcome to at least three, from environments of all four source tiers, using the flexible model (countdown, scale, terrain, setting and hostility adaptations, each an explicit quoted record). Nothing was invented: every feature is the catalogue's.
- **Encounters:** the affinity audit removed two misleading classifications (a desert Landshark, a scorpion as a forest beast), added the Tier 3–4 undead and sylvan the new scenes use, and a scene that names no theme now offers the Master an **explicit optional theme**; nothing is chosen for them and noncombat outcomes never gain a fight.
- **Not decided:** the SRD rest wording itself (to be checked against the book), whether campfire rest should withhold SRD Fear by default, a Bastion rewards/merchant loop, a hex map for the failed retreat.


## PD-102: Darkheart dashboard polish — one status strip, the roll as the workspace, a scene card with a header picture

- **Status:** Active (2026-11-16). Presentation only: no rule, state key, schema, scene, NPC or encounter output changed.
- **Hierarchy** *(superseded by PD-110: counters on the hero, the rest in an Expedition card under the roll)*: one status strip holds Forest Difficulty and GM Fear (the two counters adjusted all session), a quiet expedition tally, the party as an editable summary ("Tier 3 · 4 Heroes", expands in place) and Undo / Return to Bastion / Expedition…. The Wayfinder roll is the only left-rail panel; Confirm Arrival sits inside the first desktop viewport. Preview (dashed frame, "Preview — nothing is saved yet") and a confirmed arrival (solid gold frame, "Confirmed") differ in shape and text, never colour alone; success/failure carry ✓/✕.
- **Rules display (FD):** the roll is resolved against the FD before entry; entering the hex raises it by 1. The scene's check DCs therefore read at the FD the hex will have (+1, never the optional Landmark penalty, which is chosen at confirmation and is named in the note) while the arrival is only previewed, and at the campaign FD after confirmation. Before this change the previewed scene still showed the pre-entry value. Bastion states that FD resets to 15 on the next expedition (status note and tile).
- **Scene card:** outcome-artwork placeholder → category + title → source/match/actions → italic atmosphere line → the Darkheart rule (gold bar) → environment features (columns when ≥ 2 and there is room) → GM guidance → a closed **Source and adaptation** disclosure (provenance, left-out features, adaptation changes, the tier-read control). Nothing is removed, the environment's text is still read by reference.
- **Artwork:** `darkheartSceneArt()` reuses the My Lists registry and its resolver (own painting, approved crop, fitting archetype, biome landscape). A WHOLE environment wears what resolves for it; a FRAGMENT wears only the forest landscape (`biome:forest`), because it may leave out what a painting shows. No picture → a text-only header of the same ground. Fixed-height frame, low fetch priority, no layout shift; an unchanged scene is not re-rendered while dice are typed.
- **Menus:** the Expedition menu opens in flow under the strip (never over the roll or scene), closes on Escape and returns focus; New campaign is the only red action and is repeated apart in the Bastion card. Controls rebuilt by a render keep keyboard focus.
- **Encounter / NPC:** adversary rows show quantity, name, role, tier, BP and Lock; per-adversary reasons and quiet diagnostics sit under "Why these adversaries"; warnings and unspent-BP stay visible. Optional combat is one slim row. The NPC's line is a tinted parchment quotation with a deterministic portrait ground (seed + palette).

## PD-103: Darkheart final polish — Rest folded, scene one tap away, NPC in the scene, source roster named, atmosphere art labelled

- **Status:** Active (2026-11-16). Presentation plus one optional manifest flag; no rule, state key, schema version, dice, FD, Fear, lock or generation output changed.
- **Rest** is one closed-by-default `<details id="dh-rest-disc">` (all widths; open state is view state `ui.restOpen`, reset only by the next traversal). Opening it, resting or resizing never resets its options or the campaign. In one column the spent dice inputs are hidden after a confirmed arrival (still in the DOM, disabled) so the scene starts within about a screen of the confirmed summary.
- **View current scene** (`data-dh-act="to-scene"`, below 901px only; the scene is already beside the roll above that) is a view-only jump: it moves the reader and focus to `#dh-scene`, smooth unless reduced motion is requested, with `scroll-margin-top` clearing the sticky header. Nothing scrolls automatically on confirmation and nothing is regenerated.
- **NPC in the scene card:** the NPC card (`#dh-npc`, one DOM node, so no duplicate IDs or state) sits right after the Darkheart rule, before the source features; `renderScene` rebuilds it with the card. The encounter card still follows the scene.
- **Campfire:** a scene's framing may not drop the outcome's own object. The Roots Tavern scene is now "Traveler’s Campfire at the Roots Tavern": the campfire burns in the tavern’s hearth, rest is without fear (the Darkheart rule's benefit), and `guidance` says the fire, not the tavern, makes the place safe. The adaptation summary records that the campfire is the outcome's, not the source's.
- **Source roster:** optional `encounter.sourceRoster: true` on a feature-level scene whose shown source feature names its own adversaries (Out of the Mist, Faestone Wode, Court of Hounds, Fey Lands). The scene card then says the source's roster is the book's suggestion and the dashboard's Encounter is the one to run, not both, and the Encounter card repeats it. Original wording and attribution are untouched (Source and adaptation); no Fear cost, trigger, BP or generation changes.
- **Artwork roles (revised twice):** the one artwork slot is a **hero directly under the global navigation** (`#dh-hero`, `.dh-hero`: full-bleed dark gradient, fixed 220px desktop / 200px at 641-1180px / 160px phone, never sized by a future image; the shared header sits above it so the ribbons hang over its top edge untouched). EN "Event illustration" / RU "Иллюстрация события" is its only label; the page title (`h2`; the single `h1` stays the shared brand) sits lower left over a localized scrim, and the old introductory paragraph is gone. The future twelve illustrations depict the travel OUTCOME, never the environment: the hero carries `data-outcome` = the existing `OUTCOME_RULES` id (absent while no valid outcome exists, e.g. initial and Bastion, where the placeholder still shows), so "New scene" cannot change it and no second classification exists. The scene card has no artwork at all (no environment image, no biome fallback). Forest Difficulty and GM Fear are inline counters in one compact toolbar (explanations behind a "?" toggle, `dh-help`), and `.catalog-bar-wrap` is hidden on this route as on Journey. Ancestry portraits remain unbuilt.
- **Wayfinder result (compact):** one status row (Preview + one short "not saved yet, confirming applies it once" note, or Confirmed + "Arrived at hex N"), the roll beside "vs FD n" (abbreviation expanded for assistive tech; the difficulty is the one that roll used), one wrapping line of status badges plus "Category · Event" (a critical success is ONE badge), the GM's choices kept as real controls, one "Proposed" / "Applied" line for the FD and Fear changes, then the primary button. The preview explanation is not repeated under the button. Display only: detection, outcome and Fear rules are untouched.
- **Typography / status strip:** synthetic bold removed from display-face feature names; emphasis inside prose is weight 600. The status strip keeps counters on one row; below 1181px the tally, party and actions take a second row so long Russian labels cannot stretch the FD and Fear cards.
- **Forest Difficulty is capped at 30** everywhere it is written (arrival including a Landmark penalty, the manual +, rests, and a persisted value, which loads clamped to 30): 30 is the end of the game (trapped), so the + button is disabled there and no hex can push the FD past it.

## PD-104: Darkheart environments are chosen for their character, and the event is composed from environment, participants and optional GM guidance

**Decision (owner, 2026-11-18).** Which environment serves a traversal outcome is decided by the *suitability of the place*, not by whether its source text already contains a resource, enemy, NPC, campfire or matching countdown. The reviewed pilot scenes (56 scenes, 34 environments, 3–10 environments per outcome) had become a permanent gate; they stay as authored framing/adaptation records but no longer limit the pool.

1. Four responsibilities stay separate: Environment, Outcome (existing rules), Participants (generated NPC, thematic adversaries from the existing catalogue) and GM Guidance.
2. Suitability is explicit data (`data/darkheart-suitability.json`: character tags, exclusions, reasoned overrides) plus one small rule per outcome (`js/darkheart-suitability.js`). No keyword scan of text, no blanket assignment; countdown values never decide eligibility.
3. A neutral encounter is prepared, never mandatory combat; a guarded resource is a guard (creatures or a hazard, one is enough) not a started fight; a hopeful find has no mandatory guardian or trap.
4. Source features that name creatures other than the generated roster are shown as an adapted line; the original stays under Source and adaptation. Catalogue records are never changed.
5. GM Guidance is authored templates + metadata (no runtime AI), short, optional, localized; resource guidance never rolls loot and never claims to know the party's quest.
6. Neutral encounters hold up to two adversary lines and prefer a new humanoid `folk` affinity theme where the place has people (a preference, not a restriction).

Contract: [data-contracts/darkheart-suitability.md](data-contracts/darkheart-suitability.md). Coverage: `node scripts/darkheart-coverage-report.js`.


## PD-105: Darkheart artwork is keyed presentation — pilot of two outcome banners and two ancestry portraits

**Decision (owner, 2026-11-18).** Darkheart pictures are drawn from a key the game already decided and never feed anything back.

1. One table, `js/darkheart-art.js`: outcome id → 16:9 banner (`position` = the cover crop's focal point per picture), ancestry id → square portrait (`crop` window in master pixels). No entry means no picture and no request; the established placeholder label / SVG silhouette stays. Never an unrelated fallback image.
2. The banner lives in the existing hero art slot (`.dh-hero-art`, already keyed by `data-outcome`), not a new section; it follows `stageOutcome()` so preview, Confirm Arrival, Undo, reload and Return to Bastion are correct by construction. The hero is 180px (was 220, briefly 260) with a per-picture focal point so a very wide crop still holds the campfire; empty alt (the rule text beside it says everything).
3. Portraits are chosen by `npc.ancestry.id` alone — never a name, a look or Mixed Ancestry — shown as a 64px (56px narrow) circle beside the readable ancestry chip. A portrait represents the ancestry, not the individual. The portrait never changes generation; Aetheris was added to the generator's ancestries deliberately (2026-11-18, `js/darkheart-npc.js` `ANCESTRIES`), so its portrait now appears whenever an Aetheris NPC is rolled.
4. Masters live in `img/darkheart-art-source/` (excluded from `dist/`); `scripts/generate-darkheart-art.js` cuts AVIF banners (640/1024/1672 + a 1024 WebP) and WebP portraits (64/128/192). Only the staged outcome's picture is requested.
5. The four pictures began as pilot candidates (`use: 'pilot'`). **Amended 2026-11-19:** all twelve outcome banners are in and approved (`use: 'approved'`); each focal point is chosen so the subject sits below the nav ribbons that overlap the hero's top, checked on desktop and at phone width. The portraits (firbolg, aetheris) stay pilots; the other ancestries are one table entry each.
   **Amended 2026-11-20:** sixteen more portraits are in and approved (`use: 'approved'`): human, elf, dwarf, halfling, goblin, orc, faun, katari, faerie, fungril, galapa, plus Gnome, Earthkin, Emberkin, Skykin and Tidekin, which were added to the generator's `ANCESTRIES` (appended, so existing ones keep their order; Russian names transliterated like Аэтерис/Фунгрил: Гном, Эрткин, Эмберкин, Скайкин, Тайдкин). Each `crop` is individual, checked in the real NPC card (64 px, 56 px on phones, pinned state, longest Russian names): faces read at about the same size, the faun keeps his horns, the fungril her cap, the katari and goblin their ears, Emberkin and Skykin are cropped closer. Gnome and Halfling read as different people at 64 px (goggles, hair, scarf), so Gnome stays. Mixed Ancestry still gets no portrait.
   **Amended 2026-11-30:** the last six ancestries are in and approved (`use: 'approved'`): Ribbet, Simiah, Infernis, Clank, Drakona, Giant, appended to the generator's `ANCESTRIES` (24 in all, the book's full set). Russian names follow daggerheart.su (the source of truth): Риббет, Симиан, Инфернис, Кланк, Дракона, Великан; the earlier transliterations were corrected to Эфирис, Терран, Игнис, Фейри, Фангрил, Аэрис, Акван.
6. The image prompts for the remaining ten banners and eleven portraits, with the hand-back steps, live beside the masters in `img/darkheart-art-source/PROMPTS.md` (excluded from `dist/` with the folder).

## PD-106: "Deadly" and "neutral" are the Master's call; GM Guidance suggests dual countdowns

**Decision (owner, 2026-11-19).** Settles the open question in PD-097. The outcomes' "deadly" and "neutral" are not measured by the app and never filter an environment.

1. The app's job is the theme: pick the environment that fits the situation best (PD-104 suitability). How deadly or how neutral the meeting plays is decided by the Master at the table.
2. GM Guidance offers one way to do it, as a `stakes` line on the two creature fails (`js/darkheart-guidance.js`):
   - Hostile and deadly adversary (`creature-fail-fear`): a Progress Countdown (6) for the party against a Consequence Countdown (3) for the threat; the shorter threat countdown is what makes it deadly.
   - Neutral but formidable adversary (`creature-fail-hope`): two even countdowns, Progress (6) and Consequence (6); shorten one if the party gives cause.
3. It is a suggestion like every Guidance line: never stored, never tracked, never an eligibility rule. The hazard outcomes keep the book's own countdowns (deadly hazard 6, obstacle 3) and get no `stakes` line.

Where: `js/darkheart-guidance.js`, `tests/darkheart-suitability.test.js`, [data-contracts/darkheart-suitability.md](data-contracts/darkheart-suitability.md).

## PD-107: Darkheart's first NPC is varied, and a second tab never overwrites the expedition

**Decision (2026-11-26, from QA-001 / QA-002 of the `qa-audit/` report).**

1. A scene's first generated NPC no longer starts at seed 0 (one fixed person per outcome). `initialNpcSeed()` in `js/darkheart-view.js` derives it from the scene id, the outcome and the campaign's scene counter (below the stored cap of 1,000,000, leaving room for "New NPC" bumps). It is still stored, so a reload shows the same person.
2. `#/darkheart` adopts another tab's save instead of overwriting it. The page listens for `storage` (the `dhcodex_darkheart` key), `focus` and `visibilitychange`, and checks before every click, dice input and house-rule change. The check compares the raw stored text with what this tab last wrote or read (`darkheartRaw` in `js/app.js`), never a re-serialised object. When it differs, the stored state is loaded, the page re-renders, a toast says so (`dh_synced_other_tab`), and the stale press is dropped. This is last-write-wins avoided by re-reading, not locking; no merge, no banner like Journey's PD-053 conflict dialog.

**Amended 2026-11-26 (remaining QA fixes).**

3. Undo (QA-003) reverses a campaign action only: `undo()` keeps the current Party Tier, heroes, difficulty, environment-tier override and house-rule switches, which `setParty`/`setEnvTier`/`setSettings` already call "settings, not campaign events".
4. A fresh campaign gets its own scene seed the first time a scene is needed (`ensureCampaignSeed()`), and each scene's first encounter seed is derived like the NPC's (QA-005), so the first scene per outcome is no longer the same in every campaign.
5. The "Left out of this scene" hint lists each feature in the reader's language (QA-004); the RU bookmark reads "Тёмное Сердце" (QA-010); the "You cannot rest here" line is shown once (QA-012); the New campaign / New expedition prompt focuses Cancel and Cancel returns focus to the menu (QA-008); `qa-audit/` is excluded from the build (BUILD-001).
6. Not changed, because each needs an owner decision: QA-006 (Tier IV scenes with no adversary — since settled by PD-108), QA-007 (Rest at FD 30), QA-011 (FD shown in the roll preview), QA-009 (silent clamp of a tampered save), QA-013 (375 px ribbon/logo overlap).

7. **Amended 2026-11-26 (last QA items).** QA-011: in a previewed roll the environment text reads its check DCs at the staged hex's FD (`sceneFd()`, FD + 1), the same number as the scene's FD chip, not the FD the roll was made against. QA-009: a clamped save already raised the storage warning at startup (with a backup); the cross-tab adoption of item 2 now does the same (`refresh` returns `'recovered'`, `reportStorageRecovery()`), instead of only "updated in another tab". QA-013: on a phone the brand box no longer shrinks under its mark (`.brand { flex: none; gap: 0 }` from 1040px down), the five ribbons narrow to 36px at `<=400` and 32px at `<=340`, and the mark steps aside at `<=374` (the h1 stays) — see design.md "Responsive breakpoints".

## PD-108: Darkheart recommends only the party's tier, and always offers the Master a choice of six

**Decision (owner, 2026-11-26, settling QA-006).** "Adversaries used outside the tier they were written for play badly."

1. The encounter engine (`js/darkheart-encounter.js` `tierRelation`) recommends only adversaries of the Party Tier. The old one-tier-below allowance (PD-099 item 7) is gone, so an environment written for Tier 1 and read at Tier 3 no longer brings its own Tier 1 list; the exclusion is reported. A Master's lock still keeps any adversary, flagged as before. PD-100 is unchanged: tier never filters a scene.
2. A scene that wants adversaries (a theme, or a source list it shows) and finds fewer than six of that tier is topped up from a curated `neutral` theme in `data/darkheart-affinity.json`: adversaries at home anywhere in the forest, 8–9 per tier, shuffled by the encounter seed, at the lowest weight, each line saying it was added for choice. The validator requires at least six per tier. A scene that deliberately shows none stays empty, and `neutral` is not offered as a Master's theme.
3. Consequence, accepted: a narrow theme now shares the roster with neutrals of its tier — a wolf hunt keeps its Dire Wolves, but may add, say, a Bear (PD-099's "a wolf hunt is wolves" becomes "led by wolves"). At Tier III–IV most themes are still thin (Tier IV: 4 classified adversaries besides the neutral ones, all undead), so most Tier IV rosters are neutral; classifying the Tier III–IV bestiary into the existing themes is the next curation step.

4. **Amended 2026-11-26.** `ruby-dragon` and `wyrmlings` left the Tier IV `neutral` list (a dragon is not "at home in any part of the forest": it surfaced as a filler beside a zombie roster); no theme lists them now, so they are never recommended. Seven Tier IV neutrals remain (the validator needs six). The four Harbingers stay for now.

Measured over all 23,148 scene × tier × party × seed compositions: no recommended adversary off the Party Tier; no creature outcome is empty at any tier (Tier IV "neutral but formidable" was empty in 23 of 61 scenes). Where: `js/darkheart-encounter.js`, `data/darkheart-affinity.json`, `scripts/validate-data.js`, `tests/darkheart-encounter.test.js`, [data-contracts/scene-composer.md](data-contracts/scene-composer.md).

## PD-109: No rest while the party is trapped at Forest Difficulty 30

**Decision (owner, 2026-11-26, settling QA-007).** FD 30 is the end of the game (PD-099), so `rest()` in `js/darkheart-expedition.js` refuses with `trapped`, and the Rest panel says "No rest while the party is trapped." (`dh_rest_trapped`) with no options. No Whisper in the Dark can lift the trap. The only ways out stay Undo and the GM's counter correction (FD −), as the trapped banner says, plus the three resets (Return to Bastion is not offered while trapped; new expedition / new campaign are). Supersedes the PD-101 reading under which a rest at 30 lowered FD. Where: `js/darkheart-expedition.js`, `js/darkheart-view.js`, `tests/darkheart-playable.test.js`.

## PD-110: Darkheart's session counters ride on the hero; the expedition and party controls are a card under the roll

**Decision (owner, 2026-11-26).** Supersedes PD-102's single status strip.

1. The two counters the Master adjusts all session — Forest Difficulty and GM Fear — and their "?" sit on the hero beside the page title (`#dh-counters`). **Amended the same day (owner):** no plate and no button boxes — the labels, numbers and signs sit straight on the picture, each drawn with a 1px dark contour (`--dh-halo` text-shadow, `--dh-halo-filter` drop-shadows for the icons and the "?" ring), and the block is smaller (numbers `--fs-lg`, 24px steppers; 44px touch targets on a phone, the box invisible). On a phone the counters sit under the title and the hero grows to hold both.
2. Set-once or rare controls move to an **Expedition and party** card under the Wayfinder roll (`#dh-campaign`): the expedition tally and hexes, the party (Tier · Heroes, expands in place), Undo, Expedition… (resets and house rules open inside the card, one column) and, last and full width because it is rare, Return to Bastion.
3. Under the hero stays only what must not be missed: the help text when "?" is pressed and the trapped alarm (`#dh-status`, hidden when empty).
4. From 901px the left rail (roll + card) is sticky with no scrollbar of its own: while it fits the window it sticks under the header; taller than the window it scrolls with the page until its bottom meets the window's bottom and sticks there (`top: min(header + 12px, 100dvh − rail height − 12px)`, the height kept in `--dh-rail-h` by a ResizeObserver in the view). *(The first version gave the rail its own scrollbar; the owner rejected it.)* An opened party panel or menu is scrolled into view. Below 901px the page is one column and the card is its last block, after the scene, the NPC, the encounter and the history.
5. Found while checking it: from 641px to 800px five labelled ribbons, the mark and the utilities (~776px) did not fit and pushed the language switch past the right edge; the ribbons there now keep only their icons, as on a phone (design.md "Responsive breakpoints").

Where: `js/darkheart-view.js` (`renderStatus`, `mount`), `css/darkheart.css`, `css/styles.css`, `data/i18n.json` (`dh_campaign_label`).

## PD-111: The Quest Board's two countdowns are tracked on the Darkheart page

**Decision (owner, 2026-11-26; rules from the book, "Darkheart Hexcrawl" v1.1, page 2 "The Quest Board" and page 4 "Resources are key").**

1. Two more counters sit on the hero beside Forest Difficulty and GM Fear (teal: countdowns; gold once finished):
   - **Dagger in the Heart** (label "Dark Heart" / «Тёмное Сердце», countdown 20): −1 each time the party travels from one hex to the next — any arrival after the expedition's first hex, a failed retreat into an adjacent hex included (the first hex is entering the forest, not travel between hexes). A clue may take it down by 1 (the Master's −). At 0: "the party has located the Dark Heart".
   - **Search and Rescue** (label "Wallwatchers" / «Стражи стены», countdown **1d6**, as the book says — not a fixed 6): rolled automatically when the search begins (not a campaign action), corrected with − / +. Only the Master's − moves it: each clue the party takes instead of a resource. At 0 the page rolls 1d4: "the party finds N Wallwatchers in dire straits".
2. Back at Bastion (by declaration or a successful retreat) incomplete quests are lost: the Dagger resets to 20 and a new 1d6 search is rolled; a new expedition and a new campaign start both fresh. The Master's moves are undoable like the other counters; a hex's −1 is undone with its arrival.
3. No separate clue hint is added: the Resource outcome's GM Guidance ("a quest clue instead of a reward") already says when a clue is found.
4. State: `quests: { heart, rescue, rescueStart, found }` in `dhcodex_darkheart` (`js/darkheart-expedition.js` `adjustQuest` / `setRescueStart`, sanitized in `js/safe-storage.js`). A save from before it migrates silently (the Dagger derived from the hexes already travelled, a new search rolled) and never raises the storage warning.

Where: `js/darkheart-expedition.js`, `js/darkheart-view.js`, `js/safe-storage.js`, `css/darkheart.css`, `data/i18n.json`, `tests/darkheart-playable.test.js`.

## PD-112: Darkheart idle hero picture, aligned hero counters, picture dice in the Wayfinder roll

**Decision (owner, 2026-11-26).**

1. Before any outcome is staged (new campaign, new traversal) the hero wears one picture drawn at random from the twelve outcome banners instead of the "Event illustration" placeholder. It is kept (typing a die never swaps it) until an outcome is staged; the next idle stretch draws again. Scenery only: `data-outcome` stays unset. View-only (`idleArtId` in `js/darkheart-view.js`), never stored.
2. The hero counters' captions are centred over their stepper row; the "?" and the page title sit on the digits' row.
3. The Wayfinder roll's three dice wear a picture instead of a caption (kept as sr-only text): Hope = amber d12, Fear = near-black violet glittering d12 (the official dice set's colours; `img/ui/d12-hope.png`, `d12-fear.png`, recoloured from `d12-roll.png`), Modifier = the existing d6 (`img/journey2/dice/d6-3d.png`).

4. Follow-up polish: a dark scrim band on the hero's lower 60% keeps the counter captions legible over any banner; on a phone the four counters are a 2x2 grid and the "?" (its own `#dh-helpbtn` slot) sits at the title's right edge; the roll preview's note no longer squeezes beside its chip; the environment's feature cards are rows of equal-height cards (no ragged column gap).

5. Trapped (FD 30): the roll panel says the party is trapped (`dh_roll_trapped`) instead of asking for dice that are disabled, and "Next traversal" is disabled; a rest that lowers no Forest Difficulty reads "unchanged", never "−0".

6. The wireframe die is gone from the roll panel's title (the gold d12 instead) and from the empty scene state (the three dice, Hope / Fear / Modifier); the Fear d12 has no glitter (the sparkles read as stray blue dots at 40px); the die inputs hide their spin buttons so the digits are centred. The wireframe stays on the Next-traversal and Start-expedition buttons, where a coloured picture would fight the gold fill.

7. The scene header's title column has a 22rem flex basis (it was 0), so on a mid-width window the "Another scene / Open environment" buttons drop under the title instead of squeezing it into a sliver.

8. Each Wayfinder die is ONE tile, not a picture floating over an empty box: the die picture sits inside the field on the left, the number (display font) beside it; the tile owns the edge and focus ring (Hope gold, Fear violet, Modifier neutral), the input inside is bare. The gold d12 is gone from the roll panel's title again — it only repeated the Hope die right under it. Supersedes the title-die half of item 6.

Where: `js/darkheart-view.js`, `css/darkheart.css`, `data/i18n.json`, `img/ui/`, `tests/darkheart-art.test.js`.

## PD-113: NPC names follow the ancestry and the portrait's gender

**Decision (owner, 2026-11-30).** An NPC's name is drawn from names that belong to its ancestry and match the portrait it wears; before, one pool of 24 names and surnames was dealt regardless of ancestry, so a bearded Simiah could be "Brisa Mossfoot".

1. Each of the 24 ancestries in `js/darkheart-npc.js` `ANCESTRIES` carries a `gender` — the portrait's apparent gender: `m`, `f`, or `n` where it reads as neither (Galapa, Katari, Ribbet, Clank, Drakona). The portrait stays one per ancestry (PD-099); `gender` follows it, not the other way round.
2. `js/darkheart-names.js` holds ten or more given names per ancestry and gender, English and Russian. `m` draws from the masculine list, `f` from the feminine, `n` from both. Human, Halfling, Gnome and Faun also take one of the shared surnames; every other ancestry is known by a given name alone.
3. The names are original. fantasynamegenerators.com's per-ancestry pages were used only as a reference for how each ancestry should sound; no list was copied (they are another site's compilation).
4. Generation order is now ancestry, then name, so a seed gives a different NPC than before; a saved or locked NPC keeps its name. Dialogue, needs and looks are unchanged and carry no grammatical gender, so they fit any portrait.

Where: `js/darkheart-names.js`, `js/darkheart-npc.js`, `index.html`, `tests/darkheart-names.test.js`.

## PD-114: Production QA fixes — Prep and Lists follow other tabs, list names are unique, unknown addresses are repaired

**Decision (owner, 2026-11-30; from the live QA run in `qa-audit/live-2026-11-30/REPORT.md`).**

1. **Prep and Lists follow other tabs (LQA-01).** A `storage` event for `dhcodex_session_prep`, `dhcodex_lists` or `dhcodex_env_lists` makes the tab re-read the key through `SafeStorage.peekStoredJson()` (no backup, no repair write, no toast — the writing tab owns its recovery; an unreadable value is ignored) and adopt it before it writes again, so a stale tab can no longer overwrite a session or list another tab created. The tab keeps its own active session while it still exists, and notes typed but not yet flushed; while a text field is focused the state is adopted at once and the page repaints when focus leaves it. No toast — the sync is silent, like Journey's live read. Darkheart (PD-107) and Journey (PD-053) keep their own protection.
2. **List names are unique (LQA-10).** Two lists may not share a name — compared trimmed, case-insensitively, with ё = е (`ListUtils.nameKey` / `isNameTaken`). Create (Lists page and the Add-to-list dialog) refuses with "A list with this name already exists"; a rename returns `status: 'duplicate'` from `ListUtils.resolveListRename(current, raw, otherNames)`, restores the previous name and shows its own inline error. Lists already stored with the same name are left as they are.
3. **Unknown addresses are repaired (LQA-14).** An address the app has no page for (`#/nope`) shows the catalogue, as before, and is now repaired to it with `replaceState()` (`#/nope/env/<id>` → `#/env/<id>`), so the address bar never names a page that is not there.
4. Smaller fixes in the same pass: the catalogue search folds ё to е on both sides (LQA-02); the bookmark's accessible name and tooltip say "In your lists — change lists" once the environment is in a list (LQA-11); the search field's × is "Clear search" (LQA-06); Darkheart's encounter reasons name themes, roles and excluded adversaries in the reader's language and agree with their numbers (LQA-03/04); the player page has no text under 12px and a 44px RU / EN switch on touch screens (LQA-05) and keeps its loading state until the map is decoded (LQA-07); the soundboard retries a transient (network / 5xx) fetch once before reporting a sound as failed (LQA-08).

Where: `js/app.js`, `js/safe-storage.js`, `js/list-utils.js`, `js/route-utils.js`, `js/search-index.js`, `js/darkheart-encounter.js`, `js/journey2-view.js`, `js/soundboard-engine.js`, `css/journey2.css`, `data/i18n.json`, `tests/*`.

## PD-115: QA department fixes — re-read before writing, typed dice checked at input, absent GM data, phone landscape, runtime-only build

**Decision (owner, 2026-12-01; from the independent QA run `qa-audit/qa/runs/20261130T1905Z-fa25afe/`, owner request "fix the bugs").**
Defect ids below are that run's `BUG-*` reports; items that need a product decision were not changed (see the end).

1. **Prep and Lists re-read before every write (BUG-PRP-103, BUG-LST-401).** Each Prep / Lists writer re-reads the stored key first and decides on the adopted state (pure `PrepUtils.adoptStoredPrep`, also used by the `storage`-event path of PD-114.1); the three-environment cap is re-checked on that state. A tab adopts a stored value only when it differs from what the tab last read or wrote. An open bookmark popup repaints on another tab's change and a list deleted elsewhere is refused with `list_deleted_elsewhere`. Two writes from two tabs landing within roughly 12–20 ms of each other can still lose one, silently (measured in the RETEST run `20261201T1804Z-b60c60c`: 0–12 ms always, ≥20 ms never) — `localStorage` has no compare-and-swap; this is the same accepted race as PD-053 and is out of reach of a person clicking in two tabs.
2. **Darkheart dice are checked when typed (BUG-DHF-306, -308).** `DarkheartExpedition.readDieInput()` decides a typed die or modifier; only in-range values reach storage, an invalid entry is a page-only error that never survives a reload and is never clamped into a valid roll. `SafeStorage.validators.darkheart` stays strict for genuinely damaged saves. `darkheartRaw` is captured after the state loads, so the first action after a startup repair is not mistaken for another tab's save (PD-107.2).
3. **Darkheart accessibility and text (BUG-DHF-301…514).** A rebuilt part of the page keeps keyboard focus; segmented radio groups have one Tab stop and arrow keys; the reset prompt hands focus back to the button that opened it (refines PD-107.5). Forest Difficulty 25+ carries a warning sign and a word, not colour alone; counters are announced with caption and value. Negative totals use U+2212. The language switch re-draws in place and keeps open panels and typed values. (The hero-counter band for WCAG contrast added here was withdrawn by the owner, PD-116.17.) Landmark penalty wording: tragic place "Choose the cost" (+ table hint), dark omen "The players choose the cost" + "The book: the players choose."
4. **Player Preview holds no GM-only data, even hidden (BUG-PLM-203).** Entering Player Preview removes the stock cards and empties a closed Region Inspector; leaving it rebuilds them (PD-020/PD-052: absent, not hidden). The player page no longer carries the GM "Find Echo" reason text.
5. **A sideways phone is a phone (BUG-PLM-233).** The player page's phone layout applies at `(max-width: 640px), (max-height: 500px) and (pointer: coarse)` — CSS and view agree; tablets and desktops are unchanged (refines PD-067/PD-083). Route chip to Fit is 12px; RU/EN is 44×44 on touch.
6. **Journey smaller rules.** A card's Inspect never closes the inspector (PD-018). The compass avoids the Shadowblight bubble (PD-041). An explicit "animated" Static-effects choice overrides system reduced motion for every effect, and "follow system" tracks live changes (PD-076). Print Preview reports a raster failure with Retry and makes the page behind it inert (PD-028). Clear-map recovery failure offers "Download current map". PD-057's "between 641px and 710px" means window **width** (BUG-JRN-235 was a misreading; no change).
7. **User-written names.** List names and session titles have bidi control characters stripped and are isolated (`dir=auto`/`<bdi>`) in display; their length limit counts code points. Duplicate stored list ids are de-duplicated (`<id>-2`) by the validator.
8. **Catalogue.** Search folds NFC, ё/е and straight/curly apostrophes and quotes (both sides). The Sources dialog is built from the data. A failed thematic strip falls back to the biome strip. On desktop the result count stays on the controls row and the search field gives up width first; the pinned header is 109px at 1440 as the 2026-10-29 amendment prescribes (PD-047's older "95px" figure is superseded). Unknown list ids and empty `/env/` suffixes are repaired with `replaceState()`; a missing translation falls back to English.
9. **Build and loading (BUG-BLD-551…556, BUG-SEC-557, -568).** `dist/` is an allow-list of runtime entries (index.html, css, js, data, img, sound, favicons, .nojekyll); a new top-level runtime file must be classified in `scripts/build.js` (`tests/build.test.js` enforces it); docs, tests, root Markdown and package files are no longer published. `build.js --out <dir>` builds elsewhere (tests never rewrite the working tree's `dist/`); excluded names are skipped before any type check (symlink-safe); `.DS_Store` is never copied and is git-ignored. `check-journey2-build.js` derives its required file list. Third-party CSS never blocks rendering: Google Fonts loads by `preload` + `<noscript>` with `display=swap`.
10. **Data.** Empty `prompt` objects are removed and now fail validation; straight quotes in English text are curled and warned on; four environments gained the adversaries their text summons.

**Not changed here (need a decision):** Darkheart Undo scope (BUG-DHF-305), Storms filter semantics (BUG-CAT-101), catalogue filters in list view (BUG-LST-105), Regions in print (BUG-PRT-204), stale ids in the Prep cap (BUG-PRP-569), region numbering in the link (BUG-PLM-202), same-hex route (BUG-JRN-206), modal trap vs. reachable soundboard/language switch (BUG-CAT-502), `the-village-of-hush` Young Dryad (needs a Darkheart re-pin), and the other Needs-Requirement-Clarification reports of that run.

Where: `js/app.js`, `js/prep-utils.js`, `js/list-utils.js`, `js/route-utils.js`, `js/search-index.js`, `js/safe-storage.js`, `js/ribbon-flow.js`, `js/potential-adversary-utils.js`, `js/darkheart-*.js`, `js/journey2-*.js`, `css/*.css`, `index.html`, `scripts/build.js`, `scripts/check-*.js`, `data/environments.json`, `data/i18n.json`, tests.

## PD-116: Owner decisions on the QA clarification reports

**Decision (owner, 2026-12-01..03; reports in `qa-audit/qa/runs/20261130T1905Z-fa25afe/defects/`).**

1. **Storms narrows (BUG-CAT-101).** The Storms pseudo-type is a sub-filter of Event, like the Region pill (PD-094): ticked with Event it shows only the storm environments. No change.
2. **List views have their own filters (BUG-LST-105).** `#/lists/<id>` opens showing all its members; its filters are transient, emptied whenever a list is entered, never written to the address. The catalogue's filters (PD-068) neither apply to a list view nor are changed by one.
3. **Unknown Prep ids are pruned (BUG-PRP-569).** Once the catalogues load, a saved environment/adversary/item id the catalogue no longer has is removed from every session through SafeStorage, silently; it never counts toward the three-environment cap; remaining ids keep their manual order (PD-012); a kind whose catalogue failed to load is never pruned (`PrepUtils.pruneMissingSelections`).
4. **The print takes no Display preference (BUG-PRT-204).** Every revealed hex prints its own symbol, dots and hex outline whatever the Regions switch says; the print model carries no region number. Supersedes PD-028's amended sentence that Regions draws one icon per region on the print.
5. **Darkheart Undo covers the campaign, not the composition (BUG-DHF-305).** Undo restores FD, GM Fear, hexes, expedition, trap, quest countdowns, rests, phase, arrival and log. Undoing an action that left the party where it was (a Fear/FD/quest correction or a rest) keeps the current scene, NPC and its lock, encounter seed, adversary locks, GM theme and typed dice; undoing an action that moved the party (arrival, failed retreat, Return to Bastion, new expedition/campaign) brings back the composition recorded with it, because the outcome it was made for is gone. Regenerating never makes an undo point (PD-099.1); settings are kept (PD-107.3).
6. **Cards are non-modal dialogs (BUG-CAT-502).** The environment and item cards carry `aria-modal="false"`: the floating Soundboard and RU/EN stay reachable by Tab while one is open; Escape, close and focus return are unchanged; every other overlay stays modal.
7. **A disabled Darkheart control says why in visible text (BUG-DHF-504)**, under it, linked by `aria-describedby`, never only in a `title`.
8. **Route Planner: A = B cannot be chosen (BUG-JRN-206; amends PD-031).** A click on A's own hex while choosing B is ignored and neither pin can be dragged onto the other; there is no one-hex route and no "same hex" message.
9. **Player-link region numbers name revealed patches (BUG-PLM-202).** The anonymous `region` number in the player projection and link names one connected revealed patch of a region, so a decoded link never says that two separated patches belong together; format 5 is unchanged, older links still open; icons (PD-062), outline and Route Planner behave as before.
10. **Countdown pairs use role names in both languages (BUG-CAT-470).** "Progress Countdown (6)" / "Consequence Countdown (5)", «Отсчёт Прогресса (6)» / «Отсчёт Последствий (5)», visible text and accessible name. Supersedes PD-093's short form.
11. **Favicons and the header logo are versioned at build time (BUG-BLD-555)** by their own content hash (`data-cache-version="file"`, stamped in `dist/index.html` only); no hand-written `?v=` anywhere in `index.html`, `js/` or `css/` (`check-asset-versioning.js`).
12. **`settlement` may co-tag terrain (BUG-DAT-558)** for a built place on that terrain; `universal` never mixes with terrain (data contract).
13. **A multi-tier environment may point to a Difficulty table in text (BUG-DAT-560)** instead of `difficulty_by_tier` (data contract). *Amended 2026-12-28 (PD-142):* `pangeas-sundering`, the one environment that used it, now carries `difficulty_by_tier` ranges copied from its Tectonic Escalation table, so the card’s Difficulty row shows the current tier’s range; the table and every feature are unchanged. The pointer form stays allowed for a future table that is not one range per tier.
14. **Inline text links stay gold; only link pills are teal (BUG-CAT-532)** (`.claude/rules/ui.md`).
15. **The fog Brush needs no On/Off word (BUG-JRN-530).** The rail's pressed fill, `aria-pressed` and the status chip suffice; PD-043 D5's On/Off text is superseded by PD-057's rail.
16. **Journey backups decode by BOM (BUG-JRN-566).** A backup in any BOM-marked encoding the browser decodes is accepted and validated whole, exactly like UTF-8.
17. **No band under the Darkheart hero counters (BUG-DHF-514).** The counters sit straight on the picture as in PD-110 (owner decision after seeing the PD-115.3 band); PD-115.3's band is withdrawn and the contrast finding is accepted as a known limitation.
18. **`the-village-of-hush` lists the Young Dryad its text summons (BUG-DAT-563)**, and its Darkheart scene is re-pinned to the new fingerprint by owner authorisation; the reviewer's choice to leave "Leave it to the Trees" out stands.

## PD-117: Card ↔ detail morph (View Transitions)

1. **The clicked catalogue card grows into the open card and shrinks back on close** (`syncDetailMorphed()` in `js/app.js`, rules at `.is-morphing` / `::view-transition-group(env-card)` in `css/styles.css`). Opening from a grid click (or the random card), closing with ×, Escape, the backdrop or the Back button.
2. **Cost contract.** Only two elements ever carry a `view-transition-name`, and only for the length of one transition (never the grid); the page under it swaps instantly (no whole-page cross-fade); one-shot, `--t-slow`, compositor-only. No JS animation loop, no library.
3. **Silent fallback to the plain open/close** when `document.startViewTransition` is missing, motion is reduced (system setting or the "Static effects" preference, PD-076), the source card is not on screen, or the change is not a plain open/close (language rebuild, neighbour from the region block, item card).

## PD-118: A dice-sized countdown starts at a roll

1. **A countdown sized by dice has no fixed size** (owner decision 2026-12-10): `Countdown (2d3)`, `(1d6)`, `(4d4)`, and the Loop ones alike — `(Loop 1d6)`, `(Loop 1d6+1)`, `(Цикл d20)`. Its start is rolled when its tracker first opens; a Loop countdown re-rolls on each reset. This replaces the earlier reading that such a countdown starts (and loops back) at the highest the dice can show. Why: the author's choice of dice only matters if they are rolled — 2d3 and 1d6 differ only in their distribution, and "1d6+1" would otherwise just be printed as "7".
2. **Where.** `findCountdownMatches()` gives the match `dice` ("2d3", "1d6+1"; `value` is only the maximum); the button carries it as `data-dice` and has no `data-count` until `openCountdownOverlay()` rolls one (`rollCountdownStart()`). The tracker gets a dice button in its top-left corner (mirroring ×, so its size and layout do not change) that rolls the start again — a fresh scene, or a Loop countdown's reset. A printed size (`(6)`, `(Loop 4)`, `(6 – Decreasing Loop)`, a `(6, 5)` pair) is never rolled.
3. **Unchanged:** the button text in the card (the notation stays as printed), ± and the floor at 0, a language switch carrying the rolled value and an open tracker across, and the `XdY` never becoming a dice-roll button of its own.

## PD-119: Dice and countdown motion

1. **A rolled die lands** (`dice-land`, 380 ms on the result number of `.dice-result-pop`: drops in tilted, overshoots, settles). A single die showing its highest face adds one gold flash (`.is-max`, an opacity-only pre-painted ring, once).
2. **A countdown number turns over** on +, − and the dice reroll (`tick-up` / `tick-down`, 220 ms; reaching 0 lands with one bigger beat, `tick-zero`). The tracker panel itself is never animated after it opens (its entrance would replay).
3. **Cost contract.** One-shot CSS on `transform`/`opacity` of one small element; no timers, no scrambling digits, no JS loop; the stylesheet's `prefers-reduced-motion` rule squashes them with every other animation. No red for a low roll or zero (Fear-red is for destructive and error states only).
4. **The Wayfinder roll's result lands too** (`landResult()` in `js/darkheart-view.js`, `.is-landing` / `.is-critical` in `css/darkheart.css`): when a complete roll appears or changes, the total lands (the same `dice-land`), the badges pop in just after, and a critical (Hope = Fear) flashes gold once. It runs only when the roll itself (the three dice and the Forest Difficulty) differs from the one already shown, and the confirmed Arrival lands the same way once; a radio, a language switch, a reload showing a standing result or any other re-render never replays it; the typed dice and the rules are untouched.

## PD-120: Add-to-list flight and Darkheart counter motion

1. **A bookmark flies to My Lists.** When an environment is ticked into a list (or a new list is created with it), one gold bookmark glyph flies from the tick / Create button to the My Lists ribbon and the ribbon nods once (`flyToLists()` in `js/app.js`, `.list-flight` / `.ribbon.receive` in `css/styles.css`). One throw-away element, one Web Animation on `transform`/`opacity`, removed at the end. It never shows after a failed write, nor for removing from a list.
2. **Web Animations and View Transitions ask `motionAllowed()` first** (off under the system's reduced motion and the "Static effects" preference, PD-076); the stylesheet's own animations are squashed by the global reduced-motion rule instead.
3. **The Darkheart hero counters turn over** (Forest Difficulty, GM Fear, the two quest countdowns): `tick-up` / `tick-down`, the countdown tracker's keyframes, only when the number differs from the one last painted — never on a first paint, a reload or an unrelated re-render.
4. **Considered and not done:** a sticky filter bar shadow (already exists, `data-stuck`), a drawn-on logo (the logo is a PNG), a skeleton-to-catalogue fade (the loading shell is deliberately static).

## PD-121: Second motion pass — art morph, tier numbers, counts, toasts, Prep, scenes, sections

All one-shot, user-triggered, compositor-friendly (`transform`/`opacity`, one short `filter: blur` on a handful of inline spans, one short height transition), gated by `motionAllowed()` where they use Web Animations / View Transitions, squashed by the stylesheet's reduced-motion rule otherwise. None changes data, rules or storage.

1. **Adversary artwork grows out of its thumbnail** (`morphThrough()` + `openAdversaryArtOverlay(advId, fromEl)`), and folds back into it on close. Same View Transitions contract as the card morph (PD-117): the name sits on two elements for one transition; the picture is decoded first (never waited for longer than 300 ms).
2. **Reading a card at another tier** brings the changed numbers (damage dice, check DCs, the Difficulty) in out of a short blue-teal haze: per-word spans, opacity + blur keyframes, staggered 45 ms, cap 8 (`fadeInChangedNumbers()`, `.tier-in`) — the "text arriving" look of streamed chat replies. Only new words that contain a digit; never the first paint of a card.
3. **The "Showing N of M" number turns over** when a filter changes it (`.count-n`); still on a first paint and when the page itself changed.
4. **Toasts leave** by fading, then the others slide into the gap (`removeToast()`, FLIP).
5. **A card added to the Session Prep** (checkbox in the environment / adversary / item pickers) flies a glyph to its new tile in the central list, which flashes gold once (`celebratePrepAdd()`; `flyGlyph()` is shared with the add-to-list flight).
6. **A newly dealt Darkheart scene** (a different `scene.id`) settles onto the table (`#dh-scene.is-dealt`); a repaint of the same scene, a language switch or the first paint stay still.
7. **Forest Difficulty crossing 25 (danger) or 30 (trapped)** pulses a ring around its counter once (twice at the trap) — the moment of crossing only; the flag text and colour remain the standing state.
8. **Adversary blocks and story seeds open and close smoothly** where the browser supports `interpolate-size` and `::details-content` (`@supports`); scoped to those two classes, never every `<details>`. It is the one height animation (180 ms, one subtree); elsewhere the sections snap as before.

## PD-122: The card morph runs on every page that opens a card

Amends PD-117 (which wrote it for the catalogue only). The control the reader pressed is recorded in the capture phase of the click (`lastActivation`, valid for 800 ms, so Back/Forward and pasted links never borrow a stale one) and the card grows out of it and folds back into it on dismissal:

1. **Environment cards** from the catalogue and a list (`catalog`, `list`), the Session Prep (picker row or selected tile, `prep`) and the Darkheart scene's "Open environment" link (`darkheart`). On close the card folds into the environment's own tile when it is on screen (a catalogue card, or its selected tile on the Prep), else into the control it came from.
2. **Item cards** opened from the Prep (icon, row, selected tile) or from an item button inside a card's text: the same morph, for the reader's own dismissal (×, backdrop, Escape); the craft chain and a restack stay plain.
3. **Not on the Journey map** (`journey`, and the player map): its WebGL canvases make a full-page snapshot the one place the cost is not negligible; a card opened there opens as before (the plain `modal-in` entrance). Revisit only with a measurement. Amended 2026-12-14 (owner request): there a dismissed card no longer vanishes but **fades out** with the overlay's own `is-closing` exit (`closeOverlayAnimated()` from `syncDetailMorphed()`, opacity/transform only, no View Transitions snapshot) and is taken down when it ends; under reduced motion / "Static effects" it closes at once. A reopen, Back or Escape during the fade takes the fading card down immediately.

## PD-123: A standing light over the catalogue's tier buttons — tried, removed

Prototyped on 2026-12-10 (commit `c3ce33a`) and removed the same day at the owner's decision: a slow gold light drawing a figure eight over the four tier pentagons of the catalogue toolbar, reflected by them through a pentagon mask (one layer, `transform` animations only, clock-synced phase, off under reduced motion / "Static effects"). It worked and was cheap, but it would have been the site's first standing decorative animation — every other motion is one-shot and answers an action. Do not re-propose without a new reason; the code is in `c3ce33a` if it is ever wanted back.

## PD-124: Ambience links on the environment card

Decided 2026-12-14 (owner brainstorm). *Where the controls live changed on 2026-12-30: the Ambience block at the foot of the card became a drawer on the card's right edge, PD-146; everything about the recordings below still holds.* Each environment card offers three plain links to hour-long ambience recordings on YouTube; the site plays and embeds nothing.

1. **Links only.** No player, no iframe, no `youtube-nocookie` embed: every control opens `https://www.youtube.com/watch?v=<id>&t=0s` in a new tab (`noopener`). Nothing is requested from YouTube until the reader clicks. Amended 2026-12-14: a recording always starts from the top — otherwise YouTube resumes where the viewer last paused it (owner: a Meadow track reopened at 20 minutes). The explicit start time `t=0s` overrides that saved position (checked by the owner on YouTube). `data/ambience.json` is fetched lazily, the first time a card opens (never at startup, never referenced from `index.html`).
2. **Three controls** in the card's Ambience block, above the footer: **Best match** (the first suitable recording), **Random** (another suitable one, never the previous random pick while there is a choice) and **All matches (N)** (a disclosure listing up to twelve, each with channel, length and kind). The first two are ordinary `.btn-ghost` actions in one row; no new colour role. Amended 2026-12-14: **All matches** is not an action, so it is no longer a button in that row but a ▸ disclosure (`<details class="ambience-all">`) directly under it. Because the teal-caps Story seeds look made it read as a third, independent section (owner, same day), it is a quiet muted mono line with the same ▸ and the same height animation, and its list is nested by a left rule like a feature, so the whole thing reads as part of the one Ambience block. House rule for the environment card: a button does something, a ▸ disclosure unfolds in place, the label never changes on open; teal caps are for top-level sections only.

   **Reach on a phone (amended 2026-12-14, after a phone check: a reader who opens a card only for its soundtrack had to scroll about five screens, past every feature, to the block).** The block stays where it is, above the footer; the card's action group (Prep, Add to list) gains a third square button, a pair of beamed notes, **Go to ambience** / «К атмосфере» (`.env-jump-btn`, `data-ambience-jump`), on every viewport and in the phone card's sticky bar. It is hidden until the block has recordings, and a press brings the Best / Random row to the middle of the view (smooth unless motion is off); from the keyboard focus follows to Best match, while a tap or a mouse click leaves focus alone (a focused tooltip trigger would leave its tooltip standing on a touch screen). On a coarse pointer the jump button is 40px like its neighbours, Best and Random grow to 44px and the All matches line to 44px of height without bigger text — they were 32px and 25px.
3. **Sources:** three channels the owner already uses — Rest for the Wicked (dark ambient), RPG Soundtracks, Bardify — and, since the amendments below, Michael Ghelfi Studios for nature soundscapes, its hell series, its settlements in trouble, its marching army and its battle soundscapes only, Relaxing White Noise for a few hand-picked rivers, seas and storms, Sword Coast Soundscapes for its sea and storm scenes and its Nine Hells only, Soundscapes & Ambience for its caves, dungeons and crypts only, AMBIENT METHOD for its forests and swamps only, The Ambience Channel for its towns, taverns, courts and temples only, Martia’s Muses for its deserts, mountains and snow only, Under Silent Sails for its sailing ships only, Tavern Musicbox for its magic and temple scenes only, The Sounding Realm for its two sanctums only, The Tavern Bard for its Nine Hells only, hyper cardioide for its heavens, astral planes and Spelljammer only, Ambience Lab for its space scenes and one airship only, Focus Soundscapes for 15 of its cyberpunk city scenes only, and Adventurer's Music Pack for its two "Prepare for Battle" pieces only. Ambience and music both count, vocals are allowed when they fit (`kind`: `ambience` / `music` / `song`).
4. **Combat music is opt-in** (amended 2026-12-14, owner: "lift the ban"; it was "No combat music, ever"). A fight/battle/combat/duel/boss/ambush recording carries the mood `combat` and is offered only to an environment that carries `combat` itself (`isCombat`, the same opt-in shape as horror); every other environment never sees it. Short clips stay `skipped` as `out of scope`; the reason `combat` remains valid but no longer used. Chase and tension pieces without a fight are listed without the tag.
5. **Matching is by the character of the place**, never by words in a title or in the environment's text: one fixed vocabulary of 54 tags (43 places with `river` and `fire`, 11 moods with `combat`). A track and an environment each carry 1–4 tags, first tag counting most (weights 3/2/1/1, products summed); a track must share one of the environment's first two tags and score at least 4. **Clashing moods never match** (amended 2026-12-14, after Quickdraw was offered the calm "Green Plains"): a track carrying `peaceful` is never offered to a `tense` / `dread` / `eerie` environment, `tense` never to a `peaceful` one, `dread` / `eerie` never to `peaceful` / `romantic` ones and back (`MOOD_CONFLICTS`), unless the environment carries that mood itself.

   **Second pass (2026-12-14, after Raging River opened on "Haunted Oil Rig"):** the first profiles had been tagged from an environment's name and the first line of its description; every profile was re-read against the full description, impulses and feature names, and 49 were corrected. Three rules were added:
   - **Horror is opt-in.** A recording tagged `dread` / `eerie` / `haunted` / `crypt` / `infernal`, or from a channel marked `dark` (Rest for the Wicked, dark ambient as a whole), is offered only to an environment that carries one of those tags itself. Before: 55 environments with no horror in them opened on a horror recording; after: none.
   - **The place must agree.** A recording's main place (its first place tag) must be one of the environment's places; recordings with no place (pure moods) and environments with no place match on mood alone. Recordings of another place only top up a list that would otherwise hold fewer than three.
   - **`river`** joins the vocabulary. A tag no recording carries steps aside (so the matcher never empties a list for want of one) and is picked up with no code change once a recording carries it.

   **Nature channel (2026-12-14, owner: "add a channel with nature sounds for the river"):** Michael Ghelfi Studios (`@MichaelGhelfiStudios`, key `g`) joins as a fourth channel, for its hour- and three-hour realistic soundscapes only: 146 nature recordings are listed (rivers, waterfalls, forests, swamps, coasts, seas, storms, caves, deserts, snow, jungles, volcanoes, campfires in the wild, magical and planar weather). Everything else of the channel — its short music pieces, combat tracks, taverns, cities, markets and other settlements — is `skipped` with the new reason `out of scope` (its 884 other videos), so the report stays quiet. The channel is not `dark`: its haunted and cursed pieces are horror by their own tags. Raging River, Orphanmaker River, Lucent River Rapids and Divert the River now open on a river recording ("Desert Valley River", "Underground Waterfall", "Crevice With River"); the alien-planet pieces are `planar`, not `space`, so a starship scene is not offered planet nature.

   **River channel (2026-12-14, owner: "find another channel with the noise of a raging river"):** Ghelfi has only a handful of rivers, none of them wild water, so Relaxing White Noise (`@RelaxingWhiteNoise`, key `n`) joins as a fifth channel for rivers only. Its 1,295 videos are mostly interchangeable ten-hour white noise, so just 18 are listed, picked for distinct scenes: roaring rapids, whitewater in rain, a thunderstorm over a rushing river, Norwegian cascades, waterfalls, a jungle, winter, forest and night river, a brook, a campfire by the river; every recording carries `river`, and the loud ones `tense`, so a calm river scene never opens on rapids (`MOOD_CONFLICTS`). The other 1,277 are `skipped` as `out of scope`. Raging River and Orphanmaker River now open on "Roaring Water Rapids" / "Rushing River", Lucent River Rapids on "Jungle River".

   **Sea and storm channel (2026-12-14, owner: "find another channel with the noise of the sea and storms"):** Sword Coast Soundscapes (`@SwordCoastSoundscapes`, key `s`), a D&D soundscape channel, joins for its sea and storm scenes only: 18 recordings (Ship In Storm, Maelstrom, Port During Storm, Tower of Storms, Warp Storm, Icy Storm, Sea of Moving Ice, Aboard the Frostskimmr, Open Waters, Calm Sea Sailing, Large Ship Sailing, Ship Cabin, Ship At Shore, Rocky Shore, Deserted Beach, Ominous Beach, Sea Grove of Obad Hai, Underwater). Its five battle recordings are `skipped` as `combat`, its taverns, cities and dungeons as `out of scope`. Because plain storms (Tornado, Hail, Lightning) still opened on rain music, 13 storm and sea recordings of Relaxing White Noise were listed too (thunderstorms, a stormy ocean, a ship and a lighthouse in a storm, a desert monsoon, a blizzard, a calm ocean); that channel now serves rivers, seas and storms. A magical storm's main place is `arcane` or `planar` (Warp Storm, Ghelfi's Magical Storm and Mana Storm), so it reaches magical and otherworldly storms only and a plain storm opens on real thunder.

   **Cave and dungeon channel (2026-12-14, owner: "find another channel with the sounds of caves and dungeons"):** Soundscapes & Ambience (`@soundscapesandambience`, key `a`) joins for its caves, dungeons and crypts only: 28 recordings — two field recordings (The Cave, Catacombs) and dungeon ambient music (caves of wonder and of the primordial, the Underdark, a dragon's and a goblin's lair, the Mines of Moria, labyrinths, a cellar, temple and pyramid dungeons, crypts). The channel is not `dark`: its horror pieces (Cave of Cthulhu, the Necromancer's dungeon, the cult crypts, the catacombs) carry `eerie` / `dread` / `crypt` and reach only dark places; its other videos are `skipped` (`combat` for the four combat ambiences, `out of scope` for the rest).

   **Forest and swamp channel (2026-12-14, owner: "find another channel with the sounds of forests and swamps"):** AMBIENT METHOD (`@ambientmethod`, key `m`), a D&D-minded soundscape channel, joins for its forests and swamps only: 13 recordings (Night Owl, Dark Spooky Forest at Night, Wolves in a Dark Forest, Spiders of Mirkwood, Forest Rain, Forest Stream, Hidden Forest Pond, Lantern Waste, Crystal Forest, Frogs at Night, Frogs in the Rain, Dark Swamp, The Swamps of Sadness). Not `dark`: Dark Swamp, the spooky forest and Mirkwood carry `eerie` / `dread`; the snowy Lantern Waste leads with `frozen` so it reaches only snowy forests. Its other 38 videos (sea, space, cities, music clips) are `skipped` as `out of scope`.

   **Town and tavern channel (2026-12-14, owner: "find another channel with the sounds of cities and taverns"):** The Ambience Channel (`@TheAmbienceChannel`, key `c`), one-hour D&D soundscapes, joins for its towns, taverns, courts and temples only: 49 recordings — nine taverns (crowded, party, bard, empty, night inn, kitchen, pirate, dwarven mead hall, eastern), city gates, markets and a goblin market, an artisan street, a street preacher, a bathhouse, a funeral, harbours, a royal palace, a feast, castle guards, sewers, a prison, cave, forest, ice, clockwork and cursed cities, villages, festivals, libraries, temples and a monastery, a military camp. Its 37 brawls, arenas, sieges, raids and battles are `skipped` as `combat`, its wilderness, sci-fi and other videos as `out of scope`. The haunted ones (Cursed City, Ghostly / Vampire Castle, Insanity Mansion) carry `haunted` and reach only dark places; the Pirate Harbour leads with `coast` and the Medieval Feast is `peaceful`, so a street chase is not offered a harbour and a siege is not offered a feast.

   **Desert and mountain channel (2026-12-14, owner: "find another channel with the sounds of deserts and mountains"):** Martia’s Muses (`@MartiasMuses`, key `u`), fantasy ambience with music, joins for its deserts, mountains and snow only: 17 recordings (Crossing the Desert by day and by night, Lost Palace in a Desert, Desert Temple, Desert, Desert Cave, Desert Town in a Sandstorm, Desert Planet, Sand and Sea, Village in a Mountain Pass, Journey Over the Mountains, Misty Mountains, Tundra, Blizzard, Arctic, On a Quest in Winter, First Frost). The mountain village is `peaceful`, so a perilous cliff or a haunted pass is never offered it; its winter towns and other videos are `skipped` as `out of scope`.

   **Sea and ship channel (2026-12-14, owner: "find another channel with the sounds of the sea and ships"):** Under Silent Sails (`@UnderSilentSails`, key `p`), eight-hour recordings aboard historical sailing ships, joins for its ships only: 16 recordings (calm decks and cabins, a night watch, a moonlit clipper, a warship at anchor, a pirate ship moored on a rainy shore, coming into a pirate port, a gun deck and five storms at sea, and a ghost ship). A storm at sea is tagged `ship`, `sea`, `storm` in that order, so an ocean voyage gets calm sailing and storms alike instead of only the calm cabins; the ghost ship leads with `sea` and is horror, so it reaches only dark seas (the realm of the dead, the terror of the deep). Two near-copies of other sleep recordings are `skipped` as `out of scope`.

   **Magic and temple channel (2026-12-14, owner: "find another channel with the sounds of magic and temples"):** Tavern Musicbox (`@TavernMusicbox`, key `t`), D&D background music, joins for its magic and temple scenes only: 12 pieces (an ancient magical library, a quiet library of magic, a midnight study among ancient tomes, an archive, a wizard's tower, laboratory and observatory, the secrets of an academy, a winter academy, a clockwork workshop, and two jungle temples). Arcane scenes were the thin ones (an archmage's tower or an observatory had three or four true matches); temples already had four channels. The two jungle temples are jungle ruins in sound, so they lead with `jungle` and never reach a chapel or a cathedral; the observatory over the sleeping city is `peaceful`, so a dread laboratory is never offered it. Its 69 battle pieces (mage duels, failed rituals, boss fights) are `skipped` as `combat`, the rest as `out of scope`.

   **Sanctum pieces (2026-12-14, owner: "add The Sounding Realm's sanctums"):** The Sounding Realm (`@TheSoundingRealm`, key `o`), D&D background music, joins for exactly two pieces, Moonwater Sanctum (a sacred water temple: `temple`, `mysterious`, `peaceful`) and Ember Sanctum (a sacred fire temple: `temple`, `ritual`, `mysterious`), since Tavern Musicbox had no temples outside the jungle. The water sanctum opens a drowned sanctum and a hidden shrine and, being calm, never reaches a darkened or unhallowed temple. The channel's other videos are `skipped`: its battles as `combat`, the rest as `out of scope`.

   **Hell channel (2026-12-14, owner: "find another channel with the sounds of the underworld and hell"):** The Tavern Bard (`@TheTavernBard`, key `h`), D&D background music, joins for its Nine Hells only: the ambient version of each of the nine circles, tagged by the circle's own character (Avernus a war-torn wasteland, Dis an iron city, Minauros a swamp, Phlegethos fire, Stygia and Cania ice, Malbolge a mountain, Maladomini ruins, Nessus a citadel), all `infernal` first and `dread`, so they are horror and reach only hell. The infernal pool was small (twelve recordings from three channels, one Avernus piece opening every infernal city); now Dis opens the three infernal cities and Nessus the throne and the fallen citadel, while a mortal volcano never gets Phlegethos. The mythic underworld (Hades, Charon, Osiris, Hel, the Styx) was already there. The combat version of each circle is `skipped` as `combat`, its other series (Strahd, Frostmaiden, Witchlight, sleep loops) as `out of scope`.

   **Hell series of two listed channels (2026-12-14, owner: "widen Ghelfi and Sword Coast to their hell series"):** Michael Ghelfi Studios and Sword Coast Soundscapes, so far listed for nature and for the sea only, also list their hell recordings. Ghelfi: nine (Hell — Avernus, Elturel's hellish city, two hell temples, the hellish slaughterhouse and war machines, the gates of hell, a hell of magma and cries, and a devil-summoning ritual, which leads with `ritual` and so also serves a mortal cult); Sword Coast: the nine circles of hell and the ten-hour Great Abyss. They are tagged like The Tavern Bard's circles, all `infernal` and `dread`, so they are horror and stay in hell: no mortal volcano or dungeon gets them, and every infernal list now mixes four or five channels instead of three. "Avernus Eternal Battle" is a battle and is re-filed from `out of scope` to `combat`; their short music clips, the Dead Three dungeon and the burning building are not hell and stay `out of scope`.

   **Heavens and astral channel (2026-12-14, owner: "find another channel with the sounds of the heavens and the astral"):** hyper cardioide (`@hypercardioide`, key `y`), half-hour D&D music-and-ambience pieces, one per plane, joins for 13: the Astral and Ethereal Planes, the Positive Energy Plane, the Elemental Plane of Air (`sky` first, so it opens a cloudy sky), the seven upper planes (Mount Celestia, Bytopia, Elysium, the Beastlands, Arborea, Ysgard, Arcadia) and the Spelljammer calm (the astral sea, `planar` first) and tension mixes (`space` first, for the thin space scenes). Sky and plane scenes were thin (a cloudy sky had four recordings, the Astral Realm opened on an exoplanet). The heavens and the Astral Plane are `peaceful`: a heaven is a calm, good place, so it never reaches the Shadowfell, a chaos realm or a breach; only the misty, neutral Ethereal Plane still does. Its lower planes, Far Realm, Shadowfell, Forgotten Realms regions, cities and other mixes are `skipped` as `out of scope`, its battle mixes as `combat`.

   **Space channel (2026-12-14, owner: "find another channel with the sounds of space"):** Ambience Lab (`@AmbienceLab`, key `l`), two-hour ambience without music, joins for 20 space scenes (a space station, a research station, a haunted station, a hangar port, a ship's suite and lounge, an observation deck, a settlement, a space train, a ring world, a metropolis, alien city ruins, and desert, frozen, lava, water, wind, thunder, jungle and valley planets) and one Steampunk Airship, the first flying ship the skyship has had. Space was covered only by the dark channel and Spelljammer: a tense space scene had three mood-only fillers, now twelve space recordings. Every space scene leads with `space` and an alien planet carries its terrain second, so an alien desert never reaches a fantasy desert; a planet is not `tense` (a ship assault must not open on a lava planet). A tense ship scene's profile is only `space`, `tense` and the vocabulary has no tag for a ship's interior apart from a sea ship, so its list mixes stations, hangars and planets after the Spelljammer tension mix, while a lunar surface opens on the desert planet. Its battle and war pieces are `skipped` as `combat`, its fantasy and modern scenes as `out of scope`.

   **Cyberpunk and future-city channel (2026-12-14, owner: "find another channel with the sounds of cyberpunk and future cities"):** Focus Soundscapes (`@FocusSoundscapesMusic`, key `f`), long cyberpunk ambient music, joins for 15 distinct city places out of its hundreds of near-alike pieces: a hidden alleyway, a foggy corporate district, a market, a night diner, an aerodrome, an institute, a lab, a hideout on the outskirts, corporate infrastructure, a city in a hazy wasteland and one in a dust storm, a solarpunk jungle district, a snowbound compound, a plaza and a mall atrium. The catalogue has no cyberpunk scene of its own; its sci-fi is space (StarHeart, The Void Guard), so these lead with `space` (the vocabulary's sci-fi tag, there being no cyberpunk one) and never reach a fantasy city; the Sovereignty's conclave hall and operations center now open on the corporate pieces, and the calm ones (`peaceful` market, diner, plaza, mall) never reach a tense assault. Our titles drop the franchise names the channel uses. The rest of the channel (bedrooms, cafés and other near-copies, sleep mixes) is `skipped` as `out of scope`.

   **Catalogue review (2026-12-14, owner: "go through every environment and check it has the best-fitting soundtrack"):** all 423 best matches were read; about 35 opened on a recording that a better one in the same list beat. Almost all came from ties: a recording's extra place was never counted against it, so "Desert Cave" tied a plain desert for a sand sea, "Snowy City" a fountain square, jungle ruins a ruined castle, and the stable jitter picked. Four changes, owner-approved, 66 best matches moved:
   - **Ties prefer the recording that adds least.** On an equal score the matcher orders by the places the recording has and the environment lacks (fewer first), then by weather (`storm`) it lacks (a lighter mismatch: a castle in the rain is still the castle), then by moods it lacks, and only then by the jitter. Scores, thresholds and the place rule are unchanged.
   - **`wonder` clashes with `dread`** in `MOOD_CONFLICTS` (unless the environment carries both; none does): Deep One City opened on the marvelling "Underwater City" and now opens on "Dagon", Acid Burrows no longer on geyser fields.
   - **`fire` joins the places.** "Burning Forest" was the only tense forest and opened six forests, two of them burning; it and "Village Fire" now lead with `fire`, and so do Raging Fire, Forest Wildfire and Burnin' Settlement (Burning Heart of the Woods carries it second). A forest that is not burning never gets the burning forest.
   - **Profiles re-read:** The Commander's Dinner leads with `castle` (a feast, not fireworks), Saurian City with `jungle` (a jungle temple, not a generic city), Mystic Ring is standing-stone `ruins`, Interdimensional Building `arcane` first with `mysterious`, Hero's Tomb gains `mysterious` (silent guardians, not ghosts), Scorched Dunes and Stranded in the Desert gain `tense` (no calm oasis), the Arcane Vortex gains `storm`, the Harborfront gains `ship`. Ghelfi's two "Exoplanet Nature" pieces gain `cosmic`, so an alien planet's wilderness no longer outranks the Astral Plane for the Astral Realm.

   Still without a fitting recording, by design or for want of one: the pure fight scenes (Pitched Battle, Duel, Hold the Line) now open on "Suspense" rather than "Tense Negotiations", since combat music stays out (rule 4); Searing Light, a storm of radiance, still opens on thunder and rain.

   **Settlements in trouble (2026-12-14, owner: "find a channel with a tense village atmosphere"):** no channel was found that specialises in it. A search of YouTube found village ambience almost only cozy (The Vault of Ambience, Choolutter, Featherlight), short (RPG Music Maker's twenty-minute raid) or horror already covered by the dark channel. Michael Ghelfi Studios, listed so far for nature and hell, had the best scenes, so it is widened to nine of its "settlement in trouble" soundscapes: Panicking Crowd and Angry Crowd (`town`, `tense`, the riot also `intrigue`), Raided Village (`village`, `fire`, `tense`, `sorrowful`: `sorrowful` last, so a plague-abandoned or lost village keeps "Abandoned Village"), Building on Fire (`fire`, `tense`), Collapsing City, Evening in the City (guards and stealthy figures), Ruined Town, Plague (`dread`, so horror) and Darkwood Village (a cult village, `eerie`). None is `peaceful`, and its calm villages, farms and markets stay `out of scope`, its sieges and battle aftermaths `combat`. Practice Makes Perfect, a wyvern hunting inside a village, was tagged a mountain and opened on "Misty Mountains"; it is now `town`, `village`, `tense` and opens on "Town Panic", with Panicking Crowd and Angry Crowd behind it. Occupied Town opens on Angry Crowd, Raging Fire on Building on Fire, and Ghost Town, which gains `ruins`, on Ruined Town instead of the Pied Piper.

   **Tension before a fight (2026-12-14, owner: "find a channel with a tense atmosphere for fight scenes"):** rule 4 stands, so this is the tension before and around a fight, not fight music. Fight scenes (Pitched Battle, Duel, Epic Duel, Quickdraw, Surrounded, Hold the Line, The Final Stretch, Suiting Up) carry only `tense` and `heroic` and no place, and no recording carried both: they opened on Bardify's "Suspense". YouTube has hardly any long pre-battle music that is not itself battle music; the one channel with it as a category is Adventurer's Music Pack (`@adventurersmusicpack`, key `d`), whose "Prepare for Battle Music" series has two one-hour pieces, Onward and an untitled one listed as "Prepare for Battle" (the combat-title test excepts exactly that title). Both are `tense`, `heroic` and placeless, so the fight scenes now open on them; like "Suspense" they also sit lower in the lists of other tense places. Its battle, ambush, arena and boss music is `skipped` as `combat` (15), the rest as `out of scope` (47). Michael Ghelfi Studios' Army Marching (an army on the road, no fighting) is listed too, tagged `heroic`, `tense`, `road` with `heroic` first so a chase never opens on it; the Obstacle Course opens on it. Castle Siege and the Fortress keep "Castle Guard", the pieces follow it.

   **Combat music lifted (2026-12-14, owner: "yes, lift it" — the ban on combat music):** rule 4 becomes an opt-in. The 249 recordings skipped as `combat` were reviewed: 230 hour-long fights are listed with the mood `combat` after their place (a tavern brawl `tavern`, `combat`, `festival`; a naval battle `sea`, `ship`, `combat`; a lich fight `crypt`, `combat`, `dread`, so horror as well), with short titles that drop the series and franchise names ("Space Battle", "Laser Sword Duel", "Battle of the Blood God"). Eleven short clips (Adventurer's Music Pack's advent cues, The Ambience Channel's two-to-five-minute pieces), two training pieces (Practice Duel Sparring, Train Like a Soldier) and three misfiled non-fights (Tavern Musicbox's "No Combat Tonight", The Sounding Realm's Midnight Watchtower, Ambience Lab's ambiguous Pirate Battle) are `out of scope`. Non-fight war pieces stay untagged and open to all: Battle March, Lost War / Return of the Defeated; After a Battle, a battlefield's aftermath, is `combat` so it stays with battles instead of opening dry wastelands; Dinosaur Race (`jungle`, `festival`, `tense`) now opens the Dinosaur Derby. 32 fight environments gain `combat` (Pitched Battle, Duel, Epic Duel, Quickdraw, High Noon, Surrounded, Hold the Line, Castle Siege, Ambushed, Ambushers, Battle of Apex Predators, War of the Woods, For Stonebreak!, Defense of the River-Fort, Bandit Attack, Raiding Party, Hakturi Ambush, Fighting Arena, Fighting Pit, both tavern brawls, The Proving Pyre, Stagecoach Ambush, Siege of the Story Tree, the five starship battles, Canyon Dogfight, Planar Incursion: Invasion, Hostile Encampment); chases, heists, raids on sleepers, races and Suiting Up do not. Now a castle siege opens on "Castle Invasion", a tavern brawl on "Tavern Brawl", a raid on the docks on "Pirates Storm the Docks", a jungle ambush on "Tiger Ambush in the Emerald Jungle", a duel on "Duel"; Bandit Attack keeps "Panicking Crowd" (no town fight recording) and The Final Stretch and Suiting Up keep "Onward". About a hundred of the fights (frozen, hell, naval, undead) still reach no environment because the catalogue has no such fight scene yet; they wait for one.

   **A fight in town (2026-12-14, owner: "find a town fight for Bandit Attack"):** no listed recording was a fight in a settlement, so Bandit Attack kept "Panicking Crowd". Michael Ghelfi Studios' "Battle In City" (distant fighting, a ruined district, buildings collapsing; one hour), skipped so far as outside the channel's scope, is listed as `town`, `city`, `combat`, `tense` and now opens Bandit Attack; it reaches no other environment. Ghelfi's other battle soundscapes (sieges, arena fights, melee, battle aftermaths) stay `out of scope`.

   **Ghelfi's battle soundscapes (2026-12-14, owner: "yes, add them"):** the rest of the series is listed behind the same opt-in, 18 realistic recordings without music, each `combat` after its place: Small Melee Battle and Battle With Monsters (`combat`, `tense`), Melee Fight — Knights Skirmish and Battle (`heroic` too), Battle With Magic and Battle With Monsters and Magic (`arcane`), Siege Battle and three sieges with monsters or magic (`castle`), Battle In City (With Monsters) (`city` first, so Bandit Attack keeps the plain one), Arena Fight and Arena Group Fight With Magic (`festival`), two Battle Aftermaths (`wasteland`, `sorrowful`), Battlefield Ghosts (`haunted`, `eerie`), Zombies Attacking Door (`haunted`, `dread`) and the sci-fi Ground Battle (`space`). Castle Siege and Defense of the River-Fort now open on "Siege With Monsters", Hold the Line and Surrounded on the knights' skirmish, Ambushed on "Small Melee Battle". Its "1 Hour of Combat Music" series and DRAGON WAR are music, not soundscapes, and its First World War battle is modern: they stay `out of scope`, as do its marching undead army and its fighters' guild.

   **Thin scenes (2026-12-18, owner: "search" — after a catalogue-wide look at how varied the lists are):** most environments had twelve recordings of their own place, but a few scene kinds had one to three: seven sewers shared one recording (Filthy Sewers), eleven wastelands had six, the military camps and raids had only cozy campfires, three fires had three recordings, the dark libraries three each, and every dark alchemy lab opened on one horror piece. The listed channels' own `skipped` videos were searched first and widened for these scenes only: Michael Ghelfi Studios (four sewers — Sewers, the two Sewers Guilds, Zombie-Infested Sewers; World's End, Badlands, Fire Aftermath; Old Fort, Slave Camp; Trial of Flames, Fire Temple, Fire Dragon Lair, Plane of Fire; Mage Dungeon Library, Knowledge Temple, Alchemy Laboratory), Sword Coast Soundscapes (City Sewer, Encampment, Raider Camp, Besieged Fort as `combat`, a jungle stockade and a fortified jungle camp, Town in Flames, Burning Forest), Soundscapes & Ambience (The Orc Camp, Vast Wastelands, two magic libraries, a wizard's tower), The Ambience Channel (Cursed Wastes, Orc Horde, Orc Gang, Cannibal Camp, Mountain Camp, Nomad Camp, Burning Forest, Burning Field, Fiery Volcano, Witch's Hut), Martia’s Muses (Haunted Library, Dark Wizards' Castle, Cursed Lands; its post-apocalyptic pieces are modern and stay out) and The Sounding Realm (two dark alchemy labs, Do Not Drink! and Unstable Potions). Wastelands were still thin, so three new channels join for them: Crowsrest (`@crowsrest`, key `x`: The Deadlands, War Camp, Canyon, Witch Cabin, Mountain Village at Night, Dark Windy Forest; its Silent Hill, cyberpunk and radiation pieces are `out of scope`), Bard's Legacy (`@BardsLegacy`, key `bl`) and Legends of Fantasia (`@LegendsOfFantasia`, key `lf`), each for its one wasteland piece only (the rest — taverns, cities and fights the catalogue already has plenty of, relaxing Celtic music — `out of scope`). 52 recordings in all. Vast Wastelands is tagged plain `desert` (it is sand and wind): as `desert`, `wasteland` it outscored every desert recording and opened nine deserts. Own-place matches: sewers 1 → 5, wastelands 1–2 → 4–7 (Crystal Wasteland's list 3 → 7), camps and raids 3 → 10, fires 3 → 8, dark libraries 3 → 7; the dark labs now open on Do Not Drink! and keep the old piece second; 32 best matches moved. Bardify was already listed whole.

   Ten-hour recordings made "601 min" unreadable, so the list shows a length of 90 minutes or more in whole hours (`Ambience.lengthLabel`: "10 h", "3 h"), shorter ones in minutes. Ties are broken by a stable hash of (environment, track) so sibling environments do not all open on the same recording. An environment missing from the data derives its profile from its biomes and type (`Ambience.fallbackTags`).
6. **Hand-classified, not scored by audio.** The owner does not review each match; the classification was done from titles by the assistant. A recording that sounds wrong is fixed by editing its tags in `data/ambience.json`, not by adding code.
7. **Maintenance:** a new environment gets a line in `environments` (the validator warns, never fails, when it is missing). Amended 2026-12-14 (owner): writing that line is a fixed step of every import (`/add-environment` step 9a, `.claude/rules/data.md`) — tags judged by the whole place with a mood, checked against `Ambience.candidates()` for at least three fitting recordings — because the biome + type fallback carries no mood and is only a safety net. `node scripts/ambience-report.js` lists channel videos that are neither listed nor skipped (needs a local `yt-dlp`; it is not a CI step). Recordings can disappear from YouTube; the report also lists listed ids a channel no longer has.

Where: `data/ambience.json`, `js/ambience.js` (pure matcher), `js/app.js` (`mountAmbience`), `css/styles.css` (`.ambience-*`), `scripts/validate-data.js` (`validateAmbience`), `scripts/ambience-report.js`, `tests/ambience.test.js`.

## PD-125: One disclosure marker for the whole site

Decided 2026-12-14 (owner, after "All matches" on the card read as a third section). Everything that unfolds in place wears the same marker: a teal `▸` (`--teal-soft`, `--fs-xs`) at the start of the line that turns 90° when open, drawn once in `css/styles.css` ("disclosure marker", two selector lists: closed and open). It covers the Atlas card (Story seeds, Traversal, All matches, the adversary block), Darkheart's six `<details>`, the Journey Region Inspector's terrain line and the Catalog's phone **Filters** button (`aria-expanded`). A new disclosure joins those lists; it never draws its own arrow. Darkheart's CSS triangle and the inspector's right-hand chevron are gone.

Not disclosures, so unchanged: menus and popovers that float over the page (type/biome/source dropdowns, Prep and Journey menus, Battle Points, Soundboard) keep `▾`; Journey's region cards are selectable cards, not disclosures. Three levels by role, all with the one marker: a top-level **section** is teal caps (Story seeds, Traversal; never anything nested inside a section), a **nested line** is quiet muted text (All matches), a **titled block** is a card with a heading (adversary block, Darkheart's encounter and rest). The label never changes when it opens.

**Colour follows the surface (amended the same day, owner: a teal ▸ in a Journey inspector where nothing else is teal looked out of place).** Shape, size, place and turn are shared; the colour is the surface's section-label colour, through `--disclosure-color` (default `--teal-soft`). Teal on the Atlas card (its section labels are teal) and in Darkheart (teal is its structural colour); Journey sets `.j2-host { --disclosure-color: var(--parchment-dim) }`, brightening to `--parchment` on hover with the line, because its labels are grey and the only teal in an inspector is the environment link, which the marker must not echo. A new surface whose labels are not teal sets the variable, never its own arrow.

**Darkheart and the Filters button muted too (amended the same day, after a look at Darkheart).** Teal in Darkheart lives only in the scene column; four of its six disclosures (rest, its options, the encounter, the history) sit in panels with no teal, and two marker colours on one page would be worse than one quiet one, so `.dh-page` sets `--parchment-dim` (`--parchment` on hover). The phone Filters button takes its own ink the same way (`--parchment-dim`, `--parchment` on hover or open), like the carets of the dropdowns beside it. Teal is left to the Atlas card alone, the one surface whose section labels are teal.

## PD-126: The Journey map's entrance

Decided 2026-12-14 (owner, after seeing a character-screen entrance in another game: the picture loads whole, then the control panels slide in from their own edges). When `#/journey` or `#/map/<link>` is mounted, the map is already drawn and the controls then slide in once: the rail from the left (60ms), the panel behind it (150ms), the map bar from below (240ms), about 0.5s in all; on the phone player page the bottom bar rises from the bottom edge and Fit (top right) drops in, the legend sheet stays put. Transform and opacity only, ease `--j2-ease`, `backwards` fill so the ordinary state is never left with a stale transform.

Rules: it plays **once per mount** (`playEntrance()` in `js/journey2-view.js`, called from `buildSurface()`), never on a re-render, a language switch, a GM/Players switch or an Undo; `data-enter` on `.j2-stage` is only the keyframes' switch and is dropped after 900ms. Nothing is blocked: the controls take clicks while moving. Under `prefers-reduced-motion` or the Display menu's "Static effects" (PD-076) the attribute is never set and the controls are simply there. The same idea was weighed for the other pages and deliberately not applied: the Catalogue has no side panels and its filter row is needed at once, and Prep is opened too often for a repeat effect to stay welcome. **The header ribbons (added the same day, owner: yes to the cascade):** on the first load of the site the five ribbons hang in from above the header's top edge one after another (70ms apart, 700ms each, one swing), left to right, about 1.1s in all. Transform only, so the header's 45px and the ribbons' lengths never change and nothing shifts. Once per page load (`playRibbonCascade()` in `js/app.js`): a header rebuilt while it is still running — startup renders it twice — resumes it through negative delays, and a language switch or navigation afterwards never replays it. Not on the player page (it has no ribbons); none under `prefers-reduced-motion` or "Static effects" (`motionAllowed()`). Where: `css/styles.css` (`.ribbon.cascade`, `ribbon-cascade`).

**Reviewed the same day for other places (owner: "where else could this help?"):** Darkheart already animates everything that deserved it (the roll landing, badges, a critical's flash, the Fear / Forest Difficulty counter ticks, the FD alarm, a dealt scene), so nothing was added there. On the Journey map the one gap was the Region Inspector and the sanctuary panel, which opened without motion while Find Echo faded in: all three map panels now open the same way (220ms fade and 4% grow, `.j2-region-inspector:not([hidden])`), only when they go from hidden to shown, closing instant, off under reduced motion and "Static effects". Deliberately not animated: the Catalogue grid (opened constantly, and the page guards its first paint and layout shift), Prep (opened too often) and route changes (a View Transition on every navigation).

Where: `css/journey2.css` ("Entrance (PD-126)"), `js/journey2-view.js` (`playEntrance`), `design.md` "Motion".

## PD-127: Catalogue search matches words and ranks by relevance

Decided 2026-12-14 (owner, after «лес» returned 82 environments in tier-and-alphabet order: «Война за Лес» fourth, «Жуткий Лес» seventh, and 33 results found only inside other words — «всплеск», «блеск», «доблесть», «плесень», «колёса»; "ice" matched 195 of 423 through service, notice, price). The catalogue search (and a list view's, which shares it) now works like a catalogue search should:

1. **Words, not substrings.** A query matches only where it starts a word. A hit is a *whole word* when what follows it, up to the end of that word, is empty or an inflection from a short explicit list (Russian case/number/adjective endings, optionally after н / ск / ов / ев — лес → леса, лесу, лесной; English s, es, 's, ed, ing, er, y, ies, ly, en). Anything longer is a *prefix* hit («лес» → «лестница»): still found, because the user may still be typing, but ranked low. A one-word query that itself carries an ending is also searched by its stem («леса» finds «лесу», «болото» finds «болота», "forests" finds "forest"). No full stemmer, no fuzzy matching.
2. **Ranking by field and fit.** The record has four fields: name; impulses + feature names; feature descriptions and prompts + raw text + lore; potential adversaries. Points (`POINTS` in `js/search-index.js`): name 100 / alias 90 / prefix 35; secondary 60 / 55 / 25; body 40 / 36 / 12; adversaries 20 / — / 6. An environment takes its best hit, plus 0.2 for each further whole-word hit (at most 0.8, never enough to reach the next level). A whole word anywhere in the text outranks a prefix in the name: «лес» means the forest, not the stairs.
3. **Order.** With a search the grid shows the best score first, ties keeping the old order (tier, then the displayed name). Without a search nothing changed. Filters, Random and "Show more" work on the ranked list.
4. **Unchanged:** the alias groups and their rules (a group is one and the same place; never expanded for a multi-word or short query; never through the adversary roster), ё = е and the quote/apostrophe folding, the index built once in `setEnvironmentCatalog()`. (A multi-word query was first kept as a phrase; see the amendment below.) Prep's own environment search (`js/prep-utils.js`, docs/architecture.md "Prep's compact 'All Environments' toolbar") is a separate index and is not touched.

Accepted limits: a homonym still matches («строительные леса» for «лес», «горе» for «гор»). Typo tolerance and showing *why* a card matched are possible later steps, not part of this decision.

**One search core for the whole site (amended the same day, owner: "all of it, with one core", after an audit of every search box).** The audit found: compound words lost by the word-start rule just above («волк» no longer found the 11 environments with a Лютоволк; fire → bonfire, storm → thunderstorm, stone → gemstones); punctuation deciding a match in the catalogue ("drakkenheim outer city", "dragons lair" found nothing; «лес,» and «лес.» gave 9 and 2 results); a two-word query only as an exact phrase («лес фейри», "brawl tavern" 0; «Тёмный лес» only Бастион); Prep's three pickers still matching substrings ("ice" → Apprentice, Avarice, Triceratops; «ран» → every record through «ранг»), with no word forms («зелья» 2 of 28) and no relevance order ("hope" → 122 items from Hope & Fear, the two named Hope… buried). Now every search box goes through `js/search-index.js`:

5. **Normalization** (index and query): NFKC, lower case, ё→е, apostrophes dropped inside a word (dragon’s = dragons), all other punctuation one space. Punctuation never decides a match.
6. **Words, ANDed, in any order**, each matched as WORD (inflection) > ALIAS > PREFIX > INFIX. INFIX — the word inside a longer word — only for a query word of four letters or more, at the lowest weight: «волк» finds «Лютоволк» again, «лес» and "ice" stay clean. A record scores the mean of its words' best points, plus under 1 for repeated hits and for the words standing together as a phrase. A stem never cuts a suffix + ending down to three letters («тёмный» → «темн», not «тем»).
7. **Prep** (environments, adversaries, items) keeps its own fields — name; type / biome / kind (`meta`); tier aliases (`tier`, whole words only, each once); an item's book (`source`, weakest) — with `PrepUtils.NAME_META_POINTS` name 100/35/10, meta 50/30, tier 50, source 20/10, and orders by relevance after its own display sort, ties keeping it (a roll number or range filters items but never reorders them; inside the adversary picker the recommended and other groups are each ranked).
8. **The catalogue's field** clears on Escape when it has text, has no browser autocomplete, and its placeholder says what it searches ("Name, impulse or card text…" / «Название, импульс или текст…»).

Still out of scope: typo tolerance, a "did you mean", showing why a card matched, a filter chip when the query is a biome or type name, searching item descriptions.

Where: `js/search-index.js` (the core: `normalizeText`, `prepareQuery`, `scoreRecord`, `rankByScore`; the catalogue: `buildEnvironmentSearchRecord`, `prepareSearchQuery`, `score`), `js/prep-utils.js` (`NAME_META_POINTS`, `rankBySearch`, `rankItemsBySearch`, the three `build*SearchIndex` / `filter*ByToolbar`), `js/app.js` (`envMatchesFilters`, `sortedFilteredEnvs`, `prepFilteredEnvs`, `prepFilteredAdversaries`, `advPickerListHtml`, `prepFilteredItems`, the catalogue field's Escape), `data/i18n.json` (`search_placeholder`), `tests/search-index.test.js` and `tests/prep-utils.test.js` (unit rules plus reference queries on the shipped data: «лес», «волк», «тёмный лес», «таверна», "ice", a name typed without its colon).

## PD-128: First-visit hints are few, local and one-time

**Context.** Question: does a first-time reader need hints? A walk-through with an empty `localStorage`, on a 1024 px desktop and a 375 px phone, showed that most surfaces already explain themselves (clickable dice look like buttons, Lists / Journey / Darkheart have teaching empty states). Three gaps remained.

**Decision.** No tour, no welcome dialog, no spotlight overlay. Three small additions, each tied to the place it explains:

1. **Phone section legend.** On <= 800 px the five ribbons are icons only. The first load of a section other than Prep (which has its own hint) hangs a short legend under the header (icon + name of each section, a "Got it" button, Escape or a press on any ribbon closes it). `maybeShowNavHint()`, key `dhcodex_nav_hint_seen`.
2. **Empty Prep says what it is for.** One quiet line under "No environments selected" (`prep_no_environments_hint`). Not stored: it disappears when something is chosen.
3. **Tier switch hint.** The 1-4 dots in a card read as a rank badge. The first card a mouse reader opens (fine pointer, > 640 px) shows one line under the dots for 8 s or until a press / key. `maybeShowTierHint()`, key `dhcodex_tier_hint_seen`. Touch already has the visible "Read as tier" caption.

4. **Trap drawer hint** (added by PD-145). The first card that has a trap says what the bear-trap tab does; it goes before the tier hint, which then waits for the next card. Key `dhcodex_trap_hint_seen`.
5. **Ambience drawer hint** (added by PD-146). The same for the ♫ tab on the right, with its own key `dhcodex_ambience_hint_seen`, so a card with no trap never uses up the trap's hint and the reverse. Both live in `maybeShowSideHints()`: on a wide screen each tab has its own, on a narrow one a single popover under the action group lists what is new and has one "Got it".

**Rules for any further one-time hint.** The flag is written before the hint is shown, through `SafeStorage.writeRaw`; if it cannot be saved the hint is skipped (never repeated every visit, never a storage-failure banner for a hint). Never on the player page (`#/map/<link>`, no storage). A hint is a popover anchored to its control, never a modal, and never takes focus. "Once" means once per browser, not per person; that is accepted.

## PD-129: The catalogue offers the biome filter when a search names a terrain — tried, removed

**Removed 2026-12-14** (owner: "remove the «Show the Forest biome» hint link"). The status bar under the search shows the count and "Clear filters" only; `BIOME_WORDS`, `biomeHintsFor()`, `biomeHintIds()` / `biomeHintButtonsHtml()` / `applyBiomeHint()` and the `biome_hint*` strings are gone, and a test keeps them out. The search itself is unchanged: «лес» still finds what mentions a forest; the Biome filter is where the terrain is chosen. The record below is kept as it was decided.

Decided 2026-12-14 (owner: "make the biome filter hint in the search", after the search audit found «лес» meaning two things — 48 environments that mention a forest in the catalogue, every Forest-tagged environment in Prep).

**Decision.** When the whole catalogue search names a terrain, the status bar beside the count offers that biome's filter as one more quiet link, in the style of "Clear filters": "Show the Forest biome" / «Показать биом «Лесное»» (its accessible name adds "instead of searching for “лес”"). Pressing it clears the search, selects the biome and puts focus back in the search field; the address follows like any filter change. Never offered for a biome already selected; at most two at once; the list view, which shares the toolbar, gets it too.

**What names a biome.** Its own label in either language (`biome_<id>` in `data/i18n.json`) or one of a small explicit list of terrain words per biome (`BIOME_WORDS` in `js/search-index.js`), taken from the terrains the biome table in docs/data-contracts/environments.md says each covers — лес, роща, чаща, бор, forest, woods, grove; болото, топь, swamp, marsh; горы, mountain; море, озеро, sea, lake; тундра, снег, лёд, ice, snow; пустыня, desert; пещера, cave; город, деревня, town, village… Matching goes through the search core (PD-127) with whole words and their forms only: every word of the query must name the biome («тёмный лес», «лесной пожар», «лестница» offer nothing; «rolling hills» offers Rolling). No building or room ("temple", "market" are searches, not terrain), no word with a common other sense ("wood", "mine", "water"), no word in two biomes (the heath is rolling land, but «пустошь» is the Badlands label in Russian), and `universal` ("Other") is never offered. A new word joins the list only under the same rules; the test checks that no word sits in two biomes.

**Not done.** No hint for a type, tier or source; the search itself is unchanged (it still finds what the text mentions); Prep, whose pickers already match biome labels, gets no hint.

Where: `js/search-index.js` (`BIOME_WORDS`, `biomeHintsFor`), `js/app.js` (`biomeHintIds`, `biomeHintButtonsHtml`, `applyBiomeHint`, `renderGrid`), `data/i18n.json` (`biome_hint`, `biome_hint_aria`), `tests/search-index.test.js`.

## PD-130: The first language follows the browser

**Decision (owner request, 2026-12-14).** A reader who has never pressed RU / EN sees the first of the browser's preferred languages (`navigator.languages`) that the site has — Russian or English — and English when the list holds neither (a German or Polish browser gets English; the site used to open in Russian for everyone). Pure rule in `js/lang-detect.js` (`LangDetect.detect`, region and case ignored, the reader's own order wins: `["de", "ru", "en"]` → Russian), used only as the fallback of `storedLang()` in `js/app.js`.

**Never stored.** The detected language is shown, not saved: only the switch writes `dhcodex_lang`, so a reader who changes the browser's language is followed until they choose, and a corrupt stored value falls back to detection too. The shared player map's rule (PD-052: the GM's language is the default for a reader who has not chosen) is unchanged and still outranks detection, because `hasStoredLang()` stays false until a real choice.

**Not done.** No Ukrainian / Belarusian → Russian mapping (those readers get English unless Russian is also in their list), no third language, no in-page "switch language?" banner.

Tests: `tests/lang-detect.test.js`.

## PD-131: Search reads past typos

Decided 2026-12-14 (owner: "make typo tolerance in the search", after the search audit listed it as the main gap left by PD-127).

**Decision.** Every search box (the catalogue and a list view, Prep's environment, adversary and item pickers) reads a misspelt word as the word it most likely meant: «пустня» finds the deserts, «дракн» the dragon's lair, «таверан» the taverns, "dargon", "swmap", "cemetary", "abandonned mine" what the right spelling finds. Nothing in the interface changes (a "Showing results for …" line was tried and removed, PD-133).

**Rules** (`js/search-index.js`, the one core, PD-127):
- **Only a word the corpus lacks.** A query word is corrected only when no record of that search box has it as a word, a word start, or (from four letters) inside a word. A word the corpus has is never corrected, so such a query returns exactly what it returned before, in the same order, and a word the user is still typing («пусты») stays a prefix. A form the corpus lacks («драконами») counts as unknown too, and is read through its ending stem plus the corrections — which finds every form of «дракон», where the old suffix cut («драко-») missed half.
- **How far.** One typo from five letters, two from nine — a letter missed, added, changed, or two neighbours swapped (edit distance with transpositions). Shorter words get none («лсе», «лесс»: too many real words sit one letter away). The first letter must be right.
- **Against what.** The search box's own vocabulary — every word of its records and each word's ending stem, so «дракн» reaches «дракон» even where only «дракона» occurs. The nearest forms win (distance 1 beats 2), the five most frequent of them; each also matches its other forms («пустыня» → «пустыне», «пустынная»).
- **Weight.** A correction scores the field's prefix points (a table may give a fifth column), less 0.01 for each rarer correction, so the likelier word leads among equals («дракон» before «драка»); a name still beats a description.
- **The typo's own stem.** A misspelt word keeps only its ending stem, never a suffix cut: «пустня» no longer finds «пустой» through «пуст-», and «заброшеная» (one н) finds «заброшенная».

**Accepted.** Several words can sit one typo away: «горад» shows cities first, then mountains («гора»). Two typos in a short word («кладбше») find nothing. A tier number is never corrected (Prep's tier field has no fuzzy points).

**Not done.** No phonetic matching. (Wrong keyboard layout: PD-132.)

Where: `js/search-index.js` (`editDistance`, `typoBudget`, `buildVocabulary`, `vocabularyFor`, `correctionsFor`, `prepareQuery`, `scoreRecord`), `js/prep-utils.js` (`prepareToolbarQuery`), `js/app.js` (`sortedFilteredEnvs`, `biomeHintIds`), `tests/search-index.test.js`, `tests/prep-utils.test.js`.

## PD-132: Search reads a query typed on the wrong keyboard layout

Decided 2026-12-14 (owner: "make the search work in the wrong layout", the item PD-131 left out).

**Decision.** Every search box (the same set as PD-131) reads a word typed with the keyboard on the other layout as the word meant: «ktc» finds the forests, «ntvysq ktc» the two «…в Тёмном Лесу», «nfdthyf» the taverns, «,jq» battles, and the other way round «ащкуые» = forest, «вкфпщт» = dragon. The results are exactly those of the right spelling. Nothing in the interface changes; the field keeps what was typed (PD-133's line was removed).

**Rules** (`js/search-index.js`, before typos):
- **Keys, not letters.** The Russian ЙЦУКЕН and the English QWERTY layouts, Shift included, punctuation keys too (`,` = б, `.` = ю, `;` = ж, `'` = э, `[` `]` = х ъ, `` ` `` = ё), so the switch reads the raw text before normalization drops the punctuation. A token holding both scripts, or neither, is never switched.
- **Per token.** Each run between spaces is decided on its own, so a query can mix a right word and a switched one.
- **Only an unknown token, only onto firmer ground.** A token whose every word the search box knows (PD-131's test: a word, a word start, or from four letters inside a word) is never switched: "the", "total", "forest", "лес" stay. The other layout is taken only when the search box has it as a whole word or a form of one, or (from four letters) as any word start: «kt» stays until «ktc» = «лес», and «дут» never becomes the start of an English word.
- **With typos.** A token that is a typo on both layouts switches when only the other layout has a correction («lhfrjyy» = «драконн» → дракон); one that corrects on its own layout ("forset" → forest) stays where it is.
- Aliases (the catalogue's place-name groups) read the switched text.

**Accepted.** A wrong-layout token that the search box happens to know on its own layout stays literal (rare: a Latin string that starts an English word). A typo that sits inside a longer word is "known" by PD-131 and so neither corrected nor switched («лагово» is inside «благовония»).

Where: `js/search-index.js` (`switchLayout`, `isFirmWord`, `fixLayout`, `prepareQuery`), `tests/search-index.test.js`, `tests/prep-utils.test.js`.

## PD-133: The catalogue says what it searched for when it read the query differently — tried, removed

**Removed 2026-12-14** (owner: "remove «showing results for …»"), the day it shipped. Typo and layout reading (PD-131, PD-132) stay silent: the field keeps what was typed and the results speak for themselves. `interpretedQuery()`, `word.shown` / `prepared.typed`, `searchReadAsHtml()`, `.search-read-as` and `search_read_as` are gone, and a test keeps them out. The record below is kept as it was decided.

Decided 2026-12-14 (owner: "make the line «Showing results for …»", after PD-131 and PD-132 left the reading silent).

**Decision.** When the catalogue (or a list view) read the search other than typed — a word on the other keyboard layout (PD-132) or a misspelt word (PD-131) — its status bar adds one line after the count: «Показаны результаты по запросу «лес»» / "Showing results for “dragon”". The query is in the reading colour (`--parchment`), the sentence muted like the rest of the bar, after the same "·" separator as the bar's links. The field keeps what the reader typed. The bar is the page's live region, so a screen reader hears the line with the count.

**What it names.** The whole query as the search read it: switched tokens in their other layout, each misspelt word as its likeliest correction that is a real word (never a bare stem: «таверан» → «таверна», not «таверн»), the other words as typed (`SearchIndex.interpretedQuery()`, normalized: ё reads е). No line when nothing was reread, when the alias groups only widened the search, or when the "correction" is just another form of the typed word («драконами» → «дракона»: the corpus lacks the form, the reader did not misspell it). Where several corrections are searched («горад»: город, гора), the line names the likeliest one.

**Layout.** On desktop the status is one unwrapped line; a very long query ends in an ellipsis rather than pushing past the bar. On a phone the line wraps with the rest of the status.

**Not done.** No "Search instead for «ktc»" link (a literal mode would be new state for a rare need). Prep's pickers get no line: their toolbars have only a compact counter (hidden on a phone), and the matched names are visible in the list itself.

Where: `js/search-index.js` (`interpretedQuery`, `word.shown` in `prepareQuery`), `js/app.js` (`searchReadAsHtml`, `renderGrid`), `css/styles.css` (`.search-read-as`), `data/i18n.json` (`search_read_as`), `tests/search-index.test.js`.

## PD-134: Ambience has a pace — a chase gets fast music

Decided 2026-12-15 (owner, after Deathrace and Chase opened on a slow, dramatic recording: "a chase, on horses, a train or on foot, must be a fast, high-adrenaline soundtrack"). A catalogue-wide look (34 chases, races, escapes, stampedes and collapses) found the cause in the vocabulary, not in single picks: `tense` meant both slow suspense and a pursuit, and a place (a desert, a road, a plain) outweighed the mood, so a race across the sand opened on "Desert". Amends PD-124 rules 4–5.

1. **`action` joins the moods** (12 moods, 55 tags): pace, not place — fast, high-adrenaline music. A chase, a race, an escape, a pursuit or a stampede carries it *first* (an explicit exception to "places first": its pace is what the scene is), then its place and `tense`. Twenty environments carry it (Chase, Pursued, Pursuers, Mounted Escape / Pursuit / Train Chase, Rooftop / Street / Bankburgh Chase, Asteroid Chase, Deathrace, Racetrack, Dinosaur Derby, Stampede ×2, Escape The Swarm, Rifle Canyon Run, Root Rush Rescue; added the same day after a catalogue-wide read of the rest: Sleigh the Skeletons, a sleigh pursuit that opened on a wonder piece). Not given it: heists and stealth (they stay `tense`), the Obstacle Course (a contest), Collapsing Floor, a wildfire or eruption (a hazard, not a race).
2. **An action environment is offered only fast music** (`Ambience.candidates`): a recording that carries `action`, or fight *music* (`kind` `music`/`song`: "Desert Fight", "Ambush!", "Escape the Webbed Caverns"). Never a field recording or a battle *soundscape* (steel, sieges, crowds), never a recording carrying `peaceful`, `sorrowful`, `mysterious`, `romantic` or `wonder` (`MOOD_CONFLICTS`, both ways). Also `sorrowful` never reaches a `tense` environment (a perilous journey no longer opens on "Melancholic Journey"; it was the only best match that moved). This is the owner-approved partial lift of the "combat is opt-in" rule 4: a chase now takes fight music, a plain tense scene still does not.
3. **Running music is opt-in too.** A recording that carries `action` and is not a fight is offered only to an action environment, so a stealthy rooftop or a heist never opens on "Chase" (Keep-Away now opens on "Evening in the City", the Caravan and the Road Blockade on "Tense Path").
4. **Pace before place.** "Chase" and the other action pieces score by the `action` tag first, so a desert race opens on "Chase" and keeps the desert fights behind it; "Running From Guards" opens city chases. Fifteen best matches moved, all but three of them chases.
5. **Fifteen recordings gained `action`:** Bardify's Chase (placeless; it had been tagged `road` by guesswork), Running From Guards, RPG Soundtracks' Underdark Chase, Dinosaur Race, Heroic Action and the five Ambush pieces, and five Tavern Musicbox escapes and hunts (Escape the Psychic Hunt, Escape the Webbed Caverns, Hunt Beneath the Blood Moon, Climb Through the Arrow-Storm, The Law Is Hunting You, The Wild Hunt Rides; the fight ones keep `combat` and take `action` last, so a fight scene still ranks them as before).

**Chase channels (2026-12-15, owner: "find a channel").** No YouTube channel specialises in chase music, so the pieces are taken from the ones that have a chase series: 15 one-hour (or longer) recordings, all `action`, from eight new channels (seven after the correction below), each for its chase pieces only (CritCadence: Run For Your Life, The Thief's Wild Escape, Shadow in the Crowd; Ambient Grimoire: Galloping Glory, a horse race, and Wild Hunt Chase, a mounted pursuit; Zinkas the Bard: Fantasy Chase Scene and Dinosaur Chase; Francis Bonin Music: Last Minute Run; Songs of Dice and Fire: Hot Pursuit; The Wizard's Retreat: Forest Chase; The GM's Soundtrack: Medieval Chase; Traveller's Rest: The Chase) and three from channels already listed (Adventurer's Music Pack: Flight and the horror chase Run, which carries `dread` and so reaches only a dark chase; Tavern Musicbox: Guards Are Right Behind You), moved out of `skipped`. Each leads with `action`; a few carry a place (a city market, a forest, a dinosaur jungle, a horse race on the plains). A chase now opens on different recordings (a city chase on a city piece, a stampede on the horse race, a mounted pursuit on the medieval chase, the Underdark swarm on Underdark Chase) instead of one "Chase" for all of them. **Corrected after the owner listened (same day):** Hot Pursuit is energetic but mysterious, so it is a heist and a stealthy chase, not an action piece (`intrigue`, `tense`, `mysterious`; it reaches the heists, not the chases); Galloping Glory is a cheerful, sunny, fast piece, so it keeps only `action`, `festival` and serves a race (Racetrack, Dinosaur Derby), never a stampede; Running From Guards (a classic chase or a fast brawl, epic in measure) also reaches the city fights (`combat`); Underdark Chase is slower, for a fight or a chase through obstacles, so it is fight music (`combat`, no `action`) and no longer opens Escape The Swarm; Chase (universal, fast, a little epic, neither glad nor sad) and Dinosaur Race (changing tempo, drums, tribal and eastern colour) stand; Medieval Chase is cheerful, not very fast and eastern in colour, so it is `skipped` as `off-theme`. Skipped on purpose: "Renaissance Horse Chase" (4 h, "tragic"), the short pieces, and the channels' fight series (already covered by the combat opt-in).

**The rest of the chase channels (2026-12-18, owner: "go through them").** The seven chase channels had been searched for chase music only, and their 324 other videos were neither listed nor `skipped`, so nobody could tell whether they had been looked at. They are now classified like every other channel: 226 recordings listed and 98 `skipped`. Of the 226, 74 are hour-long fights (`combat`, as every channel's fights are); 32 others are horror by their tags and reach only dark places. The rest are music for places: Ambient Grimoire's 90-minute and three-hour pieces (temples of eight gods, an imperial court, wedding, arena, legions and countryside, a thieves' guild, a séance, a witches' sabbath, a jungle port), CritCadence's taverns, villages, cities, a bazaar and suspense pieces, Zinkas the Bard's and Francis Bonin's place and travel music, and The Wizard's Retreat's cities, coasts, seas and banquets. Thin places gained most: intrigue (Lies Upon Lies, Shadow Ledger, Stealth Mission, Hidden March), markets, villages, mountains, the sky (City of Clouds) and the Underdark. Skipped as `out of scope`: clips under half an hour, songs and ballads, character and campaign moments (a character's death, a hard choice, a finale, time skips, training), lofi and study mixes, a light-rain recording, and near-copies (a fourth calm sea ship, a half-hour pirate piece, repeated cozy taverns and villages; the two ship pieces were also pushing every storm out of Ocean Voyage's twelve matches). Two pieces were retagged after reading the catalogue's best matches: Winter Solstice Festival leads with `frozen`, so a summer feast does not open on it, and the cheerful Seaside is `peaceful`, so an eerie shipwreck does not open on it. 72 of 441 best matches moved, mostly to a closer piece (a marketplace on The Grand Bazaar, a bank heist on Shadow Ledger, a murder mystery on Lies Upon Lies, a wishing glade on Fountain of Youth). Judged from titles and channel descriptions, like the rest (PD-124 rule 6).

**Not verified by ear.** The tempo was judged from titles and channel descriptions, not measured (no ffmpeg on the owner's machine); a recording that is slow in fact is fixed by editing its tags. The pool was a dozen pieces before the chase channels above; it is now about thirty, so a chase is no longer short of genuine chase music.

Where: `data/ambience.json` (`vocabulary.moods`, tracks, 20 profiles), `js/ambience.js` (`isAction`, `MOOD_CONFLICTS`, `candidates`), `tests/ambience.test.js` ("pace:" tests), `.claude/skills/add-environment` step 9a.


## PD-135: Russian environment names are in sentence case

Decided 2026-12-15 (owner, after the UI audit): a Russian environment name is written like a Russian title — only the first word and proper names are capitalised («Городские улицы», «Бродячая таверна», «Пасть Алкона», «Таверна «Крысиное гнездо»»). Before this, 194 of 423 names copied the English Title Case («Городские Улицы»), and the catalogue grid showed both styles side by side (the sources were already mostly sentence case: Archibald's, Hope & Fear, Core Rulebook). Region names follow the same rule (PD-099-era decision of 2026-10-28), so four stragglers were fixed with them.

Rules for a new import: capitalise the first word; after a colon, a comma or a slash the next word is lower case; inside «…» the first word is capitalised and the rest follow the rule; a proper name (a person, a place, a faction: «Йодурна», «Пиррексис», «Суверенитета») keeps its capital; «Тёмный Лес» stays capitalised (the Darkheart forest's own name). Fixed names in the translation glossary («Мастер», rest terms like «Ходы Отдыха») are not environment names and are unchanged.

**Not covered:** feature names inside environments («Доска Заданий», 736 of them) still use Title Case. Many are character or rule names, so they need a separate, hand-checked pass; this decision does not touch them.

Where: `data/environments.json` (`name.ru`), `data/regions.json`.


## PD-136: Darkheart is written one way; the phone gets its own session strip

**Naming.** In Russian text the place and its rules are «Тёмное Сердце» / «Тёмного Сердца» («Правило Тёмного Сердца», the page «Лес Тёмного Сердца»); the Latin "Darkheart" stays only in English text and in `source` attributions, always written "The Darkheart Forest" (never "DarkHeart"). A scene's own countdown in Russian is «отсчёт правила Тёмного Сердца», so it is never confused with the Quest Board's «Отсчёт Тёмного Сердца».

**Ambience.** "Best match" shows the YouTube recording's own title (e.g. "Village") in language-aware quotes (`<q>`), so it reads as a title and not as a category.

**Prep on a phone (≤ 640px).** The session control is no longer the header pill: it is a full-width, 44px-tall strip at the top of `<main>` — status dot, session name in the display face, a sub-line with the save state, chevron — that opens the same Prep Bar popover. Wider screens keep the header pill. `placePrepSessionSlot()` moves the one node on a width change.

**CSS debt.** Journey and Darkheart stylesheets use the gold role tokens and `--t-*` durations instead of literals; documented exemptions in design.md are unchanged.

Where: `js/app.js` (`placePrepSessionSlot`, `paintSessionControl`), `css/styles.css` (`.sp-session-*`), `data/darkheart-scenes.json`, `data/i18n.json`.


## PD-137: Feature names follow PD-135; a list name that does not fit ends in «…»

**Feature names.** Russian feature names inside environments (`features[].name.ru`, 738 of them) are now in sentence case like environment names (PD-135): first word capitalised, the rest lower case; kept as written: proper names (Тёмный Лес, Стикс, Ултар, Сахарин, Эфирит…), names in «…» (first word capital), the first word after `.`/`!`/`?`, abbreviations (T3, Г, Т). This closes the "Not covered" note of PD-135. Two odd environment names were re-translated from the English original: Unhallowed Ground → «Осквернённая земля» (ё), Rimefouled Wastes → «Пустоши осквернённого инея».

**List names.** `.list-rename` (an `<input>`) shows «…» when the name does not fit; while it has focus the text is clipped so the caret and typing work normally.

**Player page and the bookmark hint.** `#/map/<link>` has no bookmarks (only the brand), so the one-time bookmark hint is deliberately never shown there and its flag is not consumed; it appears once at the first catalogue visit on a phone.


## PD-138: Wetland tint is peat brown

Tropical, Wetland and Forest were three near-identical greens, so two neighbouring regions told apart only by their outline. The Wetland Biome Tint is now peat brown `#8a6a3a` (opacity unchanged, 0.28) — a bog's water — distinct from the greens, the sand Drylands and the rust Badlands. The other eleven tints are unchanged. Where: `js/journey2-biome-tint.js` (the one palette).


## PD-139: Touch hit area of the header's language switch and sound button; Wetland tint final

**Hit area.** The header's RU/EN switch and the sound button stay 28px tall (a 44px control would fill the 46px phone header). At `(pointer: coarse), (max-width: 800px)` an invisible `::after` makes each 44px tall and 4px wider on the outer side, so nothing moves; the group's `overflow: hidden` becomes `visible` and the two segments carry their own corner radii. Each language segment is 36×44px to touch (they meet in the middle). Verified in the running app: layout identical (65×28), hit points above/below/outside register on the right button.

**Tests.** `tests/build.test.js` and `tests/loading-state.test.js` spawn the build scripts with `process.execPath`, not a bare `node`, so they pass wherever `node` is not on PATH (portable Node on Windows).

**Wetland tint (supersedes PD-138's colour).** Peat brown `#4a2c06` at opacity 0.32 (the palette keeps its 0.24–0.32 translucency range, so the pigment is darker instead of the wash heavier): the first tries (`#8a6a3a` @ 0.28, `#6b4a24` @ 0.36, `#5a3a12` @ 0.44) read as beige/taupe next to the sand Drylands on the sepia ground or broke the range; this one is clearly a dark bog brown beside green, lilac and Drylands, and the black glyphs stay readable. Checked in the GM view, Player Preview and on the player link, including a blighted Wetland with its living shadow.


## PD-140: Tropical is jade teal; feature-name review

**Tropical tint.** Tropical (emerald `#06b36b`) and Forest (`#17803a`) were two close greens. Tropical is now jade teal `#0e9f8e` at 0.30 (inside the palette's 0.24–0.32 range); Forest stays natural green. Checked side by side on the live map: a mint-teal region against an olive-green forest, with the lilac Mountains, the brown Wetland and the cream Drylands around them; neither reads as the other, the blue Aquatic (`#1f6fd6`) is far enough away in hue. Where: `js/journey2-biome-tint.js`.

**Feature names (PD-137 follow-up).** All 758 changed Russian feature names were read one by one against the English. Fixes from that pass: a name that opens with «…» keeps a capital after the quote («Всегда найдётся такой…», 13 names); the bracket tag before a name ("(Без укрытия)", "(В укрытии)", "(Г)", "(T4)") and the first word after it are capitalised; «Примеры проверок: Бастион» keeps the place name capital. No proper name was found lowercased.

## PD-141: One fight recording per adversary; a ♫ Battle music menu in the Adversaries header

**Decision (2026-12-18).** Every Prep adversary has exactly one fight recording (`data/ambience.json` `adversaries`: adversary id → a listed recording tagged `combat`, 264 of 264). It is hand-picked, not matched at runtime, in three steps: (1) its own soundtrack when one exists — all four skeletons wear *Skeleton Battle*, zombies *Zombies & Undead*, Vampire Lord *Vampire Lord*, the Kraken *Kraken Battle*, ice dragon *Ice Dragon's Lair*…; (2) otherwise the character of its place and kind (the same tag idea as environments: a spider → spider lairs, a pirate → ship decks, a courtier → a ballroom betrayal), never words in a title; (3) otherwise a generic fight: *Low Level Combat* for a tier 1–2 creature that is neither Solo nor Leader, *Deadly Combat* / *Assault of Tenacity* for tier 3 / 4 ones, a boss piece by tier (*Dungeon Boss*, *Epic Fight*, *Epic Combat*, *Final Boss*) for a Solo or Leader.

**Where the button lives (amended 2026-12-18 after a UI review: PD-141).** Not every adversary has artwork (154 of 264 do not), so the art overlay cannot be the only home, and a ▶ on every selected row cost 40px of name room on the laptop widths that are this site's main audience (at 1366px clipped Russian names went from 63 to 118 of 264). The ▶ on the row is therefore gone; the button is one ♫ **Battle music** in the Adversaries header (see PD-141), and the ▶ stays in the art overlay's caption beside "Copy image".

**Where.** `Ambience.adversaryTrack()`, `refreshBattleMusic()` and `advMusicHtml()` / `fillAdvMusic()` (the overlay) in `js/app.js`, `validateAmbience()` (unknown adversary id and a non-fight recording are errors, an adversary with none a warning), `tests/ambience.test.js`.

**The ♫ Battle music menu.** In the Adversaries section header, between Battle Points and "Open encounter" (tab order: BP → ♫ → Open encounter), a `.icon-btn--utility` ♫ button (`--h-sm`, 32px; `--h-tap` 44px on a phone / coarse pointer) with `aria-haspopup="menu"`. It opens the same menu family as the session and actions menus (`bindPrepMenu`: Esc and Tab close and return focus, arrows / Home / End move, outside click closes), right-aligned under the button, headed "Battle music" / «Музыка боя». One row per selected adversary **in the GM's own order** (PD-012): the adversary's name over the recording's title, each a plain link that opens YouTube in a new tab (nothing is played, embedded or preloaded); a press closes the menu. The button is absent while no adversary is selected or the lazily fetched list is not in; it is rebuilt after every adversary change. While the menu is open its header is lifted above the next section's sticky header (`z-index: 3`), otherwise "Items" paints over the bottom of the menu. **Not built:** an "entire fight" first row (the first Solo / Leader's track) — an open product question.

## PD-142: A difficulty printed per tier as a range

- **Status:** Active (extends PD-084)
- **Date:** 2026-12-28
- **Why:** Fateweaver’s Guide to the Realms Beyond prints Backrealms, Dreamscape, Planespire Station and Time Loop as "Tier 1-4, Difficulty 10-12 / 13-15 / 16-18 / 19-21" — one range per tier. The import stored the whole line as bilingual text, so the card printed all four ranges at every tier.
- **Decision:** such an environment is an ordinary PD-084 multi-tier card whose per-tier values are ranges: `tiers: [1, 2, 3, 4]`, `difficulty: "10-12"` and `difficulty_by_tier: { "1": "10-12", "2": "13-15", "3": "16-18", "4": "19-21" }` — the source’s own `"low-high"` string (ASCII hyphen, no spaces, low < high, both within the numeric bounds), one form for every tier (never numbers and ranges mixed). The detail card shows only the range for the tier pill that is on ("10–12", en dash like the tier badge) and swaps it with the pill. At a foreign tier (a range card that is not native to every tier) both ends scale like a single number and the tooltip names the original range. A range is not bilingual text: it is the same in both languages. **Pangea’s Sundering (owner decision 2026-12-28):** its ranges live in a table inside the Tectonic Escalation feature (with per-tier damage); the table and features stay exactly as written, and `difficulty_by_tier` duplicates the table’s ranges so the Difficulty row is back at the top of the card.
- **Where:** `EnvTierUtils.parseDifficultyRange()` / `formatDifficulty()` (`js/env-tier-utils.js`), `difficultyScales()` / `retierDifficulty()` in `js/app.js`, `validateEnvMultiTier()` / `validateEnvDifficulty()` in `scripts/validate-data.js`, `tests/env-tier-utils.test.js`, `tests/data-validation.test.js`.

## PD-143: A trap base, stored before it is shown

**Decision (owner, 2026-12-30).** Trap stat blocks get their own bilingual base, `data/traps.json`: 24 from *Traps!* and 2 from *Ghosts!* (both Stealth Wyrm Games). Traps only: the three adversary stat blocks *Traps!* prints beside Spider’s Web and Riddle Guardian were left out, because no page has a place to show them. At first it was data only (shown since PD-145). Its purpose is a later mapping that offers fitting traps for an environment by meaning, style and theme.

**Division.** By the source's own two axes, tier and type; no taxonomy of our own was added. Thematic tags wait for the mapping, which will show which ones are needed.

**Text.** English follows the book with obvious typos fixed (as for environments); Russian follows the glossary. Contract, source quirks and the notes for the mapping: [docs/data-contracts/traps.md](data-contracts/traps.md). Checks: `validateTraps()` in `scripts/validate-data.js`, `tests/traps.test.js`.

## PD-144: Each environment lists its traps by hand; the site deals one

**Decision (owner, 2026-12-30).** An environment offers exactly one trap, the best fit; when several fit equally well, one is dealt at random and stays until the page is reloaded. The link is an explicit list, `data/environment-traps.json` (environment id → one to three trap ids), not a score.

**Why not the ambience tags.** Tried on all 507 environments: they describe mood, while a trap depends on floors, walls, owners and who would have set it. The Endless Catacombs got only Healing Void, a chase got a Bear Trap, and Time Loop got nothing although Temporal Anomaly is made for it.

**No trap is an answer.** Where nothing honestly fits (storms, open water, chases, space battles, peaceful places) the list is `[]` and the environment shows no trap drawer (owner's choice over "always the nearest one"). At the first pass: 332 environments with a trap, 175 without.

**Tier.** A trap follows the environment's tier and shows none of its own, so tier does not filter. Four Tier 4 traps whose cost cannot scale (a soul, armor, weapons, a Fear die) are kept to Tier 3–4 environments.

**Shown** since PD-145. Where: `js/trap-match.js`, `validateEnvironmentTraps()` in `scripts/validate-data.js`, `tests/environment-traps.test.js`; rules for choosing: [docs/data-contracts/traps.md](data-contracts/traps.md).

## PD-145: The trap drawer, and how traps and environments stay linked

**Decision (owner, 2026-12-30).** The environment card gets a trap drawer: a tab with a bear trap on the card's left edge slides out the one trap dealt for this environment (PD-144). Settled with the owner on a mockup first.

1. **What it shows.** The drawer is titled with the trap's own name, as the card is with the place's (amended 2026-12-30, owner; the tab and the button still say "Trap"). Description, Difficulty, Stress, type (the book's sub-type, amended the same day), motives, trigger, tells, features and, folded, the ways to make it harder. That is the stat block's own order and stays (owner, 2026-12-30): features above motives and tells was tried for a day and undone, because a GM reads motives, trigger and tells first, even if the features then start below the fold at 1280×720. Not shown: the source and the trap's own tier.
2. **It follows the card's tier.** Difficulty, damage and DCs are re-read with the environment's own scaling and the same teal haze. A DC in a trap's text ("increase the Difficulty to 18") is its own Difficulty raised, so it keeps its distance from that number; under the environments' ceiling of 20 it would have equalled the plain trap at Tier 4.
   **Damage going up is gentler than an environment's (amended 2026-12-30, owner).** A trap goes off once, so the book prints it well above the tier's band; the environment rule multiplied that surplus (Cave-In 2d12+4 became 9d12+17 at Tier 4, average 75; an environment's median there is 23). Now a trap above its band gets the higher tier's usual damage plus the same surplus in points (5d12+5, average 37). Damage inside the band, any damage going down, and environments are unchanged. `retierTrapDamage()`.
3. **No item links in trap text.** "Spikes" there are not loot (`trap` in the `retier` object).
4. **No trap, no drawer.** An environment whose list is `[]` has neither tab nor button (owner's choice). There is no "another trap" button.
5. **Narrow screens.** Below 1280px there is no room beside the card: a bear-trap button in the action group opens the same content in a bottom sheet.
6. **The drawer stays open** from card to card until it is closed or the page is reloaded; nothing about it is stored except the one-time hint's flag (PD-128).
7. **The Ambience block is unchanged** — at the time. The mockup also had an Atmosphere drawer on the right; the owner approved it later the same day: PD-146.

**Keeping the link complete.** The list is hand-made, so a new trap or environment could silently stay unlinked. Both fail `validate-data` until a person decides: an environment needs its line, a trap must be in `reviewed_traps`, which means it was weighed against every environment. `scripts/trap-review-report.js` prints what to read for either side; `/add-trap` and `/add-environment` step 9b are the workflows. Automatic matching stays rejected (PD-144).

**Also fixed.** A language switch folded a card's open sections (story seeds, adversary blocks) again, because the late-filled Ambience list put the saved order out of step.

**The four high-tier traps follow the card's tier (amended 2026-12-30, owner).** Their cost does not scale, so restricting them to Tier 3–4 environments was not enough: a reader can lower a card's tier. Read at Tier 1–2, such a trap is replaced by another of the environment's list, and with none the drawer, tab and button are gone; at Tier 3–4 it is back, countdown counts included. A warning line inside the drawer was rejected: the Tier 1 numbers beside it would still say it fits the party.

Where: "Trap drawer" in `js/app.js` and `css/styles.css`, `js/trap-match.js`, `tests/trap-drawer.test.js`; contract: [docs/data-contracts/traps.md](data-contracts/traps.md).

## PD-146: The Ambience drawer, the trap drawer's mirror

**Decision (owner, 2026-12-30, after the mockup that PD-145 left out).** The Ambience block at the foot of the environment card is gone. The same recordings (PD-124: matching, channels, links only, new tab, no player, no embed) now stand in a drawer on the card's **right** edge, symmetrical to the trap drawer on the left.

1. **A ♫ tab** (the same 28×60px tab, mirrored: its rounded side faces outward) slides out a drawer of the trap drawer's size. It holds, top to bottom: the **best match** as a gold-washed card (label, title with the external-link icon, channel · length · kind), **Other matches** (the rest of the list, title and the same meta line, a hairline between rows), and a fixed foot with the **Random recording** button and its "Opened: …" note. "All matches (N)" and its disclosure are gone: the list is simply there. Random still never repeats the previous random pick while there is a choice.
2. **A card with no matching recording has no tab and no button** (as before: no block). The data is still fetched lazily with the first card, never at startup.
3. **Narrow screens (< 1280px)**: the ♫ button of the action group (it used to scroll to the block) opens the same content in a bottom sheet, the same sheet as the trap's (`openSideSheet()`, shared); content and foot move in and back, widening the window closes it.
4. **Open state** is remembered from card to card until closed or the page is reloaded, like the trap drawer; nothing about it is stored.
5. **Hints**: PD-128 item 5. Strings: «Откроет музыку и звуки, подобранные под это окружение.» / "Opens music and sounds picked for this environment."
   **Amended 2026-12-30 (design audit of both drawers):** the drawer is as tall as the window allows, up to 960px (at 600px none of 23 measured traps fitted); each drawer has a × in its title line besides its tab, which moves away from the pointer when it opens; the title line carries the tab's icon; from 641px the sheet is centred like the site's other dialogs, only a phone keeps it at the bottom edge; the foot always has one line, "Recordings open on YouTube" until Random replaces it with "Opened: …" (string `ambience_note`; `ambience_jump` is gone, the ♫ button is called Ambience like its tab).
6. Rail, tab, panel, sheet and hint are one family of classes (`.side-*`); the right one is `.side-rail--right`. The classes the trap drawer had on its own (`.trap-sheet*`, `.trap-hint*`) are now `.side-sheet*` / `.side-hint*`.
7. Removed with the block: `.detail-ambience`, the "All matches" `<details>` and everything for it (its focus and scroll handling, its place in the disclosure-marker and `interpolate-size` lists, `ambience_all`); a card's open `<details>` are now carried across a language switch by plain position (no exception for the Ambience list). Renamed strings: `ambience_random` is "Random recording" / «Случайная запись»; new: `ambience_others`, `ambience_hint`.

**Amended 2026-12-30 (QA pass, owner):**
- **Back closes the sheet first.** Both narrow-screen sheets (`openSideSheet()`) push a history entry with the same address and `history.state.sideSheet`; Back closes the sheet and leaves the card, and a sheet closed any other way removes its entry.
- **A card opened from the Darkheart page reads as that page does** (PD-100): at `envReadTier()`, with the Forest Difficulty (`DarkheartExpedition.sceneFd()`) as the card's Difficulty and in place of every check DC. The tier pills still work; the Forest Difficulty stays.
- **Recording titles** are the recording's name: no all-capitals shouting, running time or game-system tail («D&D/TTRPG Music»), even when the video's own title has them.

**Amended 2026-12-30 (a site user could not tell the drawer holds things to listen to):**
- The closed tabs carry a vertical word beside the icon: «Музыка» / "Music" and, for symmetry, «Ловушка» / "Trap".
- The drawer, sheet and ♫ button are called «Музыка и звуки» / "Music & sounds" (was «Атмосфера» / "Ambience", which reads as a description of the place).
- One line at the top of the content says these are for this scene and open on YouTube in a new tab. The foot's "Recordings open on YouTube" line is gone (`ambience_note` removed); the line is held empty for "Opened: …".
- The best match has a gold **Listen on YouTube** button; every other row leads with a ▶ instead of ending with the external-link icon. Still plain links: nothing plays on the site.

**Amended 2026-12-30 (second design audit):** the tabs lost their tooltips (the word on the tab says it); from 641px a sheet may be 760px tall, and on a window under 480px tall it takes the whole height, so the best match's button is in view; a roll result anywhere on the site is placed by its real size and opens above the die when there is no room below.

**Amended 2026-12-30 (owner): a running countdown covered "Random recording"** at every width up to about 1780px, phones included. The countdown keeps its corner, because it is what the GM keeps clicking; the drawer or sheet gives way: the drawer ends above it, a sheet moves aside or stands above it. Several countdowns line up in one row while it is open, so they take the height of one.

Where: "Trap drawer" / "Ambience links" in `js/app.js` (`mountAmbience`, `buildAmbienceDrawer`, `openSideSheet`, `maybeShowSideHints`) and `css/styles.css` ("ambience drawer"), `tests/ambience-drawer.test.js`.

## PD-147: Site-wide rules from the second design audit

**Decision (2026-12-30, defects found by the audit; no feature changed).**

1. **Tooltips are for hovering and for the keyboard.** A click or a tap never opens one, and pressing a trigger closes the one it had: it used to stay over whatever the button opened.
2. **The filtered catalogue status is short** ("191 of 507 · Clear" / «191 из 507 · Сброс», full name in `aria-label`), so the first filter never adds a row and pushes the cards down.
3. **The filter row is as wide as the cards under it** (641–1091px included), and its search field gives way to the ribbon instead of leaving a hole.
4. **Prep's section headers stick only from 1200px**, inside the panel's own scroll. On a page that scrolls as a whole they would hide under the site header.
5. **The resting gold ribbon is dimmed 4%, not 16%**: its label is dark, so the dim took contrast away (median about 3.6:1 → 4.4:1 on the cloth, plus a light glow round the letters).
6. **Journey's route tool says "Cancel" / «Отмена»**, and its messages over the map no longer collapse into a narrow column beside an open panel.
7. **The Darkheart page brings the roll back into view on a phone** after an undo, a retreat or a new expedition, and says when a rest stops at Forest Difficulty 15.
8. **Running countdowns never leave the window or cover the card's buttons** (2026-12-30). A column stops 100px below the top and a further tracker starts a new column to the left; on an upright phone three or more stand two in a row and scroll past four; on a phone held sideways they are one row along the bottom that scrolls. The newest is always in view. Beside an open drawer or sheet PD-146 applies. **A countdown outranks the closed music tab** (owner, 2026-12-30): the GM opens the music once per scene, presses Listen and closes it, but clicks the countdowns again and again. So on a laptop six or seven of them may cover the tab; lining them up along the bottom instead, over the card's text, was tried and reverted.
9. **A confirmation is a small card on a phone too** (`role="alertdialog"`: delete a list, delete a prep, add a shared session). Only surfaces to read or to pick from fill the screen.
10. **The player page's legend starts folded up to 900px**, not only on a phone: open, it covered the party the link was sent for. From 901px it is open as before (amends PD-065).
11. **The catalogue has one visible counter**, above the grid: "Environments: 507" / «Всего окружений: 507», "153 of 507 · Clear" with a filter. The line under the grid ("17 of 507 shown") contradicted it; only its button is visible now, the line is still read to screen readers.
12. **Escape folds a drawer before it closes the card**: countdown, then the drawers opened on this card (the last one first), then the card. A drawer that stayed open from an earlier card (PD-145, PD-146) goes with the card, unless the focus is inside it, so leafing through cards still takes one Escape.
13. **The footer is as wide as the page above it** at every width step of `.shell`.
14. **On the Darkheart page Tab follows the eye in one column**: the Expedition card is moved in the document below 901px, not only by CSS. The place's tags stand after "Why it fits:" / «Чем подходит:» (a sentence start did not join with every tag), and names in the English guidance wear “English” quotation marks.
15. **A feature's name is never used as a place in the GM Guidance** (2026-12-30): it is a rule and may be a whole phrase, so a line says "where “…” applies" / «там, где действует «…»», not "near “…”" / «у «…»».
16. **Prep's filters are 44px targets under a finger**: the item toolbar grows, the Tier pills keep their look and only their tap area grows. The Forest Difficulty stepper stays put at 25 on a phone too: the danger flag hangs above the caption at every width. The "Proposed" line keeps the text edge of the preview frame, where the same line stands once confirmed.

Where: `js/app.js` (tooltips, `renderGrid`, `setLang`), `js/ribbon-flow.js`, `js/darkheart-view.js` (`revealRoll`), `js/journey2-view.js` (`sideInset`), `css/styles.css`; `tests/design-audit.test.js`; checks in [docs/manual-qa.md](manual-qa.md).

## PD-148: The trap base follows *Traps: Rules 2.0*

**Decision (owner, 2027-01-02).** The 24 *Traps!* stat blocks are brought to the 2.0 edition of the PDF (the two *Ghosts!* traps are not in it and stay as they were). What changed in the book: traps lose Stress (they are put out of action by their own "Disarm" line), gain the Proximity trigger, and most numbers and many feature texts were rewritten (Bear Trap 1d10+4 → 2d10+4, Pit Trap, Blowdarts, Poisoned Food 3d20+10, Failsafe 3d12+6, Swinging Blades 3d10, Acid Laden Clothing now a Consequence Countdown, Riddle Guardian → **Test of the Ancients**, and so on). Bear Trap is now Damaging, Simple Alarm Weakening.

**Schema.** `stress` is optional (only the two *Ghosts!* traps keep it; the drawer hides it when absent), `disarm` is a new optional bilingual line shown after the tells, `proximity` is a new trigger kind. The trap `riddle-guardian` became `test-of-the-ancients` (an id is the slug of the English name), updated in `data/environment-traps.json`; the trap is still offered where it was. Typos of the PDF were fixed as for environments (Agililty, physcial, taked, conconction, Persistant, indestructable, necromatntic, embarassed, afffects, "on of the PCs", "woodes"); the Pit Trap upgrade names the feature it changes (Fall In).

**Scaling damage to another tier: unchanged, checked against the book.** The drawer reads a trap at the card's tier (PD-145). Checked against the 2.0 numbers, the surplus rule reproduces the book's own ladder: a tier 1 hit is 2d10, a tier 2 hit 3d10 (Swinging Blades, Dangerous Knowledge), and the Pit Trap's printed "Increased Damage" is 3d10; the rule takes 2d10 to 3d10 to 4d10 on its own (pinned in `tests/trap-drawer.test.js`). For going up, the book's own tool is each trap's "Increase the Difficulty" list, which the drawer already offers folded beneath the scaled numbers.

Where: `data/traps.json`, `data/environment-traps.json`, `scripts/validate-data.js` (`validateTraps()`), `js/app.js` (`trapBodyHtml()`), `tests/traps.test.js`, `tests/trap-drawer.test.js`; contract: [docs/data-contracts/traps.md](data-contracts/traps.md).

## PD-149 — Trap Keepers’ Guild traps (2027-01-02)

Three stat blocks from the *Trap Keepers’ Guild* PDF joined the base: Flooding Chamber (tier 2), Ice Guardian (tier 3), Premium Membership (tier 4). The PDF’s faction stat block, plots, “Meet the Makers” and inline trap options are not traps and were not imported. The traps keep the printed Stress and have no `disarm` (none is printed). None is in `HIGH_TIER_TRAPS`: Premium Membership’s base cost (gold, Hope/Stress, a Fear-spent consequence) is narrative and GM-controlled; only its upgrade takes a soul. Offered by: Flooding Chamber — Hero’s Tomb, Court-Tomb of the Last Lady; Premium Membership — Hag’s Hut, Fortune’s Faire, Sanctuary of the Story Tree, Upscale Casino; Ice Guardian — Frozen Chalice (the only ice-themed guarded place; a weak fit, owner may judge).
