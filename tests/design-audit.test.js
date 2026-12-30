'use strict';
/* Second design audit (2026-12-30): defects that no other test would notice coming back. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const app = read('js/app.js');
const css = read('css/styles.css');
const i18n = JSON.parse(read('data/i18n.json'));

test('a tooltip opens on keyboard focus only, and using its trigger closes it', () => {
  const focus = app.slice(app.indexOf("document.addEventListener('focusin'"));
  assert.match(focus.slice(0, 500), /matches\(':focus-visible'\)/);
  assert.match(app, /addEventListener\('pointerdown', dropTip, true\)/);
});

test('a filtered catalogue status is no longer than the unfiltered one, so the first filter does not wrap the row', () => {
  for (const lang of ['en', 'ru']) {
    const s = i18n[lang];
    const plain = s.count_showing.replace('{n}', '507').replace('{total}', '507');
    const filtered = s.count_filtered.replace('{n}', '191').replace('{total}', '507') + s.clear_filters_short;
    assert.ok(filtered.length <= plain.length, `${lang}: "${filtered}" vs "${plain}"`);
  }
  assert.match(app, /id="clear-filters-btn" aria-label="\$\{t\('clear_filters'\)\}"/, 'the short button keeps its full name');
});

test('the keyboard keeps its place when the header language or a tier rebuilds the page', () => {
  assert.match(app, /querySelector\(`#f-tiers \[data-tier="\$\{tier\}"\]`\)\?\.focus/);
  assert.match(app, /querySelector\(`\.site-header \[data-lang="\$\{lang\}"\]`\)\?\.focus/);
});

test('Prep section headers stick only inside their own scroll area', () => {
  assert.match(css, /@media \(max-width: 1199px\) \{ \.prep-central-head \{ position: static; \} \}/);
});
