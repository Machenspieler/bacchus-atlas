/* ============================================================
   Bacchus's Atlas — ambience.js
   Which ambience recordings suit an environment (PD-124). Pure and DOM-free so a Node
   test and the build's validator can require() it.

   data/ambience.json holds a hand-curated list of hour-long YouTube recordings and, per
   environment, up to four SCENE TAGS drawn from one fixed vocabulary (places first, then moods).
   Tracks carry tags from the same vocabulary. A track suits an environment when they share
   tags, weighted by position (first tag counts most) — never by what a title or the
   environment's text mentions. Nothing is played or embedded here: the card only links out.
   Combat music is listed but opt-in: it reaches only an environment that carries `combat` (or, as fight music
   only, one that carries `action`, the pace of a chase, PD-134).
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.Ambience = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var WEIGHTS = [3, 2, 1, 1];
  var MIN_SCORE = 4;      // two second-place tags, or a first-place tag against anything else shared
  var MAX_CANDIDATES = 12;
  var MIN_CHOICES = 3;

  /* Moods that cannot share a scene. A recording whose mood clashes with one of the environment's
   * moods is never offered, however well the place matches (a calm "Green Plains" for a tense duel):
   * unless the environment carries that mood itself. */
  var MOOD_CONFLICTS = {
    peaceful: ['tense', 'dread', 'eerie', 'action'],
    tense: ['peaceful'],
    dread: ['peaceful', 'romantic', 'wonder'],
    eerie: ['peaceful', 'romantic'],
    romantic: ['dread', 'eerie', 'action'],
    /* Pace (PD-134): a chase, a race or an escape is never slow, sad or still. */
    sorrowful: ['action', 'tense'],
    mysterious: ['action'],
    /* An awed, marvelling recording is not a dread place's sound (a Deep One city is not "Underwater City"). */
    wonder: ['dread', 'action'],
  };

  /* Weather is a lighter mismatch than a wrong place: a castle "in the rain" is still the castle, so on a tie a
   * recording with weather the environment lacks yields only to one with no extra place or weather at all. */
  var WEATHER_TAGS = ['storm'];

  /* Horror is opt-in. A recording carrying a dark tag (most of Rest for the Wicked) is offered only to an
   * environment that is itself dark: a dark mood or a place of the dead. A calm port city never opens
   * on Innsmouth, a fortress never on the Brides of Dracula, a river never on a haunted oil rig. */
  var HORROR_TRACK_TAGS = ['dread', 'eerie', 'haunted', 'crypt', 'infernal'];
  var DARK_ENV_TAGS = ['dread', 'eerie', 'haunted', 'crypt', 'infernal'];

  /* A whole channel can be dark (`channels.<key>.dark`: Rest for the Wicked is dark ambient through and
   * through, even a desert goddess), or one recording by its tags. */
  function isHorror(track, data) {
    var ch = data && data.channels && data.channels[track.ch];
    if (ch && ch.dark) return true;
    return (track.tags || []).some(function (t) { return HORROR_TRACK_TAGS.indexOf(t) >= 0; });
  }
  /* Combat is opt-in too (PD-124, amended): fight music is offered only to an environment that is itself a fight
   * (it carries `combat`), never to a tense river or a storm; a chase (`action`, PD-134) gets fight MUSIC only. */
  function isCombat(track) {
    return (track.tags || []).indexOf('combat') >= 0;
  }
  /* Action is pace, not place: fast, high-adrenaline music for a chase, a race, an escape, a stampede (PD-134).
   * A recording that carries it is offered only to an environment that carries it too (or to a fight, which
   * already takes combat music); and an environment that carries it is offered only such recordings, or fight
   * MUSIC (never a battle soundscape: clashing steel is not a chase), never a slow or a field recording. */
  function isAction(track) {
    return (track.tags || []).indexOf('action') >= 0;
  }
  function isDark(envT) {
    return envT.some(function (t) { return DARK_ENV_TAGS.indexOf(t) >= 0; });
  }

  function clashes(trackTags, envT) {
    return trackTags.some(function (m) {
      var against = MOOD_CONFLICTS[m];
      return against && envT.indexOf(m) < 0 && against.some(function (x) { return envT.indexOf(x) >= 0; });
    });
  }

  /* An environment the data does not list yet still gets a profile from its biomes and type. */
  var BIOME_TAGS = {
    drylands: ['desert'], aquatic: ['sea'], underground: ['underdark', 'cave'], tropical: ['jungle'],
    wetland: ['swamp'], forest: ['forest'], rolling: ['plains'], mountain: ['mountain'],
    badlands: ['wasteland'], grassland: ['plains'], frozen: ['frozen'], settlement: ['town'],
    universal: ['mysterious'],
  };
  var TYPE_TAGS = { social: ['peaceful'], exploration: ['mysterious'], event: ['tense'], traversal: ['road'] };

  function fallbackTags(env) {
    var out = [];
    (env.biomes || []).forEach(function (b) { (BIOME_TAGS[b] || []).forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); }); });
    (TYPE_TAGS[env.type] || []).forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); });
    return out.slice(0, 4);
  }

  function envTags(data, env) {
    var listed = data && data.environments && data.environments[env.id];
    return listed && listed.length ? listed : fallbackTags(env);
  }

  function score(tracks, envT) {
    var s = 0;
    for (var i = 0; i < envT.length; i++) {
      var j = tracks.indexOf(envT[i]);
      if (j >= 0) s += WEIGHTS[Math.min(i, 3)] * WEIGHTS[Math.min(j, 3)];
    }
    return s;
  }

  /* A stable pseudo-random number per (environment, track): equal scores are ordered by it, so two
   * environments with the same tags do not all open on the very same recording. */
  function jitter(a, b) {
    var h = 2166136261;
    var s = a + '|' + b;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967296;
  }

  /** Every track that suits the environment, best first, at most MAX_CANDIDATES.
   * A track must share one of the environment's first two tags: a place or mood that is
   * not the environment's own never qualifies on a stray third tag. */
  function candidates(data, env) {
    if (!data || !Array.isArray(data.tracks)) return [];
    /* A tag no recording carries yet (river: none of the three channels has a river) steps aside, so the
     * environment is matched on its next tags (a river's water) instead of on nothing. */
    var carried = {};
    data.tracks.forEach(function (tr) { tr.tags.forEach(function (t) { carried[t] = true; }); });
    var et = envTags(data, env).filter(function (t) { return carried[t]; });
    var lead = et.slice(0, 2);
    var dark = isDark(et);
    var envAction = et.indexOf('action') >= 0;
    var envCombat = et.indexOf('combat') >= 0;
    var places = {};
    ((data.vocabulary && data.vocabulary.places) || []).forEach(function (t) { places[t] = true; });
    var envPlaces = et.filter(function (t) { return places[t]; });
    var rows = [];
    data.tracks.forEach(function (tr, index) {
      var fightMusic = isCombat(tr) && tr.kind !== 'ambience';
      var shared = lead.some(function (t) { return tr.tags.indexOf(t) >= 0; }) || (envAction && fightMusic);
      if (!shared || clashes(tr.tags, et) || (!dark && isHorror(tr, data))) return;
      if (isCombat(tr) && !envCombat && !(envAction && fightMusic)) return;
      if (envAction && !isAction(tr) && !fightMusic) return;
      if (isAction(tr) && !isCombat(tr) && !envAction) return;
      var s = score(tr.tags, et);
      if (s < MIN_SCORE) return;
      /* The place must agree: a recording's main place (its first place tag) is one of the environment's
       * places. A river and "Tense Negotiations" share a mood, a river and "Pirate Tavern" share the sea,
       * but neither is the river's place. A recording with no place (a pure mood) and an environment with
       * no place (a duel, a storm) are matched on mood alone. */
      var trPlace = tr.tags.filter(function (t) { return places[t]; })[0];
      var placeOk = !envPlaces.length || !trPlace || envPlaces.indexOf(trPlace) >= 0;
      /* Places the recording names that the environment does not have ("Desert Cave" for a sand sea, "Snowy City"
       * for a fountain square): on an equal score the recording with fewer of them comes first, then the one with
       * less weather the environment lacks, then the one with fewer moods it lacks ("Desert" before an awed
       * "Desert Sands" for a hopeless desert). Only then does the stable jitter decide. */
      var extra = tr.tags.filter(function (t) { return places[t] && et.indexOf(t) < 0; });
      var weather = extra.filter(function (t) { return WEATHER_TAGS.indexOf(t) >= 0; }).length;
      var moods = tr.tags.filter(function (t) { return !places[t] && et.indexOf(t) < 0; }).length;
      rows.push({ track: tr, score: s, placeOk: placeOk, foreign: extra.length - weather, weather: weather, moods: moods, tie: jitter(env.id, tr.id), index: index });
    });
    rows.sort(function (a, b) { return b.score - a.score || a.foreign - b.foreign || a.weather - b.weather || a.moods - b.moods || a.tie - b.tie || a.index - b.index; });
    /* Recordings of the right place come first; only when there are fewer than MIN_CHOICES of them is the
     * list topped up with mood-only matches, so no card is left with a single link. */
    var strict = rows.filter(function (r) { return r.placeOk; });
    var list = strict.length >= MIN_CHOICES ? strict : strict.concat(rows.filter(function (r) { return !r.placeOk; }).slice(0, MIN_CHOICES - strict.length));
    return list.slice(0, MAX_CANDIDATES).map(function (r) { return r.track; });
  }

  /** The best match, or null. */
  function best(data, env) {
    var list = candidates(data, env);
    return list.length ? list[0] : null;
  }

  /** A random match other than `not` (when there is another one). `rng` returns [0, 1). */
  function pickRandom(list, not, rng) {
    var pool = list.filter(function (t) { return !not || t.id !== not.id; });
    if (!pool.length) pool = list;
    if (!pool.length) return null;
    return pool[Math.min(pool.length - 1, Math.floor((rng || Math.random)() * pool.length))];
  }

  /** The one fight recording chosen for an adversary (data.adversaries[id] -> a track id), or null. Curated by hand
   * (PD-141): its own soundtrack when there is one (skeletons -> Skeleton Battle), else the character of the creature's
   * place, else a generic fight (Low Level Combat for a tier 1-2 creature that is neither Solo nor Leader). */
  function adversaryTrack(data, advId) {
    var id = data && data.adversaries && data.adversaries[advId];
    if (!id || !data.tracks) return null;
    for (var i = 0; i < data.tracks.length; i++) if (data.tracks[i].id === id) return data.tracks[i];
    return null;
  }

  /** A recording's length for the list: minutes up to an hour and a half, whole hours beyond ("175" -> "3 h", "601" -> "10 h"). */
  function lengthLabel(min, t) {
    if (min >= 90) return t('ambience_hours').replace('{n}', String(Math.round(min / 60)));
    return t('ambience_minutes').replace('{n}', String(min));
  }

  /** Always from the top: an explicit start time overrides YouTube's "resume where you left off" (PD-124). */
  function youtubeUrl(track) {
    return 'https://www.youtube.com/watch?v=' + encodeURIComponent(track.id) + '&t=0s';
  }

  return { WEIGHTS: WEIGHTS, MIN_SCORE: MIN_SCORE, MAX_CANDIDATES: MAX_CANDIDATES, fallbackTags: fallbackTags,
    envTags: envTags, clashes: clashes, isHorror: isHorror, isCombat: isCombat, isAction: isAction, isDark: isDark, MOOD_CONFLICTS: MOOD_CONFLICTS, candidates: candidates, best: best, adversaryTrack: adversaryTrack, pickRandom: pickRandom, youtubeUrl: youtubeUrl, lengthLabel: lengthLabel };
});
