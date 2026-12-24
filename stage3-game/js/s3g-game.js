/* ============================================
   🚀 CHEMVENTUR STAGE 3 GAME - 3D GAME (three.js renderer, ship, guns, HUD)
   ============================================
   Public:  CHEMVENTUR.Stage3Game.boot(container) -> Promise
            .pause() / .resume() / .destroy()
            .identify()            "What did I build?"
            .fireC2C()             c2c tone gun series
            .debug                 test hooks (see README-STAGE3-GAME.md)
   three.js is loaded with dynamic import() from a pinned CDN URL.
   ============================================ */

(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const V = G.V, C = G.Config, W = G.World, A = G.Audio, El = G.Elements;

  let THREE = null;

  async function loadThree() {
    if (THREE) return THREE;
    let lastErr = null;
    for (const url of C.THREE_URLS) {
      try { THREE = await import(url); G.threeUrl = url; G.THREE = THREE; return THREE; } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('three.js failed to load');
  }

  // ---------- small DOM helper (textContent only) ----------
  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'className') n.className = v;
      else n.setAttribute(k, v === true ? '' : String(v));
    }
    (kids || []).forEach(c => c && n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return n;
  }

  const GUNS = [
    // Rud's number keys: 1 proton · 2 neutron · 3 electron · 4 rain options · 5 shotgun · 6 atom · 7 sound (c2c) · 8 annihilator · 9 gravity · 0 time
    { id: 'proton', key: '1', label: 'p⁺ SHOT', icon: '🔴', info: 'proton shotgun' },     // shotgun1proton (s3g-pne.js)
    { id: 'neutron', key: '2', label: 'n SHOT', icon: '⚪', info: 'neutron shotgun' },     // SHOTGUN2neutron (s3g-pne.js)
    { id: 'electron', key: '3', label: '⚡ ELECTRO', icon: '⚡', info: 'electron gun' },  // Electrogun (s3g-pne.js)
    { id: 'rain', key: '4', label: 'RAIN', icon: '🌧️', info: 'rain gun with rain options: shoots a rain of particles ahead (right-click or hold the button = options: what rains, rain on / off). M still switches the sky rain' },
    { id: 'shotgun', key: '5', label: 'SHOT', icon: '💥', info: 'shotgun' },
    { id: 'atom', key: '6', label: 'ATOM', icon: '⚛️', info: 'atom gun (wheel = element)' },
    { id: 'c2c', key: '7', label: 'c2c', icon: '🎵', info: 'sound gun: the c2c tone gun (notes bond / break atoms). Kept as it is until we talk about the sound gun' },
    { id: 'anti', key: '8', label: 'ANNIHIL', icon: '🌀', info: 'annihilator gun: antimatter shot that destroys the atom it hits (and breaks it off its molecule)' },
    { id: 'grav', key: '9', label: 'GRAV', icon: '🌍', info: 'gravity gun' },
    { id: 'time', key: '0', label: 'TIME', icon: '⏳', info: 'time gun: a bubble that slows things around it and gently rewinds them' },
    // kept guns without a number key (nothing removed): chaos shotgun moved from 5 to ], mix shotgun stays on the key left of 1, scrap net stays on N
    { id: 'chaos', key: ']', label: 'CHAOS', icon: '🎲', info: 'chaos shotgun: random parts from stages 0 to 3 (strings, anti-strings, protons, neutrons, electrons, atoms, molecules, gravity orbs, single notes). Small ones do little, rare ones open a black hole or quantum tunnel, some cause reality glitches' },
    { id: 'shotgun5', key: '`', label: '✳ MIX', icon: '✳️', info: 'mix shotgun: random strings, protons, neutrons, charges, light and sound rings (key ` left of 1; same pellets and power as guns 1 and 2)' },   // s3g-pne.js
    { id: 'net', key: 'N', label: 'NET', icon: '🕸️', info: 'scrap net gun: big gluon nets at half the speed of light catch scrap and anything coming (s3g-scrapnet.js)' }
  ];

  const TARGETS = [
    { name: 'Hydrogen', formula: 'H2' },
    { name: 'Water', formula: 'H2O' },
    { name: 'Methane', formula: 'CH4' },
    { name: 'Ammonia', formula: 'H3N' },
    { name: 'Hydrogen chloride', formula: 'ClH' },
    { name: 'Carbon dioxide', formula: 'CO2' },
    { name: 'Hydrogen peroxide', formula: 'H2O2' },
    { name: 'Ethanol', formula: 'C2H6O' }
  ];

  const RAIN = ['water', 'methane', 'ammonia', 'carbon dioxide', 'methanol', 'ethanol', 'formaldehyde', 'acetylene', 'hydrogen cyanide', 'benzene'];

  const Game = {
    booted: false, paused: false, started: false,
    container: null, renderer: null, scene: null, camera: null,
    ship: null, shipVel: null, yaw: 0, pitch: 0,
    keys: new Set(),
    mouse: { x: 0, y: 0, ndcX: 0, ndcY: 0, has: false, fireHeld: false, steer: false, lastX: 0, lastY: 0 },
    touch: { joy: null, steer: null, fire: false },
    gun: 'atom', timeScale: 1, timeRev: false, hist: [], histT: 0, elementIdx: 1, c2cMode: 'chromatic', slow: 0,
    seq: null, seqId: 0, seqWaiters: [], sequences: [],
    fireCooldown: 0, score: 0, targetIdx: 0, targetTimer: 0,
    rainOn: true, rainTimer: 2, rainBusy: false,
    last: 0, fps: 0, fpsAcc: 0, fpsFrames: 0, hudTimer: 0,
    meshes: new Map(),
    lastIdentify: null,
    _raf: 0,

    // ================= BOOT =================
    async boot(container, opts) {
      if (this.booted) return this;
      opts = opts || {};
      this.container = container || document.body;
      this.container.classList.add('s3g-root');
      this._buildHud();
      this._status('Loading three.js…');
      try {
        await loadThree();
      } catch (e) {
        this._status('❌ three.js could not load (offline / CDN blocked): ' + e.message, 'error');
        throw e;
      }
      this._initScene();
      this._bindWorld();
      if (G.Discovery) G.Discovery.attach(this);
      if (G.Bots) G.Bots.attach(this);
      if (G.PNE) G.PNE.attach(this);
      if (G.Grid) G.Grid.attach(this);
      if (G.Steering) G.Steering.attach(this);   // steering modes: Classic (default), Cessna, Gamepad; options window (O)
      if (G.Ctx) G.Ctx.attach(this);             // long-press / right-click options on every button: js/s3g-ctxmenu.js
      if (G.Extras) G.Extras.attach(this);       // spectrum + similar molecules in the data window: js/s3g-extras.js
      if (G.Camera) G.Camera.attach(this);       // camera ingredient reader: js/s3g-camera.js
      if (G.Net) G.Net.attach(this);             // multiplayer preview (off by default) and the capital R glue: js/s3g-net.js
      if (G.Stages) G.Stages.attach(this);       // opening screen: stage selector
      if (G.Readers) G.Readers.attach(this);     // 📷 readers: QR / barcode / ingredient text from the camera -> molecules (js/s3g-readers.js)
      if (G.GunOpts) G.GunOpts.attach(this);     // right-click / long-press on a gun button = its options window, player level (js/s3g-gunopts.js)
      if (G.Keys) { G.Keys.attach(this); G.Keys.on('change', () => this._relabel()); this._relabel(); }   // keyboard layer: bindings, labels, keyboard options window
      this._bindInput();
      this._spawnStartAtoms();
      this.booted = true;
      this.last = performance.now();
      const loop = (t) => { this._raf = requestAnimationFrame(loop); this._frame(t); };
      this._raf = requestAnimationFrame(loop);
      this._status('Ready. Press ▶ START (or click) to unlock sound.');
      if (opts.autostart) this.start();
      return this;
    },

    start() {
      this.started = true;
      A.unlock();
      if (this.hud) this.hud.startOverlay.hidden = true;
      const L = (id) => (G.Keys ? G.Keys.labelFor(id) : '?');
      this._status('🚀 Go! ' + L('gunProton') + ' p⁺ shotgun ' + L('gunNeutron') + ' n shotgun ' + L('gunElectron') + ' ⚡ electro ' + L('gunRain') + ' 🌧️ rain ' + L('gunShotgun') + ' SHOT ' + L('gunAtom') + ' ATOM ' + L('gunC2c') + ' 🎵 sound ' + L('gunChaos') + ' CHAOS ' + L('gunMix') + ' mix ' + L('gunAnti') + ' ANTI ' + L('gunGrav') + ' GRAV ' + L('gunTime') + ' TIME · ' + L('identify') + ' = identify · ' + L('grid') + ' = grid');
    },

    pause() { this.paused = true; },
    resume() { this.paused = false; this.last = performance.now(); },

    destroy() {
      cancelAnimationFrame(this._raf);
      if (G.Bots) G.Bots.removeAll();
      W.reset();
      if (G.Chaos) G.Chaos.reset();
      if (this.renderer) { this.renderer.dispose(); this.renderer.domElement.remove(); }
      if (this.hud) this.hud.root.remove();
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('resize', this._onResize);
      this.booted = false;
    },

    // ================= SCENE =================
    _initScene() {
      const T = THREE;
      const r = new T.WebGLRenderer({ antialias: true });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.setClearColor(0x000a03, 1);
      this.renderer = r;
      r.domElement.className = 's3g-canvas';
      this.container.insertBefore(r.domElement, this.container.firstChild);

      const scene = new T.Scene();
      scene.fog = new T.FogExp2(0x000a03, 0.0065);
      this.scene = scene;
      this.camera = new T.PerspectiveCamera(70, 1, 0.1, 1200);

      scene.add(new T.AmbientLight(0x88ffaa, 0.55));
      const sun = new T.DirectionalLight(0xffffff, 1.2);
      sun.position.set(40, 80, 30);
      scene.add(sun);
      this.shipLight = new T.PointLight(0x00ff41, 30, 40, 1.6);
      scene.add(this.shipLight);

      // stars
      const n = 1600, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const u = V.randUnit(), d = 260 + Math.random() * 200;
        pos[i * 3] = u.x * d; pos[i * 3 + 1] = u.y * d; pos[i * 3 + 2] = u.z * d;
      }
      const sg = new T.BufferGeometry();
      sg.setAttribute('position', new T.BufferAttribute(pos, 3));
      scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0x9bffb5, size: 1.4, sizeAttenuation: true, fog: false })));

      // arena boundary + neon grid
      const R = C.ARENA_RADIUS;
      const wire = new T.LineSegments(new T.WireframeGeometry(new T.IcosahedronGeometry(R, 2)),
        new T.LineBasicMaterial({ color: 0x00ff41, transparent: true, opacity: 0.12 }));
      scene.add(wire);
      const grid = new T.GridHelper(R * 2, 36, 0x00ff41, 0x004d14);
      grid.position.y = -R * 0.75;
      grid.material.transparent = true; grid.material.opacity = 0.35;
      scene.add(grid);

      // shared geometries
      this.geo = {
        sphere: new T.SphereGeometry(1, 22, 16),
        lowSphere: new T.SphereGeometry(1, 12, 8),
        cyl: new T.CylinderGeometry(1, 1, 1, 10, 1)
      };
      this.bondMats = {
        1: new T.MeshStandardMaterial({ color: 0x00ff41, emissive: 0x00ff41, emissiveIntensity: 0.5, roughness: 0.4 }),
        2: new T.MeshStandardMaterial({ color: 0xffff00, emissive: 0xffff00, emissiveIntensity: 0.5, roughness: 0.4 }),
        3: new T.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.5, roughness: 0.4 })
      };

      // ship
      const ship = new T.Group();
      const hullMat = new T.MeshStandardMaterial({ color: 0x0a3d1a, emissive: 0x00ff41, emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.35 });
      const hullGeo = new T.ConeGeometry(0.95, 3.4, 4);
      hullGeo.rotateX(-Math.PI / 2);         // tip points to -Z (forward)
      const hull = new T.Mesh(hullGeo, hullMat);
      ship.add(hull);
      ship.add(new T.LineSegments(new T.EdgesGeometry(hullGeo), new T.LineBasicMaterial({ color: 0x00ff41 })));
      const wingGeo = new T.BoxGeometry(4.2, 0.12, 1.1);
      const wing = new T.Mesh(wingGeo, hullMat);
      wing.position.set(0, -0.15, 0.7);
      ship.add(wing);
      const wingEdges = new T.LineSegments(new T.EdgesGeometry(wingGeo), new T.LineBasicMaterial({ color: 0x00ffff }));
      wingEdges.position.copy(wing.position);
      ship.add(wingEdges);
      const engine = new T.Mesh(this.geo.lowSphere, new T.MeshBasicMaterial({ color: 0x00ffff }));
      engine.scale.setScalar(0.38);
      engine.position.set(0, 0, 1.75);
      ship.add(engine);
      this.engine = engine;
      ship.position.set(0, 0, 45);
      scene.add(ship);
      this.ship = ship;
      this.shipVel = new T.Vector3();
      this.raycaster = new T.Raycaster();

      this.camera.position.set(0, 3, 56);
      this._onResize = () => this._resize();
      window.addEventListener('resize', this._onResize);
      this._resize();
    },

    _resize() {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h, false);
      this.renderer.domElement.style.width = w + 'px';
      this.renderer.domElement.style.height = h + 'px';
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    },

    // ================= WORLD <-> MESHES =================
    _bindWorld() {
      const T = THREE;
      W.on((type, d) => {
        if (type === 'atomAdded') {
          const m = new T.Mesh(this.geo.sphere, new T.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.12, roughness: 0.35, metalness: 0.05 }));
          m.scale.setScalar(d.r);
          d.mesh = m;
          this.scene.add(m);
        } else if (type === 'atomRemoved') {
          if (d.mesh) { this.scene.remove(d.mesh); d.mesh.material.dispose(); d.mesh = null; }
        } else if (type === 'bondAdded' || type === 'bondChanged') {
          if (!d.mesh) { d.mesh = new T.Mesh(this.geo.cyl, this.bondMats[d.order]); this.scene.add(d.mesh); }
          d.mesh.material = this.bondMats[d.order];
          if (type === 'bondAdded' && this.started) A.blip(660 + 110 * d.order, 0.06, 'sine', 0.12);
        } else if (type === 'bondRemoved') {
          if (d.mesh) { this.scene.remove(d.mesh); d.mesh = null; }
        } else if (type === 'projAdded') {
          const color = new T.Color(d.color);
          const m = new T.Mesh(this.geo.lowSphere, new T.MeshBasicMaterial({ color }));
          m.scale.setScalar(d.r);
          if (d.kind === 'dot') {
            const halo = new T.Mesh(this.geo.lowSphere, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false }));
            halo.scale.setScalar(2.1);
            m.add(halo);
          } else {
            m.scale.set(d.r, d.r, d.r * 3.5);
          }
          m.position.set(d.pos.x, d.pos.y, d.pos.z);
          if (d.kind !== 'dot') m.lookAt(d.pos.x + d.vel.x, d.pos.y + d.vel.y, d.pos.z + d.vel.z);
          d.mesh = m;
          this.scene.add(m);
        } else if (type === 'projRemoved') {
          if (d.mesh) { this.scene.remove(d.mesh); d.mesh.traverse(o => o.material && o.material.dispose()); d.mesh = null; }
        } else if (type === 'collect') {
          if (this.started) A.blip(1320, 0.05, 'square', 0.06);
          this.score += 1;
        }
      });
    },

    _syncMeshes() {
      const T = THREE;
      const up = this._up || (this._up = new T.Vector3(0, 1, 0));
      const dir = this._dir || (this._dir = new T.Vector3());
      const tmpC = this._tmpC || (this._tmpC = new T.Color());
      for (const a of W.atoms) {
        const m = a.mesh; if (!m) continue;
        m.position.set(a.pos.x, a.pos.y, a.pos.z);
        if (a.flash) { m.material.emissive.set(a.flash.color); m.material.emissiveIntensity = 0.5 + a.flash.t; }
        else { m.material.emissive.copy(tmpC.set(a.color)); m.material.emissiveIntensity = 0.12 + Math.min(1, a.energy) * 0.6; }
      }
      for (const b of W.bonds) {
        const m = b.mesh; if (!m) continue;
        dir.set(b.b.pos.x - b.a.pos.x, b.b.pos.y - b.a.pos.y, b.b.pos.z - b.a.pos.z);
        const L = dir.length() || 0.001;
        m.position.set((b.a.pos.x + b.b.pos.x) / 2, (b.a.pos.y + b.b.pos.y) / 2, (b.a.pos.z + b.b.pos.z) / 2);
        m.quaternion.setFromUnitVectors(up, dir.multiplyScalar(1 / L));
        const rad = 0.16 + 0.08 * (b.order - 1);
        m.scale.set(rad, L, rad);
      }
      for (const p of W.projectiles) if (p.mesh) p.mesh.position.set(p.pos.x, p.pos.y, p.pos.z);
    },

    _spawnStartAtoms() {
      const pick = () => {
        const r = Math.random();
        return r < 0.45 ? 'H' : r < 0.65 ? 'C' : r < 0.8 ? 'O' : r < 0.9 ? 'N' : ['Cl', 'S', 'P', 'F'][Math.floor(Math.random() * 4)];
      };
      for (let i = 0; i < C.START_ATOMS; i++) {
        const p = V.scale(V.randUnit(), 15 + Math.random() * (C.ARENA_RADIUS * 0.75));
        W.spawnAtom(pick(), p, V.scale(V.randUnit(), Math.random() * 2), 'world');
      }
    },

    // ================= SHIP / AIM =================
    _forward() { return new THREE.Vector3(0, 0, -1).applyQuaternion(this.ship.quaternion); },
    _nose() { return this.ship.position.clone().add(this._forward().multiplyScalar(2.2)); },

    _aimDir() {
      const nose = this._nose();
      if (this.mouse.has && !this.touchMode) {
        this.raycaster.setFromCamera({ x: this.mouse.ndcX, y: this.mouse.ndcY }, this.camera);
        const target = this.raycaster.ray.origin.clone().add(this.raycaster.ray.direction.clone().multiplyScalar(70));
        const d = target.sub(nose).normalize();
        if (d.dot(this._forward()) > 0.2) return d;    // never shoot backwards into the camera
      }
      return this._forward();
    },

    // fallback only if js/s3g-steering.js is missing: the original keyboard / pad steering
    _classicCommand() {
      const t = this.touch, n = (b) => (b ? 1 : 0), h = (id) => this.held(id);
      const cmd = { attitude: 'euler', move: { x: n(h('moveRight')) - n(h('moveLeft')), y: n(h('moveUp')) - n(h('moveDown')), z: n(h('moveBack')) - n(h('moveForward')) },
        yawRate: n(h('turnRight')) - n(h('turnLeft')), pitchRate: n(h('pitchUp')) - n(h('pitchDown')), yawDelta: 0, pitchDelta: 0 };
      if (t.pad) { cmd.yawRate += t.pad.x; cmd.pitchRate -= t.pad.y; }
      if (t.steer) { cmd.yawDelta = t.steer.dx * 0.004; cmd.pitchDelta = -t.steer.dy * 0.004; t.steer.dx = t.steer.dy = 0; }
      if (t.joy) { cmd.move.x += t.joy.x; cmd.move.z += t.joy.y; }
      if (t.move) { cmd.move.x += t.move.x; cmd.move.z += t.move.y; }
      return cmd;
    },

    _updateShip(dt) {
      // all steering goes through one normalized command (see js/s3g-steering.js); Classic = the original behaviour
      const S = G.Steering, cmd = S ? S.command(this, dt) : this._classicCommand();
      if (cmd.attitude === 'quat') { S.fly(this, cmd, dt); return; }
      const turn = C.SHIP_TURN * dt;
      this.yaw -= cmd.yawRate * turn + cmd.yawDelta;
      this.pitch += cmd.pitchRate * turn + cmd.pitchDelta;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));
      this.ship.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));

      const local = new THREE.Vector3(cmd.move.x, cmd.move.y, cmd.move.z);
      if (local.lengthSq() > 1) local.normalize();
      this.shipVel.add(local.applyQuaternion(this.ship.quaternion).multiplyScalar(C.SHIP_ACCEL * dt));
      this.shipVel.multiplyScalar(Math.exp(-1.1 * dt));
      if (this.shipVel.length() > C.SHIP_MAX_SPEED) this.shipVel.setLength(C.SHIP_MAX_SPEED);
      this.ship.position.addScaledVector(this.shipVel, dt);
      const R = C.ARENA_RADIUS * 0.97;
      if (this.ship.position.length() > R) { this.ship.position.setLength(R); this.shipVel.multiplyScalar(-0.3); }

      const thrusting = local.lengthSq() > 0.01;
      this.engine.scale.setScalar(thrusting ? 0.5 + Math.random() * 0.15 : 0.32);
      this.shipLight.position.copy(this.ship.position);

      // chase camera
      const off = new THREE.Vector3(0, 2.8, 9.5).applyQuaternion(this.ship.quaternion);
      const want = this.ship.position.clone().add(off);
      this.camera.position.lerp(want, 1 - Math.exp(-dt * 7));
      this.camera.lookAt(this.ship.position.clone().add(this._forward().multiplyScalar(10)));
    },

    // ================= TIME SPEED (top-middle toggle): x1 -> x0.25 -> x2 -> backwards =================
    cycleTime() {
      let label;
      if (this.timeRev) { this.timeRev = false; this.timeScale = 1; label = '×1'; }
      else if (this.timeScale === 1) { this.timeScale = 0.25; label = '×0.25'; }
      else if (this.timeScale === 0.25) { this.timeScale = 2; label = '×2'; }
      else if (this.hist.length > 5) { this.timeRev = true; this.timeScale = 1; label = '⏪'; }
      else { this.timeScale = 1; label = '×1'; }
      this._timeLabel(label);
      this._status('⏱ Time ' + (this.timeRev ? 'is running BACKWARDS' : 'speed ' + label));
    },
    _timeLabel(label) { if (this.hud && this.hud.timeBtn) this.hud.timeBtn.textContent = '⏱ ' + label; },
    _record(dt) {
      this.histT += dt;
      if (this.histT < 1 / 30) return;
      this.histT = 0;
      this.hist.push(W.atoms.map(a => [a, a.pos.x, a.pos.y, a.pos.z, a.vel.x, a.vel.y, a.vel.z]));
      if (this.hist.length > 150) this.hist.shift();
    },
    _rewind(dt) {
      const n = Math.max(1, Math.round(dt * 30 * 1.5));
      let snap = null;
      for (let i = 0; i < n && this.hist.length; i++) snap = this.hist.pop();
      if (snap) {
        const alive = new Set(W.atoms);
        for (const e of snap) {
          const a = e[0]; if (!alive.has(a)) continue;
          a.pos.x = e[1]; a.pos.y = e[2]; a.pos.z = e[3]; a.vel.x = e[4]; a.vel.y = e[5]; a.vel.z = e[6];
        }
      }
      if (!this.hist.length) { this.timeRev = false; this.timeScale = 1; this._timeLabel('×1'); this._status('⏪ Back to the start of the recording. Time runs forward again'); }
    },

    // ================= GUNS =================
    selectGun(id) {
      if (!GUNS.find(g => g.id === id)) return;
      this.gun = id;
      this._hudNow();
    },

    toggleC2CMode() {
      this.c2cMode = this.c2cMode === 'chromatic' ? 'major' : 'chromatic';
      this._status('🎵 ' + G.C2C.MODES[this.c2cMode].label + (this.c2cMode === 'chromatic' ? ': 13 shots C→C (chromatic)' : ': 8 shots C→C (major)'));
      this._hudNow();
    },

    cycleElement(d) {
      const n = C.PALETTE.length;
      this.elementIdx = (this.elementIdx + d + n) % n;
      this._hudNow();
    },

    _trigger() {
      if (G.Chaos && this.fireCooldown <= 0 && !this.seq) G.Chaos.coincidence(this);   // supercoincidence: any gun, sometimes
      if (this.gun === 'c2c') { this.fireC2C(); return; }
      if (G.PNE && G.PNE.fire(this)) return;
      if (G.Chaos && G.Chaos.fire(this)) return;
      if (G.GunRack && G.GunRack.fire(this)) return;
      if (this.fireCooldown > 0) return;
      const nose = this._nose(), dir = this._aimDir();
      const sv = { x: this.shipVel.x, y: this.shipVel.y, z: this.shipVel.z };
      if (this.gun === 'atom') {
        const sym = C.PALETTE[this.elementIdx];
        const vel = V.add(V.scale(dir, C.ATOM_SPEED), sv);
        const a = W.spawnAtom(sym, nose.clone().addScaledVector(dir, 1.2), vel, 'player', 1);
        if (!a) this._status('⚠️ Atom limit reached (' + C.MAX_ATOMS + '). Blast or collect some!', 'warn');
        else if (this.started) A.blip(320, 0.07, 'sawtooth', 0.08);
        this.fireCooldown = 0.18;
      }
    },

    // c2c TONE GUN: a SERIES of dots, each its own note/colour/size, in sequence like an ascending scale.
    // Resolves (after the last dot) with the full sequence record.
    fireC2C(mode) {
      if (mode && G.C2C.MODES[mode]) this.c2cMode = mode;
      if (this.seq) return null; // one series at a time
      const shots = G.C2C.series(this.c2cMode);
      const seq = { id: ++this.seqId, mode: this.c2cMode, label: G.C2C.MODES[this.c2cMode].label, shots, next: 0, t: 0, fired: [], done: false };
      this.seq = seq;
      this._status('🎵 ' + seq.label + ' firing…');
      W.emit('c2cFired', seq);
      return new Promise(resolve => { seq.resolve = resolve; });
    },

    _updateSeq(dt) {
      const seq = this.seq;
      if (!seq) return;
      seq.t += dt;
      while (seq.next < seq.shots.length && seq.t >= seq.next * C.C2C_INTERVAL) {
        const shot = seq.shots[seq.next];
        const nose = this._nose(), dir = this._aimDir();
        const vel = V.add(V.scale(dir, C.DOT_SPEED), { x: this.shipVel.x, y: this.shipVel.y, z: this.shipVel.z });
        const p = W.addProjectile({ kind: 'dot', pos: { x: nose.x, y: nose.y, z: nose.z }, vel, life: C.DOT_LIFE, r: shot.radius, color: shot.color, shot, seq: seq.id });
        const tone = A.playNote(shot, seq.id);
        seq.fired.push({ index: shot.index, note: shot.note, freq: shot.freq, oscFreq: tone.oscFreq, audioState: tone.ctxState,
          color: shot.color, radius: shot.radius, effect: shot.effect, projId: p.id, t: Math.round(seq.t * 1000) });
        seq.next++;
      }
      if (seq.next >= seq.shots.length) {
        seq.done = true;
        this.seq = null;
        this.sequences.push(seq);
        if (this.sequences.length > 20) this.sequences.shift();
        this._status('🎵 ' + seq.label + ': ' + seq.fired.map(f => f.note).join(' '));
        if (seq.resolve) seq.resolve(seq);
      }
    },

    // ================= WHAT DID I BUILD? =================
    _pickComponent() {
      const comps = W.components().filter(c => c.atoms.length >= 2);
      if (!comps.length) return null;
      const nose = this._nose(), dir = this._aimDir();
      let best = null, bestAng = 0.35;
      for (const c of comps) {
        for (const a of c.atoms) {
          const to = new THREE.Vector3(a.pos.x - nose.x, a.pos.y - nose.y, a.pos.z - nose.z);
          const d = to.length();
          if (d > 70) continue;
          const ang = to.angleTo(dir);
          if (ang < bestAng) { bestAng = ang; best = c; }
        }
      }
      if (best) return best;
      const mine = comps.filter(c => c.byPlayer).sort((x, y) => y.atoms.length - x.atoms.length);
      return mine[0] || comps.sort((x, y) => y.atoms.length - x.atoms.length)[0];
    },

    async identify(comp) {
      comp = comp || this._pickComponent();
      if (!comp) { this._status('🧪 Nothing bonded yet. Shoot atoms (gun 1) at each other to bond them!', 'warn'); return null; }
      comp.atoms.forEach(a => { a.flash = { color: '#ffffff', t: 0.8 }; });
      const explicit = W.formulaOf(comp);
      this._status('🧪 Identifying ' + explicit + ' (' + comp.atoms.length + ' atoms)…');
      const molblock = W.toMolblock(comp);
      const out = { atoms: comp.atoms.length, bonds: comp.bonds.length, explicitFormula: explicit, canonical: '', cid: null, title: '', formula: '', is3D: false, notes: [] };
      try {
        const rec = await G.MolInput.fromBuild(molblock);
        out.record = rec;
        out.canonical = rec.smiles;
        out.rdkitFormula = rec.sources.rdkit ? rec.formula : '';
        const hExplicit = comp.atoms.filter(a => a.symbol === 'H').length;
        const hTotal = rec.atoms.filter(a => a.symbol === 'H').length;
        if (rec.sources.rdkit && hTotal > hExplicit) out.notes.push('RDKit filled in ' + (hTotal - hExplicit) + ' implicit H');
        out.notes = out.notes.concat(rec.notes);
        out.cid = rec.cid;
        out.formula = rec.formula || explicit;
        out.props = Game._compatProps(rec);
        if (rec.cid) {
          out.title = rec.name; out.is3D = rec.coords3D; out.sdf = rec.coords3D ? rec.molblock : null;
          this.score += 5;
        } else if (rec.sources.offline) {
          out.title = 'Offline: ' + (rec.formula || explicit) + ' (name unknown)';
        } else {
          out.title = 'Unknown: not in PubChem';
        }
      } catch (e) {
        out.error = e.message || String(e);
      }
      out.comp = comp;
      this.lastIdentify = out;
      this._showIdentify(out);
      this._status(out.error ? '❌ ' + out.error : '🧪 You built ' + out.title + (out.formula ? ' (' + out.formula + ')' : '') + '!', out.error ? 'error' : 'ok');
      W.emit('identified', out);
      return out;
    },

    // old shape of the property block, filled from a MolInput record
    _compatProps(rec) {
      return { cid: rec.cid, title: rec.name, iupac: rec.iupac, formula: rec.formula, mw: rec.mass, smiles: rec.smiles, inchi: rec.inchi,
        inchikey: rec.inchikey, xlogp: rec.xlogp, tpsa: rec.tpsa, charge: rec.charge };
    },

    // ================= MOLECULE LOOKUP (data window search box) =================
    // Any molecule text -> the data window; resolves with the view object (also kept as lastIdentify)
    async lookupMolecule(text, opts) {
      const h = this.hud;
      this._status('🔎 Looking up ' + (String(text || '').split('\n')[0].slice(0, 40) || '…') + '…');
      const out = { lookup: true, query: text, atoms: 0, bonds: 0, explicitFormula: '', canonical: '', cid: null, title: '', formula: '', is3D: false, notes: [] };
      try {
        const rec = await G.MolInput.resolve(text, Object.assign({ synonyms: true }, opts || {}));
        out.record = rec;
        out.canonical = rec.smiles; out.cid = rec.cid; out.formula = rec.formula; out.is3D = rec.coords3D;
        out.title = rec.name || (rec.sources.offline ? 'Offline: name unknown' : rec.cid ? 'CID ' + rec.cid : 'Not in PubChem');
        out.atoms = rec.atoms.length; out.bonds = rec.bonds.length;
        out.props = Game._compatProps(rec);
        out.notes = rec.notes.slice();
        out.sdf = rec.molblock || null;
      } catch (e) {
        out.error = e.message || String(e);
      }
      this.lastIdentify = out;
      this._showIdentify(out);
      this._status(out.error ? '❌ ' + out.error : '🔎 ' + out.title + (out.formula ? ' (' + out.formula + ')' : '') + ' · read as ' + out.record.kindLabel, out.error ? 'error' : 'ok');
      if (!out.error) W.emit('lookedUp', out);
      return out;
    },

    openLookup() {
      const h = this.hud;
      if (!h) return;
      h.idPanel.hidden = false;
      setTimeout(() => { try { h.molQ.focus(); } catch (e) {} }, 0);
    },

    // Put a looked-up molecule into the arena, in front of the ship
    dropLookup(rec) {
      rec = rec || this.lastIdentify;
      const shape = rec && rec.record && G.MolInput.toSpawn(rec.record);
      if (!shape) return null;
      const nose = this._nose(), f = this._forward();
      const at = { x: nose.x + f.x * 14, y: nose.y + f.y * 14, z: nose.z + f.z * 14 };
      const mol = W.spawnMolecule(shape, at, 'pubchem', { x: 0, y: 0, z: 0 }, true);
      if (mol) {
        mol.atoms.forEach(a => { a.flash = { color: '#00ffff', t: 1 }; });
        this._status('⬇️ Dropped ' + (rec.title || 'the molecule') + ' into the arena (' + mol.atoms.length + ' atoms' + (rec.record.coords3D ? ', real 3D shape' : ', flat 2D layout') + ')', 'ok');
        rec.comp = { atoms: mol.atoms, bonds: mol.bonds };
        rec.swapped = true;
        if (this.hud) this.hud.swapBtn.disabled = true;
      } else this._status('⚠️ No room in the arena for ' + shape.atoms.length + ' more atoms', 'warn');
      return mol;
    },

    async copyField(key) {
      const rec = this.lastIdentify && this.lastIdentify.record;
      const v = rec ? ({ smiles: rec.smiles, inchi: rec.inchi, inchikey: rec.inchikey, cid: rec.cid ? String(rec.cid) : '' })[key] : '';
      const label = { smiles: 'SMILES', inchi: 'InChI', inchikey: 'InChIKey', cid: 'CID' }[key] || key;
      if (!v) { this._status('📋 No ' + label + ' to copy yet', 'warn'); return false; }
      let ok = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(v); ok = true; } } catch (e) { ok = false; }
      if (!ok) {
        try {
          const ta = document.createElement('textarea');
          ta.value = v; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
        } catch (e) { ok = false; }
      }
      this.lastCopied = { key, value: v, ok };
      this._status(ok ? '📋 Copied ' + label + ': ' + (v.length > 48 ? v.slice(0, 48) + '…' : v) : '📋 Copy blocked by the browser: select the text instead', ok ? 'ok' : 'warn');
      return ok;
    },

    // Replace the player's build with PubChem's real 3D conformer
    swapInConformer(rec) {
      rec = rec || this.lastIdentify;
      if (rec && rec.lookup && !rec.comp) return this.dropLookup(rec);
      if (!rec || !rec.sdf || !rec.comp) return null;
      const parsed = G.parseMolblock(rec.sdf);
      if (!parsed) return null;
      const c = { x: 0, y: 0, z: 0 }, v = { x: 0, y: 0, z: 0 };
      rec.comp.atoms.forEach(a => { V.addTo(c, a.pos); V.addTo(v, a.vel); });
      const n = rec.comp.atoms.length;
      [...rec.comp.atoms].forEach(a => { if (W.atoms.indexOf(a) !== -1) W.removeAtom(a); });
      const mol = W.spawnMolecule(parsed, V.scale(c, 1 / n), 'pubchem', V.scale(v, 1 / n), true);
      if (mol) {
        mol.atoms.forEach(a => { a.flash = { color: '#00ffff', t: 1 }; });
        this._status('🔁 Swapped in the real PubChem 3D conformer of ' + rec.title + ' (' + mol.atoms.length + ' atoms)', 'ok');
        rec.comp = { atoms: mol.atoms, bonds: mol.bonds };
        rec.swapped = true;
        if (this.hud) this.hud.swapBtn.disabled = true;
      }
      return mol;
    },

    // ================= TARGETS / RAIN =================
    _checkTargets() {
      const t = TARGETS[this.targetIdx % TARGETS.length];
      const comp = W.components().find(c => c.byPlayer && c.atoms.length >= 2 && W.formulaOf(c) === t.formula);
      if (comp) {
        this.score += 10;
        comp.atoms.forEach(a => { a.flash = { color: '#00ff41', t: 1.2 }; });
        this._status('🎯 TARGET COMPLETE: ' + t.name + ' ' + t.formula + '! +10', 'ok');
        W.emit('targetDone', { name: t.name, formula: t.formula, atoms: comp.atoms });
        if (this.started) [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => A.blip(f, 0.12, 'triangle', 0.15), i * 90));
        this.targetIdx++;
      }
    },

    async _rainOne() {
      if (this.rainBusy || W.atoms.length > C.MAX_ATOMS - 30) return;
      this.rainBusy = true;
      const R = C.ARENA_RADIUS;
      const at = { x: (Math.random() - 0.5) * R, y: R * 0.65, z: (Math.random() - 0.5) * R };
      const vel = { x: (Math.random() - 0.5) * 2, y: -3 - Math.random() * 2, z: (Math.random() - 0.5) * 2 };
      try {
        const name = RAIN[Math.floor(Math.random() * RAIN.length)];
        const rec = await G.MolInput.resolve(name, { kind: 'name' });
        const parsed = rec && rec.coords3D ? G.MolInput.toSpawn(rec) : null;
        if (parsed) W.spawnMolecule(parsed, at, 'rain', vel, false);
        else throw new Error('no 3D');
      } catch (e) {
        ['H', 'H', 'O'].forEach(s => W.spawnAtom(s, V.add(at, V.scale(V.randUnit(), 3)), vel, 'rain'));
      }
      this.rainBusy = false;
    },

    // ================= LOOP =================
    _frame(now) {
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!(dt > 0)) dt = 0.016;
      dt = Math.min(dt, 0.05);
      this.fpsAcc += dt; this.fpsFrames++;
      if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.fpsFrames / this.fpsAcc); this.fpsAcc = 0; this.fpsFrames = 0; }

      if (!this.paused) {
        this._updateShip(dt);
        this.fireCooldown = Math.max(0, this.fireCooldown - dt * (G.GunOpts ? G.GunOpts.rate(this.gun) : 1));   // fire rate: player level x this gun's setting (js/s3g-gunopts.js)
        if ((this.mouse.fireHeld || this.held('fire') || this.touch.fire || (G.Steering && G.Steering.fireHeld)) && this.gun !== 'c2c') this._trigger();
        this._updateSeq(dt);
        let sim = (this.slow > 0 ? dt * 0.22 : dt) * (this.timeRev ? 0 : this.timeScale);
        if (this.slow > 0) this.slow -= dt;
        if (G.GunRack) G.GunRack.tick(this, dt);
        if (G.PNE) G.PNE.tick(this, dt);
        if (G.Grid) G.Grid.tick(this, dt);
        if (G.Chaos) G.Chaos.tick(this, dt, sim);
        if (this.timeRev) this._rewind(dt); else { this._record(dt); W.step(sim, { shipPos: this.ship.position, shipRadius: 2.2 }); }
        if (G.Bots) G.Bots.update(dt);
        if (G.Net) G.Net.tick(dt);
        this.targetTimer -= dt;
        if (this.targetTimer <= 0) { this.targetTimer = 0.5; this._checkTargets(); }
        if (this.rainOn) { this.rainTimer -= dt; if (this.rainTimer <= 0) { this.rainTimer = C.RAIN_INTERVAL; this._rainOne(); } }
      }
      if (G.Discovery) G.Discovery.update(dt);   // FIRST DISCOVERY banner timing (real time)
      this._syncMeshes();
      if (G.Grid) G.Grid.render(this);           // charge markers / glow, temperature + pressure layers
      this.renderer.render(this.scene, this.camera);
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) { this.hudTimer = 0.1; this._hudNow(); }
    },

    // ================= INPUT =================
    // is the key of this action held right now? (bindings table: js/s3g-keys.js; the fallback is the original keys)
    held(id) {
      if (G.Keys) return G.Keys.held(this.keys, id);
      const LEGACY = { moveForward: 'KeyW', moveBack: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD', moveUp: 'KeyR', moveDown: 'KeyF', turnLeft: 'ArrowLeft', turnRight: 'ArrowRight', pitchUp: 'ArrowUp', pitchDown: 'ArrowDown', rudderLeft: 'KeyQ', rudderRight: 'KeyE', fire: 'Space' };
      return this.keys.has(LEGACY[id]);
    },

    // one press of a hotkey action (the keys themselves are chosen in the bindings table)
    hotkey(id, e) {
      const GUN = { gunProton: 'proton', gunNeutron: 'neutron', gunElectron: 'electron', gunC2c: 'c2c', gunChaos: 'chaos', gunMix: 'shotgun5', gunAtom: 'atom', gunShotgun: 'shotgun', gunAnti: 'anti', gunGrav: 'grav', gunTime: 'time', gunNet: 'net', gunRain: 'rain' };
      if (GUN[id]) {
        if (GUNS.find(g => g.id === GUN[id])) this.selectGun(GUN[id]);
        else this._status('That gun is not in this build yet.');
        return;
      }
      switch (id) {
        case 'c2cMode': this.toggleC2CMode(); break;
        case 'repair': if (G.ScrapNet) G.ScrapNet.repair(); break;
        case 'elementPrev': this.cycleElement(-1); break;
        case 'elementNext': this.cycleElement(1); break;
        case 'identify': this.identify(); break;
        case 'swap': this.swapInConformer(); break;
        case 'rain': this.rainOn = !this.rainOn; this._status('🌧️ Molecule rain ' + (this.rainOn ? 'ON' : 'OFF')); break;
        case 'pause': this.paused ? this.resume() : this.pause(); this._status(this.paused ? '⏸ Paused' : '▶ Resumed'); break;
        case 'help': this.hud.help.hidden = !this.hud.help.hidden; break;
        case 'bots': if (G.Bots) G.Bots.toggleAll(); break;
        case 'grid': if (G.Grid) G.Grid.togglePanel(); break;
        case 'powerUp': if (G.PNE) G.PNE.adjustPower(this.gun, +1); break;
        case 'powerDown': if (G.PNE) G.PNE.adjustPower(this.gun, -1); break;
        case 'discovery': if (G.Discovery) { if (e && e.shiftKey) G.Discovery.reset(); else G.Discovery.toggle(); } break;
        case 'options': if (G.Steering) G.Steering.togglePanel(); break;
        case 'keysWindow': if (G.Keys) G.Keys.toggle(); break;
        case 'peerProfile': if (G.Net) G.Net.showNearest(); break;   // the nearest other ship's profile in the useRbox (js/s3g-net.js)
      }
    },

    // key names in the HUD, help and start screen follow the player's own bindings and layout
    _relabel() {
      const h = this.hud, K = G.Keys; if (!h || !K) return;
      GUNS.forEach(g => {
        const id = { proton: 'gunProton', neutron: 'gunNeutron', electron: 'gunElectron', c2c: 'gunC2c', chaos: 'gunChaos', shotgun5: 'gunMix', atom: 'gunAtom', shotgun: 'gunShotgun', anti: 'gunAnti', grav: 'gunGrav', time: 'gunTime', rain: 'gunRain' }[g.id];
        g.keyLabel = id ? K.labelFor(id) : g.key;
        const b = h.gunBtns[g.id]; if (b) b.title = g.keyLabel + ' · ' + g.label + ' — ' + g.info;
      });
      if (h.startGunEls) GUNS.forEach((g, i) => { if (h.startGunEls[i]) h.startGunEls[i].textContent = g.icon + ' ' + g.keyLabel + ' ' + g.info; });
      if (h.actionBtns) {
        h.actionBtns.identify.textContent = '🧪 What did I build?' + K.tag('identify');
        h.actionBtns.rain.textContent = '🌧️ Rain' + K.tag('rain');
        h.actionBtns.bots.textContent = '🤖 Bots' + K.tag('bots');
        h.actionBtns.help.textContent = '❔ Help' + K.tag('help');
      }
      if (h.startHint) h.startHint.textContent = 'Help (' + K.labelFor('help') + ') shows the controls · sound starts after START';
      if (h.swapBtn && !(this.lastIdentify && this.lastIdentify.lookup)) h.swapBtn.textContent = '🔁 Swap in PubChem 3D' + K.tag('swap');
      if (G.Grid && G.Grid.btn) G.Grid.btn.textContent = '▦ Grid' + K.tag('grid');
      if (G.Steering && G.Steering.gear) G.Steering.gear.title = 'Steering options' + K.tag('options');
      if (h.helpList) this._fillHelp();
      this._hudNow();
    },
    _fillHelp() {
      const h = this.hud, K = G.Keys, L = (id, sep) => K.labelFor(id, sep || ' ');
      const rows = [
        [L('moveForward') + ' ' + L('moveLeft') + ' ' + L('moveBack') + ' ' + L('moveRight'), 'fly forward / strafe left / back / strafe right'], [L('moveUp') + ' / ' + L('moveDown'), 'up / down'],
        [L('turnLeft') + ' ' + L('turnRight') + ' ' + L('pitchUp') + ' ' + L('pitchDown') + ' · right-drag', 'turn left / right, nose up / down'],
        ['Mouse', 'aim (crosshair)'], ['Left click · ' + L('fire'), 'fire'],
        [L('gunProton') + ' · ' + L('gunNeutron') + ' · ' + L('gunElectron'), 'shotgun1proton (red p⁺ mist) · SHOTGUN2neutron (blue n, falls slightly) · Electrogun (chain lightning, makes ions)'],
        [L('gunRain') + ' · ' + L('gunShotgun') + ' · ' + L('gunAtom') + ' · ' + L('gunC2c'), 'rain gun (rain options) · shotgun · atom gun · sound gun (c2c tone gun)'],
        [L('gunChaos') + ' · ' + L('gunMix'), 'CHAOS shotgun · mix shotgun (strings, p⁺, n, charges, light, sound rings)'],
        [L('gunAnti') + ' · ' + L('gunGrav') + ' · ' + L('gunTime'), 'annihilator gun (anti gun) · gravity orb · time bubble (slows and rewinds)'],
        ['Right-click', 'guns 1, 2 and mix: pellets per shot 1 · 3 · 7 · 15 · 31 (also the "x7" button) · Electrogun: amps = bolts 1 · 2 · 3 · 5 · 10 (⚡ button)'],
        ['Wheel · ' + L('powerUp', ' / ') + ' · ' + L('powerDown', ' / '), 'guns 1, 2 and mix: power = range 15–90 (💪 button) · Electrogun: volts 0 V → 1 TV (🔋 button) · other guns: wheel = atom element'],
        [L('c2cMode'), 'c2c 13 (chromatic) ⇄ c2c 8 (major)'], [L('elementPrev') + ' / ' + L('elementNext'), 'atom element'], [L('identify'), 'What did I build?'],
        [L('grid'), 'Grid panel: charges · gravity · temperature · pressure'],
        [L('swap'), 'swap in PubChem 3D conformer'], [L('rain'), 'molecule rain on/off'], [L('pause'), 'pause'], [L('help'), 'help'],
        [L('discovery') + ' · Shift+' + L('discovery'), 'FIRST DISCOVERY banners on/off · reset discoveries'],
        [L('bots'), 'bots: spawn all 10 / remove all'], [L('options') + ' · ⚙', 'steering options: mode (Classic · Cessna · Gamepad), sensitivity, assists, left-handed'],
        [L('peerProfile') + ' · tap a name tag', 'multiplayer: open the nearest player\'s profile in the useRbox'],
        [L('keysWindow') + ' · 🔤', 'keyboard options: change any key, presets (shown only when a keyboard is found)'],
        ['Cessna mode', L('moveLeft') + '/' + L('moveRight') + ' aileron (roll) · ' + L('moveForward') + '/' + L('moveBack') + ' elevator (' + L('moveBack') + ' = nose up) · ' + L('rudderLeft') + '/' + L('rudderRight') + ' rudder · ' + L('moveUp') + '/' + L('moveDown') + ' throttle (held); touch: right stick aileron + elevator, left stick rudder + throttle'],
        ['Touch', 'left: move · right: steer · buttons']
      ];
      h.helpList.textContent = '';
      rows.forEach(([k, v]) => { h.helpList.appendChild(el('dt', { text: k })); h.helpList.appendChild(el('dd', { text: v })); });
    },

    _bindInput() {
      const cvs = this.renderer.domElement;
      this._onKeyDown = (e) => {
        const K = G.Keys;
        if (K ? K.ignoreReason(e) : (e.ctrlKey || e.metaKey || e.isComposing || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)))) return;   // hygiene guards: see js/s3g-keys.js
        const c = e.code, act = K ? K.actionFor(c) : null, info = act && K.info(act);
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) || (info && info.hold)) e.preventDefault();
        if (!this.started && (c === 'Space' || c === 'Enter' || act === 'fire')) this.start();
        if (!this.keys.has(c)) {
          if (act === 'fire') { if (this.gun === 'c2c') this.fireC2C(); }
          else if (act && !info.hold) this.hotkey(act, e);
          else if (c === 'Space' && this.gun === 'c2c') this.fireC2C();
          else if (c === 'Escape') { this.hud.idPanel.hidden = true; this.hud.help.hidden = true; if (G.Steering) G.Steering.togglePanel(false); if (K) K.toggle(false); }
        }
        this.keys.add(c);
      };
      this._onKeyUp = (e) => { this.keys.delete(e.code); };
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', () => this.keys.clear());

      const setMouse = (e) => {
        const r = cvs.getBoundingClientRect();
        this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
        this.mouse.ndcX = (this.mouse.x / r.width) * 2 - 1;
        this.mouse.ndcY = -(this.mouse.y / r.height) * 2 + 1;
        this.mouse.has = true;
        this.hud.cross.style.left = this.mouse.x + 'px';
        this.hud.cross.style.top = this.mouse.y + 'px';
      };
      cvs.addEventListener('contextmenu', e => e.preventDefault());
      cvs.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') { this._touchDown(e); return; }
        if (!this.started) this.start();
        setMouse(e);
        if (e.button === 0) { this.mouse.fireHeld = true; if (this.gun === 'c2c') this.fireC2C(); else this._trigger(); }
        if (e.button === 2) { this.mouse.steer = true; this.mouse.lastX = e.clientX; this.mouse.lastY = e.clientY; this.mouse.rDown = { t: performance.now(), moved: 0 }; }
        cvs.setPointerCapture(e.pointerId);
      });
      cvs.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') { this._touchMove(e); return; }
        setMouse(e);
        if (this.mouse.steer) {
          if (this.mouse.rDown) this.mouse.rDown.moved += Math.abs(e.clientX - this.mouse.lastX) + Math.abs(e.clientY - this.mouse.lastY);
          this.yaw -= (e.clientX - this.mouse.lastX) * 0.004;
          this.pitch -= (e.clientY - this.mouse.lastY) * 0.004;
          this.mouse.lastX = e.clientX; this.mouse.lastY = e.clientY;
        }
      });
      const up = (e) => {
        if (e.pointerType === 'touch') { this._touchUp(e); return; }
        if (e.button === 0) this.mouse.fireHeld = false;
        if (e.button === 2) {
          this.mouse.steer = false;
          // a short right-CLICK (not a right-drag steer) cycles the pellets per shot of guns 1 and 2
          const r = this.mouse.rDown; this.mouse.rDown = null;
          if (r && r.moved < 6 && performance.now() - r.t < 400 && G.PNE) G.PNE.cycleMode(this.gun);
        }
      };
      cvs.addEventListener('pointerup', up);
      cvs.addEventListener('pointercancel', up);
      cvs.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (G.PNE && G.PNE.hasPower(this.gun)) G.PNE.adjustPower(this.gun, e.deltaY < 0 ? +1 : -1);   // guns 1, 2 and mix: power · Electrogun: volts
        else this.cycleElement(e.deltaY > 0 ? 1 : -1);
      }, { passive: false });
    },

    // touch: left half = move joystick, right half = steer drag
    _touchDown(e) {
      this.touchMode = true;
      this.hud.root.classList.add('s3g-touch');
      if (!this.started) this.start();
      const r = this.renderer.domElement.getBoundingClientRect();
      const left = e.clientX - r.left < r.width * 0.45;
      if (left && this.hud.root.classList.contains('s3g-hide-padL') === false && this.hud.root.querySelector('.s3g-pad-left')) return;
      if (!left && this.hud.root.classList.contains('s3g-hide-padR') === false && this.hud.root.querySelector('.s3g-pad-right')) return;
      if (left) this.touch.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      else this.touch.steer = { id: e.pointerId, lx: e.clientX, ly: e.clientY, dx: 0, dy: 0 };
    },
    _touchMove(e) {
      const j = this.touch.joy, s = this.touch.steer;
      if (j && j.id === e.pointerId) { j.x = Math.max(-1, Math.min(1, (e.clientX - j.ox) / 60)); j.y = Math.max(-1, Math.min(1, (e.clientY - j.oy) / 60)); }
      if (s && s.id === e.pointerId) { s.dx += e.clientX - s.lx; s.dy += e.clientY - s.ly; s.lx = e.clientX; s.ly = e.clientY; }
    },
    _touchUp(e) {
      if (this.touch.joy && this.touch.joy.id === e.pointerId) this.touch.joy = null;
      if (this.touch.steer && this.touch.steer.id === e.pointerId) this.touch.steer = null;
    },

    // small toggle buttons that hide / show each HUD panel (remembered on this device;
    // phones start with the busy panels hidden so the game stays clear)
    // the shared desk script's corner buttons are hidden in v120; the top-right menu presses them
    _deskClick(sel, i) {
      const b = document.querySelectorAll(sel + ' .rvd-cbtn')[i];
      if (b) b.click(); else this._status('That button is still loading, try again in a moment');
    },

    _buildPanelToggles(h) {
      const KEY = 's3gHidePanels2';
      const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) { this.touchMode = true; h.root.classList.add('s3g-touch'); }
      let hidden;
      try { hidden = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { hidden = null; }
      // clean screen by default: only the guns (and the movement pads on touch screens) show
      if (!hidden) hidden = { info: true, actions: true, bl: true, padL: !isTouch, padR: !isTouch };
      const save = () => { try { localStorage.setItem(KEY, JSON.stringify(hidden)); } catch (e) { /* ignore */ } };
      const mk = (pn) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 's3g-ptog ' + (pn.cls || ''); b.textContent = pn.icon; b.title = pn.title;
        const apply = () => {
          h.root.classList.toggle('s3g-hide-' + pn.id, !!hidden[pn.id]);
          b.classList.toggle('off', !!hidden[pn.id]);
          if (pn.id === 'padL' && hidden.padL) this.touch.move = null;
          if (pn.id === 'padR' && hidden.padR) this.touch.pad = null;
        };
        b.addEventListener('click', () => { hidden[pn.id] = !hidden[pn.id]; save(); apply(); });
        if (pn.box) pn.box.insertBefore(b, pn.box.firstChild); else h.root.appendChild(b);
        apply();
      };
      [
        { id: 'info',    icon: 'ℹ️', title: 'Show / hide score and target (top-left)', box: h.root.querySelector('.s3g-tl') },
        { id: 'actions', icon: '☰',  title: 'Show / hide the top-right buttons', box: h.actions },
        { id: 'bl',      icon: '🎨', title: 'Show / hide elements and collected atoms', box: h.root.querySelector('.s3g-bl') },
        { id: 'guns',    icon: '🔫', title: 'Show / hide the gun icons (bottom middle)', box: h.guns },
        { id: 'padL',    icon: '🕹️', title: 'Show / hide the move pad (W A S D, bottom-left)', cls: 's3g-ptog-bl' },
        { id: 'padR',    icon: '🕹️', title: 'Show / hide the steer pad (arrows, bottom-right)', cls: 's3g-ptog-br' }
      ].forEach(mk);
    },

    // round 360 touch pads: left = move (W A S D), right = steer (arrow keys)
    _buildPad(side) {
      const knob = el('div', { className: 's3g-pad-knob' });
      const pad = el('div', { className: 's3g-pad s3g-pad-' + side }, [
        el('div', { className: 's3g-pad-label', text: side === 'left' ? 'W A S D' : '← ↑ ↓ →' }), knob]);
      let id = null;
      const set = (e) => {
        const r = pad.getBoundingClientRect(), R = r.width / 2;
        let x = (e.clientX - (r.left + R)) / R, y = (e.clientY - (r.top + R)) / R;
        const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        knob.style.transform = 'translate(' + (x * R * 0.55) + 'px,' + (y * R * 0.55) + 'px)';
        this.touch[side === 'left' ? 'move' : 'pad'] = { x, y };
      };
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null; knob.style.transform = '';
        this.touch[side === 'left' ? 'move' : 'pad'] = null;
      };
      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) { /* ignore */ }
        this.touchMode = true; this.hud.root.classList.add('s3g-touch');
        if (!this.started) this.start();
        set(e);
      });
      pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
      pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
      return pad;
    },

    // ================= HUD =================
    _buildHud() {
      const h = {};
      h.title = el('div', { className: 's3g-title', text: '🚀 CHEMVENTUR · STAGE 3 · 3D' });
      h.stats = el('div', { className: 's3g-stats' });
      h.target = el('div', { className: 's3g-target' });
      h.guns = el('div', { className: 's3g-guns' });
      h.gunBtns = {};
      GUNS.forEach(g => {
        const b = el('button', { type: 'button', className: 's3g-btn s3g-gun', text: g.icon, title: (g.keyLabel || g.key) + ' · ' + g.label + ' — ' + g.info });
        b.addEventListener('click', () => this.selectGun(g.id));
        h.gunBtns[g.id] = b;
        h.guns.appendChild(b);
      });
      h.modeBtn = el('button', { type: 'button', className: 's3g-btn s3g-mode', title: 'Toggle c2c 13 / c2c 8' });
      h.modeBtn.addEventListener('click', () => this.toggleC2CMode());
      h.guns.appendChild(h.modeBtn);
      h.palette = el('div', { className: 's3g-palette' });
      h.chips = C.PALETTE.map((sym, i) => {
        const b = el('button', { type: 'button', className: 's3g-chip', text: sym });
        b.style.setProperty('--chip', El.info(sym).color);
        b.addEventListener('click', () => { this.elementIdx = i; this._hudNow(); });
        h.palette.appendChild(b);
        return b;
      });
      h.inv = el('div', { className: 's3g-inv' });
      h.status = el('div', { className: 's3g-status', role: 'status', 'aria-live': 'polite' });
      h.cross = el('div', { className: 's3g-cross' });

      const mkBtn = (text, fn, title) => { const b = el('button', { type: 'button', className: 's3g-btn', text, title }); b.addEventListener('click', fn); return b; };
      h.actionBtns = {
        identify: mkBtn('🧪 What did I build?', () => this.identify()),
        lookup: mkBtn('🔎', () => this.openLookup(), 'Look up a molecule: SMILES, InChI, InChIKey, name, formula, CID, CAS or molfile'),
        rain: mkBtn('🌧️ Rain', () => this.hotkey('rain')),
        bots: mkBtn('🤖 Bots', () => { if (G.Bots) G.Bots.toggleAll(); }),
        help: mkBtn('❔ Help', () => { h.help.hidden = !h.help.hidden; })
      };
      h.actions = el('div', { className: 's3g-actions' }, [
        h.actionBtns.identify, h.actionBtns.lookup, h.actionBtns.rain, h.actionBtns.bots,
        mkBtn('🔊 Sound', (e) => { A.setMuted(!A.muted); e.target.textContent = A.muted ? '🔇 Sound' : '🔊 Sound'; }),
        h.actionBtns.help,
        mkBtn('⌨️', () => this._deskClick('#rvd-bl', 0), 'Keyboards'),
        mkBtn('💬', () => this._deskClick('#rvd-bl', 1), 'Global chat'),
        mkBtn('🍿', () => this._deskClick('#rvd-br', 0), 'Popcorn Hub')
      ]);

      // identify panel = the molecule data window (search box on top, facts below, copy buttons)
      h.idRows = {};
      h.copyBtns = {};
      const dl = el('dl', { className: 's3g-info' });
      [['title', 'Name'], ['formula', 'Formula'], ['charge', 'Charge'], ['built', 'You built'], ['smiles', 'SMILES'], ['inchi', 'InChI'], ['inchikey', 'InChIKey'],
        ['mw', 'Mol. weight'], ['xlogp', 'XLogP'], ['tpsa', 'TPSA'], ['cid', 'PubChem'], ['source', 'Source']].forEach(([k, label]) => {
        const copyable = ['smiles', 'inchi', 'inchikey', 'cid'].indexOf(k) !== -1;
        const dd = el(copyable ? 'span' : 'dd', { text: '—' });
        h.idRows[k] = dd;
        const dt = el('dt', { text: label });
        if (k === 'built') { h.builtDt = dt; }
        dl.appendChild(dt);
        if (copyable) {
          const cb = el('button', { type: 'button', className: 's3g-copy', text: '📋', title: 'Copy ' + label, 'aria-label': 'Copy ' + label });
          cb.addEventListener('click', () => this.copyField(k));
          h.copyBtns[k] = cb;
          dl.appendChild(el('dd', { className: 's3g-copyrow' }, [dd, cb]));
          dd.className = 's3g-val';
        } else dl.appendChild(dd);
      });
      h.molQ = el('textarea', { className: 's3g-molq', rows: 1, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off',
        placeholder: 'SMILES, InChI, InChIKey, name, formula, CID, CAS or a molfile…', 'aria-label': 'Molecule to look up' });
      h.molHint = el('div', { className: 's3g-molhint', text: 'Type or paste a molecule. Enter looks it up (Shift+Enter for a new line).' });
      const go = () => { const v = h.molQ.value; if (v.trim()) this.lookupMolecule(v); else this.lookupMolecule(''); };
      h.molQ.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); }
        else if (e.key === 'Escape') { e.preventDefault(); h.molQ.blur(); h.idPanel.hidden = true; }
      });
      h.molQ.addEventListener('keyup', (e) => e.stopPropagation());
      h.molQ.addEventListener('input', () => {
        const v = h.molQ.value;
        h.molQ.rows = Math.min(6, Math.max(1, v.split('\n').length));
        if (!v.trim()) { h.molHint.textContent = 'Type or paste a molecule. Enter looks it up (Shift+Enter for a new line).'; h.molHint.className = 's3g-molhint'; return; }
        const g = G.MolInput.guess(v);
        h.molHint.textContent = g.kind === 'error' ? '⚠️ ' + g.label : 'Looks like: ' + g.label + (g.alt ? ' (or a ' + G.MolInput.KIND_LABEL[g.alt.kind] + ')' : '');
        h.molHint.className = 's3g-molhint' + (g.kind === 'error' || /not valid/.test(g.label) ? ' s3g-molbad' : '');
      });
      h.molGo = mkBtn('🔎 Look up', go);
      h.molChoices = el('div', { className: 's3g-choices' });
      h.molSvg = el('img', { className: 's3g-molsvg', alt: '2D drawing (RDKit)', hidden: true });
      h.idNotes = el('ul', { className: 's3g-notes' });
      h.swapBtn = mkBtn('🔁 Swap in PubChem 3D', () => this.swapInConformer());
      h.idTitle = el('div', { className: 's3g-panel-title', text: '🧪 WHAT DID I BUILD?' });
      h.idPanel = el('div', { className: 's3g-panel s3g-id', hidden: true }, [
        h.idTitle,
        el('div', { className: 's3g-molsearch' }, [h.molQ, h.molGo]), h.molHint, h.molChoices,
        h.molSvg, dl, h.idNotes,
        el('div', { className: 's3g-row' }, [h.swapBtn, mkBtn('✕ Close', () => { h.idPanel.hidden = true; })])
      ]);
      // while the data window is open, the hull panel (fixed, top right) steps aside so it doesn't cover it
      if (typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => document.body.classList.toggle('s3g-idopen', !h.idPanel.hidden)).observe(h.idPanel, { attributes: true, attributeFilter: ['hidden'] });
      }

      // help + start overlays
      const helpList = el('dl', { className: 's3g-help-list' });
      h.helpList = helpList;   // filled by _fillHelp(): key names follow the bindings and the player's layout
      if (!G.Keys) helpList.appendChild(el('dd', { text: 'Keyboard layer missing (js/s3g-keys.js).' }));
      const c2cInfo = el('p', { className: 's3g-small', text: 'c2c tone dots: C (root) = BOND to nearest atom · white keys = HARMONY (energize) · sharps = DISSONANCE (break a bond) · top C = RESONANCE (bond order +1). Energized atoms bond when they touch. Fly through loose atoms to collect them.' });
      h.help = el('div', { className: 's3g-panel s3g-help', hidden: true }, [el('div', { className: 's3g-panel-title', text: '❔ CONTROLS' }), helpList, c2cInfo,
        el('div', { className: 's3g-row' }, [mkBtn('✕ Close', () => { h.help.hidden = true; })])]);
      const startBtn = mkBtn('▶ START', () => this.start());
      startBtn.classList.add('s3g-start-btn');
      h.startOverlay = el('div', { className: 's3g-start' }, [
        el('div', { className: 's3g-start-title', text: '🚀 CHEMVENTUR · STAGE 3' }),
        el('div', { className: 's3g-start-sub', text: 'Fly. Shoot atoms. Bond them in 3D. Play the c2c tone gun. Ask PubChem what you built.' }),
        startBtn, (h.startHint = el('div', { className: 's3g-small', text: 'Help shows the controls · sound starts after START' })),
        el('div', { className: 's3g-start-help' }, [
          el('div', { className: 's3g-start-row' }, [
            el('b', { text: 'Corner toggles (clean screen)' }),
            el('span', { text: '🕹️ bottom-left: show / hide the move pad (W A S D) · 🕹️ bottom-right: show / hide the steer pad (arrows) · ℹ️ top-left: score and target · ☰ top-right: buttons, keyboards ⌨️, chat 💬 and Popcorn 🍿' })
          ]),
          el('div', { className: 's3g-start-row' }, [
            el('b', { text: 'Guns (bottom middle, between the toggles)' }),
            el('span', { text: 'tap an icon or press its number' })
          ]),
          el('div', { className: 's3g-start-row' }, [
            el('b', { text: 'Hide panels' }),
            el('span', { text: 'every small round button hides or shows its panel and is remembered: ℹ️ score · ☰ top buttons · 🎨 elements · 🔫 guns (bottom middle) · 🕹️ pads' })
          ]),
          el('div', { className: 's3g-start-guns' }, (h.startGunEls = GUNS.map(g => el('span', { className: 's3g-start-gun', text: g.icon + ' ' + g.key + ' ' + g.info }))))
        ])
      ]);

      // touch buttons
      const tb = (text, down, upFn) => {
        const b = el('button', { type: 'button', className: 's3g-tbtn', text });
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.started) this.start(); down(); });
        if (upFn) { b.addEventListener('pointerup', upFn); b.addEventListener('pointercancel', upFn); b.addEventListener('pointerleave', upFn); }
        return b;
      };
      h.touchBar = el('div', { className: 's3g-touchbar' }, [
        tb('🔫 FIRE', () => { this.touch.fire = true; if (this.gun === 'c2c') this.fireC2C(); else this._trigger(); }, () => { this.touch.fire = false; }),
        tb('GUN', () => { const i = GUNS.findIndex(g => g.id === this.gun); this.selectGun(GUNS[(i + 1) % GUNS.length].id); }),
        tb('c2c ⇄', () => this.toggleC2CMode()),
        tb('ATOM ⇄', () => this.cycleElement(1)),
        tb('🧪', () => this.identify())
      ]);

      h.timeBtn = mkBtn('⏱ ×1', () => this.cycleTime(), 'Time speed: ×1, ×0.25, ×2, then backwards ⏪ (about 5 seconds)');
      h.timeBtn.classList.add('s3g-timebtn');
      h.root = el('div', { className: 's3g-hud' }, [
        h.timeBtn,
        el('div', { className: 's3g-left' }, [
          el('div', { className: 's3g-tl' }, [h.title, h.stats, h.target]),
          el('div', { className: 's3g-bl' }, [h.palette, h.inv])
        ]),
        h.guns, this._buildPad('left'), this._buildPad('right'),
        h.actions, h.status, h.cross, h.idPanel, h.help, h.touchBar, h.startOverlay
      ]);
      this.container.appendChild(h.root);
      this.hud = h;
      this._buildPanelToggles(h);
      this._hudNow();
    },

    _hudNow() {
      const h = this.hud;
      if (!h) return;
      const t = TARGETS[this.targetIdx % TARGETS.length];
      h.stats.textContent = 'SCORE ' + this.score + ' · ATOMS ' + W.atoms.length + ' · BONDS ' + W.bonds.length + ' · ' + this.fps + ' FPS';
      h.target.textContent = '🎯 BUILD: ' + t.name + ' ' + t.formula;
      Object.keys(h.gunBtns).forEach(id => h.gunBtns[id].classList.toggle('active', id === this.gun));
      if (h.gunBtns.atom) h.gunBtns.atom.title = ((GUNS.find(g => g.id === 'atom') || {}).keyLabel || '6') + ' · ATOM: ' + C.PALETTE[this.elementIdx] + ' — atom gun (wheel = element)';
      h.modeBtn.textContent = '🎹';
      h.modeBtn.title = (G.Keys ? G.Keys.labelFor('c2cMode') : 'C') + ': c2c mode — now ' + G.C2C.MODES[this.c2cMode].label + ' (tap to switch 13 / 8)';
      h.modeBtn.classList.toggle('active', this.gun === 'c2c');
      h.chips.forEach((b, i) => b.classList.toggle('active', i === this.elementIdx));
      const inv = Object.keys(W.inventory).map(k => k + '×' + W.inventory[k]).join(' ');
      h.inv.textContent = '🧺 Collected: ' + (inv || 'none yet (fly through loose atoms / blast them)');
    },

    _showIdentify(o) {
      const h = this.hud, R = h.idRows, p = o.props || {}, rec = o.record || null;
      const dash = (v) => (v === null || v === undefined || v === '') ? '—' : String(v);
      h.idTitle.textContent = o.lookup ? '🔎 MOLECULE' : '🧪 WHAT DID I BUILD?';
      R.title.textContent = o.title || '—';
      if (rec && rec.synonyms && rec.synonyms.length) R.title.title = 'Also called: ' + rec.synonyms.slice(0, 6).join(', ');
      R.formula.textContent = o.formula || '—';
      const ch = rec ? rec.charge : p.charge;
      R.charge.textContent = ch ? (ch > 0 ? '+' + ch : '−' + Math.abs(ch)) : (rec || p.charge != null ? '0 (neutral)' : '—');
      h.builtDt.textContent = o.lookup ? 'Read as' : 'You built';
      R.built.textContent = o.lookup ? (rec ? rec.kindLabel + ' · ' + o.atoms + ' atoms, ' + o.bonds + ' bonds' : '—')
        : o.explicitFormula + ' (' + o.atoms + ' atoms, ' + o.bonds + ' bonds)';
      R.smiles.textContent = o.canonical || p.smiles || '—';
      R.inchi.textContent = dash(rec ? rec.inchi : p.inchi);
      R.mw.textContent = p.mw != null ? p.mw.toFixed(2) + ' g/mol' : '—';
      R.xlogp.textContent = p.xlogp != null ? String(p.xlogp) : '—';
      R.tpsa.textContent = p.tpsa != null ? p.tpsa + ' Å²' : '—';
      R.inchikey.textContent = p.inchikey || '—';
      R.cid.textContent = '';
      if (o.cid) R.cid.appendChild(el('a', { href: G.MolInput.PubChem.compoundUrl(o.cid), target: '_blank', rel: 'noopener noreferrer', text: 'CID ' + o.cid + ' ↗' }));
      else R.cid.textContent = (rec && rec.sources.offline) ? 'offline' : o.error ? '—' : 'not in PubChem';
      const src = rec ? rec.sources : null;
      R.source.textContent = src ? [src.rdkit ? 'RDKit' : '', src.pubchem ? 'PubChem' : '', src.pubchem3D ? '3D conformer' : '', src.cache ? 'cache' : '', src.offline ? 'offline' : ''].filter(Boolean).join(' · ') || '—' : '—';
      Object.keys(h.copyBtns).forEach(k => {
        const v = rec ? ({ smiles: rec.smiles, inchi: rec.inchi, inchikey: rec.inchikey, cid: rec.cid })[k] : null;
        h.copyBtns[k].disabled = !v;
      });
      // 2D drawing from RDKit, shown as an image (never injected as markup)
      if (rec && rec.svg) { h.molSvg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(rec.svg); h.molSvg.hidden = false; }
      else { h.molSvg.hidden = true; h.molSvg.removeAttribute('src'); }
      // other matches (formula search, shared InChIKey)
      h.molChoices.textContent = '';
      if (rec && rec.choices && rec.choices.length > 1) {
        h.molChoices.appendChild(el('span', { className: 's3g-small', text: 'Matches: ' }));
        rec.choices.forEach(c => {
          const b = el('button', { type: 'button', className: 's3g-choice' + (c.cid === rec.cid ? ' active' : ''), text: c.name, title: (c.formula || '') + ' · CID ' + c.cid });
          b.addEventListener('click', () => this.lookupMolecule('CID ' + c.cid, {}).then(v => {
            // keep the list so the player can try the next one
            if (v.record && !v.record.choices.length) { v.record.choices = rec.choices; this._showIdentify(v); }
          }));
          h.molChoices.appendChild(b);
        });
      }
      h.idNotes.textContent = '';
      (o.notes || []).concat(o.error ? ['Error: ' + o.error] : []).forEach(n => h.idNotes.appendChild(el('li', { text: n })));
      if (o.lookup) {
        h.swapBtn.textContent = '⬇️ Drop into the arena';
        h.swapBtn.disabled = !(rec && rec.atoms && rec.atoms.length);
      } else {
        h.swapBtn.textContent = '🔁 Swap in PubChem 3D' + (G.Keys ? G.Keys.tag('swap') : '');
        h.swapBtn.disabled = !o.sdf;
      }
      h.idPanel.hidden = false;
    },

    _status(msg, kind) {
      if (!this.hud) return;
      this.hud.status.textContent = msg;
      this.hud.status.className = 's3g-status s3g-' + (kind || 'info');
    }
  };

  // ================= PUBLIC API + DEBUG HOOKS =================
  G.Game = Game;
  G.boot = (container, opts) => Game.boot(container, opts);
  G.start = () => Game.start();
  G.pause = () => Game.pause();
  G.resume = () => Game.resume();
  G.destroy = () => Game.destroy();
  G.identify = () => Game.identify();
  G.fireC2C = (mode) => Game.fireC2C(mode);

  G.debug = {
    state() {
      const info = Game.renderer ? Game.renderer.info.render : {};
      return {
        booted: Game.booted, started: Game.started, gun: Game.gun, c2cMode: Game.c2cMode, c2cLabel: G.C2C.MODES[Game.c2cMode].label,
        atoms: W.atoms.length, bonds: W.bonds.length, projectiles: W.projectiles.length,
        dots: W.projectiles.filter(p => p.kind === 'dot').length, fps: Game.fps, score: Game.score,
        drawCalls: info.calls, triangles: info.triangles, three: THREE && THREE.REVISION, threeUrl: G.threeUrl,
        audio: A.ctx ? A.ctx.state : 'none'
      };
    },
    // Fire a full c2c series and resolve with what was fired (waits for any running series first)
    async fireC2C(mode) {
      while (Game.seq) await new Promise(r => setTimeout(r, 30));
      const before = A.toneLog.length;
      const seq = await Game.fireC2C(mode);
      const tones = A.toneLog.slice(before).filter(t => t.seq === seq.id);
      const dots = W.projectiles.filter(p => p.kind === 'dot' && p.seq === seq.id).length;
      return {
        mode: seq.mode, label: seq.label, shots: seq.fired, count: seq.fired.length,
        distinctColors: new Set(seq.fired.map(f => f.color)).size,
        distinctRadii: new Set(seq.fired.map(f => f.radius)).size,
        tones: tones.map(t => ({ note: t.note, freq: t.freq, oscFreq: t.oscFreq, state: t.ctxState })),
        liveDotsAtEnd: dots
      };
    },
    // Build a bare C–C–O right in front of the ship (no H: RDKit adds implicit H)
    buildEthanolSkeleton() {
      const nose = Game._nose(), f = Game._forward();
      const c = { x: nose.x + f.x * 12, y: nose.y + f.y * 12, z: nose.z + f.z * 12 };
      const C1 = W.spawnAtom('C', V.add(c, { x: -1.5, y: 0, z: 0 }), null, 'player');
      const C2 = W.spawnAtom('C', V.add(c, { x: 1.5, y: 0, z: 0 }), null, 'player');
      const O = W.spawnAtom('O', V.add(c, { x: 2.6, y: 2.2, z: 0 }), null, 'player');
      W.bond(C1, C2, 1, true); W.bond(C2, O, 1, true);
      return { atoms: [C1, C2, O] };
    },
    async identifyEthanolSkeleton() {
      const s = G.debug.buildEthanolSkeleton();
      const comp = W.components().find(c => c.atoms.indexOf(s.atoms[0]) !== -1);
      const out = await Game.identify(comp);
      return out && { title: out.title, cid: out.cid, formula: out.formula, explicitFormula: out.explicitFormula, canonical: out.canonical, is3D: out.is3D, notes: out.notes, error: out.error };
    },
    swap() { const m = Game.swapInConformer(); return m ? { atoms: m.atoms.length, bonds: m.bonds.length } : null; },
    // Share of canvas pixels that are not the clear colour (rendered just now)
    sampleCanvas() {
      Game.renderer.render(Game.scene, Game.camera);
      const gl = Game.renderer.getContext();
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] > 12 || px[i + 1] > 24 || px[i + 2] > 12) lit++;
      return { width: w, height: h, litFraction: Math.round(lit / (w * h) * 1000) / 1000 };
    },
    world: W, game: Game
  };

  console.log('🚀 CHEMVENTUR Stage 3 Game module loaded');
})();
