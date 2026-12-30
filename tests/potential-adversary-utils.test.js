/* ============================================================
   Bacchus's Atlas — tests/potential-adversary-utils.test.js
   Dependency-free tests for the shared Potential Adversaries parser
   (js/potential-adversary-utils.js): ordinary and grouped entries, tier
   entries, aliases, adversary families, the explicit Bandits → Jagged Knife
   rule, and the conservative catalogue matching. Run with:

     node --test tests/potential-adversary-utils.test.js
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const PAU = require('../js/potential-adversary-utils.js');

const JAGGED_KNIFE = [
  'Jagged Knife Bandit', 'Jagged Knife Hexer', 'Jagged Knife Kneebreaker', 'Jagged Knife Lackey',
  'Jagged Knife Lieutenant', 'Jagged Knife Shadow', 'Jagged Knife Sniper',
];

/** Names an environment with exactly these English entries resolves to. */
function names(...entries) {
  return PAU.envAdversaryNames({ potential_adversaries: { en: entries } });
}

/* ---------------- parser ---------------- */

test('an ordinary single adversary resolves to itself', () => {
  assert.deepEqual(names('Sellsword'), ['Sellsword']);
});

test('an ordinary group lists its members as written', () => {
  assert.deepEqual(names('Beasts (Bear, Dire Wolf, Glass Snake)'), ['Bear', 'Dire Wolf', 'Glass Snake']);
});

test('a "Tier N: Name, Name" entry resolves its names', () => {
  assert.deepEqual(names('Tier 1: Human Student, Jagged Knife Lieutenant'), ['Human Student', 'Jagged Knife Lieutenant']);
});

test('a parenthetical tier/role annotation is metadata, not a member', () => {
  assert.deepEqual(PAU.parsePotentialAdversaryEntry('Barbara Yaga (Tier 4 Solo)'),
    { label: 'Barbara Yaga', members: ['Barbara Yaga'], isGroup: false, annotation: 'Tier 4 Solo' });
  assert.deepEqual(names('Barbara Yaga (Tier 4 Solo)'), ['Barbara Yaga']);
});

test('a "(Trap)" tag is an annotation, so a hazard entry is not a group of one member', () => {
  assert.deepEqual(PAU.parsePotentialAdversaryEntry('Faux Pas (Trap)'),
    { label: 'Faux Pas', members: ['Faux Pas'], isGroup: false, annotation: 'Trap' });
  assert.deepEqual(PAU.parsePotentialAdversaryEntry('Ловушка'),
    { label: 'Ловушка', members: ['Ловушка'], isGroup: false });
});

test('"or"-separated members share the trailing noun', () => {
  assert.deepEqual(PAU.splitAdversaryMembers('Green or Red Ooze'), ['Green Ooze', 'Red Ooze']);
  assert.deepEqual(PAU.splitAdversaryMembers('Gobstalker, Green Ooze'), ['Gobstalker', 'Green Ooze']);
});

test('group member aliases such as Guards resolve to the bestiary names', () => {
  assert.deepEqual(names('Guards (Head, Archer, Bladed)'), ['Head Guard', 'Archer Guard', 'Bladed Guard']);
  assert.deepEqual(names('Guard (Captain)'), ['Head Guard']);
  assert.deepEqual(names('Assassins (Apprentice, Master, Poisoner)'),
    ['Apprentice Assassin', 'Master Assassin', 'Assassin Poisoner']);
});

test('group prefixes are added once, never doubled', () => {
  assert.deepEqual(names('Cultists (Adept, Cult Fang)'), ['Cult Adept', 'Cult Fang']);
  assert.deepEqual(names('Minor Elementals (Fire, Chaos)'), ['Minor Fire Elemental', 'Minor Chaos Elemental']);
  assert.deepEqual(names('Water Elementals'), ['Greater Water Elemental']);
  assert.deepEqual(names('Water Elementals (Minor, Medium, Greater)'),
    ['Minor Water Elemental', 'Medium Water Elemental', 'Greater Water Elemental']);
});

test('existing special aliases keep their exact behaviour', () => {
  assert.deepEqual(names('Fallen (Shock Troop, Sorcerer, Warlord)'),
    ['Fallen Shock Troop', 'Fallen Sorcerer', 'Fallen Warlord: Realm-Breaker']);
  assert.deepEqual(names("Sundry Ne'er-Do-Wells (Jagged Knife Bandit, Lackey)"),
    ['Jagged Knife Bandit', 'Jagged Knife Lackey']);
  assert.deepEqual(names('Vampires (all, including Lamia)'), ['Head Vampire', 'Vampire', 'Vampire Bat Swarm', 'Vampire Lord', 'Lamia']);
  assert.deepEqual(names('Vault Guardian Turret'), ['Vault Guardian Turret']);
  assert.deepEqual(names('any Cult member'), ['Cult Adept', 'Cult Fang', 'Cult Initiate']);
});

/* ---------------- families ---------------- */

test('bare Pirates is the whole Pirate family', () => {
  assert.deepEqual(names('Pirates'), ['Pirate Captain', 'Pirate Raiders', 'Pirate Tough']);
});

const BARE_FAMILIES = {
  Guards: ['Head Guard', 'Archer Guard', 'Bladed Guard'],
  Skeletons: ['Skeleton Archer', 'Skeleton Dredge', 'Skeleton Knight', 'Skeleton Warrior'],
  Assassins: ['Apprentice Assassin', 'Master Assassin', 'Assassin Poisoner'],
  Cultists: ['Cult Adept', 'Cult Fang', 'Cult Initiate'],
  Zombies: ['Brawny Zombie', 'Patchwork Zombie Hulk', 'Perfected Zombie', 'Rotted Zombie', 'Shambling Zombie', 'Zombie Legion', 'Zombie Pack'],
};
Object.entries(BARE_FAMILIES).forEach(([plural, roster]) => {
  test(`bare ${plural} (and its singular) is the whole family`, () => {
    assert.deepEqual(names(plural), roster);
    assert.deepEqual(names(plural.replace(/s$/, '')), roster);
  });
});


/* Bare plurals that name catalogue adversaries; the singular stays a specific adversary
 * ("Dryad" is the Tier 3 leader, not the family). The environments' text is untouched. */
const BARE_PLURALS = {
  Dryads: ['Young Dryad', 'Dryad'],
  'Dire Bats': ['Dire Bat'],
  'Dire Wolves': ['Dire Wolf'],
};
Object.entries(BARE_PLURALS).forEach(([plural, roster]) => {
  test(`bare ${plural} resolves to catalogue adversaries`, () => {
    assert.deepEqual(names(plural), roster);
    const catalogue = new Set(require('../data/prep.json').adversaries.map(a => a.name.en));
    roster.forEach(name => assert.ok(catalogue.has(name), name));
  });
});
test('a bare singular Dryad stays the one Dryad', () => {
  assert.deepEqual(names('Dryad'), ['Dryad']);
});

test('bare Vampires is the four catalogue vampires; inside another group it expands too', () => {
  const roster = ['Head Vampire', 'Vampire', 'Vampire Bat Swarm', 'Vampire Lord'];
  assert.deepEqual(names('Vampires'), roster);
  assert.deepEqual(names('Undead (Dread Ghast, Vampires)'), ['Dread Ghast', ...roster]);
  assert.deepEqual(names('Vampires (any)'), roster);
  assert.deepEqual(names('Vampire'), ['Vampire']);
  assert.deepEqual(names('Vampires (Vampire, Head Vampire, Vampire Mage)'), ['Vampire', 'Head Vampire', 'Vampire Mage']);
});

test('Wyverns is the Wyvern, in a group too; a named variant is left alone', () => {
  assert.deepEqual(names('Wyverns'), ['Wyvern']);
  assert.deepEqual(names('Western Redbacks (Hatchlings, Wyverns)'), ['Hatchlings', 'Wyvern']);
  assert.deepEqual(names('Young Wyvern'), ['Young Wyvern']);
});
test('every bare-family member is a real Prep catalogue adversary', () => {
  const catalogue = new Set(require('../data/prep.json').adversaries.map(a => a.name.en));
  Object.values(BARE_FAMILIES).flat().forEach(name => assert.ok(catalogue.has(name), name));
});

test('a full name stays specific, and a family word inside another group is left as written', () => {
  assert.deepEqual(names('Skeleton Warrior'), ['Skeleton Warrior']);
  assert.deepEqual(names('Head Guard'), ['Head Guard']);
  assert.deepEqual(names('Undead (Ghost Wolf, Skeletons)'), ['Ghost Wolf', 'Skeletons']);
});

test('grouped Pirates take the group prefix', () => {
  assert.deepEqual(names('Pirates (Captain, Raiders, Tough)'), ['Pirate Captain', 'Pirate Raiders', 'Pirate Tough']);
});

test('the complete Jagged Knife group resolves to the full roster', () => {
  assert.deepEqual(
    names('Jagged Knife Bandits (Bandit, Hexer, Kneebreaker, Lackey, Lieutenant, Shadow, Sniper)'),
    JAGGED_KNIFE);
});

for (const form of [
  'Bandit', 'Bandits', 'Bandits (tier 2)', 'any Bandit', 'any Bandits',
  'Jagged Knife Bandits', 'Jagged Knives', 'any Jagged Knives', 'any Jagged Knife', 'any Jagged Knife Bandit',
]) {
  test(`generic Bandits reference "${form}" resolves to the complete Jagged Knife roster`, () => {
    assert.deepEqual(names(form), JAGGED_KNIFE);
  });
}

test('plural Bandits inside another group means the family; a singular member stays specific', () => {
  assert.deepEqual(names('Outlaws (Bandits, Pirates, Skeletons)'),
    [...JAGGED_KNIFE, 'Pirates', 'Skeletons']);
  assert.deepEqual(names('Desert Raiders (Jagged Knife Bandits)'), JAGGED_KNIFE);
  assert.deepEqual(names('Outlaws (Jagged Knives)'), JAGGED_KNIFE);
  // "Bandit" in a Jagged Knife group is the one Jagged Knife Bandit, not the family.
  assert.deepEqual(names('Jagged Knife Bandits (Bandit, Shadow)'), ['Jagged Knife Bandit', 'Jagged Knife Shadow']);
});

test('a full Jagged Knife name stays a single adversary', () => {
  assert.deepEqual(names('Jagged Knife Sniper'), ['Jagged Knife Sniper']);
  assert.deepEqual(names('Criminals (any Jagged Knife)'), JAGGED_KNIFE);
});

/* ---------------- entries that name nothing ---------------- */

test('"Any" and "All" resolve to no adversaries', () => {
  assert.deepEqual(names('Any'), []);
  assert.deepEqual(names('All'), []);
  assert.equal(PAU.looksLikeAdversaryName('Any'), false);
});

test('feature citations using see "…" resolve to no adversaries', () => {
  assert.deepEqual(names('ghostly versions of other adversaries (see "Ghostly Form")'), []);
  assert.deepEqual(names('Undead (see “Restless Dead”)'), []);
});

test('missing, empty or malformed potential_adversaries is safe', () => {
  assert.deepEqual(PAU.envAdversaryNames({}), []);
  assert.deepEqual(PAU.envAdversaryNames(null), []);
  assert.deepEqual(PAU.envAdversaryNames({ potential_adversaries: {} }), []);
  assert.deepEqual(PAU.envAdversaryNames({ potential_adversaries: { en: [] } }), []);
  assert.deepEqual(names('', '   '), []);
});

test('repeated mentions are deduplicated, keeping first-seen order', () => {
  assert.deepEqual(names('Bear, Dire Wolf', 'Bear', 'Beasts (Dire Wolf, Bear, Glass Snake)'),
    ['Bear, Dire Wolf', 'Bear', 'Dire Wolf', 'Glass Snake']);
});

/* ---------------- catalogue matching ---------------- */

const CATALOGUE = [
  { id: 'dire-wolf', name: { en: 'Dire Wolf', ru: 'Лютый волк' }, tier: 1 },
  { id: 'archer-guard', name: { en: 'Archer Guard', ru: 'Стражник-лучник' }, tier: 1 },
  { id: 'fallen-warlord-realm-breaker', name: { en: 'Fallen Warlord: Realm-Breaker' }, tier: 4 },
  { id: 'fallen-warlord', name: { en: 'Fallen Warlord' }, tier: 4 },
  { id: 'neer-do-well', name: { en: 'Ne’er-Do-Well' }, tier: 1 },
];
const INDEX = PAU.buildCatalogueNameIndex(CATALOGUE);

test('supported canonical names resolve to Prep ids', () => {
  assert.deepEqual(PAU.matchCatalogueIds(['Dire Wolf', 'Archer Guard'], INDEX).ids, ['dire-wolf', 'archer-guard']);
});

test('matching is case-insensitive, whitespace-tolerant and Unicode-normalized', () => {
  assert.deepEqual(PAU.matchCatalogueIds(['  dire   WOLF ', 'ＤＩＲＥ Ｗolf'], INDEX).ids, ['dire-wolf']);
  assert.equal(PAU.normalizeAdversaryName('Ne’er‐Do–Well'), "ne'er-do-well");
  assert.deepEqual(PAU.matchCatalogueIds(["Ne'er-Do-Well"], INDEX).ids, ['neer-do-well']);
  assert.deepEqual(PAU.matchCatalogueIds(['Fallen Warlord: Realm–Breaker'], INDEX).ids, ['fallen-warlord-realm-breaker']);
});

test('names with meaningful punctuation or subtitles stay distinguishable', () => {
  assert.deepEqual(PAU.matchCatalogueIds(['Fallen Warlord'], INDEX).ids, ['fallen-warlord']);
  assert.deepEqual(PAU.matchCatalogueIds(['Fallen Warlord: Realm-Breaker'], INDEX).ids, ['fallen-warlord-realm-breaker']);
  assert.deepEqual(PAU.matchCatalogueIds(['Fallen Warlord Realm Breaker'], INDEX).ids, []);
});

test('unsupported and custom names are ignored — reported as unmatched, never as ids', () => {
  const { ids, unmatched } = PAU.matchCatalogueIds(['Dire Wolf', 'Homebrew Horror'], INDEX);
  assert.deepEqual(ids, ['dire-wolf']);
  assert.deepEqual(unmatched, ['Homebrew Horror']);
});

test('no fuzzy matching: near misses, plurals, substrings and Russian names do not match', () => {
  assert.deepEqual(PAU.matchCatalogueIds(['Dire Wolves', 'Dire', 'Wolf', 'Dire Wolff', 'Лютый волк'], INDEX).ids, []);
});

test('the index is built from name.en only', () => {
  assert.equal(INDEX.has(PAU.normalizeAdversaryName('Лютый волк')), false);
});

test('a group of supported and unsupported names yields only the supported ids', () => {
  const env = { potential_adversaries: { en: ['Beasts (Dire Wolf, Homebrew Horror)', 'Guards (Archer, Head)'] } };
  assert.deepEqual(PAU.environmentSupportedAdversaryIds(env, INDEX), ['dire-wolf', 'archer-guard']);
});

test('an empty or missing catalogue matches nothing and never throws', () => {
  assert.deepEqual(PAU.matchCatalogueIds(['Dire Wolf'], PAU.buildCatalogueNameIndex([])).ids, []);
  assert.deepEqual(PAU.matchCatalogueIds(['Dire Wolf'], undefined).ids, []);
  assert.equal(PAU.buildCatalogueNameIndex(undefined).size, 0);
});

/* ---------------- against the real data ---------------- */

test('every real environment parses against the real Prep catalogue without throwing', () => {
  const environments = require('../data/environments.json').environments;
  const prep = require('../data/prep.json');
  const index = PAU.buildCatalogueNameIndex(prep.adversaries);
  const recommendations = PAU.buildEnvironmentRecommendationIndex(environments, index);
  assert.ok(recommendations.size > 0);
  const known = new Set(prep.adversaries.map(a => a.id));
  for (const ids of recommendations.values()) {
    assert.ok(ids.length > 0);
    assert.equal(new Set(ids).size, ids.length, 'ids are unique per environment');
    ids.forEach(id => assert.ok(known.has(id), `${id} is a Prep catalogue id`));
  }
});

test('real data: generic Bandits environments recommend the full Jagged Knife roster', () => {
  const environments = require('../data/environments.json').environments;
  const prep = require('../data/prep.json');
  const index = PAU.buildCatalogueNameIndex(prep.adversaries);
  const roster = JAGGED_KNIFE.map(n => index.get(PAU.normalizeAdversaryName(n)));
  assert.ok(roster.every(Boolean), 'the catalogue holds the whole Jagged Knife roster');
  const recommendations = PAU.buildEnvironmentRecommendationIndex(environments, index);
  // Bare "Bandits" / "Bandits (tier 2)" sit beside other adversaries in these
  // environments, so the whole roster must be among their recommendations.
  for (const id of ['ruined-castle', 'magic-city']) {
    assert.ok(environments.some(e => e.id === id), `${id} exists`);
    roster.forEach(advId => assert.ok(recommendations.get(id).includes(advId), `${id} recommends ${advId}`));
  }
  // Bare "Jagged Knife Bandits" (underroot-tunnels) used to resolve to nothing.
  roster.forEach(advId => assert.ok(recommendations.get('underroot-tunnels').includes(advId), advId));
  // "Jagged Knives" (hold-the-line) is the whole roster too.
  roster.forEach(advId => assert.ok(recommendations.get('hold-the-line').includes(advId), advId));
});

test('"Beasts (any)" resolves to the tiered beast rosters and links per tier', () => {
  const prep = require('../data/prep.json');
  const groups = PAU.beastTierGroups(PAU.parsePotentialAdversaryEntry('Beasts (any)'));
  assert.deepEqual(groups.map(g => g.tier), [1, 2, 3, 4]);
  assert.equal(groups.flatMap(g => g.names).length, 32);
  // Every roster name is a real catalogue adversary of exactly that tier.
  groups.forEach(({ tier, names: roster }) => roster.forEach(name => {
    const adv = prep.adversaries.find(a => a.name.en === name);
    assert.ok(adv, `${name} is in data/prep.json`);
    assert.equal(adv.tier, tier, `${name} is tier ${tier}`);
  }));
  assert.deepEqual(names('Beasts (any)'), groups.flatMap(g => g.names));
  // Only the exact "Beasts (any)" entry is split; explicit lists are untouched.
  assert.equal(PAU.beastTierGroups(PAU.parsePotentialAdversaryEntry('Beasts (Bear, Dire Wolf)')), null);
  assert.deepEqual(names('Beasts (Bear, Dire Wolf)'), ['Bear', 'Dire Wolf']);
});

test('"Jagged Knife Bandits (all)" is the whole gang; a trailing "etc." names nobody', () => {
  assert.deepEqual(names('Jagged Knife Bandits (all)'), JAGGED_KNIFE);
  assert.deepEqual(names('Jagged Knife Bandits (any)'), JAGGED_KNIFE);
  assert.deepEqual(names('Hooded Lanterns (Bladed Guard, etc.)'), ['Bladed Guard']);
});

test('core and Hope & Fear references: plurals, curly apostrophes, families inside groups, "None"', () => {
  assert.deepEqual(names('Reawakened Relics (Constructs, Vault Guardians)'),
    ['Construct', 'Vault Guardian Gaoler', 'Vault Guardian Sentinel', 'Vault Guardian Turret']);
  assert.deepEqual(names('Local Fauna (Cryptimoths, Yufos)'), ['Cryptimoth', 'Yufo']);
  assert.deepEqual(names('Executioners (Temporal Enforcers)'), ['Temporal Enforcer']);
  assert.deepEqual(names('Whisper Wraiths'), ['Whisper Wraith']);
  assert.deepEqual(names('Volcanic Dragon').length, 3);
  assert.deepEqual(names("The Witch’s Victims (Jack-o'-Lanterns, Redcap Biters)"), ['Jack-O’-Lantern', 'Redcap Biters']);
  assert.deepEqual(names('Sundry Ne’er-Do-Wells (Jagged Knife Bandit, Lackey)'), ['Jagged Knife Bandit', 'Jagged Knife Lackey']);
  assert.deepEqual(names('Any Undead (Skeleton, Zombie, Spectral Guardian)').slice(-1), ['Spectral Guardian']);
  assert.equal(names('Any Undead (Skeleton, Zombie, Spectral Guardian)').includes('Skeleton Knight'), true);
  assert.deepEqual(names('None'), []);
});

test('"Oozes (Green, Tiny Green)" resolves to the full Ooze names', () => {
  assert.deepEqual(names('Oozes (Green, Tiny Green)'), ['Green Ooze', 'Tiny Green Ooze']);
  assert.deepEqual(names('Oozes (Green, Red, Tiny Green, Tiny Red)'),
    ['Green Ooze', 'Red Ooze', 'Tiny Green Ooze', 'Tiny Red Ooze']);
});

test('an "(as …)" re-skin note is an annotation, not a member list', () => {
  assert.deepEqual(PAU.parsePotentialAdversaryEntry('Rotted Zombie (as Acid Burrower hatchlings)'),
    { label: 'Rotted Zombie', members: ['Rotted Zombie'], isGroup: false, annotation: 'as Acid Burrower hatchlings' });
  assert.deepEqual(names('Siren (as Harpy)'), ['Siren']);
  assert.deepEqual(PAU.parsePotentialAdversaryEntry('Гнилой Зомби (как детёныши Кислотного Землекопа)').members, ['Гнилой Зомби']);
});

/* BUG-DAT-562: house style curls the apostrophes in potential_adversaries too ("Jack-o’-Lanterns");
 * the family tables are keyed with the straight one, and both spellings must resolve alike. */
test('a curly apostrophe in a family or alias member resolves like the straight one', () => {
  for (const member of ["Jack-o'-Lanterns", 'Jack-o’-Lanterns']) {
    const env = { potential_adversaries: { en: [`The Witch’s Victims (${member}, Redcap Biters)`] } };
    assert.deepEqual(PAU.envAdversaryNames(env), ['Jack-O’-Lantern', 'Redcap Biters'], member);
  }
  const witch = require('../data/environments.json').environments.find(e => e.id === 'witchs-hut');
  assert.ok(PAU.envAdversaryNames(witch).includes('Jack-O’-Lantern'));
});

/* BUG-DAT-563 (PD-082): an adversary a feature summons or uses the stat block of is in Potential Adversaries. */
test('summoned adversaries are listed where the feature names them', () => {
  const envs = require('../data/environments.json').environments;
  for (const [id, name] of [['convergence-city-of-portals', 'Temporal Enforcer'], ['shatter-the-heart', 'Failed Experiment'],
    ['thunderstorm', 'Failed Experiment'], ['to-leave-or-not-to-leave', 'Head Guard']]) {
    assert.ok(PAU.envAdversaryNames(envs.find(e => e.id === id)).includes(name), `${id}: ${name}`);
  }
});

test('Spectral Ghosts (bare or "(all)") is the catalogue ghost roster', () => {
  const roster = ['Spectral Archer', 'Spectral Captain', 'Spectral Guardian', 'Ghastly Legion', 'Stonewraith',
    'Whisper Wraith', 'Phantom', 'Banshee', 'Dullahan', 'Hallowed Archer', 'Guahalan Spirit Beast', 'Poltergeist'];
  assert.deepEqual(names('Spectral Ghosts'), roster);
  assert.deepEqual(names('Spectral Ghosts (all)'), roster);
  const catalogue = new Set(require('../data/prep.json').adversaries.map(a => a.name.en));
  roster.forEach(name => assert.ok(catalogue.has(name), name));
});

test('groups stay as the book prints them, and still resolve (PD-082, 2026-12-30)', () => {
  assert.deepEqual(names('Spectral Forces (Archer, Captain, Guardian)'), ['Spectral Archer', 'Spectral Captain', 'Spectral Guardian']);
  assert.deepEqual(names('Automated Security (Vault Guardians)'), ['Vault Guardian Gaoler', 'Vault Guardian Sentinel', 'Vault Guardian Turret']);
  assert.deepEqual(names('Skeletons (Skello, Hoard of Bones)'), ['Skello', 'Hoard of Bones']);
  assert.deepEqual(names('Skeletons (Archer, Bonewright)'), ['Skeleton Archer', 'Skeleton Bonewright']);
});

/* The books print short group members ("Zombies (Brawny, Pack)"); the text stays as printed (PD-082), so the parser must know the full name. */
test('short group members on real cards resolve to their catalogue adversaries', () => {
  const envs = require('../data/environments.json').environments;
  const catalogue = new Set(require('../data/prep.json').adversaries.map(a => a.name.en));
  const expected = {
    'wispy-wasteland': ['Adult Flickerfly', 'Juvenile Flickerfly'],
    'chronon-pools': ['Adult Flickerfly', 'Juvenile Flickerfly'],
    'thrumming-hives': ['Adult Flickerfly', 'Juvenile Flickerfly'],
    jungle: ['Oak Treant', 'Treant Sapling'],
    'the-spined-wastes': ['Fire Titan', 'Storm Titan'],
    'tanglemist-outer-reaches': ['Cephilith Abomination', 'Cephilith Hatchling', 'Cephilith Novitiate', 'Cephilith Priest', 'Cephilith Titan'],
    'tanglemist-awakened': ['Zombie Legion', 'Perfected Zombie'],
    'cursed-valley': ['Brawny Zombie', 'Zombie Pack', 'Shambling Zombie', 'Patchwork Zombie Hulk'],
    'blood-marsh': ['Zombie Pack', 'Rotted Zombie'],
    'desecrated-graveyard': ['Brawny Zombie', 'Patchwork Zombie Hulk', 'Rotted Zombie', 'Zombie Pack'],
    'gloaming-forest': ['Sylvan Soldier'],
    'eternal-observatory': ['Outer Realms Corrupter', 'Outer Realms Abomination', 'Outer Realms Thrall'],
    'undersea-trench': ['Electric Eels'],
  };
  for (const [id, list] of Object.entries(expected)) {
    const got = PAU.envAdversaryNames(envs.find(e => e.id === id));
    for (const name of list) {
      assert.ok(catalogue.has(name), name);
      assert.ok(got.includes(name), `${id}: ${name}`);
    }
  }
});
