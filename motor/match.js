/* Motorul de verificare a răspunsurilor (merge și în browser, și în Node).
 *
 * Jucătorul scrie liber („Capsula lui Bowman”, „capsula bowman”, „capsulei Bowman”),
 * iar noi aducem totul la o formă comună:
 *   1. litere mici, fără diacritice (ș/ş/s sunt la fel), fără punctuație;
 *   2. scoatem cuvintele de legătură (de, al, lui, și...);
 *   3. pentru fiecare cuvânt calculăm rădăcinile posibile (articol, plural tăiate):
 *      „lamelele” → {lamel, ...}, „lamele” → {lam, lamel, ...} — se potrivesc dacă au o rădăcină comună;
 *   4. scoatem de la început cuvintele-cap ale categoriei („osul”, „nervul”...).
 * Apoi căutăm: potrivire exactă → prescurtare → greșeli de tastare (1–2 litere).
 *
 * Regula cea mai importantă: dacă ce ai scris e EXACT alt termen real din biologie
 * (ex. „ilion” = os), nu-l „corectăm” spre un răspuns asemănător (ex. „ileon” = intestin).
 */
(function (root) {
  'use strict';

  // ---------- normalizare ----------
  var STOP = { de: 1, al: 1, ale: 1, lui: 1, si: 1, din: 1, la: 1, pe: 1, un: 1, o: 1, una: 1,
    cel: 1, cea: 1, cei: 1, cele: 1, numit: 1, numita: 1, sau: 1, cu: 1, in: 1, ul: 1, urile: 1 };
  var SUF = ['urilor', 'iilor', 'ilor', 'elor', 'ului', 'urile', 'iile', 'ele', 'ile', 'uri', 'iul',
    'ii', 'ul', 'ei', 'ua', 'ia', 'a', 'e', 'i', 'u'];
  var VOC = ['a', 'e', 'i', 'u'];
  var ROMAN = { i: 1, ii: 1, iii: 1, iv: 1, v: 1, vi: 1, vii: 1, viii: 1, ix: 1, x: 1, xi: 1, xii: 1, xiii: 1 };

  var GRECESC = { 'α': ' alfa ', 'β': ' beta ', 'γ': ' gama ', 'δ': ' delta ', 'μ': ' miu ' };
  function curata(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[α-ω]/g, function (ch) { return GRECESC[ch] || ' '; })
      .normalize('NFKD')                       // ² → 2, ₂ → 2, ⁺ → +
      .replace(/[̀-ͯ]/g, '')          // diacritice (și sedila din ş, ţ)
      .toLowerCase()
      .replace(/[’'`´]/g, '')
      .replace(/[^a-z0-9+]+/g, ' ')
      .trim();
  }

  function taie(t, lista) {
    for (var i = 0; i < lista.length; i++) {
      var s = lista[i];
      if (t.length - s.length >= 3 && t.slice(-s.length) === s) return t.slice(0, -s.length);
    }
    return t;
  }

  // rădăcina „principală” (pentru greșeli de tastare): o terminație, apoi vocale finale
  function stem(t) {
    if (t.length <= 3 || /\d/.test(t)) return t;
    var t1 = taie(t, SUF);
    if (t1 === t) return t;
    for (var n = 0; n < 2; n++) { var t2 = taie(t1, VOC); if (t2 === t1) break; t1 = t2; }
    return t1;
  }

  // toate rădăcinile posibile ale unui cuvânt
  function radacini(t) {
    if (t.length <= 3 || /\d/.test(t)) return [t];
    var out = [t, stem(t)];
    for (var i = 0; i < SUF.length; i++) {
      var s = SUF[i];
      if (t.length - s.length >= 3 && t.slice(-s.length) === s) {
        var r = t.slice(0, -s.length);
        out.push(r);
        var r2 = taie(r, VOC); if (r2 !== r) out.push(r2);
      }
    }
    return out.filter(function (x, j) { return out.indexOf(x) === j; });
  }

  // cuvintele (fără stop-words), fiecare cu rădăcina principală și cu toate rădăcinile
  function cuvinte(s) {
    var out = [];
    curata(s).split(' ').forEach(function (t) {
      if (!t || STOP[t]) return;
      out.push({ s: stem(t), r: radacini(t), t: t });
    });
    return out;
  }

  // scoate cuvintele-cap de la început (tolerează o greșeală de tastare: „cartilj tiroid”)
  function eCap(x, capSet, fuzzy) {
    if (x.r.some(function (r) { return capSet[r]; })) return true;
    if (!fuzzy || x.t.length < 6 || !capSet._l) return false;
    return capSet._l.some(function (c) { return c.length >= 6 && dist(x.t, c, 1) <= 1; });
  }
  function faraCap(w, capSet, fuzzy) {
    var i = 0;
    while (i < w.length - 1 && eCap(w[i], capSet, fuzzy)) i++;  // lasă măcar un cuvânt
    return w.slice(i);
  }

  function cheie(s, capSet) { return faraCap(cuvinte(s), capSet || {}).map(function (x) { return x.s; }).join(' '); }

  // toate combinațiile de rădăcini (limitate), în ordinea dată și sortate
  function combinatii(w) {
    var res = [''];
    for (var i = 0; i < w.length; i++) {
      var nou = [];
      for (var a = 0; a < res.length; a++) for (var b = 0; b < w[i].r.length; b++) {
        nou.push(res[a] ? res[a] + ' ' + w[i].r[b] : w[i].r[b]);
        if (nou.length > 400) break;
      }
      res = nou;
    }
    var all = res.slice();
    res.forEach(function (k) { var ks = sortat(k); if (all.indexOf(ks) < 0) all.push(ks); });
    return all;
  }

  function brut(w) { return w.map(function (x) { return x.t; }).join(''); }

  function sortat(k) { return k.split(' ').sort().join(' '); }

  // ---------- distanță de editare (Damerau-Levenshtein, varianta OSA) ----------
  function dist(a, b, max) {
    if (a === b) return 0;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= la; i++) d[i] = [i];
    for (j = 0; j <= lb; j++) d[0][j] = j;
    for (i = 1; i <= la; i++) {
      var minRow = 1e9;
      for (j = 1; j <= lb; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v;
        if (v < minRow) minRow = v;
      }
      if (minRow > max) return max + 1;
    }
    return d[la][lb];
  }

  // câte greșeli de tastare tolerăm, după lungime
  function toleranta(k) {
    var n = k.replace(/ /g, '').length;
    if (n <= 4) return 0;
    if (n <= 8) return 1;
    return 2;
  }

  // ---------- pregătirea datelor ----------
  function capSetOf(c) {
    var s = {}, l = [];
    (c.cap || []).forEach(function (w) { cuvinte(w).forEach(function (x) { l.push(x.t); x.r.forEach(function (r) { s[r] = 1; }); }); });
    Object.defineProperty(s, '_l', { value: l, enumerable: false });
    return s;
  }

  function idx(map, k, v) { (map[k] || (map[k] = [])).push(v); }

  function pregateste(date) {
    var lex = {};        // combinație exactă → [{cat, ans}]   (toate categoriile)
    var lexList = [];    // rădăcini principale, pentru greșeli de tastare în tot lexiconul
    var vazut = {};
    function adaugaLex(w, c, a, ex) {
      combinatii(w).forEach(function (k) { idx(lex, k, { cat: c, ans: a }); });
      var k0 = w.map(function (x) { return x.s; }).join(' ');
      var id = k0 + '\u0001' + c.id + '\u0001' + a.nume;
      if (!vazut[id]) { vazut[id] = 1; lexList.push({ k: k0, ks: sortat(k0), raw: brut(w), exact: ex, cat: c, ans: a }); }
    }
    date.categorii.forEach(function (c) {
      var capSet = capSetOf(c);
      c._cap = capSet;
      c._exact = {};   // combinație → [ans]
      c._keys = [];    // {k, ks, w, ans, exact}  pentru prescurtări și greșeli de tastare
      c._capEx = {};
      c._capc = [];
      c._amb = {};
      c.raspunsuri.forEach(function (a) {
        a.alias.forEach(function (al) {
          var ex = al.charAt(0) === '=';
          var w0 = cuvinte(ex ? al.slice(1) : al);
          var w = faraCap(w0, capSet);
          if (!w.length) return;
          combinatii(w).forEach(function (k) { idx(c._exact, k, a); });
          var k0 = w.map(function (x) { return x.s; }).join(' ');
          c._keys.push({ k: k0, ks: sortat(k0), raw: brut(w), w: w, ans: a, exact: ex });
          adaugaLex(w, c, a, ex);
          if (w0.length !== w.length) adaugaLex(w0, c, a, ex);
        });
      });
      (c.ambigue || []).forEach(function (m) {
        m.alias.forEach(function (al) {
          combinatii(faraCap(cuvinte(al), capSet)).forEach(function (k) { c._amb[k] = m; });
        });
      });
      (c.capcane || []).forEach(function (t) {
        t.alias.forEach(function (al) {
          var w = faraCap(cuvinte(al), capSet);
          combinatii(w).forEach(function (k) { idx(c._capEx, k, t); });
          var k0 = w.map(function (x) { return x.s; }).join(' ');
          c._capc.push({ k: k0, ks: sortat(k0), raw: brut(w), w: w, t: t });
          adaugaLex(w, c, { nume: t.nume, capcana: t }, false);
        });
      });
    });
    date._lex = lex;
    date._lexList = lexList;
    return date;
  }

  function primulDin(map, combos) {
    for (var i = 0; i < combos.length; i++) if (map[combos[i]]) return map[combos[i]];
    return null;
  }

  function unice(arr) { return arr.filter(function (x, i) { return arr.indexOf(x) === i; }); }

  // cea mai bună potrivire aproximativă a cheii k într-o listă de {k, ks, exact}
  function aproape(k, lista, raw) {
    var ks = sortat(k), tol = toleranta(k), best = null;
    for (var i = 0; i < lista.length; i++) {
      var e = lista[i];
      if (e.exact) continue;
      // pe rădăcini și pe textul brut (fără spații); toleranța depinde de lungimea fiecăruia
      var d = 99;
      var m = Math.min(tol, toleranta(e.k));
      if (m > 0) {
        var ds = Math.min(dist(k, e.k, m), dist(ks, e.ks, m));
        if (ds <= m) d = ds;
      }
      if (raw && e.raw) {
        var mr = Math.min(toleranta(raw), toleranta(e.raw));
        if (mr > 0) { var dr = dist(raw, e.raw, mr); if (dr <= mr && dr < d) d = dr; }
      }
      if (d === 99) continue;
      if (!best || d < best.d) best = { d: d, tie: [e] };
      else if (d === best.d) best.tie.push(e);
    }
    return best;
  }

  // primele cuvinte ale unui răspuns: „canale” → „canale ionice”; „tub” → „tub contort ...”
  function prefix(w, lista) {
    if (w.map(function (x) { return x.s; }).join('').length < 3) return [];
    var out = [];
    lista.forEach(function (e) {
      if (e.exact || e.w.length <= w.length) return;
      for (var i = 0; i < w.length; i++) {
        var ok = w[i].r.some(function (r) { return e.w[i].r.indexOf(r) >= 0; });
        if (!ok) return;
      }
      out.push(e);
    });
    return out;
  }

  function scoateNumerale(text) {
    return curata(text).split(' ').filter(function (t) { return !ROMAN[t] && !/^\d+$/.test(t); }).join(' ');
  }

  /* verifica(date, cat, text) → rezultat:
   *  { tip: 'corect', ans, d, prescurtat }     răspuns valid (d = greșeli de tastare corectate)
   *  { tip: 'ambiguu', variante, mesaj }        „tub contort” → proximal sau distal? (nu costă nimic)
   *  { tip: 'capcana', nume, explicatie }       greșeală clasică, cu explicație
   *  { tip: 'alt-termen', nume, unde }          termen real, dar din altă categorie
   *  { tip: 'necunoscut' }                      nu-l recunoaștem (îl notăm pentru verificare)
   *  { tip: 'gol' }
   */
  function verifica(date, c, text) {
    var r = incearca(date, c, text);
    if (r.tip === 'necunoscut' || r.tip === 'alt-termen' && r.aprox) {
      var rf = incearca(date, c, text, true);       // cuvânt-cap scris greșit („cartilj tiroid”)
      if (rf.tip === 'corect' || rf.tip === 'capcana') return rf;
    }
    if (r.tip === 'necunoscut') {
      var t2 = scoateNumerale(text);
      if (t2 && t2 !== curata(text)) { var r2 = incearca(date, c, t2); if (r2.tip !== 'necunoscut') return r2; }
    }
    return r;
  }

  function incearca(date, c, text, fuzzyCap) {
    var w = faraCap(cuvinte(text), c._cap, fuzzyCap);
    if (!w.length) return { tip: 'gol' };
    var combos = combinatii(w);
    var k = w.map(function (x) { return x.s; }).join(' ');
    var raw = brut(w);

    // 1. exact în categorie → corect
    var ex = primulDin(c._exact, combos);
    if (ex) return { tip: 'corect', ans: ex[0], d: 0 };
    // 2. ambiguități declarate („tub contort” → proximal sau distal?)
    for (var i = 0; i < combos.length; i++) {
      var m = c._amb[combos[i]];
      if (m) return { tip: 'ambiguu', variante: m.variante, mesaj: m.mesaj };
    }
    // 3. capcană exactă
    var cx = primulDin(c._capEx, combos);
    if (cx) return capc(cx[0]);
    // 4. prescurtare din categorie
    var pa = unice(prefix(w, c._keys).map(function (e) { return e.ans; }));
    var pc = unice(prefix(w, c._capc).map(function (e) { return e.t; }));
    // un singur cuvânt generic („canale”, „centru”) nu e destul: cerem precizare, fără să dăm răspunsul
    if (pa.length === 1 && !pc.length && w.length >= 2) return { tip: 'corect', ans: pa[0], d: 0, prescurtat: true };
    if (!pa.length && pc.length === 1 && w.length >= 2) return capc(pc[0]);
    if (pa.length || pc.length) return { tip: 'ambiguu', variante: [], cand: pa, mesaj: 'Prea general — fii mai precis.' };
    // 5. e exact alt termen real? atunci nu-l corectăm spre ceva asemănător
    var alt = primulDin(date._lex, combos) || primulDin(date._lex, combinatii(cuvinte(text)));
    if (alt) {
      var altele = alt.filter(function (x) { return x.cat !== c; });
      if (altele.length) return altTermen(altele);
    }
    // 6. greșeli de tastare în categorie
    var ap = aproape(k, c._keys, raw);
    var apc = aproape(k, c._capc, raw);
    if (ap) {
      if (apc && apc.d <= ap.d) return capc(apc.tie[0].t);
      var dist_ = unice(ap.tie.map(function (e) { return e.ans; }));
      if (dist_.length > 1) return { tip: 'ambiguu', variante: dist_.map(function (a) { return a.nume; }), mesaj: 'Ai vrut să scrii...?' };
      return { tip: 'corect', ans: dist_[0], d: ap.d };
    }
    if (apc) return capc(apc.tie[0].t);
    // 7. greșeală de tastare spre un termen din altă categorie
    var bl = aproape(k, date._lexList, raw);
    if (bl) {
      var lst = bl.tie.filter(function (e) { return e.cat !== c; });
      if (lst.length) return altTermen(lst, true);
    }
    return { tip: 'necunoscut' };
  }

  function capc(t) { return { tip: 'capcana', nume: t.nume, explicatie: t.explicatie }; }

  function altTermen(lst, aprox) {
    var unde = [];
    lst.forEach(function (x) { if (!x.ans.capcana && unde.indexOf(x.cat.q) < 0) unde.push(x.cat.q); });
    return { tip: 'alt-termen', nume: lst[0].ans.nume, unde: unde.slice(0, 3), aprox: !!aprox };
  }

  // ---------- punctaj ----------
  var PUNCTE = { C: 30, R: 60, D: 85, L: 100, X: 40 };
  var NUME_TREAPTA = { C: 'comun', R: 'rar', D: 'deep cut', L: 'unul la un milion', X: 'peste materie' };

  function treapta(ans) { return ans.legendar ? 'L' : ans.t; }

  // mod = 'B1' | 'B2' | 'U'. Un răspuns corect din afara programei modului se primește
  // cu punctajul treptei lui, dar e marcat ca atare.
  function puncte(ans, mod) {
    var t = treapta(ans);
    return { puncte: PUNCTE[t], treapta: t, numeTreapta: NUME_TREAPTA[t],
      inProgram: !mod || !ans.niv || ans.niv.indexOf(mod) >= 0 };
  }

  /* propune(date, cat, text): verdictul pentru joc, cu autocorect ca la Krillion, fără indicii.
   *  { tip: 'corect', ans }        scris corect → se primește direct
   *  { tip: 'sugestie', ans }      greșeală de tastare, prescurtare sau răspuns prea general:
   *                                jocul pune numele corect în căsuță, jucătorul confirmă cu Enter
   *                                (la variante multiple propune varianta cea mai comună)
   *  { tip: 'nu', motiv }          nu e pe listă (motiv = rezultatul din verifica, pt recapitularea de la final)
   *  { tip: 'gol' }
   */
  var ORDINE = { C: 0, X: 1, R: 2, D: 3, L: 4 };
  function celMaiComun(lista) {
    return lista.slice().sort(function (a, b) { return ORDINE[treapta(a)] - ORDINE[treapta(b)]; })[0];
  }
  function propune(date, c, text) {
    var r = verifica(date, c, text);
    if (r.tip === 'gol') return r;
    if (r.tip === 'corect') return (r.d || r.prescurtat) ? { tip: 'sugestie', ans: r.ans } : { tip: 'corect', ans: r.ans };
    if (r.tip === 'ambiguu') {
      var cand = (r.cand || []).slice();
      (r.variante || []).forEach(function (n) {
        c.raspunsuri.forEach(function (a) { if (a.nume === n && cand.indexOf(a) < 0) cand.push(a); });
      });
      // 1–2 litere („a”, „ve”) nu ajung pentru o propunere
      if (cand.length && curata(text).replace(/ /g, '').length >= 3) return { tip: 'sugestie', ans: celMaiComun(cand) };
    }
    return { tip: 'nu', motiv: r };
  }

  var API = { curata: curata, cuvinte: cuvinte, cheie: cheie, dist: dist, toleranta: toleranta,
    pregateste: pregateste, verifica: verifica, propune: propune, puncte: puncte, treapta: treapta,
    PUNCTE: PUNCTE, NUME_TREAPTA: NUME_TREAPTA };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.BioMatch = API;
})(this);
