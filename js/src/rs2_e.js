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
