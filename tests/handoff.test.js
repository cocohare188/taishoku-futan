'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('../js/handoff.js');
test('ゲームの登録内容を読み取る', () => {
  assert.deepEqual(parse('#g=1&d=2027-03-31&a=47&p=350000&y=27&b=15000000&c=1&h=2027-04-20'), {
    retireDate: '2027-03-31', retireYear: 2027, retireMonth: 3, age: 47, years: 27, pay: 350000, bonus: 15000000, civil: true, helloWorkDate: '2027-04-20'
  });
});
test('ゲーム以外の # は無視する', () => {
  for (const hash of ['', '#', '#main', '#aikotoba-test', '#g=2&d=2027-03-31', '#g=1', '#g=1&d=2027-02-30', '#g=1&d=<b>']) assert.equal(parse(hash), null);
});
test('範囲外・数字以外は空欄のままにする', () => {
  const got = parse('#g=1&d=2027-03-31&a=17&p=-1&y=1e3&b=abc');
  for (const key of ['age', 'pay', 'years', 'bonus', 'helloWorkDate']) assert.equal(got[key], null);
  assert.equal(got.civil, false);
});
