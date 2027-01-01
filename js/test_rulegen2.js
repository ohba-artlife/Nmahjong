/* ルールを作る画面（tools/rulegen2.html）の中のプログラムを、ブラウザの代わりの簡単な台（下の偽の document）の上で動かす。
   見るもの：同梱の 2.0 のルール 51 本を雛形に選んで、どれも検査を通り、id が同梱の id と同じ。項目を変えると id が変わり、
   誤った値はエラーとして出て、ダウンロードが止まる。画面の見た目は、ブラウザで人が確かめる。 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const g = globalThis;
g.NMAHJONG = require("./nmahjong.js"); g.NMAHJONG_BUNDLE = require("./bundled.js"); g.NMAHJONG_BUNDLE2 = require("./bundled2.js");
g.NMAHJONG_RULESET2 = require("./nmahjong-ruleset2.js"); g.NMAHJONG_GAME = require("./nmahjong-game.js");
class El {
  constructor(tag) { this.tag = tag; this.children = []; this.listeners = {}; this.style = {}; this.options = []; this.value = ""; this.checked = false; this.textContent = ""; this._html = ""; this._cls = new Set();
    this.classList = { toggle: (c, on) => { if (on) this._cls.add(c); else this._cls.delete(c); }, contains: c => this._cls.has(c) }; }
  appendChild(c) { this.children.push(c); if (c && c.isOption) this.options.push(c); return c; }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  fire(ev) { for (const fn of this.listeners[ev] || []) fn({ target: this }); }
  set innerHTML(v) { this._html = v; if (v === "") this.children = []; }
  get innerHTML() { return this._html; }
  querySelector(sel) { const m = /<small>([\s\S]*)<\/small>/.exec(this.children.map(c => c._html || "").join("")); return { textContent: m ? m[1] : "" }; }
  click() { this.fire("click"); }
}
const byId = {};
g.document = { getElementById: id => (byId[id] = byId[id] || new El(id)), createElement: tag => new El(tag), createTextNode: t => ({ text: t }) };
g.Option = function (text, value) { this.isOption = true; this.text = text; this.value = value; };
g.window = g; g.scrollY = 0; g.scrollTo = () => {}; g.alert = m => { throw new Error("alert: " + m); };
const html = fs.readFileSync(path.join(__dirname, "..", "tools", "rulegen2.html"), "utf8");
const scripts = html.split("<script>").slice(1).map(s => s.split("</script>")[0]);
assert.strictEqual(scripts.length, 1);
(0, eval)(scripts[0]);
const P = g.NM_RULEGEN2, $ = id => byId[id], B2 = g.NMAHJONG_BUNDLE2, R2 = g.NMAHJONG_RULESET2;
let n = 0;
for (const rs of B2.rulesets) {                       // 雛形を 1 本ずつ選ぶ：検査を通り、id が同梱の id と同じ、名前もそのまま
  $("base").value = rs.id; $("base").fire("change");
  assert.strictEqual($("status").textContent, "OK", rs.name + ": " + $("errors").textContent);
  assert.strictEqual($("id").textContent, rs.id, rs.name);
  assert.strictEqual($("name").value, rs.name);
  assert.ok(P.rows().length > 100);
  n++;
}
const pick = p => P.rows().find(r => r.path === p);
const edit = (p, set) => { const r = pick(p); assert.ok(r, p); set(r.input); P.onEdit(r.r, r.input, r.kind); };
$("base").value = B2.rulesets.find(r => r.name === "tenhou-4p-hanchan-red").id; $("base").fire("change");
const id0 = $("id").textContent;
edit("game_rules.furiten.riichi", i => { i.value = "forbidden"; });                                  // 形式 2 の項目（選ぶ）
assert.strictEqual($("status").textContent, "OK", $("errors").textContent); assert.notStrictEqual($("id").textContent, id0);
assert.strictEqual($("name").value, "tenhou-4p-hanchan-red-custom");
assert.strictEqual(P.cur.game_rules.furiten.riichi, "forbidden");
edit("game_rules.furiten.riichi", i => { i.value = "allowed"; });                                    // 既定値に戻すと、書かない形に戻り、id も元に戻る
assert.strictEqual($("id").textContent, id0); assert.ok(!("furiten" in P.cur.game_rules) || !("riichi" in P.cur.game_rules.furiten));
edit("game_rules.flow.dealer_pass", i => { i.value = '{"kind":"forced","from_honba":5,"honba":"clear"}'; });      // 部品（JSON）
assert.strictEqual($("status").textContent, "OK", $("errors").textContent);
assert.ok($("unsup").children.some(c => /親流し/.test(c.textContent)));                               // 進行役が従わない設定として出る
edit("game_rules.flow.dealer_pass", i => { i.value = '{"kind":"forced","from_honba":5}'; });           // 必須の抜け：エラーが出て、ダウンロードが止まる
assert.strictEqual($("status").textContent, "NG"); assert.ok(/dealer_pass\/honba: 必須/.test($("errors").textContent), $("errors").textContent); assert.strictEqual($("download").disabled, true);
assert.strictEqual($("id").textContent, "—"); assert.strictEqual($("idt").textContent, "—"); assert.strictEqual($("fname").textContent, "");      // 検査を通らない間は、id・ファイル名を出さない
edit("game_rules.flow.dealer_pass", i => { i.value = ""; });                                          // 空にすると、書かない
assert.strictEqual($("id").textContent, id0);
edit("timing.game", i => { i.value = '{"limit_ms":3600000,"then":{"during_hand":0,"between_hands":0}}'; });      // 時間
assert.strictEqual($("status").textContent, "OK", $("errors").textContent);
assert.notStrictEqual($("id").textContent, id0);
assert.strictEqual($("idt").textContent, R2.idWithoutTime(B2.rulesets.find(r => r.name === "tenhou-4p-hanchan-red")));          // 時間を除いた id は、時間を足す前と同じ
edit("game_rules.flow.chi", i => { i.checked = false; });                                             // 引き継ぐ項目（真偽）
assert.strictEqual(P.cur.game_rules.flow.chi, false); assert.strictEqual($("status").textContent, "OK", $("errors").textContent);
edit("settlement.uma", i => { i.value = "[30,10,-10,-30]"; });                                        // 引き継ぐ項目（JSON）
assert.strictEqual($("status").textContent, "OK", $("errors").textContent);
edit("settlement.uma", i => { i.value = "[30,10,-10]"; });
assert.strictEqual($("status").textContent, "NG"); assert.ok(/settlement\.uma/.test($("errors").textContent));
edit("settlement.uma", i => { i.value = "[30,10,-10,-30]"; });
$("suffix").value = "Tokyo 2"; $("suffix").fire("input");
assert.strictEqual($("name").value, "tenhou-4p-hanchan-red-custom-tokyo-2");
const fin = P.finalized(); R2.validate(fin);
assert.strictEqual($("fname").textContent, `${fin.name}_${fin.id.slice(7)}.ruleset.json`);
P.loadText(JSON.stringify(fin));                                                                      // 作ったファイルを読み込み直すと、同じ id
assert.strictEqual($("id").textContent, fin.id); assert.strictEqual($("status").textContent, "OK");
assert.throws(() => P.loadText('{"version":"1.0"}'), /形式 2/);
assert.throws(() => P.loadText('{"a":1,"a":2}'), /同じキー/);
{ const bad = JSON.parse(JSON.stringify(fin)); bad.game_rules.flow.nope = 1; assert.throws(() => P.loadText(JSON.stringify(bad)), /画面で直せない形[\s\S]*未知の項目/); }      // 知らないキーのあるファイルは、断って理由を見せる
{ const odd = JSON.parse(JSON.stringify(fin)); odd.name = "Foo_Bar"; P.loadText(JSON.stringify(odd)); assert.strictEqual($("name").value, "foo-bar"); assert.strictEqual($("status").textContent, "OK", $("errors").textContent); }      // 名前の形が合わないファイルは、形に合わせた名前にする
edit("end.cold_points", i => { i.value = "60000"; }); assert.strictEqual(P.cur.end.cold_points, 60000);
{ const r = P.rows().find(x => x.path === "end.cold_points"); if (r.kind === "number") { r.input.value = ""; P.onEdit(r.r, r.input, r.kind); assert.strictEqual(P.cur.end.cold_points, null); } }
/* 形式 2 の項目の説明・見本・書けない値の印 */
const UI = R2.ui, D2 = UI.desc2, FR = UI.formRows();
for (const r of FR) {                                 // 全部の項目に説明があり、選ぶ値の全部に説明がある（余りも無い）
  const e = D2[r.path]; assert.ok(e && e.d, "説明が無い: " + r.path);
  assert.deepStrictEqual(Object.keys(e.o || {}).sort(), (r.options || []).slice().sort(), "選ぶ値の説明: " + r.path);
}
assert.deepStrictEqual(Object.keys(D2).sort(), FR.map(r => r.path).sort());
const tenhou = B2.rulesets.find(r => r.name === "tenhou-4p-hanchan-red");
let nex = 0;
for (const [k, e] of Object.entries(D2)) for (const ex of e.ex || []) {      // 見本は、どれも、雛形（天鳳）に入れて検査を通る
  const c = JSON.parse(JSON.stringify(tenhou)); delete c.id; UI.applyExample(c, ex);
  R2.validate(R2.finalize(c)); nex++;
  assert.ok(ex.set.some(x => x[0] === k), "見本が自分の項目を書いていない: " + k);
}
$("base").value = tenhou.id; $("base").fire("change"); P.probeNow();
{ const r = pick("game_rules.furiten.river"); assert.ok(/自分の河によるフリテン/.test(r.small.textContent) && /discarded_only＝/.test(r.small.textContent) && /既定/.test(r.small.textContent)); }
{ const r = pick("game_rules.scoring.fixed_fu");     // 符計算をするルール：固定の符は書けない。欄を止めて、理由を出す
  assert.ok(r.tr.classList.contains("nowrite")); assert.strictEqual(r.input.disabled, true); assert.strictEqual(r.input.value, ""); assert.ok(/このルールでは書けない：符計算をしないルール/.test(r.why.textContent), r.why.textContent); }
{ const r = pick("game_rules.furiten.riichi");       // 一部の値だけ選べない：欄は止めず、理由を出す
  assert.ok(!r.tr.classList.contains("nowrite")); assert.ok(!r.input.disabled); assert.ok(/今は選べない値：open_only/.test(r.why.textContent), r.why.textContent);
  assert.ok(r.input.options.find(o => o.value === "open_only").text.includes("今は選べない")); assert.strictEqual(r.input.options.find(o => o.value === "forbidden").text, "forbidden"); }
{ const r = pick("game_rules.furiten.river"); assert.strictEqual(r.why.textContent, ""); assert.ok(!r.input.disabled); }
$("base").value = B2.rulesets.find(r => r.name === "zoo-3p").id; $("base").fire("change"); P.probeNow();      // 符計算をしないルール：固定の符を書ける
{ const r = pick("game_rules.scoring.fixed_fu"); assert.ok(!r.tr.classList.contains("nowrite")); assert.ok(!r.input.disabled); assert.strictEqual(String(r.input.value), "20"); assert.strictEqual(r.why.textContent, "");
  r.input.value = "30"; P.onEdit(r.r, r.input, r.kind); assert.strictEqual($("status").textContent, "OK", $("errors").textContent); assert.strictEqual(P.cur.game_rules.scoring.fixed_fu, 30); }
for (const rs of B2.rulesets) {                       // どの雛形でも：欄を止めた項目は、ファイルに書かれていない項目だけ。調べた後も id は同梱のまま
  $("base").value = rs.id; $("base").fire("change"); P.probeNow();
  for (const r of P.rows()) if (r.input.disabled) assert.strictEqual(UI.getAt(P.cur, r.path), undefined, rs.name + " " + r.path);
  assert.strictEqual($("id").textContent, rs.id);
}
$("base").value = tenhou.id; $("base").fire("change");
{ const r = pick("game_rules.flow.dealer_pass");     // 見本のボタン：押すと値が入り、検査を通る
  const box = r.tr.children[1].children[1]; assert.ok(box && box.children.length === 2 && /^見本：/.test(box.children[0].textContent));
  box.children[0].click(); assert.deepStrictEqual(P.cur.game_rules.flow.dealer_pass, { kind: "forced", from_honba: 5, honba: "clear" }); assert.strictEqual($("status").textContent, "OK", $("errors").textContent);
  assert.strictEqual(pick("game_rules.flow.dealer_pass").input.value, '{"kind":"forced","from_honba":5,"honba":"clear"}'); }
{ const r = pick("game_rules.penalties.acts"); r.tr.children[1].children[1].children[1].click();      // 足す見本：今ある行為は残る
  assert.ok(P.cur.game_rules.penalties.acts.tahai && P.cur.game_rules.penalties.acts.noten_riichi); assert.strictEqual($("status").textContent, "OK", $("errors").textContent); }
/* 監査（4 回目）の指摘の直し */
let asked = [], answer = true; g.confirm = m => { asked.push(m); return answer; };
let nEn = 0; const ngEn = [];
for (const name of ["tenhou-4p-hanchan-red", "tenhou-3p", "toutenkou-3p", "zoo-3p-2", "m-league"]) {      // 「◯◯.enabled」を外しても、行は消えず、検査を通る
  const rs0 = B2.rulesets.find(r => r.name === name); if (!rs0) continue;
  $("base").value = rs0.id; $("base").fire("change");
  for (const p of P.rows().filter(r => r.r.legacy && r.path.endsWith(".enabled") && r.input.checked).map(r => r.path)) {
    $("base").fire("change"); const n0 = P.rows().length;
    edit(p, i => { i.checked = false; });
    assert.ok(P.rows().length > 100, `${name} ${p}: 行が消えた（${n0} → ${P.rows().length}）`);
    assert.ok(pick(p), `${name} ${p}: 外した欄が消えた`); assert.strictEqual(pick(p).input.checked, false);
    assert.ok(!/未知の項目/.test($("errors").textContent), `${name} ${p}: ` + $("errors").textContent);      // 下の項目が残って「未知の項目」になる、が無い
    if ($("status").textContent !== "OK") ngEn.push(`${name} ${p}: ${$("errors").textContent}`);      // 通らないのは、ルールの決まりで外せない所だけ（下で数える）
    edit(p, i => { i.checked = true; });              // 入れ直せる
    assert.ok(P.rows().length > 100 && pick(p).input.checked === true, `${name} ${p}: 入れ直せない`);
    nEn++;
  }
}
assert.ok(nEn >= 10, "enabled の行: " + nEn);
for (const m of ngEn) assert.ok(/終わり方|でだけ書ける|書いてはならない|の時だけ|が要る/.test(m), m);
$("base").value = tenhou.id; $("base").fire("change");
edit("game_rules.flow.dealer_pass", i => { i.value = '{"kind":"forced","from_honba":5,"honba":"clear"}'; }); assert.strictEqual($("status").textContent, "OK");
edit("game_rules.flow.dealer_pass", i => { i.value = '{"kind":"forced","from_honba":5,"honba":"clear"'; });      // 読めない文字：前の値のまま OK にしない
assert.strictEqual($("status").textContent, "NG"); assert.ok(/dealer_pass: 欄の文字を読めない/.test($("errors").textContent), $("errors").textContent);
assert.strictEqual($("download").disabled, true); assert.strictEqual($("id").textContent, "—");
edit("game_rules.flow.dealer_pass", i => { i.value = ""; }); assert.strictEqual($("status").textContent, "OK", $("errors").textContent);
{ const r = pick("game_rules.scoring.honba_points"); r.input.value = ""; P.onEdit(r.r, r.input, r.kind); assert.strictEqual($("status").textContent, "NG"); assert.ok(/honba_points: 欄の文字を読めない/.test($("errors").textContent));
  r.input.value = "300"; P.onEdit(r.r, r.input, r.kind); assert.strictEqual($("status").textContent, "OK", $("errors").textContent); }
P.probeNow();                                         // JSON で書く既定の項目にも、書けない印
{ const r = pick("settlement.chips_cap.per_win"); assert.ok(r.input.disabled && /このルールでは書けない/.test(r.why.textContent), r.why.textContent); }
{ const r = pick("game_rules.claims.simultaneous"); assert.ok(r.input.disabled && /このルールでは書けない/.test(r.why.textContent), r.why.textContent); }
{ const r = pick("game_rules.yaku.common_winds"); assert.ok(!r.input.disabled); }
edit("game_rules.claims.precedence", i => { i.value = "first_declared_calls"; }); P.probeNow();
assert.ok(!pick("game_rules.claims.simultaneous").input.disabled);      // 書けるようになったら、欄は戻る
$("base").fire("change");
const exBtn = (p, i) => pick(p).tr.children[1].children[1].children[i];
asked = []; exBtn("timing.game", 1).click(); assert.strictEqual(asked.length, 1);      // 今ある値（"none"）を置き換える時は、先に確かめる
assert.strictEqual(P.cur.timing.game.limit_ms, 3600000);
answer = false; asked = []; exBtn("timing.game", 2).click(); assert.strictEqual(asked.length, 1); assert.strictEqual(P.cur.timing.game.limit_ms, 3600000); answer = true;      // 断ったら、変えない
asked = []; exBtn("game_rules.penalties.acts", 0).click(); assert.strictEqual(asked.length, 0);      // 足すだけの見本は、確かめない
exBtn("settlement.fees", 0).click(); exBtn("settlement.fees", 1).click(); exBtn("settlement.fees", 1).click();
assert.strictEqual(P.cur.settlement.fees.length, 2); assert.strictEqual($("status").textContent, "OK", $("errors").textContent);      // 参加費の見本は、行を足す（同じ行は足さない）
{ const c = JSON.parse(JSON.stringify(tenhou)); delete c.id; c.game_rules.penalties.acts.false_ron = { exposed: [{ results: [{ kind: "agari_houki", scope: "this_hand" }] }] };
  UI.applyExample(c, D2["game_rules.penalties.acts"].ex[0]); assert.ok(c.game_rules.penalties.acts.false_ron.exposed && c.game_rules.penalties.acts.false_ron.declared && c.game_rules.penalties.acts.noten_riichi); }      // 同じ行為の、別の段階の行は残る
let nAll = 0;
for (const rs0 of B2.rulesets) {                      // 本場の見本：honba_points を書いている雛形でも、検査を通る（払い方が standard の、足し算でないルール）
  const sc = rs0.game_rules.scoring || {};
  if ((sc.payment || "standard") !== "standard" || sc.table === "additive" || sc.honba) continue;
  const c = JSON.parse(JSON.stringify(rs0)); delete c.id; UI.applyExample(c, D2["game_rules.scoring.honba"].ex[0]);
  try { R2.validate(R2.finalize(c)); } catch (e) { assert.fail(rs0.name + ": " + e.message); }
  nAll++;
}
assert.ok(nAll > 30);
console.log(`ok - ルールを作る画面（形式 2）：enabled を外す ${nEn} 通り、読めない欄、見本の置き換えの確かめ、本場の見本 ${nAll} 本`);
console.log(`ok - ルールを作る画面（形式 2）：説明 ${FR.length} 項目、見本 ${nex} 個、書けない値の印`);
console.log(`ok - ルールを作る画面（形式 2）：雛形 ${n} 本、項目 ${P.rows().length} 行、編集・エラー・名前・読み込み`);
