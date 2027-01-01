/* ruleset 2.0 の検査（js/nmahjong-ruleset2.js）が、Python（nmahjong/ruleset2.py）と同じ答えを返すことを確かめる。
   データは tools/gen_js_rs2_testdata.py が作る js/testdata/rs2.json（元のルールと、種から決まる変異、Python の答え）。
   使い方：node js/test_ruleset2.js [データのファイル] */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const NM = require("./nmahjong.js"), R2 = require("./nmahjong-ruleset2.js");
const file = process.argv[2] || path.join(__dirname, "testdata", "rs2.json");
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const copy = v => JSON.parse(JSON.stringify(v));
const get = (v, p) => { for (const k of p) { if (v === null || typeof v !== "object" || !(Array.isArray(v) ? Number.isInteger(k) && k >= 0 && k < v.length : (typeof k === "string" && Object.prototype.hasOwnProperty.call(v, k)))) throw new Error("path"); v = v[k]; } return v; };
/* 変異を当てる（tools/gen_js_rs2_testdata.py の apply と同じ決まり）。 */
function apply(base, ops) {
  const v = copy(base);
  for (const op of ops) {
    const p = op.p;
    try {
      const par = p.length ? get(v, p.slice(0, -1)) : null, last = p[p.length - 1];
      if (op.op === "set") {
        if (!p.length) continue;
        if (Array.isArray(par)) { if (Number.isInteger(last) && last >= 0 && last < par.length) par[last] = copy(op.v); }
        else if (isObj(par) && typeof last === "string") Object.defineProperty(par, last, { value: copy(op.v), enumerable: true, writable: true, configurable: true });
      } else if (op.op === "del") {
        if (Array.isArray(par)) { if (Number.isInteger(last) && last >= 0 && last < par.length) par.splice(last, 1); }
        else if (isObj(par)) delete par[last];
        else if (p.length) throw new Error("path");
      } else if (op.op === "dup") {
        if (Array.isArray(par) && Number.isInteger(last) && last >= 0 && last < par.length) par.push(copy(par[last]));
      } else if (op.op === "rev") {
        const t = get(v, p);
        if (Array.isArray(t)) t.reverse();
      } else if (op.op === "unk") {
        const u = Array.isArray(v.unknown) ? v.unknown : [];
        v.unknown = u.concat([op.v]);
      }
    } catch (e) { continue; }
  }
  return v;
}
function answer(rs) {
  const a = {};
  try { const [, id] = R2.validate(rs); a.ok = true; a.id = id; } catch (e) { if (!(e instanceof R2.Bad)) throw e; a.ok = false; a.err = e.message; }
  try { const n = R2.normalForm(rs); a.nf = crypto.createHash("sha256").update(NM.canonicalString(n), "utf8").digest("hex").slice(0, 16); a.nft = R2.idWithoutTime(rs).slice(7, 23); }
  catch (e) { if (!(e instanceof R2.Bad)) throw e; a.nferr = e.message; }
  return a;
}
/* エラーの文は、並びを問わずに比べる。Python の例外の名前が入る文（形が合わない（KeyError: …））は、頭の「形が合わない」だけを比べる。 */
const crash = s => (typeof s === "string" && s.startsWith("形が合わない（") ? "形が合わない" : s);
/* 整数に見えるキー（"10" など）は、JavaScript では先に回るので、文の順が変わることがある。文の集まりとして比べる（「引き継ぐ項目: 」の頭は外す）。 */
const parts = s => crash(s).replace("引き継ぐ項目: ", "引き継ぐ項目; ").split("; ").sort().join("\n");
let same = 0, sameSet = 0, orderOnly = 0;
const diffs = [];
data.cases.forEach((c, i) => {
  let a;
  const rs = apply(data.bases[c.b], c.ops);
  try { a = answer(rs); } catch (e) { a = { crash: String(e && e.stack).slice(0, 300) }; }
  const x = c.a;
  const exact = JSON.stringify([a.ok, a.id, a.err, a.nf, a.nft, a.nferr]) === JSON.stringify([x.ok, x.id, x.err, x.nf, x.nft, x.nferr]);
  const loose = !a.crash && a.ok === x.ok && a.id === x.id && a.nf === x.nf && a.nft === x.nft && (a.nferr === undefined) === (x.nferr === undefined)
    && (x.ok || parts(a.err) === parts(x.err)) && (x.nferr === undefined || crash(a.nferr) === crash(x.nferr));
  // 正規形にする途中の誤りは、最初の 1 つで止まる。整数に見えるキーがあるルールでは、見る順が違うので、別の誤りを先に言うことがある（はじくことは同じ）
  const intKey = v => v !== null && typeof v === "object" && (Array.isArray(v) ? v.some(intKey) : Object.keys(v).some(k => /^(0|[1-9][0-9]*)$/.test(k) || intKey(v[k])));
  const order = !exact && !loose && !a.crash && a.ok === false && x.ok === false && a.nferr !== undefined && x.nferr !== undefined && intKey(rs);
  if (order) orderOnly++;
  if (exact) same++;
  if (exact || loose || order) sameSet++; else diffs.push({ i, base: data.bases[c.b].name, ops: c.ops, py: x, js: a });
});
const n = data.cases.length;
console.log(`件数 ${n}：同じ ${sameSet}（文の順まで同じ ${same}、整数に見えるキーの順で最初の誤りが違う ${orderOnly}）、違う ${diffs.length}`);
const show = Number(process.env.SHOW || 5);
for (const d of diffs.slice(0, show)) {
  console.log(`--- #${d.i} 元=${d.base} 変異=${JSON.stringify(d.ops).slice(0, 300)}`);
  console.log("  Python:", JSON.stringify(d.py).slice(0, Number(process.env.SHOW) > 100 ? 20000 : 700));
  console.log("  JS    :", JSON.stringify(d.js).slice(0, Number(process.env.SHOW) > 100 ? 20000 : 700));
}
/* JSON の読み込み（loads）：読める／読めないが同じ。読めた値が同じ。同じキー・数の範囲・入れ子の深さのエラーは、文も同じ（JSON の書き方の誤りの文は、言語で違うので比べない）。 */
let tbad = 0;
for (const c of data.texts || []) {
  let a;
  try { a = { ok: true, v: NM.canonicalString(R2.loads(c.t)) }; } catch (e) { if (!(e instanceof R2.Bad)) throw e; a = { ok: false, err: e.message }; }
  const syntax = s => typeof s === "string" && (s.startsWith("JSON として読めない") || s.startsWith("（"));
  const bigInt = c.a.ok && !a.ok && a.err.startsWith("整数の範囲の外") && /[0-9]{16,}/.test(c.t);      // 2^53 を超える整数：JavaScript は読む時点ではじく（Python は検査ではじく）
  const okSame = bigInt || (a.ok === c.a.ok && (a.ok ? a.v === c.a.v : (syntax(c.a.err) ? syntax(a.err) : a.err === c.a.err)));
  if (!okSame) { tbad++; console.log(`--- 読み込み ${JSON.stringify(c.t).slice(0, 80)}\n  Python: ${JSON.stringify(c.a).slice(0, 300)}\n  JS    : ${JSON.stringify(a).slice(0, 300)}`); }
}
console.log(`読み込み ${(data.texts || []).length} 件：違う ${tbad}`);
/* JavaScript で取りこぼしやすい形（Python の答えは tests/test_ruleset2.py の V2_22 が同じ形で確かめる）。 */
{
  const assert = require("assert");
  const base = data.bases.find(b => b.name === "tenhou-4p-hanchan-red");
  const mk = f => { const v = JSON.parse(JSON.stringify(base)); f(v); return v; };
  const err = v => { try { R2.validate(R2.finalize(v)); return null; } catch (e) { if (!(e instanceof R2.Bad)) throw e; return e.message; } };
  const proto = mk(v => Object.defineProperty(v.game_rules.penalties.acts.empty_call.declared[0].results[0], "__proto__", { value: { zzz: 1 }, enumerable: true, writable: true, configurable: true }));
  assert.ok(/キー __proto__ は書けない/.test(err(proto)), err(proto));
  const mark = JSON.parse(JSON.stringify(base).replace('"marks":{', '"marks":{"__proto__":{"effects":["dora"]},'));
  assert.ok(/キー __proto__ は書けない/.test(err(mark)), err(mark));
  for (const k of ["constructor", "toString", "valueOf", "hasOwnProperty"]) { const e = err(mk(v => { v.game_rules.flow[k] = 1; })); assert.ok(e && e.includes(`game_rules.flow.${k}: 未知の項目`), k + ": " + e); }
  const sur = err(mk(v => { v.extensions = { "org.example.x": { required: false, note: "\ud83d" } }; }));
  assert.ok(/孤立サロゲート/.test(sur), sur);
  assert.strictEqual(err(mk(v => { v.extensions = { "org.example.x": { required: false, note: "\ud83d\ude00" } }; })), null);
  assert.strictEqual(R2.loads('{"dead_wall": 14.' + "0".repeat(450) + "}").dead_wall, 14);
  console.log("ok - __proto__・元からある名前のキー・孤立サロゲート・長い数");
}
{ const assert = require("assert"); // 1.x のルールの検査：取り分ける牌山（rinshan_reserved）に負の位置は書けない。2.0 の検査から呼ぶ時は、2.0 の側（kan_shrink）で見る（Issue #10）
  const b3 = JSON.parse(JSON.stringify(require("./bundled.js").rulesets.find(r => r.name === "tenhou-3p"))); delete b3.id;
  Object.assign(b3.wall_rules, { dead_wall: 10, dora_indicator: [0], ura_indicator: [1], rinshan: [8, 9, 6, 7, 4, 5, 2, 3], rinshan_reserved: true, kan_dora: [-2, -4, -6, -8], kan_ura: [-1, -3, -5, -7] });
  assert.throws(() => R2.legacyValidate(b3), /rinshan_reserved: true のとき、kan_dora・kan_ura に負の位置は書けない/);
  try { R2.legacyValidate(b3, true); } catch (e) { assert.ok(!/負の位置は書けない/.test(e.message), e.message); }
  console.log("ok - 1.x の検査：取り分ける牌山に負の位置は書けない");
}
if (diffs.length || tbad) process.exit(1);
console.log("ok - ruleset 2.0 の検査・正規形・id・時間を除いた id が Python と同じ");
