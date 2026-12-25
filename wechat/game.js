// 微信小游戏入口。js/gen-*.js 由根目录的 build-wechat.js 从 src/ 生成，不要直接改。
var env = require('./js/adapter.js')(wx);

require('./js/gen-audio.js')(env.window, env.document);
require('./js/gen-art.js')(env.window, env.document);
require('./js/gen-game.js')(env.window, env.document);

wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
wx.onShareAppMessage(function () { return { title: '这头驴的蹄子，我非修干净不可' }; });

env.window.Game.start(env.canvas);
