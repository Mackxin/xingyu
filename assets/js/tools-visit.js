/* 工具页访问统计（v223）
 * 5 个工具页是独立 html（不加载 app.js），所以自己发一次 1×1 像素到 api/hit.php，
 * 否则后台「访问统计」里看不到工具页被打开过。
 * 用法：在工具页 </body> 前放 <script src="../js/tools-visit.js?v=223" data-tool="dice"></script>
 * 路径记成 /tools/<data-tool>；来源靠 document.referrer（外站才记，站内跳转记成 -）。
 * 跟主站一个规矩：不种 cookie、不带任何 ID；本地 / file:// 不发。 */
(function () {
  var s = document.currentScript;
  if (!s) {
    var a = document.getElementsByTagName('script');
    s = a[a.length - 1];
  }
  var id = s && s.getAttribute ? (s.getAttribute('data-tool') || '') : '';
  if (!id) return;
  if (!/^https?:$/.test(location.protocol)) return;
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  var ref = '';
  try {
    if (document.referrer) {
      var h = new URL(document.referrer).hostname.replace(/^www\./, '');
      var own = location.hostname.replace(/^www\./, '');
      if (h && h !== own) ref = h;
    }
  } catch (e) {}
  var img = new Image();
  img.src = '/api/hit.php?p=' + encodeURIComponent('/tools/' + id) +
            '&r=' + encodeURIComponent(ref) +
            '&s=' + (window.innerWidth || 0) +
            '&_=' + Date.now();
})();
