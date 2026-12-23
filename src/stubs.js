/* Placeholder HoofArt + Sfx following SPEC.md. Only defines what is missing. */
(function () {
  'use strict';
  var W = window;
  if (!W.Sfx) {
    var noop = function () {};
    var muted = false;
    W.Sfx = {
      unlock: noop, setMuted: function (m) { muted = !!m; },
      get muted() { return muted; }, set muted(v) { muted = !!v; },
      loop: noop, stopLoop: noop, nip: noop, chunkDrop: noop, curlRelease: noop,
      stonePop: noop, stoneTug: noop, squelch: noop, flinch: noop, bray: noop,
      ding: noop, layerDone: noop, complete: noop, ui: noop, toolSelect: noop
    };
  }
  if (W.HoofArt) return;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mk(n) { var c = document.createElement('canvas'); c.width = c.height = n; return c; }
  function path(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }
  function shape(cx, cy, ax, ay, n, off) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var t = i / n * Math.PI * 2;
      var heel = (1 - Math.cos(t)) / 2;
      var w = 1 - 0.14 * heel;
      var o = off ? off(t, i) : 0;
      pts.push({ x: cx + (ax * w + o) * Math.sin(t), y: cy - (ay + o) * Math.cos(t) });
    }
    return pts;
  }
  function generate(opts) {
    opts = opts || {};
    var R = rng(opts.seed || 1);
    var og = opts.overgrowth || 0, S = 512, cx = 256, cy = 270;
    var ph = [R() * 6, R() * 6, R() * 6];
    var outline = shape(cx, cy, 150, 165, 120);
    var outer = shape(cx, cy, 150, 165, 120, function (t) {
      var toe = Math.pow((1 + Math.cos(t)) / 2, 1.5);
      return 4 + og * (14 + 46 * toe) * (0.8 + 0.2 * Math.sin(t * 7 + ph[0]) + 0.1 * Math.sin(t * 19 + ph[1]));
    });
    var sole = shape(cx, cy, 122, 136, 120);
    var L = { clean: mk(S), rot: mk(S), deadSole: mk(S), overgrowth: mk(S), roughEdge: mk(S), dirt: mk(S) };
    var c = L.clean.getContext('2d');
    path(c, outline); var g = c.createRadialGradient(cx, cy - 40, 20, cx, cy, 190);
    g.addColorStop(0, '#6b5548'); g.addColorStop(1, '#3a2c25'); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2;
    for (var k = 0; k < 4; k++) { path(c, shape(cx, cy, 146 - k * 6, 161 - k * 6, 120)); c.stroke(); }
    path(c, sole); g = c.createRadialGradient(cx, cy - 30, 10, cx, cy, 150);
    g.addColorStop(0, '#f7eed8'); g.addColorStop(1, '#e2d2b0'); c.fillStyle = g; c.fill();
    c.fillStyle = '#c9a88a'; c.beginPath(); c.moveTo(cx, cy - 70); c.lineTo(cx + 55, cy + 125); c.lineTo(cx - 55, cy + 125); c.closePath(); c.fill();
    c.fillStyle = '#e8d8bf'; c.beginPath(); c.moveTo(cx, cy - 30); c.lineTo(cx + 18, cy + 110); c.lineTo(cx - 18, cy + 110); c.closePath(); c.fill();
    if (opts.rot) {
      c = L.rot.getContext('2d'); c.fillStyle = '#1b1512';
      for (var i = 0; i < 26 * opts.rot + 4; i++) {
        var s = R() < 0.5 ? -1 : 1, u = R();
        var x = cx + s * (20 + 40 * u), y = cy - 50 + 170 * u;
        c.beginPath(); c.arc(x + (R() - 0.5) * 8, y, 5 + R() * 9, 0, 7); c.fill();
      }
    }
    if (opts.deadSole) {
      c = L.deadSole.getContext('2d'); path(c, sole); c.fillStyle = '#cfc6b2'; c.fill();
      c.save(); path(c, sole); c.clip();
      for (i = 0; i < 300; i++) { c.fillStyle = R() < 0.5 ? '#b8ae98' : '#e6dfcd'; c.fillRect(cx - 140 + R() * 280, cy - 150 + R() * 300, 3 + R() * 10, 2 + R() * 5); }
      c.restore();
      if (opts.deadSole < 1) {
        c.globalCompositeOperation = 'destination-out';
        for (i = 0; i < (1 - opts.deadSole) * 40; i++) { c.beginPath(); c.arc(cx - 120 + R() * 240, cy - 130 + R() * 260, 10 + R() * 25, 0, 7); c.fill(); }
      }
    }
    if (og > 0) {
      c = L.overgrowth.getContext('2d'); path(c, outer); c.fillStyle = '#4c3a2e'; c.fill();
      c.strokeStyle = '#2e221b'; c.lineWidth = 1.5;
      for (i = 0; i < 60; i++) { var a = R() * 6.28; c.beginPath(); c.moveTo(cx + Math.sin(a) * 150, cy - Math.cos(a) * 165); c.lineTo(cx + Math.sin(a) * 230, cy - Math.cos(a) * 240); c.stroke(); }
      c.globalCompositeOperation = 'destination-out'; path(c, outline); c.fill();
      c.globalCompositeOperation = 'destination-in'; path(c, outer); c.fill();
      c = L.roughEdge.getContext('2d'); c.fillStyle = '#9c8268';
      var saw = shape(cx, cy, 150, 165, 120, function (t, j) { return j % 2 ? -14 : -4; });
      path(c, outline); c.fill(); c.globalCompositeOperation = 'destination-out'; path(c, saw); c.fill();
    }
    var dirtA = opts.dirt || 0;
    if (dirtA) {
      c = L.dirt.getContext('2d'); c.save(); path(c, outer); c.clip();
      for (i = 0; i < 90 * dirtA + 10; i++) {
        var rr = 20 + R() * 40, dx = (R() - 0.5) * 300 * Math.sqrt(R()), dy = (R() - 0.5) * 330 * Math.sqrt(R());
        c.fillStyle = ['#5a3f26', '#6e4e30', '#4a331f'][i % 3]; c.beginPath(); c.arc(cx + dx, cy + dy, rr, 0, 7); c.fill();
      }
      c.strokeStyle = '#c9a74a'; c.lineWidth = 2;
      for (i = 0; i < 30 * dirtA; i++) { var x0 = cx + (R() - 0.5) * 220, y0 = cy + (R() - 0.5) * 260; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + (R() - 0.5) * 40, y0 + (R() - 0.5) * 40); c.stroke(); }
      c.restore();
    }
    var stones = [];
    for (i = 0; i < (opts.stones || 0); i++) {
      var r = 9 + R() * 6, sp = mk(Math.ceil(2 * r + 4)), sc = sp.getContext('2d');
      g = sc.createRadialGradient(r * 0.7, r * 0.7, 1, r + 2, r + 2, r);
      g.addColorStop(0, '#b9b4aa'); g.addColorStop(1, '#5e5a54'); sc.fillStyle = g;
      sc.beginPath(); sc.arc(r + 2, r + 2, r, 0, 7); sc.fill();
      var side = i % 2 ? 1 : -1;
      stones.push({ x: cx + side * (35 + R() * 25), y: cy - 20 + R() * 120, r: r, sprite: sp });
    }
    return {
      size: S, center: { x: cx, y: cy }, outline: outline, outerOutline: outer, soleOutline: sole, layers: L, stones: stones,
      colors: { dirt: ['#5a3f26', '#6e4e30', '#4a331f', '#8a6a44'], deadSole: ['#d8cfbc', '#c4baa3', '#eee6d4'], overgrowth: ['#4c3a2e', '#5e4838'],
        rot: ['#1b1512', '#2c2420'], rough: ['#b39a80', '#d8c6ae'], horn: ['#4c3a2e'] }
    };
  }
  W.HoofArt = {
    generate: generate,
    drawBackground: function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9b47c'); g.addColorStop(1, '#8a6239');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    },
    drawLegFur: function (ctx, hoof, x, y, s) {
      ctx.fillStyle = '#8c7c70'; ctx.beginPath(); ctx.ellipse(x + 256 * s, y + 70 * s, 120 * s, 40 * s, 0, 0, 7); ctx.fill();
    },
    drawDonkeyHead: function (ctx, x, y, size, st) {
      st = st || {}; var col = { grey: '#9a948c', brown: '#8a6446', cream: '#e3d3b6', black: '#3b3633' }[st.coat] || '#9a948c';
      var m = st.mood == null ? 0.5 : st.mood, r = size * 0.32;
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = col;
      for (var s = -1; s <= 1; s += 2) { ctx.save(); ctx.rotate(s * (0.9 - m * 0.6)); ctx.beginPath(); ctx.ellipse(0, -r * 1.5, r * 0.3, r * 0.9, 0, 0, 7); ctx.fill(); ctx.restore(); }
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 1.1, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#efe6da'; ctx.beginPath(); ctx.ellipse(0, r * 0.6, r * 0.7, r * 0.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#222'; var bl = 1 - (st.blink || 0);
      ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.2, r * 0.12, r * 0.14 * bl + 0.5, 0, 0, 7); ctx.ellipse(r * 0.4, -r * 0.2, r * 0.12, r * 0.14 * bl + 0.5, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, r * 0.55 - (m - 0.5) * r * 0.3, r * 0.25, 0.2 * Math.PI, 0.8 * Math.PI, m < 0.4); ctx.stroke();
      ctx.restore();
    },
    drawToolIcon: function (ctx, tool, x, y, size, active) {
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = active ? '#fff3d6' : '#c9b79a';
      ctx.font = 'bold ' + Math.round(size * 0.42) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText({ brush: 'B', pick: 'P', nippers: 'N', knife: 'K', rasp: 'R' }[tool] || '?', 0, 0); ctx.restore();
    },
    drawTool: function (ctx, tool, x, y, angle, scale, st) {
      ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
      ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(10, 90); ctx.stroke();
      ctx.strokeStyle = '#ccc'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2, 12); ctx.stroke();
      ctx.restore();
    }
  };
})();
