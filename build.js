#!/usr/bin/env node
// Inlines src/audio.js, src/art.js, src/game.js into public/index.html (the folder Cloudflare Pages serves).
// Missing module files fall back to src/stubs.js (which only defines globals that are still missing).
'use strict';
var fs = require('fs');
var path = require('path');
var root = __dirname;
var src = path.join(root, 'src');
var dist = path.join(root, 'public');

function read(name) {
  var p = path.join(src, name);
  try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; }
}
function esc(js) { return js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'); }

var parts = [];
var missing = [];
['audio.js', 'art.js'].forEach(function (f) {
  var s = read(f);
  if (s == null) missing.push(f); else parts.push('/* ---- ' + f + ' ---- */\n' + s);
});
if (missing.length) {
  var stubs = read('stubs.js');
  if (stubs == null) throw new Error('missing ' + missing.join(', ') + ' and no stubs.js');
  parts.push('/* ---- stubs.js (fallback for ' + missing.join(', ') + ') ---- */\n' + stubs);
}
var game = read('game.js');
if (game == null) throw new Error('src/game.js missing');
parts.push('/* ---- game.js ---- */\n' + game);

var html = '<!DOCTYPE html>\n' +
'<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
'<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover">\n' +
'<meta name="apple-mobile-web-app-capable" content="yes">\n' +
'<meta name="mobile-web-app-capable" content="yes">\n' +
'<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n' +
'<meta name="apple-mobile-web-app-title" content="修驴蹄">\n' +
'<meta name="theme-color" content="#3b2a1e">\n' +
'<meta name="format-detection" content="telephone=no">\n' +
'<title>修驴蹄</title>\n<meta name="description" content="修驴蹄是一个手机触屏解压小游戏：用刷子、蹄钩、蹄钳、修蹄刀和锉刀，把一只只驴子又脏又长的蹄子清理干净、修剪平整。画面是农舍里程序化绘制的驴蹄特写，有泥巴、死蹄底、碎石和卷曲的蹄片。类似修蹄短视频的治愈、解压类休闲游戏，有12关和无尽模式。">\n<style>\n' +
'html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#3b2a1e;' +
'overscroll-behavior:none;touch-action:none;-webkit-user-select:none;user-select:none;' +
'-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;}\n' +
'body{position:fixed;inset:0;}\n' +
'#c{position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;display:block;touch-action:none;outline:none;}\n' +
'#safe{position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);' +
'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);}\n' +
'</style>\n</head>\n<body>\n<canvas id="c"></canvas>\n<div id="safe"></div>\n<script>\n' +
esc(parts.join('\n;\n')) +
'\n;\n(function(){function go(){window.Game.start(document.getElementById("c"));}' +
'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();})();\n' +
'</script>\n</body>\n</html>\n';

if (!fs.existsSync(dist)) fs.mkdirSync(dist);
fs.writeFileSync(path.join(dist, 'index.html'), html);
console.log('built public/index.html (' + Math.round(html.length / 1024) + ' KB)' + (missing.length ? ' with stubs for ' + missing.join(', ') : ''));
