---
paths:
  - "index.html"
  - "css/**/*.css"
  - "js/app.js"
  - "tests/loading-state.test.js"
---

# UI conventions

Read [design.md](../../design.md) and [docs/manual-qa.md](../../docs/manual-qa.md)
before substantial UI work — this file assumes both.

- **Reuse tokens, don't invent them.** Every color, spacing value, radius,
  shadow, and font is a CSS custom property on `:root` in `css/styles.css`.
  If the existing token list genuinely can't express something new, that's a
  finding to raise, not a reason to hand-roll a hex value or a raw pixel
  measurement next to it.
- **Colors carry meaning — don't reassign it.** Gold (`--hope*`) is the only
  affirmative/selected/primary-action color in the system. Teal
  (`--teal*`) is structural/informational/reference (biome chips, item and
  adversary link pills, countdowns), never a second affirmative color.
  Inline text links inside card text (adversary names, "Sources") stay gold
  like every other text link (owner decision 2026-12-01, PD-116). Fear-red is
  destructive actions, errors and dangerous states only — never a taxonomy
  label or a "pending" marker. Gold fills come from the role tokens
  (`--hope-wash/-hover-bg/-selected-bg/-selected-hover-bg/-border*/-glow`,
  see design.md "Colour roles"), never a new literal `rgba(217,164,65,…)`;
  hover is weaker than selected, and neither stands in for focus. Don't
  repurpose one for a new kind of state.
- **Cover the real state matrix**, not just the happy path: hover, active,
  focus-visible, disabled, selected, and error states, wherever a control
  can be in them. `:focus-visible` must stay visible everywhere — never
  suppressed in favor of a border-only treatment.
- **Visually equivalent controls behave consistently.** Two buttons that
  look like the same kind of control (e.g. both `.btn-ghost`) must respond
  to hover/focus/disabled the same way; don't let one silently diverge.
- **Every interactive control has an accessible name** — a real `<button>`/
  `<a>`/labeled `<input>`, never a bare `<div>` with a click handler standing
  in for one.
- **Keyboard navigation must keep working**: tab order, Enter/Space
  activation, Escape to dismiss where the pattern already uses it (overlays,
  popovers, multiselects). Don't add a mouse-only interaction.
- **Check both languages.** Russian strings run longer than their English
  counterparts — verify a long RU string doesn't clip, overflow, or force
  awkward wrapping, especially in fixed-width chips, buttons, and the
  toolbar.
- **Check the real viewport range**: desktop, narrow desktop, and mobile —
  see design.md's "Responsive breakpoints" table for the actual breakpoints
  this app uses, not a generic assumption.
- **The Journey player page (`#/map/<link>`) is phone-first.** Phones are
  its primary platform: design and verify at 375px/360px portrait before
  desktop, touch is a full input (no hover/hotkey/tooltip dependence),
  respect safe areas and the dynamic browser toolbar. Contract and
  checklist: [docs/product-decisions.md](../../docs/product-decisions.md)
  PD-067, [docs/manual-qa.md](../../docs/manual-qa.md) "Phone-first".
- **One disclosure marker.** Anything that unfolds in place uses the single `▸` (turns 90° when open; colour from `--disclosure-color`, teal on the Atlas card, `--parchment-dim` in Darkheart, Journey and the Filters button) from the "disclosure marker" block in `css/styles.css`; add the new selector to its two lists instead of drawing an arrow. Floating menus/popovers keep `▾`. See PD-125.
- **Check the state the feature can actually be in**: empty, loading,
  populated, error, and — where the feature has them — expanded/collapsed.
  A collapsed header/section must meaningfully reduce occupied space, not
  just tweak a cosmetic detail: measure the before/after, don't eyeball it.
- **The initial loading shell is static and generic** (`#toolbar`/
  `#grid-wrap` in `index.html`, marked `data-initial-loading`). `js/app.js`
  must not recreate this markup after the fact — `beginInitialLoading()` /
  `localizeInitialLoading()` / `finishInitialLoading()` / `failInitialLoading()`
  are the only functions that touch its busy/loading state, and
  `localizeInitialLoading()` only ever updates `#result-count` text. See
  [docs/architecture.md](../../docs/architecture.md) for the full startup
  sequence.
- **Passing unit tests is not evidence a UI change works.** A user-visible
  change is only done once it's been exercised in the running app (see
  [docs/manual-qa.md](../../docs/manual-qa.md)) — tests catch logic
  regressions, not whether something looks or feels right.

## Journey localization conventions (audit 05)

- **Singular agreement is data, not a framework.** A Journey string that
  puts a count next to an English noun has a `<key>_one` variant, picked by
  the view's `fillN(key, vars, counts)` (two counts: `_one1` / `_one2` /
  `_one12`); a missing variant falls back to the base text. Russian copies
  the base text into its variants (it never declines the noun) so EN/RU key
  sets and placeholders stay identical. Add the variant and a case in
  `tests/journey-localization-fixes.test.js` with any new count-taking key.
- **`relocalize()` re-renders every language-sensitive attribute** — including
  the Shadowblight bubble (`renderSeekers()`) — and clears the live region
  when the language actually changes (never re-announces). A toggle keeps one
  state-independent `aria-label` (visible name) and carries state in
  `aria-pressed`; only the tooltip may describe the next action.
- **Load-error text is localized**; the raw exception goes to
  `console.error`, never into the UI. A saved (browser-stored) map's
  corruption reason uses `journey2_saved_code_*`, import-file errors keep
  `journey2_import_code_*`.
- Russian terminology: GM = «ведущий», party = «отряд» (UI only), Soul Echo
  plural = «Эхо Душ» — see [docs/translation-glossary.md](../../docs/translation-glossary.md).

## Journey map panels (audit 2026-10-22)

- Map panels (`.j2-region-inspector` family) sit at z-index 6, above the rail + panel (5). At 641–900px they take the room *beside* the open sidebar
  (`placeInspector({ narrow, left, bottom })`, `narrowLeftInset()`) and stay above the map bar; <= 640px they use the full width. A `slide` rectangle
  (the Shadowblight bubble) is honoured there too: the compass moves above the party's hex when it fits, else the bubble is lifted over it (`is-lifted`, z 7, PD-041).
- Opening the inspector from a card moves focus into it (`tabindex="-1"`, the panel precedes the cards in tab order); Esc returns it to the card's button.
- Rail menus close on Tab (focus continues from their button), support Home / End, and a Campaign action hands focus back to its button.
- Panel family: every panel has a header X (Locate included); a footer's primary (gold) button is a real action, never "Close". Environment links are teal (reference), not gold.
- Dice on map panels are the 3D die (`img/journey2/dice/d6-3d.png`): Encounter roll, Reroll and the side panel's Generate.
- One header for every map panel (`.j2-insp-head`, min-height 64px): a 40px tile (an object's symbol, or a tool's icon — `.j2-insp-sym--tool`), a Display-font title, an optional mono sub line, a header X. Route details use it too (title "Route", sub = strategy · A → B). A lone footer action sits on the right; Locate has no footer Close (the X closes it). The sanctuary panel is `max(--j2-pop-w, 392px)` so Delete + Reroll fit one row in Russian.
- Panel placement (`positionPanel` / `Geo.placeInspector`): pass a `key` naming the object the panel shows (inspector: batch + tile, sanctuary: its anchor id). A keyed panel keeps its top edge when it grows in place (name field, Environment picker) and keeps its side (`prefer`) while that side still fits, so panning never flips it. The panel does NOT auto-close when its icon scrolls off screen — it docks in the top-right corner (Esc, a click on empty map or the X close it). The sanctuary overlay then shows a header **Show on the map** button (crosshair, `data-j2-sanc-show`) that recentres the camera on the icon without changing zoom and hands focus to the X. Esc with focus on the rename tick / cross ends only the edit.
- Not unified on purpose: the region footer exists only while a hex is selected (a stub would say nothing true), and Delete keeps its red outline.

## Glass surfaces

- Glass (`--glass-bg`, `--glass-bg-raised`, `--glass-blur`, `--glass-edge` on `:root`) is only for layers that float over scrolling art: the header, the catalogue/list filter bar and `.ms-panel` dropdowns. Never for text-dense surfaces (Prep, cards, modals) and never glass on glass.
- Translucent fill and blur travel together — a translucent fill without the blur reads as ghosted text. Without `backdrop-filter`, under `prefers-reduced-transparency` or `prefers-contrast: more` the tokens collapse to the solid `--ink` / `--ink-raised`. An open card (`.modal-overlay`) makes the header and the filter bar solid — no live `backdrop-filter` may stay under an open overlay (Chrome drops whole frames, PD-096).
- Check text contrast over the brightest paintings, not an average one. Journey: only the rail and the floating map bar are glass, on fine pointers only (`@media (hover: hover) and (pointer: fine)` in `css/journey2.css`); the rail's menus and the map panels stay solid (a glass descendant of a backdrop-filter element shows no map; panels are text-dense). The phone player page stays solid until blur cost there is measured.
