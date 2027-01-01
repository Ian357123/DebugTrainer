import { same, norm } from './cc/wasi.js';
import { moving, setMoving, burst, ring, wake } from './fx.js';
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
  const alone = !window.claude?.use; $('move').hidden = !alone;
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

/* ---------- home ---------- */
let picks = [], sel = '';
const over = p => ['solved', 'shown'].includes(state(p));
function stage() { // the picker and the broken program behind it
  const p = picks.find(x => x.id === sel); if (!p) return; const s = state(p), a = tries[p.id];
  $('cfg').innerHTML = picks.map(x => `${x.level === 'hard' ? '<i></i>' : ''}<button data-s="${esc(x.id)}" aria-pressed="${x.id === sel}">${x.level === 'hard' ? 'hard one of the week' : LEVEL[x.level].toLowerCase()}${state(x) === 'solved' ? '<b aria-label="solved">&#10003;</b>' : state(x) === 'shown' ? '<b class="no" aria-label="solution opened">&times;</b>' : ''}</button>`).join('');
  const st = s === 'solved' ? `solved in ${mmss(a.secs)}` : s === 'shown' ? 'solution opened' : s ? `in progress, ${mmss(a.secs)}` : `aim for ${esc(p.target)} minutes`;
  const h = `<pre class="peek ${s === 'solved' ? 'lit' : ''}" aria-hidden="true">${esc(p.peek || '').split('\n').map(l => `<span>${l || ' '}</span>`).join('')}<u></u></pre><div class="about"><div><h2>${esc(p.title)}</h2><p>${esc(p.lines)} lines, ${esc(p.style.split(',')[0].toLowerCase())}, ${st}</p></div><button data-p="${esc(p.id)}" class="go">${over(p) ? 'Review' : s ? 'Continue' : 'Start'}</button><p class="keys"><kbd>&larr;</kbd> <kbd>&rarr;</kbd> choose <kbd>enter</kbd> ${over(p) ? 'review' : s ? 'continue' : 'start'} <kbd>t</kbd> themes</p></div>`;
  if (stage.was !== h) { $('stage').innerHTML = stage.was = h; act(s === 'solved'); }
  slide();
}
function slide() { const b = $('cfg').querySelector('[aria-pressed=true]'); if (!b) return; const s = $('cfg').style; s.setProperty('--x', b.offsetLeft + 'px'); s.setProperty('--y', b.offsetTop + 'px'); s.setProperty('--w', b.offsetWidth + 'px'); s.setProperty('--h', b.offsetHeight + 'px'); }
addEventListener('resize', slide); document.fonts?.ready.then(slide);
let scene = 0;
async function act(solved) { // the caret types the program out, then keeps finding characters that are wrong
  const my = ++scene, pre = $('stage').querySelector('pre'), L = [...pre.querySelectorAll('span')], T = L.map(l => l.textContent), u = pre.querySelector('u'), at = (l, c) => { u.style.setProperty('--l', l); u.style.setProperty('--c', c); };
  if (still()) return; const all = T.join('').length, t0 = performance.now(), len = Math.min(1300, 250 + all * 3); L.forEach(l => { l.textContent = ' '; });
  let done = 0; while (done < T.length) { await new Promise(requestAnimationFrame); if (my !== scene) return; if (still()) { L.forEach((l, i) => { l.textContent = T[i]; }); return; }
    let n = Math.min(1, (performance.now() - t0) / len) * all; for (let i = 0; i < T.length; i++) { if (n >= T[i].length) { if (i >= done) { L[i].textContent = T[i]; done = i + 1; at(i, T[i].length); } n -= T[i].length; } else { L[i].textContent = T[i].slice(0, n) || ' '; at(i, Math.floor(n)); break; } } }
  if (solved) { at(0, 0); return; }
  const words = T.slice(0, 7).flatMap((l, i) => [...l.matchAll(/[A-Za-z_]\w+|[-+*/<>=!]+|\d+/g)].map(m => [i, m.index, m[0]])).filter(w => w[1] < 60), G = '#%&?!<>{}=+*01xz';
  while (words.length) { await nap(900 + Math.random() * 1300); if (my !== scene) return; if ($('home').hidden || document.hidden || still()) continue;
    const [i, c, w] = words[Math.random() * words.length | 0]; at(i, c + w.length); await nap(160); if (my !== scene) return;
    const b = document.createElement('b'); L[i].replaceChildren(T[i].slice(0, c), b, T[i].slice(c + w.length));
    for (let k = 0; k < 9; k++) { b.textContent = [...w].map((x, q) => q < (k - 3) * w.length / 5 ? x : G[Math.random() * G.length | 0]).join(''); await nap(55); if (my !== scene) return; } L[i].textContent = T[i]; }
}
const choose = id => { sel = id; stage(); document.querySelector(`[data-s="${id}"]`)?.focus({ preventScroll: true }); };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || $('tp').open) return; const t = e.target;
  if (!$('home').hidden && (t === document.body || t.dataset?.s)) {
    const i = picks.findIndex(p => p.id === sel), to = { ArrowLeft: i - 1, ArrowRight: i + 1 }[e.key];
    if (picks[to]) { e.preventDefault(); choose(picks[to].id); }
    if (e.key === 'Enter' && sel && !(t.dataset?.s && t.dataset.s !== sel)) { e.preventDefault(); location.hash = 'p-' + sel; }
  } else if (!$('win').hidden && !$('solve').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); location.hash = ''; }
    if (e.key === 'Enter' && !t.closest?.('button,a,input,summary')) { e.preventDefault(); $('next')?.click(); }
  } else if (e.key === 'Escape' && !$('solve').hidden && $('ed').contains(t)) $('run').focus(); // a way out of the editor, where Tab indents
});
const state = p => tries[p.id]?.status || '';
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function home() {
  if (!days.length) { $('hp').textContent = 'No problems yet. The first set is on its way.'; return; }
  const d = days[0], solved = x => x.problems.filter(p => state(p) === 'solved').length, set = d.problems.filter(p => p.level !== 'hard'), hard = days.flatMap(x => x.problems).find(p => p.level === 'hard');
  const left = set.filter(p => state(p) !== 'solved').length, W = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  $('ht').textContent = !left ? 'All fixed' : left < set.length ? `${left} still broken` : `${W[left] || left} broken program${left > 1 ? 's' : ''}`;
  $('hp').textContent = new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + (left ? '' : '. New ones arrive tomorrow morning.');
  let run = 0; for (const x of days) { if (solved(x)) run++; else if (x !== d) break; }
  $('streak').textContent = run > 1 ? `${run} sets in a row` : '';
  picks = [...set, ...(hard ? [hard] : [])]; if (!picks.some(p => p.id === sel)) sel = (picks.find(p => !over(p)) || picks[0]).id;
  stage();
  const B = Object.values(bonus).sort((a, b) => a.id < b.id ? -1 : 1), fresh = l => B.filter(p => p.level === l && !tries[p.id]);
  $('ask').innerHTML = Object.keys(LEVEL).map(l => { const n = fresh(l).length;
    return n ? `<button data-b="${l}">Give me ${l === 'easy' ? 'an' : 'a'} ${l} one<small>${n} ready</small></button>` : `<a class="btn" target="_blank" rel="noopener" href="https://github.com/Ian357123/DebugTrainer/issues/new?title=${encodeURIComponent('Bonus request: ' + l)}&body=${encodeURIComponent('Please add more ' + l + ' bonus problems.')}">Ask for more ${l} ones<small>none left</small></a>`; }).join('');
  $('bn').textContent = Object.keys(LEVEL).every(l => fresh(l).length) ? 'Extra problems for when the daily set is not enough. They open right away.' : 'Extra problems for when the daily set is not enough. Where none are left, the button opens a request on GitHub. The site owner\'s requests are filled with the next morning\'s set.';
  $('blist').innerHTML = B.filter(p => tries[p.id]).map(p => `<button data-p="${esc(p.id)}">${esc(p.title)} <span class="${state(p) === 'solved' ? 'd' : state(p) === 'shown' ? 'n' : 'o'}">${state(p) === 'solved' ? 'solved' : state(p) === 'shown' ? 'opened' : 'in progress'}</span></button>`).join('');
  const by = Object.fromEntries(days.map(x => [x.date, x])), now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - (now.getDay() + 6) % 7 - 77);
  let cal = '', total = 0; for (let i = 0; i < 84; i++) { const c = new Date(mon); c.setDate(mon.getDate() + i); const k = ymd(c), x = by[k], n = x ? solved(x) : 0; total += n; cal += `<i class="${k > ymd(now) ? 'x' : x ? 'l' + Math.ceil(3 * n / x.problems.length) : ''}" title="${nice(k)}${x ? `: ${n} of ${x.problems.length} solved` : ''}"></i>`; }
  $('cal').innerHTML = cal; $('cn').textContent = `${total} problem${total === 1 ? '' : 's'} solved. Each square is a day, and a fuller yellow means more of its set.`;
  const T = {}; for (const a of Object.values(tries)) if (a.status === 'solved' || a.status === 'shown') (a.tags || []).forEach((t, i) => { T[t] ??= [0, 0]; T[t][0]++; if ((a.slowed || []).includes(i)) T[t][1]++; });
  const L = Object.entries(T).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0] || b[1][0] - a[1][0]);
  $('wn').textContent = L.length ? 'How often you marked each bug type as slow in the debrief.' : 'Finish a problem and tick the bugs that slowed you down. They add up here by type.';
  $('tags').innerHTML = L.map(([t, [n, s]]) => `<div class="tag"><b>${esc(t)}</b><div class="bar"><i style="width:${s / n * 100}%"></i></div><span>${s} of ${n}</span></div>`).join('');
  $('olds').hidden = days.length < 2;
  $('days').innerHTML = days.slice(1).map(x => `<div class="day"><b>${nice(x.date)}</b>${x.problems.map(p => `<button data-p="${esc(p.id)}">${esc(p.title)}${state(p) === 'solved' ? ' <span class="d">solved</span>' : state(p) === 'shown' ? ' <span class="n">opened</span>' : ''}</button>`).join('')}</div>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) location.hash = 'p-' + b.dataset.p;
  const k = e.target.closest('[data-s]'); if (k) choose(k.dataset.s);
  const q = e.target.closest('[data-b]'); if (q) { const p = Object.values(bonus).filter(x => x.level === q.dataset.b && !tries[x.id]).sort((a, b) => a.id < b.id ? -1 : 1)[0]; if (p) location.hash = 'p-' + p.id; } });

/* ---------- opening a problem ---------- */
async function route() {
  if (location.hash.startsWith('#guide')) { if (P) { stash(); P = A = null; } $('home').hidden = $('solve').hidden = true; return; } // guide.js draws this view
  const id = /^#p-([\w-]+)$/.exec(location.hash)?.[1];
  if (!id) { const from = !$('solve').hidden; if (P) { stash(); P = A = null; } const show = () => { if (P || location.hash.startsWith('#guide')) return; $('solve').hidden = true; $('home').hidden = false; home(); wake(); }; from ? swap(show) : show(); return; }
  if (P?.id === id || !db) return;
  try {
    const p = cache[id] ??= (await db.doc('problems/' + id).get()).data();
    if (!p) { delete cache[id]; location.hash = ''; return; }
    if (location.hash !== '#p-' + id) return;
    if (P) stash();
    const mine = store.get('try:' + id); let a = tries[id]; if (mine && (!a || (mine.at || 0) > (a.at || 0))) a = mine;
    P = p; A = a ? { ...a, code: a.code ?? p.src } : { id, title: p.title, level: p.level, tags: p.bugs.map(b => b.tag), status: 'open', secs: 0, submits: 0, hints: 0, slowed: [], code: p.src, started: Date.now() };
    A.runs ??= []; await swap(() => { if (P !== p) return; $('home').hidden = true; $('solve').hidden = false; unwin(); seq++; clearTimeout(soon); scrollTo(0, 0);
    $('pt').textContent = p.title; $('pg').textContent = `${LEVEL[p.level]}, aim for ${p.target} min`;
    tab = A.status === 'open' ? 's' : 'd'; editor(A.code); pane(); clock(); enter(); });
    if (P !== p) return; segs(p.tests.filter(t => t.ex)); say(tcText); result('<p class="note">Edit the program and the examples run by themselves. Submit runs every test, like the real judge. Failed submissions cost nothing.</p>' + custom()); changes(); toolchain().catch(() => {});
  } catch (e) { console.warn(e); location.hash = ''; }
}
const swap = async f => { if (!document.startViewTransition || still() || document.hidden) return f(); const v = document.startViewTransition(f); v.ready.catch(() => {}); v.finished.catch(() => {}); return v.updateCallbackDone; };
const enter = () => { $('solve').classList.remove('enter'); void $('solve').offsetWidth; $('solve').classList.add('enter'); };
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
    ed.on('change', () => { if (A) { A.code = code(); A.at = Date.now(); store.set('try:' + A.id, A); later(); } });
    caret();
  }
  const keep = A; A = null; ed.setValue(text); ed.clearHistory?.(); A = keep; setTimeout(() => ed.refresh(), 0);
}
function clock() { if (!A) return; $('clock').textContent = mmss(A.secs); const k = A.secs / (P.target * 60); $('pace').style.setProperty('--k', Math.min(1, k)); $('pace').classList.toggle('late', k > 1 && A.status === 'open'); }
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
  if (id === 'again') { if (e.target.dataset.sure) { editor(P.src); A.code = P.src; save(A); changes(); segs(P.tests.filter(t => t.ex)); say(''); result('<p class="note">Back to the broken program. Your first result stays saved.</p>' + custom()); tab = 's'; pane(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Yes, replace my code'; } } });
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
function say(t, c = '') { tcText = tc && !cw ? t : ''; $('say').textContent = t; $('say').className = c; $('strip').style.setProperty('--load', cw ? 0 : pct / 100); }
let line = Promise.resolve(); // the compiler takes one program at a time
function compile(src) { const r = line.then(async () => { await toolchain(); return new Promise(r => { waiting = r; cw.postMessage({ src }); }); }); line = r.catch(() => {}); return r; }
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
  let c; try { c = await compile(src); } catch (e) { say('The compiler could not start', 'badt'); result(`<p>${esc(e.message)}</p><p>Reload the page and try again.</p>`); return null; }
  return c;
}
function broken(c) { const n = (c.err.match(/: error:/g) || []).length; say(`Doesn't compile${n ? `, ${n} error${n > 1 ? 's' : ''}` : ''}`, 'badt'); result(`<pre>${esc(tidy(c.err))}</pre>${custom()}`); }
const warned = c => c.err.includes('warning:') ? `<details><summary>Compiler warnings</summary><pre>${esc(tidy(c.err))}</pre></details>` : '';
const lock = b => { busy = b; $('run').disabled = $('sub').disabled = b; };
const nap = ms => new Promise(r => setTimeout(r, ms)), still = () => !moving();

/* one segment per test; they fill as the tests pass */
function segs(T, old = []) { $('segs').innerHTML = T.map((t, i) => `<span class="${old[i] ?? ''}" role="img">${i + 1}</span>`).join(''); T.forEach((t, i) => mark(i, old[i], t)); }
function mark(i, s, t) { const el = $('segs').children[i]; if (!el) return; el.className = s || ''; el.setAttribute('aria-label', `${t.ex ? 'Example' : 'Test'} ${i + 1}${s === 'p' ? ' passed' : s === 'f' ? ' failed' : ''}`); el.title = el.getAttribute('aria-label'); }
const noted = (n, of, sub) => { if (A.status !== 'open' && !sub) return; const r = A.runs, l = r[r.length - 1], x = { t: Math.round(A.secs), n, of, sub: sub ? 1 : 0 }; if (sub || !l || l.n !== n || l.of !== of) { r.push(x); if (r.length > 80) r.splice(1, 1); } };

const pop = (i, k) => { const b = $('segs').children[i]?.getBoundingClientRect(); if (b) burst(b.left + b.width / 2, b.top + 5, { n: 6 + 2 * Math.min(k, 8), power: 130 + 18 * Math.min(k, 8), s: 5, life: .7 }); };
let seq = 0, soon, livePass = null;
function later() { // the examples run by themselves shortly after the last edit
  clearTimeout(soon); soon = setTimeout(() => { changes(); if (store.get('live') !== false && cw) go(false, true); }, 700);
}
async function go(all, live = false) {
  if (busy || !A) return; if (!live) { clearTimeout(soon); changes(); lock(true); }
  const my = P, src = code(), n0 = ++seq, gone = () => P !== my || seq !== n0; A.code = src;
  try {
    if (all) { A.submits++; save(A); }
    const no = all && rules(src); if (no) { say('Not accepted', 'badt'); result(`<p>${esc(no)}</p>` + custom()); snd('fail'); return; }
    const T = all ? my.tests : my.tests.filter(t => t.ex), v = T.map(() => null);
    if (!live) { segs(T); if (cw) say('Compiling'); }
    const c = await build(src); if (!c || gone()) return; flag(c.err || '');
    if (!c.wasm) { noted(0, T.length, all); if (live && document.activeElement?.id === 'cust') return; segs(T); livePass = null; broken(c); if (!live) snd('fail'); return; }
    if (!live) say('Running');
    const got = T.map(() => { let r; const p = new Promise(x => r = x); p.ok = r; return p; });
    const all_ = runAll(c.wasm, T.map(t => t.in), (i, r) => { v[i] = r.status === 'ok' && same(r.out, T[i].out); got[i].ok(); });
    if (!live) { const gap = still() ? 0 : Math.min(110, 900 / T.length); let up = 0;
      for (let i = 0; i < T.length; i++) { await got[i]; if (gone()) return; mark(i, v[i] ? 'p' : 'f', T[i]); if (v[i]) pop(i, up); snd(v[i] ? 'pass' : 'miss', v[i] ? up++ : 0); if (gap) await nap(gap); } }
    const R = await all_; if (gone()) return;
    const okAll = v.every(Boolean), n = v.filter(Boolean).length; let h = '';
    if (live) { const was = livePass ?? v.map(() => false), fresh = v.map((x, i) => x && !was[i]); segs(T, v.map(x => x ? 'p' : 'f')); fresh.forEach((x, i) => { if (!x) $('segs').children[i].classList.add('calm'); else pop(i, i + 2); }); if (fresh.some(Boolean)) snd('pass', n); }
    if (!all) livePass = v;
    noted(n, T.length, all);
    if (all && okAll) { const first = A.status === 'open'; if (first) { A.status = 'solved'; A.done = Date.now(); } save(A); say(`All ${T.length} tests passed`, 'good'); tab = 'd'; pane(); $('pane').scrollTop = 0; result(custom()); snd('win'); await nap(still() ? 0 : 120); await sweep(); if (!gone()) { await swap(() => win(first)); party(); } return; }
    say(okAll ? 'Examples pass. Submit to run the hidden tests.' : `${n} of ${T.length} passed`, okAll ? 'good' : 'badt'); if (all) { $('segs').classList.remove('shake'); void $('segs').offsetWidth; $('segs').classList.add('shake'); }
    T.forEach((t, i) => { if (v[i]) return; const r = R[i], open = t.ex || A.status !== 'open';
      h += open ? `<h3>${t.ex ? 'Example' : 'Test'} ${i + 1}${r.status === 'ok' ? '' : ' ' + esc(why(r))}</h3><div class="io"><div><span>Expected</span>${block(clip(t.out))}</div><div><span>Your output</span>${block(clip(r.out) || '(nothing)')}</div></div>` : r.status === 'ok' ? '' : `<p>Test ${i + 1} ${esc(why(r))}</p>`; });
    if (all && !okAll && T.every((t, i) => v[i] || !t.ex)) h += '<p class="note">The examples pass, so a hidden test hits a case they don\'t cover. Read the statement again for rules the examples never use.</p>';
    if (live && document.activeElement?.id === 'cust') return;
    result(h + warned(c) + custom());
  } catch (e) { console.warn(e); if (!gone()) { say('Something went wrong', 'badt'); result(`<p>${esc(e.message)}</p>`); } } finally { if (!live) lock(false); }
}
const clip = s => { const l = norm(s); return l.length > 60 ? l.slice(0, 60).join('\n') + `\n... ${l.length - 60} more lines` : l.join('\n'); };
$('run').onclick = () => go(false); $('sub').onclick = () => go(true);
$('res').addEventListener('input', e => { if (e.target.id === 'cust') store.set('cust', e.target.value); });
$('res').addEventListener('click', async e => { if (e.target.id !== 'crun' || busy) return; lock(true); const inp = $('cust').value;
  try { say('Compiling'); const c = await build(code()); if (!c) return; say(''); const [r] = await runAll(c.wasm, [inp], () => {}); result(custom()); $('cd').open = true; $('cout').innerHTML = `<div class="lab">Output${r.status === 'ok' ? '' : ', then the program ' + esc(why(r))}</div>${block(clip(r.out) || '(nothing)')}`; } finally { lock(false); } });

/* ---------- what you changed ---------- */
function diff(a, b) { // groups of changed lines; spacing alone is not a change
  a = a.split('\n'); b = b.split('\n'); const k = s => s.replace(/\s+/g, ''), A_ = a.map(k), B_ = b.map(k); let s = 0, x = a.length, y = b.length;
  while (s < x && s < y && A_[s] === B_[s]) s++; while (x > s && y > s && A_[x - 1] === B_[y - 1]) { x--; y--; }
  const w = y - s + 1, L = new Uint16Array((x - s + 1) * w); for (let i = x - s - 1; i >= 0; i--) for (let j = w - 2; j >= 0; j--) L[i * w + j] = A_[s + i] === B_[s + j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const out = []; let i = 0, j = 0, g = null; while (i < x - s || j < w - 1) {
    if (i < x - s && j < w - 1 && A_[s + i] === B_[s + j]) { i++; j++; g = null; continue; }
    if (!g) out.push(g = { at: s + j, old: [], now: [] });
    if (j >= w - 1 || (i < x - s && L[(i + 1) * w + j] >= L[i * w + j + 1])) g.old.push(a[s + i++]); else g.now.push(b[s + j++]); }
  return out.map(g => ({ ...g, old: g.old.filter(l => l.trim()), lines: g.now.map((l, q) => g.at + q) , now: g.now.filter(l => l.trim()) })).filter(g => g.old.length || g.now.length);
}
let changed = [];
function changes() { if (!P || !ed.addLineClass) return; changed.forEach(h => ed.removeLineClass(h, 'gutter', 'chg')); changed = [];
  for (const g of diff(P.src, code())) for (const l of g.lines.length ? g.lines : [Math.min(g.at, ed.lineCount() - 1)]) changed.push(ed.addLineClass(l, 'gutter', 'chg')); }
async function sweep() { // the repaired lines light up one after another
  if (!ed.addLineClass || still()) return; const L = [...changed]; if (!L.length) return nap(300);
  ed.scrollIntoView({ line: ed.getLineNumber(L[0]) ?? 0, ch: 0 }, 120); const gap = Math.min(90, 600 / L.length);
  for (const h of L) { ed.addLineClass(h, 'background', 'fixed'); const n = ed.getLineNumber(h), b = n !== null && ed.charCoords({ line: n, ch: Math.ceil(h.text.length / 2) }, 'window'), box = $('ed').getBoundingClientRect(); if (b && b.top > box.top - 10 && b.top < box.bottom) { burst(b.left, b.top + 10, { text: h.text, n: 16, power: 300, life: 1.3 }); ring(b.left, b.top + 10, 110); } await nap(gap); } await nap(650); L.forEach(h => ed.removeLineClass(h, 'background', 'fixed')); }

/* ---------- the result screen ---------- */
function unwin() { $('win').hidden = true; $('solve').classList.remove('won'); }
function win(first) {
  const D = diff(P.src, A.code), n = D.reduce((s, g) => s + Math.max(g.old.length, g.now.length), 0), aim = P.target * 60, list = P.date && days.find(d => d.date === P.date)?.problems || [];
  const best = Object.values(tries).filter(t => t.id !== A.id && t.level === P.level && t.status === 'solved' && t.secs).map(t => t.secs), pb = first && best.length && A.secs < Math.min(...best);
  const next = [...list, ...picks].find(p => p.id !== A.id && !over(p)) || Object.values(bonus).sort((a, b) => a.id < b.id ? -1 : 1).find(p => !tries[p.id]);
  const said = !first ? 'Fixed again. Your first time is the one that counts.' : pb ? `Your fastest ${P.level} one yet, ${mmss(Math.min(...best) - A.secs)} quicker than before.` : A.secs <= aim ? `${mmss(aim - A.secs)} under the target.` : `${mmss(A.secs - aim)} over the target.`;
  const stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, r = A.runs || [], end = Math.max(A.secs, 1);
  const pts = [[0, 0], ...r.map(x => [Math.min(100, x.t / end * 100), x.of ? x.n / x.of * 100 : 0])];
  const path = pts.map(([x, y], i) => (i ? `H${x}V` : `M${x} `) + (100 - y)).join('');
  $('win').innerHTML = `<div class="head"><div><h2 tabindex="-1" id="wh">${esc(P.title)}, fixed</h2><p class="${pb ? 'pb' : ''}">${said}</p></div><div class="acts">${next ? `<button id="next" class="go" data-p="${esc(next.id)}">Next: ${esc(next.title)}</button>` : ''}<button id="deb">Debrief</button><button id="all" class="quiet">All problems</button></div></div>
  <div class="sum"><dl>${stat('time', `<strong id="big">${mmss(A.secs)}</strong>`)}${stat('target', mmss(aim))}${stat('submissions', A.submits)}${stat('hints', A.hints)}${stat('lines changed', n)}</dl>
  ${r.length > 1 ? `<figure><div class="plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${path}"/></svg>${r.filter(x => x.sub).map(x => `<i style="left:${Math.min(100, x.t / end * 100)}%;top:${100 - (x.of ? x.n / x.of * 100 : 0)}%" title="Submission, ${x.n} of ${x.of} passed"></i>`).join('')}</div><figcaption><span>0:00</span><span>share of tests passing, dots are submissions</span><span>${mmss(A.secs)}</span></figcaption></figure>` : ''}</div>
  <div class="both"><section><h3>Your fix</h3><div class="df">${D.map(g => `<div><small>line ${g.at + 1}</small>${g.old.map(l => `<del>${esc(l.trim())}</del>`).join('')}${g.now.map(l => `<ins>${esc(l.trim())}</ins>`).join('')}</div>`).join('') || '<p class="note">No lines changed.</p>'}</div></section>
  <section><h3>Which bugs slowed you down?</h3><div class="slow">${P.bugs.map((b, i) => `<button data-slow="${i}" aria-pressed="${A.slowed.includes(i)}"><b>${esc(b.title)}</b><small>${esc(b.tag)}</small></button>`).join('')}</div></section></div>
  <p class="keys">${next ? '<kbd>enter</kbd> next problem ' : ''}<kbd>esc</kbd> all problems</p>`;
  $('win').hidden = false; $('solve').classList.add('won'); scrollTo(0, 0); $('win').scrollTop = 0; $('wh').focus({ preventScroll: true });
  if (!still() && first) { const t0 = performance.now(), to = A.secs, el = $('big'); (function up() { const k = Math.min(1, (performance.now() - t0) / 700); el.textContent = mmss(to * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected) requestAnimationFrame(up); })(); }
}
$('win').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'all') location.hash = ''; if (b.id === 'deb') { unwin(); tab = 'd'; pane(); ed.refresh?.(); $('t-d').focus(); }
  if (b.dataset.slow) { const i = +b.dataset.slow, on = !A.slowed.includes(i); A.slowed = A.slowed.filter(x => x !== i); if (on) A.slowed.push(i); b.setAttribute('aria-pressed', on); save(A); pane(); } });

function party() { const r = $('big')?.getBoundingClientRect(); if (!r || still()) return; const x = r.left + r.width / 2, y = r.top + r.height / 2, text = diff(P.src, A.code).flatMap(g => g.now).join('');
  ring(x, y, 420, 'main', .9); ring(x, y, 240, 'ink', .7); burst(x, y, { text: text || '{}();', n: 70, power: 620, life: 2 }); if ($('win').querySelector('.pb')) for (const k of [.2, .5, .8]) setTimeout(() => { burst(innerWidth * k, innerHeight * .35, { n: 50, power: 460, s: 9, life: 1.8 }); ring(innerWidth * k, innerHeight * .35, 200); }, 350 + k * 700); }

/* ---------- typing feel: gliding caret, quiet header, sound ---------- */
function caret() {
  if (!ed.cursorCoords) return; const c = document.createElement('div'); c.id = 'caret'; ed.display.cursorDiv.parentNode.append(c); let t;
  const put = () => { const p = ed.cursorCoords(null, 'div'); c.style.transform = `translate(${p.left}px,${p.top}px)`; c.style.height = p.bottom - p.top + 'px'; c.classList.add('on'); clearTimeout(t); t = setTimeout(() => c.classList.remove('on'), 500); };
  ed.on('cursorActivity', put); ed.on('refresh', put); ed.on('focus', put);
  ed.on('keydown', (_, e) => { if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') { if (!e.ctrlKey && !e.metaKey) { document.body.classList.add('typing'); if (e.key.length === 1 && e.key !== ' ') setTimeout(() => { const b = ed.cursorCoords(null, 'window'); burst(b.left, b.bottom - 4, { n: 3, power: 85, s: 3.5, life: .45 }); }, 0); if (store.get('snd') === 'keys') snd('key'); } } });
  ed.on('blur', () => document.body.classList.remove('typing'));
}
addEventListener('mousemove', e => { if (e.movementX || e.movementY) document.body.classList.remove('typing'); });
let ac; const SND = { results: 'sound: results', keys: 'sound: keys too', off: 'sound: off' };
const mode = () => SND[store.get('snd')] ? store.get('snd') : 'results';
function snd(k, up = 0) {
  if (mode() === 'off') return; try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const note = (f, at, len, vol, type = 'triangle') => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); };
    const S = [0, 2, 4, 7, 9], hz = i => 392 * 2 ** ((S[i % 5] + 12 * Math.floor(i / 5)) / 12);
    if (k === 'pass') note(hz(Math.min(up, 12)), 0, .16, .09); if (k === 'miss') note(130, 0, .14, .1); if (k === 'fail') { note(147, 0, .16, .1); note(110, .09, .22, .1); }
    if (k === 'key') note(1500 + Math.random() * 300, 0, .025, .035, 'square'); if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => note(f, i * .075, .5, .08)); } catch {}
}
const opts = () => { $('snd').textContent = SND[mode()]; $('live').textContent = store.get('live') === false ? 'auto-run: off' : 'auto-run: on'; };
$('snd').onclick = () => { const k = Object.keys(SND); store.set('snd', k[(k.indexOf(mode()) + 1) % 3]); opts(); snd('pass', 2); };
$('live').onclick = () => { store.set('live', store.get('live') === false); opts(); if (A && store.get('live')) later(); };
opts();

/* ---------- theme picker: moving through the list previews each one ---------- */
{ let was = '', list = [], i = 0; const cap = n => n || 'match my device', names = () => [...(window.claude ? [''] : []), ...Object.keys(THEMES)];
  const draw = () => { const q = $('tq').value.trim().toLowerCase(); list = names().filter(n => cap(n).includes(q)); i = Math.max(0, list.indexOf(window.skin));
    $('tl').innerHTML = list.map((n, k) => { const t = THEMES[n]; return `<div role="option" id="to${k}" data-i="${k}">${cap(n)}${t ? `<span style="background:${t.bg}">${[t.main, t.ink, t.type].map(c => `<i style="background:${c}"></i>`).join('')}</span>` : ''}</div>`; }).join('') || '<p>No theme by that name.</p>'; mark(); };
  const mark = () => { [...$('tl').children].forEach((d, k) => d.setAttribute('aria-selected', k === i)); $('tq').setAttribute('aria-activedescendant', 'to' + i); };
  const see = k => { if (!list.length) return; i = (k + list.length) % list.length; mark(); setSkin(list[i]); $('tl').children[i].scrollIntoView({ block: 'nearest' }); };
  const keep = () => { store.set('skin', window.skin); was = window.skin; $('tp').close(); burst(innerWidth / 2, innerHeight * .3, { n: 40, power: 420, s: 8, life: 1.2 }); };
  const label = () => { $('fxb').textContent = moving() ? 'effects: on' : 'effects: off'; };
  const open = () => { was = window.skin; $('tq').value = ''; label(); $('tp').showModal(); draw(); $('tl').children[i]?.scrollIntoView({ block: 'center' }); $('tq').focus(); };
  document.querySelectorAll('.th').forEach(b => { b.onclick = open; });
  $('tq').oninput = () => { draw(); if (list.length) see(i); };
  $('tp').addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); see(i + (e.key === 'ArrowDown' ? 1 : -1)); } if (e.key === 'Enter' && e.target === $('tq') && list.length) { e.preventDefault(); keep(); } });
  $('tl').addEventListener('mousemove', e => { const d = e.target.closest('[data-i]'); if (d && +d.dataset.i !== i && (e.movementX || e.movementY)) { i = +d.dataset.i; mark(); setSkin(list[i]); } });
  $('tl').onclick = e => { const d = e.target.closest('[data-i]'); if (d) { i = +d.dataset.i; setSkin(list[i]); keep(); } };
  $('tp').onclick = e => { if (e.target === $('tp')) $('tp').close(); };
  $('tp').addEventListener('close', () => { if (window.skin !== was) setSkin(was); });
  $('rnd').onclick = () => { $('tq').value = ''; draw(); let k; do k = Math.random() * list.length | 0; while (k === i); see(k); store.set('skin', window.skin); was = window.skin; };
  $('fxb').onclick = () => { setMoving(!moving()); label(); stage.was = ''; stage(); };
  addEventListener('keydown', e => { if (e.key === 't' && !e.ctrlKey && !e.metaKey && !e.altKey && !$('tp').open && (!$('home').hidden || !$('win').hidden) && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); open(); } });
}
route(); boot();
