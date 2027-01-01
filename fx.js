/* Motion: what drifts behind the home page, and the sparks in front. Everything stops with "effects: off" or the system's reduced motion setting. */
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion:reduce)');
let on = true; try { on = localStorage.getItem('bg:fx') !== 'false'; } catch {}
export const moving = () => on && !calm.matches;
export const setMoving = v => { on = v; try { localStorage.setItem('bg:fx', v); } catch {} root.classList.toggle('calm', !moving()); wake(); };
root.classList.toggle('calm', !moving());
const layer = z => { const c = document.createElement('canvas'); c.className = 'fx'; c.style.zIndex = z; c.setAttribute('aria-hidden', 'true'); document.body.append(c); return c; };
const back = layer(-1), front = layer(60), B = back.getContext('2d'), F = front.getContext('2d');
let W, H, col = {}, kind = 'dust', drift = [], bits = [], rings = [], raf = 0, last = 0;
const R = (a, b) => a + Math.random() * (b - a), pick = s => s[Math.random() * s.length | 0];
const size = () => { const d = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; for (const [c, x] of [[back, B], [front, F]]) { c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); } seed(); };
const look = () => { const s = getComputedStyle(root), t = window.THEMES[window.skin]; for (const k of ['main', 'ink', 'soft', 'err']) col[k] = t ? t[k] : s.getPropertyValue('--' + k).trim(); kind = t ? t.fx : 'dust'; seed(); wake(); };
const GL = '{}();<>=!&|+-*/[]0123456789';
function seed() { const n = Math.round(Math.min(1, W / 1100) * { dust: 34, rain: 46, stars: 90, snow: 70, petals: 26, embers: 44, bubbles: 30 }[kind]);
  drift = Array.from({ length: n }, () => ({ x: R(0, W), y: R(0, H), z: R(.35, 1), p: R(0, 6.3), g: pick(GL), a: R(0, 6.3) })); }
const visible = () => !document.hidden && moving() && (!document.getElementById('home').hidden || !document.getElementById('win').hidden);
const MOVE = { dust: [0, -9], rain: [0, 95], stars: [-3, 0], snow: [6, 26], petals: [20, 30], embers: [4, -44], bubbles: [0, -28] };
function paint(dt, t) {
  B.clearRect(0, 0, W, H); const [vx, vy] = MOVE[kind];
  for (const d of drift) {
    d.x += (vx + Math.sin(t / 1400 + d.p) * (kind === 'rain' || kind === 'stars' ? 0 : 14)) * d.z * dt; d.y += vy * d.z * dt; d.a += dt * d.z;
    if (d.y > H + 20) { d.y = -20; d.x = R(0, W); } if (d.y < -20) { d.y = H + 20; d.x = R(0, W); } if (d.x > W + 20) d.x = -20; if (d.x < -20) d.x = W + 20;
    B.fillStyle = B.strokeStyle = col.main; B.globalAlpha = .1 + .22 * d.z; B.beginPath();
    if (kind === 'dust' || kind === 'rain') { if (kind === 'rain' && Math.random() < .04) d.g = pick(GL); B.font = `${Math.round(12 + 9 * d.z)}px "Roboto Mono",monospace`; B.globalAlpha *= .6; B.fillText(d.g, d.x, d.y); if (kind === 'rain') for (let i = 1; i < 5; i++) { B.globalAlpha *= .6; B.fillText(GL[(d.g.charCodeAt(0) + i * 7) % GL.length], d.x, d.y - i * 20 * d.z); } continue; }
    if (kind === 'stars') { B.fillStyle = col.ink; B.globalAlpha = (.18 + .35 * d.z) * (.6 + .4 * Math.sin(t / 700 + d.p)); B.arc(d.x, d.y, .6 + d.z, 0, 7); }
    if (kind === 'snow') { B.fillStyle = window.THEMES[window.skin]?.light ? '#fff' : col.ink; B.globalAlpha = .3 + .5 * d.z; B.arc(d.x, d.y, 1 + 2.4 * d.z, 0, 7); }
    if (kind === 'petals') B.ellipse(d.x, d.y, 4 + 5 * d.z, 2 + 3 * d.z * Math.abs(Math.sin(d.a)), d.a, 0, 7);
    if (kind === 'embers') { B.globalAlpha *= 1.3 * Math.min(1, d.y / H + .1); B.arc(d.x, d.y, .8 + 1.7 * d.z, 0, 7); }
    if (kind === 'bubbles') { B.arc(d.x, d.y, 3 + 9 * d.z, 0, 7); B.stroke(); continue; }
    B.fill();
  } B.globalAlpha = 1;
}
function sparks(dt) {
  F.clearRect(0, 0, W, H); F.textAlign = 'center';
  rings = rings.filter(r => (r.t += dt) < r.life); for (const r of rings) { const k = r.t / r.life; F.globalAlpha = (1 - k) * .7; F.strokeStyle = col[r.c]; F.lineWidth = 1 + 5 * (1 - k); F.beginPath(); F.arc(r.x, r.y, r.r * (1 - (1 - k) ** 3), 0, 7); F.stroke(); }
  bits = bits.filter(b => (b.t += dt) < b.life && b.y < H + 30);
  for (const b of bits) { b.vy += b.g * dt; b.vx *= 1 - 1.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; F.globalAlpha = Math.min(1, 2.2 * (1 - b.t / b.life)); F.fillStyle = col[b.c];
    F.save(); F.translate(b.x, b.y); F.rotate(b.a); if (b.ch) { F.font = `500 ${b.s}px "Roboto Mono",monospace`; F.fillText(b.ch, 0, 0); } else F.fillRect(-b.s / 2, -b.s / 2, b.s, b.s); F.restore(); } F.globalAlpha = 1;
}
function frame(t) { const dt = Math.min(.05, (t - last) / 1000); last = t; const v = visible();
  if (v) paint(dt, t); else B.clearRect(0, 0, W, H); sparks(dt); raf = v || bits.length || rings.length ? requestAnimationFrame(frame) : 0; }
export function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
/* sparks at a point; with text they are its own characters */
export function burst(x, y, { text = '', n = 12, power = 260, c = 'main', s = 5, up = .6, life = 1 } = {}) {
  if (!moving()) return; const ch = text.replace(/\s/g, '');
  for (let i = 0; i < n && bits.length < 500; i++) { const a = R(0, 6.3), v = R(.25, 1) * power; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * up, g: power * 2.2, a: R(-.4, .4), w: R(-5, 5), ch: ch && ch[i % ch.length], s: ch ? R(13, 24) : R(.5, 1) * s, c: i % 4 === 3 ? 'ink' : c, t: 0, life: R(.5, 1) * life }); } wake(); }
export function ring(x, y, r = 120, c = 'main', life = .6) { if (moving()) { rings.push({ x, y, r, c, life, t: 0 }); wake(); } }
addEventListener('resize', size); addEventListener('skin', look); document.addEventListener('visibilitychange', wake); calm.addEventListener('change', () => setMoving(on));
size(); look();
