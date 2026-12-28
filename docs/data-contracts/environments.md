# Data contract: `data/environments.json`

The environment is the core content record of the site — one Daggerheart
Environment Stat Block per entry. This document derives the contract from
the current production data, `js/app.js`'s rendering, and
`scripts/validate-data.js`'s `validateEnvironments()`; if any of the three
disagree, treat the validator and the rendering code as the actual
authority and correct this document.

## Representative example

```json
{
  "id": "defense-of-the-river-fort",
  "tier": 1,
  "type": "event",
  "difficulty": 10,
  "name": { "en": "Defense of the River-Fort", "ru": "Защита Речного Форта" },
  "lore": {
    "en": "Bandits assail the humble river-fort, hoping to use speed and numbers to overwhelm.",
    "ru": "Бандиты атакуют скромный речной форт, надеясь сокрушить его скоростью и численностью."
  },
  "impulses": {
    "en": ["Hold the line", "defend the land"],
    "ru": ["Держать линию", "защищать землю"]
  },
  "potential_adversaries": {
    "en": ["Jagged Knife Bandits (Hexer, Kneebreaker, Lackey, Lieutenant, Shadow, Sniper)"],
    "ru": ["Бандиты из «Зазубренного ножа» (Колдун, Коленолом, Шестёрка, Лейтенант, Тень, Снайпер)"]
  },
  "features": [
    {
      "type": "passive",
      "name": { "en": "Defended Crossing", "ru": "Защищённая переправа" },
      "description": { "en": "...", "ru": "..." },
      "prompt": { "en": "...", "ru": "..." }
    }
  ],
  "story_seeds": [
    { "title": { "en": "...", "ru": "..." }, "body": { "en": "...", "ru": "..." }, "prompt": { "en": "...", "ru": "..." } }
  ],
  "biomes": ["settlement", "aquatic"],
  "source": "Resting Dagger"
}
```

## Required fields

| Field | Shape | Notes |
| --- | --- | --- |
| `id` | slug string | Stable across renames — routes, Lists, and Prep selections all reference it. Never derive it from the Russian name. |
| `tier` | integer (1–4 in current data) | May be `null` for an explicitly tier-agnostic environment (rare — confirm intent before doing this). |
| `type` | one of `traversal \| social \| event \| exploration` | Enforced by the validator; translated for display via `type_*` keys in `data/i18n.json`. A source that prints another label (The Last Round Table's "Tier 2 Location") is stored as the nearest of the four — a place to explore is `exploration`. |
| `name` | `{ en, ru }` | Both required. Names need not be unique (PD-075): two environments may share a `ru` (or `en`) name — e.g. «Городской фестиваль» for Town Festival and City Festival — and a shared name is not a defect. Only `id` must be unique. |
| `potential_adversaries` | `{ en: string[], ru: string[] }` | Every environment has a non-empty list; when the source names none, use the literal placeholder `["None"]`/`["Нет"]` rather than an empty array or an invented creature. Drives search, display, and (when a name matches a `featured_adversaries` entry) the clickable stat-block link. |
| `features` | array of feature objects | See "Feature object" below. |

## Optional fields

`impulses`, `lore`, `biomes`, `source`, `featured_adversaries`, `story_seeds`,
`traversal`, `rawText`, `tiers`, `difficulty_by_tier`, and an absent/empty `ru` inside any bilingual field are all
legitimately optional — the validator only checks their shape when
present, and older entries not having them is expected, not a data gap to
backfill proactively.

- **`impulses`** — `{ en: string[], ru: string[] }`. When the source names none, omit the field (owner decision, 2026-11-06): the card and the overlay then print no Impulses row at all, no label and no placeholder. Never write `["None"]` or invent impulses.
- **`difficulty`** — usually a number. It may also be a bilingual
  `{ en, ru }` object for a non-numeric difficulty (e.g. "same as the
  opposing duelist's") — both `hasDifficulty()`/`envDifficulty()` in
  `js/app.js` render this form on the card. When writing one, phrase it so
  it doesn't repeat the word "Difficulty"/"Сложность" (the label is
  prepended automatically) — see the translation glossary's difficulty note.
  A missing `difficulty` is also legitimate (owner decision, 2026-10-27, PD-082): a
  source environment that prints none — Epic Duel is the one today — stays
  without the field. Never add a placeholder number, and never flag the
  absence as a data defect in an audit.
- **`tiers` / `difficulty_by_tier`** (PD-084) — an environment printed for
  several tiers ("Tier 2-4", "Difficulty 13/16/19"): `tier: 2` (the lowest),
  `tiers: [2, 3, 4]`, `difficulty: 13` and `difficulty_by_tier: { "2": 13,
  "3": 16, "4": 19 }`. Every listed tier is the environment's own (dot in the
  detail card, no rescaling); the validator checks the keys match `tiers` and
  `difficulty` equals the lowest tier's number. A multi-tier environment whose
  source gives its Difficulty only as a table inside a feature may instead
  carry the bilingual text `difficulty` pointing at that table and no
  `difficulty_by_tier` (owner decision 2026-12-01, PD-116; `pangeas-sundering` used it until
  2026-12-28 and now duplicates its table’s per-tier ranges in `difficulty_by_tier`, PD-142).
  A difficulty printed per tier as a range ("Difficulty 10-12 / 13-15 / 16-18 /
  19-21") keeps one `"low-high"` string per tier instead of a number:
  `difficulty: "10-12"`, `difficulty_by_tier: { "1": "10-12", "2": "13-15", ... }`
  (PD-142) — never the whole line as bilingual text; the card shows only the
  range for the tier being read.
- **The tier formula `T`** (PD-093) — in the `description` of an environment that has
  `tiers`, a bare `T` is the tier the card is read at: `Td6+T`, `(T)`, `(T+2, T+1)`,
  `(T)x2`. It renders as the number (`3d6+3` is a dice button); `T3/4` markers
  and the letter inside words are left alone; environments without `tiers` never
  read it.
- **Tables in a feature** (PD-084) — consecutive `| a | b |` lines inside a
  `description` (header row first, optional `| --- | --- |` rule) render as a
  table; keep EN and RU the same size.
- **`lore`** — a one-to-two-sentence bilingual flavor lead-in shown under
  the title, copied from the source book, not written fresh. Many older
  entries don't have it.
- **`source`** — a plain (non-bilingual) string book attribution, shown
  centered in the detail overlay footer. Never wrap it in a `{ en, ru }`
  object and never translate it.
- **`biomes`** — array of terrain tags, most to least characteristic. See
  "Biome tagging" below.
- **`tags`** — optional array of free-form groupings (PD-094). The only
  value today is `"storm"`, which the catalogue's Type dropdown offers as
  "Storms". Not a biome and not a type; the validator rejects unknown tags
  (`ENV_TAGS` in `scripts/validate-data.js`).
- **`featured_adversaries`** — `[{ id, display: "inline", expanded?: bool }]`,
  referencing a full stat block in `data/adversaries.json` by id. Optional;
  an unknown id is quietly skipped rather than erroring at render time
  (though the validator still flags it — cross-file references are
  validated even though rendering degrades gracefully).
- **`story_seeds`** — `[{ title: {en,ru}, body: {en,ru}, prompt: {en,ru} }]`,
  optional GM hooks excluded from search/filtering.
- **`traversal`** — `{ note: {en,ru}, features: [feature…] }`: situational
  rules (a storm the party must travel through) kept out of `features`, shown
  collapsed at the very bottom of the overlay under "Traversal (N)" with the
  one-line `note` saying when to use them. Features are ordinary feature objects
  (names carry no "(Traversal)" prefix) and take the tier formula `T`.
  Used by the 11 Fractus storms (PD-093).
- **`rawText`** — bilingual fallback prose for an environment not yet
  broken into structured `features`.

## Feature object (`features[]`)

```json
{
  "type": "passive | action | reaction",
  "name": { "en": "...", "ru": "..." },
  "description": { "en": "...", "ru": "..." },
  "prompt": { "en": "...", "ru": "..." }
}
```

`prompt` is optional (a GM-facing question, rendered as a separate italic
line). `description` supports the site's rich-text conventions — bullets as
`\n- **Label:** ...` lines, dice notation (`1d4`, `2d12`, …), and
auto-detected Fear-cost/condition-name emphasis; `prompt` renders as plain
text and does not support bullets.

A feature that lists roll outcomes (Success / Failure, with Hope / with Fear, Critical Success) writes each outcome as
its own `\n- **On a success,** …` line after an intro paragraph — never as run-on prose. `validate-data` enforces it
(see `.claude/rules/data.md`, "Roll outcomes are bullets").

A countdown is written `Countdown (6)`, or `Countdown (Loop 1d6)` /
`Отсчёт (Цикл 1d6)` for a looping one. A countdown sized by dice — `(2d3)`,
`(1d6)`, `(Loop 1d6)`, `(Loop 1d6+1)` — has **no fixed size**: its start is rolled
when its tracker first opens (`2d3` → 2–6, `Loop 1d6+1` → 2–7), and the tracker's
dice button rolls it again for a new scene or a Loop countdown's reset (PD-118).
The whole span is still one countdown button (`findCountdownMatches()` in
`js/app.js`, `tests/countdown-parsing.test.js`), never a dice-roll button. A flat
bonus is read only after a die: `(Loop 4+1)` is not a countdown. A printed size,
`(Loop 4)` / `(6 – Decreasing Loop)`, is never rolled.

A Challenge or Chase pair, `Challenge Countdown (6, 5)` / `Отсчёт Испытания (6, 5)` (also `Chase Countdown` / `Отсчёт Погони`), renders as
two buttons named for their roles, not for the keyword: **Progress Countdown (6)**
and **Consequence Countdown (5)** (RU «Отсчёт Прогресса (6)», «Отсчёт Последствий (5)»).
Both languages alike, visible text and accessible name (BUG-CAT-470): the English
qualifier stands in front of the keyword, so `findCountdownMatches()` takes it into a
pair's label, and `countdownPairLabels()` names the buttons
(`tests/countdown-parsing.test.js`). The data text is unchanged; the naming is done
at render time. Other multi-value lists keep the keyword on the first button only.

Several **named** countdowns started in one sentence — the keyword, a colon or comma,
then `Name (N)` items joined by commas / and / и: `start two countdowns: Yes (2d3) and No (2d3)`,
«три Динамических Отсчёта: Защитники (4), Население (4) и Инфраструктура (4)» — become one
button per item, labelled and captioned by the item's own name (`Yes (2d3)`, «Защитники (4)»;
«quoted» names lose the guillemets in the caption). The keyword stays prose. An item name is
one to three capitalised words or a «quoted» one (`COUNTDOWN_LIST_RE` in `js/app.js`); a list
that does not fit keeps the old one-button reading.

A **named** countdown also names its floating tracker: the name is shown small under
the number, so two trackers open at once ("Progress" and "Consequence") can be told
apart. `countdownCaption()` derives it at render time from the text itself, never
stored: English names the countdown in front of the keyword (`a Progress Countdown (12)`
→ "Progress Countdown", up to three capitalised words, sentence openers like "Start" /
"The" excluded), Russian behind it, often declined (`Отсчётом Прогресса (10)` →
«Отсчёт Прогресса»; the first name word is capitalised). A pair's buttons take their
roles. A bare `Countdown (6)` / `Отсчёт (6)`, or anything that is not plainly a name
(`Countdown die set to 3`, `Отсчёт достигает 5`), gets no caption and its tracker looks
as before. Write a countdown's name next to the keyword, as above, and the tracker
picks it up.

## Biome tagging

Eleven biomes describe real terrain and always take priority over the two
fallbacks — check them first, in this order, and tag any the card's own
text supports:

| id | covers |
| --- | --- |
| `underground` | caves, mines, fungal forests |
| `aquatic` | lake, sea, reef, delta |
| `wetland` | swamp, marsh, bog, fen |
| `grassland` | plains, veldt, savannah |
| `tropical` | jungle, rainforest, mangrove |
| `forest` | deciduous, evergreen, coniferous |
| `drylands` | desert, canyon, prairie, salt flat |
| `rolling` | hills, chaparral, moor, heath |
| `mountain` | plateau, montane, alpine |
| `frozen` | tundra, taiga, glacier |
| `badlands` | volcano, crystalline, barren |

Only when none of the eleven fits does an environment fall back to
`settlement` (a built, inhabited place: city, town, village, market,
castle, temple, base) or `universal` ("Other" — no terrain at all: planar
realms, space, dreams, abstract scenes, events that could happen anywhere).
**Never add a new biome id** — anything that isn't one of the eleven
belongs in `settlement` or `universal`. An environment may carry more than
one biome, most to least characteristic; never guess a terrain from the
name alone. `settlement` may also accompany terrain ids as a co-tag for a
built, inhabited place that lies on that terrain (`port-city`
`["settlement","aquatic"]`) — Journey deals sanctuary destinations from
`settlement`-tagged environments (PD-081); `universal` never mixes with
terrain (owner decision 2026-12-01, PD-116).

Choosing the biome is the importer's call — don't ask the owner for it,
just state the choice in the report (owner decision, 2026-10-27). Read the
text for where the place actually lies and how a party gets there, not only
for literal terrain words: a floating ruin in the sky is reached from the
heights, so Lion Ascendant is `mountain`; a world of ripped-up terrain and
ghastly chasms is barren, so Shattered Lands is `badlands`. Reach for
`universal` only when the place truly has no terrain at all. The biome is
also what deals an environment to a Journey hex of that Habitat (PD-033), so
ask "would a GM want this rolled in a `<biome>` region?". Never take a biome
from a feature name that is itself a copy error (Lion Ascendant's
copy-pasted "Thick Snow" had made it `frozen`).

## Cross-file references

| From | To | Validated by |
| --- | --- | --- |
| `featured_adversaries[].id` | `data/adversaries.json` entry | `validateEnvironments()` (unknown id is an error; render-time it's silently skipped) |
| an environment `id` | `data/regions.json`'s `environments[]` | `validateRegions()` — unknown id, or an id in more than one region, is an error |
| a matched name in `potential_adversaries` | a `featured_adversaries` entry's `name` (case-insensitive) | not schema-validated; a render-time text match only |
| a bulleted item-name mention in `description` | `data/items.json`'s `aliases`/`items` | not schema-validated; a render-time text match only |

## Fallback behavior

An unknown `featured_adversaries` id, a missing `lore`/`source`/`biomes`, or
an empty `story_seeds` all degrade to simply not rendering that section —
never a placeholder error or a broken layout. A `potential_adversaries`
name with no matching item/adversary link stays plain text.

## Rendering consumers

`cardHtml()` (catalog card), the detail overlay (`applyDetailRoute()` /
`detailViewState()`), `sortedFilteredEnvs()`/`envMatchesFilters()` (search
and filtering, via the search index — see
[docs/architecture.md](../architecture.md)), and Prep's environment
picker (`envPickerRowHtml()`, `centralEnvCardHtml()`) all read from the same
in-memory `state.builtinEnvs` array — there is no separate transformed copy
of environment data for any of these consumers.

## Compatibility considerations

Environment content is Daggerheart-compatible material; the word
"Daggerheart" is expected in `source` attributions and rules terminology
here, per [docs/product-decisions.md](../product-decisions.md) PD-004 — this
contract does not restrict that. English text is canonical (see
[.claude/rules/data.md](../../.claude/rules/data.md)); Russian translations
follow [docs/translation-glossary.md](../translation-glossary.md).

## Item names in feature lists (`data/items.json`)

Some features list loot as a bulleted list. A list item that names an entry of
`data/items.json` renders as a button that opens an item card over the
environment card; one that doesn't stays plain text. The file has two parts:

```json
{
  "aliases": { "Nursewood": "w62", "Древо-Нянька": "w62" },
  "items": {
    "w62": {
      "kind": "consumable", "src": "wondrous", "roll": 62, "img": "w62.webp",
      "en": { "name": "Nursewood Sap", "description": "…" },
      "ru": { "name": "Целебная Смола", "description": "…" }
    }
  }
}
```

- `items` holds both localizations and comes from the Daggerheart Loot
  Generator's own data (<https://artex-x.github.io/daggerheart-loot/>), which
  is also where item art and item pages are linked from at render time —
  neither is copied into this repository. `data/prep.json` references the same
  items by id for Prep's item picker (PD-006).
- `aliases` maps a name used in a stat block (the plant, `Nursewood`) to the
  catalogue entry it yields (`Nursewood Sap`). Items' own catalogue names work
  without an alias.
- Matching ignores case, punctuation and whitespace, and the name must fill the
  whole list item (or stand before a colon/dash); a mention inside a sentence
  never becomes a link.
- The optional `craft` field is the id of what the item upgrades into; the
  reverse direction ("Crafted from") is derived.
- Russian plant names in stat blocks follow the loot generator's own RU item
  names (so "Тенелилия" opens "Лепестки Тенелилии"); when translating a new
  environment, take a plant's name from its item's RU name, never translate it
  fresh.

## Environment background art

An environment may have art that fills the screen behind its open card
(slightly blurred and darkened; everything interactive stays in front).

1. Put the original PNG in `img/env/src/` (gitignored, never committed),
   encode a JPEG named after the environment's `id` to `img/env/<id>.jpg`, at
   the master's own pixel width (the blur is light, so an upscale would show).
2. Add that `id` to the `ENV_ART` set in `js/app.js`. The set is listed by hand
   so environments without art never probe for a 404.

The image must be **landscape, 1536 × 1024** (the layer covers a landscape
screen with `object-fit: cover`); biome art in `img/biomes/` is the opposite,
portrait, because it is cropped into a narrow card banner. Composition is built
around the 720 px centred card: keep the middle calm and anything meant to be
seen in the side thirds. No cache-busting step is needed — see
[.claude/rules/build-and-deploy.md](../../.claude/rules/build-and-deploy.md).
Under 641 px the card fills the screen and the image is not loaded. Two CSS
knobs in `css/styles.css`: `--bd-blur` on `.env-backdrop` and
`--ink-overlay-art` on `:root`.
