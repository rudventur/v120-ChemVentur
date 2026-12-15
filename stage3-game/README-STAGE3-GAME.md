# ChemVentur · Stage 3 · 3D game (standalone)

A 3D chemistry shooter. You fly a ship, shoot and collect CPK-coloured atoms, and bond them in 3D. Press **B** ("What did I build?") to identify the molecule with RDKit and PubChem, then swap in the real PubChem 3D conformer. The **c2c tone gun** fires 13 (chromatic) or 8 (major) musical dots from C4 to C5.

Plain vanilla JS with no build step, so it works on GitHub Pages. Namespace: `CHEMVENTUR.Stage3Game`. Open `index.html` (served over http/https, not `file://`). Add `?autostart=1` to skip the start screen.

## Controls
| Input | Action |
|---|---|
| W/S or ↑/↓ | thrust forward / back |
| A/D or ←/→ | strafe / turn |
| Mouse | aim (crosshair) · **left-click** fire · **right-drag** steer · **right-click** = pellets per shot (guns 1, 2, 5) or amps (Electrogun) · wheel = power (guns 1, 2, 5), volts (Electrogun) or element (other guns) |
| Space | fire current gun |
| 1 | **shotgun1proton**: red proton mist |
| 2 | **SHOTGUN2neutron**: blue neutron pellets that fall slightly |
| 3 | **Electrogun**: chain lightning that turns atoms into ions; amps and volts settings |
| 4 | c2c tone gun |
| 5 | **CHAOS shotgun** (s3g-chaos.js, made on main) |
| the key left of 1 (backquote) | **mix shotgun** (shotgun5 from pull request 4): random mix of string squiggles, protons, neutrons, charges, light and sound rings |
| 6 / 7 | ATOM gun / SHOT (atom-pellet shotgun) |
| 8 / 9 / 0 | ANTI / GRAV orb / TIME bubble |
| + / − (or wheel, or the 💪 / 🔋 button) | power (range) of guns 1, 2 and the mix shotgun · volts of the Electrogun |
| Right-click (or the x7 / ⚡ button) | pellets per shot of guns 1, 2 and the mix shotgun · amps (number of bolts) of the Electrogun |
| G (or ▦ Grid button) | Grid panel: charge display · gravity · temperature · pressure |
| C | toggle c2c mode: `c2c 13` (chromatic) ↔ `c2c 8` (major) |
| Z / X | previous / next element for the atom gun (H C N O F P S Cl Na Br) |
| B | What did I build? (identifies the molecule nearest the crosshair) |
| T | swap in the PubChem 3D conformer |
| M (or the M RAIN gun button) | molecule rain on/off · P / Esc = pause · H = help (lists the same key map) |
| K / Shift+K | FIRST DISCOVERY banners on/off / reset all discoveries |
| J (or 🤖 Bots button) | deploy all 10 bots / remove them all · `?bots=1` deploys them at load |
| Touch | left half = move joystick, right half = steer/aim, bottom bar = fire / gun / c2c / B. The pellets (`x7`) and power (💪) buttons next to the gun buttons replace right-click and the wheel; ▦ Grid is a button too |

The blaster was removed from the gun rack on `main` (commit d43c80e, "Bring the old gun rack into Stage 3 as tunable real guns") and stays removed.

Free atoms you fly through go into your **Collected** tray. Atoms bond when they meet with enough energy and both still have free valence. The **target** in the top-left (e.g. "Hydrogen H2") scores when you build it and identify it.

## Steering modes (`js/s3g-steering.js`)

Press **O** or the **⚙** button (top left) for the options window; the start screen has a mode picker too. Settings are stored in `localStorage` under `cv.s3g.steering.v1`. `?steer=classic|cessna|gamepad` picks a mode for one visit without saving it.

All steering reaches the ship through one normalized command object (`Steering.command(game, dt)`): body-frame `move {x,y,z}`, `yawRate`, `pitchRate`, `rollRate`, drag deltas, and a held `throttle`. `Game._updateShip` only applies that object. `Game.yaw` and `Game.pitch` are kept in step in every mode.

| Mode | What it is |
| --- | --- |
| **Classic** (default) | Unchanged: W A S D + R F fly, arrows / right-drag / steer pad turn, yaw and pitch angles, no roll. |
| **Cessna** | An approximation of Cessna-style controls. Keys: **A / D** aileron (roll), **W / S** elevator (S = nose up), **Q / E** rudder, **R / F** throttle (held). Touch: right stick = aileron + elevator, left stick = rudder + throttle (the lever holds, shown by the cyan bar on the stick's edge). Quaternion attitude, camera "up" blends towards the ship's up, attitude indicator + speed + throttle at the top centre, and a soft turn-back near the arena edge (the nose is eased round and the speed drops; the wall is only a last resort and never bounces). |
| **Gamepad** | Classic sources plus a controller (standard mapping): left stick move, right stick turn, L2 / R2 down / up, A or R1 fire, D-pad left / right guns, up / down element, Y identify, B c2c mode, Start pause, Select options. In Cessna mode the controller steers the aircraft instead. |

Assist level (Cessna): **Off** (raw, keeps rotating), **Stability** (stops turning when the stick is centred), **Arcade** (also levels the wings and nose and turns when banked). Other settings: sensitivity, invert pitch, left-handed (swaps sticks / pads and the touch bar), deadzone, expo curve, auto-switch to pad.

Device detection (`Steering.detect`, re-run on resize and rotation): `(pointer: coarse)` / `(pointer: fine)` / `(hover: hover)` / touch points give touch-primary vs mouse + keyboard; the short screen side gives phone (< 600 px) / tablet / desktop; width vs height gives landscape / portrait. It sets `data-device` and `data-orient` on the HUD and decides the layout (touch pads or sticks appear only on touch-primary devices). It never overrides the saved mode: the default is Classic, a plain controller press switches to Gamepad once (if auto-switch is on), and everything is changeable in the options window.

Touch sticks: pointer events with `setPointerCapture` (one finger per stick, both sticks and the buttons work together), `touch-action: none`, `preventDefault`, spring to the centre with easing, deadzone and expo, sizes `clamp(96px, min(30vh, 26vw), 190px)`, safe-area insets (`env(safe-area-inset-*)`, `viewport-fit=cover`), and the touch bar always sits on the inner side of a stick so nothing overlaps. The existing "turn your phone sideways" prompt is unchanged.

Not done yet (follow-ups): phone tilt steering (shown as "later" in the options), per-button controller remapping, haptics, a real flight-model tuning pass.

## FIRST DISCOVERY banners
The **first time** a new type of matter or energy appears, a neon banner `FIRST DISCOVERY: <name>` shows for about **2.5 s** with a low tone. The camera is not touched; the game slows down briefly while the banner shows (added on `main` in d43c80e).

What counts as a discovery:
- **New element** you fire: Carbon, Oxygen, …
- **New bond order** first formed: single, double, triple. This counts bonds you or your c2c energy made; random bonds between loose world atoms don't count.
- **New molecule** identified with B. It is keyed by PubChem CID (or canonical SMILES) and shows the PubChem name, e.g. `FIRST DISCOVERY: Ethanol`.
- **New c2c note effect**, the first time it actually does something: bond / resonance / dissonance / harmony.
- **Energy events:** first scooped atom, first c2c 13 / c2c 8 series, each target completed.
- **Gun events:** first proton blast (gun 1), first neutron nucleus (gun 2: isotope or proton + neutron nucleus), first ion (gun 3 or a shotgun5 charge dot), first bare nucleus (Electrogun at 1 GJ or more), first shotgun5 shot.

Overlapping discoveries **queue** and show one banner at a time (up to 6 waiting, extras just show a status line). Discoveries are saved in localStorage under `cv.s3g.discoveries.v1` and the on/off setting under `cv.s3g.discoverybanners.v1`. With banners off, discoveries are still recorded and shown as a status line only. **K** toggles the banners and **Shift+K** resets all discoveries; from code, use `CHEMVENTUR.Stage3Game.Discovery.toggle()` / `.reset()`.

## Guns 1, 2, 3 and 5 (`js/s3g-pne.js`)
**shotgun1proton (key 1).** A mist of small red protons. All pellets of one shot fly parallel inside a beam that is **never wider than half the ship's width** (2.1 units; measured from the ship model). Right-click (or tap the `shotgun1proton x7` button) cycles the pellets per shot: **1 · 3 · 7 · 15 · 31** (beam width 0 · 25 · 50 · 75 · 100 % of half the ship's width). The right-click never opens the browser menu, and a right-*drag* still steers. Pellets are drawn with instanced meshes (4 draw calls for any number of pellets) and hit atoms through a spatial hash.
What a proton does on hit:
- pushes the atom a little and adds a little energy (visible as a red flash);
- **proton blast**, by chance (2 % per pellet) or for sure after 6 hits on the same atom within 0.5 s: a bonded atom has all its bonds broken and is knocked out of its molecule; a lone atom gains the proton and becomes the next element (H → He, C → N, …).

**SHOTGUN2neutron (key 2).** The same pellet modes and its own power setting, but blue, slightly bigger, slower pellets. They **disappear after 3 seconds** and **fall under slight gravity** (1.5 units/s²), so their arc is just visible. What a neutron does on hit:
- pushes the atom gently;
- **neutron capture** (12 % per pellet, or for sure after 3 hits within 0.6 s): mass number + 1, giving isotopes such as ²H (deuterium) and ³H (tritium). If the nucleus gets too neutron-rich it beta-decays to the next element;
- **proton + neutron nucleus:** if a proton hit the same atom within the last second, a neutron has a 50 % chance to form a nucleus with it (next element, mass + 2, e.g. H → ³He).
So neutrons form nuclei far more often than protons do (about 12 % against 2 % per pellet, and about 50 % right after a proton).

**Power (range), guns 1 and 2.** Mouse wheel, + / − keys or the 💪 button (which wraps around). Five levels: range **15 · 30 · 50 · 70 · 90** units. The maximum is the arena radius (90), and a pellet is removed the moment it would leave the arena, so a shot never reaches beyond the game space. Pellets per shot and power are saved per gun in localStorage (`cv.s3g.pne.v1`).

**Electrogun (key 3).** A flickering lightning bolt to the atom nearest the crosshair, which then jumps to the nearest not-yet-struck atom within 10 units. Struck atoms become **ions**: atoms with electronegativity 2.6 or higher (N, O, F, Cl, Br, S, I, …) gain electrons (−), the others lose them (+); noble gases are left alone. Ions push each other apart (same sign) or pull together (opposite sign) within 14 units.

**Electrogun electrics.** Two settings, saved in localStorage with the others:
- **Amps** (right-click or the ⚡ button): **1 · 2 · 3 · 5 · 10**. In the game, amps = the number of simultaneous bolts (1 A per bolt). Each bolt starts on its own atom (the aiming cone widens a little with more bolts); a bolt with nothing to hit forks into empty space.
- **Volts** (wheel, + / − or the 🔋 button), logarithmic steps. Volts set the reach and the number of jumps:

| Volts | Real-world idea | Reach | Jumps |
|---|---|---|---|
| 0 V | off: no current flows, no bolt | 0 | 0 |
| 1.5 V | AA battery | 8 | 0 |
| 230 V | mains socket (UK / Europe) | 15 | 1 |
| 10 kV | static spark | 25 | 2 |
| 1 MV (default) | big Van de Graaff generator | 35 | 4 |
| 100 MV | lightning | 45 | 6 |
| 1 GV | upper end of lightning estimates | 60 | 8 |
| 1 TV (10¹² V) | pulsar wind (approximate) | 90 (the arena radius) | 12 |

- **Watts = volts × amps**, shown next to the buttons (W, kW, MW, GW, TW). Bolts get brighter and hotter in colour as watts climb: dull orange for a few watts, yellow, white, then blue-white and violet-white up at terawatts, with more glowing strands.
- **Energy per strike, joules = watts × 0.3 s** (every strike lasts 0.3 s) picks the effect: under **10 J** a spark only (no ion) · **10 J to 1 MJ** makes ions · **1 MJ to 1 GJ** also breaks all the struck atom's bonds · **1 GJ and more** strips every electron (a bare nucleus, charge +Z, e.g. O⁸⁺).
- **Charge per strike, coulombs = amps × 0.3 s** sets the ion charge size: under 0.9 C ±1 · from 0.9 C ±2 · from 2.5 C ±3. Charges of 2 or more get a bigger + / − marker in the Grid charge display.

Examples: 230 V × 10 A = 2.3 kW, 690 J, 3 C → makes ions of charge 3 · 100 MV × 3 A = 300 MW, 90 MJ, 0.9 C → breaks bonds · 1 TV × 10 A = 10 TW, 3 TJ → strips electrons.

The help panel (H) has an **electrics card** with well-known real figures: AA battery 1.5 V, car battery 12 V, mains 230 V (a 13 A plug fuse allows about 3 kW), a static shock of a few thousand volts, UK power lines up to 400 kV, lightning about 100 MV (estimates reach about 1 GV) with about 30 kA typical peak current, and a pulsar at about 10¹² V or more (approximate). The game's 0.3 s strike is much longer than a real lightning stroke (under a millisecond); it is a game convention, so energies are bigger than in reality.

**Mix shotgun, internally shotgun5 (the key left of 1, backquote; key 5 belongs to the CHAOS shotgun).** The same pellets-per-shot modes, beam width limit and power (range) as guns 1 and 2, but every pellet is a random pick from a mix, so each shot is different:
- **string squiggles** (violet, wriggling): a glimpse of the tiny string scale, like the Stage 0 strings; a hit makes the atom vibrate (energy);
- **protons** (red) and **neutrons** (blue): exactly the gun 1 and gun 2 pellets, with the same hits (push, proton blast, neutron capture, nuclei);
- **charge dots** (red + or blue −): give the atom they hit that charge (an ion, up to ±3);
- **light dots**: bright, flickering, very fast (160 units/s, more than twice a proton) and short-lived; a hit excites the atom;
- **sound**: a small expanding translucent ring, a pressure wave that nudges every atom it sweeps over; when the Grid **pressure** plates are on, each ring also sends a circular ripple across them.
Rough mix: strings 24 %, protons 16 %, neutrons 16 %, charges 18 %, light 14 %, sound 12 %.

Isotopes and ions are a game layer: "What did I build?" still identifies the neutral molecule.

## Grid panel (`js/s3g-grid.js`)
Press **G** or the **▦ Grid** button. Four toggles, saved in localStorage (`cv.s3g.grid.v1`):
- **Charge display** (on by default): every charged atom gets a small **+** (red) or **−** (blue) marker on its surface and a very subtle red / blue glow. The charge is the ion charge plus a partial charge from bond polarity: for each bond, `q += 0.12 × (partner electronegativity − own electronegativity) × bond order` (water: O ≈ −0.30, each H ≈ +0.15). The marker sits on the side facing away from the atom's bond partners, so molecules show their + and − ends. RDKit's in-browser build has no Gasteiger charge function, so this electronegativity rule is used for everything.
- **Gravity** (off): atoms and proton pellets fall slightly (1.2 units/s²). Neutron pellets always have their own slight gravity.
- **Temperature, kelvin** (off): three flat translucent layers at heights −45, 0 and +45 (base 260 K, 295 K, 330 K) with labels that follow the ship. A layer bulges up and turns red where nearby matter is hot (fast, energetic, unbonded atoms, like a gas) and dips and turns blue where it is cold (bonded molecules, like a liquid or solid). The local temperature sets how fast atoms jiggle.
- **Pressure, kilopascals** (off): two plates. Pressure = 101.3 × (atoms ÷ 70) × (1 + 0.3 × average energy); the higher it is, the closer the plates come (gap 150 down to 30 units). Each plate dents locally over crowded spots. Pressure nudges all atoms towards the centre and squeezes atoms back between the plates.

## Bots (3D)
These are 3D versions of the v118 bots. Each one is a glowing core with a spinning ring and a name tag, info line and speech bubble above it. Everything runs locally: no multiplayer, no Firebase. Press **J** to deploy all of them or remove them all. From code, use `CHEMVENTUR.Stage3Game.Bots.spawn('scientist')`, `.spawnAll()` or `.removeAll()`.

| Bot | v118 (2D) | Stage 3 (3D) |
|---|---|---|
| 📦 Collector (cyan) | `ai-players-v118.js`: flies to the nearest atom, cautious, Proton gun | Flies to the nearest loose atom and collects it into its own tray (`C×2 O×4`). It always leaves at least 40 atoms in the arena. |
| 🔬 Scientist (magenta) | Looks for pairs of atoms close together and moves between them ("fusion"); otherwise switches guns and makes atoms; Gluon gun | Finds two atoms with free valence close together, flies between them, pulls them together and **bonds** them. Otherwise it makes H/C/O/N atoms. After 10 s, then every 15 s, it asks **RDKit + PubChem** what its biggest build is ("🔬 Eureka! I synthesised Aziridine (C2H5N, CID 9033)"). |
| 💥 Chaos (red) | Random moves, random gun every 0.5 s, lunges at atoms; Anti-gun | Jittery 3D flight and lunges. Every 0.5 s it picks a random gun: **kick** (shockwave that energises nearby atoms), a random **c2c note dot**, or **rip** (breaks a bond). |
| 💚 Helper (green) | Follows players at 100–200 px, copies their gun | Follows your ship at 10–20 units and copies your gun. Every 12 s it **gifts** you one atom of your selected element (added to your Collected tray). |
| 📰 Reporter (orange) | Random flight; first snapshot after 5 s, headline + flash screenshot every minute | The same 3D flight, flash and timing, with the same 20 headlines. It saves 320×180 snapshots in localStorage (`s3g_reporter_screenshot_*`, last 5). |
| ⛪ Peace (pink) | Gentle sine float, glow, a quote from many traditions every 15 s | Gentle 3D sine float with a pulsing halo, using the same 62 quotes. |
| 🏠 Homeless (brown) | Slow drift, collects stray free electrons, counts `e⁻` | Slow drift. Stage 3 has no free electrons, so it collects **lone H atoms** (one electron each) and shows `e⁻: n`. |
| 💕 Lover (pink) | Orbits the player ship with little hearts | Orbits your ship in 3D with three hearts, centred a little ahead of the ship so it stays out of the camera. |
| 🔩 Scraper (violet) | **Not in v118.** Based on v114 Gun 8 "antimatter scrapping" (bigger atoms give more scrap) | When the arena is crowded, it hunts the heaviest loose atoms and annihilates them into scrap (+1 + Z/5). |
| 🏭 Produce (lime) | **Not in v118.** Based on v118 molecule rain | Hovers high and produces a PubChem 3D molecule every 8 s (water, ethanol, benzene, …) and drops it in. Offline it hand-builds water. It pauses when the arena is near the atom limit. |

Bots run on game time, so they freeze with P. Their atoms and bonds don't count as *your* FIRST DISCOVERIES.

## c2c tone gun
Each dot gets its own hue (one per pitch class, `hsl(pc·30°)`), its own size (shrinking up the scale) and its own Web Audio tone in equal temperament (A4 = 440 Hz, C4 = 261.63 Hz, C5 = 523.25 Hz). The dots fire one after another, 85 ms apart. There is no mic input.

| Note | Effect on an atom it hits |
|---|---|
| C4 (root) | **bond**: pulls the hit atom to its nearest neighbour and bonds them if valence allows |
| C5 (octave) | **resonance**: raises the bond order of the hit atom's weakest bond (1→2→3) |
| sharps (C#, D#, F#, G#, A#) | **dissonance**: breaks one bond on the hit atom |
| other naturals (D E F G A B) | **harmony**: a gentle push plus bonding energy |

## Molecule input (`js/s3g-molinput.js`)
One input for every molecule in Stage 3. The 🔎 button (top right row) opens the data window with a search box; "What did I build?", the Scientist and Produce bots and the molecule rain all go through the same file, so every molecule ends up as the same record.

| You type or paste | Example | Needs PubChem? |
|---|---|---|
| SMILES (isomeric, aromatic, charged, salts) | `CCO`, `c1ccccc1`, `F/C=C/F`, `[NH4+]`, `OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O` | no: RDKit reads it, PubChem adds the name |
| molfile or SDF block | paste the whole block (V2000 or V3000) | no; a pasted 3D block keeps its own 3D coordinates |
| InChI | `InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3` (or `1S/…`) | yes |
| InChIKey | `LFQSCWFLJHTTHZ-UHFFFAOYSA-N` | yes |
| PubChem compound number | `702`, `CID 702`, `cid:702` | yes |
| CAS number (check digit tested) | `64-17-5` | yes |
| name (common or IUPAC, spaces fine) | `caffeine`, `acetic acid`, `2-propanol` | yes |
| molecular formula | `C2H6O`, `CO₂`, `NH₄⁺`, `SO4 2-`, `Ca(OH)2`, `CH3CH2OH` | yes; lists up to 10 matches to pick from |

- **Auto-detect**, or force a type with a prefix: `smiles:`, `inchi:`, `inchikey:`, `cid:`, `cas:`, `name:`, `formula:`. `CO` reads as SMILES (methanol); `formula: CO` gives carbon monoxide.
- **Clean-up**: spaces, curly quotes, zero-width characters, unicode subscripts and superscripts (`H₂O`, `NH₄⁺`), unicode dashes and minus signs.
- **Bad input** gets a plain message in the status line and the window: open branch, open ring, open bracket, wrong CAS check digit, cut InChI, fake element, and so on.
- **RDKit first** (local): validation, canonical SMILES, InChI, InChIKey, formula, mass, charge, 2D drawing and atoms. **PubChem second**: name, synonyms, compound number, properties and the 3D conformer.
- **PubChem calls**: SMILES, InChI, names and molfiles go by POST, so `/`, `\`, `#` and spaces never break a URL. Built molecules are matched by InChIKey first. At most about 4 requests a second, a 10 second timeout, up to 3 retries with backoff for HTTP 503, 429 and network hiccups, then 20 seconds of failing fast so an offline game doesn't keep waiting.
- **Cache**: memory plus localStorage (`cv.stage3.v1:mi1:…`). "Not in PubChem" answers are checked again after a day.
- **Offline**: SMILES and molfiles still give the full structure from RDKit (no name). Names, formulas, InChI, InChIKey, CAS and compound numbers say clearly that they need PubChem. "What did I build?" shows `Offline: C2H6O (name unknown)` instead of an error. RDKit itself comes from unpkg, so the very first visit needs the internet.
- **Data window**: Name (hover for synonyms), Formula, Charge, Read as / You built, SMILES 📋, InChI 📋, InChIKey 📋, weight, XLogP, TPSA, PubChem link 📋, Source (RDKit, PubChem, 3D conformer, cache, offline), the RDKit 2D drawing, match buttons, and **⬇️ Drop into the arena** for looked-up molecules.
- **Record** (`CHEMVENTUR.MolInput.resolve(text)`): `smiles`, `flatSmiles`, `inchi`, `inchikey`, `cid`, `name`, `iupac`, `synonyms`, `formula`, `mass`, `exactMass`, `charge`, `xlogp`, `tpsa`, `atoms` and `bonds` (with hydrogens), `coords3D`, `molblock`, `molblock2D`, `svg`, `choices`, `alt`, `sources`, `notes`. Game builds: `MolInput.fromBuild(molblock)` and `MolInput.toSmiles(molblock)`.

## Camera ingredient reader (`js/s3g-camera.js`)
The 📷 button (top right row) opens a small camera thumbnail. Point it at a product label, press **📖 READ**, and each ingredient becomes a chip. Tap a chip to drop that molecule into the arena, or press **⬇️ Drop all** (they spread in a ring in front of the ship).
- **Reading the text:** the browser's own `TextDetector` when it has one (Chrome on Android), otherwise Tesseract.js, downloaded the first time from jsDelivr. The picture stays on the phone.
- **No camera, or the label is hard to read:** type or paste the ingredients into the box and press ⏎ Use text.
- **What counts as an ingredient:** text after "Ingredients:" up to the allergy or nutrition block, split at commas and brackets, percentages and weights removed, headings like "contains" skipped, junk skipped, at most 24. E-numbers become names (E330 is citric acid, E211 sodium benzoate, about 50 common ones). "Sugar (Beet Sugar)" gives both.
- **Lookup:** each name goes through `MolInput.resolve('name:…')`, so it gets the real 3D shape from PubChem when there is one, or the flat RDKit layout. Mixtures such as "flavourings" have no single molecule and show ✖.
- **Privacy:** the camera starts only when you press 📷, and every track is stopped on ✕.
- Code: `CHEMVENTUR.Stage3Game.Camera` (`.parseIngredients(text)`, `.useText(text)`, `.readNow()`, `.dropAll()`, `.items`).

## Long-press = right-click (`js/s3g-ctxmenu.js`)
Hold any HUD button for half a second (or right-click it, or Shift+F10) and a card opens next to it. The tap that ends the hold does not press the button.
- **Gun buttons:** the gun's settings as − / + steppers (speed, range, cooldown, energy, pellets, spread, radius, strength, time scale), the **pellets / power** buttons for guns 1, 2, 3 and MIX (what the right-click and the wheel did), and ↺ Reset. Choices are remembered in `cv.s3g.gunopts.v1`.
- **Every other button:** its full tooltip text, because a phone has no hover.
- Code: `CHEMVENTUR.Stage3Game.Ctx` (`.open(button)`, `.optionsFor(id)`, `.set(id, key, value)`, `.reset(id)`).
- Test: `NODE_PATH=/opt/npm-tools/node_modules node stage3-game/tests/s3g-camera-ctx-headless.js` (fake camera, no network).

## Spectrum and similar molecules (`js/s3g-extras.js`)
Both sit in the molecule data window (🔎 or "What did I build?"), and the camera's ⓘ button opens that window for an ingredient.
- **📊 Spectrum:** a mass spectrum calculated from the formula and the natural isotope abundances (bars at m/z, tallest = 100%), plus the exact and average mass. It is **computed, not measured**. Measured spectra (mass, NMR, IR) are one tap away: "Measured spectra on PubChem ↗". Salts, brackets and rare elements are not calculated.
- **🔗 Similar molecules:** PubChem's 2D similarity search (90% or more alike), up to 8 results. Tap one to open it in the same window.

## Shared molecules (multiplayer, `js/s3g-net.js`)
Every molecule a player drops (PubChem, lookup box, camera) appears in everyone's game in the room, at the same place. Rain and shots are not shared yet. Same gate as the ghost ships: "Show me to others" on, in a room, "Show me in the room list" on. At most 150 atoms per molecule, one drop per player per 0.4 s, and at most 6 of one player's molecules stay in your arena (the oldest fades out when a 7th lands). The message names the player: "🦊 Ada dropped C6H8O7". Incoming data is cleaned before it touches the arena. The database rules for `games/chemventur/spawns/<room>` are in `net/presence-ship.rules.addition.json` and **must be published by hand** like the ship rules; until then the option says the spawn rules are not published.

## Hull and scrap window
The 🛠️ window has a ✕ button. Closing it leaves a small chip (🛠️ and the hull %) in the same corner, so it never covers the fire button; tap the chip to open it again. Phones start with it closed, computers open. The last choice is remembered (`cv.s3g.hullpanel`).

## Stages 0 to 3
The start screen cards open the older game straight in that stage (`game-v118.html?stage=0|1|2`). Stage 3 is this game. Stage 4 is shown as coming soon.

## Files
```
index.html                 page + boot snippet
css/stage3-game.css        neon HUD
js/stage3-chem.js          shared chemistry: elements, PubChem, RDKit, cache (same file as the Stage 3 overlay)
js/s3g-molinput.js         one molecule input: SMILES, InChI, InChIKey, CID, CAS, name, formula, molfile -> one record
js/s3g-core.js             config, elements/CPK, maths, molblock parser, C2C note series
js/s3g-audio.js            Web Audio (tones, blips)
js/s3g-world.js            pure simulation: atoms, bonds, projectiles, physics
js/s3g-game.js             three.js scene, input, HUD, guns, identify, rain, debug hook
js/s3g-guns.js             the old gun rack as tunable guns (ATOM, SHOT, ANTI, GRAV, TIME, rain)
js/s3g-pne.js              guns 1–3 and 5: shotgun1proton, SHOTGUN2neutron, Electrogun (amps, volts, watts), shotgun5
js/s3g-grid.js             Grid panel: charge markers, gravity, temperature layers, pressure plates
js/s3g-steering.js         steering modes (Classic, Cessna, Gamepad), options window, touch sticks, instruments
js/s3g-discovery.js        FIRST DISCOVERY banners (discovered set, queue, localStorage, K toggle)
js/s3g-camera.js           camera ingredient reader: label -> molecules
js/s3g-extras.js           spectrum + similar molecules in the data window
js/s3g-ctxmenu.js          long-press / right-click options on every button
js/s3g-bots.js             10 bots in 3D (v118 Collector/Scientist/Chaos/Helper/Reporter/Peace/Homeless/Lover + Scraper, Produce)
tests/s3g-headless.js      headless Chrome test (puppeteer-core)
tests/s3g-bots-headless.js headless Chrome test for the bots
tests/s3g-guns-headless.js headless Chrome test for guns 1–3 and the Grid panel
tests/s3g-electrics-headless.js headless Chrome test for the Electrogun electrics and shotgun5
tests/s3g-steering-headless.js headless Chrome test for steering modes, options, touch sticks and a mocked gamepad
tests/s3g-molinput-headless.js headless Chrome test for the molecule input: every input type, bad input, mocked offline and 503, live PubChem (LIVE=0 skips), data window
screenshot-*.png
```
CDNs (pinned): three.js `0.169.0` (jsDelivr, unpkg fallback) and RDKit.js `2025.3.4-1.0.0` (unpkg). Lookups use the PubChem PUG-REST API, and results are cached in localStorage under `cv.stage3.v1:`.

## Attaching it to ChemVentur later
1. Copy `css/stage3-game.css` and `js/s3g-*.js` into the main repo. `js/stage3-chem.js` is shared with the Stage 3 overlay, so keep only one copy.
2. Load the scripts in this order: `stage3-chem.js`, `s3g-molinput.js`, `s3g-core.js`, `s3g-audio.js`, `s3g-world.js`, `s3g-game.js`, `s3g-guns.js`, `s3g-discovery.js`, `s3g-bots.js`, `s3g-pne.js`, `s3g-grid.js`, `s3g-steering.js` (as in `index.html`). Discovery, bots, guns 1–3 and the Grid are optional; the game runs without them.
3. Mount the game into any sized container, e.g. a full-screen overlay div:
```js
const box = document.getElementById('stage3-game-overlay');      // position:fixed; inset:0
CHEMVENTUR.Stage3Game.boot(box, { autostart: true }).then(() => { /* ready */ });
CHEMVENTUR.Stage3Game.pause(); CHEMVENTUR.Stage3Game.resume();
CHEMVENTUR.Stage3Game.destroy();   // removes canvas, HUD and listeners
CHEMVENTUR.Stage3Game.identify();  // same as B
CHEMVENTUR.Stage3Game.fireC2C('chromatic' | 'major');
```
`CHEMVENTUR.Stage3Game.debug` (`state()`, `fireC2C()`, `identifyEthanolSkeleton()`, `swap()`, `sampleCanvas()`) is there for tests.

## Tests
```
npm i puppeteer-core            # dev only
python3 -m http.server 8877     # in this folder
node tests/s3g-headless.js http://127.0.0.1:8877/
```
The test checks:
- the game boots with no errors and three r169 loads
- WebGL draws (non-black pixels, draw calls > 0)
- c2c 13 gives exactly 13 projectiles with 13 distinct colours and sizes, and the oscillator frequencies match ET C4…C5
- c2c 8 gives exactly 8 projectiles (261.63 … 523.25)
- the C key toggles the label
- the atom gun (key 6), the c2c gun (key 4) and flight work
- C–C–O is identified as Ethanol (CID 702) and the 9-atom 3D conformer swap works
- FIRST DISCOVERY banners:
  - Shift+K resets discoveries and K toggles the banners
  - a first C–C bond shows `FIRST DISCOVERY: Single bond`, the camera stays on the chase position, the game slows down briefly and is back to 1× after the banner
  - the banner hides after about 2.5 s and the discovery is saved in localStorage
  - a second identical bond shows nothing
  - overlapping discoveries (Carbon, Oxygen, Ethanol) queue, with `FIRST DISCOVERY: Ethanol` showing the PubChem name
  - identifying Ethanol again shows nothing


`node tests/s3g-bots-headless.js http://127.0.0.1:8877/` runs the bots test:
- J deploys all 10 bots and every bot moves
- each bot does its job: the Collector collects, the Scientist bonds atoms and gets an RDKit + PubChem answer, Chaos acts at least 3 times, the Helper follows, copies your gun and gifts, the Reporter's snapshot lands in localStorage, the Peace Bot quotes, the Homeless Bot collects H, the Lover orbits at radius about 8, the Scraper annihilates a Br atom, and the Produce Bot produces PubChem molecules
- name tags render, J removes all bots, and there are no page errors
- for `screenshot-bots.png`, the test lines the bots up in front of the ship

`node tests/s3g-electrics-headless.js http://127.0.0.1:8877/ [screenshotDir]` runs the electrics and shotgun5 test:
- Electrogun HUD (amps, volts, watts); volts steps 0 V … 1 TV with + / −, wheel and the 🔋 button; reach and jumps per step
- right-click and the ⚡ button cycle amps; amps 1 · 2 · 3 · 5 · 10 give exactly that many bolts (also into empty space); 0 V gives none
- watts readout = volts × amps for seven combinations, with joules and coulombs
- effect tiers: spark (0.45 J), ions with charge size −1 / −2 / −3 by coulombs, bonds broken (30 MJ), bare nucleus O⁸⁺ (300 GJ), bigger markers, discoveries
- bolt colour and brightness rise with watts; the help card has the real-world figures
- shotgun5: key 5, HUD, right-click and power; pellet counts and beam width; every component appears across 30 shots and is drawn; range within the arena; charge, string and light effects; sound rings nudge atoms and ripple the pressure plates; first-shot banner; frame rate with x31 held; no page errors
- screenshots `electro-amps.png` and `shotgun5.png`

`node tests/s3g-guns-headless.js http://127.0.0.1:8877/ [screenshotDir]` runs the guns and Grid test:
- key map (5 = shotgun5), rain on M, HUD labels such as `shotgun1proton x7`
- right-click cycles pellets per shot with no browser menu; right-drag still steers; the HUD button cycles too
- pellet counts 1 · 3 · 7 · 15 · 31 for both guns; beam never wider than half the ship's width, also in flight
- power via + / −, wheel and button; every range within the arena; a full-power shot stops at 90 units and a shot outwards stops at the arena edge
- neutrons are blue and bigger, fall under gravity and disappear within 3 s
- 2,000 simulated hits each: neutron nucleus rate well above the proton blast rate; 6 rapid proton hits always blast; isotopes ²H / ³H; proton + neutron → ³He; real pellets hit and push an atom
- Electrogun: chain of 5 atoms (O− H+ C+ N− Cl−), cap of 7 struck atoms of 10, no jump beyond 10 units, bolt drawn and fading, markers on ions, water partial charges
- Grid: panel opens and closes with G; each toggle on and off (charge markers, gravity makes atoms fall, temperature layers with kelvin labels, pressure plates with a kilopascal label that close in when atoms are added and nudge atoms together); settings persist after reload
- frame rate while holding fire at x31 and full power (guns 1 and 2)
- FIRST DISCOVERY banners for proton blast, neutron nucleus and ion; no page errors
- screenshots `gun1-spray.png`, `gun2-neutron.png`, `gun3-electro.png`, `grid-panel.png`

`node tests/s3g-steering-headless.js http://127.0.0.1:8877/ [screenshotDir]` runs the steering test (155 checks): picker and defaults, persistence, Classic through the command object, Cessna keys, assist levels, soft turn-back, options window, multi-touch sticks on phone and tablet sizes in landscape and portrait (no overlap with the touch bar), left-handed swap, and a mocked `navigator.getGamepads`.

## 📷 Readers: camera, QR codes, barcodes and ingredient text (`js/s3g-readers.js`, `js/s3g-ingredients.js`)
Point the phone at a product in the shop and its molecules appear in the game. The **📷** button (top right) opens a small camera window (⤢ makes the picture bigger, 🔄 switches front/back camera).
- **Codes (automatic):** QR codes and barcodes are scanned continuously while the camera is on. A product barcode (EAN / UPC, check digit verified) is looked up in **Open Food Facts** and its ingredient list is read. A QR code with a web address shows a 🔗 chip and is **never opened by itself**. A QR code holding text is read as an ingredient list or, otherwise, as a molecule (SMILES, CAS, InChI, name, formula).
- **Text:** **📝 Read text** takes one picture of the label and reads the letters with Tesseract.js (language choice next to it). What it read is shown in an editable box, so a misread letter can be fixed and parsed again.
- **No camera?** 🖼 loads a photo from the gallery (codes first, then text), or type or paste ingredients into the box.
- **Chips:** each ingredient is looked up through the one molecule input (`MolInput`). 🧊 = real 3D conformer, ▱ = flat 2D layout, ❌ = not in PubChem, ⚪ = cannot be one molecule (flavourings, oils, starch, caramel …). Tap a chip for the data window, **➕** to drop that molecule in front of the ship, **⬇ Spawn all** for the whole list in a row. Press START first.
- **E-numbers and everyday words:** `Ingredients.E` maps about 100 E-numbers to molecule names (mixtures such as E150d are marked as skipped); `Ingredients.FOOD` maps words such as sugar → sucrose, salt → sodium chloride, vitamin C → ascorbic acid. Labels in English, Polish, German, French, Spanish and Italian are understood for the "Ingredients:" marker and the cut-off words (may contain, nutrition …).
- **Privacy:** camera pictures never leave the device. A barcode number goes to Open Food Facts (answers are saved 30 days in `localStorage` key `cv.s3g.readers.v1`), ingredient names go to PubChem.
- **Libraries load only when needed:** the browser's built-in `BarcodeDetector` is used where it exists (Chrome on Android); otherwise ZXing (`@zxing/library` 0.21.3) loads on the first scan, and Tesseract.js (5.1.1) on the first "Read text". Each has two CDN addresses (jsDelivr, then unpkg).
- From code: `CHEMVENTUR.Stage3Game.Readers.open()`, `.feedText('water, sugar, E330')`, `.feedCode('5000112637922')`, `.debugState()`; `CHEMVENTUR.Stage3Game.Ingredients.parse(text)`.

**Tests**
- `node tests/s3g-ingredients-node.js` runs 20 checks on the ingredient parser (no browser).
- `node tests/s3g-readers-headless.js [screenshotDir]` runs 45 checks on the window with Playwright and Chrome: Chrome's fake camera, mocked Open Food Facts, mocked PubChem and a stubbed text reader (two-CDN fallback included).
- **Not covered:** the real ZXing and Tesseract.js libraries, the real PubChem and Open Food Facts services (not reachable from the build machine), a real camera and a real phone. Try a few real products and report which ones fail.
## ⚙️ Gun options and player level (`js/s3g-gunopts.js`)
**Right-click** (or **long-press** on a phone) on any gun button opens that gun's options window; the **⚙️** button in the top bar opens it for the gun in your hands. The window opens above the gun bar and never covers a gun button. Contents:
- **Player level** (one choice for all guns): 🙂 Easy = guns fire 1.5× as often and rack-gun shots live 30% longer; 🧪 Normal = the game as designed; 😈 Hard = fire 30% slower, shots live 20% shorter and fly 15% faster. **Stage 3 has no health or energy yet, so for now the level only changes how generous the guns are.** The numbers are in `LEVELS` at the top of the file.
- **Fire rate** (every gun): ×0.25 to ×4, multiplied with the level. The game's single fire cooldown counts down at `GunOpts.rate(gun)` times real time (one line in `s3g-game.js`).
- **Per gun:** guns 1, 2 and ✳: pellets per shot and power (the game's own settings, still saved in `cv.s3g.pne.v1`); electrogun: amps and volts; c2c: 13 / 8 mode; atom gun: element list; shotgun: pellets, spread, shot speed; anti: shot speed and range; gravity: speed, range and push / pull; time: speed, range and bubble slow factor; rain: on / off.
- **Reset this gun** and **Reset all**. Saved in `localStorage` key `cv.s3g.gunopts.v1`.
- The right-click on the *game canvas* still steers (right-drag) and the pellet cycling button and the wheel still work as before.
- Test: `node tests/s3g-gunopts-headless.js [screenshotDir]` (65 checks on a stub game: all 13 guns, levels, sliders, saving, long-press, window never covering buttons, small phone screen). The live game loop (three.js) can not be run on the build machine, so try it once by hand.

## Keyboard layer and stage selector (`js/s3g-keys.js`, `js/s3g-stages.js`)
- **One bindings table** for every action (flying, firing, guns, toggles). Keys are matched by `event.code`, the physical place of the key, so every layout works (Polish, German, French, Russian, Greek, Dvorak and so on). Defaults are exactly the old key map.
- **Layout-aware names:** `navigator.keyboard.getLayoutMap()` where it exists (Chromium) shows the character printed on your own key; elsewhere the name is learned from your key presses; otherwise it is derived from the code. Help, gun hints and buttons all use these names.
- **🔤 Keyboard options** (button top-left, or F2): click a key box, press the new key. Two keys per action. Escape cancels, Backspace clears. A key already in use shows who owns it and offers "Take it". Presets: W A S D, arrow keys, E S D F, I J K L, left-handed numpad. Reset all. Saved in `localStorage` as `cv.s3g.keys.v1`.
- **The button only shows when a keyboard is detected**: a fine pointer with hover (mouse or trackpad), or the first real key press. A touch-only phone never sees it until a key is pressed. There is never an on-screen keyboard.
- **Input hygiene:** hotkeys are ignored while Ctrl, Meta, AltGr or Alt are held, during IME composition and when the focus is in an input, textarea, select or editable element. Held keys are cleared when the window loses focus or the tab is hidden.
- **Opening screen = options and stage selector:** Stage 3 (this game), Stages 0, 1 and 2 (link to the older `game-v118.html`), Stage 4 "coming soon", then the steering picker (Classic stays the default) and a link to the keyboard options.
- Steering modes (Classic, Cessna, Gamepad) read their keys from the same table, so presets change how you fly in every mode.

`node tests/s3g-keys-headless.js http://127.0.0.1:8877/stage3-game/ [outDir] [screenshotDir]` runs the keyboard and stage selector test (80 checks): defaults, rebinding, conflicts, presets, labels, guards, keyboard button visibility, no on-screen keyboard, stage selector, screenshots `keys-phone-start.png`, `keys-phone-window.png`, `keys-desktop-start.png`, `keys-desktop-window.png`.

## Caveats (it's a beginning)
- Multiplayer is opt-in and off by default: other players are ghost ships with name tags from their approved useRbox profile (tap a tag or press I for their profile). Ship positions need the database rules in `net/presence-ship.rules.addition.json` to be published first. See `net/README-NET.md`.
- Bonds are simple springs with 1-3 repulsion. Geometry is approximate, not real VSEPR. The PubChem conformer swap shows real geometry.
- Rain and identification need network access (PubChem, unpkg for RDKit). If RDKit is unavailable or can't parse the build, identification sends the molblock straight to PubChem. Without network, the rain falls back to random H/O atoms.
- Browsers only allow sound after a user gesture (the START button handles this).
- Tested in headless Chrome (SwiftShader), including emulated touch. Real phones, tablets, controllers and non-Latin keyboards have not been tried by hand yet.

## Scrap crew and the Scrapper Scientist (`js/s3g-crew.js`)
A small crew of helper bots works for your ship, and a scientist explains every scrapping function. Pure addition: it wraps `GunRack.tick` and the help list and reads `ScrapNet` (`js/s3g-scrapnet.js`). It is on at the start; `?crew=0` starts without it, `?scientist=1` opens the lesson panel at the start. Your choice (deploy or recall) is remembered in `localStorage` under `cv.s3g.crew.v1`.

| Bot | What it does |
|---|---|
| 🔩 Scrap Bot | Flies out on a gluon tether, grabs incoming scrap (debris) first and loose METAL atoms second (never your own loose non-metal atoms), carries up to 5 atoms, flies home and drops them in the scrap hold. Debris it removes can no longer hit the hull. |
| 🔧 Repair Bot | Hovers at the hull and welds with ONE METAL ATOM at a time (4% hull each). It refuses non-metals and says why. |
| 🛡️ Escort Bot | Flies ahead of the ship and knocks debris that is aimed at you away before it hits (now also shoots, see crew part 2 below). The knocked-away atom stays loose scrap for the Scrap Bot. |
| 🧑‍🔬 Scrapper Scientist | Floats by the ship, talks in speech bubbles, warns when the hull is hit, and has an 11-lesson panel: the scrap net (gun 6 on key N, half the speed of light), gluon webs, the metal only rule, repair, damage, self-scrapping, the crew, the older bots, the controls and the free-for-fun rule. |

Every letter key is already taken, so the crew uses symbol keys and buttons:

| Input | Action |
|---|---|
| `[` or the 🛸 Crew button | deploy / recall the crew |
| `]` or the 🧑‍🔬 Scientist button | open / close the Scrapper Scientist panel |
| `\` (backslash) or the ◀ ▶ buttons | next / previous lesson |

A key you moved to one of these in the keyboard window (F2) wins; the crew leaves it alone. Test: `node tests/s3g-crew-headless.js http://127.0.0.1:8877/stage3-game/ [screenshotDir]` (17 checks: deploy, panel and lessons, collecting, metal only welding and refusal, deflecting, reactions, recall, old bots on J, help list, no console errors).

## What is still missing for "full functionality" (plain list)
- Stage 4 (shown as "coming soon").
- Multiplayer: ghost ships exist but are off by default, need the published database rules (`net/presence-ship.rules.addition.json`), and there is no shared world (atoms, bonds, scrap and hulls are not synced) and no subscription check yet. Plan: only multiplayer needs a subscription, everything else stays free until a REAL popCoin exists.
- Stages 0, 1 and 2 are still the older game (`game-v118.html`), reached by links; there is no in-game stage switch from Stage 3 (`patches/main-stage3.patch` is not applied).
- Real phones, tablets, controllers and non-Latin keyboards are untested by hand; phone tilt steering, controller remapping and haptics are not done.
- No saved progress between visits except settings (score, discoveries, hull and the scrap hold start fresh).
- Bond geometry is simple springs, not real VSEPR.
- Known weak spots from the readme: chemistry lookups need network access (PubChem, RDKit); a few older tests need special set-up.

## Crew part 2: parts, shooting, suggestions (`js/s3g-crew-parts.js`) and shotgun 5 multidimensional spray (`js/s3g-multidim.js`)
Both files are additions for Stage 3 only (`js/guns.js` of Stages 1 and 2 is untouched).

**The crew works on its own while the game runs** (started and not paused; paused = the crew waits). No commands are needed. With multiplayer ghost mode on (`CHEMVENTUR.net` joined to a room) the crew keeps working the same way and the panel names the room and the number of other ships. Ghost ships are only drawn, so your scrap, parts and bots stay yours.

| New | What it does |
|---|---|
| 🧰 Parts Bot | Crafts scrapped METAL into parts and delivers them to the ship: **hull plate** 3 metal (+15% hull) · **net cartridge** 2 metal (the next net you fire is BIG, radius 8 instead of 4.5) · **ammo clip** 1 metal (10 proton rounds). Below 70% hull it keeps the metal for welding. A recalled Parts Bot finishes its part first, so no metal is lost. |
| 🔧 Repair Bot | Installs hull plates first when the hull is 85% or lower, then welds with raw metal as before. |
| 🛡️ Escort Bot | Now SHOOTS: real proton pellets (the shotgun 1 system in `s3g-pne.js`, owner `crew`) at scrap heading for the ship. Each hit shoves the piece away, the third hit knocks it off course for good (it stays loose scrap for the Scrap Bot). It spends ammo; with no ammo it pushes pieces away by hand. |
| 🧑‍🔬 Scientist | **Suggests** what to press from what is happening (hull, metal, parts, incoming scrap, selected gun, ammo, other players), for example "Hull 40%, you have 3 metal atoms: press U", "Scrap cloud incoming (5 pieces). Press N and fire the net ahead of the ship". Said out loud at most every 7 seconds, the same one at most every 25 seconds; always shown in the panel. Four new lessons (15 in all). |
| 🧩 Ship parts panel | In the HUD under the hull panel: plates, cartridges, ammo, what is being crafted, the crew status and the latest suggestion. A phone shows one short line instead. |

New key: `'` (apostrophe) or the button installs a hull plate by hand. Net cartridges load by themselves when you fire the net (N).

**Shotgun 5 (the mix shotgun, key left of 1)**: every shot also sprays 24 to 48 extra bits, following the pellets-per-shot setting (x1 = 24, x3 = 30, x7 = 36, x15 = 42, x31 = 48): half are **vibrating strings** (a line pinned at both ends, wiggling in a standing wave of harmonic 1 to 4; violet, magenta, cyan, gold; three shimmering copies each), the rest **red protons, blue neutrons and yellow electrons** (the electrons buzz in a small spiral). The real pellets are unchanged. Performance: one pooled line buffer for all strings (cap 160) and instanced meshes for the bits (cap 128 of each kind), the oldest slot is recycled. A bit that reaches an atom gives it a small energy kick and a coloured flash. `?multidim=0` turns the spray off.

Tests: `node tests/s3g-crew2-headless.js http://127.0.0.1:8877/stage3-game/ [screenshotDir]` (23 checks: parts crafting and delivery, plate installing, shooting, big net, suggestions, ghost mode, pause, spray counts, caps, no console errors).
