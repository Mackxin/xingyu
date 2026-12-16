<?php
/* 自建访客统计 · 汇总（v219；v221 加独立访问密码）
 *
 * 读 api/visits/*.tsv（api/hit.php 写的），汇总成 JSON 给后台「📈 访问」页签。
 * 用法：GET api/stats.php?days=30，请求头 X-Visit-Key: <访问密码>（不放 URL，免得进日志）。
 * 密码是单独一道锁，不是后台口令 —— 后台口令是公开的，仓库也是公开的，所以
 * 密码哈希绝不放这里，只放服务器上的 api/visit-key.php（.gitignore 挡着，不进仓库）。
 * 只回聚合数：每日 PV/UV、热门页面、来源域名、设备档 —— 不回任何单条记录、不回 IP。
 * PHP 5.2 语法。
 */
date_default_timezone_set('Asia/Shanghai');

define('V_DIR', dirname(__FILE__) . '/visits');
define('V_KEY_FILE', dirname(__FILE__) . '/visit-key.php');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function v_json($code, $arr) {
  header('HTTP/1.1 ' . $code);
  echo json_encode($arr);
  exit;
}

/* 没配置密码文件 → 503；暴露「缺文件」比默默放行安全（也可当作补传提醒） */
if (!is_readable(V_KEY_FILE)) {
  v_json('503 Service Unavailable', array('error' => 'key_not_configured'));
}
include V_KEY_FILE;
if (!defined('V_KEY_SALT') || !defined('V_KEY_HASH') || strlen((string)V_KEY_HASH) !== 64) {
  v_json('503 Service Unavailable', array('error' => 'key_not_configured'));
}

/* PHP 5.2 没有 hash_equals：两边先各自 sha1 再比，长度固定、不随位置提前返回 */
function v_key_ok($k) {
  if (!is_string($k) || $k === '') return false;
  $a = sha1(hash('sha256', V_KEY_SALT . $k));
  $b = sha1(strtolower((string)V_KEY_HASH));
  if (strlen($a) !== strlen($b)) return false;
  $diff = 0;
  for ($i = 0; $i < strlen($a); $i++) $diff |= ord($a[$i]) ^ ord($b[$i]);
  return $diff === 0;
}

$key = isset($_SERVER['HTTP_X_VISIT_KEY']) ? (string)$_SERVER['HTTP_X_VISIT_KEY'] : '';
if (!v_key_ok($key)) {
  /* 错就慢 1 秒，给在线猜密码加点成本（12 位随机密码本来也猜不中） */
  if ($key !== '') sleep(1);
  v_json('403 Forbidden', array('error' => 'bad key'));
}

$days = isset($_GET['days']) ? (int)$_GET['days'] : 30;
if ($days < 1) $days = 1;
if ($days > 90) $days = 90;

$files = array();
if (is_dir(V_DIR)) {
  $all = glob(V_DIR . '/*.tsv');
  if (is_array($all)) {
    sort($all);
    $files = array_slice($all, -$days);
  }
}

$daily = array();      /* date => array('pv'=>, 'uv'=>) */
$pages = array();      /* path => pv */
$refs = array();       /* ref => pv */
$dev = array('m' => 0, 't' => 0, 'd' => 0);
$uvAll = array();      /* fp => 1 跨天去重 */
$pvSum = 0;

foreach ($files as $f) {
  $d = basename($f, '.tsv');
  $seenToday = array();
  $pv = 0;
  $fh = @fopen($f, 'rb');
  if (!$fh) continue;
  while (($line = fgets($fh)) !== false) {
    $c = explode("\t", rtrim($line, "\r\n"));
    if (count($c) < 5) continue;
    $pv++;
    $p = $c[1];
    $r = $c[2];
    $v = $c[3];
    $fp = $c[4];
    if (!isset($pages[$p])) $pages[$p] = 0;
    $pages[$p]++;
    if ($r !== '-') { if (!isset($refs[$r])) $refs[$r] = 0; $refs[$r]++; }
    if (isset($dev[$v])) $dev[$v]++;
    $seenToday[$fp] = 1;
    $uvAll[$fp] = 1;
  }
  fclose($fh);
  $daily[] = array('d' => $d, 'pv' => $pv, 'uv' => count($seenToday));
  $pvSum += $pv;
}

/* 补全没有数据的日子：图表上「0」和「没这天」要分得清 */
$filled = array();
$today = strtotime(date('Y-m-d'));
for ($i = $days - 1; $i >= 0; $i--) {
  $key = date('Y-m-d', $today - $i * 86400);
  $filled[$key] = array('d' => $key, 'pv' => 0, 'uv' => 0);
}
foreach ($daily as $row) $filled[$row['d']] = $row;
$dailyOut = array_values($filled);

function v_top($arr, $n) {
  arsort($arr);
  $out = array();
  $i = 0;
  foreach ($arr as $k => $v) {
    $out[] = array('k' => $k, 'v' => $v);
    $i++;
    if ($i >= $n) break;
  }
  return $out;
}

$totalUv = count($uvAll);

v_json('200 OK', array(
  'days'   => $dailyOut,
  'pages'  => v_top($pages, 15),
  'refs'   => v_top($refs, 10),
  'dev'    => $dev,
  'totals' => array(
    'pv'      => $pvSum,
    'uv'      => $totalUv,
    'window'  => $days,
    'files'   => count($files),
  ),
));
