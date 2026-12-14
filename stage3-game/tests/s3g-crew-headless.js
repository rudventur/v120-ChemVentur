/* Headless-Chrome test for the Scrap Crew and the Scrapper Scientist (dev only).
   CHROME=/usr/bin/google-chrome node tests/s3g-crew-headless.js http://127.0.0.1:8877/stage3-game/ [outDir]
   (the page URL may also be the root index.html address) */
'use strict';
const puppeteer = require('puppeteer-core');
const path = require('path'), fs = require('fs');
const url = process.argv[2] || 'http://127.0.0.1:8877/stage3-game/';
const outDir = process.argv[3] || path.join(__dirname, '..');
fs.mkdirSync(outDir, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + m + (x ? '  ' + x : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 760 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of 404/.test(m.text()) && !/rudventur\.github\.io\/RudVentur\.com/.test(m.text() + ' ' + ((m.location && m.location() || {}).url || ''))) errors.push('console: ' + m.text()); });
  const shot = async n => { await page.screenshot({ path: path.join(outDir, n + '.png') }); };
  const st = () => page.evaluate(() => CHEMVENTUR.Stage3Game.Crew.debugState());
  console.log('# crew @ ' + url);
  await page.goto(url + '?autostart=1', { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => CHEMVENTUR.Stage3Game.ready);
  await page.waitForFunction(() => CHEMVENTUR.Stage3Game.Crew && CHEMVENTUR.Stage3Game.Crew.ready, { timeout: 15000 });
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.ScrapNet.debrisTimer = 1e9; });   // test only: no random debris while measuring
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.Crew.bots.find(b => b.type === 'fabricator').state = 'parked'; });   // test only: the Parts Bot would turn the test metal into parts (it has its own test)
  await sleep(600);

  let s = await st();
  ok(s.on && s.bots.length === 5 && s.bots.every(b => b.inScene), 'the crew is deployed at the start: 5 bots in the 3D scene', s.bots.map(b => b.type).join(','));
  const btns = await page.evaluate(() => [...document.querySelectorAll('.s3g-actions button')].map(b => b.textContent.trim()));
  ok(btns.some(t => /Crew/.test(t)) && btns.some(t => /Scientist/.test(t)), 'the 🛸 Crew and 🧑‍🔬 Scientist buttons are in the top right row', btns.slice(0, 3).join(' | '));
  await shot('01-crew-deployed');

  // ---- Scrapper Scientist panel ----
  await page.keyboard.press('BracketRight'); await sleep(300);
  let pv = await page.evaluate(() => { const p = document.getElementById('s3g-crew-panel'); return { shown: !p.hidden, title: p.querySelector('.s3g-crewtitle').textContent, body: p.querySelector('.s3g-crewbody').textContent }; });
  ok(pv.shown && /WELCOME/.test(pv.title), '] opens the Scrapper Scientist panel', pv.title);
  const titles = [];
  for (let i = 0; i < 15; i++) { await page.keyboard.press('Backslash'); await sleep(80); titles.push(await page.evaluate(() => document.querySelector('.s3g-crewtitle').textContent)); }
  ok(/SCRAP NET/.test(titles[0]) && titles.some(t => /KEY N|\(key N\)/.test(t)) , '\\ steps through the lessons (gun 6 scrap net on key N)', titles[0]);
  const all = [];
  for (let i = 0; i < 15; i++) { await page.keyboard.press('Backslash'); await sleep(60); all.push(await page.evaluate(() => document.querySelector('.s3g-crewtitle').textContent + ' :: ' + document.querySelector('.s3g-crewbody').textContent)); }
  const blob = all.join('\n');
  ok(/half/i.test(blob) && /METAL ONLY/.test(blob) && /REPAIR \(key U\)/.test(blob) && /SELF-SCRAPPING/.test(blob) && /THE CREW/.test(blob) && /FREE FOR FUN/.test(blob), 'lessons cover net, metal only rule, repair, self-scrapping, crew and the free-for-fun rule');
  await page.click('.s3g-crewnav .s3g-crewbtn'); await sleep(150);   // the ◀ button
  await shot('02-scientist-panel');
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.Crew.lessonIdx = 3; CHEMVENTUR.Stage3Game.Crew._panelFill(); });
  await shot('03-scientist-metal-rule');

  // ---- Scrap Bot: debris and loose metal go to the hold ----
  const before = await page.evaluate(() => { const SN = CHEMVENTUR.Stage3Game.ScrapNet; return { metal: SN.Scrap.metalTotal, non: SN.Scrap.nonMetalTotal }; });
  await page.evaluate(() => {
    const G = CHEMVENTUR.Stage3Game, W = G.World, V = G.V, sp = G.Game.ship.position;
    for (let i = 0; i < 3; i++) W.spawnAtom('Fe', V.add(sp, { x: 18 + i * 2, y: 3, z: -10 }), null, 'world');
    const d = W.spawnAtom('Si', V.add(sp, { x: -20, y: 2, z: -12 }), null, 'scrap'); d.debris = true; d.noBondUntil = Infinity;
  });
  await sleep(9000);
  s = await st();
  const after = await page.evaluate(() => { const SN = CHEMVENTUR.Stage3Game.ScrapNet; return { metal: SN.Scrap.metalTotal, non: SN.Scrap.nonMetalTotal }; });
  const sb = s.bots.find(b => b.type === 'scrap');
  ok(s.stats.delivered >= 3 && after.metal >= before.metal + 3, '🔩 Scrap Bot flew out, collected loose iron and brought it home to the hold', 'delivered ' + s.stats.delivered + ', metal ' + before.metal + ' → ' + after.metal);
  ok(after.non >= before.non + 1, '🔩 Scrap Bot also nets debris (non-metal goes to the non-metal count)', 'non-metal ' + before.non + ' → ' + after.non);
  ok(sb.stats.delivered >= 3, 'Scrap Bot stats', JSON.stringify(sb.stats));
  await shot('04-scrap-bot');

  // ---- Repair Bot: metal only ----
  const rep = await page.evaluate(async () => {
    const G = CHEMVENTUR.Stage3Game, SN = G.ScrapNet;
    SN.hull = 60; SN.Scrap.metal = { Fe: 5 }; SN.Scrap.metalTotal = 5; SN.Scrap.nonMetal = { C: 3 }; SN.Scrap.nonMetalTotal = 3; SN._panelUpdate();
    return { hull: SN.hull };
  });
  await sleep(5500);
  s = await st();
  ok(s.hull === 80 && s.metal === 0 && s.nonMetal === 3, '🔧 Repair Bot welded with 5 metal atoms (4% each): hull 60 → 80, non-metals untouched', 'hull ' + s.hull + ', metal ' + s.metal + ', non-metal ' + s.nonMetal);
  await shot('05-repair-bot-welding');
  await page.evaluate(() => { const SN = CHEMVENTUR.Stage3Game.ScrapNet; SN.hull = 50; SN._panelUpdate(); CHEMVENTUR.Stage3Game.Crew.bots.find(b => b.type === 'repair').lastNag = 0; });
  await sleep(2500);
  s = await st();
  const refusal = s.log.filter(l => l.bot === 'repair').map(l => l.text).pop() || '';
  ok(s.hull === 50 && /only weld with METAL/.test(refusal), '🔧 with only non-metals in the hold the Repair Bot refuses and says why', refusal);
  await shot('06-repair-refuses-non-metal');

  // ---- Escort Bot: deflects debris aimed at the ship ----
  await page.evaluate(() => { const SN = CHEMVENTUR.Stage3Game.ScrapNet; SN.hull = 100; SN.Scrap.useMetal(0); });
  const hullBefore = (await st()).hull;
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.Crew.Parts.ammo = 0; });   // no ammo: the Escort Bot knocks the piece away by hand
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.Crew.bots.find(b => b.type === 'scrap').state = 'parked'; });   // test only: the Scrap Bot also nets debris, park it so the Escort Bot is the one that acts
  await page.evaluate(() => {
    const G = CHEMVENTUR.Stage3Game, W = G.World, V = G.V, sp = G.Game.ship.position;
    const from = V.add(sp, { x: 14, y: 1, z: 22 });
    const a = W.spawnAtom('Cu', from, V.scale(V.norm(V.sub(sp, from)), 9), 'scrap'); a.debris = true; a.noBondUntil = Infinity;
  });
  await sleep(4500);
  s = await st();
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.Crew.bots.find(b => b.type === 'scrap').state = 'dock'; });
  ok(s.stats.deflected >= 1 && s.hull === hullBefore, '🛡️ Escort Bot knocked incoming scrap aside: no hull damage', 'deflected ' + s.stats.deflected + ', hull ' + s.hull);

  // ---- Scientist reacts to damage ----
  await page.evaluate(() => { CHEMVENTUR.Stage3Game.Crew.seen = {}; CHEMVENTUR.Stage3Game.ScrapNet.damage(8, 'test hit'); });
  await sleep(600);
  s = await st();
  ok(s.log.some(l => l.bot === 'scientist' && /Ouch/.test(l.text)), '🧑‍🔬 Scientist warns when the hull is hit', (s.log.filter(l => l.bot === 'scientist').pop() || {}).text);
  await shot('07-scientist-reacts');

  // ---- recall and deploy with [ ----
  await page.keyboard.press('BracketLeft'); await sleep(300);
  s = await st();
  ok(!s.on && s.bots.length === 0, '[ recalls the crew (bots removed from the scene)');
  await page.keyboard.press('BracketLeft'); await sleep(300);
  s = await st();
  ok(s.on && s.bots.length === 5, '[ deploys the crew again');
  // the old bots on J still work next to the crew
  await page.keyboard.press('KeyJ'); await sleep(400);
  const old = await page.evaluate(() => CHEMVENTUR.Stage3Game.Bots.bots.length);
  ok(old === 10, 'the old bots on J still deploy (10) next to the crew', String(old));
  await shot('08-crew-and-old-bots');
  const help = await page.evaluate(() => { const g = CHEMVENTUR.Stage3Game.Game; return g.hud.helpList.textContent.includes('scrap crew'); });
  ok(help, 'the help list (H) documents the crew keys');

  ok(errors.length === 0, 'no console errors or page errors', errors.slice(0, 5).join(' || '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
