'use strict';
/* Journey 2 Phase B: the Region Inspector. Pure — no browser. Covers the transient inspection state (js/journey2-model.js),
   the screen-space placement helper (js/journey2-geometry.js), localization coverage and the source-level guards that keep the
   inspector separate from the sidebar, persistence and history. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Geo = require('../js/journey2-geometry.js');
const M = require('../js/journey2-model.js');
const Store = require('../js/journey2-store.js');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const template = JSON.parse(read('data/journey2/map-template.json'));
const anchorsDoc = JSON.parse(read('data/journey2/map-anchors.json'));
const ctx = M.createContext(template, anchorsDoc);
const AT = '2026-10-06T10:00:00.000Z';
const must = r => { assert.equal(r.ok, true, JSON.stringify(r)); return r.doc; };

function open(ids) {
  for (let q = 30; q < 90; q++) for (let r = -40; r < 40; r++) {
    const cells = [Geo.cellId(q, r), Geo.cellId(q + 1, r), Geo.cellId(q, r + 1)];
    if (cells.every(c => { const p = Geo.parseCellId(c); return ctx.placeable(p.q, p.r); })) return cells;
  }
  throw new Error('no open cells');
}
function batch(id, over) {
  return M.batchFromRegion(Object.assign({
    habitat: { biome: 'forest', blighted: false, overtaken: false, source: 'rolled', rolls: [11] }, terrain: { value: 2, source: 'rolled' }, size: 5,
    encounter: { entries: [[3, 4]], combines: 0 }, rumor: 49,
  }, over || {}), { id: id, createdAt: AT });
}
function fixture() {
  let doc = M.emptyDocument(ctx, AT);
  doc = must(M.apply(doc, { type: 'createBatch', batch: batch('b1'), at: AT }, ctx));
  doc = must(M.apply(doc, { type: 'createBatch', batch: batch('b2', { size: 3 }), at: AT }, ctx));
  const cells = open();
  doc = must(M.apply(doc, { type: 'place', batchId: 'b1', tiles: cells.map((cell, i) => ({ id: 't' + i, cell: cell })), at: AT }, ctx));
  return doc;
}

/* ---------------- inspection state ---------------- */

test('inspection: opening from a placed hex selects that hex and its region; nothing about the document changes', () => {
  const doc = fixture();
  const s = M.inspectTile(M.NO_INSPECTION, doc, 't1');
  assert.deepEqual({ batchId: s.batchId, tileId: s.tileId, source: s.source }, { batchId: 'b1', tileId: 't1', source: 'map' });
  assert.equal(JSON.stringify(doc), JSON.stringify(fixture()), 'inspecting is read-only');
});

test('inspection: opening from a card works for an unplaced region and selects no hex', () => {
  const doc = fixture();
  const s = M.inspectBatch(M.NO_INSPECTION, doc, 'b2');
  assert.deepEqual({ batchId: s.batchId, tileId: s.tileId, source: s.source }, { batchId: 'b2', tileId: null, source: 'card' });
  assert.deepEqual(M.inspectedTileIds(s, doc), []);
});

test('inspection: an unknown hex or region leaves the current inspection untouched', () => {
  const doc = fixture();
  const s = M.inspectTile(M.NO_INSPECTION, doc, 't0');
  assert.equal(M.inspectTile(s, doc, 'nope'), s);
  assert.equal(M.inspectBatch(s, doc, 'nope'), s);
});

test('inspection: every hex of the inspected region is highlighted, and no other region', () => {
  const doc = fixture();
  assert.deepEqual(M.inspectedTileIds(M.inspectTile(M.NO_INSPECTION, doc, 't2'), doc).sort(), ['t0', 't1', 't2']);
  assert.deepEqual(M.inspectedTileIds(M.NO_INSPECTION, doc), []);
});

test('inspection: clicking a hex of another region replaces the inspected region', () => {
  let doc = fixture();
  const free = open().map(c => { const p = Geo.parseCellId(c); return Geo.cellId(p.q + 4, p.r); }).find(c => { const p = Geo.parseCellId(c); return ctx.placeable(p.q, p.r); });
  doc = must(M.apply(doc, { type: 'place', batchId: 'b2', tiles: [{ id: 'x1', cell: free }], allowDetached: true, at: AT }, ctx));
  const a = M.inspectTile(M.NO_INSPECTION, doc, 't0');
  const b = M.inspectTile(a, doc, 'x1');
  assert.equal(b.batchId, 'b2');
  assert.equal(b.tileId, 'x1');
});

test('inspection: a region deleted by the document closes the inspection; undoing the deletion does not reopen it', () => {
  const doc = fixture();
  const history = M.createHistory();
  const s = M.inspectTile(M.NO_INSPECTION, doc, 't0');
  const after = must(M.apply(doc, { type: 'deleteBatch', batchId: 'b1', at: AT }, ctx));
  M.historyCommit(history, doc, after, 'deleteBatch');
  const closed = M.syncInspection(s, after);
  assert.equal(closed, M.NO_INSPECTION);
  const restored = M.historyUndo(history).before;
  assert.equal(M.syncInspection(closed, restored), M.NO_INSPECTION, 'the restored region stays closed');
});

test('inspection: a hex that leaves its region is dropped from the inspection but the region stays open', () => {
  const doc = fixture();
  const s = M.inspectTile(M.NO_INSPECTION, doc, 't1');
  const after = must(M.apply(doc, { type: 'returnTile', tileId: 't1', at: AT }, ctx));
  const next = M.syncInspection(s, after);
  assert.equal(next.batchId, 'b1');
  assert.equal(next.tileId, null);
  assert.equal(next.source, 'map');
});

test('inspection: it is not part of the document, the backup, history or the saved UI preferences', () => {
  const doc = fixture();
  M.inspectTile(M.NO_INSPECTION, doc, 't0');
  assert.doesNotMatch(M.serializeBackup(doc), /inspect/i);
  const view = read('js/journey2-view.js');
  const saves = view.match(/store\.saveUi\([^)]*\)/g) || [];
  assert.ok(saves.length >= 1 && saves.every(s => !/inspect/i.test(s)), saves.join());
  assert.ok(!Object.keys(Store.createStore(null, ctx).keys).some(k => /inspect/i.test(k)));
  const inspectorBlock = view.slice(view.indexOf('Region Inspector (screen-space'), view.indexOf('/* ---- tiles layer ---- */'));
  assert.doesNotMatch(inspectorBlock, /historyCommit|persist\(|store\./, 'opening, moving and closing the inspector never commits, saves or writes');
});

/* ---------------- placement helper ---------------- */

const VIEW = { w: 1300, h: 700 };
const SIZE = { w: 440, h: 420 };
const place = o => Geo.placeInspector(Object.assign({ view: VIEW, size: SIZE, anchor: null, blocked: [] }, o));
const inside = (p, view, m) => p.x >= m && p.y >= m && p.x + SIZE.w <= view.w - m && p.y + SIZE.h <= view.h - m;
const hits = (p, b) => p.x < b.x + b.w && p.x + SIZE.w > b.x && p.y < b.y + b.h && p.y + SIZE.h > b.y;

test('placement: prefers the right of the selected hex, with a caret pointing at it', () => {
  const p = place({ anchor: { x: 500, y: 300, r: 26 } });
  assert.equal(p.side, 'right');
  assert.equal(p.x, 500 + 26 + 14);
  assert.equal(p.caret.edge, 'left');
  assert.ok(inside(p, VIEW, 12));
});

test('placement: uses the left side when the right side has no room', () => {
  const p = place({ anchor: { x: 1100, y: 300, r: 26 } });
  assert.equal(p.side, 'left');
  assert.equal(p.x, Math.round(1100 - 26 - 14 - SIZE.w));
  assert.equal(p.caret.edge, 'right');
});

test('placement: a preferred side that still fits is kept (no flip while the hex drifts)', () => {
  // x = 800 fits both sides (right edge 800+26+14+440 = 1280 <= 1288); without `prefer` the right side wins, with it the panel stays left
  const a = { anchor: { x: 800, y: 300, r: 26 } };
  assert.equal(place(a).side, 'right');
  const p = place(Object.assign({ prefer: 'left' }, a));
  assert.equal(p.side, 'left');
  assert.equal(p.caret.edge, 'right');
  assert.ok(inside(p, VIEW, 12));
});

test('placement: a preferred side with no room is ignored, and an unknown one changes nothing', () => {
  const a = { anchor: { x: 1100, y: 300, r: 26 } };
  assert.equal(place(Object.assign({ prefer: 'right' }, a)).side, 'left');
  const b = { anchor: { x: 500, y: 300, r: 26 } };
  assert.deepEqual(place(Object.assign({ prefer: 'nonsense' }, b)), place(b));
  assert.deepEqual(place(Object.assign({ prefer: 'right' }, b)), place(b));
});

test('sanctuary overlay: positioned with its own key, a show-on-map button for an off-screen icon, Esc ends a rename first', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'journey2-view.js'), 'utf8');
  assert.match(src, /positionPanel\(ui\.sanctuary, sanctuaryAnchorPx, sanctuaryOpen\)/, 'the key keeps the top edge when the panel grows');
  assert.match(src, /data-j2-sanc-show hidden/, 'the button starts hidden');
  assert.match(src, /sanctuaryOpen && sanctuaryRenaming\) \{ endSanctuaryRename\(false\)/, 'Esc with focus on the tick / cross ends only the edit');
  const i18n = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'i18n.json'), 'utf8'));
  assert.ok(i18n.en.journey2_sanc_show && i18n.ru.journey2_sanc_show, 'EN and RU label');
});

test('placement: goes above or below when neither side has room', () => {
  const p = place({ view: { w: 600, h: 900 }, anchor: { x: 300, y: 200, r: 26 } });
  assert.equal(p.side, 'below');
  assert.ok(p.y >= 200 + 26 + 14 - 1);
  assert.ok(inside(p, { w: 600, h: 900 }, 12));
});

test('placement: clamps inside the map area with a margin of at least 12px', () => {
  for (const anchor of [{ x: 30, y: 20, r: 26 }, { x: 1290, y: 690, r: 26 }, { x: 650, y: 5, r: 26 }]) {
    const p = place({ anchor });
    assert.ok(inside(p, VIEW, 12), JSON.stringify(p));
  }
});

test('placement: stays clear of the expanded sidebar and the collapsed rail', () => {
  const sidebar = { x: 8, y: 8, w: 340, h: 684 };
  const rail = { x: 8, y: 8, w: 44, h: 684 };
  for (const blocked of [sidebar, rail]) {
    for (const x of [60, 200, 400, 700, 1000, 1250]) {
      const p = place({ anchor: { x, y: 330, r: 26 }, blocked: [blocked] });
      assert.equal(hits(p, blocked), false, JSON.stringify({ x, p }));
      assert.ok(inside(p, VIEW, 12));
    }
  }
});

test('placement: stays clear of the diagnostics drawer', () => {
  const drawer = { x: 972, y: 12, w: 316, h: 676 };
  for (const x of [300, 600, 900, 1200]) {
    const p = place({ anchor: { x, y: 330, r: 26 }, blocked: [drawer] });
    assert.equal(hits(p, drawer), false, JSON.stringify({ x, p }));
  }
  const corner = place({ blocked: [drawer] });
  assert.equal(hits(corner, drawer), false);
});

test('placement: without an anchor it sits in a stable top-right position', () => {
  const p = place({});
  assert.equal(p.side, 'corner');
  assert.equal(p.caret, null);
  assert.equal(p.x, VIEW.w - 12 - SIZE.w);
  assert.equal(p.y, 12);
});

test('placement: the selected-tile bar only matters while a clean spot beside the hex exists', () => {
  const bar = { x: 360, y: 640, w: 400, h: 48, soft: true };
  const p = place({ anchor: { x: 500, y: 330, r: 26 }, blocked: [bar] });
  assert.equal(p.side, 'right', 'a soft rectangle does not push the panel away from its hex');
  const sidebar = { x: 8, y: 8, w: 340, h: 684 };
  const q = place({ anchor: { x: 500, y: 330, r: 26 }, blocked: [sidebar, bar] });
  assert.equal(hits(q, sidebar), false);
});

test('placement: the narrow layout centres the panel at the bottom of the map and hides the caret', () => {
  const view = { w: 520, h: 640 };
  const p = Geo.placeInspector({ view: view, size: { w: 496, h: 360 }, anchor: { x: 100, y: 100, r: 26 }, blocked: [], narrow: true });
  assert.equal(p.side, 'narrow');
  assert.equal(p.caret, null);
  assert.ok(p.x >= 12 && p.x + 496 <= view.w - 12);
  assert.ok(p.y + 360 <= view.h - 12 && p.y >= 12);
});

test("placement: a narrow window keeps the panel beside the open sidebar and above the map bar", () => {
  const view = { w: 800, h: 560 };
  const p = Geo.placeInspector({ view: view, size: { w: 340, h: 300 }, anchor: null, blocked: [], narrow: true, left: 436, bottom: 490 });
  assert.ok(p.x >= 436, "x " + p.x);
  assert.ok(p.x + 340 <= view.w - 12);
  assert.ok(p.y + 300 <= 490, "y " + p.y);
});

test('placement: a narrow window keeps the Shadowblight bubble and the party hex clear when the column has room (PD-041)', () => {
  const view = { w: 760, h: 830 }, size = { w: 301, h: 478 };
  const cover = (p, r) => p.x < r.x + r.w && p.x + size.w > r.x && p.y < r.y + r.h && p.y + size.h > r.y;
  const narrow = (anchor, bubble) => Geo.placeInspector({ view: view, size: size, anchor: anchor, blocked: [Object.assign({ slide: true }, bubble)], narrow: true, left: 428, bottom: 770 });
  // hex low in the column: the panel moves above the hex
  const a1 = { x: 485, y: 560, r: 32, ry: 28 }, b1 = { x: 420, y: 596, w: 130, h: 42 };
  const p1 = narrow(a1, b1), hex1 = { x: a1.x - a1.r, y: a1.y - a1.ry, w: 2 * a1.r, h: 2 * a1.ry };
  assert.equal(p1.side, 'narrow');
  assert.ok(!cover(p1, b1) && !cover(p1, hex1), JSON.stringify(p1));
  assert.ok(p1.y + size.h <= hex1.y && p1.y >= 12, JSON.stringify(p1));
  // hex high in the column: the bottom spot is already clear and kept
  const a2 = { x: 485, y: 70, r: 32, ry: 28 }, b2 = { x: 420, y: 106, w: 130, h: 42 };
  const p2 = narrow(a2, b2);
  assert.ok(!cover(p2, b2) && p2.y === 770 - size.h, JSON.stringify(p2));
  // no room either way: the panel stays at its bottom spot (the view then lifts the bubble over it)
  const a3 = { x: 485, y: 300, r: 32, ry: 28 }, b3 = { x: 420, y: 336, w: 130, h: 42 };
  const p3 = narrow(a3, b3), plain = Geo.placeInspector({ view: view, size: size, anchor: a3, blocked: [], narrow: true, left: 428, bottom: 770 });
  assert.deepEqual([p3.x, p3.y], [plain.x, plain.y]);
  // nothing to avoid: unchanged bottom spot
  const p4 = Geo.placeInspector({ view: view, size: size, anchor: a1, blocked: [], narrow: true, left: 428, bottom: 770 });
  assert.equal(p4.y, 770 - size.h);
});

test('placement: a panel larger than the map is shrunk to fit and never leaves the map area', () => {
  const view = { w: 380, h: 300 };
  const p = Geo.placeInspector({ view: view, size: { w: 440, h: 420 }, anchor: { x: 190, y: 150, r: 20 }, blocked: [] });
  assert.ok(p.x >= 12 && p.y >= 12);
});

/* ---------------- localization and source guards ---------------- */

test('localization: every Region Inspector string exists in English and Russian with the same placeholders', () => {
  const i18n = JSON.parse(read('data/i18n.json'));
  const keys = ['journey2_inspect_region', 'journey2_inspect_aria', 'journey2_inspect_open', 'journey2_inspector_close', 'journey2_region_n',
    'journey2_live_inspector_opened', 'journey2_live_inspector_closed',
    'journey2_terrain_n', 'journey2_days_per_hex', 'journey2_return', 'journey2_tile_cell', 'tier_label', 'journey_k_encounter', 'journey_k_rumor', 'journey_shadowblighted', 'journey2_overtaken'];
  const ph = s => (String(s).match(/\{[A-Za-z0-9_]+\}/g) || []).sort().join();
  for (const k of keys) {
    assert.ok(i18n.en[k], 'en:' + k);
    assert.ok(i18n.ru[k], 'ru:' + k);
    assert.equal(ph(i18n.en[k]), ph(i18n.ru[k]), 'placeholders:' + k);
  }
  assert.match(i18n.en.journey2_inspect_region, /Inspect region/);
  assert.match(i18n.en.journey2_region_n, /Region #\{n\}/);
  assert.match(i18n.en.journey2_inspector_close, /Close region details/);
  for (const k of ['journey2_notes', 'journey2_notes_ph', 'journey2_notes_has', 'journey2_tile_label', 'journey2_deselect']) assert.ok(!(k in i18n.en) && !(k in i18n.ru), 'removed string is gone: ' + k);
  assert.ok(!('journey2_detail_label' in i18n.en) && !('journey2_detail_notes' in i18n.ru), 'the removed card-tab strings are gone');
});

test('view: no visible or screen-reader English is hard-coded in the inspector or the card Inspect button', () => {
  const view = read('js/journey2-view.js');
  const literals = view.match(/(['"`])(?:(?!\1)[^\\\n]|\\.)*\1/g) || [];
  for (const s of ['Inspect region', 'Region #', 'Close region details', 'GM Notes', 'GM notes', 'Notes for this region', 'Shadowblighted', 'days per hex', 'placed hexes', 'Encounter', 'Rumor']) {
    assert.deepEqual(literals.filter(l => l.includes(s)), [], 'hard-coded: ' + s);
  }
});

test('view: the inspector is a non-modal dialog, a sibling of the zoomed world, with a Return to stock footer for the anchored hex', () => {
  const view = read('js/journey2-view.js');
  const i = view.indexOf('data-j2-inspector');
  assert.ok(i > 0);
  const markup = view.slice(view.lastIndexOf('<aside', i), view.indexOf('</aside>', i));
  assert.match(markup, /role="dialog"/);
  assert.match(markup, /aria-modal="false"/);
  assert.match(markup, /aria-labelledby="j2-region-inspector-title"/);
  assert.equal((markup.match(/<h4/g) || []).length, 3, 'real headings for Hex Environment, Encounter and Rumor');
  assert.doesNotMatch(markup, /<textarea|notes/i, 'no GM notes field');
  assert.match(markup, /<footer class="j2-insp-tile" data-j2-insp-tile hidden>[\s\S]*data-j2-return/, 'the anchored hex and its Return to stock action live in the inspector');
  assert.doesNotMatch(markup, /d20|d12|d8|d4|d100|reroll|keep|discard/i);
  const surface = view.slice(view.indexOf('function buildSurface'), view.indexOf('ui.root = container'));
  const world = surface.slice(surface.indexOf('<div class="j2-world"'), surface.indexOf('<p class="sr-only" id="j2-keys"'));
  assert.ok(!world.includes('data-j2-inspector'), 'never inside the scaled world');
});

test('view: region cards no longer carry inline Encounter, Rumor or Notes controls', () => {
  const view = read('js/journey2-view.js');
  assert.doesNotMatch(view, /detailSection|data-j2-detail|j2-detail-tabs|toggleDetail|j2-tab\b/);
  const card = view.slice(view.indexOf('function createCard'), view.indexOf('function autosizeNotes'));
  assert.match(card, /data-j2-inspect/);
  assert.doesNotMatch(card, /<textarea|data-j2-c="enc"|data-j2-c="rumor"/);
  const css = read('css/journey2.css');
  assert.doesNotMatch(css, /\.j2-tab\b|\.j2-detail\b|\.j2-detail-tabs|\.j2-detailbar/);
});

test('view: GM notes and the separate selected-tile bar are gone; Escape priority is menu, drag/armed placement, inspector', () => {
  const view = read('js/journey2-view.js');
  assert.doesNotMatch(view, /notesDirty|flushNotes|data-j2-insp-notes|j2-notes|journey2_notes|j2-tilebar|data-j2-deselect|journey2_tile_label/);
  assert.equal((view.match(/data-j2-return/g) || []).length, 3, 'one Return to stock button (markup, enable state, click handler)');
  const esc = view.slice(view.indexOf('function onDocumentKey'), view.indexOf('if (isEditableTarget(e.target) || e.defaultPrevented) return;'));
  assert.ok(esc.indexOf('openMenu') < esc.indexOf('cancelTransient') && esc.indexOf('cancelTransient') < esc.indexOf('closeInspector'));
  assert.match(esc, /\.modal-overlay/, 'an open environment overlay owns Escape');
  const css = read('css/journey2.css');
  assert.doesNotMatch(css, /\.j2-notes|\.j2-tilebar/);
});

test('view: the Region Inspector and the sidebar card carry no Suggested environments list', () => {
  const view = read('js/journey2-view.js');
  assert.doesNotMatch(view, /renderSuggestedEnvironments|data-j2-env-toggle|j2-insp-envs-list|setEnvironmentsOpen|toggleEnvironments/);
  const app = read('js/app.js');
  assert.match(app, /environmentsForBiome: journey2EnvironmentsForBiome/, 'the biome adapter stays: Hex Environment uses it');
  assert.match(app, /env\.biomes\.includes\(biome\)/);
});

test('view: raw hex coordinates appear in the inspector footer only while Diagnostics is on', () => {
  const view = read('js/journey2-view.js');
  const body = view.slice(view.indexOf('function renderInspector'), view.indexOf('function inspectorAnchor'));
  assert.match(body, /I\.tileText\.hidden = !diagOpen/);
  assert.match(body, /diagOpen \? fill\('journey2_tile_cell'/);
  assert.match(body, /data-j2-return|\[data-j2-return\]\)\.disabled/, 'Return to stock stays available');
});

/* ---------------- keeping the selected hex in sight (visual audit 01, F-04) ---------------- */

test('panForInspector: no pan when a side already has room; a hex crowded by the panel is moved the minimum that makes room', () => {
  const side = { x: 12, y: 12, w: 340, h: 680 };
  const base = { view: { w: 1000, h: 700 }, size: { w: 440, h: 420 }, blocked: [side] };
  assert.deepEqual(Geo.panForInspector(Object.assign({ anchor: { x: 500, y: 350, r: 30, ry: 35 } }, base)), { dx: 0, dy: 0 });
  const crowded = Object.assign({ anchor: { x: 800, y: 350, r: 30, ry: 35 } }, base);   // right side lacks room, left side hits the sidebar
  assert.equal(Geo.placeInspector(crowded).side, 'clamped');
  const pan = Geo.panForInspector(crowded);
  assert.ok(pan && pan.dy === 0 && pan.dx !== 0 && Math.abs(pan.dx) < 120, JSON.stringify(pan));
  const moved = Object.assign({}, crowded, { anchor: { x: 800 + pan.dx, y: 350, r: 30, ry: 35 } });
  assert.notEqual(Geo.placeInspector(moved).side, 'clamped');
});

/* ---------------- the Shadowblighted badge in the overlay header (final-state validation) ---------------- */

test('overlay header badge: a display rule on .j2-insp-sub > .j2-blight must be paired with a [hidden] override', () => {
  const css = read('css/journey2.css');
  assert.match(css, /\.j2-insp-sub > \.j2-blight\s*\{[^}]*display:\s*inline-block/, 'the header badge keeps its inline-block layout');
  assert.match(css, /\.j2-insp-sub > \.j2-blight\[hidden\]\s*\{\s*display:\s*none;?\s*\}/, 'without this, equal specificity lets the later display rule override [hidden] and a normal region shows the badge');
});

test('deleteUnplacedBatches removes only regions with no placed hex; none left to remove is a no-op', () => {
  const doc = fixture();
  const r = M.apply(doc, { type: 'deleteUnplacedBatches', at: AT }, ctx);
  assert.equal(r.ok, true);
  assert.deepEqual(r.doc.batches.map(b => b.id), ['b1']);
  assert.equal(r.doc.tiles.length, doc.tiles.length);
  assert.equal(M.apply(r.doc, { type: 'deleteUnplacedBatches', at: AT }, ctx).doc, r.doc);
});

test('placement (BUG-JRN-232): a `slide` rectangle under the hex (the Shadowblight bubble) is cleared by sliding the side panel, caret still on the hex', () => {
  const view = { w: 1300, h: 760 }, size = { w: 380, h: 456 };
  const anchor = { x: 650, y: 470, r: 36, ry: 31 };
  const bubble = { x: 585, y: 509, w: 130, h: 42, slide: true };   // centred just under the hex, wider than it
  const p = Geo.placeInspector({ view: view, size: size, anchor: anchor, blocked: [bubble] });
  assert.ok(p.side === 'right' || p.side === 'left', 'still beside the hex, not clamped into a corner: ' + p.side);
  const covers = p.x < bubble.x + bubble.w && p.x + size.w > bubble.x && p.y < bubble.y + bubble.h && p.y + size.h > bubble.y;
  assert.equal(covers, false, 'the bubble (and its ×) stays uncovered');
  assert.ok(p.caret && anchor.y - p.y >= 18 && anchor.y - p.y <= size.h - 18, 'the caret still points at the hex');
  // without the flag the same rectangle is a plain obstacle: no sliding, exactly the old behaviour
  const plain = Geo.placeInspector({ view: view, size: size, anchor: anchor, blocked: [Object.assign({}, bubble, { slide: false })] });
  assert.equal(plain.side, 'clamped');
});

test('placement (BUG-JRN-232): a panel too tall to slide past the bubble vertically is pushed sideways past it instead, centred on the hex', () => {
  const view = { w: 1360, h: 800 }, size = { w: 380, h: 456 };
  const anchor = { x: 650, y: 410, r: 36, ry: 31 };
  const bubble = { x: 585, y: 449, w: 130, h: 42, slide: true };
  const p = Geo.placeInspector({ view: view, size: size, anchor: anchor, blocked: [bubble] });
  assert.equal(p.side, 'right');
  assert.equal(p.x, bubble.x + bubble.w + 14, 'just clear of the bubble');
  assert.ok(p.x + size.w <= view.w - 12);
  assert.equal(p.caret.edge, 'left');
});
