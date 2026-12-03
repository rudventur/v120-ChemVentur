/* Headless-Chrome test for the READERS window (js/s3g-readers.js) on a stub game: no three.js, no network.
   PubChem and Open Food Facts are mocked; the camera is Chrome's fake test-pattern camera; the text reader is a stub.
   Run (Playwright and Chrome installed):   node tests/s3g-readers-headless.js [screenshotDir]
   NOT covered: the real ZXing and Tesseract.js libraries, a real camera, a real phone. Try those by hand. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const shotDir = process.argv[2] || __dirname;
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/tests/readers-harness.html';
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 }, permissions: ['camera'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/i.test(m.text())) errors.push(m.text()); });

  // ---- mocked network: Open Food Facts + the two libraries
  const offHits = []; let offMode = 'ok';
  await page.route('https://world.openfoodfacts.org/**', route => {
    const code = /product\/(\d+)/.exec(route.request().url())[1]; offHits.push(code);
    if (offMode === 'fail') return route.abort('internetdisconnected');
    if (code === '5000112637922') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 1, product: { product_name: 'Test Cola', brands: 'Testco', ingredients_text_en: 'Carbonated Water, Sugar, Colour (Caramel E150d), Acid (Phosphoric Acid), Natural Flavourings including Caffeine.' } }) });
    if (code === '4006381333931') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 1, product: { product_name: 'No list', ingredients_text: '' } }) });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 0 }) });
  });
  let jsdelivrTried = 0, unpkgTried = 0;
  await page.route(/cdn\.jsdelivr\.net\/.*tesseract/, route => { jsdelivrTried++; route.abort('failed'); });     // first CDN down -> must fall back to the second
  await page.route(/unpkg\.com\/tesseract/, route => { unpkgTried++; route.fulfill({ status: 200, contentType: 'text/javascript', body:
    'window.Tesseract={createWorker:async function(lang,oem,opts){window.__lang=lang;if(opts&&opts.logger)opts.logger({status:"recognizing text",progress:0.5});return{recognize:async function(){return{data:{text:"INGREDIENTS: Water, Sugar,\\nCitric Acid (E330), Sodium ben-\\nzoate (E211)."}}},terminate:async function(){}}}};' }); });

  await page.goto(base);
  const ev = (f, a) => page.evaluate(f, a);
  const st = () => ev(() => CHEMVENTUR.Stage3Game.Readers.debugState());
  const status = () => ev(() => document.querySelector('.s3g-rd-status').textContent);

  console.log('1. button and window');
  ok(await ev(() => !!document.querySelector('.s3g-actions .s3g-btn[title^="Readers"]')), '📷 button is in the actions bar');
  ok(await ev(() => document.querySelector('.s3g-readers').hidden), 'window starts closed');
  await page.click('.s3g-actions .s3g-btn[title^="Readers"]');
  ok((await st()).open, 'window state says open', await st());
  ok(await ev(() => !document.querySelector('.s3g-readers').hidden), 'window is visible');
  ok(await ev(() => { const b = document.querySelector('.s3g-readers').getBoundingClientRect(); return b.right <= innerWidth && b.bottom <= innerHeight && b.left >= 0; }), 'window fits on the screen (900x560)');

  console.log('2. pasted ingredients -> chips');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedText('Ingredients: Carbonated Water, Sugar, Colour (Caramel E150d), Acid (Phosphoric Acid), Natural Flavourings including Caffeine, Unobtainium.', 'paste'));
  await sleep(300);
  let s = await st();
  const by = (l) => s.items.find(i => i.label.toLowerCase().indexOf(l) === 0);
  ok(s.items.length === 7, 'seven chips', s.items.map(i => i.label));
  ok(by('carbonated water').state === '3d' && by('sugar').state === '3d' && by('phosphoric').state === '3d' && by('caffeine').state === '3d', 'known molecules resolve to real 3D');
  ok(by('caramel').state === 'skip' && by('natural flav').state === 'skip', 'mixtures are shown as skipped');
  ok(by('unobtainium').state === 'none', 'unknown name -> ❌ not found');
  ok(await ev(() => !document.querySelector('.s3g-rd-spawnall').disabled), 'Spawn all is enabled');
  ok(await ev(() => CHEMVENTUR.Stage3Game.MolInput.calls.indexOf('sucrose') > -1 && CHEMVENTUR.Stage3Game.MolInput.calls.indexOf('Sugar') === -1), 'sugar was looked up as sucrose');

  console.log('3. spawning into the game');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.dropAll());
  ok((await ev(() => CHEMVENTUR.Stage3Game.World.spawned.length)) === 0, 'before START nothing spawns');
  ok(/START/.test(await status()), 'player is told to press START', await status());
  await ev(() => { CHEMVENTUR.Stage3Game.game.started = true; return CHEMVENTUR.Stage3Game.Readers.dropAll(); });
  const sp = await ev(() => CHEMVENTUR.Stage3Game.World.spawned);
  ok(sp.length === 4, 'four molecules dropped', sp.length);
  ok(new Set(sp.map(p => Math.round(p.at.x))).size === 4, 'each one has its own place (a row, not a pile)', sp.map(p => p.at));
  ok(sp.every(p => p.at.z < 0), 'all in front of the ship (forward is -z)');
  await ev(() => { CHEMVENTUR.Stage3Game.World.full = true; });
  await page.click('.s3g-rd-add');
  await sleep(100);
  ok(/No room/.test(await status()), 'full arena -> clear message', await status());
  await ev(() => { CHEMVENTUR.Stage3Game.World.full = false; });
  await page.click('.s3g-rd-chip.s3g-rd-3d');
  ok((await ev(() => CHEMVENTUR.Stage3Game.game.looked.length)) === 1, 'tapping a chip opens it in the data window');

  console.log('4. barcodes -> Open Food Facts');
  ok(await ev(() => CHEMVENTUR.Stage3Game.Readers.eanOk('5000112637922') && CHEMVENTUR.Stage3Game.Readers.eanOk('4006381333931') && !CHEMVENTUR.Stage3Game.Readers.eanOk('5000112637921') && !CHEMVENTUR.Stage3Game.Readers.eanOk('123')), 'check digits: good accepted, bad rejected');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('5000112637921', 'ean_13'));
  ok(offHits.length === 0 && /not a valid barcode/.test(await status()), 'bad check digit never reaches the database', await status());
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('5000112637922', 'ean_13'));
  await sleep(500);
  s = await st();
  ok(offHits.length === 1 && s.items.length === 6, 'product found, its list shown', { hits: offHits.length, items: s.items.length });
  ok(s.items.some(i => i.query === 'water') && s.items.some(i => i.query === 'caffeine'), 'its ingredients became chips', s.items.map(i => i.label));
  ok(/Test Cola/.test(await status()), 'status names the product', await status());
  ok((await ev(() => document.querySelector('.s3g-rd-text').value)).indexOf('Carbonated Water') === 0, 'ingredient text is in the editable box');
  await ev(() => { CHEMVENTUR.Stage3Game.Readers.lastSeen = {}; return CHEMVENTUR.Stage3Game.Readers.feedCode('5000112637922', 'ean_13'); });
  await sleep(300);
  ok(offHits.length === 1, 'second scan comes from the saved copy, no new request');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('4006381333931', 'ean_13')); await sleep(300);
  ok(/no ingredient list/.test(await status()), 'product without a list -> suggests Read text', await status());
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('9780201379624', 'ean_13')); await sleep(300);
  ok(/not in Open Food Facts/.test(await status()), 'unknown product -> says so', await status());
  offMode = 'fail';
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('8712100325953', 'ean_13')); await sleep(400);
  ok(/Could not reach Open Food Facts/.test(await status()), 'network down -> clear message, no crash', await status());

  console.log('5. QR codes');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('https://example.org/product/42', 'qr_code'));
  s = await st();
  ok(s.items.length === 1 && s.items[0].state === 'link' && (await ev(() => window.__opened.length)) === 0, 'web address is shown, NOT opened by itself');
  await page.click('.s3g-rd-chip');
  ok((await ev(() => window.__opened)).join() === 'https://example.org/product/42', 'tapping the link chip opens it');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('CC(=O)Oc1ccccc1C(=O)O', 'qr_code')); await sleep(300);
  s = await st();
  ok(s.items.length === 1 && s.items[0].state === '3d', 'QR holding a SMILES is read as a molecule', s.items);
  await ev(() => CHEMVENTUR.Stage3Game.Readers.feedCode('Ingredients: water, sugar, salt', 'qr_code')); await sleep(300);
  ok((await st()).items.length === 3, 'QR holding an ingredient list is parsed');

  console.log('6. camera (Chrome test camera)');
  await ev(() => { CHEMVENTUR.Stage3Game.Readers.lastSeen = {}; });
  const started = await ev(() => CHEMVENTUR.Stage3Game.Readers.startCamera());
  ok(started === true, 'camera starts');
  await sleep(600);
  ok(await ev(() => { const v = document.querySelector('.s3g-rd-video'); return v.videoWidth > 0 && !v.paused; }), 'live picture is playing in the thumbnail');
  ok(await ev(() => document.querySelector('.s3g-rd-video').getBoundingClientRect().width <= 160), 'thumbnail is small (<= 160 px)');
  // built-in reader stub: pretend the camera frame holds a barcode
  await ev(() => { window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code', 'ean_13']; } constructor() {} async detect() { return [{ rawValue: '5000112637922', format: 'ean_13' }]; } };
    const R = CHEMVENTUR.Stage3Game.Readers; R.detector = undefined; R.lastSeen = {}; R.items = []; R._startScan(); });
  await sleep(1500);
  ok((await st()).items.length >= 6 && offHits.indexOf('5000112637922') > -1, 'barcode seen by the camera loop is handled by itself', (await st()).items.length);
  await page.screenshot({ path: path.join(shotDir, 'readers-window.png') });
  await ev(() => CHEMVENTUR.Stage3Game.Readers.stopCamera());
  ok(await ev(() => !CHEMVENTUR.Stage3Game.Readers.stream && !document.querySelector('.s3g-readers').classList.contains('s3g-rd-live')), 'camera stops and releases the stream');

  console.log('7. read text (stubbed text reader)');
  await ev(() => { document.querySelector('.s3g-rd-lang').value = 'pol'; document.querySelector('.s3g-rd-lang').dispatchEvent(new Event('change')); });
  await ev(() => CHEMVENTUR.Stage3Game.Readers.startCamera()); await sleep(500);
  await ev(() => CHEMVENTUR.Stage3Game.Readers.readText()); await sleep(600);
  ok(jsdelivrTried >= 1 && unpkgTried === 1, 'first library address failed, the second one was used', { jsdelivrTried, unpkgTried });
  ok((await ev(() => window.__lang)) === 'pol', 'chosen label language is passed on');
  s = await st();
  ok(s.items.some(i => i.query === 'sodium benzoate') && s.items.some(i => i.query === 'citric acid'), 'text read from the label became chips', s.items.map(i => i.label));
  ok((await ev(() => document.querySelector('.s3g-rd-text').value)).indexOf('INGREDIENTS') === 0, 'what the reader saw is shown, editable');
  await ev(() => CHEMVENTUR.Stage3Game.Readers.stopCamera());
  await ev(() => CHEMVENTUR.Stage3Game.Readers.readText());
  ok(/Turn the camera on/.test(await status()), 'Read text without a camera explains what to do');

  console.log('8. no camera available');
  await ev(() => { Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); });
  ok((await ev(() => CHEMVENTUR.Stage3Game.Readers.startCamera())) === false && /🖼|photo/.test(await status()), 'no camera API -> points to photo / typing', await status());

  console.log('9. closing');
  await page.click('.s3g-rd-head .s3g-btn:last-child');
  ok(await ev(() => document.querySelector('.s3g-readers').hidden), 'closes with ✕');
  ok(errors.length === 0, 'no page errors', errors);

  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
