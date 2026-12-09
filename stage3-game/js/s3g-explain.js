/* ChemVentur v120 · right-click / long-press explanations for EVERY button (additive).
   rxplanation.js shows a button's data-explain text on right-click (or a long press on a phone).
   This file gives a plain-English explanation to each game button that has none, now and later
   (panels build buttons on demand, so a MutationObserver keeps watching). Buttons that already
   carry data-explain / title / aria-label are left alone. */
(function () {
  'use strict';
  const G = (window.CHEMVENTUR = window.CHEMVENTUR || {}).Stage3Game = (window.CHEMVENTUR.Stage3Game || {});
  const RULES = [
    [/^(H|C|N|O|F|P|S|Cl|Na|Br|Li|K|Ca|Mg|Fe|Cu|Zn|I|Si|B|He|Ne|Ar)$/, t => 'Pick ' + t + ' as the atom your atom gun fires.'],
    [/what did i build/i, 'Reads the bonds you built and tells you which molecule it is (name, formula, PubChem match).'],
    [/rain/i, 'Makes atoms rain from the sky so you have material to bond.'],
    [/bots/i, 'Turns the robot helpers on or off. They fly around and bond atoms too.'],
    [/sound/i, 'Mute or unmute the game sound and the c2c tone gun.'],
    [/help/i, 'Shows or hides the controls help.'],
    [/swap in pubchem/i, 'Replaces your molecule with the real 3D shape from PubChem.'],
    [/look ?up/i, 'Looks a molecule up by name, formula, SMILES, InChI, CID or CAS and spawns it.'],
    [/close|✕/i, 'Closes this window.'],
    [/fire/i, 'Fires the selected gun (touch screens).'],
    [/^gun$/i, 'Cycles to the next gun (touch screens).'],
    [/c2c/i, 'Switches the tone gun between c2c 13 (chromatic) and c2c 8 (major scale).'],
    [/atom ?⇄|atom/i, 'Cycles to the next atom element.'],
    [/^🧪$/, 'Tells you which molecule you built.'],
    [/start/i, 'Starts the game and the sound.']
  ];
  function explain(b) {
    const ti = b.getAttribute('title');   // rxplanation.js puts a generic placeholder title on every button: that is not an explanation
    if (b.dataset.explain || b.dataset.rxplanation || (ti && !/^Right-click for rxplanation$/i.test(ti)) || b.getAttribute('aria-label')) return;
    const t = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim().replace(/\s*\[[^\]]*\]\s*$/, '');
    for (const [re, out] of RULES) if (re.test(t)) { b.dataset.explain = b.dataset.rxplanation = typeof out === 'function' ? out(t) : out; return; }
    b.dataset.explain = b.dataset.rxplanation = t ? '"' + t + '" button of the game.' : 'A button of the game.';
  }
  function sweep(root) { (root || document).querySelectorAll('.s3g-hud button, .s3g-panel button, button.s3g-btn, button.s3g-chip, button.s3g-tbtn').forEach(explain); }
  G.Explain = { sweep, explain };
  function start() {
    sweep();
    new MutationObserver(m => { let n = false; m.forEach(x => { if (x.addedNodes.length || x.type === 'characterData') n = true; }); if (n) sweep(); })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
