---
name: add-trap
description: Import, translate, validate, and add or correct a Daggerheart-compatible Trap Stat Block in the trap base, and link it to the environments it suits.
disable-model-invocation: true
argument-hint: "[source file, image, PDF, text, or trap identifier]"
---

Import or correct the Trap Stat Block described by `$ARGUMENTS` in
`data/traps.json`, then link it in `data/environment-traps.json`. A trap that
is in the base but was not weighed against the environments fails the build.

## Workflow

1. **Read the canonical documents**: CLAUDE.md,
   [.claude/rules/data.md](../../rules/data.md),
   [docs/data-contracts/traps.md](../../../docs/data-contracts/traps.md),
   [docs/translation-glossary.md](../../../docs/translation-glossary.md).
2. **Read the source.** If an image or PDF can't be read reliably, stop and
   say what is missing. Import traps only: skip adversaries, items and rules
   text, and report what was skipped. Check that the trap is not in the base
   already.
3. **Write the record** in `data/traps.json` (order: tier, then English name).
   English follows the source with obvious typos fixed and the house style of
   environments; Russian follows the glossary; both languages carry the same
   numbers. Word numbers so that the drawer can follow the card's tier:
   "2d10 physical damage" / «2d10 физического урона», "Difficulty to 18" /
   «Сложность до 18» (`tests/traps.test.js` checks this).
4. **Weigh it against every environment.** Run

       node scripts/trap-review-report.js --trap <id>

   and read the whole list, not only the promising names: first the
   environments with no trap, then those that have one. For each candidate
   open the full environment (`--env <id>`) before deciding. The rules are in
   the contract, "Which environment offers which trap"; in short: someone would
   have set *this* trap *here*, and only equally good traps share a line.
   - No trap yet and it fits: the line becomes `["<id>"]`.
   - Has a trap and this one is just as good: append it (three at most).
   - This one is clearly better: it replaces the old one. If three stand there
     already, keep the best three.
   - Clearly worse, or a stretch: leave the line alone.
5. **Does its cost scale?** A trap that takes something for good (a soul,
   armor, a weapon) goes into `HIGH_TIER_TRAPS` in `js/trap-match.js`.
6. **Mark it reviewed**: add the id to `reviewed_traps` in
   `data/environment-traps.json`, only after step 4 is done for all
   environments. Several new traps: do step 4 for each, then mark them all.
7. **Correcting a trap**: if its character changed (what it is, who sets it,
   where), repeat step 4 and also check the lines that already offer it.
8. **Update the pins**: the totals in `tests/traps.test.js` and the counts in
   the contract and CLAUDE.md.
9. **Run** `node scripts/validate-data.js` (0 errors, and no "offered by no
   environment" warning unless that is the honest answer) and
   `node --test tests/*.test.js`.
10. **Check in the browser**: open an environment that offers it, RU and EN,
    all four tiers; the difficulty and damage change, nothing else does.
11. **Report**: the traps added, every author error fixed, what was skipped,
    the environments each trap was linked to (new line / added / replaced),
    and the doubtful pairs for the owner to judge.
