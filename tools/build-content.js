#!/usr/bin/env node
/* =========================================================================
   壹号栈 · 内容构建器
   -------------------------------------------------------------------------
   content/site.json（一个文件，全站内容）  →  assets/js/site-data.js

   为什么要这一步：站点是纯静态的，读的是 <script> 里那份 window.SITE_DATA；
   把 JSON 变成这一份，网页 / App / 后台都不用改运行时代码。

   用法：
       node tools/build-content.js            构建 + 校验
       node tools/build-content.js --check    只校验，不写文件
       node tools/build-content.js --quiet    只报错

   写错了（少个逗号、日期不成形）当场报**第几行第几列**，并且不写盘 ——
   线上不会因为一次手滑变成白页。
   ========================================================================= */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = path.resolve(__dirname, '..');
const SRC = path.join(REPO, 'content/site.json');
const CONTENT = path.join(REPO, 'content');
const OUT = path.join(REPO, 'assets/js/site-data.js');
/* v195：内容拆成三份产物 —— 首屏只下第一份。
   site-data.js    页面外壳要的东西：外观配置 + 首页卡片 + 文章 + 几个数字（约 40 KB）
   site-nav.js     50 个分类 / 两千条链接（约 250 KB）—— 进「导航」才下
   site-feed.js    七百多条分享（约 120 KB）—— 进「分享 / 文章 / 标签」才下
   为什么要拆：以前三样挤在一个文件里，首页为了显示四个统计数字，
   就得把两千条链接全下完（手机 4G 上多花 1~2 秒）。 */
const OUT_NAV = path.join(REPO, 'assets/js/site-nav.js');
const OUT_FEED = path.join(REPO, 'assets/js/site-feed.js');

const quiet = process.argv.includes('--quiet');
const checkOnly = process.argv.includes('--check');

const problems = [];   /* 阻断：不修好就不生成 */
const warns = [];      /* 提醒：老数据里本来就有，照搬不拦 */
function fail(where, msg) { problems.push(where + '：' + msg); }
function warn(where, msg) { warns.push(where + '：' + msg); }

/* ---------------------------------------------------------------- 读文件 */

/* JSON.parse 的报错只给 position，换算成「第几行第几列」才找得到 */
function lineOf(text, pos) {
  const before = text.slice(0, pos);
  const line = before.split('\n').length;
  const col = pos - before.lastIndexOf('\n');
  return line + ' 行 ' + col + ' 列';
}

function readSource() {
  if (!fs.existsSync(SRC)) {
    /* 老结构还在的话，给一句能照做的提示，而不是「文件不见了」。
       v169 之前的 content/ 是 nav.json / feed.json / posts/*.md 一堆文件，
       那些文件现在已经没人读了 —— 唯一的内容源是 site.json。 */
    if (fs.existsSync(path.join(CONTENT, 'nav.json'))) {
      fail('content/site.json', '不见了，只剩 v168 那批老文件（nav.json 等），它们已经没人读了。'
        + '去后台「发布上线 → ⬇ 导出 site.json」重新导一份放进来。');
    } else {
      fail('content/site.json', '不见了 —— 后台「发布上线 → ⬇ 导出 site.json」导一份放进来');
    }
    return null;
  }
  const text = fs.readFileSync(SRC, 'utf8');
  try {
    return JSON.parse(text);
  } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    fail('content/site.json', m
      ? '第 ' + lineOf(text, Number(m[1])) + ' 附近写错了（' + e.message + '）'
      : e.message);
    return null;
  }
}

/* ------------------------------------------------------------------ 校验 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function checkDate(where, d) {
  if (!d) { fail(where, '缺少 date（格式 2026-11-26）'); return false; }
  if (!DATE_RE.test(String(d))) { fail(where, 'date 要写成 2026-11-26 这样，现在是「' + d + '」'); return false; }
  return true;
}

/* ------------------------------------------------------- 首页收款码自动外置
   为什么要有这一步：
   后台「首页内容 → 收款码」上传的图是 data URL（整张图 base64 塞在 json 里）。
   一张码 base64 后 170~210KB，两张近 400KB ——
   · site-data.js 被撑大，首屏白多下四百来 KB；
   · gen-app-json 有 150KB 上限（app.json 不能被两张码顶到 1MB），
     超限的码会被跳过 → **App 首页只剩一个 ☕ 空壳，没有二维码**。
   2026-11-29 手工把 src 改成 assets/support/alipay.jpg 修过一次，
   12-01 小宝在后台发了一次内容，整份 home 又被草稿里的 data URL 盖回来 —— 同一个病复发。
   所以不能只改一次数据：**烘焙时自动把大图落盘成文件、引用换成相对路径**。
   后台爱怎么存怎么存，产物永远是外置的。
   ⚠️ 只处理超过 20KB 的 data URL，小的（图标之类）留着内联，省一次请求。
   ⚠️ 文件名按序号稳定（sponsor-1/2/…），同一张图重复烘只会覆盖同名文件，
      不会每烘一次就多出一堆新文件。 */
const CODE_DIR = path.join(REPO, 'assets/support');
const CODE_INLINE_MAX = 20000;
const EXT_BY_MIME = { jpeg: 'jpg', jpg: 'jpg', png: 'png', webp: 'webp', gif: 'gif' };
const codeExternalized = [];

/* data URL 头里的 mime 不一定可信：后台把 PNG 存成 image/jpeg 是常事。
   按文件头（magic bytes）认真实格式，扩展名跟内容一致 ——
   否则 CDN 会按 .jpg 回 Content-Type: image/jpeg，里头却是 PNG 字节。 */
function sniffExt(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buf.length > 4 && buf.toString('ascii', 0, 4) === 'GIF8') return 'gif';
  return '';
}

function externalizeCodes(site) {
  const home = site && site.home;
  if (!home || !Array.isArray(home.sponsorCodes)) return;
  home.sponsorCodes.forEach(function (c, i) {
    if (!c || typeof c.src !== 'string') return;
    const s = c.src.trim();
    if (!/^data:image\//i.test(s) || s.length <= CODE_INLINE_MAX) return;
    const m = /^data:image\/([a-z0-9.+-]+);base64,(.*)$/i.exec(s);
    if (!m) return;
    const buf = Buffer.from(m[2], 'base64');
    const ext = sniffExt(buf) || EXT_BY_MIME[m[1].toLowerCase()] || 'png';
    const name = 'sponsor-' + (i + 1) + '.' + ext;
    try {
      fs.mkdirSync(CODE_DIR, { recursive: true });
      fs.writeFileSync(path.join(CODE_DIR, name), buf);
    } catch (e) {
      warn('首页收款码', '第 ' + (i + 1) + ' 张落盘失败（' + e.message + '），这张在 App 里会看不到');
      return;
    }
    c.src = 'assets/support/' + name;
    codeExternalized.push(name + '（原 ' + Math.round(s.length / 1024) + ' KB 内联）');
  });
}

/* ---------------------------------------------- v225：分享卡片图 / 广告图外置
   后台「分享 → 卡片图片」和「广告 → 广告图」上传的都是 data URL。
   大图塞进 site-feed.js / site-data.js 会白白撑大产物（还会被 SW 缓存优先钉住）。
   烘焙时把 >20KB 的 data URL 落盘成文件、引用换成相对路径：
     assets/feed/feed-<sha1前10位>.<ext>
     assets/ad/ad-<sha1前10位>.<ext>
   文件名取内容哈希：加删其它条目不会让已有文件名漂移，同一张图重复烘只会覆盖同一个文件。 */
const extImages = [];
function externalizeImg(s, dirRel, prefix, label) {
  if (typeof s !== 'string') return s;
  const t = s.trim();
  if (!/^data:image\//i.test(t) || t.length <= CODE_INLINE_MAX) return t;
  const m = /^data:image\/([a-z0-9.+-]+);base64,(.*)$/i.exec(t);
  if (!m) return t;
  const buf = Buffer.from(m[2], 'base64');
  const ext = sniffExt(buf) || EXT_BY_MIME[m[1].toLowerCase()] || 'png';
  const name = prefix + '-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10) + '.' + ext;
  try {
    const dir = path.join(REPO, dirRel);
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, name);
    if (!fs.existsSync(p) || !fs.readFileSync(p).equals(buf)) fs.writeFileSync(p, buf);
  } catch (e) {
    warn(label, '图片落盘失败（' + e.message + '），这张先留着内联');
    return t;
  }
  extImages.push(dirRel + '/' + name + '（原 ' + Math.round(t.length / 1024) + 'KB）');
  return dirRel + '/' + name;
}

function main() {
  const root = readSource();
  if (!root) { report(); return; }

  /* ---------- 外观 / 站点信息 ---------- */
  const site = (root.site && typeof root.site === 'object') ? root.site : {};
  if (!root.site) fail('content/site.json', '缺少 site 这一段（站名、主题、首页文案都在里面）');

  /* 收款码先外置，再往下走 —— gen-app-json 直接吃 site-data.js，顺序别反 */
  if (!checkOnly) externalizeCodes(site);

  /* ---------- 导航 ---------- */
  const nav = Array.isArray(root.nav) ? root.nav : [];
  if (!Array.isArray(root.nav)) fail('nav', '要是数组 [ … ]（分类列表）');
  const catIds = new Set();
  let linkCount = 0;
  nav.forEach(function (c, i) {
    const where = 'nav 第 ' + (i + 1) + ' 个分类';
    if (!c || typeof c !== 'object') { fail(where, '不是一个对象'); return; }
    if (!c.name) fail(where, '缺少 name（分类名）');
    if (!c.id) c.id = 'cat-' + i;
    if (catIds.has(c.id)) fail(where, 'id「' + c.id + '」跟前面重复了');
    catIds.add(c.id);
    if (!Array.isArray(c.links)) { fail(where, 'links 要是数组'); return; }
    c.links.forEach(function (l, j) {
      const w = where + ' 第 ' + (j + 1) + ' 条';
      if (!l || !l.n) fail(w, '缺少 n（站点名）');
      else if (!l.u) fail(w, '「' + l.n + '」缺少 u（链接）');
      linkCount++;
      /* 顺手去掉空字段，产物更小 */
      Object.keys(l).forEach(function (k) {
        if (l[k] === '' || l[k] == null) delete l[k];
      });
    });
  });

  /* ---------- 分享 ---------- */
  const feed = Array.isArray(root.feed) ? root.feed : [];
  if (!Array.isArray(root.feed)) fail('feed', '要是数组 [ … ]（分享条目）');
  const feedKeys = new Set();
  feed.forEach(function (f, i) {
    const where = 'feed 第 ' + (i + 1) + ' 条';
    if (!f || typeof f !== 'object') { fail(where, '不是一个对象'); return; }
    if (!f.title) fail(where, '缺少 title');
    else if (!f.url) warn(where, '「' + f.title + '」没有 url（纯文字分享，能显示但点不动）');
    checkDate(where, f.date);
    const k = String(f.date || '') + '|' + String(f.title || '');
    if (feedKeys.has(k)) {
      /* 不算错：同一天写两条同名分享是允许的。只是「今日精选」按
         「日期|标题」认条，会分不清是哪一条 —— 提醒一句就好 */
      warn(where, '跟前面某条同日期同标题，首页「今日精选」会分不清是哪条');
    }
    feedKeys.add(k);
    if (f.tags && !Array.isArray(f.tags)) fail(where, 'tags 要写成 ["工具", "前端"]');
    /* v225：pin（置顶）/ img（卡片缩略图）。空值顺手剔掉，别每一条都带俩空键 */
    if (!f.pin) delete f.pin;
    else if (f.pin !== true) f.pin = true;
    if (f.img != null && typeof f.img !== 'string') {
      warn(where, 'img 要写成图片地址字符串，已忽略');
      delete f.img;
    }
    if (f.img === '') delete f.img;
    if (f.img && !checkOnly) f.img = externalizeImg(f.img, 'assets/feed', 'feed', where + ' 的卡片图片');
  });
  /* v225：分享页广告图（site.ad.img）同样外置 */
  if (site.ad && typeof site.ad === 'object' && site.ad.img && typeof site.ad.img === 'string' && !checkOnly) {
    site.ad.img = externalizeImg(site.ad.img, 'assets/ad', 'ad', '分享页广告图');
  }
  /* 日期新的排前面，同一天保持你排的顺序 */
  feed.sort(function (a, b) {
    return String((b && b.date) || '').localeCompare(String((a && a.date) || ''));
  });

  /* ---------- 首页卡片 ----------
     前台真正读的是 site.home.entries（window.XY_CONFIG.home.entries），
     顶层 entries 只是老格式的备份。两份写得不一样时，过去是静默各写各的 ——
     结果就是「后台改了卡片、页面上没变」，或者点了卡片不跳。这里点出来。 */
  const entries = Array.isArray(root.entries) ? root.entries : [];
  if (root.entries && !Array.isArray(root.entries)) fail('entries', '要是数组');
  const homeEntries = (root.site && root.site.home && Array.isArray(root.site.home.entries))
    ? root.site.home.entries : null;
  if (homeEntries && JSON.stringify(homeEntries) !== JSON.stringify(entries)) {
    console.log('· 首页卡片有两份，写得不一样：');
    console.log('    顶层 entries                 ' + entries.length + ' 张  ← 产物里这份前台不用');
    console.log('    site.home.entries            ' + homeEntries.length + ' 张  ← 前台读这份，后台「首页内容」改的也是它');
    console.log('  要不要对齐自己决定，但记住：看页面效果永远以 site.home.entries 为准。');
  }
  /* 卡片链接写成 #/home 就是首页自己 —— 点了原地不动，看着像「打不开」。
     2026-11-27 真实踩过：「关于壹号栈」那张这么写，用户点了以为坏了。 */
  (homeEntries || entries).forEach(function (e) {
    if (!e || typeof e !== 'object') return;
    if (String(e.route || '') === '#/home') {
      console.log('· 首页卡片「' + (e.title || '(没名字)') + '」的链接写成了 #/home（就是首页自己），点了不会跳走。');
      console.log('    想去关于页就写 #/about，想去导航页写 #/nav。');
    }
  });

  /* ---------- 文章 ---------- */
  const posts = Array.isArray(root.posts) ? root.posts : [];
  if (root.posts && !Array.isArray(root.posts)) fail('posts', '要是数组（一篇文章一个对象）');
  const seen = new Set();
  posts.forEach(function (p, i) {
    const where = 'posts 第 ' + (i + 1) + ' 篇' + (p && p.title ? '「' + p.title + '」' : '');
    if (!p || typeof p !== 'object') { fail(where, '不是一个对象'); return; }
    if (!p.id) p.id = 'post-' + i;
    if (!p.title) fail(where, '缺少 title（文章标题）');
    checkDate(where, p.date);
    if (seen.has(p.id)) fail(where, 'id「' + p.id + '」跟别的文章重复了');
    seen.add(p.id);
    if (!Array.isArray(p.tags)) p.tags = p.tags ? [String(p.tags)] : [];
    p.body = String(p.body == null ? '' : p.body).replace(/\s+$/, '');
    if (!p.body) fail(where, '正文是空的');
    if (!p.excerpt) {
      /* 没写摘要就用正文第一段，别让列表页空着 */
      const first = p.body.split(/\n\s*\n/).filter(Boolean)[0] || '';
      p.excerpt = first.replace(/[#>*`\-\[\]]/g, '').trim().slice(0, 90);
    }
    if (!p.pin) delete p.pin;
  });
  /* 日期新的在前；同一天按 id 排，保证产物逐字节稳定 */
  posts.sort(function (a, b) {
    return String(b.date).localeCompare(String(a.date)) || String(a.id).localeCompare(String(b.id));
  });

  if (problems.length) { report(); return; }
  if (warns.length && !quiet) {
    console.log('· 有 ' + warns.length + ' 条提醒（不影响发布）：');
    warns.slice(0, 8).forEach(function (w) { console.log('    · ' + w); });
    if (warns.length > 8) console.log('    · …还有 ' + (warns.length - 8) + ' 条');
  }

  /* 首页标题上方那行「最后更新 · 2026-12-02」缺省取哪天：烘焙这一刻就是这次发布，
     所以把当天写进产物（后台手填了 site.topDate 就用他填的，前台优先读那个）。 */
  const now = new Date();
  let builtAt = now.getFullYear() + '-' +
    String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');

  /* 首页只需要「今日精选」那几条 + 几个数字，不需要两千条链接和七百条分享。
     here 这一步把首页那几条挑出来，剩下的丢给 site-nav.js / site-feed.js。 */
  const homeCfg = (root.site && root.site.home) || {};
  const picks = Array.isArray(homeCfg.featuredPicks) ? homeCfg.featuredPicks : [];
  const feedKeyOf = function (f) { return String((f && f.date) || '') + '|' + String((f && f.title) || ''); };
  const homeFeed = picks.length
    ? picks.map(function (k) {
        for (let i = 0; i < feed.length; i++) if (feedKeyOf(feed[i]) === k) return feed[i];
        return null;
      }).filter(Boolean)
    : feed.slice(0, Math.max(1, homeCfg.featuredCount || 6));

  const counts = { cats: nav.length, links: linkCount, feed: feed.length, posts: posts.length };
  /* v237：内容指纹 rev —— 分类/分享/文章任一变化都会变，内容没变则不变。
     两处用它：① 本地草稿记下起草时的 rev，对不上就作废（防旧草稿盖新内容）；
     ② 懒加载包 URL 的 ?b= 指纹，线上改内容但没升版本号时也不会被 SW 缓存钉住旧包。 */
  const rev = crypto.createHash('sha1')
    .update(JSON.stringify({ nav: nav, feed: feed, posts: posts }))
    .digest('hex').slice(0, 10);
  /* v239：内容没变就沿用旧产物的 builtAt（否则隔天再烘一次——比如 CI 重烘——
     日期会自己往前跳，白白多出一条「只有日期变了」的 diff，还会让本地和线上
     的 site-data.js 对不上）。只有 rev 变了才算真正的新一版。 */
  try {
    const oldText = fs.readFileSync(OUT, 'utf8');
    const oldRev = (oldText.match(/"rev":"([0-9a-f]{10})"/) || [])[1] || '';
    const oldBuilt = (oldText.match(/"builtAt":"(\d{4}-\d{2}-\d{2})"/) || [])[1] || '';
    if (oldRev && oldRev === rev && oldBuilt) builtAt = oldBuilt;
  } catch (e) { /* 第一次构建没有旧文件，用当天 */ }
  const payload = { builtAt: builtAt, rev: rev, counts: counts, categories: [], feed: homeFeed, entries: entries, posts: posts };

  const head =
    '/* 壹号栈 · 站点数据（自动生成，别手改）\n' +
    '   来源：content/site.json —— 那是全站内容的唯一源文件。\n' +
    '   改内容：后台「发布上线 → ⬇ 导出 site.json」覆盖它，或者直接手改，然后跑\n' +
    '       node tools/build-content.js\n' +
    '   或者双击桌面「壹号栈 · 一键同步」，它会自己先跑这一步。\n' +
    '   这个文件是产物：手改会在下次构建时被覆盖。\n' +
    '   v195：这里只剩首页要用的部分（外观 + 首页卡片 + 文章 + 统计数字），\n' +
    '   全量分类在 site-nav.js、全量分享在 site-feed.js，进对应页面时 app.js 才去拉。 */\n';

  const js =
    head +
    'window.XY_CONFIG = ' + JSON.stringify(site) + ';\n' +
    'window.SITE_DATA = ' + JSON.stringify(payload) + ';\n';

  const navJs =
    '/* 壹号栈 · 全量导航分类（自动生成，别手改）\n' +
    '   2000 条链接单独一个文件：只有打开「导航」页（或第一次用全站搜索）才会拉。 */\n' +
    'window.XY_NAV = ' + JSON.stringify(nav) + ';\n';

  const feedJs =
    '/* 壹号栈 · 全量分享条目（自动生成，别手改）\n' +
    '   七百多条单独一个文件：只有打开「分享 / 文章 / 标签」页才会拉。\n' +
    '   首页「今日精选」那几条已经烘在 site-data.js 里，不用等这个文件。 */\n' +
    'window.XY_FEED = ' + JSON.stringify(feed) + ';\n';

  if (checkOnly) {
    console.log('✓ content/site.json 没问题：' + nav.length + ' 分类 / ' + linkCount + ' 条链接 / ' +
      feed.length + ' 条分享 / ' + posts.length + ' 篇文章（--check，没写文件）');
    return;
  }

  function writeIfChanged(file, text, label) {
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (old === text) return false;
    fs.writeFileSync(file, text);
    if (!quiet) console.log('✓ ' + label + ' 已重写（' + (text.length / 1024).toFixed(0) + ' KB）');
    return true;
  }

  /* 首屏主题默认值：index.html <head> 那段同步脚本要在样式表之前定好深浅，
     没存过偏好的新访客靠写死在那行里的 SITE_DEFAULT 定第一帧。以前它写死 'dark'，
     可站点默认是 light → 首帧先黑一下再变白。这里按 site.themeDefault 改成跟后台一致。 */
  const INDEX_HTML = path.join(REPO, 'index.html');
  const themeDef = ['light', 'dark', 'auto'].indexOf(site.themeDefault) > -1 ? site.themeDefault : 'dark';
  if (fs.existsSync(INDEX_HTML)) {
    const htmlOld = fs.readFileSync(INDEX_HTML, 'utf8');
    const htmlNew = htmlOld.replace(/(var SITE_DEFAULT = ')[^']*(';)/, '$1' + themeDef + '$2');
    if (htmlNew !== htmlOld) {
      fs.writeFileSync(INDEX_HTML, htmlNew);
      if (!quiet) console.log('✓ index.html 首屏默认主题 → ' + themeDef);
    }
  }

  const w1 = writeIfChanged(OUT, js, 'site-data.js');
  const w2 = writeIfChanged(OUT_NAV, navJs, 'site-nav.js');
  const w3 = writeIfChanged(OUT_FEED, feedJs, 'site-feed.js');
  if (!w1 && !w2 && !w3) {
    if (!quiet) console.log('✓ 内容没变化，三份产物都不用重写');
    return;
  }
  if (!quiet) {
    console.log('    ' + nav.length + ' 分类 / ' + linkCount + ' 条链接 / ' +
      feed.length + ' 条分享 / ' + posts.length + ' 篇文章 / ' + entries.length + ' 张首页卡片');
    if (codeExternalized.length) {
      console.log('    收款码已外置：' + codeExternalized.join('、'));
    }
    if (extImages.length) {
      console.log('    卡片图/广告图已外置：' + extImages.join('、'));
    }
  }
}

function report() {
  console.error('\n✗ content/site.json 里有 ' + problems.length + ' 处写得不对：\n');
  problems.forEach(function (p) { console.error('  · ' + p); });
  console.error('\n改好了再跑一次。这次没有生成任何文件，线上还是上一版。\n');
  process.exit(1);
}

main();
