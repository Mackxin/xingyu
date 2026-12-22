/* =========================================================================
   壹号栈 · 统一搜索（v227 / 2.0-b）
   -------------------------------------------------------------------------
   把私人数据（收集箱 / 笔记 / 待办 / 剪藏）也接进 ⌘K 命令面板：
   公开内容（站点 / 分类 / 分享 / 文章 / 标签 / 灵感）仍由 app.js 的
   PALETTE_INDEX 负责，这里只补私人部分，返回同一种条目结构；
   拼音首字母复用 app.js 暴露的 window.XYPY.initials（零字库）。
   分集团队搜索历史存 localStorage['xingyu.search.hist.v1']（最多 8 条）。
   ========================================================================= */
window.XYSearch = (function () {
  'use strict';

  var HIST_KEY = 'xingyu.search.hist.v1', HIST_MAX = 8;
  var STORE_META = {
    inbox:       { tab: 'inbox',       label: '收集箱', icon: '📥' },
    notes:       { tab: 'notes',       label: '笔记',   icon: '📝' },
    todos:       { tab: 'todos',       label: '待办',   icon: '✅' },
    readingList: { tab: 'clips',       label: '剪藏',   icon: '✂️' }
  };
  var TAB_ORDER = ['inbox', 'notes', 'todos', 'readingList'];

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function fieldText(store, r) {
    if (store === 'todos') return [r.title, r.notes, (r.tags || []).join(' ')].join(' ');
    if (store === 'readingList') return [r.title, r.desc, r.excerpt, r.note, r.url, (r.tags || []).join(' ')].join(' ');
    return [r.title, r.content, (r.tags || []).join(' ')].join(' ');
  }
  function subText(store, r) {
    if (store === 'todos') {
      var bits = [];
      if (r.done) bits.push('已完成'); else if (r.due) bits.push('到期 ' + r.due); else bits.push('待办');
      if (r.pri === 2) bits.push('紧急'); else if (r.pri === 1) bits.push('重要');
      return bits.join(' · ');
    }
    if (store === 'readingList') return (r.status === 'done' ? '已读' : (r.status === 'reading' ? '在读' : '未读')) + (r.url ? ' · ' + hostOf(r.url) : '');
    var t = clean(r.content).slice(0, 50);
    return t || (r.kind === 'article' ? '文章草稿' : '笔记');
  }
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  /* 私人数据命中：返回跟 PALETTE_INDEX 同构的条目（多带 space: {store,id}） */
  function hits(q, cap) {
    var n = norm(q);
    if (!n || !window.XYDB) return [];
    var pyFn = window.XYPY && window.XYPY.initials;
    var ascii = /^[a-z0-9]+$/.test(n);
    var out = [];
    TAB_ORDER.forEach(function (store) {
      var meta = STORE_META[store];
      var got = 0;
      var list = XYDB.mem[store] || [];
      var sorted = list.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      for (var i = 0; i < sorted.length && got < (cap || 5); i++) {
        var r = sorted[i];
        if (!r || r.deletedAt) continue;
        var hay = norm(fieldText(store, r));
        var py = ascii && pyFn ? pyFn(fieldText(store, r)) : '';
        if (hay.indexOf(n) < 0 && !(ascii && py.indexOf(n) > -1)) continue;
        var name = clean(r.title) || clean(r.content).slice(0, 30) || '(无标题)';
        if (store === 'readingList' && r.title) name = r.title;
        out.push({
          type: meta.label, name: name.slice(0, 40), sub: subText(store, r),
          url: '#/space/' + meta.tab, icon: meta.icon,
          space: { store: store, id: r.id }
        });
        got++;
      }
    });
    return out;
  }

  /* ---------------- 搜索历史 ---------------- */
  function history() {
    try {
      var a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && x; }) : [];
    } catch (e) { return []; }
  }
  function remember(q) {
    var s = String(q || '').trim().slice(0, 60);
    if (!s) return;
    var h = history().filter(function (x) { return x !== s; });
    h.unshift(s);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(h.slice(0, HIST_MAX))); } catch (e) {}
  }
  function historyHits() {
    return history().slice(0, 4).map(function (q) {
      return { type: '最近搜索', name: q, sub: '点击重新搜索', url: '#/space', icon: '🕘', fill: q };
    });
  }

  return { hits: hits, history: history, remember: remember, historyHits: historyHits };
})();
