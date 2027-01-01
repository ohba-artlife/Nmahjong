/* Nmahjong 第二実装（JavaScript）の ruleset 2.0：検査・正規形・id・時間を除いた id。
   Python 実装（nmahjong/ruleset2.py の検査の部分）を同じ手順で移したもの。エラーの文も同じ。
   Python と同じ結果になることを js/test_ruleset2.js で確かめる。nmahjong.js と bundled.js が要る。
   Node（require）とブラウザ（<script>、グローバル NMAHJONG_RULESET2）の両方で動く。
   生成物：js/src/rs2_*.js をつないだもの（tools/gen_js_ruleset2.py）。直すときは src を直す。
   無いもの：1.x → 2.0 の変換（Python の ruleset2.convert、コマンド ruleset convert）。 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("./nmahjong.js"), require("./bundled.js"));
  else root.NMAHJONG_RULESET2 = factory(root.NMAHJONG, root.NMAHJONG_BUNDLE);
})(typeof globalThis !== "undefined" ? globalThis : this, function (NM, BUNDLE) {
  "use strict";
