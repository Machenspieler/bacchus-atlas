# Architecture map

Bacchus's Atlas is a build-free static site: plain HTML/CSS/JS, no framework,
no bundler for the runtime itself (only a copy-and-version pipeline for
deployment — see "Build and deployment flow" below). This document is a map
of ownership boundaries — where a concern lives — not a line-by-line account
of the largest file. Read the section for the area you're touching, then go
read the actual code; don't treat this as a substitute for it.

## Entry point and script load order

`index.html` is the only HTML page. It ships a static, generic loading shell
(`#toolbar`/`#grid-wrap`, no environment data — see "Rendering boundaries"
below and [.claude/rules/ui.md](../.claude/rules/ui.md)) and loads scripts in
a fixed dependency order, each also marked `data-cache-version="ui"` for the
build's asset-versioning pass:

```
js/safe-storage.js      — localStorage read/write boundary
js/motion-pref.js       — the device-wide "Static effects" preference (dhcodex_motion)
js/lang-detect.js       — the language before the first RU / EN choice: follows the browser, never stored (PD-130)
js/data-version.js      — versionedDataUrl() for data/*.json fetches
js/route-utils.js       — location.hash parsing/building
js/list-utils.js        — Lists name validation
js/search-index.js      — environment search index builder
js/catalog-progressive.js — catalogue "Show more" batching arithmetic (pure)
js/random-environment-utils.js — Random Environment card badge + pick (pure)
js/env-tier-utils.js — an environment's own tiers, tier label, per-tier difficulty (pure, PD-084)
js/prep-utils.js        — Prep pure selection/search/filter logic
js/prep-share-utils.js  — Prep share-link payload encode/decode (pure)
js/prep-reorder-utils.js — Prep manual ordering: id moves/inserts, insertion-slot geometry, autoscroll curve (pure)
js/prep-reorder-ui.js   — Prep drag-and-drop / Alt+Arrow controller (pointer events, insertion line, autoscroll)
js/potential-adversary-utils.js — Potential Adversaries parser + Prep recommendation matching (shared by env detail + Prep)
js/freshcutgrass-utils.js — FreshCutGrass encounter-URL encoder + supported-adversary gate (shared by env detail + Prep); loads after potential-adversary-utils.js, which it requires — the payload is pure ASCII (non-ASCII as JSON `\uXXXX` escapes) because FreshCutGrass decodes it as Latin-1; raw UTF-8 broke Will-O’-The-Wisps and Jack-O’-Lantern (2026-12-07)
js/battle-points.js     — Battle Points arithmetic (pure)
js/battle-points-ui.js  — Battle Points summary + popover in the Prep Adversaries header
js/soundboard-manifest.js — the fourteen bundled sound effects + stored-level normalization (pure)
js/soundboard-icons.js  — the soundboard's inline SVG icons (pure)
js/soundboard-engine.js — shared Web Audio engine (context injected, so testable)
js/soundboard-ui.js     — global soundboard panel + header trigger
js/journey2-geometry.js … js/journey2-view.js — the Journey map editor (see "Journey 2 map editor" below):
    geometry, model, store, biome-tint, projection, print, share, locate, shadow-marks, route,
    env-deal, encounter-roll, ruin-fx, shadowblight-fx, then the view
js/ribbon-flow.js       — header-ribbon / catalogue-filter-row layout helper (DOM only)
js/app.js               — everything else: state, rendering, event wiring
```

`css/styles.css` (site-wide, design tokens) and `css/journey2.css` (scoped to the Journey editor and player page) are both linked from `index.html`.
Fonts come from Google Fonts; everything else is local. The Google Fonts stylesheet is a `rel="preload" as="style"` that turns itself into a stylesheet on load (plus a `<noscript>` copy), so a slow or stalled fonts host never blocks the first paint or app start — the page renders with the fallback stacks in `css/styles.css` and swaps when the fonts arrive (`display=swap`).

```

Everything above `js/app.js` is a dependency-free module exposing a global
(`SafeStorage`, `MotionPref`, `RouteUtils`, `ListUtils`, `SearchIndex`, `CatalogProgressive`, `RandomEnvironmentUtils`, `PrepUtils`, `PrepShareUtils`, `PrepReorderUtils`, `PotentialAdversaryUtils`, `FreshCutGrassUtils`, `BattlePoints`, `SoundboardManifest`, `SoundboardIcons`, `SoundboardEngine`, and the `Journey2*` modules)
that also works under plain Node `require()` — that's what makes each one
directly unit-testable in `tests/*.test.js` without a DOM or bundler.
The DOM-bound files — `js/soundboard-ui.js`, `js/battle-points-ui.js`, `js/prep-reorder-ui.js`, `js/journey2-view.js`, `js/ribbon-flow.js` and `js/app.js` — are exercised in the browser (and, for the Journey view and the others, partly through source-guard tests); their logic lives in the pure modules beside them.

## Catalog toolbar row

`#toolbar` and `#result-count` are siblings inside `.catalog-bar` (itself inside
`.catalog-bar-wrap`, the container-query target). `#toolbar` is
`display: contents`, so the filter `.toolbar` and the status
(`Showing X of Y`, or `X of Y · Clear` while filtered) are grid items. From 901px up the grid is
`1fr auto 1fr`: the controls sit in the middle column, centred on the content
area regardless of the status, which sits right-aligned in the third column.
When the wrap is narrower than 1440px (942px controls plus a ~234px status
column each side) the grid collapses to one column and only the status drops
below, still right-aligned; under 980px the controls may wrap as a group.
Controls are never shrunk. At 900px and below each takes its own flex row.

## Application startup (`init()` in `js/app.js`)

`init()` starts the i18n fetch and the application-data fetches together —
there is no i18n-first waterfall. `beginInitialLoading()` marks
`#main`/`#toolbar`/`#grid-wrap` `aria-busy` immediately; once i18n resolves,
`localizeInitialLoading()` updates only the `#result-count` status text
(never `#toolbar`/`#grid-wrap` themselves); `finishInitialLoading()` (on
success) or `failInitialLoading()` (on data-load or fatal i18n failure)
clears the busy state. The static skeleton markup in `index.html` disappears
only as a side effect of `renderToolbar()`/`renderGrid()`/`renderLoadError()`/
`renderFatalError()` unconditionally replacing `#toolbar`/`#grid-wrap`'s
contents on the first real render — nothing re-injects an equivalent
skeleton afterward.

**Route-specific shell.** `index.html` still holds one static shell, but it
carries two skeleton layouts: the catalog card grid (default) and a
`.sk-j2` editor-shaped one (side panel, map). A synchronous
inline script in `<head>` sets `html[data-boot-route="journey2"]` from
`location.hash` before first paint, and `css/journey2.css` swaps which one is
visible (and applies the route's chrome, so nothing jumps on mount). The
script only sets that attribute — routing stays in `js/route-utils.js`. A new
route that wants its own skeleton follows the same pattern; `js/app.js` still
never builds skeleton markup. `finishInitialLoading()` removes the attribute once
the first render is done — a boot-only flag left on `<html>` would keep
overriding `#grid-wrap` (e.g. `display:block`) after navigating off the route.

## State ownership (`state` object, top of `js/app.js`)

One module-level `state` object holds everything: `lang`, the loaded
catalogs (`builtinEnvs`, `regions`, `itemCatalog`, `adversaryCatalog`,
`prepCatalog`), the search index (`environmentSearchIndex`, a
`Map<envId, record>` built once — see below), every persisted slice loaded
through `SafeStorage` at construction time (`lists`, `envLists`, `prep`, and the
language), the loaded Journey generator tables (`state.journey`, from
`data/journey.json`, never persisted), transient UI-only state that is
deliberately never persisted (`filtersOpen`, `prepUI`), and the current parsed
route (`state.route`, from `readCurrentRoute()`).

There is no separate "store" abstraction or reducer — functions read and
mutate `state` directly, then call `render()` or a narrower `refresh*()`.

## Routing

`js/route-utils.js` (`RouteUtils`) is the one place `location.hash` is
decoded or built — see [.claude/rules/browser-state.md](../.claude/rules/browser-state.md)
for the safety contract. `js/app.js` reads the current route only through
`readCurrentRoute()`, which repairs a malformed hash via
`repairHash()`/`history.replaceState()` before returning a safe fallback.
An environment overlay (`/env/<id>`) is a suffix on whichever base route is
behind it (catalog, Lists overview, a single list, Journey, Prep),
not a route of its own — `applyDetailRoute()` opens/closes the overlay
without touching the base route's own state.

The catalogue route also carries its filters (PD-068): `#/?tier=1&biome=forest`
(`route.query`, parsed/built only by `RouteUtils.parseCatalogQuery()` /
`buildCatalogQuery()`). `renderGrid()` calls `syncFiltersToUrl()`, which
rewrites the address with `replaceState()` when `state.filters` changed;
`adoptRouteFilters()` takes a query that arrives with the address (initial
load, `hashchange`) into `state.catalogFilters`, and `sameBase()` compares the query
so a different filter address re-renders instead of being read as "only the
card changed". A single list view (`#/lists/<id>`) has its own transient set,
`state.listFilters`, emptied each time a list is entered (the `hashchange`
handler) so it opens with every member, never written to the address
(BUG-LST-105); `state.filters` is a getter/setter onto whichever set the
current route shows, so the catalogue's filters neither apply to a list nor
change behind it.

## Rendering boundaries

`render()` dispatches on `state.route.name` to one of the page renderers —
`renderGrid()`/`renderToolbar()` (catalog), `renderListsHome()`,
`renderJourneyPage()`, `renderPrepPage()` — each of which owns a
top-level DOM region (`#toolbar`, `#grid-wrap`, `#footer`) and replaces its
contents wholesale on a full render. `renderHeader()` owns the persistent
`#header`/`#prep-chrome` chrome shared by every route.

Two pages avoid a full rerender per interaction instead of replacing
themselves wholesale each time:

- **Prep** (`renderPrepPage()` builds the page once per route
  entry/language switch/catalog retry; a checkbox toggle, remove, or search
  edit afterward goes through a targeted `refresh*()` —
  `refreshCentralEnvironments()`, `refreshCentralAdversaries()`,
  `refreshCentralItems()`, `refreshEnvPicker()`, `refreshAdvPicker()`,
  `refreshItemGrid()` — that replaces only the list/count it affects, so
  search text, scroll position, and focus survive a selection change).
  Click/change/error listeners are delegated once per `#grid-wrap` lifetime
  (`bindPrepDelegation()`); the pure selection/search logic behind
  every one of these lives in `js/prep-utils.js`
  (`toggleId`/`removeId`/`toggleEnvironment`/`removeEnvironment` — see
  [docs/product-decisions.md](product-decisions.md) PD-001/PD-002 for what
  this logic deliberately does not do). Prep supports multiple
  independent saved preps (see "Prep multi-prep model" below);
  switching, creating, duplicating, or deleting one goes through a full
  `renderPrepPage()`, never a targeted `refresh*()`, since the active
  prep itself changed rather than one of its fields.
- **Lists rename** goes through `bindListRename()`/`commitListRename()`,
  resolved via the pure `ListUtils.resolveListRename()` — see
  [.claude/rules/browser-state.md](../.claude/rules/browser-state.md).

An open environment/item detail overlay is layered on top of whichever page
is behind it (`syncDetail()`/`applyDetailRoute()`), rendered against a
blurred backdrop of the environment's own art when one exists
(`syncEnvBackdrop()`).

## Prep multi-prep model

> **Compatibility artifacts.** This feature was once called "Session Prep".
> The `dhcodex_session_prep` storage key
> and the persisted `activeSessionId` / `sessions` field names are kept
> deliberately: renaming them would need a data migration for no user-visible
> value, and a mistake would lose saved preps. All code and UI say "prep";
> only these persisted names and the legacy `#/session-prep` route (which
> `RouteUtils.parseRouteHash()` resolves to `#/prep` and repairs in place)
> remain. Do not "clean them up" without a real migration.

`state.prep` (persisted as `dhcodex_session_prep`) is a *store*, not a
single preparation: `{ schemaVersion: 2, activeSessionId, sessions: [...] }`,
each prep carrying its own `id`/`title`/`notes`/`createdAt`/`updatedAt`/
`environmentIds`/`adversaryIds`/`itemIds`. `activePrep()`
(`PrepUtils.getActivePrep()`) is the one source of truth the whole
page renders from — there is no separate `selectedEnvironmentIds`-style
global to keep in sync with it.

- **Same-prep edits** (a picker toggle, a remove, a title keystroke) go
  through `updatePrep()`, which mutates only the active
  prep's own fields and stamps `updatedAt` — unchanged by multi-prep
  support.
- **Prep lifecycle** (which preps exist, which one is active) is
  centralized in a small set of `js/app.js` functions, each persisting once:
  `createPrep()`, `switchPrep(id)`,
  `duplicatePrep(id)`, `deletePrep(id)` — backed
  by pure store-shape helpers in `js/prep-utils.js`:
  `addPrep()`, `setActivePrep()`, `removePrep()`. `removePrep()`
  itself may return zero preps (deleting the last one); guaranteeing at
  least one prep always exists again is `deletePrep()`'s
  job, not that helper's. Renaming reuses the existing title field/
  `updatePrep()`; on blur, an empty/whitespace-only title
  resolves to the localized default (`PrepUtils.resolvePrepTitle()`)
  rather than being stored empty.
- **Prep order** is creation order — `addPrep()` always appends and
  never reorders `preps` on an edit, so a prep's position in the
  switcher never jumps around from autosaving.
- **Migration**: a stored v1 (single legacy preparation, `primaryEnvironmentId`
  + quantity-bearing `adversaries`/`items`) or a malformed store is sanitized/
  upgraded to v2 by `SafeStorage.validators.prep`
  (`sanitizePrep()`/`migratePrepV1ToV2()` in
  `js/safe-storage.js`) — see [.claude/rules/browser-state.md](../.claude/rules/browser-state.md).
  This runs on every load (idempotent: a store already at v2 with nothing to
  fix is returned unchanged) and repairs an `activeSessionId` that doesn't
  match any surviving prep by pointing it at the first one.
- **Ids the catalogue no longer has** (BUG-PRP-569): once the catalogues have
  loaded (startup, and again after a Prep catalogue retry),
  `pruneStalePrepSelections()` drops every environment / adversary / item id of
  every saved session that the loaded catalogue no longer has, through the pure
  `PrepUtils.pruneMissingSelections()`, and writes the cleaned store back through
  SafeStorage — silently (no toast, `updatedAt` untouched). Such an id is never
  rendered, so it no longer fills a slot of the three-environment cap. The rest
  keep their manual order (PD-012). A kind whose catalogue did not load (or came
  back empty) is never pruned, so a failed load cannot wipe a selection. The
  `SafeStorage.validators.prep` validator itself stays catalogue-free: it runs
  before the data is fetched.
- **Prep Bar** (`prepBarHtml()`/`bindPrepBar()`, first child of
  `.prep-wrap`): one compact bar replacing the old switcher row + title
  field. The active prep's name appears exactly once, as a title-styled
  button that opens the prep menu (a `role="menu"` of `menuitemradio`
  rows, the current one checked; it holds no create or manage actions).
  The actions menu's "Rename" calls `beginPrepRename()`
  (inline input, same line box as the title, Enter/blur commit, Escape
  cancel); New/Duplicate also start it so the GM can name the fresh prep.
  "+ New session" is the only always-visible collection action (the sessions menu also ends with a "+ New session" shortcut, `data-sp-new`); Duplicate and Delete
  live only in the actions (⋯) menu, Delete behind
  `openPrepDeleteConfirm()` (an `alertdialog` built on
  `registerOverlay()`, Cancel focused first) and disabled — with a hint —
  while only one prep exists. The bar is presentation only: every action
  calls the lifecycle functions above, then `updateSaveStatusDisplay()` and,
  where the active prep changed, a full `renderPrepPage()`.
  Rename validation is the pure `PrepUtils.resolvePrepRename()`
  (an empty name is rejected and the previous name restored, never replaced
  by the placeholder). Both menus share `bindPrepMenu()` (one open at a
  time, outside click/Escape/Tab close, arrow/Home/End navigation, focus
  returned to the trigger, viewport clamping via `positionPrepMenu()`).
  The bar is a popover (PD-047): closed by default, laid over the top of the
  workspace (`position: absolute` in `.prep-wrap`, solid surface, under the
  header's z-index) while `data-sp-header-mode="expanded"`; it never pushes
  the columns.
- **Session control** (header chrome): one `<button>` in `.header-inner`
  between the brand and `.header-actions` — "Session · <active prep title>",
  a save-status icon, a chevron — opens and closes that popover
  (`initPrepChrome()` / `prepChromeSetMode()` / `paintSessionControl()`). It
  is repainted from `activePrep()` and `state.prepUI`, never caching a title
  or save state. The open state is transient: it always starts closed, is not
  persisted, and closes on Escape, on a press outside the bar and the pill, and
  when the route is left. A `dhcodex_session_prep_hint_seen` flag gates the
  one-time hint shown on the first visit. Its `saving` icon is the real
  pending state of a debounced Session Notes write (`prepNotesDirty`).
- **Save status** is the second line inside the session selector button
  (`#prep-save-status`, aria-hidden — the header control's live region
  announces it) and reflects only real outcomes (`prepSaveStatusView()`, built
  on `PrepUtils.sessionSaveKind()`): `ready` (before the first write this
  visit), `saving` (only a pending debounced notes write), `ok` ("Local ·
  HH:MM"), `error` ("Save failed"). SafeStorage writes are synchronous, so
  nothing but the notes debounce can ever be observed as "Saving…".

### Session Notes (`prep.notes`)

A plain-text GM scratchpad per prep, in the Prep Bar's centre zone
(`.prep-bar` is a three-column grid: session selector (title + save status) · notes · New session + actions;
the notes column is `minmax(0, 1fr)` so it flexes without pushing the actions
out). It lives only inside the Prep Bar, so collapsing the header hides it
with the rest of the bar and nothing note-related exists in the collapsed
state (no preview, badge or indicator).

- **Shape:** `notes: string`, default `""` (`PrepUtils.createDefaultPrep()`).
  `sanitizePrepCommon()` in `js/safe-storage.js` hydrates a missing value to
  `""` *silently* (the legacy shape, not a recovery event) and a present
  non-string value to `""` as a reported change. The text is never trimmed.
  No schema-version bump: the field is additive and old stores load as-is.
- **Edits** go through the pure, id-targeted `PrepUtils.setPrepNotes(store,
  prepId, value)` (returns the same store when nothing changes). `setPrepNotes()`
  in `js/app.js` applies it to `state.prep` immediately, but the localStorage
  write is debounced (`PREP_NOTES_SAVE_DELAY_MS`) because `SafeStorage` writes
  the whole store. `flushPrepNotesSave()` is the one drain: timer, textarea
  blur, the start of `createPrep()`/`switchPrep()`/`duplicatePrep()`/
  `deletePrep()`, `prepChromeSetMode()` (collapse), `destroyPrepChrome()`,
  `renderPrepPage()`, and `pagehide`/`beforeunload`/`visibilitychange`.
  It reports through the existing save-status line — there is no notes
  indicator.
- **Duplicate** copies notes (`Object.assign({}, source, …)`); New starts
  empty; rename and delete never touch another prep's notes.
- **The textarea's value is assigned via `.value`** in `bindPrepBar()`, not
  written into the markup (an HTML parser drops a textarea's leading newline).
- **Keyboard:** only `input`/`blur` are bound. The page has no global
  hotkeys, so nothing needs `stopPropagation()`; Escape does not clear notes.
- Structural coverage: `tests/prep-notes.test.js`; data behaviour in
  `tests/prep-utils.test.js` and `tests/storage.test.js`.

## My Lists adaptive covers (PD-085)

`listCoverHtml(list)` in `js/app.js` builds the 90px cover of every list card from the list's *current* members: `envsInList()` → `{id, artBiome}` (the app's own `artBiome()`) → `ListCoverUtils.coverForEnvironments()` → up to three tiles, or the neutral panel (`.is-neutral`, `.is-empty` for a list with no members). Nothing is stored; per-environment resolutions are memoised in `coverResolutionCache`.

- `js/list-cover-art.js` — the registry (pure data): `IMAGES` (id → AVIF ladder, WebP fallback, per-layout `object-position`), `UNIQUE_ENV_IDS`, `ARCHETYPES` (variants per archetype), `ARCHETYPE_FIT` (environment → archetype + `strong`/`acceptable`), `BIOME_IMAGES`, `EXPLICIT_ONLY_BIOMES`, `ENV_IMAGE_OVERRIDES`. New artwork is an edit here plus `scripts/generate-list-covers.js`.
- Library state (PD-088): all 28 taxonomy archetypes have a picture (`ARCHETYPES`) and 117 environments are mapped in `ARCHETYPE_FIT`; masters are pinned by SHA-256 in `tests/list-cover-art.test.js`.
- `js/list-cover-utils.js` — `resolveEnvironmentArt`, `selectCoverImages`, `composeCover`, `coverForEnvironments`; pure, no randomness. Adaptive 3-or-2 (PD-092): `composeCover` runs on the best three after ranking and family dedup and keeps a triptych only if every picture `readsAtThird` and at most one is `busy` (`PANEL_REVIEWS` in the registry, one record per `IMAGES` id; a missing review keeps three); else it drops the worst-suited one, ties to the lowest rank, and the ordinary two-tile cover renders. Loaded after `list-utils.js`, before `app.js`.
- Files: `img/list-covers/<biome|archetype>-<name>-{320,640,960}.avif` + `-640.webp`, cut by `scripts/generate-list-covers.js` from `img/biome-artwork-source/` and `img/cover-archetypes-source/` (both excluded from `dist/`). Unique paintings keep `img/env/thumb/`.
- A tile whose file fails to load is removed by a capture-phase `error` listener (`bindCoverFallback`); with none left the cover turns neutral — never a broken-image icon.
- Tests: `tests/list-cover-art.test.js` (registry integrity, paths, build exclusion, `ENV_ART` sync), `tests/list-cover-utils.test.js` (resolution and selection on the real catalogue). Visual QA: `node scripts/shoot-list-covers.js`.
- Research (no production change): the Cover Composition Lab V2 (`lab/cover-composition/`, dev-only) compares how the selected pictures are arranged; findings and recommendation in [docs/research/my-lists-cover-composition-lab-v2.md](research/my-lists-cover-composition-lab-v2.md). Composition stays the production 1/2/3 equal panels until a product decision.

## Catalog strips (PD-089)

`cardHtml()` calls `catalogArtHtml(env)`, which asks `CatalogArt.resolveCatalogArt(env)` (`js/catalog-art.js`, pure, id-only, no language) what the 95px strip shows: `unique` (the environment's own painting), `override` (the harbour, i.e. the existing settlement biome strip), `thematic` (an approved archetype picture) or `biome` — in which case the original `biomeArtHtml()` runs, unchanged. Both gates are explicit: the environment must be mapped in `ARCHETYPE_FIT` (`js/list-cover-art.js`), and the picture's entry in `CatalogArt.PICTURES` must say it reads in a strip (`use: 'all' | 'strong' | 'none'`; `strong` needs a `strong` fit; no entry = never used). `ENV_KEEP_BIOME` is the per-environment escape hatch (empty today).

- Files: `img/catalog-art/<archetype-name|env-id>-{100,200,250,300}.avif` + `-200.webp`, a 1:3 window of the master (full height, left edge at `x`% of the travel) cut by `scripts/generate-catalog-art.js` from the same masters as `img/list-covers/` (archetypes) and `img/env/<id>.jpg` (paintings). Only pictures in use are cut; the script deletes stale files. The ladder and `ART_SIZES` match the biome strips, so `.card-art` CSS, lazy loading and card geometry are shared.
- Independent of My Lists crops (`js/list-cover-art.js` `pos`) and of Prep thumbnails (`prepEnvThumbAttrs`, `biomeThumbAttrs`), which never read `CatalogArt`.
- Tests: `tests/catalog-art.test.js` (resolution gates, no dead assets, 1:3 dimensions and no upscaling, reproducible encode, isolation of other pages). Visual and delivery QA: `node scripts/shoot-catalog-art.js` (baseline = `js/catalog-art.js` stubbed to "always biome", so the comparison is the same code on the same data).

## Session Prep thumbnails (PD-091)

`prepEnvThumbAttrs(env)` in `js/app.js` asks `PrepArt.resolvePrepArt(env)` (`js/prep-art.js`, pure, id-only) for `unique` (own painting), `thematic` (an approved archetype picture) or `biome` (the unchanged `biomeThumbAttrs(artBiome(env))`). Gates: the environment must be mapped in `ARCHETYPE_FIT`, and `PrepArt.PICTURES[id].use` (`all | strong | rejected | deferred`; `strong` needs a `strong` fit; no entry = never) must say the picture reads at 48 px. `ENV_KEEP_BIOME` is the per-environment escape hatch (empty). The picker row (`prepEnvThumbHtml`) and the selected card (`centralEnvCardHtml`) both call it, so they never disagree.

- Files: `img/prep-art/<archetype-name|env-id>-thumb-{48,96,144}.webp`, a square window of the master (full height; `zoom`/`y` only where listed) cut by `scripts/generate-prep-art.js` from the same masters as `img/list-covers/` and `img/env/<id>.jpg`; same ladder, `srcset` and CSS as `img/biomes/*-thumb-*.webp`. Only pictures in use are cut; stale files are deleted.
- Never reads `ENV_IMAGE_OVERRIDES` / `SEMANTIC_OVERRIDES`; Catalog, My Lists and Journey never read `PrepArt`.
- A thematic file that fails to load is swapped for the biome tile by a capture-phase `error` listener (`PREP_ART_FAILED`, `data-prep-art`); the central column's own handler skips that one failure (`data-prep-fell`).
- Tests: `tests/prep-art.test.js`. Visual and delivery QA: `node scripts/shoot-prep-art.js [matrix|app|extras|all]` (baseline = `js/prep-art.js` stubbed to "always biome").

## Curated semantic artwork overrides (PD-090)

A hand-approved crop of an archetype master can stand for one environment in one context. The table is `SEMANTIC_OVERRIDES` in `js/list-cover-art.js` (`envId → { crop, contexts: ['catalog'|'lists'] }`), the pictures are `crop:*` entries (`kind: 'crop'`, `parent: 'archetype:<name>'`, framing per layout) plus `CROP_CATALOG_WINDOWS` (the 1:3 Catalog windows); nothing else about artwork is generalized.

- Resolution: the environment's own painting → `ENV_IMAGE_OVERRIDES` → the crop **for this context** → `ARCHETYPE_FIT` → biome → neutral. Both resolvers (`resolveEnvironmentArt`, `resolveCatalogArt`) skip a crop whose picture is missing, so a bad row falls through to the previous artwork. `ARCHETYPE_FIT` is never edited for a crop.
- My Lists dedupe: `selectCoverImages` groups by parent artwork; a crop and its parent's whole picture (or a second crop of it) are one candidate, shown as the member most environments resolved to (crop on a tie). A crop scores as `archetype:strong`.
- Files: `img/catalog-art/crop-<name>-{100,200[,250]}.avif` + `-200.webp`, `img/list-covers/crop-<name>-{320,<native or 640>}.avif` + a WebP, cut from the PNG masters by `scripts/generate-semantic-crops.js` (never from a derivative; widths stop at the window's pixels).
- Runtime: `ART_RUNTIME` in `js/app.js` is a private copy of the registry; `bindCropFallback` (registered before `bindCoverFallback`) withdraws a crop whose file fails and redraws the Catalog card or list cover with what it wore before.
- Session Prep and Journey never read any of it. Tests: `tests/semantic-overrides.test.js`; evidence: [docs/research/curated-semantic-artwork-overrides.md](research/curated-semantic-artwork-overrides.md).

## Prep manual ordering (drag-and-drop)

The three stored arrays — `prep.environmentIds`, `prep.adversaryIds`,
`prep.itemIds` — **are** the display order of the central Prep panel. The
central lists (`centralEnvListHtml()`, `centralAdvListHtml()`,
`centralItemListHtml()`) map them straight to cards and never sort; the
catalog pickers keep their own Tier/name/roll sort. There is no second
"order" field anywhere, so everything that reads a prep sees the same order:
autosave and reload, switching and duplicating sessions, the shared-link
payload (`PrepShareUtils` already preserved array order), Copy session
summary (`prepSummaryText()`) and the FreshCutGrass export
(`freshCutGrassUrlForPrep()`). A checkbox selection still appends; the
recommended-adversaries bulk add still appends.

- **Pure geometry** — `js/prep-reorder-utils.js`. For N cards there are N+1
  *insertion slots* (before card 1 … after card N). `resolveSlot()` picks the
  row by the pointer's vertical distance, then the slot by horizontal
  distance to that row's anchors (left edge, gaps, right edge); a
  single-column grid uses the card's vertical half instead. The slot after
  the last card of a row and the slot before the first card of the next row
  are the *same* index, so crossing a row boundary never flips between two
  answers. Rows and column count come from the *rendered* rects and the grid's
  computed `grid-template-columns`, so 3/2/1-column layouts and a partial
  last row need no special casing. `slotGeometry()` places the line: vertical
  between two cards of a row, horizontal at a row boundary, below a full last
  row, and for every slot of a one-column grid.
- **Controller** — `js/prep-reorder-ui.js`, wired once by `initPrepReorder()`
  in `js/app.js`, which supplies hooks (`getIds`, `canAdd`, `nameOf`,
  `commit`, `announce`, `text`). It uses **pointer events, not native
  HTML5 drag-and-drop**: a press only becomes a drag after 6px of travel (so
  a wobbly trackpad click is still a click), links/images in a card are
  opted out of native drag on pointerdown (otherwise the browser cancels the
  pointer stream), Esc/blur/pointercancel cancel deterministically, and only
  `mouse`/`pen` pointers ever start one (touch never gets a long-press drag).
  The click that follows a finished or cancelled drag is swallowed.
- **Two drags:** a selected card inside `.prep-central` (reorder, same
  section only) and an unselected catalog row/tile (add at the slot under the
  pointer). Catalog entries that are selected, or environments while 3/3, are
  not sources. Nothing about the prep changes during the drag — only
  temporary UI: `.is-drag-source`, the ghost name chip, one absolutely
  positioned `.prep-drop-line` inside the list, `.is-drop-target` on the
  matching section (adds only), and — for an empty section — its "nothing
  selected" paragraph turned into the drop target in place (no `+` grid cell,
  no layout shift). The drop calls `commitPrepOrder()` → `updatePrep()` →
  the existing `refreshCentral*()`.
- **Autoscroll** is time-based (px/s, ramping inside a 56px zone) and runs on
  `.prep-central` when it is the scroll container (≥1200px) or on the
  document otherwise; it stops on release, cancel, leaving the zone and at
  the scroll bounds.
- **Keyboard:** on a card's main control (`.prep-sel-main`, tab stop), Alt+↑/↓
  moves one position in the *linear* order, Alt+Shift+↑/↓ jumps to the
  start/end. Focus is restored to the same card and a polite live region
  (`#prep-reorder-live`) announces the new position. There is no menu, no
  reset-order, no undo and no drag-to-delete (PD-012).
- **Capability gate:** the grab cursor on selected cards (the whole card is
  the drag source; there is no grip or handle) and the catalog `grab` cursors live in `@media (any-hover: hover) and
  (any-pointer: fine)`.

## Battle Points

A Battle Points summary lives in the Prep "Adversaries" section header (see
[PD-007](product-decisions.md)): `Characters [−] 4 [+]` and a `BP spent / available`
button that opens a breakdown popover.

- **Arithmetic** is the pure `js/battle-points.js` (`BattlePoints.calculate()`,
  `formatBP()`, `parsePcsInput()`), unit-tested in `tests/battle-points.test.js`.
  Adversaries are counted by the canonical `adv.type` id, never a translated
  label. Prep has no quantity (PD-002), so every selected adversary counts once.
- **DOM layer** is `js/battle-points-ui.js` (`BattlePointsUI`). `js/app.js` only
  calls `slotHtml()` (via `centralHeadHtml()`'s `midHtml`), `mount()` at the end of
  `renderPrepPage()`, and `refresh()` from `refreshCentralAdversaries()`.
- **Rendering**: controls are rendered once and patched in place (`update()`), so
  focus is never lost mid-click or mid-typing. The popover is `position: fixed`,
  clamped to the viewport, so opening it never shifts layout. Every changing figure
  sits in a fixed-width box so the right-aligned summary never resizes.
- **Persistence**: only the character count, in its own raw key
  `LS_KEYS.battlePointsPcs` (`dhcodex_battle_points_pcs`), written with `persistRaw()`
  and read once per page load with `SafeStorage.readRawFlag()` (anything that is not
  an integer 1-20 reads as the default 4). Encounter style and the two manual-adjustment
  checkboxes are per-session view state. Nothing is written to the saved Prep (no schema
  change) and nothing reaches the FreshCutGrass export.
- **Advisory only**: over budget shows an amber tint and dotted underline — it never
  blocks, disables, or confirms anything.

## Filter row and the current ribbon

On `#/` and `#/lists/<id>`, at 901px and wider, `.toolbar` and `.toolbar-filters` are `display: contents`, so the search field, the tier / type / biome / source fields and `#result-count` are flat, wrapping items of `.catalog-bar` in reading order. The current page's ribbon hangs about 28px into the first row, so `js/ribbon-flow.js` (`RibbonFlow.update()`, a DOM-only layout helper, no state, no storage) measures the `.ribbon.on` rect and gives any first-row item that would sit under it a `margin-left` that starts it just past the ribbon (margins converted by the bar's `zoom: 0.9`); an item that then no longer fits wraps to the next row, which the ribbon doesn't reach, and its margin is dropped. Order never changes. Re-run on resize, hashchange, load, header render, status-text change (`renderGrid()`), ribbon `animationend` and item resize. From 641 to 900px the same applies to the search field, the Filters toggle and the status (`.toolbar` is `display: contents`; the revealed filter groups stay one full-width row): the search field, which grows to fill the row, is capped at the ribbon (`max-width`) when at least 140px remain, otherwise it steps past it like the others. The ribbon is spaced from its neighbours by the bar's own column gap, like any two filters. At 640px and below the ribbons are short and the row already starts below them, so nothing is done.

## Environment search index

`js/search-index.js` (`SearchIndex`) is the site's one search core (PD-127)
and the catalogue's environment index on top of it. The core —
`normalizeText()`, `joinField()`, `prepareQuery()`, `scoreRecord()`,
`rankByScore()` — is used by every search box: the catalogue (and a list
view, which shares it) and Prep's three pickers (`js/prep-utils.js`, which
loads after it). Its rules, the same everywhere:

- **Normalization**, index and query alike: Unicode NFKC (a decomposed ё or
  й is the typed letter), lower case, ё→е, every apostrophe form dropped
  inside a word (dragon’s = dragons), every other run of punctuation,
  separators or whitespace one space. Parts of a field are joined by a line
  break.
- **Words, ANDed, in any order.** Each query word must start a word of the
  text: WORD when the rest of that word is empty or a listed inflection
  (Russian endings, optionally after н / ск / ов / ев; English s, es, ed,
  ing…), else PREFIX; a query word of four letters or more (`MIN_INFIX`) may
  also sit inside a word, INFIX («волк» → «лютоволк»). A one-word query with
  an ending is also searched by its stem (`stemFor()`); a page may pass alias
  groups (the catalogue's `SEARCH_ALIASES`, single-word queries only).
- **Score:** a page's table `{ field: [word, alias, prefix, infix] }` gives
  the points (a 0 turns that fit off in that field); each query word takes
  its best field-and-fit points, the record their mean, plus bonuses under 1
  (repeated whole-word hits, the words together as a phrase). 0 = no match.
  `rankByScore()` is a stable descending sort, so the page's own order
  breaks ties.

The catalogue's index is a `Map<environmentId, { name, secondary, body,
adversaries }>` built once, in `setEnvironmentCatalog()`, right after
`environments.json` loads — never rebuilt on language switch or filter
change, and never stored as a hidden property on the environment records
themselves: `name`; `secondary` = impulses and feature names; `body` =
feature descriptions and prompts, rawText, lore; `adversaries` =
potential_adversaries (points `SearchIndex.POINTS`; aliases never reach the
roster). Type, biomes, source and story seeds are not searchable text.
`sortedFilteredEnvs()` calls `SearchIndex.prepareSearchQuery()` once per
filtering pass, keeps the environments that pass `envMatchesFilters()` (the
facet filters only), and asks `SearchIndex.score()` once per environment;
with a query the grid is ordered by score, ties by tier then displayed name,
and with none by tier then name. Neither function may rebuild text haystacks
or traverse `env.features` itself. The search field clears on Escape when it
has text (an empty field lets Escape through).

Typos (PD-131) are read by the same core. `SearchIndex.vocabularyFor(index)`
builds each index's vocabulary on first use — every distinct word, the text
it is scanned as, and every word of four letters on plus its ending stem
grouped by first letter — and caches it on the index (a WeakMap, rebuilt only
when the index's size changes). `prepareQuery(raw, aliases, vocabulary)` asks
`correctionsFor()` about each query word: a word of five letters or more that
the vocabulary does not hold (as a word, a word start, or inside a word from
four letters) gets the nearest forms within one edit (two from nine letters;
`editDistance()` counts adjacent swaps as one; first letter fixed), the most
frequent five, and its stem becomes the ending stem only. `scoreRecord()`
scores a correction at the field's prefix points (or an optional fifth
column), less 0.01 per rank. The callers only pass their index:
`prepareSearchQuery(search, state.environmentSearchIndex)` and Prep's
`prepareToolbarQuery(query, index)` inside `js/prep-utils.js`.

Wrong keyboard layout (PD-132) runs first, in the same `prepareQuery()` and
only with a vocabulary: `fixLayout()` splits the raw query on spaces and, for
each token the vocabulary does not know, takes `switchLayout(token)` (the
ЙЦУКЕН ↔ QWERTY key map, punctuation keys included, applied before
normalization) when every resulting word passes `isFirmWord()` — a whole word
or form, or from four letters a word start — or when only that layout has a
typo correction. `prepared.normalized` is the switched text, so aliases and
the phrase bonus read it too.

The status bar under the search shows only the count and "Clear filters": the
biome hint (PD-129) and the "Showing results for …" line (PD-133) were tried
and removed.

## Prep's compact "All Environments" toolbar

The `#/prep` environment picker's search/Tier/counter row is a
second, narrower environment search index — deliberately separate from
`js/search-index.js`'s main-catalog one above, since it covers a different,
smaller field set (name/tier/type/biome only, never lore/features/story
seeds/source/adversaries) and tier aliases the catalogue doesn't need; it
matches and ranks through the same search core (PD-127). `js/prep-utils.js`
owns it: `buildEnvironmentSearchIndex()` builds a `Map<envId, { name, meta,
tier }>` once (in `setEnvironmentCatalog()`, alongside the main index —
state.i18n is already loaded by the time that runs, see "Application
startup" above): `name` = both EN/RU names, `meta` = its type's canonical id
+ EN/RU label and each biome id + EN/RU label, `tier` = every distinct word
of the `N`/`tier N`/`rank N`/`ранг N` aliases. All three Prep pickers share
`PrepUtils.NAME_META_POINTS` (name > meta > tier > source; tier words match
whole only, so "ран" is not «ранг»). `filterEnvironmentsByToolbar()` ANDs a
Tier multiselect (`state.prepUI.envFilters.tiers`, OR within the set, same
Set-based shape as `advFilters.tiers`) with the query against that
precomputed record — never rebuilt per keystroke — and keeps the incoming
order; `prepFilteredEnvs()` sorts by tier and name, then
`PrepUtils.rankBySearch()` puts the best match first (ties keep that
order).

The toolbar itself lives *inside* `.prep-picker-list` as a plain static
block stacked above `#prep-env-list` (the row list, one level deeper here
than the adversary picker's equivalent) — `#prep-env-list` is the only
element that scrolls (its own `max-height`/`overflow-y: auto`), not the
toolbar-plus-list wrapper, so the native scrollbar's track spans just the
rows and never overlaps the toolbar row above it. Because the toolbar sits
outside that scroll container entirely, it stays visible without needing
`position: sticky`. `refreshEnvPicker()` only ever
replaces `#prep-env-list`'s innerHTML and `#prep-env-count`'s text, never
the toolbar wrapper, so the search input and the four pentagonal Tier
buttons (`.rank-icon`, the same control the main catalog toolbar and the
adversary picker's own Tier filter already use) never lose focus or get
rebuilt mid-interaction; a Tier button's pressed state is toggled directly
on the clicked element in `bindPrepDelegation()` rather than through
a rebuild, for the same reason.

## Prep Items strip: one-row / two-row height

The Compact (list) strip `#prep-item-compact-grid` has exactly two heights,
selected by `data-rows="1|2"` and animated with `height var(--t-layout)`
(160ms ease; `prefers-reduced-motion` removes it). `syncCompactRows()` in
`js/app.js` sets the attribute from rendered capacity — `floor((wrapWidth +
gap) / (colMin + gap))` columns, read from the wrap's full width (arrow
visibility never feeds in) and CSS custom properties — never from a record
count. It only writes on a change, so the ResizeObserver firing during the
transition settles at once. Heights are fixed lengths (rows + padding + the
measured scrollbar track, `--prep-compact-scroll-h`); the toolbar is outside
the strip and never changes. A view switch applies the state without a
transition. The Gallery strip is always one row and is unaffected.

## Prep's compact "All Adversaries" toolbar

The `#/prep` adversary picker's toolbar (`advToolbarHtml()`) is
structurally the same pattern as the environment toolbar above — search,
Tier buttons, and a right-aligned "{n} of {total}" count, stacked as a
plain static block above `#prep-adv-list` inside `.prep-picker-list` —
plus one more control: a Type multiselect
(`PrepUtils.ADVERSARY_TYPES`, the ten official Adversary Types)
between the Tier buttons and the count, built on the same shared
`bindMultiSelectField()` every other Type/Biome/Source dropdown in the app
already uses. It replaced an earlier visible heading + separate search row +
collapsible Filters disclosure + "Selected only" checkbox + standalone
"Clear filters" button — all retired; there is no `advFiltersOpen` or
`selectedOnly` state left anywhere in `state.prepUI`.

`js/prep-utils.js` owns the search side: `buildAdversarySearchIndex()`
builds a `Map<advId, { name, meta, tier }>` once (in `setPrepCatalog()`,
alongside `state.adversaryPrepSearchIndex` — state.i18n is already loaded by
the time that runs), each record carrying both EN/RU name, a richer set of
Tier aliases than the environment index's own
(`adversaryTierAliasFields()`: bare digit, `tier N`/`tierN`/`tN`,
`ранг N`/`рангN`, `тир N`/`тирN` — covering `tier1`/`t1`/`тир 1`/`тир1`,
which the environment toolbar's own aliases don't need to) as `tier`, the
raw Type key and its EN/RU label as `meta`. `filterAdversariesByToolbar()`
ANDs a Tier multiselect and a Type multiselect
(`state.prepUI.advFilters.tiers`/`.types`, each OR within its own set, same
Set-based shape as the environment toolbar's `envFilters.tiers`) with the
query, scored by the same search core and points as the environment
toolbar; `prepFilteredAdversaries()` sorts by tier and name and then ranks
with `PrepUtils.rankBySearch()`, and `advPickerListHtml()` re-ranks each of
the recommended / other groups after `partitionRecommendedAdversaries()`
re-sorts them. Items work the same way (`buildItemSearchIndex()`: `name`,
`meta` = kind aliases, `source` = book aliases; `rankItemsBySearch()` ranks
by the keyword part only — a roll number or range filters, it never
reorders). The old `filterAdversaries()`/"Selected only" filtering no
longer exists.

`refreshAdvPicker()` only ever replaces `#prep-adv-list`/`#prep-adv-count`,
never the toolbar wrapper, so the search input, Tier buttons, and an open
Type dropdown all survive a filter/search change; a Tier click updates its
own pressed state directly in `bindPrepDelegation()` (bound once,
delegated) rather than through a rebuild, the same as the environment
toolbar's Tier buttons. `.prep-col-adv` is a CSS size container
(`container-type: inline-size`) so the count — the least important toolbar
element — hides via a container query before any other control has to
shrink or wrap.

Each row in this picker (`advPickerRowHtml()`) has three isolated action
zones, never a whole-row click target: the selection checkbox (unchanged);
an artwork thumbnail that is a real `<button>` (`prepAdvThumbHtml()`) when
the adversary has local art (`adv.art`), opening a focused art overlay
(`openAdversaryArtOverlay()`, reusing `registerOverlay()` — the same focus-
trap/Escape/scroll-lock/focus-restore primitive `openItemDetail()` uses —
rather than duplicating that lifecycle) and otherwise the same
non-interactive fallback icon as before; and one `<a target="_blank"
rel="noopener noreferrer">` wrapping the name and "Tier N · Type" meta,
opening that adversary's own FreshCutGrass encounter
(`adversaryFreshCutGrassUrl()`, built from `adv.name.en` alone — the same
single-adversary encounter-URL pattern `potentialAdversaryLinkHtml()`
already uses elsewhere, since FreshCutGrass exposes no stable per-adversary
detail route). The central adversaries list keeps a plain, non-interactive
thumbnail (`centralThumbHtml('adv', …)`) — this redesign is scoped to the
All Adversaries picker only.

### Prep's selection cell

Every selection checkbox (environment rows, adversary rows, compact item
rows and the gallery item tile) is built by `prepSelectionCellHtml()` — a
`.prep-checkbox-hit` `<label>` (whole area toggles) around an 18px
`.prep-select-checkbox`. Its geometry is the `--sel-*` tokens on `:root` in
`css/styles.css` (`--sel-box` 18px, `--sel-col` 20px (the layout column), `--sel-hit`
32px (click height; an invisible `::after` overlay widens the target into the
row padding/gap at no layout cost), `--sel-gap` and
`--sel-pad` 4px; `--sel-hit-touch` 44px on coarse pointers/phones, where the
larger target is kept on purpose). The layout is 4px row padding → 20px column
→ 4px gap → thumbnail; change a number there, never per picker.

### Prep's central selected-content panel

`centralSectionHtml()` renders one compact "prep manifest" — Environments,
Adversaries, Items — from a single selected-entity primitive rather than
three bespoke layouts: `selectedEntityHtml()` (name ≤2 lines, one-line meta,
semantic remove `<button>`), `centralThumbHtml(kind, src)` (fixed 38–40px
wrapper, `object-fit: contain`, icon fallback; the `data-sel-thumb-img`
error listener swaps a broken image for it), `centralHeadHtml()` and
`centralCountHtml()`. Each section header is one `.prep-central-lead` group — title, a muted `·`, then the count — aligned on a shared text baseline (the icon stays centred on its text); the group takes the free space and any action sits after it. The lead group also carries, after the count, an Items-only `Roll …` metadata span (`itemRollMetaHtml()`, derived from `prep.itemIds` via `PrepUtils.formatRollCoverage()` — the span renders as a single min–max range like `7–15`, or a bare number when only one roll is selected) and a tertiary trash button (`clearAllSlotHtml()`, absent when the category is empty) whose delegated click runs `clearPrepCategory()` — the same `updatePrep()` path as a single `×`, no confirmation. Environments and items are `.prep-sel--card` tiles in
a grid; adversaries are compact `.prep-sel--row` tiles (48px, one-line name
and meta, ellipsized) in `.prep-sel-grid--adv`: one column by default, two
once the `prep-central` container is ≥528px wide (a container query, not a
viewport one — two ≥260px tiles plus the 8px gap; at 1280px the panel is
narrower, so it stays one column there). Sections are semantic `<section>`s with
`<ul>` lists — no table markup.

- **Density is tokenised** on `.prep-central` (`--pc-*`: header/card/row
  height, thumb, remove size, paddings, gap). Cards and rows have a *fixed*
  height so a long or translated name never changes a row; names clamp to
  two lines (adversaries: one) and `syncCentralTruncationTips()` attaches the
  full text as a `data-tip` tooltip only where the layout actually clipped
  it (re-run after every central refresh, on resize, and when fonts load).
  The token set also covers type sizes (`--pc-title-size`, `--pc-name-size`,
  `--pc-meta-size`, …) and the section icon, so the large-monitor
  *comfortable density* (`@media (min-width: 1800px) and (min-height: 900px)`,
  CSS-only, directly under the `.prep-central` rule) is nothing but a token
  override block. `--pc-pad-x` is excluded on purpose: it sets the panel's
  content width, which the Battle Points `@container prep-central
  (max-width: 752px)` rules measure (exactly 752px at 1920, with 16px side padding).
- **Interaction zones are sibling elements, never nested** (and never one big
  wrapper with `stopPropagation()` on its children). Card layout
  (environments, items): one `.prep-sel-main` `<button>` covering the
  thumbnail, text and all the card's empty space, carrying the *same*
  `data-sp-open-env` / `data-sp-open-item` attribute the catalog rows use —
  so the existing delegated handler opens the very same environment route
  overlay / `openItemDetail()`; the remove `<button>` is its sibling.
  Adversary rows have three: the thumbnail as its own `.prep-sel-thumb-btn`
  (`data-sp-open-adv-art` → `openAdversaryArtOverlay()`; a missing or
  broken thumbnail is a plain non-interactive icon, never a button that
  opens an empty overlay), a `.prep-sel-main` `<a target="_blank" rel="noopener noreferrer">`
  built by `adversaryFreshCutGrassUrl()` (a real link, so Cmd/Ctrl-click,
  middle-click and "copy link" work) with the shared external-link icon (`extIconHtml()`) beside the name,
  and remove. The "All Adversaries" picker row uses the same three zones
  (art button → `openAdversaryArtOverlay()`, FreshCutGrass link, checkbox)
  and the same `adversaryFreshCutGrassUrl()` + `adversaryExtIconHtml()`
  (the same `extIconHtml()` SVG); an adversary with no URL renders plain text with no link and no
  icon. The Environment and Adversary picker "{n} of {total}" counters are
  hidden at `max-width: 1536px` (CSS only, the text is still updated; the
  toolbar grid drops that track). DOM order is tab order: primary action →
  external link → remove. Tooltips come from the shared `data-tip` system
  (`encounter_link_tip` / `encounter_open_tip`, see design.md "Encounter links"); the `aria-label` repeats the same sentence.
- **Counts:** only environments have a configured cap
  (`PrepUtils.MAX_ENVIRONMENTS`), so only that header reads `n/3`;
  adversaries and items are uncapped (PD-002) and show a plain number. At the
  cap the pill turns gold with a tooltip; the limit sentence is also in
  `.sr-only` text, so it never depends on colour alone. There is no permanent
  "limit reached" text line.
- **Scrolling:** `.prep-central` (≥1200px) is the only vertical scroller,
  with `scrollbar-gutter: stable`; section headers are sticky inside it.
  It is a size container (`prep-central`) — environment cards step 3→2→1
  columns and item cards 2→1 at its width breakpoints, not the viewport's.
- **Thumbnail exception:** environment thumbs show biome art through
  `object-fit: cover`; adversary/item art use `contain` (adversaries with a
  small inset for their uneven transparent padding). The biome thumb is its own
  square file per device-pixel ratio, `img/biomes/<biome>-thumb-{48,96,144}.webp`
  (`biomeThumbAttrs()`, `src` + `srcset` 2x/3x), produced by
  `scripts/generate-biome-thumbs.js` from the PNG masters in `img/biomes src/`
  (the middle third of the Catalog strip, Lanczos once, mild unsharp). Never
  point a small tile back at the 200×600 strip: the browser's ~4:1 downscale
  of it speckles. Audit and evidence:
  [docs/research/biome-artwork-quality-audit.md](research/biome-artwork-quality-audit.md).
- The Prep encounter action reads "Open Encounter" + the shared icon (service-agnostic);
  its "…in FreshCutGrass" sentence is the `aria-label` and tooltip. The Adversaries
  header is width-budgeted (title, Battle Points, ★ +N, this button), so by
  `prep-central` container width the button steps down: full label → short
  label ("Столкновение" / "Encounter", `prep_open_freshcutgrass_short`, ≤600px) →
  section icons hidden + Battle Points trimmed (≤560px) → icon only (≤520px).
  Nothing in that header may ellipsize or overlap at 1200–1920px; re-measure
  after adding anything to it.

### Quick add to the current Prep (outside `#/prep`)

An environment can be added to / removed from the **active** Prep from three
places besides the Prep picker: the catalog and Lists cards, the detail
overlay's title row, and the expanded "Add to…" dialog (the detail card's
bottom button). This is an *entry point*, not a second store — there is no
new persisted key and no second copy of the limit.

- **One mutation path:** `toggleEnvironmentInActivePrep(envId)` in
  `js/app.js`. It reads `activePrep()`, calls `PrepUtils.toggleEnvironment()`,
  handles `limitReached` defensively (a stale control re-syncs and shows the
  `prep_env_full` sentence as an error toast — no mutation), persists through
  `updatePrep()` (→ `persist()` → SafeStorage), then
  `updateSaveStatusDisplay(result)`, `syncEnvPrepControls()` and
  `syncPrepPageForEnvironment()`. The success toast
  (`prep_env_added_toast` / `prep_env_removed_toast`, using
  `prepDisplayTitle()`) is shown only if `result.ok`; a failed write has
  already reported itself.
- **State model is pure:** `PrepUtils.environmentActionState(prep, envId)` →
  `'selected'` (always removable, even 3/3), `'full'` (absent at the cap),
  `'available'`. It shares its length check with `toggleEnvironment()` and
  reads `MAX_ENVIRONMENTS`; JS never hardcodes 3 (the count in the tooltip is
  `{n}`/`{max}` substituted at runtime).
- **Synchronization, not re-rendering:** `syncEnvPrepControls()` walks every
  rendered `[data-env-prep-toggle]` button and rewrites `aria-pressed`,
  `aria-disabled`, the `is-selected`/`is-unavailable` classes, `aria-label`
  and `data-tip` (and refreshes a tooltip that is currently showing), then
  repaints the expanded dialog's Prep row. It is deliberately global: adding
  the third environment changes every *other* unselected button. Catalog
  cards are never rebuilt for this, so focus, scroll and the overlay
  lifecycle survive. The picker's own change/remove handlers call it too, so
  all instances stay in step whichever surface changed the Prep.
  `syncPrepPageForEnvironment()` updates the Prep page behind an overlay
  opened above `#/prep` — picker checkbox and label **first**, then
  `refreshCentralEnvironments()`, because that re-derives each picker row's
  `disabled` from the checkboxes' own `checked`.
- **The unavailable state is `aria-disabled`, not `disabled`:** the button
  stays focusable so the reason is reachable from the keyboard;
  `handleEnvPrepToggleClick()` is the explicit activation guard, and it says
  the reason in a toast (one at a time): a touch screen never shows the tooltip.
- **The Environment symbol** (`ENV_SYMBOL_BODY`) is a single hand-drawn
  24×24 `currentColor` SVG body used twice: the neutral Prep section icon
  (`ICON_TABLE_ENVIRONMENTS`, no badge, ring closed) and the action icon
  (`ICON_ENV_ACTION`, with a lower-right badge holding both the plus and the
  check glyph; CSS shows one from the button's state class). The ring is open
  at the lower right so the badge never covers the symbol. Adversaries and
  Items keep their raster section icons.

### Adversary artwork data and generation

An adversary record in `data/prep.json` optionally carries
`art: { thumb, full }` (both required together; never a bare `image`
string, which is now a rejected legacy field — see
`PREP_ADVERSARY_FORBIDDEN_KEYS` in `scripts/validate-data.js`).
Both paths point at pre-generated WebP derivatives under
`img/adversaries/prep/generated/{thumbs,full}/<source-stem>.webp`,
produced offline by `scripts/generate-adversary-art.js` (a dev-only tool
using the `sharp` npm package — this project's only devDependency; nothing
under `dist/` or the runtime `js/`/`css/` references it, and `node_modules/`
is gitignored) from the original artwork already committed directly under
`img/adversaries/prep/`. Thumbnails are capped at a 128×128 box;
full images at a 1536px long edge; both preserve aspect ratio and
transparency and never upscale. Filenames are the source file's own stem,
not a content hash — deterministic and stable, and consistent with every
other image in this project, none of which participate in
`scripts/lib/asset-versioning.js`'s content-hash scheme (only `css`/`js`/
`data` are hashed there). `scripts/import-prep-adversaries.js`
derives the same `{ thumb, full }` pair from its existing source-image
mapping (`deriveArtPaths()`), so a future catalogue regeneration keeps
producing the current schema rather than reintroducing `image`.

## Environment → Recommended Adversaries (Prep)

Advisory, derived UI state on `#/prep` — the decision record is
[PD-008](product-decisions.md). Nothing here is persisted, and picking or
removing an environment never changes `prep.adversaryIds`.

**Parsing and matching** live in `js/potential-adversary-utils.js`
(`PotentialAdversaryUtils`), the only parser of an environment's
`potential_adversaries` text. `envAdversaryNames(env)` expands the English
entries (ordinary names, `Label (Member, …)` groups, `Tier N: …` entries,
tier/role annotations (and a `(Trap)` tag), group prefixes and member aliases, `any X` and bare
family references; `Any`/`All` and `see "…"` citations resolve to nothing)
into canonical English adversary names; the environment card's FreshCutGrass
links in `js/app.js` read the same function. The Bandits rule is two
explicit parts of the family table: `Bandit`, `Bandits`, `Jagged Knife
Bandits` and `Jagged Knives` are family keys for the Jagged Knife roster (so `any Bandit(s)` and
a bare `Bandits (tier 2)` reach it through the existing family code), and
`BANDIT_GROUP_MEMBER_FAMILY_ALIASES` lets the plural forms mean the family
as a member of another group too.

Five more families are keys of the same table — `Guards`/`Guard`,
`Skeletons`/`Skeleton`, `Assassins`/`Assassin`, `Cultists`/`Cultist` and
`Zombies`/`Zombie` (all seven Zombie adversaries) —
so a *bare* entry of one of those words expands to its roster (Head/Archer/
Bladed Guard, the four Skeleton adversaries, the three Assassins, the three
Cult adversaries). Unlike Bandits they do **not** expand as a member of
another group (`Undead (…, Skeletons)` is left as written, as `Pirates` is);
a full name such as `Skeleton Warrior` stays specific.

On top of that:
`normalizeAdversaryName()` is the conservative comparison key (trim, NFKC,
case fold, collapse whitespace, fold apostrophe/dash variants — no fuzzy
matching); `buildCatalogueNameIndex(adversaries)` maps it to Prep ids from
`adversary.name.en`; `matchCatalogueIds(names, index)` returns `{ ids,
unmatched }` (the UI uses only `ids`); `buildEnvironmentRecommendationIndex(
environments, index)` gives `Map<envId, advIds[]>`; and
`aggregateRecommendations(selectedEnvIds, index)` returns the provenance
map `Map<advId, { environmentIds, sourceCount }>` — each environment counted
at most once, unknown ids ignored.

**Lifecycle.** `state.prepRecommendationIndex` is that per-environment
index, rebuilt by `rebuildPrepRecommendationIndex()` only when the
environment catalogue (`setEnvironmentCatalog()`) or the Prep catalogue
(`setPrepCatalog()`, including a retry) is replaced — never per row or per
Prep change. `prepRecommendations(prep)` unions the selected environments'
entries on demand (at most three lookups), so nothing can go stale.

**Picker.** `advPickerListHtml()` applies the existing search/Tier/Type
filters first, then `PrepUtils.partitionRecommendedAdversaries()` splits the
result: recommended rows sort by `sourceCount` desc, Tier, localized name;
the rest by Tier, name. With at least one visible recommended row the
output is a `<section class="prep-rec-group">` (an `<h3>` "★ Recommended for
selected environments" + the visible count, then a `role="list"`), a thin
divider when ordinary rows follow, then the ordinary `role="list"`; with no
recommendation it is the plain flat list as before. `#prep-adv-list` itself
is just the scroll container. The `{n} of {total}` count is still the whole
filtered set. A recommended row (`.prep-adv-row.is-recommended`) gains a
`.prep-rec-star` — a non-interactive `role="img"` sibling between the
artwork and the name link, outside the `<a>` and out of the tab order — whose
`aria-label`/`data-tip` is "Recommended for: <localized environment names>".
The tint is `color-mix()` over `--hope`; hover, focus and the
selected checkbox keep precedence.

**Bulk add.** `recommendBulkView()` decides the `★ +N` / `★ ✓` button in
`#prep-recommend-wrap` (the central Adversaries header, before the
FreshCutGrass link, both inside `.prep-central-actions`): absent without
supported recommendations, `aria-disabled="true"` when none is missing.
`refreshRecommendBulkAction()` updates it in place (so a focused button keeps
focus). Clicking calls `addRecommendedAdversariesToActivePrep()` →
`PrepUtils.addRecommendedAdversaries()` (appends only missing ids, preserves
the rest, no duplicates, no mutation) → `updatePrep()` → `refreshCentralAdversaries()`
(list, count, warning, FreshCutGrass link, Battle Points, the button) plus an
in-place picker checkbox/label sync that leaves the filters alone; the toast
only follows a successful write.

**Synchronization.** Every path that changes the selected environments (the
picker checkbox, central × and trash, the catalog/Lists quick action, the
detail overlay, the Add to… dialog) ends in `refreshCentralEnvironments()`,
which calls `syncPrepRecommendations()` — the one helper that re-renders the
picker rows and the bulk button. `refreshCentralAdversaries()` re-evaluates
the bulk button when the adversary selection changes. A full
`renderPrepPage()` (route entry, language switch, switching/creating/
duplicating/deleting a Prep, catalogue retry) derives it all from scratch.

Tests: `tests/potential-adversary-utils.test.js` (parser, families, Bandits
rule, catalogue matching, real-data smoke) and
`tests/prep-recommendations.test.js` (index, provenance aggregation, group
ordering, bulk add).

## Darkheart compatibility manifest (PD-097)

`data/darkheart-scenes.json` is a sidecar over `data/environments.json`; the
schema, validation rules and maintenance process are in
[docs/data-contracts/darkheart-scenes.md](data-contracts/darkheart-scenes.md).
`js/darkheart-scenes.js` is pure and does no I/O: one
`analyzeManifest(manifest, { environments, resolveArt?, biomeAssetExists? })`
pass is shared by `scripts/validate-data.js` (diagnostics), the maintenance
report `scripts/darkheart-review-report.js` and `getSelectableScenes()`, the
only sanctioned read path for the future generator. Nothing loads the file
yet: `index.html` and `js/app.js` do not reference it (a test pins that), so it
adds nothing to the initial payload; it is copied to `dist/data/` as ordinary
data and, being under `data/`, is part of the data content hash. The hash is a
small pure-JS function (no `crypto`), so the module can be wrapped for the
browser later without re-pinning anything. Artwork decisions are checked
against the live tables (`CatalogArt.resolveCatalogArt`, `img/biomes/`).

### Darkheart artwork (PD-105)

`js/darkheart-art.js` is the single table (outcome → banner, ancestry → portrait); `DarkheartView.syncHeroOutcome()` swaps the hero's
`<picture>` only when the staged outcome's picture changes, and `portraitHtml()` wears the portrait in the NPC card. Derivatives are cut by
`scripts/generate-darkheart-art.js` from `img/darkheart-art-source/`; `tests/darkheart-art.test.js` pins the mapping and the files. Eighteen ancestries wear a portrait, each with its own `crop` window; the NPC generator deals all twenty-five.

### Darkheart Forest page (PD-098, PD-099)

`#/darkheart` is the fifth route and bookmark. `js/app.js` owns three small things: `state.darkheart`
(loaded through `SafeStorage.validators.darkheart`, written by `persist(LS_KEYS.darkheart, …)`),
`darkheartData()` (the lazy, cached fetch of `data/darkheart-scenes.json` and
`data/darkheart-affinity.json`, followed by the same `DarkheartScenes.analyzeManifest` the build runs,
so only selectable scenes reach the page and a stale mapping is withheld), and `renderDarkheartPage()`
(mounts `DarkheartView` into `#grid-wrap`; `render()` unmounts it on any other route). Everything else is
pure and unit-tested: `DarkheartExpedition` (state, roll preview, `confirmArrival`, FD, Fear, rest,
undo), `DarkheartComposer` (eligibility, no-repeat dealing, the encounter boundary),
`DarkheartEncounter` (adversaries and Battle Points on top of `BattlePoints`,
`PotentialAdversaryUtils` and `FreshCutGrassUtils`), `DarkheartNpc`. The view re-renders by region
(status, party, roll, scene, NPC, encounter, history), so typing a die never rebuilds its own field.
A dice field's text is read by the pure `DarkheartExpedition.readDieInput()`: only an in-range value reaches
`setDice()` and storage, while an invalid entry and its error live in view state (`ui.dieInput`), so the
page's own save never reloads as repaired data. Every region rebuild goes through the view's `patch()`,
which puts keyboard focus back on the same control and keeps one Tab stop per `role="radiogroup"`
(arrow keys move and select). A re-render in place (the RU/EN switch re-renders the route) keeps the
view state — open panels, typed rest dice, pending choices; leaving the route unmounts and the next
visit starts fresh. `darkheartRaw` in `js/app.js` is captured after `state.darkheart` is loaded, so a
startup repair is this tab's own text, not another tab's save.
An environment card opens over the page as on every route (`#/darkheart/env/<id>`), the page staying
mounted underneath. Contract: [docs/data-contracts/scene-composer.md](data-contracts/scene-composer.md).

## Main catalog progressive loading

The main catalog (`state.route.name === 'catalog'` only — never the
single-list view, Lists, Journey, or Prep) renders a slice of
`sortedFilteredEnvs()` rather than the whole result set once it passes 30
environments, revealing more via a "Show more" control below the grid
(`#catalog-more`, filled by `renderCatalogMore()`). The constants and
arithmetic (initial six-row count, four-row batches, the resize-alignment
formula) are pure and live in `js/catalog-progressive.js`
(`CatalogProgressive`), tested in `tests/catalog-progressive.test.js`; only
the DOM/state wiring lives in `js/app.js`:

- **`state.catalogVisibleCount`/`state.catalogLastColumnCount`** are
  purely presentational (never persisted, never in the URL). `null`
  means "recompute the initial count on next render" — this is how a
  genuine search/filter change resets progressive loading:
  `resetCatalogVisibility()` is called at each site that mutates
  `state.filters` (search input, tier/type/biome/source toggles, "Clear
  filters", `showBiomeInCatalog()`), never from `renderGrid()` itself. A
  language switch, a route revisit, or a "Show more" click all leave the
  count alone.
- **`getRenderedColumnCount()`** reads the grid's own resolved
  `grid-template-columns` (`getComputedStyle`) rather than duplicating
  `css/styles.css`'s `auto-fill`/`minmax()`/`.shell` breakpoints in JS —
  auto-fill always resolves to a plain space-separated pixel track list by
  the time a layout pass has run.
- **`renderGrid()`** decides the visible slice once per render: a `null`
  count computes the initial six-row count; an unchanged column count just
  clamps the existing count to the (possibly new) total; a changed column
  count runs the resize-alignment formula, which only ever grows or holds
  the visible count, never shrinks it below what was already on screen.
- **`initCatalogGridObserver()`** attaches one `ResizeObserver` to
  `#grid-wrap` at startup and never tears it down — that element is a
  permanent part of the static shell (only its innerHTML changes across
  routes), unlike the Prep item nav's create/destroy pair. Its
  callback is a no-op off the catalog route and debounced
  (`CATALOG_RESIZE_DEBOUNCE_MS`) so a dragged window edge doesn't rebuild
  the grid on every intermediate frame.

## Random Environment card

The main catalog's first grid item (`state.route.name === 'catalog'` only —
never the single-list view, Lists, Journey, or Prep) is an action
card, not a real environment record: `randomCardHtml()` in `js/app.js`
builds it directly in `renderGrid()`, prepended to the rendered card slice,
and it is never added to `state.builtinEnvs`/`state.environmentSearchIndex`
— so it never enters search, filtering, sorting, bookmarks, lists,
`localStorage`, or the `#result-count` total. Its Tier badge and the
environment a click opens are both derived from `sortedFilteredEnvs()`
directly — the *complete* filtered result set, before the "Show more"
slice — so a card hidden behind "Show more" is still eligible and the
badge reflects the true candidate pool, not just the active Tier-filter
buttons. The pure arithmetic (Tier-badge derivation, the random pick given
a pluggable RNG) lives in `js/random-environment-utils.js`
(`RandomEnvironmentUtils`), tested in
`tests/random-environment-utils.test.js`; `handleRandomCardActivate()`
re-reads the pool at click time and opens the pick through the same
`showEnv()` path a regular card's click uses, reusing the existing details
overlay unchanged.

## Production JSON loading

Every `data/*.json` fetch in `js/app.js` goes through `versionedDataUrl()`
(`js/data-version.js`), which appends the build-generated data version (or
falls back to an unversioned path in source/dev, where the version meta tag
is empty). `getJSON()` wraps `fetch()` + `.json()` for all of these calls.
Catalogs are assigned via a single setter each
(`setEnvironmentCatalog()`, `setItemCatalog()`, `setAdversaryCatalog()`,
`setPrepCatalog()`) so catalog assignment and any derived index
(search index, item name index) happen together, once.

## Localization

`data/i18n.json` is `{ en: {...}, ru: {...} }`, loaded once at startup;
`t(key)` (`js/app.js`) looks up the active language with an EN fallback.
`state.lang` is persisted (`LS_KEYS.lang`) and switching it
(`setLang()`) re-renders in place — it does not reload or re-fetch
catalogs. Bilingual data fields (`name`, `description`, …) follow the same
`{ en, ru }` shape as `i18n.json` and are read through small per-record
helpers (`envName()`, `envField()`, `bilingual()`, `itemField()`,
`adversaryName()`) rather than inline property access, so the EN-fallback
rule stays in one place.

## Ambience links

`js/ambience.js` (pure, loaded by `index.html`, required by `scripts/validate-data.js` and tests) ranks the recordings in `data/ambience.json` for an environment: shared scene tags weighted by position (3/2/1/1, products summed), a track must share one of the environment's first two tags and score >= 4 and carry no mood that clashes with the environment's (`MOOD_CONFLICTS`, `clashes()`); a chase or race carrying `action` (PD-134) gets only recordings that carry it or fight music (`isAction()`, never a field recording or a battle soundscape) and running music reaches only such an environment; a horror recording (`isHorror()`: dark tags or a `dark` channel) only reaches a dark environment (`isDark()`); environment tags no recording carries are dropped first; a recording whose main place is not one of the environment's only tops a list up to `MIN_CHOICES` (3); ties broken by a stable hash of (environment id, video id), at most 12 returned. `mountAmbience(overlay, env)` in `js/app.js` (PD-146) builds the card's right-hand drawer after `ambienceData()` (lazy, cached promise, failure cleared) resolves — `buildAmbienceDrawer()` makes `.side-rail--right` (best match, other matches, a fixed foot with Random) and unhides the ♫ `[data-ambience-jump]` button, which below 1280px opens the same nodes in `openSideSheet()`; it resolves to false, building nothing, when nothing matches or the fetch fails. `ambienceDrawerOpen` keeps the open state from card to card, like `trapDrawerOpen`. `adversaries` (adversary id → track id, PD-141) is read through `Ambience.adversaryTrack()`; `refreshBattleMusic()` builds the ♫ menu in the Prep Adversaries header (one link per selected adversary, in manual order) after `ambienceData()` resolves, and `advMusicHtml()` / `fillAdvMusic()` put a hidden ▶ link in the art overlay's caption. Only links: `https://www.youtube.com/watch?v=<id>&t=0s` (an explicit start, so YouTube never resumes a half-heard recording), `target="_blank" rel="noopener noreferrer"`; no iframe, no embed script. `validateAmbience()` checks vocabulary, ids, duplicates, `skipped` (reasons `combat`, `off-theme`, `not a track`, `out of scope` — the last for the other videos of the channels listed only in part) and profile ids; `scripts/ambience-report.js` (local yt-dlp, not CI) lists new and vanished channel videos. Decision: PD-124.

## Trap drawer

`mountTrapDrawer()` in `js/app.js` (PD-145) puts one trap beside an environment card. `trapData()` fetches `data/environment-traps.json` and `data/traps.json` together with the first card (cached promise, failure cleared); `TrapMatch.createDealer()` (pure `js/trap-match.js`) deals one trap per environment and remembers it for the page load. With the data already in, the drawer is built synchronously inside `openDetailOverlay()`, so a card rebuilt for the language has it before open sections and countdowns are restored. From 1280px (`SIDE_DRAWER_WIDE`, the same width in `css/styles.css`; the ambience drawer on the right uses it too) it is `.side-rail`, a sticky panel positioned beside `#detail-modal`; below that `.env-trap-btn` opens `openSideSheet()` (shared with the ambience drawer), an overlay of its own (`registerOverlay`, kind `popup`) that borrows the same `.trap-body` node and gives it back on close, so a countdown keeps its count; open sheets are kept in `overlay._closeSheets` by kind and closed with the card. `applyViewTier()` calls `overlay._repaintTrap()`; a block re-read at another tier keeps its countdown buttons (`keepCountdowns()` inside `renderFeatureBody()`), so a running count and its tracker survive unless the countdown's own size changed with the tier; trap text is rendered by `renderFeatureBody()` with `retier.trap` set (no item links, no "originally" tooltip, DCs relative to the trap's Difficulty, damage through `retierTrapDamage()`). `trapReady` and `ambienceReady` resolve before the one-time hints: `maybeShowSideHints()` (table `SIDE_HINTS`, one `LS_KEYS` flag per drawer, `sideHintsLive` surviving a language rebuild) decides between those and the tier hint. The mapping is checked by `validateEnvironmentTraps()`; `scripts/trap-review-report.js` is the read-only aid for extending it.

## Global soundboard

A compact, non-modal panel of fourteen one-shot sound effects, available on every
route. A GM plays them over music they run elsewhere; the app never plays,
pauses or ducks music. Product rules: [PD-011](product-decisions.md).

- **Trigger:** one icon button (`#btn-soundboard`) in `.header-utils`, beside
  the language switch, built by `SoundboardUI.triggerHtml()` inside
  `renderHeader()`. `renderHeader()` rebuilds the header every render, so it
  ends with `SoundboardUI.sync()`, which re-applies `aria-expanded`, the
  "playing" dot and the language to the fresh button. The click handler is
  delegated on `document`, so it survives the rebuild.
- **Panel:** `#soundboard-panel` is a child of `<body>` (never of `#header` or a
  page), built once on first open and afterwards only attribute-updated —
  `applyLabels()` (language) and `applyState()` (engine snapshot). It is
  anchored under the trigger with `position: fixed` and never moves layout.
  Dismissal: trigger again, outside `pointerdown`, Escape (only when focus is on
  the panel or trigger — a window capture handler that consumes the key, so a
  card or dialog underneath stays open), or the close button. Closing never
  stops audio.
- **Engine** (`SoundboardEngine.create()`): one `AudioContext`, created from the
  click that opens the panel (user activation) and never torn down. Per sound
  the graph is `source → instance gain (fades) → sound gain → master gain →
  DynamicsCompressor → destination`. Decoded `AudioBuffer`s are cached; a fresh
  `AudioBufferSourceNode` is made per play. Status per sound is
  `idle | loading | ready | failed`; `load()` runs on every panel open and only
  re-requests what is not `ready` (so failures retry, successes never refetch).
  A sound that is not `ready` ignores clicks — **nothing is ever queued**.
- **Race guards:** `stopAll()` bumps a global `epoch` and every sound's `seq`;
  a start that was awaiting `AudioContext.resume()` re-checks both and drops
  itself. An `ended` handler only clears state when its instance is still the
  sound's current one. At most one instance per sound; replaying restarts it.
- **Levels:** master default 35%, per sound 100%, both clamped to 0..1 (no
  amplification) and changed with short `setTargetAtTime` ramps, so they apply
  to what is already playing. Persisted as one global key,
  `LS_KEYS.soundboard` (`dhcodex_soundboard`:
  `{ schemaVersion, master, sounds: { <id>: level } }`), validated by
  `SafeStorage.validators.soundboard` and completed against the manifest by
  `SoundboardManifest.normalizePrefs()`. It is not part of any Prep session.
  Playback state is never persisted — a reload restores levels, not sound.
- **Over a Journey environment card:** the panel is non-modal and sits where the
  card's docked × is, so `registerOverlay()` calls `SoundboardUI.dismissPanel()`
  when a `detail` overlay opens on `#/journey` (popover only — playback, levels
  and prefs are untouched), and `position()` keeps a reopened panel
  horizontally clear of the open card's `.modal-overlay .modal-close`. Every `.modal-header`
  (title and ×) is sticky inside the scrolling overlay (PD-064), so the × is always on screen;
  while any `.modal-overlay` / `dialog[open]` is up, Journey's
  Ctrl/Cmd+Z / Y / Shift+Z are ignored (`onDocumentKey`). Audit 04 Z-01..Z-03.
- **Assets:** `sound/*` is copied by `scripts/build.js` like `img/`. URLs are
  built with `new URL(src, document.baseURI)`, so they resolve under the GitHub
  Pages project base path. They are not content-hashed (only css/js/data are).

- **Icons and sliders:** the fourteen sound icons are traced from approved artwork
  (sheets kept in `img/soundboard-icons-source/`, excluded from `dist/`; the owl,
  bonfire, bells, creaking door and portal from their own two-layer source SVGs there, traced by the
  dev-only `scripts/trace-soundboard-icon.js`, which uses `sharp`): each is
  a filled silhouette at 0.22 opacity under a solid line-work layer, both
  `currentColor`, fill-rule `evenodd`, inside a 21px box on the 24px grid
  (`traced()` in `js/soundboard-icons.js`). The panel controls stay hand-drawn
  strokes. The volume sliders are CSS-drawn (pill track, gold up to the knob,
  cabochon knob); `soundboard-ui.js` `paintFill()` mirrors the value into
  `--sb-fill` because WebKit has no progress pseudo-element.

### Adding a bundled sound

1. Put the file in `sound/`.
2. Add one entry to `SOUNDS` in `js/soundboard-manifest.js`, **in its group** (see "Panel order" below, PD-011): `id` (stable —
   it is the storage key), `src` (relative, e.g. `sound/foo.wav`), `icon`,
   `nameKey`, `defaultVolume`.
3. Add its icon to `ICONS` in `js/soundboard-icons.js` under that `icon` key (match the traced set: silhouette + line-work, `currentColor`). For a new drawing, put a source SVG with `silhouette` and `linework` / `linework-solid` layers on the 24px grid in `img/soundboard-icons-source/` and paste the pair that `node scripts/trace-soundboard-icon.js img/soundboard-icons-source/<name>.svg` prints.
4. Add the `nameKey` string to `data/i18n.json` in both `en` and `ru`.
5. The panel grid is four columns wide and fills from the manifest order, so the
   manifest order is the panel order, with no other change. Run
   `node --test tests/soundboard.test.js`, which checks the file exists, the
   icon is unique, and both strings are present.

### Panel order

The panel is sorted by meaning: each row of four is one group, and the row is
the only grouping UI (no headings, dividers or captions — icons stay
caption-free, PD-011). Today: row 1 fire and blasts (torch, bonfire, distant
blast, blast with debris), row 2 creatures (golem, hawk, crows, owl), row 3
signals and doors (thunder, church bells, door knock, door creak), row 4 something approaching (footsteps, portal hum; an incomplete last row is fine: the grid fills in manifest order). A new
sound is inserted into its group, never appended; when a group outgrows its row
the rows are regrouped (stored levels are keyed by `id`, so reordering never
touches saved volumes). `tests/soundboard.test.js` pins the order by icon.

## Local persistence

`js/safe-storage.js` (`SafeStorage`) is the one boundary between `js/app.js`
and `localStorage` — see [.claude/rules/browser-state.md](../.claude/rules/browser-state.md)
for the read/write/migration contract. `LS_KEYS` (top of `js/app.js`) is the
full list of persisted keys: language, lists, environment-to-list
membership, the storage-notice dismissal flag, Prep's multi-prep store (see
"Prep multi-prep model" above) and its hint / item-view flags, the Battle Points
character count, and the global soundboard levels (see "Global soundboard").
The Journey editor keeps its own four `dhcodex_journey2_*` keys
(`js/journey2-store.js`) and the device-wide `dhcodex_motion` preference
(`js/motion-pref.js`) outside `LS_KEYS`; the retired `dhcodex_journey_regions` /
`dhcodex_journey_sanctuaries` keys are no longer read or written. See
[.claude/rules/browser-state.md](../.claude/rules/browser-state.md) for the full
list and contracts. Nothing is synced between browsers or devices, and the only
things that leave the browser are explicit: the Journey JSON backup, the Journey
player link, the Prep share link and the print. `persist()`/`persistRaw()`/`persistBatch()`
in `js/app.js` wrap `SafeStorage`'s write functions and centralize
write-failure reporting (`reportStorageWriteFailure()`).

## Pure utility modules

Each of these is dependency-free, loadable in both a browser `<script>` tag
and plain Node, and has its own `tests/*.test.js` file that imports it
directly rather than driving it through the DOM:

| Module | Owns |
| --- | --- |
| `js/safe-storage.js` | localStorage read/write/migration/sanitization |
| `js/route-utils.js` | hash parsing, building, and safe decoding |
| `js/list-utils.js` | list name normalization and rename resolution |
| `js/search-index.js` | environment search record building and matching |
| `js/prep-utils.js` | Prep default shape, prep lifecycle (add/switch/remove prep, title resolution), selection toggling, search/Tier/Type/Category/Source filtering, recommended-group ordering and the bulk-add of recommendations |
| `js/prep-reorder-utils.js` | Prep manual ordering: `moveId`/`insertId`, `resolveSlot`/`slotGeometry` (virtual insertion slots over the rendered grid), `keyboardTarget`, `autoscrollDelta` |
| `js/freshcutgrass-utils.js` | FreshCutGrass encounter URL encoding and the supported-adversary compatibility gate (`isFreshCutGrassSupported`, PD-014) |
| `js/potential-adversary-utils.js` | Potential Adversaries parsing/alias/family resolution (incl. the Bandits → Jagged Knife rule), canonical-name catalogue matching, per-environment recommendation index, recommendation provenance aggregation |
| `js/battle-points.js` | Battle Points base budget, per-type cost, automatic/manual adjustments, number formatting |
| `js/random-environment-utils.js` | Random Environment card's Tier-badge derivation and pool pick |
| `js/catalog-progressive.js` | Catalogue "Show more" batch sizing |
| `js/prep-share-utils.js` | Prep share-link payload encoding / decoding / normalization |
| `js/motion-pref.js` | the "Static effects" preference (`MotionPref.load/save/isStatic`) |
| `js/journey2-*.js` (every module except the DOM-bound `journey2-view.js`; the two FX modules have a pure core and a DOM part) | Journey rules and projections: geometry, model/history, store, biome tint, player projection, print model, share codec, locate, shadow marks, route planner, environment deal, encounter roll |

## Build and deployment flow

```
node --test tests/*.test.js         # unit tests for every pure module + validator
node scripts/validate-data.js       # semantic validation of everything under data/
node scripts/build.js               # copy-only: index.html, css/, js/, data/, img/, sound/, favicons, .nojekyll → dist/ (nothing else)
node scripts/version-assets.js      # computes UI/data content hashes (plus one per favicon / the logo), writes them into dist/index.html
node scripts/check-asset-versioning.js  # re-derives every hash, fails on any mismatch or a hand-written ?v=
node scripts/check-unlisted-build.js    # fails if dist/ regresses the public-but-unlisted model
node scripts/check-journey2-build.js    # fails if Journey development material is in dist/ or a Journey runtime file is missing
```

This is exactly the sequence `.github/workflows/deploy.yml` runs on every
push to `main`; `dist/` is then published to GitHub Pages. See
[.claude/rules/build-and-deploy.md](../.claude/rules/build-and-deploy.md)
for the conventions that keep this pipeline correct, and
[docs/product-decisions.md](product-decisions.md) PD-003 for why the build
stays copy-only.

## Artwork Lab V3 (dev-only)

`lab/artwork-v3/` is a standalone comparison page for Catalog and Prep artwork strategies (A current biome, B archetype first, C context adaptive). It is excluded from `dist/` (`lab/` is not in `scripts/build.js`'s top-level runtime set), linked from nowhere, and decides nothing — see [research/catalog-prep-artwork-lab-v3.md](research/catalog-prep-artwork-lab-v3.md). It never boots `js/app.js`: `prod-bridge.js` reads app.js as text, extracts `cardHtml`, `envPickerRowHtml`, `artBiome` and their helpers by name, and runs them in a private scope, replacing only `biomeArtHtml` / `prepEnvThumbHtml` — so a drift in those production functions shows up in the lab (and in `tests/artwork-lab-v3.test.js`) at once. `lab-core.js` is the pure part (strategies, crop maths, statistics, export); `context-review.js` is lab-only review data and is never read by the app. The lab stores only under `labv3:*` keys. `scripts/artwork-lab-v3-stats.js` and `scripts/shoot-artwork-lab-v3.js` regenerate `docs/research/artwork-lab-v3/`.


## Semantic Artwork Reuse Lab (dev-only)

`lab/semantic-reuse/` is a standalone research page that tests whether *regions* of the 28 archetype masters (`img/cover-archetypes-source/`) could stand for more environments than the whole pictures do. It is excluded from `dist/` (neither `lab/` nor `docs/` is in the top-level runtime set), linked from nowhere, and decides nothing — see [research/semantic-artwork-reuse-lab-v1.md](research/semantic-artwork-reuse-lab-v1.md). It reuses `lab/artwork-v3/prod-bridge.js` to draw the real card and picker row. `lab-core.js` is pure (region bounds ↔ pixels, editor view transforms, context framing, resolution viability, coverage, the versioned export); `data.js` is the curated research data (regions, environment mappings, the 28-source scan) and is never read by the app. The lab stores only under `labsr:*` keys. `scripts/semantic-reuse-lab.js` rebuilds the inventory, baseline, lab-only derivatives (`lab/semantic-reuse/derivs/`) and `stats.json` / `review-export.json`; `scripts/shoot-semantic-reuse-lab.js` the screenshots. It adds no registry entry, no environment record and no taxonomy change.

## Test and validator ownership

| Concern | Lives in | Covered by |
| --- | --- | --- |
| Environment/region/adversary/item/journey/i18n schema | `scripts/validate-data.js` | `tests/data-validation.test.js` |
| Asset content hashing | `scripts/lib/asset-versioning.js` | `tests/asset-versioning.test.js` |
| localStorage read/write/migration | `js/safe-storage.js` | `tests/storage.test.js` |
| Hash routing | `js/route-utils.js` | `tests/routing.test.js` |
| List rename resolution | `js/list-utils.js` | `tests/list-rename.test.js` |
| Environment search index | `js/search-index.js` | `tests/search-index.test.js` |
| Filter row steps around the current ribbon | `js/ribbon-flow.js` | manual QA only (layout) |
| Prep selection/search/filter logic | `js/prep-utils.js` | `tests/prep-utils.test.js` |
| Prep manual ordering (geometry, id moves, keyboard targets, autoscroll) | `js/prep-reorder-utils.js` | `tests/prep-reorder-utils.test.js`, `tests/prep-manual-order.test.js` |
| FreshCutGrass URL encoding | `js/freshcutgrass-utils.js` | `tests/freshcutgrass-utils.test.js` |
| Potential Adversaries parsing, catalogue matching, recommendation aggregation | `js/potential-adversary-utils.js` | `tests/potential-adversary-utils.test.js`, `tests/prep-recommendations.test.js` |
| Battle Points calculation | `js/battle-points.js` | `tests/battle-points.test.js` |
| Initial loading shell lifecycle | `js/app.js` (`beginInitialLoading()` etc.) | `tests/loading-state.test.js` |
| Random Environment card Tier badge/pick | `js/random-environment-utils.js` | `tests/random-environment-utils.test.js` |
| Soundboard manifest, stored levels, audio engine races | `js/soundboard-manifest.js`, `js/soundboard-engine.js` | `tests/soundboard.test.js` |
| Prep share links | `js/prep-share-utils.js` | `tests/prep-share-utils.test.js` |
| Catalogue progressive loading | `js/catalog-progressive.js` | `tests/catalog-progressive.test.js` |
| Static-effects preference | `js/motion-pref.js` | `tests/motion-pref.test.js` |
| Journey model, projection, print, share, route, locate, shadow marks, FX, store, build guard | `js/journey2-*.js`, `scripts/build.js` | `tests/journey2-*.test.js`, `tests/journey-*.test.js`; real-browser checks under `scripts/journey2/` are run by hand, not in CI |

Run all of them with `node --test tests/*.test.js`.

## Journey 2 map editor (`#/journey`, Phase 1; Phases A, B and C below)

> **Reading this section.** "Journey 2" is the retained internal name of the one public Journey page (`#/journey`); public text just says "Journey". The bullets below were written phase by phase (Phase 1, A–H, later PD-0xx decisions) and later phases amend earlier ones — where two statements differ, the later PD in [product-decisions.md](product-decisions.md) wins. Section text that says `#/journey2` describes that same route under its pre-cutover address.

**Gameplay state vs. presentation.** Journey keeps these apart on purpose:

- *Campaign state* is the saved map **document** (`js/journey2-model.js`; stored under `dhcodex_journey2_map`, the JSON backup): batches and tiles, `playerVisibility` (Fog of War), Soul Echoes, sanctuaries and their names, destroyed sanctuaries, the party marker, and `shadowMarks`. It changes only through model commands and carries Undo/Redo. The player link (`Journey2Share`) and the print (`Journey2Print`) are derived from it through the pure player / print projections (`js/journey2-projection.js`), which is where Fog of War is applied: unrevealed cells and GM-only data are absent from what players or the printer receive.
- *Presentation* never alters that document: the Shadowblight living shadow, the torn holes and Nebula, the ruin fire and smoke, the Echo Resonance animation, Biome Tint, Sepia, the fog hatch and the camera. FX modules read cell lists and the camera and write nothing to the document, storage or history. Their quality, throttling and still-frame fallbacks (reduced motion, the "Static effects" switch, WebGL context loss) change how the map is drawn, never what it contains. View preferences (`dhcodex_journey2_ui`, `dhcodex_motion`) are separate from campaign state.
- Consequently the print draws no FX (it draws the Shadowblight X and skull glyphs and static icons for a collected Echo and a destroyed sanctuary), and the player page, which has no storage, runs the same FX code over a synthetic document rebuilt from the link.

**Platforms.** The GM editor is not mounted on a touch-only device (`journeyUnsupportedHere()` in `js/app.js`, `(pointer: coarse) and (hover: none)`, PD-048): an explanation page is shown and no `dhcodex_journey2_*` key is read or written. The player page (`#/map/<link>`, PD-052, PD-067) is phone-first and mounts the same view in `playerMode`.

**Backup.** `Journey2Model.serializeBackup()` produces the versioned document (`bacchus-atlas-journey-map-<date>.json`). The editor has no toolbar Export/Import button: export is offered by the conflict / save-failed / storage-unavailable banners and as a "download first" step before "Clear the whole map…", and import by the unreadable-map banner (the original "full GM JSON backup" of PD-016 predates the removal of the Backup menu). Dev scripts reach it through `Journey2View.debugApi()`.
- **Route cutover (Phase G, PD-029).** The public canonical route is `#/journey` (+ `#/journey/env/:id`), route name `journey`,
  rendered by `renderJourneyPage()` → `Journey2View.mount()`; `render()` unmounts the view on every other route and an overlay
  open/close (same base route) only calls `syncDetail()`, so the editor is never remounted by it. `#/journey2[/env/:id]` is parsed by
  `RouteUtils.parseRouteHash()` as a legacy alias (same shape as `#/session-prep`): `canonicalHash` makes `readCurrentRoute()` repair the address with
  `replaceState` — no extra history entry, no loop. Player Preview, Print Preview and sanctuary overlays are transient editor modes, not routes.
  The old standalone generator page (`renderJourneyPage` V1, panels, saved `dhcodex_journey_regions/_sanctuaries` state, the V1/V2 switch) is removed;
  the pure rolls (`rollHabitat`, `rollEncounter`, `rollSanctuary`, tables in `state.journey`) stay behind `journey2Generator`. Those two old keys are no longer read
  or written (data is left in the browser untouched; `SafeStorage` still has their validators). **Retained internal names:** `js/journey2-*.js`, `css/journey2.css`,
  `.j2-*`, `data-boot-route="journey2"` (index.html boot script matches both `#/journey` and `#/journey2`) and the four `dhcodex_journey2_*` storage keys, so
  campaigns saved before the cutover load unchanged. Section text below that says `#/journey2` describes that same route under its pre-cutover address.
- **Files (load order in `index.html`):** `js/journey2-geometry.js` (pure, UMD:
  measured lattice, cell ids, neighbours, validity, camera maths, readiness
  gate, glyph layout, the hex line behind fog strokes), `js/journey2-model.js`
  (pure: the map **document**,
  the editor **placement policy**, the command/transaction reducers, bounded
  Undo/Redo history, the "All N" footprint, quantity parsing, full-document
  validation for load **and** import), `js/journey2-projection.js` (pure: the
  **player projection**, Phase C), `js/journey2-store.js` (persistence
  over `SafeStorage`, storage injected), `js/journey2-view.js`
  (`Journey2View.mount/unmount`: DOM, transient pointer state, rendering),
  `css/journey2.css` (scoped to `.j2`, `body[data-route="journey"]`, the
  print root). Data: `data/journey2/{map-template,map-anchors,symbols}.json`;
  raster `img/journey2/valloren-world.webp` (loaded only on this route). The raster is the crop+translate of two native panels plus one documented retouch that removes the printed download-pointer line (`scripts/journey2/retouch-credit-line.js`, PD-078).
  The model owns every rule; the view builds commands and never mutates a
  document. Both pure modules are `require()`d by `tests/journey2-*.test.js`.
- **Document** (`schemaVersion` 1, `kind` `bacchus-atlas.journey2.gm-backup`):
  `{ templateId, templateVersion, createdAt, updatedAt, batches[], tiles[], playerVisibility }`.
  A **batch** is one generated region copied *by value* from the generator
  (habitat + provenance, terrain, quantity, encounter rolls, rumor roll,
  notes — kept in the document for already-saved maps but no longer shown or
  edited, PD-019); a **tile** is `{ id, batchId, cell:"q,r" }`. Counts are derived
  (`remaining = quantity - placed`), never stored; occupancy is keyed by the
  canonical cell id (one tile per cell). Provenance is explicit: a chosen
  habitat/terrain/quantity is `source:"manual"` and carries **no** dice
  rolls; a rolled one keeps its rolls. The export/backup *is* this document —
  no raster, SVG or asset bytes; the template is referenced by identity.
- **Player visibility (Phase C):** `playerVisibility: { revealedCells: ["q,r", ...] }` is the
  one source of truth for Fog of War — never on a batch or a tile, no `hiddenCells`
  twin, kept sorted (numeric q then r) so serialization is deterministic. `[]` (the
  default) means every cell is hidden. A document without the field (an old or partial
  prototype) loads as nothing revealed; a present-but-malformed one is rejected whole.
  Only *foggable* cells count — inside the printed frame and not title/compass/scale
  furniture (`Model.isFoggableCell`, the same policy as placement).
- **Placement policy** (`Journey2Model.createContext().policy`) — the single
  rule for preview, commit, load and import: a cell must be structurally
  valid (`grid.isValid`, i.e. inside the printed frame) and must not overlap a
  template `decorativeAreas` rectangle (title, compass, scale/credit). The
  decorative cells stay *valid template cells* (counts and ids are untouched);
  terrain simply cannot be placed there. Water, coast and fixed-marker cells
  are allowed. Markers and labels are protected by the **renderer**:
  `Geo.layoutProofGlyph` keeps every glyph box clear of every protection rect
  and inside its hexagon. The view never withholds or shrinks
  a glyph: when no clear box exists (a hex beside a sanctuary icon) it falls
  back to `Geo.layoutCenteredGlyph` — the standard position and natural size,
  drawn over the printed artwork (marker clicks win by hit-testing, not by
  drawing). The shadowblight X is never part of the glyph layout: the glyph is
  placed as in any hex and the X is drawn on top of it at the top of the
  hexagon. `tests/journey2-model.test.js` proves the clear-box rule over
  every allowed cell and symbol.
- **Commands** (`createBatch`, `place`, `move`, `returnTile`, `deleteBatch`, `setNotes`, `setCellsRevealed`)
  carry every generated value (ids, cells, timestamps), so Redo replays the
  same transaction and never re-rolls. `place` is atomic (all N or nothing).
  `View.dispatch()` is the one path for UI and tests: cancel any drag →
  `Model.apply` → history → persist → repaint.
  A no-op returns the same document reference and records nothing.
  `deleteBatch` removes the batch and all its tiles atomically (one Undo entry).
  `setCellsRevealed { cellKeys, revealed, at }` reveals or hides cells: duplicate and
  invalid keys are ignored, a command that changes nothing is a no-op (same document,
  no history), and it replaces only `playerVisibility` — batches and tiles keep their
  array identity. `Model.getRevealedCellSet(doc)` / `isCellRevealed(doc, key)` expose a
  per-document cached `Set`; the view never re-parses the array.
- **Region shape rules (Phase A, in the model):** all placed tiles of one batch
  must form one edge-connected component over the six axial neighbours
  (other batches never count). `place`, `move` and `returnTile` fail with
  `disconnected-region` otherwise; the view's preview calls the same
  `Model.checkPlacement()` so preview and commit never disagree. A region that
  is *already* split (an old save) stays usable under a non-worsening rule: an
  edit may keep or reduce the number of components but never increase it; once
  the region is connected the strict one-component rule applies.
  Enclosed empty cells are detected by `enclosedHoles()` / `holeCounts()`
  (flood fill of the batch's bounding area + 1 from its outer ring; only that
  batch's tiles are barriers; pure axial maths, so map edges never give false
  holes; only placeable cells are counted). A hole is a **warning**: a toast
  after the edit and a persistent badge on the card, never a refusal.
- **Generated values are immutable:** the generator is one fully random roll
  (`journey2Generator.roll()`, no arguments); the only commands that touch a
  batch after creation are `setNotes` and `deleteBatch`. No raw dice are shown
  (the stored `rolls`/entry pairs are provenance only).
- **Rail / panel / map bar / cards (view, PD-057):** the map fills the stage. An always-visible **rail** (`.j2-rail`, 72px) and the **panel** (`.j2-side`, 340px) float over its
  left edge inside `.j2-sidewrap` (a flex row with `pointer-events: none` on the wrapper); collapsing fades the panel out (`inert`, taken out of flow) and leaves the rail.
  `--j2-inset-left` (CSS) and `sideInset()` (JS) are the strip they cover. The rail's buttons are the real tools — `data-j2-party`, `-route-plan`, `-echo-locate`, `-fog-tool`,
  `-outline`, `-print-open`, `-share-link`, `-mode-toggle`, the side toggle and the Campaign menu button — built by `railBtn()`; the one delegated click handler (`onRootClick`) serves
  them and the state code writes to them directly (there are no mirrored proxies and no `syncRail`). `applyPreviewChrome()` shows / hides them per mode and `syncSideToggle()` keeps the
  toggle's icon, name and `aria-expanded` in step with the language and the panel state. The panel is title, the **GM | Players** segment (`data-j2-preview-back` / `data-j2-preview`,
  `aria-pressed` = the mode), the preview note, New region and the Hex stock; the GM-only whole-campaign actions are the rail's Campaign menu (`data-j2-menu="campaign"`, the shared
  `openMenu` machinery; an action closes it) and the **Display** menu (`data-j2-menu="display"`: Biome colors, Sepia map, Regions — visible in every mode, PD-066). Undo / Redo / zoom / Fit are the floating `.j2-mapbar`. `onToolHotkey()` (called from `onDocumentKey`) maps
  P / R / E / V / [ by `event.code` to a click on the rail button. `focusTool()` focuses the Players switch when the panel is collapsed and the owning rail button (Campaign or Display) for a closed menu's item.
  Player page (`playerMode`): the panel is the same `.j2-side` showing only the title (`.j2-about`) and the legend (`.j2-legend`; the rest is `display: none`) beside the rail, folded by a **Legend** rail tool (`data-j2-legend-btn`, key I, `aria-pressed` follows the panel; the GM's `[` toggle stays hidden). Open on a desktop, folded on a phone and up to 900px (`legendStartsFolded()`, never stored). The zoom `.j2-mapbar` is the GM view's own horizontal bar (− / % / + / Fit, no history group), at `left: var(--j2-inset-left)` — one camera-control pattern on all three desktop screens. There is no header row and no floating chip (vertical space is for the map). On a phone — ≤640px wide, or a short touch screen (`(max-height: 500px) and (pointer: coarse)`: a phone held sideways; one condition, `PHONE_MQ` in the view and the same media queries in `css/journey2.css`) — the rail is a bottom bar of labelled tools, the legend opens above it at the map's width, and only Fit stays in the map bar (a pinch zooms): one 44px button in the floating-panel skin at the bottom right, with one row above the bar kept clear for it — the legend sheet sits above that row, and with route details open too the two stack (`--j2-room` / `--j2-stack-*`) and each scrolls inside. The route chip is a fixed grid (icon · title · two text lines · Cancel above 900px; title+prompt, hint, full-width Cancel below) so it wraps the same with the legend open or folded. The collapsed state is
  stored via `store.loadUi/saveUi`, never in the document, and toggling never
  touches camera, selection or the active card. Cards are compact; exactly one
  (`activeBatchId`) is expanded (placement controls and, for a region with a biome, the Environments
  dropdown — see "Environments dropdown" below; Encounter and Rumor live in the
  Region Inspector); it is view state, not history. Zoom buttons use
  `Geo.ZOOM_STEPS` via `Geo.stepZoom()` (exactly 100% is a stop; Fit may land
  between stops); the readout is a button that resets to exactly 100%.
- **Region Inspector (Phase B):** `inspector = { batchId, tileId, source }`
  (`source` `'map'` | `'card'`) is transient view state next to `activeBatchId`
  and independent of it. The pure helpers live in `js/journey2-model.js`
  (`NO_INSPECTION`, `inspectTile`, `inspectBatch`, `syncInspection`,
  `inspectedTileIds`); the view calls them and never persists the result. One
  `<aside role="dialog" aria-modal="false">` is built once in `.j2-mapwrap`, a
  **sibling** of the scaled `.j2-world`, so it keeps its screen size at every
  zoom; `renderInspector()` fills it in place (it never replaces a node under the
  reader's scroll). Entry points: a plain click on a placed hex (`selectTile` →
  `openInspectorFromTile`, strong outline on that hex + soft `.j2-region-hl`
  outline on the whole region) and a card's Inspect button
  (`openInspectorFromCard`: soft outline only, no hex selected, works for an
  unplaced region). Positioning is `Geo.placeInspector()` (pure, tested): right
  of the hex, else left, above/below, else clamped; it avoids the *measured*
  rectangles of the sidebar/rail and diagnostics drawer and falls back to a stable top-right corner without an
  anchor or a bottom-centred panel at ≤900px. It is re-run from the camera `rAF`
  (pan, zoom, resize, Fit), a `ResizeObserver` on the panel, the sidebar's
  transition and after every render, never per pointer event. The selected hex is a protected area: when no side has room (small
  laptop windows) `ensureInspectorClear()` pans the camera by the least amount `Geo.panForInspector()` finds — never a Fit, never a zoom
  change, only when the inspector opens on a hex or changes height (not while the user pans). An in-place height change (terrain note,
  Hex Environment picker, Encounter roll output) never re-centres the panel on the hex: `positionPanel()` holds the top edge (relative to
  the anchor, clamped to the map area) while the height changes, so it grows downward, and `morphInspector()` eases the height
  (`.is-morphing`, 180 ms, instant under reduced motion); a camera move, another hex or a side change re-centres as before. The drawer's "New region" block snaps to
  fully shown / fully scrolled away after any scroll settles (`snapSideHeader()`), and a manual drawer toggle slides the camera by half the
  inset difference (`toggleSide()` → `animateCameraBy()`; selecting a hex or any automatic change never does). `syncInspection`
  runs after every document change (deleted region → closed; vanished anchor
  hex → dropped). Close paths: button, Escape (after menu and drag/armed
  placement), empty-map click (never a pan), deletion, import/replace, opening
  Diagnostics, unmount; focus returns to the
  opener (the card's Inspect button, or the map). When the inspector is anchored
  on a placed hex a footer (`[data-j2-insp-tile]`, outside the scroller) holds
  the one **Return to stock** button (`returnSelected`); the raw "Hex q,r" text is shown only
  while Diagnostics is on (it is a diagnostic detail, PD-020); there is
  no separate tile bar (PD-019). Pure coverage: `tests/journey2-inspector.test.js`.
- **Environment adapter (Region Inspector, PD-019/PD-020):** `app.js` passes the view
  `environmentsForBiome` (`journey2EnvironmentsForBiome`): the catalog
  environments whose `biomes` includes the region's biome, sorted tier → name in
  the current language, each with an `href` built by `envHash(id, { name:
  'journey2' })`. The view does not re-implement the matching or the order. It feeds only the
  Hex Environment picker; the former read-only "Suggested environments" disclosure was removed
  from the inspector, and region cards carry no environment list. Following a link is an ordinary hash change: `hashchange` sees only the
  suffix changed and opens the environment overlay without re-rendering the page. While any
  `.modal-overlay` is open, the view's document-level Escape handler stands down so Escape
  closes only the overlay.
- **Interaction state** (view-only, never persisted, never in history):
  `tr` = a stock drag, a tile drag or an armed click-to-place; `pan`;
  selection; the open Region Inspector; the fog tool, an in-progress fog stroke, the fog
  hover cell and Player Preview (see "Fog of War and Player Preview"). The "All N" footprint is rolled once per press
  (`randomFootprint(N, rng)`: random, connected, hole-free, never a straight line; PD-032) and frozen; near placed tiles the preview instead shows `fitFootprint(...)`, the shape that fills the notch under the pointer (PD-037, cached per document and anchor cell). A drag remembers
  the document it started on; release revalidates and a changed document
  cancels it. Escape, `pointercancel`, lost capture, a drop outside the map,
  route exit and any dispatched command cancel without touching state.
  "The map" is `insideViewport()`: inside the viewport rect, not under the overlay
  sidebar, and `document.elementFromPoint()` lands inside `.j2-viewport` — so any
  floating panel that covers the map (Region Inspector, sanctuary overlay, Locate
  popover) is outside the interaction area for drag/drop, with no hard-coded panel
  geometry; pointer-transparent decoration falls through. Opening an inspector from a
  card's Inspect button cancels an armed placement (inspecting and armed placement
  never coexist).
  Wheel/zoom during a drag recompute the preview with the *current* camera.
- **Fog of War and Player Preview (Phase C, PD-020):**
  - *Model.* Visibility is cell-based and lives only in `doc.playerVisibility` (see above);
    it is campaign data, so it is autosaved, exported/imported, validated and Undo/Redo-able.
    Generating, placing, moving, returning or deleting regions never reveals or hides a
    cell — fog belongs to map coordinates, so content moved into a revealed cell becomes
    visible and into a hidden cell becomes hidden.
  - *Tools (PD-034).* The GM toolbar has Biome colors and **Player Preview** (no veil toggle — PD-036); **Reveal** and **Hide** (`aria-pressed` toggles,
    mutually exclusive with each other, with armed/dragged placement and with the inspector) live in the
    Player Preview bar and exist only there. Activating a tool cancels armed placement and drags, closes
    the inspector and clears the tile selection; while one is armed a dashed GM-only outline marks
    every still-hidden placed hex (`renderFogGhost`, never in the projection or print); Undo/Redo work
    in the preview; pan, zoom and the sidebar are untouched. Leaving the preview or opening Print
    Preview turns the tool off. The camera is a stored view preference (`view` in `dhcodex_journey2_ui`), measured into `liveView` whenever the camera changes — never at save time, because when the page is left the route container is already collapsed and a centre measured then drifted the saved camera on every visit. Pressing the active tool
    returns to neutral. A stroke is one pointer press → release: each sampled cell is joined with
    the previous one by `Geo.cellLine` (so a fast drag leaves no gap), a cell joins a stroke once,
    pointer moves only collect cells and schedule one `requestAnimationFrame` repaint of the
    pending-cell / brush layer, and **release commits one `setCellsRevealed` command** — one Undo
    entry, one autosave. `pointercancel`, lost capture, Escape, Undo/Redo and route exit cancel
    the stroke without a history entry. Space (or the middle button; the right button too outside fog painting) pans instead of painting;
    the Space handler also covers a focused fog toolbar button so it never presses it. Cells under
    the overlay sidebar or outside the map are not paintable (no click-through).
    Priority: dialog > Player Preview > an existing drag/pan > armed placement > fog tool >
    neutral selection/inspector. Escape: menu → stroke → drag/pan/armed → Player Preview → fog
    tool → inspector.
  - *GM render.* The GM always draws every generated tile (`renderTiles` never reads visibility).
    The fog is one `<path>` of all hidden foggable cells in `<g data-j2-g="fog">`, filled with a
    shared hatch pattern, above the tiles and below the selection/region outlines and the placement
    preview, plus a very faint outline of the revealed cells; it is rebuilt only when the
    visibility object or the mode changes. The veil is translucent and covers the whole base map
    (printed labels and sanctuary icons included — no mask or cut-out since PD-024), so the base map
    is never modified. The veil is drawn only in Player Preview; the GM view never draws it (PD-036).
  - *Player projection.* `Journey2Projection.buildPlayerProjection(doc)` (pure, DOM-free) returns
    `{ version, revealedCells[], overlays[{ q, r, symbolId, dots, blightMark }] }`: only generated
    tiles in revealed cells, reduced to what is drawn — no region/tile ids, Encounter, Rumor, notes,
    environments, selection, warnings or diagnostics. Filtering is a **data** rule: a tile in a
    hidden cell is simply not produced (no veil-over, no opacity, no hidden DOM).
  - *Player Preview.* A temporary read-only render of that projection, not a saved document: it
    first cancels the tool/stroke/placement/inspector/menus, then swaps the content of the same left panel (PD-040: GM controls, New region and the stock give way to a "Player Preview" flag,
    the hint, the brush, Print and **Back to GM**; the panel, its Undo / Redo / zoom / Fit row and its collapse state stay), hides the diagnostics layers, empties the GM tile layer and draws
    `overlayMarkup(projection overlays)`; fog uses the stronger `j2-fog-player` texture (static,
    translucent, no blur or animation). Pan, zoom and Fit still work. Undo/Redo, tile clicks and
    Delete are ignored. Back to GM (or Escape) keeps the camera as it is (GM view and preview are one screen, PD-040) and returns
    to neutral — nothing is reopened or re-selected, no history entry, no document change. It never
    persists across reloads. Import/reset ends the preview, the tool and any stroke.
  - *Reuse by printing.* Built in Phase F — see "Journey 2 player map print (PD-028)" below. It calls
    `buildPrintProjection` (via `Journey2Print.buildPrintModel`) and the shared `overlayMarkup(entries)`; it never clips the screen,
    CSS-hides the GM render, clones the interactive DOM or depends on scroll or sidebar state.
  - *Accessibility.* Tools are real buttons with `aria-pressed` and a text + icon status chip
    ("Reveal tool active · Hold Space and drag to pan · Esc"); brush shape and glyph differ for
    Reveal (solid ring) and Hide (dashed outline, slash); entering/leaving the preview and a
    finished stroke ("N hexes revealed/hidden", once) are announced through the live region; the
    preview swaps the keyboard hint so it names no editing keys; the SVG overlay is
    `aria-hidden`, so no generated content of a hidden cell is in the accessibility tree.
  - *Coverage.* `tests/journey2-fog.test.js` (pure + source guards; the old browser fog checks were removed).
- **Storage:** exactly four keys, all `dhcodex_journey2_*` (`js/journey2-store.js`):
  `map` (the document, fog included), `map_recovery` (raw text of a map that failed
  validation), `map_previous` (the map an import replaced), `ui` (view preferences:
  sidebar collapsed state, Biome colors, the camera and Player Preview — never the active tool, Player Preview, hover
  or a stroke). Nothing else is
  read or written; legacy Journey, Prep and unrelated keys stay byte-identical.
  A document that fails validation is **never** replaced by an empty autosave:
  `load()` reports `corrupt`, the raw text stays under its own key and is
  copied to `map_recovery`, edits are locked until the user imports a backup or
  explicitly starts an empty map. `save()` reports the real outcome; "Saved"
  is shown only after a successful write.
  **Multi-tab write protection** (PD-053): the store remembers the raw text of
  the map key it last read or wrote and `save()` returns `reason: 'conflict'`
  (nothing written) if the key differs; the view re-checks before every edit,
  Undo/Redo, import and Start-empty, and on `storage` (map key only) / `focus`
  events, then pauses editing with a sticky banner (Export + Reload). This is a
  read-then-compare, not an atomic transaction: two tabs writing in the same few
  milliseconds can still race, after which both tabs are warned. Committed edits are written
  immediately. Undo history lives in memory only: it survives
  re-renders and language switches but **not** a route change or reload; the
  map itself always does. Import validates the whole document first, requires
  confirmation when replacing a non-empty map, writes the recovery copy only
  after confirmation, and clears the Undo history (so Undo can never combine
  two documents).
- **Lifecycle:** `render()` calls `renderJourney2Page()` on the route and
  `Journey2View.unmount()` on every other one. A re-render (language switch) only re-localizes the live mount, so
  camera, selection, sidebar scroll and unsaved text survive; stock cards are
  updated in place (never re-created mid-drag). Teardown releases listeners —
  including the two document-level ones (Escape, Undo/Redo, both ignored while
  a text field or dialog is active) — ResizeObservers, rAF, fetches, blob URLs,
  dialogs, the print root. A late load checks `disposed`.
- **Generator integration:** `journey2Generator` in `js/app.js` is a thin
  adapter over the *existing* `rollHabitat`, `rollEncounter`, `rollDie` and
  `state.journey` tables (no copy of any table). `roll()` takes no arguments
  and rolls everything (d20 habitat, d12 size = the quantity, d8+d6 encounter,
  d4 terrain, d100 rumor). `describe(batch)` returns display text (no dice
  sums) from the same tables.
- **Diagnostics:** the Phase 0 inspector (calibration grid, control cells,
  markers, protection areas, proof overlay, print proof) is a secondary
  drawer, closed by default. The toolbar's Backup and ⋯ buttons were removed, so there is
  currently no on-screen entry point: the dev scripts reach Export and Diagnostics through
  `Journey2View.debugApi().runAction('export' | 'diagnostics')`; Import still works through the
  hidden file input and the corrupt-map banner.
- **Dev pipeline (not shipped):** `scripts/journey2/` — `prepare-map.js` / `prepare-symbols.js` (asset preparation), `verify-hex-stock-art.js`, `verify-shadowblight-state.js` and `lib/*-checks.js` (real-browser checks; run with `J2_BROWSER_CHANNEL=chrome` to use an installed Chrome). The Stage 0/1 template-build, calibration, packaging and browser-verify harnesses were removed; `data/journey2/map-template.json` is the shipped result.
- **Prepared-map connectivity and region boundaries (PD-021, PD-024):**
  - *Two independent rules.* Region connectivity (`Model.regionConnectivity`: one batch is one edge-connected
    component) and **prepared-map connectivity** (`Model.topologyCheck` / `preparedMapConnectivity` /
    `preparedMapComponentCount`: the components of ALL placed cells across all batches, six axial neighbours,
    a full edge only). A command must satisfy both; neither replaces the other.
  - *Non-worsening rule.* An ordinary `place` / `move` / `returnTile` needs `after <= max(1, before)`
    components. A later region must therefore share an edge with ANY placed tile
    (`detached-prepared-map`), a move or return may not cut the map (`would-split-prepared-map`), an
    already split (legacy / separate-area) map stays editable, and an edit may keep or reduce the count but
    never raise it. The first region of an empty map is exempt. `validateDocument` never enforces any of it
    (old saves, imports and separate areas load as they are).
  - *Start separate area.* The only override is the transient command flag `allowDetached: true` on a `place`
    for a batch with nothing placed; `topologyCheck` accepts it only when exactly one new component appears
    (the candidate is internally connected, checked before). `Model.checkPlacement(...)` returns
    `{ cells, connected, attached, attachCode, separateEligible, valid }`; `separateEligible` is true only when
    the sole failed rule is `detached-prepared-map`. The flag is never stored (not on the batch or document,
    not in history entries, backups or `localStorage`); topology is re-derived from coordinates after a reload.
  - *View flow.* The preview has three states: valid (`is-ok`), invalid (`is-bad`) and detached
    (`is-detached`: amber dashed outline + a broken-link marker per cell + a tooltip with
    `journey2_detached_hint`, never colour alone). Releasing/clicking a detached candidate calls
    `confirmSeparateArea`, which freezes ids and cells at that moment, opens a real `<dialog>` (focus on
    Cancel, returned to the originating handle on cancel) and, on confirm, commits exactly those tiles with
    `allowDetached` (one history entry; Undo removes it, Redo replays the snapshot with no dialog).
    `detachedConfirm` is transient. There is no per-card control. Move/return failures use
    `journey2_reason_move_split` / `…_return_split`; the delete dialog adds `journey2_delete_splits` when
    `Model.deleteTopology(doc, batchId)` reports `after > before` (a bridge region can always be deleted;
    `deleteBatch` also returns `topology: { before, after }`).
  - *Boundaries.* `Model.regionBoundarySegments(doc, ctx, visible?, foggable?)` returns deduplicated edges
    `{ cell, dir, kind: 'outer'|'divider' }` (`dir` = index in `NEIGHBOR_DELTAS`; `Model.canonicalEdgeKey` is the
    side-independent key). Same-batch neighbours draw nothing, an empty or off-map neighbour an outer edge, a
    different batch exactly one divider; split legacy regions and enclosed holes get their own outlines.
    `grid.cellEdge(q, r, dir)` returns the two world corners of an edge (corner `dir-1`, corner `dir`);
    `Geo.chainEdgeSegments` joins segments into polylines and `Geo.polylinesPath` makes one stroke-only
    `<path class="j2-perimeter">` (2.8 world px, ~2.8x the 1 px hex outline). Boundaries are derived on every
    render and never stored.
  - *Layers* (all inside the `aria-hidden` overlay, `pointer-events="none"`): tiles → player overlays →
    `perimeterPlayer` (the projection's safe edges, Player Preview only) → fog veil → `perimeter` (the
    complete GM boundary, normal GM mode only; above the subtle GM fog state) → fog-stroke feedback → grid
    / markers → selection → placement preview. `renderPerimeter()` runs from every `renderTiles()` (place,
    move, return, delete, Undo/Redo, import, reset) and redraws only when `doc.tiles`, the visibility or the mode
    changed; recomputing boundaries is never a history entry or a live-region announcement.
  - *Player safety.* `buildPlayerProjection(doc, ctx)` (version 2) carries `perimeter`: an edge exists only
    where its tile's cell AND the cell on the other side are revealed (a neighbour the fog never covers —
    off-map or furniture — needs only the tile). A revealed cell next to an unrevealed one draws nothing, so a
    line never ends falsely and never reveals a hidden region; no region ids are present. The future print
    renderer reuses the same projected segments.
  - *Fog and the base map.* The fog veil is a translucent pattern over the WHOLE base-map image: there is no
    mask and no rectangular cut-out around the printed MARROGATE / HORIZON labels or the fixed sanctuary icons
    (`fogMaskRects` is gone); the base-map asset is never modified. Tuned at 67 / 100 / 150 %.
- **Soul Echoes (PD-022):**
  - *Document.* Optional `doc.soulEchoes = { anchorIds: [...], collectedAnchorIds: [...] }` (PD-030 added the collected list; <= `Model.MAX_SOUL_ECHOES` = 9 distinct
    sanctuary stable ids, sorted). `validateSoulEchoes` treats a missing object as "none" (so `schemaVersion`
    stays 1 and old saves/backups load) and rejects more than nine, non-sanctuary ids (destinations included),
    unknown fields and malformed values as a whole. `createContext` exposes `ctx.sanctuaries`
    (`{id, x, y}`, west to east) and `ctx.sanctuaryIds` from `map-anchors.json`; `isEmptyDocument` counts Echoes
    (so importing over a map that only has Echoes still asks for confirmation).
  - *Command and planner.* `setSoulEchoes { anchorIds, at }` replaces the whole set (`[]` = remove all),
    touches nothing else and is a `noop` for an equal set; history is whole-document snapshots, so Undo/Redo
    is free and Redo never re-rolls. `Model.planSoulEchoes(ctx, rng)` is pure (rng injected): nine equal-count
    west-to-east bands, one random sanctuary per band, bounded retries until the picks are far apart, not on
    one latitude and not collinear (thresholds are fractions of the sanctuaries' bounding box); it returns the
    best attempt if none passes, so the button never fails.
  - *View.* A toolbar group `[data-j2-echo-group]` (Place / Remove) — one-shot buttons, not a tool, so
    no transient state. `placeSoulEchoes()` plans once and dispatches one command (confirming first when
    Echoes exist); `confirmClearSoulEchoes()` confirms, then dispatches `[]`. `renderEchoes()` draws
    `<g data-j2-g="echoes" pointer-events="none">` (above `fogstroke`, below `select`; the marker — `ECHO_LIVE`, or the static `ECHO_SPENT` once collected, PD-071 — is inlined
    per Echo because CSS does not reach a `<use>` clone) and redraws only when `doc.soulEchoes` changed. Each
    marker is positioned from `ctx.sanctuaries[i]` — the icon's `x` and `top` edge minus `ECHO_LIFT` — never from
    a hex, so it sits right above the icon wherever the icon is.
  - *GM-only.* In Player Preview `renderEchoes()` empties the layer and `applyPreviewChrome` hides the group (with the rest of `[data-j2-gm-controls]`).
    `buildPlayerProjection` is a field whitelist with no Echo field, so Player Preview and the future print
    (which must keep drawing the projection only) cannot show them; `tests/journey2-soul-echoes.test.js`
    asserts this. The GM JSON backup does include them.
- **Destroyed sanctuaries (PD-070):**
  - *Document.* Optional `doc.destroyedSanctuaries = { anchorIds: [...] }` (<= `Model.MAX_DESTROYED_SANCTUARIES` = 5 distinct sanctuary stable ids, sorted). `validateDestroyedSanctuaries(v, ctx, errors, echoes)` treats a missing object as "none", rejects more than five, duplicates, non-sanctuaries, unknown fields and any id that also holds a Soul Echo (as a whole). `isEmptyDocument` counts them.
  - *Command and planners.* `setDestroyedSanctuaries { anchorIds, at }` replaces the set (`[]` = remove all), is a `noop` for an equal set and refuses an Echo id (`destroyed-with-echo`); `setSoulEchoes` refuses a destroyed id (`echo-on-destroyed`). `Model.planDestroyedSanctuaries(ctx, rng, exclude)` draws five at random from the sanctuaries not in `exclude` (the view passes the Echo ids) with a bounded retry for a minimum separation; `Model.planSoulEchoes(ctx, rng, exclude)` now takes the destroyed set and cuts its bands from the rest.
  - *Projection / print / link.* `buildPlayerProjection` carries `destroyedSanctuaries` (ids whose own hex is in the visible set, so the party light counts); `buildPrintProjection` keeps it (and, since PD-077, `collectedEchoes` too). `Journey2Print.buildPrintModel` puts `ruins: [{ id, x, y, glyph }]` (and `spent: [{ id, x, top }]`, revealed Collected Echoes) on every page its glyph box (`RUIN_BOX`) touches. `Journey2Share` format 5 appends the list after the Echoes (`encodeSnapshot(snap, ctx, version)` can still write the version-4 layout, which the legacy-format tests use); `snapshotToDocument` rebuilds `destroyedSanctuaries`.
  - *View.* `ruinFxMarkup(s)` draws one ruin on the screen map (the canvas effect, see "Destroyed sanctuary VFX"); `ruinMarkup(s, print)` is the still flat black-and-white drawing at the icon centre (the print; on screen only where canvas is missing). `renderRuins()` fills `<g data-j2-g="ruins">` (above `echoes`, below `select`) from the document in the GM view and from `playerProjection.destroyedSanctuaries` in Player Preview and on the player page, and shows the legend line only while one is drawn. `renderLegendItems()` applies the same rule to every other legend line on the player page (party = marker placed and shown; sanctuary = a printed sanctuary hex is revealed; Shadowblight = an X on a revealed hex; Soul Echo = `collectedEchoes` non-empty; terrain = a revealed tile with dots; unknown hex always), and `.j2-legend-list li[hidden]` must stay `display: none` because the list sets `display: grid`. `placeDestroyedSanctuaries()` plans once and dispatches one command (confirming first when some exist); `confirmClearDestroyedSanctuaries()` confirms, then dispatches `[]`.
- **Shadowblight reset and Clear map (PD-074):** two items at the end of the Campaign menu, both GM-only (the menu is the GM row). `updateShadowUi()` (called from `renderAll`) enables them: reset needs a non-empty `shadowMarks.added` or `suppressed`, clear needs `!Model.isEmptyDocument(doc)`. `confirmResetShadow()` dispatches the existing `setShadowMarks { added: [], suppressed: [] }` (one history entry; `afterDocChange` closes a stale Shadowblight bubble). `confirmClearMap()` runs two `openDialog`s, stores `store.savePrevious(doc)` (aborting if that fails) and calls `replaceDocument(Model.emptyDocument(ctx))`, which clears Undo and the transient tool state exactly like an import; it is not a model command and not undoable.
- **Hex Environment (PD-025, PD-033):**
  - *Document.* Optional `tile.environmentId` (`Model.isEnvironmentId`: `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, <= 64 chars). It is in
    `TILE_KEYS`, validated on load/import and copied by `validateDocument`; `move` spreads the tile so the id travels, `place` creates
    tiles with the id the view dealt (PD-033; optional, format-checked only), `returnTile` / `deleteBatch` drop it with the tile. Unknown-but-well-formed ids are preserved.
  - *Command.* `setTileEnvironment { tileId, environmentId | null }` (replace in one entry; same id is a no-op; the view only ever sends an id, never `null`).
  - *Automatic assignment (PD-033).* `placeTiles` calls `dealEnvironmentsTo(batchId, tiles)` once, before the single atomic `place`: pool = `hexEnvironmentList(b)`, used = this region's tiles' ids,
    result from the pure `Journey2EnvDeal.dealEnvironments({ pool, used, count, random })` (`js/journey2-env-deal.js`, loaded before the view; least used first, random among equals; the RNG is
    replaceable through the debug API `setDealRandom`). The ids are frozen into the command, so Undo/Redo replay them and Redo never re-rolls. An empty pool deals nothing.
  - *View.* `renderHexEnvironment()` fills the inspector's `[data-j2-i="hexEnvSec"]` only for `inspector.source === 'map'`; the list is
    `hexEnvironmentList(b)` = `environmentsFor(biome)` (the app.js adapter; none when overtaken) and rows reuse its `href`, so the
    overlay stays route-driven and the map is never re-rendered. The only control is *Change* (no Choose / Detach). The body is rebuilt only when its signature changes, so a focused link
    and the picker's scroll survive. `envPicker` is transient view state (cleared on any inspector change, Undo/Redo). There is no persistent map marker (product decision, F-02 of Journey audit 01: the hex shows no environment icon; assigned Environments are reached through the hex inspector, and a future biome-compatible auto-assignment may revisit this). `updateEnvTip()` reuses `[data-j2-tip]` for neutral hover.
  - *GM-only.* `buildPlayerProjection` builds overlays from an explicit field list, so `environmentId` can never reach Player Preview or
    the future print; `tests/journey2-hex-environment.test.js` asserts it.
- **Sanctuaries (PD-023):**
  - *Document.* Optional `doc.sanctuaries = { entries: [...] }`, one entry per sanctuary stable id (sorted), each
    `{ anchorId, name, trade, quirk, crisis, drive, politics: { rolls: [1-4 distinct of 1-7] }, size, population }`
    with every roll inside its own die (`Model.SANCTUARY_DICE`). `validateSanctuaries` / `validateSanctuaryEntry`
    treat a missing object as "none" (`schemaVersion` stays 1), and reject duplicates, non-sanctuary ids, bad rolls and
    unknown fields as a whole. `isEmptyDocument` counts them.
  - *Commands and planner.* `setSanctuaries { entries }` (replace all; `[]` removes all; noop for an equal set),
    `setSanctuary { entry }` (replace one existing — the reroll) and `deleteSanctuary { anchorId }`; all values are
    pre-rolled so Redo never re-rolls. `Model.planSanctuaries(ctx, roll)` is pure (`roll` injected): one entry per
    `ctx.sanctuaries`, re-rolling a duplicate name up to six times.
  - *Generator adapter.* `journey2Generator` (js/app.js) gains `rollSanctuary()` (plain numbers + name, from the same
    the book's sanctuary rolls) and `describeSanctuary(entry)` (the seven rows in the current language, via
    `SANCTUARY_ROWS` / `jText`). The view never copies the tables.
  - *View.* Toolbar group `[data-j2-sanc-group]` with one button (`generateSanctuaries()`); the screen-space overlay
    `[data-j2-sanctuary]` reuses the Region Inspector's panel class and `positionPanel()` (shared with
    `positionInspector()`), anchored to the open icon; `renderSanctuaryRings()` draws `<g data-j2-g="sanct"
    pointer-events="none">` (above `fogstroke`, below `select`) and redraws only when `doc.sanctuaries` or the open id
    changed. `sanctuaryAtScreen()` hit-tests the icon's `hitArea`; it is checked before the hex in both
    `onViewportDown` and `handleMapClick`. `sanctuaryOpen` is transient (never stored, never in history);
    `afterDocChange` closes it when its entry vanishes (delete, Undo).
  - *GM-only.* In Player Preview the ring layer is emptied, the group is hidden and `openSanctuary` refuses;
    `buildPlayerProjection` has no sanctuary field. `tests/journey2-sanctuaries.test.js` asserts all of this.
  - *Environments (PD-081).* An entry may carry `environmentId` (catalog id, optional) and
    `doc.sanctuaries.destinations = [{ anchorId, environmentId }]` holds the same for Horizon / Marrogate
    (`ctx.destinations` / `ctx.destinationIds`, kept apart from `ctx.sanctuaries`). `setSanctuaries { entries, destinations? }`
    replaces both (omitted `destinations` = kept); `setSanctuary` carries Reroll and Change; the new
    `setDestinationEnvironment { anchorId, environmentId }` is the destination reroll; every sanctuary patch goes through
    `withSanctuaries(doc, parts)` so none can drop the other half. The view deals the 56 + 2 ids from
    `environmentsFor('settlement')` with `Journey2EnvDeal.dealEnvironments` (no new dealer) and shows them in the
    overlay's `envSec` (`renderSanctuaryEnv`, picker row = the hex `envRowHtml(…, 'sancenv')`). GM-only like the rest.
- **Deployment note:** `scripts/build.js` copies everything not excluded;
  `docs/journey2-*` (handoff PDFs, review packages, evidence, stage ZIPs) are
  excluded and `scripts/check-journey2-build.js` fails the build if any of it
  — or a known Journey source file — appears in `dist/`. It no longer bans
  PDFs/ZIPs as a class.

### Journey 2 on phones: light raster and camera layer

A 4848x3185 world raster (about 62 MB decoded) is dropped by phone GPUs, which shows as black blocks while panning or after Fit. So on a touch screen (`(pointer: coarse)`) the view loads `template.lightAsset` (`img/journey2/valloren-world-light.webp`, half resolution, lossy) instead of `assembledAsset`; CSS still draws it at the full world size. Print Preview, the print pages and the proof tools always use `assembledAsset` (`fullRasterHref()`). On every device (touch and desktop alike) `.j2-world` carries `will-change: transform` only while the camera moves — a permanently promoted layer keeps the raster of the zoom it was promoted at and only resamples it, which made the sanctuary lettering and the map soft on desktop at 100% and in-between zooms (`.is-cam-active`, dropped 600 ms after the last move in `scheduleApply`, and never while a finger is down — `dropCamPromotion`; dropping re-rasters every tile, so a drag right after a zoom must still land inside the promoted window or it flashes black; `.j2-world` also has an opaque paper background so an undrawn tile is never black): a permanent hint repaints nothing but keeps a stale oversized layer, and no hint at all makes every drag frame repaint. A finger left after a pinch continues as a pan (`touchEnd`). The layer is promoted only on a pure pan: any frame whose scale differs from the previous one demotes it (`appliedScale` in `scheduleApply`), because a layer promoted while zoomed in keeps that high raster scale through a pinch-out — the whole map at several times its size exhausts a phone GPU and the entire page, UI included, goes black until the next tap.

### Journey 2 Locate Soul Echoes (PD-030)

- *Document.* `doc.soulEchoes = { anchorIds, collectedAnchorIds }`; `validateSoulEchoes` canonicalizes (dedupe + sort) `collectedAnchorIds`, treats a missing field as `[]`, and rejects a collected id that is not
  in the distribution (destinations and unknown ids included), a non-array, an unknown field, or collected without a distribution — the whole import is refused, never repaired. `emptyDocument` starts with both lists empty.
  `ctx.sanctuaries[]` now also carries `cellId` (the printed icon's mapped hex) for the "here" test.
- *Commands.* `setSoulEchoCollected { anchorId, collected, at }` (refuses `bad-anchor` / `no-echo` / `bad-collected`; the same state is a `noop` that leaves `updatedAt`). `setSoulEchoes` resets
  `collectedAnchorIds` to `[]` in the same command (a no-op only for the same set with nothing collected), so generate/remove is one Undo entry that restores the old distribution *and* collected state.
- *Pure module `js/journey2-locate.js`* (UMD, depends only on geometry): `SIXTEEN_DIRECTIONS` (the one table: `id`, English `abbreviation`, `abbrKey`, `labelKey`, `centerAngle`; no translated text),
  `bearingDegrees`, `directionForBearing`, `soulEchoCandidates(doc, ctx)` (distributed, uncollected, with geometry), `findNearestSoulEcho({ origin, originCellId, candidates, random, epsilon })`
  (`here` wins; ties within `NEAREST_TIE_EPSILON` draw once from the injected RNG), `locateSoulEcho({ doc, ctx, originCellId, random })` (returns only `{ ok, type, originCellId, targetAnchorId, bearing,
  direction }`), `animationPlan` (final angle ≥ 720 + bearing; short spin for "here"; direct with reduced motion) and `createLocateSession` (below).
- *Session and transient state.* `createLocateSession({ schedule, cancel, reducedMotion, onChange })`: `null → selecting → animating → result`, one pending completion guarded by a token, so a late
  callback after Choose another / Close / dispose is ignored; `dispose()` cancels without notifying. The view owns one session per instance plus `locateHover`, `locateNeedleStarted`, `locateRandom`;
  none of it is in the document, history, `store.saveUi`, backup or storage.
- *View.* Toolbar button `[data-j2-echo-locate]` in the Echo group (`aria-pressed` while active, `aria-disabled` + title + `sr-only` description when unavailable; hidden with the group in Player Preview and
  inert under Print Preview). `startLocate` closes menus/inspector/overlay/diagnostics, cancels drags/strokes/fog tool, clears the selection and leaves camera, sidebar and fog untouched. Starting Reveal/Hide,
  armed placement, the inspector or Player Preview calls `exitLocate({ quiet })`. **Selection priority:** dialog > print/player preview > active drag or pan > Locate selection > armed placement > Reveal/Hide >
  neutral inspection: `onViewportDown` never starts a tile drag while Locate is active (the click path runs), `handleMapClick` decides Locate before any sanctuary/tile hit-test and requires `foggable.has(cell)`
  (valid, non-decorative), `onViewportUp` ignores a release under the sidebar, Space/middle-button pans, Escape (after menu/stroke/pan/drag) leaves Locate. `paintLocate` draws the hover hex (dashed + star) and the
  origin hex on `<g data-j2-g="locate">`; `renderLocatePanel` paints the chip, the cursor class and the popover (a `.j2-region-inspector.j2-locate` dialog positioned by `positionPanel` beside the origin hex; text
  only after the result settles; `role=status` region; focus enters it on `result`, returns to the button on close). The needle is one CSS transition started by `startNeedle(plan)`.
- *Undo/Redo and stale results.* `afterDocChange` (dispatch, Undo, Redo) calls `syncLocate`: no Echoes → exit ("No Soul Echoes have been distributed."), no Available Echo while selecting → exit, a result whose
  `sig` (anchor + collected ids) differs from the document → exit as stale. `replaceDocument` (import / reset), `enterPreview`, `dispose` close it; nothing ever restores a result.
- *Sanctuary overlay.* `sanctuaryOpenable(id)` = has a generated entry **or** an Echo; `sanctuaryAtScreen`, `cycleSanctuary`, `openSanctuary` and `afterDocChange` use it. `renderSanctuaryPanel` shows the Soul Echo strip
  (`[data-j2-s="echo"]`, one `[data-j2-echo-collect]` button, label = next action) only for an Echo sanctuary; an Echo-only sanctuary hides the name button, tables and footer. `toggleEchoCollected` dispatches with `keepTransient`, so the
  overlay, its scroll position and the camera stay.
- *Projection isolation.* `journey2-projection.js` and `journey2-print.js` never read `soulEchoes`/`collectedAnchorIds`; tests assert it on the projection, print projection and print model.
- *Party marker (PD-045).* `doc.party = { cell, shown }` (optional on load; `Model.validateParty`; command `setParty`, one Undo entry per drop / drag / toggle). The light is DERIVED, never stored: `Model.getPartyLightSet(doc, ctx)` is the hex plus the neighbours on the map while the marker is shown, `Model.getVisibleCellSet(doc, ctx)` is `playerVisibility` ∪ that light (both cached per document state), and `buildPlayerProjection` builds `revealedCells`, overlays, perimeter and X's from the visible set and adds `party: { q, r } | null`; the print model copies it per page (`page.party`, black star drawn last by `printPageMarkup`). The view keeps one transient `partyDraft = { cell, placing, pointerId, from }` for a first placement (following the cursor) or a drag; `projectionDoc()` feeds Player Preview a document with the party at the draft cell so the light moves live, and `onViewportDown` tests `partyHitAt` / `partyDraft.placing` BEFORE the fog brush, tile drag and Locate / Route picks. `startLocate` / `startRoute` read `Model.getPartyCell(doc)` to skip the origin / point-A selection. The marker is `<g data-j2-g="party">` (topmost, pointer-transparent); its minimum on-screen size is re-applied by `scheduleApply` (`paintPartyMarker`).
- *Shadowblight control (PD-041).* A Locate result (`onLocateChange('animating')`) calls `openSeekers(originCellId)`: `Journey2ShadowMarks.createSeekerPlan({ doc, ctx, origin })` (pure; null when the map has no X and no unreleased skull, so no UI) returns every frame of the session as the canonical `{ added, suppressed }` pair. `stepSeekers(±1)` applies frame N through the `setShadowMarks` command against the **base document captured when the bubble opened**, so − is exact; the session is one coalesced Undo entry (the first + commits, later steps rewrite `entry.after`, step 0 pops it). `afterDocChange` → `syncSeekers` closes the control when `doc` is not the one the session produced (Undo, Redo, edit, import); leaving Locate / choosing another hex closes it through `onLocateChange`. The X's themselves are document state (`doc.shadowMarks`, a delta over the regions' implied marks: `Model.getShadowXSet` / `getPendingSkullSet`) and are drawn by `blightXMarkup` on a tile (`blightMark` from the displayed set, not from the batch) or alone on open ground (`floating` entries in `overlayMarkup`); the projection adds `shadowMarks` (revealed, tile-less cells only) and the print model per-page `marks`. The frame is `<g data-j2-g="seekers">`, the bubble a screen-space `[data-j2-seek]` positioned under the hex by `positionSeekers`. The planner moves in two passes per step (strictly-closer steps first, then a sideways slide for the X's still blocked) and returns `settled` (`arrived` / `blocked` / `limit`), which `seekSettledKey` maps to the disabled **+** tooltip.
- *Tests.* `tests/journey2-locate.test.js` (schema, command, history, bearing, sixteen sectors and boundaries, nearest, ties, here, plan, session lifecycle, isolation, view/i18n/docs guards);
  `scripts/journey2/lib/locate-checks.js` (real browser, runnable alone).

### Journey 2 Route Planner (PD-031)

`js/journey2-route.js` is pure (UMD, no DOM, storage or strings) and loads after the geometry module, before the view.
- **Graph.** Nodes are canonical `"q,r"` cell ids; a move is one of the six edge neighbours (`grid.neighbors`; corner contact is not adjacency). The view injects `isRouteableCell`
  (the editor's `foggable` set: valid, non-decorative), `getNeighbors` and `getTerrainRating` (`buildTerrainIndex(doc)`: each placed tile's region `terrain.value`; 0 for a cell in
  `ctx.sanctuaryCells` — a settlement; absent = unknown). The engine never reads Fog, Echoes, sanctuaries, Environments or Shadowblight.
- **Costs.** The cost of entering a hex: Fastest = its rating; Shortest = 1. The start is never charged, so costs are directional. Fastest enters only known-rating cells (the goal included);
  Shortest ignores terrain. `encounterExpectation(rating) = 1 - (5/6)^rating` (the one home of that formula) feeds only the statistics.
- **A\*.** Binary-heap open set, lazy deletion, closed set; heuristic = `hexDistance(cell, goal) * minStep` with `minStep` 1 for both strategies — or 0 for Fastest when `hasZeroCostCells` — admissible
  and consistent, so the first pop of the goal is optimal. Costs are compared with `ROUTE_COST_EPSILON` (1e-9), never `===`. Determinism: heap order is f, then h, then canonical cell order
  (`compareCellIds`: q, then r), and neighbours are visited in canonical order regardless of the injected order, so equal-cost alternatives resolve identically every time.
- **Failure.** `{ status: 'no-route', reason }`: `invalid-endpoint`; `unknown-terrain` (a Fastest miss while a geometric path exists — the engine re-runs Shortest to tell); `disconnected`.
- **Statistics.** `calculateRouteStats(cells, getTerrainRating)` over `cells.slice(1)`: `hexes`, `knownHexes` / `unknownHexes`, `complete`, `travelDays` and `expectedEncounters` (**null** when any
  entered hex is unknown — never a partial total), `knownDays` (explicitly partial) and `terrainCounts` (key 0 = settlement hexes). `planRoutes` computes both strategies at once;
  `effectiveStrategy` gives the preferred one or, when it has no route, Shortest (never a guessed terrain route).
- **State.** `createRoutePlanner`: null -> `select-start` -> `select-end` -> `result`, frozen snapshots, the selected strategy (default Fastest). The view owns one instance plus two transient flags
  (`routeDetails`, `routeHover`), recomputes an open result in `afterDocChange` (`syncRoute`) and exits it from every other map tool, Player Preview, import / reset and unmount. (`swap`,
  `chooseNewDestination` and `chooseNewStart` exist on the state machine; the UI uses only `chooseNewStart` for Escape.)
- **Rendering.** Two pointer-transparent SVG layers: `routeline` (per route: a pale halo, solid known segments, dashed unknown segments, and white chevrons on the selected route; above fog /
  perimeters / sanctuary rings, below the grid and controls) and `routemark` (A / B pins and the hover hex, on top). `routeLine()` shifts each route sideways by `ROUTE_GAP_PX / cam.scale` world px
  with mitred corners and returns a point-at-fraction used to anchor the bubble; `scheduleApply` repaints it on every camera change so the gap stays constant on screen. Bubbles are persistent
  screen-space `<button>`s in `.j2-route-bubbles` (a sibling of the viewport, so they never start a pan), positioned by `positionRouteBubbles()` (clamped to the map, nudged apart). The details
  popover `.j2-route` is hidden unless `routeDetails` (or there is nothing to draw). Everything is emptied in Player Preview; the print builders never import the route module.

### Journey 2 shareable player link (PD-052) — codec stage

`js/journey2-share.js` (`Journey2Share`, pure; loads after the projection, before the view) turns what Player Preview shows into a short link and back:
`buildSnapshot(doc, ctx, { lang })` -> `encodeSnapshot` -> deflate-raw + base64url -> `"1.<payload>"` (`createLinkText`), and
`openLinkText(text, ctx)` -> `unpackSnapshot` -> `decodeSnapshot` -> `snapshotToDocument` -> a **synthetic map document**. The snapshot is built from
`Journey2Projection.buildPlayerProjection`, so Fog of War, the party's light, revealed names and the collected-Echo rule are applied once, there; the
snapshot holds only revealed cells, one anonymous region number per revealed tile — one per CONNECTED REVEALED PATCH of a region (the projection's `region`, BUG-PLM-202: separated patches of one region get different numbers, so a decoded link never says they belong together; only which numbers are written changed, not the format) — X marks, revealed sanctuary names and collected Echoes on revealed hexes.
The synthetic document is fed to the unchanged projection / route code, so the player page draws what Player Preview draws and a route over it can
only know revealed tiles. Formats 1–4 are frozen (3 = 2 plus the region-icons flag, PD-062; 4 = 3 plus the sepia / biome-colors flags in bits 5–6, PD-066; the player page reads them as its defaults and keeps a viewer's change for the session only) (the symbol table, field order and the "cell order = the grid's valid-cell order" rule); a layout change is a new
version, and an unknown version is refused. Decoding is strict (bounds, counts, padding bits, trailing bytes, an inflate size cap) and never throws.
The projection gained `collectedEchoes` (version 4): sorted sanctuary ids of Collected Echoes whose own hex is revealed; the print draws it too as the static spent marker (PD-077).
**The player page** is the route `#/map/<link>` (`RouteUtils`: `{ name: 'playermap', id: <link text>, env: null }`; a malformed escape gives `id: ''` and the page's own error).
`renderPlayerMapPage()` mounts the same `Journey2View` with `{ storage: null, generator: null, player: { link, onOpened } }`. In that `playerMode` the view decodes the link
after the template and raster have loaded (`Share.openLinkText(link, data.ctx)`; a failure is `renderPlayerLinkError(code)`, a localized sentence), builds its store with **no
storage** (so no `dhcodex_journey2_*` key is read or written), uses the synthetic document with `editLocked = true`, and opens straight into the preview (`resumePreview`).
Everything GM-only is hidden one by one in `applyPreviewChrome` (history, party toggle, the fog / Echo / sanctuary rows, Locate, the preview bar); the Route Planner row stays
(`routeLocked()` is `editLocked && !playerMode`). In the preview — the GM's and the player's alike — `routeIndex()` is built from the player projection's overlays (the dots of a
revealed tile are its Terrain Rating; a fully overtaken symbol is blocked), so a fogged hex is unknown, never used and never routed around, and the route details omit the
expected-encounter estimate. Touch: `touchDown` / `touchMove` / `touchEnd` track fingers (two = pinch zoom holding the world point between them; `lostpointercapture` never ends a
finger), `TOUCH_SLOP_PX` and `ROUTE_PIN_HIT_TOUCH_PX` widen the tap and the pin. The GM's **Player link** button (`copyPlayerLink`, the rail while Player Preview is on) calls
`Share.createLinkText(projectionDoc(), data.ctx, { lang })`; `app.js` hides the site navigation on this route and applies the link's language only to a reader with no stored choice.
### Journey 2 Encounter Roll (PD-039)

`js/journey2-encounter-roll.js` is pure (UMD, no DOM, storage or strings), loaded before the view: `rollEncounterDice({ count, sides = 6, random })` returns `{ sides, faces, triggered }` (`triggered` = any face is 1). The injected RNG follows the dealer / Locate convention (`() -> [0, 1)`, defaults to `Math.random`; the view's is replaceable through `debugApi().setRollRandom`).
- **View.** The button `[data-j2-roll]` sits in the Encounter section header (`.j2-insp-sechead`), the result row `[data-j2-i="rollOut"]` directly under it, and the red frame is the `is-triggered` class on the Encounter section (`encSec`). `renderEncounterRoll(b)` (called from `renderInspector`) paints all of it from one transient record `encRoll = { batchId, tileId, faces, triggered, n }`; the dice markup is rebuilt only when `n` changes, so an unrelated re-render never replays the tumble animation (also off under `prefers-reduced-motion`). The record is dropped when the inspector closes, the region or hex differs, or the region is fully overtaken.
- **Overtaken regions.** `renderInspector` hides `.j2-insp-scroll` (Terrain, roll, Encounter, Rumor) and the card's Inspect button; the header and the hex's Return footer remain.
- **Isolation.** Nothing is stored, nothing enters history, the projection or the print builders; `tests/journey2-encounter-roll.test.js` guards each of these.

### Journey 2 sanctuary names for players (PD-027)

- *Schema.* `playerVisibility = { revealedCells, revealedSanctuaryNameAnchorIds }`; the second list is sorted anchor ids, optional on load
  (`validateRevealedSanctuaryNames` runs after `validateSanctuaries`, so an id without a generated entry rejects the document).
  `Model.getRevealedSanctuaryNameSet(doc)` / `isSanctuaryNameRevealed(doc, id)` are the cached read helpers; `setCellsRevealed` carries the list over.
- *Command.* `setSanctuaryNameRevealed { anchorId, revealed, at }` (no-op when unchanged). `deleteSanctuary` drops the id atomically,
  `setSanctuaries` keeps it only for surviving anchors, `setSanctuary` (reroll) never touches it.
- *Projection.* `buildPlayerProjection` (version 3) adds `sanctuaryLabels: [{ anchorId, name }]`; `buildPrintProjection` inherits it (tint-free).
- *Layout.* `Journey2Geometry.layoutSanctuaryLabels(labels, anchors, { icons, world })` + `wrapLabelName` — pure, world px, deterministic
  (below → right → left → above, clamped to the map, penalised overlap with any printed icon or placed label). `ctx.sanctuaries[i].rect`,
  `ctx.iconRects` and `ctx.worldSize` feed it. Print will call the same functions.
- *Rendering order.* `… fog, perimeter, fogstroke, sanct (GM rings), echoes, sanctlabels (Player Preview names), grid …, select, preview`.
  `renderSanctuaryLabels()` (called from both branches of `renderTiles`) fills `<g data-j2-g="sanctlabels">` — in Player Preview from the projection's
  `sanctuaryLabels`, on the GM map from `Journey2Projection.sanctuaryLabelsOf(doc)` (the same list; same layout, same hand lettering) — and the
  visually-hidden `[data-j2-known-sanc]` list in Player Preview only; the GM view empties that list. The GM ring (`renderSanctuaryRings`) drops its dot entirely
  when the name is visible (the lettered name is the cue) and redraws when the list identity changes.
- *Overlay.* One button in the header beside the name (`[data-j2-sanc-name]`: eye / `ICON.eyeOff` + a label that is the next action, no `aria-pressed`; only the label/icon spans are rewritten, so the button and its focus survive). `toggleSanctuaryName` dispatches with
  `keepTransient`, announces, keeps the overlay, camera and focus. The tables render in bands (`.j2-sanc-pair`): `SANC_PAIRS` joins `drive|politics` and `size|population` by key into two columns (one column under 300px of container width); every other table is a full-width band. `rerollSanctuary` confirms for a visible name then calls `commitReroll`.

### Journey 2 Biome Tint (PD-026)

`js/journey2-biome-tint.js` (pure, loaded before `journey2-projection.js`) owns the palette and `tintKeyOf(habitat)` / `gmTintByCell(doc, enabled)`.
`overlayMarkup()` in the view accepts an optional `tint` key per entry and emits one merged `<path class="j2-biome-tint">` per key inside a
`pointer-events: none; aria-hidden` group, ordered label-cover → tint → hex outlines → symbols, so GM and Player Preview share one drawing
path. GM entries get their key from `gmTintByCell(doc, showBiome)`; Player Preview entries get it from the projection's overlays (revealed
cells only). The `showBiomeColors` preference lives in `dhcodex_journey2_ui` (`Journey2Store.loadUi/saveUi`). `buildPrintProjection` is the
renderer-facing entry for print: black-and-white mode never carries a tint.

### Journey 2 player map print (PD-028, sheet layout PD-073)

- *Sheets (PD-073).* The print is **eight A4 portrait sheets**, a 4 x 2 grid of butt-joined tiles (row-major: `v1`–`v4` the top row west to east, `v5`–`v8` the bottom row; the same cut as the campaign frame's own
  printable). `pagesFromTemplate` validates the two panels of `template.composition.panels` (the raster's sources), then cuts the raster into `COLS` = 4 equal columns and `ROWS` = 2 rows (`floor(H / 2)`): eight `core`
  rects that partition the map. A page's `rect` **is** its core — no overlap. One uniform `scaleMmPerPx` for all eight (≈ 0.165, a hex ≈ 10 mm across the flats = 60.54 world px), and `placeMm [x, y, w, h]` is the map's box
  on the sheet inside `A4_MM` (210 x 297 mm; margins 5 mm at the sides and top, 16 mm at the bottom for the printed sheet label). `pageOfPoint` uses the cores (half-open, so a seam belongs to the east / south sheet).- *Model.* `js/journey2-print.js` (`Journey2Print`, pure, loaded after the projection and before the view). `pagesFromTemplate(template)` reads
  the two panels of `template.composition.panels` and **throws** on bad geometry (not exactly two, a gap/overlap,
  a different height, no asset) — there is no stretched-map fallback. A page is `{ rect (world px), core, viewBox [0,0,w,h], translate [-x,-y],
  scaleMmPerPx, placeMm, source }`; `worldToPage` / `pageToWorld` are pure translations (the page is a 1:1 crop), `clipRect` / `clipSegment` are the pure clip helpers. `buildPrintModel(doc, ctx, template)` → `{ version, printMode: 'bw', pages: [{ …page,
  overlays[{q,r,symbolId,dots,blightMark}], segments[{cell,dir,kind}], labels[placed] }], summary { wildernessHexes, sanctuaryNames } }`. It is built from
  `Projection.buildPrintProjection` only (revealed cells → overlays, projected `perimeter`, `sanctuaryLabels`) and takes no UI input. Fog is not drawn: hidden
  content is not in the model.
- *Seams.* An overlay or boundary edge is assigned to every page whose rect (plus a few px of ink slack) it touches — so a hex or edge crossing a seam is on both sheets; each page's SVG viewport clips the
  part that is not its own, nothing is moved. A sanctuary label is laid out only on the page whose **core** contains its icon centre, with `Journey2Geometry.layoutSanctuaryLabels(…,
  { bounds: [x0, y0, x1, y1] })` clamping it inside that page's `labelBounds` (its tile).
- *DOM.* `printPageMarkup(page)` (view): `<section class="j2-print-page" data-page>` → `<svg class="j2-pp-svg" viewBox="0 0 w h" aria-hidden>` (absolutely placed by
  percentage from `placeMm`) → `<g transform="translate(-x -y)">`
  holding the base `<image>` (the world raster, `href` = the already-loaded, content-hashed URL), `.j2-pp-gen` (`overlayMarkup`, no tint), `.j2-pp-perimeter`
  (`chainEdgeSegments` + `polylinesPath`) and `.j2-pp-labels`; then `p.j2-pp-pagelabel` (no frame or marks: the map's own edge is the cut line)
  ("Sheet n of 8 · Trim to the edge of the map", printed). All eight sheets sit in `.j2-print-root` inside the body-level `.j2-printpreview`
  (toolbar with the `h2`, status `role=status`, Back / Retry / Print, and an `.sr-only` summary). While open, `.j2` and every other child of `<body>` (the site header, footer, skip links) are `inert`, restored on close — the preview covers them, so Tab never reaches a hidden control. The legacy diagnostic proof now uses `.j2-proof-*`.
- *CSS.* Screen: neutral `--ink` ground, white 210x297 mm sheets (`aspect-ratio`, `max-width: 100%`). `@page j2player { size: A4 portrait; margin: 0 }` is a **named** page (the proof has its own
  `j2proof`, also landscape), selected by `page:` on `.j2-print-root`. `@media print`: every other `body` child and the toolbar are `display: none` (the sheet label stays); the sheets are 296 mm
  tall (never 297, so rounding cannot add a ninth page) with `break-after: page` on all but the last.
  Ink is black on white only; the classes restate the screen map's rules without any state colour.
- *Readiness.* `printAssetsReady()` waits for the map-lettering font, `Image.decode()` of the world raster and of every symbol used, then two animation frames. Print stays
  disabled until then (`journey2_pp_preparing` → `journey2_pp_ready`); a failure shows `journey2_pp_failed` with Retry and no blank print (an asset failure is kept apart from a model failure, `pp.assetsFailed` / `pp.modelFailed`, so a repaint never turns it back into "Preparing"). `runPlayerPrint()` re-checks and
  calls `window.print()` once. Cancelling or printing leaves the preview as it was; no command, history entry or save is involved.
- *Lifecycle.* `openPrintPreview()` only from Player Preview; it cancels transients, closes the inspector/sanctuary overlay, keeps the camera. Escape / Back →
  `closePrintPreview({ focus })` → Player Preview, focus on "Print player map". `leavePreview`, `dispose` and `renderAll` (language switch, a replaced document)
  close or rebuild it (`paintPrintPreview(true)` keeps the ready state and focus). It lives in no storage key.
- *Native print safety (O-01).* `mountPrintSafety()` (view) appends one `p.j2-print-safety` to `body` while the page is mounted (removed in `dispose`, text refreshed in `relocalize`); it is
  `display: none` on screen. In `@media print`, `body[data-j2]:not(.j2-printpreview-mode):not(.j2-print-mode) > *:not(.j2-print-safety)` is hidden and the line is shown, so the ordinary
  page never prints GM content, while the official print root and the legacy proof (both excluded) and every other route (no `data-j2`) print as before.
- *Label ink (F-01).* print labels are laid out with `{ ink: { strokePx } }` so the clamp box is the rendered ink (`Journey2Geometry.inkLineWidth`: per-glyph advances of the uppercase map font +
  letter-spacing, ×1.06, + halo + 1 px); the output `w`/`cx` describe that box, the drawn text (anchor, font, halo) is unchanged.
- *Tests.* `tests/journey2-print-safety.test.js` (label ink bounds incl. seam / edges / wide glyphs / all 56 icons, native-print CSS scope and exclusions, i18n, print-checks selector rules);
  `tests/journey2-print.test.js` (pure model, pages, seam, boundaries, names, source guards for DOM/CSS/i18n/wiring); `scripts/journey2/lib/print-checks.js`
  (real browser: fog visible on screen, none in print, eight A4 portrait sheets incl. a print-to-PDF page count and MediaBox, camera independence, one `window.print()`, no document /
  storage / history change, Back + focus, EN/RU, empty reveal set).

### Destroyed sanctuary VFX (PD-070)

**Per-glyph layouts (2026-10-19).** `Journey2RuinFx.LAYOUTS` holds one fire layout per printed `glyphClass` (G1–G7: `flames`, `hot`, `embers`, `sources`, `srcY`, `glow`); `renderFire` / `renderSmoke` take the class as their last argument (the instance reads `data-glyph` from its group, default G1), `stillOf(cls)` derives the print's static flame for every class except G1. `ctx.sanctuaries[].glyph` and the print model's `ruins[].glyph` carry the class. Adding an icon class means adding a layout measured on its ink box.

`js/journey2-ruin-fx.js` (UMD, loaded before `journey2-view.js`, no dependencies) draws the smoke plume and fire of a destroyed sanctuary. Pure core: `bakeNoise` (one shared 256² tileable fractal-noise texture), `renderSmoke` / `renderFire` (fill an RGBA buffer for a time and a per-ruin seed; deterministic), `fireLevel`. DOM part: `markup(id)` returns two `foreignObject` canvases (smoke below, fire above) for the icon-centred ruin group, `attach(scope)` starts every `.j2-ruin2` under it on one shared ~30 fps rAF loop (instances off-screen are skipped, disconnected canvases are dropped, the loop stops when none is left, reduced motion draws one still frame). Smoke: 200×224 px at its designed 2 px/unit (`smokePpu`: 1 or 0.5 only on a zoomed-out map), about 2–4 ms. Fire (`renderFire(img, time, seed, scale)`): `FLAMES` clusters of tongues united into connected masses (each with its own bed and a `breathe` amplitude: secondary pockets now and then die down to an ember on their own slow clock, the central blaze never), colour from a temperature separate from the shape, every term clamped before multiplying; its look follows `lodOf(scale)` (CSS px per unit on screen; detail flames, finer contours and torn tips only when zoomed in) and its canvas resolution `firePpu(scale, devicePixelRatio)` (device pixels rounded up, 0.5–6 px/unit — about 3–5 ms at 100 % on a DPR-2 screen (V3: ~5 ms), ~20 ms at the 6 px/unit cap, which then draws at 15 fps). `attach` measures each instance every 8 frames with the ruin group's `getScreenCTM()` (never `getBoundingClientRect()`, which ignores the camera's CSS scale inside the map SVG in Chromium) and re-sizes either canvas when its resolution step changes; under reduced motion the one still frame is redrawn only when that changes. The fire's `foreignObject` comes after the smoke's (flames in front). The view draws every screen ruin with `ruinFxMarkup` (the still `ruinMarkup` drawing only where canvas is missing) and calls `attach` after replacing the layer's HTML; in Player Preview it rebuilds the layer only when the visible ids change (`ruinShownKey`). Tests: `tests/journey2-ruin-fx.test.js`.

### Shadowblight FX (PD-072)

`js/journey2-shadowblight-fx.js` (UMD, after `journey2-geometry.js`, before `journey2-view.js`) is the screen presentation of Shadowblighted land (the approved Hybrid living shadow) and Fully Shadowblighted land (a torn hole onto the screen-locked Nebula). It reads cell lists and the camera and writes nothing of the document, storage or camera. Designed in `.claude/mockups/shadowblight-fx-lab.html` (dev only, never deployed; its own copy of the module keeps the comparison styles).

- **Which cells.** `cellsFromDocument(doc, Model)` (GM): Shadowblighted tiles ∪ `Model.getShadowXSet(doc)`; overtaken tiles; overtaken wins. `cellsFromProjection(p)` (Player Preview / player page): revealed overlays with `blightMark` ∪ `shadowMarks`; revealed overlays with the overtaken symbol. `syncShadowFx()` in the view picks one by `previewMode` after every tile render; `setCells` is a no-op for identical lists (fields are rebuilt only when the cells change).
- **Layers.** `.j2-viewport` > `.j2-cosmos` (behind, outside the camera) + `.j2-world` (camera) > `.j2-ground` (paper + `.j2-base`, the ONLY masked element) + the overlay SVG, whose groups now start `tint` (glyph lift + biome wash, from `overlayParts().under`) → `blight` (shadow canvases) → `tear` (rim + icon patches) → `tiles` / `player` (outlines + glyphs, `overlayParts().rest`) → … fog, perimeter, markers, selection as before. Every FX element is pointer-transparent; hit testing is unchanged (cell maths on the viewport). `.j2-world.has-tears` drops the world's own paper background (the ground carries it) so the void shows through — while a tear exists, an undrawn compositor tile can show the viewport ground instead of paper (the mobile safeguard of "Journey 2 on phones" otherwise holds).
- **Living shadow.** One `foreignObject` canvas per connected area (like the ruin FX: no extra compositor layer). One shared offscreen WebGL context renders each area (fragment shader `fragmentSource`, Hybrid constants baked in) and the area's 2D canvas copies it with `drawImage`. Per area a distance-field texture (RGBA8, 4 world px per texel, inward distance / 64) is built once per cell change; the shader draws nothing where it is 0 and cuts 2.5 px inside the edge. Resolution: device px × quality factor, clamped per level, scaled down together to a pixel budget; re-measured at camera idle only. The loop: one rAF, throttled to the level's Hz, idle while `setCamera` was called in the last 160 ms, while off-screen, hidden, paused (Print Preview) or under reduced motion (one still frame). Context loss → CPU still frame; restore → new context, textures re-uploaded. `destroy()` (a view cleanup) frees textures, programs and the context.
- **Tears.** `tornLoops` (Chaikin + position-hashed inward depth, never outside the overtaken cells) → `holeMaskCss` (SVG data URI in world px, `mask-size` = world size) on `.j2-ground`; `rimMarkup` (worn band fill, tear line, contact shadow with filters bounded to the tear's box; none at Low; the band's outer edge has its own contour and width swell, `wornWidth`, and two tapering tone overlays — `.j2-sbfx-aged` / `.j2-sbfx-ivory`, from `stainPath` — so the rim reads as torn paper, not an outline of the cut; all static, all functions of map coordinates, +~28 % rim path vertices and no new element kind, filter or pass); `patchMarkup` redraws every `ctx.protections` rect that overlaps a tear cell from the same raster inside a torn clip. Rebuilt on an overtaken-set change or a quality change (1–11 ms), never per frame.
- **Cosmos.** `updateCosmos()` (from `setCamera`, the same rAF as the world transform) sizes `.j2-cosmos` to the tears' screen box snapped to 256 px ∩ world ∩ viewport and sets the artwork's cover layout (viewport-relative, whole px) as background size / position minus the box offset — the image is fixed to the viewport whatever the box does. Hidden when no tear is on screen.
- **Glyphs.** `overlayParts(entries, screenFx)`: with the FX on, no X (tile or floating) and nothing for an overtaken tile; `overlayMarkup` (print pages, and the screen without FX) keeps every glyph. `renderPerimeter` drops region edges touching a tear on screen. `buildPrintProjection` keeps `blightMark` / `shadowMarks` (the print draws the X).
- **Quality.** `initialQuality` (capabilities) + `createGovernor` (90-frame windows, p90; a change waits for camera idle). Internal only.
- **Checks.** `tests/journey2-shadowblight-fx.test.js` (pure core + source guards); `scripts/journey2/verify-shadowblight-fx.js` builds a campaign through model commands and runs the real-browser screenshots / benchmarks (`J2_BROWSER_CHANNEL=chrome` for a real GPU); `scripts/generate-shadowblight-legend.js` re-bakes the legend swatch from the renderer.
