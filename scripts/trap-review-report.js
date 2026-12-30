#!/usr/bin/env node
/* ============================================================
   Bacchus's Atlas — trap-review-report.js
   Read-only aid for data/environment-traps.json (PD-144/PD-145). It prints what a person needs to read
   to link a new trap or a new environment; it never scores, suggests a winner or writes the file.

     node scripts/trap-review-report.js               what is not linked yet, and how often each trap is offered
     node scripts/trap-review-report.js --trap <id>   the trap, then every environment with its current list
     node scripts/trap-review-report.js --env <id>    the environment, then every trap, then similar places and their lists

   Used by /add-trap and /add-environment (step 9b). Rules for choosing: docs/data-contracts/traps.md.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const TrapMatch = require('../js/trap-match.js');

const ROOT = path.join(__dirname, '..');
const load = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const cut = (text, n) => { const s = String(text || '').replace(/\s+/g, ' '); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

function envLine(env, list) {
  const names = (env.features || []).map(f => f.name.en).join(', ');
  return `${env.id} | T${env.tier} ${env.type} ${(env.biomes || []).join('/')} | ${env.name.en}: ${cut(env.lore && env.lore.en, 170)} | ${cut(names, 110)} | -> ${list && list.length ? list.join(', ') : '-'}`;
}
const trapLine = (trap, uses) => `${trap.id} | T${trap.tier} ${trap.type} | ${trap.name.en}: ${cut(trap.description.en, 200)} | trigger: ${trap.triggers.map(x => x.text.en).join(' / ')} | offered by ${uses}`;

function stats(map, base, environments) {
  const uses = Object.fromEntries(base.traps.map(t => [t.id, 0]));
  Object.values(map.environments).forEach(list => list.forEach(id => { if (id in uses) uses[id]++; }));
  return {
    uses,
    unlisted: environments.filter(e => !Object.prototype.hasOwnProperty.call(map.environments, e.id)).map(e => e.id),
    unreviewed: base.traps.filter(t => !(map.reviewed_traps || []).includes(t.id)).map(t => t.id),
  };
}

/** Places whose ambience profile shares the most tags: precedents to stay consistent with, never a reason by themselves. */
function similar(env, environments, profiles, count = 10) {
  const own = profiles[env.id] || env.biomes || [];
  const tagsOf = e => profiles[e.id] || e.biomes || [];
  return environments.filter(e => e.id !== env.id)
    .map(e => ({ env: e, shared: tagsOf(e).filter(tag => own.includes(tag)).length }))
    .filter(x => x.shared > 1).sort((a, b) => b.shared - a.shared).slice(0, count).map(x => x.env);
}

function main(argv) {
  const environments = load('data/environments.json').environments;
  const base = load('data/traps.json');
  const map = load('data/environment-traps.json');
  const { uses, unlisted, unreviewed } = stats(map, base, environments);
  const arg = name => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1] || ''; };

  const trapId = arg('--trap');
  if (trapId !== null) {
    const trap = base.traps.find(t => t.id === trapId);
    if (!trap) { console.error(`Unknown trap "${trapId}".`); return 1; }
    const high = TrapMatch.HIGH_TIER_TRAPS.includes(trapId);
    console.log(trapLine(trap, uses[trapId]));
    trap.features.forEach(f => console.log(`  ${f.type}: ${f.name.en}. ${f.description.en.replace(/\n/g, ' ')}`));
    console.log(`  tells: ${trap.tells.en.join(' ')}`);
    if (high) console.log(`  only environments of Tier ${TrapMatch.HIGH_TIER_MIN} or higher`);
    const pool = environments.filter(e => !high || e.tier >= TrapMatch.HIGH_TIER_MIN);
    const size = e => (map.environments[e.id] || []).length;
    for (const [title, fits] of [
      ['No trap yet', e => size(e) === 0],
      ['Has a trap: add this one only if it is just as good, replace if it is clearly better', e => size(e) > 0],
    ]) {
      const rows = pool.filter(fits);
      console.log(`\n== ${title} (${rows.length})`);
      rows.forEach(e => console.log(envLine(e, map.environments[e.id])));
    }
    return 0;
  }

  const envId = arg('--env');
  if (envId !== null) {
    const env = environments.find(e => e.id === envId);
    if (!env) { console.error(`Unknown environment "${envId}".`); return 1; }
    console.log(envLine(env, map.environments[envId]));
    (env.features || []).forEach(f => console.log(`  ${f.type}: ${f.name.en}. ${f.description.en.replace(/\n/g, ' ')}`));
    console.log(`\n== Traps (${base.traps.length})`);
    base.traps.filter(t => env.tier >= TrapMatch.HIGH_TIER_MIN || !TrapMatch.HIGH_TIER_TRAPS.includes(t.id)).forEach(t => console.log(trapLine(t, uses[t.id])));
    console.log('\n== Similar places and what they offer (precedents, not a reason)');
    similar(env, environments, load('data/ambience.json').environments).forEach(e => console.log(envLine(e, map.environments[e.id])));
    return 0;
  }

  console.log(`Environments without a line: ${unlisted.length ? unlisted.join(', ') : 'none'}`);
  console.log(`Traps not weighed against the environments yet: ${unreviewed.length ? unreviewed.join(', ') : 'none'}`);
  console.log('\nOffered by:');
  Object.entries(uses).sort((a, b) => b[1] - a[1]).forEach(([id, n]) => console.log(`${String(n).padStart(4)}  ${id}`));
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { stats, similar };
