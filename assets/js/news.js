/* =========================================================
   壹号栈 YIHAOZHAN · 今日新闻（#/news）
   ---------------------------------------------------------
   入口在导航「万物归一」里；跟 music.js / todo.js / space.js 一个规矩：
   站点自带页各自成模块，挂 window.XYNews，app.js 只负责喊 render() / bind()。

   内容从哪儿来：
     · 每日要闻（60 秒读懂世界）、历史上的今天、百度 / 微博 / 抖音热榜
     · 全部来自公开的 60s API（github.com/vikiboss/60s，MIT）
   数据放哪儿：
     · 只放在这个模块的内存变量里，刷新页面即清；**不写 localStorage、不写 IndexedDB、
       不进站点数据** —— 「新闻只是看看」，不是收藏、不是剪藏。
   怎么拉：
     · 先走同源 api/news.php?p=xxx（服务器只读转发 + 临时目录缓存 10 分钟，全站共用，
       避开 60s 按 IP 限流）；本地预览没有 PHP，404 后自动退回浏览器直连 60s（CORS 全开）。
     · 三个来源按顺序拉、中间隔 300ms，不并发；429 会等 1.5 秒重试一次。
   ========================================================= */
window.XYNews = (function () {
  'use strict';

  var SRC = 'https://60s.viki.moe/v2/';
  var TTL = 10 * 60 * 1000;                 /* 内存里的这份数据 10 分钟内复用 */
  /* 键必须跟 api/news.php 的 $NEWS_MAP 对齐（60s 那边的 baidu/hot 由 PHP 拼） */
  var HOT_API = { baidu: 'baidu', weibo: 'weibo', douyin: 'douyin' };
  var HOT_TABS = [['baidu', '百度热搜', '🔎'], ['weibo', '微博热搜', '🌤'], ['douyin', '抖音热点', '🎵']];
  var HIST_LIMIT = 6;                       /* 「历史上的今天」默认露出几条 */

  /* v231：语音播报 —— 用浏览器自带的 Web Speech API（speechSynthesis），不引第三方、不联网。
     支持情况：Chrome / Edge / Safari 桌面与安卓都有系统语音；不支持的浏览器（或无中文语音）
     点按钮只给一句提示，不影响看新闻。状态全在内存，离开页面即停。 */
  var HAS_TTS = typeof window !== 'undefined' && 'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';
  var RATES = [1, 1.25, 1.5, 0.8];          /* 语速档位：点了依次切 */
  var voiceSeq = 0;                         /* cancel 后延迟开口的防重入票号 */

  /* 全部是内存状态：不落任何本地存储 */
  var state = {
    feed: null, hist: null, hots: {}, hotTab: 'baidu',
    at: 0, busy: {}, err: {}, histOpen: false,
    voice: { list: [], i: -1, playing: false, paused: false, rate: 1, scope: '', cur: null, msg: '', msgTimer: 0 }
  };
  var rootEl = null;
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

  /* ---------- 取数 ---------- */
  /* 一个 JSON GET，带 9 秒超时；非 JSON / 非 GET 200 / 业务 code != 200 都按失败 reject */
  function fetchJson(url) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = setTimeout(function () { fin(reject, { code: 0, timeout: true }); }, 9000);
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
  function dl(url) {
    return fetchJson(url).catch(function (e) {
      if (e && e.code === 429) {
        return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return fetchJson(url); });
      }
      throw e;
    });
  }
  /* 先同源代理，失败再直连 60s */
  function loadKey(p) {
    var viaProxy = !proxyDead;
    var first = viaProxy
      ? dl('api/news.php?p=' + encodeURIComponent(p))
      : Promise.reject({ code: 405 });
    return first.then(function (d) { return d; }, function (e) {
      /* 只有「这层代理本身不存在 / 坏了」才永久降级直连（本地预览没有 PHP、404、
         返回的不是 JSON）；502 是上游一时没响应或限流 —— 这次退回直连试试，
         但不拉黑代理，下一次仍然先走它（服务器缓存命中时比直连稳得多）。 */
      if (viaProxy && e && (e.json === false || e.status === 404 || e.code === 405 || e.code === 400)) {
        proxyDead = true;
      }
      return dl(SRC + p);
    });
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
  function normHist(d) {
    d = d || {};
    var items = Array.isArray(d.items) ? d.items : [];
    return {
      date: String(d.date || ''),
      items: items.map(function (x) {
        x = x || {};
        return {
          year: String(x.year || ''),
          title: clean(x.title || ''),
          desc: clean(x.description || ''),
          link: safeUrl(x.link)
        };
      }).filter(function (x) { return x.title; })
    };
  }
  function normHot(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (x, i) {
      x = x || {};
      var sub = '';
      if (x.score_desc) sub = clean(x.score_desc);
      else if (x.hot_value || x.hot) sub = fmtNum(x.hot_value || x.hot);
      return {
        n: +x.rank || (i + 1),
        title: clean(x.title || x.name || ''),
        sub: sub,
        url: safeUrl(x.url || x.link || x.mobileUrl)
      };
    }).filter(function (x) { return x.title; }).slice(0, 30);
  }

  /* ---------- 加载 ---------- */
  function pull(kind, api, tab) {
    var key = kind === 'hot' ? 'hot:' + tab : kind;
    state.busy[key] = true;
    delete state.err[key];
    paintCard(kind);
    return loadKey(api).then(function (data) {
      state.busy[key] = false;
      if (kind === 'feed') state.feed = normFeed(data);
      else if (kind === 'hist') state.hist = normHist(data);
      else state.hots[tab] = { at: Date.now(), list: normHot(data) };
      paintCard(kind);
    }, function (e) {
      state.busy[key] = false;
      state.err[key] = (e && e.code === 429) ? 'busy' : 'fail';
      paintCard(kind);
    });
  }

  function ensure(force) {
    if (force) {
      stopVoice();                         /* 刷新重拉：正在念的旧内容先停掉 */
      state.feed = null; state.hist = null; state.hots = {};
      state.err = {}; state.busy = {}; state.at = 0; state.histOpen = false;
      if (rootEl) {
        ['feed', 'hist', 'hot'].forEach(function (k) { paintCard(k); });
      }
    }
    if (state.at && Date.now() - state.at < TTL) return;
    state.at = Date.now();
    paintStamp();
    var jobs = [];
    if (!state.feed) jobs.push(['feed', '60s']);
    var hk = 'hot:' + state.hotTab;
    if (!state.hots[state.hotTab] && !state.busy[hk] && !state.err[hk]) {
      jobs.push(['hot', HOT_API[state.hotTab], state.hotTab]);
    }
    if (!state.hist) jobs.push(['hist', 'history']);
    if (!jobs.length) return;
    /* 一条一条按顺序发（中间隔 350ms）：60s 有短时限流，一上来三个并发更容易 429 */
    var chain = Promise.resolve();
    jobs.forEach(function (j, i) {
      chain = chain.then(function () {
        if (i === 0) return pull(j[0], j[1], j[2]);
        return new Promise(function (r) { setTimeout(r, 350); }).then(function () { return pull(j[0], j[1], j[2]); });
      });
    });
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

  /* 把朗读状态同步到三处：底部播报条、页头按钮文案、要闻当前条高亮 */
  function voicePaint() {
    var v = state.voice;
    var bar = rootEl && rootEl.querySelector('#newsVoice');
    var show = !!(v.playing || v.msg);
    if (bar) {
      if (!show) {
        bar.hidden = true;
        bar.innerHTML = '';
      } else {
        bar.hidden = false;
        var label = v.playing
          ? (v.paused ? '⏸ 已暂停' : '🔊 播报中') + ' ' + (v.i + 1) + ' / ' + v.list.length
          : v.msg;
        bar.innerHTML = '<span class="news-voice__label">' + esc(label) + '</span>' +
          (v.playing
            ? '<button class="news-voice__btn" type="button" data-news-act="voice-toggle">' +
                (v.paused ? '▶ 继续' : '⏸ 暂停') + '</button>' +
              '<button class="news-voice__btn" type="button" data-news-act="voice-rate" title="切换语速">' +
                voiceRateLabel(v.rate) + '</button>' +
              '<button class="news-voice__btn" type="button" data-news-act="voice-stop">⏹ 停止</button>'
            : '<button class="news-voice__btn" type="button" data-news-act="voice-dismiss" aria-label="关闭提示">知道了</button>');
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

  /* 页头「播报要闻」：整篇顺读；正在读时再点一下 = 停 */
  function voiceAll() {
    var v = state.voice;
    if (v.playing && v.scope === 'all') { stopVoice(); return; }
    var f = state.feed;
    voiceStart(f ? f.news : [], 'all');
  }

  /* 每条右侧小喇叭：只念这一条 */
  function voiceOne(i) {
    var f = state.feed;
    if (!f || !f.news[i]) return;
    var scope = 'item:' + i;
    if (state.voice.playing && state.voice.scope === scope) { stopVoice(); return; }
    voiceStart([f.news[i]], scope);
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

  /* ---------- 渲染：整页壳 ---------- */
  function render() {
    return '<section class="page news-page">' +
      '<div class="page-head page-head--news">' +
        '<div class="page-head__main">' +
          '<span class="eyebrow">News · 今日新闻</span>' +
          '<h1>看看今天</h1>' +
          '<p>每天 60 秒的天下大事、大家正在搜的热榜，还有历史上的今天。只看看标题，点一条再去原文细读；内容直接来自网上的公开接口，本站不保存。</p>' +
        '</div>' +
        '<div class="page-head__side">' +
          '<span class="news-stamp" id="newsStamp">📡 来自 60s API · 不存本站</span>' +
          '<button class="btn btn--ghost news-refresh" type="button" data-news-act="voice-all" id="newsVoiceAll" aria-pressed="false">🔊 播报要闻</button>' +
          '<button class="btn btn--ghost news-refresh" type="button" data-news-act="refresh">↻ 刷新</button>' +
        '</div>' +
      '</div>' +
      '<div class="news-voice" id="newsVoice" hidden></div>' +
      '<div class="news-grid">' +
        '<div class="news-col">' +
          '<section class="news-card" id="newsFeed"></section>' +
          '<section class="news-card" id="newsHist"></section>' +
        '</div>' +
        '<aside class="news-col news-col--side">' +
          '<section class="news-card" id="newsHot"></section>' +
        '</aside>' +
      '</div>' +
      '<p class="news-foot">新闻标题、热榜与历史上的今天来自 <a href="https://github.com/vikiboss/60s" target="_blank" rel="noopener">60s API</a> 公开接口（MIT），本站只做展示、不在本站存储；标题与链接版权归原平台所有。</p>' +
      '</section>';
  }

  /* ---------- 渲染：三张卡片 ---------- */
  function skHtml(n) {
    var s = '';
    for (var i = 0; i < (n || 6); i++) s += '<i></i>';
    return '<div class="news-sk">' + s + '</div>';
  }
  function emptyHtml(kind, err) {
    var busy = err === 'busy';
    return '<div class="news-empty"><b>' + (busy ? '⏳' : '📡') + '</b>' +
      '<p>' + (busy
        ? '新闻接口有点忙（它按 IP 限流），等几秒再拉一次就好。'
        : '没拉到内容，可能是网络或接口临时抽风。') + '</p>' +
      '<button class="news-more" type="button" data-news-act="retry" data-kind="' + kind + '">↻ 再试一次</button></div>';
  }

  function feedCard() {
    var err = state.err.feed;
    var head = '<div class="news-head"><h2>📰 今日要闻</h2>' +
      (state.feed && state.feed.date
        ? '<em>' + esc(state.feed.date) + (state.feed.week ? ' · ' + esc(state.feed.week) : '') +
          (state.feed.lunar ? ' · ' + esc(state.feed.lunar) : '') + '</em>' +
          (state.feed.link ? '<a class="news-src" href="' + esc(state.feed.link) + '" target="_blank" rel="noopener">原文 ↗</a>' : '')
        : '<em>每天 60 秒读懂世界</em>') + '</div>';
    if (!state.feed) {
      if (err) return head + emptyHtml('feed', err);
      return head.replace('<em>每天 60 秒读懂世界</em>', '<em>正在拉取…</em>') + skHtml(8);
    }
    if (!state.feed.news.length) return head + emptyHtml('feed', 'fail');
    return head +
      '<ol class="news-feed">' + state.feed.news.map(function (t, i) {
        return '<li data-news-item="' + i + '"><span class="news-no">' + (i < 9 ? '0' : '') + (i + 1) + '</span><p>' + esc(t) + '</p>' +
          '<button class="news-say" type="button" data-news-act="voice-item" data-i="' + i + '" aria-label="朗读第 ' + (i + 1) + ' 条" title="朗读这条">🔊</button></li>';
      }).join('') + '</ol>' +
      (state.feed.tip ? '<p class="news-tip">💬 ' + esc(state.feed.tip) + '</p>' : '');
  }

  function histCard() {
    var err = state.err.hist;
    var head = '<div class="news-head"><h2>🕰 历史上的今天</h2>' +
      '<em>' + (state.hist && state.hist.date ? esc(state.hist.date) + ' · 奇闻与旧事' : '翻翻旧日历') + '</em></div>';
    if (!state.hist) return head + (err ? emptyHtml('hist', err) : skHtml(5));
    if (!state.hist.items.length) return head + emptyHtml('hist', 'fail');
    var list = state.hist.items;
    var open = state.histOpen;
    var shown = open ? list : list.slice(0, HIST_LIMIT);
    return head +
      '<ol class="news-hist">' + shown.map(function (it) {
        var t = it.link
          ? '<a class="news-hist__t" href="' + esc(it.link) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>'
          : '<span class="news-hist__t">' + esc(it.title) + '</span>';
        return '<li><span class="news-year">' + esc(it.year || '—') + '</span>' +
          '<div class="news-hist__body' + (open ? ' is-open' : '') + '">' + t +
          (it.desc ? '<p class="news-hist__d">' + esc(it.desc) + '</p>' : '') + '</div></li>';
      }).join('') + '</ol>' +
      (list.length > HIST_LIMIT
        ? '<button class="news-more" type="button" data-news-act="hist-more">' +
          (open ? '收起，只看前 ' + HIST_LIMIT + ' 条' : '展开全部 ' + list.length + ' 条') + '</button>'
        : '');
  }

  function hotCard() {
    var tab = state.hotTab;
    var key = 'hot:' + tab;
    var err = state.err[key];
    var cur = state.hots[tab];
    var tabsHtml = '<div class="news-tabs">' + HOT_TABS.map(function (t) {
      return '<button class="news-tab' + (t[0] === tab ? ' is-active' : '') + '" type="button" ' +
        'data-news-act="hot-tab" data-tab="' + t[0] + '">' + t[2] + ' ' + t[1] + '</button>';
    }).join('') + '</div>';
    var head = '<div class="news-head"><h2>🔥 热搜榜</h2>' +
      (cur && cur.at ? '<em>看个热闹 · ' + hhmmss(cur.at) + ' 拉的</em>' : '<em>大家正在搜什么</em>') + '</div>';
    if (!cur) return head + tabsHtml + (err ? emptyHtml('hot', err) : skHtml(8));
    if (!cur.list.length) return head + tabsHtml + emptyHtml('hot', 'fail');
    return head + tabsHtml +
      '<ol class="news-hot">' + cur.list.map(function (it) {
        var tl = it.url
          ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>'
          : '<span class="news-hot__t">' + esc(it.title) + '</span>';
        return '<li><span class="news-rank">' + esc(it.n) + '</span>' +
          '<div class="news-hot__main">' + tl + (it.sub ? '<em>' + esc(it.sub) + '</em>' : '') + '</div></li>';
      }).join('') + '</ol>';
  }

  function cardHtml(kind) {
    return kind === 'feed' ? feedCard() : kind === 'hist' ? histCard() : hotCard();
  }
  function paintCard(kind) {
    if (!rootEl) return;
    var el = rootEl.querySelector(kind === 'feed' ? '#newsFeed' : kind === 'hist' ? '#newsHist' : '#newsHot');
    if (!el) return;
    el.innerHTML = cardHtml(kind);
    paintStamp();
    voicePaint();                            /* 要闻重画后把高亮/按钮状态贴回去 */
  }
  function paintStamp() {
    var el = rootEl && rootEl.querySelector('#newsStamp');
    if (!el) return;
    if (!state.at) { el.textContent = '📡 来自 60s API · 不存本站'; return; }
    el.textContent = '📡 来自 60s API · 更新于 ' + hhmmss(state.at);
  }

  /* ---------- 交互 ---------- */
  function switchHot(tab) {
    if (tab === state.hotTab || !HOT_API[tab]) return;
    state.hotTab = tab;
    paintCard('hot');
    var c = state.hots[tab];
    if (c && c.at && Date.now() - c.at < TTL) return;
    if (state.busy['hot:' + tab]) return;
    pull('hot', HOT_API[tab], tab);
  }

  function onClick(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-news-act]') : null;
    if (!t || !rootEl || !rootEl.contains(t)) return;
    var act = t.getAttribute('data-news-act');
    if (act === 'refresh') {
      if (state.busy.feed || state.busy.hist || state.busy['hot:' + state.hotTab]) return;
      ensure(true);
      return;
    }
    if (act === 'retry') {
      var kind = t.getAttribute('data-kind') || '';
      if (kind === 'feed' || kind === 'hist') {
        if (!state.busy[kind]) pull(kind, kind === 'feed' ? '60s' : 'history');
      } else if (kind === 'hot') {
        var tb = state.hotTab;
        if (!state.busy['hot:' + tb]) pull('hot', HOT_API[tb], tb);
      }
      return;
    }
    if (act === 'hot-tab') { switchHot(t.getAttribute('data-tab')); return; }
    if (act === 'hist-more') { state.histOpen = !state.histOpen; paintCard('hist'); return; }
    if (act === 'voice-all') { voiceAll(); return; }
    if (act === 'voice-item') { voiceOne(+t.getAttribute('data-i')); return; }
    if (act === 'voice-toggle') { voiceTogglePause(); return; }
    if (act === 'voice-rate') { voiceRate(); return; }
    if (act === 'voice-stop') { stopVoice(); return; }
    if (act === 'voice-dismiss') { voiceDismiss(); return; }
  }

  function bind(app) {
    rootEl = app ? app.querySelector('.news-page') : null;
    if (!rootEl) return;
    if (!rootEl.__xynBound) {
      rootEl.__xynBound = true;
      rootEl.addEventListener('click', onClick);
    }
    /* 先按当前内存状态画一遍（切回本页 10 分钟内直接出，不再打扰接口），再决定要不要拉 */
    ['feed', 'hist', 'hot'].forEach(paintCard);
    paintStamp();
    voicePaint();
    ensure(false);
  }

  function leave() {
    /* 离开页面立刻停掉朗读：声音不该跟着人跑到别的页 */
    stopVoice();
    /* 只断引用：state 留着（10 分钟内回来不重拉）；没有定时器、没有连接要收 */
    rootEl = null;
  }

  return { render: render, bind: bind, leave: leave };
})();
