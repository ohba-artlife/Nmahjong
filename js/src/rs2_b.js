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
