<?php
/* 今日新闻 · 同源转发（v229，无状态、不存站）
 *
 * 为什么要有这一层：新闻内容全部来自公开的 60s API（github.com/vikiboss/60s）。
 * 浏览器直连 60s 有两个麻烦：① 它按 IP 限流（连续刷几下就 429）；② 有些网络环境连不上。
 * 这里只做「只读转发 + 10 分钟临时缓存」——缓存文件放系统临时目录（sys_get_temp_dir），
 * 不落站点目录、不进仓库，过期自动被下一次请求覆盖，等于全站访客共用一份临时副本。
 *
 * 只认白名单里的 5 个源，不透传任意 URL（防 SSRF）；只接 GET。
 * 主机是 PHP 5.2（IIS FastCGI）：没有短数组 / 闭包 / ??，全按老语法写。
 * 返回体原样透传 60s 的 JSON：{code:200, message, data}；上游失败回 {code:502}。
 */
date_default_timezone_set('Asia/Shanghai');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');

define('NEWS_BASE', 'https://60s.viki.moe');
define('NEWS_TTL', 600);   /* 10 分钟 */

/* 前端 p 参数 → 60s 路径。加新源只改这一张表（v232 扩成 8 个热榜源（bili/rednote/ai 上游不稳，不挂）） */
$NEWS_MAP = array(
  '60s'     => '/v2/60s',
  'history' => '/v2/today-in-history',
  'baidu'   => '/v2/baidu/hot',
  'weibo'   => '/v2/weibo',
  'douyin'  => '/v2/douyin',
  'zhihu'   => '/v2/zhihu',
  'toutiao' => '/v2/toutiao',
  'tieba'   => '/v2/baidu/tieba',
  'itnews'  => '/v2/it-news',
  'hacker'  => '/v2/hacker-news/top'
);

function news_out($code, $message, $data) {
  echo json_encode(array('code' => $code, 'message' => $message, 'data' => $data));
  exit;
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
if ($method !== 'GET') news_out(405, '只接受 GET', null);

$p = isset($_GET['p']) ? (string)$_GET['p'] : '';
if (!isset($NEWS_MAP[$p])) news_out(400, '不认识的新闻源', null);
$url = NEWS_BASE . $NEWS_MAP[$p];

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
/* v232：上游 60s 按 IP 短时限流很凶（返回 429）—— 遇到 429 等 1.2 秒重试一次，
   别让一个源偶发 429 就在页面上变成「没拉到」。 */
for ($try = 0; $try < 2; $try++) {
  $res = false;
  $status = 0;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
    curl_setopt($ch, CURLOPT_TIMEOUT, 9);
    curl_setopt($ch, CURLOPT_USERAGENT, $ua);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
    $res = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    /* 不调 curl_close：PHP 8.5 起它已废弃且会打 Deprecated 噪声；
       句柄在请求结束自动释放，PHP 5.2 上也一样。 */
  } else {
    $ctx = stream_context_create(array(
      'http' => array('method' => 'GET', 'timeout' => 9, 'user_agent' => $ua, 'ignore_errors' => true),
      'ssl'  => array('verify_peer' => false, 'verify_peer_name' => false)
    ));
    $res = @file_get_contents($url, false, $ctx);
    $status = is_string($res) && $res !== '' ? 200 : 0;
  }
  $body = ($status === 200 && is_string($res)) ? $res : '';
  $jj = $body !== '' ? @json_decode($body, true) : null;
  $limited = ($status === 429) || (is_array($jj) && isset($jj['code']) && (int)$jj['code'] === 429);
  if (!$limited) break;
  if ($try === 0) { $body = ''; usleep(1200000); }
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
