import { same, norm } from './cc/wasi.js';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return JSON.parse(localStorage.getItem('bg:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('bg:' + k, JSON.stringify(v)); } catch {} } };
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const today = () => ymd(new Date());
const nice = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
let db, days = [], bonus = {}, tries = {}, P = null, A = null, ed, tab = 's', lang = store.get('lang') || 'ro', busy = false, marks = [];
const cache = {};

/* ---------- saved data ---------- */
const queue = {};
async function save(a) { // one write at a time per problem, the newest state wins
  a.at = Date.now(); store.set('try:' + a.id, a); tries[a.id] = a;
  if (!db) return;
  const q = queue[a.id] ??= { busy: false }; q.next = a; if (q.busy) return; q.busy = true;
  while (q.next) { const v = JSON.parse(JSON.stringify(q.next)); q.next = null; try { await db.doc('attempts/' + a.id).set(v); } catch (e) { console.warn('not saved', e); } }
  q.busy = false;
}
async function boot() {
  const slow = setTimeout(() => { if (!days.length) $('hp').textContent = 'Still loading. If this stays, reload the page.'; }, 10000);
  const alone = !window.claude?.use; $('theme').hidden = $('move').hidden = !alone;
  db = alone ? site() : await window.claude.use('db');
  if (!db) { clearTimeout(slow); $('hp').textContent = 'The problems could not be loaded. Open this page on claude.ai while signed in.'; return; }
  const bad = e => { console.warn(e); if (!days.length) $('hp').textContent = 'The problems could not be loaded. Reload to try again.'; };
  db.collection('days').onSnapshot(s => { clearTimeout(slow); days = s.docs.map(d => ({ ...d.data(), date: d.id })).filter(d => d.date <= today() && Array.isArray(d.problems)).sort((a, b) => a.date < b.date ? 1 : -1); home(); route(); }, bad);
  db.collection('bonus').onSnapshot(s => { bonus = Object.fromEntries(s.docs.map(d => [d.id, { ...d.data(), id: d.id }])); home(); }, e => console.warn(e));
  db.collection('attempts').onSnapshot(s => { for (const d of s.docs) { const v = d.data(), mine = store.get('try:' + d.id); tries[d.id] = P?.id === d.id && A ? A : mine && (mine.at || 0) > (v.at || 0) ? mine : { ...v }; } home(); }, bad);
}

/* ---------- the site outside Claude: problems are files, progress stays in this browser ---------- */
const site = () => {
  const json = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ': ' + r.status); return r.json(); };
  const list = o => ({ docs: Object.entries(o).map(([id, v]) => ({ id, data: () => v })) });
  return {
    doc: path => ({ get: async () => { const v = await json('data/' + path + '.json'); return { exists: true, data: () => v }; }, set: async () => { setTimeout(home, 0); } }),
    collection: name => ({ onSnapshot(ok, bad) {
      if (name !== 'attempts') json('data/' + name + '.json').then(o => ok(list(o)), bad);
      else { const o = {}; try { for (const k of Object.keys(localStorage)) if (k.startsWith('bg:try:')) o[k.slice(7)] = store.get(k.slice(3)); } catch {} ok(list(o)); }
    } }) };
};
$('copy').onclick = async () => { const t = JSON.stringify(Object.values(tries).map(({ code, ...a }) => a)); try { await navigator.clipboard.writeText(t); $('pmsg').textContent = 'Copied.'; } catch { $('pbox').hidden = false; $('ptext').value = t; $('pmsg').textContent = 'Copy the text above.'; } };
$('paste').onclick = () => { $('pbox').hidden = false; $('ptext').value = ''; $('ptext').focus(); };
$('pgo').onclick = () => { try { const L = JSON.parse($('ptext').value); if (!Array.isArray(L)) throw 0; let n = 0;
  for (const a of L) if (a && /^[\w-]+$/.test(a.id) && ['open', 'solved', 'shown'].includes(a.status) && !((tries[a.id]?.at || 0) >= (a.at || 0))) { tries[a.id] = { secs: 0, submits: 0, hints: 0, slowed: [], tags: [], ...a, secs: +a.secs || 0 }; store.set('try:' + a.id, tries[a.id]); n++; }
  $('pmsg').textContent = n ? `Added ${n} problem${n > 1 ? 's' : ''}.` : 'Nothing newer in there.'; $('pbox').hidden = true; home(); } catch { $('pmsg').textContent = "That isn't copied progress. Paste the whole text."; } };
$('theme').onclick = () => { const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; r.dataset.theme = dark ? 'light' : 'dark'; store.set('theme', r.dataset.theme); };

/* ---------- home ---------- */
const state = p => tries[p.id]?.status || '';
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function home() {
  if (!days.length) { $('hp').textContent = 'No problems yet. The first set is on its way.'; return; }
  const d = days[0], solved = x => x.problems.filter(p => state(p) === 'solved').length, set = d.problems.filter(p => p.level !== 'hard'), hard = days.flatMap(x => x.problems).find(p => p.level === 'hard');
  const left = set.filter(p => state(p) !== 'solved').length, W = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  $('hd').textContent = new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  $('ht').textContent = !left ? 'All fixed.' : left < set.length ? `${left} still broken.` : `${W[left] || left} broken program${left > 1 ? 's' : ''}.`;
  $('hp').textContent = !left ? 'New ones arrive tomorrow morning. The bonus problems are below if you want more.' : 'Read the statement, find every bug, pass the tests. The clock runs only while a problem is open.';
  let run = 0; for (const x of days) { if (solved(x)) run++; else if (x !== d) break; }
  $('streak').textContent = run > 1 ? `${run} sets in a row` : '';
  const N = { easy: 1, medium: 2, hard: 3 }, over = p => ['solved', 'shown'].includes(state(p)), next = set.find(p => !over(p)) || (hard && !over(hard) ? hard : null);
  const card = (p, name) => { const s = state(p), a = tries[p.id];
    const st = s === 'solved' ? `<span class="st">Solved in ${mmss(a.secs)}</span>` : s === 'shown' ? '<span class="st no">Solution opened</span>' : s ? `In progress, ${mmss(a.secs)}` : `Aim for ${esc(p.target)} minutes`;
    return `<article class="card prob ${s === 'solved' ? 'done' : ''}"><pre class="peek" aria-hidden="true">${esc(p.peek || '')}</pre><div class="in"><div class="lv">${[1, 2, 3].map(i => `<i class="${i <= N[p.level] ? 'on' : ''}"></i>`).join('')}${name || LEVEL[p.level] || ''}</div><h3>${esc(p.title)}</h3><div class="meta">${esc(p.lines)} lines, ${esc(p.style.split(',')[0].toLowerCase())}<br>${st}</div><button data-p="${esc(p.id)}" class="${p === next ? 'go' : ''}">${over(p) ? 'Review' : s ? 'Continue' : 'Start'}</button></div></article>`; };
  $('today').innerHTML = set.map(p => card(p)).join('');
  $('week').innerHTML = hard ? card(hard, 'Hard one of the week') : '';
  const B = Object.values(bonus).sort((a, b) => a.id < b.id ? -1 : 1), fresh = l => B.filter(p => p.level === l && !tries[p.id]);
  $('ask').innerHTML = Object.keys(LEVEL).map(l => { const n = fresh(l).length;
    return n ? `<button data-b="${l}">Give me ${l === 'easy' ? 'an' : 'a'} ${l} one<small>${n} ready</small></button>` : `<a class="btn" target="_blank" rel="noopener" href="https://github.com/Ian357123/DebugTrainer/issues/new?title=${encodeURIComponent('Bonus request: ' + l)}&body=${encodeURIComponent('Please add more ' + l + ' bonus problems.')}">Ask for more ${l} ones<small>none left</small></a>`; }).join('');
  $('bn').textContent = Object.keys(LEVEL).every(l => fresh(l).length) ? 'Extra problems for when the daily set is not enough. They open right away.' : 'Extra problems for when the daily set is not enough. Where none are left, the button opens a request on GitHub. The site owner\'s requests are filled with the next morning\'s set.';
  $('blist').innerHTML = B.filter(p => tries[p.id]).map(p => `<button data-p="${esc(p.id)}">${esc(p.title)} <span class="${state(p) === 'solved' ? 'd' : state(p) === 'shown' ? 'n' : 'o'}">${state(p) === 'solved' ? 'solved' : state(p) === 'shown' ? 'opened' : 'in progress'}</span></button>`).join('');
  const by = Object.fromEntries(days.map(x => [x.date, x])), now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - (now.getDay() + 6) % 7 - 77);
  let cal = '', total = 0; for (let i = 0; i < 84; i++) { const c = new Date(mon); c.setDate(mon.getDate() + i); const k = ymd(c), x = by[k], n = x ? solved(x) : 0; total += n; cal += `<i class="${k > ymd(now) ? 'x' : x ? 'l' + Math.ceil(3 * n / x.problems.length) : ''}" title="${nice(k)}${x ? `: ${n} of ${x.problems.length} solved` : ''}"></i>`; }
  $('cal').innerHTML = cal; $('cn').textContent = `${total} problem${total === 1 ? '' : 's'} solved. Each square is a day, and a fuller red means more of its set.`;
  const T = {}; for (const a of Object.values(tries)) if (a.status === 'solved' || a.status === 'shown') (a.tags || []).forEach((t, i) => { T[t] ??= [0, 0]; T[t][0]++; if ((a.slowed || []).includes(i)) T[t][1]++; });
  const L = Object.entries(T).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0] || b[1][0] - a[1][0]);
  $('wn').textContent = L.length ? 'How often you marked each bug type as slow in the debrief.' : 'Finish a problem and tick the bugs that slowed you down. They add up here by type.';
  $('tags').innerHTML = L.map(([t, [n, s]]) => `<div class="tag"><b>${esc(t)}</b><div class="bar"><i style="width:${s / n * 100}%"></i></div><span>${s} of ${n}</span></div>`).join('');
  $('olds').hidden = days.length < 2;
  $('days').innerHTML = days.slice(1).map(x => `<div class="day"><b>${nice(x.date)}</b>${x.problems.map(p => `<button data-p="${esc(p.id)}">${esc(p.title)}${state(p) === 'solved' ? ' <span class="d">solved</span>' : state(p) === 'shown' ? ' <span class="n">opened</span>' : ''}</button>`).join('')}</div>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) location.hash = 'p-' + b.dataset.p;
  const q = e.target.closest('[data-b]'); if (q) { const p = Object.values(bonus).filter(x => x.level === q.dataset.b && !tries[x.id]).sort((a, b) => a.id < b.id ? -1 : 1)[0]; if (p) location.hash = 'p-' + p.id; } });

/* ---------- opening a problem ---------- */
async function route() {
  if (location.hash.startsWith('#guide')) { if (P) { stash(); P = A = null; } $('home').hidden = $('solve').hidden = true; return; } // guide.js draws this view
  const id = /^#p-([\w-]+)$/.exec(location.hash)?.[1];
  if (!id) { if (P) { stash(); P = A = null; } $('solve').hidden = true; $('home').hidden = false; home(); return; }
  if (P?.id === id || !db) return;
  try {
    const p = cache[id] ??= (await db.doc('problems/' + id).get()).data();
    if (!p) { delete cache[id]; location.hash = ''; return; }
    if (location.hash !== '#p-' + id) return;
    if (P) stash();
    const mine = store.get('try:' + id); let a = tries[id]; if (mine && (!a || (mine.at || 0) > (a.at || 0))) a = mine;
    P = p; A = a ? { ...a, code: a.code ?? p.src } : { id, title: p.title, level: p.level, tags: p.bugs.map(b => b.tag), status: 'open', secs: 0, submits: 0, hints: 0, slowed: [], code: p.src, started: Date.now() };
    $('home').hidden = true; $('solve').hidden = false; scrollTo(0, 0);
    $('pt').textContent = p.title; $('pg').textContent = `${LEVEL[p.level]}, aim for ${p.target} min`;
    tab = A.status === 'open' ? 's' : 'd'; editor(A.code); pane(); clock(); result('<p class="note">Run examples to compile and try the examples. Submit runs every test, like the real judge. Failed submissions cost nothing.</p>' + custom()); toolchain().catch(() => {});
  } catch (e) { console.warn(e); location.hash = ''; }
}
addEventListener('hashchange', route);
$('back').onclick = () => { location.hash = ''; };
function stash() { if (A) { A.code = code(); save(A); } }
addEventListener('pagehide', stash);
const code = () => ed.getValue();
function editor(text) {
  if (!ed) {
    if (window.CodeMirror) {
      ed = CodeMirror($('ed'), { mode: 'text/x-c++src', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: true, matchBrackets: true, autoCloseBrackets: true, extraKeys: { 'Ctrl-Enter': () => go(false), 'Cmd-Enter': () => go(false), 'Shift-Ctrl-Enter': () => go(true), 'Shift-Cmd-Enter': () => go(true), 'Ctrl-/': 'toggleComment', 'Cmd-/': 'toggleComment' } });
      ed.getInputField().setAttribute('aria-label', 'Program source');
    } else { const t = document.createElement('textarea'); t.className = 'plain'; t.spellcheck = false; $('ed').append(t); ed = { getValue: () => t.value, setValue: v => { t.value = v; }, on: (_, f) => t.addEventListener('input', f), refresh() {} }; }
    ed.on('change', () => { if (A) { A.code = code(); A.at = Date.now(); store.set('try:' + A.id, A); } });
  }
  const keep = A; A = null; ed.setValue(text); ed.clearHistory?.(); A = keep; setTimeout(() => ed.refresh(), 0);
}
function clock() { if (A) $('clock').textContent = mmss(A.secs); }
let last = performance.now();
setInterval(() => { const n = performance.now(), d = (n - last) / 1000; last = n; if (A?.status === 'open' && !document.hidden && d < 5) { A.secs += d; clock(); if (Math.floor(A.secs) % 5 === 0) store.set('try:' + A.id, A); } }, 1000);

/* ---------- left side ---------- */
const inl = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>');
function md(t) { let h = '', li = false; for (const b of t.split('\n')) { const m = /^(#+) (.*)/.exec(b), l = /^\* (.*)/.exec(b); if (li && !l) { h += '</ul>'; li = false; } if (m) h += m[1].length > 2 ? `<h4>${inl(m[2])}</h4>` : `<h2>${inl(m[2])}</h2>`; else if (l) { if (!li) h += '<ul>'; li = true; h += `<li>${inl(l[1])}</li>`; } else if (b.trim()) h += `<p>${inl(b)}</p>`; } return h + (li ? '</ul>' : ''); }
const block = s => `<pre>${esc(s.replace(/\n$/, ''))}</pre>`;
function pane() {
  for (const k of 'shd') $('t-' + k).setAttribute('aria-selected', tab === k);
  $('lang').textContent = lang === 'ro' ? 'English' : 'Română'; $('lang').hidden = tab !== 's';
  const ro = lang === 'ro', over = A.status !== 'open'; let h = '';
  if (tab === 's') { h = md(ro ? P.ro : P.en); P.tests.filter(t => t.ex).forEach((t, i) => { h += `<h2>${ro ? 'Exemplul' : 'Example'} ${i + 1}</h2><div class="io"><div><span>${ro ? 'Intrare' : 'Input'}</span>${block(t.in)}</div><div><span>${ro ? 'Iesire' : 'Output'}</span>${block(t.out)}</div></div><p>${inl(ro ? t.ro : t.en)}</p>`; }); }
  if (tab === 'h') { h = P.hints.slice(0, A.hints).map((x, i) => `<h2>Hint ${i + 1}</h2><p>${inl(x)}</p>`).join('');
    if (A.hints < P.hints.length) h += `<p>${A.hints ? '' : 'The real contest has no hints, so give it a few minutes first.'}</p><button id="hint">Show hint ${A.hints + 1} of ${P.hints.length}</button>`;
    if (!over) h += `<h2>Stuck for good?</h2><p>Opening the solution ends this problem as not solved. It still counts towards what slows you down.</p><button id="give">Open the solution</button>`; }
  if (tab === 'd') h = !over ? '<h2>Solve it first</h2><p>The debrief lists every bug, the clue that gives it away and the fixed program. It opens once your code passes all tests, or when you open the solution from Hints.</p>' :
    `<h2>${A.status === 'solved' ? `Solved in ${mmss(A.secs)}` : 'Solution'}</h2><p>${A.submits} submission${A.submits === 1 ? '' : 's'}, ${A.hints} hint${A.hints === 1 ? '' : 's'}. There were ${P.bugs.length} bugs. Tick the ones that slowed you down.</p>` +
    P.bugs.map((b, i) => `<div class="bug"><h3>${esc(b.title)}</h3><span class="lab">${esc(b.tag)}, line ${b.line} of the fixed program</span>${b.bad.trim() && !b.good2 ? `<div class="lab">Broken</div>${block(dedent(b.bad))}` : ''}<div class="lab">Fixed</div>${block(dedent(b.good))}<p><b>The clue:</b> ${inl(b.clue)}</p><p>${inl(b.why)}</p><label><input type="checkbox" id="slow${i}" data-slow="${i}" ${A.slowed.includes(i) ? 'checked' : ''}>This one slowed me down</label></div>`).join('') +
    `<details><summary>The whole fixed program</summary>${block(P.good)}</details><p></p><button id="again">Start over from the broken code</button>`;
  $('pane').innerHTML = h;
}
const dedent = s => { const l = s.replace(/^\n+|\s+$/g, '').split('\n'), n = Math.min(...l.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); return l.map((x, i) => i === 0 && /^\S/.test(x) ? x : x.slice(/^\S/.test(l[0]) ? 0 : n)).join('\n'); };
for (const k of 'shd') $('t-' + k).onclick = () => { tab = k; pane(); $('pane').scrollTop = 0; };
$('lang').onclick = () => { lang = lang === 'ro' ? 'en' : 'ro'; store.set('lang', lang); pane(); };
$('pane').addEventListener('click', e => { const id = e.target.id;
  if (id === 'hint') { A.hints++; save(A); pane(); }
  if (id === 'give') { if (e.target.dataset.sure) { A.status = 'shown'; A.done = Date.now(); A.slowed = P.bugs.map((_, i) => i); save(A); tab = 'd'; pane(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Yes, end it and show me'; e.target.className = 'go'; } }
  if (id === 'again') { if (e.target.dataset.sure) { editor(P.src); A.code = P.src; save(A); result('<p class="note">Back to the broken program. Your first result stays saved.</p>' + custom()); tab = 's'; pane(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Yes, replace my code'; } } });
$('pane').addEventListener('change', e => { const i = e.target.dataset.slow; if (i === undefined) return; A.slowed = A.slowed.filter(x => x !== +i); if (e.target.checked) A.slowed.push(+i); save(A); });

/* ---------- compiler ---------- */
const FILES = { 'clang-1.wasm': 24822560, 'clang-2.wasm': 24822560, 'clang-3.wasm': 24822558, 'usr.json': 16122914, 'core2.wasm': 37626, 'core3.wasm': 5458, 'core4.wasm': 787 }, VER = 'clang22-13';
let tc, cw, waiting, pct = 0, tcText = '';
const idb = () => new Promise((r, j) => { const q = indexedDB.open('bug-gym', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
const idbOp = async (mode, f) => { const d = await idb(); return new Promise((r, j) => { const q = f(d.transaction('f', mode).objectStore('f')); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); }); };
async function load() {
  let files = null; try { files = await idbOp('readonly', s => s.get(VER)); } catch {}
  if (!files) {
    files = {}; let got = 0; const all = Object.values(FILES).reduce((a, b) => a + b);
    await Promise.all(Object.keys(FILES).map(async n => {
      const r = await fetch('cc/' + n); if (!r.ok) throw new Error('compiler file ' + n + ': ' + r.status);
      const parts = [], rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; pct = Math.min(99, Math.round(got / all * 100)); say(`Downloading the C++ compiler, ${pct}%. This happens once.`); }
      files[n] = await new Blob(parts).arrayBuffer(); }));
    try { await idbOp('readwrite', s => s.put(files, VER)); } catch {}
  }
  say('Starting the C++ compiler');
  cw = new Worker('cc/compiler.js', { type: 'module' });
  await new Promise((ok, no) => { cw.onerror = e => no(new Error(e.message || 'the compiler could not start')); cw.onmessage = ({ data }) => { if (data.ready) { say(''); ok(); } else if (data.fatal) { no(new Error(data.fatal)); waiting?.({ err: data.fatal }); } else waiting?.(data); }; cw.postMessage({ files }); });
}
const toolchain = () => tc ??= load().catch(e => { tc = null; say(''); throw e; });
function say(t) { tcText = t; const s = $('say'); if (s) s.textContent = t; }
async function compile(src) { await toolchain(); say('Compiling'); return new Promise(r => { waiting = r; cw.postMessage({ src }); }); }
const LIMIT = 3000;
function runAll(wasm, inputs, each) { // each test gets 3 s; a stuck program is stopped and the rest continue
  return new Promise(done => { const out = []; let from = 0;
    const start = () => { const w = new Worker('cc/runner.js', { type: 'module' }); let timer; const base = from, end = () => { clearTimeout(timer); w.terminate(); };
      const dead = (st, detail) => { end(); out[from] = { status: st, detail, out: '' }; each(from, out[from]); from++; from < inputs.length ? start() : done(out); };
      w.onerror = e => dead('crash', e.message);
      w.onmessage = ({ data }) => { if (data.end) { end(); done(out); } else if (data.fatal) dead('crash', data.fatal); else if (data.start !== undefined) timer = setTimeout(() => dead('timeout', ''), LIMIT); else { clearTimeout(timer); out[base + data.i] = data; from = base + data.i + 1; each(base + data.i, data); } };
      w.postMessage({ wasm, inputs: inputs.slice(base) }); };
    start(); });
}

/* ---------- running and judging ---------- */
const result = h => { $('res').innerHTML = h; };
const custom = () => `<details id="cd"><summary>Try your own input</summary><textarea id="cust" aria-label="Your own input" spellcheck="false">${esc(store.get('cust') || '')}</textarea><button id="crun">Run it</button><div id="cout"></div></details>`;
const WHY = { timeout: 'ran for more than 3 seconds', output: 'printed far too much (endless loop?)', crash: 'crashed', exit: 'stopped early' };
const why = r => WHY[r.status] + (r.detail ? ': ' + r.detail : '');
const tidy = s => s.replace(/\/usr\/include\/c\+\+\/v1\//g, '');
function rules(src) { const sq = s => s.replace(/\s+/g, ' '), bare = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''); for (const r of P.rules || []) { if (r.must && !sq(src).includes(sq(r.must))) return r.msg; if (r.ban && new RegExp(r.ban).test(bare)) return r.msg; } return ''; }
function flag(err) { marks.forEach(m => ed.removeLineClass?.(m, 'background', 'errline')); marks = []; for (const m of err.matchAll(/^main\.cpp:(\d+):\d+: error/gm)) if (ed.addLineClass) { ed.addLineClass(m[1] - 1, 'background', 'errline'); marks.push(m[1] - 1); } }
async function build(src) {
  result(`<h3 id="say">${esc(tcText || 'Compiling')}</h3>`);
  let c; try { c = await compile(src); } catch (e) { result(`<h3 class="badt">The compiler could not start</h3><p>${esc(e.message)}</p><p>Reload the page and try again.</p>`); return null; }
  flag(c.err || '');
  if (!c.wasm) { const n = (c.err.match(/: error:/g) || []).length; result(`<h3 class="badt">Doesn't compile${n ? `, ${n} error${n > 1 ? 's' : ''}` : ''}</h3><pre>${esc(tidy(c.err))}</pre>`); return null; }
  c.warn = c.err.includes('warning:') ? `<details><summary>Compiler warnings</summary><pre>${esc(tidy(c.err))}</pre></details>` : '';
  return c;
}
const lock = b => { busy = b; $('run').disabled = $('sub').disabled = b; };
async function go(all) {
  if (busy || !A) return; lock(true); const my = P, src = code(); A.code = src;
  try {
    if (all) { A.submits++; save(A); }
    const no = all && rules(src); if (no) { result(`<h3 class="badt">Not accepted</h3><p>${esc(no)}</p>`); return; }
    const c = await build(src); if (!c || P !== my) return;
    const T = all ? my.tests : my.tests.filter(t => t.ex), v = T.map(() => null);
    const chips = () => `<div class="chips">${v.map((x, i) => `<span class="${x === null ? '' : x ? 'p' : 'f'}">${T[i].ex ? 'Example' : 'Test'} ${i + 1}${x === null ? '' : x ? ' passed' : ' failed'}</span>`).join('')}</div>`;
    result('<h3>Running</h3>' + chips());
    const R = await runAll(c.wasm, T.map(t => t.in), (i, r) => { v[i] = r.status === 'ok' && same(r.out, T[i].out); if (P === my) result('<h3>Running</h3>' + chips()); });
    if (P !== my) return;
    const okAll = v.every(Boolean), n = v.filter(Boolean).length; let h = '';
    if (all && okAll) { const first = A.status === 'open'; if (first) { A.status = 'solved'; A.done = Date.now(); } save(A); h = `<h3 class="good">All ${T.length} tests passed. ${first ? `Solved in ${mmss(A.secs)}.` : ''}</h3>`; tab = 'd'; pane(); $('pane').scrollTop = 0; }
    else h = `<h3 class="${okAll ? 'good' : 'badt'}">${okAll ? 'Both examples pass. Submit to run the hidden tests.' : `${n} of ${T.length} passed`}</h3>`;
    h += chips();
    T.forEach((t, i) => { if (v[i]) return; const r = R[i], open = t.ex || A.status !== 'open';
      h += open ? `<h3>${t.ex ? 'Example' : 'Test'} ${i + 1}${r.status === 'ok' ? '' : ' ' + esc(why(r))}</h3><div class="io"><div><span>Expected</span>${block(clip(t.out))}</div><div><span>Your output</span>${block(clip(r.out) || '(nothing)')}</div></div>` : r.status === 'ok' ? '' : `<p>Test ${i + 1} ${esc(why(r))}</p>`; });
    if (all && !okAll && T.every((t, i) => v[i] || !t.ex)) h += '<p class="note">The examples pass, so a hidden test hits a case they don\'t cover. Read the statement again for rules the examples never use.</p>';
    result(h + c.warn + custom());
  } catch (e) { console.warn(e); result(`<h3 class="badt">Something went wrong</h3><p>${esc(e.message)}</p>`); } finally { say(''); lock(false); }
}
const clip = s => { const l = norm(s); return l.length > 60 ? l.slice(0, 60).join('\n') + `\n... ${l.length - 60} more lines` : l.join('\n'); };
$('run').onclick = () => go(false); $('sub').onclick = () => go(true);
$('res').addEventListener('input', e => { if (e.target.id === 'cust') store.set('cust', e.target.value); });
$('res').addEventListener('click', async e => { if (e.target.id !== 'crun' || busy) return; lock(true); const inp = $('cust').value;
  try { const c = await build(code()); if (!c) return; const [r] = await runAll(c.wasm, [inp], () => {}); result(custom()); $('cd').open = true; $('cout').innerHTML = `<div class="lab">Output${r.status === 'ok' ? '' : ', then the program ' + esc(why(r))}</div>${block(clip(r.out) || '(nothing)')}`; } finally { lock(false); } });
route(); boot();
