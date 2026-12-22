// 退職ゲームで登録した内容を、URLの # 以降から受け取る（# 以降はサーバーに送られない）。
// 受け取ったらすぐURLから消す。3つの計算アプリで同じ内容にそろえる。
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.Handoff = { ...api, data: api.parse(root.location.hash) };
    if (/^#g=1(&|$)/.test(root.location.hash)) { try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (_) { /* 消せなくても計算には影響しない */ } }
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function parse(hash) {
    const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    if (q.get('g') !== '1') return null;
    const int = (key, min, max) => { const raw = q.get(key) || ''; const n = /^\d{1,10}$/.test(raw) ? Number(raw) : NaN; return n >= min && n <= max ? n : null; };
    const date = key => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q.get(key) || ''); if (!m) return null;
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      return d.toISOString().slice(0, 10) === m[0] ? { iso: m[0], year: +m[1], month: +m[2] } : null;
    };
    const retire = date('d'); if (!retire) return null;
    const hello = date('h');
    return {
      retireDate: retire.iso, retireYear: retire.year, retireMonth: retire.month,
      age: int('a', 18, 75), years: int('y', 0, 60), pay: int('p', 1, 10000000), bonus: int('b', 0, 1000000000),
      civil: q.get('c') === '1', helloWorkDate: hello && hello.iso
    };
  }
  return { parse };
});
