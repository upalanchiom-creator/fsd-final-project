(function () {
  'use strict';
  var D = window.RS_DATA || [];                 // [id, date, time, location, weather, severity]
  var NS = 'http://www.w3.org/2000/svg';
  var SEV = ['Minor', 'Serious', 'Fatal'];
  var COL = { Minor: '#2dd4bf', Serious: '#ffb020', Fatal: '#ff5d5d' };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- theme ---------- */
  var root = document.documentElement;
  try { var saved = localStorage.getItem('rs-theme'); if (saved) root.setAttribute('data-theme', saved); } catch (e) {}
  var themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('rs-theme', next); } catch (e) {}
  });

  /* ---------- mobile menu ---------- */
  var menuBtn = $('#menuBtn'), nav = $('nav[aria-label=Main]');
  if (menuBtn && nav) menuBtn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open);
  });

  /* ---------- counters ---------- */
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-count]').forEach(function (el) {
    var end = +el.getAttribute('data-count'), suf = el.getAttribute('data-suf') || '', t0 = null;
    if (reduce) { el.textContent = end.toLocaleString() + suf; return; }
    (function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min((t - t0) / 900, 1);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))).toLocaleString() + suf;
      if (p < 1) requestAnimationFrame(step);
    })(performance.now());
  });

  /* ---------- tooltip ---------- */
  var tip = $('#tip');
  function showTip(e) {
    var t = e.target.closest && e.target.closest('[data-t]');
    if (!t || !tip) { if (tip) tip.classList.remove('on'); return; }
    tip.textContent = t.getAttribute('data-t');
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 250) + 'px';
    tip.style.top = (e.clientY + 14) + 'px';
    tip.classList.add('on');
  }
  document.addEventListener('mousemove', showTip);
  document.addEventListener('click', showTip);
  document.addEventListener('mouseout', function (e) { if (tip && !e.relatedTarget) tip.classList.remove('on'); });

  /* ---------- helpers ---------- */
  function count(fn) { var o = {}; D.forEach(function (r) { var k = fn(r); o[k] = (o[k] || 0) + 1; }); return o; }
  function el(parent, name, attrs, text) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    parent.appendChild(n); return n;
  }
  function setup(id, h) { var s = $('#' + id); if (!s) return null; s.setAttribute('viewBox', '0 0 800 ' + h); s.innerHTML = ''; return s; }
  var LX = 150, RX = 720;

  // horizontal bar chart: items = [{label, v, color, tip, text}]
  function hbar(id, items, max) {
    var row = 38, svg = setup(id, items.length * row + 20); if (!svg) return;
    max = max || Math.max.apply(null, items.map(function (i) { return i.v; }));
    items.forEach(function (it, i) {
      var y = 10 + i * row, w = Math.max(2, (RX - LX - 60) * it.v / max);
      el(svg, 'text', { x: LX - 10, y: y + 20, 'text-anchor': 'end' }, it.label);
      el(svg, 'rect', { x: LX, y: y + 4, width: w, height: 24, rx: 5, fill: it.color, 'data-t': it.tip });
      el(svg, 'text', { x: LX + w + 8, y: y + 21, style: 'font-weight:700' }, it.text);
    });
  }

  /* ---------- charts ---------- */
  function drawCharts() {
    if (!$('#cSev') || !D.length) return;
    var n = D.length, sev = count(function (r) { return r[5]; });
    hbar('cSev', SEV.map(function (s) {
      return { label: s, v: sev[s], color: COL[s], text: sev[s] + ' (' + (sev[s] * 100 / n).toFixed(1) + '%)', tip: s + ': ' + sev[s] + ' accidents' };
    }));

    // location x severity (stacked)
    var locT = count(function (r) { return r[3]; });
    var locs = Object.keys(locT).sort(function (a, b) { return locT[b] - locT[a]; });
    var cross = {}; D.forEach(function (r) { var k = r[3] + '|' + r[5]; cross[k] = (cross[k] || 0) + 1; });
    var svg = setup('cLoc', locs.length * 36 + 60), max = locT[locs[0]], scale = (RX - LX - 40) / max;
    SEV.forEach(function (s, i) {
      el(svg, 'rect', { x: LX + i * 110, y: 8, width: 14, height: 14, rx: 3, fill: COL[s] });
      el(svg, 'text', { x: LX + i * 110 + 20, y: 20 }, s);
    });
    locs.forEach(function (l, i) {
      var y = 40 + i * 36, x = LX;
      el(svg, 'text', { x: LX - 10, y: y + 18, 'text-anchor': 'end' }, l);
      SEV.forEach(function (s) {
        var v = cross[l + '|' + s] || 0, w = v * scale;
        el(svg, 'rect', { x: x, y: y + 2, width: w, height: 22, fill: COL[s], 'data-t': l + ' · ' + s + ': ' + v });
        x += w;
      });
      el(svg, 'text', { x: x + 8, y: y + 19, style: 'font-weight:700' }, locT[l]);
    });

    // fatal share by location
    var rate = locs.map(function (l) { return { l: l, p: 100 * (cross[l + '|Fatal'] || 0) / locT[l], f: cross[l + '|Fatal'] || 0, t: locT[l] }; })
      .sort(function (a, b) { return b.p - a.p; });
    hbar('cRate', rate.map(function (r, i) {
      return { label: r.l, v: r.p, color: i === 0 ? COL.Fatal : '#a78bfa', text: r.p.toFixed(1) + '%',
        tip: r.l + ': ' + r.f + ' fatal of ' + r.t + ' accidents' };
    }));

    // hour of day (columns)
    var hrs = count(function (r) { return +r[2].slice(0, 2); });
    var H = 300, bw = (760 - 40) / 24, hmax = 0, h;
    for (h = 0; h < 24; h++) hmax = Math.max(hmax, hrs[h] || 0);
    svg = setup('cHr', H);
    [0, .25, .5, .75, 1].forEach(function (f) {
      var y = 250 - f * 210;
      el(svg, 'line', { x1: 40, x2: 770, y1: y, y2: y, class: 'gl' });
      el(svg, 'text', { x: 32, y: y + 4, 'text-anchor': 'end', class: 'ax' }, Math.round(hmax * f));
    });
    for (h = 0; h < 24; h++) {
      var v = hrs[h] || 0, bh = 210 * v / hmax, x = 44 + h * bw;
      el(svg, 'rect', { x: x, y: 250 - bh, width: bw - 5, height: bh, rx: 3, fill: v > hmax * .8 ? COL.Fatal : COL.Serious,
        'data-t': (h < 10 ? '0' : '') + h + ':00 – ' + v + ' accidents' });
      el(svg, 'text', { x: x + (bw - 5) / 2, y: 268, 'text-anchor': 'middle', class: 'ax' }, h);
    }
    el(svg, 'text', { x: 405, y: 292, 'text-anchor': 'middle', class: 'ax' }, 'Hour of day (24 h)');

    // month (line)
    var mo = count(function (r) { return +r[1].slice(5, 7); }), M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
    var mmax = 0, mmin = 1e9, m; for (m = 1; m <= 12; m++) { mmax = Math.max(mmax, mo[m]); mmin = Math.min(mmin, mo[m]); }
    svg = setup('cMo', 300);
    var lo = Math.floor(mmin / 10) * 10 - 10, hi = Math.ceil(mmax / 10) * 10 + 10;
    function py(v) { return 250 - 210 * (v - lo) / (hi - lo); }
    for (var g = lo; g <= hi; g += 20) {
      el(svg, 'line', { x1: 50, x2: 770, y1: py(g), y2: py(g), class: 'gl' });
      el(svg, 'text', { x: 42, y: py(g) + 4, 'text-anchor': 'end', class: 'ax' }, g);
    }
    var pts = []; for (m = 1; m <= 12; m++) pts.push([70 + (m - 1) * 62, py(mo[m])]);
    el(svg, 'polyline', { points: pts.map(function (p) { return p.join(','); }).join(' '), fill: 'none', stroke: COL.Serious, 'stroke-width': 3 });
    pts.forEach(function (p, i) {
      var v = mo[i + 1], hot = v === mmax || v === mmin;
      el(svg, 'circle', { cx: p[0], cy: p[1], r: hot ? 7 : 5, fill: v === mmax ? COL.Fatal : v === mmin ? COL.Minor : COL.Serious, 'data-t': M[i] + ' 2025: ' + v + ' accidents' });
      el(svg, 'text', { x: p[0], y: p[1] - 12, 'text-anchor': 'middle', style: 'font-size:12px;font-weight:700' }, v);
      el(svg, 'text', { x: p[0], y: 272, 'text-anchor': 'middle', class: 'ax' }, M[i]);
    });

    // fatal share by weather
    var wT = count(function (r) { return r[4]; }), wF = {};
    D.forEach(function (r) { if (r[5] === 'Fatal') wF[r[4]] = (wF[r[4]] || 0) + 1; });
    var ws = Object.keys(wT).sort(function (a, b) { return wF[b] / wT[b] - wF[a] / wT[a]; });
    hbar('cWea', ws.map(function (w, i) {
      var p = 100 * wF[w] / wT[w];
      return { label: w + ' (n=' + wT[w] + ')', v: p, color: i === 0 ? COL.Fatal : '#a78bfa', text: p.toFixed(1) + '%',
        tip: w + ': ' + wF[w] + ' fatal of ' + wT[w] + ' accidents' };
    }));
  }

  /* ---------- analysis tabs ---------- */
  $$('.tabs button').forEach(function (b) {
    b.setAttribute('aria-selected', b.classList.contains('on'));
    b.addEventListener('click', function () {
      $$('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
      $$('.pane').forEach(function (p) { p.hidden = p.id !== b.getAttribute('data-p'); });
    });
  });

  /* ---------- database: table ---------- */
  var tb = $('#tb');
  if (tb && D.length) {
    var PS = 15, page = 0, sortCol = 0, sortDir = 1, rows = D.slice();
    var fL = $('#fL'), fW = $('#fW'), fS = $('#fS'), qS = $('#qS');
    function uniq(i) { var u = {}; D.forEach(function (r) { u[r[i]] = 1; }); return Object.keys(u).sort(); }
    uniq(3).forEach(function (v) { fL.add(new Option(v, v)); });
    uniq(4).forEach(function (v) { fW.add(new Option(v, v)); });
    function apply() {
      var q = qS.value.trim().toLowerCase();
      rows = D.filter(function (r) {
        return (!fL.value || r[3] === fL.value) && (!fW.value || r[4] === fW.value) && (!fS.value || r[5] === fS.value) &&
          (!q || r.join(' ').toLowerCase().indexOf(q) > -1);
      });
      rows.sort(function (a, b) { return a[sortCol] < b[sortCol] ? -sortDir : a[sortCol] > b[sortCol] ? sortDir : 0; });
      render();
    }
    function render() {
      var pages = Math.max(1, Math.ceil(rows.length / PS));
      page = Math.min(page, pages - 1);
      tb.innerHTML = '';
      rows.slice(page * PS, page * PS + PS).forEach(function (r) {
        var tr = tb.insertRow();
        r.forEach(function (c) { tr.insertCell().textContent = c; });
      });
      if (!rows.length) tb.insertRow().insertCell().textContent = 'No matching records.';
      $('#info').textContent = rows.length + ' records · page ' + (page + 1) + ' of ' + pages;
      $('#pv').disabled = page === 0; $('#nx').disabled = page >= pages - 1;
    }
    [qS, fL, fW, fS].forEach(function (c) { c.addEventListener('input', function () { page = 0; apply(); }); });
    $('#pv').addEventListener('click', function () { page--; render(); });
    $('#nx').addEventListener('click', function () { page++; render(); });
    $('#rst').addEventListener('click', function () { qS.value = fL.value = fW.value = fS.value = ''; sortCol = 0; sortDir = 1; page = 0; apply(); });
    $$('th.sortable').forEach(function (th, i) {
      th.addEventListener('click', function () { sortDir = sortCol === i ? -sortDir : 1; sortCol = i; apply(); });
    });
    apply();
  }

  /* ---------- database: query toggles ---------- */
  $$('.qt').forEach(function (b) {
    b.addEventListener('click', function () {
      var card = b.closest('.q'), open = card.classList.toggle('open');
      b.setAttribute('aria-expanded', open);
      b.textContent = open ? 'Hide query & output' : 'Show query & output';
    });
  });
  var qAll = $('#qAll');
  if (qAll) qAll.addEventListener('click', function () {
    var cards = $$('.q'), allOpen = cards.every(function (c) { return c.classList.contains('open'); });
    cards.forEach(function (c) {
      c.classList.toggle('open', !allOpen);
      var b = $('.qt', c); b.setAttribute('aria-expanded', !allOpen); b.textContent = allOpen ? 'Show query & output' : 'Hide query & output';
    });
    qAll.textContent = allOpen ? 'Expand all' : 'Collapse all';
  });

  /* ---------- feedback form (front-end validation only) ---------- */
  var fb = $('#fb');
  if (fb) fb.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#fn').value.trim(), mail = $('#fe').value.trim(), msg = $('#fm').value.trim(), out = $('#fo'), err = '';
    if (name.length < 2) err = 'Please enter your name.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) err = 'Please enter a valid email.';
    else if (msg.length < 10) err = 'Message needs at least 10 characters.';
    out.className = err ? 'err' : 'ok';
    out.textContent = err || 'Thanks, ' + name + '! Your feedback was recorded locally (demo form, nothing is sent).';
    if (!err) fb.reset();
  });

  drawCharts();
})();
