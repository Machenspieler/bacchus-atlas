/* ============================================================
   Bacchus's Atlas — darkheart-view.js
   The Darkheart Forest page (#/darkheart, PD-099): the GM's expedition
   workspace. A DOM layer only — every rule lives in the pure modules it calls:
   DarkheartExpedition (roll, Forest Difficulty, Fear, undo), DarkheartComposer
   (which scene may be dealt, the one encounter boundary), DarkheartEncounter
   (adversaries and Battle Points), DarkheartNpc.

   Hierarchy, top to bottom: expedition status and party; the Wayfinder roll;
   the generated scene (Darkheart rule apart from the environment's own text);
   the NPC and encounter tools; history. The roll is a preview until
   "Confirm Arrival"; typing never changes the campaign.

   Regions render independently (status, roll, scene, npc, encounter,
   history), so typing a die never rebuilds the field being typed in.
   Nothing here persists directly: the host hands in get/set, which persists
   through js/safe-storage.js.
   ============================================================ */
const DarkheartView = (function () {
  'use strict';

  const X = DarkheartExpedition;
  const OUTCOME_ORDER = X.OUTCOME_KEYS;

  let host = null;
  let deps = null;
  let data = { status: 'loading' };      // { status: 'loading'|'ready'|'error', selectable, withheld, ctx }
  let ui = null;                          // transient view state (never persisted)
  let onClick = null, onInput = null, onChange = null, onKey = null, onStorage = null, onFocus = null, railObserver = null, oneColumn = null;
  let mountToken = 0;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = key => deps.t(key);
  const bi = v => (v && (v[deps.lang()] || v.en)) || '';
  const S = () => deps.get();

  /* `dieInput` holds a dice field's typed text only while it is not a valid entry ({ text, error }, BUG-DHF-306): storage never
   * sees it, the field and its error survive a re-render, a reload starts from the stored (valid or blank) value. */
  function freshUi() { return { confirm: null, confirmFrom: null, menuOpen: false, penalty: 'fd', gainFear: true, dieInput: {}, restWhisper: true, restFear: true, manualFear: '', manualFd: '', manualOpen: false, npcOpen: false, encOpen: false, partyOpen: false, helpOpen: false, restOpen: false, sceneSig: '', cycled: null, landedKey: null }; }
  /* Whether the result panel has been painted once since the view mounted: a reload shows the standing result without
   * replaying its arrival. Not part of ui, which the confirming actions rebuild. */
  let previewPainted = false;
  /** The counter values last painted in the hero, to tell a change from a repaint. */
  const countersPainted = {};
  /** The id of the scene last painted, to tell a newly dealt scene from a repaint of the same one. */
  let lastScenePainted = null;
  const fill = (key, vars) => Object.keys(vars).reduce((txt, k) => txt.split('{' + k + '}').join(String(vars[k])), t(key));

  /* ---------------- icons (inline, currentColor) ---------------- */
  const I = {
    minus: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5.5 12h13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    dice: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4l8-4.6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 7.4 12 12l8-4.6M12 12v9.2" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.2L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.2L20 15.5M20 20v-4.5h-4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="1.6" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="1.6" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.6-1.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    arrive: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.6 20.1 7v10L12 21.4 3.9 17V7L12 2.6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m8.6 12.2 2.4 2.4 4.4-4.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v13M6 13l6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.5 21.5 20h-19L12 3.5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.5v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.3" r="1.1" fill="currentColor"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  /* ---------------- derived state ---------------- */

  /** Errors of the dice fields' typed text (view state), in field order. */
  function inputErrors() { return ['hope', 'fear', 'modifier'].map(k => ui.dieInput[k] && ui.dieInput[k].error).filter(Boolean); }
  /** The roll being previewed: a field holding an invalid entry makes the whole preview invalid (no outcome, no Confirm),
   * exactly as when the invalid value itself was stored. */
  function previewNow() {
    const s = S();
    const errors = s.phase === 'roll' || s.phase === 'retreat' ? inputErrors() : [];
    return errors.length ? { status: 'invalid', errors } : X.previewRoll(s.dice, s.fd);
  }
  /** The outcome the scene region is about: the arrival's, or the roll being previewed. */
  function stageOutcome() {
    const s = S();
    if (s.phase === 'arrived' && s.arrival) return s.arrival.outcome;
    if (s.phase === 'bastion' || s.phase === 'retreat') return null;     // no scene while the party is in Bastion or deciding to retreat
    const p = previewNow();
    return p.status === 'ok' ? p.outcome : null;
  }
  const outcomeSeed = outcome => (S().scene.seed || 0) * 13 + OUTCOME_ORDER.indexOf(outcome) + 1;

  /** The scene shown for `outcome`: the stored one while it is still selectable and dealable at the tier, else a fresh deal. */
  function currentScene(outcome) {
    if (!outcome || data.status !== 'ready') return { scene: null, noMatch: false, pending: !!outcome };
    const s = S();
    if (s.scene.outcome === outcome && s.scene.sceneId) {
      const kept = DarkheartComposer.findScene(data.selectable, s.scene.sceneId);
      if (kept && DarkheartComposer.sceneEntry(kept, outcome)) return { scene: kept, noMatch: false };
    }
    const dealt = DarkheartComposer.dealScene({ selectable: data.selectable, outcome, dealt: (s.scene.dealt || {})[outcome] || [], seed: outcomeSeed(outcome) });
    return { scene: dealt.scene, noMatch: dealt.noMatch, cycled: dealt.cycled, poolSize: dealt.poolSize };
  }

  /** QA-005: a fresh campaign starts with scene.seed 0, which dealt the same first scene for every outcome in every campaign.
   * The first time a scene is needed the campaign gets its own seed (stored, so reloads and undo keep the same deals). */
  function ensureCampaignSeed() {
    const s = S();
    if (s.scene.seed) return;
    const seed = 1 + Math.floor(Math.random() * 90000);
    deps.set(X.setScene(s, Object.assign({}, s.scene, { seed })).state);
  }

  /** Stores the composition for the staged outcome the first time it is shown (a scene change, never a campaign change). */
  function syncComposition() {
    const outcome = stageOutcome();
    if (!outcome || data.status !== 'ready') return;
    ensureCampaignSeed();
    const s = S();
    const cur = currentScene(outcome);
    const id = cur.scene ? cur.scene.id : null;
    if (s.scene.outcome === outcome && s.scene.sceneId === id) return;
    const keep = s.scene.outcome === outcome;     // same outcome, scene replaced (tier change): keep NPC and locks
    // BUG-DHF-307: a deal that had to start the pool again says so once (view state), and its new round's history starts empty,
    // so the second round is again shown without repeats instead of every later press counting as another restart.
    const dealt = Object.assign({}, s.scene.dealt);
    if (cur.cycled) dealt[outcome] = [];
    ui.cycled = cur.cycled && id ? outcome + '|' + id : null;
    const scene = Object.assign(X.emptyScene(), {
      outcome, seed: s.scene.seed, sceneId: id, dealt,
      npc: keep ? s.scene.npc : { seed: initialNpcSeed(outcome, id), locked: false, value: null },
      encounter: keep ? s.scene.encounter : { seed: initialNpcSeed(outcome, id, 'enc'), locked: [], gmTheme: null },   // QA-005: not a fixed 0 either
    });
    deps.set(X.setScene(s, scene).state);
    ensureNpc();
  }

  /** QA-001: the first NPC of a scene must not be one fixed person per outcome. The seed is derived from the scene's own id,
   * the outcome and the campaign's scene counter, so a new scene is a new person while a reload still shows the same one
   * (the value is stored; "New NPC" then bumps this seed by one). */
  function initialNpcSeed(outcome, sceneId, tag) {
    let h = 2166136261;
    const text = (tag || '') + '|' + String(sceneId || '') + '|' + outcome + '|' + (S().scene.seed || 0);
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 990000;   // the stored seed is capped at 1,000,000 (SafeStorage); headroom for "New NPC" bumps
  }

  function ensureNpc() {
    const s = S();
    const outcome = s.scene.outcome;
    const role = DarkheartNpc.roleForOutcome(outcome);
    if (!role || role === 'neutral-creature' || s.scene.npc.value) return;
    makeNpc(false);
  }
  function makeNpc(bump) {
    const s = S();
    if (s.scene.npc.locked && s.scene.npc.value) return;
    const seed = (s.scene.npc.seed || 0) + (bump ? 1 : 0);
    // The NPC's predicament belongs to the PLACE (PD-104): the situations its character supports, picked by the NPC's own seed.
    const scene = DarkheartComposer.findScene(data.selectable, s.scene.sceneId);
    const role = DarkheartNpc.roleForOutcome(s.scene.outcome);
    const situations = scene && data.profiles ? DarkheartSuitability.npcSituations(data.profiles[scene.envId], role) : [];
    const value = DarkheartNpc.generateNpc({ outcome: s.scene.outcome, sceneId: s.scene.sceneId, seed, situations });
    if (!value) return;
    deps.set(X.setScene(s, Object.assign({}, s.scene, { npc: { seed, locked: false, value } })).state);
  }

  /* ---------------- region renderers ---------------- */

  function region(id) { return host && host.querySelector('#dh-' + id); }
  /** BUG-DHF-504: why a control is disabled, as visible short text the control names with aria-describedby="dh-why-<name>". */
  function whyOff(name, key, cls) { return `<p class="dh-hint dh-why-off${cls ? ' ' + cls : ''}" id="dh-why-${name}">${esc(t(key))}</p>`; }
  function setRegion(id, html) { const el = region(id); if (el) patch(el, html); }

  /* PD-102 "Controls rebuilt by a render keep keyboard focus" (BUG-DHF-507): a region rebuilt while it holds focus puts focus
   * back on the same control (found again by its id or data attributes, a radio by name + value). An action that moves focus on
   * purpose does so after the render, so it still wins. */
  const cssq = v => String(v).replace(/["\\]/g, '\\$&');
  function focusSelector(el) {
    if (!el || !el.getAttribute || !host || !host.contains(el)) return null;
    if (el.id) return `[id="${cssq(el.id)}"]`;
    const parts = ['data-dh-act', 'data-dh-value', 'data-dh-setting', 'data-dh-gainfear', 'data-dh-die', 'name']
      .filter(a => el.hasAttribute(a)).map(a => `[${a}="${cssq(el.getAttribute(a))}"]`);
    if (el.type === 'radio') parts.push(`[value="${cssq(el.value)}"]`);
    return parts.length ? el.tagName.toLowerCase() + parts.join('') : null;
  }
  function patch(el, html) {
    const active = document.activeElement;
    const sel = active && active !== el && el.contains(active) ? focusSelector(active) : null;
    el.innerHTML = html;
    rovingRadios(el);
    if (!sel) return;
    const again = el.querySelector(sel);
    if (again && !again.disabled) again.focus({ preventScroll: true });
  }
  /** WAI-ARIA radio group (BUG-DHF-508): one Tab stop per segmented control — the checked radio, or the first when none is. */
  function rovingRadios(root) {
    root.querySelectorAll('[role="radiogroup"]').forEach(g => {
      const radios = [...g.querySelectorAll('[role="radio"]')];
      const on = radios.find(r => r.getAttribute('aria-checked') === 'true') || radios.find(r => !r.disabled);
      radios.forEach(r => r.setAttribute('tabindex', r === on ? '0' : '-1'));
    });
  }

  /** PD-111: the Quest Board's Search and Rescue countdown is 1d6; an expedition without one gets it rolled now (not undoable,
   * like a scene deal; the Master corrects it with the counter's - and +). */
  function ensureQuests() {
    const s = S();
    if (s.quests && s.quests.rescue != null) return;
    const res = X.setRescueStart(s, deps.rollDie(6));
    if (res.ok) deps.set(res.state);
  }

  function renderAll() {
    ensureQuests();
    syncComposition();
    syncHeroOutcome();
    renderStatus(); renderRoll(); renderScene(); renderNpc(); renderEncounter(); renderHistory();
  }

  function stepper(act, value, label, minusLabel, plusLabel, lo, hi) {
    return `<div class="dh-step" role="group" aria-label="${esc(label)}">
      <button type="button" class="dh-step-btn" data-dh-act="${act}-" aria-label="${esc(minusLabel)}"${value <= lo ? ' disabled' : ''}>${I.minus}</button>
      <output class="dh-step-val" aria-live="polite">${value}</output>
      <button type="button" class="dh-step-btn" data-dh-act="${act}+" aria-label="${esc(plusLabel)}"${value >= hi ? ' disabled' : ''}>${I.plus}</button>
    </div>`;
  }

  function confirmBlock() {
    if (!ui.confirm) return '';
    const kind = ui.confirm;
    return `<div class="dh-confirm" role="alertdialog" aria-label="${esc(t('dh_confirm_' + kind + '_title'))}" aria-describedby="dh-confirm-text">
      <span id="dh-confirm-text">${esc(t('dh_confirm_' + kind))}</span>
      <span class="dh-confirm-btns"><button type="button" class="btn btn-danger btn-sm" data-dh-act="${kind === 'campaign' ? 'campaign-yes' : 'expedition-yes'}">${esc(t('dh_confirm_' + kind + '_yes'))}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-dh-act="confirm-no">${esc(t('dh_cancel'))}</button></span></div>`;
  }

  function settingsHtml(s) {
    const row = (k, label, hint) => `<label class="dh-setting"><input type="checkbox" data-dh-setting="${k}"${s.settings[k] ? ' checked' : ''}><span><strong>${esc(label)}</strong><span class="dh-hint-inline">${esc(hint)}</span></span></label>`;
    return `<fieldset class="dh-rules"><legend>${esc(t('dh_house_rules'))}</legend>
      ${row('fearOnRoll', t('dh_rule_fear_roll'), t('dh_rule_fear_roll_hint'))}
      ${row('fearOnRest', t('dh_rule_fear_rest'), t('dh_rule_fear_rest_hint'))}
      ${row('shortRestLimit', t('dh_rule_short_limit'), t('dh_rule_short_limit_hint'))}
    </fieldset>`;
  }

  function partySummary(s) {
    return fill(s.heroes === 1 ? 'dh_party_summary_one' : 'dh_party_summary', { tier: s.tier, n: s.heroes });
  }

  function renderStatus() {
    const s = S();
    const trapped = s.trapped;
    const fdDanger = s.fd >= 25;
    const inBastion = s.phase === 'bastion';
    const canRetreat = s.hexes > 0 && (s.phase === 'roll' || s.phase === 'arrived') && !trapped;
    // BUG-DHF-504: a disabled control says why in visible text, linked by aria-describedby (a title is unreachable by touch and keyboard).
    const retreatWhy = canRetreat ? null : trapped ? 'dh_why_retreat_trapped' : inBastion ? 'dh_why_retreat_bastion' : s.phase === 'retreat' ? 'dh_why_retreat_open' : 'dh_why_retreat_nohex';
    const fdNote = inBastion ? t('dh_fd_resets_note') : t('dh_fd_note');
    const q = s.quests || X.defaultQuests();
    // BUG-DHF-506: the group is named by its caption AND its value ("Forest Difficulty 20"), so entering it says both.
    // BUG-DHF-513: the FD danger state carries a warning sign and a word, not only a colour.
    const counter = (kind, labelKey, value, down, up, lo, hi, cls, flag) => `
        <div class="dh-counter dh-counter--${kind}${cls || ''}" role="group" aria-labelledby="dh-${kind}-label dh-${kind}-val">
          <span class="dh-counter-label" id="dh-${kind}-label">${esc(t(labelKey))}${flag ? ` <span class="dh-counter-flag">${I.warn}<span class="dh-counter-flag-text">${esc(t(flag))}</span></span>` : ''}</span>
          <div class="dh-counter-row">
            <button type="button" class="dh-step-btn" data-dh-act="${kind}-" aria-label="${esc(t(down))}"${typeof value !== 'number' || value <= lo ? ' disabled' : ''}>${I.minus}</button>
            <output class="dh-counter-num" id="dh-${kind}-val" aria-labelledby="dh-${kind}-label dh-${kind}-val">${value}</output>
            <button type="button" class="dh-step-btn" data-dh-act="${kind}+" aria-label="${esc(t(up))}"${typeof value !== 'number' || value >= hi ? ' disabled' : ''}>${I.plus}</button>
          </div>
        </div>`;
    // PD-110: the two counters the Master adjusts all session (and their "?") ride on the hero beside the page title;
    // the expedition tally, the party and the rarer actions are a card under the Wayfinder roll; under the hero only the
    // notes that must not be missed (the help text when asked for, the trapped alarm).
    setRegion('counters', `
        ${counter('fd', 'dh_forest_difficulty', s.fd, 'dh_fd_down', 'dh_fd_up', X.FD_START, X.FD_TRAPPED, (fdDanger ? ' is-danger' : '') + (trapped ? ' is-trapped' : ''), trapped ? 'dh_fd_flag_trapped' : fdDanger ? 'dh_fd_flag_danger' : '')}
        ${counter('fear', 'dh_gm_fear', s.fear, 'dh_fear_down', 'dh_fear_up', 0, X.FEAR_MAX, '')}
        ${counter('heart', 'dh_quest_heart', q.heart, 'dh_quest_heart_down', 'dh_quest_heart_up', 0, X.HEART_START, ' dh-counter--quest' + (q.heart === 0 ? ' is-done' : ''))}
        ${counter('rescue', 'dh_quest_rescue', q.rescue == null ? '–' : q.rescue, 'dh_quest_rescue_down', 'dh_quest_rescue_up', 0, X.RESCUE_MAX, ' dh-counter--quest' + (q.rescue === 0 ? ' is-done' : ''))}
`);
    /* A counter whose number just changed turns over (up for more, down for less), like the countdown tracker. Compared with
     * the value last painted, so a first paint, a reload and an unrelated re-render stay still; the number sits in freshly
     * built markup, so the class plays once. Presentation only. */
    const painted = { fd: s.fd, fear: s.fear, heart: q.heart, rescue: q.rescue };
    Object.keys(painted).forEach(kind => {
      const was = countersPainted[kind], now = painted[kind];
      if (typeof was === 'number' && typeof now === 'number' && was !== now) {
        region('counters')?.querySelector(`#dh-${kind}-val`)?.classList.add(now > was ? 'tick-up' : 'tick-down');
        // Forest Difficulty crossing into danger (25) or the trap (30) is announced once, by a ring pulse around the counter
        // (the text flag and the colour stay: this is only the moment of crossing, never a standing blink).
        if (kind === 'fd' && now > was && now >= 25) {
          const alarm = now >= X.FD_TRAPPED && was < X.FD_TRAPPED ? 'is-alarm-trapped' : was < 25 ? 'is-alarm' : '';
          if (alarm) region('counters')?.querySelector('.dh-counter--fd')?.classList.add(alarm);
        }
      }
      countersPainted[kind] = now;
    });
    setRegion('helpbtn',`<button type="button" class="dh-help-btn" data-dh-act="help-toggle" aria-expanded="${ui.helpOpen}" aria-controls="dh-help" aria-label="${esc(t('dh_help_label'))}">?</button>`);
    const notes = `${ui.helpOpen ? `<div id="dh-help" class="dh-help">
        <p><strong>${esc(t('dh_forest_difficulty'))}.</strong> ${esc(fdNote)}</p>
        <p><strong>${esc(t('dh_gm_fear'))}.</strong> ${esc(t('dh_fear_note'))}</p>
        <p><strong>${esc(t('dh_hexes'))}.</strong> ${esc(t('dh_hexes_note'))}</p>
        <p><strong>${esc(t('dh_quest_heart_full'))}.</strong> ${esc(t('dh_quest_heart_note'))}</p>
        <p><strong>${esc(t('dh_quest_rescue_full'))}.</strong> ${esc(fill('dh_quest_rescue_note', { n: q.rescueStart == null ? '–' : q.rescueStart }))}</p>
      </div>` : ''}${q.heart === 0 ? `<p class="dh-quest-done" role="status"><strong>${esc(t('dh_quest_heart_full'))}.</strong> ${esc(t('dh_quest_heart_done'))}</p>` : ''}${q.rescue === 0 ? `<p class="dh-quest-done" role="status"><strong>${esc(t('dh_quest_rescue_full'))}.</strong> ${esc(fill('dh_quest_rescue_done', { n: q.found == null ? '1d4' : q.found }))}</p>` : ''}${trapped ? `<p class="dh-trapped" role="alert"><strong>${esc(t('dh_trapped_title'))}</strong> ${esc(t('dh_trapped_text'))}</p>` : ''}`;
    setRegion('status', notes);
    const statusEl = region('status');
    if (statusEl) statusEl.hidden = !notes;
    setRegion('campaign', `
      <p class="dh-trail-line"><span class="dh-trail-exp">${esc(t('dh_expedition'))} ${s.expedition}</span>
        <span class="dh-trail-hexes">${esc(t('dh_hexes_short'))}: <output class="dh-mono" aria-label="${esc(t('dh_hexes'))}">${s.hexes}</output></span></p>
      <button type="button" class="dh-party-btn" data-dh-act="party-toggle" aria-expanded="${ui.partyOpen}" aria-controls="dh-party"
              aria-label="${esc(t('dh_party_label'))}: ${esc(partySummary(s))}. ${esc(t('dh_party_edit'))}"><span>${esc(partySummary(s))}</span><span class="dh-party-edit" aria-hidden="true">${esc(t('dh_party_edit'))}</span></button>
      <div id="dh-party" class="dh-party"${ui.partyOpen ? '' : ' hidden'} role="group" aria-label="${esc(t('dh_party_label'))}"></div>
      <div class="dh-campaign-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-dh-act="undo"${s.undo.length ? '' : ' disabled'}>${I.undo}<span>${esc(t('dh_undo'))}</span></button>
        <button type="button" class="btn btn-ghost btn-sm dh-menu-btn" data-dh-act="menu-toggle" aria-expanded="${ui.menuOpen}" aria-controls="dh-menu-panel">${esc(t('dh_expedition_menu'))}</button>
        <button type="button" class="btn btn-ghost btn-sm dh-bastion-btn" data-dh-act="retreat-open"${canRetreat ? ` title="${esc(t('dh_retreat_tip'))}"` : ' disabled aria-describedby="dh-why-retreat"'}>${esc(t('dh_return_bastion'))}</button>
        ${retreatWhy ? whyOff('retreat', retreatWhy) : ''}
      </div>
      ${ui.menuOpen ? `<div id="dh-menu-panel" class="dh-menu-panel">
        <div class="dh-menu-col">
          <h4 class="dh-block-label">${esc(t('dh_menu_resets'))}</h4>
          <button type="button" class="btn btn-ghost btn-sm" data-dh-act="expedition-ask">${esc(t('dh_new_expedition'))}</button>
          <p class="dh-hint">${esc(t('dh_new_expedition_hint'))}</p>
          <button type="button" class="btn btn-danger btn-sm" data-dh-act="campaign-ask">${esc(t('dh_new_campaign'))}</button>
          <p class="dh-hint">${esc(t('dh_new_campaign_hint'))}</p>
          ${confirmBlock()}
        </div>
        <div class="dh-menu-col">${settingsHtml(s)}</div>
      </div>` : ''}`);
    renderParty();
  }

  function renderParty() {
    const s = S();
    const el = region('party');
    if (!el) return;
    const tiers = [1, 2, 3, 4].map(n => `<button type="button" role="radio" class="dh-seg${s.tier === n ? ' is-on' : ''}" aria-checked="${s.tier === n}" data-dh-act="tier" data-dh-value="${n}">${n}</button>`).join('');
    el.innerHTML = `
      <div class="dh-field">
        <span class="dh-field-label" id="dh-tier-label">${esc(t('dh_party_tier'))}</span>
        <div class="dh-segs" role="radiogroup" aria-labelledby="dh-tier-label">${tiers}</div>
      </div>
      <div class="dh-field">
        <span class="dh-field-label" id="dh-heroes-label">${esc(t('dh_heroes'))}</span>
        ${stepper('heroes', s.heroes, t('dh_heroes'), t('dh_heroes_down'), t('dh_heroes_up'), X.HEROES_MIN, X.HEROES_MAX)}
      </div>`;
  }

  /** The roll's one status line. A critical success is ONE badge (the old Success + Critical pair said the same thing twice);
   * every other roll keeps its Success/Failure badge and its Hope/Fear badge. Display only: p.success / p.rolledWith are the model's. */
  function rollBadge(p) {
    if (p.rolledWith === 'critical') return `<span class="dh-badge dh-badge--critical"><span aria-hidden="true">✓</span> ${esc(t('dh_critical'))}</span>`;
    const withWhat = p.rolledWith === 'hope' ? t('dh_with_hope') : t('dh_with_fear');
    return `<span class="dh-badge ${p.success ? 'is-success' : 'is-fail'}"><span aria-hidden="true">${p.success ? '✓' : '✕'}</span> ${esc(p.success ? t('dh_success') : t('dh_failure'))}</span><span class="dh-badge dh-badge--${p.rolledWith}">${esc(withWhat)}</span>`;
  }

  /** The visible "FD", expanded for assistive technology (BUG-DHF-506: every occurrence, not only the roll's). */
  function fdAbbr() {
    const fdName = esc(t('dh_forest_difficulty'));
    return `<abbr title="${fdName}"><span aria-hidden="true">${esc(t('dh_fd_short'))}</span><span class="sr-only">${fdName}</span></abbr>`;
  }
  /** A signed number with the typographic minus (U+2212), as the modifier term already is (BUG-DHF-301). */
  const signed = n => (n < 0 ? '−' + Math.abs(n) : String(n));
  /** "7 + 7 = 14  vs FD 16": the roll, and the Forest Difficulty that roll was actually made against. */
  function mathHtml(r) {
    return `<p class="dh-result-math"><span class="dh-mono">${r.hope} + ${r.fear}${modText(r.modifier)} = <strong>${signed(r.total)}</strong></span>
      <span class="dh-vs">${esc(t('dh_vs'))} ${fdAbbr()} ${r.difficulty}</span></p>`;
  }
  /** Status badges and the event on one wrapping line: "[Failure] [with Fear]  Creature · Hostile adversary". */
  function outcomeLineHtml(r, rule) {
    return `<p class="dh-result-line"><span class="dh-result-badges">${rollBadge(r)}</span>
      <span class="dh-event"><span class="dh-event-cat">${esc(t('dh_cat_' + rule.category))}</span> · <strong>${esc(bi(rule.title))}</strong></span></p>`;
  }
  /** FD and Fear changes together: "Proposed  New hex: FD 16 → 17 · GM Fear 0 → 1". `state` says proposed vs applied. */
  function changesHtml(state, items) {
    return `<p class="dh-changes-line"><span class="dh-changes-state is-${state}">${esc(t('dh_changes_' + state))}</span>${items.map(i => `<span>${i}</span>`).join('')}</p>`;
  }

  /* The three dice wear their picture instead of a caption (the caption stays for screen readers): Hope = the gold d12, Fear = the
   * crimson d12 (the game's own die colours), Modifier = the d6 the rules usually use. Decorative: the input is named by the sr-only text. */
  const DIE_ICON = { hope: 'img/ui/d12-hope.png', fear: 'img/ui/d12-fear.png', modifier: 'img/journey2/dice/d6-3d.png' };
  function dieFields(s, disabled) {
    const face = (k, label) => `<span class="dh-die-face dh-die-face--${k}"><img src="${DIE_ICON[k]}" alt="" width="32" height="32" draggable="false"><span class="sr-only">${esc(label)}</span></span>`;
    const shown = k => (ui.dieInput[k] ? ui.dieInput[k].text : s.dice[k] == null ? '' : s.dice[k]);
    const invalid = k => (ui.dieInput[k] ? ' aria-invalid="true"' : '');
    const dieField = (k, label) => `
      <label class="dh-die dh-die--${k}" for="dh-die-${k}">
        ${face(k, label)}
        <input type="number" id="dh-die-${k}" class="dh-input" inputmode="numeric" min="1" max="12" step="1" data-dh-die="${k}"
               value="${esc(shown(k))}"${disabled}${invalid(k)} aria-describedby="dh-roll-errors">
      </label>`;
    return `<div class="dh-dice">
        ${dieField('hope', t('dh_hope_die'))}
        ${dieField('fear', t('dh_fear_die'))}
        <label class="dh-die dh-die--mod" for="dh-die-mod">
          ${face('modifier', t('dh_modifier'))}
          <input type="number" id="dh-die-mod" class="dh-input" inputmode="numeric" min="${X.MOD_MIN}" max="${X.MOD_MAX}" step="1" data-dh-die="modifier"
                 value="${esc(shown('modifier'))}"${disabled}${invalid('modifier')} aria-describedby="dh-roll-errors">
        </label>
      </div>`;
  }

  function renderRoll() {
    const s = S();
    const title = document.getElementById('dh-roll-title');
    if (title) title.textContent = s.phase === 'retreat' ? t('dh_retreat_title') : s.phase === 'bastion' ? t('dh_bastion_next') : t('dh_wayfinder');
    const rollEl = region('roll');
    if (rollEl) rollEl.classList.toggle('is-arrived', s.phase === 'arrived' && !!s.arrival);   // lets a one-column layout drop the spent dice inputs
    if (s.phase === 'bastion') { setRegion('roll', bastionHtml(s)); return; }
    if (s.phase === 'retreat') {
      const d = s.retreat.danger;
      const q = `<p class="dh-hint dh-hint--lead">${esc(t('dh_retreat_question'))}</p>
        <div class="dh-segs" role="radiogroup" aria-label="${esc(t('dh_retreat_question'))}">
          <button type="button" role="radio" class="dh-seg${d === false ? ' is-on' : ''}" aria-checked="${d === false}" data-dh-act="retreat-danger" data-dh-value="no">${esc(t('dh_retreat_no_danger'))}</button>
          <button type="button" role="radio" class="dh-seg${d === true ? ' is-on' : ''}" aria-checked="${d === true}" data-dh-act="retreat-danger" data-dh-value="yes">${esc(t('dh_retreat_danger'))}</button>
        </div>`;
      setRegion('roll', `${q}${d === true ? `<p class="dh-hint">${esc(t('dh_retreat_group_roll'))}</p>${dieFields(s, '')}` : ''}<div id="dh-preview" aria-live="polite"></div>`);
      renderPreview();
      return;
    }
    const inputsDisabled = (s.phase === 'arrived' && s.arrival) || s.trapped ? ' disabled' : '';
    // Inputs are re-created only when the region is rebuilt for structure (phase/undo); typing patches the preview only.
    setRegion('roll', `${dieFields(s, inputsDisabled)}<div id="dh-preview" aria-live="polite"></div>`);
    renderPreview();
  }

  const modText = m => (m === 0 ? '' : m > 0 ? ` + ${m}` : ` − ${Math.abs(m)}`);

  /** The roll's result comes to rest: the total lands, the badges pop in, and a critical (Hope = Fear) flashes gold once.
   * The preview is rebuilt on every keystroke and every choice, so this runs only when the roll itself (the three dice and
   * the Forest Difficulty it was made against) is not the one already shown — a radio, a language switch or a re-render
   * never replays it. The classes sit on freshly built nodes, so each plays exactly once. Presentation only. */
  function landResult(el, p, quiet, kind) {
    const key = [kind || 'roll', p.hope, p.fear, p.modifier, p.difficulty, p.n].join('/');
    if (key === ui.landedKey) return;
    ui.landedKey = key;
    if (quiet) return;   // the first paint of this panel (a reload, a language switch's fresh view): the result is already there, it does not arrive
    el.querySelector('.dh-result-math strong')?.classList.add('is-landing');
    el.querySelector('.dh-result-badges')?.classList.add('is-landing');
    if (p.rolledWith === 'critical') el.querySelector('.dh-result')?.classList.add('is-critical');
  }

  /** Outcome preview and the Confirm control — re-rendered on every keystroke; the inputs above are untouched. */
  function renderPreview() {
    const el = region('preview');
    if (!el) return;
    const s = S();
    const quiet = !previewPainted;
    previewPainted = true;
    if (s.phase === 'arrived' && s.arrival) {
      patch(el, arrivedHtml(s));
      landResult(el, s.arrival, quiet, 'arrived');
      const m = el.querySelector('.dh-manual');
      if (m) m.addEventListener('toggle', () => { ui.manualOpen = m.open; });
      const d = el.querySelector('#dh-rest-disc');
      if (d) d.addEventListener('toggle', () => { ui.restOpen = d.open; });
      return;
    }
    if (s.phase === 'bastion') { patch(el, ''); return; }
    const retreat = s.phase === 'retreat';
    const cancel = retreat ? `<button type="button" class="btn btn-ghost btn-sm dh-cancel-retreat" data-dh-act="retreat-cancel">${esc(t('dh_retreat_cancel'))}</button>` : '';
    if (retreat && s.retreat.danger === null) { patch(el, `<p class="dh-hint" id="dh-roll-errors">${esc(t('dh_retreat_pick'))}</p>${cancel}`); return; }
    if (retreat && s.retreat.danger === false) {
      patch(el, `<span id="dh-roll-errors"></span><p class="dh-hint">${esc(t('dh_retreat_declare'))}</p>
        <button type="button" class="btn btn-primary dh-confirm-btn" data-dh-act="retreat-declare">${I.arrive}<span>${esc(t('dh_return_bastion'))}</span></button>${cancel}`);
      return;
    }
    const p = previewNow();
    const errs = p.status === 'invalid' ? p.errors.map(e => t('dh_err_' + e.replace('-range', '_range'))) : [];
    const errHtml = errs.length ? `<ul class="dh-errors" id="dh-roll-errors" role="alert">${[...new Set(errs)].map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : '<span id="dh-roll-errors"></span>';
    if (p.status !== 'ok') {
      ui.landedKey = null;   // the next complete roll lands again
      patch(el, `${errHtml}<p class="dh-hint">${esc(t(errs.length ? 'dh_roll_fix' : (retreat ? 'dh_retreat_roll_prompt' : s.trapped ? 'dh_roll_trapped' : 'dh_roll_prompt')))}</p>${cancel}`);
      return;
    }
    const rule = X.OUTCOME_RULES[p.outcome];
    const head = `${errHtml}
      <div class="dh-result is-preview">
        <p class="dh-state"><span class="dh-state-chip is-preview">${esc(t('dh_state_preview'))}</span><span class="dh-state-note">${esc(t(retreat ? 'dh_state_preview_retreat_note' : 'dh_state_preview_note'))}</span></p>
        ${mathHtml(p)}`;
    // A successful Group Roll to retreat: the party gets away.
    if (retreat && p.success) {
      const gain = p.gainsFear && s.settings.fearOnRoll;
      const sim = X.completeRetreat(s, { gainFear: ui.gainFear });
      patch(el, `${head}<p class="dh-result-line"><span class="dh-result-badges">${rollBadge(p)}</span><strong>${esc(t('dh_retreat_escaped'))}</strong></p></div>
        ${gain ? `<div class="dh-changes"><label class="dh-check"><input type="checkbox" data-dh-gainfear${ui.gainFear ? ' checked' : ''}> ${esc(t('dh_gain_fear'))}</label>${sim.ok && sim.state.fear !== s.fear ? changesHtml('proposed', [`${esc(t('dh_gm_fear'))} ${s.fear} → <strong>${sim.state.fear}</strong>`]) : ''}</div>` : ''}
        <button type="button" class="btn btn-primary dh-confirm-btn" data-dh-act="retreat-escape">${I.arrive}<span>${esc(t('dh_return_bastion'))}</span></button>${cancel}`);
      landResult(el, p, quiet);
      return;
    }
    const choices = { penalty: ui.penalty, gainFear: ui.gainFear };
    const sim = retreat ? X.confirmRetreatFailure(s, choices) : X.confirmArrival(s, choices);
    const after = sim.ok ? sim.state : s;
    const choicesHtml = [];
    if (rule.penalty > 0) {
      // PD-101.4 (BUG-DHF-302): the dark omen's "the players choose" is the book's; for the tragic place the book assigns no one,
      // so its legend asserts nothing and the hint says the table decides.
      const playersChoose = p.outcome === 'landmark-fail-fear';
      choicesHtml.push(`<fieldset class="dh-choice" aria-describedby="dh-penalty-who"><legend>${esc(t(playersChoose ? 'dh_penalty_choose' : 'dh_penalty_cost'))}</legend>
        <div class="dh-choice-opts">
        <label><input type="radio" name="dh-penalty" value="fd"${ui.penalty === 'fd' ? ' checked' : ''}> <span>+${rule.penalty} ${fdAbbr()}</span></label>
        <label><input type="radio" name="dh-penalty" value="fear"${ui.penalty === 'fear' ? ' checked' : ''}> +${rule.penalty} ${esc(t('dh_gm_fear'))}</label>
        </div>
        <span class="dh-hint-inline" id="dh-penalty-who">${esc(t(playersChoose ? 'dh_penalty_players_choose' : 'dh_penalty_gm_decides'))}</span>
      </fieldset>`);
    }
    if (p.gainsFear && s.settings.fearOnRoll) {
      choicesHtml.push(`<label class="dh-check"><input type="checkbox" data-dh-gainfear${ui.gainFear ? ' checked' : ''}> ${esc(t('dh_gain_fear'))}</label>`);
    }
    const items = [`${esc(t(retreat ? 'dh_retreat_adjacent' : 'dh_new_hex'))}: ${fdAbbr()} ${s.fd} → <strong>${after.fd}</strong>`];
    if (after.fear !== s.fear) items.push(`${esc(t('dh_gm_fear'))} ${s.fear} → <strong>${after.fear}</strong>`);
    const fdLine = after.trapped ? `<p class="dh-trapped" role="alert"><strong>${esc(t('dh_trapped_title'))}</strong> ${esc(t('dh_trapped_will'))}</p>` : '';
    patch(el, `${head}
        ${outcomeLineHtml(p, rule)}
      </div>
      <div class="dh-changes">${choicesHtml.join('')}${changesHtml('proposed', items)}</div>
      ${fdLine}
      <button type="button" class="btn btn-primary dh-confirm-btn" data-dh-act="${retreat ? 'retreat-fail' : 'confirm'}"${s.trapped ? ' disabled' : ''}>${I.arrive}<span>${esc(t(retreat ? 'dh_retreat_enter_adjacent' : 'dh_confirm_arrival'))}</span></button>
      ${retreat ? `<p class="dh-hint">${esc(t('dh_retreat_failed_hint'))}</p>` : ''}${cancel}`);
    landResult(el, p, quiet);
  }

  function restHtml(s) {
    const a = s.arrival;
    const rule = X.OUTCOME_RULES[a.outcome];
    const policy = rule.rest;
    const limited = s.settings.shortRestLimit && s.shortRests >= 3;
    const canRest = policy !== 'none' && !s.trapped;   // QA-007: no rest while trapped at FD 30
    const whisperOff = policy === 'no-fd-reduction';
    const fearOn = s.settings.fearOnRest;
    const last = s.lastRest;
    const lastLine = last ? `<p class="dh-rest-last" role="status">${esc(fill('dh_rest_result_' + last.kind + (last.fdBy ? '' : '_nofd'), {
      fd: last.fdBy, fear: last.fearBy, d4: last.fearRoll == null ? '–' : last.fearRoll, d2: last.fdRoll == null ? '–' : last.fdRoll, heroes: s.heroes,
    }))}${last.whisper ? '' : ' ' + esc(t('dh_rest_no_whisper'))}${last.whisper && last.fdBy < (last.kind === 'long' ? last.fdRoll + 1 : 1) ? ' ' + esc(t('dh_rest_floor')) : ''}${last.fearCapped ? ' ' + esc(t('dh_rest_capped')) : ''}</p>` : '';
    // The whole Rest section is one closed-by-default disclosure: reading the confirmed scene never means scrolling past rest settings.
    // Its open state is view state (ui.restOpen), so a rest, a re-render or a resize never resets it, and it never touches the campaign.
    return `
      <details class="dh-rest" id="dh-rest-disc"${ui.restOpen ? ' open' : ''}>
        <summary><span class="dh-rest-name">${esc(t('dh_rest'))}</span><span class="dh-rest-sub">${esc(t(canRest ? 'dh_rest_sub' : s.trapped ? 'dh_rest_trapped' : 'dh_rest_none'))}</span></summary>
        <div class="dh-rest-body">
        ${canRest ? `<p class="dh-hint">${esc(t('dh_rest_' + policy))}</p>` : ''}
        ${canRest ? `
        <div class="dh-rest-opts">
          <label class="dh-check"><input type="checkbox" id="dh-rest-whisper"${whisperOff ? ' disabled' : (ui.restWhisper ? ' checked' : '')}> <span>${esc(t('dh_rest_whisper'))}</span></label>
          <label class="dh-check"><input type="checkbox" id="dh-rest-fear"${fearOn ? (ui.restFear ? ' checked' : '') : ' disabled'}> <span>${esc(fill('dh_rest_fear_label', { heroes: s.heroes }))}</span></label>
        </div>
        <div class="dh-rest-btns">
          <button type="button" class="btn btn-ghost" data-dh-act="rest" data-dh-value="short"${limited ? ' disabled aria-describedby="dh-why-rest-short"' : ''}>${esc(t('dh_rest_short'))}</button>
          <button type="button" class="btn btn-ghost" data-dh-act="rest" data-dh-value="long">${esc(t('dh_rest_long'))}</button>
        </div>
        ${limited ? `<p class="dh-hint" id="dh-why-rest-short" role="status">${esc(t('dh_rest_limit_reached'))}</p>` : (s.shortRests > 0 && s.settings.shortRestLimit ? `<p class="dh-hint">${esc(fill('dh_rest_limit_count', { n: s.shortRests }))}</p>` : '')}
        <details class="dh-manual"${ui.manualOpen ? ' open' : ''}><summary>${esc(t('dh_rest_more'))}</summary>
          <p class="dh-hint dh-hint--tight">${esc(t('dh_rest_whisper_hint'))}</p>
          <p class="dh-hint dh-hint--tight">${esc(t('dh_rest_manual'))}</p>
          <div class="dh-manual-row">
            <label class="dh-die"><span class="dh-field-label">${esc(t('dh_rest_manual_fear'))}</span><input type="number" class="dh-input" id="dh-rest-mfear" min="1" max="4" inputmode="numeric" value="${esc(ui.manualFear)}"></label>
            <label class="dh-die"><span class="dh-field-label">${esc(t('dh_rest_manual_fd'))}</span><input type="number" class="dh-input" id="dh-rest-mfd" min="1" max="2" inputmode="numeric" value="${esc(ui.manualFd)}"></label>
          </div>
          <p class="dh-hint dh-hint--tight">${esc(t('dh_rest_manual_hint'))}</p>
        </details>` : ''}
        ${lastLine}
        </div>
      </details>`;
  }

  function arrivedHtml(s) {
    const a = s.arrival;
    const rule = X.OUTCOME_RULES[a.outcome];
    const items = [`${fdAbbr()} ${a.fdBefore} → <strong>${a.fdAfter}</strong>`];
    if (a.fearAfter !== a.fearBefore) items.push(`${esc(t('dh_gm_fear'))} ${a.fearBefore} → <strong>${a.fearAfter}</strong>`);
    if (a.penaltyChoice) items.push(esc(t(a.penaltyChoice === 'fd' ? 'dh_penalty_took_fd' : 'dh_penalty_took_fear')));
    const r = { hope: a.hope, fear: a.fear, modifier: a.modifier, total: a.total, difficulty: a.difficulty, success: a.total >= a.difficulty || a.hope === a.fear, rolledWith: a.rolledWith };
    return `
      <div class="dh-result is-arrived">
        <p class="dh-state"><span class="dh-state-chip is-confirmed">${I.arrive}${esc(t('dh_state_confirmed'))}</span><strong class="dh-arrived-title">${esc(t('dh_arrived_at'))} ${a.n}</strong>${a.viaRetreat ? `<span class="dh-chip dh-chip--warn">${esc(t('dh_via_retreat'))}</span>` : ''}</p>
        ${mathHtml(r)}
        ${outcomeLineHtml(r, rule)}
        ${changesHtml('applied', items)}
      </div>
      <div class="dh-arrived-actions">
        <button type="button" class="btn btn-primary dh-confirm-btn" data-dh-act="next"${s.trapped ? ' disabled' : ''}>${I.dice}<span>${esc(t('dh_next_traversal'))}</span></button>
        <button type="button" class="btn btn-ghost dh-scene-link" data-dh-act="to-scene">${I.down}<span>${esc(t('dh_view_scene'))}</span></button>
      </div>
      ${restHtml(s)}`;
  }

  /** The workspace panel while the party is in Bastion: one clear next move. The recap of what carries over is the scene card's. */
  function bastionHtml(s) {
    return `
      <p class="dh-hint dh-hint--lead">${esc(t('dh_bastion_text'))}</p>
      <button type="button" class="btn btn-primary dh-confirm-btn" data-dh-act="expedition-yes">${I.dice}<span>${esc(t('dh_start_expedition'))}</span></button>`;
  }

  /** Bastion as a deliberate pause between expeditions (not an empty dashboard): what the last expedition came to, what carries over,
   * and — apart, in the danger style — the one reset that does not. */
  function bastionSceneHtml(s) {
    const tile = (num, label, note) => `<div class="dh-tile"><span class="dh-tile-num dh-mono">${esc(num)}</span><span class="dh-tile-label">${esc(label)}</span>${note ? `<span class="dh-tile-note">${esc(note)}</span>` : ''}</div>`;
    return `
      <div class="dh-bastion">
        <p class="dh-kicker">${esc(t('dh_bastion_kicker'))}</p>
        <h3 class="dh-scene-title">${esc(t('dh_in_bastion'))}</h3>
        <p class="dh-scene-summary">${esc(fill('dh_bastion_recap', { n: s.expedition }))}</p>
        <div class="dh-tiles">
          ${tile(String(s.hexes), t('dh_hexes'), fill('dh_bastion_expedition', { n: s.expedition }))}
          ${tile(String(s.fear), t('dh_gm_fear'), t('dh_bastion_fear_kept'))}
          ${tile(String(s.fd) + ' → 15', t('dh_forest_difficulty'), t('dh_bastion_fd_reset'))}
        </div>
        <div class="dh-danger">
          <div><strong>${esc(t('dh_new_campaign'))}</strong><p class="dh-hint dh-hint--tight">${esc(t('dh_new_campaign_hint'))}</p></div>
          <button type="button" class="btn btn-danger btn-sm" data-dh-act="campaign-ask">${esc(t('dh_new_campaign'))}</button>
        </div>
        ${ui.confirm === 'campaign' && !ui.menuOpen ? confirmBlock() : ''}
      </div>`;
  }

  /* ---------- scene ---------- */

  /* The environment's own text is rendered by the shared card renderer (deps.renderEnvText), after the region's
   * markup is in place: damage read at the Party Tier (or the GM's override), every check DC replaced by the current
   * Forest Difficulty (PD-100). Nothing is copied into state or written back to the catalogue. */
  let pendingText = [];
  function featureHtml(f, env) {
    const idx = pendingText.push({ env, text: bi(f.description) }) - 1;
    return `<div class="dh-feature">
      <p class="dh-feature-head"><span class="dh-ftype dh-ftype--${esc(f.type)}">${esc(t('feature_' + f.type))}</span> <strong>${esc(bi(f.name))}</strong></p>
      <div class="dh-feature-text" data-dh-text="${idx}"></div>
    </div>`;
  }
  function fillPendingText() {
    const s = S();
    const tier = X.envReadTier(s);
    // QA-011: the DCs in the text are the FD of the staged hex — for a previewed roll the value it will have once entered (+1),
    // the same number the scene's FD chip shows — never the FD the Wayfinder roll itself was made against.
    const fd = X.sceneFd(s).fd;
    pendingText.forEach((p, i) => {
      const node = host && host.querySelector(`[data-dh-text="${i}"]`);
      if (node) deps.renderEnvText(node, p.env, p.text, tier, fd);
    });
    pendingText = [];
  }

  function envTierControl(s) {
    const cur = s.envTier;
    const btn = (value, label, on) => `<button type="button" role="radio" class="dh-seg dh-seg--sm${on ? ' is-on' : ''}" aria-checked="${on}" data-dh-act="env-tier" data-dh-value="${value}">${esc(label)}</button>`;
    return `<div class="dh-envtier"><span class="dh-field-label" id="dh-envtier-label">${esc(t('dh_env_tier'))}</span>
      <div class="dh-segs" role="radiogroup" aria-labelledby="dh-envtier-label">${btn('auto', t('dh_env_tier_party') + ' ' + s.tier, !cur)}${[1, 2, 3, 4].map(n => btn(n, String(n), cur === n)).join('')}</div></div>`;
  }

  function ruleBlock(outcome) {
    const rule = X.OUTCOME_RULES[outcome];
    return `<section class="dh-rule" aria-labelledby="dh-rule-h">
      <h4 id="dh-rule-h" class="dh-block-label">${esc(t('dh_rule_label'))}</h4>
      <p class="dh-rule-title">${esc(bi(rule.title))}${rule.countdown ? ` <span class="dh-chip dh-chip--countdown">${esc(t('dh_countdown'))} ${esc(rule.countdown)}</span>` : ''}</p>
      <p class="dh-rule-text">${esc(bi(rule.rule))}</p>
    </section>`;
  }


  /** The hero's artwork identity is the TRAVEL OUTCOME (the OUTCOME_RULES id, the one classification), never the environment, so
   * "New scene" cannot change it. The twelve future illustrations key off `data-outcome` on the hero; no valid outcome, no attribute. */
  function syncHeroOutcome() {
    const hero = region('hero');
    if (!hero) return;
    const outcome = stageOutcome();
    if (outcome) hero.dataset.outcome = outcome; else delete hero.dataset.outcome;
    // The banner is derived from the same staged outcome (preview, arrival, Undo and reload all go through stageOutcome()); it is
    // only rebuilt when the picture itself changes, so typing a die never reloads or flashes it. No entry: the placeholder label.
    // No outcome yet (a new campaign, a new traversal): one picture drawn at random from the pool, kept until an outcome is staged
    // so typing a die never swaps it; the next idle stretch draws again. It is scenery only — `data-outcome` stays unset.
    if (outcome) idleArtId = null;
    else if (!idleArtId) { const ids = Object.keys(DarkheartArt.OUTCOMES); idleArtId = ids[Math.floor(Math.random() * ids.length)]; }
    const art = DarkheartArt.outcomeArt(outcome || idleArtId);
    const slot = hero.querySelector('.dh-hero-art');
    const id = art ? art.id : '';
    if (!slot || slot.dataset.art === id) return;
    slot.dataset.art = id;
    slot.classList.toggle('has-art', !!art);
    slot.innerHTML = art ? heroPictureHtml(art) : heroPlaceholderHtml();
    // BUG-DHF-510 (PD-105.1): a banner that fails to load shows the placeholder label, never the browser's broken-image icon,
    // and no other picture is swapped in. The slot keeps its key, so the same failed file is not requested again.
    const img = slot.querySelector('img');
    if (img) img.addEventListener('error', () => { if (slot.dataset.art !== id) return; slot.classList.remove('has-art'); slot.innerHTML = heroPlaceholderHtml(); }, { once: true });
  }
  let idleArtId = null;
  const heroPlaceholderHtml = () => `<span class="dh-hero-label">${esc(t('dh_art_placeholder'))}</span>`;
  /** Decorative (the rule text beside it says everything): empty alt, real dimensions reserved, the crop's focal point per picture. */
  function heroPictureHtml(art) {
    return `<picture><source type="image/avif" srcset="${esc(art.avifSrcset)}" sizes="100vw">`
      + `<img class="dh-hero-img" src="${esc(art.src)}" alt="" width="${art.width}" height="${art.height}" decoding="async" fetchpriority="low" style="object-position:${esc(art.position)}"></picture>`;
  }

  /** The note beside a source feature that names its own adversaries while this dashboard builds the encounter itself (`encounter.sourceRoster`). */
  function rosterNoteHtml(scene) {
    return scene.encounter && scene.encounter.sourceRoster
      ? `<p class="dh-roster-note"><span class="dh-chip dh-chip--countdown">${esc(t('dh_roster_chip'))}</span><span>${esc(t('dh_roster_note'))}</span></p>` : '';
  }

  /** Ids of the adversaries the encounter below currently lists, for a derived scene whose outcome brings participants: a source
   * feature that names a DIFFERENT creature is adapted (never shown as an instruction that contradicts the roster). */
  function rosterIds(scene, outcome) {
    if (!scene.derived || DarkheartSuitability.PARTICIPANT_OUTCOMES.indexOf(outcome) === -1 || !deps.adversaries().length) return [];
    const s = S();
    const r = DarkheartComposer.encounterFor({ scene, outcome, tier: s.tier, heroes: s.heroes, difficulty: s.difficulty, seed: s.scene.encounter.seed, locked: s.scene.encounter.locked, gmTheme: s.scene.encounter.gmTheme, ctx: data.ctx });
    return r.status === 'blocked' ? [] : r.adversaries.map(a => a.id);
  }

  /** A source feature the scene does not apply as written: one adapted line in its place; the original wording sits under Source and adaptation. */
  function adaptedFeatureHtml(a) {
    return `<div class="dh-feature dh-feature--adapted">
      <p class="dh-feature-head"><span class="dh-ftype dh-ftype--${esc(a.feature.type)}">${esc(t('feature_' + a.feature.type))}</span> <strong>${esc(bi(a.feature.name))}</strong> <span class="dh-chip dh-chip--adapted">${esc(t('dh_adapted_chip'))}</span></p>
      <p class="dh-feature-text">${esc(t('dh_adapted_actors'))} <span class="dh-hint-inline">${esc(t('dh_adapted_names'))} ${esc(a.actors.map(id => { const adv = deps.adversaries().find(x => x.id === id); return adv ? bi(adv.name) : id; }).join(', '))}.</span></p>
    </div>`;
  }
  function adaptedSourceHtml(adapted) {
    if (!adapted.length) return '';
    return `<div class="dh-src-adapted"><h5 class="dh-block-label">${esc(t('dh_src_adapted_h'))}</h5>
      ${adapted.map(a => `<blockquote class="dh-src-quote"><p class="dh-feature-head"><strong>${esc(bi(a.feature.name))}</strong></p><p><span class="dh-field-label">${esc(t('dh_src_orig'))}</span> ${esc(bi(a.feature.description))}</p></blockquote>`).join('')}
    </div>`;
  }

  /** The scene's GM Guidance (PD-104): short, optional, outcome-specific suggestions from DarkheartGuidance, with any authored
   * advice for this scene's outcome (`entry.guidance`) kept in the same block. */
  function shownFeatures(scene, env, outcome) {
    if (scene.derived) {
      const p = DarkheartSuitability.featurePlan(env, outcome, deps.adversaries(), rosterIds(scene, outcome));
      return p.active.length ? p.active : (env.features || []);
    }
    const parts = DarkheartComposer.sceneParts(scene, env);
    return parts.whole ? (env.features || []) : parts.features;
  }
  function guidanceHtml(scene, env, outcome, entry) {
    const profile = (data.profiles || {})[scene.envId];
    const role = DarkheartNpc.roleForOutcome(outcome);
    const npc = role && role !== 'neutral-creature' ? S().scene.npc.value : null;
    const g = DarkheartGuidance.guidanceFor({ outcome, env, profile, npc, features: shownFeatures(scene, env, outcome) });
    const authored = entry.guidance ? `
        <p class="dh-gm-authored">${esc(bi(entry.guidance.text))}</p>
        <p class="dh-adjust">${entry.guidance.adjust.map(a => `<span class="dh-chip">${esc(t('dh_adjust_' + a))}</span>`).join(' ')}</p>` : '';
    if (!g && !authored) return '';
    const items = g ? g.items.map(i => `<li><span class="dh-gm-label">${esc(bi(i.label))}</span><span class="dh-gm-text">${esc(bi(i.text))}</span></li>`).join('') : '';
    return `<section class="dh-guidance dh-gm" aria-labelledby="dh-guid-h">
        <h4 id="dh-guid-h" class="dh-block-label">${esc(t('dh_guidance_label'))} <span class="dh-chip">${esc(t('dh_gm_optional'))}</span></h4>
        ${g ? `<p class="dh-hint dh-hint--tight">${esc(bi(g.intro))}</p>` : ''}
        ${items ? `<ul class="dh-gm-list">${items}</ul>` : ''}${authored}
      </section>`;
  }
  function renderGuidance() {
    const slot = host && host.querySelector('#dh-gm');
    const outcome = stageOutcome();
    if (!slot || !outcome || data.status !== 'ready') return;
    const cur = currentScene(outcome);
    const env = cur.scene && deps.environments().find(e => e.id === cur.scene.envId);
    const entry = cur.scene && DarkheartComposer.sceneEntry(cur.scene, outcome);
    if (env && entry) slot.innerHTML = guidanceHtml(cur.scene, env, outcome, entry);
  }

  function renderScene() {
    syncHeroOutcome();
    const outcome = stageOutcome();
    const s = S();
    const el = region('scene');
    if (!el) return;
    const sf = outcome ? X.sceneFd(s) : null;
    const scenePeek = outcome && data.status === 'ready' ? currentScene(outcome).scene : null;
    const roster = scenePeek ? rosterIds(scenePeek, outcome) : [];
    const sig = [outcome, s.phase, data.status, deps.lang(), s.tier, s.envTier, s.scene.sceneId, s.scene.seed, sf && sf.fd, s.expedition, roster.join(','), s.phase === 'bastion' ? [s.fd, s.fear, s.hexes, ui.confirm, ui.menuOpen].join() : ''].join('|');
    // Typing a die re-renders the scene region; an unchanged scene is left alone, so its picture and text never flash or reflow.
    if (sig === ui.sceneSig && el.firstChild) return;
    ui.sceneSig = sig;
    if (!outcome) {
      if (s.phase === 'bastion') { setRegion('scene', bastionSceneHtml(s)); return; }
      const msg = s.phase === 'retreat' ? 'dh_scene_retreat' : 'dh_scene_waiting';
      setRegion('scene', `<div class="dh-empty"><div class="dh-empty-mark" aria-hidden="true"><img src="${DIE_ICON.hope}" alt="" width="48" height="48" draggable="false"><img src="${DIE_ICON.fear}" alt="" width="48" height="48" draggable="false"><img src="${DIE_ICON.modifier}" alt="" width="48" height="48" draggable="false"></div><p>${esc(t(msg))}</p></div>`);
      return;
    }
    if (data.status === 'loading') { setRegion('scene', `${ruleBlock(outcome)}<p class="dh-hint" role="status">${esc(t('dh_scenes_loading'))}</p>`); return; }
    if (data.status === 'error') {
      setRegion('scene', `${ruleBlock(outcome)}<div class="dh-nomatch" role="alert"><p>${esc(t('dh_scenes_error'))}</p><button type="button" class="btn btn-ghost btn-sm" data-dh-act="retry">${esc(t('dh_retry'))}</button></div>`);
      return;
    }
    const cur = currentScene(outcome);
    if (!cur.scene) {
      setRegion('scene', `${ruleBlock(outcome)}<div class="dh-nomatch"><p><strong>${esc(t('dh_nomatch_title'))}</strong></p><p>${esc(t('dh_nomatch_text'))}</p></div>`);
      return;
    }
    const scene = cur.scene;
    const env = deps.environments().find(e => e.id === scene.envId);
    if (!env) { setRegion('scene', `${ruleBlock(outcome)}<div class="dh-nomatch" role="alert"><p>${esc(t('dh_scenes_error'))}</p></div>`); return; }
    const entry = DarkheartComposer.sceneEntry(scene, outcome);
    const parts = DarkheartComposer.sceneParts(scene, env);
    const rule = X.OUTCOME_RULES[outcome];
    const pool = DarkheartComposer.eligibleScenes(data.selectable, outcome).length;
    const matchLabel = t('dh_match_' + scene.match);
    pendingText = [];
    // A derived scene shows the whole environment, with any feature that would contradict the participants adapted (PD-104).
    const plan = scene.derived ? DarkheartSuitability.featurePlan(env, outcome, deps.adversaries(), roster) : null;
    const features = plan ? plan.active : parts.whole ? (env.features || []) : parts.features;
    const featureList = features.map(f => featureHtml(f, env)).join('') + (plan ? plan.adapted.map(adaptedFeatureHtml).join('') : '');
    const profile = (data.profiles || {})[scene.envId];
    const suitRule = DarkheartSuitability.OUTCOME_RULES[outcome];
    const fitTags = scene.derived && profile && suitRule ? (profile.tags || []).filter(tg => suitRule.any === '*' || suitRule.any.indexOf(tg) !== -1) : [];
    const lore = parts.whole && env.lore ? `<p class="dh-lore">${esc(bi(env.lore))}</p>` : '';
    const fdLine = fill(sf.pending ? 'dh_fd_on_arrival' : 'dh_fd_checks_now', { fd: sf.fd, tier: X.envReadTier(s) })
      + (sf.pending && rule.penalty > 0 ? ' ' + fill('dh_fd_may_rise', { n: rule.penalty }) : '');
    const adaptation = entry.adaptation ? `
      <section class="dh-adapt" aria-labelledby="dh-adapt-h">
        <h4 id="dh-adapt-h" class="dh-block-label">${esc(t('dh_adapted_label'))}</h4>
        <p>${esc(bi(entry.adaptation.summary))}</p>
        <ul class="dh-adapt-changes">${entry.adaptation.changes.map(c => `<li><span class="dh-change-src">${esc(t('dh_source_says'))}: “${esc(c.source)}”</span><span class="dh-change-new">${esc(t('dh_use_instead'))}: ${esc(bi(c.adapted))}</span></li>`).join('')}</ul>
      </section>` : '';
    const guidance = '<div id="dh-gm">' + guidanceHtml(scene, env, outcome, entry) + '</div>';
    const leftOut = !parts.whole && parts.leftOut.length ? `<p class="dh-hint"><strong>${esc(t('dh_left_out'))}:</strong> ${esc(parts.leftOut.map(n => { const f = (env.features || []).find(x => x.name && x.name.en === n); return f ? bi(f.name) : n; }).join(', '))}</p>` : '';
    /* A different scene is dealt onto the table (a new roll, Regenerate): the scene area arrives with one short settle. The
     * same scene repainting (a language switch, a Forest Difficulty change, a die typed) and the first paint stay still. */
    const dealt = lastScenePainted !== null && lastScenePainted !== scene.id;
    lastScenePainted = scene.id;
    if (dealt) {
      el.classList.remove('is-dealt');
      void el.offsetWidth;
      el.classList.add('is-dealt');
      el.addEventListener('animationend', () => el.classList.remove('is-dealt'), { once: true });
    }
    setRegion('scene', `
      <header class="dh-scene-head">
        <div class="dh-scene-headtext">
          <p class="dh-kicker"><span class="dh-chip dh-chip--${rule.category}">${esc(t('dh_cat_' + rule.category))}</span></p>
          <h3 class="dh-scene-title">${esc(bi(entry.framing.title))}</h3>
        </div>
        <div class="dh-scene-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-dh-act="scene-regen"${pool > 1 ? ` title="${esc(t('dh_regen_scene_tip'))}"` : ' disabled aria-describedby="dh-why-scene-regen"'}>${I.refresh}<span>${esc(t('dh_regen_scene'))}</span></button>
          <a class="btn btn-ghost btn-sm" href="${esc(deps.envHref(env.id))}">${esc(t('dh_open_env'))}</a>
        </div>
      </header>
      ${pool > 1 ? '' : whyOff('scene-regen', 'dh_regen_scene_one', 'dh-why-off--scene')}
      <div class="dh-scene-meta">
        <p class="dh-scene-sub"><span class="dh-chip">${esc(matchLabel)}</span><span class="dh-scene-env">${esc(bi(env.name))}</span>${env.source ? `<span class="dh-source">${esc(env.source)}</span>` : ''}</p>
        ${fitTags.length ? `<p class="dh-fit"><span class="dh-field-label">${esc(t('dh_suit_because'))}</span> ${fitTags.map(tg => `<span class="dh-chip dh-chip--fit">${esc(bi(DarkheartSuitability.TAG_LABELS[tg]))}</span>`).join(' ')}</p>` : ''}
      </div>
      <p class="dh-scene-summary">${esc(bi(entry.framing.summary))}</p>
      ${cur.cycled || ui.cycled === outcome + '|' + scene.id ? `<p class="dh-hint dh-pool-cycled">${esc(t('dh_pool_cycled'))}</p>` : ''}
      ${ruleBlock(outcome)}
      ${DarkheartNpc.roleForOutcome(outcome) ? '<section id="dh-npc" class="dh-npc-card" aria-label="' + esc(t('dh_npc_title')) + '" hidden></section>' : ''}
      <section class="dh-features${features.length > 1 ? ' is-multi' : ''}" aria-labelledby="dh-feat-h">
        <h4 id="dh-feat-h" class="dh-block-label">${esc(t('dh_features_label'))}</h4>
        <p class="dh-fd-note"><span class="dh-chip dh-chip--countdown"><span>${fdAbbr()} ${sf.fd}</span></span><span>${esc(fdLine)}</span></p>
        ${rosterNoteHtml(scene)}
        ${lore}
        <div class="dh-feature-list">${featureList}</div>
      </section>
      ${guidance}
      <details class="dh-src"><summary>${esc(t('dh_src_adapt'))}</summary>
        <div class="dh-src-body">
          <p class="dh-hint dh-hint--tight">${esc(t('dh_src_from'))} <strong>${esc(bi(env.name))}</strong>${env.source ? ` · ${esc(env.source)}` : ''}. ${esc(t('dh_src_untouched'))}</p>
          ${leftOut}${plan ? adaptedSourceHtml(plan.adapted) : ''}${adaptation}
          ${envTierControl(s)}
        </div>
      </details>`);
    const d = el.querySelector('.dh-src');
    if (d) { d.open = !!ui.srcOpen; d.addEventListener('toggle', () => { ui.srcOpen = d.open; }); }
    fillPendingText();
    renderNpc();      // the NPC card lives inside the scene card, right after the rule, so it is rebuilt with it
  }

  /* ---------- NPC ---------- */

  const AVATAR = {
    round: '', pointed: '<path d="M18 30 8 24l7 12zM46 30l10-6-7 12z" />', beard: '<path d="M22 38c2 14 18 14 20 0-4 4-16 4-20 0z" class="dh-av-hair"/>',
    curls: '<circle cx="24" cy="20" r="5" class="dh-av-hair"/><circle cx="32" cy="17" r="5" class="dh-av-hair"/><circle cx="40" cy="20" r="5" class="dh-av-hair"/>',
    bigears: '<ellipse cx="14" cy="30" rx="7" ry="4" transform="rotate(-18 14 30)"/><ellipse cx="50" cy="30" rx="7" ry="4" transform="rotate(18 50 30)"/>',
    tusks: '<path d="M26 40l-2 7 5-4zM38 40l2 7-5-4z" class="dh-av-tusk"/>',
    horns: '<path d="M22 19c-8-2-10-10-6-14 0 6 4 9 8 10zM42 19c8-2 10-10 6-14 0 6-4 9-8 10z" class="dh-av-horn"/>',
    cat: '<path d="M19 22 17 8l11 8zM45 22l2-14-11 8z"/>',
    wings: '<ellipse cx="14" cy="34" rx="9" ry="14" class="dh-av-wing" transform="rotate(-20 14 34)"/><ellipse cx="50" cy="34" rx="9" ry="14" class="dh-av-wing" transform="rotate(20 50 34)"/>',
    antlers: '<path d="M24 18 20 6M20 6l-6 2M20 6l4-3M40 18l4-12M44 6l6 2M44 6l-4-3" class="dh-av-antler"/>',
    cap: '<path d="M16 24c0-12 10-16 16-16s16 4 16 16z" class="dh-av-cap"/>',
    shell: '<path d="M10 56c0-16 10-22 22-22s22 6 22 22z" class="dh-av-shell"/>',
  };
  /* Backdrops for the portrait: the site's own washes, picked by the generated NPC's own seed and palette, so one NPC always has one look. */
  const AVATAR_GROUNDS = ['var(--ink-raised)', 'color-mix(in srgb, var(--teal) 30%, var(--ink-raised))', 'color-mix(in srgb, var(--hope) 16%, var(--ink-raised))', 'color-mix(in srgb, var(--fear) 24%, var(--ink-raised))'];
  function avatarSvg(npc) {
    const c = DarkheartNpc.paletteColors(npc.avatar.palette);
    const feat = AVATAR[npc.avatar.shape] || '';
    const ground = AVATAR_GROUNDS[((npc.seed || 0) + (npc.avatar.palette || 0)) % AVATAR_GROUNDS.length];
    return `<svg class="dh-avatar-svg" viewBox="0 0 64 64" role="img" aria-label="${esc(bi(npc.name))}" style="--av-skin:${c.skin};--av-shade:${c.shade};--av-ground:${ground}">
      <defs><clipPath id="dh-av-clip"><circle cx="32" cy="32" r="30"/></clipPath></defs>
      <g clip-path="url(#dh-av-clip)">
        <rect width="64" height="64" class="dh-av-bg"/>
        <g class="dh-av-feat">${feat}</g>
        <path d="M8 64c2-14 12-18 24-18s22 4 24 18z" class="dh-av-body"/>
        <circle cx="32" cy="29" r="12" class="dh-av-head"/>
        <circle cx="27.5" cy="28" r="1.5" class="dh-av-eye"/><circle cx="36.5" cy="28" r="1.5" class="dh-av-eye"/>
      </g>
      <circle cx="32" cy="32" r="30" class="dh-av-ring"/>
    </svg>`;
  }

  /** The ancestry's name from the current table by id: a saved or locked NPC keeps the spelling it was rolled with,
   * so a corrected translation would otherwise never reach it. Falls back to the stored name. */
  function ancestryName(npc) {
    const a = npc.ancestry || {};
    const cur = DarkheartNpc.ANCESTRIES.find(x => x.id === a.id);
    return cur ? cur.name : a;
  }

  /** The ancestry's representative portrait (not this individual's likeness), chosen by the ancestry id alone; null keeps the SVG
   * silhouette. Decorative: the ancestry name sits beside it as text. */
  function portraitHtml(npc) {
    const art = DarkheartArt.portraitArt(npc.ancestry && npc.ancestry.id);
    return art ? `<img class="dh-avatar-img" src="${esc(art.src)}" srcset="${esc(art.srcset)}" alt="" width="${art.size}" height="${art.size}" decoding="async">` : '';
  }

  function renderNpc() {
    const s = S();
    const outcome = s.scene.outcome && stageOutcome() === s.scene.outcome ? s.scene.outcome : null;
    const role = DarkheartNpc.roleForOutcome(outcome);
    const slot = region('npc');
    if (!slot) return;
    if (!role) { slot.innerHTML = ''; slot.hidden = true; return; }
    slot.hidden = false;
    const npc = s.scene.npc.value;
    const heading = `<h3 class="dh-panel-title">${esc(t('dh_npc_title'))} <span class="dh-chip">${esc(t('dh_npc_role_' + role))}</span></h3>`;
    if (!npc) {
      setRegion('npc', `${heading}<p class="dh-hint">${esc(t('dh_npc_optional'))}</p>
        <button type="button" class="btn btn-ghost btn-sm" data-dh-act="npc-make">${esc(t('dh_npc_make'))}</button>`);
      return;
    }
    const locked = s.scene.npc.locked;
    renderGuidance();      // the NPC's situation decides where the guidance puts them
    setRegion('npc', `
      ${heading}
      <div class="dh-npc">
        ${(portrait => portrait ? `<div class="dh-avatar has-portrait">${portrait}</div>` : `<div class="dh-avatar">${avatarSvg(npc)}</div>`)(portraitHtml(npc))}
        <div class="dh-npc-id">
          <p class="dh-npc-name">${esc(bi(npc.name))}</p>
          <p class="dh-npc-anc"><span class="dh-chip">${esc(bi(ancestryName(npc)))}</span></p>
        </div>
      </div>
      <blockquote class="dh-quote"><p>${deps.lang() === 'ru' ? '«' : '“'}${esc(bi(npc.line))}${deps.lang() === 'ru' ? '»' : '”'}</p></blockquote>
      <dl class="dh-npc-facts">
        <div><dt class="dh-field-label">${esc(t('dh_npc_look'))}</dt><dd>${esc(bi(npc.look))}</dd></div>
        <div><dt class="dh-field-label">${esc(t('dh_npc_need'))}</dt><dd>${esc(bi(npc.need))}</dd></div>
      </dl>
      <div class="dh-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-dh-act="npc-regen"${locked ? ' disabled aria-describedby="dh-why-npc-regen"' : ''}>${I.refresh}<span>${esc(t('dh_npc_regen'))}</span></button>
        <button type="button" class="btn btn-ghost btn-sm dh-lock${locked ? ' is-on' : ''}" data-dh-act="npc-lock" aria-pressed="${locked}">${locked ? I.lock : I.unlock}<span>${esc(t(locked ? 'dh_locked' : 'dh_lock'))}</span></button>
        ${locked ? whyOff('npc-regen', 'dh_why_npc_locked') : ''}
      </div>`);
  }

  /* ---------- encounter ---------- */

  function advName(a) { return bi(a.name); }

  /** The roster as a set of adversaries and quantities, ignoring order: two seeds that deal the same set are the same encounter. */
  const rosterSig = r => r.adversaries.map(a => a.id + ':' + a.quantity).sort().join('|');
  const ENC_SEED_PROBES = 12;
  /** The nearest later seed that deals a genuinely different roster (what "New encounter" will show), or null when the pool has no alternative. */
  function nextDistinctEncSeed(s, outcome, scene, current) {
    const base = s.scene.encounter.seed;
    const args = seed => ({ scene, outcome, tier: s.tier, heroes: s.heroes, difficulty: s.difficulty, seed, locked: s.scene.encounter.locked, gmTheme: s.scene.encounter.gmTheme, ctx: data.ctx });
    const now = rosterSig(current);
    for (let k = 1; k <= ENC_SEED_PROBES; k++) {
      const r = DarkheartComposer.encounterFor(args(base + k));
      if (r.status !== 'blocked' && rosterSig(r) !== now) return base + k;
    }
    return null;
  }

  function renderEncounter() {
    const el = region('encounter');
    const s = S();
    const outcome = s.scene.outcome && stageOutcome() === s.scene.outcome ? s.scene.outcome : null;
    if (!outcome || data.status !== 'ready') { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const cur = currentScene(outcome);
    const catalogReady = deps.adversaries().length > 0;
    const heading = `<h3 class="dh-panel-title">${esc(t('dh_enc_title'))}</h3>`;
    if (!cur.scene) { el.innerHTML = `${heading}<p class="dh-hint">${esc(t('dh_enc_nomatch'))}</p>`; return; }
    if (!catalogReady) { el.innerHTML = `${heading}<p class="dh-hint" role="alert">${esc(t('dh_enc_catalog_error'))}</p>`; return; }
    const r = DarkheartComposer.encounterFor({
      scene: cur.scene, outcome, tier: s.tier, heroes: s.heroes, difficulty: s.difficulty,
      seed: s.scene.encounter.seed, locked: s.scene.encounter.locked, gmTheme: s.scene.encounter.gmTheme, ctx: data.ctx,
    });
    if (r.status === 'blocked') { el.innerHTML = `${heading}<p class="dh-hint" role="alert">${esc(t('dh_enc_blocked'))}</p>`; return; }
    const posture = r.combat;
    const postureNote = `<p class="dh-hint dh-hint--tight">${esc(t('dh_enc_posture_' + posture))}</p>${cur.scene.encounter && cur.scene.encounter.sourceRoster ? `<p class="dh-hint dh-hint--tight dh-hint--source">${esc(t('dh_enc_source_hint'))}</p>` : ''}`;
    el.classList.remove('dh-card--slim');
    if (posture === 'none' && !r.adversaries.length) {
      el.classList.add('dh-card--slim');
      patch(el, `<div class="dh-slim"><h3 class="dh-panel-title">${esc(t('dh_enc_title'))}</h3>${postureNote}</div>`);
      return;
    }
    const diff = ['easier', 'standard', 'harder'].map(d => `<button type="button" role="radio" class="dh-seg${s.difficulty === d ? ' is-on' : ''}" aria-checked="${s.difficulty === d}" data-dh-act="difficulty" data-dh-value="${d}">${esc(t('dh_diff_' + d))}</button>`).join('');
    const bp = r.battlePoints;
    const mods = bp.modifiers.filter(m => m.applied).map(m => `${esc(t('dh_mod_' + m.id.replace(/-/g, '_')))} ${m.value > 0 ? '+' : '−'}${Math.abs(m.value)}`);
    const over = bp.spent > bp.available;
    const fillPct = bp.available > 0 ? Math.max(0, Math.min(100, Math.round(bp.spent / bp.available * 100))) : 0;
    const lockedIds = new Set(s.scene.encounter.locked.map(l => l.id));
    const canRegen = nextDistinctEncSeed(s, outcome, cur.scene, r) != null;
    const rows = r.adversaries.map(a => `
      <li class="dh-adv${a.locked ? ' is-locked' : ''}">
        <span class="dh-adv-qty dh-mono">${a.quantity}×</span>
        <span class="dh-adv-main"><strong>${esc(advName(a))}</strong>
          <span class="dh-adv-meta"><span class="dh-chip">${esc(t('adversary_type_' + a.role))}</span><span class="dh-chip">${esc(t('dh_tier'))} ${a.tier}</span>${a.crossTier ? `<span class="dh-chip dh-chip--warn">${esc(t('dh_cross_tier'))}</span>` : ''}${a.minionGroups ? `<span class="dh-chip">${esc(t('dh_minion_group'))} ×${a.minionGroups}</span>` : ''}</span></span>
        <span class="dh-adv-cost" title="${esc(t('dh_bp'))}"><strong class="dh-mono">${esc(fmt(a.lineCost))}</strong> <span class="dh-adv-cost-unit">${esc(t('dh_bp_unit'))}</span></span>
        <button type="button" class="dh-icon-toggle${lockedIds.has(a.id) ? ' is-on' : ''}" data-dh-act="adv-lock" data-dh-value="${esc(a.id)}" data-dh-qty="${a.quantity}" aria-pressed="${lockedIds.has(a.id)}" aria-label="${esc(t(lockedIds.has(a.id) ? 'dh_unlock_adv' : 'dh_lock_adv'))}: ${esc(advName(a))}">${lockedIds.has(a.id) ? I.lock : I.unlock}</button>
      </li>`).join('');
    // Balance warnings stay in view; explanations of the pool (who was left out, why a pick) go behind "Why these adversaries".
    const KEEP = ['cross-tier-used', 'variety-limits'];
    const shown = r.warnings.filter(w => w.severity === 'warning' || KEEP.includes(w.code));
    const quiet = r.warnings.filter(w => !(w.severity === 'warning' || KEEP.includes(w.code)));
    const warnings = shown.map(w => `<li class="is-warn"><span aria-hidden="true">⚠</span> ${esc(bi(w.text))}</li>`).join('');
    const supported = r.builder.entries;
    const names = supported.map(e => e.name);
    const url = names.length ? deps.fcgUrl(bi(cur.scene.outcomes.find(o => o.outcome === outcome).framing.title), names) : null;
    // The engine's reason already opens with the adversary's name; the bold name is the view's, so it is not said twice.
    const reasonOf = a => { const text = bi(a.reason), lead = advName(a) + ': '; return text.startsWith(lead) ? text.slice(lead.length) : text; };
    const whyLines = r.adversaries.map(a => `<li><strong>${esc(advName(a))}:</strong> ${esc(reasonOf(a))}</li>`)
      .concat(r.reasoning.filter(x => x.code === 'budget' || x.code === 'minion-group').map(x => `<li>${esc(bi(x.text))}</li>`))
      .concat(quiet.map(w => `<li>${esc(bi(w.text))}</li>`)).join('');
    const entryWiring = DarkheartComposer.sceneEntry(cur.scene, outcome).encounter;
    const sceneThemes = entryWiring ? entryWiring.themes : (cur.scene.encounter && cur.scene.encounter.themes) || [];
    const affinityThemes = (data.ctx.affinity && data.ctx.affinity.themes) || {};
    const chosen = s.scene.encounter.gmTheme;
    // A scene with no adversary theme offers an explicit, optional choice instead of picking enemies itself.
    const themePicker = !sceneThemes.length && posture !== 'none' ? `
      <div class="dh-theme" role="group" aria-label="${esc(t('dh_gm_theme'))}">
        <span class="dh-field-label">${esc(t('dh_gm_theme'))}</span>
        <p class="dh-hint dh-hint--tight">${esc(t(chosen ? 'dh_gm_theme_chosen' : 'dh_gm_theme_hint'))}</p>
        <div class="dh-theme-chips">${Object.keys(affinityThemes).filter(id => id !== 'neutral').map(id => `<button type="button" class="dh-chip-btn${chosen === id ? ' is-on' : ''}" aria-pressed="${chosen === id}" data-dh-act="gm-theme" data-dh-value="${chosen === id ? '' : esc(id)}">${esc(bi(affinityThemes[id].name))}</button>`).join('')}</div>
      </div>` : '';
    const body = `
      <div class="dh-enc-bar">
        <div class="dh-segs" role="radiogroup" aria-label="${esc(t('dh_difficulty'))}">${diff}</div>
        <div class="dh-bp${over ? ' is-over' : ''}" role="group" aria-label="${esc(t('dh_bp'))}">
          <span class="dh-bp-num dh-mono"><strong>${esc(fmt(bp.spent))}</strong> / ${esc(fmt(bp.available))} <span class="dh-bp-label">${esc(t('dh_bp_unit'))}</span></span>
          <span class="dh-bp-bar" aria-hidden="true"><span style="width:${fillPct}%"></span></span>
          <span class="dh-bp-detail">${esc(t('dh_bp_base'))} ${bp.baseBudget}${mods.length ? ' · ' + mods.join(' · ') : ''}</span>
        </div>
      </div>
      ${themePicker}
      ${rows ? `<ul class="dh-advs">${rows}</ul>` : `<p class="dh-hint">${esc(t('dh_enc_none'))}</p>`}
      ${warnings ? `<ul class="dh-warnings">${warnings}</ul>` : ''}
      ${whyLines ? `<details class="dh-why"><summary>${esc(t('dh_enc_why'))}</summary><ul>${whyLines}</ul></details>` : ''}
      <div class="dh-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-dh-act="enc-regen"${canRegen ? '' : ' disabled aria-describedby="dh-why-enc-regen"'}>${I.refresh}<span>${esc(t('dh_enc_regen'))}</span></button>
        ${url ? `<a class="btn btn-ghost btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${I.external}<span>${esc(t('dh_fcg'))}</span></a>` : ''}
        ${canRegen ? '' : whyOff('enc-regen', 'dh_enc_regen_none')}
      </div>
      ${url && supported.some(e => e.quantity > 1) ? `<p class="dh-hint">${esc(t('dh_fcg_qty_note'))}</p>` : ''}`;
    if (posture === 'recommended') patch(el, `${heading}${postureNote}${body}`);
    else {
      // Optional / prepared: never forced — one slim row until the Master asks for it.
      el.classList.toggle('dh-card--slim', !ui.encOpen);
      patch(el, `<details class="dh-opt"${ui.encOpen ? ' open' : ''}><summary><span class="dh-opt-title">${esc(t('dh_enc_title'))}</span><span class="dh-opt-sub">${esc(t('dh_enc_optional_summary'))}</span></summary>${postureNote}${body}</details>`);
      const d = el.querySelector('details');
      if (d) d.addEventListener('toggle', () => { ui.encOpen = d.open; el.classList.toggle('dh-card--slim', !d.open); });
    }
  }
  const fmt = n => BattlePoints.formatBP(n);

  /* ---------- history ---------- */

  function renderHistory() {
    const s = S();
    const item = e => e.kind === 'bastion'
      ? `<li><span class="dh-mono">#${e.n}</span> ${esc(t('dh_log_bastion'))} <span class="dh-hint-inline">${fdAbbr()} ${e.fd}</span></li>`
      : `<li><span class="dh-mono">#${e.n}</span> ${esc(bi(X.OUTCOME_RULES[e.outcome].title))}${e.kind === 'retreat-failed' ? ` <span class="dh-chip dh-chip--warn">${esc(t('dh_via_retreat'))}</span>` : ''} <span class="dh-hint-inline">${fdAbbr()} ${e.fd}</span></li>`;
    const items = s.log.slice().reverse().map(item).join('');
    setRegion('history', `<details class="dh-hist"><summary>${esc(t('dh_history'))} (${s.log.length})</summary>${items ? `<ol class="dh-log">${items}</ol>` : `<p class="dh-hint">${esc(t('dh_history_empty'))}</p>`}</details>`);
    const d = region('history').querySelector('details');
    if (d) { d.open = !!ui.histOpen; d.addEventListener('toggle', () => { ui.histOpen = d.open; }); }
  }

  /* ---------------- commands ---------------- */

  function apply(res, opts) {
    if (!res.ok) { announce(res.reason); return false; }
    deps.set(res.state);
    if (opts && opts.restructure) renderAll(); else renderAll();
    return true;
  }
  function announce(reason) {
    const key = { 'no-rest-here': 'dh_rest_none', 'long-rest-required': 'dh_rest_limit_reached', trapped: 'dh_trapped_text', 'cannot-retreat-now': 'dh_retreat_unavailable', 'no-hex-yet': 'dh_retreat_unavailable' }[reason];
    if (key) deps.toast(t(key), 'info');
  }

  /** PD-110: the left rail may scroll on its own when the Expedition card's panels open; bring the opened panel into view. */
  function revealInRail(sel) { const el = host && host.querySelector(sel); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }

  /** One column (<= 900px): the Expedition card is the page's last block, so what its buttons change in the roll can be screens above the
   * finger. Brings the roll back when its top is out of sight; on two columns it is beside the button already. */
  function revealRoll() {
    const el = region('roll');
    if (!el || !window.matchMedia('(max-width: 900px)').matches) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) el.scrollIntoView({ block: 'start' });
  }

  /** In one column the Expedition card is the page's last block (PD-110). It really stands there, so Tab and a screen reader meet the
   * page in the order the eye does; on two columns it is under the roll. Moved only when the width crosses 900px. */
  function placeCampaign() {
    if (!window.matchMedia) return;
    oneColumn = window.matchMedia('(max-width: 900px)');
    oneColumn.addEventListener('change', syncCampaignPlace);
    syncCampaignPlace();
  }
  function syncCampaignPlace() {
    const card = host && host.querySelector('#dh-campaign');
    const home = host && host.querySelector(oneColumn && oneColumn.matches ? '.dh-layout' : '.dh-side');
    if (!card || !home || card.parentNode === home) return;
    const focused = card.contains(document.activeElement) ? document.activeElement : null;
    home.appendChild(card);
    if (focused) focused.focus({ preventScroll: true });
  }

  function focusCancel() { const b = host && host.querySelector('[data-dh-act="confirm-no"]'); if (b) b.focus(); }
  /** BUG-DHF-303: Cancel hands focus back to the very control that asked (the menu's New expedition / New campaign, or the
   * Bastion card's New campaign), falling back to the Expedition… toggle. */
  function focusAsker(kind, from) {
    if (!host) return;
    const scope = from === 'bastion' ? '.dh-bastion ' : '#dh-menu-panel ';
    const b = host.querySelector(`${scope}[data-dh-act="${kind}-ask"]`) || host.querySelector('.dh-menu-btn');
    if (b) b.focus();
  }
  function cancelConfirm() {
    const kind = ui.confirm, from = ui.confirmFrom;
    ui.confirm = null; ui.confirmFrom = null; ui.sceneSig = '';
    renderStatus(); renderScene();
    focusAsker(kind, from);
  }

  function act(name, value, el) {
    const s = S();
    switch (name) {
      case 'tier': return apply(X.setParty(s, { tier: Number(value) }));
      case 'heroes-': return apply(X.setParty(s, { heroes: s.heroes - 1 }));
      case 'heroes+': return apply(X.setParty(s, { heroes: s.heroes + 1 }));
      case 'difficulty': return apply(X.setParty(s, { difficulty: value }));
      case 'env-tier': return apply(X.setEnvTier(s, value === 'auto' ? null : Number(value)));
      case 'fd-': return apply(X.adjustFd(s, -1));
      case 'fd+': return apply(X.adjustFd(s, 1));
      case 'fear-': return apply(X.adjustFear(s, -1));
      case 'fear+': return apply(X.adjustFear(s, 1));
      // PD-111: the Master moves a quest countdown (a clue, or a correction); reaching 0 on the search rolls the 1d4 Wallwatchers found.
      case 'heart-': return apply(X.adjustQuest(s, 'heart', -1));
      case 'heart+': return apply(X.adjustQuest(s, 'heart', 1));
      case 'rescue-': return apply(X.adjustQuest(s, 'rescue', -1, { found: deps.rollDie(4) }));
      case 'rescue+': return apply(X.adjustQuest(s, 'rescue', 1));
      case 'undo': {
        // BUG-DHF-305: an Undo that keeps the composition (a counter correction or a rest) keeps its open panels and typed dice too.
        const keepUi = X.undoKeepsComposition(s) ? { dieInput: ui.dieInput, penalty: ui.penalty, gainFear: ui.gainFear, npcOpen: ui.npcOpen, encOpen: ui.encOpen, cycled: ui.cycled } : {};
        ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }, keepUi);
        const kept = X.undoKeepsComposition(s);
        const undone = apply(X.undo(s));
        if (undone && !kept) revealRoll();   // the restored roll may be screens above the button
        return undone;
      }
      case 'help-toggle': ui.helpOpen = !ui.helpOpen; return renderStatus();
      case 'party-toggle': ui.partyOpen = !ui.partyOpen; renderStatus(); if (ui.partyOpen) revealInRail('#dh-party'); return;
      case 'menu-toggle': ui.menuOpen = !ui.menuOpen; if (!ui.menuOpen) ui.confirm = null; ui.sceneSig = ''; renderStatus(); renderScene(); if (ui.menuOpen) revealInRail('#dh-menu-panel'); return;
      // QA-008: the prompt takes focus on the safer action (Cancel), and Cancel hands it back to the control that asked.
      case 'expedition-ask': ui.confirm = 'expedition'; ui.confirmFrom = 'menu'; ui.menuOpen = true; renderStatus(); focusCancel(); return;
      case 'campaign-ask': ui.confirm = 'campaign'; ui.confirmFrom = el && el.closest('.dh-bastion') ? 'bastion' : 'menu'; ui.sceneSig = ''; renderStatus(); renderScene(); focusCancel(); return;
      case 'confirm-no': return cancelConfirm();
      case 'expedition-yes': ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }); { const ok = apply(X.startExpedition(s)); if (ok) revealRoll(); return ok; }
      case 'campaign-yes': ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }); return apply(X.newCampaign(s));
      // BUG-DHF-507: the retreat panel opens above the (now disabled) button, so focus moves into it; Cancel brings it back.
      case 'retreat-open': { ui.menuOpen = false; const ok = apply(X.beginRetreat(s)); if (ok) { focusIn('#dh-roll [role="radio"][tabindex="0"]'); revealRoll(); } return ok; }
      case 'retreat-cancel': { const ok = apply(X.cancelRetreat(s)); if (ok) focusIn('[data-dh-act="retreat-open"]'); return ok; }
      case 'retreat-danger': return apply(X.setRetreatDanger(s, value === 'yes'));
      case 'retreat-declare': case 'retreat-escape': {
        const res = X.completeRetreat(s, { gainFear: ui.gainFear });
        if (res.ok) { ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }); deps.set(res.state); renderAll(); focusRegion('preview'); } else announce(res.reason);
        return res.ok;
      }
      case 'retreat-fail': {
        const res = X.confirmRetreatFailure(s, { penalty: ui.penalty, gainFear: ui.gainFear });
        if (res.ok) { ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }); deps.set(res.state); renderAll(); focusRegion('preview'); } else announce(res.reason);
        return res.ok;
      }
      case 'confirm': {
        const res = X.confirmArrival(s, { penalty: ui.penalty, gainFear: ui.gainFear });
        if (res.ok) { deps.set(res.state); ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }); renderAll(); focusRegion('preview'); }
        else announce(res.reason);
        return res.ok;
      }
      case 'next': { const res = X.nextTraversal(s); if (res.ok) { deps.set(res.state); ui = Object.assign(freshUi(), { histOpen: ui.histOpen, partyOpen: ui.partyOpen }); renderAll(); const first = host.querySelector('#dh-die-hope'); if (first) first.focus(); } return res.ok; }
      case 'rest': {
        const q = id => host.querySelector(id);
        const manual = (el, lo, hi) => { const n = el && el.value.trim() !== '' ? Number(el.value) : NaN; return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
        const roll = n => deps.rollDie(n);
        const res = X.rest(s, {
          kind: value,
          whisper: !!(q('#dh-rest-whisper') && q('#dh-rest-whisper').checked),
          gainFear: !!(q('#dh-rest-fear') && q('#dh-rest-fear').checked),
          fearRoll: manual(q('#dh-rest-mfear'), 1, 4) || roll(4),
          fdRoll: manual(q('#dh-rest-mfd'), 1, 2) || roll(2),
        });
        if (res.ok) { ui.manualFear = ''; ui.manualFd = ''; }
        return apply(res);
      }
      case 'gm-theme': {
        const enc = Object.assign({}, s.scene.encounter, { gmTheme: value || null });
        deps.set(X.setScene(s, Object.assign({}, s.scene, { encounter: enc })).state);
        return renderEncounter();
      }
      case 'scene-regen': return regenScene();
      case 'npc-make': makeNpc(false); return renderAll();
      case 'npc-regen': makeNpc(true); return renderNpc();
      case 'npc-lock': {
        const n = s.scene.npc;
        deps.set(X.setScene(s, Object.assign({}, s.scene, { npc: Object.assign({}, n, { locked: !n.locked }) })).state);
        return renderNpc();
      }
      case 'enc-regen': {
        // Only a seed that really changes the roster: never a reshuffle of the same adversaries, never a no-op press.
        const outcome = s.scene.outcome && stageOutcome() === s.scene.outcome ? s.scene.outcome : null;
        const cur = outcome ? currentScene(outcome) : null;
        if (!cur || !cur.scene) return false;
        const now = DarkheartComposer.encounterFor({ scene: cur.scene, outcome, tier: s.tier, heroes: s.heroes, difficulty: s.difficulty, seed: s.scene.encounter.seed, locked: s.scene.encounter.locked, gmTheme: s.scene.encounter.gmTheme, ctx: data.ctx });
        const seed = nextDistinctEncSeed(s, outcome, cur.scene, now);
        if (seed == null) return false;
        deps.set(X.setScene(s, Object.assign({}, s.scene, { encounter: Object.assign({}, s.scene.encounter, { seed }) })).state);
        renderEncounter(); return renderScene();
      }
      case 'adv-lock': {
        const list = s.scene.encounter.locked;
        const has = list.some(l => l.id === value);
        const next = has ? list.filter(l => l.id !== value) : list.concat([{ id: value, quantity: Number(el.dataset.dhQty) || 1 }]).slice(0, 8);
        deps.set(X.setScene(s, Object.assign({}, s.scene, { encounter: Object.assign({}, s.scene.encounter, { locked: next }) })).state);
        renderEncounter(); return renderScene();
      }
      case 'to-scene': return goToScene();
      case 'retry': return deps.retryData().then(load);
      default: return false;
    }
  }

  function regenScene() {
    const s = S();
    const outcome = stageOutcome();
    if (!outcome || data.status !== 'ready') return;
    const shown = s.scene.sceneId;
    const dealt = Object.assign({}, s.scene.dealt);
    if (shown) dealt[outcome] = (dealt[outcome] || []).filter(id => id !== shown).concat([shown]);
    // Only the scene changes: the roll, the NPC and the adversary locks stay as they are.
    const scene = Object.assign({}, s.scene, { seed: (s.scene.seed || 0) + 1, dealt, sceneId: null });
    deps.set(X.setScene(s, scene).state);
    renderAll();
  }

  /** Moves the reader to the scene card: a view-only jump (no state, no regeneration). Smooth only when the user has not asked for reduced
   * motion; css `scroll-margin-top` keeps the sticky header off the destination; focus moves there without a second scroll. */
  function goToScene() {
    const el = region('scene');
    if (!el) return false;
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
    return true;
  }

  function focusIn(sel) { const b = host && host.querySelector(sel); if (b && !b.disabled) b.focus({ preventScroll: true }); }
  function focusRegion(id) { const el = region(id); if (el) { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } }

  /* ---------------- events ---------------- */

  /** QA-002: another tab may have saved the expedition since this one last read it. Adopt the stored state before acting on a
   * stale screen; true means the page changed under the user, so the press is dropped and the fresh state is shown. */
  function adoptStored(announceIt) {
    if (!deps || typeof deps.refresh !== 'function') return false;
    const adopted = deps.refresh();
    if (!adopted) return false;
    ui.dieInput = {};
    renderAll();
    if (announceIt && adopted !== 'recovered') deps.toast(t('dh_synced_other_tab'), 'info');   // 'recovered': the storage warning was already shown
    return true;
  }

  function bindEvents() {
    onStorage = e => { if (e.key === null || e.key === deps.storageKey) adoptStored(true); };
    onFocus = () => { if (document.visibilityState !== 'hidden') adoptStored(true); };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    onClick = e => {
      const btn = e.target.closest('[data-dh-act]');
      if (!btn || !host.contains(btn) || btn.disabled) return;
      e.preventDefault();
      if (adoptStored(true)) return;
      act(btn.dataset.dhAct, btn.dataset.dhValue, btn);
      // A control that was rebuilt under the pointer keeps keyboard focus (steppers, tier, toggles), unless the action moved focus on purpose.
      if (!document.contains(btn) && host && (document.activeElement === document.body || !host.contains(document.activeElement))) {
        const v = btn.dataset.dhValue;
        const again = host.querySelector(`[data-dh-act="${btn.dataset.dhAct}"]${v != null ? `[data-dh-value="${v}"]` : ''}`);
        if (again && !again.disabled) again.focus({ preventScroll: true });
      }
    };
    onKey = e => {
      // BUG-DHF-502: the inline reset prompt is an alertdialog, so Tab and Shift+Tab cycle between its two buttons.
      const dlg = e.target.closest && e.target.closest('.dh-confirm');
      if (e.key === 'Tab' && dlg) {
        const btns = [...dlg.querySelectorAll('button:not(:disabled)')];
        const i = btns.indexOf(e.target);
        if (btns.length && i !== -1) { e.preventDefault(); btns[(i + (e.shiftKey ? btns.length - 1 : 1)) % btns.length].focus(); }
        return;
      }
      // BUG-DHF-508: a segmented role="radio" control follows the radio-group pattern — arrows move AND select, wrapping.
      const radio = e.target.closest && e.target.closest('[role="radio"]');
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (radio && (dir || e.key === 'Home' || e.key === 'End')) {
        const group = radio.closest('[role="radiogroup"]');
        const radios = group ? [...group.querySelectorAll('[role="radio"]:not(:disabled)')] : [];
        const i = radios.indexOf(radio);
        if (i === -1) return;
        e.preventDefault();
        const next = radios[e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : (i + dir + radios.length) % radios.length];
        next.focus();
        if (next.getAttribute('aria-checked') !== 'true') next.click();
        return;
      }
      if (e.key !== 'Escape') return;
      if (ui.confirm && !ui.menuOpen) { cancelConfirm(); return; }
      if (ui.menuOpen) { ui.menuOpen = false; ui.confirm = null; ui.confirmFrom = null; ui.sceneSig = ''; renderStatus(); renderScene(); const b = host.querySelector('.dh-menu-btn'); if (b) b.focus(); }
    };
    onInput = e => {
      if (adoptStored(true)) return;
      const el = e.target;
      if (el.matches('[data-dh-die]')) {
        const k = el.dataset.dhDie;
        // A number field reports '' for text it cannot parse; badInput tells that apart from a cleared field.
        const read = el.validity && el.validity.badInput ? { value: k === 'modifier' ? 0 : null, error: 'whole' } : X.readDieInput(k, el.value);
        if (read.error) ui.dieInput[k] = { text: el.value, error: read.error }; else delete ui.dieInput[k];
        if (read.error) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
        const res = X.setDice(S(), { [k]: read.value });
        if (res.ok && JSON.stringify(res.state.dice) !== JSON.stringify(S().dice)) deps.set(res.state);
        syncComposition();
        renderPreview();
        const sig = ui.sceneSig;
        renderScene();               // rebuilds (with its NPC and GM Guidance) only when the scene itself changed
        if (ui.sceneSig !== sig) renderEncounter();
      } else if (el.matches('[data-dh-gainfear]')) { ui.gainFear = el.checked; renderPreview(); }
      else if (el.id === 'dh-rest-mfear') ui.manualFear = el.value;
      else if (el.id === 'dh-rest-mfd') ui.manualFd = el.value;
    };
    onChange = e => {
      if (adoptStored(true)) return;
      if (e.target.matches('input[name="dh-penalty"]')) { ui.penalty = e.target.value; renderPreview(); }
      else if (e.target.matches('[data-dh-setting]')) { const res = X.setSettings(S(), { [e.target.dataset.dhSetting]: e.target.checked }); deps.set(res.state); renderAll(); }
      else if (e.target.id === 'dh-rest-whisper') ui.restWhisper = e.target.checked;
      else if (e.target.id === 'dh-rest-fear') ui.restFear = e.target.checked;
    };
    host.addEventListener('click', onClick);
    host.addEventListener('keydown', onKey);
    host.addEventListener('input', onInput);
    host.addEventListener('change', onChange);
  }

  /* ---------------- mount ---------------- */

  async function load() {
    data = { status: 'loading' };
    renderAll();
    const token = mountToken;
    try {
      const loaded = await deps.loadData();
      if (token !== mountToken) return;
      data = Object.assign({ status: 'ready' }, loaded);
    } catch (err) {
      if (token !== mountToken) return;
      data = { status: 'error' };
    }
    renderAll();
  }

  function mount(el, dependencies) {
    // BUG-DHF-309: a re-render of the page in place (the RU/EN switch re-renders the whole route) is not a new visit: open
    // panels, typed rest dice, pending choices and the idle picture stay. Leaving the route unmounts, so a later visit starts fresh.
    const remount = !!host && host === el && !!ui;
    const keptUi = remount ? Object.assign(ui, { sceneSig: '' }) : null;
    unmount();
    host = el;
    deps = dependencies;
    ui = keptUi || freshUi();
    if (!remount) { idleArtId = null; previewPainted = false; lastScenePainted = null; Object.keys(countersPainted).forEach(k => delete countersPainted[k]); }
    mountToken += 1;
    host.innerHTML = `
      <div class="dh-page">
        <header id="dh-hero" class="dh-hero">
          <div class="dh-hero-art" aria-hidden="true">${heroPlaceholderHtml()}</div>
          <div class="dh-hero-bar">
            <h2 class="dh-title">${esc(t('dh_title'))}</h2>
            <div id="dh-counters" class="dh-hero-counters" role="group" aria-label="${esc(t('dh_status_label'))}"></div>
            <div id="dh-helpbtn" class="dh-help-slot"></div>
          </div>
        </header>
        <div id="dh-status" class="dh-notes" hidden></div>
        <div class="dh-layout">
          <aside class="dh-side">
            <section class="dh-card dh-roll" aria-labelledby="dh-roll-h">
              <h3 id="dh-roll-h" class="dh-panel-title"><span id="dh-roll-title">${esc(t('dh_wayfinder'))}</span></h3>
              <div id="dh-roll"></div>
            </section>
            <section id="dh-campaign" class="dh-card dh-campaign" aria-label="${esc(t('dh_campaign_label'))}"></section>
          </aside>
          <div class="dh-main">
            <section id="dh-scene" class="dh-card dh-scene" aria-live="polite" aria-label="${esc(t('dh_scene_label'))}"></section>
            <div class="dh-tools">
              <section id="dh-encounter" class="dh-card dh-enc-card" hidden></section>
            </div>
            <div id="dh-history"></div>
          </div>
        </div>
      </div>`;
    bindEvents();
    placeCampaign();
    // PD-110: the sticky rail's height feeds its `top` (css/darkheart.css), so a rail taller than the window sticks by its bottom
    // instead of needing a scrollbar of its own.
    const rail = host.querySelector('.dh-side');
    if (rail && typeof ResizeObserver === 'function') {
      railObserver = new ResizeObserver(entries => { for (const e of entries) rail.style.setProperty('--dh-rail-h', Math.ceil(e.borderBoxSize && e.borderBoxSize[0] ? e.borderBoxSize[0].blockSize : e.contentRect.height) + 'px'); });
      railObserver.observe(rail);
    }
    renderAll();
    load();
  }

  function unmount() {
    if (!host) return;
    mountToken += 1;
    host.removeEventListener('click', onClick);
    host.removeEventListener('keydown', onKey);
    host.removeEventListener('input', onInput);
    host.removeEventListener('change', onChange);
    if (railObserver) { railObserver.disconnect(); railObserver = null; }
    if (oneColumn) { oneColumn.removeEventListener('change', syncCampaignPlace); oneColumn = null; }
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onFocus);
    host = null; deps = null;
  }

  return { mount, unmount };
})();
