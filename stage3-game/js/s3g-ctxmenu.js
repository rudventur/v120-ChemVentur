/* CHEMVENTUR Stage 3 Game: long-press = right-click, for every button (so phones get the right-click options).
   Right-click, long-press (about 0.5 s) or Shift+F10 on a HUD button opens a small card next to it:
   - gun buttons: the gun's own settings as − / + steppers (speed, range, cooldown, pellets, spread, radius, strength,
     time scale…), the gun's pellets / power cycles for guns 1, 2, 3 and MIX, and a RESET. Choices are remembered.
   - every other button: its full tooltip text, because phones have no hover.
   The tap that ends a long-press does not press the button.

     CHEMVENTUR.Stage3Game.Ctx
       .open(button, id?)   open the card for a button (id = gun id)    .close()
       .optionsFor(id)      [{ key, label, value, step, min, max, fmt }] for a gun
       .set(id, key, value) change + remember a gun setting             .reset(id)
   Hooks: Game.boot -> attach(game). Settings live in G.GunRack.TUNE (s3g-guns.js), the cycles in G.PNE (s3g-pne.js). */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});

  const STORE = 'cv.s3g.gunopts.v1';
  const HOLD_MS = 500, MOVE_PX = 10;

  // how each numeric gun setting is shown and stepped
  const META = {
    speed: { label: 'Speed', step: 2, min: 2, max: 80 },
    life: { label: 'Range (seconds alive)', step: 0.2, min: 0.2, max: 12, dp: 1 },
    cooldown: { label: 'Cooldown (s)', step: 0.02, min: 0.02, max: 2, dp: 2 },
    energy: { label: 'Energy', step: 0.05, min: 0.05, max: 3, dp: 2 },
    spiral: { label: 'Spiral', step: 0.1, min: 0, max: 3, dp: 1 },
    pellets: { label: 'Pellets per shot', step: 1, min: 1, max: 24 },
    spread: { label: 'Spread', step: 0.05, min: 0, max: 1.5, dp: 2 },
    radius: { label: 'Radius', step: 1, min: 1, max: 30 },
    strength: { label: 'Strength', step: 2, min: 1, max: 80 },
    scale: { label: 'Time scale', step: 0.05, min: 0.05, max: 1, dp: 2 },
    interval: { label: 'Seconds between drops', step: 0.05, min: 0.1, max: 3, dp: 2 }
  };
  const NO_TUNE_NOTE = { c2c: 'The c2c gun is played with notes: use the 13 / 8 mode button.', chaos: 'CHAOS picks its parts at random: nothing to tune.', net: 'The net has its own options in the help panel (H).', rain: 'Rain is switched on and off: the M key.' };

  const el = (tag, props, kids) => {
    const n = document.createElement(tag);
    if (props) Object.keys(props).forEach(k => { if (k === 'text') n.textContent = props[k]; else if (k === 'className') n.className = props[k]; else n.setAttribute(k, props[k]); });
    (kids || []).forEach(c => n.appendChild(c));
    return n;
  };
  const lsGet = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } };
  const lsSet = (o) => { try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* private mode */ } };
  const round = (v, dp) => { const m = Math.pow(10, dp || 0); return Math.round(v * m) / m; };

  const Ctx = {
    game: null, card: null, current: null, defaults: {}, swallowClick: false, MAX: META,

    tune() { return (G.GunRack && G.GunRack.TUNE) || null; },

    attach(game) {
      this.game = game;
      const h = game.hud; if (!h || this.card) return;
      // remember the shipped values once, then apply what the player saved
      const T = this.tune();
      if (T) {
        Object.keys(T).forEach(id => { this.defaults[id] = {}; Object.keys(T[id]).forEach(k => { if (typeof T[id][k] === 'number' || typeof T[id][k] === 'boolean') this.defaults[id][k] = T[id][k]; }); });
        const saved = lsGet();
        Object.keys(saved).forEach(id => { if (T[id]) Object.keys(saved[id]).forEach(k => { if (k in this.defaults[id] && typeof saved[id][k] === typeof this.defaults[id][k]) T[id][k] = saved[id][k]; }); });
      }
      this.card = el('div', { class: 's3g-ctx', role: 'dialog', 'aria-label': 'Button options', hidden: '' });
      h.root.appendChild(this.card);

      let timer = null, start = null, target = null;
      const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
      h.root.addEventListener('pointerdown', (e) => {
        const b = e.target.closest && e.target.closest('.s3g-btn, .s3g-chip, .s3g-gun');
        if (!b || e.button > 0 || this.card.contains(b)) return;
        target = b; start = { x: e.clientX, y: e.clientY };
        cancel();
        timer = setTimeout(() => { timer = null; this.swallowClick = true; this.open(target); }, HOLD_MS);
      }, true);
      h.root.addEventListener('pointermove', (e) => { if (timer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_PX) cancel(); }, true);
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => h.root.addEventListener(ev, cancel, true));
      // the tap that ends a long-press must not press the button
      h.root.addEventListener('click', (e) => { if (this.swallowClick) { this.swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
      setTimeout(() => { this.swallowClick = false; }, 0);
      // desktop right-click
      h.root.addEventListener('contextmenu', (e) => {
        const b = e.target.closest && e.target.closest('.s3g-btn, .s3g-chip, .s3g-gun');
        if (b && !this.card.contains(b)) { e.preventDefault(); e.stopPropagation(); cancel(); this.swallowClick = false; this.open(b); }
      }, true);
      // keyboard: Shift+F10 / the context-menu key on the focused button
      h.root.addEventListener('keydown', (e) => {
        if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
          const b = document.activeElement; if (b && b.closest && b.closest('.s3g-btn, .s3g-chip, .s3g-gun')) { e.preventDefault(); this.open(b); }
        } else if (e.key === 'Escape' && !this.card.hidden) { this.close(); }
      });
      // tap anywhere else closes it
      document.addEventListener('pointerdown', (e) => { if (!this.card.hidden && !this.card.contains(e.target) && e.target !== this.current) this.close(); }, true);
    },

    gunIdOf(btn) {
      const g = this.game; if (!g || !g.hud || !g.hud.gunBtns) return null;
      return Object.keys(g.hud.gunBtns).find(id => g.hud.gunBtns[id] === btn) || null;
    },

    optionsFor(id) {
      const T = this.tune(); const t = T && T[id]; const out = [];
      if (!t) return out;
      Object.keys(t).forEach(k => {
        const m = META[k];
        if (typeof t[k] === 'number' && m) out.push({ key: k, label: m.label, value: t[k], step: m.step, min: m.min, max: m.max, dp: m.dp || 0, type: 'number' });
        else if (typeof t[k] === 'boolean') out.push({ key: k, label: k === 'repel' ? 'Repel instead of attract' : k, value: t[k], type: 'bool' });
      });
      return out;
    },

    set(id, key, value) {
      const T = this.tune(); if (!T || !T[id] || !(key in (this.defaults[id] || {}))) return false;
      const m = META[key];
      if (typeof this.defaults[id][key] === 'number') { value = Number(value); if (!isFinite(value)) return false; if (m) value = Math.min(m.max, Math.max(m.min, round(value, m.dp || 0))); }
      else value = !!value;
      T[id][key] = value;
      const s = lsGet(); (s[id] = s[id] || {})[key] = value; lsSet(s);
      return value;
    },

    reset(id) {
      const T = this.tune(); if (!T || !T[id]) return;
      Object.keys(this.defaults[id] || {}).forEach(k => { T[id][k] = this.defaults[id][k]; });
      const s = lsGet(); delete s[id]; lsSet(s);
    },

    close() { if (this.card) this.card.hidden = true; this.current = null; },

    open(btn) {
      if (!this.card || !btn) return false;
      this.current = btn;
      const id = this.gunIdOf(btn);
      this.card.textContent = '';
      const title = btn.getAttribute('title') || btn.textContent || '';
      const closeBtn = el('button', { type: 'button', class: 's3g-btn s3g-ctx-x', 'aria-label': 'Close', text: '✕' });
      closeBtn.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
      const name = title.split(' \u2014 ')[0] || (btn.textContent || 'Button').trim();
      const head = el('div', { class: 's3g-ctx-head' }, [el('b', { text: id ? (btn.textContent || '').trim() + ' ' + name : (btn.textContent || '').trim() || name }), closeBtn]);
      this.card.appendChild(head);
      this.card.appendChild(el('p', { class: 's3g-ctx-info', text: title }));
      if (id) this._gunOptions(id);
      this.card.hidden = false;
      this._place(btn);
      return true;
    },

    _gunOptions(id) {
      const card = this.card;
      const opts = this.optionsFor(id);
      opts.forEach(o => {
        const val = el('span', { class: 's3g-ctx-val' });
        const row = el('div', { class: 's3g-ctx-row' }, [el('span', { class: 's3g-ctx-label', text: o.label })]);
        const show = () => { const cur = this.tune()[id][o.key]; val.textContent = o.type === 'bool' ? (cur ? 'ON' : 'OFF') : String(round(cur, o.dp)); };
        if (o.type === 'bool') {
          const t = el('button', { type: 'button', class: 's3g-btn s3g-ctx-step', text: '⇄' });
          t.addEventListener('click', (e) => { e.stopPropagation(); this.set(id, o.key, !this.tune()[id][o.key]); show(); });
          row.appendChild(t); row.appendChild(val);
        } else {
          const minus = el('button', { type: 'button', class: 's3g-btn s3g-ctx-step', 'aria-label': 'Less ' + o.label, text: '−' });
          const plus = el('button', { type: 'button', class: 's3g-btn s3g-ctx-step', 'aria-label': 'More ' + o.label, text: '+' });
          minus.addEventListener('click', (e) => { e.stopPropagation(); this.set(id, o.key, this.tune()[id][o.key] - o.step); show(); });
          plus.addEventListener('click', (e) => { e.stopPropagation(); this.set(id, o.key, this.tune()[id][o.key] + o.step); show(); });
          row.appendChild(minus); row.appendChild(val); row.appendChild(plus);
        }
        show();
        card.appendChild(row);
      });
      // proton / neutron / electron / mix: the pellets and power cycles that used to need a right-click and the wheel
      const P = G.PNE;
      if (P && (id === 'proton' || id === 'neutron' || id === 'electron' || id === 'shotgun5')) {
        const lab = id === 'electron' ? ['Amps (bolts)', 'Volts'] : ['Pellets per shot', 'Power (range)'];
        const mk = (text, fn) => { const b = el('button', { type: 'button', class: 's3g-btn s3g-ctx-wide', text }); b.addEventListener('click', (e) => { e.stopPropagation(); try { fn(); } catch (err) { /* gun not ready */ } }); return b; };
        card.appendChild(mk('🔁 ' + lab[0] + ': next', () => P.cycleMode(id)));
        card.appendChild(mk('🔼 ' + lab[1] + ': up', () => P.adjustPower(id, +1, true)));
        card.appendChild(mk('🔽 ' + lab[1] + ': down', () => P.adjustPower(id, -1, true)));
      }
      if (!opts.length && NO_TUNE_NOTE[id]) card.appendChild(el('p', { class: 's3g-ctx-info', text: NO_TUNE_NOTE[id] }));
      if (opts.length) {
        const r = el('button', { type: 'button', class: 's3g-btn s3g-ctx-wide', text: '↺ Reset this gun' });
        r.addEventListener('click', (e) => { e.stopPropagation(); this.reset(id); this.open(this.current); });
        card.appendChild(r);
      }
    },

    // next to the button, kept on screen
    _place(btn) {
      const c = this.card, r = btn.getBoundingClientRect(), root = this.game.hud.root.getBoundingClientRect();
      c.style.left = '0px'; c.style.top = '0px';
      const w = c.offsetWidth || 220, hgt = c.offsetHeight || 160;
      let x = r.left - root.left, y = r.bottom - root.top + 6;
      if (x + w > root.width - 6) x = root.width - w - 6;
      if (y + hgt > root.height - 6) y = Math.max(6, r.top - root.top - hgt - 6);
      c.style.left = Math.max(6, x) + 'px'; c.style.top = Math.max(6, y) + 'px';
    }
  };

  G.Ctx = Ctx;
  if (typeof console !== 'undefined') console.log('🖱️ Long-press / right-click options loaded');
})();
