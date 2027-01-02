# Data contract: `data/traps.json`

The trap base (PD-143): trap stat blocks from Stealth Wyrm Games' *Traps!* (24, brought to the
*Traps: Rules 2.0* edition by PD-148), *Ghosts!* (2, untouched by it: `bindings` and `seizing-spirits`) and the *Trap Keepers’ Guild* (3: `flooding-chamber`, `ice-guardian`, `premium-membership`). The trap drawer beside an environment card reads it (PD-145). Which environment
offers which trap is a separate file, described at the end of this page. The authority for the shape is `validateTraps()`
in `scripts/validate-data.js` (`tests/traps.test.js`).

```json
{
  "version": 1,
  "traps": [{
    "id": "poison-blowdarts", "tier": 1, "type": "weakening",
    "name": { "en": "…", "ru": "…" },
    "description": { "en": "…", "ru": "…" },
    "motives": { "en": ["Poison", "disorient"], "ru": ["Отравить", "дезориентировать"] },
    "difficulty": 12,
    "triggers": [{ "kind": "tripwire", "text": { "en": "Tripwire", "ru": "Растяжка" } }],
    "disarm": { "en": "On Trigger", "ru": "При срабатывании" },
    "tells": { "en": ["…"], "ru": ["…"] },
    "features": [{ "type": "on_trigger", "name": {}, "description": {} }],
    "increase_difficulty": [{ "name": {}, "description": {} }],
    "source": "Traps"
  }]
}
```

Every text needs both languages; paired lists have the same length. Traps are ordered by tier, then English name.

| Field | Notes |
| --- | --- |
| `id` | Slug of the English name; stable. `data/environment-traps.json` refers to it. |
| `type` | As printed: `damaging`, `weakening`, `binding`, `barring`, `displacing`, `social`. `mechanism` is still accepted (the 1.x Simple Alarm used it) but no trap wears it now. The book's "Adversary" sub-type (Spider’s Web, Riddle Guardian) is not stored. |
| `motives` | "Motives & Tactics". House style of impulses: first entry capitalised, the rest lowercase. |
| `stress` | Optional. The 1.x books gave a trap Stress and a trap that marked its last one was Disarmed; *Traps 2.0* dropped it, so only the two *Ghosts!* traps still carry it. The drawer shows it only where it exists. |
| `disarm` | Optional, as printed on the stat block's "Disarm:" line ("On Trigger", a weakness's name in quotes, "None", or a sentence). Shown after the tells. `bindings`, `seizing-spirits` and the three Trap Keepers’ Guild traps print none. |
| `triggers[]` | `kind`: `tripwire`, `pressure_plate`, `proximity`, `adversary`, `continuous` (the book's five standard triggers; the range stays in the text: "Proximity – Melee") or `specific` (anything else). `text` is the printed wording; several entries are alternatives to pick from. |
| `tells` | Lines the GM may read out. Stored without the surrounding quotation marks. |
| `features[].type` | `on_trigger`, `passive`, `action`, `reaction`, `weakness` (printed "Passive Weakness") or `condition` (a condition the trap defines). |
| `increase_difficulty[]` | Optional upgrades; `type` only when the book prints one. |

Text rules are those of environments ([.claude/rules/data.md](../../.claude/rules/data.md)): Latin dice, curly
quotes, range names, roll outcomes as bullets, obvious typos fixed and reported.

**Wording that follows the tier.** The drawer re-reads a trap at the card's tier and finds the numbers the way it does in an
environment: damage by the damage word after the dice ("2d10 physical damage"), a DC by "Difficulty to N" / «Сложность до N».
Another word order leaves the number at its printed tier, so such a sentence is reworded (Pit Trap's deeper pit was);
`tests/traps.test.js` checks it. Damage printed above its tier's band keeps its surplus in points at a higher tier instead of
multiplying it (`retierTrapDamage()` in `js/app.js`). A DC in a trap's text is its own Difficulty raised, so it keeps its distance from that number.

## How the book's rules read a trap

- **Finding it, avoiding it and disarming it** all roll against the trap's Difficulty.
- **Disarm** says how a trap is put out of action: "On Trigger" means it can only go off once, a quoted name is the weakness that disarms it, a few traps cannot be disarmed at all and must simply be avoided. A disarmed trap does nothing; no Stress is counted (2.0).
- **Tripwire:** a successful Finesse Roll disarms it; a failure sets it off. **Pressure plate:** hard to disarm by
  itself; it is avoided, or kept pressed. **Adversary:** set off remotely, usually as a GM move. **Continuous:** always on.
- **Weaknesses** can be found by investigating, or guessed without a roll. Some traps have none.

## Names that live outside this file

- `seizing-spirits` uses the *Ghosts!* condition Haunted («Преследуемый»: the PC marks a Stress each time they take
  the spotlight, until a successful Presence Roll) and its Faint Feral Shade adversary, neither of which is in this
  repository, and refers to the Haunted House environment (`haunted-house` in `data/environments.json`).
- `snare` and `spiders-web` refer to the Ambushed environment (`ambushed` in `data/environments.json`);
  `test-of-the-ancients` (1.x: Riddle Guardian) to Oracle of Doom (`oracle-of-doom` in `data/prep.json`).
- `spiders-web` mentions Giant Spider and Giant Spiderlings, and `test-of-the-ancients` sets Riddle Guardian adversaries on
  the PCs. *Traps!* prints their stat blocks, but the base keeps traps only (owner decision 2026-12-30): no page has a
  place to show them. The GM picks a suitable adversary.

## Known source quirks, kept as printed

- `soul-siphon`: the Disarm line says "HP: 10", the weakness "Not Indestructible" says 6 HP (both with Thresholds 32/65). Both kept as printed.
- `healing-void` and `soul-siphon` are the only traps whose Disarm line gives hit points; those numbers do not scale with the tier.
- The 2.0 PDF's Pit Trap upgrade says "Increase the damage on Collapse"; the feature is called Fall In, so the text says "Fall In deals 3d10 physical damage" (which also keeps the wording the drawer reads, below).

## Which environment offers which trap: `data/environment-traps.json` (PD-144)

```json
{ "version": 1, "reviewed_traps": ["bear-trap", "…"], "environments": { "endless-catacombs": ["seizing-spirits", "poison-blowdarts", "cave-in"], "lightning": [] } }
```

A hand-made list, keyed by environment id, of the one to three traps that suit the place **equally well**. The site scores
nothing: `js/trap-match.js` (`candidates()`, `createDealer()`) reads the list and, when it holds several, deals one at
random and keeps it until the page is reloaded. The drawer fetches both files with the first card a reader opens.

**Growing the two lists.** Neither side can be forgotten, because `validate-data` fails until a person has decided:

| Added | What fails | What to do |
| --- | --- | --- |
| an environment | it has no line in `environments` | `/add-environment` step 9b: `node scripts/trap-review-report.js --env <id>`, then a line (or `[]`) |
| a trap | it is not in `reviewed_traps` | `/add-trap`: `node scripts/trap-review-report.js --trap <id>`, go through every environment, add it where it fits, then list it |

`reviewed_traps` means "weighed against every environment", never "fits somewhere". An environment added later is weighed against
the whole base by its own line. The report prints what to read; it scores nothing and writes nothing. Without arguments it
lists what is still open and how often each trap is offered.

How to choose (judgement, not word matching):

1. **Judge the place.** Read the whole environment and ask who would have set this trap here, and why. A word in the text
   is not a reason; a trap the text itself describes (a spike pit, swinging scythes, a web across the path) is.
2. **Only equals.** If one trap is clearly better, it stands alone. Three is the most.
3. **`[]` is a real answer.** Weather, open water, a chase, a battle in space, a peaceful glade: nobody set a trap there.
   The environment then has no trap drawer. A stretched trap is worse than none.
4. **Tier does not filter.** A trap has no tier of its own on screen; its numbers follow the environment's. The exception is
   `hellish-gate`, `rusting-aura`, `soul-siphon` and `villainous-morass`: what they do does not scale, so they need an
   environment of Tier 3 or 4 (`HIGH_TIER_TRAPS`), and a card read at Tier 1–2 does not offer them: another trap of the list
   stands in, and with none there is no drawer until the card is back at Tier 3–4. `temporal-anomaly` costs only time and may go anywhere.
5. **The author's own pairing wins.** A trap named in an environment's `potential_adversaries` must be in its list:
   `haunted-house` (Seizing Spirits, Poisoned Food, Forgery), `the-squealing-boar-tavern-brawl` (Faux Pas),
   `long-journey` (Pit Trap).

`validateEnvironmentTraps()` (`tests/environment-traps.test.js`) fails the build on an environment without a line, a trap not yet in `reviewed_traps`, an unknown
id, a repeat, a fourth trap, or a break of rules 4 and 5; a trap no environment offers is a warning.
