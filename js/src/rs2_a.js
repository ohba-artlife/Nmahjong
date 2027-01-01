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
