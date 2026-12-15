'use strict';
/* The header's language switch and sound button are 28px by design; on touch / phone widths their hit area grows to 44px
 * through an invisible ::after, so nothing moves (PD-139). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const CSS = fs.readFileSync(path.join(__dirname, '..', 'css', 'styles.css'), 'utf8').replace(/\r\n/g, '\n');

test('the header language switch and sound button reach a 44px hit area on touch/phone widths', () => {
  const i = CSS.indexOf('@media (pointer: coarse), (max-width: 800px) {\n  .header-utils .lang-switch { overflow: visible; }');
  assert.ok(i !== -1, 'touch hit-area block exists');
  const block = CSS.slice(i, CSS.indexOf('\n}\n', i));
  assert.match(block, /\.header-utils \.lang-switch button::after, \.header-utils \.sb-trigger::after \{[^}]*height: var\(--h-tap\)/);
  assert.doesNotMatch(block, /\.header-utils \.lang-switch \{[^}]*height/);
});
