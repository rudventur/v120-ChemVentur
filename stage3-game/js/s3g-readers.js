/* CHEMVENTUR Stage 3: READERS. Point the phone at a product in the shop and its molecules appear in the game.

   📷 button (top right) opens a small camera window. Three readers work together:
     1) CODES  : QR codes and barcodes, scanned all the time while the camera is on.
                 - a product barcode (EAN / UPC) is looked up in Open Food Facts (a free, open product database) -> its ingredient list
                 - a QR code with a web address shows the address and an "Open link" button (never opened by itself)
                 - a QR code with text reads as an ingredient list, or as a molecule (SMILES, CAS, InChI, name, formula …)
     2) TEXT   : "📝 Read text" takes one picture of the label and reads the letters (OCR = optical character recognition, Tesseract.js)
     3) PASTE  : type or paste ingredient text, or load a photo from the phone's gallery (works without any camera)
   Every ingredient becomes a chip: tap it to look it up in the data window, ➕ to drop it into the arena as a real 3D molecule
   (PubChem conformer; flat 2D layout when PubChem has no 3D record). "Spawn all" drops the whole list in a row.

   Privacy: camera pictures never leave the device. Only a barcode number goes to Open Food Facts and only ingredient names go to PubChem.
   Libraries are loaded only when needed: BarcodeDetector is built into Chrome on Android; elsewhere ZXing (QR + barcodes) is loaded on first use;
   Tesseract.js is loaded on the first "Read text". Parsing the ingredient text is in js/s3g-ingredients.js.
   Namespace: CHEMVENTUR.Stage3Game.Readers   (console: Readers.open(), .feedText("water, sugar, E330"), .feedCode("5000112637922"))  */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});

  const LIBS = {
    zxing: ['https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js', 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js'],
    tesseract: ['https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', 'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js']
  };
  const OFF = 'https://world.openfoodfacts.org/api/v2/product/';
  const OFF_FIELDS = 'code,product_name,brands,ingredients_text,ingredients_text_en,lang';
  const STORE = 'cv.s3g.readers.v1';
  const DAY = 864e5;
  const LANGS = [['eng', 'English'], ['pol', 'Polski'], ['deu', 'Deutsch'], ['fra', 'Français'], ['spa', 'Español'], ['ita', 'Italiano']];
  const FORMATS = ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'data_matrix', 'aztec', 'pdf417'];

  function el(tag, props, kids) {
    const e = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'className') e.className = v; else if (v !== undefined && v !== null) e.setAttribute(k, v); });
    (kids || []).forEach(k => k && e.appendChild(k));
    return e;
  }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const loaded = {};
  function loadLib(name) {
    if (loaded[name]) return loaded[name];
    const urls = LIBS[name].slice();
    const tryNext = () => new Promise((res, rej) => {
      const url = urls.shift();
      if (!url) return rej(new Error(name + ' could not be downloaded (offline or blocked)'));
      const s = document.createElement('script');
      s.src = url; s.async = true;
      s.onload = () => res();
      s.onerror = () => { s.remove(); tryNext().then(res, rej); };
      document.head.appendChild(s);
    });
    loaded[name] = tryNext().catch(e => { delete loaded[name]; throw e; });
    return loaded[name];
  }
  function store(get) { try { const o = JSON.parse(localStorage.getItem(STORE) || '{}'); return get ? get(o) : o; } catch (e) { return get ? get({}) : {}; } }
  function save(fn) { try { const o = store(); fn(o); localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* private mode: fine */ } }

  // EAN-8 / UPC-A / EAN-13 / GTIN-14 check digit: stops half-read bars from reaching the database
  function eanOk(code) {
    if (!/^\d+$/.test(code) || [8, 12, 13, 14].indexOf(code.length) === -1) return false;
    const d = code.split('').map(Number), check = d.pop();
    let sum = 0;
    d.reverse().forEach((n, i) => { sum += n * (i % 2 === 0 ? 3 : 1); });
    return (10 - (sum % 10)) % 10 === check;
  }

  const Readers = {
    game: null, panel: null, video: null, stream: null, facing: 'environment', scanTimer: null, busy: false,
    items: [], token: 0, lastSeen: {}, detector: undefined, zxingReader: null, worker: null, workerLang: null, srcCanvas: null, big: false,

    // ---------------------------------------------------------------- build
    attach(game) {
      this.game = game;
      const h = game.hud;
      if (!h || !h.actions) return;
      const lang = store(o => o.lang) || 'eng';
      this.panel = el('div', { className: 's3g-readers', hidden: '', role: 'dialog', 'aria-label': 'Readers: camera for QR codes, barcodes and ingredient text' });
      this.video = el('video', { className: 's3g-rd-video', playsinline: '', muted: '', autoplay: '' });
      this.video.muted = true;
      this.statusEl = el('div', { className: 's3g-rd-status', role: 'status', 'aria-live': 'polite', text: 'Point the camera at a barcode, a QR code or the ingredient list.' });
      this.chipsEl = el('div', { className: 's3g-rd-chips' });
      this.textBox = el('textarea', { className: 's3g-rd-text', rows: 3, spellcheck: 'false', placeholder: 'Ingredients: water, sugar, citric acid (E330) …' });
      this.textBox.addEventListener('keydown', (e) => e.stopPropagation());
      this.textBox.addEventListener('keyup', (e) => e.stopPropagation());
      this.langSel = el('select', { className: 's3g-rd-lang', title: 'Language of the label (for reading text)' }, LANGS.map(([v, n]) => { const o = el('option', { value: v, text: n }); if (v === lang) o.selected = true; return o; }));
      this.langSel.addEventListener('change', () => save(o => { o.lang = this.langSel.value; }));
      this.fileIn = el('input', { type: 'file', accept: 'image/*', hidden: '' });
      this.fileIn.addEventListener('change', () => { const f = this.fileIn.files && this.fileIn.files[0]; if (f) this.readFile(f); this.fileIn.value = ''; });

      const btn = (text, fn, title, cls) => { const b = el('button', { type: 'button', className: 's3g-btn s3g-rd-btn ' + (cls || ''), text, title }); b.addEventListener('click', fn); return b; };
      this.camBtn = btn('📷 Camera on', () => this.toggleCamera(), 'Start or stop the camera');
      this.flipBtn = btn('🔄', () => this.flip(), 'Front / back camera');
      this.sizeBtn = btn('⤢', () => this.setBig(!this.big), 'Bigger / smaller picture');
      const closeBtn = btn('✕', () => this.close(), 'Close');
      const head = el('div', { className: 's3g-rd-head' }, [el('b', { text: '📷 READERS' }), el('span', { className: 's3g-rd-sp' }), this.sizeBtn, this.flipBtn, closeBtn]);
      const view = el('div', { className: 's3g-rd-view' }, [this.video, el('div', { className: 's3g-rd-guide' })]);
      const row = el('div', { className: 's3g-rd-row' }, [
        this.camBtn,
        btn('📝 Read text', () => this.readText(), 'Take one picture of the label and read the letters (ingredient list)'),
        btn('🖼', () => this.fileIn.click(), 'Use a photo from the gallery (QR, barcode or label)'),
        this.langSel
      ]);
      const details = el('details', { className: 's3g-rd-det' }, [
        el('summary', { text: '⌨ Type or paste ingredients (also shows what the camera read)' }),
        this.textBox,
        btn('Parse the text', () => this.feedText(this.textBox.value), 'Turn the text into molecule chips')
      ]);
      this.spawnAll = btn('⬇ Spawn all', () => this.dropAll(), 'Drop every found molecule into the arena', 's3g-rd-spawnall');
      const foot = el('div', { className: 's3g-rd-row' }, [this.spawnAll, btn('Clear', () => this.clear(), 'Remove the list')]);
      const note = el('div', { className: 's3g-rd-note', text: 'Camera pictures stay on this device. A barcode number goes to Open Food Facts, ingredient names go to PubChem.' });
      this.panel.append(head, view, row, this.statusEl, details, this.chipsEl, foot, note, this.fileIn);
      h.root.appendChild(this.panel);

      const open = el('button', { type: 'button', className: 's3g-btn', text: '📷', title: 'Readers: scan a QR code, a barcode or the ingredient list of a product and spawn its molecules' });
      open.addEventListener('click', () => this.toggle());
      h.actionBtns.readers = open;
      h.actions.insertBefore(open, h.actionBtns.help || null);
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.stopCamera(); });
      this._renderChips();
    },

    // ---------------------------------------------------------------- open / close / camera
    open() { if (this.panel) { this.panel.hidden = false; if (this.game && this.game.hud) this.game.hud.actionBtns.readers.classList.add('active'); } },
    close() { if (!this.panel) return; this.panel.hidden = true; this.stopCamera(); if (this.game && this.game.hud) this.game.hud.actionBtns.readers.classList.remove('active'); },
    toggle() { if (this.panel && this.panel.hidden) this.open(); else this.close(); },
    setBig(b) { this.big = !!b; if (this.panel) this.panel.classList.toggle('s3g-rd-big', this.big); },
    _say(msg, kind) { if (this.statusEl) { this.statusEl.textContent = msg; this.statusEl.dataset.kind = kind || ''; } },

    async toggleCamera() { if (this.stream) this.stopCamera(); else await this.startCamera(); },
    async startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this._say('⚠️ This browser has no camera access here (it needs https). Use 🖼 for a photo, or type the ingredients below.', 'warn'); return false;
      }
      this.stopCamera();
      try {
        this._say('📷 Asking for the camera…');
        this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: this.facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        this.video.srcObject = this.stream;
        await this.video.play().catch(() => {});
        this.camBtn.textContent = '⏹ Camera off';
        this.panel.classList.add('s3g-rd-live');
        this._say('📷 Looking for a QR code or barcode… (📝 Read text for the ingredient list)');
        this._startScan();
        return true;
      } catch (e) {
        this.stream = null;
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        this._say(denied ? '🚫 Camera permission was refused. Allow it in the browser, or use 🖼 / the text box.' : '⚠️ Camera problem: ' + (e && e.message || e), 'warn');
        return false;
      }
    },
    stopCamera() {
      clearInterval(this.scanTimer); this.scanTimer = null;
      if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
      if (this.video) this.video.srcObject = null;
      if (this.camBtn) this.camBtn.textContent = '📷 Camera on';
      if (this.panel) this.panel.classList.remove('s3g-rd-live');
    },
    async flip() { this.facing = this.facing === 'environment' ? 'user' : 'environment'; if (this.stream) await this.startCamera(); },

    // ---------------------------------------------------------------- reader 1: QR codes and barcodes
    _startScan() {
      clearInterval(this.scanTimer);
      this.scanTimer = setInterval(async () => {
        if (this.busy || !this.video || this.video.readyState < 2 || !this.video.videoWidth) return;
        this.busy = true;
        try {
          const hit = await this.decode(this.video);
          if (hit) {
            const now = Date.now();
            if (!this.lastSeen[hit.value] || now - this.lastSeen[hit.value] > 8000) { this.lastSeen[hit.value] = now; await this.handleCode(hit.value, hit.format); }
          }
        } catch (e) { /* no code in this frame */ }
        this.busy = false;
      }, 350);
    },

    async _native() {
      if (this.detector !== undefined) return this.detector;
      this.detector = null;
      try {
        if ('BarcodeDetector' in window) {
          const sup = await window.BarcodeDetector.getSupportedFormats();
          const want = FORMATS.filter(f => sup.indexOf(f) !== -1);
          if (want.length) this.detector = new window.BarcodeDetector({ formats: want });
        }
      } catch (e) { this.detector = null; }
      return this.detector;
    },

    // one picture (video element, canvas or image) -> { value, format } or null
    async decode(source) {
      const nat = await this._native();
      if (nat) {
        try { const r = await nat.detect(source); return r && r.length ? { value: String(r[0].rawValue), format: r[0].format } : null; }
        catch (e) { /* the built-in reader failed on this picture: try ZXing */ }
      }
      return this._zx(source);
    },
    async _zx(source) {
      if (!window.ZXing) { try { await loadLib('zxing'); } catch (e) { this._say('⚠️ ' + e.message + '. Use the text box, or "Read text".', 'warn'); return null; } }
      const Z = window.ZXing;
      if (!this.zxingReader) {
        const hints = new Map();
        hints.set(Z.DecodeHintType.TRY_HARDER, true);
        this.zxingReader = new Z.MultiFormatReader();
        this.zxingReader.setHints(hints);
      }
      const c = this._canvasOf(source, 1280);
      try {
        const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)));
        const r = this.zxingReader.decode(bmp);
        return { value: r.getText(), format: String(Z.BarcodeFormat[r.getBarcodeFormat()] || 'code').toLowerCase() };
      } catch (e) { return null; }
    },
    _canvasOf(src, maxW) {
      const w0 = src.videoWidth || src.naturalWidth || src.width, h0 = src.videoHeight || src.naturalHeight || src.height;
      const k = Math.min(1, maxW / w0), c = this.srcCanvas = this.srcCanvas || document.createElement('canvas');
      c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
      c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
      return c;
    },

    // a decoded value from any code: decide what it is
    async handleCode(value, format) {
      value = String(value || '').trim();
      if (!value) return;
      const P = G.Ingredients;
      try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {}
      if (eanOk(value)) { this._say('🏷️ ' + String(format || 'barcode').toUpperCase() + ' ' + value + ': looking up the product…'); return this.lookupProduct(value); }
      if (/^https?:\/\//i.test(value)) {
        let host = value; try { host = new URL(value).host; } catch (e) {}
        this._say('🔗 QR code with a web address: ' + host);
        this.items = [{ label: host, link: value, skip: true, why: 'a web address', state: 'link' }];
        this._renderChips(); return;
      }
      if (/^\d{6,}$/.test(value) && !eanOk(value)) { this._say('⚠️ Read "' + value + '" but it is not a valid barcode number (check digit). Hold steady and try again.', 'warn'); return; }
      if (P && P.looksLikeList(value)) return this.feedText(value, '📱 ' + String(format || 'code') + ' text');
      // anything else: treat it as a molecule (SMILES, CAS, InChI, name, formula …)
      this._say('🧪 Code text read as a molecule: ' + value.slice(0, 40));
      this.show([{ label: value.slice(0, 40), query: value, e: null, skip: false }], 'code');
    },

    async lookupProduct(code) {
      const cached = store(o => (o.products || {})[code]);
      if (cached && Date.now() - cached.t < 30 * DAY) return this._product(code, cached.p, true);
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
      try {
        const r = await fetch(OFF + encodeURIComponent(code) + '.json?fields=' + OFF_FIELDS, { signal: ctl.signal, headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const p = j && j.status === 1 && j.product ? { name: j.product.product_name || '', brand: j.product.brands || '', ing: j.product.ingredients_text_en || j.product.ingredients_text || '' } : null;
        if (p) save(o => { o.products = o.products || {}; o.products[code] = { t: Date.now(), p }; });
        return this._product(code, p, false);
      } catch (e) {
        this._say('⚠️ Could not reach Open Food Facts (' + (e.name === 'AbortError' ? 'timeout' : e.message) + '). Try 📝 Read text, or type the ingredients.', 'warn');
      } finally { clearTimeout(timer); }
    },
    _product(code, p, fromCache) {
      if (!p) { this._say('🤷 ' + code + ' is not in Open Food Facts yet. Point at the ingredient list and press 📝 Read text.', 'warn'); return; }
      const title = [p.brand, p.name].filter(Boolean).join(' · ') || code;
      if (!p.ing) { this._say('🏷️ ' + title + ': found, but no ingredient list is stored. Press 📝 Read text on the label.', 'warn'); return; }
      this.textBox.value = p.ing;
      this.feedText(p.ing, '🏷️ ' + title + (fromCache ? ' (saved)' : ''));
    },

    // ---------------------------------------------------------------- reader 2: text on the label (OCR)
    _prep(src) {
      // crop the middle, scale to a good size for OCR, grey + stretch the contrast
      const w0 = src.videoWidth || src.naturalWidth || src.width, h0 = src.videoHeight || src.naturalHeight || src.height;
      const cw = Math.round(w0 * 0.94), ch = Math.round(h0 * 0.94), sx = Math.round((w0 - cw) / 2), sy = Math.round((h0 - ch) / 2);
      const k = Math.max(0.5, Math.min(2, 1800 / cw));
      const c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(src, sx, sy, cw, ch, 0, 0, c.width, c.height);
      const im = x.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256);
      for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; d[i] = d[i + 1] = d[i + 2] = g; hist[g]++; }
      const total = c.width * c.height; let lo = 0, hi = 255, acc = 0;
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
      acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
      const span = Math.max(40, hi - lo);
      for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255 / span) | 0)); d[i] = d[i + 1] = d[i + 2] = v; }
      x.putImageData(im, 0, 0);
      return c;
    },
    async readText(source) {
      source = source || (this.stream && this.video.videoWidth ? this.video : null);
      if (!source) { this._say('📝 Turn the camera on first (or pick a photo with 🖼).', 'warn'); return; }
      if (this.busyOcr) return;
      this.busyOcr = true;
      try {
        const canvas = this._prep(source);
        this._say('📝 Loading the text reader (first time only)…');
        await loadLib('tesseract');
        const lang = this.langSel.value || 'eng';
        if (!this.worker || this.workerLang !== lang) {
          if (this.worker) { try { await this.worker.terminate(); } catch (e) {} }
          this.worker = await window.Tesseract.createWorker(lang, 1, { logger: (m) => { if (m && m.status) this._say('📝 ' + m.status + (m.progress ? ' ' + Math.round(m.progress * 100) + '%' : '')); } });
          this.workerLang = lang;
        }
        const out = await this.worker.recognize(canvas);
        const text = (out && out.data && out.data.text) || '';
        this.textBox.value = text.trim();
        this.panel.querySelector('details').open = true;
        if (!text.trim()) { this._say('📝 Nothing readable. Come closer, add light, hold steady, fill the picture with the list.', 'warn'); return; }
        this.feedText(text, '📝 label text');
      } catch (e) {
        this._say('⚠️ ' + (e && e.message || e) + '. You can still type the ingredients below.', 'warn');
      } finally { this.busyOcr = false; }
    },

    // ---------------------------------------------------------------- reader 3: pasted / typed text, and gallery photos
    feedText(text, from) {
      const P = G.Ingredients;
      if (!P) { this._say('⚠️ The ingredient parser is missing (js/s3g-ingredients.js).', 'warn'); return []; }
      const list = P.parse(text || '');
      if (!list.length) { this._say('🤷 No ingredient names found in that text. Edit it below and press "Parse the text".', 'warn'); this.items = []; this._renderChips(); return []; }
      this.show(list, from || 'text');
      return list;
    },
    feedCode(value, format) { return this.handleCode(value, format || 'code'); },
    async readFile(file) {
      try {
        this._say('🖼 Reading the photo…');
        const bmp = await createImageBitmap(file);
        const hit = await this.decode(bmp);
        if (hit) { await this.handleCode(hit.value, hit.format); return; }
        await this.readText(bmp);
      } catch (e) { this._say('⚠️ Could not read that photo: ' + (e && e.message || e), 'warn'); }
    },

    // ---------------------------------------------------------------- the chips
    show(list, from) {
      this.title = from || '';
      this.items = list.slice(0, 40).map(it => Object.assign({ state: it.skip ? 'skip' : 'idle', rec: null }, it));
      const n = this.items.filter(i => !i.skip).length;
      this._say('✅ ' + (from ? from + ': ' : '') + this.items.length + ' items, ' + n + ' can be molecules. Checking PubChem…', 'ok');
      this._renderChips();
      this._resolveAll();
    },
    clear() { this.token++; this.items = []; this._renderChips(); this._say('Cleared.'); },
    async _resolveAll() {
      const my = ++this.token;
      for (const it of this.items) {
        if (my !== this.token) return;
        if (it.skip || it.rec || it.state === 'link') continue;
        await this.resolveItem(it);
        if (my === this.token) this._renderChips();
      }
      if (my === this.token) {
        const ok = this.items.filter(i => i.rec).length;
        this._say('🧪 ' + (this.title ? this.title + ': ' : '') + ok + ' of ' + this.items.filter(i => !i.skip).length + ' found in PubChem. Tap a chip for its data, ➕ to spawn it, or ⬇ Spawn all.', 'ok');
      }
    },
    async resolveItem(it) {
      if (it.rec) return it.rec;
      it.state = 'wait';
      try {
        const rec = await G.MolInput.resolve(it.query, { kind: it.kind || 'name', synonyms: true });
        if (rec && rec.atoms && rec.atoms.length) { it.rec = rec; it.state = rec.coords3D ? '3d' : '2d'; return rec; }
        it.state = 'none'; it.why = 'not found in PubChem';
      } catch (e) { it.state = 'none'; it.why = (e && e.message) || 'lookup failed'; }
      return null;
    },
    _renderChips() {
      if (!this.chipsEl) return;
      this.chipsEl.textContent = '';
      const ICON = { idle: '⏳', wait: '⏳', '3d': '🧊', '2d': '▱', none: '❌', skip: '⚪', link: '🔗' };
      this.items.forEach((it, i) => {
        const main = el('button', { type: 'button', className: 's3g-rd-chip s3g-rd-' + it.state, text: (ICON[it.state] || '') + ' ' + it.label, title: it.why ? it.label + ': ' + it.why : (it.rec ? (it.rec.name || it.query) + (it.rec.formula ? ' (' + it.rec.formula + ')' : '') + (it.state === '3d' ? ' · real 3D' : ' · flat 2D') : it.query || '') });
        main.addEventListener('click', () => {
          if (it.link) { this._openLink(it.link); return; }
          if (it.skip || !this.game) return;
          if (this.game.lookupMolecule) { this.game.openLookup && this.game.openLookup(); this.game.lookupMolecule(it.query); }
        });
        const wrap = el('span', { className: 's3g-rd-chipwrap' }, [main]);
        if (!it.skip && it.state !== 'link') {
          const add = el('button', { type: 'button', className: 's3g-rd-add', text: '➕', title: 'Drop ' + it.label + ' into the arena', 'aria-label': 'Spawn ' + it.label });
          add.disabled = it.state === 'none';
          add.addEventListener('click', () => this.dropOne(it, i, 1));
          wrap.appendChild(add);
        }
        this.chipsEl.appendChild(wrap);
      });
      if (this.spawnAll) this.spawnAll.disabled = !this.items.some(i => !i.skip && i.state !== 'none' && i.state !== 'link');
    },
    _openLink(url) { try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (e) {} },

    // ---------------------------------------------------------------- into the game
    _spot(i, n) {
      const g = this.game, nose = g._nose(), f = g._forward();
      let rx = f.z, rz = -f.x;                                   // sideways = forward x up
      const len = Math.hypot(rx, rz) || 1; rx /= len; rz /= len;
      const side = (i - (n - 1) / 2) * 11, ahead = 16;
      return { x: nose.x + f.x * ahead + rx * side, y: nose.y + f.y * ahead, z: nose.z + f.z * ahead + rz * side };
    },
    async dropOne(it, i, n) {
      const g = this.game, W = G.World;
      if (!g || !W) return null;
      if (!g.started) { this._say('▶ Press START first, then drop molecules into the arena.', 'warn'); return null; }
      const rec = await this.resolveItem(it);
      this._renderChips();
      if (!rec) { this._say('❌ ' + it.label + ': ' + (it.why || 'no structure found'), 'warn'); return null; }
      const shape = G.MolInput.toSpawn(rec);
      const mol = shape && W.spawnMolecule(shape, this._spot(i, n), 'pubchem', { x: 0, y: 0, z: 0 }, true);
      if (!mol) { this._say('⚠️ No room in the arena for ' + it.label + ' (' + (shape ? shape.atoms.length : 0) + ' atoms). Blast or collect some atoms first.', 'warn'); return null; }
      mol.atoms.forEach(a => { a.flash = { color: '#00ffff', t: 1 }; });
      this._say('⬇️ ' + (rec.name || it.label) + (rec.formula ? ' (' + rec.formula + ')' : '') + ': ' + mol.atoms.length + ' atoms, ' + (rec.coords3D ? 'real 3D shape' : 'flat 2D layout'), 'ok');
      return mol;
    },
    async dropAll() {
      if (this.game && !this.game.started) { this._say('▶ Press START first, then drop molecules into the arena.', 'warn'); return 0; }
      const list = this.items.filter(i => !i.skip && i.state !== 'link' && i.state !== 'none');
      let made = 0;
      for (let k = 0; k < list.length; k++) { if (await this.dropOne(list[k], k, list.length)) made++; await sleep(120); }
      if (list.length) this._say('⬇️ Dropped ' + made + ' of ' + list.length + ' molecules into the arena.', made ? 'ok' : 'warn');
      return made;
    },

    debugState() {
      return { open: !!this.panel && !this.panel.hidden, camera: !!this.stream, items: this.items.map(i => ({ label: i.label, query: i.query || null, state: i.state, skip: !!i.skip })), native: this.detector === undefined ? 'unknown' : !!this.detector };
    },
    eanOk
  };
  G.Readers = Readers;
})();
