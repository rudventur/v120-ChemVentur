/* CHEMVENTUR Stage 3 — SHOTGUN 5, MULTIDIMENSIONAL SPRAY (v120 addition, pure addition, stage 3 only).
   Every shotgun5 shot (the mix shotgun, key left of 1) also sprays a few dozen extra bits, so one shot looks "multidimensional":
     🎻 24–48 little VIBRATING STRINGS (string theory style: a glowing line pinned at both ends that wiggles in a standing wave,
        harmonics 1 to 4), violet / magenta / cyan / gold
     🔴 protons (red)   🔵 neutrons (blue)   🟡 electrons (yellow, they buzz in a little spiral)
   The count follows the pellets-per-shot setting: x1 = 24 · x3 = 30 · x7 = 36 · x15 = 42 · x31 = 48 bits.
   The real shotgun5 pellets (js/s3g-pne.js) are unchanged. The spray is light: pooled slots (ring buffer, the oldest bit is
   recycled when full), cap 160 strings and 128 particles of each kind, one line buffer and six instanced meshes.
   Tiny gameplay effect: a bit that reaches an atom gives it a small energy kick and a coloured flash, then is used up.
   ?multidim=0 switches the spray off. Hooks: wraps PNE.shoot (to spawn) and PNE.tick (to move and draw). */
(function () {
  'use strict';
  const CV = (window.CHEMVENTUR = window.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});
  const qs = new URLSearchParams(location.search);

  const MAX_STRINGS = 160, MAX_BITS = 128, SEGS = 7, COPIES = 3;
  const BIT = {
    proton:   { color: '#ff3030', halo: '#ff6a40', size: 0.2, speed: [30, 48] },
    neutron:  { color: '#3d8bff', halo: '#6ab0ff', size: 0.22, speed: [24, 40] },
    electron: { color: '#ffe94d', halo: '#fff6a0', size: 0.13, speed: [44, 70] }
  };
  const STRING_COLORS = [[0.95, 0.35, 1.0], [0.75, 0.45, 1.0], [0.35, 0.95, 1.0], [1.0, 0.85, 0.35], [1.0, 0.4, 0.75]];
  const rnd = (a, b) => a + Math.random() * (b - a);

  const Multi = {
    MAX_STRINGS, MAX_BITS, SEGS, COPIES, enabled: qs.get('multidim') !== '0', ready: false,
    strings: [], bits: { proton: [], neutron: [], electron: [] }, sp: 0, bp: { proton: 0, neutron: 0, electron: 0 },
    stats: { sprays: 0, spawned: 0, strings: 0, proton: 0, neutron: 0, electron: 0, hits: 0, lastCount: 0 },

    count(game) { const P = G.PNE; return 24 + (P ? P.modeIdx.shotgun5 : 2) * 6; },

    init(game) {
      if (this.ready) return; this.ready = true; this.game = game;
      const T = G.THREE;
      for (let i = 0; i < MAX_STRINGS; i++) this.strings.push({ alive: false });
      Object.keys(BIT).forEach(k => { for (let i = 0; i < MAX_BITS; i++) this.bits[k].push({ alive: false }); });
      // one shared line buffer for every string: MAX_STRINGS x COPIES x (SEGS - 1) segments
      const verts = MAX_STRINGS * COPIES * (SEGS - 1) * 2;
      this.pos = new Float32Array(verts * 3); this.col = new Float32Array(verts * 3);
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
      geo.setAttribute('color', new T.BufferAttribute(this.col, 3).setUsage(T.DynamicDrawUsage));
      geo.setDrawRange(0, 0);
      this.lines = new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
      this.lines.frustumCulled = false; game.scene.add(this.lines); this.geo = geo;
      const mk = (color, opacity, add) => {
        const m = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, blending: add ? T.AdditiveBlending : T.NormalBlending, depthWrite: false }), MAX_BITS);
        m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; game.scene.add(m); return m;
      };
      this.core = {}; this.halo = {};
      Object.keys(BIT).forEach(k => { this.core[k] = mk(BIT[k].color, 1, false); this.halo[k] = mk(BIT[k].halo, 0.3, true); });
      this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._s = new T.Vector3(); this._p = new T.Vector3();
    },

    // ---------- spawn ----------
    spray(game, dir, n, origin) {
      if (!this.ready || !this.enabled) return 0;
      const V = G.V, sv = game.shipVel || { x: 0, y: 0, z: 0 };
      const up = Math.abs(dir.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
      const u = V.norm({ x: dir.y * up.z - dir.z * up.y, y: dir.z * up.x - dir.x * up.z, z: dir.x * up.y - dir.y * up.x });
      const w = { x: dir.y * u.z - dir.z * u.y, y: dir.z * u.x - dir.x * u.z, z: dir.x * u.y - dir.y * u.x };
      const nStr = Math.round(n * 0.5), rest = n - nStr;
      const per = [Math.round(rest * 0.34), Math.round(rest * 0.33)]; per.push(rest - per[0] - per[1]);
      const kinds = ['proton', 'neutron', 'electron'];
      const R = (G.PNE && G.PNE.range('shotgun5')) || 50;
      for (let i = 0; i < n; i++) {
        const isStr = i < nStr, kind = isStr ? 'string' : kinds[i - nStr < per[0] ? 0 : i - nStr < per[0] + per[1] ? 1 : 2];
        const ang = Math.random() * 6.2832, spread = Math.sqrt(Math.random()) * 0.45;     // cone, up to about 25 degrees
        const dx = dir.x + (u.x * Math.cos(ang) + w.x * Math.sin(ang)) * spread, dy = dir.y + (u.y * Math.cos(ang) + w.y * Math.sin(ang)) * spread, dz = dir.z + (u.z * Math.cos(ang) + w.z * Math.sin(ang)) * spread;
        const L = Math.hypot(dx, dy, dz) || 1, d = { x: dx / L, y: dy / L, z: dz / L };
        const speed = isStr ? rnd(26, 44) : rnd(BIT[kind].speed[0], BIT[kind].speed[1]);
        const life = Math.min(rnd(0.55, 1.15), R / speed);
        const o = { x: origin.x + d.x * rnd(0, 0.8), y: origin.y + d.y * rnd(0, 0.8), z: origin.z + d.z * rnd(0, 0.8) };
        if (isStr) {
          const s = this.strings[this.sp]; this.sp = (this.sp + 1) % MAX_STRINGS;
          const c = STRING_COLORS[Math.floor(Math.random() * STRING_COLORS.length)];
          const a1 = V.norm({ x: d.y * up.z - d.z * up.y, y: d.z * up.x - d.x * up.z, z: d.x * up.y - d.y * up.x });   // two axes across the string's direction
          const roll = Math.random() * 6.2832, c1 = Math.cos(roll), s1 = Math.sin(roll);
          const a2 = { x: d.y * a1.z - d.z * a1.y, y: d.z * a1.x - d.x * a1.z, z: d.x * a1.y - d.y * a1.x };
          Object.assign(s, { alive: true, x: o.x, y: o.y, z: o.z, vx: d.x * speed + sv.x * 0.5, vy: d.y * speed + sv.y * 0.5, vz: d.z * speed + sv.z * 0.5,
            dx: d.x, dy: d.y, dz: d.z, ax: a1.x * c1 + a2.x * s1, ay: a1.y * c1 + a2.y * s1, az: a1.z * c1 + a2.z * s1,
            bx: -a1.x * s1 + a2.x * c1, by: -a1.y * s1 + a2.y * c1, bz: -a1.z * s1 + a2.z * c1,
            len: rnd(1.5, 2.6), amp: rnd(0.3, 0.55), mode: 1 + Math.floor(Math.random() * 4), freq: rnd(14, 26), ph: Math.random() * 6.28, age: 0, life, r: c[0], g: c[1], b: c[2], hit: false });
          this.stats.strings++;
        } else {
          const b = this.bits[kind][this.bp[kind]]; this.bp[kind] = (this.bp[kind] + 1) % MAX_BITS;
          Object.assign(b, { alive: true, x: o.x, y: o.y, z: o.z, vx: d.x * speed + sv.x * 0.5, vy: d.y * speed + sv.y * 0.5, vz: d.z * speed + sv.z * 0.5,
            dx: d.x, dy: d.y, dz: d.z, ux: u.x, uy: u.y, uz: u.z, wx: w.x, wy: w.y, wz: w.z, age: 0, life, ph: Math.random() * 6.28, hit: false });
          this.stats[kind]++;
        }
        this.stats.spawned++;
      }
      this.stats.sprays++; this.stats.lastCount = n;
      return n;
    },

    // ---------- per frame (called from the wrapped PNE.tick) ----------
    tick(game, dt) {
      if (!this.ready) return;
      const sim = game.slow > 0 ? dt * 0.22 : dt, P = G.PNE, AR = G.Config.ARENA_RADIUS;
      const hit = (x0, y0, z0, x1, y1, z1, pr) => (P && P._hash ? P._hit(x0, y0, z0, x1, y1, z1, pr) : null);
      const kick = (a, color) => { a.energy = Math.min(2.4, (a.energy || 0) + 0.05); a.flash = { color, t: 0.25 }; this.stats.hits++; };
      // strings: move, vibrate, draw
      let nv = 0; const pos = this.pos, col = this.col;
      for (const s of this.strings) {
        if (!s.alive) continue;
        s.age += sim;
        const x0 = s.x, y0 = s.y, z0 = s.z;
        s.x += s.vx * sim; s.y += s.vy * sim; s.z += s.vz * sim;
        const fade = Math.max(0, 1 - s.age / s.life);
        if (s.age >= s.life || s.x * s.x + s.y * s.y + s.z * s.z > AR * AR) { s.alive = false; continue; }
        if (!s.hit) { const a = hit(x0, y0, z0, s.x, s.y, s.z, 0.3); if (a) { s.hit = true; kick(a, '#e070ff'); s.alive = false; continue; } }
        const bright = Math.min(1, fade * 1.6) * 0.7;
        for (let c = 0; c < COPIES; c++) {                           // three slightly different copies shimmer = a thicker glowing, vibrating string
          const amp = s.amp * (0.7 + 0.3 * c) * (0.4 + 0.6 * fade), ph = s.ph + c * 0.9, k = c === 1 ? 1 : 0.45;
          let px = 0, py = 0, pz = 0;
          for (let i = 0; i < SEGS; i++) {
            const t = i / (SEGS - 1), along = (t - 0.5) * s.len;
            const wob = Math.sin(Math.PI * s.mode * t) * amp;      // standing wave, both ends pinned
            const o1 = wob * Math.sin(s.freq * s.age + ph), o2 = wob * Math.cos(s.freq * s.age * 0.8 + ph);
            const x = s.x + s.dx * along + s.ax * o1 + s.bx * o2, y = s.y + s.dy * along + s.ay * o1 + s.by * o2, z = s.z + s.dz * along + s.az * o1 + s.bz * o2;
            if (i > 0) {
              let o = nv * 3;
              pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz; col[o] = s.r * bright * k; col[o + 1] = s.g * bright * k; col[o + 2] = s.b * bright * k; nv++;
              o = nv * 3;
              pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; col[o] = s.r * bright * k; col[o + 1] = s.g * bright * k; col[o + 2] = s.b * bright * k; nv++;
            }
            px = x; py = y; pz = z;
          }
        }
      }
      this.geo.setDrawRange(0, nv);
      this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
      // particles
      const m = this._m, q = this._q, sc = this._s, p = this._p;
      this.alive = { strings: nv / (COPIES * (SEGS - 1) * 2) };
      for (const kind of Object.keys(BIT)) {
        let n = 0; const def = BIT[kind];
        for (const b of this.bits[kind]) {
          if (!b.alive) continue;
          b.age += sim;
          const x0 = b.x, y0 = b.y, z0 = b.z;
          b.x += b.vx * sim; b.y += b.vy * sim; b.z += b.vz * sim;
          if (b.age >= b.life || b.x * b.x + b.y * b.y + b.z * b.z > AR * AR) { b.alive = false; continue; }
          if (!b.hit) { const a = hit(x0, y0, z0, b.x, b.y, b.z, def.size); if (a) { b.hit = true; kick(a, def.color); b.alive = false; continue; } }
          let ox = 0, oy = 0, oz = 0;
          if (kind === 'electron') { const r = 0.35, a = b.age * 34 + b.ph; ox = (b.ux * Math.cos(a) + b.wx * Math.sin(a)) * r; oy = (b.uy * Math.cos(a) + b.wy * Math.sin(a)) * r; oz = (b.uz * Math.cos(a) + b.wz * Math.sin(a)) * r; }   // buzzing spiral
          else { const a = b.age * 9 + b.ph, r = 0.07; ox = b.ux * Math.sin(a) * r; oy = b.uy * Math.sin(a) * r; oz = b.uz * Math.sin(a) * r; }
          const fade = Math.max(0.15, 1 - b.age / b.life), size = def.size * (0.6 + 0.6 * fade);
          sc.set(size, size, size); p.set(b.x + ox, b.y + oy, b.z + oz); m.compose(p, q, sc); this.core[kind].setMatrixAt(n, m);
          sc.set(size * 2.2, size * 2.2, size * 2.2); m.compose(p, q, sc); this.halo[kind].setMatrixAt(n, m);
          n++;
        }
        this.core[kind].count = this.halo[kind].count = n; this.core[kind].instanceMatrix.needsUpdate = this.halo[kind].instanceMatrix.needsUpdate = true;
        this.alive[kind] = n;
      }
    },

    debugState() {
      const a = this.alive || {};
      return { enabled: this.enabled, ready: this.ready, alive: { strings: Math.round(a.strings || 0), proton: a.proton || 0, neutron: a.neutron || 0, electron: a.electron || 0 },
        caps: { strings: MAX_STRINGS, bits: MAX_BITS }, drawVertices: this.geo ? this.geo.drawRange.count : 0, stats: { ...this.stats } };
    }
  };
  G.Multidim = Multi;

  function hook() {
    if (!G.PNE || !G.PNE.meshP || !G.Game || !G.Game.scene || !G.THREE) return setTimeout(hook, 200);
    Multi.init(G.Game);
    const shoot = G.PNE.shoot, tick = G.PNE.tick;
    G.PNE.shoot = function (game, gun) {
      const r = shoot.apply(this, arguments);
      if (r && gun === 'shotgun5') { try { const nose = game._nose(); Multi.spray(game, r.dir, Multi.count(game), { x: nose.x, y: nose.y, z: nose.z }); } catch (e) { console.error('multidim:', e); } }
      return r;
    };
    G.PNE.tick = function (game, dt) { const r = tick.apply(this, arguments); try { Multi.tick(game, dt); } catch (e) { console.error('multidim:', e); } return r; };
  }
  hook();
})();
