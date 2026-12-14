/* Headless-Chrome test for crew part 2 (parts, shooting, suggestions) and the shotgun 5 multidimensional spray (dev only).
   CHROME=/usr/bin/google-chrome node tests/s3g-crew2-headless.js http://127.0.0.1:8877/stage3-game/ [outDir] */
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
  page.on('console', m => { if (m.type() === 'error' && !/status of 404/.test(m.text()) && !/ERR_FAILED/.test(m.text()) && !/rudventur\.github\.io\/RudVentur\.com/.test(m.text() + ' ' + ((m.location && m.location() || {}).url || ''))) errors.push('console: ' + m.text()); });
  const shot = async n => { await page.screenshot({ path: path.join(outDir, n + '.png') }); };
  const st = () => page.evaluate(() => CHEMVENTUR.Stage3Game.Crew.debugState());
  const ev = (f, ...a) => page.evaluate(f, ...a);
  console.log('# crew part 2 + multidimensional @ ' + url);
  await page.goto(url + '?autostart=1', { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => CHEMVENTUR.Stage3Game.ready);
  await page.waitForFunction(() => CHEMVENTUR.Stage3Game.Crew && CHEMVENTUR.Stage3Game.Crew.ready && CHEMVENTUR.Stage3Game.Crew.Parts && CHEMVENTUR.Stage3Game.Crew.Parts.el, { timeout: 15000 });
  await ev(() => { CHEMVENTUR.Stage3Game.ScrapNet.debrisTimer = 1e9; });   // test only: no random debris while measuring
  await sleep(600);

  let s = await st();
  ok(s.on && s.bots.length === 5 && s.bots.some(b => b.type === 'fabricator') && s.bots.every(b => b.inScene), 'crew has 5 bots incl. the 🧰 Parts Bot', s.bots.map(b => b.type).join(','));
  const pp = await ev(() => { const e = document.getElementById('s3g-parts-panel'); return e ? e.textContent : null; });
  ok(pp && /SHIP PARTS/.test(pp) && /Hull plates/.test(pp) && /Net cartridges/.test(pp) && /Ammo 12/.test(pp) && /working on its own/.test(pp), '🧩 parts panel in the HUD (plates, cartridges, ammo, crew status)', (pp || '').slice(0, 120));
  await ev(() => { CHEMVENTUR.Stage3Game.Crew.openPanel(true); });
  await shot('01-parts-panel-and-scientist');

  // ---- Parts Bot crafts from scrapped metal and delivers ----
  await ev(() => { const SN = CHEMVENTUR.Stage3Game.ScrapNet; SN.Scrap.metal = { Fe: 12 }; SN.Scrap.metalTotal = 12; SN._panelUpdate(); });
  await sleep(2500);
  s = await st();
  ok(s.bots.find(b => b.type === 'fabricator').job, '🧰 Parts Bot starts crafting from metal in the hold', JSON.stringify(s.bots.find(b => b.type === 'fabricator').job));
  await shot('02-parts-bot-crafting');
  await sleep(12000);
  s = await st();
  ok(s.parts.made.plates >= 1 && s.metal < 12, '🧰 hull plates are crafted and delivered; metal is spent (3 per plate)', JSON.stringify(s.parts) + ' metal ' + s.metal);
  ok(s.parts.plates >= 1, 'plates are in the ship store (HUD)', 'plates ' + s.parts.plates);

  // ---- Repair Bot installs plates ----
  await ev(() => { const P = CHEMVENTUR.Stage3Game.Crew.Parts, SN = CHEMVENTUR.Stage3Game.ScrapNet; P.plates = 2; SN.Scrap.metal = {}; SN.Scrap.metalTotal = 0; SN.hull = 60; SN._panelUpdate(); });
  await sleep(3500);
  s = await st();
  ok(s.hull >= 90 && s.parts.used.plates >= 2 && s.parts.plates === 0, '🔧 Repair Bot installed 2 hull plates by itself (+15% each)', 'hull ' + s.hull + ' ' + JSON.stringify(s.parts.used));
  await ev(() => { const P = CHEMVENTUR.Stage3Game.Crew.Parts, SN = CHEMVENTUR.Stage3Game.ScrapNet; P.plates = 1; SN.hull = 50; SN._panelUpdate(); });
  await page.keyboard.press('Quote'); await sleep(250);
  s = await st();
  ok(s.hull >= 65 && s.parts.plates === 0, "' (apostrophe) installs a plate by hand: hull 50 → 65", 'hull ' + s.hull);
  await ev(() => { CHEMVENTUR.Stage3Game.ScrapNet.hull = 100; });

  // ---- Escort Bot shoots ----
  await ev(() => {
    const G = CHEMVENTUR.Stage3Game, W = G.World, V = G.V, sp = G.Game.ship.position, C = G.Crew;
    C.Parts.ammo = 30; C.Parts.cartridges = 0; C.stats.shots = 0; C.stats.shotDown = 0;
    C.bots.find(b => b.type === 'scrap').state = 'parked'; C.bots.find(b => b.type === 'fabricator').state = 'parked';
    for (let i = 0; i < 3; i++) {
      const from = V.add(sp, { x: 6 + i * 3, y: 1 + i, z: 34 + i * 4 });
      const a = W.spawnAtom('Cu', from, V.scale(V.norm(V.sub(sp, from)), 7), 'scrap'); a.debris = true; a.noBondUntil = Infinity;
    }
  });
  const shotsLive = [];
  for (let i = 0; i < 10; i++) { await sleep(450); shotsLive.push(await ev(() => CHEMVENTUR.Stage3Game.PNE.pellets.filter(p => p.gun === 'crew').length)); if (i === 3) await shot('03-escort-bot-shooting'); }
  s = await st();
  ok(s.stats.shots >= 4 && Math.max(...shotsLive) >= 1, '🛡️ Escort Bot fires real proton pellets (PNE) at incoming scrap', 'shots ' + s.stats.shots + ', max live pellets ' + Math.max(...shotsLive) + ', ammo ' + s.parts.ammo);
  ok(s.stats.shotDown >= 1 && s.hull === 100, '🛡️ shots knocked scrap off course: no hull damage', 'shot down ' + s.stats.shotDown + ', hull ' + s.hull);
  ok(s.parts.ammo < 30, 'shooting spends ammo', 'ammo ' + s.parts.ammo);

  // ---- big net cartridge ----
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.Crew.Parts.cartridges = 1; G.Game.selectGun('net'); G.Game.fireCooldown = 0; G.ScrapNet.fire(G.Game); });
  await sleep(700);
  const net = await ev(() => { const SN = CHEMVENTUR.Stage3Game.ScrapNet, n = SN.nets[SN.nets.length - 1]; return { big: !!(n && n.big), r: n && n.r, cart: CHEMVENTUR.Stage3Game.Crew.Parts.cartridges }; });
  ok(net.big && net.r >= 7.9 && net.cart === 0, '💠 a net cartridge makes the next net BIG (radius 8 instead of 4.5)', JSON.stringify(net));
  await shot('04-big-net');
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.Game.selectGun('atom'); });

  // ---- suggestions ----
  await ev(() => { const G = CHEMVENTUR.Stage3Game, SN = G.ScrapNet, C = G.Crew; C.Parts.plates = 0; C.bots.find(b => b.type === 'repair').state = 'parked'; SN.Scrap.metal = { Fe: 3 }; SN.Scrap.metalTotal = 3; SN.hull = 40; SN._panelUpdate(); });
  await sleep(1600);
  s = await st();
  ok(s.suggestion && s.suggestion.id === 'weld' && /Hull 40%, you have 3 metal atoms: press U/.test(s.suggestion.text), '💡 "hull 40%, you have 3 metal: press U"', s.suggestion && s.suggestion.text);
  ok(s.log.some(l => l.bot === 'scientist' && /💡/.test(l.text)), '🧑‍🔬 the Scientist says the suggestion out loud');
  await shot('05-suggestion-weld');
  await ev(() => { const G = CHEMVENTUR.Stage3Game, SN = G.ScrapNet, W = G.World, V = G.V, sp = G.Game.ship.position; SN.hull = 100; SN.Scrap.metal = {}; SN.Scrap.metalTotal = 0;
    for (let i = 0; i < 5; i++) { const from = V.add(sp, { x: -10 + i * 5, y: 2, z: 40 }); const a = W.spawnAtom('Si', from, V.scale(V.norm(V.sub(sp, from)), 5), 'scrap'); a.debris = true; a.noBondUntil = Infinity; } G.Crew.Parts.ammo = 0; });
  await sleep(1300);
  s = await st();
  ok(s.suggestion && s.suggestion.id === 'cloud' && /fire the net|Press N/.test(s.suggestion.text), '💡 "scrap cloud incoming, fire net N"', s.suggestion && s.suggestion.text);
  await shot('06-suggestion-cloud');
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.World.atoms.filter(a => a.debris).forEach(a => G.World.removeAtom(a)); G.ScrapNet.hull = 30; G.ScrapNet._panelUpdate(); });
  await sleep(1300);
  s = await st();
  ok(s.suggestion && s.suggestion.id === 'nometal', '💡 hull low and no metal: "net iron, copper or aluminium scrap"', s.suggestion && s.suggestion.text);

  // ---- online (multiplayer ghost mode): works the same, and says so ----
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.ScrapNet.hull = 100; G.Crew.Parts.ammo = 30; const net = CHEMVENTUR.net; window.__oldStatus = net.status; net.status = () => ({ available: true, enabled: true, joined: true, room: 'chemventur', peers: 2 }); G.Crew.Parts.lastSay = {}; G.Crew.Parts.lastAnySay = -99; });
  await sleep(1500);
  s = await st();
  const ptxt = await ev(() => document.getElementById('s3g-parts-panel').textContent);
  ok(s.online && s.online.joined && s.online.peers === 2 && /online/.test(ptxt) && s.suggestions.indexOf('online') >= 0, '🌐 ghost mode on: panel shows the room, the crew keeps working, a suggestion mentions the other ships', ptxt.split('🧰')[0].slice(0, 90));
  await ev(() => { CHEMVENTUR.net.status = window.__oldStatus; });

  // ---- paused = the crew waits ----
  await page.keyboard.press('KeyP'); await sleep(400);
  const p0 = await ev(() => JSON.stringify(CHEMVENTUR.Stage3Game.Crew.bots.map(b => b.pos)));
  await sleep(1200);
  const p1 = await ev(() => JSON.stringify(CHEMVENTUR.Stage3Game.Crew.bots.map(b => b.pos)));
  ok(p0 === p1, '⏸ paused game: the crew stands still (it works only while the game runs)');
  await page.keyboard.press('KeyP'); await sleep(300);

  // ---- shotgun 5: multidimensional spray ----
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.Crew.recall(true); G.Game.selectGun('shotgun5'); G.PNE.modeIdx.shotgun5 = 0; G.Game.fireCooldown = 0; G.PNE.shoot(G.Game, 'shotgun5'); });
  await sleep(60);
  let md = await ev(() => CHEMVENTUR.Stage3Game.Multidim.debugState());
  ok(md.stats.lastCount === 24 && md.stats.strings === 12, '🎻 shotgun 5 at x1 sprays 24 bits: 12 strings + protons, neutrons, electrons', JSON.stringify(md.stats));
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.PNE.modeIdx.shotgun5 = 4; G.Game.fireCooldown = 0; G.PNE.shoot(G.Game, 'shotgun5'); });
  md = await ev(() => CHEMVENTUR.Stage3Game.Multidim.debugState());
  ok(md.stats.lastCount === 48 && md.stats.proton > 0 && md.stats.neutron > 0 && md.stats.electron > 0, 'x31 sprays 48 bits, all four kinds', JSON.stringify(md.stats));
  // the real game loop: fire for a while by holding the trigger, look at it
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.PNE.modeIdx.shotgun5 = 2; });
  await page.keyboard.down('Space'); await sleep(900);
  md = await ev(() => CHEMVENTUR.Stage3Game.Multidim.debugState());
  ok(md.alive.strings >= 10 && md.alive.proton >= 1 && md.alive.electron >= 1 && md.drawVertices > 0, 'the spray is alive and drawn (strings as one pooled line buffer)', JSON.stringify(md.alive) + ' vertices ' + md.drawVertices);
  await shot('07-shotgun5-spray');
  await ev(() => { const G = CHEMVENTUR.Stage3Game; ['meshP', 'haloP', 'meshN', 'haloN', 'meshS', 'meshCp', 'meshCm', 'meshL', 'haloL', 'meshR'].forEach(k => { G.PNE[k].visible = false; }); });
  await sleep(300); await shot('08-shotgun5-spray-only-new-bits');
  await page.keyboard.up('Space');
  await ev(() => { const G = CHEMVENTUR.Stage3Game; ['meshP', 'haloP', 'meshN', 'haloN', 'meshS', 'meshCp', 'meshCm', 'meshL', 'haloL', 'meshR'].forEach(k => { G.PNE[k].visible = true; }); });
  // cap test: 80 shots in a row never go over the caps
  await ev(() => { const G = CHEMVENTUR.Stage3Game; G.PNE.modeIdx.shotgun5 = 4; for (let i = 0; i < 80; i++) { G.Game.fireCooldown = 0; G.PNE.shoot(G.Game, 'shotgun5'); } G.PNE.pellets.length = 0; });
  await sleep(100);
  md = await ev(() => CHEMVENTUR.Stage3Game.Multidim.debugState());
  ok(md.alive.strings <= md.caps.strings && md.alive.proton <= md.caps.bits && md.alive.neutron <= md.caps.bits && md.alive.electron <= md.caps.bits, 'pooled and capped: 80 shots in a row stay under the caps', JSON.stringify(md.alive) + ' caps ' + JSON.stringify(md.caps));
  const fps = await ev(() => CHEMVENTUR.Stage3Game.Game.fps);
  console.log('  (info) frame rate in software rendering: ' + fps + ' fps');
  await sleep(2500);
  md = await ev(() => CHEMVENTUR.Stage3Game.Multidim.debugState());
  ok(md.alive.strings === 0 && md.alive.proton === 0, 'everything dies out after its short life', JSON.stringify(md.alive));

  ok(errors.length === 0, 'no console errors or page errors', errors.slice(0, 5).join(' || '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
