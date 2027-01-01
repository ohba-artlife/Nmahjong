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
