/* CHEMVENTUR Stage 3 Game: extras for the molecule data window (🔎 / "What did I build?"):
   - SPECTRUM: the computed isotope pattern of the molecule's formula, drawn as a mass spectrum (bars at m/z,
     tallest = 100%). It is calculated here from the natural isotope abundances. It is NOT a measured spectrum:
     a link opens PubChem's own "Spectral Information" section (measured mass, NMR, IR and more) for that compound.
   - SIMILAR MOLECULES: PubChem's 2D similarity search (at least 90% Tanimoto) around the shown compound.
     Tap a result to open it in the same window.
     CHEMVENTUR.Stage3Game.Extras
       .parseFormula(f)        "C6H8O7" -> { C: 6, H: 8, O: 7 } or null     .isotopePattern(counts) -> { peaks, mono, avg } or null
       .similar(cid, n)        -> [{ cid, title, formula }]                  .update(view)   refresh for the data window
   Hooks: Game.boot -> attach(game) wraps Game._showIdentify. */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';

  // [mass, abundance] per isotope (natural abundance)
  const ISO = {
    H: [[1.00782503, .999885], [2.0141018, .000115]], Li: [[6.0151223, .0759], [7.0160041, .9241]], B: [[10.012937, .199], [11.0093054, .801]],
    C: [[12, .9893], [13.0033548, .0107]], N: [[14.003074, .99636], [15.0001089, .00364]], O: [[15.9949146, .99757], [16.9991317, .00038], [17.999161, .00205]],
    F: [[18.9984032, 1]], Na: [[22.9897693, 1]], Mg: [[23.9850417, .7899], [24.985837, .1], [25.982593, .1101]],
    Al: [[26.9815386, 1]], Si: [[27.9769265, .92223], [28.9764947, .04685], [29.9737702, .03092]], P: [[30.973762, 1]],
    S: [[31.9720707, .9499], [32.9714585, .0075], [33.9678668, .0425], [35.9670808, .0001]], Cl: [[34.9688527, .7576], [36.9659026, .2424]],
    K: [[38.9637069, .932581], [39.9639987, .000117], [40.961826, .067302]], Ca: [[39.9625912, .96941], [41.958618, .00647], [42.958766, .00135], [43.955482, .02086], [47.952523, .00187]],
    Fe: [[53.9396, .05845], [55.9349, .91754], [56.9354, .02119], [57.9333, .00282]], Cu: [[62.9295975, .6915], [64.9277895, .3085]],
    Zn: [[63.9291, .4917], [65.926, .2773], [66.9271, .0404], [67.9248, .1845], [69.9253, .0061]],
    Br: [[78.9183376, .5069], [80.9162897, .4931]], I: [[126.904473, 1]]
  };

  function parseFormula(f) {
    f = String(f || '').replace(/[₀-₉]/g, c => String(c.charCodeAt(0) - 0x2080)).replace(/[+\-−⁺⁻]\d*$/, '').replace(/\s+/g, '');
    if (!f || /[().·]/.test(f)) return null;                                       // salts, hydrates and brackets: not handled
    const out = {}; let i = 0;
    const re = /([A-Z][a-z]?)(\d*)/y;
    while (i < f.length) { re.lastIndex = i; const m = re.exec(f); if (!m) return null; out[m[1]] = (out[m[1]] || 0) + (m[2] ? parseInt(m[2], 10) : 1); i = re.lastIndex; }
    return Object.keys(out).length ? out : null;
  }

  const MERGE = 0.003;                                                              // peaks closer than this (Da) are one peak
  function convolve(a, b) {
    const m = new Map();
    for (const [m1, p1] of a) for (const [m2, p2] of b) {
      const p = p1 * p2; if (p < 1e-9) continue;
      const mass = m1 + m2, key = Math.round(mass / MERGE);
      const e = m.get(key);
      if (e) { const t = e[1] + p; e[0] = (e[0] * e[1] + mass * p) / t; e[1] = t; } else m.set(key, [mass, p]);
    }
    return Array.from(m.values());
  }
  function power(base, n) {                                                         // base distribution repeated n times (square and multiply)
    let result = [[0, 1]], sq = base;
    while (n > 0) { if (n & 1) result = convolve(result, sq); n >>= 1; if (n) sq = convolve(sq, sq); }
    return result;
  }

  // -> { peaks: [{ mz, rel }] one per whole mass (rel 0..100, > 0.05), mono, avg, base } or null when an element is unknown
  function isotopePattern(counts) {
    if (!counts) return null;
    let dist = [[0, 1]], atoms = 0;
    for (const el of Object.keys(counts)) {
      if (!ISO[el]) return null;
      atoms += counts[el];
      if (atoms > 600) return null;
      dist = convolve(dist, power(ISO[el], counts[el]));
    }
    const total = dist.reduce((s, d) => s + d[1], 0);
    const avg = dist.reduce((s, d) => s + d[0] * d[1], 0) / total;
    const mono = dist.reduce((best, d) => (d[1] > best[1] ? d : best), [0, 0])[0];
    // group by whole mass for the picture
    const bins = new Map();
    dist.forEach(([mass, p]) => { const k = Math.round(mass); const e = bins.get(k) || [0, 0]; e[0] += mass * p; e[1] += p; bins.set(k, e); });
    const arr = Array.from(bins.entries()).map(([k, [mp, p]]) => ({ mz: k, exact: mp / p, p: p / total })).sort((a, b) => a.mz - b.mz);
    const top = Math.max.apply(null, arr.map(x => x.p));
    const peaks = arr.map(x => ({ mz: x.mz, exact: x.exact, rel: x.p / top * 100 })).filter(x => x.rel >= 0.05);
    const base = peaks.reduce((b, x) => (x.rel > b.rel ? x : b), peaks[0]);
    const monoPeak = peaks.reduce((b, x) => (b === null || x.mz < b.mz ? x : b), null);
    return { peaks, mono: peaks.length ? Math.min.apply(null, dist.filter(d => d[1] / total > 1e-6).map(d => d[0])) : mono, avg, base: base && base.mz, first: monoPeak && monoPeak.mz };
  }

  async function getJson(path, ms) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), ms || 12000) : null;
    try {
      const f = Extras.fetch || fetch;
      const res = await f(PUG + path, { signal: ctrl ? ctrl.signal : undefined });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('PubChem answered HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('PubChem did not answer in time');
      throw e;
    } finally { if (t) clearTimeout(t); }
  }

  async function similar(cid, n) {
    cid = parseInt(cid, 10); n = n || 8;
    if (!(cid > 0)) return [];
    const j = await getJson('/compound/fastsimilarity_2d/cid/' + cid + '/cids/JSON?Threshold=90&MaxRecords=' + (n + 1));
    const ids = ((j && j.IdentifierList && j.IdentifierList.CID) || []).filter(c => c !== cid).slice(0, n);
    if (!ids.length) return [];
    const p = await getJson('/compound/cid/' + ids.join(',') + '/property/Title,MolecularFormula/JSON');
    const rows = (p && p.PropertyTable && p.PropertyTable.Properties) || [];
    const byCid = new Map(rows.map(r => [r.CID, r]));
    return ids.map(c => { const r = byCid.get(c) || {}; return { cid: c, title: r.Title || ('CID ' + c), formula: r.MolecularFormula || '' }; });
  }

  const el = (tag, props, kids) => {
    const n = document.createElement(tag);
    if (props) Object.keys(props).forEach(k => { if (k === 'text') n.textContent = props[k]; else if (k === 'className') n.className = props[k]; else n.setAttribute(k, props[k]); });
    (kids || []).forEach(c => n.appendChild(c));
    return n;
  };

  function drawSpectrum(canvas, pat) {
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, padL = 6, padR = 6, padT = 14, padB = 16;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#00140a'; ctx.fillRect(0, 0, W, H);
    const lo = pat.peaks[0].mz - 1, hi = pat.peaks[pat.peaks.length - 1].mz + 1, span = Math.max(4, hi - lo);
    const x = (mz) => padL + (mz - lo) / span * (W - padL - padR), y = (r) => H - padB - r / 100 * (H - padT - padB);
    ctx.strokeStyle = '#0a5'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, H - padB + .5); ctx.lineTo(W - padR, H - padB + .5); ctx.stroke();
    ctx.fillStyle = '#00e5ff'; ctx.font = '10px "Courier New", monospace'; ctx.textAlign = 'center';
    pat.peaks.forEach(pk => {
      ctx.strokeStyle = pk.rel > 50 ? '#00ff41' : '#33cc66'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x(pk.mz), H - padB); ctx.lineTo(x(pk.mz), y(pk.rel)); ctx.stroke();
      if (pk.rel >= 8) ctx.fillText(String(pk.mz), x(pk.mz), Math.max(10, y(pk.rel) - 3));
    });
    ctx.fillStyle = '#88ffaa'; ctx.fillText('m/z', W / 2, H - 3);
  }

  const Extras = {
    fetch: null, parseFormula, isotopePattern, similar, ISO, game: null, box: null, current: null,

    attach(game) {
      this.game = game;
      const h = game.hud; if (!h || !h.idPanel || this.box) return;
      const canvas = el('canvas', { class: 's3g-spec', width: '300', height: '110', role: 'img', 'aria-label': 'Computed mass spectrum' });
      const specInfo = el('p', { class: 's3g-small s3g-spec-info' });
      const specLink = el('a', { class: 's3g-spec-link', target: '_blank', rel: 'noopener noreferrer', text: 'Measured spectra on PubChem ↗', hidden: '' });
      const simBtn = el('button', { type: 'button', class: 's3g-btn s3g-sim-btn', text: '🔗 Find similar molecules', title: 'PubChem 2D similarity search: at least 90% alike' });
      const simList = el('div', { class: 's3g-sim-list' });
      const simNote = el('p', { class: 's3g-small s3g-sim-note' });
      this.box = el('div', { class: 's3g-extras' }, [
        el('div', { class: 's3g-extras-title', text: '📊 SPECTRUM (computed mass spectrum)' }), canvas, specInfo, specLink,
        el('div', { class: 's3g-extras-title', text: '🔗 SIMILAR MOLECULES' }), simBtn, simNote, simList]);
      this.dom = { canvas, specInfo, specLink, simBtn, simList, simNote };
      const anchor = h.idNotes;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(this.box, anchor); else h.idPanel.appendChild(this.box);
      simBtn.addEventListener('click', () => this.findSimilar());
      const orig = game._showIdentify.bind(game);
      game._showIdentify = (o) => { orig(o); try { this.update(o); } catch (e) { console.warn('extras', e); } };
    },

    update(view) {
      const d = this.dom, rec = view && view.record;
      this.current = view || null;
      d.simList.textContent = ''; d.simNote.textContent = '';
      const cid = view && view.cid;
      d.simBtn.disabled = !cid;
      d.simBtn.title = cid ? 'PubChem 2D similarity search: at least 90% alike' : 'Needs a molecule that is on PubChem';
      d.specLink.hidden = !cid;
      if (cid) d.specLink.href = 'https://pubchem.ncbi.nlm.nih.gov/compound/' + cid + '#section=Spectral-Information';
      const counts = parseFormula(view && (view.formula || (rec && rec.formula)));
      const pat = isotopePattern(counts);
      d.canvas.hidden = !pat;
      if (pat) {
        drawSpectrum(d.canvas, pat);
        d.specInfo.textContent = 'Exact mass ' + pat.mono.toFixed(4) + ' · average ' + pat.avg.toFixed(3) + ' g/mol · tallest peak m/z ' + pat.base + '. Calculated from natural isotope abundances; not a measured spectrum.';
      } else d.specInfo.textContent = view && (view.formula || view.canonical) ? 'No spectrum for this one: salts, brackets and rare elements are not calculated.' : 'Look up or build a molecule to see its spectrum.';
      this.pattern = pat;
    },

    async findSimilar() {
      const v = this.current, d = this.dom;
      if (!v || !v.cid) return [];
      d.simBtn.disabled = true; d.simNote.textContent = 'Searching PubChem…'; d.simList.textContent = '';
      try {
        const list = await similar(v.cid, 8);
        if (this.current !== v) return list;
        d.simNote.textContent = list.length ? list.length + ' similar (90% or more). Tap one to open it.' : 'Nothing that alike on PubChem.';
        list.forEach(r => {
          const b = el('button', { type: 'button', class: 's3g-choice', text: r.title + (r.formula ? ' · ' + r.formula : ''), title: 'CID ' + r.cid });
          b.addEventListener('click', () => this.game.lookupMolecule('CID ' + r.cid, {}));
          d.simList.appendChild(b);
        });
        this.similarList = list;
        return list;
      } catch (e) {
        d.simNote.textContent = '❌ ' + (e.message || e);
        return [];
      } finally { if (this.current === v) d.simBtn.disabled = !v.cid; }
    }
  };

  G.Extras = Extras;
  if (typeof console !== 'undefined') console.log('📊 Spectrum and similar molecules loaded');
})();
