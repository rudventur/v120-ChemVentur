/* Headless-Chrome test: live PubChem search and spawn in the OLD game (game-v118.html, Stages 0-2).
   PubChem is mocked with responses in the real PUG REST format, so this runs without the internet:
   node tests/pubchem-old-headless.js
   NOT covered: the real PubChem service, RDKit from its CDN (blocked here, so the PubChem-structure path is the one tested). */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((req, res) => { const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });

// a tiny molecule with a heavy element: iodo-ethanol skeleton  I-C-C-O  (PubChem 2D records leave hydrogens out)
const PROPS = { PropertyTable: { Properties: [{ CID: 99999, Title: 'Tartrazine', IUPACName: 'trisodium 5-hydroxy-1-(4-sulfonatophenyl)-4-[(E)-(4-sulfonatophenyl)diazenyl]pyrazole-3-carboxylate', MolecularFormula: 'C2H5IO', MolecularWeight: '172.00', SMILES: 'C(CI)O', ConnectivitySMILES: 'C(CI)O', InChIKey: 'TESTKEY-UHFFFAOYSA-N' }] } };
const REC = { PC_Compounds: [{ id: { id: { cid: 99999 } }, atoms: { aid: [1, 2, 3, 4], element: [53, 6, 6, 8] }, bonds: { aid1: [1, 2, 3], aid2: [2, 3, 4], order: [1, 1, 1] }, coords: [{ type: [1], aid: [1, 2, 3, 4], conformers: [{ x: [0, 1.3, 2.6, 3.9], y: [0, 0.5, 0, 0.5] }] }] }] };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const hits = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    const u = route.request().url();
    if (/pubchem\.ncbi\.nlm\.nih\.gov/.test(u)) {
      hits.push(u.replace(/^.*pug/, ''));
      const cors = { 'access-control-allow-origin': '*' };
      if (/name\/tartrazine\//i.test(u) && /property/i.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(PROPS) });
      if (/name\/tartrazine\//i.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(REC) });
      if (/cid\/99999\/record/i.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(REC) });
      if (/cid\/99999\//i.test(u) && /property/i.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(PROPS) });
      return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: '{"Fault":{"Code":"PUGREST.NotFound"}}' });
    }
    return route.abort('failed');
  });
  await page.goto('http://127.0.0.1:' + server.address().port + '/game-v118.html');
  await sleep(2500);
  const ev = (f, a) => page.evaluate(f, a);
  const typeInto = async (text) => { await ev(() => { const i = document.getElementById('pubchem-search'); i.value = ''; }); for (const ch of text) { await ev((c) => { const i = document.getElementById('pubchem-search'); i.value += c; i.dispatchEvent(new Event('input', { bubbles: true })); }, ch); await sleep(40); } };
  const results = () => ev(() => document.getElementById('pubchem-results').innerText);
  await ev(() => CHEMVENTUR.UI.openPubChemSearch());

  console.log('1. element symbols (bug: only H..Ca known)');
  const sym = await ev(() => [1, 20, 35, 53, 79, 82, 118].map(z => CHEMVENTUR.PubChemAPI.getElementSymbol(z)));
  ok(sym.join() === 'H,Ca,Br,I,Au,Pb,Og', 'Z 1, 20, 35, 53, 79, 82, 118', sym);

  console.log('2. typing a name that is not in the local list');
  await typeInto('tartrazine');
  await sleep(2500);
  let txt = await results();
  ok(/Found on PubChem/i.test(txt), 'live PubChem is tried by itself (no Enter needed)', txt.slice(0, 120));
  ok(/Tartrazine/.test(txt) && !/trisodium/.test(txt.split('\n').slice(0, 3).join(' ')), 'shows the common name, not the long IUPAC name', txt.slice(0, 160));
  ok(hits.filter(h => /property/.test(h) && /tartrazine/i.test(h)).length === 1, 'only ONE request for ten typed letters (debounced)', hits);

  console.log('3. spawn with the real structure');
  // watch what the spawn creates, at the moment it creates it (the game's own physics may move or consume small molecules a moment later)
  await ev(() => { const A = CHEMVENTUR.PubChemAPI, orig = A.spawnWithStructure; A.spawnWithStructure = function () { const r = orig.apply(this, arguments);
    window.__spawned = { z: r.atoms.map(a => a.p), name: r.atoms[0].moleculeName, cid: r.atoms[0].moleculeCID, bonds: r.atoms.reduce((n, a) => n + a.bonds.length, 0) / 2 }; return r; }; });
  const spawnBtn = await page.$('#pubchem-results [data-pubchem-spawn]');
  ok(!!spawnBtn, 'a spawn button is shown');
  if (spawnBtn) await spawnBtn.click();
  await sleep(600);
  const sp = await ev(() => window.__spawned);
  ok(sp && sp.z.length === 4 && sp.bonds === 3, '4 atoms and 3 bonds are created', sp);
  ok(sp && sp.z.join() === '53,6,6,8', 'each atom keeps its own element: I, C, C, O (Z 53, 6, 6, 8)', sp && sp.z);
  ok(sp && sp.name === 'Tartrazine' && sp.cid === 99999, 'atoms carry the molecule name and CID', sp);

  console.log('4. quotes in the search text');
  await typeInto("o'brien");
  await page.keyboard.press('Enter');
  await ev(() => document.getElementById('pubchem-search').dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', bubbles: true })));
  await sleep(1500);
  txt = await results();
  ok(/Not found|No compounds/i.test(txt), 'unknown name -> clear message', txt.slice(0, 100));
  ok(errors.length === 0, 'no page errors', errors);

  console.log('5. a partial local match does not hide the answer');
  await typeInto('caffe');
  await ev(() => CHEMVENTUR.UI.searchPubChemLive());
  await sleep(500);
  txt = await results();
  ok(/caffeine/i.test(txt) && /Not found live/i.test(txt), 'PubChem does not know "caffe" -> the local matches (caffeine) are kept', txt.slice(0, 160));
  console.log('6. text with HTML or quotes is shown as text, not run');
  await ev(() => { window.__x = 0; });
  await typeInto('<img src=x onerror=window.__x=1>');
  await ev(() => CHEMVENTUR.UI.searchPubChemLive()); await sleep(500);
  ok((await ev(() => window.__x)) === 0 && /Not found/.test(await results()), 'markup in the search box is not executed');
  ok(errors.length === 0, 'still no page errors', errors);

  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
