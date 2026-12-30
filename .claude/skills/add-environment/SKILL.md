---
name: add-environment
description: Import, translate, validate, and add or correct a Daggerheart-compatible Environment Stat Block in the project's environment data.
disable-model-invocation: true
argument-hint: "[source file, image, PDF, text, or environment identifier]"
---

Import or correct the Environment Stat Block described by `$ARGUMENTS` in
`data/environments.json`.

## Workflow

1. **Read `$ARGUMENTS`** — the source material or the identifier of an
   existing environment to correct.
2. **Read the canonical documents**:
   - CLAUDE.md
   - [.claude/rules/data.md](../../rules/data.md)
   - [docs/data-contracts/environments.md](../../../docs/data-contracts/environments.md)
   - [docs/translation-glossary.md](../../../docs/translation-glossary.md)
3. **Locate and inspect the supplied source** (pasted text, an uploaded
   file, an image, a PDF). If an image or PDF can't be read reliably with
   the available tools, stop and report exactly what's missing rather than
   guessing or hallucinating its content.
4. **Treat the English source text as canonical** — do not summarize,
   rewrite or embellish it. Preserve headings, bullets, numbered lists,
   line breaks, prompts, emphasis, and mechanical notation where the
   current format supports them (see the data contract's "Feature object"
   section for what's supported). A line-break hyphen in the PDF
   ("Agil-ity") is not part of the word.
4a. **Fix obvious author errors and apply the house style** per
   [.claude/rules/data.md](../../rules/data.md): typos, broken grammar, a
   mis-named adversary, a feature name copy-pasted from another stat block;
   capitalized game terms, "<Trait> Roll", American spelling, curly
   apostrophes/quotes, capitalized first impulse. Write each adversary in
   feature text by its canonical full name (EN from the bestiary, RU from
   `data/prep.json`). Never silent: every fix goes in the report. Anything
   ambiguous, or that would change mechanics, is proposed first.
4b. **Check structure and references, and fix them.** Text of one feature
   glued into another, a prompt sentence that belongs to the description, a
   question stranded beside an empty prompt, merged impulses, a reference to
   a feature that doesn't exist, a countdown size stated twice, a "(Any)"
   placeholder in `potential_adversaries`; every item mentioned follows
   `data/items.json` (`node scripts/check-item-references.js`). See the
   matching bullets in [.claude/rules/data.md](../../rules/data.md). An
   omitted `difficulty` stays omitted when the source prints none. A stat
   block printed for several tiers ("Tier 2-4", "Difficulty 13/16/19") gets
   `tiers` + `difficulty_by_tier` (PD-084); one whose per-tier difficulty is a
   range ("Difficulty 10-12 / 13-15 / 16-18 / 19-21") gets one `"10-12"`
   string per tier in `difficulty_by_tier` (PD-142) — never the whole line as
   bilingual text.
5. **Create or verify a stable `id`.** Check for an id collision by
   searching the whole of `data/environments.json`, not just the obvious
   candidate. A Russian (or English) name equal to another entry's is
   allowed (PD-075): keep the natural translation, don't invent a variant,
   and just mention the shared name in the report.
6. **Populate only the fields the source actually supports** — don't
   fabricate `lore`, `prompt`, `potential_adversaries`, `story_seeds`,
   `source`, `biomes`, or a translation the source doesn't provide. Missing
   optional fields are the expected, normal state.
7. **Translate the Russian fields** using
   [docs/translation-glossary.md](../../../docs/translation-glossary.md)
   terminology; for a term not yet in the glossary, translate by sense and
   flag it as unverified rather than presenting it as settled.
8. **Keep the English and Russian structures aligned** — same number of
   list items, same placeholder counts, same feature ordering.
9. **Tag biomes yourself** per the data contract's "Biome tagging" — the
   eleven terrain biomes take priority, `settlement`/`universal` are
   fallbacks only; judge where the place lies and how a party reaches it,
   not just literal terrain words; never invent a new biome id. Don't ask
   the owner — state the choice in the report.
9a. **Give it an ambience profile** (PD-124) — a line in `environments` of
    `data/ambience.json`, kept in the file's order (append a new id at the
    end; a correction keeps its line). 1–4 tags from the file's
    `vocabulary`, places first, then moods; the first two count most and a
    recording must share one of them. Judge by the character of the whole
    place — description, impulses and feature names, not the name or a
    stray word (the second pass of PD-124 corrected 49 profiles tagged from
    the name alone). Rules that follow from the matcher (`js/ambience.js`):
    - **Mood decides what never plays.** Add `tense` / `dread` / `eerie` to
      a dangerous or creepy place, `peaceful` to a calm one — clashing moods
      never match (`MOOD_CONFLICTS`), so a calm recording can't open a duel.
    - **Pace.** A chase, race, escape, pursuit or stampede leads with `action`
      (the one exception to "places first"), then its place and `tense`; it is
      then offered only fast music (PD-134). Never use `action` for stealth,
      a heist, a contest or a hazard.
    - **Horror is opt-in.** Only an environment carrying `dread`, `eerie`,
      `haunted`, `crypt` or `infernal` ever gets a horror recording; use
      them only when the place really is one.
    - **Never invent a tag** — a word outside `vocabulary` fails
      `validate-data`; pick the nearest existing one.
    Without a line the card falls back to biome + type tags (no mood), so
    the step is not optional. Check the result (portable Node on Windows):
    `node -e "const A=require('./js/ambience.js'),d=require('./data/ambience.json'),e=require('./data/environments.json').environments.find(x=>x.id==='<id>');A.candidates(d,e).forEach(t=>console.log(t.tags.join(','),'|',t.title))"`
    — at least three suitable recordings whose titles fit the place; if
    fewer, or one plainly wrong, adjust the tags (never the matcher or a
    recording's tags just for this environment). A correction that changes
    the place's character re-checks its existing profile too.
9b. **Give it its traps** (PD-144) — a line in `environments` of
    `data/environment-traps.json`, in the file's order (append a new id at the
    end): the one to three traps of `data/traps.json` that suit the place
    equally well, or `[]` when nobody would have set a trap there.
    `node scripts/trap-review-report.js --env <id>` prints the environment,
    every trap and what similar places offer (precedents, not a reason). Follow the
    rules in [docs/data-contracts/traps.md](../../../docs/data-contracts/traps.md);
    `validate-data` fails without the line. A correction that changes the
    place's character re-checks its line.
10. **Don't add the environment to a region** (`data/regions.json`) and
    don't ask about it, unless the owner supplies the membership.
11. **Don't reorder unrelated environment records** in the JSON file.
12. **Run** `node scripts/validate-data.js` and `node --test tests/*.test.js`,
    and check `PotentialAdversaryUtils.envAdversaryNames()` resolves every
    potential adversary to a full bestiary name.
12b. **Bump the catalogue-size pins in the tests** when a NEW environment is
    added (not for a correction). Two tests hard-code the totals and the
    deploy fails at "Run tests" otherwise: `tests/catalog-art.test.js`
    ("coverage on the real catalogue": `ENVS.length` and
    `by.biome = N - 99 - 5 - 5`) and `tests/prep-art.test.js` ("Catalog output
    pinned": `biome: N - 99 - 5 - 5`). A new environment with no thematic
    picture / painting / crop takes the biome strip, so each new one adds 1 to
    both `ENVS.length` and the biome count (418 / 309 after The Harborfront —
    read the tests' current pins, they are the authority). A PDF/book often
    holds only one environment among encounters and adversary stat blocks:
    import only real Environment Stat Blocks and say what was skipped.
    On Windows `node` may be missing; see the memory note on the portable
    Node in `~\tools\node` and run the baseline (`git stash`) before blaming
    a failing test on the change. Update the comments' numbers too. After pushing, confirm the
    "Deploy to GitHub Pages" run is green — a red run means nothing deployed.
12a. **Check the Darkheart review queue** (read-only):
    `node scripts/darkheart-review-report.js --env <id>`. A new environment
    reports "UNLISTED — pending review" and needs nothing else. A corrected
    one must report "current" or list which scenes in
    `data/darkheart-scenes.json` went stale (a changed English word, number
    or feature type, a renamed/added/removed feature); `validate-data` will
    fail on those. Don't re-pin them yourself: list them in the report so the
    owner re-reads the source and re-pins or suspends them
    ([docs/data-contracts/darkheart-scenes.md](../../../docs/data-contracts/darkheart-scenes.md)).
13. **Verify in the browser** with the claude-in-chrome tools: open
    `#/env/<id>`, check EN and RU, the features, expanded story seeds, the
    biome/source footer, the FreshCutGrass links and the console. If the
    `daggerheart-codex` preview server doesn't come up (its `npx serve`
    has failed to listen), serve the repo with a tiny Node static server
    on `127.0.0.1` instead, and stop it afterwards.
14. **Report**: files changed; the environment `id`; validation results; the Darkheart review-queue result;
    the chosen biome and why; the ambience tags and the best match they give; the traps chosen (or why none); every author error fixed; which optional
    fields are intentionally absent and why; any source ambiguity left
    unresolved (an odd phrasing, an uncertain translation choice) rather
    than silently picked.
