/* 試験 T14：JS 版の 4 層・5 層（nmahjong-game.js）が Python 実装と同じ結果になることを確かめる。node test_game.js
   試験データは tools/gen_js_testdata.py が Python 実装から作る（js/testdata）。 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const NM = require("./nmahjong.js");
const B = require("./bundled.js");
const G = require("./nmahjong-game.js");

const games = fs.readFileSync(path.join(__dirname, "testdata", "games.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const selfplay = JSON.parse(fs.readFileSync(path.join(__dirname, "testdata", "selfplay.json"), "utf8"));
const canon = v => NM.canonicalString(JSON.parse(JSON.stringify(v, (k, x) => (x instanceof Set ? [...x].sort() : x))));
const same = (a, b, msg) => assert.strictEqual(canon(a), canon(b), msg);
const wm = d => { const o = {}; for (const w of d.walls) o[w.id] = w; return o; };
const find = name => { const rs = B.rulesets.find(x => x.name === name); return [rs, B.tilesets.find(x => x.id === rs.tileset.id)]; };

let n = 0;
async function t(name, fn) { const c = await fn(); n++; console.log("ok", name + (c ? `（${c}）` : "")); }

(async () => {
  await t("T14-1 点数と精算：対局の検証（点数表・順位・精算の再計算を含む）が Python と同じ注意を返す", () => {
    for (const d of games) same(G.record.validate(d.rec, d.rso, d.tso, wm(d)), d.warns, d.rs);
    const sc = G.normalize(find("tenhou-4p-hanchan-red")[0]).game_rules.scoring;
    assert.deepStrictEqual(G.scoring.totalPoints(30, 4, 0, false, false, 4, sc), [7700, [7700]]);
    assert.deepStrictEqual(G.scoring.totalPoints(30, 4, 0, true, true, 4, sc), [11700, [3900, 3900, 3900]]);
    assert.deepStrictEqual(G.scoring.totalPoints(20, 2, 0, false, true, 4, sc), [1500, [700, 400, 400]]);
    assert.deepStrictEqual(G.scoring.totalPoints(0, 0, 1, false, false, 4, sc), [32000, [32000]]);
    return `対局 ${games.length}`;
  });

  await t("T14-2 局面・合法手・実際の行動が Python と同じ", () => {
    let c = 0;
    for (const d of games) for (const [ri, at, seat, ph, obs, legal, actual] of d.legal) {
      same(G.observe.observe(d.rec, ri, at, seat, d.rso, d.tso, wm(d)), obs, `${d.rs} r${ri} at${at} s${seat}`);
      same(G.observe.legalActions(d.rso, d.tso, obs, ph), legal, `${d.rs} r${ri} at${at} s${seat} ${ph}`);
      same(G.observe.actualAction(d.rec, ri, at, seat, ph), actual);
      c++;
    }
    return `判断点 ${c}`;
  });

  await t("T14-3 和了の状況・役と符が Python と同じ", () => {
    let c = 0;
    for (const d of games) for (const [ri, at, ctx, res] of d.judged) {
      same(G.judge.winContext(d.rec, ri, at, d.rso, d.tso, wm(d)), ctx, `${d.rs} r${ri}`);
      same(G.judge.judge(d.rso, d.tso, ctx), res, `${d.rs} r${ri}`);
      const win = d.rec.rounds[ri].result.wins.find(w => w.who === ctx.who);
      assert.strictEqual(G.judge.sameAsRecorded(res, win, false), null);
      c++;
    }
    return `和了 ${c}`;
  });

  await t("T14-4 記録係：出来事を 1 つずつ流し込むと同じ id。壊した対局・打てない手を断る", () => {
    for (const d of games) assert.strictEqual(G.recorder.replayRecord(d.rec, d.rso, d.tso, wm(d)).rec.id, d.rec.id, d.rs);
    const d = games[0];
    const bad = JSON.parse(JSON.stringify(d.rec));
    bad.rounds[0].result.scores[0] += 100;
    assert.throws(() => G.record.validate(bad, d.rso, d.tso, wm(d)), /id が内容のハッシュと一致しない/);
    const r = new G.recorder.Recorder(d.rso, d.tso);
    const rnd = d.rec.rounds[0];
    const cur = r.startRound(rnd.state, wm(d)[rnd.wall.id]);
    const first = rnd.events[cur.events.length];
    assert.throws(() => r.push(Object.assign({}, first, { tile: (first.tile + 1) % d.tso.tiles.length })), /牌山の次の牌/);
    r.push(first);
    assert.throws(() => r.push({ t: "discard", who: first.who, tile: -1 }), G.ValidationError);
    assert.throws(() => r.push({ t: "draw", who: first.who, tile: 0 }), /ツモが 2 回/);
  });

  await t("T14-4b 槍槓も合法手と照合する。暗槓の牌へのロンは、認めるルールの国士無双だけ", () => {
    const d = games.find(x => x.rs === "jantama-4p");
    const rnd = d.rec.rounds[0], kan = rnd.events[3], win = rnd.events[4];
    assert.deepStrictEqual([kan.t, kan.kind, win.t, win.who, win.from], ["kan", "ankan", "win", 1, 0]);
    const r0 = G.recorder.replayRecord(d.rec, d.rso, d.tso, wm(d));
    assert.deepStrictEqual(r0.warnings, []);
    const obs = G.observe.observe(d.rec, 0, 3, 1, d.rso, d.tso, wm(d));
    const jpml = G.normalize(d.rso), tenhou = G.normalize(find("tenhou-4p-hanchan-red")[0]);
    assert.strictEqual(G.observe.canRob(jpml, d.tso, obs, "ankan", win.tile), true);
    assert.strictEqual(G.observe.canRob(tenhou, d.tso, obs, "ankan", win.tile), false);     // ルールが認めていない
    assert.strictEqual(G.observe.canRob(tenhou, d.tso, obs, "kakan", win.tile), true);      // 加槓の牌ならできる
    assert.strictEqual(G.observe.canRob(jpml, d.tso, obs, "minkan", win.tile), false);
    const other = Object.assign({}, obs, { seat: 2, hand: G.observe.observe(d.rec, 0, 3, 2, d.rso, d.tso, wm(d)).hand });
    assert.strictEqual(G.observe.canRob(jpml, d.tso, other, "ankan", win.tile), false);     // 国士無双でない席
    // 記録係：認めないルールで同じ出来事を積むと、ロンを断る
    const no = JSON.parse(JSON.stringify(d.rso));
    no.game_rules.flow.kokushi_ankan_chankan = false;
    const r = new G.recorder.Recorder(no, d.tso);
    const cur = r.startRound(rnd.state, wm(d)[rnd.wall.id], rnd.events[1].tile);
    for (const e of rnd.events.slice(cur.events.length, 4)) r.push(e);
    assert.throws(() => r.push(win), /槍槓/);
  });

  await t("T14-5 進行役：同じ山・同じ判断で進め直すと元と同じ（直接／合法手と照合しながら）", async () => {
    let c = 0;
    for (const d of games) {
      if (d.rec.parent) continue;
      for (const through of [false, true]) {
        const dl = await G.dealer.replayWithDealer(d.rec, d.rso, d.tso, wm(d), through);
        assert.strictEqual(G.dealer.differences(dl.rc.rec, d.rec, false), null, d.rs);
      }
      c++;
    }
    return `対局 ${c}`;
  });

  await t("T14-6 進行役＋同梱の打ち手：Python の進行役と同じ種で同じ対局（同じ id）になる。1・4・7・10・13 枚、四麻、三麻、東天紅、祝儀のある店", async () => {
    for (const c of selfplay) {
      const [rs, ts] = find(c.rs);
      const players = {};
      for (let s = 0; s < rs.players; s++) {
        if (c.bot === "caller") players[s] = G.dealer.bots.caller(ts, `js-${c.rs}/seat${s}`);
        else if (c.bot === "collector") players[s] = G.dealer.bots.collector(ts, `js-${c.rs}/seat${s}`);
        else if (c.bot === "noten") players[s] = G.dealer.bots.caller(ts, `js-${c.rs}/seat${s}`, { noten: 0.5 });
        else players[s] = (c.bot === "simple" || (c.bot === "mix" && s % 2 === 0)) ? G.dealer.bots.simple(ts) : G.dealer.bots.tsumogiri;
      }
      const d = new G.dealer.Dealer(rs, ts, { players });
      const rec = await d.play(k => NM.wall.build(ts, `${c.seed}-${k}`));
      assert.strictEqual(rec.id, c.id, `${c.rs} ${c.bot}`);
      assert.strictEqual(d.log[d.log.length - 1], c.end);
      assert.deepStrictEqual(G.record.validate(rec, rs, ts, d.walls), []);
    }
    return `対局 ${selfplay.length}`;
  });

  await t("T14-7 進行役：壊れた打ち手・あとから答える打ち手・従えない設定", async () => {
    const [rs, ts] = find("nm-2p-4-mps");
    const walls = k => NM.wall.build(ts, `bad-${k}`);
    const broken = () => ({ type: "pon" });
    await assert.rejects(() => new G.dealer.Dealer(rs, ts, { players: { 0: broken, 1: G.dealer.bots.simple(ts) } }).play(walls), G.ValidationError);
    const d = new G.dealer.Dealer(rs, ts, { players: { 0: broken, 1: G.dealer.bots.simple(ts) }, strict: false });
    const rec = await d.play(walls);
    assert.ok(d.faults.length > 0);
    assert.deepStrictEqual(G.record.validate(rec, rs, ts, d.walls), []);
    const slow = msg => new Promise(res => setTimeout(() => res(G.dealer.bots.tsumogiri(msg)), 0));      // 人の操作のように、あとから答える
    const d2 = new G.dealer.Dealer(rs, ts, { players: { 0: slow, 1: slow } });
    const d3 = new G.dealer.Dealer(rs, ts, { players: { 0: G.dealer.bots.tsumogiri, 1: G.dealer.bots.tsumogiri } });
    assert.strictEqual((await d2.play(walls)).id, (await d3.play(walls)).id);
    for (const r of B.rulesets) assert.deepStrictEqual(G.dealer.unsupported(r), [], r.name);        // 同梱ルールには、従えない設定はもう無い
    const [t3, wts] = find("tenhou-3p");
    const w = JSON.parse(JSON.stringify(t3));
    w.game_rules = Object.assign({}, w.game_rules, { flow: Object.assign({}, (w.game_rules || {}).flow, { wareme: true }) });   // 三人打ちのわれめ
    assert.ok(G.dealer.unsupported(w).some(x => x.includes("wareme")));
    assert.throws(() => new G.dealer.Dealer(w, wts, {}), /まだ従えない設定/);
    new G.dealer.Dealer(w, wts, { allowUnsupported: true });
    assert.deepStrictEqual(G.dealer.unsupported(find("tenhou-4p-hanchan-red")[0]), []);
  });

  await t("T14-8 評価：まとめて付けた評価・行動が届くたびに付けた評価が Python と同じ id", () => {
    let c = 0;
    for (const d of games) {
      const a = G.evaluate.annotate(d.rec, d.rso, d.tso, wm(d));
      assert.strictEqual(a.id, d.ann, d.rs);
      let early = 0;
      const l = G.evaluate.liveReplay(d.rec, d.rso, d.tso, wm(d), () => { early++; });
      assert.strictEqual(l.id, d.ann, d.rs);
      assert.strictEqual(early, a.points.length);
      c += a.points.length;
    }
    return `評価 ${c} 点`;
  });

  await t("T14-9 対戦場：同じ種なら同じ成績表。和了を狙う打ち手がツモ切りより上", async () => {
    const [rs, ts] = find("nm-2p-4-mps");
    const ent = { simple: () => G.dealer.bots.simple(ts), tsumogiri: () => G.dealer.bots.tsumogiri };
    const a = await G.arena.run(rs, ts, ent, { games: 3, seed: "t" });
    const b = await G.arena.run(rs, ts, ent, { games: 3, seed: "t" });
    assert.deepStrictEqual(a, b);
    assert.strictEqual(a.games, 6);
    assert.strictEqual(a.table[0].name, "simple");
    assert.ok(Math.abs(a.table.reduce((s, r) => s + r.avg_settled * r.games, 0)) < 1e-6);
    await assert.rejects(() => G.arena.run(rs, ts, { only: ent.simple }, { games: 1 }));
  });

  await t("T14-10 対局の終わり方と、聴牌の数え方が Python と同じ", () => {
    const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "testdata", "cases.json"), "utf8"));
    for (const c of cases.next_state) {
      const [rs, ts] = find(c.rs);
      const d = new G.dealer.Dealer(rs, ts, { decide: () => null, allowUnsupported: true });
      d._sticks = [];
      const [nxt, why] = d.nextState(c.state, { scores: c.state.scores }, c.info);
      assert.deepStrictEqual([nxt, why === undefined ? null : why], [c.next, c.why], `${c.rs} ${JSON.stringify(c.state)} ${JSON.stringify(c.info)}`);
    }
    const ts = find("tenhou-4p-hanchan-red")[1];
    for (const c of cases.tenpai_waits) {
      assert.deepStrictEqual([...G.observe.waits(ts, c.hand, c.melds, 13)].sort(), c.waits);
      assert.deepStrictEqual([...G.observe.tenpaiWaits(ts, c.hand, c.melds, 13)].sort(), c.tenpai_waits);
    }
    return `終わり方 ${cases.next_state.length}、聴牌 ${cases.tenpai_waits.length}`;
  });

  await t("T14-11 ルールで選べる払い方・終わり方（複数和了の供託、飛びの罰符、流し満貫の扱い、三人打ちのツモ、1000 点単位、止めるかの選択、われめ、オープン立直への放銃、足し算の点数、和了した人が次の親、祝儀、白ポッチ・逆ポッチ、完全先付け、小車輪・大車輪、子のツモの払いの表）が Python と同じ", async () => {
    const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "testdata", "cases.json"), "utf8"));
    for (const c of cases.rounds) {
      const ts = B.tilesets.find(x => x.id === c.rso.tileset.id);
      const answers = c.answers.slice();
      const d = new G.dealer.Dealer(c.rso, ts, { decide: () => answers.shift() });
      const [result, info] = await d.playRound(JSON.parse(JSON.stringify(c.state)), c.wall);
      assert.strictEqual(answers.length, 0);
      same(result, c.result, JSON.stringify(c.result));
      same(info, c.info);
      const [nxt, why] = d.nextState(c.state, result, info);
      same([nxt, why === undefined ? null : why], [c.next, c.why]);
    }
    for (const [mode, unit, fu, han, dealer, tsumo, want] of cases.points) {
      const sc = Object.assign({}, cases.sc3, { tsumo_loss: mode, round_to: unit });
      assert.deepStrictEqual(G.scoring.totalPoints(fu, han, 0, dealer, tsumo, 3, sc), want, `${mode} ${unit} ${fu} ${han} ${dealer} ${tsumo}`);
    }
    for (const c of cases.table_points) {                   // 子のツモの払いの表（関西の三人打ち）
      same(G.scoring.totalPoints(c.args[0], c.args[1], c.args[2], c.args[3], c.args[4], 3, c.sc), c.want, JSON.stringify(c.args));
    }
    for (const c of cases.additive) {                       // 足し算の点数（東天紅の式）
      const [each, parts] = G.scoring.additivePoints(c.args[0], c.args[1], c.args[2], c.args[3], c.args[4], c.sc);
      same([each, parts], c.want, JSON.stringify(c.args));
    }
    for (const c of cases.choices) {
      const [rs, ts] = find(c.rs);
      const d = new G.dealer.Dealer(rs, ts, { decide: () => null, choose: c.answer === null ? undefined : () => c.answer });
      d._sticks = [];
      const st = { bakaze: "S", kyoku: 4, honba: 0, kyotaku: 0, oya: 3, scores: c.scores };
      const info = c.kind === "win" ? { kind: "win", dealer_won: true, winners: [3] } : { kind: "draw", reason: "exhaustive", dealer_tenpai: true, any_tenpai: true, nagashi: [] };
      const [nxt, why] = d.nextState(st, { scores: c.scores }, info);
      assert.strictEqual(nxt === null ? why : "続く", c.why, JSON.stringify(c));
    }
    // 時間制限：その局を終えて終了
    const [rs, ts] = find("kenko");
    let now = 0;
    const d = new G.dealer.Dealer(rs, ts, { players: { 0: G.dealer.bots.tsumogiri, 1: G.dealer.bots.tsumogiri, 2: G.dealer.bots.tsumogiri, 3: G.dealer.bots.tsumogiri }, clock: () => now });
    const rec = await d.play((k) => { if (k === 2) now = 3600; return NM.wall.build(ts, `time-${k}`); });
    assert.deepStrictEqual([rec.rounds.length, rec.end, d.log[d.log.length - 1]], [3, "time_limit", "終了：時間制限"]);
    return `局 ${cases.rounds.length}、点数 ${cases.points.length}、選択 ${cases.choices.length}`;
  });

  // ---- ruleset 2.0（試験データは tools/gen_js_testdata.py の v2_data が作る：testdata/v2.json・games2.jsonl） ----
  const v2 = JSON.parse(fs.readFileSync(path.join(__dirname, "testdata", "v2.json"), "utf8"));
  const games2 = fs.readFileSync(path.join(__dirname, "testdata", "games2.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  const rule2 = name => v2.rules.find(x => x.rs.name === name).rs;
  const ts2 = rs => B.tilesets.concat(v2.tilesets).find(x => x.id === rs.tileset.id);

  await t("T14-12 ruleset 2.0 のファイルを読む：対局を動かす形（normalize）と、進行役が従わない設定の知らせが Python と同じ。同梱の 2.0 の 51 本と、花牌入りの三人打ち", () => {
    assert.strictEqual(v2.rules.length, 52);
    for (const c of v2.rules.concat(v2.unsupported)) {
      assert.ok(c.rs.version === "2" || c.rs.version.startsWith("2."));
      same(G.normalize(JSON.parse(JSON.stringify(c.rs))), c.norm, c.rs.name);
      assert.deepStrictEqual(G.dealer.unsupported(c.rs), c.unsupported, c.rs.name);
      assert.deepStrictEqual(G.dealer.unsupported(G.normalize(c.rs)), c.unsupported, c.rs.name + "（対局を動かす形）");      // 対局を動かす形を渡しても、同じ知らせ
    }
    assert.deepStrictEqual(G.dealer.defaultAction({}, [{ type: "tsumo" }, { type: "nuki", tile: 92 }], "A"), { type: "nuki", tile: 92 });
    let mustNuki = 0;                                 // 抜く牌を捨てられないルールにすると、抜かずに打牌した記録は、記録係の照合がエラーにする
    for (const d of games2) {
      const nk = (d.rso.game_rules.nuki || {});
      if (!nk.enabled || nk.forbid_keep) continue;
      const s = JSON.parse(JSON.stringify(d.rso)); s.game_rules.nuki.forbid_keep = true;
      assert.throws(() => G.recorder.replayRecord(d.rec, s, d.tso, Object.fromEntries(d.walls.map(w => [w.id, w]))), /抜ける手番では、抜くか和了るしかない/, d.scenario || "");
      mustNuki += 1;
    }
    assert.ok(mustNuki >= 1);
    const half = JSON.parse(JSON.stringify(rule2("zoo-3p-2"))); half.game_rules.scoring.honba = { ron: 1000 };      // 内訳の片方が無い（不明）：進められないと知らせる
    assert.deepStrictEqual(G.dealer.unsupported(half), ["scoring.honba：1 本場の内訳の片方が書かれていない（不明）。進行役は進められない"]);
    assert.deepStrictEqual(G.dealer.unsupported(G.normalize(half)), G.dealer.unsupported(half));
    assert.ok(!("honba_points" in G.normalize(rule2("zoo-3p-2")).game_rules.scoring) && G.normalize(rule2("kenko-2")).game_rules.scoring.honba_points === 300);      // 内訳のあるルールは、honba_points を出さない      // 見送れない手番の既定は、抜く（勝手に和了らない）
    const hana = G.normalize(rule2("zoo-3p-hana"));
    assert.deepStrictEqual([hana.id, hana.wall_rules.kan_shrink, hana.game_rules.scoring.honba, hana.game_rules.scoring.fixed_fu, hana.game_rules.flow.riichi.furiten_riichi],
      [rule2("zoo-3p-hana").id, 2, { ron: 1000, tsumo_each: 1000 }, 30, false]);
    const bad = v2.unsupported.filter(c => c.unsupported.length);
    assert.ok(bad.length >= 10);
    for (const c of v2.rules) if (c.rs.name !== "akagi") assert.deepStrictEqual(c.unsupported, [], c.rs.name);      // 同梱の 2.0 のルールは、見える牌を使う akagi のほかは、全部従える
    assert.strictEqual(v2.rules.find(c => c.rs.name === "akagi").unsupported.length, 1);
    for (const word of ["open_only", "timing.game.then", "extensions.org.example.must", "dora.spread", "claims", "visible"]) assert.ok(bad.some(c => c.unsupported.some(x => x.includes(word))), word);
    assert.ok(!bad.some(c => c.unsupported.some(x => x.includes("org.example.may"))));
    // 対局を動かす形をもう一度渡すと、そのまま返る。マナーは v2 に入る。version が "2" でない 2.x はエラー
    const withManners = v2.unsupported.find(c => "manners" in c.rs);
    same(G.normalize(withManners.rs).v2.manners, withManners.rs.manners);
    for (const c of v2.rules.slice(0, 5).concat([withManners])) same(G.normalize(JSON.parse(JSON.stringify(c.norm))), c.norm, c.rs.name);
    assert.throws(() => G.normalize(Object.assign({}, rule2("zoo-3p-hana"), { version: "2.0" })), G.ValidationError);
    assert.throws(() => new G.dealer.Dealer(bad[0].rs, ts2(bad[0].rs), {}), /まだ従えない設定/);
    new G.dealer.Dealer(bad[0].rs, ts2(bad[0].rs), { allowUnsupported: true });
    // 1.x のファイルは、今までどおり（2.0 で足した項目は付かない）
    const old = G.normalize(find("tenhou-4p-hanchan-red")[0]);
    assert.ok(!("v2" in old) && !("fixed_fu" in old.game_rules.scoring) && !("common_winds" in old.game_rules.yaku));
    return `ルール ${v2.rules.length}、設定を足したルール ${v2.unsupported.length}（知らせあり ${bad.length}）`;
  });

  await t("T14-13 2.0 で足した項目：固定の符（scoring.fixed_fu）の点数と、4 枚使いの七対子の和了形・待ち・聴牌が Python と同じ", () => {
    for (const c of v2.cases.points) {
      assert.strictEqual(G.scoring.basePoints(c.args[0], c.args[1], c.args[2], c.sc), c.base, JSON.stringify(c.args));
      same(G.scoring.totalPoints(c.args[0], c.args[1], c.args[2], c.args[3], c.args[4], 3, c.sc), c.want, JSON.stringify(c.args));
    }
    const ts = find("tenhou-4p-hanchan-red")[1];
    const last = {};
    ts.tiles.forEach((x, i) => { (last[x.kind] = last[x.kind] || []).push(i); });
    for (const c of v2.cases.waits) {
      assert.deepStrictEqual([...G.observe.waits(ts, c.hand, 0, 13, c.four)].sort(), c.waits);
      assert.deepStrictEqual([...G.observe.tenpaiWaits(ts, c.hand, 0, 13, c.four)].sort(), c.tenpai_waits);
      for (const [k, want] of Object.entries(c.complete)) assert.strictEqual(G.observe.isComplete(ts, c.hand.concat([last[k][3]]), 0, 13, c.four), want, k);
    }
    assert.ok(v2.cases.waits.some(c => c.four && c.waits.length) && v2.cases.waits.some(c => !c.four && !c.waits.length));
    // 打てる手：カンで山が減るルール（kan_shrink）と最後のツモでの抜き。残りの枚数・カンの数・抜いた数ごと
    const hts = v2.tilesets[0];
    for (const c of v2.cases.legal.grid) same(G.observe.legalActions(v2.cases.legal.rules[c.rs], hts, c.obs, c.obs.phase), c.legal, `${c.rs} ${c.obs.phase} 残り ${c.obs.remaining} カン ${c.obs.kans} 抜き ${c.obs.nuki[0].length}`);
    // 役と符：常に役牌の風牌（yaku.common_winds）の雀頭の符と、刻子の役
    // （2 種類とも刻子なら 2 翻）。花牌のポン・カンのある和了と、固定の符が結果の fu に入ること。完全先付け＋4 枚使いの七対子
    let nj = 0;
    for (const jc of v2.cases.judge) for (const c of jc.cases) { same(G.judge.judge(jc.rules[c.rs], jc.tso, c.ctx), c.res, `${c.rs} ${JSON.stringify(c.ctx.hand)} ${c.ctx.seat_wind}`); nj++; }
    const all = v2.cases.judge.flatMap(jc => jc.cases);
    assert.ok(all.some(c => c.rs === "common" && c.res.ok && c.res.yaku.some(y => y.name === "yakuhai_common" && y.han === 2)));
    assert.ok(all.some(c => c.rs === "hana" && c.res.ok && c.res.fu === 30 && c.ctx.melds.length));
    assert.ok(all.some(c => c.rs === "no-chiitoi" && !c.res.ok && c.res.reason.includes("完全先付け")));
    // 槍槓：4 枚使いの七対子の待ち
    for (const c of v2.cases.rob) assert.strictEqual(G.observe.canRob(G.normalize(c.rs), hts, c.obs, c.kind, c.tile), c.want, `${c.kind} ${c.tile}`);
    return `点数 ${v2.cases.points.length}、待ち ${v2.cases.waits.length}、打てる手 ${v2.cases.legal.grid.length}、役と符 ${nj}、槍槓 ${v2.cases.rob.length}`;
  });

  await t("T14-14 2.0 のルールで Python の進行役が打った対局：検証の注意・局面・合法手・実際の行動・和了の状況・役と符・記録係・進め直し・評価が Python と同じ", async () => {
    let points = 0, wins = 0, rounds = 0;
    for (const d of games2) {
      const w = wm(d), tag = d.scenario || d.rs;
      same(G.record.validate(d.rec, d.rso, d.tso, w), d.warns, tag);
      for (const [ri, at, seat, ph, obs, legal, actual] of d.legal) {
        same(G.observe.observe(d.rec, ri, at, seat, d.rso, d.tso, w), obs, `${tag} r${ri} at${at} s${seat}`);
        same(G.observe.legalActions(d.rso, d.tso, obs, ph), legal, `${tag} r${ri} at${at} s${seat} ${ph}`);
        same(G.observe.actualAction(d.rec, ri, at, seat, ph), actual);
        points++;
      }
      for (const [ri, at, ctx, res] of d.judged) {
        same(G.judge.winContext(d.rec, ri, at, d.rso, d.tso, w), ctx, `${tag} r${ri}`);
        same(G.judge.judge(d.rso, d.tso, ctx), res, `${tag} r${ri}`);
        assert.strictEqual(G.judge.sameAsRecorded(res, d.rec.rounds[ri].result.wins.find(x => x.who === ctx.who), false), null);
        wins++;
      }
      assert.strictEqual(G.recorder.replayRecord(d.rec, d.rso, d.tso, w).rec.id, d.rec.id, tag);
      for (const through of [false, true]) {
        const dl = await G.dealer.replayWithDealer(d.rec, d.rso, d.tso, w, through);
        assert.strictEqual(G.dealer.differences(dl.rc.rec, d.rec, false), null, tag);
      }
      assert.strictEqual(G.evaluate.annotate(d.rec, d.rso, d.tso, w).id, d.ann, tag);
      rounds += d.rec.rounds.length;
    }
    // 山を組んだ局で踏む設定：4 枚使いの七対子、最後のツモでの抜き（嶺上開花でなく海底）、抜きで消えないダブル立直・一発、表示牌そのものがドラ、常に役牌の風牌
    const yakuOf = name => games2.find(d => d.scenario === name).rec.rounds[0].result.wins[0].yaku.map(y => y.name);
    assert.ok(yakuOf("v2-chiitoi4").includes("chiitoitsu"));
    assert.ok(yakuOf("v2-last-nuki").includes("haitei") && !yakuOf("v2-last-nuki").includes("rinshan"));
    for (const y of ["double_riichi", "ippatsu", "dora", "nuki_dora"]) assert.ok(yakuOf("v2-nuki-double-riichi").includes(y), y);
    assert.ok(yakuOf("v2-common-wind").includes("yakuhai_common"));
    assert.ok(yakuOf("v2-nuki-chiihou").includes("chiihou"));
    // 記録の牌山の照合（X5）：カンで山が減る枚数を大きくしたルールで検証すると、Python と同じ所で「山を引き切っている」になる
    for (const c of v2.wall_checks) {
      const d = games2[c.game];
      let msg = "";
      try { G.record.validate(d.rec, c.rs, d.tso, wm(d)); } catch (e) { msg = e.message; }
      assert.deepStrictEqual(msg.split("; ").filter(x => x.includes("X5") || x.includes("消費枚数")), c.errors);
    }
    assert.ok(v2.wall_checks.length >= 1 && v2.wall_checks[0].errors.length >= 1);
    assert.ok(v2.rounds.some(c => c.name === "v2-four-winds-after-nuki" && JSON.stringify(c.info).includes("four_winds")));
    // 2 本場から始めた局（1 本場の内訳 scoring.honba：包のロン、流し満貫）：同じ判断で進めて、同じ結果・同じ点数
    for (const c of v2.rounds) {
      const answers = c.answers.slice();
      const d = new G.dealer.Dealer(c.rso, ts2(c.rso), { decide: () => answers.shift() });
      const [result, info] = await d.playRound(JSON.parse(JSON.stringify(c.state)), c.wall);
      assert.strictEqual(answers.length, 0, c.name);
      same(result, c.result, c.name);
      same(info, c.info, c.name);
      const [nxt, why] = d.nextState(c.state, result, info);
      same([nxt, why === undefined ? null : why], [c.next, c.why], c.name);
    }
    return `対局 ${games2.length}（山を組んだもの ${games2.filter(d => d.scenario).length}）、局 ${rounds}、和了 ${wins}、判断点 ${points}、山を組んだ 1 局 ${v2.rounds.length}、牌山の照合 ${v2.wall_checks.length}`;
  });

  await t("T14-15 2.0 のルールで進行役＋同梱の打ち手：Python の進行役と同じ種で同じ対局（同じ id）。全員に同時に聞いても同じ", async () => {
    const eager = { hora: 1.0, reach: 1.0, nukidora: 1.0, ankan: 1.0, kakan: 1.0, daiminkan: 1.0 };
    const kanner = { hora: 0.2, reach: 0.5, nukidora: 1.0, ankan: 1.0, kakan: 1.0, daiminkan: 1.0, pon: 0.6 };
    let pending = 0, most = 0;       // 捨て牌への反応を、同時に何人に聞いているか
    const play = async (c, simultaneous, slow) => {
      const rs = rule2(c.rs), ts = ts2(rs);
      const players = {};
      for (let s = 0; s < rs.players; s++) {
        const seed = `${c.seed}/seat${s}`;
        const p = c.bot === "caller" ? G.dealer.bots.caller(ts, seed) : c.bot === "eager" ? G.dealer.bots.caller(ts, seed, eager)
          : c.bot === "kanner" ? G.dealer.bots.caller(ts, seed, kanner, true) : c.bot === "collector" ? G.dealer.bots.collector(ts, seed) : G.dealer.bots.simple(ts);
        players[s] = !slow ? p : msg => new Promise(res => {      // あとの席ほど先に答える
          if (msg.phase === "C") most = Math.max(most, ++pending);
          setTimeout(() => { if (msg.phase === "C") pending--; res(p(msg)); }, (rs.players - s) % 3);
        });
      }
      const d = new G.dealer.Dealer(rs, ts, { players, simultaneous });
      const rec = await d.play(k => NM.wall.build(ts, `${c.seed}-${k}`));
      return [rec, d];
    };
    let sim = 0;
    for (const c of v2.selfplay) {
      const simultaneous = c.seed.endsWith("-1");          // 試験データを作る側（Python）も、この種の対局は全員に同時に聞いている
      const [rec, d] = await play(c, simultaneous, false);
      assert.strictEqual(rec.id, c.id, `${c.rs} ${c.bot}`);
      assert.strictEqual(d.log[d.log.length - 1], c.end);
      assert.deepStrictEqual(G.record.validate(rec, rule2(c.rs), ts2(rule2(c.rs)), d.walls), []);
      if (simultaneous) sim++;
    }
    // 同時に聞く：答えが返る順が席の順と違っても、1 人ずつ聞いた時と同じ対局になる。聞かれる回数も同じ
    const c0 = v2.selfplay.find(c => c.rs === "tenhou-4p-hanchan-red");
    const [a, da] = await play(c0, false, true);
    assert.strictEqual(most, 1);                         // 1 人ずつ聞く：前の席が答えるまで、次の席に聞かない
    const [b, db] = await play(c0, true, true);
    assert.ok(most >= 2);                                // 同時に聞く：答えを待たずに、反応できる全員に聞いている
    assert.deepStrictEqual([b.id, db.requests], [a.id, da.requests]);
    assert.strictEqual(a.id, c0.id);
    return `対局 ${v2.selfplay.length}（うち同時に聞いたもの ${sim}）`;
  });

  await t("T16 全員に同時に聞く時：ロンが出たら、ポンしかできない人の答えを待たない。ロンできる人は待つ。取り分ける牌山で負の位置は断る（Issue #6・#10）", async () => {
    const rs = rule2("tenhou-4p-hanchan-red"), ts = ts2(rs);
    const cancelled = [];
    const players = {}; for (let s = 0; s < 4; s++) { players[s] = async () => ({ type: "pass" }); players[s].cancel = info => cancelled.push([s, info.phase, info.at]); }
    const d = new G.dealer.Dealer(rs, ts, { players, simultaneous: true });
    d._rnd = () => ({ index: 0 });
    const PON = { type: "pon", tiles: [1, 2] }, RON = { type: "ron" }, PASS = { type: "pass" };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const run = async (legal, answer) => {
      d.legal = s => [{}, legal[s]]; d._request = s => answer(s);
      const t0 = Date.now(); const out = await d._askReactions(0, 7); return [out, Date.now() - t0];
    };
    let release; const hold = new Promise(r => { release = r; });
    let [out, dt] = await run({ 1: [PON, PASS], 2: [RON, PASS], 3: [RON, PASS] }, async s => { if (s === 1) { await hold; return PON; } if (s === 3) await sleep(150); return RON; });
    assert.deepStrictEqual(out, [[2, RON], [3, RON]]); assert.ok(dt >= 140 && dt < 3000, String(dt));      // 席 1（ポンだけ）を待たない。席 3（ロンできる）は待つ
    assert.deepStrictEqual(cancelled, [[1, "C", 7]]);      // 待たなかった席に、問いが無効になったと知らせる
    release();
    [out, dt] = await run({ 1: [PON, PASS], 2: [RON, PASS], 3: [PASS] }, async s => { if (s === 1) { await sleep(150); return PON; } return PASS; });
    assert.deepStrictEqual(out, [[1, PON]]); assert.ok(dt >= 140);      // ロンが出ていなければ、全員を待つ
    [out, dt] = await run({ 1: [RON, PASS], 2: [RON, PASS], 3: [PON, PASS] }, async s => { if (s === 1) return RON; if (s === 2) { await sleep(150); return PASS; } await sleep(20); return PON; });
    assert.deepStrictEqual(out.filter(x => x[1].type === "ron"), [[1, RON]]); assert.ok(dt >= 140);      // もう 1 人のロンできる人の見送りは、待つ
    await assert.rejects(run({ 1: [PON, PASS], 2: [RON, PASS], 3: [PASS] }, async s => { if (s === 2) throw new RangeError("x"); return PASS; }), RangeError);
    delete players[1].cancel; cancelled.length = 0;      // 知らせ（cancel）を受け取れない打ち手は、ロンが出ても待つ
    [out, dt] = await run({ 1: [PON, PASS], 2: [RON, PASS], 3: [PASS] }, async s => { if (s === 1) { await sleep(150); return PON; } return RON; });
    assert.deepStrictEqual(out, [[1, PON], [2, RON]]); assert.ok(dt >= 140); assert.deepStrictEqual(cancelled, []);
    assert.throws(() => NM.ruleset.validate(Object.assign(JSON.parse(JSON.stringify(B.rulesets.find(r => r.name === "tenhou-3p"))), { id: undefined, wall_rules: { deal: "N_each_then_1_to_dealer", dead_wall: 10, dora_indicator: [0], ura_indicator: [1], rinshan: [8, 9, 6, 7, 4, 5, 2, 3], rinshan_reserved: true, kan_dora: [-2, -4, -6, -8], kan_ura: [-1, -3, -5, -7] } })), /負の位置は書けない/);
    // 取り分ける牌山（rinshan_reserved）で、カンドラの位置が負：1.x のルールは対局を始めない。2.0 は kan_shrink があれば始める
    const b3 = B.rulesets.find(r => r.name === "tenhou-3p"), t3 = B.tilesets.find(x => x.id === b3.tileset.id);
    const bad = JSON.parse(JSON.stringify(b3)); delete bad.id;
    Object.assign(bad.wall_rules, { dead_wall: 10, dora_indicator: [0], ura_indicator: [1], rinshan: [8, 9, 6, 7, 4, 5, 2, 3], rinshan_reserved: true, kan_dora: [-2, -4, -6, -8], kan_ura: [-1, -3, -5, -7] });
    assert.throws(() => new G.recorder.Recorder(bad, t3), /rinshan_reserved: true のとき、kan_dora・kan_ura に負の位置は書けない/);
    new G.recorder.Recorder(b3, t3);
    return "ok";
  });

  console.log(`${n} tests OK`);
})().catch(e => { console.error(e); process.exit(1); });
