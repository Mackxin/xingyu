<?php
/* 自建访客统计 · 记一次浏览（v219）
 *
 * 为什么自己写：站点是纯静态 + 国内虚拟主机，能跑的唯一服务端就是这台 IIS 上的
 * PHP 5.2（isapi）。不接第三方统计，所以照 GoatCounter 的思路自己记：
 *   - 不种 cookie、不存原始 IP —— 只存「IP+UA+盐」sha1 的前 12 位做当日去重
 *   - 只记路径（hash 路由，到 #/post/xxx 这一级）、来源域名、屏宽档
 *   - 落盘 api/visits/YYYY-MM-DD.tsv，一行一次浏览：时间 \t 路径 \t 来源 \t 设备档 \t 指纹
 *
 * 前端拿 1×1 gif 的 Image() 请求它，所以这里不管走哪条分支都返回一张 gif。
 * PHP 5.2：没有短数组、没有闭包、没有 hash_equals —— 全按老语法写。
 */
date_default_timezone_set('Asia/Shanghai');

define('V_DIR', dirname(__FILE__) . '/visits');
define('V_SALT', '14c8132e427a371e');
define('V_MAX_BYTES', 3145728);   /* 单日文件上限 3MB，超了只回 gif 不再写，防被人刷爆磁盘 */
define('V_COOL', 1800);           /* 同指纹同路径 30 分钟内只计一次 PV */

function v_out() {
  header('Content-Type: image/gif');
  header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
  header('Pragma: no-cache');
  header('Expires: 0');
  /* 43 字节透明 1×1 gif */
  echo base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
  exit;
}

function v_own_host($h) {
  /* v239：老域名 yihaozhan.xyz 2026-12-14 才撤，撤之前打开的老页面里 Referer 还是它；
     不认的话那些页面发来的像素全被当成外站热链丢掉 */
  $own = array('yihaozhan.bond', 'www.yihaozhan.bond', 'yihaozhan.xyz', 'www.yihaozhan.xyz',
               'mackxin.github.io', '127.0.0.1', 'localhost');
  return in_array($h, $own, true);
}

$m = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
if ($m !== 'GET' && $m !== 'POST') v_out();

/* 机器人 / 测试工具不算人 */
$ua = isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '';
if ($ua === '') v_out();
if (preg_match('/bot|crawl|spider|slurp|bingpreview|facebookexternalhit|curl\/|wget\/|python|headless|monitor|lighthouse|preview/i', $ua)) v_out();

/* 只收自己站里发出来的请求（来源是别站的热链 / 刷量直接跳过）。
   注意：像素请求的 HTTP Referer 永远是本站页面自己；「访客从哪儿来」是前端另传的 r 参数。 */
$refFull = isset($_SERVER['HTTP_REFERER']) ? (string)$_SERVER['HTTP_REFERER'] : '';
$refHost = '';
if ($refFull !== '') {
  $rq = @parse_url($refFull);
  $refHost = isset($rq['host']) ? strtolower($rq['host']) : '';
  if ($refHost !== '' && !v_own_host($refHost)) v_out();
}
$externalHost = '';
$rParam = isset($_GET['r']) ? (string)$_GET['r'] : (isset($_POST['r']) ? (string)$_POST['r'] : '');
$rParam = trim($rParam);
if ($rParam !== '' && strlen($rParam) <= 120) {
  $rq2 = @parse_url(strpos($rParam, '://') === false ? 'http://' . $rParam : $rParam);
  $h2 = isset($rq2['host']) ? strtolower($rq2['host']) : '';
  if ($h2 !== '' && !v_own_host($h2)) $externalHost = $h2;
}

$src = $_GET;
if ($m === 'POST' && is_array($_POST)) $src = array_merge($src, $_POST);

/* 路径：前端传 location.hash 去掉 # 那一段（没有 hash 就是 /） */
$p = isset($src['p']) ? (string)$src['p'] : '/';
$p = str_replace("\t", ' ', $p);
$p = preg_replace('/[^\x20-\x7e\x80-\xff]/', '', $p);   /* 控制字符全部剔掉，中文（UTF-8）保留 */
if (function_exists('mb_substr')) { $p = mb_substr($p, 0, 80, 'UTF-8'); } else { $p = substr($p, 0, 120); }
$p = trim($p);
if ($p === '') $p = '/';
if ($p[0] !== '/') { /* #/nav → /nav；#/ → / */ $p = '/' . ltrim($p, '#/'); }
if (strlen($p) > 1) $p = rtrim($p, '/');
if ($p === '/home') $p = '/';                 /* 首页两种写法归一，后台榜上不拆成两条 */

/* 来源域名：只留外站（前端传的 r）；站内跳转记成 - */
$ref = '-';
if ($externalHost !== '') {
  $ref = preg_replace('/^www\./', '', $externalHost);
  $ref = preg_replace('/[^a-z0-9\.\-]/', '', $ref);
  $ref = substr($ref, 0, 40);
  if ($ref === '') $ref = '-';
}

/* 屏宽档：手机 <640 / 平板 <1000 / 桌面 */
$sw = isset($src['s']) ? (int)$src['s'] : 0;
$dev = $sw > 0 && $sw < 640 ? 'm' : ($sw >= 1000 ? 'd' : 't');

/* 访客指纹：当日去重 + 30 分钟冷却用，不可逆 */
/* v239：只认 REMOTE_ADDR，不再采信 X-Forwarded-For —— 那个头谁都能自己填，
   随便换个值就能绕开「同指纹 30 分钟冷却」刷 PV，也能把别人的指纹顶掉。
   这台主机是直连访客的，REMOTE_ADDR 就是真实来源。 */
$ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '';
$fp = substr(sha1($ip . '|' . $ua . '|' . V_SALT), 0, 12);

$now = time();
$file = V_DIR . '/' . date('Y-m-d', $now) . '.tsv';

if (!is_dir(V_DIR)) @mkdir(V_DIR, 0755);
if (!is_dir(V_DIR) || !is_writable(V_DIR)) v_out();
if (is_file($file) && filesize($file) > V_MAX_BYTES) v_out();

/* 同指纹同路径 30 分钟内只记一次（防刷新刷 PV；扫当天文件已足够小） */
if (is_file($file)) {
  $fh = @fopen($file, 'rb');
  if ($fh) {
    while (($line = fgets($fh)) !== false) {
      $c = explode("\t", rtrim($line, "\r\n"));
      if (count($c) < 5) continue;
      if ($c[4] === $fp && $c[1] === $p && ($now - (int)$c[0]) < V_COOL) { fclose($fh); v_out(); }
    }
    fclose($fh);
  }
}

$row = $now . "\t" . $p . "\t" . $ref . "\t" . $dev . "\t" . $fp . "\n";
@file_put_contents($file, $row, FILE_APPEND | LOCK_EX);

v_out();
