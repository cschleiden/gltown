// What the player can choose, and what follows from it. main.js reads `chosen` before anything is built; what can change while the game runs is told to `on.change`.
// "Automatic" is the default: a computer gets HIGH, a phone PHONE, and where even the least sharp picture is too slow, EASE takes details away step by step (strain).
export const KEY = 'gltown-settings', RELOAD = ['effects', 'textures']; // these are built in at the start
export const touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

// effects: full is the picture that finish.js develops from several frames, with soft shadows and grass; simple draws straight to the screen, as phones do
// resolution: % of the screen's points; shadows: points of the shadow map along one side; smooth: samples for edges; detail: % of how far off things keep their details; view: metres up to which houses and trees stand; the rest are switches or % of the usual number
const points = (n) => Math.min(100, Math.round(100 * n / Math.min(globalThis.devicePixelRatio ?? 1, 2))); // n points drawn for each of the page's
const HIGH = { effects: 'full', textures: 'full', resolution: points(1.45), shadows: 4096, smooth: 4, detail: 100, view: 2000, grass: 'full', corners: true, rays: true, mirrors: true, people: 100, traffic: 100 };
const PHONE = { ...HIGH, effects: 'simple', textures: 'half', resolution: 100, shadows: 1024, view: 1300, grass: 'off' };
export const PRESETS = touch ? {
  low: { ...PHONE, resolution: 75, detail: 75, view: 1000, people: 50, traffic: 50 },
  medium: { ...PHONE, shadows: 2048, detail: 130, view: 1500 },
  high: { ...HIGH, textures: 'half', shadows: 2048, smooth: 2, detail: 70, view: 1500, grass: 'low', mirrors: false, people: 70, traffic: 60 }, // the picture of a computer, within a phone's memory
  ultra: { ...HIGH, textures: 'half', resolution: 85, shadows: 2048, detail: 90, view: 1800 },
} : {
  low: { ...HIGH, effects: 'simple', textures: 'half', resolution: 80, shadows: 2048, view: 1300, grass: 'off', people: 60, traffic: 60 },
  medium: { ...HIGH, resolution: Math.min(85, points(1.2)), shadows: 2048, smooth: 2, detail: 75, view: 1500, grass: 'low', rays: false, people: 75, traffic: 75 },
  high: HIGH,
  ultra: { ...HIGH, resolution: 100, detail: 150, view: 2800, people: 140, traffic: 140 },
};
const AUTO = touch ? PHONE : HIGH, EASE = [{}, { smooth: 2, grass: 'low', people: 60, traffic: 70 }, { shadows: 2048, detail: 70, mirrors: false, grass: 'off' }, { corners: false, rays: false, smooth: 0, view: 1200 }];
export const GFX = Object.keys(HIGH), LEVELS = ['auto', ...Object.keys(PRESETS), 'own'];
export const DEFAULTS = { language: 'auto', time: 'day', quality: 'auto', own: null, adapt: true, fps: 'auto', footView: 54, carView: 53, names: true, keys: true, map: true, volume: 100, mouse: 100, turned: false };

let kept = {}, strain = 0; export let keeps = true; // whether the browser lets us store anything
try { kept = JSON.parse(localStorage.getItem(KEY)) ?? {}; localStorage.setItem(KEY, JSON.stringify(kept)); } catch { keeps = false; }
if (!kept || typeof kept !== 'object') kept = {};
const fits = (k, v) => v !== undefined && (typeof DEFAULTS[k] === 'object' || typeof v === typeof DEFAULTS[k]); // what an older version stored may no longer fit
const wish = { ...DEFAULTS, ...Object.fromEntries(Object.entries(kept).filter(([k, v]) => k in DEFAULTS && fits(k, v))) }; if (!LEVELS.includes(wish.quality) || wish.quality === 'own' && !wish.own) wish.quality = 'auto';
if (wish.own) wish.own = Object.fromEntries(Object.entries(wish.own).filter(([k, v]) => typeof v === typeof HIGH[k]));
const WEEK = 7 * 864e5; if (kept.strain) strain = Math.min(EASE.length - 1, Math.max(0, kept.strain.n - (Date.now() - kept.strain.at > WEEK ? 1 : 0))); // a week later it tries one step more again
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(Object.entries(wish).filter(([k, v]) => v !== DEFAULTS[k])), ...(strain && { strain: { n: strain, at: Date.now() } }) })); } catch { keeps = false; } };

export const on = { change() {} }, fine = { k: 1, stamp: 0 }; // fine: how far details reach, for all that picks what to draw by distance; stamp grows when that has changed
const graphics = () => (wish.quality === 'auto' ? Object.assign({ ...AUTO }, ...(touch ? [] : EASE.slice(0, strain + 1))) : wish.quality === 'own' ? { ...AUTO, ...wish.own } : PRESETS[wish.quality]);
export const chosen = { ...wish, ...graphics() }, built = { effects: chosen.effects, textures: chosen.textures }; // built: what this run began with
const told = (k) => { Object.assign(chosen, wish, graphics()); fine.k = chosen.detail / 100; fine.stamp++; on.change(k); }; fine.k = chosen.detail / 100;

export function set(k, v) {
  if (GFX.includes(k)) { wish.own = { ...graphics(), [k]: v }; wish.quality = 'own'; } else wish[k] = v; // changing a detail makes the level your own
  if (k === 'quality') { strain = 0; if (v === 'own') wish.own ??= graphics(); }
  save(); told(k);
}
export function reset(keys) { for (const k of keys) if (k in DEFAULTS) wish[k] = DEFAULTS[k]; if (keys.includes('quality')) strain = 0; save(); told('reset'); }
export const stale = () => RELOAD.some((k) => chosen[k] !== built[k]); // something chosen that needs a new start
// Too slow for a while although the picture is as coarse as it may be: one step less. Only where the game decides for itself.
export function ease() { if (wish.quality !== 'auto' || !chosen.adapt || touch || strain >= EASE.length - 1) return false; strain++; save(); told('quality'); return true; }

// A phone closes a page that takes too much memory and opens it again, over and over. If a start with settings of your own doesn't last, the next one goes back to automatic.
const TRY = 'gltown-try'; export let fellBack = false;
try { const n = Number(localStorage.getItem(TRY) ?? 0); if (n >= 2 && wish.quality !== 'auto') { wish.quality = 'auto'; save(); Object.assign(chosen, wish, graphics()); Object.assign(built, { effects: chosen.effects, textures: chosen.textures }); fine.k = 1; fellBack = true; localStorage.removeItem(TRY); } else if (wish.quality !== 'auto') localStorage.setItem(TRY, n + 1); } catch { /* no storage here */ }
export const lasted = () => { try { localStorage.removeItem(TRY); } catch { /* no storage here */ } };
addEventListener?.('pagehide', lasted); // you left, it didn't crash
