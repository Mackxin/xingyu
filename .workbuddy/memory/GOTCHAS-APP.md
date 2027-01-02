# App：踩过的坑（Compose / 验证姿势）

- **`TagChip(t) { … }` 尾随 lambda 落到最后一个参数**（那是 `active: Boolean`）→ 必须写 `TagChip(t, onClick = { … })`。
- **`Icons.AutoMirrored.Rounded.List` 不能别名 import 后直接写别名**（它是扩展属性，得写 `Icons.AutoMirrored.Rounded.X`，只 import 图标本身）。
- **普通函数不能当 Compose 状态**：`fun posCount()` 在 `clearPositions()` 之后界面不刷新 → 改成 `var posCount by mutableStateOf(...)`。
- **系统安装器的确认按钮位置会变**：弹窗里「去安装」被点空过一次（弹窗内容长度不同，位置跟着变）→ 一律 `uiautomator dump` 读 bounds。
- **`InstallSuccess` 出现 ≠ 版本变了**：先 `pm list packages --show-versioncode | grep yihaozhan` 看 versionCode，别信窗口焦点。
- **覆盖安装同 versionCode 要 `adb install -r -d`**。
- **模拟器 Wi-Fi 连不上**（`cmd wifi connect-network AndroidWifi owe` 也失败）时，自更新会被「只在 Wi-Fi 下下载」挡住 → 设置里关掉那条开关再测；顺便验证开关真的有效。
- **`onWifi()` 的坑**：只认 WIFI/ETHERNET 会把开 VPN 的人挡掉（系统报 `TRANSPORT_VPN`）。
- **装不上 / 反复回「允许安装未知应用」页**：用 `adb shell appops set xyz.yihaozhan.app REQUEST_INSTALL_PACKAGES allow` 直接授权，比手点开关可靠（开关的 checkable 是整行，点右侧小圆点没反应）。
- **卸载重装会清空 `shared_prefs`**：底栏顺序/启动页/开关全回默认（所以降级测自更新后 tab 位置会变，别按旧坐标点）。

## 页头 / 统计卡：照抄站点手机版（1.9）

站点 `.page-head` 在 390px 视口下的规格，App 的 `PageHeader` 一一对应：

| 站点 | App |
|---|---|
| `.eyebrow` 12px / 字距 .22em / `--text-mute` / `::before` 22×1 渐变线 | `Eyebrow()`：22dp×1dp `pal.grad()` + 8dp + 12sp 字距 0.22em |
| `h1` 30px / 800 / 行高 1.7 / `-.02em` / margin-top 14 | `Text` 30.sp / 51.sp / ExtraBold / (-0.02).em，上留 14dp |
| `p` 15px / 行高 1.7 / `--text-dim` / 上留 14 | 15.sp / 25.sp / `pal.dim`，上留 14dp，**左右只留 20dp**（按 56dp 收窄会挤成三四行） |
| `.page-head__side` margin-top 16 + 居中 | `side` 槽 + 16dp |
| `margin-bottom:20px` | 整块下留白 20dp |

- **说明段里的 `<b>`** = 文案写 `**50**`，`markBold()` 转 AnnotatedString（正文色 + Bold）。别为这个上整块 Markdown 解析。
- **`StatBox` 照 `.head-stat`**：等宽三栏、`padding 14/12`、圆角 14、底是蓝紫青 13/10/8% 极淡渐变 + `0x297C9CFF` 描边、数字 21sp、说明 11.5sp **行高要写 19sp**（站点 span 走正文 1.7，不写卡片会矮一截）。
- **浅色主题数字退回实色 `pal.inkA1`**：渐变最浅那段压白玻璃只有 ~2:1。站点同一条规则在 `html[data-theme="light"] .head-stat b`。
- **`if (active) pal.grad() else pal.glass` 编译不过**：Brush 和 Color 的共同父类是 `Any`，两个 `Modifier.background` 重载都匹配不上 → 分支写进 `Modifier.then(...)`。
- 页头 API：`PageHeader(title, subtitle, meta, eyebrow, onSettings, leading, onTitleClick, side)`；`side` 放统计卡（`StatRow{}`）或「`NavMeta` + `HeadPill`」。导航页把「共 N 个站点 · M 个分类」和展开折叠胶囊都塞进 `side`，搜索时才在下面另起「找到 N 个」一行；收藏页的两颗切换胶囊也走 `HeadPill`。

## 其它

- **三条硬坑**：① `AndroidView` 里别给原生 View 设 `layoutParams`（铺满 ComposeView 盖掉顶栏，语义树看起来完全正常）；② WebView `onPageFinished` 必须手动 `progress = 1f`（错误页不回调 100）；③ Manifest 必须 `usesCleartextTraffic="true"`（站点里 http 老链接否则全打不开）。
- **Compose 坑**：`var x by mutableStateOf … private set` 自动生成 `setX` → 自定义 setter 叫 `updateX`；深色下没写 color 的 Text 是纯黑 → `YiTheme` 里 `LocalContentColor provides pal.text`；`animate(initialValue, targetValue)` 参数别写反；抽屉开着按返回会退 App → `BackHandler(enabled = drawer.isOpen)`；编辑时误删 `import ...FlowRow` / 函数头会报 `Unresolved reference` / `Unexpected tokens`。
- **性能**：极光背景烘 1/4 分辨率位图再拉伸，别每帧现算全屏径向渐变。
- **验证姿势**（模拟器 `emulator-5554` / AVD `fmmusic`，1080×2400 / 420dpi）：**点按钮别按截图比例换算**（`sips -Z 700` 是长边 700 → 比例 3.43），一律先 `uiautomator dump` 读 bounds 再 `input tap` 中心点。`adb install -r`（降级加 `-d`）→ `pm clear` 冷启 → `svc wifi/data disable` 离线（常起不来，要 `cmd connectivity airplane-mode enable/disable` 切一次）→ `cmd uimode night yes/no` 深浅色 → `dumpsys window | grep mCurrentFocus` 确认外链/安装器真跳了。**开关状态别靠看截图**，读 `checkable=true` 节点的 `checked`/`enabled`（「允许安装未知应用」的 checkable 是**整行**不是右边小开关）；读真实偏好 `run-as xyz.yihaozhan.app cat /data/data/xyz.yihaozhan.app/shared_prefs/*.xml`；性能 `dumpsys gfxinfo`（只看趋势）。模拟器用 `run_in_background` 起。
- **App 发版（完整链路）**：升 versionCode/versionName → `assembleRelease` → 装机器验 → `git commit && git push`（App 仓）→ `node tools/publish-app.js --apk <release apk> --notes "..."`（站点仓）+ commit & push → 轮询线上 `api/app-version.json` 与 `api/app.apk` 的 `content-length` 是否与本地一致 → 用旧的 `git show <旧commit>:api/app.apk` 取出旧包 `adb install -r -d` 降级、启动让它自更新跑一遍 → `gh release create vX.Y xinhub.apk`（**asset 名要 `xinhub.apk`**，2026-11-23 起统一；GitHub 不支持给 asset 改名，改已有的得先传新的再 `gh release delete-asset <tag> app.apk --yes`。`gh` 在 `~/.local/bin`，`--notes` 里别用反引号）。
- 未做：App 里没有灵感随记/稍后读（本机私有数据，`app.json` 故意不含）。

## 顶栏：照抄站点 header（2.0）

站点 `.header` 在 390px 视口下的规格 → App `ui/TopBar.kt`：

| 站点 | App |
|---|---|
| `.header` sticky / `padding:10px 16px` / 总高 124 | `TopBar` 放在 pager **之上**（不在页里），`padding(start/end 16, top 10, bottom 14)` |
| `.header__inner` 26 圆角 / `padding:7px 8px 7px 12px` / `--glass` | 同款，`clip(RoundedCornerShape(26.dp)).background(pal.glass)` |
| `.brand__mark` 38×38 / 圆角 12 / 内嵌 SVG 渐变字「栈」22px/800 | `Text("栈", brush = pal.gradText(56f), 17sp, ExtraBold)` |
| `#brandName` 16.5px / 700 / 字距 .06em | 同款（`letterSpacing = 0.06.em`） |
| `header__actions` 里 3 颗 `.icon-btn` 38×38 / 圆角 12 | `TopAction`：38dp / 圆角 12 / `pal.glassHi`，间距 8dp |
| `.header__row` `flex:1 1 100%; order:9; gap:10px` | 玻璃卡内第二行 `Row(spacedBy(10.dp))` |
| `.header__search` 40 高 / 99 圆角 / 占位「搜全站：站点、分类、分享、文章…」 | `SearchPill`，`weight(1f)` |
| `.hcat` 40 高 / 左右 13 / 13px / emoji + 名称 + 箭头 | `FilterPill`，导航页 🗂、分享/文章页 🏷 |

- **下留 14dp 不是 10**：站点 header 之后 `.app` 还有 20px 上内边距，App 里没有这层，补在 TopBar 底部，页头才不会贴着顶栏。
- 三颗键对应站点：✨ `headerLinks` 自定义快捷（本站配的是灵感随记 `#/idea`，App 里交给 WebView 打开）、🕐 稍后读（App 跳到「收藏」页签，没有未读角标）、🌙/☀ 主题（跟设置里的三选一共用 `prefs.theme`）。
- **搜索层与列表页必须是同一套匹配**：站点 `hdrRender` 站点组直接调 `searchLinks()`，所以「看全部 N 个」跳过去分毫不差；App 里 `buildGroups` 的站点谓词要和 `LinksScreen` 完全一致。站点 `matchLink` 的 hay 是「站名 + 描述 + **分类名** + 网址」，漏掉分类名就会 58 vs 39。
- **常驻筛选 + 搜索词会叠加**：从搜索「看全部」跳转时按目标页清掉 `feedTag/postTag/navCat`，否则数字对不上（59 变 8 那种）。
- **底部选择面板**：`heightIn(max=420.dp)` + `verticalScroll` 时最后一行必被切一半 → 叠 20dp「透明→`pal.bgSoft`」渐隐，`scroll.maxValue - scroll.value > 0` 才显示，滚到底自动撤。
- 面板/搜索层都用 `Dialog(usePlatformDefaultWidth = false)` + 自绘遮罩，别用 `ModalBottomSheet`（Material3 1.2 里它默认带 drag handle 与自己的圆角，对不上站点）。

## 页头跟着列表滚 / 灵感随记 / 自定义入口（2.1）

- **页头别放 Column 里**：`Column { PageHeader(); LazyColumn() }` 等于把页头钉死。想让页头跟着走，就把它做成 LazyColumn 的**第一个 item**。代价是外面列表已经有 `contentPadding` 20dp，页头里的说明段和 `StatRow` 会变成 40 —— 所以 `PageHeader` / `StatRow` 都带 `inset: Dp = 20.dp`，进列表时传 `0.dp`。
- **空态也要 item 化**：原来 `if (list.isEmpty()) EmptyState() else LazyColumn{}` 在改成一个列表后要写成 `item(key="empty")`，否则空态出现时页头也跟着消失。
- **灵感随记**（`ui/IdeaScreen.kt`）：数据在 `Local.ideas`（`SharedPreferences` 的 `ideas` 键，JSON 列表），**不进 app.json、不参与同步**。`#标签` 用 `Regex("(?<![^\\s])#[^\\s#]{1,20}")` 从正文现抠，渲染前先剔掉（不然行首 `#设计` 被 Markdown 当标题）。就地编辑保存时**时间不动**（跟站点一致）。
- **顶栏自定义入口**：站点 `cfg.customLinks`（后台「自定义链接」，最多 5）→ `tools/gen-app-json.js` 输出 `links`（站内路由保留 `#/xxx`，站外补全网址）→ `AppPayload.links` → `TopBar` 循环渲染。品牌 `widthIn(max=150.dp)`，链接段 `weight(1f)` + `horizontalScroll` + `spacedBy(6.dp, Alignment.End)`，只有一颗时也贴着右边两颗固定键。
- **pager 的 key 别直接下标**：`key = { visible[it] }` 在底栏藏/换序时可能拿到越界下标（`IndexOutOfBoundsException`，表现为「设置里关掉一个标签就闪退」）→ `visible.getOrElse(i) { -1 }`，内容里也用 `getOrElse`。
- **模拟器没有 Wi-Fi**：`svc wifi enable` 也连不上 AP，`dumpsys connectivity` 只有 `eth0` 的 CELLULAR。所以测自更新前必须去设置把「只在 Wi-Fi 下下载」关掉，否则一律停在「等连上 Wi-Fi 再下」。
- **`adb shell input text` 打不了中文**（`NullPointerException: Attempt to get length of null array`）；空格写 `%s`；`#` 别写 `%23`（会当字面量敲进去）。验标签用 `input text 'second%sone%s#design'`。

## 压测「多颗自定义入口」的正确姿势（2.1 收尾）

- **想造多条 links 别去后台点**：直接改站点仓 `api/app.json` 顶层的 `links`（`[{icon,name,url}, …]`），再把 App 的 `data/Repo.kt` 里 `URL` 临时指到 `http://10.0.2.2:8321/api/app.json`（模拟器访问宿主），本地 `python3 -m http.server 8321` 起站。装 debug 就能看到顶栏多颗。
- **压测结论**：三条（✨ 灵感随记 / 🕐 稍后读 / 📮 关于）在 1080 宽下排得下，不挤品牌名、不截断；未知站内路由（如 `#/about`）会落到内置浏览器，符合设计。
- **压测完必须回退三件事**：① `git restore` `Repo.kt`（URL 回 `https://mackxin.github.io/xingyu/api/app.json`）；② 站点仓 `git restore --staged --worktree api/app.json`；③ 装完正式包后 `adb shell pm clear xyz.yihaozhan.app` —— **不清就会继续用 filesDir 里缓存的旧 app.json**，顶栏还是压测那几条，会误判「回退没生效」。
- **别被 `stats.links` 骗**：`app.json` 里 `stats.links` 是「站点共 2078 条网址」的整数计数，不是自定义入口数组；顶栏读的是**顶层 `links`**。

## 2.2 踩的 Compose 坑（BOM 2024.06.00 → Compose 1.6.8）

- **`graphicsLayer{}` 的导入是 `androidx.compose.ui.graphics.graphicsLayer`**，不是 `androidx.compose.ui.draw.graphicsLayer`（后者不存在，→ 连带 `alpha/scaleX/scaleY` 全 Unresolved，报错却指在很后面，绕半天）。
- **`Modifier.scale()` 别从 `androidx.compose.ui.graphics.scale` 导**（那是 `Canvas.scale`，receiver 不匹配）。
- **入场动效别用 `composed{}`**：直接写 `@Composable fun Modifier.enterFade(durationMs=280): Modifier { val a = remember{ Animatable(0f) }; LaunchedEffect(Unit){ a.animateTo(1f, tween(...)) }; return this.graphicsLayer { alpha = a.value } }`。`@Composable` 修饰符函数能直接 `Modifier.x().enterFade()`；`enterPop` 同理加 `scaleX/scaleY = 0.96f + 0.04f*p.value`。弹层（`AlertDialog`）M3 自带缩放淡入，无需额外套。
- **`LazyItemScope.animateItem()` 在 1.6.8 没有**（1.7+ 才加）；`animateItemPlacement()` 有但要 `@OptIn(ExperimentalFoundationApi)`，本项目把实验 API 当 **error**（`This foundation API is experimental...` 直接挂编译）。想给列表项做动效先别硬上，或给 `IdeaScreen` 加 `@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)`。
- **`KeyEvent.key` / `.type` 取不到**（编译报 Unresolved）→ 统一改用 **`ev.nativeKeyEvent`**：`nk.action == android.view.KeyEvent.ACTION_DOWN`、`nk.keyCode == KEYCODE_ENTER/ESCAPE`、`nk.isCtrlPressed || nk.isMetaPressed`。`isCtrlPressed`(Compose 扩展)反而能解析，别混。
- **同包顶层函数别重名**：`Common.kt` 已有 public `fmtChars(Int): Pair<String,String>`，`IdeaScreen.kt` 再写一个 private 同名同签名 = 重复定义报错。
- **导出二选一**：`导出` 别直接 `exportAndShare("json")`，先弹 `AlertDialog`（JSON / Markdown），否则 `.md` 分支永远走不到。
- **模拟器离线种子**：`adb push api/app.json /data/local/tmp/app.json` → `run-as xyz.yihaozhan.app sh -c 'mkdir -p files && cat /data/local/tmp/app.json > files/app.json'`，冷启动即读缓存出内容（「正在同步内容」只是 `data==null&&booting` 初帧，cache 读到就消失）。
- **坐标**：底部导航在 y≈2242（2330 会落到系统导航区）；`input text` 空格用 `%s`（否则只进第一个词）；输入框能 dump 成 `android.widget.EditText` 拿 bounds 精准点；`uiautomator dump` + python 解析 bounds 比肉眼估坐标准。

## v2.3 新踩的（2026-10-31）

- **`@Composable fun Modifier.xxx()` 在别的包用要单独 import**：`enterRise` / `enterFade` 是 `xyz.yihaozhan.app.ui` 的顶层扩展，`MainActivity`（`xyz.yihaozhan.app`）里不加 `import xyz.yihaozhan.app.ui.enterRise` 就是 **Unresolved reference**（同包才自动可见，注意不是同包）。
- **浮动按钮别只用 `pal.bgSoft`**：它跟页面底色几乎同色，浅色主题下截图里只剩一个箭头、看不出有按钮。要 `pal.glass` + `BorderStroke(1.dp, pal.glassHi)`（`border` 和 `BorderStroke` 两个 import 都要）。
- **`AnimatedVisibility` + `derivedStateOf` 做「滚过才出现的按钮」**：`derivedStateOf { listState.firstVisibleItemIndex > threshold }` 包一层，避免每帧重组；`LazyListState` 必须由列表传进来（`rememberLazyListState()` 在页面里建，别忘了给 `LazyColumn(state = ...)`）。
- **`Column` 里想「整块不画」可以直接 `Spacer(...); return`**（`@Composable` 函数中途 return 合法）。但记得补一点顶隙，否则页面标题会贴住状态栏。
- **布局对齐要跟着显隐开关一起改**：`Arrangement.spacedBy(6.dp, Alignment.End)` 在「左边那块被关掉」时会把几颗键全甩到右边，改 `Alignment.Start`。这类「默认假定的邻居存在」的写法，只要加了显隐开关就得回头看一遍。
- **`picker` 类面板高度别写死**：`heightIn(max = 420.dp)` 在 50 个分类面前必定要滚；`(screenHeightDp * 0.82f).dp` 一屏铺开。
- **底栏 / 一排 N 项的宽度一律算**：写死 `64.dp` 时 6 项必被裁。`(屏幕宽 − 边距 − 内边距 − 间距×(n−1)) / n` 再 `coerceIn(38.dp, maxItemW)`。

## v2.4 新踩的（2026-10-31）

- **`jump()`/`goTab()` 对「被隐藏的 tab」是静默空操作**：`visible.indexOf(id) < 0` 直接返回，用户看到的就是「点了没反应」。任何跳页入口（顶栏 🕐、首页快捷卡、自定义入口）都要走 `jump`，所以修在 `jump` 里最省：先 `setTabHidden(id,false)` + Toast，再用 `pendingTab` + `LaunchedEffect(pendingTab, visible)` 翻页 —— **不能立刻 `scrollToPage`**，pager 的 pageCount 还是旧值，新区间外的下标会被夹回原位。
- **「设置」必须常驻**：`Prefs.SETTINGS_TAB`；`setTabHidden` 直接 return、`canHide` 返回 false、`init {}` 里做一次性修复（老用户的隐藏配置）。凡是「唯一入口」类的东西（设置、主页）都要有这类兜底。
- **release 包 `run-as` 不通**（`package not debuggable`）：想灌 prefs 只能对 debug 包做，release 只能验正常运行。
- 模拟器可能被别的 App 抢前台（测到一半跳出个「一句话」记账 App）：每次 `input tap` 前先 `am start -n xyz.yihaozhan.app/.MainActivity`，或 `dumpsys activity activities | grep topResumed` 确认。

## v2.5 踩坑（2026-11-01）

- **加页签要改三处**：`TABS` + `Prefs.LAST_TAB` + `DEFAULT_ORDER`。只加 `TABS` 时新页签不出现（`tabsInOrder` 的补位循环 `for (i in 0..LAST_TAB)` 跑不到 6）。
- `Icons.Rounded.Insights` 不存在（这个 compose 版本没有）→ `Icons.Rounded.History`。挑图标先在 `material-icons-extended` 里确认。
- **`clickable` 和 `detectTapGestures` 抢指针**：要长按就别再挂 `clickable`，同一个 `Modifier` 里二选一（`CardBox` 现在按有没有 `onLongPress` 分支）。
- 阅读页 `contentPadding.bottom` 必须 ≥ 76dp，否则右下两颗浮动圆（回顶/目录）压住底部导航卡。
- 主题：`YiTheme(dark, cfg)` 要在 `AuroraBackground` 外层，`viewModel()` 必须提到更外层 —— 不然先画一帧内置配色再跳成站点配色（能看见闪一下）。
- `rememberPagerState(initialPage=…)` 只在创建时看 `initialPage`；靠 `LaunchedEffect(currentPage)` 把页码同步回 `openPost`，别指望改 `openPost` 能让 pager 跳页。
- 一次性指令（`segHint`）要在用掉后回调清空，否则每次重组都把人拽回那一段。
- 端上验证要在**断网**状态下做：App 启动会拉线上 `app.json` 覆盖本地缓存，线上没推时你灌进去的新字段会「凭空消失」。

## v2.6 踩坑

1. **删底栏页签**：改 `TABS` + `Prefs.LAST_TAB` 之外，`when (curId)` 里那条 `6 -> FootprintScreen(...)` 也要删。漏了会报 `No value passed for parameter 'onOpenUrl'`，看着像函数签名问题，其实是残留分支还按老参数调。
2. `roundToInt()` 要 `import kotlin.math.roundToInt`（MainActivity 原来只有 `kotlinx.coroutines.launch`）。
3. 内置页常驻底栏之后，页面自己的列表 `fillMaxSize()` 会被 `Column` 撑成「无限高」而顶掉返回行 —— 改成 `Modifier.fillMaxWidth().weight(1f)`。
4. release 包不是 debuggable，`run-as` 一律失败，没法往 `files/app.json` 灌本地数据；验证「改了 app.json 的样子」只能先 push 到线上再让 App 拉，或者用 debug 包。
5. `run-as` 灌文件别用 `adb exec-out run-as … sh -c 'cat > f' < local`（会被 SIGTERM 掐、落地 0 字节）；用 `adb push local /data/local/tmp/x` + `run-as … sh -c 'cat /data/local/tmp/x > files/x'`。
6. `LazyVerticalGrid` 里用 `items(count, key = { items[it].id })` 就够了，不用额外 import `grid.items`（List 版才要）。
7. `PickerSheet` 从 `FlowRow` 改网格后，原来那套 `rememberScrollState` + 底部渐隐遮罩要一起删，否则 `scroll.maxValue` 永远是 0、遮罩不显示也不报错（静默失效）。
8. 底栏高亮有**两套形状**：`showIcons` 为 true 才按位置切角，false 时是整颗 99dp 胶囊 —— 改这块别忘了两个分支都要看一眼（小宝明确要两种样式并存）。
9. **顶栏品牌块只剩站名**（2.6.3）：删掉那颗 38dp 渐变「栈」方块后，`Row` 的 `padding(4.dp)` 别顺手删 —— 那是唯一的点按热区，删了「点站名」只有字宽，手指按不准。
10. `rememberEndToggle` 在 `ui/Common.kt`，`MainActivity` 是**具名导入**（`import xyz.yihaozhan.app.ui.rememberEndToggle`），不是 `ui.*`；漏了报 `Unresolved reference`，改签名时会误以为是 `listState` 传错。
11. 同一个「到底/回顶」要挂两处时（顶栏品牌 + 首页大标题），`LazyListState` 必须**提到共同祖先持有**（`AppRoot` 里 `val homeList = rememberLazyListState()`），各页自己 `remember` 会拿到两个不同实例，关掉的那个滚不动。
12. 品牌默认值跟站点联动：App 顶栏的「点站名」完全依赖 `app.json` 的 `top.brand`。改站点 `showTopBrand` 默认值要**同时**升 `CFG_VER` 并在 `Store.get()` 里 `delete ls.showTopBrand`，否则老浏览器的 config 缓存会把品牌一直关着，App 顶栏就剩空白（点无可点）。
13. **删一个 composable 调用别把 `}` 一起删**：`Box { LazyColumn{...}; BackToTopFab(...) }` 的尾巴是「`}` + fab + `}`」，按 `fab + }` 整段替换会把 Box 的括号也吃掉。症状不是「缺括号」，而是往后几十个函数集体变成 local function（`Modifier 'private' is not applicable to 'local function'` + 一堆 `Unresolved reference`）。查法：脚本按行累加 `{`/`}`，看末尾深度是否为 0、顶层 `fun` 声明时深度是否为 0。
14. **一个页面可能有第二套回顶按钮**：`LinksScreen` 自己有颗 `RoundBtn`（`farDown` 控制），不在 `BackToTopFab` 之列。删统一圆钮时要全局搜 `VerticalAlignTop` / `RoundBtn`，别只看 `BackToTopFab`。阅读页那组「回顶 + 目录」要留（无底栏无顶栏品牌）。
15. **跨页签的「到底/回顶」必须把 `LazyListState` 提到 `AppRoot`**：6 条 state + `listForTab` 映射 + `toggleEnd(scope, state)`（普通函数，不是 `@Composable`）。`toggleEnd` 开头 `total <= 0` 直接 return，否则页面还没测量时会滚空。
16. **离线模拟器想验 release 包**：先装 debug → `run-as` 灌 `files/app.json` → `adb install -r` 覆盖 release（release 用 debug 签名，数据保留）。`-http-proxy` 不会写进 `settings global http_proxy`，手动设 `10.0.2.2:PORT` 也不通，别在这上面耗。

## v2.6.5 踩坑（2026-11-02）

17. **`Dialog` 里的输入框会被软键盘整个盖住**：`DialogProperties(usePlatformDefaultWidth = false)` 的底部抽屉，键盘一弹就整块沉到键盘后面（打字时看不到筛出来的结果）。修法三件套：`decorFitsSystemWindows = false`（否则 Compose 拿不到 insets）+ 抽屉外面套一层 `BoxWithConstraints` 加 `windowInsetsPadding(WindowInsets.navigationBars.union(WindowInsets.ime).only(WindowInsetsSides.Bottom))` + 里面的网格从 `heightIn(max = 0.82×screenHeightDp)` 改成 `weight(1f, fill = false)`（用 `maxHeight * 0.84f` 限制抽屉本身），否则弹键盘后抽屉顶出屏幕、标题和输入框全被挤没。
18. **`onPick` 只改状态不会关面板**：`PickerSheet(onPick = set)` 里 `set` 只是个赋值 lambda，选完面板还支在那儿，用户得再点「完成」。站点是「选中即关」，要对齐就得 `onPick = { v -> set(v); picker = PICK_NONE }`。
19. **全站搜索的 `query` 是全局 state**：`onClose` 不清它的话，退回去的列表还按上次的关键词筛着，页面上又没有清除入口 —— 只剩一个「找到 0 个」的空态，看着像数据丢了。`onClose` 和 `onOpenUrl` 都要 `query = ""`。
20. **带键盘的截图坐标每次都要重 dump**：面板高度跟着 inch 变化，同一个筛框在无键盘时是 `[145,626][994,752]`、有键盘时就不是这个值；`uiautomator dump` 抓不到 Compose `BasicTextField` 的占位符文字（`/筛分类/` 为 false）是 dump 的局限，不是没渲染。
21. **`BoxWithConstraints` 的 `maxHeight` 是算高度上限的唯一干净办法**：`LocalConfiguration.current.screenHeightDp` 拿的是整屏，键盘占了 1/3 之后完全不准；想按「键盘之上还剩多少」限高就只能在 `BoxWithConstraints` 里乘系数。

## v2.6.6 踩坑（2026-11-02）

22. **整屏面板别用 `Dialog`**：Compose 的 Dialog 另开 window，那个窗口**只铺到状态栏下沿** ——
    状态栏那一条露出的是「底下的页面 + 弹窗遮罩」。深色主题黑压压看不出来，浅色主题就是一道
    灰带（浅底 `#e8ecf7` 实测变 `#585a63`），而且弹窗窗口接管状态栏外观后，时间和电量变成
    白字搁浅底上。死路清单（都试过，都没用）：`decorFitsSystemWindows = false`、
    `window.setDimAmount(0f)`（灰带没了图标仍白）、在弹窗窗口和 Activity 窗口都设
    `isAppearanceLightStatusBars`、以及延迟 260ms 再补一遍。
    正解：`AppRoot` 里 `Box(Modifier.fillMaxSize()) { Scaffold(...); if (x) Overlay() }`，
    浮层用普通 `Box` + 自带 `BackHandler`。状态栏交给 Activity 的 `Theme.kt` 一处管。
    `CardMenu` 那种底部动作条仍用 Dialog（遮罩是刻意的）。
23. **`BackHandler` 换成浮层后必须自己补**：Dialog 原来替我们吃返回键；改成叠层后不补一个
    就是「按返回直接退出 App」。浮层在组合树里比主 BackHandler 后组合，enabled 时优先生效。
24. **中文衬线肉眼验不出来**：中文字形全角等宽，`FontFamily.Default` 与 `Serif` 的换行位置
    一模一样。验法：同一段正文裁**同一块像素区域**比 md5（`ffmpeg -vf crop=W:H:X:Y`），
    不同才算生效。另外注意：`NotoSerifCJK-Regular.ttc` 在 `/system/etc/fonts.xml` 里是
    `fallbackFor="serif"` 注册的，所以 `FontFamily.Serif` 对中文**是**有效的 ——
    别因为「看起来差不多」就误判成空转。
25. **点设置里的 Segment 容易落空**：设置页是长列表，页签来回切后滚动位置会变，
    上一屏量到的坐标这回可能落到别的开关上。改一档就要 `uiautomator dump` 重取坐标，
    改完再截图确认对勾落在哪一档 —— 这一轮就因为「以为切到无衬线、其实两次都是衬线」，
    多绕了半小时。
26. **release 包没有 `run-as`**（`package not debuggable`）：要灌 `files/app.json` 或改 SP，
    得先装 debug；release 只能靠 `adb install -r` 沿用 debug 留下的数据 —— 同包名同签名，
    `-r` 覆盖后 `files/`、`shared_prefs/` 都还在，所以先 debug 灌好数据再覆盖 release 是可行的。
27. **`BoxWithConstraints` 反算行高**：整屏面板要「多少项都不滚」，就别写死列数 ——
    `for (c in 3..9) { rows = ceil(total/c); h = (maxHeight - gap*(rows-1)) / rows;
    if (h >= minCell) { 用它; break } }`，格高封顶（52dp）避免项少时格子被拉成条。
    末行不满要垫 `Spacer(Modifier.weight(1f))`，否则剩下的格子会被等分拉宽。
28. **`ACTION_SEND` 接收方一定要 `launchMode="singleTask"` + `onNewIntent`**：不设的话分享时
    系统会另起一个实例，收下内容的是新那一份、旧那份还在后台，用户看着像「分享成功了但没反应」。
    另外处理完**必须把 `intent.action` 抹成 null**（并 `setIntent`）：进程被回收后系统会拿同一个
    Intent 重建 Activity，不抹就会把同一条分享重复收一遍。
29. **`setOnUtteranceProgressListener` 的 onDone 是按 utterance 来的**：分段朗读（长文要切句，
    `TextToSpeech.getMaxSpeechInputLength()` 上限 4000 字）时，中间几段念完不能把「正在念」置 false ——
    只认自己记下的**最后一段 id**。回调在 binder 线程，改 Compose 状态要 `Handler(mainLooper).post`。
    还有：`TextToSpeech` 的初始化回调可能早于字段赋值，语言设置（`setLanguage`）放到**第一次 speak** 里做。
30. **`if (cond) Color else Brush` 塞进 `.background()` 编不过**：两者共同父类是 `Any`，
    两个 `background` 重载都匹配不上（报 "None of the following functions can be called"）。
    写成 `.then(if (cond) Modifier.background(color) else Modifier.background(brush))`。
31. **`res/layout` 里同一个 View 不能有两个 `android:text`**：aapt2 报
    `AttributeNSNotUnique ... TextView&text`。用脚本批量往布局里插文字属性时最容易撞上，
    插之前先确认那个属性不存在（或者直接改它的值）。
32. **模拟器上「加桌面小组件」没法自动化**：Launcher3 要求真实的按住-拖动事件序列，
    `input swipe`/`input draganddrop` 都只会让列表滚动，小组件拖不出来。能自动验的只有：
    `dumpsys appwidget | grep 包名` 里出现 `ProviderId{... xyz.yihaozhan.app/xyz.yihaozhan.app.Widget}`
    （说明 Receiver 与 meta-data 都被系统解析了），以及小组件列表里出现条目和 `description` 文案。
    真正的渲染只能真机手动加一次看。
33. **没有 `previewLayout` 的小组件在列表里是一块白板**：只显示 app 图标 + 名字，
    `android:previewLayout`（API 31+）指一个写死示例文字的布局，列表里才能看出长什么样。
34. **系统分享面板点目标要按「文字/图标那块」的 bounds**：整行的 clickable 容器在
    `uiautomator dump` 里没有 text，dump 出来的 bounds 只有图标+名字那 120px 宽，
    按整行中心点会落空（看着像「点了没反应」）。
35. **模拟器可能没网**：这轮验证站点巡检时 24 个站点全「连不上」，`adb shell ping 223.5.5.5`
    直接 `Network is unreachable` —— 是环境没网，不是探测逻辑错。判「代码对不对」之前先 ping 一下。
36. **整屏面板 = 浮层，不是 Dialog**：`PickerSheet` / `SearchOverlay` 是普通 `Box` 叠层，挂在
    `AppRoot` 的 `Box(Modifier.fillMaxSize())` 里、和 `Scaffold` 平级，各自带 `BackHandler`。
    套回 `Dialog` 就会出现状态栏灰带 + 浅底白字。
37. **面板行高是算出来的**：`BoxWithConstraints` → 3..9 列逐个试 → `(maxHeight - gap*(rows-1))/rows`，
    `minCell = 30.dp`、封顶 `52.dp`，装不下才退回可滚网格。加分类/标签不用调这里。
38. **`homeBlockList` 的空串语义**：`homeBlocks == ""` 表示「全开」；用户动过开关后存的是**开着的 key 列表**。
    写回必须是 `if (saved.isEmpty()) keys else saved`，写成 `saved + keys.filterNot{...}` 会把关掉的项补回来。
39. **外部分享只收 `text/plain`，且先落 `Local.inbox`（待整理）**，绝不直接建成随记 —— 分享那一刻人还在别的 App。
40. **`BootAction(page, url)` 是 Activity ↔ Compose 的唯一信道**：`onNewIntent`/冷启动 intent 放
    `MainActivity.hook`（`mutableStateOf`），`AppRoot` 里 `LaunchedEffect` 取走**立即置空**。新增页面加个 `when(b.page)` 分支即可。
41. **阅读页不能套 `SelectionContainer`**（和长按手势抢事件）：长按 = 整段摘录，动作条是应用内叠层自带 `BackHandler`，
    底部必须 `.navigationBarsPadding()`。
42. **小组件用原生 `AppWidgetProvider` + `RemoteViews`**（Glance 会多带一套 compose-runtime）；
    数据读 `Repo.loadCacheSync()`（BroadcastReceiver 没地方挂协程）；App 拉到新内容后 `Widget.refresh(ctx)`。
43. **备份 JSON 导入是合并不覆盖**，设置项要 `JSONObject.get` 保留原类型（`optString` 会把 Boolean/Int 变 String，导入即崩）。
44. **网页里 `<input type=file>` 点了没反应 = 没实现 `WebChromeClient.onShowFileChooser`**（无报错无日志）。
    套路：`ValueCallback<Array<Uri>>` 存 state → `rememberLauncherForActivityResult` 起 `params.createIntent()`
    （失败退回 `ACTION_OPEN_DOCUMENT`）→ 回调 `cb.onReceiveValue(uris)` 后**置空**。同时要 `mediaPlaybackRequiresUserGesture = false`。
45. **Kotlin 坑**：`Array(c.count){}`（`c` 是 `ClipData`）编不过，`count(...)` 被解析成函数；先 `val clip = data.clipData` 再 `Array(clip.itemCount){}`。
46. **`continue` 不能在 `forEachIndexed` lambda 里**；`background(if (…) Color else Brush)` 编不过（共同父类 Any）→ 用 `Modifier.then(...)`。
47. **`MediaPlayer` 必须设 `USAGE_MEDIA` + `CONTENT_TYPE_MUSIC`**，否则通知栏不当媒体、锁屏不显示。
48. **后台 Thread 里 `Toast.makeText` 直接崩**（`Can't toast on a thread that has not called Looper.prepare()`），
    回调一律 `Handler(mainLooper).post { }`。编译期完全看不出来，只有真机点一次才暴露。
49. **ID3v2.3 的帧长度是普通 32 位大端，不是 syncsafe**（只有标签头 10 字节的总长度是 syncsafe，v2.4 才全 syncsafe）。
    按 syncsafe 读 v2.3 会把歌词从中间截断，表现是歌词面板只显示「[0」。判版本用 `b[3]`。
50. **`"全部 $tracks.size"` 这种写法插的是整个 list 的 toString**（`$tracks` 后面 `.size` 变成字面量），
    UI 上会显示一整段 `[Track(id=..., title=...)]`。凡是 `$xxx.yyy` 一律写 `${xxx.yyy}`。
51. **LazyColumn `items(...)` 里别在 lambda 里捕获外部 list 当队列**：切了筛选条件但 item 没重组时，
    点歌会拿到**上一次重组的旧列表**（表现：从歌单里点歌，播完接着放全库）。
    改成点击那一刻现算：`val q = lib.lists.firstOrNull { it.id == tab }?.let { lib.listTracks(it) } ?: lib.tracks`。
52. **`Pill(text, active, onLong = null, onClick)` 的参数顺序有讲究**：尾随 lambda 绑的是**最后一个**参数，
    onClick 排在 onLong 前面就会报「No value passed for parameter 'onClick'」。带默认值的可选回调一律放前。
53. **整屏浮层的背景别用 `pal.bg.copy(alpha = 0.98f)`**：实测整页会透出背后的卡片和列表（看着像残影），
    换纯 `pal.bg` 就干净。想让底栏也让位得用浮层挂在 Scaffold 外面（本页没做，底栏留着是可接受的折中）。
54. **想验「本机文件写没写对」可以 `adb root`**（`sdk_gphone64_arm64` 这个镜像允许），
    之后 `adb shell ls/cat /data/data/<包名>/files/...` 能直接看。release 包不可 debug，`run-as` 没用。
    临时改 `app.json` 模拟「站点上没有这篇」来验快照兜底时，改完记得 `chown u0_a194:u0_a194` + `chmod 600` 还回去，
    否则 App 读写不了那个文件（push 上去的默认是 root 所有）。
55. **`Repo.URL` 这一行永远别改、别删**。已经装在别人手机上的旧 APK 里写死的就是它，
    换了地址等于旧版从此拿不到内容。想换快源只能走「自定义镜像」（`prefs.dataMirror`，排在候选第一位）。
56. **数据源是排队试的**：镜像 → Pages → `raw.githubusercontent.com` → `cdn.jsdelivr.net`。
    每个源 `fetchOne` 都要带 `?t=当前毫秒` + `Cache-Control: no-cache`，否则 jsDelivr / raw 会回 CDN 旧副本，
    表现是「明明更新了 App 还是旧内容」。失败原因落 `Repo.lastError`（`hostOf(u) + 异常`），设置页能一眼看出卡在谁身上。
57. **`ViewModel` 活着的时候 `boot()` 不会再跑** —— 这就是「放后台一天再打开还是旧内容」的根因。
    补法：`AppRoot` 里 `LifecycleEventObserver` 盯 `ON_RESUME` 调 `vm.onForeground()`，内部 60 秒节流。
58. **旧版本能读新数据的前提是 `AppPayload` 每个字段都有默认值**（`schema=1`、空列表、`top=TopCfg()`…）。
    所以新增字段对老 App 无害、老 App 也能解新 JSON。改这个数据类时**不要**去掉已有默认值。
    实测：清数据后降级装 2.7.0（`adb install -r -d`），冷启动立刻弹「新版本 v2.7.1」并显示新版说明 —— 老版本照样拿到最新。
59. **adb 点击坐标别靠肉眼看截图估**，用 `adb shell uiautomator dump` 拿 `bounds="[x1,y1][x2,y2]"` 再点。
    截图有时会连着几帧 md5 完全相同（`screencap` 拿的是缓存帧），**以 dump 出来的文本为准**。
    Compose 的文字在 `text=`、图标在 `content-desc=`。
60. **模拟器状态栏是 12 小时制且不带 AM/PM**：看到「11:26」而 `adb shell date` 是 `23:26` 不是 bug，
    别去改时间格式化代码（`M 月 d 日 HH:mm` 本来就是对的）。
61. **`adb reverse tcp:PORT` 和 `10.0.2.2:PORT` 在这个 `sdk_gphone64_arm64` 镜像上都连不通宿主机**
    （前者 `unexpected end of stream`，后者 `Failed to connect`，而宿主机 `curl 127.0.0.1` 是 200）。
    要验「多源能不能兜底」，直接把真实 CDN（jsDelivr）填进自定义数据源，别跟本地 http.server 死磕。
62. **每次发完版要手动清一次 jsDelivr 缓存**：`curl "https://purge.jsdelivr.net/gh/Mackxin/xingyu@main/api/app.json"`
    （返回 `"status":"finished"` 即好，几秒后生效）。不清的话那个源会继续吐几小时前的旧 `build`，
    实测刚 push 完 jsDelivr 还是上一版；`?t=` 参数破不了它的 CDN 缓存，只有 purge 能。
63. **App 独占的页面（摘录本 / 站点巡检这种）绝对别写进 `api/app.json` 的 cats**：
    站点上没有对应页面，老版本 App 会把它当普通网址塞进 WebView，打开就是站点 404 —— 给旧版挖坑。
    正确做法：在 `ui/Screens.kt` 里按分类 id 注入（`withAppPages()` / `MINE_CAT_ID = "bk-mine"`），
    url 用 `app://xxx` 前缀（不是能打开的网址），由 `MainActivity` 的 `open()` 认领成内置页；
    这类条目**不要**走 `visit()`（会记进「最近打开」），也**不要**给收藏/标失效的长按菜单。
64. **在文件里插新函数时小心把 `@OptIn(...)` 挤掉**：Compose 的 `ExperimentalLayoutApi`（FlowRow）在本项目是
    error 级。如果在 `@OptIn(...)` 行和 `fun XXX(` 之间插代码，注解会挂到新插的 `const`/`fun` 上，
    编译直接报一堆「The API of this layout is experimental」而看不出是注解跑偏了。插在**上一个函数之后**、
    `@OptIn` 之前，或紧跟 `@Composable` 的前面。
65. **「默认用哪个数据源」是独立开关**（`Prefs.preferMirror`），不能只看地址填没填：
    地址要留着（平时 GitHub、偶尔切镜像很常见），所以 `Repo.sources(mirror, preferMirror)` 里
    `preferMirror = false` 时把镜像**整个跳过**。老用户默认 `preferMirror = dataMirror 非空`，跟 2.7.1 行为对齐。
66. **拖动排序的通用套路**（底栏排序 / 首页板块都是这一套，加第三处照抄）：
    `detectDragGesturesAfterLongPress` + 固定行高 `rowH` → `step = rowH.toPx()`；
    每帧 `dragDy += delta.y`，越过 `step * 0.6f` 就 `moveXxx(key, ±1)` 并 `dragDy -= step`（抵消一格）；
    行上用 `zIndex(if (dragging) 2f else 0f)` + `offset { IntOffset(0, dragDy.roundToInt()) }` 跟手。
    `pointerInput(key)` 只绑 key，别绑 list 长度 —— 换位后手势会断。
    **列表必须按真实顺序画**（首页板块因此拆成「开着的在上、关掉的在下」两段），
    否则拖动时眼睛看到的落点和实际顺序对不上。
67. **模拟器里模拟长按拖动要用 `input motionevent` 序列**，`input swipe` 是快速滑动，触发不了 long-press drag：
    `DOWN x y` → `sleep 1.0` → 连续几次 `MOVE x y`（每次挪 40~60px）→ `UP x y`。
    一次手势通常只换 1~2 格（注入的 MOVE 事件会被合并），想挪远就多拖几次。
68. **拖动排序「卡」的真正原因不是手势，是每挪一格就写盘 + 全网重组**。
    正确姿势：拖动中只改 `remember { mutableStateListOf(...) }`，`onDragEnd` 才 `commit()` 写一次
    SharedPreferences；同时**每行用 `key(k)` 包住** —— 不包的话换位后 Compose 按「位置」认人，
    手势会被挂到别的行上，表现是「飘、跳、拖不到想要的位置」。
    另外 `prefs.homeBlockList` / `tabsInOrder` 都是 getter（每次 split 字符串），拖动循环里别每帧调它，
    改用本地 list 的 index。
69. **更新包断点续传**：`Range: bytes=<已有长度>-`，`resp.code == 206` 才用追加模式写；
    回 200（不支持 Range）必须**先删残包再从头写**，否则文件会变成「半截 + 全量」；
    回 416 说明残包跟服务端对不上，删了重来。残包别在失败时删掉 —— 那是下次续传的本钱。
    GitHub Pages 实测支持 Range（206 + `content-range: bytes 1000000-1579660/1579661`）。
70. **测续传不必真去断网**：造一个 `head -c <40%> real.apk > part.apk` 推到
    `/data/data/<包名>/cache/update.apk`（`adb root` + `chown <uid>:<uid>` + `chmod 600`），
    检查更新时就会显示「上次下到 39%」并给「继续下载」。要让它有更新可下，装一个
    **同代码但 versionCode 故意低一位**的临时包（改 build.gradle 构建后 `git checkout` 还原），
    全程不碰线上版本号。验证点：抓中间帧看到从断点往上涨（如 61%）、最终字节数 == 线上 APK 大小。

## 2.7.5 数据源（镜像）

71. **镜像不能和 Pages 一起竞速**。实测：Pages 开了 gzip（161 KB），虚拟主机没压缩（484 KB），
    竞速结果是 Pages 先回来 —— 界面显示「来自 mackxin.github.io」，用户以为镜像没配成功。
    正确策略：`preferMirror` 为真且地址非空 → **只问镜像**，失败才去 GitHub 那边竞速。
72. **镜像单独一个 `mirrorClient`（connect 4 / read 6 / call 8）**。用通用的 12 秒 client，
    虚拟主机挂掉时用户要干等 12 秒才回落，看着就是卡死。
73. **`UpdateRepo` 的 `VERSION_URL` / `APK_URL` 原来只从 `Repo.URL` 派生 → 更新包永远走 GitHub。**
    改成 `versionUrls()/apkUrls()` = `Repo.sources(...).map { Repo.derive(it, "app.apk") }`。
    注意 `Repo.derive` 只是 `replace("app.json", fileName)`，所以镜像目录结构必须和站点一致。
74. **换源下载必须先删残包**。不同站点上的 `app.apk` 未必是同一个构建，206 追加会拼出
    一个大小对得上、装不上的坏包。`downloadFrom(resume = idx == 0)` 就是干这个的。
75. **`versionCode == 0` 当作「这不是版本清单」**。镜像没摆文件时 IIS 会返回一张 404 HTML，
    `XYJson` 严格模式下会抛，但宽松时可能解成全 0 —— 加个 `takeIf { it.versionCode > 0 }` 兜住。
76. 测试更新链路：`git show <旧commit>:api/app.apk > /tmp/app-old.apk` + `adb install -r -d` 装旧版。
    但**旧版代码不认镜像**，所以验证镜像下载得反过来做 —— 装新版 + 临时把镜像的
    `app-version.json` 的 code 调高（比如 33），看到「新版本 v2.7.6-test」就证明清单来自镜像，
    点下载计时（镜像 ~9 秒 / Pages ~24 秒）。**测完务必改回真值。**

## 2.7.6 链接级底栏 / 镜像自测 / 浮动胶囊

77. **App 里点「随手记」打开的是站点首页，不是笔记页** —— 第一反应别去改 WebView。
    真凶是 WebView 里的 Service Worker：`sw.js` 的导航请求是「网络优先，断网回落缓存」，
    只要有一次网络失败就会把**旧 index.html** 缓存下来；旧 HTML 里没有新脚本、
    也没有新路由，于是 `#/note` 落回首页，而地址栏还是 `#/note`，看着像 App 吞了片段。
    排查顺序：① `curl index.html | grep note.js` 看线上有没有新脚本；② 无痕浏览器开
    `#/note`（无 SW 缓存）；③ 最后 `adb shell pm clear xyz.yihaozhan.app` 再进一次。
    实测清数据后立刻正常 —— **不是代码问题，别乱加 cache-bust**。

78. **「链接级底栏」是 url → dock 的查表**（`dockByUrl`），所以**两条链接指向同一个 URL 会互相覆盖**
    （后遍历到的赢）。做端到端测试时两条链接必须用不同 URL（`?dock=on` / `?dock=off`），
    否则会得出「两条都不显示底栏」的假结论，白查半天。

79. 验证底栏显隐时，看**屏幕最底下那一排 App 标签栏**。站点自己有 dock（首页/导航/分享/文章），
    截图里它就在上面一行，很容易误判成「底栏还在」。

80. 设置里「测一下」报体积**不能用 `String.length`**：中文按 UTF-16 数代码单元，会虚报
    （354 KB vs 真实 476 KB）。要从 `response.body.bytes()` 拿 `size`。

81. **`Icons.Rounded.Toc` / `KeyboardArrowUp` 都在 material-icons-extended 里**，
    依赖已经在（`androidx.compose.material:material-icons-extended`），不用加。

82. 阅读页浮动胶囊：外框（`clip` + `background(pal.glass)` + `border(pal.outline)`）放在外层 `Row`，
    每一格只是可点的 `FloatSlot`（46×42），中间用 1×18 的细线分隔。
    **深色下必须加那道 `border`** —— `pal.glass`(#0C0E18) 和背景(#05060B) 只差一点点，
    没描边整个胶囊会糊在背景里。

## 模拟器 / adb 杂项（省时间的几条）

83. `adb shell input text` **不支持中文**（`NullPointerException: length of null array`）。
    要输中文就改用英文/数字探路，或者干脆换成 URL 片段去搜索。
84. 清空输入框：`adb shell input keycombination 113 29`（Ctrl+A）再 `keyevent KEYCODE_DEL`。
    连按几十次 `KEYCODE_DEL` 既慢又不够（长地址要 40+ 次）。
85. 新建的 AVD 有时**没有默认路由**（`ip route` 只有 `10.0.0.0/8`，`ping` 报 Network is unreachable）：
    `adb root` → `adb shell ip route add default via 10.0.2.2 dev eth0`。
    通了之后 `10.0.2.2:端口` 可以直连本机服务 —— 拿它做「镜像 + dock + 数据同步」的端到端测试最省事。
86. 模拟器要用 `run_in_background` 起成**常驻任务**；`nohup ... &` 会随命令结束被带走（白等 4 分钟）。
87. 长按拖动排序要用 `input motionevent DOWN / MOVE… / UP`（中间 sleep 1 秒让长按成立）；
    `input swipe` 会立刻开始移动，`detectDragGesturesAfterLongPress` 根本触发不了。
88. **Compose 里 `TagChip("全部", active = true) { ... }` 编译不过**（Too many arguments）。
    `Common.kt` 的 `TagChip(text, onClick, active)` 里 **onClick 排在 active 前面**，
    尾随 lambda 会认「最后一个参数」= active（Boolean），于是报多了一个参数。
    要么 `TagChip("全部", onClick = {...}, active = ...)`，要么按位置写 `TagChip("全部", {...}, true)`。
    `HeadPill(text, active, onClick)` 正好相反（onClick 在最后），别记混。
89. **横向滚动 Row（`horizontalScroll`）里塞 `Spacer(Modifier.weight(1f))` 会算不出宽度** ——
    滚动容器给子项的是无限宽，weight 没有可分的余量。要「左边一组胶囊、右边一个动作」，
    就把它拆成上下两行，或者别用滚动容器。
90. **WebView 的 localStorage 按 origin 隔离，读它要先把文档的 origin 顶成目标站点**：
    ```kotlin
    wv.loadDataWithBaseURL("https://mackxin.github.io/xingyu/", "<html></html>", "text/html", "utf-8", null)
    // onPageFinished 之后
    wv.evaluateJavascript("localStorage.getItem('ssj.notes.v2')") { v -> ... }
    ```
    不加载真实页面，所以又快又不花流量。`evaluateJavascript` 回来的是 **JSON 字面量**
    （`null` / `""` / `"\"[…]\""`），必须 `JSONTokener(v).nextValue() as? String` 解一层。
    建 WebView 要用**传进来的 Activity context**，`applicationContext` 在个别机型上会因为拿不到主题而崩。
91. **把网页版数据搬进原生页，条件要写死成「本地为空 + 只搬一次」**：
    `if (notes.isNotEmpty()) return; if (sp.getBoolean("migrated", false)) return`，
    搬完立刻置 `migrated = true`。否则用户后面在原生页删掉笔记，下次启动又被网页那份覆盖回来。
92. **`isMinifyEnabled = true` 的 release 包必须单独装一遍验证序列化**：
    debug 跑通不代表 release 跑通（R8 会裁 kotlinx.serialization 的边角）。
    至少验「读存量 + 写新条 + 强杀重启后还在」三件事，别只看 debug 截图就发版。
93. **下拉刷新在真机上「一点反应都没有」，两个真因叠在一起**（2.7.8 踩的）：
    ① 只靠 `pointerInput { detectVerticalDragGestures }` 兜底不行 —— 列表一开始滚就会把拖动事件消费掉，
       `change.isConsumed` 为真，兜底层整个跳过；
    ② **Android 12+ 的 stretch overscroll** 在列表到顶后把剩下的拖动**自己吃干**，
       `NestedScrollConnection.onPostScroll` 的 `available.y` 永远是 0。
    两处都要改，缺一个都没反应：
    ```kotlin
    // ① 在 onPostScroll 里接「子列表消费完的剩余量」，并且要「说我吃掉了」，否则列表会同时回弹
    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
        if (available.y > 0f && !currentRefreshing) {
            pull = (pull + available.y * 0.55f).coerceAtMost(threshold * 1.55f)
            return Offset(0f, available.y)
        }
        return Offset.Zero
    }
    // ② 关掉拉伸回弹（要 @OptIn(ExperimentalFoundationApi::class)）
    CompositionLocalProvider(LocalOverscrollConfiguration provides null) { content() }
    ```
94. **`LaunchedEffect(key)` 里别写「显示提示 → 清 key → delay → 收回」四步**：
    `clearNote()` 把 key 变回 null 会让 `LaunchedEffect` **立刻取消重启**，里面的 `delay(2200)`
    跟着一起取消，提示胶囊就永远收不回去。拆成两条：一条只负责 `tip = n; clearNote()`，
    另一条 `LaunchedEffect(tip)` 只负责倒计时把 `tip` 清空。
95. **虚拟主机（IIS 共享版）不给开 gzip，就在旁边摆一份 `.gz` 自己解**：
    `gzip.compress(data, compresslevel=9, mtime=0)`（**`mtime=0` 必须写**，否则每次压出来字节不同，git 天天报改动）。
    App 侧要**认 gzip 魔数**（`0x1f 0x8b`）而不是只看 `Content-Encoding` —— OkHttp 的自动解压只认响应头，
    而「文件本身是 gz」服务器只会给 `application/gzip`。
    `probe()`（测一下）必须和真正取数走同一条路径，否则报告的是 480 KB 那份的耗时，跟实际体验对不上。
96. **`Row` 里塞「一段统计文字 + 两颗胶囊」在窄屏 + 大字体会被压成只剩一个字**（真机 `font_scale 1.3` 下
    「共 2079 个站点 · 50 个分类」只剩一个「全」）。换 `FlowRow`（`ExperimentalLayoutApi`）自己换行。
    同理：格子里「名字 + 数字」要让数字紧贴名字，用 `Modifier.weight(1f, fill = false)` ——
    普通的 `weight(1f)` 会把名字撑满整格，数字被推到最右边。
97. **提示胶囊 / 悬浮条钉在 `Alignment.TopCenter` 时必须加 `statusBarsPadding()`**：
    只写 `padding(top = 10.dp)` 的话（`enableEdgeToEdge` 下窗口是铺满的）胶囊正好压在状态栏那一层，
    电量、时钟、通知图标全糊在字上（小宝 2.8.0 的真机截图就是这毛病）。
    顺序是 `Modifier.align(...).statusBarsPadding().padding(top = 8.dp)`。
98. **「下拉刷新说『已经是最新的了』但内容还是旧的」先怀疑 Pages 的 CDN 延迟，别怀疑代码**：
    `git push` 之后 `curl ...?t=<时间戳>` 已经是新 `build`，但 App 里拉一次仍然
    `fresh.build == before` → 走到「已经是最新的了」分支（说明拿到的是旧文件、不是失败）。
    GitHub Pages 的 Fastly 边缘要几分钟才换。**验证要等 5~10 分钟**，或者干脆 `am force-stop` 重启 App 再拉。
    判断方法：设置 →「版本更新」里那行「共 N 版 · 最新 x.y.z」一旦变了，就说明数据真的换上了。

99. **刷新指示器搬进顶栏（2.8.1）要三处一起改，少一处就不显示**：
    `PullRefresh` 加 `onPull: (Float) -> Unit`，内部 `LaunchedEffect(pull) { onPull((pull / threshold).coerceIn(0f, 1f)) }`；
    `MainActivity` 收在 `var pullProgress by remember { mutableFloatStateOf(0f) }`（注意是 `mutableFloatStateOf`，
    别用 `mutableStateOf`，否则每次重组都装箱）；`TopBar` 签名加 `pullProgress / refreshing / refreshTip` 三个值。
    `SearchPill` 要开一个 `tail: @Composable RowScope.() -> Unit` 尾巴槽，里面那句占位文字的 `Modifier`
    **必须是 `weight(1f, fill = false)`** —— 写成 `weight(1f)` 会把尾巴顶出搜索框右边（看不见但确实画了）。
    指示器本体是 16dp `Canvas`：拖动时画 `300° * progress` 的弧，松手 `infiniteRepeatable(tween(820, LinearEasing))` 转，
    出结果显示 `✓/⚠️ + 文案`（`⚠️` 判定靠 `tip.contains("连不上") || tip.contains("失败")`）。

100. **「这一页不要下拉刷新」不能只用 `enabled = false` 盖住指示器** —— 手势和 `LocalOverscrollConfiguration`
    还在，页面照样能被拖出橡皮筋，只是没反馈，比不关更奇怪。正确做法是在挂 `nestedScroll` / `pointerInput`
    **之前** `if (!enabled) { Box(...) { content() }; return }`，把内容直接铺出去、什么都不挂。
    判断「当前是哪一页」要用 **tab id**：`visible.getOrElse(pager.currentPage) { 0 } != 4`。
    别拿 `pager.currentPage` 下标去比 —— 底部页签在设置里可以关掉/换序，下标和 id 根本不是一回事（设置页 id 是 4）。

101. **手势 Modifier 千万不要按状态增删**（2.8.2 的真机卡死，教训最贵的一条）。
    症状：手指从「导航」滑向「设置」，界面停在两页各占半屏、怎么划都不动，只能杀进程；
    截图里底栏高亮胶囊正好骑在两格中间。
    根因链：`enabled`（设置页不做下拉刷新）是按 pager 当前页算的 → 手指一松、pager 刚要起 fling 时
    这个值翻面 → `val gestures = if (enabled) Modifier.nestedScroll(...) else Modifier` 把 nestedScroll
    从父链上摘掉 → **fling 的协程被取消** → 停在偏移 0.55 再也不动。
    更早的写法 `if (!enabled) { Box { content() }; return }` 更糟：整棵子树重建。
    ✅ 正解：`nestedScroll` + `pointerInput` **永远挂着**，`enabled` 用 `rememberUpdatedState` 持有，
    只在 `onPreScroll` / `onPostScroll` / `onPreFling` / 拖动回调内部 `if (!currentEnabled) return`。
    Modifier 链恒定，pager 的滚动和 fling 全程不受影响。
    判断加在 `settle()` 里也要，否则关掉的页面松手还会弹一下。

102. **`pager.currentPage + currentPageOffsetFraction` / 下拉进度这类「每帧都变」的值，
    不要在 AppRoot 里读出来再往下传**。读了就等于把整个 AppRoot（含 HorizontalPager）绑在每帧重组上，
    滑页发涩、回弹动画容易被别的重组打断。传 **lambda**（`remember(pager) { { … } }` 保证引用稳定），
    让真正用它的那个 composable（`BottomDock` / `TopBar.RefreshTail`）自己读，重组范围就收在那一小块。
    同理：`LaunchedEffect(pull) { onPull(...) }` 每帧都要 取消+重启一个协程，换成 `SideEffect` 就够。

103. **迷你音乐条放进 `Scaffold` 的 bottomBar，不要做成浮层**（2.8.3）。
    浮层要自己跟底栏、系统导航栏各自算 offset，页面一多就对不上；放进
    `bottomBar = { Column { MiniMusicBar(); BottomDock() } }` 后，它的高度自动进内容区 padding，
    任何页面都不会盖住正文最后一行（阅读页也不需要额外留白）。
    ⚠️ **底栏会让位**（阅读页 `dockInReader=false`、网页预览且该链接关了底栏），那时迷你条就是最底下那个元素，
    必须自己 `navigationBarsPadding()`——否则系统手势条那条白杠直接画在条身上（实测截图里正压在「本地音乐」字上）。
    这个 inset 要加在 **`.padding(...)` 和 `.height(52.dp)` 之前**：
    `Modifier.fillMaxWidth().then(if (navPad) Modifier.navigationBarsPadding() else Modifier).padding(...).height(52.dp)`；
    写在 height 之后会把 52dp 压扁。判断用和底栏同一个 `dockOn`，别各写一份。
    点条身回音乐页：`when` 里 `webUrl` / `openPost` / `ideaOpen` / `noteOpen` 等整屏浮层排得比 `musicOpen` 前，
    只置 `musicOpen = true` 是看不见的 —— 先清掉它们（`openMusicPage` lambda），再置。

104. **全局播放器状态（`MusicPlay.cur` / `playing`）要在 `MiniMusicBar` 内部读**。
    在 `AppRoot` 里读再往下传，等于每次暂停/换歌都让整棵树（含 pager）重组一次 —— 和 GOTCHAS 102 同一条道理。
    迷你条自己读自己重组，外面只负责「放不放它进来」（`!musicOpen`）。
    收起动画那 180ms 里 `cur` 已经是 null，要 `var last by remember { … }; if (cur != null) last = cur`
    留一份上一首，否则条会先变空再消失。


105. **LazyColumn 的 `spacedBy` 会把「逐行画的竖线」切成一段一段**（2.9 待办页踩的）。
    待办列表每行自己画一段竖线（首行从圆心起、末行到圆心止），拼起来才是一根贯穿整组的线。
    但 `verticalArrangement = spacedBy(8.dp)` 在行与行之间留了 8dp 空白 —— 那段没人画，
    线就变成「点—空—点—空」。**别想着把线画出边界**：行上套了 `.clip(RoundedCornerShape(14.dp))`
    （为了点整行的水波纹），超出的部分会被裁掉。
    正解：**把一组的所有行塞进同一个 `item { Column { … } }`**，行与行直接贴住，线自然连上；
    行内的呼吸感靠文字列自己的 `padding(vertical = 4.dp)` 撑，不要加在 Row 外层（那样竖线又短一截）。
    一次塞一整组不会影响性能：一组最多几十行，且少了每行的 lazy 测量开销。

106. **待办页不要自动聚焦输入框**。2.9 第一版进来就 `FocusRequester.requestFocus()`，
    真机上键盘直接把整个列表顶掉，看不到自己写了什么。网页版也只 `min-width:721px` 时自动聚焦 ——
    手机会弹键盘的场景一律别抢焦点。

107. **kotlinx.serialization 的「宽松形状」会把「子集形状」吃干**（2.9.1 导入待办时踩的）。
    待办有两套形状：内部 `Todo(id,text,done,due,pri,at,doneAt)` 和导出
    `TodoOut(id,text,done,due,priority,createdAt,doneAt)`。内部形状的字段是导出形状的**子集**，
    配着 `ignoreUnknownKeys = true`，网页版那份 JSON 也能被**内部形状解成功** ——
    只是 `createdAt` / `doneAt` 被静默丢掉，导进来每条的「加入时间」「完成时间」全变 0。
    症状很隐蔽：条数对、文字对、勾选状态也对，只有「前几天完成的」全显示成「今天完成」。
    · 正解：**先按带辨识字段的那套解**（`TodoOut.priority` 一定有值），再退回子集那套。
    · 另一颗雷：网页版导出 `doneAt` 给的是 **`null`**，`val doneAt: String` 非空一碰 null
      就整个反序列化失败、悄悄退回子集路径 —— 等于修了白修。**导出形状的字段一律写成可空 + 默认值**。
    · 时间串要还原：`new Date().toISOString()` 给 `…Z`，App 自己导的给 `…+08:00`。
      **minSdk 24 用不了 `java.time`**，用 `SimpleDateFormat` 的 `XXX`（同时认 `Z` 和 `+08:00`）逐条试。
    · 时间戳为 0 的别导出成 `1970-…`：输出空串，导入侧 `parseIso("")` 返回 null → 0，往返幂等。

108. **行内 Markdown 的粗体里必须递归解析**（2.9.1 修）。文章到处是
    `- **[📦 MacWK](https://macwk.com)** — …`。老写法遇到 `**` 就把中间那段**原样 append**，
    于是方括号圆括号全留在正文里，屏幕上读作「**[📦 MacWK](https://macwk.com)**」一整串且点不动。
    正解：拆成 `inlineMd(src) = buildAnnotatedString { inlineInto(this, src) }`，
    粗体 / 斜体 / 删除线 / 链接文字内部都再调一次 `inlineInto` —— 长度递减，不会递归爆。
    `stripInline`（摘录、复制、朗读用）那边本来就先剥链接再删 `**`，是对的，别跟着改。

109. **SAF 导出同名文件会撞**（2.9.1）。`CreateDocument` 传的文件名已存在时，系统弹「替换」——
    用户点取消就什么都不写，而且**界面已经回到 App，看着像导出成功了**。
    导出文件名带上时分（`待办清单-2026-11-23-2303.json`）比事后排查省事得多。
    另外 `contentResolver.openOutputStream(uri)` 默认模式是 `w`，对已存在文件**不保证截断**；
    真要覆盖就显式传 `"wt"`。

110. **单击和长按必须挤进同一个 `detectTapGestures`**（2.9.2 做「正文链接可点」时踩的）。
    `detectTapGestures` 一进来就 `down.consume()`，而父级检测器走 `awaitFirstDown()`
    （requireUnconsumed = true，只等**未被消费**的 down）—— 子级一旦挂上手势，
    父级那颗长按就**永远收不到事件**。阅读页原来是在每块外面套一层 Box 接长按（存摘录），
    直接给里面的 Text 加点击，长按会整块失效。
    · 正解：手势下沉进 `MdText`，`onTap` 判链接、`onLongPress` 往上抛，一层判完。
    · 反方向同样成立：帮助页 / 关于页外面包着 `SelectionContainer`（长按选字），
      那两页**不传回调就别挂任何手势**，否则选字被抢。
    · `pointerInput(key)` 的 key 别放每重组都新建的 lambda（反复重建检测器会打断进行中的长按）：
      键只用 text，回调走 `rememberUpdatedState`。
    · 手势要挂在**铺满整行**的那层（`fillMaxWidth()` / `weight(1f)` 的 Text），
      否则短句子只有字那点大能按，长按热区跟视觉不符。

111. **`getStringAnnotations(tag, at, at)` 是区间包含，不是「附近也算」**（2.9.2）。
    点在链接首字 / 末字外侧那一两像素时，`getOffsetForPosition` 给出的 offset 落在标注区间外，
    判定直接落空，手感是「明明戳着链接却没反应」。**别指望放宽 start/end 参数** ——
    那只会让包含判定更严（要 `it.start <= start && it.end >= end`），首字反而更难点。
    正解：自己按**字符距离**算，`at < r.start → r.start - at`、`at > r.end → at - r.end`，
    距离 ≤ 2 才算点中（手指比字宽）。
    · 挂标注用 `addStringAnnotation(tag, url, 绝对起, 绝对止)`，**别用 `pushStringAnnotation` + `pop()`**：
      Builder 的样式栈和标注栈共用一套退栈，外面还套着粗体时，`pop()` 退的那层未必是刚压的标注。
    · 定位链接用「点中偏移 ±1 字」实测过：真机手指落在链接末尾外一两个字就该算命中，
      但再远（同一行里隔了 `— 说明文字` 那种）必须当没点中，否则整段都变热区。

112. **`onTextLayout = { layout = it }` 存进 State 不会无限重组**。官方 `ClickableText` 就这么写：
    测量结果稳定后 Text 不再回调布局，实测静止时 CPU 0.0%。但每次回调都是**新对象**
    （`TextLayoutResult` 不参与结构相等），所以**别拿它当 `pointerInput` 的 key**，否则每帧重启检测器。


113. **导航里的站内页是写死的 Pages 绝对地址，国内打不开 / 转半天**（2026-11-25 用户报「app 里那几个内置页打不开」）。
    `api/app.json` 的导航里，站内页一律烘成 `https://mackxin.github.io/xingyu/#/share` 这种完整地址
    （App 的 WebView 没有「当前页面」，相对 `#/share` 根本加载不了）。问题是：**配了镜像也没用** ——
    这几条走的是硬编码的 Pages，国内经常 10 秒起步、有时直接白屏，而同样的页面镜像上明明有一份。
    · 修法：`Repo` 记 `lastBase`（这次真正供货那台机器的**站点根**，`…/api/app.json` 往前截断；
      raw / jsDelivr 不算，它们当网页打开是纯文本，返回空串），
      `MainActivity.open()` 里 `retargetOwn(u, root)` 把 `mackxin.github.io/xingyu` / `yihaozhan.xyz`
      几个前缀换成 root，路径和 `#/xxx` 原样留着。没配镜像时 root 就是 site.url，一个字都不变（零风险回退）。
    · 只认 `OWN_BASES` 里那几串，外站链接一个都不动 —— 导航里两千多个书签，一刀切会改坏别人家的站。
    · 顺手把 `#/idea`、`#/about` 也认领成原生页：这两个 App 里本来就有原生版（`IdeaScreen` / `AboutScreen`，
      顶栏自定义入口一直开的就是它们），只有导航里那两条还在开网页，同一个页面两种样子。
    · 验证（模拟器实测）：`adb root` 后把 `data/data/xyz.yihaozhan.app/shared_prefs/yihaozhan.prefs.xml`
      拉下来手写 `dataMirror=http://yihaozhan.xyz/api/app.json` + `preferMirror=true` 再 push 回去，
      点「壹号讯息」地址栏显示 `yihaozhan.xyz` —— 说明确实改道了；点「灵感随记」没有 WebView，是原生页。

114. **`gen-app-json.js` 的 `absUrl` 只认 `#` 开头，相对路径原样吐给 App**（2026-11-25）。
    站点把工具页搬到 `assets/tools/*.html` 之后，`app.json` 里就是一条相对路径，WebView 拿它当
    「相对当前页面」直接失败 —— 孕期全程管理、电池跑单在旧版 App 里点开是空白。
    · 修法：`absUrl` 改成「有协议前缀（http/https/mailto/tel/app://）就原样，其余一律拼 SITE_URL」。
      这样**旧 APK（≤2.9.2）也能打开**，2.9.3 拿到绝对地址后再 `retargetOwn` 改回镜像，两头都不吃亏。
    · 站点自己的 `bookmarks.js` / `site-data.js` 里保持相对路径不变，只有烘给 App 的这一份变绝对。

115. **`sync.py` 推送失败时第 4 步会「假装没事」**（2026-11-25 撞到）。
    `push_site()` 里 push 失败走 `return before, []`，第 4 步拿到的 `changed` 是空列表 →
    打印「镜像那边没有要更新的文件」。看起来一切正常，其实 GitHub（新）和镜像（旧）已经分家了。
    · 判断口诀：看到「镜像那边没有要更新的文件」先回头看第 3 步是不是 ✗ 推送失败。
    · 补救：网络好了重跑 `xysync`，或按清单一个个 `python3 tools/deploy-ftp.py --files <f>`
      （别一次传多个，425 会把文件删掉）。本次是 5 个文件逐个传的：app-version 250s、app.json 87s、
      gz 40s、changelog 10s、apk 12s。

116. **「继续下载 → 装的时候解析包错误」＝ 残包跨版本拼接**（2026-11-28，小宝报了好几次，2.9.5 修）。
    `Update.kt` 的断点续传只按 `Range: bytes=<已有长度>-` 接着写，**从不检查残包属于哪一版**。
    于是「上一版的前半截 + 这一版的后半截」拼出来的包，**大小正好等于清单里的 `size`**，
    `out.length() == info.size` 这一关轻松通过，交给系统安装器就报「解析包错误」。
    残包不会被清（装失败不算「下完」，`clearApk` 不触发），所以下次还是「继续下载」——
    每次都能复现，看起来像「下载一直没成功」。
    · **实证方法**（以后遇到类似怀疑先做这个，比读代码快）：
      ```bash
      git show <旧tag>:api/app.apk > /tmp/old.apk        # 拿上一版
      python3 -c "o=open('/tmp/old.apk','rb').read(); n=open('/tmp/new.apk','rb').read(); open('/tmp/mix.apk','wb').write(o[:800000]+n[800000:])"
      unzip -l /tmp/mix.apk   # 能正常列出 107 个文件（中央目录在末尾，来自新包）
      unzip -t /tmp/mix.apk   # → At least one error was detected（CRC 对不上）
      ```
      拼接包和好包**字节数完全一致**，只看大小永远发现不了。
    · **2.9.5 的三道防线**：
      ① `update.apk.meta` 存 `versionCode|etag`，版本对不上就 `dropPartial()` 整个删掉重下；
         **没有 meta 的老残包一律当不可信**（那正是坏包），所以升级到这一版的第一次会重下。
      ② 续传带 `If-Range: <etag>`，服务端换过包会回 200 整份，`resumed = code == 206` 自动从头写。
      ③ 版本清单加 `sha256`（`publish-app.js` 算），下完核一遍；对不上立刻删残包。
      `size` 恰好相等那条「直接交差」也要先核 sha256。
    · 注意 `dropPartial()` 要**同时删 apk 和 meta**：只删包会留下一段对不上的记忆。

117. **`VersionInfo` 新加字段必须有默认值**（2.9.5）。`sha256: String = ""` 这样老清单
    （没有这个字段）才能照常解析；setter 没默认值会直接 `MissingFieldException`，更新检查整个挂掉。
    判空再校验：`info.sha256.isBlank()` 就跳过，别把「没法验」当成「验失败」。

118. **顶栏三块的顺序与显隐**（2.9.5 改版后）：品牌行（站名 + 稍后读 + 主题）→ 搜索行
    （搜索框 + 刷新键 + 筛选胶囊）→ 链接行（自定义链接，最多 5 个）。
    自定义链接原来挤在品牌行右侧、`horizontalScroll` 横滑，条目一多就看不全 —— 已挪到独立一行。
    · 链接行用 `Modifier.weight(1f, fill = false)`：**只按实际条数分**，`fill=false` 让内容比
      分配宽度短时按内容宽算。以前补空 `Spacer` 凑够 5 份，只配 3 条时每个只有 1/5 宽，
      「灵感随记」被截成「灵…」。
    · 下拉刷新（`PullRefresh`）现在是 `enabled = false`，只是保留它当 pager 的 `weight(1f)` 容器。
      `RefreshTail`（进度弧）已删，`Spinner16` 留着给刷新键转圈用。

119. **导航里一条链接认领成原生页，要动四处 + 一个「不能直接调 pager」的坑**（2.9.6）。
    `open()` 是个 lambda，定义在 pager / goPage **之前**，所以它拿不到翻页函数。
    · 加内置页：① `isXxxUrl()` 判断函数 ② `open()` 里的分支 ③ `BackHandler` 的
      `enabled` 列表 + `when` 分支 ④ 渲染处的 `xxxOpen -> Box(enterRise) { XxxScreen }`。
      自定义入口那条（`raw.startsWith("xxx")`）能加就一起加，不加也不影响导航。
    · 要「切换到某个页签」时不许在 open() 里直接 `goPage` —— 用已经存在的
      `pendingTab`（声明在 open() **之前**）+ 后面那条 `LaunchedEffect(pendingTab, visible)`
      去消费。`jump(id, keepQuery)` 也依赖它，别另起一个同名变量（会撞 JVM 签名/BUILD FAILED）。
    · 判断 URL 别写 `contains("#/share")` 就完事：加个「后面只允许是结尾 / ? / / / &」，
      免得将来 `#/share-xxx` 也被吃进来。
    · 文章页认领用 `postIdOf(u)` 取 `#/post/<id>`，再 `data.posts.firstOrNull { it.id == id }`；
      数据还没拉到（冷启动、离线首屏）就退回 WebView，**不能只是什么都不做**。

120. **Kotlin 属性私有 setter 和同名函数会撞 JVM 签名**（2.9.6 编译报 Platform declaration clash）。
    `var lmp by mutableStateOf(...) private set` 已经生成了 `setLmp`，再写
    `fun setLmp(v: String)` 就重复。改叫 `saveLmp / saveMultiples / saveRemind`。
    凡是有 `private set` 的属性，public 的写入口一律用 `saveXxx / updateXxx`。

121. **把网页工具的文案搬成 APK 资产，别抄进 Kotlin**（2.9.6 孕期页）。
    `assets/tools/yuchanqi.html` 里的 `PREGNANCY_DATA` / `GLOBAL_GUIDES` 用 node 做
    括号配对抠出来（跳过字符串里的引号），写成 `app/src/main/assets/pregnancy.json`（约 7KB），
    原生界面用 kotlinx.serialization 读它。以后改孕期知识只换 json，不用重读 Kotlin。
    · 抠对象的写法：从 `const X = {` 的 `{` 开始数括号，遇 `"` `'` `` ` `` 进字符串态、
      处理 `\\` 转义，配平结束即为字面量，`eval('('+lit+')')` 就能拿到对象。

122. **查别的 App 装没装，必须先声明 `<queries>`**（2.9.7 踩到，最容易白测一轮）。
    `packageManager.getLaunchIntentForPackage("com.riderdesk.app")` 在 targetSdk 34 上
    **对未声明的包永远返回 null** —— 表现是「明明装了，点进去还是给我开浏览器下载」。
    ```xml
    <queries><package android:name="com.riderdesk.app" /></queries>
    ```
    `queries` 必须是 `<manifest>` 的直接子节点（跟 `uses-permission` 平级），不能塞进 `<application>`。
    `startActivity(隐式 Intent)` 不需要这个声明，只有**查询**（getLaunchIntentForPackage /
    queryIntentActivities / resolveActivity）才受包可见性限制。
    · 验证手法：`aapt2 dump xmltree app-release.apk --file AndroidManifest.xml | grep -A3 queries`，
      再装机点一次，`dumpsys activity activities | grep topResumedActivity` 看前台是不是目标 App。
123. **别把「另一个 App 已经做好的功能」再写一遍**（2.9.7 定调）。
    电池跑单在 `run/跑单充电工作台app` 里已有成熟原生版（v1.41，Room + WorkManager + Gist 同步）。
    在壹号栈 App 里重写等于同一笔账两套实现，改一边就得记着另一边。
    以后遇到「站点里有个大工具页」先问一句：是不是已经有独立 App 做过了。

123b. **`gen-app-json.js` 的「单张图 ≤150KB」是静默 filter**（2026-11-29）。
    收款码改成后台上传的 data URL 后，两张码 176KB / 205KB 全被 `.filter(c => c.src.length <= 150000)`
    丢掉 → `api/app.json` 的 `sponsorCodes` 变成 `[]` → App 首页只剩 ☕，网页端却正常。
    · 表现特征：网页端有图、App 端没有；`app.json` 里键在（`sponsorCodes: []`）但数组空。
    · 正确做法：把图存成站点文件（`assets/support/alipay.jpg` / `wechat.png`），
      `site.json` 里写相对路径 —— `site-data.js` 从 775KB → 394KB，`app.json` 也不再背 400KB base64。
    · 已在 `gen-app-json.js` 里把静默 filter 改成逐个判断 + `console.warn`，别再改回去。

124. **kapt 的 plugin marker 在离线构建里解析不到**（2.9.9 搬阅闻时踩到）。
    `id("org.jetbrains.kotlin.kapt") version "1.9.24"` 要拉
    `org.jetbrains.kotlin.kapt.gradle.plugin:1.9.24` 那个 marker pom；本机缓存里只有
    `kotlin-gradle-plugin` 与 `kotlin-annotation-processing-gradle` 的 jar，`--offline` 直接
    「Plugin not found」。两条一起改才行：
    ```kotlin
    // 根 build.gradle.kts
    buildscript { dependencies { classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.24") } }
    // app/build.gradle.kts
    apply(plugin = "org.jetbrains.kotlin.kapt")
    dependencies { add("kapt", "androidx.room:room-compiler:2.6.1") }
    ```
    ⚠️ `apply(plugin=)` 不生成 Kotlin DSL 的类型安全访问器，所以**不能写 `kapt(...)`**，
    只能用 `add("kapt", ...)` 这个字符串配置名，否则报 `Unresolved reference: kapt`。

125. **Compose BOM 2024.10.01 把 `beyondBoundsPageCount` 改名成 `beyondViewportPageCount`**。
    升 BOM（1.7 的 foundation）之后原有 `HorizontalPager` 会报
    「Cannot find a parameter with this name」，改个名就行，别删（删了会丢掉相邻页预取，
    翻页时现场组合会顿一下）。

126. **搬别的 App 的源码进来，包名替换是有顺序的**（2.9.9）。
    必须 ① `old.pkg.R` → `new.pkg.R`，② `old.pkg` → `new.pkg.reader`，③ `Application 类名` → 新名。
    顺序反了 `old.pkg.R` 会被 ② 先改成 `new.pkg.reader.R`（那个 R 不存在，全部资源引用报错）。
    另：`BuildConfig` 永远在**模块根包**（`new.pkg.BuildConfig`），不在子包里；
    还要 `buildFeatures { buildConfig = true }`，否则 `VERSION_NAME` 读不到。
127. **「另一个 App 的配色怎么跟本 App 统一」= 换一层 ColorScheme，别改界面**（2.9.9）。
    阅闻 94 个文件全走 `MaterialTheme.colorScheme.*`，所以只在它的 `YuewenTheme` 加一个
    `scheme: ColorScheme? = null` 参数，由外层用本 App 的调色板生成 Material3 ColorScheme
    塞进去 —— 一个文件覆盖，下面所有页面一起变。
    · 映射铁律：`primary` 要取**压深过、能当文字用**的那档（XyPal.inkA1），不是「光」那档（a1），
      否则按钮文字对比度只有 2:1。
    · 换完记得把对方设置页里那几个「配色 / 外观主题」开关换成一句话说明，别留成点了没反应的假开关。
128. **嵌别人的整屏模块，要处理「两层顶栏 + 两层底栏 + 返回键」**（2.9.9）。
    阅闻自带顶栏和浮动胶囊底栏，塞进壹号栈的 pager 页里会变成两条栏。做法：
    `if (curId != TAB_READER) TopBar(...)`、`dockOn` 里加 `curId != TAB_READER`、
    `BackHandler` 的 enabled 加 `curId == TAB_READER` 且 when 里最先判它 → `goTab(0)`。
    不接返回键的话，按一下直接把整个 App 干掉，看着像崩了。
129. **桌面小组件用了自定义 scheme 的，`takeIntent()` 要接住**（2.9.9）。
    阅闻小组件点开是 `yuewen://widget/article?u=<link>`（显式 Intent 到 MainActivity）。
    不认这个 scheme 的话会落到首页。接住后顺带把 link 塞进 `YiApp.requestOpenArticle()`，
    对方界面起来会自己打开那一篇。
130. **「把底部条搬到顶部」= 换根布局，不是改 align**（2.9.10）。
    阅闻那 4 个页签从底部搬到顶部（底部还给 App dock），只有换根才干净：
    · 只写 `align(TopCenter)` 会让它**浮在内容上**、盖住页面自己的标题栏；
      正解是根从 `Box` 改成 `Column`：顶部条占正常高度，内容区 `weight(1f)`。
    · 搬完必须给内容区 `consumeWindowInsets(WindowInsets.statusBars)` ——
      搬过来的页面本来就带着 `statusBarsPadding()`，不让它读 0 就会**第二次让位**，
      屏幕上表现为「顶部条下面又空一块」。
    · `imePadding()` 要从根节点**挪进内容区**，否则键盘弹起时顶部导航跟着往上跑。
    · 全屏浮层（关于 / 加源 / 统计 / 缓存 / 指南 / RSSHub）要留在 `Column` 外面
      并各自补 `imePadding()`，否则既盖不住顶部条、键盘也不给它让位。
    · `WindowInsets.statusBars` 需要显式 `import androidx.compose.foundation.layout.statusBars`；
      只 import `statusBarsPadding` 会报 `Unresolved reference: statusBars`。
    · 同时把 `dockOn` 里 128 条那条 `curId != TAB_READER` **删掉** —— 底部腾出来就是为了给它。
131. **嵌进 Scaffold 的页面再自己 `statusBarsPadding()` = 双倍留白**（2.9.11）。
    阅闻那条顶部胶囊上方空出一整条，看着像「留白太多」。
    根因：`MainActivity` 的 `Scaffold` 没设 `contentWindowInsets`，默认就是
    `WindowInsets.systemBars` —— `pad` legit 已经包含状态栏高度；而阅闻自己的
    顶部条又 `statusBarsPadding()` 一次，两段叠起来 = 状态栏 ×2。
    · 修法：在阅闻渲染分支包一层 `consumeWindowInsets(WindowInsets.statusBars)`，
      让内部读到的状态栏 inset 归 0，只保留外层那一次。
    · **别直接删阅闻里的 `statusBarsPadding()`** —— 它内部还有别处
      （`HomeScreen` 顶栏、`else` 分支的 `windowInsetsTopHeight`）在读同一个 inset，
      删一处会漏别处。
    · 记住这条判断法：**子组件要自己让系统栏之前，先确认外层容器有没有让过**。
      Scaffold / 带 `systemBarsPadding` 的父容器已让过的，子组件一律
      `consumeWindowInsets`，不要再 `padding`。
132. **二维码放大弹窗必须白底，别跟着主题走**（2.9.13 首页收款码）。
    首页那张码只有 132dp，手机屏小、相机对不上焦，所以点一下弹全屏。
    · 弹窗用 `androidx.compose.ui.window.Dialog`（不是 AlertDialog —— 后者自带 padding
      和最大宽度，图会被压小），里面 `Column` 白底 + 20dp 内距，图边长取
      `(screenWidthDp - 96).coerceIn(220, 320).dp`，窄屏也不会被裁。
    · **侧边会出现两条浅色竖带**：`RemoteImg` 内部 `ContentScale.Fit` + `pal.glass2` 底色，
      图不是正方形时就会露出底色。不碍事，但想干净得换 `ContentScale.Crop` 或白底。
    · 深色主题下二维码别贴在灰底上 —— 对比度一低，扫码成功率明显掉；所以白卡写死 `Color.White`，
      文字也写死深灰，**不要用 `MaterialTheme.colorScheme`**（深色下会变成白字白底）。
    · 原来「点码开链接」的行为改成「点码放大」；链接挪进弹窗里那行「在浏览器打开」，
      不必再回小图点。`onOpen` 在 `SponsorCard` 已经是参数，直接用。

114. **App 的聊天室是原生实现，不是 WebView（2.9.15）**。
    `chat/ChatHub.kt` 手写 MQTT over OkHttp WebSocket，协议跟站点 `assets/js/chat.js` 逐字一致：
    topic `yihaozhan/chat/v1/<房间码>`、载荷 `{t:"hi"|"bye"|"msg"}`、PUBLISH **retain 必须 0**。
    **改协议两端必须一起改**，否则 App 和网页互相看不见。
    OkHttp 建连必须加请求头 `Sec-WebSocket-Protocol: mqtt`，不加 EMQX 直接 400。

115. **聊天浮层里的 BasicTextField 要 `fillMaxSize()`（2.9.15 踩过）**。
    只 `fillMaxWidth()` 时文字层只有一行高，点在输入框的上下留白上会漏给父级那个
    `detectTapGestures(onTap = clearFocus)` —— 表现为「点了没反应、adb input text 也进不去」。
    另外 adb 点坐标一律按 `uiautomator dump` 的 bounds 算，别拿截图比例猜：
    模拟器 1080 宽下顶栏四颗图标只到 x=1030，x=1076 已经落在按钮外（这轮就是因此
    误判成「浮窗挡住了顶栏」）。

116. **切主题会重建 Activity → ON_STOP → 聊天断线（2.9.15）**。
    观察器里只有 `(context as? Activity)?.isChangingConfigurations != true` 才 `ChatHub.pause()`，
    否则每切一次主题聊天都掉线，要等好几秒重连。

117. **App 浮窗没有 DOM，别照搬网页那套「两份 #chatList 互斥」**（2.9.15）。
    `ui/ChatOverlay.kt` 是纯 Compose：`open=false` 时不组合（等于没有节点），
    未读数靠 `ChatHub.minimized` 同步（`LaunchedEffect(open, min)` 写回），
    只有收成胶囊时别人说话才 `unread++`。

118. **`remember { name.isBlank() }` 会把「要不要取名字」钉死**（2.9.16 修）。
    名字是从 SharedPreferences **异步**读进来的（`LaunchedEffect(Unit) { ChatHub.loadName(ctx) }`），
    首次组合时还是空串 → 闸门被定为「必须取名字」，哪怕名字早就存着。
    改成派生态：`var forceName by remember { mutableStateOf(false) }`，
    `val needName = forceName || ChatHub.name.value.isBlank()`；点「改名字」才把 forceName 拉起来。

119. **浮窗高度别用 `maxHeight * 0.8f` 喂给 `animateDpAsState`**（2.9.16）。
    键盘弹出会改可用高度，但动画值跟不上 / 父约束基准不一致 → 窗口底部被圆角裁掉一截。
    改成让**比例**动：`animateFloatAsState(0.8f/0.95f)` 驱动 `fillMaxHeight(frac)` +
    `fillMaxWidth(frac)`，每帧按父级真实约束算，窗口永远落在可用区里，缩放照样平滑。

120. **`WindowInsets.ime` 的 inset 是「到屏幕底」算的，含系统导航条**（2.9.16 修的裁切）。
    浮窗住在 Scaffold 内容区，内容区底只到「底栏顶」，两个基准不一样。
    直接 `imePadding()` 会多让出一条导航条（实测约 30dp），表现是窗口被顶太高、跟键盘之间
    露出一条页面。正确写法：`extraBottom = (ime - navigationBars).coerceAtLeast(0.dp)`。

121. **输入行要钉在窗口底，别当 Column 的最后一个孩子**（2.9.16）。
    Column 高度是比例算出来的，输入行多长几 dp 就会把自己挤出窗口底边、被 `clip` 裁掉。
    结构改成：`Box(窗口) { Column(fillMaxSize + padding(bottom=56dp)) { 头 / 面板 / 列表 } ;
    ChatInput(Modifier.align(BottomCenter)) }`。列表只占「窗口高 - 56dp」，输入行永远在里面。

122. **浮窗的回调 lambda 必须 `remember` 固定**（2.9.16）。
    `onMinimize = { chatMin = true }` 写在 content lambda 里，每次重组都是新实例 →
    ChatOverlay 参数不稳定，内容区每重组一次浮窗就跟着重画一次。
    改成 `val onChatMin: () -> Unit = remember { { chatMin = true } }`，`toggleChat` 同理。

123. **深色主题下别用 `pal.glass2` 当浮窗头/输入行底色**（2.9.16）。
    那是带主题色调的玻璃色，压在 `#0B0F1A` 上会浮出一整块偏紫的蓝，跟身子割裂、字也糊。
    用中性灰阶：深色 `Color.White.copy(alpha = .04~.05f)`、浅色 `Color.Black.copy(alpha = .02~.03f)`，
    再加一条 1dp 分隔线（`drawBehind` 画 `pal.outline.copy(alpha=.5f)`）。

124. **模拟器 `dumpsys gfxinfo` 不能当性能依据**（2.9.16）。
    fmmusic AVD 是软件渲染，实测「9 帧 100% janky / 50th=250ms」完全没有参考价值。
    性能只看代码路径：缓存 Brush、时间只格式化一次、滚动只在贴底时 animate、
    每帧变的量不进组合、回调 lambda 钉住。

125. **`ChatHub` 里 peer 是 `HashMap`，拿不出顺序**（2.9.17）。
    房间面板要做「按最后说话排序」的成员列表，就别直接遍历 `peers`（HashMap 迭代顺序
    取决于 hash，看着像随机）。单独出一个 `members: State<List<String>>`，
    在 `paintPeople()` 里按 `peers.entries.sortedByDescending { it.value }` 一次算好；
    `join`/`leave` 记得清空 —— 否则换房间后旧房间的名字还挂在列表上。

126. **面板里的 FlowRow 要限量**（2.9.17）。
    房间面板跟着 `expandVertically` 展开，成员一多 FlowRow 会一直长，把消息区顶下去，
    窗口本身高度是比例算的，最后就是「列表被挤成一条缝」。
    取前 11 颗 + 「还有 N 人」兜底。

127. **快捷入口行的形态要整行统一，别逐条各挑各的**（2.9.18）。
    先按「最宽的那条」定一次：图标+文字 / 只有文字 / 只有图标，然后整行都用它。
    逐条判会出现「三条只有文字、第四条带个 emoji」，一排里混两种样子，比少个图标更乱。
    量宽度用 `rememberTextMeasurer()` + `LocalDensity.toDp()`，别按字数估 ——
    emoji 在系统字体里比汉字宽，四个汉字和四个 emoji 不是一回事。
    永远 `softWrap = false` + `overflow = Clip`，排不下就退档，不允许出现「…」。

128. **自绘图标用 `PathParser().parsePathString(d).toPath()` 复用网页那份 SVG**（2.9.18）。
    Material 里没有脚印（`DirectionsWalk` 是个人在走，意思不对），
    与其手搓贝塞尔，不如把网页 `#footBtn` 的 `d` 字符串搬过来，在 `Canvas` 里
    `scale(size/24f)` 后 `drawPath(style = Stroke(1.9f, Round))` —— 两端像素级一致。
    自绘的图形没有文字，记得补 `.semantics { contentDescription = "我的足迹" }`，否则读屏是空的。

129. **顶栏品牌宽度得跟着键数收**（2.9.18）。
    五颗键占 222dp，390dp 机器扣掉两层边距只剩 338dp；品牌 `widthIn(max=150dp)` 这时会挤爆。
    收到 112dp。以后再加键，先重算这条。

130. **右下角两个浮层「右边缘都在 end:14」就一定会叠**（2.9.19）。
    文章页 `PostDetailScreen` 的回顶/目录胶囊是 `align(BottomEnd).padding(end=14, bottom=22)`，
    聊天浮窗胶囊是 `end=14, bottom=16` —— 垂差 6dp、右边缘相同，像素区几乎完全重合，
    聊天层 z 更高，回顶键整个点不到。改法与网页 v208 一致：浮窗展开时这条胶囊
    `graphicsLayer{alpha}` 淡出 + `clearAndSetSemantics{}`（别让读屏念一个看不见的键），
    收成胶囊时用 `animateDpAsState` 把 bottom 抬到 82（50dp 胶囊 + 10dp 间隙）。
    **加任何新的右下角浮层之前先算这条账。**

131. **App 的迷你播放条不用参与这类让位**（2.9.19）。
    `MiniMusicBar` 在 `Scaffold(bottomBar = Column{…})` 里，内容区已经让出了它的高度，
    聊天胶囊天然落在它上方 16dp。网页那边 `.mu-mini` 是 fixed 浮层才需要专门上移 —— 两者别混。

132. **页签/分段按钮铺渐变要按「当前槽位」算起止点**（2.9.19）。
    整条 Row 铺一条 `linearGradient(a1,a2,a3)`，每格只截到一片近乎纯色，看着像随便挑了个颜色。
    正确做法：`val left = slot * idx`，`Brush.linearGradient(colors, start=Offset(left,0f), end=Offset(left+slot,0f))`，
    选中格才有完整的蓝→紫→青走向。字色用 `lerp(pal.dim, XY_INK, fraction)`，渐变上绝不压白字。

133. **阅闻（reader）跟主 App 外观是两套皮，但主题是同一份**（2.9.19）。
    设置页「外观配色」写死「跟随壹号栈统一设置」，所以验证深浅色必须切**主 App 顶栏**那颗日月键
    （`1017,225` 这种全局坐标），在阅闻页头里点最后一颗图标不是切深浅色（那颗是别的功能）。
    另外阅闻会记住上次停留的子页签（截图前先点一次「首页」，别以为它默认在首页）。

134. **Compose 文本编辑器要 Markdown 快捷条，状态必须是 `TextFieldValue`**（2.9.20）。
    只存 `String` 时 `BasicTextField` 拿不到光标/选区，插入只能追加到末尾。改成
    `var tf by remember(noteId){ mutableStateOf(TextFieldValue(text, TextRange(len))) }`，
    插入后记得把 `selection` 摆到新内容之后（`TextRange(s + text.length)`），否则下一个键又插到老位置。
    三个原语够用：`insertRaw`（原样插）、`wrapSel`（包一层，无选区时塞示例字并选中）、
    `toggleLine`（行首已有该标记就取消 —— 用户连点两次 H1 才不会变成 `# # 标题`）。

135. **快捷条别用 `clickable`**（2.9.20）。`clickable` 会抢焦点，点一下输入法收起、光标丢失，
    等于每用一次快捷键就要重新点回正文。改用
    `.pointerInput(Unit){ detectTapGestures { onClick() } }`
    + `.semantics { contentDescription = …; role = Role.Button; onClick { onClick(); true } }`
    （`detectTapGestures` 不参与焦点，`semantics` 里的 `onClick` 让读屏仍可点）。

136. **编辑器内容区用 `weight(1f)`，别用 `fillMaxSize`**（2.9.20）。底部要放一条固定的快捷条，
    `fillMaxSize` 会把条子顶出屏外。条子挂 `.imePadding()`，键盘弹起来它跟着上浮；
    正文 `verticalScroll` 的 bottom 留 16dp 就够，别再加 `navigationBarsPadding`（会双份）。

137. **Compose 里移植 canvas 小游戏，四条规矩**（2.9.21 赛博抽烟）。
    ① 帧循环别改 `mutableStateOf`：普通字段 + `tick++`，`tick` 只在 `Canvas` 的绘制 lambda 里读，
    否则每帧整棵树重组；② 几百个径向渐变会掉帧 —— 烟雾先烘一张 128px 贴图再 `drawImage`
    （同 `bakeAurora` 思路），颗粒半径/透明度提前 `List(n)` 生成好；③ 文案/品牌条才用
    `mutableStateOf`，不要在 `step()` 里写；④ 绘制函数一律写成 `DrawScope.扩展函数`，
    写成 `fun drawX(d: DrawScope)` 再裸调 `clipPath/drawRect` 会报 receiver type mismatch。
    还有一条：`scale(density)` 之后本地单位就是「网页版 css px」—— 坐标**不乘** density，
    字号要**除以** density 才能抵掉那层缩放（`.sp` 会再乘回 density）。

138. **`jump()` 必须清掉所有内置页开合状态**（2.9.21）。内置页是整页盖在底栏上的，
    关不掉就变成「点底栏毫无反应」。`musicOpen/noteOpen/todoOpen/pregOpen/savedOpen/smokeOpen`
    一个不能漏（2026-12-12 加 smoke 时漏过，实测点设置键没反应）。

139. **整组一起淡出用 saveLayer，别想着给每个 draw 传 alpha**（2.9.22）。Compose 的
    DrawScope 没有「全局 alpha」，烟盒 + 打火机 + 盒面文字要一起淡出时：
    `drawIntoCanvas { it.saveLayer(Rect(0f,0f,W,H), Paint().apply{ alpha = ga }) }` →
    画完 → `drawIntoCanvas { it.restore() }`。**bounds 不能传 null**（non-null Rect，
    否则编译报 "Null can not be a value of a non-null type Rect"）。
    淡出期间命中区要一起关（老坐标还能点到一个看不见的烟盒）。

140. **斜拿：withTransform 里画，世界坐标的东西走 rigPt**（2.9.22）。网页版同一套思路，
    但 Compose 里 `withTransform({ translate(tip); rotate(deg, Offset.Zero); scale(k,k,Offset.Zero); translate(0,-bottomY) })`
    —— `rotate` 的单位是**度**，页面脚本里是弧度。drawCigarette / drawFlame / drawCharTop
    都要多收一个 cx 参数（里面原来写死 W/2f）。

141. **Compose 里画手/画锥形体：Path 采样 + linearGradient(start,end)**（2.9.23）。
     网页版那套 `pathLimb` 直接搬：二次贝塞尔取 15 个点 → 每点按法线偏 `±w/2` 收成左右廓 →
     两头补 9 点半圆 → `Path().moveTo/lineTo/close`。渐变要「横截面」：
     法线朝「ny>0 就取反」定受光面，`Brush.linearGradient(start = base-u*h, end = base+u*h)`。
     手和烟同样画在 rig 的 `withTransform` 里，掌背在烟前、手指在烟后两次调用。
     掌背末端收尖 w1 = 0.32·w0 + 颜色 0.66 起淡到透明，不然手机底部是一条切平的袖口。

142. **`SmokeParticle` 的 `a` / `life` 得是 `var`**（2.9.23）。呼气要单独改强度与寿命，
     写成 `val` 编译报 `Val cannot be reassigned`（在 `particle()` 返回值上一改就炸）。
     另：给装备面板加页签要动四处 —— `SmokeSheet` 枚举、`when` 标题、`when` 内容、
     **每个面板顶部那排 `TabPill`**（GearSheet / LighterSheet / 新面板各一处，漏一个就只能从
     一个方向进得去）。LighterSheet 原来「烟盒」那颗是空 lambda，顺手补上回跳。

143. **`version` 必须在 composition 阶段被读，不然 `touch()` 是哑的**（2.9.24 骰子页踩到）。
    这套移植的约定是「帧循环只改普通字段 + `tick++`」，但 `tick` 只在 `Canvas {}` 的
    draw 块里被读 —— 那只挂到 draw 阶段，改了它只重画画面，**Compose 的文案/按钮/弹层
    不会重组**。UI 之所以看起来能动，是因为别的 effect 里也读了 `version`。
    一旦把那个 effect 删掉（比如把 AI 定时器挪进帧循环），`game.sheet = "bid"` 立刻失效：
    点「叫点」什么都不弹，界面还停在上一帧的文案，但 canvas 是新的 —— 很难看出是重组问题。
    正解：在内容区顶部写一句 `@Suppress("UNUSED_EXPRESSION") game.version`，把这个
    composition 作用域挂到它上面。**排错口诀：canvas 在动、Compose 不动 = 状态没在
    composition 里被读。**

144. **AI 的「想一会儿」别用 `LaunchedEffect(game.version)`**（2.9.24）。`phase` / `turn`
    是普通字段，人类叫完点那一刻 `version` 没变（`submitBid` 里没 `touch()`），effect 不重启，
    AI 就一直停在「AI 在算…」。正解：在 `DiceGame.step(dt)` 里累加 `aiWait`，到点就
    `aiAct()` + `touch()`；离开那个状态时把 `aiWait` 清 0。同理，任何「等 X 秒自动发生」
    的东西都该挂在帧循环里，别键在 `version` 上。

145. **等距骰子两端同一套几何**（2.9.24）。`facePoint(which=0)` 顶面必须是耦合式
    `Offset(cx + (u-v)*wd*0.5f, cy + (u+v)*hd*0.5f)`，侧壁 `v*半宽 + u*D`；
    pip 系数 0.52。网页 `dice.html` 与 `DiceScreen.kt` 的 THEME/DCol 三面颜色逐条对齐
    （`faceTop/faceL/faceR/edge/pip0/pip1/pipRing`），否则同一款骰子两端像两个游戏。
    另：盅身底部的压暗与竖向高光**必须 `clipPath(body)`**，不裁就是一个方盒子挂在盅下。

146. **`@Composable` 的按压动画要写成 `Modifier` 扩展**（2.9.25）。写成
    `@Composable fun pressScale(src): Modifier` 然后 `Modifier.height().pressScale(src)`
    会报 `Unresolved reference: pressScale` —— 它没有 Modifier 接收者。
    正解是 `@Composable fun Modifier.pressScale(src): Modifier`，并且返回
    `this.graphicsLayer { ... }`（写成 `Modifier.graphicsLayer` 会把前面链上的
    height/clip 全丢掉）。用法：`val src = remember { MutableInteractionSource() }`
    + `clickable(interactionSource = src, indication = LocalIndication.current)`，
    顺便保住 Material 自带涟漪。

147. **Compose 的 `drawArc` 角度是「度 + 顺时针、0 在 3 点」**（2.9.25）。网页 canvas 用
    弧度，移植时逐条换算：`PI*0.30..PI*0.70` → `startAngle=54, sweepAngle=72`。
    圆的弧要 `topLeft = Offset(px - R, py - R)`、`size = Size(2R, 2R)`，
    R 是该弧的半径（不是直径）；`Stroke(width)` 默认居中在路径上。
    点数这种 r≈3.5px 的东西，`width` 必须给 `max(0.5f, r*k)` 兜底，
    否则 Arc 的线宽会被 4 舍 5 入抹掉，两端看起来像两个游戏。

148. **Compose 的 `BasicTextField` 一定要 `fillMaxWidth()`**（2.9.26）。它默认按内容宽度量，
    输入框看着有 300dp，实际只有「玩家 A」那几十像素能点，点旁边毫无反应 ——
    真机上试了半天以为是没 focus。外面套 Box 给高度只管「看着高」，管不了命中区域。
    `decorationBox` 里画 placeholder 时才需要 `Box(fillMaxSize, CenterStart)`。

149. **`drawScene` 里的名字牌同样要延后画**（2.9.26）。Compose Canvas 也是一条一条顺序画，
    先写的上排名牌会被后写的下盅盖住（跟网页 SITE 138 一模一样的坑）。
    做法：`val labels = ArrayList<Pair<String, Pair<Offset, Boolean>>>()`，两个盅都画完
    再统一 `drawRoundRect(底) + drawText`。名牌位置也是「上盅顶上、下盅底下」两头贴，
    别塞两盅之间（`gT[1] * 0.32` 的椭圆上下各占一段，缝里放不下 21px）。

150. **选中的骰面卡别铺满渐变**（2.9.26）。铺了以后黑点还行，红点（1/4）在亮渐变上
    糊成一团。改成「白骰子 + `border(2.dp, 渐变)` 光圈」，红点黑点都还是真骰子的颜色，
    选没选中看那圈光就够了。预览里那颗小骰子同理：`MiniDieTile` 做白底 + 深色点。

151. **2.9.28 分享页广告/缩略图/置顶**：数据来自 `api/app.json` 新字段 `ad` / feed `img,pin`（老 json 缺省安全）。
    广告条在 `Screens.kt FeedScreen` 页头后（`AdBarCard`），图用 `Common.kt CoverPhoto(src,w,h)`（Crop）；点图开
    `Dialog` 白底 + `FitPhoto`（按 bitmap 宽高比算尺寸，最高 460dp）。置顶单独 `pin-h` 组，卡片 `FeedCard` 带
    onZoom 参数；缩略图点击必须放在外层 Modifier 上，避免 CardBox 外链触发。主题色从 `LocalXyPal.current` 取。

152. **App 3.0（2.9.29 / code 70）的私人数据统一表 `space_items`**：`AppDatabase` 升到 v7，加 `SpaceRow` 实体 + `SpaceDao`
    （`@Dao abstract class`，`replaceAll` 用 `@Transaction open fun` 调 clear+insertAll），`MIGRATION_6_7` 必须逐列对上实体
    （全 NOT NULL、无 DEFAULT，SQL 里也别写 DEFAULT），并在 `YiApp.onCreate` 的 `addMigrations(...)` 里注册。
    真源仍是 SharedPreferences 三仓库（`Local` 随记/收集箱/摘录、`Notes`、`Todos`），`SpaceStore.syncFrom()` 全量镜像进 Room
    （`MainActivity` 用 `snapshotFlow { listOf(local.ideas, local.inbox, local.extracts, notes.notes, todos.items) }.collect{}` 触发）；
    不要把老界面改读 Room —— 界面继续写老仓库，镜像只做统一索引/搜索/备份/预留同步。
153. **快速记录弹窗的背景**：`Dialog` 是独立窗口，背后没有 Aurora 极光，直接用 `CardBox` 的半透明玻璃底会透出页面文字。
    外面套 `Box(Modifier.clip(RoundedCornerShape(20.dp)).background(pal.bg))` + `CardBox(glass=false)`。
    快速记录入口统一 `page=quick`（shortcuts.xml / QuickWidget / `am start --es page quick`），`BootAction("quick")`。
154. **图片分享测试与实现**：`InboxItem` 增加 `img: String = ""`（kotlinx 默认值兼容老 JSON），`addInbox(text, img="")`；
    `takeIntent` 里 `ACTION_SEND` 先取 `EXTRA_STREAM`（API33+ 用 `getParcelableExtra(name, Uri::class.java)`）再 `i.action=null`、
    `removeExtra(EXTRA_STREAM)`，`SpaceFiles.saveUri()` 拷进 `filesDir/space_files/att-*.ext` 后收进「待整理」，随记页 `InboxCard`
    用 `BitmapFactory`（inSampleSize=4）+ `Image` 画缩略图。adb 测图片分享要用 App 自己读得到的 Uri
    （`file:///sdcard/Pictures/...` 无读权限、`content://media/...` 从 shell 发缺 grant 都会失败；`adb root` 后 push 到
    `/data/data/xyz.yihaozhan.app/files/` 再 `file://` 最省事）。
155. **快捷记录小组件 `QuickWidget`** 用 RemoteViews + `widget_quick.xml`，`widget_quick_info.xml` 要加
    `android:previewLayout="@layout/widget_quick"` 才在桌面小组件选择器里显示预览（不加的话 launcher 计数有 4 个但列表看不到它）。
    `QuickWidget.refresh(ctx)` 在 `SpaceStore.syncFrom()` 主线程回调里调；`adb shell input swipe` 拖不动小组件，
    要用 `input motionevent DOWN/MOVE/UP` 分步注入。自动备份 `SpaceBackup.maybeAuto` 12 小时节流写
    `filesDir/space_backups/space-<ts>-auto.json`（保留 5 份）；`SpaceSync.transport` 为 null = 纯本地模式。


156. **App 2.9.30 顶栏六颗动作键 + 后台开关透传**：`TopCfg` 加 `chat/foot/space/refresh`（缺省 true），
    `gen-app-json.js` 的 `top` 同步输出 `cfg.showTopChat/Foot/Space/Refresh !== false`，`TopBar` 按这四个开关画/藏。
    六颗键在 390dp 屏放不下 38dp 原尺寸：按网页端断点收到 `34dp / gap 5dp`（屏宽 ≤350dp → `31dp / gap 3dp`，站名 15.5sp），
    对应 `TopAction / FootAction / RefreshAction` 都加 `size` 参数。**`FootAction` 参数别叫 `size`**：Canvas 里
    `size.width` 会解析成 Dp 参数（报 `Function invocation 'width(...)' expected`），改叫 `boxSize`。
157. **底栏第 7 个页签「空间」id = 6**（2.9.30）：`MainActivity` 的 `TABS` 加 `Tab(6, "空间", Icons.Rounded.GridView)`，
    `Prefs.LAST_TAB=6`、`DEFAULT_ORDER="0,1,2,3,4,5,6"`（老用户 `tabsInOrder` 会自动补 6）。新增内置页要同时改
    `jump()` 的清屏列表、`BackHandler enabled/when`、pager `when(id)` 分支；`SpaceScreen.kt` 是总览页
    （统计 + 6 个入口卡片 + 最近 12 条来自 `SpaceStore.active`，入口回调仍走 `ideaOpen/noteOpen/todoOpen/exOpen/quickOpen`）。
158. **App 今日新闻 `NewsScreen.kt`**：60s API 的 `data` 类型不固定 —— `60s/history` 是 JSONObject，`baidu/weibo/douyin`
    是 JSONArray，所以 `NewsRepo.load()` 返回 `Any?`、用 `obj.opt("data")` 取，千万别用 `optJSONObject("data")`（热榜会永远是 null）。
    `api/news.php` 业务错都是 HTTP 200 + `{code: 400/405/502}`：404/405/400/非 JSON 才置 `proxyDead`，502 只本次退直连。
    `#/news` 链接识别放 `open()` 的 `isNewsUrl(u)`（边界判断同 `isShareUrl`）；新闻只放内存 `NewsCache`（TTL 10 分钟），不落盘。

159. **自更新卡在 99% + 下载完要手点「去安装」**（2.9.31，小宝 2026-12-23 反馈「每次更新都这样」）。
     · 根因 A：老用户 `Prefs.dataMirror` 里存的还是 `http://yihaozhan.xyz/api/app.json`（.xyz DNS 已撤），
       `Repo.sources()` 第一源永远连不上 → 退到 GitHub Pages（3.2 MB 慢、常中途断）→ 换源时 `onProgress` 不归零，
       界面就停在上一源的 99%；raw/jsDelivr 再各自挂 180s。
     · 根因 B：`downloadUpdate` 下完只置 `apk != null`，要用户再点「去安装」才 `startActivity`。
     · 修法：① `Prefs.init` 把 dataMirror 里的 `://yihaozhan.xyz` 迁成 `://yihaozhan.bond` 并写回，
       `Repo.sources()` 也做同样归一；② `UpdateRepo.bases()` = 用户镜像 → 内置主域 `BUILTIN_BASE`
       (`http://yihaozhan.bond/api/app.json`) → Pages → raw → jsDelivr，`distinctBy` 去重；
       ③ `download()` 换源先 `onProgress(0f)`、进度到 `1f` 必发；client 超时 connect 8s / read 25s / call 120s；
       ④ `MainVm.downloadUpdate` 成功后 `canInstall` → `UpdateRepo.install`（自动弹系统安装器），
       没权限 → `openInstallSetting` 并写 `upd.error` 提示。
     · 测试：假发布源 `/tmp/fake_release/api/{app.apk,app-version.json,app.json}`（versionCode 73/版本 2.9.32，
       sha 取新构建包）+ `python3 -m http.server 8332 --directory /tmp/fake_release`；模拟器 prefs 改
       `dataMirror=http://10.0.2.2:8332/api/app.json`、`updateWifiOnly=false`（force-stop 后改 xml，chown 回 uid）；
       点「立即更新」后 1 秒内 `mCurrentFocus` 变 `com.google.android.packageinstaller/...PackageInstallerActivity`。
       没授权时（`appops set xyz.yihaozhan.app REQUEST_INSTALL_PACKAGES allow` 之前）先跳 Settings 的安装未知应用页。

160. **空间对齐网页端 8 页签（App 2.9.32 / code 73）**：`ui/SpaceTabs.kt` 新增收件箱/笔记/剪藏/时间线/标签页签，
     数据：`data/Clips.kt`（`yihaozhan.clips`）、`data/TimelineStore.kt`（`yihaozhan.timeline`）、
     `Local.addInboxItem(...)`（`autoInboxKind` 自动识别）、`Notes.create(kind)`、`Todo.notes/tags`；
     `SpaceStore` 镜像加 `clip:`/`timeline:` 行；`SpaceScreen` 顶栏改为横向滚动 `HeadPill` 页签条，
     `spVisibleMods` 接后台 `space.widgets`；`SettingsScreen` 启动选项加「空间」。模拟器实测脚本
     `/tmp/xy230/tap.py`（文本精确优先、再子串）；别把缩放后截图像素直接当 adb 坐标（截图宽 486 → 设备 1080，×2.222）。
     实测：收集箱新增→→待办（toast 已转为待办）、笔记转文章/转回、剪藏新增+进度条、时间线自动汇总+手记、
     标签跨模块、总览管理卡片落盘 `spaceModules`。

161. **今日新闻语音播报（App 2.9.33 / code 74）**：`NewsScreen.kt` 复用文章页那套系统 TTS ——
     `val spk = rememberSpeaker()`（`Speak.kt`，Google TTS 中文 zh-CN 可离线合成，不联网），
     用 `var readScope by remember { mutableStateOf("") }` 记 `"all"` / `"item:i"`；整篇 `speakAllNews()` 拼
     「今日要闻，日期。1、… N、… 每日一句：tip」；顶栏 `IconButton`（`Icons.AutoMirrored.Rounded.VolumeUp` /
     `Icons.Rounded.StopCircle`，enabled = allPlaying || feed.news 非空），朗读中才显示 `VoiceChips(spk)` 横向条
     （`VoiceChips` 从 `Screens.kt` 的 private 改成同包 public 复用，`MiniChip` 仍 private）。每条 🔊 是
     `Text` + `clickable`（当前条换 ⏹ / `pal.inkA1` 标题高亮），不新增 IconButton 免得行高变胖。
     · 刷新（`force || expired` 分支）要 `spk.stop()` + `readScope = ""`；离开页面由 rememberSpeaker 的
       `DisposableEffect` → `release()` 停掉并 shutdown（logcat 可见 `Unbinding TTS engine ... client disconnection request`）。
     · 模拟器验证：先 `adb shell pm disable-user --user 0 com.xiaobao.suishoulu`（「随意录」会抢前台），
       测完 `pm enable com.xiaobao.suishoulu`；`am start -n xyz.yihaozhan.app/.MainActivity` 启动；
       入口在底部「导航」→「万物归一」→「今日新闻」。截图宽 486 → 坐标 ×2.222 换算；顶栏音量键在 (1018,196)，
       朗读中语速胶囊行在设备 y≈305（1.25× 约 x=495）。

162. **App 2.9.34（code 75）：新闻播报音量 + 后台播放 + 多源热榜同看**：
     · `ui/Speak.kt` `Speaker` 新增 `volume`（默认 0.7f，`mutableStateOf`）、`curParts/curPart/curGen`（`@Volatile`）、
       `updateVolume(v)`（clamp 0.1~1，变了且 speaking 就 `queueParts(curPart)`）、`cycleVolume()`（0.3/0.5/0.7/1.0 循环）。
       音量走 `Bundle().putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume)`（**不改系统媒体音量**）。
       utteranceId 改成 `xy-<gen>-<i>`；`onStart` 解析出 i 且 gen 匹配才 `main.post { curPart = i }`；
       `onDone` 只在 `utteranceId == lastUtterance` 时 `speaking=false`（重排时 flush 掉的旧段别误关）。
       `queueParts(start)`：首段 `QUEUE_FLUSH` 其余 `QUEUE_ADD`，`++curGen` 让旧回调全部失效。改语速 `updateRate` 也改走 `queueParts(curPart)`，
       从当前段开头重念（不整篇从头）。
     · **Speaker 全局化**：`AppRoot`（MainActivity.kt）`val newsVoice = remember { Speaker(context.applicationContext) }` +
       `DisposableEffect { onDispose { newsVoice.release() } }`；`NewsScreen` 不再 `rememberSpeaker()`，改收 `spk` 参数。
       `object NewsVoice { var scope by mutableStateOf("") }` 放 NewsScreen.kt，`stopNewsVoice(spk)` 统一停+清 scope。
     · `MiniNewsBar(spk, onOpen, navPad)`（NewsScreen.kt 末尾，同 `MiniMusicBar` 挂 `Scaffold.bottomBar`，`!newsOpen` 且 `spk.speaking` 才画）：
       52dp 圆角条 `pal.bgSoft.copy(alpha=0.94f)`，左 📰+「今日新闻」+副标题，右侧音量胶囊（点 `cycleVolume()`）+ `StopCircle`（点 `stopNewsVoice`），
       整条点 `onOpen()`。`openNewsPage` 要先清掉 musicOpen/webUrl/openPost/…/noteOpen 等其他页面状态再 `newsOpen = true`。
     · `VoiceChips(spk)` 语速胶囊后加分隔线 + 音量胶囊（`0.3/0.5/0.7/1.0` → `"🔊30%"…`，高亮比 `abs(spk.volume - v) < 0.01f`）。
     · `NewsScreen.kt`：`HotSource(id,label,icon,path)` 8 源（baidu/weibo/douyin/zhihu/toutiao/tieba/itnews/hacker）；
       `DEFAULT_HOT_SEL = listOf("baidu","weibo","douyin")`；`NewsCache.sel: List<String>`；`HOT_SRC_PATH` 表，`directPath()` 兜底；
       `parseHot` 兼容对象 `{news:[…]}` 与数组，`HOT_LIMIT=15`；横向滚动 `HeadPill` 选源胶囊 + `items(sel)` 每源一张 `NewsSectionCard`。
       过期重拉只在 `force`（手动刷新）时 `stopNewsVoice`，自动过期不打断后台朗读。
     · 模拟器：`tap.py` 匹配不到 emoji 节点（dump 里是 `&#128266;`）→ 按 dump bounds 坐标 `adb shell input tap`；坐标用设备像素（截图×2.222）。

163. **App 2.9.35（code 76）：今日新闻加 WhatsHot 6 源（共 14 源）**：
     · `HotSource(id,label,icon,path,ws:Boolean=false)`；6 个 ws 源 `path=""`（`HOT_SRC_PATH` 里是空串不是 null，`HOT_SRC_PATH[id] == null` 的守卫可通过）；
       新增 `HOT_SRC_WS = HOT_SOURCES.filter{it.ws}.map{it.id}.toSet()`，`loadHot` 里 `repo.load(id, id in HOT_SRC_WS)`。
     · `NewsRepo.load(key, ws)`：ws 时 URL 用 `/api/news.php?ws=`，且**不走 60s 直连兜底**（`if (ws) return NewsResult(null,"fail")`）；
       `st==400` 会把 `proxyDead=true`，所以**站点 api/news.php 没上线新版 ws 参数前，测试会全 400 → proxyDead 后 60s 源也一起失败**；
       测 App 前先确认线上 `?ws=cls` 通。OkHttp `Http.client` callTimeout 25s 够（线上冷缓存走 rss2json 5~8s）。
     · `parseHot` 的 sub 分支加 `x.has("at") -> rssTime(...)`、`x.has("cat") -> ...`，放在 `itnews` 之后、`else` 之前；
       `rssTime()` 用 `SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.ENGLISH)` 解析 RFC822，再格式化 `HH:mm`。
       rss2json 回来的条目无 cat，GitHub/掘金卡片首条副标为空，正常。
     · 模拟器网络这次开机 `Wifi is not connected`（Active default network: none）→ `adb shell cmd wifi connect-network AndroidWifi open` 等 6 秒就好了；
       否则新闻全"没拉到"。点新源要先横滑 `HeadPill` 行（设备 y≈337，`input swipe 950 337 150 337 400`）才露出来；
       点完 V2EX 后滚到底可见 10 条标题+时间，截图 `/tmp/xy233/b6_v2ex.png`。

164. **App 2.9.36（code 77）：今日新闻加 Horizon 源（共 15 源）**：
     · `HotSource(..., hz: Boolean = false)`；`HotSource("horizon","Horizon 速递","🌅","", hz = true)`。
       `path=""` 但 `HOT_SRC_PATH` 里是空串（不是 null），`HOT_SRC_PATH[id] == null` 守卫能过。
     · `NewsRepo.load(key, ws, hz)`：**第一行 `if (hz) return loadHorizon()`**，绕过同源代理/60s 兜底
       （也别让它撞代理 400 把 `proxyDead` 弄脏）；`loadHorizon()` 用 `httpText(HZ_FEED)` 拉
       `https://thysrael.github.io/Horizon/feed-zh.xml`（`private const val HZ_FEED`，Atom，CORS `*`）。
     · `parseHorizonFeed(xml)`：和网页同构，纯正则 —— `<entry>…</entry>` 第 1 个 → date `(\d{4}-\d{2}-\d{2})` →
       `<content…><![CDATA[ … ]]></content>` → `Regex("<(h2|h3)[^>]*>(.*?)</\\1>", DOT_MATCHES_ALL)` 逐个匹配，
       h2 当分类、h3 抠 `<a href>` 标题 + `(\d+(?:\.\d+)?)\s*/\s*10` 分数，下个 h2/h3 之前那段抠 `\d+月\d+日\s*\d{1,2}:\d{2}` 时间；
       链接要 `.replace("&amp;", "&")`（微信链接带 `&amp;`）；输出 `{date, news:[{title, source, link}]}` 给现成的 `parseHot` `{news:[…]}` 分支。
     · `HotData` 加 `val meta: String = ""`；`loadHot` 里 horizon 的 meta = `"$date · AI 精选 ${list.size} 条"`；
       卡片头 `cur.meta.isNotBlank()` 时优先用它，没加载时 `s.hz -> "AI 每日精选"`。
     · 模拟器实测：安装后进导航 → 今日新闻 → 上滑到「🔥 热榜 · 多源同看（已选 3 / 15）」→ 源胶囊行（y≈730）左滑 3 次露出
       「🌅 Horizon 速递」→ 点后计数 4 / 15，下滚可见卡片「2026-12-25 · AI 精选 8 条」8 条带「科技新闻 · ⭐ 9.0/10 · 12月25日 04:40」，
       点标题能开原文阅读页（`/tmp/xy234/c4_horizon.png`、`c5_open.png`）。
     · 本次 `/tmp/xy232/tap.py` 被清掉了 → 重写 `/tmp/xy234/tap.py`（dump 文本 + content-desc，按 bounds 中点 tap）。

165. **App 2.9.37（code 78）：今日新闻删掉「历史上的今天」**：
     · 删掉 `HistItem/HistData`、`NewsCache.hist`、`parseHist`、`directPath` 的 `"history"` 分支、页内 `hist/histOpen/histErr/histBusy`
       与 `loadHist()`、`LaunchedEffect` 里 `loadHist()` 那一行、`item(key = "hist")` 整块、页头/页脚文案里的「历史上的今天」。
     · 坑：Python 按 8 空格子串 `        hist = null` 去删会连 `            hist = null`（12 空格）一起命中；改用
       `re.compile(r'^        hist = null\n', re.M)` 精确按行删。
     · 验收：模拟器装 2.9.37(78)，今日新闻首屏是「今日要闻」15 条，滚到底热榜卡片 + 页脚（无历史）；APK dex 里
       `grep -a -c '历史上的今天'` = 0、`loadHist` = 0；APK 3,288,577 B / sha256 `0495718b…`。

166. **App 2.9.38（code 79）：今日要闻条数可选 15 / 20 / 30 + Horizon 速递补源，宽屏两列**：
     · `Prefs.kt`：`var newsCnt by mutableStateOf(sp.getInt("newsCnt", 30)…合法 15/20/30 否则 30)` + `updateNewsCnt(v)`（存 `yihaozhan.prefs`）。
     · `NewsScreen.kt`：`FeedEntry(title,url,sub)`、`titleKey()`、`feedEntries(f, extra, cnt)`（60s 前 15 条 + extra 去重补齐到 cnt）。
       `NewsCache.feedHz`（reset 清）；`parseHorizonFeed` 重构出 `parseHorizonEntryNews(entry): List<HotItem>`，`parseHorizonFeed` 转回 JSONObject；
       `parseHorizonAll(xml)` 摊平所有 entry 去重最多 20 条；`loadHorizonAll()` + `NewsRepo.loadHzExtra()`。
       `NewsScreen`：`val prefs = remember { Prefs.of(LocalContext.current) }`；`var hzExtra`（初值 `NewsCache.feedHz`）、`hzBusy`、`hzErr`；
       `loadHzExtra()` 写 `hzExtra`/`NewsCache.feedHz`；`LaunchedEffect(reloadKey)` 在 loadFeed 后 `if (prefs.newsCnt > 15 && hzExtra == null && !hzBusy && !hzErr) loadHzExtra()`；
       force/expired 时 `hzExtra = null; hzErr = false`；`speakAllNews()` 用 `feedEntries(...)` 的 title。
       卡片内容：第一行 `HeadPill("$n 条", active=...)`（15/20/30）+ `Text("共 N 条")`；列表外包 `BoxWithConstraints`：
       `maxWidth >= 600.dp` → Row + 两个 Column（单数左/双数右，`FeedItemRow`），否则 `Column { entries.forEachIndexed { FeedItemRow(...) } }`；
       底部 note（失败重试 / 补源中 / 「第 16 条起来自 Horizon 每日速递（共补 N 条）」）。
       新顶层 `FeedItemRow(idx, e, spk, onOpen)`：序号、Column(标题 + sub)、喇叭（scope `item:$idx`，`spk.speak(e.title)`）；有 url 时标题可点 `onOpen(e.url)`。
     · **坑（必记）**：`BoxWithConstraints` 是 Box —— else 分支若直接写多个 `FeedItemRow` 会全叠在同一位置（截图黑块），
       必须包一层 `Column(Modifier.fillMaxWidth())`。模拟器 411dp 单列；横屏（user_rotation=1，宽约 914dp）时两列（07/08 同一行）。
     · 实测模拟器 fmmusic：装 2.9.38(79)，进「导航→今日新闻」，先看到「共 15 条」（升级前选的 15 被记住），第一条起 01/02/03 正常；
       点「30 条」→「共 30 条」，下滑第 16 条起 Horizon（科技新闻 · ⭐ 8.0/10 · 12月24日 11:33），序号连续 19~28；force-stop 重开仍是「共 30 条」；
       横屏两列正常。收尾恢复 user_rotation=0 / accelerometer_rotation=1 / pm enable com.xiaobao.suishoulu / adb emu kill。
     · APK 3,288,577 B / sha256 `251363c238211ac364d05463d70b67ace3614bd39a33a5f5994a076a8b68c7bb`。

## 2.9.39：Horizon 兜底 + 非 60s 源并发 + 主域分享链接（2027-01-01）

- `NewsScreen.kt`：`parseHorizonEntryNews(entry)` 拆出 `parseHorizonHtml(content)`；新增 `parseHzJson/parseHorizonFeedJson/parseHorizonAllJson`
  吃站点 `api/news.php?hz=1` 的 `{code:200,data:[{d,h}]}`；`loadHorizon()/loadHzExtra()` 挪进 `NewsRepo`——
  先直连 `HZ_FEED`（200 且解析非空才算），失败再 `fetchHzFallback()`（`base + "/api/news.php?hz=1"`，9s 超时的 httpJson）。
- `LaunchedEffect(reloadKey)` 的取数顺序：feed 先发；`prefs.newsCnt>15` 的 `loadHzExtra()` 不再 `delay(300)` 排在后面；
  热榜循环里只对 60s 源（`id !in HOT_SRC_WS && id != "horizon"`）`delay(300)`，WhatsHot / Horizon 立刻发。**LaunchedEffect 里只有这两个是 suspend 可 delay 的，别把 loadHot 改阻塞**。
- `Screens.kt` 文章分享链接：`https://mackxin.github.io/xingyu/#/post/` → `http://yihaozhan.bond/#/post/`（主域只有 http）。
- 验证：`assembleRelease --offline` 约 5 分钟；模拟器 fmmusic 装 2.9.39(80) 启动正常、首页 792 分享、导航→今日新闻正常显示（主机出站那时是坏的，30 条时 Horizon 补源拿不到不算 App 的锅）。
  release 包 `run-as` 不可用（not debuggable），别指望读 shared_prefs。APK 3,304,961 B，sha256 `75828376…f2f6db77`。

## 2.9.40 / 2.9.41：今日新闻热榜加「热摸爽」源（2027-01-01）

- `NewsScreen.kt`：`HotSource` 加 `val rm: Boolean = false`；`HOT_SOURCES` 末尾 `HotSource("remoshuang", "热摸爽", "🌡️", "", rm = true)`；`HOT_SRC_RM` 集合；`LaunchedEffect` 里 60s 限速判断改成 `id !in HOT_SRC_WS && id !in HOT_SRC_RM && id != "horizon"`；`NewsRepo.load(key, ws, hz, rm)` rm 走 `/api/news.php?rm=`，主机失败再 `loadRemoDirect()`：① `base + "/api/remoshuang.xml"`（站点镜像）② `https://remoshuang.com/feed.xml` ③ rss2json（`r2jDateToRfc` 把 `yyyy-MM-dd HH:mm:ss` UTC 转 RFC822）。新增 `xmlUnescape`。
- 2.9.41(82) 改动：直连兜底名单里 jsDelivr 地址换成站点镜像 `api/remoshuang.xml`（jsDelivr @分支 会缓存旧 commit，见 SITE 175）。
- 模拟器 fmmusic 环境网络受限（出站被沙箱代理拦：`nc host 80` 回 502 X-WorkBuddy-Proxy-Src），App 联网功能在模拟器里测不出来，只验证了 UI 正常显示「热摸爽」胶囊。
- APK 3,304,961 B（2.9.40 与 2.9.41 同尺寸），`api/app.apk` 已 publish-app；`gh release create v2.9.41`；双仓 push（`be118fd` 2.9.40、`97a0ccd` 2.9.41）。

## 2.9.42(83)：聊天室整屏重做（2027-01-02）

- 小宝：「app端点顶栏聊天室，弹出来的框的设计跟 app 的设计毫不相干，要重新设计一下」。
- 旧版 `ChatOverlay` 是网页端右下角浮窗的翻版（#0B0F1A/#F7F9FF 实心、1dp 描边、26dp shadow、34dp 小键、缩放按钮），跟 App 的 `XyPal` 设计体系无关。
- 新版：整屏一页（`AuroraBackground` + `windowInsetsPadding(statusBars / navigationBars ∪ ime)` + 点空白收键盘）、顶栏玻璃卡 rLg + 38dp 圆角 12 方键（跟 TopBar `TopAction` 同规格）、房间面板玻璃卡 rLg、自己气泡 `pal.grad()` + `XY_INK`（**别用白字**，浅青上对比度不够）、别人 `pal.glass`、输入条 46dp 圆角 99 玻璃 + 46dp 渐变发送圆键、收起态药丸 `pal.bgSoft.copy(.94f)` 同 BottomDock。`MainActivity`：`chatZoom` 删除，`ChatOverlay` 从 Scaffold 内容区移到根级 Box（在 `SearchOverlay` 之前），收起药丸加 `.navigationBarsPadding().padding(end=14,bottom=68)` 避让底栏。
- 验证：`assembleRelease` 通过；模拟器 fmmusic 装包截图核对浅色（取名页/空态/房间面板/药丸/键盘弹出）。临时给 `ChatHub.loadName` 注入演示消息构建看过气泡后已还原（`/tmp/ChatHub.kt.orig`）。**模拟器出站被拦（MQTT 连不上，状态停在「断开了，正在重连」）且会被另一个实验（kidspoints 骑手跑单）抢前台**，联网与深色没法在这台模拟器上验。
- 发布坑：`deploy-ftp.py --files api/app.apk` 与 `api/app.json.gz` 遇到主机 **550 The process cannot access the file because it is being used by another process**（重试 6 次仍失败）；失败期间 `curl api/app.apk` 返 500 错误页。要等锁释放后重传并核对 sha256（本地 `a5dbef79fdbf6276…`）。

## 2.9.43(84)：今日新闻修问题（2027-01-02）

- 触发：小宝截图「app端的这里好像有问题哦」——截图其实是**网页版手机视口**（App 无「点一下选源」文案）；但顺查 App 端也有一堆问题，一并修。
- 热榜页头：原来塞在 `NewsSectionCard` 里，副标题被挤成「已选 3…」；16 个源是横向滚动只露 3 个半 → 改普通 `CardBox(padding 16/14)` + `FlowRow`（`@OptIn(ExperimentalLayoutApi::class)`）自动换行全显。
- 文案补「热摸爽」：介绍行、来源行、页脚。
- 60s 系源（要闻 + 非 ws/rm/horizon 热榜）原并发 3 个 → 缓存同时过期时集体 429 → 改 `loadFeedNow()/loadHotNow()`（suspend）+ LaunchedEffect 里 `delay(300)` 串行（对齐网页 queue60）；ws / rm / horizon 仍 `scope.launch` 并发。
- 超时：`newsHttp = Http.client.newBuilder().readTimeout(30s).callTimeout(45s)`（主机冷缓存要逐个实例重试 60s 上游）；`catch (e: CancellationException) { throw e }` 别当失败吞。
- **base 坑（最隐蔽）**：MainActivity 原来传 `(Repo.lastBase.ifBlank { data.site.url }).trimEnd('/')` —— 数据竞速谁赢就是谁，可能是 Pages 子目录（`https://mackxin.github.io/xingyu`，没有 api/news.php）→ 所有代理请求失败、直连 `60s.viki.moe` 被 CF 挡 → 整页「没拉到内容」，时好时坏。改 **固定 `base = "http://yihaozhan.bond"`**，失败再由 NewsRepo 退直连。
- 自动刷新：`minFresh`（默认 NEWS_TTL）；`LifecycleEventObserver` ON_RESUME → `autoReloadIfStale(60_000)`；`LaunchedEffect(Unit){ while(true){ delay(60_000); autoReloadIfStale(NEWS_TTL) } }`；`reloadKey++` 触发 `LaunchedEffect(reloadKey)`，`expired = stamp>0 && now-stamp > minFresh`。
- 模拟器验证：要闻 2027-01-02 · 丙午年十一月廿五（30 条）、百度热搜 `21:04:17 拉的`、点选热摸爽后 `21:04:26 拉的` + 真实条目。**模拟器另有 com.riderdesk.app、xyz.yihaozhan.kidspoints 会抢前台，操作前 force-stop 两个包**，启动后若落桌面再 `am start -n xyz.yihaozhan.app/.MainActivity`。
