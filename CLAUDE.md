# Bacchus's Atlas

A Daggerheart™ Compatible field guide to environments, journeys, and perils —
search, filters, an RU/EN toggle, and clickable dice inside property text.
Static site, no build step: `index.html` loads `css/styles.css` and
`js/app.js` directly; content lives under `data/*.json`. Deployed
public-but-unlisted (see [docs/product-decisions.md](docs/product-decisions.md)
PD-003) via GitHub Pages.

This file is a concise, project-wide index. Detailed procedures, schemas,
and feature specs live in the canonical files linked from each section below
— when this file and a linked file disagree, the linked file wins; fix this
file's summary rather than trusting it over the detail.

## Branding

The project name is "Bacchus's Atlas" / "Атлас Бахуса"
(`app_title`/`app_subtitle*` in `data/i18n.json`, rendered by
`renderHeader()`). "Daggerheart™ Compatible" (`compatibility_label`) is a
separate compatibility statement — never part of the brand name, never
translated, never inside the `<h1>` or the logo's accessible name, always
visually secondary. Do not put "Daggerheart" in the project title, logo, or
main brand name, and do not imitate the official Daggerheart logo/artwork.
"Daggerheart" itself stays correct and expected in `source` attributions,
rules terminology, and compatibility documentation — check an occurrence
against [docs/product-decisions.md](docs/product-decisions.md) PD-004
before a blind find-and-replace.

## Identity

This project is published under one identity only:

    Machenspieler <machenspieler@gmail.com>

Never write the following anywhere in this project — not in code, comments,
commit messages, commit author/committer fields, documentation, or
generated output:

- the name `obfuscated`
- `obfuscated`
- `obfuscated`

This includes any real-name or work-address form of them. The repo-local
git config already sets the correct `user.name`/`user.email`; do not
override it, and do not fall back to a globally configured or
auto-detected identity.

## Technology

Plain HTML/CSS/JS, no framework, no runtime dependency and no bundler for
the site itself. All user data (language, lists, Journey saves, Prep) lives in the browser's
`localStorage`, loaded/written through a single safe-storage boundary — never touches `environments.json` or any
server. Deployment is copy-and-version, not a real build: GitHub Actions
copies the runtime files into `dist/` and stamps in content-hash cache
versions; there is no compilation, transpilation, or bundling step. See
[docs/architecture.md](docs/architecture.md) for the full map (entry point,
script load order, state ownership, rendering boundaries, and the build
pipeline in detail).

`package.json` exists only for dev-only offline tooling: `sharp` for
`scripts/generate-adversary-art.js` (pre-generates Prep adversary art
derivatives — see [docs/architecture.md](docs/architecture.md)'s "Adversary
artwork data and generation") and `playwright` for the Journey browser checks
under `scripts/journey2/`; nothing under `dist/` or the runtime `js/`/`css/`
loads anything from `node_modules/` (gitignored), and this doesn't relax the
"no runtime dependency" rule above.

## Critical invariants

The rules below apply to nearly every change in their area. Each links to
where the full detail actually lives — read that file before touching the
area, don't rely on the summary alone.

### Biome tagging

Every environment's `biomes` array uses eleven fixed terrain ids, checked
first in priority order, falling back to `settlement`/`universal` only when
none fit (`settlement` may also co-tag a built place on a terrain, PD-116). Never add a new biome id. Full table and tagging rules:
[docs/data-contracts/environments.md](docs/data-contracts/environments.md).

### Automatic asset versioning

Cache-busting is generated at build time from file contents — never add a
hand-maintained `?v=` or a `DATA_VERSION`-style constant. Source
`index.html` stays version-free (`data-cache-version="ui"` markers, empty
version meta tags); `scripts/version-assets.js` fills in `dist/index.html`
only, and `scripts/check-asset-versioning.js` fails the build if anything's
stale or manually reintroduced. Full contract:
[.claude/rules/build-and-deploy.md](.claude/rules/build-and-deploy.md).

### Unlisted deployment — do not undo

The site is deployed public-but-unlisted on purpose: static `noindex`, no
catalog in the initial HTML, `scripts/build.js` stays copy-only,
`scripts/check-unlisted-build.js` guards it in CI. Don't add SEO/discovery
output or server-side prerendering without an explicit product decision.
Full decision record: [docs/product-decisions.md](docs/product-decisions.md)
PD-003.

### Initial loading shell

`index.html` ships a static, generic loading skeleton with no environment
data in it; `js/app.js` must never recreate or reinject an equivalent
skeleton after startup. Full lifecycle:
[docs/architecture.md](docs/architecture.md) "Application startup",
[.claude/rules/ui.md](.claude/rules/ui.md).

### Production data validation

`node scripts/validate-data.js` is the dependency-free, read-only semantic
validator for everything under `data/`; it runs before every deploy and
blocks it on error. It never rewrites data — fix checked-in data by hand
instead of weakening a rule that caught a real problem. A schema change
requires updating it and `tests/data-validation.test.js` together. Full
rules: [.claude/rules/data.md](.claude/rules/data.md).

### Lists validation

List rename resolution is centralized in the pure
`ListUtils.resolveListRename()`; an invalid or unchanged rename never
persists and never mutates `list.name`. List IDs and routes never change on
rename. Full contract:
[.claude/rules/browser-state.md](.claude/rules/browser-state.md).

### Safe browser storage

Every persisted read/write goes through `js/safe-storage.js`
(`SafeStorage`) — never a direct `localStorage`/`JSON.parse` call from
`js/app.js`. A failed write never shows a success toast. A new persisted
key needs a fallback factory and, if structured, a validator. Full
contract: [.claude/rules/browser-state.md](.claude/rules/browser-state.md).

### Hash routing

`location.hash` is decoded in exactly one place, `js/route-utils.js`
(`RouteUtils`) — never a direct `decodeURIComponent()` on untrusted route
input elsewhere. A malformed component falls back independently without
discarding a valid sibling (base route vs. environment overlay). The
catalogue's filters ride in the same hash as a query (`#/?tier=1&biome=forest`,
PD-068), so a filtered view is shareable. Full
contract: [.claude/rules/browser-state.md](.claude/rules/browser-state.md).

### Environment search index

The environment catalog's searchable text is built once, in
`setEnvironmentCatalog()`, into `state.environmentSearchIndex` — never
rebuilt per filter pass or per language switch. `js/search-index.js` is the
site's one search core (PD-127) — the catalogue and Prep's three pickers all
normalize (punctuation never decides a match), match (words ANDed in any
order; inflection > alias > prefix > infix, infix only from four letters)
and rank through it; a page only supplies its fields and points
(`SearchIndex.POINTS`, `PrepUtils.NAME_META_POINTS`) and its display order
for ties. Never add a second matcher. A
word of five letters or more that no record contains is read past one typo
(two from nine letters) against the index's own vocabulary (`vocabularyFor()`,
`correctionsFor()`, PD-131); a word the corpus has is never corrected. A
token typed on the wrong keyboard layout («ktc») is read on the other one
(`switchLayout()`, `fixLayout()`, PD-132) when only that one is known. The
status bar stays quiet about it: no biome hint, no "Showing results for" line
(both tried and removed, PD-129 / PD-133). Adding a searchable field means updating
`js/search-index.js`, not reaching for `JSON.stringify(environment)`. Full
contract: [docs/architecture.md](docs/architecture.md) "Environment search
index", [docs/product-decisions.md](docs/product-decisions.md) PD-127.

### Prep

`#/prep` lets a GM assemble one saved workspace of environments,
adversaries, and items. Every selection is **binary** — there is no
primary environment and no item quantity anywhere in this feature; the
three-environment cap is the only limit. These are settled product
decisions, not implementation details to reopen:
[docs/product-decisions.md](docs/product-decisions.md) PD-001/PD-002. Full
architecture (state, rendering, persistence schema, the v1→v2 migration
that safely discards legacy `primaryEnvironmentId`/quantity fields):
[docs/architecture.md](docs/architecture.md), `js/prep-utils.js`,
`js/safe-storage.js`.

Prep's environment-driven adversary recommendations are advisory and
derived: selecting or removing an environment never selects or removes an
adversary, `data/prep.json` is the whitelist, and the only Potential
Adversaries parser is `js/potential-adversary-utils.js` — see
[docs/product-decisions.md](docs/product-decisions.md) PD-008 and
[docs/architecture.md](docs/architecture.md) "Environment → Recommended
Adversaries".

### My Lists covers

Every list card wears a 90px cover of at most three distinct pictures chosen from the list's current members — own painting, then a fitting thematic archetype picture (`ARCHETYPE_FIT`, never the whole taxonomy), then the biome's Journey landscape; `universal` and generic `settlement` get no picture — or a neutral panel when nothing honest applies. Derived on render, never stored; registry `js/list-cover-art.js`, rules `js/list-cover-utils.js`. Adaptive 3-or-2 (PD-092): a triptych survives only if all three pictures read at a third and at most one is busy (`PANEL_REVIEWS`, `composeCover`), else two equal panels. Decision record: [docs/product-decisions.md](docs/product-decisions.md) PD-085/PD-092, detail: [docs/architecture.md](docs/architecture.md) "My Lists adaptive covers".

### Catalog strips

The Catalog card's vertical strip wears a thematic picture only where both gates pass: the environment is mapped in `ARCHETYPE_FIT` AND the picture was reviewed in the real strip (`js/catalog-art.js` `PICTURES[id].use`: `all` / `strong` / `none`; no entry = never). Order: own painting → harbour override → approved thematic picture → the unchanged biome strip. Strips are dedicated 1:3 cuts in `img/catalog-art/` (`scripts/generate-catalog-art.js`); no scoring, no CSS tint/blur, and Prep thumbnails, Journey and My Lists never read it. Decision record: [docs/product-decisions.md](docs/product-decisions.md) PD-089, detail: [docs/architecture.md](docs/architecture.md) "Catalog strips".

### Curated semantic artwork overrides

Six environments wear a hand-approved crop of an archetype master in the Catalog and/or My Lists (`SEMANTIC_OVERRIDES` in `js/list-cover-art.js`, `crop:*` pictures, `scripts/generate-semantic-crops.js`). It is a small explicit table, never a framework: no crop editor, region registry, scoring or runtime discovery. A crop beats the archetype fit and the biome but never an environment's own painting or `ENV_IMAGE_OVERRIDES`; My Lists dedupes by parent artwork; Session Prep and Journey don't read it. Decision record: [docs/product-decisions.md](docs/product-decisions.md) PD-090, detail: [docs/architecture.md](docs/architecture.md) "Curated semantic artwork overrides".

### Darkheart compatibility manifest

`data/darkheart-scenes.json` is a curated sidecar that says which environments (or which features of them) may serve one of the twelve Darkheart Forest traversal outcomes. It never changes `environments.json`: environments are referenced by id, features by English name + type + a content fingerprint (no feature ids), source rules are never rewritten (a change is only a reviewed `adaptation`), and a scene whose source changed is withheld and fails `validate-data` until a person re-pins or suspends it. Every new or edited environment goes through the review queue (`node scripts/darkheart-review-report.js --env <id>`). Since PD-099 the Darkheart page reads it, lazily: `index.html` never references it, and the only fetch is `darkheartData()` in `js/app.js`, run on the first visit to `#/darkheart` (never at startup), through the same `analyzeManifest` the build runs. Compatibility is flexible, not exact (PD-098): ADAPTED is a first-class match kind, optional bilingual `guidance` tells the Master what they may adjust, no numeric "deadly"/"neutral" is required, and every strict check stays. Decision records: [docs/product-decisions.md](docs/product-decisions.md) PD-097/PD-098, contract: [docs/data-contracts/darkheart-scenes.md](docs/data-contracts/darkheart-scenes.md).

### Darkheart Forest page (`#/darkheart`, the fifth bookmark)

The first playable Darkheart loop (PD-099): party Tier and heroes, GM Fear, Forest Difficulty (15, +1 per new hex, never below 15, 30 = trapped), the Quest Board's two countdowns (Dagger in the Heart 20, −1 per hex-to-hex move; Search and Rescue 1d6, −1 per clue; both lost at Bastion — PD-111), the Wayfinder roll (Hope d12, Fear d12, modifier), the twelve outcomes, a Scene Composer (scene, NPC, encounter) and undo. The view `js/darkheart-view.js` is DOM only; every rule is a pure module: `js/darkheart-expedition.js` (roll, FD, Fear, undo, rest — the roll is a pure preview and `confirmArrival` is the one commit, consuming the dice so it can never apply twice), `js/darkheart-composer.js` (which scene may be dealt, the one encounter boundary), `js/darkheart-encounter.js`, `js/darkheart-npc.js`. State is one key, `dhcodex_darkheart`, through `SafeStorage.validators.darkheart`. Compatibility is enforced at the composition boundary: a scene is only dealt for an outcome its manifest entry maps, and `encounterFor()` refuses any other. **No tier filters a scene** (PD-100): environment tier/difficulty and Party Tier never restrict eligibility; the page reads the environment's text at the Party Tier (GM override optional) through the card's own `retierFor`/`retierDamage` and shows the current Forest Difficulty in place of every check DC (`renderEnvTextForDarkheart`), never editing the catalogue; adversaries and Battle Points follow the Party Tier. Rests follow PD-101: Whisper in the Dark is the rest's extra move and the only source of an FD reduction, the SRD's Fear from rests and three-short-rest limit are switchable house rules, GM Fear carries across expeditions, and Return to Bastion / new expedition / new campaign are three distinct, undoable resets. The Darkheart rule text (`OUTCOME_RULES`) is shown apart from the environment's own text, which the page reads by reference and never copies. Decision record: PD-099, contract: [docs/data-contracts/scene-composer.md](docs/data-contracts/scene-composer.md).

### Darkheart suitability (PD-104)

An environment serves a Darkheart outcome by the character of the place, never by what its text mentions: explicit tags in
`data/darkheart-suitability.json` plus one rule per outcome in `js/darkheart-suitability.js`; reviewed manifest scenes keep their
authored framing, the rest is derived (`suit-<envId>`). Participants (NPC, roster) and the optional GM Guidance
(`js/darkheart-guidance.js`) are separate; countdowns, treasure and named enemies in the source are never eligibility. Contract:
[docs/data-contracts/darkheart-suitability.md](docs/data-contracts/darkheart-suitability.md).

### Darkheart encounter engine

`js/darkheart-encounter.js` is the pure, advisory encounter assembler (the Scene Composer's four components: Outcome, Environment, NPC, Encounter). Every cost, budget and modifier comes from `BattlePoints.calculate()`, environment adversaries from the one Potential Adversaries parser, hand-off through the one FreshCutGrass encoder — never restate a cost, never invent or rescale a stat block, never read or write campaign state (GM Fear, Forest Difficulty, countdowns, expedition). Who is a candidate is decided by the scene (`encounter.themes` in the manifest) and the small explicit `data/darkheart-affinity.json`, never by name matching; only the Party Tier is ever recommended, and a scene that wants adversaries is topped up to six from the curated same-tier `neutral` theme (PD-108); an adversary whose source material a fragment leaves out is not assumed to fit. FreshCutGrass ignores a quantity (`q`) in a shared link (verified), so exports carry one entry per adversary, exactly like Prep. Decision record: PD-098/PD-099, contract: [docs/data-contracts/scene-composer.md](docs/data-contracts/scene-composer.md).

### Disclosure marker

Every in-place disclosure (Atlas card, Darkheart `<details>`, Journey inspector line, phone Filters button) shares one `▸` that turns 90° when open, drawn once in `css/styles.css`; its colour follows the surface's section labels via `--disclosure-color` (teal on the Atlas card only; muted parchment in Darkheart, Journey and the phone Filters button); a new one joins its two selector lists, never draws its own arrow. Floating menus and popovers keep `▾`. Decision record: [docs/product-decisions.md](docs/product-decisions.md) PD-125, detail: [design.md](design.md).

### Ambience links

Each environment card offers plain links to hour-long YouTube recordings in an **Ambience drawer** on its right edge (PD-146, the mirror of the trap drawer: a ♫ tab, the best match, the other matches, a Random recording button; below 1280px the ♫ button of the action group opens the same content in a sheet (centred from 641px, at the bottom edge on a phone), and each drawer has its own one-time hint) — they open in a new tab; the site never plays, embeds or preloads anything from YouTube. Data: `data/ambience.json` (hand-classified recordings from twenty-eight channels — three music/ambience channels, Michael Ghelfi Studios for nature soundscapes, its hell series, its settlements in trouble, its marching army and its battle soundscapes only, Relaxing White Noise for a few hand-picked rivers, seas and storms, Sword Coast Soundscapes for its sea and storm scenes and its Nine Hells only, Soundscapes & Ambience for its caves, dungeons and crypts only, AMBIENT METHOD for its forests and swamps only, The Ambience Channel for its towns, taverns, courts and temples only, Martia’s Muses for its deserts, mountains and snow only, Under Silent Sails for its sailing ships only, Tavern Musicbox for its magic and temple scenes only, The Sounding Realm for its two sanctums only, The Tavern Bard for its Nine Hells only, hyper cardioide for its heavens, astral planes and Spelljammer only, Ambience Lab for its space scenes and one airship only, Focus Soundscapes for 15 cyberpunk city scenes only, Adventurer's Music Pack for its two "Prepare for Battle" pieces and its two chase pieces only, plus seven channels that came in for their chase pieces (CritCadence, Ambient Grimoire, Zinkas the Bard, Francis Bonin Music, The Wizard's Retreat, Traveller's Rest — mood `action`, PD-134 — and Songs of Dice and Fire for its one heist piece) and were then classified in full: their hour-long place, mood and fight music listed, clips, songs, character moments, lofi and near-copies skipped (PD-134, 2026-12-18), plus, for thin scenes only (sewers, wastelands, camps, fires, dark libraries and labs — PD-124, 2026-12-18), further pieces of six of these channels and Crowsrest, Bard's Legacy and Legends of Fantasia, plus every channel's hour-long fights; their other videos `skipped` as `out of scope` — one fixed tag vocabulary, a 1–4 tag profile per environment), fetched lazily on the first card, never at startup. Matching is the pure `js/ambience.js` by the character of the place, never by words in a title: clashing moods never match, horror (dark tags or the `dark` channel) reaches only dark environments, combat music (the mood `combat`) only environments tagged `combat` (a chase or race tagged `action` — PD-134, pace before place — gets fast `action` recordings and fight music only),  and a recording's main place must be one of the environment's; a new environment needs a line in `environments` (the validator only warns; `/add-environment` step 9a writes and checks it) and `node scripts/ambience-report.js` lists new or vanished channel videos. Each Prep adversary also has one hand-picked fight recording (`adversaries` in the same file, a ♫ Battle music menu in the Prep Adversaries header and a ▶ in the art overlay, PD-141). Decision records: [docs/product-decisions.md](docs/product-decisions.md) PD-124 (recordings), PD-146 (the drawer).

### Trap base and trap drawer

`data/traps.json` holds 29 bilingual trap stat blocks (tier + the book's own type), traps only, no adversaries. Which environment offers which trap is a hand-made list, `data/environment-traps.json` (one to three equally fitting traps per environment, `[]` = none fits and no trap drawer; never scored or guessed); the pure `js/trap-match.js` deals one at random and keeps it until reload. Every environment needs a line (`validate-data` fails without it; `/add-environment` step 9b), and every new trap must be weighed against all environments and then listed in `reviewed_traps` (`validate-data` fails without it; `/add-trap`); `node scripts/trap-review-report.js [--trap <id> | --env <id>]` prints what to read, never a score. The **trap drawer** (PD-145) shows the dealt trap beside the environment card from 1280px and in a sheet below; its numbers follow the card's tier (going up, damage above the tier's band keeps its surplus instead of multiplying it), its text never links items, an environment with `[]` has no tab, and both files are fetched with the first card, never at startup. Decision records: [docs/product-decisions.md](docs/product-decisions.md) PD-143/PD-144/PD-145, contract: [docs/data-contracts/traps.md](docs/data-contracts/traps.md).

### Prep thumbnails

Session Prep's environment thumbnails (picker row and selected tile) wear their own painting, an approved thematic archetype picture, or the biome tile — resolved by `PrepArt.resolvePrepArt()` (`js/prep-art.js`) through one function, `prepEnvThumbAttrs()`. A picture must be mapped in `ARCHETYPE_FIT` AND reviewed at 48×48 (`all` / `strong` / `rejected` / `deferred`; no entry = never). Dedicated square cuts in `img/prep-art/` from the original masters; the Catalog/My Lists override tables are not read here. Decision record: [docs/product-decisions.md](docs/product-decisions.md) PD-091, detail: [docs/architecture.md](docs/architecture.md) "Session Prep thumbnails".

### Manual ordering

The selected cards on `#/prep` are manually orderable: `prep.environmentIds`
/ `adversaryIds` / `itemIds` **are** the display order — the central lists,
the session summary and the FreshCutGrass export read them as-is, and there
is no second order field. Never re-sort a selected list (the catalog
pickers keep their own sort). Desktop fine-pointer only; no reset-order,
undo, drag-to-delete or `+` grid cell. Pointer/geometry logic lives in
`js/prep-reorder-ui.js` and `js/prep-reorder-utils.js`; decision record:
[docs/product-decisions.md](docs/product-decisions.md) PD-012, detail:
[docs/architecture.md](docs/architecture.md) "Prep manual ordering".

### Journey map editor (internally "Journey 2")

`#/journey` is the one canonical Journey page and a GM tile editor on the original Valloren map (its tools are an always-visible labelled rail — Party, Route, Find Echo, Display menu, Campaign menu — beside a panel with a GM | Players segment, New region and the stock, plus a floating Undo / zoom / Fit bar; Player Preview is the same screen, panel and camera — PD-040, PD-057; generate a
batch → drag one / drag all remaining → move, return, Undo/Redo → local autosave; the
full JSON backup has no toolbar button — export is offered by the save-failed / conflict banners and before "Clear the whole map…", import by the unreadable-map banner).
The GM editor is not offered on touch-only devices (`(pointer: coarse) and (hover: none)` shows an explanation page instead, PD-048); the player page is. The rules live in the pure `js/journey2-model.js`
(document, placement policy, atomic commands, history); the view only builds
commands. Route cutover (PD-029): `#/journey` (+ `/env/<id>`) is the only public route;
`#/journey2[/env/<id>]` is a replace-redirect kept for old bookmarks; the standalone generator page is retired.
The `journey2` prefix in modules, `j2-*` classes, `css/journey2.css` and the four `dhcodex_journey2_*` storage
keys is a retained internal name — never rename the keys without a migration plan, and never say "Journey 2" in public text.
It owns exactly those four storage keys; a corrupt saved map is never autosaved over;
preparation never implies discovery; original markers are immutable. Fog of War is
cell-based campaign data (`playerVisibility`), hidden by default, edited only by Reveal/Hide strokes made inside Player Preview (PD-034;
one stroke = one Undo entry; the camera is a remembered view preference in `dhcodex_journey2_ui`) and rendered to players solely through the pure projection
`js/journey2-projection.js` (Player Preview now, print later); the fog is translucent over the whole base map with
no cut-outs except the printed title, compass and scale lettering (plain padded rectangles, PD-063), so its labels and sanctuary icons stay readable (PD-020/PD-024). The prepared map stays continuous: a
later region must share a full edge with ANY placed tile, an ordinary place/move/return may never increase the
number of prepared areas (non-worsening, so an already split map stays editable), and the only override is the
confirmed "Start separate area" dialog on the exact attempted candidate (transient `allowDetached`, never stored;
PD-024). Every region gets a derived, never-stored thick boundary — one divider between regions, thin
same-region edges — that Player Preview draws only between revealed cells via the projection (PD-021/PD-024). Regions are
read in one transient, GM-only Region Inspector over the map (opened from a hex
or a card's Inspect button, independent of the expanded card, never persisted,
never in history); the sidebar only generates, places and deletes. Soul Echoes are GM-only
campaign data (`soulEchoes`, at most nine sanctuaries): one Campaign-menu item places all nine by the
book's west-to-east rule, one removes them, and they never reach print; drawn as the "Echo Resonance" marker — broken ripple rings round a core, and a separate static spent drawing once collected, never the live one dimmed (PD-071); players see only a Collected Echo on a revealed sanctuary hex (PD-022, PD-052).
Generated sanctuaries are GM-only too (`sanctuaries.entries`, one per printed sanctuary icon, numbers not
sentences): one Campaign-menu item rolls all 56 through the book's sanctuary tables (`journey2Generator`), clicking an icon opens an
overlay with Delete / Reroll / close, and none of it reaches Player Preview or print (PD-023). The same press deals each sanctuary AND Horizon / Marrogate one catalog Environment tagged `settlement` (`entry.environmentId`, `sanctuaries.destinations`; no filter, Reroll re-deals, Change reuses the hex picker, Horizon / Marrogate get a mini overlay with Reroll and Change — PD-081).
A placed hex carries one optional catalog Environment (`tile.environmentId`, id only; follows the tile, dies with
it; GM-only, never in Player Preview or print — PD-025). It is dealt automatically at placement (PD-033): from the region's biome
list via the existing adapter, least-used-in-the-region first and random among equals (pure `js/journey2-env-deal.js`), carried
inside the atomic `place` command; none for an overtaken region. The Region Inspector (opened from a hex, never from a card)
offers only Change — no Choose, no Detach.
Biome Tint (PD-026): a faint derived wash inside each placed hex from its Habitat (palette only in `js/journey2-biome-tint.js`;
Shadowblight keeps the Habitat colour, a fully overtaken region uses a violet-grey fallback); never stored; the "Biome colors" switch (Display menu, PD-066) lives
in `dhcodex_journey2_ui`; Player Preview tints revealed cells only (the projection omits it for hidden cells); black-and-white print
(`buildPrintProjection`) carries no tint at all — never grayscale.
Sanctuary names (PD-027): the only sanctuary datum players ever get is a name the GM revealed by hand
(`playerVisibility.revealedSanctuaryNameAnchorIds`, independent of fog; projection `sanctuaryLabels: [{ anchorId, name }]` and nothing else);
reroll keeps it, delete removes it atomically, Soul Echoes stay secret.
Locate Soul Echoes (PD-030): a GM-only toolbar tool — pick the party's hex, an animated sixteen-point compass answers with a DIRECTION toward the nearest uncollected Echo (pure `js/journey2-locate.js`;
straight-line distance, one frozen RNG draw for ties, "here" on the Echo's own hex) and nothing else (never name, distance, route or target; Fog and names untouched). Its state is transient;
only `soulEchoes.collectedAnchorIds` (Available / Collected, set from the sanctuary overlay, cleared by generating/removing Echoes) is persisted; none of it reaches Player Preview or print.
Shadowblight control (PD-041): a Locate result also opens a red dashed frame + bubble [−] N [+] [×] under the party's hex; each + moves the nearest block(s) of Shadowblight X's one hex closer (pure `js/journey2-shadow-marks.js`; deterministic, − is exact; fully overtaken blocks keep their skulls and release one X each; no sanctuary / destination / skull hex, water not yet an obstacle). Unlike the compass this IS map state: `doc.shadowMarks = { added, suppressed }` (a delta over the regions' implied X's), one bubble session = one Undo entry, × leaves the X's where they are, players and print see them only on revealed cells.
Player map print (PD-028): "Print player map" in Player Preview opens a Print Preview that IS the print — exactly eight A4 portrait sheets (PD-073: a 4 x 2 grid of butt-joined tiles of the original map, cut like the campaign frame's own printable: a printed sheet label on each (the map's own edge is the cut line, no frame),
SVG over the raster), built by the pure `js/journey2-print.js` from the print projection. Screen Player Preview keeps its fog hatch; the print
draws NO fog: fog is a data filter, so unrevealed cells are the untouched Old Valloren map and hidden content is absent, not hidden. Black and white: no tint
(omitted, never greyed), no Environments, Soul Echoes or GM data; sanctuary names only when revealed by hand. Never a screenshot; camera/zoom/sidebar are irrelevant.
Route Planner (PD-031): a GM-only, navigator-style toolbar tool — pick A then B and two parallel lines are drawn on the map, each with a bubble ("12 hexes · 15 days"): Fastest (default; travel days = the Terrain
Ratings of the hexes entered; sanctuary / Marrogate / Horizon hexes are known and cost 0) and Shortest (hex count), computed by the pure `js/journey2-route.js` (A*, six-neighbour grid, admissible heuristics,
deterministic ties). Click a bubble to select a route, click the selected one for details; no permanent panel. "Fewer encounters", Swap and the strategy tabs were dropped. Terrain is never invented for
ungenerated cells: Fastest enters only known hexes, and Shortest then reports days as Unknown. It reads no Fog, Echoes, Environments or Shadowblight, writes nothing (no history, storage or fog change),
recomputes on edits, is mutually exclusive with the other map tools, and never reaches the print (it also runs in Player Preview and on the player page over what players know, PD-052).
Encounter Roll (PD-039): a GM-only "Nd6" button in the Region Inspector's Encounter header (N = the region's Terrain Rating; pure `js/journey2-encounter-roll.js`, fixed d6): the dice stay visible, ones red,
"Encounter!" on any 1 (red frame + "Triggered" flag on the Encounter section) or "No 1s" + a reminder that a Fear may be spent; transient, never stored, never in Player Preview or print.
A fully overtaken region (PD-038) has no roll: its inspector keeps only the title, badge and Return, and its card has no Inspect button.
Party marker (PD-045): ONE gold concave-star marker, a rail tool (shortcut P) in the GM view AND Player Preview; `doc.party = { cell, shown }` (`setParty`, one Undo entry per drop / drag / toggle); first show follows the cursor until a click, then it is dragged hex to hex and ALWAYS outranks every other map interaction (fog brush, tile drag, Locate / Route picks) — except the Route Planner's own A / B pins, which can be dragged and win while the planner is open (PD-051). While shown, its hex and the six neighbours are lit for players — DERIVED in the projection (`Model.getVisibleCellSet`), never written to `playerVisibility`; hiding removes marker and light and remembers the position. It is in the player print (black star, its seven cells present). A placed, shown marker is the origin of Locate and point A of the Route Planner (A can still be re-picked with Esc); the tools never move it. Mouse only; no touch.
Shareable player link (PD-052): a **Player link** button in Player Preview copies `…#/map/<link>` — a read-only snapshot of exactly what Player Preview shows (pure `js/journey2-share.js`: snapshot built from the
player projection so fog is already applied, strict binary format 1 -> deflate -> base64url in the URL fragment; the decoder rebuilds a SYNTHETIC map document that the unchanged projection / route code run on).
`#/map/<link>` is **phone-first** — phones are its primary platform, so every change there is designed and verified at phone width before desktop (PD-067). On a phone its Legend, Display and route details are one family of bottom sheets, the route summary docks above the bar and Fit sits top right (PD-083); opening the details lifts a route the sheet would cover just above it — the one sheet that moves the camera. It mounts the same `Journey2View` in `playerMode`: NO storage (it never touches a `dhcodex_journey2_*` key), no GM controls, always the preview, touch pan / pinch zoom, the site's RU / EN switch.
Plan Route also runs in Player Preview and on that page, knowing only revealed tiles (+ printed sanctuary icons) and without the encounter estimate. The projection carries `collectedEchoes` (a Collected Echo on a
REVEALED sanctuary hex only; Available Echoes stay secret; the print draws it as the same static spent marker in black and white, PD-077). Formats 1–5 are frozen (2 = 1 plus the GM's camera; 3 = 2 plus the "Regions" flag, PD-062; 4 = 3 plus the "Sepia map" and "Biome colors" flags, PD-066; 5 = 4 plus the revealed destroyed sanctuaries, PD-070; 5 is written, 1–4 still read, a link older than 4 reads as sepia and biome colors on, older than 5 has no ruins) — a layout change is a new version.
Destroyed sanctuaries (PD-070): five of the 56 printed sanctuaries the GM marks burnt out (Campaign menu, third group; `doc.destroyedSanctuaries = { anchorIds }`, a constant five, button-only, one Undo entry) — never the same sanctuary as a Soul Echo (the model refuses an overlap both ways and each planner skips the other's set). On screen each is a procedural canvas fire and smoke plume (`js/journey2-ruin-fx.js`: one tall blaze, lower breathing pockets, smoke up and right over two neighbouring hexes, level of detail by on-screen size; one still frame under reduced motion). Unlike an Echo, players see it: Player Preview and the player page draw it ONLY on a revealed hex (projection `destroyedSanctuaries`; the legend line exists only while one is visible), the black-and-white print draws the very still frame of the screen's fire and smoke in grayscale (PD-077), and the link carries only the revealed ones (format 5).
Shadowblight FX (PD-072): on SCREEN (GM view, Player Preview, player page) Shadowblighted land is the approved Hybrid living shadow (`js/journey2-shadowblight-fx.js`: one continuous WebGL-rendered field per connected area, canvases in the overlay SVG, transported noise, throttled, idle during camera moves / off-screen / hidden / reduced motion = still frame) and Fully Shadowblighted land is a torn hole (CSS mask on `.j2-ground` only, static rim) onto the approved Nebula (`img/journey2/void-nebula.webp`) in `.j2-cosmos`, which is OUTSIDE the camera transform and never moves or scales with the map; no X and no skull on screen, no living shadow inside a tear (overtaken cells are never shadow members), printed icons over a tear redrawn as parchment patches. The GM view darkens Shadowblighted tiles ∪ current X marks (a walked X carries its shadow, no trail); players get only the projection's revealed X's and tears. The print keeps no FX and draws the X (revealed, where it stands now — reversing the 2026-10-16 "X never prints" amendment) and the skull. No style selector, no user quality setting; without canvas / CSS masks every glyph stays.
Display menu (PD-066): "Biome colors", "Sepia map" and "Regions" live in one rail menu, **Display**, visible in the GM view, Player Preview AND the player page (Campaign keeps only Echoes and sanctuaries, GM-only); the link carries the GM's three values as the player page's defaults, a viewer's change lasts for that page load only (no storage there), and Biome colors now also governs Player Preview.
"Regions" (PD-062): a display switch (default off, `regionIcons` in `dhcodex_journey2_ui`) that draws ONE icon per region instead of one per hex, as in the book — GM: all of a region's hexes; Player Preview / player page: only its revealed hexes (a one-hex region shows its own icon, connected revealed hexes share one); picked by the pure `Geo.pickRegionIconCells`; the print is unchanged.
Campaign menu housekeeping (PD-074): **Return Shadowblight home** resets `shadowMarks` (`added` and `suppressed` both emptied; one Undo entry) and **Clear the whole map…** empties every campaign field via `replaceDocument(Model.emptyDocument())` — not undoable, so two dialogs (the first offers a backup download) and a `store.savePrevious` recovery copy come first; camera, Display switches and other storage are kept.
Static effects (PD-076): the Display menu's device-wide switch (key `dhcodex_motion`, outside the four `dhcodex_journey2_*` keys, so the player page may use it; follows the system's reduced motion until the user chooses) draws Soul Echo, destroyed sanctuaries and Shadowblight as one still frame; not in the link, the map or print.
Rendering and performance (detail: [docs/architecture.md](docs/architecture.md) "Journey 2 on phones: light raster and camera layer", "Shadowblight FX"): touch screens load the half-resolution light raster; `.j2-world` carries `will-change: transform` only while the camera moves; the camera is clamped to the map and zooms out no further than Fit (PD-059); the Shadowblight FX are throttled and idle during camera moves, off-screen or hidden, the ruin FX skip off-screen instances, both draw one still frame under reduced motion / "Static effects", and the Nebula cosmos sits outside the camera transform. The FX are presentation only — document, link and print data never depend on them.
Decisions:
[docs/product-decisions.md](docs/product-decisions.md) PD-081/PD-078/PD-077/PD-076/PD-074/PD-073/PD-072/PD-071/PD-070/PD-066/PD-067/PD-068/PD-048/PD-057/PD-052/PD-015/PD-016/PD-018/PD-020/PD-021/PD-022/PD-023/PD-024/PD-025/PD-026/PD-027/PD-028/PD-029/PD-030/PD-031/PD-032/PD-033/PD-034/PD-039/PD-040/PD-041/PD-045/PD-051 (Place all rolls a random frozen footprint per press), detail:
[docs/architecture.md](docs/architecture.md) "Journey 2 map editor",
[.claude/rules/browser-state.md](.claude/rules/browser-state.md).

## Commands

```bash
node --test tests/*.test.js               # unit tests for every pure module + validator
node scripts/validate-data.js             # semantic validation of data/ (incl. the Darkheart manifest)
node scripts/darkheart-review-report.js   # Darkheart review queue: pending/stale environments and scenes (read-only)
node scripts/trap-review-report.js        # what is not linked between traps and environments yet (read-only)
node scripts/build.js                     # copy runtime files into dist/
node scripts/version-assets.js            # stamp content-hash versions into dist/index.html
node scripts/check-asset-versioning.js    # verify the versions above are correct
node scripts/check-unlisted-build.js      # verify dist/ still holds the unlisted model
node scripts/check-journey2-build.js      # verify no Journey development material is in dist/
```

Except `darkheart-review-report.js` and `trap-review-report.js` (read-only review aids, not CI steps),
these are, in this order, the exact sequence `.github/workflows/deploy.yml`
runs before every deploy. Run the first two after any `data/`/`js/`/`css/` change; run the
full chain after touching `index.html`, the build scripts, or the
versioning wiring itself.

## Documentation routing

| Working on... | Read |
| --- | --- |
| A UI-facing change | [design.md](design.md), [.claude/rules/ui.md](.claude/rules/ui.md), [docs/manual-qa.md](docs/manual-qa.md), or run `/implement-ui-change` |
| Environment/adversary/region/item data | [.claude/rules/data.md](.claude/rules/data.md), [docs/data-contracts/environments.md](docs/data-contracts/environments.md) |
| Trap data | run `/add-trap`; [.claude/rules/data.md](.claude/rules/data.md), [docs/data-contracts/traps.md](docs/data-contracts/traps.md) |
| Importing/correcting an environment | run `/add-environment` (then check the Darkheart review queue, [docs/data-contracts/darkheart-scenes.md](docs/data-contracts/darkheart-scenes.md)) |
| Proofreading environments (EN + RU) | run `/audit-environments` — obvious defects are fixed, not just listed |
| Storage, routing, or Lists/Prep persistence | [.claude/rules/browser-state.md](.claude/rules/browser-state.md) |
| Build, versioning, or deployment | [.claude/rules/build-and-deploy.md](.claude/rules/build-and-deploy.md) |
| Product behavior / "is this intentional?" | [docs/product-decisions.md](docs/product-decisions.md) |
| Russian translation terminology | [docs/translation-glossary.md](docs/translation-glossary.md) |
| Where something lives / how the app is wired together | [docs/architecture.md](docs/architecture.md) |
| What the product is, how to run/deploy it, where storage and sharing limits are | [README.md](README.md) |

## Definition of done

A change is done when:

- Applicable automated tests pass (`node --test tests/*.test.js`, plus
  `node scripts/validate-data.js` for a `data/` change).
- Relevant validators/checks pass (see "Commands" above for which apply).
- A user-visible change has been verified in the running app, not just
  covered by unit tests — see [docs/manual-qa.md](docs/manual-qa.md).
- A durable decision or convention discovered along the way is written into
  the canonical file that owns it (`docs/product-decisions.md`, the
  relevant `.claude/rules/*.md`, or `docs/architecture.md`) — not left only
  in a scratch plan under `.claude/plans/`, a commit message, or this
  conversation.

## Git workflow

Once an implementation meets the "Definition of done" above, commit and
push it automatically — code, data, and docs alike — without a
confirmation round. Report what landed rather than asking whether it
should be committed; this authorizes that autonomy in advance, per the
system prompt's own escape hatch for durable instructions. Before
committing: run `git status` and `git log -1` (multiple sessions may
share this working tree — a dirty tree or a HEAD that moved is another
session's in-flight work, not yours to commit around; say so and let the
user sequence it instead).

## Session model and effort

The user authorizes in advance, without a confirmation round, switching
the session model with `set_session_model` and the effort with
`set_session_effort` based on the kind of request:

- Discussion, brainstorming, analysis, "think about" questions → Opus
  (`claude-opus-5-5`), `high`.
- Implementation tasks → Sonnet (`claude-sonnet-5-5`), `medium`.
- A mixed request ("discuss and then implement") → Opus `high` for the
  discussion; switch to Sonnet `medium` once the implementation starts.
- Unclear → do not guess; restore the user's original model and effort
  (the values on the UI switches).

Before the first change in a session, read the current model and effort
(e.g. via `get_session`) and remember them as the original. Restore them
whenever a request is unclear. A change takes effect from the next request,
not the current one. Mention a switch in one short line.
