/* 修驴蹄 — game core. Attaches window.Game. Uses window.HoofArt and window.Sfx (see SPEC.md). */
(function () {
  'use strict';
  var W = window;
  var HS = 512;                 // hoof space size
  var G = 64, CELL = 8, SAMP = 2, CELLMAX = 16 * 255; // progress grid (64x64 cells, 4x4 samples each)
  var DONE_T = 0.965;           // raw removal fraction that counts as a finished layer
  var RES_A = 0.06;             // cells whose avg alpha falls below this count as cleared
  var PIX_MIN = 24;             // pixels with alpha below this are ignored (anti-aliased fringe)
  var TIP_OFF = 60;             // tool tip drawn this many css px above the finger
  var MAXP = 420;               // particle cap
  var FONT = '"PingFang SC","Hiragino Sans GB","Heiti SC","Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif';
  var SAVE_KEY = 'donkeyHoof.save.v1';

  var TOOLS = ['brush', 'pick', 'nippers', 'knife', 'rasp'];
  var TOOL_NAMES = { brush: '刷子', pick: '蹄钩', nippers: '蹄钳', knife: '修蹄刀', rasp: '锉刀' };
  var WORK = ['dirt', 'overgrowth', 'roughEdge', 'deadSole', 'rot'];
  var STACK = ['clean', 'rot', 'deadSole', 'overgrowth', 'roughEdge', 'dirt'];
  var LAYER_NAMES = { dirt: '泥巴', overgrowth: '蹄壁', roughEdge: '毛刺', deadSole: '死蹄底', rot: '烂蹄叉' };
  var LAYER_TINT = { dirt: '#8a5a32', overgrowth: '#5b4330', roughEdge: '#c9a77e', deadSole: '#e6dcc4', rot: '#2a2220' };
  var COAT_COL = { grey: '#9b958d', brown: '#8a6446', cream: '#e3d3b6', black: '#3d3836' };

  // ---- 12 handmade levels -------------------------------------------------
  var LEVELS = [
    { name: '小灰', coat: 'grey', horn: 'dark', seed: 1101, dirt: 0.55, stones: 1, tools: ['brush', 'pick'], layers: ['dirt'],
      hint: '先用刷子刷掉泥巴，再用蹄钩把石子拽出来' },
    { name: '豆豆', coat: 'brown', horn: 'light', seed: 2207, dirt: 0.6, deadSole: 0.55, stones: 1, tools: ['brush', 'pick', 'knife'], layers: ['dirt', 'deadSole'],
      hint: '新工具·修蹄刀：削掉发白的死蹄底，会卷出刨花' },
    { name: '奶糖', coat: 'cream', horn: 'light', seed: 3313, dirt: 0.5, deadSole: 0.5, overgrowth: 0.35, stones: 1, tools: ['brush', 'pick', 'nippers', 'knife'], layers: ['dirt', 'deadSole', 'overgrowth'],
      hint: '新工具·蹄钳：沿着虚线剪掉多长的蹄壁，别剪进线里' },
    { name: '黑豆', coat: 'black', horn: 'dark', seed: 4421, dirt: 0.6, deadSole: 0.6, overgrowth: 0.45, stones: 2, tools: TOOLS, layers: ['dirt', 'deadSole', 'overgrowth', 'roughEdge'],
      hint: '新工具·锉刀：把剪完留下的毛刺锉平滑' },
    { name: '阿福', coat: 'grey', horn: 'striped', seed: 5531, dirt: 0.6, deadSole: 0.55, overgrowth: 0.45, rot: 0.35, cracks: 0.3, stones: 2, tools: TOOLS, layers: WORK,
      hint: '黑乎乎的是烂蹄叉：削开死蹄底后，用修蹄刀或蹄钩挖干净' },
    { name: '小米', coat: 'cream', horn: 'light', seed: 6637, dirt: 0.7, deadSole: 0.65, overgrowth: 0.55, rot: 0.4, cracks: 0.35, stones: 3, tools: TOOLS, layers: WORK,
      hint: '小米跑了一整天，蹄子里塞满了石子' },
    { name: '毛毛', coat: 'brown', horn: 'dark', seed: 7741, dirt: 0.95, deadSole: 0.6, overgrowth: 0.5, rot: 0.35, cracks: 0.4, stones: 4, tools: TOOLS, layers: WORK,
      hint: '毛毛在泥塘里打了滚……多刷几遍吧' },
    { name: '夜宝', coat: 'black', horn: 'striped', seed: 8849, dirt: 0.7, deadSole: 0.7, overgrowth: 0.75, rot: 0.4, cracks: 0.8, stones: 2, tools: TOOLS, layers: WORK,
      hint: '蹄壁长得好长还裂了，耐心一口一口剪' },
    { name: '花卷', coat: 'grey', horn: 'striped', seed: 9953, dirt: 0.75, deadSole: 0.85, overgrowth: 0.6, rot: 0.65, cracks: 0.5, stones: 3, tools: TOOLS, layers: WORK,
      hint: '烂蹄叉很严重，一定要挖干净' },
    { name: '杏仁', coat: 'cream', horn: 'dark', seed: 10061, dirt: 0.8, deadSole: 0.8, overgrowth: 0.85, rot: 0.5, cracks: 0.6, stones: 3, tools: TOOLS, layers: WORK,
      hint: '杏仁好久没修蹄了，脚尖都翘起来了' },
    { name: '老驴', coat: 'brown', horn: 'striped', seed: 11171, dirt: 0.9, deadSole: 0.9, overgrowth: 0.9, rot: 0.7, cracks: 0.8, stones: 4, tools: TOOLS, layers: WORK,
      hint: '老驴脾气倔，手法要稳，别弄疼它' },
    { name: '驴大王', coat: 'black', horn: 'dark', seed: 12281, dirt: 1, deadSole: 1, overgrowth: 1, rot: 0.9, cracks: 1, stones: 5, tools: TOOLS, layers: WORK,
      hint: '终极挑战：全村最邋遢的蹄子！' }
  ];
  var ENDLESS_NAMES = ['团子', '大壮', '咕噜', '芝麻', '饼饼', '小黑', '栗子', '阿呆', '布丁', '土豆', '雪球', '可乐', '馒头', '旺财', '豆包', '星星'];
  var COATS = ['grey', 'brown', 'cream', 'black'];
  var HORNS = ['dark', 'light', 'striped'];

  // ---- helpers ------------------------------------------------------------
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function mk(w, h, rf) {
    var c = document.createElement('canvas'); c.width = w; c.height = h == null ? w : h;
    c._ctx = rf ? (c.getContext('2d', { willReadFrequently: true }) || c.getContext('2d')) : c.getContext('2d');
    return c;
  }
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hexRgb(c) {
    if (typeof c !== 'string') return [200, 190, 170];
    var m;
    if (c.charAt(0) === '#') {
      var h = c.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h.slice(0, 6), 16);
      if (!isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    } else if ((m = c.match(/rgba?\(([^)]+)\)/))) {
      var p = m[1].split(',');
      return [+p[0] || 0, +p[1] || 0, +p[2] || 0];
    }
    return [200, 190, 170];
  }
  function rgbStr(rgb, k, a) {
    k = k == null ? 1 : k;
    var r = clamp(Math.round(rgb[0] * k), 0, 255), g = clamp(Math.round(rgb[1] * k), 0, 255), b = clamp(Math.round(rgb[2] * k), 0, 255);
    return a == null ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function polyPath(c, pts) {
    c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
  }
  function inPoly(pts, x, y) {
    var ins = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if (((a.y > y) !== (b.y > y)) && (x < (b.x - a.x) * (y - a.y) / (b.y - a.y + 1e-9) + a.x)) ins = !ins;
    }
    return ins;
  }
  function distPoly(pts, x, y) {
    var best = 1e9;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[j], b = pts[i], dx = b.x - a.x, dy = b.y - a.y;
      var t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy + 1e-9);
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var ex = a.x + dx * t - x, ey = a.y + dy * t - y, d = ex * ex + ey * ey;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  function sdPoly(pts, x, y) { var d = distPoly(pts, x, y); return inPoly(pts, x, y) ? d : -d; }
  function bbox(pts) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < pts.length; i++) { var p = pts[i]; if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath();
  }
  function font(size, weight) { return (weight || '') + ' ' + Math.round(size) + 'px ' + FONT; }
  function txt(c, s, x, y, size, color, align, weight, base) {
    c.font = font(size, weight); c.fillStyle = color; c.textAlign = align || 'center'; c.textBaseline = base || 'middle';
    c.fillText(s, x, y);
  }
  function fmtTime(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r; }

  var errs = {};
  function report(name, e) {
    if (!errs[name]) { errs[name] = String(e && e.message || e); try { console.warn('[Game] ' + name + ' failed: ' + errs[name]); } catch (x) {} }
  }
  function sfx(name, a) {
    try { var S0 = W.Sfx; if (S0 && typeof S0[name] === 'function') S0[name](a); } catch (e) { report('Sfx.' + name, e); }
  }
  function sfx2(name, a, b) {
    try { var S0 = W.Sfx; if (S0 && typeof S0[name] === 'function') S0[name](a, b); } catch (e) { report('Sfx.' + name, e); }
  }
  function art(name, a, b, c, d, e, f, g) {
    var A = W.HoofArt;
    if (!A || typeof A[name] !== 'function') return null;
    try { return A[name](a, b, c, d, e, f, g); } catch (x) { report('HoofArt.' + name, x); return null; }
  }
  var lastBuzz = 0;
  function buzz(ms) {
    var n = Date.now(); if (n - lastBuzz < 60) return; lastBuzz = n;
    try { if (W.navigator && typeof W.navigator.vibrate === 'function') W.navigator.vibrate(ms); } catch (e) {}
  }

  // ---- save ---------------------------------------------------------------
  var save = { unlocked: 1, stars: {}, best: {}, muted: false, endless: 0 };
  function loadSave() {
    try {
      var s = W.localStorage && W.localStorage.getItem(SAVE_KEY);
      if (s) { var o = JSON.parse(s); if (o && typeof o === 'object') for (var k in o) save[k] = o[k]; }
    } catch (e) {}
    save.unlocked = clamp(save.unlocked | 0 || 1, 1, LEVELS.length);
  }
  function writeSave() { try { W.localStorage && W.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  // ---- global state -------------------------------------------------------
  var canvas, ctx, cw = 390, ch = 844, dpr = 1;
  var safe = { t: 0, r: 0, b: 0, l: 0 };
  var Lay = {};          // layout
  var S = {
    screen: 'title', t: 0, levelIndex: 0, endless: false, def: null, hoof: null,
    layers: {}, stones: [], tool: 'brush', tools: [], stroke: null, particles: [],
    comfort: 0.75, ouch: 0, flinches: 0, flinchT: 0, offend: null, offendT: 0, coverT: 0,
    jerk: { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, shake: 0, shakeX: 0, shakeY: 0,
    timer: 0, timerOn: false, lastDing: 0, sweeps: [], toast: null, btns: [],
    completeT: -1, card: null, nipOpen: 1, assist: null, assistT: 0, blinkAt: 2, blink: 0,
    comp: null, compDirty: null, before: null, after: null, paused: false, ptr: null, hover: null,
    sd: null, soleMask: null, pressLog: [], ringPulse: 0, mapAnim: 0, endlessN: 0, hintShown: {}
  };
  var stamps = {};

  function makeStamp(hard) {
    var n = 64, c = mk(n), x = c._ctx, g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(hard, 'rgba(0,0,0,1)');
    g.addColorStop(lerp(hard, 1, 0.55), 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n); return c;
  }

  // ---- layout -------------------------------------------------------------
  function readSafe() {
    try {
      var el = document.getElementById('safe');
      if (el && W.getComputedStyle) {
        var cs = W.getComputedStyle(el);
        safe.t = parseFloat(cs.paddingTop) || 0; safe.r = parseFloat(cs.paddingRight) || 0;
        safe.b = parseFloat(cs.paddingBottom) || 0; safe.l = parseFloat(cs.paddingLeft) || 0;
      }
    } catch (e) {}
  }
  function resize() {
    readSafe();
    cw = Math.max(200, (canvas.clientWidth || W.innerWidth || 390));
    ch = Math.max(300, (canvas.clientHeight || W.innerHeight || 844));
    dpr = Math.min(2, W.devicePixelRatio || 1);
    var bw = Math.round(cw * dpr), bh = Math.round(ch * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    layout();
  }
  function layout() {
    var L = Lay;
    L.w = cw; L.h = ch;
    L.hudTop = safe.t + 6; L.hudH = 104;
    L.side = cw > ch * 1.05;
    var n = Math.max(3, (S.tools && S.tools.length) || 5);
    if (L.side) { // landscape / desktop iframe: vertical tool bar on the right
      var tw = 92, th = Math.min(n * 86, ch - safe.t - safe.b - 16);
      L.tb = { x: cw - safe.r - tw - 8, y: safe.t + (ch - safe.t - safe.b - th) / 2, w: tw, h: th, vertical: true };
      L.hudL = safe.l; L.hudR = L.tb.x - 8;
      L.areaTop = L.hudTop + L.hudH; L.areaBot = ch - safe.b - 6; L.areaL = safe.l + 8; L.areaR = L.tb.x - 8;
      L.tbTop = ch; // nothing below the play area
      S.floorY = ch - safe.b - 4;
    } else {
      var tbH = cw < 360 ? 80 : 88, maxW = Math.min(cw - safe.l - safe.r - 16, 560), sw = Math.min(86, (maxW - 16) / n);
      L.tb = { x: (cw - sw * n) / 2 - 8, y: ch - safe.b - tbH - 6, w: sw * n + 16, h: tbH, vertical: false };
      L.hudL = safe.l; L.hudR = cw - safe.r;
      L.tbTop = L.tb.y;
      L.areaTop = L.hudTop + L.hudH; L.areaBot = L.tbTop; L.areaL = safe.l + 10; L.areaR = cw - safe.r - 10;
      S.floorY = L.tbTop + 4;
    }
    var hb = S.hoofBox || { x: 50, y: 60, w: 412, h: 440 };
    var room = L.side ? 30 : 64;
    var availW = L.areaR - L.areaL, availH = L.areaBot - L.areaTop - room;
    L.sc = clamp(Math.min(availW / hb.w, availH / hb.h), 0.3, 1.35);
    var cx = (L.areaL + L.areaR) / 2;
    L.ox = cx - (hb.x + hb.w / 2) * L.sc;
    L.oy = L.areaTop + (L.areaBot - L.areaTop - (room - 14) - hb.h * L.sc) / 2 + 6 - hb.y * L.sc;
  }
  function hoofToScreen(x, y) { return { x: Lay.ox + x * Lay.sc, y: Lay.oy + y * Lay.sc }; }
  function screenToHoof(x, y) { return { x: (x - Lay.ox) / Lay.sc, y: (y - Lay.oy) / Lay.sc }; }

  // ---- progress grid layers ----------------------------------------------
  function newLayer(name, src, keep) {
    var c = mk(HS, HS, true), x = c._ctx;
    if (keep && src) { try { x.drawImage(src, 0, 0); } catch (e) { report('layer ' + name, e); } }
    var ly = { name: name, canvas: c, ctx: x, init: new Float32Array(G * G), cur: new Float32Array(G * G), contrib: new Float32Array(G * G),
      rel: new Uint8Array(G * G), total: 0, remain: 0, present: false, done: false, fade: 0, dirty: null };
    var d = x.getImageData(0, 0, HS, HS).data;
    for (var cy = 0; cy < G; cy++) for (var cx = 0; cx < G; cx++) {
      var sum = 0;
      for (var yy = 0; yy < CELL; yy += SAMP) {
        var row = (cy * CELL + yy) * HS + cx * CELL;
        for (var xx = 0; xx < CELL; xx += SAMP) { var a = d[(row + xx) * 4 + 3]; if (a >= PIX_MIN) sum += a; }
      }
      var i = cy * G + cx;
      ly.init[i] = sum; ly.cur[i] = sum;
      if (sum / CELLMAX >= 0.08) { ly.rel[i] = 1; ly.total += sum; ly.contrib[i] = sum; ly.remain += sum; }
    }
    ly.present = ly.total > CELLMAX * 4;
    if (!ly.present) { x.clearRect(0, 0, HS, HS); ly.done = true; ly.cur.fill(0); ly.remain = 0; }
    return ly;
  }
  function markDirty(ly, x, y, w, h) {
    var x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(HS, Math.ceil(x + w)), y1 = Math.min(HS, Math.ceil(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    var d = ly.dirty;
    if (!d) ly.dirty = { x0: x0, y0: y0, x1: x1, y1: y1 };
    else { if (x0 < d.x0) d.x0 = x0; if (y0 < d.y0) d.y0 = y0; if (x1 > d.x1) d.x1 = x1; if (y1 > d.y1) d.y1 = y1; }
    compDirty(x0, y0, x1 - x0, y1 - y0);
  }
  function compDirty(x, y, w, h) {
    var d = S.compDirty, x1 = x + w, y1 = y + h;
    if (!d) S.compDirty = { x0: x, y0: y, x1: x1, y1: y1 };
    else { if (x < d.x0) d.x0 = x; if (y < d.y0) d.y0 = y; if (x1 > d.x1) d.x1 = x1; if (y1 > d.y1) d.y1 = y1; }
  }
  function measure(ly) {
    var d = ly.dirty; if (!d) return; ly.dirty = null;
    if (ly.done) return;
    var c0 = Math.max(0, Math.floor(d.x0 / CELL)), r0 = Math.max(0, Math.floor(d.y0 / CELL));
    var c1 = Math.min(G - 1, Math.floor((d.x1 - 1) / CELL)), r1 = Math.min(G - 1, Math.floor((d.y1 - 1) / CELL));
    var px = c0 * CELL, py = r0 * CELL, pw = (c1 - c0 + 1) * CELL, ph = (r1 - r0 + 1) * CELL;
    var data = ly.ctx.getImageData(px, py, pw, ph).data;
    for (var cy = r0; cy <= r1; cy++) for (var cx = c0; cx <= c1; cx++) {
      var sum = 0;
      for (var yy = 0; yy < CELL; yy += SAMP) {
        var row = (cy * CELL - py + yy) * pw + (cx * CELL - px);
        for (var xx = 0; xx < CELL; xx += SAMP) { var a = data[(row + xx) * 4 + 3]; if (a >= PIX_MIN) sum += a; }
      }
      var i = cy * G + cx;
      ly.cur[i] = sum;
      var nw = ly.rel[i] && sum / CELLMAX >= RES_A ? sum : 0;
      ly.remain += nw - ly.contrib[i]; ly.contrib[i] = nw;
    }
    if (ly.remain < 0) ly.remain = 0;
  }
  function rawProgress(ly) { if (!ly || !ly.present || ly.done) return 1; return clamp(1 - ly.remain / ly.total, 0, 1); }
  function layerProgress(ly) { if (!ly || !ly.present || ly.done) return 1; return Math.min(0.99, rawProgress(ly) / DONE_T); }
  function matAt(ly, x, y, rad) { // max avg alpha of the cells touching the square around (x,y)
    if (!ly || !ly.present || ly.done) return 0;
    var c0 = clamp(Math.floor((x - rad) / CELL), 0, G - 1), c1 = clamp(Math.floor((x + rad) / CELL), 0, G - 1);
    var r0 = clamp(Math.floor((y - rad) / CELL), 0, G - 1), r1 = clamp(Math.floor((y + rad) / CELL), 0, G - 1);
    var m = 0;
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) { var v = ly.cur[r * G + c]; if (v > m) m = v; }
    return m / CELLMAX;
  }
  function matMean(ly, x, y, rad) {
    if (!ly || !ly.present || ly.done) return 0;
    var c0 = clamp(Math.floor((x - rad) / CELL), 0, G - 1), c1 = clamp(Math.floor((x + rad) / CELL), 0, G - 1);
    var r0 = clamp(Math.floor((y - rad) / CELL), 0, G - 1), r1 = clamp(Math.floor((y + rad) / CELL), 0, G - 1);
    var m = 0, n = 0;
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) { m += ly.cur[r * G + c]; n++; }
    return n ? m / n / CELLMAX : 0;
  }
  function sdAt(x, y) { // signed distance to target outline (+ inside), from the 64x64 grid
    if (!S.sd) return -99;
    var c = clamp(Math.floor(x / CELL), 0, G - 1), r = clamp(Math.floor(y / CELL), 0, G - 1);
    return S.sd[r * G + c];
  }
  function inSole(x, y) {
    if (!S.soleMask) return false;
    var c = clamp(Math.floor(x / CELL), 0, G - 1), r = clamp(Math.floor(y / CELL), 0, G - 1);
    return !!S.soleMask[r * G + c];
  }

  // ---- composite ---------------------------------------------------------
  function redrawComp() {
    var d = S.compDirty; if (!d || !S.comp) return; S.compDirty = null;
    var x0 = Math.max(0, d.x0 | 0), y0 = Math.max(0, d.y0 | 0), x1 = Math.min(HS, Math.ceil(d.x1)), y1 = Math.min(HS, Math.ceil(d.y1));
    var w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return;
    var c = S.comp._ctx;
    c.clearRect(x0, y0, w, h);
    for (var i = 0; i < STACK.length; i++) {
      var name = STACK[i], src;
      if (name === 'clean') { src = S.cleanCanvas; c.globalAlpha = 1; }
      else {
        var ly = S.layers[name]; if (!ly || (!ly.present) || (ly.done && ly.fade <= 0)) continue;
        src = ly.canvas; c.globalAlpha = ly.done ? clamp(ly.fade, 0, 1) : 1;
      }
      if (src) c.drawImage(src, x0, y0, w, h, x0, y0, w, h);
    }
    c.globalAlpha = 1;
  }

  // ---- levels -------------------------------------------------------------
  function parFor(def) {
    var p = 20 + (def.dirt || 0) * 35 + (def.stones || 0) * 6;
    if (def.layers.indexOf('deadSole') >= 0) p += 25 + (def.deadSole || 0) * 30;
    if (def.layers.indexOf('overgrowth') >= 0) p += 30 + (def.overgrowth || 0) * 55;
    if (def.layers.indexOf('roughEdge') >= 0) p += 22;
    if (def.layers.indexOf('rot') >= 0) p += 15 + (def.rot || 0) * 30;
    return Math.round(p * 0.7 / 5) * 5;
  }
  function endlessDef(n) {
    var R = seeded(90001 + n * 7919 + ((Math.random() * 1e6) | 0));
    var d = clamp(0.45 + n * 0.06, 0.45, 1);
    var v = function (lo) { return clamp(lo + R() * (d - lo + 0.15), 0.2, 1); };
    return { name: ENDLESS_NAMES[(R() * ENDLESS_NAMES.length) | 0], coat: COATS[(R() * 4) | 0], horn: HORNS[(R() * 3) | 0],
      seed: (R() * 1e9) | 0, dirt: v(0.4), deadSole: v(0.35), overgrowth: v(0.3), rot: R() < 0.8 ? v(0.2) : 0, cracks: R() * d,
      stones: 1 + ((R() * (2 + d * 3)) | 0), tools: TOOLS, layers: WORK, hint: '无尽模式 · 第 ' + (n + 1) + ' 只' };
  }
  function queueLevel(idx, endless) { // show a loading frame first: generating a hoof takes a few hundred ms
    strokeEnd(); S.card = null;
    S.screen = 'loading'; S.loadT = 0;
    setTimeout(function () { try { startLevel(idx, endless); } catch (e) { report('startLevel', e); S.screen = 'map'; } }, 40);
  }
  function startLevel(idx, endless) {
    S.endless = !!endless;
    var def;
    if (endless) { def = endlessDef(S.endlessN); S.levelIndex = -1; }
    else { S.levelIndex = clamp(idx | 0, 0, LEVELS.length - 1); def = LEVELS[S.levelIndex]; }
    S.def = def; def.par = parFor(def);
    var opts = { seed: def.seed, overgrowth: def.overgrowth || 0, dirt: def.dirt || 0, deadSole: def.deadSole || 0, rot: def.rot || 0,
      cracks: def.cracks || 0, stones: def.stones || 0, horn: def.horn || 'dark' };
    var hoof = art('generate', opts);
    if (!hoof || !hoof.layers) { report('generate', 'no hoof returned'); hoof = null; }
    S.hoof = hoof;
    setupHoof(def);
    S.screen = 'play';
    S.toast = { text: (S.endless ? '' : '第' + (S.levelIndex + 1) + '关 · ') + def.name + '：' + def.hint, t: 0, dur: 5.5 };
    sfx('ui');
    if (W.Plat) { W.Plat.levelStart(S.endless ? S.endlessN + 1 : S.levelIndex + 1, S.endless ? 'endless' : 'level'); W.Plat.play(); }
  }
  function setupHoof(def) {
    var hoof = S.hoof;
    S.tools = (def.tools || TOOLS).slice();
    S.tool = S.tools[0];
    S.particles.length = 0; S.sweeps.length = 0; S.stroke = null;
    S.comfort = 0.75; S.ouch = 0; S.flinches = 0; S.flinchT = 0; S.timer = 0; S.timerOn = false; S.lastDing = 0;
    S.completeT = -1; S.card = null; S.assist = null; S.hintShown = {}; S.coverT = 0; S.offendT = 0;
    S.jerk = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }; S.shake = 0;
    S.layers = {}; S.stones = [];
    if (!hoof) return;
    S.colors = hoof.colors || {};
    S.cleanCanvas = hoof.layers.clean;
    for (var i = 0; i < WORK.length; i++) {
      var n = WORK[i];
      S.layers[n] = newLayer(n, hoof.layers[n], def.layers.indexOf(n) >= 0);
    }
    var st = hoof.stones || [];
    for (i = 0; i < st.length; i++) {
      var s = st[i];
      S.stones.push({ x: s.x, y: s.y, r: s.r || 10, sprite: s.sprite, out: false, dx: 0, dy: 0, vx: 0, vy: 0, rot: 0, pull: 0, grabbed: false, wob: 0 });
    }
    // distance grid to the target outline + sole mask
    var ol = hoof.outline, so = hoof.soleOutline || hoof.outline;
    S.sd = new Float32Array(G * G); S.soleMask = new Uint8Array(G * G);
    for (var r = 0; r < G; r++) for (var c = 0; c < G; c++) {
      var x = c * CELL + CELL / 2, y = r * CELL + CELL / 2;
      S.sd[r * G + c] = sdPoly(ol, x, y);
      S.soleMask[r * G + c] = inPoly(so, x, y) ? 1 : 0;
    }
    var b1 = bbox(hoof.outerOutline || ol), b2 = bbox(ol);
    var x0 = Math.min(b1.x, b2.x), y0 = Math.min(b1.y, b2.y), x1 = Math.max(b1.x + b1.w, b2.x + b2.w), y1 = Math.max(b1.y + b1.h, b2.y + b2.h);
    S.olBox = b2;
    S.comp = mk(HS); S.compDirty = { x0: 0, y0: 0, x1: HS, y1: HS }; redrawComp();
    try { // the art may paint a little outside its polygons: fit the real pixels
      var ad = S.comp._ctx.getImageData(0, 0, HS, HS).data, ax0 = HS, ay0 = HS, ax1 = 0, ay1 = 0;
      for (var yy = 0; yy < HS; yy += 2) for (var xx = 0; xx < HS; xx += 2) if (ad[(yy * HS + xx) * 4 + 3] > 40) { if (xx < ax0) ax0 = xx; if (xx > ax1) ax1 = xx; if (yy < ay0) ay0 = yy; if (yy > ay1) ay1 = yy; }
      if (ax1 > ax0) { x0 = Math.min(x0, ax0); y0 = Math.min(y0, ay0); x1 = Math.max(x1, ax1); y1 = Math.max(y1, ay1); }
    } catch (e) {}
    S.hoofBox = { x: x0 - 10, y: y0 - 10, w: x1 - x0 + 20, h: y1 - y0 + 20 };
    S.hoofBox0 = { x: S.hoofBox.x, y: S.hoofBox.y, w: S.hoofBox.w, h: S.hoofBox.h }; S.boxTo = null;
    layout();
    S.before = mk(HS); var bc = S.before._ctx; bc.drawImage(S.comp, 0, 0);
    for (i = 0; i < S.stones.length; i++) { var s2 = S.stones[i]; if (s2.sprite) bc.drawImage(s2.sprite, s2.x - s2.sprite.width / 2, s2.y - s2.sprite.height / 2); }
    S.after = null;
    var col = S.colors;
    S.rgb = {
      dirt: (col.dirt || ['#5a3f26']).map(hexRgb), deadSole: (col.deadSole || ['#d8cfbc']).map(hexRgb),
      overgrowth: (col.overgrowth || ['#4c3a2e']).map(hexRgb), rot: (col.rot || ['#1b1512']).map(hexRgb), rough: (col.rough || ['#b39a80']).map(hexRgb)
    };
  }

  // ---- particles ----------------------------------------------------------
  function addP(p) {
    if (S.particles.length >= MAXP) {
      for (var i = 0; i < S.particles.length; i++) { var t = S.particles[i].type; if (t === 'dust' || t === 'speck' || t === 'flake') { S.particles.splice(i, 1); break; } }
      if (S.particles.length >= MAXP) S.particles.shift();
    }
    p.age = 0; S.particles.push(p); return p;
  }
  function spawnMud(x, y, dirx, diry, amt, sp) {
    var pal = S.rgb.dirt, s = hoofToScreen(x, y);
    var n = amt | 0; if (Math.random() < amt - n) n++;
    for (var i = 0; i < n; i++) {
      var a = Math.atan2(diry, dirx) + rand(-0.9, 0.9), v = rand(120, 380) * (0.6 + sp);
      addP({ type: 'speck', x: s.x + rand(-14, 14), y: s.y + rand(-14, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(80, 260),
        r: rand(1.6, 4.4) * Math.max(0.85, Lay.sc), col: rgbStr(pick(pal), rand(0.8, 1.2)), life: 2.2 });
    }
  }
  function spawnClump(x, y, dirx, diry, sp) {
    var pal = S.rgb.dirt, s = hoofToScreen(x, y), a = Math.atan2(diry, dirx) + rand(-0.5, 0.5), v = rand(160, 360) * (0.6 + sp);
    var verts = []; for (var i = 0; i < 8; i++) verts.push(rand(0.7, 1.15));
    var base = pick(pal);
    addP({ type: 'clump', x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(150, 300), r: rand(5, 10) * Math.max(0.85, Lay.sc),
      verts: verts, col: rgbStr(base, 0.9), hi: rgbStr(base, 1.6, 0.8), rot: rand(0, 6), vr: rand(-6, 6), life: 3.2 });
  }
  function spawnDust(x, y, n, pal, up) {
    var s = hoofToScreen(x, y);
    for (var i = 0; i < n; i++) {
      addP({ type: 'dust', x: s.x + rand(-10, 10), y: s.y + rand(-8, 8), vx: rand(-60, 60), vy: rand(-90, -10) * (up || 1), r: rand(0.7, 2.2),
        col: rgbStr(pick(pal), rand(0.9, 1.2)), life: rand(0.6, 1.2) });
    }
  }
  function spawnFlake(x, y, dirx, diry) {
    var s = hoofToScreen(x, y), a = Math.atan2(diry, dirx) + Math.PI + rand(-0.8, 0.8), v = rand(60, 220);
    addP({ type: 'flake', x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(100, 220), w: rand(2, 5), h: rand(1.5, 3),
      col: rgbStr(pick(S.rgb.deadSole), rand(0.85, 1.1)), rot: rand(0, 6), vr: rand(-10, 10), life: 2 });
  }
  function spawnBlob(x, y, dirx, diry) {
    var s = hoofToScreen(x, y), base = pick(S.rgb.rot);
    addP({ type: 'blob', ax: s.x, ay: s.y, x: s.x, y: s.y, vx: dirx * rand(40, 120) + rand(-30, 30), vy: diry * rand(40, 120) + rand(20, 80),
      r: rand(3.5, 7) * Math.max(0.8, Lay.sc), attached: true, maxS: rand(18, 34), col: rgbStr(base, 1), hi: rgbStr(base, 3.2, 0.55), life: 4 });
  }
  function spawnSparkles(n, region) {
    var hoof = S.hoof; if (!hoof) return;
    var b = S.olBox;
    for (var i = 0; i < n; i++) {
      var x, y, k = 0;
      do { x = b.x + Math.random() * b.w; y = b.y + Math.random() * b.h; k++; } while (k < 12 && !inPoly(hoof.outline, x, y));
      var s = hoofToScreen(x, y);
      addP({ type: 'sparkle', x: s.x, y: s.y, vx: rand(-15, 15), vy: rand(-40, -5), r: rand(5, 12), life: rand(0.6, 1.2), delay: rand(0, 0.5), col: region || '#fff8dc' });
    }
  }
  function shake(a) { S.shake = Math.max(S.shake, a); }

  function updateParticles(dt) {
    var P = S.particles, floor = S.floorY || ch;
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      p.age += dt;
      if (p.delay) { p.delay -= dt; if (p.delay > 0) { p.age = 0; continue; } p.delay = 0; }
      var dead = p.age > p.life;
      switch (p.type) {
        case 'speck':
          if (!p.landed) {
            p.vy += 1500 * dt; p.vx *= (1 - 0.8 * dt); p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.y >= floor && p.vy > 0) { p.landed = true; p.y = floor + rand(0, 4); p.landT = p.age; }
          } else if (p.age - p.landT > 1.2) dead = true;
          break;
        case 'clump':
          if (!p.landed) {
            p.vy += 1600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
            if (p.y + p.r * 0.5 >= floor && p.vy > 0) { p.landed = true; p.y = floor - p.r * 0.3; p.landT = p.age; p.squash = 1; }
          } else { p.squash = Math.max(0, p.squash - dt * 6); if (p.age - p.landT > 1.6) dead = true; }
          break;
        case 'dust':
          p.vy += 140 * dt; p.vx *= (1 - 1.6 * dt); p.vy *= (1 - 1.6 * dt); p.x += p.vx * dt; p.y += p.vy * dt;
          break;
        case 'flake':
          p.vy += 1200 * dt; p.vx *= (1 - 1.2 * dt); p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          if (p.y > floor) dead = true;
          break;
        case 'chunk': case 'stone': case 'curl':
          p.vy += (p.type === 'curl' ? 1300 : 1800) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          if (p.y + p.rad >= floor && p.vy > 0) {
            if (!p.bounced) {
              p.bounced = true; p.y = floor - p.rad; p.vy = -p.vy * (p.type === 'curl' ? 0.25 : 0.38); p.vr *= 0.6;
              if (Math.abs(p.vx) < 60) p.vx = (p.x < cw / 2 ? -1 : 1) * rand(80, 160);
              if (p.type === 'chunk') { sfx('chunkDrop', clamp(p.size, 0.15, 1)); shake(1.5); }
              else if (p.type === 'stone') sfx('chunkDrop', 0.35);
            } else {
              p.y = floor - p.rad; p.vy = 0; p.sliding = true;
              var dir = p.vx >= 0 ? 1 : -1; p.vx = dir * Math.max(Math.abs(p.vx) * (1 - 0.6 * dt), 140); p.vr = p.vx / Math.max(6, p.rad) * 0.5;
            }
          }
          if (p.x < -120 || p.x > cw + 120 || p.y > ch + 150) dead = true;
          if (p.age > 7) dead = true;
          break;
        case 'blob':
          if (p.attached) {
            p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            var dx = p.x - p.ax, dy = p.y - p.ay, dd = Math.sqrt(dx * dx + dy * dy);
            if (dd > p.maxS) { p.attached = false; p.vy += 120; sfx('squelch'); }
          } else if (!p.landed) {
            p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.snapT = (p.snapT || 0) + dt;
            if (p.y + p.r >= floor && p.vy > 0) { p.landed = true; p.y = floor - p.r * 0.3; p.landT = p.age; }
          } else if (p.age - p.landT > 1.5) dead = true;
          break;
        case 'sparkle':
          p.x += p.vx * dt; p.y += p.vy * dt;
          break;
        case 'float':
          p.y -= 40 * dt;
          break;
      }
      if (dead) P.splice(i, 1);
    }
  }
  function drawParticles(c) {
    var P = S.particles;
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (p.delay > 0) continue;
      switch (p.type) {
        case 'speck':
          c.fillStyle = p.col;
          c.globalAlpha = p.landed ? clamp(1 - (p.age - p.landT) / 1.2, 0, 1) : 1;
          c.beginPath();
          if (p.landed) c.ellipse(p.x, p.y, p.r * 1.6, p.r * 0.55, 0, 0, 6.2832); else c.arc(p.x, p.y, p.r, 0, 6.2832);
          c.fill(); c.globalAlpha = 1; break;
        case 'clump': {
          var al = p.landed ? clamp(1 - (p.age - p.landT - 0.6) / 1, 0, 1) : 1;
          c.globalAlpha = al; c.save(); c.translate(p.x, p.y);
          if (p.landed) c.scale(1.5 - 0.3 * p.squash, 0.5 + 0.2 * p.squash); else c.rotate(p.rot);
          c.fillStyle = p.col; c.beginPath();
          for (var k = 0; k < 8; k++) { var a = k / 8 * 6.2832, rr0 = p.r * p.verts[k]; if (k) c.lineTo(Math.cos(a) * rr0, Math.sin(a) * rr0); else c.moveTo(Math.cos(a) * rr0, Math.sin(a) * rr0); }
          c.closePath(); c.fill();
          c.fillStyle = p.hi; c.beginPath(); c.ellipse(-p.r * 0.3, -p.r * 0.35, p.r * 0.32, p.r * 0.18, -0.6, 0, 6.2832); c.fill();
          c.restore(); c.globalAlpha = 1; break;
        }
        case 'dust':
          c.globalAlpha = clamp(1 - p.age / p.life, 0, 1) * 0.85; c.fillStyle = p.col; c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); c.globalAlpha = 1; break;
        case 'flake':
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore(); break;
        case 'chunk': case 'stone': {
          var sp = p.sprite, k2 = p.scale;
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
          c.globalAlpha = 0.25; c.fillStyle = '#000';
          if (p.type === 'chunk') { c.drawImage(sp, -sp.width * k2 / 2 + 2, -sp.height * k2 / 2 + 3, sp.width * k2, sp.height * k2); }
          c.globalAlpha = 1; c.drawImage(sp, -sp.width * k2 / 2, -sp.height * k2 / 2, sp.width * k2, sp.height * k2);
          c.restore(); break;
        }
        case 'curl':
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); drawRibbon(c, p.pts, p.ws, p.shades, 0, 0); c.restore(); break;
        case 'blob': drawBlob(c, p); break;
        case 'sparkle': {
          var f = clamp(p.age / p.life, 0, 1), s = p.r * Math.sin(f * Math.PI);
          drawSparkle(c, p.x, p.y, s, 1 - f * 0.5); break;
        }
        case 'float':
          c.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
          c.font = font(p.size || 16, 'bold'); c.lineWidth = 4; c.strokeStyle = 'rgba(60,30,10,0.6)'; c.lineJoin = 'round';
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText(p.text, p.x, p.y);
          txt(c, p.text, p.x, p.y, p.size || 16, p.col || '#fff', 'center', 'bold');
          c.globalAlpha = 1; break;
      }
    }
  }
  function drawSparkle(c, x, y, s, a) {
    if (s <= 0.2) return;
    c.save(); c.globalAlpha = a; c.translate(x, y);
    var g = c.createRadialGradient(0, 0, 0, 0, 0, s * 1.2);
    g.addColorStop(0, 'rgba(255,255,240,0.9)'); g.addColorStop(1, 'rgba(255,240,180,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, s * 1.2, 0, 6.2832); c.fill();
    c.fillStyle = '#fffdf0'; c.beginPath();
    c.moveTo(0, -s); c.quadraticCurveTo(0, 0, s, 0); c.quadraticCurveTo(0, 0, 0, s); c.quadraticCurveTo(0, 0, -s, 0); c.quadraticCurveTo(0, 0, 0, -s);
    c.fill(); c.restore();
  }
  function drawBlob(c, p) {
    var al = p.landed ? clamp(1 - (p.age - p.landT - 0.5) / 1, 0, 1) : 1;
    c.globalAlpha = al; c.fillStyle = p.col;
    if (p.attached) {
      var dx = p.x - p.ax, dy = p.y - p.ay, d = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / d, ny = dx / d;
      var w0 = p.r * 0.55 * (1 - d / p.maxS * 0.5), w1 = p.r * 0.75;
      c.beginPath(); c.moveTo(p.ax + nx * w0, p.ay + ny * w0);
      c.quadraticCurveTo((p.ax + p.x) / 2 + nx * w0 * 0.3, (p.ay + p.y) / 2 + ny * w0 * 0.3, p.x + nx * w1, p.y + ny * w1);
      c.lineTo(p.x - nx * w1, p.y - ny * w1);
      c.quadraticCurveTo((p.ax + p.x) / 2 - nx * w0 * 0.3, (p.ay + p.y) / 2 - ny * w0 * 0.3, p.ax - nx * w0, p.ay - ny * w0);
      c.closePath(); c.fill();
      c.beginPath(); c.arc(p.ax, p.ay, w0 * 1.1, 0, 6.2832); c.fill();
    }
    c.save(); c.translate(p.x, p.y);
    if (p.landed) { var q = clamp((p.age - p.landT) * 8, 0, 1); c.scale(1 + 0.8 * q, 1 - 0.55 * q); }
    else if (!p.attached) { var w = Math.sin(Math.min(1, (p.snapT || 0) * 6) * Math.PI) * 0.25; c.scale(1 - w, 1 + w); }
    c.beginPath(); c.arc(0, 0, p.r, 0, 6.2832); c.fill();
    c.fillStyle = p.hi; c.beginPath(); c.ellipse(-p.r * 0.35, -p.r * 0.35, p.r * 0.35, p.r * 0.2, -0.7, 0, 6.2832); c.fill();
    c.restore(); c.globalAlpha = 1;
  }
  function drawRibbon(c, pts, ws, shades, ox, oy) {
    if (!pts || pts.length < 2) return;
    c.lineCap = 'round'; c.lineJoin = 'round';
    // dark under-edge for depth
    for (var i = pts.length - 1; i >= 1; i--) {
      c.strokeStyle = 'rgba(60,45,30,0.35)'; c.lineWidth = ws[i] + 2.2;
      c.beginPath(); c.moveTo(pts[i].x + ox + 0.8, pts[i].y + oy + 1.4); c.lineTo(pts[i - 1].x + ox + 0.8, pts[i - 1].y + oy + 1.4); c.stroke();
    }
    for (i = pts.length - 1; i >= 1; i--) {
      c.strokeStyle = shades[i]; c.lineWidth = ws[i];
      c.beginPath(); c.moveTo(pts[i].x + ox, pts[i].y + oy); c.lineTo(pts[i - 1].x + ox, pts[i - 1].y + oy); c.stroke();
    }
    c.strokeStyle = 'rgba(255,255,250,0.45)';
    for (i = pts.length - 1; i >= 1; i--) {
      c.lineWidth = Math.max(1, ws[i] * 0.18);
      c.beginPath(); c.moveTo(pts[i].x + ox - ws[i] * 0.22, pts[i].y + oy - ws[i] * 0.22); c.lineTo(pts[i - 1].x + ox - ws[i] * 0.22, pts[i - 1].y + oy - ws[i] * 0.22); c.stroke();
    }
  }
  function curlGeometry(curl, tx, ty) {
    // walk from the tip (newest) to the oldest segment; older segments curl tighter
    var segs = curl.segs, n = segs.length, pts = [{ x: tx, y: ty }], ws = [curl.w], shades = [curl.shade[0]];
    var x = tx, y = ty, acc = 0, base = curl.rgb, sc = Lay.sc;
    for (var i = n - 1; i >= 0; i--) {
      var s = segs[i], curv = Math.min(0.03 + s.age * 1.6 + (n - 1 - i) * 0.004, 0.5) * curl.sign;
      acc += curv;
      var dir = s.ang + Math.PI + acc;
      x += Math.cos(dir) * s.len * sc; y += Math.sin(dir) * s.len * sc;
      pts.push({ x: x, y: y });
      var taper = 0.55 + 0.45 * (i / Math.max(1, n - 1));
      ws.push(curl.w * taper);
      var lit = 0.78 + 0.3 * Math.cos(dir * 1 - 2.2) + s.n;
      shades.push(rgbStr(base, lit));
    }
    return { pts: pts, ws: ws, shades: shades };
  }
  function releaseCurl() {
    var st = S.stroke; if (!st || !st.curl) return;
    var curl = st.curl; st.curl = null;
    if (curl.segs.length < 3) return;
    var g = curlGeometry(curl, st.tipSX, st.tipSY);
    var cx = 0, cy = 0, i;
    for (i = 0; i < g.pts.length; i++) { cx += g.pts[i].x; cy += g.pts[i].y; }
    cx /= g.pts.length; cy /= g.pts.length;
    var rad = 0;
    for (i = 0; i < g.pts.length; i++) { g.pts[i].x -= cx; g.pts[i].y -= cy; rad = Math.max(rad, Math.abs(g.pts[i].y)); }
    addP({ type: 'curl', x: cx, y: cy, vx: rand(-80, 80), vy: rand(-180, -60), rot: 0, vr: rand(-3, 3), pts: g.pts, ws: g.ws, shades: g.shades, rad: Math.max(6, rad * 0.7), life: 7 });
    sfx('curlRelease');
  }

  // ---- tools --------------------------------------------------------------
  function erase(ly, stampName, x, y, r, a) {
    if (!ly || !ly.present || ly.done || a <= 0.002) return;
    var c = ly.ctx;
    c.globalCompositeOperation = 'destination-out'; c.globalAlpha = clamp(a, 0, 1);
    c.drawImage(stamps[stampName], x - r, y - r, r * 2, r * 2);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    markDirty(ly, x - r, y - r, r * 2, r * 2);
  }
  function addOuch(v, tool) {
    S.ouch = clamp(S.ouch + v, 0, 1.2);
    S.offendTool = tool;
    if (S.ouch > 0.45) buzz(8);
  }
  function hintOnce(key, text) {
    if (S.hintShown[key]) return; S.hintShown[key] = 1;
    S.toast = { text: text, t: 0, dur: 3.2 };
  }
  var OUCH_HINT = { knife: '这里已经很干净了，别再削啦！', nippers: '别剪进虚线里面！', rasp: '这里没有毛刺了，轻点～', pick: '这里没东西可挖了' };
  function flinch() {
    S.flinchLog = (S.flinchLog || []).concat([S.offendTool + '@' + (S.stroke ? Math.round(S.stroke.hx) + ',' + Math.round(S.stroke.hy) : '-')]).slice(-20);
    S.flinches++; S.comfort = Math.max(0, S.comfort - 0.22); S.ouch = 0.25; S.flinchT = 1;
    S.jerk.vx += rand(-1, 1) * 700; S.jerk.vy += -rand(300, 500); S.jerk.vr += rand(-1, 1) * 1.6;
    shake(9); sfx('flinch'); buzz(70);
    S.toast = { text: '哎哟！驴驴疼了 · ' + (OUCH_HINT[S.offendTool] || '轻一点'), t: 0, dur: 2.6 };
    if (S.stroke) { releaseCurl(); stopLoops(); }
  }

  function strokeStart(fx, fy, ptype) {
    if (!S.hoof) return;
    var off = ptype === 'mouse' ? 0 : TIP_OFF;
    var tx = fx, ty = fy - off, h = screenToHoof(tx, ty);
    S.stroke = { off: off, fx: fx, fy: fy, tipSX: tx, tipSY: ty, hx: h.x, hy: h.y, queue: [], speed: 0, dirx: 0, diry: -1, ang: -Math.PI / 2,
      biteAcc: 0, lastBite: -1, curl: null, emit: 0, moved: 0, grab: null, matNow: 0 };
    if (!S.timerOn && S.completeT < 0) S.timerOn = true;
    var st = S.stroke;
    if (S.tool === 'pick') {
      // generous hit test: the tool tip OR the finger itself may be on the stone
      var best = findStone(h.x, h.y, 26 / (Lay.sc || 1));
      if (!best && off) { var hf = screenToHoof(fx, fy); best = findStone(hf.x, hf.y, 30 / (Lay.sc || 1)); }
      if (best) grabStone(st, best, h);
      else applyStep('pick', h.x, h.y, 2, 0, -1);
    } else if (S.tool === 'nippers') {
      bite(h.x, h.y, st);
    } else {
      applyStep(S.tool, h.x, h.y, 3, 0, -1);
    }
    if (S.tool !== 'pick' && S.tool !== 'brush') {
      for (var j = 0; j < S.stones.length; j++) {
        var s2 = S.stones[j];
        if (!s2.out && Math.hypot(h.x - s2.x, h.y - s2.y) < s2.r + 8) { hintOnce('stone', '石子要用蹄钩勾出来'); break; }
      }
    }
  }
  function findStone(x, y, extra) {
    var best = null, bd = 1e9;
    for (var i = 0; i < S.stones.length; i++) {
      var s = S.stones[i]; if (s.out) continue;
      var d = Math.hypot(x - s.x, y - s.y);
      if (d < s.r + extra && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function grabStone(st, s, h) {
    st.grab = s; s.grabbed = true; st.grabOX = h.x - s.x; st.grabOY = h.y - s.y;
    buzz(10); sfx('stoneTug', 0.2);
    hintOnce('pickGrab', '勾住了！往外拽一下');
  }
  function strokeMove(fx, fy) {
    var st = S.stroke; if (!st) return;
    st.queue.push({ x: fx, y: fy });
    st.fx = fx; st.fy = fy;
  }
  function strokeEnd() {
    var st = S.stroke; if (!st) return;
    if (st.grab) {
      var s = st.grab; s.grabbed = false;
      if (!s.out) { s.vx = 0; s.vy = 0; }
    }
    releaseCurl();
    stopLoops();
    S.stroke = null;
  }
  function stopLoops() { sfx('stopLoop', 'brush'); sfx('stopLoop', 'knife'); sfx('stopLoop', 'rasp'); sfx('stopLoop', 'pick'); }

  function processStroke(dt) {
    var st = S.stroke; if (!st) return;
    var pathLen = 0;
    while (st.queue.length) {
      var p = st.queue.shift();
      var tx = p.x, ty = p.y - st.off, h = screenToHoof(tx, ty);
      var dx = h.x - st.hx, dy = h.y - st.hy, d = Math.sqrt(dx * dx + dy * dy);
      st.tipSX = tx; st.tipSY = ty;
      if (d < 0.01) continue;
      var ux = dx / d, uy = dy / d;
      st.dirx = lerp(st.dirx, ux, 0.5); st.diry = lerp(st.diry, uy, 0.5);
      var tang = Math.atan2(uy, ux), da = tang - st.ang;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      st.ang += da * 0.35;
      pathLen += d; st.moved += d;
      if (st.grab) { st.hx = h.x; st.hy = h.y; continue; }
      var sp = spacing(S.tool, st), n = Math.max(1, Math.ceil(d / sp));
      for (var k = 1; k <= n; k++) {
        var t = k / n;
        applyStep(S.tool, st.hx + dx * t, st.hy + dy * t, d / n, ux, uy);
      }
      st.hx = h.x; st.hy = h.y;
      if (S.tool === 'pick') {   // dragging the hook across a stone catches it
        var cs = findStone(h.x, h.y, 14 / (Lay.sc || 1));
        if (cs) { grabStone(st, cs, h); continue; }
      }
      if (S.tool === 'nippers') {
        st.biteAcc += d;
        if (st.biteAcc >= 15 && S.t - st.lastBite > 0.07) { st.biteAcc = 0; bite(h.x, h.y, st); }
      }
    }
    var inst = pathLen / Math.max(dt, 1e-3);
    st.speed = lerp(st.speed, inst, 0.3);
    if (pathLen < 0.01) st.speed *= Math.max(0, 1 - dt * 8);
  }
  function spacing(tool, st) {
    var sf = speedF(st);
    if (tool === 'brush') return (30 + sf * 14) * 0.26;
    if (tool === 'rasp') return (20 + sf * 8) * 0.3;
    if (tool === 'knife') return 3.5;
    return 4;
  }
  function speedF(st) { return clamp((st ? st.speed : 0) / 900, 0, 1); }

  function applyStep(tool, x, y, dd, ux, uy) {
    var st = S.stroke, sf = speedF(st), Ls = S.layers;
    var dirt = Ls.dirt, ds = Ls.deadSole, rot = Ls.rot, og = Ls.overgrowth, re = Ls.roughEdge;
    var m, cover, r;
    if (tool === 'brush') {
      r = 30 + sf * 14;
      m = matAt(dirt, x, y, r * 0.6);
      erase(dirt, 'soft', x, y, r, 0.22 - 0.06 * sf);
      if (m > 0.04) {
        st.emit += m * dd * (0.32 + sf * 0.3);
        var n = st.emit | 0; st.emit -= n;
        if (n) spawnMud(x, y, ux, uy, n, sf);
        if (Math.random() < m * dd * 0.03 * (0.4 + sf)) spawnClump(x, y, ux, uy, sf);
      }
      st.matNow = Math.max(st.matNow, m);
      S.comfort = Math.min(1, S.comfort + dd * 0.00004);
    } else if (tool === 'knife') {
      r = 15 + sf * 5;
      cover = matAt(dirt, x, y, 5);
      m = matAt(ds, x, y, 7);
      erase(ds, 'mid', x, y, r, (0.42 + 0.15 * sf) * (1 - 0.88 * cover));
      var rc = Math.max(matAt(ds, x, y, 3), cover);
      var rm = matAt(rot, x, y, 8);
      erase(rot, 'mid', x, y, r * 0.9, 0.34 * (1 - 0.92 * rc));
      st.matNow = Math.max(st.matNow, m, rm * (1 - rc));
      if (cover > 0.35 && m > 0.1) { S.coverT += dd * 0.02; if (S.coverT > 1) hintOnce('cover', '泥巴太厚了，先用刷子刷掉'); }
      if (m > 0.06 && cover < 0.4) {
        if (!st.curl) {
          var base = pick(S.rgb.deadSole);
          st.curl = { segs: [], acc: 0, w: Math.max(6, r * 1.3 * Lay.sc), rgb: base, sign: Math.random() < 0.5 ? -1 : 1, shade: [rgbStr(base, 1)] };
        }
        st.curl.acc += dd * Math.min(1, m * 1.3);
        while (st.curl.acc >= 4) { st.curl.acc -= 4; st.curl.segs.push({ len: 4, ang: Math.atan2(uy, ux), age: 0, n: rand(-0.06, 0.06) }); }
        if (st.curl.segs.length > 44) releaseCurl();
        if (Math.random() < m * dd * 0.05) spawnFlake(x, y, ux, uy);
      }
      if (rm > 0.06 && rc < 0.5 && Math.random() < rm * dd * 0.06) { spawnBlob(x, y, ux, uy); }
      if (inSole(x, y) && m < 0.05 && cover < 0.1 && matAt(rot, x, y, 16) < 0.05 && matAt(ds, x, y, 12) < 0.08) S.offend = 'knife';
    } else if (tool === 'rasp') {
      r = 20 + sf * 8;
      cover = matAt(dirt, x, y, 5);
      m = matAt(re, x, y, 8);
      erase(re, 'rasp', x, y, r, (0.2 + 0.08 * sf) * (1 - 0.85 * cover));
      if (m > 0.04 && cover < 0.5) {
        st.emit += m * dd * 0.7; var nd = st.emit | 0; st.emit -= nd;
        if (nd) spawnDust(x, y, nd, S.rgb.rough, 1);
      }
      st.matNow = Math.max(st.matNow, m * (1 - cover));
      if (sdAt(x, y) > 0 && matAt(re, x, y, 18) < 0.04 && cover < 0.1) S.offend = 'rasp';
    } else if (tool === 'pick') {
      r = 10;
      var c2 = Math.max(matAt(ds, x, y, 3), matAt(dirt, x, y, 3));
      m = matAt(rot, x, y, 6);
      erase(rot, 'hard', x, y, r, 0.16 * (1 - 0.92 * c2));
      if (m > 0.08 && c2 < 0.5 && Math.random() < m * dd * 0.045) spawnBlob(x, y, ux, uy);
      st.matNow = Math.max(st.matNow, m * (1 - c2));
    }
  }

  function bite(x, y, st) {
    var og = S.layers.overgrowth, dirt = S.layers.dirt, r = 23;
    st.lastBite = S.t;
    S.nipOpen = 0;
    var mean = matMean(og, x, y, r * 0.8), sd = sdAt(x, y);
    if (!og || !og.present || og.done || mean < 0.025) {
      sfx('nip', 0.1);
      if (sd > 7) addOuch(0.4, 'nippers');
      return false;
    }
    var verts = [], a0 = rand(0, 6.28);
    for (var i = 0; i < 11; i++) { var a = a0 + i / 11 * 6.2832 + rand(-0.15, 0.15), q = r * rand(0.8, 1.06); verts.push({ x: x + Math.cos(a) * q, y: y + Math.sin(a) * q }); }
    var sz = Math.ceil(2 * r + 8), bx = Math.floor(x - sz / 2), by = Math.floor(y - sz / 2);
    var spr = mk(sz), sx = spr._ctx;
    sx.save(); sx.translate(-bx, -by); sx.fillStyle = '#fff'; polyPath(sx, verts); sx.fill(); sx.restore();
    sx.globalCompositeOperation = 'source-in'; sx.drawImage(og.canvas, -bx, -by);
    if (dirt && dirt.present && !dirt.done) { sx.globalCompositeOperation = 'source-atop'; sx.drawImage(dirt.canvas, -bx, -by); }
    sx.globalCompositeOperation = 'source-over';
    // cut-edge highlight to make the chunk read as solid horn
    var oc = og.ctx;
    oc.save(); oc.globalCompositeOperation = 'destination-out'; oc.fillStyle = '#000'; polyPath(oc, verts); oc.fill(); oc.restore();
    markDirty(og, bx, by, sz, sz);
    if (dirt && dirt.present && !dirt.done) {
      // mud sitting on the cut horn goes with it: erase dirt in (bite - target outline)
      var mm = mk(sz), mx = mm._ctx;
      mx.save(); mx.translate(-bx, -by); mx.fillStyle = '#000'; polyPath(mx, verts); mx.fill();
      mx.globalCompositeOperation = 'destination-out'; polyPath(mx, S.hoof.outline); mx.fill(); mx.restore();
      var dc = dirt.ctx; dc.globalCompositeOperation = 'destination-out'; dc.drawImage(mm, bx, by); dc.drawImage(spr, bx, by); dc.globalCompositeOperation = 'source-over';
      markDirty(dirt, bx, by, sz, sz);
    }
    var cx = S.hoof.center ? S.hoof.center.x : 256, cy = S.hoof.center ? S.hoof.center.y : 270;
    var ox = x - cx, oy = y - cy, ol = Math.hypot(ox, oy) || 1;
    var s = hoofToScreen(x, y), size = clamp(mean * 1.4, 0.15, 1);
    addP({ type: 'chunk', sprite: spr, scale: Lay.sc, x: s.x, y: s.y, vx: ox / ol * rand(120, 240) + rand(-40, 40), vy: oy / ol * 120 - rand(160, 300),
      rot: 0, vr: rand(-5, 5), rad: sz * Lay.sc * 0.32, size: size, life: 8 });
    spawnDust(x, y, 6, S.rgb.overgrowth, 1);
    for (var q2 = 0; q2 < 2 + size * 4; q2++) {
      var cs = hoofToScreen(x + rand(-10, 10), y + rand(-10, 10));
      addP({ type: 'flake', x: cs.x, y: cs.y, vx: ox / ol * rand(60, 220) + rand(-60, 60), vy: -rand(120, 320), w: rand(2.5, 6), h: rand(2, 4),
        col: rgbStr(pick(S.rgb.overgrowth), rand(0.8, 1.25)), rot: rand(0, 6), vr: rand(-12, 12), life: 2 });
    }
    sfx('nip', size); shake(2.5 + 3 * size); buzz(14);
    if (sd > 14) addOuch(0.3, 'nippers');
    return true;
  }

  function updateGrab(dt) {
    var st = S.stroke; if (!st || !st.grab) return;
    var s = st.grab;
    var px = st.hx - st.grabOX - s.x, py = st.hy - st.grabOY - s.y, pull = Math.hypot(px, py);
    var thr = Math.max(s.r * 2, 24);
    var amt = clamp(pull / thr, 0, 1);
    s.pull = amt;
    var lim = s.r * 0.7, k = Math.min(1, lim / (pull * 0.3 + 1e-3));
    var wig = Math.sin(S.t * 46) * amt * 2.2;
    s.dx = px * 0.3 * k + (py / (pull || 1)) * wig; s.dy = py * 0.3 * k - (px / (pull || 1)) * wig;
    s.rot = amt * 0.4 * Math.sin(S.t * 23);
    if (amt > 0.15) { sfx('stoneTug', amt); if (Math.random() < dt * 8) buzz(6); }
    if (pull > thr) {
      s.out = true; s.grabbed = false; st.grab = null;
      var sc = hoofToScreen(s.x + s.dx, s.y + s.dy), ux = px / (pull || 1), uy = py / (pull || 1);
      if (s.sprite) addP({ type: 'stone', sprite: s.sprite, scale: Lay.sc, x: sc.x, y: sc.y, vx: ux * rand(380, 560) + (ux >= 0 ? 1 : -1) * 140, vy: uy * 300 - rand(480, 640), rot: 0, vr: rand(-9, 9), rad: s.r * Lay.sc, life: 7 });
      spawnDust(s.x, s.y, 10, S.rgb.dirt, 1.5);
      for (var i = 0; i < 6; i++) spawnMud(s.x, s.y, ux, uy, 1, 0.6);
      sfx('stonePop'); shake(6); buzz(25);
      addP({ type: 'float', x: sc.x, y: sc.y - 10, text: '啵！', size: 20, col: '#fff4c8', life: 0.8 });
      S.comfort = Math.min(1, S.comfort + 0.05);
    }
  }

  // ---- game update ---------------------------------------------------------
  function hasWork(tool) {
    var L0 = S.layers;
    if (tool === 'brush') return L0.dirt && !L0.dirt.done;
    if (tool === 'pick') { for (var i = 0; i < S.stones.length; i++) if (!S.stones[i].out) return true; return false; }
    if (tool === 'nippers') return L0.overgrowth && !L0.overgrowth.done;
    if (tool === 'knife') return (L0.deadSole && !L0.deadSole.done) || (L0.rot && !L0.rot.done);
    if (tool === 'rasp') return L0.roughEdge && !L0.roughEdge.done;
    return false;
  }
  function progress() {
    var per = {}, sum = 0, n = 0;
    for (var i = 0; i < WORK.length; i++) {
      var ly = S.layers[WORK[i]], p = layerProgress(ly);
      per[WORK[i]] = p;
      if (ly && ly.present) { sum += ly.done ? 1 : p; n++; }
    }
    var out = 0; for (i = 0; i < S.stones.length; i++) if (S.stones[i].out) out++;
    var tot = S.stones.length;
    sum += out * 0.3; n += tot * 0.3;
    var raw = {}; for (i = 0; i < WORK.length; i++) raw[WORK[i]] = rawProgress(S.layers[WORK[i]]);
    return { overall: n ? sum / n : 1, perLayer: per, raw: raw, stones: { total: tot, out: out, remaining: tot - out } };
  }
  function clearOutsideOutline(ly) {
    if (!ly || !ly.present || ly.done) return;
    var m = mk(HS), x = m._ctx;
    x.fillStyle = '#000'; x.fillRect(0, 0, HS, HS);
    x.globalCompositeOperation = 'destination-out'; polyPath(x, S.hoof.outline); x.fill();
    ly.ctx.globalCompositeOperation = 'destination-out'; ly.ctx.drawImage(m, 0, 0); ly.ctx.globalCompositeOperation = 'source-over';
    markDirty(ly, 0, 0, HS, HS);
  }
  function layerComplete(ly) {
    if (ly.name === 'overgrowth') { // the hoof got smaller: gently push the camera in
      clearOutsideOutline(S.layers.dirt);
      var ob = S.olBox, hb = S.hoofBox;
      S.boxTo = { x: Math.max(hb.x, ob.x - 26), y: Math.max(hb.y, ob.y - 26), w: 0, h: 0 };
      S.boxTo.w = Math.min(hb.x + hb.w, ob.x + ob.w + 26) - S.boxTo.x; S.boxTo.h = Math.min(hb.y + hb.h, ob.y + ob.h + 26) - S.boxTo.y;
    }
    ly.done = true; ly.fade = 1; ly.remain = 0;
    S.sweeps.push({ t: 0 });
    spawnSparkles(16);
    sfx('layerDone'); buzz(30);
    S.comfort = Math.min(1, S.comfort + 0.08);
    S.ringPulse = 1;
    var s = hoofToScreen(S.hoof.center.x, S.hoof.center.y - 40);
    var _now = Date.now(); if (!S._lastDoneT || _now - S._lastDoneT > 1500) S._doneStack = 0; S._lastDoneT = _now; var _off = (S._doneStack++) * 34;
    addP({ type: 'float', x: s.x, y: s.y + _off, text: LAYER_NAMES[ly.name] + ' 完成！', size: 22, col: '#fff2b0', life: 1.4 });
  }
  function updatePlay(dt) {
    if (!S.hoof) return;
    if (S.timerOn && S.completeT < 0) S.timer += dt;
    S.offend = null;
    var st = S.stroke;
    if (st) {
      st.matNow = 0;
      processStroke(dt);
      updateGrab(dt);
      if (st.curl) for (var i = 0; i < st.curl.segs.length; i++) st.curl.segs[i].age += dt;
      var sp = clamp(st.speed / 700, 0, 1);
      if (S.tool === 'brush' || S.tool === 'knife' || S.tool === 'rasp') sfx2('loop', S.tool, sp * (st.matNow > 0.04 ? 1 : 0.3));
      else if (S.tool === 'pick' && !st.grab) sfx2('loop', 'pick', st.matNow > 0.05 ? sp : 0);
    }
    // stones springing back
    for (i = 0; i < S.stones.length; i++) {
      var s = S.stones[i];
      if (!s.grabbed && !s.out && (s.dx || s.dy)) {
        s.vx += (-s.dx * 260 - s.vx * 14) * dt; s.vy += (-s.dy * 260 - s.vy * 14) * dt;
        s.dx += s.vx * dt; s.dy += s.vy * dt; s.rot *= 1 - dt * 8; s.pull = Math.max(0, s.pull - dt * 3);
        if (Math.abs(s.dx) + Math.abs(s.dy) + Math.abs(s.vx) + Math.abs(s.vy) < 0.05) { s.dx = s.dy = s.vx = s.vy = 0; }
      }
    }
    // comfort / ouch
    var moving = st && st.speed > 40;
    if (S.offend && moving) addOuch(dt * 0.6 * (0.5 + speedF(st)), S.offend);
    else S.ouch = Math.max(0, S.ouch - dt * 0.45);
    if (S.ouch >= 1 && S.flinchT < 0.2) flinch();
    S.comfort = Math.min(1, S.comfort + dt * 0.01);
    S.flinchT = Math.max(0, S.flinchT - dt * 1.6);
    // measure + progress
    for (i = 0; i < WORK.length; i++) {
      var ly = S.layers[WORK[i]]; if (!ly) continue;
      measure(ly);
      if (ly.present && !ly.done && rawProgress(ly) >= DONE_T) layerComplete(ly);
      if (ly.done && ly.fade > 0) {
        ly.fade -= dt * 1.8; compDirty(0, 0, HS, HS);
        if (ly.fade <= 0) { ly.fade = 0; ly.ctx.clearRect(0, 0, HS, HS); ly.cur.fill(0); }
      }
    }
    var pr = progress();
    var step = Math.floor(pr.overall * 10 + 1e-6);
    if (step > S.lastDing) { S.lastDing = step; if (step < 10) { sfx('ding', step); S.ringPulse = 0.6; } }
    for (i = S.sweeps.length - 1; i >= 0; i--) { S.sweeps[i].t += dt; if (S.sweeps[i].t > 1.1) S.sweeps.splice(i, 1); }
    // camera push-in after trimming (never mid-stroke, so the mapping under the finger stays put)
    if (S.boxTo && !S.stroke) {
      var bt0 = S.boxTo, hb0 = S.hoofBox, kz = 1 - Math.exp(-dt * 3.5);
      hb0.x += (bt0.x - hb0.x) * kz; hb0.y += (bt0.y - hb0.y) * kz; hb0.w += (bt0.w - hb0.w) * kz; hb0.h += (bt0.h - hb0.h) * kz;
      if (Math.abs(bt0.w - hb0.w) + Math.abs(bt0.h - hb0.h) + Math.abs(bt0.x - hb0.x) < 0.5) { S.hoofBox = { x: bt0.x, y: bt0.y, w: bt0.w, h: bt0.h }; S.boxTo = null; }
      layout();
    }
    // jerk spring + shake
    var j = S.jerk;
    j.vx += (-j.x * 170 - j.vx * 13) * dt; j.vy += (-j.y * 170 - j.vy * 13) * dt; j.vr += (-j.r * 170 - j.vr * 13) * dt;
    j.x += j.vx * dt; j.y += j.vy * dt; j.r += j.vr * dt;
    S.shake = Math.max(0, S.shake - dt * 30);
    S.shakeX = rand(-1, 1) * S.shake; S.shakeY = rand(-1, 1) * S.shake;
    S.nipOpen = Math.min(1, S.nipOpen + dt * 7);
    S.ringPulse = Math.max(0, S.ringPulse - dt * 2);
    // smart assist
    S.assistT -= dt;
    if (S.assistT <= 0) {
      S.assistT = 0.3; S.assist = null;
      if (!hasWork(S.tool)) {
        var order = ['brush', 'pick', 'nippers', 'rasp', 'knife'];
        for (i = 0; i < order.length; i++) if (S.tools.indexOf(order[i]) >= 0 && hasWork(order[i])) { S.assist = order[i]; break; }
      }
    }
    // completion
    if (S.completeT < 0 && pr.overall >= 0.9999 && !(st && st.grab)) {
      var allDone = true;
      for (i = 0; i < WORK.length; i++) { var l2 = S.layers[WORK[i]]; if (l2 && l2.present && !l2.done) allDone = false; }
      if (allDone) { S.completeT = 0; S.timerOn = false; spawnSparkles(30); }
    }
    if (S.completeT >= 0) {
      S.completeT += dt;
      if (S.completeT > 1.3 && S.screen === 'play') showComplete();
    }
    // blink
    if (S.t > S.blinkAt) { S.blinkAt = S.t + rand(2, 5); S.blinkStart = S.t; }
    var bt = S.t - (S.blinkStart || -9); S.blink = bt < 0.16 ? Math.sin(bt / 0.16 * Math.PI) : 0;
  }
  function showComplete() {
    strokeEnd();
    S.screen = 'complete';
    if (W.Plat) { W.Plat.stop(); if (!S.endless && S.levelIndex === LEVELS.length - 1) W.Plat.happy(); }
    redrawComp();
    S.after = mk(HS); S.after._ctx.drawImage(S.comp, 0, 0);
    var t = S.timer, par = S.def.par;
    var stars = 1 + (t <= par ? 1 : 0) + (S.flinches === 0 ? 1 : 0);
    if (S.flinches >= 3 && stars > 1) stars--;
    if (W.Plat) W.Plat.levelEnd(true, { stars: stars });
    S.card = { t: 0, stars: stars, slider: 0.85, dragging: false, starSfx: 0, time: t, par: par, newBest: false };
    if (!S.endless) {
      var key = String(S.levelIndex + 1), prev = save.stars[key] || 0;
      if (stars > prev) save.stars[key] = stars;
      if (!save.best[key] || t < save.best[key]) { if (save.best[key]) S.card.newBest = true; save.best[key] = Math.round(t * 10) / 10; }
      save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, S.levelIndex + 2));
    } else {
      S.endlessN++; save.endless = Math.max(save.endless || 0, S.endlessN);
    }
    writeSave();
    sfx('complete');
    setTimeout(function () { sfx('bray'); }, 450);
    buzz(40);
  }

  // ---- render --------------------------------------------------------------
  function render() {
    var c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    S.btns = [];
    if (!art('drawBackground', c, cw, ch, S.t)) { /* drawBackground returns undefined normally */ }
    if (S.screen === 'title') renderTitle(c);
    else if (S.screen === 'map') renderMap(c);
    else if (S.screen === 'loading') renderLoading(c);
    else { renderPlay(c); if (S.screen === 'complete') renderComplete(c); }
  }
  function btn(id, x, y, w, h) { S.btns.push({ id: id, x: x, y: y, w: w, h: h }); }
  function hitBtn(x, y) {
    for (var i = S.btns.length - 1; i >= 0; i--) { var b = S.btns[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; }
    return null;
  }
  function panel(c, x, y, w, h, r, fill, stroke) {
    c.save(); c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 14; c.shadowOffsetY = 4;
    rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); c.restore();
    if (stroke) { rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r); c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke(); }
  }
  function button(c, id, label, x, y, w, h, primary, size) {
    var pressed = S.ptr && S.ptr.btn === id;
    var g = c.createLinearGradient(0, y, 0, y + h);
    if (primary) { g.addColorStop(0, '#ffb547'); g.addColorStop(1, '#e8862a'); } else { g.addColorStop(0, '#fff6e6'); g.addColorStop(1, '#ecdcc0'); }
    c.save(); if (pressed) { c.translate(x + w / 2, y + h / 2); c.scale(0.95, 0.95); c.translate(-x - w / 2, -y - h / 2); }
    panel(c, x, y, w, h, h / 2, g, primary ? 'rgba(120,60,0,0.35)' : 'rgba(120,90,50,0.25)');
    txt(c, label, x + w / 2, y + h / 2 + 1, size || 17, primary ? '#fff' : '#6b4a2b', 'center', 'bold');
    c.restore();
    btn(id, x, y, w, h);
  }
  function drawStar(c, x, y, r, filled, scale) {
    c.save(); c.translate(x, y); if (scale != null) c.scale(scale, scale);
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath();
    if (filled) {
      var g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#fff07a'); g.addColorStop(1, '#f5a623');
      c.fillStyle = g; c.fill(); c.strokeStyle = '#c87a10'; c.lineWidth = Math.max(1, r * 0.08); c.stroke();
    } else { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fill(); c.strokeStyle = 'rgba(120,90,60,0.5)'; c.lineWidth = Math.max(1, r * 0.06); c.stroke(); }
    c.restore();
  }
  function muteButton(c, x, y, s) {
    var m = !!(W.Sfx && W.Sfx.muted);
    panel(c, x, y, s, s, s / 2, 'rgba(255,248,235,0.88)', 'rgba(120,90,50,0.3)');
    c.save(); c.translate(x + s / 2, y + s / 2); var k = s / 40;
    c.fillStyle = '#6b4a2b'; c.beginPath();
    c.moveTo(-10 * k, -4 * k); c.lineTo(-5 * k, -4 * k); c.lineTo(2 * k, -10 * k); c.lineTo(2 * k, 10 * k); c.lineTo(-5 * k, 4 * k); c.lineTo(-10 * k, 4 * k); c.closePath(); c.fill();
    c.strokeStyle = '#6b4a2b'; c.lineWidth = 2.2 * k; c.lineCap = 'round';
    if (m) { c.beginPath(); c.moveTo(6 * k, -5 * k); c.lineTo(14 * k, 5 * k); c.moveTo(14 * k, -5 * k); c.lineTo(6 * k, 5 * k); c.stroke(); }
    else { c.beginPath(); c.arc(3 * k, 0, 6 * k, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(3 * k, 0, 11 * k, -0.9, 0.9); c.stroke(); }
    c.restore();
    btn('mute', x - 6, y - 6, s + 12, s + 12);
  }
  function backButton(c, id, x, y, s) {
    panel(c, x, y, s, s, s / 2, 'rgba(255,248,235,0.88)', 'rgba(120,90,50,0.3)');
    c.strokeStyle = '#6b4a2b'; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x + s * 0.58, y + s * 0.28); c.lineTo(x + s * 0.38, y + s * 0.5); c.lineTo(x + s * 0.58, y + s * 0.72); c.stroke();
    btn(id, x - 6, y - 6, s + 12, s + 12);
  }

  function renderTitle(c) {
    var t = S.t, cx = cw / 2, top = safe.t;
    var g = c.createRadialGradient(cx, ch * 0.38, 10, cx, ch * 0.38, ch * 0.6);
    g.addColorStop(0, 'rgba(255,240,200,0.35)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    var hs = Math.min(cw * 0.55, ch * 0.3);
    var hy = top + ch * 0.36 + Math.sin(t * 2.2) * 6;
    art('drawDonkeyHead', c, cx, hy, hs, { mood: 0.85 + 0.15 * Math.sin(t * 1.3), blink: S.blink, flinch: 0, coat: 'grey', t: t });
    var ty = top + ch * 0.12 + 20;
    c.save(); c.shadowColor = 'rgba(60,30,10,0.55)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    txt(c, '修驴蹄', cx, ty, Math.min(76, cw * 0.19), '#fff6e0', 'center', 'bold'); c.restore();
    c.lineWidth = 2; c.strokeStyle = 'rgba(110,60,20,0.6)'; c.font = font(Math.min(76, cw * 0.19), 'bold'); c.strokeText('修驴蹄', cx, ty);
    txt(c, '刷泥 · 剪蹄 · 削蹄底 · 超解压', cx, ty + Math.min(56, cw * 0.14), 16, 'rgba(255,246,224,0.92)', 'center');
    // fanned tool icons
    var iy = hy + hs * 0.62 + 30, n = TOOLS.length, sp = Math.min(64, cw / 6.2);
    for (var i = 0; i < n; i++) {
      var x = cx + (i - (n - 1) / 2) * sp, y = iy + Math.abs(i - 2) * 6 + Math.sin(t * 3 + i) * 3;
      panel(c, x - sp * 0.42, y - sp * 0.42, sp * 0.84, sp * 0.84, sp * 0.24, 'rgba(255,248,235,0.85)', 'rgba(120,90,50,0.25)');
      art('drawToolIcon', c, TOOLS[i], x, y, sp * 0.7, false);
    }
    var by = Math.min(ch - safe.b - 120, iy + sp + 40), bw = Math.min(260, cw - 80);
    var pulse = 1 + 0.04 * Math.sin(t * 4);
    c.save(); c.translate(cx, by + 30); c.scale(pulse, pulse); c.translate(-cx, -by - 30);
    button(c, 'start', '开始修蹄', cx - bw / 2, by, bw, 60, true, 22);
    c.restore();
    txt(c, '手指按住拖动，工具在手指上方工作', cx, by + 84, 13, 'rgba(255,246,224,0.8)', 'center');
    muteButton(c, cw - safe.r - 56, top + 12, 42);
  }

  function renderLoading(c) {
    c.fillStyle = 'rgba(40,24,12,0.3)'; c.fillRect(0, 0, cw, ch);
    art('drawDonkeyHead', c, cw / 2, ch * 0.42 + Math.sin(S.t * 6) * 5, Math.min(160, cw * 0.4), { mood: 0.8, blink: S.blink, flinch: 0, coat: 'grey', t: S.t });
    txt(c, '正在牵驴过来…', cw / 2, ch * 0.42 + Math.min(160, cw * 0.4) * 0.75, 18, '#fff6e0', 'center', 'bold');
  }
  function mapLayout() {
    var top = safe.t + 70, bottom = ch - safe.b - 96, cols = 3, rows = 4;
    var gw = Math.min(cw - safe.l - safe.r - 28, 520), cwid = (gw - (cols - 1) * 10) / cols;
    var chei = Math.min(140, (bottom - top - (rows - 1) * 10) / rows);
    var x0 = (cw - gw) / 2;
    return { top: top, x0: x0, cwid: cwid, chei: chei, gw: gw, bottom: bottom };
  }
  function renderMap(c) {
    var t = S.t, M = mapLayout();
    c.fillStyle = 'rgba(40,24,12,0.25)'; c.fillRect(0, 0, cw, ch);
    var total = 0; for (var k in save.stars) total += save.stars[k] | 0;
    txt(c, '选一头驴驴', safe.l + 72, safe.t + 34, 24, '#fff6e0', 'left', 'bold');
    drawStar(c, cw - safe.r - 118, safe.t + 34, 11, true);
    txt(c, total + '/' + LEVELS.length * 3, cw - safe.r - 102, safe.t + 35, 16, '#fff6e0', 'left', 'bold');
    backButton(c, 'toTitle', safe.l + 16, safe.t + 14, 40);
    muteButton(c, cw - safe.r - 54, safe.t + 14, 40);
    for (var i = 0; i < LEVELS.length; i++) {
      var col = i % 3, row = (i / 3) | 0, x = M.x0 + col * (M.cwid + 10), y = M.top + row * (M.chei + 10);
      var lv = LEVELS[i], locked = i + 1 > save.unlocked, stars = save.stars[String(i + 1)] | 0;
      var pressed = S.ptr && S.ptr.btn === 'lv' + i;
      c.save(); if (pressed) { c.translate(x + M.cwid / 2, y + M.chei / 2); c.scale(0.95, 0.95); c.translate(-x - M.cwid / 2, -y - M.chei / 2); }
      panel(c, x, y, M.cwid, M.chei, 16, locked ? 'rgba(90,70,55,0.75)' : 'rgba(255,248,235,0.94)', locked ? null : 'rgba(120,90,50,0.25)');
      var hsz = Math.min(M.cwid * 0.62, M.chei * 0.52);
      if (!locked) {
        art('drawDonkeyHead', c, x + M.cwid / 2, y + M.chei * 0.42, hsz * 0.92, { mood: stars ? 1 : 0.6, blink: (i * 7 + Math.floor(t * 0.7)) % 9 === 0 ? 1 : 0, flinch: 0, coat: lv.coat, t: t + i });
        txt(c, (i + 1) + ' · ' + lv.name, x + M.cwid / 2, y + M.chei * 0.74, Math.min(15, M.cwid * 0.13), '#6b4a2b', 'center', 'bold');
        for (var s = 0; s < 3; s++) drawStar(c, x + M.cwid / 2 + (s - 1) * 17, y + M.chei * 0.89, 7, s < stars);
        if (i + 1 === save.unlocked && !stars) {
          c.strokeStyle = 'rgba(255,170,60,' + (0.5 + 0.4 * Math.sin(t * 4)) + ')'; c.lineWidth = 3; rr(c, x + 1.5, y + 1.5, M.cwid - 3, M.chei - 3, 15); c.stroke();
        }
      } else {
        c.fillStyle = 'rgba(255,240,220,0.55)';
        var lx = x + M.cwid / 2, ly = y + M.chei * 0.45;
        rr(c, lx - 13, ly - 4, 26, 21, 4); c.fill();
        c.strokeStyle = 'rgba(255,240,220,0.55)'; c.lineWidth = 3.5; c.beginPath(); c.arc(lx, ly - 5, 8, Math.PI, 0); c.stroke();
        txt(c, '第' + (i + 1) + '关', lx, y + M.chei * 0.8, 13, 'rgba(255,240,220,0.6)', 'center');
      }
      c.restore();
      if (!locked) btn('lv' + i, x, y, M.cwid, M.chei);
      else if (i === save.unlocked && W.Plat && W.Plat.canReward) { // portal build: rewarded ad unlocks the next donkey early
        txt(c, '🎬 解锁', x + M.cwid / 2, y + M.chei * 0.62, 14, '#fff6e0', 'center', 'bold');
        btn('rewardUnlock', x, y, M.cwid, M.chei);
      }
    }
    var ey = ch - safe.b - 80, ew = Math.min(M.gw, 320);
    var unlockedEndless = save.unlocked >= 4 || (save.stars['3'] | 0) > 0;
    if (unlockedEndless) {
      button(c, 'endless', '无尽模式' + (save.endless ? '  ·  最多 ' + save.endless + ' 只' : ''), (cw - ew) / 2, ey, ew, 54, true, 18);
    } else {
      panel(c, (cw - ew) / 2, ey, ew, 54, 27, 'rgba(90,70,55,0.6)');
      txt(c, '无尽模式（通过第3关解锁）', cw / 2, ey + 28, 15, 'rgba(255,240,220,0.7)', 'center');
    }
  }

  function hoofTransform(c, withJerk) {
    var sc = Lay.sc, hc = S.hoof.center || { x: 256, y: 270 };
    var px = Lay.ox + hc.x * sc, py = Lay.oy + hc.y * sc;
    c.translate(px + (withJerk ? S.jerk.x + S.shakeX : 0), py + (withJerk ? S.jerk.y + S.shakeY : 0));
    if (withJerk) c.rotate(S.jerk.r * 0.08);
    c.scale(sc, sc); c.translate(-hc.x, -hc.y);
  }
  function renderPlay(c) {
    var hoof = S.hoof;
    if (!hoof) { txt(c, '蹄子生成失败', cw / 2, ch / 2, 18, '#fff'); renderHUD(c); renderToolbar(c); return; }
    redrawComp();
    c.save();
    var hc = hoof.center, sc = Lay.sc;
    // leg fur: drawn in screen space at the (jerked) hoof origin
    c.save(); c.translate(S.jerk.x + S.shakeX, S.jerk.y + S.shakeY);
    art('drawLegFur', c, hoof, Lay.ox, Lay.oy, sc);
    c.restore();
    hoofTransform(c, true);
    c.imageSmoothingEnabled = true;
    c.drawImage(S.comp, 0, 0);
    // guide outline while overgrowth remains
    var og = S.layers.overgrowth;
    if (og && og.present && !og.done && c.setLineDash) {
      var strong = S.tool === 'nippers';
      c.setLineDash([8 / sc, 6 / sc]); c.lineDashOffset = -S.t * 14 / sc;
      polyPath(c, hoof.outline);
      c.lineWidth = (strong ? 4.5 : 3.2) / sc; c.strokeStyle = strong ? 'rgba(40,20,8,0.55)' : 'rgba(40,20,8,0.3)'; c.stroke();
      c.lineWidth = (strong ? 2.2 : 1.5) / sc; c.strokeStyle = strong ? 'rgba(255,248,215,0.95)' : 'rgba(255,248,215,0.55)'; c.stroke();
      c.setLineDash([]);
    }
    // stones
    for (var i = 0; i < S.stones.length; i++) {
      var s = S.stones[i]; if (s.out || !s.sprite) continue;
      if (s.pull > 0.05) { c.fillStyle = 'rgba(20,10,5,' + (0.5 * s.pull) + ')'; c.beginPath(); c.ellipse(s.x, s.y + 1, s.r * 0.95, s.r * 0.8, 0, 0, 6.2832); c.fill(); }
      c.save(); c.translate(s.x + s.dx, s.y + s.dy); c.rotate(s.rot);
      var k = 1 + s.pull * 0.08;
      c.drawImage(s.sprite, -s.sprite.width / 2 * k, -s.sprite.height / 2 * k, s.sprite.width * k, s.sprite.height * k);
      c.restore();
      if (S.tool === 'pick' && !S.stroke) {
        c.strokeStyle = 'rgba(255,240,180,' + (0.35 + 0.3 * Math.sin(S.t * 5 + i)) + ')'; c.lineWidth = 2 / sc;
        c.beginPath(); c.arc(s.x, s.y, s.r + 5 + 2 * Math.sin(S.t * 5 + i), 0, 6.2832); c.stroke();
      }
    }
    // sparkle sweeps clipped to the outline
    for (i = 0; i < S.sweeps.length; i++) {
      var sw = S.sweeps[i], f = sw.t / 1.0, bx = S.olBox;
      c.save(); polyPath(c, hoof.outline); c.clip();
      c.globalCompositeOperation = 'lighter';
      var p0 = bx.x - 160 + (bx.w + 320) * f;
      var g = c.createLinearGradient(p0 - 70, bx.y, p0 + 70, bx.y + 60);
      g.addColorStop(0, 'rgba(255,250,220,0)'); g.addColorStop(0.5, 'rgba(255,250,220,' + (0.55 * (1 - f * 0.5)) + ')'); g.addColorStop(1, 'rgba(255,250,220,0)');
      c.fillStyle = g; c.fillRect(bx.x - 20, bx.y - 20, bx.w + 40, bx.h + 40);
      c.restore();
    }
    c.restore();
    // live shaving curl at the tip
    var st = S.stroke;
    if (st && st.curl && st.curl.segs.length > 1) {
      var gm = curlGeometry(st.curl, st.tipSX, st.tipSY);
      drawRibbon(c, gm.pts, gm.ws, gm.shades, 0, 0);
    }
    drawParticles(c);
    // tool in hand
    if (st || (S.hover && S.screen === 'play')) {
      var tx = st ? st.tipSX : S.hover.x, ty = st ? st.tipSY : S.hover.y;
      var ang = st ? st.ang : -Math.PI / 2;
      if (st && S.tool !== 'nippers' && S.tool !== 'pick') {
        var rr0 = (S.tool === 'brush' ? 30 + speedF(st) * 14 : S.tool === 'knife' ? 15 + speedF(st) * 5 : 20 + speedF(st) * 8) * Lay.sc;
        c.strokeStyle = S.ouch > 0.3 ? 'rgba(255,90,70,' + (0.25 + S.ouch * 0.4) + ')' : 'rgba(255,255,240,0.22)';
        c.lineWidth = 1.5; c.beginPath(); c.arc(tx, ty, rr0, 0, 6.2832); c.stroke();
      }
      if (st && st.off > 0) { // finger contact hint
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.arc(st.fx, st.fy, 16, 0, 6.2832); c.fill();
      }
      art('drawTool', c, S.tool, tx, ty, ang, Math.max(0.75, Lay.sc), { pressing: !!st, open: S.tool === 'nippers' ? S.nipOpen : 0 });
    }
    // flinch vignette
    if (S.flinchT > 0 || S.ouch > 0.4) {
      var a = Math.max(S.flinchT * 0.45, (S.ouch - 0.4) * 0.35);
      var vg = c.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
      vg.addColorStop(0, 'rgba(200,30,20,0)'); vg.addColorStop(1, 'rgba(200,30,20,' + a + ')');
      c.fillStyle = vg; c.fillRect(0, 0, cw, ch);
    }
    renderHUD(c);
    renderToolbar(c);
    renderToast(c);
  }
  function renderHUD(c) {
    var top = Lay.hudTop, pr = progress(), L0 = Lay;
    var g = c.createLinearGradient(0, 0, 0, top + L0.hudH + 10);
    g.addColorStop(0, 'rgba(40,24,12,0.55)'); g.addColorStop(1, 'rgba(40,24,12,0)');
    c.fillStyle = g; c.fillRect(0, 0, cw, top + L0.hudH + 10);
    var x0 = safe.l + 10;
    backButton(c, 'back', x0, top + 8, 36);
    var mood = clamp(S.comfort * 0.75 + pr.overall * 0.35 - S.ouch * 0.5, 0, 1);
    if (S.completeT >= 0) mood = 1;
    var hx = x0 + 36 + 42, hy = top + 44;
    art('drawDonkeyHead', c, hx, hy + S.flinchT * rand(-2, 2), 74, { mood: mood, blink: S.blink, flinch: Math.max(S.flinchT, clamp((S.ouch - 0.3) * 1.2, 0, 1)), coat: S.def ? S.def.coat : 'grey', t: S.t });
    if (S.ouch > 0.5) { txt(c, '!', hx + 32, hy - 26, 22, 'rgba(255,90,60,' + clamp((S.ouch - 0.5) * 2, 0, 1) + ')', 'center', 'bold'); }
    var nx = hx + 44;
    txt(c, S.def ? S.def.name : '', nx, top + 24, 18, '#fff6e0', 'left', 'bold');
    // comfort bar
    var bw = Math.max(60, Math.min(110, Lay.hudR - nx - 100)), by = top + 42;
    rr(c, nx, by, bw, 9, 4.5); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
    var cf = clamp(S.comfort - S.ouch * 0.35, 0, 1);
    rr(c, nx, by, Math.max(9, bw * cf), 9, 4.5); c.fillStyle = cf > 0.5 ? '#7ed36b' : cf > 0.25 ? '#f2c14e' : '#f06a4e'; c.fill();
    drawHeart(c, nx - 2, by + 4.5, 7);
    txt(c, '⏱ ' + fmtTime(S.timer), nx, top + 64, 14, 'rgba(255,246,224,0.9)', 'left');
    if (S.def && S.def.par) txt(c, '目标 ' + fmtTime(S.def.par), nx + 64, top + 64, 12, 'rgba(255,246,224,0.6)', 'left');
    // progress ring
    var rx = Lay.hudR - 44, ry = top + 42, rad = 30 + S.ringPulse * 4;
    c.beginPath(); c.arc(rx, ry, rad, 0, 6.2832); c.fillStyle = 'rgba(30,18,10,0.45)'; c.fill();
    c.lineWidth = 7; c.strokeStyle = 'rgba(255,255,255,0.15)'; c.beginPath(); c.arc(rx, ry, rad - 4, 0, 6.2832); c.stroke();
    c.strokeStyle = '#ffc04a'; c.lineCap = 'round'; c.beginPath(); c.arc(rx, ry, rad - 4, -Math.PI / 2, -Math.PI / 2 + 6.2832 * pr.overall); c.stroke(); c.lineCap = 'butt';
    txt(c, Math.floor(pr.overall * 100 + 1e-6) + '%', rx, ry + 1, 17, '#fff6e0', 'center', 'bold');
    // per-layer chips
    var chips = [];
    for (var i = 0; i < WORK.length; i++) { var ly = S.layers[WORK[i]]; if (ly && ly.present) chips.push({ name: LAYER_NAMES[WORK[i]], p: pr.perLayer[WORK[i]], col: LAYER_TINT[WORK[i]], done: ly.done }); }
    if (pr.stones.total) chips.push({ name: '石子', p: pr.stones.out / pr.stones.total, col: '#8d8a84', done: pr.stones.out === pr.stones.total, label: pr.stones.out + '/' + pr.stones.total });
    var hw = Lay.hudR - Lay.hudL, cwid = Math.min(68, (hw - 16) / Math.max(1, chips.length)), cxs = Lay.hudL + (hw - cwid * chips.length) / 2, cy = top + 88;
    var showLabel = cwid >= 58;
    for (i = 0; i < chips.length; i++) {
      var ch0 = chips[i], cx = cxs + i * cwid + 4, w = cwid - 8;
      rr(c, cx, cy - 9, w, 18, 9); c.fillStyle = 'rgba(30,18,10,0.45)'; c.fill();
      rr(c, cx, cy - 9, Math.max(18, w * ch0.p), 18, 9); c.fillStyle = ch0.done ? 'rgba(126,211,107,0.85)' : 'rgba(255,192,74,0.55)'; c.fill();
      c.beginPath(); c.arc(cx + 9, cy, 5, 0, 6.2832); c.fillStyle = ch0.col; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1; c.stroke();
      if (ch0.done || showLabel || ch0.label) txt(c, ch0.done ? '✓' : (ch0.label || ch0.name), cx + 9 + (w - 9) / 2, cy + 1, 11, '#fff6e0', 'center', 'bold');
    }
  }
  function drawHeart(c, x, y, s) {
    c.save(); c.translate(x, y); c.fillStyle = '#ff6b6b'; c.beginPath();
    c.moveTo(0, s * 0.35); c.bezierCurveTo(-s, -s * 0.3, -s * 0.5, -s, 0, -s * 0.4); c.bezierCurveTo(s * 0.5, -s, s, -s * 0.3, 0, s * 0.35); c.fill(); c.restore();
  }
  function toolbarSlots() {
    var n = S.tools.length, T = Lay.tb, out = [], i;
    if (T.vertical) {
      var sh = Math.min(86, (T.h - 12) / n), y0 = T.y + (T.h - sh * n) / 2;
      for (i = 0; i < n; i++) out.push({ tool: S.tools[i], x: T.x, y: y0 + i * sh, w: T.w, h: sh });
      return { slots: out, x: T.x, w: T.w, y: y0 - 6, h: sh * n + 12 };
    }
    var sw = (T.w - 16) / n;
    for (i = 0; i < n; i++) out.push({ tool: S.tools[i], x: T.x + 8 + i * sw, y: T.y, w: sw, h: T.h });
    return { slots: out, x: T.x, w: T.w, y: T.y, h: T.h };
  }
  function inToolbar(x, y) { var T = Lay.tb; return T && x >= T.x - 4 && x <= T.x + T.w + 4 && y >= T.y - 6 && y <= T.y + T.h + 40; }
  function renderToolbar(c) {
    var tb = toolbarSlots();
    panel(c, tb.x, tb.y, tb.w, tb.h, 22, 'rgba(58,38,24,0.88)', 'rgba(255,220,170,0.2)');
    for (var i = 0; i < tb.slots.length; i++) {
      var s = tb.slots[i], act = s.tool === S.tool, cx = s.x + s.w / 2, cy = s.y + s.h * 0.42;
      var pulse = S.assist === s.tool ? 0.5 + 0.5 * Math.sin(S.t * 6) : 0;
      if (act) { rr(c, s.x + 4, s.y + 5, s.w - 8, s.h - 10, 16); c.fillStyle = 'rgba(255,200,110,0.28)'; c.fill(); c.strokeStyle = 'rgba(255,214,140,0.8)'; c.lineWidth = 2; c.stroke(); }
      if (pulse > 0) {
        c.beginPath(); c.arc(cx, cy, s.w * 0.36 + pulse * 6, 0, 6.2832); c.fillStyle = 'rgba(255,230,140,' + (0.12 + 0.25 * pulse) + ')'; c.fill();
      }
      var size = s.w * 0.58 * (act ? 1.08 : 1) * (1 + pulse * 0.1);
      c.save(); if (act) c.translate(0, -3);
      art('drawToolIcon', c, s.tool, cx, cy, size, act);
      c.restore();
      txt(c, TOOL_NAMES[s.tool], cx, s.y + s.h - 14, 12, act ? '#ffe3a8' : 'rgba(255,240,220,0.75)', 'center', act ? 'bold' : '');
      if (!hasWork(s.tool)) { c.beginPath(); c.arc(s.x + s.w - 14, s.y + 13, 6, 0, 6.2832); c.fillStyle = '#7ed36b'; c.fill(); }
      btn('tool:' + s.tool, s.x, s.y - 6, s.w, s.h + 6 + (Lay.tb.vertical ? 0 : safe.b));
    }
  }
  function renderToast(c) {
    var t = S.toast; if (!t) return;
    var a = clamp(Math.min(t.t / 0.25, (t.dur - t.t) / 0.4), 0, 1); if (a <= 0) return;
    c.save(); c.globalAlpha = a;
    c.font = font(15, 'bold');
    var aw = (Lay.areaR || cw) - (Lay.areaL || 0), acx = ((Lay.areaR || cw) + (Lay.areaL || 0)) / 2;
    var maxW = Math.min(aw - 20, 520), lines = wrap(c, t.text, maxW - 28);
    var w = 0; for (var i = 0; i < lines.length; i++) w = Math.max(w, c.measureText(lines[i]).width);
    w += 28; var h = lines.length * 21 + 16, x = acx - w / 2, y = Lay.areaTop + 4 + (1 - a) * -8;
    panel(c, x, y, w, h, 16, 'rgba(255,248,232,0.95)', 'rgba(120,90,50,0.3)');
    for (i = 0; i < lines.length; i++) txt(c, lines[i], acx, y + 8 + 10.5 + i * 21, 15, '#5a3a1e', 'center', 'bold');
    c.restore();
  }
  function wrap(c, s, maxW) {
    var out = [], line = '';
    for (var i = 0; i < s.length; i++) {
      var tt = line + s[i];
      if (c.measureText(tt).width > maxW && line) { out.push(line); line = s[i]; } else line = tt;
    }
    if (line) out.push(line);
    return out;
  }

  function cardLayout() {
    var pw = Math.min(cw - 28, 380), avail = ch - safe.t - safe.b - 24;
    var box = Math.min(pw - 36, avail - 290);
    box = Math.max(150, box);
    var ph = 274 + box;
    var px = (cw - pw) / 2, py = safe.t + Math.max(12, (ch - safe.t - safe.b - ph) / 2);
    return { x: px, y: py, w: pw, h: ph, box: box, bx: px + (pw - box) / 2, by: py + 186 };
  }
  function renderComplete(c) {
    var K = S.card; if (!K) return;
    var Ly = cardLayout(), e = clamp(K.t / 0.35, 0, 1), ease = 1 - Math.pow(1 - e, 3);
    c.fillStyle = 'rgba(25,14,6,' + (0.55 * ease) + ')'; c.fillRect(0, 0, cw, ch);
    c.save(); c.globalAlpha = ease;
    c.translate(cw / 2, Ly.y + Ly.h / 2); var s0 = 0.85 + 0.15 * ease; c.scale(s0, s0); c.translate(-cw / 2, -Ly.y - Ly.h / 2);
    panel(c, Ly.x, Ly.y, Ly.w, Ly.h, 26, '#fff7e8', 'rgba(120,90,50,0.3)');
    art('drawDonkeyHead', c, Ly.x + 56, Ly.y + 54, 78, { mood: 1, blink: S.blink, flinch: 0, coat: S.def.coat, t: S.t });
    txt(c, '修好啦！', Ly.x + 104, Ly.y + 40, 26, '#6b3f1a', 'left', 'bold');
    txt(c, (S.endless ? '无尽 · 第' + S.endlessN + '只 · ' : '第' + (S.levelIndex + 1) + '关 · ') + S.def.name + '很开心', Ly.x + 104, Ly.y + 70, 14, '#8a6a4a', 'left');
    for (var i = 0; i < 3; i++) {
      var st = clamp((K.t - 0.45 - i * 0.28) / 0.25, 0, 1), sc = st < 1 ? st * 1.25 : 1;
      if (st > 0 && K.starSfx <= i && i < K.stars) { K.starSfx = i + 1; sfx('ding', 6 + i * 2); buzz(15); }
      drawStar(c, Ly.x + Ly.w / 2 + (i - 1) * 54, Ly.y + 118, i === 1 ? 24 : 20, i < K.stars && st > 0, i < K.stars ? Math.max(0.01, sc) : 1);
    }
    var okT = K.time <= K.par;
    txt(c, '用时 ' + fmtTime(K.time) + (K.newBest ? ' 新纪录!' : '') + '  (目标 ' + fmtTime(K.par) + ')', Ly.x + Ly.w / 2, Ly.y + 152, 13, okT ? '#3c8a2e' : '#8a6a4a', 'center', 'bold');
    txt(c, S.flinches ? '弄疼驴驴 ' + S.flinches + ' 次' : '一次都没弄疼，手法完美！', Ly.x + Ly.w / 2, Ly.y + 170, 13, S.flinches ? '#b0543a' : '#3c8a2e', 'center', 'bold');
    // before / after slider
    var bx = Ly.bx, by = Ly.by, B = Ly.box;
    if (!K.dragging) {
      var at = K.t - 0.8;
      if (at > 0 && at < 1.6) K.slider = 0.85 - 0.75 * Math.sin(clamp(at / 1.6, 0, 1) * Math.PI * 0.5) + 0.0;
      else if (at >= 1.6 && !K.settled) { K.slider = lerp(K.slider, 0.5, 0.08); if (Math.abs(K.slider - 0.5) < 0.005) K.settled = true; }
    }
    c.save(); rr(c, bx, by, B, B, 16); c.clip();
    var bg = c.createRadialGradient(bx + B / 2, by + B / 2, 10, bx + B / 2, by + B / 2, B * 0.75);
    bg.addColorStop(0, '#6e4b2e'); bg.addColorStop(1, '#2e1d10'); c.fillStyle = bg; c.fillRect(bx, by, B, B);
    var hb = S.hoofBox0 || S.hoofBox, k = B / Math.max(hb.w, hb.h), ox = bx + (B - hb.w * k) / 2 - hb.x * k, oy = by + (B - hb.h * k) / 2 - hb.y * k;
    var split = bx + B * K.slider;
    if (S.after) c.drawImage(S.after, ox, oy, HS * k, HS * k);
    c.save(); c.beginPath(); c.rect(bx, by, split - bx, B); c.clip();
    c.fillStyle = bg; c.fillRect(bx, by, B, B);
    if (S.before) c.drawImage(S.before, ox, oy, HS * k, HS * k);
    c.restore();
    c.fillStyle = '#fff'; c.fillRect(split - 1.5, by, 3, B);
    c.beginPath(); c.arc(split, by + B / 2, 16, 0, 6.2832); c.fillStyle = '#fff'; c.fill();
    c.strokeStyle = '#8a6a4a'; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(split - 4, by + B / 2 - 6); c.lineTo(split - 10, by + B / 2); c.lineTo(split - 4, by + B / 2 + 6);
    c.moveTo(split + 4, by + B / 2 - 6); c.lineTo(split + 10, by + B / 2); c.lineTo(split + 4, by + B / 2 + 6); c.stroke();
    tag(c, '修前', bx + 10, by + 10, 'left'); tag(c, '修后', bx + B - 10, by + 10, 'right');
    c.restore();
    btn('slider', bx, by, B, B);
    // buttons
    var y = by + B + 18, gap = 8, w3 = (Ly.w - 32 - gap * 2) / 3;
    var last = !S.endless && S.levelIndex >= LEVELS.length - 1;
    var nextLabel = S.endless ? '下一只' : (last ? '无尽模式' : '下一关');
    button(c, 'map', '关卡', Ly.x + 16, y, w3, 50, false, 16);
    button(c, 'retry', '再修一次', Ly.x + 16 + w3 + gap, y, w3, 50, false, 16);
    button(c, 'next', nextLabel, Ly.x + 16 + (w3 + gap) * 2, y, w3, 50, true, 17);
    c.restore();
  }
  function tag(c, s, x, y, align) {
    c.font = font(13, 'bold'); var w = c.measureText(s).width + 16;
    var x0 = align === 'right' ? x - w : x;
    rr(c, x0, y, w, 24, 12); c.fillStyle = 'rgba(0,0,0,0.45)'; c.fill();
    txt(c, s, x0 + w / 2, y + 12.5, 13, '#fff', 'center', 'bold');
  }

  // ---- input ---------------------------------------------------------------
  var unlocked = false;
  function onDown(x, y, ptype, id) {
    if (S.ptr) return; // ignore second fingers
    try { if (W.Sfx && W.Sfx.unlock) W.Sfx.unlock(); } catch (e) {}
    unlocked = true;
    S.ptr = { id: id, x: x, y: y, x0: x, y0: y, type: ptype, btn: null, mode: null };
    var b = hitBtn(x, y);
    if (S.screen === 'play') {
      if (b && b.id.indexOf('tool:') === 0) { selectTool(b.id.slice(5)); S.ptr.mode = 'tool'; return; }
      if (b && b.id === 'back') { S.ptr.btn = 'back'; S.ptr.mode = 'btn'; return; }
      if (S.completeT < 0 && !inToolbar(x, y)) { S.ptr.mode = 'stroke'; strokeStart(x, y, ptype); }
      return;
    }
    if (S.screen === 'complete' && b && b.id === 'slider') { S.ptr.mode = 'slider'; S.card.dragging = true; S.card.settled = true; moveSlider(x); return; }
    if (b) { S.ptr.btn = b.id; S.ptr.mode = 'btn'; }
    else S.ptr.mode = 'tap';
  }
  function onMove(x, y, ptype) {
    if (!S.ptr) { if (ptype === 'mouse' && S.screen === 'play' && !inToolbar(x, y)) S.hover = { x: x, y: y }; else S.hover = null; return; }
    S.ptr.x = x; S.ptr.y = y;
    if (S.ptr.mode === 'stroke') strokeMove(x, y);
    else if (S.ptr.mode === 'slider') moveSlider(x);
  }
  function onUp(x, y) {
    var p = S.ptr; if (!p) return;
    S.ptr = null;
    try { if (W.Sfx && W.Sfx.unlock) W.Sfx.unlock(); } catch (e) {}
    if (x == null) { x = p.x; y = p.y; }
    if (p.mode === 'stroke') { strokeEnd(); return; }
    if (p.mode === 'slider') { if (S.card) S.card.dragging = false; return; }
    if (p.mode === 'btn') { var b = hitBtn(x, y); if (b && b.id === p.btn) press(b.id); return; }
    if (p.mode === 'tap' && S.screen === 'title') press('start');
  }
  function onCancel() { var p = S.ptr; S.ptr = null; if (p && p.mode === 'stroke') strokeEnd(); if (S.card) S.card.dragging = false; }
  function moveSlider(x) { var Ly = cardLayout(); S.card.slider = clamp((x - Ly.bx) / Ly.box, 0, 1); }
  function selectTool(t) {
    if (S.tools.indexOf(t) < 0) return;
    if (t !== S.tool) { S.tool = t; sfx('toolSelect'); buzz(8); }
    if (t === 'nippers' && S.layers.overgrowth && S.layers.overgrowth.present) hintOnce('nipT', '沿虚线外侧剪：点一下咬一口，拖动连续剪');
    if (t === 'pick' && S.stones.some(function (s) { return !s.out; })) hintOnce('pickT', '把钩尖放到石子上（或直接按住石子），再往外拽');
  }
  function press(id) {
    sfx('ui');
    S.pressLog.push(S.screen + ':' + id); if (S.pressLog.length > 50) S.pressLog.shift();
    if (id === 'mute') { var m = !(W.Sfx && W.Sfx.muted); sfx('setMuted', m); save.muted = m; writeSave(); return; }
    if (id === 'start') {
      if (W.Plat) { queueLevel(save.stars[String(LEVELS.length)] ? 0 : save.unlocked - 1, false); return; } // portals want one tap to gameplay
      S.screen = 'map'; return;
    }
    if (id === 'rewardUnlock') { W.Plat.reward('unlock_level', function () { save.unlocked = Math.min(LEVELS.length, save.unlocked + 1); writeSave(); sfx('layerDone'); }); return; }
    if (id === 'toTitle') { S.screen = 'title'; return; }
    if (id === 'back' || id === 'map') { strokeEnd(); S.screen = 'map'; S.card = null; if (W.Plat) { W.Plat.stop(); W.Plat.levelQuit(); } return; }
    if (id.indexOf('lv') === 0) { queueLevel(+id.slice(2), false); return; }
    if (id === 'endless') { S.endlessN = 0; queueLevel(0, true); return; }
    if (id === 'retry') {
      if (S.endless) { S.endlessN = Math.max(0, S.endlessN - 1); var d = S.def; S.def = d; setupHoof(d); S.screen = 'play'; S.toast = { text: d.name + '：再修一次', t: 0, dur: 2 }; if (W.Plat) { W.Plat.levelStart(S.endlessN + 1, 'endless'); W.Plat.play(); } }
      else queueLevel(S.levelIndex, false);
      return;
    }
    if (id === 'next') { if (W.Plat) W.Plat.next(goNext); else goNext(); }
  }
  function goNext() {
    if (S.screen !== 'complete') return;
    if (S.endless) queueLevel(0, true);
    else if (S.levelIndex >= LEVELS.length - 1) { S.endlessN = 0; queueLevel(0, true); }
    else queueLevel(S.levelIndex + 1, false);
  }
  function cssPos(e) {
    var r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    return { x: e.clientX - (r.left || 0), y: e.clientY - (r.top || 0) };
  }
  function bindInput() {
    var opt = { passive: false };
    if (W.PointerEvent) {
      canvas.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (S.ptr) return;
        try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
        var p = cssPos(e); onDown(p.x, p.y, e.pointerType || 'touch', e.pointerId);
      }, opt);
      canvas.addEventListener('pointermove', function (e) {
        e.preventDefault();
        if (S.ptr && S.ptr.id !== e.pointerId) return;
        var list = (S.ptr && e.getCoalescedEvents) ? e.getCoalescedEvents() : null;
        if (list && list.length > 1) { for (var i = 0; i < list.length; i++) { var q = cssPos(list[i]); onMove(q.x, q.y, e.pointerType); } }
        else { var p = cssPos(e); onMove(p.x, p.y, e.pointerType); }
      }, opt);
      var up = function (e) { if (!S.ptr || S.ptr.id !== e.pointerId) return; e.preventDefault(); var p = cssPos(e); onUp(p.x, p.y); };
      canvas.addEventListener('pointerup', up, opt);
      canvas.addEventListener('pointercancel', function (e) { if (S.ptr && S.ptr.id === e.pointerId) onCancel(); }, opt);
      canvas.addEventListener('pointerleave', function (e) { if (!S.ptr) S.hover = null; });
    } else {
      canvas.addEventListener('touchstart', function (e) {
        e.preventDefault(); var t = e.changedTouches[0]; if (!t || S.ptr) return; var p = cssPos(t); onDown(p.x, p.y, 'touch', t.identifier);
      }, opt);
      canvas.addEventListener('touchmove', function (e) {
        e.preventDefault(); if (!S.ptr) return;
        for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier === S.ptr.id) { var p = cssPos(t); onMove(p.x, p.y, 'touch'); } }
      }, opt);
      var tend = function (e) {
        e.preventDefault(); if (!S.ptr) return;
        for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier === S.ptr.id) { var p = cssPos(t); if (e.type === 'touchcancel') onCancel(); else onUp(p.x, p.y); } }
      };
      canvas.addEventListener('touchend', tend, opt); canvas.addEventListener('touchcancel', tend, opt);
      canvas.addEventListener('mousedown', function (e) { var p = cssPos(e); onDown(p.x, p.y, 'mouse', 'm'); });
      W.addEventListener('mousemove', function (e) { var p = cssPos(e); onMove(p.x, p.y, 'mouse'); });
      W.addEventListener('mouseup', function (e) { var p = cssPos(e); onUp(p.x, p.y); });
    }
    var _unl = function () { try { if (W.Sfx && W.Sfx.unlock) W.Sfx.unlock(); } catch (e) {} };
    document.addEventListener('touchend', _unl, { passive: true }); document.addEventListener('click', _unl);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, opt);
    document.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); }, opt);
    document.addEventListener('dblclick', function (e) { e.preventDefault(); }, opt);
    W.addEventListener('resize', resize);
    W.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    if (W.visualViewport) W.visualViewport.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { onCancel(); stopLoops(); } });
  }

  // ---- loop -----------------------------------------------------------------
  function step(dt) {
    S.t += dt;
    if (S.toast) { S.toast.t += dt; if (S.toast.t > S.toast.dur) S.toast = null; }
    if (S.screen === 'play' || S.screen === 'complete') updatePlay(dt);
    if (S.card) S.card.t += dt;
    updateParticles(dt);
    if (S.screen === 'title' || S.screen === 'map' || S.screen === 'loading') {
      if (S.t > S.blinkAt) { S.blinkAt = S.t + rand(2, 5); S.blinkStart = S.t; }
      var bt = S.t - (S.blinkStart || -9); S.blink = bt < 0.16 ? Math.sin(bt / 0.16 * Math.PI) : 0;
    }
  }
  var lastTs = 0, perf = { n: 0, upd: 0, ren: 0 };
  function frame(ts) {
    W.requestAnimationFrame(frame);
    if (S.paused) { lastTs = ts; return; }
    var dt = lastTs ? (ts - lastTs) / 1000 : 1 / 60; lastTs = ts;
    dt = clamp(dt, 0, 1 / 20);
    if (dt <= 0) return;
    try { step(dt); render(); } catch (e) { report('frame', e); }
  }

  var started = false;
  function start(cv) {
    if (started) return; started = true;
    canvas = cv || document.querySelector('canvas');
    if (!canvas) { canvas = document.createElement('canvas'); document.body.appendChild(canvas); }
    ctx = canvas.getContext('2d');
    stamps.soft = makeStamp(0.15); stamps.mid = makeStamp(0.5); stamps.rasp = makeStamp(0.35); stamps.hard = makeStamp(0.75);
    loadSave();
    sfx('setMuted', !!save.muted);
    resize();
    bindInput();
    render();
    W.requestAnimationFrame(frame);
  }

  // ---- debug / test hooks -----------------------------------------------------
  function simulateStroke(points, tool, opts) {
    opts = opts || {};
    var dt = opts.dt || 1 / 60, type = opts.pointerType || 'touch';
    if (tool) selectTool(tool);
    if (!points || !points.length) return;
    if (opts.cont && S.ptr) onMove(points[0].x, points[0].y, type); // continue a stroke left down with keepDown
    else onDown(points[0].x, points[0].y, type, 'sim');
    step(dt);
    for (var i = 1; i < points.length; i++) { onMove(points[i].x, points[i].y, type); step(dt); }
    if (opts.hold) for (var k = 0; k < opts.hold; k++) step(dt);
    if (!opts.keepDown) onUp(points[points.length - 1].x, points[points.length - 1].y);
    if (opts.render) render();
  }
  function simulateTipStroke(hoofPts, tool, opts) { // hoof-space tip points -> finger points
    var pts = hoofPts.map(function (p) { var s = hoofToScreen(p.x, p.y); return { x: s.x, y: s.y + TIP_OFF }; });
    simulateStroke(pts, tool, opts);
  }
  var Game = {
    start: start,
    levels: LEVELS,
    _debug: {
      get state() { return S; },
      get hoof() { return S.hoof; },
      get layout() { return Lay; },
      get errors() { return errs; },
      get save() { return save; },
      TIP_OFF: TIP_OFF,
      progress: progress,
      setTool: selectTool,
      startLevel: function (n) { if (n === 'endless') { S.endlessN = 0; startLevel(0, true); } else startLevel((n | 0) - 1, false); },
      startEndless: function () { S.endlessN = 0; startLevel(0, true); },
      simulateStroke: simulateStroke,
      simulateTipStroke: simulateTipStroke,
      tap: function (x, y) { onDown(x, y, 'touch', 'tap'); onUp(x, y); },
      press: press,
      screen: { hoofToScreen: hoofToScreen, screenToHoof: screenToHoof },
      tick: function (sec) { var n = Math.max(1, Math.round(sec * 60)); for (var i = 0; i < n; i++) step(1 / 60); render(); },
      render: render,
      pause: function (p) { S.paused = p !== false; },
      unlockAll: function () { save.unlocked = LEVELS.length; },
      goto: function (scr) { S.screen = scr; },
      perf: perf
    }
  };
  W.Game = Game;
})();
