/* CHEMVENTUR Stage 3 — CREW, part 2: PARTS, SHOOTING, SUGGESTIONS (v120 addition, pure addition, stage 3 only).
   Extends the scrap crew (js/s3g-crew.js):
     🧰 Parts Bot   crafts scrapped METAL into ship parts and delivers them to the ship:
                      hull plate     3 metal   +15% hull when installed (the Repair Bot installs them by itself when the hull is at 85% or lower)
                      net cartridge  2 metal   the next scrap net you fire (N) is a BIG net (radius 8 instead of 4.5)
                      ammo clip      1 metal   10 proton rounds for the Escort Bot
                    It never starves the hull: below 70% hull it keeps the metal for welding (unless there is plenty).
     🛡️ Escort Bot now SHOOTS: real proton pellets from the stage 3 shotgun system (js/s3g-pne.js) at scrap heading for the ship.
                    Three hits knock a piece off course; it stays loose scrap for the Scrap Bot. Out of ammo: it knocks pieces away by hand.
     🧑‍🔬 Scientist  SUGGESTS what to do next from what is happening: hull, metal, parts, incoming scrap, gun, ammo, other players.
     🧩 PARTS panel in the HUD (under the hull panel): plates, cartridges, ammo, what is being crafted, the current suggestion.
   Everything runs on its own while the game is running (started and not paused). When multiplayer ghost mode is on (CHEMVENTUR.net joined),
   the panel shows the room and the crew keeps working: other players are ghost ships, so your scrap, parts and bots stay yours.
   Controls: ' (apostrophe, the key right of the semicolon) or the button installs a hull plate by hand. Net cartridges load by themselves on N.
   Hooks: wraps Crew._repair / Crew._escort / Crew.update, ScrapNet.fire / ScrapNet.tick and PNE._applyHit. */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const Crew = G.Crew; if (!Crew) return;
  const KEY = 'Quote';
  const COST = { plates: 3, cartridges: 2, ammo: 1 }, CAP = { plates: 3, cartridges: 3, ammo: 60 }, TIME = { plates: 3.5, cartridges: 2.5, ammo: 1.5 };
  const PLATE = 15, CLIP = 10, BIG_R = 8, DEFLECT_HITS = 3;
  const NAMES = { plates: 'hull plate', cartridges: 'net cartridge', ammo: 'ammo clip' };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  // ---------- the parts store ----------
  const Parts = {
    COST, CAP, TIME, PLATE, CLIP, BIG_R,
    plates: 0, cartridges: 0, ammo: 12, made: { plates: 0, cartridges: 0, ammo: 0 }, used: { plates: 0, cartridges: 0, ammo: 0 },
    suggestion: null, sugg: [], lastSay: {}, lastAnySay: -99, t: 0, sugT: 0, panelT: 0, el: null,
    add(kind, n) {
      if (kind === 'ammo') this.ammo = Math.min(CAP.ammo, this.ammo + (n == null ? CLIP : n)); else this[kind] = Math.min(CAP[kind], this[kind] + (n == null ? 1 : n));
      this.made[kind]++; this.panel();
    },
    install(by) {                                                  // a hull plate onto the hull: +15%
      const SN = G.ScrapNet, g = Crew.game; if (!SN || !g) return false;
      if (this.plates <= 0) { g._status('🛡️ No hull plate yet. The Parts Bot makes them from 3 metal atoms'); return false; }
      if (SN.hull >= SN.HULL.max) { g._status('✅ Hull is already perfect: the plate stays in store'); return false; }
      this.plates--; this.used.plates++;
      const before = SN.hull; SN.hull = Math.min(SN.HULL.max, SN.hull + PLATE); Crew.stats.hullRestored += SN.hull - before;
      SN._panelUpdate(); this.panel();
      g._status('🛡️ ' + (by === 'bot' ? 'Repair Bot' : 'You') + ' installed a hull plate: hull ' + SN.hull + '%');
      return true;
    },
    nextJob(SN) {                                                  // what to craft next, or null
      const m = SN.Scrap.metalTotal, hull = SN.hull;
      if (this.ammo < 10 && m >= 1 && this.ammo + CLIP <= CAP.ammo) return 'ammo';
      if (hull < 70 && m < 8) return null;                         // the hull comes first
      if (this.plates < 2 && m >= COST.plates) return 'plates';
      if (this.cartridges < 2 && this.plates >= 1 && m >= COST.cartridges) return 'cartridges';
      if (this.ammo < 40 && m >= 2) return 'ammo';
      if (this.plates < CAP.plates && m >= 6) return 'plates';
      return null;
    },

    // ---------- suggestions ----------
    suggest() {
      const SN = G.ScrapNet, g = Crew.game, W = G.World, out = []; if (!SN || !g || !W) return out;
      const hull = SN.hull, metal = SN.Scrap.metalTotal, non = SN.Scrap.nonMetalTotal, sp = g.ship.position;
      let inc = 0;
      for (const a of W.atoms) {
        if (!a.debris) continue;
        const dx = sp.x - a.pos.x, dy = sp.y - a.pos.y, dz = sp.z - a.pos.z, L = Math.hypot(dx, dy, dz) || 1;
        if (L < 60 && (a.vel.x * dx + a.vel.y * dy + a.vel.z * dz) / L > 2) inc++;
      }
      this.incoming = inc;
      const add = (id, prio, text) => out.push({ id, prio, text });
      if (inc >= 3) add('cloud', 95, 'Scrap cloud incoming (' + inc + ' pieces). ' + (g.gun === 'net' ? 'Net is ready: fire (Space) ahead of the ship.' : 'Press N and fire the net ahead of the ship.') + (this.cartridges ? ' A big net cartridge is loaded: ' + this.cartridges + ' left.' : ''));
      if (hull < 40 && this.plates > 0) add('plate-low', 92, 'Hull ' + hull + '%: you have ' + this.plates + ' hull plate' + (this.plates > 1 ? 's' : '') + '. Press \' to install one (+' + PLATE + '%).');
      if (hull < 60 && metal > 0) add('weld', 90, 'Hull ' + hull + '%, you have ' + metal + ' metal atom' + (metal > 1 ? 's' : '') + ': press U (the Repair Bot welds too).');
      if (hull < 60 && metal === 0 && this.plates === 0) add('nometal', 88, 'Hull ' + hull + '% and no metal. Net iron, copper or aluminium scrap (N); the Scrap Bot fetches it too.');
      if (hull <= 85 && this.plates > 0 && hull >= 40) add('plate', 60, 'You have ' + this.plates + ' hull plate' + (this.plates > 1 ? 's' : '') + ' (+' + PLATE + '% each). Press \' to install, or let the Repair Bot do it.');
      if (this.ammo < 6) add('ammo', 70, 'Escort Bot is nearly out of ammo (' + this.ammo + ' rounds). Metal makes clips: 1 metal = ' + CLIP + ' rounds.');
      if (non >= 8) add('nonmetal', 50, non + ' non-metal atoms in the hold cannot repair anything. Aim the net at metal: Fe, Cu, Al, Ti, Ni.');
      if (this.cartridges > 0 && g.gun !== 'net') add('cart', 45, 'You have ' + this.cartridges + ' big net cartridge' + (this.cartridges > 1 ? 's' : '') + '. Press N for a net twice as wide.');
      if (hull >= 100 && metal >= 6 && this.plates < CAP.plates) add('craft', 30, 'Hull is perfect and the hold has ' + metal + ' metal. The Parts Bot is crafting plates for later.');
      try {
        const st = CV.net && CV.net.status && CV.net.status();
        if (st && st.enabled && st.joined && st.peers > 0) add('online', 25, '🌐 ' + st.peers + ' other ship' + (st.peers > 1 ? 's' : '') + ' in room "' + st.room + '". Your crew keeps scrapping for you; ghost ships are only drawn, your parts stay yours.');
      } catch (e) { /* the net layer is optional */ }
      add('quiet', 5, g.gun === 'shotgun5' ? 'Shotgun 5 is out: every shot sprays strings, protons, neutrons and electrons.' : 'All quiet. Try shotgun 5 (the key left of 1): a shot sprays dozens of vibrating strings and particles.');
      return out.sort((a, b) => b.prio - a.prio);
    },

    // ---------- HUD panel ----------
    ui() {
      if (this.el) return;
      const el = document.createElement('div'); el.id = 's3g-parts-panel';
      el.style.cssText = 'position:fixed;right:10px;top:236px;z-index:30;background:rgba(0,12,4,0.85);border:1px solid #ff9944;border-radius:8px;padding:6px 8px;font:11px monospace;color:#cfe;width:200px;pointer-events:auto';
      const row = (cls, color) => { const d = document.createElement('div'); d.className = cls; if (color) d.style.color = color; return d; };
      const head = row('ph', '#ff9944'); head.style.fontWeight = 'bold'; head.textContent = '🧩 SHIP PARTS';
      this.rows = { cp: row('pq', '#ff9944'), st: row('ps', '#9fd'), pl: row('pp'), ca: row('pc'), am: row('pa'), job: row('pj', '#ffcc66'), sg: row('pg', '#66aaff') };
      this.rows.sg.style.cssText += ';margin-top:4px;border-top:1px dashed #1c5;padding-top:3px';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pb'; b.textContent = '🛡️ Install plate (\')';
      b.style.cssText = 'margin-top:4px;width:100%;background:#3d2200;color:#ff9944;border:1px solid #ff9944;border-radius:5px;padding:3px;cursor:pointer;font:bold 11px monospace';
      b.dataset.explain = b.dataset.rxplanation = 'Installs one hull plate from your store: +15% hull. The Repair Bot does it by itself when the hull is at 85% or lower. Key: apostrophe.';
      b.addEventListener('click', (e) => { e.stopPropagation(); this.install('you'); });
      ['pointerdown', 'mousedown'].forEach(t => el.addEventListener(t, e => e.stopPropagation()));
      el.append(head, this.rows.cp, this.rows.st, this.rows.pl, this.rows.ca, this.rows.am, this.rows.job, b, this.rows.sg);
      this.btn = b; this.head = head; document.body.appendChild(el); this.el = el; this.panel();
    },
    panel() {
      if (!this.el) return;
      const R = this.rows, c = Crew, job = (c.bots.find(b => b.type === 'fabricator') || {}).work;
      let net = ''; try { const st = CV.net && CV.net.status && CV.net.status(); if (st && st.enabled && st.joined) net = ' · 🌐 online, room "' + st.room + '", ' + st.peers + ' other'; } catch (e) { /* ignore */ }
      const small = window.innerWidth <= 900 || window.innerHeight <= 520;     // phones: one short line, so the touch sticks stay free
      R.cp.hidden = !small; R.cp.textContent = '🛡️' + this.plates + ' 💠' + this.cartridges + ' 🔫' + this.ammo;
      Object.keys(R).forEach(k => { if (k !== 'cp') R[k].hidden = small; }); this.btn.hidden = small; this.head.hidden = small; const E = this.el.style; E.width = small ? 'auto' : '200px'; E.right = small ? 'auto' : '10px'; E.left = small ? '50%' : 'auto'; E.transform = small ? 'translateX(-50%)' : ''; if (small) E.top = '30px'; E.pointerEvents = small ? 'none' : 'auto';
      const g = c.game, running = g && g.started && !g.paused;
      R.st.textContent = !c.on ? '⚪ crew recalled' : running ? '🟢 crew working on its own' + net : '⏸ crew waiting (game not running)' + net;
      R.pl.textContent = '🛡️ Hull plates ' + this.plates + '/' + CAP.plates + ' (+' + PLATE + '% each)';
      R.ca.textContent = '💠 Net cartridges ' + this.cartridges + '/' + CAP.cartridges + ' (big net on N)';
      R.am.textContent = '🔫 Ammo ' + this.ammo + '/' + CAP.ammo + ' rounds';
      R.job.textContent = job ? '🧰 Crafting ' + NAMES[job.type] + ' ' + Math.min(99, Math.round(job.t / job.time * 100)) + '%' : '🧰 Parts Bot ' + (c.on ? 'idle' : 'recalled') + ' · made ' + (this.made.plates + this.made.cartridges + this.made.ammo);
      R.sg.textContent = this.suggestion ? '💡 ' + this.suggestion.text : '';
      this.btn.disabled = !(this.plates > 0 && G.ScrapNet && G.ScrapNet.hull < G.ScrapNet.HULL.max); this.btn.style.opacity = this.btn.disabled ? 0.5 : 1;
    },

    // ---------- every frame (from the wrapped Crew.update) ----------
    tick(dt) {
      const g = Crew.game; if (!g || g.started === false) return;
      this.t += dt; this.sugT -= dt; this.panelT -= dt;
      if (this.sugT <= 0) {
        this.sugT = 1; this.sugg = this.suggest(); const top = this.sugg[0] || null;
        if (top && (!this.suggestion || this.suggestion.id !== top.id)) Crew.stats.suggestions = (Crew.stats.suggestions || 0) + 1;
        this.suggestion = top;
        if (top && top.prio >= 25 && Crew.on) {                      // the Scientist says it out loud, no more than every 7 s, the same one no more than every 25 s
          const sci = Crew._sci();
          if (sci && this.t - this.lastAnySay > 7 && this.t - (this.lastSay[top.id] || -99) > 25) { this.lastSay[top.id] = this.t; this.lastAnySay = this.t; Crew.say(sci, '💡 ' + top.text); }
        }
      }
      if (this.panelT <= 0) { this.panelT = 0.25; this.panel(); }
    }
  };
  Crew.Parts = Parts;

  // ---------- 🧰 Parts Bot ----------
  Crew.TYPES.fabricator = { name: 'Parts Bot', emoji: '🧰', color: '#ff9944', job: 'crafts scrapped metal into hull plates, net cartridges and ammo' };
  Crew.ORDER.splice(Crew.ORDER.indexOf('scientist'), 0, 'fabricator');
  Crew._fabricator = function (bot, dt, think, ship, W, V, SN) {
    bot.cap = 22; if (!SN || bot.state === 'parked') return;      // 'parked' is for tests
    if (bot.state !== 'deliver') bot.state = bot.work ? 'craft' : 'idle';
    if (bot.state === 'idle') {
      this._beam(bot, ship, bot.pos, false);
      this._dock(bot, ship, dt, 4.5, 0.45, 2.6);
      if (think) {
        const kind = Parts.nextJob(SN);
        if (kind && SN.Scrap.useMetal(COST[kind]) === COST[kind]) {
          bot.work = { type: kind, t: 0, time: TIME[kind], cost: COST[kind] }; SN._panelUpdate();
          this.say(bot, '🧰 Crafting a ' + NAMES[kind] + ' from ' + COST[kind] + ' metal atom' + (COST[kind] > 1 ? 's' : '') + '…');
        }
      }
    } else if (bot.state === 'craft') {
      this._dock(bot, ship, dt, 4.5, 0.45, 2.6);
      bot.work.t += dt; this._beam(bot, bot.pos, ship, Math.sin(bot.t * 24) > -0.3);   // sparking workbench beam
      if (bot.work.t >= bot.work.time) bot.state = 'deliver';
    }
    if (bot.state === 'deliver') {
      const d = this._go(bot, { x: ship.x, y: ship.y + 1.6, z: ship.z }, 48, dt);
      this._beam(bot, ship, bot.pos, true);
      if (d < 3.6) { this._finish(bot); this._beam(bot, ship, bot.pos, false); }
    }
  };
  Crew._finish = function (bot) {                                 // the part reaches the ship
    const j = bot.work; if (!j) { bot.state = 'idle'; return; }
    const before = Parts[j.type];
    Parts.add(j.type); bot.work = null; bot.state = 'idle'; this._stat(bot, 'made'); Crew.stats.partsMade = (Crew.stats.partsMade || 0) + 1;
    const amount = j.type === 'ammo' ? '+' + CLIP + ' rounds' : Parts[j.type] + '/' + CAP[j.type];
    this.say(bot, '🧰 Delivered: ' + NAMES[j.type] + ' (' + amount + (Parts[j.type] === before && j.type !== 'ammo' ? ', store full' : '') + ')');
    if (this.game && this.game._status) this.game._status('🧰 Parts Bot delivered a ' + NAMES[j.type]);
  };
  Crew._info_fabricator = function (bot) { return bot.work ? 'crafting ' + NAMES[bot.work.type] + ' ' + Math.round(bot.work.t / bot.work.time * 100) + '%' : 'idle · made ' + (bot.stats.made || 0); };
  Crew.onRemove = function (bot) { if (bot.type === 'fabricator' && bot.work) { bot.state = 'deliver'; Crew._finish.call(Crew, bot); } };   // a recalled Parts Bot finishes its part first: no metal is lost

  // ---------- 🔧 Repair Bot installs hull plates first ----------
  const origRepair = Crew._repair;
  Crew._repair = function (bot, dt, think, ship, W, V, SN) {
    if (SN && Parts.plates > 0 && SN.hull <= SN.HULL.max - PLATE) {
      bot.cap = 24;
      const d = this._go(bot, { x: ship.x, y: ship.y + 1.8, z: ship.z + 0.8 }, 40, dt);
      if (d < 3.2) { this._beam(bot, bot.pos, ship, true); bot.weldT -= dt; if (bot.weldT <= 0) { bot.weldT = 1.0; if (Parts.install('bot')) { this.stats.welds++; this._stat(bot, 'plates'); } } }
      else this._beam(bot, bot.pos, ship, false);
      return;
    }
    return origRepair.apply(this, arguments);
  };

  // ---------- 🛡️ Escort Bot shoots ----------
  const origEscort = Crew._escort;
  function pickThreat(bot, ship, W) {
    let best = null, bd = Infinity;
    for (const a of W.atoms) {
      if (!a.debris || a.deflected) continue;
      const d = dist(a.pos, ship); if (d > 60) continue;
      const dx = ship.x - a.pos.x, dy = ship.y - a.pos.y, dz = ship.z - a.pos.z, L = Math.hypot(dx, dy, dz) || 1;
      if ((a.vel.x * dx + a.vel.y * dy + a.vel.z * dz) / L < 1) continue;
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  Crew._escort = function (bot, dt, think, ship, W, V, SN, g) {
    const PNE = G.PNE;
    if (think) bot.threat = pickThreat(bot, ship, W);
    const a = bot.threat;
    if (!(a && W.atoms.indexOf(a) >= 0 && a.debris && Parts.ammo > 0 && PNE && PNE.pellets)) { bot.threat = null; return origEscort.apply(this, arguments); }
    bot.cap = 30;
    const dir = V.norm({ x: a.pos.x - ship.x, y: a.pos.y - ship.y, z: a.pos.z - ship.z });
    this._go(bot, { x: ship.x + dir.x * 9, y: ship.y + dir.y * 9 + 1.2, z: ship.z + dir.z * 9 }, 45, dt);      // stand between the ship and the threat
    const d = dist(bot.pos, a.pos); bot.fireT = (bot.fireT || 0) - dt;
    if (d < 50 && bot.fireT <= 0 && PNE.pellets.length < 3000) {
      bot.fireT = 0.28;
      const sp = 70, t = d / sp, lead = { x: a.pos.x + a.vel.x * t, y: a.pos.y + a.vel.y * t, z: a.pos.z + a.vel.z * t };
      const aim = V.norm({ x: lead.x - bot.pos.x, y: lead.y - bot.pos.y, z: lead.z - bot.pos.z });
      for (let k = 0; k < 2 && Parts.ammo > 0; k++) {
        const j = V.norm({ x: aim.x + (Math.random() - 0.5) * 0.03, y: aim.y + (Math.random() - 0.5) * 0.03, z: aim.z + (Math.random() - 0.5) * 0.03 }), range = d + 8;
        PNE.pellets.push({ kind: 'proton', gun: 'crew', shot: ++PNE.shotId, x: bot.pos.x + j.x * 1.2, y: bot.pos.y + j.y * 1.2, z: bot.pos.z + j.z * 1.2,
          vx: j.x * sp, vy: j.y * sp, vz: j.z * sp, life: range / sp + 0.05, age: 0, traveled: 0, range, speed: sp, sign: 0, spin: 0, dir: j, hitSet: null });
        Parts.ammo--; Crew.stats.shots = (Crew.stats.shots || 0) + 1; this._stat(bot, 'shots'); Parts.used.ammo++;
      }
      bot.muzzle = 0.08;
      if (G.Audio && G.Audio.blip && g.started) G.Audio.blip(1500, 0.03, 'square', 0.02);
      if (Parts.ammo === 0) this.say(bot, '🛡️ Out of ammo! Parts Bot, I need a clip. I will knock them away by hand.');
    }
    bot.muzzle = (bot.muzzle || 0) - dt; this._beam(bot, bot.pos, a.pos, bot.muzzle > 0);
  };
  Crew._info_escort = function (bot) { const s = bot.stats; return 'shot down ' + (Crew.stats.shotDown || 0) + ' · deflected ' + (s.deflected || 0) + ' · ammo ' + Parts.ammo; };

  // crew shots on scrap: every hit shoves the piece away from the ship, the third one knocks it off course for good
  function hookHits() {
    const PNE = G.PNE; if (!PNE || PNE._crewHits) return; PNE._crewHits = true;
    const orig = PNE._applyHit;
    PNE._applyHit = function (p, a) {
      const r = orig.apply(this, arguments);
      if (p && p.gun === 'crew' && a && a.debris && Crew.game) {
        const sp = Crew.game.ship.position, V = G.V, away = V.norm({ x: a.pos.x - sp.x, y: a.pos.y - sp.y + 0.3, z: a.pos.z - sp.z });
        a.crewHits = (a.crewHits || 0) + 1;
        a.vel.x += away.x * 2.5; a.vel.y += away.y * 2.5; a.vel.z += away.z * 2.5;
        if (a.crewHits >= DEFLECT_HITS) {
          a.vel.x = away.x * 10; a.vel.y = away.y * 10; a.vel.z = away.z * 10; a.debris = false; a.deflected = true; a.flash = { color: '#ff6a40', t: 0.6 };
          Crew.stats.shotDown = (Crew.stats.shotDown || 0) + 1;
          const e = Crew.bots.find(b => b.type === 'escort'); if (e && (Crew.stats.shotDown === 1 || Crew.stats.shotDown % 3 === 0)) Crew.say(e, '🛡️ Shot down a ' + a.symbol + ' piece! (' + Crew.stats.shotDown + ')');
        }
      }
      return r;
    };
  }

  // ---------- 💠 net cartridges: a BIG scrap net ----------
  function hookNet() {
    const SN = G.ScrapNet; if (!SN || SN._partsHook) return; SN._partsHook = true;
    const fire = SN.fire, tick = SN.tick;
    SN.fire = function (game) {
      const had = this.nets.slice(), r = fire.apply(this, arguments);
      const n = this.nets.find(x => had.indexOf(x) < 0);
      if (n && Parts.cartridges > 0) { Parts.cartridges--; Parts.used.cartridges++; n.big = true; n.bigR = 0.8; game._status('💠 BIG NET: cartridge loaded, radius ' + BIG_R + ' (' + Parts.cartridges + ' left)'); Parts.panel(); }
      return r;
    };
    SN.tick = function (dt) {
      const r = tick.apply(this, arguments);
      for (const n of this.nets) if (n.big) { n.bigR = Math.min(BIG_R, n.bigR + dt * 40); n.r = n.bigR; this._sweep(n); n.mesh.scale.setScalar(n.r); }
      return r;
    };
  }

  // ---------- wiring ----------
  const origUpdate = Crew.update;
  Crew.update = function (dt) { const r = origUpdate.apply(this, arguments); try { Parts.tick(dt); } catch (e) { console.error('parts:', e); } return r; };
  const origDebug = Crew.debugState;
  Crew.debugState = function () {
    const s = origDebug.apply(this, arguments), st = (() => { try { return CV.net && CV.net.status && CV.net.status(); } catch (e) { return null; } })();
    s.parts = { plates: Parts.plates, cartridges: Parts.cartridges, ammo: Parts.ammo, made: { ...Parts.made }, used: { ...Parts.used } };
    s.suggestion = Parts.suggestion; s.suggestions = Parts.sugg.map(x => x.id); s.online = st ? { enabled: !!st.enabled, joined: !!st.joined, peers: st.peers } : null;
    s.bots.forEach((b, i) => { const real = this.bots[i]; if (real && real.work) b.job = { type: real.work.type, t: Math.round(real.work.t * 10) / 10 }; });
    return s;
  };
  Crew.helpRows = [['\' (apostrophe)', 'install a hull plate (+15% hull) from the parts store · net cartridges load by themselves when you fire the net (N)']];
  Crew.moreLessons = [() => [
    { t: '🧰 THE PARTS BOT', b: 'I send scrapped METAL to the Parts Bot and it crafts parts for the ship: a hull plate for ' + COST.plates + ' metal (+' + PLATE + '% hull), a net cartridge for ' + COST.cartridges + ' metal (your next net is BIG: radius ' + BIG_R + ' instead of 4.5) and an ammo clip for ' + COST.ammo + ' metal (' + CLIP + ' proton rounds). Parts are delivered to the ship and shown in the 🧩 panel. Below 70% hull it keeps the metal for welding.' },
    { t: '🔫 THE ESCORT GUNNER', b: 'The Escort Bot now SHOOTS. It fires real proton pellets, the same kind as your shotgun 1, at scrap that is heading for the ship. Three hits knock a piece off course and it stays loose scrap for the Scrap Bot. It spends ammo clips; with no ammo it pushes pieces away by hand. The Repair Bot installs hull plates when the hull is ' + (100 - PLATE) + '% or lower.' },
    { t: '💡 SUGGESTIONS and ONLINE', b: 'While the game is running the crew works on its own: no commands needed. I watch the hull, the hold, the parts and the incoming scrap and tell you what to press, for example "hull 40%, you have 3 metal: press U". The panel shows the latest suggestion. With multiplayer ghost mode on, the crew keeps working and I tell you who is in the room; ghost ships are only drawn, your scrap and parts stay yours.' },
    { t: '🎻 SHOTGUN 5: MULTIDIMENSIONAL', b: 'Shotgun 5 (the key left of 1) now sprays 24 to 48 extra bits with every shot: little vibrating strings (violet, magenta, cyan, gold: each one a line pinned at both ends, wiggling in a standing wave), red protons, blue neutrons and yellow electrons that buzz in a spiral. More pellets per shot (right-click) means a bigger spray.' }
  ]];

  function key(e) {
    if (e.repeat || e.code !== KEY) return;
    const K = G.Keys; if (K && K.ignoreReason && K.ignoreReason(e)) return;
    if (K && K.actionFor && K.actionFor(e.code)) return;
    e.preventDefault(); Parts.install('you');
  }
  function hook() {
    if (!Crew.ready || !G.ScrapNet || !G.PNE) return setTimeout(hook, 200);
    Parts.ui(); hookHits(); hookNet();
    window.addEventListener('keydown', key);
    if (Crew.game && Crew.game._fillHelp) { try { Crew.game._fillHelp(); } catch (e) { /* ignore */ } }
  }
  hook();
})();
