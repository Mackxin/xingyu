/* 壹号栈 · 聊天室（#/chat）
   ============================================================================
   一个没有后端的聊天室。消息不走服务器存储，只经公共 MQTT broker 转发：

       你 ──wss──▶ 公共 broker ──wss──▶ 别人
                    （只转发，不留存）

   所以「刷新就消失」不是靠代码去删，是它本来就没存 —— 浏览器内存里的数组
   是唯一的副本，页面一重载，数组没了，聊天记录就没了。

   为什么不用 WebRTC 纯 P2P（那样消息连 broker 都看不到）：
   手机运营商普遍上 CGNAT，打洞成功率很低，而免费的公共 TURN 中继已经
   基本不可用了。访客九成是手机，纯 P2P 对他们等于连不上。
   走 broker 至少「一定连得上」，代价是 broker 能看到明文 —— 所以别在这儿
   说真名、电话、密码。

   MQTT 客户端是手写的（约 200 行），只做这个场景要用的几帧：
   CONNECT / CONNACK / SUBSCRIBE / SUBACK / PUBLISH(QoS 0) / PINGREQ / PINGRESP。
   不上 mqtt.js 是因为那份压缩后一百多 KB，为了一页聊天不值得。
   ========================================================================= */
(function () {
  'use strict';

  /* ---------------- 常量 ---------------- */
  var BROKERS = [
    { url: 'wss://broker-cn.emqx.io:8084/mqtt', name: 'EMQX 国内' },
    { url: 'wss://broker.emqx.io:8084/mqtt',    name: 'EMQX 国际' },
    { url: 'wss://test.mosquitto.org:8081/mqtt', name: 'Mosquitto 测试' }
  ];
  var TOPIC_HEAD = 'yihaozhan/chat/v1/';
  /* 公共大厅的房间码：所有人共用这一个，打开站点填个名字就能直接聊。
     「想开房间」的人再自己生成一个码，那个码只有拿到链接的人知道。 */
  var LOBBY = 'LOBBY';
  /* 桌面端浮窗的断点：跟 CSS 里 .chat-dock 的显示条件（min-width:961px）对齐。
     窄屏不浮窗 —— 360px 的框会盖掉大半个屏幕，还不如整页。 */
  var DOCK_MIN_W = 961;
  var KEEPALIVE = 60;          // 秒，MQTT 保活（宁可长一点，见下面的可见性说明）
  var PING_EVERY = 20000;      // 毫秒，比保活短一点，别让 broker 先超时
  var HI_EVERY = 8000;         // 毫秒，在线心跳
  var PEER_TTL = 24000;        // 毫秒，多久没动静算离线
  var RECONNECT_MAX = 15000;   // 毫秒，重连间隔上限（指数退避）
  var CONNECT_TIMEOUT = 7000;  // 毫秒，一个 broker 连不上就换下一个
  var MAX_MSG = 800;           // 单条消息最多几个字
  var KEEP_MSGS = 300;         // 内存里最多留几条（超出从头丢）

  /* ---------------- 内存状态 ----------------
     msg 是唯一的副本，页面重载即空 —— 这就是「刷新就消失」。 */
  var S = {
    room: '',
    name: '',
    myId: '',
    msgs: [],
    peers: {},        // id -> { name, last }
    sent: {},         // 自己发过的消息 id，用来忽略 broker 回显
    ws: null,
    state: 'idle',    // idle | connecting | open | closed
    brokerName: '',
    brokerIdx: -1,
    retry: 0,
    timers: {},
    bound: false,     // 事件只绑一次
    lastRoom: ''      // 上一次渲染时的房间，用来判断要不要重建
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* 站点的 esc 在 app.js 内部，拿不到，自己留一份 —— 聊天内容全是别人输进来的，
     任何一个字符都可能带标签，必须转义。 */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function hhmm(ts) {
    var d = new Date(ts || Date.now());
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function rid(n) {
    var s = '', A = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (var i = 0; i < n; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }
  /* 房间码：去掉 0/o/1/i/l 这类念出来会搞混的字符 */
  function newRoom() {
    var A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', s = '';
    for (var i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }
  /* 房间码统一转大写：有人手输小写、有人从链接拿到大写，如果不归一，
     就是两个不同的 topic，两边都以为自己在房间里、可谁都收不到谁。 */
  function normRoom(r) { return String(r || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 24); }

  /* ---------------- 桌面浮窗（v199） ----------------
     桌面端不再跳整页：右下角浮一个聊天框，翻页 / 看文章时它一直在。
     浮窗和整页复用同一套渲染（消息列表、输入框都是同一个 id），
     所以 repaint / pushMsg / bindRoom 一行不用改 —— 代价是「同一时刻页面上
     只能有一份 #chatList」，所以：① 浮窗与整页互斥；② 浮窗一关就从 DOM 里摘掉。 */
  var DK = {
    open: false,
    room: '',
    root: null,
    bound: false,
    min: false,       // 是不是缩成了小胶囊
    unread: 0,        // 缩着的时候别人说了几句
    zoom: false,      // 是不是放大了（520×760）
    roomPanel: false, // 房间面板（换房间 / 输码）是不是抽出来了
    park: false       // v204 常驻胶囊态；v205 起它是「在后台听着」的，会保持连接
  };

  function lastRoom() {
    var r = '';
    try { r = normRoom(localStorage.getItem('xingyu.chat.room') || ''); } catch (e) {}
    return r || LOBBY;
  }
  function rememberRoom(r) {
    try { localStorage.setItem('xingyu.chat.room', r); } catch (e) {}
  }
  /* v205：这个浏览器进过聊天室没有。
     常驻胶囊要「关着也收消息」就得挂一条 WebSocket，但第一次来的人
     不该悄悄连上公共 broker —— 白耗流量，还让大厅人数虚高。
     所以只有进过一次（localStorage 里有房间码）才在后台保持连接。 */
  function chatUsed() {
    try { return !!String(localStorage.getItem('xingyu.chat.room') || '').trim(); }
    catch (e) { return false; }
  }
  function dockWanted() {
    return window.matchMedia('(min-width:' + DOCK_MIN_W + 'px)').matches;
  }
  function hue(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }

  /* ---------------- MQTT 3.1.1 over WebSocket ----------------
     浏览器里只有 WebSocket，MQTT 得自己按字节拼。下面几帧就够了。 */
  var TD = window.TextDecoder ? new TextDecoder('utf-8') : null;
  var TE = window.TextEncoder ? new TextEncoder('utf-8') : null;

  function utf8(s) {
    if (TE) return TE.encode(s);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function unutf8(u8) {
    if (TD) return TD.decode(u8);
    var s = '';
    for (var i = 0; i < u8.length; i++) {
      var c = u8[i];
      if (c < 0x80) s += String.fromCharCode(c);
      else if (c < 0xe0) { s += String.fromCharCode(((c & 31) << 6) | (u8[++i] & 63)); }
      else { s += String.fromCharCode(((c & 15) << 12) | ((u8[++i] & 63) << 6) | (u8[++i] & 63)); }
    }
    return s;
  }
  /* 剩余长度：每字节 7 位，最高位当「还有下一字节」 */
  function vbi(n) {
    var out = [];
    do {
      var d = n % 128; n = Math.floor(n / 128);
      if (n > 0) d |= 0x80;
      out.push(d);
    } while (n > 0);
    return out;
  }
  function u16(n) { return [(n >> 8) & 0xff, n & 0xff]; }
  function cat() {
    var arrs = [], len = 0, i;
    for (i = 0; i < arguments.length; i++) { arrs.push(arguments[i]); len += arguments[i].length; }
    var out = new Uint8Array(len), off = 0;
    for (i = 0; i < arrs.length; i++) { out.set(arrs[i], off); off += arrs[i].length; }
    return out;
  }
  function str16(s) { var b = utf8(s); return cat(new Uint8Array(u16(b.length)), b); }

  function frameConnect(clientId) {
    var body = cat(
      str16('MQTT'),                 // 协议名
      new Uint8Array([4]),           // 协议级别 3.1.1
      new Uint8Array([0x02]),        // 连接标志：clean session（每次都是新会话）
      new Uint8Array(u16(KEEPALIVE)),
      str16(clientId)
    );
    return cat(new Uint8Array([0x10]), new Uint8Array(vbi(body.length)), body);
  }
  function frameSubscribe(topic, pid) {
    var body = cat(new Uint8Array(u16(pid)), str16(topic), new Uint8Array([0]));
    return cat(new Uint8Array([0x82]), new Uint8Array(vbi(body.length)), body);
  }
  function framePublish(topic, payload) {
    var body = cat(str16(topic), payload);
    /* 0x30：type 3 (PUBLISH) + flags 0，也就是 QoS 0、不 retain。
       不 retain 是关键：retain 会让 broker 把最后一条永久存着，
       新进来的人立刻看到「历史」，就跟「刷新就没」这件事打架了。 */
    return cat(new Uint8Array([0x30]), new Uint8Array(vbi(body.length)), body);
  }

  /* ---------------- 连接 ---------------- */
  function closeSocket() {
    var t = S.timers;
    if (t.ping) { clearInterval(t.ping); t.ping = 0; }
    if (t.hi) { clearInterval(t.hi); t.hi = 0; }
    if (t.retry) { clearTimeout(t.retry); t.retry = 0; }
    if (t.timeout) { clearTimeout(t.timeout); t.timeout = 0; }
    if (t.peer) { clearInterval(t.peer); t.peer = 0; }
    if (S.ws) {
      S.ws.onopen = S.ws.onmessage = S.ws.onclose = S.ws.onerror = null;
      try { S.ws.close(); } catch (e) {}
      S.ws = null;
    }
  }

  function setState(st, note) {
    S.state = st;
    paintStatus(note);
  }

  function connect() {
    if (!S.room) return;
    closeSocket();
    var idx = (S.brokerIdx + 1) % BROKERS.length;
    /* 第一次从「国内」开始；之后轮着试，一圈都不行就等一会儿再来 */
    if (S.retry > 0 && idx === 0 && S.brokerIdx === BROKERS.length - 1) {
      S.brokerIdx = -1;
      idx = 0;
    }
    S.brokerIdx = idx;
    var b = BROKERS[idx];
    S.brokerName = b.name;
    setState('connecting', b.name);

    var ws;
    try {
      /* 第二个参数是子协议，EMQX / Mosquitto 的 WS 入口都要这个「mqtt」 */
      ws = new WebSocket(b.url, 'mqtt');
    } catch (e) {
      failAndRetry();
      return;
    }
    ws.binaryType = 'arraybuffer';
    S.ws = ws;

    var buf = new Uint8Array(0);
    var opened = false;

    S.timers.timeout = setTimeout(function () {
      if (!opened) { try { ws.close(); } catch (e) {} }
    }, CONNECT_TIMEOUT);

    ws.onopen = function () {
      opened = true;
      if (S.timers.timeout) { clearTimeout(S.timers.timeout); S.timers.timeout = 0; }
      try { ws.send(frameConnect('xy' + rid(10))); } catch (e) {}
    };

    ws.onmessage = function (ev) {
      var chunk;
      if (ev.data instanceof ArrayBuffer) chunk = new Uint8Array(ev.data);
      else if (typeof ev.data === 'string') chunk = utf8(ev.data);
      else return;
      buf = cat(buf, chunk);

      /* WebSocket 的消息边界不等于 MQTT 的包边界，得自己按「固定头 + 剩余长度」切 */
      while (true) {
        if (buf.length < 2) return;
        var type = buf[0] >> 4;
        var rl = 0, mul = 1, i = 1, complete = false;
        while (i < buf.length && i <= 4) {
          var byte = buf[i++];
          rl += (byte & 0x7f) * mul;
          mul *= 128;
          if (!(byte & 0x80)) { complete = true; break; }
        }
        if (!complete) return;
        var total = i + rl;
        if (buf.length < total) return;
        var pkt = buf.subarray(0, total);
        var body = buf.subarray(i, total);
        buf = buf.subarray(total);

        if (type === 2) {                     // CONNACK
          var rc = body.length > 1 ? body[1] : 1;
          if (rc === 0) {
            S.retry = 0;
            setState('open', b.name);
            try { ws.send(frameSubscribe(TOPIC_HEAD + S.room, 1)); } catch (e) {}
            /* 心跳：PINGREQ 让 broker 知道我还活着；HI 让房间里的人知道我在 */
            S.timers.ping = setInterval(function () {
              try { ws.send(new Uint8Array([0xc0, 0x00])); } catch (e) {}
            }, PING_EVERY);
            S.timers.hi = setInterval(sayHi, HI_EVERY);
            S.timers.peer = setInterval(function () { prunePeers(); paintPeople(); }, 4000);
            setTimeout(sayHi, 120);
          } else {
            failAndRetry();               // 拒绝连接（鉴权/配额），换一台
          }
        } else if (type === 3) {              // PUBLISH
          var flags = pkt[0] & 0x0f;
          var qos = (flags >> 1) & 3;
          var tl = (body[0] << 8) | body[1];
          var topic = unutf8(body.subarray(2, 2 + tl));
          var off = 2 + tl + (qos > 0 ? 2 : 0);
          if (topic === TOPIC_HEAD + S.room) onPayload(unutf8(body.subarray(off)));
        } else if (type === 13) {             // PINGRESP，活着就行
          /* noop */
        }
      }
    };

    ws.onclose = function () {
      if (S.ws !== ws) return;            // 已经被换掉了，别重复处理
      S.ws = null;
      if (S.timers.ping) { clearInterval(S.timers.ping); S.timers.ping = 0; }
      if (S.timers.hi) { clearInterval(S.timers.hi); S.timers.hi = 0; }
      setState('closed');
      failAndRetry();
    };
    ws.onerror = function () { /* onclose 会紧跟着来，统一在那儿处理 */ };
  }

  function failAndRetry() {
    if (!S.room || S.state === 'idle') return;
    S.retry++;
    var wait = Math.min(1200 * Math.pow(1.6, Math.min(S.retry, 6)), RECONNECT_MAX);
    if (S.timers.retry) clearTimeout(S.timers.retry);
    S.timers.retry = setTimeout(function () {
      S.timers.retry = 0;
      if (S.room) connect();
    }, wait);
  }

  function disconnect() {
    /* 走之前喊一声。不发的话，别人那边要等 24 秒心跳超时才知道我走了 ——
       列表上挂着个已经关掉的页面，比直接消失更让人困惑。
       ws.close() 之前发出去的数据会先排队发完，所以这里不用等。 */
    if (S.ws && S.state === 'open' && S.room) {
      try {
        S.ws.send(framePublish(TOPIC_HEAD + S.room,
          utf8(JSON.stringify({ t: 'bye', i: S.myId }))));
      } catch (e) {}
    }
    S.room = '';
    closeSocket();
    setState('idle');
    S.peers = {};
  }

  /* ---------------- 收发 ---------------- */
  function publish(obj) {
    if (!S.ws || S.state !== 'open') return false;
    try {
      S.ws.send(framePublish(TOPIC_HEAD + S.room, utf8(JSON.stringify(obj))));
      return true;
    } catch (e) { return false; }
  }
  function sayHi() {
    publish({ t: 'hi', i: S.myId, n: S.name, at: Date.now() });
  }
  function prunePeers() {
    var now = Date.now(), dirty = false;
    for (var k in S.peers) {
      if (now - S.peers[k].last > PEER_TTL) { delete S.peers[k]; dirty = true; }
    }
    return dirty;
  }
  function onPayload(txt) {
    var d;
    try { d = JSON.parse(txt); } catch (e) { return; }
    if (!d || typeof d !== 'object') return;

    if (d.t === 'hi') {
      /* 心跳。对方现在还可能在等我先报一次，所以我一收到陌生人就先回敬一次 —— 
         两边都这么干，最多互发两轮就停（各自 8 秒一次）。 */
      if (d.i && d.i !== S.myId) {
        var known = S.peers[d.i];
        S.peers[d.i] = { name: String(d.n || '匿名').slice(0, 16) || '匿名', last: Date.now() };
        if (!known) sayHi();
        paintPeople();
      }
      return;
    }
    if (d.t === 'bye') {
      if (d.i && S.peers[d.i]) { delete S.peers[d.i]; paintPeople(); }
      return;
    }
    if (d.t === 'msg') {
      if (!d.i || S.sent[d.i]) return;         // 自己发的，broker 会原样送回来，忽略
      var body = String(d.m || '').slice(0, MAX_MSG);
      if (!body) return;
      /* 顺手把他当作在线：能不靠心跳就推断出来，列表更及时 */
      if (d.u && d.u !== S.myId) {
        S.peers[d.u] = { name: String(d.n || '匿名').slice(0, 16), last: Date.now() };
        paintPeople();
      }
      pushMsg({
        id: d.i,
        name: String(d.n || '匿名').slice(0, 16) || '匿名',
        text: body,
        at: Number(d.at) || Date.now(),
        mine: false
      });
    }
  }

  function pushMsg(m) {
    S.msgs.push(m);
    if (S.msgs.length > KEEP_MSGS) S.msgs.splice(0, S.msgs.length - KEEP_MSGS);
    /* 缩小成小胶囊的时候，别人说话就在胶囊上冒未读数，并轻弹一下 */
    if (DK.min && !m.mine) {
      DK.unread++;
      paintDockMini();
      if (DK.root) {
        var el = DK.root;
        el.classList.remove('is-pop');
        /* v211：原来用 `void el.offsetWidth` 强制重排来重播动画 ——
           那是同步渲染阻塞，来消息的那一帧正好卡住。改成下一帧再加类。 */
        requestAnimationFrame(function () {
          el.classList.add('is-pop');
        });
        clearTimeout(DK.popT);
        DK.popT = setTimeout(function () { el.classList.remove('is-pop'); }, 620);
      }
    }
    var list = $('#chatList');
    if (!list) return;
    /* 空态那张列表里没有 .chat-pad（弹簧），直接追加的话第一条消息会贴在最上面。
       第一条进来时整块重画一次最省事，顺带把占位也换掉。 */
    if (!list.querySelector('.chat-pad')) { repaint(); return; }
    /* 第一条消息进来时先把「还没人说话」的占位撤掉 */
    var empty = list.querySelector('.chat-empty');
    if (empty) empty.remove();
    var nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    list.insertAdjacentHTML('beforeend', msgHtml(m, S.msgs[S.msgs.length - 2]));
    /* 只给刚插进来的这条淡入（v202）：整屏重画的话每条消息都会闪一遍 */
    var fresh = list.lastElementChild;
    if (fresh) fresh.classList.add('is-fresh');
    if (nearBottom || m.mine) list.scrollTop = list.scrollHeight;
  }
  function system(text) {
    var list = $('#chatList');
    if (!list) return;
    list.insertAdjacentHTML('beforeend',
      '<div class="chat-sys"><span>' + esc(text) + '</span></div>');
    list.scrollTop = list.scrollHeight;
  }

  function send(text) {
    text = String(text || '').replace(/\s+$/, '');
    if (!text) return;
    text = text.slice(0, MAX_MSG);
    if (S.state !== 'open') {
      system('还没连上，这条没发出去');
      return;
    }
    var id = rid(12);
    var obj = { t: 'msg', i: id, u: S.myId, n: S.name, m: text, at: Date.now() };
    if (!publish(obj)) { system('发送失败，等连上再试'); return; }
    S.sent[id] = 1;
    pushMsg({ id: id, name: S.name, text: text, at: obj.at, mine: true });
  }

  /* ---------------- 渲染 ---------------- */
  function msgHtml(m, prev) {
    /* 自己的消息不印名字 —— 「我」是谁不需要每行都说一遍，只留时间。
       别人的：同一个人连着说几句时，只在第一句上印名字和时间，
       后面几句光是气泡（跟聊天软件一样）。不然十行里十次「小林 00:09」，
       看着像表格不像对话。 */
    var same = !!(prev && !prev.mine && !m.mine &&
      prev.name === m.name && (m.at - prev.at) < 300000);
    var meta = '';
    if (!m.mine) {
      meta = '<div class="chat-msg__meta">' + (same ? '' :
        '<span class="chat-msg__who" style="--h:' + hue(m.name) + '">' + esc(m.name) + '</span>') +
        '<time>' + hhmm(m.at) + '</time>' +
      '</div>';
    } else {
      meta = '<div class="chat-msg__meta"><time>' + hhmm(m.at) + '</time></div>';
    }
    /* v211：对方的头像是名字首字的小方牌（颜色跟名字同一套 hue）——
       站内到处是这种小图标块，只有裸名字的聊天列表看着像半成品。
       自己这边不加头像：右边那条渐变气泡已经够醒目，再加一颗反而挤。 */
    var av = m.mine ? '' :
      '<span class="chat-msg__av" style="--h:' + hue(m.name) + '" aria-hidden="true">' +
        esc(String(m.name || '匿').slice(0, 1)) + '</span>';
    return '<div class="chat-msg' + (m.mine ? ' is-mine' : '') + (same ? ' is-chain' : '') + '">' +
      av +
      '<div class="chat-msg__col">' + meta +
        '<div class="chat-msg__bubble">' + esc(m.text).replace(/\n/g, '<br>') + '</div>' +
      '</div>' +
    '</div>';
  }

  function lobbyHtml() {
    var last = '';
    try { last = localStorage.getItem('xingyu.chat.name') || ''; } catch (e) {}
    return '<section class="page page--chat">' +
      '<div class="page-head page-head--chat">' +
        '<h1>聊天室</h1>' +
        '<p>不用登录，不存记录。关掉页面，说过的话就没了。</p>' +
      '</div>' +
      '<div class="chat-lobby">' +
        '<label class="chat-field">' +
          '<span>你的昵称</span>' +
          '<input id="chatName" type="text" maxlength="16" placeholder="随便取一个" value="' + esc(last) + '" ' +
            'autocomplete="off" spellcheck="false" />' +
        '</label>' +
        '<p class="chat-lobby__tip" id="chatTip" hidden>先填个昵称，别人好认出你</p>' +
        /* v197：主按钮改成「直接开聊」——访客填个名字就能进公共大厅，
           不用先造一个房间码。开房间挪到下面当第二种选择。 */
        '<div class="chat-lobby__acts">' +
          '<button class="btn btn--primary" type="button" id="chatLobby">直接开聊</button>' +
        '</div>' +
        '<p class="chat-lobby__sub">进的是公共大厅，所有打开这个站的人都在里面。' +
          '想跟某个人单独聊，就在下面开个房间，把链接发给他。</p>' +
        '<div class="chat-lobby__or"><span>或者</span></div>' +
        '<div class="chat-lobby__acts">' +
          '<button class="btn btn--ghost" type="button" id="chatNew">开一个新房间</button>' +
        '</div>' +
        '<div class="chat-join">' +
          '<input id="chatCode" type="text" maxlength="24" placeholder="房间码，比如 K7M2QX9P" ' +
            'autocomplete="off" spellcheck="false" autocapitalize="characters" />' +
          '<button class="btn btn--ghost" type="button" id="chatGo">进入</button>' +
        '</div>' +
        '<p class="chat-note">消息经公共 MQTT 服务器转发，不留存；服务器那端理论上能看到内容。' +
          '别在这里发真名、电话、密码这类东西。</p>' +
      '</div>' +
    '</section>';
  }

  function roomHtml() {
    /* 房间码从地址里取，不读 S.room ——
       渲染发生在 bind 之前，那时 S.room 还是空的，直接读会印出一个空胶囊。 */
    var code = S.room || normRoom((window.__xyChatRoom && window.__xyChatRoom()) || '');
    /* 大厅不挂那个房间码胶囊：LOBBY 是给 topic 用的，摆在标题上像串口令，
       访客看不出「这就是所有人都在的那个地方」。 */
    var isLobby = code === LOBBY;
    return '<section class="page page--chat">' +
      '<div class="page-head page-head--chat">' +
        '<h1>' + (isLobby ? '公共大厅' :
          '聊天室 <span class="chat-code" id="chatCodeShow">' + esc(code) + '</span>') + '</h1>' +
        '<p class="chat-sub">' +
          '<span class="chat-dot" id="chatDot"></span>' +
          '<span id="chatStatus">正在连接…</span>' +
          '<span class="chat-sub__sep">·</span>' +
          '<span id="chatPeople">1 人</span>' +
        '</p>' +
      '</div>' +
      /* v203：整页也有成员列表 —— 手机上点开聊天就是这一页，没有浮窗那块房间面板 */
      '<div class="chat-members" id="chatMembers" data-xy-members></div>' +
      '<div class="chat-wrap" id="chatWrap">' +
        '<div class="chat-hint">消息不保存 · 刷新即清空</div>' +
        '<div class="chat-list" id="chatList"></div>' +
        '<form class="chat-input" id="chatForm" autocomplete="off">' +
          '<input id="chatText" type="text" maxlength="800" placeholder="说点什么…" ' +
            'autocomplete="off" spellcheck="false" enterkeyhint="send" />' +
          '<button class="chat-send" type="submit" aria-label="发送">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 8 6 8z"/></svg>' +
          '</button>' +
        '</form>' +
      '</div>' +
      '<div class="chat-foot">' +
        '<button class="link-btn" type="button" id="chatCopy">' +
          (isLobby ? '复制大厅链接' : '复制邀请链接') + '</button>' +
        '<span class="sep">·</span>' +
        '<button class="link-btn" type="button" id="chatClear">清屏</button>' +
        '<span class="sep">·</span>' +
        '<a class="link-btn" href="#/chat">换个房间</a>' +
      '</div>' +
    '</section>';
  }

  /* ---------------- 桌面浮窗骨架 ----------------
     头部两行：上面标题，下面连接状态 + 人数。整页那套 page-head / chat-foot
     在这里都换成紧凑版 —— 浮窗只有 360px 宽，照搬整页会挤成三行。 */
  function dockHtml() {
    return '<div class="chat-dock__full">' +
      '<div class="chat-dock__bar">' +
      /* v201：左上角这颗改成「放大」—— 点一下把浮窗撑大（520×760），
         再点一次回到常规尺寸。两个图标叠在一个按钮里，由 .is-zoom 决定显示哪个。 */
      '<button class="chat-dock__min chat-dock__zoom" id="dockZoom" type="button" aria-label="放大聊天窗" title="放大">' +
        '<svg class="z-out" viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>' +
        '<svg class="z-in" viewBox="0 0 24 24"><path d="M4 13.5h6.5V20M20 10.5h-6.5V4M13.5 10.5L20 4M10.5 13.5L4 20"/></svg>' +
      '</button>' +
      /* v202：标题整块是按钮 —— 点它抽出房间面板（开新房间 / 输码 / 回大厅） */
      '<button class="chat-dock__tt" id="dockRoomBtn" type="button" aria-expanded="false" title="切换房间">' +
        '<b><span id="dockTitle">公共大厅</span><i class="chat-dock__chev" aria-hidden="true"></i></b>' +
        '<span class="chat-dock__state"><i class="chat-dot" id="chatDot"></i>' +
          '<span id="chatStatus">正在连接…</span>' +
          '<span class="chat-dock__n" id="chatPeople">1 人</span></span>' +
      '</button>' +
      '<button class="chat-dock__me" id="dockMe" type="button" title="点一下改昵称"></button>' +
      /* 收成右下角小胶囊的入口挪到右上角（一条横线，跟窗口的最小化同一个位置感） */
      '<button class="chat-dock__x" id="dockMin" type="button" aria-label="缩小聊天窗" title="收成小窗">' +
        '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg></button>' +
      '<button class="chat-dock__x" id="dockClose" type="button" aria-label="关闭聊天">' +
        '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
    '</div>' +
    /* 房间面板：默认高度 0（见 .chat-dock__room），点标题才抽出来 */
    '<div class="chat-dock__room" id="dockRoom" aria-hidden="true">' +
      '<div class="chat-dock__roomIn">' +
        '<span class="dock-room__lbl">当前房间</span>' +
        '<div class="dock-room__now">' +
          '<span class="dock-room__code" id="dockRoomCode">LOBBY</span>' +
        '</div>' +
        /* v203：在线成员。谁在这个房间里一眼看全，自己那颗带「我」标记。
           人数不是另外数的 —— paintMembers() 直接按 S.peers 现算，和头部「N 人在线」同源 */
        '<div class="dock-room__mem">' +
          '<span class="dock-room__lbl">在线成员 <b id="dockMemN">1</b></span>' +
          '<div class="dock-memlist" id="dockMembers" data-xy-members></div>' +
        '</div>' +
        '<div class="dock-room__acts">' +
          '<button class="dock-btn dock-btn--main" type="button" id="dockNewRoom">开个新房间</button>' +
          '<button class="dock-btn" type="button" id="dockLobby">回公共大厅</button>' +
        '</div>' +
        '<form class="dock-room__join" id="dockJoinForm" autocomplete="off">' +
          '<input id="dockJoinCode" type="text" maxlength="24" placeholder="输入房间码进入" ' +
            'autocomplete="off" spellcheck="false" autocapitalize="characters" />' +
          '<button class="dock-btn" type="submit">进入</button>' +
        '</form>' +
        '<p class="dock-room__tip">房间码只有拿到链接的人知道。消息不保存，关掉窗口就没了。</p>' +
      '</div>' +
    '</div>' +
    '<div class="chat-dock__body">' +
      '<div class="chat-dock__tip">消息不保存 · 刷新即清空</div>' +
      '<div class="chat-list" id="chatList"></div>' +
    '</div>' +
    '<form class="chat-input chat-input--dock" id="chatForm" autocomplete="off">' +
      '<input id="chatText" type="text" maxlength="800" placeholder="说点什么…" ' +
        'autocomplete="off" spellcheck="false" enterkeyhint="send" />' +
      '<button class="chat-send" type="submit" aria-label="发送">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 8 6 8z"/></svg>' +
      '</button>' +
    '</form>' +
    '<div class="chat-dock__foot">' +
      '<button class="link-btn" type="button" id="chatCopy">复制大厅链接</button>' +
      '<span class="sep">·</span>' +
      '<button class="link-btn" type="button" id="chatClear">清屏</button>' +
      '<span class="sep">·</span>' +
      /* v202：不跳整页 —— 就地抽出房间面板 */
      '<button class="link-btn" type="button" id="chatSwap">换个房间</button>' +
    '</div>' +
    '</div>' +
    /* 缩小态：一条小胶囊。仍在连着，收到别人说话时冒未读数并轻弹一下 */
    '<div class="chat-dock__mini" id="dockMini" role="button" tabindex="0" aria-label="展开聊天室">' +
      '<span class="chat-dock__miniIco" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24"><path d="M20.6 11.7a8 8 0 0 1-11.9 7.1L4 20.4l1.5-4.5a8 8 0 1 1 15.1-4.2z"/>' +
        '<circle cx="8.6" cy="11.6" r=".9" fill="currentColor" stroke="none"/>' +
        '<circle cx="12" cy="11.6" r=".9" fill="currentColor" stroke="none"/>' +
        '<circle cx="15.4" cy="11.6" r=".9" fill="currentColor" stroke="none"/></svg>' +
      '</span>' +
      '<b class="chat-dock__miniTx" id="dockMiniTitle">公共大厅</b>' +
      '<i class="chat-dot" id="dockMiniDot"></i>' +
      '<span class="chat-dock__miniN" id="dockMiniN" hidden></span>' +
    '</div>';
  }

  function ensureDock() {
    if (DK.root && DK.root.parentNode) return DK.root;
    /* 上一个还在播关闭动画（is-closing）就先摘掉：留着一份带 #chatList 的空壳，
       重开时消息会灌进看不见的那份 */
    var stale = $$('.chat-dock');
    for (var i = 0; i < stale.length; i++) {
      if (stale[i].parentNode) stale[i].parentNode.removeChild(stale[i]);
    }
    var el = document.createElement('div');
    el.className = 'chat-dock';
    el.id = 'chatDock';
    el.setAttribute('role', 'complementary');
    el.setAttribute('aria-label', '聊天室');
    el.innerHTML = dockHtml();
    document.body.appendChild(el);
    DK.root = el;
    DK.bound = false;
    return el;
  }

  function paintDockTitle() {
    if (!DK.root) return;
    /* v204：常驻胶囊只是个入口，写「聊天室」最直白。
       已经连上、只是收起来的时候才写真实房间 —— 那时候知道自己在哪儿有用。 */
    var label = DK.park ? '聊天室'
      : (DK.room === LOBBY ? '公共大厅' : '房间 ' + DK.room);
    var t = $('#dockTitle', DK.root);
    if (t) t.textContent = label;   /* 只是文字节点，旁边的小三角不受影响 */
    var mt = $('#dockMiniTitle', DK.root);
    if (mt) mt.textContent = label;
    var mini = $('#dockMini', DK.root);
    if (mini) mini.setAttribute('aria-label', DK.park ? '打开聊天室' : '展开聊天室');
    var me = $('#dockMe', DK.root);
    if (me) me.textContent = S.name || '我';
    var copy = $('#chatCopy', DK.root);
    if (copy) copy.textContent = DK.room === LOBBY ? '复制大厅链接' : '复制邀请链接';
    /* 房间面板里那块「当前房间」：大厅印 LOBBY 会让人以为要记这串码，
       直接写「公共大厅」更像人话；只有真房间才用等宽字体排码 */
    var rc = $('#dockRoomCode', DK.root);
    if (rc) {
      var isCode = DK.room !== LOBBY;
      rc.textContent = isCode ? DK.room : '公共大厅';
      rc.classList.toggle('is-code', isCode);
    }
    /* 已经在大厅了，「回公共大厅」那颗就没意义，灰掉 */
    var lb = $('#dockLobby', DK.root);
    if (lb) {
      var atLobby = DK.room === LOBBY;
      lb.disabled = atLobby;
      lb.style.opacity = atLobby ? '.45' : '';
      lb.style.cursor = atLobby ? 'default' : '';
    }
  }
  /* 缩小态那颗未读角标。0 条就整个藏起来，不显示「0」。 */
  function paintDockMini() {
    if (!DK.root) return;
    var n = $('#dockMiniN', DK.root);
    if (!n) return;
    if (DK.unread > 0) {
      n.textContent = DK.unread > 99 ? '99+' : String(DK.unread);
      n.hidden = false;
    } else {
      n.hidden = true;
      n.textContent = '';
    }
  }
  /* 放大 / 还原。两种尺寸共用同一份 DOM，只切容器尺寸 + 两个图标 */
  function setZoom(on) {
    if (!DK.root) return;
    DK.zoom = !!on;
    DK.root.classList.toggle('is-zoom', DK.zoom);
    document.body.classList.toggle('is-dock-zoom', DK.zoom);
    var b = $('#dockZoom', DK.root);
    if (b) {
      b.setAttribute('aria-label', DK.zoom ? '还原聊天窗' : '放大聊天窗');
      b.setAttribute('title', DK.zoom ? '还原' : '放大');
    }
    /* 撑大的一点尾巴：等过渡走完把列表拉到底，别停在中间 */
    var list = $('#chatList', DK.root);
    if (list) setTimeout(function () { list.scrollTop = list.scrollHeight; }, 480);
  }
  function toggleZoom() {
    if (!DK.root) return;
    if (DK.min) { restoreDock(); setZoom(true); return; }
    setZoom(!DK.zoom);
  }
  /* v204：桌面端常驻的「聊天室」小胶囊。
     v205：它不再是「纯入口」—— 关掉聊天窗之后连接不拆，别人说话就在胶囊上
     冒未读红点，点开看见的就是刚才那几句（还是同一个房间、同一条连接）。
     跟 is-min 共用同一套 DOM 和样式：省一份节点，动画也还是那套。 */
  function parkDock() {
    if (!dockWanted() || DK.open) return;
    var root = ensureDock();
    DK.park = true;
    DK.min = true;
    DK.unread = 0;
    DK.roomPanel = false;
    root.hidden = false;
    root.classList.remove('is-closing', 'is-zoom', 'is-open', 'is-pop', 'is-room');
    root.classList.add('is-min', 'is-park');
    document.body.classList.add('has-chatdock', 'is-dock-min');
    document.body.classList.remove('is-dock-zoom');
    paintDockTitle();
    paintStatus();
    paintDockMini();
    bindDock(root);
    armIdle();
  }

  /* v205：胶囊在后台盯着房间 —— 收消息、冒未读，但不弹窗也不出声。
     已经连着就什么都不用做（关窗时我们没断线，这里只是别让「还没连」的状态干等）。
     第一次来的访客不连：见 chatUsed() 那段。 */
  function armIdle() {
    if (!DK.park || DK.open) return;
    if (!chatUsed()) return;
    var r = S.room || DK.room || lastRoom();
    if (!r) return;
    if (!S.myId) S.myId = rid(8);
    if (!S.name) {
      try { S.name = (localStorage.getItem('xingyu.chat.name') || '').trim(); } catch (e) {}
      if (!S.name) S.name = '访客' + Math.floor(Math.random() * 900 + 100);
    }
    S.room = normRoom(r);
    if (!DK.room) DK.room = S.room;
    if (S.state !== 'open' && S.state !== 'connecting' && !S.timers.retry) connect();
  }
  /* 彻底收走（只在窗口被拖窄到手机宽度时用：小屏走整页，不留浮的入口）。
     v205：这里必须断线 —— 胶囊没了，后台再挂着一条 WebSocket 就是白耗电。 */
  function destroyDock() {
    var root = DK.root;
    disconnect();
    S.msgs = []; S.sent = {}; S.peers = {};
    DK.open = false;
    DK.park = false;
    DK.min = false;
    DK.zoom = false;
    DK.room = '';
    DK.unread = 0;
    DK.roomPanel = false;
    DK.root = null;
    DK.bound = false;
    if (root && root.parentNode) root.parentNode.removeChild(root);
    document.body.classList.remove('has-chatdock', 'is-dock-min', 'is-dock-zoom');
    var btn = $('#chatBtn');
    if (btn) { btn.classList.remove('is-on'); btn.removeAttribute('aria-pressed'); }
  }

  function minimizeDock() {
    if (!DK.root || DK.min) return;
    if (DK.zoom) setZoom(false);
    /* 收成胶囊时把房间面板一起收掉：胶囊里没有面板的位置，
       留着的话展开后先看到一块面板、聊天内容被压扁 */
    if (DK.roomPanel) setRoomPanel(false);
    DK.park = false;      /* 这是「连着但收起来」，不是常驻入口 */
    DK.root.classList.remove('is-park');
    DK.min = true;
    DK.unread = 0;
    paintDockTitle();
    paintStatus();
    paintDockMini();
    DK.root.classList.add('is-min');
    document.body.classList.add('is-dock-min');
  }
  function restoreDock() {
    if (!DK.root || !DK.min) return;
    DK.min = false;
    DK.unread = 0;
    paintDockMini();
    DK.root.classList.remove('is-min');
    DK.root.classList.remove('is-pop');
    document.body.classList.remove('is-dock-min');
    /* 展开后把视线带回最新一条 */
    var list = $('#chatList', DK.root);
    if (list) list.scrollTop = list.scrollHeight;
  }

  /* 昵称：点一下弹原生输入框。浮窗里塞一整个表单就为一格名字不值当，
     想认真起名的话整页大厅那边也有同样的格子。 */
  function askName() {
    var v = window.prompt('你的昵称（最多 16 个字）', S.name || '');
    if (v === null) return;
    v = String(v).trim().slice(0, 16);
    if (!v || v === S.name) return;
    S.name = v;
    try { localStorage.setItem('xingyu.chat.name', v); } catch (e) {}
    paintDockTitle();
    sayHi();   /* 已经在房间里：让别人那边也换成新名字 */
  }

  /* 房间面板：点标题抽出来 / 再点收回去。
     DOM 一直挂着，只切 .is-room —— 靠 CSS 的 max-height 过渡做动画。 */
  function setRoomPanel(on) {
    if (!DK.root) return;
    DK.roomPanel = !!on;
    DK.root.classList.toggle('is-room', DK.roomPanel);
    var b = $('#dockRoomBtn', DK.root);
    if (b) b.setAttribute('aria-expanded', DK.roomPanel ? 'true' : 'false');
    var p = $('#dockRoom', DK.root);
    if (p) p.setAttribute('aria-hidden', DK.roomPanel ? 'false' : 'true');
    /* 面板展开时把输入框清一遍，别留上一次输剩的码 */
    if (DK.roomPanel) {
      var inp = $('#dockJoinCode', DK.root);
      if (inp) { inp.value = ''; }
    }
  }

  /* 浮窗内部换房间：不跳页、不重载 —— 网页端把大厅也做成浮的（v202）之后，
     这条就是「开新房间 / 输码 / 回大厅」的唯一去处。 */
  function switchRoom(code) {
    var r = normRoom(code);
    if (r.length < 4 && r !== LOBBY) return false;
    if (!r) r = LOBBY;
    if (r === DK.room) { setRoomPanel(false); return true; }
    /* 换房间先按 disconnect 走：它会喊一声 bye，别人那边立刻少一个人 */
    disconnect();
    S.msgs = []; S.sent = {}; S.peers = {};
    S.retry = 0; S.brokerIdx = -1; S.brokerName = '';
    S.room = r;
    DK.room = r;
    rememberRoom(r);
    /* 房间码也写进地址：复制地址栏 / 刷新都还在这个房间；
       用 replaceState 不新增历史条目，也不会跳去整页聊天。 */
    try { history.replaceState(null, '', '#/chat/' + r); } catch (e) {}
    setRoomPanel(false);
    paintDockTitle();
    repaint();
    if (DK.root) {
      var list = $('#chatList', DK.root);
      if (list) list.scrollTop = 0;
    }
    connect();          // 连上之后 connect() 自己会补一次 sayHi
    return true;
  }

  function openDock(room, opts) {
    if (!dockWanted()) return false;
    opts = opts || {};
    var want = normRoom(room) || lastRoom();
    var root = ensureDock();
    if (want !== DK.room) {
      /* 换房间必须清干净，否则新房间收不到、老房间还在收 */
      disconnect();
      S.msgs = []; S.sent = {}; S.retry = 0;
      S.brokerIdx = -1; S.brokerName = '';
      DK.room = want;
    }
    var wasOpen = DK.open;
    var fromPark = DK.park;   /* 从常驻胶囊点起来的：节点本来就可见，不用等那两帧 */
    DK.open = true;
    DK.park = false;    /* 常驻胶囊 → 真开：从「入口」变回「聊天窗」 */
    S.room = want;
    rememberRoom(want);
    document.body.classList.add('has-chatdock');
    var btn = $('#chatBtn');
    if (btn) { btn.classList.add('is-on'); btn.setAttribute('aria-pressed', 'true'); }
    /* 重新打开一律是展开态（上次缩小过也不记着）。
       未读顺手清掉，并把那颗角标一起藏起来 —— 只清数字不藏的话，
       它会在隐藏的胶囊里留着一个 "1"，下次缩小时又冒出来。 */
    if (DK.min) { DK.min = false; DK.unread = 0; paintDockMini(); }
    if (DK.zoom) { DK.zoom = false; document.body.classList.remove('is-dock-zoom'); }
    root.classList.remove('is-zoom');
    root.classList.remove('is-min');
    root.classList.remove('is-park');
    root.classList.remove('is-pop');
    root.classList.remove('is-closing');
    document.body.classList.remove('is-dock-min');
    if (!S.myId) S.myId = rid(8);
    if (!S.name) {
      try { S.name = (localStorage.getItem('xingyu.chat.name') || '').trim(); } catch (e) {}
      if (!S.name) S.name = '访客' + Math.floor(Math.random() * 900 + 100);
    }
    paintDockTitle();
    bindDock(root);
    repaint();
    if (opts.panel) setRoomPanel(true);
    if (!wasOpen && fromPark) {
      /* 从常驻胶囊长成聊天窗：节点一直可见（不透明度本来就是 1），
         同一帧把 is-park 换成 is-open —— 不透明度连续，只有尺寸一路长开。
         要是也走下面那两帧，会先掉到 0 再亮回来，闪一下。 */
      root.hidden = false;
      root.classList.add('is-open');
    } else if (!wasOpen) {
      /* 关键：从 display:none 变成显示的同一帧加 .is-open，浏览器会认为
         「一开始就是终态」，过渡根本不跑 —— 看着就是啪一下蹦出来。
         先让它以初始态（透明 + 下沉）渲染一帧，下一帧再抬起来。 */
      root.hidden = false;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { if (DK.root === root) root.classList.add('is-open'); });
      });
    } else {
      root.hidden = false;
      root.classList.add('is-open');
    }
    if (S.state !== 'open' && S.state !== 'connecting' && !S.timers.retry) connect();
    return true;
  }

  function bindDock(root) {
    if (DK.bound) return;
    DK.bound = true;
    var closeBtn = $('#dockClose', root);
    if (closeBtn) closeBtn.addEventListener('click', function () { closeDock(); });
    var zoomBtn = $('#dockZoom', root);
    if (zoomBtn) zoomBtn.addEventListener('click', function () { toggleZoom(); });
    var minBtn = $('#dockMin', root);
    if (minBtn) minBtn.addEventListener('click', function () { minimizeDock(); });
    var mini = $('#dockMini', root);
    if (mini) {
      /* v204：常驻态点它要「连上去并展开」，不是 restoreDock —— 后者只是
         把窗口从胶囊撑开，公园态本来就没连，撑开是个空壳。 */
      var openFromMini = function () { if (DK.open) restoreDock(); else openDock(); };
      mini.addEventListener('click', openFromMini);
      mini.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFromMini(); }
      });
    }
    var meBtn = $('#dockMe', root);
    if (meBtn) meBtn.addEventListener('click', askName);

    /* 房间面板（v202）：点标题开合；开新房间 / 回大厅 / 输码都在这块里完成，
       不再跳整页 —— 桌面端大厅本身就是个浮窗。 */
    var roomBtn = $('#dockRoomBtn', root);
    if (roomBtn) roomBtn.addEventListener('click', function () { setRoomPanel(!DK.roomPanel); });
    var newBtn = $('#dockNewRoom', root);
    if (newBtn) newBtn.addEventListener('click', function () { switchRoom(newRoom()); });
    var lobbyBtn = $('#dockLobby', root);
    if (lobbyBtn) lobbyBtn.addEventListener('click', function () {
      if (DK.room === LOBBY) return;
      switchRoom(LOBBY);
    });
    var joinForm = $('#dockJoinForm', root);
    var joinInput = $('#dockJoinCode', root);
    if (joinForm) joinForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = normRoom(joinInput && joinInput.value);
      if (c.length < 4) {
        if (joinInput) { joinInput.focus(); joinInput.select(); }
        return;
      }
      /* 大小写不敏感：normRoom 已经统一转大写 */
      switchRoom(c);
    });
    /* 底部那颗「换个房间」：就地抽面板，不跳整页（v202） */
    var swapBtn = $('#chatSwap', root);
    if (swapBtn) swapBtn.addEventListener('click', function () { setRoomPanel(!DK.roomPanel); });
    /* 老版本残留的整页链接（万一还有）：点它先关浮窗再跳，
       不然整页和浮窗会各有一份 #chatList，消息就灌到看不见的那份里去了 */
    var swap = root.querySelector('a[href="#/chat"]');
    if (swap) swap.addEventListener('click', function () { closeDock(); });
    bindRoom(root);
  }

  function closeDock() {
    if (!DK.open) return;
    /* v205：关掉不再退出房间 —— 连接留着，消息也留着。
       落回胶囊之后照样收得到别人说话，点开就能接着聊（跟微信收起窗口一个意思）。
       真想断线只有两条路：拖窄窗口（destroyDock）或者关掉这个网页（beforeunload）。 */
    DK.open = false;
    DK.min = false;
    DK.unread = 0;
    DK.zoom = false;
    DK.roomPanel = false;
    /* 不摘 has-chatdock / is-dock-min：这颗位置等下就由常驻胶囊接着占，
       先摘掉再挂回去的话，右下角那颗「回到顶部」会左右跳一下。 */
    document.body.classList.remove('is-dock-zoom');
    var btn = $('#chatBtn');
    if (btn) { btn.classList.remove('is-on'); btn.removeAttribute('aria-pressed'); }
    var root = DK.root;
    if (!root || !root.parentNode) { DK.root = null; DK.bound = false; return; }
    /* 窄屏（拖窗口拖窄了）：这里不站浮的入口，整个收走 */
    if (!dockWanted()) { destroyDock(); return; }
    /* 先播关闭动画（淡出 + 下沉），走完不是摘掉节点，而是原地落成
       右下角那颗常驻的「聊天室」胶囊（v204）—— 关掉不等于入口消失。
       期间 is-closing 把 pointer-events 关掉，免得连点两下。 */
    root.classList.add('is-closing');
    setTimeout(function () {
      /* 这 260ms 里又点开了：别把新打开的那份踩掉 */
      if (DK.root !== root || DK.open) return;
      root.classList.remove('is-closing');
      parkDock();
    }, 280);
  }

  function toggleDock() {
    if (DK.open) closeDock();
    else openDock();
  }

  function paintStatus(note) {
    var dot = $('#chatDot'), txt = $('#chatStatus');
    /* 头部 360px 只够一行，broker 名字（“EMQX 国内”）在这里会被截成
       “EMQX …”。它本来也是给排查用的，挪进 title，正文只说连接状态。 */
    var map = {
      open: ['is-ok', '已连接'],
      connecting: ['is-wait', '正在连接…'],
      closed: ['is-bad', '断开了，正在重连'],
      idle: ['is-bad', '未连接']
    };
    var m = map[S.state] || map.idle;
    /* 缩小态没有 #chatDot / #chatStatus（它们在隐藏的那半里），
       所以这两个节点不存在就直接跳过那半，下面的小胶囊另有一份。 */
    if (dot) dot.className = 'chat-dot ' + m[0];
    if (txt) {
      txt.textContent = m[1];
      txt.title = S.state === 'open' ? ('服务器：' + S.brokerName) : '';
    }
    var miniDot = $('#dockMiniDot');
    /* v205 常驻胶囊也有连接了：连上就给绿灯（后台真在听），正在连给黄点。
       万一断了 / 从没连过，就别挂红灯 —— 那颗是「出错了」的意思，
       一个只是待在角落的入口不该长成故障提示，用淡的主题色点。 */
    if (miniDot) {
      var pk = DK.park ? (S.state === 'open' ? 'is-ok'
        : (S.state === 'connecting' ? 'is-wait' : 'is-entry')) : m[0];
      miniDot.className = 'chat-dot ' + pk;
    }
    /* 还没连上就别说「几人在线」—— 那个数字是空的，说了反而像在骗人。
       连上之前把「· N 人在线」整段藏起来。 */
    var on = S.state === 'open';
    var pep = $('#chatPeople'), sep = $('.chat-sub__sep');
    if (pep) pep.style.display = on ? '' : 'none';
    if (sep) sep.style.display = on ? '' : 'none';
  }
  /* 在线成员：自己排第一，其余按最后一次心跳从新到旧。
     两处容器（整页 #chatMembers / 浮窗 #dockMembers）都挂 data-xy-members，
     哪个在场就填哪个 —— 整页和浮窗永远只有一份，不写两个函数。 */
  function memberList() {
    var out = [{ name: (S.name || '我').slice(0, 16), me: true, last: 0 }];
    var arr = [];
    for (var k in S.peers) arr.push({ name: S.peers[k].name, me: false, last: S.peers[k].last || 0 });
    arr.sort(function (a, b) { return b.last - a.last; });
    return out.concat(arr);
  }
  function paintMembers() {
    var list = memberList();
    var html = list.map(function (m) {
      return '<span class="chat-mem' + (m.me ? ' is-me' : '') + '" title="' +
        (m.me ? '你自己' : esc(m.name) + ' · 在房间里') + '">' +
        esc(m.name) + (m.me ? '<i class="chat-mem__tag">我</i>' : '') + '</span>';
    }).join('');
    var nodes = document.querySelectorAll('[data-xy-members]');
    /* v211：每 4 秒一次的刷新里，名单没变就别重建 DOM ——
       重建会连带重算房间面板的高度（它是 max-height 过渡的），
       人数一直不变时白白抖一下，看着就是「卡一下」。 */
    if (html !== paintMembers.last) {
      paintMembers.last = html;
      for (var i = 0; i < nodes.length; i++) nodes[i].innerHTML = html;
    }
    var cnt = document.getElementById('dockMemN');
    /* 还没连上时只有自己一个 —— 那个 1 是真的，照写 */
    if (cnt) cnt.textContent = list.length;
  }
  function paintPeople() {
    var n = 1;
    for (var k in S.peers) n++;
    var el = document.getElementById('chatPeople');
    if (el) el.textContent = n + ' 人在线';
    paintMembers();
  }
  function repaint() {
    var list = $('#chatList');
    if (!list) return;
    /* 头一个 pad 是弹簧：消息少的时候把内容顶到底部（像聊天软件的"从下往上堆"），
       消息多的时候它自己缩到 0。比 justify-content:flex-end 稳 ——
       那个在内容超出容器时会连顶部一起裁掉，滚不上去。 */
    var body = S.msgs.length ? S.msgs.map(function (m, i) { return msgHtml(m, S.msgs[i - 1]); }).join('') :
      /* 空房间不能说「空着」就完事 —— 从链接直接进来的人会以为没连上。
         大厅和自建房间的措辞分开：一个「会有人看见」，一个「只有房间里的人」。 */
      (S.room === LOBBY
        ? '<div class="chat-empty"><b>大厅里还没人说话</b>' +
          '<span>打个招呼吧，打开这个站的人都会看见。消息不留存，刷新就没。</span></div>'
        : '<div class="chat-empty"><b>这里还没有人说话</b>' +
          '<span>打个招呼吧。消息只在你和房间里的人之间转，服务器不留底。</span></div>');
    list.innerHTML = (S.msgs.length ? '<div class="chat-pad"></div>' : '') + body;
    list.scrollTop = list.scrollHeight;
    paintStatus();
    paintPeople();
  }

  /* 高度：聊天要「一屏装完、只有消息区滚动」，不能整页跟着长。
     页头高度随顶栏变化（手机上顶栏三行），所以量一次真实位置再算。 */
  function fitHeight() {
    /* 浮窗的高度是 CSS 写死的（min(560px, 100vh-40px)）；
       这里再去量一屏高度会把它压成一条缝 */
    if (DK.open) return;
    var wrap = $('#chatWrap');
    if (!wrap) return;
    /* 用 offsetTop 一层层往上加，不用 getBoundingClientRect ——
       页面入场动画期间整块带 transform，getBoundingClientRect 会偏，
       算出来的高度就短一截，第一眼看过去底部像被切掉。offsetTop 不受 transform 影响。 */
    var top = 0, n = wrap;
    while (n) { top += n.offsetTop || 0; n = n.offsetParent; }
    top -= (window.pageYOffset || 0);
    var foot = $('.chat-foot');
    var footH = 28;
    if (foot) {
      var fs = getComputedStyle(foot);
      footH = foot.offsetHeight + (parseFloat(fs.marginTop) || 0) + (parseFloat(fs.marginBottom) || 0);
    }
    /* 手机端底部那条主导航是 fixed 的，不占文档流 —— 不把它算进来的话，
       输入框会被它压在底下（截图里「复制邀请链接」只露了一半）。 */
    var dockH = 0;
    var dock = $('#dockNav');
    if (dock && getComputedStyle(dock).display !== 'none') {
      dockH = (dock.offsetHeight || 0) + (parseFloat(getComputedStyle(dock).bottom) || 0) + 10;
    }
    /* 末尾减的 26 = .app 的 padding-bottom(16) + 一点舍入余量。
       聊天页的页脚已经藏了（见 style.css），所以不用再为它留位置。 */
    var h = Math.max(260, Math.min(window.innerHeight - top - footH - dockH - 26, 760));
    wrap.style.height = h + 'px';
    wrap.style.minHeight = '0';
    /* 上面那几个减数是估的，真实页面总还会多出十几像素 —— 结果就是「一屏装完」
       的聊天页还能往下拖一点，拖出来是一片空白，看着像没加载完。
       所以把真实溢出量出来，多出多少扣多少，跑两轮足够收敛。 */
    for (var k = 0; k < 2; k++) {
      var over = document.documentElement.scrollHeight - window.innerHeight;
      if (over <= 0) break;
      h = Math.max(240, h - over);
      wrap.style.height = h + 'px';
    }
  }

  /* ---------------- 交互 ---------------- */
  function go(room) {
    room = normRoom(room);
    if (room.length < 4) { alert('房间码至少 4 位'); return; }
    rememberRoom(room);
    try { history.pushState(null, '', '#/chat/' + room); } catch (e) { location.hash = '#/chat/' + room; }
    if (window.__xySyncHash) window.__xySyncHash();
    else location.reload();
  }

  function bind(app) {
    /* 走到整页 = 浮窗该让位：同时存在两份 #chatList 会让消息灌进看不见的那份 */
    if (DK.open) closeDock();
    if (!S.bound) {
      S.bound = true;
      window.addEventListener('resize', fitHeight);
      window.addEventListener('beforeunload', function () { disconnect(); });
      /* 手机切到别的 App、或者浏览器标签进后台，系统会把 WebSocket 掐掉；
         回来的时候没人通知我们，页面看着还「已连接」，其实一句话都发不出去。
         这里盯着可见性：一回到前台，还没连上就立刻补一次。 */
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && S.room && S.state !== 'open' && !S.timers.retry) connect();
      });
    }
    /* 房间变了就把上一次的东西全部作废：换房间、从大厅进来、切走以后再回来，
       都走这一条。不这么做会出现「进了新房间，还在收老房间的消息」。 */
    var want = normRoom((window.__xyChatRoom && window.__xyChatRoom()) || '');
    if (want !== S.room) {
      /* 先走 disconnect（它会喊一声 bye），再换房间号 ——
         直接 closeSocket 的话别人那边不知道我走了，要干等 24 秒心跳超时。 */
      disconnect();
      S.room = want;
      S.msgs = [];
      S.sent = {};
      S.retry = 0;
      S.brokerIdx = -1;
      S.brokerName = '';
    }

    if (!S.room) {
      paintPeople();
      bindLobby(app);
      return;
    }

    if (!S.myId) S.myId = rid(8);
    if (!S.name) {
      try { S.name = (localStorage.getItem('xingyu.chat.name') || '').trim(); } catch (e) {}
      if (!S.name) S.name = '访客' + Math.floor(Math.random() * 900 + 100);
    }

    bindRoom(app);
    repaint();
    fitHeight();
    if (S.state !== 'open' && S.state !== 'connecting' && !S.timers.retry) connect();
  }

  function bindLobby(app) {
    var nameEl = $('#chatName', app);
    var codeEl = $('#chatCode', app);
    var tipEl = $('#chatTip', app);
    function keepName() {
      var v = (nameEl.value || '').trim().slice(0, 16);
      try { localStorage.setItem('xingyu.chat.name', v); } catch (e) {}
      return v;
    }
    /* 没填昵称就把人留在原地并说明白 —— 以前只是 focus 一下，
       输入框本来就亮着，看着像点了没反应。 */
    function needName() {
      if (nameEl) {
        nameEl.focus();
        if (tipEl) tipEl.hidden = false;
      }
    }
    if (nameEl) nameEl.addEventListener('input', function () {
      if (tipEl && (nameEl.value || '').trim()) tipEl.hidden = true;
    });
    /* v197：直接进公共大厅 —— 不生成房间码，所有人进的是同一个话题 */
    var lobbyBtn = $('#chatLobby', app);
    if (lobbyBtn) lobbyBtn.addEventListener('click', function () {
      if (!keepName()) { needName(); return; }
      go(LOBBY);
    });
    var newBtn = $('#chatNew', app);
    if (newBtn) newBtn.addEventListener('click', function () {
      if (!keepName()) { needName(); return; }
      go(newRoom());
    });
    function joinByCode() {
      if (!keepName()) { needName(); return; }
      var c = normRoom(codeEl.value);
      if (c.length < 4) { codeEl.focus(); return; }
      go(c);
    }
    var goBtn = $('#chatGo', app);
    if (goBtn) goBtn.addEventListener('click', joinByCode);
    if (codeEl) codeEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); joinByCode(); }
    });
  }

  function bindRoom(app) {
    var form = $('#chatForm', app);
    var input = $('#chatText', app);
    if (form && input) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        send(input.value);
        input.value = '';
        input.focus();
      });
      /* 桌面上回车就发（表单默认行为已经处理），手机上也是。
         输入法组字中的回车不能当发送 —— 中文选字时会误触。
         App 内置浏览器里「键盘右下角那颗发送键」不一定走表单提交（实测只提交了
         输入法的文本、没触发 submit），所以这里显式拦一次回车再手动提交。 */
      input.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        if (e.isComposing) { e.preventDefault(); return; }
        e.preventDefault();
        if (form.requestSubmit) form.requestSubmit();
        else { send(input.value); input.value = ''; }
      });
    }
    var copyBtn = $('#chatCopy', app);
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var url = location.origin + location.pathname + '#/chat/' + S.room;
      /* 还原成按钮原本的文案 —— 大厅那颗写的是「复制大厅链接」，房间是「复制邀请链接」。 */
      var label = copyBtn.textContent;
      var done = function () {
        copyBtn.textContent = '已复制';
        setTimeout(function () { copyBtn.textContent = label; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { fallback(url, done); });
      } else fallback(url, done);
    });
    var clearBtn = $('#chatClear', app);
    if (clearBtn) clearBtn.addEventListener('click', function () {
      S.msgs = [];
      var list = $('#chatList');
      if (list) list.innerHTML = '';
      system('屏幕已清空（别人那边还在）');
    });
  }

  function fallback(url, done) {
    var ta = document.createElement('textarea');
    ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    ta.remove();
  }

  /* ---------------- 对外 ---------------- */
  window.XYChat = {
    /* 首次进入返回骨架；注意骨架里不带消息 —— 消息由 bind 之后 repaint 灌，
       因为 softRender 会把 #app 整个重画，DOM 会没，内存里的 msgs 不能没。 */
    render: function () {
      return normRoom(window.__xyChatRoom && window.__xyChatRoom()) ? roomHtml() : lobbyHtml();
    },
    bind: bind,
    leave: function () {
      /* 浮窗还开着就不许断 —— 它本来就是「跟着你翻页」的东西，
         切到导航页 / 文章页正是它该在的时候。
         v205：落成常驻胶囊时也一样，后台得继续听着才收得到消息。 */
      if (DK.open || DK.park) return;
      /* 切到别的页面：断开，别让它在后台挂着白耗电 */
      disconnect();
      S.lastRoom = '';
    },
    /* 桌面浮窗 */
    openDock: openDock,
    closeDock: closeDock,
    /* v204：app.js 首屏替桌面端挂常驻胶囊（模块是懒加载的，chat.js 自己不知道首屏） */
    parkDock: parkDock,
    toggleDock: toggleDock,
    /* v202：从 #/chat 整页路由接管过来时用 —— app.js 渲染前把路由改回首页，
       再调这个把浮窗打开（带房间码 / 打开房间面板） */
    enterDock: function (room, panel) { return openDock(room || '', { panel: !!panel }); },
    dockOpen: function () { return DK.open; },
    dockWanted: dockWanted,
    /* 排障用：一眼看出浮窗在哪一档、连没连上、攒了几条未读 */
    dockState: function () {
      return { state: S.state, room: S.room, park: DK.park, min: DK.min,
               open: DK.open, unread: DK.unread, peers: Object.keys(S.peers).length };
    }
  };

  /* 窗口从宽拖到窄：浮窗没地方站了，收起来让人走整页。
     反过来拖宽回来：常驻胶囊得补上（这次会话里可能压根没建过）。 */
  window.addEventListener('resize', function () {
    if (!dockWanted()) { if (DK.root) destroyDock(); return; }
    if (!DK.root) parkDock();
  });

  /* 首屏给桌面端挂上常驻的「聊天室」胶囊。
     等一拍再挂：app.js 还在渲染首屏，直接进 #/chat/CODE 的会被 enterDock
     抢在前面 —— parkDock 里 `if (DK.open) return` 会让路，不会把浮窗踩掉。 */
  function bootPark() {
    if (dockWanted() && !DK.root) parkDock();
  }
  if (document.readyState === 'complete') setTimeout(bootPark, 500);
  else window.addEventListener('load', function () { setTimeout(bootPark, 500); });
})();
