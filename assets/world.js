/* ==========================================================================
   The world around the portals — shared by the stone circle and the worlds
   behind it (photography, …). Loaded before the page's own script.
   - colours follow the season (smooth year clock) and the visitor's own sky
     (night / twilight / day from the sun's altitude at Copenhagen's latitude)
   - rune language (long-branch Younger Futhark) is the default; hover, focus
     or the Aa button reveals English or Danish, chosen from the visitor's
     language settings and time zone
   - header: language switch ᚱᚢᚾᛅᛦ / EN / DA and the season picker
   Page scripts use window.World: say(), latin(), U(), tr(), onRender(), …
   Preview another day or hour with ?day=1-365 and ?hour=0-23.5
   ========================================================================== */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement;
  var world = doc.getElementById('world');
  if (!world) return;

  var DATA = {};
  try { DATA = JSON.parse(doc.getElementById('world-data').textContent) || {}; } catch (e) { DATA = {}; }
  var PAGE = DATA.page === 'da' ? 'da' : 'en';
  var UIS = DATA.ui || {};
  var reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(id) { return doc.getElementById(id); }
  function $$(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
  function store(kind) {
    return {
      get: function (k) { try { return window[kind].getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { if (v == null) window[kind].removeItem(k); else window[kind].setItem(k, v); } catch (e) { /* private mode */ } }
    };
  }
  var local = store('localStorage'), session = store('sessionStorage');
  var params = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  function fmt(s, vars) { return String(s || '').replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); }

  /* ------------------------------------------------------------------ language */
  var autoDa = false;
  try {
    var langs = (navigator.languages || [navigator.language || '']).join(',').toLowerCase();
    var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    autoDa = /(^|,)da/.test(langs) || tz === 'Europe/Copenhagen';
  } catch (e) { autoDa = false; }

  var stored = local.get('entryLang');
  var runeMode = stored === 'runes'; // English/Danish by default; runes only when chosen
  if (!runeMode && stored !== PAGE) local.set('entryLang', PAGE);

  /* The language behind the runes: the page's own language when Latin letters are
     chosen; in rune mode Danish on a Danish page, otherwise guessed from the visitor. */
  function latin() { return runeMode ? (PAGE === 'da' || autoDa ? 'da' : 'en') : PAGE; }
  function U() { return UIS[latin()] || UIS[PAGE] || {}; }

  /* Latin → long-branch Younger Futhark, spelled roughly as a Viking-age carver
     would: by sound, no doubled letters, one rune for several vowels. */
  var RUNE_MAP = { a: 'ᛅ', b: 'ᛒ', c: 'ᚴ', d: 'ᛏ', e: 'ᛁ', f: 'ᚠ', g: 'ᚴ', h: 'ᚼ', i: 'ᛁ', j: 'ᛁ', k: 'ᚴ', l: 'ᛚ', m: 'ᛘ', n: 'ᚾ', o: 'ᚢ', p: 'ᛒ', q: 'ᚴ', r: 'ᚱ', s: 'ᛋ', t: 'ᛏ', u: 'ᚢ', v: 'ᚠ', w: 'ᚢ', x: 'ᚴᛋ', z: 'ᛋ', 'æ': 'ᛅ', 'ø': 'ᚢ', 'å': 'ᚬ', 'é': 'ᛁ', 'ö': 'ᚢ', 'ä': 'ᛅ', 'ü': 'ᚢ', "'": '', '’': '', '.': '', ',': '', '[': '', ']': '' };
  var DIGRAPHS = [['th', 'ᚦ'], ['sh', 'ᛋ'], ['ch', 'ᚴ'], ['ck', 'ᚴ'], ['ph', 'ᚠ'], ['qu', 'ᚴᚢ'], ['ng', 'ᚾᚴ']];
  function tr(s, lang) {
    var t = String(s || '').toLowerCase().replace(/\s*·\s*/g, '᛬').replace(/&/g, '᛭');
    DIGRAPHS.forEach(function (p) { t = t.split(p[0]).join(p[1]); });
    t = t.replace(/c(?=[eiy])/g, 's');
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (ch === 'y') out += (lang || latin()) === 'da' ? 'ᚢ' : 'ᛁ';
      else out += RUNE_MAP[ch] !== undefined ? RUNE_MAP[ch] : ch;
    }
    return out.replace(/(.)\1+/g, '$1').replace(/\s+/g, '᛫​');
  }

  /* Text that can be shown in runes or Latin letters:
     <span class="rv" data-k="…"><span class="rn"></span><span class="lt"></span></span> */
  function setRV(el, text) {
    var rn = el.querySelector('.rn'), lt = el.querySelector('.lt');
    text = text == null ? '' : String(text);
    if (lt && lt.textContent !== text) lt.textContent = text;
    var r = runeMode && text ? tr(text) : '';
    if (rn && rn.textContent !== r) rn.textContent = r;
  }
  function say(key, text) { $$('.rv[data-k="' + key + '"]').forEach(function (el) { setRV(el, text); }); }
  function rv(text, key) { // build one for content made in JS
    var s = doc.createElement('span'); s.className = 'rv';
    if (key) s.setAttribute('data-k', key);
    var rn = doc.createElement('span'); rn.className = 'rn'; rn.setAttribute('aria-hidden', 'true');
    var lt = doc.createElement('span'); lt.className = 'lt';
    s.appendChild(rn); s.appendChild(lt);
    setRV(s, text);
    return s;
  }

  var seasonBtn = $('season-btn'), seasonMenu = $('season-menu');
  var aa = $('aa');
  var langLinks = $$('.lang[data-mode]');
  var langBtn = $('lang-btn'), langMenu = $('lang-menu'), langCur = doc.querySelector('.lang-cur');
  var renderers = [];

  function renderShared() {
    var u = U();
    root.lang = latin();
    var set = function (el, attr, v) { if (el && v) el.setAttribute(attr, v); };
    set(doc.querySelector('.langs'), 'aria-label', u.language);
    set(doc.querySelector('.lang-runes'), 'aria-label', u.runesName);
    set(seasonMenu, 'aria-label', u.chooseSeason);
    set(aa, 'aria-label', u.aa);
    langLinks.forEach(function (a) {
      var m = a.getAttribute('data-mode');
      var cur = runeMode ? m === 'runes' : m === PAGE;
      if (cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      var flag = a.querySelector('.flag');
      if (cur && langCur && flag) { langCur.innerHTML = ''; langCur.appendChild(flag.cloneNode(true)); }
      var nameEl = doc.querySelector('.lang-name'), label = a.querySelector('span:last-child');
      if (cur && nameEl && label) { nameEl.textContent = label.textContent; nameEl.className = 'lang-name' + (m === 'runes' ? ' is-runes' : ''); }
    });
  }
  function render() {
    renderShared();
    renderers.forEach(function (fn) { fn(); });
    if (seasonMenu) $$('.sopt', seasonMenu).forEach(function (b) {
      var n = b.querySelector('.sname .lt'), note = b.querySelector('.snote .lt');
      if (n && n.textContent) b.title = n.textContent + (note && note.textContent ? ' · ' + note.textContent : '');
    });
    applySky();
  }

  /* ------------------------------------------------------------------ seasons & sky */
  var PAL = {
    winter: {
      night: { sky1: '#0b1322', sky2: '#070c15', sky3: '#04070b', haze: '#d6e2ee1a', pool: '#020408d1', tree: '#b7c4d1', line: '#c4d6e8', core: '#a0b6ce', hot: '#e8eef5', draw: '#d6e1ea', floor: '#cedcea', disc1: '#f4f6f8', disc2: '#c5d0da', dglow: '#d6e2ee', title: '#9fb3c8', dsize: 72, crater: 1 },
      twi: { sky1: '#1b2a40', sky2: '#34465e', sky3: '#0b111a', haze: '#ffc0962a', pool: '#03060cc8', tree: '#c8d2dc', line: '#d2e0ee', core: '#aebfd2', hot: '#f1f4f8', draw: '#dfe7ee', floor: '#d6e0ea', disc1: '#fbe8d6', disc2: '#e2bfa0', dglow: '#ffcfa8', title: '#b6c4d4', dsize: 66, crater: 0.35 },
      day: { sky1: '#7f97ab', sky2: '#aebdca', sky3: '#1f2a34', haze: '#fff6e240', pool: '#0a1018b0', tree: '#eef2f5', line: '#eef3f8', core: '#c8d6e4', hot: '#ffffff', draw: '#f3f6f9', floor: '#eef3f8', disc1: '#fffcf4', disc2: '#f6ead6', dglow: '#fff3dc', title: '#9fb3c8', dsize: 58, crater: 0 }
    },
    spring: {
      night: { sky1: '#0a1419', sky2: '#08120f', sky3: '#040907', haze: '#bedcd018', pool: '#020605cc', tree: '#aebfb4', line: '#bcdcc6', core: '#8cbca0', hot: '#e0f0e6', draw: '#d3e6d8', floor: '#b0d4b8', disc1: '#eef3ee', disc2: '#c4d3c7', dglow: '#cfe3d6', title: '#a9c8b0', dsize: 68, crater: 0.9 },
      twi: { sky1: '#2a3a4c', sky2: '#586470', sky3: '#0e1813', haze: '#ffd8aa2e', pool: '#030806c4', tree: '#c4d0c4', line: '#d0e6d4', core: '#a6c8ac', hot: '#f4f8ee', draw: '#e2ede2', floor: '#c2dcc0', disc1: '#fde9cc', disc2: '#e8c49c', dglow: '#ffdcae', title: '#bfd2c2', dsize: 64, crater: 0.3 },
      day: { sky1: '#86a9ba', sky2: '#c2d6cc', sky3: '#1b2a20', haze: '#fffbe640', pool: '#08120cb0', tree: '#eff3ee', line: '#ecf6ec', core: '#c6e0c0', hot: '#ffffff', draw: '#f2f8f0', floor: '#d0ecc4', disc1: '#fffdee', disc2: '#f8efd0', dglow: '#fff7dc', title: '#a9c8b0', dsize: 58, crater: 0 }
    },
    summer: {
      night: { sky1: '#151b35', sky2: '#1a1d36', sky3: '#07080e', haze: '#ffc48c24', pool: '#03040ac8', tree: '#b9bfd4', line: '#d6cef0', core: '#b4aadc', hot: '#f0ecfc', draw: '#e3def3', floor: '#9cb898', disc1: '#f6ecd6', disc2: '#d8c6a2', dglow: '#f2dcb0', title: '#c3bde0', dsize: 64, crater: 0.7 },
      twi: { sky1: '#383e6a', sky2: '#8a6e86', sky3: '#131320', haze: '#ffaa7838', pool: '#04040cbe', tree: '#cfcce0', line: '#e6dcf2', core: '#c8b2d6', hot: '#fff2f0', draw: '#ece4f2', floor: '#b0c4a0', disc1: '#ffdcae', disc2: '#f0a878', dglow: '#ffbe8c', title: '#d8cce6', dsize: 70, crater: 0.15 },
      day: { sky1: '#6c9ec4', sky2: '#b9d5e2', sky3: '#1c301f', haze: '#fff4c848', pool: '#06100aa8', tree: '#f4f6f2', line: '#fbf8ec', core: '#dce4b4', hot: '#ffffff', draw: '#fbfaf2', floor: '#c4e0a0', disc1: '#fffbe6', disc2: '#fff0c0', dglow: '#fff0be', title: '#c3bde0', dsize: 58, crater: 0 }
    },
    autumn: {
      night: { sky1: '#130f11', sky2: '#0c0b0b', sky3: '#050404', haze: '#e6965024', pool: '#030202d1', tree: '#c9b9a0', line: '#e2c496', core: '#c88c50', hot: '#ffe2b4', draw: '#ead9bf', floor: '#c8a070', disc1: '#f6c98a', disc2: '#c27a3c', dglow: '#e69650', title: '#d4b48a', dsize: 92, crater: 0.9 },
      twi: { sky1: '#382a2e', sky2: '#6a4636', sky3: '#120c0a', haze: '#ff965a38', pool: '#050302c8', tree: '#d6c4aa', line: '#ecd0a6', core: '#d29a60', hot: '#ffe8c4', draw: '#f0e0c8', floor: '#d2aa78', disc1: '#ffb877', disc2: '#d9773c', dglow: '#ff9a5a', title: '#dcc0a0', dsize: 84, crater: 0.3 },
      day: { sky1: '#8c979f', sky2: '#c6bca6', sky3: '#261d14', haze: '#fff0d238', pool: '#0e0a06b0', tree: '#f3efe6', line: '#faecd2', core: '#e4c08c', hot: '#ffffff', draw: '#faf3e6', floor: '#dcb886', disc1: '#fff4dc', disc2: '#f6e0b8', dglow: '#ffe4b8', title: '#d4b48a', dsize: 58, crater: 0 }
    }
  };
  var ORDER = ['winter', 'spring', 'summer', 'autumn'];
  var COLOR_KEYS = ['sky1', 'sky2', 'sky3', 'haze', 'pool', 'tree', 'line', 'core', 'hot', 'draw', 'floor', 'disc1', 'disc2', 'dglow'];

  function hx(h) { var s = h.slice(1), p = function (i) { return parseInt(s.slice(i, i + 2), 16); }; return [p(0), p(2), p(4), s.length >= 8 ? p(6) / 255 : 1]; }
  function lerpV(a, b, t) { return typeof a === 'number' ? a + (b - a) * t : a.map(function (x, i) { return x + (b[i] - x) * t; }); }
  function parse(o) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = typeof o[k] === 'number' ? o[k] : hx(o[k]); }); return r; }
  function blend(a, b, t) { var r = {}; Object.keys(a).forEach(function (k) { r[k] = lerpV(a[k], b[k], t); }); return r; }
  function css(c) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + c[3].toFixed(3) + ')'; }
  function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); }
  function smooth(e0, e1, x) { var t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  var PARSED = {};
  ORDER.forEach(function (s) { PARSED[s] = { night: parse(PAL[s].night), twi: parse(PAL[s].twi), day: parse(PAL[s].day) }; });

  var pick = session.get('entrySeason');
  if (ORDER.indexOf(pick) < 0) pick = null;
  var previewDay = parseFloat(params.get('day')), previewHour = parseFloat(params.get('hour'));

  function sky(now) {
    var N = previewDay > 0 ? Math.min(366, previewDay) : Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
    var H = previewHour >= 0 ? previewHour % 24 : now.getHours() + now.getMinutes() / 60;
    var jan = new Date(now.getFullYear(), 0, 1).getTimezoneOffset();
    var jul = new Date(now.getFullYear(), 6, 1).getTimezoneOffset();
    var dst = jan !== jul && (previewDay > 0 ? (N >= 88 && N < 300) : now.getTimezoneOffset() < Math.max(jan, jul));
    var solar = H - (dst ? 1 : 0) - 0.16;
    var rad = Math.PI / 180;
    var decl = -23.44 * Math.cos(2 * Math.PI * (N + 10) / 365) * rad;
    var lat = 55.7 * rad;
    var alt = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(15 * (solar - 12) * rad)) / rad;
    var tw = smooth(-14, -2, alt), dl = smooth(-3, 10, alt);

    /* smooth year clock: each season peaks mid-season and fades into the next */
    var autoW = { winter: 0, spring: 0, summer: 0, autumn: 0 };
    var A = [['winter', 35], ['spring', 126], ['summer', 219], ['autumn', 310], ['winter', 400]];
    var n = N < 35 ? N + 365 : N;
    for (var i = 0; i < 4; i++) {
      if (n >= A[i][1] && n < A[i + 1][1]) {
        var te = (1 - Math.cos(Math.PI * (n - A[i][1]) / (A[i + 1][1] - A[i][1]))) / 2;
        autoW[A[i][0]] += 1 - te;
        autoW[A[i + 1][0]] += te;
      }
    }
    var top = function (w) { return ORDER.reduce(function (a, b) { return w[b] > w[a] ? b : a; }, 'winter'); };
    var autoSeason = top(autoW);
    var W = autoW;
    if (pick) { W = { winter: 0, spring: 0, summer: 0, autumn: 0 }; W[pick] = 1; }

    var P = null;
    ORDER.forEach(function (s) {
      if (W[s] <= 0) return;
      var Ls = blend(blend(PARSED[s].night, PARSED[s].twi, tw), PARSED[s].day, dl);
      if (!P) { P = {}; Object.keys(Ls).forEach(function (k) { P[k] = typeof Ls[k] === 'number' ? 0 : [0, 0, 0, 0]; }); }
      Object.keys(Ls).forEach(function (k) {
        P[k] = typeof Ls[k] === 'number' ? P[k] + Ls[k] * W[s] : P[k].map(function (x, j) { return x + Ls[k][j] * W[s]; });
      });
    });
    return {
      P: P, W: W, dl: dl, tw: tw, season: top(W), autoSeason: autoSeason,
      tod: dl > 0.5 ? 'day' : tw > 0.45 ? (solar < 12 ? 'dawn' : 'dusk') : 'night'
    };
  }

  /* seasonal life — positions from the approved design */
  var LIFE = {
    winter: [[21.5, 28.3, 6.2, -4.6], [44.5, 78.8, 8.6, -6.4], [50, 63.6, 8.3, -2.8], [95.8, 91.6, 10.2, -7.1], [33, 27.3, 7.4, -0.7], [74.5, 41.6, 10.2, -3.9], [92.1, 79.2, 6, -2.1], [87.7, 47.5, 10.9, -4], [10.7, 60.9, 9.9, -2.7], [12, 35.9, 10.8, -7.6], [77.3, 22.9, 8.8, -4.5], [21.5, 69.5, 6.7, -6.4], [14.7, 43.3, 7.1, -2.7]],
    spring: [[61.8, 23.4, -20.7], [92.5, 23.4, -24], [4.8, 20.7, -24.5], [64.3, 25, -2.9], [47, 18.5, -14.1], [57.1, 16.1, -5.6], [28.8, 25.2, -19.9], [17.3, 24, -3.6], [38.3, 17.3, -9], [85.7, 18.1, -5.6], [76.3, 24.7, -7.5], [9.3, 21.4, -17.6], [21.7, 25.4, -18], [70.8, 24.9, -12.8]],
    summer: [[37, 53.6, 2.7, 7.3, -1.2, -6], [3.3, 77.2, 3.1, 8.5, -3.3, -4.8], [32.7, 68.1, 4, 7.3, -3.9, -0.2], [73.5, 84.9, 2.4, 10.9, -1.5, -5.8], [3.9, 48.1, 2.8, 11.8, -0.8, -7.6], [90.4, 89.3, 3.2, 8.8, -2.1, -7.8], [13.2, 80.4, 4.2, 11.3, -0.1, -9.5], [11.6, 61.7, 3.7, 11.6, -1.4, -9.2], [84.2, 60.4, 3.1, 7.9, -0.3, -1.5], [67.8, 91.8, 2.8, 7.2, -3.9, -5.3], [61.2, 56.9, 3.7, 11.1, -1.8, -4.2], [8.2, 88.1, 2.5, 9.5, -3.4, -1.3]],
    autumn: [[93.2, 13.2, 9.6, 0, 11.9, -8.3], [83.1, 9.7, 7.1, 1, 12.1, -17.5], [18.3, 12.6, 9.1, 0, 18.7, -13.1], [28.3, 10.7, 7.8, 2, 14.2, -2.8], [96.9, 11.1, 8.1, 2, 16, -9.5], [10.6, 10.8, 7.9, 1, 15.1, -10.4], [4.1, 11.8, 8.6, 3, 16.6, -12.6], [36.9, 13.4, 9.7, 1, 17.7, -5], [70.7, 14.7, 10.7, 3, 16.2, -11], [54.5, 8.9, 6.5, 1, 13.6, -5.2], [60, 10.5, 7.7, 2, 13.8, -12.2], [81.5, 13.3, 9.6, 1, 18.4, -3.3], [45.2, 14, 10.2, 0, 18.7, -9.8], [24, 12, 8.7, 1, 18.5, -9.1]],
    floorWinter: [[95.6, 58, 7.2, -7.4], [76.6, 87.9, 7, -4.7], [42.2, 94.2, 7, -5], [8.5, 74, 5.4, -2.4], [8.2, 34.8, 8.2, -5.5], [31.3, 9.9, 8.9, -7.7], [66.2, 5.6, 7.5, -1.3], [88.2, 28, 7.1, -0.5]],
    floorSummer: [[90.6, 69, 3.9, -2.9], [57.2, 90.6, 4, -2.3], [15.8, 78.7, 3.4, -2.5], [6.1, 38.2, 3.7, -2.9], [36.3, 12.2, 2.9, -1.8], [78.6, 15.9, 3, -2.7]]
  };
  var LEAF = ['#e08a3a,#9c5320', '#f6d77a,#d4a640', '#e9b23a,#a86b1f', '#f4c95a,#c9902e'];
  var built = {};
  function span(cls, style) { var s = doc.createElement('span'); s.className = cls; s.style.cssText = style; return s; }
  function grow(key) {
    if (built[key]) return;
    built[key] = true;
    var box = key === 'floorWinter' ? $('floor-winter') : key === 'floorSummer' ? $('floor-summer') : $('fx-' + key);
    if (!box) return;
    var frag = doc.createDocumentFragment();
    LIFE[key].forEach(function (a) {
      if (key === 'winter' || key === 'floorWinter') frag.appendChild(span('spark', 'left:' + a[0] + '%;top:' + a[1] + '%;animation-duration:' + a[2] + 's;animation-delay:' + a[3] + 's'));
      else if (key === 'spring') frag.appendChild(span('seed', 'left:' + a[0] + '%;animation-duration:' + a[1] + 's;animation-delay:' + a[2] + 's'));
      else if (key === 'summer') frag.appendChild(span('glow', 'left:' + a[0] + '%;top:' + a[1] + '%;animation-duration:' + a[2] + 's,' + a[3] + 's;animation-delay:' + a[4] + 's,' + a[5] + 's'));
      else if (key === 'floorSummer') frag.appendChild(span('glow', 'left:' + a[0] + '%;top:' + a[1] + '%;animation-duration:' + a[2] + 's;animation-delay:' + a[3] + 's'));
      else frag.appendChild(span('leaf', 'left:' + a[0] + '%;width:' + a[1] + 'px;height:' + a[2] + 'px;background:linear-gradient(135deg,' + LEAF[a[3]] + ');animation-duration:' + a[4] + 's;animation-delay:' + a[5] + 's'));
    });
    box.appendChild(frag);
  }
  function showLife(key, el, v) {
    if (!el) return;
    if (v > 0.01) grow(key);
    el.style.opacity = v > 0.01 ? v.toFixed(3) : '0';
  }

  /* ?look=darkroom or ?look=sky previews a page's other look */
  var lookParam = params.get('look');
  if (lookParam === 'darkroom' || lookParam === 'sky') world.classList.toggle('look-darkroom', lookParam === 'darkroom');

  var theme = doc.querySelector('meta[name="theme-color"]');
  var disc = $('disc'), craters = $('craters'), stars = $('stars'), shade = $('shade'), shadePath = $('shade-path');
  /* on the moon or the sun page, the disc is the Earth (the way back) */
  var onSky = world.classList.contains('sky-world'), onSun = world.classList.contains('sun-world');
  var discIsSun = false; // elsewhere: the disc is the sun by day, the moon at dusk and night

  /* the moon's phase today: 0 new, .25 first quarter, .5 full, .75 last quarter
     (?moon=0.3 previews another phase) */
  function moonPhase(now) {
    var forced = parseFloat(params.get('moon'));
    if (!isNaN(forced)) return ((forced % 1) + 1) % 1;
    /* how far the moon stands from the sun along the sky (low-precision almanac terms, within an hour or so) */
    var r = Math.PI / 180, d = now / 864e5 - 10957.5; // days since 1 Jan 2000, noon UT
    var g = (357.528 + 0.9856003 * d) * r;            // the sun's mean anomaly
    var sun = 280.460 + 0.9856474 * d + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g);
    var M = (134.963 + 13.064993 * d) * r, D = (297.850 + 12.190749 * d) * r, F = (93.272 + 13.229350 * d) * r;
    var moon = 218.316 + 13.176396 * d + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D)
      + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(g) - 0.114 * Math.sin(2 * F);
    return ((((moon - sun) % 360) + 360) % 360) / 360;
  }
  /* the unlit part of the disc as a path (lit on the right while waxing, as seen from the north) */
  function shadeD(p) {
    var c = Math.cos(2 * Math.PI * p), rx = Math.abs(c) * 50;
    var outer = p < 0.5 ? 0 : 1, inner = c > 0 ? outer : 1 - outer;
    return 'M50,0A50,50 0 0 ' + outer + ' 50,100A' + rx.toFixed(2) + ',50 0 0 ' + inner + ' 50,0Z';
  }

  function applySky() {
    var s = sky(new Date()), P = s.P, u = U();
    /* the darkroom look keeps a near-black ground; the season only tints it */
    var darkroom = world.classList.contains('look-darkroom');
    var darkTop = !darkroom && lum(P.sky1) > 0.19;
    var hintBg = lerpV(lerpV(P.sky2, P.sky3, 0.45), P.pool, P.pool[3] * 0.45);
    var st = world.style;
    COLOR_KEYS.forEach(function (k) { st.setProperty('--' + k, css(P[k])); });
    st.setProperty('--dl', s.dl.toFixed(3)); // daylight: 0 at night → 1 by day
    st.setProperty('--ink', darkTop ? '#0d1318' : '#f3f6f9');
    st.setProperty('--ink2', darkTop ? '#26333e' : css(P.title));
    st.setProperty('--muted', !darkroom && lum(hintBg) > 0.19 ? '#1c252e' : '#c9d2db');
    st.setProperty('--menu', !darkroom && lum(P.sky3) > 0.19 ? '#1c2630' : '#cbd5df');
    if (theme) theme.setAttribute('content', darkroom ? '#07080a' : 'rgb(' + P.sky1.slice(0, 3).map(Math.round).join(',') + ')');
    if (disc) { disc.style.width = disc.style.height = Math.round(P.dsize) + 'px'; }
    /* the disc leads to the sun by day, to the moon at dusk and night */
    if (disc && !onSky && disc.hasAttribute('data-sun')) {
      discIsSun = s.dl >= 0.5;
      var w = discIsSun ? 'sun' : 'moon';
      disc.setAttribute('href', disc.getAttribute('data-' + w));
      disc.setAttribute('aria-label', disc.getAttribute('data-' + w + '-label'));
    }
    if (craters) craters.style.opacity = (P.crater * (1 - s.dl)).toFixed(3);
    if (shadePath) {
      /* on the moon the disc is the Earth: its phase is the moon's turned around, and the sky stays black;
         from the sun the Earth is always full */
      var ph = moonPhase(Date.now()), dl = onSky ? 0 : s.dl;
      if (onSky) ph = onSun ? 0.5 : (ph + 0.5) % 1;
      var lit = (1 - Math.cos(2 * Math.PI * ph)) / 2;
      shadePath.setAttribute('d', shadeD(ph));
      shade.style.opacity = (1 - dl).toFixed(3);
      st.setProperty('--lit', (dl + (1 - dl) * (0.2 + 0.8 * lit)).toFixed(3));
    }
    if (stars) stars.style.opacity = onSky ? (onSun ? '0' : '1') : ((1 - s.dl) * (1 - s.tw * 0.7)).toFixed(3);
    ORDER.forEach(function (k) { world.classList.toggle('s-' + k, k === s.season); });

    var summerLife = s.W.summer * (1 - s.dl * 0.9);
    showLife('winter', $('fx-winter'), s.W.winter);
    showLife('spring', $('fx-spring'), s.W.spring);
    showLife('summer', $('fx-summer'), summerLife);
    showLife('autumn', $('fx-autumn'), s.W.autumn);
    showLife('floorWinter', $('floor-winter'), s.W.winter);
    showLife('floorSummer', $('floor-summer'), summerLife);

    var names = u.seasons || {}, tods = u.tod || {};
    var label = (names[s.season] || s.season) + ' ' + (tods[s.tod] || s.tod);
    say('season', label);
    say('ret', u.ret || '');
    say('retMore', u.retMore || '');
    if (seasonBtn) seasonBtn.setAttribute('aria-label', fmt(u.seasonAria, { s: label + (pick ? '' : ' ' + (u.todayHint || '')) }).replace(/\s+\./, '.'));
    ORDER.forEach(function (k) {
      say('opt-' + k, names[k] || k);
      say('note-' + k, k === s.autoSeason ? (u.today || '') : '');
    });
    say('opt-auto', u.todaySeason || '');
    say('note-auto', names[s.autoSeason] || '');
    $$('.sopt').forEach(function (b) {
      var v = b.getAttribute('data-season');
      b.setAttribute('aria-pressed', (v === 'auto' ? !pick : v === pick) ? 'true' : 'false');
    });
  }

  /* ------------------------------------------------------------------ season picker */
  function openMenu() {
    if (!seasonMenu) return;
    seasonMenu.hidden = false;
    seasonBtn.setAttribute('aria-expanded', 'true');
    var on = seasonMenu.querySelector('.sopt[aria-pressed="true"]') || seasonMenu.querySelector('.sopt');
    if (on) on.focus({ preventScroll: true });
  }
  function closeMenu(refocus) {
    if (!seasonMenu || seasonMenu.hidden) return;
    seasonMenu.hidden = true;
    seasonBtn.setAttribute('aria-expanded', 'false');
    if (refocus) seasonBtn.focus({ preventScroll: true });
  }
  if (seasonBtn && seasonMenu) {
    seasonBtn.addEventListener('click', function () { if (seasonMenu.hidden) openMenu(); else closeMenu(false); });
    $$('.sopt', seasonMenu).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-season');
        pick = v === 'auto' ? null : v;
        session.set('entrySeason', pick);
        applySky();
        closeMenu(true);
      });
    });
    seasonMenu.parentNode.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !seasonMenu.hidden) { e.stopPropagation(); closeMenu(true); return; }
      if (seasonMenu.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      var opts = $$('.sopt', seasonMenu), at = opts.indexOf(doc.activeElement);
      e.preventDefault();
      opts[(at + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus();
    });
    doc.addEventListener('click', function (e) { if (!seasonMenu.hidden && !seasonMenu.parentNode.contains(e.target)) closeMenu(false); });
    seasonMenu.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !seasonMenu.parentNode.contains(e.relatedTarget)) closeMenu(false);
    });
  }

  /* ------------------------------------------------------------------ runes / EN / DA */
  function setMode(m) {
    runeMode = m === 'runes';
    local.set('entryLang', m);
    root.classList.toggle('mode-runes', runeMode);
    root.classList.toggle('mode-latin', !runeMode);
    reveal(false);
    render();
  }
  langLinks.forEach(function (a) {
    a.addEventListener('click', function (e) {
      var m = a.getAttribute('data-mode');
      if (m === 'runes' || m === PAGE) { e.preventDefault(); setMode(m); return; }
      local.set('entryLang', m); // follow the link to the other language
    });
  });

  /* the language dropdown: a flag button that opens English / Dansk / runes */
  if (langBtn && langMenu) {
    var closeLang = function (focus) { langMenu.hidden = true; langBtn.setAttribute('aria-expanded', 'false'); if (focus) langBtn.focus(); };
    langBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = langMenu.hidden;
      langMenu.hidden = !open;
      langBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { var c = langMenu.querySelector('[aria-current]') || langMenu.querySelector('a'); if (c) c.focus(); }
    });
    langMenu.addEventListener('keydown', function (e) {
      var opts = $$('#lang-menu a'), at = opts.indexOf(doc.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeLang(true); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      opts[(at + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus();
    });
    langMenu.addEventListener('click', function () { closeLang(false); });
    doc.addEventListener('click', function (e) { if (!langMenu.hidden && !langMenu.parentNode.contains(e.target)) closeLang(false); });
    langMenu.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !langMenu.parentNode.contains(e.relatedTarget)) closeLang(false);
    });
  }

  /* with a mouse or pen the dropdowns open while the pointer is over them (not only through CSS
     :hover, which some embedded views don't pass on); a click on a hover-opened button keeps it open */
  function hoverOpen(btn, menu) {
    var wrap = btn && menu && btn.parentNode, timer = 0, byHover = false;
    if (!wrap) return;
    wrap.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return;
      clearTimeout(timer);
      if (menu.hidden) { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); byHover = true; }
    });
    wrap.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch' || !byHover) return;
      timer = setTimeout(function () { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); byHover = false; }, 160);
    });
    btn.addEventListener('click', function (e) { if (byHover) e.stopImmediatePropagation(); }, true);
    menu.addEventListener('click', function () { byHover = false; });
  }
  hoverOpen(langBtn, langMenu);
  hoverOpen(seasonBtn, seasonMenu);

  var revealTimer = null;
  function reveal(on) {
    clearTimeout(revealTimer);
    root.classList.toggle('reveal-all', on);
    if (aa) aa.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) revealTimer = setTimeout(function () { reveal(false); }, 4000);
  }
  if (aa) aa.addEventListener('click', function () { reveal(!root.classList.contains('reveal-all')); });

  /* ------------------------------------------------------------------ the seeing eye */
  /* The eye in the corner follows the pointer (mouse and pen; on touch screens it just blinks). */
  (function () {
    var look = $('eye-look'), eye = doc.querySelector('.logo .eye');
    if (!look || !eye || !window.matchMedia || !matchMedia('(hover: hover)').matches) return;
    var frame = 0, px = 0, py = 0;
    doc.addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      if (frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        var r = eye.getBoundingClientRect();
        var dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
        var d = Math.sqrt(dx * dx + dy * dy) || 1, m = Math.min(1, d / 260);
        look.setAttribute('transform', 'translate(' + (dx / d * m * 8).toFixed(2) + ' ' + (dy / d * m * 4.5).toFixed(2) + ')');
      });
    }, { passive: true });
    doc.documentElement.addEventListener('mouseleave', function () { look.removeAttribute('transform'); });
  })();

  /* ------------------------------------------------------------------ back to the circle */
  /* A link to the circle (the eye, "Back to the circle") folds this world shut into a
     ripple, then leaves a note so the circle opens out of this world's portal. */
  if (!world.classList.contains('circle')) {
    var page = location.pathname.split('/').pop().replace(/\.html$/, ''); // cv.da.html and cv.da are the same page
    var toCircle = function (a) {
      if (!a || !a.href || a.target) return false;
      try {
        var u = new URL(a.href, location.href);
        var f = u.pathname.split('/').pop().replace(/\.html$/, '');
        return u.origin === location.origin && (f === '' || f === 'index' || f === 'da') && !a.hasAttribute('data-mode');
      } catch (e) { return false; }
    };
    doc.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a');
      var home = toCircle(a), skyBack = !home && onSky && a && a.hasAttribute('data-sky-back');
      if (!(home || skyBack) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (home) session.set('circleReturn', page);
      else session.set('skyBack', '1'); // the page you flew from: its disc sinks back into place
      if (reduced) return;
      session.set('vtKind', 'to-circle'); // browsers that blend pages carry the fold straight into the circle
      e.preventDefault();
      // a portal's world folds into the middle (its portal); a menu page down into its rune
      var at = /^(blog|post|page|fieldlog|cv)\b/.test(page) ? 0.93 : 0.42, x = innerWidth / 2;
      if (onSky && disc) { var dr = disc.getBoundingClientRect(); x = dr.left + dr.width / 2; at = (dr.top + dr.height / 2) / innerHeight; }
      var ring = doc.createElement('span');
      ring.className = 'close-ring';
      ring.setAttribute('aria-hidden', 'true');
      ring.style.top = (at * 100) + '%';
      ring.style.left = x + 'px';
      doc.body.appendChild(ring);
      var wr = world.getBoundingClientRect();
      world.style.setProperty('--close-x', Math.round(x - wr.left) + 'px');
      world.style.setProperty('--close-y', Math.round(innerHeight * at - wr.top) + 'px');
      world.classList.add('leaving');
      setTimeout(function () { location.href = a.href; }, 560);
    });
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return; // back here with the browser's back button: open the world again
      world.classList.remove('leaving');
      $$('.close-ring').forEach(function (r) { r.parentNode.removeChild(r); });
    });
  }

  /* landed on the moon or the sun: the way back (the Earth, "Back") leads to the page you flew
     from, in this page's language, unless that was the circle */
  if (onSky) {
    var from = session.get('skyFrom') || '';
    var fromFile = from.split(/[?#]/)[0];
    if (from && !/^(moon|sun)\b/.test(fromFile) && fromFile !== 'index' && fromFile !== 'da') {
      var rest = from.slice(fromFile.length), stem = fromFile.replace(/(\.da)?$/, '');
      var back = stem + (PAGE === 'da' ? '.da' : '') + rest;
      [disc, doc.querySelector('.back-link')].forEach(function (a) {
        if (!a) return;
        a.setAttribute('href', back);
        a.setAttribute('data-sky-back', '');
      });
      var lt = doc.querySelector('.back-link .lt');
      var flyBack = function () { // in the language the page is read in (it follows the language switch)
        if (disc) disc.setAttribute('aria-label', U().flyBack || '');
        if (lt) lt.textContent = U().flyBack || lt.textContent;
      };
      flyBack();
      renderers.push(flyBack); // before the page's own renderers, which carve the runes from this text
    }
  }

  /* back from the moon or the sun: the page is as you left it */
  if (!onSky && root.classList.contains('from-sky')) {
    var y = parseFloat(session.get('skyScroll'));
    if (y > 0) {
      var restore = function () { window.scrollTo(0, y); };
      restore();
      window.addEventListener('load', function () { setTimeout(restore, 60); });
    }
    if (!world.classList.contains('circle')) setTimeout(function () { root.classList.remove('from-sky'); }, 1600);
  }

  /* landed on the moon or the sun: the veil starts in the colour of the disc you flew into */
  if (onSky) {
    var tint = (session.get('skyTint') || '').split('|'), veil = doc.querySelector('.sky-veil');
    session.set('skyTint', '');
    if (veil && tint[1]) veil.style.background = 'radial-gradient(circle at 50% 50%,' + tint[0] + ' 0%,' + tint[1] + ' 100%)';
  }

  /* on pages that scroll, the text passes in front of the disc once you scroll away from the top */
  if (world.classList.contains('scrolls')) {
    var markScroll = function () { world.classList.toggle('scrolled', (window.scrollY || 0) > 24); };
    window.addEventListener('scroll', markScroll, { passive: true });
    markScroll();
  }

  /* ------------------------------------------------------------------ to the moon or the sun */
  /* Clicking the disc flies into it: it grows to fill the sky while the rest fades (the moon
     lighting up fully as you near it), then its page lands on its surface (assets/sky.css). */
  if (disc && !onSky) {
    disc.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      session.set('skyFrom', (location.pathname.split('/').pop().replace(/\.html$/, '') || 'index') + location.search + location.hash);
      session.set('skyScroll', String(Math.round(window.scrollY || 0)));
      if (reduced) return;
      e.preventDefault();
      session.set('vtKind', 'to-sky');
      var cs = getComputedStyle(world); // the page lands out of this disc's own colour
      session.set('skyTint', cs.getPropertyValue('--disc1').trim() + '|' + cs.getPropertyValue('--disc2').trim());
      var r = disc.getBoundingClientRect(), href = disc.href, sun = discIsSun;
      var z = disc.cloneNode(true);
      z.removeAttribute('id');
      z.removeAttribute('href');
      z.setAttribute('aria-hidden', 'true');
      z.classList.add('sky-zoom');
      $$('[id]', z).forEach(function (el) { el.removeAttribute('id'); });
      z.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;transform:none';
      world.appendChild(z);
      disc.style.visibility = 'hidden';
      var dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight / 2 - (r.top + r.height / 2);
      var scale = Math.hypot(innerWidth, innerHeight) * 1.25 / r.width;
      z.getBoundingClientRect(); // start from where it stands
      requestAnimationFrame(function () {
        world.classList.add('to-sky');
        z.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale.toFixed(2) + ')';
        z.style.filter = sun ? 'brightness(1.15) saturate(1.2)' : 'brightness(1.06)';
        $$('.shade', z).forEach(function (el) { el.style.opacity = '0'; });
        $$('.craters', z).forEach(function (el) { el.style.opacity = sun ? '0' : '.9'; });
      });
      setTimeout(function () { location.href = href; }, 950);
    });
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return; // back here with the browser's back button: the disc is in its place again
      world.classList.remove('to-sky');
      disc.style.visibility = '';
      $$('.sky-zoom').forEach(function (z) { z.parentNode.removeChild(z); });
    });
  }

  /* ------------------------------------------------------------------ start */
  window.World = {
    page: PAGE, reduced: reduced, params: params, local: local, session: session,
    $: $, $$: $$, fmt: fmt, tr: tr, say: say, setRV: setRV, rv: rv,
    latin: latin, U: U,
    runeMode: function () { return runeMode; },
    closeMenu: closeMenu, applySky: applySky,
    setLook: function (look) { if (lookParam) return; world.classList.toggle('look-darkroom', look === 'darkroom'); applySky(); },
    /* a page's own text: called now and again whenever the language changes */
    onRender: function (fn) { renderers.push(fn); fn(); }
  };
  renderShared();
  applySky();
  requestAnimationFrame(function () { requestAnimationFrame(function () { world.classList.add('ready'); }); });
  setInterval(function () { if (!doc.hidden) applySky(); }, 60000);
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) applySky(); });
})();
