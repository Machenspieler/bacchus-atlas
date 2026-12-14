#!/usr/bin/env node
/* ============================================================
   Bacchus's Atlas — ambience-report.js
   Read-only maintenance report for data/ambience.json (PD-124). It never writes.
   Lists, per channel, videos that are neither a listed recording nor in `skipped`
   (new uploads to classify) and listed/skipped ids the channel no longer has.

   Needs a local yt-dlp; not a CI step (the site and the build never touch YouTube).
     node scripts/ambience-report.js [--yt-dlp <path-to-yt-dlp>]
   Default: yt-dlp from PATH, else ~/tools/yt-dlp/yt-dlp(.exe).
   ============================================================ */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function findYtDlp(argv) {
  const i = argv.indexOf('--yt-dlp');
  if (i >= 0 && argv[i + 1]) return argv[i + 1];
  const local = path.join(os.homedir(), 'tools', 'yt-dlp', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  return fs.existsSync(local) ? local : 'yt-dlp';
}

function main() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ambience.json'), 'utf8'));
  const exe = findYtDlp(process.argv.slice(2));
  let problems = 0;
  for (const [key, ch] of Object.entries(data.channels)) {
    let entries;
    try {
      const out = execFileSync(exe, ['--flat-playlist', '--skip-download', '-J', `https://www.youtube.com/${ch.handle}/videos`], { maxBuffer: 1 << 28 });
      entries = JSON.parse(out.toString('utf8')).entries || [];
    } catch (err) {
      console.error(`${ch.name}: could not read the channel (${err.code || err.message}).`);
      process.exitCode = 2;
      continue;
    }
    const live = new Map(entries.map(e => [e.id, e]));
    const known = new Set([...data.tracks, ...data.skipped].filter(x => x.ch === key).map(x => x.id));
    const fresh = entries.filter(e => !known.has(e.id));
    const gone = [...known].filter(id => !live.has(id));
    console.log(`${ch.name}: ${entries.length} videos, ${fresh.length} new, ${gone.length} no longer on the channel.`);
    fresh.forEach(e => console.log(`  NEW   ${e.id}  ${e.title}  (${Math.round((e.duration || 0) / 60)} min)`));
    gone.forEach(id => console.log(`  GONE  ${id}`));
    problems += fresh.length + gone.length;
  }
  console.log(problems ? `\n${problems} to review: classify new videos into tracks (tags) or skipped, drop what is gone.` : '\nNothing to review.');
}

if (require.main === module) main();
