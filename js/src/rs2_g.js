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
