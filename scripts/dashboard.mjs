// Progress dashboard for the owner: reads docs/rewrite/backlog.md, docs/rewrite/tasks.md and git log,
// and builds one self-contained HTML page (inline CSS, JS and data, no network) in the OS temp folder.
// The dashboard lives only as a Claude artifact: https://claude.ai/artifact/QnnBypdKn7s2qCTRGoBP1w
// Publish the printed file to that link, then delete it. Never write it into the repo. No dependencies.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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


// ---- markup: a board in the style of an issue tracker. Columns are states, the sidebar is areas. ----
const COLS = ['blocked', 'staging', 'progress', 'later', 'done'];
const COL_LABEL = { blocked: 'Blocked', staging: 'Built, waiting on staging', progress: 'In progress', later: 'Later', done: 'Done' };

// Status icons, drawn on a 14px grid in one stroke weight.
const ICON = {
  blocked: '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 11 11 3" stroke="currentColor" stroke-width="1.5"/></svg>',
  staging: '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 3a4 4 0 1 1 -4 4h4z" fill="currentColor"/></svg>',
  progress: '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 3a4 4 0 0 1 0 8z" fill="currentColor"/></svg>',
  later: '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 2.2"/></svg>',
  done: '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="7" fill="currentColor"/><path d="m4.2 7.2 1.9 1.9 3.8-3.9" fill="none" stroke="var(--color-panel)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const chip = (r) => `<a class="chip" href="#${esc(r)}" data-ref="${esc(r)}">Waits on <span class="fig">${esc(r)}</span> ${esc(titleOf(r))}</a>`;

const card = (s) => {
  const w = s.wait;
  const open = s.state !== 'done';
  const chips = open ? [
    ...w.refs.map(chip),
    w.owner ? '<span class="chip chip-owner">Owner</span>' : '',
  ].join('') : '';
  // A wait with no story to link to (an owner decision) shows its own words.
  const reason = open && !w.refs.length && w.quote ? `<p class="reason">${inline(w.quote)}</p>` : '';
  const tip = open && (w.quote || w.note) ? ` title="${esc(w.quote ? `Backlog: ${w.quote}` : w.note)}"` : '';
  return `<li class="card" id="${esc(s.id)}" data-state="${s.state}" data-area="${esc(s.epic.code)}" data-search="${esc(`${s.id} ${s.title} ${w.quote} ${w.note}`.toLowerCase())}"${tip}>
<div class="c-top"><span class="fig sid">${esc(s.id)}</span><span class="fig pri">${esc(s.pri)}</span></div>
<p class="c-title">${inline(s.title)}</p>
${chips || reason ? `<div class="c-waits">${chips}</div>${reason}` : ''}
<p class="c-area">${esc(s.epic.code)} ${esc(s.epic.name)}</p>
</li>`;
};

const column = (k) => {
  const list = mvp.filter((s) => s.state === k);
  const isDone = k === 'done';
  return `<section class="col col-${k}" data-col="${k}" aria-labelledby="h-${k}">
<h2 id="h-${k}" class="col-h"><span class="ic ic-${k}">${ICON[k]}</span>${COL_LABEL[k]}<span class="fig n" data-count>${list.length}</span>${isDone ? '<button type="button" class="show-done" aria-expanded="true" data-js hidden>Hide</button>' : ''}</h2>
<ul class="cards">${list.map(card).join('\n')}</ul>
<p class="col-empty" hidden>None</p>
</section>`;
};

const areaBtn = (a) => {
  const d = count(a.list, 'done');
  const b = count(a.list, 'blocked');
  const st = count(a.list, 'staging');
  return `<li><button type="button" class="area" data-area="${esc(a.code)}" data-label="${esc(`${a.code} ${a.name}`)}" aria-pressed="false">
<span class="a-name"><span class="fig a-code">${esc(a.code)}</span>${esc(a.name)}</span>
<span class="a-n fig">${d}/${a.list.length}</span>
<span class="meter" role="img" aria-label="${d} of ${a.list.length} done"><span style="width:${pct(d, a.list.length)}%"></span></span>
${b || st ? `<span class="a-open">${[b && `${b} blocked`, st && `${st} waiting on staging`].filter(Boolean).join(', ')}</span>` : ''}
</button></li>`;
};

const holdsHtml = holdList.map(([r, list]) => `<li><a href="#${esc(r)}" data-ref="${esc(r)}"><span class="fig">${esc(r)}</span> ${esc(titleOf(r))}</a><span class="fig h-n" title="Stories waiting on it">${list.length}</span></li>`).join('');

const nowPhase = phases.at(-1);
const phaseList = [
  ...phases.map((p, i) => `<li${i === phases.length - 1 ? ' class="is-now" aria-current="step"' : ''}><span class="fig">${i + 1}</span> ${inline(p.name)}${i === phases.length - 1 ? ' <b>now</b>' : ''}</li>`),
  launch ? `<li class="is-next"><span class="fig">${phases.length + 1}</span> ${esc(launch.name)} <b>next</b></li>` : '',
].join('');

const DARK = `color-scheme: dark;
    --color-paper: oklch(17% 0.006 270); --color-panel: oklch(21% 0.007 270); --color-sunk: oklch(19% 0.006 270);
    --color-ink: oklch(94% 0.004 270); --color-ink-2: oklch(84% 0.006 270); --color-muted: oklch(70% 0.01 270);
    --color-rule: oklch(28% 0.008 270); --color-rule-2: oklch(35% 0.01 270);
    --color-accent: oklch(72% 0.13 275); --color-accent-soft: oklch(28% 0.05 275); --color-focus: oklch(72% 0.13 275);
    --color-blocked: oklch(70% 0.15 25); --color-blocked-soft: oklch(27% 0.05 25);
    --color-staging: oklch(76% 0.13 60); --color-progress: oklch(82% 0.13 90); --color-later: oklch(65% 0.01 270); --color-done: oklch(72% 0.13 275);
    --color-flash: oklch(32% 0.05 90);
    --shadow-card: 0 0 0 1px var(--color-rule);
`;
const css = `/* Hallmark · shape: app screen · genre: modern-minimal · theme: custom (by request: an issue-tracker board, neutral greys, one indigo)
 * nav: a top bar and an areas sidebar · signature: the blocked column, each card naming the story it waits on and linking to it · states: full, empty column, no match, no script
 * axes: light/grotesk-sans/cool · posture: restrained · modes: light+dark · contrast: pass · copy: verbatim · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V3 · weakest: V, a kanban board is a known shape; the owner asked for exactly that, so the waits-on links carry the specificity */
/* Hallmark · waive 26b · no disabled attribute or aria-disabled in the page · the board filters and search are always live, so nothing is ever disabled */
:root {
  color-scheme: light dark;
  --space-2xs: 4px; --space-xs: 8px; --space-sm: 12px; --space-md: 16px; --space-lg: 24px; --space-xl: 40px;
  --text-xs: 0.75rem; --text-sm: 0.8125rem; --text-md: 0.875rem; --text-lg: 1rem; --text-xl: 1.25rem;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1); --dur-micro: 120ms;
  --color-paper: oklch(98.4% 0.002 270); --color-panel: oklch(99.6% 0.001 270); --color-sunk: oklch(96.2% 0.003 270);
  --color-ink: oklch(23% 0.012 270); --color-ink-2: oklch(36% 0.012 270); --color-muted: oklch(50% 0.012 270);
  --color-rule: oklch(91.5% 0.004 270); --color-rule-2: oklch(86% 0.006 270);
  --color-accent: oklch(52% 0.17 275); --color-accent-soft: oklch(94% 0.03 275); --color-focus: oklch(52% 0.17 275);
  --color-blocked: oklch(55% 0.19 25); --color-blocked-soft: oklch(95.5% 0.025 25);
  --color-staging: oklch(64% 0.15 60); --color-progress: oklch(74% 0.15 90); --color-later: oklch(62% 0.01 270); --color-done: oklch(52% 0.17 275);
  --color-flash: oklch(94% 0.04 90);
  --font-body: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-outlier: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --radius: 6px; --radius-card: 8px;
  --shadow-card: 0 1px 2px oklch(20% 0.02 270 / 0.06), 0 0 0 1px var(--color-rule);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { ${DARK} }
}
:root[data-theme="dark"] { ${DARK} }
:root[data-theme="light"] { color-scheme: light; }
*, *::before, *::after { box-sizing: border-box; }
html, body { overflow-x: clip; }
html { scroll-padding-top: 80px; scrollbar-color: var(--color-rule-2) var(--color-paper); }
body { margin: 0; background: var(--color-paper); color: var(--color-ink); font-family: var(--font-body); font-size: var(--text-md); line-height: 1.45; -webkit-font-smoothing: antialiased; caret-color: var(--color-accent); }
::selection { background: var(--color-accent-soft); }
:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
a { color: inherit; text-decoration: none; }
h1, h2, h3 { margin: 0; text-wrap: balance; font-weight: 600; letter-spacing: -0.01em; overflow-wrap: break-word; min-width: 0; }
p { margin: 0; }
ul, ol { margin: 0; padding: 0; list-style: none; }
code { font-family: var(--font-outlier); font-size: 0.92em; }
button, input { font: inherit; color: inherit; }
[hidden] { display: none !important; }
.fig { font-family: var(--font-outlier); font-variant-numeric: tabular-nums; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* top bar */
.top { position: sticky; top: 0; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-lg); padding: var(--space-sm) var(--space-lg); background: var(--color-paper); border-bottom: 1px solid var(--color-rule); }
.top h1 { font-size: var(--text-lg); }
.prog { display: flex; align-items: center; gap: var(--space-xs); color: var(--color-muted); }
.prog b { color: var(--color-ink); font-weight: 600; }
.prog .meter { width: 120px; }
.phase-now { color: var(--color-muted); }
.phase-now b { color: var(--color-ink); font-weight: 500; }
.theme { display: inline-flex; align-items: center; gap: var(--space-xs); min-height: 32px; padding: 0 var(--space-sm); border: 1px solid var(--color-rule-2); border-radius: var(--radius); background: var(--color-panel); color: var(--color-ink-2); font-size: var(--text-xs); cursor: pointer; transition: background-color var(--dur-micro) var(--ease-out); }
.theme:hover { background: var(--color-sunk); color: var(--color-ink); }
.theme:active { transform: translateY(1px); }
.updated { margin-left: auto; color: var(--color-muted); font-size: var(--text-xs); }

/* layout */
.layout { display: grid; grid-template-columns: 260px minmax(0, 1fr); min-height: calc(100vh - 53px); }
.side { border-right: 1px solid var(--color-rule); padding: var(--space-md) var(--space-sm); display: grid; align-content: start; gap: var(--space-lg); }
.side h2 { font-size: var(--text-xs); font-weight: 500; color: var(--color-muted); padding: 0 var(--space-xs); margin-bottom: var(--space-2xs); }
.areas { display: grid; gap: 2px; }
.side > div, .areas > li, .cards > li, .card, .c-waits { min-width: 0; }
.area { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px var(--space-xs); align-items: center; padding: var(--space-xs); border: 0; border-radius: var(--radius); background: transparent; text-align: left; cursor: pointer; transition: background-color var(--dur-micro) var(--ease-out); }
.area:hover { background: var(--color-sunk); }
.area[aria-pressed="true"] { background: var(--color-accent-soft); }
.a-name { font-size: var(--text-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.a-code { color: var(--color-muted); font-size: var(--text-xs); margin-right: var(--space-xs); }
.a-n { font-size: var(--text-xs); color: var(--color-muted); }
.area .meter { grid-column: 1 / -1; }
.a-open { grid-column: 1 / -1; font-size: var(--text-xs); color: var(--color-blocked); }
.meter { display: block; height: 3px; border-radius: 2px; background: var(--color-rule); overflow: hidden; }
.meter > span { display: block; height: 100%; background: var(--color-done); }
.holds li { display: flex; justify-content: space-between; gap: var(--space-xs); padding: var(--space-2xs) var(--space-xs); font-size: var(--text-sm); border-radius: var(--radius); }
.holds li:hover { background: var(--color-sunk); }
.holds a { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.holds a .fig { color: var(--color-muted); font-size: var(--text-xs); }
.h-n { color: var(--color-blocked); font-size: var(--text-xs); font-weight: 600; }

/* toolbar */
.main { min-width: 0; padding: var(--space-md) var(--space-lg) var(--space-xl); }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-sm); margin-bottom: var(--space-md); }
.toolbar h2 { font-size: var(--text-lg); margin-right: auto; }
.search input { width: 18rem; max-width: 100%; min-height: 32px; padding: 0 var(--space-sm); border: 1px solid var(--color-rule-2); border-radius: var(--radius); background: var(--color-panel); font-size: var(--text-md); }
.search input::placeholder { color: var(--color-muted); }
.search input:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -1px; }
.note { font-size: var(--text-xs); color: var(--color-muted); width: 100%; min-height: 1lh; }
.btn-link { border: 0; background: none; padding: 0; color: var(--color-accent); cursor: pointer; font-size: inherit; }
.btn-link:hover { text-decoration: underline; }

/* board */
.board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(250px, 1fr); gap: var(--space-sm); align-items: start; overflow-x: auto; padding-bottom: var(--space-xs); }
.col { background: var(--color-sunk); border-radius: var(--radius-card); padding: var(--space-xs); min-width: 0; }
.col-h { display: flex; align-items: center; gap: var(--space-xs); font-size: var(--text-sm); font-weight: 600; padding: var(--space-2xs) var(--space-xs) var(--space-xs); }
.col-h .n { color: var(--color-muted); font-weight: 400; }
.ic { display: inline-flex; }
.ic-blocked { color: var(--color-blocked); } .ic-staging { color: var(--color-staging); } .ic-progress { color: var(--color-progress); } .ic-later { color: var(--color-later); } .ic-done { color: var(--color-done); }
.show-done { margin-left: auto; border: 0; background: none; color: var(--color-muted); font-size: var(--text-xs); cursor: pointer; padding: var(--space-2xs) var(--space-xs); border-radius: 4px; }
.show-done:hover { color: var(--color-ink); background: var(--color-rule); }
.cards { display: grid; gap: var(--space-xs); }
.card { background: var(--color-panel); border-radius: var(--radius-card); box-shadow: var(--shadow-card); padding: var(--space-sm); display: grid; gap: var(--space-xs); scroll-margin: 90px; transition: background-color var(--dur-micro) var(--ease-out); }
.card.flash { background: var(--color-flash); }
.c-top { display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--color-muted); }
.c-title { font-weight: 500; line-height: 1.35; overflow-wrap: anywhere; }
.c-area { font-size: var(--text-xs); color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.c-waits { display: flex; flex-wrap: wrap; gap: var(--space-2xs); }
.c-waits:empty { display: none; }
.chip { display: inline-flex; gap: var(--space-2xs); align-items: baseline; max-width: 100%; padding: 2px var(--space-xs); border-radius: 4px; font-size: var(--text-xs); background: var(--color-blocked-soft); color: var(--color-blocked); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
a.chip:hover { text-decoration: underline; }
.chip-owner { background: var(--color-sunk); color: var(--color-ink-2); box-shadow: inset 0 0 0 1px var(--color-rule-2); }
.col-staging .chip { background: var(--color-sunk); color: var(--color-ink-2); box-shadow: inset 0 0 0 1px var(--color-rule-2); }
.reason { font-size: var(--text-xs); color: var(--color-blocked); }
.col-done .card { padding: var(--space-xs) var(--space-sm); gap: 2px; }
.col-done .c-title { font-weight: 400; color: var(--color-ink-2); }
.col-empty { font-size: var(--text-sm); color: var(--color-muted); padding: var(--space-xs); }
.empty { padding: var(--space-xl) 0; text-align: center; color: var(--color-muted); }

/* timeline and commits */
.below { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-lg); margin-top: var(--space-xl); }
.below h2 { font-size: var(--text-sm); margin-bottom: var(--space-xs); }
.phases { display: flex; flex-wrap: wrap; gap: var(--space-2xs); }
.phases li { font-size: var(--text-xs); padding: var(--space-2xs) var(--space-xs); border-radius: 4px; background: var(--color-sunk); color: var(--color-muted); }
.phases li .fig { opacity: 0.7; }
.phases li b { font-weight: 600; }
.phases .is-now { background: var(--color-accent-soft); color: var(--color-ink); }
.phases .is-next { background: transparent; box-shadow: inset 0 0 0 1px var(--color-rule-2); color: var(--color-ink-2); }
.commits li { display: grid; grid-template-columns: 4.5rem 6.5rem minmax(0, 1fr); gap: var(--space-xs); font-size: var(--text-xs); padding: var(--space-2xs) 0; border-top: 1px solid var(--color-rule); }
.commits li:first-child { border-top: 0; }
.commits .fig, .commits .when { color: var(--color-muted); }
.commits .subj { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.foot { margin-top: var(--space-lg); font-size: var(--text-xs); color: var(--color-muted); max-width: 80ch; }

@media (max-width: 56rem) {
  .layout { grid-template-columns: minmax(0, 1fr); }
  .side { border-right: 0; border-bottom: 1px solid var(--color-rule); padding: var(--space-sm) var(--space-md); gap: var(--space-sm); }
  .areas { grid-auto-flow: column; grid-auto-columns: max-content; overflow-x: auto; padding-bottom: var(--space-2xs); }
  .area { min-height: 44px; }
  .a-name { overflow: visible; }
  .side-holds { display: none; }
  .main { padding: var(--space-md); }
  .board { grid-auto-flow: row; grid-auto-columns: auto; overflow: visible; }
  .below { grid-template-columns: minmax(0, 1fr); }
  .top { padding: var(--space-sm) var(--space-md); }
  .updated { margin-left: 0; flex: 1 1 auto; }
}
@media (max-width: 40rem) {
  .search { width: 100%; } .search input { width: 100%; min-height: 40px; font-size: 1rem; }
  .commits li { grid-template-columns: 4.5rem minmax(0, 1fr); }
  .commits .when { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}`;

// Area and search filters only hide cards that are already in the page; everything reads without script.
const js = `(() => {
  const cards = [...document.querySelectorAll('.card')];
  const cols = [...document.querySelectorAll('.col')];
  const areaBtns = [...document.querySelectorAll('.area')];
  const q = document.getElementById('q');
  const title = document.getElementById('view-title');
  const note = document.getElementById('note');
  const empty = document.getElementById('empty');
  const doneBtn = document.querySelector('.show-done');
  const doneCol = document.querySelector('.col-done');
  let area = 'all';
  let showDone = false;
  try {
    const p = new URLSearchParams(location.search);
    if (p.get('area')) area = p.get('area');
    if (p.get('q')) q.value = p.get('q');
    showDone = p.get('done') === '1';
  } catch {}
  if (!areaBtns.some((b) => b.dataset.area === area)) area = 'all';
  function save() {
    try {
      const u = new URL(location.href);
      area === 'all' ? u.searchParams.delete('area') : u.searchParams.set('area', area);
      q.value.trim() ? u.searchParams.set('q', q.value.trim()) : u.searchParams.delete('q');
      showDone ? u.searchParams.set('done', '1') : u.searchParams.delete('done');
      history.replaceState(null, '', u);
    } catch {}
  }
  function apply() {
    const term = q.value.trim().toLowerCase();
    let shown = 0;
    for (const c of cards) {
      const ok = (area === 'all' || c.dataset.area === area) && (!term || c.dataset.search.includes(term));
      c.hidden = !ok;
      if (ok) shown++;
    }
    const emptyCols = [];
    for (const col of cols) {
      const n = col.querySelectorAll('.card:not([hidden])').length;
      col.querySelector('[data-count]').textContent = n;
      const isDone = col === doneCol;
      col.hidden = n === 0 && !isDone;
      if (n === 0 && !isDone) emptyCols.push(col.querySelector('.col-h').childNodes[1].textContent.trim());
      col.querySelector('.col-empty').hidden = n > 0 || !isDone;
    }
    doneCol.querySelector('.cards').hidden = !showDone;
    doneBtn.textContent = showDone ? 'Hide' : 'Show';
    doneBtn.setAttribute('aria-expanded', String(showDone));
    areaBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.area === area)));
    const ab = areaBtns.find((b) => b.dataset.area === area);
    title.textContent = area === 'all' ? 'All areas' : ab.dataset.label;
    empty.hidden = shown > 0;
    note.textContent = (term ? shown + ' of ' + cards.length + ' stories match. ' : '') + (emptyCols.length ? emptyCols.join(' and ') + (emptyCols.length > 1 ? ' are' : ' is') + ' empty.' : '');
    save();
  }
  areaBtns.forEach((b) => b.addEventListener('click', () => { area = area === b.dataset.area && area !== 'all' ? 'all' : b.dataset.area; apply(); }));
  q.addEventListener('input', apply);
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; apply(); } });
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });
  doneBtn.hidden = false;
  doneBtn.addEventListener('click', () => { showDone = !showDone; apply(); });
  document.getElementById('clear').addEventListener('click', () => { q.value = ''; area = 'all'; apply(); q.focus(); });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-ref]');
    if (!a) return;
    const card = document.getElementById(a.dataset.ref);
    if (!card) return;
    e.preventDefault();
    if (card.hidden) { q.value = ''; area = 'all'; }
    if (card.dataset.state === 'done') showDone = true;
    apply();
    card.scrollIntoView({ block: 'center', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    cards.forEach((c) => c.classList.remove('flash'));
    card.classList.add('flash');
    card.setAttribute('tabindex', '-1');
    card.focus({ preventScroll: true });
  });
  const themeBtn = document.getElementById('theme');
  const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const label = () => { themeBtn.querySelector('span').textContent = dark() ? 'Light mode' : 'Dark mode'; themeBtn.setAttribute('aria-label', dark() ? 'Switch to light mode' : 'Switch to dark mode'); };
  themeBtn.hidden = false;
  label();
  themeBtn.addEventListener('click', () => {
    const next = dark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('pw-dashboard-theme', next); } catch {}
    label();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', label);
  apply();
})();`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Postman rebuild board</title>
<meta name="description" content="Postman rebuild progress as a board, generated from the backlog: what is blocked and on what, what is built and waiting on staging, and what is done.">
<script>try { const t = localStorage.getItem('pw-dashboard-theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch {}</script>
<style>
${css}
</style></head><body>
<header class="top">
<h1>Postman rebuild</h1>
<p class="prog"><b class="fig">${done}/${mvp.length}</b> MVP stories done <span class="meter" role="img" aria-label="${pct(done, mvp.length)}% done"><span style="width:${pct(done, mvp.length)}%"></span></span><span class="fig">${pct(done, mvp.length)}%</span></p>
${nowPhase ? `<p class="phase-now">Now <b>${inline(nowPhase.name)}</b>${launch ? `. Next <b>${esc(launch.name)}</b>, ${inline(launch.needs)}` : ''}</p>` : ''}
<p class="updated" title="Generated from backlog.md, tasks.md and git log">Updated ${esc(now)} SGT</p>
<button type="button" class="theme" id="theme" hidden><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 1.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/></svg><span></span></button>
</header>
<div class="layout">
<nav class="side" aria-label="Areas">
<div><h2>Areas</h2><ul class="areas">
<li><button type="button" class="area" data-area="all" aria-pressed="true"><span class="a-name">All areas</span><span class="a-n fig">${done}/${mvp.length}</span></button></li>
${areas.map(areaBtn).join('\n')}
</ul></div>
${holdList.length ? `<div class="side-holds"><h2>Holding up other stories</h2><ul class="holds">${holdsHtml}</ul></div>` : ''}
</nav>
<main class="main">
<div class="toolbar">
<h2 id="view-title">All areas</h2>
<label class="search"><span class="visually-hidden">Search story IDs and titles</span><input id="q" type="search" name="q" placeholder="Search stories (press /)" autocomplete="off" spellcheck="false"></label>
<p class="note" id="note" role="status" aria-live="polite"></p>
</div>
<div class="board">
${COLS.map(column).join('\n')}
</div>
<div class="empty" id="empty" hidden><p>No stories match.</p><button type="button" class="btn-link" id="clear">Show all stories</button></div>
<div class="below">
<section aria-labelledby="ph-h"><h2 id="ph-h">Phases</h2><ol class="phases">${phaseList}</ol></section>
<section aria-labelledby="cm-h"><h2 id="cm-h">Recent commits</h2><ol class="commits">${commits.map(([h, d, s]) => `<li><span class="fig">${esc(h)}</span><span class="when">${esc(d)}</span><span class="subj" title="${esc(s)}">${esc(s)}</span></li>`).join('')}</ol></section>
</div>
<p class="foot">MVP is every P0 and P1 story above the cut line, minus dropped and deferred ones. Blocked: the status names something it needs${launch ? `, the story is in the ${esc(launch.name.toLowerCase())} that tasks.md says ${esc(launch.needs)},` : ''} or the owner holds it. Built, waiting on staging: done locally, needs the AWS staging stack or a production service. Hover a card for the backlog’s own words. Phases are the top-level headings of tasks.md.</p>
</main>
</div>
<script>
${js}
</script>
</body></html>
`;
const out = join(tmpdir(), 'postwoman-dashboard.html');
writeFileSync(out, html);
console.log(`${out}: ${done} of ${mvp.length} MVP stories done (${pct(done, mvp.length)}%). Publish it to the artifact, then delete it.`);
