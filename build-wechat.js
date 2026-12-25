#!/usr/bin/env node
// 从 src/ 生成微信小游戏用的模块：wechat/js/gen-*.js
// 小游戏没有全局的 window 和 document，所以把每个文件包成函数，由 wechat/js/adapter.js 传入。
'use strict';
var fs = require('fs');
var path = require('path');

['audio', 'art', 'game'].forEach(function (name) {
  var src = fs.readFileSync(path.join(__dirname, 'src', name + '.js'), 'utf8');
  var out = '// 由 build-wechat.js 从 src/' + name + '.js 生成，不要直接改\n' +
    'module.exports = function (window, document) {\n' + src + '\n};\n';
  fs.writeFileSync(path.join(__dirname, 'wechat', 'js', 'gen-' + name + '.js'), out);
});
console.log('built wechat/js/gen-*.js');
