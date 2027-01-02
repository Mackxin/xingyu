# 壹号栈 · 长期记忆

零依赖静态 SPA（hash 路由 + 原生 JS）。站点 **v244**，App **2.9.43（code 84）**，站名「壹号栈」。
主域 `http://yihaozhan.bond/`（仅 http；旧 .xyz 仅兼容）。Pages `mackxin.github.io/xingyu/`（301 到主域）。
App 仓 `Mackxin/yihaozhan-app`；**仓库公开**。**动代码前先读** `GOTCHAS-SITE.md`（179）/ `GOTCHAS-APP.md`（170）。

## 红线

- localStorage key 一律 `xingyu.*`；后台口令 `xingyu`；本机目录仍叫「星屿」；SW 前缀 `yihaozhan-`。
- 对外地址只写 `.bond`（gen-app-json `ASSET_BASE`、canonical/og、app.js isOwnUrl、`~/.xy-ftp`）。
- App `Repo.URL` 指 Pages，**永远别改**；`Repo.sources()` = 镜像 → Pages → raw → jsDelivr。

## 内容与发布

内容只在 `content/site.json` → 烘 `site-data/nav/feed.js`（懒加载，SITE 77）。**覆盖 json ≠ 网站变**；
后台改的是草稿 `xingyu.draft.v1`（SITE 74）。`content/` 三处 SKIP 挡镜像。
发布：`python3 tools/sync.py --msg "…"`（仅 `--all` 全量，其余每批 ≤3 个 `--files`，SITE 144）→ `verify-ftp.py`
≥2 趟 + sha256 → 核线上。FTP 失败会删文件、常 425 → `retry-put.py`；文件会消失，先全量 verify。
发版：`?v=NN` 与 `sw.js VERSION` 同步 +1 → puppeteer（`~/.cache/puppeteer/chrome/mac_arm-*/`）→ sync → verify。

## 主题（v220）

偏好 `xingyu.theme.v1` = light|dark|auto；`data-theme` 只写 light/dark，auto 按系统折算；
`SITE_DEFAULT` 由 build-content 按 `site.themeDefault` 烘焙（SITE 145）。
**工具页切主题必须同写 `data-theme` 与 `data-xy-theme`**（SITE 149），5 页头脚本同逻辑、兜底 `light`。

## 访客统计（v219-223）

`api/hit.php` 像素 + `api/stats.php`（头 `X-Visit-Key`）+ 后台「📈 访问」。主机 PHP 5.2.17（`array()`）。
数据 `api/visits/YYYY-MM-DD.tsv`（ts/路径/来源/设备/指纹）；不种 cookie、不存 IP、同人同页 30min 冷却、bot/热链跳过。
来源靠前端 `r`；sw.js 放行 `*.php`（v242 起也放行 `*.xml`）；`api/visits/` 挡上传；verify 排除 `*.php`。
密码哈希只在服务器 `api/visit-key.php`（gitignore；`tools/set-visit-key.py`，备份 `.workbuddy/secrets/`）；
缺文件 503、错密码 403；verify 有门禁。看板：今天/近 N 天、时段/星期、最近 20 次、中文页名、
来源叠柱、每个工具页人数（`assets/js/tools-visit.js` 自报 `/tools/<slug>`，SITE 146-148）。

## 聊天室（v196+）

`#/chat`、`#/chat/LOBBY`、`#/chat/<房间码>`，手写 MQTT over WS（`chat.js` 懒加载），房间码即 topic、无存储、retain=0。
桌面浮窗 360×560 + 胶囊保活（v205）；手机与 App 走整页。App `ChatHub`+`ChatOverlay`，**改协议两端一起改**。

## 站点架构

`site.json → build-content → site-data.js → gen-app-json → api/app.json`；认 `window.SITE_DATA`/`XY_CONFIG`。
配置归一化白名单（改默认值升 `CFG_VER`）。后台 `TABS`+`TAB_GROUPS` 都填。`note/music/todo.js` 在 app.js 之前。

## App

`/Volumes/1T宝盘/workbuddy/yihaozhan-app`；Kotlin 1.9.24 + Compose BOM 2024.10.01 + AGP 8.5.2 / **Gradle 8.9 别升** /
compileSdk 34 / minSdk 26。构建：JAVA_HOME=openjdk@17 `./gradlew :app:assembleRelease --offline`（后台跑）。
加页签改 `TABS`+`Prefs.LAST_TAB`+`DEFAULT_ORDER`；每帧传 lambda（APP 102）。**导航密度/外观改前先问小宝**。
发版：升 code → 构建 → 装机验 → 双仓 push → `publish-app.js` → `gen-app-json` → sync → `gh release create`（资产 `xinhub.apk`）。

## 拐点与环境

- v238 后台「上线完成」弹窗日志框加高（运行态 min(46vh,320px)、结束态 min(54vh,400px)、移动 300px）+ 卡片加宽 462→560px，完成态日志多带行（slice -160）。
- v237 本地草稿带烘焙指纹 `rev`（`site-data.js`，nav+feed+posts sha1 前 10；草稿 `snap` 对不上 / 无 snap 老草稿自动清掉）→ 修「本地预览被旧草稿 `xingyu.draft.v1` 盖住、看不到线上新分享」；`loadPack` 的 `&b=` 改用 `rev` 防同日内容更新被 SW 缓存。
- v236 今日要闻宽屏两列 + 条数可选 15/20/30（默认 30；60s 固定 15 条，多出用 Horizon 多 entry 去重补到 cnt，`xingyu.news.cnt` 记偏好，语音按显示列表）；App 2.9.38(79) 同款 + SharedPreferences `newsCnt` + 宽屏 ≥600dp 两列（BoxWithConstraints 的 else 分支要包 Column，不然条目叠一块）。
- v235 今日新闻去掉「历史上的今天」（小宝：不需要）：网页删 hist 模块与 `#newsHist`、`.news-grid` 改单栏满宽，App 删 `HistData/parseHist/loadHist/item(hist)`，导航描述改「今日要闻 · 15 家热榜 · AI 速递」（content/site.json + build-content 重烘 + app.js ensureNewsEntry）；`api/news.php` 未动；
- v234 今日新闻接入 Horizon AI 每日速递（thysrael.github.io/Horizon，MIT，第 15 源）：网页 `news.js` 的 `hz` 源与 App `hz = true` 直接拉 GitHub Pages 的 `feed-zh.xml`（Atom，CORS `*`，不走 `api/news.php`）；第 0 个 entry 的 date + content HTML 拆成 `{date, news:[{title, link, source}]}`（h2=分类、h3=标题/链接/⭐x/10、紧跟 p 的来源时间），卡片头「2026-12-25 · 精选 8 条」；`.githooks/pre-commit` 自动重烘 app.json、Actions 自动重烘 bot 的提交会让 sync push 被拒（merge 后重压 app.json.gz 即可）；- v233 今日新闻热榜接入 WhatsHot（whatshot.top，MIT）6 源：财联社电报/36氪/GitHub 日榜/稀土掘金/V2EX/哔哩哔哩，共 14 源可多选（App 2.9.35 同步）；`api/news.php?ws=<id>` 白名单转发 RSS（`boardKey=type%3Dxxx`），**主机老 OpenSSL 只能 TLS1.0，直连 api.whatshot.top 失败就退 rss2json（`&count=30`）**，10 分钟缓存；前端 ws 源超时 16 秒且无直连兜底；rss2json pubDate 是 UTC 串要在 PHP 转 RFC822；v232 今日新闻升级：播报音量控制（网页 0~100% 滑块默认 80%，`utterance.volume`；App 30/50/70/100% 胶囊默认 70%，`KEY_PARAM_VOLUME`，只改朗读不动系统音量，改音量/语速从当前段 `queueParts` 重排）+ 后台播放（网页 `#newsVoice` 挂 body、`leave()` 不停，带「📰 新闻」回页按钮；App `Speaker` 提到 `AppRoot` 全局 + `MiniNewsBar` 底栏上方迷你条）+ 热榜 8 源多选同看（baidu/weibo/douyin/zhihu/toutiao/tieba/itnews/hacker，各一卡，`api/news.php` 扩 10 key + 429 重试 1.2s；bili/rednote/ai-news 上游坏已剔除）；v231 今日新闻语音播报（网页 Web Speech API：页头播报要闻 + 每条小喇叭 + 底部条暂停/语速/停止 + 当前条高亮；App 2.9.33 用现有 Speaker 整篇/单条朗读 + VoiceChips 语速定时）；v230 后台「我的空间 · 总览模块」统一配置空间模块顺序/显隐（`site.spaceWidgets` → `space.js` 网页总览 + `gen-app-json` 透传 `space.widgets` + App `SpaceScreen` 本机可覆盖），App 空间对齐网页端 8 页签（总览/收集箱/笔记/创作/待办/剪藏/时间线/标签，`SpaceTabs.kt` + `Clips.kt` + `TimelineStore.kt`），快速记录第一、卡片间距 12dp，启动可停在空间；v229 空间日期卡时钟到秒（`hms`）+ 每日一句（`DAILY_HINTS` 45 句按天取模，跨零点换）；新增「今日新闻」`#/news`（`assets/js/news.js` + `api/news.php` 同源转发 10 分钟临时缓存，60s API 的每日要闻/历史上的今天/百度+微博+抖音热榜，内存态不落盘；入口在导航「万物归一」+ `ensureNewsEntry` 补位 + 命令面板）；v228 个人空间铺满屏幕 + 总览 4 列 Bento（quick 占 2 列，预设补满尾行）+ 页签数字角标 + 顶栏前移空间入口（`#spaceBtn` 六颗键）+ 后台「顶栏显示」可逐颗隐藏聊天/足迹/空间/刷新（`showTopChat/Foot/Space/Refresh`）；v227 网页 2.0-a~d 个人空间 `#/space`（IndexedDB 数据层/备份/统一搜索/发布前检查）；App 2.9.29(70) 3.0 本地私人数据（Room `space_items` v7/图片分享/快速记录/快捷记录组件/自动备份/同步接口预留）。v226 分享缩略图/广告图点击放大（复用 `.xy-zoom` 浮层，捕获阶段拦 `<a>` 跳转）；v225 分享置顶 + 卡片缩略图 + 分享页顶部广告条（`site.ad`，后台「广告」；图片烘焙外置 `assets/feed` / `assets/ad`）；v224 电池页主题；v223 工具统计；v222 看板；v221 密码；v220 主题三态；v219 统计；v218 .bond；v217-212 骰子+抽烟；v211 聊天室。更早见日志/GOTCHAS。
- bash `grep` 常空 → 用 Grep 或 python；curl 加 `--noproxy '*'`。puppeteer DOM 过 evaluate 变 `{}`（SITE 114）。
- GitHub 直连时通时断；`git config --local http.proxy http://127.0.0.1:7897`（用完 unset）。模拟器 `fmmusic` 会被抢前台。自杀后台任务 = exit 143。



- v239 后台/脚本：sync.py `-h/--help` 只打用法；`tools/rebake.sh` 统一 pre-commit 与 rebake.yml 烘焙（build-content→gen-app-json→gen-feed→gzip，两次连跑 md5 相同）；build-content rev 不变沿用 builtAt、gen-app-json site.since 取 builtAt；gen-feed 默认 `http://yihaozhan.bond/`；manifest theme_color 浅色 #e8ecf7 + shortcuts news/space；hit.php 认 yihaozhan.xyz、不信 XFF；stats.php 清 180 天前 tsv；删 `._*` 残留。**verify 不核 php**，改 php 后必须 curl 真身；本机 GitHub push/gh 走 Clash `http://127.0.0.1:7897`（大写小写代理变量都要设）。
- v240：旧域名 yihaozhan.xyz 从站点代码/脚本/README 全清（app.js isOwnUrl、hit.php 白名单、两个 import 脚本、README）；App 仓迁移 shim 未动。**改任何 php 后 sync 完都要 curl 真身**——这轮 hit.php 就被漏成 404，deploy-ftp 单传恢复。

- v241→v242 热摸爽（remoshuang.com）接入今日新闻第 16 源并改走自建镜像：`api/news.php?rm=all` 读同目录 `remoshuang.xml`（GitHub Actions 每 10 分钟拉源头经 FTP 传到主机，`tools/remoshuang-mirror.py`，secrets `XY_FTP_HOST/USER/PASS`）；网页 `news.js` 失败时直读 `api/remoshuang.xml` 再退 rss2json；App 2.9.41 直连 `api/remoshuang.xml` → 源站 feed → rss2json。**坑**：主机老 TLS 连不上 remoshuang HTTPS、直连 http 拿到 CDN 旧缓存、rss2json 按 IP 限额常 429、jsDelivr @分支 按 commit 缓存很久 purge 也不刷；主机只能读本地文件最稳。

- v243 今日新闻 60s 全源过期（12-26）→ 官方 60s.viki.moe 被 Cloudflare 挡主机 IP（403 Just a moment），`api/news.php` 加 `$NEWS_HOSTS` 依次试 `60s.zellon.top`、`60s.okbaike.com`、官方（见 SITE 176；公共实例来自 docs.60s-api.viki.moe/7306811m0）。
- App 2.9.42(83)：聊天室整页重做（AuroraBackground + 玻璃 rLg 顶栏卡 + 渐变气泡 XY_INK + 药丸输入条 + 药丸收起态；`ChatOverlay` 移到根级 Box，删 chatZoom）。
- v244 今日新闻：10 分钟 TTL 过期**真的整套重拉**（旧 ensure 只刷 state.at 不清数据、10 分钟后再也不拉）+ 页内每 60s 自检、visibilitychange 回前台 ≥1 分钟重拉（见 SITE 177）。
- **后台 v2 仪表盘**：分支 `feat/admin-dashboard`（本地预览，未合并）；新样式 `assets/css/admin-v2.css` 仅后台路由注入，默认 tab 改 `dash`，旧面板全部保留（见 2027-01-02 日志 / SITE 179）。
- App 2.9.43(84)：今日新闻同修（热榜头改整行卡片 + 16 源 FlowRow 全显、文案补热摸爽、60s 系源串行 + 超时 30s/45s、**base 固定 http://yihaozhan.bond** 不再用 lastBase、页内/ON_RESUME 自动重拉；见 APP 170）。
