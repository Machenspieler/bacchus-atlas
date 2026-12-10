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
  pick(/const COUNTDOWN_EN_NOT_NAME_RE = .*;/, 'COUNTDOWN_EN_NOT_NAME_RE'),
  pick(/const COUNTDOWN_LIST_RE = .*;/, 'COUNTDOWN_LIST_RE'),
  pick(/function findCountdownMatches\(text\) \{[\s\S]*?\r?\n\}/, 'findCountdownMatches()'),
  pick(/function countdownCaption\(before, keyword, after\) \{[\s\S]*?\r?\n\}/, 'countdownCaption()'),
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

test('a countdown written "(Loop XdY)" reads the highest the dice can show as its value (the start itself is rolled, PD-118)', () => {
  assert.equal(startOf('Countdown (Loop 1d6). Patrol.'), 6);
  assert.equal(startOf('Countdown (Loop 2d6).'), 12);
  assert.equal(startOf('Countdown (Loop d20).'), 20);
  assert.equal(startOf('Отсчёт (Цикл 1d4).'), 4);
});

test('a flat bonus after the die counts toward the maximum: "(Loop 1d6+1)" reads 7 (rolled 2-7, PD-118)', () => {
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
    { text: 'Progress Countdown (6)', aria: 'Progress Countdown (6)', caption: 'Progress Countdown' },
    { text: 'Consequence Countdown (5)', aria: 'Consequence Countdown (5)', caption: 'Consequence Countdown' },
  ]);
  const chase = findCountdownMatches('Chase Countdown (6, 3). If a PC sits upon the Throne.')[0];
  assert.equal(chase.start, 0);
  assert.deepEqual(countdownPairLabels(chase.label, chase.values).map(b => b.text), ['Progress Countdown (6)', 'Consequence Countdown (3)']);
  const ru = findCountdownMatches('Начните Отсчёт Испытания (6, 5). Если.')[0];
  assert.deepEqual(countdownPairLabels(ru.label, ru.values), [
    { text: 'Отсчёт Прогресса (6)', aria: 'Отсчёт Прогресса (6)', caption: 'Отсчёт Прогресса' },
    { text: 'Отсчёт Последствий (5)', aria: 'Отсчёт Последствий (5)', caption: 'Отсчёт Последствий' },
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

const captionOf = text => findCountdownMatches(text).map(m => m.caption);

test('a named countdown carries its own name for the floating tracker, in both languages', () => {
  // English names it in front of the keyword, which the button itself leaves out
  assert.deepEqual(captionOf('Start two dynamic countdowns: a Progress Countdown (12) to represent the work and a Consequence Countdown (10) to represent the risk.'),
    ['Progress Countdown', 'Consequence Countdown']);
  assert.deepEqual(captionOf('Activate a Dynamic Progress Countdown (8).'), ['Dynamic Progress Countdown']);
  assert.deepEqual(captionOf('Progress Countdown (10). Then more.'), ['Progress Countdown']);
  // Russian names it behind the keyword, often declined: the caption is nominative and capitalised
  assert.deepEqual(captionOf('Определите цель и запустите два отсчёта: Отсчёт Прогресса (12), отражающий продвижение, и Отсчёт Последствий (10).'),
    ['Отсчёт Прогресса', 'Отсчёт Последствий']);
  assert.deepEqual(captionOf('Справьтесь с Отсчётом Прогресса (10).'), ['Отсчёт Прогресса']);
  assert.deepEqual(captionOf('Завершите Отсчёт прогресса (6).'), ['Отсчёт Прогресса']);
  assert.deepEqual(captionOf('Запустите Отсчёт Погони Верхом (6).'), ['Отсчёт Погони Верхом']);
  assert.deepEqual(captionOf('Отсчёт Пожара (Цикл 4).'), ['Отсчёт Пожара']);
});

test('a bare or non-name countdown gets no caption, so its tracker looks as before', () => {
  for (const s of [
    'Start a Countdown (6).', 'Countdown (Loop 1d6).', 'The Countdown (4).', 'Начните Отсчёт (6).',
    'When the Countdown reaches 5, the Party must make a Group Roll (4).',
    'Use a Countdown die set to 3 (Loop 3).',
    'Используйте кубик Отсчёта d4, выставленную на 3 (Цикл 3).',
  ]) assert.ok(captionOf(s).every(c => c === ''), s);
});

const spans = text => findCountdownMatches(text).map(m => [text.slice(m.start, m.end), m.value, m.caption]);

test('several named countdowns in one sentence are one button each, named by their item', () => {
  assert.deepEqual(spans('When the PCs push their agenda, start two countdowns: Yes (2d3) and No (2d3). Then.'),
    [['Yes (2d3)', 6, 'Yes'], ['No (2d3)', 6, 'No']]);
  assert.deepEqual(spans('Когда персонажи продвигают свою повестку, начните два отсчёта: «Да» (2d3) и «Нет» (2d3).'),
    [['«Да» (2d3)', 6, 'Да'], ['«Нет» (2d3)', 6, 'Нет']]);
  assert.deepEqual(spans('When the scene begins start three Dynamic Countdowns, Defenders (4), Populace (4), and Infrastructure (4). Each tick.'),
    [['Defenders (4)', 4, 'Defenders'], ['Populace (4)', 4, 'Populace'], ['Infrastructure (4)', 4, 'Infrastructure']]);
  assert.deepEqual(spans('Когда сцена начинается, начните три Динамических Отсчёта: Защитники (4), Население (4) и Инфраструктура (4).'),
    [['Защитники (4)', 4, 'Защитники'], ['Население (4)', 4, 'Население'], ['Инфраструктура (4)', 4, 'Инфраструктура']]);
  assert.deepEqual(spans('Start two countdowns: Distance (3) and Time (3). If Distance reaches zero.'),
    [['Distance (3)', 3, 'Distance'], ['Time (3)', 3, 'Time']]);
  // the spans never overlap, so no item after the first is left as text or a dice roll
  const ms = findCountdownMatches('Начните два отсчёта: Расстояние (3) и Время (3).');
  assert.ok(ms[0].end <= ms[1].start);
});

test('a sentence that is not such a list keeps the old reading', () => {
  assert.deepEqual(spans('Activate a Progress Countdown (6) and a Consequence Countdown (4).'),
    [['Countdown (6)', 6, 'Progress Countdown'], ['Countdown (4)', 4, 'Consequence Countdown']]);
  assert.deepEqual(spans('Use a Countdown die set to 3 (Loop 3).'), [['Countdown die set to 3 (Loop 3)', 3, '']]);
});

const rollCountdownStart = new Function(pick(/function rollCountdownStart\(dice\) \{[\s\S]*?\r?\n\}/, 'rollCountdownStart()') + '\nreturn rollCountdownStart;')();

test('a dice-sized countdown carries its notation: its start is rolled, Loop or not (PD-118)', () => {
  const dice = text => findCountdownMatches(text).map(m => m.dice);
  assert.deepEqual(dice('start two countdowns: Yes (2d3) and No (2d3).'), ['2d3', '2d3']);
  assert.deepEqual(dice('Countdown (Loop 1d6+1).'), ['1d6+1']);
  assert.deepEqual(dice('Отсчёт Последствий (Цикл d20).'), ['1d20']);
  // a printed size is not rolled
  assert.deepEqual(dice('Countdown (6). Countdown (Loop 4). Countdown (6 – Decreasing Loop). Challenge Countdown (6, 5).'), [null, null, null, null]);
});

test('the rolled start stays within what the dice can show', () => {
  for (const [notation, lo, hi] of [['2d3', 2, 6], ['1d6+1', 2, 7], ['1d20', 1, 20], ['4d4', 4, 16]]) {
    const seen = new Set();
    for (let i = 0; i < 2000; i++) {
      const v = rollCountdownStart(notation);
      assert.ok(Number.isInteger(v) && v >= lo && v <= hi, `${notation} -> ${v}`);
      seen.add(v);
    }
    assert.equal(seen.size, hi - lo + 1, `${notation} reaches every value`);
  }
});
