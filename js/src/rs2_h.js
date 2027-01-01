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
