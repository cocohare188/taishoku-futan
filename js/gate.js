// 記事の購入者向けの合言葉。
// - ENABLED を true にすると鍵がかかる。note の有料部分に合言葉を書いてから true にすること。
// - ENABLED が false でも、URLの末尾に #aikotoba-test を付けると入力画面を試せる。
// - 合言葉そのものはここに書かない（このリポジトリは公開）。HASH は合言葉から作った照合用の値。
// - 画面を隠すだけの簡易的な鍵。ソースを読める人には外せる。
// - 退職アプリ2つ（taishoku-futan / taishoku-kyufu）で同じ内容にそろえる。
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Gate = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const ENABLED = false;
  const SALT = 'taishoku-note-2026';
  const HASH = '30bb13f3662931c3e88e26dbbdcfcc4f27ee127f93e7281441cebfd0cb5ef320';
  const ITERATIONS = 200000;
  const STORE_KEY = 'taishoku-aikotoba';
  const TEST_HASH = '#aikotoba-test';
  const NOTE_URL = 'https://note.com/joyous_swan6/n/nfdc0e429a059';
  // 全角・大文字・空白・ハイフンの違いは無視する。
  const normalize = text => String(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  async function digest(text) {
    const encoder = new TextEncoder(), subtle = root.crypto.subtle;
    const key = await subtle.importKey('raw', encoder.encode(normalize(text)), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(SALT), iterations: ITERATIONS }, key, 256);
    return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
  }
  const check = async text => normalize(text) !== '' && await digest(text) === HASH;
  function remembered() { try { return root.localStorage.getItem(STORE_KEY) === HASH; } catch (_) { return false; } }
  function remember() { try { root.localStorage.setItem(STORE_KEY, HASH); } catch (_) { /* 保存できない設定なら、次回も入力してもらう */ } }
  function open(box, start) {
    const testing = root.location.hash === TEST_HASH;
    if (!testing && (!ENABLED || remembered())) { start(); return; }
    const el = (tag, text, cls) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node; };
    const form = el('form', null, 'panel gate'); form.noValidate = true; form.autocomplete = 'off';
    const label = el('label', '合言葉'); label.htmlFor = 'aikotoba';
    const input = el('input', null, 'pf'); input.id = 'aikotoba'; input.type = 'text'; input.maxLength = 60; input.autocapitalize = 'none'; input.spellcheck = false; input.setAttribute('aria-describedby', 'aikotoba-error');
    const error = el('p', '', 'error dn'); error.id = 'aikotoba-error'; error.setAttribute('role', 'alert');
    const submit = el('button', '開く', 'primary'); submit.type = 'submit';
    const link = el('a', '記事を開く（note） ↗'); link.href = NOTE_URL; link.target = '_blank'; link.rel = 'noopener';
    const linkBox = el('p'); linkBox.append(link);
    form.append(el('h2', '🔑 合言葉を入れてください'),
      el('p', 'ここは、noteの記事「退職後のリスクを最小限に抑える退職方法」を購入した方のページです。合言葉は、記事の有料部分に書いてあります。'),
      label, input, error, submit,
      el('p', '一度開くと、同じブラウザでは次から入力はいりません。この端末に残すのは「合言葉を確認した」という印だけです。', 'hint'), linkBox);
    form.addEventListener('submit', async event => {
      event.preventDefault(); error.textContent = '';
      if (!normalize(input.value)) { error.textContent = '合言葉を入れてください。'; input.focus(); return; }
      submit.disabled = true;
      try {
        if (await check(input.value)) { remember(); start(); return; }
        error.textContent = '合言葉がちがうようです。記事の有料部分をもう一度確認してください。'; input.focus();
      } catch (_) { error.textContent = 'このブラウザでは合言葉を確認できませんでした。ChromeやSafariの新しい版で開いてください。'; }
      finally { submit.disabled = false; }
    });
    box.replaceChildren(form);
  }
  return { open, check, normalize, ENABLED };
});
