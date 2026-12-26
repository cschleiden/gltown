// Goes through the settings like a person would: every tab, every level of quality, both languages, a restart. Saves pictures. usage: CHROME=... node settings.mjs URL OUTDIR [touch] [LANGUAGE]
import { chromium } from 'playwright';
const [url, out, mode, locale = 'de-DE'] = process.argv.slice(2), phone = mode === 'touch', tag = phone ? 'phone-' : '';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ locale, ...(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 720 } }) }), p = await c.newPage();
let bad = 0; const check = (ok, what) => { console.log(ok ? 'ok' : 'WRONG', what); bad += !ok; };
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_/.test(m.text()) && (bad++, console.log(m.type(), m.text().slice(0, 400)))); p.on('pageerror', (e) => { bad++; console.log('pageerror', e.stack); });
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
const open = async () => { await p.waitForFunction(() => window.game && document.body.classList.contains('ready'), null, { timeout: 90000 }); await p.waitForTimeout(1200); };
const run = (n = 12) => p.evaluate((n) => { for (let k = 0; k < n; k++) game.tick(1 / 60, game.input.read()); game.draw(); return game.renderer.info.render.triangles; }, n), shot = async (name) => { await run(); await p.screenshot({ path: `${out}/${tag}${name}.jpg`, type: 'jpeg', quality: 86, timeout: 90000 }); };
const row = (name) => p.locator('#settings .row', { hasText: name }).first(), next = (name, n = 1) => row(name).locator('.pick button').nth(n).click(), said = (name) => row(name).locator('.word').textContent();
await p.goto(url); await open(); check(await p.evaluate(() => document.documentElement.lang) === locale.slice(0, 2), 'language of the browser');
if (phone) { await run(); await p.locator('#gear-button').tap(); } else { await p.keyboard.press('o'); await run(1); }
check(await p.locator('#settings').isVisible(), 'opens'); const tabs = p.locator('#settings [role=tab]');
for (const [i, name] of ['game', 'graphics', 'display', 'sound', 'controls'].entries()) { await tabs.nth(i).click(); await shot(`menu-${name}`); }
await tabs.nth(0).click(); for (let i = 0; i < 2 && await p.evaluate(() => document.documentElement.lang) !== 'en'; i++) await next(/Sprache/); check(await p.locator('#settings h2').textContent() === 'Settings', 'English on the spot'); await shot('menu-english');
await tabs.nth(1).click(); await row('Single settings').locator('button').click(); await row('Traffic').scrollIntoViewIfNeeded(); await shot('menu-single');
await row('Quality').scrollIntoViewIfNeeded(); while (await row('Quality').locator('.pick button').first().isEnabled()) await next('Quality', 0);
for (;;) { await run(8); const n = await run(); console.log((await said('Quality')).padEnd(10), String(n).padStart(9), 'triangles,', (await p.evaluate(() => game.paced.ratio)).toFixed(2), 'points,', await p.locator('#settings .again').isVisible() ? 'needs a restart' : 'at once'); await p.evaluate(() => { document.getElementById('settings').style.visibility = 'hidden'; }); await shot(`quality-${await said('Quality')}`); await p.evaluate(() => { document.getElementById('settings').style.visibility = ''; }); if (!await row('Quality').locator('.pick button').nth(1).isEnabled()) break; await next('Quality'); }
await next('Quality', 0); await next('Grass', 0); check(await said('Quality') === 'My own', 'a single change makes it your own');
await row('Quality').scrollIntoViewIfNeeded(); while (await said('Quality') !== 'Low') await next('Quality', 0); const at = await p.evaluate(() => [game.me.x, game.me.z]);
if (await p.locator('#settings .again').isVisible()) { await Promise.all([p.waitForNavigation(), p.locator('#settings .again').click()]); } else await p.reload(); await open(); const now = await p.evaluate(() => [game.me.x, game.me.z, document.documentElement.lang]);
check(now[2] === 'en', 'the language stays'); if (!phone) check(Math.hypot(now[0] - at[0], now[1] - at[1]) < 15, `same place after the restart, ${Math.hypot(now[0] - at[0], now[1] - at[1]).toFixed(1)} m`); await shot('after-restart');
console.log(bad ? `${bad} WRONG` : 'all fine'); await b.close(); process.exit(bad ? 1 : 0);
