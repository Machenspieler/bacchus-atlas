/* ============================================================
   Bacchus's Atlas — list-utils.js
   Pure, dependency-free helpers for list-name validation: the trimmed-name
   normalizer shared by list creation (Lists page + Add to List modal) and
   the rename-resolution boundary used by list renaming. See the "Lists
   validation" section in CLAUDE.md.

   No DOM, no application state, no i18n, no persistence — same shape as
   js/route-utils.js and js/safe-storage.js, loaded as a plain <script> in
   the browser and required() as-is from a Node test (see
   tests/list-rename.test.js).
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.ListUtils = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** Longest list name kept; the name inputs carry the same limit as `maxlength`. */
  const MAX_NAME_LENGTH = 80;

  /* Bidirectional control characters (embeddings, overrides, isolates and
   * the invisible marks). Typed into a name they reverse how it — and the
   * app's own text after it — is drawn ("‮evil" shows as "live"), BUG-SEC-564.
   * A name never needs them: the display isolates every user name instead. */
  const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

  /** `value` without bidi control characters. Non-strings read as ''. */
  function stripBidiControls(value) {
    return typeof value === 'string' ? value.replace(BIDI_CONTROLS, '') : '';
  }

  /** What a name field may hold while it is being typed in: at most
   * MAX_NAME_LENGTH code points, nothing trimmed. The browser's `maxlength`
   * counts UTF-16 units, so an emoji in the last place would be refused by it
   * (BUG-LST-106); the field carries twice the limit as a backstop and is cut
   * to the real limit by this. Returns `value` itself when it already fits. */
  function clampNameInput(value) {
    const text = String(value == null ? '' : value);
    if (text.length <= MAX_NAME_LENGTH) return text;
    const points = Array.from(text);
    return points.length <= MAX_NAME_LENGTH ? text : points.slice(0, MAX_NAME_LENGTH).join('');
  }

  /** Trims a raw input value to a usable list name, at most MAX_NAME_LENGTH
   * code points, with bidi controls removed. Treats a missing or
   * non-string value as empty rather than throwing, so a caller never has
   * to guard the type first. */
  function normalizeName(rawValue) {
    const trimmed = stripBidiControls(String(rawValue == null ? '' : rawValue)).trim();
    // By code point, so a surrogate pair is never cut in half.
    return Array.from(trimmed).slice(0, MAX_NAME_LENGTH).join('').trim();
  }

  /** Resolves an attempted list rename against the list's current committed
   * name. Never mutates `currentName` or `rawValue`, never touches the DOM,
   * i18n, or persistence — the caller decides what an "invalid", "unchanged"
   * or "changed" result means for the UI and for storage.
   *
   * - "invalid": rawValue trims to nothing. `value` is `currentName`,
   *   unchanged, for the caller to restore into the input.
   * - "unchanged": rawValue trims to exactly `currentName`. `value` is
   *   `currentName` — nothing to persist, but the input may still need its
   *   whitespace normalized away.
   * - "duplicate": the new name is already used by one of `otherNames`
   *   (optional; the other lists' names). `value` is `currentName`.
   * - "changed": rawValue trims to a new, non-empty name. `value` is the
   *   trimmed name to commit and persist.
   */
  function resolveListRename(currentName, rawValue, otherNames) {
    const trimmed = normalizeName(rawValue);
    if (!trimmed) return { status: 'invalid', value: currentName };
    if (trimmed === currentName) return { status: 'unchanged', value: currentName };
    if (isNameTaken(trimmed, otherNames)) return { status: 'duplicate', value: currentName };
    return { status: 'changed', value: trimmed };
  }

  /** The comparison key for "is this the same list name?": trimmed, case-
   * insensitive, ё folded to е — "Болото" and " болото " are one name. */
  function nameKey(name) {
    return normalizeName(name).toLocaleLowerCase().replace(/ё/g, 'е');
  }

  /** Whether `name` collides with any of `names` (QA LQA-10: two lists with the
   * same name were indistinguishable in the Add-to-list dialog). */
  function isNameTaken(name, names) {
    const key = nameKey(name);
    if (!key || !Array.isArray(names)) return false;
    return names.some(n => nameKey(n) === key);
  }

  return {
    MAX_NAME_LENGTH: MAX_NAME_LENGTH,
    INPUT_MAX_LENGTH: MAX_NAME_LENGTH * 2,
    stripBidiControls: stripBidiControls,
    clampNameInput: clampNameInput,
    normalizeName: normalizeName,
    resolveListRename: resolveListRename,
    nameKey: nameKey,
    isNameTaken: isNameTaken,
  };
});
