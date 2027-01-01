/* Themes. Loaded before the page draws, so there is no flash of the wrong one.
   bg page, card panels, ink text, soft quiet text, line rules, main accent fill, hi accent as text, on = text on the accent, err errors, type/str code colours, fx = what drifts behind the home page */
window.THEMES = {
  charcoal: { bg: '#323437', card: '#2c2e31', ink: '#dcdad0', soft: '#9fa1a6', line: '#45484d', main: '#e2b714', err: '#f0737f', type: '#8fc0d6', str: '#e9a27c', fx: 'dust' },
  paper: { light: 1, bg: '#e4e4e6', card: '#dadadd', ink: '#2b2d30', soft: '#585a60', line: '#c6c6cb', main: '#e2b714', hi: '#705600', err: '#b3273a', type: '#2f5f78', str: '#8c3f1f', fx: 'dust' },
  terminal: { bg: '#08110b', card: '#0e1c13', ink: '#c5f5d0', soft: '#6fa57e', line: '#1d3a27', main: '#3df27a', err: '#ff7a6b', type: '#a8e063', str: '#e8e27a', fx: 'rain' },
  midnight: { bg: '#111733', card: '#192146', ink: '#e3e8ff', soft: '#939dcb', line: '#2b3568', main: '#8ab4ff', err: '#ff8095', type: '#b9a2ff', str: '#8fe0cf', fx: 'stars' },
  frost: { light: 1, bg: '#dfebf2', card: '#cfdfe9', ink: '#16303f', soft: '#446276', line: '#b3cad8', main: '#1f6f9c', hi: '#125a82', on: '#ffffff', err: '#b02440', type: '#5b3f9e', str: '#8a4312', fx: 'snow' },
  sakura: { light: 1, bg: '#fbe6ea', card: '#f5d5dc', ink: '#4a2331', soft: '#85505f', line: '#eab9c5', main: '#c93767', hi: '#ab2353', on: '#ffffff', err: '#a31515', type: '#5c4b9b', str: '#8a4a10', fx: 'petals' },
  ember: { bg: '#1f1413', card: '#2b1b19', ink: '#f7e2d6', soft: '#b98f80', line: '#482c27', main: '#ff6b35', err: '#ff8f9a', type: '#ffc46b', str: '#e7a0c0', fx: 'embers' },
  lagoon: { bg: '#06363d', card: '#0a434b', ink: '#def5f1', soft: '#8dbdbd', line: '#17606a', main: '#ffb38a', err: '#ff9a9a', type: '#7fe3d4', str: '#f4de8e', fx: 'bubbles' },
  vampire: { bg: '#241b2f', card: '#2f243d', ink: '#f2eafa', soft: '#ab9abd', line: '#47375b', main: '#ff6fae', err: '#ff8a70', type: '#8be4f5', str: '#f2ea94', fx: 'stars' },
  arcade: { bg: '#170b3b', card: '#22124f', ink: '#f4efff', soft: '#a596d6', line: '#3b2580', main: '#22e6e0', err: '#ff6fa8', type: '#ff8ef0', str: '#ffe45c', fx: 'rain' },
  moss: { bg: '#232b22', card: '#2c362a', ink: '#e6e8d5', soft: '#9ca88f', line: '#414e3d', main: '#b6d369', err: '#f58d78', type: '#8fcbb5', str: '#e8c07d', fx: 'petals' },
  espresso: { bg: '#2b211c', card: '#362a24', ink: '#efe2d3', soft: '#b09a89', line: '#4d3d34', main: '#d9a877', err: '#f28779', type: '#a9c9a4', str: '#e4c79a', fx: 'dust' },
  cobalt: { bg: '#0b3fb0', card: '#0a369a', ink: '#ffffff', soft: '#bdd0fb', line: '#2e62d4', main: '#ffe14d', err: '#ffc2c6', type: '#a6f0ff', str: '#ffd3a8', fx: 'snow' },
  ink: { bg: '#000000', card: '#141414', ink: '#ffffff', soft: '#9b9b9b', line: '#2e2e2e', main: '#ffffff', err: '#ff7676', type: '#c9c9c9', str: '#a8a8a8', fx: 'stars' },
};
window.setSkin = name => { // '' follows the surrounding app's light or dark setting
  const t = THEMES[name], r = document.documentElement, V = { bg: 'bg', card: 'card', fill: 'card', ink: 'ink', soft: 'soft', line: 'line', main: 'main', err: 'err', type: 'type', str: 'str' };
  for (const k in V) t ? r.style.setProperty('--' + k, t[V[k]]) : r.style.removeProperty('--' + k);
  for (const [k, v] of [['mainink', t?.hi || t?.main], ['on', t?.on || '#16171a'], ['sel', t && `color-mix(in srgb, ${t.main} ${t.light ? 24 : 26}%, ${t.bg})`]]) t ? r.style.setProperty('--' + k, v) : r.style.removeProperty('--' + k);
  if (t) r.style.colorScheme = t.light ? 'light' : 'dark'; else r.style.removeProperty('color-scheme');
  window.skin = name; dispatchEvent(new Event('skin'));
};
{ let s, old; try { s = JSON.parse(localStorage.getItem('bg:skin')); old = JSON.parse(localStorage.getItem('bg:theme')); } catch {}
  setSkin(THEMES[s] ? s : window.claude ? '' : old === 'light' ? 'paper' : 'charcoal'); }
