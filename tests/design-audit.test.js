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

test('running countdowns stay inside the window at every shape of screen (PD-147)', () => {
  const stack = css.slice(css.indexOf('\n.countdown-stack {'), css.indexOf('\n.countdown-overlay {'));
  assert.match(stack, /flex-wrap: wrap-reverse/);
  assert.match(stack, /max-height: calc\(100dvh - var\(--s-5\) - 100px/);
  assert.match(stack, /pointer-events: none/, 'the empty box around the trackers takes no clicks');
  assert.match(stack, /@media \(max-height: 480px\) \{[^@]*row-reverse nowrap; overflow-x: auto/);
  assert.match(stack, /:has\(\.countdown-overlay:nth-child\(3\)\) \{\s*display: grid/);
});

test('a confirmation stays a small card on a phone (PD-147)', () => {
  assert.match(css, /\.modal\[role="alertdialog"\] \{\s*max-width: 400px; margin: auto; min-height: 0;/);
});

test('Escape folds a drawer opened on this card before it closes the card (PD-147)', () => {
  const lf = app.replace(/\r\n/g, "\n");
  const key = lf.slice(lf.indexOf("function onKeyDown(e) {\n    if (overlayStack[overlayStack.length - 1]"));
  const order = ['_dismiss)', '_dismissSideDrawer?.()', 'closeFn();'].map(s => key.indexOf(s));
  assert.ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), 'countdown, drawer, card');
});

test('the catalogue has one visible counter (PD-147)', () => {
  assert.match(app, /<p class="sr-only" role="status" aria-live="polite">\$\{escapeHtml\(statusText\)\}/);
  for (const lang of ['en', 'ru']) assert.doesNotMatch(i18n[lang].count_showing, /\{total\}/);
});

test('the Expedition card really stands last in one column, so Tab follows the eye (PD-147)', () => {
  const dh = fs.readFileSync(path.join(__dirname, '..', 'js/darkheart-view.js'), 'utf8');
  assert.match(dh, /function syncCampaignPlace\(\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'css/darkheart.css'), 'utf8'), /display: contents|\border: \d/);
});

test('the danger flag never moves the Forest Difficulty stepper, at any width (PD-147)', () => {
  const dh = fs.readFileSync(path.join(__dirname, '..', 'css/darkheart.css'), 'utf8');
  assert.match(dh, /^\.dh-hero-counters \.dh-counter-flag \{ position: absolute; bottom: 100%/m, 'not inside a media query');
});

test('Prep filters are 44px targets under a finger (PD-147)', () => {
  assert.match(css, /\(pointer: coarse\) \{\s*\.item-toolbar \.btn, \.item-toolbar \.prep-search input \{ height: var\(--h-tap\); \}/);
  assert.match(css, /\.prep-col button\.rank-icon-sm > span::after \{[^}]*height: var\(--h-tap\)/);
});

test('GM Guidance never uses a feature name as a place (PD-147)', () => {
  const { BANK } = require('../js/darkheart-guidance.js');
  const lines = [];
  (function walk(o) { if (!o || typeof o !== 'object') return; if (typeof o.en === 'string') lines.push(o); Object.values(o).forEach(walk); })(BANK);
  const named = lines.filter(l => l.en.includes('{feat}'));
  assert.ok(named.length > 70);
  for (const l of named) {
    assert.ok(l.ru.includes('{feat}'), l.en);
    assert.doesNotMatch(l.ru, /(?<![а-яё])(у|к|от|за|вдоль|вокруг|перед|на|в|с|со стороны) «\{feat\}»/i, l.ru);
    assert.doesNotMatch(l.en, /\b(near|at|around|by|along|beside|from|to|toward|of|past|reach|reaches|reaching|passing) \{feat\}/, l.en);
  }
});
