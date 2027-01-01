#!/usr/bin/env python3
"""把热摸爽（remoshuang.com）的 RSS 镜像到站点自己的 api/remoshuang.xml。

为什么要有它（2027-01-01 实测的一串坑）：
  · 站点主机是老 PHP + 老 OpenSSL，连 https://remoshuang.com 直接 TLS 握手失败；
  · 主机直连 http://remoshuang.com/feed.xml 拿到的是 CDN 好几天前的旧缓存；
  · rss2json 免费接口按 IP 限额（429 You are converting new feeds…），时好时坏；
  · jsDelivr 的 @分支 地址按「分支 → commit」缓存很久，新提交后清缓存接口也不见效。
所以让 GitHub Actions 每 10 分钟拉一次热摸爽的 RSS，直接 FTP 传到主机 api/remoshuang.xml：
  · api/news.php?rm=all 读同目录这份本地文件（不联网，10 分钟缓存照旧）；
  · 网页 / App 的兜底也直接读 api/remoshuang.xml（同源，没有跨域问题）。

凭据：环境变量 XY_FTP_HOST / XY_FTP_USER / XY_FTP_PASS（Actions secrets），
可选 XY_FTP_PORT（默认 21）、XY_FTP_ROOT（默认 /wwwroot）；本地跑时没设环境变量就读 ~/.xy-ftp。
"""
import ftplib
import io
import json
import os
import re
import sys
import time
import urllib.request

FEED = 'https://remoshuang.com/feed.xml'
UA = 'yihaozhan-mirror/1.0 (+https://yihaozhan.bond/)'
LOCAL_CONF = os.path.expanduser('~/.xy-ftp')
RETRY = 6


def conf():
    c = {
        'host': os.environ.get('XY_FTP_HOST', ''),
        'user': os.environ.get('XY_FTP_USER', ''),
        'pass': os.environ.get('XY_FTP_PASS', ''),
        'port': os.environ.get('XY_FTP_PORT', '21'),
        'root': os.environ.get('XY_FTP_ROOT', '/wwwroot'),
    }
    if c['host'] and c['user'] and c['pass']:
        return c
    if os.path.exists(LOCAL_CONF):
        raw = open(LOCAL_CONF, encoding='utf-8').read().strip()
        if raw.startswith('{'):
            d = json.loads(raw)
            for k in ('host', 'user', 'pass', 'port', 'root'):
                if d.get(k) is not None:
                    c[k] = str(d[k])
        else:
            for line in raw.splitlines():
                k, sep, v = line.partition('=')
                if sep and k.strip() in c:
                    c[k.strip()] = v.strip()
    if not (c['host'] and c['user'] and c['pass']):
        raise SystemExit('缺少 FTP 凭据：设 XY_FTP_HOST / XY_FTP_USER / XY_FTP_PASS，或本地 ~/.xy-ftp')
    return c


def fetch_feed():
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(FEED + '?t=' + str(int(time.time())),
                                         headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=25) as f:
                text = f.read().decode('utf-8', 'replace')
            n = len(re.findall(r'<item>', text))
            lb = re.search(r'<lastBuildDate>(.*?)</lastBuildDate>', text)
            print('拉取 %d 字节，%d 条，lastBuildDate=%s' % (len(text), n, lb.group(1) if lb else '?'))
            if n >= 5:
                return text
            last = Exception('条目太少（%d 条），不覆盖线上文件' % n)
        except Exception as e:  # noqa: BLE001
            last = e
            print('第 %d 次拉取失败：%s' % (i + 1, e))
            time.sleep(3)
    raise SystemExit('热摸爽 feed 没拉到：%s' % last)


def upload(text, c):
    """单开连接传一个文件，失败退避重试（这台主机数据口会限流：425 / 超时 / Broken pipe）。"""
    data = text.encode('utf-8')
    rdir = '/' + '/'.join(p for p in c['root'].split('/') if p) + '/api'
    last = None
    for attempt in range(1, RETRY + 1):
        f = None
        try:
            f = ftplib.FTP()
            f.encoding = 'gbk'          # 服务器欢迎语是 GBK
            f.connect(c['host'], int(c.get('port') or 21), timeout=30)
            f.login(c['user'], c['pass'])
            f.set_pasv(True)
            try:
                f.mkd(rdir)
            except ftplib.error_perm:
                pass                    # 已存在
            f.storbinary('STOR ' + rdir + '/remoshuang.xml', io.BytesIO(data), blocksize=4096)
            try:
                f.quit()
            except Exception:           # noqa: BLE001
                pass
            return
        except Exception as e:          # noqa: BLE001
            last = e
            try:
                if f:
                    f.close()
            except Exception:           # noqa: BLE001
                pass
            if attempt < RETRY:
                wait = 4 * attempt
                print('上传第 %d 次失败（%s），%ds 后重试' % (attempt, e, wait))
                time.sleep(wait)
    raise SystemExit('FTP 上传失败（重试 %d 次）：%s' % (RETRY, last))


def main():
    c = conf()
    text = fetch_feed()
    upload(text, c)
    print('已上传 %s%s/api/remoshuang.xml（%d 字节）' % (c['host'], c['root'], len(text.encode('utf-8'))))


if __name__ == '__main__':
    main()
