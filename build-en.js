#!/usr/bin/env node
// 把 public/index.html（中文版）转成英文版 public/en/index.html，给海外平台试玩和申请用。
// 用法：先运行 node build.js，再运行 node build-en.js。只替换文字和少量排版，玩法代码不动。
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'public', 'index.html');
const OUT = path.join(__dirname, 'public', 'en', 'index.html');
const TITLE = 'Donkey Hoof Spa';

let html = fs.readFileSync(SRC, 'utf8');

// 必须恰好命中指定次数：原文改过就报错，避免悄悄漏翻
function swap(from, to, count = 1) {
  const n = html.split(from).length - 1;
  if (n !== count) throw new Error('预期命中 ' + count + ' 次，实际 ' + n + ' 次：' + from);
  html = html.split(from).join(to);
}
function swapRe(re, to) {
  if (!re.test(html)) throw new Error('没有命中：' + re);
  html = html.replace(re, to);
}

// ---------- 页面信息
swap('<html lang="zh-CN">', '<html lang="en">');
swap('content="修驴蹄"', 'content="' + TITLE + '"');
swap('<title>修驴蹄</title>', '<title>' + TITLE + '</title>');
swapRe(/<meta name="description" content="[^"]*">/, '<meta name="description" content="A relaxing hoof trimming game. Brush off the mud, pull out stones, snip the overgrown wall and shave the sole until every donkey walks away with a clean, smooth hoof. 12 donkeys plus an endless mode.">');
swapRe(/(var SAVE_KEY = '[^']+)'/, "$1_en'");   // 和中文版分开存档

// ---------- 字体和换行
swapRe(/var FONT = '[^']*';/, "var FONT = 'system-ui,-apple-system,\"Segoe UI\",Roboto,\"Helvetica Neue\",Arial,sans-serif';");
swap("return (weight || '') + ' ' + Math.round(size)", "return (weight ? weight + ' ' : '') + Math.round(size)");
swap(`    var out = [], line = '';
    for (var i = 0; i < s.length; i++) {
      var tt = line + s[i];
      if (c.measureText(tt).width > maxW && line) { out.push(line); line = s[i]; } else line = tt;
    }`, `    var out = [], line = '', words = s.split(' ');
    for (var i = 0; i < words.length; i++) {
      var tt = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(tt).width > maxW && line) { out.push(line); line = words[i]; } else line = tt;
    }`);

// 按可用宽度缩小字号：英文比中文长，不同系统的字体宽窄也不一样
swap('  function fmtTime(s) {', `  function fitSize(c, s, maxW, size, weight) { c.font = font(size, weight); var w = c.measureText(s).width; return w > maxW ? size * maxW / w : size; }
  function fmtTime(s) {`);

// ---------- 工具、部位、关卡
swap("{ brush: '刷子', pick: '蹄钩', nippers: '蹄钳', knife: '修蹄刀', rasp: '锉刀' }", "{ brush: 'Brush', pick: 'Pick', nippers: 'Nippers', knife: 'Knife', rasp: 'Rasp' }");
swap("{ dirt: '泥巴', overgrowth: '蹄壁', roughEdge: '毛刺', deadSole: '死蹄底', rot: '烂蹄叉' }", "{ dirt: 'Mud', overgrowth: 'Wall', roughEdge: 'Burrs', deadSole: 'Sole', rot: 'Rot' }");
const LEVELS = [
  ['小灰', 'Dusty', '先用刷子刷掉泥巴，再用蹄钩把石子拽出来', 'Brush off the mud, then drag the stone out with the pick'],
  ['豆豆', 'Bean', '新工具·修蹄刀：削掉发白的死蹄底，会卷出刨花', 'New tool! Shave off the chalky old sole with the knife'],
  ['奶糖', 'Toffee', '新工具·蹄钳：沿着虚线剪掉多长的蹄壁，别剪进线里', 'New tool! Snip the long wall with the nippers. Stay outside the dotted line'],
  ['黑豆', 'Pepper', '新工具·锉刀：把剪完留下的毛刺锉平滑', 'New tool! Smooth the rough edge with the rasp'],
  ['阿福', 'Lucky', '黑乎乎的是烂蹄叉：削开死蹄底后，用修蹄刀或蹄钩挖干净', 'The dark stuff is hoof rot. Shave the old sole, then dig it out with the knife'],
  ['小米', 'Biscuit', '小米跑了一整天，蹄子里塞满了石子', 'Ran around all day and came back with a hoof full of stones'],
  ['毛毛', 'Fuzzy', '毛毛在泥塘里打了滚……多刷几遍吧', 'Rolled in a mud puddle. Keep on brushing!'],
  ['夜宝', 'Midnight', '蹄壁长得好长还裂了，耐心一口一口剪', 'So long and cracked! Take it one snip at a time'],
  ['花卷', 'Pretzel', '烂蹄叉很严重，一定要挖干净', 'Lots of hoof rot in here. Dig out every last bit'],
  ['杏仁', 'Almond', '杏仁好久没修蹄了，脚尖都翘起来了', 'Skipped a few visits, and now the toe is curling up'],
  ['老驴', 'Old Gus', '老驴脾气倔，手法要稳，别弄疼它', 'Stubborn and very ticklish. Keep a steady hand'],
  ['驴大王', 'King Bray', '终极挑战：全村最邋遢的蹄子！', 'Final challenge: the messiest hoof in the whole village!']
];
for (const [zh, en, hintZh, hintEn] of LEVELS) { swap("{ name: '" + zh + "'", "{ name: '" + en + "'"); swap("hint: '" + hintZh + "'", "hint: '" + hintEn + "'"); }
swap("['团子', '大壮', '咕噜', '芝麻', '饼饼', '小黑', '栗子', '阿呆', '布丁', '土豆', '雪球', '可乐', '馒头', '旺财', '豆包', '星星']",
  "['Mochi', 'Tank', 'Gizmo', 'Sesame', 'Waffles', 'Inky', 'Chestnut', 'Noodle', 'Pudding', 'Spud', 'Snowball', 'Fizz', 'Muffin', 'Buddy', 'Dumpling', 'Twinkle']");
swap("hint: '无尽模式 · 第 ' + (n + 1) + ' 只'", "hint: 'Endless mode, donkey #' + (n + 1)");

// ---------- 提示。失误说成「怕痒」，红色闪屏改成暖黄色，和抖音版、微信版一致
swap("(S.endless ? '' : '第' + (S.levelIndex + 1) + '关 · ') + def.name + '：' + def.hint", "def.name + ': ' + def.hint");
swap("{ knife: '这里已经很干净了，别再削啦！', nippers: '别剪进虚线里面！', rasp: '这里没有毛刺了，轻点～', pick: '这里没东西可挖了' }",
  "{ knife: 'This spot is already clean', nippers: 'Stay outside the dotted line', rasp: 'No burrs left here', pick: 'Nothing to dig out here' }");
swap("'哎哟！驴驴疼了 · ' + (OUCH_HINT[S.offendTool] || '轻一点')", "'That tickles! ' + (OUCH_HINT[S.offendTool] || 'Easy now')");
swap('rgba(200,30,20,', 'rgba(255,190,90,', 2);
swap('石子要用蹄钩勾出来', 'Stones come out with the pick');
swap('勾住了！往外拽一下', 'Got it! Now drag it out');
swap('泥巴太厚了，先用刷子刷掉', 'Too much mud here. Brush it off first');
swap('沿虚线外侧剪：点一下咬一口，拖动连续剪', 'Tap for one bite, or drag along the dotted line to keep snipping');
swap('把钩尖放到石子上（或直接按住石子），再往外拽', 'Press on a stone, then drag it outward');
swap("text: '啵！'", "text: 'Pop!'");
swap("LAYER_NAMES[ly.name] + ' 完成！'", "LAYER_NAMES[ly.name] + ' done!'");
swap("d.name + '：再修一次'", "d.name + ': one more time'");

// ---------- 标题页。字号按宽度收；横屏时驴头放左边，文字和按钮放右边，免得叠在一起
swap('    var hs = Math.min(cw * 0.55, ch * 0.3);', `    var side = Lay.side, hx = cx;
    if (side) { hx = cw * 0.27; cx = cw * 0.66; }
    var hs = side ? Math.min(cw * 0.36, ch * 0.66) : Math.min(cw * 0.55, ch * 0.3);`);
swap('var hy = top + ch * 0.36 + Math.sin(t * 2.2) * 6;', 'var hy = (side ? ch * 0.55 : Math.max(top + ch * 0.36, top + ch * 0.12 + 58 + Math.min(34, cw * 0.056) + hs * 0.5)) + Math.sin(t * 2.2) * 6;');
swap("art('drawDonkeyHead', c, cx, hy, hs, {", "art('drawDonkeyHead', c, hx, hy, hs, {");
swap('var ty = top + ch * 0.12 + 20;', "var ty = side ? ch * 0.25 : top + ch * 0.12 + 20, ts = fitSize(c, '" + TITLE + "', side ? cw * 0.5 : cw - 40, 68, 'bold');");
swap("txt(c, '修驴蹄', cx, ty, Math.min(76, cw * 0.19),", "txt(c, '" + TITLE + "', cx, ty, ts,");
swap("c.font = font(Math.min(76, cw * 0.19), 'bold'); c.strokeText('修驴蹄', cx, ty);", "c.font = font(ts, 'bold'); c.strokeText('" + TITLE + "', cx, ty);");
swap("txt(c, '刷泥 · 剪蹄 · 削蹄底 · 超解压', cx, ty + Math.min(56, cw * 0.14), 16,", "txt(c, 'Brush · Snip · Shave · Relax', cx, ty + ts * 0.5 + 24, 16,");
swap('var iy = hy + hs * 0.62 + 30,', 'var iy = side ? ch * 0.53 : hy + hs * 0.62 + 30,');
swap('var by = Math.min(ch - safe.b - 120, iy + sp + 40),', 'var by = side ? Math.min(ch - 110, ch * 0.66) : Math.min(ch - safe.b - 120, iy + sp + 40),');
swap("'开始修蹄'", "'Start Trimming'");
swap('手指按住拖动，工具在手指上方工作', 'Press and drag to use each tool');

// ---------- 选关页。横屏改成 6 列 2 行并居中，竖屏不变
swap('bottom = ch - safe.b - 96, cols = 3, rows = 4;', 'bottom = ch - safe.b - 96, cols = Lay.side ? 6 : 3, rows = 12 / cols;');
swap('var gw = Math.min(cw - safe.l - safe.r - 28, 520), cwid', 'var gw = Math.min(cw - safe.l - safe.r - 28, Lay.side ? 1000 : 520), cwid');
swap('var chei = Math.min(140, (bottom - top - (rows - 1) * 10) / rows);', `var chei = Math.min(Lay.side ? 200 : 140, (bottom - top - (rows - 1) * 10) / rows);
    if (Lay.side) top += (bottom - top - rows * chei - (rows - 1) * 10) / 2;`);
swap('return { top: top, x0: x0,', 'return { cols: cols, top: top, x0: x0,');
swap('var col = i % 3, row = (i / 3) | 0,', 'var col = i % M.cols, row = (i / M.cols) | 0,');
swap("txt(c, (i + 1) + ' · ' + lv.name, x + M.cwid / 2, y + M.chei * 0.74, Math.min(15, M.cwid * 0.13),", "txt(c, (i + 1) + ' · ' + lv.name, x + M.cwid / 2, y + M.chei * 0.74, fitSize(c, (i + 1) + ' · ' + lv.name, M.cwid - 12, Math.min(15, M.cwid * 0.13), 'bold'),");
swap("txt(c, '选一头驴驴', safe.l + 72, safe.t + 34, 24,", "txt(c, 'Donkeys', safe.l + 72, safe.t + 34, fitSize(c, 'Donkeys', cw - safe.l - safe.r - 226, 24, 'bold'),");
swap('drawStar(c, cw - safe.r - 118, safe.t + 34, 11, true);', 'drawStar(c, cw - safe.r - 128, safe.t + 34, 11, true);');
swap("LEVELS.length * 3, cw - safe.r - 102, safe.t + 35, 16,", "LEVELS.length * 3, cw - safe.r - 113, safe.t + 35, 15,");

// ---------- 横屏触屏：工具画在手指上方 60px，手指到了屏幕底边就够不到蹄子最下面。越靠近底边抬得越少
swap('  function strokeStart(fx, fy, ptype) {', `  function liftAt(off, y) { return off && Lay.side ? off * clamp((ch - y) / (off * 2), 0, 1) : off; }
  function strokeStart(fx, fy, ptype) {`);
swap('var tx = fx, ty = fy - off, h = screenToHoof(tx, ty);', 'var tx = fx, ty = fy - liftAt(off, fy), h = screenToHoof(tx, ty);');
swap('var tx = p.x, ty = p.y - st.off, h = screenToHoof(tx, ty);', 'var tx = p.x, ty = p.y - liftAt(st.off, p.y), h = screenToHoof(tx, ty);');

// ---------- 其他界面
swap('🎬 解锁', '🎬 Unlock');
swap('正在牵驴过来…', 'Bringing in the donkey…');
swap("'第' + (i + 1) + '关'", "'Level ' + (i + 1)");
swap("'无尽模式' + (save.endless ? '  ·  最多 ' + save.endless + ' 只' : '')", "'Endless Mode' + (save.endless ? '  ·  Best ' + save.endless : '')");
swap('无尽模式（通过第3关解锁）', 'Beat level 3 to unlock Endless Mode');
swap('蹄子生成失败', 'Could not load this hoof');
swap("if (S.def && S.def.par) txt(c, '目标 ' + fmtTime(S.def.par), nx + 64, top + 64, 12,", "if (S.def && S.def.par && cw >= 350) txt(c, 'Goal ' + fmtTime(S.def.par), nx + 72, top + 64, 11,");
swap("name: '石子'", "name: 'Stones'");
swap("cx + 9 + (w - 9) / 2, cy + 1, 11, '#fff6e0'", "cx + 10 + (w - 9) / 2, cy + 1, fitSize(c, ch0.done ? '✓' : (ch0.label || ch0.name), w - 21, 11, 'bold'), '#fff6e0'");
swap('修好啦！', 'All done!');
swap("txt(c, (S.endless ? '无尽 · 第' + S.endlessN + '只 · ' : '第' + (S.levelIndex + 1) + '关 · ') + S.def.name + '很开心', Ly.x + 104, Ly.y + 70, 14,", "var who = (S.endless ? 'No. ' + S.endlessN : 'Level ' + (S.levelIndex + 1)) + ' · ' + S.def.name + ' is happy'; txt(c, who, Ly.x + 104, Ly.y + 70, fitSize(c, who, Ly.w - 120, 14),");
swap("'用时 ' + fmtTime(K.time) + (K.newBest ? ' 新纪录!' : '') + '  (目标 ' + fmtTime(K.par) + ')'", "'Time ' + fmtTime(K.time) + (K.newBest ? ' New best!' : '') + '  (goal ' + fmtTime(K.par) + ')'");
swap("S.flinches ? '弄疼驴驴 ' + S.flinches + ' 次' : '一次都没弄疼，手法完美！'", "S.flinches ? 'Tickled ' + S.flinches + (S.flinches > 1 ? ' times' : ' time') : 'Not a single flinch. Perfect touch!'");
swap("tag(c, '修前',", "tag(c, 'Before',");
swap("tag(c, '修后',", "tag(c, 'After',");
swap("S.endless ? '下一只' : (last ? '无尽模式' : '下一关')", "S.endless ? 'Next' : (last ? 'Endless' : 'Next')");
swap("button(c, 'map', '关卡',", "button(c, 'map', 'Levels',");
swap("button(c, 'retry', '再修一次',", "button(c, 'retry', 'Retry',");

// ---------- 注释里的游戏名也换掉，然后确认一个汉字都没剩
html = html.split('修驴蹄').join(TITLE);
const left = html.match(/.{0,40}[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef].{0,40}/);
if (left) throw new Error('还有没翻译的中文：' + left[0]);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('已生成 public/en/index.html（' + Math.round(Buffer.byteLength(html) / 1024) + ' KB）');
