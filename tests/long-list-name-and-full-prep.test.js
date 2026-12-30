'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('a list name with no spaces wraps instead of widening the list page', () => {
  const rule = read('css/styles.css').match(/\n\.list-context-title \{[^}]*\}/)[0];
  assert.match(rule, /min-width:\s*0/);
  assert.match(rule, /overflow-wrap:\s*anywhere/);
});

test('a tap on an unavailable Prep button says why, once, and changes nothing', () => {
  const body = read('js/app.js').match(/function handleEnvPrepToggleClick\(btn\) \{[\s\S]*?\n\}/)[0];
  const texts = [], toggled = [];
  const run = new Function('envPrepFullText', 'activePrep', 'showToast', 'document', 'toggleEnvironmentInActivePrep',
    `${body}; return handleEnvPrepToggleClick;`)(
    () => 'full', () => ({}), (message, kind) => texts.push([message, kind]),
    { querySelectorAll: () => texts.map(([message]) => ({ textContent: message })) },
    id => toggled.push(id));
  const button = { getAttribute: () => 'true', dataset: { envPrepToggle: 'x' } };
  run(button);
  run(button);
  assert.deepStrictEqual(texts, [['full', 'error']]);
  assert.deepStrictEqual(toggled, []);
});

test('a long list name is stopped at the current ribbon', () => {
  const flow = read('js/ribbon-flow.js');
  assert.match(flow, /'\.list-context-title, \.search-field/);
  assert.match(flow, /contains\('list-context-title'\)[\s\S]{0,120}el\.style\.maxWidth/);
});
