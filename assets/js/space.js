/* =========================================================================
   壹号栈 · 个人空间（v227 / 2.0-a~d）
   -------------------------------------------------------------------------
   一个页面装下工作台、收集箱、笔记、创作中心、待办、剪藏、时间线、标签。
   数据全部走 XYDB（IndexedDB），与公开站点数据完全分开；不联网、零依赖。
   入口：#/space（总览）/ #/space/inbox 等，路由由 app.js 的 parseHash 解析。
   注意：脚本按需加载（app.js 的 MODULES），进来之前 window.XYSpace 不存在。
   ========================================================================= */
window.XYSpace = (function () {
  'use strict';

  var DB = window.XYDB;
  var MD = window.XYMarkdown;

  var TABS = [
    ['overview', '总览', '🧰'], ['inbox', '收集箱', '📥'], ['notes', '笔记', '📝'],
    ['write', '创作', '✍️'], ['todos', '待办', '✅'], ['clips', '剪藏', '✂️'],
    ['timeline', '时间线', '🕰'], ['tags', '标签', '🏷']
  ];
  var TAB_IDS = TABS.map(function (t) { return t[0]; });
  var KINDS = { note: '笔记', idea: '灵感', excerpt: '摘录', article: '文章' };
  var INBOX_KINDS = { text: '文本', link: '链接', image: '图片', video: '视频', code: '代码', file: '文件' };
  var INBOX_STATUS = { new: '未整理', done: '已整理', archived: '已归档' };

  /* ---------------- 模块内 UI 状态（不进库，刷新重置） ---------------- */
  var view = 'overview';
  var rootEl = null;
  var clockTimer = null;
  var clockDay = '';
  var saveTimer = null;
  var qTimer = null;
  var ui = {
    overview: { layout: false },
    inbox: { q: '', status: 'new', kind: 'all', tag: '', sel: {}, editId: '', pendingImg: '' },
    notes: { q: '', kind: 'all', tag: '' },
    write: { curId: '' },
    todos: { q: '', filter: 'open', editId: '', tag: '' },
    clips: { q: '', status: '', tag: '', editId: '' },
    timeline: { range: '30' },
    tags: { cur: '' }
  };
  var WIDGETS = [
    ['date', '今日日期时间'], ['quick', '快速记录'], ['today', '今日待办'], ['stats', '今日统计'],
    ['recent', '最近新增'], ['common', '常用网站'], ['activity', '近期活动']
  ];
  var LAYOUT_SETS = {
    default: ['date', 'quick', 'today', 'stats', 'recent', 'common', 'activity'],
    work: ['date', 'today', 'quick', 'recent', 'activity', 'common'],
    life: ['date', 'today', 'quick', 'stats', 'recent'],
    /* v228：read 的组件顺序调了一下，配合 4 列 Bento 让尾行刚好排满（date+quick | recent+stats+activity） */
    read: ['date', 'quick', 'recent', 'stats', 'activity']
  };

  /* ---------------- 小工具 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymd(ts) { return todayStr(new Date(+ts || Date.now())); }
  function hm(ts) { var d = new Date(+ts || Date.now()); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  /* v229：日期卡的时钟精确到秒（HH:MM:SS） */
  function hms(ts) { var d = new Date(+ts || Date.now()); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }

  /* v229：日期卡下面那句「今天也要慢慢来」—— 每天换一句。
     用法：按「本地日期的第几天」取模，一天固定一句、过零点自动换下一句，相邻两天必不同。
     全是自己写的日常短句，不引别人的话；想加新的直接往数组里塞。 */
  var DAILY_HINTS = [
    '今天也要慢慢来',
    '先把眼前这一件小事做好',
    '喝口水，再继续',
    '不着急，一天只做几件事就够',
    '想到什么就记一句',
    '允许自己今天只完成一半',
    '把难的那件拆成两步试试',
    '今天的风也不错',
    '少刷一会儿，多睡一会儿',
    '做完了就夸自己一句',
    '先把窗打开透透气',
    '今天适合把拖了很久的链接点开',
    '一步一步来，别和自己较劲',
    '慢一点也没关系，方向对了就行',
    '累了就歇，歇够再走',
    '今天只跟昨天的自己比',
    '把想说的话写下来，会清楚很多',
    '阳光好的话，出门走十分钟',
    '整理一下桌面，心里也会松一点',
    '能开始，就已经赢过昨天了',
    '今天不必事事都有答案',
    '好好吃饭，比什么都要紧',
    '留一点时间给没用但开心的事',
    '想不通就先放一放',
    '今天把一件小事做到底',
    '偶尔发呆也算正经事',
    '对自己说话也温柔一点',
    '少想一点，多做一些',
    '有点乱也没关系，慢慢理',
    '把今天过完，就是胜利',
    '别急，好事情要排队来',
    '给自己倒杯热水',
    '记得抬头看看天',
    '今天也在认真生活呀',
    '旧事翻篇，新页才写得开',
    '少熬一夜，多赚一天',
    '能笑一下就不算白过',
    '把心放稳，事情会顺的',
    '不用太满，刚刚好就行',
    '今天的你辛苦了',
    '别把明天的事提前发愁',
    '做完一件，划掉一件',
    '听听喜欢的歌再开工',
    '允许一切如其所是',
    '把步子放小一点，也能走到',
    '想放弃了就先休息十分钟'
  ];
  function dayIndex(ts) {
    var d = new Date(+ts || Date.now());
    /* 取本地正午换算成「天序号」，避开跨零点 / 夏令时那点误差 */
    return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0).getTime() / 86400000);
  }
  function dailyHint(ts) {
    var n = dayIndex(ts) % DAILY_HINTS.length;
    return DAILY_HINTS[(n + DAILY_HINTS.length) % DAILY_HINTS.length];
  }
  function fmtTime(ts) {
    var d = new Date(+ts || Date.now());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm(ts);
  }
  function weekday(ts) {
    var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return w[new Date(+ts || Date.now()).getDay()];
  }
  function toast(m) {
    try { if (window.XY_APP && window.XY_APP.toast) window.XY_APP.toast(m); } catch (e) {}
  }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function normTags(s) {
    if (Array.isArray(s)) s = s.join(',');
    var out = String(s || '').split(/[,，、;；#\s]+/).map(function (t) { return t.trim().slice(0, 24); })
      .filter(Boolean);
    return out.filter(function (t, i) { return out.indexOf(t) === i; }).slice(0, 8);
  }
  function normQ(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function pyOf(s) { return (window.XYPY && window.XYPY.initials) ? window.XYPY.initials(s) : ''; }
  function matchText(hay, q) {
    var n = normQ(q);
    if (!n) return true;
    var h = normQ(hay);
    if (h.indexOf(n) > -1) return true;
    return /^[a-z0-9]+$/.test(n) && pyOf(hay).indexOf(n) > -1;
  }
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function dl(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} if (a.parentNode) a.parentNode.removeChild(a); }, 300);
  }
  function attachUrl(attId) { return attId ? (DB.attUrl(String(attId).replace(/^xy-att:/, '')) || '') : ''; }
  function tagChips(tags) {
    return (tags || []).map(function (t) {
      return '<span class="sp-tag" data-sp-act="tag-pick" data-t="' + esc(t) + '">#' + esc(t) + '</span>';
    }).join('');
  }
  function emptyBox(emoji, title, sub) {
    return '<div class="sp-empty"><span>' + emoji + '</span><b>' + esc(title) + '</b><p>' + esc(sub || '') + '</p></div>';
  }
  function repaint(focusId) {
    var b = document.getElementById('spBody');
    if (!b) return;
    b.innerHTML = tabHtml();
    afterPaint();
    if (focusId) {
      var f = document.getElementById(focusId);
      if (f && f.focus) {
        try { f.focus(); if (f.setSelectionRange && typeof f.value === 'string') f.setSelectionRange(f.value.length, f.value.length); } catch (e) {}
      }
    }
  }
  function gotoTab(tab) {
    var target = '#/space/' + tab;
    if (location.hash === target) repaint(); else location.hash = target;
  }
  function readFields(scope) {
    var out = {};
    if (!scope) return out;
    scope.querySelectorAll('[data-f]').forEach(function (el) {
      out[el.getAttribute('data-f')] = el.value;
    });
    return out;
  }

  /* 图片压缩：按最长边缩到 maxDim，输出 JPEG/PNG 的 dataURL（存 attachments 表） */
  function compressImage(file, cb, maxDim) {
    maxDim = maxDim || 1280;
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        var k = Math.min(1, maxDim / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
        var mime = (file.type === 'image/png' && cw * ch < 400000) ? 'image/png' : 'image/jpeg';
        var url;
        try { url = cv.toDataURL(mime, 0.84); } catch (e) { url = String(fr.result); }
        cb(url, file.name || '图片', mime);
      };
      img.onerror = function () { cb('', '', ''); };
      img.src = String(fr.result);
    };
    fr.onerror = function () { cb('', '', ''); };
    fr.readAsDataURL(file);
  }

  /* =====================================================================
     渲染入口
     ===================================================================== */
  /* v228：页签上的数字角标（收集箱=待整理 / 笔记=全部 / 待办=未完成 / 剪藏=在读+未读） */
  function tabCount(id) {
    if (!DB.isReady()) return 0;
    if (id === 'inbox') return DB.all('inbox').filter(function (r) { return (r.status || 'new') === 'new'; }).length;
    if (id === 'notes') return DB.all('notes').length;
    if (id === 'todos') return DB.all('todos').filter(function (r) { return !r.done; }).length;
    if (id === 'clips') return DB.all('readingList').filter(function (r) { return r.status !== 'done'; }).length;
    return 0;
  }
  /* 内容有增删时局部刷新角标（repaint 只换 #spBody，不重画页头页签） */
  function paintTabCounts() {
    if (!rootEl || !rootEl.querySelectorAll) return;
    TABS.forEach(function (t) {
      var a = rootEl.querySelector('.sp-tab[data-sp-tab="' + t[0] + '"]');
      if (!a) return;
      var n = tabCount(t[0]);
      var em = a.querySelector('.sp-tab__n');
      if (!em) {
        if (!n) return;
        em = document.createElement('em');
        em.className = 'sp-tab__n';
        a.appendChild(em);
      }
      em.textContent = n > 99 ? '99+' : String(n);
      em.hidden = !n;
    });
  }

  function render(spaceTab) {
    view = TAB_IDS.indexOf(spaceTab) > -1 ? spaceTab : 'overview';
    return '<section class="page sp-page">' +
      '<div class="sp-head">' +
        '<div class="sp-head__main">' +
          '<span class="eyebrow">Space · 个人空间</span>' +
          '<h1>我的空间</h1>' +
          '<p>收集、笔记、创作、待办与剪藏都在这里 —— 数据只存在这台设备的浏览器里，不进公开站点。</p>' +
        '</div>' +
        '<div class="sp-head__side">' +
          '<span class="sp-pill">🔒 只存本机 · 不进公开站</span>' +
          '<a class="sp-btn" href="#/admin/space" title="导出 / 导入 / 快照恢复私人数据">🗄 数据备份</a>' +
        '</div>' +
      '</div>' +
      '<nav class="sp-tabs" aria-label="个人空间分类">' + TABS.map(function (t) {
        var n = tabCount(t[0]);
        return '<a class="sp-tab' + (t[0] === view ? ' is-active' : '') + '" data-sp-tab="' + t[0] + '" href="#/space/' + t[0] + '">' +
          '<span>' + t[2] + '</span>' + t[1] +
          '<em class="sp-tab__n"' + (n ? '' : ' hidden') + '>' + (n > 99 ? '99+' : n) + '</em></a>';
      }).join('') + '</nav>' +
      '<div class="sp-body" id="spBody">' + tabHtml() + '</div>' +
      '</section>';
  }

  function tabHtml() {
    if (!DB.isReady()) {
      return '<div class="sp-card sp-wait">数据层还没就绪（IndexedDB 初始化中或不可用）… <button class="sp-btn" type="button" data-sp-act="retry">重试</button></div>';
    }
    if (view === 'inbox') return inboxHtml();
    if (view === 'notes') return notesHtml();
    if (view === 'write') return writeHtml();
    if (view === 'todos') return todosHtml();
    if (view === 'clips') return clipsHtml();
    if (view === 'timeline') return timelineHtml();
    if (view === 'tags') return tagsHtml();
    return overviewHtml();
  }

  /* =====================================================================
     总览（工作台）
     ===================================================================== */
  /* v230：没有本机自定义过（space.layout）时，默认顺序 / 显隐取后台
     「站点信息 → 我的空间」那份（XYStore.get().spaceWidgets，默认快速记录第一）；
     本机一旦在「组件自定义」里调过，就仍听本机的（每台设备可各自覆盖） */
  function defaultWidgets() {
    var list = null;
    try { if (window.XYStore && window.XYStore.get) list = window.XYStore.get().spaceWidgets; } catch (e) {}
    if (Array.isArray(list) && list.length) {
      return list.filter(function (w) { return w && WIDGETS.some(function (x) { return x[0] === w.id; }); })
        .map(function (w) { return { id: w.id, on: w.on !== false }; });
    }
    return LAYOUT_SETS.default.map(function (id) { return { id: id, on: true }; });
  }
  function layoutCfg() {
    var cfg = DB.getSetting('space.layout', null);
    if (!cfg || !Array.isArray(cfg.widgets)) {
      cfg = { preset: 'default', widgets: defaultWidgets() };
    }
    /* 把后来新增的组件补到末尾，老配置不丢组件 */
    WIDGETS.forEach(function (w) {
      if (!cfg.widgets.some(function (x) { return x.id === w[0]; })) cfg.widgets.push({ id: w[0], on: false });
    });
    return cfg;
  }
  function saveLayout(cfg) { DB.setSetting('space.layout', cfg); }

  function todayTodos() {
    var t = todayStr();
    return DB.all('todos').filter(function (r) { return !r.done && (!r.due || r.due <= t); })
      .sort(function (a, b) { return (b.pri | 0) - (a.pri | 0) || (a.at || a.createdAt) - (b.at || b.createdAt); });
  }
  function recentItems(n) {
    var out = [];
    ['inbox', 'notes', 'todos', 'readingList'].forEach(function (store) {
      DB.all(store).forEach(function (r) {
        out.push({ store: store, rec: r, at: r.updatedAt || r.createdAt });
      });
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out.slice(0, n || 6);
  }
  function storeMeta(store) {
    if (store === 'inbox') return { tab: 'inbox', label: '收集箱', icon: '📥' };
    if (store === 'notes') return { tab: 'notes', label: '笔记', icon: '📝' };
    if (store === 'todos') return { tab: 'todos', label: '待办', icon: '✅' };
    if (store === 'readingList') return { tab: 'clips', label: '剪藏', icon: '✂️' };
    return { tab: 'overview', label: store, icon: '•' };
  }
  function recTitle(store, r) {
    if (clean(r.title)) return clean(r.title);
    if (store === 'inbox') return clean(r.content).slice(0, 36) || '（空）';
    if (store === 'readingList') return clean(r.url) || '（未命名剪藏）';
    return clean(r.content).slice(0, 36) || '（空）';
  }
  function commonSites() {
    var visits = {};
    try { visits = JSON.parse(localStorage.getItem('xingyu.visit.v1') || '{}') || {}; } catch (e) {}
    var arr = Object.keys(visits).map(function (k) { return visits[k]; })
      .filter(function (v) { return v && v.u && v.n && String(v.u).charAt(0) !== '#'; });
    arr.sort(function (a, b) { return (b.c || 0) - (a.c || 0) || (b.t || 0) - (a.t || 0); });
    return arr.slice(0, 6);
  }

  function widgetHtml(id) {
    var t = todayStr();
    if (id === 'date') {
      var now = Date.now(), d = new Date(now);
      return '<div class="sp-widget sp-w-date"><div class="sp-wk" id="spWk">' + weekday(now) + '</div>' +
        '<div class="sp-clock" id="spClock">' + hms(now) + '</div>' +
        '<div class="sp-date" id="spDate">' + d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日</div>' +
        '<div class="sp-hint" id="spHint" title="每天换一句">' + esc(dailyHint(now)) + '</div></div>';
    }
    if (id === 'quick') {
      return '<div class="sp-widget sp-w-quick"><h3>✍️ 快速记录</h3>' +
        '<textarea id="spQuick" rows="3" placeholder="想到什么就先记下来… 可以贴链接、写一句、粘一段代码"></textarea>' +
        '<div class="sp-row"><button class="sp-btn sp-btn--pri" type="button" data-sp-act="quick-save" data-kind="inbox">收进收集箱</button>' +
        '<button class="sp-btn" type="button" data-sp-act="quick-save" data-kind="note">存为笔记</button>' +
        '<button class="sp-btn" type="button" data-sp-act="quick-save" data-kind="idea">存为灵感</button></div></div>';
    }
    if (id === 'today') {
      var list = todayTodos();
      return '<div class="sp-widget sp-w-today"><h3>✅ 今日待办 <em>' + list.length + ' 条</em></h3>' +
        (list.length ? '<ul class="sp-mini-todos">' + list.slice(0, 8).map(function (x) {
          var over = x.due && x.due < t;
          return '<li><button class="sp-ck" type="button" data-sp-act="todo-toggle" data-id="' + esc(x.id) + '" aria-label="完成"></button>' +
            '<span>' + esc(x.title) + '</span>' + (over ? '<i class="sp-badge sp-badge--warn">逾期 ' + esc(x.due.slice(5)) + '</i>' : '') + '</li>';
        }).join('') + '</ul>' + (list.length > 8 ? '<p class="sp-hint">还有 ' + (list.length - 8) + ' 条，去待办页看</p>' : '') +
          '<a class="sp-more" href="#/space/todos">打开待办 →</a>'
          : '<p class="sp-hint">今天没有到期的待办，轻松一下。</p><a class="sp-more" href="#/space/todos">去待办页添加 →</a>') +
        '</div>';
    }
    if (id === 'stats') {
      var inboxN = DB.all('inbox').filter(function (r) { return (r.status || 'new') === 'new'; }).length;
      var notesN = DB.all('notes').length;
      var clipsN = DB.all('readingList').filter(function (r) { return r.status !== 'done'; }).length;
      var doneToday = DB.all('todos').filter(function (r) { return r.done && r.doneAt && ymd(r.doneAt) === t; }).length;
      var weekAgo = Date.now() - 7 * 86400000, newWeek = 0;
      ['inbox', 'notes', 'todos', 'readingList'].forEach(function (store) {
        newWeek += DB.all(store).filter(function (r) { return (r.createdAt || 0) >= weekAgo; }).length;
      });
      function st(n, l, tab) {
        return '<a class="sp-stat" href="#/space/' + tab + '"><b>' + n + '</b><span>' + l + '</span></a>';
      }
      return '<div class="sp-widget sp-w-stats"><h3>📊 今日统计</h3><div class="sp-stats">' +
        st(inboxN, '待整理', 'inbox') + st(notesN, '笔记', 'notes') + st(doneToday, '今日完成', 'todos') + st(clipsN, '未读剪藏', 'clips') +
        '</div><p class="sp-hint">近 7 天新增 ' + newWeek + ' 条</p></div>';
    }
    if (id === 'recent') {
      var rl = recentItems(6);
      return '<div class="sp-widget sp-w-recent"><h3>🕐 最近新增</h3>' +
        (rl.length ? '<ul class="sp-recent">' + rl.map(function (it) {
          var m = storeMeta(it.store);
          return '<li><a href="#/space/' + m.tab + '"><i>' + m.icon + '</i><span>' + esc(recTitle(it.store, it.rec)) + '</span>' +
            '<em>' + m.label + '</em></a></li>';
        }).join('') + '</ul>' : '<p class="sp-hint">还没有内容。点上面「快速记录」记一条试试。</p>') + '</div>';
    }
    if (id === 'common') {
      var cs = commonSites();
      return '<div class="sp-widget sp-w-common"><h3>🧭 常用网站</h3>' +
        (cs.length ? '<div class="sp-sites">' + cs.map(function (v) {
          return '<a href="' + esc(v.u) + '" target="_blank" rel="noopener"><b>' + esc(v.n) + '</b><em>' + esc(hostOf(v.u)) + '</em></a>';
        }).join('') + '</div>' : '<p class="sp-hint">导航页多点几个站，这里会自动记住最常去的。</p>') + '</div>';
    }
    if (id === 'activity') {
      var ev = buildEvents('7').slice(0, 6);
      return '<div class="sp-widget sp-w-activity"><h3>📌 近期活动</h3>' +
        (ev.length ? '<ul class="sp-recent">' + ev.map(function (e) {
          return '<li><a href="#/space/' + e.tab + '"><i>' + e.icon + '</i><span>' + esc(e.text) + '</span><em>' + esc(ymd(e.at).slice(5)) + '</em></a></li>';
        }).join('') + '</ul>' : '<p class="sp-hint">这一周还没有活动记录。</p>') + '</div>';
    }
    return '';
  }

  function overviewHtml() {
    var cfg = layoutCfg();
    var on = cfg.widgets.filter(function (w) { return w.on !== false; });
    var grid = on.map(function (w) {
      var html = widgetHtml(w.id);
      if (!html) return '';
      return '<div class="sp-widget-wrap sp-widget-wrap--' + w.id + '">' + html + '</div>';
    }).join('');
    var total = DB.all('inbox').length + DB.all('notes').length + DB.all('todos').length + DB.all('readingList').length;
    var setHtml = '<div class="sp-card sp-layout">' +
      '<div class="sp-row sp-row--wrap"><b>布局预设：</b>' +
      Object.keys(LAYOUT_SETS).map(function (k) {
        var names = { default: '默认', work: '工作', life: '生活', read: '阅读' };
        return '<button class="sp-chip' + (cfg.preset === k ? ' is-on' : '') + '" type="button" data-sp-act="ov-preset" data-p="' + k + '">' + names[k] + '</button>';
      }).join('') + '</div>' +
      '<div class="sp-row sp-row--wrap" style="margin-top:10px"><b>显示与排序：</b></div>' +
      '<div class="sp-wlist">' + cfg.widgets.map(function (w, i) {
        var label = (WIDGETS.filter(function (x) { return x[0] === w.id; })[0] || ['', w.id])[1];
        return '<div class="sp-witem"><label><input type="checkbox" ' + (w.on !== false ? 'checked' : '') +
          ' data-sp-act="ov-won" data-w="' + w.id + '" /> ' + esc(label) + '</label>' +
          '<span><button class="sp-mini" type="button" data-sp-act="ov-wmove" data-i="' + i + '" data-d="-1" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
          '<button class="sp-mini" type="button" data-sp-act="ov-wmove" data-i="' + i + '" data-d="1" ' + (i === cfg.widgets.length - 1 ? 'disabled' : '') + '>↓</button></span></div>';
      }).join('') + '</div>' +
      '<p class="sp-hint">组件开关与顺序只保存在本机。四种预设只是不同的组件组合，随时可切。</p></div>';
    return '<div class="sp-ov-bar">' +
        '<div class="sp-ov-bar__lead"><b>🧰 今日概览</b><span class="sp-ov-bar__sum">共 ' + total + ' 条内容 · 改动自动存在这台设备</span></div>' +
        '<div class="sp-ov-bar__ops"><button class="sp-btn' + (ui.overview.layout ? ' is-on' : '') +
          '" type="button" data-sp-act="ov-layout">⚙️ 组件自定义</button></div>' +
      '</div>' +
      (ui.overview.layout ? setHtml : '') +
      (grid ? '<div class="sp-grid" data-preset="' + esc(cfg.preset || '') + '">' + grid + '</div>' :
        emptyBox('🧰', '组件都关掉了', '点右上角「组件自定义」把想看的打开。'));
  }

  /* =====================================================================
     收集箱
     ===================================================================== */
  function inboxFiltered() {
    var f = ui.inbox;
    return DB.all('inbox').filter(function (r) {
      if (f.status !== 'all' && (r.status || 'new') !== f.status) return false;
      if (f.kind !== 'all' && (r.kind || 'text') !== f.kind) return false;
      if (f.tag && (r.tags || []).indexOf(f.tag) < 0) return false;
      if (f.q && !matchText([r.title, r.content, (r.tags || []).join(' '), r.url].join(' '), f.q)) return false;
      return true;
    }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }
  function storeTags(store) {
    var map = {};
    DB.all(store).forEach(function (r) { (r.tags || []).forEach(function (t) { map[t] = (map[t] || 0) + 1; }); });
    return Object.keys(map).sort(function (a, b) { return map[b] - map[a]; });
  }
  function allCount(store) { return DB.all(store).length; }

  function inboxItemHtml(r) {
    var kind = r.kind || 'text';
    var st = r.status || 'new';
    var editing = ui.inbox.editId === r.id;
    var sel = !!ui.inbox.sel[r.id];
    var body = '';
    if (editing) {
      body = '<div class="sp-edit" data-edit-id="' + esc(r.id) + '">' +
        '<div class="sp-row sp-row--wrap"><select data-f="kind">' + Object.keys(INBOX_KINDS).map(function (k) {
          return '<option value="' + k + '"' + (k === kind ? ' selected' : '') + '>' + INBOX_KINDS[k] + '</option>';
        }).join('') + '</select>' +
        '<input type="text" data-f="title" placeholder="标题（可留空）" value="' + esc(r.title || '') + '" />' +
        '<input type="text" data-f="url" placeholder="链接（可留空）" value="' + esc(r.url || '') + '" />' +
        '<input type="text" data-f="tags" placeholder="标签，逗号分隔" value="' + esc((r.tags || []).join(', ')) + '" /></div>' +
        '<textarea data-f="content" rows="4" placeholder="正文">' + esc(r.content || '') + '</textarea>' +
        '<div class="sp-row"><button class="sp-btn sp-btn--pri" type="button" data-sp-act="inbox-save" data-id="' + esc(r.id) + '">保存</button>' +
        '<button class="sp-btn" type="button" data-sp-act="inbox-cancel">取消</button>' +
        (st === 'done' ? '' : '<button class="sp-btn" type="button" data-sp-act="inbox-status" data-id="' + esc(r.id) + '" data-v="done">标记已整理</button>') +
        '</div></div>';
    } else {
      body = (r.img ? '<div class="sp-thumb"><img src="' + esc(attachUrl(r.img)) + '" alt="图片" data-sp-act="zoom" /></div>' : '') +
        (r.content ? '<p class="sp-text">' + esc(r.content) + '</p>' : '') +
        (r.url ? '<a class="sp-url" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.url) + '</a>' : '') +
        '<div class="sp-row sp-row--wrap"><button class="sp-btn sp-btn--pri" type="button" data-sp-act="inbox-to" data-id="' + esc(r.id) + '" data-to="note">→ 笔记</button>' +
        '<button class="sp-btn" type="button" data-sp-act="inbox-to" data-id="' + esc(r.id) + '" data-to="todo">→ 待办</button>' +
        '<button class="sp-btn" type="button" data-sp-act="inbox-to" data-id="' + esc(r.id) + '" data-to="clip">→ 剪藏</button>' +
        '<button class="sp-btn" type="button" data-sp-act="inbox-to" data-id="' + esc(r.id) + '" data-to="article">→ 文章</button>' +
        '<button class="sp-btn sp-btn--ghost" type="button" data-sp-act="inbox-edit" data-id="' + esc(r.id) + '">编辑</button>' +
        (st === 'new' ? '' : '<button class="sp-btn sp-btn--ghost" type="button" data-sp-act="inbox-status" data-id="' + esc(r.id) + '" data-v="new">退回未整理</button>') +
        '<button class="sp-btn sp-btn--danger" type="button" data-sp-act="inbox-del" data-id="' + esc(r.id) + '">删除</button></div>';
    }
    return '<article class="sp-item' + (sel ? ' is-sel' : '') + '" data-sp-id="' + esc(r.id) + '">' +
      '<div class="sp-item__head"><label class="sp-check"><input type="checkbox"' + (sel ? ' checked' : '') + ' data-sp-sel="' + esc(r.id) + '" /></label>' +
        '<span class="sp-badge">' + (INBOX_KINDS[kind] || '文本') + '</span>' +
        '<b class="sp-item__title">' + esc(r.title || clean(r.content).slice(0, 30) || INBOX_KINDS[kind] || '未命名') + '</b>' +
        '<span class="sp-badge' + (st === 'new' ? ' sp-badge--hot' : '') + '">' + (INBOX_STATUS[st] || st) + '</span>' +
        '<time>' + fmtTime(r.createdAt) + '</time></div>' +
      body +
      ((r.tags || []).length ? '<div class="sp-tags">' + tagChips(r.tags) + '</div>' : '') +
      (r.convertedTo ? '<p class="sp-hint">已转为' + esc(KINDS[r.convertedTo] || (r.convertedTo === 'todo' ? '待办' : r.convertedTo === 'clip' ? '剪藏' : r.convertedTo)) + '</p>' : '') +
      '</article>';
  }

  function inboxHtml() {
    var f = ui.inbox;
    var list = inboxFiltered();
    var tags = storeTags('inbox');
    var nNew = DB.all('inbox').filter(function (r) { return (r.status || 'new') === 'new'; }).length;
    var selIds = Object.keys(f.sel).filter(function (k) { return f.sel[k]; });
    return '<div class="sp-card">' +
      '<div class="sp-quickadd sp-inbox-form">' +
        '<textarea id="spInboxText" rows="3" placeholder="收集任何东西：一句话、一个链接、一段代码…"></textarea>' +
        (f.pendingImg ? '<div class="sp-pending"><img src="' + esc(attachUrl(f.pendingImg)) + '" alt="待收集图片" /><button class="sp-mini" type="button" data-sp-act="inbox-clear-img">移除</button></div>' : '') +
        '<div class="sp-row sp-row--wrap">' +
          '<select id="spInboxKind"><option value="auto">自动识别</option>' + Object.keys(INBOX_KINDS).map(function (k) {
            return '<option value="' + k + '">' + INBOX_KINDS[k] + '</option>';
          }).join('') + '</select>' +
          '<input id="spInboxTitle" type="text" placeholder="标题（可选）" />' +
          '<input id="spInboxTags" type="text" placeholder="标签，逗号分隔" />' +
          '<button class="sp-btn" type="button" data-sp-act="inbox-file-btn">🖼 加图片</button>' +
          '<input type="file" id="spInboxFile" accept="image/*" hidden />' +
          '<button class="sp-btn sp-btn--pri" type="button" data-sp-act="inbox-add">📥 收集</button>' +
        '</div>' +
      '</div>' +
      '<div class="sp-filters">' +
        ['new', 'done', 'archived', 'all'].map(function (s) {
          var label = s === 'all' ? '全部' : INBOX_STATUS[s];
          return '<button class="sp-chip' + (f.status === s ? ' is-on' : '') + '" type="button" data-sp-act="inbox-f" data-k="status" data-v="' + s + '">' +
            label + (s === 'new' ? ' ' + nNew : '') + '</button>';
        }).join('') +
        '<select data-sp-act="inbox-fkind" data-k="kind">' + '<option value="all">全部类型</option>' +
          Object.keys(INBOX_KINDS).map(function (k) { return '<option value="' + k + '"' + (f.kind === k ? ' selected' : '') + '>' + INBOX_KINDS[k] + '</option>'; }).join('') + '</select>' +
        '<input class="sp-search" id="spInboxQ" type="search" placeholder="搜收集箱（支持拼音首字母）" value="' + esc(f.q) + '" data-sp-q="inbox" />' +
        (f.tag ? '<button class="sp-chip is-on" type="button" data-sp-act="inbox-f" data-k="tag" data-v="">#' + esc(f.tag) + ' ✕</button>' : '') +
      '</div>' +
      (tags.length && !f.tag ? '<div class="sp-tags sp-tags--bar">' + tags.map(function (t) {
        return '<span class="sp-tag" data-sp-act="inbox-f" data-k="tag" data-v="' + esc(t) + '">#' + esc(t) + '</span>';
      }).join('') + '</div>' : '') +
      (selIds.length ? '<div class="sp-batch"><b>已选 ' + selIds.length + ' 条</b>' +
        '<button class="sp-btn" type="button" data-sp-act="inbox-batch" data-v="done">标记已整理</button>' +
        '<button class="sp-btn" type="button" data-sp-act="inbox-batch" data-v="archived">归档</button>' +
        '<button class="sp-btn sp-btn--danger" type="button" data-sp-act="inbox-batch" data-v="delete">删除</button>' +
        '<button class="sp-btn sp-btn--ghost" type="button" data-sp-act="inbox-batch" data-v="clear">清除选择</button></div>' : '') +
      '</div>' +
      (list.length ? '<div class="sp-list">' + list.map(inboxItemHtml).join('') + '</div>' :
        emptyBox('📥', '这里还是空的', f.q || f.tag || f.kind !== 'all' || f.status !== 'new' ? '换个筛选条件看看。' : '把想到的、看到的先丢进来，回头再分类。'));
  }

  function legacyFromInboxKind(kind) {
    /* “灵感”走 notes 的 kind=idea，“文章”走 kind=article */
    if (kind === 'article') return 'article';
    return 'note';
  }
  function guessInboxTitle(rec) {
    if (clean(rec.title)) return clean(rec.title).slice(0, 80);
    if (rec.url) { var h = hostOf(rec.url); if (h) return h + (clean(rec.content) ? ' · ' + clean(rec.content).slice(0, 20) : ''); }
    return clean(rec.content).slice(0, 40) || '未命名';
  }

  /* =====================================================================
     笔记
     ===================================================================== */
  function notesFiltered() {
    var f = ui.notes;
    return DB.all('notes').filter(function (r) {
      if (f.kind !== 'all' && (r.kind || 'note') !== f.kind) return false;
      if (f.tag && (r.tags || []).indexOf(f.tag) < 0) return false;
      if (f.q && !matchText([r.title, r.content, (r.tags || []).join(' ')].join(' '), f.q)) return false;
      return true;
    }).sort(function (a, b) {
      return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }
  function createNote(kind, fields) {
    return DB.put('notes', Object.assign({
      type: 'note', kind: kind || 'note', title: '', content: '', tags: [], pinned: false
    }, fields || {}));
  }
  function notesItemHtml(r) {
    var kind = r.kind || 'note';
    var excerpt = clean(r.content).slice(0, 140);
    return '<article class="sp-item" data-sp-id="' + esc(r.id) + '">' +
      '<div class="sp-item__head"><span class="sp-badge">' + (KINDS[kind] || '笔记') + '</span>' +
      (r.pinned ? '<span class="sp-badge sp-badge--hot">置顶</span>' : '') +
      '<b class="sp-item__title">' + esc(r.title || excerpt.slice(0, 30) || '未命名笔记') + '</b>' +
      '<time>' + fmtTime(r.updatedAt || r.createdAt) + '</time></div>' +
      (excerpt ? '<p class="sp-text">' + esc(excerpt) + (clean(r.content).length > 140 ? '…' : '') + '</p>' : '') +
      ((r.tags || []).length ? '<div class="sp-tags">' + tagChips(r.tags) + '</div>' : '') +
      '<div class="sp-row sp-row--wrap"><button class="sp-btn sp-btn--pri" type="button" data-sp-act="notes-open" data-id="' + esc(r.id) + '">编辑</button>' +
      (kind !== 'article' ? '<button class="sp-btn" type="button" data-sp-act="notes-art" data-id="' + esc(r.id) + '">转为文章</button>' : '') +
      '<button class="sp-btn sp-btn--danger" type="button" data-sp-act="notes-del" data-id="' + esc(r.id) + '">删除</button></div></article>';
  }
  function notesHtml() {
    var f = ui.notes;
    var list = notesFiltered();
    var tags = storeTags('notes');
    return '<div class="sp-card"><div class="sp-filters">' +
        ['all', 'note', 'idea', 'excerpt', 'article'].map(function (k) {
          return '<button class="sp-chip' + (f.kind === k ? ' is-on' : '') + '" type="button" data-sp-act="notes-f" data-k="kind" data-v="' + k + '">' +
            (k === 'all' ? '全部' : KINDS[k]) + '</button>';
        }).join('') +
        '<input class="sp-search" id="spNotesQ" type="search" placeholder="搜标题 / 正文 / 标签" value="' + esc(f.q) + '" data-sp-q="notes" />' +
        '<button class="sp-btn sp-btn--pri" type="button" data-sp-act="notes-new">＋ 新建笔记</button>' +
      '</div>' +
      (f.tag ? '<div class="sp-row" style="margin-top:8px"><button class="sp-chip is-on" type="button" data-sp-act="notes-f" data-k="tag" data-v="">#' + esc(f.tag) + ' ✕</button></div>' : '') +
      (tags.length ? '<div class="sp-tags sp-tags--bar">' + tags.map(function (t) {
        return '<span class="sp-tag" data-sp-act="notes-f" data-k="tag" data-v="' + esc(t) + '">#' + esc(t) + '</span>';
      }).join('') + '</div>' : '') +
    '</div>' +
      (list.length ? '<div class="sp-list">' + list.map(notesItemHtml).join('') + '</div>' :
        emptyBox('📝', '还没有笔记', '写一条，或者从收集箱把一条转成笔记。'));
  }

  /* =====================================================================
     创作中心
     ===================================================================== */
  function ensureWrite() {
    var cur = ui.write.curId ? DB.get('notes', ui.write.curId) : null;
    if (!cur || cur.deletedAt) {
      var list = DB.all('notes').sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      cur = list.length ? list[0] : createNote('note');
      ui.write.curId = cur.id;
    }
    return cur;
  }
  function renderMd(src) {
    var s = String(src || '').replace(/xy-att:([A-Za-z0-9\-]+)/g, function (m, id) {
      var u = DB.attUrl(id);
      return u || '';
    });
    if (MD && MD.render) {
      try { return MD.render(s); } catch (e) {}
    }
    return '<pre>' + esc(src) + '</pre>';
  }
  function writeStats(r) {
    var chars = (r.content || '').length;
    return chars + ' 字 · 更新于 ' + hm(r.updatedAt || r.createdAt);
  }
  function writeHtml() {
    var cur = ensureWrite();
    var notes = DB.all('notes').sort(function (a, b) {
      return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return '<div class="sp-write">' +
      '<aside class="sp-write__side"><div class="sp-row"><b>笔记 / 草稿</b><button class="sp-btn sp-btn--pri sp-mini-btn" type="button" data-sp-act="write-new">＋ 新建</button></div>' +
        '<div class="sp-write__list">' + notes.map(function (r) {
          return '<button class="sp-write__item' + (r.id === cur.id ? ' is-on' : '') + '" type="button" data-sp-act="write-open" data-id="' + esc(r.id) + '">' +
            '<b>' + esc(r.title || clean(r.content).slice(0, 22) || '未命名') + '</b>' +
            '<span>' + (KINDS[r.kind || 'note'] || '笔记') + ' · ' + fmtTime(r.updatedAt || r.createdAt) + '</span></button>';
        }).join('') + '</div></aside>' +
      '<div class="sp-write__main">' +
        '<input class="sp-write__title" id="spWriteTitle" type="text" maxlength="120" placeholder="标题…" value="' + esc(cur.title || '') + '" />' +
        '<div class="sp-row sp-row--wrap sp-write__meta">' +
          '<select id="spWriteKind">' + Object.keys(KINDS).map(function (k) {
            return '<option value="' + k + '"' + ((cur.kind || 'note') === k ? ' selected' : '') + '>' + KINDS[k] + '</option>';
          }).join('') + '</select>' +
          '<input id="spWriteTags" type="text" placeholder="标签，逗号分隔" value="' + esc((cur.tags || []).join(', ')) + '" />' +
          '<label class="sp-checkline"><input type="checkbox" id="spWritePin"' + (cur.pinned ? ' checked' : '') + ' /> 置顶</label>' +
          '<span class="sp-hint" id="spWriteState">已保存</span>' +
        '</div>' +
        '<div class="sp-row sp-row--wrap">' +
          '<button class="sp-btn sp-btn--pri" type="button" data-sp-act="write-save">💾 保存</button>' +
          '<button class="sp-btn" type="button" data-sp-act="write-art">转为文章</button>' +
          '<button class="sp-btn" type="button" data-sp-act="write-md">⬇ 导出 Markdown</button>' +
          '<button class="sp-btn" type="button" data-sp-act="write-json">⬇ 导出 JSON</button>' +
          '<button class="sp-btn sp-btn--ghost" type="button" data-sp-act="write-copy">复制 Markdown</button>' +
          '<button class="sp-btn sp-btn--danger" type="button" data-sp-act="write-del" data-id="' + esc(cur.id) + '">删除</button>' +
        '</div>' +
        '<div class="sp-write__cols">' +
          '<div class="sp-write__pane"><div class="sp-pane-h">Markdown 编辑 <em>支持粘贴 / 拖入图片，自动保存</em></div>' +
            '<textarea id="spWriteBody" class="sp-write__body" spellcheck="false" placeholder="开始写点什么… Markdown 语法会实时预览在右边">' + esc(cur.content || '') + '</textarea>' +
            '<input type="file" id="spWriteFile" accept="image/*" hidden /></div>' +
          '<div class="sp-write__pane"><div class="sp-pane-h">实时预览</div>' +
            '<div class="sp-preview md" id="spWritePrev">' + renderMd(cur.content || '') + '</div></div>' +
        '</div>' +
        '<div class="sp-row sp-row--wrap sp-hint">类型转换：灵感 → 笔记 → 文章。<code>xy-att:…</code> 是本机图片引用，导出 Markdown 时会自动换成内联图。' +
          ' <button class="sp-linkbtn" type="button" data-sp-act="write-img">插入图片</button></div>' +
      '</div></div>';
  }
  function insertAtCursor(ta, text) {
    var s = ta.selectionStart || 0, e = ta.selectionEnd || 0;
    ta.value = ta.value.slice(0, s) + text + ta.value.slice(e);
    ta.selectionStart = ta.selectionEnd = s + text.length;
    try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (err) {}
  }
  function saveWrite(force) {
    var titleEl = document.getElementById('spWriteTitle');
    var bodyEl = document.getElementById('spWriteBody');
    if (!titleEl || !bodyEl || !ui.write.curId) return false;
    clearTimeout(saveTimer); saveTimer = null;
    var rec = DB.get('notes', ui.write.curId);
    if (!rec) return false;
    var kindEl = document.getElementById('spWriteKind');
    var tagsEl = document.getElementById('spWriteTags');
    var pinEl = document.getElementById('spWritePin');
    var patch = {
      title: titleEl.value.trim(),
      content: bodyEl.value,
      tags: normTags(tagsEl ? tagsEl.value : ''),
      kind: kindEl ? kindEl.value : (rec.kind || 'note'),
      pinned: pinEl ? !!pinEl.checked : !!rec.pinned
    };
    var changed = patch.title !== (rec.title || '') || patch.content !== (rec.content || '') ||
      JSON.stringify(patch.tags) !== JSON.stringify(rec.tags || []) ||
      patch.kind !== (rec.kind || 'note') || patch.pinned !== !!rec.pinned;
    if (changed || force) {
      DB.put('notes', Object.assign({}, rec, patch));
    }
    var st = document.getElementById('spWriteState');
    if (st) st.textContent = '已自动保存 ' + hm(Date.now());
    return changed;
  }
  function scheduleSave() {
    var st = document.getElementById('spWriteState');
    if (st) st.textContent = '正在输入…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveWrite(); }, 650);
  }
  function updatePreview() {
    var bodyEl = document.getElementById('spWriteBody');
    var prev = document.getElementById('spWritePrev');
    if (bodyEl && prev) prev.innerHTML = renderMd(bodyEl.value);
  }
  function bindWriter() {
    var titleEl = document.getElementById('spWriteTitle');
    var bodyEl = document.getElementById('spWriteBody');
    if (!titleEl || !bodyEl) return;
    var tagsEl = document.getElementById('spWriteTags');
    var kindEl = document.getElementById('spWriteKind');
    var pinEl = document.getElementById('spWritePin');
    var fileEl = document.getElementById('spWriteFile');
    [titleEl, bodyEl].forEach(function (el) {
      el.addEventListener('input', function () { scheduleSave(); if (el === bodyEl) updatePreview(); });
    });
    if (tagsEl) tagsEl.addEventListener('input', scheduleSave);
    if (kindEl) kindEl.addEventListener('change', function () { saveWrite(); });
    if (pinEl) pinEl.addEventListener('change', function () { saveWrite(); });
    function addImageFile(file) {
      if (!file) return;
      compressImage(file, function (url, name, mime) {
        if (!url) { toast('图片读取失败'); return; }
        var id = DB.saveAttachment(url, name, mime);
        insertAtCursor(bodyEl, '\n![图片](xy-att:' + id + ')\n');
        scheduleSave();
        toast('已插入图片');
      });
    }
    bodyEl.addEventListener('paste', function (e) {
      var cd = e.clipboardData; if (!cd) return;
      var items = cd.items || [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image/') === 0) {
          var f = items[i].getAsFile();
          if (f) { e.preventDefault(); addImageFile(f); return; }
        }
      }
    });
    bodyEl.addEventListener('dragover', function (e) { e.preventDefault(); });
    bodyEl.addEventListener('drop', function (e) {
      var dt = e.dataTransfer; if (!dt || !dt.files || !dt.files.length) return;
      var f = dt.files[0];
      e.preventDefault();
      if (f.type && f.type.indexOf('image/') === 0) { addImageFile(f); return; }
      if (/\.(md|txt|markdown)$/i.test(f.name)) {
        var rd = new FileReader();
        rd.onload = function () { insertAtCursor(bodyEl, String(rd.result)); scheduleSave(); toast('已导入「' + f.name + '」'); };
        rd.readAsText(f, 'utf-8');
      }
    });
    if (fileEl) fileEl.addEventListener('change', function () {
      if (fileEl.files && fileEl.files[0]) addImageFile(fileEl.files[0]);
    });
  }
  function exportMdText() {
    var bodyEl = document.getElementById('spWriteBody');
    var src = bodyEl ? bodyEl.value : '';
    return src.replace(/xy-att:([A-Za-z0-9\-]+)/g, function (m, id) { return DB.attUrl(id) || m; });
  }
  function safeFileName(s) { return String(s || '未命名').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || '未命名'; }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制'); }, function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('已复制'); } catch (e) { toast('复制失败'); }
    document.body.removeChild(ta);
  }

  /* =====================================================================
     待办
     ===================================================================== */
  function todosFiltered() {
    var f = ui.todos;
    var t = todayStr();
    return DB.all('todos').filter(function (r) {
      if (f.filter === 'open' && r.done) return false;
      if (f.filter === 'done' && !r.done) return false;
      if (f.filter === 'today' && !(r.due && r.due <= t && !r.done)) return false;
      if (f.tag && (r.tags || []).indexOf(f.tag) < 0) return false;
      if (f.q && !matchText([r.title, r.notes, (r.tags || []).join(' ')].join(' '), f.q)) return false;
      return true;
    }).sort(function (a, b) {
      if (!!a.done !== !!b.done) return a.done ? 1 : -1;
      if (!!a.done) return (b.doneAt || 0) - (a.doneAt || 0);
      return (b.pri | 0) - (a.pri | 0) ||
        (!a.due ? 1 : 0) - (!b.due ? 1 : 0) ||
        String(a.due || '').localeCompare(String(b.due || '')) ||
        (b.createdAt || 0) - (a.createdAt || 0);
    });
  }
  function priLabel(p) { return p === 2 ? '紧急' : (p === 1 ? '重要' : ''); }
  function dueLabel(d) {
    if (!d) return '';
    var t = todayStr();
    if (d === t) return '今天';
    var diff = Math.round((new Date(d + 'T12:00:00') - new Date(t + 'T12:00:00')) / 86400000);
    if (diff === 1) return '明天';
    if (diff === -1) return '逾期 1 天';
    if (diff < -1) return '逾期 ' + (-diff) + ' 天';
    if (diff > 1 && diff <= 6) return diff + ' 天后';
    return d.slice(5);
  }
  function todoItemHtml(r) {
    var editing = ui.todos.editId === r.id;
    var over = !r.done && r.due && r.due < todayStr();
    if (editing) {
      return '<div class="sp-item sp-edit" data-edit-id="' + esc(r.id) + '">' +
        '<input type="text" data-f="title" value="' + esc(r.title || '') + '" placeholder="待办内容" />' +
        '<div class="sp-row sp-row--wrap"><input type="date" data-f="due" value="' + esc(r.due || '') + '" />' +
        '<select data-f="pri"><option value="0"' + (!r.pri ? ' selected' : '') + '>普通</option><option value="1"' + (r.pri === 1 ? ' selected' : '') + '>重要</option><option value="2"' + (r.pri === 2 ? ' selected' : '') + '>紧急</option></select>' +
        '<input type="text" data-f="tags" value="' + esc((r.tags || []).join(', ')) + '" placeholder="标签" /></div>' +
        '<textarea data-f="notes" rows="2" placeholder="备注">' + esc(r.notes || r.content || '') + '</textarea>' +
        '<div class="sp-row"><button class="sp-btn sp-btn--pri" type="button" data-sp-act="todo-save" data-id="' + esc(r.id) + '">保存</button>' +
        '<button class="sp-btn" type="button" data-sp-act="todo-cancel">取消</button></div></div>';
    }
    return '<div class="sp-todo' + (r.done ? ' is-done' : '') + '" data-sp-id="' + esc(r.id) + '">' +
      '<button class="sp-ck' + (r.done ? ' is-on' : '') + '" type="button" data-sp-act="todo-toggle" data-id="' + esc(r.id) + '" aria-label="切换完成"></button>' +
      '<div class="sp-todo__main"><div class="sp-todo__title">' + esc(r.title || '未命名待办') + '</div>' +
        '<div class="sp-todo__meta">' +
          (r.due ? '<span class="sp-badge' + (over ? ' sp-badge--warn' : '') + '">' + esc(dueLabel(r.due)) + ' · ' + esc(r.due) + '</span>' : '') +
          (r.pri ? '<span class="sp-badge' + (r.pri === 2 ? ' sp-badge--warn' : '') + '">' + priLabel(r.pri) + '</span>' : '') +
          ((r.tags || []).length ? tagChips(r.tags) : '') +
        '</div>' +
        ((r.notes || r.content) ? '<p class="sp-text sp-text--sm">' + esc(r.notes || r.content) + '</p>' : '') +
      '</div>' +
      '<div class="sp-todo__ops"><button class="sp-mini" type="button" data-sp-act="todo-edit" data-id="' + esc(r.id) + '">编辑</button>' +
      '<button class="sp-mini" type="button" data-sp-act="todo-del" data-id="' + esc(r.id) + '">删除</button></div></div>';
  }
  function todosHtml() {
    var f = ui.todos;
    var list = todosFiltered();
    var tags = storeTags('todos');
    var groups = { '逾期': [], '今天': [], '以后': [], '无日期': [], '已完成': [] };
    var t = todayStr();
    list.forEach(function (r) {
      if (r.done) { groups['已完成'].push(r); return; }
      if (!r.due) groups['无日期'].push(r);
      else if (r.due < t) groups['逾期'].push(r);
      else if (r.due === t) groups['今天'].push(r);
      else groups['以后'].push(r);
    });
    var nOpen = DB.all('todos').filter(function (r) { return !r.done; }).length;
    var nDone = DB.all('todos').filter(function (r) { return r.done; }).length;
    return '<div class="sp-card sp-todoform">' +
      '<div class="sp-row sp-row--wrap"><input id="spTodoText" type="text" placeholder="添加待办：今天要做什么？" />' +
        '<input id="spTodoDue" type="date" />' +
        '<select id="spTodoPri"><option value="0">普通</option><option value="1">重要</option><option value="2">紧急</option></select>' +
        '<input id="spTodoTags" type="text" placeholder="标签" />' +
        '<button class="sp-btn sp-btn--pri" type="button" data-sp-act="todo-add">＋ 添加</button></div>' +
      '<input id="spTodoNote" type="text" class="sp-full" placeholder="备注（可选，比如几点前、带什么）" />' +
    '</div>' +
    '<div class="sp-card"><div class="sp-filters">' +
      [['open', '未完成 ' + nOpen], ['today', '今天到期'], ['done', '已完成 ' + nDone], ['all', '全部']].map(function (x) {
        return '<button class="sp-chip' + (f.filter === x[0] ? ' is-on' : '') + '" type="button" data-sp-act="todo-f" data-v="' + x[0] + '">' + x[1] + '</button>';
      }).join('') +
      '<input class="sp-search" id="spTodosQ" type="search" placeholder="搜待办" value="' + esc(f.q) + '" data-sp-q="todos" />' +
      (f.filter === 'done' || f.filter === 'all' ? '' : '') + '</div>' +
      (tags.length ? '<div class="sp-tags sp-tags--bar">' + tags.map(function (tg) {
        return '<span class="sp-tag' + (f.tag === tg ? ' is-on' : '') + '" data-sp-act="todo-tag" data-t="' + esc(tg) + '">#' + esc(tg) + '</span>';
      }).join('') + '</div>' : '') +
    '</div>' +
    (list.length ? Object.keys(groups).map(function (g) {
      if (!groups[g].length) return '';
      return '<div class="sp-group"><h4>' + g + ' <em>' + groups[g].length + '</em></h4>' +
        '<div class="sp-card sp-card--tight">' + groups[g].map(todoItemHtml).join('') + '</div></div>';
    }).join('') : emptyBox('✅', '没有符合条件的待办', f.filter === 'open' ? '在上面的输入框加一条吧。' : '换个筛选看看。'));
  }

  /* =====================================================================
     剪藏
     ===================================================================== */
  function clipCover(c) {
    if (!c.cover) return '';
    return /^(https?:|data:)/i.test(c.cover) ? c.cover : attachUrl(c.cover);
  }
  function clipsFiltered() {
    var f = ui.clips;
    return DB.all('readingList').filter(function (r) {
      if (f.status && (r.status || 'unread') !== f.status) return false;
      if (f.tag && (r.tags || []).indexOf(f.tag) < 0) return false;
      if (f.q && !matchText([r.title, r.desc, r.excerpt, r.note, r.url, (r.tags || []).join(' ')].join(' '), f.q)) return false;
      return true;
    }).sort(function (a, b) { return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0); });
  }
  var CLIP_ST = { unread: '未读', reading: '在读', done: '已读' };
  function clipItemHtml(r) {
    var st = r.status || 'unread';
    var editing = ui.clips.editId === r.id;
    if (editing) {
      return '<div class="sp-item sp-edit" data-edit-id="' + esc(r.id) + '">' +
        '<div class="sp-row sp-row--wrap"><input type="text" data-f="title" placeholder="标题" value="' + esc(r.title || '') + '" />' +
        '<input type="text" data-f="url" placeholder="网址" value="' + esc(r.url || '') + '" />' +
        '<input type="text" data-f="tags" placeholder="标签，逗号分隔" value="' + esc((r.tags || []).join(', ')) + '" /></div>' +
        '<textarea data-f="desc" rows="2" placeholder="描述">' + esc(r.desc || '') + '</textarea>' +
        '<textarea data-f="excerpt" rows="3" placeholder="摘录原文（可选）">' + esc(r.excerpt || '') + '</textarea>' +
        '<div class="sp-row"><button class="sp-btn sp-btn--pri" type="button" data-sp-act="clip-save" data-id="' + esc(r.id) + '">保存</button>' +
        '<button class="sp-btn" type="button" data-sp-act="clip-cancel">取消</button></div></div>';
    }
    var cov = clipCover(r);
    return '<article class="sp-item sp-clip" data-sp-id="' + esc(r.id) + '">' +
      (cov ? '<div class="sp-clip__cover"><img src="' + esc(cov) + '" alt="封面" loading="lazy" /></div>' : '') +
      '<div class="sp-clip__body">' +
        '<div class="sp-item__head"><span class="sp-badge' + (st === 'unread' ? ' sp-badge--hot' : '') + '">' + CLIP_ST[st] + '</span>' +
        (r.url ? '<a class="sp-item__title sp-clip__link" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.title || hostOf(r.url) || '未命名剪藏') + '</a>'
               : '<b class="sp-item__title">' + esc(r.title || '未命名剪藏') + '</b>') +
        '<time>' + fmtTime(r.createdAt) + '</time></div>' +
        (r.url ? '<div class="sp-url">' + esc(hostOf(r.url)) + ' · ' + esc(r.url) + '</div>' : '') +
        (r.desc ? '<p class="sp-text">' + esc(r.desc) + '</p>' : '') +
        (r.excerpt ? '<blockquote class="sp-quote">' + esc(r.excerpt) + '</blockquote>' : '') +
        '<div class="sp-row sp-row--wrap"><span class="sp-hint">阅读状态</span><select data-sp-clip-status="' + esc(r.id) + '">' +
          Object.keys(CLIP_ST).map(function (k) { return '<option value="' + k + '"' + (k === st ? ' selected' : '') + '>' + CLIP_ST[k] + '</option>'; }).join('') + '</select>' +
          '<span class="sp-hint">进度 ' + (+r.progress || 0) + '%</span>' +
          '<input class="sp-progress" type="range" min="0" max="100" step="5" value="' + (+r.progress || 0) + '" data-sp-clip-progress="' + esc(r.id) + '" /></div>' +
        '<textarea class="sp-clip__note" data-sp-clip-note="' + esc(r.id) + '" rows="1" placeholder="个人备注…">' + esc(r.note || '') + '</textarea>' +
        ((r.tags || []).length ? '<div class="sp-tags">' + tagChips(r.tags) + '</div>' : '') +
        '<div class="sp-row sp-row--wrap"><button class="sp-btn" type="button" data-sp-act="clip-to-note" data-id="' + esc(r.id) + '">→ 转为笔记</button>' +
        '<button class="sp-btn sp-btn--ghost" type="button" data-sp-act="clip-edit" data-id="' + esc(r.id) + '">编辑</button>' +
        '<button class="sp-btn sp-btn--danger" type="button" data-sp-act="clip-del" data-id="' + esc(r.id) + '">删除</button></div>' +
      '</div></article>';
  }
  function clipsHtml() {
    var f = ui.clips;
    var list = clipsFiltered();
    var tags = storeTags('readingList');
    return '<div class="sp-card">' +
      '<div class="sp-row sp-row--wrap"><input id="spClipUrl" type="text" placeholder="粘贴网址 https://…" />' +
        '<input id="spClipTitle" type="text" placeholder="标题（可留空）" /></div>' +
      '<textarea id="spClipDesc" rows="2" placeholder="一句话描述 / 为什么想留着（可留空）"></textarea>' +
      '<div class="sp-row sp-row--wrap"><input id="spClipExcerpt" type="text" placeholder="摘录原文片段（可留空）" />' +
        '<input id="spClipTags" type="text" placeholder="标签" />' +
        '<button class="sp-btn sp-btn--pri" type="button" data-sp-act="clip-add">✂️ 保存剪藏</button></div>' +
      '<p class="sp-hint">受浏览器跨域限制，网页正文不会自动抓取；标题、描述、摘录需要手动贴一下（后续扩展）。</p>' +
    '</div>' +
    '<div class="sp-card"><div class="sp-filters">' +
      [['', '全部'], ['unread', '未读'], ['reading', '在读'], ['done', '已读']].map(function (x) {
        return '<button class="sp-chip' + (f.status === x[0] ? ' is-on' : '') + '" type="button" data-sp-act="clip-f" data-k="status" data-v="' + x[0] + '">' + x[1] + '</button>';
      }).join('') +
      '<input class="sp-search" id="spClipsQ" type="search" placeholder="搜剪藏" value="' + esc(f.q) + '" data-sp-q="clips" />' +
      (f.tag ? '<button class="sp-chip is-on" type="button" data-sp-act="clip-f" data-k="tag" data-v="">#' + esc(f.tag) + ' ✕</button>' : '') +
    '</div>' +
    (tags.length ? '<div class="sp-tags sp-tags--bar">' + tags.map(function (tg) {
      return '<span class="sp-tag" data-sp-act="clip-f" data-k="tag" data-v="' + esc(tg) + '">#' + esc(tg) + '</span>';
    }).join('') + '</div>' : '') +
    '</div>' +
    (list.length ? '<div class="sp-list">' + list.map(clipItemHtml).join('') + '</div>' :
      emptyBox('✂️', '还没有剪藏', '看到好文章，把链接和一句摘录存进来，回头再读。'));
  }

  /* =====================================================================
     时间线（由各模块时间戳聚合 + 手动记一笔）
     ===================================================================== */
  function buildEvents(range) {
    var out = [];
    var from = 0;
    if (range && range !== 'all') from = Date.now() - (+range) * 86400000;
    function add(store, tab, icon, text, at) {
      if (!at || at < from) return;
      out.push({ store: store, tab: tab, icon: icon, text: text, at: at });
    }
    DB.all('inbox').forEach(function (r) {
      add('inbox', 'inbox', '📥', '收集：' + recTitle('inbox', r), r.createdAt);
    });
    DB.all('notes').forEach(function (r) {
      var kind = r.kind || 'note';
      add('notes', 'notes', '📝', '起草' + (KINDS[kind] || '笔记') + '：' + recTitle('notes', r), r.createdAt);
    });
    DB.all('todos').forEach(function (r) {
      add('todos', 'todos', '✅', '添加待办：' + r.title, r.createdAt);
      if (r.done && r.doneAt) add('todos', 'todos', '🎉', '完成待办：' + r.title, r.doneAt);
    });
    DB.all('readingList').forEach(function (r) {
      add('readingList', 'clips', '✂️', '保存剪藏：' + recTitle('readingList', r), r.createdAt);
    });
    DB.all('timeline').forEach(function (r) {
      add('timeline', 'timeline', '📌', r.title || clean(r.content).slice(0, 40), r.at || r.createdAt);
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out;
  }
  function timelineHtml() {
    var range = ui.timeline.range;
    var ev = buildEvents(range);
    var groups = {}, order = [];
    ev.forEach(function (e) {
      var d = ymd(e.at);
      if (!groups[d]) { groups[d] = []; order.push(d); }
      groups[d].push(e);
    });
    return '<div class="sp-card"><div class="sp-row sp-row--wrap"><b>📌 手动记一笔：</b>' +
        '<input id="spTlText" type="text" placeholder="例：读完某篇文章、和谁聊了一个想法…" />' +
        '<button class="sp-btn sp-btn--pri" type="button" data-sp-act="tl-add">记下</button>' +
        '<select id="spTlRange">' +
          [['7', '近 7 天'], ['30', '近 30 天'], ['all', '全部']].map(function (x) {
            return '<option value="' + x[0] + '"' + (range === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
          }).join('') + '</select></div></div>' +
      (order.length ? order.map(function (d) {
        return '<div class="sp-group"><h4>' + esc(d) + ' <em>' + weekday(new Date(d + 'T12:00:00').getTime()) + ' · ' + groups[d].length + ' 件</em></h4>' +
          '<div class="sp-card sp-card--tight"><ul class="sp-tl">' + groups[d].map(function (e) {
            return '<li><time>' + hm(e.at) + '</time><i>' + e.icon + '</i>' +
              '<a href="#/space/' + e.tab + '">' + esc(e.text) + '</a></li>';
          }).join('') + '</ul></div></div>';
      }).join('') : emptyBox('🕰', '这段时间还没有活动', '写一条笔记、加一个待办，或者在上面手动记一笔。'));
  }

  /* =====================================================================
     标签
     ===================================================================== */
  function tagsHtml() {
    var map = {};
    [['inbox', '收集箱'], ['notes', '笔记'], ['todos', '待办'], ['readingList', '剪藏']].forEach(function (pair) {
      DB.all(pair[0]).forEach(function (r) {
        (r.tags || []).forEach(function (t) {
          if (!map[t]) map[t] = { n: 0, items: [] };
          map[t].n++;
          map[t].items.push({ store: pair[0], label: pair[1], id: r.id, title: recTitle(pair[0], r) });
        });
      });
    });
    var names = Object.keys(map).sort(function (a, b) { return map[b].n - map[a].n; });
    if (!names.length) return emptyBox('🏷', '还没有标签', '在收集、笔记、待办或剪藏里写上标签，这里会自动汇总。');
    var cur = ui.tags.cur && map[ui.tags.cur] ? ui.tags.cur : '';
    return '<div class="sp-card"><div class="sp-tags sp-tags--cloud">' + names.map(function (t) {
      return '<span class="sp-tag sp-tag--lg' + (t === cur ? ' is-on' : '') + '" data-sp-act="tag-pick" data-t="' + esc(t) + '">#' + esc(t) + ' <em>' + map[t].n + '</em></span>';
    }).join('') + '</div></div>' +
      (cur ? '<div class="sp-card"><h3 class="sp-h3">#' + esc(cur) + ' · ' + map[cur].n + ' 条</h3>' +
        '<ul class="sp-recent">' + map[cur].items.map(function (it) {
          var m = storeMeta(it.store);
          return '<li><a href="#/space/' + m.tab + '"><i>' + m.icon + '</i><span>' + esc(it.title) + '</span><em>' + it.label + '</em></a></li>';
        }).join('') + '</ul></div>' : '<p class="sp-hint sp-hint--center">点一个标签，看看跨模块的同标签内容。</p>');
  }

  /* =====================================================================
     交互：事件委托
     ===================================================================== */
  function applyLayoutPreset(p) {
    var cfg = layoutCfg();
    var set = LAYOUT_SETS[p] || LAYOUT_SETS.default;
    var all = [];
    set.forEach(function (id) { all.push({ id: id, on: true }); });
    cfg.widgets.forEach(function (w) { if (set.indexOf(w.id) < 0) all.push({ id: w.id, on: false }); });
    cfg.widgets = all; cfg.preset = p;
    saveLayout(cfg);
  }

  function onClick(e) {
    var t = e.target.closest('[data-sp-act]');
    if (!t) return;
    var act = t.getAttribute('data-sp-act');
    var id = t.getAttribute('data-id');

    /* ---- 总览 ---- */
    if (act === 'retry') { location.reload(); return; }
    if (act === 'ov-layout') { ui.overview.layout = !ui.overview.layout; repaint(); return; }
    if (act === 'ov-preset') { applyLayoutPreset(t.getAttribute('data-p')); repaint(); return; }
    if (act === 'ov-wmove') {
      var cfg = layoutCfg(), i = +t.getAttribute('data-i'), d = +t.getAttribute('data-d');
      var j = i + d;
      if (j < 0 || j >= cfg.widgets.length) return;
      var tmp = cfg.widgets[i]; cfg.widgets[i] = cfg.widgets[j]; cfg.widgets[j] = tmp;
      saveLayout(cfg); repaint(); return;
    }
    if (act === 'quick-save') {
      var qa = document.getElementById('spQuick');
      var txt = qa ? qa.value.trim() : '';
      if (!txt) { toast('先写点什么'); return; }
      var kind = t.getAttribute('data-kind');
      if (kind === 'inbox') {
        var re = txt.match(/https?:\/\/[^\s]+/);
        DB.put('inbox', { type: 'inbox', kind: re && clean(txt) === re[0] ? 'link' : 'text',
          title: clean(txt).slice(0, 40), content: txt, url: re ? re[0] : '', tags: [], status: 'new' });
        toast('已收进收集箱');
      } else if (kind === 'note') {
        DB.put('notes', { type: 'note', kind: 'note', title: '', content: txt, tags: [], pinned: false });
        toast('已存为笔记');
      } else {
        DB.put('notes', { type: 'note', kind: 'idea', title: clean(txt).slice(0, 30), content: txt, tags: [], pinned: false });
        toast('已存为灵感');
      }
      if (qa) qa.value = '';
      /* v228：记完立刻重画 —— 更新页签角标 / 总览条数 / 「最近新增」卡片（以前只写库不刷新） */
      repaint();
      return;
    }

    /* ---- 收集箱 ---- */
    if (act === 'inbox-add') {
      var ta = document.getElementById('spInboxText');
      var content = ta ? ta.value.trim() : '';
      var kindSel = (document.getElementById('spInboxKind') || {}).value || 'auto';
      var titleV = ((document.getElementById('spInboxTitle') || {}).value || '').trim();
      var tagsV = normTags(((document.getElementById('spInboxTags') || {}).value || ''));
      var img = ui.inbox.pendingImg || '';
      if (!content && !img) { toast('先写点内容或加一张图片'); return; }
      var urlM = content.match(/https?:\/\/[^\s]+/);
      var kindV = kindSel;
      if (kindV === 'auto') {
        if (img) kindV = 'image';
        else if (/^```/.test(content) || /\n\s{4}/.test(content)) kindV = 'code';
        else if (urlM && clean(content) === urlM[0]) kindV = 'link';
        else if (/https?:\/\/(youtu\.be|youtube\.com|bilibili\.com|vimeo\.com)/i.test(content)) kindV = 'video';
        else kindV = 'text';
      }
      DB.put('inbox', { type: 'inbox', kind: kindV, title: titleV || clean(content).slice(0, 40) || (urlM ? urlM[0] : '图片'),
        content: content, url: urlM ? urlM[0] : '', img: img, tags: tagsV, status: 'new' });
      ui.inbox.pendingImg = '';
      repaint();
      toast('已收集，待整理');
      return;
    }
    if (act === 'inbox-file-btn') { var fi = document.getElementById('spInboxFile'); if (fi) fi.click(); return; }
    if (act === 'inbox-clear-img') { ui.inbox.pendingImg = ''; repaint(); return; }
    if (act === 'inbox-f') {
      var k = t.getAttribute('data-k'), v = t.getAttribute('data-v');
      ui.inbox[k] = ui.inbox[k] === v ? (k === 'status' ? 'new' : '') : v;
      repaint(); return;
    }
    if (act === 'inbox-edit') { ui.inbox.editId = id; repaint(); return; }
    if (act === 'inbox-cancel') { ui.inbox.editId = ''; repaint(); return; }
    if (act === 'inbox-save') {
      var rec = DB.get('inbox', id); if (!rec) return;
      var box = t.closest('.sp-edit'); var f = readFields(box);
      DB.put('inbox', Object.assign({}, rec, {
        kind: f.kind || rec.kind, title: (f.title || '').trim(), url: (f.url || '').trim(),
        content: f.content || '', tags: normTags(f.tags || '')
      }));
      ui.inbox.editId = ''; repaint(); toast('已保存'); return;
    }
    if (act === 'inbox-status') {
      var r = DB.get('inbox', id); if (!r) return;
      DB.put('inbox', Object.assign({}, r, { status: t.getAttribute('data-v') }));
      repaint(); return;
    }
    if (act === 'inbox-del') {
      var rd = DB.get('inbox', id); if (!rd) return;
      DB.softDel('inbox', id); delete ui.inbox.sel[id]; if (ui.inbox.editId === id) ui.inbox.editId = '';
      repaint(); toast('已删除（可在数据备份快照里找回）'); return;
    }
    if (act === 'inbox-batch') {
      var bv = t.getAttribute('data-v');
      var ids = Object.keys(ui.inbox.sel).filter(function (x) { return ui.inbox.sel[x]; });
      ids.forEach(function (rid) {
        var rc = DB.get('inbox', rid); if (!rc) return;
        if (bv === 'delete') DB.softDel('inbox', rid);
        else if (bv === 'done' || bv === 'archived') DB.put('inbox', Object.assign({}, rc, { status: bv }));
      });
      ui.inbox.sel = {}; repaint(); toast(ids.length ? '已处理 ' + ids.length + ' 条' : ''); return;
    }
    if (act === 'inbox-to') {
      var src = DB.get('inbox', id); if (!src) return;
      var to = t.getAttribute('data-to');
      if (to === 'note' || to === 'article') {
        var c = src.img ? '![图片](xy-att:' + src.img + ')' + (src.content ? '\n\n' + src.content : '') : (src.content || '');
        if (src.url) c += (c ? '\n\n' : '') + '[原链接](' + src.url + ')';
        var nr = createNote(to === 'article' ? 'article' : 'note', {
          title: guessInboxTitle(src), content: c, tags: (src.tags || []).slice(), source: { store: 'inbox', id: src.id }
        });
        DB.put('inbox', Object.assign({}, src, { status: 'done', convertedTo: to === 'article' ? 'article' : 'note', convertedId: nr.id }));
        if (to === 'article') { ui.write.curId = nr.id; toast('已转为文章草稿'); gotoTab('write'); }
        else { toast('已转为笔记'); repaint(); }
      } else if (to === 'todo') {
        var tr = DB.put('todos', { type: 'todo', title: guessInboxTitle(src), notes: src.content || '', tags: (src.tags || []).slice(), due: '', pri: 0, done: false, doneAt: 0,
          source: { store: 'inbox', id: src.id } });
        DB.put('inbox', Object.assign({}, src, { status: 'done', convertedTo: 'todo', convertedId: tr.id }));
        toast('已转为待办'); repaint();
      } else if (to === 'clip') {
        var cr = DB.put('readingList', { type: 'clip', title: guessInboxTitle(src), url: src.url || '', desc: clean(src.content).slice(0, 600),
          cover: src.img || '', excerpt: '', status: 'unread', progress: 0, note: '', tags: (src.tags || []).slice(),
          source: { store: 'inbox', id: src.id } });
        DB.put('inbox', Object.assign({}, src, { status: 'done', convertedTo: 'clip', convertedId: cr.id }));
        toast('已转为剪藏'); repaint();
      }
      return;
    }

    /* ---- 笔记 ---- */
    if (act === 'notes-new') {
      var nn = createNote('note'); ui.write.curId = nn.id; gotoTab('write'); return;
    }
    if (act === 'notes-open') { ui.write.curId = id; gotoTab('write'); return; }
    if (act === 'notes-f') {
      var nk = t.getAttribute('data-k'), nv = t.getAttribute('data-v');
      ui.notes[nk] = ui.notes[nk] === nv ? (nk === 'kind' ? 'all' : '') : nv;
      repaint(); return;
    }
    if (act === 'notes-art') {
      var na = DB.get('notes', id); if (!na) return;
      DB.put('notes', Object.assign({}, na, { kind: 'article' }));
      toast('已转为文章草稿'); repaint(); return;
    }
    if (act === 'notes-del') { DB.softDel('notes', id); repaint(); toast('已删除'); return; }

    /* ---- 创作中心 ---- */
    if (act === 'write-new') {
      saveWrite();
      var cur = ui.write.curId ? DB.get('notes', ui.write.curId) : null;
      if (!cur || clean(cur.title) || clean(cur.content)) {
        var ne = createNote('note'); ui.write.curId = ne.id;
      }
      repaint(); return;
    }
    if (act === 'write-open') { saveWrite(); ui.write.curId = id; repaint(); return; }
    if (act === 'write-save') { saveWrite(true); toast('已保存'); updatePreview(); return; }
    if (act === 'write-art') {
      saveWrite(true);
      var wr = DB.get('notes', ui.write.curId); if (!wr) return;
      DB.put('notes', Object.assign({}, wr, { kind: 'article' }));
      var ke = document.getElementById('spWriteKind'); if (ke) ke.value = 'article';
      toast('已转为文章草稿（导出 Markdown 即可发到后台「文章」）'); return;
    }
    if (act === 'write-md') {
      saveWrite(true);
      var mdRec = DB.get('notes', ui.write.curId);
      dl(safeFileName(mdRec && mdRec.title) + '.md', exportMdText(), 'text/markdown;charset=utf-8');
      return;
    }
    if (act === 'write-json') {
      saveWrite(true);
      var jr = DB.get('notes', ui.write.curId);
      dl(safeFileName(jr && jr.title) + '.json', JSON.stringify(jr || {}, null, 2), 'application/json;charset=utf-8');
      return;
    }
    if (act === 'write-copy') { saveWrite(true); copyText(exportMdText()); return; }
    if (act === 'write-img') { var wf = document.getElementById('spWriteFile'); if (wf) wf.click(); return; }
    if (act === 'write-del') {
      clearTimeout(saveTimer);
      var delId = id || ui.write.curId;
      DB.softDel('notes', delId);
      ui.write.curId = ''; ensureWrite();
      repaint(); toast('已删除'); return;
    }

    /* ---- 待办 ---- */
    if (act === 'todo-add') {
      var tx = document.getElementById('spTodoText');
      var title = tx ? tx.value.trim() : '';
      if (!title) { toast('先写待办内容'); return; }
      var due = (document.getElementById('spTodoDue') || {}).value || '';
      var pri = +((document.getElementById('spTodoPri') || {}).value || 0);
      var ttags = normTags(((document.getElementById('spTodoTags') || {}).value || ''));
      var tnote = ((document.getElementById('spTodoNote') || {}).value || '').trim();
      DB.put('todos', { type: 'todo', title: title.slice(0, 200), notes: tnote, content: tnote, tags: ttags, due: due, pri: pri, done: false, doneAt: 0 });
      repaint(); toast('已添加待办'); return;
    }
    if (act === 'todo-toggle') {
      var tt = DB.get('todos', id); if (!tt) return;
      var nowDone = !tt.done;
      DB.put('todos', Object.assign({}, tt, { done: nowDone, doneAt: nowDone ? Date.now() : 0 }));
      repaint(); return;
    }
    if (act === 'todo-edit') { ui.todos.editId = id; repaint(); return; }
    if (act === 'todo-cancel') { ui.todos.editId = ''; repaint(); return; }
    if (act === 'todo-save') {
      var trec = DB.get('todos', id); if (!trec) return;
      var tf = readFields(t.closest('.sp-edit'));
      if (!clean(tf.title)) { toast('内容不能为空'); return; }
      DB.put('todos', Object.assign({}, trec, {
        title: clean(tf.title).slice(0, 200), due: tf.due || '', pri: +tf.pri || 0,
        notes: tf.notes || '', content: tf.notes || '', tags: normTags(tf.tags || '')
      }));
      ui.todos.editId = ''; repaint(); return;
    }
    if (act === 'todo-del') { DB.softDel('todos', id); repaint(); toast('已删除'); return; }
    if (act === 'todo-tag') { var ttg = t.getAttribute('data-t'); ui.todos.tag = ui.todos.tag === ttg ? '' : ttg; repaint(); return; }
    if (act === 'todo-f') { ui.todos.filter = t.getAttribute('data-v'); repaint(); return; }

    /* ---- 剪藏 ---- */
    if (act === 'clip-add') {
      var cu = ((document.getElementById('spClipUrl') || {}).value || '').trim();
      var ct = ((document.getElementById('spClipTitle') || {}).value || '').trim();
      var cd = ((document.getElementById('spClipDesc') || {}).value || '').trim();
      var ce = ((document.getElementById('spClipExcerpt') || {}).value || '').trim();
      var cg = normTags(((document.getElementById('spClipTags') || {}).value || ''));
      if (!cu && !ct && !cd && !ce) { toast('网址或标题至少写一个'); return; }
      if (cu && !/^https?:\/\//i.test(cu) && !/^#[A-Za-z]/.test(cu)) cu = 'https://' + cu;
      DB.put('readingList', { type: 'clip', title: ct || hostOf(cu) || '未命名剪藏', url: cu, desc: cd, excerpt: ce,
        cover: '', status: 'unread', progress: 0, note: '', tags: cg });
      repaint(); toast('已保存剪藏'); return;
    }
    if (act === 'clip-f') {
      var ck = t.getAttribute('data-k'), cv = t.getAttribute('data-v');
      ui.clips[ck] = ui.clips[ck] === cv ? '' : cv;
      repaint(); return;
    }
    if (act === 'clip-edit') { ui.clips.editId = id; repaint(); return; }
    if (act === 'clip-cancel') { ui.clips.editId = ''; repaint(); return; }
    if (act === 'clip-save') {
      var cr2 = DB.get('readingList', id); if (!cr2) return;
      var cf = readFields(t.closest('.sp-edit'));
      DB.put('readingList', Object.assign({}, cr2, {
        title: (cf.title || '').trim(), url: (cf.url || '').trim(), desc: cf.desc || '',
        excerpt: cf.excerpt || '', tags: normTags(cf.tags || '')
      }));
      ui.clips.editId = ''; repaint(); toast('已保存'); return;
    }
    if (act === 'clip-del') { DB.softDel('readingList', id); repaint(); toast('已删除'); return; }
    if (act === 'clip-to-note') {
      var csrc = DB.get('readingList', id); if (!csrc) return;
      var parts = [];
      if (csrc.title) parts.push('# ' + csrc.title);
      if (csrc.url) parts.push('来源：' + csrc.url);
      if (csrc.desc) parts.push(csrc.desc);
      if (csrc.excerpt) parts.push('> ' + csrc.excerpt.replace(/\n/g, '\n> '));
      if (csrc.note) parts.push('我的备注：' + csrc.note);
      createNote('excerpt', { title: csrc.title || hostOf(csrc.url) || '剪藏摘录', content: parts.join('\n\n'), tags: (csrc.tags || []).slice(),
        source: { store: 'readingList', id: csrc.id } });
      toast('已转为笔记'); repaint(); return;
    }

    /* ---- 时间线 ---- */
    if (act === 'tl-add') {
      var tl = document.getElementById('spTlText');
      var tv = tl ? tl.value.trim() : '';
      if (!tv) { toast('写点什么再记'); return; }
      DB.put('timeline', { type: 'event', title: tv.slice(0, 120), content: tv, at: Date.now(), tags: [] });
      repaint(); toast('记下了'); return;
    }

    /* ---- 标签 ---- */
    if (act === 'tag-pick') {
      var tg = t.getAttribute('data-t');
      if (view === 'tags') { ui.tags.cur = ui.tags.cur === tg ? '' : tg; repaint(); }
      else if (view === 'inbox') { ui.inbox.tag = ui.inbox.tag === tg ? '' : tg; repaint(); }
      else if (view === 'notes') { ui.notes.tag = ui.notes.tag === tg ? '' : tg; repaint(); }
      else if (view === 'clips') { ui.clips.tag = ui.clips.tag === tg ? '' : tg; repaint(); }
      return;
    }
    if (act === 'zoom') { e.preventDefault(); window.open(t.src, '_blank'); return; }
  }

  function onInput(e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    var qk = el.getAttribute('data-sp-q');
    if (qk && ui[qk]) {
      ui[qk].q = el.value;
      clearTimeout(qTimer);
      qTimer = setTimeout(function () {
        var f = document.getElementById(el.id);
        var pos = f ? f.selectionStart : null;
        repaint(el.id);
        if (pos != null) { try { var nf = document.getElementById(el.id); if (nf) nf.setSelectionRange(pos, pos); } catch (e2) {} }
      }, 200);
      return;
    }
  }

  function onChange(e) {
    var el = e.target;
    if (!el) return;
    var act = el.getAttribute && el.getAttribute('data-sp-act');
    if (act === 'inbox-fkind') { ui.inbox.kind = el.value; repaint(); return; }
    if (act === 'ov-won') {
      var cfg = layoutCfg(), wid = el.getAttribute('data-w');
      cfg.widgets.forEach(function (w) { if (w.id === wid) w.on = !!el.checked; });
      cfg.preset = 'custom';
      saveLayout(cfg); repaint(); return;
    }
    if (el.id === 'spInboxFile') {
      var f = el.files && el.files[0];
      if (!f) return;
      compressImage(f, function (url, name, mime) {
        if (!url) { toast('图片读取失败'); return; }
        ui.inbox.pendingImg = DB.saveAttachment(url, name, mime);
        repaint();
      });
      return;
    }
    if (el.id === 'spTlRange') { ui.timeline.range = el.value; repaint(); return; }
    var sel = el.getAttribute('data-sp-sel');
    if (sel !== null && sel !== undefined) { ui.inbox.sel[sel] = !!el.checked; repaint(); return; }
    var cst = el.getAttribute('data-sp-clip-status');
    if (cst) {
      var r = DB.get('readingList', cst); if (!r) return;
      var patch = { status: el.value };
      if (el.value === 'done') patch.progress = 100;
      DB.put('readingList', Object.assign({}, r, patch)); repaint(); return;
    }
    var cpr = el.getAttribute('data-sp-clip-progress');
    if (cpr) {
      var r2 = DB.get('readingList', cpr); if (!r2) return;
      var p = Math.max(0, Math.min(100, +el.value || 0));
      var st = p >= 100 ? 'done' : (p > 0 ? 'reading' : (r2.status === 'done' ? 'unread' : r2.status || 'unread'));
      DB.put('readingList', Object.assign({}, r2, { progress: p, status: st })); repaint(); return;
    }
    var cnote = el.getAttribute('data-sp-clip-note');
    if (cnote) {
      var r3 = DB.get('readingList', cnote); if (!r3) return;
      if ((r3.note || '') !== el.value) { DB.put('readingList', Object.assign({}, r3, { note: el.value })); toast('备注已保存'); }
      return;
    }
  }

  function afterPaint() {
    paintTabCounts();
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
    if (view === 'overview' && document.getElementById('spClock')) {
      clockDay = todayStr();
      clockTimer = setInterval(function () {
        var el = document.getElementById('spClock');
        if (!el) { clearInterval(clockTimer); clockTimer = null; return; }
        var now = Date.now();
        el.textContent = hms(now);
        /* v229：跨过零点（页面一直开着）—— 星期 / 日期 / 每日一句跟着换 */
        var day = todayStr(new Date(now));
        if (day !== clockDay) {
          clockDay = day;
          var d = new Date(now);
          var wk = document.getElementById('spWk'), dt = document.getElementById('spDate'), ht = document.getElementById('spHint');
          if (wk) wk.textContent = weekday(now);
          if (dt) dt.textContent = d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
          if (ht) ht.textContent = dailyHint(now);
        }
      }, 1000);
    }
    if (view === 'write') bindWriter();
  }

  function focusPending() {
    if (!window.XYFocus || !rootEl) return;
    var fx = window.XYFocus;
    var tabOf = { inbox: 'inbox', notes: 'notes', todos: 'todos', readingList: 'clips' }[fx.store];
    if (tabOf !== view) return;
    window.XYFocus = null;
    var el = rootEl.querySelector('[data-sp-id="' + fx.id + '"]');
    if (!el) return;
    el.classList.add('sp-focus');
    setTimeout(function () { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }, 140);
  }

  function bind(appEl) {
    rootEl = appEl ? (appEl.querySelector('.sp-page') || appEl) : null;
    if (!rootEl) return;
    if (rootEl.__spBound) { afterPaint(); focusPending(); return; }
    rootEl.__spBound = true;
    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('input', onInput);
    rootEl.addEventListener('change', onChange);
    rootEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      var t = e.target;
      if (!t || !t.id) return;
      if (t.id === 'spQuick') { e.preventDefault(); var b = rootEl.querySelector('[data-sp-act="quick-save"][data-kind="inbox"]'); if (b) b.click(); }
      else if (t.id === 'spTodoText') { e.preventDefault(); var tb = rootEl.querySelector('[data-sp-act="todo-add"]'); if (tb) tb.click(); }
      else if (t.id === 'spTlText') { e.preventDefault(); var lb = rootEl.querySelector('[data-sp-act="tl-add"]'); if (lb) lb.click(); }
      else if (t.id === 'spInboxText' && (e.metaKey || e.ctrlKey)) { var sb = rootEl.querySelector('[data-sp-act="inbox-add"]'); if (sb) sb.click(); }
    });
    afterPaint();
    focusPending();
  }

  /* 页面可能比数据层先到（直接输入 #/space/inbox）：库就绪后重画一次 */
  if (window.XYDB) window.XYDB.ready(function () {
    if (rootEl && rootEl.isConnected && !rootEl.__spPainted) {
      rootEl.__spPainted = 1;
      repaint();
    }
    /* 之后每次进页面都允许再画一次（只针对这次就绪回调，不拦后续） */
    setTimeout(function () { if (rootEl) rootEl.__spPainted = 0; }, 50);
  });

  return { render: render, bind: bind, openTab: gotoTab };
})();
