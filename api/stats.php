<?php
/* 自建访客统计 · 汇总（v219；v221 加独立访问密码；v222 加详细维度）
 *
 * 读 api/visits/*.tsv（api/hit.php 写的），汇总成 JSON 给后台「📈 访问」页签。
 * 用法：GET api/stats.php?days=30，请求头 X-Visit-Key: <访问密码>（不放 URL，免得进日志）。
 * 密码是单独一道锁，不是后台口令 —— 后台口令是公开的，仓库也是公开的，所以
 * 密码哈希绝不放这里，只放服务器上的 api/visit-key.php（.gitignore 挡着，不进仓库）。
 * 只回聚合数 + 最近 20 次的 时间/页面/来源/设备档：不回指纹、不回 IP、不回 UA。
 * PHP 5.2 语法（没有闭包 / 短数组 / ??）。
 *
 * v222 多给的维度：
 *   today（今天 PV/UV + 每小时）· yesterday（跟昨天比）
 *   hours（窗口内 24 小时分布）· weekday（周一到周日）
 *   recent（最近 20 次打开）· directPv（直接打开/站内跳转的次数）
 *   days[] 每天多 nu（当天首次出现）/ ru（之前来过）
 *   totals 多 nu（只来过 1 天）/ ru（来过 ≥2 天）/ depth（人均打开几页）
 *
 * v223 多给的维度：
 *   tools[]（独立工具页，路径 /tools/<名>：PV 打开次数 + UV 访客人数）
 *   days[] 每天多 di（直接打开/站内跳转次数）/ ex（外站来源次数）—— 来源构成按天走势
 */
date_default_timezone_set('Asia/Shanghai');

define('V_DIR', dirname(__FILE__) . '/visits');
define('V_KEY_FILE', dirname(__FILE__) . '/visit-key.php');
/* v239：日志保留天数。hit.php 每天只写不删，时间长了主机磁盘会被一天天占满；
   看板最多看 90 天，留 180 天足够，超期的在认证通过后顺手清掉。 */
define('V_KEEP_DAYS', 180);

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

$all = array();
$files = array();
if (is_dir(V_DIR)) {
  $g = glob(V_DIR . '/*.tsv');
  if (is_array($g)) {
    sort($g);
    /* v239：清掉超过保留期的旧日志（只清 YYYY-MM-DD.tsv 这种一天一份的，别的文件不动） */
    $cutoff = strtotime(date('Y-m-d')) - V_KEEP_DAYS * 86400;
    $keep = array();
    foreach ($g as $f) {
      $bn = basename($f, '.tsv');
      if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $bn) && strtotime($bn) !== false && strtotime($bn) < $cutoff) {
        @unlink($f);
        continue;
      }
      $keep[] = $f;
    }
    $g = $keep;
    $all = $g;
    $files = array_slice($g, -$days);
  }
}

/* 单日只数 PV 和 UV（给「较昨天」用：窗口只选 1 天时昨天不在 files 里） */
function v_quick_day($file) {
  $pv = 0;
  $seen = array();
  $fh = @fopen($file, 'rb');
  if (!$fh) return array('pv' => 0, 'uv' => 0);
  while (($line = fgets($fh)) !== false) {
    $c = explode("\t", rtrim($line, "\r\n"));
    if (count($c) < 5) continue;
    $pv++;
    $seen[$c[4]] = 1;
  }
  fclose($fh);
  return array('pv' => $pv, 'uv' => count($seen));
}

$daily = array();      /* d => row */
$pages = array();      /* path => pv */
$refs = array();       /* ref => pv（只记外站） */
$dev = array('m' => 0, 't' => 0, 'd' => 0);
$fpDays = array();     /* fp => 在窗口里出现过几天（定「只来 1 天 / 来过 ≥2 天」） */
$ever = array();       /* fp => 1 窗口内第一次出现（定每天 nu） */
$toolsPv = array();    /* slug => PV（路径 /tools/<slug>） */
$toolsUv = array();    /* slug => array(fp => 1) */
$hourAll = array();    /* 0..23 窗口内按小时累计 PV */
$hourToday = array();  /* 0..23 今天按小时 */
for ($i = 0; $i < 24; $i++) { $hourAll[$i] = 0; $hourToday[$i] = 0; }
$wdAll = array(0, 0, 0, 0, 0, 0, 0);   /* 周一=0 … 周日=6 */
$pvSum = 0;
$todayStr = date('Y-m-d');
$todayRow = array('d' => $todayStr, 'pv' => 0, 'uv' => 0, 'nu' => 0, 'ru' => 0);

foreach ($files as $f) {
  $d = basename($f, '.tsv');
  $seenDay = array();
  $nu = 0;
  $pv = 0;
  $di = 0;               /* 当天直接打开 / 站内跳转 */
  $ex = 0;               /* 当天外站来源 */
  $fh = @fopen($f, 'rb');
  if (!$fh) continue;
  while (($line = fgets($fh)) !== false) {
    $c = explode("\t", rtrim($line, "\r\n"));
    if (count($c) < 5) continue;
    $ts = (int)$c[0];
    $p = $c[1];
    /* 老数据里可能混着 /home 和 /（hit.php 现在会归一，这里再兜一层，榜单别拆成两条） */
    if ($p === '/home' || $p === '/home/') $p = '/';
    $r = $c[2];
    $v = $c[3];
    $fp = $c[4];
    $pv++;
    if (!isset($pages[$p])) $pages[$p] = 0;
    $pages[$p]++;
    if ($r !== '-') {
      if (!isset($refs[$r])) $refs[$r] = 0;
      $refs[$r]++;
      $ex++;
    } else {
      $di++;
    }
    if (strpos($p, '/tools/') === 0 && strlen($p) > 7) {
      $slug = substr($p, 7);
      if (!isset($toolsPv[$slug])) { $toolsPv[$slug] = 0; $toolsUv[$slug] = array(); }
      $toolsPv[$slug]++;
      $toolsUv[$slug][$fp] = 1;
    }
    if (isset($dev[$v])) $dev[$v]++;
    $hh = (int)date('G', $ts);
    if ($hh < 0 || $hh > 23) $hh = 0;
    $hourAll[$hh]++;
    $wd = (int)date('N', $ts);          /* 1=周一 … 7=周日 */
    if ($wd >= 1 && $wd <= 7) $wdAll[$wd - 1]++;
    if ($d === $todayStr) $hourToday[$hh]++;
    if (!isset($seenDay[$fp])) {
      $seenDay[$fp] = 1;
      if (!isset($fpDays[$fp])) $fpDays[$fp] = 1;
      else $fpDays[$fp]++;
      if (!isset($ever[$fp])) { $ever[$fp] = 1; $nu++; }
    }
  }
  fclose($fh);
  $uvDay = count($seenDay);
  $row = array('d' => $d, 'pv' => $pv, 'uv' => $uvDay, 'nu' => $nu, 'ru' => $uvDay - $nu, 'di' => $di, 'ex' => $ex);
  $daily[$d] = $row;
  if ($d === $todayStr) $todayRow = $row;
  $pvSum += $pv;
}

$totalUv = count($fpDays);
$retUv = 0;
foreach ($fpDays as $cnt) { if ($cnt >= 2) $retUv++; }
$newUv = $totalUv - $retUv;

/* 补全没有数据的日子：图表上「0」和「没这天」要分得清 */
$filled = array();
$todayTs = strtotime($todayStr);
for ($i = $days - 1; $i >= 0; $i--) {
  $key = date('Y-m-d', $todayTs - $i * 86400);
  $filled[$key] = array('d' => $key, 'pv' => 0, 'uv' => 0, 'nu' => 0, 'ru' => 0, 'di' => 0, 'ex' => 0);
}
foreach ($daily as $dk => $row) $filled[$dk] = $row;
$dailyOut = array_values($filled);

/* 昨天（窗口只有 1 天时昨天不在 files 里，单独扫一下那个文件） */
$yStr = date('Y-m-d', $todayTs - 86400);
if (isset($daily[$yStr])) {
  $yRow = $daily[$yStr];
} else {
  $yf = V_DIR . '/' . $yStr . '.tsv';
  $yq = is_file($yf) ? v_quick_day($yf) : array('pv' => 0, 'uv' => 0);
  $yRow = array('d' => $yStr, 'pv' => $yq['pv'], 'uv' => $yq['uv']);
}

/* 最近 20 次打开：拿最新那份文件，从最后一行往前读 */
$recent = array();
$lastFile = count($all) ? $all[count($all) - 1] : '';
if ($lastFile !== '' && is_file($lastFile)) {
  $lines = @file($lastFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
  if (is_array($lines)) {
    for ($i = count($lines) - 1; $i >= 0 && count($recent) < 20; $i--) {
      $c = explode("\t", $lines[$i]);
      if (count($c) < 5) continue;
      $ts = (int)$c[0];
      $recent[] = array(
        't'  => date('H:i', $ts),
        'd'  => date('m/d', $ts),
        'dd' => date('Y-m-d', $ts),
        'p'  => $c[1],
        'r'  => $c[2],
        'v'  => $c[3],
      );
    }
  }
}

/* 工具页汇总（v223）：PV + UV，按 UV 高到低排；UV 相同看 PV */
$toolsOut = array();
foreach ($toolsPv as $slug => $tpv) {
  $toolsOut[] = array('k' => $slug, 'pv' => $tpv, 'uv' => count($toolsUv[$slug]));
}
usort($toolsOut, 'v_tool_cmp');

/* 来源里的「直接打开 / 站内跳转」= 总 PV − 外站来源次数 */
$directPv = $pvSum - array_sum($refs);
if ($directPv < 0) $directPv = 0;

function v_tool_cmp($a, $b) {
  if ($a['uv'] !== $b['uv']) return ($a['uv'] > $b['uv']) ? -1 : 1;
  if ($a['pv'] !== $b['pv']) return ($a['pv'] > $b['pv']) ? -1 : 1;
  return strcmp($a['k'], $b['k']);
}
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

v_json('200 OK', array(
  'days'      => $dailyOut,
  'pages'     => v_top($pages, 20),
  'refs'      => v_top($refs, 10),
  'directPv'  => $directPv,
  'tools'     => $toolsOut,
  'dev'       => $dev,
  'hours'     => $hourAll,
  'weekday'   => $wdAll,
  'recent'    => $recent,
  'today'     => array(
    'd'     => $todayStr,
    'pv'    => $todayRow['pv'],
    'uv'    => $todayRow['uv'],
    'nu'    => $todayRow['nu'],
    'ru'    => $todayRow['ru'],
    'hours' => $hourToday,
  ),
  'yesterday' => array('d' => $yStr, 'pv' => $yRow['pv'], 'uv' => $yRow['uv']),
  'totals'    => array(
    'pv'     => $pvSum,
    'uv'     => $totalUv,
    'nu'     => $newUv,
    'ru'     => $retUv,
    'window' => $days,
    'files'  => count($files),
    'depth'  => ($totalUv > 0 ? round($pvSum / $totalUv, 1) : 0),
  ),
  'now'       => date('Y-m-d H:i'),
));
