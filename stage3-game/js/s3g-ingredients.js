/* CHEMVENTUR Stage 3: INGREDIENT PARSER (pure text logic, no camera, no network, no DOM).
   Turns the text of a food or product label into a clean list of molecule names that CHEMVENTUR.MolInput can look up.

     CHEMVENTUR.Stage3Game.Ingredients.parse(text)  ->  [{ label, query, e, skip, why }]
        label : what the player sees on the chip (e.g. "Sodium benzoate (E211)")
        query : the name to send to MolInput.resolve (null when it is not a single molecule)
        e     : the E-number when there was one ("E211"), else null
        skip  : true when it can not be a single molecule (flavourings, oils, starch ...)
        why   : short reason shown on a skipped chip

   Works on tidy text (barcode database, pasted text) and on messy OCR text (line breaks in the middle of a word,
   "Ingredients" in several languages, "|" and "’" read instead of letters, percentages, brackets). */
(function (root) {
  'use strict';
  const CV = (root.CHEMVENTUR = root.CHEMVENTUR || {});
  const G = (CV.Stage3Game = CV.Stage3Game || {});

  // ---- E-numbers that are ONE molecule (name as PubChem knows it). null = a mixture or polymer, not one molecule. ----
  const E = {
    E100: 'curcumin', E101: 'riboflavin', E102: 'tartrazine', E104: 'quinoline yellow WS', E110: 'sunset yellow FCF', E120: null,
    E122: 'azorubine', E124: 'ponceau 4R', E129: 'allura red AC', E131: 'patent blue V', E133: 'brilliant blue FCF', E140: null,
    E150A: null, E150D: null, E160A: 'beta-carotene', E160B: null, E160C: null, E161B: 'lutein', E162: 'betanin', E163: null,
    E170: 'calcium carbonate', E171: 'titanium dioxide', E172: 'iron oxide', E200: 'sorbic acid', E202: 'potassium sorbate',
    E210: 'benzoic acid', E211: 'sodium benzoate', E212: 'potassium benzoate', E220: 'sulfur dioxide', E223: 'sodium metabisulfite',
    E250: 'sodium nitrite', E251: 'sodium nitrate', E260: 'acetic acid', E262: 'sodium acetate', E270: 'lactic acid', E282: 'calcium propionate',
    E296: 'malic acid', E300: 'ascorbic acid', E301: 'sodium ascorbate', E306: null, E307: 'alpha-tocopherol', E310: 'propyl gallate',
    E320: 'butylated hydroxyanisole', E321: 'butylated hydroxytoluene', E322: null, E330: 'citric acid', E331: 'trisodium citrate', E332: 'tripotassium citrate',
    E333: 'calcium citrate', E334: 'tartaric acid', E338: 'phosphoric acid', E339: 'trisodium phosphate', E340: 'tripotassium phosphate',
    E406: null, E407: null, E410: null, E412: null, E414: null, E415: null, E420: 'sorbitol', E421: 'mannitol', E422: 'glycerol', E433: 'polysorbate 80',
    E440: null, E450: 'tetrasodium pyrophosphate', E460: null, E466: null, E471: null, E472E: null, E500: 'sodium bicarbonate', E501: 'potassium carbonate',
    E503: 'ammonium carbonate', E507: 'hydrochloric acid', E516: 'calcium sulfate', E524: 'sodium hydroxide', E551: 'silicon dioxide',
    E570: 'stearic acid', E572: 'magnesium stearate', E574: 'gluconic acid', E575: 'glucono delta-lactone', E621: 'monosodium glutamate',
    E627: 'disodium guanylate', E631: 'disodium inosinate', E901: null, E903: null, E904: null, E948: 'oxygen', E950: 'acesulfame potassium',
    E951: 'aspartame', E952: 'cyclamic acid', E954: 'saccharin', E955: 'sucralose', E960: 'rebaudioside A', E965: 'maltitol', E967: 'xylitol', E968: 'erythritol'
  };

  // ---- everyday words -> a name PubChem understands ----
  const FOOD = {
    'sugar': 'sucrose', 'sugars': 'sucrose', 'cane sugar': 'sucrose', 'brown sugar': 'sucrose', 'icing sugar': 'sucrose', 'cukier': 'sucrose', 'zucker': 'sucrose', 'sucre': 'sucrose',
    'salt': 'sodium chloride', 'sea salt': 'sodium chloride', 'table salt': 'sodium chloride', 'sól': 'sodium chloride', 'sol': 'sodium chloride', 'salz': 'sodium chloride', 'sel': 'sodium chloride',
    'water': 'water', 'woda': 'water', 'wasser': 'water', 'eau': 'water', 'carbonated water': 'water', 'spring water': 'water',
    'glucose': 'glucose', 'glucose syrup': 'glucose', 'glucose-fructose syrup': 'glucose', 'corn syrup': 'glucose', 'dextrose': 'glucose', 'fructose': 'fructose', 'lactose': 'lactose', 'maltose': 'maltose',
    'honey': 'fructose', 'baking soda': 'sodium bicarbonate', 'bicarbonate of soda': 'sodium bicarbonate', 'sodium bicarbonate': 'sodium bicarbonate',
    'vitamin c': 'ascorbic acid', 'vitamin b1': 'thiamine', 'vitamin b2': 'riboflavin', 'vitamin b3': 'niacin', 'niacin': 'niacin', 'vitamin b5': 'pantothenic acid',
    'vitamin b6': 'pyridoxine', 'vitamin b12': 'cyanocobalamin', 'folic acid': 'folic acid', 'vitamin e': 'alpha-tocopherol', 'vitamin d': 'cholecalciferol', 'vitamin d3': 'cholecalciferol',
    'vitamin a': 'retinol', 'vitamin k': 'phylloquinone', 'biotin': 'biotin', 'msg': 'monosodium glutamate', 'caffeine': 'caffeine', 'taurine': 'taurine', 'ethanol': 'ethanol', 'alcohol': 'ethanol',
    'iron': 'iron', 'zinc': 'zinc', 'calcium': 'calcium', 'magnesium': 'magnesium', 'potassium': 'potassium', 'iodine': 'iodine'
  };

  // ---- words that name a CLASS of additive, not a molecule: dropped when a bracket follows ("emulsifier (E322)") ----
  const CLASS_WORDS = /^(?:colou?rs?|colou?rings?|emulsifiers?|preservatives?|antioxidants?|acidity regulators?|acidifiers?|acids?|stabili[sz]ers?|sweeteners?|thickeners?|gelling agents?|raising agents?|flavour enhancers?|flavou?r(?:ing)?s?|anti-?caking agents?|firming agents?|humectants?|glazing agents?|bulking agents?|vitamins?|minerals?|barwnik|konserwant|przeciwutleniacz|regulator kwasowości|emulgator|substancje? słodząc\w*|słodzik|farbstoff|konservierungsstoff|säuerungsmittel|colorant|conservateur|acidifiant|edulcorant)$/i;

  // ---- things that can never be one molecule ----
  const MIXTURES = /^(?:natural |artificial |nature[- ]identical )?(?:flavou?rs?|flavou?rings?|aromas?|aromat\w*|spices?|herbs?|yeast(?: extract)?|extracts?|starch|modified starch|flour|wheat flour|wheat|rice|maize|corn|oats?|milk|skimmed milk powder|whey(?: powder)?|cream|butter|egg|eggs|cocoa(?: mass| butter| powder)?|chocolate|nuts?|hazelnuts?|peanuts?|almonds?|soy|soya|soybeans?|palm oil|vegetable oils?|sunflower oil|rapeseed oil|olive oil|oils?|fat|fats|vegetable fats?|pectin|gum|guar gum|xanthan gum|gelatine|gelatin|fibre|fiber|protein|proteins|milk proteins?|juice|concentrate|puree|purée|pulp|paste|tomato|tomatoes|potato|potatoes|onion|garlic|mustard|vinegar|caramel|colou?rs?|maltodextrin|polydextrose|lecithins?|soy lecithin|sunflower lecithin|aromaty?|przyprawy|mąka|mleko|skrobia|olej(?: palmowy| rzepakowy| słonecznikowy)?|tłuszcz|białko|ekstrakt|drożdże|mehl|milch|stärke|öl|farine|lait|amidon|huile)$/i;

  const SECTION = /(?:ingredients?|ingrediens?|ingrédients?|ingredientes?|ingredienti|ingrediënten|zutaten|składniki|skladniki|zusammensetzung|composition|sk[łl]ad|inhaltsstoffe)\s*[:;\-–—]\s*/i;
  const STOP = /\b(?:may contain|contains? (?:traces|milk|nuts|soy|gluten|egg|peanut)|traces of|allergy advice|allergens?|for allergens|nutrition(?:al)?(?: information| facts)?|typical values|per 100|store in|best before|use by|produced in|made in|packed in|manufactured|distributed by|product of|barcode|may also contain|może zawierać|ślady|wartość odżywcza|kann spuren|enthält spuren|peut contenir|valeurs nutritionnelles)\b/i;

  // OCR often reads one glyph for another; only fix the ones that are never right inside a word
  function fixOcr(s) {
    return String(s)
      .replace(/­/g, '')                                  // soft hyphen
      .replace(/(\w)-\s*\n\s*(\w)/g, '$1$2')                   // word split over two lines: "benzo-\nate"
      .replace(/[’‘´`]/g, "'").replace(/[“”«»„]/g, '"').replace(/[•·●▪]/g, ',').replace(/[；]/g, ';')
      .replace(/([A-Za-z])'([A-Za-z])/g, '$1$2')               // stray apostrophe inside a word: "Potas'sium"
      .replace(/(\d),(\d)/g, '$1.$2')                          // decimal comma: "1,2 %" must not split the list
      .replace(/[|¦]/g, 'l')                                   // "|" read for "l"
      .replace(/\r/g, '')
      .replace(/\s*\n\s*/g, ' ')                               // line breaks -> space
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // the part of a whole label that is the ingredient list
  function extractSection(text) {
    let t = fixOcr(text);
    const m = SECTION.exec(t);
    if (m) t = t.slice(m.index + m[0].length);
    const s = STOP.exec(t);
    if (s && s.index > 12) t = t.slice(0, s.index);
    return t.replace(/[.\s]+$/, '').trim();
  }

  // split on commas and semicolons that are NOT inside brackets
  function splitTop(s) {
    const out = []; let depth = 0, cur = '';
    for (const ch of s) {
      if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
      if ((ch === ',' || ch === ';') && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map(x => x.trim()).filter(Boolean);
  }

  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9ąćęłńóśźżäöüßéèêàçîôûœ' +\-]/g, ' ').replace(/\s+/g, ' ').trim();

  function eFrom(s) {
    const m = /\bE\s?-?\s?(\d{3,4}\s?[a-iA-I]?)(?:\s?\(([ivx]+)\))?(?![0-9a-z])/i.exec(s);
    return m ? 'E' + m[1].replace(/\s/g, '').toUpperCase() : null;
  }

  function stripNoise(s) {
    return s.replace(/\b\d+(?:[.,]\d+)?\s?%/g, '').replace(/\b(?:min\.?|max\.?|approx\.?|from|of which|including|incl\.?|and\/or|contains|zawiera)\b/gi, '')
      .replace(/\*+/g, '').replace(/^[\s\-–—:.]+|[\s\-–—:.]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  }

  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  function one(raw) {
    const e = eFrom(raw);
    let name = stripNoise(raw.replace(/\bE\s?-?\s?\d{3,4}\s?[a-iA-I]?\b/gi, ''));
    name = name.replace(/\(\s*\)/g, '').replace(/\s*\(\s*$/, '').trim();
    const key = norm(name);
    if (e) {
      if (E.hasOwnProperty(e)) {
        const q = E[e];
        if (q) return { label: (name && !CLASS_WORDS.test(key) ? cap(name) : cap(q)) + ' (' + e + ')', query: q, e, skip: false };
        return { label: (name ? cap(name) + ' ' : '') + '(' + e + ')', query: null, e, skip: true, why: 'a mixture, not one molecule' };
      }
      // unknown E-number but a real name next to it: use the name
      if (key && !CLASS_WORDS.test(key) && !MIXTURES.test(key)) return { label: cap(name) + ' (' + e + ')', query: name, e, skip: false };
      return { label: (name ? cap(name) + ' ' : '') + '(' + e + ')', query: null, e, skip: true, why: 'E-number not in the list' };
    }
    if (!key || key.length < 2) return null;
    if (FOOD[key]) return { label: cap(name), query: FOOD[key], e: null, skip: false };
    if (MIXTURES.test(key)) return { label: cap(name), query: null, e: null, skip: true, why: 'a mixture, not one molecule' };
    if (CLASS_WORDS.test(key)) return null;                     // "emulsifier" alone says nothing
    if (key.length > 60 || key.split(' ').length > 6) return { label: cap(name.slice(0, 50)) + '…', query: null, e: null, skip: true, why: 'too long to be a name' };
    if (/^[0-9 .,+\-]+$/.test(key)) return null;                // only numbers
    return { label: cap(name), query: name, e: null, skip: false };
  }

  function parse(text) {
    const body = extractSection(text).replace(/\b(?:including|incl\.?|e\.g\.|such as|w tym|dont|darunter)\b/gi, ',');
    const out = [], seen = new Set();
    const push = (it) => {
      if (!it) return;
      const id = (it.query || it.label).toLowerCase();
      if (seen.has(id)) return;
      seen.add(id); out.push(it);
    };
    splitTop(body).forEach(part => {
      // "acidity regulator: citric acid" -> "citric acid"
      part = part.replace(/^\s*([^:()]{3,32}):\s*/, (m0, c) => CLASS_WORDS.test(norm(c)) ? '' : m0);
      const m = /^([^()\[\]{}]*)[(\[{](.*)[)\]}]?\s*$/.exec(part);
      if (!m) { push(one(part)); return; }
      const head = m[1].trim(), inner = m[2].replace(/[)\]}]+\s*$/, '');
      const kids = splitTop(inner);
      const innerAllNames = kids.length > 1 || eFrom(inner) || CLASS_WORDS.test(norm(head));
      if (!innerAllNames) {                                      // "sugar (12%)" or "sodium benzoate (preservative)"
        push(one(head || inner)); return;
      }
      if (head && !CLASS_WORDS.test(norm(head)) && !(kids.length === 1 && eFrom(kids[0]))) push(one(head));
      kids.forEach(k => {
        const sub = /^([^()]*)\((.*)\)?$/.exec(k);
        push(one(sub && !eFrom(k) ? sub[1] : k));
      });
      if (head && kids.length === 1 && eFrom(kids[0]) && !CLASS_WORDS.test(norm(head))) { /* "sodium benzoate (E211)": the name and the E-number are the same thing */ }
    });
    return out;
  }

  // does this text look like a list of ingredients? (used to decide what a scanned code or pasted text is)
  function looksLikeList(text) {
    const t = fixOcr(text || '');
    return SECTION.test(t) || ((t.match(/[,;]/g) || []).length >= 2 && t.length > 20) || (t.match(/\bE\s?\d{3,4}/gi) || []).length >= 2;
  }

  G.Ingredients = { parse, extractSection, looksLikeList, E, FOOD, fixOcr, version: 1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.Ingredients;
})(typeof window !== 'undefined' ? window : globalThis);
