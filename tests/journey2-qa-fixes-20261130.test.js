'use strict';
/* QA run 20261130T1905Z-fa25afe, Journey area: source guards for view-only fixes (the view is DOM code; each fix was also verified in a real browser). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const view = read('js/journey2-view.js');
const css = read('css/journey2.css');
const styles = read('css/styles.css');
const i18n = JSON.parse(read('data/i18n.json'));
const fn = (from, to) => view.slice(view.indexOf('function ' + from), view.indexOf('function ' + to, view.indexOf('function ' + from) + 1));

test('BUG-JRN-205: a card\'s Inspect button never toggles the inspector closed (PD-018)', () => {
  const at = view.indexOf("else if (b.hasAttribute('data-j2-inspect')) {");
  assert.ok(at > 0);
  const branch = view.slice(at, view.indexOf('else if', at + 10));
  assert.match(branch, /openInspectorFromCard\(id\); focusRegion\(id\);/);
  assert.doesNotMatch(branch, /closeInspector/);
});

test('BUG-PLM-203: a closed inspector and Player Preview keep no GM region data in the DOM (absent, not hidden)', () => {
  const clear = fn('clearInspectorPanel', 'renderInspector');
  for (const x of ["I.name.textContent = ''", "I.enc.innerHTML = ''", "I.rumor.textContent = ''", "I.terrainText.textContent = ''", "I.rollVerdict.textContent = ''", 'clearHexEnvironment()']) assert.ok(clear.includes(x), x);
  assert.match(fn('closeInspector', 'syncInspector'), /clearInspectorPanel\(\)/);
  assert.match(fn('renderInspector', 'inspectorAnchor'), /if \(!b\) \{ clearInspectorPanel\(\); return; \}/);
  const inv = fn('renderInventory', 'clearInventory');
  assert.match(inv, /if \(previewMode\) \{ clearInventory\(\); return; \}/, 'the stock cards (region ids, names, counts) leave the DOM in Player Preview');
  const ci = fn('clearInventory', 'unplacedBatchIds');
  assert.match(ci, /refs\.root\.remove\(\)/);
  assert.match(ci, /cardRefs\.clear\(\)/);
  assert.match(ci, /ui\.railCount\.textContent = ''/);
  assert.match(fn('enterPreview', 'copyPlayerLink'), /previewMode = true;[\s\S]*renderInventory\(false\)/, 'entering Player Preview empties the stock');
  assert.match(fn('leavePreview', 'printPageMarkup'), /renderInventory\(false\)/, 'leaving Player Preview rebuilds the stock');
});

test('BUG-PLM-263: the Find Echo reason is GM text only: empty and hidden in Player Preview and on the player page', () => {
  const echo = fn('updateEchoUi', 'placeSoulEchoes');
  assert.match(echo, /ui\.locateReason\.textContent = a\.ok \|\| previewMode \? '' : t\(a\.key\);/);
  assert.match(echo, /ui\.locateReason\.hidden = previewMode;/);
  assert.match(fn('applyPreviewChrome', 'enterPreview'), /ui\.echoLocate\.hidden = on;\n\s+updateEchoUi\(\);/);
  assert.ok(i18n.en.journey2_toolbar_label_pl && i18n.ru.journey2_toolbar_label_pl, 'the player page rail is not called an editor');
});

test('BUG-PRT-234: an asset failure survives the repaint, so Print Preview shows the failure with Retry instead of "Preparing" forever', () => {
  const paint = fn('paintPrintPreview', 'printAssetsReady');
  assert.match(paint, /pp\.failed = pp\.modelFailed \|\| pp\.assetsFailed;/);
  assert.doesNotMatch(paint, /pp\.failed = false/, 'a model rebuild never clears an asset failure');
  const prep = fn('preparePrintAssets', 'openPrintPreview');
  assert.match(prep, /pp\.ready = false; pp\.assetsFailed = false;/, 'Retry starts clean');
  assert.match(prep, /pp\.ready = ok; pp\.assetsFailed = !ok;/);
  assert.match(fn('runPlayerPrint', 'bindSurface'), /pp\.assetsFailed = true;/);
  assert.ok(view.includes(`(pp.failed ? '<button type="button" class="btn btn-sm" data-pp-retry>'`));
});

test('BUG-PRT-265: everything behind Print Preview (the site header included) leaves the tab order and comes back on close', () => {
  const open = fn('openPrintPreview', 'closePrintPreview');
  assert.ok(open.includes("for (const c of document.body.children) if (c !== host && !c.inert && c.tagName !== 'SCRIPT') { c.inert = true; pp.inerted.push(c); }"));
  assert.ok(fn('closePrintPreview', 'runPlayerPrint').includes('for (const c of pp.inerted || []) c.inert = false;'), 'only what it made inert');
});

test('BUG-JRN-201: a failed recovery copy says nothing was cleared and offers the download', () => {
  const clear = fn('confirmClearMap', 'updateEchoUi');
  assert.ok(clear.includes("lines: [t('journey2_clearmap_recovery_failed')]"));
  assert.doesNotMatch(clear, /journey2_import_recovery_failed/, 'not the import wording ("replaced")');
  const tail = clear.slice(clear.indexOf('savePrevious'));
  assert.match(tail, /label: t\('journey2_import_download_first'\)[^\n]*download\(Model\.serializeBackup\(doc\), backupFileName\(\)\)/);
  assert.match(i18n.en.journey2_clearmap_recovery_failed, /nothing was cleared/);
  assert.ok(i18n.ru.journey2_clearmap_recovery_failed);
});

test('BUG-JRN-231: Space held pans from any focus on the map chrome, so a press on the party marker pans too (PD-045)', () => {
  const key = fn('onDocumentKey', 'onToolHotkey');
  assert.ok(key.includes("e.key === ' ' && !printOpen && ui.viewport && !isEditableTarget(e.target) && fogSpaceTarget(e.target)"));
  assert.match(key, /spaceDown = true; ui\.viewport\.classList\.add\('is-space'\);\n\s+if \(e\.target === document\.body\) e\.preventDefault\(\);/, 'a focused rail button still activates on release');
  assert.ok(view.includes('!editLocked && !spaceDown && ((partyDraft && partyDraft.placing) || partyHitAt(x, y)) && startPartyDrag(e)'));
});

test('BUG-JRN-232: the Locate compass keeps clear of the Shadowblight bubble opened by the same press', () => {
  assert.ok(fn('positionLocate', 'startNeedle').includes('positionPanel(ui.locate, locateAnchor, null, bubble)'));
  assert.ok(fn('inspectorBlocked', 'narrowLeftInset').includes('.concat(ex)'));
  assert.ok(fn('inspectorBlocked', 'narrowLeftInset').includes('slide: ex.includes(node)'));
});

test('BUG-JRN-262: the rail menus\' arrows, Home and End skip disabled and hidden items', () => {
  assert.ok(fn('menuItems', 'closeMenus').includes("filter(x => !x.disabled && !x.closest('[hidden]') && x.getClientRects().length > 0)"));
  assert.ok(fn('onMenuKey', 'backupFileName').includes('const items = menuItems(openMenu.menu);'));
});

test('BUG-JRN-501: the Display and Campaign rail buttons carry a tooltip like every other rail tool', () => {
  assert.match(view, /data-j2-menu-btn="display"[^']*data-t-title="journey2_display_title"/);
  assert.match(view, /data-j2-menu-btn="campaign"[^']*data-t-title="journey2_campaign_title"/);
  for (const k of ['journey2_display_title', 'journey2_campaign_title']) assert.ok(i18n.en[k] && i18n.ru[k], k);
  assert.match(i18n.ru.journey2_campaign_title, /только для Мастера/);
});

test('BUG-PLM-233: a phone held sideways (short touch screen) gets the phone player layout; tablets and desktop windows keep the rail', () => {
  assert.ok(view.includes("const PHONE_MQ = '(max-width: 640px), (max-height: 500px) and (pointer: coarse)';"));
  assert.ok(view.includes('function isPhoneWidth() { return !!(window.matchMedia && window.matchMedia(PHONE_MQ).matches); }'));
  assert.ok(css.includes('@media (max-width: 640px), (max-height: 500px) and (pointer: coarse) {\n  .j2[data-player] .j2-stage {'), 'the phone block, same condition as the view');
  assert.ok(css.includes('@media (max-width: 640px) and (max-height: 480px), (max-height: 500px) and (pointer: coarse) {'), 'the short-phone block covers a sideways phone');
  assert.ok(css.includes('@media (min-width: 641px) and (max-width: 900px) and (min-height: 501px), (min-width: 641px) and (max-width: 900px) and (pointer: fine), (min-width: 641px) and (max-width: 900px) and (pointer: none) {'), 'the 641-900px details rule leaves a sideways phone to the sheets');
});

test('BUG-JRN-230 / JRN-260 / JRN-261 helpers exist (their guards live in the destroyed-sanctuaries and motion-pref suites)', () => {
  assert.ok(view.includes('function canDraw2d()'));
  assert.ok(view.includes('function watchSystemMotion()'));
  assert.ok(styles.includes('@media (prefers-reduced-motion: reduce)'), 'the site-wide rule the Echo override answers');
});

test('BUG-PLM-264: the phone route chip stops 12px clear of the Fit button (side gap + --s-1 + the bar frame, PD-083)', () => {
  assert.ok(css.includes('.j2[data-player] .j2-route-chip { left: var(--j2-side-gap); right: calc(2 * var(--j2-side-gap) + var(--j2-fit-size) + var(--s-1) + 1px);'));
});

test('BUG-PLM-501: on a touch screen the player page RU / EN buttons are 44 x 44 (the switch frame sits outside them)', () => {
  const at = css.indexOf('@media (pointer: coarse) {\n  body[data-route="playermap"] .header-utils .lang-switch');
  assert.ok(at > 0);
  const block = css.slice(at, css.indexOf('\n}', at));
  assert.match(block, /\.header-utils \.lang-switch \{ height: auto; \}/);
  assert.match(block, /\.lang-switch button \{ min-width: 44px; min-height: 44px; \}/);
});
