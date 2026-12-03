---
paths:
  - "index.html"
  - "scripts/build.js"
  - "scripts/version-assets.js"
  - "scripts/check-asset-versioning.js"
  - "scripts/check-unlisted-build.js"
  - "scripts/lib/**"
  - ".github/workflows/*.yml"
---

# Build, versioning, and deployment conventions

- **Never hand-maintain a cache-busting version.** Don't add a `?v=`
  query parameter or a `DATA_VERSION`-style constant anywhere — versions
  are generated at build time from file contents by
  `scripts/lib/asset-versioning.js`/`scripts/version-assets.js`. If a new
  kind of asset needs cache-busting, extend that scheme instead of
  hand-rolling one.
- **Source `index.html` stays version-free.** A local `css`/`js` element
  that needs a cache-busted URL carries `data-cache-version="ui"` instead
  of a literal `?v=`; the two `<meta name="atlas-*-version">` tags ship
  empty in source. Both are filled in only inside `dist/index.html`, by
  `scripts/version-assets.js` — never in the source tree.
- **Favicons and the header logo are versioned too, each by its own file**
  (BUG-BLD-555). Their `<link>`s in `index.html` carry
  `data-cache-version="file"`: `scripts/version-assets.js` stamps
  `?v=<that file's content hash>` (`calculateFileVersion()`) in
  `dist/index.html` only, so an icon is refetched only when it changes. The
  logo's address comes from the `<link rel="preload" as="image"
  data-brand-logo>` in `index.html` (`brandLogoSrc()` in `js/app.js`; the bare
  path in an unbuilt tree). A new icon or other non-UI image linked from
  `index.html` gets the same marker. `scripts/check-asset-versioning.js` fails on
  an icon/logo link that is unmarked, unstamped or stale, on a missing
  `data-brand-logo` link while `js/app.js` reads it, and on a hand-written
  `?v=` on a local asset anywhere in source `index.html`, `js/` or `css/`.
- **A new local CSS/JS file the browser must load** needs exactly one
  change: add it to `index.html` with `data-cache-version="ui"`. It's then
  automatically included in the UI content hash and versioned on every
  build — nothing else to wire up.
- **Every local JSON fetch in `js/app.js` goes through
  `versionedDataUrl()`** (`js/data-version.js`) — never concatenate a
  version onto a `fetch()` call anywhere else.
- **`scripts/build.js` is copy-only.** It must never grow into a
  prerenderer or start reading `environments.json` to bake HTML — that
  would break the public-but-unlisted deployment model (see
  [docs/product-decisions.md](../../docs/product-decisions.md) PD-003).
- **`dist/` is the runtime set only.** `scripts/build.js` copies just the top-level entries in
  `RUNTIME_ROOT_ENTRIES` (`index.html`, `css/`, `js/`, `data/`, `img/`, `sound/`, `.nojekyll`) and the favicon
  files; `docs/`, `tests/`, `scripts/`, root `*.md`, `package*.json` and `.gitignore` never ship, and
  `EXCLUDE_DIRS`/`EXCLUDE_FILES` (`node_modules`, `.DS_Store`, …) are skipped by name at any depth, before any
  file-type test (a symlinked `node_modules` is skipped; other symlinks are followed). A new top-level runtime
  file needs its name there — `tests/build.test.js` fails until every tracked top-level entry is classified.
  `--out <dir>` builds elsewhere (tests build into a temp dir and pass `--dist <dir>` to
  `check-unlisted-build.js`, never touching the working tree's `dist/`).
- **Development-only material never reaches `dist/`.** `scripts/build.js`'s `EXCLUDE_PATHS`
  (`docs/journey2-*`, root `journey2-*` staging, `journey2*.zip`, any `stage-<n>[a].zip`) keeps the Journey 2
  handoff, reference PDFs, review packages and evidence out of the published site. Matching is
  host-independent (`normalizeRelPath()` folds `\` to `/`; never rely on `path.sep`).
  `scripts/check-journey2-build.js` (a CI step) fails if any of that — or a known Journey source/reference
  file by name — appears in `dist/`, or if a Journey 2 runtime file (`img/journey2/`, `data/journey2/`,
  `js/journey2-*`, `css/journey2.css`) goes missing — the required set is derived from the source tree plus every
  literal `img/journey2/…`/`data/journey2/…` path named in the code (`requiredJourneyRuntimeFiles()`), not a hand list. It is scoped to Journey development inputs: an
  unrelated public PDF/ZIP is not rejected for its extension. Extend the pattern list (and its fixtures in
  `tests/journey2-build-guard.test.js`) rather than adding a second copy route. Art masters are excluded the
  same way (`img/biomes src/`, `biome-artwork-source/`, `ribbon-fabric-source/`, `cover-archetypes-source/`);
  a new master folder needs its `EXCLUDE_PATHS` line and a case in `tests/biome-art-assets.test.js` — mind
  folder names with spaces.
- **A print/PDF proof is judged on the exported file**, not the on-screen emulation: the app theme is
  `color-scheme: dark`, so any print view must set `color-scheme: light` (not just a white background) or
  Chromium paints its `#121212` canvas into the page margins.
- **Don't add SEO/discovery output** — `llms.txt`, `sitemap.xml`, a
  project-level `robots.txt`, JSON-LD catalog listings, or server-side
  environment prerendering — without an explicit product decision
  recorded in `docs/product-decisions.md` first.
- **Run the full verification chain after a relevant change**, in order:
  ```bash
  node --test tests/*.test.js
  node scripts/validate-data.js
  node scripts/build.js
  node scripts/version-assets.js
  node scripts/check-asset-versioning.js
  node scripts/check-unlisted-build.js
  node scripts/check-journey2-build.js
  ```
  This is the same sequence `.github/workflows/deploy.yml` runs before
  every deploy — a change that doesn't pass it locally won't deploy either.
- **`dist/` is generated, not tracked.** It's rebuilt fresh by CI on every
  deploy (see `.gitignore`) — don't commit it, and don't hand-edit it as a
  substitute for fixing the source.
