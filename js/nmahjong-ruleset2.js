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
  // ==== ruleset 2.0 の検査・正規形・id（nmahjong/ruleset2.py を 1 行ずつ移したもの。文も同じ） =================
  // 部品 a：形の部品、正規形にする norm、必須と制約を確かめる check、罰（§3.3）の表と制約
  class Bad extends Error {}
  const ABSENT = Symbol("absent");
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const isStr = v => typeof v === "string";
  const isBool = v => typeof v === "boolean";
  const isNum = v => typeof v === "number";
  const isInt = v => typeof v === "number" && Number.isInteger(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const cj = v => NM.canonicalString(v);
  const deepCopy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  /* 文字列の並べ方は Python と同じ（符号位置の順）。 */
  function cmpStr(a, b) {
    if (a === b) return 0;
    const A = Array.from(a), Bc = Array.from(b), n = Math.min(A.length, Bc.length);
    for (let i = 0; i < n; i++) { const x = A[i].codePointAt(0), y = Bc[i].codePointAt(0); if (x !== y) return x < y ? -1 : 1; }
    return A.length < Bc.length ? -1 : (A.length > Bc.length ? 1 : 0);
  }
  const sortedStr = a => a.slice().sort(cmpStr);
  /* Python の == と同じ比べ方（入れ物はキーの順を見ない。数は値で比べる）。 */
  function eq(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!eq(a[i], b[i])) return false;
      return true;
    }
    if (isObj(a) && isObj(b)) {
      const ka = Object.keys(a), kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      for (const k of ka) if (!has(b, k) || !eq(a[k], b[k])) return false;
      return true;
    }
    return false;
  }
  const isEmpty = x => (Array.isArray(x) && x.length === 0) || (isObj(x) && Object.keys(x).length === 0);
  /* Python の repr（エラーの文に値を入れる所）。小数 1.0 と整数 1 は、JavaScript では区別できない（整数の形で出る）。 */
  const NONPRINT = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;      // Python の str.isprintable() が偽になる文字
  function pyRepr(v) {
    if (v === null || v === undefined) return "None";
    if (v === true) return "True";
    if (v === false) return "False";
    if (typeof v === "number") {
      if (Number.isInteger(v) && Math.abs(v) < 1e16) return String(v);
      let s = String(v);
      if (/e/.test(s)) s = s.replace(/e\+?(-?)(\d)$/, "e$10$2").replace(/e\+/, "e+");
      return s;
    }
    if (typeof v === "string") {
      const q = v.includes("'") && !v.includes('"') ? '"' : "'";
      let out = "";
      for (const ch of v) {
        const c = ch.codePointAt(0);
        if (ch === "\\") out += "\\\\";
        else if (ch === q) out += "\\" + q;
        else if (ch === "\n") out += "\\n";
        else if (ch === "\r") out += "\\r";
        else if (ch === "\t") out += "\\t";
        else if (c < 0x20 || c === 0x7f) out += "\\x" + c.toString(16).padStart(2, "0");
        else if (ch !== " " && NONPRINT.test(ch)) out += c < 0x100 ? "\\x" + c.toString(16).padStart(2, "0") : c < 0x10000 ? "\\u" + c.toString(16).padStart(4, "0") : "\\U" + c.toString(16).padStart(8, "0");
        else out += ch;
      }
      return q + out + q;
    }
    if (Array.isArray(v)) return "[" + v.map(pyRepr).join(", ") + "]";
    if (isObj(v)) return "{" + Object.entries(v).map(([k, x]) => pyRepr(k) + ": " + pyRepr(x)).join(", ") + "}";
    return String(v);
  }
  /* Python の str()（f 文字列に値をそのまま入れる所）。 */
  const pyStr = v => (typeof v === "string" ? v : pyRepr(v));
  /* Python の re.fullmatch。 */
  const fullmatch = (pat, s) => new RegExp("^(?:" + pat + ")$", "u").test(s);
  const uniqKeep = a => Array.from(new Set(a));            // dict.fromkeys(m) と同じ（出た順のまま、重なりを除く）

  // ---- 形の部品
  const E = (...vals) => ({ t: "enum", v: vals });
  const I = (lo = 0) => ({ t: "int", lo });
  const B = { t: "bool" };
  const U = (...alts) => ({ t: "union", alts });
  const A = (node, mode, lo = 0, uniq = null) => ({ t: "arr", node, mode, lo, uniq });
  const MAP = (keys, node) => ({ t: "map", keys, node });
  const O = (fields, cons = []) => ({ t: "obj", f: fields, cons: cons.slice() });
  const T = (tag, variants, common) => ({ t: "tag", tag, v: variants, common: common || {} });
  const D = (node, def) => ["D", node, def];
  const M = node => ["M", node, null];
  const P = node => ["P", node, null];
  const X = node => ["X", node, null];
  const NUM = (lo = null) => ({ t: "num", lo });
  const STR = (pat = null) => ({ t: "str", pat });
  const NULL = { t: "null" };
  const CONST = v => ({ t: "const", v });
  const decOk = x => Number.isFinite(x) && Math.abs(x) <= 2147483.648 && Math.round(x * 1000) / 1000 === x;
  const MAXI = 9007199254740991;

  /* 正規形にする（集合を並べ、既定値と等しい値を取り除く）。形が合わなければ Bad。 */
  function norm(node, v, path) {
    const t = node.t;
    if (t === "name") {
      if (!isStr(v) || !fullmatch("[a-z0-9_]+", v)) throw new Bad(`${path}: 名前は [a-z0-9_]+`);
      return v;
    }
    if (t === "acts") return actsNorm(v, path);
    if (t === "conduct") return norm(A(E(...Object.keys(MANNER_ITEMS)), "set", 1), v, path);
    if (t === "enum") {
      if (!isStr(v) || !node.v.includes(v)) throw new Bad(`${path}: 知らない値 ${pyRepr(v)}（${pyRepr(node.v)}）`);
      return v;
    }
    if (t === "int") {
      if (!isInt(v) || v < node.lo || Math.abs(v) > MAXI) throw new Bad(`${path}: ${node.lo} 以上の整数`);
      return v;
    }
    if (t === "bool") {
      if (!isBool(v)) throw new Bad(`${path}: 真偽`);
      return v;
    }
    if (t === "num") {
      if (!isNum(v) || (!Number.isInteger(v) && !decOk(v)) || !Number.isFinite(v) || (node.lo !== null && v < node.lo)) throw new Bad(`${path}: 数（小数は 3 桁まで）` + (node.lo !== null ? `、${pyNum(node.lo)} 以上` : ""));
      return v;
    }
    if (t === "str") {
      if (!isStr(v) || v === "" || (node.pat && !fullmatch(node.pat, v))) throw new Bad(`${path}: 文字列` + (node.pat ? `（${node.pat}）` : ""));
      return v;
    }
    if (t === "null") {
      if (v !== null) throw new Bad(`${path}: null`);
      return v;
    }
    if (t === "const") {
      if (typeof v !== typeof node.v || v !== node.v) throw new Bad(`${path}: ${pyRepr(node.v)} だけ`);
      return v;
    }
    if (t === "union") {
      const msgs = [];
      for (const alt of node.alts) {
        try { return norm(alt, v, path); } catch (e) { if (!(e instanceof Bad)) throw e; msgs.push(e.message); }
      }
      throw new Bad(isObj(v) ? msgs[msgs.length - 1] : `${path}: 知らない値 ${pyRepr(v)}`);
    }
    if (t === "arr") {
      if (!Array.isArray(v)) throw new Bad(`${path}: 並び`);
      const out = v.map((x, i) => norm(node.node, x, `${path}/${i}`));
      if (out.some(isEmpty)) throw new Bad(`${path}: 空の要素は書いてはならない`);
      if (out.length < node.lo) throw new Bad(`${path}: ${node.lo} 個以上`);
      if (node.mode === "set") {
        if (out.every(isStr)) out.sort(cmpStr); else out.sort((a, b) => cmpStr(cj(a), cj(b)));
        const keys = out.map(x => (node.uniq ? cj(node.uniq(x)) : cj(x)));
        if (new Set(keys).size !== keys.length) throw new Bad(`${path}: 同じ要素を 2 回書いてはならない`);
      }
      return out;
    }
    if (t === "map") {
      if (!isObj(v)) throw new Bad(`${path}: 入れ物`);
      const out = {};
      for (const [k, x] of Object.entries(v)) {
        if (Array.isArray(node.keys)) { if (!node.keys.includes(k)) throw new Bad(`${path}/${k}: 知らない名前`); }
        else if (!fullmatch(node.keys, k)) throw new Bad(`${path}/${k}: 名前に使えない文字`);
        out[k] = norm(node.node, x, `${path}/${k}`);
        if (isEmpty(out[k])) throw new Bad(`${path}/${k}: 空は書いてはならない`);
      }
      return out;
    }
    if (t === "tag") {
      if (!isObj(v) || !isStr(v[node.tag]) || !has(node.v, v[node.tag])) throw new Bad(`${path}: ${node.tag} は ${pyRepr(Object.keys(node.v))} のどれか`);
      const fields = Object.assign({}, node.common, node.v[v[node.tag]]);
      const rest = {};
      for (const [k, x] of Object.entries(v)) if (k !== node.tag) rest[k] = x;
      const out = norm(O(fields), rest, path);
      out[node.tag] = v[node.tag];
      return out;
    }
    if (t === "obj") {
      if (!isObj(v)) throw new Bad(`${path}: 入れ物`);
      const out = {};
      for (const [k, x] of Object.entries(v)) {
        if (!has(node.f, k)) throw new Bad(`${path}/${k}: 知らない項目`);
        const [kind, child, def] = node.f[k];
        const nv = norm(child, x, `${path}/${k}`);
        if (kind === "D") { if (eq(nv, norm(child, def, `${path}/${k}`))) continue; }
        else if (isEmpty(nv)) throw new Bad(`${path}/${k}: 空は書いてはならない`);
        out[k] = nv;
      }
      return out;
    }
    throw new Error("norm: " + t);
  }
  const pyNum = x => (Number.isInteger(x) ? String(x) : String(x));

  /* 既定値を当てた値を返す（入れ物の時は中まで当てる）。無ければ ABSENT。 */
  function get(node, v, k) {
    const [kind, child, def] = node.f[k];
    if (has(v, k)) return child.t === "obj" ? fill(child, v[k]) : v[k];
    if (kind === "D") return child.t === "obj" ? fill(child, def) : def;
    return ABSENT;
  }
  function fill(node, v) {
    const out = {};
    for (const k of Object.keys(node.f)) { const x = get(node, v, k); if (x !== ABSENT) out[k] = x; }
    return out;
  }

  /* 正規形に対して、必須と制約を確かめる。unknown は道筋の集合（Set）。 */
  function check(node, v, path, errs, unknown) {
    const t = node.t;
    if (t === "acts") {
      for (const [a, st] of Object.entries(v)) for (const [s, rows] of Object.entries(st)) {
        check(ROWS, rows, `${path}/${a}/${s}`, errs, unknown);
        for (const x of uniqKeep(actCons(a, rows))) errs.push(`${path}/${a}/${s}: ${x}`);
      }
      return;
    }
    if (t === "name" || t === "conduct") return;
    if (t === "union") {
      for (const alt of node.alts) {
        try { norm(alt, v, path); } catch (e) { if (e instanceof Bad) continue; throw e; }
        if (["obj", "arr", "map", "tag", "acts"].includes(alt.t)) check(alt, v, path, errs, unknown);
        return;
      }
    } else if (t === "arr") {
      v.forEach((x, i) => check(node.node, x, `${path}/${i}`, errs, unknown));
    } else if (t === "map") {
      for (const [k, x] of Object.entries(v)) check(node.node, x, `${path}/${k}`, errs, unknown);
    } else if (t === "tag") {
      const fields = Object.assign({}, node.common, node.v[v[node.tag]]);
      const rest = {};
      for (const [k, x] of Object.entries(v)) if (k !== node.tag) rest[k] = x;
      check(O(fields), rest, path, errs, unknown);
    } else if (t === "obj") {
      for (const [k, [kind, child]] of Object.entries(node.f)) {
        if (has(v, k)) check(child, v[k], `${path}/${k}`, errs, unknown);
        else if (kind === "M" && !unknown.has(`${path}/${k}`)) errs.push(`${path}/${k}: 必須`);
      }
      for (const c of node.cons) {
        const m = c(v, k => get(node, v, k), path, unknown);
        if (m) errs.push(`${path}: ${m}`);
      }
    }
  }

  // ---- §3.3 罰：結果の型
  const ENFORCE = E("at_exhaustive_draw", "at_hand_end", "at_own_win_or_exhaustive_draw", "at_own_win_or_wall_exhaustion", "at_wall_exhaustion");
  const COMMON = { enforce: P(ENFORCE), void_if: P(E("simultaneous_win")) };
  const RESULT = T("kind", {
    none: {}, correct: {}, cancel: {}, lose: {}, disqualify: {},
    kyotaku: { value: M(I(1)) },
    pay_others: { value: M(I(1)), per: M(E("once", "tile")) },
    agari_houki: { scope: M(E("this_hand", "next_hand")) },
    ron_restricted: { tiles: M(E("involved_tile", "all")) },
    chombo: { name: M({ t: "name" }) },
    deduct: { unit: M(E("pt", "points")), value: M(I(1)) },
    warning: { level: M(E("caution", "yellow", "red")) },
    choice: {},
  }, COMMON);
  const nz = x => (x === undefined ? null : x);
  const resKey = r => [r.kind, nz(r.enforce), nz(r.name), nz(r.level), nz(r.unit)];
  const ENFORCE_OK = {
    chombo: ["at_exhaustive_draw", "at_hand_end", "at_own_win_or_exhaustive_draw", "at_own_win_or_wall_exhaustion", "at_wall_exhaustion"],
    kyotaku: ["at_exhaustive_draw", "at_hand_end", "at_wall_exhaustion"], pay_others: ["at_exhaustive_draw", "at_hand_end", "at_wall_exhaustion"], deduct: ["at_exhaustive_draw", "at_wall_exhaustion"] };
  const RESULTS = A(RESULT, "set", 1, resKey);
  RESULT.v.choice.options = M(A(RESULTS, "set", 2));

  /* 結果の集合の制約。 */
  function resultsCons(rs, path) {
    let out = [];
    const kinds = rs.map(r => r.kind);
    if (kinds.includes("none") && (rs.length > 1 || Object.keys(rs[0]).length > 1)) out.push("none は単独で書き、enforce・void_if を付けてはならない");
    if (rs.some(r => r.kind === "agari_houki" && r.scope === "this_hand") && kinds.includes("ron_restricted"))
      out.push("和了放棄（this_hand）と ron_restricted を一緒に書いてはならない（和了放棄に含まれる）");
    const enders = rs.filter(r => r.kind === "lose" || r.kind === "disqualify" || (r.kind === "chombo" && !has(r, "enforce")));
    if (enders.length) {
      if (enders.length > 1) out.push("局・対局をその場で終える結果（その場のチョンボ・lose・disqualify）は 1 つだけ");
      const gameOver = enders[0].kind === "lose" || enders[0].kind === "disqualify";
      for (const r of rs) {
        if (["correct", "cancel", "ron_restricted"].includes(r.kind) || (r.kind === "agari_houki" && (r.scope === "this_hand" || gameOver)) || has(r, "enforce"))
          out.push(`局・対局をその場で終える結果と、${r.kind}（効かない・その時機が来ない）を一緒に書いてはならない`);
      }
    }
    for (const r of rs) {
      if (has(r, "enforce") && !(ENFORCE_OK[r.kind] || []).includes(r.enforce)) out.push(`${r.kind} に enforce ${r.enforce} は付けられない`);
      if (has(r, "void_if") && (r.kind !== "chombo" || has(r, "enforce"))) out.push("void_if は、その場で執行するチョンボにだけ付けられる");
      const isPay = x => ["deduct", "kyotaku", "pay_others"].includes(x.kind);
      if (r.kind === "chombo" && rs.some(x => isPay(x) && nz(x.enforce) === nz(r.enforce)))
        out.push("チョンボと同じ時機の deduct・kyotaku・pay_others を一緒に書いてはならない（チョンボの定義の pay に書く）");
      else if (r.kind === "chombo" && has(r, "enforce") && rs.some(x => isPay(x) && (r.enforce.endsWith("wall_exhaustion") ? ["at_wall_exhaustion"] : ["at_exhaustive_draw", "at_wall_exhaustion"]).includes(x.enforce)))
        out.push("後で執行するチョンボと、そのチョンボが必ず執行される時機の deduct・kyotaku・pay_others を一緒に書いてはならない（行われない）");
      if (r.kind === "choice") {
        if (rs.length > 1) out.push("choice は単独で書く（どちらを選んでも付く結果は、選択肢それぞれの中に書く）");
        if (has(r, "enforce") || has(r, "void_if")) out.push("choice に enforce・void_if を付けてはならない（選択肢の中に書く）");
        for (const o of (has(r, "options") ? r.options : [])) {
          out = out.concat(resultsCons(o, path));
          if (o.some(x => x.kind === "choice")) out.push("choice の中に choice を書いてはならない");
        }
      }
    }
    return out;
  }

  const PAY = T("kind", {
    points: { dealer_offender: M(O({ to_each: M(I(1)) })), non_dealer_offender: M(O({ to_dealer: M(I(1)), to_non_dealer: M(I(1)) })) },
    rank_points: { value: M(I(1)) }, kyotaku: { value: M(I(1)) }, removed: { value: M(I(1)) },
  });
  const DEALER = E("stays", "passes", "passes_except_last_round");
  const dflt = (v, k, d) => (has(v, k) ? v[k] : d);
  const CHOMBO_DEF = O({ pay: M(PAY), replay: M(B), honba_increase: M(B), dealer_on_own: M(DEALER), dealer_on_other: M(DEALER), riichi_sticks: M(E("returned", "kyotaku")) }, [
    v => (v.replay === true && (v.honba_increase || dflt(v, "dealer_on_own", "stays") !== "stays" || dflt(v, "dealer_on_other", "stays") !== "stays" || dflt(v, "riichi_sticks", "returned") !== "returned")
      ? "replay が true の時、honba_increase・dealer_on_own・dealer_on_other・riichi_sticks は false・stays・stays・returned でなければならない（やり直す局は、何も動かない）" : null),
    v => (v.replay === false && v.honba_increase === false && v.dealer_on_own === "stays" && v.dealer_on_other === "stays" && v.riichi_sticks === "returned"
      ? "replay が false なのに、本場・親・立直棒が全部動かない形は書いてはならない（replay: true と同じになる）" : null)]);
  const CHOMBO_STD = { pay: { kind: "rank_points", value: 20 }, replay: true, honba_increase: false, dealer_on_own: "stays", dealer_on_other: "stays", riichi_sticks: "returned" };
  const WARN_DEF = O({ count: M(I(2)), scope: M(E("hanchan", "day", "event")), then: M(RESULT), repeat: M(B) }, [
    v => (["none", "choice", "warning", "correct", "cancel"].includes((v.then || {}).kind) ? "then に none・choice・warning・correct・cancel は書けない" : null),
    (v, g, p) => (has(v, "then") ? (resultsCons([v.then], p).join("; ") || null) : null)]);

  const DECL = A(E("ron", "tsumo", "pon", "kan", "chi", "riichi"), "set", 1);
  const DEADLINE_NAMES = ["ron", "pon", "kan", "chi", "correct_declaration", "withdraw_noten_riichi", "correct_tahai", "correct_shouhai"];
  const WHEN = O({ intentional: X(B), pointed_out: X(B), in_riichi: X(B), ippatsu_turn: X(B), after_dealer_first_discard: X(B), tiles_min: X(I(2)), tiles_max: X(I(1)),
    within_deadline: X(E(...DEADLINE_NAMES)), declaration: X(DECL), conduct: X({ t: "conduct" }) },
  [v => (has(v, "tiles_min") && has(v, "tiles_max") && v.tiles_min > v.tiles_max ? "tiles_min は tiles_max 以下" : null)]);
  const ROW = O({ when: P(WHEN), results: M(RESULTS) }, [(v, g, p) => (resultsCons(v.results || [], p).join("; ") || null)]);

  const BOOLS = ["intentional", "pointed_out", "in_riichi", "ippatsu_turn", "after_dealer_first_discard"];
  const BIG = 1e9;
  const rng = w => [dflt(w, "tiles_min", 1), dflt(w, "tiles_max", BIG)];
  const inter = (a, b) => a.filter(x => b.includes(x));
  const subset = (a, b) => a.every(x => b.includes(x));
  const setEq = (a, b) => subset(a, b) && subset(b, a);
  /* 2 つの when が同時には成り立たないか。 */
  function exclusive(a, b) {
    for (const k of BOOLS) if (has(a, k) && has(b, k) && a[k] !== b[k]) return true;
    for (const k of ["declaration", "conduct"]) if (has(a, k) && has(b, k) && !inter(a[k], b[k]).length) return true;
    const [lo1, hi1] = rng(a), [lo2, hi2] = rng(b);
    return hi1 < lo2 || hi2 < lo1;
  }
  /* when a が成り立つ場合は全部、when b も成り立つか（b の方が広い）。 */
  function contains(a, b) {
    for (const k of BOOLS.concat(["within_deadline"])) if (has(b, k) && !(has(a, k) && a[k] === b[k])) return false;
    for (const k of ["declaration", "conduct"]) if (has(b, k) && !(has(a, k) && subset(a[k], b[k]))) return false;
    const [lo1, hi1] = rng(a), [lo2, hi2] = rng(b);
    return lo2 <= lo1 && hi1 <= hi2;
  }
  const SETKEYS = ["declaration", "conduct"];
  const restOf = (w, ...ks) => { const o = {}; for (const [a, b] of Object.entries(w)) if (!ks.includes(a)) o[a] = b; return o; };
  const nonEmpty = w => Object.keys(w).length > 0;

  /* dom＝この行為・このルールで、条件 key に書ける種類の全部。 */
  function rowsCons(rows, dom = null, key = "declaration", openDom = false) {
    const m = [];
    rows.forEach((r, i) => { if (!has(r, "when") && i !== rows.length - 1) m.push("when の無い行は、最後に 1 つだけ"); });
    const ws = rows.map(r => (has(r, "when") ? r.when : {}));
    if (new Set(ws.map(cj)).size !== ws.length) m.push("同じ when の行を 2 つ書いてはならない");
    const res = rows.map(r => cj(nz(r.results)));
    for (const w of ws) for (const k of SETKEYS) if (has(w, k)) {
      if (k !== key || dom === null) m.push(`この行為に条件 ${k} は使えない`);
      else if (!subset(w[k], dom)) m.push(`${k} に書けるのは ${pyRepr(sortedStr(Array.from(new Set(dom))))}（このルールで起こりうる種類）`);
      else if (setEq(w[k], dom) && !openDom) m.push(`${k} に全部の種類を書いてはならない（条件を外す）`);
    }
    for (const k of BOOLS) {
      if (ws.some(w => w[k] === true) && ws.some(w => w[k] === false))
        m.push(`${k} の true の行がある並びに、false の条件を書いてはならない（true の行を先に書き、後ろの行ではその条件を外す）`);
    }
    for (let i = 0; i < rows.length - 1; i++) {
      const a = ws[i], b = ws[i + 1], ea = nonEmpty(a), eb = nonEmpty(b);
      if (ea && eb && (exclusive(a, b) || res[i] === res[i + 1]) && cmpStr(cj(a), cj(b)) > 0)
        m.push("入れ替えても意味が変わらない隣どうしの行（条件が重ならない、または結果が同じ）は、when の正規 JSON の昇順に書く");
      if (!eb && res[i] === res[i + 1]) m.push("無条件の行と結果が同じ行を、その直前に書いてはならない（効かない）");
      if (ea && eb && res[i] === res[i + 1] && (contains(a, b) || contains(b, a))) m.push("結果が同じで、片方がもう片方に含まれる隣どうしの行は、広い方 1 行で書く");
      if (ea && eb && res[i] === res[i + 1] && eq(restOf(a, "tiles_min", "tiles_max"), restOf(b, "tiles_min", "tiles_max")) && (has(a, "tiles_min") || has(a, "tiles_max") || has(b, "tiles_min") || has(b, "tiles_max"))) {
        const [l1, h1] = rng(a), [l2, h2] = rng(b);
        if (h1 + 1 >= l2 && h2 + 1 >= l1) m.push("結果が同じで、枚数の範囲がつながる隣どうしの行は、1 行にまとめる");
      }
    }
    ws.forEach((wj, j) => {
      for (let i = 0; i < j; i++) {
        const wi = ws[i];
        for (const k of SETKEYS) {
          if (res[i] === res[j] && has(wi, k) && has(wj, k) && eq(restOf(wi, k), restOf(wj, k))) m.push(`結果が同じで ${k} だけが違う行は、1 行にまとめる`);
          if (dom && dom.length && !openDom && k === key && has(wi, k) && has(wj, k) && setEq(Array.from(new Set(wi[k].concat(wj[k]))), dom) && !inter(wi[k], wj[k]).length && eq(restOf(wi, k), restOf(wj, k)))
            m.push(`前の行の ${k} の残り全部だけの行は書いてはならない（${k} を外して書く）`);
        }
        if (nonEmpty(wj) && nonEmpty(wi) && contains(wj, wi)) m.push("前の行に全部含まれていて、使われない行");
        for (const k of SETKEYS) {
          if (has(wi, k) && has(wj, k) && inter(wi[k], wj[k]).length && contains(restOf(wj, k), restOf(wi, k))) m.push(`前の行で尽くされた ${k} の種類を、後ろの行に書いてはならない`);
        }
        if (nonEmpty(wi) && nonEmpty(wj) && has(wi, "tiles_max") && !has(wi, "tiles_min") && has(wj, "tiles_min") && wj.tiles_min <= wi.tiles_max + 1 && contains(restOf(wj, "tiles_min", "tiles_max"), restOf(wi, "tiles_max")))
          m.push("前の行が tiles_max: k（下限なし）で、ほかの条件が同じか、より広い時、後ろの行の tiles_min は k+1 以下にできない（k 以下は尽くされている。k+1 は書かなくても同じ）");
      }
    });
    if (ws.length === 2 && !nonEmpty(ws[1]) && Object.keys(ws[0]).length === 1) {
      const w = ws[0], k0 = Object.keys(w)[0];
      if (w[k0] === false) m.push(`${k0} の false の行と無条件の行で尽くす形は書いてはならない（true の行と無条件の行で書く）`);
      if (has(w, "tiles_min")) m.push("「tiles_min の行＋無条件の行」の形は書いてはならない（tiles_max の行＋無条件の行で書く）");
      if (dom && dom.length && !openDom && has(w, key)) {
        const comp = sortedStr(Array.from(new Set(dom)).filter(x => !w[key].includes(x)));
        if (comp.length && cmpStr(cj(comp), cj(sortedStr(w[key]))) < 0) m.push(`「${key} の行＋無条件の行」は、${key} の正規 JSON が小さい方の組を条件にして書く`);
      }
    }
    return uniqKeep(m).join("; ") || null;
  }

  const ROWS = A(ROW, "seq", 1);
  const ACT_STAGES = {
    false_ron: ["declared", "revealed"], false_tsumo: ["declared", "revealed"],
    empty_call: ["declared"], empty_riichi: ["declared"], misworded_declaration: ["declared"],
    wrong_call: ["exposed", "discarded"], false_nine_terminals: ["revealed"],
  };
  for (const a of ("houki_declaration late_declaration no_declaration call_order noten_riichi karaten_riichi furiten_riichi " +
    "pass_after_riichi illegal_kan_after_riichi missed_kan hand_discard_after_riichi open_riichi_deal_in tahai shouhai " +
    "kuikae sakizumo wrong_turn wrong_draw missed_nuki peek_ura wall_collapse_major wall_collapse_minor shown_tile koshi rough_play other_conduct").split(" ")) ACT_STAGES[a] = ["found"];
  const S_ = s => new Set(s.split(" "));
  const WHEN_OK = {
    in_riichi: S_("false_ron false_tsumo empty_call wrong_call misworded_declaration tahai shouhai sakizumo wrong_turn wrong_draw shown_tile koshi rough_play other_conduct missed_nuki peek_ura call_order no_declaration late_declaration"),
    ippatsu_turn: S_("empty_call wrong_call sakizumo shown_tile koshi"),
    after_dealer_first_discard: S_("shown_tile wall_collapse_minor wall_collapse_major peek_ura sakizumo wrong_turn wrong_draw"),
    tiles_min: S_("shown_tile tahai shouhai peek_ura wall_collapse_minor"),
    tiles_max: S_("shown_tile tahai shouhai peek_ura wall_collapse_minor"),
  };
  const DECL_DOMAIN = { houki_declaration: ["chi", "kan", "pon", "riichi", "ron", "tsumo"], empty_call: ["chi", "kan", "pon"], call_order: ["chi", "kan", "pon"], late_declaration: ["chi", "kan", "pon", "ron"],
    misworded_declaration: ["chi", "kan", "pon", "riichi", "ron", "tsumo"], no_declaration: ["chi", "kan", "pon", "riichi", "ron", "tsumo"] };
  const ACT_DEADLINE = { noten_riichi: "withdraw_noten_riichi", tahai: "correct_tahai", shouhai: "correct_shouhai", misworded_declaration: "correct_declaration" };
  const CORRECT_OK = S_("misworded_declaration tahai shouhai missed_nuki no_declaration call_order");
  const CANCEL_OK = S_("wrong_call kuikae sakizumo wrong_turn wrong_draw illegal_kan_after_riichi hand_discard_after_riichi");
  const NONE_NO = S_("misworded_declaration call_order no_declaration");
  const NO_TILE = S_("houki_declaration rough_play other_conduct call_order no_declaration late_declaration empty_riichi karaten_riichi noten_riichi furiten_riichi wrong_turn missed_nuki wall_collapse_major wall_collapse_minor");
  const CONDUCT_DOMAIN = { rough_play: ["gentle_discard", "hand_over_sticks"] };

  /* 結果の並びを、choice の中まで 1 つずつたどる。 */
  function resultsWalk(results) {
    const out = [];
    for (const r of results || []) {
      out.push(r);
      if (isObj(r) && r.kind === "choice") for (const o of r.options || []) for (const x of resultsWalk(o)) out.push(x);
    }
    return out;
  }
  function actCons(act, rows) {
    const m = [];
    const kinds = rs => { const o = []; for (const r of rs) { o.push(r.kind); if (r.kind === "choice") for (const op of (has(r, "options") ? r.options : [])) for (const x of kinds(op)) o.push(x); } return o; };
    for (const r of rows) {
      const w = has(r, "when") ? r.when : {};
      for (const k of Object.keys(w)) if (has(WHEN_OK, k) && !WHEN_OK[k].has(act)) m.push(`この行為に条件 ${k} は使えない`);
      if (has(w, "within_deadline") && ACT_DEADLINE[act] !== w.within_deadline) m.push(`この行為の within_deadline に書けるのは ${pyStr(nz(ACT_DEADLINE[act]))}`);
      const ks = new Set(kinds(has(r, "results") ? r.results : [])), allr = resultsWalk(r.results);
      if (ks.has("none") && NONE_NO.has(act)) m.push("この行為に結果 none は使えない（言い直し・やり直しで済ませる時は correct）");
      if (NO_TILE.has(act) && allr.some(x => x.kind === "ron_restricted" && x.tiles === "involved_tile")) m.push("牌が関わらない行為に、ron_restricted（involved_tile）は使えない");
      if (!WHEN_OK.tiles_min.has(act) && allr.some(x => x.kind === "pay_others" && x.per === "tile")) m.push("pay_others（per: tile）は、枚数の条件が使える行為（shown_tile・tahai・shouhai・peek_ura・wall_collapse_minor）にだけ書ける");
      if (allr.some(x => x.kind === "chombo" && x.name === "intentional") && w.intentional !== true) m.push("チョンボの定義 intentional は、when.intentional が true の行でだけ使える");
      if (act === "houki_declaration" && allr.some(x => (x.kind === "agari_houki" && x.scope === "this_hand") || x.kind === "ron_restricted")) m.push("houki_declaration の結果に、この局の和了放棄・ron_restricted は書けない（本人は既に和了放棄）");
      if (ks.has("correct") && !CORRECT_OK.has(act)) m.push("この行為に結果 correct は使えない");
      if (ks.has("cancel") && !CANCEL_OK.has(act)) m.push("この行為に結果 cancel は使えない");
    }
    return m;
  }
  const ACTS = { t: "acts" };
  function actsNorm(v, path) {
    if (!isObj(v) || !Object.keys(v).length) throw new Bad(`${path}: 空は書いてはならない`);
    const out = {};
    for (const [a, st] of Object.entries(v)) {
      if (!has(ACT_STAGES, a)) throw new Bad(`${path}/${a}: 知らない行為`);
      if (!isObj(st) || !Object.keys(st).length) throw new Bad(`${path}/${a}: 空は書いてはならない`);
      out[a] = {};
      for (const [s, rows] of Object.entries(st)) {
        if (!ACT_STAGES[a].includes(s)) throw new Bad(`${path}/${a}/${s}: この行為に使えない段階（${pyRepr(ACT_STAGES[a])}）`);
        out[a][s] = norm(ROWS, rows, `${path}/${a}/${s}`);
      }
    }
    return out;
  }
  const PENALTIES = O({
    results: D(O({
      chombo: D(MAP(["standard", "minor", "major", "intentional"], CHOMBO_DEF), { standard: CHOMBO_STD }),
      agari_houki: D(O({ calls: D(B, false), riichi: D(B, false), tenpai_at_draw: D(B, false) }), {}),
      warnings: D(MAP(["caution", "yellow", "red"], WARN_DEF), {}),
    }), {}),
    acts: X(ACTS),
  });
  // 部品 b：フリテン（§3.1）・重なり（§3.2）・ドラ（§3.4）・参加費（§3.6）・時間（§4）の表と制約
  /* Python の真偽（None・False・0・空の文字列・空の並び・空の入れ物は偽）。 */
  const truthy = x => !(x === undefined || x === null || x === false || x === 0 || x === "" || isEmpty(x));
  const gv = (o, k) => (isObj(o) && has(o, k) ? o[k] : undefined);      // dict.get(k)（無ければ undefined＝None）
  const inObj = (o, k) => isObj(o) && has(o, k);
  const joinOrNull = m => m.join("; ") || null;

  function furitenCons(v, g) {
    const m = [], ts = isObj(v.tsumo) ? v.tsumo : {};
    if (g("river") === "none" && (has(v, "river_counts") || has(ts, "river"))) m.push("river が none の時、river_counts・tsumo.river を書いてはならない");
    if (g("same_turn") === "none") {
      if (has(v, "same_turn_scope") || has(ts, "same_turn")) m.push("same_turn が none の時、same_turn_scope・tsumo.same_turn を書いてはならない");
      if (has(v, "pass_counts") && g("riichi_pass").effect === "none") m.push("見送りによるフリテンが 1 つも無い時、pass_counts を書いてはならない");
      if (g("riichi_pass").effect === "same_turn") m.push("same_turn が none の時、riichi_pass.effect に same_turn を書いてはならない");
    }
    if (g("riichi_pass").effect === "none" && has(ts, "riichi_pass")) m.push("riichi_pass.effect が none の時、tsumo.riichi_pass を書いてはならない");
    if (g("river") === "none" && has(v, "riichi")) m.push("river が none の時、riichi を書いてはならない（フリテン立直は、立直の牌を切った後の河だけで決まる。河のフリテンが無ければ起こらない）");
    return joinOrNull(m);
  }
  const FURITEN = O({
    river: D(E("all_waits", "discarded_only", "none"), "all_waits"),
    river_counts: D(O({ kakan: D(B, false), nuki: D(B, false), called: D(B, true) }), {}),
    same_turn: D(E("until_own_discard", "until_own_draw_discard", "none"), "until_own_discard"),
    same_turn_scope: D(E("all_waits", "same_tile"), "all_waits"),
    pass_counts: D(O({ yakuless: D(B, true), chankan: D(B, true), nuki: D(B, true) }), {}),
    riichi_pass: D(O({ allowed: D(B, true), effect: D(E("permanent", "same_turn", "none"), "permanent") }), {}),
    tsumo: D(O({ river: D(B, true), same_turn: D(B, true), riichi_pass: D(B, true) }), {}),
    riichi: D(E("allowed", "forbidden", "open_only"), "allowed"),
  }, [furitenCons]);
  const CLAIMS = O({
    audible: D(E("not_required", "required"), "not_required"),
    precedence: D(E("by_kind", "first_declared_calls", "first_declared_all"), "by_kind"),
    simultaneous: D(U(E("unclear", "unless_markedly_late", "never"), O({ window_ms: M(I(1)) })), "unclear"),
  }, [(v, g) => (g("precedence") === "by_kind" && has(v, "simultaneous") ? "precedence が by_kind の時、simultaneous を書いてはならない" : null)]);
  const DORA_RULE = {};
  for (const k of ["indicator", "ura", "kan", "kan_ura"]) DORA_RULE[k] = D(E("next", "same", "same_and_next", "prev_and_next"), "next");
  const DORA_NEW = O({
    rule: D(O(DORA_RULE), {}),
    cycle: D(E("tileset", "full"), "tileset"),
    spread: D(E("none", "same_number", "honors_if_honor"), "none"),
    no_next: D(E("none", "self"), "none"),
  });

  // ---- §3.6 参加費・場所代
  function feeCons(v) {
    const m = [], w = gv(v, "when"), who = gv(v, "who");
    if ((who === "by_rank") !== has(v, "by_rank") || (who === "by_rank") === has(v, "value")) m.push("who が by_rank の時は by_rank を、それ以外は value を書く");
    if (who === "by_rank" && w !== "game") m.push("by_rank は when が game の時だけ");
    if (who === "winner" && w !== "win") m.push("winner は when が win の時だけ");
    if (v.to === "top" && w === "game") m.push("to が top は、when が game の時に書いてはならない");
    if (v.unit === "points" && w === "game") m.push("unit が points は、when が game の時に書いてはならない（順位が決まった後に点は動かせない）");
    if (has(v, "by_rank") && new Set(v.by_rank).size === 1) m.push("全員が同じ数の by_rank は書いてはならない（who: all で書く。0 なら行を書かない）");
    return joinOrNull(m);
  }
  const FEE = O({ when: M(E("game", "hand", "win", "exhaustive_draw", "wall_exhaustion")), who: M(E("all", "by_rank", "winner")),
    unit: M(E("reward", "points", "chips")), value: P(I(1)), by_rank: P(A(I(0), "seq", 1)), to: M(E("venue", "top")) }, [feeCons]);
  const CAP = U(E("none"), I(1));
  const SETTLEMENT_NEW = O({
    fees: D(A(FEE, "set", 0, x => [nz(x.when), nz(x.unit), nz(x.to)]), []),
    chips_cap: D(O({ per_win: D(CAP, "none"), per_game: D(CAP, "none") },
      [v => (isInt(v.per_win) && isInt(v.per_game) && v.per_win >= v.per_game ? "per_win は per_game より小さい（同じか大きいと効かない）" : null)]), {}),
  });

  // ---- §4 時間
  const EVENTS = ["next_draw", "next_discard", "lower_seat_discard", "own_next_discard", "call_started", "call_shown", "dealer_first_discard"];
  const DL_OBJ = O({ by: P(E("adjudicator")), events: P(A(E(...EVENTS), "set", 1)), within_ms: P(I(1)), own_discards: P(I(1)) },
    [v => (has(v, "by") && Object.keys(v).length > 1 ? "by は単独で書く" : (!Object.keys(v).length ? "部品を 1 つ以上書く" : null))]);
  const DEADLINE = U(E("not_allowed"), DL_OBJ);
  const CALL_ = { not_allowed: false, within_ms: false, own_discards: false, events: ["next_draw", "next_discard", "lower_seat_discard"] };
  const DL_OK = { ron: Object.assign({}, CALL_, { events: ["next_draw", "next_discard", "lower_seat_discard", "call_started", "call_shown"] }), pon: CALL_, kan: CALL_, chi: CALL_,
    correct_declaration: { not_allowed: true, within_ms: true, own_discards: false, events: ["own_next_discard", "next_draw", "next_discard"] },
    withdraw_noten_riichi: { not_allowed: false, within_ms: true, own_discards: false, events: ["lower_seat_discard", "next_discard", "next_draw"] },
    correct_tahai: { not_allowed: false, within_ms: false, own_discards: true, events: ["dealer_first_discard"] },
    correct_shouhai: { not_allowed: false, within_ms: false, own_discards: true, events: ["dealer_first_discard"] } };
  const EV_LATER = [["call_started", "call_shown"], ["next_discard", "lower_seat_discard"], ["next_discard", "own_next_discard"]];
  function deadlineCons(name, d) {
    const ok = DL_OK[name], m = [];
    if (d === "not_allowed") return ok.not_allowed ? [] : ["この期限に not_allowed は書けない（その行為ができないことは、対局のルールの側で書く）"];
    if (has(d, "within_ms") && !ok.within_ms) m.push("この期限に within_ms は書けない（応答の秒数は clocks の scenes.response.cap_ms）");
    if (has(d, "own_discards") && !ok.own_discards) m.push("この期限に own_discards は書けない");
    const ev = has(d, "events") ? d.events : [];
    for (const e of ev) if (!ok.events.includes(e)) m.push(`この期限に出来事 ${e} は書けない`);
    for (const [a, b] of EV_LATER) if (ev.includes(a) && ev.includes(b)) m.push(`${a} より必ず後に起きる ${b} を一緒に書いてはならない`);
    if (ev.includes("next_draw") && (ev.includes("call_started") || ev.includes("call_shown")) && (ev.includes("next_discard") || ev.includes("lower_seat_discard")))
      m.push("next_draw と鳴きの出来事があれば、打牌の出来事は必ずその後に起きるので、一緒に書いてはならない");
    if (name === "ron" && ev.includes("lower_seat_discard") && (ev.includes("call_started") || ev.includes("call_shown")))
      m.push("鳴きの出来事と lower_seat_discard を一緒に書いてはならない（鳴きが無ければ、次の打牌は必ず下家の打牌。next_discard と書く）");
    if (has(d, "events") && has(d, "own_discards")) m.push("dealer_first_discard と own_discards を一緒に書いてはならない（親の第一打は、誰の打牌よりも先）");
    return m;
  }

  const INF = Infinity;
  /* その段で bank がなりうる最大（分からない時は無限）。 */
  function bmax(v, carried = false) {
    const bk = gv(v, "bank"), inc = gv(v, "increment");
    if (!truthy(bk) || carried || !has(bk, "initial_ms") || has(bk, "reset")) return (truthy(bk) || carried) ? INF : 0;
    if (inc === undefined || inc === null) return bk.initial_ms;
    const mx = gv(inc, "max");
    return mx === "initial" ? bk.initial_ms : (isInt(mx) ? Math.max(bk.initial_ms, mx) : INF);
  }
  /* その段の 1 手で、cap_ms が無い時に使える最大の時間（分からない時は無限）。 */
  function reach(v, p, u, carried = false) {
    const pe = gv(v, "periods");
    if (truthy(pe) && !(pe.moves === 1 && ["count", "ms"].every(k => isInt(pe[k])))) return INF;
    if (!has(v, "bank") && !has(v, "free_ms") && !truthy(pe)) return INF;
    if (v.free_spend === "all") return Math.max(dflt(v, "free_ms", 0), bmax(v, carried));
    return dflt(v, "free_ms", 0) + bmax(v, carried) + (truthy(pe) ? pe.count * pe.ms : 0);
  }
  function stageCons(v, g, p, u) {
    const m = [], hs = k => has(v, k);
    if (!["free_ms", "cap_ms", "bank", "periods"].some(hs)) m.push("free_ms・cap_ms・bank・periods のうち少なくとも 1 つを書く");
    if (hs("free_ms") && !(hs("bank") || hs("periods"))) m.push("free_ms は bank か periods がある段にだけ書ける（1 手 N 秒だけ、は cap_ms）");
    if (hs("cap_ms") && hs("free_ms") && v.cap_ms <= v.free_ms) m.push("cap_ms は free_ms より大きい");
    const pe = gv(v, "periods"), bk = hs("bank") ? v.bank : {}, inc = gv(v, "increment");
    if (hs("free_spend") && !(hs("free_ms") && hs("bank") && !hs("periods"))) m.push("free_spend は、free_ms と bank があり、periods が無い段にだけ書ける");
    else if (hs("free_spend") && isInt(gv(bk, "initial_ms")) && bk.initial_ms <= v.free_ms) m.push("free_spend のある段の bank.initial_ms は、free_ms より大きい（それ以下だと、猶予だけの段と同じ）");
    if (truthy(pe) && !hs("bank")) {
      if (pe.count === 1 && pe.moves === 1 && pe.consume === "on_exceed") m.push("count 1・moves 1・bank なしの periods は書いてはならない（cap_ms で書く）");
      if (pe.consume === "on_enter" && hs("free_ms") && has(pe, "ms") && v.free_ms >= pe.ms) m.push("bank の無い段の on_enter は、free_ms が periods.ms より小さい時だけ（それ以外は on_exceed で書ける）");
      if (pe.consume === "on_exceed" && pe.moves === 1 && hs("cap_ms") && has(pe, "ms") && v.cap_ms <= dflt(v, "free_ms", 0) + pe.ms) m.push("on_exceed で、cap_ms が「猶予＋区切り 1 つ」以下の時、periods は効かないので書いてはならない");
    }
    if (truthy(pe) && pe.consume === "on_enter") {
      if (dflt(pe, "moves", 1) !== 1) m.push("on_enter の periods の moves は 1");
      if (!(hs("free_ms") || hs("bank"))) m.push("on_enter の periods は、free_ms か bank がある段にだけ書ける");
    }
    if (has(bk, "reset") && gv(bk, "restore") !== "never") m.push("reset は restore が never の時だけ");
    if (truthy(inc) && !hs("bank")) m.push("increment は bank がある段にだけ書ける");
    if (truthy(inc) && isInt(gv(inc, "max")) && inc.max === gv(bk, "initial_ms")) m.push("increment.max が初期値と同じ数の時は initial と書く");
    if (truthy(inc) && isInt(gv(inc, "ms"))) {
      if (inc.max === "initial" && isInt(gv(bk, "initial_ms")) && inc.ms >= bk.initial_ms) m.push("max が initial の時、increment.ms は bank.initial_ms より小さい（それ以上だと、毎手 bank が満杯に戻り、bank を書く意味が無い）");
      if (isInt(gv(inc, "max")) && inc.ms >= inc.max) m.push("increment.ms は increment.max より小さい（同じだと、毎手 max まで戻り、秒読みと同じになる）");
    }
    if (hs("moves") && gv(bk, "restore") === "hand") m.push("moves のある段の bank.restore は never");
    if (hs("carry_over") && !(hs("moves") && hs("bank"))) m.push("carry_over は、moves と bank がある段にだけ書く");
    if (hs("moves") && hs("bank") && !hs("carry_over") && !u.has(`${p}/carry_over`)) m.push("moves と bank がある段には carry_over が必須");
    return joinOrNull(m);
  }
  const STAGE = O({
    moves: P(I(1)), carry_over: P(B), free_ms: P(I(1)), free_spend: P(E("all")), cap_ms: P(I(1)),
    bank: P(O({ initial_ms: M(I(1)), restore: M(E("never", "hand")), reset: P(O({ value_ms: M(I(1)), effective: M(E("next_hand")), times: M(U(E("unlimited"), I(1))) })) })),
    increment: P(O({ ms: M(I(1)), max: M(U(E("none", "initial"), I(1))), within_ms: P(I(1)), on_auto_action: M(B) })),
    periods: P(O({ count: M(I(1)), ms: M(I(1)), moves: M(I(1)), consume: M(E("on_exceed", "on_enter")) })),
  }, [stageCons]);
  function respCons(v, g, p, u) {
    const c = gv(v, "clock");
    const extra = ["uses_bank", "increment", "free_ms", "cap_ms"].filter(k => has(v, k));
    if (c !== "asked_seats") return extra.length ? "clock が asked_seats でない時、他の項目を書いてはならない" : null;
    const m = [];
    for (const k of ["uses_bank", "increment"]) if (!has(v, k) && !u.has(`${p}/${k}`)) m.push(`clock が asked_seats の時、${k} は必須`);
    if (v.uses_bank === false) {
      if (has(v, "free_ms")) m.push("uses_bank が false の時、free_ms を書いてはならない（cap_ms だけで書く）");
      if (v.increment === true) m.push("uses_bank が false の時、increment は false");
      if (!has(v, "cap_ms") && !u.has(`${p}/cap_ms`)) m.push("uses_bank が false の時、cap_ms は必須（上限が無いなら clock を none にする）");
    }
    if (has(v, "cap_ms") && has(v, "free_ms") && v.cap_ms <= v.free_ms) m.push("cap_ms は free_ms より大きい");
    return joinOrNull(m);
  }
  function firstCons(v) {
    const a = gv(v, "hand_first_move"), b = gv(v, "game_first_move");
    if (truthy(a) && truthy(b) && nz(a.cap_ms) === nz(b.cap_ms)) return "hand_first_move と同じ値の game_first_move は書いてはならない";
    return null;
  }
  function waitCons(v, g, p, u) {
    if (v.uses_bank === false && has(v, "free_ms")) return "uses_bank が false の時、free_ms を書いてはならない";
    if (v.uses_bank === false && !has(v, "cap_ms") && !u.has(`${p}/cap_ms`)) return "uses_bank が false の時、cap_ms は必須";
    if (has(v, "cap_ms") && has(v, "free_ms") && v.cap_ms <= v.free_ms) return "cap_ms は free_ms より大きい";
    return null;
  }
  const WAIT_SCENE = O({ uses_bank: M(B), free_ms: P(I(1)), cap_ms: P(I(1)) }, [waitCons]);
  const SCENES = O({
    response: M(O({ clock: M(E("none", "asked_seats")), uses_bank: P(B), increment: P(B), free_ms: P(I(1)), cap_ms: P(I(1)) }, [respCons])),
    after_kan: M(O({ restart_free: M(B) })),
    hand_first_move: P(O({ cap_ms: M(I(1)) })),
    game_first_move: P(O({ cap_ms: M(I(1)) })),
    tenpai_declaration: P(WAIT_SCENE),
    result_confirm: P(WAIT_SCENE),
  }, [firstCons]);
  // 部品 c：時間の組（sets）・時計（clocks）・時間が原因の結果（expiry）の制約、マナーの語、引き継ぐ項目の形（付表 B・D）
  const sub = (o, k) => (isObj(gv(o, k)) ? o[k] : {});         // o.get(k, {})（入れ物でなければ空）
  function setCons(v, g, p, u) {
    const m = [];
    const st = has(v, "stages") ? v.stages : [];
    const abs_ = q => {
      let cur = v;
      for (const k of q.split("/")) {
        if (Array.isArray(cur)) {
          if (!/^[0-9]+$/.test(k) || Number(k) >= cur.length) return true;
          cur = cur[Number(k)];
        } else if (!isObj(cur) || !has(cur, k)) return true;
        else cur = cur[k];
      }
      return false;
    };
    const un = q => (u.has(`${p}/${q}`) && abs_(q)) || (q.startsWith("scenes/") && u.has(`${p}/scenes`) && !has(v, "scenes")) || (q.startsWith("stages/") && u.has(`${p}/stages`) && !has(v, "stages"));
    st.forEach((s, i) => { if (has(s, "moves") !== (i !== st.length - 1) && !un(`stages/${i}/moves`)) m.push("moves は、最後でない段に必ず書き、最後の段には書いてはならない"); });
    const sc = has(v, "scenes") ? v.scenes : {};
    const maybe = k => st.some(s => has(s, k));
    const r = sub(sc, "response");
    if (sub(sc, "after_kan").restart_free === true && !maybe("free_ms")) m.push("猶予のある段が無い時、after_kan.restart_free は false");
    if (r.increment === true && !maybe("increment")) m.push("increment のある段が無い時、response.increment は false");
    for (const k of ["response", "tenpai_declaration", "result_confirm"]) {
      if (sub(sc, k).uses_bank === true && !(maybe("bank") || maybe("periods"))) m.push(`bank・periods のある段が無い時、${k}.uses_bank は false`);
    }
    const reaches = [];
    st.forEach((x, i) => {
      const carried = i > 0 && st[i - 1].carry_over === true;
      const rc = reach(x, `${p}/stages/${i}`, u, carried); reaches.push(rc);
      if (has(x, "cap_ms") && x.cap_ms >= rc) m.push(`stages/${i}: 届かない cap_ms は書いてはならない（猶予＋持ち時間の最大より小さくする）`);
      const w = gv(sub(x, "increment"), "within_ms");
      if (w !== undefined && w !== null && w >= Math.min(rc, dflt(x, "cap_ms", INF))) m.push(`stages/${i}: increment.within_ms は、1 手に使える最大の時間より小さい（それ以上なら条件にならない）`);
    });
    for (let i = 0; i < st.length - 1; i++) {
      const x = st[i], y = st[i + 1];
      if (eq(restOf(x, "moves", "carry_over"), restOf(y, "moves", "carry_over")) && !["bank", "periods"].some(k => has(x, k))) m.push("bank も periods も無い、隣と中身が同じ段は書いてはならない");
      if (x.carry_over === true && !has(y, "bank")) m.push("carry_over が true の次の段には bank が要る");
    }
    for (const k of ["response", "tenpai_declaration", "result_confirm"]) {
      const e = sub(sc, k);
      if (e.uses_bank === true && has(e, "cap_ms") && !(k === "response" && e.increment === true) && st.length) {
        const top = Math.max(...st.map((x, i) => (!has(x, "periods") ? bmax(x, i > 0 && st[i - 1].carry_over === true) : INF)));
        if (e.cap_ms >= dflt(e, "free_ms", 0) + top) m.push(`届かない ${k}.cap_ms は書いてはならない`);
      }
    }
    for (const k of ["hand_first_move", "game_first_move"]) {
      const c = gv(sub(sc, k), "cap_ms");
      if (c !== undefined && c !== null && st.length) {
        if (c === gv(st[0], "cap_ms")) m.push(`${k}.cap_ms が最初の段の cap_ms と同じ値の時は書いてはならない`);
        if (c >= reaches[0]) m.push(`届かない ${k}.cap_ms は書いてはならない`);
      }
    }
    const role = gv(sub(v, "applies_to"), "role");
    if (has(sc, "game_first_move") && role === "non_dealer") m.push("子の組に game_first_move は書けない（対局の最初の 1 打は親）");
    if ((role === "dealer" || role === "non_dealer") && st.some(s => gv(sub(s, "bank"), "restore") === "never" || (has(s, "periods") && gv(sub(s, "bank"), "restore") !== "hand") || has(s, "moves")))
      m.push("role で分ける組は、局をまたぐ持ち時間（restore が never の bank、局ごとに戻らない periods、moves）を持てない");
    return uniqKeep(m).join("; ") || null;
  }
  const SET = O({ applies_to: M(O({ seat_kind: M(E("any", "human", "ai")), role: M(E("any", "dealer", "non_dealer")) })), stages: M(A(STAGE, "seq", 1)), scenes: M(SCENES) }, [setCons]);

  function clocksCons(v) {
    const m = [];
    const sets = has(v, "sets") ? v.sets : [];
    const aps = sets.map(s => sub(s, "applies_to"));
    const key = aps.map(a => [nz(a.seat_kind), nz(a.role)]);
    const body = sets.map(s => cj(restOf(s, "applies_to")));
    const nogfm = s_ => { const d = restOf(s_, "applies_to"); if (isObj(d.scenes)) d.scenes = restOf(d.scenes, "game_first_move"); return cj(d); };
    const body2 = sets.map(nogfm);                 // 対局の最初の 1 打は親だけなので、親と子を比べる時は除く
    const SHAPES = { 1: [["any", "any"]], seat: [["ai", "any"], ["human", "any"]], role: [["any", "dealer"], ["any", "non_dealer"]],
      4: [["ai", "dealer"], ["ai", "non_dealer"], ["human", "dealer"], ["human", "non_dealer"]] };
    let shape = null;
    for (const n of ["1", "seat", "role", "4"]) if (eq(key, SHAPES[n])) { shape = n; break; }
    if (sets.length && key.every(x => x[0] !== null && x[1] !== null) && shape === null)
      m.push("組の分け方は 4 つの形のどれか（この順で書く）：全部の席で 1 つ／ai・human の 2 つ（role は any）／dealer・non_dealer の 2 つ（seat_kind は any）／ai-dealer・ai-non_dealer・human-dealer・human-non_dealer の 4 つ");
    if (shape === "seat" && body[0] === body[1]) m.push("中身が同じ 2 つの組は、1 つの組（any・any）で書く");
    if (shape === "role" && body2[0] === body2[1]) m.push("親と子で中身が同じ（game_first_move を除いて）2 つの組は、1 つの組（any・any）で書く");
    if (shape === "4") {
      if (body2[0] === body2[1] && body2[2] === body2[3]) m.push("親と子で中身が同じ時は、ai・human の 2 つの組で書く");
      if (body[0] === body[2] && body[1] === body[3]) m.push("ai と human で中身が同じ時は、dealer・non_dealer の 2 つの組で書く");
    }
    const r = gv(v, "rounding");
    const stagesOf = x => (has(x, "stages") ? x.stages : []);
    let banks = [];
    for (const x of sets) for (const s of stagesOf(x)) if (isInt(gv(sub(s, "bank"), "initial_ms"))) banks.push(s.bank.initial_ms);
    for (const x of sets) for (const s of stagesOf(x)) if (isInt(gv(sub(sub(s, "bank"), "reset"), "value_ms"))) banks.push(s.bank.reset.value_ms);
    const anybank = sets.some(x => stagesOf(x).some(s_ => has(s_, "bank")));
    const msp = dflt(v, "min_spend_ms", 0);
    if (isObj(r) && msp % dflt(r, "unit_ms", 1)) m.push("min_spend_ms は rounding.unit_ms の倍数");
    if (isObj(r) && r.mode === "ceil" && msp > 0 && msp <= dflt(r, "unit_ms", 0)) m.push("切り上げの時、unit_ms 以下の min_spend_ms は効かないので書いてはならない（0 と書く）");
    if (!anybank) {
      if (!(r === undefined || r === null || r === "none") || msp !== 0) m.push("bank の無い時、rounding は none、min_spend_ms は 0（丸めと最少消費は、bank からの消費にだけ当たる）");
    }
    if (banks.length) {
      const mn = Math.min(...banks);
      if (isObj(r) && dflt(r, "unit_ms", 0) >= mn) m.push("rounding.unit_ms は、いちばん小さい bank.initial_ms より小さい");
      if (msp >= mn) m.push("min_spend_ms は、いちばん小さい bank.initial_ms より小さい");
    }
    if (nz(v.unmeasured) !== "none" && sets.some(s => has(sub(s, "scenes"), "hand_first_move") || has(sub(s, "scenes"), "game_first_move")))
      m.push("第一打を測らない時、hand_first_move・game_first_move を書いてはならない");
    const stg = [];
    for (const x of sets) for (const s_ of stagesOf(x)) stg.push(s_);
    if (isObj(r) && r.mode === "ceil" && isInt(r.unit_ms) && v.min_spend_ms === 0 && stg.length && sets.every(x => stagesOf(x).length === 1) && stg.every(s_ =>
      subset(Object.keys(s_), ["free_ms", "bank", "cap_ms"]) && isObj(s_.bank) && s_.bank.restore === "never" && !has(s_.bank, "reset")
      && isInt(s_.bank.initial_ms) && s_.bank.initial_ms % r.unit_ms === 0 && has(s_, "free_ms")) && !sets.some(x =>
      ["response", "tenpai_declaration", "result_confirm"].some(k => sub(sub(x, "scenes"), k).uses_bank === true)) && sets.every(x => sub(sub(x, "scenes"), "after_kan").restart_free === false))
      m.push("切り上げの丸めで、単位の倍数の bank（局をまたぐ）だけの段は書いてはならない（秒読み＝periods で書く。同じ動きになる）");
    const pd = gv(v, "pause_on_declaration");
    if (isObj(pd) && pd.riichi === "none" && pd.call === "none") m.push("どちらも止めない時は pause_on_declaration を none と書く");
    return uniqKeep(m).join("; ") || null;
  }
  const CLOCKS = O({
    turn_start: M(E("draw", "previous_discard")),
    rounding: M(U(E("none"), O({ unit_ms: M(I(2)), mode: M(E("floor", "ceil")) }))),
    min_spend_ms: M(I(0)),
    sets: M(A(SET, "seq", 1)),
    unmeasured: M(E("none", "first_go_around_unbroken", "own_first_discard")),
    pause_on_declaration: M(U(E("none"), O({ riichi: M(E("until_next_draw", "none")), call: M(E("until_exposed", "none")) }))),
  }, [clocksCons]);

  const ENDS = ["lose", "disqualify", "chombo"];
  const EXP_NO = ["correct", "cancel", "ron_restricted", "choice"];
  function expRes(v) {
    const rs = has(v, "results") ? v.results : [], m = resultsCons(rs, "");
    for (const r of rs) {
      if (EXP_NO.includes(r.kind)) m.push(`時間が原因の結果に ${r.kind} は書けない`);
      if (has(r, "enforce") || has(r, "void_if")) m.push("時間が原因の結果に enforce・void_if は付けられない");
    }
    return m;
  }
  function moveCons(v) {
    const m = expRes(v);
    const ends = (has(v, "results") ? v.results : []).some(r => ENDS.includes(r.kind));
    const plain = v.action === "none" && v.rest_of_hand === "normal";
    if (v.action === "continue") {
      if (dflt(v, "rest_of_hand", "normal") !== "normal") m.push("action が continue の時、rest_of_hand は normal と書く");
      if (ends) m.push("action が continue の時、局か対局を終える結果は書けない");
      if (has(v, "results") && v.results.every(r => r.kind === "none")) m.push("action が continue の時は、none でない結果が要る（何も科さずに待つなら、時計を書かない）");
      return joinOrNull(m);
    }
    if (ends && (dflt(v, "action", "none") !== "none" || dflt(v, "rest_of_hand", "normal") !== "normal")) m.push("局か対局を終える結果（lose・disqualify・chombo）の時、action は none、rest_of_hand は normal と書く");
    if (plain && !ends && has(v, "results")) m.push("action が none で rest_of_hand が normal の時は、局か対局を終える結果（lose・disqualify・chombo）が要る");
    return joinOrNull(m);
  }
  const rc_ = v => joinOrNull(expRes(v));
  const ADJ = O({ by: M(E("adjudicator")) });
  const MOVE_EXP = O({ action: M(E("auto_discard", "continue", "none")), results: M(RESULTS), rest_of_hand: M(E("normal", "unlimited")) }, [moveCons]);
  const EXPIRY = O({
    move: X(MOVE_EXP),
    move_cap: X(MOVE_EXP),
    response: X(O({ action: M(E("auto_pass")), results: M(RESULTS) }, [rc_])),
    declaration: X(O({ tenpai: M(E("auto_tenpai", "auto_noten")) })),
    idle: X(O({ after_ms: M(I(1)), then: M(E("auto_discard_mode")) })),
    slow_play: X(O({ limit: M(ADJ), results: M(RESULTS) }, [rc_])),
  });
  const GAME = O({ limit_ms: M(I(1)), then: M(U(E("stop_now"), O({ during_hand: M(I(0)), between_hands: M(I(0)) }))) });
  const TIMING = O({
    clocks: X(U(E("none"), CLOCKS)),
    game: X(U(E("none"), GAME)),
    deadlines: X(MAP(DEADLINE_NAMES, DEADLINE)),
    expiry: X(EXPIRY),
  });

  // ---- §5 マナー（id に入らない）
  const OC_ = "other_conduct";
  const MANNER_ITEMS = { call_sequence: "call_order", chi_after_beat: OC_, audible_declaration: "no_declaration", reveal_both_hands: OC_,
    drawn_tile_apart: OC_, gentle_discard: "rough_play", hand_over_sticks: "rough_play", lower_rinshan: OC_,
    score_call: OC_, no_criticism: OC_, no_sakizumo: "sakizumo", no_shown_tile: "shown_tile", no_koshi: "koshi",
    announce_long_think: OC_, six_per_row: OC_, no_talk_about_hand: OC_, no_kotegaeshi: OC_ };

  const NEW_GR = { furiten: FURITEN, claims: CLAIMS, penalties: PENALTIES };
  const TOP = ["format", "version", "name", "id", "tileset", "players", "hand_size", "length", "rounds_total", "winds", "wall_rules",
    "game_rules", "end", "settlement", "timing", "unknown", "extensions", "manners", "meta"];
  // 引き継ぐ項目の入れ物の種別（付表 B）
  const MAPS = new Set(["game_rules.marks", "game_rules.yaku.overrides", "game_rules.flow.renchan.by_bakaze"]);
  const SETS = new Set(["game_rules.flow.kan_kinds", "game_rules.pao.yakuman", "game_rules.nuki.tiles", "settlement.yakitori.revive"]);
  const ATOM = new Set(["settlement.uma", "settlement.payout", "settlement.chips", "settlement.external_points", "game_rules.mark_overrides"]);
  const GONE = new Set(["game_rules.flow.riichi.furiten_riichi", "end.time_limit_sec", "game_rules.penalties.chombo", "game_rules.penalties.false_call", "game_rules.penalties.noten_riichi"]);
  const NULLABLE = new Set(["end.cold_points", "end.max_honba", "game_rules.flow.max_kans_per_player", "game_rules.scoring.limits.kazoe_from",
    "game_rules.scoring.shibari.from_honba", "settlement.payout", "game_rules.scoring.tsumo_table"]);
  // ---- 引き継ぐ項目のうち、丸ごと 1 つの値と牌山の形（付表 D）
  const VOC = BUNDLE.vocab;
  const NUKI_NEW = O({ on_last_draw: D(B, false), breaks_first_turn: D(B, true), rinshan_yaku: D(B, true), dora_in_hand: D(E("all", "hand", "none"), "none") });
  const SCORING_NEW = O({ honba: P(O({ ron: M(I(0)), tsumo_each: M(I(0)) })), fixed_fu: D(I(20), 20) });
  const YAKU_NEW = O({ common_winds: D(A(E("E", "N", "S", "W"), "set"), []) });
  const FLOW_NEW = O({ dealer_pass: P(O({ kind: M(E("forced", "optional")), from_honba: M(I(1)), honba: M(E("clear", "keep")) })) });
  const EXTRA = { dora: DORA_NEW, flow: FLOW_NEW, nuki: NUKI_NEW, scoring: SCORING_NEW, yaku: YAKU_NEW };
  const YAKU_TABLE = BUNDLE.yaku_tables["riichi-standard"];
  const OFFS = A(I(0), "seq"), OFFS_NEG = A({ t: "int", lo: -1e6 }, "seq");
  const WALL = O({ deal: M(E("N_each_then_1_to_dealer")), dead_wall: M(I(0)), dora_indicator: P(OFFS), ura_indicator: P(OFFS),
    kan_dora: P(OFFS_NEG), kan_ura: P(OFFS_NEG), rinshan: P(U(E("live"), OFFS_NEG)), rinshan_reserved: P(CONST(true)), kan_shrink: P(I(1)),
    break: M(O({ by: M(E("dice", "fixed", "none")) })) });
  const MARK_WHEN_N = O({ state: P(E("riichi")), how: P(E("tsumo", "ron")), ippatsu_only: P(CONST(true)), rinshan_ok: P(CONST(false)), haitei_ok: P(CONST(false)), menzen_only: P(CONST(true)) });
  const MARK_F = { effects: M(A(E("dora", "yaku", "almighty", "reverse", "none", "visible"), "set", 1)), when: P(MARK_WHEN_N), forced_high: P(CONST(true)),
    value: P(I(2)), as_ura_indicator: P(E("choose_any")), visible_where: P(A(E("hand", "draw", "wall", "dead_wall"), "set", 1)) };
  const MARK_N = O(MARK_F);
  const MARK_OV_N = O(Object.assign(restOf(MARK_F, "visible_where"), { tile_kind: P(STR()), tile_id: P(I(0)), mark: P(STR()) }));
  const HAN = U(CONST(false), I(1), O({ closed: P(I(1)), open: P(I(1)) }), STR("yakuman(:[2-9]|:[1-9][0-9]+)?"));
  const BAKAZE_F = {};
  for (const k of ["dealer_win", "dealer_tenpai", "all_noten", "draw", "dealer_noten"]) BAKAZE_F[k] = P(B);
  const BAKAZE = O(BAKAZE_F);
  const NUMS = A(NUM(), "seq", 1);
  const UMA_N = U(NUMS, O({ by_floating: M(MAP("[1-9][0-9]*", NUMS)), threshold: P(U(E("start"), I(0))), includes_threshold: P(CONST(false)) }));
  const CHIP_N = O({ on: M(E(...VOC.chips_on)), kind: P(E(...VOC.win_kinds)), mark: P(STR()), tile_kind: P(STR()), tile_id: P(I(0)),
    when: P(E("menzen", "tsumo", "ron")), per: M(E("tile", "event")), count: M(I(1)), payer: M(E(...VOC.chips_payer)),
    kan_kind: P(A(E(...VOC.kan_kinds), "set", 1)), win_tile: P(CONST(true)) });
  const EXT_N = O({ system: M(STR()), kind: M(E("rank_only", "rank_plus_raw", "formula")), raw_base: P({ t: "int", lo: -1e12 }), raw_divisor: P(I(1)),
    rank_points: P(U(NUMS, O({ by_player_rank: M(MAP("[^/~\\x00-\\x1f\\x7f]+", NUMS)) }))), rounding: P(STR("[a-z0-9_.]+")) });
  const PAYOUT_N = U(NULL, O({ unit: M(O({ code: M(STR("[A-Z]{2,8}")), name: P(STR()) })), per_pt: M(NUM(0.001)), chip_value: P(NUM(0)), rounding: P(E("round_100")) }));
  const YAKI_PEN = T("kind", { chips: { count: M(I(1)) }, points: { value: M(I(1)) } });
  const YAKI_REV = A(U(E("all_cleared", "feed_yakitori", "last_cleared_returns"), O({ time_limit_sec: M(I(1)) })), "set");
  const TSUMO_T = U(NULL, MAP("0|[1-9][0-9]*", A(I(0), "seq", 2)));
  // 書かない時と同じ値（付表 C）。正規形で取り除く
  const ELEM_DROP = { value: 1, forced_high: false, as_ura_indicator: "normal", win_tile: false, includes_threshold: true };
  const WHEN_DROP = { state: "any", how: "any", ippatsu_only: false, rinshan_ok: true, haitei_ok: true, menzen_only: false };
  // 部品 d：引き継ぐ項目（1.1.1 の節）を正規形にする部品（型の厳密な比べ、付表 C・D、既定値と等しい所の取り除き）
  const DEF = BUNDLE.defaults;
  const ptr = path => "/" + path.split(".").join("/");
  /* 引き継ぐ項目（決まったキーの入れ物の中）：型を厳密に比べる。 */
  function sameType(given, def, path) {
    if (given === null) {
      if (NULLABLE.has(path)) return;
      throw new Bad(`${ptr(path)}: null は書けない`);
    }
    if (def === null || def === undefined) return;
    if (isBool(def)) { if (!isBool(given)) throw new Bad(`${ptr(path)}: 真偽`); }
    else if (isNum(def)) { if (!isInt(given)) throw new Bad(`${ptr(path)}: 整数`); }
    else if (isStr(def)) { if (!isStr(given)) throw new Bad(`${ptr(path)}: 文字列`); }
    else if (isObj(def)) { if (!isObj(given) && !ATOM.has(path)) throw new Bad(`${ptr(path)}: 入れ物`); }
    else if (Array.isArray(def)) { if (!(Array.isArray(given) || isObj(given)) || (isObj(given) && !ATOM.has(path))) throw new Bad(`${ptr(path)}: 並び`); }
  }
  const typeOf = v => (v === null ? "null" : Array.isArray(v) ? "list" : typeof v);
  function drop(d, table) {
    const o = {};
    for (const [k, v] of Object.entries(d)) if (!(has(table, k) && typeOf(v) === typeOf(table[k]) && v === table[k])) o[k] = v;
    return o;
  }
  function markPre(v, path) {
    if (!isObj(v)) throw new Bad(`${path}: 入れ物`);
    v = drop(v, ELEM_DROP);
    if (has(v, "when")) {
      if (!isObj(v.when)) throw new Bad(`${path}/when: 入れ物`);
      const w = drop(v.when, WHEN_DROP);
      if (Object.keys(w).length) v.when = w; else delete v.when;
    }
    return v;
  }
  function markWhenOk(m, path) {
    const w = has(m, "when") ? m.when : {};
    if (w.state === "riichi" && truthy(w.menzen_only)) throw new Bad(`${path}/when: 立直の条件があれば、menzen_only は書いてはならない（含まれている）`);
    if (truthy(w.ippatsu_only) && w.state === "riichi") throw new Bad(`${path}/when: ippatsu_only があれば、state: riichi は書いてはならない（含まれている）`);
    if (w.how === "ron" && w.rinshan_ok === false) throw new Bad(`${path}/when: how が ron の時、rinshan_ok は書いてはならない（嶺上はツモだけ）`);
  }
  /* 役の表での値を、比べる形（false／{closed, open}／yakuman の文字列／null＝表に無い）にする。 */
  function hanBase(name, base) {
    if (base !== "riichi-standard") return null;
    if (has(YAKU_TABLE.yakuman, name)) { const n = YAKU_TABLE.yakuman[name]; return n === 1 ? "yakuman" : `yakuman:${n}`; }
    const b = has(YAKU_TABLE.yaku, name) ? YAKU_TABLE.yaku[name] : null;
    if (b === null) return null;
    if (b === false) return false;
    if (isInt(b) && b !== 0) return { closed: b, open: b };
    if (isObj(b)) return { closed: nz(b.closed), open: nz(b.open) };
    return b;
  }
  function hanSame(name, v, base) {
    const b = hanBase(name, base);
    if (b === null) return v === false;            // 表に無い役の false は、書かないのと同じ
    const cur = isInt(v) ? { closed: v, open: v } : (isObj(v) ? { closed: nz(v.closed), open: nz(v.open) } : v);
    return typeOf(cur) === typeOf(b) && eq(cur, b);
  }
  /* 役の上書き：同じ値を 2 通りに書けないようにする。 */
  function hanCanon(name, v, path, base) {
    if (isObj(v)) {
      if (!Object.keys(v).length) throw new Bad(`${path}: 空は書けない（役を使わない時は false）`);
      if (has(v, "closed") && nz(v.closed) === nz(v.open)) throw new Bad(`${path}: 門前と鳴きが同じ翻数の時は、数 1 つで書く`);
    }
    if (hanSame(name, v, base)) throw new Bad(`${path}: 役の表と同じ値（表に無い役の false を含む）の上書きは書いてはならない`);
  }
  /* 丸ごと 1 つの値：形を確かめ（付表 D）、書かない時と同じ値を取り除く（付表 C）。 */
  function elemNorm(given, path, ctx) {
    ctx = ctx || {};
    const pp = ptr(path);
    if (path === "game_rules.marks") {
      if (!isObj(given)) throw new Bad(`${pp}: 入れ物`);
      const out = {};
      for (const [k, v] of Object.entries(given)) {
        if (!k || /[/~\x00-\x1f\x7f]/.test(k)) throw new Bad(`${pp}: 印の名前に使えない文字`);
        const m = norm(MARK_N, markPre(v, `${pp}/${k}`), `${pp}/${k}`);
        if (!has(m, "effects")) throw new Bad(`${pp}/${k}/effects: 必須`);
        if (m.effects.includes("none") && m.effects.length > 1) throw new Bad(`${pp}/${k}/effects: none は単独`);
        if (m.effects.includes("reverse") && !m.effects.includes("almighty")) throw new Bad(`${pp}/${k}/effects: reverse は almighty と共に`);
        if (m.effects.includes("visible") !== has(m, "visible_where")) throw new Bad(`${pp}/${k}: visible_where は、effects に visible がある時だけ必ず書く`);
        const vw = has(m, "visible_where") ? m.visible_where : [];
        if (vw.includes("hand") && vw.includes("draw")) throw new Bad(`${pp}/${k}/visible_where: draw は hand と一緒に書いてはならない（hand に含まれる）`);
        if (eq(m.effects, ["none"])) throw new Bad(`${pp}/${k}: 効果が none だけの印は書いてはならない（書かないのと同じ）`);
        markWhenOk(m, `${pp}/${k}`);
        out[k] = m;
      }
      return out;
    }
    if (path === "game_rules.mark_overrides") {
      if (!Array.isArray(given)) throw new Bad(`${pp}: 並び`);
      const out = [];
      given.forEach((v, i) => {
        const m = norm(MARK_OV_N, markPre(v, `${pp}/${i}`), `${pp}/${i}`);
        if (!has(m, "effects")) throw new Bad(`${pp}/${i}/effects: 必須`);
        if (m.effects.includes("visible")) throw new Bad(`${pp}/${i}: visible は印（marks）にだけ書ける`);
        if (m.effects.includes("none") && m.effects.length > 1) throw new Bad(`${pp}/${i}/effects: none は単独`);
        if (!has(m, "tile_kind") && !has(m, "tile_id")) throw new Bad(`${pp}/${i}: tile_kind か tile_id が必要`);
        markWhenOk(m, `${pp}/${i}`);
        out.push(m);
      });
      const tgt = out.map(m => cj({ tile_kind: nz(m.tile_kind), tile_id: nz(m.tile_id), mark: nz(m.mark) }));
      if (new Set(tgt).size !== tgt.length) throw new Bad(`${pp}: 同じ牌・同じ印を指す要素を 2 つ書いてはならない（先の 1 つしか使われない）`);
      return out;
    }
    if (path === "game_rules.yaku.overrides") {
      const out = norm(MAP("[a-z0-9_]+", HAN), given, pp);
      for (const [k, v] of Object.entries(out)) hanCanon(k, v, `${pp}/${k}`, has(ctx, "yaku_base") ? ctx.yaku_base : "riichi-standard");
      return out;
    }
    if (path === "game_rules.flow.renchan.by_bakaze") {
      const out = norm(MAP(["E", "S", "W", "N"], BAKAZE), given, pp);
      const outer = Object.assign({}, truthy(ctx.renchan) ? ctx.renchan : {}, { dealer_noten: false });
      for (const [k, v] of Object.entries(out)) {
        if (!Object.keys(v).length) throw new Bad(`${pp}/${k}: 空は書いてはならない`);
        for (const [a, x] of Object.entries(v)) if (isBool(outer[a]) && outer[a] === x) throw new Bad(`${pp}/${k}/${a}: 場風を問わない設定（または書かない時）と同じ値は書いてはならない`);
      }
      return out;
    }
    if (path === "settlement.uma") {
      let g = isObj(given) ? drop(given, ELEM_DROP) : given;
      if (isObj(g) && g.threshold === "return") g = restOf(g, "threshold");
      const out = norm(UMA_N, g, pp);
      if (isObj(out)) {
        const th = gv(out, "threshold");
        if (isInt(th) && (th === ctx.return_points || th === ctx.start_points)) throw new Bad(`${pp}/threshold: 返し点・配給原点と同じ数は、return（書かない）か start と書く`);
      }
      return out;
    }
    if (path === "settlement.payout") {
      if (isObj(given) && has(given, "fees")) throw new Bad("/settlement/payout/fees: 2.0 には無い項目（settlement.fees に書く）");
      let g = given;
      if (isObj(given)) { g = {}; for (const [k, v] of Object.entries(given)) if (!(k === "rounding" && v === "none")) g[k] = v; }
      return norm(PAYOUT_N, g, pp);
    }
    if (path === "settlement.chips") {
      if (!Array.isArray(given)) throw new Bad(`${pp}: 並び`);
      const out = [];
      given.forEach((c0, i) => {
        if (!isObj(c0)) throw new Bad(`${pp}/${i}: 入れ物`);
        const pre = {};
        for (const [k, v] of Object.entries(c0)) if (!(k === "when" && v === "always")) pre[k] = v;
        const c = norm(CHIP_N, drop(pre, ELEM_DROP), `${pp}/${i}`);
        if ((c.kind === "tsumo" || c.kind === "ron") && nz(c.when) === nz(c.kind)) throw new Bad(`${pp}/${i}: kind と同じ when は書いてはならない（含まれている）`);
        if (has(c, "kan_kind") && c.kan_kind.length === VOC.kan_kinds.length) throw new Bad(`${pp}/${i}/kan_kind: 全部の種類を書いてはならない（書かないのと同じ）`);
        out.push(c);
      });
      out.sort((a, b) => cmpStr(cj(a), cj(b)));
      if (new Set(out.map(cj)).size !== out.length) throw new Bad(`${pp}: 同じ要素を 2 回書いてはならない`);
      for (const a of out) for (const b of out) {
        if (a.when === "tsumo" && b.when === "ron" && eq(restOf(a, "when"), restOf(b, "when"))) throw new Bad(`${pp}: when だけが tsumo と ron で違う 2 行は、when を書かない 1 行で書く`);
      }
      return out;
    }
    if (path === "settlement.external_points") {
      if (!Array.isArray(given)) throw new Bad(`${pp}: 並び`);
      const out = given.map((e, i) => {
        let g = e;
        if (isObj(e)) { g = {}; for (const [k, v] of Object.entries(e)) if (!(k === "rounding" && v === "none")) g[k] = v; }
        return norm(EXT_N, g, `${pp}/${i}`);
      });
      out.forEach((e, i) => { if (!has(e, "system")) throw new Bad(`${pp}/${i}/system: 必須`); });
      const sys = out.map(e => e.system);
      if (new Set(sys).size !== out.length) throw new Bad(`${pp}: 同じ system を 2 回書いてはならない`);
      if (!eq(sys, sortedStr(sys))) throw new Bad(`${pp}: system の昇順に書く`);
      return out;
    }
    return deepCopy(given);
  }
  const CTX = {};
  /* 引き継ぐ項目：既定値と等しい所を取り除く。全部取り除かれたら ABSENT。 */
  function strip(given, def, path) {
    if (GONE.has(path)) throw new Bad(`${ptr(path)}: 2.0 には無い項目`);
    sameType(given, def, path);
    if (path === "settlement.yakitori.revive") {
      given = norm(YAKI_REV, given, ptr(path));
      const d = Array.isArray(def) ? def.slice().sort((a, b) => cmpStr(cj(a), cj(b))) : def;
      return eq(given, d) ? ABSENT : given;
    }
    if (path === "settlement.yakitori.penalty") { given = norm(YAKI_PEN, given, ptr(path)); return cj(given) === cj(def) ? ABSENT : given; }
    if (SETS.has(path) && Array.isArray(given)) {
      if (given.some(x => !isStr(x) || !x)) throw new Bad(`${ptr(path)}: 文字列の集合`);
      const g = sortedStr(given), d = Array.isArray(def) ? sortedStr(def) : def;
      if (new Set(g).size !== g.length) throw new Bad(`${ptr(path)}: 同じ要素を 2 回書いてはならない`);
      return eq(g, d) ? ABSENT : g;
    }
    if (MAPS.has(path) || ATOM.has(path)) {
      const g = elemNorm(given, path, CTX);
      return cj(g) === cj(def) ? ABSENT : g;
    }
    if (!isObj(given) || !isObj(def)) {
      return ((typeOf(given) === typeOf(def)) && eq(given, def)) ? ABSENT : deepCopy(given);
    }
    const d = Object.assign({}, def);
    if (has(DEF.enabled_defaults, path) && given.enabled === true) Object.assign(d, DEF.enabled_defaults[path]);
    if (path === "game_rules.scoring" && given.table === "additive") d.additive = DEF.additive_defaults;
    const out = {};
    for (const [k, v] of Object.entries(given)) {
      const p = `${path}.${k}`;
      if (GONE.has(p)) throw new Bad(`${ptr(p)}: 2.0 には無い項目`);
      if (p === "game_rules.scoring.tsumo_table") {
        const x = norm(TSUMO_T, v, ptr(p));
        if (x !== null) out[k] = x;
        continue;
      }
      if (has(DEF.optional_keys, p)) {
        const dv = DEF.optional_keys[p];
        if (!isStr(v)) throw new Bad(`${ptr(p)}: 文字列`);
        if (v !== dv) out[k] = deepCopy(v);
        continue;
      }
      if (!has(d, k)) {
        if (v === null && !NULLABLE.has(p)) throw new Bad(`${ptr(p)}: null は書けない`);
        out[k] = deepCopy(v); continue;
      }
      const s = strip(v, d[k], p);
      if (s !== ABSENT) out[k] = s;
    }
    return Object.keys(out).length ? out : ABSENT;
  }
  function legacyDefaults(rs) {
    const gr = deepCopy(DEF.game_rules); delete gr.penalties; delete gr.flow.riichi.furiten_riichi;
    const en = deepCopy(DEF.end); delete en.time_limit_sec;
    const se = deepCopy(DEF.settlement);
    if (isInt(rs.players) && rs.players !== 4) se.uma = new Array(rs.players).fill(0);
    return [gr, en, se];
  }
  const PTR_RE = "(/([^/~]|~[01])+)+";
  function loneSurrogate(t) {
    for (let j = 0; j < t.length; j++) {
      const c = t.charCodeAt(j);
      if (c >= 0xd800 && c <= 0xdbff) { const d = t.charCodeAt(j + 1); if (d >= 0xdc00 && d <= 0xdfff) { j++; continue; } return true; }
      if (c >= 0xdc00 && c <= 0xdfff) return true;
    }
    return false;
  }
  function numbersOk(v, path = "", depth = 0) {
    if (depth > 40) throw new Bad(`${Array.from(path).slice(0, 60).join("")}…: 入れ子が深すぎる`);
    if (isNum(v) && !Number.isFinite(v)) throw new Bad(`${path}: 数ではない値`);
    if (isNum(v) && !Number.isInteger(v) && !decOk(v)) throw new Bad(`${path}: 数の範囲の外（整数でない数は、小数 3 桁まで、絶対値 2147483.648 以下）`);
    if (isInt(v) && Math.abs(v) > MAXI) throw new Bad(`${path}: 整数の範囲の外`);
    if (isStr(v) && loneSurrogate(v)) throw new Bad(`${path || "/"}: 文字列に孤立サロゲート文字がある`);      // 拡張の中も見る（id を計算できない）
    if (isObj(v)) for (const [k, x] of Object.entries(v)) {
      if (k === "") throw new Bad(`${path}: 空のキー`);
      if (k === "__proto__") throw new Bad(`${path}: キー __proto__ は書けない`);
      if (loneSurrogate(k)) throw new Bad(`${path}: キーに孤立サロゲート文字がある`);
      numbersOk(x, `${path}/${k}`, depth + 1);
    }
    if (Array.isArray(v)) v.forEach((x, i) => numbersOk(x, `${path}/${i}`, depth + 1));
  }
  /* 思いがけない例外を、必ず Bad にする（Python の _safe）。 */
  function safe(fn) {
    return (...a) => {
      try { return fn(...a); } catch (e) {
        if (e instanceof Bad) throw e;
        if (e instanceof RangeError) throw new Bad("入れ子が深すぎる");
        throw new Bad(`形が合わない（${e && e.name}: ${e && e.message}）`);
      }
    };
  }
  // 部品 d2：1.x の検査（nmahjong/ruleset.py の validate を 1 行ずつ移したもの）。2.0 の検査は、引き継ぐ項目をこれに通す
  /* Python が x["k"] と直に引く所：無ければ KeyError（検査全体が「形が合わない（KeyError: 'k'）」になる）。 */
  class PyError extends Error { constructor(name, message) { super(message); this.name = name; } }
  function K_(o, k) {
    if (Array.isArray(o)) { if (Number.isInteger(k) && k >= 0 && k < o.length) return o[k]; throw new PyError(Number.isInteger(k) ? "IndexError" : "TypeError", "list index"); }
    if (!isObj(o)) throw new PyError("TypeError", "not subscriptable");
    if (!has(o, k)) throw new PyError("KeyError", pyRepr(k));
    return o[k];
  }
  const items_ = o => { if (!isObj(o)) throw new PyError("AttributeError", "object has no attribute 'items'"); return Object.entries(o); };
  const get_ = (o, k, d) => { if (!isObj(o)) throw new PyError("AttributeError", "object has no attribute 'get'"); return has(o, k) ? o[k] : d; };   // o.get(k, d)（o が入れ物でなければ AttributeError）
  const iter_ = o => { if (Array.isArray(o)) return o; if (isObj(o)) return Object.keys(o); if (isStr(o)) return Array.from(o); throw new PyError("TypeError", "object is not iterable"); };
  const pyInt = v => isInt(v) || isBool(v);                 // Python の isinstance(v, int)（真偽も int）
  const numOf = v => (v === true ? 1 : v === false ? 0 : v);
  const ENUM = DEF.enum;
  const YAKU_NAMES = new Set(Object.keys(VOC.yaku).concat(Object.keys(VOC.yakuman)));
  const inList = (list, v) => list.some(x => (isObj(x) || Array.isArray(x) || isObj(v) || Array.isArray(v)) ? eq(x, v) : (x === v || (isNum(x) && isBool(v) && x === numOf(v)) || (isBool(x) && isNum(v) && numOf(x) === v)));
  function lEnum(v, key, path, errs) { if (!inList(ENUM[key], v === undefined ? null : v)) errs.push(`${path}: 語彙外 ${pyRepr(v)}（${pyRepr(ENUM[key])}）`); }
  function lInt(v, path, errs, lo = null, hi = null, allowNone = false) {
    if ((v === null || v === undefined) && allowNone) return true;
    if (!isInt(v)) { errs.push(`${path}: 整数であるべき ${pyRepr(v)}`); return false; }
    if ((lo !== null && v < lo) || (hi !== null && v > hi)) { errs.push(`${path}: 範囲外 ${v}`); return false; }
    return true;
  }
  function lBool(v, path, errs) { if (!isBool(v)) errs.push(`${path}: 真偽値であるべき ${pyRepr(v)}`); }
  function lHan(v, path, errs) {
    if (v === false) return;
    if (isBool(v)) errs.push(`${path}: true は不可（翻数か false）`);
    else if (isInt(v)) { if (v < 1) errs.push(`${path}: 翻数は 1 以上`); }
    else if (isObj(v)) {
      for (const k of Object.keys(v)) {
        if (k !== "closed" && k !== "open") errs.push(`${path}.${k}: closed／open 以外`);
        else if (v[k] !== null && (!isInt(v[k]) || v[k] < 1)) errs.push(`${path}.${k}: 1 以上の整数か null`);
      }
    } else if (isStr(v)) { if (!fullmatch("yakuman(:[1-9]\\d*)?", v)) errs.push(`${path}: 文字列は 'yakuman' か 'yakuman:n'`); }
    else errs.push(`${path}: 不正な値 ${pyRepr(v)}`);
  }
  function idHex64(s) {
    if (!isStr(s) || !s.startsWith("sha256:")) throw new NM.ValidationError(`id は 'sha256:' で始まる文字列: ${pyRepr(s)}`);
    const h = s.slice(7);
    if (h.length !== 64 || !/^[0-9a-f]*$/.test(h)) throw new NM.ValidationError(`id の 16 進 64 桁が不正: ${pyRepr(s)}`);
    return h;
  }
  function pathExists(obj, path) {
    let cur = obj;
    for (const p of path.split(".")) { if (!isObj(cur) || !has(cur, p)) return false; cur = cur[p]; }
    return true;
  }
  /* 1.x のファイルの検査。戻り値 [正規形, 警告の列]。エラーは NM.ValidationError（複数を ; で連結）。牌表は同梱から id で探す。 */
  function legacyValidate(rs, v2Legacy) {
    if (isObj(rs) && has(digO(rs, "game_rules", "yaku", "overrides"), "yakuhai_common")) throw new NM.ValidationError("game_rules.yaku.overrides: yakuhai_common は 2.0 の役（1.x のファイルには書けない）");
    const norm = NM.ruleset.normalize(rs);
    const errs = [], warns = [];
    const nget = k => (has(norm, k) ? norm[k] : null);
    if (nget("format") !== "nmahjong-ruleset") errs.push("format が nmahjong-ruleset ではない");
    if (nget("version") !== "1.0") errs.push("version が 1.0 ではない");
    const name = nget("name");
    if (!isStr(name) || !/^[a-z0-9][a-z0-9-]*$/.test(name.split("\n")[0]) || (name.includes("\n") && !/^[a-z0-9][a-z0-9-]*\n?$/.test(name))) errs.push(`name が [a-z0-9-]+ ではない: ${pyRepr(name)}`);
    if (has(norm, "id")) {
      try { idHex64(norm.id); if (norm.id !== NM.ruleset.computeId(norm)) errs.push("id が正規形のハッシュと一致しない"); }
      catch (e) { if (e instanceof NM.ValidationError) errs.push(e.message); else throw e; }
    } else errs.push("id が無い");
    const tref = nget("tileset");
    let Kn = null, ts = null;
    if (!isObj(tref) || !isStr(tref.name) || !isStr(tref.id)) errs.push("tileset が {name, id} ではない");
    else {
      ts = (BUNDLE.tilesets || []).find(t => t.id === tref.id) || null;
      if (ts === null) warns.push("牌表が見つからないため K・mark・kind は未照合");
      else Kn = ts.tiles.length;
    }
    const M = nget("players"), N = nget("hand_size");
    lInt(M, "players", errs, 1);
    lInt(N, "hand_size", errs, 1);
    const winds = nget("winds");
    if (!Array.isArray(winds) || (pyInt(M) && winds.length !== numOf(M)) || (truthy(winds) ? iter_(winds) : []).some(w => !inList(ENUM.winds, w))) errs.push("winds は長さ players の E/S/W/N の配列");
    lEnum(nget("length"), "length", "length", errs);
    if (nget("length") === "endless") {
      const e_ = truthy(nget("end")) ? norm.end : {};
      const tobi_ = get_(e_, "tobi", null);
      if (!(truthy(get_(truthy(tobi_) ? tobi_ : {}, "enabled", null)) || nz(get_(e_, "time_limit_sec", null)) !== null || nz(get_(e_, "cold_points", null)) !== null))
        errs.push("length=endless（区切りなし）のときは、終わり方（end.tobi／end.time_limit_sec／end.cold_points）のどれかが要る");
    }
    if (nget("length") === "custom") lInt(nget("rounds_total"), "rounds_total", errs, 1);
    else if (has(norm, "rounds_total")) errs.push("rounds_total は length=custom のときだけ");
    const wr = nget("wall_rules");
    let dead = null;
    if (!isObj(wr)) errs.push("wall_rules が無い");
    else {
      lEnum(nz(wr.deal), "deal", "wall_rules.deal", errs);
      if (lInt(nz(wr.dead_wall), "wall_rules.dead_wall", errs, 0)) dead = wr.dead_wall;
      const br = nz(wr.break);
      if (!isObj(br) || !inList(ENUM["break.by"], nz(br.by))) errs.push("wall_rules.break は {by: dice|fixed|none}");
      const used = new Map();
      const offs = key => {
        const v = nz(wr[key]);
        if (v === null) return null;
        if (key === "rinshan" && v === "live") return "live";
        if (!Array.isArray(v) || !v.length) { errs.push(`wall_rules.${key}: 配列であるべき`); return null; }
        const negOk = ["kan_dora", "kan_ura", "rinshan"].includes(key);
        for (const x of v) {
          if (!lInt(x, `wall_rules.${key}[]`, errs, negOk ? -(truthy(dead) ? dead : 0) : 0)) continue;
          if (x < 0 && !negOk) { errs.push(`wall_rules.${key}: 負のオフセットは kan_dora／kan_ura／rinshan だけ`); continue; }
          if (dead !== null && x >= dead) errs.push(`wall_rules.${key}: オフセット ${x} が dead_wall=${dead} 以上`);
          if (used.has(x) && used.get(x) !== key) errs.push(`wall_rules.${key}: 位置 ${x} が ${used.get(x)} と重複`);
          used.set(x, key);
        }
        return v;
      };
      const d = offs("dora_indicator"), u = offs("ura_indicator"), kd = offs("kan_dora"), ku = offs("kan_ura"), rin = offs("rinshan");
      if (dead === 0 && ["dora_indicator", "ura_indicator", "kan_dora", "kan_ura", "rinshan"].some(k => has(wr, k))) errs.push("dead_wall=0 のとき王牌内の位置項目は書けない");
      if (has(wr, "rinshan_reserved") && (wr.rinshan_reserved !== true || !Array.isArray(rin))) errs.push("wall_rules.rinshan_reserved: true だけ。rinshan が位置の配列のときに書ける");
      if (wr.rinshan_reserved === true && !v2Legacy) {      // 1.x のファイル：この組み合わせは書けない（2.0 は kan_shrink で書く）
        const neg = ["kan_dora", "kan_ura", "rinshan"].filter(k => Array.isArray(wr[k]) && wr[k].some(x => typeof x === "number" && x < 0));
        if (neg.length) errs.push(`wall_rules.rinshan_reserved: true のとき、${neg.join("・")} に負の位置は書けない（カンで山が減らないので、その位置の牌が山に残る。形式 2 の wall_rules.kan_shrink で書く）`);
      }
      if (d !== null && u !== null && d.length !== u.length) errs.push("dora_indicator と ura_indicator の長さが違う");
      if (kd !== null && ku !== null && kd.length !== ku.length) errs.push("kan_dora と kan_ura の長さが違う");
      if (Kn !== null && pyInt(M) && pyInt(N) && dead !== null && numOf(N) * numOf(M) + 1 + dead > Kn) errs.push(`N×M+1+dead_wall = ${numOf(N) * numOf(M) + 1 + dead} > K = ${Kn}`);
    }
    const g = K_(norm, "game_rules"), e = K_(norm, "end"), s = K_(norm, "settlement");
    const fl = K_(g, "flow"), sc = K_(g, "scoring");
    if (isObj(wr) && Array.isArray(wr.rinshan)) {
      const need = pyInt(get_(fl, "max_kans", null)) ? numOf(fl.max_kans) : 0;
      if (wr.rinshan.length < need) errs.push(`rinshan の長さ ${wr.rinshan.length} < max_kans ${need}`);
    }
    const af = K_(g, "agari_form");
    if (af === "standard") { if (pyInt(N) && (((numOf(N) % 3) + 3) % 3) !== 1) errs.push(`agari_form=standard は hand_size mod 3 = 1 が必要（N=${pyRepr(N)}）`); }
    else if (!(isStr(af) && af.startsWith("custom:") && Array.from(af).length > 7)) errs.push("agari_form は standard か custom:<name>");
    const kinds = ts ? new Set(ts.tiles.map(t => t.kind)) : null;
    const marksInTs = ts ? new Set(ts.tiles.filter(t => has(t, "mark")).map(t => t.mark)) : null;
    const markRule = (v, path) => {
      if (!isObj(v)) { errs.push(`${path}: オブジェクトであるべき`); return; }
      const eff = nz(v.effects);
      if (!Array.isArray(eff) || !eff.length || eff.some(x => !inList(ENUM.mark_effects, x))) errs.push(`${path}.effects: ${pyRepr(ENUM.mark_effects)} の配列`);
      else {
        if (eff.includes("none") && eff.length > 1) errs.push(`${path}.effects: none は単独`);
        if (eff.includes("reverse") && !eff.includes("almighty")) errs.push(`${path}.effects: reverse は almighty と共に`);
      }
      for (const k of Object.keys(v)) if (!["effects", "when", "forced_high", "value", "as_ura_indicator", "tile_kind", "tile_id", "mark"].includes(k)) errs.push(`${path}.${k}: 未知の項目`);
      const w = nz(v.when);
      if (w !== null) {
        if (!isObj(w)) errs.push(`${path}.when: オブジェクト`);
        else for (const [k, val] of Object.entries(w)) {
          if (k === "state") lEnum(val, "when.state", `${path}.when.state`, errs);
          else if (k === "how") lEnum(val, "when.how", `${path}.when.how`, errs);
          else if (["ippatsu_only", "rinshan_ok", "haitei_ok", "menzen_only"].includes(k)) lBool(val, `${path}.when.${k}`, errs);
          else errs.push(`${path}.when.${k}: 未知の項目`);
        }
      }
      if (has(v, "value")) lInt(v.value, `${path}.value`, errs, 1);
      if (has(v, "forced_high")) lBool(v.forced_high, `${path}.forced_high`, errs);
    };
    for (const [mk, v] of items_(K_(g, "marks"))) {
      if (marksInTs !== null && !marksInTs.has(mk)) warns.push(`marks.${mk}: 牌表に無い印（効果なし。既定の red は赤なし牌表では無視される）`);
      markRule(v, `game_rules.marks.${mk}`);
    }
    const mo = K_(g, "mark_overrides");
    if (!Array.isArray(mo)) errs.push("mark_overrides は配列");
    else mo.forEach((o, i) => {
      const p = `game_rules.mark_overrides[${i}]`;
      markRule(o, p);
      if (isObj(o)) {
        if (!has(o, "tile_kind") && !has(o, "tile_id")) errs.push(`${p}: tile_kind か tile_id が必要`);
        if (kinds !== null && has(o, "tile_kind") && !kinds.has(o.tile_kind)) errs.push(`${p}.tile_kind: 牌表に無い ${pyRepr(o.tile_kind)}`);
        if (Kn !== null && has(o, "tile_id") && !(pyInt(o.tile_id) && numOf(o.tile_id) >= 0 && numOf(o.tile_id) < Kn)) errs.push(`${p}.tile_id: 範囲外`);
        if (marksInTs !== null && has(o, "mark") && !marksInTs.has(o.mark)) errs.push(`${p}.mark: 牌表に無い印`);
      }
    });
    const dr = K_(g, "dora");
    for (const k of ["indicator", "ura", "kan", "kan_ura"]) lBool(K_(dr, k), `game_rules.dora.${k}`, errs);
    for (const [k, v] of items_(K_(dr, "kan_timing"))) lEnum(v, "kan_timing", `game_rules.dora.kan_timing.${k}`, errs);
    for (const [k, v] of items_(K_(dr, "values"))) lInt(v, `game_rules.dora.values.${k}`, errs, 0);
    const y = K_(g, "yaku");
    lEnum(K_(y, "base"), "yaku.base", "game_rules.yaku.base", errs);
    lBool(K_(y, "chiitoi_four_of_kind"), "game_rules.yaku.chiitoi_four_of_kind", errs);
    for (const [yn, v] of items_(K_(y, "overrides"))) {
      if (!YAKU_NAMES.has(yn)) errs.push(`yaku.overrides.${yn}: 語彙に無い役`);
      lHan(v, `game_rules.yaku.overrides.${yn}`, errs);
    }
    const pao = K_(g, "pao");
    for (const yn of iter_(K_(pao, "yakuman"))) if (!(isStr(yn) && has(VOC.yakuman, yn))) errs.push(`pao.yakuman: 語彙に無い役満 ${pyRepr(yn)}`);
    lEnum(K_(pao, "tsumo"), "pao.tsumo", "game_rules.pao.tsumo", errs);
    lEnum(K_(pao, "ron"), "pao.ron", "game_rules.pao.ron", errs);
    lEnum(K_(pao, "honba_kyotaku"), "pao.honba_kyotaku", "game_rules.pao.honba_kyotaku", errs);
    lBool(K_(pao, "daiminkan_rinshan"), "game_rules.pao.daiminkan_rinshan", errs);
    const nm = K_(g, "nagashi_mangan");
    lBool(get_(nm, "enabled", null), "game_rules.nagashi_mangan.enabled", errs);
    if (truthy(nm.enabled)) {
      lEnum(nz(nm.as), "nagashi.as", "game_rules.nagashi_mangan.as", errs);
      lBool(nz(nm.noten_penalty), "game_rules.nagashi_mangan.noten_penalty", errs);
      lBool(nz(nm.renchan_if_dealer_tenpai), "game_rules.nagashi_mangan.renchan_if_dealer_tenpai", errs);
    }
    const nk = K_(g, "nuki");
    lBool(get_(nk, "enabled", null), "game_rules.nuki.enabled", errs);
    if (truthy(nk.enabled)) {
      const tiles = nz(nk.tiles);
      if (!Array.isArray(tiles) || !tiles.length) errs.push("nuki.tiles は空でない配列");
      else for (const t of tiles) {
        if (kinds !== null && !(isStr(t) && kinds.has(t))) errs.push(`nuki.tiles: 牌表に無い ${pyRepr(t)}`);
        if (nk.as_yakuhai === "seat" && !["E", "S", "W", "N"].includes(t)) errs.push("nuki.as_yakuhai=seat のとき tiles は風牌");
      }
      lInt(nz(nk.value), "game_rules.nuki.value", errs, 0);
      lEnum(nz(nk.as_yakuhai), "as_yakuhai", "game_rules.nuki.as_yakuhai", errs);
      for (const k of ["chan_nuki", "win_with_nuki_in_hand", "pao", "forbid_keep"]) lBool(nz(nk[k]), `game_rules.nuki.${k}`, errs);
    }
    lBool(K_(fl, "open_tanyao"), "flow.open_tanyao", errs);
    lEnum(K_(fl, "atozuke"), "atozuke", "flow.atozuke", errs);
    lEnum(K_(fl, "kuikae"), "kuikae", "flow.kuikae", errs);
    lBool(K_(fl, "chi"), "flow.chi", errs);
    lBool(K_(fl, "ippatsu"), "flow.ippatsu", errs);
    const r = K_(fl, "riichi");
    lInt(K_(r, "min_points"), "flow.riichi.min_points", errs, 0);
    lEnum(K_(r, "below_min"), "below_min", "flow.riichi.below_min", errs);
    for (const k of ["without_draw", "on_houtei", "furiten_riichi", "stick_if_ronned"]) lBool(K_(r, k), `flow.riichi.${k}`, errs);
    lEnum(K_(r, "ankan_after"), "ankan_after", "flow.riichi.ankan_after", errs);
    lEnum(K_(r, "stick_at_end"), "stick_at_end", "flow.riichi.stick_at_end", errs);
    const orr = K_(fl, "open_riichi");
    lBool(get_(orr, "enabled", null), "flow.open_riichi.enabled", errs);
    if (truthy(orr.enabled)) {
      lInt(nz(orr.han_total), "flow.open_riichi.han_total", errs, 1);
      lEnum(nz(orr.deal_in), "deal_in", "flow.open_riichi.deal_in", errs);
      for (const k of ["exempt_prior_riichi", "chaser_pays"]) lBool(nz(orr[k]), `flow.open_riichi.${k}`, errs);
      lInt(nz(orr.with_double_riichi_han), "flow.open_riichi.with_double_riichi_han", errs, 1);
      if (get_(y.overrides, "open_riichi", null) === false) warns.push("open_riichi.enabled だが yaku.overrides.open_riichi が false");
    }
    const rc = K_(fl, "renchan");
    for (const k of ["dealer_win", "dealer_tenpai", "all_noten", "draw"]) lBool(K_(rc, k), `flow.renchan.${k}`, errs);
    for (const [bk, bv] of items_(K_(rc, "by_bakaze"))) {
      if (!ENUM.winds.includes(bk)) errs.push(`flow.renchan.by_bakaze.${bk}: 風ではない`);
      if (!isObj(bv) || Object.keys(bv).some(k => !["dealer_win", "dealer_tenpai", "all_noten", "draw", "dealer_noten"].includes(k))) errs.push(`flow.renchan.by_bakaze.${bk}: 項目が不正`);
    }
    lBool(K_(fl, "renchan_on_abort"), "flow.renchan_on_abort", errs);
    for (const [k, v] of items_(K_(fl, "ryukyoku"))) lBool(v, `flow.ryukyoku.${k}`, errs);
    lBool(K_(fl, "double_ron"), "flow.double_ron", errs);
    lEnum(K_(fl, "triple_ron"), "triple_ron", "flow.triple_ron", errs);
    lEnum(K_(fl, "kyotaku_to"), "kyotaku_to", "flow.kyotaku_to", errs);
    lBool(K_(fl, "wareme"), "flow.wareme", errs);
    if (truthy(fl.wareme) && isObj(wr) && isObj(wr.break) && wr.break.by === "none") errs.push("wareme=true のとき break.by は none 以外");
    for (const k of ["kokushi_ankan_chankan", "ryuuiisou_requires_hatsu", "chuuren_any_suit"]) lBool(K_(fl, k), `flow.${k}`, errs);
    lInt(K_(fl, "max_kans"), "flow.max_kans", errs, 0);
    lBool(K_(fl, "pon"), "flow.pon", errs);
    const kk = K_(fl, "kan_kinds");
    if (!Array.isArray(kk) || kk.some(x => !["ankan", "minkan", "kakan"].includes(x)) || new Set(kk).size !== kk.length) errs.push("flow.kan_kinds は ankan／minkan／kakan の配列（重複なし）");
    else if (kk.includes("kakan") && !truthy(fl.pon)) errs.push("flow.kan_kinds に kakan があるなら flow.pon=true（加槓はポンから）");
    if (K_(fl, "max_kans_per_player") !== null) lInt(fl.max_kans_per_player, "flow.max_kans_per_player", errs, 0);
    if (M === 4 && fl.chi === false) warns.push("players=4 で chi=false");
    const tb = K_(sc, "table");
    if (!(tb === "standard" || tb === "additive" || (isStr(tb) && tb.startsWith("custom:") && Array.from(tb).length > 7))) errs.push("scoring.table は standard か additive か custom:<name>");
    if (tb === "additive") {
      const ad = K_(sc, "additive");
      for (const k of ["per_han", "base", "dealer", "honba", "yakuman"]) lInt(get_(ad, k, null), `scoring.additive.${k}`, errs, 0);
      for (const k of ["multiplier", "round_to"]) lInt(get_(ad, k, null), `scoring.additive.${k}`, errs, 1);
      lBool(get_(ad, "honba_dealer_only", null), "scoring.additive.honba_dealer_only", errs);
      const ka = get_(ad, "karasu", null);
      if (!isObj(ka)) errs.push("scoring.additive.karasu はオブジェクト");
      else for (const k of ["menzen", "open"]) lInt(nz(ka[k]), `scoring.additive.karasu.${k}`, errs, 0);
      if (K_(sc, "payment") !== "standard") errs.push("scoring.table＝additive のとき payment は standard");
    } else if (has(sc, "additive")) errs.push("scoring.additive は table＝additive のときだけ");
    if (has(fl, "next_dealer") && !["rotate", "winner"].includes(fl.next_dealer)) errs.push("flow.next_dealer は rotate か winner");
    if (has(fl, "tenpai_declaration") && !["auto", "choice"].includes(fl.tenpai_declaration)) errs.push("flow.tenpai_declaration は auto か choice");
    if (has(sc, "tsumo_table")) {
      const tt = sc.tsumo_table;
      if (M !== 3) errs.push("scoring.tsumo_table は三人打ちのときだけ");
      if (!isObj(tt) || !Object.keys(tt).length) errs.push("scoring.tsumo_table は {\"ロンの点\": [親の払い, 子の払い]} の表");
      else for (const [k, v] of Object.entries(tt)) {
        if (!(/^[0-9]+$/.test(k) && Array.isArray(v) && v.length === 2 && v.every(x => isInt(x) && x >= 0))) errs.push(`scoring.tsumo_table[${pyRepr(k)}]: [親の払い, 子の払い]（0 以上の整数 2 つ）`);
      }
    }
    if (has(y, "wheel") && !["2to8", "any_suit"].includes(y.wheel)) errs.push("yaku.wheel は 2to8 か any_suit");
    for (const k of ["honba_points", "kyotaku_points", "noten_penalty"]) lInt(K_(sc, k), `scoring.${k}`, errs, 0);
    lBool(K_(sc, "mangan_round_up"), "scoring.mangan_round_up", errs);
    if (![100, 1000].includes(numOf(K_(sc, "round_to")))) errs.push("scoring.round_to は 100 か 1000");
    const fu = K_(sc, "fu");
    lBool(K_(fu, "enabled"), "scoring.fu.enabled", errs);
    if (![2, 4].includes(K_(fu, "double_wind_pair"))) errs.push("fu.double_wind_pair は 2 か 4");
    if (![0, 2].includes(numOf(K_(fu, "rinshan_tsumo_fu")))) errs.push("fu.rinshan_tsumo_fu は 0 か 2");
    lEnum(K_(fu, "chiitoi"), "fu.chiitoi", "scoring.fu.chiitoi", errs);
    lInt(K_(fu, "open_pinfu_fu"), "scoring.fu.open_pinfu_fu", errs, 20);
    lBool(K_(fu, "menzen_tsumo_pinfu"), "scoring.fu.menzen_tsumo_pinfu", errs);
    lInt(K_(fu, "yakuhai_tanki_fu"), "scoring.fu.yakuhai_tanki_fu", errs, 0);
    const lm = K_(sc, "limits");
    lInt(K_(lm, "sanbaiman_from"), "scoring.limits.sanbaiman_from", errs, 1);
    if (K_(lm, "kazoe_from") !== null) {
      if (lInt(lm.kazoe_from, "scoring.limits.kazoe_from", errs, 1) && pyInt(lm.sanbaiman_from) && lm.kazoe_from <= numOf(lm.sanbaiman_from)) errs.push("limits.kazoe_from は sanbaiman_from より大きい");
    }
    lInt(K_(lm, "yakuman_base"), "scoring.limits.yakuman_base", errs, 1);
    lInt(K_(lm, "max_multiple"), "scoring.limits.max_multiple", errs, 1);
    lBool(K_(lm, "stack_with_normal"), "scoring.limits.stack_with_normal", errs);
    const sh = K_(sc, "shibari");
    lInt(K_(sh, "from_honba"), "scoring.shibari.from_honba", errs, 1, null, true);
    lInt(K_(sh, "han"), "scoring.shibari.han", errs, 1);
    lBool(K_(sh, "exclude_dora"), "scoring.shibari.exclude_dora", errs);
    lEnum(K_(sc, "tsumo_loss"), "tsumo_loss", "scoring.tsumo_loss", errs);
    lEnum(K_(sc, "payment"), "payment", "scoring.payment", errs);
    if (sc.payment !== "standard" && M !== 2) errs.push("scoring.payment が standard 以外なら players=2");
    const pn = K_(g, "penalties");
    const ch = K_(pn, "chombo");
    lEnum(get_(ch, "kind", null), "chombo.kind", "penalties.chombo.kind", errs);
    lInt(nz(ch.value), "penalties.chombo.value", errs, 0);
    for (const k of ["replay", "honba_increase"]) lBool(nz(ch[k]), `penalties.chombo.${k}`, errs);
    const fc = K_(pn, "false_call");
    lEnum(get_(fc, "kind", null), "false_call.kind", "penalties.false_call.kind", errs);
    if (fc.kind === "kyotaku") lInt(nz(fc.value), "penalties.false_call.value", errs, 0);
    lEnum(K_(pn, "noten_riichi"), "noten_riichi", "penalties.noten_riichi", errs);
    const tb_ = K_(e, "tobi");
    lBool(get_(tb_, "enabled", null), "end.tobi.enabled", errs);
    if (truthy(tb_.enabled)) {
      lInt(nz(tb_.at), "end.tobi.at", errs);
      lBool(nz(tb_.exact_zero_is_tobi), "end.tobi.exact_zero_is_tobi", errs);
      lBool(nz(tb_.on_noten_penalty), "end.tobi.on_noten_penalty", errs);
      lInt(nz(tb_.penalty_points), "end.tobi.penalty_points", errs, 0);
      lEnum(nz(tb_.penalty_to), "penalty_to", "end.tobi.penalty_to", errs);
      if (nz(tb_.penalty_to) !== "none" && !truthy(tb_.penalty_points)) errs.push("end.tobi.penalty_to ≠ none なら penalty_points > 0");
    }
    lEnum(K_(e, "negative_points"), "negative_points", "end.negative_points", errs);
    lInt(K_(e, "cold_points"), "end.cold_points", errs, 1, null, true);
    lInt(K_(e, "time_limit_sec"), "end.time_limit_sec", errs, 1, null, true);
    lInt(K_(e, "max_honba"), "end.max_honba", errs, 1, null, true);
    const ex = K_(e, "extension");
    lBool(get_(ex, "enabled", null), "end.extension.enabled", errs);
    if (truthy(ex.enabled)) {
      lInt(nz(ex.until_points), "end.extension.until_points", errs);
      lInt(nz(ex.max_rounds), "end.extension.max_rounds", errs, 1);
      lBool(nz(ex.once), "end.extension.once", errs);
      lBool(nz(ex.renchan_first), "end.extension.renchan_first", errs);
    }
    const ay = K_(e, "agari_yame");
    lBool(get_(ay, "enabled", null), "end.agari_yame.enabled", errs);
    if (truthy(ay.enabled)) {
      lEnum(nz(ay.when), "agari_yame.when", "end.agari_yame.when", errs);
      lBool(nz(ay.forced), "end.agari_yame.forced", errs);
      lBool(nz(ay.others_may_continue), "end.agari_yame.others_may_continue", errs);
    }
    const ty = K_(e, "tenpai_yame");
    lBool(get_(ty, "enabled", null), "end.tenpai_yame.enabled", errs);
    if (truthy(ty.enabled)) {
      lBool(nz(ty.forced), "end.tenpai_yame.forced", errs);
      lBool(nz(ty.require_tenpai), "end.tenpai_yame.require_tenpai", errs);
    }
    lInt(K_(s, "start_points"), "settlement.start_points", errs);
    lInt(K_(s, "return_points"), "settlement.return_points", errs);
    const un = K_(s, "unit");
    if (!isObj(un) || !isStr(un.name)) errs.push("settlement.unit は {name, points_per_unit, decimals}");
    else {
      lInt(nz(un.points_per_unit), "settlement.unit.points_per_unit", errs, 1);
      lInt(nz(un.decimals), "settlement.unit.decimals", errs, 0);
    }
    const uma = K_(s, "uma");
    const pySum = arr => arr.reduce((a, b) => a + numOf(b), 0);
    const umaArr = (arr, path) => {
      if (!Array.isArray(arr) || (pyInt(M) && arr.length !== numOf(M)) || arr.some(x => !isNum(x))) { errs.push(`${path}: 長さ players の数値配列`); return; }
      if (Math.abs(pySum(arr)) > 1e-9) warns.push(`${path} の合計が 0 ではない（${pyRepr(pySum(arr))}）`);
    };
    if (Array.isArray(uma)) umaArr(uma, "settlement.uma");
    else if (isObj(uma)) {
      const bf = nz(uma.by_floating);
      if (!isObj(bf)) errs.push("settlement.uma.by_floating が無い");
      else {
        if (pyInt(M)) { const want = []; for (let i = 1; i < numOf(M); i++) want.push(String(i)); if (!setEq(Object.keys(bf), want)) errs.push(`settlement.uma.by_floating のキーは 1〜${numOf(M) - 1} 全部`); }
        for (const [k, arr] of Object.entries(bf)) umaArr(arr, `settlement.uma.by_floating.${k}`);
      }
      const th = has(uma, "threshold") ? uma.threshold : "return";
      if (!(inList(ENUM["uma.threshold"], th) || isInt(th))) errs.push("settlement.uma.threshold は return／start／整数");
      if (has(uma, "includes_threshold")) lBool(uma.includes_threshold, "settlement.uma.includes_threshold", errs);
      for (const k of Object.keys(uma)) if (!["by_floating", "threshold", "includes_threshold"].includes(k)) errs.push(`settlement.uma.${k}: 未知の項目`);
    } else errs.push("settlement.uma は配列か {by_floating,…}");
    const rd = K_(s, "rounding");
    if (!["none", "half_up_600", "half_up_500"].includes(get_(rd, "score_to_1000", null))) errs.push("settlement.rounding.score_to_1000 は none／half_up_600／half_up_500");
    lBool(nz(rd.remainder_to_top), "settlement.rounding.remainder_to_top", errs);
    lEnum(K_(s, "oka"), "oka", "settlement.oka", errs);
    lEnum(K_(s, "tie"), "tie", "settlement.tie", errs);
    lBool(K_(s, "dealer_takes_all"), "settlement.dealer_takes_all", errs);
    let chips = K_(s, "chips");
    if (!Array.isArray(chips)) { errs.push("settlement.chips は配列"); chips = []; }
    const ykt = () => K_(s, "yakitori");
    chips.forEach((c, i) => {
      const p = `settlement.chips[${i}]`;
      if (!isObj(c)) { errs.push(`${p}: オブジェクト`); return; }
      const on = nz(c.on);
      if (!inList(VOC.chips_on, on)) errs.push(`${p}.on: 語彙外 ${pyRepr(on)}`);
      if (on === "yakitori" && !truthy(get_(ykt(), "enabled", null))) errs.push(`${p}: on=yakitori は yakitori.enabled のときだけ`);
      if (on === "win_kind" && !inList(VOC.win_kinds, nz(c.kind))) errs.push(`${p}.kind: win_kinds の語彙 ${pyRepr(VOC.win_kinds)}`);
      lEnum(nz(c.per), "chips.per", `${p}.per`, errs);
      lInt(nz(c.count), `${p}.count`, errs, 1);
      if (!inList(VOC.chips_payer, nz(c.payer))) errs.push(`${p}.payer: 語彙外`);
      if (has(c, "when")) lEnum(c.when, "chips.when", `${p}.when`, errs);
      if (has(c, "win_tile")) {
        lBool(c.win_tile, `${p}.win_tile`, errs);
        if (on !== "win_with_mark") errs.push(`${p}.win_tile は on=win_with_mark のときだけ`);
      }
      if (has(c, "kan_kind")) {
        if (on !== "kan") errs.push(`${p}.kan_kind は on=kan のときだけ`);
        else if (!Array.isArray(c.kan_kind) || c.kan_kind.some(k => !inList(VOC.kan_kinds, k))) errs.push(`${p}.kan_kind: 語彙外`);
      }
      if (marksInTs !== null && has(c, "mark") && !marksInTs.has(c.mark)) errs.push(`${p}.mark: 牌表に無い印`);
      if (kinds !== null && has(c, "tile_kind") && !kinds.has(c.tile_kind)) errs.push(`${p}.tile_kind: 牌表に無い`);
      if (Kn !== null && has(c, "tile_id") && !(pyInt(c.tile_id) && numOf(c.tile_id) >= 0 && numOf(c.tile_id) < Kn)) errs.push(`${p}.tile_id: 範囲外`);
      for (const k of Object.keys(c)) if (!["on", "kind", "mark", "tile_kind", "tile_id", "when", "per", "count", "payer", "kan_kind", "win_tile"].includes(k)) errs.push(`${p}.${k}: 未知の項目`);
    });
    const yk = ykt();
    lBool(get_(yk, "enabled", null), "settlement.yakitori.enabled", errs);
    if (truthy(yk.enabled)) {
      const pen = nz(yk.penalty);
      if (!isObj(pen) || !inList(ENUM["yakitori.penalty.kind"], nz(pen.kind))) errs.push("settlement.yakitori.penalty は {kind: chips|points, …}");
      else if (pen.kind === "chips") lInt(nz(pen.count), "settlement.yakitori.penalty.count", errs, 1);
      else lInt(nz(pen.value), "settlement.yakitori.penalty.value", errs, 1);
      for (const rv of iter_(has(yk, "revive") ? yk.revive : [])) {
        if (isObj(rv)) { if (!setEq(Object.keys(rv), ["time_limit_sec"]) || !lInt(rv.time_limit_sec, "yakitori.revive.time_limit_sec", errs, 1)) errs.push("settlement.yakitori.revive の時間指定は {time_limit_sec}"); }
        else if (!inList(ENUM["yakitori.revive"], rv)) errs.push(`settlement.yakitori.revive: 語彙外 ${pyRepr(rv)}`);
      }
    }
    let eps = K_(s, "external_points");
    if (!Array.isArray(eps)) { errs.push("settlement.external_points は配列"); eps = []; }
    eps.forEach((ep, i) => {
      const p = `settlement.external_points[${i}]`;
      if (!isObj(ep) || !isStr(ep.system)) { errs.push(`${p}: system が必要`); return; }
      lEnum(nz(ep.kind), "ext.kind", `${p}.kind`, errs);
      if (ep.kind === "rank_only" || ep.kind === "rank_plus_raw") {
        const rp = nz(ep.rank_points);
        if (Array.isArray(rp)) { if (pyInt(M) && rp.length !== numOf(M)) errs.push(`${p}.rank_points の長さ ≠ players`); }
        else if (isObj(rp) && isObj(rp.by_player_rank)) {
          for (const [k, arr] of Object.entries(rp.by_player_rank)) if (!Array.isArray(arr) || (pyInt(M) && arr.length !== numOf(M))) errs.push(`${p}.rank_points.by_player_rank.${k} の長さ ≠ players`);
        } else errs.push(`${p}.rank_points は配列か {by_player_rank}`);
      }
      if (ep.kind === "rank_plus_raw") {
        lInt(nz(ep.raw_base), `${p}.raw_base`, errs);
        lInt(nz(ep.raw_divisor), `${p}.raw_divisor`, errs, 1);
      }
      for (const k of Object.keys(ep)) if (!["system", "kind", "raw_base", "raw_divisor", "rank_points", "rounding"].includes(k)) errs.push(`${p}.${k}: 未知の項目`);
    });
    const po = K_(s, "payout");
    if (po !== null) {
      if (!isObj(po)) errs.push("settlement.payout は null かオブジェクト");
      else {
        const un2 = nz(po.unit);
        if (!isObj(un2) || !isStr(un2.code) || !fullmatch("[A-Z]{2,8}", un2.code)) errs.push("payout.unit.code は大文字英字 2〜8 文字（ISO 4217 含む）");
        if (!(isNum(po.per_pt)) || po.per_pt <= 0) errs.push("payout.per_pt > 0");
        if (chips.length && !has(po, "chip_value")) errs.push("chips があるとき payout.chip_value が必要");
        if (has(po, "chip_value") && (!(isNum(po.chip_value) || isBool(po.chip_value)) || numOf(po.chip_value) < 0)) errs.push("payout.chip_value は 0 以上");
        if (has(po, "rounding") && !["none", "round_100"].includes(po.rounding)) errs.push("payout.rounding は none か round_100");
        const fees = nz(po.fees);
        if (fees !== null) {
          if (!isObj(fees)) errs.push("payout.fees はオブジェクト");
          else {
            const br_ = nz(fees.by_rank);
            if (!Array.isArray(br_) || (pyInt(M) && br_.length !== numOf(M)) || br_.some(x => !(isNum(x) || isBool(x)) || numOf(x) < 0)) errs.push("payout.fees.by_rank は長さ players の非負数値");
            lEnum(has(fees, "collect") ? fees.collect : "each", "fees.collect", "payout.fees.collect", errs);
            if (has(fees, "unit") && !(isObj(fees.unit) && isStr(fees.unit.code))) errs.push("payout.fees.unit は {code}");
            for (const k of Object.keys(fees)) if (!["by_rank", "collect", "unit"].includes(k)) errs.push(`payout.fees.${k}: 未知の項目`);
          }
        }
        for (const k of Object.keys(po)) if (!["unit", "per_pt", "chip_value", "rounding", "fees"].includes(k)) errs.push(`payout.${k}: 未知の項目`);
      }
    }
    const unk = nget("unknown");
    if (unk !== null) {
      if (!Array.isArray(unk) || unk.some(x => !isStr(x))) errs.push("unknown はパス文字列の配列");
      else {
        for (const pth of unk) if (!pathExists(norm, pth)) errs.push(`unknown: 存在しないパス ${pyRepr(pth)}`);
        if (unk.length) warns.push("欠落（出典に無い項目、既定値で補完）: " + unk.join(", "));
      }
    }
    if (errs.length) throw new NM.ValidationError(errs.join("; "));
    return [norm, warns];
  }
  // 部品 e：正規形（normal_form）・id・時間を除いた id・unknown の道筋の確かめ・1.x の形への写し・JSON の読み込み・文字列の確かめ
  /* 正規形（id・name・meta・manners を除く）。形が合わなければ必ず Bad。 */
  const normalForm = safe(function (rs) {
    if (!isObj(rs)) throw new Bad("入れ物ではない");
    if (rs.version === "1.0") throw new Bad("/version: 1.x のファイル（2.0 に変換してから読む）");
    numbersOk(rs);
    for (const k of Object.keys(rs)) if (!TOP.includes(k)) throw new Bad(`/${k}: 知らない項目`);
    for (const k of ["format", "version", "name", "tileset", "players", "hand_size", "length", "winds", "wall_rules"]) if (!has(rs, k)) throw new Bad(`/${k}: 必須`);
    const ts = rs.tileset;
    if (!isObj(ts) || !setEq(Object.keys(ts), ["name", "id"]) || !isStr(ts.name) || ts.name === "" || !isStr(ts.id) || !fullmatch("sha256:[0-9a-f]{64}", ts.id)) throw new Bad("/tileset: {name, id} だけ（id は sha256:…）");
    if (!isInt(rs.players) || rs.players < 1) throw new Bad("/players: 1 以上の整数");
    if (!isInt(rs.hand_size) || rs.hand_size < 1) throw new Bad("/hand_size: 1 以上の整数");
    const w = rs.winds;
    if (!Array.isArray(w) || w.some(x => !isStr(x) || !["E", "S", "W", "N"].includes(x)) || new Set(w).size !== w.length || w.length !== rs.players) throw new Bad("/winds: 長さ players の、重複の無い E／S／W／N の並び");
    if (!isStr(rs.length) || !["one", "east", "east_south", "full", "custom", "endless"].includes(rs.length)) throw new Bad("/length: 知らない値");
    if ((rs.length === "custom") !== has(rs, "rounds_total")) throw new Bad("/rounds_total: length が custom の時だけ必ず書く");
    if (has(rs, "rounds_total")) { if (!isInt(rs.rounds_total) || rs.rounds_total < 1) throw new Bad("/rounds_total: 1 以上の整数"); }
    for (const k of ["game_rules", "end", "settlement"]) if (has(rs, k) && !isObj(rs[k])) throw new Bad(`/${k}: 入れ物`);
    const g0 = truthy(rs.game_rules) ? rs.game_rules : {}, s0 = truthy(rs.settlement) ? rs.settlement : {};
    for (const k of Object.keys(CTX)) delete CTX[k];
    const fl = isObj(g0.flow) ? g0.flow : {};
    const rc = isObj(fl.renchan) ? fl.renchan : {};
    CTX.renchan = {};
    for (const [k, v] of Object.entries(DEF.game_rules.flow.renchan)) if (isBool(v)) CTX.renchan[k] = v;
    for (const [k, v] of Object.entries(rc)) if (isBool(v)) CTX.renchan[k] = v;
    const yk = isObj(g0.yaku) ? g0.yaku : {};
    CTX.yaku_base = has(yk, "base") ? yk.base : "riichi-standard";
    CTX.return_points = has(s0, "return_points") ? s0.return_points : 30000; CTX.start_points = has(s0, "start_points") ? s0.start_points : 25000;
    const out = {};
    for (const [k, v] of Object.entries(rs)) if (!["id", "name", "meta", "manners", "game_rules", "end", "settlement", "timing", "unknown", "extensions"].includes(k)) out[k] = deepCopy(v);
    if (isObj(out.tileset)) out.tileset = { id: nz(out.tileset.id) };       // id の計算には tileset.id だけを使う
    let wr = rs.wall_rules;
    if (isObj(wr) && wr.rinshan_reserved === false) wr = restOf(wr, "rinshan_reserved");
    out.wall_rules = norm(WALL, wr, "/wall_rules");
    const [dgr, den, dse] = legacyDefaults(rs);
    const gr = Object.assign({}, truthy(rs.game_rules) ? rs.game_rules : {}), ngr = {};
    for (const [k, node] of Object.entries(NEW_GR)) {
      if (has(gr, k)) {
        const gk = gr[k]; delete gr[k];
        const v = norm(node, gk, `/game_rules/${k}`);
        if (k === "claims" && isObj(v) && isObj(v.simultaneous) && !Object.keys(v.simultaneous).length) throw new Bad("/game_rules/claims/simultaneous: 空の入れ物は書いてはならない");
        if (truthy(v)) ngr[k] = v;
      }
    }
    const dns = {};
    for (const [sec, nd] of Object.entries(EXTRA)) {
      if (has(gr, sec)) {
        if (!isObj(gr[sec])) throw new Bad(`/game_rules/${sec}: 入れ物`);
        const part = Object.assign({}, gr[sec]), mine = {};
        for (const k of Object.keys(part)) if (has(nd.f, k)) { mine[k] = part[k]; delete part[k]; }
        const dn = norm(nd, mine, `/game_rules/${sec}`);
        gr[sec] = part;
        if (truthy(dn)) dns[sec] = dn;
      }
    }
    let old = strip(gr, dgr, "game_rules");
    if (old === ABSENT) old = {};
    for (const [sec, dn] of Object.entries(dns)) { if (!has(old, sec)) old[sec] = {}; Object.assign(old[sec], dn); }
    Object.assign(ngr, old);
    if (Object.keys(ngr).length) out.game_rules = ngr;
    const en = strip(Object.assign({}, truthy(rs.end) ? rs.end : {}), den, "end");
    if (en !== ABSENT) out.end = en;
    const se = Object.assign({}, truthy(rs.settlement) ? rs.settlement : {}), snIn = {};
    for (const k of Object.keys(se)) if (has(SETTLEMENT_NEW.f, k)) { snIn[k] = se[k]; delete se[k]; }
    const sn = norm(SETTLEMENT_NEW, snIn, "/settlement");
    let so = strip(se, dse, "settlement"); if (so === ABSENT) so = {};
    Object.assign(so, sn);
    const pu = isObj(so.payout) ? gv(so.payout, "unit") : null;
    for (const [un_, pp_] of [[so.unit, "/settlement/unit/name"], [pu, "/settlement/payout/unit/name"]]) {
      if (isObj(un_) && has(un_, "name") && (!isStr(un_.name) || un_.name === "")) throw new Bad(`${pp_}: 空でない文字列`);
    }
    if (isObj(so.unit)) {                  // 単位の表示名は id に入れない
      so.unit = restOf(so.unit, "name");
      if (!Object.keys(so.unit).length) delete so.unit;
    }
    if (isObj(so.payout) && isObj(so.payout.unit)) so.payout = Object.assign({}, so.payout, { unit: restOf(so.payout.unit, "name") });
    if (Object.keys(so).length) out.settlement = so;
    if (has(rs, "timing")) {
      const t = norm(TIMING, rs.timing, "/timing");
      if (!truthy(t)) throw new Bad("/timing: 空は書いてはならない");
      out.timing = t;
    }
    if (has(rs, "unknown")) {
      let u = rs.unknown;
      if (!Array.isArray(u) || !u.length || u.some(x => !isStr(x) || !fullmatch(PTR_RE, x))) throw new Bad("/unknown: JSON Pointer（RFC 6901）の、空でない集合");
      u = sortedStr(u);
      if (new Set(u).size !== u.length) throw new Bad("/unknown: 同じ道筋を 2 回書いてはならない");
      for (const a of u) for (const b of u) if (a !== b && b.startsWith(a + "/")) throw new Bad(`/unknown: ${a} と、その配下 ${b} を同時に書いてはならない`);
      out.unknown = u;
    }
    if (has(rs, "extensions")) {
      const x = rs.extensions;
      if (!isObj(x) || !Object.keys(x).length) throw new Bad("/extensions: 空は書いてはならない");
      for (const [k, v] of Object.entries(x)) {
        if (!fullmatch("[a-z0-9-]+(\\.[a-z0-9-]+)+", k) || !isObj(v) || !isBool(v.required)) throw new Bad(`/extensions/${k}: 逆ドメイン名のキーと、required（真偽）が要る`);
      }
      out.extensions = deepCopy(x);
    }
    return out;
  });
  const computeId = safe(rs => NM.sha256Id(normalForm(rs)));
  const TIME_PARTS = ["clocks", "game", "expiry"];
  /* 時間を除いた id：timing の clocks・game・expiry と、その配下を指す unknown を除く。deadlines は残す。 */
  const idWithoutTime = safe(function (rs) {
    const n = normalForm(rs);
    const t = restOf(has(n, "timing") ? n.timing : {}, ...TIME_PARTS);
    if (Object.keys(t).length) n.timing = t; else delete n.timing;
    const u = (has(n, "unknown") ? n.unknown : []).filter(p => !TIME_PARTS.some(k => p === `/timing/${k}` || p.startsWith(`/timing/${k}/`)));
    if (u.length) n.unknown = u; else delete n.unknown;
    return NM.sha256Id(n);
  });

  /* unknown の道筋 1 つを確かめる（§1.3）。 */
  function unknownCheck(p, n, rs, errs) {
    if (p === "/settlement/unit/name" || p === "/settlement/payout/unit/name") { errs.push(`/unknown: id に入らない表示名は指せない ${p}`); return; }
    const parts = p.slice(1).split("/");
    const roots = [[["game_rules", "furiten"], FURITEN], [["game_rules", "claims"], CLAIMS], [["game_rules", "penalties"], PENALTIES], [["timing"], TIMING]];
    let node = null, rest, kind, at;
    for (const [r, nd] of roots) if (eq(parts.slice(0, r.length), r)) { node = nd; rest = parts.slice(r.length); kind = r[0] === "timing" ? "X" : "D"; at = r.slice(); }
    if (node === null && parts[0] === "game_rules" && parts.length > 2 && has(EXTRA, parts[1]) && has(EXTRA[parts[1]].f, parts[2])) { node = EXTRA[parts[1]]; rest = parts.slice(2); kind = "D"; at = parts.slice(0, 2); }
    if (node === null && parts[0] === "settlement" && parts.length > 1 && has(SETTLEMENT_NEW.f, parts[1])) { node = SETTLEMENT_NEW; rest = parts.slice(1); kind = "D"; at = parts.slice(0, 1); }
    if (node !== null) {
      let cur = n;
      for (const a of at) cur = isObj(cur) ? (has(cur, a) ? cur[a] : {}) : {};
      for (let i = 0; i < rest.length; i++) {
        const q = rest[i];
        while (node.t === "union") {
          const alts = node.alts.filter(a => a.t === "obj" || a.t === "map");
          if (!alts.length) { errs.push(`/unknown: 存在しない道筋 ${p}`); return; }
          node = alts[0];
          if (!isObj(cur)) { errs.push(`/unknown: 親を入れ物で書いていない ${p}`); return; }
        }
        if (node.t === "obj") {
          if (!has(node.f, q)) { errs.push(`/unknown: 存在しない道筋 ${p}`); return; }
          if (kind !== "D" && !isObj(cur)) { errs.push(`/unknown: 親を書いていない ${p}`); return; }
          [kind, node] = node.f[q];
          cur = isObj(cur) ? (has(cur, q) ? cur[q] : ABSENT) : ABSENT;
          if (kind === "X" && cur === ABSENT) { errs.push(`/unknown: 「書かない＝定めない」の項目は unknown に書けない（書かなければよい） ${p}`); return; }
        } else if (node.t === "arr" && node.mode === "seq") {
          if (!fullmatch("0|[1-9][0-9]*", q) || !Array.isArray(cur) || Number(q) >= cur.length) { errs.push(`/unknown: 存在しない添字 ${p}`); return; }
          node = node.node; cur = cur[Number(q)];
        } else if (node.t === "map") {
          if (kind === "X" || eq(at.concat(rest.slice(0, i)), ["timing", "deadlines"])) { errs.push(`/unknown: 期限（定めないの項目）の名前と中は指せない ${p}`); return; }
          if (!isObj(cur) || !has(cur, q)) { errs.push(`/unknown: 書いていない名前は指せない ${p}`); return; }
          node = node.node; cur = cur[q]; kind = "M";
        } else { errs.push(`/unknown: 集合の中・種類で形が変わる入れ物の中は指せない ${p}`); return; }
      }
      if (kind === "X") errs.push(`/unknown: 「書かない＝定めない」の項目は unknown に書けない ${p}`);
      else if (node.t === "obj" && Object.values(node.f).some(f => f[0] === "X")) errs.push(`/unknown: 「定めない」の項目を含む入れ物は指せない ${p}`);
      return;
    }
    // 引き継ぐ項目
    if (p === "/tileset") return;
    const dotted = parts.join(".");
    if (!["game_rules", "end", "settlement"].includes(parts[0]) || parts.length < 2) { errs.push(`/unknown: 指せない道筋 ${p}`); return; }
    for (const g of GONE) if (dotted === g || dotted.startsWith(g + ".")) { errs.push(`/unknown: 2.0 には無い項目 ${p}`); return; }
    const rsn = restOf(rs, "game_rules", "end", "settlement", "wall_rules");
    for (const k of ["game_rules", "end", "settlement", "wall_rules"]) if (has(n, k)) rsn[k] = deepCopy(n[k]);
    let cur;
    try { cur = NM.ruleset.normalize(toLegacy(rsn)); } catch (e) { return; }      // 引き継ぐ項目が 1.x の形にならない時は、道筋を確かめない
    let path = "";
    for (const q of parts) {
      if (SETS.has(path) || path === "settlement.chips" || path === "game_rules.mark_overrides") { errs.push(`/unknown: 集合・並びの中は指せない ${p}`); return; }
      if (isObj(cur) && has(cur, q)) cur = cur[q];
      else if (has(DEF.optional_keys, path ? `${path}.${q}` : q)) cur = null;
      else if (Array.isArray(cur) && path === "settlement.external_points" && fullmatch("0|[1-9][0-9]*", q) && Number(q) < cur.length) cur = cur[Number(q)];
      else { errs.push(`/unknown: 存在しない道筋、または指せない所 ${p}`); return; }
      path = !path ? q : `${path}.${q}`;
    }
  }

  /* 引き継ぐ項目だけの 1.x の形にして、1.x の検証器に渡す。 */
  function toLegacy(rs) {
    const o = {};
    for (const [k, v] of Object.entries(rs)) if (["format", "name", "tileset", "players", "hand_size", "length", "rounds_total", "winds", "wall_rules", "game_rules", "end", "settlement"].includes(k)) o[k] = deepCopy(v);
    o.version = "1.0";
    const gr = truthy(o.game_rules) ? o.game_rules : {};
    for (const k of Object.keys(NEW_GR)) if (isObj(gr)) delete gr[k];
    for (const [sec, nd] of Object.entries(EXTRA)) {
      if (isObj(gv(gr, sec))) {
        for (const k of Object.keys(nd.f)) delete gr[sec][k];
        if (!Object.keys(gr[sec]).length) delete gr[sec];
      }
    }
    if (isObj(o.wall_rules)) delete o.wall_rules.kan_shrink;
    const fl_ = gv(gr, "flow");
    if (isObj(fl_) && Array.isArray(fl_.kan_kinds) && !fl_.kan_kinds.length) fl_.max_kans = 0;     // カンの無いルール：嶺上牌の枚数の検査を、カン 0 回として受ける
    for (const m of isObj(gv(gr, "marks")) ? Object.values(gr.marks) : []) {
      if (isObj(m) && Array.isArray(m.effects) && m.effects.includes("visible")) {
        m.effects = m.effects.filter(e => e !== "visible"); if (!m.effects.length) m.effects = ["none"];
        delete m.visible_where;
      }
    }
    if (isObj(o.settlement)) for (const k of Object.keys(SETTLEMENT_NEW.f)) delete o.settlement[k];
    const ch_ = isObj(o.settlement) ? o.settlement.chips : null;
    for (const c_ of Array.isArray(ch_) ? ch_ : []) if (isObj(c_) && c_.win_tile === false) delete c_.win_tile;
    const g = isObj(rs.timing) ? rs.timing.game : null;
    if (isObj(g) && isInt(g.limit_ms)) { if (!has(o, "end")) o.end = {}; o.end.time_limit_sec = Math.max(1, Math.floor(g.limit_ms / 1000)); }
    try { o.id = NM.ruleset.computeId(NM.ruleset.normalize(o)); } catch (e) { /* 1.x の形にならない時は id を付けない */ }
    return o;
  }

  /* JSON を読む。同じ入れ物の同じキー、NaN・Infinity、深すぎる入れ子、大きすぎる数はエラー（Python の loads と同じ決まり）。 */
  function loads(text) {
    if (!isStr(text)) throw new Bad("文字列ではない");
    if (Array.from(text).length > 4000000) throw new Bad("大きすぎる（400 万字まで）");
    let depth = 0, mx = 0, instr = false, esc = false;
    for (const ch of text) {
      if (instr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') instr = false; }
      else if (ch === '"') instr = true;
      else if (ch === "[" || ch === "{") { depth += 1; mx = Math.max(mx, depth); }
      else if (ch === "]" || ch === "}") depth -= 1;
    }
    if (mx > 40) throw new Bad("入れ子が深すぎる（40 段まで）");
    let i = 0;
    const n = text.length;
    const fail = msg => { throw new Bad(`JSON として読めない: ${msg}（${i} 文字目）`); };
    const ws = () => { while (i < n && (text[i] === " " || text[i] === "\t" || text[i] === "\n" || text[i] === "\r")) i++; };
    function value() {
      ws();
      if (i >= n) fail("値が無い");
      const c = text[i];
      if (c === "{") {
        i++; const d = {}; ws();
        if (text[i] === "}") { i++; return d; }
        for (;;) {
          ws(); if (text[i] !== '"') fail("キーは文字列");
          const k = str(); ws();
          if (text[i] !== ":") fail("「:」が無い");
          i++;
          const v = value();
          if (has(d, k)) throw new Bad(`同じキーを 2 回書いてはならない: ${k}`);
          Object.defineProperty(d, k, { value: v, enumerable: true, writable: true, configurable: true });
          ws();
          if (text[i] === ",") { i++; continue; }
          if (text[i] === "}") { i++; return d; }
          fail("「,」か「}」が無い");
        }
      }
      if (c === "[") {
        i++; const a = []; ws();
        if (text[i] === "]") { i++; return a; }
        for (;;) {
          a.push(value()); ws();
          if (text[i] === ",") { i++; continue; }
          if (text[i] === "]") { i++; return a; }
          fail("「,」か「]」が無い");
        }
      }
      if (c === '"') return str();
      if (text.startsWith("true", i)) { i += 4; return true; }
      if (text.startsWith("false", i)) { i += 5; return false; }
      if (text.startsWith("null", i)) { i += 4; return null; }
      for (const k of ["NaN", "Infinity", "-Infinity"]) if (text.startsWith(k, i)) throw new Bad(`数ではない値: ${k}`);
      const re = /-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/y; re.lastIndex = i;
      const m = re.exec(text);
      if (!m) fail("読めない値");
      i += m[0].length;
      if (m[2] === undefined && m[3] === undefined) {
        if (m[0].length > 17) throw new Bad(`整数の範囲の外: ${m[0].slice(0, 20)}…`);
        if (!Number.isSafeInteger(Number(m[0]))) throw new Bad(`整数の範囲の外: ${m[0].slice(0, 20)}`);      // JavaScript は 2^53 を超える整数を正しく持てないので、読む時点ではじく（Python は検査ではじく）
        return Number(m[0]);
      }
      const v = Number(m[0]);
      if (!Number.isFinite(v)) throw new Bad(`数の範囲の外: ${m[0].slice(0, 20)}`);
      return v;
    }
    function str() {
      const st = i; i++;
      for (;;) {
        if (i >= n) fail("文字列が閉じていない");
        const c = text[i];
        if (c === '"') { i++; break; }
        if (c === "\\") { i += 2; continue; }
        if (c.charCodeAt(0) < 0x20) fail("文字列の中の制御文字");
        i++;
      }
      try { return JSON.parse(text.slice(st, i)); } catch (e) { i = st; return fail("読めない文字列"); }
    }
    const v = value(); ws();
    if (i < n) fail("余分な文字");
    return v;
  }

  /* 文字列（キーも値も）：NFC でないもの、制御文字（U+0000〜U+001F、U+007F）、孤立サロゲートはエラー。拡張の中は見ない。 */
  function stringsOk(v, path, errs) {
    const bad = t => {
      for (let j = 0; j < t.length; j++) { const c = t.charCodeAt(j); if (c < 0x20 || c === 0x7f) return "制御文字"; }
      for (let j = 0; j < t.length; j++) {
        const c = t.charCodeAt(j);
        if (c >= 0xd800 && c <= 0xdbff) { const d = t.charCodeAt(j + 1); if (d >= 0xdc00 && d <= 0xdfff) { j++; continue; } return "孤立サロゲート"; }
        if (c >= 0xdc00 && c <= 0xdfff) return "孤立サロゲート";
      }
      if (t.normalize("NFC") !== t) return "NFC でない";
      return null;
    };
    if (isStr(v)) {
      const b = bad(v);
      if (b) errs.push(b !== "NFC でない" ? `${path || "/"}: 文字列に${b}文字がある` : `${path || "/"}: 文字列が NFC でない`);
    } else if (isObj(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (bad(k)) errs.push(`${path}/${pyRepr(k)}: キーの文字列が不正（${bad(k)}）`);
        if (path === "" && k === "extensions") continue;
        stringsOk(x, `${path}/${k}`, errs);
      }
    } else if (Array.isArray(v)) v.forEach((x, i) => stringsOk(x, `${path}/${i}`, errs));
  }
  // 部品 f：検査（_validate）。節をまたぐ制約、unknown、マナー、meta、id
  const dig = (o, ...ks) => { let c = o; for (const k of ks) { if (!isObj(c) || !has(c, k)) return undefined; c = c[k]; } return c; };     // a.get(k1, {}).get(k2, {})…（無ければ undefined）
  const digO = (o, ...ks) => { const v = dig(o, ...ks); return isObj(v) ? v : {}; };
  const digA = (o, ...ks) => { const v = dig(o, ...ks); return Array.isArray(v) ? v : []; };

  /* (正規形, id, 警告) を返す。エラーは必ず Bad。 */
  function validate(rs, checkId = true) {
    try { return validate_(rs, checkId); } catch (e) {
      if (e instanceof Bad) throw e;
      if (e instanceof RangeError) throw new Bad("入れ子が深すぎる");
      throw new Bad(`形が合わない（${e && e.name}: ${e && e.message}）`);
    }
  }
  function validate_(rs, checkId) {
    if (!isObj(rs)) throw new Bad("入れ物ではない");
    numbersOk(rs);
    const n = normalForm(rs);
    const errs = [], warns = [];
    stringsOk(rs, "", errs);
    if (rs.format !== "nmahjong-ruleset") errs.push("/format: nmahjong-ruleset ではない");
    if (rs.version !== "2") errs.push("/version: \"2\" ではない" + (rs.version === "1.0" ? "（1.x のファイル）" : ""));
    if (!isStr(rs.name) || !fullmatch("[a-z0-9]+(-[a-z0-9]+)*", rs.name)) errs.push("/name: [a-z0-9]+ をハイフンでつないだ名前");
    const leg = toLegacy(rs);
    try { legacyValidate(leg, true); } catch (e) { if (e instanceof NM.ValidationError) errs.push("引き継ぐ項目: " + e.message); else throw e; }
    let legn;
    try { legn = NM.ruleset.normalize(leg); } catch (e) { if (e instanceof NM.ValidationError) legn = null; else throw e; }
    const unknown = new Set(has(n, "unknown") ? n.unknown : []);
    const gr = digO(n, "game_rules");
    for (const [k, node] of Object.entries(NEW_GR)) check(node, digO(gr, k), `/game_rules/${k}`, errs, unknown);
    for (const [sec, nd] of Object.entries(EXTRA)) {
      const part = {};
      for (const [k, v] of Object.entries(digO(gr, sec))) if (has(nd.f, k)) part[k] = v;
      check(nd, part, `/game_rules/${sec}`, errs, unknown);
    }
    const se = digO(n, "settlement");
    const sePart = {};
    for (const [k, v] of Object.entries(se)) if (has(SETTLEMENT_NEW.f, k)) sePart[k] = v;
    check(SETTLEMENT_NEW, sePart, "/settlement", errs, unknown);
    const tm = digO(n, "timing");
    if (Object.keys(tm).length) check(TIMING, tm, "/timing", errs, unknown);
    const flow = legn ? legn.game_rules.flow : {};
    const nukiOn = Boolean(legn && truthy(legn.game_rules.nuki.enabled));
    // 印
    for (const [name, m] of Object.entries(truthy(gr.marks) ? gr.marks : {})) {
      const vis = (truthy(m.effects) ? m.effects : []).includes("visible"), vw = gv(m, "visible_where");
      const hasVw = vw !== undefined && vw !== null;
      if (vis !== hasVw) errs.push(`/game_rules/marks/${name}: visible_where は、effects に visible がある時だけ必ず書く`);
      if (hasVw && (!truthy(vw) || vw.some(x => !["hand", "draw", "wall", "dead_wall"].includes(x)))) errs.push(`/game_rules/marks/${name}/visible_where: hand・draw・wall・dead_wall の集合（1 つ以上）`);
      if (hasVw && vw.includes("hand") && vw.includes("draw")) errs.push(`/game_rules/marks/${name}/visible_where: draw は hand と一緒に書いてはならない（hand に含まれる）`);
    }
    (truthy(gr.mark_overrides) ? gr.mark_overrides : []).forEach((m, i) => {
      if ((truthy(m.effects) ? m.effects : []).includes("visible") || has(m, "visible_where")) errs.push(`/game_rules/mark_overrides/${i}: visible は印（marks）にだけ書ける`);
    });
    // ---- 節をまたぐ制約（正規形に既定値を当てた値で見る）
    const pen = fill(PENALTIES, digO(gr, "penalties")), fur = fill(FURITEN, digO(gr, "furiten")), clm = fill(CLAIMS, digO(gr, "claims"));
    const acts = has(pen, "acts") ? pen.acts : {}, dls = has(tm, "deadlines") ? tm.deadlines : {}, exp = has(tm, "expiry") ? tm.expiry : {}, clocks = gv(tm, "clocks");
    const chombos = pen.results.chombo, warnings = pen.results.warnings;
    const writtenCh = dig(gr, "penalties", "results", "chombo");
    const usedCh = new Set(), usedLv = new Set();
    const places = [];
    for (const [a, st] of Object.entries(acts)) for (const [s, rows] of Object.entries(st)) rows.forEach((row, i) => places.push([`/game_rules/penalties/acts/${a}/${s}/${i}`, row.results]));
    for (const [k, e] of Object.entries(exp)) if (inObj(e, "results")) places.push([`/timing/expiry/${k}`, e.results]);
    for (const [lv, w] of Object.entries(warnings)) if (has(w, "then")) places.push([`/game_rules/penalties/results/warnings/${lv}`, [w.then]]);
    const ACTP = "/game_rules/penalties/acts/";
    for (const [where, results] of places) {
      for (const r of resultsWalk(results)) {
        if (r.kind === "chombo" && has(r, "name")) {          // 名前の無いチョンボは、必須の抜け（check が「必須」と挙げる）
          usedCh.add(r.name);
          if (!has(chombos, r.name)) errs.push(`${where}: results.chombo に ${r.name} が無い`);
        }
        if (r.kind === "warning" && has(r, "level")) usedLv.add(r.level);
        if (!where.startsWith(ACTP) && ((r.kind === "ron_restricted" && r.tiles === "involved_tile") || (r.kind === "pay_others" && r.per === "tile")))
          errs.push(`${where}: 牌が関わらない所（警告の then・時間切れ）に、ron_restricted（involved_tile）・pay_others（per: tile）は使えない`);
        if (r.kind === "chombo" && r.name === "intentional" && !where.startsWith(ACTP)) errs.push(`${where}: チョンボの定義 intentional は、when.intentional が true の罰の行でだけ使える`);
      }
    }
    for (const lv of Object.keys(warnings)) if (!usedLv.has(lv)) errs.push(`/game_rules/penalties/results/warnings/${lv}: どの結果からも使われていない段階は書いてはならない`);
    if (isObj(writtenCh) && !Object.keys(writtenCh).length) errs.push("/game_rules/penalties/results/chombo: 空は書いてはならない（定義を使わないなら、書かない）");
    const HD = "/game_rules/penalties/acts/houki_declaration", WP = "/game_rules/penalties/results/warnings/";
    const lvOut = new Set();
    for (const [pl, results] of places) if (!pl.startsWith(HD) && !pl.startsWith(WP)) for (const r of resultsWalk(results)) if (r.kind === "warning") lvOut.add(nz(r.level));
    let houkiUsed = false;
    for (const [pl, results] of places) if (!pl.startsWith(HD) && !(pl.startsWith(WP) && !lvOut.has(pl.slice(WP.length)))) for (const r of resultsWalk(results)) if (r.kind === "agari_houki") houkiUsed = true;
    if (has(digO(gr, "penalties", "results"), "agari_houki") && !houkiUsed) errs.push("/game_rules/penalties/results/agari_houki: 和了放棄の結果がどこにも無い時は書いてはならない");
    const weight = d => {
      const pay = digO(d, "pay");
      if (pay.kind === "points") {
        const nd = truthy(pay.non_dealer_offender) ? pay.non_dealer_offender : {};
        return ["points", [nz((truthy(pay.dealer_offender) ? pay.dealer_offender : {}).to_each), nz(nd.to_dealer), nz(nd.to_non_dealer)]];
      }
      return [nz(pay.kind), [nz(pay.value)]];
    };
    if (has(chombos, "standard")) {
      const [k0, v0] = weight(chombos.standard);
      for (const [nm, sign] of [["minor", -1], ["major", 1]]) {
        if (has(chombos, nm)) {
          const [k1, v1] = weight(chombos[nm]);
          if (k1 !== k0 && k0 !== null && k1 !== null) errs.push(`/game_rules/penalties/results/chombo/${nm}: ${nm} の払い方の種類（pay.kind）は standard と同じにする`);
          let bad = false;
          for (let i = 0; i < Math.min(v0.length, v1.length); i++) if (isInt(v0[i]) && isInt(v1[i]) && (v1[i] - v0[i]) * sign < 0) bad = true;
          if (k1 === k0 && bad) errs.push(`/game_rules/penalties/results/chombo/${nm}: ${nm} は standard より${sign < 0 ? "軽い" : "重い"}定義に使う`);
        }
      }
    }
    if (writtenCh !== undefined && writtenCh !== null) {
      for (const nm of Object.keys(writtenCh)) if (!usedCh.has(nm)) errs.push(`/game_rules/penalties/results/chombo/${nm}: どの結果からも使われていない定義は書いてはならない`);
      const defs = Object.values(writtenCh).map(cj);
      if (new Set(defs).size !== defs.length) errs.push("/game_rules/penalties/results/chombo: 中身が同じ定義を 2 つの名前で書いてはならない");
    }
    if (Array.from(usedCh).some(x => x !== "standard") && !usedCh.has("standard")) errs.push("/game_rules/penalties/results/chombo: standard 以外の名前は、standard を使っているルールでだけ使える");
    const hasCorrect = row => resultsWalk(row.results).some(r => r.kind === "correct");
    for (const [a, st] of Object.entries(acts)) for (const [s, rows] of Object.entries(st)) rows.forEach((row, i) => {
      const wd = dig(row, "when", "within_deadline");
      const dn_ = { misworded_declaration: "correct_declaration", tahai: "correct_tahai", shouhai: "correct_shouhai" }[a];
      if (dn_ && !truthy(wd) && isObj(dls[dn_]) && has(dls, dn_) && hasCorrect(row))
        errs.push(`/game_rules/penalties/acts/${a}/${s}/${i}: timing.deadlines.${dn_} があるルールでは、結果 correct は when.within_deadline の行にだけ書ける`);
      if (truthy(wd) && (!has(dls, wd) || dls[wd] === "not_allowed")) errs.push(`/game_rules/penalties/acts/${a}/${s}/${i}: timing.deadlines.${wd} が無い（または not_allowed）`);
      if (a === "no_declaration" && clm.audible === "required" && hasCorrect(row))
        errs.push(`/game_rules/penalties/acts/${a}/${s}/${i}: claims.audible が required（発声の無い行為は無効）の時、結果に correct は書けない`);
      if (a === "misworded_declaration" && dls.correct_declaration === "not_allowed" && hasCorrect(row))
        errs.push(`/game_rules/penalties/acts/${a}/${s}/${i}: correct_declaration が not_allowed なのに、結果に correct がある`);
    });
    const kk = (d) => (has(flow, "kan_kinds") ? flow.kan_kinds : d);
    const can = { chi: has(flow, "chi") ? flow.chi : true, pon: has(flow, "pon") ? flow.pon : true, kan: kk(["minkan"]).includes("minkan") };
    const anyKan = truthy(kk(["ankan"])), anyCall = truthy(can.chi) || truthy(can.pon) || can.kan;
    const possible = { chi: can.chi, pon: can.pon, kan: anyKan, ron: true, tsumo: true, riichi: true };
    for (const [a, st] of Object.entries(acts)) {
      let dom, key;
      if (has(DECL_DOMAIN, a)) {
        dom = DECL_DOMAIN[a].filter(x => truthy(possible[x]) && (a !== "late_declaration" || ((x !== "kan" || can.kan) && has(dls, x)))); key = "declaration";
        if (a === "houki_declaration") {
          const hk_ = has(digO(n, "game_rules", "penalties", "results"), "agari_houki") ? n.game_rules.penalties.results.agari_houki : {};
          dom = DECL_DOMAIN[a].filter(x => truthy(possible[x]) || (x === "kan" && nukiOn));          // 抜きの発声は kan に含める
          dom = dom.filter(x => !((["chi", "pon", "kan"].includes(x) && hk_.calls === true) || (x === "riichi" && hk_.riichi === true)));
        }
      } else if (a === "other_conduct") { dom = Object.keys(MANNER_ITEMS).filter(k => MANNER_ITEMS[k] === OC_); key = "conduct"; }
      else if (has(CONDUCT_DOMAIN, a)) { dom = CONDUCT_DOMAIN[a]; key = "conduct"; }
      else { dom = null; key = "declaration"; }
      for (const [s_, rows] of Object.entries(st)) {
        const m_ = rowsCons(rows, dom, key, a === "other_conduct");
        if (m_) errs.push(`/game_rules/penalties/acts/${a}/${s_}: ${m_}`);
      }
    }
    const need = [
      ["furiten_riichi", fur.riichi !== "allowed", "furiten.riichi が allowed でない"],
      ["empty_call", anyCall || anyKan, "鳴きかカンがある"], ["call_order", anyCall || anyKan, "鳴きかカンがある"], ["wrong_call", anyCall || anyKan, "鳴きかカンがある"],
      ["illegal_kan_after_riichi", anyKan, "カンがある"], ["missed_kan", anyKan, "カンがある"], ["pass_after_riichi", fur.riichi_pass.allowed === false, "furiten.riichi_pass.allowed が false"],
      ["false_nine_terminals", truthy(dig(flow, "ryukyoku", "nine_terminals")), "flow.ryukyoku.nine_terminals が true"],
      ["missed_nuki", nukiOn, "nuki.enabled が true"],
      ["houki_declaration", houkiUsed, "和了放棄の結果がどこかにある"],
      ["late_declaration", ["ron", "pon", "kan", "chi"].some(k => has(dls, k)), "timing.deadlines に ron・pon・kan・chi のどれかがある"],
      ["kuikae", (has(flow, "kuikae") ? flow.kuikae : "forbidden") !== "allowed", "flow.kuikae が allowed でない"],
      ["open_riichi_deal_in", truthy(dig(flow, "open_riichi", "enabled")), "flow.open_riichi.enabled が true"]];
    for (const [a, ok, what] of need) if (has(acts, a) && !ok) errs.push(`/game_rules/penalties/acts/${a}: この行為が起こりえない設定（前提：${what}）`);
    if (fur.riichi === "open_only" && !truthy(dig(flow, "open_riichi", "enabled"))) errs.push("/game_rules/furiten/riichi: open_only は、flow.open_riichi.enabled が true の時だけ");
    const fw = digO(gr, "furiten");
    if (!nukiOn && (has(digO(fw, "river_counts"), "nuki") || has(digO(fw, "pass_counts"), "nuki"))) errs.push("/game_rules/furiten: 抜きの無いルールで、river_counts.nuki・pass_counts.nuki を書いてはならない");
    if (!kk(["kakan"]).includes("kakan") && (has(digO(fw, "river_counts"), "kakan") || has(digO(fw, "pass_counts"), "chankan"))) errs.push("/game_rules/furiten: 加槓の無いルールで、river_counts.kakan・pass_counts.chankan を書いてはならない");
    if (has(digO(fw, "river_counts"), "called") && !anyCall) errs.push("/game_rules/furiten/river_counts/called: 鳴きの無いルールで書いてはならない");
    const sim = dig(gr, "claims", "simultaneous");
    if (isObj(sim) && !Object.keys(sim).length) errs.push("/game_rules/claims/simultaneous: 空の入れ物は書いてはならない（window_ms が不明なら、simultaneous そのものに印を付けて、書かない）");
    if (has(digO(gr, "claims"), "precedence") && !anyCall) errs.push("/game_rules/claims/precedence: 鳴きの無いルールで書いてはならない（宣言はロンだけ）");
    if (rs.length === "one" && Object.values(chombos).some(d => ["dealer_on_own", "dealer_on_other"].some(k => gv(d, k) === "passes_except_last_round"))) errs.push("/game_rules/penalties/results/chombo: 1 局だけの対局で passes_except_last_round を書いてはならない（stays と同じ）");
    const par = digA(acts, "pass_after_riichi", "found");
    if (par.length === 1 && !has(par[0], "when") && (has(par[0], "results") ? par[0].results : []).some(r => (r.kind === "agari_houki" && r.scope === "this_hand") || (r.kind === "chombo" && !has(r, "enforce")))) {
      if (has(digO(fw, "riichi_pass"), "effect") || has(digO(fw, "tsumo"), "riichi_pass")) errs.push("/game_rules/furiten: 立直後の見送りが必ず和了放棄かその場のチョンボになるルールで、riichi_pass.effect・tsumo.riichi_pass を書いてはならない（効かない）");
    }
    // 2.0 で足した項目（牌山・抜き・本場）
    const wr_ = digO(n, "wall_rules"), reserved = wr_.rinshan_reserved === true;
    const neg = ["kan_dora", "kan_ura", "rinshan"].filter(k => Array.isArray(wr_[k]) && wr_[k].some(x => isInt(x) && x < 0));
    if (has(wr_, "kan_shrink") && !reserved) errs.push("/wall_rules/kan_shrink: rinshan_reserved が true の時だけ書ける（取り分けない時は、補充 1 枚ごとに山が 1 枚減る）");
    if (reserved && neg.length && !has(wr_, "kan_shrink"))
      errs.push(`/wall_rules/kan_shrink: rinshan_reserved が true で、${neg.join("・")} に負の位置がある時は必須（カンで山が減らないと、その位置の牌が山に残る）`);
    const ks = gv(wr_, "kan_shrink");
    if (reserved && neg.includes("rinshan")) errs.push("/wall_rules/rinshan: rinshan_reserved が true の時、負の位置は書けない（取り分ける牌は、王牌の中の位置で書く）");
    if (isInt(ks)) {
      if (!anyKan) errs.push("/wall_rules/kan_shrink: カンの無いルールで書いてはならない（効かない）");
      if (ks === 1 && !nukiOn) errs.push("/wall_rules/kan_shrink: 抜きの無いルールで 1 は書いてはならない（取り分けない書き方＝rinshan_reserved なし、と同じ動き）");
      for (const k of ["kan_dora", "kan_ura"]) {
        (truthy(wr_[k]) ? wr_[k] : []).forEach((x, i_) => {
          if (isInt(x) && x < 0 && -x > ks * (i_ + 1)) errs.push(`/wall_rules/${k}/${i_}: ${i_ + 1} 回目のカンまでに山から外れる枚数（kan_shrink × ${i_ + 1}）より深い位置は書けない`);
        });
      }
    }
    for (const k_ of ["breaks_first_turn", "rinshan_yaku", "dora_in_hand"]) if (has(digO(gr, "nuki"), k_) && !nukiOn) errs.push(`/game_rules/nuki/${k_}: 抜きのあるルール（nuki.enabled が true）でだけ書ける`);
    if (has(digO(gr, "scoring"), "fixed_fu")) {
      if (legn && legn.game_rules.scoring.fu.enabled !== false) errs.push("/game_rules/scoring/fixed_fu: 符計算をしないルール（fu.enabled が false）でだけ書ける");
      if (![20, 30, 40].includes(gr.scoring.fixed_fu)) errs.push("/game_rules/scoring/fixed_fu: 20・30・40 のどれか");
      if (legn && legn.game_rules.scoring.table !== "standard") errs.push("/game_rules/scoring/fixed_fu: 符を使う点数表（table が standard）でだけ書ける");
    }
    const cw_ = digA(gr, "yaku", "common_winds");
    if (cw_.length && legn && truthy(legn.game_rules.nuki.enabled) && legn.game_rules.nuki.as_yakuhai === "common" && inter(cw_, truthy(legn.game_rules.nuki.tiles) ? legn.game_rules.nuki.tiles : []).length)
      errs.push("/game_rules/yaku/common_winds: nuki.as_yakuhai が common の時、抜く牌（nuki.tiles）と同じ牌は書いてはならない（もう常に役牌）");
    if (has(digO(gr, "nuki"), "on_last_draw") && !(nukiOn && reserved)) errs.push("/game_rules/nuki/on_last_draw: 抜きがあり、補充の牌を取り分けるルール（rinshan_reserved が true）でだけ書ける");
    const hb = dig(gr, "scoring", "honba");
    if (hb !== undefined && hb !== null) {
      if (has(digO(gr, "scoring"), "honba_points")) errs.push("/game_rules/scoring/honba_points: honba を書いた時は書いてはならない（効かない）");
      if (legn && (nz(legn.game_rules.scoring.payment) !== "standard" || legn.game_rules.scoring.table === "additive")) errs.push("/game_rules/scoring/honba: payment が standard で、加点方式（table: additive）でない時だけ書ける");
      if (isInt(hb.ron) && isInt(hb.tsumo_each) && isInt(rs.players) && hb.ron === hb.tsumo_each * (rs.players - 1))
        errs.push("/game_rules/scoring/honba: ロンの額が「ツモ 1 人分 ×（人数 − 1）」の時は、honba_points（＝ツモ 1 人分 × 3）で書く");
    }
    // 引き継ぐ項目の「効かない値」
    if (legn) {
      const G = legn.game_rules, ng = gr;
      for (const k of Object.keys(digO(ng, "dora", "values"))) if (G.dora[k] === false) errs.push(`/game_rules/dora/values/${k}: 使わないドラの翻数を書いてはならない`);
      if (G.scoring.fu.enabled === false && Object.keys(digO(ng, "scoring", "fu")).some(k => k !== "enabled")) errs.push("/game_rules/scoring/fu: 符を使わないルールで、符の細目を書いてはならない");
      if (G.scoring.shibari.from_honba === null && truthy(dig(ng, "scoring", "shibari"))) errs.push("/game_rules/scoring/shibari: 縛りの無いルール（from_honba が null）で、縛りの細目を書いてはならない");
      if (rs.players !== 3 && has(digO(ng, "scoring"), "tsumo_loss")) errs.push("/game_rules/scoring/tsumo_loss: 3 人のルールでだけ書ける");
      if (has(digO(ng, "flow"), "max_kans") && (ng.flow.max_kans === 0 || !anyKan)) errs.push("/game_rules/flow/max_kans: カンの無いルールは kan_kinds を空にして書く（max_kans は書かない）");
    }
    if (has(digO(gr, "furiten"), "same_turn") && fur.same_turn === "until_own_draw_discard" && !anyCall) errs.push("/game_rules/furiten/same_turn: 鳴きの無いルールで until_own_draw_discard を書いてはならない（until_own_discard と同じ）");
    if (has(se, "chips_cap") && !(legn && truthy(legn.settlement.chips))) errs.push("/settlement/chips_cap: 祝儀（settlement.chips）の無いルールで書いてはならない");
    for (const [k, ok] of Object.entries(can)) if (!truthy(ok) && has(dls, k)) errs.push(`/timing/deadlines/${k}: その宣言ができないルールで、期限を書いてはならない`);
    if (!(truthy(can.chi) && (truthy(can.pon) || can.kan)) && has(digO(gr, "claims"), "precedence") && clm.precedence === "first_declared_calls") errs.push("/game_rules/claims/precedence: チーと、ポンか大明槓の両方が無いルールで first_declared_calls を書いてはならない（by_kind と同じ）");
    if (rs.players === 2 && has(gr, "claims") && Object.keys(gr.claims).some(k => k !== "audible")) errs.push("/game_rules/claims: 2 人のルールで precedence・simultaneous を書いてはならない（宣言が重ならない）");
    for (const [nm, d] of Object.entries(dls)) {
      for (const x of deadlineCons(nm, d)) errs.push(`/timing/deadlines/${nm}: ${x}`);
      if (isObj(d) && !anyCall && (has(d, "events") ? d.events : []).some(e => e === "call_started" || e === "call_shown")) errs.push(`/timing/deadlines/${nm}: 鳴きの無いルールで、鳴きの出来事を書いてはならない`);
    }
    if (has(digO(gr, "dora"), "rule") && legn) {
      for (const k of Object.keys(gr.dora.rule)) if (legn.game_rules.dora[k] === false) errs.push(`/game_rules/dora/rule/${k}: 使わないドラの決め方を書いてはならない`);
    }
    const fees = has(se, "fees") ? se.fees : [];
    if (fees.some(f => f.unit === "reward") && !truthy((truthy(rs.settlement) ? rs.settlement : {}).payout)) errs.push("/settlement/fees: unit が reward の行は、settlement.payout がある時だけ");
    for (const f of fees) if (has(f, "by_rank") && f.by_rank.length !== rs.players) errs.push("/settlement/fees: by_rank の長さは人数");
    // 時間
    if (clocks === "none") for (const k of ["move", "move_cap", "response", "declaration", "idle"]) if (has(exp, k)) errs.push(`/timing/expiry/${k}: clocks が none の時は書いてはならない`);
    if (!isObj(clocks)) for (const k of ["response", "declaration"]) if (has(exp, k)) errs.push(`/timing/expiry/${k}: 測る組のある clocks を書いた時だけ書ける`);
    if (has(exp, "move_cap")) {
      if (!has(exp, "move")) errs.push("/timing/expiry/move_cap: move を書いた時だけ書ける");
      else if (eq(exp.move_cap, exp.move)) errs.push("/timing/expiry/move_cap: move と同じ中身は書いてはならない（書かない＝move と同じ）");
      const capset = s_ => {
        const st_ = has(s_, "stages") ? s_.stages : [], sc_ = truthy(s_.scenes) ? s_.scenes : {}, hbk = x => has(x, "bank") || has(x, "periods");
        return st_.some(x => hbk(x) && has(x, "cap_ms")) || (has(digO(sc_, "hand_first_move"), "cap_ms") && st_.some(hbk)) || (has(digO(sc_, "game_first_move"), "cap_ms") && st_.length > 0 && hbk(st_[0]));
      };
      if (!(isObj(clocks) && (has(clocks, "sets") ? clocks.sets : []).some(capset)))
        errs.push("/timing/expiry/move_cap: bank か periods のある段に cap_ms がある時、その段のある組に hand_first_move の cap_ms がある時、最初の段に bank か periods がある組に game_first_move の cap_ms がある時だけ書ける");
    }
    if (isObj(clocks)) {
      const sets = has(clocks, "sets") ? clocks.sets : [];
      const hasAsked = sets.some(s => dig(s, "scenes", "response", "clock") === "asked_seats");
      const hasTenpai = sets.some(s => has(digO(s, "scenes"), "tenpai_declaration"));
      if (has(exp, "response") && !hasAsked) errs.push("/timing/expiry/response: 応答を席ごとに測る組（clock: asked_seats）が無い");
      if (has(exp, "declaration") && !hasTenpai) errs.push("/timing/expiry/declaration: 聴牌の宣言を測る組（scenes.tenpai_declaration）が無い");
      const pd = gv(clocks, "pause_on_declaration");
      const callOn = isObj(pd) && !(pd.call === undefined || pd.call === null || pd.call === "none");
      if (callOn && !anyCall && !anyKan && !nukiOn) errs.push("/timing/clocks/pause_on_declaration/call: 鳴きもカンも抜きも無いルールで書いてはならない");
      const ownKan = ["ankan", "kakan"].some(k => kk(["ankan", "kakan"]).includes(k)) || nukiOn;
      const prev = clocks.turn_start === "previous_discard";
      if (callOn && has(clocks, "turn_start") && !(prev || ownKan)) errs.push("/timing/clocks/pause_on_declaration/call: 発声の時に進んでいる手番の時計が無い（手番の起点が上家の打牌でなく、暗槓・加槓・抜きも無い）時は none（応答の時計は、発声で止まる）");
      sets.forEach((st_, i) => {
        const sc = digO(st_, "scenes");
        if (dig(sc, "after_kan", "restart_free") === true && !anyKan && !nukiOn) errs.push(`/timing/clocks/sets/${i}/scenes/after_kan: カンも抜きも無いルールで restart_free は false`);
        if (has(sc, "tenpai_declaration") && (has(flow, "tenpai_declaration") ? flow.tenpai_declaration : "auto") !== "choice") errs.push(`/timing/clocks/sets/${i}/scenes/tenpai_declaration: 聴牌を自分で宣言しないルール（flow.tenpai_declaration が auto）で書いてはならない`);
      });
    }
    // unknown
    for (const p of unknown) unknownCheck(p, n, rs, errs);
    // マナー（id に入らない。罰はここに書かない）
    if (has(rs, "manners")) {
      const mn = rs.manners;
      if (!isObj(mn) || !Object.keys(mn).length || Object.keys(mn).some(k => k !== "items" && k !== "text")) errs.push("/manners: items・text の入れ物（1 つ以上）");
      else {
        if (has(mn, "text")) {
          const t = mn.text;
          if (!Array.isArray(t) || !t.length || t.some(x => !isObj(x) || !setEq(Object.keys(x), ["lang", "text"]) || !Object.values(x).every(y => isStr(y) && y) || !fullmatch("[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*", x.lang)))
            errs.push("/manners/text: {lang, text} の並び（1 つ以上。lang は BCP 47）");
        }
        if (has(mn, "items")) {
          const it = mn.items;
          if (!Array.isArray(it) || !it.length || it.some(x => !isStr(x) || !has(MANNER_ITEMS, x)) || new Set(it).size !== it.length)
            errs.push("/manners/items: 所作の名前（語彙にあるもの）の、重複の無い並び（1 つ以上）");
        }
      }
    }
    if (has(rs, "meta")) {
      const meta = rs.meta, idre = "sha256:[0-9a-f]{64}";
      if (!isObj(meta) || !Object.keys(meta).length || Object.keys(meta).some(k => !["source", "note", "spec", "supersedes", "converted_from"].includes(k))) errs.push("/meta: source・note・spec・supersedes・converted_from の入れ物（空は書いてはならない）");
      else {
        if (has(meta, "note") && (!isStr(meta.note) || meta.note === "")) errs.push("/meta/note: 空でない文字列");
        const so = gv(meta, "source");
        if (has(meta, "source") && !((isStr(so) && so !== "") || (Array.isArray(so) && so.length && so.every(x => isStr(x) && x !== "")))) errs.push("/meta/source: 文字列か、文字列の並び（1 つ以上）");
        const sp = gv(meta, "spec");
        if (has(meta, "spec") && (!isObj(sp) || !Object.keys(sp).length || Object.keys(sp).some(k => k !== "written" && k !== "requires") || Object.values(sp).some(x => !isStr(x) || !fullmatch("2\\.[0-9]+", x)))) errs.push("/meta/spec: {written, requires}（値は 2.x の形の文字列）");
        if (has(meta, "converted_from") && !(isStr(meta.converted_from) && fullmatch(idre, meta.converted_from))) errs.push("/meta/converted_from: id の形の文字列");
        const su = gv(meta, "supersedes");
        if (has(meta, "supersedes") && (!Array.isArray(su) || !su.length || su.some(x => !isStr(x) || !fullmatch(idre, x)) || !eq(sortedStr(Array.from(new Set(su))), su))) errs.push("/meta/supersedes: id の、昇順で重複の無い並び（1 つ以上）");
      }
    }
    const id = NM.sha256Id(n);
    if (checkId && nz(rs.id) !== id) errs.push(`/id: 中身と合わない（計算した id は ${id}）`);
    if (errs.length) throw new Bad(errs.join("; "));
    return [n, id, warns];
  }
  /* id を付け直したファイルを返す（検査はしない。検査は validate）。 */
  function finalize(rs) {
    const o = Object.assign({}, rs);
    o.id = computeId(rs);
    return o;
  }
  // 部品 g：ルールを作る画面（tools/rulegen2.html）のための部品。項目の一覧（形の表から作る）と、値の出し入れ
  const SIMPLE = new Set(["enum", "bool", "int"]);
  /* 2.0 で足した節の項目を、画面の行にする。既定値のある単純な項目（選ぶ・真偽・整数）は 1 項目 1 行、
     部品・定めない・入り組んだ値（並び・種類で形が変わるもの）は、JSON で書く 1 行にする。 */
  function rowsOf(node, path, out) {
    for (const [k, [kind, child, def]] of Object.entries(node.f)) {
      const p = path + "." + k;
      if (kind === "D" && child.t === "obj") { rowsOf(child, p, out); continue; }
      if (kind === "D" && SIMPLE.has(child.t)) out.push({ path: p, kind: child.t, options: child.t === "enum" ? child.v.slice() : null, lo: child.t === "int" ? child.lo : null, def, cls: "D" });
      else out.push({ path: p, kind: "json", options: null, lo: null, def: kind === "D" ? def : undefined, cls: kind });
    }
    return out;
  }
  function formRows() {
    const out = [];
    rowsOf(FURITEN, "game_rules.furiten", out);
    rowsOf(CLAIMS, "game_rules.claims", out);
    for (const [sec, nd] of Object.entries(EXTRA)) rowsOf(nd, "game_rules." + sec, out);
    rowsOf(PENALTIES, "game_rules.penalties", out);
    rowsOf(SETTLEMENT_NEW, "settlement", out);
    rowsOf(TIMING, "timing", out);
    out.push({ path: "manners", kind: "json", options: null, lo: null, def: undefined, cls: "X" });
    out.push({ path: "extensions", kind: "json", options: null, lo: null, def: undefined, cls: "X" });
    return out;
  }
  const getAt = (obj, path) => { let c = obj; for (const k of path.split(".")) { if (!isObj(c) || !has(c, k)) return undefined; c = c[k]; } return c; };
  function setAt(obj, path, value) {
    const ks = path.split("."); let c = obj;
    if (ks.includes("__proto__")) throw new Bad("キー __proto__ は書けない");
    for (const k of ks.slice(0, -1)) { if (!isObj(c[k])) c[k] = {}; c = c[k]; }
    c[ks[ks.length - 1]] = value;
  }
  /* 項目を消す（書かない）。空になった親の入れ物も消す。 */
  function unsetAt(obj, path) {
    const ks = path.split("."), chain = [obj]; let c = obj;
    for (const k of ks.slice(0, -1)) { if (!isObj(c[k])) return; c = c[k]; chain.push(c); }
    delete c[ks[ks.length - 1]];
    for (let i = chain.length - 1; i > 0; i--) { if (Object.keys(chain[i]).length) break; delete chain[i - 1][ks[i - 1]]; }
  }
  /* 引き継ぐ項目（1.1.1 の節）を、既定値を埋めた形で返す（画面に全部の項目を並べるため）。2.0 に無い項目は除く。 */
  function legacyView(rs) {
    const n = NM.ruleset.normalize(toLegacy(rs));
    const out = {};
    for (const k of ["wall_rules", "game_rules", "end", "settlement"]) if (has(n, k)) out[k] = deepCopy(n[k]);
    for (const g of GONE) unsetAt(out, g);
    if (isObj(rs.wall_rules)) for (const k of ["kan_shrink"]) if (has(rs.wall_rules, k)) out.wall_rules[k] = deepCopy(rs.wall_rules[k]);
    const fl = dig(rs, "game_rules", "flow"), ofl = dig(out, "game_rules", "flow");
    if (isObj(ofl) && !(isObj(fl) && has(fl, "max_kans")) && Array.isArray(ofl.kan_kinds) && !ofl.kan_kinds.length) delete ofl.max_kans;      // カンの無いルール：toLegacy が足した max_kans: 0 は見せない
    const marks = dig(rs, "game_rules", "marks");
    if (isObj(marks)) out.game_rules.marks = deepCopy(marks);                     // 印は、ファイルのまま見せる（visible を落とさない）
    return out;
  }
  /* 正規形どうしの違い（画面の「雛形との差分」）。 */
  function flat(v, pre, out) {
    if (isObj(v) && Object.keys(v).length) for (const [k, x] of Object.entries(v)) flat(x, pre ? pre + "." + k : k, out);
    else out[pre] = v;
    return out;
  }
  function diffNormal(a, b) {
    const fa = flat(a, "", {}), fb = flat(b, "", {}), out = [];
    for (const k of sortedStr(Array.from(new Set(Object.keys(fa).concat(Object.keys(fb)))))) {
      if (!(has(fa, k) && has(fb, k) && eq(fa[k], fb[k]))) out.push([k, has(fa, k) ? fa[k] : undefined, has(fb, k) ? fb[k] : undefined]);
    }
    return out;
  }
  const filename = rs => `${rs.name}_${rs.id.slice(7)}.ruleset.json`;
  // 部品 h：ルールを作る画面に出す、形式 2 の項目の説明（仕様書 docs/spec/ruleset-2.0_JA.md の §1.6・§2〜§5 を短くしたもの）・見本・「今は書けない値」の調べ
  /* d＝項目の説明、o＝選ぶ値ごとの説明、ex＝見本（押すと入る。set＝[道筋, 値, 足すか] の並び。足す＝今ある入れ物に、キーを足す）。 */
  const DORA_RULE_O = { next: "表示牌の次の牌がドラ", same: "表示牌そのものがドラ", same_and_next: "表示牌そのものと、次の牌の両方がドラ", prev_and_next: "表示牌の前の牌と、次の牌の両方がドラ" };
  const ACTS_BASE = "game_rules.penalties.acts";
  const DESC2 = {
    "game_rules.furiten.river": { d: "自分の河によるフリテン。", o: { all_waits: "待ちのうち 1 種でも自分の河にあれば、どの待ちでもロンできない", discarded_only: "自分が捨てた牌種だけロンできない", none: "河によるフリテンなし" } },
    "game_rules.furiten.river_counts.kakan": { d: "自分が加槓で晒した牌を、自分の河に数えるか。" },
    "game_rules.furiten.river_counts.nuki": { d: "自分が抜いた牌を、自分の河に数えるか。" },
    "game_rules.furiten.river_counts.called": { d: "他家に鳴かれた自分の捨て牌を、自分の河に数えるか。" },
    "game_rules.furiten.same_turn": { d: "見送りによるフリテン（同巡フリテン）。", o: { until_own_discard: "和了れる牌を見送ったら、次に自分が打牌するまでロンできない（鳴いて打牌した時も解ける）", until_own_draw_discard: "次に自分がツモって打牌するまでロンできない（鳴いて打牌しても解けない）", none: "見送りによるフリテンなし" } },
    "game_rules.furiten.same_turn_scope": { d: "見送りによるフリテンの範囲。立直していない時の見送りと、riichi_pass.effect が same_turn の時の立直後の見送りに当てる。", o: { all_waits: "どの待ちでもロンできない", same_tile: "見送ったのと同じ牌種だけロンできない" } },
    "game_rules.furiten.pass_counts.yakuless": { d: "役が無くて和了れなかった牌を、「見送り」に数えるか。" },
    "game_rules.furiten.pass_counts.chankan": { d: "槍槓できた加槓の牌を、「見送り」に数えるか。" },
    "game_rules.furiten.pass_counts.nuki": { d: "他家の抜いた牌を、「見送り」に数えるか。" },
    "game_rules.furiten.riichi_pass.allowed": { d: "立直後に、和了れる牌を見送ってよいか。いけない（false）時の罰は、罰の表（penalties.acts）の pass_after_riichi に書く。" },
    "game_rules.furiten.riichi_pass.effect": { d: "立直後に見送った後の扱い。", o: { permanent: "その局の終わりまでロンできない", same_turn: "立直していない時の見送りと同じ扱い", none: "立直後の見送りでは、フリテンにならない" } },
    "game_rules.furiten.tsumo.river": { d: "河によるフリテンの時に、ツモ和了できるか。" },
    "game_rules.furiten.tsumo.same_turn": { d: "見送りによるフリテンの時に、ツモ和了できるか。" },
    "game_rules.furiten.tsumo.riichi_pass": { d: "立直後の見送りによるフリテンの時に、ツモ和了できるか。" },
    "game_rules.furiten.riichi": { d: "フリテンの状態で立直できるか（立直の牌を切った後の待ちが、立直の牌を含む自分の河に 1 種でもあるのが、フリテンの立直）。allowed 以外の時の結果は、罰の表の furiten_riichi に書く。", o: { allowed: "できる", forbidden: "できない", open_only: "オープン立直ならできる（flow.open_riichi.enabled が true のルールで）" } },
    "game_rules.claims.audible": { d: "鳴き・ロンに発声が要るか。", o: { not_required: "要らない", required: "発声の無い宣言は無効（罰は、罰の表の no_declaration）" } },
    "game_rules.claims.precedence": { d: "1 枚の牌に 2 人以上が宣言した時、どれを成立させるか。ロンどうしは flow.double_ron・triple_ron で決める。", o: { by_kind: "宣言の早さを見ず、種別で決める（ロン＞ポン・カン＞チー）", first_declared_calls: "ポン・カンとチーの間だけ、先に宣言した方。ロンは早さによらず優先", first_declared_all: "ロンも含めて、先に宣言した方" } },
    "game_rules.claims.simultaneous": { probe: ["never"], d: "「同時」とみなす基準。\"unclear\"＝どちらが先か明らかでなければ同時／\"unless_markedly_late\"＝遅い方が著しく遅い時だけ「後」／\"never\"＝同時とみなさない（必ず先の方）／{\"window_ms\": 数}＝最初の宣言からの差がこのミリ秒以下なら同時。precedence が by_kind の時は書けない。",
      ex: [{ label: "先に宣言した方。0.5 秒以内は同時", set: [["game_rules.claims.precedence", "first_declared_calls"], ["game_rules.claims.simultaneous", { window_ms: 500 }]] }] },
    "game_rules.dora.rule.indicator": { d: "表ドラの決め方。", o: DORA_RULE_O },
    "game_rules.dora.rule.ura": { d: "裏ドラの決め方（裏ドラを使うルールで）。", o: DORA_RULE_O },
    "game_rules.dora.rule.kan": { d: "カンドラの決め方（カンドラを使うルールで）。", o: DORA_RULE_O },
    "game_rules.dora.rule.kan_ura": { d: "カン裏の決め方（カン裏を使うルールで）。", o: DORA_RULE_O },
    "game_rules.dora.cycle": { d: "「次の牌」の循環。", o: { tileset: "牌表にある牌種だけで循環（萬子が 1 と 9 だけなら、1 萬の次は 9 萬）", full: "牌表に無い牌種も数える" } },
    "game_rules.dora.spread": { d: "ドラの広げ方。", o: { none: "広げない", same_number: "ドラと同じ数字の牌が、全部の色でドラ", honors_if_honor: "表示牌が字牌なら、字牌が全部ドラ" } },
    "game_rules.dora.no_next": { d: "ドラ表示牌の牌種に「次の牌」が無い時（牌表のエクストラの牌など）の扱い。", o: { none: "ドラなし（1.1.1 と同じ）", self: "その牌種そのものがドラ" } },
    "game_rules.flow.dealer_pass": { d: "親流し。{\"kind\": \"optional\"（親が選ぶ）か \"forced\"（必ず）, \"from_honba\": 1 以上の整数, \"honba\": \"clear\"（本場を 0 に戻す）か \"keep\"（続ける）}。3 つとも必須。連荘になる所で、終わった局の本場の数が from_honba 以上の時に、親を次の家へ移す。",
      ex: [{ label: "5 本場の局が連荘で終わったら、必ず親を移す（本場は 0 に）", set: [["game_rules.flow.dealer_pass", { kind: "forced", from_honba: 5, honba: "clear" }]] },
        { label: "8 本場から、親が選べる（本場は続ける）", set: [["game_rules.flow.dealer_pass", { kind: "optional", from_honba: 8, honba: "keep" }]] }] },
    "game_rules.nuki.on_last_draw": { d: "ツモれる牌が残り 0 枚の手番（最後のツモの手番）に、抜きができるか。抜きがあり、補充用の牌を取り分けるルール（rinshan_reserved が true）でだけ書ける。" },
    "game_rules.nuki.breaks_first_turn": { d: "抜きが、一発・ダブル立直・天和・地和・人和を消し、九種九牌・四風連打を成立しなくするか。true＝鳴きと同じに扱う（1.1.1 と同じ）。抜きのあるルールでだけ書ける。" },
    "game_rules.nuki.rinshan_yaku": { d: "抜きの補充の牌でのツモを、嶺上のツモとして扱うか（true なら嶺上開花が付く。1.1.1 と同じ）。抜きのあるルールでだけ書ける。" },
    "game_rules.nuki.dora_in_hand": { d: "抜かずに持っている抜く牌を、抜きドラに数えるか。抜きのあるルールでだけ書ける。", o: { none: "数えない。抜いた牌だけが抜きドラ（1.1.1 と同じ）", hand: "手の内の牌（暗槓を含む）も数える。ポン・明槓・加槓した牌は数えない", all: "ポン・明槓・加槓した牌も数える" } },
    "game_rules.scoring.honba": { d: "1 本場の内訳。{\"ron\": ロンで放銃者が払う額, \"tsumo_each\": ツモで 1 人が払う額}（2 つとも必須）。書かない時は honba_points から決める。これを書く時、honba_points は書かない（既定の 300 のまま）。払い方（scoring.payment）が standard で、足し算の点数でないルールでだけ書ける。",
      ex: [{ label: "1 本場 1000 点（ロン 1000、ツモ 1 人 1000）", set: [["game_rules.scoring.honba_points", undefined], ["game_rules.scoring.honba", { ron: 1000, tsumo_each: 1000 }]] }] },
    "game_rules.scoring.fixed_fu": { d: "符計算をしないルール（scoring.fu.enabled が false）で、点数の計算に使う固定の符。20・30・40 のどれか（20＝1.1.1 と同じ）。" },
    "game_rules.yaku.common_winds": { probe: [["E"], ["S"], ["W"], ["N"]], d: "風牌（\"E\" \"S\" \"W\" \"N\"）の集合。ここに挙げた風牌は、自風・場風でなくても、常に役牌として扱う。",
      ex: [{ label: "北は常に役牌", set: [["game_rules.yaku.common_winds", ["N"]]] }] },
    "game_rules.penalties.results.chombo": { d: "名前 → チョンボの定義。名前は standard（ふつう）・minor（軽い）・major（重い）・intentional（故意）。定義の 6 項目（pay・replay・honba_increase・dealer_on_own・dealer_on_other・riichi_sticks）は全部必須。pay は {\"kind\": \"points\"（点を払う）／\"rank_points\"（成績から減らす）／\"kyotaku\"（供託に出す）／\"removed\"（持ち点から除く）, …}。replay＝true なら同じ局をやり直す。",
      ex: [{ label: "満貫払い（親 4000 オール、子 4000・2000）で、やり直す", merge: true, set: [["game_rules.penalties.results.chombo", { standard: { pay: { kind: "points", dealer_offender: { to_each: 4000 }, non_dealer_offender: { to_dealer: 4000, to_non_dealer: 2000 } }, replay: true, honba_increase: false, dealer_on_own: "stays", dealer_on_other: "stays", riichi_sticks: "returned" } }]] }] },
    "game_rules.penalties.results.agari_houki.calls": { d: "和了放棄の人が、チー・ポン・カン（暗槓・加槓を含む）・抜きをできるか。" },
    "game_rules.penalties.results.agari_houki.riichi": { d: "和了放棄の人が、立直できるか。" },
    "game_rules.penalties.results.agari_houki.tenpai_at_draw": { d: "和了放棄の人が、流局の時に聴牌として扱われるか。" },
    "game_rules.penalties.results.warnings": { d: "警告の段階（caution・yellow・red）→ たまった時の決まり。{\"count\": 2 以上, \"scope\": \"hanchan\"／\"day\"／\"event\", \"then\": 結果 1 つ, \"repeat\": 真偽}（全部必須）。書いた段階は、どれかの結果（罰の表の行か timing.expiry の、warning の結果）から使われていなければならない。",
      ex: [{ label: "作法の違反にイエローカード。1 日に 2 枚たまったら、次の局は和了放棄", merge: true, set: [[ACTS_BASE, { other_conduct: { found: [{ when: { conduct: ["no_criticism"] }, results: [{ kind: "warning", level: "yellow" }] }] } }], ["game_rules.penalties.results.warnings", { yellow: { count: 2, scope: "day", then: { kind: "agari_houki", scope: "next_hand" }, repeat: true } }]] }] },
    "game_rules.penalties.acts": { d: "罰の表。行為 → 段階 → 行の並び（先に書いた行から when を調べ、最初に満たした 1 行だけを適用）。段階は declared（発声だけ）・exposed（晒した）・discarded（打牌まで）・revealed（手牌を倒した）・found（段階の区別が無い行為）。行は {\"when\": 条件（書かない＝無条件）, \"results\": 結果の集合}。書かない行為・段階は、このルールは決めていない。行為と結果の語彙は、仕様書の §3.3。",
      ex: [{ label: "誤ロン：発声だけなら供託 1000 と和了放棄、手牌を倒したらチョンボ", merge: true, set: [[ACTS_BASE, { false_ron: { declared: [{ results: [{ kind: "kyotaku", value: 1000 }, { kind: "agari_houki", scope: "this_hand" }] }], revealed: [{ results: [{ kind: "chombo", name: "standard" }] }] } }]] },
        { label: "多牌：和了放棄", merge: true, set: [[ACTS_BASE, { tahai: { found: [{ results: [{ kind: "agari_houki", scope: "this_hand" }] }] } }]] },
        { label: "空ポン・空チー：和了放棄", merge: true, set: [[ACTS_BASE, { empty_call: { declared: [{ results: [{ kind: "agari_houki", scope: "this_hand" }] }] } }]] },
        { label: "ノーテン立直：流局の時にチョンボ", merge: true, set: [[ACTS_BASE, { noten_riichi: { found: [{ results: [{ kind: "chombo", name: "standard", enforce: "at_exhaustive_draw" }] }] } }]] }] },
    "settlement.fees": { d: "参加費・場所代の行の並び。行は {\"when\": \"game\"（対局ごと）／\"hand\"（局ごと）／\"win\"（和了ごと）／\"exhaustive_draw\"（流局ごと）／\"wall_exhaustion\"（荒牌の流局ごと）, \"who\": \"all\"／\"by_rank\"／\"winner\", \"unit\": \"reward\"／\"points\"／\"chips\", \"value\": 1 人あたりの数（by_rank の時は \"by_rank\": 順位ごとの数）, \"to\": \"venue\"（場に納める）／\"top\"（積んでおき、トップへ）}。",
      ex: [{ label: "和了ごとに、和了した人が 300 点を積み、トップへ", merge: true, set: [["settlement.fees", [{ when: "win", who: "winner", unit: "points", value: 300, to: "top" }]]] },
        { label: "局ごとに、全員が 100 点を場に納める", merge: true, set: [["settlement.fees", [{ when: "hand", who: "all", unit: "points", value: 100, to: "venue" }]]] }] },
    "settlement.chips_cap.per_win": { probe: [1, 5], d: "1 回の和了で、払う側 1 人が払う祝儀の枚数の上限。\"none\"（上限なし）か 1 以上の整数。祝儀（settlement.chips）のあるルールでだけ書ける。" },
    "settlement.chips_cap.per_game": { probe: [100, 1000], d: "1 対局で、1 人が払う祝儀の枚数の合計の上限。\"none\"（上限なし）か 1 以上の整数。祝儀のあるルールでだけ書ける。両方を数で書く時、per_win は per_game より小さい。" },
    "timing.clocks": { d: "手番の持ち時間。\"none\"（制限なし）か、{\"turn_start\", \"rounding\", \"min_spend_ms\", \"sets\": 席の種類ごとの組の並び, …}。単位はミリ秒。組の中の stages（段）に、free_ms（毎手の猶予）・bank（持ち時間）・increment（加算）・periods（秒読み）・cap_ms（1 手の上限）を書く。形は、仕様書の §4.2。",
      ex: [{ label: "制限なし", set: [["timing.clocks", "none"]] },
        { label: "1 手 5 秒＋持ち時間 20 秒（使い切り）", set: [["timing.clocks", { turn_start: "draw", rounding: "none", min_spend_ms: 0, unmeasured: "none", pause_on_declaration: "none", sets: [{ applies_to: { seat_kind: "any", role: "any" }, stages: [{ free_ms: 5000, bank: { initial_ms: 20000, restore: "never" } }], scenes: { response: { clock: "asked_seats", uses_bank: true, increment: false, free_ms: 3000 }, after_kan: { restart_free: true } } }] }]] }] },
    "timing.game": { d: "対局全体の時間。\"none\"（打ち切りなし）か {\"limit_ms\": ミリ秒, \"then\": \"stop_now\"（その場で打ち切る）か {\"during_hand\": n, \"between_hands\": m}}（時間が来た時が局の途中なら、今の局の後にあと n 局。局と局の間なら、あと m 局）。",
      ex: [{ label: "打ち切りなし", set: [["timing.game", "none"]] },
        { label: "60 分。時間が来た局で終わり", set: [["timing.game", { limit_ms: 3600000, then: { during_hand: 0, between_hands: 0 } }]] },
        { label: "45 分＋1 局（局と局の間なら、あと 2 局）", set: [["timing.game", { limit_ms: 2700000, then: { during_hand: 1, between_hands: 2 } }]] }] },
    "timing.deadlines": { d: "期限（いつまでにできるか）。名前 → \"not_allowed\"（できない）か {\"by\": \"adjudicator\"}（裁定者が決める）か {\"events\": 出来事の集合, \"within_ms\": ミリ秒, \"own_discards\": 枚数} のうち 1 つ以上（いちばん早いものまで）。名前と出来事の語彙は、仕様書の §4.1。",
      ex: [{ label: "ロンは、次のツモか、他家の鳴きが始まるまで", merge: true, set: [["timing.deadlines", { ron: { events: ["next_draw", "call_started"] } }]] },
        { label: "発声の言い直しは、できない", merge: true, set: [["timing.deadlines", { correct_declaration: "not_allowed" }]] }] },
    "timing.expiry": { d: "時間が切れた時の結果。move（自分の手番）・move_cap（1 手の上限）・response（応答）・declaration（流局時の聴牌の宣言）・idle（放置）・slow_play（遅い打牌）ごとに書く。中の項目は全部必須。形は、仕様書の §4.5。",
      ex: [{ label: "手番で時間が切れたら、ツモ切り（罰なし）", merge: true, set: [["timing.expiry", { move: { action: "auto_discard", results: [{ kind: "none" }], rest_of_hand: "normal" } }]] }] },
    "manners": { d: "マナー（無視してよい。id に入らない）。{\"items\": 所作の名前の並び, \"text\": [{\"lang\": \"ja\", \"text\": \"自由な文\"}]}。所作の名前の語彙は、仕様書の §5。",
      ex: [{ label: "聞こえる発声、河は 6 枚切り、自由な文 1 つ", set: [["manners", { items: ["audible_declaration", "six_per_row"], text: [{ lang: "ja", text: "長考は一言断る" }] }]] }] },
    "extensions": { d: "拡張。{\"<持ち主の逆ドメイン名>\": {\"required\": true か false, …}}。required は必須。id に入る。",
      ex: [{ label: "拡張の形の例", merge: true, set: [["extensions", { "org.example.room": { required: false, note: "x" } }]] }] },
  };
  /* 見本を入れる。足す（merge）見本は、今ある入れ物に、キーを足す（並びは、無い行だけを後ろに足す）。値が undefined の道筋は、その項目を書かない。
     返す値＝置き換えられた道筋の並び（dry が真なら、入れずに調べるだけ）。今ある値と違う値で上書きされる所を、画面が先に確かめるために使う。 */
  function mergeInto(obj, p, v, over, dry, depth) {
    const now = getAt(obj, p);
    if (depth > 0 && isObj(now) && isObj(v)) { for (const [k, x] of Object.entries(v)) mergeInto(obj, p + "." + k, x, over, dry, depth - 1); return; }
    if (Array.isArray(now) && Array.isArray(v) && p === "settlement.fees") { const add = v.filter(x => !now.some(y => eq(x, y))); if (add.length && !dry) setAt(obj, p, now.concat(deepCopy(add))); return; }
    if (now !== undefined && !eq(now, v)) over.push(p);
    if (!dry) setAt(obj, p, deepCopy(v));
  }
  function applyExample(obj, ex, dry) {
    const over = [];
    for (const [p, v] of ex.set) {
      const now = getAt(obj, p);
      if (v === undefined) { if (!dry) unsetAt(obj, p); continue; }
      if (ex.merge) mergeInto(obj, p, v, over, dry, p === ACTS_BASE ? 2 : 1);      // 罰の表は「行為 → 段階」まで、ほかは名前 1 段まで足す。その下は、丸ごと置き換える
      else { if (now !== undefined && !eq(now, v)) over.push(p); if (!dry) setAt(obj, p, deepCopy(v)); }
    }
    return over;
  }
  /* 今のルール（検査を通っている時）で、既定の項目の、既定値でない値のうち書けないものを調べる。
     返す値：{道筋: {all: 書ける値が 1 つも無いか, bad: {値（JSON の文字列）: 検査の文}}}。検査の決まりそのものを使うので、検査とずれない。 */
  function unwritable(rs) {
    const out = {};
    const ok = r => { try { validate(finalize(r)); return null; } catch (e) { return e.message; } };
    const base = deepCopy(rs); delete base.id;
    if (ok(base) !== null) return out;
    for (const r of formRows()) {
      const pr = DESC2[r.path] && DESC2[r.path].probe;
      if (r.cls !== "D" || !(SIMPLE.has(r.kind) || pr)) continue;
      const cands = pr || (r.kind === "enum" ? r.options : r.kind === "bool" ? [true, false] : [r.def + 10, r.def + 20]);
      const written = getAt(base, r.path), bad = {}; let n = 0;
      for (const v of cands) {
        if (eq(v, r.def) || (written !== undefined && eq(v, written))) continue;
        n++;
        const c = deepCopy(base); setAt(c, r.path, v);
        const msg = ok(c);
        if (msg !== null) bad[JSON.stringify(v)] = msg;
      }
      const nb = Object.keys(bad).length;
      if (nb) out[r.path] = { all: nb === n && written === undefined, bad };
    }
    return out;
  }

  return { Bad, normalForm, computeId, idWithoutTime, validate, finalize, loads, toLegacy, legacyValidate, pyRepr,
    ui: { formRows, legacyView, getAt, setAt, unsetAt, diffNormal, filename, manners: Object.keys(MANNER_ITEMS), desc2: DESC2, applyExample, unwritable } };
});
