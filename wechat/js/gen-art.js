// 由 build-wechat.js 从 src/art.js 生成，不要直接改
module.exports = function (window, document) {
/* art.js — window.HoofArt : procedural art for 修驴蹄 (donkey hoof trimming).
 * Plain ES2019, no libraries, no Path2D, no ctx.filter. Deterministic per seed.
 *
 * Hoof space: 512x512, sole view, toe at top, heel bulbs at bottom.
 * Conventions used by the helpers below:
 *  - drawLegFur(ctx, hoof, x, y, scale): (x,y) = screen position of hoof-space (0,0), i.e. the same
 *    x,y,scale you use for ctx.drawImage(layer, x, y, 512*scale, 512*scale). Draws the drop shadow
 *    and the hairy pastern / heel fur. Call it before drawing the hoof layers.
 *  - drawTool(ctx, tool, x, y, angle, scale, state): tip exactly at (x,y). The handle always points
 *    roughly downward-right (towards the hand); `angle` (direction of motion) only tilts it a little,
 *    so passing a raw atan2(dy,dx) is fine. scale 1 => tool is ~160 px long.
 *  - Extra: HoofArt.drawHoof(ctx, hoof, x, y, scale, layersObj?) draws the full stack (+stones).
 */
(function () {
  'use strict';
  var S = 512, N = S * S, MASK = N - 1, CX = 256, CY = 270, NA = 1024, PI = Math.PI, TAU = PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) { var t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function angDiff(a, b) { var d = a - b; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return d; }
  function hex(c) { var r = clamp(Math.round(c[0] * 255), 0, 255), g = clamp(Math.round(c[1] * 255), 0, 255), b = clamp(Math.round(c[2] * 255), 0, 255); return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')'; }

  // ---------- seeded randomness ----------
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, s) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  // periodic 1D fbm table (for angular functions)
  function periodic(n, cells, seed, oct) {
    var out = new Float32Array(n), amp = 1, tot = 0, i;
    for (var o = 0; o < oct; o++) {
      var c = cells << o, L = new Float32Array(c), r = rng(seed * 31 + o * 977 + 5);
      for (var k = 0; k < c; k++) L[k] = r();
      for (i = 0; i < n; i++) {
        var u = i / n * c, k0 = Math.floor(u), f = u - k0; f = f * f * (3 - 2 * f);
        var a = L[k0 % c], b = L[(k0 + 1) % c];
        out[i] += amp * (a + (b - a) * f);
      }
      tot += amp; amp *= 0.5;
    }
    for (i = 0; i < n; i++) out[i] /= tot;
    return out;
  }
  // 2D fbm value-noise field over the 512 grid (fast lattice interpolation). Returns ~0..1 (contrast stretched).
  // half=true computes at 256x256 and upsamples bilinearly (for low-frequency fields; 4x cheaper).
  var XI = new Int32Array(S), XF = new Float32Array(S);
  var POOL = {}, HALFBUF = null;
  function addOctave(out, M, L, gw, cs, ox, oy, amp) {
    var x, y;
    for (x = 0; x < M; x++) { var u = (x + ox) / cs, iu = u | 0, f = u - iu; XI[x] = iu; XF[x] = f * f * (3 - 2 * f); }
    for (y = 0; y < M; y++) {
      var v = (y + oy) / cs, iv = v | 0, g = v - iv; g = g * g * (3 - 2 * g);
      var r0 = iv * gw, r1 = r0 + gw, base = y * M;
      for (x = 0; x < M; x++) {
        var k = XI[x], f2 = XF[x];
        var a = L[r0 + k], b = L[r0 + k + 1], c = L[r1 + k], d = L[r1 + k + 1];
        var top = a + (b - a) * f2;
        out[base + x] += amp * (top + (c + (d - c) * f2 - top) * g);
      }
    }
  }
  function normalise(out, n, inv, k2) {
    for (var i = 0; i < n; i++) { var q = (out[i] * inv - 0.5) * k2 + 0.5; out[i] = q < 0 ? 0 : q > 1 ? 1 : q; }
  }
  function upsample2(out, big, M) {
    var m1 = M - 1;
    for (var y = 0; y < S; y++) {
      var sy = y * 0.5 - 0.25, iy = sy < 0 ? 0 : sy | 0, fy = sy - iy; if (fy < 0) fy = 0; var iy1 = iy < m1 ? iy + 1 : m1;
      var ra = iy * M, rb = iy1 * M, ob = y * S;
      for (var x = 0; x < S; x++) {
        var sx = x * 0.5 - 0.25, ix = sx < 0 ? 0 : sx | 0, fx = sx - ix; if (fx < 0) fx = 0; var ix1 = ix < m1 ? ix + 1 : m1;
        var t1 = out[ra + ix] + (out[ra + ix1] - out[ra + ix]) * fx, t2 = out[rb + ix] + (out[rb + ix1] - out[rb + ix]) * fx;
        big[ob + x] = t1 + (t2 - t1) * fy;
      }
    }
  }
  // 2D fbm value-noise field over the 512 grid. Returns ~0..1 (contrast stretched).
  // half=true computes at 256x256 and upsamples bilinearly (for low-frequency fields; 4x cheaper).
  function field(seed, cell, oct, gain, half, name) {
    var M = half ? S >> 1 : S, MN = M * M, out, i;
    if (half) { cell *= 0.5; if (!HALFBUF) HALFBUF = new Float32Array(MN); out = HALFBUF; out.fill(0); }
    else { out = POOL[name] || (POOL[name] = new Float32Array(N)); out.fill(0); }
    var amp = 1, tot = 0;
    for (var o = 0; o < oct; o++) {
      var cs = Math.max(1, cell), gw = Math.ceil(M / cs) + 3;
      var L = new Float32Array(gw * gw), r = rng(seed * 7919 + o * 131 + 17);
      for (i = 0; i < L.length; i++) L[i] = r();
      addOctave(out, M, L, gw, cs, r() * cs, r() * cs, amp);
      tot += amp; amp *= gain; cell *= 0.5;
      if (cell < 1.5) break;
    }
    normalise(out, MN, 1 / tot, 1 + oct * 0.35);
    if (!half) return out;
    var big = POOL[name] || (POOL[name] = new Float32Array(N));
    upsample2(out, big, M);
    return big;
  }
  // Worley (cellular) noise with a precomputed point grid
  function makeWorley(gs, seed) {
    var gw = Math.ceil(S / gs) + 3, px = new Float32Array(gw * gw), py = new Float32Array(gw * gw), id = new Float32Array(gw * gw), r = rng(seed * 13 + 3);
    for (var j = 0; j < gw; j++) for (var i = 0; i < gw; i++) { var k = j * gw + i; px[k] = (i - 1 + 0.1 + r() * 0.8) * gs; py[k] = (j - 1 + 0.1 + r() * 0.8) * gs; id[k] = r(); }
    var W = { f1: 0, f2: 0, id: 0, id2: 0 };
    W.at = function (x, y) {
      var gx = Math.floor(x / gs) + 1, gy = Math.floor(y / gs) + 1, f1 = 1e9, f2 = 1e9, i1 = 0, i2 = 0;
      for (var dj = -1; dj <= 1; dj++) {
        var row = (gy + dj) * gw;
        for (var di = -1; di <= 1; di++) {
          var k = row + gx + di, dx = x - px[k], dy = y - py[k], d = dx * dx + dy * dy;
          if (d < f1) { f2 = f1; i2 = i1; f1 = d; i1 = k; } else if (d < f2) { f2 = d; i2 = k; }
        }
      }
      W.f1 = Math.sqrt(f1); W.f2 = Math.sqrt(f2); W.id = id[i1]; W.id2 = id[i2];
    };
    return W;
  }

  // ---------- persistent per-pixel geometry buffers ----------
  var GEO = null;
  function getGeo() {
    if (!GEO) GEO = { RHO: new Float32Array(N), TH: new Float32Array(N), RP: new Float32Array(N), WP: new Float32Array(N), OP: new Float32Array(N), TP: new Float32Array(N), REG: new Uint8Array(N), AUX: new Float32Array(N), GD: new Float32Array(N) };
    return GEO;
  }
  // ---------- shading buffers ----------
  var B = null;
  function getBufs() {
    if (!B) B = { a: new Float32Array(N), r: new Float32Array(N), g: new Float32Array(N), b: new Float32Array(N), h: new Float32Array(N), ks: new Float32Array(N), kp: new Float32Array(N), bl: new Float32Array(N), tmp: new Float32Array(N) };
    return B;
  }
  function resetBufs(h0) { B.a.fill(0); B.r.fill(0); B.g.fill(0); B.b.fill(0); B.h.fill(h0 || 0); B.ks.fill(0); B.kp.fill(8); }
  // working bounding box (set per hoof in generate) — blur/shade only touch this region
  var BX0 = 0, BX1 = S, BY0 = 0, BY1 = S;
  function blurH(src, tmp, rad, x0, x1, y0, y1) {
    var inv = 1 / (2 * rad + 1), x, y, acc, o;
    for (y = y0; y <= y1; y++) {
      o = y * S; acc = 0;
      for (x = x0 - rad; x <= x0 + rad; x++) acc += src[o + (x < x0 ? x0 : x > x1 ? x1 : x)];
      for (x = x0; x <= x1; x++) {
        tmp[o + x] = acc * inv;
        var xa = x + rad + 1, xr = x - rad;
        acc += src[o + (xa > x1 ? x1 : xa)] - src[o + (xr < x0 ? x0 : xr)];
      }
    }
  }
  function blurV(tmp, dst, rad, x0, x1, y0, y1) {
    var inv = 1 / (2 * rad + 1), x, y, acc;
    for (x = x0; x <= x1; x++) {
      acc = 0;
      for (y = y0 - rad; y <= y0 + rad; y++) acc += tmp[(y < y0 ? y0 : y > y1 ? y1 : y) * S + x];
      for (y = y0; y <= y1; y++) {
        dst[y * S + x] = acc * inv;
        var ya = y + rad + 1, yr = y - rad;
        acc += tmp[(ya > y1 ? y1 : ya) * S + x] - tmp[(yr < y0 ? y0 : yr) * S + x];
      }
    }
  }
  function blur(src, dst, tmp, rad) {
    blurH(src, tmp, rad, BX0, BX1 - 1, BY0, BY1 - 1);
    blurV(tmp, dst, rad, BX0, BX1 - 1, BY0, BY1 - 1);
  }
  function soften(arr) {
    blur(arr, B.bl, B.tmp, 1);
    for (var y = BY0; y < BY1; y++) { var o = y * S; for (var x = BX0; x < BX1; x++) arr[o + x] = B.bl[o + x]; }
  }
  var LX = -0.5, LY = -0.62, LZ = 0.6;
  (function () { var l = Math.sqrt(LX * LX + LY * LY + LZ * LZ); LX /= l; LY /= l; LZ /= l; })();
  var HX = LX, HY = LY, HZ = LZ + 1;
  (function () { var l = Math.sqrt(HX * HX + HY * HY + HZ * HZ); HX /= l; HY /= l; HZ /= l; })();

  // Lit render of the buffers into a new 512 canvas.
  function shadeToCanvas(P, y0, y1) {
    var c = mkCanvas(S, S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S), d = img.data;
    var a = B.a, h = B.h, r = B.r, g = B.g, b = B.b, ks = B.ks, kp = B.kp, bl = B.bl;
    var k = P.k, amb = P.amb, dif = P.dif, aoK = P.ao || 0;
    if (aoK) blur(h, bl, B.tmp, P.aoR || 5);
    y0 = BY0; y1 = BY1;
    var x0 = BX0, x1 = BX1;
    for (var y = y0; y < y1; y++) {
      var ym = y > 0 ? S : 0, yp = y < S - 1 ? S : 0;
      for (var x = x0; x < x1; x++) {
        var i = y * S + x, al = a[i];
        if (al <= 0.003) continue;
        var xm = x > 0 ? 1 : 0, xp = x < S - 1 ? 1 : 0;
        var nx = (h[i - xm] - h[i + xp]) * k, ny = (h[i - ym] - h[i + yp]) * k, inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        nx *= inv; ny *= inv;
        var df = nx * LX + ny * LY + inv * LZ; if (df < 0) df = 0;
        var lum = amb + dif * df;
        if (aoK) { var o = 1 + (h[i] - bl[i]) * aoK; lum *= o < 0.45 ? 0.45 : o > 1.25 ? 1.25 : o; }
        var sp = 0, kk = ks[i];
        if (kk > 0) { var cs = nx * HX + ny * HY + inv * HZ; if (cs > 0.5) sp = kk * Math.pow(cs, kp[i]); }
        var j = i << 2;
        d[j] = (r[i] * lum + sp) * 255; d[j + 1] = (g[i] * lum + sp) * 255; d[j + 2] = (b[i] * lum + sp * 0.95) * 255; d[j + 3] = al * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function emptyCanvas() { return mkCanvas(S, S); }

  // ---------- palettes ----------
  var HORN = {
    dark: { base: [0.15, 0.125, 0.115], hi: [0.32, 0.26, 0.22], over: [0.24, 0.2, 0.17] },
    light: { base: [0.74, 0.62, 0.44], hi: [0.9, 0.8, 0.62], over: [0.6, 0.5, 0.36] },
    striped: { base: [0.15, 0.125, 0.115], hi: [0.86, 0.75, 0.56], over: [0.4, 0.33, 0.26] }
  };

  // ---------- generate ----------
  function generate(opts) {
    opts = opts || {};
    var t0 = Date.now();
    var seed = (opts.seed | 0) || 1;
    var OG = clamp(+opts.overgrowth || 0, 0, 1), DI = clamp(+opts.dirt || 0, 0, 1), DS = clamp(+opts.deadSole || 0, 0, 1),
      RT = clamp(+opts.rot || 0, 0, 1), CR = clamp(+opts.cracks || 0, 0, 1), NS = clamp(opts.stones | 0, 0, 5);
    var hornName = HORN[opts.horn] ? opts.horn : 'dark', HP = HORN[hornName];
    var r = rng(seed * 2654435761);
    getBufs();

    // --- shape parameters (donkey: narrow, upright, U-shaped) ---
    var hw = 134 + r() * 10, htop = 166 + r() * 8, hbot = 162 + r() * 5, pn = 2.35 + r() * 0.35, toeN = 0.13 + r() * 0.08, notch = 8 + r() * 5;
    var flareSide = r() * 2 - 1;
    var fa = CY - 34 + r() * 12, fb = CY + 150, FW = 60 + r() * 8;
    var bsx = 46 + r() * 6, byT = CY + 112 + r() * 6, bcl = 16 + r() * 5;
    var wob = periodic(NA, 4, seed + 11, 2), rag = periodic(NA, 36, seed + 23, 3), saw = periodic(NA, 20, seed + 31, 2),
      stripe = periodic(NA, 7, seed + 41, 3), fine = periodic(NA, 160, seed + 53, 2);
    var Rt = new Float32Array(NA), Wt = new Float32Array(NA), Ot = new Float32Array(NA), Tt = new Float32Array(NA), Gt = new Float32Array(NA), k, th, c, s;
    for (k = 0; k < NA; k++) {
      th = k / NA * TAU - PI; c = Math.cos(th); s = Math.sin(th);
      var a = hw * (1 - toeN * Math.pow(Math.max(0, -s), 1.6)), b = s < 0 ? htop : hbot;
      var pe = s > 0 ? lerp(pn, 2.0, s) : pn, R = 1 / Math.pow(Math.pow(Math.abs(c) / a, pe) + Math.pow(Math.abs(s) / b, pe), 1 / pe);
      R *= 1 + 0.03 * (wob[k] - 0.5) * 2;
      var db = Math.abs(angDiff(th, PI / 2));
      R += 7 * Math.exp(-((db - 0.36) / 0.2) * ((db - 0.36) / 0.2));
      R -= notch * Math.exp(-(db / 0.11) * (db / 0.11));
      Rt[k] = R;
      var toe = Math.max(0, -s);
      Wt[k] = (15 + 5 * toe) * smooth(0.5, 0.78, db);
      var heelFade = smooth(0.42, 1.0, db);
      var G = OG * (12 + 54 * Math.pow(toe, 1.4) * (1 + 0.3 * flareSide * c) + 16 * Math.abs(c)) * heelFade;
      G += OG * (rag[k] - 0.5) * 12 * heelFade;
      Gt[k] = Math.max(0, G);
      var ph = k / NA * 84 + saw[k] * 4, fr = ph - Math.floor(ph);
      Tt[k] = OG > 0 ? (8 + 4 * OG + fr * (3 + 3 * saw[k]) + (fine[k] - 0.5) * 3) * smooth(0.55, 0.8, db) : 0;
    }
    var chips = [], nChips = OG > 0 ? Math.round(OG * (2 + r() * 3) + CR * 3) : 0, q;
    for (q = 0; q < nChips; q++) chips.push({ th: -PI / 2 + (r() - 0.5) * 3.6, w: 0.04 + r() * 0.07, d: 0.2 + r() * 0.35 });
    for (k = 0; k < NA; k++) {
      th = k / NA * TAU - PI;
      var g = Gt[k];
      for (q = 0; q < chips.length; q++) { var dd = angDiff(th, chips[q].th) / chips[q].w; if (dd > -2.5 && dd < 2.5) g -= g * chips[q].d * Math.exp(-dd * dd * 1.5); }
      Ot[k] = Rt[k] + Math.max(0, g);
    }
    var mnx = S, mxx = 0, mny = S, mxy = 0;
    for (k = 0; k < NA; k++) {
      var ak = k / NA * TAU - PI, ro = Math.max(Ot[k], Rt[k]) + 4, px = CX + Math.cos(ak) * ro, py = CY + Math.sin(ak) * ro;
      if (px < mnx) mnx = px; if (px > mxx) mxx = px; if (py < mny) mny = py; if (py > mxy) mxy = py;
    }
    BX0 = Math.max(0, Math.floor(mnx - 6)); BX1 = Math.min(S, Math.ceil(mxx + 6));
    BY0 = Math.max(0, Math.floor(mny - 6)); BY1 = Math.min(S, Math.ceil(mxy + 6));
    // rows are visited in a scrambled order so every region type is seen early (keeps the JIT from deoptimising)
    var NROWS = BY1 - BY0, ROWS = new Int32Array(NROWS), stride = NROWS % 61 ? 61 : 67;
    for (k = 0; k < NROWS; k++) ROWS[k] = BY0 + (k * stride) % NROWS;
    var cracks = [], nCr = OG > 0 ? Math.round(CR * 9 + OG * 1.5) : 0;
    for (q = 0; q < nCr; q++) cracks.push({ th: -PI / 2 + (r() - 0.5) * 3.4, len: 0.45 + r() * 0.6, w: 1.6 + r() * 2.4 + CR * 1.8, sd: (r() * 1000) | 0 });

    // frog & bulbs
    function bulbD(x, y) { // >0 inside the heel-bulb band (two shallow arcs meeting at the central cleft)
      var q2 = (Math.abs(x - CX) - bsx) / bsx;
      return y - (byT + bcl * q2 * q2);
    }
    function frogW(t) { t = clamp(t, 0, 1); return FW * Math.pow(t, 0.62) * (1 + 0.05 * Math.sin(PI * t)); }
    function grooveW(t) { t = clamp(t, 0, 1); return 4 + 7 * Math.sqrt(t); }
    var rowT = new Float32Array(S), rowWF = new Float32Array(S), rowGW = new Float32Array(S), rowCW = new Float32Array(S), rowBW = new Float32Array(S), x, y, i;
    for (y = 0; y < S; y++) {
      var ty = (y - fa) / (fb - fa); rowT[y] = ty; rowWF[y] = frogW(ty); rowGW[y] = grooveW(ty);
      rowCW[y] = 2 + 6 * smooth(0.45, 1.0, ty); if (ty < 0.4) rowCW[y] = 0; rowBW[y] = 8 * smooth(0.3, 0.55, ty) + 40 * smooth(0.78, 1.02, ty);
    }

    // --- per pixel geometry ---
    getGeo();
    var RHO = GEO.RHO, TH = GEO.TH, RP = GEO.RP, WP = GEO.WP, OP = GEO.OP, TP = GEO.TP, REG = GEO.REG, AUX = GEO.AUX, GD = GEO.GD;
    REG.fill(0);
    (function () {
    var x, y, i;
    for (var ri = 0; ri < NROWS; ri++) {
      y = ROWS[ri];
      var t = rowT[y], wf = rowWF[y], gw = rowGW[y], cw = rowCW[y], bw = rowBW[y], inFrogRows = t > -0.08 && t < 1.3, bulbRows = y > fa + 60;
      for (x = BX0; x < BX1; x++) {
        i = y * S + x;
        var dx = x - CX, dy = y - CY, rho = Math.sqrt(dx * dx + dy * dy), tt = Math.atan2(dy, dx);
        var f = (tt + PI) * (NA / TAU), k0 = f | 0, frc = f - k0, k1 = k0 + 1; if (k1 >= NA) k1 -= NA; if (k0 >= NA) k0 -= NA;
        var Rv = Rt[k0] + (Rt[k1] - Rt[k0]) * frc, Wv = Wt[k0] + (Wt[k1] - Wt[k0]) * frc;
        RHO[i] = rho; TH[i] = tt; RP[i] = Rv; WP[i] = Wv;
        OP[i] = Ot[k0] + (Ot[k1] - Ot[k0]) * frc;
        TP[i] = Tt[k0] + (Tt[k1] - Tt[k0]) * frc;
        GD[i] = 99;
        var dist = Rv - rho;
        if (dist < -1.5) { REG[i] = 0; continue; }
        if (bulbRows) {
          var e = bulbD(x, y);
          if (e > 0) { var dm = (e < dist ? e : dist) / 14; REG[i] = 7; AUX[i] = dm > 1 ? 1 : dm < 0 ? 0 : dm; GD[i] = Math.abs(dx) - 3.5; continue; }
        }
        if (dist < Wv) { REG[i] = 1; continue; }
        if (dist < Wv + 3) { REG[i] = 2; continue; }
        if (inFrogRows) {
          var adx = dx < 0 ? -dx : dx;
          if (t < 0) {
            var dA = Math.sqrt(dx * dx + (y - fa) * (y - fa));
            GD[i] = dA - 4; REG[i] = dA < 4 ? 5 : 3; AUX[i] = dA / 4;
            continue;
          }
          if (adx < wf) { REG[i] = adx < cw ? 8 : 4; AUX[i] = adx / wf; }
          else if (adx < wf + gw) { REG[i] = 5; AUX[i] = (adx - wf) / gw; }
          else if (t > 0.3 && adx < wf + gw + bw) { REG[i] = 6; AUX[i] = (adx - wf - gw) / (bw > 1 ? bw : 1); }
          else REG[i] = 3;
          var gd1 = Math.abs(adx - (wf + gw * 0.5)) - gw * 0.5, gd2 = cw > 0.5 ? adx - cw : 99;
          GD[i] = gd1 < gd2 ? gd1 : gd2;
        } else REG[i] = 3;
      }
    }

    })();
    // --- shared noise fields ---
    var nM = field(seed + 505, 100, 4, 0.5, true, 'M'), nA = field(seed + 101, 64, 4, 0.55, true, 'A'), nB = field(seed + 202, 18, 4, 0.55, true, 'B'), nF = field(seed + 303, 4, 2, 0.6, false, 'F');
    var layers = {}, hb = HP.base, hh = HP.hi, bpx = B;
    var scoop = makeWorley(56, seed + 5);
    var Ba = bpx.a, Br = bpx.r, Bg = bpx.g, Bb = bpx.b, Bh = bpx.h, Bks = bpx.ks, Bkp = bpx.kp;

    (function () { var x, y, i, q;
    // ===== clean =====
    resetBufs(-3);
    var barCol = hornName === 'dark' ? [0.34, 0.29, 0.26] : hornName === 'light' ? [0.82, 0.72, 0.54] : [0.58, 0.5, 0.4];
    for (var ri = 0; ri < NROWS; ri++) for (var yb0 = ROWS[ri], xb0 = BX0; xb0 < BX1; xb0++) { i = yb0 * S + xb0;
      var reg = REG[i];
      if (reg === 0) continue;
      x = i % S; y = (i / S) | 0;
      var rho2 = RHO[i], Rr = RP[i], d = Rr - rho2, W = WP[i], na = nA[i], nb = nB[i], nf = nF[i];
      var cr, cg, cb, hgt, ks = 0, kp = 10, dxx = x - CX;
      Ba[i] = d + 0.5 > 1 ? 1 : d + 0.5 < 0 ? 0 : d + 0.5;
      var conc = -13 * (1 - (rho2 / Rr) * (rho2 / Rr));
      if (reg === 1) {
        var ki = ((TH[i] + PI) * NA / TAU) | 0; if (ki >= NA) ki -= NA;
        var col = hb;
        if (hornName === 'striped') { var st = smooth(0.44, 0.56, stripe[ki] + (nb - 0.5) * 0.08); col = mix3(hb, hh, st); }
        var ring = 0.5 + 0.5 * Math.sin(d * 1.35 + (na - 0.5) * 4 + fine[ki] * 2.5);
        ring = ring * ring;
        var lift = 0.42 * ring + 0.12 * fine[ki] + 0.1 * (1 - d / W) + 0.05 * nf;
        cr = col[0] + (hh[0] - col[0]) * lift * 0.5 + lift * 0.04; cg = col[1] + (hh[1] - col[1]) * lift * 0.5 + lift * 0.03; cb = col[2] + (hh[2] - col[2]) * lift * 0.5 + lift * 0.025;
        hgt = 2 + 4 * smooth(0, 4, d) - 2.6 * smooth(W - 3.5, W, d) + ring * 0.3 + nb * 0.3;
        ks = 0.6; kp = 55;
      } else if (reg === 2) {
        cr = 0.9 + (nf - 0.5) * 0.05; cg = 0.8 + (nf - 0.5) * 0.05; cb = 0.56; hgt = conc - 0.6; ks = 0.25; kp = 20;
      } else if (reg === 3 || reg === 6) {
        scoop.at(x, y);
        var sq = scoop.f1 / 46; if (sq > 1) sq = 1;
        var nearW = 1 - smooth(0, 18, d - W - 3);
        var glow = smooth(0.5, 1, 1 - rho2 / Rr) * 0.6 + 0.4 * na;
        cr = 0.955 + 0.01 * nearW - 0.01 * glow; cg = 0.91 - 0.035 * glow - 0.02 * nearW; cb = 0.8 - 0.075 * glow - 0.09 * nearW;
        var g2 = 0.995 + 0.008 * nb + (scoop.id - 0.5) * 0.015; cr *= g2; cg *= g2; cb *= g2;
        hgt = conc + sq * sq * 0.6 + nb * 0.08 + na * 0.6;
        var aoW = smooth(0, 9, d - W - 3); aoW = 0.86 + 0.14 * aoW; cr *= aoW; cg *= aoW; cb *= aoW;
        ks = 0.42; kp = 11;
        if (reg === 6) {
          var u6 = AUX[i], bm = smooth(0, 0.3, u6) * (1 - smooth(0.6, 1, u6) * 0.7);
          cr = lerp(cr, barCol[0], bm * 0.8); cg = lerp(cg, barCol[1], bm * 0.8); cb = lerp(cb, barCol[2], bm * 0.8);
          hgt += 3 * Math.sin(PI * (u6 > 1 ? 1 : u6)) + 0.6; ks = 0.45; kp = 34;
        }
      } else if (reg === 4 || reg === 8) {
        var s4 = AUX[i], tf = rowT[y];
        var pore = nf > 0.85 ? 0.93 : 1;
        var wr4 = 0.5 + 0.5 * Math.sin(dxx * 0.2 + y * 0.45 + na * 6);
        cr = (0.67 + (na - 0.5) * 0.08 - wr4 * 0.02) * pore; cg = (0.57 + (na - 0.5) * 0.06 - wr4 * 0.02) * pore; cb = (0.52 + (na - 0.5) * 0.04 - wr4 * 0.02) * pore;
        var dome = 1 - s4 * s4, dm1 = dome * Math.sqrt(dome), sl = Math.abs(s4 - 0.5) * 2, lobe = 1 - sl * sl, lobeK = smooth(0.35, 0.8, tf);
        dm1 = lerp(dm1, lobe * Math.sqrt(lobe) * 0.9, lobeK);
        hgt = conc * 0.5 + 1 + 4.6 * dm1 * smooth(-0.05, 0.25, tf) + nb * 0.3 + na * 1.2 + wr4 * 0.08 + nf * 0.12;
        if (reg === 8) { var cw2 = rowCW[y], dd8 = (dxx < 0 ? -dxx : dxx) / (cw2 > 0.5 ? cw2 : 0.5); hgt -= 7 * (1 - dd8 * dd8); cr *= 0.75; cg *= 0.7; cb *= 0.7; }
        ks = 0.3; kp = 12;
      } else if (reg === 5) {
        var u5 = AUX[i]; if (u5 > 1) u5 = 1;
        var dep = Math.sin(PI * u5);
        cr = 0.62 - 0.34 * dep; cg = 0.52 - 0.3 * dep; cb = 0.48 - 0.28 * dep;
        hgt = conc * 0.5 - 1 - 9 * dep; ks = 0.15; kp = 12;
      } else { // heel bulbs
        var e7 = AUX[i], adx7 = dxx < 0 ? -dxx : dxx, dm7 = Math.sqrt(e7);
        var wr = 0.5 + 0.5 * Math.sin(y * 0.55 + adx7 * 0.06 + na * 8);
        cr = lerp(0.62, 0.5, dm7) + (na - 0.5) * 0.05 - wr * 0.015; cg = lerp(0.535, 0.43, dm7) + (na - 0.5) * 0.04 - wr * 0.015; cb = lerp(0.5, 0.4, dm7) + (na - 0.5) * 0.03 - wr * 0.015;
        var sfb = adx7 / (rowWF[y] > 1 ? rowWF[y] : 1), fdm = sfb < 1 ? Math.pow(1 - sfb * sfb, 1.5) * 4.2 : 0;
        hgt = conc * 0.5 + 1 + fdm * (1 - dm7) + 5.5 * dm7 + wr * wr * 0.3 * dm7 + nb * 0.25;
        if (adx7 < 6) { var cl = 1 - adx7 / 6; hgt -= 6 * cl * cl; cr *= 1 - 0.35 * cl; cg *= 1 - 0.37 * cl; cb *= 1 - 0.35 * cl; }
        ks = 0.32; kp = 16;
      }
      Br[i] = cr; Bg[i] = cg; Bb[i] = cb; Bh[i] = hgt; Bks[i] = ks; Bkp[i] = kp;
    }
    soften(Br); soften(Bg); soften(Bb); soften(Bh);
    layers.clean = shadeToCanvas({ k: 0.55, amb: 0.5, dif: 0.6, ao: 0.08, aoR: 6 });

    })();
    (function () { var x, y, i, q;
    // ===== rot (black goo in the grooves) =====
    if (RT > 0) {
      resetBufs(0);
      var spread = 3 + 9 * RT;
      for (var ri = 0; ri < NROWS; ri++) for (var yb0 = ROWS[ri], xb0 = BX0; xb0 < BX1; xb0++) { i = yb0 * S + xb0;
        var rg = REG[i];
        if (rg < 2) continue;
        var gdv = GD[i];
        if (gdv > 30) continue;
        var nr = nB[((i & 511) << 9) | (i >> 9)], na2 = nA[i];
        var v = -gdv / spread + (nr - 0.5) * 1.0 + (na2 - 0.5) * 0.9 + RT * 1.0 - 0.4;
        if (rg === 7) v -= 0.35;
        if (v <= 0) continue;
        var al = v * 3.5; if (al > 1) al = 1;
        var film = 1 - smooth(0, 0.35, v);
        Ba[i] = al;
        Br[i] = 0.055 + 0.03 * nr + film * 0.12; Bg[i] = 0.05 + 0.025 * nr + film * 0.09; Bb[i] = 0.045 + 0.02 * nr + film * 0.06;
        Bh[i] = 1 + (v > 0.6 ? 0.6 : v) * 6 + nr * 3.5;
        Bks[i] = 0.7; Bkp[i] = 38;
      }
      // a few glossy bubbles
      var bubC = shadeToCanvas({ k: 0.75, amb: 0.6, dif: 0.55, ao: 0.05, aoR: 3 }), bctx = bubC.getContext('2d');
      for (q = 0; q < 18 * RT; q++) {
        var bx = 60 + r() * 392, byy = 60 + r() * 392, bi = ((byy | 0) * S + (bx | 0));
        if (Ba[bi] < 0.9) continue;
        var br = 1.2 + r() * 2.8;
        bctx.fillStyle = 'rgba(10,8,6,0.9)'; bctx.beginPath(); bctx.arc(bx, byy, br, 0, TAU); bctx.fill();
        bctx.fillStyle = 'rgba(255,250,235,0.75)'; bctx.beginPath(); bctx.arc(bx - br * 0.35, byy - br * 0.4, br * 0.35, 0, TAU); bctx.fill();
      }
      layers.rot = bubC;
    } else layers.rot = emptyCanvas();

    })();
    (function () { var x, y, i, q;
    // ===== dead sole (chalky flaky old sole) =====
    if (DS > 0) {
      resetBufs(0);
      var nC = nM, wor = makeWorley(23, seed + 7);
      var thr = 1 - DS * 1.05;
      for (var ri = 0; ri < NROWS; ri++) for (var yb0 = ROWS[ri], xb0 = BX0; xb0 < BX1; xb0++) { i = yb0 * S + xb0;
        var rg3 = REG[i];
        if (rg3 < 2 || rg3 === 7) continue;
        var dS = RP[i] - RHO[i] - WP[i];
        x = i % S; y = (i / S) | 0;
        var edgeIn = dS - 1.5 - nB[i] * 5, eB = -bulbD(x, y) - 3 - nB[i] * 4; if (eB < edgeIn) edgeIn = eB;
        if (edgeIn <= 0) continue;
        var cv = nC[i] - (1 - smooth(0, 40, dS)) * 0.12;
        if (cv <= thr) continue;
        var al3 = clamp((cv - thr) * 22, 0, 1) * clamp(edgeIn, 0, 1);
        wor.at(x + (nB[i] - 0.5) * 9, y + (nA[i] - 0.5) * 9);
        var edge = wor.f2 - wor.f1, nf3 = nF[i];
        // stacked flaking layers (terraces) + a few deeper cracks
        var lv = nB[i] * 0.6 + nA[i] * 0.25 + wor.id * 0.15, L3 = lv * 4.2, li = Math.floor(L3), lf = L3 - li;
        var stp = smooth(0, 0.1, lf), topK = clamp(li / 3.2, 0, 1);
        var c0 = lerp(0.8, 0.93, topK) + 0.03 * wor.id, c1 = lerp(0.76, 0.91, topK) - 0.05 * nA[i], c2 = lerp(0.64, 0.84, topK) - 0.1 * nA[i];
        if (rg3 === 4 || rg3 === 5 || rg3 === 8) { c0 = lerp(c0, 0.6, 0.45); c1 = lerp(c1, 0.55, 0.45); c2 = lerp(c2, 0.5, 0.45); }
        var stain = smooth(0.62, 0.85, nC[i] * 0.5 + nA[i] * 0.5) * 0.35; c0 -= stain * 0.16; c1 -= stain * 0.2; c2 -= stain * 0.24;
        var gr = 0.93 + 0.1 * nf3; c0 *= gr; c1 *= gr; c2 *= gr;
        var hh3 = 2 + (li + stp) * 1.2 + nf3 * 0.35;
        if (lf < 0.1) { c0 *= 1.06; c1 *= 1.06; c2 *= 1.05; } // bright broken flake edge
        else if (lf > 0.86) { var sk = (lf - 0.86) / 0.14; c0 *= 1 - 0.15 * sk; c1 *= 1 - 0.16 * sk; c2 *= 1 - 0.18 * sk; } // shadow under next flake's lip
        var pairK = hash2((wor.id * 9973) | 0, (wor.id2 * 9973) | 0, 3) + hash2((wor.id2 * 9973) | 0, (wor.id * 9973) | 0, 3);
        if (edge < 1.3 && pairK > 1.15) { var kk3 = 1 - edge / 1.3; hh3 -= 3 * kk3; c0 *= 1 - 0.45 * kk3; c1 *= 1 - 0.48 * kk3; c2 *= 1 - 0.5 * kk3; }
        if (nf3 > 0.92) { c0 *= 0.88; c1 *= 0.86; c2 *= 0.83; }
        Ba[i] = al3; Br[i] = c0; Bg[i] = c1; Bb[i] = c2; Bh[i] = hh3 * al3; Bks[i] = 0.03; Bkp[i] = 6;
      }
      layers.deadSole = shadeToCanvas({ k: 0.75, amb: 0.52, dif: 0.58, ao: 0.06, aoR: 4 });
    } else layers.deadSole = emptyCanvas();

    })();
    (function () { var x, y, i, q;
    // ===== overgrowth (excess, flared, layered, cracked wall) =====
    if (OG > 0) {
      resetBufs(0);
      var ov = HP.over;
      for (var ri = 0; ri < NROWS; ri++) for (var yb0 = ROWS[ri], xb0 = BX0; xb0 < BX1; xb0++) { i = yb0 * S + xb0;
        var rho4 = RHO[i], R4 = RP[i], O4 = OP[i], e4 = rho4 - R4, band = O4 - R4;
        if (e4 < -0.6 || band < 0.6) continue;
        var outer = O4 + (nB[i] - 0.5) * 3 + (nF[i] - 0.5) * 1.2;
        if (rho4 > outer + 0.5) continue;
        var u4 = clamp(e4 / band, 0, 1);
        var al4 = clamp(e4 + 0.6, 0, 1) * clamp(outer - rho4 + 0.5, 0, 1);
        var th4 = TH[i], ki4 = ((th4 + PI) * NA / TAU) | 0; if (ki4 >= NA) ki4 -= NA;
        var arc4 = (th4 + PI) * R4;
        var col4 = ov;
        if (hornName === 'striped') col4 = mix3([0.2, 0.17, 0.15], [0.62, 0.53, 0.4], smooth(0.44, 0.56, stripe[ki4]));
        var warp = (nA[i] - 0.5) * 16 + (nB[i] - 0.5) * 5 + fine[ki4] * 4;
        var lamP = (e4 + warp + 8) / 9.5, lamI = Math.floor(lamP), lamF = lamP - lamI;
        var lt = vnoise(lamI * 1.3, arc4 * 0.02, seed + 61);
        var streak = vnoise(arc4 * 0.12, e4 * 0.05, seed + 62);
        var weather = smooth(0.3, 1, u4);
        var c40 = lerp(col4[0], 0.56, weather * 0.42), c41 = lerp(col4[1], 0.52, weather * 0.42), c42 = lerp(col4[2], 0.46, weather * 0.42);
        var micro = 0.5 + 0.5 * Math.sin(e4 * 2.1 + warp * 0.6);
        var sh = (0.84 + lt * 0.26 + (streak - 0.5) * 0.08) * (0.96 + 0.05 * micro);
        c40 *= sh; c41 *= sh; c42 *= sh;
        var stain4 = smooth(0.5, 0.8, nA[i] * 0.6 + nB[i] * 0.4) * 0.5;
        c40 = lerp(c40, 0.3, stain4); c41 = lerp(c41, 0.21, stain4); c42 = lerp(c42, 0.13, stain4);
        var h4 = 12 - (lamI + smooth(0, 0.14, lamF)) * 1.25 - u4 * 2 + streak * 0.4 + nB[i] * 0.7 + micro * 0.15;
        if (lamF < 0.07) { var gk = 1 - lamF / 0.07; c40 *= 1 - 0.35 * gk; c41 *= 1 - 0.36 * gk; c42 *= 1 - 0.36 * gk; }
        // peeling flakes on the outer part
        var terr = outer - rho4;
        if (terr < 7 && lt > 0.5) { var kf = 1 - terr / 7; h4 -= kf * 2.8; c40 = lerp(c40, 0.72, 0.35 * kf); c41 = lerp(c41, 0.68, 0.35 * kf); c42 = lerp(c42, 0.6, 0.35 * kf); }
        for (q = 0; q < cracks.length; q++) {
          var ck = cracks[q], lat = angDiff(th4, ck.th) * rho4, along = 1 - u4;
          if (along > ck.len || lat > 14 || lat < -14) continue;
          lat += (vnoise(e4 * 0.16, q * 7.3, ck.sd) - 0.5) * 6;
          var wid = ck.w * Math.pow(1 - along / ck.len, 1.2) + 0.6, al2 = lat < 0 ? -lat : lat;
          if (al2 < wid) {
            var cd = 1 - al2 / wid;
            if (u4 > 0.7 && al2 < wid * 0.55) al4 *= clamp((al2 / (wid * 0.55) - 0.55) * 3, 0, 1);
            h4 -= 6 * cd; c40 *= 1 - 0.78 * cd; c41 *= 1 - 0.8 * cd; c42 *= 1 - 0.8 * cd;
          } else if (al2 < wid + 1.8) { h4 += 0.8; c40 *= 1.06; c41 *= 1.06; c42 *= 1.06; }
        }
        if (al4 <= 0) continue;
        Ba[i] = al4; Br[i] = c40; Bg[i] = c41; Bb[i] = c42; Bh[i] = h4; Bks[i] = 0.3 * (1 - weather * 0.7); Bkp[i] = 26;
      }
      layers.overgrowth = shadeToCanvas({ k: 0.6, amb: 0.5, dif: 0.62, ao: 0.07, aoR: 4 });
    } else layers.overgrowth = emptyCanvas();

    })();
    (function () { var x, y, i, q;
    // ===== rough edge (burrs left by the nippers) =====
    if (OG > 0) {
      resetBufs(0);
      for (var ri = 0; ri < NROWS; ri++) for (var yb0 = ROWS[ri], xb0 = BX0; xb0 < BX1; xb0++) { i = yb0 * S + xb0;
        var T5 = TP[i];
        if (T5 < 0.5) continue;
        var d5 = RP[i] - RHO[i];
        if (d5 < -0.6 || d5 > T5 + 0.6) continue;
        var arc = (TH[i] + PI) * RP[i];
        var fibr = vnoise(arc * 0.7, d5 * 0.12, seed + 77), fib2 = vnoise(arc * 0.25, d5 * 0.3, seed + 78);
        var al5 = clamp(d5 + 0.6, 0, 1) * clamp(T5 - d5 + 0.5, 0, 1), uu = d5 / T5;
        var c50 = 0.85 - 0.14 * fibr, c51 = 0.76 - 0.15 * fibr, c52 = 0.6 - 0.13 * fibr;
        if (hornName === 'dark') { c50 = lerp(c50, 0.5, 0.35); c51 = lerp(c51, 0.43, 0.35); c52 = lerp(c52, 0.35, 0.35); }
        var gn = 0.92 + 0.1 * nF[i];
        Ba[i] = al5; Br[i] = c50 * gn; Bg[i] = c51 * gn; Bb[i] = c52 * gn;
        Bh[i] = 2.5 + fibr * 1.8 + fib2 * 1.2 + (1 - uu) * 1.5; Bks[i] = 0.06; Bkp[i] = 8;
      }
      layers.roughEdge = shadeToCanvas({ k: 0.9, amb: 0.55, dif: 0.6, ao: 0.08, aoR: 3 });
    } else layers.roughEdge = emptyCanvas();

    })();
    (function () { var x, y, i, q;
    // ===== dirt (mud / manure crust) =====
    if (DI > 0) {
      resetBufs(0);
      var nL = field(seed + 808, 24, 3, 0.55, true, 'L'), worD = makeWorley(34, seed + 9);
      var thrD = 1.1 - DI * 0.98;
      for (var ri = 0; ri < NROWS; ri++) for (var yb0 = ROWS[ri], xb0 = BX0; xb0 < BX1; xb0++) { i = yb0 * S + xb0;
        var rho6 = RHO[i], O6 = OP[i];
        if (rho6 > O6 - 0.5) continue;
        var reg6 = REG[i];
        var cen = 1 - rho6 / O6;
        var bonus = (reg6 === 5 || reg6 === 8) ? 0.18 : reg6 === 3 ? 0.04 : reg6 === 7 ? -0.08 : reg6 === 0 ? -0.06 : 0;
        var nl = nL[i], cd6 = nM[((i & 511) << 9) | (i >> 9)] * 0.8 + cen * 0.5 + bonus + (nl - 0.5) * 0.18;
        var thick = cd6 - thrD;
        if (thick <= 0) {
          if (thick > -0.09 && nF[i] > 0.82 && nl > 0.55) { Ba[i] = 0.9; Br[i] = 0.25; Bg[i] = 0.16; Bb[i] = 0.09; Bh[i] = 1.5; Bks[i] = 0.35; Bkp[i] = 30; }
          continue;
        }
        var al6 = clamp(thick * 16, 0, 1) * clamp(O6 - rho6 - 0.5, 0, 1);
        x = i % S; y = (i / S) | 0;
        var dryness = smooth(0.45, 0.62, nA[((i & 511) << 9) | (i >> 9)] + thick * 0.2);
        var m = smooth(0.3, 0.7, nl);
        var mc0 = lerp(0.36, 0.25, m), mc1 = lerp(0.245, 0.165, m), mc2 = lerp(0.15, 0.09, m);
        var man = smooth(0.62, 0.82, nA[i]) * 0.55; mc0 = lerp(mc0, 0.28, man); mc1 = lerp(mc1, 0.24, man); mc2 = lerp(mc2, 0.14, man);
        var dk = dryness * (0.6 + 0.3 * nB[i]); mc0 = lerp(mc0, 0.57, dk); mc1 = lerp(mc1, 0.47, dk); mc2 = lerp(mc2, 0.34, dk);
        var wetK = 1 - dryness, nf6 = nF[i];
        var h6 = (thick > 0.5 ? 0.5 : thick) * 22 + nl * 5.5 + nB[i] * (2.6 - dryness) + nf6 * (0.9 * dryness + 0.7 * wetK);
        if (nf6 > 0.8 && wetK > 0.4) h6 -= (nf6 - 0.8) * 9 * wetK;
        if (dryness > 0.25) {
          worD.at(x + (nB[i] - 0.5) * 10, y + (nl - 0.5) * 10);
          var ed = worD.f2 - worD.f1;
          if (ed < 2.4) { var kc = (1 - ed / 2.4) * dryness; h6 -= 4 * kc; mc0 *= 1 - 0.6 * kc; mc1 *= 1 - 0.62 * kc; mc2 *= 1 - 0.64 * kc; }
          else h6 += smooth(2, 10, ed) * 1.3 * dryness;
        }
        var gs6 = 0.92 + 0.16 * nF[i] * (0.3 + dryness);
        if (nF[i] > 0.9 && dryness > 0.4) gs6 = 1.25;
        Ba[i] = al6; Br[i] = mc0 * gs6; Bg[i] = mc1 * gs6; Bb[i] = mc2 * gs6; Bh[i] = h6 * (0.3 + 0.7 * al6);
        Bks[i] = 0.04 + (1 - dryness) * 0.5; Bkp[i] = 22 + (1 - dryness) * 22;
      }
      var dirtC = shadeToCanvas({ k: 0.5, amb: 0.5, dif: 0.66, ao: 0.06, aoR: 5 });
      var dctx = dirtC.getContext('2d'), nStraw = Math.round(8 + DI * 26), tries = 0;
      dctx.lineCap = 'round';
      while (nStraw > 0 && tries++ < 800) {
        var sx = 40 + r() * 432, sy = 40 + r() * 432, si = ((sy | 0) * S + (sx | 0));
        if (Ba[si] < 0.95) continue;
        var ang = r() * TAU, len = 10 + r() * 34, bend = (r() - 0.5) * 0.5, ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len;
        var ei = ((ey | 0) * S + (ex | 0));
        if (ex < 1 || ey < 1 || ex > 510 || ey > 510 || Ba[ei] < 0.7) continue;
        nStraw--;
        var wv = 1.6 + r() * 2.0, mx = (sx + ex) / 2 - Math.sin(ang) * len * bend * 0.3, my = (sy + ey) / 2 + Math.cos(ang) * len * bend * 0.3;
        var spal = [[0.8, 0.7, 0.45], [0.72, 0.62, 0.4], [0.62, 0.53, 0.34], [0.86, 0.78, 0.55]], sc = spal[(r() * 4) | 0];
        var wet = r() < 0.35; if (wet) sc = mix3(sc, [0.32, 0.23, 0.12], 0.5);
        dctx.strokeStyle = 'rgba(25,14,6,0.45)'; dctx.lineWidth = wv + 1.2;
        dctx.beginPath(); dctx.moveTo(sx + 0.8, sy + 1.2); dctx.quadraticCurveTo(mx + 0.8, my + 1.2, ex + 0.8, ey + 1.2); dctx.stroke();
        dctx.strokeStyle = hex(sc); dctx.lineWidth = wv;
        dctx.beginPath(); dctx.moveTo(sx, sy); dctx.quadraticCurveTo(mx, my, ex, ey); dctx.stroke();
        var nxp = -Math.sin(ang), nyp = Math.cos(ang), o1 = wv * 0.22;
        dctx.strokeStyle = hex(mix3(sc, [0.2, 0.14, 0.06], 0.35)); dctx.lineWidth = Math.max(0.4, wv * 0.18);
        dctx.beginPath(); dctx.moveTo(sx + nxp * o1, sy + nyp * o1); dctx.quadraticCurveTo(mx + nxp * o1, my + nyp * o1, ex + nxp * o1, ey + nyp * o1); dctx.stroke();
        dctx.strokeStyle = hex(mix3(sc, [1, 0.98, 0.9], wet ? 0.7 : 0.45)); dctx.lineWidth = Math.max(0.4, wv * 0.22);
        dctx.beginPath(); dctx.moveTo(sx - nxp * o1 * 1.6, sy - nyp * o1 * 1.6); dctx.quadraticCurveTo(mx - nxp * o1 * 1.6, my - nyp * o1 * 1.6, ex - nxp * o1 * 1.6, ey - nyp * o1 * 1.6); dctx.stroke();
        // partly sunk into the mud: feathered mud over one end / the middle
        var bt = r() < 0.6 ? (r() < 0.5 ? 0.05 : 0.95) : 0.5, px0 = lerp(sx, ex, bt), py0 = lerp(sy, ey, bt), mr = wv * (2.2 + r() * 1.6);
        var mg = dctx.createRadialGradient(px0, py0, 0, px0, py0, mr);
        mg.addColorStop(0, 'rgba(62,40,22,0.97)'); mg.addColorStop(0.6, 'rgba(70,46,26,0.85)'); mg.addColorStop(1, 'rgba(70,46,26,0)');
        dctx.fillStyle = mg; dctx.beginPath(); dctx.arc(px0, py0, mr, 0, TAU); dctx.fill();
      }
      for (q = 0; q < 30 + DI * 40; q++) {
        var fx2 = 40 + r() * 432, fy2 = 40 + r() * 432, fi = ((fy2 | 0) * S + (fx2 | 0));
        if (Ba[fi] < 0.95) continue;
        if (r() < 0.5) {
          var fa2 = r() * TAU, fl = 4 + r() * 8;
          dctx.strokeStyle = r() < 0.5 ? 'rgba(40,30,14,0.8)' : 'rgba(120,98,50,0.75)'; dctx.lineWidth = 0.7 + r() * 0.6;
          dctx.beginPath(); dctx.moveTo(fx2, fy2); dctx.quadraticCurveTo(fx2 + Math.cos(fa2 + 0.5) * fl * 0.5, fy2 + Math.sin(fa2 + 0.5) * fl * 0.5, fx2 + Math.cos(fa2) * fl, fy2 + Math.sin(fa2) * fl); dctx.stroke();
        } else {
          var gr2 = 0.8 + r() * 1.6;
          dctx.fillStyle = 'rgba(20,12,6,0.5)'; dctx.beginPath(); dctx.arc(fx2 + 0.6, fy2 + 0.8, gr2, 0, TAU); dctx.fill();
          dctx.fillStyle = r() < 0.5 ? '#8a7a66' : '#6c5c4c'; dctx.beginPath(); dctx.arc(fx2, fy2, gr2, 0, TAU); dctx.fill();
          dctx.fillStyle = 'rgba(255,245,225,0.5)'; dctx.beginPath(); dctx.arc(fx2 - gr2 * 0.35, fy2 - gr2 * 0.35, gr2 * 0.35, 0, TAU); dctx.fill();
        }
      }
      layers.dirt = dirtC;
    } else layers.dirt = emptyCanvas();

    })();
    // ===== stones lodged in the grooves =====
    var stones = [], slots = [], ts = [0.22, 0.4, 0.58, 0.76, 0.9];
    for (q = 0; q < ts.length; q++) {
      var yy = fa + ts[q] * (fb - fa), off = frogW(ts[q]) + grooveW(ts[q]) * 0.5;
      slots.push({ x: CX - off, y: yy }); slots.push({ x: CX + off, y: yy });
    }
    slots.push({ x: CX, y: fa + 0.7 * (fb - fa) });
    slots.push({ x: CX, y: fa - 5 });
    for (q = slots.length - 1; q > 0; q--) { var j = Math.floor(r() * (q + 1)), tmp = slots[q]; slots[q] = slots[j]; slots[j] = tmp; }
    for (q = 0; q < slots.length && stones.length < NS; q++) {
      var sl = slots[q], ok = true;
      for (var p = 0; p < stones.length; p++) { var ddx = stones[p].x - sl.x, ddy = stones[p].y - sl.y; if (ddx * ddx + ddy * ddy < 40 * 40) ok = false; }
      if (!ok) continue;
      var rad = Math.round((7 + r() * 5.5) * 10) / 10;
      stones.push({ x: Math.round((sl.x + (r() - 0.5) * 3) * 10) / 10, y: Math.round((sl.y + (r() - 0.5) * 6) * 10) / 10, r: Math.round(rad * 10) / 10, sprite: makeStone(rad, (r() * 1e9) | 0) });
    }

    // ===== outlines =====
    function poly(tab, n, inner) {
      var pts = [];
      for (var m2 = 0; m2 < n; m2++) {
        var a2 = -PI / 2 + m2 / n * TAU, f2 = ((a2 + PI) / TAU) * NA, k2 = Math.floor(f2), fr2 = f2 - k2, ka = ((k2 % NA) + NA) % NA, kb = (ka + 1) % NA;
        var rv = tab[ka] + (tab[kb] - tab[ka]) * fr2;
        if (inner) rv -= Wt[ka] + (Wt[kb] - Wt[ka]) * fr2;
        var px2 = CX + Math.cos(a2) * rv, py2 = CY + Math.sin(a2) * rv;
        if (inner) {
          var guard = 0;
          while (bulbD(px2, py2) > 0 && py2 > fa + 60 && guard++ < 220) { rv -= 1; px2 = CX + Math.cos(a2) * rv; py2 = CY + Math.sin(a2) * rv; }
        }
        pts.push({ x: Math.round(px2 * 10) / 10, y: Math.round(py2 * 10) / 10 });
      }
      return pts;
    }
    var outline = poly(Rt, 120), outerOutline = poly(Ot, 120), soleOutline = poly(Rt, 120, true);

    var hornCols = hornName === 'dark' ? ['#2a2320', '#3d322b', '#4e4036'] : hornName === 'light' ? ['#c8b088', '#b39a72', '#dcc9a4'] : ['#2a2320', '#c9b08a', '#7a6650'];
    var colors = {
      dirt: ['#5c3f25', '#46301b', '#6f5233', '#4a3d22', '#8a7254'],
      deadSole: ['#dcd4c0', '#cfc3a5', '#e8e2d2', '#bfb59c'],
      overgrowth: [hex(HP.over), hex(mix3(HP.over, [0.58, 0.54, 0.47], 0.5)), hex(mix3(HP.over, [0, 0, 0], 0.3)), '#8a7c68'],
      rot: ['#161210', '#241d18', '#0e0b0a', '#2b2520'],
      rough: ['#dcc9a2', '#cbb489', '#eadcbc', '#b8a27c'],
      horn: hornCols,
      sole: ['#f3e9d2', '#e9dcc0'],
      frog: ['#a88a85', '#957872']
    };
    var hoof = {
      size: S, center: { x: CX, y: CY }, outline: outline, outerOutline: outerOutline, soleOutline: soleOutline,
      layers: layers, stones: stones, colors: colors,
      frog: { apex: { x: CX, y: Math.round(fa) }, base: { x: CX, y: fb }, halfWidth: Math.round(FW) },
      opts: { seed: seed, overgrowth: OG, dirt: DI, deadSole: DS, rot: RT, cracks: CR, stones: NS, horn: hornName },
      genMs: 0
    };
    hoof.genMs = Date.now() - t0;
    return hoof;
  }

  // ---------- pebble sprite ----------
  function makeStone(r, sd) {
    var n = Math.ceil(2 * r + 4), c = mkCanvas(n, n), ctx = c.getContext('2d'), img = ctx.createImageData(n, n), d = img.data, rr = rng(sd);
    var pal = [[0.5, 0.47, 0.43], [0.56, 0.46, 0.33], [0.36, 0.34, 0.32], [0.52, 0.39, 0.31], [0.62, 0.58, 0.5]][(rr() * 5) | 0];
    var rot = rr() * PI, asp = 0.72 + rr() * 0.25, cx = n / 2, cy = n / 2, ws = (rr() * 1e6) | 0;
    var cr = Math.cos(rot), sr = Math.sin(rot);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var dx = x + 0.5 - cx, dy = y + 0.5 - cy, lx = dx * cr + dy * sr, ly = (-dx * sr + dy * cr) / asp;
      var ang = Math.atan2(ly, lx), rad = r * (0.82 + 0.26 * vnoise(Math.cos(ang) * 1.3 + 3, Math.sin(ang) * 1.3 + 3, ws));
      var q = Math.sqrt(lx * lx + ly * ly) / rad, j = (y * n + x) * 4;
      if (q > 1.18) continue;
      if (q > 1) { // soft contact shadow
        var sdw = (1.18 - q) / 0.18; d[j] = 20; d[j + 1] = 14; d[j + 2] = 8; d[j + 3] = 110 * sdw * (dy > -1 ? 1 : 0.4); continue;
      }
      var hz = Math.sqrt(1 - q * q), bump = (vnoise(x * 0.6, y * 0.6, ws + 3) - 0.5) * 0.5, nx = (dx / r) * 0.75 + bump, ny = (dy / r) * 0.75 + bump * 0.5, nz = hz + 0.55, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= l; ny /= l; nz /= l;
      var df = Math.max(0, nx * LX + ny * LY + nz * LZ), sp = Math.pow(Math.max(0, nx * HX + ny * HY + nz * HZ), 14) * 0.12;
      var sp2 = vnoise(x * 0.9, y * 0.9, ws + 1), sp3 = hash2(x, y, ws + 2);
      var tone = 0.85 + 0.25 * sp2 - (sp3 > 0.9 ? 0.25 : 0) + (sp3 < 0.05 ? 0.2 : 0);
      var lum = (0.38 + 0.7 * df) * tone;
      d[j] = (pal[0] * lum + sp) * 255; d[j + 1] = (pal[1] * lum + sp) * 255; d[j + 2] = (pal[2] * lum + sp) * 255;
      d[j + 3] = 255 * clamp((1 - q) * rad * 1.5, 0, 1);
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // ---------- full stack helper ----------
  function drawHoof(ctx, hoof, x, y, scale, layersObj) {
    var L = layersObj || hoof.layers, sz = S * scale, order = ['clean', 'rot', 'deadSole', 'overgrowth', 'roughEdge', 'dirt'];
    for (var i = 0; i < order.length; i++) if (L[order[i]]) ctx.drawImage(L[order[i]], x, y, sz, sz);
    for (i = 0; i < hoof.stones.length; i++) {
      var st = hoof.stones[i]; if (st.removed) continue;
      var w = st.sprite.width * scale;
      ctx.drawImage(st.sprite, x + st.x * scale - w / 2, y + st.y * scale - w / 2, w, w);
    }
  }

  // ---------- leg fur + drop shadow ----------
  function buildFur(hoof) {
    var PAD = 72, c = mkCanvas(S + PAD * 2, S + PAD * 2), ctx = c.getContext('2d'), r = rng((hoof.opts.seed | 0) * 97 + 5);
    ctx.translate(PAD, PAD);
    var ol = hoof.outline, i;
    // soft drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(20,10,4,0.5)'; ctx.shadowBlur = 22; ctx.shadowOffsetX = 6; ctx.shadowOffsetY = 9;
    ctx.fillStyle = 'rgba(30,18,10,0.9)';
    ctx.beginPath(); ctx.moveTo(ol[0].x, ol[0].y); for (i = 1; i < ol.length; i++) ctx.lineTo(ol[i].x, ol[i].y); ctx.closePath(); ctx.fill();
    ctx.restore();
    // soft dark under-fur behind the heels
    var g = ctx.createRadialGradient(CX, CY + 168, 10, CX, CY + 168, 120);
    g.addColorStop(0, 'rgba(48,40,35,0.85)'); g.addColorStop(1, 'rgba(48,40,35,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(CX, CY + 172, 125, 62, 0, 0, TAU); ctx.fill();
    // hair strands fanning out from the back half of the outline (two passes: dark long, then lighter short)
    ctx.lineCap = 'round';
    var furA = ['#3f3732', '#4d443e', '#5a4f47', '#463d37'], furB = ['#6d6158', '#7f7268', '#93867a', '#5f544c'];
    for (var pass = 0; pass < 2; pass++) {
      var cols = pass ? furB : furA, nH = pass ? 700 : 1000;
      for (var k = 0; k < nH; k++) {
        var a = PI * 0.1 + r() * PI * 0.8;
        var idx = Math.round(((a + PI / 2) / TAU) * ol.length) % ol.length, p = ol[idx];
        var nx = Math.cos(a), ny = Math.sin(a), back = Math.sin(a);
        var len = (8 + r() * 30) * (0.25 + back * back * 1.1) * (pass ? 0.75 : 1), sx = p.x - nx * 7, sy = p.y - ny * 7;
        var curl = (r() - 0.5) * 0.7 + (p.x < CX ? 0.3 : -0.3) * back;
        var ex = sx + (nx * Math.cos(curl) - ny * Math.sin(curl)) * len, ey = sy + (ny * Math.cos(curl) + nx * Math.sin(curl)) * len;
        ctx.strokeStyle = cols[(r() * cols.length) | 0]; ctx.globalAlpha = 0.45 + r() * 0.5; ctx.lineWidth = 0.6 + r() * (pass ? 0.9 : 1.4);
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + nx * len * 0.55, sy + ny * len * 0.55, ex, ey); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    return { c: c, pad: PAD };
  }
  function drawLegFur(ctx, hoof, x, y, scale) {
    if (!hoof) return;
    if (!hoof._fur) hoof._fur = buildFur(hoof);
    var f = hoof._fur, sz = f.c.width * scale;
    ctx.drawImage(f.c, x - f.pad * scale, y - f.pad * scale, sz, sz);
  }

  // ---------- background ----------
  var bgCache = null;
  function buildBackground(w, h) {
    var c = mkCanvas(w, h), ctx = c.getContext('2d'), r = rng(4242), i, k;
    // barn planks
    var nb = Math.max(4, Math.round(w / 80)), pw = w / nb;
    for (i = 0; i < nb; i++) {
      var tone = 0.85 + r() * 0.25, x0 = i * pw;
      var g = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
      g.addColorStop(0, rgba([0.33 * tone, 0.21 * tone, 0.13 * tone], 1)); g.addColorStop(0.5, rgba([0.4 * tone, 0.26 * tone, 0.16 * tone], 1)); g.addColorStop(1, rgba([0.3 * tone, 0.19 * tone, 0.12 * tone], 1));
      ctx.fillStyle = g; ctx.fillRect(x0, 0, pw + 1, h);
      ctx.strokeStyle = 'rgba(20,10,4,0.25)';
      for (k = 0; k < 14; k++) {
        var gx = x0 + 4 + r() * (pw - 8), amp = 2 + r() * 5, ph = r() * 10;
        ctx.lineWidth = 0.6 + r() * 1.2; ctx.beginPath();
        for (var yy = 0; yy <= h; yy += 16) { var xx = gx + Math.sin(yy * 0.012 + ph) * amp; if (yy === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
        ctx.stroke();
      }
      for (k = 0; k < 2; k++) { // knots
        var kx = x0 + pw * (0.25 + r() * 0.5), ky = r() * h, kr = 4 + r() * 6;
        var kg = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr * 2);
        kg.addColorStop(0, 'rgba(25,12,5,0.7)'); kg.addColorStop(0.5, 'rgba(40,20,8,0.35)'); kg.addColorStop(1, 'rgba(40,20,8,0)');
        ctx.fillStyle = kg; ctx.beginPath(); ctx.ellipse(kx, ky, kr * 1.4, kr * 2.6, 0, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgba(12,6,2,0.55)'; ctx.fillRect(x0 - 1.5, 0, 3, h);
      ctx.fillStyle = 'rgba(255,220,170,0.06)'; ctx.fillRect(x0 + 1.5, 0, 2, h);
    }
    // straw floor at the bottom
    var floorY = h * 0.8;
    var fg = ctx.createLinearGradient(0, floorY - 30, 0, h);
    fg.addColorStop(0, 'rgba(120,88,40,0)'); fg.addColorStop(0.25, 'rgba(120,88,40,0.9)'); fg.addColorStop(1, 'rgba(95,68,30,1)');
    ctx.fillStyle = fg; ctx.fillRect(0, floorY - 30, w, h - floorY + 30);
    ctx.lineCap = 'round';
    var strawCols = ['#d9b867', '#c9a453', '#e8cf86', '#b08a3e', '#a07c38', '#f0dca0'];
    for (k = 0; k < Math.round(w * (h - floorY) / 60); k++) {
      var sx = r() * w, sy = floorY - 20 + Math.pow(r(), 0.7) * (h - floorY + 30), a = (r() - 0.5) * 1.2 + (r() < 0.5 ? 0 : PI), len = 14 + r() * 36;
      ctx.strokeStyle = 'rgba(40,25,8,0.35)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(sx + 1, sy + 1.5); ctx.lineTo(sx + Math.cos(a) * len + 1, sy + Math.sin(a) * len * 0.4 + 1.5); ctx.stroke();
      ctx.strokeStyle = strawCols[(r() * strawCols.length) | 0]; ctx.lineWidth = 1 + r() * 1.6;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len * 0.4); ctx.stroke();
    }
    // leather apron (the hoof rests on it)
    var ax = w * 0.5, ay = h * 0.5, aw = Math.min(w * 0.62, 300), ah = h * 0.33;
    function apronPath() {
      ctx.beginPath();
      ctx.moveTo(ax - aw * 1.25, ay - ah * 0.82);
      ctx.bezierCurveTo(ax - aw * 0.4, ay - ah * 1.08, ax + aw * 0.4, ay - ah * 1.08, ax + aw * 1.25, ay - ah * 0.82);
      ctx.lineTo(ax + aw * 1.12, ay + ah * 0.95);
      ctx.bezierCurveTo(ax + aw * 0.4, ay + ah * 1.18, ax - aw * 0.4, ay + ah * 1.18, ax - aw * 1.12, ay + ah * 0.95);
      ctx.closePath();
    }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    apronPath(); ctx.fillStyle = '#5a3a22'; ctx.fill(); ctx.restore();
    ctx.save(); apronPath(); ctx.clip();
    var lg = ctx.createRadialGradient(ax - aw * 0.3, ay - ah * 0.5, 20, ax, ay, aw * 1.5);
    lg.addColorStop(0, '#8a5a34'); lg.addColorStop(0.55, '#6a4327'); lg.addColorStop(1, '#3e2615');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);
    // leather grain (per pixel at half res)
    var gw2 = Math.ceil(w / 2), gh2 = Math.ceil(h / 2), gc = mkCanvas(gw2, gh2), gctx = gc.getContext('2d'), gim = gctx.createImageData(gw2, gh2), gd = gim.data;
    for (var yy2 = 0; yy2 < gh2; yy2++) for (var xx2 = 0; xx2 < gw2; xx2++) {
      var n1 = vnoise(xx2 * 0.35, yy2 * 0.35, 9), n2 = vnoise(xx2 * 0.05, yy2 * 0.05, 10), cell = vnoise(xx2 * 0.9, yy2 * 0.9, 11);
      var v = (n1 - 0.5) * 0.45 + (n2 - 0.5) * 0.25 + (cell > 0.78 ? -0.18 : 0);
      var j = (yy2 * gw2 + xx2) * 4;
      if (v < 0) { gd[j] = 20; gd[j + 1] = 10; gd[j + 2] = 4; gd[j + 3] = clamp(-v * 255, 0, 120); }
      else { gd[j] = 255; gd[j + 1] = 220; gd[j + 2] = 180; gd[j + 3] = clamp(v * 90, 0, 40); }
    }
    gctx.putImageData(gim, 0, 0);
    ctx.drawImage(gc, 0, 0, w, h);
    // scuffs
    for (k = 0; k < 40; k++) {
      var scx = ax + (r() - 0.5) * aw * 2, scy = ay + (r() - 0.5) * ah * 2;
      ctx.strokeStyle = r() < 0.5 ? 'rgba(255,215,170,0.08)' : 'rgba(20,8,2,0.18)'; ctx.lineWidth = 1 + r() * 3;
      ctx.beginPath(); ctx.moveTo(scx, scy); ctx.lineTo(scx + (r() - 0.5) * 40, scy + (r() - 0.5) * 14); ctx.stroke();
    }
    // worn darker patch where hooves rest
    var wg = ctx.createRadialGradient(ax, ay, 10, ax, ay, aw * 0.75);
    wg.addColorStop(0, 'rgba(30,16,6,0.35)'); wg.addColorStop(1, 'rgba(30,16,6,0)');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, w, h);
    ctx.restore();
    // warm pool of light where the hoof sits
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var pg = ctx.createRadialGradient(ax, ay - ah * 0.1, 10, ax, ay, aw * 1.05);
    pg.addColorStop(0, 'rgba(255,170,90,0.22)'); pg.addColorStop(0.5, 'rgba(255,150,70,0.08)'); pg.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = pg; ctx.fillRect(0, 0, w, h); ctx.restore();
    // stitching
    ctx.save();
    ctx.translate(ax, ay); ctx.scale(0.93, 0.9); ctx.translate(-ax, -ay);
    apronPath(); ctx.setLineDash([7, 6]); ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(20,10,4,0.5)'; ctx.stroke();
    ctx.translate(-0.8, -0.8); ctx.strokeStyle = 'rgba(236,210,160,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);
    apronPath(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(25,12,5,0.6)'; ctx.stroke();
    // warm light shaft from upper left
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var sg = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.6);
    sg.addColorStop(0, 'rgba(255,190,110,0.22)'); sg.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-w * 0.1, 0); ctx.lineTo(w * 0.55, 0); ctx.lineTo(w * 1.05, h * 0.75); ctx.lineTo(w * 0.35, h * 0.85); ctx.closePath(); ctx.fill();
    ctx.restore();
    // vignette
    var vg = ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,3,0,0.72)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    return c;
  }
  function drawBackground(ctx, w, h, t) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); t = t || 0;
    if (!bgCache || bgCache.w !== w || bgCache.h !== h) bgCache = { w: w, h: h, c: buildBackground(w, h) };
    ctx.drawImage(bgCache.c, 0, 0, w, h);
    // floating dust motes in the light
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 22; k++) {
      var hx = hash2(k, 1, 77), hy = hash2(k, 2, 77), sp = 0.4 + hash2(k, 3, 77);
      var mx = ((hx * w + t * 7 * sp + Math.sin(t * 0.6 + k) * 10) % w + w) % w;
      var my = ((hy * h * 0.8 - t * 5 * sp) % (h * 0.8) + h * 0.8) % (h * 0.8);
      var a = 0.12 + 0.12 * Math.sin(t * 1.3 + k * 2.1);
      ctx.fillStyle = 'rgba(255,220,160,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(mx, my, 1 + hash2(k, 4, 77) * 1.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- donkey head ----------
  var COATS = {
    grey: { coat: '#a39c96', shade: '#7d7670', line: '#4a4440', muzzle: '#f0ebe4', ear: '#e4d2cc', tip: '#3d3734', ring: '#d9d3cc', hair: '#4b4441' },
    brown: { coat: '#8f6a4a', shade: '#6c4e35', line: '#3e2a1c', muzzle: '#eadcc6', ear: '#e3c9b8', tip: '#2e2018', ring: '#c9ad92', hair: '#3a2a1e' },
    cream: { coat: '#dccba9', shade: '#bba887', line: '#6e5d45', muzzle: '#fbf6ec', ear: '#f0dccf', tip: '#8a7558', ring: '#f2e8d6', hair: '#9a8464' },
    black: { coat: '#4a4441', shade: '#34302e', line: '#1a1716', muzzle: '#cfc5ba', ear: '#a8958e', tip: '#141211', ring: '#8a817a', hair: '#1c1918' }
  };
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU); }
  function drawDonkeyHead(ctx, x, y, size, st) {
    st = st || {};
    var mood = clamp(st.mood == null ? 1 : +st.mood, 0, 1), blink = clamp(+st.blink || 0, 0, 1), fl = clamp(+st.flinch || 0, 0, 1), t = +st.t || 0;
    var P = COATS[st.coat] || COATS.grey, u = size / 104;
    ctx.save();
    ctx.translate(x + Math.sin(t * 52) * fl * 2.2 * u, y + 8 * u + fl * 1.5 * u);
    ctx.scale(u, u);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var earA = lerp(1.32, 0.2, mood) + Math.sin(t * 1.6) * 0.04 * mood + fl * 0.3;
    var twitch = Math.sin(t * 9) * 0.06 * fl;
    for (var sd = -1; sd <= 1; sd += 2) {
      ctx.save();
      ctx.translate(sd * 14, -20);
      ctx.rotate(sd * (earA + (sd > 0 ? twitch : -twitch)) + sd * 0.05 * Math.sin(t * 0.7 + sd));
      // ear: long leaf shape
      ctx.beginPath(); ctx.moveTo(-9, 2); ctx.bezierCurveTo(-13, -22, -6, -40, 0, -46); ctx.bezierCurveTo(6, -40, 13, -22, 9, 2); ctx.closePath();
      ctx.fillStyle = P.coat; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = P.line; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, -1); ctx.bezierCurveTo(-8, -20, -4, -33, 0, -38); ctx.bezierCurveTo(4, -33, 8, -20, 5, -1); ctx.closePath();
      ctx.fillStyle = P.ear; ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.moveTo(-9, 2); ctx.bezierCurveTo(-13, -22, -6, -40, 0, -46); ctx.bezierCurveTo(6, -40, 13, -22, 9, 2); ctx.closePath(); ctx.clip();
      ctx.fillStyle = P.tip; ctx.beginPath(); ctx.ellipse(0, -46, 10, 9, 0, 0, TAU); ctx.fill(); ctx.restore();
      ctx.restore();
    }
    // forelock behind skull top
    ctx.fillStyle = P.hair;
    for (var k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(k * 4 - 4, -18); ctx.quadraticCurveTo(k * 5 + Math.sin(t * 2 + k) * 0.8, -32 - (3 - Math.abs(k)) * 1.5, k * 4 + 4, -18); ctx.fill(); }
    // head
    ell(ctx, 0, -2, 28, 25); ctx.fillStyle = P.coat; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = P.line; ctx.stroke();
    ell(ctx, 0, 23, 23, 17.5); ctx.fillStyle = P.coat; ctx.fill(); ctx.stroke();
    ell(ctx, 0, -2, 26.8, 23.8); ctx.fillStyle = P.coat; ctx.fill();
    var hg = ctx.createRadialGradient(-8, -12, 2, 0, 0, 34); hg.addColorStop(0, 'rgba(255,255,255,0.18)'); hg.addColorStop(1, 'rgba(0,0,0,0.12)');
    ell(ctx, 0, -2, 26.8, 23.8); ctx.fillStyle = hg; ctx.fill();
    // muzzle
    ell(ctx, 0, 24, 21.5, 16); ctx.fillStyle = P.muzzle; ctx.fill();
    ell(ctx, -6, 18, 9, 5, -0.3); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    // blush
    if (mood > 0.55) { ctx.globalAlpha = (mood - 0.55) * 1.6; ell(ctx, -20, 12, 5.5, 3.5); ctx.fillStyle = '#e89a9a'; ctx.fill(); ell(ctx, 20, 12, 5.5, 3.5); ctx.fill(); ctx.globalAlpha = 1; }
    // eyes
    var lidBase = mood < 0.4 ? (0.4 - mood) * 0.9 : 0, lid = Math.max(lidBase, blink);
    for (sd = -1; sd <= 1; sd += 2) {
      var ex = sd * 12.5, ey = -3;
      ell(ctx, ex, ey, 8.6, 9.2); ctx.fillStyle = P.ring; ctx.fill();
      if (fl > 0.5) {
        ctx.strokeStyle = '#1d1512'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ex - sd * 5, ey - 4.5); ctx.lineTo(ex + sd * 4, ey); ctx.lineTo(ex - sd * 5, ey + 4.5); ctx.stroke();
        continue;
      }
      if (lid > 0.92) {
        ctx.strokeStyle = P.line; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(ex - 6.5, ey); ctx.quadraticCurveTo(ex, ey + 4.5, ex + 6.5, ey); ctx.stroke();
        ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ex + sd * 5.5, ey + 1.2); ctx.lineTo(ex + sd * 8, ey + 3.2); ctx.stroke();
        continue;
      }
      ctx.save(); ell(ctx, ex, ey, 6.2, 7.2); ctx.clip();
      var eg = ctx.createRadialGradient(ex - 1, ey + 1, 0.5, ex, ey, 7.5); eg.addColorStop(0, '#5a3a24'); eg.addColorStop(0.55, '#2a1a12'); eg.addColorStop(1, '#0f0a08');
      ctx.fillStyle = eg; ctx.fillRect(ex - 8, ey - 8, 16, 16);
      ctx.fillStyle = '#fff'; ell(ctx, ex - 2, ey - 2.8, 2.3, 2.5); ctx.fill(); ell(ctx, ex + 2.1, ey + 2.4, 1.1, 1.1); ctx.fill();
      if (lid > 0.01) {
        var lh = -7.4 + lid * 14.8;
        ctx.fillStyle = P.coat; ctx.fillRect(ex - 8, ey - 8, 16, lh + 8 + 0.6);
        ctx.strokeStyle = P.line; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(ex - 7, ey + lh); ctx.quadraticCurveTo(ex, ey + lh + 1.2, ex + 7, ey + lh); ctx.stroke();
      }
      ctx.restore();
      ell(ctx, ex, ey, 6.2, 7.2); ctx.strokeStyle = P.line; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // brows
    ctx.strokeStyle = P.line; ctx.lineWidth = 2.6;
    for (sd = -1; sd <= 1; sd += 2) {
      var ang = (mood - 0.5) * 0.7 + fl * 0.4;
      var bx0 = sd * 6, bx1 = sd * 18, by0 = -14.5 - (ang > 0 ? ang * 3 : ang * 5), by1 = -15 - (ang > 0 ? ang * 1.5 : -ang * 3);
      ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.quadraticCurveTo((bx0 + bx1) / 2, Math.min(by0, by1) - 1.5 - mood * 1.5, bx1, by1); ctx.stroke();
    }
    // nostrils
    var nf = 1 + fl * 0.45;
    ctx.fillStyle = '#4a3530';
    ell(ctx, -10, 24, 2 * nf, 4.6 * nf, 0.55); ctx.fill(); ell(ctx, 10, 24, 2 * nf, 4.6 * nf, -0.55); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ell(ctx, -11.2, 21.5, 0.9, 1.6, 0.55); ctx.fill(); ell(ctx, 8.8, 21.5, 0.9, 1.6, -0.55); ctx.fill();
    // mouth
    ctx.strokeStyle = P.line; ctx.lineWidth = 2.2;
    if (fl > 0.5) {
      ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.moveTo(-8, 34); ctx.lineTo(8, 34); ctx.lineTo(7, 38.5); ctx.lineTo(-7, 38.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 1; ctx.beginPath(); for (k = -1; k <= 1; k++) { ctx.moveTo(k * 4, 34); ctx.lineTo(k * 4, 38.5); } ctx.stroke();
    } else {
      var curve = (mood - 0.45) * 9;
      ctx.beginPath(); ctx.moveTo(-9, 35 - curve * 0.25); ctx.quadraticCurveTo(0, 35 + curve, 9, 35 - curve * 0.25); ctx.stroke();
      if (mood > 0.8) { ctx.fillStyle = '#d97878'; ctx.beginPath(); ctx.ellipse(0, 36 + curve * 0.55, 3, 2, 0, 0, PI); ctx.fill(); }
    }
    // sweat drop & wince marks
    if (fl > 0.25) {
      ctx.globalAlpha = clamp((fl - 0.25) * 2, 0, 1);
      ctx.fillStyle = '#9fd4f5'; ctx.strokeStyle = '#3d7fae'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(31, -20); ctx.quadraticCurveTo(36, -10, 31, -7); ctx.quadraticCurveTo(26, -10, 31, -20); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = P.line; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-36, -8); ctx.lineTo(-42, -12); ctx.moveTo(-37, -2); ctx.lineTo(-44, -2); ctx.moveTo(-36, 4); ctx.lineTo(-42, 8); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ---------- tools ----------
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function steel(ctx, x0, x1) { var g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#5d6670'); g.addColorStop(0.35, '#e9eef2'); g.addColorStop(0.55, '#aab3bb'); g.addColorStop(1, '#4a525a'); return g; }
  function wood(ctx, x0, x1) { var g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#6b3e1e'); g.addColorStop(0.4, '#c98a4e'); g.addColorStop(0.7, '#a86a36'); g.addColorStop(1, '#5a3318'); return g; }
  function grip(ctx, x0, x1, base) { var g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, base[0]); g.addColorStop(0.4, base[1]); g.addColorStop(1, base[2]); return g; }
  var OUT = '#2a1a10';
  function outline(ctx, lw) { ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(); }
  // each tool in local space: tip at (0,0), handle extending to +y, total length ~160
  function toolBrush(ctx, st, ic) {
    var lw = ic ? 5 : 2;
    rr(ctx, -7, 54, 14, 100, 7); ctx.fillStyle = wood(ctx, -7, 7); ctx.fill(); outline(ctx, lw);
    ctx.fillStyle = OUT; ell(ctx, 0, 142, 2.6, 2.6); ctx.fill();
    rr(ctx, -36, 20, 72, 38, 11); ctx.fillStyle = wood(ctx, -36, 36); ctx.fill(); outline(ctx, lw);
    ctx.strokeStyle = 'rgba(70,35,10,0.45)'; ctx.lineWidth = ic ? 2.5 : 1.2;
    ctx.beginPath(); ctx.moveTo(-28, 33); ctx.quadraticCurveTo(0, 30, 28, 34); ctx.moveTo(-26, 44); ctx.quadraticCurveTo(0, 47, 26, 43); ctx.stroke();
    var spread = st && st.pressing ? 5 : 0, i;
    if (ic) {
      for (i = 0; i < 6; i++) {
        var tx = -30 + i * 12;
        ctx.beginPath(); ctx.moveTo(tx - 4, 22); ctx.lineTo(tx - 5.5, -8); ctx.lineTo(tx + 5.5, -8); ctx.lineTo(tx + 4, 22); ctx.closePath();
        ctx.fillStyle = i % 2 ? '#c9a24f' : '#e6c983'; ctx.fill(); outline(ctx, 3);
      }
      return;
    }
    for (i = 0; i < 70; i++) {
      var bx = -32 + i * (64 / 69), sp = (bx / 32) * spread, h = hash2(i, 3, 9);
      ctx.strokeStyle = h < 0.45 ? '#d8b56b' : h < 0.8 ? '#b8924a' : '#7a5a2a'; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(bx, 22); ctx.lineTo(bx + sp + (h - 0.5) * 1.6, 1 + h * 2.2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(40,20,5,0.35)'; ctx.fillRect(-32, 19, 64, 4);
  }
  function toolPick(ctx, st, ic) {
    var lw = ic ? 5 : 2;
    rr(ctx, -10, 62, 20, 94, 9); ctx.fillStyle = grip(ctx, -10, 10, ['#8a1f14', '#e0533a', '#7a1a10']); ctx.fill(); outline(ctx, lw);
    if (!ic) { ctx.strokeStyle = 'rgba(60,10,5,0.5)'; ctx.lineWidth = 1.5; for (var y = 74; y < 150; y += 8) { ctx.beginPath(); ctx.moveTo(-9, y); ctx.lineTo(9, y); ctx.stroke(); } }
    rr(ctx, -7, 56, 14, 10, 3); ctx.fillStyle = steel(ctx, -7, 7); ctx.fill(); outline(ctx, lw * 0.7);
    // shaft + hook (tip at 0,0)
    ctx.beginPath();
    ctx.moveTo(-3.5, 58); ctx.lineTo(-3.5, 34); ctx.bezierCurveTo(-3.5, 18, -18, 18, -16, 6); ctx.quadraticCurveTo(-12, -2, 0, 0);
    ctx.quadraticCurveTo(-8, 5, -9, 9); ctx.bezierCurveTo(-9, 16, 3.5, 18, 3.5, 34); ctx.lineTo(3.5, 58); ctx.closePath();
    ctx.fillStyle = steel(ctx, -16, 4); ctx.fill(); outline(ctx, lw * 0.8);
  }
  function toolNippers(ctx, st, ic) {
    var lw = ic ? 5 : 2, op = clamp(st && st.open != null ? st.open : 0, 0, 1) * 0.32;
    var pv = 34;
    for (var sd = -1; sd <= 1; sd += 2) {
      // handle (rotates opposite to jaw)
      ctx.save(); ctx.translate(0, pv); ctx.rotate(-sd * op * 0.5);
      ctx.beginPath(); ctx.moveTo(sd * 2, 0); ctx.lineTo(sd * 7, 4); ctx.lineTo(sd * 15, 124); ctx.lineTo(sd * 7, 125); ctx.lineTo(sd * 0.5, 6); ctx.closePath();
      ctx.fillStyle = steel(ctx, -15, 15); ctx.fill(); outline(ctx, lw * 0.7);
      ctx.beginPath(); ctx.moveTo(sd * 8, 66); ctx.lineTo(sd * 16.5, 124); ctx.quadraticCurveTo(sd * 12, 132, sd * 6, 126); ctx.lineTo(sd * 3, 68); ctx.closePath();
      ctx.fillStyle = grip(ctx, -16, 16, ['#1d3f6e', '#3f7ac0', '#183256']); ctx.fill(); outline(ctx, lw * 0.7);
      ctx.restore();
    }
    for (sd = -1; sd <= 1; sd += 2) {
      ctx.save(); ctx.translate(0, pv); ctx.rotate(sd * op);
      ctx.beginPath(); ctx.moveTo(sd * 1, -pv + 1); ctx.quadraticCurveTo(sd * 20, -pv + 2, sd * 21, -pv + 16); ctx.quadraticCurveTo(sd * 20, -4, sd * 6, 4); ctx.lineTo(sd * 1, 0); ctx.closePath();
      ctx.fillStyle = steel(ctx, sd < 0 ? -22 : 0, sd < 0 ? 0 : 22); ctx.fill(); outline(ctx, lw * 0.8);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sd * 2, -pv + 2.5); ctx.quadraticCurveTo(sd * 15, -pv + 3, sd * 18, -pv + 12); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = steel(ctx, -5, 5); ell(ctx, 0, pv, 5, 5); ctx.fill(); outline(ctx, lw * 0.6);
    ctx.fillStyle = '#333'; ell(ctx, 0, pv, 1.6, 1.6); ctx.fill();
  }
  function toolKnife(ctx, st, ic) {
    var lw = ic ? 5 : 2;
    rr(ctx, -10, 58, 20, 98, 10); ctx.fillStyle = wood(ctx, -10, 10); ctx.fill(); outline(ctx, lw);
    if (!ic) { ctx.strokeStyle = 'rgba(60,30,10,0.45)'; ctx.lineWidth = 1; for (var k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-5 + k * 2.5, 64); ctx.quadraticCurveTo(-3 + k * 2.2, 105, -5 + k * 2.6, 150); ctx.stroke(); } }
    rr(ctx, -9, 50, 18, 11, 3); ctx.fillStyle = grip(ctx, -9, 9, ['#7a5a20', '#e8c060', '#6a4a18']); ctx.fill(); outline(ctx, lw * 0.7);
    // blade with curled (loop) tip
    ctx.beginPath();
    ctx.moveTo(-6, 51); ctx.lineTo(-6.5, 16); ctx.quadraticCurveTo(-7, 5, 0, 0); ctx.bezierCurveTo(9, -4, 15, 6, 10, 12);
    ctx.quadraticCurveTo(7, 8, 4, 9); ctx.lineTo(6, 51); ctx.closePath();
    ctx.fillStyle = steel(ctx, -7, 12); ctx.fill(); outline(ctx, lw * 0.8);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-4.8, 48); ctx.lineTo(-5, 16); ctx.quadraticCurveTo(-5, 6, 1, 2.5); ctx.stroke();
  }
  function toolRasp(ctx, st, ic) {
    var lw = ic ? 5 : 2;
    rr(ctx, -9, 112, 18, 46, 8); ctx.fillStyle = wood(ctx, -9, 9); ctx.fill(); outline(ctx, lw);
    rr(ctx, -4, 104, 8, 12, 2); ctx.fillStyle = '#555'; ctx.fill();
    rr(ctx, -15, 0, 30, 108, 5); ctx.fillStyle = grip(ctx, -15, 15, ['#3a4048', '#9aa3ab', '#3f454c']); ctx.fill(); outline(ctx, lw * 0.8);
    ctx.save(); rr(ctx, -13, 2, 26, 104, 4); ctx.clip();
    ctx.strokeStyle = ic ? 'rgba(20,24,28,0.8)' : 'rgba(20,24,28,0.55)'; ctx.lineWidth = ic ? 2.2 : 1.1;
    var stp = ic ? 9 : 5;
    for (var y = -10; y < 120; y += stp) { ctx.beginPath(); ctx.moveTo(-14, y); ctx.lineTo(14, y + 12); ctx.stroke(); }
    if (!ic) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; for (y = -10; y < 120; y += stp) { ctx.beginPath(); ctx.moveTo(-14, y + 1.2); ctx.lineTo(14, y + 13.2); ctx.stroke(); } }
    ctx.restore();
  }
  var TOOLS = { brush: toolBrush, pick: toolPick, nippers: toolNippers, knife: toolKnife, rasp: toolRasp };

  function drawTool(ctx, tool, x, y, angle, scale, state) {
    var fn = TOOLS[tool]; if (!fn) return;
    state = state || {}; scale = scale || 1;
    var ca = Math.cos(angle || 0), rot = -0.42 + 0.22 * ca;
    var press = state.pressing ? 1 : 0;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale * (1 - press * 0.03), scale * (1 - press * 0.03));
    ctx.shadowColor = 'rgba(15,6,0,0.45)'; ctx.shadowBlur = 10 * scale; ctx.shadowOffsetX = (press ? 3 : 9) * scale; ctx.shadowOffsetY = (press ? 4 : 12) * scale;
    // draw the silhouette once with the shadow, then the detailed tool on top without
    fn(ctx, state, false);
    ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    fn(ctx, state, false);
    ctx.restore();
  }
  function drawToolIcon(ctx, tool, x, y, size, active) {
    var fn = TOOLS[tool]; if (!fn) return;
    var R = size / 2;
    ctx.save();
    if (active) { ctx.shadowColor = 'rgba(255,190,80,0.9)'; ctx.shadowBlur = size * 0.25; }
    else { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = size * 0.12; ctx.shadowOffsetY = size * 0.05; }
    var g = ctx.createRadialGradient(x - R * 0.3, y - R * 0.4, R * 0.1, x, y, R);
    if (active) { g.addColorStop(0, '#fff6dc'); g.addColorStop(1, '#f2c76a'); } else { g.addColorStop(0, '#f4ead6'); g.addColorStop(1, '#cdb894'); }
    ell(ctx, x, y, R * 0.96, R * 0.96); ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = Math.max(1.5, size * (active ? 0.07 : 0.04)); ctx.strokeStyle = active ? '#e0781e' : '#7a5c3a'; ctx.stroke();
    // tool, tip toward upper right
    var sc = size / (tool === 'brush' ? 150 : 168), rot = -0.75;
    ctx.save(); ell(ctx, x, y, R * 0.94, R * 0.94); ctx.clip();
    var mid = tool === 'brush' ? 70 : 78;
    ctx.translate(x - (-Math.sin(rot) * mid) * sc, y - (Math.cos(rot) * mid) * sc);
    ctx.rotate(rot); ctx.scale(sc, sc);
    fn(ctx, { open: 0.6 }, true);
    ctx.restore();
    ctx.restore();
  }

  window.HoofArt = {
    generate: generate,
    drawBackground: drawBackground,
    drawLegFur: drawLegFur,
    drawDonkeyHead: drawDonkeyHead,
    drawToolIcon: drawToolIcon,
    drawTool: drawTool,
    drawHoof: drawHoof,
    makeStone: makeStone,
    COATS: Object.keys(COATS),
    TOOLS: Object.keys(TOOLS)
  };
})();

};
