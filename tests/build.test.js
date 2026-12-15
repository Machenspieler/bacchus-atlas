'use strict';
/* scripts/build.js: the runtime-only copy (BUG-BLD-551), symlinked excluded directories (BUG-BLD-553),
 * OS metadata (BUG-SEC-557) and the --out directory (BUG-BLD-552). Run: node --test tests/build.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const B = require('../scripts/build.js');
// Creating symlinks needs a privilege on Windows (EPERM); those two tests are skipped there.
const CAN_SYMLINK = (() => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-symprobe-'));
  try { fs.symlinkSync(d, path.join(d, 'l'), 'dir'); return true; } catch (e) { return false; }
  finally { fs.rmSync(d, { recursive: true, force: true }); }
})();

const ROOT = path.join(__dirname, '..');
const tmp = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
function write(root, files) {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
}
function listAll(dir) {
  const out = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : out.push(B.normalizeRelPath(path.relative(dir, p))); } })(dir);
  return out.sort();
}

/* Top-level tracked entries that are deliberately not part of the site. A new top-level entry must be
 * listed either here or in build.js's runtime set, so nothing ships (or goes missing) by accident. */
const NON_RUNTIME_ROOT = new Set(['.claude', '.github', '.gitignore', 'CLAUDE.md', 'README.md', 'design.md', 'docs', 'tests', 'scripts', 'package.json', 'package-lock.json']);

test('every tracked top-level entry is classified as runtime or non-runtime', () => {
  let tracked;
  try { tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }); } catch { return; } // not a git checkout
  const top = [...new Set(tracked.split('\n').filter(Boolean).map(f => f.split('/')[0]))];
  for (const name of top) {
    assert.ok(B.isRuntimeRootEntry(name) !== NON_RUNTIME_ROOT.has(name), `${name}: classify it in scripts/build.js (runtime) or NON_RUNTIME_ROOT here`);
  }
});

// Two legacy files are still tracked: untracking them in a commit would delete them from disk in every checkout that
// updates to it, and the owner has local changes to one of them. They are not published (build.js skips .DS_Store).
// Remove an entry here once that file has been untracked (git rm --cached); no new one may be added.
const LEGACY_TRACKED_DS_STORE = new Set(['docs/.DS_Store', 'docs/research/.DS_Store']);

test('no new Finder metadata is tracked, and .gitignore keeps it out (BUG-SEC-557)', () => {
  let tracked;
  try { tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }); } catch { return; }
  assert.deepEqual(tracked.split('\n').filter(f => path.basename(f) === '.DS_Store' && !LEGACY_TRACKED_DS_STORE.has(f)), []);
  assert.match(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^\.DS_Store$/m);
});

test('the runtime set is published; documentation, tests, tooling and OS metadata are not', () => {
  for (const p of ['index.html', 'css/styles.css', 'js/app.js', 'data/environments.json', 'img/og-card.jpg', 'sound/x.mp3', '.nojekyll',
    'favicon.ico', 'favicon-16x16.png', 'favicon-512.png', 'apple-touch-icon.png', 'img/journey2/dice/d6-1.png']) {
    assert.equal(B.isPublished(p), true, p);
  }
  for (const p of ['CLAUDE.md', 'README.md', 'design.md', 'docs/architecture.md', 'docs/research/x.png', 'tests/build.test.js',
    'package.json', 'package-lock.json', '.gitignore', 'scripts/build.js', 'lab/artwork-v3/index.html', 'tmp/out.json',
    '.DS_Store', 'img/.DS_Store', 'docs\\.DS_Store', 'js/node_modules/x.js', 'img/cover-archetypes-source/a.png']) {
    assert.equal(B.isPublished(p), false, p);
  }
});

test('no runtime file references docs/, tests/ or a Markdown file outside a comment', () => {
  // The precondition for excluding them: nothing the browser loads points at them.
  const files = ['index.html', ...fs.readdirSync(path.join(ROOT, 'js')).map(f => 'js/' + f), ...fs.readdirSync(path.join(ROOT, 'css')).map(f => 'css/' + f)];
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
    assert.doesNotMatch(text, /['"`(=]\s*(\.\/)?(docs|tests)\/|[\w-]+\.md['"`)]/, f);
  }
});

test('copyTree copies the runtime set only, skips .DS_Store everywhere, and skips a symlinked node_modules', { skip: !CAN_SYMLINK && 'symlinks not permitted' }, () => {
  const root = tmp('atlas-src-'); const out = tmp('atlas-out-'); const elsewhere = tmp('atlas-nm-');
  try {
    write(root, {
      'index.html': '<html></html>', '.nojekyll': '', 'favicon.ico': 'i', 'css/a.css': 'a', 'js/a.js': 'a', 'img/a.png': 'p',
      '.DS_Store': 'x', 'img/.DS_Store': 'x', 'README.md': 'r', 'CLAUDE.md': 'c', 'docs/a.md': 'd', 'docs/.DS_Store': 'x',
      'tests/a.test.js': 't', 'package.json': '{}', '.gitignore': 'dist/', 'stray.txt': 's',
    });
    write(elsewhere, { 'pkg/index.js': 'x' });
    fs.symlinkSync(elsewhere, path.join(root, 'node_modules'), 'dir');
    fs.symlinkSync(elsewhere, path.join(root, 'js', 'node_modules'), 'dir');
    B.copyTree(root, out, root);
    assert.deepEqual(listAll(out), ['.nojekyll', 'css/a.css', 'favicon.ico', 'img/a.png', 'index.html', 'js/a.js']);
  } finally { for (const d of [root, out, elsewhere]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('copyTree follows a symlinked runtime directory and names a dangling symlink', { skip: !CAN_SYMLINK && 'symlinks not permitted' }, () => {
  const root = tmp('atlas-src-'); const out = tmp('atlas-out-'); const out2 = tmp('atlas-out2-'); const shared = tmp('atlas-shared-');
  try {
    write(root, { 'index.html': 'x', 'img/a.png': 'p' });
    write(shared, { 'b.mp3': 'm' });
    fs.symlinkSync(shared, path.join(root, 'sound'), 'dir');
    B.copyTree(root, out, root);
    assert.equal(fs.readFileSync(path.join(out, 'sound', 'b.mp3'), 'utf8'), 'm');
    fs.symlinkSync(path.join(root, 'nowhere'), path.join(root, 'img', 'gone.png'));
    assert.throws(() => B.copyTree(root, out2, root), /dangling symlink img\/gone\.png/);
  } finally { for (const d of [root, out, out2, shared]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('--out builds elsewhere and leaves the working tree dist/ alone; it refuses to wipe the sources', () => {
  assert.equal(B.resolveOutDir([], ROOT), path.join(ROOT, 'dist'));
  for (const bad of ['.', '..', 'js', 'data']) assert.throws(() => B.resolveOutDir(['--out', path.resolve(ROOT, bad)], ROOT), /refusing/, bad);
  assert.throws(() => B.resolveOutDir(['--out'], ROOT), /needs a directory/);
  const sentinel = path.join(ROOT, 'dist', 'build-test-sentinel.txt');
  const hadDist = fs.existsSync(path.join(ROOT, 'dist'));
  const out = tmp('atlas-build-');
  try {
    if (hadDist) fs.writeFileSync(sentinel, 'keep');
    execFileSync(process.execPath, ['scripts/build.js', '--out', out], { cwd: ROOT, stdio: 'pipe' });
    assert.ok(fs.existsSync(path.join(out, 'index.html')));
    assert.ok(fs.existsSync(path.join(out, '.nojekyll')));
    for (const p of ['CLAUDE.md', 'README.md', 'design.md', 'docs', 'tests', 'package.json', '.gitignore', 'scripts']) assert.equal(fs.existsSync(path.join(out, p)), false, p);
    if (hadDist) assert.equal(fs.readFileSync(sentinel, 'utf8'), 'keep');
    assert.equal(fs.existsSync(path.join(ROOT, 'dist')), hadDist, 'dist/ is neither created nor removed');
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
    fs.rmSync(sentinel, { force: true });
  }
});
