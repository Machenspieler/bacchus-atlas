# Data contract: `data/traps.json`

The trap base (PD-143): trap stat blocks from Stealth Wyrm Games' *Traps!* (24) and
*Ghosts!* (2). It is a store only: **no page reads it yet**. It exists so that traps can
later be offered for fitting environments. The authority for the shape is `validateTraps()`
in `scripts/validate-data.js` (`tests/traps.test.js`).

```json
{
  "version": 1,
  "traps": [{
    "id": "poison-blowdarts", "tier": 1, "type": "weakening",
    "name": { "en": "…", "ru": "…" },
    "description": { "en": "…", "ru": "…" },
    "motives": { "en": ["Poison", "disorient"], "ru": ["Отравить", "дезориентировать"] },
    "difficulty": 12, "stress": 1,
    "triggers": [{ "kind": "tripwire", "text": { "en": "Tripwire", "ru": "Растяжка" } }],
    "tells": { "en": ["…"], "ru": ["…"] },
    "features": [{ "type": "on_trigger", "name": {}, "description": {} }],
    "increase_difficulty": [{ "name": {}, "description": {} }],
    "source": "Traps"
  }],
  "adversaries": []
}
```

Every text needs both languages; paired lists have the same length. Traps are ordered by tier, then English name.

| Field | Notes |
| --- | --- |
| `id` | Slug of the English name; stable. A future mapping refers to it. |
| `type` | As printed: `damaging`, `weakening`, `binding`, `barring`, `displacing`, `social`, `mechanism`. The book's rules list the first six; `mechanism` is what Simple Alarm prints. The book's "Adversary" sub-type is the `adversaries` field, not a type. |
| `motives` | "Motives & Tactics". House style of impulses: first entry capitalised, the rest lowercase. |
| `stress` | How much Stress the trap takes. A trap that marks its last Stress is Disarmed. |
| `triggers[]` | `kind`: `tripwire`, `pressure_plate`, `adversary`, `continuous` (the book's four standard triggers) or `specific` (anything else). `text` is the printed wording; several entries are alternatives to pick from. |
| `tells` | Lines the GM may read out. Stored without the surrounding quotation marks. |
| `features[].type` | `on_trigger`, `passive`, `action`, `reaction`, `weakness` (printed "Passive Weakness") or `condition` (a condition the trap defines). |
| `increase_difficulty[]` | Optional upgrades; `type` only when the book prints one. |
| `adversaries` | Optional ids into this file's own `adversaries`. |

`adversaries[]` has the `data/adversaries.json` shape plus `description`, `motives`, `source` and, for a Horde,
`horde` (`"1/HP"`). They live here because they only make sense with their trap; their ids must not collide with
`data/adversaries.json`, and each must be used by a trap. A trap and its adversary may share an id (`riddle-guardian`).

Text rules are those of environments ([.claude/rules/data.md](../../.claude/rules/data.md)): Latin dice, curly
quotes, range names, roll outcomes as bullets, obvious typos fixed and reported.

## How the book's rules read a trap

- **Finding it, avoiding it and disarming it** all roll against the trap's Difficulty.
- **Disarmed** traps do nothing until someone resets them as a downtime move (clearing their Stress).
- Spells and features that make a target mark Stress do not affect traps.
- **Tripwire:** a successful Finesse Roll disarms it; a failure sets it off. **Pressure plate:** hard to disarm by
  itself; it is avoided, or kept pressed. **Adversary:** set off remotely, usually as a GM move. **Continuous:** always on.
- **Weaknesses** can be found by investigating, or guessed without a roll. Some traps have none.

## Names that live outside this file

- `seizing-spirits` uses the *Ghosts!* condition Haunted («Преследуемый»: the PC marks a Stress each time they take
  the spotlight, until a successful Presence Roll) and its Faint Feral Shade adversary, neither of which is in this
  repository, and refers to the Haunted House environment (`haunted-house` in `data/environments.json`).
- `snare` and `spiders-web` refer to the Ambushed environment (`ambushed` in `data/environments.json`);
  `riddle-guardian` to Oracle of Doom (`oracle-of-doom` in `data/prep.json`).

## Known source quirks, kept as printed

- `swinging-blades`, Exposed Mechanism: each success makes the Blades "mark 1 Stress and become Disarmed", yet they
  have 3 Stress. By the general rule they are Disarmed at the last Stress.
- `enthralling-text` and `thiefbane-lock` have Stress, but no feature that marks it.
- `soul-siphon`, Soul Repository prints no feature type; stored as `passive`.

## For the future environment mapping

The only pairing an author has made is `haunted-house`: its `potential_adversaries` list "Seizing Spirits (Trap)",
"Poisoned Food (Trap)" and "Forgery (Trap)", i.e. `seizing-spirits`, `poisoned-food` and `forgery`. When the mapping is built, judge a trap by the character of the place, as ambience and Darkheart
suitability do, never by words in the text, and keep it in its own sidecar keyed by ids.
