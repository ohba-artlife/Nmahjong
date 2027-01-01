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
