#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""设置「访问统计」的独立密码（v221）。

为什么单独一个文件：GitHub 仓库是公开的，后台口令 xingyu 也是公开的，
所以访问统计的密码哈希不能写在 api/stats.php 里（会被 GitHub 上所有人看到）。
这里生成 api/visit-key.php —— 它被 .gitignore 挡着，只手工传服务器。

用法：
    python3 tools/set-visit-key.py '你的新密码'
    python3 tools/set-visit-key.py            # 不带参数：随机生成 12 位强密码

跑完做两件事（脚本会打印）：
    1) python3 tools/retry-put.py api/visit-key.php      # 把这个文件补传到主机
    2) 打开后台 #/admin → 「📈 访问」→ 填这把密码（存本机 localStorage，不上传）

以后改密码：重跑本脚本 → 再补传 api/visit-key.php，就生效（旧密码立刻作废）。
"""
import os
import secrets
import string
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'api', 'visit-key.php')
BACKUP_DIR = os.path.join(REPO, '.workbuddy', 'secrets')
ALPHABET = string.ascii_letters + string.digits


def php_safe(s):
    """写进 PHP 单引号字符串：只转义反斜杠和单引号，别的一律原样。"""
    return s.replace('\\', '\\\\').replace("'", "\\'")


def main():
    if len(sys.argv) > 1:
        pw = ''.join(sys.argv[1:]).strip()
        if len(pw) < 6:
            sys.exit('密码太短：至少 6 位（建议 8 位以上，别用 xingyu）')
    else:
        pw = ''.join(secrets.choice(ALPHABET) for _ in range(12))

    salt = secrets.token_hex(16)          # 32 位十六进制随机盐
    # sha256(salt + 密码)：跟 api/stats.php 里 v_key_ok() 的算法必须一致
    import hashlib
    h = hashlib.sha256((salt + pw).encode('utf-8')).hexdigest()

    php = (
        "<?php\n"
        "/* 访问统计密码（v221）—— 不进仓库！只放服务器。\n"
        "   改密码：本机跑 python3 tools/set-visit-key.py 新密码，再补传本文件。 */\n"
        f"define('V_KEY_SALT', '{php_safe(salt)}');\n"
        f"define('V_KEY_HASH', '{h}');\n"
    )
    with open(OUT, 'w', encoding='utf-8') as fh:
        fh.write(php)
    os.makedirs(BACKUP_DIR, exist_ok=True)
    with open(os.path.join(BACKUP_DIR, 'visit-key.php'), 'w', encoding='utf-8') as fh:
        fh.write(php)
    with open(os.path.join(BACKUP_DIR, 'visit-key.txt'), 'w', encoding='utf-8') as fh:
        fh.write(f'访问统计密码：{pw}\n（只记在本机 .workbuddy/secrets/，不进 git）\n')

    print(f'✓ 已写 api/visit-key.php（哈希文件，不含明文密码）')
    if len(sys.argv) == 1:
        print(f'  随机生成的访问密码：{pw}')
        print('  记到密码管理器里；本机 .workbuddy/secrets/visit-key.txt 也留了一份。')
    print('下一步：')
    print('  1) python3 tools/retry-put.py api/visit-key.php   # 传到主机')
    print('  2) 线上 后台 → 📈 访问 → 填这个密码')


if __name__ == '__main__':
    main()
