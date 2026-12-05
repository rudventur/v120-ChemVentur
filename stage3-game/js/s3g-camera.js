/* CHEMVENTUR Stage 3 Game: camera ingredient reader.
   Point the phone at a product label, press READ, and every ingredient on it becomes a molecule you can drop
   into the arena (real 3D shape from PubChem when it has one, flat RDKit layout otherwise).

     CHEMVENTUR.Stage3Game.Camera
       .parseIngredients(text)   pure: label text -> [{ name, query, e }]   (works with no camera and no network)
       .readText(canvas)         OCR: the browser's TextDetector when it exists, else Tesseract.js (lazy, from jsDelivr)
       .open() / .close() / .toggle()
       .readNow()                grab the thumbnail frame, OCR it, show the ingredients
       .useText(text)            skip the camera: type or paste label text instead
       .dropAll() / .drop(i)     put resolved molecules into the arena
       .items                    [{ name, query, status: 'wait'|'busy'|'ok'|'miss'|'err', rec, title, formula }]

   Privacy: the camera starts only when you press the 📷 button and every track is stopped when you close it.
   The picture never leaves the phone. TextDetector is fully local; Tesseract.js downloads its engine and the
   English language file from a CDN, but the picture itself is read on your device.
   Hooks: Game.boot -> attach(game). Needs G.MolInput (s3g-molinput.js) to look names up. */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});

  const MAX_ITEMS = 24;
  const TESS_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

  // The additives people actually meet on labels. E-number -> a name PubChem knows.
  const E_NUMBERS = {
    E100: 'curcumin', E101: 'riboflavin', E120: 'carminic acid', E160A: 'beta-carotene', E170: 'calcium carbonate',
    E200: 'sorbic acid', E202: 'potassium sorbate', E211: 'sodium benzoate', E220: 'sulfur dioxide', E250: 'sodium nitrite',
    E260: 'acetic acid', E270: 'lactic acid', E296: 'malic acid', E300: 'ascorbic acid', E306: 'tocopherol',
    E322: 'lecithin', E330: 'citric acid', E331: 'sodium citrate', E334: 'tartaric acid', E338: 'phosphoric acid',
    E339: 'sodium phosphate', E414: 'gum arabic', E420: 'sorbitol', E421: 'mannitol', E422: 'glycerol',
    E500: 'sodium carbonate', E501: 'potassium carbonate', E503: 'ammonium carbonate', E504: 'magnesium carbonate',
    E508: 'potassium chloride', E509: 'calcium chloride', E513: 'sulfuric acid', E524: 'sodium hydroxide',
    E551: 'silicon dioxide', E570: 'stearic acid', E621: 'monosodium glutamate', E901: 'beeswax', E943A: 'butane',
    E948: 'oxygen', E950: 'acesulfame potassium', E951: 'aspartame', E952: 'cyclamic acid', E954: 'saccharin',
    E955: 'sucralose', E960: 'steviol', E965: 'maltitol', E967: 'xylitol', E968: 'erythritol'
  };

  // Words that are not ingredients (headings, allergen lines, marketing). Lowercase, whole-phrase match.
  const NOISE = /^(ingredients?|contains?|may contain( traces of)?|allergen advice|allergy advice|for allergens|see (the )?(bold|underlined)|nutrition(al)?( information| facts)?|per 100 ?(g|ml)|energy|of which|saturates?|best before|use by|store|keep|made in|produced in|net weight|weight|www|batch|lot|and|or|with|from|added|natural|flavou?rings?|colou?rs?|preservatives?|acidity regulators?|stabili[sz]ers?|emulsifiers?|antioxidants?|sweeteners?|thickeners?|raising agents?|flavour enhancers?|and\/or|trace[s]?)$/;

  const clean = (s) => String(s || '')
    .replace(/[​-‍﻿]/g, '')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\r/g, '\n');

  // label text -> [{ name (as printed), query (what to look up), e (E-number or '') }]
  function parseIngredients(text) {
    let t = clean(text);
    const m = /ingredients?\s*[:;\-]?/i.exec(t);
    if (m) t = t.slice(m.index + m[0].length);                               // drop everything before "Ingredients:"
    t = t.replace(/\b(allergy|allergen)\s+advice\b[\s\S]*$/i, '')              // and the allergy paragraph after it
      .replace(/\b(nutrition(al)?\s+(information|facts)|typical values|per 100\s?g)[\s\S]*$/i, '')
      .replace(/(\w)-\n(\w)/g, '$1$2')                                         // OCR line-break hyphenation
      .replace(/\n+/g, ' ');
    // "Sugar (Beet Sugar), Water" -> keep the outer name, and also look at the bracket: split brackets into their own parts
    t = t.replace(/[\(\[\{]/g, ', ').replace(/[\)\]\}]/g, ', ');
    const parts = t.split(/[,;•·*|]|\s-\s|\.\s|\s{3,}/);
    const out = [], seen = new Set();
    for (let raw of parts) {
      let s = raw.replace(/\b\d+([.,]\d+)?\s*(%|(g|mg|kg|ml|l)\b)/gi, ' ').replace(/[%:"'`]/g, ' ').replace(/\s+/g, ' ').trim();
      s = s.replace(/^(and|or|with|contains|including|of which)\s+/i, '').replace(/\s+(and|or)$/i, '').trim();
      if (!s) continue;
      let e = '';
      const en = /^e\s?-?(\d{3,4}[a-i]?)\b/i.exec(s);                          // E330, e-330, E 330, E160a
      if (en) {
        e = 'E' + en[1].toUpperCase();
        const named = E_NUMBERS[e];
        s = named || s;                                                         // unknown E-number: still try the code on PubChem
      }
      const letters = (s.match(/[A-Za-z]/g) || []).length;
      if (letters < 3 || letters < s.length * 0.5) continue;                    // OCR junk: mostly digits and symbols
      if (s.length > 60 || s.split(' ').length > 6) continue;                   // a sentence, not an ingredient
      const query = s.toLowerCase();
      if (NOISE.test(query)) continue;
      if (seen.has(query)) { if (e) { const prev = out.find(o => o.query === query); if (prev && !prev.e) prev.e = e; } continue; }   // "Citric Acid (E330)": one item, keeps the code
      seen.add(query);
      out.push({ name: raw.replace(/\s+/g, ' ').trim() || s, query, e });
      if (out.length >= MAX_ITEMS) break;
    }
    return out;
  }

  // ---------- OCR ----------
  let tessPromise = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tessPromise) return tessPromise;
    tessPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESS_SRC; s.async = true;
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract.js did not start')));
      s.onerror = () => { tessPromise = null; reject(new Error('Could not download the text reader (no internet?)')); };
      document.head.appendChild(s);
    });
    return tessPromise;
  }

  async function readText(canvas) {
    if (Camera.ocrOverride) return Camera.ocrOverride(canvas);                  // tests
    if (typeof window.TextDetector === 'function') {
      try {
        const blocks = await new window.TextDetector().detect(canvas);
        if (blocks && blocks.length) {
          // top-to-bottom, then left-to-right, so a label reads in order
          return blocks.slice().sort((a, b) => (a.boundingBox.y - b.boundingBox.y) || (a.boundingBox.x - b.boundingBox.x))
            .map(b => b.rawValue).join('\n');
        }
      } catch (e) { /* fall through to Tesseract */ }
    }
    const T = await loadTesseract();
    const res = await T.recognize(canvas, 'eng');
    return (res && res.data && res.data.text) || '';
  }

  // ---------- UI ----------
  const el = (tag, props, kids) => {
    const n = document.createElement(tag);
    if (props) Object.keys(props).forEach(k => { if (k === 'text') n.textContent = props[k]; else if (k === 'className') n.className = props[k]; else n.setAttribute(k, props[k]); });
    (kids || []).forEach(c => n.appendChild(c));
    return n;
  };

  const Camera = {
    ocrOverride: null,
    game: null, dom: null, stream: null, facing: 'environment', items: [], busy: false, isOpen: false, token: 0,
    parseIngredients, readText, MAX_ITEMS, E_NUMBERS,

    attach(game) {
      this.game = game;
      const h = game.hud;
      if (!h || this.dom) return;
      const btn = el('button', { type: 'button', class: 's3g-btn s3g-camera-btn', title: 'Camera: point at a product label and turn its ingredients into molecules', text: '📷' });
      btn.addEventListener('click', () => this.toggle());
      if (h.actions) h.actions.appendChild(btn); else h.root.appendChild(btn);
      h.actionBtns = h.actionBtns || {};
      h.actionBtns.camera = btn;

      const video = el('video', { class: 's3g-cam-video', playsinline: '', muted: '', autoplay: '', 'aria-label': 'Camera view' });
      video.muted = true; video.playsInline = true;
      const status = el('div', { class: 's3g-cam-status', role: 'status', 'aria-live': 'polite', text: '' });
      const flip = el('button', { type: 'button', class: 's3g-btn', title: 'Switch front / back camera', text: '🔄' });
      const read = el('button', { type: 'button', class: 's3g-btn s3g-cam-read', title: 'Read the label now', text: '📖 READ' });
      const close = el('button', { type: 'button', class: 's3g-btn', title: 'Close and switch the camera off', text: '✕' });
      const bar = el('div', { class: 's3g-cam-bar' }, [flip, read, close]);
      const txt = el('textarea', { class: 's3g-cam-text', rows: '2', placeholder: 'No camera? Type or paste the ingredients here: water, citric acid, sodium benzoate…', 'aria-label': 'Ingredient text' });
      const go = el('button', { type: 'button', class: 's3g-btn', title: 'Use this text', text: '⏎ Use text' });
      const list = el('div', { class: 's3g-cam-list' });
      const dropAll = el('button', { type: 'button', class: 's3g-btn s3g-cam-dropall', title: 'Drop every molecule that was found into the arena', text: '⬇️ Drop all', hidden: '' });
      const root = el('div', { class: 's3g-cam', role: 'dialog', 'aria-label': 'Camera ingredient reader', hidden: '' }, [video, bar, status, txt, go, list, dropAll]);
      h.root.appendChild(root);
      this.dom = { root, video, status, flip, read, close, txt, go, list, dropAll, btn };

      flip.addEventListener('click', () => this.flip());
      read.addEventListener('click', () => this.readNow());
      close.addEventListener('click', () => this.close());
      go.addEventListener('click', () => this.useText(txt.value));
      dropAll.addEventListener('click', () => this.dropAll());
      // keys typed in the box must not fly the ship
      ['keydown', 'keyup', 'keypress'].forEach(ev => txt.addEventListener(ev, (e) => e.stopPropagation()));
    },

    toggle() { return this.isOpen ? this.close() : this.open(); },

    async open() {
      if (!this.dom) return false;
      this.isOpen = true;
      this.dom.root.hidden = false;
      this.dom.btn.classList.add('active');
      return this._startCamera();
    },

    close() {
      this.token++;
      this._stopCamera();
      this.isOpen = false;
      if (this.dom) { this.dom.root.hidden = true; this.dom.btn.classList.remove('active'); }
    },

    async flip() {
      this.facing = this.facing === 'environment' ? 'user' : 'environment';
      this._stopCamera();
      return this._startCamera();
    },

    async _startCamera() {
      const d = this.dom;
      if (this.stream) return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this._status('No camera here (needs https and a browser that allows it). You can still type or paste the label text.', 'warn');
        d.video.hidden = true; d.read.disabled = true;
        return false;
      }
      try {
        this._status('Asking for the camera…');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: this.facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (!this.isOpen) { stream.getTracks().forEach(t => t.stop()); return false; }   // closed while the prompt was open
        this.stream = stream;
        d.video.srcObject = stream;
        d.video.hidden = false; d.read.disabled = false;
        try { await d.video.play(); } catch (e) { /* autoplay rules: the picture still arrives */ }
        this._status('Point at the ingredients and press READ.');
        return true;
      } catch (e) {
        const why = e && e.name === 'NotAllowedError' ? 'Camera permission was refused.' : e && e.name === 'NotFoundError' ? 'No camera found.' : 'Camera did not start.';
        this._status(why + ' You can still type or paste the label text.', 'warn');
        d.video.hidden = true; d.read.disabled = true;
        return false;
      }
    },

    _stopCamera() {
      if (this.stream) { this.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); this.stream = null; }
      if (this.dom && this.dom.video) { try { this.dom.video.srcObject = null; } catch (e) {} }
    },

    _grab() {
      const v = this.dom.video;
      if (!v.videoWidth) return null;
      const scale = Math.min(1, 1600 / v.videoWidth);                            // big enough to read small print, small enough to be quick
      const c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
      const ctx = c.getContext('2d');
      ctx.drawImage(v, 0, 0, c.width, c.height);
      return c;
    },

    async readNow() {
      if (this.busy) return null;
      const canvas = this._grab();
      if (!canvas) { this._status('The camera has no picture yet. Wait a second and try again.', 'warn'); return null; }
      this.busy = true; this.dom.read.disabled = true;
      const token = ++this.token;
      try {
        this._status('📖 Reading the label…' + (typeof window.TextDetector === 'function' ? '' : ' (first time downloads the text reader)'));
        const text = await readText(canvas);
        if (token !== this.token) return null;
        this.dom.txt.value = text.trim();
        return await this.useText(text, token);
      } catch (e) {
        this._status('❌ ' + (e.message || e) + '. You can type or paste the text instead.', 'error');
        return null;
      } finally {
        this.busy = false; if (this.stream) this.dom.read.disabled = false;
      }
    },

    // text -> chips -> look each one up (one at a time: MolInput already keeps PubChem to about 4 requests a second)
    async useText(text, token) {
      token = token || ++this.token;
      const found = parseIngredients(text);
      this.items = found.map(f => ({ name: f.name, query: f.query, e: f.e, status: 'wait', rec: null, title: '', formula: '' }));
      this._render();
      if (!found.length) { this._status('No ingredients found in that text. Try again closer, with the label flat and well lit.', 'warn'); return []; }
      this._status('Found ' + found.length + ' ingredient' + (found.length === 1 ? '' : 's') + '. Looking them up…');
      const MI = G.MolInput;
      if (!MI) { this._status('Molecule lookup is not loaded.', 'error'); return this.items; }
      for (let i = 0; i < this.items.length; i++) {
        if (token !== this.token) return this.items;                            // closed or a newer read started
        const it = this.items[i];
        it.status = 'busy'; this._render();
        try {
          const rec = await MI.resolve('name:' + it.query);
          if (token !== this.token) return this.items;
          if (rec && rec.atoms && rec.atoms.length) {
            it.rec = rec; it.status = 'ok'; it.title = rec.name || it.name; it.formula = rec.formula || '';
          } else { it.status = 'miss'; }
        } catch (e) {
          it.status = /no internet|offline|network|reach/i.test(String(e && e.message)) ? 'err' : 'miss';
          it.error = e && e.message;
        }
        this._render();
      }
      const ok = this.items.filter(x => x.status === 'ok').length;
      this._status(ok ? '✅ ' + ok + ' of ' + this.items.length + ' are molecules. Tap one to drop it, or Drop all.' : 'None of those were found on PubChem (mixtures like "flavouring" have no single molecule).', ok ? 'ok' : 'warn');
      if (G.World && G.World.emit) G.World.emit('ingredientsRead', { items: this.items.map(x => ({ name: x.name, status: x.status, cid: x.rec && x.rec.cid })) });
      return this.items;
    },

    // Put molecule i into a ring in front of the ship so several never overlap
    drop(i, slot, total) {
      const it = this.items[i], game = this.game, W = G.World, V = G.V;
      if (!it || !it.rec || !game || !W) return null;
      const shape = G.MolInput.toSpawn(it.rec);
      if (!shape) return null;
      const nose = game._nose(), f = game._forward();
      const q = game.ship.quaternion;
      const right = f.clone().set(1, 0, 0).applyQuaternion(q), up = f.clone().set(0, 1, 0).applyQuaternion(q);
      const n = Math.max(1, total || 1), k = slot || 0;
      const ang = n === 1 ? 0 : (k / n) * Math.PI * 2, ring = n === 1 ? 0 : 6 + n * 0.5;
      const at = {
        x: nose.x + f.x * 16 + (right.x * Math.cos(ang) + up.x * Math.sin(ang)) * ring,
        y: nose.y + f.y * 16 + (right.y * Math.cos(ang) + up.y * Math.sin(ang)) * ring,
        z: nose.z + f.z * 16 + (right.z * Math.cos(ang) + up.z * Math.sin(ang)) * ring
      };
      const mol = W.spawnMolecule(shape, at, 'pubchem', { x: 0, y: 0, z: 0 }, true);
      if (mol) {
        mol.atoms.forEach(a => { a.flash = { color: '#00ffff', t: 1 }; });
        it.dropped = (it.dropped || 0) + 1;
        if (game._status) game._status('⬇️ Dropped ' + it.title + (it.formula ? ' (' + it.formula + ')' : '') + ' · ' + mol.atoms.length + ' atoms' + (it.rec.coords3D ? ', real 3D shape' : ', flat 2D layout'), 'ok');
      } else if (game._status) game._status('⚠️ No room in the arena for ' + shape.atoms.length + ' more atoms', 'warn');
      this._render();
      return mol;
    },

    dropAll() {
      const idx = this.items.map((x, i) => (x.status === 'ok' ? i : -1)).filter(i => i >= 0);
      let dropped = 0;
      idx.forEach((i, k) => { if (this.drop(i, k, idx.length)) dropped++; });
      if (this.game && this.game._status && idx.length) this.game._status('⬇️ Dropped ' + dropped + ' of ' + idx.length + ' ingredient molecules', dropped === idx.length ? 'ok' : 'warn');
      return dropped;
    },

    _render() {
      const d = this.dom; if (!d) return;
      d.list.textContent = '';
      const mark = { wait: '·', busy: '⏳', ok: '🧪', miss: '✖', err: '📡' };
      this.items.forEach((it, i) => {
        const b = el('button', { type: 'button', class: 's3g-btn s3g-cam-chip s3g-cam-' + it.status, title: it.status === 'ok' ? 'Drop ' + it.title + ' into the arena' : it.status === 'miss' ? 'Not a single molecule on PubChem' : it.status === 'err' ? 'PubChem could not be reached' : 'Looking up…' });
        b.textContent = mark[it.status] + ' ' + (it.title || it.name) + (it.formula ? ' · ' + it.formula : '') + (it.e ? ' (' + it.e + ')' : '') + (it.dropped ? ' ×' + it.dropped : '');
        b.disabled = it.status !== 'ok';
        b.addEventListener('click', () => this.drop(i, 0, 1));
        const row = el('div', { class: 's3g-cam-row' }, [b]);
        if (it.status === 'ok') {
          const info = el('button', { type: 'button', class: 's3g-btn s3g-cam-info', title: 'Full data window: formula, 2D drawing, spectrum, similar molecules', 'aria-label': 'Full info for ' + (it.title || it.name), text: 'ⓘ' });
          info.addEventListener('click', () => { if (this.game && this.game.lookupMolecule) this.game.lookupMolecule(it.rec && it.rec.cid ? 'CID ' + it.rec.cid : 'name:' + it.query, {}); });
          row.appendChild(info);
        }
        d.list.appendChild(row);
      });
      d.dropAll.hidden = !this.items.some(x => x.status === 'ok');
    },

    _status(msg, kind) {
      if (!this.dom) return;
      this.dom.status.textContent = msg;
      this.dom.status.className = 's3g-cam-status' + (kind ? ' s3g-cam-' + kind : '');
    }
  };

  G.Camera = Camera;
  if (typeof console !== 'undefined') console.log('📷 Camera ingredient reader loaded (button 📷)');
})();
