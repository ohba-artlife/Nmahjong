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
