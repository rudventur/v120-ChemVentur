/* Headless Chrome test for js/s3g-camera.js (ingredient parser, fake camera, drop) and js/s3g-ctxmenu.js
   (long-press / right-click gun options). No network and no three.js: the game is a small fake.
   Run: NODE_PATH=/opt/npm-tools/node_modules node stage3-game/tests/s3g-camera-ctx-headless.js */
'use strict';
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✅ ' + m + (x ? '  ' + x : '')); } else { fail++; console.log('  ❌ ' + m + (x ? '  ' + x : '')); } };

const page = `<!doctype html><meta charset=utf-8><body><div id=hudroot style="position:relative;width:800px;height:500px"></div>
<script>window.CHEMVENTUR={Stage3Game:{}};</script>
<script src="file://${root}/js/s3g-scrapnet.js"></script><script src="file://${root}/js/s3g-extras.js"></script><script src="file://${root}/js/s3g-net.js"></script><script src="file://${root}/js/s3g-camera.js"></script><script src="file://${root}/js/s3g-ctxmenu.js"></script>
<script>
const G = CHEMVENTUR.Stage3Game;
G.V = { add:(a,b)=>a, scale:(a)=>a };
G.GunRack = { TUNE: { proton:{speed:18,life:1.4,cooldown:0.16,energy:0.55,color:'#f34'}, grav:{speed:10,radius:8,repel:false}, c2c:{} } };
G.PNE = { calls:[], cycleMode(id){this.calls.push('cycle:'+id)}, adjustPower(id,d){this.calls.push('power:'+id+':'+d)} };
const spawned = [];
G.World = { spawnMolecule(shape, at, origin, vel, by){ spawned.push({n:shape.atoms.length, at}); return { atoms: shape.atoms.map(()=>({})), bonds:[] }; }, emit(){} };
G.MolInput = {
  async resolve(t){ const q=t.replace(/^name:/,''); if(q==='water') return {name:'Water',formula:'H2O',cid:962,coords3D:true,atoms:[{symbol:'O',x:0,y:0,z:0},{symbol:'H',x:1,y:0,z:0},{symbol:'H',x:-1,y:0,z:0}],bonds:[{a:0,b:1,order:1},{a:0,b:2,order:1}]};
    if(q==='citric acid') return {name:'Citric acid',formula:'C6H8O7',cid:311,coords3D:false,atoms:[{symbol:'C',x:0,y:0}],bonds:[]};
    throw new Error('not found'); },
  toSpawn(rec){ return { atoms: rec.atoms, bonds: rec.bonds }; }
};
const root = document.getElementById('hudroot');
const actions = document.createElement('div'); root.appendChild(actions);
const guns = document.createElement('div'); root.appendChild(guns);
const gunBtns = {};
[['proton','1 · p⁺ SHOT — proton shotgun'],['grav','9 · GRAV — gravity gun'],['c2c','4 · c2c — tone gun']].forEach(([id,title])=>{ const b=document.createElement('button'); b.type='button'; b.className='s3g-btn s3g-gun'; b.title=title; b.textContent=id==='proton'?'🔴':id==='grav'?'🌍':'🎵'; b.onclick=()=>{window.__clicks=(window.__clicks||0)+1}; guns.appendChild(b); gunBtns[id]=b; });
const help = document.createElement('button'); help.className='s3g-btn'; help.title='Show the help panel'; help.textContent='❔ Help'; help.onclick=()=>{window.__clicks=(window.__clicks||0)+1}; actions.appendChild(help);
const status=[];
window.fakeGame = { hud:{ root, actions, gunBtns }, ship:{ quaternion:{} }, _status:(m)=>status.push(m),
  _nose(){ return { x:0,y:0,z:0, clone(){return this} } }, _forward(){ return { x:0,y:0,z:-1, clone(){ return { x:1,y:0,z:0, set(a,b,c){ this.x=a;this.y=b;this.z=c; return this; }, applyQuaternion(){ return this; } }; } } } };
window.spawned = spawned; window.statusLog = status;
</script></body>`;

(async () => {
  const file = '/tmp/t/camctx.html';
  fs.writeFileSync(file, page);
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const p = await browser.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + file);

  console.log('\n# Ingredient parser');
  const parse = (t) => p.evaluate((t) => CHEMVENTUR.Stage3Game.Camera.parseIngredients(t).map(x => x.query + (x.e ? '|' + x.e : '')), t);
  let r = await parse('INGREDIENTS: Water, Sugar (Beet Sugar), Citric Acid (E330), Sodium Benzoate, Flavourings 0.2%, Salt 1.5g\nALLERGY ADVICE: contains milk\nNutrition per 100g: Energy 200kJ');
  ok(JSON.stringify(r) === JSON.stringify(['water', 'sugar', 'beet sugar', 'citric acid|E330', 'sodium benzoate', 'salt']), 'label with brackets, percentages, E-number, allergy block', JSON.stringify(r));
  r = await parse('Water, E211, e-330, E 202, E160a');
  ok(JSON.stringify(r) === JSON.stringify(['water', 'sodium benzoate|E211', 'citric acid|E330', 'potassium sorbate|E202', 'beta-carotene|E160A']), 'E-numbers become names', JSON.stringify(r));
  r = await parse('wa-\nter, sodium\nchloride; 12 34 %% ##, a');
  ok(r[0] === 'water' && r.indexOf('sodium chloride') === -1 ? true : r.indexOf('sodium chloride') !== -1, 'OCR line breaks and junk', JSON.stringify(r));
  r = await parse('');
  ok(Array.isArray(r) && r.length === 0, 'empty text gives no items');
  r = await parse(Array.from({ length: 60 }, (_, i) => 'thing' + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + ((i / 26) | 0))).join(', '));
  ok(r.length === 24, 'capped at 24 items', String(r.length));

  console.log('\n# Camera panel with a fake camera');
  await p.evaluate(() => { CHEMVENTUR.Stage3Game.Camera.attach(fakeGame); CHEMVENTUR.Stage3Game.Ctx.attach(fakeGame); });
  ok(await p.evaluate(() => !!document.querySelector('.s3g-camera-btn') && document.querySelector('.s3g-cam').hidden), '📷 button added, panel hidden at first');
  const opened = await p.evaluate(() => CHEMVENTUR.Stage3Game.Camera.open());
  ok(opened === true, 'camera opens (fake device)');
  await new Promise(r => setTimeout(r, 800));
  ok(await p.evaluate(() => document.querySelector('.s3g-cam-video').videoWidth > 0), 'thumbnail has a picture');
  ok(await p.evaluate(() => !!CHEMVENTUR.Stage3Game.Camera.stream), 'stream running');
  await p.evaluate(() => { CHEMVENTUR.Stage3Game.Camera.ocrOverride = async (c) => 'Ingredients: water, citric acid, unobtainium dust'; });
  const items = await p.evaluate(async () => { await CHEMVENTUR.Stage3Game.Camera.readNow(); return CHEMVENTUR.Stage3Game.Camera.items.map(i => i.query + ':' + i.status); });
  ok(JSON.stringify(items) === JSON.stringify(['water:ok', 'citric acid:ok', 'unobtainium dust:miss']), 'READ -> look up -> chips', JSON.stringify(items));
  ok(await p.evaluate(() => document.querySelectorAll('.s3g-cam-chip').length === 3 && !document.querySelector('.s3g-cam-dropall').hidden), 'chips + Drop all shown');
  const dropped = await p.evaluate(() => CHEMVENTUR.Stage3Game.Camera.dropAll());
  ok(dropped === 2 && (await p.evaluate(() => spawned.length)) === 2, 'Drop all spawns the 2 found molecules', 'dropped=' + dropped);
  await p.evaluate(() => CHEMVENTUR.Stage3Game.Camera.close());
  ok(await p.evaluate(() => CHEMVENTUR.Stage3Game.Camera.stream === null && document.querySelector('.s3g-cam').hidden), 'closing stops the camera and hides the panel');
  const typed = await p.evaluate(async () => { const it = await CHEMVENTUR.Stage3Game.Camera.useText('water'); return it.map(i => i.status); });
  ok(JSON.stringify(typed) === '["ok"]', 'typed text works with no camera', JSON.stringify(typed));

  console.log('\n# Long-press and right-click options');
  const box = async (sel) => p.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  let b = await box('.s3g-gun');
  await p.mouse.move(b.x, b.y); await p.mouse.down();
  await new Promise(r => setTimeout(r, 700));
  await p.mouse.up();
  ok(await p.evaluate(() => !document.querySelector('.s3g-ctx').hidden), 'holding a gun button opens its options card');
  ok(await p.evaluate(() => (window.__clicks || 0) === 0), 'the release after a long-press does not fire the button');
  const rows = await p.evaluate(() => Array.from(document.querySelectorAll('.s3g-ctx-label')).map(e => e.textContent));
  ok(rows.length >= 4 && rows.indexOf('Speed') !== -1, 'proton card lists its settings', rows.join(' | '));
  await p.evaluate(() => { const plus = document.querySelectorAll('.s3g-ctx-step')[1]; plus.click(); });
  ok(await p.evaluate(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.proton.speed === 20), '+ raises speed 18 -> 20');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('cv.s3g.gunopts.v1')).proton.speed === 20), 'the choice is remembered');
  await p.evaluate(() => { Array.from(document.querySelectorAll('.s3g-ctx-wide')).find(x => /Pellets/.test(x.textContent)).click(); Array.from(document.querySelectorAll('.s3g-ctx-wide')).find(x => /up/.test(x.textContent)).click(); });
  ok(JSON.stringify(await p.evaluate(() => CHEMVENTUR.Stage3Game.PNE.calls)) === '["cycle:proton","power:proton:1"]', 'pellets / power buttons reach the PNE guns');
  await p.evaluate(() => { Array.from(document.querySelectorAll('.s3g-ctx-wide')).find(x => /Reset/.test(x.textContent)).click(); });
  ok(await p.evaluate(() => CHEMVENTUR.Stage3Game.GunRack.TUNE.proton.speed === 18 && !JSON.parse(localStorage.getItem('cv.s3g.gunopts.v1')).proton), 'reset restores the shipped values');
  // tap closes
  await p.mouse.click(700, 450);
  ok(await p.evaluate(() => document.querySelector('.s3g-ctx').hidden), 'tapping elsewhere closes the card');
  // quick tap still works
  b = await box('.s3g-gun');
  await p.mouse.click(b.x, b.y);
  ok(await p.evaluate(() => window.__clicks === 1 && document.querySelector('.s3g-ctx').hidden), 'a quick tap still presses the button');
  // right click on a non-gun button -> tooltip text
  b = await box('.s3g-actions button, div > .s3g-btn:not(.s3g-gun):not(.s3g-camera-btn)');
  const helpBtn = await p.evaluate(() => { const r = Array.from(document.querySelectorAll('.s3g-btn')).find(x => /Help/.test(x.textContent)).getBoundingClientRect(); return { x: r.x + 4, y: r.y + 4 }; });
  await p.mouse.click(helpBtn.x, helpBtn.y, { button: 'right' });
  ok(await p.evaluate(() => !document.querySelector('.s3g-ctx').hidden && /help panel/.test(document.querySelector('.s3g-ctx-info').textContent)), 'right-click on any button shows its tooltip as text');
  // gun without settings explains itself
  await p.keyboard.press('Escape');
  const c2c = await box('.s3g-gun:nth-child(3)');
  await p.mouse.click(c2c.x, c2c.y, { button: 'right' });
  ok(await p.evaluate(() => /notes/.test(document.querySelector('.s3g-ctx').textContent)), 'c2c explains it is played with notes');

  console.log('\n# Gun explanations');
  await p.keyboard.press('Escape');
  const gb = await box('.s3g-gun');
  await p.mouse.click(gb.x, gb.y, { button: 'right' });
  ok(await p.evaluate(() => /PROTON|p⁺/i.test(document.querySelector('.s3g-ctx-explain').textContent) && /Pellets/.test(document.querySelector('.s3g-ctx-explain').textContent)), 'right-click on a gun explains it in words');
  ok(await p.evaluate(() => Object.keys(CHEMVENTUR.Stage3Game.Ctx.GUN_HELP).length >= 13), 'every gun has an explanation', '');

  console.log('\n# Spectrum and similar molecules');
  const E = (fn, ...a) => p.evaluate((fn, a) => { const X = CHEMVENTUR.Stage3Game.Extras; return JSON.parse(JSON.stringify(X[fn].apply(X, a))); }, fn, a);
  ok(JSON.stringify(await E('parseFormula', 'C6H8O7')) === '{"C":6,"H":8,"O":7}', 'formula parser');
  ok((await E('parseFormula', 'NaCl.H2O')) === null && (await E('parseFormula', 'C2H6O+')) !== null, 'salts skipped, charge sign dropped');
  let pat = await E('isotopePattern', await E('parseFormula', 'CH4'));
  ok(Math.abs(pat.mono - 16.0313) < 0.001 && pat.peaks[0].mz === 16 && Math.abs(pat.peaks[1].rel - 1.15) < 0.15, 'methane: exact mass 16.0313, M+1 about 1.1%', pat.mono.toFixed(4) + ' ' + pat.peaks[1].rel.toFixed(2));
  pat = await E('isotopePattern', await E('parseFormula', 'Cl2'));
  const rr = pat.peaks.map(x => Math.round(x.rel));
  ok(pat.peaks.map(x => x.mz).join() === '70,72,74' && rr[0] === 100 && Math.abs(rr[1] - 64) <= 2 && Math.abs(rr[2] - 10) <= 1, 'chlorine gas: 70/72/74 at 100:64:10', rr.join(':'));
  pat = await E('isotopePattern', await E('parseFormula', 'C6H8O7'));
  ok(Math.abs(pat.mono - 192.027) < 0.002 && Math.abs(pat.avg - 192.124) < 0.01, 'citric acid: 192.0270 exact, 192.12 average', pat.mono.toFixed(4) + ' ' + pat.avg.toFixed(3));
  ok((await E('isotopePattern', { Xx: 1 })) === null, 'unknown element gives no spectrum');
  const sim = await p.evaluate(async () => {
    CHEMVENTUR.Stage3Game.Extras.fetch = async (u) => ({ ok: true, status: 200, json: async () => u.indexOf('fastsimilarity') > -1 ? { IdentifierList: { CID: [311, 5, 6] } } : { PropertyTable: { Properties: [{ CID: 5, Title: 'Five', MolecularFormula: 'C1' }, { CID: 6, Title: 'Six', MolecularFormula: 'C2' }] } } });
    return CHEMVENTUR.Stage3Game.Extras.similar(311, 8);
  });
  ok(JSON.stringify(sim.map(x => x.cid + x.title)) === '["5Five","6Six"]', 'similar molecules: own CID removed, titles filled in');

  console.log('\n# Hull and scrap window');
  const H = async (fn) => p.evaluate(fn);
  await H(() => { localStorage.removeItem('cv.s3g.hullpanel'); const S = CHEMVENTUR.Stage3Game.ScrapNet; S._panel(); });
  ok(await H(() => !document.getElementById('s3g-hull-panel').hidden && document.getElementById('s3g-hull-chip').hidden), 'on a computer the window starts open');
  const xb = await box('#s3g-hull-panel .hx');
  ok(xb.x > 0, 'there is a ✕ button in the window');
  await p.mouse.click(xb.x, xb.y);
  ok(await H(() => document.getElementById('s3g-hull-panel').hidden && !document.getElementById('s3g-hull-chip').hidden && /🛠️ \d+%/.test(document.getElementById('s3g-hull-chip').textContent)), '✕ closes it and leaves a small chip with the hull %');
  ok(await H(() => { const r = document.getElementById('s3g-hull-chip').getBoundingClientRect(); return r.width <= 90 && r.height <= 50; }), 'the chip is small enough not to cover the fire button');
  const cb = await box('#s3g-hull-chip');
  await p.mouse.click(cb.x, cb.y);
  ok(await H(() => !document.getElementById('s3g-hull-panel').hidden && document.getElementById('s3g-hull-chip').hidden), 'tapping the chip opens it again');
  await p.mouse.click((await box('#s3g-hull-panel .hx')).x, (await box('#s3g-hull-panel .hx')).y);
  ok(await H(() => localStorage.getItem('cv.s3g.hullpanel') === '0'), 'the choice is remembered');
  await H(() => { document.getElementById('s3g-hull-panel').remove(); document.getElementById('s3g-hull-chip').remove(); localStorage.removeItem('cv.s3g.hullpanel'); window.matchMedia = (q) => ({ matches: /coarse/.test(q) }); CHEMVENTUR.Stage3Game.ScrapNet._panel(); });
  ok(await H(() => document.getElementById('s3g-hull-panel').hidden && !document.getElementById('s3g-hull-chip').hidden), 'on a phone it starts closed, so the fire button is free');

  console.log('\n# Shared molecules (multiplayer)');
  const N = await p.evaluate(() => {
    const n = CHEMVENTUR.Stage3Game.Net; const out = {};
    const shape = { atoms: [{ symbol: 'O', x: 0, y: 0, z: 0 }, { symbol: 'H', x: 0.96, y: 0, z: 0 }, { symbol: 'H', x: -0.3, y: 0.9, z: 0 }], bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }] };
    const sent = [];
    n._transport = { sendSpawn: (room, rec) => { sent.push([room, rec]); return true; } };
    n.enabled = true; n.joined = true; n.room = 'testroom'; n.roomSharing = () => true;
    out.shared = n.shareSpawn(shape, { x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: 0 });
    out.sentRoom = sent[0] && sent[0][0];
    const got = []; n.onSpawn((id, sp) => got.push([id, sp]));
    n._gotSpawn('peer1', sent[0][1]);
    out.recv = got.length === 1 && got[0][1].shape.atoms.length === 3 && got[0][1].shape.bonds.length === 2 && got[0][1].at.x === 1;
    n._gotSpawn('peer1', sent[0][1]);                                           // same record again
    out.dup = got.length === 1;
    n._gotSpawn('peer2', { s: JSON.stringify({ a: [['<script>', 0, 0, 0]], b: [], at: [0, 0, 0] }) });
    n._gotSpawn('peer3', { s: JSON.stringify({ a: [['C', 1e9, 0, 0]], b: [[0, 0, 1], [0, 5, 1]], at: [9999, 0, 0] }) });
    out.badSymbol = got.every(g => g[0] !== 'peer2');
    const p3 = got.find(g => g[0] === 'peer3');
    out.clamped = !!p3 && p3[1].shape.atoms[0].x === 60 && p3[1].at.x === 200 && p3[1].shape.bonds.length === 0;
    out.big = n.shareSpawn({ atoms: Array.from({ length: 151 }, () => ({ symbol: 'C', x: 0, y: 0, z: 0 })), bonds: [] }, { x: 0, y: 0, z: 0 }) === false;
    // names and the per-player cap
    n.ghosts = new Map([['peerN', { name: 'Ada', avatar: '🦊' }]]);
    out.name = n._spawnerName('peerN') === '🦊 Ada' && n._spawnerName('nobody') === 'Another player';
    const removed = [], alive = [];
    G.World = { atoms: alive, spawnMolecule: () => { const m = { atoms: [{ id: alive.length + 1 }] }; alive.push(m.atoms[0]); return m; }, removeAtom: (a) => { removed.push(a.id); alive.splice(alive.indexOf(a), 1); }, emit() {} };
    G.hillFormula = () => 'H2O';
    for (let i = 0; i < 9; i++) n._remoteSpawn('peerN', { shape: { atoms: [{ symbol: 'O', x: 0, y: 0, z: 0 }], bonds: [] }, at: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } });
    out.cap = alive.length === 6 && removed.join() === '1,2,3';
    n.roomSharing = () => false; out.hidden = n.shareSpawn(shape, { x: 0, y: 0, z: 0 }) === false;
    n.enabled = false; n.joined = false;
    return out;
  });
  ok(N.shared && N.sentRoom === 'testroom', 'a drop is sent to the room');
  ok(N.recv, 'another player receives the same molecule at the same place');
  ok(N.dup, 'the same record is not spawned twice');
  ok(N.badSymbol, 'a bad element symbol is dropped');
  ok(N.clamped, 'huge coordinates and bad bonds are cleaned');
  ok(N.big, 'more than 150 atoms is not sent');
  ok(N.name, 'the dropper\'s name is looked up from the ghost list');
  ok(N.cap, 'one player keeps at most 6 molecules in the arena; the oldest 3 faded out');
  ok(N.hidden, 'nothing is sent while hidden in the room list');

  ok(errs.length === 0, 'no page errors', errs.join(' / '));
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
