/* CHEMVENTUR Stage 3 — gun rack brought over from the 2D guns.
   Tune the numbers in TUNE. Keys (Rud's list): 1 p+ 2 n 3 e- 4 rain (with options) 5 shotgun 6 atom 7 sound (c2c, kept until discussed) 8 annihilator 9 grav 0 time.
   c2c stays the musical scale gun. Atom gun stays key 5 (Z/X or wheel picks the element). */
(function () {
  const CV = window.CHEMVENTUR = window.CHEMVENTUR || {};
  const G = CV.Stage3Game = CV.Stage3Game || {};

  const TUNE = {
    proton:  { speed: 18, life: 1.4, cooldown: 0.16, energy: 0.55, color: '#ff3344' },
    neutron: { speed: 16, life: 1.6, cooldown: 0.16, energy: 0.35, color: '#d8d8d8' },
    electron:{ speed: 22, life: 1.2, cooldown: 0.1,  energy: 0.7,  color: '#44aaff', spiral: 0.8 },
    rain:    { interval: 0.45, symbols: ['H', 'C', 'N', 'O', 'F', 'P', 'S', 'Cl', 'Na'], drops: 5, speed: 9, spread: 0.5, life: 2.2,
               what: 'atoms', whats: ['atoms', 'particles', 'mix'] },   // what rains from the rain gun (options window)
    particles: ['proton', 'neutron', 'electron'],
    shotgun: { pellets: 6, spread: 0.35, speed: 16, cooldown: 0.28, symbols: ['H', 'C', 'N', 'O'] },
    anti:    { speed: 20, life: 1.3, cooldown: 0.2, mode: 'antimatter', color: '#ff44ff' },
    grav:    { speed: 10, life: 6, radius: 8, strength: 18, cooldown: 0.4, repel: false, color: '#aa66ff' },
    time:    { speed: 12, life: 7, radius: 7, scale: 0.25, cooldown: 0.5, color: '#44ffcc' }
  };

  function noseDir(game) {
    const nose = game._nose();
    const dir = game._aimDir();
    const sv = game.shipVel || { x: 0, y: 0, z: 0 };
    return { nose, dir, sv };
  }
  function shot(game, kind, extra) {
    const W = G.World, V = G.V, t = TUNE[kind] || {};
    const { nose, dir, sv } = noseDir(game);
    const speed = extra && extra.speed || t.speed || 16;
    const vel = V.add(V.scale(dir, speed), sv);
    return W.addProjectile(Object.assign({
      kind, pos: { x: nose.x, y: nose.y, z: nose.z }, vel, life: t.life || 1.4, r: 0.2, color: t.color || '#fff'
    }, extra || {}));
  }

  const Rack = {
    TUNE,
    fire(game) {
      const id = game.gun;
      if (id === 'proton' || id === 'neutron' || id === 'electron' || id === 'anti') {
        if (game.fireCooldown > 0) return true;
        shot(game, id);
        game.fireCooldown = TUNE[id].cooldown;
        return true;
      }
      if (id === 'shotgun') {
        if (game.fireCooldown > 0) return true;
        const V = G.V;
        const { dir } = noseDir(game);
        for (let i = 0; i < TUNE.shotgun.pellets; i++) {
          const j = V.add(dir, { x: (Math.random() - 0.5) * TUNE.shotgun.spread, y: (Math.random() - 0.5) * TUNE.shotgun.spread, z: (Math.random() - 0.5) * TUNE.shotgun.spread });
          const sym = TUNE.shotgun.symbols[i % TUNE.shotgun.symbols.length];
          shot(game, 'pellet', { speed: TUNE.shotgun.speed, symbol: sym, color: '#ffe16a', vel: null });
          const p = G.World.projectiles[G.World.projectiles.length - 1];
          if (p) p.vel = V.add(V.scale(V.norm(j), TUNE.shotgun.speed), game.shipVel);
        }
        game.fireCooldown = TUNE.shotgun.cooldown;
        return true;
      }
      if (id === 'grav') {
        if (game.fireCooldown > 0) return true;
        shot(game, 'grav', { r: 0.45, life: TUNE.grav.life });
        game.fireCooldown = TUNE.grav.cooldown;
        game._status(TUNE.grav.repel ? '🔮 gravity orb: push' : '🔮 gravity orb: pull');
        return true;
      }
      if (id === 'time') {
        if (game.fireCooldown > 0) return true;
        shot(game, 'time', { r: 0.4, life: TUNE.time.life });
        game.fireCooldown = TUNE.time.cooldown;
        game._status('⏰ time bubble ×' + TUNE.time.scale);
        return true;
      }
      if (id === 'rain') {
        // key 4: the rain gun shoots a little rain of particles ahead of the ship (what rains is chosen in its options)
        if (game.fireCooldown > 0) return true;
        const V = G.V, t = TUNE.rain;
        const { dir } = noseDir(game);
        const what = t.whats.includes(t.what) ? t.what : 'atoms';
        for (let i = 0; i < t.drops; i++) {
          const j = V.add(dir, { x: (Math.random() - 0.5) * t.spread, y: (Math.random() - 0.5) * t.spread + 0.15, z: (Math.random() - 0.5) * t.spread });
          const vel = V.add(V.scale(V.norm(j), t.speed * (0.8 + Math.random() * 0.4)), game.shipVel || { x: 0, y: 0, z: 0 });
          const pick = what === 'mix' ? (Math.random() < 0.5 ? 'atoms' : 'particles') : what;
          if (pick === 'atoms') {
            const sym = t.symbols[Math.floor(Math.random() * t.symbols.length)];
            shot(game, 'raindrop', { symbol: sym, color: '#9fe8ff', life: t.life, r: 0.22, vel });
          } else {
            const k = t.particles[Math.floor(Math.random() * t.particles.length)];
            shot(game, k, { life: t.life, vel });
          }
        }
        game.fireCooldown = t.interval;
        if (game.started && G.Audio && G.Audio.blip) G.Audio.blip(880, 0.08, 'sine', 0.06);
        game._status('🌧️ rain gun: ' + what + ' raining ahead');
        return true;
      }
      if (id === 'rainToggle_unused') {
        game.rainOn = !game.rainOn;
        game._status(game.rainOn ? '🌧️ molecule rain ON' : '🌧️ molecule rain OFF');
        return true;
      }
      return false;
    },
    apply(world, p, atom) {
      const V = G.V;
      if (p.kind === 'raindrop') {   // a rain-gun atom becomes a real atom where it lands
        const at = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        world.spawnAtom(p.symbol || 'H', at, V.scale(p.vel, 0.15), 'player', 1);
        atom.flash = { color: '#9fe8ff', t: 0.45 };
        V.addTo(atom.vel, V.norm(p.vel), 0.8);
        return;
      }
      if (p.kind === 'proton' || p.kind === 'neutron' || p.kind === 'electron' || p.kind === 'pellet') {
        atom.energy = Math.min(2.4, atom.energy + (TUNE[p.kind] && TUNE[p.kind].energy || 0.4));
        atom.flash = { color: p.color, t: 0.45 };
        V.addTo(atom.vel, V.norm(p.vel), p.kind === 'electron' ? 2.4 : 1.2);
        if (p.kind === 'proton' && atom.symbol === 'H') atom.energy += 0.2;
        return;
      }
      if (p.kind === 'anti') {
        // annihilator gun (key 8): matter and antimatter meet and the hit atom is destroyed
        if (TUNE.anti.mode === 'antimatter' && typeof world.removeAtom === 'function') {
          const near = world.atoms.filter(a => a !== atom && V.dist(a.pos, atom.pos) < 6);
          atom.flash = { color: '#ff44ff', t: 0.7 };
          world.removeAtom(atom);
          near.forEach(a => { a.flash = { color: '#ffb0ff', t: 0.5 }; a.energy = Math.min(2.4, (a.energy || 0) + 0.6); V.addTo(a.vel, V.norm(V.sub(a.pos, p.pos)), 3); });
          return;
        }
        if (TUNE.anti.mode === 'antimatter' && atom.bonds.length) world.breakBond(atom.bonds[atom.bonds.length - 1]);
        atom.energy = Math.min(2.4, atom.energy + 0.8);
        atom.flash = { color: '#ff44ff', t: 0.7 };
        V.addTo(atom.vel, V.randUnit(), 5);
        return;
      }
    },
    trailT: 0,
    tick(game, dt) {
      const W = G.World, V = G.V;
      if (!W) return;
      // short path memory for every atom (about 3 seconds), used by the time gun to rewind
      this.trailT += dt;
      if (this.trailT >= 0.1) {
        this.trailT = 0;
        for (const a of W.atoms) {
          const tr = a._s3gTrail || (a._s3gTrail = []);
          tr.push({ x: a.pos.x, y: a.pos.y, z: a.pos.z });
          if (tr.length > 30) tr.shift();
        }
      }
      // rain-gun drops that fade out in the air turn into real atoms there
      for (const p of W.projectiles) {
        if (p.kind === 'raindrop' && p.life - dt <= 0 && !p._dropped) {
          p._dropped = true;
          W.spawnAtom(p.symbol || 'H', { x: p.pos.x, y: p.pos.y, z: p.pos.z }, V.scale(p.vel, 0.1), 'rain', 1);
        }
      }
      for (const p of W.projectiles) {
        if (p.kind === 'electron') {
          p.spin = (p.spin || 0) + dt * 9;
          const side = { x: -p.vel.z, y: 0, z: p.vel.x };
          V.addTo(p.pos, V.norm(side), Math.sin(p.spin) * TUNE.electron.spiral * dt);
        }
        if (p.kind === 'grav' || p.kind === 'time') {
          const rad = p.kind === 'grav' ? TUNE.grav.radius : TUNE.time.radius;
          const pull = p.kind === 'grav' ? (TUNE.grav.repel ? -TUNE.grav.strength : TUNE.grav.strength) : 0;
          for (const a of W.atoms) {
            const d = V.dist(a.pos, p.pos);
            if (d > rad || d < 0.05) continue;
            if (p.kind === 'grav') V.addTo(a.vel, V.norm(V.sub(p.pos, a.pos)), pull * dt / d);
            else {
              a.vel = V.scale(a.vel, Math.pow(TUNE.time.scale, dt));
              // time gun also rewinds: atoms inside the bubble drift back along the path they came
              const tr = a._s3gTrail;
              if (tr && tr.length > 3) {
                const back = tr[Math.max(0, tr.length - 1 - Math.round(0.6 / 0.1))];
                const to = V.sub(back, a.pos), L = V.len(to);
                if (L > 0.05) V.addTo(a.vel, V.scale(to, 1 / L), Math.min(L, 3) * dt * 2);
              }
            }
          }
        }
      }
    }
  };
  G.GunRack = Rack;
})();
