/* ============================================================
   Bacchus's Atlas — tests/ambience-drawer.test.js
   The Ambience drawer's wiring in js/app.js (PD-146), the mirror of the trap drawer. What it looks like is checked in the
   browser (docs/manual-qa.md "Ambience drawer").

     node --test tests/ambience-drawer.test.js
   ============================================================ */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const app = read('js/app.js');
const css = read('css/styles.css');
const i18n = JSON.parse(read('data/i18n.json'));
const from = app.indexOf('function mountAmbience');
const block = app.slice(from, app.indexOf('/* One-time hint at the first card a mouse reader opens'));

test('the ambience is a drawer beside the card: no block at the foot of the card, no jump to it', () => {
  assert.ok(!/class="detail-ambience"|data-ambience hidden/.test(app));
  assert.ok(!/scrollIntoView[^;]*ambience/i.test(block));
  assert.match(app, /const ambienceReady = mountAmbience\(overlay, env\);/);
  assert.match(block, /side-rail side-rail--right/);
});

test('a card with no matching recording builds no tab and no button, and the data is still fetched lazily', () => {
  assert.match(block, /if \(!list\.length\) return false;/);
  assert.ok(!/ambience\.json/.test(read('index.html')), 'never fetched at startup');
});

test('every link opens YouTube in a new tab, with no player and no embed', () => {
  assert.ok(block.includes('noopener'));
  assert.ok(!/<iframe|youtube-nocookie|\/embed\//.test(block));
});

test('the best match and the other matches are all there, the random pick uses the whole list', () => {
  assert.match(block, /list\.slice\(1\)\.map/);
  assert.match(block, /Ambience\.pickRandom\(list, /);
});

test('script and stylesheet switch between the ambience drawer and the ♫ button at the same width', () => {
  const px = Number(/SIDE_DRAWER_WIDE = '\(min-width: (\d+)px\)'/.exec(app)[1]);
  assert.ok(css.includes(`@media (min-width: ${px}px) { .env-jump-btn[data-ambience-jump] { display: none; } }`));
  assert.ok(css.includes(`@media (max-width: ${px - 1}px) { .side-rail { display: none; } }`));
});

test('every label the drawer and its hint ask for exists in both languages', () => {
  const keys = new Set([...block.matchAll(/\bt\('([a-z_]+)'/g)].map(m => m[1]).filter(k => !k.endsWith('_')));
  ['ambience_label', 'ambience_tab', 'ambience_intro', 'ambience_listen', 'ambience_hint', 'ambience_best', 'ambience_others', 'ambience_random', 'ambience_opened', 'ambience_kind_ambience', 'ambience_kind_music', 'ambience_kind_song'].forEach(k => keys.add(k));
  ['en', 'ru'].forEach(lang => keys.forEach(k => assert.ok(i18n[lang][k], `${lang}.${k}`)));
  assert.ok(!('ambience_all' in i18n.en) && !('ambience_all' in i18n.ru), 'the All matches disclosure is gone');
});

test('"60 min · music" never breaks', () => {
  assert.match(block, /class="ambience-item-meta dot-row"/);
  assert.ok(css.includes('.ambience-item-meta > :last-child { white-space: nowrap; }'));
});

test('both drawers close by their tab or their ×, and a tab has no tooltip: its word already says it', () => {
  assert.equal(app.split('wireSideDrawer(overlay, rail, ').length, 4, 'the function and its two callers');
  const wire = app.slice(app.indexOf('function wireSideDrawer'), app.indexOf('function buildTrapDrawer'));
  assert.equal(wire.split('dropTip()').length, 2);
  assert.doesNotMatch(app, /class="side-tab"[^>]*data-tip/);
  assert.match(wire, /tab\.focus\(/);
});

test('the two drawers share one sheet and one hint code, and a drawer left open needs no hint', () => {
  assert.match(app, /function openSideSheet\(overlay, kind, label, parts\)/);
  assert.match(app, /openSideSheet\(overlay, 'ambience'/);
  assert.match(app, /openSideSheet\(overlay, 'trap'/);
  assert.match(app, /!hint\.isOpen\(\) && SafeStorage\.readRawFlag/);
  assert.match(app, /ambienceHintSeen: 'dhcodex_ambience_hint_seen'/);
});

test('it reads as something to listen to: a word on both tabs, a listen button, a play mark on every row, YouTube named up top', () => {
  assert.equal(app.split('class="side-tab-word"').length, 3);
  assert.match(block, /class="ambience-intro"/);
  assert.match(block, /ambience-listen">\$\{ICON_PLAY\}/);
  assert.match(block, /class="ambience-play" aria-hidden="true">\$\{ICON_PLAY\}/);
  ['en', 'ru'].forEach(lang => ['ambience_intro', 'ambience_listen'].forEach(k => assert.match(i18n[lang][k], /YouTube/)));
});

test('an open drawer or sheet leaves room for running countdowns', () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', 'css/styles.css'), 'utf8');
  assert.match(rules, /body:has\(\.countdown-overlay\) \{ --cd-room:/);
  assert.match(rules, /body:has\(\.countdown-overlay\) \.side-rail--right\.is-open \.side-unit \{ height: [^}]*var\(--cd-room\)/);
  assert.match(rules, /body:has\(\.countdown-overlay\) \.side-sheet \{ margin-bottom: var\(--cd-room\)/);
  assert.ok(rules.indexOf('body:has(.countdown-overlay) .side-sheet') > rules.indexOf('\n.side-sheet {'), 'after the sheet\'s own size');
});
