#!/bin/sh
# 壹号栈 · 统一烘焙入口（v239）
# ---------------------------------------------------------------------------
# 本机 .githooks/pre-commit 与 GitHub Actions 的 rebake.yml 都跑这一份。
# 以前两边各写各的步骤（hook 只烘 app.json、CI 多跑了 build-content/feed/gzip），
# 同一份改动两边烘出来的产物可能不一致，CI 就会再提交一条「自动重烘」，
# 把本地下一次 push 顶回去。现在只留这一条链，顺序固定、逐字节一致：
#   content/site.json → site-data.js（+ site-nav / site-feed）
#                    → api/app.json → feed.xml → api/app.json.gz
# 各步骤自己会判断「内容没变就不写盘」，重复跑不会多出 diff。
# ---------------------------------------------------------------------------
set -e
cd "$(dirname "$0")/.." || exit 1

node tools/build-content.js
node tools/gen-app-json.js --plain
node tools/gen-feed.js
python3 - <<'PY'
import gzip, os
raw = open('api/app.json', 'rb').read()
buf = gzip.compress(raw, compresslevel=9, mtime=0)
old = open('api/app.json.gz', 'rb').read() if os.path.exists('api/app.json.gz') else b''
if buf == old:
    print('· app.json.gz 没变')
else:
    open('api/app.json.gz', 'wb').write(buf)
    print('✓ app.json.gz 已重压（%d KB → %d KB）' % (len(raw) / 1024, len(buf) / 1024))
PY
