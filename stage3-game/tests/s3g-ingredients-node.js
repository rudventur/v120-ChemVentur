/* Node test for the ingredient parser (no browser, no network):  node tests/s3g-ingredients-node.js */
'use strict';
const P = require('../js/s3g-ingredients.js');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + m + (c || !x ? '' : '  ' + x)); };
const q = (t) => P.parse(t).filter(i => !i.skip).map(i => i.query.toLowerCase());
const sk = (t) => P.parse(t).filter(i => i.skip).map(i => i.label);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('cola label');
let t = 'Ingredients: Carbonated Water, Sugar, Colour (Caramel E150d), Acid (Phosphoric Acid), Natural Flavourings including Caffeine.';
ok(eq(q(t), ['water', 'sucrose', 'phosphoric acid', 'caffeine']), 'molecules', JSON.stringify(q(t)));
ok(sk(t).length === 2, 'caramel + flavourings are skipped as mixtures', JSON.stringify(sk(t)));

console.log('biscuit label (brackets inside brackets, duplicates, classes)');
t = 'INGREDIENTS: Wheat Flour (Wheat Flour, Calcium Carbonate, Iron, Niacin, Thiamin), Sugar, Palm Oil, Raising Agents (Sodium Bicarbonate, Ammonium Bicarbonate), Salt, Emulsifier (Soy Lecithin). May contain traces of nuts. Nutrition per 100g';
ok(eq(q(t), ['calcium carbonate', 'iron', 'niacin', 'thiamin', 'sucrose', 'sodium bicarbonate', 'ammonium bicarbonate', 'sodium chloride']), 'molecules', JSON.stringify(q(t)));
ok(!P.parse(t).some(i => /nuts|nutrition/i.test(i.label)), 'allergen and nutrition text is cut off');
ok(P.parse(t).filter(i => /flour/i.test(i.label)).length === 1, 'wheat flour only once');

console.log('E-numbers');
t = 'Sodium benzoate (E211), Potassium sorbate (E202), Citric acid (E330), E951, E999';
ok(eq(q(t), ['sodium benzoate', 'potassium sorbate', 'citric acid', 'aspartame']), 'known E-numbers', JSON.stringify(q(t)));
ok(P.parse(t).find(i => i.e === 'E999').skip, 'unknown E999 is skipped, not guessed');
ok(P.parse('Preservative (E211)')[0].query === 'sodium benzoate', 'class word + E-number -> the molecule');
ok(P.parse('colour: tartrazine (E102)')[0].label.indexOf('E102') > -1, '"colour: name (E)"');

console.log('messy OCR text');
t = 'Ingredients:\nWater, Ca|cium Carbonate, Sodium ben-\nzoate (E211), Citric   Acid,\nPotas’sium sorbate.\nBest before: see lid';
const r = q(t);
ok(r.indexOf('sodium benzoate') > -1, 'word split across lines is joined', JSON.stringify(r));
ok(r.indexOf('calcium carbonate') > -1, '"|" read for "l" is repaired', JSON.stringify(r));
ok(r.indexOf('potassium sorbate') > -1, 'stray apostrophe inside a word is removed', JSON.stringify(r));
ok(!/best before|lid/i.test(JSON.stringify(P.parse(t))), 'text after the list is cut off');

console.log('other languages');
t = 'Składniki: woda, cukier, regulator kwasowości: kwas cytrynowy, konserwant: benzoesan sodu (E211), aromat';
ok(eq(q(t).slice(0, 2), ['water', 'sucrose']), 'Polish water and sugar', JSON.stringify(q(t)));
ok(q(t).indexOf('sodium benzoate') > -1, 'Polish name + E-number gives the molecule', JSON.stringify(q(t)));
t = 'Zutaten: Wasser, Zucker, Salz, Säuerungsmittel (Citronensäure)';
ok(eq(q(t).slice(0, 3), ['water', 'sucrose', 'sodium chloride']), 'German basics', JSON.stringify(q(t)));

console.log('no marker, percentages, junk');
t = 'sugar 12%, salt 1,2 %, water';
ok(eq(q(t), ['sucrose', 'sodium chloride', 'water']), 'percentages dropped', JSON.stringify(q(t)));
ok(eq(P.parse(''), []) && eq(P.parse('   '), []), 'empty text gives an empty list');
ok(P.parse('1234, 56').length === 0, 'numbers alone give nothing');
ok(P.looksLikeList('Ingredients: water, sugar') && !P.looksLikeList('aspirin') && !P.looksLikeList('CC(=O)Oc1ccccc1C(=O)O'), 'looksLikeList');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
