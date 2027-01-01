#!/usr/bin/env python3
"""镜像热摸爽（remoshuang.com）的 RSS 到独立分支 mirror，供站点读。

为什么要有它（2027-01-01 实测的坑）：
  · 站点主机是老 PHP + 老 OpenSSL，连不上 https://remoshuang.com（TLS 握手就挂）；
  · 主机直连 http://remoshuang.com/feed.xml 拿到的是 CDN 好几天前的旧缓存；
  · rss2json 免费接口按 IP 限额（429 You are converting new feeds…），时好时坏。
  · 主机能通 cdn.jsdelivr.net（实测 200），所以让 CI 去拉热摸爽 → 写进 mirror 分支 →
    再清一次 jsDelivr 缓存 → api/news.php / 网页 / App 读 jsDelivr 上的这份 XML。

产物：mirror 分支的 api/remoshuang.xml（原始 RSS 文本，调用方自己解析）。
环境变量：GITHUB_TOKEN（Actions 自带）、GITHUB_REPOSITORY（默认 Mackxin/xingyu）。
本地也能手动跑（会走代理的话自己设 HTTPS_PROXY）。
"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

FEED = 'https://remoshuang.com/feed.xml'
REPO = os.environ.get('GITHUB_REPOSITORY', 'Mackxin/xingyu')
TOKEN = os.environ.get('GITHUB_TOKEN', '')
API = 'https://api.github.com/repos/' + REPO
FILE_PATH = 'api/remoshuang.xml'
BRANCH = 'mirror'
UA = 'yihaozhan-mirror/1.0 (+https://yihaozhan.bond/)'


def req(url, method='GET', data=None, timeout=30, accept='application/vnd.github+json'):
    h = {'User-Agent': UA, 'Accept': accept}
    if TOKEN and url.startswith('https://api.github.com'):
        h['Authorization'] = 'Bearer ' + TOKEN
    if data is not None:
        data = json.dumps(data).encode('utf-8')
        h['Content-Type'] = 'application/json'
    r = urllib.request.Request(url, data=data, headers=h, method=method)
    with urllib.request.urlopen(r, timeout=timeout) as f:
        return f.read()


def fetch_feed():
    last = None
    for i in range(3):
        try:
            raw = req(FEED + '?t=' + str(int(time.time())), timeout=25)
            text = raw.decode('utf-8', 'replace')
            n = len(re.findall(r'<item>', text))
            lb = re.search(r'<lastBuildDate>(.*?)</lastBuildDate>', text)
            print('拉取 %d 字节，%d 条，lastBuildDate=%s' % (len(text), n, lb.group(1) if lb else '?'))
            if n >= 5:
                return text
            last = Exception('条目太少（%d 条），不覆盖旧文件' % n)
        except Exception as e:  # noqa: BLE001
            last = e
            print('第 %d 次失败：%s' % (i + 1, e))
            time.sleep(3)
    raise SystemExit('热摸爽 feed 没拉到：%s' % last)


def ensure_branch():
    try:
        req(API + '/git/ref/heads/' + BRANCH)
        return
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
    main = json.loads(req(API + '/git/ref/heads/main').decode('utf-8'))['object']['sha']
    req(API + '/git/refs', 'POST', {'ref': 'refs/heads/' + BRANCH, 'sha': main})
    print('新建分支 ' + BRANCH)


def main():
    text = fetch_feed()
    if not TOKEN:
        print('没设 GITHUB_TOKEN，只做了拉取校验，不写仓库')
        return
    ensure_branch()
    sha = None
    old = None
    try:
        j = json.loads(req(API + '/contents/' + FILE_PATH + '?ref=' + BRANCH).decode('utf-8'))
        sha = j.get('sha')
        old = base64.b64decode(j.get('content', '')).decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
    if old == text:
        print('内容跟 mirror 分支一样，跳过提交')
    else:
        body = {
            'message': '镜像：热摸爽 feed 更新（' + time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()) + '）',
            'content': base64.b64encode(text.encode('utf-8')).decode('ascii'),
            'branch': BRANCH,
        }
        if sha:
            body['sha'] = sha
        req(API + '/contents/' + FILE_PATH, 'PUT', body)
        print('已更新 mirror 分支 ' + FILE_PATH)
    try:
        p = req('https://purge.jsdelivr.net/gh/' + REPO + '@' + BRANCH + '/' + FILE_PATH, accept='application/json').decode('utf-8', 'replace')
        print('jsDelivr 清缓存：' + p.strip()[:120])
    except Exception as e:  # noqa: BLE001
        print('jsDelivr 清缓存失败（不影响，下次更新还会清）：%s' % e)


if __name__ == '__main__':
    main()
