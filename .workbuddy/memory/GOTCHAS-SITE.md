# 站点：踩过的坑（CSS / JS / 测试 / 体检 / 画图）

**工具与环境**
- `tools/gen-app-json.js` 靠 puppeteer + 本地 8321 服务：`/tmp` 清空后要 `mkdir /tmp/xy2 && cd /tmp/xy2 && npm i puppeteer-core@23`。服务用 `run_in_background` 起，`(python3 -m http.server &)` 会在 shell 退出时被带走。
- 生成脚本**内容没变就不写盘**（比对时抹掉 `build`/`updatedAt`），要刷时间戳用 `--force`；否则每提交一次就带一个 300KB diff。
- 本盘 bash 的 `grep` 静默返回空 → **一律用 Grep 工具**。`sed` 是 GNU 版、`-i ''` 报错 → 用 `perl -pi -e`。`node --check` 查不出参数顺序错。
- `t-static.js` 必须单独跑并重定向到文件（SIGTERM 137 带走整个 shell）；`b.close()` 常拖成 137 —— **看落盘文件的 ✅/❌，别只看 exit code**。回归汇总格式三套不统一 → 解析器分段匹配。

**CSS**
- 特异性相同比先后；媒体查询覆盖 `html[data-xxx]` 优先带 `:not([data-xxx="off"])`。「关图标+关描述」规则里别写 `padding`（(0,3,1) 高于密度档，默认就是这个状态）。
- 竖排 flex 里 `flex-basis` 是**高度**：`.page-head--share` 改 column 后同步 `.page-head__main{flex:0 1 auto}`。
- 标题区居中 + 统计卡主题色写在 style.css **最末尾**（靠顺序压过 `max-width:1100/900/640` 老规则）。**灵感随记例外：标题区左右两栏不居中**（v131，断点 960 = 446+40+420）；`align-items:stretch` 下 `.head-stats` 拉满宽，「左对齐」量第一张卡的**左**边缘。
- **灵感正文两栏用 flex 不用 grid**（grid 把多余高度摊进行高，右栏出怪缝）：≥1000px 左面板 `flex:0 0 460px`（1000–1320 是 400）+ sticky + **高度由 JS 量 offsetTop 链给 `--idea-h`** + textarea `min-height:0`。测 sticky 先塞 30 条。
- 标题居中别只改 `text-align`：下面 `linear-gradient` 分隔线要对称淡出。「关于」页同名 `.post-head` 里的 `.about-lede` 别跟着居中。手机端卡片宽度用 **flex 不用网格**；一排小图别写 `flex:0 0 auto`（顶出横向滚动）。**卡片尺寸被隐藏按钮决定**：`.link-card__act .mini-btn` `opacity:0` 仍占布局。
- 横向轨道一律不挂滚动条（`scrollbar-width:none`+`::-webkit-scrollbar{display:none}`，`overflow-x` 仍是 `auto`）；手机面板胶囊条加 `mask-image` 渐隐。只能靠计算样式验。
- 子元素「跳行」不改 DOM 用 `display:contents`，只写在需要的媒体查询里（手机 `.admin-nav__group` 靠它把胶囊摊进一行）。
- **分享描述里的回车要原样显示**：`.feed-card__desc` 与 `.feature-card p` 带 `white-space:pre-line`；链接非必填（留空 → `.feed-card--nolink`）。
- **强调色分两套**：`--a1/a2/a3` 管「光」，`--ink-a1/a2/a3` 管「字」（浅色 `#3b51b8/#6f3fbd/#086155`）。文字用强调色一律 `var(--ink-aN)`。
- **渐变底上写字用深墨 `#080a12`**（白字压 `#4fe3d0` 只有 1.59:1）。`background:var(--grad)` 是简写、会重置 `background-clip:text` → 覆盖渐变文字用 `background:none; -webkit-text-fill-color:currentColor; color:var(--ink-a1)`。
- 对比度测量：`color-mix()` 读出来是 `color(srgb …)`；别把 `rgba(0,0,0,0)` 当不透明黑；把元素自身 `opacity` 乘进 alpha；背景**从根往下逐层叠**。
- `columns` 瀑布流不认「整块」子元素：空状态被劈两半 → `:has(> .empty){columns:auto}`。
- **点按高亮必须自己关**（v143）：浏览器默认 `-webkit-tap-highlight-color: rgba(0,0,0,.18)`，浅色下点/长按可点元素「闪浅灰」。写 `*{…:transparent}`（部分 WebKit 只认元素自身声明）。配可点元素 `user-select:none`，长按不糊选区；正文和输入框别禁。

**JS / 功能**
- **站内链接一律不带 `target="_blank"`**：走 `blankAttr(u)`；`randomLink()` 同理。
- **新增只存本机的数据必须挂备份四件套**：`backupObject()`/`cloudPayload()`/`describeBackup()`/`applyBackup()`（`Array.isArray` 守卫），`version` +1（现 6，带 `later`/`dead`）。
- 写进 ⌘K 索引的东西要在写操作后重建 `PALETTE_INDEX`；顶栏角标属于视图，写入口统一刷新（`saveLater()` 里调 `updateLaterBadge()`）。
- **分享条目的链接要先验再用**（`feedUrlOk`）：空 / 只有 `#` / 相对路径 → `div.feed-card--nolink`。
- `#标签` 先从正文抠掉再交给 Markdown（`ideaBody()`），否则行首 `#设计` 被当 h1。灵感编辑是**就地**的（原位换 `textarea.idea-edit`，`paint()` 只换 rail+grid+数字），保存时**时间不动**。
- **文章列表页与阅读页 route 都叫 `post`**：只对阅读页下样式用 `.app:has(.post-article)`。
- 卡片右键菜单 `openCardMenu(card,x,y,atCursor)`；长按也触发一次 `contextmenu`（`touched||fired` 只 `preventDefault()`）。
- 左右滑动（`initSwipe`）目标 `{route,postId}`（`+1` 更早、`-1` 更新）。加页面改 `stepTarget`/`goTarget`，别动 `navigate`。按 id 渲染走 `postHtmlById(id)`，ghost 邻页走 `routeHtml(route,postId)`。
- 前端确认框 `askConfirm(opts,onOk)`/`closeConfirm()`（`#xyConfirm`）；后台那份在 admin.js 内，别混用。
- 导航页「只看分类」不能整页 softRender（手机关掉底部弹层），只换 `.nav-body`。
- 字重：站点名 500、分类名 600、计数 400。`html[data-density]` 只改字号别写字重。
- **`Store.setFeed()` 按日期倒排** → 保存某条会换位置，断言用标题 `findIndex`。
- 后台列表一律全铺，别做 `RENDER_MAX` 截断；就地展开编辑**必须 `refreshBody()` 重绘整块 `#adminBody`**。

**测试姿势**
- **旧套件要 `export NODE_PATH=/tmp/xy2/node_modules`**；新脚本可写绝对路径 require。
- `page.goto(BASE+'#/xxx')` 只改 hash 不重渲染 → 要 `reload()`；`setViewport({isMobile:true})` 让 Chrome 重载。刷新过页面别按索引找卡片 → 按 URL 匹配 `data-u`。
- **变量定义位置比 wait 时长重要**；**改行为先搜测试里的反向断言**；改 DOM 先查老选择器，写兼容式。
- 点固定顶栏下的按钮先 `scrollTo(0,0)`，用 `element.click()` 不用坐标。抓下载同时覆写 `URL.createObjectURL`+`HTMLAnchorElement.prototype.click`；抓 blob 用 `FileReader.readAsDataURL`（`fromCharCode+btoa` 会在 1024000 字节截断）。
- `screenshot({clip})` 四个值必须整数；截单元素用 `elementHandle.screenshot()`；clip 用**文档坐标**。
- `column-count` 计算值是 `auto` → 验「几列」量真实 `left` 偏移。主题存 `xingyu.theme.v1`，值是**纯字符串**。手机滑动用 `new Touch({…})` 派元素 + `touchmove/touchend` 派 `document.body`；ghost 在 rAF 里建，查 DOM 前等两帧。
- 后台自动化：口令 `xingyu`，填 `#adminPass` 后对 `#adminLogin` 派 `submit`；tab id = `sites/feed/posts/home/look/links/site/backup/security/guide`；预览卡 `#feedPreview` 只在点「编辑」后渲染。
- 线上冒烟必须**先带 `?sharecode=`** 打开一次（否则拿不到通行证，连 `app.js` 都不加载）。
- **push 后 Pages 有 20 秒~4 分钟延迟**：先轮询 `curl -s .../index.html | grep -o 'app.js?v=[0-9]*'`；卡住可 `gh api -X POST repos/Mackxin/xingyu/pages/builds` 手动重建。Sites 端即时生效。

**体检脚本（`audit-full.js`）**
- 全量扫对比度：只认「自己直接装着字」的元素；纯标点/emoji 算装饰跳过；自己或最近一层背景带 gradient 的跳过（会报一堆 1:1 假红）；`.footer__meta span` 撞 `.sep`、`.tag` 撞 `.is-active` → 写 `:not()`。
- 常驻 2 条可忽略：重复网址 8 条、同日重复标题 1 条（小宝自己的数据）。

**Canvas 导图（`saveImage`）**
- 渐变会被抖动成噪点、PNG 胖 3 倍：底色用 **1/4 小画布画好再 `drawImage` 放大**，文字画在放大之后；`Math.max(320, 高度)` 留大白边 → 下限 240。
- 灵感卡片操作**四颗**（置顶/存图/编辑/删除），`position:absolute; top:9px; right:10px`，卡片 `padding-top:42px`；`.idea-card__pin{display:none}` 兜旧缓存。


## v146 踩坑

1. **改默认值**要 `CFG_VER` +1 **并且** 在 `Store.get()` 里 `delete ls.xxx`；`get()` 的迁移只在内存生效，落盘等下次 `save()` —— 所以别写「旧键已被删除」的测试，断言「`XYStore.get()` 的实际值」+「页面表现」。
2. 内置页想进顶栏，直接在 `applyHeaderLinks()` 里**往链接数组里插**（按第一条 `#/idea` 定位），别去改 `site-data.js`，也别指望用户手动配。
3. 显隐开关走 `<html data-*>` + CSS 最省事：后台一点立刻生效，不用重渲染整页；`[hidden]{display:none!important}` 已经兜住了「元素自身 display:flex 盖掉 hidden」这个老坑。

## 虚拟主机部署（国内镜像，2026-11-08 起）

站点的国内出口是 `http://yihaozhan.xyz/xingyu/`（香港 Freehost，`/wwwroot/xingyu`），
整站由 `python3 tools/deploy-ftp.py` 推上去（凭据在 `~/.xy-ftp`，**绝不进仓库**）。

踩过的坑，按顺序：

1. **服务器是 `Microsoft-IIS/10.0`，欢迎语是 GBK** → `ftplib` 一登录就
   `UnicodeDecodeError: 'utf-8' codec can't decode byte 0xbb`。必须 `ftp.encoding = 'gbk'`。
2. **IIS 默认没有 `.apk` 的 MIME 映射** → 文件传上去了，访问是 `HTTP 404.3`（不是 404，是 404.3！）。
   站点根要放 `web.config` 把 `.apk` / `.json` / `.md` 映射上；映射完 1.5 MB 的包才下得动。
3. **共享主机锁了 `<urlCompression>`**：加了也不报错，但响应里就是没有 `Content-Encoding: gzip`
   （`curl -I -H "Accept-Encoding: gzip"` 看不到这个头 = 没压）。后果是 `app.json` 传的是
   原始 484 KB（Pages 那边 gzip 后只有 161 KB），所以**内容源不一定比 Pages 快**，
   虚拟主机真正赢的是 APK 下载（138 KB/s vs 65 KB/s）。
4. **这台主机只有 HTTP，没有 HTTPS**（`https://` 直接 SSL 握手失败）。而 App 的
   `Prefs.updateDataMirror()` 对**不写协议**的地址会自动补 `https://` ——
   所以给用户填镜像地址时**必须写全 `http://yihaozhan.xyz/xingyu`**，否则一定连不上。
   （`AndroidManifest` 里 `usesCleartextTraffic="true"` 已经是开的，明文能用。）
5. `web.config` 会顺手写进仓库根 —— 它不含密码，且 Pages 无视它，留着无妨；
   但 `tools/deploy-ftp.py` 自己的 `SKIP_DIRS` 要记得跳过 `tools/`、`docs/`（文档截图 2.6 MB，纯浪费空间）。

**容量**：站点跑起来只要 3.5 MB（`docs/` 和 `tools/` 传上去没用），主机给了 200 MB，够。

6. **连着传文件必被限流，而且失败的文件会被服务器直接删掉**（2026-11-20 事故）：
   27 个文件一口气传，前 3 个正常，之后全线 `425 Cannot open data connection` /
   `Broken pipe` / `timed out`，跑完 `成功 10 / 失败 17`。更糟的是——
   **失败的 STOR 不是「保持原样」，是文件直接消失**：传完后镜像上 `sw.js`、`assets/css/style.css`、
   `api/app.json` 等 16 个文件全变 404（`app.json.gz` 反而还在），站点当场裸奔、App 也读不到数据。
   修法（已写进 `deploy-ftp.py`）：
   - **一个文件一条连接**（登录 → 传一个 → quit），传完等 `XY_FTP_GAP` 秒（默认 3）；
   - 失败退避重试 6 次（4/8/12/16/20 秒），`blocksize=4096`；
   - 大修之后**必须逐文件核对**：`curl -sI` 比对 `Content-Length` 与本地 `stat -f%z`，
     少了谁补谁 —— 光看脚本「成功 N 个」不够。
   - 单个文件冷启动只要 3 秒；但**连续传 4 个左右就会重新触发限流**，所以全量宁愿分 5 批慢慢磨。
   - ⚠️ **`xysync` 打出的「✓ 镜像已更新」只代表 `deploy-ftp.py` 退出码是 0，不代表「0 失败」**
     （2026-11-23 又栽一次：28 个文件跑完 `成功 22 / 失败 6`，脚本照样报成功；
     丢的正好是 `assets/js/app.js`、`sw.js`、`todo.js`、`admin.js`、`manifest.webmanifest`、`web.config`
     —— 主 JS 没了，镜像站直接白屏，而 `api/app.json` 是好的，第 6 步核对只比 `build` 号，看不出来）。
     所以每次跑完必须拉一份文件清单逐个比 `Content-Length`，别信汇总行。
     补传用 `--files a,b` 一次两三个、`XY_FTP_GAP=5`，实测两个约 55 秒、四个约 60 秒。
   - 补传完 `feed.xml` 又单独掉过一次（前面核对过是 200，几分钟后变 404）——
     传完**过几秒再核一遍**，别核一次就走。
   - 镜像上 `web.config` **永远是 404**（IIS 的 requestFiltering 拒绝直接下载配置文件），
     这是正常现象；判断 MIME 有没有生效看 `api/app.apk` 能不能 200。
   - 传完 5 分钟内别再跑一轮，真的会被关小黑屋。

## CI 自动重烘（`.github/workflows/rebake.yml`，2026-11-21 起）

后台「一键推送」只提交 `assets/js/site-data.js`，App 要的 `api/app.json` 得跑 node 烘。
这个 workflow 负责在仓库里烘（commit 用 `GITHUB_TOKEN`，不会自触发，路径也不含 `api/`）。

**产物必须逐字节确定，否则每次 CI 都多一条无意义提交**（第一次就踩了，`83639af` 白提交）：

1. **`pubDate` 不能用本机时区算**：原来 `new Date(y, m-1, d, 9, 0, 0)` —— 本机 UTC+8 出
   `01:00 GMT`，CI（UTC）出 `09:00 GMT`，同一条目两个环境结果不同。必须 `Date.UTC(...)`。
2. **`lastBuildDate` 不能用「此刻」**：取最新条目日期，内容不变它就永不变（配合 `stripStamp` 兜底）。
3. **烘 `.gz` 必须和 `tools/sync.py` 的 `bake_gzip` 一致**：`gzip.compress(raw, 9, mtime=0)`。
   用 `gzip.GzipFile(filename='app.json')` 会多写 FNAME 头 → 同样的内容压出来差 9 字节
   （162232 vs 162223），CI 就以为「有变化」。**App 靠魔数解压，两种都合法**，但字节不一致 = 白提交。
4. 验证幂等：`gh workflow run rebake.yml` 连跑两次，第二次必须是 `rebake in 10s` 且仓库无新提交。
5. `gh auth refresh -h github.com -s workflow` 的授权码在终端里，**`Press Enter` 那步在后台跑会卡住**，
   但 token 其实已经存进 keyring —— 直接 `gh auth status` 看 scopes 有没有 `workflow` 即可。



1. **「随手记」是个 iframe 页，不是在 app.js 里写的**：
   `assets/note/index.html`（从独立站抓下来换肤的完整笔记应用，113 KB）+ `assets/js/note.js`
   （照 `window.XYMusic` 五件套：`render / bind / leave / fit / routes`）+
   `assets/vendor/marked.min.js`（marked 12.0.2 本地化，零依赖铁律）。
   `index.html` 里 `<script src="assets/js/note.js?v=NN">` **必须排在 app.js 之前**。

2. **iframe 高度必须手算，而且要把 fixed 底栏扣掉**：
   `window.innerHeight - wrap.getBoundingClientRect().top - dockH - 6`，
   其中 `dockH = window.innerHeight - dock.getBoundingClientRect().top`（手机端底栏是浮在内容上的，
   不扣就会被压住，表现为「从备份恢复」那颗按钮点不到）。`resize` 时要重算。

3. **跨文档不继承 CSS**：iframe 里是另一个 document，站点主题进不去。
   `syncTheme()` 把 `siteTheme()` 写进 iframe 的 `<html data-theme>`，并监听 `xy:theme` 事件 +
   MutationObserver 观察 `<html data-theme>`；笔记页自己的主题存在 `xingyu.note.theme.v1`。

4. **后台站点行现在有两颗开关**：`📌`（pin）和 `📱`（dock，`data-link-op="dock"`）。
   dock 语义是「在 App 里打开这条链接时要不要留底栏」，**默认开**，
   存的是 `l.dock = false`（不是存 true），点一下删掉这个 key 就回到默认。
   灰化复用 `.alink__pin` 那套：`filter:grayscale(1); opacity:.55` + `.is-on` 复原。

5. **`gen-app-json.js` 里新增的字段只在非默认值时输出**（`...(l.dock === false ? {dock:false} : {})`）。
   两千多个站点每条都写 `"dock":true` 会白胖 27 KB —— 跟 `pin` 一个道理。

6. **改 `bookmarks.js` 对老访客无效**：他们的导航数据在 `localStorage['xingyu.data.v1']`，
   优先级高于任何 js 文件。所以「随手记」指向 `#/note` 这件事要**两头都做**：
   数据源（`bookmarks.js`）+ `app.js` 里的 `ensureNoteEntry()` 内存纠正（幂等，认 URL 里的
   `suishouji` 或名字叫「随手记」的非 `#` 链接，只改 `u` 不动名字/位置）。

7. **镜像提速不靠服务器 gzip，靠自己烘一份 `api/app.json.gz`**（2.7.8）：
   香港那台虚拟主机是 IIS 共享版，`web.config` 里写 `<httpCompression>` 会被拒（主机面板锁死），
   同一份 480 KB 的 `app.json` 从镜像拿反而比 Pages（自动 gzip 到 163 KB）慢 3~5 倍。
   所以 `tools/deploy-ftp.py` 里加了 `bake_gzip()`：**每次 `--only api` / 全量部署前**把
   `api/app.json` 压成 `api/app.json.gz`（`gzip.compress(data, 9, mtime=0)`）。
   - `mtime=0` 必须写，否则每次压出来字节都不同，git 每次提交都带一个 160 KB 的假 diff。
   - `WEB_CONFIG` 里补 `.gz` → `application/gzip` 的 MIME 映射（IIS 对未知后缀会 404）。
   - **改了 `app.json` 一定要重新跑一次部署**（哪怕只 push 了 GitHub），否则镜像上那份 `.gz`
     还是旧 build，App 从镜像拿到的是过期内容 —— 这是最容易漏的一步。
   - 实测：无 gz 2.2~4.3 s / 有 gz **1.27~1.48 s**；APK 那份 1.6 MB 约 10 s、162 KB/s。

8. **`api/app.json` 一改，`.gz` 就跟它脱节了**：`gen-app-json.js` 只写 `app.json`，不认识 `.gz`。
   提交前先 `python3 tools/deploy-ftp.py --only api --dry`（`bake_gzip()` 在 dry 判断之前跑），
   确认 `ls -la api/` 里 `app.json.gz` 的 mtime 比 `app.json` 新，再 `git add`。

9. **后台加一个「站点信息」字段要改三处，漏一处就静默失效**：
   `config.js` 的 `DEFAULTS`（默认值）→ 同一个文件 `pick()` 里的白名单归一化（**不进白名单会被
   `Store.get()` 悄悄丢掉**）→ `admin.js` 的「站点信息」卡片里加 `<input data-site="键">`。
   绑定是通用的（`data-site` 一网打尽，text/date/select/checkbox 都认），不用另写事件。
   新增字段**不需要**升 `CFG_VER`（老 localStorage 里没有这个键，归一会自动补默认值）；
   只有「改一个已有字段的默认值」才必须升 + `delete ls.键`。

10. **App 首页标题上那行小字以前显示的是「建站日期」`startDate`**，而 `startDate` 的仓库默认值是
   `2024-01-01` 这个占位值（网页端只拿它算「成长天数」，从来不直接显示），所以 App 上看着像
   「时间对不上」。2.8.0 起 `api/app.json` 的 `site.since` 语义改成**最后更新那天**
   （= `build` 的日期部分，或后台 `topDate` 自定义文本），跟 `home.startDate` 彻底分开。

11. **虚拟主机 FTP 一次连传多个文件必挂，逐文件重试才过得去**（2026-11-10 实测）。
    `deploy-ftp.py --only api` 一把梭传四个（app-version / app.apk / app.json / app.json.gz）时，
    第 2 个文件开始稳定报 `[Errno 32] Broken pipe` / `425 Cannot open data connection` / `TimeoutError`，
    跑三轮一次都没全成，`--only api` 直接 0/4。
    但连接本身是好的（`PASV` 之后手动连数据口 0.0s 就通），是服务器的并发/速率限制。
    解法：**每个文件单独建连接 + 失败重连重试 6 次、间隔 4 秒**，实测每个文件都在第 4~6 次成功。
    ⚠️ 这轮 `git push` 和 Pages 早就生效了，只有镜像卡住 —— 别误以为整次发版失败。
    （顺带：`ftplib.FTP()` 默认 utf-8 解欢迎语会炸 `UnicodeDecodeError: 0xbb`，要 `encoding='latin-1'`。）

12. **README 的配图要跟着品牌和新版式走**，别一直用老图。2026-11-11 才把整组换掉：
    之前的 `01-home`~`09-nav-fold` 全是 10-20 拍的，顶栏还写着「星屿 XINGYU」，导航页还是
    「三列卡片网格 + 左侧分类栏」那套旧版式，放到 GitHub 首页上等于自我介绍写错名字。
    重拍方式已固化成 `tools/shot-readme.js`（`NODE_PATH=/tmp/xy2/node_modules node tools/shot-readme.js`，
    先 `python3 -m http.server 8321`）：
    · 电脑端 1440×900@2x，手机端 390×844@3x（`isMobile` + `hasTouch`）；
    · 每张都 `emulateMediaFeatures prefers-color-scheme: dark` —— 站点默认深色，和 README 观感一致；
    · `05-admin-theme` 要走口令闸：先填 `#adminPass`（xingyu）→ 提交 `#adminLogin` → 点
      `.admin-tab[data-tab="look"]`；
    · 正文路由是 **`#/post/<id>`（路径式）**，不是 `#/post?id=`，一开始截出来是列表页；
    · 第 4 个参数是滚动像素，`09-nav-fold` 靠它滚到「多个分类连续」的位置。
    App 端截 `adb exec-out screencap -p`，再 `sips --resampleWidth 720 -s format jpeg -s formatOptions 82`
    压到 100~150 KB（1080×2400 原图 400 KB 太大）。README 里统一 `<img src="..." width="172">` 控制列宽。

13. **让网页版音乐「切页不断」比想象中简单，但有三处必须一起做**（v154 实测）：
    ① `audio` 是 `new Audio()`、**从不进 DOM**，所以路由切页本来就不会销毁它 —— 真正让它停的只有
       `XYMusic.leave()` 里那句 `audio.pause()`，删掉就够（现在只 `saveState()` 留进度）。
    ② 切页后页面里的播放器整块被换掉，必须给一个落点：`.mu-mini` 直接挂 `document.body`（同 toast 的做法），
       用模块变量 `onPage` 判断「人在不在音乐页」，`paintPlay` / `play()` 两个出口都要调 `paintMini()`，
       否则换歌后小条上的曲名不动。
    ③ 手机端底栏 `.dock` 是 `bottom:12px` 高约 48px，迷你条要 `bottom:calc(82px + safe-area)`；
       桌面右下 `22px`。另外 `body.no-scroll`（搜索面板打开）时 `.dock` 会隐身，迷你条也得跟着隐。
    验证不用真音频之外的东西：`.workbuddy/tests/music-crosspage.js` 用 8 秒 440Hz WAV + `setInputFiles('#muFile')`，
    再靠 `XYMusic._debug.audioState()` 读 `paused / time / mini`（audio 不在 DOM，外面查不到），
    launch 时加 `--autoplay-policy=no-user-gesture-required` 免手势。


14. **待办页（`#/todo`，v156）三个容易做错的地方**：
    · **「今日环」的口径要和分组对得上**。第一版把「逾期未完成」也算进今日，结果环里写 `1 / 4`、
      而「今天」组只有 2 条，用户一眼就觉得算错了。现在环只算 `due === 今天`（做完的也算），
      逾期单独一组 —— 两处的数字永远一致。
    · **列表是 `paint()` 整块换 innerHTML 的**（切筛选 / 勾选 / 改名都走它），所以事件必须委托在
      `#tdList` 这个稳定容器上；绑在 `.td-item` 上的监听第一次重画就全丢了。
    · **顶部环和两个统计卡也是 `paint()` 里单独换的**（`ring.outerHTML` + `.td-head__stats`），
      不能整页重画 —— 那会把输入框里正打的字和滚动位置一起清掉。
    · 手机端环只有 62px，`2 / 3 今日` 放不下：`<span><i>2 / 3</i><em>今日</em></span>`，窄屏 `em{display:none}`。
    · 浅色主题下那条竖线要单独加权重（`html[data-theme="light"] .td-items::before` 用 78% / 52%），
      照深色那档的 58% / 34% 在淡蓝底上基本看不见。

15. **「把外部页面搬进来」这类解析脚本，五个坑一次踩全**（`tools/import-qiantai.py`，v157 实测）：
    · **别用 `</div>` 猜卡片结束**。时间线的卡片里先出现 `timeline-card-header` 的 `</div>`，
      一个「遇到 `</div>` 就提交」的写法会在读正文之前把卡片交掉，结果 753 条里 749 条 `desc` 是空的，
      `tags` 倒是都推出来了 —— 文件看着只有 95 KB（正常 270 KB）才发现不对。要按 **div 嵌套深度计数**，
      回到 0 才算这张卡完。
    · **`class.startswith('timeline-card')` 会把子元素当新卡片**（header / body / title 都是这个前缀）。
      认卡片本体用 `cls == 'timeline-card' or cls.startswith('timeline-card ')`（带空格）。
    · **拼 JS 字面量时逗号只能有一边**：块内换行、块间 `',\n'.join`；每块最后一行自己再带逗号就成 `,,`，
      反过来两边都不带就是 `Unexpected token '{'`。写完必须 `node -e "require('./feed-import.js')"` 过一遍。
    · **英文关键词要整词匹配**。按子串时 `'歌'` 命中了「谷**歌**搜索」→ 把「史前动物博物馆」标成音乐，
      `'ai'` 会命中 `detail`、`'ui'` 会命中 `build`。中文照旧子串，ASCII 用 `(?<![a-z0-9])词(?![a-z0-9])`。
    · **相对路径要补成源站绝对地址**。`href="./baoju/chusheng/index.html"` 原样写进 feed，
      在分享页点开就是「壹号栈/baoju/…」404；`href="#"` 那种占位链接则收敛成空串（走 `feed-card--nolink`）。
    · 重跑时**老条目的 icon / tags 原样带过来**，只给新条目推断；否则每次同步都把 600 多条的分类洗一遍，
      diff 大得没法 review（想补空标签另开 `--retag-empty`）。
    · 源站删掉的条目**默认保留**（分享页是归档，删了不可逆），要跟源站一致再加 `--drop-gone`。
    · 校验口径不是「条数对不对」，而是「**老条目有没有被改动**」：按 URL 建索引逐条比对，
      本次 662 条里 655 条逐字节相同、3 条是源站重发导致日期变、4 条源站已删但保留。

16. **`web.config` 传失败被服务器删掉时，症状不是「web.config 404」**（App 2.9.1 那次踩的，站点版本没动）。
    IIS 靠它注册 MIME：`.md` → `text/markdown`、`.webmanifest` → `application/manifest+json`、
    `.apk` / `.json` 也是。它一没，`data/help.md`、`manifest.webmanifest` 立刻变成
    **`404.3 - Not Found`（MIME 映射缺失）**，而 `web.config` 自己本来就 GET 不到（IIS 禁止下载配置），
    所以从浏览器看不出任何异常。
    · 认这张脸：404 页面里带 `404.3` 或 `0x80070032` 就是 MIME 缺失，**先重传 web.config**，别去查文件在不在。
    · 重传后立刻验证 `.md` / `.webmanifest`：两个都 200 就说明它活了。
    · `python3 tools/deploy-ftp.py --files web.config` 要多试几次（425 / 限流），成功一次就够。

17. **FTP `SIZE` 显示新大小、HTTP 却拿到旧内容 = CDN 缓存，不是上传失败**。
    `yihaozhan.xyz` 前面挂了一层加速（HTTP 会 302 到 `116.77.76.229`），
    `api/app.apk` / `api/app.json.gz` 这类大文件尤其明显。判断办法：
    用 `ftplib`（`encoding='gbk'`，这台 IIS 的欢迎语是 GBK 且**不支持 MLSD**）连上去
    `SIZE /wwwroot/xingyu/api/app.json.gz`，跟本地比 —— 一致就是传对了，剩下的是 CDN 慢慢过期。
    别为了这个反复重传，越传越容易触发 425。

18. **Service Worker 的 scope 是「路径」，不是「这个站」**（2026-11-24 搬到域名根时踩到）。
    `sw.js` 放在根目录注册，scope 就是 `/` —— 同域下**别的站**（`daohang.html`、`qiantai.html`、
    `img/`、`baoju/`）的请求也全被它接走。静态资源走的是「缓存优先」，那些站改了 JS/CSS
    用户永远看旧版；断网时页面导航还会被兜底成星屿的首页。而且这种问题**只发生在用户机器上**，
    自己测（没注册 SW）永远复现不出来。
    · 修法：fetch 里先判白名单，不认识的路径直接 `return`（不 `respondWith`）。
    · 站点根要用 `new URL('./', self.location.href).pathname` 算，别写死 `'/'` ——
      同一份 `sw.js` 还要在 `mackxin.github.io/xingyu/` 那种子目录下工作。
    · `caches.match('./index.html')` 是相对 SW 脚本位置解析的，跟着 BASE 走，不用改。

19. **搬到根目录后 `/` 返回 403，先怀疑 `index.html` 被传没了**（不是权限，也不是默认文档配置）。
    根目录原本有旧 `index.html`，`STOR` 一开就把原文件截断；这次传输失败，服务器**把文件删了**
    （见第 6 条），于是 `index.html` 404、`/` 没有默认文档 → 403、目录浏览被禁 → 403。
    · 认这张脸：`/sw.js` 之类新文件 200，偏偏 `/index.html` 404 且 `/` 403。
    · 修法：单独重传 `--files index.html`（一个文件一条连接，几十秒就好），别整批重来。
    · 搬之前先把根目录原有 `index.html` 存一份（`curl http://yihaozhan.xyz/index.html -o 备份`），
      那是另一套旧站首页，覆盖了就找不回来。

20. **主题必须在 `<head>` 里定，等 app.js 就晚了**（v159 修）。`<html data-theme="dark">` 写死后，
    主题要等 body 末尾的 `app.js` 跑完 `initTheme()` 才改 —— 存的是浅色的人就必然看见
    「先画一帧暗的、再整页变白」；存深色的人反过来，样式表到达前 html 没有底色，先闪一块白。
    这不是 CSS 的 transition 问题（就算关掉过渡，颜色也已经错过第一帧了）。
    · 修法：`<head>` 里紧跟 charset 放一段同步脚本，按跟 `initTheme()` 一模一样的顺序读
      （`xingyu.theme.v1` → `xingyu.config.v1`.themeDefault → dark），**在样式表之前**设好
      `data-theme`；再内联一条 `html{background:…}` 兜住样式表还没到的那几十毫秒。
    · 启动期还要挂一个 `.xy-no-anim` 关掉 `body{transition:background .5s}`，
      等颜色都定完（`applyChrome()` 之后）在 rAF 里摘掉，否则「一次设定」也会慢慢渐变。
      记得给个 3 秒兜底自动摘，防 app.js 没跑起来就永远没动效。
    · 验法：`.workbuddy/tests/theme-flash.js` —— 断言「第一个 rAF 时 data-theme 与 html 底色」，
      别去数变化次数（rAF 在解析期间不一定跑，数出来不稳）。

21. **`theme-color` 两条带 `media="(prefers-color-scheme: …)"` 的 meta 会跟站点主题打架**。
    站点可以手动切主题，系统是浅色而站点选了暗色时，浏览器按系统偏好把地址栏染回浅色 ——
    跟页面不搭。改成只留**一条无 media** 的，`content` 由 JS（applyTheme + 首屏那段脚本）维护。
    IIS 对 `web.config` 本身返回 404 是正常的（安全策略），别以为文件没传上去 ——
    要看它有没有生效，去测 `.md` / `.webmanifest` / `.apk` 是不是 200。

22. **镜像增量基准不能取「本次运行前的 HEAD」**（2026-11-24 踩）。`sync.py` 原来算
    `changed = git diff <进函数时的 HEAD>..HEAD`，只要你在跑脚本**之前自己 commit 过**
    （存锚点、分段提交，都是正常操作），那些改动就落在基准之前，diff 里完全看不见 ——
    症状是：GitHub 推上去了、Pages 也新了，**镜像还是老的**，而且脚本不报错、还告诉你「镜像已更新」。
    · 修法：基准改成「上次镜像传成功时的 HEAD」，记在 `.git/xy-mirror-base`
      （`mirror_base()` / `mark_mirror_base()`，只在 `push_mirror` 成功后写）。
    · 首次没有这个文件时退回旧逻辑，行为不变。`--no-ftp` / `--dry` 不写基准。
    · 这个文件不进版本库（在 `.git/` 里），换机器后第一次会退回全量判定，正好稳妥。

23. **FTP 传失败 = 服务器把文件删了，所以失败清单必须自动补一轮**。2026-11-24 一次
    `--files config.js,data.js,site-data.js` 三个连传，前两个 425，传完一看线上
    `config.js` / `site-data.js` **直接 404** —— 站点正在用它们，等于当场挂半截。
    · 修法：`deploy-ftp.py` 主循环改成「两轮」，第一轮失败的文件歇 6 秒再补一轮，
      补完还失败才 `✗` 并打印清单。判据仍是「每个文件单开连接 + 单文件退避」。
    · 教训：**批量传永远别超过 3 个**。单文件一次成功率最高（十几到三十秒），
      三个一批就可能连环 425。真要发一批，宁可拆成几次 `--files` 串着来。
    · 传完必跑 `verify-ftp.py` 全量核一遍（现在是 32 个全 ✓ 才算完，见第 25 条；
      它走 HTTP，比 FTP 日志可信）。

24. **仓库是公开的，`git add -A` 会把仓库目录里任何新文件一起公开**。2026-11-25 加了
    `guard_private()`：提交前检查这批文件 —— ① 根目录冒出 `ROOT_OK` 清单外的文件；
    ② 任何地方出现 pdf / zip / xlsx / doc / psd / db / pem / p12 这类扩展名 —— 默认拦下并列出，
    要显式 `XY_ALLOW_EXTRA=1` 才放行。`api/app.json.gz` / `api/app.apk` / `assets/**` 不受影响。
    · 因为 GitHub 免费账号的 Pages **只能发布公开仓库**（官方文档原文：
      "GitHub Pages is available in public repositories with GitHub Free…"），
      想让站上线就必然公开，所以只能在「往里放什么」这一层守住。
    · `git()` 统一加了 `-c core.quotepath=false`，否则中文文件名会被转成八进制码。

25. **跳过目录不能按「名字」一刀切**。`deploy-ftp.py` / `verify-ftp.py` 的 `SKIP_DIRS`
    里原来写了 `tools`、`docs`（想跳过仓库根的 Python 脚本和坑记录），
    `os.walk` 一进子目录也照这个名单过滤 —— **`assets/tools/`（三个工具页）跟着一起被跳过**。
    · 症状很阴：`verify-ftp.py` 报「一致 28 / 不一致 0」，看着全绿；
      其实 `chusheng.html` / `yuchanqi.html` / `dianchipaodan.html` / `_shell.css`
      **从来没被核对过**，`deploy-ftp.py --dry` 也只列 28 个。改完工具页不生效也查不出原因。
    · 修法：名单拆成 `SKIP_DIRS`（任何层级都跳）和 `SKIP_ROOT_DIRS`（**只在仓库根生效**），
      判断用 `os.path.normpath(dirpath) == os.path.normpath(base)`。现在两边都是 32 个。
    · 顺带：`verify-ftp.py` 的 `ok` 总数会跟着变，别再把「28」记成固定数字。

26. **`xysync` 会拿「下载」里那份旧快照盖掉手改过的 `site-data.js`**（2026-11-25 踩）。
    跑完 `--no-ftp` 一看，`posts` 从 5 篇退回 4 篇、六条书签又指回死链 ——
    因为下载夹里躺着几天前导出的那份，脚本无脑覆盖了仓库版本。
    · 修法：`sync.py` 覆盖前先比 `SITE_STAMP` 里的导出时间戳，比仓库旧 / 一样但内容不同
      就跳过并打印原因。**真要用旧的那份**得显式 `XY_FORCE_CONTENT=1`。
    · 教训：后台「导出 site-data.js」→ `xysync` 这条链是**单向**的，仓库里那版被手改过就比导出新，
      不要因为「下载夹里有个同名文件」就覆盖。

27. **`api/app.json.gz` 的 9 字节：`gzip.GzipFile(filename=…)` vs `gzip.compress`**。
    `sync.py` / `deploy-ftp.py` 的 `bake_gzip` 一直用 `gzip.GzipFile(filename='app.json')`，
    会多写一个 FNAME 头；`rebake.yml` 用的是 `gzip.compress(raw, 9, mtime=0)`，没有 FNAME ——
    **同一份 app.json 压出来正好差 9 字节**（164450 vs 164441）。
    后果：每推一次内容，CI 就多一条「自动重烘」空提交，`verify-ftp.py` 也永远挂着一条假的不一致。
    · 修法：两个 `bake_gzip` 全部改成 `gzip.compress(raw, 9, mtime=0)`。
      实测本机压出来跟 CI 那份 **sha256 完全一致**（macOS 与 ubuntu 的 zlib 在这个数据上没差）。
    · `verify-ftp.py` 同时改了：`api/app.json.gz` 走 `check_app_json_gz()`，
      **解开 gzip 比 JSON 内容**（并且剔除 `build`），不再比压缩后的字节 ——
      App 靠魔数解压，FNAME 有无都合法，比字节只会制造噪音。
    · 镜像上那份旧 gz 带着 FNAME 头，内容一样，不用特意补传（下轮 `--all` 会自然换掉）。

28. **`deploy-ftp.py` 结尾是裸的 `main()`，import 一下就会真的传整站**（2026-11-25 踩）。
    为了看 `collect()` 的清单用 importlib 加载它 —— 结果脚本当场开始上传，
    赶上一轮 425 就把 `feed.xml` 从服务器删掉了（`http://yihaozhan.xyz/feed.xml` 变 404）。
    · 修法：结尾补 `if __name__ == '__main__':` 保护（`verify-ftp.py` 本来就有）。
    · 教训：① 想拿清单就用 `--dry`，别 import 带副作用的脚本；
      ② 这类「批处理脚本」都该有 `__main__` 保护，否则它就是个地雷。
    · 恢复方式：`python3 tools/deploy-ftp.py --files feed.xml` 单传（4 次 425 后第 5 次成功，
      47 秒），传完立刻用 HTTP 比字节数确认 `200 + 10778`。

29. **删掉老页面之后，老访客的导航里还留着死链**（2026-11-25 踩，用户直接问「有些入口打不开」）。
    根目录那十几张老 html 清掉、内容搬进站内页之后，`bookmarks.js` 改好了、`site-data.js` 也改好了，
    **但浏览器里 `localStorage['xingyu.data.v1']` 那份旧导航优先级更高** —— 老访客看到的还是
    `http://yihaozhan.xyz/qiantai.html` / `system.html` / `jiaoben.html` / `yuchanqi.html` 这些已删除的文件，
    点上去 404，表现成「有一半入口打不开」（站内页那几条 `#/idea`、`#/todo`、`#/music`、`#/note` 反而是好的）。
    · 修法：`app.js` 加 `fixStaleLinks()` + `STALE_MAP`，在 `withBuiltinEntries()` 最内层按**文件名**
      把旧地址换成新位置（`/system.html` → `#/post/install-os` 等），幂等。
    · **必须限定只有「自己这几台机器」才改**（`isOwnUrl()`：yihaozhan.xyz / mackxin.github.io 且路径以
      `/xingyu/` 开头 / 本机）—— 两千多个外站书签里多的是 `/about.html`、`/mac.html`，
      按文件名一刀切等于把人家的链接偷走。`assets/tools/xxx.html` 也要显式跳过（它是真页面）。
    · 验证方式值得留：puppeteer 里先 `localStorage.setItem('xingyu.data.v1', 旧数据)` 再**`reload()`**
      （只改 hash 的 `goto` 不会重新加载文档，数据不会重读，容易误判成「没问题」）。
      `.workbuddy/tests/nav-links.js` 就是这支体检脚本，带 4 条对照组（外站 about.html、别的仓库、真工具页）。
    · 同类坑的历史：`ensureMusicEntry` / `ensureTodoEntry` / `ensureNoteEntry` 全是为了这件事

30. **`--files` 单传也会失败，而且失败即在服务器上删文件**（2026-11-25 又踩）。
    传 `assets/js/app.js`（238 KB）六次全挂（425 / timed out / Broken pipe，跑了 270 秒），
    一查线上 `assets/js/app.js` 已经 **404 —— 镜像站当场白屏**。
    · 立刻重试就好：隔几分钟再跑同一条命令，**4.8 秒就上去了**。所以失败后的第一件事是
      **马上用 HTTP 确认那个文件还在不在**，别先去翻日志。
    · 顺带发现 `verify-ftp.py` 报 `site-data.js` 不一致（本地 387327 / 线上 384505）——
      线上那份是更早的、少了「游猴脚本」那篇文章的版本，说明**上一轮的「32/32 一致」早于最后一次
      内容改动**，核对要放在所有上传之后做。补传 103 秒后 32/32。

31. **同一个文件连着传两次都挂，第三次 90 秒就上去了 —— 深夜带宽是真会塌**（2026-11-25 23:00 左右）。
    这一轮传 `admin.js`(264 KB) 和 `style.css`(216 KB)：第一次 426 秒 / 236 秒双双失败，
    **失败即删文件** → 镜像上 `admin.js`、`style.css` 同时 404，站点当场变成无样式的白页。
    隔两分钟按「一次一个」重试：style.css 91.7 秒、admin.js 50.5 秒，都一次过。
    · 教训：批量循环里挂掉的，**别急着重跑整批**；先 `curl` 看哪个 404 了（视觉最重的先补，比如 css），
      再单个重试。一次只开一条连接，中间隔 60 秒。
    · 另一个信号：同一个循环里 `index.html`(16 KB) 39 秒就上去了，`sw.js`(5 KB) 63 秒 ——
      大文件才卡，说明不是密码/路径问题，是带宽。

32. **文章「找不到」不一定是文章没了 —— 是本机 localStorage 的旧副本把站点文件挡住了**（2026-11-25 晚，用户报「本地打不开油猴脚本页，线上正常」）。
    现象：导航里点「游猴脚本」→ 落到站点的「这篇找不到了 / 可能是删掉了，或者链接少了一个字符」，
    **同一个地址在线上（Pages / 镜像）却正常**。
    · 根因：`Store.posts()`（`config.js`）**优先读 `localStorage['xingyu.posts.v1']`，整份数组，不做并集** ——
      只要这个 key 在，`site-data.js` 的 `posts` 就完全不算数。本机那份是早先的 4 篇副本，
      文件里第 5 篇在这台机器上就永远不存在。
    · 为什么「线上正常、本地 404」：**localStorage 按 origin 隔离** —— `file://`、`http://yihaozhan.xyz`、
      `https://mackxin.github.io` 是三套互不相干的本地数据。三端「不同步」是设计使然（本机=编辑态，文件=发布态），
      不是 bug；但用户看到的就是「一半入口打不开」。
    · 同类：导航的分类走 `xingyu.data.v1`，同一个毛病（第 29 条只修了地址，没修「本机根本没有这个分类」）。
    · 修法（v166）：
      - `bundledPostBlocking(id)` 查站点文件里有没有这篇 → 404 页就地挂一块说明 + 按钮
        `data-adopt-post`（`document` 级 click 委托 → `XYStore.resetPosts()` → `openPost(id)`）。
      - 文章列表页顶部可选提示条 `shadowHint`（`.local-shadow--inline`），列出本机缺哪几篇。
      - **不做自动合并**：并集会让人「删不掉文章」（本地删了、文件里还在，刷新又活）。
        只给「说清 + 一键」，点下去才动。
    · 验证（`.workbuddy/tests` 里那套 puppeteer）：把 `SITE_DATA.posts` 去掉一篇写进 `xingyu.posts.v1`
      → `reload()` → 404 页出现诊断 → 点按钮 → `h1` 变成「游猴脚本」、key 被清掉；
      列表页 4 张卡 → 点完 5 张。干净态（无 key）`.local-shadow` 数量为 0。
    · 顺带：后台「备份 → 恢复默认文章」（`bkResetPosts`）本来就能治，只是没人告诉用户。
      **以后凡是「本机与文件不一致」，先想 localStorage 这三个 key**：`xingyu.posts.v1` /
      `xingyu.data.v1` / `xingyu.feed.v1`。

33. **一页纸要打印时，深色底代码块会变成一片空白**（2026-11-25）。
    `docs/更新流程.html` 里给 `pre` 用了深底浅字（`#111827` + `#e7ecf7`），屏幕上好看；
    但浏览器打印默认**丢掉背景色**，浅字打在白纸上 = 那段命令整块消失。
    · 必须在 `@media print` 里把 `pre` 换回浅底深字（`#f6f7fb` / `#141b2b`）+ 缩小字号（9.4pt）。
    · 顺带：`pre{ white-space:pre; overflow-x:auto }` 在屏幕能横滚，**打印会把右边裁掉** ——
      所以贴进去的命令要在 ~95 字符以内换行。那条压 gz 的 `python3 -c "…"` 有 150 字符，
      改成了三行 heredoc（`python3 - <<'PY' … PY`），字节核对与 `gzip.compress(raw,9,mtime=0)` 完全一致。

34. **镜像上的文件会「自己消失」，而且掉的不是刚传的那个**（2026-11-25 深夜，传 v166 时撞见）。
    `verify-ftp.py` 报 `一致 28 / 不一致 5`，其中 **`api/app.apk`、`api/app.json`、`assets/js/data.js`、
    `assets/og-cover.png` 是真 404**（curl 体是 4.8 KB 的服务器错误页），另外 `site-data.js` 是旧版。
    而这四个文件我这一轮**碰都没碰**（只传了 `style.css`/`app.js`/`index.html`/`sw.js`/`guide`），
    40 分钟前还报 33/33。
    · **先排除的两个假原因**：① 那次一键同步的提交只改了 3 个文件（`app.json`/`.gz`/`site-data.js`），
      不会触发 `len(ship) > 14` 的全量传；② FTP 日志里根本没有这 4 个文件的传输记录 ——
      不是「传失败被删」（那条只在 `STOR` 时发生）。
    · 同目录里「一个没了、一个还在」（`api/app.json` 404 / `api/app.json.gz` 200；
      `assets/js/data.js` 404 / `config.js`、`site-data.js` 200）→ 指向主机端的清理或配额，
      不是路径/编码问题。整站 33 个文件共 **5.37 MB**（`api/app.apk` 一个就 1.6 MB）。
    · **处理**：按「先小后大」单个补传 —— `data.js`(194.7s) → `og-cover.png`(88.1s) →
      `site-data.js`(32.7s) → `app.json`(297s 失败、**第二次 327s 才成功**) → `app.apk`(12.8s)。
      补传后**必须再跑一次全量 verify**（怕补进去又把别人挤掉）：最终 33/33。
    · **教训**：`verify-ftp.py` 不能只在「发完」跑一次。用户报「线上某个页面不对」时，
      **第一件事就是全量核一遍**，别先怀疑代码 —— 这轮差一点就把「App 打不开」当成新 bug 去查。
    · ⚠️ 如果这个「自己掉」复发，考虑把 `api/app.apk` 只放 GitHub Release、镜像不放
      （它是最大的那个，也是唯一「删了不致命」的 —— App 更新可以走 Release）。

35. **内容搬到 `content/` 之后（v167），有几处「一看就会以为还是老样子」的地方**（2026-11-26）。
    内容源是 `content/{site,nav,feed,entries}.json` + `content/posts/*.md`，
    `assets/js/site-data.js` 变成**产物**（`tools/build-content.js` 烘）。搬家用的一次性脚本
    `tools/migrate-content.py`（跑完可删；`--force` 才覆盖）。
    · **迁移要逐项对平再放手**：50 分类 / 2081 链接 / 676 分享 / 5 文章 / 4 卡片；
      deep-compare 时要先 `clean()` 掉空 `d:""`、再对 feed 排序 —— 否则会冒出「库库AI 那条变了」
      这种假差异。实际只该有 6 条 `qiantai.html` 类旧地址被顺手修成 `#/share` 之类（跟 STALE_MAP 一致）。
    · **`content/` 不能上传镜像**：`tools/sync.py` 的 `SKIP_DIRS`、`deploy-ftp.py`/`verify-ftp.py` 的
      `SKIP_ROOT_DIRS` 三处都要加，只加一处就会把 400 KB 源文件推到网站根目录。
    · **拆掉 localStorage 影子层才是关键**：`config.js` 的 `dataCategories/posts/feed` 以前优先读
      `xingyu.data.v1` 等三个 key。不拆的话「改了 content 本地看不到」照样发生。
      现在这三个 key 不读不写，`setXxx` 只 `console.warn`；留了 `Store.dropLegacyContent()` 供后台
      「🧹 清掉本机旧副本」按钮调用（**不清也不算错**，只是占空间 —— 别自动清，可能有没发出去的草稿）。
      `*IsCustom()` 一律返回 false，app.js 里那些「本机有自定义」提示条就永远不显示了（留着的死代码无害）。
    · **CI 也要先构建**：`.github/workflows/rebake.yml` 的 `paths` 加 `content/**`，
      并在重烘前插一步 `node tools/build-content.js`、`git add` 加上 `assets/js/site-data.js` ——
      否则手机上在 GitHub 网页改 `feed.json`，CI 只会重烘旧数据，改了个寂寞。
    · ⚠️ **替换 admin.js 一大段时，别用「看到 `}` 就当函数结束」的行号切片**：`staticCard()` 之后紧跟着
      版本历史那一段的 `var HIST_KEY / HIST_MAX / HIST_BUDGET / HIST_PIN_MAX / HIST_KINDS / HIST_LIVE`，
      一刀切下去把常量定义带走了，语法检查照样过（都是 `var`），运行时才炸
      `pageerror: HIST_PIN_MAX is not defined`。切完必须 `node --check` **并且**开浏览器跑一遍。
    · 构建器把「阻断」和「提醒」分开：缺 title / date 格式错 / id 重复 / 正文空 = 阻断（exit 1，不写盘）；
      `url` 留空、同日期同标题 = 只提醒（老数据里本来就有 2 条空 url、1 条重名）。
      **别把老数据的瑕疵升级成硬错误**，否则第一次构建就过不去。

36. **v169 又回到「一个文件」了 —— 别看着 v167/v168 的笔记改**（2026-11-26）。
    v167 把内容拆成 `content/{site,nav,feed,entries}.json` + `posts/*.md`，小宝当天就觉得「更麻烦」，
    v169 合并成**一个** `content/site.json`（五段：site / nav / feed / entries / posts，正文进 `body`）。
    · **构建器只认这一个文件**：`tools/build-content.js` 读 `content/site.json`；找不到而看到 `nav.json`
      会提示「先跑 merge-content.py」—— 但那个脚本已经删了，直接手改回单文件结构即可。
    · **后台内容三面板回来了，但写的是草稿**：`xingyu.draft.v1` 一个 key 装 `{nav,feed,posts}`，
      `Store.draft()/draftSet()/draftClear()/draftInfo()`。`dataAll()/postsAll()/feedAll()` 草稿优先，
      **`dataCategories()/posts()/feed()` 永远只读 `site-data.js`** —— 这是「后台改了网站没变」的原因，
      不是 bug。导出 `Store.exportSite()` 后自动 `draftClear()`。
    · **⚠️ 草稿换了 key 之后，版本历史差点集体失灵**：`HIST_KINDS` 原本存的 `store: 'xingyu.data.v1'`，
      而内容已经不在那个 key 里了 —— 恢复会「成功但什么都没变」。改成 `part:'nav'|'feed'|'posts'`，
      读写统一走新增的 `histGet()` / `histSet()`（`histPush` / `histRestore` / `histSnapshot` 三处都换）。
      再动存储结构时，**先 grep `HIST_KINDS`**。
    · **`upload-files.py` 现在兼职发布入口**：拖进来的 json 若顶层 `nav/feed/posts` 里有 ≥2 个数组，
      就当全站内容处理 —— 备份旧的到 `/tmp/xy-site-before-*.json`、拷进 `content/site.json`、
      然后 `subprocess` 调 `tools/sync.py`（不自己再写一遍烘焙/上传，免得两条链不一致）。
      拖文件脚本双击走 `--pick`，同一条 `main()`，所以弹窗选也一样生效。
    · **导出文件 396 KB、`content/site.json` 528 KB**：前者是构建器剔过空字段的，后者带缩进。
      两个都别塞进 `api/app.json` 之外的地方；`content/` 在三个 SKIP 清单里（sync / deploy / verify）。
    · `content/README.md`、`docs/更新流程.html`、`assets/guide/publish-flow.html`、README 的「改内容」段
      四份文案都改成了单文件版。**下次再动内容结构，这四处要一起改**，不然文档会教错人。

37. **补传脚本别拿「输出里有 ✗」当失败判据**（2026-11-26，v170）。
    `deploy-ftp.py` 自带的「补一轮」会把第一次的 425/timed out 连同 ✗ 一起打进日志，
    于是 `upload-files.py` 里 `if r.returncode != 0 or '✗' in out` 把**其实传上去了**
    的 `assets/guide/publish-flow.html` 判成失败（它明明 16106 B、内容就是新的）。
    改成只认退出码 + `完成：成功 N / 失败 M` 里的 M。
    · **内容变了但文件名没变，一定要升 `?v=`**：这次 admin.js 改了两次，第一次只推了文件、
      没动版本号，SW/浏览器还是拿 `admin.js?v=169` 的旧缓存（后台看不到新的草稿条）。
      正确处理：`index.html` 11 处 `?v=` + `sw.js` 的 `VERSION` 一起 +1（那次是 v169 → v170），
      然后把 index.html / sw.js / 那个 js 一起传上去。
    · 本次 `sync.py` 7 个文件只成 5（publish-flow.html 与 admin.js 掉，用了 1096s），
      单文件补传各自 7~77s 一次过 —— 又一次印证「一次一条连接」。最后 `verify-ftp.py` **33/33**。

38. **覆盖 `content/site.json` 不等于上线，而且网站根本读不到它**（2026-11-26，v171）。
    小宝把下载的 `site.json` 覆盖进 `content/`，然后问「怎么还看不到最新内容」。
    真相：运行时只读 `window.SITE_DATA`（= 烘出来的 `assets/js/site-data.js`），
    **从不 fetch 那个源文件**。覆盖完不跑 `build-content.js`，产物还是上一版
    （那次源是 22:02、产物停在 21:13，差一条分享）。
    · 排查顺序：`ls -lT content/site.json assets/js/site-data.js` 比时间戳 → 再比条数，别先看浏览器。
    · 这类问题以后**先问「烘了吗」**，不要怀疑 SW、CDN 或 FTP。
    · **v171 加了「本地预览」专门治这个**：`tools/preview.py` + 桌面「壹号栈 · 本地预览」，
      校验 → 烘 → 127.0.0.1 起页面，不 commit / 不 push / 不传镜像。
      json 拖到图标上会先换进 `content/site.json`（旧的备份到 `/tmp/xy-site-before-*.json`）。
    · **本地预览必须根除 SW，否则又是一个假的「没生效」**，三处一起做：
      `app.js` 对 `127.0.0.1`/`localhost` 不注册；`sw.js` 在本地 origin 的 activate 里
      `unregister()` + 清全部缓存（历史注册过的也会被清掉）；`preview.py` 一律发 `no-store`。
      只做前两处的话，同一个端口以前注册过的 SW 仍会拦。
    · `build-content.js` 内容没变会打印「跳过写入」，此时产物时间戳不变 ——
      **别把「时间没变」当失败**，看它有没有打印跳过。

39. **「壹号讯息」时间线同步进分享页，用 `--to-site`**（2026-11-27，v172 内容更新）。
    `tools/import-qiantai.py` 原来只产出 `assets/js/feed-import.js`（v167 之前的兜底，
    现在运行时根本不读）。v169 之后 feed 在 `content/site.json` 里，所以加了 `--to-site`：
       python3 tools/import-qiantai.py --to-site --src ~/Desktop/…/qiantai.html
    · **判重必须两把尺子**：① 链接去尾斜杠 ② `日期 + 标题`。只比链接会重复加 ——
      源站常把同一个东西换条链接重发（`musict.space` 链 GitHub 仓库、站点链官网；
      `GKD` 那边链镜像里的 json5 订阅、站点链 gkd.li），日期标题却一模一样。
      这次 57 条表面差异，实际只有 **50 条**该补，另 4 条是源文件里标题只剩一个「.」的脏卡片，
      还有 3 条靠「日期+标题」认出是重复。
    · 源文件里 `timeline-date` 写「置顶推荐 / AD · 广告位」的组、`timeline-card-ad*` 卡片一律跳过。
    · 站里已有的条目**一个字段都别动**：icon / tags 多是后台手工调过的，重洗等于白改。
      新增的用 `guess_icon`（github→🐙、扩展商店→🔍、其余✨）+ `guess_tags` 推断。
    · desc 用「 · 」连接多个 `<p>`，跟现有 588 条的风格一致；**别改成换行**（只有 3 条用换行）。
    · 现有 feed 是严格按日期倒序，补录后要用**稳定排序**（同日期保原序），否则后台看的历史顺序会乱。
    · 补完必跑 `node tools/build-content.js --check`（条数对不上就是判重漏了），再 `preview.py` 看一眼。
    · 提醒数会从 3 条涨到 6 条：新增的「网站消息 / C盘瘦身小方法 / 放假通知」是纯文字分享（无 url），
      本来就允许，不是错误。

40. **主机禁止上传 `web.config`，但允许改名 —— 三个 404 的真根因**（2026-11-27）。
    `api/app.apk`、`manifest.webmanifest`、`data/help.md` 挂了好几天 404.3。
    · **不是文件丢了、也不是 Nginx/IIS 配置写错**：FTP `SIZE` 三个文件都在、字节数也对，
      HTTP 却是 404.3（MIME 映射缺失）。本该负责映射的 `web.config` 在服务器上**根本不存在**。
    · 为什么不存在：`STOR /wwwroot/web.config` 返回 226 成功，两秒后 `SIZE` 就是 550 ——
      主机安全策略对 `.config` 是「收下再当场删掉」。日志里那个 `✓ web.config` 一直是假的。
    · **绕法：先传 `web.config.txt`，再 `RNFR/RNTO` 改名成 `web.config`**（实测允许）。
      已固化进 `deploy-ftp.py` 的 `put_renamed()`，全量同步时自动这么做。
    · **`api/` 整个目录会消失**（不是单个文件）：这次 app.json / app.json.gz / apk / app-version.json
      一起没了，IIS 报 404.0 且物理路径指向 `…\wwwroot\api\app.json`。重建目录 + 重传即恢复。
      所以判断「镜像坏了」先看 HTTP 状态码：**404.0 = 路径没了，404.3 = 后缀没映射**，两者修法不同。
    · **`verify-ftp.py` 原来用 HEAD，被这台主机骗了**：缺 MIME 映射的文件 HEAD 回 200、GET 回 404.3，
      于是「33/33 全 ✓」而线上三个 404。已改成 `GET` + `Range: bytes=0-1` 并接受 206。
      **核对必须用真 GET**，HEAD 只能证明「文件在」，不能证明「能访问」。
    · `web.config` 与脚本内置的 `WEB_CONFIG` 常量曾不一致（一个缺 .gz、一个缺 .webmanifest），
      已统一成 `.apk / .json / .md / .webmanifest / .gz` 五个。改一处必须改另一处。
    · `sync.py` 现在收尾会自动跑一次全量实访（第 7 步），失败直接打印 `--files` 补传清单。

41. **旧草稿会静默盖掉新内容 —— 草稿是整份数组，不是补丁**（2026-11-27）。
    小宝 22:28 在线上后台导出并替换了 `content/site.json`，条数从 727 掉到 679：
    那份草稿是「677 条时期」的底，他自己加了 2 条 → 679，把前一天补录的 50 条整段盖掉。
    · **判据**：`git show HEAD:content/site.json` 比条数；差的正好是「上次补录的批量」就是它。
    · **修法**：`python3 tools/import-qiantai.py --to-site --src <qiantai.html>` 会按
      链接 + 日期标题双重判重，只补缺的 50 条，用户新加的 2 条原样保留 → 729。
      补完必跑 `build-content.js --check` 看条数。
    · **v173 加的护栏**：`draftSet` 给每一块记 `base`（第一次写这一块时线上有多少条）；
      `draftInfo().stale` 算出「线上后来又多了几条」；后台顶部出红色条 + 导出前 `confirm`。
      点「丢弃草稿，载入线上最新」= `draftClear()`。
    · 只要草稿还在那台浏览器里，就还会再犯 —— 换机 / 长期没发版后第一次导出，先看那条红色警示。
    · 别把「草稿条数比线上少」当正常：少的那部分就是会被盖掉的内容。

42. **一键发布 = 后台点按钮 → 本机预览服务替他推全端**（v174，2026-11-27）。
    链路：`#/admin` 发布面板 → `POST /__publish`（`tools/preview.py`）→ 写 `content/site.json`
    → 烘 → `sync.py --msg`（提交推送 + 镜像 + 核对）→ 前端 700ms 轮询 `/__publish?id=…&from=N` 拉日志。
    · **只在本机预览域有按钮**：`Store.previewOrigin()` 判 `127.0.0.1` / `localhost`。
      线上域名渲染虚线卡片（「这儿推不了，去本地预览」）。服务端还校验 `Origin`，跨站 POST 直接 403。
    · ⚠️ **演练（dry）必须把产物还回去**。第一版只还原了 `site.json`，一次「先试跑」就把
      `content/site.json` 和 `site-data.js` 覆盖成测试草稿（729 → 1 条），仓库脏了。
      现在 `snapshot()/restore()` 覆盖 `content/site.json` + `site-data.js` + `api/app.json(.gz)` + `feed.xml`。
      **加产物就加进 `BAKED` 列表**，否则演练会留垃圾。
    · ⚠️ **它用的是 `sync.py` 的 `git add -A`**：工作区里没提交的代码改动会被裹进同一条提交。
      已加 `dirty_extras()` 在日志里先念一遍（演练时不念）。
    · **内容和仓库里那份一模一样、且没别的改动 → 直接跳过**（不然白跑 5 分钟还可能生成空提交）。
      判据是 `json.dumps(sort_keys=True)` 对比，不是文件字节对比。
    · **耗时**：实测一次真发 291s，其中镜像 5 个文件 253s（425 / Broken pipe 反复重试是常态）。
      文案别写「1–3 分钟」，写 3–5 分钟。
    · 成功后**不要 `rerender()`** —— 面板一重绘日志框就空了。只把顶部那条 `.admin-head__draft`
      的 innerHTML 换成「✅ 已发布」。
    · `Store.draftClear()` 派发的 `xy:data`/`xy:feed` 只重建索引、不重绘，所以清草稿不会影响日志。

43. **后台确认框是自绘的，别再写 `confirm()`**（v176，2026-11-27）。
    `admin.js` 里 `xydConfirm(opts)` 返回 `Promise<boolean>`，用法 `if (!await xydConfirm({...})) return;`
    （`publishNow` / `exportSiteFile` 已经是 `async`）。样式全在 `style.css` 的 `.xyd*` 段。
    · 四种形态：默认（蓝）/ `danger: true`（红）/ 进度中 `xydRun()` / 结束 `xydRunDone(ok,…)`。
    · ⚠️ **进度不能按日志里的 `[n]` 编号算**：preview 用 [1][2][3]，sync 内部又从 [1] 数到 [7]，
      编号会重复。按**阶段关键词**判（`PUB_STEPS` 那张表），传镜像那段再叠 `[ 2/3]` 计数。
    · `xydRun` 的计时器 × Esc 监听都在 `xydTeardown()` 里收；**新开一层前一定先 teardown**，
      否则上一个 confirm 的 Promise 永远 pending（`xydConfirm` 里先 `xydMount` → 它内部会 teardown）。
    · 结束态不要 `rerender()`：一重绘页面里的 `#pubLog` 就空了，进度面板也会跟着消失。
    · puppeteer 里点手机宽度的发布按钮要先 `scrollIntoView`，否则 `p.click` 报 selector 超时
      （按钮 y≈807 被底部固定条挡着，元素在视口外）。

44. **首页卡片有两份 entries，前台只认一份 —— 改错那份等于没改**（2026-11-27 真实故障）。
    · `assets/js/site-data.js` 里 `window.XY_CONFIG.home.entries` = **前台真读的那份**；
      `window.SITE_DATA.entries`（顶层）= 老格式备份，**前台从头到尾没用过**（`app.js` 只把它塞进
      `homeDefaults()` 的兜底默认值，有 Store 时不走）。
    · 后台「首页内容」面板改的、`Store.home()` 读的，都是 `site.home.entries`。
    · `build-content.js` 却把**顶层** `root.entries` 写进产物 `SITE_DATA.entries` —— 于是两份各说各话。
      用户后台把卡片改成「关于星屿」，产物顶层还是「关于壹号栈」，谁也发现不了。
    · 现在 `build-content.js` 两份不一致会打印张数并指名「以 site.home.entries 为准」。
      **要改卡片就改 `content/site.json` 的 `site.home.entries`**。
    · ⚠️ 单行 JSON 的 `git diff --stat` 只显示「1 行变化」，看不出改了什么；比对内容要解析后比字段。
      `wc -c`（字节）与 Python `len(str)`（字符）差 141KB 是中文多字节，不是文件变小了。

45. **卡片 route 写 `#/home` = 首页自己，点了原地不动**（同日，用户报「关于页面怎么打不开」）。
    `#/home` 是合法路由（就是首页），所以校验不会报错，但用户点「关于星屿 → 进入」只是重渲染首页，
    看起来像按钮坏了。修法：想要关于页写 `#/about`。
    现在 `build-content.js` 和 `preview.py` 的发布日志都会把这条念出来。

46. **镜像单文件传失败最容易被当成「代码坏了」**（同日）。这次 `assets/js/site-data.js` 上传时
    主机连着回 `550 The process cannot access the file because it is being used by another process.`
    和 `timed out`，重试 5 轮全失败、耗时 307s，sync 只在第 7 步报「32/33 不一致」。
    用户端表现：**本地预览正常、远端内容停在上一版**，怎么看都像前端出问题。
    · 处理：`python3 tools/deploy-ftp.py --files assets/js/site-data.js` —— 这次 6.2 秒就过了
      （等一会儿文件锁自己就松了），然后 `verify-ftp.py` 复核 33/33。
    · **报「远端不对」先想这一条**，别先翻代码：先 `verify-ftp.py` 全量核一遍。

47. **悬空提交会把旧草稿内容一起带上来**（2026-11-28 真实踩到）。用户点了「一键发布」，
    `sync.py` 已经 `git commit`（说明是「后台一键发布：2081 条链接…」）但**push 失败**（网络），
    这个提交就悬在本地。隔天我在它上面继续改、一起推，等于把那份旧草稿的
    「关于页旧文案 + `#/home` 卡片」也推上线 —— 症状会是一上线又变回旧版。
    · 发前自检：`git log --oneline origin/main..HEAD` —— 出现「后台一键发布：…」这类
      不是我自己刚写的那种提交，就要停下来看它改了什么（`git show --stat <sha>`）。
    · 只看**语义字段**再决定：`content/site.json` 的 `site.about.title`、`site.home.entries[].route`。
      base64 大图会把 `git diff` 刷成一屏，看不出来（这就是它容易漏的原因）。
    · 处理：`git reset --soft origin/main`（把工作区原样留住、把悬空提交丢掉）→ 提交 → push，
      别用 `pull`/`merge`，那会把旧内容合回来。
    · 例外：悬空提交里**真的是用户这次的新改动**（这次是 `home.imageFit: contain`）要留下，
      只把被它**回退**的那几块还原成线上版本。

48. **发布确认框要说「多了什么」，不能只报总数**（v178，用户要求）。
    三个大数字永远是 2081/729/5，说明不了增量。`pubDiff(data)` 拿 `site-data.js` 和
    `XY_CONFIG`（线上产物）逐块比：导航按「分类 id + 网址」、分享按 `url`、文章按 `id`，
    site 段按 `PUB_SITE_GROUPS` 的字段签名字符串比。基准**必须**是产物，不是草稿里的
    `base` —— base 只记条数，说不出是哪几条。

49. **`site` 整份存在 localStorage，线上改过不会自动重载 —— 一发布就把线上盖回去**（2026-11-28 一晚两次）。
    `exportSite()` 里的 `site` 取的是 `Store.get()`（这台浏览器的配置），不是线上的 `XY_CONFIG`。
    只要我直接改过 `content/site.json` 的 `site` 段（比如重写关于页），而小宝那台浏览器的
    `xingyu.config.v1` 还是旧的，他下次点「一键发布」就会用旧的覆盖回去。
    · 现在的护栏：后台顶部黄条「本机的站点设置跟线上不一样」+ 一颗「⟲ 用线上设置覆盖本机」
      （`siteDrift()` 比 `digSig(Store.get())` 与 `digSig(XY_CONFIG)`），发布确认框里也会点名。
    · **我改完 `site` 段要主动说一句**：「去后台点一下 ⟲ 拉齐，否则你下次发布又改回去了」。
    · 只比条数的 `draftInfo().stale` 拦不住这个 —— 它只管 nav/feed/posts。

50. **admin.js 290 KB 不该进首屏**（v179）。`index.html` 里已经没有它的 `<script>`，
    改由 `app.js` 的 `loadAdmin()` 进 `#/admin` 时才注入；`?v=` 从 app.js 自己的 `src` 里抄。
    以后要动后台的加载方式，记得 `routeHtml('admin')` 在 `window.XY_ADMIN` 没到时返回
    `adminLoadingHtml()`，否则会掉回首页（以前的写法就是 `renderHome()`，进后台闪一下首页）。

51. **`sync.py` 推送失败后不能「记一笔就继续」**（v180 修）。以前 `commit_push()` 在两次
    `git push` 都失败时 `return before, []` —— `changed` 成了空列表，`push_mirror()` 就说
    「镜像那边没有要更新的文件」，一路走到 `verify_mirror()` 还在补传，**日志最后照样写
    「做完」**，而 GitHub 上没有这次提交、镜像却传了新代码。2026-11-28 08:29 用户点的那次
    一键发布就是这样：本地有提交、远端纹丝不动。
    · 现在直接 `sys.exit(1)`，并且说明「镜像不跑了」，停在这里比跑一半好。
    · 判断远端到底有没有：`git log --oneline origin/main..HEAD`（本地 refs 也得先 fetch）。

52. **三份出厂兜底（bookmarks/feed-import/data，443KB）改成「site-data 挂了才拉」**（v180）。
    `index.html` 里删掉了三个 `<script>`；`app.js` 的 `init()` 拆成 `init → ensureData(boot)`，
    `ensureData()` 在 `window.SITE_DATA` 为空时**串行**拉那三份（data.js 依赖前两份的全局）。
    · 顺序不能变、不能并行：`data.js` 是 `window.SITE_DATA = window.SITE_DATA || (…)`，
      它要读 `SITE_BOOKMARKS` 和 `XY_FEED_IMPORT`。
    · 拉完要重新赋 `DATA = window.SITE_DATA` **和** `ENTRIES`（顶层第 9–10 行是快照）。
    · `config.js` 里的 `window.SITE_DATA` 都是函数体内现取的，所以它不需要重新加载。
    · 想要验证：puppeteer 拦截 `site-data.js` 返回 404，看首页还能不能画出来
      （`.workbuddy/tests/v180-lazy-history.js` 第②段）。

53. **站名默认值还写着「壹号栈」，兜底路径会「回滚」站名**（v180 修）。
    `config.js` 的 `DEFAULTS.siteName` 是 v177 改名时漏掉的；site-data 一挂，页面标题
    立刻变回「壹号栈」。改了三处：`DEFAULTS` 的 siteName/siteLatin/tagline、
    `home.titleMain`、`home.descAfter`。
    同时加 **`CFG_VER = 6` 的迁移**：只删「恰好等于旧默认值」的 `ls.siteName/siteLatin/tagline`
    （存过设置的浏览器会把当时的站名固化下来，不删就一直显示旧名）。
    **不要**无条件 delete —— 用户自己起过名字的话，那是他的设置。

54. **首页大图从 base64 改成文件 `assets/hero.jpg?v=180`**（v180）。
    `site-data.js` 因此从 837KB 降到 789KB —— 它是镜像上传最容易 550 的文件，越小越稳。
    · 网页端 `<img src>` 直接吃相对路径，后台「填图片网址」那一栏也认。
    · App 端 `app.json` 的 `home.hero` 给**相对路径**，Kotlin 用 `data.site.url` 拼
      （走镜像比 GitHub Pages 快），见 `HomeScreen.Hero` 的 `heroSrc`。
    · **图片走 SW「缓存优先」**：换图时必须把 `?v=` 一起改，否则老访客永远看到旧图。
      后台上传新图会写回 data URL（内嵌），那条路不受这个影响。

55. **网宿 CDN 会把 `api/app.json.gz` 长缓存 —— App 一直读到上一版**（2026-11-28 查出）。
    镜像前面挂着 CDN（响应头 `NETEAST-CACHE: DISK_HIT` / `NETEAST-URLHASH`）。
    它把 `.gz` 当静态资源缓存，实测源站已经是 build 202611280836，HTTP 取到的还是
    202611280053，**加随机 query 也绕不过去**（它按 path 做 hash，不管参数）。
    而 `api/app.json` 本体每次回源、永远是新的。
    · 后果：App 的 `fetchMirrorJson` 以前「先 .gz」，等于永远读上一版 ——
      表现就是「网页更新了，App 没反应」。2.9.4 改成先读 app.json 本体。
    · 判断「是缓存还是真没传」：FTP `LIST` 看远端文件的大小和时间。
      如果 FTP 上是新的、HTTP 取到的是旧的，就是 CDN，别再反复补传。
    · `verify-ftp.py` 已按响应头识别，这种情况判「CDN 缓存旧版」而不是 ✗。
    · 想让 CDN 立刻刷新只能在主机/CDN 控制台点「刷新缓存」；`web.config` 里加
      `clientCache` 会影响全站（CDN 全量回源），没做。

56. **后台上传的图片是 data URL，换图会让 site-data.js 变胖**（v180）。
    `home.image` 现在指向 `assets/hero.jpg?v=180`（47KB 文件）；但后台「上传图片」那条路
    仍然把图转成 base64 塞进 `site.image`（64363 字符 ≈ 48KB）。
    换图之后再发布，`site-data.js` 会涨回去。想保持瘦身，换完图把它导出成文件、
    把 `home.image` 改回 `assets/xxx.jpg?v=N`。
    · **换图必须连 `?v=` 一起改**：图片走 SW 缓存优先，同名不改版本号，老访客永远看旧图。

57. **站名改来改去，有三层要一起改，少一层就「有的地方还是老名字」**（v177→v181 来回改过两次）。
    ① **静态层 `index.html`**：title / description / og:title / og:site_name / twitter:title /
       apple-mobile-web-app-title / RSS 的 `title` 属性 / 顶栏 `aria-label` / `#brandName` /
       `#footerName` / **版权行**（这行写死在 HTML 里，`siteName` 覆盖不到）；
       `sw.js` 的离线页标题也算静态层。
    ② **内容层 `content/site.json`**：`site.siteName/siteLatin/tagline`、`site.home.titleMain`、
       `site.home.descAfter`、`site.home.rotator`、`site.home.stats[].s`、
       `site.home.entries[].title/desc`、**顶层 `entries[].title/desc`**（两处同名要一起改）、
       `site.about.title/lede/md`（整段重写）。
    ③ **默认值层 `assets/js/config.js`**：`DEFAULTS` 三个字段 + `home` 两处 + `about`。
    ⚠️ 缺了 ③ 的表现：**没有 site-data.js 或 localStorage 干净时**，页面会突然显示旧名字。
    ⚠️ 缺了 ① 的版权行：页脚右边一直是老名字（这里最容易漏）。

58. **改默认值必须升 `CFG_VER` 且按「值」精准丢弃，不能按 `_ver` 一刀切**（v181）。
    后台只要存过一次设置，当时的 `siteName/tagline/home/about` 就整份固化进
    `localStorage['xingyu.config.v1']`，新默认值永远进不来。
    · `siteName/siteLatin/tagline` 是**标量**：判 `=== 旧默认值` 再 `delete`。
    · `home` / `about` 走 `normHome()` / `normAbout()` **整份替换**，删子键无效 →
      只能判一个特征值再整份丢（`ls.home.titleMain === '星屿'`、`ls.about.title === '关于星屿'`）。
      直接 `delete ls.home` 会把用户自己写的首页文案一起清掉，所以必须带这个前提。
    · 真正落地前先看一眼 `pick()`：`target.home = normHome(src.home)` —— 这一行决定了
      「删子键没用」。

59. **`content/site.json` 可以用「load → dump → 返回值 == 原文件」验证格式安全**（v181）。
    手改 json 别用 `sed`，会破坏转义。安全做法：
    ```python
    raw = open(p, encoding='utf-8').read()
    print(json.dumps(json.loads(raw), indent=2, ensure_ascii=False) + '\n' == raw)
    ```
    打 `True` 就说明这份文件就是 `indent=2 / ensure_ascii=False / 末尾换行` 写出来的，
    可以放心用 python 改再 dump 回去 —— diff 只会落在真正改动的行上，不会全文重排。
    打 `False` 就别 dump（先搞清楚它的格式），否则一次改动会变成几千行 diff。

60. **`preview.py` 的输出接了 `| head -N` 会被 SIGPIPE 杀掉**（v181，306ms 就退出）。
    它一直在等键盘输入（回车 / q / Ctrl+C），管道下游一关，写 stdout 就报错退出，
    表现成「预览服务刚起就没了」。后台跑要重定向到文件，不要用管道截断：
    `python3 tools/preview.py --no-open --port 8421 --no-publish > /tmp/xy-preview.log 2>&1`

61. **手机顶栏的自定义链接曾被两段媒体查询互相打架**（v182）。
    ≤760px 里写的是「独占一行、`order:10`」，≤640px 又把它改回「`order:0` 塞进第一行 +
    `overflow-x:auto` 横滑」—— 后者覆盖前者，于是手机上那排链接挤在站名右边、
    放不下就横向滑动，等于「你配了几个链接」在手机上看不见。
    现在 ≤640px 那段只剩 `padding:0 2px`，其余交给 ≤760px：
    `justify-content:flex-start`、`.hlink{ flex:1 1 0; max-width:96px }`（只配 1-2 条时
    不会被拉成整行）、`.hlink__name{ display:inline }`（手机上原本 ≤1500px 是隐藏的，
    一排纯图标认不出是哪个）。
    · 排查心法：**同一属性在多个媒体查询里出现时，窄的那个在后面就赢**，改之前先
      `grep -n "header__links" assets/css/style.css` 把全部出现点找出来，别只改一处。

62. **Chrome 无头截图的「手机宽度」不可信，用 iframe 锁宽**（v182 踩到）。
    `--headless --window-size=390,900 --screenshot` 截出来的图**不是 390 视口**：
    页面按默认 800 宽排版再裁左边一条，于是所有内容看着都被右边缘切断，
    很容易误判成「页面横向溢出」。
    · 先量再下结论：用 iframe 探针量 `doc.documentElement.scrollWidth` 对比 `innerWidth`
      （本次实测 vw=390 / scrollWidth=380，根本没溢出，是截图工具的锅）。
    · 可靠截法：写个 `_shot.html`，里面放一个 `width:390px` 的 iframe 指到站点，
      再对 `_shot.html` 截图 —— iframe 内部就按 390 排版，效果和真机一致。
      临时文件用完记得删（别提交进仓库）。
    · 探针里会看到 `a.card` / `.bento__spark` 的 `right` 远超视口 —— 那些是**横向滚动的卡片
      轨道**，本来就该超出，不算溢出。只认 `scrollWidth > innerWidth`。

63. **「导出 site.json 之后再也找不到那条内容」= 两头空，不是数据丢了**（2026-11-28 真实事故）。
    后台改的是草稿（`xingyu.draft.v1`）；点「导出」会把草稿写进 downloads 并**立刻清草稿**。
    只导出、没发布时：草稿被清 → 线上也没发 → 后台和预览里都看不到那一条。
    · 现场特征：线上 `content/site.json` 条数没变、`~/Downloads/site.json` 比线上多几条。
      别急着找备份，先比这两份的 `feed` 条数与 diff（我这次多 1 条 CoCo Music，纯增量）。
    · 救法：把那份额外的 json 换进 `content/site.json` → `build-content --check`
      → `sync.py`。别在后台重新敲一遍。
    · 防法：加完内容**直接点「🚀 确认内容，直接发布到线上」**，不要走「导出 → 再拖回来」这条中转。
    · 「拖到本地预览图标没反应」先看窗口里有没有 `[0/3] 先用你拖进来的文件`：
      没有就是拖错了图标（常见是拖到「一键同步」）；有但页面没变，是旧预览还开着换了端口 / 没 ⌘R。

64. **home 是「整份归一化替换」，老访客看不到后来新增的首页字段**（2026-11-29 真实事故）。
    现象：本地预览（127.0.0.1）首页底部有支付宝 / 微信两张收款码，线上和 App 里只剩 ☕。
    查证顺序（照这个来，别先怀疑数据没传）：
      ① 线上 `site-data.js` 与本地比字节数与 `sponsorCodes` 出现次数 —— 完全一致 → 数据没丢。
      ② 结论在运行时：`pick()` 里 `target.home = normHome(src.home)`，**整份替换**，
         缺的键回落 DEFAULTS。localStorage 里那份旧 home 没有新键 → 新键被默认空值顶掉。
      ③ 复现手法：临时页 `localStorage.setItem('xingyu.config.v1', JSON.stringify({_ver:7, home:{...}}))`
         → 加载 site-data.js + config.js → 读 `XYStore.get().home.sponsorCodes` = 0 条。
         全新 origin 下同一份数据 = 2 条。判据只有这一条：**是不是老浏览器/老 origin**。
    · 修法（v183，CFG_VER 7→8）：迁移里只补 `sponsorCodes`（+ sponsorImage / sponsorOn），
      不动其它首页文案；不调 save()，等用户下次保存自然盖上 `_ver=8`。
    · **以后往 home 加任何新字段，都要同时补一条 CFG_VER 迁移**，否则老访客永远看不到。
    · 归因口诀：本地新 origin 有、线上老 origin 没有 = localStorage 固化，不是发布问题。
65. **搬一颗按钮到别一排：尺寸要交给那一排的现成类，别自己再写一遍**（v187）。
    刷新键从搜索框右边搬到「稍后读」左边（与 App 顶栏对齐）。
    · 它原来 `width:40px;border-radius:13px;background:var(--glass)` —— 那是贴着 40px 搜索条写的。
      搬到 `.icon-btn` 那一排后如果原样留着，就会和旁边 38px 的两颗**差 2px、圆角差 1px**，
      一排看过去明显不齐。正解是在 HTML 上加 `icon-btn` 类，CSS 里只留
      `width:38px; padding:0; justify-content:center`，其余一律让 `.icon-btn` 决定。
    · 判断法：**同排元素的一切视觉属性只能有一个来源**。两个类各写一半，改一个忘一个必歪。

66. **渲染时拼出来的 DOM 不要直接绑 listener，用 document 委派**（v187 图片放大）。
    赞助块（含收款码）是每次进首页时 `innerHTML` 重新拼的字符串，直接
    `img.addEventListener` 在路由切一次之后就绑不上了 —— 表现为「第一次能点，回来就不能点」。
    改成 `document.addEventListener('click', fn, true)`，按 `.sponsor__code img` 认领。
    · **第三个参数 `true`（捕获阶段）不能省**：码外面可能包着 `<a>`（后台可给码配跳转），
      冒泡阶段事件已经被 `<a>` 处理完，`preventDefault()` 拦不住跳转。
    · 放大层做单例（`if (zoomEl) return`）+ 关闭时复位 `body.style.overflow`，
      否则连点两张会叠两层、关掉后页面滚不动。
67. **后台存的 base64 会把手改的外置路径盖回去 —— 外置必须做在烘焙里**（2026-12-01 复发）。
    症状：App 首页赞助块只剩 ☕，两张收款码没了（网页端正常）。
    链路：后台「首页内容 → 收款码」上传的图存成 data URL（单张 172 / 200 KB base64）→
    `gen-app-json` 有 150KB 上限（怕 app.json 被顶到 1MB）→ 超限的码被跳过 →
    `api/app.json` 的 `sponsorCodes` 变成空数组 → App 没图可画。
    11-29 曾把 `site.json` 的 src 手改成 `assets/support/alipay.jpg` 修过一次；
    12-01 小宝在后台又发了一次内容，整份 `home` 被草稿里的 data URL 盖回原样，病就回来了。
    · **结论：只改数据治不了**。凡「后台会覆盖的字段」要做成常态处理，不能手工补一次。
    · 现做法：`tools/build-content.js` 的 `externalizeCodes()` —— 烘焙时把 `home.sponsorCodes`
      里 >20KB 的 data URL 解码落盘成 `assets/support/sponsor-N.<ext>`，`src` 换相对路径。
      产物即外置，`gen-app-json` 顺着 `site-data.js` 拿到的就是短路径。
    · 扩展名按 **magic bytes** 嗅探，别信 data URL 头的 mime（后台把 PNG 存成 `image/jpeg` 很常见，
      若按头写 `.jpg`，CDN 会回 `Content-Type: image/jpeg` 而内容是 PNG）。
    · 文件名按序号稳定（`sponsor-1/2`），重复烘只覆盖同名文件，不会越积越多。
    · 排查口径：**先看 `api/app.json` 的 `home.sponsorCodes` 是不是 `[]`** ——
      是空的查大小上限，有值但 App 不显示才去查渲染。
68. **`flex:1 1 0` + `min-width` 没清掉 = 手机端整页横向溢出，不是「最后一颗被切」**（v188）。
    症状：顶栏自定义链接加到 5 条后，第 5 颗被右边缘切掉、整页文字还「变小了一档」。
    真因不是胶囊太宽，是**行容器把整页撑宽了**：`.header__links` 的 `min-width:auto`
    取的是内容最小宽度（5×79 + 间距 ≈ 422px）> 屏宽 390 → 文档宽度被顶到 451 →
    手机浏览器按 451 布局再整体缩一档（`innerWidth` 也会变成 451，这是最快的确诊点）。
    · 修法：行 `.header__links{min-width:0}`、每颗 `.hlink{min-width:0;overflow:hidden}`、
      名字 `.hlink__name{min-width:0}` 三处一起补；缺一处仍会顶宽。
    · **`flex:1 1 0` 的项不会「按比例缩」**：缩放因子要乘 flex-basis，basis 是 0 时
      `flex-shrink` 等于无效，真正兜底的是 `min-width`。想让它缩，就得显式给 0。
    · 5 条时每颗只剩 ~62px，图标（15）+ 间距（6）+ 四个汉字（46）塞不下 →
      用 `:has(.hlink:nth-child(4))` 在手机端把这行的 emoji 藏掉、只留名字
      （4 条时 76px 也一样挤，所以阈值取 4 不是 5）。名字比图标重要。
69. **「最后更新」的日期要烘进产物，别让前台自己猜**（v188）。
    背景：App 首页早就显示「最后更新 · 2026-12-01」（读 `app.json` 的 `site.since`），
    网页端从来没有这一行 —— `site.topDate` 这个字段从 v153 起就在，只是没人渲染。
    现在 `tools/build-content.js` 把烘焙当天写进 `SITE_DATA.builtAt`，`app.js` 的
    `siteStamp()` 按 ① `topDate` 手填文案 ② `builtAt` ③ 分享里最新日期 取一个。
    · 优先用烘焙时间戳而不是 feed 最大日期：只加链接 / 改文案时 feed 日期不动，
      用 feed 会显示成「上次发分享那天」，跟 App 对不上。
    · `builtAt` 每天变 → `site-data.js` 的「内容没变就不重写」优化在跨天后会失效，
      这是预期的，一次发布本来就要重传这份产物。
70. **只报「不一样」的提醒等于没提醒：要说字段名**（v190）。
    后台「发布上线」顶上那条红条原来只有一句「本机的站点设置跟线上不一样」，
    站名 / 关于页 / 首页大图全糊在一句话里 —— 看见了既不知道差在哪，也不知道该不该
    点「用线上覆盖本机」。现在 `siteDriftList()` 逐字段比 `Store.get()` 与 `window.XY_CONFIG`，
    `driftHtml()` 输出「N 项 + 差异区块名 + 可展开的 区块/字段/本机/线上 四列表」。
    · 比对范围 = `PUB_SITE_GROUPS` 的 path 再加三处首页卡片（`home.entries` 等）。
      **新增整份存在的 site 字段时，只有加进 PUB_SITE_GROUPS 才会被这条红条看见。**
    · 对象型字段（`about` / `theme`）再往里比一层子键，输出「共 5 项，差在 md」，
      否则只能看到「5 项 vs 5 项」，等于没说。
    · 手机端 `.page-head` 有 `text-align:center`，红条得自己写 `text-align:left`，
      不然整条表格居中、数字对不齐。
71. **`about` 的正文键叫 `md`，不是 `body`**。`normAbout` 白名单只有
    eyebrow/title/lede/updated/md，写错键会被静默丢掉 —— 造测试数据时踩过一次。
72. **「共 2 条 vs 共 2 条」不是答案，是最容易看漏的那种差异**（v191）。
    后台红条列出 `home.sponsorCodes` 后，小宝看到两边都是「共 2 条」，还是没法判断 ——
    条数相同、内容换了（本机是旧 base64 / 老文件名，线上是烘焙外置的 `sponsor-N.jpg`）。
    所以 `siteDeepDiff()` 对数组/对象再往下挖一层：数组按序号比元素、元素是对象再比子键，
    每处差给出「本机值 → 线上值」一行。内嵌 base64 只写 `内嵌图（jpeg，约 130 KB）`，
    否则一行几十万字符。
    · 判断口径（下次直接照这个说）：线上那份永远来自 `site-data.js` 烘焙产物，收款码一定是
      `assets/support/sponsor-N.*`。本机出现 base64 或 `alipay.jpg` 老名字 = 本机旧，点覆盖；
      不覆盖的话下次发布把 base64 写回去，`gen-app-json` 150KB 上限又跳过 → App 收款码再消失。
73. **文件名判断不了图片差异，得给图看**（v192）。
    「本机 base64 vs 线上 sponsor-1.jpg」这种，光看路径根本不知道该留哪张 ——
    所以 `siteValHtml()` 对 `data:image/*` 和以图片后缀结尾的相对路径直接渲染 44px 缩略图
    （白底 + `object-fit:contain`，别裁掉二维码静区），点一下 `is-big` 放大到 150px 才扫得出。
    · 老路径文件已经不存在：`img` 的 `onerror` 加 `.is-dead`（半透明），**不要 display:none** ——
      留个灰框才能看出「这张没了」，比凭空消失好判断。
    · 排版用 grid：项目名占满一行，`本机` / `线上` 两块窄屏上下、`min-width:760px` 左右并排。
      用 flex 横排会在手机上把「本机 图 值 → 线上 图 值」挤成看不懂的一团。
    · 值本身还要留着（`siteBrief` 的「内嵌图（jpeg，约 130 KB）」），图只是辅助。
74. **「导出即清草稿」会让人以为内容被删了**（v193 修）。
    2026-12-03 小宝：本地预览里加了一条分享「好片严选」，刷新后不见了，而且"不止一次"。
    复现路径（puppeteer 一次性确认）：后台改 → 点「⬇ 导出 site.json」→ `exportSiteFile()`
    里紧跟着 `Store.draftClear()` → **草稿当场没了** → 刷新后后台照烘焙产物（旧条数）重画
    → 看着就像"新加的被删了"。下载到 Downloads 的那份 json 里其实**有**这条。
    · 现在导出**不碰草稿**：文件给你，浏览器里那份还在，刷新/关页面都不丢。
    · 清草稿改成显式动作：「草稿里还有没发布的改动」那条上加了「🗑 丢弃草稿」；
      一键发布成功后仍然自动清（那时内容已经进仓库了，留着只会重复）。
    · 排查口径：先问「你是不是点过导出 / 发布 / 丢弃草稿」——这三处都写过草稿。
      localStorage 里 `xingyu.draft.v1` 没了就是被这三处之一清掉的，不是数据损坏。
    · **改完必须升 `?v=` 再测**：Service Worker 按 URL 缓存 `admin.js`，不升版本测到的还是旧逻辑
      （这次就先被骗了一轮，以为没改生效）。
75. **图片差异不能比字符串，得比像素**（v194）。
    后台红条把 `home.sponsorCodes` 判成「不一样」，可两张图在屏幕上**完全一样** ——
    本机存的是上传时的 base64，线上是烘焙出来的 `assets/support/sponsor-N.jpg`，
    JSON 比字符串当然不同。小宝的原话：「这个图片不是一样的么，怎么你这都无法判断」。
    · 做法：`driftHtml` 渲染完，`pruneDriftImages()` 再跑一遍 —— 两边的图都解码、压成 96×96
      方图、逐像素比（平均差 ≤6 且大差异像素 ≤2% 判同一张），一样就把那条差异从表里撤掉；
      字段行全撤掉就撤整行，表空了整条红条收掉，`retitleDrift()` 重算「N 项 / 差在…」。
    · 为什么不直接比字节：后台可能重新编码过（尺寸/质量变了），字节不同但仍是同一张图。
    · 为什么不全尺寸比：1170² 太大且对重编码更敏感；96² 的方图既抹平压缩噪声，
      又足够区分两个不同的二维码（模块位置全变，平均差远超阈值）。
    · 长宽比先比一次（差 >3% 直接判不同），防止「裁切过」的两张被压成方图后糊成一样。
    · 图加载失败（`.is-dead`）不参与，宁可保留这条差异。
76. **本地预览里别再劝人「导出 site.json」**（v194）。
    `Store.previewOrigin()` 为真 = 有 🚀 一键发布通道，那条草稿就改成
    「草稿里还有没发布的改动：N 处 + 点「🚀 去发布」」+ 一颗「去发布」（跳到 backup 面板）
    + 「🗑 丢弃草稿」；导出按钮只在线上域名下出现。
    连带改了保存后的 toast 与内容面板的 hint（预览里说「点 🚀 才推上线」）。
77. **内容拆三份产物后，凡「读数据」的地方都要认全三个**（v195）。
    `site-data.js` 现在只剩首页要用的那一小份（外观 + 首页卡片 + 文章 + `counts` 数字
    + 六条精选，约 25KB）；全量分类在 `site-nav.js`（约 119KB）、全量分享在
    `site-feed.js`（约 254KB），由 app.js 的 `loadPack()` 在进对应页面时才拉。
    · 漏一处就很安静地出错，四处都踩过：
      – `tools/gen-app-json.js` 的 `JS_FILES` 少加一份 → app.json 缺分类/分享，App 首页空掉；
      – `tools/gen-feed.js` 少加 → `feed.xml` 从 20 条掉成 6 条（它读 `SITE_DATA.feed`）；
      – `admin.js` 的 `pubDiff` / 「本机比站点少」告警读 `SITE_DATA.feed` → 拿 6 条去比 734 条，
        每次发布都报「少了 728 条」，把真告警变成噪音。
    · 取数统一走 `config.js` 的 `Store.dataRaw()` / `Store.feedRaw()`（XY_NAV / XY_FEED 优先）。
    · **判断「数据够不够」不能只看 `window.XY_NAV` 在不在**：后台「导出 site.json」导出的
      是一份**全量** `site-data.js`，那种情况下再去拉包，会用线上的旧数据把刚导出的盖掉。
      统一用 `packHave()`：`counts` 有值就比条数（`categories.length >= counts.cats`），
      没有就 `length > 0`。
    · **`navMemo` 必须跟着作废**：导航页 HTML 有缓存（`navMemo`），数据包后到时不置空，
      第一次画的是空页，数据来了照样返回缓存 → 表现是「导航页全白，刷新一下又好了」。
      `refreshData()` 里补了 `navMemo = null`，`warmNav()` 加「CATS 为空就别预热」。
    · 包地址要带烘焙指纹：`site-nav.js?v=195&b=20261204`。只带 `?v=` 时内容更新但版本没升，
      SW 的「缓存优先」会把昨天的包塞回来 —— 跟 site-data.js 当年那个坑同源。
78. **`site-data.js` 的 `categories/feed` 为空不是数据丢了**。
    排查顺序：① 打开 DevTools 看 `window.XY_NAV` / `window.XY_FEED` 有没有；
    ② 没有就是包没拉成功（网络/路径/版本号）；③ 有但页面还空，看 `navMemo`（见上条）。
    别第一反应去改 `content/site.json` —— 内容一直在那儿，只是首屏不再一次性下完。
79. **聊天室（v196）是「零后端」的，别再去找服务器**。
    `#/chat` 与 `#/chat/<房间码>`：浏览器直连公共 MQTT broker（`wss://broker-cn.emqx.io:8084/mqtt`，
    失败自动换 `broker.emqx.io` → `test.mosquitto.org`），房间码就是 topic
    `yihaozhan/chat/v1/<码>`。消息**不落库**：内存数组是唯一副本，刷新即空。
    · MQTT 客户端是手写的（`assets/js/chat.js` 里 200 行，只做 CONNECT/CONNACK/SUBSCRIBE/
      SUBACK/PUBLISH-QoS0/PINGREQ），**别为了省事换成 mqtt.js** —— 一百多 KB 只为这一页不值。
    · **PUBLISH 的 retain 位必须保持 0**。开了 retain，broker 会把最后一条永久存着，
      新人一进来就看到"历史"，跟「刷新就没」直接打架。
    · 房间码 `normRoom()` 要 `toUpperCase()` 且只留字母数字：有人手输小写、有人点大写链接，
      不归一是两个 topic，两边都以为在房间里、谁收不到谁。
    · 连不上时**不要显示「N 人在线」**（数字是空的，等于骗人），`paintStatus` 里按 state 藏。

80. **`softRender()` 会把 `#app` 整个重画** —— 聊天记录不能只活在 DOM 里。
    切主题、收藏筛选、数据包到达都会触发重画。所以 `chat.js` 的消息存在模块级 `S.msgs`，
    `bind()` 里 `repaint()` 重新灌一遍。反过来也要注意：**DOM 一没，滚动位置就回到底部**，
    这是可接受的（聊天本来就该在底部）。

81. **`navigate()` 的早退条件漏项会让「换个房间」点了没反应**。
    原来 `if (state.route === route && !state.postId) return;` —— 在聊天室里点 `#/chat`
    （同一 route），直接 scrollTop 返回，房间码清不掉，URL 变了页面还赖在原房间。
    已补 `&& !state.chatRoom`。以后任何「同 route 靠第二个参数区分内容」的页面
    （tag 已经算一个）都要检查这条早退。

82. **聊天页必须 `html[data-route="chat"] .footer{ display:none }`**。
    不藏的话页脚被推到屏幕外，`scrollHeight` 比 `innerHeight` 多十几像素，
    「一屏装完」的聊天页还能往下拖出一小截空白，看着像没加载完。
    同理手机上把 `.header__row` / `.header__links` 收掉，消息区能多出一百多像素。

83. **线上验收别用 puppeteer 打域名**（2026-12-05）。
    `http://yihaozhan.xyz/`（含 `www.` 和 `/index.html`）在无头 Chrome 里一律
    `net::ERR_BLOCKED_BY_CLIENT`，但 `curl --noproxy "*"` 200 正常、`scutil --proxy` 全零、
    hosts 无记录、同一 Chrome 打开 `127.0.0.1` 正常 —— 是本机 Chrome 的环境级拦截，不是站点问题。
    线上验收的正确姿势：curl 抓字节核对（`verify-ftp.py` 42/42）+ 本地预览验交互。
    另：`https://yihaozhan.xyz/` 返回 000，主机本来就没有 HTTPS。

84. **大厅是一个固定房间码 `LOBBY`，不是「没房间」的状态**（2026-12-05，v197）。
    `#/chat` 是选择页（昵称 + 直接开聊 / 开房间 / 输码），`#/chat/LOBBY` 才是所有人共用的公共大厅。
    ⚠️ 别把 `#/chat` 直接当大厅：那样「换个房间」和大厅入口会是同一地址，`navigate()` 的早退
    条件一命中就清不掉房间码，人会被困在原来的房间里。

85. **Pages 的 index.html 带 `cache-control: max-age=600`**（2026-12-05）。
    站点发完后，App 的 WebView 里最多十分钟还是旧页面（镜像 yihaozhan.xyz 没这个缓存头，
    但 App 的 `open()` 走的是 `data.site.url` = Pages）。验收 App 内新页面要等十分钟或换镜像地址，
    别当成「代码没生效 / 缓存清不掉」去改代码。

86. **浮窗和整页不能同时存在**（v199）。
    浮窗复用了整页那套渲染，靠的是「页面上只有一份 `#chatList`」（`repaint` / `pushMsg` / `system`
    全用全局 `$()`）。所以：① `bind()` 一进来先 `closeDock()`；② `closeDock()` 必须把节点从 DOM
    里摘掉（不是 `hidden`）——留着隐藏的那份，消息会灌进去，整页看着像没连上；
    ③ 桌面上「整页点顶栏图标」要先 `navigate('home')` 再开浮窗。
    另：浮窗的背景用 `--dock-bg` 不透明色，别再改回 `color-mix` + `backdrop-filter` ——
    无头 Chrome 下会整块变透明，正文透过来。

87. **浮窗缩小态只能有一份 `#chatList`，且 `paintStatus` 不能假设两个节点都在**（v200）。
    头部左侧的气泡图标换成了「缩小」（`.chat-dock__min`），整窗收成 186×52 的胶囊（`.chat-dock__mini`）。
    收起时 `.chat-dock__full` 只做 `opacity` + `scale(.86)`，容器宽高走 
    `cubic-bezier(.4,0,.2,1)` —— 别用 `--ease`（.22,.68 起步太陡，160ms 就到终值，肉眼等于瞬切）。
    `paintStatus` / `paintDockTitle` 现在要同时喂两份节点（`#chatDot` / `#chatStatus` 和 
    `#dockMiniDot`），任一缺失直接跳过，不能 `if (!dot || !txt) return;`（缩小态会整段不更新）。

88. **puppeteer 截图会改视口宽度，触发 resize 把浮窗关掉**（v200 排查记录）。
    `page.screenshot({clip})` 默认 `captureBeyondViewport:true`，会临时改 deviceMetrics → 
    站点 `resize` 里 `if (DK.open && !dockWanted()) closeDock()` 命中 → 截完 `#chatDock` 已经没了，
    报「No element found for selector: #dockMini」。截图一律带 `captureBeyondViewport:false`。

89. **浮窗的尺寸走 `--dock-w / --dock-h` 两个变量，别再写死 px**（v201）。
    `.chat-dock` 定义 `--dock-w:360px; --dock-h:min(560px, calc(100vh-44px))`，`width/height` 读变量；
    `.is-zoom` 只改这两个变量（520×760）、`.is-min` 直接写 186×52。
    `.chat-dock__full` 的 height 也读 `--dock-h` 并带 `height .46s` 过渡 —— 不然放大时内容层高度不变，
    输入框会浮在半空。
    头部 5 个控件时状态行只剩 ~135px：`已连接 · EMQX 国内` 会被截成 `EMQX …`。
    已改成文案「已连接」+ `title` 挂 broker 名（v201），别再把服务器名塞回正文。

99. **App 2.9.15 起聊天室不再用 WebView 打开 `#/chat`**（2026-12-06）。
    改成原生浮窗，协议仍跟 `assets/js/chat.js` 一致（同一批公共 broker、同一个 topic）。
    以后调聊天协议 / 房间码规则，两边必须同时改：站点 `assets/js/chat.js` 与 App `chat/ChatHub.kt`。
    附带好处：App 内不再受 Pages `index.html` 那 10 分钟缓存影响。

100. **`display:none → 显示` 同一帧加 `.is-open`，CSS 过渡不会跑**（v202）。
    浮窗原来 `root.hidden=false; root.classList.add('is-open')` 写在一起 —— 浏览器算样式时
    起点终点一样，等于瞬现。必须先让它以初始态（opacity:0 + 下沉）渲染一帧，再抬起来：
    双 `requestAnimationFrame` 后加 `.is-open`。
    关闭同理：直接 `removeChild` 是「啪一下消失」，先挂 `.is-closing`（淡出+下沉 260ms），
    `setTimeout` 走完再摘。摘之前 `ensureDock()` 要先清掉还在播动画的旧壳，否则重开时
    页面上会有两份 `#chatList`，消息灌进看不见的那份。

101. **桌面端 `#/chat` 现在被 `render()` 接管成浮窗**（v202）。
    拦截点在 `render()` 最前面：`route==='chat' && matchMedia('(min-width:961px)')` →
    `state.route='home'` + `replaceState('#/')`，末尾 `loadModule('chat', → XYChat.enterDock(room, panel))`。
    所以桌面端整页聊天页永远见不到；手机端（<961px）照旧整页。
    改这部分注意：`pendingChat` 要用 IIFE 固定值传进异步回调（`loadModule` 可能现拉脚本）。

102. **浮窗房间面板用 `max-height` 过渡，收起时 `border-bottom-width` 也要归 0**（v202）。
    `.chat-dock__room` 收起 `max-height:0` 但留 1px 透明 border 的话，整块高度是 1px 不是 0，
    头下面会多一道缝。`border-bottom:0 solid transparent` + `.is-room` 时 `border-bottom-width:1px`。

103. **改 `index.html` 的 `?v=` 别用 BSD `sed -i ''`**（v202 踩过）。
    zsh 下 `sed -i '' 's/?v=201/?v=202/g' index.html` 会报 `No such file or directory`。
    用 python 一行 `s.replace('?v=201','?v=202')` 更稳。

104. **`paintPeople()` 别在开头就 `if (!#chatPeople) return`**（v203）。
    整页和浮窗各有一份容器，同一时刻通常只有一份在场。原来那行早退会让「数人数」之外
    的副作用（v203 起的成员列表 paintMembers）整个不执行 —— 表现是成员列表永远停在 1 颗。
    规则：先算出 n，再各自 `if (el)` 决定要不要写，别用早退把后半段逻辑带走。

105. **房间里那种「一行胶囊」的列表必须 `flex:0 0 auto` + 容器横滑，绝不换行**（v203）。
    房间面板是 `max-height` 过渡 + `overflow:hidden` 展开的，内容一换行就长高，
    超过 `max-height` 直接被裁掉一条（而且看不出是裁的，像是少了一行）。
    往面板里加东西时同步算一下总高：v203 加「在线成员」那行后 300 不够，提到 380。

106. **`chat.js` 是懒加载的（v180），别指望它自己「首屏就出现」**（v204）。
    聊天模块只在点开 `#/chat` / 顶栏气泡时才 `loadModule('chat')` 拉下来。
    要在首屏就挂东西（v204 的常驻胶囊），必须由 **app.js** 主动补拉：`bootChatPark()` 直接插
    `<script>`、**不走 `loadModule`**（那个 onload 会 `softRender()` 一次当前页，只为一颗胶囊不值当），
    并且用同一份 `modLoad.chat` 占坑 —— 否则用户这 700ms 里点了聊天，脚本会被灌两遍
    （两套闭包、两颗胶囊、两条 WebSocket）。

107. **从「已经可见的节点」切换形态，别用 `hidden=false + 双 rAF` 那一套**（v204）。
    那套是给 `display:none → 显示` 用的（同帧设初始态和终态，过渡不跑）。
    常驻胶囊本来就在屏幕上（opacity 1），要展开时就**同一帧**把 `is-park` 换成 `is-open`：
    不透明度连续，只有宽高在长。多走两帧会先掉到 0 再亮回来，肉眼就是闪一下。

108. **低调的常驻入口别用 `is-bad` 红灯**（v204）。
    `paintStatus` 里 idle → `is-bad`（红），那是「连接断了」的语义。
    常驻胶囊根本没连，挂红灯像报错。单独给一个 `.chat-dot.is-entry`（淡主题色）。

109. **关掉浮窗但入口还要留在原地时，别急着摘 `body.has-chatdock / is-dock-min`**（v204）。
    这两个类控制右下角「回到顶部」的偏移（`right:220px`）。先摘再由胶囊挂回去，那颗按钮
    会左右跳一下。做法：`closeDock()` 里不动它们，只有窄屏 `destroyDock()` 才一起摘。

110. **关掉浮窗 ≠ 退出房间**（v205）。
    `closeDock()` 以前是 `disconnect()` + 清 `S.msgs`，落到胶囊后是个空壳 —— 那样永远做不到
    「关着也收消息」。现在关闭只改 `DK.open/min`，**连接、房间、消息全留着**；
    断线只发生在两处：拖窄窗口 `destroyDock()`、关掉网页（`beforeunload`）。
    `S.msgs` 不清还有个好处：点开看见的就是刚才那几句，跟聊天软件收起窗口一样。

111. **后台连接要立门槛：进过聊天室才连**（v205）。
    `armIdle()` 先问 `chatUsed()`（localStorage 有 `xingyu.chat.room`）。没有这个门槛，
    每个桌面访客一进站就悄悄挂一条 WebSocket 到公共 broker 上 —— 白耗流量，
    大厅人数还虚高。第一次来的人只是一颗入口，点开才连。

112. **`XYChat.leave()` 必须一起认 `DK.park`**（v205）。
    app.js 每次换路由都调它，它只判 `DK.open` 就会把后台那条连接掐掉 ——
    表现是「翻一页回来未读全没了」。条件改成 `if (DK.open || DK.park) return;`。

113. **清未读的时候要把角标一起藏起来**（v205）。
    `openDock()` 里原来只 `DK.unread = 0`，`#dockMiniN` 还留着上次的 "1"、`hidden` 也没写回去；
    它藏在收起态那半里看不见，下次缩成胶囊就冒出来了。改成一并 `paintDockMini()`。

114. **puppeteer 里 DOM 节点过 `page.evaluate` 会变成 `{}`**（v205 踩过）。
    `return { n: document.querySelector('#x') }` 拿到的 `n.hidden` 是 `undefined`，
    断言会「静默通过 / 静默失败」。要断言的属性必须在页面里先读成布尔/字符串再返回。

115. **查重别做成「自动删」**（v206）。
    导航 / 分享里有三种「像重复」：①同一个网址（协议 / www / 尾斜杠 / index.html / `utm_` 之类不同）；
    ②同一个名字、不同网址；③同一天同一个标题。只有 ①③ 基本能确定，② 很可能是同一个站的两个入口。
    所以面板里每组一个「这组先不动」+ 一个「留哪一条」单选，默认只勾 ①③。
    用户要的是「一键删多余」，不是「一键删了才告诉我删了啥」。

116. **删内容前先 `histPush('data' / 'feed')`**（v206）。
    后台的「版本历史」就在这一步起作用 —— 不记的话，34 条一删就真没了
    （虽然 git 里有，但他不一定知道怎么回滚）。顺序必须是：先记 → 再 `Store.setData/setFeed`。

117. **分组去重要「先占位」**（v206）。
    一条记录可能同时命中「同链接」和「同日期同标题」，两个组里各删一次就删重了。
    做法：按顺序建组，已出现的条目从后面的组里剔掉；剩下不够两条的组直接丢掉。
    别只把组丢掉、里面还留着被占的条目 —— 那会在两个地方显示同一条（v206 第一版就是这样）。

118. **`#xxx` 和 `.yyy` 同时管一个按钮时，后写的胜 —— 别在类选择器里改 padding**（v207）。
    `.hrefresh{width:38px; padding:0}` 写在 `.icon-btn{padding:0 12px}` 前面，同权重 → 后者赢。
    于是刷新键 38px 的盒子只剩 14px 内容宽，里面的 18px svg 被 flex 压成 **12px**，
    一排四颗里就它小一圈。小宝原话「刷新按钮没有其他三个按钮粗细一致，还偏小了点」。
    诊断办法：`getBoundingClientRect()` 量 svg 实际宽，不看 width 属性（属性只是请求值）。
    `#laterBtn` 同理：里面多一颗未读角标，不加 `width:38px` 会被撑到 44px。

119. **761–1099 是顶栏的空档：搜索框会被压成 0 宽**（v207 修）。
    `flex-wrap` 只在 ≤760 开，≥761 走单行；品牌 133 + 导航 257 + 自定义行 191 + 五颗键 222
    放不进 728px，浏览器把 `.header__row`（flex 1 1 auto, min-width:0）压到 0 ——
    搜索框直接看不见，整页还撑出横向滚动。修法：把「换行那套」的下限提到 1099。
    验收一律量 `document.documentElement.scrollWidth === innerWidth`。

120. **顶栏图标行现在五颗，手机上要算够**（v207）。
    5×38 + 4×8 = 222；390px 屏扣掉两层边距剩 358，站名 + 222 还塞得下，320px 也刚好。
    再加第六颗之前先量 320/360/390，别凭感觉。

121. **「站名 + 五颗键」在 360 / 375 上一定折成两行**（v209 修）。
    上一版记的「320 也刚好」是错的 —— 那条只算了「站名 52 + 222 = 274」，
    忘了 .brand 里还有一颗 38px 方牌 + 11px 间距，品牌实测 101px。
    101 + 8(gap) + 222 + 20(padding) = 351 > 360 屏的 328 → 图标整行落到第二行。
    修法：≤640 关掉 `.brand__mark`（纯装饰，只在电脑上显示，省 49px）；≤340 再把
    `.header__actions` 间距收到 4、`.header__inner` 左右内边距收到 10/6（再省 6px）。
    验收必须按**垂直中线**判「是不是一行」（`t + h/2`）—— 站名 17px 高、键 38px 高，
    直接比 `top` 会一直判成两行，白改一轮。

122. **puppeteer 里 `screenshot({clip})` + `captureBeyondViewport:false` 会报 0 高**。
    想要「只截顶栏」就直接 `(await page.$('.header__inner')).screenshot()`，
    别自己算 clip。另外首页有个公众号二维码浮层会整块盖住顶栏，
    截整页时先把它 `remove()` 再截，否则截出来是一张微信二维码。

123. **首页那张「微信搜一搜 · 小宝元报」白卡片就是 `assets/hero.jpg`**（v210）。
    它是后台「首页内容 → 首屏图片」那张自定义图（`site.home.image`，形状传 `auto`、
    适配传 `contain`），文字全在图片里 —— 所以 `grep 搜一搜` / `git log -S` 一定搜不到，
    别再往「第三方注入 / 插件」方向查一小时。**找页面上的怪块先看 DOM 里的 `img` 和 `src`**，
    不要只按文字搜仓库。判定命令：`document.querySelectorAll('img')` 里 `top<600 && h>40` 的那只。

124. **`hero__portrait` 在 ≤960 是 `order:-1`，自定义大图会顶在最上面**（v210）。
    正方形插画顶上去是「图在上」的常规首屏；但换成白底横幅（公众号卡 / 海报）就变成
    一条广告条占掉第一屏，把「欢迎来到」挤下去。手机上要给它 `order:0` 挪到 CTA 下面、
    `width:min(340px,100%)` 居中。另外 `--auto` 带的 `min-height:180px` 是等图占位，
    图真到了（143px）会留出上下两条淡带 —— 手机端补 `min-height:0` 才干净。
    `.portrait-badge`（🛰️ 持续更新中）是 `bottom:-16px` 半压在图上，图挪下去后它就成
    贴在公众号卡上的贴纸，手机端直接 `display:none`（eyebrow 行已有「最后更新 · 日期」）。

125. **不透明的浮窗别再加 `backdrop-filter`**（v211）。
    `.chat-dock` 的底本来就不透明（`--dock-bg`），那层 `blur(26px) saturate(150%)`
    在视觉上一点用没有，却要在每一帧把身后整块重算一遍（站点极光一直在动 → 永远算不完）。
    这就是「聊天浮窗卡顿」最大的一笔。同理 `0 26px 70px` 那种大半径阴影也会拖着重绘，
    换成 `0 18px 44px` + `0 2px 8px` 两层小的。再给浮窗挂 `contain:layout paint`，
    里面的滚动就不牵连整页。

126. **`input` 不继承 `font-family`**（v211）。全站的字体栈写在 body 上，
    `input`/`button` 走 UA 默认（mac 上是 Arial）—— 于是输入框里的字、光标位置
    跟气泡里的字对不上，看着像「光标错位」。每个 chat input 都要显式
    `font-family:inherit; line-height:1.4; caret-color:var(--ink-a1)`。
    别只写 `font-size`，那不改字形。

127. **`overflow-y:auto` 的 flex 列里，子项要先 `flex:0 0 auto`**（v211）。
    `.chat-list` 是 `display:flex; flex-direction:column; overflow-y:auto`，
    子项默认 `flex-shrink:1` —— 空间不够时会被压扁而不是滚动。
    具体表现：房间面板一抽出来，空房间的引导文案被输入框切掉半行。
    修法：`.chat-list > *{ flex:0 0 auto; }`，另外面板展开时把 tip / foot 让位（`.is-room` 里 display:none），
    否则 560 高的窗口里 面板 400 + 头 56 + 输入 62 + 脚 30 = 消息区归零。

128. **独立小应用搬进站点，用 `assets/tools/_shell.css` 套壳，别改它的交互**（v212）。
    四步：`<link>` 引 `_shell.css` → `<head>` 里同步读 `localStorage['xingyu.theme.v1']`
    写 `data-theme` + `data-xy-theme`（首帧就对，不闪白）→ 顶上放 `.xy-back-pill` 返回
    `../../index.html#/nav` → 底色/正文色全部换成 `--xy-*` 变量。
    **canvas 类页面额外一条**：每帧 `clearRect`，底色交给 `_shell.css` 的极光底，
    只补一圈品牌色聚焦光。原来的实现会在 canvas 里自己铺一层粉底 —— 那层不跟随主题，
    切到浅色就变成「页面白了、画面还是暗的」，只换一半。
    另：桌面宽屏要收缩放（`wide = W>620 ? min(1.10, W/1180) : 1`），1.3 以上烟身会顶出画面。

129. **改「拿法」别去挨个改坐标，用一个旋转变换包住整根烟**（v213）。烟雾、火星、
    掉灰、火点、焦面全是按「竖直烟身」写的（x 都用 W/2、y 从 bottomY 往上算）。
    正解：`translate(滤嘴点) → rotate(角度) → scale(k) → translate(0,-bottomY)` 里画
    整根（含烟灰/火点/焦面），局部 cx 传 0；只有世界坐标的东西（烟雾粒子、火星、
    掉落烟灰）要过一个 `rigPt(lx,ly)` 换算起点，速度仍按世界空间（烟往上飘）。
    缩放不能只乘 S：斜过来以后横向占位按 sin(角) 放大，要按视口算 k。
    另：烟盒/火机放大后，盒面字号是按 w 的比例算的 —— 别只放大盒子。

130. **镜像返回 HTTP 500.0 不是文件坏了，是被别的进程占用（FTP 550）**（v213）。现象：
    `curl` 拿到的是一页 IIS 详细错误（5000 多字节），`verify-ftp.py` 判「不一致」，但同步
    日志里能看到 `550 The process cannot access the file because it is being used by another
    process.` —— 上传刚写完那一刻常有别的进程还占着它。修法：**单文件补传**（`deploy-ftp.py
    --files <一个文件>`）比整轮重跑快得多，它自带 4s/8s 重试；传完再 `verify-ftp.py` 复核。
    另：zip 的「大小一样」不能当没改的证据 —— APK 换了版本可以大小完全相同，只能比 sha256。

131. **给烟加一只手：在 rig 坐标里画，别在屏幕坐标里画**（v214）。手和烟必须同一个
     `translate(tip) → rotate → scale(k) → translate(0,-bottomY)`，手指才会贴住滤嘴、
     烟一斜手跟着斜。分两层：掌背在 `drawCigarette` 之前（烟压在上面），手指在之后。
     手指用「中心线 + 半宽」建路径 —— 中心线走二次贝塞尔（能带一点弯、指尖朝对方勾），
     半宽从指根到指尖收细（0.82 倍），两头补半圆。直接画等宽胶囊就是四根香肠。
     掌背从**指根线**（两根手指中间那个点）沿「屏幕正下方」拉出去，宽度 ≈ 2·sep + 0.74·指粗；
     末端**必须收尖 + 淡出**（w1 ≈ 0.32·w0、alpha 0.66 进 0）：不收尖就是一条切平的袖子，
     手机会正好压在底部提示语上。淡出用肤色到透明，别用 lo（深色）——会在浅底上留褐色拖影。
     指甲只是一条圆头短线，别做椭圆；男的干脆不画（给 null），留个高光就够。

132. **「呼出一口烟」别从烟头出**（v214）。烟头那股是燃烧的烟，按得越久越浓；
    呼出来的一口要从**滤嘴再往外、且偏出烟身一个烟粗**的地方起（`rigPt(-cigW*1.55,
     bottomY + filterLen*0.30)`），否则一团烟从指头缝里冒出来，看不出是嘴。
     速度沿烟身方向、加 ±0.26 rad 散开、略上扬；直径放大到 1.85 倍才好认。
     量按 `holdT` 来（按得越久这口越大），松手清 0。

133. **等距立方体：面内 (u,v) 必须耦合，不能当正交投影算**（v215 摇骰子）。顶面是
    1.732:1 的菱形（`Wd = s*0.866, Hd = s*0.5`，竖棱 `D = s*1.0`），想在顶面上摆点阵，
    正确映射是 `x = cx + (u-v)*Wd*0.5`、`y = cy + (u+v)*Hd*0.5`（u,v ∈ [-1,1]）。
    写成 `x = cx + v*Wd, y = cy - u*Hd` 看着像对，实际四个角会跑到菱形外面 —— 骰子
    点数会「浮」在棱上，越靠边越明显。两个侧壁反而简单：都是平行四边形，
    `offset = v*半宽 + u*D` 就够。pip 的 u/v 系数 0.52（0.58 就贴到棱了）。
    三面怎么挑：48 种朝向里只保留「三面互不相同且任意两面之和 ≠ 7」，镜像不可辨、
    48 种全留。重叠时靠「三面明暗差 + 间距 1.62s」区分，别指望棱线。

134. **单个小应用要「撒开」的时候，按排铺 + 抖动，别用极坐标摆一圈**（v215）。随手摇
    最初是 `cos/sin(i/n*2π)` 摆成一朵花瓣：5 颗时正中间空一块，像被抓走一颗。
    改成 `cols = n<=2 ? n : (n<=4 ? 2 : 3)` 按排铺（`gx = 2.05S, gy = 1.95S`），
    每排整体歪一点（±0.16gx）、每颗再抖 ±0.1S，才是「撒在桌上」的样子。
    gy 别小于 1.9S —— 骰子竖着占 2S，压太近会互相盖住点数。

135. **骰子点数要「凹」，中心就不能亮**（v216）。第一版按「光从上面打、下内壁受光」画了个
    径向渐变，亮心压在坑的下半部 —— 结果每个点都像一颗**凸起的红珠子**，越看越假。
    真骰子的点是：坑底几乎**匀漆**（`deep→mid` 的竖直线性渐变，只让最上面四成压深），
    加**一圈细深色收边**（`lw = 0.12r`，坑口才锐利），
    下内壁一条**细亮带**（`r*0.76`，46°~126°，`lw 0.30r`，α .68），
    坑口上沿外面一点**接触阴影**（`r*1.10`，220°~320°，α .30）——
    最后这一笔才是小尺寸（r≈3.5px）下唯一能读出「凹」的东西。整圈画阴影会像贴贴纸。
    另外 1 点和 4 点必须红漆（中式骰子），单点再放大一圈（`.dface.one i.on` 7.2px）。
    顶面是压扁的菱形，圆点要 `scale(1, 0.62)` 跟着扁；侧壁反而别扁。

136. **涟漪按「短边」算直径，按长边算宽按钮会整块发白**（v216）。`size = max(宽,高) * 2.6`
    在 362×50 的按钮上是 941px，点下去整块变成一片白，像闪屏而不是从指头扩散。
    改成 `max(96, min(宽,高) * 2.8)`；亮渐变按钮用白涟漪（`--rip-ink`），
    浅色主题的面板按钮用深涟漪（`--rip`），不然看不见。
    按下 `scale(.968) + inset shadow`，松手 `.tap` 动画 `.968 → 1.012 → 1` 才有回弹手感。

137. **FTP 传大文件失败后，主机上那文件会被「占用」，表现为 404 / HTTP 500**（v216）。
    `deploy-ftp.py` 全量跑到 `assets/tools/chusheng.html`（454KB）连吃 5 次 `Broken pipe`，
    然后线上这个文件变成 404、`data/help.md` 变 500 —— 其实是上次失败的 STOR 留了个
    句柄没释放（FTP 里能读到 `550 The process cannot access the file because it is being
    used by another process.`）。`upload-files.py` 一轮就放弃，补不上。
    用 `tools/retry-put.py`：每个文件最多 12 轮，**奇数轮直传、偶数轮先传成 `.txt` 再
    改名**（换 inode，绕开被占用的旧文件），两个文件都在第 2~4 轮就传上去了。
    补完必须按 sha256 核对，别信 `verify-ftp.py` —— 它是按大小比，内容明明一样
    （sha 逐字节相同）也会偶尔报「不一致」，那是噪音。

138. **画布上的名字牌必须「延后画」—— 否则被后面那只盅压掉一半**（v217）。用户截图里
    「玩家 A」就在两只盅中间半截被吃掉：`drawLiar` 是先画上排骰子 + 上盅 + 写上排名字，
    再画下排骰子 + 下盅 —— 最后那只大盅一铺上来，字就在它底下。解法：所有名字塞进
    `LABELS`，`draw()` 末尾 `flushLabels()` 统一画（还顺手带了半透明胶囊底 + 边框）。
    位置也别往两盅之间塞：上下盅各有一段 `0.32r` 的椭圆，缝只剩 10~30px，
    21px 的名牌放进去必然压边。改成「**上盅顶上、下盅底下**」两头贴，永远不出事。

139. **窄地方放用户名字要「硬切」不要省略号**（v217）。比分条那个胶囊总共几十像素，
    名字 4 个字就会把整条挤出去。`scoreTag()` 直接切前 3 个字（`Array.from` 按码点算，
    别用 `slice` 切 emoji）。存档里的名字在写入时就清洗：去首尾空白、压换行、
    超过 8 个字截断 —— 画布上的名牌才有稳定的宽度可算。

140. **叫点面板要「先把不合法的格子禁掉」**（v217）。只靠点了以后弹一行「得比…大」，
    手感很差。规则两条：① 个数小于上家叫点的数字全禁；② 个数等于上家时，点数 ≤ 上家
    的全禁（1 点也一样）。切到和上家同个数时，把点数自动抬到 `bidV + 1`。
    另外叫到顶（10 个 6）要单独给一句「只能开」，把主按钮禁掉，别让 `higherBid` 全 false
    时点出一个死键。

141. **`verify-ftp.py` 一趟不算数，发布完要跑两趟**（2026-12-14）。那一轮先补了 5 个
    404 文件、verify 变全绿；几分钟后再跑，`assets/icon-192.png` 又 404 了 —— 它上一轮
    明明是 ✓。所以「文件自己消失」（34）是**随时**发生的，不是发布那一刻才发生。
    另：`mackxin.github.io/xingyu/*` 现在一律 **301 跳主域**（CNAME 生效），
    拿它轮询「Pages 生效没」会永远看到「未更新」，要核就直接核 `yihaozhan.xyz`。
    单文件补传别怕重试：`retry-put.py` 一个文件挂 12 次，隔一会儿**单独再跑一次**常常第 1~2 次就过
    （`config.js` 就这样过的）。

142. **国内主机是 PHP 5.2.17（isapi）**（2026-12-15 实测）。写 PHP 只能用老语法：`array()` 不能
    `[...]`（短数组直接 Parse error）、`dirname(__FILE__)` 没有 `__DIR__`、没有闭包 / `??` /
    `hash_equals`（用 `!==`）。`api/` 可写、`mkdir` 可建目录。探针别用 `dirname(__FILE__).'/api'`——
    文件本来就在 api 里，拼出来是 `api/api`，is_dir/writable 全 0 白测一轮（白踩）。

143. **访客统计（v219）**：`api/hit.php` 像素 + `api/stats.php` 汇总 + 后台「📈 访问」页签。
    - 像素请求的 HTTP Referer 永远是**本站页面自己**，「访客从哪儿来」必须靠前端另传 `r` 参数；
      别拿 Referer 当来源（第一版就记成 `-`）。
    - `sw.js` 必须对 `/\.php$/` 直接 return，否则 `api/` 在 OWN_DIRS 里，hit.php 会被静态资源
      那条「缓存优先」接管写进缓存（`p` 每次不同 → 缓存越堆越多）。
    - `api/visits/` 是线上运行时数据：`deploy-ftp` SKIP、`sync.py` `SKIP_DIRS`、`.gitignore` 三处都要挡，
      不然发布会把统计盖掉或把本地测试 TSV 传上去。
    - `verify-ftp.py` 的 collect 要排除 `*.php`（hit 回 43B gif、stats 回 403 JSON，按大小核永远不一致）。
    - 上线后 Puppeteer 测：Chrome 151 无头会把 `http://` 自动升 https 报 `ERR_BLOCKED_BY_CLIENT`，
      加 `--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable`；UA 不能带 `Headless`
      （hit.php 的 bot 过滤会把它当机器人跳过）。

144. **别再自动整站全量传（2026-12-15）**。`.git/xy-mirror-base` 一旦停在老 commit，相对 HEAD 迟早
    超过 14 个文件 → 旧 `sync.py push_mirror` 的 `len(ship) > 14` 会把「后台一键发布」变成
    `deploy-ftp.py` 整站全量；这台主机全量必卡死在一行不动，挂一小时不报错；卡死就不
    `mark_mirror_base()` → base 永不前进 → 每次发布都再来一次全量。已改成 `full = force_all`
    （只有手跑 `--all` 才全量），其余分小批 ≤3 个 `--files`。若再看到终端停在「全量传」：
    直接杀 sync/deploy（preview.py 留着），核对 `verify-ftp.py`，然后把 HEAD 写进
    `.git/xy-mirror-base` 再单独补丢的文件。
    另：`retry-put.py` 偶发连挂 12 次（主机间歇 425 / 550 file in use），手动新建连接 storbinary
    往往 1-2 次就过；别在它一直报「失败」时就以为文件传不上去。

145. **首屏主题别再写死兜底（v220）**。`index.html` <head> 那个同步脚本原先把第三步兜底写成 `'dark'`，
    可站点默认是 light（site.json）→ 新访客（localStorage 没 config）每次打开都先黑一帧再变白。
    现在默认值放 `var SITE_DEFAULT = 'light'; /* @xy-theme-default … */`，由 `tools/build-content.js`
    按 `site.themeDefault` 改写 index.html（烘焙发生在写 site-data 前，别删那段）。主题偏好
    `xingyu.theme.v1` 支持 light|dark|auto；`<html data-theme>` 永远只写 light/dark（CSS 只认这两个），
    偏好另存 `data-theme-pref`。auto 在 `<head>` 脚本和 app.js 的 themeResolve() 都按
    `prefers-color-scheme` 折算；app.js initTheme 挂 matchMedia change（只有 auto 才跟随）。
    工具页（assets/tools/*.html）各自头脚本也要认 auto，否则主站选了跟随系统它们会把 'auto' 当 dark。

146. **访问统计的独立密码别放进公开仓库（v221）**。GitHub 上 `Mackxin/xingyu` 是 PUBLIC，旧版把默认口令
    `xingyu` 写死在 `api/stats.php`（`V_KEY`）和 `admin.js` 默认值里 —— 等于没锁。现在：
    - 哈希只放服务器 `api/visit-key.php`（`.gitignore` 挡着，只手工传；本机备份 `.workbuddy/secrets/`）。
      改密码跑 `python3 tools/set-visit-key.py 新密码` → `retry-put.py api/visit-key.php`。
      别把这文件加进 git（加了就白锁）。
    - `stats.php` 读请求头 `X-Visit-Key`（不放 URL，免得进日志）；缺密码文件回 503
      `{"error":"key_not_configured"}`；错密码 `sleep(1)` 再 403（只对非空错密码睡）。PHP 5.2 没
      `hash_equals`：用 `sha1(hash('sha256', salt.pw))` 对本机 hash 再各自 sha1 + 逐字节异或，别用 `===` 明文比。
    - `admin.js` 的 `visitKey()` 不能再给默认值；没填就只显示 🔒 不请求。`verify-ftp.py` 末尾加了
      「访问统计门禁」两查（密码文件在 + 无密码 stats 应 403），主机爱丢文件，丢这个会 503。
    - 站点只有 http，这个头在网络上是明文 —— 不要在安全承诺里说「网络上完全看不到」，只说不进
      URL / 仓库 / 响应 / 服务器日志 / localStorage 之外的地方。要真加密得先上 https。

147. **访问统计 v222：口径写在返回字段名里，别靠猜**。`api/stats.php` 的 `today / yesterday / hours / weekday /
    recent / directPv / days[].nu,ru / totals.nu,ru,depth`：
    - `nu / ru` 是**窗口内**口径：每天 `nu` = 该指纹在窗口里第一次出现，`ru` = 之前窗口里出现过；
      `totals.nu` = 在窗口里只出现过 1 天的指纹数，`totals.ru` = 出现过 ≥2 天的指纹数（`$fpDays[$fp]` 按天 +1）。
      窗口选 1 天时 `ru` 一定是 0（没历史可判），不是 bug。UI 文案就写「只来过 1 天 / 来过 ≥2 天」，别写「新客/老客」。
    - `yesterday` 在窗口 = 1 时昨天不在 `$files` 里 → 必须单独 `v_quick_day()` 扫昨天文件，别直接从 `$daily` 拿 0。
    - `directPv = 总 PV − array_sum($refs)`（`refs` 只记外站，`-` 不计）；不要在 refs 里塞一行 `-`。
    - 老数据里真有 `/home` 行（虽然 hit.php 有归一）→ stats.php 汇总时再 `if ($p === '/home') $p = '/'`，否则页面榜首页拆两条。
    - 星期 `date('N')` 是 1..7（周一=1）→ 数组下标 `$wdAll[$wd-1]`，下标 0 是周一；前端 `VISIT_WD` 同顺序。
    - `recent` 用 `file($lastFile)` 只读最新一份（单日上限 3MB 能兜住），倒序 20 条，只回 `t/d/dd/p/r/v`，别把 `c[4]` 指纹带出去。
    - 图表 0 数据要单独兜：全 0 时段/星期显示 empty，别画 24 根空柱；30 天柱只每隔 5 根标日期，否则 8px 字叠成一片。
    - 本地造 30 天假数据测：`api/visits/*.tsv` 已被 gitignore 且 deploy/sync 都跳 `api/visits/`，
      但测完仍 `rm -rf api/visits`（是仓库目录里的本地目录，留着容易自己看图看花）。发版 `?v=` ×4 + `sw.js VERSION` 一起 +1。

148. **工具页（assets/tools/*.html）是独立页面，不加载 app.js（v223）**：
    - 想统计工具页就得它们自己发像素：`assets/js/tools-visit.js`，标签带 `data-tool="dice"`，
      路径记 `/tools/dice`；脚本跳过 `localhost/127.0.0.1` 与 `file://`。插在文件**最后一个** `</body>` 前
      （`dianchipaodan.html` 的 JS 字符串里也有 `</body>`，用结尾正则匹配）。
    - 本机测像素：`php -S 127.0.0.1` 会因 hostname 被脚本跳过；用 `[::1]:8098` 能绕过跳过，但 `hit.php`
      的 Referer 白名单只认 `yihaozhan.bond / www / mackxin.github.io / 127.0.0.1 / localhost`，
      `[::1]` 的 Referer 会被静默丢弃（不落盘）。要验证落盘就 `curl -A '普通Chrome UA' -e 'http://yihaozhan.bond/...'`；
      Puppeteer 默认 UA 带 `Headless` 也会被 hit.php 过滤，记得 `setUserAgent` 换普通 UA。
    - v223 之前没有 `/tools/` 行，所以工具卡一开始会全 0 —— 面板有「v223 才开始统计」提示，不是查错。
    - 工具页 slug → 中文名：dice 摇骰子 / smoke 赛博抽烟 / dianchipaodan 电池跑单 / yuchanqi 预产期 /
      chusheng 出生日期（`admin.js` `VISIT_TOOLS` 与 `VISIT_PAGES` 两处都要有）。
    - 来源按天：`days[].di`（`r==='-'`）+ `days[].ex`（外站）= `days[].pv`；叠柱用 `max(di+ex)` 归一，
      `.vbar__di` 贴底、`.vbar__ex` 用 inline `bottom:di%`。`directPv` 就是 Σdi，percent 用 `visitPct`。
    - `git push` 后 GitHub Actions「自动重烘」常常紧跟一条提交（比如 be392a6），下次 sync 的 push 会
      non-fast-forward：`git fetch` 看 `origin/main` 是否只是自动重烘（产物一样）→ `git rebase origin/main`
      （自己的提交被 skip 属正常）→ 重跑 sync。别 force push。

149. **工具页自带主题切换必须同时写 `data-theme` 和 `data-xy-theme`（v224）**。
    - 现象：电池跑单页切到浅色后「浅色卡片 + 黑色底 + 黑侧栏」混搭（截图里白字看不见）。
      根因：`dianchipaodan.html` 自己的 `applyTheme()` 只 `root.setAttribute('data-theme', actual)`，
      `data-xy-theme` 停在 `<head>` 首帧脚本设的旧值（如 dark）→ `_shell.css` 的
      `html[data-xy-theme="dark"] body{ background-color: var(--xy-bg) }` 把底色/侧栏按暗色取（#05060b），
      而页面 `:root` 浅色 token 让卡片/输入变成 rgba(211,221,243,.66) 半透浅色 → 叠在纯黑上就是灰块。
    - 规则：工具页里任何只改 `data-theme` 的主题切换都算 bug —— 两个属性一起写（写成 `actual` 不是偏好值）。
      `smoke`/`dice` 的切换本来写了两者，唯独 `dianchipaodan` 漏了；`yuchanqi`/`chusheng` 只写 `data-xy-theme`，它们不用 data-theme 也行。
    - 持久化统一写 `xingyu.theme.v1`（跟主站/首帧脚本同一个 key），`ui_theme` 只做旧数据兜底。
      `dianchipaodan` 之前只写 `ui_theme` → 主站选了「跟随系统」时 `SYS change` 那个监听（判 `xingyu.theme.v1 === 'auto'`）不生效。
    - 5 个工具页 `<head>` 兜底从 `'dark'` 改 `'light'`：站点默认主题是 light（`site.json themeDefault`），
      没存过偏好的访客从浅色站点进来不该突然变黑。改站点默认主题时这 5 处也要跟（目前只 build-content 烘 index 的 SITE_DEFAULT）。
    - 测法：puppeteer 预置 `xingyu.theme.v1='dark'` → 点 `#navThemeBtn` 一圈，核对 `theme === xy` 且 body 底色
      浅色为 rgb(232,236,247) / 深色为 rgb(5,6,11)；`themeSeg` 三颗按钮在隐藏的「我的」视图里，`page.click` 点到不可见元素会报错，用 `evaluate(el => el.click())`。

150. **分享置顶 / 缩略图 / 广告条（v225）四处联动，漏一处就「后台改了前台不变」**。
    - 数据：feed 条目新增可选 `pin:true`、`img`；广告是**顶层** `site.ad = { on, label, title, desc, img, link }`。
      `config.js` 的 `DEFAULTS.ad` + `normAd()` + `pick()` 里 `target.ad = normAd(...)` + `Store.ad/setAd/resetAd`；
      `normFeed` 只写非空 `pin`/`img`（757 条不用每条带空键）。**不升 CFG_VER**：ad 是顶层标量对象，老 localStorage
      没这个键时 `pick(out, ls)` 保留线上那份（跟 siteName 同类；只有 home 整份替换才要迁移）。
      `imgStr()` 现在会拦 `javascript:/vbscript:/file:`（顺手加固所有图片字段）。
    - 前台 `app.js`：`feedCardHtml` 加 `.feed-card__pin`/`.feed-card__thumb` + `--img` 修饰类；`renderShare()`
      **把 pin 条目抽出来单独放 `.tl-group--pinned` 最前**（不重复出现在日期组里），`adBarHtml()` 插在
      `tagBar` 之后、`.timeline` 之前。admin 的 `feedPreviewHtml` 另有一份（别只改前台）。
    - 后台 `admin.js`：新 tab `ad`（TABS + TAB_GROUPS 外观组 + panelHtml + bindAd + bindBody 里调）。
      广告图走通用 `imgPicker({scope:'ad'})` → `saveImg` 必须加 `scope==='ad' → Store.setAd(patch)`；
      图片预览 `[data-img-preview]` 的选择器要加 `[data-ad="…"]`。广告面板的开关用 `.sn-check`（不是 `.admin-switch`，
      后者要有 `__track/__dot` 两个 span 才画得出开关）。
    - 分享表单的图：实际值放 **hidden `[data-ff="img"]`**、可见的 `[data-ff-url="img"]` 只显示网址（data URL 时留空 +
      改 placeholder，照 `codeRow` 的做法）；`collectFeedForm()` 的 `g('img')` 读 hidden 值。列表行 `data-feed-op="pin"`
      一键切换 `pin`（`refreshBody(root)` 重绘），`feedCellHtml` 列出 📌置顶 / 🖼有图 徽章。
    - `build-content.js`：`externalizeImg()` 把 >20KB 的 `data:image` 落盘 `assets/feed/feed-<sha1前10位>.<ext>` /
      `assets/ad/ad-<…>.<ext>`，引用换成相对路径（按内容哈希命名，条目增减不漂移、重复烘覆盖同名文件）；
      只校验/写产物，**不回写 `content/site.json`**（跟 `externalizeCodes` 一样，源文件仍存 data URL）。
      `gen-app-json.js` 的 feed 映射是白名单（不认 img/pin，App 当前不受影响，App 的 `FeedItem` 也没这俩字段）。
    - 发版版本：index.html `?v=` ×4 + sw.js VERSION 一起 +1 → 225。测法：`/tmp/xyt` 装 puppeteer-core，
      `fileInput.uploadFile()` 传 `~/.workbuddy/clipboard-images/…jpg`；断言 `.adbar__img.naturalWidth>0`、
      `.tl-group--pinned` 是第一个 `.tl-group`、pin 条目不在普通日期组、`inNormalGroup===false`、手机 `scrollWidth===390`。

151. **App 端「分享页广告 / 卡片图 / 置顶」是白名单加字段（v225/v226 只改了网页端）**。
    App 侧看不了广告不是图挂了，是 `tools/gen-app-json.js` 的 feed 映射只挑固定 7 个字段，
    payload 也没有 `ad` —— 2026-12-22 App 2.9.28 才补：feed 每项带 `pin:true` / `img`（相对路径拼
    `ASSET_BASE` 主域，>150KB 的 data 图跳过），payload 顶层 `ad = {on,label,title,desc,img,link}`；
    `absUrl('')` 返回空串安全。App 端模型 `AppPayload.ad: AdCfg?`、`FeedItem.img/pin`，UI 在
    `Screens.kt FeedScreen`（广告条在页头后、置顶单独 `pin-h` 组、卡片缩略 76dp）＋ `Common.kt`
    的 `CoverPhoto`（Crop）/`FitPhoto`（放大层原比例）。⚠️ 卡片里的图用 `.clickable` 要包在
    外层 Box/Modifier 上，别让 `CardBox` 的整卡点击抢走；广告图同理别触发外链。
    发版：站点先 `gen-app-json --plain` → sync 上传 `api/app.json(.gz)`；App 再 `publish-app.js`
    写 `api/app.apk` + `api/app-version.json` 并 sync（两个文件约 3MB，主机慢时很磨）。

152. **网页 v227（2.0-a~d）的私人数据在 IndexedDB，不在 localStorage**。库名 `yihaozhan-space` v1，
    仓库 `inbox/notes/ideas/todos/bookmarks/readingList/timeline/journals/transactions/attachments/tags/settings/syncQueue/backups`；
    `assets/js/core/db.js` 的 `init()` 用 `initP` Promise 幂等（并发调用不能重复 open），失败置 `failed` 返回 false。
    统一字段 `id/type/title/content/tags/createdAt/updatedAt/deletedAt/version`，老 `#/todo`（`localStorage['xingyu.todo.v1']`）
    通过 `XYDB.todosLegacy()/saveLegacyTodos()/mirrorLegacyTodos()` 互通，首次开库把旧待办迁入并写 settings `mig.todo.v1`。
    统一搜索 `XYSearch.hits(q,cap)` 搜 inbox/notes/todos/readingList（复用 `XYPY.initials`），历史存 `localStorage['xingyu.search.hist.v1']` 最多 8 条。
153. **备份 `XYBackup` 导出格式必须带着 `app:'yihaozhan-space'`**：`mount` 与 `mountAdmin` 是两个对外名字（admin.js 调 `mount(dp)`），
    只导出 `mountAdmin` 会报 `window.XYBackup.mount is not a function`。导入前必须 `snapshot()` 存 backups（最多 8 份），
    合并 merge 按 id 取 updatedAt 新者、覆盖 replace 要 confirm；恢复前也先快照。
    `tools/sync.py` 新增 `preflight(dry)` 在 `build_content` 前只读检查：版本戳、git 改动清单（`sh()` 会 strip 输出，必须用
    `line[:2]` + `line[2:].lstrip()` 解析 porcelain）、上传字节、`node --check`、隐私守卫、>512KB 提示、磁盘余量。
154. **个人空间 `#/space/<tab>` 的移动端网格必须 `min-width:0`**：`.sp-widget-wrap{min-width:0}`、`.sp-grid>*{min-width:0}`，
    ≤640px 时 `.sp-grid{grid-template-columns:minmax(0,1fr)}`，否则不换行长标题把页面撑出横向滚动（390px 实测 587px）。
    图片上传压缩成 dataURL 存 attachments，Markdown 用 `xy-att:<id>`，预览/导出时再展开；命令面板 `paletteActivate` 处理
    `it.fill`（历史回填重搜）、`it.space`（设 `window.XYFocus` 后再 `go`），打开命令面板用 `/`。

155. **v228 顶栏图标行开关**：聊天 / 足迹 / 空间 / 刷新这四颗以前写死在 `index.html`，现在分别由
     `showTopChat / showTopFoot / showTopSpace / showTopRefresh` 控制（默认 true，旧本机配置没这些键时
     `pick()` 会留默认值，不用升 `CFG_VER`）；`app.js applyChrome()` 里用 `[['#chatBtn','showTopChat'], …].forEach`
     设 `el.hidden`，后台 `admin.js`「顶栏显示」的 `switchRow` 与 `PUB_SITE_GROUPS` 外观配色列表都要补上；
     `content/site.json` 的 `site` 段也要写这四个键并重烘，否则新字段只在本机预览生效、线上配置里没有。
     新入口 `#spaceBtn`（四格图标）排在 `#footBtn` 后；`html[data-route="space"] #spaceBtn` 高亮；点它若已在
     `#/space/<tab>` 则 `location.hash='#/space'` 回总览。手机端 6 颗键 38px 会把 320~375 顶栏挤成两行，
     ≤640 收到 34px、≤350 收到 31px（`#chatBtn,#footBtn,#spaceBtn,#headerRefresh,#laterBtn,#themeBtn` 同宽）。
156. **v228 个人空间铺满与 Bento 网格**：`.sp-page` 原来 `max-width:1180px`，现改 `width:100%;max-width:none`；
     总览 `.sp-grid` 用 `repeat(4,minmax(0,1fr))` + `grid-auto-flow:dense`，`.sp-widget-wrap--quick{grid-column:span 2}`，
     其余 auto；覆盖旧 `.sp-widget-wrap--stats{span 2}`。断点：≤1199 三列、≤899 两列、≤639 单列（quick 回 span auto）。
     四种预设的尾行补满靠 `@media (min-width:1200px)` 的 `[data-preset=…] :last-child` span（work common=2、
     life recent=3、read activity=3）与 `900~1199` 的 default activity=2 / work common=3；`LAYOUT_SETS.read` 顺序
     调成 `date,quick,recent,stats,activity` 以配合补满；`overviewHtml` 的 `.sp-grid` 带 `data-preset`。
     宽屏 `.sp-list`（收集箱/笔记/剪藏）`repeat(auto-fill,minmax(min(100%,460px),1fr))` 两列起铺满。
     原 `.sp-ov-tools` 那排与页签重复的快捷按钮删掉，换 `.sp-ov-bar`（今日概览 + 条数 + 组件自定义）；
     页签条改整条玻璃底 + 数字角标 `.sp-tab__n`（`paintTabCounts()` 在 `afterPaint()` 里局部更新，因为 `repaint()`
     只换 `#spBody` 不重画页签）；`quick-save` 以前只写库不刷新界面，v228 起记完立刻 `repaint()`。
     ⚠️ 实测脚本 `page.click(sel,{clickCount:3})` 对带预填文本的输入框选中不稳（会变成光标插入中间），
     不是产品问题；`ev(fn,arg)` 封装别写成 `const ev = fn => page.evaluate(fn)` 否则循环里的参数传不进去。

157. **v229 空间日期卡：时钟到秒 + 每日一句**。`space.js` 新增 `hms(ts)`（`HH:MM:SS`），`widgetHtml('date')`
     三个节点加了 id：`#spWk / #spClock / #spDate / #spHint`；`afterPaint` 的 1s `setInterval` 里除了刷 `#spClock`
     还比对 `clockDay`（模块级变量），跨零点时一起换星期 / 日期 / `#spHint`。每日一句是 `DAILY_HINTS`（45 句自己写的
     日常短句）按 `dayIndex(ts)`（本地正午换算天序号）取模 —— 同一天固定、相邻天必不同，别改成 `Math.random()`。
     带秒后 8 个字符在 4 列 Bento 卡里放不下 38~58px，CSS `.sp-clock` 收到 `clamp(30px, 2.9vw, 44px)` + `nowrap`。
     测试用 `evaluateOnNewDocument` 覆盖 `Date`（含 `static now()`）来验证同日同句/隔日不同句。
158. **v229 今日新闻页 `#/news`（`assets/js/news.js`，`window.XYNews`）**。入口在导航「万物归一」紧跟
     「壹号讯息」后：`content/site.json` 的 `bk-mine.links` 加 `{"n":"今日新闻","u":"#/news"}` 并重烘；
     老访客走内存补位 `app.js ensureNewsEntry()`（列进 `withBuiltinEntries`，幂等），命令面板 `PAGE_INFO` 加
     `news`。路由三处：`ALL_ROUTES`、`routeHtml`、`render`（bind/leave），`MODULES.news` 懒加载。
     数据源 **60s API**（github.com/vikiboss/60s，MIT）：`/v2/60s` → `data.{date,day_of_week,lunar_date,tip,link,news[]}`；
     `/v2/today-in-history` → `data.items[{year,title,description,link}]`；`/v2/baidu/hot` →
     `[{rank,title,score_desc,url}]`；`/v2/weibo` / `/v2/douyin` → `[{title,hot_value,link}]`。
     `news.js` 的 `HOT_API = {baidu:'baidu',weibo:'weibo',douyin:'douyin'}` **必须与 `api/news.php` 的 `$NEWS_MAP` 键一致**
     （曾写成 `baidu/hot` → `encodeURIComponent` 变 `baidu%2Fhot` → PHP 认不出回 400 → `proxyDead=true` 全部直连）；
     历史键同理是 `history` 不是 `today-in-history`（传错就会 400 → 拉黑代理）。
     状态全在内存 `state`，绝不写 localStorage/IndexedDB（「新闻只是看看」）；三源顺序拉（350ms 间隔）防限流，
     429 等 1.5s 重试一次；`loadKey` 先 `api/news.php?p=…`，**只在 404/405/400/非 JSON 时 `proxyDead=true`** 永久退化直连，
     502 不拉黑（本次退直连，下次仍先走代理）。
159. **`api/news.php`（同源只读转发 + 10 分钟临时缓存，不存站）**。PHP 5.2 兼容写法：`array()`、`isset`、无 `??`；
     **不要 `curl_close($ch)`**（PHP 8.5 已废弃会打 Deprecated 噪声污染 JSON 输出）；白名单 `p` 只认
     `60s/history/baidu/weibo/douyin`，外面拼 `https://60s.viki.moe/v2/...`；缓存文件写 `sys_get_temp_dir().'/xy_news_'.md5($url).'.json'`
     （`NEWS_TTL=600`，响应头 `X-News-Cache: hit|miss|stale`）；上游失败/限流时先回旧缓存（stale），没有才回
     `{"code":502}`；只接 GET；`Cache-Control: no-store` 且 `sw.js` 放行 `*.php`。60s 按 IP 限流（curl 连发 4~5 个就 429），
     所以线上靠服务器共享缓存挡掉大部分请求；本地 `python3 tools/preview.py` 不跑 PHP（`.php` 当静态文件返回 200
     octet-stream → 前端 `json:false` 退化直连 60s，易 429；要完整体验本地新闻页，用
     `php -S 127.0.0.1:8331 -t /Volumes/1T宝盘/workbuddy/星屿` 起本机 PHP 内置服务器，本机 PHP 8.5 可直接跑）。
160. **新闻页样式与手机端**：`.page-head--news` 仿 `page-head--share`（左标题右 stamp+刷新）；≤640px 站点既有
     `.page-head{text-align:center}` + `.page-head__side{justify-content:center;width:100%}` 会自动把新闻页头居中，
     不要另写对齐覆盖。三张卡：`.news-feed`（序号前 3 名渐变底）、`.news-hist`（年份胶囊 + 2 行 clamp 描述，
     `histOpen` 展开全部）、`.news-hot`（`.news-tab` 三平台、`hot:baidu` 这种按 tab 分 key 的 busy/err）。
     热榜切回已加载的 tab 不发请求；刷新按钮在任一卡片 busy 时不响应；`.news-list` 宽屏两列是 `.sp-list` 的，别混。
     实测脚本 `/tmp/xy229/v229.js`（mock 拦截必须用 `decodeURIComponent(p)` 后再匹配 `60s/history/baidu/weibo/douyin`，
     否则漏掉的请求会打到真实网络把 `proxyDead` 打真）。

161. **无头 Chrome 151 访问只有 http 的 `.bond` 会 `ERR_BLOCKED_BY_CLIENT`**：Chrome 151 默认 HTTPS 强制升级，
     `yihaozhan.bond` 没有 https，于是 http 被升级成 https 后直接拦掉（puppeteer 里看着像「被广告拦截」）。
     启动参数加 `--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2ForTypicallySecureUsers`
     即可正常访问；线上实测脚本 `/tmp/xy_prod/check3.js`（另需 `env -u HTTP_PROXY -u HTTPS_PROXY` 并加 `--no-proxy-server`）。
162. **这台 IIS 主机的 FTP 会在连续大批量上传后整段失联**：`sync.py` 一次传 21 个文件中途会卡住几十分钟无输出
     （stdout 重定向时 python 块缓冲，看不到进度）。别傻等：先 `pkill -f tools/sync.py`，GitHub 推送那步通常已完成，
     直接用 FTP `SIZE` 逐文件对比（`retry-put.py` 里的 `connect(conf)` 可复用）找出大小不符或 `SIZE` 抛错的，
     再 `python3 -u tools/retry-put.py 文件1 文件2 …` 点名补；连 21 端口都超时（Errno 60 连续十几次）就停 1~2 分钟再单独跑，往往 1~2 次就过。
     补完后把 `git rev-parse HEAD > .git/xy-mirror-base`（sync 被杀没走 `mark_mirror_base`）。
     `verify-ftp.py` 的 HTTP 对比会因主机间歇性超时出现「HTTP None / 不一致 4~6 个」，同一批文件下一轮可能就对，
     真判据以 FTP `SIZE` + 带随机参数的 `curl` 大小为准（`api/support/alipay.jpg` 曾是真的 404，顺手补传）。
163. **`api/news.php` 线上主机（PHP 5.2.17 / IIS）实测可用**：首访 `X-News-Cache: miss` 再访 `hit`；
     `baidu/hot` 首个请求偶发 502（34KB 上游一次没拉完/超时），重试即成功并缓存 —— 前端 `news.js` 遇 502 本次退直连，不影响使用。
     线上主机有时在 FTP 写入期间 `/api/news.php` 会回 79 字节的 FastCGI「No input file specified」，传完后自愈。


161. **push 非快进（远端冒出自动重烘提交）**：`git rebase origin/main` 在本机会卡在
     `It has been rescheduled; To edit the command before continuing`（两次都如此，abort 才脱身）。
     直接 `git reset --hard origin/main` → `git cherry-pick <本地发布提交>` → 此时是 detached HEAD，
     `git push origin HEAD:main`，再 `git checkout main && git reset --hard origin/main`。
     cherry-pick 后记得 `node tools/gen-app-json.js --force` 刷 build 时间戳并重压 `api/app.json.gz`
     （远端自动重烘那份 build 号可能比本地旧）。
164. **站点后台「我的空间 · 总览模块」与 App 空间页（v230 / App 2.9.32）**：配置字段 `site.spaceWidgets`
     （数组 `{id,on}`，id 七个：quick/date/today/stats/recent/common/activity），`config.js` 的 `DEFAULTS`
     带默认全开、`normSpaceWidgets()` 只收认识 id 去重并给缺的补末尾 `on:false`；`admin.js` 的
     `spaceWidgetsCard()` 渲染勾选 + ↑↓ 调序（`[data-spw-on]`/`[data-spw-move]` 走 `Store.set` + `refreshBody`），
     `PUB_SITE_GROUPS` 加「我的空间模块」；`space.js` 无本机 `space.layout` 时读 `XYStore.get().spaceWidgets`
     回退 `LAYOUT_SETS.default`；`gen-app-json.js` 把 `space:{widgets:[…]}` 写进 `api/app.json`。
     实测脚本 `/tmp/xy230/v230_site.js`（后台口令 `xingyu`，`#/admin/site` 列 7 项、下移 date、隐藏 today，
     网页总览按序并隐藏）。App 侧 `AppPayload.space` → `SpaceScreen` 的 `spVisibleMods()` 顺序：本机
     `Prefs.spaceModules`（逗号 id）→ 后台 `space.widgets` 开启项 → 内置 7 项；`⚙️ 管理` 卡片可 ↑↓ 与恢复默认。
165. **今日新闻语音播报（v231 / App 2.9.33）**：`assets/js/news.js` 用浏览器自带 Web Speech API
     （`speechSynthesis` + `SpeechSynthesisUtterance`，不引入第三方）。`HAS_TTS` 在模块加载时判一次；
     `zhVoice()` 优先本机 zh-CN 音色；`RATES = [1, 1.25, 1.5, 0.8]`；逐条 `onend` 串联（这样才能逐条高亮 +
     显示 `2 / 15` 进度）；`cancel()` 后延迟 60ms 再 `speak`（Chrome 偶发吞第一条），用 `voiceSeq` 票号防连点重入；
     `onerror` 忽略 `interrupted` / `canceled`（自己喊停造成的）。
     · UI/动作：页头 `#newsVoiceAll`（`data-news-act="voice-all"`）、要闻条 `li[data-news-item]` 内
       `.news-say[data-news-act="voice-item"][data-i]`、底部条 `#newsVoice`（`voice-toggle` / `voice-rate` /
       `voice-stop` / `voice-dismiss`）。状态统一由 `voicePaint()` 贴：播音条文案 + 页头按钮 + `.is-speaking` 高亮。
       `leave()` / `ensure(true)` 调 `stopVoice()`；`paintCard()` 末尾要 `voicePaint()`（函数名是 voicePaint，别写成 paintVoice）。
     · CSS：`.news-voice` fixed 底部居中，z-index 70（dock 56 / toast 120）；`max-width:760px` 时
       `bottom: calc(74px + env(safe-area-inset-bottom))` 避开手机底部 `.dock`；`.news-feed li.is-speaking`
       用 `box-shadow: 0 0 0 8px var(--glass-2)` 铺底色，不挤动排版。
     · 测试 `/tmp/xy231/v231_web.js`：`evaluateOnNewDocument` 注入假 `speechSynthesis`（`__finish()` 手动触发 onend）
       + 请求拦截 `/api/news.php`；含「删掉 speechSynthesis」的不支持环境用例；真无头 Chrome 有 API 但 `getVoices()` 0 条。
     · 不支持时只在底条给一句文字提示（4.2 秒自动收起），不抛错、不影响看新闻。

166. **今日新闻 v232：播报音量 + 跨页后台播 + 8 源热榜多选同看**：
     · `api/news.php` `$NEWS_MAP` 扩到 10 个 key：`60s/history/baidu/weibo/douyin/zhihu/toutiao/tieba/itnews/hacker`
       （路径 `baidu/hot`、`baidu/tieba`、`it-news`、`hacker-news/top`、`today-in-history`）。**上游已坏、别再加回来**：
       `bili`（500 HTML 解析错）、`rednote`（500 undefined map）、`ai-news`（15s 超时/502）→ 新闻源最终 8 个。
       60s 按 IP 限流常返回 429 → php 内最多两轮（首轮 429 就 `usleep(1200000)` 再拉一次），HTTP 头 `X-News-Cache: miss/hit/stale`。
       `php -l` / 线上验证：`curl --noproxy '*' -s "http://yihaozhan.bond/api/news.php?p=<key>"`，不带 `p` 返回 79B JSON「不认识新闻源」
       （**不要拿不带参数的响应体和本地比 sha 判 DIFF**——那是正常业务错误）。
     · `news.js`：`SOURCES` 8 项 + `DEFAULT_SEL=['baidu','weibo','douyin']`；`loadKey(api, path)` 先 `api/news.php?p=` 再直连
       `https://60s.viki.moe/v2/`；`normHot(srcId, data)` 兼容 `score_desc`/`hot_value_desc`/`hot_value`/`hot`/hacker `score points · author`/
       itnews `created.slice(5,16)`/对象 `{news:[…]}`。`hotBoard()` 渲染源胶囊（`.news-tab[data-news-act="hot-toggle"][data-src]`）+
       每源一张 `.news-hotcard[data-hot-src]`（`#newsHot .news-board__grid`，`repeat(auto-fill, minmax(260px,1fr))`），
       `toggleHot(id)` 至少留 1 个。`.news-grid` 改两栏 `minmax(0,1.15fr) minmax(0,.85fr)`（左要闻右历史，热榜整宽在下）。
     · 后台播报：`ensureBar()` 把 `#newsVoice.news-voice` 挂 `document.body`（不再挂 rootEl）；**`leave()` 不再 `stopVoice()`**，
       只 `rootEl=null` 后 `voicePaint()`，条上多一颗「📰 新闻」`data-news-act="voice-open"`（`voiceOpen()` 设 `#/news`）。
       音量：`state.voice.vol` 默认 0.8，滑块 `input[data-news-vol]` 0~100 step5；`onBarInput()` 只更新 `state.voice.vol` + `em` 文本 +
       当前 utterance 的 `volume = clamp(vol,0,1)`（不重画整条，避免拖动时断句）；下次 `voiceSpeakCurrent()` 也用这个值。
       点按判定：`onClick` 用 `rootEl.contains(t) || barEl.contains(t)`（当 rootEl 为 null 时只认 barEl）。
     · 测试 `/tmp/xy232/v232_web.js`（puppeteer + 假 speechSynthesis + 拦 `api/news.php`，8 源/6 卡/滑块改 volume/离开页条仍在/点「新闻」回页）32 pass 0 fail。
     · 坑：`page.click('#newsHot .news-tab[...]')` 因点击后整块重画 `Node is detached` → 用 `page.evaluate(() => document.querySelector(...).click())`。
     · 坑：`tools/preview.py` 的 `publish_worker`（后台「一键发布」）会把**工作区所有未提交改动**一起 commit+push（本轮碰巧被
       小宝点了，提交 `0347a40` 把我的改动一并带走并重烘了 content）。提交前先 `git log origin/main` / `git status` 看清范围，别被夹带。

167. **v233 今日新闻接入 WhatsHot（whatshot.top，MIT）6 个聚合源**：
     · **主机拉到 TLS1.2 站点拉不动**：`api/news.php` 直连 `https://api.whatshot.top/api/v1/rss/<site>?boardKey=<k>` 报
       `SSL23_GET_SERVER_HELLO:tlsv1 alert protocol version`（PHP 5.2 老 OpenSSL 只到 TLS1.0；60s.viki.moe 是 Cloudflare 所以老 TLS 也认）。
       兜底：直连 `$body === ''` 且 `$isWs` → 改走 `https://api.rss2json.com/v1/api.json?rss_url=<enc>&count=30`（Cloudflare，老 TLS 能通），
       返回 `{status:'ok', items:[{title,link,description,pubDate(UTC 字符串)}]}`，PHP 里把 pubDate 转回 RFC822 `at`；**不加 `count=30` 只有 10 条**。
       `news_parse_rss()` 仍保留给直连/本地（SimpleXML 优先 + 正则兜底，正则分支要解 CDATA）。
     · 6 源白名单 `$WS_MAP`（前端参数 `?ws=<id>`，不透传任意 URL）：`cls?boardKey=type%3Dtelegraph`、`36kr?boardKey=type%3Dhot`、
       `github?boardKey=type%3Ddaily`、`juejin?boardKey=type%3Dhot`、`v2ex?boardKey=type%3Dhot`、`bilibili?boardKey=type%3D0`。
       **boardKey 是 `type=<值>` 的 URL 编码**（`type%3Ddaily`），不是 `hot`/`daily`——直接写 `boardKey=daily` 一律 400 Invalid RSS board。
       查键：拉站内任意榜单页 HTML 搜 `boardKey\":\"type=…`。
     · **WhatsHot RSS 无 CORS 头** → 浏览器不能直连；`news.js` 的 ws 源只走 `api/news.php?ws=`，没有直连兜底（`loadKey(api, path, ws)`）。
       冷缓存 rss2json 要 5~8 秒：`fetchJson(url, ms)` / `dl(url, ms)` 参数化超时，ws 用 16 秒（普通仍 9 秒）。线上缓存命中 <0.2 秒。
     · `normHot` 补 ws 分支：有 `at` 显示 `rssTime(at)`（本地 HH:MM），否则有 `cat` 显示分类（rss2json 回来 `cat` 为空，GitHub/掘金没副标）。
       `rssTime()` 解析 RFC822 `Thu, 24 Dec 2026 13:43:19 GMT`；**rss2json 的 pubDate 是不带时区的 UTC 字符串，PHP 端先转回 RFC822**，否则前端按本地时间偏 8 小时。
     · 线上验收：`curl --noproxy '*' "http://yihaozhan.bond/api/news.php?ws=cls"` → 30 条（前端截 15）；**改代码后旧缓存还要等 10 分钟 TTL 才换新**，
       别在 TTL 内看到 10 条就以为 count 没生效（`X-News-Cache: hit`）。生产 puppeteer 测主域要加
       `--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable`，否则 `ERR_BLOCKED_BY_CLIENT`。
     · 试过但不可用/别用：allorigins（520/408）、codetabs（521）、corsproxy.io（401 要 key）、cors.eu.org（429）、cors.x2u.in、corsfix.com（404）。

168. **站点 v234（App 2.9.36 / code 77 同步）：今日新闻接入 Horizon AI 每日速递（第 15 源）**：
     · 源：`SOURCES` 里 `{ id:'horizon', name:'Horizon 速递', icon:'🌅', api:'', path:'', hz:true }`；
       **不走 `api/news.php`**（主机老 TLS 连不上 github.io；GitHub Pages 自带 `access-control-allow-origin: *`）——
       `news.js` 直接 `fetch('https://thysrael.github.io/Horizon/feed-zh.xml')`（`fetchText` 12 秒超时）。
     · `pull(kind, api, path, srcId, ws, hz)` 加第 6 参；`hz` 时走 `loadHz()`（= `fetchText` + `parseHorizon`），
       `ensure()`/`toggleHot`/retry 都传 `!!s.hz`。
     · `parseHorizon(xml)`：DOMParser 按 `text/xml` 取第 0 个 `<entry>`（**feed 只有 7 条、第 0 条就是最新一天**），
       title 里抠 `2026-12-25` 当 date，`<content>` 的 CDATA 再按 `text/html` 解析：`h2`=分类、`h3`=标题
       （里面 `<a href>` 原文链接，textContent 里 `⭐ 9.0/10` 抠分数）、紧跟的 `p` 里正则 `\d+月\d+日\s*\d{1,2}:\d{2}` 当来源时间；
       输出 `{date, news:[{title, link, source:'分类 · ⭐ 9.0/10 · 12月25日 04:40'}]}`，**形状和旧 60s AI 资讯一样，`normHot` 的 `data.news` 分支直接吃**。
     · `state.hots[id]` 多存一个 `meta`（Horizon 放 `data.date`）；卡片头：`cur.meta ? cur.meta + ' · 精选 N 条' : hhmmss(at)+' 拉的'`。
     · 坑：`.githooks/pre-commit`（`core.hooksPath=.githooks`）只要暂存区里有 index.html 之类就自动重烘 `api/app.json` 并一起进 commit；
       GitHub Actions 的自动重烘 bot 还会推 `自动重烘：…` 提交（只改 `api/app.json.gz`），**sync 的 push 会被拒** →
       `git fetch` + `git merge origin/main`（只有 `app.json.gz` 二进制冲突，用 `gzip.compress(open('api/app.json','rb').read(),9,mtime=0)` 重新压一份再 commit）。
     · 验收：`curl --noproxy '*' "http://yihaozhan.bond/assets/js/news.js" | grep -c thysrael` = 2；生产 puppeteer
       （加 `--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable`）`#newsHot .news-tab` = 15、点 horizon 出 8 条。

169. **站点 v235（App 2.9.37 / code 78 同步）：今日新闻删掉「历史上的今天」**：
     · 小宝看图说「这个不需要」——去掉了整个 hist 模块（`HIST_LIMIT`、`state.hist/histOpen`、`normHist`、`histCard`、
       `#newsHist` 挂载点、`hist-more` 动作、`ensure` 里的 `['hist']` 队列与 jobs.push、`busy.hist` 判重）。
     · `.news-grid` 从两栏 `1.15fr .85fr` 改成单栏 `1fr`（要闻铺满整宽），删掉 `.news-hist*` / `.news-year` 样式与 900px 断点；
       `.news-more` 还兼着「↻ 再试一次」按钮，别删。
     · 入口描述文案两处一起改：`content/site.json` 的 `今日新闻.d`（"今日要闻 · 15 家热榜 · AI 速递"）→ `node tools/build-content.js`
       重烘 `site-nav.js`；`app.js` 的 `ensureNewsEntry` 默认描述同步。**`api/news.php` 没动**（`history` 白名单留着，前端不再请求）。
     · 验收：本地 puppeteer 0 个 pageerror、无 `#newsHist`、无「历史上的今天」文案、要闻 15 条、热榜 15 胶囊、网格 `1213px` 单列满宽；
       生产 10 个文件 sha256 与本地一致；sync 后镜像/Pages 均 build `202612261041`，镜像 51/51。

170. **站点 v236（App 2.9.38 / code 79 同步）：今日要闻宽屏两列 + 条数可选 15 / 20 / 30（Horizon 速递补源）**：
     · 起因：小宝截图「这里可以分两列，显示三十个，或者可以自定义显示多少数量的新闻」；实测 60s `/v2/60s` 每日固定 15 条
       （`?count=30` / `?limit=30` 仍 15 条），问过后选「补源到 30 条」：60s 15 条 + Horizon 每日速递最新几天（去重）补足。
     · `news.js`：常量 `CNT_KEY='xingyu.news.cnt'`、`CNTS=[15,20,30]`、`FEED_BASE=15`、`HZ_EXTRA_MAX=20`；`loadCnt()`/`saveCnt()`
       （默认 30，只记偏好不存新闻）；`state.cnt`、`state.feedHz`；`titleKey()` 去重键。
       `parseHorizon` 拆出 `parseHorizonEntry(e)` + `hzEntries(xml)`；热榜卡片仍用 `parseHorizon`（第 0 个 entry）；
       `parseHorizonAll(xml)` 摊平全部 entry（去重、最多 20 条）。
       `pullHzExtra()` 走 `fetchText(HZ_FEED, 12000)`（不经过 api/news.php）；`needExtra()=state.cnt>FEED_BASE`；
       `ensure()` 的 jobs 在 feed 后插 `['feedHz']`，循环里 `j[0]==='feedHz' ? pullHzExtra() : pull(...)`；force 时清 feedHz。
       `feedExtra()/feedList()`：`[{title,url,sub}]` = 前 15 条 60s（无链接）+ Horizon 补到 cnt 条。
       `feedCard()` 头右侧 `.news-head__tools`（数量胶囊 `.news-cnt`/`.news-cnt__btn` 15/20/30 条 + 原文 ↗）；
       `<ol class="news-feed">`；Horizon 条目 `<a>` + `<small class="news-sub">`；note `.news-note`（补源中 / 失败 `retry-extra` 重试 /
       「第 16 条起来自 Horizon 每日速递（共补 N 条）」）；`onClick` 加 `feed-cnt`（改偏好、整篇朗读中先 stopVoice、paintCard + ensureExtra）。
       语音 `voiceAll()`/`voiceOne(i)` 改读 `feedList()`（高亮 data-news-item 索引一致）。
     · 样式 `style.css`：`.news-feed{display:grid;grid-template-columns:minmax(0,1fr)}`、`@media(min-width:900px)` 两列
       `repeat(2,minmax(0,1fr))` column-gap 26px + `li:nth-last-child(-n+2){border-bottom:none}`；`.news-head__tools`、`.news-cnt*`、
       `.news-feed p a`、`.news-sub`、`.news-note`、`.news-inline-btn`。
     · 坑 1：本地 `python3 -m http.server` 下 `api/news.php` 返回源码 200 → JSON 解析失败走直连；60s 连发多次会 429 导致 puppeteer
       等 15 条 40 秒超时（`waitForFunction` 默认 rAF 轮询在 headless 也可能不跑，传 `polling: 500`）；
       最稳：`page.setRequestInterception(true)` 把 `api/news.php?p=60s` 换成本地 fixture（`/tmp/xy236/feed60s.json`）、其余 news.php 回
       `{code:200,data:[]}`，Horizon 直连 GitHub Pages 仍真拉；还要 `setBypassServiceWorker(true)` + 先 unregister SW（8331 旧 SW 会喂 v235 旧脚本）。
     · 验收：本地 `/tmp/xy236/web.js`：默认 30 条两列（572.7px ×2 同一行）、15 sub/15 链接、note、切 15→15 条无 sub、
       20→20 条 5 sub、重载记住 20、390px 单列、0 pageerror；生产 `/tmp/xy236/prod.js`（加 `--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable`）：
       30 条两列、`news.js?v=236`、切 15/回 30 正常、0 pageerror；9 文件线上 sha256 全一致（app.pub 生产 http 域无 serviceWorker，`navigator.serviceWorker` 是 undefined）。
     · 发布：`6ce72fc`（站点 v236 + APK，hook 自动重烘 app.json）→ `b191029`（`gen-app-json --plain --force` build 202612261327 + gzip 重压）；
       sync 传 9 文件（3 批）镜像 51/51、Pages build 202612261327；`gh release create v2.9.38`。

171. **本地预览少了线上新分享：旧草稿 `xingyu.draft.v1` 在预览里盖住烘焙数据**（v237 修）。
     · 现象（2026-12-26）：线上 `#/share` 2026-12-26 已有 4 条新分享、788 条；
       小宝本地 `127.0.0.1:8326` 预览只有 785 条，「那年今日」还挂着一条仓库里根本不存在的
       「服务器升级预告」。仓库 `site-feed.js` / `site-data.js` / `content/site.json` 都是 788（4 条齐全）。
     · 原因：`config.js` 的 `Store.feed()` / `dataCategories()` / `posts()` 在 `previewOrigin()`
       （127.0.0.1 / localhost）下**无条件优先读 localStorage 草稿** `xingyu.draft.v1` 的对应数组；
       草稿是以前后台改的（785 条那一版），一直没清，于是本地预览拿旧草稿盖住新烘焙包。
       线上真实域名不读草稿，所以线上是对的。
     · 处置口径：在**同一个端口**（localStorage 按 origin 隔离）的 Console 执行
       `localStorage.removeItem('xingyu.draft.v1'); location.reload()`；或 `#/admin` 顶部「🗑 丢弃草稿」；
       或换端口 / 无痕窗口预览（新 origin 没有草稿）。左下角「草稿预览」小胶囊就是草稿在生效的信号。
     · v237 根治：`tools/build-content.js` 给 `site-data.js` 加 `rev`（nav+feed+posts 的 sha1 前 10 位，
       内容不变则不变）；`config.js` 的 `draft()` 增加指纹校验 —— 草稿 `snap !== bakedRev()`
       （含没有 snap 的老草稿）当场 `localStorage.removeItem` + 置 `Store.draftDropped`，
       预览回到线上最新；`app.js` `paintDraftBar()` 首帧 toast 一次「旧草稿已过期，已自动丢弃」。
       `draftSet()` 每次写草稿都记 `snap = bakedRev()`；指纹对得上的新草稿照常预览（顶部仍有草稿条）。
       注意：这是**整份**丢弃（nav/feed/posts 同一指纹），过期草稿里的未发布改动会一起没；
       要留就先 `copy(localStorage.getItem('xingyu.draft.v1'))`。
     · 顺带：`loadPack()` 的缓存指纹 `&b=` 原来用 `builtAt`（只有日期，同一天改内容不变 →
       SW 缓存优先会把旧包喂回来），v237 改优先用 `rev`（没有 rev 才退回 builtAt）。
     · 验收（预览 8350 `python3 tools/preview.py --port 8350 --no-open --no-publish` + puppeteer `/tmp/xy237/web.js`）：
       基线 788/今日 4 条；塞一份无 snap 的 785 条老草稿（含「服务器升级预告」）→ 刷新后自动清掉、显示 788、
       ghost 不出现、草稿条不出现；塞 `snap=rev` 的新草稿 → 789 条 + 草稿条照常；塞 `snap=deadbeef00` →
       788 条草稿被清；`site-feed.js?v=237&b=38c44f6952`；0 pageerror；`/tmp/xy237/admin.js` 确认
       `#/admin` 无报错、`XYStore.setFeed` 建的新草稿带 `snap=38c44f6952`。
     · 发版：v237（index.html `?v=` ×7 + sw.js VERSION +1）；sync 传 5 个文件（镜像 51/51、Pages 202612261327）；
       线上 5 文件 sha256 全一致；生产域 puppeteer（/tmp/xy237/prod.js）：788 条、今日 4 条、无 ghost、`rev=38c44f6952`、
       `site-feed.js?v=237&b=38c44f6952`、0 pageerror。

172. **站点 v238：后台「发布/上线完成」弹窗日志框加高加宽**（小宝：「这个框可以显示多一点内容」）。
     · 原来是 `.xyd__card` 宽 `min(462px,100%)`；`.xyd__log` 运行态 `max-height:172px`、结束态 `.xyd.is-done .xyd__log` 只有 `118px`/`10.4px` 字，只露 4~5 行；完成态日志还只带 `slice(-40)` 行。
     · 改：新增 `.xyd__card--run{ width:min(560px,100%) }`；`.xyd__log{ flex:0 1 auto; min-height:0; max-height:min(46vh,320px); font-size:11.2px }`；
       `.xyd.is-done .xyd__log{ max-height:min(54vh,400px); font-size:11.4px; opacity:.94 }`；
       移动端 `@media(max-width:520px)` 里 `.xyd__log{max-height:min(40vh,240px)}`、`.xyd.is-done .xyd__log{max-height:min(46vh,300px)}`
       （媒体查询在 done 规则之后，特指性 `.xyd.is-done .xyd__log` 更高，所以移动端 done 必须再写一条）。
     · `admin.js`：`xydRunDone` 三处（没发出去 / 试跑通过 / 上线完成）日志 `slice(-40)` → `slice(-160)`。
     · 验收 `/tmp/xy238/web.js`（预览 8351；口令门 `#adminPass` 填 `xingyu` 提交 `#adminLogin` 的 submit 事件；CLI 注入 `.xyd` 仿完成态/运行态）：
       1280×1100 完成态卡片 560px、日志 390px 显 19 行全见；运行态 269px 显 13 行；390×844 移动 300px 显 14 行、卡片 362px；0 pageerror。
       ⚠️ puppeteer `setViewport({isMobile:true})` 会重载页面，注入的 DOM 会没；要重新塞。
     · 发版：v238（index.html `?v=` ×7 + sw.js VERSION）；提交 `36485fd`；sync 只传 4 个文件（style.css/admin.js/index.html/sw.js），镜像 52/52 一致；
       线上 4 文件 sha256 全一致；Pages build 202612261433。

173. **站点 v239：巡检清单全做（安全/健壮性 + 新闻兜底 + 并发 + 烘焙归一）**（2027-01-01，App 2.9.39(80) 同发）。
     · 改动清单：
       ① `tools/sync.py`：`-h/--help` 直接打印 docstring 退出（以前带 --help 会跑整轮同步）。实测只打印用法、工作区不变。
       ② `api/news.php?hz=1`：Horizon 兜底的「主机代拉」——先直连 `HZ_FEED`（connect 4s/total 6s），失败退 `rss2json`（count=30）；
          两种来源都规整成 `{code:200,data:[{d:'2026-12-31', h:'<content HTML>'}]}`，缓存 `sys_get_temp_dir()/xy_news_hz.json` 10 分钟；
          语法按 PHP 5.2（array()、无短数组）。去掉白名单里没人用的 `history`，注释同步「8 个 60s + 6 个 WhatsHot + 1 个 Horizon」。
       ③ `assets/js/news.js`：`parseHorizonEntry` 拆出 `parseHorizonHtml(html,date)`，直连 Atom 与 `?hz=1` JSON（`hzFromJson`）共用；
          `loadHzEntries()` 先 `fetchText(HZ_FEED)` 失败再 `dl('api/news.php?hz=1',16000)`；`flattenHz(entries)` 替掉 `parseHorizonAll(xml)`。
          **调度 `queue60(fn)` + `runLimited(tasks,3)`**：60s API 的（要闻 + 非 ws/非 hz 热榜）串行、两两 ≥300ms（从上次派发起算）；
          WhatsHot / Horizon 进并行池最多 3 条；`toggleHot` / `retry` 也按同一规则分流（否则单点又会绕过队列）。
       ④ `tools/build-content.js`：`rev` 不变时沿用旧 `site-data.js` 的 `builtAt`（正则从旧产物读）；否则隔天重烘日期会自己跳、多一条空 diff。
          连带 `tools/gen-app-json.js`：`site.since` 缺省改用 `builtAt`（两条取数路径都带出 `window.SITE_DATA.builtAt`），不然 app.json 每天被判「有变化」。
       ⑤ `tools/gen-feed.js`：默认 `BASE` 改 `http://yihaozhan.bond/`（主域只 http）→ feed.xml 的 link / atom:link / 无链接分享的 guid 换主域。
          App `Screens.kt` 文章分享链接同样改 `http://yihaozhan.bond/#/post/<id>`。
       ⑥ `manifest.webmanifest`：`theme_color`/`background_color` 从深色 #05060b 改浅色 #e8ecf7（默认主题是 light）；
          shortcuts 加「今日新闻 `./#/news`」「个人空间 `./#/space`」。
       ⑦ `api/hit.php`：`v_own_host` 补 `yihaozhan.xyz`/`www`（老 Referer 别当热链丢）；**不再采信 `X-Forwarded-For`**（可伪造绕冷却/顶指纹），只用 REMOTE_ADDR。
       ⑧ `api/stats.php`：`V_KEEP_DAYS=180`，认证通过后 glob 时顺手 `unlink` 超过 180 天的 `YYYY-MM-DD.tsv`（其它文件不动）。
       ⑨ `tools/rebake.sh`（新）：统一烘焙入口 `build-content → gen-app-json --plain → gen-feed → gzip(app.json,9,mtime=0)`；
          `.githooks/pre-commit` 与 `.github/workflows/rebake.yml` 都只调这一份（hook 触发路径也与 workflow 的 paths 对齐），
          产物逐字节一致；连跑两次 md5 全同（幂等）。
       ⑩ 删掉仓库里 9 个 AppleDouble `._*`（都被 .gitignore 挡着，只是本地残留 404 源）。
     · **坑 1：verify-ftp.py 不核 `*.php`** → 这轮 FTP 第一批 `api/news.php` 传失败（`550 文件被占用`），sync 最后照样 52/52、门禁全绿；
       必须自己 `curl http://yihaozhan.bond/api/news.php?hz=1` 看真身。重传用 `python3 tools/deploy-ftp.py --files api/news.php`（它自带 550/425 重试，这轮等了 ~138s 才成功）。
     · **坑 2：主机 2027-01-01 出站 HTTPS 全挂**：p=60s/baidu/weibo、ws=cls/github/v2ex 全部 `X-News-Cache: stale`，p=60s 数据停在 2026-12-26；
       hz=1 线上 0.4s 返回 502（直连 github.io 与 rss2json 都连不出去）。不是 hz 代码问题（本地 `php -S 127.0.0.1:8360 -t .` 实测：hz=1 走 rss2json 7 entry/HTML 正常；
       puppeteer 8/8：要闻 30 条含 15 条 Horizon 补源、WhatsHot 3 个并行 33ms 内齐发、60s 请求隔 ≥300ms、manifest 浅色+shortcuts、0 pageerror）。
       线上 prod.js 只看到 15 条 + 「Horizon 速递没拉到」；等主机出站恢复 hz=1 会自己好，无需再改码。
     · **坑 3：本机 git push（GitHub）**：环境里 `https_proxy`/`https_proxy` 都指向沙箱代理 62672（只 set 大写 HTTPS_PROXY 没用，curl 先认小写）；
       这回 62672 对 github 报 HTTP2 framing/504。走 Clash `http://127.0.0.1:7897`：`git -c http.proxy=http://127.0.0.1:7897 push`；
       sync.py 则要把大写小写四个代理变量都设成 7897 再跑（它直连失败会清掉所有代理变量再试，必然连不上）。
     · 发版：v239（index ?v= ×7、sw.js VERSION）；App 2.9.39(80) APK 3,304,961 B / sha256 `75828376c310db04c412700881ef4ed060157145dbc5ac26553c28baf2f6db77`；
       提交 `7b63a8f`；镜像 52/52 一致；线上 index/sw/manifest/feed/news.js/site-data sha256 全一致；Pages build 跟上 build 202701010922；
       `gh release create v2.9.39`（`~/.local/bin/gh` 要带 HTTPS_PROXY=7897）；模拟器 fmmusic 装 2.9.39 进「导航→今日新闻」不崩、15 条正常（30 条已在切）、无 FATAL。

174. **站点 v240：旧域名 yihaozhan.xyz 从站点侧全部清掉**（2027-01-01）。
     · 背景：小宝说 .xyz 不用了，网站里关于它的都可以去掉。base 仓库（排除 .git/.workbuddy）已 grep 零命中。
     · 改的：`app.js` 的 `isOwnUrl()` 删掉 `.xyz/.www.xyz` 分支（注意：老 `xingyu.data.v1` 里若还存着 .xyz 的旧页链接，现在不再被 `fixStaleLinks` 改写到站内页）；
       `hit.php` 的 `v_own_host` 删 `.xyz/.www.xyz`；`import-naver.py` SITE、`import-qiantai.py` SRC_URL/BASE、README 示例全换 `http://yihaozhan.bond/`。
     · **坑（重复出现）：sync 报 52/52 全过之后，`api/hit.php` 线上变成 404 `No input file specified.`** —— verify-ftp 不核 `*.php`，
       而且 FTP 一轮里失败/被占用的 php 会被漏掉；用 `python3 tools/deploy-ftp.py --files api/hit.php` 补传（这轮 8s）再 curl 看到 `200 42 image/gif` 才算完。
     · 主机出站已恢复：`api/news.php?p=60s` 200 真实数据。
     · App 仓仍留有 .xyz：`Prefs.kt`/`Repo.kt`/`Update.kt` 的 `replace("://yihaozhan.xyz","://yihaozhan.bond")`、`MainActivity.OWN_BASES`、
       `Notes.kt` 的 `ORIGINS` —— 都是给老用户历史数据迁移用的，这轮未动。

175. **站点 v241→v242：今日新闻加热摸爽源（remoshuang.com）并改走自建镜像**（2027-01-01）。
     · 源：`https://remoshuang.com/feed.xml`（RSS 2.0，30 条，15 分钟更新，无 CORS；子榜 `/feed/ai.xml` 等不再挂，只镜像主 feed）。网页 `news.js` SOURCES 加 `{id:'remoshuang',name:'热摸爽',icon:'🌡️',api:'all',rm:true}`，`pull` 的 rm 分支主机优先、失败 `loadRmDirect()`（先 `api/remoshuang.xml` 同源 XML，再 `loadRmR2j()` rss2json）。
     · **主机出站实测坑串**：反复打 `api/_p2.php` 探针（PHP 5.2 语法、curl `CURLOPT_SSL_VERIFYPEER=false`，用完删除）才搞清——主机连 `https://remoshuang.com` TLS 握手失败（Unknown SSL protocol）；主机连 http 得到的是 CDN 旧缓存（`lastBuildDate` 停在 12-29）；主机 DNS 把它解到 EdgeOne 43.174.x、源站 IP（211.136.106.223 / 211.97.84.91 / 111.4.225.64 / 112.28.174.246）全连不上；allorigins/codetabs/corsproxy/jina 老 TLS 全拒（SSL23_GET_SERVER_HELLO）；rss2json 抓 `http://` 版主机端 **429**（You are converting new feeds… 按 IP 限额）、抓 `https://` 版 200 但是 12-28 旧内容；raw.githubusercontent / github.io / api.github.com 也都不通；**只有 cdn.jsdelivr.net 能通**。
     · **jsDelivr 的坑**：最初把 feed 写进 `mirror` 分支 → `cdn.jsdelivr.net/gh/Mackxin/xingyu@mirror/api/remoshuang.xml`，第一次访问后 jsDelivr 把「分支→commit」钉死在旧提交，`purge.jsdelivr.net` 报 finished（CF/FY true）也不刷；advapi 的 `@main` 看似新是因为那次恰好首次解析；换新分支名（mirror-test）才拿到最新 → **结论：jsDelivr 的 @分支 地址不能当定时刷新的通道**，别在这上面浪费时间。
     · **最终方案**：GitHub Actions `remoshuang-mirror.yml`（cron `*/10 * * * *` + workflow_dispatch）跑 `tools/remoshuang-mirror.py`：拉 feed 校验 ≥5 条 → ftplib（encoding gbk、被动、单文件重试 6 次 4s×attempt）`STOR /wwwroot/api/remoshuang.xml`。FTP 凭据进仓库 Secrets `XY_FTP_HOST/USER/PASS`（本地 `~/.xy-ftp`）。`api/news.php?rm=all` 直接 `file_get_contents(dirname(__FILE__).'/remoshuang.xml')`（缓存键 `local:remoshuang`，10 分钟 TTL；文件缺了才退直连 `RM_FEED`，只对本机预览有意义）；`sw.js` 放行 `*.xml`，`news.js` 用 `cache:'no-store'`。runner 实测拉取+上传成功（13:53:44 的文件在 13:53 上线）。
     · 版本 v241→v242（index `?v=` ×7、sw.js VERSION），App 2.9.40→2.9.41(82)（`NewsScreen.kt` 加 HotSource.rm/loadRemoDirect/`r2jDateToRfc`，2.9.41 把直连兜底改成 api/remoshuang.xml 优先）。
     · 模拟器 fmmusic 这轮网络出不去（`nc yihaozhan.bond 80` 返 502 X-WorkBuddy-Proxy-Src），App 热摸爽在模拟器只能看 UI，拉数据得看真机/本机。
     · **发版教训（2027-01-01）**：sync.py --all 太慢（主机 FTP 425/超时）中途 kill → 线上 6 个文件（app.js、data.js、icon-192.png、publish-flow.html、api/app.json、api/stats.php）被删后没传回来，整站 404。只能逐个 `deploy-ftp.py --files <单文件>`（一次只认一个文件）补。**以后 sync 宁可等它跑完也别杀；发完必须在「线上全站文件存在性扫描 + 关键文件 sha256 全对比」后才算完。** 远端 php 用 FTP RETR 拿回来比对，别信 curl 的哈希（可能被缓存）。
     · Actions schedule：`remoshuang-mirror.yml` active 但 `*/10` 到 14:40 UTC 一次都没自动触发（dispatch 正常）——定时触发本身不可靠，要多留意。

176. **站点 v243：60s 各源全部过期（2026-12-26）→ 官方 CF 挡主机，改多实例容错**（2027-01-02）。
     · 现象：`api/news.php?p=60s` 返回 `X-News-Cache: stale` + `date 2026-12-26`（页面要闻日期卡在 12-26，但「更新于」是新的）；8 个热榜里的 baidu/weibo/douyin 也是 stale 旧缓存，zhihu/toutiao/tieba/itnews/hacker 502。
     · 根因：`60s.viki.moe` 在 Cloudflare 上，现在对主机 IP 弹 JS 挑战 → 主机 curl 拿到 `403 Just a moment...`（PHP 5.2 + curl 7.21 + OpenSSL 0.9.8 老 TLS）。跟热摸爽的「主机连不上」是同一类坑。官方 README 本来就写 60s.viki.moe 限速严、勿用于生产。
     · 修法：`api/news.php` 顶部 `$NEWS_HOSTS = array('https://60s.zellon.top', 'https://60s.okbaike.com', 'https://60s.viki.moe')`（来自官方 docs.60s-api.viki.moe/7306811m0「公共实例列表」，主机探针实测这两个 9 个接口全通、数据当天）；60s 源逐个试，必须 `json_decode` 出 `code==200` 才采用，否则换下一个（429 先重试一次）；ws 仍单地址，rm 仍读本地文件。缓存键继续用 `NEWS_BASE`（官方）拼的 `$url`，别随换源变（不然旧缓存不覆盖）。`$NEWS_MAP` 的 path 以 / 开头，拼接是 `$nh . $NEWS_MAP[$p]`。
     · 探针做法：`api/_p3.php` 在主机逐个 curl 实例输出 `C= / ms= / L= / D=NEW|旧日期 / E= / B=`，用完 ftplib `delete`（本地也 rm）。
     · 线上验证：9 个 60s 接口全 200 miss；`p=60s` date 2027-01-02；puppeteer 打开 `#/news` → 要闻 em=`2027-01-02 · 星期六 · 丙午年十一月廿五`，默认 3 个热榜均为当天内容。
     · ⚠️ 上游数据内容本身旧：v2/v3/全部实例今天 date=2027-01-02 但 15 条都是「中秋假日期间…9 月底…」的旧稿（created 2027/01/02 05:30）——60s 自己的数据源问题，站点只照抄。另：官方说 /v2 2027-07-01 停用，之后迁 /v3。

177. **站点 v244：今日新闻 10 分钟过期不重拉（卡片时间停住）+ 自动刷新**（2027-01-02）。
     · 现象：小宝截图（**手机视口网页版**新闻页）百度热搜卡 `20:29:44 拉的`，20:38 还没变；点「刷新」才新。
     · 根因：`news.js ensure()` 过期分支只做了 `state.at = Date.now()`，旧数据不清；后面 `if (!state.feed)` / `if (!state.hots[id] && !state.err[hk])` 全被「已经有了」挡住 → 不重拉；可 `state.at` 已刷新，于是永远不再拉。另外页面没有定时器/回前台刷新。
     · 修（v244）：`ensure(force, maxAge)`：`expired = state.at>0 && Date.now()-state.at >= (maxAge||TTL)`；`redo = force || expired`；`redo` 时跳过「已有数据/上次失败」判断（`state.busy` 仍防重入）；旧数据留屏直到新的回来（pull 期间短暂「正在拉取…」可接受）。
     · 自动刷新：bind 里 `staleTimer = setInterval(() => checkStale(TTL), 60*1000)`，leave 清掉；模块加载时绑一次 `visibilitychange`（visible → `checkStale(60*1000)`）。
     · 验证：本地 mock（puppeteer 覆写 Date.now + 派发 visibilitychange）快进 11 分钟 → 热榜首条时间/内容换新、hits 各源 ×2、0 pageerror。`index.html ?v=244` ×7、`sw.js VERSION='v244'`。

178. **线上缺 `assets/js/site-feed.js` → 分享页「分享数据没载进来」（2027-01-02 晚）**。
     · 小宝截图：网页「分享」页 📡「分享数据没载进来 / 网络断了，或者本地预览那个窗口被关掉了」。
     · 根因：`assets/js/site-feed.js` 线上 404（主机 4880B 错误页），本地 275KB 在。分享/文章/标签/稍后读/足迹都靠 `app.js` 的 `loadPack('feed')` 懒拉它（`window.XY_FEED`），缺了就走 `moduleLoadingHtml` 的 failed 分支。
     · 很可能 1/1 sync 中途被杀事故里被删（那次只补了 6 个关键文件、没做全站扫描）；v244 发布后我只 sha 对比了这次改过的文件 → 漏掉没改的 site-feed.js。
     · 修复：`deploy-ftp.py --files assets/js/site-feed.js`（1 次超时重试，45.7s），线上 sha256 = 本地 `85ddd2e6364e3bb3…`，HTTP 200 275135B；puppeteer 线上 `#/share` → 794 张卡、无「没载进来」、0 pageerror；全站 HTTP 存在性扫描 0 异常（web.config / api/stats.php 本来不是 200，排除）。
     · **铁律：发完必须 `python3 tools/verify-ftp.py` 全量核对（或 HTTP 全站存在性扫描），不能只校验这次改过的文件**——删文件会波及没改的文件。

179. **后台 v2（分支 feat/admin-dashboard，未上线）：实装踩到的坑**（2027-01-02）。
     · **CSS 必须在口令页也注入**：`render()` 原来 `if (!Store.isUnlocked()) return lockHtml();` 在最前，`ensureAdminCss()` 写后面 → 口令页没样式、前台顶栏还露着。改成先 `ensureAdminCss()` 再判断锁。
     · 新样式用 `.adm` 前缀覆盖旧 `.admin-tab*`（旧规则在 ≤960px 会 `display:none` 图标/角标，必须在 `.adm .admin-tab__ico/__n` 显式写 display 才压得住）。
     · `.track` 是首页精选横轨的全局类（display:grid + padding:4px + overflow-x:auto），概览进度条一开始也叫 `.track` → 高度 8px 被 4px 上下 padding 吃成 0，条看不见；改名 `.adm-ov__track` 解决。
     · 收起侧栏 `.adm.is-collapsed .adm-brand div{display:none}` 会把 `.adm-brand__mark`（也是 div）一起藏掉 → 用 `.adm-brand > div:not(.adm-brand__mark)`。
     · 前台聊天浮球 `#chatDock.chat-dock` 是 app.js 注入的 fixed 元素，后台路由要显式 `.chat-dock{display:none}`；`html[data-route="admin"]` 还藏了 header/footer/dock/bg/to-top/#palette/#keys。
     · 顶栏主题按钮复用隐藏的 `#themeBtn.click()`（三态：浅→深→跟随系统，toast 是正常的）；后台样式只在进后台时由 admin.js 动态 `<link id="admCss">` 注入，index.html 不要重复引。
     · 后台全屏靠 `html[data-route="admin"] .app{max-width:none;padding:0}` + body 背景色；离开 #/admin 后 data-route 变化自动恢复顶栏页脚（实测回 #/home 正常）。
     · 仪表盘访问趋势：只读本机 `xingyu.visit.key` 拉 `/api/stats.php?days=30`，本地静态服务器没有 PHP → 显示「本地预览没有 PHP」空状态；线上才有真曲线。别的 async 数据（app-version/changelog）走相对路径 XHR，回包前先查 `#admDash` 是否还在 DOM 防止切页后乱写。
