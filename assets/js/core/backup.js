/* =========================================================================
   壹号栈 · 私人数据备份 / 恢复（v227 / 2.0-a）
   -------------------------------------------------------------------------
   导出“全量 / 单模块”JSON；导入先解析预览，再选「合并（保留新版本）」或
   「覆盖」，执行前自动在 backups 表留一份快照；恢复前同样先快照。
   不吃云、不联网：文件落到本机「下载」里，由用户自己保管。
   后台「系统 → 🗄 数据」页签由 mountAdmin() 渲染。
   ========================================================================= */
window.XYBackup = (function () {
  'use strict';

  var APP = 'yihaozhan-space', FORMAT = 1, EXPORT_VER = 1;
  var STORE_LABELS = {
    inbox: '收集箱', notes: '笔记 / 文章草稿', todos: '待办', readingList: '剪藏',
    attachments: '图片附件', settings: '工作台设置', timeline: '时间线手记',
    ideas: '灵感（预留）', bookmarks: '书签（预留）', journals: '日记（预留）',
    transactions: '记账（预留）', tags: '标签（预留）', syncQueue: '同步队列（预留）',
    backups: '备份记录'
  };
  var DATA_STORES = ['inbox', 'notes', 'todos', 'readingList', 'attachments', 'settings', 'timeline'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }
  function nowStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  function exportAll() {
    var data = {};
    DATA_STORES.forEach(function (s) {
      data[s] = JSON.parse(JSON.stringify(XYDB.mem[s] || []));
    });
    return {
      app: APP, format: FORMAT, version: EXPORT_VER, exportedAt: new Date().toISOString(),
      note: '壹号栈私人数据备份（收集箱 / 笔记 / 待办 / 剪藏 / 附件 / 设置）。不含公开站点内容。',
      data: data
    };
  }
  function exportStore(store) {
    if (!XYDB.mem.hasOwnProperty(store)) return null;
    return {
      app: APP, format: FORMAT, version: EXPORT_VER, exportedAt: new Date().toISOString(),
      store: store, data: (function () { var o = {}; o[store] = JSON.parse(JSON.stringify(XYDB.mem[store] || [])); return o; })()
    };
  }
  function parse(text) {
    var obj;
    try { obj = JSON.parse(String(text || '')); } catch (e) { return { ok: false, error: '不是有效的 JSON 文件' }; }
    if (!obj || obj.app !== APP || !obj.data || typeof obj.data !== 'object') {
      return { ok: false, error: '这不是壹号栈私人数据的备份文件（缺少 app/format 标记）' };
    }
    if (+obj.format > FORMAT) return { ok: false, error: '文件来自更新的版本（format ' + obj.format + '），当前只能读到 format ' + FORMAT };
    var counts = {}, total = 0;
    Object.keys(obj.data).forEach(function (s) {
      var n = Array.isArray(obj.data[s]) ? obj.data[s].length : 0;
      counts[s] = n; total += n;
    });
    return { ok: true, obj: obj, counts: counts, total: total };
  }

  /* ---------------- 快照（backups 表，最多留 8 份） ---------------- */
  function snapshot(label) {
    if (!XYDB.isReady()) return null;
    var rec = XYDB.put('backups', {
      type: 'backup', title: String(label || '快照') + ' · ' + nowStr(),
      label: String(label || '快照'), at: Date.now(),
      payload: exportAll()
    });
    var list = (XYDB.mem.backups || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    list.slice(8).forEach(function (r) { XYDB.remove('backups', r.id); });
    return rec;
  }
  function listBackups() {
    return (XYDB.mem.backups || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }

  /* ---------------- 导入 / 恢复 ---------------- */
  function applyObj(obj, mode) {
    if (!XYDB.isReady()) return { ok: false, error: '数据层还没就绪，稍等一秒再试' };
    var before = snapshot('导入前自动备份');
    var data = obj.data || {};
    var out = {};
    Object.keys(data).forEach(function (s) {
      if (XYDB.STORES.indexOf(s) < 0 || s === 'backups') return;
      if (!Array.isArray(data[s])) return;
      if (mode === 'replace') {
        XYDB.replaceStore(s, data[s]);
        out[s] = { added: data[s].length, updated: 0, skipped: 0, replaced: true };
      } else {
        out[s] = XYDB.bulkImport(s, data[s], 'merge');
      }
    });
    return { ok: true, snapshotId: before && before.id, result: out };
  }
  function restoreBackup(id) {
    var rec = XYDB.get('backups', id);
    if (!rec || !rec.payload) return { ok: false, error: '找不到这份快照' };
    /* 先给当前状态留底，再整表恢复快照里的内容（失败也不丢） */
    snapshot('恢复快照前自动备份');
    var data = rec.payload.data || {};
    Object.keys(data).forEach(function (s) {
      if (XYDB.STORES.indexOf(s) >= 0 && s !== 'backups' && Array.isArray(data[s])) {
        XYDB.replaceStore(s, data[s]);
      }
    });
    return { ok: true };
  }
  function delBackup(id) {
    var rec = XYDB.get('backups', id);
    if (rec) XYDB.remove('backups', id);
  }

  /* ---------------- 文件工具 ---------------- */
  function saveText(filename, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { URL.revokeObjectURL(a.href); } catch (e) {}
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 400);
  }
  function downloadAll() {
    saveText('yihaozhan-space-' + stamp() + '.json', JSON.stringify(exportAll(), null, 2));
  }
  function downloadStore(store) {
    var obj = exportStore(store);
    if (!obj) return;
    saveText('yihaozhan-space-' + store + '-' + stamp() + '.json', JSON.stringify(obj, null, 2));
  }

  /* ---------------- 入口：后台「数据」页签 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n > 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'); }

  var pendingImport = null;   // { obj, fileName }
  var lastResult = '';

  function panelHtml() {
    var counts = {};
    var total = 0;
    DATA_STORES.forEach(function (s) {
      var n = (XYDB.mem[s] || []).length;
      counts[s] = n; total += n;
    });
    var bks = listBackups();
    return '' +
      '<div class="admin-card">' +
        '<h2>🗄 私人数据总览</h2>' +
        '<p>收集箱、笔记、待办、剪藏、图片附件都在本机 IndexedDB 里，<b>不会进公开仓库或构建产物</b>。' +
          '换浏览器 / 换设备 / 清理浏览器数据前，先在这里导出一份。</p>' +
        '<div class="xy-space-cards">' +
          DATA_STORES.map(function (s) {
            return '<div class="xy-space-card"><b>' + esc(counts[s]) + '</b><span>' + esc(STORE_LABELS[s] || s) + '</span>' +
              (s !== 'attachments' && s !== 'settings' && s !== 'timeline'
                ? '<button class="link-btn" type="button" data-bk-store="' + s + '">导出</button>' : '') +
              '</div>';
          }).join('') +
        '</div>' +
        '<div class="admin-actions">' +
          '<button class="btn btn--primary" type="button" data-bk="export-all">⬇ 导出全量数据（JSON）</button>' +
          '<button class="btn btn--ghost" type="button" data-bk="snapshot">💾 现在存一份快照</button>' +
          '<button class="btn btn--ghost" type="button" data-bk="pick">📂 导入备份文件</button>' +
          '<input type="file" id="xyBkFile" accept=".json,application/json" hidden />' +
          '<span class="admin-file" id="xyBkName">还没有选择文件</span>' +
        '</div>' +
        '<p class="admin-tip" id="xyBkUsage">存储占用：读取中…</p>' +
        '<div id="xyBkPreview">' + (pendingImport ? previewHtml(pendingImport) : '') + '</div>' +
        (lastResult ? '<p class="admin-tip">' + esc(lastResult) + '</p>' : '') +
      '</div>' +
      '<div class="admin-card">' +
        '<div class="admin-card__head"><div><h2>🧷 自动 / 手动快照</h2>' +
        '<p>导入和恢复前会自动留一份当前状态；最多保留最近 8 份，存在本机。</p></div>' +
        '<span class="admin-count">' + bks.length + ' 份</span></div>' +
        (bks.length
          ? '<div class="xy-bk-list">' + bks.map(function (b) {
              return '<div class="xy-bk-row"><span class="xy-bk-row__t">' + esc(b.title) + '</span>' +
                '<span class="xy-bk-row__ops">' +
                '<button class="link-btn" type="button" data-bk-restore="' + esc(b.id) + '">恢复</button>' +
                '<button class="link-btn" type="button" data-bk-del="' + esc(b.id) + '">删除</button></span></div>';
            }).join('') + '</div>'
          : '<p class="admin-tip">还没有快照。点上面的「现在存一份快照」试试。</p>') +
      '</div>' +
      '<div class="admin-card">' +
        '<h2>📦 各模块怎么备份</h2>' +
        '<p>· <b>全量</b>：收集箱 + 笔记 + 待办 + 剪藏 + 附件 + 设置，一个 JSON 搞定。<br/>' +
        '· <b>单模块</b>：每个模块卡片右上角的「导出」。<br/>' +
        '· <b>导入合并</b>：按 id 合并，同一条保留更新时间较新的；<b>导入覆盖</b>：整表换成文件里的那份。</p>' +
      '</div>';
  }

  function previewHtml(pv) {
    if (!pv) return '';
    if (!pv.ok) return '<p class="admin-tip" style="color:#ff7b7b">✗ ' + esc(pv.error) + '</p>';
    return '<div class="xy-bk-preview">' +
      '<b>预览：' + esc(pv.fileName) + '</b>' +
      '<p class="admin-tip">导出时间：' + esc(pv.obj.exportedAt || '未知') + ' · 共 ' + pv.total + ' 条</p>' +
      '<div class="xy-bk-counts">' + Object.keys(pv.counts).map(function (s) {
        return '<span>' + esc(STORE_LABELS[s] || s) + ' ' + pv.counts[s] + '</span>';
      }).join('') + '</div>' +
      '<label class="admin-switch" style="margin:8px 0"><input type="radio" name="xyBkMode" value="merge" checked />' +
        '<span>合并<em>保留两边，同 id 取更新时间较新的那份</em></span></label>' +
      '<label class="admin-switch"><input type="radio" name="xyBkMode" value="replace" />' +
        '<span>覆盖<em>整表换成文件里的内容（会先自动备份当前状态）</em></span></label>' +
      '<div class="admin-actions"><button class="btn btn--primary" type="button" data-bk="confirm-import">确认导入</button>' +
      '<button class="btn btn--ghost" type="button" data-bk="cancel-import">取消</button></div>' +
      '</div>';
  }

  function mount(box) {
    function paint() {
      box.innerHTML = panelHtml();
      bind();
      var u = box.querySelector('#xyBkUsage');
      if (u && navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (e) {
          if (!u.parentNode) return;
          u.textContent = '存储占用：' + kb(e.usage || 0) + ' / 浏览器配额 ' + kb(e.quota || 0) +
            '（网站域名下所有本机数据共用）';
        }).catch(function () {});
      } else if (u) u.textContent = '存储占用：当前浏览器不提供估算接口';
    }
    function bind() {
      var body = box;
      body.querySelectorAll('[data-bk]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var act = btn.getAttribute('data-bk');
          if (act === 'export-all') { downloadAll(); lastResult = '已导出全量备份文件'; paint(); }
          else if (act === 'snapshot') { snapshot('手动快照'); lastResult = '已保存一份快照'; paint(); }
          else if (act === 'pick') { var fi = body.querySelector('#xyBkFile'); if (fi) fi.click(); }
          else if (act === 'confirm-import') {
            if (!pendingImport) return;
            var modeEl = body.querySelector('input[name="xyBkMode"]:checked');
            var mode = modeEl ? modeEl.value : 'merge';
            if (mode === 'replace' && !window.confirm('覆盖导入会把对应模块当前数据整表换掉（执行前会自动留一份快照）。继续吗？')) return;
            var r = applyObj(pendingImport.obj, mode);
            if (!r.ok) { lastResult = '✗ ' + r.error; }
            else {
              var sum = Object.keys(r.result).map(function (s) {
                var x = r.result[s];
                return (STORE_LABELS[s] || s) + (x.replaced ? '整表替换 ' + x.added : ' +' + x.added + ' / 改 ' + x.updated + ' / 跳过 ' + x.skipped);
              }).join('；');
              lastResult = '导入完成：' + (sum || '没有可导入的记录');
              pendingImport = null;
            }
            paint();
          }
          else if (act === 'cancel-import') { pendingImport = null; paint(); }
        });
      });
      body.querySelectorAll('[data-bk-store]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          downloadStore(btn.getAttribute('data-bk-store'));
          lastResult = '已导出「' + (STORE_LABELS[btn.getAttribute('data-bk-store')] || '模块') + '」';
          paint();
        });
      });
      body.querySelectorAll('[data-bk-restore]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-bk-restore');
          if (!window.confirm('恢复这份快照会把当前模块数据换成快照里的内容（恢复前会自动备份当前状态）。继续吗？')) return;
          var r = restoreBackup(id);
          lastResult = r.ok ? '已恢复到该快照' : '✗ ' + r.error;
          paint();
        });
      });
      body.querySelectorAll('[data-bk-del]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          delBackup(btn.getAttribute('data-bk-del'));
          lastResult = '已删除一份快照';
          paint();
        });
      });
      var file = body.querySelector('#xyBkFile');
      if (file) {
        file.addEventListener('change', function () {
          var f = file.files && file.files[0];
          if (!f) return;
          var rd = new FileReader();
          rd.onload = function () {
            var pv = parse(rd.result);
            if (!pv.ok) { pendingImport = null; lastResult = '✗ ' + pv.error; }
            else {
              pendingImport = { ok: true, obj: pv.obj, counts: pv.counts, total: pv.total, fileName: f.name };
              lastResult = '已读取「' + f.name + '」，确认导入方式后点「确认导入」';
            }
            paint();
          };
          rd.onerror = function () { lastResult = '✗ 文件读取失败'; paint(); };
          rd.readAsText(f, 'utf-8');
        });
      }
    }
    paint();
  }

  return {
    format: FORMAT, app: APP, DATA_STORES: DATA_STORES,
    exportAll: exportAll, exportStore: exportStore, parse: parse,
    snapshot: snapshot, listBackups: listBackups, restoreBackup: restoreBackup, delBackup: delBackup,
    applyObj: applyObj, saveText: saveText, downloadAll: downloadAll, downloadStore: downloadStore,
    mount: mount, mountAdmin: mount, STORE_LABELS: STORE_LABELS
  };
})();
