/* CHEMVENTUR Stage 3 — THE SCRAP CREW and the SCRAPPER SCIENTIST (v120 addition, pure addition).
   A small crew of helper bots that work for your ship, plus a scientist who explains every scrapping trick.
     🔩 Scrap Bot        flies out, grabs incoming scrap (debris) and loose METAL atoms, flies home, drops them in the scrap hold
     🔧 Repair Bot       welds the hull at the ship, ONE METAL ATOM at a time. Refuses non-metals, on purpose
     🛡️ Escort Bot       flies ahead of the ship and knocks incoming scrap aside before it hits the hull
     🧑‍🔬 Scrapper Scientist  floats by the ship, talks in speech bubbles and has a lesson panel that explains every scrapping function
   Controls (every letter key is taken, so these use symbol keys and on-screen buttons):
     [  (left square bracket)  deploy / recall the crew        button 🛸 Crew
     ]  (right square bracket) open / close the Scientist panel button 🧑‍🔬 Scientist
     \  (backslash)            next lesson (opens the panel)   buttons ◀ ▶ in the panel
   URL switches: ?crew=0 starts without the crew, ?scientist=1 opens the panel at the start.
   Only additions: wraps GunRack.tick and Game._fillHelp, adds buttons to the HUD. Reads G.ScrapNet (s3g-scrapnet.js) and G.World. */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const STORE = 'cv.s3g.crew.v1';
  const KEYS = { crew: 'BracketLeft', scientist: 'BracketRight', next: 'Backslash' };
  const qs = new URLSearchParams(location.search);

  const TYPES = {
    scrap:     { name: 'Scrap Bot',         emoji: '🔩', color: '#ffcc00', job: 'flies out, collects scrap and loose metal, brings it home' },
    repair:    { name: 'Repair Bot',        emoji: '🔧', color: '#00ffcc', job: 'welds the hull with METAL atoms only' },
    escort:    { name: 'Escort Bot',        emoji: '🛡️', color: '#66aaff', job: 'knocks incoming scrap away from the ship' },
    scientist: { name: 'Scrapper Scientist', emoji: '🧑‍🔬', color: '#ffffff', job: 'explains every scrapping function' }
  };
  const ORDER = ['scrap', 'repair', 'escort', 'scientist'];

  const rnd = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  const Crew = {
    TYPES, ORDER, KEYS, bots: [], on: false, game: null, log: [], lessonIdx: 0, panel: null, panelOpen: false, buttons: {},
    stats: { delivered: 0, deliveredMetal: 0, welds: 0, hullRestored: 0, deflected: 0, refused: 0 }, seen: {}, lastHull: 100,

    // ---------- lessons (the Scrapper Scientist's course) ----------
    lessons() {
      const SN = G.ScrapNet, N = (SN && SN.NET) || { share: 0.5, anchorTime: 7, maxNets: 6 }, H = (SN && SN.HULL) || { hit: 8, perMetal: 4 };
      const light = (SN && SN.LIGHT) || 120;
      const base = [
        { t: '👋 WELCOME', b: 'I am the Scrapper Scientist. SCRAP is anything floating around that is not part of a molecule you built. Handle it right and it fixes your ship. Everything here is free and just for fun.' },
        { t: '🕸️ GUN 6: THE SCRAP NET (key N)', b: 'Select it with N or the 🕸️ button. It fires a big net at HALF the speed of light (' + Math.round(light * N.share) + ' units per second where light is ' + light + '). It catches loose atoms and incoming scrap on its way. Molecules you are building are safe.' },
        { t: '🧵 GLUON WEBS', b: 'When the net stops it stays as a yellow gluon web, rings and spokes like Stage 0, and keeps catching things for ' + N.anchorTime + ' seconds. Webs are tied to each other with wobbly gluon threads, so you can build a gluon network. At most ' + N.maxNets + ' nets at once.' },
        { t: '🔩 THE METAL ONLY RULE', b: 'Only METAL atoms repair the ship: iron Fe, copper Cu, aluminium Al, titanium Ti, nickel Ni, zinc Zn, sodium Na, magnesium Mg and every other metal of the periodic table. Carbon, oxygen, sulfur, silicon and noble gases are kept in the hold but NEVER fix anything.' },
        { t: '🔧 REPAIR (key U)', b: 'Press U or the 🔧 button: every metal atom from the hold welds ' + H.perMetal + '% of hull back. The hold is on the 🛠️ panel: metal count first, then non-metals (useless for welding) and other scrap.' },
        { t: '💥 DAMAGE', b: 'Scrap debris drifts through the arena and half of it flies at your ship. Each hit takes ' + H.hit + '% of the hull. The hull glows red and smokes when it is hurt. At 0% the ship is wrecked: net some metal and weld it back.' },
        { t: '♻️ SELF-SCRAPPING', b: 'Self-scrapping means the ship feeds itself: your crew scraps for you while you fly. The Scrap Bot flies out, nets debris and loose metal, flies home and drops them in the hold. The Repair Bot then welds with it. From Stage 2 (Gun 8): bigger atoms give more scrap.' },
        { t: '🤖 THE CREW', b: '🔩 Scrap Bot: collects up to 5 atoms per trip, debris first, then loose metal. 🔧 Repair Bot: welds ' + H.perMetal + '% per metal atom, refuses non-metals. 🛡️ Escort Bot: shoots protons at debris aimed at you and knocks it away. 🧰 Parts Bot: crafts hull plates, net cartridges and ammo from metal. 🧑‍🔬 Me: I explain, and I warn you when the hull is hurt.' },
        { t: '🧰 OTHER BOTS (key J)', b: 'The older bots still live on J: Collector, Scientist, Chaos, Helper, Reporter, Peace, Homeless, Lover, the Scraper Bot (annihilates heavy atoms into scrap) and the Produce Bot (makes new molecules).' },
        { t: '⌨️ CONTROLS', b: '[ deploys or recalls the crew. ] opens or closes this panel. \\ shows the next lesson. Buttons: 🛸 Crew, 🧑‍🔬 Scientist at the top right. These three keys step aside if you give them to something else in the keyboard window (F2).' },
        { t: '🍿 FREE FOR FUN', b: 'Until a REAL popCoin exists, everything here is free and just for fun. Planned: only multiplayer will need a subscription.' }
      ];
      const last = base.pop();
      (this.moreLessons || []).forEach(f => { try { base.push(...f()); } catch (e) { /* a broken extra lesson never breaks the course */ } });
      base.push(last); return base;
    },

    // ---------- start up ----------
    init(game) {
      if (this.ready) return; this.ready = true; this.game = game;
      this._css();
      this._ui();
      window.addEventListener('keydown', this._onKey = (e) => this._key(e));
      this._wrapHelp();
      let pref = null; try { pref = localStorage.getItem(STORE); } catch (e) { /* private mode */ }
      const want = qs.get('crew') === '0' ? false : pref === 'off' ? false : true;
      if (want) this.deploy(true);
      if (qs.get('scientist') === '1') this.openPanel(true);
      this._syncButtons();
    },

    // ---------- keys ----------
    _key(e) {
      const K = G.Keys;
      if (e.repeat) return;
      if (K && K.ignoreReason && K.ignoreReason(e)) return;
      const act = e.code === KEYS.crew ? 'crew' : e.code === KEYS.scientist ? 'scientist' : e.code === KEYS.next ? 'next' : null;
      if (!act) return;
      if (K && K.actionFor && K.actionFor(e.code)) return;      // the player gave this key to something else in the keyboard window: leave it to that
      e.preventDefault();
      if (act === 'crew') this.toggle(); else if (act === 'scientist') this.togglePanel(); else this.nextLesson(1, true);
    },

    // ---------- deploy / recall ----------
    toggle() { return this.on ? this.recall() : this.deploy(); },
    deploy(quiet) {
      const g = this.game; if (!g || !g.scene || !g.ship) return 0;
      if (this.on) return this.bots.length;
      this.on = true;
      ORDER.forEach(t => this._spawn(t));
      try { localStorage.setItem(STORE, 'on'); } catch (e) { /* ignore */ }
      if (!quiet) g._status('🛸 Scrap crew deployed: 🔩 🔧 🛡️ 🧑‍🔬 ([ recalls them, ] opens the Scientist)');
      const sci = this.bots.find(b => b.type === 'scientist');
      if (sci) this.say(sci, '🧑‍🔬 Hello! I explain all the scrapping. Press ] for my lessons. Metal fixes ships.');
      this._syncButtons(); return this.bots.length;
    },
    recall(quiet) {
      if (!this.on) return;
      [...this.bots].forEach(b => this._remove(b));
      this.on = false;
      try { localStorage.setItem(STORE, 'off'); } catch (e) { /* ignore */ }
      if (!quiet && this.game) this.game._status('🛸 Scrap crew recalled ([ deploys them again)');
      this._syncButtons();
    },

    _spawn(type) {
      const g = this.game, T = G.THREE, def = TYPES[type];
      const sp = g.ship.position;
      const pos = { x: sp.x + rnd(-6, 6), y: sp.y + rnd(2, 5), z: sp.z + rnd(-6, 6) };
      const bot = { id: type, type, ...def, pos, vel: { x: 0, y: 0, z: 0 }, t: 0, think: 0, phase: Math.random() * 6.28, state: 'dock', carry: [], target: null,
        msg: null, msgT: 0, stats: {}, spawnPos: { ...pos }, weldT: 0, cap: 22, orbit: Math.random() * 6.28 };
      const col = new T.Color(def.color), grp = new T.Group();
      const core = new T.Mesh(type === 'scientist' ? new T.SphereGeometry(1.0, 14, 10) : new T.OctahedronGeometry(1.1, 0),
        new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4, flatShading: true }));
      const ring = new T.Mesh(new T.TorusGeometry(1.7, 0.09, 8, 32), new T.MeshBasicMaterial({ color: col }));
      const halo = new T.Mesh(new T.SphereGeometry(2.0, 16, 12), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, blending: T.AdditiveBlending, depthWrite: false }));
      grp.add(core, ring, halo); grp.scale.setScalar(0.45);
      grp.position.set(pos.x, pos.y, pos.z); g.scene.add(grp);
      bot.mesh = grp; bot.ring = ring;
      if (type === 'scrap' || type === 'repair' || type === 'escort' || type === 'fabricator') {     // a thin beam to the ship / the target (gluon tether, weld beam, deflect zap)
        const line = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
          new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.7 }));
        line.frustumCulled = false; line.visible = false; g.scene.add(line); bot.beam = line;
      }
      const lab = document.createElement('div'); lab.className = 's3g-crewlabel'; lab.style.setProperty('--bot', def.color);
      const name = document.createElement('div'); name.className = 's3g-crewname'; name.textContent = def.emoji + ' ' + def.name;
      const info = document.createElement('div'); info.className = 's3g-crewinfo';
      const bub = document.createElement('div'); bub.className = 's3g-crewmsg'; bub.hidden = true;
      lab.append(bub, name, info); g.hud.root.appendChild(lab);
      bot.label = lab; bot.infoEl = info; bot.bubble = bub;
      this.bots.push(bot); return bot;
    },
    _remove(bot) {
      const i = this.bots.indexOf(bot); if (i < 0) return; this.bots.splice(i, 1);
      const g = this.game;
      if (this.onRemove) { try { this.onRemove(bot); } catch (e) { /* ignore */ } }
      if (bot.carry && bot.carry.length) this._deposit(bot, true);   // never lose what a bot is carrying
      if (bot.mesh && g) { g.scene.remove(bot.mesh); bot.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
      if (bot.beam && g) { g.scene.remove(bot.beam); bot.beam.geometry.dispose(); bot.beam.material.dispose(); }
      if (bot.label) bot.label.remove();
    },

    say(bot, text) {
      bot.msg = text; bot.msgT = 5; bot.bubble.textContent = text; bot.bubble.hidden = false;
      this.log.push({ bot: bot.type, text }); if (this.log.length > 100) this.log.shift();
      if (bot.type === 'scientist') this._panelNote(text);
    },
    _sci() { return this.bots.find(b => b.type === 'scientist'); },
    _sciSay(key, text) { if (this.seen[key]) return; this.seen[key] = 1; const s = this._sci(); if (s) this.say(s, text); },

    // ---------- main update (called from the wrapped GunRack.tick, so it pauses with the game) ----------
    update(dt) {
      const g = this.game; if (!g) return;
      this._watch(dt);
      if (!this.on || !this.bots.length || g.started === false) return;   // the crew works on its own while the game is running, never behind the start screen
      const W = G.World, V = G.V, SN = G.ScrapNet;
      const ship = { x: g.ship.position.x, y: g.ship.position.y, z: g.ship.position.z };
      for (const bot of [...this.bots]) {
        bot.t += dt; bot.phase += dt; bot.think -= dt;
        const thinkNow = bot.think <= 0; if (thinkNow) bot.think = 0.4;
        this['_' + bot.type](bot, dt, thinkNow, ship, W, V, SN, g);
        const damp = Math.exp(-1.2 * dt); bot.vel.x *= damp; bot.vel.y *= damp; bot.vel.z *= damp;
        const sp = Math.hypot(bot.vel.x, bot.vel.y, bot.vel.z); if (sp > bot.cap) { const k = bot.cap / sp; bot.vel.x *= k; bot.vel.y *= k; bot.vel.z *= k; }
        bot.pos.x += bot.vel.x * dt; bot.pos.y += bot.vel.y * dt; bot.pos.z += bot.vel.z * dt;
        const cp = g.camera.position, dc = Math.hypot(bot.pos.x - cp.x, bot.pos.y - cp.y, bot.pos.z - cp.z);
        if (dc < 5 && dc > 0) { const k = (5 - dc) / dc; bot.pos.x += (bot.pos.x - cp.x) * k; bot.pos.y += (bot.pos.y - cp.y) * k; bot.pos.z += (bot.pos.z - cp.z) * k; }
        const R = ((G.Config || G.C || {}).ARENA_RADIUS || 90) * 0.93, L = Math.hypot(bot.pos.x, bot.pos.y, bot.pos.z);
        if (L > R) { const k = R / L; bot.pos.x *= k; bot.pos.y *= k; bot.pos.z *= k; bot.vel.x *= -0.5; bot.vel.y *= -0.5; bot.vel.z *= -0.5; }
        bot.mesh.position.set(bot.pos.x, bot.pos.y, bot.pos.z);
        bot.ring.rotation.x += dt * 1.6; bot.ring.rotation.y += dt * 1.1;
        if (bot.msgT > 0) { bot.msgT -= dt; if (bot.msgT <= 0) bot.bubble.hidden = true; }
      }
      this._labels();
    },
    _go(bot, p, accel, dt) {            // steer toward a point, returns the distance
      const dx = p.x - bot.pos.x, dy = p.y - bot.pos.y, dz = p.z - bot.pos.z, L = Math.hypot(dx, dy, dz) || 1;
      bot.vel.x += dx / L * accel * dt; bot.vel.y += dy / L * accel * dt; bot.vel.z += dz / L * accel * dt; return L;
    },
    _beam(bot, a, b, on) {
      if (!bot.beam) return;
      bot.beam.visible = !!on; if (!on) return;
      const p = bot.beam.geometry.attributes.position;
      p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true;
    },
    _dock(bot, ship, dt, radius, speed, height) {   // wait in a lazy circle around the ship
      bot.orbit += dt * speed;
      this._go(bot, { x: ship.x + Math.cos(bot.orbit) * radius, y: ship.y + height + Math.sin(bot.orbit * 1.7) * 0.8, z: ship.z + Math.sin(bot.orbit) * radius }, 18, dt);
    },

    // ---------- 🔩 Scrap Bot ----------
    _scrap(bot, dt, think, ship, W, V, SN) {
      const CAP = 5; bot.cap = 30;
      if (bot.state === 'dock' || bot.state === 'out') {
        if (think && (!bot.target || W.atoms.indexOf(bot.target) < 0 || (bot.target.bonds && bot.target.bonds.length))) {
          bot.target = this._pickScrap(bot, ship, W);
          bot.state = bot.target ? 'out' : 'dock';
        }
        const a = bot.target;
        if (bot.state === 'out' && a) {
          const d = this._go(bot, a.pos, 46, dt);
          this._beam(bot, ship, bot.pos, true);
          if (d < 2.6) {
            const sym = a.symbol, metal = SN && SN.isMetal(sym);
            bot.carry.push({ symbol: sym, kind: 'atom' }); W.removeAtom(a); bot.target = null;
            this._stat(bot, 'grabbed');
            this.stats.grabbed = (this.stats.grabbed || 0) + 1;
            if (bot.carry.length >= CAP) bot.state = 'home'; else bot.state = 'dock';
            if (metal) this._sciSay('firstMetal', '🧑‍🔬 A METAL atom (' + sym + ')! That one can weld the ship.');
            else this._sciSay('firstNon', '🧑‍🔬 ' + sym + ' is a non-metal. It can sit in the hold but it can never repair the hull.');
          }
        } else {
          this._beam(bot, ship, bot.pos, false);
          if (bot.carry.length >= 2 && think) bot.state = 'home';      // nothing more to fetch, take what we have home
          else this._dock(bot, ship, dt, 7, 0.8, 3.5);
        }
      }
      if (bot.state === 'home') {
        const d = this._go(bot, { x: ship.x, y: ship.y + 1.2, z: ship.z }, 50, dt);
        this._beam(bot, ship, bot.pos, true);
        if (d < 3.6) { this._deposit(bot); bot.state = 'dock'; this._beam(bot, ship, bot.pos, false); }
      }
    },
    _pickScrap(bot, ship, W) {
      let best = null, bs = -Infinity;
      for (const a of W.atoms) {
        if (a.bonds && a.bonds.length) continue;
        const SN = G.ScrapNet, metal = SN && SN.isMetal(a.symbol);
        if (!a.debris && !metal) continue;                       // the player's own loose atoms are left alone, only debris and metal are scrap
        if (a.origin === 'player' && !a.debris) continue;
        const dS = dist(a.pos, ship), dB = dist(a.pos, bot.pos);
        if (dS > 85 || dB > 120) continue;
        let score = -dB * 0.5 - dS * 0.2 + (a.debris ? 40 : 0) + (metal ? 25 : 0);
        if (a.debris) { const toShip = { x: ship.x - a.pos.x, y: ship.y - a.pos.y, z: ship.z - a.pos.z }; const L = Math.hypot(toShip.x, toShip.y, toShip.z) || 1; if (a.vel.x * toShip.x / L + a.vel.y * toShip.y / L + a.vel.z * toShip.z / L > 2) score += 30; }   // heading for the ship: urgent
        if (score > bs) { bs = score; best = a; }
      }
      return best;
    },
    _deposit(bot, quiet) {
      const SN = G.ScrapNet; if (!bot.carry.length) return;
      let metal = 0; const syms = {};
      bot.carry.forEach(o => { const w = SN ? SN.Scrap.add(o) : 'other'; if (w === 'metal') metal++; syms[o.symbol] = (syms[o.symbol] || 0) + 1; });
      const n = bot.carry.length; bot.carry = [];
      this.stats.delivered += n; this.stats.deliveredMetal += metal; this._stat(bot, 'delivered', n);
      if (SN && SN._panelUpdate) SN._panelUpdate();
      if (!quiet) this.say(bot, '🔩 Home! ' + n + ' atom' + (n === 1 ? '' : 's') + ': ' + Object.keys(syms).map(s => s + '×' + syms[s]).join(' ') + ' (' + metal + ' metal for repairs)');
    },
    _stat(bot, k, n) { bot.stats[k] = (bot.stats[k] || 0) + (n == null ? 1 : n); return bot.stats[k]; },

    // ---------- 🔧 Repair Bot (METAL ONLY) ----------
    _repair(bot, dt, think, ship, W, V, SN) {
      bot.cap = 24; if (!SN) return;
      const hurt = SN.hull < SN.HULL.max;
      if (hurt && SN.Scrap.metalTotal > 0) {
        const d = this._go(bot, { x: ship.x, y: ship.y + 1.8, z: ship.z + 0.8 }, 40, dt);
        if (d < 3.2) {
          this._beam(bot, bot.pos, ship, true);
          bot.weldT -= dt;
          if (bot.weldT <= 0) {
            bot.weldT = 0.7;
            const used = SN.Scrap.useMetal(1);
            if (used) {
              const before = SN.hull; SN.hull = Math.min(SN.HULL.max, SN.hull + SN.HULL.perMetal);
              this.stats.welds++; this.stats.hullRestored += SN.hull - before; this._stat(bot, 'welds');
              SN._panelUpdate();
              if (this.game._status) this.game._status('🔧 Repair Bot welded with 1 metal atom: hull ' + SN.hull + '%');
              if (SN.hull >= SN.HULL.max) this.say(bot, '🔧 Hull 100%. Metal saved the day!');
            }
          }
        } else this._beam(bot, bot.pos, ship, false);
      } else {
        this._beam(bot, bot.pos, ship, false);
        this._dock(bot, ship, dt, 5, -0.6, 1.8);
        if (hurt && think) {                                  // hull hurt but nothing to weld with
          const now = bot.t;
          if (!bot.lastNag || now - bot.lastNag > 14) {
            bot.lastNag = now; this.stats.refused++;
            const non = SN.Scrap.nonMetalTotal;
            this.say(bot, non > 0 ? '🔧 I only weld with METAL. The ' + non + ' non-metal atoms in the hold are no use. Net or fetch metal!' : '🔧 No metal in the hold. Hull is ' + SN.hull + '%. Feed me iron, copper, aluminium!');
          }
        }
      }
    },

    // ---------- 🛡️ Escort Bot ----------
    _escort(bot, dt, think, ship, W, V, SN, g) {
      bot.cap = 30;
      if (think) {
        let best = null, bd = Infinity;
        for (const a of W.atoms) {
          if (!a.debris || a.deflected) continue;
          const d = dist(a.pos, ship); if (d > 55) continue;
          const dx = ship.x - a.pos.x, dy = ship.y - a.pos.y, dz = ship.z - a.pos.z, L = Math.hypot(dx, dy, dz) || 1;
          if ((a.vel.x * dx + a.vel.y * dy + a.vel.z * dz) / L < 1) continue;   // not heading our way
          if (d < bd) { bd = d; best = a; }
        }
        bot.target = best;
      }
      const a = bot.target;
      if (a && W.atoms.indexOf(a) >= 0 && a.debris) {
        const d = this._go(bot, a.pos, 60, dt);
        this._beam(bot, bot.pos, a.pos, d < 14);
        if (d < 3) {                                           // knock it away from the ship; it stays loose scrap for the Scrap Bot
          const away = V.norm({ x: a.pos.x - ship.x, y: a.pos.y - ship.y + 0.5, z: a.pos.z - ship.z });
          a.vel.x = away.x * 11; a.vel.y = away.y * 11; a.vel.z = away.z * 11; a.debris = false; a.deflected = true;
          a.flash = { color: '#66aaff', t: 0.6 };
          this.stats.deflected++; const n = this._stat(bot, 'deflected'); bot.target = null;
          if (n === 1 || n % 4 === 0) this.say(bot, '🛡️ Deflected ' + a.symbol + ' scrap! (' + n + ')');
        }
      } else {
        this._beam(bot, bot.pos, ship, false);
        const f = g._forward ? g._forward() : { x: 0, y: 0, z: -1 };
        bot.orbit += dt * 0.7;
        this._go(bot, { x: ship.x + f.x * 9 + Math.cos(bot.orbit) * 3, y: ship.y + f.y * 9 + 1 + Math.sin(bot.orbit * 1.3), z: ship.z + f.z * 9 + Math.sin(bot.orbit) * 3 }, 30, dt);
      }
    },

    // ---------- 🧑‍🔬 Scrapper Scientist ----------
    _scientist(bot, dt, think, ship, W, V, SN) {
      bot.cap = 12;
      this._dock(bot, ship, dt, 9, 0.25, 4.5);
      bot.nextTip = bot.nextTip == null ? 30 : bot.nextTip;
      bot.nextTip -= dt;
      if (bot.nextTip <= 0) {                                  // a short tip every 30 seconds, cycling the lessons
        bot.nextTip = 30;
        const L = this.lessons(), l = L[(bot.tipI = ((bot.tipI == null ? 0 : bot.tipI) + 1) % L.length)];
        this.say(bot, l.t + ': ' + l.b.split('. ')[0] + '.');
      }
    },

    // events the Scientist reacts to (hull damage and an empty hold)
    _watch(dt) {
      const SN = G.ScrapNet; if (!SN || !this.on) return;
      if (SN.hull < this.lastHull) {
        this._sciSay('firstHit', '🧑‍🔬 Ouch! A hit: hull ' + SN.hull + '%. Only METAL atoms repair it. My Repair Bot is on it if the hold has metal.');
        if (SN.hull <= 25) this._sciSay('low', '🧑‍🔬 Hull is below 25%! Fire the net (N) at debris or send the Scrap Bot for metal.');
      }
      this.lastHull = SN.hull;
    },

    _labels() {
      const g = this.game, cam = g.camera, w = g.renderer.domElement.clientWidth, h = g.renderer.domElement.clientHeight;
      const T = G.THREE, v = this._v || (this._v = new T.Vector3());
      for (const bot of this.bots) {
        v.set(bot.pos.x, bot.pos.y + 2.2, bot.pos.z).project(cam);
        const d = cam.position.distanceTo(bot.mesh.position);
        const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && d < 150;
        bot.label.style.display = vis ? '' : 'none'; if (!vis) continue;
        bot.label.style.transform = 'translate(' + ((v.x * 0.5 + 0.5) * w).toFixed(0) + 'px,' + ((-v.y * 0.5 + 0.5) * h).toFixed(0) + 'px) translate(-50%,-100%)';
        bot.label.style.opacity = String(Math.max(0.4, Math.min(1, 1.7 - d / 90)));
        bot.infoEl.textContent = this._info(bot);
      }
    },
    _info(bot) {
      const s = bot.stats, f = this['_info_' + bot.type];
      if (f) return f.call(this, bot);
      switch (bot.type) {
        case 'scrap': return (bot.state === 'home' ? 'flying home ' : bot.state === 'out' ? 'fetching ' : 'ready ') + '· carry ' + bot.carry.length + ' · delivered ' + (s.delivered || 0);
        case 'repair': return 'welds ' + (s.welds || 0) + ' · metal only';
        case 'escort': return 'deflected ' + (s.deflected || 0);
        case 'scientist': return 'lesson ' + (this.lessonIdx + 1) + '/' + this.lessons().length + ' (key ])';
      }
      return '';
    },

    // ---------- the Scientist panel ----------
    openPanel(v) { this.panelOpen = v == null ? true : !!v; if (this.panel) this.panel.hidden = !this.panelOpen; this._panelFill(); this.layout(); this._syncButtons(); },
    togglePanel() { this.openPanel(!this.panelOpen); },
    nextLesson(d, open) {
      const n = this.lessons().length; this.lessonIdx = (this.lessonIdx + (d || 1) + n) % n;
      if (open && !this.panelOpen) this.openPanel(true); else this._panelFill();
    },
    _panelNote(text) { if (this.panel && this.noteEl) this.noteEl.textContent = text; },
    _panelFill() {
      if (!this.panel) return;
      const L = this.lessons(), l = L[this.lessonIdx];
      this.titleEl.textContent = l.t; this.bodyEl.textContent = l.b;
      this.pageEl.textContent = (this.lessonIdx + 1) + ' / ' + L.length;
      this.dotsEl.textContent = L.map((_, i) => i === this.lessonIdx ? '●' : '○').join('');
      const SN = G.ScrapNet, S = this.stats;
      this.reportEl.textContent = '📋 REPORT  hull ' + (SN ? SN.hull : '?') + '%  ·  metal ' + (SN ? SN.Scrap.metalTotal : '?') + '  ·  delivered ' + S.delivered + '  ·  welds ' + S.welds + '  ·  deflected ' + S.deflected + (this.on ? '' : '  ·  crew recalled');
    },
    _ui() {
      const g = this.game, h = g.hud;
      const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
      const p = el('div', 's3g-panel s3g-crewpanel'); p.id = 's3g-crew-panel'; p.hidden = true;
      p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Scrapper Scientist');
      const head = el('div', 's3g-crewhead'); head.append(el('span', '', '🧑‍🔬 SCRAPPER SCIENTIST'));
      const x = el('button', 's3g-crewx', '✕'); x.type = 'button'; x.title = 'Close (key ])'; x.addEventListener('click', () => this.openPanel(false)); head.appendChild(x);
      this.titleEl = el('div', 's3g-crewtitle'); this.bodyEl = el('div', 's3g-crewbody');
      this.noteEl = el('div', 's3g-crewnote'); this.reportEl = el('div', 's3g-crewreport');
      const nav = el('div', 's3g-crewnav');
      const prev = el('button', 's3g-crewbtn', '◀'); prev.type = 'button'; prev.title = 'Previous lesson'; prev.addEventListener('click', () => this.nextLesson(-1));
      const next = el('button', 's3g-crewbtn', '▶'); next.type = 'button'; next.title = 'Next lesson (key \\)'; next.addEventListener('click', () => this.nextLesson(1));
      this.pageEl = el('span', 's3g-crewpage'); this.dotsEl = el('div', 's3g-crewdots');
      const tog = el('button', 's3g-crewbtn', '🛸 Crew'); tog.type = 'button'; tog.title = 'Deploy or recall the crew (key [)'; tog.addEventListener('click', () => { this.toggle(); this._panelFill(); });
      nav.append(prev, this.pageEl, next, tog);
      p.append(head, this.titleEl, this.bodyEl, nav, this.dotsEl, this.noteEl, this.reportEl);
      ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach(t => p.addEventListener(t, e => e.stopPropagation(), { passive: true }));
      h.root.appendChild(p); this.panel = p;
      // two buttons next to the others at the top right
      const bar = h.root.querySelector('.s3g-actions');
      const mk = (text, title, fn) => { const b = el('button', 's3g-btn', text); b.type = 'button'; b.title = title; b.dataset.explain = b.dataset.rxplanation = title; b.addEventListener('click', fn); return b; };
      this.buttons.crew = mk('🛸 Crew', 'Deploy or recall the scrap crew: Scrap Bot, Repair Bot, Escort Bot and the Scrapper Scientist (key [).', () => this.toggle());
      this.buttons.sci = mk('🧑‍🔬 Scientist', 'Open the Scrapper Scientist. He explains the scrap net, metal only repair and every bot (key ]).', () => this.togglePanel());
      if (bar) bar.insertBefore(this.buttons.crew, bar.firstChild), bar.insertBefore(this.buttons.sci, bar.firstChild);
      this._panelFill();
      setInterval(() => { if (this.panelOpen) this._panelFill(); this.layout(); }, 500);
    },
    // stack the right-hand panels under each other: hull panel, parts panel, Scientist panel
    layout() {
      const p = this.panel; if (!p) return;
      if (window.innerWidth <= 900 || window.innerHeight <= 520) { p.style.top = ''; p.style.maxHeight = ''; return; }     // small screens: the stylesheet puts it at the bottom
      let top = 84; let hp = document.getElementById('s3g-hull-panel'); if (hp && hp.hidden) hp = document.getElementById('s3g-hull-chip'); if (hp && !hp.hidden) top = Math.round(hp.getBoundingClientRect().bottom) + 6;
      const pp = document.getElementById('s3g-parts-panel');
      if (pp && !pp.hidden) { pp.style.top = top + 'px'; top = Math.round(pp.getBoundingClientRect().bottom) + 6; }
      p.style.top = top + 'px'; p.style.maxHeight = 'calc(100% - ' + (top + 70) + 'px)';
    },
    _syncButtons() {
      if (this.buttons.crew) { this.buttons.crew.classList.toggle('active', this.on); this.buttons.crew.textContent = this.on ? '🛸 Crew ✓' : '🛸 Crew'; }
      if (this.buttons.sci) this.buttons.sci.classList.toggle('active', this.panelOpen);
    },
    _wrapHelp() {                                              // add the new keys to the in-game help list (H), also after it is rebuilt
      const Gm = G.Game; if (!Gm || !Gm._fillHelp) return;
      const orig = Gm._fillHelp, self = this;
      Gm._fillHelp = function () {
        const r = orig.apply(this, arguments);
        try {
          const list = this.hud && this.hud.helpList; if (!list) return r;
          [['[ · ]  · \\', 'scrap crew: [ deploys / recalls the 🔩 🔧 🛡️ 🧰 🧑‍🔬 crew · ] opens the Scrapper Scientist · \\ next lesson'],
           ['🕸️ N · 🔧 U', 'scrap net gun (half the speed of light) · repair with METAL atoms only']].concat(self.helpRows || []).forEach(([k, v]) => {
            const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; list.append(dt, dd);
          });
        } catch (e) { /* help stays as it was */ }
        return r;
      };
      try { Gm._fillHelp(); } catch (e) { /* ignore */ }
    },
    _css() {
      const s = document.createElement('style'); s.id = 's3g-crew-css';
      s.textContent = [
        '.s3g-crewlabel{position:absolute;left:0;top:0;pointer-events:none;text-align:center;white-space:nowrap;will-change:transform}',
        '.s3g-crewname{font-size:11px;font-weight:bold;color:var(--bot);text-shadow:0 0 6px var(--bot),0 0 2px #000}',
        '.s3g-crewinfo{font-size:9px;color:#d8ffe0;text-shadow:0 0 3px #000}',
        '.s3g-crewmsg{display:inline-block;max-width:300px;white-space:normal;margin-bottom:3px;padding:3px 7px;font-size:10px;line-height:1.3;color:var(--bot);background:rgba(0,0,0,.75);border:1px solid var(--bot);border-radius:6px}',
        '.s3g-crewmsg[hidden]{display:none}',
        '.s3g-crewpanel{position:absolute;right:12px;top:250px;width:min(300px,46vw);max-height:calc(100% - 330px);overflow:auto;box-sizing:border-box;padding:8px 10px;background:rgba(0,12,4,.9);border:2px solid #fff;border-radius:6px;box-shadow:0 0 14px rgba(255,255,255,.35);font:11px/1.45 "Courier New",monospace;color:#cfe;z-index:31}',
        '.s3g-crewpanel[hidden]{display:none}',
        '.s3g-crewhead{display:flex;justify-content:space-between;align-items:center;color:#fff;font-weight:bold;letter-spacing:1px;margin-bottom:5px}',
        '.s3g-crewx{background:none;border:1px solid #fff;color:#fff;border-radius:3px;cursor:pointer;font:inherit;padding:0 6px}',
        '.s3g-crewtitle{color:#ffcc00;font-weight:bold;margin:4px 0 3px;text-shadow:0 0 6px #ffcc00}',
        '.s3g-crewbody{color:#d8ffe0;min-height:70px}',
        '.s3g-crewnav{display:flex;align-items:center;gap:6px;margin-top:6px}',
        '.s3g-crewbtn{background:rgba(0,34,0,.85);color:#00ff41;border:2px solid #00ff41;border-radius:4px;padding:3px 8px;font:bold 11px "Courier New",monospace;cursor:pointer}',
        '.s3g-crewbtn:hover{background:#00ff41;color:#001100}',
        '.s3g-crewpage{color:#9fd;flex:1;text-align:center}',
        '.s3g-crewdots{color:#00ff41;letter-spacing:1px;text-align:center;margin-top:4px;font-size:9px}',
        '.s3g-crewnote{margin-top:5px;color:#66aaff;border-top:1px dashed #1c5;padding-top:4px;min-height:14px}',
        '.s3g-crewreport{margin-top:4px;color:#ffcc66;font-size:10px}',
        '@media (max-width:900px),(max-height:520px){.s3g-crewpanel{top:auto;bottom:62px;right:8px;width:min(260px,60vw);max-height:44vh;font-size:10px}}'
      ].join('\n');
      document.head.appendChild(s);
    },

    debugState() {
      const SN = G.ScrapNet;
      return { on: this.on, panelOpen: this.panelOpen, lesson: this.lessonIdx, lessons: this.lessons().length, stats: { ...this.stats }, hull: SN && SN.hull,
        metal: SN && SN.Scrap.metalTotal, nonMetal: SN && SN.Scrap.nonMetalTotal, log: this.log.slice(-20),
        bots: this.bots.map(b => ({ type: b.type, state: b.state, carry: b.carry.length, stats: { ...b.stats }, pos: { ...b.pos }, inScene: !!(b.mesh && b.mesh.parent), msg: b.msg })) };
    }
  };
  G.Crew = Crew;

  function hook() {
    if (!G.GunRack || !G.Game || !G.Game.ship || !G.Game.hud || !G.World || !G.ScrapNet || !G.ScrapNet.ready) return setTimeout(hook, 200);
    Crew.init(G.Game);
    const tick = G.GunRack.tick;
    G.GunRack.tick = function (game, dt) { tick.call(this, game, dt); try { Crew.update(dt); } catch (e) { console.error('crew:', e); } };
  }
  hook();
})();
