// The Strategy section. Shows itself at #guide and #guide-<section>; app.js leaves those addresses alone.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const inl = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(((?:https:\/\/|#)[^)\s]+)\)/g, (_, t, u) => `<a href="${u}"${u[0] === '#' ? '' : ' target="_blank" rel="noopener"'}>${t}</a>`);
const p = (...a) => a.map(t => `<p>${inl(t)}</p>`).join('');
const pre = s => `<pre>${esc(s)}</pre>`;
const table = (head, rows, cls = '') => `<div class="gt ${cls}"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

/* ---------- content ---------- */
const ROUTINE = [
  ['Compile before you read', 'Press build the moment the file is open. 10 of the 30 recent repair problems for grades 11-12 had a compile error, and the compiler finds those for free. Fix the first error only, then build again, because later errors are often echoes of the first. Read every warning: each one is a suspect with a line number.'],
  ['Turn the statement into a list of checks', 'The statement is the only description of correct behaviour. Go through it sentence by sentence and note each rule that can be wrong: "at least 3", "the first one in case of a tie", "every started hour", "print -1 if". You will tick these off against the code later. The rules that no example shows are the ones hidden tests go for.'],
  ['Read the whole program once, fixing nothing', 'Start at `main`. For each function, say in a few words what it should do, what goes in and what comes out. Mark odd lines with a comment and keep moving. Up to about 60 lines, read every line. In a longer file, read `main`, the names and the data structures, and leave function bodies for when the evidence points at them.'],
  ['Run the examples and find the first wrong value', 'Compare your output with the expected one from the top, and stop at the first difference. What comes after it may only be a consequence. Pick the smallest input that still goes wrong.'],
  ['Walk backwards from that value', 'Which line printed it? Did that line run when it should? If the value was already wrong there, which line gave it that value? Repeat. Each step throws away all the code that could not have touched the value, which is why this beats reading forward and hoping.'],
  ['Say the cause out loud, then check it once', 'Finish the sentence "it prints X because line N does Y". If you can\'t, you don\'t have a cause yet, only a feeling. Check it with one print, one breakpoint or one small input worked out on paper. If the check says no, drop the idea and undo anything you changed for it.'],
  ['Make the smallest fix and run everything again', 'Change one thing, then run all the examples. Never rewrite a function because it looks ugly. If the output did not change at all, your fix was not the cause, so take it out.'],
  ['Submit, then go back to your list', 'On Arena a failed attempt carries no penalty as far as its public pages show, so submit as soon as the examples pass. If it fails, go down your list from step 2 and point at the line that implements each rule. Then try the edges: the smallest n, equal values, the first and last element, zero, negatives, the largest numbers.'],
];
const BUGS = [
  ['condition', 11, 'Read it aloud next to the statement. Is it `<` or `<=`, `&&` or `||`, and is the test the right way round? What happens when both sides are equal?'],
  ['compile', 10, 'First error only. Missing prototype, missing `#include`, undeclared variable, a return type that does not match, junk characters.'],
  ['missing step', 9, 'What should this function do that no line does? Mark as visited, pop, advance the pointer, restore a value, copy the rest of the second array.'],
  ['edge case', 8, 'Go through n = 0, n = 1, the first element, the last element, start equal to finish, and a group that ends exactly at the end.'],
  ['order', 7, 'Is anything used after it was overwritten or removed? Are rows and columns, or two arguments, swapped? Is there a `return` before the clean-up?'],
  ['loop', 6, 'Check the start, the end and the step. In nested loops, does every line use its own variable? `i++` inside the `j` loop is a classic.'],
  ['formula', 6, 'Put one small example through it by hand. Look at `/` and `%`, `+` and `-`, `=` and `+=`, integer division and missing brackets.'],
  ['init', 3, 'Does every counter, sum and best value have a start? Is it reset for each test? A maximum that starts at 0 fails on negative numbers.'],
  ['reference', 2, 'Is the function or the loop changing a copy? Look for the missing `&` in parameters and in `for (auto x : v)`.'],
];
const SYMPTOMS = [
  ['It never ends', 'Loop step or loop variable, `unsigned` counting down past 0, a list or queue that never advances, a search that never marks visited.', 'Print the loop variable. The one that stops changing is the culprit.'],
  ['It crashes', 'Index out of range, recursion without a base case, null or dangling pointer, `pop` or `front` on something empty, division by zero.', 'Print with `endl` or use `cerr`, so the last line you see is really the last one reached.'],
  ['Zeros or empty text where data should be', 'Work was done on a copy, the result was never stored, a local variable hides the real one.', 'Print the value right after it is set and again in the caller.'],
  ['Different result on each run, or huge random numbers', 'Uninitialised variable, reading past an array, pointer to something that no longer exists.', 'Read the warnings, then check every variable declared without a value.'],
  ['Off by exactly one, or the last item is missing', '`<` against `<=`, start at 0 or 1, the final group never recorded after the loop.', 'Try n = 1 and n = 2 by hand.'],
  ['First query right, later ones wrong', 'Something is not reset between queries: a counter, a visited array, a global.', 'Swap two queries. If the second one is still the wrong one, something is left over from the first.'],
  ['Right on small numbers, negative or absurd on large ones', '`int` overflow, often in `a * b` before it is stored in a `long long`.', 'Multiply the limits from the statement. Above about 2 billion, `int` is not enough.'],
  ['Decimals come out whole', 'Integer division, or a `double` stored in an `int` on the way.', 'Check the types on both sides of every `/`.'],
  ['The exact opposite of what you expect', 'Inverted test, swapped `if` and `else`, comparison the wrong way round in a sort.', 'Look at the condition nearest to the output.'],
  ['Right values in the wrong places', 'Rows and columns swapped, arguments in the wrong order, a result written over its own input.', 'Use a 2 by 3 input. Square ones hide this.'],
  ['Examples pass, submission fails', 'A rule from the statement that no example shows, an edge case, a type that is too small, or `long`, which is 32-bit in MinGW and 64-bit on the Linux checker.', 'Back to the list from step 2.'],
];
const CAUGHT = [
  ['`if (a = 3)`', '-Wall'], ['`x & 1 == 0`', '-Wall'], ['`a == 3;` or `i + 1;` as a whole line', '-Wall'], ['`for (...);` with the body on the next line', '-Wall'], ['Missing braces with misleading indentation', '-Wall'],
  ['Variable used before it has a value', '-Wall'], ['Function that can end without `return`', '-Wall'], ['Fixed array read one past its end', '-Wall'], ['Loop that fills in copies of the elements, in simple cases', '-Wall'], ['`int` compared with `size()`', '-Wall'], ['Base class without a virtual destructor', '-Wall'],
  ['`if (...);`', '-Wextra'], ['`unsigned i; i >= 0`', '-Wextra'], ['Inner variable that hides an outer one', '-Wshadow'], ['`double` cut down to `int`', '-Wconversion'],
];
const SRC = `#include <iostream>
#include <string>
#include <vector>

using namespace std;

struct Student {
	string name;
	int best;
};

int longestStreak(const string& days)
{
	int best = 0, run = 0;
	for (size_t i = 0; i < days.size(); i++) {
		if (days[i] == 'P') {
			run++;
		} else {
			if (run > best)
				best = run;
			run = 0;
		}
	}
	return best;
}

int main()
{
	int n;
	cin >> n;

	vector<Student> students(n);
	for (Student s : students) {
		string days;
		cin >> s.name >> days;
		s.best = longestStreak(days);
	}

	int winner = 0;
	for (int i = 1; i < n; i++)
		if (students[i].best >= students[winner].best)
			winner = i;

	for (const Student& s : students)
		cout << s.name << " " << s.best << endl;
	printWinner(students[winner]);
	return 0;
}

void printWinner(const Student& s)
{
	if (s.best > 3)
		cout << "Winner: " << s.name << endl;
	else
		cout << "No winner" << endl;
}`;
const WALK = [
  { t: 'Try it yourself first', x: ['There are five bugs. Read the statement, look for them, then press Next to compare your path with this one.'], hi: [] },
  { t: 'Compile', x: ['One error, and it gives the line. The function exists, but below the place that calls it, so it needs a prototype above `main`.', 'Bug 1 is gone without reading any logic.'], hi: [46], out: "error: 'printWinner' was not declared in this scope", fix: 'void printWinner(const Student& s);   // above main' },
  { t: 'List the rules, read once', x: ['Four rules in the statement can be wrong in the code: longest run of P, at least 3, highest streak wins, first one in case of a tie.', 'The program has three parts: `main` reads, `longestStreak` counts, `printWinner` decides. Nothing gets fixed yet.'], hi: [12, 27, 50] },
  { t: 'Run the example, take the first wrong value', x: ['The names are missing and every streak is 0. The first wrong thing is the name, and it is a gift: names are never calculated, only read. So the fault is between reading and printing, and `longestStreak` is not the first suspect.'], hi: [45], out: ' 0\n 0\n 0\nNo winner' },
  { t: 'Walk backwards from the name', x: ['Line 45 prints `s.name` from `students`. Who writes into `students`? Only the reading loop. It says `Student s`, not `Student& s`, so every student is read into a copy that is thrown away.', 'Bug 2: work done on a copy.'], hi: [33, 35], fix: 'for (Student& s : students) {' },
  { t: 'Run again, first wrong value again', x: ['Ana is right and Mircel should be 4. What does Mircel have that Ana doesn\'t? `APPPP` ends in P. Trace it: `run` reaches 4, the loop ends, and `best` is only updated when an A comes.', 'Bug 3: the last group is never recorded. One student who works and one who doesn\'t told you more than reading the function would.'], hi: [18, 19, 20, 24], out: 'Ana 2\nMircel 0\nGigel 3\nNo winner', fix: 'if (run > best)      // after the loop\n\tbest = run;' },
  { t: 'The example passes, so check the list', x: ['The output is now correct and two bugs are still in there. This is the moment to go back to the rules and point at the line for each one.', '"At least 3": line 52 says `> 3`. Bug 4. The example\'s winner has 4, so it could never show this.', '"In case of a tie, the first": line 41 says `>=`, which takes the last one. Bug 5. The example has no tie at the top.'], hi: [41, 52], out: 'Ana 2\nMircel 4\nGigel 3\nWinner: Mircel', fix: 'if (s.best >= 3)\nif (students[i].best > students[winner].best)' },
  { t: 'Prove it with one small input', x: ['Two students, both with exactly 3: one input tests both rules. The answer must be Ana. Before the last two fixes it printed "No winner".', 'Two bugs came from the compiler and a glance at the output, one from comparing two cases, and two from the statement alone. Stopping when the example passed would have left you with a wrong submission.'], hi: [], inp: '2\nAna APPPA\nGigel APPPA', out: 'Ana 3\nGigel 3\nWinner: Ana' },
];
const STUDIES = [
  ['[Gugerty and Olson, 1986](https://www.academia.edu/102488941/Debugging_by_skilled_and_novice_programmers)', 'In the Pascal test, 9 of 10 skilled programmers found the bug, in about 14 minutes. 5 of 10 beginners did, in about 33. The first idea was right for 7 of the skilled and 2 of the beginners. No skilled programmer added a new bug in that test.', 'Steps 3 and 7. The authors put the gap down mostly to understanding the program better.'],
  ['[Vessey, 1985](https://archive.nyu.edu/bitstream/2451/14532/1/IS-85-12.pdf)', '16 professionals on one COBOL program. Those who grasped it in chunks and looked at the whole first needed about 16 minutes, the others about 28.', 'Step 3: overview before detail.'],
  ['[Uwano and others, eye tracking](https://naist-se.github.io/pastpublications/naistse-414.pdf)', 'Reviewers saw about 73% of the lines in the first 30% of their time. Those who cut this first look short took up to 2.5 times the average to find the bug.', 'Step 3. Only 5 people, so treat it as a hint.'],
  ['[LaToza and others, 2020](https://arxiv.org/pdf/1911.00046)', '28 developers. Those given written steps for working backwards from the wrong output got further than those left to their own way. Of 16 searches that went forward through the code, 3 found the defect.', 'Steps 4 and 5.'],
  ['[Alaboudi and LaToza, 2020](https://arxiv.org/pdf/2005.13652)', '20 developers. Those with a correct explanation early were about 5 times as likely to fix the defect. Most first guesses were wrong: 3 of 27 were right.', 'Step 6: say the cause, but expect to drop it.'],
  ['[Böhme and others, 2017](https://www.st.cs.uni-saarland.de/debugging/dbgbench/dbgbench.pdf)', 'Professionals fixed real bugs. 97% of the fixes passed the test they had, and only 58% were actually correct.', 'Step 8: passing examples prove little.'],
  ['[Sharafi and others](https://web.eecs.umich.edu/~weimerw/p/weimer-tse2022-strategy.pdf)', '36 students. Those who fixed both bugs jumped around the code about a third less.', 'Step 5: follow one trail instead of hopping.'],
  ['[Whalley and others, 2023](https://openrepository.aut.ac.nz/server/api/core/bitstreams/13abc70c-35ca-4cd4-8182-59c2f2b89e4a/content)', 'Three beginners studied closely. The strongest read the specification first and tested after each change. The others edited "just in case" and added new bugs.', 'Steps 2 and 7.'],
  ['[Michaeli and Romeike, 2019](https://computingeducation.de/pub/2019_Michaeli-Romeike_WIPSCE19.pdf)', 'Year 10 students. One group got about 10 minutes of teaching on a fixed debugging process and then fixed a median of 4 errors out of 9. The other group fixed 2.', 'A routine can be learned quickly. It is worth drilling.'],
];

/* ---------- page ---------- */
const PARTS = [
  ['routine', 'The routine', () => p('In the studies, skilled debuggers win mostly by understanding the program sooner. Their first guess is right more often, and they add fewer new bugs. This routine puts those habits in order.') +
    `<ol class="steps">${ROUTINE.map(([t, x]) => `<li><h3>${inl(t)}</h3>${p(x)}</li>`).join('')}</ol>` +
    `<h3>Which problem first</h3>` + p('The ranking goes by problems solved, then by total time to the first correct solution. So start with the problem you expect to finish soonest: spend a minute looking at all of them, and take short files with a clear wrong output before long ones. If times count from the start of the contest, short ones first also gives the lowest total.')],
  ['bugs', 'What is usually broken', () => p('These are the 30 problems for grades 11-12 from 2024 to 2026 that ask you to repair code, counted from the archive. The number says how many of the 30 had that kind of bug. When you have no lead, check in this order.') +
    `<div class="kinds">${BUGS.map(([t, n, q]) => `<div class="kind"><b>${t}</b><div class="bar" aria-hidden="true"><i style="width:${n / 11 * 100}%"></i></div><span>${n} of 30</span><p>${inl(q)}</p></div>`).join('')}</div>` +
    p('**Expect more than one.** 26 of the 30 needed at least two separate fixes, and four needed ten or more. The first fix that changes the output is rarely the end, so keep going until every rule in the statement has a line you trust.')],
  ['symptoms', 'From symptom to suspect', () => p('Wrong output has a shape, and the shape narrows things down before you read a line. Learn these until they are automatic.') + table(['What you see', 'Usual suspects', 'Quickest check'], SYMPTOMS, 'sym')],
  ['compiler', 'Let the compiler look first', () => p('g++ keeps most warnings to itself unless you ask, and they catch many of the exact slips these problems use. In Code::Blocks, open Settings, Compiler, Other compiler options, and paste this line. Do it before the contest clock starts if you are allowed to.') +
    pre('-std=c++17 -O2 -Wall -Wextra -Wshadow -Wconversion') +
    p('I tried 22 small versions of typical contest bugs with g++ 13. These settings flagged 17 of them. Older versions may miss a few.') +
    `<div class="cw"><div><h3>It warns you about</h3><ul>${CAUGHT.map(([c, f]) => `<li>${inl(c)} <small>${f}</small></li>`).join('')}</ul></div><div><h3>It says nothing about</h3><ul><li>${inl('Integer division: `double m = s / n;`')}</li><li>${inl('`i++` in the `j` loop')}</li><li>${inl('Overflow in `int * int`')}</li><li>${inl('A parameter changed in a copy')}</li><li>${inl('A macro without brackets')}</li></ul>${p('Your eyes are for this second list, and for every rule in the statement. No compiler knows those.')}</div></div>` +
    p('For crashes, `-g -fsanitize=address,undefined` names the exact line, but many Windows installs of g++ don\'t include it. `-D_GLIBCXX_DEBUG` checks vector indexes and works on more of them. Try both at home so you know what your setup has.', '`-Wconversion` is noisy. If it buries the rest, take it out.')],
  ['example', 'One program, start to finish', () => p('**Attendance.** Each of n students has a string of days, P for present and A for absent. Print each student\'s longest run of P. The winner is the student with the longest run, if it is at least 3. In case of a tie, the first one in the input wins. Otherwise print "No winner".') +
    `<div class="gio"><div><span>Input</span>${pre('3\nAna PPAPP\nMircel APPPP\nGigel PPPA')}</div><div><span>Expected output</span>${pre('Ana 2\nMircel 4\nGigel 3\nWinner: Mircel')}</div></div><div class="walk card"><div class="wcode" tabindex="0" role="region" aria-label="The broken program">${SRC.split('\n').map((l, i) => `<div data-l="${i + 1}"><i>${i + 1}</i><code>${esc(l) || ' '}</code></div>`).join('')}</div><div class="wsay"><small id="wn2"></small><div id="wtext" aria-live="polite"></div><div class="row"><button id="wprev">Back</button><button id="wnext" class="go">Next</button></div></div></div>`],
  ['stuck', 'When you are stuck', () => p('Being stuck usually means one of your beliefs is false and you have stopped checking it. If a few minutes pass without learning anything new, change the method instead of staring harder:') +
    `<ul>${['Cut the program in half. Print the key values in the middle. If they are right, the first half is innocent.', 'Work a tiny input out on paper, then run it. The first line where paper and program disagree is your bug.', 'Compare an input that works with the closest one that doesn\'t, and ask what only the second has.', 'Print the thing you are "sure" about. Read what the line says, not what it was meant to say. Names and comments can lie.', 'Undo every change that didn\'t help. Leftover experiments are new bugs.', 'If you still have nothing, move to the next problem and come back. One more problem solved is worth more than a better time on this one.'].map(x => `<li>${inl(x)}</li>`).join('')}</ul>` +
    p('**Watch for the limits on the fix.** Some problems lock lines, ban words such as `for`, or allow only a few changed lines. That is a clue too: the bug must be fixable within those lines.')],
  ['practice', 'How to get faster', () => p('Speed comes from recognising bugs, and that comes from seeing many and naming each one. With the problems on this site:') +
    `<ul>${['Follow the routine in the same order every time, even on easy ones, until you no longer think about it.', 'Before each run, say what you expect to see. A surprise is information.', 'In the debrief, read the clue for every bug, also those you found. Then ask what you could have looked at to see it a minute sooner.', 'Tick the bugs that slowed you down. The home page adds them up by type, and those types are the rows to reread above.', 'After a few days, redo a problem that went badly from the broken code. Aim for a clean path, not a remembered answer.', 'Use the time targets as a ceiling. As a rough split, give the first compile and the statement about a fifth of the time, and the first full read another fifth.'].map(x => `<li>${inl(x)}</li>`).join('')}</ul>`],
  ['evidence', 'What the research says', () => p('Every study below looks at people finding bugs in code. Most are small, some are old, and none is about olympiads, so they support the general order of the routine rather than exact minutes. The time split, the 60-line limit and the advice on choosing problems are judgement, not findings.') + table(['Study', 'What it found', 'Where it is used'], STUDIES, 'ev') +
    p('The bug counts come from the AcadNet IS problems of 2024 to 2026. Bugs were sorted by reading the official fixes, so another reader might file a few differently.')],
];

const css = document.querySelector('link[href$="guide.css"]');
if (!css) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'guide.css'; document.head.append(l); }
const home = document.getElementById('home'), solve = document.getElementById('solve');
const link = document.createElement('a'); link.href = '#guide'; link.id = 'glink'; link.textContent = 'Strategy';
home.querySelector('.bar1 .logo').after(link);
const page = document.createElement('main'); page.id = 'guide'; page.hidden = true; home.after(page);
let built = false, step = 0, title = document.title;

function build() {
  built = true;
  const logo = home.querySelector('.logo').outerHTML;
  page.innerHTML = `<nav class="wrap bar1">${logo}<a id="gback" href="#">All problems</a></nav><header class="wrap hero"><h1>Find the bug faster.</h1><p>A routine for repairing someone else's C++ against the clock, built from debugging research and 30 recent AcadNet IS problems.</p></header>
  <div class="wrap gcols"><nav class="toc" aria-label="Sections">${PARTS.map(([id, t]) => `<a href="#guide-${id}">${t}</a>`).join('')}</nav><div class="gbody">${PARTS.map(([id, t, f]) => `<section id="guide-${id}"><h2 tabindex="-1">${t}</h2>${f()}</section>`).join('')}</div></div>`;
  page.querySelector('#wprev').onclick = () => { step--; walk(); };
  page.querySelector('#wnext').onclick = () => { step = (step + 1) % WALK.length; walk(); };
  walk();
  const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) for (const a of page.querySelectorAll('.toc a')) a.toggleAttribute('aria-current', a.hash === '#' + e.target.id); }, { rootMargin: '-15% 0px -75% 0px' });
  page.querySelectorAll('section').forEach(s => seen.observe(s));
}
function walk() {
  const w = WALK[step], box = page.querySelector('.wcode');
  page.querySelector('#wn2').textContent = step ? `Step ${step} of ${WALK.length - 1}` : 'Before you start';
  page.querySelector('#wtext').innerHTML = `<h3>${inl(w.t)}</h3>${p(...w.x)}${w.inp ? `<span class="lab">Input</span>${pre(w.inp)}` : ''}${w.out ? `<span class="lab">${step === 1 ? 'The compiler says' : 'It prints'}</span>${pre(w.out)}` : ''}${w.fix ? `<span class="lab">Fix</span>${pre(w.fix)}` : ''}`;
  page.querySelector('#wprev').disabled = !step;
  page.querySelector('#wnext').textContent = step === WALK.length - 1 ? 'Start again' : 'Next';
  for (const d of box.children) d.classList.toggle('on', w.hi.includes(+d.dataset.l));
  const first = box.querySelector('.on'); box.scrollTop = first ? Math.max(0, first.offsetTop - box.offsetTop - 90) : 0;
}
function show() {
  const m = /^#guide(?:-(\w+))?$/.exec(location.hash);
  if (!m) { if (!page.hidden) { page.hidden = true; document.title = title; scrollTo(0, 0); } return; }
  if (!built) build();
  const fresh = page.hidden; home.hidden = solve.hidden = true; page.hidden = false; document.title = 'Strategy, Debug Trainer';
  const s = m[1] && document.getElementById('guide-' + m[1]);
  if (s) { s.scrollIntoView(); s.querySelector('h2').focus({ preventScroll: true }); } else if (fresh || !m[1]) scrollTo(0, 0);
}
addEventListener('hashchange', show);
show();
