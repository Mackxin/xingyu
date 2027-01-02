/* =========================================================================
   壹号栈 · 后台管理面板（路由 #/admin）
   纯前端实现：改动都写进本机 localStorage。
     · 外观类 → 实时生效（只有你自己看得到）
     · 内容类 → 存成草稿，导出 site.json 并同步后才对所有人生效
   ========================================================================= */
(function () {
  'use strict';

  var Store = window.XYStore;
  var MD = window.XYMarkdown || null;
  var MAX = Store.MAX_LINKS;
  /* v169：sites / feed / posts 三个内容面板回来了。改的东西进「草稿」
     （xingyu.draft.v1，只有后台读），要导出 site.json 并同步才上线 ——
     前台永远只读 site-data.js，不会再出现「本机一套、线上一套」。 */
  var TABS = [
    { id: 'dash',     label: '首页',     icon: '🏠',
      hint: '后台总览：站点数据、访问趋势、最近更新与快捷入口' },
    { id: 'sites',    label: '导航',     icon: '🗂', badge: 'adminTabSitesN',
      hint: '分类与站点。改完先存草稿，导出 site.json 再同步才上线' },
    { id: 'feed',     label: '分享',     icon: '📰', badge: 'adminTabFeedN',
      hint: '按日期发一条，前台「分享」页按时间线排' },
    { id: 'posts',    label: '文章',     icon: '✍️', badge: 'adminTabPostsN',
      hint: 'Markdown 写作 + 实时预览，也能批量导入 .md' },
    { id: 'dupes',    label: '查重',     icon: '🧹',
      hint: '把导航和分享里重复的条目找出来，你点头之后才删' },
    { id: 'backup',   label: '发布上线', icon: '💾',
      hint: '本机预览里点一下就能上线；别处用导出 site.json 再同步' },
    { id: 'space',    label: '数据',     icon: '🗄',
      hint: '私人数据总览与备份恢复（收集箱、笔记、待办、剪藏、附件）；只存本机 IndexedDB，不进公开仓库' },
    { id: 'visit',    label: '访问',     icon: '📈',
      hint: '自建访客统计：每日 PV/UV、热门页面、来源、设备档（独立密码锁着，不是后台口令）' },
    { id: 'home',     label: '首页内容', icon: '🏠',
      hint: '标语、统计、入口卡、今日精选、关于页、赞助位' },
    { id: 'ad',       label: '广告',     icon: '📣',
      hint: '分享页顶部那条广告横幅：一张图 + 文案 + 跳转链接，可随时开关' },
    { id: 'look',     label: '主题',     icon: '🎨',
      hint: '配色、极光强度、圆角、密度、正文字号行高' },
    { id: 'site',     label: '站点信息', icon: '🌌',
      hint: '站名、标语、建站日期、Logo、分享卡片图' },
    { id: 'links',    label: '自定义链接', icon: '🔗', badge: 'adminTabLinksN',
      hint: '顶栏和页脚那种自己加的链接' },
    { id: 'security', label: '口令',       icon: '🔐',
      hint: '纯前端门禁，只防误入，不是真安全' },
    { id: 'guide',    label: '手册 / 参数', icon: '📖',
      hint: '怎么用、快捷键、后台每个面板管什么、技术参数' }
  ];

  /* 按「内容 / 外观 / 系统」分组 —— 跟改东西时的想法走，不是按代码顺序 */
  var TAB_GROUPS = [
    { name: '总览', ids: ['dash', 'visit'] },
    { name: '内容', ids: ['sites', 'feed', 'posts', 'dupes'] },
    { name: '外观', ids: ['home', 'ad', 'look', 'site', 'links'] },
    { name: '系统', ids: ['backup', 'space', 'security', 'guide'] }
  ];
  function tabMeta(id) {
    for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) return TABS[i];
    return TABS[0];
  }

  var tab = 'dash';
  var openCats = {};        // 展开的分类（按 id 记）
  var firstRun = true;
  var siteQuery = '';       // 站点数据搜索词
  var postQuery = '';       // 文章搜索词
  var editing = null;       // 正在编辑的文章：{ id, isNew }
  var savedId = '';         // 刚保存完的文章，列表里高亮一下
  var feedQuery = '';       // 分享搜索词
  var feedEditing = null;   // 正在编辑的分享：{ idx, isNew }
  var armed = null;         // 两步删除的“已待确认”状态
  var presetRenaming = '';  // 正在改名的配色预设 id（空 = 没在改名）
  /* 后台 v2 仪表盘（分支 feat/admin-dashboard）：版本 / 更新记录的异步结果 */
  var dashAppVer = null;    // api/app-version.json
  var dashChangelog = null; // data/changelog.json
  var dashLoading = { ver: false, cl: false };

  /* ---------- 小工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, a); }, ms);
    };
  }
  function app() { return window.XY_APP || {}; }
  function toast(m) { if (app().toast) app().toast(m); }
  /* 现在是「本地预览」吗（有本机发布通道）—— 提示文案要分两种说法 */
  function inPreviewOnce() { return !!(Store.previewOrigin && Store.previewOrigin()); }
  function applyChrome() { if (app().applyChrome) app().applyChrome(); }

  function armKey(kind, ci, li) { return kind + ':' + ci + ':' + li; }
  function armedNow(kind, ci, li) {
    return !!(armed && armed.k === armKey(kind, ci, li) && (Date.now() - armed.t) < 4000);
  }
  function arm(kind, ci, li) { armed = { k: armKey(kind, ci, li), t: Date.now() }; }

  /* ---------- 数据读写 ---------- */
  function cats() { return Store.dataAll(); }
  function mutate(fn) {
    var list = cats();
    fn(list);
    Store.setData(list);   // 写进草稿 + 触发 xy:data；前台不读草稿，要导出同步才上线
    return list;
  }
  function counts(list) {
    list = list || cats();
    var n = 0;
    list.forEach(function (c) { n += (c.links || []).length; });
    return { cats: list.length, links: n };
  }
  function newCatId() {
    return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  /* ---------- 未保存改动（v142） ----------
     「改过没有」不去维护一个 hasChanges 标志位，而是拿当前表单值和「打开时拍的快照」比。
     标志位只要漏清一次就会永远卡在 true（保存完还弹提醒），漏设一次就永远不提醒；
     直接比值永远等于真实状态。参考的是常见 settings/admin 面板的 dirty-compare 做法。 */
  function formSnapshot(box) {
    var arr = [];
    box.querySelectorAll('input, textarea, select').forEach(function (el) {
      if (el.type === 'checkbox' || el.type === 'radio') arr.push(el.checked ? '1' : '0');
      else arr.push(String(el.value).replace(/\s+/g, ' ').trim());
    });
    return arr.join('\u0001');
  }
  function markFormClean(box) {
    if (box) box.__clean = formSnapshot(box);
  }
  function formDirty(box) {
    return !!(box && box.__clean !== undefined && box.__clean !== formSnapshot(box));
  }
  /* 当前正打开着的编辑器（分享就地展开那一格 / 文章编辑器）；没开着就返回 null */
  function editingBox() {
    var body = document.getElementById('adminBody');
    if (!body) return null;
    return body.querySelector('.post-admin-row.is-editing') || body.querySelector('.post-editor');
  }
  /* 有没保存的改动就先问一句，确认了才执行 after */
  function guardUnsaved(after) {
    var box = editingBox();
    if (!box || !formDirty(box)) { after(); return; }
    askConfirm({
      title: '还有没保存的改动',
      desc: '现在离开，刚填的内容就没了。<br>想留着就点「继续编辑」，回去按 <b>⌘S</b> 保存。',
      icon: '✏️', ok: '丢弃改动', cancel: '继续编辑'
    }, after);
  }

  /* 内联校验（v142）：错误就贴在字段下面，红框标出来并把光标放进去。
     以前是弹一句 toast 就没了 —— 表单长的时候人根本不知道该改哪一格。 */
  function fieldError(scope, sel, msg) {
    var el = scope.querySelector(sel);
    if (!el) return false;
    var wrap = el.closest('.admin-field') || el.parentElement;
    wrap.classList.add('is-invalid');
    var tip = wrap.querySelector('.admin-field__err');
    if (!tip) {
      tip = document.createElement('span');
      tip.className = 'admin-field__err';
      wrap.appendChild(tip);
    }
    tip.textContent = msg;
    try { wrap.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    try { el.focus({ preventScroll: true }); } catch (e2) { try { el.focus(); } catch (e3) {} }
    return true;
  }
  function clearFieldError(scope) {
    if (!scope) return;
    scope.querySelectorAll('.admin-field.is-invalid').forEach(function (w) {
      w.classList.remove('is-invalid');
      var t = w.querySelector('.admin-field__err');
      if (t) t.parentNode.removeChild(t);
    });
  }

  /* ⌘S / Ctrl+S 保存当前表单：只认带 data-save-primary 的那颗保存按钮，
     不去猜「面板里第一颗主按钮」，免得不小心点到「新增」之类的。 */
  function bindShellKeys() {
    if (bindShellKeys.done) return;
    bindShellKeys.done = true;
    document.addEventListener('keydown', function (e) {
      if (!Store.isUnlocked()) return;
      if (!/^#\/admin(\/|$)/.test(location.hash || '')) return;
      if (e.metaKey || e.ctrlKey) {
        if (e.key === 's' || e.key === 'S') {
          var btn = document.querySelector('#adminBody [data-save-primary]');
          if (btn) { e.preventDefault(); btn.click(); }
        }
        return;
      }
      if (e.key === 'Escape') {
        if (document.getElementById('confirmMask')) return;   // 确认框自己处理
        var box = editingBox();
        if (!box) return;
        var cancel = box.querySelector('#feedCancel, #postCancel');
        if (cancel) { e.preventDefault(); cancel.click(); }
      }
    });
  }

  /* ======================= 后台 v2：外壳与仪表盘 ======================= */
  var ICO = {
    menu: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 4.5h12M3 9h12M3 13.5h12"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg>',
    bell: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5V8a5 5 0 0 1 10 0v4.5l1.3 1.4H2.7L4 12.5Z"/><path d="M7.4 15.6a1.4 1.4 0 0 0 3.2 0"/></svg>',
    moon: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 10.5A6.2 6.2 0 0 1 7.5 3 6.2 6.2 0 1 0 15 10.5Z"/></svg>',
    refresh: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6.5A6 6 0 1 0 15 9"/><path d="M14.8 3.2v3.6h-3.6"/></svg>',
    home: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 8.2 9 3l6.2 5.2"/><path d="M4.6 7.6V15h8.8V7.6"/></svg>'
  };
  var HERO_ART = '<svg viewBox="0 0 420 170" preserveAspectRatio="xMaxYMid slice">' +
    '<defs><linearGradient id="admHb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5aa0ff" stop-opacity=".55"/><stop offset="1" stop-color="#9d7bff" stop-opacity=".35"/></linearGradient>' +
    '<linearGradient id="admHg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#dbe9ff" stop-opacity=".55"/></linearGradient></defs>' +
    '<circle cx="320" cy="80" r="78" fill="url(#admHb)" opacity=".5"/>' +
    '<circle cx="330" cy="76" r="112" fill="none" stroke="#7fb0ff" stroke-opacity=".35" stroke-dasharray="3 7"/>' +
    '<g><rect x="214" y="28" width="150" height="96" rx="14" fill="url(#admHg)" stroke="#cfe0ff"/>' +
    '<rect x="228" y="42" width="46" height="6" rx="3" fill="#7aa6ee" opacity=".8"/><rect x="228" y="54" width="92" height="4" rx="2" fill="#b9ceef"/>' +
    '<g fill="#4c86f5"><rect x="230" y="92" width="9" height="18" rx="3" opacity=".55"/><rect x="245" y="82" width="9" height="28" rx="3" opacity=".7"/><rect x="260" y="88" width="9" height="22" rx="3" opacity=".6"/><rect x="275" y="72" width="9" height="38" rx="3" opacity=".85"/><rect x="290" y="64" width="9" height="46" rx="3"/><rect x="305" y="78" width="9" height="32" rx="3" opacity=".75"/></g>' +
    '<path d="M230 76 L252 68 L268 72 L286 58 L306 52 L326 58 L344 46" fill="none" stroke="#33c3ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>' +
    '<g opacity=".95"><rect x="120" y="78" width="104" height="58" rx="12" fill="#fff" fill-opacity=".78" stroke="#d5e3fd"/><circle cx="144" cy="98" r="9" fill="#8a63f4" opacity=".85"/><rect x="160" y="92" width="46" height="5" rx="2.5" fill="#9fb6dd"/><rect x="160" y="102" width="30" height="4" rx="2" fill="#c6d6f1"/><rect x="132" y="118" width="76" height="6" rx="3" fill="#d3e1f8"/><rect x="132" y="118" width="48" height="6" rx="3" fill="#4c86f5"/></g>' +
    '<g opacity=".9"><rect x="90" y="24" width="70" height="40" rx="11" fill="#fff" fill-opacity=".66" stroke="#d5e3fd"/><circle cx="108" cy="44" r="7.5" fill="#22b573" opacity=".9"/><rect x="121" y="40" width="28" height="4" rx="2" fill="#a9bee2"/><rect x="121" y="48" width="18" height="3.5" rx="1.75" fill="#c9d9f3"/></g>' +
    '<circle cx="182" cy="46" r="3" fill="#5aa0ff" opacity=".7"/><circle cx="372" cy="132" r="4" fill="#9d7bff" opacity=".6"/><circle cx="204" cy="140" r="2.5" fill="#33c3ff" opacity=".8"/></svg>';

  /* 后台样式只在进后台时加载，不影响前台访客 */
  function ensureAdminCss() {
    if (document.getElementById('admCss')) return;
    var v = '245';
    try {
      var sc = document.querySelector('script[src*="app.js?v="]');
      var m = sc && /[?&]v=([\w.]+)/.exec(sc.getAttribute('src') || '');
      if (m) v = m[1];
    } catch (e) {}
    var l = document.createElement('link');
    l.id = 'admCss'; l.rel = 'stylesheet'; l.href = 'assets/css/admin-v2.css?v=' + v;
    document.head.appendChild(l);
  }
  function sideCollapsed() {
    try { return localStorage.getItem('xingyu.adm.side') === 'min'; } catch (e) { return false; }
  }
  function p2n(n) { return (n < 10 ? '0' : '') + n; }
  function fmtN(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function pct1(a, total) { return total > 0 ? (Math.round(a / total * 1000) / 10).toFixed(1) + '%' : '0%'; }

  /* ======================= 渲染 ======================= */
  function render() {
    ensureAdminCss();
    if (!Store.isUnlocked()) return lockHtml();
    bindExportDelegates();
    /* v142：面板名进地址栏了（#/admin/feed），刷新/后退都停在同一面板。
       地址里没带就沿用内存里的 tab（第一次进来是仪表盘「首页」）。 */
    var fromHash = app().adminTab ? app().adminTab() : '';
    if (fromHash && tabMeta(fromHash).id === fromHash) tab = fromHash;
    if (firstRun) {
      firstRun = false;
      var list = cats();
      if (list.length) openCats[list[0].id] = true;
    }
    var meta = tabMeta(tab);
    var isDash = tab === 'dash';
    return '<div class="adm' + (sideCollapsed() ? ' is-collapsed' : '') + '">' +
        sideHtml() +
        '<div class="adm-main">' +
          topbarHtml(meta) +
          '<div class="adm-page">' +
            '<div class="adm-head" id="adminHead"' + (isDash ? ' style="display:none"' : '') + '>' + (isDash ? '' : headHtml()) + '</div>' +
            '<div class="adm-body" id="adminBody">' + panelHtml() + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* 顶栏：面包屑 + 面板搜索 + 主题/刷新/回前台 */
  function topbarHtml(meta) {
    return '<header class="adm-top">' +
      '<button class="adm-hamb" id="admMenu" type="button" title="收起 / 展开侧栏" aria-label="收起或展开侧栏">' + ICO.menu + '</button>' +
      '<div class="adm-crumb">管理台&nbsp;/&nbsp;<b id="crumbNow">' + esc(meta.label) + '</b></div>' +
      '<label class="adm-search">' + ICO.search +
        '<input id="admSearch" type="search" placeholder="搜索面板…（回车直达）" autocomplete="off" aria-label="搜索后台面板" />' +
      '</label>' +
      '<div class="adm-topacts">' +
        '<button class="adm-iconbtn" type="button" data-goto-tab="dash" title="总览与公告" aria-label="总览与公告">' + ICO.bell + '<span class="dot"></span></button>' +
        '<button class="adm-iconbtn" id="admTheme" type="button" title="切换主题" aria-label="切换主题">' + ICO.moon + '</button>' +
        '<button class="adm-iconbtn" id="admRefresh" type="button" title="刷新后台" aria-label="刷新后台">' + ICO.refresh + '</button>' +
        '<a class="adm-iconbtn" href="#/home" title="回前台" aria-label="回前台">' + ICO.home + '</a>' +
        '<div class="adm-who"><span class="av">管</span><div><b>管理员</b><span>壹号栈</span></div></div>' +
      '</div>' +
    '</header>';
  }

  /* 最近动态：草稿 / 上次发布 / 脚本版本 / App 版本（版本异步到了会重绘这一段） */
  function recentHtml(draft, hist, builtAt) {
    draft = draft || Store.draftInfo();
    hist = hist || pubHistGet();
    if (builtAt == null) builtAt = (window.SITE_DATA && window.SITE_DATA.builtAt) || '—';
    var out = '';
    out += '<li data-goto-tab="backup"><span class="box o">📝</span><span class="tx">' +
      (draft.any ? ('草稿里有改动：' + esc(draft.text)) : '草稿待发布：0 条') +
      '<small>' + (draft.any ? '还没发布到线上，点这里去发布' : '后台改动要导出同步才上线') + '</small></span><span class="go">›</span></li>';
    if (hist.length) {
      var r0 = hist[0], c0 = r0.counts || {};
      out += '<li data-goto-tab="backup"><span class="box b">🚀</span><span class="tx">上次发布：' + esc(pubHistWhen(r0.t)) +
        '<small>链接 ' + (c0.links || 0) + ' · 分享 ' + (c0.feed || 0) + ' · 文章 ' + (c0.posts || 0) +
        (r0.warn ? ' · ' + r0.warn + ' 处待补' : '') + '</small></span><span class="go">›</span></li>';
    }
    out += '<li data-goto-tab="backup"><span class="box b">🧩</span><span class="tx">站点脚本 ' + esc(cacheVer()) +
      '<small>内容烘焙 ' + esc(builtAt) + '</small></span><span class="go">›</span></li>';
    if (dashAppVer) {
      out += '<li data-goto-tab="backup"><span class="box v">📱</span><span class="tx">App ' + esc(dashAppVer.versionName) +
        '（versionCode ' + esc(String(dashAppVer.versionCode)) + '）<small>' +
        esc(dashAppVer.updated || '') + ' 发布' + (dashAppVer.size ? ' · ' + Math.round(dashAppVer.size / 1024) + ' KB' : '') +
        '</small></span><span class="go">›</span></li>';
    }
    return out;
  }

  /* 仪表盘：问候 + KPI + 访问趋势 / 内容构成 / 系统公告 + 最近动态 / 快捷入口 / 内容概览 */
  function dashHtml() {
    var d = counts();
    var feedN = Store.feedAll().length;
    var postN = Store.postsAll().length;
    var linkN = Store.allLinks().length;
    var total = d.links + feedN + postN;
    var now = new Date();
    var hour = now.getHours();
    var greet = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    var wd = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()];
    var dateLine = now.getFullYear() + '-' + p2n(now.getMonth() + 1) + '-' + p2n(now.getDate()) + ' · ' + wd;
    var draft = Store.draftInfo();
    var hist = pubHistGet();
    var builtAt = (window.SITE_DATA && window.SITE_DATA.builtAt) || '—';

    var appVal = dashAppVer ? esc(dashAppVer.versionName) : '…';
    var appSub = dashAppVer
      ? ('code ' + esc(String(dashAppVer.versionCode)) + (dashAppVer.updated ? ' · ' + esc(String(dashAppVer.updated).slice(5)) + ' 发布' : ''))
      : '正在读取版本信息…';

    /* 环形：内容构成（真实数字） */
    var C = 2 * Math.PI * 52;
    var segs = [
      { n: d.links, c: '#3f7cf6' }, { n: feedN, c: '#22b573' }, { n: postN, c: '#f59a1e' }
    ];
    var off = 0, arcs = '';
    segs.forEach(function (sg) {
      if (!total || !sg.n) return;
      var len = sg.n / total * C;
      arcs += '<circle cx="66" cy="66" r="52" fill="none" stroke="' + sg.c + '" stroke-width="16" stroke-dasharray="' +
        len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) +
        '" transform="rotate(-90 66 66)"/>';
      off += len;
    });

    /* 内容概览：进度条按真实比例 */
    function barW(v, base) { return Math.min(100, Math.max(3, Math.round(v / Math.max(1, base) * 100))) + '%'; }
    var ovRows =
      '<li><span>导航站点</span><span class="adm-ov__track"><i style="width:100%;background:linear-gradient(90deg,#4b8bff,#2b63f0)"></i></span><b>' + fmtN(d.links) + '</b></li>' +
      '<li><span>分享条目</span><span class="adm-ov__track"><i style="width:' + barW(feedN, d.links) + ';background:linear-gradient(90deg,#34d399,#16a570)"></i></span><b>' + fmtN(feedN) + '</b></li>' +
      '<li><span>文章</span><span class="adm-ov__track"><i style="width:' + barW(postN, d.links) + ';background:linear-gradient(90deg,#a78bfa,#7c4df0)"></i></span><b>' + fmtN(postN) + '</b></li>' +
      '<li><span>分类</span><span class="adm-ov__track"><i style="width:' + barW(d.cats, d.links) + ';background:linear-gradient(90deg,#38bdf8,#0ea5e9)"></i></span><b>' + fmtN(d.cats) + '</b></li>' +
      '<li><span>自定义链接</span><span class="adm-ov__track"><i style="width:' + barW(linkN, MAX) + ';background:linear-gradient(90deg,#fb7185,#e5486a)"></i></span><b>' + linkN + '/' + MAX + '</b></li>' +
      '<li><span>App 版本</span><span class="adm-ov__track"><i id="dashOvAppBar" style="width:' + (dashAppVer ? Math.min(100, Math.max(6, dashAppVer.versionCode || 0)) : 0) + '%;background:linear-gradient(90deg,#fbb73c,#f28a12)"></i></span><b id="dashOvApp">' + appVal + '</b></li>';

    /* 最近动态（全真实）：草稿 / 上次发布 / 脚本版本 / App 版本 */
    var recent = recentHtml(draft, hist, builtAt);

    /* 快捷入口 */
    var quicks = [
      ['backup', '🚀', 'b', '发布上线'], ['sites', '🗂', 'c', '导航管理'], ['feed', '📰', 'g', '分享管理'],
      ['posts', '✍️', 'v', '文章'], ['visit', '📈', 'o', '访问统计'], ['look', '🎨', 'r', '主题'],
      ['home', '🏡', 'b', '首页内容'], ['space', '🗄', 'c', '数据备份'], ['guide', '📖', 'g', '手册']
    ].map(function (q) {
      return '<a class="adm-q" href="#/admin/' + q[0] + '" data-goto-tab="' + q[0] + '"><span class="qi ' + q[2] + '">' + q[1] + '</span><span>' + esc(q[3]) + '</span></a>';
    }).join('');

    return '<div class="adm-dash" id="admDash">' +
      /* 问候 */
      '<section class="adm-hero">' +
        '<div><h1>' + greet + '，管理员 👋</h1>' +
        '<p>欢迎使用壹号栈管理后台，管理站点内容、外观与数据。</p>' +
        '<span class="date">' + dateLine + '</span></div>' +
        '<div class="adm-hero-art" aria-hidden="true">' + HERO_ART + '</div>' +
      '</section>' +
      /* KPI */
      '<section class="adm-kpis">' +
        '<div class="adm-kpi"><div class="adm-kpi__ic b">🗂</div><div><small>站点总数</small><b>' + fmtN(d.links) + '</b><span class="delta">' + fmtN(d.cats) + ' 个分类</span></div></div>' +
        '<div class="adm-kpi"><div class="adm-kpi__ic g">📰</div><div><small>分享条目</small><b>' + fmtN(feedN) + '</b><span class="delta">时间线按日期排</span></div></div>' +
        '<div class="adm-kpi"><div class="adm-kpi__ic v">✍️</div><div><small>文章</small><b>' + fmtN(postN) + '</b><span class="delta">Markdown 正文 · 实时预览</span></div></div>' +
        '<div class="adm-kpi"><div class="adm-kpi__ic o">📱</div><div><small>App 最新版</small><b id="dashAppVer">' + appVal + '</b><span class="delta" id="dashAppVerSub">' + appSub + '</span></div></div>' +
      '</section>' +
      /* 趋势 + 构成 + 公告 */
      '<section class="adm-row adm-row--a">' +
        '<div class="adm-card adm-trend">' +
          '<h3><span class="bar"></span>访问趋势<span class="more" id="admTrendMore">近 30 天</span></h3>' +
          '<div id="admTrendBody"><p class="adm-trend__sub" style="padding:24px 0;text-align:center">正在读取访问统计…</p></div>' +
        '</div>' +
        '<div class="adm-card">' +
          '<h3><span class="bar"></span>内容构成</h3>' +
          '<div class="adm-donut">' +
            '<svg viewBox="0 0 132 132" aria-hidden="true">' +
              '<circle cx="66" cy="66" r="52" fill="none" style="stroke:var(--adm-line)" stroke-width="16"/>' + arcs +
              '<text x="66" y="62" text-anchor="middle" font-size="21" font-weight="700" style="fill:var(--adm-ink)">' + fmtN(total) + '</text>' +
              '<text x="66" y="78" text-anchor="middle" font-size="10.5" style="fill:var(--adm-mute)">内容总数</text>' +
            '</svg>' +
            '<ul>' +
              '<li><i style="background:#3f7cf6"></i>导航站点<b>' + pct1(d.links, total) + '</b></li>' +
              '<li><i style="background:#22b573"></i>分享条目<b>' + pct1(feedN, total) + '</b></li>' +
              '<li><i style="background:#f59a1e"></i>文章<b>' + pct1(postN, total) + '</b></li>' +
              '<li><i style="background:#cfdcf2"></i>合计<b>' + fmtN(total) + ' 条</b></li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="adm-card adm-notice">' +
          '<h3><span class="bar"></span>系统公告<span class="more" data-goto-tab="guide">手册 ›</span></h3>' +
          '<ul class="adm-list" id="admNotices"><li><span class="tx">正在读取更新记录…</span></li></ul>' +
        '</div>' +
      '</section>' +
      /* 最近动态 + 快捷入口 + 概览 */
      '<section class="adm-row adm-row--b">' +
        '<div class="adm-card adm-todo">' +
          '<h3><span class="bar"></span>最近动态<span class="more" data-goto-tab="backup">发布记录 ›</span></h3>' +
          '<ul class="adm-list" id="admRecent">' + recent + '</ul>' +
        '</div>' +
        '<div class="adm-card adm-quick">' +
          '<h3><span class="bar"></span>快捷入口</h3>' +
          '<div class="grid">' + quicks + '</div>' +
        '</div>' +
        '<div class="adm-card adm-ov">' +
          '<h3><span class="bar"></span>内容概览</h3>' +
          '<ul>' + ovRows + '</ul>' +
        '</div>' +
      '</section>' +
      '<div class="adm-foot">' +
        '<span>后台仪表盘 · 数字取自本机站点数据与线上版本文件，访问趋势需解锁访问统计</span>' +
        '<span>内容烘焙 <code>' + esc(builtAt) + '</code> · 脚本 <code>' + esc(cacheVer()) + '</code></span>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 仪表盘异步数据 ---------- */
  function getJsonTry(url, cb) {
    try {
      var x = new XMLHttpRequest();
      x.open('GET', url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now(), true);
      x.timeout = 12000;
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        if (x.status === 200) {
          try { cb(null, JSON.parse(x.responseText)); return; } catch (e) {}
        }
        cb(new Error('HTTP ' + (x.status || 'timeout')), null);
      };
      x.send();
    } catch (e) { cb(e, null); }
  }
  function paintDashVer(root) {
    var v = dashAppVer;
    var side = root.querySelector('#admAppVer');
    if (side) side.textContent = v ? (v.versionName + '(' + v.versionCode + ')') : '—';
    var k = root.querySelector('#dashAppVer');
    if (k) k.textContent = v ? v.versionName : '—';
    var ks = root.querySelector('#dashAppVerSub');
    if (ks) ks.textContent = v ? ('code ' + v.versionCode + (v.updated ? ' · ' + String(v.updated).slice(5) + ' 发布' : '')) : '没读到版本信息';
    var ov = root.querySelector('#dashOvApp');
    if (ov) ov.textContent = v ? v.versionName : '—';
    var ovBar = root.querySelector('#dashOvAppBar');
    if (ovBar) ovBar.style.width = v ? Math.min(100, Math.max(6, v.versionCode || 0)) + '%' : '0%';
    var rec = root.querySelector('#admRecent');
    if (rec) rec.innerHTML = recentHtml();
  }
  function paintDashNotices(root) {
    var el = root.querySelector('#admNotices');
    if (!el || !dashChangelog) return;
    var rows = dashChangelog.slice(0, 5).map(function (c) {
      var first = (c.items && c.items[0]) || '';
      return '<li><span class="tag">' + esc(c.version || '') + '</span><span class="tx" title="' + esc(first) + '">' + esc(first) + '</span><em>' + esc(String(c.date || '').slice(5)) + '</em></li>';
    }).join('');
    el.innerHTML = rows || '<li><span class="tx">还没有更新记录</span></li>';
  }
  function loadDashAsync(root) {
    if (!dashAppVer && !dashLoading.ver) {
      dashLoading.ver = true;
      getJsonTry('api/app-version.json', function (err, j) {
        dashLoading.ver = false;
        if (!err && j && j.versionName) dashAppVer = j;
        if (root.querySelector('#admDash') || root.querySelector('#admAppVer')) paintDashVer(root);
      });
    }
    if (!dashChangelog && !dashLoading.cl) {
      dashLoading.cl = true;
      getJsonTry('data/changelog.json', function (err, arr) {
        dashLoading.cl = false;
        if (!err && Array.isArray(arr)) { dashChangelog = arr; paintDashNotices(root); return; }
        var el = root.querySelector('#admNotices');
        if (el) el.innerHTML = '<li><span class="tx">没读到更新记录</span></li>';
      });
    }
  }
  function drawDashTrend(root, j) {
    var body = root.querySelector('#admTrendBody');
    if (!body) return;
    var days = (j && j.days) || [];
    var tot = (j && j.totals) || {};
    if (!days.length) {
      body.innerHTML = '<div class="adm-trend__empty"><b>还没有访问记录</b><span>访客打开页面后，这里会按天画出趋势。</span></div>';
      return;
    }
    var maxPv = 1;
    days.forEach(function (d) { if ((d.pv || 0) > maxPv) maxPv = d.pv; });
    var step = Math.pow(10, Math.floor(Math.log(maxPv) / Math.LN10));
    var top = Math.ceil(maxPv / step) * step;
    if (top <= maxPv) top += step;
    var W = 560, H = 200, L = 36, R = 12, T = 16, B = 28;
    var pw = W - L - R, ph = H - T - B, n = days.length;
    function px(i) { return L + (n === 1 ? pw / 2 : i / (n - 1) * pw); }
    function py(v) { return T + ph - (v / top) * ph; }
    var line = '';
    days.forEach(function (d, i) { line += (i ? ' L' : 'M') + px(i).toFixed(1) + ' ' + py(d.pv || 0).toFixed(1); });
    var area = line + ' L' + px(n - 1).toFixed(1) + ' ' + (T + ph) + ' L' + px(0).toFixed(1) + ' ' + (T + ph) + ' Z';
    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var gy = T + ph - g / 3 * ph;
      grid += '<line x1="' + L + '" y1="' + gy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + gy.toFixed(1) + '" style="stroke:var(--adm-line)" stroke-width="1"/>' +
        '<text x="' + (L - 6) + '" y="' + (gy + 3.5).toFixed(1) + '" font-size="10" text-anchor="end" style="fill:var(--adm-mute)">' + Math.round(top * g / 3) + '</text>';
    }
    var xl = '';
    [0, Math.floor(n / 2), n - 1].forEach(function (i) {
      if (i < 0 || i >= n) return;
      var anchor = i === 0 ? 'start' : (i === n - 1 ? 'end' : 'middle');
      xl += '<text x="' + px(i).toFixed(1) + '" y="' + (H - 8) + '" font-size="10" text-anchor="' + anchor + '" style="fill:var(--adm-mute)">' + esc(String(days[i].d || '').slice(5)) + '</text>';
    });
    var last = days[n - 1];
    body.innerHTML =
      '<div class="adm-trend__big">' + fmtN(tot.pv || 0) + ' <span style="font-size:12px;font-weight:400;color:var(--adm-mute)">次打开 · 近 30 天</span></div>' +
      '<div class="adm-trend__sub">访客 ' + fmtN(tot.uv || 0) + ' 人 · 最近一天（' + esc(String(last.d || '').slice(5)) + '）' + fmtN(last.pv || 0) + ' 次</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs><linearGradient id="admTrendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7cf6" stop-opacity=".26"/><stop offset="1" stop-color="#3f7cf6" stop-opacity="0"/></linearGradient></defs>' +
        grid +
        '<path d="' + area + '" fill="url(#admTrendFill)"/>' +
        '<path d="' + line + '" fill="none" stroke="#3f7cf6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' + xl +
      '</svg>';
  }
  function loadDashTrend(root) {
    var body = root.querySelector('#admTrendBody');
    if (!body) return;
    var k = visitKey();
    if (!k) {
      body.innerHTML = '<div class="adm-trend__empty"><b>访问统计还没解锁</b>' +
        '<span>给「访问统计」填上访问密码后，这里会自动画出近 30 天的打开次数。</span><br>' +
        '<button type="button" class="adm-linkbtn" data-goto-tab="visit">去访问统计解锁</button></div>';
      return;
    }
    body.innerHTML = '<p class="adm-trend__sub" style="padding:24px 0;text-align:center">正在读取访问统计…</p>';
    try {
      var x = new XMLHttpRequest();
      x.open('GET', '/api/stats.php?days=30&t=' + Date.now(), true);
      x.setRequestHeader('X-Visit-Key', k);
      x.timeout = 15000;
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        var b = root.querySelector('#admTrendBody');
        if (!b) return;
        if (x.status === 200) {
          try { drawDashTrend(root, JSON.parse(x.responseText)); return; } catch (e) {}
        }
        var msg = x.status === 403 ? '访问密码不对（不是后台口令）' :
          x.status === 503 ? '服务器还没配置访问密码文件' :
          (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '本地预览没有 PHP，访问统计要在线上看' : '没拿到数据（HTTP ' + (x.status || '超时') + '）');
        b.innerHTML = '<div class="adm-trend__empty"><b>访问趋势暂时读不到</b><span>' + esc(msg) + '</span><br>' +
          '<button type="button" class="adm-linkbtn" data-goto-tab="visit">去访问统计</button></div>';
      };
      x.send();
    } catch (e) {
      body.innerHTML = '<div class="adm-trend__empty"><b>访问趋势暂时读不到</b></div>';
    }
  }
  function bindDash(root) {
    if (!root.querySelector('#admDash')) return;
    loadDashAsync(root);
    loadDashTrend(root);
  }
  function reloadDashCaches() {
    dashAppVer = null; dashChangelog = null;
    dashLoading = { ver: false, cl: false };
  }

  /* 面板标题跟着当前面板变 —— 切面板时只换这一块，不整页重绘 */
  function headHtml() {
    var meta = tabMeta(tab);
    var isContent = tab === 'sites' || tab === 'feed' || tab === 'posts' || tab === 'dupes';
    var draft = Store.draftInfo();
    /* 这一句始终在场 —— 「改的东西还在本机」是后台最容易忘的一件事。
       内容面板改的是草稿（前台完全不变），外观面板是实时生效但只在这台机器。 */
    var inPreview = !!(Store.previewOrigin && Store.previewOrigin());
    var note;
    if (tab === 'backup') {
      note = inPreview
        ? '全站内容就一个文件，改完回这里点 <b>🚀 确认内容，直接发布到线上</b> —— ' +
          '它校验、烘、推 GitHub、传镜像、核对，一次做完，日志就在按钮下面。'
        : '你现在开的是线上地址，没有本机的发布通道。要走老办法：' +
          '<b>⬇ 导出 site.json</b> → 拖到桌面「壹号栈 · 拖文件上传」。';
    } else if (isContent) {
      note = inPreview
        ? '这里改的存成<b>草稿</b>。你现在是<b>在本地预览里</b>打开的，所以切到前台<b>立刻能看见</b>；' +
          '满意了到「发布上线」点 <b>🚀 确认内容，直接发布到线上</b>，就推全端。'
        : '这里改的存成<b>草稿</b>：前台和线上都还是旧的。要上线 → 导出 <code>site.json</code> → ' +
          '拖到桌面「壹号栈 · 拖文件上传」。';
    } else {
      note = inPreview
        ? '这里的改动<b>实时生效</b>（只在这台设备的浏览器里）。满意了到「发布上线」点 ' +
          '<b>🚀 确认内容，直接发布到线上</b>，网页 / App / 镜像一起新。'
        : '这里的改动<b>实时生效</b>，但只存在这台设备的浏览器里；要让所有人看到，' +
          '同样得导出 <code>site.json</code> 再同步。';
    }
    /* 草稿过期时不在这儿再说一遍「有改动」—— 下面那条 ⚠ 已经写清楚了，
       而且此时差异会被算成「删除」（草稿少几条），越看越糊涂。 */
    /* 本机预览里有发布通道（🚀 一键发布），就别每次都塞「导出 site.json」——
       那条是给「不在那台电脑上」的情况留的。2026-12-03 小宝：每次都要我导出，太绕。 */
    var bar = (draft.any && !(draft.stale && draft.stale.length))
      ? (inPreview
          ? '<div class="admin-head__draft admin-head__draft--quiet">' +
              '<b>草稿里还有没发布的改动：' + esc(draft.text) + '</b>' +
              '<span class="admin-head__draft__hint">点「🚀 去发布」就一起上线，不用导出文件。</span>' +
              '<button class="btn btn--primary" type="button" data-goto-pub>🚀 去发布</button>' +
              '<button class="btn btn--ghost" type="button" data-drop-draft>🗑 丢弃草稿</button>' +
            '</div>'
          : '<div class="admin-head__draft"><b>草稿里还有没发布的改动：' + esc(draft.text) + '</b>' +
            '<button class="btn btn--ghost" type="button" data-export-site>⬇ 导出 site.json</button>' +
            '<button class="btn btn--ghost" type="button" data-drop-draft>🗑 丢弃草稿</button></div>')
      : '';
    /* 草稿是基于旧内容做的：导出会把后来补进去的那批整段覆盖掉。
       这不是假想的风险 —— 2026-11-27 就这样丢了 50 条导入的分享。 */
    var stale = (draft.stale && draft.stale.length)
      ? '<div class="admin-head__stale">' +
          '<b>⚠ 这份草稿比线上旧</b>' +
          '<span>你开始改的时候线上还没有后来补的 ' +
            esc(draft.stale.map(function (s) { return s.n + ' ' + s.unit; }).join('、')) +
            '。现在导出会<b>把它们覆盖掉</b>。</span>' +
          '<button class="btn btn--ghost" type="button" data-drop-draft>丢弃草稿，载入线上最新</button>' +
        '</div>'
      : '';
    /* 本机设置和线上不一样：站名 / 关于页 / 首页大图这些整份存在本机，
       线上改过之后不会自动同步，下次发布会拿旧的盖回去。现在会列出具体字段。 */
    var driftRows = siteDriftList();
    var drift = driftRows.length ? driftHtml(driftRows) : '';
    /* 内容类面板那句「导出 site.json 再同步」在本地预览里是错的 ——
       这里能一键发布，改成对应的说法。 */
    var hint = meta.hint || '';
    if (inPreview && isContent) {
      hint = '改完存成草稿：预览里立刻能看见；满意了到「发布上线」点 🚀 一次推全端。';
    }
    return '<span class="eyebrow">Admin · 后台</span>' +
      '<h1>' + esc(meta.icon) + ' ' + esc(meta.label) + '</h1>' +
      '<p>' + esc(hint) + '</p>' +
      '<p class="admin-head__note">' + note + '</p>' + stale + drift + bar;
  }

  /* 左侧导航栏（后台 v2：深蓝侧栏，按「总览 / 内容 / 外观 / 系统」分组） */
  function sideHtml() {
    var byId = {};
    TABS.forEach(function (t) { byId[t.id] = t; });
    var builtAt = (window.SITE_DATA && window.SITE_DATA.builtAt) || '—';
    var appTxt = dashAppVer ? (dashAppVer.versionName + '(' + dashAppVer.versionCode + ')') : '…';
    return '<aside class="adm-side">' +
      '<div class="adm-brand">' +
        '<div class="adm-brand__mark">栈</div>' +
        '<div><b>壹号栈</b><span>管理平台</span></div>' +
      '</div>' +
      '<nav class="adm-nav" id="admNav" role="tablist">' +
        TAB_GROUPS.map(function (g) {
          return '<div class="adm-navgrp">' +
            '<span class="adm-navgrp__t">' + esc(g.name) + '</span>' +
            g.ids.map(function (id) {
              var t = byId[id];
              if (!t) return '';
              var badge = t.badge
                ? '<span class="admin-tab__n" id="' + t.badge + '">' + esc(badgeText(t.badge)) + '</span>'
                : '';
              return '<button class="admin-tab' + (t.id === tab ? ' is-active' : '') + '" type="button" role="tab"' +
                ' aria-selected="' + (t.id === tab ? 'true' : 'false') + '"' +
                ' data-tab="' + t.id + '" data-name="' + esc(t.label) + '"' +
                ' title="' + esc(t.label + (t.hint ? ' · ' + t.hint : '')) + '">' +
                '<span class="admin-tab__ico" aria-hidden="true">' + t.icon + '</span>' +
                '<span class="admin-tab__label">' + esc(t.label) + '</span>' + badge +
                '</button>';
            }).join('') +
            '</div>';
        }).join('') +
      '</nav>' +
      '<div class="adm-sidefoot">' +
        '<div class="adm-sidecard">' +
          '<b>站点运行良好</b>' +
          '<p>站点 ' + esc(cacheVer()) + ' · App <span id="admAppVer">' + esc(appTxt) + '</span><br>内容更新 ' + esc(builtAt) + '</p>' +
          '<div class="bars"><i style="height:40%"></i><i style="height:66%"></i><i style="height:50%"></i>' +
            '<i style="height:82%"></i><i style="height:62%"></i><i style="height:92%"></i><i style="height:74%"></i></div>' +
        '</div>' +
        '<div class="adm-sidelinks">' +
          '<a class="adm-sidelink" href="#/home">← 回前台</a>' +
          '<button class="adm-sidelink" type="button" id="adminLock">退出登录</button>' +
        '</div>' +
      '</div>' +
      '</aside>';
  }

  function badgeText(id) {
    if (id === 'adminTabSitesN') return String(counts().links);
    if (id === 'adminTabLinksN') return Store.allLinks().length + '/' + MAX;
    if (id === 'adminTabPostsN') return String(Store.postsAll().length);
    if (id === 'adminTabFeedN') return String(Store.feedAll().length);
    return '';
  }
  /* 保持侧栏角标与数据同步 */
  function syncSide(root) {
    var a = root.querySelector('#adminTabSitesN');
    if (a) {
      var d = counts();
      a.textContent = d.links;
      a.title = d.cats + ' 个分类 · ' + d.links + ' 个站点';
    }
    var b = root.querySelector('#adminTabLinksN');
    if (b) b.textContent = Store.allLinks().length + '/' + MAX;
    var c = root.querySelector('#adminTabPostsN');
    if (c) c.textContent = Store.postsAll().length;
    var f = root.querySelector('#adminTabFeedN');
    if (f) f.textContent = Store.feedAll().length;
  }

  function lockHtml() {
    return '<div class="adm-lockwrap">' +
      '<div class="admin-lock">' +
        '<span class="admin-lock__icon">🔒</span>' +
        '<h1>后台管理</h1>' +
        '<p>请输入访问口令。默认口令是 <code>xingyu</code>，进入后可在「口令」里修改。</p>' +
        '<form class="admin-lock__form" id="adminLogin" autocomplete="off">' +
          '<input type="password" id="adminPass" placeholder="访问口令" aria-label="访问口令" />' +
          '<button class="btn btn--primary" type="submit">进入后台</button>' +
        '</form>' +
        '<p class="admin-lock__err" id="adminErr" hidden></p>' +
        '<a class="admin-lock__back" href="#/home">← 返回首页</a>' +
      '</div>' +
      '</div>';
  }

  /* v227：私人数据面板交给 XYBackup 渲染（本机 IndexedDB 的总览 / 导出 / 导入 / 快照） */
  function dataPanel() {
    return '<div id="xyDataPanel"><div class="admin-card">正在读取本机数据…</div></div>';
  }

  function panelHtml() {
    if (tab === 'dash') return dashHtml();
    if (tab === 'home') return homePanel();
    if (tab === 'ad') return adPanel();
    if (tab === 'look') return lookPanel();
    if (tab === 'feed') return feedPanel();
    if (tab === 'posts') return postsPanel();
    if (tab === 'dupes') return dupePanel();
    if (tab === 'space') return dataPanel();
    if (tab === 'visit') return visitPanel();
    if (tab === 'links') return linksPanel();
    if (tab === 'site') return sitePanel();
    if (tab === 'backup') return backupPanel();
    if (tab === 'security') return securityPanel();
    if (tab === 'guide') return guidePanel();
    return sitesPanel();
  }

  /* ======================= 站点数据 ======================= */
  function sitesPanel() {
    var d = counts();
    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>站点数据</h2><p>「导航」页的全部分类与站点，也是全站搜索的数据源。改完立刻生效。</p></div>' +
          '<span class="admin-count" id="adminSiteCount">' + d.cats + ' 个分类 · ' + d.links + ' 个站点</span>' +
        '</div>' +
        '<div class="admin-toolbar">' +
          '<div class="admin-search">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>' +
            '<input type="search" id="adminSiteSearch" placeholder="搜索站点名 / 网址 / 描述 / 分类…" value="' + esc(siteQuery) + '" autocomplete="off" aria-label="搜索站点数据" />' +
          '</div>' +
          '<button class="btn btn--primary" type="button" id="adminAddCat">＋ 新增分类</button>' +
          '<button class="btn btn--ghost" type="button" id="adminImportBm">📥 导入书签</button>' +
          '<button class="btn btn--ghost" type="button" id="adminExpandAll">展开全部</button>' +
          '<button class="btn btn--ghost" type="button" id="adminCollapseAll">收起全部</button>' +
          '<button class="btn btn--danger" type="button" id="adminResetData"' + (Store.dataIsCustom() ? '' : ' disabled') + '>恢复默认数据</button>' +
        '</div>' +
        '<input type="file" id="bmFile" accept=".html,.htm,text/html" hidden />' +
        '<p class="admin-tip">数据来自 <code>content/site.json</code>（烘成 <code>site-data.js</code> 给前台读）；在这里改动只进草稿、只影响本机。点「恢复默认数据」即可还原。展开分类后会<b>独占一整行</b>，站点很多时列表内部滚动，不会把页面撑长。<br>' +
          '每行右侧两颗小钮：<b>📌</b> 置顶（排到分类最前）、<b>📱</b> 在 App 里打开这条链接时是否留着底栏（默认开；点成灰的就是整屏看，不带底栏）。</p>' +
      '</div>' +
      '<div class="admin-cats" id="adminCats" data-drag-box="cat" data-drag-grid="1">' + catsListHtml() + '</div>';
  }

  /* 拖拽把手（六点握把）。放在每行最左侧，按住即可拖动排序 */
  var GRIP = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' +
    '<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/>' +
    '<circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/>' +
    '<circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';

  function grip() {
    return '<button class="drag-handle" type="button" data-drag ' +
      'title="按住不放拖动排序（键盘：聚焦本把手后按 ↑ / ↓）" aria-label="拖动排序">' + GRIP + '</button>';
  }

  function catsListHtml() {
    var list = cats();
    var q = norm(siteQuery);
    var html = '';
    var shown = 0;

    list.forEach(function (c, ci) {
      var links = c.links || [];
      var pairs = links.map(function (l, li) { return { l: l, li: li }; });
      var catHit = !q || norm(c.name + c.desc + c.icon).indexOf(q) > -1;
      if (q && !catHit) {
        pairs = pairs.filter(function (p) { return norm(p.l.n + p.l.u + p.l.d).indexOf(q) > -1; });
        if (!pairs.length) return;
      }
      shown++;
      html += catCardHtml(c, ci, pairs, catHit, links.length);
    });

    if (!shown) {
      html = '<p class="admin-empty">' +
        (q ? '没有匹配的分类或站点。' : '还没有任何分类，点上面「新增分类」开始。') + '</p>';
    }
    return html;
  }

  function catCardHtml(c, ci, pairs, catHit, total) {
    var open = !!siteQuery || !!openCats[c.id];
    var body = '';
    if (open) {
      body = pairs.map(function (p) { return aLinkHtml(p.l, p.li); }).join('') +
        '<button class="alink__add" type="button" data-cat-op="addlink" data-ci="' + ci + '">＋ 添加站点</button>';
    }
    return '<section class="acat' + (open ? ' is-open' : '') + '" data-ci="' + ci + '" data-cid="' + esc(c.id) + '"' +
        ' data-drag-item="' + ci + '">' +
        '<header class="acat__head">' +
          grip() +
          '<button class="acat__toggle" type="button" data-cat-op="toggle" data-ci="' + ci + '" aria-label="展开或收起">' +
            '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>' +
          '</button>' +
          '<input class="acat__icon" data-cat-f="icon" value="' + esc(c.icon) + '" maxlength="4" aria-label="分类图标" />' +
          '<input class="acat__name" data-cat-f="name" value="' + esc(c.name) + '" aria-label="分类名称" />' +
          '<input class="acat__desc" data-cat-f="desc" value="' + esc(c.desc) + '" placeholder="分类描述" aria-label="分类描述" />' +
          '<span class="acat__count" title="分类下的站点数">' + (siteQuery && !catHit ? pairs.length + ' / ' + total : total) + '</span>' +
          '<span class="admin-link__ops">' +
            '<button type="button" data-cat-op="del" data-ci="' + ci + '" class="is-danger' + (armedNow('cat', ci, -1) ? ' is-armed' : '') + '" title="删除">' +
              (armedNow('cat', ci, -1) ? '确认' : '✕') + '</button>' +
          '</span>' +
        '</header>' +
        (open ? '<div class="acat__body" data-drag-box="link">' + body + '</div>' : '') +
      '</section>';
  }

  function aLinkHtml(l, li) {
    return '<div class="alink" data-li="' + li + '" data-drag-item="' + li + '">' +
        grip() +
        '<span class="alink__idx">' + (li + 1) + '</span>' +
        '<input data-link-f="n" value="' + esc(l.n) + '" placeholder="站点名称" aria-label="站点名称" />' +
        '<input data-link-f="u" value="' + esc(l.u) + '" placeholder="https://…" spellcheck="false" aria-label="站点链接" />' +
        '<input data-link-f="d" value="' + esc(l.d) + '" placeholder="一句话描述" aria-label="站点描述" />' +
        '<span class="admin-link__ops">' +
          '<button type="button" data-link-op="dock" data-li="' + li + '"' +
            ' class="alink__dock' + (l.dock === false ? '' : ' is-on') + '"' +
            ' aria-pressed="' + (l.dock !== false) + '" title="在 App 里打开这个链接时显示底栏（默认显示）" aria-label="App 底栏">📱</button>' +
          '<button type="button" data-link-op="pin" data-li="' + li + '"' +
            ' class="alink__pin' + (l.pin ? ' is-on' : '') + '"' +
            ' aria-pressed="' + (!!l.pin) + '" title="置顶（排在分类最前面）" aria-label="置顶">📌</button>' +
          '<button type="button" data-link-op="del" data-li="' + li + '" class="is-danger" title="删除">✕</button>' +
        '</span>' +
      '</div>';
  }

  /* ======================= 浏览器书签导入 ======================= */
  /* Chrome / Edge / Firefox / Safari 导出的都是 Netscape Bookmark 格式的 HTML，
     纯前端用 DOMParser 就能拆成一棵 DL/DT 树，不需要任何后端。 */

  var BM_ROOT_NAMES = ['书签栏', '书签工具栏', '其他书签', '收藏夹', '收藏夹栏', '其他收藏',
                       'Bookmarks bar', 'Bookmarks Toolbar', 'Other bookmarks', 'Bookmarks Menu'];

  /* 一个链接归到哪个分类：找它所在 DL 的「文件夹名」，找不到就往上找一层 */
  function bmFolderOf(a) {
    var dl = a.closest ? a.closest('dl') : null;
    var guard = 0;
    while (dl && guard++ < 20) {
      var h = null, p = dl.parentElement;
      if (p && p.tagName === 'DT') h = p.querySelector('h3');
      if (!h) {
        var s = dl.previousElementSibling;
        while (s && !h) {
          if (s.tagName === 'DT') h = s.querySelector('h3');
          else if (s.tagName === 'H3') h = s;
          s = s.previousElementSibling;
        }
      }
      var name = h ? String(h.textContent || '').trim() : '';
      if (name) return name;
      dl = p && p.closest ? p.closest('dl') : null;
    }
    return '';
  }

  function bmKey(u) { return String(u || '').trim().replace(/\/+$/, '').toLowerCase(); }

  /* 解析书签 HTML → { groups: [{name, links:[{n,u,d}]}], total, skipped } */
  function parseBookmarks(html) {
    var doc;
    try { doc = new DOMParser().parseFromString(html, 'text/html'); } catch (e) { return null; }
    if (!doc) return null;

    var existing = {};
    cats().forEach(function (c) {
      (c.links || []).forEach(function (l) { if (l.u) existing[bmKey(l.u)] = true; });
    });

    var seen = {}, groups = {}, order = [], total = 0, skipped = 0;

    Array.prototype.forEach.call(doc.querySelectorAll('a[href]'), function (a) {
      var u = String(a.getAttribute('href') || '').trim();
      if (!u) { skipped++; return; }
      // 跳过脚本伪协议 / 站内锚点 / 空地址
      if (/^(javascript:|data:|place:|about:)/i.test(u) || u.charAt(0) === '#' || !/^[a-z]+:/i.test(u)) { skipped++; return; }
      var k = bmKey(u);
      if (existing[k] || seen[k]) { skipped++; return; }
      seen[k] = true;

      var name = String(a.textContent || '').trim().slice(0, 20) || hostOfJs(u);
      var folder = bmFolderOf(a);
      if (!folder || BM_ROOT_NAMES.indexOf(folder) > -1) folder = '未分类';
      folder = folder.slice(0, 16);

      if (!groups[folder]) { groups[folder] = []; order.push(folder); }
      groups[folder].push({ n: name, u: u, d: '' });
      total++;
    });

    if (!total) return { groups: [], total: 0, skipped: skipped };
    return {
      groups: order.map(function (name) { return { name: name, links: groups[name] }; }),
      total: total,
      skipped: skipped
    };
  }

  function hostOfJs(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return '未命名'; }
  }

  function bindBookmarkImport(root, body) {
    var btn = body.querySelector('#adminImportBm');
    var file = body.querySelector('#bmFile');
    if (!btn || !file) return;

    btn.addEventListener('click', function () { file.click(); });

    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var res = null;
        try { res = parseBookmarks(String(reader.result || '')); } catch (e) { res = null; }
        if (!res) { toast('这个文件读不出来，请确认是浏览器导出的书签 HTML'); return; }
        if (!res.total) {
          askConfirm({
            icon: '📭',
            title: '没有可以导入的站点',
            desc: '文件里' + (res.skipped ? '的 ' + res.skipped + ' 个链接都是重复或无效的' : '没找到任何书签链接') + '。<br>' +
                  '请确认导出的是<b>书签 HTML 文件</b>（Chrome：书签管理器 → ⋮ → 导出书签）。',
            ok: '知道了', cancel: '关闭', safe: true
          }, function () {});
          return;
        }
        var catCount = res.groups.length;
        var sample = res.groups.slice(0, 6).map(function (g) {
          return '<b>' + esc(g.name) + '</b>（' + g.links.length + '）';
        }).join('、') + (catCount > 6 ? ' 等 ' + catCount + ' 个分类' : '');

        askConfirm({
          icon: '📥',
          title: '导入 ' + res.total + ' 个站点？',
          desc: '会把书签按文件夹分成 <b>' + catCount + ' 个分类</b>，追加到现有站点后面（<b>不会覆盖</b>你现在的内容）。<br>' +
                sample + '。' +
                (res.skipped ? '<br>已自动跳过 <b>' + res.skipped + '</b> 个重复 / 无效链接。' : '') +
                '<br><span style="color:var(--text-mute)">同名分类会自动合并；导入后可以随时拖动排序或删除。</span>',
          ok: '确认导入',
          safe: true
        }, function () {
          var addedCats = 0;
          mutate(function (list) {
            res.groups.forEach(function (g) {
              var hit = null;
              for (var i = 0; i < list.length; i++) if (list[i].name === g.name) { hit = list[i]; break; }
              if (hit) {
                hit.links = (hit.links || []).concat(g.links);
              } else {
                list.push({ id: newCatId(), name: g.name, icon: '📁', desc: '从浏览器书签导入', links: g.links });
                addedCats++;
              }
            });
          });
          siteQuery = '';
          var s = root.querySelector('#adminSiteSearch'); if (s) s.value = '';
          refreshBody(root);
          toast('已导入 ' + res.total + ' 个站点' + (addedCats ? '，新增 ' + addedCats + ' 个分类' : ''));
        });
      };
      reader.onerror = function () { toast('读取文件失败'); };
      reader.readAsText(f, 'utf-8');
      file.value = '';
    });
  }

  /* ======================= 自定义链接 ======================= */
  /* 顶栏链接的一段 HTML（与前台 app.js 的渲染保持一致） */
  function hlinkHtml(l) {
    var ico = l.icon ? '<span class="hlink__icon">' + esc(l.icon) + '</span>' : '';
    return '<span class="hlink hlink--preview' + (l.icon ? '' : ' hlink--noicon') + '">' +
      ico + '<span class="hlink__name">' + esc(l.name) + '</span></span>';
  }

  function linksPanel() {
    var links = Store.allLinks();
    var rows = links.map(function (l, i) {
      return '<div class="admin-link" data-i="' + i + '" data-drag-item="' + i + '">' +
        grip() +
        '<span class="admin-link__idx">' + (i + 1) + '</span>' +
        '<span class="alink-icon">' +
          '<input class="admin-link__icon" data-f="icon" value="' + esc(l.icon) + '" maxlength="4" placeholder="—" aria-label="图标（可留空）" />' +
          '<button class="alink-icon__pick" type="button" data-op="emoji" title="挑选一个 emoji 图标" aria-label="挑选图标">🙂</button>' +
        '</span>' +
        '<input class="admin-link__name" data-f="name" value="' + esc(l.name) + '" placeholder="名称，如 GitHub" maxlength="20" aria-label="名称" />' +
        '<input class="admin-link__url" data-f="url" value="' + esc(l.url) + '" placeholder="https://example.com" spellcheck="false" aria-label="链接" />' +
        '<span class="admin-link__ops">' +
          '<button type="button" data-op="del" class="is-danger" title="删除" aria-label="删除">✕</button>' +
        '</span>' +
        '</div>';
    }).join('');

    var previewItems = Store.activeLinks().map(hlinkHtml).join('');

    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>自定义链接</h2><p>最多 ' + MAX + ' 个，显示在顶栏搜索框右侧，全站常驻、点击直达。</p></div>' +
          '<span class="admin-count' + (links.length >= MAX ? ' is-full' : '') + '">' + links.length + ' / ' + MAX + '</span>' +
        '</div>' +
        (links.length ? '<div class="admin-links" data-drag-box="clink">' + rows + '</div>'
                      : '<p class="admin-empty">还没有添加任何链接。</p>') +
        '<div class="admin-card__foot">' +
          '<button class="btn btn--primary" type="button" id="adminAdd"' + (links.length >= MAX ? ' disabled' : '') + '>＋ 添加链接</button>' +
          (links.length >= MAX ? '<span class="admin-tip">已达上限，删掉一个才能再加。</span>' : '') +
        '</div>' +
        '<p class="admin-tip">' +
          '<b>图标</b>：填一个 <b>emoji</b> 就行（如 🐙 📚 🎧 ✨ 🚀），点右边的 <b>🙂</b> 可以挑；' +
          'macOS 也可以按 <code>⌃⌘Space</code> 调出系统表情面板。' +
          '<b>留空则只显示文字名称</b>，不会出现占位图标。' +
        '</p>' +
      '</div>' +
      '<div class="admin-card">' +
        '<h2>顶栏效果预览</h2>' +
        '<div class="admin-preview" id="adminPreview">' + previewItems + '</div>' +
        '<p class="admin-tip">名称与链接都填好就会出现（链接可省略 <code>https://</code>，也支持站内 <code>#/nav</code> 与 <code>mailto:</code>）。</p>' +
      '</div>';
  }

  /* ======================= 文章 ======================= */
  function todayStr() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function newPostId() {
    return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }
  function mdStats(body) {
    return MD ? MD.stats(body || '') : { chars: String(body || '').length, minutes: 1 };
  }
  function fmtChars(n) { return MD ? MD.fmtChars(n) : n + ' 字'; }

  /* 列表顺序和前台一致：置顶优先，再按日期倒序（草稿也列出来，方便接着写） */
  function postsSorted() {
    var list = Store.postsAll();
    list.sort(function (a, b) {
      return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) ||
        String(b.date || '').localeCompare(String(a.date || ''));
    });
    return list;
  }
  function findPostById(id) {
    var list = Store.postsAll();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function postRowHtml(p) {
    var st = mdStats(p.body);
    var isEditing = !!(editing && !editing.isNew && editing.id === p.id);
    var isSaved = !!(savedId && savedId === p.id);
    var tags = (p.tags || []).map(function (t) { return '#' + t; }).join(' ');
    return '<div class="post-admin-row' + (isEditing ? ' is-editing' : '') + (isSaved ? ' is-saved' : '') +
        '" data-pid="' + esc(p.id) + '">' +
        '<div class="post-admin-row__main">' +
          '<div class="post-admin-row__title">' +
            (p.pin ? '<i title="已置顶">📌</i>' : '') +
            '<span>' + esc(p.title) + '</span>' +
            (p.draft ? '<span class="post-admin-row__badge post-admin-row__badge--draft">草稿</span>' : '') +
          '</div>' +
          '<div class="post-admin-row__meta">' + esc(p.date || '未标日期') +
            (tags ? ' · ' + esc(tags) : '') +
            ' · ' + esc(fmtChars(st.chars)) + '</div>' +
        '</div>' +
        '<div class="post-admin-row__ops">' +
          '<button type="button" data-post-op="edit">编辑</button>' +
          '<button type="button" data-post-op="pin" class="' + (p.pin ? 'is-on' : '') +
            '" title="置顶到列表最前">📌</button>' +
          (!p.draft ? '<button type="button" data-post-op="view">查看</button>' : '') +
          '<button type="button" data-post-op="del" class="is-danger">删除</button>' +
        '</div>' +
      '</div>';
  }

  function postListHtml() {
    var list = postsSorted();
    var q = norm(postQuery);
    var hits = q ? list.filter(function (p) {
      return norm(p.title + (p.tags || []).join('') + (p.body || '').slice(0, 4000)).indexOf(q) > -1;
    }) : list;
    if (!list.length) {
      return '<p class="admin-empty">还没有文章。点上面的「新建文章」，或者直接导入你写好的 .md 文件。</p>';
    }
    if (!hits.length) return '<p class="admin-empty">没有匹配「' + esc(postQuery) + '」的文章。</p>';
    return '<div class="post-admin-list">' + hits.map(postRowHtml).join('') + '</div>';
  }

  /* ======================= Markdown 快捷输入 ======================= */
  /* 行内样式：前后各包一段标记，再点一次就脱掉 */
  var MD_INLINE = {
    bold:   { mark: '**', ph: '粗体' },
    italic: { mark: '*',  ph: '斜体' },
    strike: { mark: '~~', ph: '删除线' },
    code:   { mark: '`',  ph: '代码' }
  };
  /* 行级样式：给整行加/去前缀；strip 是「同类前缀」的正则，换标题级别时先剥掉旧的 */
  var MD_LINE = {
    h1:    { prefix: '# ',     strip: /^\s{0,3}#{1,6}\s+/ },
    h2:    { prefix: '## ',    strip: /^\s{0,3}#{1,6}\s+/ },
    h3:    { prefix: '### ',   strip: /^\s{0,3}#{1,6}\s+/ },
    quote: { prefix: '> ',     strip: /^\s{0,3}>\s?/ },
    ul:    { prefix: '- ',     strip: /^\s*([-*+]|\d+[.)])\s+/ },
    ol:    { prefix: '1. ',    strip: /^\s*([-*+]|\d+[.)])\s+/ },
    task:  { prefix: '- [ ] ', strip: /^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s*)?/ }
  };

  /* 图标用内联 SVG：彩色 emoji 塞进单色工具条里会跳出来，还和字号不搭 */
  var MD_ICONS = {
    link: '<svg viewBox="0 0 24 24"><path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l2.1-2.1a4.5 4.5 0 0 0-6.4-6.4l-1.1 1.1"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4 0l-2.1 2.1a4.5 4.5 0 0 0 6.4 6.4l1.1-1.1"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M20.5 16.5l-4.8-4.8-6.7 6.7"/></svg>',
    table: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M9.5 10v9"/></svg>',
    codeblock: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M10 9.5L7.5 12l2.5 2.5M14 9.5L16.5 12 14 14.5"/></svg>',
    hr: '<svg viewBox="0 0 24 24"><path d="M4 12h16"/><path d="M8 6.5h8M8 17.5h8" opacity=".35"/></svg>'
  };

  /* [key, 文字标签, 说明, 快捷键提示] —— 有 MD_ICONS 的用图标，否则用文字标签 */
  var MD_TOOLBAR = [
    [['h1', 'H1', '一级标题', '⌥⌘1'], ['h2', 'H2', '二级标题', '⌥⌘2'], ['h3', 'H3', '三级标题', '⌥⌘3']],
    [['bold', 'B', '加粗', '⌘B'], ['italic', 'I', '斜体', '⌘I'], ['strike', 'S', '删除线'], ['code', '‹›', '行内代码', '⌘E']],
    [['ul', '•', '无序列表'], ['ol', '1.', '有序列表'], ['task', '☐', '待办清单'], ['quote', '❝', '引用']],
    [['link', '', '链接', '⌘K'], ['image', '', '图片'], ['table', '', '表格'], ['codeblock', '', '代码块'], ['hr', '', '分割线']]
  ];

  function mdToolbarHtml() {
    var mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '');
    var groups = MD_TOOLBAR.map(function (g) {
      return '<span class="md-tools__group">' + g.map(function (b) {
        var label = MD_ICONS[b[0]] || b[1];
        var tip = b[2] + (b[3] ? ' · ' + (mac ? b[3] : b[3].replace(/⌘/g, 'Ctrl+').replace(/⌥/g, 'Alt+')) : '');
        return '<button class="md-tools__btn" type="button" data-md="' + b[0] + '"' +
          ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + label + '</button>';
      }).join('') + '</span>';
    }).join('');
    return '<div class="md-tools" id="mdTools">' + groups +
        '<button class="md-tools__btn md-tools__help" type="button" id="mdHelpBtn" title="快捷输入说明" aria-label="快捷输入说明">?</button>' +
      '</div>';
  }

  /* 把新文本塞回去。优先用 execCommand，这样 ⌘Z 还能正常撤销；不行再退回直接赋值 */
  function mdReplace(ta, start, end, text, selStart, selEnd) {
    var v0 = ta.value;
    ta.focus();
    try { ta.setSelectionRange(start, end); } catch (e) {}
    var ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
    if (!ok) {
      ta.value = v0.slice(0, start) + text + v0.slice(end);
    }
    var s = selStart == null ? start + text.length : selStart;
    var e = selEnd == null ? s : selEnd;
    try { ta.setSelectionRange(s, e); } catch (err) {}
    try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (err) {}
  }

  /* 光标所在的行块（从行首到行尾） */
  function mdLineRange(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var ls = v.lastIndexOf('\n', s - 1) + 1;
    var le = v.indexOf('\n', e);
    if (le < 0) le = v.length;
    return { s: ls, e: le, text: v.slice(ls, le) };
  }

  function mdToggleInline(ta, kind) {
    var m = MD_INLINE[kind];
    if (!m) return;
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var sel = v.slice(s, e);
    var ml = m.mark.length;
    /* 选中的内容本身带着标记 → 脱掉 */
    if (sel.length > ml * 2 && sel.slice(0, ml) === m.mark && sel.slice(-ml) === m.mark) {
      mdReplace(ta, s, e, sel.slice(ml, sel.length - ml), s, e - ml * 2);
      return;
    }
    /* 光标正好在两段标记中间 → 脱掉 */
    if (!sel && s >= ml && v.slice(s - ml, s) === m.mark && v.slice(e, e + ml) === m.mark) {
      mdReplace(ta, s - ml, e + ml, '', s - ml);
      return;
    }
    var body = sel || m.ph;
    mdReplace(ta, s, e, m.mark + body + m.mark, s + ml, s + ml + body.length);
  }

  function mdToggleLine(ta, kind) {
    var cfg = MD_LINE[kind];
    if (!cfg) return;
    var r = mdLineRange(ta);
    var lines = r.text.split('\n');
    var caret = ta.selectionStart;
    var caretLine = r.text.slice(0, caret - r.s).split('\n').length - 1;
    var picks = lines.filter(function (l) { return l.trim(); });
    /* 所有非空行都已经带这个前缀 → 这次是「取消」 */
    var hasAll = picks.length > 0 && picks.every(function (l) {
      return l.replace(/^[ \t]+/, '').indexOf(cfg.prefix) === 0;
    });

    var meta = lines.map(function (l) {
      var ind = /^[ \t]*/.exec(l)[0];
      var rest = l.slice(ind.length);
      var st = rest.match(cfg.strip);
      return {
        blank: !l.trim(),
        ind: ind,
        body: st ? rest.slice(st[0].length) : rest,
        oldStart: ind.length + (st ? st[0].length : 0),
        newStart: ind.length + (hasAll ? 0 : cfg.prefix.length)
      };
    });

    var out = meta.map(function (m, i) {
      if (m.blank) {
        /* 空行通常不动；但整块只有这一行、或光标正停在这行时，还是得给它加上，否则点了像没反应 */
        return (!hasAll && (lines.length === 1 || i === caretLine)) ? cfg.prefix : '';
      }
      return m.ind + (hasAll ? '' : cfg.prefix) + m.body;
    });
    if (kind === 'ol' && !hasAll) {
      var n = 1;
      out = out.map(function (l) {
        return l ? l.replace(/^([ \t]*)1\. /, function (x, ind) { return ind + (n++) + '. '; }) : l;
      });
    }

    var text = out.join('\n');
    if (lines.length > 1) { mdReplace(ta, r.s, r.e, text, r.s, r.s + text.length); return; }

    /* 单行：光标落在「原来选区末尾」映射后的位置。
       注意选区时 selectionStart 是左边那头，得用 selectionEnd 才算原来的光标 */
    var m0 = meta[0];
    var off = ta.selectionEnd - r.s;
    var newOff = off <= m0.oldStart ? m0.newStart : m0.newStart + (off - m0.oldStart);
    newOff = Math.max(0, Math.min(out[0].length, newOff));
    mdReplace(ta, r.s, r.e, text, r.s + newOff);
  }

  function mdLink(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var sel = v.slice(s, e) || '链接文字';
    var text = '[' + sel + '](https://)';
    mdReplace(ta, s, e, text, s + sel.length + 3, s + sel.length + 11);
  }

  function mdImage(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var sel = v.slice(s, e) || '图片说明';
    var ph = '图片地址';
    var text = '![' + sel + '](' + ph + ')';
    mdReplace(ta, s, e, text, s + sel.length + 4, s + sel.length + 4 + ph.length);
  }

  function mdTable(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var tpl = '| 列 1 | 列 2 |\n| --- | --- |\n|  |  |';
    var pre = s > 0 && v.charAt(s - 1) !== '\n' ? '\n' : '';
    mdReplace(ta, s, e, pre + tpl, s + pre.length + 2, s + pre.length + 5);
  }

  function mdCodeBlock(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var sel = v.slice(s, e);
    var pre = s > 0 && v.charAt(s - 1) !== '\n' ? '\n' : '';
    var post = e < v.length && v.charAt(e) !== '\n' ? '\n' : '';
    var text = pre + '```\n' + sel + '\n```' + post;
    var caret = s + pre.length + 4;   /* 落在围栏里的第一行 */
    if (sel) mdReplace(ta, s, e, text, s + pre.length + 4, s + pre.length + 4 + sel.length);
    else mdReplace(ta, s, e, text, caret);
  }

  function mdHr(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var pre = s > 0 && v.charAt(s - 1) !== '\n' ? '\n\n' : '';
    mdReplace(ta, s, e, pre + '---\n\n');
  }

  /* 列表里回车 → 自动续写下一个标记；空条目再回车 → 退出列表 */
  function mdContinueList(ta) {
    if (ta.selectionStart !== ta.selectionEnd) return false;
    var s = ta.selectionStart;
    var ls = ta.value.lastIndexOf('\n', s - 1) + 1;
    var line = ta.value.slice(ls, s);
    var m = /^([ \t]*)([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/.exec(line);
    if (!m) return false;
    var rest = line.slice(m[0].length);
    if (!rest.trim()) { mdReplace(ta, ls, s, '', ls); return true; }
    var next;
    if (/^\d/.test(m[2])) next = m[1] + (parseInt(m[2], 10) + 1) + m[2].slice(-1) + ' ';
    else next = m[1] + m[2] + ' ';
    if (m[3]) next += '[ ] ';
    mdReplace(ta, s, s, '\n' + next);
    return true;
  }

  /* Tab / ⇧Tab：多行整块缩进，单行就在光标处插两格（有选中就整行缩进，别把选中的字删了） */
  function mdIndent(ta, back) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var ls = v.lastIndexOf('\n', s - 1) + 1;
    var nextNl = v.indexOf('\n', e);
    var le = nextNl < 0 ? v.length : nextNl;
    var block = v.slice(ls, le);
    var multiSel = e > s;   /* 多行选中，或者同一行里选了一段 */

    /* 只有「光标没选中任何东西 + 往前缩」才是纯插空格 */
    if (block.indexOf('\n') < 0 && s === e && !back) { mdReplace(ta, s, e, '  '); return; }

    var lines = block.split('\n');
    var out = lines.map(function (l) {
      if (back) return l.replace(/^( {1,2}|\t)/, '');
      return '  ' + l;
    });
    var text = out.join('\n');
    if (text === block) return;      /* 反缩进时没东西可去，就别动 */

    var caretLine = v.slice(ls, s).split('\n').length - 1;
    var delta = out[caretLine].length - lines[caretLine].length;
    var clamp = function (n) { return Math.max(ls, Math.min(ls + text.length, n)); };
    if (multiSel) mdReplace(ta, ls, le, text, clamp(s + delta), clamp(e + delta));
    else mdReplace(ta, ls, le, text, clamp(s + delta));
  }

  /* 一个入口：工具条按钮 / 快捷键都走这里 */
  function mdApply(ta, kind) {
    if (!ta) return;
    if (MD_INLINE[kind]) return mdToggleInline(ta, kind);
    if (MD_LINE[kind]) return mdToggleLine(ta, kind);
    if (kind === 'link') return mdLink(ta);
    if (kind === 'image') return mdImage(ta);
    if (kind === 'table') return mdTable(ta);
    if (kind === 'codeblock') return mdCodeBlock(ta);
    if (kind === 'hr') return mdHr(ta);
  }

  function mdHelpHtml() {
    var mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '');
    var mod = mac ? '⌘' : 'Ctrl+';
    var alt = mac ? '⌥' : 'Alt+';
    var rows = [
      [mod + 'B / ' + mod + 'I', '加粗 / 斜体（选中文字再按也行）'],
      [mod + 'E / ' + mod + 'K', '行内代码 / 链接'],
      [alt + mod + '1 2 3', '一 / 二 / 三级标题'],
      ['Tab / ⇧Tab', '缩进两格 / 反缩进（Esc 离开正文框）'],
      ['Enter', '在列表里回车自动续写；空条目再回车就结束列表'],
      [mod + 'S', '保存'],
      [mod + '↵', '折起 / 展开预览']
    ];
    return '<div class="md-help" id="mdHelpBox" hidden>' +
        '<div class="md-help__head"><b>正文快捷输入</b>' +
          '<button type="button" class="md-help__x" data-md-help="close" aria-label="关闭">×</button></div>' +
        '<dl class="md-help__list">' + rows.map(function (r) {
          return '<dt><kbd>' + r[0] + '</kbd></dt><dd>' + r[1] + '</dd>';
        }).join('') + '</dl>' +
        '<p class="md-help__tip">工具条上的按钮也能用：选中文字再点，就是给这段文字套格式。</p>' +
      '</div>';
  }

  /* 绑定：工具条、快捷键、帮助浮层 */
  function bindMarkdown(root, body, ta) {
    var tools = body.querySelector('#mdTools');
    if (!tools || !ta) return;

    /* 按下时别把焦点从输入框抢走，否则选区就丢了 */
    tools.addEventListener('mousedown', function (e) {
      if (e.target.closest('button')) e.preventDefault();
    });
    tools.addEventListener('click', function (e) {
      var b = e.target.closest('[data-md]');
      if (b) { mdApply(ta, b.getAttribute('data-md')); return; }
      if (e.target.closest('#mdHelpBtn')) {
        var box = body.querySelector('#mdHelpBox');
        if (box) box.hidden = !box.hidden;
      }
    });

    var helpBox = body.querySelector('#mdHelpBox');
    if (helpBox) helpBox.addEventListener('click', function (e) {
      if (e.target.closest('[data-md-help="close"]')) helpBox.hidden = true;
    });

    ta.addEventListener('keydown', function (e) {
      var mod = e.metaKey || e.ctrlKey;

      if (mod && !e.altKey && !e.shiftKey) {
        var k = (e.key || '').toLowerCase();
        if (k === 'b') { e.preventDefault(); mdToggleInline(ta, 'bold'); return; }
        if (k === 'i') { e.preventDefault(); mdToggleInline(ta, 'italic'); return; }
        if (k === 'e') { e.preventDefault(); mdToggleInline(ta, 'code'); return; }
        if (k === 'k') { e.preventDefault(); mdLink(ta); return; }
        if (k === 's') { e.preventDefault(); saveEditor(root, body); return; }
        if (e.key === 'Enter') { e.preventDefault(); var pv = body.querySelector('#postPreview'); if (pv) pv.click(); return; }
      }
      /* ⌥⌘1/2/3：标题（⌘1 会被浏览器抢去切标签，所以加个 ⌥） */
      if (mod && e.altKey && /^[123]$/.test(e.key || '')) {
        e.preventDefault();
        mdToggleLine(ta, 'h' + e.key);
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); mdIndent(ta, e.shiftKey); return; }
      if (e.key === 'Enter' && !e.shiftKey && !mod && !e.altKey) {
        if (mdContinueList(ta)) e.preventDefault();
        return;
      }
      if (e.key === 'Escape') { ta.blur(); }
    });

    /* 点别处收起说明。挂 document 上只注册一次：adminBody 会反复重绘，挂在它上面会越积越多 */
    if (!bindMarkdown._docBound) {
      bindMarkdown._docBound = true;
      document.addEventListener('click', function (e) {
        var box = document.querySelector('#mdHelpBox');
        if (!box || box.hidden) return;
        if (e.target && e.target.closest &&
            (e.target.closest('#mdHelpBox') || e.target.closest('#mdHelpBtn'))) return;
        box.hidden = true;
      });
    }
  }

  function postEditorHtml() {
    var isNew = !editing || editing.isNew;
    var p = isNew
      ? { id: '', title: '', date: todayStr(), tags: [], excerpt: '', body: '', pin: false, draft: false }
      : findPostById(editing.id);
    if (!p) { editing = null; return ''; }
    var st = mdStats(p.body);
    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>' + (isNew ? '新建文章' : '编辑文章') + '</h2>' +
            '<p>正文用 <b>Markdown</b> 写就行；标签用逗号分隔，前台可以按标签筛选。</p></div>' +
          '<span class="admin-count" id="postEditorCount">' + esc(fmtChars(st.chars)) + '</span>' +
        '</div>' +
        '<div class="post-editor">' +
          '<label class="admin-field"><span class="admin-field__label">标题</span>' +
            '<input type="text" data-pf="title" value="' + esc(p.title) + '" ' +
              'placeholder="给这篇文章起个名字" maxlength="120" /></label>' +
          '<div class="post-editor__grid">' +
            '<div class="admin-field post-editor__main">' +
              '<span class="admin-field__label">正文<em>Markdown · 支持快捷输入</em></span>' +
              mdToolbarHtml() +
              mdHelpHtml() +
              '<textarea id="postBody" data-pf="body" spellcheck="false" ' +
                'placeholder="## 从一个小标题开始写&#10;&#10;正文……">' + esc(p.body) + '</textarea>' +
            '</div>' +
            '<div>' +
              '<label class="admin-field"><span class="admin-field__label">日期</span>' +
                '<input type="date" data-pf="date" value="' + esc(p.date) + '" /></label>' +
              '<label class="admin-field"><span class="admin-field__label">标签<em>逗号分隔</em></span>' +
                '<input type="text" data-pf="tags" value="' + esc((p.tags || []).join(', ')) +
                  '" placeholder="随笔, 建站" /></label>' +
              '<label class="admin-field"><span class="admin-field__label">摘要<em>留空则取正文开头</em></span>' +
                '<textarea data-pf="excerpt" rows="3" placeholder="一句话说清这篇写了什么">' + esc(p.excerpt || '') + '</textarea></label>' +
              '<label class="admin-switch"><input type="checkbox" data-pf="pin"' + (p.pin ? ' checked' : '') + ' />' +
                '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
                '<span class="admin-switch__text">置顶这篇</span></label>' +
              '<label class="admin-switch"><input type="checkbox" data-pf="draft"' + (p.draft ? ' checked' : '') + ' />' +
                '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
                '<span class="admin-switch__text">存为草稿（前台不显示）</span></label>' +
            '</div>' +
          '</div>' +
          '<div class="post-editor__bar">' +
            '<button class="btn btn--primary" type="button" id="postSave" data-save-primary>💾 保存</button>' +
            '<button class="btn btn--ghost" type="button" id="postPreview">👁 预览</button>' +
            '<button class="btn btn--ghost" type="button" id="postCancel">取消</button>' +
            '<span class="post-editor__count" id="postCount">' + esc(fmtChars(st.chars)) + ' · 约 ' + st.minutes + ' 分钟</span>' +
            '<span class="edit-keyhint"><kbd>⌘S</kbd> 保存 · <kbd>Esc</kbd> 取消</span>' +
          '</div>' +
          '<div class="post-editor__preview" id="postPreviewBox" hidden></div>' +
        '</div>' +
      '</div>';
  }

  function postsPanel() {
    var list = postsSorted();
    var drafts = list.filter(function (p) { return p.draft; }).length;
    return (editing ? postEditorHtml() : '') +
      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>文章</h2>' +
            '<p>前台「文章」页的内容。写完立刻能在 <code>#/post</code> 看到（草稿除外）。</p></div>' +
          '<span class="admin-count">' + list.length + ' 篇' + (drafts ? ' · ' + drafts + ' 草稿' : '') + '</span>' +
        '</div>' +
        '<div class="admin-toolbar">' +
          '<button class="btn btn--primary" type="button" id="postNew">＋ 新建文章</button>' +
          '<button class="btn btn--ghost" type="button" id="postImport">📥 导入 .md 文件</button>' +
          '<div class="admin-search">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>' +
            '<input type="search" id="postSearch" placeholder="搜标题 / 标签 / 正文…" value="' + esc(postQuery) + '" autocomplete="off" aria-label="搜索文章" />' +
          '</div>' +
          '<input type="file" id="postFile" accept=".md,.markdown,.txt,text/markdown" multiple hidden />' +
        '</div>' +
        '<div id="postListBox">' + postListHtml() + '</div>' +
        '<p class="admin-tip">' +
          '<b>导入 .md</b>：可以一次选多篇。标题优先取文件里的 <code># 标题</code>（或 front-matter 的 <code>title</code>），' +
          '否则用文件名；日期取文件修改时间，也可以用 front-matter 的 <code>date</code>；' +
          '<code>tags</code> 支持 <code>[随笔, 建站]</code> 这种写法。' +
        '</p>' +
        '<p class="admin-tip">文章和别的后台数据一样只存在<b>这台浏览器</b>里。想让所有访客都看到，' +
          '到「发布上线」页导出 <code>site.json</code> 再同步，或者直接改 <code>content/site.json</code> 的 <code>posts</code>。</p>' +
      '</div>';
  }

  /* ---- 编辑器读写 ---- */
  function collectEditor(body) {
    var g = function (k) {
      var el = body.querySelector('[data-pf="' + k + '"]');
      return el ? el.value : '';
    };
    var ck = function (k) {
      var el = body.querySelector('[data-pf="' + k + '"]');
      return !!(el && el.checked);
    };
    var tags = g('tags').split(/[,，、;；\s]+/)
      .map(function (t) { return t.trim().replace(/^#/, ''); })
      .filter(Boolean);
    return {
      title: g('title').trim() || '未命名文章',
      date: g('date') || todayStr(),
      tags: tags.filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 8),
      excerpt: g('excerpt').trim(),
      body: g('body'),
      pin: ck('pin'),
      draft: ck('draft')
    };
  }

  function saveEditor(root, body) {
    if (!editing) return;
    var data = collectEditor(body);
    clearFieldError(body);
    if (!data.title.trim()) {
      fieldError(body, '[data-pf="title"]', '文章得有标题，列表和搜索结果都靠它认');
      return;
    }
    if (!data.body.trim()) {
      fieldError(body, '[data-pf="body"]', '正文还是空的 —— 真不想写就先「存为草稿」也行，但正文总得有点东西');
      return;
    }
    var list = Store.postsAll();
    var key;
    if (editing.isNew) {
      key = newPostId();
      data.id = key;
      list.unshift(data);
    } else {
      key = editing.id;
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === key) { idx = i; break; }
      if (idx < 0) { list.unshift(Object.assign({ id: key }, data)); }
      else list[idx] = Object.assign({}, list[idx], data, { id: key });
    }
    if (Store.setPosts(list) === false) {
      toast('浏览器存不下了（localStorage 满了），先导出备份再删点旧文章');
      return;
    }
    /* 存完就退出编辑器，回到列表（不然会以为没保存上） */
    editing = null;
    savedId = key;
    toast(data.draft ? '已存草稿 ✦ 前台暂时看不到' : inPreviewOnce()
      ? '已存进草稿 ✦ 预览里立刻能看见；到「发布上线」点 🚀 才推上线'
      : '已存进草稿 ✦ 导出 site.json 并同步后才上前台');
    refreshBody(root);
    var row = root.querySelector('.post-admin-row.is-saved');
    if (row) {
      try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    }
  }

  /* ---- 导入 .md ---- */
  /* 简单 front-matter：--- 之间的 title / date / tags / excerpt */
  function parseFrontMatter(text) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    if (!m) return { meta: {}, body: text };
    var meta = {};
    m[1].split(/\r?\n/).forEach(function (line) {
      var kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line.trim());
      if (!kv) return;
      var k = kv[1].toLowerCase();
      var v = kv[2].trim().replace(/^["']|["']$/g, '');
      if (k === 'tags' || k === 'tag') {
        meta.tags = v.replace(/^\[|\]$/g, '').split(/[,，、]/)
          .map(function (s) { return s.trim().replace(/^["'#]|["']$/g, ''); })
          .filter(Boolean);
      } else meta[k] = v;
    });
    return { meta: meta, body: text.slice(m[0].length) };
  }

  /* 文件名 → 标题 + 日期：2026-09-01-我的文章.md → 「我的文章」+ 2026-09-01 */
  function infoFromFileName(name) {
    var base = String(name || '').replace(/\.(md|markdown|txt)$/i, '').trim();
    var out = { title: '', date: '' };
    var md = /^(\d{4})[-_.](\d{1,2})[-_.](\d{1,2})[-_. ]*(.+)$/.exec(base);
    if (md) {
      function p2(n) { return (n.length < 2 ? '0' : '') + n; }
      var mm = +md[2], dd = +md[3];
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) out.date = md[1] + '-' + p2(md[2]) + '-' + p2(md[3]);
      base = md[4];
    }
    base = base.replace(/^\d+[.\-_ ]+/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    out.title = base;
    return out;
  }

  function importMdFiles(root, files) {
    var arr = Array.prototype.slice.call(files || []);
    if (!arr.length) return;
    var out = [];
    var pending = arr.length;
    arr.forEach(function (f) {
      var fr = new FileReader();
      fr.onerror = function () { done(); };
      fr.onload = function () {
        var raw = String(fr.result || '');
        var fm = parseFrontMatter(raw);
        var body = fm.body.replace(/^\s+/, '');
        var fileInfo = infoFromFileName(f.name);
        var title = fm.meta.title || '';
        if (!title) {
          var h1 = /^#[ \t]+(.+?)[ \t]*$/m.exec(body);
          title = h1 ? h1[1].trim() : (fileInfo.title || '未命名文章');
        }
        var d = fm.meta.date ? String(fm.meta.date).slice(0, 10) : '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          if (fileInfo.date) d = fileInfo.date;
          else {
            var lm = f.lastModified ? new Date(f.lastModified) : new Date();
            function p2(n) { return (n < 10 ? '0' : '') + n; }
            d = lm.getFullYear() + '-' + p2(lm.getMonth() + 1) + '-' + p2(lm.getDate());
          }
        }
        out.push({
          id: newPostId(),
          title: title.slice(0, 120),
          date: d,
          tags: Array.isArray(fm.meta.tags) ? fm.meta.tags : [],
          excerpt: fm.meta.excerpt || '',
          body: body,
          pin: false,
          draft: false
        });
        done();
      };
      fr.readAsText(f);
    });

    function done() {
      pending--;
      if (pending > 0) return;
      if (!out.length) { toast('没读到内容，换个文件试试'); return; }
      var list = Store.postsAll();
      out.forEach(function (p) { list.unshift(p); });
      if (Store.setPosts(list) === false) {
        toast('浏览器存不下了，先清理一些旧文章再导入');
        return;
      }
      toast('已导入 ' + out.length + ' 篇' + (out.length === 1 ? '，可以接着改' : ''));
      if (out.length === 1) editing = { id: out[0].id, isNew: false };
      refreshBody(root);
    }
  }

  /* 只重绘文章列表（搜索时用，不动编辑器里正在写的内容） */
  function refreshPostList(root) {
    var box = root.querySelector('#postListBox');
    if (box) box.innerHTML = postListHtml();
    syncSide(root);
  }

  function bindPosts(root, body) {
    var newBtn = body.querySelector('#postNew');
    if (newBtn) newBtn.addEventListener('click', function () {
      editing = { id: '', isNew: true };
      savedId = '';
      postQuery = '';
      refreshBody(root);
      var t = root.querySelector('[data-pf="title"]');
      if (t) t.focus();
    });

    var impBtn = body.querySelector('#postImport');
    var impFile = body.querySelector('#postFile');
    if (impBtn && impFile) {
      impBtn.addEventListener('click', function () { impFile.click(); });
      impFile.addEventListener('change', function () {
        importMdFiles(root, impFile.files);
        impFile.value = '';
      });
    }

    var search = body.querySelector('#postSearch');
    if (search) search.addEventListener('input', function () {
      postQuery = search.value;
      refreshPostList(root);
    });

    /* 列表里的行内操作 */
    var listBox = body.querySelector('#postListBox');
    if (listBox) listBox.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-post-op]');
      if (!btn) return;
      var row = btn.closest('.post-admin-row');
      var pid = row && row.getAttribute('data-pid');
      var op = btn.getAttribute('data-post-op');
      if (!pid) return;

      if (op === 'edit') {
        editing = { id: pid, isNew: false };
        savedId = '';
        refreshBody(root);
        var ta = root.querySelector('#postBody');
        if (ta) { try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e1) {} }
        return;
      }
      if (op === 'view') {
        var a = app();
        if (a.openPost) a.openPost(pid);
        return;
      }
      if (op === 'pin') {
        var on = false;
        Store.setPosts(Store.postsAll().map(function (p) {
          if (p.id !== pid) return p;
          p.pin = !p.pin;
          on = p.pin;
          return p;
        }));
        toast(on ? '已置顶' : '已取消置顶');
        refreshBody(root);
        return;
      }
      if (op === 'del') {
        if (!armedNow('post', pid, -1)) {
          arm('post', pid, -1);
          toast('再点一次确认删除');
          btn.classList.add('is-danger');
          btn.textContent = '确认删除？';
          return;
        }
        armed = null;
        Store.setPosts(Store.postsAll().filter(function (p) { return p.id !== pid; }));
        if (editing && editing.id === pid) editing = null;
        toast('已删除');
        refreshBody(root);
      }
    });

    /* 编辑器 */
    var saveBtn = body.querySelector('#postSave');
    if (!saveBtn) return;
    var bodyEl = body.querySelector('#postBody');
    var countEl = body.querySelector('#postCount');
    var pvBtn = body.querySelector('#postPreview');
    var pvBox = body.querySelector('#postPreviewBox');
    bindMarkdown(root, body, bodyEl);

    function syncCount() {
      if (!bodyEl || !countEl) return;
      var st = mdStats(bodyEl.value);
      countEl.textContent = fmtChars(st.chars) + ' · 约 ' + st.minutes + ' 分钟';
    }
    if (bodyEl) {
      bodyEl.addEventListener('input', debounce(function () {
        syncCount();
        if (pvBox && !pvBox.hidden) pvBox.innerHTML = '<div class="md">' + (MD ? MD.render(bodyEl.value) : '') + '</div>';
      }, 220));
    }

    saveBtn.addEventListener('click', function () { saveEditor(root, body); });

    var cancelBtn = body.querySelector('#postCancel');
    if (cancelBtn) cancelBtn.addEventListener('click', function () {
      guardUnsaved(function () {
        editing = null;
        refreshBody(root);
      });
    });

    if (pvBtn && pvBox) pvBtn.addEventListener('click', function () {
      if (!pvBox.hidden) { pvBox.hidden = true; pvBtn.textContent = '👁 预览'; return; }
      pvBox.innerHTML = '<div class="md">' + (MD && bodyEl ? MD.render(bodyEl.value) : '') + '</div>';
      pvBox.hidden = false;
      pvBtn.textContent = '👁 收起预览';
      try { pvBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e2) {}
    });
  }

  /* ======================= 分享条目 ======================= */
  /* 列表按 Store 里排好的顺序（日期倒序），下标即真实下标，改完回写不会错位。
     v129 起：**全部都列出来**（以前只铺前 60 条，后面 600 多条被藏起来要去搜），
     一行最多三列（一列一行太占地方），点「编辑」**就在这一行原地展开**，
     不跳到别处、也不弹窗，改完/取消就自己收回去。 */
  function feedCellHtml(f, i) {
    var isNew = i < 0;
    var editing = !!(feedEditing && (isNew ? feedEditing.isNew : (!feedEditing.isNew && feedEditing.idx === i)));
    if (editing) {
      return '<div class="post-admin-row is-editing is-open" data-fidx="' + i + '">' +
          feedFormHtml(f, isNew) +
        '</div>';
    }
    var tags = (f.tags || []).map(function (t) { return '#' + t; }).join(' ');
    var inner = String(f.url || '').charAt(0) === '#';
    return '<div class="post-admin-row" data-fidx="' + i + '">' +
        '<div class="post-admin-row__main">' +
          '<div class="post-admin-row__title">' +
            (f.pin ? '<span class="post-admin-row__badge post-admin-row__badge--pin">📌 置顶</span>' : '') +
            '<span>' + esc(f.title) + '</span>' +
            (f.img ? '<span class="post-admin-row__badge post-admin-row__badge--pic">🖼 有图</span>' : '') +
            (inner ? '<span class="post-admin-row__badge">站内</span>' : '') +
          '</div>' +
          '<div class="post-admin-row__meta">' + esc(f.date || '未标日期') +
            (tags ? ' · ' + esc(tags) : '') +
            (f.desc ? ' · ' + esc(f.desc.slice(0, 42)) + (f.desc.length > 42 ? '…' : '') : '') +
          '</div>' +
        '</div>' +
        '<div class="post-admin-row__ops">' +
          '<button type="button" data-feed-op="pin">' + (f.pin ? '取消置顶' : '📌 置顶') + '</button>' +
          '<button type="button" data-feed-op="edit">编辑</button>' +
          '<button type="button" data-feed-op="view">查看</button>' +
          '<button type="button" data-feed-op="del" class="is-danger">删除</button>' +
        '</div>' +
      '</div>';
  }

  function feedListHtml() {
    var list = Store.feedAll();
    var q = norm(feedQuery);
    /* 保留原数组下标：编辑靠它定位，不能因为筛选就错位 */
    var hits = [];
    list.forEach(function (f, i) {
      if (q) {
        var hay = norm(f.title + f.desc + f.url + (f.tags || []).join(''));
        if (hay.indexOf(q) < 0) return;
      }
      hits.push({ f: f, i: i });
    });
    var cells = (feedEditing && feedEditing.isNew) ? feedCellHtml(null, -1) : '';
    cells += hits.map(function (x) { return feedCellHtml(x.f, x.i); }).join('');
    if (!cells) {
      return list.length
        ? '<p class="admin-empty">没有匹配「' + esc(feedQuery) + '」的分享。</p>'
        : '<p class="admin-empty">还没有分享条目。点上面的「＋ 新增分享」，或者到「备份」页恢复默认数据。</p>';
    }
    return '<div class="feed-admin-list">' + cells + '</div>';
  }

  /* 预览用的是一张真卡片（和前台同一套 .feed-card 样式，只是换成 div 防止误点跳走） */
  function feedAdminImgOk(u) { return /^(data:image\/|https?:\/\/|assets\/|\/|\.\/)/i.test(String(u || '').trim()); }
  function feedPreviewHtml(f) {
    var inner = String(f.url || '').charAt(0) === '#';
    var img = feedAdminImgOk(f.img) ? String(f.img).trim() : '';
    var tags = (f.tags || []).map(function (t) {
      return '<span class="tag">#' + esc(t) + '</span>';
    }).join('');
    return '<div class="feed-card' + (img ? ' feed-card--img' : '') + (f.pin ? ' is-pinned' : '') + '">' +
        '<span class="feed-card__body">' +
          (f.pin ? '<span class="feed-card__pin">📌 置顶</span>' : '') +
          '<span class="feed-card__title">' + esc(f.title || '标题会显示在这里') +
            (inner || !f.url ? '' : ' ↗') + '</span>' +
          '<p class="feed-card__desc">' + esc(f.desc || '描述会显示在这里，写一两句就够了。') + '</p>' +
          '<span class="feed-card__tags">' + tags + '</span>' +
        '</span>' +
        (img ? '<img class="feed-card__thumb" src="' + esc(img) + '" alt="" />' : '') +
      '</div>';
  }

  /* 编辑表单：原来是一张独立的卡片（点了「编辑」要跑到页面顶上去），
     v129 起就长在那一行里面 —— 就地展开、就地收起。 */
  function feedFormHtml(f, isNew) {
    if (!f) f = { date: todayStr(), title: '', url: '', desc: '', tags: [] };
    var fImg = String(f.img || '');
    var fImgData = fImg.indexOf('data:') === 0;
    return '<div class="feed-form">' +
        '<div class="feed-form__head">' +
          '<b>' + (isNew ? '＋ 新增分享' : '✎ 正在编辑') + '</b>' +
          (isNew ? '' : '<span class="feed-form__name">' + esc(f.title || '未命名') + '</span>') +
          '<span class="feed-form__date">' + esc(f.date || '') + '</span>' +
        '</div>' +
        '<div class="post-editor">' +
          '<div class="post-editor__grid">' +
            '<div>' +
              '<label class="admin-field"><span class="admin-field__label">标题</span>' +
                '<input type="text" data-ff="title" value="' + esc(f.title) + '" ' +
                  'placeholder="这条分享讲什么，一句话" maxlength="120" /></label>' +
              '<label class="admin-field"><span class="admin-field__label">链接<em>站内页面写 #/nav 这种；留空就是纯文字卡</em></span>' +
                '<input type="text" data-ff="url" value="' + esc(f.url) + '" spellcheck="false" ' +
                  'placeholder="https://example.com 或 #/nav（可以留空）" /></label>' +
              '<label class="admin-field"><span class="admin-field__label">描述<em>一两句话，回车换行会原样显示</em></span>' +
                '<textarea data-ff="desc" rows="4" placeholder="它是什么、好在哪，随手写两句">' + esc(f.desc) + '</textarea></label>' +
            '</div>' +
            '<div>' +
              '<label class="admin-field"><span class="admin-field__label">日期</span>' +
                '<input type="date" data-ff="date" value="' + esc(f.date) + '" /></label>' +
              '<label class="admin-field"><span class="admin-field__label">标签<em>逗号分隔</em></span>' +
                '<input type="text" data-ff="tags" value="' + esc((f.tags || []).join(', ')) +
                  '" placeholder="工具, 设计" /></label>' +
              '<label class="sn-check feed-pincheck"><input type="checkbox" data-ff="pin"' +
                (f.pin ? ' checked' : '') + ' /><span>📌 置顶 <em>排在分享页最前面，不受日期限制</em></span></label>' +
            '</div>' +
          '</div>' +
          /* v225：卡片缩略图（可选）。上传的图压到 720px 内，或直接填图片网址 */
          '<div class="admin-sub">卡片图片<em>可选：有图时分享卡片右侧多一张 96×96 缩略图；没图保持原样</em></div>' +
          '<div class="feed-imgpick">' +
            '<div class="feed-imgpick__prev" id="feedImgPrev">' +
              (feedAdminImgOk(fImg) ? '<img src="' + esc(fImg) + '" alt="" />' : '<span>无图</span>') +
            '</div>' +
            '<div class="feed-imgpick__body">' +
              '<div class="feed-imgpick__ops">' +
                '<button class="btn btn--ghost btn--mini" type="button" data-ff-pick="img">📁 上传图片</button>' +
                '<button class="btn btn--ghost btn--mini" type="button" data-ff-clear="img"' +
                  (fImg ? '' : ' disabled') + '>↺ 清除图片</button>' +
              '</div>' +
              '<input type="hidden" data-ff="img" value="' + esc(fImg) + '" />' +
              '<input type="text" class="feed-imgpick__url" data-ff-url="img" value="' +
                (fImgData ? '' : esc(fImg)) + '" spellcheck="false" placeholder="' +
                (fImgData ? '当前用的是上传的图片（粘图片网址可替换）' : '图片网址 https://… 或点上面上传（可选）') + '" />' +
              '<input type="file" accept="image/*" hidden data-ff-file="img" />' +
            '</div>' +
          '</div>' +
          '<div class="post-editor__bar">' +
            '<button class="btn btn--primary" type="button" id="feedSave" data-save-primary>💾 保存</button>' +
            '<button class="btn btn--ghost" type="button" id="feedCancel">取消</button>' +
            '<span class="post-editor__count">前台卡片效果 ↓</span>' +
            '<span class="edit-keyhint"><kbd>⌘S</kbd> 保存 · <kbd>Esc</kbd> 取消</span>' +
          '</div>' +
          '<div class="post-editor__preview feed-preview" id="feedPreview">' + feedPreviewHtml(f) + '</div>' +
        '</div>' +
      '</div>';
  }

  function feedPanel() {
    var list = Store.feedAll();
    var days = {};
    list.forEach(function (f) { if (f.date) days[f.date] = 1; });
    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>分享</h2>' +
            '<p>前台「分享」页的时间线内容，按日期倒序分组显示，改完立刻生效。' +
              '这里的条目<b>全部列出来</b>，点「编辑」就在那一行原地展开。</p></div>' +
          '<span class="admin-count">' + list.length + ' 条 · ' + Object.keys(days).length + ' 个记录日</span>' +
        '</div>' +
        '<div class="admin-toolbar">' +
          '<button class="btn btn--primary" type="button" id="feedNew">＋ 新增分享</button>' +
          '<div class="admin-search">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>' +
            '<input type="search" id="feedSearch" placeholder="搜标题 / 描述 / 标签 / 链接…" value="' + esc(feedQuery) + '" autocomplete="off" aria-label="搜索分享" />' +
          '</div>' +
        '</div>' +
        '<div id="feedListBox">' + feedListHtml() + '</div>' +
        '<p class="admin-tip">' +
          '<b>链接</b>可以填站外网址，也可以填站内页面（<code>#/nav</code>、<code>#/post</code>、<code>#/post/文章id</code>）；' +
          '站内链接不会新开窗口。<b>标签</b>用逗号分隔，会变成分享页顶部的筛选胶囊。' +
        '</p>' +
        '<p class="admin-tip">分享条目和别的后台数据一样只存在<b>这台浏览器</b>里。想让所有访客都看到，' +
          '到「发布上线」页导出 <code>site.json</code> 再同步，或者直接改 <code>content/site.json</code> 的 <code>feed</code>。</p>' +
      '</div>';
  }

  function collectFeedForm(body) {
    var g = function (k) {
      var el = body.querySelector('[data-ff="' + k + '"]');
      return el ? el.value : '';
    };
    var tags = g('tags').split(/[,，、;；\s]+/)
      .map(function (t) { return t.trim().replace(/^#/, ''); })
      .filter(Boolean);
    var pinEl = body.querySelector('[data-ff="pin"]');
    var out = {
      date: g('date') || todayStr(),
      title: g('title').trim(),
      url: g('url').trim(),
      desc: g('desc').trim(),
      tags: tags.filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 6)
    };
    if (pinEl && pinEl.checked) out.pin = true;
    var img = g('img').trim();
    if (img) out.img = img;
    return out;
  }

  function saveFeed(root, body) {
    var data = collectFeedForm(body);
    clearFieldError(body);
    if (!data.title) {
      fieldError(body, '[data-ff="title"]', '标题得填一个 —— 列表里靠它认条目，搜索也靠它');
      return;
    }
    /* v141：链接不再是必填 —— 留空就是一条「只有文字、点了不跳」的分享（比如站点公告），
       前台会渲染成 .feed-card--nolink。以前这里硬拦着，连带那两条本来就没链接的老条目都改不动。 */
    var list = Store.feedAll();
    if (feedEditing && !feedEditing.isNew && list[feedEditing.idx]) list[feedEditing.idx] = data;
    else list.unshift(data);
    if (Store.setFeed(list) === false) {
      toast('浏览器存不下了（localStorage 满了），先导出备份再删点旧内容');
      return;
    }
    feedEditing = null;
    toast(inPreviewOnce()
      ? '已存进草稿 ✦ 预览里立刻能看见；到「发布上线」点 🚀 才推上线'
      : '已存进草稿 ✦ 导出 site.json 并同步后，前台「分享」页才会变');
    refreshBody(root);
  }

  function refreshFeedList(root) {
    var box = root.querySelector('#feedListBox');
    if (box) box.innerHTML = feedListHtml();
    syncSide(root);
  }

  function bindFeed(root, body) {
    /* 打开（或关闭）某一行的编辑器：重绘之后把那一格滚到眼前、光标落到标题上。
       不这么做的话，点到下面几百条里的某一条时，一重绘人就不知道编辑框在哪了。 */
    function focusEditor() {
      var cell = root.querySelector('.feed-admin-list .post-admin-row.is-open');
      if (cell) {
        try { cell.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        catch (e) { try { cell.scrollIntoView(); } catch (e2) {} }
      }
      var t = root.querySelector('[data-ff="title"]');
      if (t) { try { t.focus({ preventScroll: true }); } catch (e3) { t.focus(); } }
    }

    var newBtn = body.querySelector('#feedNew');
    if (newBtn) newBtn.addEventListener('click', function () {
      feedEditing = { idx: -1, isNew: true };
      feedQuery = '';
      refreshBody(root);
      focusEditor();
    });

    var search = body.querySelector('#feedSearch');
    if (search) search.addEventListener('input', function () {
      feedQuery = search.value;
      refreshFeedList(root);
    });

    var listBox = body.querySelector('#feedListBox');
    if (listBox) listBox.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-feed-op]');
      if (!btn) return;
      var row = btn.closest('[data-fidx]');
      var idx = row ? +row.getAttribute('data-fidx') : -1;
      var op = btn.getAttribute('data-feed-op');
      if (idx < 0) return;

      if (op === 'pin') {
        var list = Store.feedAll();
        if (!list[idx]) return;
        if (list[idx].pin) delete list[idx].pin; else list[idx].pin = true;
        Store.setFeed(list);
        toast(list[idx].pin ? '已置顶 📌 分享页最前面就是它' : '已取消置顶');
        refreshBody(root);
        return;
      }
      if (op === 'edit') {
        feedEditing = { idx: idx, isNew: false };
        refreshBody(root);
        focusEditor();
        return;
      }
      if (op === 'view') {
        if (app().go) app().go('share');
        return;
      }
      if (op === 'del') {
        if (!armedNow('feed', idx, -1)) {
          arm('feed', idx, -1);
          toast('再点一次确认删除');
          btn.textContent = '确认删除？';
          return;
        }
        armed = null;
        var list = Store.feedAll();
        list.splice(idx, 1);
        Store.setFeed(list);
        if (feedEditing && feedEditing.idx === idx) feedEditing = null;
        toast('已删除');
        refreshBody(root);
      }
    });

    var saveBtn = body.querySelector('#feedSave');
    if (!saveBtn) return;
    var pvBox = body.querySelector('#feedPreview');

    /* 边打字边更新预览 */
    var repaint = debounce(function () {
      if (pvBox) pvBox.innerHTML = feedPreviewHtml(collectFeedForm(body));
    }, 180);
    body.querySelectorAll('[data-ff]').forEach(function (el) {
      el.addEventListener('input', repaint);
      el.addEventListener('change', repaint);
    });

    /* v225：卡片图片 —— 上传（压到 720px）/ 填网址 / 清除。实际值在隐藏的 data-ff="img" 里 */
    var ffImg = body.querySelector('[data-ff="img"]');
    var ffImgUrl = body.querySelector('[data-ff-url="img"]');
    var ffImgFile = body.querySelector('[data-ff-file="img"]');
    var ffImgPrev = body.querySelector('#feedImgPrev');
    var ffImgClear = body.querySelector('[data-ff-clear="img"]');
    var ffImgPick = body.querySelector('[data-ff-pick="img"]');
    function paintFeedImg() {
      var v = ffImg ? ffImg.value : '';
      if (ffImgPrev) ffImgPrev.innerHTML = feedAdminImgOk(v)
        ? '<img src="' + esc(v) + '" alt="" />' : '<span>无图</span>';
      if (ffImgClear) ffImgClear.disabled = !v;
    }
    if (ffImgPick && ffImgFile) ffImgPick.addEventListener('click', function () { ffImgFile.click(); });
    if (ffImgFile) ffImgFile.addEventListener('change', function () {
      var file = ffImgFile.files && ffImgFile.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast('图片超过 8MB，换一张小一点的吧'); ffImgFile.value = ''; return; }
      shrinkImage(file, function (dataUrl) {
        if (!dataUrl || !ffImg) return;
        ffImg.value = dataUrl;
        if (ffImgUrl) { ffImgUrl.value = ''; ffImgUrl.placeholder = '当前用的是上传的图片（粘图片网址可替换）'; }
        paintFeedImg();
        repaint();
      }, 720);
      ffImgFile.value = '';
    });
    if (ffImgUrl && ffImg) ffImgUrl.addEventListener('input', function () {
      ffImg.value = ffImgUrl.value.trim();
      paintFeedImg();
      repaint();
    });
    if (ffImgClear && ffImg) ffImgClear.addEventListener('click', function () {
      ffImg.value = '';
      if (ffImgUrl) { ffImgUrl.value = ''; ffImgUrl.placeholder = '图片网址 https://… 或点上面上传（可选）'; }
      paintFeedImg();
      repaint();
    });

    saveBtn.addEventListener('click', function () { saveFeed(root, body); });

    var cancelBtn = body.querySelector('#feedCancel');
    if (cancelBtn) cancelBtn.addEventListener('click', function () {
      guardUnsaved(function () {
        feedEditing = null;
        refreshBody(root);
      });
    });
  }

  /* ======================= 主题 & 阅读 ======================= */
  var ACCENT_LABELS = {
    aurora: '极光', ocean: '海洋', sunset: '落日', forest: '森林',
    grape: '葡萄', sakura: '樱粉', ink: '墨灰'
  };
  var READ_LINES = [[1.6, '紧凑 · 1.6'], [1.75, '标准 · 1.75'], [1.95, '舒展 · 1.95'], [2.1, '宽松 · 2.1']];
  var READ_WIDTHS = [[680, '窄 · 680'], [760, '偏窄 · 760'], [820, '标准 · 820'], [900, '偏宽 · 900'], [980, '宽 · 980']];

  /* 当前配色叫什么：预设色板 → 名字；自定义 → 命中「我的配色」就显示那套的名字 */
  function accentDisplayName(t) {
    t = t || {};
    if (t.accent !== 'custom') return ACCENT_LABELS[t.accent] || t.accent || '自定义';
    var list = Store.presets();
    for (var i = 0; i < list.length; i++) if (list[i].color === t.accentColor) return list[i].name;
    return '自定义';
  }
  /* 一个主色 → 三色渐变（借前台那套色相推算，保证小圆点和真实配色一致） */
  function presetTrio(color) {
    var fn = app().trioFor;
    if (typeof fn === 'function') {
      try { return fn({ accent: 'custom', accentColor: color }); } catch (e) {}
    }
    return [color, color, color];
  }

  function lookPanel() {
    var c = Store.get();
    var t = c.theme, r = c.read;
    var accents = app().accents || {};
    var ids = (Store.ACCENTS || Object.keys(ACCENT_LABELS)).filter(function (id) { return id !== 'custom'; });

    var swatches = ids.map(function (id) {
      var trio = accents[id] || ['#7c9cff', '#b47cff', '#4fe3d0'];
      return '<button class="look-swatch' + (t.accent === id ? ' is-active' : '') + '" type="button"' +
          ' data-accent="' + id + '" title="' + esc(ACCENT_LABELS[id] || id) + '">' +
          '<span class="look-swatch__dot" style="background:linear-gradient(135deg,' + trio.join(',') + ')"></span>' +
          '<span class="look-swatch__name">' + esc(ACCENT_LABELS[id] || id) + '</span>' +
        '</button>';
    }).join('');

    /* 我的配色：自己存过的几套，点一下就切回去 */
    var presets = Store.presets();
    var isCustom = t.accent === 'custom';
    var curColor = String(t.accentColor || '').toLowerCase();

    var presetHtml = presets.map(function (p) {
      var trio = presetTrio(p.color);
      var on = isCustom && p.color === curColor;
      if (presetRenaming === p.id) {
        return '<div class="look-preset is-editing">' +
            '<span class="look-preset__dot" style="background:linear-gradient(135deg,' + trio.join(',') + ')"></span>' +
            '<input class="look-preset__input" type="text" maxlength="12" value="' + esc(p.name) + '"' +
              ' data-ren-input="' + esc(p.id) + '" aria-label="配色名称" />' +
          '</div>';
      }
      return '<div class="look-preset' + (on ? ' is-active' : '') + '" data-preset="' + esc(p.id) + '">' +
          '<button class="look-preset__main" type="button" data-apply="' + esc(p.id) + '"' +
            ' title="切到「' + esc(p.name) + '」 ' + esc(p.color) + '">' +
            '<span class="look-preset__dot" style="background:linear-gradient(135deg,' + trio.join(',') + ')"></span>' +
            '<span class="look-preset__name">' + esc(p.name) + '</span>' +
            '<code>' + esc(p.color) + '</code>' +
          '</button>' +
          '<button class="look-preset__act" type="button" data-ren="' + esc(p.id) + '" title="改名" aria-label="改名">✎</button>' +
          '<button class="look-preset__act look-preset__act--del" type="button" data-del="' + esc(p.id) + '" title="删除" aria-label="删除">×</button>' +
        '</div>';
    }).join('');

    var full = presets.length >= (Store.MAX_PRESETS || 8);

    var presetBox = '<div class="look-sub">' +
        '<b>我的配色</b><em>' +
          (presets.length ? '点一下就切回去 · ✎ 改名 · × 删除（最多 ' + (Store.MAX_PRESETS || 8) + ' 套）'
                          : '调好上面的颜色，点「＋ 存为配色」就会存在这里')
        + '</em></div>' +
      (presets.length
        ? '<div class="look-presets" id="lookPresets">' + presetHtml + '</div>'
        : '<div class="look-presets is-empty" id="lookPresets"><p class="look-empty">还没有存过配色。</p></div>');

    var sizeOpts = [14, 15, 16, 17, 18, 20];

    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>配色主题</h2>' +
            '<p>换一组强调色，全站的渐变、按钮、高光、背景极光会一起变，改完立刻生效。</p></div>' +
          '<span class="admin-count" id="lookAccentName">' + esc(accentDisplayName(t)) + '</span>' +
        '</div>' +
        '<div class="look-swatches" id="lookSwatches">' + swatches + '</div>' +
        '<div class="look-color' + (isCustom ? ' is-active' : '') + '">' +
          '<input type="color" data-theme-f="accentColor" value="' + esc(t.accentColor) + '" aria-label="自定义主色" />' +
          '<div class="look-color__txt"><b>自定义主色</b>' +
            '<em>点左边的色块挑，或右边直接敲色值</em></div>' +
          '<div class="look-color__side">' +
            /* 直接敲色值：支持 #ff1d55 / ff1d55 / #f15，回车或失焦生效 */
            '<label class="look-hex" title="直接输入色值，比如 #ff1d55（也可以只敲 ff1d55 或 #f15）">' +
              '<span aria-hidden="true">HEX</span>' +
              '<input id="lookHexInput" type="text" inputmode="text" autocomplete="off" spellcheck="false"' +
                ' maxlength="7" placeholder="#ff1d55" aria-label="直接输入色值"' +
                ' value="' + esc(t.accentColor) + '" />' +
            '</label>' +
            '<button class="btn btn--ghost look-save" type="button" id="lookSavePreset"' +
              (full ? ' disabled title="已经存满 ' + (Store.MAX_PRESETS || 8) + ' 套了，先删一套再存"'
                    : ' title="把这个颜色存进「我的配色」"') +
              '>＋ 存为配色</button>' +
          '</div>' +
        '</div>' +
        presetBox +
        '<div class="admin-grid2">' +
          '<label class="admin-field"><span class="admin-field__label">背景极光<em>页面上那几团光晕</em></span>' +
            '<select data-theme-f="glow">' +
              '<option value="strong"' + (t.glow === 'strong' ? ' selected' : '') + '>强 · 气氛更足</option>' +
              '<option value="normal"' + (t.glow === 'normal' ? ' selected' : '') + '>标准</option>' +
              '<option value="off"' + (t.glow === 'off' ? ' selected' : '') + '>关掉 · 更干净</option>' +
            '</select></label>' +
          '<label class="admin-field"><span class="admin-field__label">圆角<em>卡片、按钮、输入框</em></span>' +
            '<select data-theme-f="radius">' +
              '<option value="small"' + (t.radius === 'small' ? ' selected' : '') + '>小 · 干练</option>' +
              '<option value="normal"' + (t.radius === 'normal' ? ' selected' : '') + '>标准</option>' +
              '<option value="large"' + (t.radius === 'large' ? ' selected' : '') + '>大 · 圆润</option>' +
            '</select></label>' +
        '</div>' +
        '<div class="admin-grid2">' +
          '<label class="admin-field"><span class="admin-field__label">默认主题<em>没手动切过的新访客进站时用哪个</em></span>' +
            '<select data-site="themeDefault">' +
              '<option value="dark"' + (c.themeDefault === 'dark' ? ' selected' : '') + '>暗色</option>' +
              '<option value="light"' + (c.themeDefault === 'light' ? ' selected' : '') + '>明亮</option>' +
              '<option value="auto"' + (c.themeDefault === 'auto' ? ' selected' : '') + '>跟随系统</option>' +
            '</select></label>' +
          '<label class="admin-field"><span class="admin-field__label">卡片密度<em>导航页一行放几个站点</em></span>' +
            '<select data-site="cardDensity">' +
              '<option value="compact"' + (c.cardDensity === 'compact' ? ' selected' : '') + '>紧凑 · 一屏装最多</option>' +
              '<option value="normal"' + (c.cardDensity !== 'compact' && c.cardDensity !== 'comfy' ? ' selected' : '') + '>标准</option>' +
              '<option value="comfy"' + (c.cardDensity === 'comfy' ? ' selected' : '') + '>宽松 · 描述更舒展</option>' +
            '</select></label>' +
        '</div>' +
        '<div class="admin-actions"><button class="btn btn--ghost" type="button" id="lookResetTheme">↺ 恢复默认外观</button></div>' +
      '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>阅读体验</h2>' +
            '<p>只影响文章正文（<code>#/post/…</code>）。字号、行高、字体、宽度都可以按你写的东西来调。</p></div>' +
          '<span class="admin-count" id="lookReadBadge">' + r.size + 'px · ' + (r.font === 'serif' ? '衬线' : '无衬线') + '</span>' +
        '</div>' +
        '<label class="admin-field"><span class="admin-field__label">正文字号<em>手机上会自动小半号</em>' +
          '<b class="look-num" id="lookSizeOut">' + r.size + ' px</b></span>' +
          '<input type="range" data-read-f="size" min="14" max="20" step="1" value="' + r.size + '" />' +
          '<span class="look-scale">' + sizeOpts.map(function (n) { return '<i>' + n + '</i>'; }).join('') + '</span>' +
        '</label>' +
        '<div class="admin-grid2">' +
          '<label class="admin-field"><span class="admin-field__label">行高<em>正文行与行的距离</em></span>' +
            '<select data-read-f="line">' + READ_LINES.map(function (p) {
              return '<option value="' + p[0] + '"' + (Math.abs(+r.line - p[0]) < 0.01 ? ' selected' : '') + '>' + p[1] + '</option>';
            }).join('') + '</select></label>' +
          '<label class="admin-field"><span class="admin-field__label">字体</span>' +
            '<select data-read-f="font">' +
              '<option value="sans"' + (r.font !== 'serif' ? ' selected' : '') + '>系统无衬线 · 清晰</option>' +
              '<option value="serif"' + (r.font === 'serif' ? ' selected' : '') + '>衬线 · 更像纸书</option>' +
            '</select></label>' +
        '</div>' +
        '<div class="admin-grid2">' +
          '<label class="admin-field"><span class="admin-field__label">正文宽度<em>一行的长短</em></span>' +
            '<select data-read-f="width">' + READ_WIDTHS.map(function (p) {
              return '<option value="' + p[0] + '"' + (+r.width === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
            }).join('') + '</select></label>' +
          '<div class="admin-field"><span class="admin-field__label">右侧目录<em>宽屏才显示</em></span>' +
            '<label class="admin-switch"><input type="checkbox" data-read-f="toc"' + (r.toc !== false ? ' checked' : '') + ' />' +
              '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
              '<span class="admin-switch__text">显示本文目录（标题 ≥3 个时）</span></label></div>' +
        '</div>' +
        '<div class="look-preview">' +
          '<div class="look-paper">' +
            '<span class="look-paper__eyebrow">阅读效果预览</span>' +
            '<h3>壹号栈是怎么搭起来的</h3>' +
            '<p>这是一段示例正文。字号、行高、字体和宽度都会立刻反映在这里——上面调一下，下面马上变，不用保存也不用刷新。</p>' +
            '<p>写长文的时候，<b>行高</b>比字号更影响读起来累不累：中文大概 1.8–2.0 最舒服；<b>正文宽度</b>太宽眼睛要来回扫，太窄又频繁换行。</p>' +
            '<p><span class="tag">#随笔</span> <span class="tag">#建站</span></p>' +
          '</div>' +
        '</div>' +
        '<div class="admin-actions"><button class="btn btn--ghost" type="button" id="lookResetRead">↺ 恢复默认阅读设置</button></div>' +
      '</div>';
  }

  function bindLook(root, body) {
    /* 面板右上角那两个小标签跟着设置实时变，不用整块重绘 */
    function paintAccentName() {
      var el = body.querySelector('#lookAccentName');
      if (!el) return;
      el.textContent = accentDisplayName(Store.theme());
    }
    function paintReadBadge() {
      var el = body.querySelector('#lookReadBadge');
      if (!el) return;
      var r = Store.read();
      el.textContent = r.size + 'px · ' + (r.font === 'serif' ? '衬线' : '无衬线');
    }
    /* 选中的颜色如果正好是存过的某套，把那一套高亮起来 */
    function paintPresetActive(color) {
      var hit = Store.presetByColor(color);
      body.querySelectorAll('.look-preset').forEach(function (x) { x.classList.remove('is-active'); });
      if (!hit) return;
      var chip = body.querySelector('.look-preset[data-preset="' + hit.id + '"]');
      if (chip) chip.classList.add('is-active');
    }

    var sw = body.querySelector('#lookSwatches');
    if (sw) sw.addEventListener('click', function (e) {
      var b = e.target.closest('[data-accent]');
      if (!b) return;
      var id = b.getAttribute('data-accent');
      /* 顺手把「自定义主色」同步成这个色板的主色：
         这样紧接着点「存为配色」，存下的就是你眼下看到的颜色，不会存成上一次的旧色 */
      var main = (app().accents || {})[id];
      main = (main && main[0]) || Store.theme().accentColor;
      Store.setTheme({ accent: id, accentColor: main });
      toast('已切到「' + (ACCENT_LABELS[id] || id) + '」配色');
      refreshBody(root);
    });

    /* 改主色：色块点击和手敲色值走同一条路，两边互相同步 */
    var colorIn = body.querySelector('[data-theme-f="accentColor"]');
    var hexIn = body.querySelector('#lookHexInput');
    var hexBox = hexIn ? hexIn.closest('.look-hex') : null;

    /* 手敲的色值收拾成 #rrggbb：吃掉空格和多余 #，三位简写自动补全 */
    function normalHex(raw) {
      var s = String(raw == null ? '' : raw).trim().toLowerCase().replace(/[\s#]/g, '');
      if (/^[0-9a-f]{3}$/.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
      return /^[0-9a-f]{6}$/.test(s) ? '#' + s : '';
    }
    /* 敲错了给个红字提示，不弹窗打断 */
    function markHex(bad) {
      if (hexBox) hexBox.classList.toggle('is-bad', !!bad);
    }
    function paintAccent(color, keepTyped) {
      color = normalHex(color);
      if (!color) return;                 // 半截色值不往配置里写，避免把主色冲成默认值
      Store.setTheme({ accent: 'custom', accentColor: color });
      if (colorIn && colorIn.value !== color) colorIn.value = color;
      if (hexIn && !keepTyped && hexIn.value.toLowerCase() !== color) hexIn.value = color;
      body.querySelectorAll('.look-swatch').forEach(function (x) { x.classList.remove('is-active'); });
      var row = colorIn ? colorIn.closest('.look-color') : body.querySelector('.look-color');
      if (row) row.classList.add('is-active');
      paintPresetActive(color);
      paintAccentName();
    }

    if (colorIn) {
      var onColor = debounce(function () {
        markHex(false);
        paintAccent(colorIn.value);
      }, 140);
      colorIn.addEventListener('input', onColor);
    }

    if (hexIn) {
      /* 敲满 6 位就跟着变，不用等回车。色值在调用时就定住，
         否则延迟期间又敲了半截，会拿半截值去写配置 */
      var liveHex = debounce(function (v) {
        paintAccent(v, true);
      }, 200);

      hexIn.addEventListener('input', function () {
        /* 只留下 # 和十六进制字符，别的一律挡掉（粘贴进来的也一起清） */
        var raw = hexIn.value.replace(/[^#0-9a-fA-F]/g, '');
        if (raw !== hexIn.value) hexIn.value = raw;
        var hex = normalHex(raw);
        /* 只敲 1~3 位不算敲错（三位是合法的简写），4~5 位才提示 */
        markHex(!hex && raw.replace(/#/g, '').length > 3);
        /* 只有敲满 6 位才实时生效：三位简写留到回车/失焦再应用，
           不然打 #ff1d55 的半路上会先闪一下 #ff1155 */
        if (hex && raw.replace(/#/g, '').length === 6) liveHex(hex);
      });

      hexIn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var hex = normalHex(hexIn.value);
          if (!hex) { markHex(true); toast('色值要 6 位十六进制，比如 #ff1d55'); return; }
          markHex(false);
          paintAccent(hex);
          toast('主色已换成 ' + hex);
          return;
        }
        /* 框里已经是完整的 7 位、又没选中任何东西时，直接敲新字符会顶掉旧的整段
           （不然 maxlength 会把它默默吞掉，看着像"打不进去"） */
        var printable = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;
        if (printable && hexIn.value.length >= 7 && hexIn.selectionStart === hexIn.selectionEnd) {
          hexIn.select();
        }
      });

      /* 失焦收尾：敲对了就应用并规整成 #rrggbb，没敲对就退回当前色 */
      hexIn.addEventListener('blur', function () {
        var hex = normalHex(hexIn.value);
        markHex(false);
        if (hex) paintAccent(hex);
        else hexIn.value = Store.theme().accentColor;
      });

      /* 点整块也能focus到输入框（HEX 标签那点地方别白占） */
      if (hexBox) hexBox.addEventListener('click', function (e) {
        if (e.target !== hexIn) hexIn.focus();
      });

      /* 一聚焦就全选：框里本来就有 7 位的旧色值，不选中的话新敲的字符会被 maxlength 挡掉 */
      hexIn.addEventListener('focus', function () { hexIn.select(); });
    }

    /* ---------- 我的配色 ---------- */
    var sv = body.querySelector('#lookSavePreset');
    if (sv) sv.addEventListener('click', function () {
      var hex = Store.theme().accentColor;
      var res = Store.addPreset('', hex);
      if (!res.ok) {
        if (res.code === 'dup') toast('这个颜色已经存过了：「' + res.preset.name + '」');
        else if (res.code === 'full') toast('最多存 ' + (Store.MAX_PRESETS || 8) + ' 套，先删一套再存');
        else toast('这个颜色存不了，换一个试试');
        return;
      }
      presetRenaming = '';
      toast('已存为「' + res.preset.name + '」 ' + res.preset.color);
      refreshBody(root);
    });

    var pbox = body.querySelector('#lookPresets');
    if (pbox) pbox.addEventListener('click', function (e) {
      /* 切到某一套 */
      var ap = e.target.closest('[data-apply]');
      if (ap) {
        var id = ap.getAttribute('data-apply');
        var after = Store.applyPreset(id);
        var one = Store.presetById(id);
        if (after && one) toast('已切到「' + one.name + '」 ' + one.color);
        refreshBody(root);
        return;
      }
      /* 改名：把名字变成一个输入框 */
      var rn = e.target.closest('[data-ren]');
      if (rn) {
        presetRenaming = rn.getAttribute('data-ren');
        refreshBody(root);
        return;
      }
      /* 删除（走确认框，删的只是这套配色，当前页面不会变色） */
      var dl = e.target.closest('[data-del]');
      if (dl) {
        var pid = dl.getAttribute('data-del');
        var p = Store.presetById(pid);
        if (!p) return;
        askConfirm({
          icon: '🗑️',
          title: '删掉「' + p.name + '」？',
          desc: '只是把这套颜色从「我的配色」里移走，<b>当前页面的颜色不会变</b>。',
          ok: '删除'
        }, function () {
          Store.removePreset(pid);
          if (presetRenaming === pid) presetRenaming = '';
          toast('已删除「' + p.name + '」');
          refreshBody(root);
        });
        return;
      }
    });

    /* 改名输入框：回车 / 失焦保存，Esc 放弃 */
    var ren = body.querySelector('[data-ren-input]');
    if (ren) {
      var renId = ren.getAttribute('data-ren-input');
      var done = false;
      function commitRename(keep) {
        if (done) return;
        done = true;
        var v = ren.value;
        presetRenaming = '';
        if (keep) Store.renamePreset(renId, v);
        refreshBody(root);
      }
      ren.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commitRename(true); }
        else if (e.key === 'Escape') { e.preventDefault(); commitRename(false); }
      });
      ren.addEventListener('blur', function () { commitRename(true); });
      setTimeout(function () { try { ren.focus(); ren.select(); } catch (e) {} }, 20);
    }

    body.querySelectorAll('select[data-theme-f]').forEach(function (el) {
      el.addEventListener('change', function () {
        var patch = {};
        patch[el.getAttribute('data-theme-f')] = el.value;
        Store.setTheme(patch);
      });
    });

    var sizeEl = body.querySelector('[data-read-f="size"]');
    var sizeOut = body.querySelector('#lookSizeOut');
    if (sizeEl) {
      var onSize = debounce(function () {
        Store.setRead({ size: +sizeEl.value });
        if (sizeOut) sizeOut.textContent = sizeEl.value + ' px';
        paintReadBadge();
      }, 120);
      sizeEl.addEventListener('input', onSize);
    }

    body.querySelectorAll('select[data-read-f]').forEach(function (el) {
      el.addEventListener('change', function () {
        var key = el.getAttribute('data-read-f');
        var patch = {};
        patch[key] = (key === 'line' || key === 'width') ? parseFloat(el.value) : el.value;
        Store.setRead(patch);
        paintReadBadge();
      });
    });

    var tocEl = body.querySelector('input[data-read-f="toc"]');
    if (tocEl) tocEl.addEventListener('change', function () {
      Store.setRead({ toc: tocEl.checked });
    });

    var rt = body.querySelector('#lookResetTheme');
    if (rt) rt.addEventListener('click', function () {
      /* 只把「当前用的外观」回默认；「我的配色」是存货，不跟着清掉 */
      var d = Store.DEFAULTS.theme;
      Store.setTheme({ accent: d.accent, accentColor: d.accentColor, glow: d.glow, radius: d.radius });
      Store.set({ themeDefault: Store.DEFAULTS.themeDefault, cardDensity: Store.DEFAULTS.cardDensity });
      presetRenaming = '';
      toast(Store.presets().length ? '已恢复默认外观（我的配色还留着）' : '已恢复默认外观');
      refreshBody(root);
    });

    var rr = body.querySelector('#lookResetRead');
    if (rr) rr.addEventListener('click', function () {
      Store.setRead(Store.DEFAULTS.read);
      toast('已恢复默认阅读设置');
      refreshBody(root);
    });
  }

  /* v230：我的空间 · 总览模块（App 空间页与网页端总览共用的默认顺序与显隐） */
  var SPACE_WIDGET_LABELS = {
    quick: '快速记录', date: '今日日期时间', today: '今日待办', stats: '今日统计',
    recent: '最近新增', common: '常用网站', activity: '近期活动'
  };
  function spaceWidgetsCard(c) {
    var list = (c.spaceWidgets || []).slice();
    return '<div class="admin-card">' +
      '<h2>我的空间 · 总览模块</h2>' +
      '<p>个人空间「总览」里各模块的<b>默认顺序与显隐</b>。这里改完，<b>App 空间页</b>同步照这份来；' +
      '网页端总览在没单独调过「⚙️ 组件自定义」的设备上也照它。默认「快速记录」排第一。</p>' +
      '<div class="sp-wlist">' + list.map(function (w, i) {
        var label = SPACE_WIDGET_LABELS[w.id] || w.id;
        return '<div class="sp-witem">' +
          '<label class="admin-switch"><input type="checkbox" data-spw-on="' + esc(w.id) + '"' +
            (w.on !== false ? ' checked' : '') + ' />' +
            '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
            '<span class="admin-switch__text">' + esc(label) + '</span></label>' +
          '<span><button class="sp-mini" type="button" data-spw-move="' + i + '" data-d="-1"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button class="sp-mini" type="button" data-spw-move="' + i + '" data-d="1"' + (i === list.length - 1 ? ' disabled' : '') + '>↓</button></span>' +
        '</div>';
      }).join('') + '</div>' +
      '<p class="admin-tip">每台设备仍可在自己那边另调（网页「⚙️ 组件自定义」/ App 空间页「⚙️ 模块管理」），本机设置优先；' +
      '这里管的是还没单独调过的默认。要改回统一默认，网页上重选一次预设、App 里点「恢复后台默认」就行。</p>' +
    '</div>';
  }

  /* ======================= 站点信息 ======================= */
  function sitePanel() {
    var c = Store.get();
    return '<div class="admin-card">' +
        '<h2>站点信息</h2>' +
        field('站点名称', 'siteName', c.siteName, '显示在顶栏 Logo 与页脚') +
        field('拉丁名', 'siteLatin', c.siteLatin, 'Logo 下方的小字') +
        field('标语', 'tagline', c.tagline, '页脚与页面描述') +
        '<label class="admin-field"><span class="admin-field__label">建站日期<em>首页「成长天数」从这天开始数</em></span>' +
          '<input type="date" data-site="startDate" value="' + esc(c.startDate) + '" /></label>' +
        /* 2.8.0：App 首页标题上方那行小字。以前固定显示建站日期（一个 2024-01-01 的占位值），
           小宝说「时间对不上」，所以默认改成「最后更新」那天，想写别的就在这里覆盖 */
        '<label class="admin-field"><span class="admin-field__label">首页日期<em>标题上方那行小字；留空 = 自动显示最后更新那天</em></span>' +
          '<input type="text" data-site="topDate" value="' + esc(c.topDate || '') +
          '" placeholder="留空自动，也可以写「自 2024 年起」" maxlength="40" /></label>' +
      '</div>' +
      '<div class="admin-card">' +
        '<h2>顶栏 Logo</h2>' +
        '<p>默认是内置的渐变色「栈」字。想换成自己的图标就上传一张，' +
        '<b>建议用正方形、背景透明或深色的 PNG</b>，显示效果最好。</p>' +
        imgPicker({ scope: 'site', key: 'logoImage', val: c.logoImage,
                    none: '内置「栈」字图标' }) +
      '</div>' +
      '<div class="admin-card">' +
        '<h2>浏览器标签图标 Favicon</h2>' +
        '<p>显示在浏览器标签页、书签栏和收藏夹里。<b>建议用 64×64 的方形图标</b>（PNG / SVG / ICO 都行）。</p>' +
        imgPicker({ scope: 'site', key: 'favicon', val: c.favicon,
                    none: '内置图标' }) +
        '<p class="admin-tip">换了之后如果标签页没变，是浏览器在缓存，关掉标签页重新打开就好。</p>' +
      '</div>' +
      '<div class="admin-card">' +
        '<h2>顶栏显示</h2>' +
        '<p>顶栏那块玻璃卡里的几样东西，想留哪样就开哪样。<b>App 顶栏跟网页端读同一组开关</b>，' +
        '这里关掉两边一起消失，不用装 App 也知道效果。</p>' +
        switchRow('showTopBrand', c.showTopBrand, '品牌', '左上角那块（App 端只剩「壹号栈」三个字，点一下到底/再点回顶）') +
        switchRow('showTopLinks', c.showTopLinks, '自定义入口', '「自定义链接」里那几条，最多 5 个') +
        switchRow('showSearch', c.showSearch, '搜索条', '点了打开全站搜索') +
        switchRow('showTopFilter', c.showTopFilter, '筛选胶囊', '导航页=全部分类，分享/文章页=标签') +
        switchRow('showTopChat', c.showTopChat, '聊天室', '图标行第一颗气泡；电脑端点开右下角浮窗') +
        switchRow('showTopFoot', c.showTopFoot, '我的足迹', '脚掌那颗，点开 #/insight 看逛站记录') +
        switchRow('showTopSpace', c.showTopSpace, '我的空间', '四格那颗，点开 #/space 收集箱 / 笔记 / 待办 / 剪藏') +
        switchRow('showTopRefresh', c.showTopRefresh, '刷新', '转圈箭头那颗，重新拉一遍站点内容') +
        switchRow('showTopSaved', c.showTopSaved, '稍后读', '时钟那颗，带未读角标') +
        switchRow('showTopTheme', c.showTopTheme, '白天 / 黑夜', '日月那颗主题切换') +
        '<p class="admin-tip">图标行每一颗都能单独藏起来（v228 起聊天 / 足迹 / 空间 / 刷新也能关）；' +
        '全关掉也不影响用：搜索、分类、页脚里还有别的入口。手机端同样照这组开关走。</p>' +
      '</div>' +
      '<div class="admin-card">' +
        '<h2>显示项</h2>' +
        '<p class="admin-sub">导航页的卡片长什么样（卡片三项默认都关，只留名字最清爽）</p>' +
        '<label class="admin-switch"><input type="checkbox" data-site="showIcons"' + (c.showIcons ? ' checked' : '') + ' />' +
          '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
          '<span class="admin-switch__text">卡片显示图标<em>名字左边那个彩色方块</em></span></label>' +
        '<label class="admin-switch"><input type="checkbox" data-site="showDesc"' + (c.showDesc ? ' checked' : '') + ' />' +
          '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
          '<span class="admin-switch__text">卡片显示介绍<em>名字下面那行域名</em></span></label>' +
        '<label class="admin-switch"><input type="checkbox" data-site="showCatIcon"' + (c.showCatIcon ? ' checked' : '') + ' />' +
          '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
          '<span class="admin-switch__text">分类显示图标<em>🎨 设计天才 前面那个 emoji</em></span></label>' +
        '<label class="admin-switch"><input type="checkbox" data-site="showCatCount"' + (c.showCatCount ? ' checked' : '') + ' />' +
          '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
          '<span class="admin-switch__text">分类显示站点数<em>👗 次元壁垒 后面那个 96</em></span></label>' +
        '<p class="admin-tip">前三项<b>默认全关</b>，导航页只有名字，一行能看更多站点。' +
        '「分类显示站点数」默认开着，关掉之后「全部分类」里每一行只剩分类名（App 端同一套）。' +
        '开了「图标」在电脑端会多出一个彩色方块（手机端卡片是上下结构，本来就只放名称和介绍）；' +
        '「介绍」是后台里每个站点填的简介，没填就显示域名；' +
        '<b>手机端也照这个开关走</b>，关掉之后窄屏上同样只有名字。</p>' +
      '</div>' +
      spaceWidgetsCard(c);
  }

  function field(label, key, val, hint) {
    return '<label class="admin-field"><span class="admin-field__label">' + esc(label) +
      (hint ? '<em>' + esc(hint) + '</em>' : '') + '</span>' +
      '<input type="text" data-site="' + key + '" value="' + esc(val) + '" /></label>';
  }

  /* 一枚 data-site 开关键：默认 true（c.xxx 未定义时也算开） */
  function switchRow(key, on, title, hint) {
    return '<label class="admin-switch"><input type="checkbox" data-site="' + key + '"' +
      (on === false ? '' : ' checked') + ' />' +
      '<span class="admin-switch__track"><span class="admin-switch__dot"></span></span>' +
      '<span class="admin-switch__text">' + esc(title) +
      (hint ? '<em>' + esc(hint) + '</em>' : '') + '</span></label>';
  }

  /* ======================= 首页内容 ======================= */
  var AUTO_LABELS = [
    ['cats',  '自动：分类数量'],
    ['links', '自动：站点数量'],
    ['feed',  '自动：分享条数'],
    ['posts', '自动：文章篇数'],
    ['days',  '自动：成长天数']
  ];

  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }

  function parseList(s) {
    return String(s || '').split(/[，,、\s]+/).map(function (x) { return x.trim(); })
      .filter(Boolean).slice(0, 6);
  }

  function hfield(label, key, val, hint) {
    return '<label class="admin-field"><span class="admin-field__label">' + esc(label) +
      (hint ? '<em>' + esc(hint) + '</em>' : '') + '</span>' +
      '<input type="text" data-home="' + key + '" value="' + esc(val) + '" /></label>';
  }
  /* 关于页那几个字段：同一套样式，只是 data- 前缀换成 about */
  function afield(label, key, val, hint) {
    return '<label class="admin-field"><span class="admin-field__label">' + esc(label) +
      (hint ? '<em>' + esc(hint) + '</em>' : '') + '</span>' +
      '<input type="text" data-about="' + key + '" value="' + esc(val) + '" /></label>';
  }

  function imgPreviewInner(val, noneText) {
    if (val) return '<img src="' + esc(val) + '" alt="" />';
    return '<span class="img-preview__none">' + esc(noneText) + '</span>';
  }

  /* 通用的图片选择器：上传 / 填网址 / 用回默认 */
  function imgPicker(o) {
    var val = o.val || '';
    var has = !!val;
    var isData = has && val.indexOf('data:') === 0;
    var scopeAttr = 'data-' + o.scope + '="' + o.key + '"';
    return '<div class="img-picker' + (o.wide ? ' img-picker--wide' : '') + '">' +
        '<div class="img-preview' + (o.wide ? ' img-preview--wide' : '') + '"' +
          ' data-img-preview="' + o.key + '" data-img-none="' + esc(o.none) + '">' +
          imgPreviewInner(val, o.none) +
        '</div>' +
        '<div class="img-body">' +
          '<div class="admin-actions">' +
            '<button class="btn btn--primary" type="button" data-img-pick="' + o.key + '" data-img-scope="' + o.scope + '">📁 上传图片</button>' +
            '<button class="btn btn--ghost" type="button" data-img-clear="' + o.key + '" data-img-scope="' + o.scope + '"' +
              (has ? '' : ' disabled') + '>↺ 用回默认</button>' +
          '</div>' +
          '<label class="admin-field"><span class="admin-field__label">或者填图片网址<em>' +
            (isData ? '当前用的是上传的图片，这里可以留空' : '网络图片地址，填完立刻生效') + '</em></span>' +
            '<input type="text" ' + scopeAttr + ' value="' + (isData ? '' : esc(val)) + '" placeholder="https://…" /></label>' +
          (o.fit ? '<label class="admin-field"><span class="admin-field__label">填充方式</span>' +
            '<select data-' + o.scope + '="' + o.key + 'Fit">' +
              '<option value="cover"' + (o.fitVal === 'cover' ? ' selected' : '') + '>铺满（裁掉多余部分）</option>' +
              '<option value="contain"' + (o.fitVal === 'contain' ? ' selected' : '') + '>完整显示（留白）</option>' +
            '</select></label>' : '') +
          '<input type="file" accept="image/*" hidden data-img-file="' + o.key + '" data-img-scope="' + o.scope + '" />' +
        '</div>' +
      '</div>';
  }

  function statRow(t, i) {
    var auto = t.auto || '';
    return '<div class="srow" data-si="' + i + '" data-drag-item="' + i + '">' +
        grip() +
        '<select data-stat-f="auto" aria-label="数值来源">' +
          '<option value=""' + (auto ? '' : ' selected') + '>我自己填数字</option>' +
          AUTO_LABELS.map(function (a) {
            return '<option value="' + a[0] + '"' + (auto === a[0] ? ' selected' : '') + '>' + a[1] + '</option>';
          }).join('') +
        '</select>' +
        '<input data-stat-f="n" value="' + esc(t.n) + '" placeholder="数字"' + (auto ? ' disabled' : '') + ' aria-label="数字" />' +
        '<input data-stat-f="s" value="' + esc(t.s) + '" placeholder="说明文字（如 主题分类）" aria-label="说明文字" />' +
        '<span class="admin-link__ops">' +
          '<button type="button" data-stat-op="del" data-si="' + i + '" class="is-danger" title="删除">✕</button>' +
        '</span>' +
      '</div>';
  }

  function entryRow(e, i) {
    return '<div class="erow" data-ei="' + i + '" data-drag-item="' + i + '">' +
        grip() +
        '<input data-entry-f="icon" value="' + esc(e.icon) + '" maxlength="4" placeholder="🌌" aria-label="图标" />' +
        '<input data-entry-f="title" value="' + esc(e.title) + '" placeholder="卡片标题" aria-label="标题" />' +
        '<input data-entry-f="desc" value="' + esc(e.desc) + '" placeholder="一句话描述" aria-label="描述" />' +
        '<input data-entry-f="route" value="' + esc(e.route) + '" placeholder="#/nav 或 https://…" spellcheck="false" aria-label="跳转地址" />' +
        '<label class="erow__spark" title="在卡片角落加一点星光">' +
          '<input type="checkbox" data-entry-f="spark"' + (e.spark ? ' checked' : '') + ' />星光</label>' +
        '<span class="admin-link__ops">' +
          '<button type="button" data-entry-op="del" data-ei="' + i + '" class="is-danger" title="删除">✕</button>' +
        '</span>' +
      '</div>';
  }

  /* 一张收款码：左边预览，右边「名字 / 跳转 / 图片网址」三行。
     图片可以上传（压到 480px）也可以直接填网址；上传过的行，网址框故意留空。 */
  function codeRow(c, i) {
    c = c || {};
    var has = !!c.src;
    var isData = has && c.src.indexOf('data:') === 0;
    return '<div class="coderow" data-ci="' + i + '">' +
        '<div class="coderow__prev" data-code-preview="' + i + '">' +
          (has ? '<img src="' + esc(c.src) + '" alt="" />' : '<span>未放图</span>') +
        '</div>' +
        '<div class="coderow__body">' +
          '<div class="coderow__line">' +
            '<input type="text" data-code-f="label" value="' + esc(c.label) + '" maxlength="12"' +
              ' placeholder="名字：支付宝 / 微信 / 云闪付" aria-label="收款码名称" />' +
            '<button class="btn btn--ghost btn--mini" type="button" data-code-pick="' + i + '">📁 上传</button>' +
            '<button class="btn btn--ghost btn--mini" type="button" data-code-clear="' + i + '"' +
              (has ? '' : ' disabled') + '>↺ 清除</button>' +
            '<button class="coderow__del" type="button" data-code-del="' + i + '" title="删掉这张">✕</button>' +
          '</div>' +
          '<input type="text" data-code-f="link" value="' + esc(c.link) + '" spellcheck="false"' +
            ' placeholder="点击跳转（可选）：https://… 或 #/nav" aria-label="点击跳转地址" />' +
          '<input type="text" data-code-f="src" value="' + (isData ? '' : esc(c.src)) + '" spellcheck="false"' +
            ' placeholder="' + (isData ? '当前用的是上传的图片' : '或者填图片网址 https://…') + '" aria-label="图片网址" />' +
          '<input type="file" accept="image/*" hidden data-code-file="' + i + '" />' +
        '</div>' +
      '</div>';
  }

  /* 「今日精选」勾选列表：把「分享」里的条目全摆出来，勾上哪条首页就显示哪条。
     v129 起不再只铺前 80 行 —— 后台列表就该是数据的全部，藏起来反而像丢了内容。
     一行就是四个 span，比分享列表还轻，六百多行一次铺开没压力。 */
  var picksQuery = '';

  function picksRowsHtml(h) {
    var list = Store.feedAll();
    var picked = h.featuredPicks || [];
    var full = picked.length >= Store.MAX_FEATURED_PICKS;
    var q = norm(picksQuery);
    var hits = q ? list.filter(function (f) {
      return norm(f.title + ' ' + f.desc + ' ' + (f.tags || []).join('')).indexOf(q) > -1;
    }) : list;
    var rows = hits.map(function (f) {
      var key = Store.feedKey(f);
      var on = picked.indexOf(key) > -1;
      return '<label class="pick-row' + (on ? ' is-on' : '') + '">' +
          '<input type="checkbox" data-pick="' + esc(key) + '"' + (on ? ' checked' : '') +
            ((!on && full) ? ' disabled' : '') + ' />' +
          '<span class="pick-row__title">' + esc(f.title) + '</span>' +
          '<span class="pick-row__date">' + esc(f.date || '—') + '</span>' +
        '</label>';
    }).join('');
    if (!rows) {
      return '<p class="admin-empty">没有匹配「' + esc(picksQuery) + '」的条目。</p>';
    }
    return rows;
  }

  function picksListHtml(h) {
    var list = Store.feedAll();
    if (!list.length) {
      return '<p class="admin-empty">「分享」页还没有内容，先去加几条再回来挑。</p>';
    }
    var picked = h.featuredPicks || [];
    return '<div class="admin-search pick-search">' +
        '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>' +
        '<input type="search" id="picksSearch" placeholder="搜标题 / 描述 / 标签…（共 ' + list.length + ' 条）"' +
          ' value="' + esc(picksQuery) + '" autocomplete="off" aria-label="搜索分享条目" />' +
      '</div>' +
      '<div class="pick-list" id="adminPicks">' + picksRowsHtml(h) + '</div>' +
      '<div class="admin-actions">' +
        '<button class="btn btn--ghost" type="button" id="adminPicksClear"' +
          (picked.length ? '' : ' disabled') + '>全不选（回到自动）</button>' +
        '<span class="admin-tip" style="margin-top:0">已勾 ' + picked.length + ' / ' +
          Store.MAX_FEATURED_PICKS + ' 条</span>' +
      '</div>';
  }

  function homePanel() {
    var h = Store.home();
    var a = Store.about();
    var stats = h.stats || [];
    var entries = h.entries || [];
    /* 收款码列表。老配置只有一张 sponsorImage 时，把它当成第一张显示出来，
       这样他第一次进这个面板就能直接改名 / 补链接，而不是看到一片空白。 */
    var codes = (h.sponsorCodes || []).slice();
    if (!codes.length && h.sponsorImage) {
      codes = [{ src: h.sponsorImage, label: '', link: h.sponsorLink || '' }];
    }

    return '<div class="admin-card">' +
        '<h2>首屏文字</h2>' +
        '<p>首页最上面那一屏。左边是文字，右边是图片。<b>改完切回首页即可看到</b>。</p>' +
        hfield('小标签', 'eyebrow', h.eyebrow, '主标题上方那行小字') +
        hfield('主标题第一行', 'titleTop', h.titleTop, '') +
        hfield('主标题第二行', 'titleMain', h.titleMain, '会用渐变色高亮') +
        hfield('描述前半句', 'descBefore', h.descBefore, '会接在「轮换词」前面') +
        hfield('描述后半句', 'descAfter', h.descAfter, '会接在「轮换词」后面') +
        '<label class="admin-field"><span class="admin-field__label">轮换词' +
          '<em>中间那个一直变换的词，用逗号分隔，最多 6 个</em></span>' +
          '<input type="text" data-home="rotator" value="' + esc((h.rotator || []).join('，')) + '" /></label>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h2>首屏图片</h2>' +
        '<p>默认是一张内置的星轨插画。你可以<b>上传自己的照片</b>替换它，也可以填一个网络图片地址；' +
          '图片是长方形还是正方形、点了要不要跳转，都在下面设。</p>' +
        imgPicker({ scope: 'home', key: 'image', val: h.image, wide: true, fit: true, fitVal: h.imageFit,
                    none: '内置星轨插画' }) +
        '<label class="admin-field"><span class="admin-field__label">大图形状' +
          '<em>图片本身是长方形就选长方形 / 跟随原图，方图就选正方形</em></span>' +
          '<select data-home="imageShape">' +
            '<option value="square"' + (h.imageShape === 'square' ? ' selected' : '') + '>正方形（300px 见方）</option>' +
            '<option value="wide"' + (h.imageShape === 'wide' ? ' selected' : '') + '>长方形（铺满右栏，16:9）</option>' +
            '<option value="auto"' + (h.imageShape === 'auto' ? ' selected' : '') + '>跟随图片原始比例（完全不裁切）</option>' +
          '</select></label>' +
        hfield('点击跳转', 'imageLink', h.imageLink,
          '可选：点这张图跳到哪（站内写 #/nav，站外写完整网址）；留空 = 图不可点') +
        '<p class="admin-tip">上传的图片会自动压缩到 1100px 以内再保存，不会拖慢打开速度。' +
          '想换回插画，点「↺ 用回默认」。</p>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h2>首屏按钮</h2>' +
        '<p>主按钮点进去开始逛；次按钮固定是「随机漫游」，点一下随机打开一个站点。</p>' +
        hfield('主按钮文字', 'cta1Text', h.cta1Text, '') +
        hfield('主按钮链接', 'cta1Url', h.cta1Url, '站内写 #/nav，站外写 https://…') +
        hfield('次按钮文字', 'cta2Text', h.cta2Text, '') +
        hfield('图片上的小徽章', 'badge', h.badge, '图片下方那颗胶囊，留空则不显示') +
      '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>数字统计</h2><p>首页那排大数字。选「自动」就会跟着数据实时变化，也可以自己填一个数字。</p></div>' +
          '<span class="admin-count">' + stats.length + ' / ' + Store.MAX_STATS + '</span>' +
        '</div>' +
        (stats.length ? '<div class="arows" id="adminStats" data-drag-box="stat">' +
          stats.map(function (t, i) { return statRow(t, i); }).join('') + '</div>'
          : '<p class="admin-empty">还没有统计项。</p>') +
        '<div class="admin-card__foot">' +
          '<button class="btn btn--ghost" type="button" id="adminAddStat"' +
            (stats.length >= Store.MAX_STATS ? ' disabled' : '') + '>＋ 添加一项</button>' +
        '</div>' +
      '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>快捷入口卡片</h2><p>首页中间那三张卡片。可以改文字、换图标、加一张或删一张。</p></div>' +
          '<span class="admin-count">' + entries.length + ' / ' + Store.MAX_ENTRIES + '</span>' +
        '</div>' +
        (entries.length ? '<div class="arows" id="adminEntries" data-drag-box="entry">' +
          entries.map(function (e, i) { return entryRow(e, i); }).join('') + '</div>'
          : '<p class="admin-empty">还没有卡片。</p>') +
        '<div class="admin-card__foot">' +
          '<button class="btn btn--ghost" type="button" id="adminAddEntry"' +
            (entries.length >= Store.MAX_ENTRIES ? ' disabled' : '') + '>＋ 添加卡片</button>' +
        '</div>' +
        '<p class="admin-tip">跳转地址支持站内 <code>#/nav</code>、<code>#/share</code>、<code>#/about</code>，也支持站外网址。' +
          '不通向站内的链接会自动在新标签页打开。</p>' +
      '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>今日精选</h2>' +
            '<p>首页最下面那条横向卡片。勾哪几条，首页就显示哪几条；一条都不勾 = 自动取「分享」里最新的几条。</p></div>' +
          '<span class="admin-count" id="picksCount">' +
            (h.featuredPicks.length ? h.featuredPicks.length + ' 条指定' : '自动') + '</span>' +
        '</div>' +
        hfield('标题', 'featuredTitle', h.featuredTitle, '') +
        hfield('副标题', 'featuredDesc', h.featuredDesc, '') +
        '<label class="admin-field"><span class="admin-field__label">自动时的条数<em>3 – 12，只在下面一条都没勾时生效</em></span>' +
          '<input type="number" min="3" max="12" data-home="featuredCount" value="' + h.featuredCount + '" /></label>' +
        '<div class="admin-sub">显示哪几条<em>顺序跟「分享」页一致，新的在前；删掉的条目会自动从首页消失</em></div>' +
        picksListHtml(h) +
      '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>关于这一页</h2>' +
            '<p>首页「关于壹号栈」那张卡片点进去就是它（<code>#/about</code>）。正文用 <b>Markdown</b>，' +
            '写法和「文章」页完全一样。</p></div>' +
          '<span class="admin-count">' + (a.md ? a.md.replace(/\s+/g, '').length + ' 字' : '内容为空') + '</span>' +
        '</div>' +
        afield('小标签', 'eyebrow', a.eyebrow, '标题上面那行小字') +
        afield('大标题', 'title', a.title, '') +
        '<label class="admin-field"><span class="admin-field__label">导语<em>标题下面那段稍大一点的介绍，一两句话</em></span>' +
          '<textarea rows="3" data-about="lede">' + esc(a.lede) + '</textarea></label>' +
        '<label class="admin-field"><span class="admin-field__label">更新日期<em>页面上显示「更新于 …」，格式 2026-10-24</em></span>' +
          '<input type="date" data-about="updated" value="' + esc(a.updated) + '" /></label>' +
        '<label class="admin-field"><span class="admin-field__label">正文' +
          '<em>Markdown：## 小标题、- 列表、&gt; 引用、| 表格 |、**粗体**</em></span>' +
          '<textarea class="admin-md" rows="16" spellcheck="false" data-about="md">' + esc(a.md) + '</textarea></label>' +
        '<div class="admin-actions">' +
          '<a class="btn btn--ghost" href="#/about" target="_blank" rel="noopener">↗ 打开这一页看看</a>' +
          '<button class="btn btn--ghost" type="button" id="adminAboutReset">↺ 恢复默认正文</button>' +
        '</div>' +
        '<p class="admin-tip">改完只在这台机器的浏览器里生效。要让所有访客看到：去「发布上线」' +
          '点「⬇ 导出 site.json」，再把下载到的文件拖到桌面「壹号栈 · 拖文件上传」。</p>' +
      '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>赞助</h2>' +
            '<p>首页最下面那块小卡片。收款码可以放<b>好几张</b>（支付宝 / 微信 / 云闪付…），' +
            '一张一张排开；填了链接还会多一个「去支持」按钮。</p></div>' +
          '<span class="admin-count" id="spBadge">' + (h.sponsorOn ? '首页显示中' : '已隐藏') + '</span>' +
        '</div>' +
        '<label class="sn-check" style="margin-top:0">' +
          '<input type="checkbox" data-home="sponsorOn"' + (h.sponsorOn ? ' checked' : '') + ' />' +
          '<span>在首页显示赞助卡片（关掉就整块不出现）</span>' +
        '</label>' +
        hfield('标题', 'sponsorTitle', h.sponsorTitle, '') +
        '<label class="admin-field"><span class="admin-field__label">说明文字<em>最多 200 字，两句就够</em></span>' +
          '<textarea rows="3" data-home="sponsorDesc">' + esc(h.sponsorDesc) + '</textarea></label>' +
        hfield('小字备注', 'sponsorNote', h.sponsorNote, '图下面那行小字；留空就不显示') +
        hfield('链接', 'sponsorLink', h.sponsorLink, '可选：点「去支持」跳这里，留空就只显示图') +
        '<div class="admin-sub">收款码<em>最多 ' + Store.MAX_SPONSOR_CODES +
          ' 张，支付宝 / 微信 / 云闪付各放一张；每张都能单独配名字和跳转地址</em></div>' +
        (codes.length
          ? '<div class="coderows" id="adminCodes">' + codes.map(codeRow).join('') + '</div>'
          : '<p class="admin-empty">还没有收款码。</p>') +
        '<div class="admin-actions">' +
          '<button class="btn btn--ghost" type="button" id="adminAddCode"' +
            (codes.length >= Store.MAX_SPONSOR_CODES ? ' disabled' : '') + '>＋ 添加收款码</button>' +
        '</div>' +
        '<p class="admin-tip">建议放<b>收款码截图</b>（正方形最好看，上传会自动压到 480px 以内）。' +
          '名字留空就只显示图；跳转地址留空那张就不可点。一张都不放会显示一个 ☕。</p>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h2>恢复首页默认</h2>' +
        '<p>上面所有改动都会回到最初的文案与排版（不影响站点数据、分享内容）。</p>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--danger" type="button" id="adminResetHome">恢复首页默认内容</button>' +
        '</div>' +
      '</div>';
  }

  /* ======================= 广告（分享页顶部横幅，v225） ======================= */
  /* 前台渲染是 app.js 的 adBarHtml()，这里只用同一套 .adbar 类画个预览。
     数据存在顶层 site.ad（{ on, label, title, desc, img, link }），跟外观设置一起发布。 */
  function adPreviewHtml(a) {
    a = a || {};
    var img = feedAdminImgOk(a.img) ? String(a.img).trim() : '';
    if (!a.on) {
      return '<div class="ad-preview__off">开关关着 —— 分享页里不会显示这条广告。</div>';
    }
    var title = String(a.title || '').trim(), desc = String(a.desc || '').trim();
    if (!img && !title && !desc) {
      return '<div class="ad-preview__off">还没有内容 —— 至少填个标题或传张图。</div>';
    }
    return '<div class="adbar"><div class="adbar__card adbar__card--demo">' +
        (img ? '<img class="adbar__img" src="' + esc(img) + '" alt="" />' : '') +
        '<span class="adbar__body">' +
          '<span class="adbar__k">' + esc(String(a.label || '广告').trim() || '广告') + '</span>' +
          (title ? '<strong class="adbar__title">' + esc(title) + '</strong>' : '') +
          (desc ? '<span class="adbar__desc">' + esc(desc) + '</span>' : '') +
        '</span>' +
        (a.link ? '<span class="adbar__cta">去看看 →</span>' : '') +
      '</div></div>';
  }

  function adPanel() {
    var a = Store.ad();
    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>分享页广告条</h2>' +
            '<p>分享页顶部（标签栏下面、时间线上面）的一条横幅：<b>图片 + 小标签 + 标题 + 说明 + 跳转链接</b>。' +
            '图可上传也可填网址；打开下面的开关才会显示。改完切到「分享」页就能看到。</p></div>' +
          '<span class="admin-count" id="adBadge">' + (a.on ? '显示中' : '已关闭') + '</span>' +
        '</div>' +
        '<label class="sn-check ad-switch"><input type="checkbox" data-ad="on"' + (a.on ? ' checked' : '') + ' />' +
          '<span>在分享页顶部显示广告条<em>关掉 = 整块不出现，内容留着下次再开</em></span></label>' +
        '<label class="admin-field"><span class="admin-field__label">小标签<em>图旁边那颗小字，默认「广告」；最多 8 字</em></span>' +
          '<input type="text" data-ad="label" value="' + esc(a.label) + '" maxlength="8" placeholder="广告" /></label>' +
        '<label class="admin-field"><span class="admin-field__label">标题<em>最多 40 字</em></span>' +
          '<input type="text" data-ad="title" value="' + esc(a.title) + '" maxlength="40" placeholder="扫码领红包" /></label>' +
        '<label class="admin-field"><span class="admin-field__label">说明<em>最多 160 字，一句话就够</em></span>' +
          '<textarea rows="2" data-ad="desc" maxlength="160" placeholder="用支付宝扫码，天天有优惠">' + esc(a.desc) + '</textarea></label>' +
        '<label class="admin-field"><span class="admin-field__label">跳转链接<em>点整条广告去哪：https://… 或站内 #/share；留空 = 不可点</em></span>' +
          '<input type="text" data-ad="link" value="' + esc(a.link) + '" spellcheck="false" placeholder="https://… （可选）" /></label>' +
        '<div class="admin-sub">广告图片<em>可上传（自动压到 1000px 内）或填图片网址；横图、竖版海报、二维码都能放</em></div>' +
        imgPicker({ scope: 'ad', key: 'img', val: a.img, none: '还没有广告图' }) +
        '<div class="admin-sub">前台预览<em>和分享页里同一套样式（真的那条还可点跳转）</em></div>' +
        '<div class="ad-preview" id="adPreview">' + adPreviewHtml(a) + '</div>' +
        '<div class="admin-actions">' +
          '<a class="btn btn--ghost" href="#/share" target="_blank" rel="noopener">↗ 打开分享页看看</a>' +
          '<button class="btn btn--ghost" type="button" id="adReset">↺ 清空广告</button>' +
        '</div>' +
        '<p class="admin-tip">上传的图只在烘焙时才会拆成 <code>assets/ad/…</code> 文件；没发布前只在这台浏览器（本地预览）看得见。' +
          '改完照常到「发布上线」点 🚀 才会对所有访客生效。</p>' +
      '</div>';
  }

  function bindAd(root, body) {
    function repaint() {
      var box = body.querySelector('#adPreview');
      if (box) box.innerHTML = adPreviewHtml(Store.ad());
      var badge = body.querySelector('#adBadge');
      if (badge) badge.textContent = Store.ad().on ? '显示中' : '已关闭';
    }
    body.querySelectorAll('[data-ad]').forEach(function (el) {
      var key = el.getAttribute('data-ad');
      function apply() {
        var v = el.type === 'checkbox' ? el.checked : el.value;
        if (key === 'img' && !String(v).trim()) return;
        var patch = {};
        patch[key] = v;
        Store.setAd(patch);
        if (key === 'img') updatePreview(root, 'img', String(v).trim());
        repaint();
      }
      el.addEventListener('input', apply);
      el.addEventListener('change', apply);
    });
    var reset = body.querySelector('#adReset');
    if (reset) reset.addEventListener('click', function () {
      askConfirm({
        title: '清空广告内容？',
        desc: '小标签、标题、说明、图片和链接都会清掉，开关也会回到关闭。',
        ok: '清空'
      }, function () {
        Store.resetAd();
        toast('广告已清空');
        refreshBody(root);
      });
    });
  }

  /* ======================= 备份 ======================= */
  /* ======================= 发布上线 ======================= */
  /* 后台改的东西只躺在你这台浏览器的 localStorage 里。要让**所有访客**看到，
     就得把它「烤」成一个静态文件。这里烤的就是这一个：

       assets/js/site-data.js
         ├─ window.XY_PASS    口令校验值（只有你自己设过口令时才有）
         ├─ window.XY_CONFIG  站点设置 / 主题 / 首页文案 / 自定义链接 …
         └─ window.SITE_DATA  分类 · 站点 · 分享 · 文章

     它在 index.html 里排所有脚本的第一个，后面的 config.js / data.js
     看见「已经有了」就只做兜底。所以覆盖这一个文件，整站内容就整体换掉，
     不用再碰 index.html / data.js / config.js —— 对虚拟主机上传来说最省事。 */
  var SNAP_KEY = 'xingyu.export.v1';
  /* 导出时要不要把内嵌图片拆成独立文件（勾了就得自己把图片一起传上去） */
  var splitImgs = false;

  function nowText() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
           ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function snapRecord() {
    try { return JSON.parse(localStorage.getItem(SNAP_KEY)) || null; } catch (e) { return null; }
  }
  function snapSave(rec) {
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(rec)); } catch (e) {}
  }

  /* 便宜好用的字符串签名：内容一动，签名必变，用来判断「有没有没导出的改动」 */
  function snapSig(s) {
    var h = 5381, i = s.length;
    while (i) h = (h * 33 ^ s.charCodeAt(--i)) >>> 0;
    return h.toString(36) + '-' + s.length;
  }

  /* 把对象写成一行合法的 JS 字面量 */
  function jsLit(v) {
    return JSON.stringify(v)
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029')
      .replace(/<\//g, '<\\/');
  }

  /* ---------- 内嵌图片：base64 → 真实文件 ----------
     后台上传的 Logo / Favicon / 首页大图都是塞在配置里的 data URL，
     一导出就是几百 KB 的文本。拆成独立文件后 site-data.js 能小一大圈，
     浏览器也省掉一次 base64 解码。 */
  var IMG_SLOTS = [
    { key: 'logoImage', file: 'logo',    label: '顶栏 Logo' },
    { key: 'favicon',   file: 'favicon', label: '浏览器标签图标' },
    { key: 'home',      file: 'home',    label: '首页大图', inHome: true }
  ];
  var IMG_EXT = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg',
    'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg'
  };

  function staticImageFiles(cfg) {
    var out = [];
    (cfg ? IMG_SLOTS : []).forEach(function (slot) {
      var v = slot.inHome
        ? String((cfg.home || {}).image || '')
        : String(cfg[slot.key] || '');
      var m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(v);
      if (!m) return;
      var mime = m[1].toLowerCase();
      var b64 = m[2];
      var ext = IMG_EXT[mime] || 'png';
      out.push({
        slot: slot, mime: mime, ext: ext, b64: b64,
        name: slot.file + '.' + ext,
        rel: 'assets/img/' + slot.file + '.' + ext,
        bytes: Math.round(b64.length * 3 / 4)
      });
    });
    return out;
  }

  /* 把 base64 直接写成文件下载（不经过 data URL，避免大图被浏览器截断） */
  function saveImageFile(im) {
    try {
      var bin = atob(im.b64), n = bin.length;
      var buf = new Uint8Array(n);
      for (var i = 0; i < n; i++) buf[i] = bin.charCodeAt(i);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([buf], { type: im.mime }));
      a.download = im.name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
      return true;
    } catch (e) {
      toast('图片「' + im.slot.label + '」导出失败，可以在「首页内容 / 站点信息」里重新传一次');
      return false;
    }
  }

  /* splitImg = true：配置里的 data URL 换成相对路径 */
  function staticJs(splitImg) {
    var cfg = Store.get();
    var data = Store.dataAll();
    var feed = Store.feedAll();
    var posts = Store.postsAll();
    var entries = (window.SITE_DATA && window.SITE_DATA.entries) || [];
    var pass = Store.isDefaultPasscode() ? '' : Store.passHash();

    if (splitImg) {
      staticImageFiles(cfg).forEach(function (im) {
        if (im.slot.inHome) {
          var home = {};
          Object.keys(cfg.home || {}).forEach(function (k) { home[k] = cfg.home[k]; });
          home.image = im.rel;
          cfg.home = home;
        } else {
          cfg[im.slot.key] = im.rel;
        }
      });
    }

    var out = [];
    out.push('/* 壹号栈 · 站点数据快照');
    out.push('   由后台「备份 → 发布上线」导出，导出于 ' + nowText());
    out.push('   上传位置：assets/js/site-data.js（覆盖同名文件即可，index.html 已经引入它）');
    out.push('   想回到源码里的默认内容：把这个文件清空，只留注释。 */');
    if (pass) out.push('window.XY_PASS = ' + jsLit(pass) + ';');
    out.push('window.XY_CONFIG = ' + jsLit(cfg) + ';');
    out.push('window.SITE_DATA = ' + jsLit({
      /* counts 是 v195 加的：app.js 用它判断「这份数据是全量还是首页摘要」——
         全量（categories/feed 条数够 counts）就说明 site-nav/site-feed 不用再拉。 */
      counts: {
        cats: (data || []).length,
        links: (data || []).reduce(function (n, c) { return n + ((c && c.links) || []).length; }, 0),
        feed: (feed || []).length,
        posts: (posts || []).length
      },
      categories: data,
      feed: feed,
      entries: entries,
      posts: posts
    }) + ';');
    return out.join('\n') + '\n';
  }

  /* ---------- 导出前体检 ----------
     把「传上去会出洋相」的地方先挑出来：空链接、没名字、网址少 http、文章没正文… */
  function healthIssues(data, feed, posts) {
    var out = [];
    var push = function (lv, t, d) { out.push({ lv: lv, t: t, d: d }); };

    (data || []).forEach(function (c) {
      var links = c.links || [];
      var cname = c.name || '未命名分类';
      if (!links.length) push('warn', '空分类', '「' + cname + '」里一个站点都没有');
      links.forEach(function (l) {
        var n = String(l.n == null ? '' : l.n).trim();
        var u = String(l.u == null ? '' : l.u).trim();
        if (!n) push('err', '站点没名字', '分类「' + cname + '」里有个站点没填名字');
        if (!u) { push('err', '空链接', '「' + (n || '未命名') + '」没有网址'); return; }
        /* 站内相对路径也是合法的：assets/tools/xxx.html 跟着站点根走，别当「少了 https://」报错 */
        if (u.charAt(0) === '#' || u.charAt(0) === '/' || /^(assets|api|data)\//.test(u)) return;
        if (!/^https?:\/\//i.test(u)) {
          push('warn', '网址不规范', '「' + (n || u) + '」是 ' + u.slice(0, 48) + '，前面少了 https://');
        } else if (/\s/.test(u)) {
          push('warn', '网址里有空格', '「' + (n || u) + '」：' + u.slice(0, 48));
        }
      });
    });

    var today = new Date(); today.setHours(0, 0, 0, 0);
    (feed || []).forEach(function (f) {
      var title = String(f.title || '').trim();
      /* 保存时会把空标题填成「未命名分享」，所以这两种都算没填 */
      if (!title || title === '未命名分享') {
        push('err', '分享没标题', (f.date || '（无日期）') + ' 有一条分享还是'
          + (title ? '默认的「未命名分享」' : '空的'));
      }
      if (!f.date) push('warn', '分享没日期', '「' + (title || '未命名') + '」没有日期，排不进时间线');
      else {
        var d = new Date(String(f.date) + 'T00:00:00');
        if (!isNaN(d.getTime()) && d > today) {
          push('warn', '分享日期在未来', '「' + title + '」写的是 ' + f.date);
        }
      }
      var u = String(f.url || '');
      if (u && !/^(https?:\/\/|#|\/|\.|mailto:|tel:)/i.test(u)) {
        push('warn', '分享链接怪', '「' + (title || '未命名') + '」的链接是 ' + u.slice(0, 40));
      }
    });

    (posts || []).forEach(function (p) {
      var title = String(p.title || '').trim();
      if (!title || title === '未命名文章') {
        push('err', '文章没标题', 'id = ' + (p.id || '（空）') +
          (title ? '，标题还是默认的「未命名文章」' : ''));
      }
      if (!p.date) push('warn', '文章没日期', '「' + (title || '未命名') + '」');
      if (!p.draft && !String(p.body || '').trim()) {
        push('warn', '文章没正文', '「' + (title || '未命名') + '」是空的，但没标草稿，会出现在列表里');
      }
    });

    /* 本机数据比「随站的那份 site-data.js」还少 → 一导出就把线上内容回退了。
       2026-11-25 真踩：浏览器里那份本地数据是早上导出的快照（676 条分享 / 4 篇文章），
       只新加了一条分享，直接导出会把线上那篇「游猴脚本」删掉。
       比的是 window.SITE_DATA（index.html 加载的那份文件），所以在 file:// 下也照样能查。 */
    var filePost = ((window.SITE_DATA || {}).posts || []).length;
    /* v195：全量分享在 XY_FEED；只读 SITE_DATA.feed 会拿 6 条摘要去比 734 条，
       每次都报「本机分享比站点少 728 条」，把这条告警彻底变成噪音。 */
    var fileFeed = ((window.XY_FEED || (window.SITE_DATA || {}).feed || [])).length;
    var minePost = (posts || []).length;
    var mineFeed = (feed || []).length;
    if (filePost && minePost < filePost) {
      push('err', '本机文章比站点少 ' + (filePost - minePost) + ' 篇',
        '站点随带的 site-data.js 里有 ' + filePost + ' 篇，这台浏览器里只有 ' + minePost +
        ' 篇。现在导出去，线上会跟着少掉这些文章。先去「文章」核对一下，别把线上的删了。');
    }
    if (fileFeed && mineFeed < fileFeed) {
      push('err', '本机分享比站点少 ' + (fileFeed - mineFeed) + ' 条',
        '站点随带的 site-data.js 里有 ' + fileFeed + ' 条，这台浏览器里只有 ' + mineFeed +
        ' 条。多半是这台浏览器存着更早的快照 —— 导出去会把线上那些分享删掉。');
    }

    return out;
  }

  /* ---------- RSS：把 tools/gen-feed.js 的逻辑搬到前台 ----------
     以前改完分享得开终端跑 node 脚本，现在导出时顺手就能下载。 */
  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function siteBase() {
    try {
      if (/^https?:$/.test(location.protocol)) {
        return location.origin + location.pathname.replace(/[^/]*$/, '');
      }
    } catch (e) {}
    return 'https://mackxin.github.io/xingyu/';
  }
  function absUrl(u, base) {
    u = String(u || '').trim();
    if (!u) return base;
    if (/^https?:\/\//i.test(u)) return u;
    if (u.charAt(0) === '#') return base + u;
    return base + u.replace(/^\.?\//, '');
  }
  function rfc822(dateStr) {
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return '';
    var d = new Date(+p[0], +p[1] - 1, +p[2], 9, 0, 0);
    return isNaN(d.getTime()) ? '' : d.toUTCString();
  }
  function mdPlain(s) {
    return String(s || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, ' ')
      .replace(/\|/g, ' ')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s{0,3}>\s?/gm, '')
      .replace(/^\s*([-*+]|\d+[.)])\s+/gm, '')
      .replace(/[`*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function buildFeedXml() {
    var LIMIT = 20;
    var cfg = Store.get();
    var base = siteBase();
    var feed = Store.feedAll().filter(function (f) {
      return f && f.title && rfc822(f.date);
    }).map(function (f) {
      return { date: f.date, title: f.title, url: f.url, desc: f.desc || '', tags: f.tags || [], isPost: false };
    });
    var posts = Store.postsAll().filter(function (p) {
      return p && p.title && !p.draft && rfc822(p.date);
    }).map(function (p) {
      var desc = p.excerpt || mdPlain(p.body);
      if (desc.length > 160) desc = desc.slice(0, 160) + '…';
      return { date: p.date, title: p.title, url: '#/post/' + encodeURIComponent(p.id), desc: desc, tags: p.tags || [], isPost: true };
    });
    var merged = feed.concat(posts);
    merged.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    merged = merged.slice(0, LIMIT);

    var items = merged.map(function (f) {
      var tags = (f.tags || []).map(function (t) { return '    <category>' + xmlEsc(t) + '</category>'; }).join('\n');
      var link = absUrl(f.url, base);
      return [
        '  <item>',
        '    <title>' + xmlEsc((f.isPost ? '📝 ' : '') + f.title) + '</title>',
        '    <link>' + xmlEsc(link) + '</link>',
        '    <guid isPermaLink="true">' + xmlEsc(link) + '</guid>',
        '    <pubDate>' + rfc822(f.date) + '</pubDate>',
        '    <description>' + xmlEsc(f.desc || '') + '</description>',
        tags,
        '  </item>'
      ].filter(Boolean).join('\n');
    }).join('\n');

    var out = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
      '  <channel>',
      '    <title>' + xmlEsc((cfg.siteName || '壹号栈') + ' · 灵感与文章') + '</title>',
      '    <link>' + xmlEsc(base) + '</link>',
      '    <description>' + xmlEsc((cfg.tagline || '壹号为栈，随处可归') +
        ' —— 每天一小条，记录遇见的工具、灵感与小发现，也写点长一点的文章。') + '</description>',
      '    <language>zh-cn</language>',
      '    <lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate>',
      '    <generator>' + xmlEsc((cfg.siteLatin || 'YIHAOZHAN') + ' gen-feed') + '</generator>',
      '    <atom:link href="' + xmlEsc(base + 'feed.xml') + '" rel="self" type="application/rss+xml" />',
      items,
      '  </channel>',
      '</rss>',
      ''
    ].filter(Boolean).join('\n');
    return { text: out, count: merged.length, base: base };
  }

  function staticStat() {
    var cfg = Store.get();
    var text = staticJs(splitImgs);
    var rec = snapRecord();
    var sig = snapSig(text);
    var d = counts();
    var bytes;
    try { bytes = new Blob([text]).size; } catch (e) { bytes = text.length * 2; }
    var imgs = staticImageFiles(cfg);
    var imgBytes = 0;
    imgs.forEach(function (im) { imgBytes += im.bytes; });
    return {
      sig: sig,
      bytes: bytes,
      imgBytes: imgBytes,
      imgs: imgs,
      never: !rec,
      dirty: !rec || rec.sig !== sig,
      at: (rec && rec.at) || '',
      pass: !Store.isDefaultPasscode(),
      issues: healthIssues(Store.dataAll(), Store.feedAll(), Store.postsAll())
        .sort(function (a, b) { return (a.lv === 'err' ? 0 : 1) - (b.lv === 'err' ? 0 : 1); }),
      summary: d.cats + ' 个分类 · ' + d.links + ' 个站点 · ' +
        Store.feedAll().length + ' 条分享 · ' + Store.postsAll().length + ' 篇文章 · 文件约 ' +
        Math.max(1, Math.round(bytes / 1024)) + ' KB' +
        (splitImgs && imgs.length ? '（图片另存 ' + imgs.length + ' 个文件，' + fmtBytes(imgBytes) + '）' : '')
    };
  }

  function healthHtml(issues) {
    if (!issues.length) {
      return '<p class="admin-tip sn-ok">✅ 体检通过：站点、分享、文章都没查出问题，可以放心导。</p>';
    }
    var errs = issues.filter(function (i) { return i.lv === 'err'; }).length;
    var warns = issues.length - errs;
    var head = '<p class="admin-tip sn-warn">🔍 体检发现 <b>' + issues.length + '</b> 处问题' +
      (errs ? '（<b>' + errs + ' 处会先拦住导出</b>' + (warns ? '，' + warns + ' 处可以忽略' : '') + '）'
            : '（都不影响使用，看到就顺手改改）') + '：</p>';
    var rows = issues.slice(0, 8).map(function (i) {
      return '<li class="sn-issue sn-issue--' + i.lv + '"><b>' + esc(i.t) + '</b>　' + esc(i.d) + '</li>';
    }).join('');
    var more = issues.length > 8
      ? '<li class="sn-issue sn-issue--more">…… 还有 ' + (issues.length - 8) + ' 处，改完再点一次导出会重新检查</li>'
      : '';
    return head + '<ul class="sn-issues">' + rows + more + '</ul>';
  }

  /* 只有「err」级别的才算真错误：空链接、站点没名字、文章没标题 —— 这些传上去访客直接看到空缺 */
  function snapErrs() {
    return healthIssues(Store.dataAll(), Store.feedAll(), Store.postsAll())
      .filter(function (i) { return i.lv === 'err'; });
  }

  /* 导出闸门：标红的错误先拦一下。
     不是死拦 —— 有些错你心里有数就是要导，所以留了「仍然导出」的出口，
     但必须自己明确点一次，避免手滑把半成品推上线。 */
  function snapGate(cb) {
    var errs = snapErrs();
    if (!errs.length) { cb(); return; }
    var top = errs.slice(0, 4).map(function (i) {
      return '· <b>' + esc(i.t) + '</b>　' + esc(i.d);
    }).join('<br>');
    askConfirm({
      title: '还有 ' + errs.length + ' 处错误没改',
      desc: '导出去访客会直接看到这些空缺：<br>' + top +
        (errs.length > 4 ? '<br>…还有 ' + (errs.length - 4) + ' 处' : '') +
        '<br><br>建议先回去改完再导。真要现在导，也不是不行。',
      ok: '知道，仍然导出',
      cancel: '回去改',
      safe: true,
      icon: '🔍'
    }, cb);
  }

  /* ---------- 核对线上版本 ----------
     在虚拟主机的后台里打开这一页时，assets/js/site-data.js 就是线上那一份，
     同源直接 fetch 得到，不需要跨域。读文件头那行「导出于 …」比一比就知道传没传。 */
  function localPreview() {
    try {
      var h = location.hostname;
      return location.protocol === 'file:' || h === 'localhost' ||
             h === '127.0.0.1' || h === '0.0.0.0' || h === '';
    } catch (e) { return false; }
  }

  /* ---------- 一键推送到 GitHub ----------
     本来「导出 → 下载文件 → 拷进仓库 → git push」是一条手工链。GitHub 的
     Contents API 支持浏览器直连（带 CORS），所以这一步可以就在这一页里做完。

     推上去之后：Pages 自动重建 → 仓库里的 rebake workflow 自动重烘 api/app.json
     → App 也跟着新（站点和 App 都从仓库读）。只剩国内镜像得回本机敲 xysync ——
     FTP 只能在本地连，浏览器没有这条路。
     令牌只存本机 localStorage，只发往 api.github.com，绝不进 site-data.js。 */
  var GHPUSH_KEY = 'xingyu.ghpush.v1';
  var GH_TARGET = {
    owner: 'Mackxin', repo: 'xingyu',
    path: 'assets/js/site-data.js', branch: 'main'
  };

  function ghStateLoad() {
    try { return JSON.parse(localStorage.getItem(GHPUSH_KEY)) || {}; } catch (e) { return {}; }
  }
  function ghStateSave(o) {
    try { localStorage.setItem(GHPUSH_KEY, JSON.stringify(o || {})); } catch (e) {}
  }

  /* UTF-8 安全的 base64：site-data.js 里全是中文，直接 btoa 会炸。
     分块喂 —— 500 KB 一次 apply 会把调用栈撑爆。 */
  function b64utf8(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin);
  }

  function ghApi(path, token, opts) {
    opts = opts || {};
    return fetch('https://api.github.com' + path, {
      method: opts.method || 'GET',
      cache: 'no-store',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.text().then(function (txt) {
        var j = null;
        try { j = JSON.parse(txt); } catch (e) {}
        if (!r.ok) {
          var msg = (j && j.message) || ('HTTP ' + r.status);
          if (r.status === 401) msg = '令牌不对或已过期';
          else if (r.status === 403) msg = '令牌没有这个仓库的写入权限（Contents 要设成 Read and write）';
          else if (r.status === 404) msg = '读不到这个仓库 —— 大概率是令牌没勾上它';
          else if (r.status === 409) msg = '远端刚被别处改过（sha 对不上），再点一次就好';
          throw new Error(msg);
        }
        return j;
      });
    });
  }

  function ghPushFile(token, text, cb) {
    var api = '/repos/' + GH_TARGET.owner + '/' + GH_TARGET.repo +
              '/contents/' + GH_TARGET.path;
    ghApi(api + '?ref=' + GH_TARGET.branch, token).then(function (cur) {
      var body = {
        message: '内容同步：后台一键推送，导出于 ' + nowText(),
        content: b64utf8(text),
        branch: GH_TARGET.branch
      };
      if (cur && cur.sha) body.sha = cur.sha;   /* 更新已有文件必须带 sha */
      return ghApi(api, token, { method: 'PUT', body: body });
    }).then(function (r) {
      cb(null, (r && r.commit) || {});
    }).catch(function (e) {
      cb((e && e.message) || '网络错误');
    });
  }

  function liveCheck(cb) {
    if (typeof fetch !== 'function') { cb('这个浏览器不支持 fetch'); return; }
    if (location.protocol === 'file:') { cb('文件是本机双击打开的，没有线上地址'); return; }
    fetch('assets/js/site-data.js?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (txt) {
      var m = /导出于\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/.exec(txt);
      var bytes;
      try { bytes = new Blob([txt]).size; } catch (e) { bytes = txt.length * 2; }
      /* 「空文件」要认真正的赋值语句 —— 出厂那个空文件里，注释也写着
         window.XY_CONFIG / window.SITE_DATA，光搜单词会误判成"有内容" */
      cb(null, { at: m ? m[1] : '', bytes: bytes, empty: !/window\.SITE_DATA\s*=/.test(txt) });
    }).catch(function (e) {
      cb((e && e.message) || '网络错误');
    });
  }

  /* ============ 导出整站内容（后台所有「导出 site.json」都走这里） ============
     一个文件装全部内容：{ _note, site, nav, feed, entries, posts }。
     **导出不碰草稿**（v193 起）：导出只是把文件给你，浏览器里那份改动还在，
     刷新、关页面都不会丢；想扔掉草稿得自己点「🗑 丢弃草稿」。 */
  async function exportSiteFile() {
    /* 草稿基于旧内容时先拦一下：草稿存的是整份数组，导出会把线上后来补的那批盖掉 */
    var info = Store.draftInfo();
    if (info.stale && info.stale.length) {
      var what = info.stale.map(function (s) { return s.n + ' ' + s.unit; }).join('、');
      var go = await xydConfirm({
        icon: '⚠️',
        danger: true,
        title: '这份草稿比线上旧',
        sub: '线上后来又多了 ' + what,
        note: '继续导出，就会用草稿里的旧内容<b>盖掉</b>这些新增。' +
              '更稳的做法是先「丢弃草稿，载入线上最新」，再重新改一遍。',
        okText: '我知道，仍然导出',
        cancelText: '先不导出'
      });
      if (!go) return;
    }
    var data = Store.exportSite();
    var links = (data.nav || []).reduce(function (n, c) {
      return n + ((c && c.links) ? c.links.length : 0); }, 0);
    download('site.json', JSON.stringify(data, null, 2) + '\n', 'application/json');
    /* v193：导出**不清草稿**。清了就会出这种事：用户把文件当备份存着、没立刻覆盖
       content/site.json，一刷新后台照烘焙产物重画，新加的那条「不见了」——
       2026-12-03 就这么丢过一次（「好片严选」）。要清草稿有单独的按钮。 */
    toast('已导出：' + links + ' 条链接 · ' + (data.feed || []).length + ' 条分享 · ' +
      (data.posts || []).length + ' 篇。草稿还留在浏览器里，没丢');
    if (app().rerender) app().rerender();
  }
  /* ============ 一键发布（v174）：后台点一下，本机服务替你把全端推完 ============
     链路：这一页（127.0.0.1）POST /__publish → tools/preview.py 收下草稿 → 烘 →
     tools/sync.py 提交推送 + 传镜像 + 核对 → 逐行日志再拉回来显示。
     线上域名没有这条通道（预览服务只在本机跑），所以那边只给老办法。 */
  /* ---------- 自绘确认框 / 发布进度（v176） ----------
     原来用 window.confirm：又灰又小，字号改不了，还看不清「点了确定之后到底在干嘛」。
     换成自己画的一张卡：条数分成三格、按钮分主次、发布时原地变成进度条 + 阶段 + 计时。 */
  var XYD = { el: null, resolve: null, t0: 0, timer: 0 };

  function xydMount(html) {
    xydTeardown();
    var wrap = document.createElement('div');
    wrap.className = 'xyd';
    wrap.id = 'xyd';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = '<div class="xyd__veil"></div>' + html;
    document.body.appendChild(wrap);
    XYD.el = wrap;
    /* 两帧后再加 .is-in，让卡片从下方 12px 淡入，不然和挂载撞在一起没有动画 */
    requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('is-in'); }); });
    return wrap;
  }

  function xydTeardown() {
    if (XYD.timer) { clearInterval(XYD.timer); XYD.timer = 0; }
    if (XYD.keyFn) { document.removeEventListener('keydown', XYD.keyFn, true); XYD.keyFn = null; }
    var el = XYD.el || document.getElementById('xyd');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    XYD.el = null;
    XYD.resolve = null;
  }

  /* ============ 「本次改了什么」 ============
     发布前最想确认的是「这一版多了什么」，可三个大数字永远是 2081 / 729 / 5 ——
     说得出总量，说不出增量。所以这里把「准备发的这一份」和「线上正在跑的」
     逐块比一遍，把新加的名字点出来。
     基准刻意用 site-data.js 与 XY_CONFIG（线上真在用的那份产物），不是草稿里记的
     base：base 只记条数，说不出是哪几条。 */
  var PUB_SITE_GROUPS = [
    ['站名标语', ['siteName', 'siteLatin', 'tagline']],
    ['首页文案', ['home.eyebrow', 'home.titleTop', 'home.titleMain', 'home.descBefore',
                  'home.descAfter', 'home.rotator', 'home.cta1Text', 'home.cta1Url',
                  'home.cta2Text', 'home.badge', 'home.stats',
                  'home.featuredTitle', 'home.featuredDesc',
                  'home.sponsorOn', 'home.sponsorTitle', 'home.sponsorDesc',
                  'home.sponsorNote', 'home.sponsorCodes', 'home.sponsorLink']],
    ['首页大图', ['home.image', 'home.imageFit', 'home.imageShape', 'home.imageLink',
                  'logoImage', 'favicon']],
    ['关于页', ['about']],
    ['分享页广告', ['ad']],
    ['外观配色', ['theme', 'themeDefault', 'cardDensity', 'showSearch', 'showTopBrand',
                  'showTopLinks', 'showTopSaved', 'showTopTheme', 'showTopFilter',
                  'showTopChat', 'showTopFoot', 'showTopSpace', 'showTopRefresh',
                  'showIcons', 'showDesc', 'showCatIcon', 'showCatCount']],
    ['我的空间模块', ['spaceWidgets']],
    ['阅读设置', ['read']],
    ['自定义链接', ['customLinks']],
    ['统计与日期', ['startDate', 'topDate']]
  ];

  /* 按 a.b.c 取一串字段，拼成一个字符串用来比 —— 省得为每块写一遍深比较 */
  function digSig(o, paths) {
    var out = [];
    (paths || []).forEach(function (p) {
      var v = o, seg = p.split('.'), i;
      for (i = 0; i < seg.length && v != null; i++) v = v[seg[i]];
      out.push(p + '=' + JSON.stringify(v === undefined ? null : v));
    });
    return out.join('\u0001');
  }

  /* ============ 本机那份站点设置，和线上差在哪 ============
     为什么要管这件事：`site`（站名 / 关于页 / 首页大图 / 首页卡片 / 外观）是**整份
     存在这台浏览器的 localStorage 里**的。线上后来改过（哪怕是我直接改
     content/site.json 再发），这台浏览器不会自动重新载入 —— 下次点发布，
     就用手上这份旧的把线上的新改动盖回去。
     2026-11-28 一晚上就这样丢了两次「关于页」（退回「关于壹号栈」）。
     这里做两件事：顶部黄条提醒 + 一颗「⟲ 用线上设置覆盖本机」。
     提醒要说出**具体哪个字段**：只说「不一样」等于没说 —— 看见了也不知道
     该不该点那颗按钮（2026-12-03 小宝问「到底哪里不一样」）。 */
  var SITE_EXTRA_PATHS = ['home.entries', 'home.featuredPicks', 'home.featuredCount'];

  function siteAllPaths() {
    var out = [];
    PUB_SITE_GROUPS.forEach(function (g) { out = out.concat(g[1]); });
    return out.concat(SITE_EXTRA_PATHS);
  }

  /* 按 a.b.c 取一个值 */
  function siteField(o, p) {
    var v = o, seg = p.split('.'), i;
    for (i = 0; i < seg.length && v != null; i++) v = v[seg[i]];
    return v;
  }

  /* 未设的字段（undefined）和 null 当同一件事，省得每个没填的字段都报一遍 */
  function siteSame(a, b) {
    return JSON.stringify(a === undefined ? null : a) ===
           JSON.stringify(b === undefined ? null : b);
  }

  /* 比出来的是「哪一块、哪个字段」，不是一句笼统的「不一样」 */
  function siteDriftList() {
    var live = window.XY_CONFIG, mine;
    if (!live) return [];
    try { mine = Store.get(); } catch (e) { return []; }
    if (!mine) return [];
    var groups = PUB_SITE_GROUPS.concat([['首页卡片', SITE_EXTRA_PATHS]]);
    var out = [];
    groups.forEach(function (g) {
      (g[1] || []).forEach(function (p) {
        var a = siteField(mine, p), b = siteField(live, p);
        if (siteSame(a, b)) return;
        var deep = siteDeepDiff(a, b);
        out.push({ group: g[0], path: p, mine: a, live: b, sub: deep.sub, rows: deep.rows });
      });
    });
    return out;
  }

  /* 对象 / 数组再往里看一层：给出「差在哪几个子键」+ 逐项的本机值与线上值。
     只给「共 2 条 vs 共 2 条」等于没说 —— 收款码就是这种：条数一样，图换了
     （2026-12-03 小宝看到的就是这一行，还是不知道该选哪边）。 */
  function siteDeepDiff(a, b) {
    var rows = [];
    var push = function (label, x, y) {
      if (rows.length >= 4) return;
      rows.push({ label: label, mine: x, live: y });   /* 存原值，渲染时才能出预览图 */
    };
    if (Array.isArray(a) && Array.isArray(b)) {
      var n = Math.max(a.length, b.length);
      for (var i = 0; i < n && rows.length < 4; i++) {
        var x = a[i], y = b[i];
        if (siteSame(x, y)) continue;
        var tag = '第 ' + (i + 1) + ' 条';
        var isObj = x && y && typeof x === 'object' && typeof y === 'object' &&
                    !Array.isArray(x) && !Array.isArray(y);
        if (isObj) {
          Object.keys(Object.assign({}, x, y)).forEach(function (k) {
            if (siteSame(x[k], y[k])) return;
            push(tag + ' · ' + k, x[k], y[k]);
          });
        } else {
          push(tag, x, y);
        }
      }
    } else if (a && b && typeof a === 'object' && typeof b === 'object' &&
               !Array.isArray(a) && !Array.isArray(b)) {
      Object.keys(Object.assign({}, a, b)).forEach(function (k) {
        if (siteSame(a[k], b[k])) return;
        push(k, a[k], b[k]);
      });
    } else {
      push('', a, b);
    }
    return {
      sub: rows.map(function (r) { return r.label; }).filter(Boolean).join('、'),
      rows: rows
    };
  }

  /* 一句话说清一个值：内嵌 base64 图只说类型和体积，否则截断 */
  function siteBrief(v) {
    if (v === undefined || v === null) return '（空）';
    if (typeof v === 'string') {
      if (/^data:/i.test(v)) {
        var mime = (v.match(/^data:([^;,]+)/) || [])[1] || 'data';
        return '内嵌图（' + mime.replace('image/', '') + '，约 ' +
               Math.max(1, Math.round(v.length / 1024)) + ' KB）';
      }
      return v.length > 64 ? v.slice(0, 64) + '…' : v;
    }
    if (typeof v === 'boolean') return v ? '开' : '关';
    if (typeof v === 'object') {
      var s = JSON.stringify(v);
      return s.length > 64 ? s.slice(0, 64) + '…' : s;
    }
    return String(v);
  }

  /* 给人看的取值：长文本截断、数组/对象只说规模 —— 红条里塞不下全文 */
  function siteValText(v) {
    if (v === undefined || v === null || v === '') return '（空）';
    if (typeof v === 'boolean') return v ? '开' : '关';
    if (typeof v === 'number') return String(v);
    if (Array.isArray(v)) return '共 ' + v.length + ' 条';
    if (typeof v === 'object') return '共 ' + Object.keys(v).length + ' 项';
    var s = String(v);
    return s.length > 34 ? s.slice(0, 34) + '…' : s;
  }

  /* 值 +（能认出来就带上）一张小预览图。
     收款码这种「图换了」的差异，看文件名根本判断不了该留哪张 —— 直接给图看。 */
  function siteValHtml(v) {
    var txt = '<code>' + esc(siteBrief(v)) + '</code>';
    if (typeof v !== 'string') return '<span class="admin-drift__v">' + txt + '</span>';
    var src = '';
    if (/^data:image\//i.test(v)) src = v;
    else if (/\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(v.trim())) {
      /* 相对路径按站点根解析；线上 / 预览都吃得下 */
      src = v.trim();
    }
    if (!src) return '<span class="admin-drift__v">' + txt + '</span>';
    return '<span class="admin-drift__v">' +
        '<img class="admin-drift__thumb" alt="" loading="lazy" src="' + esc(src) + '"' +
          ' onerror="this.classList.add(\'is-dead\')">' +
        txt +
      '</span>';
  }

  /* ============ 图一样就别报差异 ============
     本机存的是上传时的 base64，线上是烘焙出来的 assets/support/sponsor-N.jpg ——
     字面值不同，图却是同一张。JSON 比字符串当然判「不一样」，可人看到的是一模一样的二维码，
     于是这条红条永远消不掉（2026-12-03 小宝：「这个图片不是一样的么」）。
     所以渲染完再跑一遍：把两边的图解码、缩到同一尺寸比像素，一样就把这条差异撤掉。 */
  var IMG_GRID = 96;          /* 比像素用的方图边长（两种比例都压成方图，才能直接减） */
  var imgPixCache = {};
  function imgPixels(src) {
    if (imgPixCache[src]) return imgPixCache[src];
    imgPixCache[src] = new Promise(function (res) {
      var img = new Image();
      img.onload = function () {
        var W = img.naturalWidth || 0, H = img.naturalHeight || 0;
        if (!W || !H) return res(null);
        try {
          var c = document.createElement('canvas');
          c.width = IMG_GRID; c.height = IMG_GRID;
          var ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, IMG_GRID, IMG_GRID);
          res({ W: W, H: H, d: ctx.getImageData(0, 0, IMG_GRID, IMG_GRID).data });
        } catch (e) { res(null); }   /* 画布被污染 / 浏览器不支持 → 当作认不出 */
      };
      img.onerror = function () { res(null); };
      img.src = src;
    });
    return imgPixCache[src];
  }

  /* 同一张图的判据：长宽比接近 + 逐像素平均差够小 + 大差异像素极少。
     两个不同的二维码在这些条件下差得很明显（模块位置全变），不会误判成同一张。 */
  function imgSame(x, y) {
    if (!x || !y) return Promise.resolve(false);
    if (x === y) return Promise.resolve(true);
    return Promise.all([imgPixels(x), imgPixels(y)]).then(function (r) {
      var a = r[0], b = r[1];
      if (!a || !b) return false;
      var ra = a.W / a.H, rb = b.W / b.H;
      if (Math.abs(ra - rb) / Math.max(ra, rb) > 0.03) return false;
      var n = a.d.length, sum = 0, big = 0, i, m, v;
      for (i = 0; i < n; i += 4) {
        m = Math.abs(a.d[i] - b.d[i]);
        v = Math.abs(a.d[i + 1] - b.d[i + 1]); if (v > m) m = v;
        v = Math.abs(a.d[i + 2] - b.d[i + 2]); if (v > m) m = v;
        sum += m;
        if (m > 40) big++;
      }
      var px = n / 4;
      return (sum / px) <= 6 && (big / px) <= 0.02;
    });
  }

  /* 把「其实是同一张图」的差异从表里撤掉；撤空了就把整条红条也收掉 */
  function pruneDriftImages(root) {
    var bar = root.querySelector('.admin-head__drift');
    if (!bar) return;
    var ones = [].slice.call(bar.querySelectorAll('.admin-drift__one'));
    if (!ones.length) return;
    Promise.all(ones.map(function (one) {
      var imgs = one.querySelectorAll('img.admin-drift__thumb');
      if (imgs.length < 2) return false;
      var a = imgs[0], b = imgs[1];
      if (a.classList.contains('is-dead') || b.classList.contains('is-dead')) return false;
      return imgSame(a.getAttribute('src'), b.getAttribute('src')).then(function (same) {
        if (same) one.setAttribute('data-same-img', '1');
        return same;
      });
    })).then(function () {
      var same = bar.querySelectorAll('.admin-drift__one[data-same-img]');
      if (!same.length) return;
      Array.prototype.forEach.call(same, function (one) {
        var subTr = one.closest('tr');
        if (!subTr) return;
        if (subTr.querySelectorAll('.admin-drift__one:not([data-same-img])').length) {
          if (one.parentNode) one.parentNode.removeChild(one);
          return;
        }
        /* 这一行差异全是「同一张图的两种写法」→ 连字段行一起撤掉 */
        var rowTr = subTr.previousElementSibling;
        if (rowTr && rowTr.parentNode) rowTr.parentNode.removeChild(rowTr);
        if (subTr.parentNode) subTr.parentNode.removeChild(subTr);
      });
      retitleDrift(bar);
    });
  }

  /* 撤掉几行之后，标题里的「N 项」和「差在…」得跟着改，否则数字对不上 */
  function retitleDrift(bar) {
    var rows = [].slice.call(
      bar.querySelectorAll('.admin-drift__t tbody > tr:not(.admin-drift__sub)'));
    if (!rows.length) { if (bar.parentNode) bar.parentNode.removeChild(bar); return; }
    var b = bar.querySelector(':scope > b');
    if (b) b.textContent = '⚠ 本机的站点设置跟线上不一样：' + rows.length + ' 项';
    var groups = [], seen = {};
    rows.forEach(function (tr) {
      var name = (tr.cells && tr.cells[0] ? tr.cells[0].textContent : '').trim();
      if (name && !seen[name]) { seen[name] = 1; groups.push(name); }
    });
    var sum = bar.querySelector('.admin-drift__sum');
    if (sum) {
      sum.innerHTML = '差在 <b>' + esc(groups.slice(0, 4).join('、')) +
        (groups.length > 4 ? ' 等 ' + groups.length + ' 块' : '') + '</b>。' +
        '这些整份存在这台浏览器里，发布会用<b>本机这份覆盖线上</b>；' +
        '想以线上为准就点右边那颗。';
    }
  }

  function driftHtml(rows) {
    var groups = [], seen = {};
    rows.forEach(function (r) {
      if (seen[r.group]) return;
      seen[r.group] = 1; groups.push(r.group);
    });
    var list = rows.map(function (r) {
      var mineTxt = siteValText(r.mine) + (r.sub ? '，差在 ' + r.sub : '');
      var tr = '<tr><td>' + esc(r.group) + '</td>' +
        '<td><code>' + esc(r.path) + '</code></td>' +
        '<td>' + esc(mineTxt) + '</td>' +
        '<td>' + esc(siteValText(r.live)) + '</td></tr>';
      /* 再跟一行逐项对比：这才是「到底哪不一样」的答案 */
      if (r.rows && r.rows.length) {
        tr += '<tr class="admin-drift__sub"><td colspan="4">' +
          r.rows.map(function (d) {
            return '<span class="admin-drift__one">' +
              (d.label ? '<b>' + esc(d.label) + '</b>' : '') +
              '<span class="admin-drift__pair"><em>本机</em>' + siteValHtml(d.mine) + '</span>' +
              '<span class="admin-drift__pair"><em>线上</em>' + siteValHtml(d.live) + '</span>' +
            '</span>';
          }).join('') + '</td></tr>';
      }
      return tr;
    }).join('');
    return '<div class="admin-head__stale admin-head__drift">' +
        '<b>⚠ 本机的站点设置跟线上不一样：' + rows.length + ' 项</b>' +
        '<span class="admin-drift__sum">差在 <b>' + esc(groups.slice(0, 4).join('、')) +
          (groups.length > 4 ? ' 等 ' + groups.length + ' 块' : '') + '</b>。' +
          '这些整份存在这台浏览器里，发布会用<b>本机这份覆盖线上</b>；' +
          '想以线上为准就点右边那颗。</span>' +
        '<button class="btn btn--ghost" type="button" data-sync-cfg>⟲ 用线上设置覆盖本机</button>' +
        '<details class="admin-drift__more"><summary>看具体是哪个字段</summary>' +
          '<table class="admin-drift__t"><thead><tr>' +
            '<th>区块</th><th>字段</th><th>本机</th><th>线上</th>' +
          '</tr></thead><tbody>' + list + '</tbody></table></details>' +
      '</div>';
  }

  /* 名字列表：前 3 个 + 「等 N 个」，全空的给个兜底，免得出现空括号 */  function nameList(names, cap) {
    cap = cap || 3;
    var clean = (names || []).filter(Boolean);
    if (!clean.length) return '';
    return clean.slice(0, cap).join('、') + (clean.length > cap ? ' 等 ' + clean.length + ' 个' : '');
  }

  /* 返回 [{ tag, head, more }]，tag 是左边那个小标签，head 一句话，more 是名字明细 */
  function pubDiff(data) {
    /* v195：全量分类/分享拆到 site-nav.js / site-feed.js 了，
       site-data.js 里只剩首页那几条。这里要把「线上那份」拼成完整的一副牌，
       否则差异对比会把整站两千条链接、七百条分享全算成「要删掉」。 */
    var S = window.SITE_DATA || {};
    S = {
      categories: window.XY_NAV || S.categories || [],
      feed: window.XY_FEED || S.feed || [],
      posts: S.posts || [],
      entries: S.entries || []
    };
    var cfg = window.XY_CONFIG || {};
    var site = (data && data.site) || {};
    var rows = [];

    /* ---- 导航：分类按 id 认，链接按「分类 id + 网址」认 ---- */
    var oldLinks = {}, oldCatName = {}, newLinks = {}, newCatName = {};
    var scan = function (list, links, names) {
      (list || []).forEach(function (c) {
        if (!c) return;
        names[c.id] = c.name || '';
        (c.links || []).forEach(function (l) {
          if (!l || !l.u) return;
          links[c.id + '\u0002' + l.u] = l;
        });
      });
    };
    scan(S.categories, oldLinks, oldCatName);
    scan(data.nav, newLinks, newCatName);

    var addL = [], delL = [], renL = [];
    Object.keys(newLinks).forEach(function (k) {
      if (!oldLinks[k]) addL.push(newLinks[k].n || newLinks[k].u);
      else if ((oldLinks[k].n || '') !== (newLinks[k].n || '')) renL.push(newLinks[k].n || newLinks[k].u);
    });
    Object.keys(oldLinks).forEach(function (k) {
      if (!newLinks[k]) delL.push(oldLinks[k].n || oldLinks[k].u);
    });
    var addC = [], delC = [], renC = [];
    Object.keys(newCatName).forEach(function (id) {
      if (!(id in oldCatName)) addC.push(newCatName[id]);
      else if (oldCatName[id] !== newCatName[id]) renC.push(newCatName[id]);
    });
    Object.keys(oldCatName).forEach(function (id) {
      if (!(id in newCatName)) delC.push(oldCatName[id]);
    });
    var navBits = [], navNames = [];
    if (addL.length) { navBits.push('新增 ' + addL.length + ' 条链接'); navNames = navNames.concat(addL); }
    if (delL.length) navBits.push('删掉 ' + delL.length + ' 条');
    if (renL.length) navBits.push('改名 ' + renL.length + ' 条');
    if (addC.length) { navBits.push('新增分类「' + nameList(addC, 2) + '」'); }
    if (delC.length) navBits.push('删掉分类 ' + delC.length + ' 个');
    if (renC.length) navBits.push('分类改名 ' + renC.length + ' 个');
    if (navBits.length) {
      rows.push({ tag: '导航', head: navBits.join(' · '), more: navNames.length ? '新加：' + nameList(navNames, 4) : '' });
    }

    /* ---- 分享：按网址认（没网址的按标题），改名单独算 ---- */
    var oldF = {}, newF = {};
    (S.feed || []).forEach(function (f) { if (f) oldF[f.url || ('t:' + f.title)] = f; });
    (data.feed || []).forEach(function (f) { if (f) newF[f.url || ('t:' + f.title)] = f; });
    var addF = [], delF = [], renF = 0;
    Object.keys(newF).forEach(function (k) {
      if (!oldF[k]) addF.push(newF[k].title);
      else if ((oldF[k].title || '') !== (newF[k].title || '')) renF++;
    });
    Object.keys(oldF).forEach(function (k) { if (!newF[k]) delF.push(oldF[k].title); });
    var feedBits = [];
    if (addF.length) feedBits.push('新增 ' + addF.length + ' 条');
    if (delF.length) feedBits.push('删掉 ' + delF.length + ' 条');
    if (renF) feedBits.push('改标题 ' + renF + ' 条');
    if (feedBits.length) {
      rows.push({
        tag: '分享',
        head: feedBits.join(' · '),
        more: addF.length ? '新加：' + nameList(addF, 4) : (delF.length ? '删掉：' + nameList(delF, 4) : '')
      });
    }

    /* ---- 文章：按 id 认 ---- */
    var oldP = {}, newP = {};
    (S.posts || []).forEach(function (p) { if (p) oldP[p.id] = p; });
    (data.posts || []).forEach(function (p) { if (p) newP[p.id] = p; });
    var addP = [], delP = [], editP = 0;
    Object.keys(newP).forEach(function (id) {
      if (!oldP[id]) addP.push(newP[id].title);
      else if (JSON.stringify(oldP[id]) !== JSON.stringify(newP[id])) editP++;
    });
    Object.keys(oldP).forEach(function (id) { if (!newP[id]) delP.push(oldP[id].title); });
    var postBits = [];
    if (addP.length) postBits.push('新增 ' + addP.length + ' 篇');
    if (delP.length) postBits.push('删掉 ' + delP.length + ' 篇');
    if (editP) postBits.push('改了 ' + editP + ' 篇');
    if (postBits.length) {
      rows.push({
        tag: '文章',
        head: postBits.join(' · '),
        more: addP.length ? '新加：' + nameList(addP, 4) : (delP.length ? '删掉：' + nameList(delP, 4) : '')
      });
    }

    /* ---- 首页卡片：数一数换了几张（比顺序，不猜内容） ---- */
    var oldE = (cfg.home && cfg.home.entries) || [];
    var newE = (site.home && site.home.entries) || [];
    var eKey = function (e) { return (e && (e.route || '')) + '\u0002' + (e && e.title || ''); };
    var oldES = oldE.map(eKey).join('\u0001');
    var newES = newE.map(eKey).join('\u0001');
    if (oldES !== newES) {
      var eAdd = newE.filter(function (e) { return oldE.map(eKey).indexOf(eKey(e)) < 0; });
      rows.push({
        tag: '首页卡片',
        head: oldE.length === newE.length ? '换了顺序 / 内容' : oldE.length + ' 张 → ' + newE.length + ' 张',
        more: eAdd.length ? '新加：' + nameList(eAdd.map(function (e) { return e.title; }), 3) : ''
      });
    }

    /* ---- site 段其余几块：整块比，只说「哪块变了」 ---- */
    PUB_SITE_GROUPS.forEach(function (g) {
      if (digSig(site, g[1]) !== digSig(cfg, g[1])) {
        rows.push({ tag: g[0], head: '有改动', more: '' });
      }
    });

    return rows;
  }

  function xydDiff(rows) {
    if (!rows) return '';
    if (!rows.length) {
      return '<div class="xyd__diff">' +
          '<p class="xyd__diff-none">内容跟线上<b>一模一样</b> —— 这次只会把文件重传一遍。</p>' +
        '</div>';
    }
    return '<div class="xyd__diff">' +
        '<p class="xyd__diff-h">本次改动<em>对比线上正在跑的版本</em></p>' +
        '<ul class="xyd__diff-list">' + rows.map(function (r) {
          return '<li>' +
              '<span class="xyd__diff-tag">' + esc(r.tag) + '</span>' +
              '<span class="xyd__diff-body">' + esc(r.head) +
                (r.more ? '<em>' + esc(r.more) + '</em>' : '') + '</span>' +
            '</li>';
        }).join('') + '</ul>' +
      '</div>';
  }

  function xydStats(list) {
    if (!list || !list.length) return '';
    return '<div class="xyd__stats">' + list.map(function (s) {
      return '<div class="xyd__stat"><b>' + esc(String(s.n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')) +
        '</b><span>' + esc(s.unit) + '</span></div>';
    }).join('') + '</div>';
  }

  /* 确认框：返回 Promise<boolean>，跟 confirm 一个用法，只是 await 一下 */
  function xydConfirm(o) {
    o = o || {};
    var danger = !!o.danger;
    var html =
      '<div class="xyd__card' + (danger ? ' xyd__card--danger' : '') + '">' +
        '<div class="xyd__top">' +
          '<span class="xyd__ico' + (danger ? ' xyd__ico--danger' : '') + '">' + (o.icon || '🚀') + '</span>' +
          '<div class="xyd__ttl">' +
            '<h3>' + esc(o.title || '确定吗？') + '</h3>' +
            (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') +
          '</div>' +
        '</div>' +
        xydStats(o.stats) +
        xydDiff(o.diff) +
        (o.note ? '<p class="xyd__note">' + o.note + '</p>' : '') +
        (o.tips && o.tips.length
          ? '<ul class="xyd__tips">' + o.tips.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>'
          : '') +
        '<div class="xyd__acts">' +
          '<button class="xyd__btn" type="button" data-xyd="cancel">' + esc(o.cancelText || '取消') + '</button>' +
          '<button class="xyd__btn xyd__btn--go' + (danger ? ' xyd__btn--danger' : '') +
            '" type="button" data-xyd="ok">' + esc(o.okText || '确定') + '</button>' +
        '</div>' +
      '</div>';

    return new Promise(function (resolve) {
      var wrap = xydMount(html);
      XYD.resolve = resolve;
      var ok = wrap.querySelector('[data-xyd="ok"]');
      if (ok) ok.focus();

      function finish(v) {
        var r = XYD.resolve;
        xydTeardown();
        if (r) r(v);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        else if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      }
      XYD.keyFn = onKey;
      document.addEventListener('keydown', onKey, true);
      wrap.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('[data-xyd="ok"]')) { finish(true); return; }
        if (t.closest('[data-xyd="cancel"]') || t.classList.contains('xyd__veil')) finish(false);
      });
    });
  }

  /* 进度面板：发布一开始就把确认框原地换成这个，别让用户对着一动不动的按钮猜 */
  function xydRun(title, sub) {
    var html =
      '<div class="xyd__card xyd__card--run">' +
        '<div class="xyd__top">' +
          '<span class="xyd__ico xyd__ico--run">🚀</span>' +
          '<div class="xyd__ttl">' +
            '<h3 id="xydTitle">' + esc(title || '正在发布…') + '</h3>' +
            '<p id="xydSub">' + esc(sub || '') + '</p>' +
          '</div>' +
          '<span class="xyd__pct" id="xydPct">0%</span>' +
        '</div>' +
        '<div class="xyd__bar"><i id="xydBar"></i></div>' +
        '<p class="xyd__stage" id="xydStage">准备中…</p>' +
        '<pre class="xyd__log" id="xydLog"></pre>' +
        '<div class="xyd__acts">' +
          '<button class="xyd__btn" type="button" data-xyd="hide">收起来（后台继续跑）</button>' +
        '</div>' +
      '</div>';
    var wrap = xydMount(html);
    XYD.t0 = Date.now();
    XYD.timer = setInterval(function () {
      var el = document.getElementById('xydSub');
      if (!el || wrap.classList.contains('is-done')) return;
      var s = Math.floor((Date.now() - XYD.t0) / 1000);
      el.textContent = '已用 ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' +
        String(s % 60).padStart(2, '0') + ' · 传镜像慢，一般 3–5 分钟';
    }, 1000);
    wrap.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-xyd="hide"]')) {
        var running = !wrap.classList.contains('is-done');
        xydTeardown();
        if (running) toast('还在跑 —— 进度和日志在这一页下面');
      }
    });
    return wrap;
  }

  function xydProgress(pct, stage) {
    var el = XYD.el;
    if (!el) return;
    var bar = el.querySelector('#xydBar');
    var num = el.querySelector('#xydPct');
    var st = el.querySelector('#xydStage');
    var p = Math.max(0, Math.min(100, Math.round(pct)));
    if (bar) bar.style.width = p + '%';
    if (num) num.textContent = p + '%';
    if (st && stage) st.textContent = stage;
  }

  function xydRunDone(ok, title, sub, log) {
    var el = XYD.el;
    if (!el) return;
    if (XYD.timer) { clearInterval(XYD.timer); XYD.timer = 0; }
    el.classList.add('is-done');
    el.classList.toggle('is-bad', !ok);
    var card = el.querySelector('.xyd__card');
    if (card) card.classList.add(ok ? 'xyd__card--ok' : 'xyd__card--bad');
    xydProgress(ok ? 100 : 100, '');
    var ico = el.querySelector('.xyd__ico');
    if (ico) ico.textContent = ok ? '✅' : '⚠️';
    var h = el.querySelector('#xydTitle');
    var s = el.querySelector('#xydSub');
    if (h) h.textContent = title || (ok ? '上线完成' : '没发出去');
    if (s) s.textContent = sub || '';
    var stage = el.querySelector('#xydStage');
    if (stage) stage.hidden = true;
    var acts = el.querySelector('.xyd__acts');
    if (acts) {
      acts.innerHTML = '<button class="xyd__btn xyd__btn--go" type="button" data-xyd="hide">' +
        (ok ? '好了' : '知道了') + '</button>';
    }
    if (log) {
      var box = el.querySelector('#xydLog');
      if (box) { box.textContent = log; box.scrollTop = box.scrollHeight; }
    }
  }

  /* 日志 → 进度：抓阶段关键词（两侧 [n] 编号会重复，不能按编号算） */
  var PUB_STEPS = [
    [/收下后台内容/, 6, '收下后台内容'],
    [/校验内容并烘产物/, 12, '校验内容'],
    [/构建内容（/, 16, '生成网页数据'],
    [/重烘 App 的数据/, 22, '生成 App 数据'],
    [/提交并推送到 GitHub/, 30, '推送到 GitHub'],
    [/已推送，GitHub Pages/, 38, 'Pages 正在重建'],
    [/同步到国内虚拟主机/, 46, '传国内镜像'],
    [/让 jsDelivr/, 68, '清缓存'],
    [/镜像逐文件实访/, 76, '逐项核对镜像'],
    [/核对三端到底同步了没/, 90, '核对三端'],
    [/全端已上线|上线完成/, 100, '完成']
  ];

  function pubCalc(lines) {
    var pct = 3, stage = '准备中…';
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      for (var j = 0; j < PUB_STEPS.length; j++) {
        if (PUB_STEPS[j][0].test(l)) { pct = PUB_STEPS[j][1]; stage = PUB_STEPS[j][2]; }
      }
      /* 传镜像是一根长尾（常常 200 秒），用 [ 2/3] 这种计数把这一段也画出来 */
      if (pct >= 46 && pct < 68) {
        var m = /\[\s*(\d+)\s*\/\s*(\d+)\s*\]/.exec(l);
        if (m) {
          var done = parseInt(m[1], 10), total = Math.max(1, parseInt(m[2], 10));
          pct = 46 + Math.min(1, done / total) * 20;
          stage = '传国内镜像 ' + done + '/' + total;
        }
      }
    }
    return { pct: pct, stage: stage };
  }

  function xydFeed(lines) {
    if (!XYD.el || !lines || !lines.length) return;
    var r = pubCalc(lines);
    xydProgress(r.pct, r.stage);
    var box = XYD.el.querySelector('#xydLog');
    if (box) {
      var tail = lines.slice(-60).join('\n');
      box.textContent = tail;
      box.scrollTop = box.scrollHeight;
    }
  }

  var PUB_STATE = { id: '', timer: 0, from: 0, dry: false, all: [], diff: [], counts: null };

  function pubLogBox() { return document.getElementById('pubLog'); }

  function pubLog(line, kind) {
    var box = pubLogBox();
    if (!box) return;
    box.hidden = false;
    if (!kind) {
      /* 不带标记的行按行首符号上色，扫一眼就知道哪几行是关键 */
      if (/^\s*(✗|❌)/.test(line)) kind = 'bad';
      else if (/^\s*(✅|✓)/.test(line)) kind = 'good';
    }
    var span = document.createElement('span');
    if (kind) span.className = 'pub-log__' + kind;
    span.textContent = line + '\n';
    box.appendChild(span);
    box.scrollTop = box.scrollHeight;
  }

  function pubBtns(off) {
    var btns = document.querySelectorAll('[data-publish]');
    for (var i = 0; i < btns.length; i++) btns[i].disabled = !!off;
  }

  async function publishNow(dry) {
    if (PUB_STATE.timer) { toast('上一次还在跑，等它滚完再点'); return; }
    var info = Store.draftInfo();
    if (!dry && info.stale && info.stale.length) {
      var what = info.stale.map(function (s) { return s.n + ' ' + s.unit; }).join('、');
      var go = await xydConfirm({
        icon: '⚠️',
        danger: true,
        title: '这份草稿比线上旧',
        sub: '线上后来又多了 ' + what,
        note: '一旦发布，就会用这份草稿里的旧内容<b>盖掉</b>那些新增。' +
              '更稳的做法是先「丢弃草稿，载入线上最新」，再重新改一遍。',
        okText: '我知道，仍然发布',
        cancelText: '先不发了'
      });
      if (!go) return;
    }
    var data = Store.exportSite();
    var links = (data.nav || []).reduce(function (n, c) {
      return n + ((c && c.links) ? c.links.length : 0); }, 0);
    var brief = links + ' 条链接 / ' + (data.feed || []).length + ' 条分享 / ' +
                (data.posts || []).length + ' 篇文章';
    var stats = [
      { n: links, unit: '条链接' },
      { n: (data.feed || []).length, unit: '条分享' },
      { n: (data.posts || []).length, unit: '篇文章' }
    ];
    /* 和线上一版逐块比一次 —— 确认框里「本次改动」那几行就是它的结果 */
    var diff = [];
    try { diff = pubDiff(data); } catch (e) { diff = []; }
    /* 存一份给 finishPublish —— 发布成功后要把它写进「最近发布」，
       那时 data 已经不在这条调用栈上了。 */
    PUB_STATE.diff = diff;
    PUB_STATE.counts = { links: links, feed: (data.feed || []).length, posts: (data.posts || []).length };
    /* 「站点设置」那几块（站名 / 关于页 / 首页大图与卡片 / 外观）整份存在这台浏览器里，
       线上改过之后不会自己同步。发布时要是连它们也一起变了，多半不是你要改的，
       而是本机那份旧副本在盖线上 —— 单独提一句，并指路那颗「⟲ 用线上设置覆盖本机」。 */
    var SITE_TAGS = ['站名标语', '首页文案', '首页大图', '首页卡片', '关于页',
                     '外观配色', '阅读设置', '自定义链接', '统计与日期'];
    var siteTouched = diff.filter(function (r) { return SITE_TAGS.indexOf(r.tag) > -1; })
                          .map(function (r) { return r.tag; });
    var siteTip = siteTouched.length
      ? '这次连 <b>' + esc(siteTouched.join('、')) + '</b> 也一起变了 —— 不是你刚改的话，' +
        '先点「再看看」，回顶部按<b>⟲ 用线上设置覆盖本机</b>，别把线上那份盖回旧的'
      : '';
    var go2 = await xydConfirm(dry ? {
      icon: '🧪',
      title: '先试跑一遍？',
      sub: '只校验，不碰远端',
      stats: stats,
      diff: diff,
      note: '它会校验内容、烘好产物，然后<b>把仓库里的文件原样还原</b> —— 不提交、不推送、不传镜像。',
      okText: '开始试跑',
      cancelText: '不用了'
    } : {
      icon: '🚀',
      title: '把这一版发到线上？',
      sub: '只在这台电脑上能发',
      stats: stats,
      diff: diff,
      note: '它会连着推 GitHub 和国内镜像，网页和 App 一起更新。',
      tips: [
        (siteTip ? siteTip : '传镜像慢，一般 <b>3–5 分钟</b>，中途别关预览窗口'),
        (siteTip ? '传镜像慢，一般 <b>3–5 分钟</b>，中途别关预览窗口'
                 : '内容写错会当场停手并还原上一版，<b>线上一个字都不会动</b>'),
        (siteTip ? '内容写错会当场停手并还原上一版，<b>线上一个字都不会动</b>' : '')
      ].filter(Boolean),
      okText: '确定发布',
      cancelText: '再看看'
    });
    if (!go2) return;

    var box = pubLogBox();
    if (box) { box.textContent = ''; box.hidden = false; }
    pubBtns(true);
    PUB_STATE.all = [];
    pubLog('· 正在交给本机发布服务…');
    xydRun(dry ? '正在试跑…' : '正在发布…', '刚起步，先等它接上本机服务');
    fetch('/__publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ site: data, msg: '后台一键发布：' + brief, dry: !!dry })
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; });
    }).then(function (res) {
      if (!res.ok || res.j.error) {
        throw new Error(res.j.error || ('HTTP ' + res.status));
      }
      PUB_STATE.id = res.j.id;
      PUB_STATE.from = 0;
      PUB_STATE.dry = !!dry;
      pollPublish();
    }).catch(function (e) {
      pubBtns(false);
      pubLog('✗ ' + ((e && e.message) || '连不上本机发布服务'), 'bad');
      pubLog('  这一页得开在「本地预览」给的 127.0.0.1 地址上，而且那个窗口要开着。', 'bad');
      xydRunDone(false, '连不上本机服务',
        '这一页得开在本地预览给的 127.0.0.1 地址上，而且那个终端窗口要一直开着。');
    });
  }

  function pollPublish() {
    fetch('/__publish?id=' + encodeURIComponent(PUB_STATE.id) + '&from=' + PUB_STATE.from,
          { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.error) throw new Error(j.error);
        (j.lines || []).forEach(function (l) { pubLog(l); });
        PUB_STATE.all = (PUB_STATE.all || []).concat(j.lines || []);
        xydFeed(PUB_STATE.all);
        PUB_STATE.from = j.from;
        if (j.state === 'running') {
          PUB_STATE.timer = setTimeout(pollPublish, 700);
          return;
        }
        finishPublish(j);
      })
      .catch(function (e) {
        PUB_STATE.timer = 0;
        pubBtns(false);
        pubLog('✗ 日志拉断了：' + ((e && e.message) || ''), 'bad');
        pubLog('  去预览那个窗口看最后几行 —— 那边也一直在滚。', 'bad');
      });
  }

  function finishPublish(j) {
    PUB_STATE.timer = 0;
    var dry = PUB_STATE.dry;
    PUB_STATE.id = '';
    pubBtns(false);
    var secs = XYD.t0 ? Math.round((Date.now() - XYD.t0) / 1000) : 0;
    var used = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
    if (!j.ok) {
      pubLog('');
      pubLog('✗ 没发出去 —— 原因在上面。' + (dry ? '' : '草稿还在，不用重改。'), 'bad');
      toast('发布没走完，看日志');
      xydRunDone(false, dry ? '试跑没通过' : '没发出去',
        '原因在日志里（带 ✗ 的那行）。' + (dry ? '' : '草稿还在，改完再点一次就行。'),
        (PUB_STATE.all || []).slice(-160).join('\n'));   /* v238：日志框加高了，多带些行，滚一滚能看到整段 */
      return;
    }
    if (dry) {
      pubLog('');
      pubLog('✓ 试跑通过。真要发就点「🚀 确认内容，直接发布到线上」。', 'good');
      toast('试跑通过，远端没动');
      xydRunDone(true, '试跑通过',
        '内容没问题，仓库里的文件已还原成原样，远端一个字都没动。',
        (PUB_STATE.all || []).slice(-160).join('\n'));
      return;
    }
    Store.draftClear();
    /* 写一条「最近发布」：时间 / 条数 / 这次改了什么 / 用时 / 还有几处待补。
       只落在这台浏览器里，不碰仓库也不上传。 */
    pubHistAdd({
      t: Date.now(),
      secs: secs,
      counts: PUB_STATE.counts || null,
      diff: (PUB_STATE.diff || []).map(function (d) {
        return { tag: d.tag, head: d.head, more: d.more || '' };
      }),
      warn: j.warn || 0
    });
    pubLog('');
    pubLog('✅ 上线完成' + (j.warn ? '（' + j.warn + ' 处待补，见上面 ✗ 那几行）' : '，核对全过。'),
           'good');
    pubLog('   网页 ⌘⇧R 强刷一次；App 切到后台再回来。这一页按 ⌘R 重载就是线上那一版。', 'good');
    /* 不重绘面板：一重绘日志框就空了。只把那条「草稿没发布」的提醒换掉。 */
    var bar = document.querySelector('.admin-head__draft') || document.querySelector('.pub-draft');
    if (bar) {
      bar.innerHTML = '<b>✅ 这一版已经发到线上了。</b>按 ⌘R 重载这一页，看到的就是线上内容。';
    }
    toast(j.warn ? '已上线，' + j.warn + ' 处待补' : '已上线，核对全过');
    xydRunDone(true, '上线完成',
      '用时 ' + used + ' · ' + (j.warn ? j.warn + ' 处待补（见日志 ✗ 那几行）' : '逐项核对全过') +
      ' · 网页 ⌘⇧R、App 切后台再回来',
      (PUB_STATE.all || []).slice(-160).join('\n'));
  }

  /* 面板会反复重绘，委托只挂一次 */
  function bindExportDelegates() {
    if (bindExportDelegates.done) return;
    bindExportDelegates.done = true;
    document.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      var t = e.target.closest('[data-export-site]');
      if (t) {
        e.preventDefault();
        exportSiteFile();
        return;
      }
      /* 草稿条上的「🚀 去发布」：直接跳到「发布上线」面板，省得自己找 */
      var gp = e.target.closest('[data-goto-pub]');
      if (gp) {
        e.preventDefault();
        var pubTab = document.querySelector('.admin-tab[data-tab="backup"]');
        if (pubTab) pubTab.click();
        return;
      }
      var d = e.target.closest('[data-drop-draft]');
      if (d) {
        e.preventDefault();
        xydConfirm({
          icon: '🧹',
          danger: true,
          title: '丢掉这份草稿？',
          sub: '后台里还没发布的改动会全部消失',
          note: '内容会回到线上最新那一版。这一步不可撤销 —— 但线上从来没被这份草稿碰过，' +
                '丢掉的只是还没发出去的本机改动。',
          okText: '丢弃草稿',
          cancelText: '留着'
        }).then(function (ok) {
          if (!ok) return;
          Store.draftClear();
          toast('草稿已清空，现在是线上最新内容。');
          if (app().rerender) app().rerender();
        });
        return;
      }
      var p = e.target.closest('[data-publish]');
      if (p) {
        e.preventDefault();
        publishNow(p.getAttribute('data-publish') === 'dry');
        return;
      }
      /* 差异明细里的小预览图：点一下放大到 150px，二维码才扫得出来 / 看得清 */
      var th = e.target.closest('.admin-drift__thumb');
      if (th) {
        e.preventDefault();
        th.classList.toggle('is-big');
        return;
      }
      var s = e.target.closest('[data-sync-cfg]');
      if (s) {
        e.preventDefault();
        xydConfirm({
          icon: '⟲',
          title: '用线上的设置覆盖本机？',
          sub: '站名、关于页、首页大图与卡片都以线上为准',
          note: '这台浏览器存着一份自己的站点设置。它和线上不一样时，<b>发布会用本机的把线上盖回去</b> ——' +
                '2026-11-28 就这样把关于页改回了旧文案。<br>' +
                '点确认之后，本机这份立刻变成线上那一份；导航和分享的草稿<b>不动</b>。',
          okText: '按线上的来',
          cancelText: '先不动'
        }).then(function (ok) {
          if (!ok) return;
          if (Store.importJSON(JSON.stringify(window.XY_CONFIG || {}))) {
            toast('已按线上设置覆盖本机 ✦ 两边现在一致了');
            if (app().rerender) app().rerender();
          } else {
            toast('没读线上那份设置，换个网络再试');
          }
        });
        return;
      }
      var hc = e.target.closest('[data-hist-clear]');
      if (hc) {
        e.preventDefault();
        xydConfirm({
          icon: '🕘',
          title: '清空这份发布记录？',
          sub: '只是这台浏览器里的备忘',
          note: '它不参与发布，清掉也不会影响线上任何东西。' +
                '只是「我上次发了什么」就没得翻了 —— 提交信息里那句「后台一键发布：…」还在。',
          okText: '清掉',
          cancelText: '留着'
        }).then(function (ok) {
          if (!ok) return;
          try { localStorage.removeItem(HIST_PUB); } catch (err) {}
          toast('发布记录清空了');
          if (app().rerender) app().rerender();
        });
        return;
      }
    });
  }

  /* 本机仓库位置：「复制同步命令」按钮用。换电脑、换目录就改这一行。 */
  var LOCAL_REPO = '/Volumes/1T宝盘/workbuddy/星屿';

  /* ---------------- 发布历史 ----------------
     只记在这台电脑的浏览器里（localStorage），不写进仓库、不碰产物、不上传。
     它回答的是「我这几天发过什么、每次多了什么」，不是审计日志 ——
     换台电脑或者清了缓存就没了，这本来就是它该有的样子。 */
  var HIST_PUB = 'xingyu.pubhist.v1';
  var HIST_PUB_MAX = 30;

  function pubHistGet() {
    try {
      var a = JSON.parse(localStorage.getItem(HIST_PUB) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function pubHistAdd(rec) {
    try {
      var a = pubHistGet();
      a.unshift(rec);
      localStorage.setItem(HIST_PUB, JSON.stringify(a.slice(0, HIST_PUB_MAX)));
    } catch (e) {}
  }

  function pubHistWhen(t) {
    var d = new Date(t);
    if (isNaN(d.getTime())) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '月' + p(d.getDate()) + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function pubHistHtml() {
    var a = pubHistGet();
    if (!a.length) return '';
    var rows = a.slice(0, 8).map(function (r) {
      var c = r.counts || {};
      var bits = (r.diff || []).map(function (d) {
        return d.tag + ' ' + (d.head || '') + (d.more ? '（' + d.more + '）' : '');
      });
      var mins = r.secs ? Math.max(1, Math.round(r.secs / 60)) : 0;
      return '<li class="pub-hist__row">' +
          '<div class="pub-hist__top">' +
            '<b>' + esc(pubHistWhen(r.t)) + '</b>' +
            '<span class="pub-hist__meta">' + (c.links || 0) + ' 链接 · ' + (c.feed || 0) + ' 分享 · ' +
              (c.posts || 0) + ' 文章' + (mins ? ' · 约 ' + mins + ' 分钟' : '') + '</span>' +
          '</div>' +
          (bits.length
            ? '<p class="pub-hist__what">' + esc(bits.join('；')) + '</p>'
            : '<p class="pub-hist__what pub-hist__what--same">内容没变，这次只把文件重传了一遍</p>') +
          (r.warn ? '<p class="pub-hist__warn">上线时还有 ' + r.warn + ' 处待补</p>' : '') +
        '</li>';
    }).join('');
    return '<details class="admin-adv pub-hist" id="pubHist">' +
        '<summary>🕘 最近发布 · 这台电脑记了 ' + a.length + ' 次</summary>' +
        '<div class="admin-adv__body">' +
          '<ul class="pub-hist__list">' + rows + '</ul>' +
          (a.length > 8 ? '<p class="admin-tip">只列最近 8 次，一共存 ' + HIST_PUB_MAX + ' 次。</p>' : '') +
          '<div class="admin-actions">' +
            '<button class="btn btn--ghost" type="button" data-hist-clear>清空这份记录</button>' +
          '</div>' +
          '<p class="admin-tip">记的是这台浏览器里点过的发布，换台电脑或者清了缓存就没了。' +
            '它不参与发布，也不会上传 —— 想留正式记录的话，提交信息里那句「后台一键发布：…」就是。</p>' +
        '</div>' +
      '</details>';
  }

  function staticCard() {
    /* v169：回到「后台改 → 导出 site.json → 同步」，
       但全站内容（导航 / 分享 / 文章 / 外观）**只有这一个文件**。
       后台改的东西先落本机草稿（前台不读），点导出才攒成这份文件。 */
    var rows = [
      ['🗂 导航', '分类与站点', '左边第一个面板'],
      ['📰 分享', '一条一条的分享', '按日期发，前台「分享」页按时间线排'],
      ['✍️ 文章', 'Markdown 正文', '一篇文章一个条目'],
      ['🏠 首页内容 / 🎨 主题 / 🌌 站点信息', '标语、今日精选、配色、站名', '外观这几页，改完一并进同一个文件']
    ];
    var fileTable =
      '<table class="pub-guide__faq"><thead><tr><th>在哪改</th><th>管什么</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) +
          (r[2] ? '<br><span class="admin-tip">' + esc(r[2]) + '</span>' : '') + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    var draft = Store.draftInfo();
    /* 预览域不重复：顶部那条黄条已经写了「草稿里有改动」，这里再写一遍就是啰嗦 */
    var draftBar = (draft.any && !(draft.stale && draft.stale.length) && !Store.previewOrigin())
      ? '<p class="admin-tip pub-draft"><b>草稿里还有没发布的改动：' + esc(draft.text) + '</b>' +
        ' —— ' + (Store.previewOrigin()
            ? '点下面的「🚀 确认内容，直接发布到线上」，就推到全端了。'
            : '点「⬇ 导出 site.json」，再把它拖到桌面「壹号栈 · 拖文件上传」。') +
        '</p>'
      : '';

    /* 一键发布：只在本机预览域给按钮；线上域名老实说「这儿推不了」 */
    var liveCard = Store.previewOrigin()
      ? '<div class="pub-live" id="pubLive">' +
          '<b>🚀 这台电脑上，改完点一下就能上线</b>' +
          '<p class="admin-tip">不用导出、不用拖图标。点下面那个按钮，它替你' +
            '<b>校验 → 烘产物 → 推 GitHub → 传国内镜像 → 逐项核对</b>，' +
            '日志就在按钮底下滚。传镜像慢，一般 3–5 分钟，这期间别关预览窗口。</p>' +
          '<p class="admin-tip">内容写错了也不会发出去 —— 校验不过会当场停下并还原上一版，线上一个字都不会动。</p>' +
          '<div class="admin-actions">' +
            '<button class="btn btn--primary" type="button" data-publish="now">🚀 确认内容，直接发布到线上</button>' +
            '<button class="btn btn--ghost" type="button" data-publish="dry">🧪 先试跑（不推远端）</button>' +
          '</div>' +
          '<pre class="pub-log" id="pubLog" hidden></pre>' +
        '</div>'
      : '<div class="pub-live pub-live--off">' +
          '<b>🚀 一键发布（在这台电脑上可用）</b>' +
          '<p class="admin-tip">你现在开的是线上地址，它没有本机的发布通道，所以这里不推。' +
            '想「点一下就上线」：双击桌面「壹号栈 · 本地预览」，用它给的 <code>127.0.0.1</code> ' +
            '地址重开这一页后台。<br>不在这台电脑上？就用下面的老办法：' +
            '导出 site.json → 拖到桌面「壹号栈 · 拖文件上传」。</p>' +
        '</div>';

    var guide =
      '<details class="admin-adv" id="pubGuide">' +
        '<summary>🧭 完整流程 · 一页纸（第一次照着走）</summary>' +
        '<div class="admin-adv__body">' +
          '<p class="admin-tip"><b>只有一句话要记：在后台改 → 发布。</b>' +
              '本机预览里点一下按钮就发；不在这台电脑上，就导出 site.json 再同步。' +
              '<a href="assets/guide/publish-flow.html" target="_blank" rel="noopener">打开打印版一页纸 →</a></p>' +
          '<ol class="pub-guide__steps">' +
            '<li><b>在左边改</b><span>导航、分享、文章、首页文案、主题 —— 都在这个后台里。' +
              '改完是本机<b>草稿</b>，前台和线上都还没变。</span></li>' +
            '<li><b>想先看看：双击桌面「壹号栈 · 本地预览」</b><span>用它给的 <code>127.0.0.1</code> 地址' +
              '重开这一页后台 —— 这个地址下前台直接读草稿，改完切过去就是最新的，' +
              '<b>不用导出、不用烘</b>。看完不满意接着改。</span></li>' +
            '<li><b>满意了，回到「发布上线」点「🚀 确认内容，直接发布到线上」</b><span>' +
              '只在本地预览那个地址上有这个按钮。它替你走完：校验 → 烘 → 提交推送 → 传国内镜像 → 逐项核对，' +
              '日志就在按钮下面滚。<b>内容写错会当场停手并还原，线上一个字都不动。</b></span></li>' +
            '<li><b>不在那台电脑上？老办法还能用</b><span>点「⬇ 导出 site.json」，把这份文件拖到桌面' +
              '「壹号栈 · 拖文件上传」，效果一样。手机 / 别人的电脑上，就改 GitHub 上的 ' +
              '<code>content/site.json</code>，Action 会自动烘好发布。</span></li>' +
            '<li><b>看最后一句</b><span>出现「✅ 上线完成」就好了。网页 ⌘⇧R 强刷一次、App 切后台再回来就能看到。' +
              '草稿会在发布成功后自动清掉。</span></li>' +
          '</ol>' +
          '<table class="pub-guide__faq">' +
            '<thead><tr><th>碰到的样子</th><th>意思 / 怎么办</th></tr></thead><tbody>' +
            '<tr><td><b>✗ content/site.json 里有 N 处写得不对</b></td><td>同步的第一步就会指出第几行第几列（少见，多半是手改过那个文件）。改完重跑。<b>这次一个字都没发出去，线上没事。</b></td></tr>' +
            '<tr><td><b>✗ 推送还是失败</b></td><td>网络没通，开代理再跑一次。这一步失败时镜像会整段跳过，必须补跑一次，否则手机上还是旧内容。</td></tr>' +
            '<tr><td>App 还是旧内容</td><td>设置里镜像地址要写 <code>http://yihaozhan.bond/</code>（<b>带 http://</b>），然后切后台再回来。</td></tr>' +
            '<tr><td>只想让网页变、不动镜像</td><td>终端跑 <code>python3 tools/sync.py --no-ftp</code>。</td></tr>' +
            '<tr><td>手机 / 别的电脑上发一条分享</td><td>GitHub 网页打开 <code>content/site.json</code> 改 <code>feed</code> 里那几条，保存后 Action 会自动烘好并发布（几分钟）。</td></tr>' +
            '<tr><td>本机看着还是旧的</td><td>先看是不是<b>只覆盖了 content/site.json 却没烘</b> —— 覆盖源文件不等于上线，站点读的是烘出来的那份。拖到桌面「本地预览」看一眼最省事。</td></tr>' +
            '</tbody></table>' +
        '</div>' +
      '</details>';

    return '<div class="admin-card" id="pubCard">' +
        '<div class="admin-card__head">' +
          '<div><h2>发布上线</h2>' +
            '<p>全站内容只有一个文件：<code>content/site.json</code>。' +
            '<b>本机预览里点一下按钮就推全端</b>；不在那台电脑上，就导出这一个文件再同步。</p></div>' +
        '</div>' +

        draftBar +
        liveCard +
        pubHistHtml() +

        '<div class="pub-flow">' +
          '<div class="pub-step">' +
            '<span class="pub-step__n">1</span>' +
            '<div class="pub-step__body">' +
              '<b>改完，全站内容都在这个后台里</b>' +
              fileTable +
              '<p class="admin-tip" style="margin-top:12px">' +
                '导出的 <code>site.json</code> 就是仓库里 <code>content/site.json</code> 那一份。' +
                '不用管别的文件 —— 网页读的、App 读的、RSS 全是脚本现烘的。</p>' +
              '<div class="admin-actions">' +
                '<button class="btn btn--primary" type="button" id="snSiteJson">⬇ 导出 site.json（全站内容）</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="pub-step">' +
            '<span class="pub-step__n">2</span>' +
            '<div class="pub-step__body">' +
              '<b>老办法（不在那台电脑上，或者就想手动一把）</b>' +
              '<p class="admin-tip">把导出的 <code>site.json</code> 拖到桌面「壹号栈 · 拖文件上传」：' +
                '它会自己走完 拷进 <code>content/</code> → 构建 → 推送 → 传镜像 → 核对。' +
                '不想拖也行：覆盖进 <code>content/site.json</code>，再双击「壹号栈 · 一键同步」。</p>' +
              '<div class="admin-actions">' +
                '<button class="btn btn--ghost" type="button" id="snCopyCmd">📋 复制同步命令</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<p class="admin-tip pub-note">网页 / App / 国内镜像是一起更新的 —— 同步这一下就全齐了。</p>' +

        guide +

        '<details class="admin-adv">' +
          '<summary>其它按钮与选项（平常不用打开）</summary>' +
          '<div class="admin-adv__body">' +
            '<div class="admin-actions">' +
              '<button class="btn btn--ghost" type="button" id="snLive">🔍 核对线上</button>' +
              '<button class="btn btn--ghost" type="button" id="snFeed">⬇ 下载 feed.xml</button>' +
              '<button class="btn btn--ghost" type="button" id="snDropLegacy">🧹 清掉本机旧副本</button>' +
            '</div>' +
            '<p class="admin-tip" id="snLiveOut" hidden></p>' +
            '<p class="admin-tip">「核对线上」= 比一下线上那份 app.json 的 build 号和本地一不一样。' +
              '<br>「清掉本机旧副本」= v167 之前那批存在浏览器里的内容（<code>xingyu.data.v1</code> 那几个），' +
              '现在不读了，清掉只回收空间。清完刷新一次。</p>' +
          '</div>' +
        '</details>' +
      '</div>';
  }

  /* ======================= 查重（v206） =======================
     导航和分享都是手工攒的，重复是必然的：同一个站点从两份书签里各导一次、
     同一条分享隔几天又发一遍。这里只做「找出来 → 你点头 → 删」，从不自动删 ——
     「同名不同链接」「同一链接不同日期」都可能是有意的，那两种默认不参与清理。 */

  /* 「算不算同一个网址」：忽略协议、www、尾斜杠、index.html、锚点、跟踪参数。
     这几样不同但指向同一页的情况太常见了（从不同地方复制来的链接就长这样）。 */
  var TRACK_EXACT = ['from', 'ref', 'share', 'spm', 'fbclid', 'gclid', 'scm', '_ga', '_hsenc'];
  var TRACK_PREFIX = ['utm_', 'mc_', 'pk_', 'hmsr', 'hmpl'];
  function urlKey(u) {
    var s = String(u || '').trim().toLowerCase();
    if (!s) return '';
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^www\./, '');
    var hashAt = s.indexOf('#');
    if (hashAt > -1) s = s.slice(0, hashAt);
    var q = s.indexOf('?');
    var query = q > -1 ? s.slice(q + 1) : '';
    s = q > -1 ? s.slice(0, q) : s;
    s = s.replace(/\/index\.(html?|php|aspx)$/, '').replace(/\/+$/, '');
    var keep = [];
    query.split('&').forEach(function (kv) {
      if (!kv) return;
      var name = kv.split('=')[0];
      for (var i = 0; i < TRACK_EXACT.length; i++) if (name === TRACK_EXACT[i]) return;
      for (var j = 0; j < TRACK_PREFIX.length; j++) if (name.indexOf(TRACK_PREFIX[j]) === 0) return;
      keep.push(kv);
    });
    keep.sort();
    return s + (keep.length ? '?' + keep.join('&') : '');
  }

  function dupeNavItems() {
    var out = [];
    cats().forEach(function (c, ci) {
      (c.links || []).forEach(function (l, li) {
        out.push({ k: 'n:' + ci + ':' + li, kind: 'nav', ci: ci, li: li,
                   name: l.n || '', url: l.u || '', extra: c.name || '' });
      });
    });
    return out;
  }
  function dupeFeedItems() {
    var out = [];
    Store.feedAll().forEach(function (f, idx) {
      out.push({ k: 'f:' + idx, kind: 'feed', idx: idx,
                 name: f.title || '', url: f.url || '', extra: f.date || '' });
    });
    return out;
  }
  /* 按某个键分组，只留「一组里两个以上」的 */
  function dupeGroups(items, keyFn) {
    var map = {}, order = [];
    items.forEach(function (it) {
      var k = keyFn(it);
      if (!k) return;
      if (!map[k]) { map[k] = []; order.push(k); }
      map[k].push(it);
    });
    var out = [];
    order.forEach(function (k) { if (map[k].length > 1) out.push(map[k]); });
    return out;
  }

  function scanDupes() {
    var nav = dupeNavItems(), feed = dupeFeedItems();
    var groups = [];
    function add(kind, why, hint, certain, items) {
      groups.push({
        id: kind + '|' + why + '|' + items.map(function (i) { return i.k; }).join(','),
        kind: kind, why: why, hint: hint, certain: certain, items: items
      });
    }
    dupeGroups(nav, function (it) { return urlKey(it.url); }).forEach(function (g) {
      add('nav', '同链接', '网址去掉协议 / www / 尾斜杠 / 跟踪参数后一样', true, g);
    });
    dupeGroups(nav, function (it) { return norm(it.name).length > 1 ? norm(it.name) : ''; })
      .forEach(function (g) {
        /* 名字一样、网址不一样：可能是同一个站的两个入口，也可能是撞名的两个站。
           不默认清理。 */
        var urls = {};
        g.forEach(function (it) { urls[urlKey(it.url)] = 1; });
        if (Object.keys(urls).length > 1) {
          add('nav', '同名不同链接', '名字一样、网址不一样，要不要合并你看着定', false, g);
        }
      });
    dupeGroups(feed, function (it) { return urlKey(it.url); }).forEach(function (g) {
      add('feed', '同链接', '同一篇内容转发了不止一次', false, g);
    });
    dupeGroups(feed, function (it) { return (it.extra || '') + '|' + norm(it.name); })
      .forEach(function (g) {
        add('feed', '同日期同标题', '同一天、同一个标题，基本是重复录入', true, g);
      });

    /* 一条可能同时落进两组（同链接 + 同日期同标题）。前面的组先占位，
       后面的组只留还没被占的条目；不够两条就整组丢掉 —— 别让人在两个地方删同一批。 */
    var seen = {}, kept = [];
    groups.forEach(function (g) {
      var fresh = g.items.filter(function (it) { return !seen[it.k]; });
      if (fresh.length < 2) return;
      var ng = { id: g.kind + '|' + g.why + '|' + fresh.map(function (i) { return i.k; }).join(','),
                 kind: g.kind, why: g.why, hint: g.hint, certain: g.certain, items: fresh };
      kept.push(ng);
      fresh.forEach(function (it) { seen[it.k] = 1; });
    });
    return kept;
  }

  /* 每组的「动不动 / 留哪条」存在内存里，按组 id 记（重绘不丢） */
  var dupeSkip = {};      /* gid → true = 这组先不动 */
  var dupeKeep = {};      /* gid → itemKey = 留这条 */
  function dupeState(g) {
    var skip = dupeSkip[g.id];
    if (skip === undefined) skip = !g.certain;
    return { skip: !!skip, keep: dupeKeep[g.id] || g.items[0].k };
  }
  function dupePending(groups) {
    var out = [];
    groups.forEach(function (g) {
      var st = dupeState(g);
      if (st.skip) return;
      g.items.forEach(function (it) { if (it.k !== st.keep) out.push(it); });
    });
    return out;
  }

  /* ======================= 访问统计（自建：api/hit.php → api/visits/ → api/stats.php） =======================
     v221：访问数据加独立密码 —— 后台口令是公开的，所以这不是同一把。
     密码存本机 localStorage 'xingyu.visit.key'（只在这台浏览器），请求时放 X-Visit-Key 头，
     不进 URL。服务端只认 api/visit-key.php 里的哈希（那个文件不进公开仓库）。
     本地预览（127.0.0.1）没有 PHP，只提示去线上看。 */
  function visitKey() {
    var k = '';
    try { k = localStorage.getItem('xingyu.visit.key') || ''; } catch (e) {}
    return k;
  }
  function saveVisitKey(v) {
    v = String(v || '').trim();
    if (!v) return;
    try { localStorage.setItem('xingyu.visit.key', v); } catch (e) {}
  }
  function visitPanel() {
    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>访问</h2>' +
            '<p>自己数自己的：每进一个页面发一个像素到 <code>api/hit.php</code>，落在主机 ' +
              '<code>api/visits/</code>。不种 cookie、不存 IP（只留加盐指纹前 12 位）+ 同人同页 30 分钟只计一次。' +
              '查看要填<b>访问密码</b>（跟公开的后台口令不是同一把；忘了用 <code>tools/set-visit-key.py</code> 重设）。' +
              '下面从「今天」开始，再往下是近 7 / 30 天的趋势、页面、来源、设备和时段。</p></div>' +
          '<span class="admin-count" id="visitMeta">—</span>' +
        '</div>' +
        '<div class="visit-bar">' +
          '<input type="password" id="visitKey" class="visit-key" placeholder="访问密码（只有你知道）" autocomplete="off" aria-label="访问密码" />' +
          '<button class="btn btn--primary" type="button" id="visitGo">看近 30 天</button>' +
          '<button class="btn btn--ghost" type="button" id="visitGo7">看近 7 天</button>' +
        '</div>' +
        '<div id="visitOut" class="visit-out"><p class="admin-empty">载入中…</p></div>' +
      '</div>';
  }
  /* 访问统计里给人看的名字（v222）：路径 → 中文页名 / 设备档 / 星期 */
  var VISIT_PAGES = {
    '/': '首页', '/home': '首页', '/nav': '导航', '/share': '分享', '/post': '文章列表',
    '/idea': '灵感随记', '/about': '关于', '/later': '稍后读', '/insight': '足迹',
    '/tag': '标签', '/music': '音乐', '/note': '随手记', '/todo': '待办', '/chat': '聊天室',
    '/tools/dice': '摇骰子（工具）', '/tools/smoke': '赛博抽烟（工具）',
    '/tools/dianchipaodan': '电池跑单（工具）', '/tools/yuchanqi': '预产期计算（工具）',
    '/tools/chusheng': '出生日期计算（工具）'
  };
  /* 工具页清单（v223）：/tools/<id> 对应的中文名。顺序无所谓，展示时按人数排 */
  var VISIT_TOOLS = [
    ['dice', '🎲 摇骰子'], ['smoke', '🚬 赛博抽烟'], ['dianchipaodan', '🛵 电池跑单'],
    ['yuchanqi', '🤰 预产期'], ['chusheng', '🎂 出生日期']
  ];
  var VISIT_DEV = { m: '手机', t: '平板', d: '桌面' };
  var VISIT_WD = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  function visitPageName(p) {
    if (!p) return '未知';
    if (VISIT_PAGES[p]) return VISIT_PAGES[p];
    if (p.indexOf('/post/') === 0) return '文章：' + p.slice(6);
    if (p.indexOf('/tag/') === 0) return '标签：' + p.slice(5);
    if (p.indexOf('/tools/') === 0) return '工具：' + p.slice(7);
    return p;
  }
  function visitRefName(r) { return (!r || r === '-') ? '直接打开 / 站内跳转' : r; }
  function visitPct(a, b) { return b > 0 ? Math.round(a / b * 100) + '%' : '0%'; }
  function visitWdName(ds) {
    var p = String(ds || '').split('-');
    if (p.length < 3) return '';
    var x = new Date(+p[0], +p[1] - 1, +p[2]);
    if (isNaN(x.getTime())) return '';
    return VISIT_WD[(x.getDay() + 6) % 7];
  }

  function visitHtml(j) {
    var t = j.totals || { pv: 0, uv: 0, nu: 0, ru: 0, window: 30, files: 0, depth: 0 };
    var days = j.days || [];
    var today = j.today || { d: '', pv: 0, uv: 0, hours: [] };
    var yest = j.yesterday || { pv: 0, uv: 0 };
    var hours = j.hours || [];
    var wd = j.weekday || [];
    var i;

    /* ---------- 区块一：今天（固定看今天，跟你选 7/30 天无关） ---------- */
    var diff = (today.pv || 0) - (yest.pv || 0);
    var diffTxt, diffSub;
    if (!yest.pv && !today.pv) { diffTxt = '0 次'; diffSub = '昨天也没有记录'; }
    else if (!yest.pv) { diffTxt = '▲ +' + (today.pv || 0) + ' 次'; diffSub = '昨天没有记录'; }
    else if (diff === 0) { diffTxt = '持平'; diffSub = '昨天也是 ' + yest.pv + ' 次打开'; }
    else {
      diffTxt = (diff > 0 ? '▲ +' : '▼ ') + diff + ' 次';
      diffSub = '昨天 ' + yest.pv + ' 次 · ' + (diff > 0 ? '多 ' : '少 ') + Math.abs(Math.round(diff / yest.pv * 100)) + '%';
    }
    var depthToday = today.uv > 0 ? (today.pv / today.uv).toFixed(1) : '0';
    var hToday = today.hours || [];
    var maxHT = 1;
    for (i = 0; i < 24; i++) if ((hToday[i] || 0) > maxHT) maxHT = hToday[i];
    var barsToday = '';
    for (i = 0; i < 24; i++) {
      var hv0 = hToday[i] || 0;
      barsToday += '<span class="vbar" title="今天 ' + i + ':00–' + (i + 1) + ':00 · ' + hv0 + ' 次打开">' +
        '<span class="vbar__col"><i class="vbar__u" style="height:' + (hv0 ? Math.max(4, Math.round(hv0 / maxHT * 100)) : 0) + '%"></i></span>' +
        '<em>' + (i % 3 === 0 ? i : '') + '</em></span>';
    }
    var todayBlock = '<div class="vblock">' +
      '<div class="vblock__h"><h3>今天 · ' + esc((today.d || '').slice(5).replace('-', '/')) + ' ' + esc(visitWdName(today.d)) + '</h3>' +
        '<span>数据更新到 ' + esc(j.now || '') + '</span></div>' +
      '<div class="vstats">' +
        '<div class="vstat"><em>今天被打开</em><b>' + (today.pv || 0) + '</b><span>PV · 每打开一页算 1 次</span></div>' +
        '<div class="vstat"><em>今天来过</em><b>' + (today.uv || 0) + '</b><span>UV · 同一人一天只算 1 个</span></div>' +
        '<div class="vstat"><em>跟昨天比</em><b class="vstat__diff">' + diffTxt + '</b><span>' + diffSub + '</span></div>' +
        '<div class="vstat"><em>今天人均</em><b>' + depthToday + '</b><span>页 / 人 · 打开次数 ÷ 访客人数</span></div>' +
      '</div>' +
      '<div class="vcard">' +
        '<div class="vcard__h"><b>今天每个小时的人气</b><span>柱子越高 = 这个钟点被打开得越多；底下数字是钟点（0、3、6… 点）</span></div>' +
        '<div class="vchart vchart--hours">' + barsToday + '</div>' +
      '</div>' +
    '</div>';

    /* ---------- 区块二：所选范围（近 7 / 30 天） ---------- */
    var win = t.window || days.length || 30;
    var avgPv = win > 0 ? ((t.pv || 0) / win).toFixed(1) : '0';
    var avgUv = win > 0 ? ((t.uv || 0) / win).toFixed(1) : '0';
    var strToday = today.d || '';
    var maxPv = 1;
    for (i = 0; i < days.length; i++) if (days[i].pv > maxPv) maxPv = days[i].pv;
    var step = days.length > 10 ? 5 : 1;
    var bars = days.map(function (d, idx) {
      var hp = d.pv ? Math.max(4, Math.round(d.pv / maxPv * 100)) : 0;
      var hu = d.uv ? Math.max(4, Math.round(d.uv / maxPv * 100)) : 0;
      var tip = d.d + ' · ' + d.pv + ' 次打开 · ' + d.uv + ' 人（当天第一次出现 ' + (d.nu || 0) + '，之前来过 ' + (d.ru || 0) + '）';
      return '<span class="vbar" title="' + esc(tip) + '">' +
        '<span class="vbar__col">' +
          '<i class="vbar__p" style="height:' + hp + '%"></i>' +
          '<i class="vbar__u" style="height:' + hu + '%"></i>' +
        '</span>' +
        '<em>' + ((idx % step === 0 || idx === days.length - 1) ? esc(d.d.slice(5).replace('-', '/')) : '') + '</em></span>';
    }).join('');

    function barList(title, note, rows) {
      if (!rows || !rows.length) {
        return '<div class="vlist"><h3>' + esc(title) + '</h3>' +
          (note ? '<p class="vlist__note">' + note + '</p>' : '') +
          '<p class="admin-empty">还没有数据。</p></div>';
      }
      var top = rows[0].v || 1;
      return '<div class="vlist"><h3>' + esc(title) + '</h3>' +
        (note ? '<p class="vlist__note">' + note + '</p>' : '') +
        '<ul>' + rows.map(function (x) {
          var pctBar = Math.max(4, Math.round(x.v / top * 100));
          return '<li title="' + esc(x.tip || (x.name + ' · ' + x.v + ' 次')) + '">' +
            '<span class="vlist__k">' + esc(x.name) + '</span>' +
            '<span class="vlist__t"><i style="width:' + pctBar + '%"></i></span>' +
            '<b>' + x.v + (x.pct ? '<small>' + x.pct + '</small>' : '') + '</b></li>';
        }).join('') + '</ul></div>';
    }

    var totalPv = t.pv || 0;
    var maxPv1 = 1;
    for (i = 0; i < days.length; i++) if (days[i].pv > maxPv1) maxPv1 = days[i].pv;
    var pageRows = (j.pages || []).slice(0, 12).map(function (x) {
      var nm = visitPageName(x.k);
      return { name: nm, v: x.v, pct: visitPct(x.v, totalPv), tip: nm + '（' + x.k + '）· ' + x.v + ' 次 · 占全部浏览 ' + visitPct(x.v, totalPv) };
    });
    var refRows = [];
    if (totalPv > 0) {
      refRows.push({ name: '直接打开 / 站内跳转', v: j.directPv || 0, pct: visitPct(j.directPv || 0, totalPv),
        tip: '自己输网址、书签、或者在本站里点来点去 · ' + (j.directPv || 0) + ' 次' });
    }
    (j.refs || []).forEach(function (x) {
      refRows.push({ name: x.k, v: x.v, pct: visitPct(x.v, totalPv), tip: '从 ' + x.k + ' 点进来的 · ' + x.v + ' 次' });
    });
    var dv = j.dev || { m: 0, t: 0, d: 0 };
    var dvN = (dv.m || 0) + (dv.t || 0) + (dv.d || 0);
    var devRows = ['m', 't', 'd'].map(function (k) {
      var c = dv[k] || 0;
      return { name: VISIT_DEV[k], v: c, pct: visitPct(c, dvN), tip: VISIT_DEV[k] + ' · ' + c + ' 次打开 · ' + visitPct(c, dvN) };
    });

    /* ---------- 工具页：每个工具各有多少人打开（v223） ---------- */
    var toolMap = {};
    (j.tools || []).forEach(function (x) { toolMap[x.k] = x; });
    var toolRows = VISIT_TOOLS.map(function (t) {
      var x = toolMap[t[0]] || { pv: 0, uv: 0 };
      return { k: t[0], name: t[1], pv: x.pv || 0, uv: x.uv || 0 };
    });
    Object.keys(toolMap).forEach(function (k) {
      for (var z = 0; z < VISIT_TOOLS.length; z++) if (VISIT_TOOLS[z][0] === k) return;
      toolRows.push({ k: k, name: '工具：' + k, pv: toolMap[k].pv || 0, uv: toolMap[k].uv || 0 });
    });
    toolRows.sort(function (a, b) { return (b.uv - a.uv) || (b.pv - a.pv); });
    var toolMaxUv = 1, toolAllZero = true, toolUvSum = 0, toolPvSum = 0;
    for (i = 0; i < toolRows.length; i++) {
      if (toolRows[i].uv > toolMaxUv) toolMaxUv = toolRows[i].uv;
      if (toolRows[i].uv || toolRows[i].pv) toolAllZero = false;
      toolUvSum += toolRows[i].uv; toolPvSum += toolRows[i].pv;
    }
    var toolTiles = toolRows.map(function (x) {
      var w = x.uv ? Math.max(4, Math.round(x.uv / toolMaxUv * 100)) : 0;
      return '<div class="vtool' + (x.uv ? '' : ' is-zero') + '" title="' + esc(x.name + ' · ' + x.uv + ' 人打开过 · 共 ' + x.pv + ' 次打开') + '">' +
        '<div class="vtool__h"><b>' + esc(x.name) + '</b><span>打开 ' + x.pv + ' 次</span></div>' +
        '<div class="vtool__n"><b>' + x.uv + '</b><em>人</em><span>打开过</span></div>' +
        '<span class="vtool__bar"><i style="width:' + w + '%"></i></span>' +
      '</div>';
    }).join('');
    var toolsCard = '<div class="vcard">' +
      '<div class="vcard__h"><b>工具页 · 每个工具各有多少人打开</b>' +
        '<span>「人」= 这段时间里打开过它的访客数（同一人只算 1 个）·「打开次数」= 一共打开几次' +
        (toolAllZero ? ' · 工具页从 v223 才开始统计，现在还没有记录' : '') + '</span></div>' +
      '<div class="vtools">' + toolTiles + '</div>' +
      (toolAllZero ? '' : '<div class="vlegend">近 ' + win + ' 天合计：工具页被打开 ' + toolPvSum + ' 次 · 用过工具 ' + toolUvSum + ' 人次</div>') +
    '</div>';

    /* ---------- 来源走势：每天「直接打开 vs 外站」（v223） ---------- */
    var maxDi = 1, hasSrcTrend = false;
    for (i = 0; i < days.length; i++) {
      var dT = (days[i].di || 0) + (days[i].ex || 0);
      if (dT > maxDi) maxDi = dT;
      if (dT > 0) hasSrcTrend = true;
    }
    var srcStep = days.length > 10 ? 5 : 1;
    var srcBars = days.map(function (d, idx) {
      var diV = d.di || 0, exV = d.ex || 0;
      var hDi = diV ? (diV / maxDi * 100) : 0;
      var hEx = exV ? (exV / maxDi * 100) : 0;
      var tip = d.d + ' · 直接打开/站内跳转 ' + diV + ' 次 · 外站来源 ' + exV + ' 次';
      return '<span class="vbar" title="' + esc(tip) + '">' +
        '<span class="vbar__col">' +
          '<i class="vbar__di" style="height:' + hDi.toFixed(1) + '%"></i>' +
          '<i class="vbar__ex" style="height:' + hEx.toFixed(1) + '%;bottom:' + hDi.toFixed(1) + '%"></i>' +
        '</span>' +
        '<em>' + ((idx % srcStep === 0 || idx === days.length - 1) ? esc(d.d.slice(5).replace('-', '/')) : '') + '</em></span>';
    }).join('');
    var diSum = j.directPv || 0;
    var exSum = totalPv - diSum;
    if (exSum < 0) exSum = 0;
    var srcCard = '<div class="vcard">' +
      '<div class="vcard__h"><b>每天从哪儿来 · 直接打开 vs 外站</b>' +
        '<span>浅色 = 自己输网址、书签或在本站里点来点去；深色 = 从别的网站（百度 / 谷歌 / 知乎…）点进来</span></div>' +
      (hasSrcTrend
        ? '<div class="vchart' + (days.length > 10 ? ' vchart--sparse' : '') + '">' + srcBars + '</div>' +
          '<div class="vlegend"><i class="is-p"></i> 直接打开 / 站内跳转 ' + diSum + ' 次（' + visitPct(diSum, totalPv) + '）' +
            '<i class="is-u"></i> 外站来源 ' + exSum + ' 次（' + visitPct(exSum, totalPv) + '）</div>'
        : '<p class="admin-empty">这段时间还没有来源记录。</p>') +
    '</div>';

    var maxH = 1;
    for (i = 0; i < 24; i++) if ((hours[i] || 0) > maxH) maxH = hours[i];
    var hSum = 0;
    for (i = 0; i < 24; i++) hSum += (hours[i] || 0);
    var hBars = '';
    for (i = 0; i < 24; i++) {
      var hv = hours[i] || 0;
      hBars += '<span class="vbar" title="' + i + ':00–' + (i + 1) + ':00 · 近 ' + win + ' 天共 ' + hv + ' 次打开">' +
        '<span class="vbar__col"><i class="vbar__u" style="height:' + (hv ? Math.max(4, Math.round(hv / maxH * 100)) : 0) + '%"></i></span>' +
        '<em>' + (i % 3 === 0 ? i : '') + '</em></span>';
    }
    var maxWd = 1;
    for (i = 0; i < 7; i++) if ((wd[i] || 0) > maxWd) maxWd = wd[i];
    var wSum = 0;
    for (i = 0; i < 7; i++) wSum += (wd[i] || 0);
    var wdBars = '';
    for (i = 0; i < 7; i++) {
      var wv = wd[i] || 0;
      wdBars += '<span class="vbar" title="' + VISIT_WD[i] + ' · 近 ' + win + ' 天共 ' + wv + ' 次打开">' +
        '<span class="vbar__col"><i class="vbar__u" style="height:' + (wv ? Math.max(4, Math.round(wv / maxWd * 100)) : 0) + '%"></i></span>' +
        '<em>' + VISIT_WD[i].slice(1) + '</em></span>';
    }

    var recent = j.recent || [];
    var recentHtml;
    if (!recent.length) {
      recentHtml = '<p class="admin-empty">还没有访问记录。</p>';
    } else {
      recentHtml = '<ul class="vrecent">' + recent.map(function (x) {
        var time = (x.dd && strToday && x.dd !== strToday) ? (x.d + ' ' + x.t) : x.t;
        return '<li>' +
          '<em>' + esc(time) + '</em>' +
          '<b>' + esc(visitPageName(x.p)) + '</b>' +
          '<span class="vtag">' + esc(VISIT_DEV[x.v] || x.v) + '</span>' +
          '<i>' + esc(visitRefName(x.r)) + '</i></li>';
      }).join('') + '</ul>';
    }

    var winBlock = '<div class="vblock">' +
      '<div class="vblock__h"><h3>近 ' + win + ' 天 · 总览</h3>' +
        '<span>有记录 ' + (t.files || 0) + ' 天 · 鼠标停在柱子或条目上能看具体数</span></div>' +
      '<div class="vstats">' +
        '<div class="vstat"><em>总浏览 PV</em><b>' + totalPv + '</b><span>这段时间一共被打开 ' + totalPv + ' 次</span></div>' +
        '<div class="vstat"><em>总访客 UV</em><b>' + (t.uv || 0) + '</b><span>只来过 1 天 ' + (t.nu || 0) + ' 人 · 来过 ≥2 天 ' + (t.ru || 0) + ' 人</span></div>' +
        '<div class="vstat"><em>人均看了几页</em><b>' + (t.depth || 0) + '</b><span>页 / 人 = 总浏览 ÷ 总访客</span></div>' +
        '<div class="vstat"><em>平均每天</em><b>' + avgPv + '</b><span>次浏览 / 天 · 日均访客 ' + avgUv + ' 人</span></div>' +
      '</div>' +
      '<div class="vcard">' +
        '<div class="vcard__h"><b>每天有多少人来看</b><span>浅色高柱 = 打开次数（PV）· 里面深色柱 = 访客人数（UV）· 鼠标停柱子上看当天明细</span></div>' +
        '<div class="vchart' + (days.length > 10 ? ' vchart--sparse' : '') + '">' + bars + '</div>' +
        '<div class="vlegend"><i class="is-p"></i> PV 打开次数 <i class="is-u"></i> UV 访客人数</div>' +
      '</div>' +
      srcCard +
      '<div class="vgrid">' +
        barList('热门页面 · 哪几页看得最多', '', pageRows) +
        barList('从哪儿来的 · 来源', '', refRows) +
        barList('用什么设备 · 按打开次数', '', devRows) +
      '</div>' +
      toolsCard +
      '<div class="vgrid vgrid--2">' +
        '<div class="vlist"><h3>时段分布 · 一天里什么时候人多</h3>' +
          '<p class="vlist__note">近 ' + win + ' 天累计 · 底下数字是钟点（0、3、6… 点）</p>' +
          (hSum ? '<div class="vchart vchart--hours">' + hBars + '</div>' : '<p class="admin-empty">还没有记录。</p>') +
        '</div>' +
        '<div class="vlist"><h3>星期分布 · 一周里哪天人多</h3>' +
          '<p class="vlist__note">近 ' + win + ' 天累计 · 横轴 一 二 三 四 五 六 日</p>' +
          (wSum ? '<div class="vchart vchart--wd">' + wdBars + '</div>' : '<p class="admin-empty">还没有记录。</p>') +
        '</div>' +
      '</div>' +
      '<div class="vcard">' +
        '<div class="vcard__h"><b>最近 20 次打开</b><span>按时间倒序 · 只记 页面 / 设备档 / 来源，不记 IP、不记 cookie</span></div>' +
        recentHtml +
      '</div>' +
    '</div>';

    var foot = '<p class="vfoot"><b>怎么看：</b>PV = 页面被打开了多少次（同一个人反复打开都算）；' +
      'UV = 访客人数（同一个浏览器一天只算 1 个）；「只来过 1 天 / 来过 ≥2 天」按这段时间里出现过几天来分；' +
      '「时段 / 星期」是把这段时间的打开次数按钟点和星期几加起来；' +
      '「工具页」的人数 = 这段时间打开过那个工具的人数（同一人只算 1 个，从 v223 开始记）；' +
      '「每天从哪儿来」里浅色是直接打开 / 站内跳转，深色是从外站（搜索引擎、社交平台等）点进来的。</p>';

    return todayBlock + winBlock + foot;
  }
  function loadVisit(body, days) {
    var out = body.querySelector('#visitOut');
    var meta = body.querySelector('#visitMeta');
    if (!out) return;
    var k = visitKey();
    if (!k) {
      out.innerHTML = '<p class="admin-empty">🔒 先在上面填「访问密码」再点查看（后台口令 <code>xingyu</code> 不管用，这是单独一把）。</p>';
      if (meta) meta.textContent = '未解锁';
      return;
    }
    out.innerHTML = '<p class="admin-empty">载入中…</p>';
    var x = new XMLHttpRequest();
    x.open('GET', '/api/stats.php?days=' + days + '&t=' + Date.now(), true);
    x.setRequestHeader('X-Visit-Key', k);
    x.timeout = 15000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      if (x.status === 200) {
        try {
          var j = JSON.parse(x.responseText);
          out.innerHTML = visitHtml(j);
          if (meta) meta.textContent = '已解锁 ✓ · 近 ' + days + ' 天 · 更新 ' + ((j.now || '').slice(11) || '—');
          return;
        } catch (e) {}
      }
      if (x.status === 403) {
        out.innerHTML = '<p class="admin-empty">🔒 访问密码不对 —— 这不是后台口令。密码在服务器 <code>api/visit-key.php</code> 里（哈希），忘了就跑 <code>python3 tools/set-visit-key.py</code> 重设并补传。</p>';
        if (meta) meta.textContent = '密码 ✗';
        return;
      }
      if (x.status === 503) {
        out.innerHTML = '<p class="admin-empty">服务器还没放访问密码文件 <code>api/visit-key.php</code>（或它被主机弄丢了）—— 本机跑 <code>python3 tools/retry-put.py api/visit-key.php</code> 补传。</p>';
        if (meta) meta.textContent = '未配置';
        return;
      }
      out.innerHTML = '<p class="admin-empty">没拿到数据（HTTP ' + (x.status || '超时') + '）。' +
        (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '本地预览没有 PHP —— 到线上 http://yihaozhan.bond/#/admin → 访问 看。' : '') + '</p>';
      if (meta) meta.textContent = '—';
    };
    x.send();
  }
  function bindVisit(root, body) {
    if (tab !== 'visit') return;
    var box = body.querySelector('#visitOut');
    if (!box || box.__bound) return;
    box.__bound = true;
    var inp = body.querySelector('#visitKey');
    if (inp) {
      inp.value = visitKey();
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); saveVisitKey(inp.value); loadVisit(body, 30); }
      });
    }
    var b30 = body.querySelector('#visitGo');
    var b7 = body.querySelector('#visitGo7');
    if (b30) b30.addEventListener('click', function () { saveVisitKey(inp && inp.value); loadVisit(body, 30); });
    if (b7) b7.addEventListener('click', function () { saveVisitKey(inp && inp.value); loadVisit(body, 7); });
    loadVisit(body, 30);
  }

  function dupePanel() {
    var groups = scanDupes();
    var navN = 0;
    cats().forEach(function (c) { navN += (c.links || []).length; });
    var feedN = Store.feedAll().length;
    var pend = dupePending(groups);
    var sure = groups.filter(function (g) { return g.certain; }).length;

    var body = groups.length ? groups.map(function (g, gi) {
      var st = dupeState(g);
      var rows = g.items.map(function (it) {
        var keep = it.k === st.keep;
        var cls = 'dupe-row' + (keep ? ' is-keep' : '') + (!st.skip && !keep ? ' is-drop' : '');
        return '<li class="' + cls + '">' +
            '<label class="dupe-row__pick" title="点这里：这一组只留它，另外几条都删掉">' +
              '<input type="radio" name="dupeKeep' + gi + '" value="' + esc(it.k) + '"' +
                ' data-dupe-keep="' + gi + '"' + (keep ? ' checked' : '') + ' />' +
              '<span>' + (keep ? '留这条' : '') + '</span></label>' +
            '<span class="dupe-row__txt">' + esc(it.name || '（没有名字）') + '</span>' +
            '<span class="dupe-row__meta">' + esc(it.extra || '') +
              (it.url ? ' · <code>' + esc(it.url) + '</code>' : ' · 没有链接') + '</span>' +
          '</li>';
      }).join('');
      return '<section class="dupe-group' + (st.skip ? ' is-skip' : '') + '" data-gi="' + gi + '">' +
          '<header class="dupe-group__head">' +
            '<b>' + (g.kind === 'nav' ? '🧭 导航' : '📰 分享') + ' · ' + esc(g.why) + '</b>' +
            '<span class="dupe-group__n">' + g.items.length + ' 条</span>' +
            '<span class="dupe-group__hint">' + esc(g.hint) + '</span>' +
            '<label class="dupe-group__skip"><input type="checkbox" data-dupe-skip="' + gi + '"' +
              (st.skip ? ' checked' : '') + ' /> 这组先不动</label>' +
          '</header>' +
          '<ul class="dupe-rows">' + rows + '</ul>' +
        '</section>';
    }).join('') : '<p class="admin-empty">' +
      (navN || feedN
        ? '没找到重复项 —— 导航 ' + navN + ' 个站点、分享 ' + feedN + ' 条都各是各的。'
        : '数据还没载进来，稍等一下再点「重新扫描」。') + '</p>';

    return '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>查重</h2>' +
            '<p>把<b>导航</b>和<b>分享</b>里重复的条目找出来。判定时忽略协议、<code>www</code>、' +
              '结尾斜杠、<code>index.html</code>、锚点和 <code>utm_</code> 这类跟踪参数 —— ' +
              '从不同地方复制来的同一条链接，差别通常只在这些地方。</p></div>' +
          '<span class="admin-count">' + navN + ' 站点 · ' + feedN + ' 条分享</span>' +
        '</div>' +
        '<div class="admin-toolbar">' +
          '<button class="btn btn--ghost" type="button" id="dupeRescan">🔍 重新扫描</button>' +
          '<button class="btn btn--ghost" type="button" id="dupeAllOn">全部参与清理</button>' +
          '<button class="btn btn--ghost" type="button" id="dupeAllOff">全部先不动</button>' +
          '<button class="btn btn--danger" type="button" id="dupeDel"' + (pend.length ? '' : ' disabled') + '>' +
            '🗑 删掉多出来的 ' + pend.length + ' 条</button>' +
        '</div>' +
        '<p class="admin-tip">找到 <b>' + groups.length + '</b> 组重复，其中 <b>' + sure +
          '</b> 组是「基本肯定重复」（默认勾上）。每组可以选<b>留哪一条</b>，其余的会被清掉；' +
          '点「这组先不动」就整组跳过。<b>删之前会自动记一份版本历史</b>（发布上线页能找回），' +
          '删的是<b>草稿</b> —— 前台要等你发布之后才变。</p>' +
        '<div class="dupe-list">' + body + '</div>' +
        '<p class="admin-tip">同名不同链接、同一链接不同日期这两种<b>默认不动</b>：' +
          '前者可能是同一个站的两个入口，后者可能是你有意隔几天再推一次。确认了再勾。</p>' +
      '</div>';
  }

  function dupeApply(root, groups) {
    var pend = dupePending(groups);
    if (!pend.length) return;
    var delNav = {}, delFeed = {};
    pend.forEach(function (it) {
      if (it.kind === 'nav') delNav[it.ci + ':' + it.li] = 1;
      else delFeed[it.idx] = 1;
    });
    var nNav = Object.keys(delNav).length, nFeed = Object.keys(delFeed).length;
    if (nNav) {
      histPush('data');          /* 删之前先记一笔，误删能找回 */
      var out = [];
      cats().forEach(function (c, ci) {
        var cc = {};
        for (var k in c) cc[k] = c[k];
        cc.links = (c.links || []).filter(function (l, li) { return !delNav[ci + ':' + li]; });
        out.push(cc);
      });
      Store.setData(out);
    }
    if (nFeed) {
      histPush('feed');
      var fl = Store.feedAll().filter(function (f, i) { return !delFeed[i]; });
      if (Store.setFeed(fl) === false) {
        toast('浏览器存不下了（localStorage 满了），先导出备份再删');
        return;
      }
    }
    dupeSkip = {}; dupeKeep = {};
    toast('清掉 ' + pend.length + ' 条重复（导航 ' + nNav + ' / 分享 ' + nFeed + '）· 已进草稿，发布后前台才变');
    refreshBody(root);
  }

  function bindDupes(root, body) {
    var list = body.querySelector('.dupe-list');
    if (!list) return;
    var groups = scanDupes();
    var delBtn = body.querySelector('#dupeDel');
    var armedT = 0;

    function reread() {
      var pend = dupePending(groups);
      if (delBtn) {
        delBtn.disabled = !pend.length;
        delBtn.textContent = '🗑 删掉多出来的 ' + pend.length + ' 条';
      }
      armedT = 0;
      return pend;
    }
    function flash(g) {
      var sec = list.querySelector('.dupe-group[data-gi="' + g + '"]');
      if (!sec) return;
      sec.classList.toggle('is-skip', dupeState(groups[g]).skip);
      Array.prototype.forEach.call(sec.querySelectorAll('.dupe-row'), function (row, ri) {
        var st = dupeState(groups[g]);
        var isKeep = groups[g].items[ri].k === st.keep;
        row.classList.toggle('is-keep', isKeep);
        row.classList.toggle('is-drop', !st.skip && !isKeep);
      });
    }

    list.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var skipIdx = t.getAttribute('data-dupe-skip');
      var keepIdx = t.getAttribute('data-dupe-keep');
      if (skipIdx !== null && skipIdx !== undefined && t.type === 'checkbox') {
        var gi = +skipIdx;
        dupeSkip[groups[gi].id] = !!t.checked;
        flash(gi); reread();
      } else if (keepIdx !== null && keepIdx !== undefined && t.type === 'radio') {
        var gj = +keepIdx;
        dupeKeep[groups[gj].id] = t.value;
        flash(gj); reread();
      }
    });

    var rescan = body.querySelector('#dupeRescan');
    if (rescan) rescan.addEventListener('click', function () {
      dupeSkip = {}; dupeKeep = {};
      toast('已重新扫描');
      refreshBody(root);
    });
    var allOn = body.querySelector('#dupeAllOn');
    if (allOn) allOn.addEventListener('click', function () {
      groups.forEach(function (g) { dupeSkip[g.id] = false; });
      groups.forEach(function (g, i) { flash(i); });
      reread();
    });
    var allOff = body.querySelector('#dupeAllOff');
    if (allOff) allOff.addEventListener('click', function () {
      groups.forEach(function (g) { dupeSkip[g.id] = true; });
      groups.forEach(function (g, i) { flash(i); });
      reread();
    });
    if (delBtn) delBtn.addEventListener('click', function () {
      var pend = dupePending(groups);
      if (!pend.length) return;
      if (!armedT || Date.now() - armedT > 4000) {
        armedT = Date.now();
        delBtn.textContent = '⚠ 再点一次确认删除 ' + pend.length + ' 条';
        setTimeout(function () {
          if (armedT && Date.now() - armedT >= 4000) { armedT = 0; reread(); }
        }, 4200);
        return;
      }
      armedT = 0;
      dupeApply(root, groups);
    });
  }

  /* ======================= 版本历史（误删找回） ======================= */
  /* 每次改动**之前**，把那一版的原始 JSON 记一笔。
     恢复就是把这个字符串塞回原来的 localStorage key —— 不用理解里面的结构。
     json === null 表示「改之前还是默认值」，恢复时把 key 删掉即可。

     容量：localStorage 一般只有 5MB，站点数据一份就 300KB+，
     所以给了总预算，超了从最旧的开始丢，绝不把站点的存储撑爆。 */
  var HIST_KEY = 'xingyu.hist.v1';
  var HIST_MAX = 14;
  var HIST_BUDGET = 1600 * 1024;
  var HIST_PIN_MAX = 5;
  /* v169：内容（导航 / 分享 / 文章）不再各占一个 localStorage key，
     而是存在同一个草稿 'xingyu.draft.v1' 的不同分区里 —— 用 part 标出来，
     读写成整段 JSON 字符串，跟以前一样比较、恢复。 */
  var HIST_KINDS = {
    data:   { part: 'nav',    name: '导航' },
    feed:   { part: 'feed',   name: '分享' },
    posts:  { part: 'posts',  name: '文章' },
    config: { store: 'xingyu.config.v1', name: '站点设置' },
    /* 手动快照：一条装下上面四样，恢复时一起回去 */
    all:    { name: '整站快照' }
  };
  var HIST_LIVE = ['data', 'feed', 'posts', 'config'];

  /* 读某一类「现在是哪一版」（统一成 JSON 字符串，null = 还没改过） */
  function histGet(kind) {
    var meta = HIST_KINDS[kind];
    if (!meta) return null;
    if (meta.part) {
      var d = Store.draft() || {};
      return d[meta.part] == null ? null : JSON.stringify(d[meta.part]);
    }
    var raw = null;
    try { raw = localStorage.getItem(meta.store); } catch (e) {}
    return raw;
  }
  /* 恢复某一类 */
  function histSet(kind, json) {
    var meta = HIST_KINDS[kind];
    if (!meta) return;
    if (meta.part) {
      var part = {};
      part[meta.part] = json == null ? null : JSON.parse(json);
      Store.draftSet(part);
      return;
    }
    try {
      if (json == null) localStorage.removeItem(meta.store);
      else localStorage.setItem(meta.store, json);
    } catch (e) {}
  }


  function histAll() {
    try {
      var v = JSON.parse(localStorage.getItem(HIST_KEY));
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function histWrite(list) {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(list)); return true; }
    catch (e) {
      /* 写不进去（多半满了）：把现有的扔掉再试一次，还不行就放弃，别影响主流程 */
      try { localStorage.removeItem(HIST_KEY); } catch (e2) {}
      return false;
    }
  }
  function histTrim(list) {
    var total = 0;
    list.forEach(function (r) { total += r.bytes || 0; });
    /* 先丢自动记录（从最旧往上），手动快照尽量留着 —— 那是人特意按下的锚点，
       被「刚好改了两个字」挤掉就太冤了 */
    for (var i = list.length - 1; i >= 0; i--) {
      if (list.length <= HIST_MAX && total <= HIST_BUDGET) break;
      if (list[i].pin) continue;
      total -= list[i].bytes || 0;
      list.splice(i, 1);
    }
    /* 还是超：从最旧的手动快照开始丢，但至少留一份 */
    while (list.length > HIST_MAX || total > HIST_BUDGET) {
      var pins = list.filter(function (r) { return r.pin; });
      if (pins.length <= 1) break;
      var pi = list.indexOf(pins[pins.length - 1]);
      total -= list[pi].bytes || 0;
      list.splice(pi, 1);
    }
    /* 兜底：只剩快照还超预算，那就按时间丢，总比把浏览器存储撑爆好 */
    while (list.length && (list.length > HIST_MAX || total > HIST_BUDGET)) {
      var gone = list.pop();
      total -= gone.bytes || 0;
    }
    return list;
  }
  function histPush(kind) {
    var meta = HIST_KINDS[kind];
    if (!meta) return;
    var raw = histGet(kind);
    var now = Date.now();
    var list = histAll();
    var top = list[0];
    if (top && top.kind === kind) {
      if (top.json === raw) return;                  // 内容没变，不记
      if (now - (top.t || 0) < 4000) list.shift();   // 连续敲字合成一条
    }
    list.unshift({ t: now, kind: kind, json: raw, bytes: raw ? raw.length * 2 : 0 });
    histWrite(histTrim(list));
  }
  /* 手动打一个快照：把「现在这一版」整个存下来，起个名字方便以后认。
     跟自动记录的区别有两点 —— ① 它记的是现在，不是改之前；② 自动记录挤不掉它。 */
  function histSnapshot(name) {
    var obj = {}, bytes = 0, canRead = false;
    HIST_LIVE.forEach(function (k) {
      var raw = histGet(k);
      canRead = true;
      obj[k] = raw;
      bytes += raw ? raw.length * 2 : 0;
    });
    if (!canRead) return false;

    var list = histAll();
    list.unshift({
      t: Date.now(), kind: 'all', json: obj, bytes: bytes, pin: true,
      name: String(name == null ? '' : name).trim().slice(0, 24)
    });
    /* 手动快照只留最近几份，更早的自己让位（绝不牵连自动记录之外的东西） */
    var pins = list.filter(function (r) { return r.pin; });
    if (pins.length > HIST_PIN_MAX) {
      for (var i = pins.length - 1; i >= HIST_PIN_MAX; i--) {
        var idx = list.indexOf(pins[i]);
        if (idx > -1) list.splice(idx, 1);
      }
    }
    return histWrite(histTrim(list));
  }

  function histRestore(idx) {
    var rec = histAll()[idx];
    if (!rec) return '';
    if (rec.kind !== 'all' && !HIST_KINDS[rec.kind]) return '';
    var kinds = rec.kind === 'all' ? HIST_LIVE : [rec.kind];

    /* 先把「现在」记一笔：恢复本身也可能手滑，这样还能再退回来 */
    kinds.forEach(function (k) { try { histPush(k); } catch (e) {} });

    try {
      if (rec.kind === 'all') {
        var obj = rec.json || {};
        HIST_LIVE.forEach(function (k) { histSet(k, obj[k] == null ? null : obj[k]); });
      } else {
        histSet(rec.kind, rec.json);
      }
    } catch (e) { return ''; }
    return rec.kind;
  }
  function histTime(ts) {
    var d = new Date(ts || 0);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* 把 Store 的四个写入口包一层：先记旧值，再真正写 */
  (function wrapHistory() {
    if (Store.__histWrapped) return;
    Store.__histWrapped = true;
    ['setData', 'setFeed', 'setPosts', 'save'].forEach(function (k) {
      var kind = { setData: 'data', setFeed: 'feed', setPosts: 'posts', save: 'config' }[k];
      var orig = Store[k];
      if (typeof orig !== 'function') return;
      Store[k] = function () {
        try { histPush(kind); } catch (e) {}
        return orig.apply(Store, arguments);
      };
    });
  })();

  function histCard() {
    var list = histAll();
    var total = 0, pins = 0;
    list.forEach(function (r) { total += r.bytes || 0; if (r.pin) pins++; });
    var rows = list.slice(0, 10).map(function (r, i) {
      var meta = HIST_KINDS[r.kind] || { name: r.kind };
      var what = r.kind === 'all'
        ? '整站快照'
        : meta.name + (r.json == null ? '（改之前是默认）' : '');
      return '<div class="hist-row' + (r.pin ? ' is-pin' : '') + '">' +
        '<span class="hist-row__when">' + esc(histTime(r.t)) + '</span>' +
        '<span class="hist-row__what">' +
          (r.pin ? '<span class="hist-pin">📌</span>' : '') +
          (r.name ? '<b>' + esc(r.name) + '</b> · ' : '') + esc(what) + '</span>' +
        '<span class="hist-row__size">' + (r.bytes ? esc(fmtBytes(r.bytes)) : '—') + '</span>' +
        '<button class="btn btn--ghost" type="button" data-hist="' + i + '">恢复</button>' +
        '<button class="hist-del" type="button" data-hdel="' + i + '" title="只删掉这一份记录" aria-label="删除这份记录">×</button>' +
        '</div>';
    }).join('');

    return '<div class="admin-card__head">' +
        '<div><h2>版本历史</h2>' +
          '<p>每次改动<b>之前</b>自动留一份旧版本。改错了、删多了，回到这里点「恢复」就行。</p></div>' +
        '<span class="admin-count">' + list.length + ' 份 · ' + esc(fmtBytes(total)) + '</span>' +
      '</div>' +

      /* 手动快照：给「改大动作之前」钉一个锚点 */
      '<div class="hist-snap">' +
        '<input type="text" id="histName" maxlength="24" autocomplete="off" spellcheck="false" ' +
          'placeholder="给这一版起个名字（可留空）" />' +
        '<button class="btn btn--ghost" type="button" id="histPin">📌 记下当前这一版</button>' +
      '</div>' +
      '<p class="admin-tip">手动快照会把<b>站点数据 + 分享 + 文章 + 设置</b>一起存下来，' +
        '恢复时一起回去；自动记录挤不掉它（最多留 ' + HIST_PIN_MAX + ' 份，' +
        (pins ? '已用 ' + pins + ' 份' : '还没用过') + '）。</p>' +

      (list.length
        ? '<div class="hist-list">' + rows + '</div>' +
          (list.length > 10
            ? '<p class="admin-tip">只列最近 10 份；总共最多留 ' + HIST_MAX + ' 份（或者 ' +
              esc(fmtBytes(HIST_BUDGET)) + '），再早的会自动丢掉。</p>'
            : '')
        : '<p class="hist-empty">还没有记录。等你在「站点数据 / 分享 / 文章 / 站点设置」里改点什么，' +
          '这里就会出现第一份；想主动钉一个锚点，就在上面起个名字点一下。</p>') +
      (list.length
        ? '<div class="admin-actions" style="margin-top:12px">' +
            '<button class="btn btn--danger" type="button" id="histClear">清空版本历史</button>' +
          '</div>'
        : '');
  }

  function backupPanel() {
    var d = counts();
    var lc = Store.allLinks().length;
    var pc = Store.postsAll().length;
    var fc = Store.feedAll().length;
    var prc = Store.presets().length;
    return staticCard() +
      '<div class="admin-card">' +
        '<h2>备份到文件</h2>' +
        '<p>把 <b>站点数据</b>（' + d.cats + ' 个分类 · ' + d.links + ' 个站点）、' +
        '<b>分享</b>（' + fc + ' 条）、<b>文章</b>（' + pc + ' 篇）和 <b>站点设置</b>' +
        (lc ? '（含 ' + lc + ' 个自定义链接' + (prc ? '、' + prc + ' 套我的配色' : '') + '）'
            : (prc ? '（含 ' + prc + ' 套我的配色）' : '')) + ' 打包成一个文件下载。</p>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--primary" type="button" id="bkDownload">⬇ 下载备份文件</button>' +
        '</div>' +
        '<p class="admin-tip">文件会保存到你的「下载」文件夹，随时可以拿回来恢复。</p>' +
      '</div>' +

      '<div class="admin-card">' +
        '<h2>从文件恢复</h2>' +
        '<p>选择之前下载的备份文件，覆盖当前的站点数据与设置。恢复前会先让你确认。</p>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--ghost" type="button" id="bkChoose">📂 选择备份文件</button>' +
          '<span class="admin-file" id="bkFileName">还没有选择文件</span>' +
        '</div>' +
        '<input type="file" id="bkFile" accept=".json,application/json" hidden />' +
      '</div>' +

      /* 版本历史：改动前自动留底，误删能回退 */
      '<div class="admin-card" id="histCard">' + histCard() + '</div>' +

      '<div class="admin-card">' +
        '<div class="admin-card__head">' +
          '<div><h2>云备份 · GitHub Gist</h2>' +
            '<p>存进你自己 GitHub 账号下的一个<b>私有 Gist</b>，换电脑、换浏览器都能一键拿回来。</p></div>' +
          '<span class="admin-count" id="gistBadge">未连接</span>' +
        '</div>' +
        '<label class="admin-field"><span class="admin-field__label">GitHub Token<em>需要 gist 权限（classic token 勾 gist 即可）</em></span>' +
          '<input type="password" id="gistToken" placeholder="ghp_… 或 github_pat_…" autocomplete="off" spellcheck="false" />' +
        '</label>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--primary" type="button" id="gistUp">⬆ 上传到云端</button>' +
          '<button class="btn btn--ghost" type="button" id="gistDown">⬇ 从云端恢复</button>' +
          '<button class="btn btn--ghost" type="button" id="gistForget">断开</button>' +
        '</div>' +
        '<p class="admin-tip" id="gistStatus">还没连过。第一次点「上传到云端」会自动新建一个私有 Gist；之后再传会更新同一个。</p>' +
        '<p class="admin-tip"><b>关于 Token 安全：</b>Token 只存在你这台浏览器的 localStorage 里，' +
          '只会发往 <code>api.github.com</code>，不会经过任何第三方服务器。公用电脑上用完记得点「断开」。</p>' +
      '</div>' +

      '<div class="admin-card admin-card--danger">' +
        '<h2>恢复默认</h2>' +
        '<p>清掉本机保存的后台改动，回到 <code>data.js</code> / <code>config.js</code> 里的出厂状态。' +
        '按钮都会先弹确认框，且<b>不影响收藏夹</b>。</p>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--danger" type="button" id="bkResetCfg">恢复默认设置</button>' +
          '<button class="btn btn--danger" type="button" id="bkResetData">恢复默认数据</button>' +
          '<button class="btn btn--danger" type="button" id="bkResetFeed">恢复默认分享</button>' +
          '<button class="btn btn--danger" type="button" id="bkResetPosts">恢复默认文章</button>' +
        '</div>' +
      '</div>' +

      '<details class="admin-adv">' +
        '<summary>进阶：不要打包文件，手动写进源码</summary>' +
        '<p>平常不用看这里 —— 上面的「发布上线」已经能一次搞定。' +
        '只有在你想把内容直接写死进源码时才用：下面两个按钮会把内容复制到剪贴板，你粘到对应文件里就行。</p>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--ghost" type="button" id="bkCopyData">复制站点数据</button>' +
          '<button class="btn btn--ghost" type="button" id="bkCopyCfg">复制站点设置</button>' +
        '</div>' +
        '<p class="admin-tip">站点数据 → <code>content/site.json</code> 的 <code>nav</code>；' +
        '站点设置 → 同一个文件的 <code>site</code>。</p>' +
      '</details>';
  }

  /* ---------- 备份数据打包 ---------- */
  /* 灵感随记（#/idea）的正文只存在本机，前台自己管自己的 key；
     备份 / 云同步这边直接读写同一个 key，换设备时不会把它落下。 */
  var IDEA_STORE = 'xingyu.idea.v1';
  function ideasAll() {
    try { var v = JSON.parse(localStorage.getItem(IDEA_STORE)); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function setIdeas(list) {
    try { localStorage.setItem(IDEA_STORE, JSON.stringify(Array.isArray(list) ? list : [])); return true; }
    catch (e) { return false; }
  }

  function backupObject() {
    return {
      app: 'xingyu',
      version: 6,
      exportedAt: new Date().toISOString(),
      config: Store.get(),
      data: Store.dataAll(),
      feed: Store.feedAll(),
      posts: Store.postsAll(),
      ideas: ideasAll(),      /* v123 起：灵感随记也一起带走（老备份里没有这个字段，恢复时跳过） */
      later: laterAll(),      /* v139 起：稍后读 / 失效标记 */
      dead: deadAll()
    };
  }

  /* v139：稍后读 / 失效标记存在前台手里（key 是 xingyu.later.v1 / xingyu.dead.v1），
     后台直接读写 localStorage，不依赖前台有没有加载。 */
  function laterAll() {
    try { var v = JSON.parse(localStorage.getItem('xingyu.later.v1')); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function deadAll() {
    try { var v = JSON.parse(localStorage.getItem('xingyu.dead.v1')); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function restoreLocal(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  /* 描述一份备份的内容，用于确认框；不是备份则返回 null */
  function describeBackup(obj) {
    if (!obj || typeof obj !== 'object') return null;
    if (Array.isArray(obj)) {
      var n = 0;
      obj.forEach(function (c) { n += ((c && c.links) || []).length; });
      return obj.length + ' 个分类 · ' + n + ' 个站点';
    }
    var parts = [];
    if (Array.isArray(obj.data)) {
      var m = 0;
      obj.data.forEach(function (c) { m += ((c && c.links) || []).length; });
      parts.push(obj.data.length + ' 个分类 · ' + m + ' 个站点');
    }
    if (Array.isArray(obj.feed)) parts.push(obj.feed.length + ' 条分享');
    if (Array.isArray(obj.posts)) parts.push(obj.posts.length + ' 篇文章');
    if (Array.isArray(obj.ideas)) parts.push(obj.ideas.length + ' 条灵感');
    if (Array.isArray(obj.later)) parts.push(obj.later.length + ' 条稍后读');
    if (Array.isArray(obj.dead)) parts.push(obj.dead.length + ' 个失效标记');
    if (obj.config && typeof obj.config === 'object') {
      var cn = (obj.config.customLinks || []).length;
      parts.push('站点设置' + (cn ? '（含 ' + cn + ' 个自定义链接）' : ''));
    }
    return parts.length ? parts.join('，') : null;
  }

  function applyBackup(obj) {
    if (Array.isArray(obj)) { Store.setData(obj); return; }
    if (obj.config && typeof obj.config === 'object') Store.save(obj.config);
    if (Array.isArray(obj.data)) Store.setData(obj.data);
    if (Array.isArray(obj.feed)) Store.setFeed(obj.feed);
    if (Array.isArray(obj.posts)) Store.setPosts(obj.posts);
    if (Array.isArray(obj.ideas)) setIdeas(obj.ideas);
    if (Array.isArray(obj.later)) restoreLocal('xingyu.later.v1', obj.later);
    if (Array.isArray(obj.dead)) restoreLocal('xingyu.dead.v1', obj.dead);
  }

  function stamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  /* ======================= 云备份：GitHub Gist ======================= */
  var GIST_KEY = 'xingyu.gist.v1';
  var GIST_FILE = 'xingyu-backup.json';

  function gistCfg() {
    try { return JSON.parse(localStorage.getItem(GIST_KEY)) || {}; } catch (e) { return {}; }
  }
  function gistSaveCfg(o) {
    try { localStorage.setItem(GIST_KEY, JSON.stringify(o || {})); } catch (e) {}
  }
  function gistApi(path, token, opts) {
    opts = opts || {};
    return fetch('https://api.github.com' + path, {
      method: opts.method || 'GET',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.text().then(function (txt) {
        var j = null;
        try { j = JSON.parse(txt); } catch (e) {}
        if (!r.ok) {
          var msg = (j && j.message) || ('HTTP ' + r.status);
          if (r.status === 401) msg = 'Token 不对或已过期';
          else if (r.status === 403) msg = 'Token 没有 gist 权限';
          else if (r.status === 404) msg = '找不到这个 Gist（可能被删了）';
          throw new Error(msg);
        }
        return j;
      });
    });
  }

  /* 云端包：站点数据 + 设置 + 收藏 + 最近访问 */
  function cloudPayload() {
    var a = app();
    return {
      app: 'xingyu',
      version: 6,
      exportedAt: new Date().toISOString(),
      config: Store.get(),
      data: Store.dataAll(),
      feed: Store.feedAll(),
      posts: Store.postsAll(),
      fav: (a.fav && a.fav.get) ? a.fav.get() : [],
      visits: (a.visits && a.visits.get) ? a.visits.get() : {},
      ideas: ideasAll(),
      later: laterAll(),
      dead: deadAll()
    };
  }

  function gistForget(root) {
    gistSaveCfg({});
    var t = root.querySelector('#gistToken'); if (t) t.value = '';
    gistPaint(root);
    toast('已断开云端连接');
  }

  function gistPaint(root) {
    var c = gistCfg();
    var badge = root.querySelector('#gistBadge');
    var st = root.querySelector('#gistStatus');
    var tok = root.querySelector('#gistToken');
    if (tok && c.token && !tok.value) tok.value = c.token;
    if (badge) {
      badge.textContent = c.id ? '已连接' : '未连接';
      badge.classList.toggle('is-full', !!c.id);
    }
    if (st) {
      if (c.id) {
        st.innerHTML = '已连接 Gist <code>' + esc(String(c.id).slice(0, 10)) + '…</code>' +
          (c.at ? ' · 上次同步 ' + esc(c.at) : '') +
          ' · <a href="https://gist.github.com/' + esc(c.id) + '" target="_blank" rel="noopener" style="text-decoration:underline">在 GitHub 打开</a>';
        st.style.color = '';
      }
    }
  }

  function bindGist(root, body) {
    var upBtn = body.querySelector('#gistUp');
    if (!upBtn) return;
    var tokEl = body.querySelector('#gistToken');
    var downBtn = body.querySelector('#gistDown');
    var forgetBtn = body.querySelector('#gistForget');
    gistPaint(root);

    function token() {
      var t = tokEl ? String(tokEl.value || '').trim() : '';
      if (!t) {
        var saved = gistCfg().token;
        if (saved) return saved;
        toast('先填一个 GitHub Token');
        return '';
      }
      return t;
    }
    function setStatus(html, isErr) {
      var st = root.querySelector('#gistStatus');
      if (!st) return;
      st.innerHTML = html;
      st.style.color = isErr ? 'var(--text-danger, #e2675c)' : '';
    }

    upBtn.addEventListener('click', function () {
      var t = token();
      if (!t) return;
      var id = gistCfg().id;
      var payload = cloudPayload();
      var body2 = {
        description: '壹号栈 Yihaozhan · 自动备份',
        public: false,
        files: {}
      };
      body2.files[GIST_FILE] = { content: JSON.stringify(payload, null, 2) };
      upBtn.disabled = true;
      setStatus('正在上传…');
      gistApi(id ? '/gists/' + id : '/gists', t, { method: id ? 'PATCH' : 'POST', body: body2 })
        .then(function (j) {
          gistSaveCfg({ token: t, id: j.id, at: new Date().toLocaleString('zh-CN') });
          gistPaint(root);
          setStatus('已上传 ✓ ' + new Date().toLocaleTimeString('zh-CN'));
          toast('☁️ 已备份到 Gist');
        })
        .catch(function (e) {
          setStatus('上传失败：' + esc(e.message), true);
          toast('上传失败：' + e.message);
        })
        .then(function () { upBtn.disabled = false; });
    });

    if (downBtn) downBtn.addEventListener('click', function () {
      var t = token();
      if (!t) return;
      var id = gistCfg().id;
      if (!id) { toast('还没有云端备份，先点「上传到云端」'); return; }
      downBtn.disabled = true;
      setStatus('正在读取…');
      gistApi('/gists/' + id, t)
        .then(function (j) {
          var f = j.files && j.files[GIST_FILE];
          if (!f) throw new Error('这个 Gist 里没有备份文件');
          if (f.truncated && f.raw_url) {
            return fetch(f.raw_url).then(function (r) { return r.text(); });
          }
          return f.content;
        })
        .then(function (txt) {
          var obj = null;
          try { obj = JSON.parse(txt); } catch (e) {}
          var info = describeBackup(obj);
          if (!info) throw new Error('备份内容无法识别');
          var extra = [];
          if (obj.fav) extra.push((obj.fav.length || 0) + ' 个收藏');
          if (obj.visits) extra.push(Object.keys(obj.visits).length + ' 条访问记录');
          downBtn.disabled = false;
          setStatus('云端有一份备份');
          askConfirm({
            icon: '☁️',
            title: '用云端备份覆盖本机？',
            desc: '云端这份包含 ' + info + (extra.length ? '，' + extra.join('、') : '') + '。<br>' +
                  '恢复后本机当前的内容会被覆盖，<b>无法撤销</b>。',
            ok: '确认恢复'
          }, function () {
            applyBackup(obj);
            if (obj.fav && app().fav && app().fav.set) app().fav.set(obj.fav);
            if (obj.visits && app().visits && app().visits.set) app().visits.set(obj.visits);
            toast('云端备份已恢复 ✦');
            syncAfterRestore(true);
          });
        })
        .catch(function (e) {
          downBtn.disabled = false;
          setStatus('读取失败：' + esc(e.message), true);
          toast('读取失败：' + e.message);
        });
    });

    if (forgetBtn) forgetBtn.addEventListener('click', function () {
      askConfirm({
        icon: '🔌',
        title: '断开云端连接？',
        desc: '只是清掉本机保存的 Token 和 Gist 编号，<b>云端那份备份还在</b>，下次重新填 Token 就能继续用。',
        ok: '断开', cancel: '算了', safe: true
      }, function () { gistForget(root); });
    });
  }

  /* ======================= 口令 ======================= */
  function securityPanel() {
    return '<div class="admin-card">' +
        '<h2>修改访问口令</h2>' +
        '<p>' + (Store.isDefaultPasscode()
            ? '当前使用的是<b>默认口令 <code>xingyu</code></b>，建议改掉。'
            : '当前使用的是你自定义的口令。') + '</p>' +
        '<label class="admin-field"><span class="admin-field__label">新口令</span>' +
          '<input type="password" id="adminNewPass" placeholder="至少 3 位" autocomplete="new-password" /></label>' +
        '<label class="admin-field"><span class="admin-field__label">确认新口令</span>' +
          '<input type="password" id="adminNewPass2" placeholder="再输一次" autocomplete="new-password" /></label>' +
        '<div class="admin-actions"><button class="btn btn--primary" type="button" id="adminSavePass">保存口令</button></div>' +
        '<p class="admin-tip">注意：这是纯前端门禁，只防误入与防手滑，<b>不是真正的安全机制</b>——数据都在浏览器里。</p>' +
      '</div>';
  }

  /* ======================= 使用手册 / 技术参数 ======================= */
  function fmtBytes(n) {
    if (!n) return '0 KB';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }
  /* localStorage 里本站占了多少（按 UTF-16 估算，只是给个量级） */
  function storageStat() {
    var bytes = 0, n = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || '';
        if (k.indexOf('xingyu.') !== 0) continue;
        bytes += (k.length + String(localStorage.getItem(k) || '').length) * 2;
        n++;
      }
    } catch (e) {}
    return { n: n, bytes: bytes };
  }
  /* 缓存版本号从 <script src="app.js?v=..."> 上取，跟 sw.js 的 VERSION 是同一个 */
  function cacheVer() {
    try {
      var s = document.querySelector('script[src*="app.js?v="]');
      var m = s && /[?&]v=([\w.]+)/.exec(s.getAttribute('src') || '');
      return m ? 'v' + m[1] : '—';
    } catch (e) { return '—'; }
  }
  function bootMs() {
    try {
      var n = performance.getEntriesByType('navigation')[0];
      return n && n.domContentLoadedEventEnd ? Math.round(n.domContentLoadedEventEnd) + ' ms' : '—';
    } catch (e) { return '—'; }
  }
  function kv(k, v) {
    return '<div class="guide-kv"><b>' + k + '</b><span>' + v + '</span></div>';
  }
  function gRow(a, b) {
    return '<div class="guide-row"><b>' + a + '</b><span>' + b + '</span></div>';
  }

  function guidePanel() {
    var d = counts();
    var fed = Store.feedAll().length;
    var pos = Store.postsAll().length;
    var lnk = Store.allLinks().length;
    var ss = storageStat();
    var ver = cacheVer();

    /* ---------- 使用手册 ---------- */
    var pagesRows = [
      ['🏝 首页', '站点门面：标语、统计、几个入口卡、今日精选横轨，最下面一块赞助'],
      ['🧭 导航', '全部分类 + 站点卡片，' + d.links + ' 个站点；顶栏可搜、可只看收藏、可随机漫游'],
      ['📰 分享', '按日期分组的时间线，' + fed + ' 条；点标签筛选，点卡片直接开原链接'],
      ['✍️ 文章', '列表 + 阅读页（右侧目录、上一篇/下一篇、代码高亮）'],
      ['🌌 关于', '自己的介绍页 <code>#/about</code>：名字来由、栈里有什么、怎么逛、关于我；正文是 Markdown'],
      ['💡 灵感随记', '想到什么记一句 <code>#/idea</code>：<code>#标签</code> 自动归类，可置顶、可就地编辑、可存成图片；只存本机'],
      ['🕓 稍后读', '先存下来回头看的链接 <code>#/later</code>：全部 / 未读 / 已读，顶栏时钟是入口，未读数挂在角标上'],
      ['🌿 足迹', '自己攒出来的统计 <code>#/insight</code>：年度回顾、灵感热力图、最常去、冷落的收藏、失效站点'],
      ['🏷 标签页', '一个标签一页 <code>#/tag/标签名</code>：分享 + 文章 + 灵感汇总，链接可以直接发给别人'],
      ['🔐 后台', '就是这里：调外观（存本机浏览器）；内容在仓库 <code>content/</code> 里，改完同步才上线']
    ].map(function (r) { return gRow(r[0], r[1]); }).join('');

    var keysRows = [
      ['<code>⌘K</code> / <code>Ctrl+K</code> / <code>/</code>', '呼出全站搜索面板，跨页面 / 分类 / 站点 / 分享 / 文章 / 标签 / 灵感一起搜'],
      ['<code>1</code> <code>2</code> <code>3</code> <code>4</code>', '直达 首页 / 导航 / 分享 / 文章'],
      ['<code>←</code> <code>→</code>', '上一页 / 下一页'],
      ['<code>T</code>', '切明暗主题'],
      ['<code>R</code>', '随机漫游：弹出「今日三站」（三个不同分类各抽一个）'],
      ['<code>F</code>', '导航页「只看收藏」'],
      ['<code>?</code>', '弹出快捷键说明'],
      ['<code>Esc</code>', '关掉任何打开的面板']
    ].map(function (r) { return gRow(r[0], r[1]); }).join('');

    /* 后台自己的快捷键（v142） */
    var adminKeysRows = [
      ['<code>⌘S</code> / <code>Ctrl+S</code>', '保存这一页正在调的外观设置（配色、首页文案、站点信息）'],
      ['<code>Esc</code>', '关掉挑 emoji 或配色的小面板'],
      ['<code>⌘K</code>', '前台的搜索面板在后台也能用，找站点、找分享都行'],
      ['地址栏', '每个面板都有自己的地址（<code>#/admin/look</code>），刷新停在同一页，后退键当「上一个面板」用']
    ].map(function (r) { return gRow(r[0], r[1]); }).join('');

    var adminRows = [
      ['🗂 导航', '增删分类与站点、拖拽排序、改图标与描述。这是「导航」页和全站搜索的数据源。' +
        '改完是<b>草稿</b>，要导出 site.json 并同步才上线'],
      ['📰 分享', '发一条分享（日期 / 标题 / 链接 / 标签 / 描述 / <b>可选的卡片图片</b>），列表里可搜索、可编辑、可就地展开。' +
        '每行有「📌 置顶」（置顶的显示在分享页最前面一组，不受日期限制）；' +
        '<b>链接可以留空</b> → 变成一条点了不跳的纯文字卡（发公告好用）；<b>描述里回车换行，前台照原样分段</b>'],
      ['✍️ 文章', '写文章、导入 <code>.md</code>、存草稿、预览正文。ID 决定网址（<code>#/post/&lt;id&gt;</code>），改 ID 等于换了个网址'],
      ['🧹 查重', '扫一遍导航 + 分享，把重复条目按组列出来：同链接、同日期同标题默认参与清理，' +
        '同名不同链接、同链接不同日期默认不动。每组选「留哪一条」，' +
        '<b>删之前自动记一份版本历史</b>，删的是草稿'],
      ['🏠 首页内容', '改标语、统计数字、入口卡、今日精选（勾哪几条显示哪几条，最多 12 条）、关于页正文、赞助卡片（开关 + 文案 + 收款码图片）'],
      ['📣 广告', '分享页顶部（标签栏下面）那条横幅：图片 + 小标签 + 标题 + 说明 + 跳转链接，一条；总开关随时关。图可上传或填网址'],
      ['🗄 数据', '私人数据总览与备份：收集箱、笔记、待办、剪藏、帖件（IndexedDB）。可全量 / 单模块导出 JSON、导入前预览、合并或覆盖、恢复前自动快照。<b>只存在本机浏览器</b>，清浏览器数据前先导出'],
      ['🎨 主题', '7 套配色 + 自己敲 <code>#ff1d55</code> 这类色值 + 「我的配色」存多套；还有极光强度、圆角、默认主题、卡片密度、正文字号行高'],
      ['🌌 站点信息', '站名、标语、建站日期、Logo、Favicon、分享卡片图'],
      ['🔗 自定义链接', '顶栏/页脚那种自己加的链接，最多 ' + MAX + ' 个'],
      ['💾 发布上线', '<b>导出 site.json → 拖到桌面「壹号栈 · 拖文件上传」</b>，两步。' +
        '导出的那一个文件就是全站内容（导航 + 分享 + 文章 + 外观），同步脚本会先校验（写错指出第几行第几列，不发布）' +
        '再烘 <code>app.json</code> / <code>feed.xml</code>、推 GitHub、传国内镜像。折叠区还有「核对线上」「清掉本机旧副本」'],
      ['🔐 口令', '改访问口令。注意这是纯前端门禁，只防误入，不是真安全'],
      ['📖 手册 / 参数', '就是这一页']
    ].map(function (r) { return gRow(r[0], r[1]); }).join('');

    var usageCard = '<div class="admin-card" id="guideUsage">' +
        '<div class="admin-card__head guide-head">' +
          '<div><h2>使用手册</h2><p>五分钟摸清这个站怎么用、后台每个面板管什么。' +
            '<b>手册跟着每版一起改</b>，右上角标着当前版本号，和 <code>sw.js</code> 的缓存版本一致。</p></div>' +
          '<span class="guide-ver">手册更新于 <b>' + esc(ver) + '</b></span>' +
          '<button class="btn btn--ghost" type="button" data-guide-copy>⧉ 复制这份手册</button>' +
        '</div>' +

        '<div class="admin-sub"><b>前台九个页面</b><em>顶栏 tab / 快捷键 / 手机左右滑都能切（后五个不在 tab 里，走入口或链接进）</em></div>' +
        '<div class="guide-list">' + pagesRows + '</div>' +

        '<div class="admin-sub"><b>前台快捷键</b><em>输入框里打字时不会误触发</em></div>' +
        '<div class="guide-list">' + keysRows + '</div>' +

        '<div class="admin-sub"><b>后台快捷键</b><em>改东西的时候手不用离开键盘</em></div>' +
        '<div class="guide-list">' + adminKeysRows + '</div>' +

        '<div class="admin-sub"><b>手机上</b><em>窄屏自动换一套交互</em></div>' +
        '<div class="guide-list">' +
          gRow('左右滑', '切页面，隔壁页会跟着滑进来，松手按位移 / 速度决定去留') +
          gRow('双击顶栏空白', '一下到底，再双击回顶部（长页面很省事）') +
          gRow('长按卡片', '弹出四项：收藏 / 稍后看 / 标记失效 / 复制链接') +
          gRow('底部 tab 栏', '导航胶囊移到屏幕底部，单手拇指够得着') +
          gRow('🏷 顶栏按钮', '窄屏时标签 / 分类收成按钮，点开是底部面板') +
          gRow('分类栏「只看」', '勾几个分类就只显示它们（面板里勾不会把面板关掉）') +
        '</div>' +

        '<div class="admin-sub"><b>聊天室</b><em>零后端：消息经公共 MQTT 服务器转发，不落库、不用登录</em></div>' +
        '<div class="guide-list">' +
          gRow('怎么进', '顶栏最左边那颗气泡（手机在顶栏第一颗）。也能直接开地址 <code>#/chat</code>，' +
            '或把 <code>#/chat/房间码</code> 发给别人') +
          gRow('公共大厅', '房间码固定是 <code>LOBBY</code>：所有打开这个站的人都在里头。填个昵称点「直接开聊」就进去，' +
            '不用造房间') +
          gRow('开一个房间', '在 <code>#/chat</code> 页点「开一个新房间」，会得到 8 位房间码' +
            '（字母表里没有 0 / O / 1 / I / L 这些念出来会搞混的字符）。把 <code>#/chat/码</code> 这条链接发给对方') +
          gRow('进别人的房间', '桌面浮窗点标题展开房间面板 → 在「输入房间码进入」里填码 → 进入；' +
            '大小写不敏感，小写也会按大写处理。面板里还有「开个新房间」「回公共大厅」') +
          gRow('桌面浮窗（≥961px）', '右下角 360×560，翻页、看文章时它一直在。左上「放大」切到 520×760，' +
            '右上「—」收成 186 宽的胶囊，右上「✕」关掉后落回右下角那颗常驻胶囊') +
          gRow('常驻胶囊', '电脑上<b>随时都在右下角</b>，名字就叫「聊天室」。关掉浮窗之后<b>连接不拆</b>：' +
            '别人说话会在胶囊上冒红色未读数并轻弹一下，点开就是同一个房间、刚才那几句都还在') +
          gRow('手机 / App', '窄屏（&lt;961px）和 App 都是整页聊天，没有浮窗；App 端是原生实现，' +
            '协议跟网页一致，私聊房间码两边通用') +
          gRow('在线成员', '房间面板里一排胶囊，自己那颗带「我」，按最后心跳倒序。' +
            '<b>没连上时不显示人数</b> —— 那个数字是空的，写了反而像在骗人') +
          gRow('消息不留存', '服务器只负责转发，没有数据库；刷新或关掉页面，聊过的就没了。' +
            '同一句话在别的房间看不到（房间码就是频道号）') +
          gRow('⚠ 别发敏感信息', '走的是<b>公共</b> MQTT 服务器，技术上服务器那端能看到消息内容。' +
            '真名、电话、密码、住址这类不要发') +
          gRow('⚠ 房间码就是钥匙', '谁拿到 <code>#/chat/码</code> 这条链接谁就能进，没有密码、没有审批。' +
            '换一个码就等于换了一个房间，老房间的人不会跟过来') +
          gRow('⚠ 后台常驻是有门槛的', '只有「这台浏览器进过聊天室」（本地存过房间码）才会在后台保持连接；' +
            '从没进来过的人，那颗胶囊只是入口，不占连接、不耗流量') +
          gRow('⚠ 什么时候会断', '把窗口拖窄到手机宽度（浮窗和胶囊一起收走）、或关掉这个网页时会断线并清掉未读；' +
            '切到别的页面不会断') +
          gRow('⚠ 连不上怎么办', '客户端会自己换服务器重试：国内 EMQX → 海外 EMQX → mosquitto。' +
            '公司 / 校园网如果拦 WebSocket，会一直停在「正在连接」') +
        '</div>' +

        '<div class="admin-sub"><b>后台每个面板管什么</b><em>左侧那一列按「内容 / 外观 / 系统」分三组</em></div>' +
        '<div class="guide-list">' + adminRows + '</div>' +

        '<div class="admin-sub"><b>五个最常见的操作</b><em>照着点就行</em></div>' +
        '<ol class="guide-steps">' +
          '<li><b>加一个站点</b>：站点数据 → 展开分类 → 「＋ 添加站点」→ 填名字和网址 → 回车保存</li>' +
          '<li><b>发一条分享</b>：分享 → 「＋ 新建」→ 日期默认今天，填标题和链接（<b>链接可以留空</b>），标签用逗号隔开，写完按 <b>⌘S</b></li>' +
          '<li><b>写一篇文章</b>：文章 → 「＋ 新建」→ 支持 Markdown，右边能实时预览 → <b>⌘S</b> 保存</li>' +
          '<li><b>换个配色</b>：主题 → 点色板，或在 <code>HEX</code> 框里敲 <code>#ff1d55</code> → 回车，全站立刻变</li>' +
          '<li><b>给别人看</b>：这里改的都只在你本机。想让所有人看到，去「备份 → 发布上线」点两下 —— ' +
            '① 导出 <code>site-data.js</code>　② 双击桌面「壹号栈 · 一键同步」。' +
            '网页、App、国内镜像会一起更新</li>' +
        '</ol>' +

        '<div class="admin-sub"><b>三件要注意的事</b><em>不然容易白折腾</em></div>' +
        '<div class="guide-list">' +
          gRow('改动只在本机', '后台所有设置存在浏览器 <code>localStorage</code> 里。换设备、清缓存、换浏览器都不会跟过去') +
          gRow('后台改动 ≠ 已上线', '后台改的只存在这台浏览器。要让所有人看到，去「备份 → 发布上线」走那两步（导出 → 双击同步）') +
          gRow('口令不是安全', '纯前端门禁，只挡误入。真正的私密内容别放在这个站里') +
        '</div>' +
      '</div>';

    /* ---------- 技术参数 ---------- */
    var liveGrid = [
      kv('缓存版本', ver + '（与 <code>sw.js</code> 的 VERSION 同步）'),
      kv('分类 / 站点', d.cats + ' 类 · ' + d.links + ' 个'),
      kv('分享条目', fed + ' 条（内置 + 导入）'),
      kv('文章', pos + ' 篇'),
      kv('自定义链接', lnk + ' / ' + MAX),
      kv('本机存储', ss.n
        ? fmtBytes(ss.bytes) + '（' + ss.n + ' 个 key）'
        : '还没有本机改动（都用 <code>data.js</code> 里的默认值）'),
      kv('首屏 DOM 就绪', bootMs()),
      kv('运行模式', /^https?:$/.test(location.protocol) ? '静态托管' : '本地文件')
    ].join('');

    var stackGrid = [
      kv('形态', '零依赖单页应用（SPA），<b>没有构建步骤</b>，文件写完就是成品'),
      kv('语言', '原生 JavaScript（ES5 语法 + 少量 ES6 API），不用任何框架 / 打包器'),
      kv('路由', 'hash 路由 <code>#/route</code> + <code>history.pushState</code>，监听 <code>hashchange</code> / <code>popstate</code>'),
      kv('渲染', '手写模板字符串拼 HTML，一次性 <code>innerHTML</code>；长列表用 <code>content-visibility</code> 跳过屏外渲染'),
      kv('样式', '原生 CSS + CSS 变量双主题；无边框、无阴影、无框架 UI 库'),
      kv('图标', '内联 SVG / emoji，零图片请求（Logo 与分享图除外）'),
      kv('离线', 'Service Worker 预缓存整站，Cache-first，版本号变了才换新缓存'),
      kv('搜索', '自己建索引：页面 / 分类 / 站点 / 分享 / 文章，纯内存匹配，无后端'),
      kv('数据来源', '<code>content/site.json</code> → 烘成 <code>assets/js/site-data.js</code>，运行时只读它；<code>data.js</code> / <code>feed-import.js</code> 只在 site-data 缺失时兜底'),
      kv('后端', '无。所有数据在浏览器本地，没有账号、没有服务端'),
      kv('第三方', '没有任何 CDN / 统计 / 广告脚本')
    ].join('');

    var filesRows = [
      ['<code>index.html</code>', '唯一入口：骨架、顶栏、搜索面板、脚本引入（<code>?v=</code> 就是缓存版本）'],
      ['<code>assets/css/style.css</code>', '全部样式：设计变量在顶部 <code>:root</code>，之后是各页面与后台'],
      ['<code>assets/js/config.js</code>', '配置层 + <code>XYStore</code>：默认值、规范化、localStorage 读写'],
      ['<code>assets/js/data.js</code>', '兜底数据（只有 site-data.js 不存在时才用，平时不生效）'],
      ['<code>assets/js/feed-import.js</code>', '同上的兜底分享（同上，平时不生效）'],
      ['<code>assets/js/app.js</code>', '路由、渲染、搜索、手势、主题、文章阅读'],
      ['<code>assets/js/admin.js</code>', '这一整套后台面板'],
      ['<code>assets/js/md.js</code>', 'Markdown 渲染 + 代码高亮'],
      ['<code>assets/js/bookmarks.js</code>', '收藏夹的原始数据（50 个分类 / 2000+ 链接）'],
      ['<code>content/site.json</code>', '<b>全站内容就这一个文件</b>：导航 / 分享 / 文章 / 外观。后台「导出 site.json」产出的就是它'],
      ['<code>assets/js/site-data.js</code>', '<b>产物，别手改</b>：由 <code>tools/build-content.js</code> 从 content/site.json 烘出来，站点运行时读的就是它'],
      ['<code>sw.js</code>', 'Service Worker；<code>VERSION</code> 要和 index.html 的 <code>?v=</code> 一起改'],
      ['<code>tools/gen-feed.js</code>', '生成 RSS <code>feed.xml</code> 的小脚本（可选）']
    ].map(function (r) { return gRow(r[0], r[1]); }).join('');

    var storeGrid = [
      kv('<code>xingyu.config.v1</code>', '整站设置：站名、首页文案、主题配色、阅读排版、显示项、口令'),
      kv('<code>xingyu.draft.v1</code>', '后台改内容的<b>草稿</b>（导航 / 分享 / 文章）。只有后台读它，前台永远读站点文件；导出<b>不会</b>清空它，要清得点「🗑 丢弃草稿」或发布成功后自动清'),
      kv('<code>xingyu.data.v1</code> / <code>.feed.v1</code> / <code>.posts.v1</code>', '更早版本存的内容副本，<b>已不再读取</b>；清掉只回收空间'),
      kv('<code>xingyu.fav.v1</code>', '收藏夹（星标过的站点网址）；和最近访问一起会进「云备份」'),
      kv('<code>xingyu.idea.v1</code>', '灵感随记的条目（正文 / 标签 / 时间）；会跟着「下载备份」和「云备份」一起走'),
      kv('<code>xingyu.idea.draft.v1</code>', '灵感随记里还没提交的草稿，切页不丢，保存后自动清掉'),
      kv('<code>xingyu.recent.v1</code>', '最近访问'),
      kv('<code>xingyu.hist.v1</code>', '版本历史：改动前的旧版本 + 手动快照，最多 14 份 / 1.6 MB。手动快照不会被自动记录挤掉，最多留 5 份')
    ].join('');

    var deployGrid = [
      kv('GitHub Pages', '<code>mackxin.github.io/xingyu</code>'),
      kv('WorkBuddy Sites', '<code>xingyu-44428.app.workbuddy.host</code>'),
      kv('虚拟主机', '同一条同步命令一起传，不用另外操作'),
      kv('发布方式', '改代码 → 提版本号（index.html 的 <code>?v=</code> 与 <code>sw.js</code> 的 <code>VERSION</code>）→ 推送'),
      kv('缓存坑', 'Pages 构建完成后 CDN 还会吐一阵旧 HTML，硬刷一次就好')
    ].join('');

    var techCard = '<div class="admin-card" id="guideTech">' +
        '<div class="admin-card__head guide-head">' +
          '<div><h2>技术参数</h2><p>这个站现在到底是怎么搭的、数据在哪、多少东西。左边数字是实时读出来的。</p></div>' +
          '<button class="btn btn--ghost" type="button" data-guide-copy>⧉ 复制这份参数</button>' +
        '</div>' +

        '<div class="admin-sub"><b>实时数据</b><em>每次打开这一页重新读</em></div>' +
        '<div class="guide-grid">' + liveGrid + '</div>' +

        '<div class="admin-sub"><b>技术栈</b><em>没有后端，也没有依赖</em></div>' +
        '<div class="guide-grid">' + stackGrid + '</div>' +

        '<div class="admin-sub"><b>文件结构</b><em>根目录下的东西</em></div>' +
        '<div class="guide-list">' + filesRows + '</div>' +

        '<div class="admin-sub"><b>数据存在哪</b><em>浏览器 localStorage，按 key 分开</em></div>' +
        '<div class="guide-list">' + storeGrid + '</div>' +

        '<div class="admin-sub"><b>部署</b><em>同一个代码库，两个地方同时在跑</em></div>' +
        '<div class="guide-list">' + deployGrid + '</div>' +
      '</div>';

    return usageCard + techCard;
  }

  function bindGuide(body) {
    /* 老办法：临时 textarea + execCommand。剪贴板 API 不可用、
       或者被浏览器以「文档没焦点 / 没权限」拒掉时兜底 */
    function legacyCopy(txt) {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, txt.length);
        var okc = document.execCommand('copy');
        document.body.removeChild(ta);
        return okc;
      } catch (e) { return false; }
    }

    body.querySelectorAll('[data-guide-copy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var card = b.closest('.admin-card');
        var txt = (card ? card.innerText : '').trim();
        if (!txt) return;
        var done = function () { toast('已复制到剪贴板'); };
        var fail = function () { toast('复制失败，手动选中复制吧'); };

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(done, function () {
            if (legacyCopy(txt)) done(); else fail();
          });
          return;
        }
        if (legacyCopy(txt)) done(); else fail();
      });
    });
  }

  /* ======================= 绑定 ======================= */
  /* 仪表盘 / 顶栏里带 data-goto-tab 的入口：统一转成点侧栏对应面板 */
  function bindAdminDelegates(root) {
    if (root.__admDelegated) return;
    root.__admDelegated = true;
    root.addEventListener('click', function (e) {
      var g = e.target && e.target.closest ? e.target.closest('[data-goto-tab]') : null;
      if (!g || !root.contains(g)) return;
      e.preventDefault();
      var id = g.getAttribute('data-goto-tab');
      if (!id || id === tab) return;
      var tb = root.querySelector('.admin-tab[data-tab="' + id + '"]');
      if (tb) tb.click();
    });
  }

  function bind(root) {
    bindDragOnce();
    if (!Store.isUnlocked()) return bindLock(root);
    bindAdminDelegates(root);
    var lockBtn = root.querySelector('#adminLock');
    if (lockBtn) lockBtn.addEventListener('click', function () {
      Store.lock();
      toast('已退出后台');
      if (app().rerender) app().rerender();
    });
    /* 后台 v2 顶栏：收起侧栏 / 面板搜索 / 主题 / 刷新 */
    var menuBtn = root.querySelector('#admMenu');
    if (menuBtn) menuBtn.addEventListener('click', function () {
      var shell = root.querySelector('.adm');
      if (!shell) return;
      var min = shell.classList.toggle('is-collapsed');
      try { localStorage.setItem('xingyu.adm.side', min ? 'min' : ''); } catch (e) {}
    });
    var admTheme = root.querySelector('#admTheme');
    if (admTheme) admTheme.addEventListener('click', function () {
      var b = document.getElementById('themeBtn');   /* 复用前台那颗主题切换按钮（浅/深/跟随系统） */
      if (b) b.click();
    });
    var admRefresh = root.querySelector('#admRefresh');
    if (admRefresh) admRefresh.addEventListener('click', function () {
      reloadDashCaches();
      if (app().rerender) app().rerender();
      toast('已刷新');
    });
    var admSearch = root.querySelector('#admSearch');
    if (admSearch) {
      var applyAdmFilter = function () {
        var v = admSearch.value.trim().toLowerCase();
        root.querySelectorAll('.adm-navgrp').forEach(function (g) {
          var any = false;
          g.querySelectorAll('.admin-tab').forEach(function (b) {
            var txt = ((b.getAttribute('data-name') || '') + ' ' + (b.getAttribute('title') || '')).toLowerCase();
            var ok = !v || txt.indexOf(v) > -1;
            b.classList.toggle('is-filtered', !ok);
            if (ok) any = true;
          });
          g.style.display = any ? '' : 'none';
        });
      };
      admSearch.addEventListener('input', applyAdmFilter);
      admSearch.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { admSearch.value = ''; applyAdmFilter(); admSearch.blur(); return; }
        if (e.key !== 'Enter' || !admSearch.value.trim()) return;
        e.preventDefault();
        var first = root.querySelector('.admin-tab:not(.is-filtered)');
        if (first) first.click();
      });
    }
    root.querySelectorAll('.admin-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        var next = b.getAttribute('data-tab');
        /* 编辑器里还有没保存的东西，先问一句再切面板（v142） */
        guardUnsaved(function () {
          var prev = tab;
          closeEmoji();
          tab = next;
          siteQuery = '';
          postQuery = '';
          feedQuery = '';
          editing = null;
          feedEditing = null;
          savedId = '';
          armed = null;
          root.querySelectorAll('.admin-tab').forEach(function (x) {
            x.classList.toggle('is-active', x === b);
            x.setAttribute('aria-selected', x === b ? 'true' : 'false');
          });
          /* 面板名写进地址栏：刷新停在同一页，后退键当「上一个面板」用。
             点的是当前那一格就别往历史里再塞一条一样的。 */
          if (next !== prev && app().setAdminTab) app().setAdminTab(tab);
          refreshBody(root);
          /* 顶栏搜索只是过滤侧栏；切完面板把过滤清掉，别让别的菜单一直藏着 */
          var si = root.querySelector('#admSearch');
          if (si && si.value) {
            si.value = '';
            try { si.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
          }
        });
      });
    });
    bindBody(root);
    pruneDriftImages(root);
    bindShellKeys();
    /* 裸 #/admin 进历史的话，后退键会先落在一个「没面板」的空格上 ——
       这里把它就地替换成当前面板的地址（replace 不进历史），
       这样后退一次就是真正上一个面板。 */
    if (app().setAdminTab && !(app().adminTab && app().adminTab())) {
      app().setAdminTab(tab, true);
    }
  }

  function bindLock(root) {
    var form = root.querySelector('#adminLogin');
    var input = root.querySelector('#adminPass');
    var err = root.querySelector('#adminErr');
    if (input) input.focus();
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (Store.unlock(input.value)) {
        toast('欢迎回来 ✦');
        if (app().rerender) app().rerender();
      } else {
        err.hidden = false;
        err.textContent = '口令不对，再试一次。';
        input.value = '';
        input.focus();
        form.classList.remove('is-shake');
        void form.offsetWidth;
        form.classList.add('is-shake');
      }
    });
  }

  /* 只重绘面板正文，避免整页重渲染丢焦点 */
  function refreshBody(root) {
    closeEmoji();
    var body = root.querySelector('#adminBody');
    if (!body) return;
    body.innerHTML = panelHtml();
    /* 标题区跟着当前面板走（切面板时只换这一块，不整页重绘）；仪表盘不要标题卡 */
    var head = root.querySelector('#adminHead');
    if (head) {
      var hh = tab === 'dash' ? '' : headHtml();
      head.innerHTML = hh;
      head.style.display = hh ? '' : 'none';
      /* 图一样的差异不算差异，渲染完再跑一遍像素比对 */
      if (hh) pruneDriftImages(head);
    }
    var crumb = root.querySelector('#crumbNow');
    if (crumb) crumb.textContent = tabMeta(tab).label;
    bindBody(root);
    syncSide(root);
    /* 新渲染出来的编辑器拍一张「干净快照」，之后靠它判断有没有改动 */
    markFormClean(editingBox());
  }

  /* 只重绘分类列表（增删改/搜索/拖动时用，不动搜索框） */
  function refreshCats(root) {
    var box = root.querySelector('#adminCats');
    if (!box) return;
    // 记住每个分类内部的滚动位置与页面滚动，重绘后恢复：
    // 长列表里拖动 / 编辑时不会突然跳回顶部
    var scrolls = {};
    Array.prototype.forEach.call(box.querySelectorAll('.acat__body'), function (b) {
      var sec = b.closest('.acat');
      if (sec && b.scrollTop) scrolls[sec.getAttribute('data-cid')] = b.scrollTop;
    });
    var winY = window.pageYOffset;
    box.innerHTML = catsListHtml();
    Array.prototype.forEach.call(box.querySelectorAll('.acat__body'), function (b) {
      var sec = b.closest('.acat');
      if (!sec) return;
      var v = scrolls[sec.getAttribute('data-cid')];
      if (v) b.scrollTop = v;
    });
    if (window.pageYOffset !== winY) window.scrollTo(0, winY);
    updateCounts(root);
  }

  /* 只更新计数文字（打字时用，不重绘、不丢焦点） */
  function updateCounts(root) {
    var cnt = root.querySelector('#adminSiteCount');
    if (cnt) {
      var d = counts();
      cnt.textContent = d.cats + ' 个分类 · ' + d.links + ' 个站点';
    }
    syncSide(root);
  }

  function refreshPreview(body) {
    var box = body.querySelector('#adminPreview');
    if (!box) return;
    box.innerHTML = Store.activeLinks().map(function (l) {
      return '<span class="hlink hlink--preview"><span class="hlink__icon">' + esc(l.icon) + '</span><span class="hlink__name">' + esc(l.name) + '</span></span>';
    }).join('');
  }

  function bindBody(root) {
    var body = root.querySelector('#adminBody');
    if (!body) return;

    if (tab === 'dash') bindDash(root);
    bindPosts(root, body);
    bindFeed(root, body);
    bindAd(root, body);
    bindLook(root, body);
    bindGuide(body);
    bindDupes(root, body);
    bindVisit(root, body);
    (function () {
      var dp = body.querySelector('#xyDataPanel');
      if (dp && window.XYBackup) {
        window.XYBackup.mount(dp);
      } else if (dp) {
        dp.innerHTML = '<div class="admin-card">备份脚本还没载入，刷新一下再试。</div>';
      }
    })();

    /* 一改就把那一格的红框和提示抹掉，别让人一边改一边被红着 */
    if (!body.__errBound) {
      body.__errBound = true;
      body.addEventListener('input', function (e) {
        var w = (e.target && e.target.closest) ? e.target.closest('.admin-field.is-invalid') : null;
        if (!w) return;
        w.classList.remove('is-invalid');
        var t = w.querySelector('.admin-field__err');
        if (t) t.parentNode.removeChild(t);
      });
    }

    /* ---------- 站点数据 ---------- */
    var catsWrap = body.querySelector('#adminCats');
    if (catsWrap) {
      catsWrap.addEventListener('input', function (e) {
        var el = e.target;
        var cf = el.getAttribute('data-cat-f');
        var lf = el.getAttribute('data-link-f');
        if (!cf && !lf) return;
        var ci = +el.closest('.acat').getAttribute('data-ci');
        mutate(function (list) {
          if (cf) list[ci][cf] = el.value;
          else {
            var li = +el.closest('.alink').getAttribute('data-li');
            list[ci].links[li][lf] = el.value;
          }
        });
        updateCounts(root);
      });

      /* 分类级操作：展开/收起、删除、加站点（排序改成拖动握把） */
      catsWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-cat-op]');
        if (!btn || !catsWrap.contains(btn)) return;
        var section = btn.closest('.acat');
        if (!section) return;
        var ci = +section.getAttribute('data-ci');
        var cid = section.getAttribute('data-cid');
        var op = btn.getAttribute('data-cat-op');

        if (op === 'toggle') {
          openCats[cid] = !openCats[cid];
          refreshCats(root);
        } else if (op === 'addlink') {
          mutate(function (list) { list[ci].links.push({ n: '', u: '', d: '' }); });
          openCats[cid] = true;
          refreshCats(root);
          focusLast(root, ci, 'n');
        } else if (op === 'del') {
          if (!armedNow('cat', ci, -1)) {
            arm('cat', ci, -1); refreshCats(root); toast('再点一次确认删除分类');
            return;
          }
          armed = null;
          mutate(function (list) { list.splice(ci, 1); });
          delete openCats[cid];
          refreshCats(root);
          toast('已删除分类');
        }
      });

      /* 站点级操作：删除 */
      catsWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-link-op]');
        if (!btn || !catsWrap.contains(btn)) return;
        var ci = +btn.closest('.acat').getAttribute('data-ci');
        var li = +btn.getAttribute('data-li');
        var op = btn.getAttribute('data-link-op');
        if (op === 'dock') {
          var dockOn = true;
          mutate(function (list) {
            var it = list[ci].links[li];
            dockOn = it.dock === false;      /* 现在是关的 → 打开 */
            if (dockOn) delete it.dock; else it.dock = false;
          });
          refreshCats(root);
          toast(dockOn ? 'App 里打开会显示底栏' : 'App 里打开不显示底栏');
          return;
        }
        if (op === 'pin') {
          var nowOn = false;
          mutate(function (list) {
            var it = list[ci].links[li];
            it.pin = !it.pin;
            if (!it.pin) delete it.pin;
            nowOn = !!it.pin;
          });
          refreshCats(root);
          toast(nowOn ? '已置顶，会排在分类最前面' : '已取消置顶');
          return;
        }
        if (op !== 'del') return;
        mutate(function (list) { list[ci].links.splice(li, 1); });
        refreshCats(root);
        toast('已删除站点');
      });
    }

    var sInput = body.querySelector('#adminSiteSearch');
    if (sInput) sInput.addEventListener('input', function () {
      siteQuery = sInput.value;
      refreshCats(root);
    });

    var addCat = body.querySelector('#adminAddCat');
    if (addCat) addCat.addEventListener('click', function () {
      var id = newCatId();
      mutate(function (list) { list.push({ id: id, name: '新分类', icon: '📁', desc: '', links: [] }); });
      openCats[id] = true;
      siteQuery = '';
      var s = root.querySelector('#adminSiteSearch'); if (s) s.value = '';
      refreshCats(root);
      var sec = root.querySelector('.acat[data-cid="' + id + '"]');
      if (sec) {
        var nm = sec.querySelector('[data-cat-f="name"]');
        nm.focus(); nm.select();
        sec.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });

    var expAll = body.querySelector('#adminExpandAll');
    if (expAll) expAll.addEventListener('click', function () {
      cats().forEach(function (c) { openCats[c.id] = true; });
      refreshCats(root);
    });    var colAll = body.querySelector('#adminCollapseAll');
    if (colAll) colAll.addEventListener('click', function () {
      openCats = {};
      refreshCats(root);
    });

    bindBookmarkImport(root, body);

    var resetData = body.querySelector('#adminResetData');
    if (resetData) resetData.addEventListener('click', function () {
      askConfirm({
        title: '恢复默认数据？',
        desc: '你在后台对<b>分类与站点</b>的所有修改都会被丢弃，回到 <code>data.js</code> 里的出厂内容。<br>这个操作<b>无法撤销</b>，建议先下载一份备份。',
        ok: '确认恢复'
      }, resetDataNow);
    });
    function resetDataNow() {
      Store.resetData();
      openCats = {}; firstRun = true;
      toast('已恢复默认站点数据');
      refreshBody(root);
    }

    /* ---------- 自定义链接 ---------- */
    var linksWrap = body.querySelector('.admin-links');
    if (linksWrap) {
      linksWrap.addEventListener('input', function (e) {
        var input = e.target.closest('[data-f]');
        if (!input) return;
        var i = +input.closest('.admin-link').getAttribute('data-i');
        var patch = {};
        patch[input.getAttribute('data-f')] = input.value;
        Store.updateLink(i, patch);
        applyChrome();
        refreshPreview(body);
      });
      linksWrap.addEventListener('click', function (e) {
        var op = e.target.closest('[data-op]');
        if (!op) return;
        var i = +op.closest('.admin-link').getAttribute('data-i');
        var kind = op.getAttribute('data-op');

        if (kind === 'emoji') {
          var row = op.closest('.admin-link');
          var input = row.querySelector('[data-f="icon"]');
          openEmoji(op, function (emoji) {
            input.value = emoji;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          });
          return;
        }
        if (kind !== 'del') return;
        Store.removeLink(i);
        toast('已删除');
        applyChrome();
        refreshBody(root);
      });
    }
    var addBtn = body.querySelector('#adminAdd');
    if (addBtn) addBtn.addEventListener('click', function () {
      if (Store.addLink({ icon: '', name: '', url: '' })) {
        applyChrome();
        refreshBody(root);
        var rows = root.querySelectorAll('.admin-link');
        var last = rows[rows.length - 1];
        if (last) last.querySelector('.admin-link__name').focus();
      } else {
        toast('最多只能添加 ' + MAX + ' 个');
      }
    });

    /* ---------- 站点信息 ---------- */
    body.querySelectorAll('[data-site]').forEach(function (el) {
      var key = el.getAttribute('data-site');
      var evt = (el.type === 'checkbox' || el.tagName === 'SELECT') ? 'change' : 'input';
      el.addEventListener(evt, function () {
        var patch = {};
        patch[key] = el.type === 'checkbox' ? el.checked : el.value;
        Store.set(patch);
        if (key === 'themeDefault' && app().applyTheme) app().applyTheme(el.value, true);
        applyChrome();
      });
    });
    /* v230：我的空间 · 总览模块 —— 开关 / 上下移，立刻写回配置 */
    body.querySelectorAll('[data-spw-on]').forEach(function (el) {
      el.addEventListener('change', function () {
        var id = el.getAttribute('data-spw-on');
        var list = (Store.get().spaceWidgets || []).map(function (w) {
          return { id: w.id, on: w.id === id ? el.checked : w.on !== false };
        });
        Store.set({ spaceWidgets: list });
        toast(el.checked ? '已显示「' + (SPACE_WIDGET_LABELS[id] || id) + '」' : '已隐藏「' + (SPACE_WIDGET_LABELS[id] || id) + '」');
        refreshBody(root);
      });
    });
    body.querySelectorAll('[data-spw-move]').forEach(function (el) {
      el.addEventListener('click', function () {
        var i = +el.getAttribute('data-spw-move'), d = +el.getAttribute('data-d');
        var list = (Store.get().spaceWidgets || []).map(function (w) { return { id: w.id, on: w.on !== false }; });
        var j = i + d;
        if (i < 0 || j < 0 || j >= list.length) return;
        var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
        Store.set({ spaceWidgets: list });
        refreshBody(root);
      });
    });
    /* Logo / Favicon 填网址时同步预览 */
    body.querySelectorAll('[data-img-preview]').forEach(function (box) {
      var key = box.getAttribute('data-img-preview');
      var el = body.querySelector('[data-home="' + key + '"], [data-site="' + key + '"], [data-ad="' + key + '"]');
      if (!el) return;
      el.addEventListener('input', function () { updatePreview(root, key, el.value.trim()); });
    });

    /* ---------- 首页内容 ---------- */
    body.querySelectorAll('[data-home]').forEach(function (el) {
      var key = el.getAttribute('data-home');
      function apply() {
        /* 复选框（赞助开关）存 true/false，别的都存字符串 */
        var v = el.type === 'checkbox' ? el.checked : el.value;
        var patch = {};
        if (key === 'rotator') patch.rotator = parseList(v);
        else if (key === 'featuredCount') patch.featuredCount = v;
        else patch[key] = (key === 'image' || key === 'sponsorImage' || key === 'imageLink') ? String(v).trim() : v;
        Store.setHome(patch);
        if (key === 'image') updatePreview(root, 'image', patch.image);
        if (key === 'sponsorImage') updatePreview(root, 'sponsorImage', patch.sponsorImage);
        if (key === 'sponsorOn') {
          var badge = root.querySelector('#spBadge');
          if (badge) badge.textContent = el.checked ? '首页显示中' : '已隐藏';
        }
      }
      el.addEventListener('input', apply);
      el.addEventListener('change', apply);
    });

    /* ---------- 关于页（#/about） ---------- */
    body.querySelectorAll('[data-about]').forEach(function (el) {
      var key = el.getAttribute('data-about');
      el.addEventListener('input', function () {
        var patch = {};
        patch[key] = el.value;
        Store.setAbout(patch);
      });
      el.addEventListener('change', function () {
        var patch = {};
        patch[key] = el.value;
        Store.setAbout(patch);
      });
    });
    var aboutReset = body.querySelector('#adminAboutReset');
    if (aboutReset) aboutReset.addEventListener('click', function () {
      askConfirm({
        title: '恢复关于页默认正文？',
        desc: '你改过的标题、导语和正文都会换回最初写好的那一版。<br>这一步不影响首页其他内容。',
        ok: '确认恢复'
      }, function () {
        Store.resetAbout();
        toast('关于页已恢复默认 ✦');
        refreshBody(root);
      });
    });

    /* 今日精选：勾上哪条，首页就显示哪条（勾的顺序不管，页面上统一按分享页顺序排） */
    var picksBox = body.querySelector('#adminPicks');
    if (picksBox) {
      var syncPicks = function () {
        var picked = Store.home().featuredPicks || [];
        var full = picked.length >= Store.MAX_FEATURED_PICKS;
        var cnt = root.querySelector('#picksCount');
        if (cnt) cnt.textContent = picked.length ? picked.length + ' 条指定' : '自动';
        var clear = root.querySelector('#adminPicksClear');
        if (clear) clear.disabled = !picked.length;
        var tip = picksBox.parentNode.querySelector('.admin-actions .admin-tip');
        if (tip) tip.textContent = '已勾 ' + picked.length + ' / ' + Store.MAX_FEATURED_PICKS + ' 条';
        picksBox.querySelectorAll('[data-pick]').forEach(function (cb) {
          var on = cb.checked;
          cb.closest('.pick-row').classList.toggle('is-on', on);
          cb.disabled = !on && full;
        });
      };
      picksBox.addEventListener('change', function (e) {
        var cb = e.target.closest('[data-pick]');
        if (!cb) return;
        var key = cb.getAttribute('data-pick');
        var cur = (Store.home().featuredPicks || []).slice();
        var i = cur.indexOf(key);
        if (cb.checked && i < 0) {
          if (cur.length >= Store.MAX_FEATURED_PICKS) {
            cb.checked = false;
            toast('最多指定 ' + Store.MAX_FEATURED_PICKS + ' 条');
            return;
          }
          cur.push(key);
        } else if (!cb.checked && i > -1) {
          cur.splice(i, 1);
        }
        Store.setHome({ featuredPicks: cur });
        syncPicks();
      });
      var picksSearch = root.querySelector('#picksSearch');
      if (picksSearch) picksSearch.addEventListener('input', function () {
        picksQuery = picksSearch.value;
        picksBox.innerHTML = picksRowsHtml(Store.home());
      });

      var picksClear = root.querySelector('#adminPicksClear');
      if (picksClear) picksClear.addEventListener('click', function () {
        Store.setHome({ featuredPicks: [] });
        picksBox.querySelectorAll('[data-pick]').forEach(function (cb) { cb.checked = false; });
        syncPicks();
        toast('已回到自动：首页取最新的几条');
      });
    }

    var statsWrap = body.querySelector('#adminStats');
    if (statsWrap) {
      statsWrap.addEventListener('input', function (e) {
        var el = e.target, f = el.getAttribute('data-stat-f');
        if (!f || f === 'auto') return;
        var i = +el.closest('.srow').getAttribute('data-si');
        var list = Store.home().stats;
        if (!list[i]) return;
        list[i][f] = el.value;
        Store.setHome({ stats: list });
      });
      statsWrap.addEventListener('change', function (e) {
        var el = e.target;
        if (el.getAttribute('data-stat-f') !== 'auto') return;
        var i = +el.closest('.srow').getAttribute('data-si');
        var list = Store.home().stats;
        if (!list[i]) return;
        list[i].auto = el.value;
        if (el.value) list[i].n = '';
        Store.setHome({ stats: list });
        refreshBody(root);
      });
      statsWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-stat-op]');
        if (!btn || btn.getAttribute('data-stat-op') !== 'del') return;
        var i = +btn.getAttribute('data-si');
        var list = Store.home().stats;
        list.splice(i, 1);
        Store.setHome({ stats: list });
        refreshBody(root);
      });
    }
    var addStat = body.querySelector('#adminAddStat');
    if (addStat) addStat.addEventListener('click', function () {
      var list = Store.home().stats;
      if (list.length >= Store.MAX_STATS) { toast('最多 ' + Store.MAX_STATS + ' 项'); return; }
      list.push({ auto: '', n: '0', s: '' });
      Store.setHome({ stats: list });
      refreshBody(root);
    });

    var entriesWrap = body.querySelector('#adminEntries');
    if (entriesWrap) {
      entriesWrap.addEventListener('input', function (e) {
        var el = e.target, f = el.getAttribute('data-entry-f');
        if (!f || f === 'spark') return;
        var i = +el.closest('.erow').getAttribute('data-ei');
        var list = Store.home().entries;
        if (!list[i]) return;
        list[i][f] = el.value;
        Store.setHome({ entries: list });
      });
      entriesWrap.addEventListener('change', function (e) {
        var el = e.target;
        if (el.getAttribute('data-entry-f') !== 'spark') return;
        var i = +el.closest('.erow').getAttribute('data-ei');
        var list = Store.home().entries;
        if (!list[i]) return;
        list[i].spark = el.checked;
        Store.setHome({ entries: list });
        refreshBody(root);
      });
      entriesWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-entry-op]');
        if (!btn || btn.getAttribute('data-entry-op') !== 'del') return;
        var i = +btn.getAttribute('data-ei');
        var list = Store.home().entries;
        list.splice(i, 1);
        Store.setHome({ entries: list });
        refreshBody(root);
      });
    }
    var addEntry = body.querySelector('#adminAddEntry');
    if (addEntry) addEntry.addEventListener('click', function () {
      var list = Store.home().entries;
      if (list.length >= Store.MAX_ENTRIES) { toast('最多 ' + Store.MAX_ENTRIES + ' 张'); return; }
      list.push({ icon: '✨', title: '', desc: '', route: '#/home', spark: false });
      Store.setHome({ entries: list });
      refreshBody(root);
    });

    var resetHome = body.querySelector('#adminResetHome');
    if (resetHome) resetHome.addEventListener('click', function () {
      askConfirm({
        title: '恢复首页默认内容？',
        desc: '首页的<b>文案、图片、统计与卡片</b>都会回到出厂状态。<br>站点数据与分享内容不受影响。',
        ok: '确认恢复'
      }, function () {
        Store.setHome(cloneObj(Store.DEFAULTS.home));
        toast('已恢复首页默认内容');
        applyChrome();
        refreshBody(root);
      });
    });

    /* ---------- 图片上传 ---------- */
    body.querySelectorAll('[data-img-pick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = body.querySelector('[data-img-file="' + btn.getAttribute('data-img-pick') + '"]');
        if (input) input.click();
      });
    });
    body.querySelectorAll('[data-img-file]').forEach(function (input) {
      input.addEventListener('change', function () {
        var f = input.files && input.files[0];
        if (!f) return;
        var key = input.getAttribute('data-img-file');
        var scope = input.getAttribute('data-img-scope');
        if (f.size > 12 * 1024 * 1024) { toast('图片超过 12MB，换一张小一点的吧'); input.value = ''; return; }
        shrinkImage(f, function (dataUrl, big) {
          if (dataUrl) saveImg(root, scope, key, dataUrl, big);
        });
        input.value = '';
      });
    });
    body.querySelectorAll('[data-img-clear]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        saveImg(root, btn.getAttribute('data-img-scope'), btn.getAttribute('data-img-clear'), '');
      });
    });

    /* ---------- 赞助收款码：多张，每张单独认名字 / 图片 / 跳转 ---------- */
    function writeCodes(list) {
      /* 顺手把老的单图字段清空：它已经搬进列表第一行了，留着只会跟列表打架 */
      Store.setHome({ sponsorCodes: list, sponsorImage: '' });
    }
    function setCode(i, patch) {
      var list = (Store.home().sponsorCodes || []).slice();
      var cur = list[i] || {};
      var next = { src: cur.src || '', label: cur.label || '', link: cur.link || '' };
      Object.keys(patch).forEach(function (k) { next[k] = patch[k]; });
      list[i] = next;
      writeCodes(list);
    }
    body.querySelectorAll('[data-code-f]').forEach(function (el) {
      var row = el.parentNode.parentNode;
      while (row && !row.getAttribute('data-ci')) row = row.parentNode;
      if (!row) return;
      var i = parseInt(row.getAttribute('data-ci'), 10);
      var f = el.getAttribute('data-code-f');
      function apply() {
        var v = String(el.value == null ? '' : el.value).trim();
        var patch = {};
        patch[f] = v;
        setCode(i, patch);
        if (f === 'src') codePreview(root, i, v);
      }
      el.addEventListener('input', apply);
      el.addEventListener('change', apply);
    });
    body.querySelectorAll('[data-code-pick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = body.querySelector('[data-code-file="' + btn.getAttribute('data-code-pick') + '"]');
        if (input) input.click();
      });
    });
    body.querySelectorAll('[data-code-file]').forEach(function (input) {
      input.addEventListener('change', function () {
        var f = input.files && input.files[0];
        if (!f) return;
        var i = parseInt(input.getAttribute('data-code-file'), 10);
        if (f.size > 6 * 1024 * 1024) { toast('图片超过 6MB，换一张小一点的吧'); input.value = ''; return; }
        shrinkImage(f, function (dataUrl) {
          if (!dataUrl) return;
          setCode(i, { src: dataUrl });
          applyChrome();
          refreshBody(root);
          toast('收款码已更新 ✦');
        }, 480);
        input.value = '';
      });
    });
    body.querySelectorAll('[data-code-clear]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = parseInt(btn.getAttribute('data-code-clear'), 10);
        setCode(i, { src: '' });
        refreshBody(root);
        toast('已清掉这张图');
      });
    });
    body.querySelectorAll('[data-code-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = parseInt(btn.getAttribute('data-code-del'), 10);
        var list = (Store.home().sponsorCodes || []).slice();
        askConfirm({
          title: '删掉这张收款码？',
          desc: '只会从首页那块掉下来，别的地方不受影响。',
          ok: '删掉'
        }, function () {
          list.splice(i, 1);
          writeCodes(list);
          applyChrome();
          refreshBody(root);
          toast('已删掉');
        });
      });
    });
    var addCode = body.querySelector('#adminAddCode');
    if (addCode) addCode.addEventListener('click', function () {
      var list = (Store.home().sponsorCodes || []).slice();
      if (list.length >= Store.MAX_SPONSOR_CODES) { toast('最多 ' + Store.MAX_SPONSOR_CODES + ' 张'); return; }
      list.push({ src: '', label: '', link: '' });
      writeCodes(list);
      refreshBody(root);
    });

    /* ---------- 备份 ---------- */
    function syncAfterRestore(withData) {
      applyChrome();
      if (app().applyTheme) app().applyTheme(Store.get().themeDefault);
      if (app().applyPosts) app().applyPosts();
      if (app().applyFeed) app().applyFeed();
      if (withData) { openCats = {}; firstRun = true; }
      refreshBody(root);
    }

    /* 发布上线：下载 site-data.js（体检有标红错误时先拦一道） */
    /* 复制同步命令：不想去桌面找图标时，粘到终端里一样 */
    var snCmd = body.querySelector('#snCopyCmd');
    if (snCmd) snCmd.addEventListener('click', function () {
      copyText('cd "' + LOCAL_REPO + '" && python3 tools/sync.py');
    });

    /* 清掉老版本存在浏览器里的内容副本：v167 之后根本不读它们了，只占空间 */
    var snDrop = body.querySelector('#snDropLegacy');
    if (snDrop) snDrop.addEventListener('click', function () {
      var gone = Store.dropLegacyContent();
      toast(gone.length ? '已清掉：' + gone.join('、') + '，刷新一次就干净了' : '本来就是干净的');
    });

    /* 外观调完想上线：把当前设置导成 content/site.json 同名文件，覆盖过去即可 */
    var snSite = body.querySelector('#snSiteJson');
    if (snSite) snSite.addEventListener('click', exportSiteFile);

    /* 顺手生成 RSS */
    var snFeed = body.querySelector('#snFeed');
    if (snFeed) snFeed.addEventListener('click', function () {
      var r = buildFeedXml();
      download('feed.xml', r.text, 'application/rss+xml');
      toast('feed.xml 已下载 · ' + r.count + ' 条（传到网站根目录）');
    });

    /* 核对线上版本：读线上那份 site-data.js 的导出时间 */
    var snLive = body.querySelector('#snLive');
    var snLiveOut = body.querySelector('#snLiveOut');
    if (snLive) snLive.addEventListener('click', function () {
      if (!snLiveOut) return;
      snLiveOut.hidden = false;
      snLiveOut.textContent = '正在读取线上文件…';
      liveCheck(function (err, info) {
        if (err) {
          snLiveOut.textContent = '读不到线上的 site-data.js（' + err + '）。' +
            '多半是还没传上去，或者网页和这个文件不在同一个站点下。';
          return;
        }
        var mine = (snapRecord() || {}).at || '';
        var head = localPreview()
          ? '这是本机预览地址，结果只代表本地文件；上线后到虚拟主机的后台再点一次更准。'
          : '';
        var msg;
        if (info.empty) {
          msg = '线上那份还是<b>出厂的空文件</b>（' + fmtBytes(info.bytes) + '）—— ' +
            'site-data.js 还没传上去，访客现在看到的是 data.js 里的默认内容。';
        } else if (!info.at) {
          msg = '线上文件读到了（' + fmtBytes(info.bytes) + '），但没认出导出时间，可能被改过。';
        } else if (mine && info.at === mine) {
          msg = '✅ 线上就是你导出的这一份（' + info.at + '，' + fmtBytes(info.bytes) + '），传成功了。';
        } else if (mine) {
          msg = '线上是 <b>' + esc(info.at) + '</b>（' + fmtBytes(info.bytes) + '），' +
            '你本机上次导出是 <b>' + esc(mine) + '</b> —— 对不上，多半还没传上去，或者传完没刷新。';
        } else {
          msg = '线上是 <b>' + esc(info.at) + '</b>，你本机还没导出过，所以这份是别处传的。';
        }
        snLiveOut.innerHTML = (head ? head + '<br>' : '') + msg;
      });
    });

    /* 一键推送到 GitHub：把「下载 → 拷进仓库 → push」三步合成一个按钮 */
    var ghTok = body.querySelector('#ghTok');
    var ghBtn = body.querySelector('#ghPush');
    var ghOut = body.querySelector('#ghOut');
    var ghBadge = body.querySelector('#ghBadge');
    var ghForget = body.querySelector('#ghForget');

    function ghPaint() {
      var st = ghStateLoad();
      if (ghTok && !ghTok.value && st.token) ghTok.value = st.token;
      if (ghBadge) {
        ghBadge.textContent = st.at ? '上次 ' + st.at : (st.token ? '令牌已存' : '还没设令牌');
        ghBadge.classList.toggle('is-ok', !!st.at);
      }
      if (ghOut && !ghOut.dataset.keep) {
        if (st.url) {
          ghOut.hidden = false;
          ghOut.innerHTML = '上次推送：' + esc(st.at || '') +
            ' · <a href="' + esc(st.url) + '" target="_blank" rel="noopener">在 GitHub 看那次提交</a>';
        } else {
          ghOut.hidden = true;
        }
      }
    }
    ghPaint();

    if (ghForget) ghForget.addEventListener('click', function () {
      ghStateSave({});
      if (ghTok) ghTok.value = '';
      if (ghOut) { ghOut.hidden = true; ghOut.dataset.keep = ''; }
      ghPaint();
      toast('已清除 GitHub 令牌');
    });

    if (ghBtn) ghBtn.addEventListener('click', function () {
      var tk = ghTok ? String(ghTok.value || '').trim() : '';
      if (!tk) { toast('先填一个 GitHub Token'); return; }
      snapGate(function () {
        var text = staticJs(splitImgs);
        if (ghOut) {
          ghOut.hidden = false;
          ghOut.dataset.keep = '1';
          ghOut.textContent = '正在提交到 GitHub…';
        }
        ghBtn.disabled = true;
        ghPushFile(tk, text, function (err, commit) {
          ghBtn.disabled = false;
          if (err) {
            if (ghOut) {
              ghOut.innerHTML = '<b>没成功：</b>' + esc(err) +
                '<br>令牌在 GitHub → Settings → Developer settings → Fine-grained tokens 里生成：' +
                'Repository access 选 <code>' + GH_TARGET.owner + '/' + GH_TARGET.repo + '</code>，' +
                'Permissions → Contents 设成 <b>Read and write</b>。';
            }
            return;
          }
          ghStateSave({ token: tk, at: nowText(), url: (commit && commit.html_url) || '' });
          snapSave({ at: nowText(), sig: snapSig(text) });
          refreshBody(root);
          toast('已推送，Pages 正在重建（1~4 分钟）');
        });
      });
    });

    var snCopy = body.querySelector('#snCopy');
    if (snCopy) snCopy.addEventListener('click', function () {
      snapGate(function () {
        var text = staticJs(splitImgs);
        copyText(text);
        snapSave({ at: nowText(), sig: snapSig(text) });
      });
    });

    /* 手动打一个快照：起名 → 钉住当前这一版 */
    var histPin = body.querySelector('#histPin');
    var histName = body.querySelector('#histName');
    if (histPin) histPin.addEventListener('click', function () {
      var name = histName ? histName.value.trim() : '';
      if (!histSnapshot(name)) {
        toast('存不下 —— 浏览器存储快满了，先清一点历史再试');
        return;
      }
      toast(name ? '已记下「' + name + '」✦' : '已记下当前这一版 ✦');
      refreshBody(root);
    });
    if (histName && histPin) {
      histName.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); histPin.click(); }
      });
    }

    /* 只删掉历史里的某一条 */
    body.querySelectorAll('[data-hdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var list = histAll();
        var i = +b.getAttribute('data-hdel');
        if (!list[i]) { refreshBody(root); return; }
        list.splice(i, 1);
        histWrite(list);
        toast('删掉一份历史记录');
        refreshBody(root);
      });
    });

    /* 版本历史：恢复 / 清空 */
    body.querySelectorAll('[data-hist]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-hist');
        var rec = histAll()[i];
        if (!rec) { toast('这一版已经不在了'); refreshBody(root); return; }
        var meta = HIST_KINDS[rec.kind] || { name: rec.kind };
        var isAll = rec.kind === 'all';
        askConfirm({
          title: isAll ? '回到「' + (rec.name || '整站快照') + '」？'
                       : '恢复到这一版「' + meta.name + '」？',
          desc: (isAll ? '这份快照记于 ' + histTime(rec.t) + '。'
                       : '时间是 ' + histTime(rec.t) + ' 之前的那一版。') + '<br>' +
                (isAll ? '站点数据、分享、文章、设置会一起回到这一版。' : '当前内容会被覆盖成它。') +
                '这次恢复之前的模样也会记进历史，反悔还能再恢复回来。',
          ok: '确认恢复'
        }, function () {
          if (!histRestore(i)) { toast('恢复失败，这一版可能已经被挤掉了'); return; }
          toast('已恢复到 ' + histTime(rec.t) + ' 那一版 ✦');
          syncAfterRestore(true);
        });
      });
    });
    var histClear = body.querySelector('#histClear');
    if (histClear) histClear.addEventListener('click', function () {
      askConfirm({
        title: '清空版本历史？',
        desc: '留存的旧版本会全部删掉，之后就没法回退了。<br>站点数据、分享、文章、设置本身不受影响。',
        ok: '确认清空'
      }, function () {
        try { localStorage.removeItem(HIST_KEY); } catch (e) {}
        toast('版本历史已清空');
        refreshBody(root);
      });
    });

    /* 下载一个包含全部内容的备份文件 */
    var bkDownload = body.querySelector('#bkDownload');
    if (bkDownload) bkDownload.addEventListener('click', function () {
      download('xingyu-backup-' + stamp() + '.json', JSON.stringify(backupObject(), null, 2));
      toast('备份文件已下载 ⬇');
    });

    /* 从文件恢复 */
    var bkChoose = body.querySelector('#bkChoose');
    var bkFile = body.querySelector('#bkFile');
    var bkName = body.querySelector('#bkFileName');
    if (bkChoose && bkFile) {
      bkChoose.addEventListener('click', function () { bkFile.click(); });
      bkFile.addEventListener('change', function () {
        var f = bkFile.files && bkFile.files[0];
        if (!f) return;
        if (bkName) bkName.textContent = f.name;
        var reader = new FileReader();
        reader.onload = function () {
          var obj = null;
          try { obj = JSON.parse(reader.result); } catch (e) { obj = null; }
          var info = describeBackup(obj);
          if (!info) {
            toast('这个文件不是壹号栈的备份');
            if (bkName) bkName.textContent = f.name + '（无法识别）';
            bkFile.value = '';
            return;
          }
          askConfirm({
            title: '恢复这份备份？',
            desc: '文件 <b>' + esc(f.name) + '</b> 包含 ' + info +
                  '。<br>当前后台里的内容会被覆盖，这个操作无法撤销。',
            ok: '确认恢复'
          }, function () {
            applyBackup(obj);
            toast('备份已恢复 ✦');
            syncAfterRestore(true);
          });
          bkFile.value = '';
        };
        reader.onerror = function () { toast('文件读取失败'); bkFile.value = ''; };
        reader.readAsText(f);
      });
    }

    bindGist(root, body);

    /* 恢复默认（都先确认） */
    var bkResetCfg = body.querySelector('#bkResetCfg');
    if (bkResetCfg) bkResetCfg.addEventListener('click', function () {
      askConfirm({
        title: '恢复默认设置？',
        desc: '站名、标语、主题、自定义链接等都会被重置为出厂内容。<br>这个操作无法撤销。',
        ok: '确认恢复'
      }, function () {
        Store.reset();
        toast('已恢复默认设置');
        syncAfterRestore(false);
      });
    });
    var bkResetData = body.querySelector('#bkResetData');
    if (bkResetData) bkResetData.addEventListener('click', function () {
      askConfirm({
        title: '恢复默认数据？',
        desc: '所有<b>分类与站点</b>都会回到 <code>data.js</code> 里的出厂内容，你在后台做的改动会丢失。<br>这个操作<b>无法撤销</b>，建议先下载一份备份。',
        ok: '确认恢复'
      }, function () {
        Store.resetData();
        toast('已恢复默认站点数据');
        syncAfterRestore(true);
      });
    });

    var bkResetFeed = body.querySelector('#bkResetFeed');
    if (bkResetFeed) bkResetFeed.addEventListener('click', function () {
      askConfirm({
        title: '恢复默认分享？',
        desc: '所有<b>分享条目</b>都会回到 <code>data.js</code> 里的出厂内容，你在后台加的会丢失。<br>这个操作<b>无法撤销</b>，建议先下载一份备份。',
        ok: '确认恢复'
      }, function () {
        Store.resetFeed();
        feedEditing = null;
        feedQuery = '';
        toast('已恢复默认分享');
        syncAfterRestore(true);
      });
    });

    var bkResetPosts = body.querySelector('#bkResetPosts');
    if (bkResetPosts) bkResetPosts.addEventListener('click', function () {
      askConfirm({
        title: '恢复默认文章？',
        desc: '所有<b>文章</b>都会回到 <code>data.js</code> 里的出厂内容，你写的那些会丢失。<br>这个操作<b>无法撤销</b>，建议先下载一份备份。',
        ok: '确认恢复'
      }, function () {
        Store.resetPosts();
        editing = null;
        postQuery = '';
        toast('已恢复默认文章');
        syncAfterRestore(true);
      });
    });

    /* 进阶：复制到剪贴板 */
    var cpData = body.querySelector('#bkCopyData');
    if (cpData) cpData.addEventListener('click', function () {
      copyText(Store.exportDataJSON(), root);
    });
    var cpCfg = body.querySelector('#bkCopyCfg');
    if (cpCfg) cpCfg.addEventListener('click', function () {
      copyText(Store.exportJSON(), root);
    });

    /* ---------- 口令 ---------- */
    var passBtn = body.querySelector('#adminSavePass');
    if (passBtn) passBtn.addEventListener('click', function () {
      var a = body.querySelector('#adminNewPass'), b = body.querySelector('#adminNewPass2');
      if (!a.value || a.value.length < 3) { toast('口令至少 3 位'); a.focus(); return; }
      if (a.value !== b.value) { toast('两次输入不一致'); b.focus(); return; }
      Store.setPasscode(a.value);
      a.value = ''; b.value = '';
      toast('口令已更新 ✦');
      refreshBody(root);
    });
  }

  /* ---------- 图标挑选器 ---------- */
  var EMOJI = [
    '😀','🎨','📚','📝','💡','🔥','✨','🚀','🎧','🎬','📷','🖼',
    '🎮','🧩','🧪','💻','🖥','⌨️','📱','🔧','🧭','🗺','📍','🏠',
    '🎓','💼','📈','📊','💰','🛒','🏷','🎁','❤️','⭐','🌈','⚡',
    '🌙','🍀','🌸','🐙','🤖','🐦','🦊','🐳','☁️','🔒','🔑','📮',
    '📌','🔖','🗂','📁','🎯','🧠','👀','🎵','📖','✏️','🖋','🕹',
    '🏆','🍜','☕','🧊'
  ];

  function closeEmoji() {
    var p = document.getElementById('emojiPop');
    if (!p) return;
    if (p._outside) document.removeEventListener('mousedown', p._outside);
    document.removeEventListener('keydown', p._esc);
    p.remove();
  }

  function openEmoji(anchor, onPick) {
    closeEmoji();
    var pop = document.createElement('div');
    pop.className = 'emoji-pop';
    pop.id = 'emojiPop';
    pop.innerHTML =
      '<div class="emoji-pop__title">挑一个图标（可留空）</div>' +
      '<div class="emoji-pop__grid">' +
        EMOJI.map(function (e) { return '<button type="button" data-emoji="' + e + '">' + e + '</button>'; }).join('') +
      '</div>' +
      '<button class="emoji-pop__clear" type="button" data-emoji="">✕ 不用图标，只显示文字</button>';
    document.body.appendChild(pop);

    var r = anchor.getBoundingClientRect();
    var w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.min(Math.max(10, r.left - 20), window.innerWidth - w - 10) + 'px';
    var top = r.bottom + 8;
    if (top + h > window.innerHeight - 10) top = Math.max(10, r.top - h - 8);
    pop.style.top = top + 'px';

    pop.addEventListener('click', function (e) {
      var b = e.target.closest('[data-emoji]');
      if (!b) return;
      onPick(b.getAttribute('data-emoji'));
      closeEmoji();
    });
    pop._outside = function (e) {
      if (!pop.contains(e.target) && e.target !== anchor) closeEmoji();
    };
    pop._esc = function (e) { if (e.key === 'Escape') closeEmoji(); };
    setTimeout(function () {
      document.addEventListener('mousedown', pop._outside);
      document.addEventListener('keydown', pop._esc);
    }, 0);
  }

  /* ---------- 确认框 ---------- */
  function closeConfirm() {
    var m = document.getElementById('confirmMask');
    if (!m) return;
    if (m._esc) document.removeEventListener('keydown', m._esc);
    m.remove();
  }

  function askConfirm(opts, onOk) {
    closeConfirm();
    var mask = document.createElement('div');
    mask.className = 'confirm-mask';
    mask.id = 'confirmMask';
    mask.innerHTML =
      '<div class="confirm-box" role="dialog" aria-modal="true" aria-label="' + esc(opts.title) + '">' +
        '<div class="confirm-box__icon">' + (opts.icon || '⚠️') + '</div>' +
        '<h3>' + esc(opts.title) + '</h3>' +
        '<p>' + (opts.desc || '') + '</p>' +
        '<div class="confirm-actions">' +
          '<button class="btn btn--ghost" type="button" data-confirm="no">' + esc(opts.cancel || '取消') + '</button>' +
          '<button class="btn ' + (opts.safe ? 'btn--primary' : 'btn--danger') + '" type="button" data-confirm="yes">' + esc(opts.ok || '确认') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      var b = e.target.closest('[data-confirm]');
      if (b) {
        var yes = b.getAttribute('data-confirm') === 'yes';
        closeConfirm();
        if (yes && onOk) onOk();
        return;
      }
      if (e.target === mask) closeConfirm();
    });
    mask._esc = function (e) { if (e.key === 'Escape') closeConfirm(); };
    document.addEventListener('keydown', mask._esc);
    setTimeout(function () {
      var y = mask.querySelector('[data-confirm="no"]');
      if (y) y.focus();
    }, 20);
  }

  /* ---------- 绑定小工具 ---------- */
  /* 保存图片（上传 / 网址 / 清空） */
  function saveImg(root, scope, key, val, big) {
    var patch = {};
    patch[key] = val;
    if (scope === 'home') Store.setHome(patch);
    else if (scope === 'ad') Store.setAd(patch);
    else Store.set(patch);
    if (val && Store.saveFailed) {
      toast('这张图太大了，浏览器存不下，换张小一点的');
    } else if (!val) {
      toast('已恢复默认');
    } else if (big) {
      toast('已换上（图片略大，建议先压缩）');
    } else {
      toast('图片已更新 ✦');
    }
    applyChrome();
    refreshBody(root);
  }

  /* 更新图片预览 */
  function updatePreview(root, key, val) {
    var box = root.querySelector('[data-img-preview="' + key + '"]');
    if (!box) return;
    if (val) {
      box.innerHTML = '<img src="' + esc(val) + '" alt="" />';
    } else {
      box.innerHTML = '<span class="img-preview__none">' +
        esc(box.getAttribute('data-img-none') || '默认') + '</span>';
    }
  }

  /* 收款码那一行的小预览 */
  function codePreview(root, i, src) {
    var box = root.querySelector('[data-code-preview="' + i + '"]');
    if (!box) return;
    box.innerHTML = src ? '<img src="' + esc(src) + '" alt="" />' : '<span>未放图</span>';
  }

  /* 把图片读成 data URL；过大就等比缩到 1100px 以内再输出 */
  var IMG_MAX_PX = 1100;
  var IMG_MAX_CHARS = 900000;

  function shrinkImage(file, cb, maxPx) {
    /* maxPx：这一张最多缩到多少像素。收款码只需显示 130px 左右，传 480 就够，
       六张加起来也不会把 localStorage 撑爆；大图 / Logo 走默认的 1100。 */
    var cap = maxPx || IMG_MAX_PX;
    var fr = new FileReader();
    fr.onerror = function () { toast('图片读取失败'); cb(null); };
    fr.onload = function () {
      var raw = String(fr.result || '');
      // SVG 通常很小，缩放反而会画不出来，直接用
      if (/svg/i.test(file.type) || raw.length <= IMG_MAX_CHARS) {
        cb(raw, raw.length > IMG_MAX_CHARS);
        return;
      }
      var img = new Image();
      img.onerror = function () { cb(raw, raw.length > IMG_MAX_CHARS); };
      img.onload = function () {
        var w = img.naturalWidth || img.width || 0;
        var h = img.naturalHeight || img.height || 0;
        if (!w || !h) { cb(raw, raw.length > IMG_MAX_CHARS); return; }
        var scale = Math.min(1, cap / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var out = '';
        try {
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var png = /image\/png/i.test(file.type);
          out = cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86);
          if (png && out.length > IMG_MAX_CHARS) out = cv.toDataURL('image/jpeg', 0.88);
        } catch (e) { out = ''; }
        if (!out || out.length > raw.length) out = raw;
        cb(out, out.length > IMG_MAX_CHARS);
      };
      img.src = raw;
    };
    fr.readAsDataURL(file);
  }

  /* ======================= 拖拽排序 ======================= */
  /* 用手势（Pointer Events）代替 ↑↓ 按钮：按住每行左侧的握把拖动即可换位置。
     鼠标 / 触屏 / 触控笔走同一套逻辑；拖动中直接搬 DOM（所见即所得），
     松手时把 DOM 顺序写回数据再重绘。握把聚焦后也能用 ↑ ↓ 微调。 */
  var DND = null;
  var dragReady = false;
  var autoTimer = null, autoEl = null, autoDir = 0;

  function appRoot() { return document.getElementById('app'); }

  function dragEls(box) {
    return Array.prototype.filter.call(box.children, function (el) {
      return el.nodeType === 1 && el.hasAttribute && el.hasAttribute('data-drag-item');
    });
  }

  /* 按拖动后的顺序重排数组（order 是原来索引的一个排列） */
  function applyPerm(arr, order) {
    var next = order.map(function (i) { return arr[i]; });
    arr.length = 0;
    for (var k = 0; k < next.length; k++) arr.push(next[k]);
  }

  /* 把正在拖的元素插到指针所在的位置 */
  function placeItem(box, dragged, x, y, grid) {
    var items = dragEls(box).filter(function (el) { return el !== dragged; });
    if (!items.length) return;
    var r, i;

    if (grid) {
      /* 多列网格：先找离指针最近的一格，再按指针落在它的前半 / 后半决定前插还是后插 */
      var best = 0, bestD = Infinity;
      for (i = 0; i < items.length; i++) {
        r = items[i].getBoundingClientRect();
        var dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
        var d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
      var t = items[best];
      r = t.getBoundingClientRect();
      var inBand = y >= r.top && y <= r.bottom;
      var before = inBand ? (x < r.left + r.width / 2) : (y < r.top);
      box.insertBefore(dragged, before ? t : (items[best + 1] || t.nextSibling));
      return;
    }

    /* 单列：越过中线就往下插 */
    for (i = 0; i < items.length; i++) {
      r = items[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) { box.insertBefore(dragged, items[i]); return; }
    }
    var last = items[items.length - 1];
    box.insertBefore(dragged, last.nextSibling);
  }

  function onPointerDown(e) {
    if (e.button && e.button !== 0) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var handle = t.closest('[data-drag]');
    if (!handle) return;
    var row = t.closest('[data-drag-item]');
    if (!row) return;
    var box = row.parentElement;
    if (!box || !box.getAttribute('data-drag-box')) return;
    DND = {
      row: row, box: box, handle: handle, pid: e.pointerId,
      kind: box.getAttribute('data-drag-box'),
      grid: box.getAttribute('data-drag-grid') === '1',
      x0: e.clientX, y0: e.clientY, active: false
    };
    /* 阻止拖拽时选中文字 / 触发浏览器原生拖图 */
    e.preventDefault();
    /* preventDefault 会挡掉聚焦，这里手动补上，键盘微调才好用 */
    if (handle.focus) handle.focus();
    try { if (handle.setPointerCapture) handle.setPointerCapture(e.pointerId); } catch (er) {}
  }

  function onPointerMove(e) {
    var d = DND;
    if (!d || e.pointerId !== d.pid) return;
    if (!d.active) {
      /* 超过 4px 才算拖动，单纯点一下不算 */
      if (Math.abs(e.clientX - d.x0) < 4 && Math.abs(e.clientY - d.y0) < 4) return;
      d.active = true;
      document.body.classList.add('is-dragging-row');
      if (d.row) d.row.classList.add('is-dragging');
    }
    e.preventDefault();
    if (!d.box.isConnected) { finishDrag(false); return; }
    /* 指针跑出这一块太多就不动顺序，避免乱跳 */
    var b = d.box.getBoundingClientRect();
    if (e.clientX >= b.left - 70 && e.clientX <= b.right + 70 &&
        e.clientY >= b.top - 70 && e.clientY <= b.bottom + 70) {
      placeItem(d.box, d.row, e.clientX, e.clientY, d.grid);
    }
    autoScrollStep(d, e.clientY);
  }

  function onPointerUp(e) {
    var d = DND;
    if (!d || (e.pointerId != null && e.pointerId !== d.pid)) return;
    finishDrag(true);
  }

  function onPointerCancel(e) {
    if (!DND || (e.pointerId != null && e.pointerId !== DND.pid)) return;
    finishDrag(false);
  }

  /* 收尾。commit=true：把顺序写回数据；false（取消 / 元素已失效）：按数据重画还原 */
  function finishDrag(commit) {
    var d = DND;
    if (!d) return;
    DND = null;
    stopAutoScroll();
    document.body.classList.remove('is-dragging-row');
    if (d.row) d.row.classList.remove('is-dragging');
    try { if (d.handle && d.handle.releasePointerCapture) d.handle.releasePointerCapture(d.pid); } catch (er) {}
    if (!d.active) return;
    if (!commit || !d.box.isConnected) { rerenderKind(d.kind); return; }
    commitOrder(d.kind, d.box);
  }

  /* --- 拖到上 / 下边缘时自动滚动，长列表也能拖到看不见的地方 --- */
  function scrollHost(box) {
    var n = box;
    while (n && n.nodeType === 1) {
      var st = null;
      try { st = getComputedStyle(n); } catch (er) { st = null; }
      if (st && /(auto|scroll)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 4) return n;
      if (n === document.body) break;
      n = n.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function autoScrollStep(d, y) {
    var el = scrollHost(d.box);
    if (!el) { stopAutoScroll(); return; }
    var top = 0, bottom = 0;
    if (el === document.scrollingElement || el === document.documentElement || el === document.body) {
      top = 0; bottom = window.innerHeight || 0;
    } else {
      var r = el.getBoundingClientRect();
      top = r.top; bottom = r.bottom;
    }
    var edge = 56, dir = 0;
    if (y < top + edge) dir = -1;
    else if (y > bottom - edge) dir = 1;
    if (!dir) { stopAutoScroll(); return; }
    if (autoEl === el && autoDir === dir) return;
    stopAutoScroll();
    autoEl = el; autoDir = dir;
    autoTimer = setInterval(function () {
      if (autoEl) autoEl.scrollTop += autoDir * 16;
    }, 16);
  }

  function stopAutoScroll() {
    if (autoTimer) clearInterval(autoTimer);
    autoTimer = null; autoEl = null; autoDir = 0;
  }

  function rerenderKind(kind) {
    var root = appRoot();
    if (!root) return;
    if (kind === 'cat' || kind === 'link') refreshCats(root);
    else refreshBody(root);
  }

  /* 把拖动后的 DOM 顺序写回数据 */
  function commitOrder(kind, box) {
    var order = dragEls(box).map(function (el) { return +el.getAttribute('data-drag-item'); });
    var changed = order.some(function (v, i) { return v !== i; });
    if (!changed || order.length < 2) { rerenderKind(kind); return; }

    var sec = box.closest('.acat');
    var ci = sec ? +sec.getAttribute('data-ci') : -1;

    if (kind === 'cat') {
      mutate(function (list) { applyPerm(list, order); });
    } else if (kind === 'link') {
      if (ci < 0) return;
      mutate(function (list) { if (list[ci]) applyPerm(list[ci].links, order); });
    } else if (kind === 'clink') {
      var all = Store.allLinks();
      Store.set({ customLinks: order.map(function (i) { return all[i]; }) });
      if (app().applyChrome) app().applyChrome();
    } else if (kind === 'stat') {
      var s = Store.home().stats;
      Store.setHome({ stats: order.map(function (i) { return s[i]; }) });
    } else if (kind === 'entry') {
      var en = Store.home().entries;
      Store.setHome({ entries: order.map(function (i) { return en[i]; }) });
    }
    rerenderKind(kind);
  }

  /* 键盘替代方案：把手聚焦后按 ↑ ↓（网格里 ← → 也行） */
  function onDragKey(e) {
    var k = e.key;
    if (k !== 'ArrowUp' && k !== 'ArrowDown' && k !== 'ArrowLeft' && k !== 'ArrowRight') return;
    var t = e.target;
    if (!t || !t.closest || !t.closest('[data-drag]')) return;
    var row = t.closest('[data-drag-item]');
    if (!row) return;
    var box = row.parentElement;
    if (!box || !box.getAttribute('data-drag-box')) return;

    var items = dragEls(box);
    var idx = items.indexOf(row);
    var to = idx + ((k === 'ArrowUp' || k === 'ArrowLeft') ? -1 : 1);
    if (idx < 0 || to < 0 || to >= items.length) return;
    e.preventDefault();

    var kind = box.getAttribute('data-drag-box');
    var sec = box.closest('.acat');
    var ci = sec ? +sec.getAttribute('data-ci') : -1;
    var order = items.map(function (_, i) { return i; });
    var tmp = order[idx]; order[idx] = order[to]; order[to] = tmp;

    if (kind === 'cat') {
      mutate(function (list) { applyPerm(list, order); });
    } else if (kind === 'link') {
      if (ci < 0) return;
      mutate(function (list) { if (list[ci]) applyPerm(list[ci].links, order); });
    } else if (kind === 'clink') {
      var all = Store.allLinks();
      Store.set({ customLinks: order.map(function (i) { return all[i]; }) });
      if (app().applyChrome) app().applyChrome();
    } else if (kind === 'stat') {
      var s = Store.home().stats;
      Store.setHome({ stats: order.map(function (i) { return s[i]; }) });
    } else if (kind === 'entry') {
      var en = Store.home().entries;
      Store.setHome({ entries: order.map(function (i) { return en[i]; }) });
    }
    rerenderKind(kind);

    /* 重绘后把焦点还到同一格，可以连着按 */
    var h = handleAt(kind, ci, to);
    if (h) h.focus();
  }

  function handleAt(kind, ci, index) {
    var root = appRoot();
    if (!root) return null;
    var box = kind === 'link'
      ? root.querySelector('.acat[data-ci="' + ci + '"] [data-drag-box="link"]')
      : root.querySelector('[data-drag-box="' + kind + '"]');
    if (!box) return null;
    /* 只在直接子元素里找，别摸到分类卡片里嵌套的站点行 */
    var el = dragEls(box).filter(function (x) {
      return +x.getAttribute('data-drag-item') === index;
    })[0];
    return el ? el.querySelector('.drag-handle') : null;
  }

  function bindDragOnce() {
    if (dragReady) return;
    dragReady = true;
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('keydown', onDragKey);
    window.addEventListener('blur', function () { if (DND && DND.active) finishDrag(false); });
  }

  function focusLast(root, ci, field) {
    var sec = root.querySelector('.acat[data-ci="' + ci + '"]');
    if (!sec) return;
    var rows = sec.querySelectorAll('.alink');
    var row = rows[rows.length - 1];
    if (!row) return;
    var el = row.querySelector('[data-link-f="' + field + '"]');
    if (el) el.focus();
  }

  function copyText(text, root) {
    function ok() { toast('已复制到剪贴板 ✦'); }
    function fail() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      toast(done ? '已复制到剪贴板 ✦' : '复制失败，请手动全选复制');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fail);
    } else fail();
  }

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    } catch (e) { toast('下载失败，请用「复制」'); }
  }

  window.XY_ADMIN = {
    render: render,
    bind: bind,
    setTab: function (t) { tab = t; }
  };
})();
