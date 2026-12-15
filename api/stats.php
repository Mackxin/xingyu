<?php
/* 自建访客统计 · 汇总（v219）
 *
 * 读 api/visits/*.tsv（api/hit.php 写的），汇总成 JSON 给后台「📈 访问」页签。
 * 用法：GET api/stats.php?key=口令&days=30（days 1~90，默认 30）
 * 只回聚合数：每日 PV/UV、热门页面、来源域名、设备档 —— 不回任何单条记录、不回 IP。
 * PHP 5.2 语法。
 */
date_default_timezone_set('Asia/Shanghai');

define('V_DIR', dirname(__FILE__) . '/visits');
define('V_KEY', 'xingyu');   /* 跟后台默认口令一致；要改：这里 + 后台「访问」页签里填新口令 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');

function v_json($code, $arr) {
  header('HTTP/1.1 ' . $code);
  echo json_encode($arr);
  exit;
}

$key = isset($_GET['key']) ? (string)$_GET['key'] : '';
if ($key !== V_KEY) v_json('403 Forbidden', array('error' => 'bad key'));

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
