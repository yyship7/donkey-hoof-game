// 把微信小游戏接口包装成 src/*.js 用到的那一小部分浏览器接口。
// 返回的 window / document 只传给游戏模块，不改动微信的全局对象。
'use strict';

function createEnv(wx) {
  var canvas = wx.createCanvas(); // 第一次创建的是上屏画布，必须最先执行
  var docListeners = {}, winListeners = {}, canvasListeners = {};

  function adder(map) {
    return function (type, fn) { (map[type] = map[type] || []).push(fn); };
  }
  function emit(map, type, e) {
    (map[type] || []).forEach(function (fn) { fn(e); });
  }

  function windowInfo() { return wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); }
  // 右上角的胶囊按钮由微信绘制，游戏界面要整体避到它下面
  function insets() {
    var info = windowInfo(), sa = info.safeArea, menu = null;
    try { menu = wx.getMenuButtonBoundingClientRect(); } catch (e) {}
    return {
      paddingTop: Math.max(sa ? sa.top : 0, menu && menu.bottom ? menu.bottom : 0),
      paddingRight: sa ? Math.max(0, info.windowWidth - sa.right) : 0,
      paddingBottom: sa ? Math.max(0, info.windowHeight - sa.bottom) : 0,
      paddingLeft: sa ? Math.max(0, sa.left) : 0
    };
  }

  var AudioCtx = wx.createWebAudioContext && function () { return wx.createWebAudioContext(); };
  var safeEl = {};
  var document = {
    hidden: false,
    createElement: function (tag) {
      if (tag !== 'canvas') throw new Error('小游戏里不能创建 <' + tag + '>');
      return wx.createCanvas();
    },
    getElementById: function (id) { return id === 'safe' ? safeEl : null; },
    querySelector: function () { return canvas; },
    addEventListener: adder(docListeners)
  };
  var window = {
    document: document,
    AudioContext: AudioCtx,
    getComputedStyle: insets,
    addEventListener: adder(winListeners),
    // 各平台回调参数不一致，统一用毫秒时间
    requestAnimationFrame: function (cb) { return requestAnimationFrame(function () { cb(Date.now()); }); },
    localStorage: {
      getItem: function (k) { return wx.getStorageSync(k) || null; },
      setItem: function (k, v) { wx.setStorageSync(k, v); }
    },
    navigator: {
      vibrate: function (ms) { wx.vibrateShort({ type: ms > 25 ? 'medium' : 'light', fail: function () {} }); }
    }
  };
  function syncSize() {
    var info = windowInfo();
    window.innerWidth = info.windowWidth;
    window.innerHeight = info.windowHeight;
    window.devicePixelRatio = info.pixelRatio;
  }
  syncSize();

  canvas.addEventListener = adder(canvasListeners);
  canvas.getBoundingClientRect = function () { return { left: 0, top: 0 }; };

  function bindTouch(wxName, type) {
    wx[wxName](function (e) {
      var ev = { type: type, touches: e.touches, changedTouches: e.changedTouches, cancelable: false, preventDefault: function () {} };
      emit(canvasListeners, type, ev);
      emit(docListeners, type, ev);
    });
  }
  bindTouch('onTouchStart', 'touchstart');
  bindTouch('onTouchMove', 'touchmove');
  bindTouch('onTouchEnd', 'touchend');
  bindTouch('onTouchCancel', 'touchcancel');

  function setHidden(h) { document.hidden = h; emit(docListeners, 'visibilitychange', { type: 'visibilitychange' }); }
  wx.onHide(function () { setHidden(true); });
  wx.onShow(function () { setHidden(false); });
  // 来电、闹钟结束后恢复声音
  if (wx.onAudioInterruptionEnd) wx.onAudioInterruptionEnd(function () { setHidden(false); });
  if (wx.onWindowResize) wx.onWindowResize(function () { syncSize(); emit(winListeners, 'resize', { type: 'resize' }); });

  return { window: window, document: document, canvas: canvas };
}

module.exports = createEnv;
