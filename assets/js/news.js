/* =========================================================
   壹号栈 YIHAOZHAN · 今日新闻（#/news）
   ---------------------------------------------------------
   入口在导航「万物归一」里；跟 music.js / todo.js / space.js 一个规矩：
   站点自带页各自成模块，挂 window.XYNews，app.js 只负责喊 render() / bind()。

   内容从哪儿来：
     · 每日要闻（60 秒读懂世界）—— v236：宽屏两列，可选 15 / 20 / 30 条；60s 每天只给 15 条，
       多出来的用 Horizon 每日速递补（feed-zh.xml 多个 entry 摊平、去重，点标题看原文）
     · 热榜多源同看（v232 / v233 / v234）：
         - 60s API：百度 / 微博 / 抖音 / 知乎 / 头条 / 贴吧 / IT之家 / Hacker News
         - WhatsHot（whatshot.top，MIT，免登录 RSS，v233）：财联社电报 / 36氪 / GitHub 日榜 /
           稀土掘金 / V2EX / 哔哩哔哩
         - Horizon（thysrael.github.io/Horizon，MIT，v234）：AI 每日速递（直接拉 GitHub Pages
           的 Atom，CORS 全开，不走 api/news.php）
         - 自动刷新（v244）：10 分钟 TTL 过期会真的整套重拉（旧数据留屏上直到新的回来）；
           页面开着每分钟查一次，从后台切回前台放了 ≥1 分钟也重拉。
         - 热摸爽（remoshuang.com，v241）：跨平台热点事件 RSS（30 条），上游无 CORS 头。
           v242 起走自建镜像：GitHub Actions 每 10 分钟把 feed 经 FTP 传到主机 api/remoshuang.xml
           （tools/remoshuang-mirror.py），api/news.php?rm=all 读这份本地文件；
           主机代理也挂了时浏览器直读同源的 api/remoshuang.xml，再退 rss2json
     · 60s 来自 github.com/vikiboss/60s（MIT）；WhatsHot 来自 github.com/alisen39/WhatsHot（MIT）；
       Horizon 来自 github.com/Thysrael/Horizon（MIT）；热摸爽来自 remoshuang.com 公开 RSS
   数据放哪儿：
     · 只放在这个模块的内存变量里，刷新页面即清；**不写 localStorage、不写 IndexedDB、
       不进站点数据** —— 「新闻只是看看」，不是收藏、不是剪藏。
   怎么拉：
     · 先走同源 api/news.php?p=xxx（服务器只读转发 + 临时目录缓存 10 分钟，全站共用，
       避开 60s 按 IP 限流）；本地预览没有 PHP，404 后自动退回浏览器直连 60s（CORS 全开）。
     · 60s 那几个源串行、中间隔 300ms（它按 IP 短时限流，并发更容易 429）；
       WhatsHot 转发 / Horizon 互不相干，最多 3 条并行（v239）。
     · Horizon 直连 thysrael.github.io 失败时，退到同源 api/news.php?hz=1（主机代拉，v239）。
   语音播报（v231，v232 增强）：
     · 浏览器自带的 Web Speech API（speechSynthesis），不引第三方、不联网。
     · 播报条挂在 body 上（#newsVoice）：离开新闻页也继续念，其他页面底部有一个悬浮
       播报条，可暂停/继续、切语速、拖音量、停止、一键回到新闻页。
   ========================================================= */
window.XYNews = (function () {
  'use strict';

  var SRC_BASE = 'https://60s.viki.moe/v2/';
  var HZ_FEED = 'https://thysrael.github.io/Horizon/feed-zh.xml';   /* v234：Horizon 中文 Atom */
  var TTL = 10 * 60 * 1000;                 /* 内存里的这份数据 10 分钟内复用 */
  var HOT_LIMIT = 15;                       /* 每个热榜源最多展示/朗读 15 条 */
  /* v236：今日要闻可选 15 / 20 / 30 条；60s 每天固定只给 15 条，多出来的用 Horizon 每日速递补 */
  var CNT_KEY = 'xingyu.news.cnt';          /* 只记住「显示多少条」这个偏好，不存新闻内容 */
  var CNTS = [15, 20, 30];
  var FEED_BASE = 15;                       /* 60s 今日要闻固定 15 条 */
  var HZ_EXTRA_MAX = 20;                    /* Horizon 补源最多取 20 条（去重后） */
  /* 多源热榜表：id 同时是 api/news.php 的参数；path 是直连 60s 的路径（两边都要对齐）。
     ws: true 的源走 WhatsHot RSS（api/news.php?ws=<id>，上游无 CORS 头，只走同源代理、没有直连兜底） */
  var SOURCES = [
    { id: 'baidu',    name: '百度热搜',    icon: '🔎', api: 'baidu',    path: 'baidu/hot' },
    { id: 'weibo',    name: '微博热搜',    icon: '🌤', api: 'weibo',    path: 'weibo' },
    { id: 'douyin',   name: '抖音热点',    icon: '🎵', api: 'douyin',   path: 'douyin' },
    { id: 'zhihu',    name: '知乎热榜',    icon: '💡', api: 'zhihu',    path: 'zhihu' },
    { id: 'toutiao',  name: '今日头条',    icon: '📰', api: 'toutiao',  path: 'toutiao' },
    { id: 'tieba',    name: '贴吧热议',    icon: '💬', api: 'tieba',    path: 'baidu/tieba' },
    { id: 'itnews',   name: 'IT之家',      icon: '💻', api: 'itnews',   path: 'it-news' },
    { id: 'hacker',   name: 'Hacker News', icon: '🟠', api: 'hacker',   path: 'hacker-news/top' },
    /* v233：WhatsHot 聚合源（whatshot.top，免登录 RSS，api/news.php?ws=xxx 转发并解析） */
    { id: 'cls',      name: '财联社电报',  icon: '📈', api: 'cls',      path: '', ws: true },
    { id: 'kr36',     name: '36氪',        icon: '🚀', api: 'kr36',     path: '', ws: true },
    { id: 'github',   name: 'GitHub 日榜', icon: '🐙', api: 'github',   path: '', ws: true },
    { id: 'juejin',   name: '稀土掘金',    icon: '⛏️', api: 'juejin',   path: '', ws: true },
    { id: 'v2ex',     name: 'V2EX',        icon: '🌐', api: 'v2ex',     path: '', ws: true },
    { id: 'bilibili', name: '哔哩哔哩',    icon: '📺', api: 'bilibili', path: '', ws: true },
    /* v234：Horizon AI 每日速递（GitHub Pages 带 CORS，浏览器直接拉 Atom；hz: true） */
    { id: 'horizon',  name: 'Horizon 速递', icon: '🌅', api: '',        path: '', hz: true },
    /* v241：热摸爽 热点事件 RSS（remoshuang.com；RSS 无 CORS，只走 api/news.php?rm=all） */
    { id: 'remoshuang', name: '热摸爽',    icon: '🌡️', api: 'all',     path: '', rm: true }
  ];
  var SRC_MAP = {};
  SOURCES.forEach(function (s) { SRC_MAP[s.id] = s; });
  var DEFAULT_SEL = ['baidu', 'weibo', 'douyin'];

  /* v231：语音播报 —— 用浏览器自带的 Web Speech API（speechSynthesis），不引第三方、不联网。
     支持情况：Chrome / Edge / Safari 桌面与安卓都有系统语音；不支持的浏览器（或无中文语音）
     点按钮只给一句提示，不影响看新闻。状态全在内存，离开页面继续播。 */
  var HAS_TTS = typeof window !== 'undefined' && 'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';
  var RATES = [1, 1.25, 1.5, 0.8];          /* 语速档位：点了依次切 */
  var volDefault = 0.8;                     /* 播报音量（0~1），跟系统音量无关，只影响朗读 */
  var voiceSeq = 0;                         /* cancel 后延迟开口的防重入票号 */

  /* 全部是内存状态：不落任何本地存储（v236 只把「显示多少条」这一个偏好放 localStorage） */
  var state = {
    feed: null, feedHz: null, cnt: loadCnt(), hots: {}, hotSel: DEFAULT_SEL.slice(),
    at: 0, busy: {}, err: {},
    voice: { list: [], i: -1, playing: false, paused: false, rate: 1, vol: volDefault, scope: '', cur: null, msg: '', msgTimer: 0 }
  };
  var rootEl = null;
  var barEl = null;
  var proxyDead = false;                    /* 没有 api/news.php（本地预览 / 纯静态托管）时置真 */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function hhmmss(ts) {
    var d = new Date(+ts || Date.now());
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  /* RSS 的 pubDate（GMT 字符串）→ 本地 HH:MM；解析不了就空串 */
  function rssTime(s) {
    var d = new Date(String(s || ''));
    return isNaN(d.getTime()) ? '' : pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtNum(v) {
    v = +v || 0;
    if (v >= 1e8) return (v / 1e8).toFixed(1) + ' 亿';
    if (v >= 1e4) return (v / 1e4).toFixed(1) + ' 万';
    return String(v);
  }
  function safeUrl(u) {
    u = String(u || '').trim();
    return /^https?:\/\//i.test(u) ? u : '';
  }
  /* v236：要闻显示条数偏好（15 / 20 / 30，默认 30），存 localStorage 的 xingyu.news.cnt */
  function loadCnt() {
    var v = 0;
    try { v = +localStorage.getItem(CNT_KEY) || 0; } catch (e) {}
    return CNTS.indexOf(v) >= 0 ? v : 30;
  }
  function saveCnt(n) {
    try { localStorage.setItem(CNT_KEY, String(n)); } catch (e) {}
  }
  /* 标题去重键：去掉空白 + 小写，用来把 Horizon 里跟 60s 重复的条目剔掉 */
  function titleKey(t) { return clean(t).replace(/\s+/g, '').toLowerCase(); }

  /* ---------- 取数 ---------- */
  /* 一个 JSON GET，默认 9 秒超时（WhatsHot 转发冷缓存要 5~8 秒，ws 传 16 秒）；
     非 JSON / 非 GET 200 / 业务 code != 200 都按失败 reject */
  function fetchJson(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = setTimeout(function () { fin(reject, { code: 0, timeout: true }); }, ms || 9000);
      function fin(fn, v) {
        if (done) return;
        done = true; clearTimeout(timer);
        try { if (ctl && v && v.timeout) ctl.abort(); } catch (e) {}
        fn(v);
      }
      try {
        fetch(url, {
          method: 'GET', cache: 'no-store',
          signal: ctl ? ctl.signal : undefined,
          headers: { 'Accept': 'application/json' }
        }).then(function (res) {
          return res.text().then(function (txt) {
            if (res.status === 429) return fin(reject, { code: 429, status: 429 });
            var j;
            try { j = JSON.parse(txt); }
            catch (e) { return fin(reject, { code: -1, json: false, status: res.status }); }
            if (!j || +j.code !== 200) return fin(reject, { code: (j && +j.code) || -2, message: j && j.message });
            fin(resolve, j.data);
          });
        }).catch(function (e) { fin(reject, { code: 0, net: true }); });
      } catch (e) { fin(reject, { code: 0, net: true }); }
    });
  }
  /* 单通道下载：429（60s 按 IP 短时限流）等 1.5 秒再试一次 */
  function dl(url, ms) {
    return fetchJson(url, ms).catch(function (e) {
      if (e && e.code === 429) {
        return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return fetchJson(url, ms); });
      }
      throw e;
    });
  }
  /* 先同源代理，失败再直连 60s：api 是 api/news.php 的 p / ws / rm 参数，path 是直连路径。
     ws=true（WhatsHot RSS）/ rm=true（热摸爽 RSS）都只走同源代理：上游 RSS 没 CORS 头，浏览器不能直连。 */
  function loadKey(api, path, ws, rm) {
    var viaProxy = !proxyDead;
    var rss = ws || rm;
    var url = rm ? 'api/news.php?rm=' + encodeURIComponent(api)
      : ws ? 'api/news.php?ws=' + encodeURIComponent(api)
      : 'api/news.php?p=' + encodeURIComponent(api);
    var first = viaProxy ? dl(url, rss ? 16000 : 9000) : Promise.reject({ code: 405 });
    return first.then(function (d) { return d; }, function (e) {
      /* 只有「这层代理本身不存在 / 坏了」才永久降级直连（本地预览没有 PHP、404、
         返回的不是 JSON）；502 是上游一时没响应或限流 —— 这次退回直连试试，
         但不拉黑代理，下一次仍然先走它（服务器缓存命中时比直连稳得多）。 */
      if (viaProxy && e && (e.json === false || e.status === 404 || e.code === 405 || e.code === 400)) {
        proxyDead = true;
      }
      if (rss) throw e;
      return dl(SRC_BASE + (path || api));
    });
  }

  /* ---------- Horizon 每日速递（v234） ----------
     直接拉 thysrael.github.io 的 Atom（GitHub Pages 返回 CORS *）；
     v239：直连失败时退到同源 api/news.php?hz=1（主机代拉再转成 JSON）。
     两种来源最后都得到同一形状的 entries：[{date, news:[{title,link,source}]}]。
     正文 HTML 里每条：分类(h2) + 标题/链接/AI 评分(h3) + 来源时间(p)，从 DOM 里拆出来。 */
  function fetchText(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = setTimeout(function () { fin(reject, { code: 0, timeout: true }); }, ms || 12000);
      function fin(fn, v) {
        if (done) return;
        done = true; clearTimeout(timer);
        try { if (ctl) ctl.abort(); } catch (e) {}
        fn(v);
      }
      try {
        fetch(url, { method: 'GET', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
          .then(function (res) {
            if (res.status !== 200) return fin(reject, { code: res.status || -1, status: res.status });
            return res.text().then(function (t) { fin(resolve, t); });
          }).catch(function () { fin(reject, { code: 0, net: true }); });
      } catch (e) { fin(reject, { code: 0, net: true }); }
    });
  }

  /* 一段 Horizon 正文 HTML + 日期 → {date, news:[{title,link,source}]}。
     直连 Atom（parseHorizonEntry）与兜底接口 hzFromJson 共用这一份。 */
  function parseHorizonHtml(html, date) {
    if (!html) return null;
    var hdoc;
    try { hdoc = new DOMParser().parseFromString(html, 'text/html'); } catch (e2) { return null; }
    var body = hdoc && hdoc.body;
    if (!body) return null;
    var kids = body.children, news = [], cat = '', cur = null;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      var tag = String(el.tagName || '').toLowerCase();
      if (tag === 'h2') { cat = clean(el.textContent); cur = null; continue; }
      if (tag === 'h3') {
        var a = el.querySelector('a');
        var t = clean(a ? a.textContent : el.textContent).replace(/\s*⭐.*$/, '');
        if (!t) { cur = null; continue; }
        var score = (clean(el.textContent).match(/(\d+(?:\.\d+)?)\s*\/\s*10/) || [])[1] || '';
        cur = {
          title: t,
          url: safeUrl(a ? a.getAttribute('href') : ''),
          cat: cat,
          score: score,
          at: ''
        };
        news.push(cur);
        continue;
      }
      /* 紧跟 h3 的 p：第一条是摘要，然后是一条「来源 · 作者 · 12月25日 04:40 · 社区讨论」 */
      if (tag === 'p' && cur && !cur.at) {
        var m = clean(el.textContent).match(/\d+月\d+日\s*\d{1,2}:\d{2}/);
        if (m) cur.at = m[0];
      }
    }
    if (!news.length) return null;
    return {
      date: date || '',
      news: news.map(function (x) {
        return {
          title: x.title,
          link: x.url,
          source: [x.cat, x.score ? '⭐ ' + x.score + '/10' : '', x.at].filter(Boolean).join(' · ')
        };
      })
    };
  }
  function parseHorizonEntry(e0) {
    if (!e0) return null;
    var titleEl = e0.getElementsByTagName('title')[0];
    var rawTitle = clean(titleEl ? titleEl.textContent : '');
    var date = (rawTitle.match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    var contentEl = e0.getElementsByTagName('content')[0];
    return parseHorizonHtml(contentEl ? contentEl.textContent : '', date);
  }
  function hzEntries(xml) {
    if (typeof DOMParser === 'undefined') return [];
    var doc;
    try { doc = new DOMParser().parseFromString(xml, 'text/xml'); } catch (e) { return []; }
    if (!doc) return [];
    var es = doc.getElementsByTagName('entry');
    return es && es.length ? es : [];
  }
  function hzFromXml(xml) {
    var es = hzEntries(xml), out = [], i;
    for (i = 0; i < es.length; i++) {
      var r = parseHorizonEntry(es[i]);
      if (r && r.news.length) out.push(r);
    }
    return out;
  }
  /* 兜底接口 api/news.php?hz=1 的数据形状：[{d:'2026-12-31', h:'<正文 HTML>'}…] */
  function hzFromJson(data) {
    var out = [];
    (Array.isArray(data) ? data : []).forEach(function (x) {
      x = x || {};
      var r = parseHorizonHtml(String(x.h || ''), clean(x.d || ''));
      if (r && r.news.length) out.push(r);
    });
    return out;
  }
  /* 热榜卡片用：只取最新一天 */
  function parseHorizon(xml) {
    var es = hzFromXml(xml);
    return es.length ? es[0] : null;
  }
  /* v236 要闻补源：把 entries 摊平（按标题去重），最多取 HZ_EXTRA_MAX 条 */
  function flattenHz(entries) {
    var out = [], seen = {}, i, j;
    for (i = 0; i < entries.length; i++) {
      var r = entries[i];
      if (!r) continue;
      for (j = 0; j < r.news.length; j++) {
        var it = r.news[j];
        var k = titleKey(it.title);
        if (!k || seen[k]) continue;
        seen[k] = 1;
        out.push(it);
        if (out.length >= HZ_EXTRA_MAX) return out;
      }
    }
    return out;
  }

  /* 拉 Horizon 全部 entry：先直连 Atom（CORS 全开）；直连失败（被墙 / 网络不通）
     再退同源 api/news.php?hz=1（主机代拉，10 分钟缓存）。两路都失败才抛错。 */
  function loadHzEntries() {
    return fetchText(HZ_FEED, 12000).then(function (txt) {
      var es = hzFromXml(txt);
      if (!es.length) throw { code: -1, json: false };
      return es;
    }, function () {
      return dl('api/news.php?hz=1', 16000).then(function (d) {
        var es = hzFromJson(d);
        if (!es.length) throw { code: -1, json: false };
        return es;
      });
    });
  }
  function loadHz() {
    return loadHzEntries().then(function (es) { return es[0]; });
  }

  /* v242：热摸爽的浏览器端兜底 —— 主机代理（api/news.php?rm=）挂了时，直接读同源镜像文件
     api/remoshuang.xml（GitHub Actions 每 10 分钟 FTP 传到主机，跟主机代理读的是同一份）。
     fetchText 带 cache:'no-store'，sw.js 也不接管 .xml，所以不会吃到旧文件。 */
  function loadRmMirror() {
    var u = 'api/remoshuang.xml';
    return fetchText(u, 12000).then(function (txt) {
      if (txt.indexOf('<item>') < 0 || typeof DOMParser === 'undefined') throw { code: -1 };
      var doc; try { doc = new DOMParser().parseFromString(txt, 'text/xml'); } catch (e) { throw { code: -1 }; }
      var its = doc.getElementsByTagName('item');
      var out = [];
      for (var i = 0; i < its.length; i++) {
        var it = its[i];
        var title = textOf(it, 'title').replace(/<[^>]*>/g, '').trim();
        if (!title) continue;
        out.push({
          title: title,
          link: textOf(it, 'link').trim(),
          desc: textOf(it, 'description'),
          cat: '',
          at: textOf(it, 'pubDate').trim()
        });
      }
      if (!out.length) throw { code: -2 };
      return out;
    });
  }
  function textOf(node, tag) {
    var n = node.getElementsByTagName(tag)[0];
    return n && n.textContent ? String(n.textContent) : '';
  }
  /* v241：最后一道兜底 —— 问 rss2json（它带 CORS，抓它家的 http:// 版 feed；免费接口按 IP 限额，常 429）。
     返回跟 api/news.php?rm= 一样的数组：[{title,link,desc,cat,at}]。 */
  function loadRmR2j() {
    var u = 'https://api.rss2json.com/v1/api.json?rss_url=' +
      encodeURIComponent('http://remoshuang.com/feed.xml') + '&count=30';
    return fetchText(u, 12000).then(function (txt) {
      var j;
      try { j = JSON.parse(txt); } catch (e) { throw { code: -1, json: false }; }
      if (!j || j.status !== 'ok' || !Array.isArray(j.items)) throw { code: -2 };
      return j.items.map(function (it) {
        it = it || {};
        var pd = String(it.pubDate || '');
        /* rss2json 的 pubDate 是 UTC 但不带时区，补成 ISO UTC 再给 rssTime 转本地 HH:MM */
        var at = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(pd) ? pd.replace(' ', 'T') + 'Z' : pd;
        return {
          title: String(it.title || ''),
          link: String(it.link || ''),
          desc: String(it.description || ''),
          cat: '',
          at: at
        };
      });
    });
  }
  function loadRmDirect() {
    return loadRmMirror().catch(function () { return loadRmR2j(); });
  }

  /* ---------- 规整数据 ---------- */
  function normFeed(d) {
    d = d || {};
    var news = Array.isArray(d.news) ? d.news : [];
    return {
      date: String(d.date || ''),
      news: news.map(clean).filter(Boolean),
      tip: clean(d.tip || ''),
      week: clean(d.day_of_week || ''),
      lunar: clean(d.lunar_date || ''),
      link: safeUrl(d.link)
    };
  }
  /* 热榜/资讯统一成 {n,title,sub,url}：兼容各源的字段名（60s 的 zhihu/toutiao/... 各不相同） */
  function normHot(srcId, data) {
    var out = [];
    if (data && !Array.isArray(data) && Array.isArray(data.news)) {
      /* AI 资讯：{date, news:[{title, detail, link, source}]} */
      out = data.news.map(function (x, i) {
        x = x || {};
        return { n: i + 1, title: clean(x.title || ''), sub: clean(x.source || ''), url: safeUrl(x.link || '') };
      });
    } else if (Array.isArray(data)) {
      out = data.map(function (x, i) {
        x = x || {};
        var sub = '';
        if (x.score_desc) sub = clean(x.score_desc);
        else if (x.hot_value_desc) sub = clean(x.hot_value_desc);
        else if (x.hot_value || x.hot) sub = fmtNum(x.hot_value || x.hot);
        else if (srcId === 'hacker') sub = (+x.score || 0) + ' points' + (x.author ? ' · ' + clean(x.author) : '');
        else if (x.score) sub = clean(x.score);
        else if (srcId === 'itnews' && x.created) sub = clean(x.created).slice(5, 16);
        else if (x.at) sub = rssTime(x.at);          /* WhatsHot RSS：pubDate → HH:MM */
        else if (x.cat) sub = clean(x.cat);          /* 没时间就显示分类/作者（如 GitHub owner、B站 UP 主） */
        return {
          n: +x.rank || (i + 1),
          title: clean(x.title || x.name || x.word || ''),
          sub: sub,
          url: safeUrl(x.url || x.link || x.mobileUrl)
        };
      });
    }
    return out.filter(function (x) { return x.title; }).slice(0, HOT_LIMIT);
  }

  /* ---------- 加载 ---------- */
  function pull(kind, api, path, srcId, ws, hz, rm) {
    var key = kind === 'hot' ? 'hot:' + srcId : kind;
    state.busy[key] = true;
    delete state.err[key];
    paintCard(kind);
    /* v242：热摸爽主路径是主机 api/news.php?rm=all（它读本地镜像文件，10 分钟缓存）；
       主机也挂了就浏览器直读同源的 api/remoshuang.xml，再退 rss2json */
    var job = hz ? loadHz()
      : rm ? loadKey(api, path, ws, rm).catch(function () { return loadRmDirect(); })
      : loadKey(api, path, ws, rm);
    return job.then(function (data) {
      state.busy[key] = false;
      if (kind === 'feed') state.feed = normFeed(data);
      else {
        /* meta：Horizon 显示日报日期（2026-12-25），其他源留空（显示拉的时刻） */
        var meta = hz && data && data.date ? clean(data.date) : '';
        state.hots[srcId] = { at: Date.now(), list: normHot(srcId, data), meta: meta };
      }
      paintCard(kind);
    }, function (e) {
      state.busy[key] = false;
      state.err[key] = (e && e.code === 429) ? 'busy' : 'fail';
      paintCard(kind);
    });
  }

  /* ---------- v236：要闻补源（Horizon 每日速递） ---------- */
  function needExtra() { return state.cnt > FEED_BASE; }
  function pullHzExtra() {
    state.busy.feedHz = true;
    delete state.err.feedHz;
    paintCard('feed');
    return loadHzEntries().then(function (es) {
      state.busy.feedHz = false;
      var list = flattenHz(es);
      if (!list.length) { state.err.feedHz = 'fail'; state.feedHz = null; }
      else state.feedHz = list;
      paintCard('feed');
    }, function () {
      state.busy.feedHz = false;
      state.err.feedHz = 'fail';
      paintCard('feed');
    });
  }
  function ensureExtra() {
    if (!needExtra()) return;
    if (state.feedHz || state.busy.feedHz || state.err.feedHz) return;
    pullHzExtra();
  }
  /* Horizon 补源列表：去掉跟 60s 要闻同标题的 */
  function feedExtra() {
    var seen = {}, out = [];
    (state.feed ? state.feed.news : []).forEach(function (t) { seen[titleKey(t)] = 1; });
    (state.feedHz || []).forEach(function (x) {
      var k = titleKey(x.title);
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push(x);
    });
    return out;
  }
  /* 当前展示的完整要闻列表：[{title, url, sub}] = 60s 要闻 + Horizon 速递，补到 state.cnt 条 */
  function feedList() {
    var f = state.feed;
    if (!f) return [];
    var list = f.news.map(function (t) { return { title: t, url: '', sub: '' }; });
    var ex = feedExtra(), need = Math.max(0, state.cnt - list.length);
    for (var i = 0; i < need && i < ex.length; i++) {
      list.push({ title: ex[i].title, url: ex[i].link || '', sub: ex[i].source || '' });
    }
    return list;
  }

  /* v244：ensure(force, maxAge) —— 不给 maxAge 就按 10 分钟 TTL 算过期；
     过期后**真的整套重拉**（旧数据先留在屏上，新的一回来再替换，不闪骨架屏）。
     以前过期只把 state.at 刷成现在，feed/hots 还在 → 下面的条件全被「已经有了」挡住，
     10 分钟自动过期形同虚设：卡片一直停在第一次拉的时刻（20:38 还写着 20:29:44 拉的）。 */
  function ensure(force, maxAge) {
    var fresh = maxAge || TTL;
    if (force) {
      stopVoice();                         /* 刷新重拉：正在念的旧内容先停掉 */
      state.feed = null; state.feedHz = null; state.hots = {};
      state.err = {}; state.busy = {}; state.at = 0;
      if (rootEl) {
        ['feed', 'hot'].forEach(function (k) { paintCard(k); });
      }
    }
    var expired = state.at > 0 && Date.now() - state.at >= fresh;
    if (state.at && !expired) return;
    var redo = force || expired;
    state.at = Date.now();
    paintStamp();
    var jobs = [];
    if (!state.busy.feed && (redo || !state.feed)) jobs.push(['feed', '60s', '60s']);
    /* 选了 20 / 30 条：紧跟要闻之后补拉 Horizon 速递 */
    if (needExtra() && !state.busy.feedHz && (redo || (!state.feedHz && !state.err.feedHz))) jobs.push(['feedHz']);
    state.hotSel.forEach(function (id) {
      var s = SRC_MAP[id];
      if (!s) return;
      var hk = 'hot:' + id;
      if (state.busy[hk]) return;
      if (redo || (!state.hots[id] && !state.err[hk])) jobs.push(['hot', s.api, s.path, id, !!s.ws, !!s.hz, !!s.rm]);
    });
    if (!jobs.length) return;
    var par = [];
    jobs.forEach(function (j) {
      var run = function () {
        return j[0] === 'feedHz' ? pullHzExtra() : pull(j[0], j[1], j[2], j[3], j[4], j[5], j[6]);
      };
      /* 60s API 的请求（要闻，以及既不 ws 也不 hz 也不 rm 的热榜）走串行队列；
         WhatsHot / 热摸爽 转发 / Horizon 不占 60s 的配额，进并行池（最多 3 条） */
      var is60 = j[0] === 'feed' || (j[0] === 'hot' && !j[4] && !j[5] && !j[6]);
      if (is60) queue60(run);
      else par.push(run);
    });
    if (par.length) runLimited(par, 3);
  }

  /* ---------- v239：调度 ----------
     60s API 按 IP 短时限流：它家的请求一律串行、两两间隔 ≥300ms，一上来并发更容易 429；
     WhatsHot 转发 / Horizon 互不相干，最多 3 条并行（以前全都一条条排队，选满 6 个源要等很久）。 */
  var q60 = Promise.resolve();
  var last60 = 0;
  function queue60(fn) {
    var job = q60.then(function () {
      var wait = Math.max(0, 300 - (Date.now() - last60));
      return new Promise(function (r) { setTimeout(r, wait); }).then(function () {
        last60 = Date.now();
        return fn();
      });
    });
    q60 = job.then(function () {}, function () {});   /* 队列本身永不 reject，后面照常排 */
    return job;
  }
  function runLimited(tasks, max) {
    var idx = 0;
    function next() {
      if (idx >= tasks.length) return Promise.resolve();
      var t = tasks[idx++];
      return Promise.resolve().then(t).then(next, next);
    }
    var all = [];
    for (var i = 0; i < Math.min(max, tasks.length); i++) all.push(next());
    return Promise.all(all);
  }

  /* ---------- 语音播报（浏览器自带 Web Speech API，不引第三方、不联网） ---------- */
  function ttsOk() { return HAS_TTS && typeof window.speechSynthesis.speak === 'function'; }

  /* 挑一个中文语音：优先本机 zh-CN，其次任意 zh；都没有就返回 null，交给 lang 自己选 */
  function zhVoice() {
    if (!HAS_TTS) return null;
    var vs = [];
    try { vs = window.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    var zh = [];
    for (var i = 0; i < vs.length; i++) {
      if (/^zh([-_]|$)/i.test(String(vs[i].lang || ''))) zh.push(vs[i]);
    }
    for (var a = 0; a < zh.length; a++) {
      if (/^zh[-_]CN/i.test(String(zh[a].lang || '')) && /local/i.test(String(zh[a].localService || ''))) return zh[a];
    }
    for (var b = 0; b < zh.length; b++) {
      if (/^zh[-_]CN/i.test(String(zh[b].lang || ''))) return zh[b];
    }
    return zh.length ? zh[0] : null;
  }

  function voiceRateLabel(r) { return String(r) + '×'; }

  /* 全局播报条：挂在 body 上，翻页不会被 app.js 重画掉 —— 离开新闻页也能接着念 */
  function ensureBar() {
    if (barEl && barEl.parentNode) return barEl;
    if (typeof document === 'undefined' || !document.body) return null;
    barEl = document.createElement('div');
    barEl.id = 'newsVoice';
    barEl.className = 'news-voice';
    barEl.hidden = true;
    barEl.addEventListener('click', onClick);
    barEl.addEventListener('input', onBarInput);
    barEl.addEventListener('change', onBarInput);
    document.body.appendChild(barEl);
    return barEl;
  }

  /* 把朗读状态同步到三处：底部/全局播报条、页头按钮文案、要闻当前条高亮 */
  function voicePaint() {
    var v = state.voice;
    var bar = ensureBar();
    var show = !!(v.playing || v.msg);
    if (bar) {
      if (!show) {
        bar.hidden = true;
        bar.innerHTML = '';
      } else {
        bar.hidden = false;
        var label = v.playing
          ? (v.paused ? '⏸ 已暂停' : (v.scope === 'all' ? '🔊 播报要闻' : '🔊 单条朗读')) + ' ' + (v.i + 1) + ' / ' + v.list.length
          : v.msg;
        var pct = Math.round(v.vol * 100);
        bar.innerHTML = '<span class="news-voice__label">' + esc(label) + '</span>' +
          (v.playing
            ? '<label class="news-vol" title="播报音量（只影响朗读，不动系统音量）">🔊' +
                '<input type="range" min="0" max="100" step="5" value="' + pct + '" data-news-vol="1" aria-label="播报音量">' +
                '<em>' + pct + '%</em></label>' +
              '<button class="news-voice__btn" type="button" data-news-act="voice-toggle">' +
                (v.paused ? '▶ 继续' : '⏸ 暂停') + '</button>' +
              '<button class="news-voice__btn" type="button" data-news-act="voice-rate" title="切换语速">' +
                voiceRateLabel(v.rate) + '</button>' +
              '<button class="news-voice__btn" type="button" data-news-act="voice-stop">⏹ 停止</button>' +
              (!rootEl ? '<button class="news-voice__btn news-voice__btn--go" type="button" data-news-act="voice-open" title="回到今日新闻">📰 新闻</button>' : '')
            : '<button class="news-voice__btn" type="button" data-news-act="voice-dismiss">知道了</button>');
      }
    }
    var btn = rootEl && rootEl.querySelector('#newsVoiceAll');
    if (btn) {
      var allOn = !!(v.playing && v.scope === 'all');
      btn.textContent = allOn ? '⏹ 停止播报' : '🔊 播报要闻';
      btn.setAttribute('aria-pressed', allOn ? 'true' : 'false');
    }
    if (rootEl) {
      var lis = rootEl.querySelectorAll('[data-news-item]');
      var on = -1;
      if (v.playing) {
        if (v.scope === 'all') on = v.i;
        else if (v.scope.indexOf('item:') === 0) on = +v.scope.slice(5);
      }
      for (var k = 0; k < lis.length; k++) {
        if (+lis[k].getAttribute('data-news-item') === on) lis[k].classList.add('is-speaking');
        else lis[k].classList.remove('is-speaking');
      }
    }
  }

  /* 底部条上一闪而过的提示（不支持 / 还没拉到 / 中断了） */
  function voiceFlash(msg) {
    var v = state.voice;
    v.msg = String(msg || '');
    if (v.msgTimer) clearTimeout(v.msgTimer);
    v.msgTimer = 0;
    if (v.msg) {
      v.msgTimer = setTimeout(function () {
        state.voice.msgTimer = 0;
        state.voice.msg = '';
        voicePaint();
      }, 4200);
    }
    voicePaint();
  }

  function voiceDismiss() {
    var v = state.voice;
    if (v.msgTimer) clearTimeout(v.msgTimer);
    v.msgTimer = 0;
    v.msg = '';
    voicePaint();
  }

  /* 彻底停：取消正在念的、清空队列和提示 */
  function stopVoice() {
    var v = state.voice;
    voiceSeq++;
    v.list = []; v.i = -1; v.playing = false; v.paused = false; v.scope = ''; v.cur = null;
    if (HAS_TTS) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    if (v.msgTimer) clearTimeout(v.msgTimer);
    v.msgTimer = 0; v.msg = '';
    voicePaint();
  }

  /* 最后一条念完 */
  function voiceDone() {
    var v = state.voice;
    voiceSeq++;
    v.list = []; v.i = -1; v.playing = false; v.paused = false; v.scope = ''; v.cur = null;
    if (v.msgTimer) clearTimeout(v.msgTimer);
    v.msg = '✅ 播报完了';
    v.msgTimer = setTimeout(function () {
      state.voice.msgTimer = 0;
      state.voice.msg = '';
      voicePaint();
    }, 4200);
    voicePaint();
  }

  /* 念当前这一条；onend 接着念下一条（逐条播报，才能逐条高亮与暂停） */
  function voiceSpeakCurrent() {
    var v = state.voice;
    if (!ttsOk() || !v.playing || v.paused || v.i < 0 || v.i >= v.list.length) return;
    var u;
    try { u = new window.SpeechSynthesisUtterance(v.list[v.i]); }
    catch (e) { stopVoice(); return; }
    u.lang = 'zh-CN';
    u.rate = v.rate;
    u.volume = Math.max(0, Math.min(1, v.vol));   /* v232 音量控制：只影响朗读，不动系统音量 */
    var zv = zhVoice();
    if (zv) u.voice = zv;
    v.cur = u;
    u.onend = function () {
      if (v.cur !== u) return;            /* 早被停掉或换掉了 */
      v.cur = null;
      if (!v.playing || v.paused) return;
      v.i++;
      if (v.i >= v.list.length) { voiceDone(); return; }
      voicePaint();
      voiceSpeakCurrent();
    };
    u.onerror = function (ev) {
      if (v.cur !== u) return;
      v.cur = null;
      var err = ev && ev.error;
      if (err === 'interrupted' || err === 'canceled') return;   /* 自己喊停的不算错 */
      if (!v.playing) return;
      var msg = err === 'not-allowed'
        ? '浏览器拦下了朗读，再点一次按钮试试'
        : '朗读中断了，再点一次试试';
      stopVoice();
      voiceFlash(msg);
    };
    try { window.speechSynthesis.speak(u); }
    catch (e) { stopVoice(); voiceFlash('朗读启动失败，换个浏览器试试'); }
  }

  /* 把一组文字放进队列，从第 0 条开始念；scope 记「整篇(all) / 单条(item:i)」 */
  function voiceStart(items, scope) {
    if (!ttsOk()) {
      voiceFlash('这台设备/浏览器不支持朗读，换 Chrome、Edge 或 Safari 试试');
      return;
    }
    var list = [];
    (items || []).forEach(function (t) { t = clean(t); if (t) list.push(t); });
    if (!list.length) { voiceFlash('还没拿到要闻，等内容出来再点'); return; }
    if (state.voice.msgTimer) clearTimeout(state.voice.msgTimer);
    var v = state.voice;
    v.msg = ''; v.msgTimer = 0;
    v.list = list; v.i = 0; v.playing = true; v.paused = false;
    v.scope = scope || 'all'; v.cur = null;
    var my = ++voiceSeq;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    voicePaint();
    /* Chrome：cancel 后立刻 speak 偶发被吞 —— 让出 60ms 再开口；票号防连点重入 */
    setTimeout(function () {
      if (my === voiceSeq && state.voice.playing && !state.voice.paused && !state.voice.cur) voiceSpeakCurrent();
    }, 60);
  }

  /* 页头「播报要闻」：整篇顺读（读当前展示的条数：15 / 20 / 30）；正在读时再点一下 = 停 */
  function voiceAll() {
    var v = state.voice;
    if (v.playing && v.scope === 'all') { stopVoice(); return; }
    var list = feedList();
    voiceStart(list.map(function (x) { return x.title; }), 'all');
  }

  /* 每条右侧小喇叭：只念这一条 */
  function voiceOne(i) {
    var list = feedList();
    if (!list[i]) return;
    var scope = 'item:' + i;
    if (state.voice.playing && state.voice.scope === scope) { stopVoice(); return; }
    voiceStart([list[i].title], scope);
  }

  function voiceTogglePause() {
    var v = state.voice;
    if (!v.playing || !ttsOk()) return;
    if (v.paused) {
      try { window.speechSynthesis.resume(); } catch (e) {}
      v.paused = false;
    } else {
      try { window.speechSynthesis.pause(); } catch (e) {}
      v.paused = true;
    }
    voicePaint();
  }

  function voiceRate() {
    var v = state.voice;
    var k = RATES.indexOf(v.rate);
    v.rate = RATES[(k + 1) % RATES.length];
    if (v.playing) {
      /* TTS 语速只能在开口前设：按新语速从这一条开头重念 */
      v.paused = false;
      v.cur = null;
      var my = ++voiceSeq;
      try { window.speechSynthesis.cancel(); } catch (e) {}
      voicePaint();
      setTimeout(function () {
        if (my === voiceSeq && state.voice.playing && !state.voice.paused && !state.voice.cur) voiceSpeakCurrent();
      }, 60);
    } else {
      voiceFlash('语速 ' + voiceRateLabel(v.rate) + '（下次播报生效）');
    }
  }

  /* 音量滑块：拖动只改数，不重画整条（不然滑块会被重建，手指一松就跳）；
     新音量对接下来念的句子立即生效，正在念的这句不打断。 */
  function onBarInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute || t.getAttribute('data-news-vol') !== '1') return;
    var pct = Math.max(0, Math.min(100, +t.value || 0));
    state.voice.vol = Math.round(pct) / 100;
    var box = t.parentNode;
    var em = box && box.querySelector ? box.querySelector('em') : null;
    if (em) em.textContent = Math.round(pct) + '%';
    if (state.voice.cur) { try { state.voice.cur.volume = state.voice.vol; } catch (err) {} }
  }

  /* 从其他页面点播报条上的「新闻」回到 #/news */
  function voiceOpen() {
    if (rootEl) return;
    try { window.location.hash = '#/news'; } catch (e) {}
  }

  /* ---------- 渲染：整页壳 ---------- */
  function render() {
    return '<section class="page news-page">' +
      '<div class="page-head page-head--news">' +
        '<div class="page-head__main">' +
          '<span class="eyebrow">News · 今日新闻</span>' +
          '<h1>看看今天</h1>' +
          '<p>每天 60 秒的天下大事、十几个平台的实时热榜（60s + WhatsHot 聚合）、Horizon 的 AI 每日精选。只看看标题，点一条再去原文细读；内容直接来自网上的公开接口，本站不保存。</p>' +
        '</div>' +
        '<div class="page-head__side">' +
          '<span class="news-stamp" id="newsStamp">📡 来自 60s / WhatsHot / Horizon · 不存本站</span>' +
          '<button class="btn btn--ghost news-refresh" type="button" data-news-act="voice-all" id="newsVoiceAll" aria-pressed="false">🔊 播报要闻</button>' +
          '<button class="btn btn--ghost news-refresh" type="button" data-news-act="refresh">↻ 刷新</button>' +
        '</div>' +
      '</div>' +
      '<div class="news-grid">' +
        '<div class="news-col">' +
          '<section class="news-card" id="newsFeed"></section>' +
        '</div>' +
      '</div>' +
      '<div id="newsHot"></div>' +
      '<p class="news-foot">新闻标题与热榜来自 <a href="https://github.com/vikiboss/60s" target="_blank" rel="noopener">60s API</a>、<a href="https://github.com/alisen39/WhatsHot" target="_blank" rel="noopener">WhatsHot</a> 与 <a href="https://github.com/Thysrael/Horizon" target="_blank" rel="noopener">Horizon</a> 公开接口（均 MIT），本站只做展示、不在本站存储；标题与链接版权归原平台所有。</p>' +
      '</section>';
  }

  /* ---------- 渲染：卡片 ---------- */
  function skHtml(n) {
    var s = '';
    for (var i = 0; i < (n || 6); i++) s += '<i></i>';
    return '<div class="news-sk">' + s + '</div>';
  }
  function emptyHtml(kind, err, srcId) {
    var busy = err === 'busy';
    return '<div class="news-empty"><b>' + (busy ? '⏳' : '📡') + '</b>' +
      '<p>' + (busy
        ? '新闻接口有点忙（它按 IP 限流），等几秒再拉一次就好。'
        : '没拉到内容，可能是网络或接口临时抽风。') + '</p>' +
      '<button class="news-more" type="button" data-news-act="retry" data-kind="' + kind + '"' +
        (srcId ? ' data-src="' + srcId + '"' : '') + '>↻ 再试一次</button></div>';
  }

  function feedCard() {
    var err = state.err.feed;
    var cntChips = '<span class="news-cnt" role="group" aria-label="要闻显示条数">' + CNTS.map(function (n) {
      var on = state.cnt === n;
      return '<button class="news-cnt__btn' + (on ? ' is-active' : '') + '" type="button" data-news-act="feed-cnt" data-n="' + n + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + n + ' 条</button>';
    }).join('') + '</span>';
    var head = '<div class="news-head"><h2>📰 今日要闻</h2>' +
      (state.feed && state.feed.date
        ? '<em>' + esc(state.feed.date) + (state.feed.week ? ' · ' + esc(state.feed.week) : '') +
          (state.feed.lunar ? ' · ' + esc(state.feed.lunar) : '') + '</em>'
        : '<em>每天 60 秒读懂世界</em>') +
      '<span class="news-head__tools">' + cntChips +
        (state.feed && state.feed.link ? '<a class="news-src" href="' + esc(state.feed.link) + '" target="_blank" rel="noopener">原文 ↗</a>' : '') +
      '</span></div>';
    if (!state.feed) {
      if (err) return head + emptyHtml('feed', err);
      return head.replace('<em>每天 60 秒读懂世界</em>', '<em>正在拉取…</em>') + skHtml(8);
    }
    if (!state.feed.news.length) return head + emptyHtml('feed', 'fail');
    var list = feedList();
    var base = Math.min(state.feed.news.length, list.length);
    var extraShown = Math.max(0, list.length - base);
    var note = '';
    if (needExtra()) {
      if (state.err.feedHz) {
        note = '<p class="news-note">Horizon 速递没拉到，现在只有 ' + list.length + ' 条 ' +
          '<button class="news-inline-btn" type="button" data-news-act="retry-extra">↻ 重试</button></p>';
      } else if (!state.feedHz) {
        note = '<p class="news-note">⏳ 正在补 Horizon 速递…</p>';
      } else {
        note = extraShown > 0
          ? '<p class="news-note">第 ' + (state.feed.news.length + 1) + ' 条起来自 Horizon 每日速递（共补 ' + extraShown + ' 条），点标题看原文</p>'
          : '<p class="news-note">Horizon 速递今天暂时没有更多条目，现在共 ' + list.length + ' 条</p>';
      }
    }
    return head +
      '<ol class="news-feed">' + list.map(function (it, i) {
        var title = it.url
          ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>'
          : esc(it.title);
        var sub = it.sub ? '<small class="news-sub">' + esc(it.sub) + '</small>' : '';
        return '<li data-news-item="' + i + '"><span class="news-no">' + (i < 9 ? '0' : '') + (i + 1) + '</span>' +
          '<p>' + title + sub + '</p>' +
          '<button class="news-say" type="button" data-news-act="voice-item" data-i="' + i + '" aria-label="朗读第 ' + (i + 1) + ' 条" title="朗读这条">🔊</button></li>';
      }).join('') + '</ol>' + note +
      (state.feed.tip ? '<p class="news-tip">💬 ' + esc(state.feed.tip) + '</p>' : '');
  }

  /* 热榜：多选源 + 每源一卡同时展示（v232 从单选三页签改成多选同看） */
  function hotBoard() {
    var sel = state.hotSel;
    var chips = SOURCES.map(function (s) {
      var on = sel.indexOf(s.id) >= 0;
      return '<button class="news-tab' + (on ? ' is-active' : '') + '" type="button" ' +
        'data-news-act="hot-toggle" data-src="' + s.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        s.icon + ' ' + esc(s.name) + '</button>';
    }).join('');
    var cols = sel.map(function (id) {
      var s = SRC_MAP[id];
      if (!s) return '';
      var key = 'hot:' + id;
      var cur = state.hots[id];
      var err = state.err[key];
      var busy = state.busy[key];
      var body;
      if (!cur) {
        body = err ? emptyHtml('hot', err, id) : skHtml(8);
      } else if (!cur.list.length) {
        body = emptyHtml('hot', 'fail', id);
      } else {
        body = '<ol class="news-hot">' + cur.list.map(function (it) {
          var tl = it.url
            ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>'
            : '<span class="news-hot__t">' + esc(it.title) + '</span>';
          return '<li><span class="news-rank">' + esc(it.n) + '</span>' +
            '<div class="news-hot__main">' + tl + (it.sub ? '<em>' + esc(it.sub) + '</em>' : '') + '</div></li>';
        }).join('') + '</ol>';
      }
      var headMeta = cur && cur.at
        ? (cur.meta ? cur.meta + ' · 精选 ' + cur.list.length + ' 条' : hhmmss(cur.at) + ' 拉的')
        : (busy ? '正在拉取…' : (s.hz ? 'AI 每日精选' : '看个热闹'));
      return '<section class="news-card news-hotcard" data-hot-src="' + id + '">' +
        '<div class="news-head"><h3><span class="news-hotcard__ico">' + s.icon + '</span>' + esc(s.name) + '</h3>' +
        '<em>' + headMeta + '</em></div>' +
        body + '</section>';
    }).join('');
    return '<div class="news-board">' +
      '<div class="news-board__head">' +
        '<div class="news-head"><h2>🔥 热榜 · 多源同看</h2>' +
          '<em>点一下选源，可以同时看多家（已选 ' + sel.length + ' / ' + SOURCES.length + '）</em></div>' +
        '<div class="news-tabs news-tabs--multi">' + chips + '</div>' +
      '</div>' +
      '<div class="news-board__grid" id="newsBoardGrid">' + cols + '</div>' +
    '</div>';
  }

  function cardHtml(kind) {
    return kind === 'feed' ? feedCard() : hotBoard();
  }
  function paintCard(kind) {
    if (!rootEl) return;
    var el = rootEl.querySelector(kind === 'feed' ? '#newsFeed' : '#newsHot');
    if (!el) return;
    el.innerHTML = cardHtml(kind);
    paintStamp();
    voicePaint();                            /* 要闻重画后把高亮/按钮状态贴回去 */
  }
  function paintStamp() {
    var el = rootEl && rootEl.querySelector('#newsStamp');
    if (!el) return;
    if (!state.at) { el.textContent = '📡 来自 60s / WhatsHot / Horizon / 热摸爽 · 不存本站'; return; }
    el.textContent = '📡 来自 60s / WhatsHot / Horizon / 热摸爽 · 更新于 ' + hhmmss(state.at);
  }

  /* ---------- 交互 ---------- */
  function toggleHot(id) {
    var s = SRC_MAP[id];
    if (!s) return;
    var i = state.hotSel.indexOf(id);
    if (i >= 0) {
      if (state.hotSel.length <= 1) return;   /* 至少留一个源，不然整块空掉 */
      state.hotSel.splice(i, 1);
      paintCard('hot');
      return;
    }
    state.hotSel.push(id);
    paintCard('hot');
    var key = 'hot:' + id;
    if (!state.hots[id] && !state.busy[key]) {
      var fn = function () { return pull('hot', s.api, s.path, id, !!s.ws, !!s.hz, !!s.rm); };
      if (s.ws || s.hz || s.rm) fn(); else queue60(fn);
    }
  }

  function onClick(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-news-act]') : null;
    if (!t) return;
    if (!((rootEl && rootEl.contains(t)) || (barEl && barEl.contains(t)))) return;
    var act = t.getAttribute('data-news-act');
    if (act === 'refresh') {
      if (state.busy.feed) return;
      ensure(true);
      return;
    }
    if (act === 'retry') {
      var kind = t.getAttribute('data-kind') || '';
      if (kind === 'feed') {
        if (!state.busy.feed) queue60(function () { return pull('feed', '60s', '60s'); });
      } else if (kind === 'hot') {
        var sid = t.getAttribute('data-src') || '';
        var s = SRC_MAP[sid];
        if (s && !state.busy['hot:' + sid]) {
          var fn = function () { return pull('hot', s.api, s.path, sid, !!s.ws, !!s.hz, !!s.rm); };
          if (s.ws || s.hz || s.rm) fn(); else queue60(fn);
        }
      }
      return;
    }
    if (act === 'hot-toggle') { toggleHot(t.getAttribute('data-src')); return; }
    if (act === 'feed-cnt') {
      var n = +t.getAttribute('data-n') || 0;
      if (CNTS.indexOf(n) < 0 || n === state.cnt) return;
      if (state.voice.playing && state.voice.scope === 'all') stopVoice();   /* 整篇读着换条数：先停 */
      state.cnt = n;
      saveCnt(n);
      paintCard('feed');
      ensureExtra();
      return;
    }
    if (act === 'retry-extra') {
      if (!state.busy.feedHz) { delete state.err.feedHz; pullHzExtra(); }
      return;
    }
    if (act === 'voice-all') { voiceAll(); return; }
    if (act === 'voice-item') { voiceOne(+t.getAttribute('data-i')); return; }
    if (act === 'voice-toggle') { voiceTogglePause(); return; }
    if (act === 'voice-rate') { voiceRate(); return; }
    if (act === 'voice-stop') { stopVoice(); return; }
    if (act === 'voice-open') { voiceOpen(); return; }
    if (act === 'voice-dismiss') { voiceDismiss(); return; }
  }

  /* ---------- v244：页面开着 / 从后台切回来自动刷新 ----------
     每分钟看一眼有没有过 10 分钟；切回前台（visibilitychange）只要数据放了 ≥1 分钟就重拉。
     这样手机把网页放后台再打开、或者一直停在新闻页，热榜时间也会自己往前走，不用手点「刷新」。 */
  var staleTimer = 0;
  function checkStale(maxAge) {
    if (!rootEl) return;
    ensure(false, maxAge || TTL);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') checkStale(60 * 1000);
    });
  }

  function bind(app) {
    rootEl = app ? app.querySelector('.news-page') : null;
    if (!rootEl) return;
    if (!rootEl.__xynBound) {
      rootEl.__xynBound = true;
      rootEl.addEventListener('click', onClick);
    }
    /* 先按当前内存状态画一遍（切回本页 10 分钟内直接出，不再打扰接口），再决定要不要拉 */
    ['feed', 'hot'].forEach(paintCard);
    paintStamp();
    voicePaint();
    ensure(false);
    if (staleTimer) clearInterval(staleTimer);
    staleTimer = setInterval(function () { checkStale(TTL); }, 60 * 1000);
  }

  function leave() {
    /* v232：离开新闻页**不停播** —— 声音继续，播报条挂在 body 上跟着去别的页面；
       想停用播报条上的「停止」，回来看点播报条上的「📰 新闻」。 */
    if (staleTimer) { clearInterval(staleTimer); staleTimer = 0; }
    rootEl = null;
    voicePaint();
  }

  return { render: render, bind: bind, leave: leave };
})();
