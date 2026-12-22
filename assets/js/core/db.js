/* =========================================================================
   壹号栈 · 空间数据层（v227 / 2.0-a）
   -------------------------------------------------------------------------
   私人数据统一走 IndexedDB（数据库 yihaozhan-space）：
     inbox       收集箱
     notes       笔记 / 灵感 / 摘录 / 文章草稿
     todos       待办
     readingList 剪藏（网页摘录 + 稍后读）
     attachments 图片附件（图片粘贴 / 上传）
     timeline    手动事件（自动事件由各模块时间戳现算，不落库）
     tags        标签表（目前由各表 tags 现聚，表先留着兼容）
     settings    工作台布局等轻量设置
     backups     恢复前自动快照 / 手动备份
     ideas / bookmarks / journals / transactions / syncQueue 预留
   统一基础字段：id / type / title / content / tags / createdAt / updatedAt /
   deletedAt / version；各模块在此之上扩自己的字段。
   所有写操作先进内存镜像（同步可读），再异步落 IndexedDB —— 页面渲染同步、
   刷新不丢；调用方永远通过本文件读写，别在业务里直接开库。
   ========================================================================= */
window.XYDB = (function () {
  'use strict';

  var NAME = 'yihaozhan-space', VER = 1;
  var STORES = ['inbox', 'notes', 'ideas', 'todos', 'bookmarks', 'readingList',
                'timeline', 'journals', 'transactions', 'attachments', 'tags',
                'settings', 'syncQueue', 'backups'];
  var mem = {};
  STORES.forEach(function (s) { mem[s] = []; });
  var ready = false, failed = false, openP = null;
  var listeners = [];
  var LEGACY_TODO = 'xingyu.todo.v1';

  function uid(prefix) {
    return (prefix || 'r') + '-' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 8);
  }
  function now() { return Date.now(); }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function str(x) { return x == null ? '' : String(x); }

  function emit(store) {
    listeners.forEach(function (fn) { try { fn(store); } catch (e) {} });
  }
  function on(fn) { if (typeof fn === 'function') listeners.push(fn); }

  function normRec(store, raw) {
    var r = raw || {};
    var t = now();
    var rec = clone(r);
    rec.id = str(rec.id) || uid(store.slice(0, 2));
    rec.type = rec.type || store.replace(/s$/, '');
    rec.title = str(rec.title);
    rec.content = str(rec.content);
    rec.tags = arr(rec.tags).map(function (x) { return str(x).trim().slice(0, 24); })
      .filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; });
    rec.createdAt = +rec.createdAt || t;
    rec.updatedAt = +rec.updatedAt || rec.createdAt;
    rec.deletedAt = rec.deletedAt ? +rec.deletedAt : null;
    rec.version = Math.max(1, (+rec.version) || 1);
    return rec;
  }

  /* ---------------- IndexedDB 底层 ---------------- */
  function open() {
    if (openP) return openP;
    openP = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
      var req;
      try { req = indexedDB.open(NAME, VER); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        STORES.forEach(function (s) {
          if (db.objectStoreNames.contains(s)) return;
          var os = db.createObjectStore(s, { keyPath: 'id' });
          os.createIndex('updatedAt', 'updatedAt', { unique: false });
          if (s !== 'settings' && s !== 'attachments' && s !== 'backups') {
            os.createIndex('deletedAt', 'deletedAt', { unique: false });
          }
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('idb open fail')); };
      req.onblocked = function () { reject(new Error('idb blocked')); };
    });
    return openP;
  }
  function txDone(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error || new Error('abort')); };
    });
  }
  function idbGetAll(db, store) {
    return new Promise(function (resolve, reject) {
      try {
        var req = db.transaction(store, 'readonly').objectStore(store).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      } catch (e) { reject(e); }
    });
  }
  function idbPut(db, store, rec) {
    return new Promise(function (resolve, reject) {
      try {
        var tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(rec);
        txDone(tx).then(resolve, reject);
      } catch (e) { reject(e); }
    });
  }
  function idbDel(db, store, id) {
    return new Promise(function (resolve, reject) {
      try {
        var tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(id);
        txDone(tx).then(resolve, reject);
      } catch (e) { reject(e); }
    });
  }
  function idbClearPut(db, store, recs) {
    return new Promise(function (resolve, reject) {
      try {
        var tx = db.transaction(store, 'readwrite');
        var os = tx.objectStore(store);
        os.clear();
        recs.forEach(function (r) { os.put(r); });
        txDone(tx).then(resolve, reject);
      } catch (e) { reject(e); }
    });
  }

  /* ---------------- 旧 localStorage → IndexedDB 一次性迁移 ---------------- */
  function legacyTodoItems() {
    try {
      var raw = localStorage.getItem(LEGACY_TODO);
      if (!raw) return [];
      var d = JSON.parse(raw);
      var list = Array.isArray(d) ? d : (d && d.items) || [];
      return list.filter(function (it) { return it && typeof it.t === 'string'; });
    } catch (e) { return []; }
  }
  function todoFromLegacy(it) {
    return normRec('todos', {
      id: str(it.id) || uid('td'),
      type: 'todo', title: str(it.t).slice(0, 200), content: '', tags: [],
      due: str(it.due).slice(0, 10), pri: it.pri === 2 ? 2 : (it.pri === 1 ? 1 : 0),
      done: !!it.done, doneAt: +it.dt || 0,
      createdAt: +it.at || now(), updatedAt: +it.at || now()
    });
  }
  function migrateLegacy(db) {
    var meta = mem.settings.filter(function (s) { return s.id === 'mig.todo.v1'; })[0];
    if (meta) return Promise.resolve();
    var items = legacyTodoItems();
    var jobs = [];
    if (items.length && !mem.todos.length) {
      items.forEach(function (it) {
        var rec = todoFromLegacy(it);
        mem.todos.push(rec);
        jobs.push(idbPut(db, 'todos', rec));
      });
    }
    var m = normRec('settings', { id: 'mig.todo.v1', type: 'setting', title: '已迁入旧待办', at: now() });
    mem.settings.push(m);
    jobs.push(idbPut(db, 'settings', m));
    return Promise.all(jobs).catch(function () {});
  }

  var initP = null;
  function init() {
    if (ready) return Promise.resolve(true);
    if (initP) return initP;
    initP = open().then(function (db) {
      return Promise.all(STORES.map(function (s) {
        return idbGetAll(db, s).catch(function () { return []; });
      })).then(function (lists) {
        STORES.forEach(function (s, i) { mem[s] = lists[i] || []; });
        return migrateLegacy(db);
      }).then(function () {
        ready = true;
        emit('');
        return true;
      });
    }).catch(function (e) {
      failed = true;
      console.warn('[XYDB] 初始化失败，退化为内存模式：', e && e.message);
      return false;
    });
    return initP;
  }

  /* ---------------- 通用读写 ---------------- */
  function get(store, id) {
    if (!mem[store]) return null;
    for (var i = 0; i < mem[store].length; i++) {
      if (mem[store][i].id === id) return mem[store][i];
    }
    return null;
  }
  function all(store, opts) {
    var list = (mem[store] || []).filter(function (r) {
      return (opts && opts.deleted) ? true : !r.deletedAt;
    });
    return list;
  }
  function put(store, obj) {
    if (!mem[store]) mem[store] = [];
    var old = obj && obj.id ? get(store, obj.id) : null;
    var rec = normRec(store, obj);
    if (old) {
      rec.createdAt = old.createdAt;
      rec.version = (old.version || 0) + 1;
      rec.updatedAt = now();
    }
    var i = -1;
    for (var k = 0; k < mem[store].length; k++) if (mem[store][k].id === rec.id) { i = k; break; }
    if (i > -1) mem[store][i] = rec; else mem[store].push(rec);
    if (store === 'todos') mirrorLegacyTodos();
    if (ready) {
      open().then(function (db) { return idbPut(db, store, rec); }).catch(function () {});
    }
    emit(store);
    return rec;
  }
  function remove(store, id) {
    if (!mem[store]) return;
    var keep = mem[store].filter(function (r) { return r.id !== id; });
    if (keep.length === mem[store].length) return;
    mem[store] = keep;
    if (store === 'todos') mirrorLegacyTodos();
    if (ready) open().then(function (db) { return idbDel(db, store, id); }).catch(function () {});
    emit(store);
  }
  function softDel(store, id) {
    var r = get(store, id);
    if (!r) return null;
    return put(store, Object.assign({}, r, { deletedAt: now() }));
  }
  function restore(store, id) {
    var r = get(store, id);
    if (!r) return null;
    return put(store, Object.assign({}, r, { deletedAt: null }));
  }
  /* 导出的忠实副本（含软删除记录） */
  function dump(store) { return (mem[store] || []).map(clone); }
  /* 整表替换（恢复备份 / 导入用） */
  function replaceStore(store, recs) {
    if (!mem[store]) mem[store] = [];
    mem[store] = arr(recs).map(function (r) { return normRec(store, r); });
    if (store === 'todos') mirrorLegacyTodos();
    if (ready) {
      open().then(function (db) { return idbClearPut(db, store, mem[store]); }).catch(function () {});
    }
    emit(store);
  }
  function bulkImport(store, recs, mode) {
    var added = 0, updated = 0, skipped = 0;
    arr(recs).forEach(function (raw) {
      var rec = normRec(store, raw);
      var old = get(store, rec.id);
      if (!old) {
        mem[store].push(rec);
        added++;
      } else if (mode === 'replace' || (+rec.updatedAt || 0) >= (+old.updatedAt || 0)) {
        var merged = Object.assign({}, old, rec, {
          createdAt: old.createdAt,
          version: (old.version || 0) + 1,
          updatedAt: Math.max(old.updatedAt || 0, rec.updatedAt || 0)
        });
        var i = mem[store].indexOf(old);
        mem[store][i] = merged;
        updated++;
      } else { skipped++; }
    });
    if (store === 'todos') mirrorLegacyTodos();
    if (ready) {
      open().then(function (db) {
        return Promise.all(mem[store].map(function (r) { return idbPut(db, store, r).catch(function () {}); }));
      }).catch(function () {});
    }
    emit(store);
    return { added: added, updated: updated, skipped: skipped };
  }

  /* ---------------- 待办：与 #/todo（todo.js 的 localStorage 模型）互通 ----------------
     todo.js 的字段是短名（t / due / pri / at / dt），数据层用长名；两边同一份数据，
     谁改了都同步镜像回去，老页面与工作台永远看到同一份。 */
  function todosLegacy() {
    return mem.todos.filter(function (r) { return !r.deletedAt; }).map(function (r) {
      return { id: r.id, t: r.title, done: !!r.done, due: r.due || '', pri: r.pri | 0,
               at: r.createdAt, dt: r.doneAt || 0 };
    });
  }
  function mirrorLegacyTodos() {
    if (!ready) return;
    try {
      localStorage.setItem(LEGACY_TODO, JSON.stringify({ v: 1, items: todosLegacy() }));
    } catch (e) {}
  }
  function saveLegacyTodos(items) {
    if (!ready) return;
    var list = arr(items).map(function (it) {
      return { id: str(it.id), t: str(it.t).slice(0, 200), done: !!it.done,
               due: str(it.due).slice(0, 10), pri: it.pri === 2 ? 2 : (it.pri === 1 ? 1 : 0),
               at: +it.at || now(), dt: +it.dt || 0 };
    });
    var seen = {};
    list.forEach(function (it) {
      seen[it.id] = 1;
      var old = get('todos', it.id);
      if (!old) {
        put('todos', todoFromLegacy(it));
      } else {
        var changed = old.deletedAt || old.title !== it.t || !!old.done !== it.done ||
          (old.due || '') !== it.due || (old.pri | 0) !== it.pri || (old.doneAt || 0) !== it.dt;
        if (changed) {
          put('todos', Object.assign({}, old, {
            deletedAt: null, title: it.t, done: it.done, due: it.due, pri: it.pri,
            doneAt: it.dt
          }));
        }
      }
    });
    mem.todos.slice().forEach(function (r) {
      if (!seen[r.id] && !r.deletedAt) softDel('todos', r.id);
    });
    mirrorLegacyTodos();
  }

  /* ---------------- 附件（图片粘贴 / 上传）：dataURL 存 attachments ---------------- */
  function saveAttachment(dataUrl, name, mime) {
    var rec = normRec('attachments', {
      id: uid('att'), type: 'attachment', title: str(name) || '图片',
      dataUrl: str(dataUrl), mime: str(mime) || 'image/jpeg', size: str(dataUrl).length
    });
    put('attachments', rec);
    return rec.id;
  }
  function attUrl(id) {
    var r = get('attachments', str(id));
    return r ? r.dataUrl : '';
  }

  /* ---------------- 设置项（settings 表） ---------------- */
  function getSetting(id, dflt) {
    var r = get('settings', id);
    return r ? (r.value !== undefined ? r.value : dflt) : dflt;
  }
  function setSetting(id, value) {
    var old = get('settings', id);
    var rec = normRec('settings', Object.assign({}, old || {}, {
      id: id, type: 'setting', title: id, value: value
    }));
    if (old) rec.version = (old.version || 0) + 1;
    var i = -1;
    for (var k = 0; k < mem.settings.length; k++) if (mem.settings[k].id === id) { i = k; break; }
    if (i > -1) mem.settings[i] = rec; else mem.settings.push(rec);
    if (ready) open().then(function (db) { return idbPut(db, 'settings', rec); }).catch(function () {});
    emit('settings');
    return rec;
  }

  var api = {
    NAME: NAME, STORES: STORES, mem: mem,
    init: init, on: on,
    isReady: function () { return ready; }, hasFailed: function () { return failed; },
    uid: uid, normRec: normRec,
    get: get, all: all, put: put, remove: remove, softDel: softDel, restore: restore,
    dump: dump, replaceStore: replaceStore, bulkImport: bulkImport,
    todosLegacy: todosLegacy, saveLegacyTodos: saveLegacyTodos, mirrorLegacyTodos: mirrorLegacyTodos,
    saveAttachment: saveAttachment, attUrl: attUrl,
    getSetting: getSetting, setSetting: setSetting,
    /* 等数据层就绪后回调（已就绪立即执行） */
    ready: function (fn) {
      if (ready || failed) { fn(ready); return; }
      init().then(function (ok) { fn(ok); });
    }
  };
  /* 启动即异步开库（不阻塞首屏；页面用 isReady 判断） */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  return api;
})();
