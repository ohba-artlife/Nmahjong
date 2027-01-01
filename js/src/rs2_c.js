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
