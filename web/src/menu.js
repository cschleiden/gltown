// The settings (O or the gear): tabs on the left of the screen, so that you see what a change does to the city beside them. A new setting needs a default in settings.js and a row here.
import { chosen, set, reset, stale, on, keeps, fellBack, touch, GFX, LEVELS } from './settings.js';
import { assetURL } from './assets.js';
import { t, automatic, language } from './texts.js';

const NAMES = { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', own: 'My own' };
const el = (tag, name, ...kids) => { const e = document.createElement(tag); if (name) e.className = name; e.append(...kids); return e; };

// art: the piece of a loading screen above it: file, then left, top and width in % of the picture, and the colour that the place has in splash.js.
// The rows of each tab. pick: a choice, [value, text] each; from, to, step: a slider; neither: on or off. get, put: for what is kept elsewhere; full: only there with full picture effects; single: folded away at first.
const percent = (v) => (language() === 'de' ? `${v} %` : `${v}%`), share = (from, to, step = 5) => ({ from, to, step, text: percent });
const TABS = (game) => [
  { name: 'Game', art: ['rathaus.webp', 14, 6, 68, '#ba451f'], rows: [
    { k: 'language', name: 'Language', note: 'Automatic follows the language of your browser. Street names and signs stay German.', pick: () => [['auto', t('Automatic ({0})', automatic())], ['de', 'Deutsch'], ['en', 'English']] },
    { k: 'time', name: 'Time of day', note: touch ? 'The game starts at this time of day.' : 'The game starts at this time of day. L switches it while you play.', pick: () => [['day', t('Afternoon')], ['evening', t('Evening')], ['night', t('Night')]] },
    ...(touch ? [{ name: 'City map', note: 'Search for places and be shown the way.', act: 'Open', run: () => game.map() }] : []),
  ] },
  { name: 'Graphics', art: ['schloss.webp', 17, 10, 66, '#434395'], rows: [
    { k: 'quality', name: 'Quality', note: 'How much detail there is. Automatic finds what suits your device.', pick: () => LEVELS.filter((l) => l !== 'own' || chosen.own).map((l) => [l, t(NAMES[l])]) },
    { k: 'resolution', name: 'Resolution', note: () => t('How finely the city is drawn, now {0} × {1}. Less is faster.', ...game.size()), ...share(40, 100) },
    { k: 'adapt', name: 'Adjust while playing', note: 'Draws a little less finely when the game gets too slow, most of all while driving.' },
    { k: 'fps', name: 'Frame rate', note: 'Fewer frames save battery and leave time for a finer picture. 40 only runs evenly on a 120 Hz screen.', pick: () => [['auto', t('Automatic')], ['30', t('{0} fps', 30)], ['40', t('{0} fps', 40)], ['60', t('{0} fps', 60)], ['max', t('No limit')]] },
    { k: 'footView', name: 'Field of view on foot', note: 'How much you see at once. It widens a little as you go faster.', from: 40, to: 80, step: 1, text: (v) => `${v}°` },
    { k: 'carView', name: 'Field of view while driving', note: 'How much you see at once. It widens a little as you go faster.', from: 40, to: 80, step: 1, text: (v) => `${v}°` },
    { name: 'Single settings', note: 'Shadows, grass, reflections and more. Changing one makes the quality your own.', act: () => (game.unfolded ? 'Hide' : 'Show'), run: (menu) => { game.unfolded = !game.unfolded; menu.draw(); } },
    { single: true, k: 'detail', name: 'Detail distance', note: 'Up to how far away trees, windows, hedges and small things keep their details.', ...share(50, 200, 10) },
    { single: true, k: 'view', name: 'View distance', note: 'Up to how far away houses and trees stand. More needs more memory.', from: 800, to: 4000, step: 100, text: (v) => `${v} m` },
    { single: true, k: 'shadows', name: 'Shadows', note: 'How sharp the shadows are.', pick: () => [[1024, t('Low')], [2048, t('Medium')], [4096, t('High')]] },
    { single: true, full: true, k: 'grass', name: 'Grass', note: 'Single blades of grass around you.', pick: () => [['off', t('Off')], ['low', t('Short')], ['full', t('Full')]] },
    { single: true, full: true, k: 'mirrors', name: 'Reflections', note: 'Windows and cars mirror the street around you.' },
    { single: true, full: true, k: 'corners', name: 'Shade in corners', note: 'Soft shade where things touch and in narrow places.' },
    { single: true, full: true, k: 'rays', name: 'Sunbeams', note: 'Light that falls through trees and past roofs.' },
    { single: true, full: true, k: 'smooth', name: 'Smooth edges', note: 'Takes the steps out of edges and thin lines.', pick: () => [[0, t('Off')], [2, '2×'], [4, '4×']] },
    { single: true, k: 'people', name: 'Passers-by', note: 'How many people are out and about.', ...share(0, 200, 10) },
    { single: true, k: 'traffic', name: 'Traffic', note: 'How many cars, buses and cyclists are on the road.', ...share(0, 150, 10) },
    { single: true, k: 'effects', name: 'Picture effects', note: 'Full gives soft shadows, glow, grass and calm edges. Simple is much faster. Needs a restart.', pick: () => [['simple', t('Simple')], ['full', t('Full')]] },
    { single: true, k: 'textures', name: 'Surfaces', note: 'How sharp walls, roofs and streets are up close. Full needs four times the memory. Needs a restart.', pick: () => [['half', t('Half')], ['full', t('Full')]] },
    { single: true, name: 'Graphics card', note: 'What the browser calls it.', says: () => game.card },
  ] },
  { name: 'Display', art: ['kombibad.webp', 10, 26, 76, '#007a8a'], rows: [
    { name: 'Frame rate and height', note: 'Shows how fast the game runs and how high you are. The I key does the same.', get: () => game.hud.info, put: (v) => { if (v !== game.hud.info) game.hud.numbers(); }, normal: false },
    { k: 'map', name: 'Small map', note: touch ? 'The map in the corner. Without it, the map opens from this menu.' : 'The map in the corner. M opens the large one either way.' },
    { k: 'names', name: 'Names of landmarks', note: 'The signs that float over them.' },
    ...(touch ? [] : [{ k: 'keys', name: 'Key hints', note: 'The most important keys, for the first seconds on foot, in a car or on a train.' }]),
  ] },
  { name: 'Sound', art: ['bahnhof.webp', 5, 19, 54, '#9c2331'], rows: [
    { name: 'Sound', note: touch ? 'All sounds of the city.' : 'All sounds of the city. The N key does the same.', get: () => game.sound.on, put: (v) => { if (v !== game.sound.on) game.sound.toggle(); }, normal: true },
    { k: 'volume', name: 'Volume', note: 'How loud the city is.', ...share(0, 100) },
  ] },
  { name: 'Controls', art: ['bahnhof.webp', 52, 14, 48, '#9c2331'], rows: [
    { k: 'mouse', name: touch ? 'Look speed' : 'Mouse speed', note: touch ? 'How far the view turns when you swipe.' : 'How far the view turns when you move the mouse.', ...share(20, 300, 10) },
    { k: 'turned', name: 'Look up and down reversed', note: 'Moving up then looks down.' },
    ...(touch ? [] : [{ name: 'All keys', note: 'Every key at a glance.', act: 'Show', run: (menu) => { menu.show(false); game.hud.help(true); } }]),
  ] },
];

export class Menu {
  open = false; #at = 0; #rows = []; #row = null; #news = fellBack;
  constructor(panel, game) { // game: what the rows need of the game: hud, sound, card, size(), map(), restart()
    Object.assign(this, { panel, game, tabs: TABS(game) });
    panel.addEventListener('keydown', (e) => { // the game doesn't hear keys while the focus is in here
      e.stopPropagation(); if (e.key === 'Escape' || e.code === 'KeyO') { e.preventDefault(); this.show(false); return; }
      const step = { ArrowUp: -1, ArrowDown: 1 }[e.key], tab = e.target.role === 'tab'; if (step && !tab || tab && e.key === 'ArrowDown') { e.preventDefault(); const l = this.#rows.map((r) => r.focus), i = l.indexOf(document.activeElement); l[tab ? 0 : Math.max(0, Math.min(l.length - 1, i + step))]?.focus(); if (!tab && step < 0 && i === 0) this.panel.querySelector('[aria-selected=true]').focus(); }
      else if (tab && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); this.turn((this.#at + (e.key === 'ArrowRight' ? 1 : this.tabs.length - 1)) % this.tabs.length); this.panel.querySelector('[aria-selected=true]').focus(); }
    });
    for (const name of ['pointerdown', 'wheel']) panel.addEventListener(name, (e) => e.stopPropagation());
  }
  show(v = !this.open) {
    if (v === this.open) return; this.open = v; this.panel.hidden = !v; document.body.classList.toggle('menu', v);
    if (v) { document.exitPointerLock?.(); this.draw(); this.panel.focus(); } else { this.#news = false; document.activeElement?.blur(); }
  }
  turn(i) { this.#at = i; this.draw(); this.panel.querySelector('.rows').scrollTop = 0; }

  draw() { // all of it anew: another tab, another language, rows that come and go
    if (!this.open) return; const top = this.panel.querySelector('.rows')?.scrollTop ?? 0, held = this.#rows.findIndex((r) => r.focus === document.activeElement), tab = this.tabs[this.#at]; this.#rows = []; this.#row = null;
    const shut = el('button', 'shut', '×'); shut.type = 'button'; shut.ariaLabel = t('Close'); shut.onclick = () => this.show(false); this.fps = el('span', 'fps');
    const tabs = el('div', 'tabs', ...this.tabs.map((x, i) => { const b = el('button', '', t(x.name)); b.type = 'button'; b.role = 'tab'; b.ariaSelected = i === this.#at; b.tabIndex = i === this.#at ? 0 : -1; b.onclick = () => this.turn(i); return b; })); tabs.role = 'tablist';
    const rows = el('div', 'rows', ...tab.rows.filter((r) => !r.single || this.game.unfolded).map((r) => this.#make(r)));
    this.note = el('p', 'note'); this.again = el('button', 'again', t('Restart now')); this.back = el('button', 'back', t('Back to defaults'));
    this.again.onclick = () => this.game.restart(); this.back.onclick = () => { reset(tab.rows.flatMap((r) => r.k && !GFX.includes(r.k) ? [r.k] : [])); for (const r of tab.rows) if (r.put) r.put(r.normal); this.draw(); };
    const [file, left, down, wide, tone] = tab.art, art = el('div', 'art'); Object.assign(art.style, { backgroundImage: `url(${assetURL(`./splash/${file}`)})`, backgroundSize: `${1e4 / wide}% auto`, backgroundPosition: `${left / (100 - wide) * 100}% ${down / (100 - wide * .73) * 100}%` });
    this.panel.style.setProperty('--tone', tone); this.panel.replaceChildren(el('header', '', art, el('h2', '', t('Settings')), this.fps, shut), tabs, rows, el('footer', '', this.note, el('div', 'last', this.back, this.again)));
    rows.scrollTop = top; this.#rows[held]?.focus.focus(); this.update();
  }
  #make(r) {
    const name = t(r.name), line = el('div', `row${r.single ? ' single' : ''}`, el('span', 'name', name)), get = r.get ?? (() => chosen[r.k]), put = (v) => { (r.put ?? ((x) => set(r.k, x)))(v); this.update(); }, off = () => !!r.full && chosen.effects === 'simple';
    const o = { r, line, off, focus: line, update() {} }, tell = () => { this.#row = r; this.#tell(); };
    if (r.says) { line.append(el('span', 'says', r.says())); line.tabIndex = 0; }
    else if (r.act) { const b = o.focus = el('button', 'act', t(typeof r.act === 'function' ? r.act() : r.act)); b.type = 'button'; b.ariaLabel = `${name}: ${b.textContent}`; b.onclick = () => r.run(this); line.append(b); }
    else if (r.pick) {
      const list = r.pick(), at = () => list.findIndex(([v]) => v === get()), go = (n) => { const i = at() + n; if (!off() && list[i]) put(list[i][0]); }, less = el('button', '', '‹'), more = el('button', '', '›'), word = el('span', 'word'); line.append(el('div', 'pick', less, word, more));
      less.type = more.type = 'button'; less.tabIndex = more.tabIndex = -1; less.ariaLabel = t('Previous'); more.ariaLabel = t('Next'); less.onclick = () => go(-1); more.onclick = () => go(1);
      line.tabIndex = 0; line.role = 'spinbutton'; line.ariaLabel = name; line.addEventListener('keydown', (e) => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); go(n); } });
      o.update = () => { const i = at(); word.textContent = line.ariaValueText = list[i]?.[1] ?? ''; less.disabled = off() || i <= 0; more.disabled = off() || i >= list.length - 1; };
    } else if (r.from !== undefined) {
      const s = o.focus = el('input'), word = el('span', 'word'); Object.assign(s, { type: 'range', min: r.from, max: r.to, step: r.step, ariaLabel: name }); line.append(el('div', 'slide', s, word));
      s.oninput = () => put(Number(s.value)); o.update = () => { const v = get(); if (Number(s.value) !== v) s.value = v; word.textContent = s.ariaValueText = r.text(v); s.style.setProperty('--full', `${(v - r.from) / (r.to - r.from) * 100}%`); };
    } else { const b = o.focus = el('button', 'switch', el('i')); b.type = 'button'; b.role = 'switch'; b.ariaLabel = name; b.onclick = () => put(!get()); o.update = () => { b.ariaChecked = !!get(); b.disabled = off(); }; line.append(b); line.onclick = (e) => { if (!b.contains(e.target) && !off()) b.click(); }; }
    line.addEventListener('pointerenter', tell); line.addEventListener('pointerdown', tell); line.addEventListener('focusin', tell); this.#rows.push(o); return line;
  }
  update() { // what the rows show, after any change
    if (!this.open) return; if (this.#rows.some((o) => o.r.k === 'quality') && !!chosen.own !== this.own) { this.own = !!chosen.own; this.draw(); return; }
    for (const o of this.#rows) { o.update(); o.line.classList.toggle('off', o.off()); } this.again.hidden = !stale(); this.#tell();
  }
  #tell() {
    const r = this.#row, say = (n) => (typeof n === 'function' ? n() : t(n)); let text = r ? say(r.note) : t(touch ? 'Pick a setting to see what it does.' : 'Point at a setting to see what it does.');
    if (r?.full && chosen.effects === 'simple') text += ` ${t('Needs full picture effects.')}`; if (!r && !keeps) text = t('This browser does not store settings. They last until you close the page.'); if (!r && this.#news) text = t('The game closed twice with your graphics settings, so they are on automatic again.');
    if (stale() && (!r || ['effects', 'textures', 'quality'].includes(r.k))) text = t('This takes effect after a restart. You stay where you are.'); this.note.textContent = text;
  }
  rate(fps) { if (this.open) { this.fps.textContent = t('{0} fps', fps); if (this.#row?.k === 'resolution') this.#tell(); } }
}
