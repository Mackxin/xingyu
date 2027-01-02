<?php
/* 今日新闻 · 同源转发（v229，无状态、不存站）
 *
 * 为什么要有这一层：新闻内容全部来自公开的 60s API（github.com/vikiboss/60s）。
 * 浏览器直连 60s 有两个麻烦：① 它按 IP 限流（连续刷几下就 429）；② 有些网络环境连不上。
 * 这里只做「只读转发 + 10 分钟临时缓存」——缓存文件放系统临时目录（sys_get_temp_dir），
 * 不落站点目录、不进仓库，过期自动被下一次请求覆盖，等于全站访客共用一份临时副本。
 *
 * 只认白名单里的源，不透传任意 URL（防 SSRF）；只接 GET。
 * 白名单（v242）：60s 8 个（p=…）、WhatsHot 6 个（ws=…）、Horizon 每日速递 1 个（hz=1）、
 * 热摸爽 1 个（rm=all，读同目录的本地镜像 api/remoshuang.xml，GitHub Actions 每 10 分钟更新）。
 * 主机是 PHP 5.2（IIS FastCGI）：没有短数组 / 闭包 / ??，全按老语法写。
 * 返回体原样透传 60s 的 JSON：{code:200, message, data}；上游失败回 {code:502}。
 * v239 的 hz=1 是「主机代拉 Horizon Atom」的兜底：返回 {code:200, data:[{d:'2026-12-31', h:'<html>'}…]}。
 */
date_default_timezone_set('Asia/Shanghai');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');

define('NEWS_BASE', 'https://60s.viki.moe');   /* 只当缓存键前缀用（缓存文件名别随换源变） */
/* v243：60s 官方实例 60s.viki.moe 的 Cloudflare 现在对主机 IP 弹 JS 挑战（403 Just a moment），
   8 个热榜 + 每日要闻全部抓不到、只剩 stale 旧缓存（页面一直停在 12-26）。
   改成按顺序试 60s 官方公共实例列表（docs.60s-api.viki.moe/7306811m0）里主机实测能通、数据当天的两个，
   官方放最后兜底；哪个拿到合法 {code:200} JSON 就用哪个。 */
$NEWS_HOSTS = array('https://60s.zellon.top', 'https://60s.okbaike.com', 'https://60s.viki.moe');
define('WS_BASE', 'https://api.whatshot.top/api/v1/rss/');
/* v239：Horizon 每日速递（thysrael.github.io/Horizon，MIT）。浏览器一般直连 GitHub Pages，
   连不上时才来问 ?hz=1 让主机代拉 —— 所以这里不缓存前端的直连路径，只给兜底用。 */
define('HZ_FEED', 'https://thysrael.github.io/Horizon/feed-zh.xml');
/* v233：站点主机是 PHP 5.2 老 OpenSSL（只到 TLS1.0），拉不了 WhatsHot 的 TLS1.2；
   直连失败就借 rss2json（Cloudflare 边缘，老 TLS 也认）把 RSS 转成 JSON */
define('WS_R2J', 'https://api.rss2json.com/v1/api.json?rss_url=');
/* v242：热摸爽（remoshuang.com，RSS 2.0，最多 30 条，15 分钟更新）读同目录的本地镜像
   api/remoshuang.xml —— GitHub Actions 每 10 分钟拉一次源头、经 FTP 传到主机（tools/remoshuang-mirror.py）。
   为什么不直连：主机老 OpenSSL 连不上它的 HTTPS；主机直连 http:// 拿到的是 CDN 好几天前的旧缓存；
   rss2json 免费接口按 IP 限额常 429；jsDelivr 的 @分支 地址又会把旧 commit 缓存很久。 */
define('RM_FILE', dirname(__FILE__) . '/remoshuang.xml');
define('RM_FEED', 'https://remoshuang.com/feed.xml');   /* 只在本地预览（镜像文件还没生成）时兜底直连 */
define('NEWS_TTL', 600);   /* 10 分钟 */

/* 前端 p 参数 → 60s 路径。加新源只改这一张表（v232 扩成 8 个热榜源（bili/rednote/ai 上游不稳，不挂）；
   v235 起去掉了没人用的 history「历史上的今天」） */
$NEWS_MAP = array(
  '60s'     => '/v2/60s',
  'baidu'   => '/v2/baidu/hot',
  'weibo'   => '/v2/weibo',
  'douyin'  => '/v2/douyin',
  'zhihu'   => '/v2/zhihu',
  'toutiao' => '/v2/toutiao',
  'tieba'   => '/v2/baidu/tieba',
  'itnews'  => '/v2/it-news',
  'hacker'  => '/v2/hacker-news/top'
);

/* v233：WhatsHot（whatshot.top，github.com/alisen39/WhatsHot，MIT）免登录 RSS 榜单。
   前端 ws 参数 → RSS 路径（只认白名单，同样防 SSRF）；这里把 RSS 的 <item> 解析成统一 JSON 数组。
   上游 RSS 没有 CORS 头，浏览器不能直连，所以这一路只走同源代理，没有直连兜底。 */
$WS_MAP = array(
  'cls'      => 'cls?boardKey=type%3Dtelegraph',      /* 财联社 · 电报 */
  'kr36'     => '36kr?boardKey=type%3Dhot',           /* 36氪 · 人气榜 */
  'github'   => 'github?boardKey=type%3Ddaily',       /* GitHub · 日榜 */
  'juejin'   => 'juejin?boardKey=type%3Dhot',         /* 稀土掘金 · 全站热榜 */
  'v2ex'     => 'v2ex?boardKey=type%3Dhot',           /* V2EX · 最热主题 */
  'bilibili' => 'bilibili?boardKey=type%3D0'          /* 哔哩哔哩 · 全站 */
);

/* v242：热摸爽只镜像主 feed（all），子榜不再挂（镜像只拉 feed.xml） */
$RM_MAP = array(
  'all' => 'all'
);

function news_ent($s) {
  $s = str_replace(array('&lt;', '&gt;', '&quot;', '&#39;', '&apos;', '&amp;'), array('<', '>', '"', "'", "'", '&'), $s);
  return trim(preg_replace('/\s+/', ' ', strip_tags($s)));
}

/* RSS → [{title,link,desc,cat,at}]；SimpleXML 优先，没扩展就用正则兜底 */
function news_parse_rss($xml) {
  $items = array();
  if (function_exists('simplexml_load_string')) {
    $prev = libxml_use_internal_errors(true);
    $x = simplexml_load_string($xml);
    libxml_clear_errors();
    libxml_use_internal_errors($prev);
    if ($x !== false && isset($x->channel->item)) {
      foreach ($x->channel->item as $it) {
        $items[] = array(
          'title' => trim((string)$it->title),
          'link'  => trim((string)$it->link),
          'desc'  => trim((string)$it->description),
          'cat'   => trim((string)$it->category),
          'at'    => trim((string)$it->pubDate)
        );
      }
    }
  }
  if (!$items && preg_match_all('/<item>(.*?)<\/item>/s', $xml, $m)) {
    $pairs = array('title' => 'title', 'link' => 'link', 'desc' => 'description', 'cat' => 'category', 'at' => 'pubDate');
    foreach ($m[1] as $blk) {
      $row = array('title' => '', 'link' => '', 'desc' => '', 'cat' => '', 'at' => '');
      foreach ($pairs as $k => $tag) {
        if (preg_match('/<' . $tag . '>(.*?)<\/' . $tag . '>/s', $blk, $mm)) {
          $v = $mm[1];
          if (preg_match('/^\s*<!\[CDATA\[(.*?)\]\]>\s*$/s', $v, $cc)) $v = $cc[1];
          $row[$k] = news_ent($v);
        }
      }
      if ($row['title'] !== '') $items[] = $row;
    }
  }
  return $items;
}

function news_out($code, $message, $data) {
  echo json_encode(array('code' => $code, 'message' => $message, 'data' => $data));
  exit;
}

/* v239：一次简单的 GET（curl 优先，没扩展就用 stream），返回 array($body, $status) */
function news_http($url, $ct, $to) {
  $ua = 'yihaozhan-news/1.0 (+https://yihaozhan.bond/)';
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, $ct);
    curl_setopt($ch, CURLOPT_TIMEOUT, $to);
    curl_setopt($ch, CURLOPT_USERAGENT, $ua);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
    $r = curl_exec($ch);
    $st = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return array(($st === 200 && is_string($r)) ? $r : '', $st);
  }
  $ctx = stream_context_create(array(
    'http' => array('method' => 'GET', 'timeout' => $to, 'user_agent' => $ua, 'ignore_errors' => true),
    'ssl'  => array('verify_peer' => false, 'verify_peer_name' => false)
  ));
  $r = @file_get_contents($url, false, $ctx);
  return array(is_string($r) ? $r : '', (is_string($r) && $r !== '') ? 200 : 0);
}

/* v239：Horizon Atom → [{d:'YYYY-MM-DD', h:'<content 里的 HTML>'}]
   content 可能是 CDATA，也可能是转义过的 HTML，两种都认。 */
function news_hz_from_atom($xml) {
  $out = array();
  if (!preg_match_all('/<entry\b[^>]*>(.*?)<\/entry>/s', $xml, $m)) return $out;
  foreach ($m[1] as $blk) {
    $d = '';
    if (preg_match('/<title[^>]*>(.*?)<\/title>/s', $blk, $t)) {
      $tt = html_entity_decode(trim($t[1]), ENT_QUOTES);
      if (preg_match('/(\d{4}-\d{2}-\d{2})/', $tt, $mm)) $d = $mm[1];
    }
    $h = '';
    if (preg_match('/<content\b[^>]*>(.*?)<\/content>/s', $blk, $c)) {
      $raw = trim($c[1]);
      if (preg_match('/^<!\[CDATA\[(.*)\]\]>$/s', $raw, $cc)) $raw = $cc[1];
      else $raw = html_entity_decode($raw, ENT_QUOTES);
      $h = trim($raw);
    }
    if ($d !== '' && $h !== '') $out[] = array('d' => $d, 'h' => $h);
  }
  return $out;
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
if ($method !== 'GET') news_out(405, '只接受 GET', null);

/* v239：?hz=1 —— Horizon 每日速递兜底（主机代拉）。
   浏览器直连 github.io 失败（被墙 / 网络抽风）时前端和 App 会退到这里。
   先试直连 Atom；主机老 OpenSSL 连不上就借 rss2json（跟 WhatsHot 走同一个可用的通道）。
   两种来源都规整成 [{d, h}]，前端解析 HTML 的逻辑与直连 XML 时共用一份。 */
if (isset($_GET['hz'])) {
  $hzc = rtrim(sys_get_temp_dir(), '/\\') . '/xy_news_hz.json';
  if (is_file($hzc) && (time() - @filemtime($hzc)) < NEWS_TTL) {
    $cached = @file_get_contents($hzc);
    if ($cached !== false && $cached !== '') {
      header('X-News-Cache: hit');
      echo $cached;
      exit;
    }
  }
  $items = array();
  list($hb, $hs) = news_http(HZ_FEED, 4, 6);
  if ($hb !== '') $items = news_hz_from_atom($hb);
  if (!$items) {
    list($jb, $js) = news_http(WS_R2J . urlencode(HZ_FEED) . '&count=30', 5, 14);
    if ($jb !== '') {
      $jd = @json_decode($jb, true);
      if (is_array($jd) && isset($jd['status']) && $jd['status'] === 'ok' && isset($jd['items']) && is_array($jd['items'])) {
        foreach ($jd['items'] as $it) {
          $t = isset($it['title']) ? (string)$it['title'] : '';
          $d = '';
          if (preg_match('/(\d{4}-\d{2}-\d{2})/', $t, $mm)) $d = $mm[1];
          else if (!empty($it['pubDate']) && preg_match('/(\d{4}-\d{2}-\d{2})/', (string)$it['pubDate'], $mm2)) $d = $mm2[1];
          $h = '';
          if (isset($it['content']) && $it['content'] !== '') $h = (string)$it['content'];
          else if (isset($it['description']) && $it['description'] !== '') $h = (string)$it['description'];
          if ($d !== '' && $h !== '') $items[] = array('d' => $d, 'h' => $h);
        }
      }
    }
  }
  if (!$items) {
    if (is_file($hzc)) {
      $old = @file_get_contents($hzc);
      if ($old !== false && $old !== '') {
        header('X-News-Cache: stale');
        echo $old;
        exit;
      }
    }
    news_out(502, '新闻源暂时没响应', null);
  }
  $out = json_encode(array('code' => 200, 'message' => 'horizon', 'data' => $items));
  @file_put_contents($hzc, $out, LOCK_EX);
  header('X-News-Cache: miss');
  echo $out;
  exit;
}

$ws = isset($_GET['ws']) ? (string)$_GET['ws'] : '';
$rm = isset($_GET['rm']) ? (string)$_GET['rm'] : '';
$p = isset($_GET['p']) ? (string)$_GET['p'] : '';
$isWs = isset($_GET['ws']);
$isRm = isset($_GET['rm']);
if ($isWs) {
  if (!isset($WS_MAP[$ws])) news_out(400, '不认识的新闻源', null);
  $url = WS_BASE . $WS_MAP[$ws];
} elseif ($isRm) {
  if (!isset($RM_MAP[$rm])) news_out(400, '不认识的新闻源', null);
  $url = 'local:remoshuang';   /* 缓存键用固定串：文件换了但 10 分钟内还是要走缓存 */
} else {
  if (!isset($NEWS_MAP[$p])) news_out(400, '不认识的新闻源', null);
  $url = NEWS_BASE . $NEWS_MAP[$p];
}

$tmp = sys_get_temp_dir();
$cacheFile = rtrim($tmp, '/\\') . '/xy_news_' . md5($url) . '.json';

/* 有新鲜缓存直接回（同一台主机上所有访客共用） */
if (is_file($cacheFile) && (time() - @filemtime($cacheFile)) < NEWS_TTL) {
  $cached = @file_get_contents($cacheFile);
  if ($cached !== false && $cached !== '') {
    header('X-News-Cache: hit');
    echo $cached;
    exit;
  }
}

$body = '';
$ua = 'yihaozhan-news/1.0 (+https://yihaozhan.bond/)';
/* v242：热摸爽不联网，直接读同目录的镜像文件（没这文件就当上游没响应，回 502） */
if ($isRm) {
  if (is_file(RM_FILE)) {
    $rmb = @file_get_contents(RM_FILE);
    if (is_string($rmb)) $body = $rmb;
  }
}
/* v243：要试的地址表 —— 60s 源按 $NEWS_HOSTS 依次试（主机被官方 CF 挡了，公共实例顶上）；
   WhatsHot 只有 $url；热摸爽本地镜像文件缺了才退直连（只对本机预览有意义）。 */
$fetchUrls = array();
if ($isRm) {
  if ($body === '') $fetchUrls[] = RM_FEED;
} elseif ($isWs) {
  $fetchUrls[] = $url;
} else {
  foreach ($NEWS_HOSTS as $nh) $fetchUrls[] = $nh . $NEWS_MAP[$p];
}
/* v232：上游 60s 按 IP 短时限流很凶（返回 429）—— 遇到 429 等 1.2 秒重试一次，
   别让一个源偶发 429 就在页面上变成「没拉到」。v243：一个实例不行（403 挑战页 / 超时 / 429 重试后仍失败）
   就换下一个；60s 源必须拿到合法 {code:200} JSON 才算数。 */
foreach ($fetchUrls as $fetchUrl) {
  if ($body !== '') break;
  for ($try = 0; $try < 2; $try++) {
    $res = false;
    $status = 0;
    $err = '';
    if (function_exists('curl_init')) {
      $ch = curl_init($fetchUrl);
      curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
      curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
      curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
      curl_setopt($ch, CURLOPT_TIMEOUT, 9);
      curl_setopt($ch, CURLOPT_USERAGENT, $ua);
      curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
      curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
      $res = curl_exec($ch);
      $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
      $err = curl_error($ch);
      /* 不调 curl_close：PHP 8.5 起它已废弃且会打 Deprecated 噪声；
         句柄在请求结束自动释放，PHP 5.2 上也一样。 */
    } else {
      $ctx = stream_context_create(array(
        'http' => array('method' => 'GET', 'timeout' => 9, 'user_agent' => $ua, 'ignore_errors' => true),
        'ssl'  => array('verify_peer' => false, 'verify_peer_name' => false)
      ));
      $res = @file_get_contents($fetchUrl, false, $ctx);
      $status = is_string($res) && $res !== '' ? 200 : 0;
    }
    $cand = ($status === 200 && is_string($res)) ? $res : '';
    $jj = $cand !== '' ? @json_decode($cand, true) : null;
    $limited = ($status === 429) || (is_array($jj) && isset($jj['code']) && (int)$jj['code'] === 429);
    $ok = ($isWs || $isRm) ? ($cand !== '') : (is_array($jj) && isset($jj['code']) && (int)$jj['code'] === 200);
    if ($ok) { $body = $cand; break; }
    if ($limited && $try === 0) { usleep(1200000); continue; }
    break;   /* 这个地址不行，换下一个 */
  }
}

/* WhatsHot 直连失败（主机老 TLS）→ 退到 rss2json 再取一次。
   v242：热摸爽不走 rss2json（免费接口按 IP 限额，主机这头常 429），改读本地镜像文件。 */
if ($isWs && $body === '') {
  $rjUrl = WS_R2J . urlencode($url) . '&count=30';
  $rjBody = '';
  if (function_exists('curl_init')) {
    $ch = curl_init($rjUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
    curl_setopt($ch, CURLOPT_TIMEOUT, 14);
    curl_setopt($ch, CURLOPT_USERAGENT, $ua);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
    $r2 = curl_exec($ch);
    $st2 = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    if ($st2 === 200 && is_string($r2)) $rjBody = $r2;
  } else {
    $ctx2 = stream_context_create(array(
      'http' => array('method' => 'GET', 'timeout' => 14, 'user_agent' => $ua, 'ignore_errors' => true),
      'ssl'  => array('verify_peer' => false, 'verify_peer_name' => false)
    ));
    $r2 = @file_get_contents($rjUrl, false, $ctx2);
    if (is_string($r2)) $rjBody = $r2;
  }
  if ($rjBody !== '') { $body = $rjBody; $status = 200; }
}

/* v233：WhatsHot RSS —— 解析成 {code:200, message, data:[{title,link,desc,cat,at}]} 后按同样规则缓存；
   v241：热摸爽 RSS 复用同一条解析/缓存路径 */
if ($isWs || $isRm) {
  $items = array();
  if ($body !== '') {
    $jb = @json_decode($body, true);
    if (is_array($jb) && isset($jb['status']) && $jb['status'] === 'ok' && isset($jb['items']) && is_array($jb['items'])) {
      /* rss2json 转好的：{status, items:[{title, link, description, pubDate(UTC 字符串)}]} */
      foreach ($jb['items'] as $it) {
        $at = '';
        if (!empty($it['pubDate'])) {
          $ts = strtotime($it['pubDate'] . ' UTC');
          $at = $ts ? gmdate('D, d M Y H:i:s', $ts) . ' GMT' : (string)$it['pubDate'];
        }
        $items[] = array(
          'title' => isset($it['title']) ? trim((string)$it['title']) : '',
          'link'  => isset($it['link']) ? trim((string)$it['link']) : '',
          'desc'  => isset($it['description']) ? news_ent((string)$it['description']) : '',
          'cat'   => '',
          'at'    => $at
        );
      }
    } else {
      $items = news_parse_rss($body);
    }
  }
  if (!$items) {
    if (is_file($cacheFile)) {
      $old = @file_get_contents($cacheFile);
      if ($old !== false && $old !== '') {
        header('X-News-Cache: stale');
        echo $old;
        exit;
      }
    }
    news_out(502, '新闻源暂时没响应', null);
  }
  $out = json_encode(array('code' => 200, 'message' => $isRm ? 'remoshuang rss' : 'whatshot rss', 'data' => $items));
  @file_put_contents($cacheFile, $out, LOCK_EX);
  header('X-News-Cache: miss');
  echo $out;
  exit;
}

$j = $body !== '' ? @json_decode($body, true) : null;
if (!is_array($j) || !isset($j['code']) || (int)$j['code'] !== 200) {
  /* 上游挂了或被限流：手里有旧缓存就先用旧的（标 stale），一片空白比旧一点更难受 */
  if (is_file($cacheFile)) {
    $old = @file_get_contents($cacheFile);
    if ($old !== false && $old !== '') {
      header('X-News-Cache: stale');
      echo $old;
      exit;
    }
  }
  news_out(502, '新闻源暂时没响应', null);
}

@file_put_contents($cacheFile, $body, LOCK_EX);
header('X-News-Cache: miss');
echo $body;
