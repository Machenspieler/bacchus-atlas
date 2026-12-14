/* ============================================================
   Bacchus's Atlas — lang-detect.js
   The language a reader sees before they have ever pressed RU / EN (PD-130):
   the first of the browser's preferred languages that the site has, else English.
   Pure: the browser's list is an argument, so a Node test can drive it. It never
   stores anything — the detected language is shown, not saved, so only a real
   choice (the switch) is remembered, and the shared player map's "GM's language
   as a default" (PD-052) still applies to a reader who has not chosen.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.LangDetect = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SUPPORTED = ['ru', 'en'];
  var FALLBACK = 'en';

  /** 'ru' | 'en' from a navigator.languages-like list ("ru-RU", "en_GB", "uk", …). Order is the reader's preference. */
  function detect(languages) {
    var list = Array.isArray(languages) ? languages : (typeof languages === 'string' ? [languages] : []);
    for (var i = 0; i < list.length; i++) {
      if (typeof list[i] !== 'string') continue;
      var primary = list[i].trim().toLowerCase().split(/[-_]/)[0];
      if (SUPPORTED.indexOf(primary) !== -1) return primary;
    }
    return FALLBACK;
  }

  /** The browser's own list (`nav` defaults to the global navigator), or [] where there is none. */
  function browserLanguages(nav) {
    try {
      if (nav === undefined) nav = typeof navigator === 'undefined' ? null : navigator;
      if (!nav) return [];
      return nav.languages && nav.languages.length ? Array.prototype.slice.call(nav.languages) : (nav.language ? [nav.language] : []);
    } catch (e) { return []; }
  }

  return { detect: detect, browserLanguages: browserLanguages, SUPPORTED: SUPPORTED, FALLBACK: FALLBACK };
});
