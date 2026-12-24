/* CHEMVENTUR Stage 3: GUN OPTIONS window + PLAYER LEVEL.
   Right-click (or long-press on a phone) on ANY gun button opens that gun's options window. The ⚙ button in the top bar opens the
   window for the gun in your hands. Every window has:
     - PLAYER LEVEL: Easy / Normal / Hard (one choice for all guns; see LEVELS below for the exact numbers)
     - FIRE RATE for this gun (works for every gun: it speeds up or slows down the shared cooldown)
     - the settings that belong to this gun: pellets and power (guns 1, 2, ✳), amps and volts (electrogun), c2c mode, element (atom gun),
       shot speed and range (anti, gravity, time), pellets and spread (shotgun), push / pull (gravity), slow factor (time), rain on / off
   Settings are saved in localStorage (cv.s3g.gunopts.v1). The pellets / power / amps / volts settings are the game's own and stay in cv.s3g.pne.v1.
   Stage 3 has no health or energy yet, so for now the level changes how generous the guns are. Nothing else.
   Namespace: CHEMVENTUR.Stage3Game.GunOpts   (console: GunOpts.open('grav'), .setLevel('hard'), .state())  */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const STORE = 'cv.s3g.gunopts.v1';

  // draft numbers: rate = how fast guns can fire again, range = how long shots live (rack guns), speed = shot speed (rack guns)
  const LEVELS = {
    easy:   { name: 'Easy',   icon: '🙂', rate: 1.5, range: 1.3, speed: 1,    note: 'guns fire 1.5× as often, shots fly 30% longer' },
    normal: { name: 'Normal', icon: '🧪', rate: 1,   range: 1,   speed: 1,    note: 'the game as designed' },
    hard:   { name: 'Hard',   icon: '😈', rate: 0.7, range: 0.8, speed: 1.15, note: 'guns fire 30% slower, shots live 20% shorter and fly 15% faster (harder to aim)' }
  };
  const STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];           // multipliers on the sliders
  const fmt = (v) => '×' + (Math.round(v * 100) / 100);

  // what each gun can be tuned with
  const SPEC = {
    proton:   { rate: 1, pne: ['pellets', 'power'] },
    neutron:  { rate: 1, pne: ['pellets', 'power'] },
    shotgun5: { rate: 1, pne: ['pellets', 'power'] },
    electron: { rate: 1, pne: ['amps', 'volts'] },
    c2c:      { rate: 1, c2c: 1 },
    chaos:    { rate: 1 },
    atom:     { rate: 1, element: 1 },
    shotgun:  { rate: 1, speed: 1, shotgun: 1 },
    rain:     { rain: 1 },
    anti:     { rate: 1, speed: 1, range: 1 },
    grav:     { rate: 1, speed: 1, range: 1, grav: 1 },
    time:     { rate: 1, speed: 1, range: 1, time: 1 },
    net:      { rate: 1 }
  };
  const TUNE_KEYS = ['shotgun', 'anti', 'grav', 'time'];     // rack guns whose shots can be made faster / longer lived

  function el(tag, props, kids) {
    const e = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'className') e.className = v; else if (v !== undefined && v !== null) e.setAttribute(k, v); });
    (kids || []).forEach(k => k && e.appendChild(k));
    return e;
  }

  const GunOpts = {
    game: null, win: null, gun: null, level: 'normal', per: {}, defaults: null, press: null,
    LEVELS, SPEC,

    // ------------------------------------------------------------ numbers the rest of the game asks for
    rate(gun) { const p = this.per[gun] || {}; return (LEVELS[this.level] || LEVELS.normal).rate * (p.rate || 1); },
    _p(gun) { return this.per[gun] || (this.per[gun] = {}); },

    attach(game) {
      this.game = game;
      const h = game.hud;
      const R = G.GunRack;
      if (R && R.TUNE) {
        this.defaults = JSON.parse(JSON.stringify(R.TUNE));
      }
      try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (s) { if (LEVELS[s.level]) this.level = s.level; this.per = s.per || {}; if (s.rain && G.GunRack && G.GunRack.TUNE.rain) { const t = G.GunRack.TUNE.rain; if (t.whats.includes(s.rain.what)) t.what = s.rain.what; if (s.rain.drops >= 1 && s.rain.drops <= 15) t.drops = s.rain.drops; } } } catch (e) { /* first visit */ }
      this.apply();

      // right-click and long-press on every gun button
      if (h && h.gunBtns) Object.keys(h.gunBtns).forEach(id => {
        const b = h.gunBtns[id];
        b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); this.open(id, b); });
        b.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse') return;
          this.press = { id, t: setTimeout(() => { this.press.fired = true; this.open(id, b); }, 520) };
        });
        const cancel = () => { if (this.press) clearTimeout(this.press.t); };
        b.addEventListener('pointerup', cancel); b.addEventListener('pointerleave', cancel); b.addEventListener('pointercancel', cancel);
        b.addEventListener('click', (e) => { if (this.press && this.press.fired) { e.stopImmediatePropagation(); e.preventDefault(); this.press = null; } }, true);
      });
      const cog = el('button', { type: 'button', className: 's3g-btn', text: '⚙️', title: 'Gun options and player level (right-click or long-press any gun button does the same for that gun)' });
      cog.addEventListener('click', () => { if (this.win && !this.win.hidden) this.close(); else this.open(game.gun); });
      h.actionBtns.gunopts = cog;
      h.actions.insertBefore(cog, h.actionBtns.help || null);

      this.win = el('div', { className: 's3g-gunopts', hidden: '', role: 'dialog', 'aria-label': 'Gun options' });
      h.root.appendChild(this.win);
      document.addEventListener('pointerdown', (e) => { if (this.win && !this.win.hidden && !this.win.contains(e.target) && !(e.target.closest && e.target.closest('.s3g-gun, .s3g-actions'))) this.close(); }, true);
    },

    // push the saved numbers into the rack's TUNE table (shot speed, range, pellets ...)
    apply() {
      const R = G.GunRack;
      if (!R || !R.TUNE || !this.defaults) return;
      const lv = LEVELS[this.level] || LEVELS.normal;
      TUNE_KEYS.forEach(k => {
        const d = this.defaults[k], t = R.TUNE[k], p = this.per[k] || {};
        if (!d || !t) return;
        if (d.speed != null) t.speed = +(d.speed * lv.speed * (p.speed || 1)).toFixed(3);
        if (d.life != null) t.life = +(d.life * lv.range * (p.range || 1)).toFixed(3);
      });
      const sg = this.per.shotgun || {};
      if (sg.pellets) R.TUNE.shotgun.pellets = sg.pellets;
      if (sg.spread != null) R.TUNE.shotgun.spread = sg.spread;
      const gv = this.per.grav || {};
      if (gv.repel != null) R.TUNE.grav.repel = !!gv.repel;
      const tm = this.per.time || {};
      if (tm.scale) R.TUNE.time.scale = tm.scale;
    },
    save() { try { localStorage.setItem(STORE, JSON.stringify({ level: this.level, per: this.per, rain: G.GunRack && G.GunRack.TUNE.rain ? { what: G.GunRack.TUNE.rain.what, drops: G.GunRack.TUNE.rain.drops } : undefined })); } catch (e) { /* private mode */ } },
    setLevel(l) {
      if (!LEVELS[l]) return false;
      this.level = l; this.apply(); this.save();
      if (this.game) this.game._status('🎚️ Player level: ' + LEVELS[l].name + ' (' + LEVELS[l].note + ')');
      this._render(); return true;
    },
    resetGun(id) { delete this.per[id]; if (this.defaults && this.defaults[id]) Object.assign(G.GunRack.TUNE[id], this.defaults[id]); this.apply(); this.save(); this._render(); },
    resetAll() {
      this.per = {}; this.level = 'normal';
      if (this.defaults && G.GunRack) Object.keys(this.defaults).forEach(k => Object.assign(G.GunRack.TUNE[k], this.defaults[k]));
      this.apply(); this.save(); this._render();
    },
    state() { return { level: this.level, per: JSON.parse(JSON.stringify(this.per)), open: !!this.win && !this.win.hidden, gun: this.gun }; },

    // ------------------------------------------------------------ the window
    open(id, anchor) {
      if (!this.win || !SPEC[id]) return;
      this.gun = id;
      this.win.hidden = false;
      this._render();
      const b = (anchor || (this.game.hud.gunBtns && this.game.hud.gunBtns[id]) || this.game.hud.guns).getBoundingClientRect();
      // never cover the gun buttons: open below the button when there is room, otherwise above it (the gun bar is at the bottom), otherwise scroll inside
      const gap = 6, below = innerHeight - b.bottom - gap * 2, above = b.top - gap * 2;
      this.win.style.maxHeight = '';
      const h0 = this.win.getBoundingClientRect().height, w0 = this.win.getBoundingClientRect().width;
      let top, room;
      if (h0 <= below) { top = b.bottom + gap; room = below; }
      else if (h0 <= above || above >= below) { room = above; top = Math.max(gap, b.top - gap - Math.min(h0, room)); }
      else { room = below; top = b.bottom + gap; }
      this.win.style.maxHeight = Math.max(120, room) + 'px';
      this.win.style.left = Math.max(gap, Math.min(innerWidth - w0 - gap, b.left)) + 'px';
      this.win.style.top = top + 'px';
      const cog = this.game.hud.actionBtns.gunopts; if (cog) cog.classList.add('active');
    },
    close() { if (this.win) this.win.hidden = true; const cog = this.game && this.game.hud.actionBtns.gunopts; if (cog) cog.classList.remove('active'); },
    _render() {
      if (!this.win || this.win.hidden || !this.gun) return;
      const id = this.gun, g = this.game, spec = SPEC[id];
      const gunDef = (g.hud.gunBtns[id] && g.hud.gunBtns[id].title) || id;
      const w = this.win; w.textContent = '';
      const row = (label, ctl, hint) => el('div', { className: 's3g-go-row' }, [el('label', { text: label }), ctl, hint ? el('small', { text: hint }) : null]);
      const btn = (text, fn, title, cls) => { const b = el('button', { type: 'button', className: 's3g-btn s3g-go-btn ' + (cls || ''), text, title }); b.addEventListener('click', () => { fn(); this._render(); }); return b; };
      const slider = (value, onSet) => {
        let idx = STEPS.indexOf(value); if (idx < 0) idx = STEPS.reduce((a, s, i) => Math.abs(s - value) < Math.abs(STEPS[a] - value) ? i : a, 0);
        const out = el('output', { text: fmt(STEPS[idx]) });
        const r = el('input', { type: 'range', min: 0, max: STEPS.length - 1, step: 1, value: idx });
        r.addEventListener('input', () => { out.textContent = fmt(STEPS[+r.value]); onSet(STEPS[+r.value]); });
        return el('span', { className: 's3g-go-slider' }, [r, out]);
      };
      const head = el('div', { className: 's3g-go-head' }, [el('b', { text: gunDef.split(' — ')[0] }), el('span', { className: 's3g-go-sp' }), btn('✕', () => this.close(), 'Close')]);
      w.appendChild(head);
      w.appendChild(el('div', { className: 's3g-go-info', text: gunDef.indexOf(' — ') > -1 ? gunDef.split(' — ')[1] : '' }));

      // level
      const lv = el('div', { className: 's3g-go-levels' }, Object.keys(LEVELS).map(k => {
        const b = btn(LEVELS[k].icon + ' ' + LEVELS[k].name, () => this.setLevel(k), LEVELS[k].note, this.level === k ? 'active' : '');
        return b;
      }));
      w.appendChild(row('Player level', lv, LEVELS[this.level].note));

      const p = this._p(id);
      if (spec.rate) w.appendChild(row('Fire rate', slider(p.rate || 1, v => { p.rate = v; this.save(); }), 'how often this gun can fire (× faster = more shots)'));
      if (spec.speed) w.appendChild(row('Shot speed', slider(p.speed || 1, v => { p.speed = v; this.apply(); this.save(); })));
      if (spec.range) w.appendChild(row('Range (shot life)', slider(p.range || 1, v => { p.range = v; this.apply(); this.save(); })));

      // guns that keep their numbers in the pellet / electrics code
      const PNE = G.PNE;
      if (spec.pne && PNE) {
        if (spec.pne[0] === 'pellets') {
          w.appendChild(row('Pellets per shot', btn(PNE.label(id).replace(/^.*x/, '×') + '  ⟳', () => PNE.cycleMode(id), 'Next: 1 · 3 · 7 · 15 · 31'), 'beam never wider than half the ship'));
          w.appendChild(row('Power (range)', el('span', { className: 's3g-go-slider' }, [
            btn('−', () => PNE.adjustPower(id, -1, false)), el('output', { text: PNE.range(id) + ' units' }), btn('+', () => PNE.adjustPower(id, +1, false))]), 'mouse wheel or + / − keys do the same'));
        } else {
          const e = PNE.elec();
          w.appendChild(row('Amps = bolts', btn(e.A + ' A  ⟳', () => PNE.cycleMode('electron'), 'Next: 1 · 2 · 3 · 5 · 10')));
          w.appendChild(row('Volts', el('span', { className: 's3g-go-slider' }, [
            btn('−', () => PNE.adjustPower('electron', -1, false)), el('output', { text: e.voltsName }), btn('+', () => PNE.adjustPower('electron', +1, false))]), e.voltsNote + ' · ' + e.text));
        }
      }
      if (spec.c2c) w.appendChild(row('Mode', btn(G.C2C.MODES[g.c2cMode].label + '  ⟳', () => g.toggleC2CMode(), 'c2c 13 chromatic / c2c 8 major')));
      if (spec.element) {
        const sel = el('select', { className: 's3g-go-sel' }, G.Config.PALETTE.map((s, i) => { const o = el('option', { value: i, text: s }); if (i === g.elementIdx) o.selected = true; return o; }));
        sel.addEventListener('change', () => { g.elementIdx = +sel.value; g._hudNow(); });
        w.appendChild(row('Element', sel, 'the mouse wheel or Z / X changes it too'));
      }
      if (spec.shotgun) {
        const T = G.GunRack.TUNE.shotgun;
        w.appendChild(row('Pellets', el('span', { className: 's3g-go-slider' }, [btn('−', () => { p.pellets = Math.max(1, T.pellets - 1); this.apply(); this.save(); }), el('output', { text: String(T.pellets) }), btn('+', () => { p.pellets = Math.min(30, T.pellets + 1); this.apply(); this.save(); })])));
        w.appendChild(row('Spread', el('span', { className: 's3g-go-slider' }, [btn('−', () => { p.spread = Math.max(0, +(T.spread - 0.05).toFixed(2)); this.apply(); this.save(); }), el('output', { text: String(T.spread) }), btn('+', () => { p.spread = Math.min(1.2, +(T.spread + 0.05).toFixed(2)); this.apply(); this.save(); })])));
      }
      if (spec.grav) w.appendChild(row('Gravity orb', btn(G.GunRack.TUNE.grav.repel ? '↗ pushes' : '↙ pulls', () => { p.repel = !G.GunRack.TUNE.grav.repel; this.apply(); this.save(); }, 'Pull atoms in, or push them away')));
      if (spec.time) {
        const T = G.GunRack.TUNE.time, sc = [0.1, 0.25, 0.5, 0.75];
        w.appendChild(row('Time bubble speed', btn('×' + T.scale + '  ⟳', () => { p.scale = sc[(sc.indexOf(T.scale) + 1) % sc.length]; this.apply(); this.save(); }, 'How slow time runs inside a bubble'), 'smaller = slower'));
      }
      if (spec.rain) w.appendChild(row('Molecule rain', btn(g.rainOn ? '🌧️ ON' : '🌧️ off', () => g.hotkey('rain'), 'Same as the M key')));
      if (spec.rain && G.GunRack && G.GunRack.TUNE.rain && G.GunRack.TUNE.rain.whats) {
        const t = G.GunRack.TUNE.rain, names = { atoms: '⚛️ atoms', particles: '🔴⚪⚡ protons, neutrons, electrons', mix: '🌈 mix' };
        const pick = el('span', { className: 's3g-go-slider' }, t.whats.map(k => btn(names[k] || k, () => { t.what = k; this.save(); }, 'What the rain gun shoots', t.what === k ? 'active' : '')));
        w.appendChild(row('What rains', pick, 'fire with the rain gun (key 4) to rain it ahead of the ship'));
        w.appendChild(row('Drops per shot', el('span', { className: 's3g-go-slider' }, [btn('−', () => { t.drops = Math.max(1, t.drops - 1); this.save(); }), el('output', { text: String(t.drops) }), btn('+', () => { t.drops = Math.min(15, t.drops + 1); this.save(); })])));
      }

      w.appendChild(el('div', { className: 's3g-go-foot' }, [btn('Reset this gun', () => this.resetGun(id)), btn('Reset all', () => this.resetAll())]));
    }
  };
  G.GunOpts = GunOpts;
})();
