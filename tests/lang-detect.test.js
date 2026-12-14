'use strict';
/* PD-130: the language before the reader has chosen one follows the browser (js/lang-detect.js); the switch alone is what gets stored. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const LangDetect = require('../js/lang-detect.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the first language the site has wins, in the reader\'s own order', () => {
  assert.equal(LangDetect.detect(['ru-RU', 'en-US']), 'ru');
  assert.equal(LangDetect.detect(['en-GB', 'ru']), 'en');
  assert.equal(LangDetect.detect(['de-DE', 'ru', 'en']), 'ru');
  assert.equal(LangDetect.detect(['uk', 'en-US']), 'en');
});

test('region and separators are ignored, case too', () => {
  assert.equal(LangDetect.detect(['RU_ru']), 'ru');
  assert.equal(LangDetect.detect([' EN-gb ']), 'en');
});

test('a browser with neither language, or nothing usable, gets English', () => {
  assert.equal(LangDetect.detect(['de', 'fr-CA']), 'en');
  assert.equal(LangDetect.detect([]), 'en');
  assert.equal(LangDetect.detect(undefined), 'en');
  assert.equal(LangDetect.detect([null, 42, {}]), 'en');
});

test('a bare string counts as a one-entry list', () => {
  assert.equal(LangDetect.detect('ru-RU'), 'ru');
});

test('browserLanguages reads languages, falls back to language, and never throws', () => {
  assert.deepEqual(LangDetect.browserLanguages({ languages: ['ru-RU', 'en'], language: 'ru-RU' }), ['ru-RU', 'en']);
  assert.deepEqual(LangDetect.browserLanguages({ languages: [], language: 'en-GB' }), ['en-GB']);
  assert.deepEqual(LangDetect.browserLanguages({}), []);
  assert.deepEqual(LangDetect.browserLanguages(null), []);
  assert.deepEqual(LangDetect.browserLanguages({ get languages() { throw new Error('blocked'); } }), []);
});

test('app.js uses detection only as the "nothing stored" fallback, and index.html loads the module before app.js', () => {
  const app = read('js/app.js');
  assert.match(app, /fallback: \(\) => LangDetect\.detect\(LangDetect\.browserLanguages\(\)\)/);
  assert.doesNotMatch(app, /writeRaw\([^)]*LS_KEYS\.lang/);
  const html = read('index.html');
  const tag = n => html.indexOf(`<script src="js/${n}.js"`);
  assert.ok(tag('lang-detect') !== -1 && tag('lang-detect') < tag('app'));
});
