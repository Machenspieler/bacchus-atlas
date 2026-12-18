'use strict';
/* Ambience links (PD-124): the data's own contract and the matcher's rules. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Ambience = require('../js/ambience.js');
const { validateAmbience } = require('../scripts/validate-data.js');

const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/ambience.json'), 'utf8'));
const envs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/environments.json'), 'utf8')).environments;
const envIds = new Set(envs.map(e => e.id));

test('the production ambience list validates with no errors and profiles every environment', () => {
  const diagnostics = [];
  const summary = validateAmbience(data, 'data/ambience.json', diagnostics, envIds);
  assert.deepEqual(diagnostics.filter(d => d.severity === 'error'), []);
  assert.equal(summary.unlisted, 0);
});

test('the validator rejects an unknown tag, a duplicate recording and a recording that is also skipped', () => {
  const bad = JSON.parse(JSON.stringify(data));
  bad.tracks[0].tags = ['not-a-tag'];
  bad.tracks[1].id = bad.tracks[2].id;
  bad.skipped.push({ id: bad.tracks[3].id, ch: 'b', reason: 'combat' });
  bad.skipped.push({ id: 'zzzzzzzzzzz', ch: 'g', reason: 'boring' });
  const diagnostics = [];
  validateAmbience(bad, 'x', diagnostics, envIds);
  const messages = diagnostics.filter(d => d.severity === 'error').map(d => d.message).join('\n');
  assert.match(messages, /Unknown tag "not-a-tag"/);
  assert.match(messages, /listed twice/);
  assert.match(messages, /both listed and skipped/);
  assert.match(messages, /Must be one of combat, off-theme, not a track, out of scope/);
});

test('combat music is opt-in: every fight recording carries combat and reaches only an environment that does', () => {
  const combat = /\b(fight|fights|battle|battles|combat|duel|brawl|brawls|assault|boss|ambush|siege)\b/i;
  // the tension before a fight, the march to it and the defeat after it are not fights
  const notFights = ['Prepare for Battle', 'Battle March', 'Lost War / Return of the Defeated'];
  assert.deepEqual(data.tracks.filter(t => combat.test(t.title) && !notFights.includes(t.title) && !Ambience.isCombat(t)).map(t => t.title), []);
  assert.ok(data.vocabulary.moods.includes('combat'));
  const fights = data.tracks.filter(t => Ambience.isCombat(t));
  assert.ok(fights.length >= 200 && fights.every(t => t.min >= 30), 'hour-long fights only');
  assert.ok(!data.skipped.some(s => s.reason === 'combat'), 'a fight is listed with its tag, not skipped');
  envs.forEach(env => {
    const tags = Ambience.envTags(data, env);
    if (tags.includes('combat')) return;
    // a chase (action, PD-134) is offered fight MUSIC only, never a battle soundscape
    assert.ok(!Ambience.candidates(data, env).some(t => Ambience.isCombat(t) && !(tags.includes('action') && t.kind !== 'ambience')), env.id);
  });
  // the same recording is out of reach without the tag and in reach with it
  const brawl = envs.find(e => e.id === 'the-squealing-boar-tavern-brawl');
  const without = Object.assign({}, data, { environments: Object.assign({}, data.environments, { [brawl.id]: ['tavern', 'festival', 'tense'] }) });
  assert.ok(!Ambience.candidates(without, brawl).some(t => Ambience.isCombat(t)));
  assert.ok(Ambience.isCombat(Ambience.best(data, brawl)), Ambience.best(data, brawl).title);
});

test('every environment has at least three suitable recordings, best first, no repeats', () => {
  envs.forEach(env => {
    const list = Ambience.candidates(data, env);
    assert.ok(list.length >= 3, `${env.id} has only ${list.length}`);
    assert.ok(list.length <= Ambience.MAX_CANDIDATES);
    assert.equal(new Set(list.map(t => t.id)).size, list.length, env.id);
  });
});

test('matches are deterministic, and the best one fits the place', () => {
  const tavern = envs.find(e => e.id === 'local-tavern');
  const a = Ambience.candidates(data, tavern).map(t => t.id);
  const b = Ambience.candidates(data, tavern).map(t => t.id);
  assert.deepEqual(a, b);
  assert.ok(Ambience.best(data, tavern).tags.includes('tavern'));
  const tomb = envs.find(e => e.id === 'ancient-tomb');
  assert.ok(Ambience.candidates(data, tomb).slice(0, 3).every(t => t.tags.includes('crypt') || t.tags.includes('desert')));
});

test('a track must share one of the environment\'s first two tags', () => {
  const env = { id: 'x', type: 'event', biomes: [] };
  const fake = { tracks: [{ id: 'aaaaaaaaaaa', ch: 'b', title: 'T', min: 60, kind: 'music', tags: ['sea', 'peaceful', 'tavern', 'city'] }], environments: { x: ['tavern', 'peaceful', 'city'] } };
  assert.equal(Ambience.candidates(fake, env).length, 1);
  fake.tracks.push({ id: 'bbbbbbbbbbb', ch: 'b', title: 'Woods', min: 60, kind: 'music', tags: ['forest', 'jungle'] });
  fake.environments.x = ['forest', 'jungle', 'sea', 'tavern'];
  assert.deepEqual(Ambience.candidates(fake, env).map(t => t.title), ['Woods'], 'a match on tags three and four alone never qualifies');
});

test('an environment the data does not list falls back to its biomes and type', () => {
  assert.deepEqual(Ambience.fallbackTags({ biomes: ['aquatic'], type: 'traversal' }), ['sea', 'road']);
  const env = { id: 'brand-new-swamp', biomes: ['wetland'], type: 'exploration' };
  assert.ok(Ambience.candidates(data, env).length >= 1);
});

test('pickRandom avoids the last pick when it can and handles tiny lists', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  for (let i = 0; i < 20; i++) assert.notEqual(Ambience.pickRandom(list, list[0], () => i / 20).id, 'a');
  assert.equal(Ambience.pickRandom([list[0]], list[0], () => 0.5).id, 'a');
  assert.equal(Ambience.pickRandom([], null, () => 0.5), null);
});

test('links point to YouTube watch pages only', () => {
  assert.equal(Ambience.youtubeUrl({ id: 'dQw4w9WgXcQ' }), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=0s');
  data.tracks.forEach(t => assert.match(Ambience.youtubeUrl(t), /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}&t=0s$/));
});

test('the card opens links in a new tab without a player or embed', () => {
  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const block = app.slice(app.indexOf('function mountAmbience'), app.indexOf('function openDetailOverlay'));
  assert.ok(block.includes('noopener'));
  assert.ok(!/<iframe|youtube-nocookie|\/embed\//.test(block));
  assert.ok(!/ambience\.json/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')), 'never fetched at startup');
});

test('a recording whose mood clashes with the environment is never offered (Quickdraw is not "Green Plains")', () => {
  const quickdraw = envs.find(e => e.id === 'quickdraw');
  assert.ok(!Ambience.candidates(data, quickdraw).some(t => t.tags.includes('peaceful')));
  envs.forEach(env => {
    const et = Ambience.envTags(data, env);
    Ambience.candidates(data, env).forEach(t => assert.ok(!Ambience.clashes(t.tags, et), `${env.id} <- ${t.title}`));
  });
  // an environment that carries both moods itself may get either
  assert.equal(Ambience.clashes(['frozen', 'peaceful'], ['frozen', 'tense', 'peaceful']), false);
  assert.equal(Ambience.clashes(['plains', 'peaceful'], ['tense', 'plains']), true);
});

test('opening All matches moves focus into the list and scrolls it into view; the footer rule closes the list', () => {
  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const block = app.slice(app.indexOf('function mountAmbience'), app.indexOf('function openDetailOverlay'));
  assert.match(block, /first\.focus\(\{ preventScroll: true \}\)/);
  assert.match(block, /scroller\.scrollBy\(/);
  const css = fs.readFileSync(path.join(ROOT, 'css/styles.css'), 'utf8');
  assert.match(css, /\.ambience-list li:last-child \{ border-bottom: 0; \}/);
});

test('horror is opt-in: a dark recording or a dark channel only reaches a dark environment', () => {
  envs.forEach(env => {
    const et = Ambience.envTags(data, env);
    if (Ambience.isDark(et)) return;
    Ambience.candidates(data, env).forEach(t => assert.ok(!Ambience.isHorror(t, data), `${env.id} <- ${t.title}`));
  });
  assert.equal(data.channels.w.dark, true, 'Rest for the Wicked is dark ambient as a whole');
  const portCity = envs.find(e => e.id === 'port-city');
  assert.ok(!/Innsmouth/.test(Ambience.best(data, portCity).title));
  const vampires = envs.find(e => e.id === 'vampires-castle');
  assert.ok(Ambience.candidates(data, vampires).some(t => t.ch === 'w'), 'a dark place still gets dark ambient');
});

test('a raging river opens on rapids, never on a haunted oil rig or a negotiation', () => {
  const river = envs.find(e => e.id === 'raging-river');
  assert.equal(data.environments['raging-river'][0], 'river');
  const list = Ambience.candidates(data, river);
  assert.ok(list.length >= 3);
  assert.equal(list[0].ch, 'n');
  assert.match(list[0].title, /Rapids|Rushing/);
  assert.ok(list.slice(0, 3).every(t => t.tags[0] === 'river' && t.tags.includes('tense')), list.map(t => t.title).join(' | '));
  ['orphanmaker-river', 'lucent-river-rapids', 'divert-the-river'].forEach(id => {
    const first = Ambience.candidates(data, envs.find(e => e.id === id))[0];
    assert.ok(first.tags.includes('river'), id + ': ' + first.title);
  });
  assert.ok(!list.some(t => /Oil Rig|Negotiations|Tavern|Styx/.test(t.title)));
});

test('the white-noise channel lists only a few hand-picked rivers, seas and storms; a calm river scene never gets the roaring ones', () => {
  assert.equal(data.channels.n.handle, '@RelaxingWhiteNoise');
  assert.ok(!data.channels.n.dark);
  const n = data.tracks.filter(t => t.ch === 'n');
  assert.ok(n.length >= 10 && n.length <= 40);
  assert.ok(n.every(t => t.kind === 'ambience' && ['river', 'sea', 'ship', 'coast', 'storm'].some(x => t.tags.includes(x))), n.map(t => t.title).join(' | '));
  assert.ok(data.skipped.filter(s => s.ch === 'n').every(s => s.reason === 'out of scope'));
  const calm = { id: 'calm-test', biomes: [] };
  const fake = Object.assign({}, data, { environments: Object.assign({}, data.environments, { 'calm-test': ['river', 'peaceful'] }) });
  const list = Ambience.candidates(fake, calm);
  assert.ok(list.length >= 3);
  assert.ok(!list.some(t => t.tags.includes('tense')), list.map(t => t.title).join(' | '));
});

test('the nature channel lists only nature soundscapes; its horror is opt-in by tag, the channel is not dark', () => {
  assert.equal(data.channels.g.handle, '@MichaelGhelfiStudios');
  assert.ok(!data.channels.g.dark);
  const g = data.tracks.filter(t => t.ch === 'g');
  assert.ok(g.length >= 100);
  assert.ok(g.every(t => t.kind === 'ambience' && t.min >= 30), 'hour-long ambience only');
  // settlements only from its "settlement in trouble" scenes (panic, riot, raid, plague, ruin): never a calm one
  // (its libraries, listed 2026-12-18 for the thin library scenes, are rooms, not settlements)
  const settlement = ['tavern', 'town', 'city', 'market', 'village', 'festival', 'intrigue'];
  const troubled = g.filter(t => settlement.includes(t.tags[0]) && !Ambience.isCombat(t));
  assert.deepEqual(troubled.map(t => t.title).sort(), ['Angry Crowd', 'Collapsing City', 'Darkwood Village', 'Evening in the City', 'Panicking Crowd', 'Plague', 'Raided Village', 'Ruined Town']);
  assert.ok(troubled.every(t => !t.tags.includes('peaceful') && t.tags.some(x => ['tense', 'sorrowful', 'dread', 'eerie'].includes(x))), 'no settlements');
  assert.ok(data.skipped.some(s => s.ch === 'g' && s.reason === 'out of scope'));
  // its battle soundscapes are listed behind the combat opt-in; its combat music series is not
  assert.ok(g.filter(t => Ambience.isCombat(t)).length >= 19);
  assert.ok(!g.some(t => /Combat Music/.test(t.title)));
  const hell = g.filter(t => t.tags.includes('infernal'));
  assert.ok(hell.length >= 9 && hell.every(t => Ambience.isHorror(t, data)), 'the hell series is horror');
  assert.ok(Ambience.isCombat(g.find(x => x.id === 'tFsVLeJsuLE')), 'Avernus Eternal Battle');
  ['volcanic-eruption', 'hollow-peak-into-the-maw', 'scorching-dungeon'].forEach(id => {
    assert.ok(!Ambience.candidates(data, envs.find(e => e.id === id)).some(t => hell.includes(t)), id);
  });
  const styx = g.find(t => /Styx/.test(t.title));
  assert.ok(Ambience.isHorror(styx, data));
  const calm = g.find(t => t.title === 'Calm Forest');
  assert.ok(!Ambience.isHorror(calm, data));
  const ship = envs.find(e => e.id === 'capital-ship-assault');
  assert.ok(!Ambience.candidates(data, ship).some(t => /Exoplanet/.test(t.title)), 'a starship bridge gets no planet nature');
});

test('the place must agree: tracks of another place only top a thin list up to three', () => {
  const tracks = [
    { id: 'aaaaaaaaaaa', ch: 'b', title: 'Tense Talks', min: 60, kind: 'music', tags: ['tense', 'intrigue'] },
    { id: 'bbbbbbbbbbb', ch: 'b', title: 'Waves', min: 60, kind: 'music', tags: ['sea', 'tense'] },
  ];
  const fake = { vocabulary: { places: ['sea', 'intrigue'], moods: ['tense'] }, channels: { b: { name: 'B', handle: '@b' } }, tracks, environments: { x: ['sea', 'tense'] } };
  const env = { id: 'x', type: 'traversal', biomes: [] };
  assert.deepEqual(Ambience.candidates(fake, env).map(t => t.title), ['Waves', 'Tense Talks'], 'top-up keeps the right place first');
  for (let i = 0; i < 3; i++) tracks.push({ id: 'c' + i + 'cccccccccc'.slice(0, 9), ch: 'b', title: 'Sea ' + i, min: 60, kind: 'music', tags: ['sea'] });
  assert.ok(!Ambience.candidates(fake, env).some(t => t.title === 'Tense Talks'), 'with three of the right place, the wrong place is dropped');
});

test('a long recording shows whole hours, a short one minutes', () => {
  const t = key => ({ ambience_hours: '{n} h', ambience_minutes: '{n} min' })[key];
  assert.equal(Ambience.lengthLabel(60, t), '60 min');
  assert.equal(Ambience.lengthLabel(175, t), '3 h');
  assert.equal(Ambience.lengthLabel(601, t), '10 h');
});

test('the D&D channel lists only its sea and storm scenes and its Nine Hells; its naval battle is combat', () => {
  assert.equal(data.channels.s.handle, '@SwordCoastSoundscapes');
  const s = data.tracks.filter(t => t.ch === 's' && !Ambience.isCombat(t));
  assert.ok(s.length >= 10);
  // since 2026-12-18 also its sewer, camps and forts and fires (thin scenes)
  assert.ok(s.every(t => ['sea', 'ship', 'coast', 'storm', 'underwater', 'infernal', 'sewer', 'camp', 'castle', 'fire'].some(x => t.tags.includes(x))), s.map(t => t.title).join(' | '));
  assert.equal(s.filter(t => t.tags[0] === 'infernal').length, 10, 'nine circles and the Great Abyss');
  assert.ok(Ambience.isCombat(data.tracks.find(x => x.id === '_-ck4DAGtzs')), 'Naval Battle');
  const voyage = Ambience.candidates(data, envs.find(e => e.id === 'ocean-voyage'));
  assert.ok(voyage.some(t => t.ch === 's') && voyage.some(t => t.tags.includes('ship') && t.tags.includes('storm')), 'a voyage keeps a storm at sea');
});

test('a plain storm opens on real thunder, never on a magical storm', () => {
  ['tornado', 'hail', 'lightning', 'violent-winds'].forEach(id => {
    const first = Ambience.candidates(data, envs.find(e => e.id === id))[0];
    assert.ok(first.tags.includes('storm') && !first.tags.includes('arcane') && !first.tags.includes('planar'), id + ': ' + first.title);
  });
  const magic = Ambience.candidates(data, envs.find(e => e.id === 'magical-storm'))[0];
  assert.ok(magic.tags.includes('arcane'), magic.title);
});

test('the cave channel lists only caves, dungeons and crypts; its horror pieces reach only dark places', () => {
  assert.equal(data.channels.a.handle, '@soundscapesandambience');
  assert.ok(!data.channels.a.dark);
  const a = data.tracks.filter(t => t.ch === 'a' && !Ambience.isCombat(t));
  assert.ok(a.length >= 20);
  // since 2026-12-18 also an orc camp, a desert wasteland, two libraries and a wizard's tower (thin scenes)
  assert.ok(a.every(t => ['cave', 'dungeon', 'underdark', 'crypt', 'camp', 'desert', 'library', 'arcane'].includes(t.tags[0])), a.map(t => t.title).join(' | '));
  const cthulhu = a.find(t => t.title === 'Cave of Cthulhu');
  assert.ok(Ambience.isHorror(cthulhu, data));
  const wonder = Ambience.candidates(data, envs.find(e => e.id === 'aetherstone-grove'));
  assert.ok(wonder.slice(0, 3).every(t => !Ambience.isHorror(t, data)), wonder.map(t => t.title).join(' | '));
  const lair = Ambience.candidates(data, envs.find(e => e.id === 'dripping-caverns'))[0];
  assert.equal(lair.tags[0], 'cave');
});

test('the forest channel lists only forests and swamps; its dark pieces reach only dark places', () => {
  assert.equal(data.channels.m.handle, '@ambientmethod');
  assert.ok(!data.channels.m.dark);
  const m = data.tracks.filter(t => t.ch === 'm');
  assert.ok(m.length >= 10);
  assert.ok(m.every(t => ['forest', 'darkwood', 'swamp', 'fey'].some(x => t.tags.includes(x))), m.map(t => t.title).join(' | '));
  assert.ok(Ambience.isHorror(m.find(t => t.title === 'Dark Swamp'), data));
  const fey = Ambience.candidates(data, envs.find(e => e.id === 'court-of-cats'));
  assert.ok(!fey.some(t => t.title === 'Dark Swamp' || t.title === 'Spiders of Mirkwood'));
  const briar = Ambience.candidates(data, envs.find(e => e.id === 'briar-thicket'))[0];
  assert.equal(briar.title, 'Wolves in a Dark Forest');
});

test('the town channel lists only towns, taverns, courts and temples; its brawls and sieges are combat', () => {
  assert.equal(data.channels.c.handle, '@TheAmbienceChannel');
  assert.ok(!data.channels.c.dark);
  const c = data.tracks.filter(t => t.ch === 'c' && !Ambience.isCombat(t));
  assert.ok(c.length >= 30);
  // since 2026-12-18 also its camps, wastes, fires, a volcano and a witch's hut (thin scenes)
  const places = ['tavern', 'town', 'city', 'market', 'village', 'festival', 'castle', 'temple', 'library', 'sewer', 'dungeon', 'camp', 'haunted', 'coast', 'fire', 'wasteland', 'volcano', 'darkwood'];
  // its war pieces that are not fights: a march, a defeat, the field after a battle
  const war = ['Battle March', 'Lost War / Return of the Defeated'];
  assert.deepEqual(c.filter(t => !places.includes(t.tags[0])).map(t => t.title).sort(), war.slice().sort());
  const calm = c.filter(t => !war.includes(t.title));
  assert.ok(calm.every(t => places.includes(t.tags[0])), calm.map(t => t.title + ' ' + t.tags[0]).join(' | '));
  assert.ok(Ambience.isCombat(data.tracks.find(x => x.id === 'wo1Z8DdOrqA')), 'Tavern Brawl');
  const inn = Ambience.candidates(data, envs.find(e => e.id === 'resting-dagger-inn'));
  assert.ok(inn.slice(0, 3).some(t => t.ch === 'c' && t.tags[0] === 'tavern'), inn.map(t => t.title).join(' | '));
  assert.ok(!inn.some(t => Ambience.isHorror(t, data)));
  const siege = Ambience.candidates(data, envs.find(e => e.id === 'castle-siege'));
  assert.ok(!siege.some(t => t.title === 'Medieval Feast'), 'a feast never opens a siege');
  const chase = Ambience.candidates(data, envs.find(e => e.id === 'street-chase'));
  assert.ok(!chase.slice(0, 3).some(t => /Harbour|Freezing/.test(t.title)), chase.map(t => t.title).join(' | '));
});

test('the desert and mountain channel lists only deserts, mountains and snow; a dangerous mountain gets no village', () => {
  assert.equal(data.channels.u.handle, '@MartiasMuses');
  const u = data.tracks.filter(t => t.ch === 'u');
  assert.ok(u.length >= 10);
  // since 2026-12-18 also a haunted library, a dark wizards' castle and cursed lands (thin scenes)
  assert.ok(u.every(t => ['desert', 'mountain', 'frozen', 'library', 'castle', 'wasteland'].some(x => t.tags.includes(x))), u.map(t => t.title).join(' | '));
  const temple = Ambience.candidates(data, envs.find(e => e.id === 'moonlight-temple'))[0];
  assert.equal(temple.title, 'Desert Temple');
  const pass = Ambience.candidates(data, envs.find(e => e.id === 'mountain-pass'))[0];
  assert.equal(pass.title, 'Journey Over the Mountains');
  ['perilous-cliff', 'haunted-mountain-pass', 'cliffside-ascent'].forEach(id => {
    assert.ok(!Ambience.candidates(data, envs.find(e => e.id === id)).some(t => t.title === 'Village in a Mountain Pass'), id);
  });
});

test('the sailing-ship channel lists only ships and harbours; its ghost ship reaches only dark seas', () => {
  assert.equal(data.channels.p.handle, '@UnderSilentSails');
  const p = data.tracks.filter(t => t.ch === 'p');
  assert.ok(p.length >= 10);
  assert.ok(p.every(t => t.tags.includes('ship')), p.map(t => t.title).join(' | '));
  const ghost = p.find(t => t.title === 'Pirate Ghost Ship');
  assert.ok(Ambience.isHorror(ghost, data));
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  assert.ok(reach('realm-of-the-dead').includes(ghost));
  ['ocean-voyage', 'beach-day', 'the-skyship-windfall', 'horizon-lake'].forEach(id => assert.ok(!reach(id).includes(ghost), id));
  assert.equal(reach('the-harborfront')[0].title, 'Coming into Port in a Pirate Republic');
  // equally fitting ship recordings (no extra place, weather or mood) are ordered by the stable jitter
  assert.ok(reach('ocean-voyage').slice(0, 6).some(t => t.ch === 'p'));
});

test('the magic channel lists only magic and temple scenes; its battles are combat and its jungle temples stay in the jungle', () => {
  assert.equal(data.channels.t.handle, '@TavernMusicbox');
  const t = data.tracks.filter(x => x.ch === 't' && !Ambience.isCombat(x) && !Ambience.isAction(x));
  assert.ok(t.length >= 10);
  assert.ok(t.every(x => ['arcane', 'library', 'temple'].some(y => x.tags.includes(y))), t.map(x => x.title).join(' | '));
  assert.ok(Ambience.isCombat(data.tracks.find(x => x.id === 'ZLj5zhjhSC8')), 'Mage Duel Battle Music');
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  // an observatory opens on an observatory (CritCadence's mysterious one, then Tavern Musicbox's calm one)
  assert.deepEqual(reach('eternal-observatory').slice(0, 2).map(x => x.title), ['Arcane Observatory', "Wizard's Observatory Above the Sleeping City"]);
  assert.ok(reach('archmages-tower').slice(0, 3).filter(x => x.ch === 't').length >= 2);
  ['chapel-of-st-brenna', 'hallowed-cathedral', 'divine-audience'].forEach(id => {
    assert.ok(!reach(id).some(x => x.ch === 't' && x.tags.includes('jungle')), id);
  });
  ['laboratory', 'the-laboratory'].forEach(id => assert.ok(!reach(id).some(x => x.tags.includes('peaceful')), id));
});

test('the sanctum channel lists only its two sanctums; the calm water sanctum never reaches a dark temple', () => {
  assert.equal(data.channels.o.handle, '@TheSoundingRealm');
  const o = data.tracks.filter(x => x.ch === 'o' && !Ambience.isCombat(x));
  // its two sanctums, and since 2026-12-18 its two dark alchemy labs (one recording had opened every dark lab)
  assert.deepEqual(o.filter(x => x.tags[0] === 'temple').map(x => x.id).sort(), ['TQt1d54ilIM', 'XNxk0Fy_C1Y']);
  assert.deepEqual(o.filter(x => x.tags[0] !== 'temple').map(x => x.title).sort(), ['Do Not Drink!', 'Unstable Potions']);
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  assert.equal(reach('drowned-sanctum')[0].id, 'TQt1d54ilIM');
  ['darkened-temple', 'unhallowed-ground'].forEach(id => assert.ok(!reach(id).some(x => x.id === 'TQt1d54ilIM'), id));
});

test('the Nine Hells channel lists only its nine ambient circles; their combat versions are combat and hell stays in hell', () => {
  assert.equal(data.channels.h.handle, '@TheTavernBard');
  const h = data.tracks.filter(x => x.ch === 'h' && !Ambience.isCombat(x));
  assert.equal(h.length, 9);
  assert.ok(h.every(x => x.tags[0] === 'infernal' && Ambience.isHorror(x, data)));
  assert.ok(Ambience.isCombat(data.tracks.find(x => x.id === 'Pc7qqYROUNM')), 'Avernus (Combat Music)');
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  ['circles-below-dis', 'infernal-railyard', 'prison-city-pyrrhexis'].forEach(id => assert.ok(reach(id).slice(0, 3).some(x => x.title === 'The Nine Hells — Dis'), id));
  assert.ok(reach('the-metal-throne-of-sin').slice(0, 3).some(x => x.title === 'The Nine Hells — Nessus'));
  ['volcanic-eruption', 'hollow-peak-into-the-maw', 'scorching-dungeon'].forEach(id => assert.ok(!reach(id).some(x => x.ch === 'h'), id));
});

test('the planes channel lists only the heavens, the astral and Spelljammer; the heavens never reach a dread plane', () => {
  assert.equal(data.channels.y.handle, '@hypercardioide');
  const y = data.tracks.filter(x => x.ch === 'y' && !Ambience.isCombat(x));
  assert.ok(y.length >= 10);
  assert.ok(y.every(x => x.tags.includes('planar')), y.map(x => x.title).join(' | '));
  assert.ok(Ambience.isCombat(data.tracks.find(x => x.id === 'oEb5AdTtTqU')), 'Spelljammer battle mix');
  assert.ok(data.skipped.some(x => x.id === '92XIVekG7i0' && x.reason === 'out of scope'), 'Baator is not a heaven');
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  assert.equal(reach('astral-realm')[0].title, 'Astral Plane');
  assert.equal(reach('cloudy-sky')[0].title, 'Elemental Plane of Air');
  const heavens = ['Mount Celestia', 'Elysium', 'Beastlands', 'Arborea', 'Ysgard', 'Positive Energy Plane'];
  ['chaos-realm', 'shadow-surge', 'extraplanar-breach', 'shattered-lands'].forEach(id => {
    assert.ok(!reach(id).some(x => x.ch === 'y' && heavens.includes(x.title)), id);
  });
});

test('the sci-fi channel lists only space scenes and one airship; alien planets stay in space', () => {
  assert.equal(data.channels.l.handle, '@AmbienceLab');
  const l = data.tracks.filter(x => x.ch === 'l' && !Ambience.isCombat(x));
  assert.ok(l.length >= 15);
  assert.ok(l.every(x => x.tags[0] === 'space' || x.title === 'Steampunk Airship'), l.map(x => x.title).join(' | '));
  assert.ok(Ambience.isCombat(data.tracks.find(x => x.id === 'EqbufPdA5GI')), 'Space Battle');
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  ['orbital-drop', 'capital-ship-assault', 'lunar-surface'].forEach(id => {
    assert.ok(reach(id).filter(x => x.tags[0] === 'space').length >= 10, id);
  });
  assert.equal(reach('lunar-surface')[0].title, 'Desert Planet');
  assert.equal(reach('the-skyship-windfall')[0].title, 'Steampunk Airship');
  ['moonlight-temple', 'mountain-pass', 'beach-day'].forEach(id => assert.ok(!reach(id).some(x => x.ch === 'l'), id));
});

test('the cyberpunk channel lists only future-city scenes; they lead with space and never reach a fantasy city', () => {
  assert.equal(data.channels.f.handle, '@FocusSoundscapesMusic');
  const f = data.tracks.filter(x => x.ch === 'f');
  assert.ok(f.length >= 10);
  assert.ok(f.every(x => x.tags[0] === 'space'), f.map(x => x.title).join(' | '));
  assert.ok(f.every(x => !/blade runner|cyberpunk 2077|night city|wallace/i.test(x.title)), 'no franchise names in our titles');
  const reach = id => Ambience.candidates(data, envs.find(e => e.id === id));
  ['conclave-hall', 'operations-center'].forEach(id => assert.ok(reach(id).slice(0, 2).every(x => x.ch === 'f' && x.tags.includes('intrigue')), id));
  ['port-city', 'magic-city', 'the-harborfront', 'civic-library', 'resting-dagger-inn'].forEach(id => assert.ok(!reach(id).some(x => x.ch === 'f'), id));
  assert.ok(!reach('capital-ship-assault').some(x => x.ch === 'f' && x.tags.includes('peaceful')), 'a calm market never reaches an assault');
});

test('on an equal score a recording with no place, weather or mood the environment lacks comes first', () => {
  const env = { id: 'x', type: 'traversal', biomes: [] };
  const tr = (id, tags) => ({ id: id.padEnd(11, 'x'), ch: 'b', title: id, min: 60, kind: 'ambience', tags });
  const fake = { vocabulary: data.vocabulary, channels: { b: { name: 'B', handle: '@b' } }, environments: { x: ['desert', 'wasteland'] },
    tracks: [tr('camp', ['desert', 'camp']), tr('rain', ['desert', 'storm']), tr('awe', ['desert', 'wonder']), tr('plain', ['desert'])] };
  assert.deepEqual(Ambience.candidates(fake, env).map(t => t.title), ['plain', 'awe', 'rain', 'camp']);
});

test('the catalogue: a desert opens on desert, a fountain square on a city, a magical pub on a tavern', () => {
  const best = id => Ambience.best(data, envs.find(e => e.id === id));
  ['sand-sea', 'harsh-desert', 'scorched-dunes', 'stranded-in-the-desert'].forEach(id => {
    const t = best(id);
    assert.deepEqual(t.tags.filter(x => data.vocabulary.places.includes(x)), ['desert'], id + ': ' + t.title);
  });
  // a desert chase opens on fast music first (pace before place, PD-134) and keeps desert fight music behind it
  ['rifle-canyon-run', 'deathrace'].forEach(id => {
    const list = Ambience.candidates(data, envs.find(e => e.id === id));
    assert.ok(Ambience.isAction(list[0]), id);
    assert.ok(list.some(x => x.tags.includes('desert')), id);
  });
  assert.ok(!best('hightower-fountain').tags.includes('frozen'));
  assert.ok(!best('the-living-pub').tags.includes('sea'));
  assert.ok(!best('ruined-castle').tags.includes('jungle'));
  assert.ok(!best('archmages-tower').tags.includes('frozen'));
  assert.equal(best('the-commanders-dinner').title, 'Medieval Feast');
  assert.ok(best('saurian-city').tags[0] === 'jungle' && best('saurian-city').tags.includes('temple'));
  assert.equal(best('astral-realm').title, 'Astral Plane', 'an alien planet\'s nature is not the Astral');
});

test('a dread place never opens on an awed recording (a Deep One city is not "Underwater City")', () => {
  assert.equal(Ambience.clashes(['underwater', 'city', 'wonder'], ['underwater', 'city', 'dread']), true);
  assert.equal(Ambience.clashes(['cosmic', 'wonder'], ['cosmic', 'wonder', 'dread']), false, 'unless the place carries both');
  envs.forEach(env => {
    const et = Ambience.envTags(data, env);
    if (!et.includes('dread') || et.includes('wonder')) return;
    Ambience.candidates(data, env).forEach(t => assert.ok(!t.tags.includes('wonder'), env.id + ' <- ' + t.title));
  });
  assert.match(Ambience.best(data, envs.find(e => e.id === 'deep-one-city')).title, /Dagon|R’lyeh|Kraken/);
});

test('fire is a place: a fire opens on a fire, and no forest that is not burning gets the burning forest', () => {
  assert.ok(data.vocabulary.places.includes('fire'));
  const best = id => Ambience.best(data, envs.find(e => e.id === id));
  ['raging-fire', 'forest-wildfire', 'burning-heart-of-the-woods', 'burnin-settlement'].forEach(id => assert.equal(best(id).tags[0], 'fire', id));
  assert.ok(['Town in Flames', 'Village Fire'].includes(best('burnin-settlement').title), 'a burning settlement opens on a burning settlement');
  ['root-rush-rescue', 'blade-root-sanctum', 'war-of-the-woods', 'hunter-or-hunted'].forEach(id => {
    assert.ok(!Ambience.candidates(data, envs.find(e => e.id === id)).some(t => t.tags.includes('fire')), id);
  });
});

test('a settlement in trouble opens on a settlement in trouble, never on a calm village (Ghelfi, PD-124)', () => {
  const best = id => Ambience.best(data, envs.find(e => e.id === id));
  assert.match(best('practice-makes-perfect').title, /Panic/, 'a wyvern hunting in a village: panic, not a misty mountain');
  assert.equal(best('occupied-town').title, 'Angry Crowd');
  assert.equal(best('raging-fire').title, 'Building on Fire');
  assert.equal(best('ghost-town').title, 'Ruined Town');
  assert.ok(['Town in Flames', 'Village Fire'].includes(best('burnin-settlement').title));
  assert.equal(best('bandit-attack').title, 'Battle In City', 'a gang raiding a settlement: a fight in the streets');
  ['bandit-attack', 'occupied-town', 'practice-makes-perfect', 'burnin-settlement'].forEach(id => {
    const list = Ambience.candidates(data, envs.find(e => e.id === id));
    assert.ok(!list.some(t => t.tags.includes('peaceful')), id);
    assert.ok(list.slice(0, 3).every(t => t.tags.some(x => ['town', 'village', 'fire'].includes(x))), id + ': ' + list.map(t => t.title).join(' | '));
  });
  // a raid's fire and tension never top a plague village or a lost one
  assert.notEqual(best('blighted-village').title, 'Raided Village');
  assert.notEqual(best('lost-village').title, 'Raided Village');
});

test('a fight opens on combat music; the scene before it opens on the tension before the fight (Adventurer\'s Music Pack, PD-124)', () => {
  assert.equal(data.channels.d.handle, '@adventurersmusicpack');
  assert.ok(!data.channels.d.dark);
  const d = data.tracks.filter(t => t.ch === 'd' && !Ambience.isCombat(t) && !Ambience.isAction(t));
  assert.deepEqual(d.map(t => t.title).sort(), ['Onward', 'Prepare for Battle'], 'its "Prepare for Battle" pieces');
  assert.ok(d.every(t => t.tags[0] === 'tense' && t.tags.includes('heroic')));
  assert.ok(data.tracks.filter(t => t.ch === 'd' && Ambience.isCombat(t)).length >= 5, 'and its battle music');
  const best = id => Ambience.best(data, envs.find(e => e.id === id));
  ['pitched-battle', 'duel', 'epic-duel', 'surrounded', 'quickdraw', 'hold-the-line', 'castle-siege', 'ambushed',
    'the-squealing-boar-tavern-brawl', 'fighting-arena', 'war-of-the-woods', 'capital-ship-assault', 'stagecoach-ambush'].forEach(id => {
    assert.ok(Ambience.isCombat(best(id)), id + ': ' + best(id).title);
  });
  ['the-final-stretch', 'suiting-up'].forEach(id => assert.ok(best(id).ch === 'd' && !Ambience.isCombat(best(id)), id + ': ' + best(id).title));
  assert.equal(best('castle-siege').tags[0], 'castle');
  // Ghelfi's battle soundscapes: a siege, a knights' skirmish, a melee
  assert.ok(Ambience.candidates(data, envs.find(e => e.id === 'castle-siege')).slice(0, 3).some(t => t.ch === 'g' && /Siege/.test(t.title)));
  assert.equal(best('hold-the-line').title, 'Melee Fight — Knights Skirmish');
  assert.equal(best('ambushed').title, 'Small Melee Battle');
  assert.equal(best('raiding-party').tags[0], 'coast');
  assert.equal(best('obstacle-course').title, 'Army Marching');
  // a calm place never gets them: they are tense
  envs.forEach(env => {
    if (!Ambience.envTags(data, env).includes('peaceful')) return;
    assert.ok(!Ambience.candidates(data, env).some(t => t.ch === 'd'), env.id);
  });
});

test('pace: a chase, a race or an escape gets fast music, never a slow, sad or field recording (PD-134)', () => {
  assert.ok(data.vocabulary.moods.includes('action'));
  const chases = envs.filter(e => Ambience.envTags(data, e).includes('action'));
  assert.ok(chases.length >= 15, 'the chases, races and escapes carry action');
  ['rooftop-chase', 'street-chase', 'mounted-train-chase', 'deathrace', 'stampede', 'chase', 'pursued', 'mounted-escape', 'asteroid-chase', 'racetrack', 'sleigh-the-skeletons'].forEach(id => {
    assert.ok(chases.some(e => e.id === id), id + ' carries action');
  });
  chases.forEach(env => {
    const list = Ambience.candidates(data, env);
    assert.ok(list.length >= 3, env.id + ' has a choice');
    list.forEach(t => {
      assert.ok(Ambience.isAction(t) || (Ambience.isCombat(t) && t.kind !== 'ambience'), env.id + ': ' + t.title);
      assert.ok(!t.tags.some(m => ['peaceful', 'sorrowful', 'mysterious', 'romantic', 'wonder'].includes(m)), env.id + ': ' + t.title);
    });
  });
  const best = id => Ambience.best(data, envs.find(e => e.id === id));
  ['chase', 'pursued', 'mounted-escape', 'deathrace', 'asteroid-chase'].forEach(id => assert.ok(Ambience.isAction(best(id)) && !Ambience.isCombat(best(id)), id + ': ' + best(id).title));
  // a place keeps its own: a city chase opens in a city, a dungeon swarm in the Underdark, a derby on the dinosaurs
  assert.ok(best('rooftop-chase').tags.includes('city'));
  assert.ok(Ambience.candidates(data, envs.find(e => e.id === 'escape-the-swarm')).some(t => t.title === 'Underdark Chase'), 'slower, obstacle-filled: an Underdark escape still gets it');
  assert.equal(best('the-dinosaur-derby').title, 'Dinosaur Race');
  // a sunny, cheerful horse race is for a race, never a stampede; a mysterious energetic piece is for a heist
  assert.ok(!Ambience.candidates(data, envs.find(e => e.id === 'stampede')).some(t => t.title.startsWith('Galloping Glory')));
  assert.ok(Ambience.candidates(data, envs.find(e => e.id === 'heist')).some(t => t.title === 'Hot Pursuit'));
  // seven channels came in for their chase pieces; the rest of each was classified later (2026-12-18):
  // every video is listed or skipped, the chases are still action, and nothing shorter than half an hour is listed
  // (Songs of Dice and Fire's one piece, Hot Pursuit, is the heist music above, not a run)
  ['e', 'q', 'v', 'i', 'j', 'k', 'z'].forEach(k => {
    const own = data.tracks.filter(t => t.ch === k);
    assert.ok((k === 'j' || own.some(t => Ambience.isAction(t))) && own.every(t => t.min >= 30), k);
  });
  const reported = new Set([...data.tracks, ...data.skipped].map(t => t.id));
  assert.ok(['8297dMX9isQ', 'ZIucxKGQrx0', 'ygjmrR91VZQ', 'QOt813EhUOM', 'pdYMEbHRzd8', 'q2El_a5DJIo', 'lDzmQqMbAjQ', 'OevmV9bxuhM'].every(id => reported.has(id)));
});

test('pace: running music is opt-in too; a stealthy or tense scene never opens on it (PD-134)', () => {
  const tracks = data.tracks.filter(t => Ambience.isAction(t) && !Ambience.isCombat(t));
  assert.ok(tracks.length >= 3);
  envs.forEach(env => {
    if (Ambience.envTags(data, env).includes('action')) return;
    assert.ok(!Ambience.candidates(data, env).some(t => tracks.includes(t)), env.id);
  });
  // a slow, sad or calm recording never reaches an action environment, even with the same place
  assert.deepEqual(Ambience.MOOD_CONFLICTS.sorrowful, ['action', 'tense']);
  assert.ok(Ambience.clashes(['sorrowful'], ['action', 'road']));
  assert.ok(!Ambience.clashes(['sorrowful'], ['action', 'sorrowful']));
});

test('every Prep adversary has exactly one fight recording, skeletons wear Skeleton Battle (PD-140)', () => {
  const prep = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/prep.json'), 'utf8')).adversaries;
  prep.forEach(adv => {
    const track = Ambience.adversaryTrack(data, adv.id);
    assert.ok(track, adv.id + ' has a recording');
    assert.ok(Ambience.isCombat(track), adv.id + ' gets fight music');
  });
  assert.equal(Object.keys(data.adversaries).length, prep.length);
  prep.filter(a => a.id.startsWith('skeleton-')).forEach(a => assert.equal(Ambience.adversaryTrack(data, a.id).title, 'Skeleton Battle'));
  assert.equal(Ambience.adversaryTrack(data, 'nobody'), null);
});

test('the validator rejects an unknown adversary and a recording that is not fight music', () => {
  const bad = JSON.parse(JSON.stringify(data));
  bad.adversaries.ghost = bad.tracks.find(t => Ambience.isCombat(t)).id;
  bad.adversaries.bear = bad.tracks.find(t => !Ambience.isCombat(t)).id;
  const diagnostics = [];
  validateAmbience(bad, 'x', diagnostics, envIds, new Set(['bear']));
  const messages = diagnostics.filter(d => d.severity === 'error').map(d => d.message).join('\n');
  assert.match(messages, /Unknown adversary id "ghost"/);
  assert.match(messages, /tagged combat/);
});
