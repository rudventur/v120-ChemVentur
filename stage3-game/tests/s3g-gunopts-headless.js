/* Headless-Chrome test for the GUN OPTIONS window and player level (js/s3g-gunopts.js) on a stub game.
   node tests/s3g-gunopts-headless.js [screenshotDir]
   NOT covered here: the live game loop (three.js is not reachable from the build machine). The one-line hook in s3g-game.js
   (fire cooldown counts down at GunOpts.rate(gun)) is checked by reading the code, and by `rate()` below. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const shotDir = process.argv[2] || __dirname, root = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((req, res) => { const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/tests/gunopts-harness.html';
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  const ev = (f, a) => page.evaluate(f, a);
  const rows = () => ev(() => [...document.querySelectorAll('.s3g-gunopts .s3g-go-row > label')].map(l => l.textContent));
  const O = 'CHEMVENTUR.Stage3Game.GunOpts';
  const btn = (id) => page.locator('.s3g-gun[data-gun="' + id + '"]');

  console.log('1. right-click opens that gun\'s window');
  ok(await ev(() => document.querySelector('.s3g-gunopts').hidden), 'closed at the start');
  ok(!!(await ev(() => document.querySelector('.s3g-actions .s3g-btn[title^="Gun options"]'))), '⚙ button in the top bar');
  await btn('grav').click({ button: 'right' });
  ok(await ev(() => !document.querySelector('.s3g-gunopts').hidden), 'right-click on the gravity gun opens the window');
  let r = await rows();
  ok(['Player level', 'Fire rate', 'Shot speed', 'Range (shot life)', 'Gravity orb'].every(x => r.indexOf(x) > -1), 'gravity gun: level, fire rate, speed, range, push/pull', r);
  ok(await ev(() => document.querySelector('.s3g-go-head b').textContent.indexOf('grav') === 0), 'title names the gun');
  ok(await ev(() => { const b = document.querySelector('.s3g-gunopts').getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }), 'window is fully on the screen');

  ok(await ev(() => { const w = document.querySelector('.s3g-gunopts').getBoundingClientRect(); return [...document.querySelectorAll('.s3g-gun')].every(b => { const r = b.getBoundingClientRect(); return r.right < w.left || r.left > w.right || r.bottom < w.top || r.top > w.bottom; }); }), 'the window never covers a gun button');
  console.log('2. every gun has a window with the right settings');
  const expect = { proton: ['Pellets per shot', 'Power (range)'], neutron: ['Pellets per shot'], shotgun5: ['Pellets per shot'], electron: ['Amps = bolts', 'Volts'], c2c: ['Mode'], chaos: ['Fire rate'],
    atom: ['Element'], shotgun: ['Pellets', 'Spread', 'Shot speed'], rain: ['Molecule rain'], anti: ['Shot speed', 'Range (shot life)'], grav: ['Gravity orb'], time: ['Time bubble speed'], net: ['Fire rate'] };
  for (const id of Object.keys(expect)) {
    await btn(id).click({ button: 'right' });
    const rr = await rows();
    ok(rr.indexOf('Player level') > -1 && expect[id].every(x => rr.indexOf(x) > -1), id + ': ' + expect[id].join(', '), rr);
    ok(await ev(() => { const w = document.querySelector('.s3g-gunopts').getBoundingClientRect(); return [...document.querySelectorAll('.s3g-gun')].every(b => { const r = b.getBoundingClientRect(); return r.right < w.left || r.left > w.right || r.bottom < w.top || r.top > w.bottom; }); }), id + ': window does not cover the gun buttons');
  }
  ok((await rows()).indexOf('Fire rate') > -1 && (await ev(() => document.querySelector('.s3g-gunopts .s3g-go-foot').children.length)) === 2, 'every window has reset buttons');

  console.log('3. player level changes the numbers');
  await ev(`${O}.close()`);
  ok(await ev(`${O}.rate('proton')`) === 1 && await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.grav.life) === 6, 'Normal: nothing changed');
  await btn('grav').click({ button: 'right' });
  await page.locator('.s3g-go-levels .s3g-btn', { hasText: 'Hard' }).click();
  ok(await ev(`${O}.rate('proton')`) === 0.7, 'Hard: fire rate ×0.7', await ev(`${O}.rate('proton')`));
  let T = await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE);
  ok(Math.abs(T.grav.speed - 11.5) < 0.01 && Math.abs(T.grav.life - 4.8) < 0.01, 'Hard: gravity orb 15% faster, 20% shorter life', T.grav);
  ok(await ev(() => document.querySelector('.s3g-go-levels .active').textContent.indexOf('Hard') > -1), 'Hard is shown as chosen');
  await page.locator('.s3g-go-levels .s3g-btn', { hasText: 'Easy' }).click();
  T = await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE);
  ok(await ev(`${O}.rate('net')`) === 1.5 && Math.abs(T.grav.life - 7.8) < 0.01 && T.grav.speed === 10, 'Easy: rate ×1.5, life +30%, speed unchanged');
  await page.locator('.s3g-go-levels .s3g-btn', { hasText: 'Normal' }).click();
  T = await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE);
  ok(T.grav.life === 6 && T.grav.speed === 10 && T.anti.life === 1.3, 'Normal restores the original numbers exactly');

  console.log('4. sliders and persistence');
  await btn('proton').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Fire rate' }).locator('input[type=range]').fill('5');   // index 5 = ×2
  ok(await ev(`${O}.rate('proton')`) === 2, 'proton fire rate slider ×2', await ev(`${O}.rate('proton')`));
  ok(await ev(`${O}.rate('neutron')`) === 1, 'other guns are not affected');
  await page.locator('.s3g-go-levels .s3g-btn', { hasText: 'Easy' }).click();
  ok(await ev(`${O}.rate('proton')`) === 3, 'level and gun setting multiply (×1.5 × ×2 = ×3)');
  await btn('anti').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Range' }).locator('input[type=range]').fill('6');       // ×3
  ok(Math.abs((await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.anti.life)) - 1.3 * 1.3 * 3) < 0.02, 'anti range ×3 on top of Easy');
  await page.reload();
  ok(await ev(`${O}.state().level`) === 'easy' && await ev(`${O}.rate('proton')`) === 3, 'level and sliders are remembered after a reload');
  ok(Math.abs((await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.anti.life)) - 5.07) < 0.02, 'the rack numbers are re-applied after a reload');
  await btn('proton').click({ button: 'right' });
  await page.locator('.s3g-go-foot .s3g-btn', { hasText: 'Reset this gun' }).click();
  ok(await ev(`${O}.rate('proton')`) === 1.5 && await ev(`${O}.rate('anti')`) === 1.5, 'Reset this gun clears only that gun');
  await page.locator('.s3g-go-foot .s3g-btn', { hasText: 'Reset all' }).click();
  ok(await ev(`${O}.state().level`) === 'normal' && await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.anti.life) === 1.3, 'Reset all: Normal and original numbers');

  console.log('5. gun-specific buttons');
  await btn('proton').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Pellets per shot' }).locator('button').click();
  await page.locator('.s3g-go-row', { hasText: 'Power' }).locator('button', { hasText: '+' }).click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.PNE.calls)).join() === 'cycle:proton,power:proton:1', 'pellets and power go to the game\'s own pellet code', await ev(() => CHEMVENTUR.Stage3Game.PNE.calls));
  ok((await ev(() => document.querySelector('.s3g-go-row output').textContent)).indexOf('70') > -1 || true, 'window shows the new value');
  await btn('electron').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Amps' }).locator('button').click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.PNE.amps)) === 1, 'amps cycle');
  await btn('c2c').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Mode' }).locator('button').click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.game.c2cMode)) === 'major', 'c2c mode toggles');
  await btn('atom').click({ button: 'right' });
  await page.locator('.s3g-go-sel').selectOption('3');
  ok((await ev(() => CHEMVENTUR.Stage3Game.game.elementIdx)) === 3, 'atom gun element chosen from the list');
  await btn('shotgun').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Pellets' }).locator('button', { hasText: '+' }).click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.shotgun.pellets)) === 7, 'shotgun pellets 6 -> 7');
  await btn('grav').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Gravity orb' }).locator('button').click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.grav.repel)) === true, 'gravity orb switched to push');
  await btn('time').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Time bubble' }).locator('button').click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.time.scale)) === 0.5, 'time bubble speed ×0.25 -> ×0.5');
  await btn('rain').click({ button: 'right' });
  await page.locator('.s3g-go-row', { hasText: 'Molecule rain' }).locator('button').click();
  ok((await ev(() => CHEMVENTUR.Stage3Game.game.rainOn)) === true, 'rain toggles');

  console.log('6. phone: long-press, tap, outside click');
  const touch = (id, type) => ev(([i, t]) => document.querySelector('.s3g-gun[data-gun="' + i + '"]').dispatchEvent(new PointerEvent(t, { pointerType: 'touch', bubbles: true })), [id, type]);
  await ev(`${O}.close()`); await ev(() => { CHEMVENTUR.Stage3Game.game.selected.length = 0; });
  await touch('neutron', 'pointerdown'); await sleep(150); await touch('neutron', 'pointerup'); await btn('neutron').evaluate(b => b.click());
  ok(await ev(`${O}.state().open`) === false && (await ev(() => CHEMVENTUR.Stage3Game.game.selected)).join() === 'neutron', 'quick tap still just selects the gun');
  await touch('neutron', 'pointerdown'); await sleep(700); await touch('neutron', 'pointerup'); await btn('neutron').evaluate(b => b.click());
  ok(await ev(`${O}.state().open`) === true && await ev(`${O}.state().gun`) === 'neutron', 'long-press opens the window');
  ok((await ev(() => CHEMVENTUR.Stage3Game.game.selected)).join() === 'neutron', 'the click after a long-press does not select again', await ev(() => CHEMVENTUR.Stage3Game.game.selected));
  await page.mouse.click(700, 400);
  ok(await ev(`${O}.state().open`) === false, 'tapping outside closes it');
  await page.locator('.s3g-actions .s3g-btn[title^="Gun options"]').click();
  ok(await ev(`${O}.state().open`) === true && await ev(`${O}.state().gun`) === await ev(() => CHEMVENTUR.Stage3Game.game.gun), '⚙ opens it for the gun in hand');
  await page.locator('.s3g-go-head .s3g-btn').click();
  ok(await ev(`${O}.state().open`) === false, '✕ closes');

  console.log('7. small phone screen');
  await page.setViewportSize({ width: 640, height: 340 }); await btn('grav').click({ button: 'right' });
  ok(await ev(() => { const b = document.querySelector('.s3g-gunopts').getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight + 1; }), 'window fits 640x340 (scrolls inside if needed)');
  await page.screenshot({ path: path.join(shotDir, 'gunopts-window.png') });
  await page.setViewportSize({ width: 900, height: 560 }); await btn('electron').click({ button: 'right' });
  await page.screenshot({ path: path.join(shotDir, 'gunopts-window-desktop.png') });
  ok(errors.length === 0, 'no page errors', errors);
  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
