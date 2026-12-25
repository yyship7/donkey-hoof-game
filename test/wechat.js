// 在浏览器里模拟微信环境跑 wechat/：游戏代码看不到 window、document 等浏览器全局对象，只能用 wx。
// 用法：node test/wechat.js [截图目录]   需要 playwright
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', 'wechat');
const shots = process.argv[2];
const files = {};
for (const f of ['game.js', 'js/adapter.js', 'js/gen-audio.js', 'js/gen-art.js', 'js/gen-game.js']) files['./' + f] = fs.readFileSync(path.join(root, f), 'utf8');

function boot(files) {
  const handlers = {}, log = (window.__log = { vibrate: 0, audio: 0, share: null });
  let first = true;
  const on = n => fn => { (handlers[n] = handlers[n] || []).push(fn); };
  const wx = {
    createCanvas() {
      const c = document.createElement('canvas');
      if (first) { first = false; c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh'; document.body.appendChild(c); }
      // 微信画布没有这些浏览器属性
      for (const k of ['clientWidth', 'clientHeight', 'setPointerCapture', 'getBoundingClientRect', 'addEventListener', 'style'])
        Object.defineProperty(c, k, { value: undefined, writable: true });
      return c;
    },
    getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight, pixelRatio: 3, safeArea: { left: 0, right: innerWidth, top: 47, bottom: innerHeight - 34 } }),
    getMenuButtonBoundingClientRect: () => ({ left: innerWidth - 94, right: innerWidth - 7, top: 51, bottom: 83, width: 87, height: 32 }),
    createWebAudioContext: () => { log.audio++; return new AudioContext(); },
    getStorageSync: k => localStorage.getItem(k) || '',
    setStorageSync: (k, v) => localStorage.setItem(k, v),
    vibrateShort: () => { log.vibrate++; },
    showShareMenu() {}, onShareAppMessage(fn) { log.share = fn(); },
  };
  for (const n of ['onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel', 'onHide', 'onShow', 'onAudioInterruptionEnd', 'onWindowResize']) wx[n] = on(n);
  window.__fire = (n, e) => (handlers[n] || []).forEach(f => f(e));
  const hidden = ['window', 'document', 'self', 'globalThis', 'navigator', 'localStorage', 'Image', 'AudioContext', 'webkitAudioContext', 'performance', 'location', 'PointerEvent'];
  const cache = {}, raf = requestAnimationFrame.bind(window);
  function load(id) {
    if (cache[id]) return cache[id].exports;
    if (!files[id]) throw new Error('找不到模块 ' + id);
    const m = (cache[id] = { exports: {} });
    new Function('wx', 'module', 'exports', 'require', 'requestAnimationFrame', ...hidden, files[id])(wx, m, m.exports, load, cb => raf(() => cb()));
    return m.exports;
  }
  // 取出 Game 供测试读状态
  const gen = load('./js/gen-game.js');
  cache['./js/gen-game.js'].exports = (w, d) => { gen(w, d); window.__game = w.Game; };
  load('./game.js');
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (/error|warning/.test(m.type())) errors.push(m.text()); });
  await page.route('http://game.test/', r => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }));
  await page.goto('http://game.test/');
  await page.evaluate(boot, files);
  const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png') }); };
  const touch = (n, x, y) => page.evaluate(([n, x, y]) => {
    const t = { identifier: 0, clientX: x, clientY: y };
    __fire(n, { touches: n === 'onTouchEnd' ? [] : [t], changedTouches: [t] });
  }, [n, x, y]);
  const tapBtn = async id => {
    const p = await page.evaluate(id => { __game._debug.render(); const b = __game._debug.state.btns.find(b => b.id === id); return b && [b.x + b.w / 2, b.y + b.h / 2]; }, id);
    assert(p, '找不到按钮 ' + id);
    await touch('onTouchStart', ...p); await touch('onTouchEnd', ...p); await page.waitForTimeout(150);
  };

  await page.waitForTimeout(500); await shot('1-title');
  const top = await page.evaluate(() => Math.min(...__game._debug.state.btns.map(b => b.y)));
  assert(top >= 83, '按钮和右上角胶囊重叠：' + top);
  await tapBtn('start'); await shot('2-map');

  const N = 5;
  for (let lv = 1; lv <= N; lv++) {
    if (lv === 1) await tapBtn('lv0'); else await tapBtn('next');
    await page.waitForFunction(n => __game._debug.state.screen === 'play' && __game._debug.state.levelIndex === n, lv - 1, { timeout: 15000 });
    await page.waitForTimeout(300);
    if (lv === 1) { // 用真实触摸事件刷一笔，确认触摸接通
      const before = await page.evaluate(() => JSON.stringify(__game._debug.progress()));
      await touch('onTouchStart', 120, 400);
      for (let i = 0; i < 40; i++) await touch('onTouchMove', 120 + (i % 10) * 15, 400 + i * 4);
      await touch('onTouchEnd', 255, 556); await page.waitForTimeout(200);
      assert.notStrictEqual(await page.evaluate(() => JSON.stringify(__game._debug.progress())), before, '触摸没有刷掉泥巴');
    }
    await shot('3-level' + lv);
    await page.evaluate(solve);
    await page.waitForFunction(() => __game._debug.state.screen === 'complete', null, { timeout: 8000 }).catch(async () => {
      await shot('fail'); throw new Error('第 ' + lv + ' 关没过：' + await page.evaluate(() => JSON.stringify(__game._debug.progress())));
    });
    await page.waitForTimeout(1800); await shot('4-done' + lv);
  }
  const r = await page.evaluate(() => ({ log: __log, errs: __game._debug.errors, save: JSON.parse(localStorage.getItem('donkeyHoof.save.v1')) }));
  await page.evaluate(() => { __fire('onHide'); __fire('onShow'); });
  assert.deepStrictEqual(r.errs, {}); assert.deepStrictEqual(errors, []);
  assert(r.log.audio === 1, '声音没有启动'); assert(r.log.vibrate > 0, '没有震动');
  assert(r.save.unlocked > N, '进度没有保存');
  console.log('通过：第 1–' + N + ' 关、触摸、声音、震动、存档，无报错');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

// 用游戏自带的调试接口把一关修完
function solve() {
  const D = __game._debug, S = D.state, G = 64, CELL = 8;
  const jobs = [['dirt', 'brush'], ['stones', 'pick'], ['overgrowth', 'nippers'], ['roughEdge', 'rasp'], ['deadSole', 'knife'], ['rot', 'knife']];
  for (const [name, tool] of jobs) {
    if (name === 'stones') {
      for (const s of S.stones) if (!s.out) D.simulateTipStroke([{ x: s.x, y: s.y }, { x: s.x + 30, y: s.y }, { x: s.x + 80, y: s.y }], tool, { hold: 5 });
      continue;
    }
    const ly = S.layers[name];
    for (let pass = 0; pass < 12 && ly && ly.present && !ly.done; pass++)
      for (let i = 0; i < G * G && !ly.done; i++) {
        if (!ly.contrib[i]) continue;
        const x = (i % G + 0.5) * CELL, y = ((i / G | 0) + 0.5) * CELL;
        D.simulateTipStroke([{ x: x - 4, y }, { x: x + 4, y }, { x: x - 4, y }], tool);
      }
  }
}
