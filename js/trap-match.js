/* ============================================================
   Bacchus's Atlas — trap-match.js
   Which trap an environment offers (PD-144). Pure and DOM-free so a Node test and the build's
   validator can require() it.

   data/environment-traps.json is a hand-made list: environment id -> the one to three traps of
   data/traps.json that suit it equally well, or [] when none honestly does. Nothing is scored or
   guessed here: the list is the decision, this module only reads it and, when several traps are
   equally good, deals one at random.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TrapMatch = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_PER_ENVIRONMENT = 3;

  /* Tier 4 traps that take something for good (a soul, armor, weapons) or bend the whole scene. A trap's numbers
   * follow the environment's tier, but these effects do not scale, so only a Tier 3-4 environment lists them,
   * and a card read below Tier 3 does not offer them. Temporal Anomaly is also Tier 4, but costs only time: any tier. */
  var HIGH_TIER_TRAPS = ['hellish-gate', 'rusting-aura', 'soul-siphon', 'villainous-morass'];
  var HIGH_TIER_MIN = 3;

  /** The trap records listed for an environment, in the list's order; [] for an unlisted environment. */
  function candidates(map, base, envId) {
    var all = map && map.environments;
    var ids = all && Object.prototype.hasOwnProperty.call(all, envId) ? all[envId] : null;
    if (!Array.isArray(ids) || !base || !Array.isArray(base.traps)) return [];
    return ids.map(function (id) {
      return base.traps.find(function (trap) { return trap.id === id; });
    }).filter(Boolean);
  }

  /** Whether a trap may be offered on a card read at this tier. No tier given: nothing is held back. */
  function suitsTier(trap, tier) {
    return !(tier < HIGH_TIER_MIN && HIGH_TIER_TRAPS.indexOf(trap.id) !== -1);
  }

  /** A dealer remembers what it dealt: reopening a card shows the same trap until the page is reloaded.
   * deal() returns one trap record, or null when the environment has none to offer (its trap drawer is then absent).
   * Below Tier 3 a dealt high-tier trap gives way to another of the list, if any; back at Tier 3-4 it returns. */
  function createDealer(random) {
    var rng = random || Math.random;
    var dealt = new Map();
    var standIns = new Map();
    function keptOrDealt(memory, envId, list) {
      var kept = list.find(function (trap) { return trap.id === memory.get(envId); });
      if (kept) return kept;
      var trap = list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
      memory.set(envId, trap.id);
      return trap;
    }
    return {
      deal: function (map, base, envId, tier) {
        var list = candidates(map, base, envId);
        if (!list.length) return null;
        var trap = keptOrDealt(dealt, envId, list);
        if (suitsTier(trap, tier)) return trap;
        var others = list.filter(function (other) { return suitsTier(other, tier); });
        return others.length ? keptOrDealt(standIns, envId, others) : null;
      },
    };
  }

  return {
    MAX_PER_ENVIRONMENT: MAX_PER_ENVIRONMENT,
    HIGH_TIER_TRAPS: HIGH_TIER_TRAPS,
    HIGH_TIER_MIN: HIGH_TIER_MIN,
    candidates: candidates,
    createDealer: createDealer,
  };
});
