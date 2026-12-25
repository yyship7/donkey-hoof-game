# 修驴蹄 小游戏

手机竖屏触屏游戏，单个 HTML 文件，美术全部程序化绘制，音效全部用 Web Audio 合成，不联网。

## 玩法
用五种工具把驴蹄修干净：
- 刷子：刷掉泥巴
- 蹄钩：按住石子往外拖，拔出来；也能抠烂蹄叉
- 蹄钳：沿虚线外侧剪掉过长的蹄壁，剪下的蹄块会掉落
- 修蹄刀：刮掉灰白的死蹄底和发黑的烂蹄叉，刮下的蹄片会卷起来
- 锉刀：锉平剪完后的毛刺
在已经干净的地方乱用工具，驴子会疼、会缩蹄。12 关逐步加难度，另有无尽模式。完成后按用时和失误给 1 到 3 颗星，可左右拖动对比修前修后。

## 文件
- src/audio.js 音效（window.Sfx）
- src/art.js 美术生成（window.HoofArt）
- src/game.js 玩法、界面、关卡（window.Game）
- public/index.html：合并好的游戏，直接就能打开，也是网站首页
- build.js：改了 src 里的文件后运行 `node build.js`，重新生成 public/index.html
- SPEC.md：三个模块的接口约定

## 网站
游戏发布在 GitHub Pages：https://yyship7.github.io/donkey-hoof-game/
推送到 main 后，.github/workflows/pages.yml 会自动把 public 文件夹发布出去。

## 微信小游戏版
wechat/ 文件夹就是小游戏项目，可以直接用微信开发者工具导入，导入时填自己的 AppID。
- 改了 src 后运行 `node build-wechat.js`，重新生成 wechat/js/gen-*.js
- wechat/js/adapter.js 负责把微信的触摸、声音、存档、震动接口接到游戏上
- `node test/wechat.js` 在模拟的微信环境里自动跑第 1 到 5 关（需要 playwright）
