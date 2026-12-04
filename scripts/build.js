#!/usr/bin/env node
/* ============================================================
   Bacchus's Atlas — build.js
   Runs in CI (see .github/workflows/deploy.yml). Produces dist/ as a
   plain copy of the runtime files — index.html, css/, js/, data/, img/,
   sound/, favicons, .nojekyll. It does not read data/environments.json,
   does not generate HTML, and does not touch index.html in any way.

   Only the top-level entries in RUNTIME_ROOT_ENTRIES (plus the favicon
   files matched by RUNTIME_ROOT_FILE_PATTERNS) are copied: docs/, tests/,
   scripts/, the root *.md files, package*.json, .gitignore and anything
   else at the repository root never reach the published site. A new
   top-level runtime file needs its name added here (tests/build.test.js
   fails until every tracked top-level entry is classified).

   The site is deployed public-but-unlisted (see the "Unlisted public
   deployment" section in README.md): index.html ships a static noindex
   tag and the catalog renders entirely client-side, so there is nothing
   left for a build step to bake in. scripts/check-unlisted-build.js
   verifies dist/ actually holds to that.

   Usage: node scripts/build.js [--out <dir>]   (default: <repo>/dist)
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEFAULT_OUT = path.join(ROOT, 'dist');

/* The runtime set: the only top-level entries the published site is made of. */
const RUNTIME_ROOT_ENTRIES = new Set(['index.html', 'css', 'js', 'data', 'img', 'sound', '.nojekyll']);
const RUNTIME_ROOT_FILE_PATTERNS = [/^favicon[\w.-]*\.(ico|png|svg)$/i, /^apple-touch-icon[\w.-]*\.png$/i];

/* Names excluded at any depth, whatever their file type (a symlinked node_modules is still node_modules):
 * dev tooling, CI/editor config, build output, OS metadata and the crawler-discovery files removed from
 * production (see README.md). */
const EXCLUDE_DIRS = new Set(['.git', '.github', '.claude', 'scripts', 'dist', 'node_modules', 'qa-audit']);
const EXCLUDE_FILES = new Set(['llms.txt', 'sitemap.xml', 'robots.txt', '.DS_Store', 'Thumbs.db', 'desktop.ini']);

/* Development-only Journey 2 material (source/reference PDFs, the handoff ZIP, mockups, review and
 * implementation evidence packages) and art masters. Matched on the path relative to the repo root,
 * with forward slashes. Runtime resources (img/journey2/, data/journey2/, js/, css/) never match. */
const EXCLUDE_PATHS = [
  /^docs\/journey2-[^/]*(\/|$)/,   // docs/journey2-handoff/, -implementation/, -review-*/, journey2-handoff*.zip, ...
  /^journey2-[^/]*(\/|$)/,         // repo-root staging folders/files for a Journey 2 package (never img/journey2 or data/journey2)
  /(^|\/)journey2[^/]*\.zip$/i,    // a stray Journey 2 package ZIP anywhere (e.g. journey2-stage0-followup.zip at the root)
  /(^|\/)stage-\d+[a-z]?\.zip$/i,  // review packages named by stage (stage-0.zip, stage-0a.zip, stage-1.zip, ...)
  /^img\/biome-artwork-source(\/|$)/, // 1672x941 PNG masters of the Journey header artwork (~33 MB); the site serves only img/journey2/headers/*.webp
  /^img\/biomes src(\/|$)/,       // 1024x1536 PNG masters of the biome strips (~33 MB); the site serves only img/biomes/*.avif|webp
  /^img\/ribbon-fabric-source(\/|$)/, // 2 MB photographic master of the fabric ribbon; the site serves only the img/ui/ribbon-fabric/*.webp layers
  /^img\/cover-archetypes-source(\/|$)/, // ~3 MB PNG masters of the thematic archetype illustrations (sources of img/list-covers/ via scripts/generate-list-covers.js; never served as-is)
  /^img\/darkheart-art-source(\/|$)/, // ~12 MB PNG masters of the Darkheart outcome banners and ancestry portraits (sources of img/darkheart-art/ via scripts/generate-darkheart-art.js; never served as-is)
  /^img\/soundboard-icons-source(\/|$)/, // approved AI-generated icon sheets the nine soundboard icons were traced from (js/soundboard-icons.js); never served
];
/* Host-independent: both separator conventions are folded to '/' before matching, so a Windows-style
 * path gives the same answer on Linux (where path.sep is '/' and a backslash is an ordinary character). */
function normalizeRelPath(relPath) {
  return String(relPath).replace(/\\/g, '/');
}
function isExcluded(relPath) {
  const p = normalizeRelPath(relPath);
  return EXCLUDE_PATHS.some(re => re.test(p));
}
/* Is this top-level name part of the published runtime set? Pure. */
function isRuntimeRootEntry(name) {
  return RUNTIME_ROOT_ENTRIES.has(name) || RUNTIME_ROOT_FILE_PATTERNS.some(re => re.test(name));
}
/* Is a repo-relative path (any separator) published? Pure — the same rules copyTree applies. */
function isPublished(relPath) {
  const parts = normalizeRelPath(relPath).split('/').filter(Boolean);
  if (!parts.length || !isRuntimeRootEntry(parts[0])) return false;
  if (parts.some(p => EXCLUDE_DIRS.has(p) || EXCLUDE_FILES.has(p))) return false;
  return !isExcluded(parts.join('/'));
}

/* Copies src into dest. `root` is the repository root the exclusion paths are relative to; only at the
 * root itself is the runtime allow-list applied. Name exclusions run before any file-type test, so an
 * excluded symlink is skipped without being touched; any other symlink is followed (a directory is
 * copied as a directory) and a dangling one fails with a clear message. */
function copyTree(src, dest, root = ROOT, seen = new Set()) {
  const real = fs.realpathSync(src);
  if (seen.has(real)) throw new Error(`build.js: symlink cycle at ${src}`);
  seen.add(real);
  fs.mkdirSync(dest, { recursive: true });
  const atRoot = path.resolve(src) === path.resolve(root);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.has(entry.name) || EXCLUDE_FILES.has(entry.name)) continue;
    if (atRoot && !isRuntimeRootEntry(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    if (isExcluded(path.relative(root, srcPath))) continue;
    const destPath = path.join(dest, entry.name);
    let isDir = entry.isDirectory();
    if (entry.isSymbolicLink()) {
      let st;
      try { st = fs.statSync(srcPath); } catch (err) { throw new Error(`build.js: dangling symlink ${path.relative(root, srcPath)} (${err.code})`); }
      isDir = st.isDirectory();
    }
    if (isDir) copyTree(srcPath, destPath, root, seen);
    else fs.copyFileSync(srcPath, destPath);
  }
  seen.delete(real);
}

/* Resolves --out (default dist/) and refuses an output directory that would delete the sources. */
function resolveOutDir(argv, root = ROOT) {
  const i = argv.indexOf('--out');
  if (i === -1) return path.join(root, 'dist');
  if (!argv[i + 1]) throw new Error('build.js: --out needs a directory');
  const out = path.resolve(argv[i + 1]);
  const up = path.relative(out, path.resolve(root));     // '' or no '..': out is the repo or one of its parents
  const down = path.relative(path.resolve(root), out);   // inside the repo, only dist/ (build output) may be wiped
  const inside = down !== '' && !down.startsWith('..') && !path.isAbsolute(down);
  if (up === '' || (!up.startsWith('..') && !path.isAbsolute(up)) || (inside && normalizeRelPath(down).split('/')[0] !== 'dist')) {
    throw new Error(`build.js: refusing to build into ${out} (it would delete sources)`);
  }
  return out;
}

function build(out = DEFAULT_OUT, root = ROOT) {
  fs.rmSync(out, { recursive: true, force: true });
  copyTree(root, out, root);
  return out;
}

if (require.main === module) {
  const out = build(resolveOutDir(process.argv.slice(2)));
  console.log(`Built ${path.relative(process.cwd(), out) || out}/ (copy-only, no prerendering)`);
}

module.exports = {
  isExcluded, isPublished, isRuntimeRootEntry, normalizeRelPath, copyTree, build, resolveOutDir,
  EXCLUDE_PATHS, EXCLUDE_DIRS, EXCLUDE_FILES, RUNTIME_ROOT_ENTRIES,
};
