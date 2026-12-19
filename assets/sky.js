/* ==========================================================================
   The moon and the sun (moon.html, sun.html + .da.html), drawn into <main>.
   - moon: tonight's moon, the month's eight phases with tonight's ringed,
     the next phases and the moonlight of the next 30 days. Phase times
     after Meeus (Astronomical Algorithms, ch. 49), to about a minute.
   - sun: the next golden hour, today's light as a 24-hour ribbon, today's
     blue and golden hours, sunrise and sunset, and tomorrow's. NOAA's
     approximation, to about a minute. For Copenhagen, or for where you are
     if you ask: worked out here, the place is never sent anywhere.
   Both began as iPhone widgets. Redrawn every minute and on a language change.
   ========================================================================== */
(function () {
  'use strict';

  var W = window.World;
  var doc = document;
  var main = doc.getElementById('main');
  if (!W || !main) return;
  var kind = main.getAttribute('data-page');
  if (kind !== 'moon' && kind !== 'sun') return;
  var U = W.U, fmt = W.fmt;

  var DAY = 86400000, R = Math.PI / 180, SVGNS = 'http://www.w3.org/2000/svg';
  var GOLD = '#f2b24c', BLUE = '#5b7fe0', LIT = '#f4ebd0', SHADE = '#262c3d';

  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.appendChild(typeof text === 'string' ? W.rv(text) : text);
    return e;
  }
  function svg(tag, attrs) {
    var e = doc.createElementNS(SVGNS, tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    return e;
  }

  /* ------------------------------------------------------------------ dates and times */
  var FORMATS = {};
  function format(opts, zone) {
    var loc = W.latin() === 'da' ? 'da-DK' : 'en-GB', key = loc + (zone || '') + JSON.stringify(opts);
    if (!FORMATS[key]) {
      var o = {}; for (var k in opts) o[k] = opts[k];
      if (zone) o.timeZone = zone;
      FORMATS[key] = new Intl.DateTimeFormat(loc, o);
    }
    return FORMATS[key];
  }
  function parts(ms, zone) {
    var p = {};
    format({ year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }, zone)
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
    return p;
  }
  // the calendar day of an instant where it is seen, as days since 1 Jan 1970
  function dayOf(ms, zone) { var p = parts(ms, zone); return Date.UTC(p.year, p.month - 1, p.day) / DAY; }
  // the instant the day began there (to the second; a day with a clock change is taken as 24 h)
  function midnight(ms, zone) { var p = parts(ms, zone); return ms - ((p.hour * 60 + p.minute) * 60 + p.second) * 1000 - ms % 1000; }
  function clock(ms, zone) { return format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, zone).format(new Date(ms)); }
  function date(ms, zone) { return format({ weekday: 'short', day: 'numeric', month: 'short' }, zone).format(new Date(ms)); }
  function sayIn(n) { var u = U(); return n === 0 ? u.today : n === 1 ? u.tomorrow : fmt(u.inDays, { n: n }); }

  /* ------------------------------------------------------------------ the moon */
  var MOON_0 = 10962.76, MOON_MONTH = 29.530588861;
  // the instant of phase k: lunations since January 2000 in steps of 1/4 (new, first quarter, full, last quarter)
  function moonPhase(k) {
    var T = k / 1236.85, E = 1 - 0.002516 * T, q = Math.round(((k % 1) + 1) % 1 * 4), s = Math.sin, c = Math.cos;
    var M = (2.5534 + 29.1053567 * k) * R, A = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * R,
      F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T) * R, O = (124.7746 - 1.56375588 * k) * R;
    var fix = q % 2 === 0
      ? (q ? -0.40614 : -0.4072) * s(A) + (q ? 0.17302 : 0.17241) * E * s(M) + (q ? 0.01614 : 0.01608) * s(2 * A) + (q ? 0.01043 : 0.01039) * s(2 * F)
        + (q ? 0.00734 : 0.00739) * E * s(A - M) - (q ? 0.00515 : 0.00514) * E * s(A + M) + (q ? 0.00209 : 0.00208) * E * E * s(2 * M)
        - 0.00111 * s(A - 2 * F) - 0.00057 * s(A + 2 * F) + 0.00056 * E * s(2 * A + M) - 0.00042 * s(3 * A) + 0.00042 * E * s(M + 2 * F)
        + 0.00038 * E * s(M - 2 * F) - 0.00024 * E * s(2 * A - M) - 0.00017 * s(O)
      : -0.62801 * s(A) + 0.17172 * E * s(M) - 0.01183 * E * s(A + M) + 0.00862 * s(2 * A) + 0.00804 * s(2 * F) + 0.00454 * E * s(A - M)
        + 0.00204 * E * E * s(2 * M) - 0.0018 * s(A - 2 * F) - 0.0007 * s(A + 2 * F) - 0.0004 * s(3 * A) - 0.00034 * E * s(2 * A - M)
        + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F) - 0.00028 * E * E * s(A + 2 * M) + 0.00027 * E * s(2 * A + M) - 0.00017 * s(O)
        + (q === 1 ? 1 : -1) * (0.00306 - 0.00038 * E * c(M) + 0.00026 * c(A));
    return (2451550.09766 + 29.530588861 * k + 0.00015437 * T * T + fix - 2440587.5) * DAY - 70000;
  }
  // the next n main phases after `now`: {at, i}, i the phase's place in U().phases (0 new, 2, 4 full, 6)
  function nextPhases(now, n) {
    var k = Math.floor((now / DAY - MOON_0) / MOON_MONTH * 4) / 4 - 0.5, out = [];
    while (moonPhase(k) <= now) k += 0.25;
    for (var j = 0; j < n; j++) out.push({ at: moonPhase(k + j / 4), i: Math.round((((k + j / 4) % 1) + 1) % 1 * 4) % 4 * 2 });
    return out;
  }
  // the moon at `now`: turn (0 new, .5 full), the share that is lit, waxing or not, and its phase
  function moonAt(now, zone) {
    var next = nextPhases(now, 1)[0], q = next.i / 2;
    var k = Math.round((next.at / DAY - MOON_0) / MOON_MONTH * 4) / 4, before = moonPhase(k - 0.25);
    var turn = (((q - 1 + (now - before) / (next.at - before)) / 4) % 1 + 1) % 1, today = dayOf(now, zone);
    var i = dayOf(next.at, zone) === today ? next.i : dayOf(before, zone) === today ? (q + 3) % 4 * 2 : Math.floor(turn * 4) * 2 + 1;
    return { turn: turn, lit: (1 - Math.cos(turn * 2 * Math.PI)) / 2, waxing: turn < 0.5, i: i };
  }
  // a disc d across: the dark moon, with its lit part (the outer half and the terminator, mirrored when waning)
  function moonDisc(d, lit, waxing, fade) {
    var c = 0.276, t = (1 - 2 * Math.min(1, Math.max(0, lit))) * 0.5;
    function x(v) { return ((waxing ? v : 1 - v) * d).toFixed(2); }
    function y(v) { return (v * d).toFixed(2); }
    var p = 'M' + x(0.5) + ' 0C' + x(0.5 + c) + ' 0 ' + x(1) + ' ' + y(0.5 - c) + ' ' + x(1) + ' ' + y(0.5)
      + 'C' + x(1) + ' ' + y(0.5 + c) + ' ' + x(0.5 + c) + ' ' + y(1) + ' ' + x(0.5) + ' ' + y(1)
      + 'C' + x(0.5 + t * 0.5523) + ' ' + y(1) + ' ' + x(0.5 + t) + ' ' + y(0.5 + c) + ' ' + x(0.5 + t) + ' ' + y(0.5)
      + 'C' + x(0.5 + t) + ' ' + y(0.5 - c) + ' ' + x(0.5 + t * 0.5523) + ' 0 ' + x(0.5) + ' 0Z';
    var s = svg('svg', { viewBox: '0 0 ' + d + ' ' + d, width: d, height: d, 'aria-hidden': 'true', focusable: 'false' });
    s.appendChild(svg('circle', { cx: d / 2, cy: d / 2, r: d / 2, fill: SHADE }));
    s.appendChild(svg('path', { d: p, fill: LIT, 'fill-opacity': fade ? 0.6 : null }));
    return s;
  }

  function renderMoon(box, now) {
    var u = U(), m = moonAt(now), at = Math.round(m.turn * 8) % 8;

    var top = el('section', 'sky-panel sky-wide sky-tonight');
    var disc = moonDisc(132, m.lit, m.waxing); disc.setAttribute('class', 'sky-disc');
    var txt = el('div', 'sky-tonight-text');
    txt.appendChild(el('p', 'sky-label', u.tonight));
    txt.appendChild(el('h2', 'sky-big', u.phases[m.i]));
    txt.appendChild(el('p', 'sky-sub', fmt(u.lit, { p: Math.round(m.lit * 100) })));
    top.appendChild(disc); top.appendChild(txt);
    var row = el('div', 'sky-row8');
    row.setAttribute('role', 'img'); row.setAttribute('aria-label', u.month + '. ' + fmt(u.phaseOf, { n: at + 1 }));
    for (var j = 0; j < 8; j++) {
      var turn = j / 8, cell = el('span', j === at ? 'now' : '');
      cell.appendChild(moonDisc(26, (1 - Math.cos(turn * 2 * Math.PI)) / 2, turn < 0.5, j !== at));
      row.appendChild(cell);
    }
    top.appendChild(row);
    box.appendChild(top);

    var next = el('section', 'sky-panel sky-wide');
    next.appendChild(el('h2', 'sky-h', u.nextPhases));
    var list = el('ol', 'sky-list');
    nextPhases(now, 8).forEach(function (p) {
      var n = dayOf(p.at) - dayOf(now), li = el('li', n <= 2 ? 'soon' : '');
      li.appendChild(moonDisc(22, p.i === 4 ? 1 : p.i === 0 ? 0 : 0.5, p.i !== 6));
      li.appendChild(el('span', 'sky-name', u.phases[p.i]));
      var when = el('span', 'sky-when'); when.textContent = date(p.at) + ', ' + clock(p.at) + ' · ' + sayIn(n);
      li.appendChild(when);
      list.appendChild(li);
    });
    next.appendChild(list);
    box.appendChild(next);

    // the share lit at this hour on each of the next 30 days
    var chart = el('section', 'sky-panel sky-wide sky-chart');
    chart.appendChild(el('h2', 'sky-h', u.moonlight));
    var w = 300, h = 96, pts = [];
    for (var d = 0; d < 30; d++) pts.push([d / 29 * w, h - 6 - moonAt(now + d * DAY).lit * (h - 12)]);
    var line = pts.map(function (p, k) { return (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
    var s = svg('svg', { viewBox: '0 0 ' + w + ' ' + h, preserveAspectRatio: 'none', role: 'img', 'aria-label': u.moonlight });
    s.appendChild(svg('path', { d: line + 'L' + w + ' ' + h + 'L0 ' + h + 'Z', fill: '#f4d58d', 'fill-opacity': 0.16 }));
    s.appendChild(svg('path', { d: line, fill: 'none', stroke: '#f4d58d', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
    var plot = el('div', 'sky-plot'), dot = el('span', 'sky-chart-dot');
    dot.style.top = (pts[0][1] / h * 100) + '%';
    plot.appendChild(s); plot.appendChild(dot);
    chart.appendChild(plot);
    var axis = el('div', 'sky-axis');
    axis.appendChild(el('span', '', u.today)); axis.appendChild(el('span', '', u.in30));
    chart.appendChild(axis);
    box.appendChild(chart);
  }

  /* ------------------------------------------------------------------ the sun */
  var CPH = { lat: 55.68, lon: 12.57, zone: 'Europe/Copenhagen', here: false };
  var place = CPH, status = '';
  // for calendar day `day`: the instant the sun stands at h degrees, rising (side -1) or setting (+1); null if it never does
  function sunAt(day, lat, lon, h, side) {
    var g = 2 * Math.PI / 365 * (day - Date.UTC(new Date(day * DAY).getUTCFullYear(), 0, 1) / DAY);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var d = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
      - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var c = (Math.sin(h * R) - Math.sin(lat * R) * Math.sin(d)) / (Math.cos(lat * R) * Math.cos(d));
    if (c < -1 || c > 1) return null;
    return day * DAY + (720 - 4 * lon - eq + side * 4 * Math.acos(c) / R) * 60000;
  }
  // blue hour: the sun 6 to 4 degrees below the horizon; golden hour: 4 below to 6 above; sunrise and sunset at -0.833
  function dayPlan(day, p) {
    function at(h, side) { return sunAt(day, p.lat, p.lon, h, side); }
    var rise = at(-0.833, -1), set = at(-0.833, 1);
    if (rise == null || set == null) return null;
    var noon = (rise + set) / 2, up6 = at(6, -1), down6 = at(6, 1);
    return { rise: rise, set: set, events: [
      { kind: 'blue', from: at(-6, -1), to: at(-4, -1) }, { kind: 'golden', from: at(-4, -1), to: up6 == null ? noon : up6 },
      { kind: 'golden', from: down6 == null ? noon : down6, to: at(-4, 1) }, { kind: 'blue', from: at(-4, 1), to: at(-6, 1) }
    ].filter(function (e) { return e.from != null && e.to != null; }) };
  }
  function dur(ms) {
    var m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60);
    return h ? fmt(U().dur, { h: h, m: m % 60 }) : fmt(U().durMin, { m: m });
  }
  function first(list, test) { for (var k = 0; k < list.length; k++) if (test(list[k])) return list[k]; return null; }

  var bar = null;
  function renderBar() {
    var u = U();
    if (!bar) {
      bar = el('div', 'sky-bar');
      bar.innerHTML = '<span class="sky-place"></span><button class="sky-btn" type="button"></button><span class="sky-status" aria-live="polite"></span><span class="sky-note"></span>';
      bar.querySelector('button').addEventListener('click', function () {
        if (place.here) { place = CPH; status = ''; render(); return; }
        if (!navigator.geolocation) { status = U().locError; renderBar(); return; }
        status = U().finding; renderBar();
        navigator.geolocation.getCurrentPosition(function (pos) {
          place = { lat: Math.round(pos.coords.latitude * 100) / 100, lon: Math.round(pos.coords.longitude * 100) / 100, here: true };
          status = ''; render();
        }, function () { status = U().locError; renderBar(); }, { maximumAge: 3600000, timeout: 20000 });
      });
    }
    var q = function (s) { return bar.querySelector(s); };
    q('.sky-place').textContent = place.here ? u.here : u.cph;
    q('.sky-btn').textContent = place.here ? u.useCph : u.useHere;
    q('.sky-status').textContent = status;
    q('.sky-note').textContent = u.privacy;
    return bar;
  }

  function renderSun(box, now) {
    var u = U(), zone = place.zone, today = dayOf(now, zone);
    var plan = dayPlan(today, place), tomorrow = dayPlan(today + 1, place);
    if (!plan) { var none = el('section', 'sky-panel sky-wide'); none.appendChild(el('p', 'sky-sub', u.noSun)); box.appendChild(none); return; }
    function span(e) { return clock(e.from, zone) + '–' + clock(e.to, zone); }

    var all = plan.events.map(function (e) { return { e: e, day: 0 }; })
      .concat(tomorrow ? tomorrow.events.map(function (e) { return { e: e, day: 1 }; }) : []);
    var next = first(all, function (x) { return x.e.kind === 'golden' && x.e.to > now; });
    var live = next && next.e.from <= now;

    var top = el('section', 'sky-panel sky-wide sky-golden');
    top.appendChild(el('p', 'sky-label', !next ? u.nextGolden : live ? u.goldenNow : next.day ? u.goldenTomorrow : u.nextGolden));
    var big = el('h2', 'sky-big'); big.textContent = next ? span(next.e) : '–'; top.appendChild(big);
    var sub = el('p', 'sky-sub');
    sub.textContent = next ? fmt(live ? u.endsIn : u.startsIn, { t: dur((live ? next.e.to : next.e.from) - now) }) : '';
    top.appendChild(sub);

    // today's 24 hours: night faint, blue hours blue, golden hours amber, day pale, a white tick at now
    var start = midnight(now, zone), cuts = [[start, 'night']];
    function add(ms, k) { if (ms != null) cuts.push([ms, k]); }
    var ev = plan.events;
    var b1 = first(ev, function (e) { return e.kind === 'blue' && e.to < plan.rise; }), g1 = first(ev, function (e) { return e.kind === 'golden' && e.from < plan.rise; });
    var g2 = first(ev, function (e) { return e.kind === 'golden' && e.to > plan.set; }), b2 = first(ev, function (e) { return e.kind === 'blue' && e.from > plan.set; });
    add(b1 && b1.from, 'blue'); add(g1 ? g1.from : plan.rise, 'golden'); add(g1 && g1.to, 'day'); add(g2 && g2.from, 'golden');
    add(g2 ? g2.to : plan.set, b2 ? 'blue' : 'night'); add(b2 && b2.to, 'night');
    cuts.sort(function (a, b) { return a[0] - b[0]; });
    function clamp(ms) { return Math.min(start + DAY, Math.max(start, ms)); }
    var rib = el('div', 'sky-ribbon');
    rib.setAttribute('role', 'img');
    rib.setAttribute('aria-label', u.ribbon + ': ' + u.sunrise + ' ' + clock(plan.rise, zone) + ', ' + u.sunset + ' ' + clock(plan.set, zone));
    cuts.forEach(function (c, k) {
      var end = k + 1 < cuts.length ? cuts[k + 1][0] : start + DAY, seg = el('i', 'k-' + c[1]);
      seg.style.width = ((clamp(end) - clamp(c[0])) / DAY * 100) + '%';
      rib.appendChild(seg);
    });
    var tick = el('b', 'sky-tick'); tick.style.left = 'calc(' + ((now - start) / DAY * 100) + '% - 1.5px)';
    rib.appendChild(tick);
    top.appendChild(rib);
    var axis = el('div', 'sky-axis');
    ['00', '06', '12', '18', '24'].forEach(function (s) { var t = el('span'); t.textContent = s; axis.appendChild(t); });
    top.appendChild(axis);
    box.appendChild(top);

    var day = el('section', 'sky-panel');
    day.appendChild(el('h2', 'sky-h', u.todayTitle));
    var list = el('ol', 'sky-list');
    ev.concat([{ kind: 'sun', name: 'sunrise', from: plan.rise }, { kind: 'sun', name: 'sunset', from: plan.set }])
      .sort(function (a, b) { return a.from - b.from; })
      .forEach(function (e) {
        var li = el('li', (e.to || e.from) < now ? 'past' : '');
        var dot = el('span', 'sky-dot k-' + e.kind); li.appendChild(dot);
        li.appendChild(el('span', 'sky-name', e.kind === 'sun' ? u[e.name] : u[e.kind]));
        var when = el('span', 'sky-when'); when.textContent = e.to ? span(e) : clock(e.from, zone);
        li.appendChild(when);
        list.appendChild(li);
      });
    day.appendChild(list);
    box.appendChild(day);

    var tom = el('section', 'sky-panel');
    tom.appendChild(el('h2', 'sky-h', u.tomorrowTitle));
    if (tomorrow) {
      var golden = tomorrow.events.filter(function (e) { return e.kind === 'golden'; }).map(span).join(' · ');
      var len = Math.round((plan.set - plan.rise) / 60000), dl = Math.round((tomorrow.set - tomorrow.rise) / 60000) - len;
      var p1 = el('p', 'sky-line'); p1.textContent = fmt(u.goldenTimes, { t: golden }); tom.appendChild(p1);
      var p2 = el('p', 'sky-line');
      p2.textContent = fmt(u.daylight, { h: Math.floor(len / 60), m: len % 60, d: (dl > 0 ? '+' : dl < 0 ? '−' : '±') + Math.abs(dl) });
      tom.appendChild(p2);
      var p3 = el('p', 'sky-line');
      p3.textContent = u.sunrise + ' ' + clock(tomorrow.rise, zone) + ' · ' + u.sunset + ' ' + clock(tomorrow.set, zone);
      tom.appendChild(p3);
    }
    box.appendChild(tom);
  }

  /* ------------------------------------------------------------------ start */
  var panels = el('div', 'sky-panels');
  function render() {
    var now = Date.now();
    if (kind === 'sun' && !bar) main.appendChild(renderBar());
    else if (kind === 'sun') renderBar();
    panels.textContent = '';
    if (kind === 'moon') renderMoon(panels, now); else renderSun(panels, now);
    if (!panels.parentNode) main.appendChild(panels);
  }
  W.onRender(function () { FORMATS = {}; render(); });
  setInterval(function () { if (!doc.hidden) render(); }, 60000);
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) render(); });
})();
