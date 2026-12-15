<?php
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
echo 'php=', PHP_VERSION, "\n";
echo 'sapi=', PHP_SAPI, "\n";
foreach (['api', 'api/visits'] as $d) {
  $p = __DIR__ . '/' . $d;
  if (basename($d) === 'visits') { @mkdir($p, 0755); }
  echo $d, ' exists=', (int)is_dir($p), ' writable=', (int)is_writable($p), "\n";
}
$t = __DIR__ . '/visits/_t.txt';
$ok = @file_put_contents($t, "ok\n");
echo 'write=', var_export($ok, true), ' read=', var_export(@file_get_contents($t), true), "\n";
@unlink($t);
echo 'flock=', (int)function_exists('flock'), ' gethostbyname_ok=', (int)(@$_SERVER['REMOTE_ADDR'] !== ''), "\n";
