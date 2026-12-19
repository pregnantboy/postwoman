// Progress dashboard for the owner: reads docs/rewrite/backlog.md and git log, writes docs/rewrite/dashboard.html.
// Run with `pnpm dashboard` at the end of every story (tasks.md). No dependencies.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../', import.meta.url);
const md = readFileSync(new URL('docs/rewrite/backlog.md', root), 'utf8');

// One row per story above the cut line. Each table's header names its columns, so differing tables still parse.
const stories = [];
let epic = null;
let cols = null;
for (const line of md.split('\n')) {
  if (line.startsWith('## Below the cut line') || line.startsWith('## Dropped')) break;
  const h = /^## (E\d+)\. (.+?)(?: \(|$)/.exec(line);
  if (h) { epic = `${h[1]}. ${h[2]}`; cols = null; continue; }
  if (!epic || !line.startsWith('|')) continue;
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  if (cells[0] === 'ID') { cols = Object.fromEntries(cells.map((c, i) => [c.toLowerCase(), i])); continue; }
  if (!cols || !/^S-\d+/.test(cells[0])) continue;
  const pri = cells[cols.pri ?? cols.priority] ?? '';
  stories.push({ id: cells[0], title: cells[1].replace(/\s*\(.*$/, ''), epic, pri, owner: cells[cols.owner] ?? '', status: cells[cols.status] ?? '' });
}

// States, in the order the bar draws them.
const STATES = [
  ['done', 'Done', '#1d5b34'],
  ['staging', 'Built, waiting on staging', '#4f7a5a'],
  ['progress', 'In progress', '#1f2f5c'],
  ['blocked', 'Blocked', '#a12a1c'],
  ['later', 'Later', '#b8ab95'],
];
function stateOf(s) {
  const t = s.status.toLowerCase();
  if (t.startsWith('done')) return 'done';
  if (/built against|local done|pose files done/.test(t)) return 'staging';
  if (/in progress|in review|\(wave \d/.test(t)) return 'progress';
  if (/needs |blocked|waiting/.test(t) || /human/i.test(s.owner)) return 'blocked';
  return 'later';
}
function blocker(s) {
  const m = /(needs [^;,)]+|blocked[^;,)]*|waiting on [^;,)]+)/i.exec(s.status);
  if (m) return m[1];
  return /human/i.test(s.owner) ? 'the owner (Pulumi, AWS or a decision)' : '';
}

const mvp = stories.filter((s) => /^P[01]/.test(s.pri) && !/^(dropped|deferred)/i.test(s.status)).map((s) => ({ ...s, state: stateOf(s) }));
const count = (list, st) => list.filter((s) => s.state === st).length;
const done = count(mvp, 'done');
const pct = (n, of) => (of ? Math.round((100 * n) / of) : 0);
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const bar = (list) =>
  `<div class="bar" role="img" aria-label="${STATES.map(([k, label]) => `${label} ${count(list, k)}`).join(', ')}">${STATES.map(([k, , colour]) => {
    const n = count(list, k);
    return n ? `<span style="flex:${n};background:${colour}" title="${n}"></span>` : '';
  }).join('')}</div>`;

const epics = [...new Set(mvp.map((s) => s.epic))].map((e) => {
  const list = mvp.filter((s) => s.epic === e);
  return `<tr><th scope="row">${esc(e)}</th><td>${count(list, 'done')} of ${list.length}</td><td class="w">${bar(list)}</td></tr>`;
});
const rows = (st, extra, cls = 'why') =>
  mvp.filter((s) => s.state === st).map((s) => `<li><b>${esc(s.id)}</b> ${esc(s.title)}${extra ? ` <span class="${cls}">${esc(extra(s))}</span>` : ''}</li>`).join('') || '<li class="none">None</li>';

const commits = execFileSync('git', ['log', '-10', '--format=%h%x09%ad%x09%s', '--date=format:%d %b %H:%M'], { cwd: root, encoding: 'utf8' })
  .trim().split('\n').map((l) => l.split('\t'))
  .map(([h, d, s]) => `<li><code>${esc(h)}</code> <span class="when">${esc(d)}</span> ${esc(s)}</li>`).join('');

const now = new Date().toLocaleString('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' });
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Postman rebuild progress</title>
<style>
body{font:16px/1.5 ui-sans-serif,system-ui,sans-serif;color:#221d17;background:#f6f1e7;margin:0}
main{max-width:60rem;margin:0 auto;padding:32px 16px 64px}
h1{font-size:1.7rem;margin:0}h2{font-size:1.15rem;margin:32px 0 8px}
.meta{color:#645a4c;font-size:.875rem;margin:4px 0 24px}
.big{font-size:2.4rem;font-weight:700;line-height:1}.big small{font-size:1rem;font-weight:400;color:#645a4c}
.bar{display:flex;height:14px;border-radius:7px;overflow:hidden;background:#e2d8c6;margin:12px 0}
.bar span{display:block}
.key{display:flex;flex-wrap:wrap;gap:4px 16px;list-style:none;padding:0;margin:0;font-size:.875rem}
.key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e2d8c6;font-size:.9rem;white-space:nowrap}
td.w{width:50%}th{font-weight:500}
ul.list{padding-left:20px;margin:0}ul.list li{margin:2px 0}.why{color:#a12a1c}.note{color:#645a4c}.none{color:#645a4c;list-style:none;margin-left:-20px}
.when{color:#645a4c;font-size:.875rem}code{font-size:.85em}
.card{background:#fffcf6;border:1px solid #e2d8c6;border-radius:6px;padding:16px 20px}
@media (max-width:40rem){th,td{white-space:normal}td.w{width:40%}}
</style></head><body><main>
<h1>Postman rebuild progress</h1>
<p class="meta">From backlog.md and git log, ${esc(now)} SGT. MVP = P0 and P1 stories above the cut line, not counting dropped or deferred ones.</p>
<div class="card">
<p class="big">${done} of ${mvp.length} <small>MVP stories done (${pct(done, mvp.length)}%)</small></p>
${bar(mvp)}
<ul class="key">${STATES.map(([k, label, colour]) => `<li><i style="background:${colour}"></i>${label}: ${count(mvp, k)}</li>`).join('')}</ul>
</div>
<h2>By epic</h2>
<table><thead><tr><th scope="col">Epic</th><th scope="col">Done</th><th scope="col">Progress</th></tr></thead><tbody>${epics.join('')}</tbody></table>
<h2>In progress</h2><ul class="list">${rows('progress')}</ul>
<h2>Blocked, and on what</h2><ul class="list">${rows('blocked', blocker)}</ul>
<h2>Built, waiting on staging</h2><ul class="list">${rows('staging', (s) => s.status, 'note')}</ul>
<h2>Later</h2><ul class="list">${rows('later')}</ul>
<h2>Last commits</h2><ul class="list">${commits}</ul>
</main></body></html>
`;
writeFileSync(new URL('docs/rewrite/dashboard.html', root), html);
console.log(`docs/rewrite/dashboard.html: ${done} of ${mvp.length} MVP stories done (${pct(done, mvp.length)}%)`);
