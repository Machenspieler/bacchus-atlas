---
paths:
  - "data/**/*.json"
  - "scripts/lib/darkheart-scenes.js"
  - "scripts/validate-data.js"
  - "tests/data-validation.test.js"
---

# Production data conventions

Read [docs/data-contracts/environments.md](../../docs/data-contracts/environments.md)
for the environment schema in full before editing `data/environments.json`.

- **English source text is canonical — but obvious author errors are
  fixed.** When importing or correcting a stat block, the English text is
  what the source book says — don't paraphrase, summarize or embellish it.
  Clear author errors are corrected in the data rather than preserved
  (owner decision, 2026-10-27; Resting Dagger books in particular are full
  of them): typos and broken grammar ("does fails", "PCs connections",
  "food stuffs"), a mis-named adversary ("Mask Thief" for Masked Thief), and
  a feature name copy-pasted from another stat block that doesn't match its
  own text (Lion Ascendant's "Thick Snow" → "The Lion Favors the Bold").
  Every such fix is never silent: list each one in the report (and name a
  renamed feature in the commit message). An ambiguous phrase whose intended
  meaning you'd have to guess, or a change that would alter mechanics, is
  proposed to the owner first, not applied. Deliberate wordplay is not a
  typo — see the glossary's proper-noun note.
- **House style for environment English text** (normalize on import, in
  the same pass as the typo fixes): game terms capitalized — Stress, Hope,
  Fear, Advantage/Disadvantage, Experience, "<Trait> Roll" ("Agility Roll",
  not "Agility roll"); American spelling (armor, rumors, favor); curly
  apostrophes and quotes (’ “ ”), never straight ones; the first impulse
  starts with a capital letter, the rest lowercase (RU likewise); one
  spelling of a proper noun across an entry ("Teal-Heart" everywhere).
- **Adversaries are named by their canonical full name.** In feature text,
  an adversary is written as its standard bestiary name from the core book /
  Hope & Fear (`Fallen Warlord: Realm-Breaker`, not "a Warlord:
  Realm-Breaker"; `Head Guard`/`Archer Guard`, not "Guard Captain"/"Guard
  Archer"), and its RU form is the one in `data/prep.json` (`Полководец
  Падших: Губитель Миров`), so the reader knows exactly who it is. In
  `potential_adversaries`, keep the book's group form ("Fallen (Shock
  Troop, Warlord: Realm-Breaker)") only where
  `js/potential-adversary-utils.js` already expands it to the full names —
  check with `envAdversaryNames()` that every member resolves. The Russian
  mirrors the book's form, short or full, member by member. **When the
  parser can't expand a group the book prints, teach the parser, don't
  reword the data** (owner, 2026-12-30: text keeps the book's wording and
  style; only typos and punctuation are fixed).
- **Audits fix; they don't just list** (owner decision, 2026-10-27, after a
  309-environment proofreading pass). Every obvious defect found in a
  review — typos, punctuation, agreement, stray spaces or a Latin letter
  inside a Cyrillic word, a missing final period, house-style slips, an
  EN/RU mismatch with one clear right answer — is fixed in the same pass,
  then reported. Listing them and waiting for a go-ahead is the wrong
  default. Only a genuinely ambiguous case (needs the printed book,
  changes mechanics, a real terminology choice) is asked about, and then
  with a recommendation. When the owner says "decide logically", decide and
  state the choice. Workflow: [.claude/skills/audit-environments](../skills/audit-environments/SKILL.md).
- **Items follow the catalogue.** `data/items.json` (names, Russian names,
  aliases and the wording of an item's properties) is the source of truth
  for any item named inside an environment. Check an item mention against
  the catalogue, never by comparing the English and Russian text of the
  environment with each other (Orphanmaker River: the EN "soft ground" was
  right and the RU "твёрдой земле" wrong — the Lakestrider Boots item says
  "as if it were soft ground"). A parenthetical that restates an item's
  property is shortened from the catalogue text, not paraphrased.
  `node scripts/check-item-references.js` lists name mismatches.
- **Structural defects are fixed structurally.** Text of one feature
  glued into another's description (Forum Between Worlds' "Um, Actually…"),
  a prompt sentence that belongs to the description, a question stranded in
  the description beside an empty prompt, two impulses merged into one
  entry, a reference to a feature that doesn't exist (Prophetic Nightmare's
  "Recurring Dream" is "Once More, With Feeling"): split, move or retarget,
  keeping both languages aligned.
- **A feature that starts a Countdown comes before the features that
  refer to it** (owner decision, 2026-12-18): when a later feature in the
  source sets up "the Countdown" that an earlier one ticks, move the
  setting-up feature first (Lair of the Lava Lord: "Lava Lord’s Ritual"
  before "Forces of the Lava Lord"). Report the reorder; the text itself
  is unchanged.
- **A countdown's size is stated once per feature.** If the header says
  `Countdown (#PCs + 2)`, the body says "activate the Countdown", not a
  second size (Dark Forest Revel had +2 and +1). When the two disagree, the
  header's value stays.
- **A "(Any)" placeholder in `potential_adversaries` is left as the book
  wrote it.** The app already expands it itself — the PD-008 family rosters
  in `js/potential-adversary-utils.js` (Jagged Knife, Cultists, Assassins,
  Vault Guardians, Outer Realms, …) and the per-tier Beasts roster — so
  rewriting the text would narrow Prep's recommendations and drop the
  Beasts tier links. Only where no roster exists *and the owner asks* is it
  made explicit with the tier's official group form from `data/prep.json`
  (Prophetic Nightmare, Time Loop Atlas: "Demons (Avarice, Despair, Hubris,
  Jealousy, Wrath)", as in Ancient City). Open design question (owner's
  proposed rule, not built): expand "(any)" for families without a roster
  by tier — at the environment's tier, or every tier when that has 0-2
  adversaries, tier-filtered only for big pools such as Beasts — and keep
  the whole list to 6-7 different adversaries, 8 at most, never 9+.
- **A missing `difficulty` is intentional** (Epic Duel prints none): never
  add a number, never report its absence.
- **Setting-specific terms are flagged, not "fixed".** A word that only a
  campaign frame explains (Fractus' "personal gliders" in Empty Cliffside
  Village — not the catalogue's Glider/Парашют item) can't be settled from
  the data; leave it and ask for the frame's text.
- **Range wording in Russian text:** "на Средней дистанции" or "в пределах
  Средней дистанции", never "в Средней дистанции" (glossary). Very Close
  is «Близкая дистанция», never «Очень Близкая»; Far is «Далёкая
  дистанция», never «Дальняя» (daggerheart.ru/rule/range; `validate-data`
  fails both).
- **Roll outcomes are bullets, never run-on prose** (owner decision, 2026-12-07, after Bandit Hideout's
  "Fight Your Way Through" read as one block). When a feature lists what happens per roll result — Success /
  Failure, with Hope / with Fear, Critical Success, "On a success… On a failure…" — the intro stays a paragraph and
  each outcome is its own `\n- **On a success,** …` line, in `en` and `ru` alike (RU: `\n- **При успехе** …`). Keep the
  source's own words: bold the lead-in ("On a success with Fear,"), don't reword it — a changed English word in
  a pinned Darkheart feature makes the scene stale (PD-097). A one-line outcome sentence on its own is ordinary
  prose; the rule starts at two outcomes. An existing content list (plants, clues) that follows the outcomes is
  separated from them by a blank line (`\n\n- …`), or the renderer merges the two lists. The `Label:` form
  (`- **Success with Hope:** …`) is equally valid where the book prints a table of results. `scripts/validate-data.js`
  fails on two or more consecutive outcome-led sentences in one paragraph (`hasUnformattedOutcomeRun`), in both
  languages.
- **Preserve source formatting the renderer supports**: Markdown-style
  bullets (`\n- **Label:** ...`), numbered lists, line breaks, bold/italic,
  and dice notation are never normalized away — see
  `renderRichText()`/`renderBulletBody()` in `js/app.js` for what actually
  renders.
- **Stable IDs never depend on the Russian translation.** An environment's
  `id` is derived from (or matches) its English name; renaming or refining
  the `ru` field must never change `id`, since routes, lists, and Prep
  Prep selections all reference it.
- **Prep adversary `name.en` must match FreshCutGrass exactly.** The
  FreshCutGrass export/links look adversaries up by exact name
  (`freshcutgrass.app/data/adversary/adversaries.json`), including colons
  and curly apostrophes (`Fallen Warlord: Realm-Breaker`,
  `Will-O’-The-Wisps`). Never "tidy" those punctuation differences; `id`
  stays unchanged, and `adversary-translations-manual.json` keys follow
  the same spelling.
- **Don't invent a missing optional field.** `lore`, `biomes`, `source`,
  `featured_adversaries`, `story_seeds`, `rawText`, and an absent/empty `ru`
  translation are all legitimately optional — leave them out rather than
  fabricating plausible-sounding content.
- **Preserve optionality when touching the schema.** Don't make an
  optional field required, and don't add a new required field without
  updating every existing record (or making it optional too).
- **Bilingual fields stay structurally aligned.** Where a field is
  `{ en, ru }`, both languages should describe the same content at
  roughly the same granularity (same number of list items, same
  `{n}`-placeholders) even though the prose itself differs.
- **Validate enum values and cross-file references before merging** —
  `type`, `features[].type`, `role`, `range`, `damage_type`, `biomes`
  membership, a region's `environments` list, a `featured_adversaries` id,
  an item alias/craft target. `scripts/validate-data.js` catches these, but
  don't rely on CI alone — run it locally first.
- **Don't reorder unrelated production records.** A diff for one
  environment/item/adversary should touch that record, not resequence the
  array around it.
- **A schema change requires validator and test updates in the same
  change** — a new enum value, a new cross-file ID reference, or a new
  production data file all need `scripts/validate-data.js` and
  `tests/data-validation.test.js` updated, not just the data itself.
- **Validation reports, it never rewrites.** `scripts/validate-data.js` is
  read-only: it never edits a data file, reorders an array, "fixes" a
  broken reference, or writes a baseline of its own. If it catches a real
  error in checked-in data, fix the data by hand — don't weaken the check
  that caught it.
- **One environment, one entry.** The validator fails when two environments
  with different ids have identical English features (type, name,
  description) after case, spacing, quote and punctuation are flattened —
  the same environment listed under two names (owner decision, 2026-10-30,
  after Underground Chasm turned out to be Demonic Abyss reprinted; the
  Incredible Creatures one was kept). Fix it by deleting one entry, not by
  tweaking text to slip past the check. Entries with no features never
  collide; same-name pairs stay a warning (Time Loop / Masquerade Ball
  Atlas editions differ on purpose).
- **Edited or new environments meet the Darkheart manifest.** After adding or
  correcting an environment run `node scripts/darkheart-review-report.js --env <id>`:
  a new id is "unlisted" (pending review; nothing to fix), an edited one lists
  any scene in `data/darkheart-scenes.json` that went stale. A changed English
  word, number or feature type in a pinned feature fails `validate-data` until
  a person re-reads it and re-pins or suspends the scene; punctuation, quotes,
  case and Russian-only fixes never do. Never edit the manifest's pins
  automatically and never rename a feature without checking it (PD-097,
  [docs/data-contracts/darkheart-scenes.md](../../docs/data-contracts/darkheart-scenes.md)).
- **New environments get an ambience profile.** Every new environment gets a
  line in `environments` of `data/ambience.json`: 1–4 tags from its
  `vocabulary` (places first, then moods), judged by the character of the
  whole place, with a mood that rules out the wrong recordings (`tense` /
  `dread` / `eerie` / `peaceful`) and horror tags only for a truly dark place; a chase, race or escape leads with `action` (PD-134).
  The biome + type fallback is a safety net, not a profile. Check that
  `Ambience.candidates()` gives at least three fitting recordings; fix the
  profile, never the matcher (PD-124, `/add-environment` step 9a).
- **New environments get a trap list.** Every environment has a line in
  `data/environment-traps.json`: one to three equally fitting trap ids, or `[]`
  when none honestly fits. Chosen by hand from the character of the place,
  never scored; `validate-data` fails without it (PD-144,
  [docs/data-contracts/traps.md](../../docs/data-contracts/traps.md),
  `/add-environment` step 9b).
- **A new trap is weighed against every environment.** Adding a trap to
  `data/traps.json` is half the job: run `/add-trap` (or
  `node scripts/trap-review-report.js --trap <id>`), add it to the lines where
  it fits, then to `reviewed_traps`; `validate-data` fails until it is there
  (PD-145).
- **Run `node scripts/validate-data.js`** after any change under `data/`;
  it's the same check CI runs before every deploy.
