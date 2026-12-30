# Bacchus's Atlas — Design System

This documents the visual language of a dark, bilingual (EN/RU) field guide to
Daggerheart-compatible environments, journeys, and perils. Nothing here is
staged: every colour was measured against the surface it sits on, every size
step is a token, and the tone follows the source material — a worn atlas, not
a SaaS dashboard.

The system lives in [`css/styles.css`](css/styles.css) as CSS custom
properties on `:root`, with the reasoning for each decision kept as comments
next to the rule it explains. This file is the map of that territory, not a
replacement for it — when the two disagree, the CSS (and its tests) win.

## Core philosophy

- **Measured, not guessed.** Every text/border colour in `:root` carries its
  contrast ratio against the surface it's used on as a code comment (e.g.
  `--parchment: #e9dfc7; /* 12.74:1 */`). A colour that drops below AA gets
  replaced, not excused — see `--muted` and `--fear-soft`, both bumped after
  the original shade measured under 4.5:1.
- **Gold is the only affirmative colour.** `--hope` (and its `-soft`/`-hover`/
  `-ink` variants) is reserved for "this is selected, this is primary, this is
  the thing to click" — the active nav pill, `.btn-primary`, the focus ring,
  the pinned-list toggle. Nothing decorative borrows it.
- **Three border weights, not one.** A single mid-grey border read as
  invisible on a card (1.34:1), so resting, default, and hover/interactive
  states each get their own step (`--line-faint`, `--line`, `--line-strong`),
  each strong enough to actually read as an edge.
- **One focus indicator, everywhere.** `:focus-visible { outline: var(--focus-ring); }`
  is global: one gold 2px ring, never a second colour, never a border-only
  swap. Only its *placement* varies, in three offsets:
  - **external** (`--focus-offset`, 2px) — standalone controls with room around
    them: buttons, links, triggers, text inputs, session control.
  - **tight** (`--focus-offset-tight`, 1px) — small boxes beside a neighbour or an
    edge: icon buttons, rank icons, thumbnails, the Prep title input.
  - **inset** (`--focus-offset-inset`, -2px) — boxes whose edge is a shared border
    or a clip: the language switch, stepper/segments, Prep rows, menu items,
    multiselect rows, the notes textarea.

  **Card-style surfaces** (`.card`, `.list-card`) wear the ring themselves via
  `:has(.…-open:focus-visible)`; the stretched button inside draws none, and the
  card keeps its rest border so hover (border step + lift) and focus (ring) stay
  distinguishable. A **selected + focused** control keeps a ring that contrasts
  with its fill (the selected language segment is gold, so its ring is dark and
  sits 4px in). A visually-hidden input never draws its own ring — the row or
  sibling that stands in for it does.
  **Exemptions:** programmatically focused containers (`.modal`, `.adv-art-modal-card`,
  `.bp-popover`, `.sb-panel`, `.prep-central-title`) suppress their own outline;
  focus is on the dialog/panel, not a control. `aria-disabled` controls stay
  focusable by design (so their reason is reachable) and keep the ring; native
  `:disabled` controls cannot take focus.
- **Non-active states are five different things, not one dimmed look.**
  - **Disabled** — a compact control that exists but cannot be used (`.btn`,
    `.icon-btn`, `.bp-step`, `.prep-select-checkbox`, `.sb-ctl`, the unavailable
    `.env-prep-btn` glyph). One recipe: `opacity: var(--opacity-disabled)` (0.5 —
    the only opacity in the system for this), `cursor: not-allowed`, no hover
    fill/border/colour (hover restores the variant's *own* resting look, so a ghost
    button never gains a fill), no pressed offset. Native `:disabled` is preferred
    (not focusable, no `pointer-events: none`); `aria-disabled="true"` is used only
    where the control must stay focusable so its reason is reachable (`.env-prep-btn`,
    sound-board `.sb-ctl`, the Prep "★ ✓" button, the Delete menu item) and then
    needs an explicit activation guard in JS.
  - **Unavailable** — a labelled row or option the current context rules out
    (`.atl-row.is-unavailable`, `.prep-menu-item.is-disabled`). Text is **not**
    faded: the label swaps to `--muted` (one muting mechanism — never muted colour
    *and* opacity), so a Russian label still reads. Only a checkbox box inside it
    takes `--opacity-disabled`. The reason (hint line / tooltip) stays visible.
  - **Inactive** — not selected/active but still interactive (unpressed
    `.sb-ctl`, unselected segment, idle toggle). Never dimmed, never uses
    `--opacity-disabled`; keeps hover, focus ring and click affordance.
  - **Loading** — work in progress, not a refusal. `.btn[data-loading]` is natively
    disabled to block a second click but stays at full opacity with its spinner;
    a loading `.sb-sound` tile keeps its icon at `--opacity-disabled` plus a corner
    spinner and `cursor: progress`.
  - **Failed** — an error, not a mute. A failed `.sb-sound` tile has a dashed edge,
    muted icon colour and the fear-coloured alert glyph; its icon is not also faded.
  Hover is suppressed on every disabled/unavailable/loading/failed element. Hide vs
  disable for no-op controls is unchanged and deliberate: the adversary search "×" is
  hidden when empty, the item-filter clear button stays (disabled) so the toolbar
  never shifts. Selected + disabled (a checked box) keeps its gold fill at the same
  token.
- **The book, not the app.** Display type is a classical inscriptional face
  (Forum) used only for names/headings; body copy is a literary serif
  (Spectral); numbers, dice, and stats get a monospace face (JetBrains Mono)
  so values in a column actually line up. Prep is the one screen that
  breaks from this on purpose (see below) because it's a dense working tool,
  not a page to read.

## Palette

Defined once in `:root` in [`css/styles.css`](css/styles.css:13); do not
hard-code a hex value anywhere else.

| Token | Value | Role |
| --- | --- | --- |
| `--ink` | `#14110f` | page background (near-black) |
| `--ink-raised` / `--ink-hover` / `--ink-card` | `#1c1815` / `#241d17` / `#211c18` | one step up from the page: inputs, buttons, cards |
| `--parchment` | `#e9dfc7` | primary text — 12.74:1 on `--ink-card` |
| `--parchment-dim` | `#b9ad91` | secondary text — 7.60:1 |
| `--muted` | `#9a8f7d` | tertiary/meta text — 5.30:1 (AA) |
| `--hope` / `--hope-soft` / `--hope-hover` | `#d9a441` / `#f0cf8c` / `#e6b355` | the one affirmative accent — selection, primary actions, focus ring |
| `--hope-ink` | `#1c1408` | text colour *on* gold fills — 8.10:1 |
| `--fear` / `--fear-soft` | `#9c2b3b` / `#d9707e` | destructive actions, errors/failures, dangerous game states (e.g. Shadowblighted) — never taxonomy or "pending" |
| `--teal` / `--teal-soft` | `#3f7b74` / `#6fa89f` | structural / informational / reference (biome chips, item + adversary links, countdowns, notes) — never affirmative |
| `--line-faint` / `--line` / `--line-strong` | `#3a322b` / `#4d4238` / `#6a5d4f` | internal divider / default edge / hover edge |

A soft radial wash of gold and crimson (`body`'s `background-image`) sits
behind everything, plus a single fixed watermark of the atlas illustration on
the main catalog-shaped routes only (`body[data-route="catalog|lists|list|journey|prep"]::before`)
— scoped to routes, not URLs, and switched off automatically when a modal or
an environment backdrop already owns the screen. It's disabled entirely under
`forced-colors: active`.

`color-scheme: dark` is set once on `:root` so native chrome (scrollbars, the
`<select>` popup, autofill) follows the theme without extra rules.

## Colour roles

Four families, each with one meaning. Variation inside a family is by *role*
(wash / hover / selected / border / glow), never by an ad-hoc alpha.

| Family | Means | Used for |
| --- | --- | --- |
| **Hope** (gold) | affirmative, selected/active, recommendation, primary accent, focus | active nav, `.btn-primary`, checked rows, dice pills, recommended rows, the focus ring |
| **Fear** (red) | destructive, delete/remove danger, error/failure, dangerous state | `.btn-danger`, `.icon-btn--danger`, menu Delete, save/sound errors, `.jr-blight` |
| **Teal** | structural, informational, reference/utility | biome chips, `.feature-type.reaction`, item + adversary link pills, countdowns, notes, dice notation labels |
| **Neutral** | generic hover, secondary action, inactive surface, taxonomy | `--neutral-hover-bg` rows, `--ink-hover`, type chips, `.feature-type.passive/.action`, `.badge.pending` |

Gold alpha roles (tokens on `:root`; the strength order is wash < hover <
selected < selected-hover, and focus is a separate ring no fill replaces):

| Role | Token | Components |
| --- | --- | --- |
| wash | `--hope-wash` | recommended adversary row, limit/over-budget pill, Prep warning, storage notice, drop target, hero glow |
| hover | `--hope-hover-bg` | `.card-add-btn`, `.env-prep-btn`, `.dice-btn` |
| selected | `--hope-selected-bg` | `.btn.active`, `.dice-roll-btn.is-active`, `.ms-row` checked, menu `aria-checked`, `.bp-seg` checked, `.region-env-btn.active` |
| selected + hover | `--hope-selected-hover-bg` | the same controls under the pointer |
| border | `--hope-border-soft` / `--hope-border` / `--hope-border-strong` | resting frame (random card, re-tiered header) / open or limit (re-tiered modal, `.bp-summary`, limit pill) / drag affordance |
| glow | `--hope-glow` | session hint ring, selected item card |

Teal has one hover fill (`--teal-hover-bg`); destructive hover is `--fear-tint`;
every other control that is not gold, teal or red hovers on `--neutral-hover-bg`
or `--ink-hover`. Scrollbars share `--scrollbar-thumb`/`-hover`.

Deliberate exceptions: `.jr-blight` stays Fear (a negative game state);
`.region-chip` keeps its gold edge to stay distinct from the neutral type and
teal biome chips (it is not clickable); utility/circle icon buttons and the
session control tint their glyph gold on hover (Task 02 family decision); the
tier hexagon keeps its local gradient palette; the one-off 0.35 playing glow, the
hexagon drop-shadows, ink overlays and the page-wash gradients stay literal.

## Typography

| Token | Face | Used for |
| --- | --- | --- |
| `--font-display` | Forum, 400 weight only (no bold cut exists) | environment/card/detail titles, the site `<h1>` |
| `--font-body` | Spectral | body copy, buttons, form fields |
| `--font-mono` | JetBrains Mono | dice notation, stat numbers, counters |
| `--font-ui` | system sans (`system-ui`, Segoe UI, …) | **Prep only** — see below |
| `--font-map` | Architects Daughter | **Journey 2 map lettering only** — the revealed sanctuary names, drawn in uppercase on the map like the printed book's hand-lettered place names; never body or UI text |

Fonts are requested via a `<link>` in `index.html` with `preconnect`, not an
`@import` inside `styles.css` — an `@import` can't start downloading until
the stylesheet itself has been fetched and parsed, costing a full extra round
trip before first paint.

Sizes are tokens (`--fs-micro` 11px through `--fs-2xl` 31px, plus `--fs-card-copy`
14px), each paired with its own line-height (`--lh-*`). Display type uses
`--tracking-display` (0.02em); all-caps labels use the wider `--tracking-caps`
(0.1em) because uppercase inscriptional caps need tracking to read, not weight.
Small uppercase **mono badges** (status/type/blight) use the tighter
`--tracking-badge` (0.06em) — a badge is a boxed word, not a structural label.

**Role map** — equivalent roles share a recipe; different roles stay different.

| Role | Face | Size | Weight | Line height | Tracking |
| --- | --- | --- | --- | --- | --- |
| Site title `h1` | display | `--fs-base` (hidden on a phone, where the ribbons keep only icons) | 400 | 1.15 | .06em — deliberate brand value, not `--tracking-caps` |
| Page / modal title | display | `--fs-xl` | 400 | `--lh-xl` | `--tracking-display` |
| Card title, feature name | display | `--fs-md` | 400 | `--lh-md` | `--tracking-display` |
| Body / card copy | body | `--fs-base` / `--fs-card-copy` | 400 | 1.5–`--lh-base` | none |
| Secondary body (prompts, notes) | body | `--fs-card-copy` / `--fs-sm` | 400 | `--lh-sm` | none |
| Button label | body | `--fs-base` (`--fs-sm` small) | 400 (600 primary) | `normal` | .01em on `.btn`; none elsewhere |
| Caps label | mono (or ui in Prep) | `--fs-xs` / `--fs-micro` | 400 | `--lh-xs` | `--tracking-caps` |
| Informational chip (type/biome/region) | mono | `--fs-micro` | 400 | 1 (fixed-height box) | none, not uppercase |
| Status badge (`.badge`, feature type, range/damage, blight) | mono | `--fs-micro` | 400 | 1 / box | `--tracking-badge`, uppercase |
| Count badge | mono | `--fs-micro` (catalog/Journey), `--pc-count-size` (Prep) | 700 / 400 | fixed to the pill height | none |
| Tooltip / toast | body | `--fs-xs` / `--fs-sm` | 400 | 1.3 / 1.5 | none |
| Prep picker row name / meta | ui | `--fs-base` / `--fs-sm` | 400 | 1.4 | none |
| Prep central row name / meta | ui | `--pc-name-size` / `--pc-meta-size` | 500 / 400 | 17–18px / 15–16px fixed | none |

Intentional exceptions: Prep's central rows use fixed pixel line-heights and a
500 name weight so the selected-content rows keep their 48–56px geometry and
read one step above their metadata; the comfortable-density block only
re-points `--pc-*` at tokens (`--fs-base`, `--fs-sm`) — its 18px section title
stays a literal because nothing on the scale sits there. `.dice-result-pop
.value` (26px) and `.card-random-mark` (2.75rem) are decorative one-offs.

**Prep's exception:** it's a dense working tool (three simultaneous
pickers, checkboxes, counters), not a page meant to be read start to finish,
so it uses `--font-ui` instead of the display/body serif pairing. This
typeface never appears on the brand (header, `<h1>`) or on any reading page
elsewhere in the app.

## Spacing, radii, elevation, motion

- **Spacing** is a 4px base scale, `--s-1` (4px) through `--s-10` (80px).
  Control heights are `--h-xs/-sm/-md` (24/32/40) plus `--h-tap` (44, touch target) and `--h-lg` (48, primary call-to-action); body text is never capped with `--measure` inside a card — it runs the card's full width.
  Reach for the nearest step before writing a raw pixel margin/padding/gap; a
  raw value that equals a step is always the token. Dense expert-tool regions
  may keep documented local micro-values where the scale is too coarse. The
  off-scale values that remain each have a reason:
  - `--bar-pad-top` / `--bar-pad-bottom` (fractional by construction): the sticky
    catalogue bar is zoomed (`--bar-zoom`, 0.9), so its vertical air is `--s-4`
    divided by the zoom — drawn, exactly 16px, the same as the card grid's gap.
    A new bar control takes these tokens, never its own margin (PD-047).
  - `--inline-control-gap` (5px): optical icon↔label gap of inline controls
    (dice, item, countdown, field error, Battle Points summary, d12 roll).
  - Pill padding: icon side is 2px tighter than the text side (dice/countdown
    `2px 8px 2px 6px`, item `1px 10px 2px 8px` at body size) — optical, not drift.
  - `--menu-item-gap` (1px): hairline between stacked menu rows (`.ms-panel`,
    `.prep-menu-list`). Stacked name/meta pairs use 1px, picker lists 2px.
  - `--pc-dense` (6px, scoped to `.prep-central`): the dense-Prep micro step —
    header/title/lead gaps, count pill, and the base card/row rhythm
    (`--pc-pad-y/-card/-row-gap`). Comfortable density overrides those three;
    the header gaps stay 6px on purpose.
  - `--bullet-indent` (22px) couples `.feature-bullets` padding to the
    `.has-item` pull-back; `--sp-session-radius` below; 1px border
    compensation (`calc(var(--r-md) - 1px)`, `calc(var(--sel-pad) - 1px)`);
    negative margins that cancel an icon button's padding; checkmark/rank/
    SVG drawing geometry. Fractional spacing is not used (`7.5px` was removed).
- **Radii** are scaled to the object, not uniform: `--r-xs` (2px, chips/
  badges) < `--r-sm` (4px, inputs/buttons) < `--r-md` (6px, cards) < `--r-lg`
  (10px, modals/popovers) < `--r-pill` (999px, pill controls). Circles are
  `50%`, never `--r-pill`. The session control (`--sp-session-radius`, 12px)
  is an intentional exception: a status/selector capsule that is neither a
  button nor a full pill.
- **Elevation** is four shadow steps (`--e-1`…`--e-4`), each a two-layer
  shadow (tight + diffuse) rather than one blurred rectangle — used for card
  rest/hover, modals, and the environment detail overlay in increasing order.
- **Floating surfaces** come in three families by role:
  - *Interactive panels* (`.ms-panel`, `.prep-menu`, `.bp-popover`,
    `.sb-panel`) share one shell, declared once in a grouped rule above
    `.ms-panel`: `1px solid --line-strong`, `--r-lg`, `--e-3`, `--ink-raised`
    (the Soundboard keeps `--ink-card` because its tiles are `--ink-raised`
    wells). Rows inside use `--r-sm`; hover is the neutral
    `--neutral-hover-bg`, selected stays gold (hover keeps the row text colour — only the fill moves). Width, padding and interior
    layout remain per-component.
  - *Small informational surfaces* (`.tooltip`, `.sp-session-hint`,
    `.dice-result-pop`) stay compact: `--r-sm`, tight padding, `--e-3`
    (tooltip is `--line-strong`; the hint and dice pop use a gold edge).
  - *Modals* (`.modal`, `.adv-art-modal-card`) use `--r-lg` + `--e-4`. The
    countdown overlay keeps its teal frame as a semantic exception. A named
    countdown's tracker carries its name under the number
    (`.countdown-overlay-name`: the dice pop's notation recipe — mono
    `--fs-micro`, `--muted`, `--tracking-badge`; at most two balanced lines);
    the tracker grows from 128px to at most 168px for it, a bare countdown keeps
    the old size, and the stack stretches its trackers to one shared width.
    A dice-sized countdown's tracker adds a re-roll (`.countdown-overlay-reroll`,
    `.icon-btn--utility`, the illustrated d6 `img/journey2/dice/d6-3d.png` that
    every reroll wears) in the top-left corner,
    mirroring ×, so its size does not change (PD-118).
  A new dropdown/popover joins family A by adding its selector to the grouped rule.
- **Motion** has two timing tokens (`--t-fast` 120ms, `--t-base` 180ms,
  `--t-slow` 260ms) and two eases (`--ease-out`, `--ease-enter`). Prep
  Prep's item strip explicitly respects `prefers-reduced-motion` and has no
  autoplay/idle-timer animation of any kind — nothing in that controller
  moves except a direct user action.
  The one card ↔ detail morph (View Transitions, PD-117) names only the two
  elements involved, for one transition; it is off under reduced motion and
  "Static effects", and falls back to the plain open/close.

## Components

### Cards (`.card`, `.card-art`, `.card-body`)
The catalog grid is `repeat(auto-fill, minmax(340px, 1fr))` — 340px is set by
the point a Russian environment name starts wrapping to three lines, and
there's deliberately no upper `minmax` bound (auto-fill counts repetitions
against the *maximum* track size, so a `minmax(340px, 420px)` would drop a
1440px viewport down to two columns instead of three).

A card is a flex row: a fixed 95px `.card-art` picture panel (cropped 1:3,
anchored top so the biome reads in the visible portion and a short card just
cuts the bottom of the same image) beside a flexible `.card-body`. The tier
badge sits on the picture (`.card-tier-badge`, absolutely positioned), never
in the text column, so it reads as a stamp rather than copy. The whole card
opens the detail overlay through one real anchor (`.card-open`, `all: unset`)
so the accessible name and the tab stop live in one place — never a `<div>`
with a click handler.

Hover raises the border to `--line-strong`, lifts the card 2px, and steps the
shadow from `--e-1` to `--e-2`. `content-visibility` was tried and measured
out: card heights vary 176–235px, so a single intrinsic-size estimate over-
or under-shoots by 12–18% depending on viewport, and a scrollbar that lies
about catalogue length costs more than the skipped paint saves.

### Environment action group (`.env-actions`)
Top-right of every environment card and in the detail card's title row:
`[.env-prep-btn][.card-add-btn]` — add/remove from the current Prep, then the
bookmark (list membership). Two 28px square buttons that touch but never
overlap; there is deliberately **no** `::after` hit-area enlargement here, so a
click between the icons cannot reach the neighbour. Muted at rest, gold on
hover. The Prep button draws the reusable Environment symbol (an open compass
ring with N/W/E points, a main and a smaller mountain, a winding road; 24×24,
`currentColor`, no gradients) with a lower-right badge carried in the ring's
gap: **plus** = available, **check** = selected (gold symbol, frame only on hover, still
removable at the cap), plus but dimmed with no hover and `not-allowed` =
unavailable because the Prep is full. State is always badge glyph +
`aria-pressed` + gold colour together, never colour alone. The same symbol without
the badge is the neutral Prep "Environments" section icon.
The detail card adds a third button of the same shape, `.env-jump-btn` (a pair of
beamed notes, "Ambience"), shown only below 1280px and only once the card has
recordings; it opens the ambience in the side sheet (PD-146; from 1280px the ♫ tab
of the right-hand drawer is the way in). It opens a dialog, not a state: no
`aria-pressed`, never gold at rest.

### Trap drawer (PD-145)
A tab (28×60px, `--ink-card`, the card's own border) on the card's left edge, centred on the drawer; the bear-trap icon is muted
at rest and `--hope-soft` on hover and while open. The drawer is `clamp(232px, …, 320px)` wide and as tall as the window allows, at most 960px; it
stays in view while the card scrolls and never reaches the card's rounded corners (36px inset top and bottom). Its text is one step smaller than the card's
(`--fs-card-copy`) and fades out at the lower edge; the padding below is longer than the fade. Its border turns gold with the card's
while the card is read at another tier. Below 1280px: `.env-trap-btn` in the action group and a side sheet (max 460px wide): on a phone at the bottom edge, from 641px centred like
every other dialog. Both drawers and both sheets have one title line (`.side-title`): the tab's icon and the name in the display face
(the trap's is the trap's own name in `--parchment`, wrapping if long; the ambience's is `--parchment-dim`), so it doesn't read as one more teal section label, and a × at its end (the tab has moved away from the pointer by then).
Facts on one line are a `.dot-row`: the dot stands in the gap before its fact, so a wrapped line neither ends nor starts with one.
The one-time hint uses the small informational surface with a gold edge (`.tier-hint`).
A drawer or sheet never lies under a running countdown (`--cd-room` in `css/styles.css`): the open music drawer ends above it (1280–1799px), a sheet
moves left of it (641–859px and a phone held sideways) or stands above it (upright phone). While one is open several countdowns share one row.
On their own they form a column that wraps to the left; an upright phone shows them two in a row, a phone held sideways in one row along the bottom.
On a phone a dialog fills the screen, except a confirmation (`role="alertdialog"`), which stays a small centred card.

### Ambience drawer (PD-146)
The trap drawer's mirror on the card's right edge (`.side-rail--right`): the same tab, panel, insets, fade and sheet, flipped; the tab stands against
the card when closed and on the outer edge when open. The best match is a card of its own (`--hope-wash`, `--hope-border-soft`, a gold
caps label in the standard recipe, the title in the display face, a mono meta line and a gold "Listen on YouTube" button); the other matches are plain rows with a leading ▶ under hairlines
(`--line-faint`) that turn `--hope-soft` on hover (the card answers with its fill and its button; neither is ever underlined); **Random recording** is a full-width ghost button in a foot that does not scroll or grow: the one line
under it stays empty until Random says what it opened (ellipsis, the full title in a tooltip). Both closed tabs (music and trap) show a vertical mono caps word under the icon, so the icon never has to explain itself; one line above the best match names YouTube and the new tab. The meta line may break after the
channel, never inside "60 min · music". The hint on this
side points left, at its tab; on a phone one popover carries both hints with one "Got it".

### Environment detail card text
The lore is the card's only italic block; impulses are upright `--parchment-dim`,
so the two never merge. A feature's name (Forum, no bold face) leads by being its
brightest line: the description and its bullets are `--parchment-dim`. On a phone
(<=640px, PD-080) a section label is `--fs-xs` and opens `--s-5` below the last
section (`--fs-micro` and `--s-7` on a wider card), so the first screen reaches the
features. The phone sheet's bar puts the × first, then Prep / bookmark / jump; the
tier row carries a caption (its group's accessible name).

### Buttons (`.btn`)
One base class, four modifiers: `.btn-primary` (gold fill, the only
affirmative surface), `.btn-ghost` (transparent), `.btn-danger` (fear-red
outline), and `.btn-sm` (compact). `.active` is a *fill*
(`--hope-selected-bg` background + gold border), not a border alone — a
border-only active state was visually indistinguishable from hover. A loading
button swaps its label for a centered spinner via `[data-loading="true"]`
without changing width, so the layout doesn't jump.

### Icon-only buttons (`.icon-btn`)
Icon-only controls are grouped by **semantic role**, not squeezed into one
size. Equivalent semantics share state treatment; the box size
(`--ib-size`: 24 / 28 / 32 / 34 / 40) follows the density of the surface.
- **Dismiss / clear** — `.icon-btn` alone. Neutral: muted → parchment on
  hover over a quiet `--ink-raised` fill, never red or gold. One SVG glyph,
  `ICON_CLOSE` (inherits `currentColor`), replaces every `×`/`&times;` text
  glyph. Embedded in a rectangular surface → `--r-sm`.
- **Neutral utility** — `.icon-btn--utility` (copy, reroll, "more" menu).
  Same quiet fill, icon turns `--hope-soft`; `aria-expanded` adds a `--line`
  edge. `.bp-step` is the same recipe as a segment of its stepper's own box.
- **Remove / delete** — `.icon-btn--danger`. Muted at rest, fear-red edge +
  `--fear-tint` on hover/focus. Only for content that actually leaves the
  user's data (a list, a Prep entry, a whole Prep category); clearing a
  search/filter stays neutral.
- **Circular navigation / overlay** — `.icon-btn--circle` (enclosed, gold
  edge on hover: countdown ±) and `.icon-btn--overlay`
  (dismiss over imagery: translucent fill, neutral hover). Always `50%`.
- **Edge navigation** — `.edge-nav`. Used for navigation controls attached to
  the edge of a horizontally scrollable viewport (the Loot item strip):
  rectangular overlay, 28 × 40px (`--h-md` tall), `--r-sm`, absolutely
  positioned so it never participates in content layout (showing/hiding it
  moves nothing). Visible only while scrolling that way is possible
  (`data-visible`, opacity transition, no `display:none`); a subtle ~64px
  radial edge fade sits behind it; Hope accent on hover, global focus ring.
  Not part of the 50% circle rule.
- Borders are 1px **transparent** at rest so hover/pressed never shifts
  geometry; enclosed roles (circle, overlay, soundboard `.sb-ctl`) keep a
  visible `--line`. Focus is the global ring, tight (1px) offset on these small boxes.
- Hit area: only the 24px controls opt in (`.icon-btn--reach`, ::after grows
  to 44px); 28px and larger are already sufficient and have none.
  `--ib-hover-bg` steps up to `--ink-hover` when the host is itself
  `--ink-raised` (the Battle Points popover).
- Deliberately outside the family: `.card-add-btn`/`.env-prep-btn` (gold
  affirmative toggles with their own selected states), `.sb-ctl` (enclosed
  audio control with `aria-pressed`), and `.item-clear-btn` (a `.btn` sized to
  the search field; it shares the glyph only).

### Chips & badges (`.environment-type-chip`, `.biome-chip`, `.region-chip`, `.badge`)
Share one shape (`--h-xs`, `--r-xs`, `--font-mono`, `--fs-micro`). The
three descriptive chips are not uppercased and carry no tracking; `.badge` (the
untranslated marker) is the uppercase status variant (`--tracking-badge`). Type
chips are neutral (`--type-chip-border`, `--muted` text); biome chips use the
structural teal (`--teal` border, `--teal-soft` text) — teal is picked
specifically because it reads as informative metadata, never as a second
affirmative colour competing with gold.

### Tier markers (`.rank-icon`)
A hexagonal badge (clip-path, drawn with pseudo-elements so the focus ring can
be a full box around the clipped shape rather than following the hexagon
outline). `.active` inverts to a gold fill. Two sizes: full-size in the detail
overlay, `.rank-icon-sm` (26px, scaled up to 44px on the touch breakpoint) on
cards and pills.

### Disclosure marker (PD-125)

Everything that unfolds in place — Story seeds, Traversal, the adversary block, Darkheart's `<details>`, the Journey inspector's terrain line, the phone Filters button — wears one `▸` at the start of the line, turning 90° when open (one rule in `css/styles.css`; a new disclosure joins its two selector lists). Its colour is the surface's section-label colour via `--disclosure-color`: teal on the Atlas card only; `--parchment-dim` in Darkheart, Journey and on the phone Filters button (`--parchment` on hover). Floating menus and popovers keep `▾`. Level by role: teal-caps section, quiet muted nested line, titled card. The label never changes on open.

### Toolbar & multiselect
Text inputs and `<select>` share one field style (`--h-md` 40px tall,
`--line`/`--line-strong`/`--hope` border progression for rest/hover/focus).
The custom multiselect dropdown (used for the "type" filter) renders its own
scrollable checkbox list rather than relying on native `<select multiple>`
chrome, which reads as loud, unstyleable chrome next to the parchment-on-ink
theme; a user's forced-colors/high-contrast mode is still respected and
overrides it.

### Modal & environment backdrop
A detail overlay is read against a blurred, full-screen copy of the
environment's own art (`.environment-backdrop`) rather than a flat scrim —
the card supplies its own opaque surface, so no text in the modal is ever
contrast-checked against the backdrop itself. The modal grows to its content
and scrolls inside the overlay; switching language re-renders the same card
in place rather than closing and reopening it. The overlay dismisses itself on
an outside click — a click already carries an unambiguous "went here to leave"
meaning, so no separate close affordance duplicates that gesture.

### Journey map panels (`.j2-region-inspector` family)
Panels that float over the Journey map — Region Inspector, sanctuary overlay, Locate, route details — share one
shell (header, `--ink-raised` surface, `--line-strong` border, `--e-3`) and come in exactly two widths, both tokens on
`.j2-stage`: `--j2-pop-w` (compact, `clamp(340px, 28vw, 380px)`: sanctuary, Locate, route) and `--j2-pop-w-wide`
(reading, `clamp(400px, 34vw, 480px)`: the Region Inspector, which carries prose). Never give a new panel its own
width; at <= 900px every one of them is the map width minus `2 * var(--s-3)`. Caps labels inside a panel
(`.j2-insp-h`, `.j2-sanc-k`) are `--muted`, like the card's `.dm-k` — gold is for selection and the primary action, not
for static headings. A control whose label is the action it will take (e.g. *Reveal to players* / *Hide from players*)
does not also carry `aria-pressed`.

The player page is phone-first (PD-067, PD-083): below 641px the legend, the Display menu and the route details are ONE family of
bottom sheets — map width minus `--j2-side-gap` each side, `--r-lg`, `--e-3`, anchored at `--j2-sheet-bottom` (the bar, `--j2-bar-h` incl. the
safe-area inset, plus the docked route summary while a route is drawn), height-capped by `--j2-sheet-max` (`min(60dvh, 480px, …)` so a sheet never
reaches Fit), a header of one line with a 44px close, and a body that scrolls on its own. They share one motion (`j2-sheet-in`, 180ms, off under
`prefers-reduced-motion`). The route summary is the route bubbles docked as one row above the bar (Fastest first); the route-planning chip is one
row (A / B step badge, the prompt, a 44px icon-only cancel) left of Fit, which sits top right. Opening the route details is the one sheet that
moves the camera: if the route is under the sheet it glides up just enough to sit above it, and back inside the ordinary limit on close (PD-083,
2026-12-14). Primary touch controls there are at least 44 x 44. Journey panels use `--font-body`, never `--font-ui`; disabled
Journey controls use `--opacity-disabled`.

### Journey rail and side drawer (`.j2-rail`, `.j2-side`, `.j2-mapbar`)
The rail is always visible and is the toolbar: icon + one-word label + a corner keycap per tool (Lucide icons on one 24px grid and stroke,
`.j2-li`); a pressed tool or the open Campaign menu button takes the gold selected fill. The panel is title, a GM | Players segment (the
selected side is gold), New region and the stock; history / zoom / Fit float over the map in `.j2-mapbar`. The rare, whole-campaign actions
open from the rail's Campaign menu (switch row for Biome colors, red only for Remove Echoes on hover / focus). "Generate region" is the only solid gold element and is pinned under the toolbar; only the sticky Hex stock heading
and the cards scroll. The heading's number is the hexes left to place (gold-soft while above 0). A finished, collapsed
region card is a compact two-line row with a dimmed tile; cards with hexes left stay full size with the gold wash. Teal
in the stock marks informational progress/completion (bar, "all placed" line); gold stays selected/primary; fear-red is
only the Shadowblighted badge and the hover/focus state of Remove Echoes. The card's inspect control is a quiet
`.icon-btn` with a magnifier — the info glyph is reserved for help. In Player Preview the fog brush is a rail tool
that shows the gold pressed fill (its on-map chip names the active tool), and the way back is the GM side of the segment.

### Journey map presentation (screen vs print)
The map is the book's own artwork (`img/journey2/valloren-world.webp`), not a redrawn one; everything the editor adds sits on it as a thin, readable layer. Presentation never changes campaign data (see [docs/architecture.md](docs/architecture.md) "Gameplay state vs. presentation").
- **Ground.** Sepia by default with a "Sepia map" switch (PD-060); Biome Tint is a faint derived wash inside placed hexes (PD-026), switchable under Display with the "Regions" icon mode (PD-062, PD-066). Region boundaries are one thick divider between regions, thin within one.
- **Fog (Player Preview and the player page).** Flat grey, fine grain, feathered edge, translucent over the whole base map, with only the printed title / compass / scale lettering cut clear (PD-020, PD-063). The GM view never draws the fog veil (PD-036).
- **Shadowblight.** On screen, Shadowblighted land is a living, low-frequency shadow over the map (no X and no skull glyph while the FX are on); Fully Shadowblighted land is a torn hole in the paper with a worn, aged rim, showing the Nebula (`img/journey2/void-nebula.webp`) behind it. The Nebula is fixed to the viewport — it never pans or scales with the map — and icons printed over a tear are redrawn as parchment patches (PD-072). Fear-red remains reserved for the Shadowblighted badge and destructive hover states.
- **Markers.** The Soul Echo is the "Echo Resonance" drawing, with a separate static spent drawing once collected (PD-071); destroyed sanctuaries burn with a fire-and-smoke plume (PD-070); the party is one gold star (PD-045).
- **Motion.** The animated effects run only for what is on screen (the Shadowblight shadow also idles while the camera moves); under `prefers-reduced-motion` or the Display menu's "Static effects" switch (PD-076) each is one still frame. The one entrance: on mount the rail, panel and map bar slide in from their own edges once, in about 0.5s, with no blocking and none under reduced motion or "Static effects" (PD-126). On the site's first load the header ribbons hang in one after another the same way (once per page load, transform only).
- **Print is not a screenshot.** The player print (PD-028, PD-073) is eight A4 portrait sheets, black and white: no fog, no tint, no FX, no GM data; the Shadowblight X and skull, a collected Echo and a destroyed sanctuary are drawn as black-and-white static glyphs (PD-072, PD-077). Light-scheme only, whatever the app theme.

### Toast & tooltip
Toasts stack from one screen corner (the same corner the "back to top" button
claims, so the two never collide). The tooltip is a single reused custom
element rather than the native `title` attribute, which waits ~700ms, can't be
styled, and never appears for a keyboard-only user.

### Encounter links (FreshCutGrass)
Every control that opens a prepared encounter shares one visual language:
- **One icon.** `extIconHtml()` (the `ITEM_EXT_ICON` SVG in a `.ext-icon` box) —
  never a literal `↗` or a second glyph. Size comes from `--ext-icon-size`
  (1em in running text, `--icon-sm` in the two "Open Encounter" actions and
  Prep rows); the box is always in the DOM, 0.55 opacity at rest, 1 on hover/focus.
- **Zero layout shift.** Hover/focus/active change only colour, underline
  colour, opacity, background or outline — never size, gap, padding, weight,
  letter-spacing, border width or the glyph. In running text the icon is
  wrapped in word joiners (`inlineExtIconHtml()`) so it cannot strand on its
  own line or push the next "," / ";" down.
- **Inline name links** (`.adversary-encounter-link`): gold, 1px `--hope-border-soft`
  underline at rest, brightening on hover/focus; identical for single adversaries,
  groups and recommended ones (the `★` is a separate marker). In the Environment
  overlay they carry **no tooltip and no `aria-label`** — the styling + icon say
  "opens something", the section hint says what, and the visible name is the
  accessible name. (Prep's rows keep `encounter_link_tip`.)
- **"Open Encounter" actions** (`.encounter-action`): label → icon with
  `--inline-control-gap`. Environment: lightweight mono-caps text action.
  Prep: compact `.btn-ghost .btn-sm` in the dense toolbar. Same icon, size and gap.
- **Wording.** Visible UI is service-agnostic. Tooltip and `aria-label` are one
  sentence: `encounter_link_tip` ("Open “{name}” as an encounter in FreshCutGrass")
  for named links, `encounter_open_tip` ("Open encounter in FreshCutGrass") for the
  two actions. Always the spelling "FreshCutGrass"; no "in a new tab" suffix.
  Exception: a mixed Environment "Open Encounter" (some adversaries unsupported)
  shows the compact count badge and a tooltip on the **whole** action (label,
  badge, icon — hover and keyboard focus alike; the tip does not hide while the
  pointer moves between them): `encounter_partial_tip` + `encounter_partial_one`/
  `_many` ("5 of 6 adversaries will be added. “Guard” is not currently supported
  by FreshCutGrass." / "… Not supported: “Guard”, “Tourists”."). Its `aria-label`
  is `encounter_open_tip` followed by that same text.
- **Dense Prep header.** The Prep button shortens its label, then collapses to the
  icon alone, as the `prep-central` container narrows (see architecture.md); the
  tooltip and `aria-label` never shorten.

### Item card
Built from the atlas's own parts — the same `.modal` shell, `.modal-header`
(Forum title, × close), chips and `.btn-ghost .btn-sm` buttons as an
environment's detail card — so an item reads as the same kind of page. Only
what an item needs beyond that is specific to `.loot-*`: the square artwork
panel, the roll/kind/source chip row (consumables use the teal biome chip), and
the craft chain (teal dotted links). No second typeface or palette.

### Prep (`#/prep`)
The one screen that departs from the reading-page idiom on purpose: `--font-ui`
instead of the serif/display pairing, a session popover opened from the pill
in the header (`body[data-sp-header-mode]`, PD-047), and a permanently-visible ~20px
checkbox (18px inside a 32px hit area — the shared `--sel-*` tokens) as the *only* control that adds or
removes a selection anywhere on the page — never a whole row/card silently
toggling on click. The item catalog's tiles (`.prep-item-card`) are the one
exception to "permanently visible": there, the tile is an art-first square
dominated by the item's artwork, and the checkbox slides in on hover/
`:focus-within` instead of sitting in the tile at rest — the environment and
adversary pickers are unaffected and keep the always-visible checkbox. See
the "Prep" section of `CLAUDE.md` for the full interaction contract;
this file only covers its visual departure from the rest of the app.

**Prep Bar** (`.prep-bar`): a compact toolbar, ~84px on desktop (58px
controls in 12px/16px padding): `[ session selector ][ notes ][ New session ][ ⋯ ]`
in one row. The selector is one control (`.prep-title-btn`, `--prep-bar-h`
58px, `--ink-raised` surface, `--r-md`): the session name in `--font-display`
(`--fs-lg`) with the chevron beside it, and the save status as a quiet
`--fs-sm` second line inside the same button — level 1 vs level 3 of the
hierarchy. Open state: `--hope-border-soft` edge, chevron turned up. Save
status is a fixed 14px line with a 14px icon (gold check "Local · HH:MM",
`.sp-session-spin` spinner "Saving…" while a debounced notes write is pending,
Fear alert "Save failed", neutral dot "Autosave on" before the first save), so
state changes never move anything. The bar is a dark restrained local surface
(`--sp-bar-bg`, `--line-faint` border) over the atlas watermark.

Session Notes has no visible label (an `.sr-only` `<label>` keeps the
accessible name; the placeholder carries the hint): a two-line `resize: none`
textarea at the selector's height on the shared input surface (`--line` →
`--line-strong` → `--hope`, gold focus ring inset). The centre column is
`minmax(0, 1fr)`, so it shrinks first. "New session" (`.btn-ghost`, 54px,
never wraps) and the ⋯ button sit to its right. The sessions dropdown's
heading reads "Sessions"; it ends with a divider and a "+ New session"
shortcut. Delete in the actions menu is the only Fear-coloured item and sits
below a divider. On phones it becomes two rows (selector + New/actions, then
notes) with 52px controls. The bar is a popover over the workspace (closed by default).

## Header and bookmark ribbons (PD-047)
One compact header, `--hdr-h` (45px) tall, on every route — brand (28px logo + title) on the left, the session pill in the middle on Prep only, five bookmark ribbons and the utilities (sound, RU/EN) on the right. The ribbons hang from the header's top edge; the label is pinned to the ribbon's bottom, so it slides down as the ribbon lengthens.

| State | Tail below the header |
| --- | --- |
| Inactive | `--rb-t0` (10px) |
| Hover, inactive | `--rb-t1` (22px) |
| Current page | `--rb-t2` (28px) |
| Current page, hovered | `--rb-t3` (42px) |

Colours are tokens: `--rb-catalog` gold `#c9952f`, `--rb-lists` purple `#6c3698` (Core Set), `--rb-prep` green `#2e8062`, `--rb-journey` red `#b70c28` (Hope & Fear), sampled from product photos of the real ribbons, and `--rb-darkheart` ember orange `#b8501f` (PD-099, the Darkheart book's own accent; its cloth is the gold master recoloured by `scripts/generate-ribbon-fabric.js`). They identify a page and never a state, an intentional exception to "gold is affirmative" and "red is Fear": don't reuse them elsewhere. The current page is marked by length, brightness and `aria-current="page"`, never by colour alone; a resting ribbon is dimmed 16%, the gold one only 4%, because its label is dark ink. With five ribbons the brand title steps aside at <=1040px (it needs ~940px). On a phone (<=640px) the title comes off, the ribbons narrow to 40px with icons only and shorter tails. Motion (length spring, drop-and-swing on activation, hover sway) is off under `prefers-reduced-motion`. On the catalogue and on a list the filter row is sticky under the header and 10% smaller (`zoom: 0.9`); the footer is pinned to the bottom of short pages and holds the "Daggerheart™ Compatible" line (Prep and Journey have no footer, by decision).

**Photographic fabric skin (PD-054).** The default ribbon look is photographic: layered `img/ui/ribbon-fabric/*.webp` cloth layers (generated offline from a photo master by `scripts/generate-ribbon-fabric.js`); `?ribbonSkin=css` selects the original plain-CSS ribbons. The skin changes only the ribbon's material, not its tokens, lengths, motion or `aria-current` rule.

## Responsive breakpoints

The layout uses a small, deliberate set of breakpoints rather than a generic
grid framework — each tied to a specific content collision, not a device
category. Pairs are always complementary (`<=N` with `>=N+1`); never write a
`max-width` of N+1 for a boundary whose other side is `min-width: N+1`
(the old `max-width: 641px` watermark rule made 641px a one-pixel state of
its own). Media queries cannot read CSS custom properties, so consistency is
kept by this table and the comments at each rule. Capability queries
(`pointer: coarse`, `hover: none`, `forced-colors`, `prefers-reduced-motion`)
are not breakpoints and are not listed.

| Threshold | Scope | Purpose |
| --- | --- | --- |
| `<=640` / `>=641` | global (also JS `ENV_ART_ROOM`, `sizes` hints) | phone composition: compact header, sheet-style detail card (slim sticky bar, name scrolls — PD-080), dimmed watermark, stacked toasts, full-width filter rows |
| `<=400`, `<=480` | component | nav labels drop to icons; detail footer and Prep "New" compaction |
| `641–1091` | catalogue, lists | two columns of cards at most 420px each; the filter row takes the same width |
| `<=800` / `>=801` | header | the ribbons drop to icons (five labelled ribbons, the mark and the utilities need ~776px) |
| `<=400`, `<=374`, `<=340` | header | five ribbons fit beside the brand mark: ribbons 36px, tighter gaps (`<=400`); the brand mark steps aside below a 375px phone, its h1 stays (`<=374`); 32px ribbons on a 320px phone (`<=340`) (QA-013) |
| `<=760` / `>=761` | Prep | Prep bar and picker toolbars wrap, 44px touch rows |
| `<=1279` / `>=1280` | environment card (also JS `TRAP_DRAWER_WIDE`) | the trap opens in a bottom sheet / stands beside the card as a drawer |
| `<=900` / `>=901` | Catalog, Prep, Journey | Catalog filters collapse behind the disclosure / sit inline in the three-column bar; Prep goes single column; Journey's floating panels become map-wide |
| `641–1091` | Catalog | grid capped at two 420px cards (a third 340px column needs a 1092px viewport) |
| `<=1199` / `>=1200` | Prep | two-column (central on top) vs three-column workspace; page scroll becomes internal panel scroll |
| `1200–1439` | Prep | laptop range: shell padding and gap drop one step, grid fractions `.8fr / 1.5fr / 1fr` (≈592px central at 1366) |
| `>=1440` | Prep | full-width shell: the Prep cap is dropped (the global header is full width on every route, PD-047) |
| `<=1536` | Prep | Environment/Adversary picker counters hide (search field would squeeze under ~90px); the Type panel anchors to its trigger's right edge |
| `>=1800` **and** height `>=900` | Prep | comfortable central density (`--pc-*` token overrides only); both axes required |
| `>=1480 / 1836 / 2192 / 2548` | Catalog | geometry-derived shell steps: each adds one 340px card + 16px gap (356px) to the grid. Not round numbers on purpose |

Container queries own thresholds that depend on a panel's own width, not the
viewport: the catalog bar's 1439px (toolbar 942px + two 234px status columns;
equals the 1480px shell step minus its 40px padding), the Prep Items toolbar's
1100px (its single grid row needs ~1077px EN / ~1101px RU — below that it
wraps), the Items counter at 640px, and the `prep-central` / `prep-adv-col`
rules.

Known quirk: a viewport query cannot see a classic scrollbar, so on Windows
the 1092px third column and the 1480px fourth arrive ~15px later than the
table says. The layouts in between are valid, just one column narrower.

## Accessibility constraints

- Every colour pairing that carries text ships its measured contrast ratio as
  a comment at the point of definition — a new colour must clear the same bar
  before it's added, not be eyeballed.
- Focus is always visible (`:focus-visible`, never suppressed) and never
  colour-only — active/selected states pair a fill or border change with
  something else (icon state, text change), per `CLAUDE.md`'s save-status and
  environment-limit rules.
- Hit targets: visual size stays true to the design (24px chips, 26px rank
  icons) while the actual clickable area is enlarged via a pseudo-element
  inset (`::after { inset: -10px }`) to reach ~44px for touch, rather than
  inflating the visible control itself.
- `forced-colors: active` and `prefers-reduced-motion` are both explicitly
  respected, not just inherited by accident (see the atlas watermark and the
  Prep item-strip scrolling respectively).

## Anti-patterns — do not reintroduce

- Don't hard-code a hex colour, pixel spacing value, or font stack outside
  `:root` — extend the token list instead.
- Don't give teal (or any colour besides gold) an affirmative/selected
  meaning — gold is the only "this is active/primary" colour in the system.
- Don't strip `:focus-visible`'s outline in favor of a border-only focus
  treatment.
- Don't add a second reading typeface (serif or otherwise) outside the
  Forum/Spectral/JetBrains Mono trio, and don't use `--font-ui` outside
  Prep or `--font-map` outside the Journey map's SVG lettering (sanctuary names).
- Don't add `content-visibility` or a similar layout-estimate optimization to
  `.card` — it was tried and measured to make the scrollbar lie.
- Don't reach for a native `<select multiple>` for a new multi-choice filter
  — follow the existing custom checkbox-list dropdown pattern instead.
