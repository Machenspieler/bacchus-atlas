'use strict';
/* findCountdownMatches() lives in js/app.js (no module export), so the test cuts the three
   countdown constants and the function out of the source and evaluates just those. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
const pick = (re, what) => { const m = src.match(re); assert.ok(m, what + ' not found in js/app.js'); return m[0]; };
const findCountdownMatches = new Function([
  pick(/const COUNTDOWN_KEYWORD_RE = .*;/, 'COUNTDOWN_KEYWORD_RE'),
  pick(/const COUNTDOWN_PAREN_RE = .*;/, 'COUNTDOWN_PAREN_RE'),
  pick(/const COUNTDOWN_ROLL_WORD_RE = .*;/, 'COUNTDOWN_ROLL_WORD_RE'),
  pick(/function findCountdownMatches\(text\) \{[\s\S]*?\r?\n\}/, 'findCountdownMatches()'),
  pick(/function countdownPairLabels\(label, values\) \{[\s\S]*?\r?\n\}/, 'countdownPairLabels()'),
  'globalThis.__countdownPairLabels = countdownPairLabels;',
  'return findCountdownMatches;',
].join('\n'))();

const startOf = text => { const r = findCountdownMatches(text); return r.length === 1 ? r[0].value : r.map(x => x.value); };

test('a pair "(6, 5)" is one match carrying both sizes, so the card draws two buttons', () => {
  const [m] = findCountdownMatches('Begin a Challenge Countdown (6, 5). If the PCs finish first, it is fixed.');
  assert.deepEqual(m.values, [6, 5]);
  assert.equal(m.value, 6);
  // A pair takes the English qualifier in front of the keyword into its label (BUG-CAT-470).
  assert.equal(m.label, 'Challenge Countdown (6, 5)');
  assert.equal(m.start, 'Begin a '.length);
  assert.deepEqual(findCountdownMatches('Начните Отсчёт Испытания (6, 5).')[0].values, [6, 5]);
  assert.equal(findCountdownMatches('Countdown (6)')[0].values, null);
  // a roll word between keyword and parens still disqualifies it
  assert.deepEqual(findCountdownMatches('Stop the countdown with a Finesse Roll (11, 12).'), []);
});

test('a countdown written "(Loop XdY)" starts at the highest the dice can show', () => {
  assert.equal(startOf('Countdown (Loop 1d6). Patrol.'), 6);
  assert.equal(startOf('Countdown (Loop 2d6).'), 12);
  assert.equal(startOf('Countdown (Loop d20).'), 20);
  assert.equal(startOf('Отсчёт (Цикл 1d4).'), 4);
});

test('a flat bonus after the die is part of the starting value: "(Loop 1d6+1)" starts at 7', () => {
  assert.equal(startOf('Countdown (Loop 1d6+1). This dungeon is populated by roving foes.'), 7);
  assert.equal(startOf('Отсчёт (Цикл 1d6+1). Это подземелье населено патрулями.'), 7);
  assert.equal(startOf('Countdown (Loop 2d4 + 2).'), 10);
});

test('the whole "Countdown (Loop 1d6+1)" span is the button, so no dice button is left behind', () => {
  const [m] = findCountdownMatches('Countdown (Loop 1d6+1). Then more text.');
  assert.equal(m.label, 'Countdown (Loop 1d6+1)');
  assert.equal(m.end, 'Countdown (Loop 1d6+1)'.length);
});

test('plain and looped integers still read as before', () => {
  assert.equal(startOf('Countdown (6)'), 6);
  assert.equal(startOf('Countdown (Loop 4)'), 4);
  assert.equal(startOf('Отсчёт (Цикл 8)'), 8);
});

test('a bonus is only read after a die: "(4+1)" is not a countdown', () => {
  assert.deepEqual(findCountdownMatches('Countdown (4+1)'), []);
});

test('a difficulty in parentheses after a roll word is still not a countdown', () => {
  assert.deepEqual(findCountdownMatches('stop the countdown with a successful Finesse Roll (20)'), []);
});

test('every "Loop"/"Цикл" countdown in data/environments.json is read as one countdown', () => {
  const data = fs.readFileSync(path.join(__dirname, '../data/environments.json'), 'utf8');
  const re = /(?:Countdown|Отсчёт)\s*\((?:Loop|Цикл)\s[^)]*\)/g;
  const found = data.match(re) || [];
  assert.ok(found.length >= 10, 'expected the data to contain several looped countdowns');
  for (const s of found) assert.equal(findCountdownMatches(s).length, 1, s);
});

test('a trailing "– Decreasing Loop" / "– Убывающий Цикл" qualifier is part of the countdown button', () => {
  const en = 'set an Expedition Countdown (6 – Decreasing Loop) that advances each time';
  const [m] = findCountdownMatches(en);
  assert.equal(m.value, 6);
  assert.equal(m.label, 'Countdown (6 – Decreasing Loop)');
  assert.equal(startOf('установить Отсчёт Экспедиции (6 – Убывающий Цикл), который'), 6);
  assert.equal(startOf('Countdown (3 – Decreasing Loop). When it triggers'), 3);
});

const countdownPairLabels = globalThis.__countdownPairLabels;

test('a Challenge / Chase pair names both buttons by role in BOTH languages (BUG-CAT-470)', () => {
  const en = findCountdownMatches('To stem the tide of water, begin a Challenge Countdown (6, 5). If the PCs finish first.')[0];
  assert.deepEqual(countdownPairLabels(en.label, en.values), [
    { text: 'Progress Countdown (6)', aria: 'Progress Countdown (6)' },
    { text: 'Consequence Countdown (5)', aria: 'Consequence Countdown (5)' },
  ]);
  const chase = findCountdownMatches('Chase Countdown (6, 3). If a PC sits upon the Throne.')[0];
  assert.equal(chase.start, 0);
  assert.deepEqual(countdownPairLabels(chase.label, chase.values).map(b => b.text), ['Progress Countdown (6)', 'Consequence Countdown (3)']);
  const ru = findCountdownMatches('Начните Отсчёт Испытания (6, 5). Если.')[0];
  assert.deepEqual(countdownPairLabels(ru.label, ru.values), [
    { text: 'Отсчёт Прогресса (6)', aria: 'Отсчёт Прогресса (6)' },
    { text: 'Отсчёт Последствий (5)', aria: 'Отсчёт Последствий (5)' },
  ]);
  const ruChase = findCountdownMatches('Отсчёт Погони (6, 6).')[0];
  assert.deepEqual(countdownPairLabels(ruChase.label, ruChase.values).map(b => b.text), ['Отсчёт Прогресса (6)', 'Отсчёт Последствий (6)']);
});

test('other multi-size lists keep the keyword on the first button only', () => {
  const m = findCountdownMatches('Start a Countdown (4, 3, 2).')[0];
  assert.equal(m.label, 'Countdown (4, 3, 2)');
  assert.deepEqual(countdownPairLabels(m.label, m.values), [
    { text: 'Countdown (4)', aria: 'Countdown (4)' },
    { text: '(3)', aria: 'Countdown (3)' },
    { text: '(2)', aria: 'Countdown (2)' },
  ]);
  // a single size never takes the qualifier: "Chase " stays prose before "Countdown (6)"
  assert.equal(findCountdownMatches('A Chase Countdown (6).')[0].label, 'Countdown (6)');
});
