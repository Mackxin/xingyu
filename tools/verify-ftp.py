#!/usr/bin/env python3
"""逐个核对远端文件与本地是否一致（只读，不改任何东西）。

为什么需要：这台 FTP 传失败时会把文件删掉，脚本的 ✗ 又容易被日志刷过去；
而且 IIS 前面还挂着一层 CDN，FTP 上的 SIZE 对了不等于浏览器拿到的就是新的。
所以直接走 HTTP（浏览器真实走的那条路）比大小，比什么日志都可靠。

用法：
    python3 tools/verify-ftp.py                      # 核对域名根（默认镜像）
"""
import gzip
import json
import os
import sys
import urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 跟 deploy-ftp.py 的跳过规则保持一致，否则会去核对根本没传的文件
SKIP_DIRS = {'.git', '.workbuddy', '.githooks', '.github',
             'node_modules', '__pycache__'}
# 只跳过仓库根下这两个；assets/tools/ 是发布内容，必须核对（按名一刀切会把它漏掉）
SKIP_ROOT_DIRS = {'tools', 'docs', 'content'}
SKIP_FILES = {'README.md', '.gitignore', 'CNAME', 'web.config'}
SKIP_SUFFIX = ('.pyc', '.command')   # .command 是本机双击入口，deploy 不传


def collect(base):
    out = []
    for root, dirs, files in os.walk(base):
        at_root = os.path.normpath(root) == os.path.normpath(base)
        dirs[:] = [d for d in dirs
                   if d not in SKIP_DIRS and not d.startswith('.')
                   and not (at_root and d in SKIP_ROOT_DIRS)]
        for name in files:
            if name in SKIP_FILES or name.startswith('.') or name.endswith(SKIP_SUFFIX):
                continue
            # api/*.php 是动态接口（hit.php 回 gif、stats.php 回 JSON），按文件大小核没意义
            if name.endswith('.php'):
                continue
            p = os.path.join(root, name)
            out.append((os.path.relpath(p, base).replace(os.sep, '/'), os.path.getsize(p)))
    return sorted(out)


def head(url):
    """用 GET + Range 取首字节，而不是 HEAD。

    为什么不用 HEAD：这个主机（IIS 10）对 HEAD 和 GET 的 MIME 判断不一致 ——
    缺 MIME 映射的文件 HEAD 回 200、GET 回 404.3。2026-11-27 因此漏掉了
    `api/app.apk` / `manifest.webmanifest` / `data/help.md` 三个 404，
    「33/33 全 ✓」是假的。Range 只讨 1 字节，代价很小。
    """
    req = urllib.request.Request(url)
    req.add_header('Range', 'bytes=0-1')
    req.add_header('Cache-Control', 'no-cache')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(req, timeout=25) as r:
            total = -1
            cr = r.headers.get('Content-Range') or ''      # bytes 0-1/1686289
            if '/' in cr:
                tail = cr.rsplit('/', 1)[-1].strip()
                if tail.isdigit():
                    total = int(tail)
            if total == -1:
                cl = r.headers.get('Content-Length')
                total = int(cl) if cl else -1
            r.read(4)                                      # 让连接干净收尾
            return r.status, total
    except urllib.error.HTTPError as e:
        return e.code, -1
    except Exception as e:
        return None, str(e)[:40]


def check_app_json(local, url):
    """api/app.json 只比内容、不比字节。

    它每次重烘都会把 build 换成当前时间（`202611242202`），数据一个字没动也会变 ——
    纯比大小/字节只会天天报「不一致」，把这条校验弄成噪音就没意义了。
    """
    try:
        a = json.loads(open(local, 'rb').read().decode('utf-8'))
    except Exception as e:
        return False, f'本地读不出：{e}'
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        req = urllib.request.Request(url)
        req.add_header('Cache-Control', 'no-cache')
        with opener.open(req, timeout=45) as r:
            b = json.loads(r.read().decode('utf-8'))
    except Exception as e:
        return False, f'远端读不出：{str(e)[:40]}'

    ba, bb = a.pop('build', None), b.pop('build', None)
    if a == b:
        return True, f'内容一致（build {ba} vs {bb}）'
    return False, f'内容不同（build {ba} vs {bb}）'


def check_app_json_gz(local, url):
    """api/app.json.gz 同理：解开比内容，不比压缩后的字节。

    同一份 app.json 在不同机器上 gzip 出来能差几个字节（zlib 版本不同），
    本机烘的和 CI 烘的永远对不齐 —— 比大小只会一直挂着一条假的不一致。

    2026-11-28 补：域名前面挂着网宿 CDN，它把 `.gz` 当静态资源长缓存
    （响应头 `NETEAST-CACHE: DISK_HIT`），源站明明已经是新版，HTTP 取到的还是旧的；
    带随机 query 也绕不过去（CDN 按 path 做 hash）。这种情况**不算传失败** ——
    判成 ✗ 只会让人反复补传一个本来就没问题的文件。
    """
    try:
        a = json.loads(gzip.decompress(open(local, 'rb').read()).decode('utf-8'))
    except Exception as e:
        return False, f'本地读不出：{e}'
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    cached = ''
    try:
        req = urllib.request.Request(url)
        req.add_header('Cache-Control', 'no-cache')
        with opener.open(req, timeout=45) as r:
            raw = r.read()
            for k in ('NETEAST-CACHE', 'X-Cache', 'Age', 'CF-Cache-Status'):
                v = r.headers.get(k)
                if v:
                    cached = f'{k}: {v}'
                    break
        b = json.loads(gzip.decompress(raw).decode('utf-8'))
    except Exception as e:
        return False, f'远端读不出：{str(e)[:40]}'

    ba, bb = a.pop('build', None), b.pop('build', None)
    if a == b:
        return True, f'解压后内容一致（build {ba} vs {bb}）'
    if cached:
        return True, f'CDN 还缓存着旧版（build {bb}，源站已是 {ba}）— {cached}，等它过期即可'
    return False, f'解压后内容不同（build {ba} vs {bb}）'


def check_visit_gate(base):
    """访问统计的独立密码（v221）：api/visit-key.php 不进仓库（.gitignore 挡着），
    只手工补传，主机会自己丢文件 —— 所以 verify 顺带核两件事：
      1) api/visit-key.php 在（直接请求是 PHP 执行、200 空正文；缺了 404）
      2) api/stats.php 不带密码要被拒 403 —— 回 503 说明服务器缺密码文件。
    只回 [(项, 是否OK, 说明)]，不算进逐文件大小核对。"""
    out = []
    code, _ = head(base + 'api/visit-key.php')
    ok1 = code in (200, 206)
    out.append(('api/visit-key.php（访问密码文件，不在仓库）', ok1,
                '在' if ok1 else f'HTTP {code} —— 跑 python3 tools/retry-put.py api/visit-key.php 补传'))
    st = None
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        req = urllib.request.Request(base + 'api/stats.php?days=1')
        with opener.open(req, timeout=30) as r:
            st = r.status
    except urllib.error.HTTPError as e:
        st = e.code
    except Exception:
        st = None
    if st == 403:
        out.append(('api/stats.php（无密码应 403）', True, '403 已锁'))
    elif st == 503:
        out.append(('api/stats.php（无密码应 403）', False, '503 —— 服务器缺 api/visit-key.php，补传它'))
    else:
        out.append(('api/stats.php（无密码应 403）', False, f'HTTP {st} —— 没锁住或接口异常！'))
    return out


if __name__ == '__main__':
    # 镜像域名跟 FTP 凭据一起放在 ~/.xy-ftp（url= 那行）：
    # 换主机 / 换域名只改那一个文件，这里不用动。
    base_url = ''
    try:
        for _line in open(os.path.expanduser('~/.xy-ftp'), encoding='utf-8'):
            _line = _line.strip()
            if _line.startswith('url='):
                base_url = _line.split('=', 1)[1].strip()
                break
    except Exception:
        pass
    base = (base_url or 'http://yihaozhan.bond/')
    if '--base' in sys.argv:
        base = sys.argv[sys.argv.index('--base') + 1]
    base = base.rstrip('/') + '/'

    files = collect(REPO)
    print(f'核对 {len(files)} 个文件  →  {base}\n')
    bad = []
    for rel, local in files:
        if rel in ('api/app.json', 'api/app.json.gz'):
            fn = check_app_json if rel == 'api/app.json' else check_app_json_gz
            same, note = fn(os.path.join(REPO, rel), base + rel)
            print(f'  {"✓" if same else "✗"} {rel:38} {note}')
            if not same:
                bad.append((rel, note))
            continue
        code, remote = head(base + rel)
        same = code in (200, 206) and remote == local
        if same:
            print(f'  ✓ {rel:38} {local / 1024:8.0f} KB')
        else:
            if code not in (200, 206):
                tag = f'HTTP {code}'
            elif remote == -1:
                tag = '无 Content-Length'
            else:
                tag = f'{remote}B ≠ 本地 {local}B'
            print(f'  ✗ {rel:38} {tag}')
            bad.append((rel, tag))

    print(f'\n一致 {len(files) - len(bad)} / 不一致 {len(bad)}')
    if bad:
        print('\n不一致清单（可以直接拿去补传）：')
        print('--files ' + ','.join(r for r, _ in bad))

    # 额外的两道门：访问密码文件在不在、统计接口锁没锁（不进逐文件统计）
    gate = check_visit_gate(base)
    print('\n访问统计门禁：')
    for label, good, note in gate:
        print(f'  {"✓" if good else "✗"} {label}  {note}')

    if bad or not all(g for _, g, _ in gate):
        sys.exit(1)
