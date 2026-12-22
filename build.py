#!/usr/bin/env python3
"""公開用に、index.html・styles.css・制度データ・JSを1つのHTMLにまとめる。
使い方: python3 build.py  → dist/index.html
制度データ（data/rules.js）を更新したら、もう一度実行して公開先を差し替える。"""
import pathlib, re
root = pathlib.Path(__file__).parent
h = (root / 'index.html').read_text(encoding='utf-8')
h = re.sub(r'<link rel="stylesheet" href="styles\.css[^"]*">',
           lambda m: '<style>\n' + (root / 'styles.css').read_text(encoding='utf-8') + '\n</style>', h)
for f in ['data/rules.js', 'js/engine.js', 'js/gate.js', 'js/handoff.js', 'js/app.js']:
    h = re.sub(r'<script src="' + re.escape(f) + r'[^"]*"></script>',
               lambda m, f=f: '<script>\n' + (root / f).read_text(encoding='utf-8') + '\n</script>', h)
assert 'src="' not in h and 'href="styles' not in h, '外部ファイル参照が残っています'
out = root / 'dist' / 'index.html'
out.parent.mkdir(exist_ok=True)
out.write_text(h, encoding='utf-8')
print(out, len(h.encode()) // 1024, 'KB')
