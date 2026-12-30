'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Expedition = require('../js/darkheart-expedition.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = read('js/app.js');

test('recording titles carry no shouting, running time or game-system tail', () => {
  const data = JSON.parse(read('data/ambience.json'));
  const titles = [...Object.values(data.tracks), ...Object.values(data.adversaries)].map(x => x.title).filter(Boolean);
  const noisy = titles.filter(t => (t === t.toUpperCase() && /[A-Z]{4}/.test(t)) || /D&D|TTRPG|\bRPG\b|\b\d+\s*(hours?|min)\b|\||#/i.test(t));
  assert.deepStrictEqual(noisy, []);
});

test('the Forest Difficulty of a staged hex is the campaign one once arrived', () => {
  assert.deepStrictEqual(Expedition.sceneFd({ phase: 'arrived', fd: 17 }), { fd: 17, pending: false });
});

test('a card opened over the Darkheart page reads at its tier and Forest Difficulty', () => {
  assert.match(app, /state\.route\.name === 'darkheart'\s*\?\s*\{ tier: DarkheartExpedition\.envReadTier\(state\.darkheart\), fd: DarkheartExpedition\.sceneFd\(state\.darkheart\)\.fd \}/);
});

test('the drawer sheet has a history entry of its own and takes it with it', () => {
  const body = app.match(/function openSideSheet\([\s\S]*?\n\}/)[0];
  assert.match(body, /history\.pushState\(Object\.assign\(\{\}, history\.state, \{ sideSheet: kind \}\), ''\)/);
  assert.match(body, /addEventListener\('popstate', onPopState\)/);
  assert.match(body, /removeEventListener\('popstate', onPopState\)/);
  assert.match(body, /history\.state\?\.sideSheet === kind\) history\.back\(\)/);
});

test('a search of spaces alone is not an active filter, and a skipped transition is not an error', () => {
  assert.match(app, /return f\.search\.trim\(\) \|\| f\.tiers\.size/);
  assert.strictEqual(app.match(/transition\.ready\.catch\(/g).length, app.match(/document\.startViewTransition\(\(/g).length);
});

test('a roll result is placed by its real size and opens above the die when there is no room below', () => {
  const body = app.match(/function showDiceResultPop\([\s\S]*?\n\}/)[0];
  assert.match(body, /pop\.offsetHeight/);
  assert.match(body, /pop\.offsetWidth/);
  assert.ok(body.indexOf('appendChild(pop)') < body.indexOf('pop.offsetHeight'), 'measured once it is in the page');
  assert.match(body, /rect\.top - pop\.offsetHeight/);
});

test('the last word of an encounter link and its icon never part, so no "," or ")" is stranded on the next line', () => {
  assert.match(app, /<span class="ext-tail">\$\{escapeHtml\(last\)\}\$\{extIconHtml\(\)\}<\/span>/);
  assert.match(read('css/styles.css'), /\.ext-tail \{ white-space: nowrap; \}/);
});
