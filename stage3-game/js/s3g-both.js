/* CHEMVENTUR Stage 3: PHONE AND DESKTOP GET THE SAME CONTROLS (only additions).
   - every gun button shows its key in a tiny corner (1-0 ...), on phone and desktop
   - the touch button bar (FIRE, GUN, c2c, ATOM, identify) also shows on desktop, plus a small round switch to hide / show it
   - an "extras" button opens a panel with the actions that used to need the keyboard: rain, bots, grid, repair, pause,
     help, more / less power, previous / next element, hull and scrap, time speed. So a phone can do everything a keyboard can.
   Nothing is removed: keys, gun buttons and the old touch buttons all still work. */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const KEY = 'cv.s3g.bothbar.v1';

  function el(tag, props, kids) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (k === 'text') n.textContent = v; else if (k === 'className') n.className = v; else if (v != null) n.setAttribute(k, v); });
    (kids || []).forEach(c => c && n.appendChild(c));
    return n;
  }

  const Both = {
    game: null, panel: null,
    attach(game) {
      this.game = game;
      const h = game.hud; if (!h || !h.root) return;
      h.root.classList.add('s3g-both');

      // 1) key badges on the gun buttons
      const badge = () => {
        Object.keys(h.gunBtns || {}).forEach(id => {
          const b = h.gunBtns[id];
          const k = ((b.title || '').split(' · ')[0] || '').trim();
          b.setAttribute('data-key', k.length <= 3 ? k : '');
        });
      };
      badge();
      if (G.Keys && G.Keys.on) G.Keys.on('change', () => setTimeout(badge, 0));

      // 2) touch button bar on desktop too, with a switch
      const bar = h.touchBar;
      if (bar) {
        let hidden = false;
        try { hidden = localStorage.getItem(KEY) === 'hidden'; } catch (e) { /* ignore */ }
        const apply = () => h.root.classList.toggle('s3g-bothbar-hidden', hidden);
        const sw = el('button', { type: 'button', className: 's3g-ptog s3g-bothsw', text: '📲', title: 'Show / hide the touch buttons (fire, gun, extras)' });
        sw.addEventListener('click', () => { hidden = !hidden; try { localStorage.setItem(KEY, hidden ? 'hidden' : 'shown'); } catch (e) { /* ignore */ } apply(); });
        h.root.appendChild(sw);
        apply();

        // 3) extras panel: keyboard actions as buttons
        const panel = el('div', { className: 's3g-bothpanel', hidden: '', role: 'dialog', 'aria-label': 'More actions' });
        this.panel = panel;
        const act = (text, fn, title) => {
          const b = el('button', { type: 'button', className: 's3g-btn s3g-bothbtn', text, title });
          b.addEventListener('click', (e) => { e.stopPropagation(); try { fn(); } catch (err) { console.error('extras:', err); } });
          return b;
        };
        const clickSel = (sel) => { const n = document.querySelector(sel); if (n) n.click(); };
        panel.appendChild(el('div', { className: 's3g-bothhead' }, [el('b', { text: '🧰 More actions' }), act('✕', () => { panel.hidden = true; }, 'Close')]));
        const grid = el('div', { className: 's3g-bothgrid' }, [
          act('🌧️ Rain', () => game.hotkey('rain'), 'Sky rain on / off (M)'),
          act('🤖 Bots', () => game.hotkey('bots'), 'Spawn all bots / remove all (J)'),
          act('▦ Grid', () => game.hotkey('grid'), 'Grid panel (G)'),
          act('🔧 Repair', () => game.hotkey('repair'), 'Repair ship with metal (U)'),
          act('⏸ Pause', () => game.hotkey('pause'), 'Pause / resume (P)'),
          act('❔ Help', () => game.hotkey('help'), 'Controls (H)'),
          act('💪 Power +', () => game.hotkey('powerUp'), 'More power or volts (+)'),
          act('💪 Power −', () => game.hotkey('powerDown'), 'Less power or volts (−)'),
          act('◀ Element', () => game.cycleElement(-1), 'Previous element (Z)'),
          act('Element ▶', () => game.cycleElement(1), 'Next element (X)'),
          act('⏱ Time', () => game.cycleTime(), 'Time speed ×1, ×0.25, ×2, backwards'),
          act('🧰 Hull', () => clickSel('#s3g-hull-chip'), 'Hull and scrap window'),
          act('⚙️ Gun options', () => { if (G.GunOpts) G.GunOpts.open(game.gun); }, 'Options of the gun in your hands'),
          act('🕹️ Pads', () => { const t = h.root.querySelector('.s3g-ptog-bl'); if (t) t.click(); const r = h.root.querySelector('.s3g-ptog-br'); if (r) r.click(); }, 'Show / hide the move and steer pads')
        ]);
        panel.appendChild(grid);
        h.root.appendChild(panel);

        const more = el('button', { type: 'button', className: 's3g-tbtn s3g-bothmore', text: '🧰 MORE' , title: 'More actions: rain, bots, grid, repair, pause, help, power, elements' });
        more.addEventListener('click', (e) => { e.stopPropagation(); panel.hidden = !panel.hidden; });
        bar.appendChild(more);
        document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target) && e.target !== more) panel.hidden = true; }, true);
      }
    }
  };
  G.Both = Both;

  // wait for the game, then attach (boot is async)
  (function wait() {
    const g = G.Game;
    if (g && g.hud && g.hud.root && g.booted === true) { try { Both.attach(g); } catch (e) { console.error('both:', e); } return; }
    setTimeout(wait, 150);
  })();
})();
