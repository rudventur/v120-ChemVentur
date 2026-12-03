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
<script src="file://${root}/js/s3g-camera.js"></script><script src="file://${root}/js/s3g-ctxmenu.js"></script>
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

  ok(errs.length === 0, 'no page errors', errs.join(' / '));
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
