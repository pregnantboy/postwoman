// Progress dashboard for the owner: reads docs/rewrite/backlog.md, docs/rewrite/tasks.md and git log,
// writes docs/rewrite/dashboard.html as one self-contained file (inline CSS, JS and data, no network).
// Run with `pnpm dashboard` at the end of every story (tasks.md). No dependencies.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const md = read('docs/rewrite/backlog.md');
const tasks = read('docs/rewrite/tasks.md');

// One row per story above the cut line. Each table's header names its columns, so differing tables still parse.
const stories = [];
let epic = null;
let cols = null;
for (const line of md.split('\n')) {
  if (line.startsWith('## Below the cut line') || line.startsWith('## Dropped')) break;
  const h = /^## (E\d+)\. (.+?)(?: \(|$)/.exec(line);
  if (h) { epic = { code: h[1], name: h[2] }; cols = null; continue; }
  if (!epic || !line.startsWith('|')) continue;
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  if (cells[0] === 'ID') { cols = Object.fromEntries(cells.map((c, i) => [c.toLowerCase(), i])); continue; }
  if (!cols || !/^S-\d+/.test(cells[0])) continue;
  const pri = cells[cols.pri ?? cols.priority] ?? '';
  stories.push({ id: cells[0], title: cells[1].replace(/\s*\(.*$/, ''), epic, pri, owner: cells[cols.owner] ?? '', status: cells[cols.status] ?? '' });
}
const byId = new Map(stories.map((s) => [s.id, s]));

// States, in the order the bars draw them.
const STATES = [
  ['done', 'Done'],
  ['staging', 'Built, waiting on staging'],
  ['progress', 'In progress'],
  ['blocked', 'Blocked'],
  ['later', 'Later'],
];
const LABEL = Object.fromEntries(STATES);
// Inside an area, open work first, so blockers sit at the top of the list; done stories keep backlog order below.
const ORDER = { blocked: 0, staging: 1, progress: 2, later: 3, done: 4 };
function stateOf(s) {
  const t = s.status.toLowerCase();
  if (t.startsWith('done')) return 'done';
  if (/built against|local done|pose files done/.test(t)) return 'staging';
  if (/in progress|in review|\(wave \d/.test(t)) return 'progress';
  if (/needs |blocked|waiting|waits? for/.test(t) || /human/i.test(s.owner)) return 'blocked';
  return 'later';
}

// The next phase and its stories, from the "Launch wave (needs S-006 staging): S-005, ..." line in tasks.md.
const lw = /^- \*\*(Launch wave) \(([^)]*)\):\*\*\s*(.*?)(?:\.\s|$)/m.exec(tasks);
const launch = lw ? { name: lw[1], needs: lw[2], ids: lw[3].match(/S-\d+[a-z]?/g) ?? [] } : null;

// What a story waits on: the backlog's own words, the story IDs they name, and whether the owner holds it.
const ids = (text) => {
  const out = [];
  for (const m of text.matchAll(/S-(\d+)[a-z]?(?:\s+to\s+S-(\d+))?/g)) {
    if (m[2]) for (let n = +m[1]; n <= +m[2]; n++) out.push(`S-${n}`);
    else out.push(m[0]);
  }
  return out;
};
// Cut a phrase at the first ")" that closes a bracket opened before the phrase began.
const balanced = (text) => {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth < 0) return text.slice(0, i).trim();
  }
  return text.trim();
};
function waitOf(s, state) {
  const m = /((?:needs|waits? for|waiting on|blocked by|after)\s[^;]+)/i.exec(s.status);
  const quote = m ? balanced(m[1]) : ''; // the backlog's own words
  const refs = ids(quote);
  if (/pulumi staging/i.test(quote) && !refs.includes('S-006')) refs.unshift('S-006');
  const owner = /human/i.test(s.owner) && state !== 'done' && state !== 'staging';
  let note = ''; // our words, never shown as a quote
  if (launch && launch.ids.includes(s.id) && state !== 'done') {
    for (const r of ids(launch.needs)) if (!refs.includes(r)) refs.push(r);
    if (!quote) note = `In the ${launch.name.toLowerCase()} in tasks.md, which ${launch.needs}.`;
  }
  if (!quote && !note && owner) note = `The owner column says ${s.owner}.`;
  return { quote, note, refs: [...new Set(refs)].filter((r) => r !== s.id), owner };
}

// A story that would be "later" but names something it waits on counts as blocked.
const mvp = stories
  .filter((s) => /^P[01]/.test(s.pri) && !/^(dropped|deferred)/i.test(s.status))
  .map((s) => {
    let state = stateOf(s);
    const wait = waitOf(s, state);
    if (state === 'later' && wait.refs.length) state = 'blocked';
    return { ...s, state, wait };
  });
const count = (list, st) => list.filter((s) => s.state === st).length;
const done = count(mvp, 'done');
const pct = (n, of) => (of ? Math.round((100 * n) / of) : 0);
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = (v) => esc(v).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '$1');
const titleOf = (id) => byId.get(id)?.title.replace(/`/g, '') ?? '';

const areas = [...new Map(mvp.map((s) => [s.epic.code, s.epic])).values()].map((e) => ({ ...e, list: mvp.filter((s) => s.epic.code === e.code) }));

// Checks: every figure adds up, and every blocked or waiting story says what it waits on.
assert.equal(areas.reduce((n, a) => n + a.list.length, 0), mvp.length, 'area counts must sum to the MVP total');
assert.equal(STATES.reduce((n, [k]) => n + count(mvp, k), 0), mvp.length, 'state counts must sum to the MVP total');
for (const s of mvp) if (s.state === 'blocked' || s.state === 'staging') assert.ok(s.wait.quote || s.wait.note, `${s.id} is ${s.state} but says nothing about what it waits on`);

// What holds things up: each blocking story or the owner, with the stories waiting on it.
const holds = new Map();
for (const s of mvp) {
  if (s.state === 'done') continue;
  for (const r of s.wait.refs) holds.set(r, [...(holds.get(r) ?? []), s]);
}
const holdList = [...holds].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'en', { numeric: true }));
const ownerTasks = mvp.filter((s) => s.wait.owner);

// Phases: the top-level headings of tasks.md, newest first in the file, drawn oldest first.
const phases = tasks.split('\n').slice(1).filter((l) => /^# /.test(l)).map((l) => {
  const t = l.slice(2).trim();
  const name = t.replace(/\s*(\(|:).*$/, '').replace(/\s+—.*$/, '');
  const detail = (/:\s*(.+)$/.exec(t)?.[1] ?? '').replace(/\s*\((?:done|build)[^)]*\)\s*/g, ' ').trim();
  return { name, detail };
}).reverse();

const commits = execFileSync('git', ['log', '-8', '--format=%h%x09%ad%x09%s', '--date=format:%d %b %H:%M'], { cwd: root, encoding: 'utf8' })
  .trim().split('\n').map((l) => l.split('\t'));

const now = new Date().toLocaleString('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' });

// ---- markup ----
const bar = (list, cls = '') =>
  `<div class="bar ${cls}" role="img" aria-label="${STATES.map(([k, l]) => `${l} ${count(list, k)}`).join(', ')}">${STATES.map(([k]) => {
    const n = count(list, k);
    return n ? `<span class="seg s-${k}" style="flex-grow:${n}"></span>` : '';
  }).join('')}</div>`;

const refLink = (r) => `<a class="ref" href="#${esc(r)}" data-ref="${esc(r)}"><span class="fig">${esc(r)}</span>${titleOf(r) ? ` ${esc(titleOf(r))}` : ''}</a>`;

const row = (s) => {
  const w = s.wait;
  const waiting = s.state !== 'done' && (w.quote || w.note || w.refs.length)
    ? `<p class="wait"><span class="wait-k">Waiting on</span> ${w.refs.length ? w.refs.map(refLink).join(' ') : ''}${w.owner && !w.refs.length ? '<span class="who">the owner</span>' : ''}${w.owner && w.refs.length ? ' <span class="who">and the owner</span>' : ''}${w.quote ? `<span class="said">Backlog: “${inline(w.quote)}”</span>` : ''}${w.note ? `<span class="said">${inline(w.note)}</span>` : ''}</p>`
    : '';
  const search = `${s.id} ${s.title} ${w.quote} ${w.note}`.toLowerCase();
  return `<li class="story" id="${esc(s.id)}" data-state="${s.state}" data-search="${esc(search)}">
<span class="fig sid">${esc(s.id)}</span>
<span class="stitle">${inline(s.title)}</span>
<span class="tag t-${s.state}">${LABEL[s.state]}</span>
<span class="pri fig" title="Priority">${esc(s.pri)}</span>
${waiting}</li>`;
};

const area = (a) => {
  const d = count(a.list, 'done');
  const b = count(a.list, 'blocked');
  const st = count(a.list, 'staging');
  const p = count(a.list, 'progress');
  const flags = [b && `${b} blocked`, st && `${st} waiting on staging`, p && `${p} in progress`].filter(Boolean);
  const open = b || st || p ? ' open data-default-open' : '';
  return `<details class="area" data-area${open}>
<summary><span class="acode fig">${esc(a.code)}</span><span class="aname">${esc(a.name)}</span>
<span class="acount"><span class="fig">${d}</span> of <span class="fig">${a.list.length}</span> done</span>
${bar(a.list, 'bar-s')}
<span class="aflags">${flags.map((f) => `<span class="flag">${f}</span>`).join('')}</span></summary>
<ul class="stories">${[...a.list].sort((x, y) => ORDER[x.state] - ORDER[y.state]).map(row).join('\n')}</ul></details>`;
};

const nowList = mvp.filter((s) => s.state === 'progress');
const nowHtml = nowList.length
  ? `<ul class="now-list">${nowList.map((s) => `<li><a href="#${esc(s.id)}" data-ref="${esc(s.id)}"><span class="fig">${esc(s.id)}</span> ${inline(s.title)}</a></li>`).join('')}</ul>`
  : '<p class="quiet">Nothing is marked in progress in the backlog right now.</p>';

const holdHtml = holdList.length || ownerTasks.length
  ? `<ul class="holds">${holdList.map(([r, list]) => `<li><span class="hcount fig">${list.length}</span><div>${refLink(r)}<p class="hby">waiting: ${list.map((s) => `<a href="#${esc(s.id)}" data-ref="${esc(s.id)}" class="fig">${esc(s.id)}</a>`).join(' ')}</p></div></li>`).join('')}
${ownerTasks.length ? `<li><span class="hcount fig">${ownerTasks.length}</span><div><span class="who-h">The owner’s own tasks</span><p class="hby">held by the owner: ${ownerTasks.map((s) => `<a href="#${esc(s.id)}" data-ref="${esc(s.id)}" class="fig">${esc(s.id)}</a>`).join(' ')}</p></div></li>` : ''}</ul>`
  : '<p class="quiet">Nothing is waiting on anything.</p>';

const phaseHtml = [
  ...phases.map((p, i) => `<li class="phase${i === phases.length - 1 ? ' is-now' : ''}"${i === phases.length - 1 ? ' aria-current="step"' : ''}><span class="pn fig">${i + 1}</span><span class="pname">${inline(p.name)}</span>${p.detail ? `<span class="pdetail">${inline(p.detail)}</span>` : ''}${i === phases.length - 1 ? '<span class="pstate">Now</span>' : ''}</li>`),
  launch ? `<li class="phase is-next"><span class="pn fig">${phases.length + 1}</span><span class="pname">${esc(launch.name)}</span><span class="pdetail">${inline(launch.ids.join(', '))}; ${inline(launch.needs)}</span><span class="pstate">Next</span></li>` : '',
].join('');

const filterHtml = [['all', 'All', mvp.length], ...STATES.map(([k, l]) => [k, l, count(mvp, k)])].map(([k, l, n]) =>
  `<label class="seg-opt"><input type="radio" name="state" value="${k}"${k === 'all' ? ' checked' : ''}><span>${k === 'all' ? '' : `<i class="key s-${k}" aria-hidden="true"></i>`}${l} <span class="fig">${n}</span></span></label>`).join('');

const css = `/* Hallmark · shape: app screen · genre: modern-minimal · theme: Coral (deal 1/3, seed project-progress-dashboard-owner-ff4f·6fadd3e3·2026-12-19·r0)
 * nav: a title bar, no links · signature: the area ledger, each bar opening into its stories and what each waits on · states: full, empty (no match, nothing in progress), no script
 * axes: light/grotesk-sans/warm · posture: restrained · modes: light+dark · contrast: pass · copy: verbatim · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H4 E4 S4 R5 V3 · weakest: V, a progress page is bars and lists in any hand; made the waits clickable links to the story they wait on */
/* Hallmark · answered fonts · one self-contained file that opens offline and pastes into a chat, so General Sans and Geist Mono fall back to the system faces */
/* Hallmark · waive 26b · no disabled attribute or aria-disabled in the page · the dashboard filters and search are always live, so nothing is ever disabled */
:root {
  color-scheme: light dark;
  --space-2xs: 4px; --space-xs: 8px; --space-sm: 12px; --space-md: 16px; --space-lg: 24px; --space-xl: 40px; --space-2xl: 64px;
  --text-xs: 0.75rem; --text-sm: 0.875rem; --text-md: 1rem; --text-lg: 1.2rem; --text-xl: 1.44rem; --text-2xl: 1.728rem; --text-hero: 3.2rem;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1); --dur-micro: 120ms; --dur-short: 220ms;
  --color-paper: oklch(97% 0.006 55); --color-paper-2: oklch(94.5% 0.007 55); --color-paper-3: oklch(91.5% 0.009 55);
  --color-ink: oklch(21% 0.012 38); --color-ink-2: oklch(29% 0.013 40); --color-muted: oklch(47% 0.013 45);
  --color-rule: oklch(87% 0.009 55); --color-rule-2: oklch(81% 0.011 55);
  --color-accent-2: oklch(54% 0.165 29); --color-focus: oklch(54% 0.17 30);
  --color-cotton: oklch(98.8% 0.0045 80); --color-print: oklch(23% 0.012 38);
  --color-board: oklch(22% 0.011 40); --color-board-type: oklch(96.5% 0.006 70); --color-paid: oklch(55.5% 0.15 33);
  --color-mark-progress: oklch(47% 0.013 45); --color-mark-blocked: oklch(21% 0.012 38); --color-flash: oklch(93% 0.035 40);
  --shade: 32% 0.03 50; --lit: 100% 0.005 80;
  --font-body: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-outlier: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --radius-card: 8px; --radius-input: 6px;
  --edge-stock: inset 0 1px 0 oklch(var(--lit) / 0.9), inset 0 -1px 0 oklch(var(--shade) / 0.07), 0 0 0 0.5px oklch(var(--shade) / 0.22), 0 1px 0 oklch(var(--shade) / 0.12);
  --cast-stock: 6px 5px 10px -6px oklch(var(--shade) / 0.3);
  --press-groove: inset 1px 1.5px 2px oklch(var(--shade) / 0.16), inset -1px -1px 0 oklch(var(--lit) / 0.9), 0 0 0 0.5px oklch(var(--shade) / 0.2);
  --tracking-display: -0.03em; --weight-body: 400;
}
@media (prefers-color-scheme: dark) {
  :root {
    --color-paper: oklch(17% 0.01 55); --color-paper-2: oklch(20% 0.01 55); --color-paper-3: oklch(23% 0.011 55);
    --color-ink: oklch(94% 0.008 60); --color-ink-2: oklch(86% 0.009 58); --color-muted: oklch(72% 0.012 52);
    --color-rule: oklch(30% 0.01 55); --color-rule-2: oklch(37% 0.012 55);
    --color-accent-2: oklch(74% 0.13 30); --color-focus: oklch(74% 0.13 30);
    --color-cotton: oklch(21% 0.01 60); --color-print: oklch(94% 0.008 60);
    --color-board: oklch(92% 0.008 60); --color-board-type: oklch(19% 0.01 50); --color-paid: oklch(70% 0.13 33);
    --color-mark-progress: oklch(62% 0.012 52); --color-mark-blocked: oklch(94% 0.008 60); --color-flash: oklch(28% 0.04 40);
    --edge-stock: inset 0 0 0 1px var(--color-rule); --cast-stock: 0 0 0 0 transparent;
    --press-groove: inset 0 0 0 1px var(--color-rule); --weight-body: 350;
  }
}
*, *::before, *::after { box-sizing: border-box; }
html, body { overflow-x: clip; }
html { scroll-padding-top: 120px; scrollbar-color: var(--color-rule-2) var(--color-paper); }
body { margin: 0; background: var(--color-paper); color: var(--color-ink); font-family: var(--font-body); font-weight: var(--weight-body); font-size: var(--text-md); line-height: 1.5; -webkit-font-smoothing: antialiased; caret-color: var(--color-accent-2); }
::selection { background: var(--color-flash); }
:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
a { color: inherit; text-decoration-thickness: 1px; text-underline-offset: 0.18em; text-decoration-color: var(--color-rule-2); }
a:hover { text-decoration-color: var(--color-accent-2); }
h1, h2, h3 { margin: 0; font-weight: 600; letter-spacing: var(--tracking-display); line-height: 1.1; overflow-wrap: break-word; min-width: 0; text-wrap: balance; }
h1 { font-size: var(--text-xl); } h2 { font-size: var(--text-lg); }
p { margin: 0; text-wrap: pretty; }
ul, ol { margin: 0; padding: 0; list-style: none; }
code { font-family: var(--font-outlier); font-size: 0.9em; }
button, input { font: inherit; color: inherit; }
[hidden] { display: none !important; }
.fig { font-family: var(--font-outlier); font-variant-numeric: tabular-nums; font-weight: 400; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.wrap { max-width: 76rem; margin-inline: auto; padding: var(--space-xl) var(--space-lg) var(--space-2xl); }
.top { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--space-xs) var(--space-lg); margin-bottom: var(--space-lg); }
.meta { color: var(--color-muted); font-size: var(--text-sm); }
.stock { background: var(--color-cotton); color: var(--color-print); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); }
section + section { margin-top: var(--space-xl); }
.sec-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--space-xs) var(--space-md); margin-bottom: var(--space-sm); }
.sec-head p { color: var(--color-muted); font-size: var(--text-sm); }

/* headline */
.head { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: var(--space-lg); align-items: start; }
.score { padding: var(--space-lg); display: flex; flex-direction: column; gap: var(--space-md); }
.big { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-xs) var(--space-sm); }
.big .n { font-family: var(--font-outlier); font-size: var(--text-hero); line-height: 0.9; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
.big .of { font-size: var(--text-lg); color: var(--color-muted); }
.big .of b { font-weight: 500; color: var(--color-print); }
.big .pc { margin-left: auto; color: var(--color-paid); font-weight: 600; font-size: var(--text-lg); }
.phase-now { display: grid; gap: var(--space-2xs); padding-top: var(--space-md); border-top: 1px solid var(--color-rule); }
.phase-now p { color: var(--color-muted); }
.phase-now b { color: var(--color-print); font-weight: 500; }
.now h2, .holding h2, .phase-now h2 { font-size: var(--text-md); letter-spacing: 0; margin-bottom: var(--space-xs); }
.now-list li + li { margin-top: var(--space-2xs); }
.quiet { color: var(--color-muted); }
.holding { padding: var(--space-lg); }
.holds li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: var(--space-sm); align-items: baseline; padding: var(--space-xs) 0; border-top: 1px solid var(--color-rule); }
.holds li:first-child { border-top: 0; padding-top: 0; }
.holds li > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px var(--space-sm); }
.hcount { font-size: var(--text-lg); line-height: 1.2; color: var(--color-print); }
.hby { display: flex; flex-wrap: wrap; gap: var(--space-2xs) var(--space-sm); font-size: var(--text-sm); color: var(--color-muted); }
.who-h { font-weight: 500; }

/* bars */
.bar { display: flex; gap: 2px; height: 14px; border-radius: 3px; overflow: hidden; background: var(--color-paper-3); }
.bar-s { height: 8px; }
.seg { display: block; min-width: 3px; }
.s-done { background: var(--color-paid); }
.s-staging { background: repeating-linear-gradient(135deg, var(--color-paid) 0 3px, var(--color-cotton) 3px 6px); box-shadow: inset 0 0 0 1px var(--color-paid); }
.s-progress { background: var(--color-mark-progress); }
.s-blocked { background: var(--color-mark-blocked); }
.s-later { background: var(--color-paper-3); box-shadow: inset 0 0 0 1px var(--color-rule-2); }
.legend { display: flex; flex-wrap: wrap; gap: var(--space-2xs) var(--space-md); font-size: var(--text-sm); color: var(--color-muted); }
.legend .fig { color: var(--color-print); }
.key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: var(--space-xs); vertical-align: -1px; }

/* toolbar */
.tools { position: sticky; top: 0; z-index: 10; background: var(--color-paper); padding: var(--space-sm) 0; display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: center; border-bottom: 1px solid var(--color-rule); }
.groove { display: flex; flex-wrap: wrap; gap: 2px; padding: var(--space-2xs); border: 0; margin: 0; border-radius: 10px; background: var(--color-paper-2); box-shadow: var(--press-groove); }
.groove legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.seg-opt { position: relative; }
.seg-opt input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.seg-opt > span { display: inline-flex; align-items: center; gap: var(--space-2xs); min-height: 34px; padding: 0 var(--space-sm); border-radius: 7px; font-size: var(--text-sm); color: var(--color-muted); white-space: nowrap; transition: background-color var(--dur-micro) var(--ease-out), color var(--dur-micro) var(--ease-out); }
.seg-opt > span .fig { color: inherit; }
.seg-opt:hover > span { color: var(--color-ink); }
.seg-opt input:checked + span { background: var(--color-cotton); color: var(--color-print); box-shadow: var(--edge-stock), var(--cast-stock); font-weight: 500; }
.seg-opt input:focus-visible + span { outline: 2px solid var(--color-focus); outline-offset: 1px; }
.seg-opt input:active + span { transform: translateY(1px); }
.search { flex: 1 1 14rem; min-width: 0; display: flex; }
.search input { width: 100%; min-height: 40px; padding: 0 var(--space-sm); border: 1px solid var(--color-muted); border-radius: var(--radius-input); background: var(--color-cotton); font-size: var(--text-md); }
.search input:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -1px; }
.search input::placeholder { color: var(--color-muted); }
.result { width: 100%; font-size: var(--text-sm); color: var(--color-muted); min-height: 1lh; }

/* areas */
.areas { margin-top: var(--space-sm); }
.area { border-bottom: 1px solid var(--color-rule); }
.area summary { list-style: none; cursor: pointer; display: grid; grid-template-columns: 2.75rem minmax(0, 15rem) 7.5rem minmax(6rem, 1fr) minmax(0, 15rem); align-items: center; gap: var(--space-xs) var(--space-md); min-height: 52px; padding: var(--space-xs) var(--space-xs); border-radius: var(--radius-input); }
.area summary::-webkit-details-marker { display: none; }
.area summary:hover { background: var(--color-paper-2); }
.area summary:focus-visible { outline-offset: -2px; }
.acode { color: var(--color-muted); font-size: var(--text-sm); display: flex; align-items: center; gap: var(--space-xs); }
.acode::before { content: ""; width: 6px; height: 8px; background: currentColor; clip-path: polygon(0 0, 100% 50%, 0 100%); transition: transform var(--dur-short) var(--ease-out); }
.area[open] .acode::before { transform: rotate(90deg); }
.aname { font-weight: 500; }
.acount { font-size: var(--text-sm); color: var(--color-muted); white-space: nowrap; }
.aflags { display: flex; flex-wrap: wrap; gap: var(--space-2xs); justify-content: flex-end; }
.flag { font-size: var(--text-xs); padding: 2px var(--space-xs); border: 1px solid var(--color-rule-2); border-radius: 4px; color: var(--color-ink-2); white-space: nowrap; }
.stories { padding: 0 0 var(--space-md) calc(2.75rem + var(--space-md) + var(--space-xs)); }
.story { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) auto 1.75rem; gap: var(--space-2xs) var(--space-md); align-items: baseline; padding: var(--space-xs) var(--space-xs); border-top: 1px solid var(--color-rule); border-radius: 4px; scroll-margin-top: 120px; }
.story:first-child { border-top: 0; }
.story.flash, .story:target { background: var(--color-flash); }
.sid { font-size: var(--text-sm); color: var(--color-muted); }
.pri { font-size: var(--text-xs); color: var(--color-muted); text-align: right; }
.tag { font-size: var(--text-xs); padding: 2px var(--space-xs); border-radius: 4px; border: 1px solid var(--color-rule-2); color: var(--color-ink-2); white-space: nowrap; justify-self: end; }
.t-done { border-color: transparent; color: var(--color-muted); }
.t-blocked { background: var(--color-board); color: var(--color-board-type); border-color: var(--color-board); }
.t-staging, .t-progress { border-color: var(--color-ink-2); }
.wait { grid-column: 2 / -1; font-size: var(--text-sm); display: flex; flex-wrap: wrap; gap: 2px var(--space-sm); align-items: baseline; }
.wait-k { color: var(--color-muted); }
.ref { font-weight: 500; }
.ref .fig { font-weight: 400; }
.who { font-weight: 500; }
.said { flex-basis: 100%; color: var(--color-muted); overflow-wrap: anywhere; }
.empty { padding: var(--space-xl) 0; text-align: center; color: var(--color-muted); display: grid; gap: var(--space-sm); justify-items: center; }
.btn { min-height: 40px; padding: 0 var(--space-md); border: 0; border-radius: var(--radius-input); background: var(--color-cotton); color: var(--color-print); box-shadow: var(--edge-stock), var(--cast-stock); cursor: pointer; font-weight: 500; transition: transform var(--dur-micro) var(--ease-out); }
.btn:hover { transform: translateY(-1px); }
.btn:active { transform: translateY(1px); }

/* phases */
.phases { display: flex; gap: var(--space-xs); overflow-x: auto; padding: 2px 2px var(--space-sm); scroll-snap-type: x proximity; overscroll-behavior-x: contain; }
.phases:focus-visible { outline-offset: 2px; }
.phase { flex: 0 0 11.5rem; scroll-snap-align: end; display: grid; grid-template-rows: auto auto 1fr auto; gap: 2px; padding: var(--space-sm); border-top: 3px solid var(--color-paid); background: var(--color-paper-2); border-radius: 0 0 var(--radius-input) var(--radius-input); }
.pn { font-size: var(--text-xs); color: var(--color-muted); }
.pname { font-weight: 500; line-height: 1.25; }
.pdetail { font-size: var(--text-xs); color: var(--color-muted); line-height: 1.4; }
.pstate { font-size: var(--text-xs); font-weight: 600; margin-top: var(--space-xs); }
.phase.is-now { background: var(--color-cotton); box-shadow: var(--edge-stock), var(--cast-stock); border-top-color: var(--color-ink); }
.phase.is-next { background: transparent; border: 1px dashed var(--color-rule-2); border-top: 3px dashed var(--color-rule-2); }

/* commits */
.commits li { display: grid; grid-template-columns: 5.5rem 7.5rem minmax(0, 1fr); gap: var(--space-md); padding: var(--space-xs) 0; border-top: 1px solid var(--color-rule); font-size: var(--text-sm); }
.commits li:first-child { border-top: 0; }
.commits .when, .commits .fig { color: var(--color-muted); }
.foot { margin-top: var(--space-xl); color: var(--color-muted); font-size: var(--text-sm); max-width: 70ch; }

@media (max-width: 60rem) {
  .head { grid-template-columns: minmax(0, 1fr); }
  .area summary { grid-template-columns: 2.75rem minmax(0, 1fr) auto; }
  .area summary .bar { grid-column: 2 / -1; }
  .aflags { grid-column: 2 / -1; justify-content: flex-start; }
  .aflags:empty { display: none; }
  .stories { padding-left: 0; }
}
@media (max-width: 40rem) {
  .wrap { padding: var(--space-lg) var(--space-md) var(--space-xl); }
  .big .n { font-size: 2.6rem; }
  .tools { position: static; }
  .groove { width: 100%; }
  .seg-opt { flex: 1 1 auto; }
  .seg-opt > span { width: 100%; justify-content: center; }
  .seg-opt > span { min-height: 40px; }
  .story { grid-template-columns: 4rem minmax(0, 1fr) auto; }
  .story .pri { display: none; }
  .story .t-staging { grid-column: 2; grid-row: 2; justify-self: start; }
  .wait { grid-column: 1 / -1; }
  .commits li { grid-template-columns: 5rem minmax(0, 1fr); gap: 2px var(--space-sm); }
  .commits .when { grid-column: 2; grid-row: 1; }
  .commits .subj { grid-column: 1 / -1; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; scroll-behavior: auto !important; }
}`;

// Filters and search only hide rows that are already in the page; everything reads without script.
const js = `(() => {
  const areas = [...document.querySelectorAll('[data-area]')];
  const rows = [...document.querySelectorAll('.story')];
  const q = document.getElementById('q');
  const radios = [...document.querySelectorAll('input[name=state]')];
  const result = document.getElementById('result');
  const empty = document.getElementById('empty');
  const total = rows.length;
  const params = () => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } };
  const p = params();
  const start = p.get('state');
  if (start) radios.forEach((r) => { r.checked = r.value === start; });
  if (p.get('q')) q.value = p.get('q');
  function apply(push) {
    const state = (radios.find((r) => r.checked) || radios[0]).value;
    const term = q.value.trim().toLowerCase();
    const active = state !== 'all' || term;
    let shown = 0;
    for (const row of rows) {
      const ok = (state === 'all' || row.dataset.state === state) && (!term || row.dataset.search.includes(term));
      row.hidden = !ok;
      if (ok) shown++;
    }
    for (const a of areas) {
      const any = a.querySelector('.story:not([hidden])');
      a.hidden = !any;
      a.open = active ? !!any : a.hasAttribute('data-default-open');
    }
    empty.hidden = shown > 0;
    result.textContent = active ? shown + ' of ' + total + ' stories shown' : '';
    if (push) {
      try {
        const u = new URL(location.href);
        state === 'all' ? u.searchParams.delete('state') : u.searchParams.set('state', state);
        term ? u.searchParams.set('q', q.value.trim()) : u.searchParams.delete('q');
        history.replaceState(null, '', u);
      } catch {}
    }
  }
  radios.forEach((r) => r.addEventListener('change', () => apply(true)));
  q.addEventListener('input', () => apply(true));
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; apply(true); } });
  document.getElementById('clear').addEventListener('click', () => { q.value = ''; radios[0].checked = true; apply(true); q.focus(); });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-ref]');
    if (!a) return;
    const row = document.getElementById(a.dataset.ref);
    if (!row) return;
    e.preventDefault();
    if (row.hidden) { q.value = ''; radios[0].checked = true; apply(true); }
    row.closest('details').open = true;
    row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    rows.forEach((r) => r.classList.remove('flash'));
    row.classList.add('flash');
    row.setAttribute('tabindex', '-1');
    row.focus({ preventScroll: true });
  });
  const strip = document.querySelector('.phases');
  strip.scrollLeft = strip.scrollWidth;
  document.querySelector('.tools').hidden = false;
  apply(false);
})();`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Postman rebuild: where it stands</title>
<meta name="description" content="Progress of the Postman rebuild, generated from the backlog: MVP stories done, what is blocked and on what, the phase timeline and the last commits.">
<style>
${css}
</style></head><body><main class="wrap">
<header class="top">
<h1>Postman rebuild: where it stands</h1>
<p class="meta">Generated ${esc(now)} SGT from backlog.md, tasks.md and git log</p>
</header>

<section class="head" aria-label="Summary">
<div class="score stock">
<p class="big"><span class="n">${done}</span><span class="of">of <b class="fig">${mvp.length}</b> MVP stories done</span><span class="pc fig">${pct(done, mvp.length)}%</span></p>
${bar(mvp)}
<ul class="legend">${STATES.map(([k, l]) => `<li><i class="key s-${k}" aria-hidden="true"></i>${l} <span class="fig">${count(mvp, k)}</span></li>`).join('')}</ul>
<div class="now"><h2>In progress now</h2>${nowHtml}</div>
${phases.length ? `<div class="phase-now"><h2>Phase</h2><p>Now: <b>${inline(phases.at(-1).name)}</b>${phases.at(-1).detail ? `, ${inline(phases.at(-1).detail)}` : ''}.</p>${launch ? `<p>Next: <b>${esc(launch.name)}</b>, ${inline(launch.needs)}.</p>` : ''}</div>` : ''}
</div>
<div class="holding stock"><h2>What the open stories wait on</h2>${holdHtml}</div>
</section>

<section aria-labelledby="areas-h">
<div class="sec-head"><h2 id="areas-h">Progress by area</h2><p>MVP is every P0 and P1 story above the cut line, minus dropped and deferred ones.</p></div>
<div class="tools" hidden>
<fieldset class="groove"><legend>Show stories that are</legend>${filterHtml}</fieldset>
<label class="search"><span class="visually-hidden">Search story IDs and titles</span><input id="q" type="search" name="q" placeholder="Search IDs and titles, e.g. S-139 or Singpass (press /)" autocomplete="off" spellcheck="false"></label>
<p class="result" id="result" role="status" aria-live="polite"></p>
</div>
<div class="areas">
${areas.map(area).join('\n')}
</div>
<div class="empty" id="empty" hidden><p>No stories match this filter and search.</p><button type="button" class="btn" id="clear">Show all stories</button></div>
</section>

<section aria-labelledby="phases-h">
<div class="sec-head"><h2 id="phases-h">Phases</h2><p>From the top-level headings of tasks.md, oldest first.</p></div>
<ol class="phases" tabindex="0" aria-labelledby="phases-h">${phaseHtml}</ol>
</section>

<section aria-labelledby="commits-h">
<div class="sec-head"><h2 id="commits-h">Last commits</h2></div>
<ol class="commits">${commits.map(([h, d, s]) => `<li><span class="fig">${esc(h)}</span><span class="when">${esc(d)}</span><span class="subj">${esc(s)}</span></li>`).join('')}</ol>
</section>

<p class="foot">States come from each story’s status cell. Built, waiting on staging: the work is done locally and needs the AWS staging stack or a production service. Blocked: the status names something it needs, ${launch ? `the story is in the ${esc(launch.name.toLowerCase())} that tasks.md says ${esc(launch.needs)}, ` : ''}or the owner holds it. Text marked Backlog is quoted from the story’s status cell; the rest comes from tasks.md or the owner column.</p>
</main>
<script>
${js}
</script>
</body></html>
`;
writeFileSync(new URL('docs/rewrite/dashboard.html', root), html);
console.log(`docs/rewrite/dashboard.html: ${done} of ${mvp.length} MVP stories done (${pct(done, mvp.length)}%)`);
