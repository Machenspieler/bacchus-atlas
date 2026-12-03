---
paths:
  - "js/safe-storage.js"
  - "js/route-utils.js"
  - "js/list-utils.js"
  - "js/prep-utils.js"
  - "js/data-version.js"
  - "js/app.js"
  - "tests/storage.test.js"
  - "tests/routing.test.js"
  - "tests/list-rename.test.js"
  - "tests/prep-utils.test.js"
---

# Browser state, storage, and routing conventions

## Storage

- **Every persisted read/write goes through `js/safe-storage.js`**
  (`SafeStorage.loadStoredJson` / `readRawFlag` / `writeJson` / `writeRaw` /
  `writeJsonBatch`). Never write a bare
  `JSON.parse(localStorage.getItem(...))` at startup, and never call
  `localStorage.setItem`/`removeItem`/`clear()` directly from `js/app.js` —
  `tests/storage.test.js` asserts both patterns are absent.
- **A new `localStorage` key needs an explicit fallback factory** and, if
  its JSON value has real internal structure (not a bare string/number), a
  structural validator added to `SafeStorage.validators`.
- **Handle storage being unavailable or write-blocked.** `getStorage()`
  only guards obtaining `localStorage` itself; a read/write can still fail
  independently (quota exceeded, a privacy-mode write block) — every read
  and write function catches its own failure and returns a structured
  result, never throwing into a UI event handler.
- **Never show success feedback after a failed write.** A failed
  `persist()`/`persistRaw()`/`persistBatch()` call keeps the user's change
  in memory for the tab but must skip the corresponding success toast in
  favor of the centralized `storage_write_failed_warning`
  (`reportStorageWriteFailure()`) — the UI must never claim something saved
  when it didn't.
- **Malformed or wrong-shaped persisted data must not break startup.** One
  key failing (bad JSON, wrong top-level type, invalid nested entries) must
  never reset or block another key — sanitize what can be salvaged and
  fall back only the part that's actually broken.
- **A persisted-shape change needs backward-compatible handling, not a
  reset.** Adding/changing a field in a stored schema requires either
  tolerating the old shape in the validator or a migration (see
  `sanitizePrep()`/`migratePrepV1ToV2()` in
  `js/safe-storage.js` for the pattern: preserve what's still valid,
  discard only what must go, never wipe the whole store to make the
  migration simpler).
- **Obsolete Prep fields (`primaryEnvironmentId`, item/adversary
  `quantity`) are migration-only.** They must never reappear as read or
  write targets outside `js/safe-storage.js`'s v1 → v2 migration path — see
  [docs/product-decisions.md](../../docs/product-decisions.md) PD-001/PD-002.
  A clean v1 → v2 migration is not itself a storage-recovery event; don't
  make it trigger the "storage recovered" toast.

## Routing

- **`location.hash` is decoded in exactly one place**: `js/route-utils.js`
  (`RouteUtils`). Never call `decodeURIComponent()` directly on an
  untrusted route segment elsewhere — wrap it through
  `RouteUtils.safeDecodeRouteSegment()`, which turns a `URIError` into
  `{ ok: false }` instead of throwing.
- **Encode/decode a dynamic route segment exactly once.** Building a hash
  goes through `RouteUtils.baseHash()`/`envHash()`/`routeToHash()`, which
  each run `encodeURIComponent()` once per dynamic segment — don't
  double-encode or hand-roll a URL elsewhere.
- **Catalogue filters are address state (PD-068).** The `#/?q=…&tier=…` query
  is parsed and built only through `RouteUtils.parseCatalogQuery()` /
  `buildCatalogQuery()` (never `URLSearchParams` or a hand-rolled split on
  `location.hash`), written with `replaceState()` from `syncFiltersToUrl()`,
  and adopted with `adoptRouteFilters()`. A group repeats its key — never a
  comma list (source names contain commas). Lists and Prep write nothing.
- **A list view's filters are its own** (BUG-LST-105): `state.catalogFilters`
  (the catalogue's, address state) and `state.listFilters` (transient, never in
  the address) are separate sets; `state.filters` is a getter/setter onto
  whichever the current route shows, so toolbar/grid code needs no branch. A
  list view opens with an empty set (all its members) every time a list is
  entered — from the catalogue, the overview or another list; opening and
  closing a card on it keeps them. Code that means the catalogue's set
  (`adoptRouteFilters()`, the brand's reset) names `catalogFilters`.
- **A malformed route component falls back independently.** A bad `/env/<id>`
  suffix must not discard a valid base route underneath it, and a bad list
  ID must not discard a valid environment overlay on top of it.
- **An unknown address is repaired to the catalogue** it shows (PD-114):
  `parseRouteHash('#/nope')` returns `canonicalHash: ''`.
- **Repair a malformed address with `history.replaceState()`**, never
  `location.hash = …`, `pushState()`, or a reload — that's what keeps a
  repair from adding a history entry or firing a second `hashchange`.
- **`js/app.js` reads the current route only through `readCurrentRoute()`**
  — never a direct `RouteUtils.parseRouteHash(location.hash)` call at a new
  site; that's what keeps repair-on-malformed-input applied consistently.

## Lists persistence

- **List rename validation is centralized** in the pure
  `ListUtils.resolveListRename(currentName, rawValue)` (`js/list-utils.js`),
  used by both the `change` (blur) and Enter commit paths in `js/app.js`
  (`bindListRename()`/`commitListRename()`) — don't add a second validation
  branch for one event type.
- **An invalid or unchanged rename never persists.** Only a `'changed'`
  result from `resolveListRename()` updates `list.name` and calls
  `persist()`; an invalid rename restores the previously committed name and
  shows an inline per-card error instead.
- **A list name is at most `ListUtils.MAX_NAME_LENGTH` (80) code points.** `normalizeName()` cuts to it (so create, rename and the Add-to-list modal all agree) and strips bidi control characters (`stripBidiControls()`); the three name inputs are cut to 80 code points while typing (`clampNameInput()`, one document `input` listener) and carry `maxlength="${ListUtils.INPUT_MAX_LENGTH}"` (2 × 80 UTF-16 units, a backstop only — a code-point `maxlength` would refuse an emoji in the last place); an older, longer stored name is left as saved and is cut only if it is edited.
- **User-written names are isolated wherever the app's own text surrounds them**: `isolateUserText()` (FSI … PDI) in toasts and dialog titles, `<bdi>` / `unicode-bidi: isolate` in markup. Prep titles get the same stripping through `PrepUtils.resolvePrepTitle()` / `resolvePrepRename()`.
- **Stored list ids are unique.** `SafeStorage.validators.lists` gives a later duplicate id a derived one (`<id>-2`, …; deterministic, so every tab agrees); its memberships stay with the first list.
- **List IDs and routes never change on rename** — a rename is a name-field
  update only, never a re-keying of the list.
- **List names are unique** (PD-114): create and rename refuse a name another
  list already has — `ListUtils.isNameTaken()` / `resolveListRename(current,
  raw, otherNames)` → `'duplicate'`, compared trimmed, case-insensitive, ё = е.

## Other tabs (Prep and Lists, PD-114)

- A `storage` event for `dhcodex_session_prep` / `dhcodex_lists` /
  `dhcodex_env_lists` is adopted through `SafeStorage.peekStoredJson()`
  (`adoptOtherTabStorage()` in `js/app.js`) before the tab writes again. Never
  re-read those keys with `loadStoredJson()` after startup (it backs up and
  repairs — the other tab owns that), and never repaint a page under a focused
  text field (the repaint waits for `focusout`).
- **Every write re-reads first** (the event can still be queued): `updatePrep()`
  and the Prep lifecycle functions call `syncPrepBeforeWrite()`, the Lists writers
  `syncListsBeforeWrite()`; both adopt a stored value only when it differs from
  the text this tab last read or wrote (`lastStoredText`, so this tab's own failed
  write is never discarded) and merge through the pure
  `PrepUtils.adoptStoredPrep()`. A Prep mutator decides against the adopted state
  and returns `null` to refuse (the environment cap); a list toggle refuses a list
  that no longer exists. Two writes issued in the very same instant from two tabs
  can still race (localStorage has no compare-and-swap) — the same documented
  limit as PD-053.

## Journey map storage (internal name "Journey 2")

The editor's public route is `#/journey` (`#/journey2` redirects, PD-029); the `dhcodex_journey2_*` key names are a retained internal compatibility name — never rename, duplicate or dual-write them without an explicit migration plan.

- **Journey 2 owns exactly four keys**, all `dhcodex_journey2_*`
  (`js/journey2-store.js`): `map`, `map_recovery`, `map_previous`, and `ui`
  (view preferences: `{ sideCollapsed, showBiomeColors, playerPreview, view }` — `view` is the camera `{ fit, cx, cy, scale }` (world point at the viewport centre + zoom), PD-034, read/written only through
  `store.loadUi()/saveUi()`, malformed -> defaults (sidebar open, biome colors on; the retired `showFogState` key is ignored and dropped on the next save, PD-036), never part of
  the document or Undo history). The active Reveal/Hide tool, Player Preview, the fog hover cell and
  an in-progress stroke are transient view state and are **never** stored. Fog of War itself
  (`playerVisibility.revealedCells`) is campaign data in the `map` document, and so are the GM-only
  Soul Echoes (`soulEchoes.anchorIds`, <= 9 sanctuary ids, PD-022) and the generated sanctuaries
  (`sanctuaries.entries`, <= one per sanctuary id, PD-023; the open overlay is transient): all are optional with a default, which
  is why `schemaVersion` deliberately stays 1 for them (no existing field is reinterpreted). It never
  reads, writes or clears a legacy Journey, Prep or unrelated key, and
  `tests/journey2-store.test.js` asserts
  every non-Journey-2 value stays byte-identical.
- **Never autosave over an unreadable map.** A stored document that fails
  `Journey2Model.validateDocument` is reported (`status: 'corrupt'`), left
  untouched under its own key, copied to `map_recovery`, and edits are locked
  until the user imports a backup or explicitly starts an empty map. Don't use
  `SafeStorage.loadStoredJson`'s recover-and-overwrite behaviour for it.
- **The success state is the write result.** Show "Saved" only after
  `store.save()` returned `{ ok: true }`; a failure shows the banner and keeps
  the in-memory map usable and exportable.
- **A schema change needs a version bump and an explicit rejection of unknown
  versions** — import never repairs or drops fields silently.

## General

- Never clear or reset all user data merely to simplify a migration or a
  bug fix — sanitize per-entry and per-key, matching the existing
  `sanitize*Entry()` pattern in `js/safe-storage.js`.
- Use actual helper names from `js/safe-storage.js`/`js/route-utils.js`/
  `js/list-utils.js`/`js/prep-utils.js` when documenting or
  discussing this layer — don't invent an abstraction that isn't there.

## Journey "Static effects" device preference (PD-076)

`dhcodex_motion` (bare JSON `"static"` | `"animated"`, none = follow the system's reduced motion) is read and written only through `js/motion-pref.js`
(`MotionPref.load/save/isStatic`, `SafeStorage.validators.motionPref`). It is deliberately outside the four `dhcodex_journey2_*` keys: the player page (`storage: null`)
receives it as `motionStorage` and may touch no other key. Never add it to the map document, the share link or Undo history.

## Journey map: multi-tab write protection (PD-053)

`Journey2Store.save()` refuses (`reason: 'conflict'`) when `dhcodex_journey2_map` no longer holds the text this tab last read or wrote; the view then
enters a sticky, read-only conflict state (banner with Export + Reload) until the tab is reloaded. Every path that writes the map goes through
`persist()` (and checks `conflictBlocks()` first) — never call `store.save()` from anywhere else, never clear `conflict` in code, never add an
"overwrite anyway". View preferences use their own key and never count. A read-then-compare is not atomic; see PD-053 for the documented race.
