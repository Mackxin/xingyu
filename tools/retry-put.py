#!/usr/bin/env python3
"""只补传指定的几个文件：每个文件多轮重试，普通 STOR 不行就 .txt + 改名。"""
import ftplib, os, sys, time

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONF = os.path.expanduser('~/.xy-ftp')


def load_conf():
    raw = open(CONF, encoding='utf-8').read().strip()
    if raw.startswith('{'):
        import json
        return json.loads(raw)
    conf = {}
    for line in raw.splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        k, _, v = line.partition('=')
        conf[k.strip()] = v.strip()
    conf.setdefault('root', '/wwwroot')
    return conf


def connect(conf, timeout=60):
    f = ftplib.FTP()
    f.encoding = 'gbk'
    f.connect(conf['host'], int(conf.get('port', 21)), timeout=timeout)
    f.login(conf['user'], conf['pass'])
    f.set_pasv(True)
    return f


def put_once(conf, local, rdir, name, rename_trick):
    f = connect(conf)
    try:
        cur = ''
        for part in [p for p in rdir.split('/') if p]:
            cur += '/' + part
            try:
                f.mkd(cur)
            except ftplib.error_perm:
                pass
        target = name + '.txt' if rename_trick else name
        with open(local, 'rb') as fh:
            f.storbinary(f'STOR {rdir}/{target}', fh, blocksize=8192)
        if rename_trick:
            try:
                f.delete(f'{rdir}/{name}')
            except Exception:
                pass
            f.rename(f'{rdir}/{target}', f'{rdir}/{name}')
    finally:
        try:
            f.quit()
        except Exception:
            try:
                f.close()
            except Exception:
                pass


def main():
    conf = load_conf()
    root = conf['root'].rstrip('/')
    files = sys.argv[1:]
    if not files:
        sys.exit('用法: retry-put.py 文件 [文件…]（相对仓库根）')
    bad = []
    for rel in files:
        local = os.path.join(REPO, rel)
        rdir = root + '/' + os.path.dirname(rel).replace(os.sep, '/')
        name = os.path.basename(rel)
        ok = False
        for attempt in range(1, 13):
            trick = attempt % 2 == 0
            try:
                put_once(conf, local, rdir, name, trick)
                ok = True
                print(f'✓ {rel}  （第 {attempt} 次，{"改名" if trick else "直传"}）')
                break
            except Exception as e:
                print(f'  … {rel} 第 {attempt} 次失败：{e}')
                time.sleep(min(20, 3 * attempt))
        if not ok:
            bad.append(rel)
    print('失败：' + (', '.join(bad) if bad else '无'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
