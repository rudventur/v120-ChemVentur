/* ============================================
   🌐 CHEMVENTUR - PUBCHEM API FETCHER
   ============================================
   
   Live molecule search from PubChem database
   100+ million compounds available!
   
   Requires network access enabled.
   
   API Endpoints:
   - Search by name: /compound/name/{name}/JSON
   - Get by CID: /compound/cid/{cid}/JSON  
   - Get 2D coords: /compound/cid/{cid}/record/JSON
   
   ============================================ */

(function() {
  
  const API_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  const SCALE = 30; // pixels per Angstrom
  // properties asked from PubChem (current names: SMILES keeps stereo, ConnectivitySMILES does not; Title is the everyday name, e.g. "Aspirin")
  const PROP_LIST = 'Title,IUPACName,MolecularFormula,MolecularWeight,SMILES,ConnectivitySMILES,InChIKey';
  // all 118 elements: atomic number -> symbol (the old table stopped at calcium, so everything heavier came out as "X")
  const SYMBOLS = ['', 'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca',
    'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
    'In', 'Sn', 'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir',
    'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr',
    'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'];
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  
  CHEMVENTUR.PubChemAPI = {
    cache: {},
    loading: false,
    lastError: null,
    
    // ===== SEARCH BY NAME =====
    async searchByName(name) {
      return this._property(`${API_BASE}/compound/name/${encodeURIComponent(name)}/property/${PROP_LIST}/JSON`, name, 'Not found: ' + name);
    },

    // ===== GET BY CID =====
    async getByCID(cid) {
      if (this.cache[cid]) return this.cache[cid];
      return this._property(`${API_BASE}/compound/cid/${encodeURIComponent(cid)}/property/${PROP_LIST}/JSON`, null, 'CID not found: ' + cid);
    },

    async _property(url, key, notFound) {
      try {
        this.loading = true;
        const response = await fetch(url);
        if (!response.ok) throw new Error(notFound);
        const data = await response.json();
        const compound = this.parseCompoundData(data);
        if (compound) {
          if (key) this.cache[String(key).toLowerCase()] = compound;
          this.cache[compound.cid] = compound;
        }
        return compound;
      } catch (err) {
        this.lastError = err.message;
        console.warn('PubChem API error:', err);
        return null;
      } finally {
        this.loading = false;
      }
    },

    // ===== GET 2D STRUCTURE (ATOM POSITIONS) =====
    async get2DStructure(cid) {
      const url = `${API_BASE}/compound/cid/${cid}/record/JSON?record_type=2d`;
      
      try {
        this.loading = true;
        CHEMVENTUR.UI?.showStatus('🔬 Fetching 2D structure...');
        
        const response = await fetch(url);
        if (!response.ok) throw new Error(`No 2D structure for CID: ${cid}`);
        
        const data = await response.json();
        const structure = this.parse2DStructure(data);
        
        this.loading = false;
        return structure;
        
      } catch (err) {
        this.loading = false;
        this.lastError = err.message;
        console.warn('2D structure error:', err);
        return null;
      }
    },
    
    // ===== PARSE COMPOUND DATA =====
    // Reads the /property/ answer. The name is PubChem's Title ("Aspirin"), the long IUPAC name is kept separately.
    parseCompoundData(data) {
      const row = data && data.PropertyTable && data.PropertyTable.Properties && data.PropertyTable.Properties[0];
      if (row) {
        return {
          cid: row.CID,
          name: row.Title || row.IUPACName || 'Unknown',
          iupac: row.IUPACName || '',
          formula: row.MolecularFormula || '',
          mw: parseFloat(row.MolecularWeight) || 0,
          smiles: row.SMILES || row.ConnectivitySMILES || '',
          inchikey: row.InChIKey || '',
          source: 'pubchem-api'
        };
      }
      // old shape: a full compound record (PC_Compounds). Properties are keyed by label AND name, so SMILES keeps the stereo version.
      if (!data || !data.PC_Compounds || !data.PC_Compounds[0]) return null;
      const pc = data.PC_Compounds[0], props = {};
      (pc.props || []).forEach(prop => {
        const label = prop.urn && prop.urn.label, nm = prop.urn && prop.urn.name;
        const v = prop.value && (prop.value.sval != null ? prop.value.sval : prop.value.ival != null ? prop.value.ival : prop.value.fval);
        if (label && v !== undefined) { props[label] = props[label] === undefined ? v : props[label]; if (nm) props[label + '|' + nm] = v; }
      });
      return {
        cid: pc.id && pc.id.id && pc.id.id.cid,
        name: props['IUPAC Name|Preferred'] || props['IUPAC Name'] || 'Unknown',
        iupac: props['IUPAC Name|Preferred'] || '',
        formula: props['Molecular Formula'] || '',
        mw: parseFloat(props['Molecular Weight']) || 0,
        smiles: props['SMILES|Isomeric'] || props['SMILES|Absolute'] || props['SMILES'] || '',
        inchikey: props['InChIKey'] || '',
        source: 'pubchem-api'
      };
    },

    // ===== PARSE 2D STRUCTURE =====
    // Atoms are matched by their PubChem atom id (aid), not by list position, and each atom gets its own element number.
    parse2DStructure(data) {
      if (!data || !data.PC_Compounds || !data.PC_Compounds[0]) return null;
      const pc = data.PC_Compounds[0];
      const atoms = [], bonds = [], idx = {};
      const elemOf = {};
      if (pc.atoms && pc.atoms.aid) pc.atoms.aid.forEach((aid, i) => { elemOf[aid] = (pc.atoms.element || [])[i]; });
      const coord = pc.coords && pc.coords[0];
      const conf = coord && coord.conformers && coord.conformers[0];
      if (conf && coord.aid) {
        const xs = conf.x || [], ys = conf.y || [];
        coord.aid.forEach((aid, i) => {
          const Z = elemOf[aid] || 6;
          idx[aid] = atoms.length;
          atoms.push({ id: aid, x: xs[i] || 0, y: ys[i] || 0, element: this.getElementSymbol(Z), Z });
        });
      }
      if (pc.bonds) {
        const aid1 = pc.bonds.aid1 || [], aid2 = pc.bonds.aid2 || [], order = pc.bonds.order || [];
        for (let i = 0; i < aid1.length; i++) {
          if (idx[aid1[i]] === undefined || idx[aid2[i]] === undefined) continue;
          bonds.push({ a1: idx[aid1[i]], a2: idx[aid2[i]], order: order[i] || 1 });
        }
      }
      return { atoms, bonds };
    },
    
    // ===== ELEMENT NUMBER TO SYMBOL =====
    getElementSymbol(Z) {
      return SYMBOLS[Z] || 'X';
    },
    
    // ===== SPAWN FROM API =====
    // `what` is a name (looked up first) or a compound object that searchByName already returned.
    async spawnFromAPI(what) {
      const compound = typeof what === 'object' && what ? what : await this.searchByName(what);
      if (!compound) {
        CHEMVENTUR.UI?.showStatus('❌ Molecule not found: ' + what);
        return null;
      }
      const game = CHEMVENTUR.Game;

      // 1) RDKit from the SMILES: full molecule with hydrogens (the same route the local list uses)
      if (compound.smiles && CHEMVENTUR.RDKit && CHEMVENTUR.RDKit.spawnFromSmiles) {
        try {
          CHEMVENTUR.UI?.showStatus('🧪 Building ' + compound.name + ' with RDKit...');
          const r = await CHEMVENTUR.RDKit.spawnFromSmiles(compound.smiles, game.ship.x, game.ship.y - 50);
          if (r && r.atoms && r.atoms.length) {
            CHEMVENTUR.UI?.showStatus(`🧪 ${compound.name} (CID:${compound.cid}) - ${r.atoms.length} atoms!`);
            return { compound, atoms: r.atoms, bonds: r.bonds };
          }
        } catch (e) { console.warn('RDKit spawn failed, trying the PubChem drawing', e); }
      }

      // 2) PubChem's own 2D drawing (heavy atoms only, PubChem leaves hydrogens out)
      const structure = await this.get2DStructure(compound.cid);
      if (structure && structure.atoms.length) return this.spawnWithStructure(compound, structure);

      // 3) last resort: one particle
      CHEMVENTUR.UI?.showStatus('⚠️ No structure data, spawning as blob');
      return this.spawnAsBlob(compound);
    },
    
    // ===== SPAWN WITH REAL STRUCTURE =====
    spawnWithStructure(compound, structure) {
      const game = CHEMVENTUR.Game;
      const MolSys = CHEMVENTUR.MolecularSystem;
      const Particles = CHEMVENTUR.Particles;
      
      const centerX = game.ship.x;
      const centerY = game.ship.y - 50;
      
      // Find bounds to center molecule
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      
      structure.atoms.forEach(a => {
        minX = Math.min(minX, a.x);
        maxX = Math.max(maxX, a.x);
        minY = Math.min(minY, a.y);
        maxY = Math.max(maxY, a.y);
      });
      
      const offsetX = (minX + maxX) / 2;
      const offsetY = (minY + maxY) / 2;
      
      // Create atoms
      const spawnedAtoms = [];
      
      structure.atoms.forEach((atomData, i) => {
        const x = centerX + (atomData.x - offsetX) * SCALE;
        const y = centerY + (atomData.y - offsetY) * SCALE;
        
        const atom = Particles.createAtom(x, y, atomData.Z, atomData.Z, atomData.Z, {
          vx: (Math.random() - 0.5) * 2,
          vy: 2
        });
        
        atom.moleculeName = compound.name;
        atom.moleculeCID = compound.cid;
        atom.moleculeIndex = i;
        atom.partOfMolecule = true;
        
        spawnedAtoms.push(atom);
        game.atoms.push(atom);
      });
      
      // Create bonds
      structure.bonds.forEach(bondData => {
        const atom1 = spawnedAtoms[bondData.a1];
        const atom2 = spawnedAtoms[bondData.a2];
        
        if (atom1 && atom2) {
          const bondType = bondData.order === 3 ? 'TRIPLE' : 
                          bondData.order === 2 ? 'DOUBLE' : 'SINGLE';
          
          atom1.bonds = atom1.bonds || [];
          atom2.bonds = atom2.bonds || [];
          
          const bond = {
            atom1, atom2,
            type: bondType,
            strength: bondData.order || 1,
            length: Math.hypot(atom2.x - atom1.x, atom2.y - atom1.y),
            color: bondType === 'TRIPLE' ? '#00ffff' : 
                   bondType === 'DOUBLE' ? '#ffff00' : '#00ff41',
            width: (bondData.order || 1) * 2,
            vibration: 0,
            order: bondData.order || 1,
            id: Math.random().toString(36).substr(2, 9)
          };
          
          atom1.bonds.push(bond);
          atom2.bonds.push(bond);
          MolSys.bonds.push(bond);
        }
      });
      
      CHEMVENTUR.UI?.showStatus(`🔬 ${compound.name} (CID:${compound.cid}) - ${spawnedAtoms.length} atoms!`);
      
      return { compound, atoms: spawnedAtoms, bonds: structure.bonds };
    },
    
    // ===== SPAWN AS BLOB (FALLBACK) =====
    spawnAsBlob(compound) {
      const game = CHEMVENTUR.Game;
      
      const particle = {
        x: game.ship.x,
        y: game.ship.y - 50,
        vx: (Math.random() - 0.5) * 2,
        vy: 2,
        name: compound.name,
        formula: compound.formula,
        cid: compound.cid,
        mw: compound.mw,
        isMolecule: true,
        isPubChem: true,
        size: 15,
        color: '#00ff41',
        emoji: '🔬'
      };
      
      game.atoms.push(particle);
      CHEMVENTUR.UI?.showStatus(`🔬 ${compound.name} (no structure)`);
      
      return { compound, particle };
    },
    
    // ===== CHECK IF API IS AVAILABLE =====
    async checkConnection() {
      try {
        const response = await fetch(`${API_BASE}/compound/cid/2244/property/MolecularFormula/JSON`, {
          method: 'HEAD'
        });
        return response.ok;
      } catch {
        return false;
      }
    }
  };
  
  // ===== EXTEND UI FOR LIVE SEARCH =====
  
  CHEMVENTUR.UI.searchPubChemLive = async function() {
    const query = document.getElementById('pubchem-search').value.trim();
    const resultsDiv = document.getElementById('pubchem-results');
    clearTimeout(this._liveTimer);

    if (!query || query.length < 2) {
      resultsDiv.innerHTML = '<div style="color:#888">Type at least 2 characters...</div>';
      return;
    }

    // an exact match in the local list is shown as it is; anything else (also a partial match) is searched live too
    const local = CHEMVENTUR.PubChem.searchByName(query);
    if (local && local.cid) {
      this.searchPubChem(true);
      return;
    }

    const my = this._liveToken = (this._liveToken || 0) + 1;
    resultsDiv.innerHTML = '<div style="color:#00ffff">🔍 Searching PubChem live for "' + esc(query) + '"...</div>';

    const compound = await CHEMVENTUR.PubChemAPI.searchByName(query);
    if (my !== this._liveToken) return;                       // a newer search has started

    if (compound) {
      resultsDiv.innerHTML = `
        <div style="color:#00ff41;margin-bottom:5px;">✅ Found on PubChem!</div>
        ${this.renderPubChemResult({
          ...compound,
          key: query.toLowerCase(),
          emoji: '🔬',
          desc: 'From PubChem API' + (compound.iupac && compound.iupac !== compound.name ? ' · ' + compound.iupac.slice(0, 60) : '')
        })}
        <button class="btn full-width mt-sm" data-pubchem-spawn="${esc(compound.cid)}"
                style="background:#00ff41;color:#000;">
          🚀 Spawn with Real Structure!
        </button>
      `;
      const btn = resultsDiv.querySelector('[data-pubchem-spawn]');
      if (btn) btn.addEventListener('click', () => CHEMVENTUR.PubChemAPI.spawnFromAPI(compound));
    } else if (Array.isArray(local) && local.length) {
      this.searchPubChem(true);                              // not on PubChem under that exact name: keep the local matches
      resultsDiv.insertAdjacentHTML('afterbegin', '<div style="color:#ffd37a;margin-bottom:5px;">Not found live under that exact name. Local matches:</div>');
    } else {
      resultsDiv.innerHTML = '<div style="color:#ff6666">❌ Not found: "' + esc(query) + '"</div>' +
        '<div style="color:#888;font-size:10px;margin-top:4px;">Try the common name (aspirin), or check the spelling. If PubChem is blocked on this network you will see this for every name.</div>';
    }
  };
  
  console.log('🌐 PubChem API module loaded! Ready for live search when network enabled.');
  
})();
