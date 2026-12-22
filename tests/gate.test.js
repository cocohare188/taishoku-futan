'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { check, normalize } = require('../js/gate.js');
test('全角・大文字・空白・ハイフンの違いは無視する', () => {
  for (const text of ['ａｂｃ－１２３', ' ABC-123 ', 'abc123', 'abc ー123'.replace('ー', '―')]) assert.equal(normalize(text), 'abc123');
});
test('空欄やちがう合言葉では開かない', async () => {
  for (const text of ['', '   ', '---', 'taishoku']) assert.equal(await check(text), false);
});
