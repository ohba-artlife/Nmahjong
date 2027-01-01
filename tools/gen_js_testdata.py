"""JS 版（4 層・5 層）の試験データを作る：js/testdata/games.jsonl と js/testdata/selfplay.json。
Python 実装の結果（和了の状況・役と符・局面・合法手・検証の注意・評価の id・同梱の打ち手同士の対局の id）を書き出し、
js/test_game.js が JS 実装の結果と突き合わせる。tests/data/corpus の対局（N 枚麻雀の先頭 20 と、13 枚麻雀の四麻・三麻の 2）と、山を組んだ対局（国士無双の槍槓、包、途中流局 など）を使う。
ruleset 2.0 のぶん（js/testdata/v2.json と games2.jsonl）は v2_data() が作る。`--v2` を付けると、2.0 のぶんだけを作り直す。"""
import copy
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from nmahjong import bots as B, dealer as D, evaluate as EV, gateway as GW, judge as J, observe as O, record as REC, ruleset as R, scoring as S, tileset as TS, wall as W  # noqa: E402
sys.path.insert(0, os.path.join(ROOT, "tests"))
from corpus import nm_games, rob_ankan_game, sp_games  # noqa: E402
from scripted import SCENARIOS, scenario_game  # noqa: E402

from nmahjong import ruleset2 as R2  # noqa: E402

OUT = os.path.join(ROOT, "js", "testdata")
os.makedirs(OUT, exist_ok=True)


def dump_game(rec, walls, rs, ts, pick=None, head=None, rounds=None):
    """1 対局ぶんの突き合わせデータ：和了の状況・役と符、局面・合法手・実際の行動、検証の注意、評価の id。
    局面と合法手は、最初の局の全部の判断点。pick(局, 局面, 合法手) を渡すと、最初の局は先頭の head 個と pick が真の判断点だけにし、
    rounds 局目まで（省くと全部の局）の pick が真の判断点を足す（データを小さくするため）。"""
    wm = {w["id"]: w for w in walls}
    M = R.normalize(rs)["players"]
    judged, legal = [], []
    for rnd in rec["rounds"]:
        for i, e in enumerate(rnd["events"]):
            if e["t"] == "win":
                ctx = J.win_context(rec, rnd["index"], i, rs, ts, wm)
                judged.append([rnd["index"], i, ctx, J.judge(rs, ts, ctx)])
    for k, rnd in enumerate(rec["rounds"][:rounds] if pick else rec["rounds"][:1]):
        for at in range(len(rnd["events"])):
            for seat in range(M):
                ph = O.phase_of(rnd["events"], at, seat)
                if ph is None:
                    continue
                obs = O.observe(rec, rnd["index"], at, seat, rs, ts, wm)
                for p in (("A", "B") if ph == "A" else (ph,)):
                    acts = O.legal_actions(rs, ts, obs, p)
                    if (k == 0 and (pick is None or len(legal) < head)) or (pick and pick(rnd, obs, acts)):
                        legal.append([rnd["index"], at, seat, p, obs, acts, O.actual_action(rec, rnd["index"], at, seat, p)])
    return {"rs": rs["name"], "rso": rs, "tso": ts, "rec": rec, "walls": walls, "judged": judged, "legal": legal,
            "warns": REC.validate(rec, rs, ts, wm), "ann": EV.annotate(rec, rs, ts, wm)["id"]}


def _hana_table():
    import scripted

    class HanaTable(scripted.Table):
        """山を組んだ局の卓に、「最後のツモの手番まで待つ」（wait_last）を足したもの。"""
        def _decide(self, d, todo, seat, phase, at):
            q = todo.get(seat) or []
            if q and q[0][0] == "wait_last":
                rnd = d.rc.rec["rounds"][-1]
                if phase != "A" or O.observe(d.rc.rec, rnd["index"], at, seat, self.rs, self.ts, d.walls)["remaining"] != 0:
                    return super()._decide(d, {}, seat, phase, at)
                q.pop(0)
            return super()._decide(d, todo, seat, phase, at)
    return scripted, HanaTable


def v2_data():
    """ruleset 2.0 のぶん：js/testdata/v2.json（ルールと「対局を動かす形」、従わない設定、点数・待ち、同梱の打ち手同士の対局の id）と
    js/testdata/games2.jsonl（2.0 のルールで Python の進行役が打った対局）。
    ルールは、花牌入りの三人打ち（同梱に無いので、ルールと牌表をデータの中に入れる）と、同梱の 2.0 のルール。"""
    path = os.path.join(OUT, "v2.json")
    hana_dir = os.path.join(ROOT, "internal", "v2")
    if os.path.isdir(hana_dir):
        with open(os.path.join(hana_dir, "zoo-3p-hana.ruleset.json"), encoding="utf-8") as fh:
            hana = json.load(fh)
        hana_ts = TS.find(id=hana["tileset"]["id"], search_dirs=(hana_dir,))
    else:                                # 元のファイルが無い版では、いまの試験データに入っているものを使う
        with open(path, encoding="utf-8") as fh:
            old = json.load(fh)
        hana = next(r["rs"] for r in old["rules"] if r["rs"]["name"] == "zoo-3p-hana")
        hana_ts = old["tilesets"][0]
    scripted, HanaTable = _hana_table()
    b2 = {rs["name"]: rs for rs in R2.bundled2()}
    rules = [{"rs": rs, "norm": R.normalize(rs), "unsupported": D.unsupported(rs)} for rs in list(b2.values()) + [hana]]

    # 進行役が従わない設定の知らせ：2.0 の設定を足したルール（id は付け直す）
    def variant(base, **gr):
        v = copy.deepcopy(base)
        for k, x in gr.items():
            v["game_rules"][k] = dict(v["game_rules"].get(k) or {}, **x)
        return R.finalize(v)
    hana_loose = variant(hana, nuki={"forbid_keep": False})
    t4 = b2["tenhou-4p-hanchan-red"]
    variants = [variant(t4, dora={"spread": "same_number"}), variant(t4, dora={"cycle": "full", "rule": {"ura": "same"}}),
                variant(t4, dora={"cycle": "tileset", "spread": "none", "rule": {"kan": "next"}}),
                variant(t4, furiten={"same_turn": "none", "riichi": "forbidden", "tsumo": {"river": False}}),
                variant(t4, furiten={"riichi": "forbidden", "tsumo": {"river": True}}),
                variant(t4, claims={"precedence": "first_declared_all"}), variant(t4, claims={"precedence": "by_kind", "audible": "not_required"}),
                variant(t4, marks={"red": {"effects": ["dora", "visible"], "visible_where": ["hand"]}}),
                variant(hana, dora={"spread": "honors_if_honor"}, claims={"audible": "required"}),
                variant(t4, flow=dict(t4["game_rules"]["flow"], open_riichi={"enabled": True}), furiten={"riichi": "open_only"}),
                R.finalize(dict(t4, extensions={"org.example.must": {"required": True}, "org.example.may": {"required": False}})),
                R.finalize(dict(hana, manners={"items": ["audible_declaration", "call_sequence", "six_per_row"]})),
                variant(t4, flow=dict(t4["game_rules"]["flow"], dealer_pass={"kind": "optional", "from_honba": 5, "honba": "clear"})),     # 親流し
                b2["kenko"],                    # 時間制限のあるルール。時間が来たらその局で終わる（then が 0・0）ので、知らせは出ない
                R.finalize(dict(b2["kenko"], timing={"game": dict(b2["kenko"]["timing"]["game"], then="stop_now")})),
                R.finalize(dict(b2["kenko"], timing={"game": dict(b2["kenko"]["timing"]["game"], then={"during_hand": 1, "between_hands": 0})}))]
    unsup = [{"rs": v, "norm": R.normalize(v), "unsupported": D.unsupported(v)} for v in variants]
    assert sum(1 for u in unsup if u["unsupported"]) >= 10 and not D.unsupported(b2["kenko"]), [u["unsupported"] for u in unsup]
    assert [r["rs"]["name"] for r in rules if r["unsupported"]] == ["akagi"]          # 同梱の 2.0 のルールと花牌の三人打ちで、知らせが出るのは、見える牌を使う akagi だけ
    assert any("manners" in u["norm"]["v2"] for u in unsup)

    # 点数（固定の符）と、4 枚使いの七対子の和了形・待ち
    cases = {"points": [], "waits": []}
    z = b2["zoo-3p"]
    for rs in (hana, z, variant(z, scoring={"fixed_fu": 40})):
        sc = R.normalize(rs)["game_rules"]["scoring"]
        for han in range(1, 14):
            for dealer in (False, True):
                for tsumo in (False, True):
                    cases["points"].append({"sc": sc, "args": [0, han, 0, dealer, tsumo], "base": S.base_points(0, han, 0, sc), "want": list(S.total_points(0, han, 0, dealer, tsumo, 3, sc))})
    ts = TS.find(name="mpsz")
    by = {}
    for i, t in enumerate(ts["tiles"]):
        by.setdefault(t["kind"], []).append(i)

    def tiles(text):
        kl = [text[i:i + 2] if text[i].isdigit() else text[i] for i in range(len(text)) if not text[i] in "mps"]
        cnt, hand = {}, []
        for k in kl:
            hand.append(by[k][cnt.get(k, 0)])
            cnt[k] = cnt.get(k, 0) + 1
        return hand
    for text in ("1m1m1m1m2m2m3m3m5p5p7s7sE", "1m1m1m1m2m2m2m2m5p5p7s7sE", "1m1m2m2m3m3m5p5p7s7sEEN", "1m1m1m1m2m2m3m3m4m4m5m5m6m", "EEEESSSSWWWWN", "1m1m1m1m2m2m3m3m5p5p7s7s9s"):
        hand = tiles(text)
        for four in (False, True):
            ws = sorted(O.waits(ts, hand, 0, 13, four))
            cases["waits"].append({"hand": hand, "four": four, "waits": ws, "tenpai_waits": sorted(O.tenpai_waits(ts, hand, 0, 13, four)),
                                   "complete": {k: O.is_complete(ts, hand + [by[k][3]], 0, 13, four) for k in ("E", "N", "6m", "9s")}})

    # 対局：Python の進行役と同梱の打ち手が、2.0 のルールで打つ。games＝局面・判定まで突き合わせる対局、selfplay＝同じ種で同じ対局（id）になるか
    def bot_of(bot, seed):
        if bot == "caller":
            return lambda s: B.make_caller(f"{seed}/seat{s}")
        if bot == "eager":                     # 必ず立直・和了・抜き・カンをする
            return lambda s: B.make_caller(f"{seed}/seat{s}", {"hora": 1.0, "reach": 1.0, "nukidora": 1.0, "ankan": 1.0, "kakan": 1.0, "daiminkan": 1.0})
        if bot == "kanner":                    # 和了を見送ってカンと抜きを重ねる（山の終わり・カンで山が減る所を踏む）
            return lambda s: B.make_caller(f"{seed}/seat{s}", {"hora": 0.2, "reach": 0.5, "nukidora": 1.0, "ankan": 1.0, "kakan": 1.0, "daiminkan": 1.0, "pon": 0.6}, collect=True)
        if bot == "collector":
            return lambda s: B.make_collector(f"{seed}/seat{s}")
        return lambda s: B.BOTS["simple"]

    def play(rs, ts, bot, seed, sim=False):
        M = R.normalize(rs)["players"]
        pick = bot_of(bot, seed)
        d = D.Dealer(rs, ts, players={s: GW.FunctionPlayer(pick(s), wants_events=False) for s in range(M)}, simultaneous=sim)
        rec = d.play(lambda k, st: W.build(ts, f"{seed}-{k}"))
        return rec, d

    feat = {}

    def count(name, n=1):
        feat[name] = feat.get(name, 0) + n

    def interesting(rnd, obs, acts):           # 2 局目からは、山の終わりと、宣言・カン・抜き・和了ができる判断点だけ
        return obs["remaining"] <= 1 or any(a["type"] not in ("discard", "pass", "pon", "chi") for a in acts)

    def features(rs, rec, judged):             # どの設定を踏んだかを数える（報告用）
        norm = R.normalize(rs)
        sc = norm["game_rules"]["scoring"]
        for _, _, ctx, res in judged:
            names = [y["name"] for y in res.get("yaku", [])]
            for nm in ("yakuhai_common", "rinshan", "haitei", "ippatsu", "double_riichi", "nuki_dora", "dora", "ura_dora"):
                if nm in names:
                    count("役 " + nm)
            if res.get("form") == "chiitoi" and len(set(O.kind_of(hana_ts if rs is hana else TS.find(id=rs["tileset"]["id"]), t) for t in ctx["hand"])) < 7:
                count("4 枚使いの七対子の和了")
            if ctx["honba"] and "honba" in sc:
                count("本場のある和了（scoring.honba）")
            if not sc["fu"]["enabled"] and sc.get("fixed_fu", 20) != 20:
                count("固定の符（20 以外）の和了")
        for rnd in rec["rounds"]:
            for e in rnd["events"]:
                if e["t"] == "kan" and norm["wall_rules"].get("kan_shrink"):
                    count("カンで山が減る（kan_shrink）")
                if e["t"] == "nuki":
                    count("抜き")

    # 山を組んだ局（花牌入りの三人打ち）：打ち手同士の対局では出にくい場面
    def hana_table(rs):
        find = scripted.TS.find
        scripted.TS.find = lambda **kw: hana_ts            # 同梱に無い牌表を、試験用の卓に渡す
        try:
            return HanaTable(rs)
        finally:
            scripted.TS.find = find
    # 手で組む対局は、打ち手の答えを合法手と照らさない卓で作る。組んでいない席が花牌を持ったまま進むので、
    # 「抜く牌は捨てられない」（nuki.forbid_keep）を外したルールで作る（その設定は、打ち手同士の対局と、打てる手の例で突き合わせる）
    tb = hana_table(hana_loose)
    fast = bool(os.environ.get("NM_V2_FAST"))              # 手で作る例だけを確かめる（対局は打たず、ファイルも書かない）

    def build(spec, swaps):
        order = list(tb.wall(**spec)["order"])
        for pos, kind in swaps.items():              # 花牌は牌の書き方に無いので、置いた牌と入れ替える
            t = next(x for x in tb.by[kind] if order.index(x) not in swaps)
            j = order.index(t)
            order[pos], order[j] = order[j], order[pos]
        return W.build_observed(hana_ts, order)

    def scenarios():
        N, wr = tb.N, tb.norm["wall_rules"]
        dora_pos = len(hana_ts["tiles"]) - wr["dead_wall"] + wr["dora_indicator"][0]
        tenpai = "123p 456p 789p 11s 2s"       # 1 枚足りない形（花牌か 3s を足す）
        todo = [
            # 4 枚使いの七対子：立直（待ちは 5s だけ）して、ロン
            ("v2-chiitoi4", dict(oya=0, hands={0: "1111m 99m 11p 22p 33p 5s"}, draws="7s 5s"), {}, {0: [("riichi", "7s"), ("ron", None)]}, "chiitoitsu"),
            # 最後のツモの手番で抜き、補充の牌でツモ和了：嶺上開花ではなく海底
            ("v2-last-nuki", dict(oya=0, hands={2: tenpai + " C"}, haitei="3s", rinshan="4s"), {2 * N + 12: "ex"},
             {2: [("wait_last", None), ("nuki", None), ("tsumo", None)]}, "haitei"),
            # 第 1 ツモで抜いてから立直：ダブル立直と一発が消えない。ドラ表示牌が花牌なら、抜いた花牌がドラ
            ("v2-nuki-double-riichi", dict(oya=0, hands={0: tenpai + " C"}, draws="3s 4s", rinshan="E", dora="F"), {12: "ex", dora_pos: "ex"},
             {0: [("nuki", None), ("riichi", "E"), ("ron", None)]}, "double_riichi ippatsu dora nuki_dora"),
            # 同巡に見送った牌が待ちにあっても、立直できる（自分が切れば消える）
            ("v2-riichi-after-pass", dict(oya=0, hands={1: tenpai + " 3s"}, draws="4s E 1s"), {}, {1: [("skip", None), ("riichi", "E"), ("ron", None)]}, "double_riichi"),
            # 立直の牌そのものが待ちに入る時は、その牌では立直できない（フリテン立直なしのルール）。和了を見送ると、立直の候補は出ない
            ("v2-riichi-own-tile", dict(oya=0, hands={0: tenpai + " 3s"}, draws="1s"), {}, {0: [("skip", None)]}, None),
            # 常に役牌の風牌（yaku.common_winds の北）の刻子：自風・場風でなくても役
            # 子の第 1 ツモで抜き、補充の牌でツモ和了：抜きの補充はツモに数えないので、地和
            ("v2-nuki-chiihou", dict(oya=0, hands={1: tenpai + " C"}, draws="E 3s", rinshan="4s"), {N + 12: "ex"}, {1: [("nuki", None), ("tsumo", None)]}, "chiihou"),
            # 花牌（エクストラの牌）はポン・カンできないので、花牌のポンのある対局は作らない（判定そのものは、下の「役と符」の例で突き合わせる）
            ("v2-common-wind", dict(oya=0, hands={1: "NNN 123p 456p 78p 22s"}, draws="E 9s 1m 9p"), {}, {1: [("ron", None)]}, "yakuhai_common"),
        ]
        for name, spec, swaps, script, want in todo:
            rec, walls = tb.game(build(spec, swaps), script, name)
            assert not tb.left, (name, tb.left)
            wins = (rec["rounds"][0]["result"].get("wins") or [{}])
            names = [y["name"] for y in wins[0].get("yaku", [])]
            assert all(w in names for w in (want or "").split()) and "rinshan" not in names, (name, names)
            if want is None:
                at = next(i for i, e in enumerate(rec["rounds"][0]["events"]) if e["t"] == "draw")
                acts = O.legal_actions(hana_loose, hana_ts, O.observe(rec, 0, at, 0, hana_loose, hana_ts, {w["id"]: w for w in walls}), "A")
                assert [a["type"] for a in acts] == ["tsumo", "pass"], acts      # 1s・2s・3s のどれを切っても、切った牌が待ちに入る
            yield name, rec, walls

    plan = [(hana, hana_ts, "eager", 1), (hana, hana_ts, "kanner", 1),
            (b2["tenhou-4p-hanchan-red"], None, "caller", 1), (b2["zoo-3p"], None, "eager", 1), (b2["kansai-3p"], None, "caller", 1)]
    seen = {"scenarios": 0, "games": 0, "rounds": 0, "wins": 0, "points": 0}
    wall_checks = []
    with open(os.devnull if fast else os.path.join(OUT, "games2.jsonl"), "w", encoding="utf-8") as f:
        for name, rec, walls in ([] if fast else scenarios()):
            g = dump_game(rec, walls, hana_loose, hana_ts, interesting, head=30, rounds=1)
            f.write(json.dumps(dict(g, scenario=name), ensure_ascii=False, separators=(",", ":")) + "\n")
            seen["scenarios"] += 1
            features(hana, rec, g["judged"])
            seen["wins"] += len(g["judged"])
            seen["points"] += len(g["legal"])
        for rs, ts, bot, n in ([] if fast else plan):
            ts = ts or TS.find(id=rs["tileset"]["id"])
            for i in range(n):
                rec, d = play(rs, ts, bot, f"v2-{rs['name']}-{bot}-{i}")
                g = dump_game(rec, list(d.walls.values()), rs, ts, interesting, head=30, rounds=None if rs is hana else 2)
                f.write(json.dumps(g, ensure_ascii=False, separators=(",", ":")) + "\n")
                seen["games"] += 1
                seen["rounds"] += len(rec["rounds"])
                seen["wins"] += len(g["judged"])
                seen["points"] += len(g["legal"])
                features(rs, rec, g["judged"])
                if rs is hana and bot == "kanner":
                    # 記録の牌山の照合（X5）：カンで山が減る枚数（kan_shrink）を大きくしたルールで同じ対局を検証すると、山を引き切った所が出る
                    big = copy.deepcopy(hana)
                    big["wall_rules"]["kan_shrink"] = 12
                    try:
                        REC.validate(rec, big, hana_ts, d.walls)
                        raise AssertionError("kan_shrink を大きくしても、牌山の照合で止まらない")
                    except R.ValidationError as e:
                        lines = [x for x in str(e).split("; ") if "X5" in x or "消費枚数" in x]
                    assert lines, str(e)
                    wall_checks.append({"game": seen["scenarios"] + seen["games"] - 1, "rs": big, "errors": lines})
    # 山を組んだ 1 局を、2 本場から進める（1 本場の内訳 scoring.honba：包のロン、流し満貫）。答えを全部写し取り、JS の進行役に同じ判断で進めさせる
    rounds = []
    yao = ["E", "S", "W", "N", "P", "F", "C", "1m", "9m", "1p", "9p", "1s", "9s"]
    mid = [f"{n}{c}" for c in "ps" for n in range(2, 9)]
    nagashi = " ".join(yao[(i // 3) % 13] if i % 3 == 0 else mid[(i - i // 3 - 1) % 14] for i in range(63))      # 親のツモだけが全部么九牌
    pao_hands = {0: "C 468p 468s 999p 1m 22p", 1: "PP FF CC 11p 34p 6s 9s 9m", 2: "P F 1m 9m 9m 57p 579s 1s 1s 1p"}
    pao_script = {0: [("discard", "C")], 2: [("discard", "P"), ("discard", "F")],
                  1: [("pon", "C"), ("discard", "9s"), ("pon", "P"), ("discard", "6s"), ("pon", "F"), ("discard", "9m"), ("ron", None)]}
    # 流し満貫を和了として扱うルールの本場（scoring.honba）
    nagashi_win = variant(hana, nagashi_mangan={"as": "win"})
    # 四人打ちに、一発などを消さない抜き（北）を足したルール：第 1 巡に抜きがあっても、四風連打は成立する
    nuki4 = variant(t4, nuki={"enabled": True, "tiles": ["N"], "breaks_first_turn": False})
    winds4 = {0: "N E 123456789m 19p", 1: "E 123456789p 123s", 2: "E 123456789s 147m", 3: "E 258m 258p 258s 369s"}
    winds_script = {0: [("nuki", "N"), ("discard", "E")], 1: [("discard", "E")], 2: [("discard", "E")], 3: [("discard", "E")]}
    for name, table, spec, script, want in (
            ("v2-honba-nagashi", tb, dict(oya=0, hands={}, draws=nagashi), {}, "nagashi"),
            ("v2-honba-nagashi-win", hana_table(nagashi_win), dict(oya=0, hands={}, draws=nagashi), {}, "nagashi"),
            ("v2-honba-pao-ron", tb, dict(oya=0, hands=pao_hands, draws="8s 8s 8s 7s 5p"), pao_script, "daisangen"),
            ("v2-four-winds-after-nuki", scripted.Table(nuki4), dict(oya=0, hands=winds4), winds_script, "four_winds")):
        answers = []
        inner = table._decide

        def deciding(d, todo, seat, phase, at):
            a = inner(d, todo, seat, phase, at)
            answers.append(a)
            return a
        table._decide = deciding
        try:
            st = {"honba": 2, "kyotaku": 1}
            r, info, rnd, d = table.play(table.wall(**spec), script, st)
        finally:
            del table._decide
        assert not table.left and want in json.dumps([r, info]), (name, table.left, r, info)
        state = dict({"bakaze": "E", "kyoku": 1, "oya": 0, "scores": [table.norm["settlement"]["start_points"]] * table.M}, **st)
        nxt, why = d.next_state(state, r, info, 0)
        rounds.append({"name": name, "rso": table.rs, "wall": d.rc._wall, "state": state, "answers": answers, "result": r, "info": info, "next": nxt, "why": why})

    # 打てる手：カンで山が減るルール（kan_shrink）と最後のツモでの抜きの、残りの枚数・カンの数・抜いた数ごとの一覧（局面を手で作る）
    def ids(kinds_):
        used, out = set(), []
        for k in kinds_:
            t = next(i for i, x in enumerate(hana_ts["tiles"]) if x["kind"] == k and i not in used)
            used.add(t)
            out.append(t)
        return out
    hand = ids(["1p"] * 4 + ["4p", "5p", "6p", "7p", "8p", "9p", "1s", "1s", "2s", "ex"])
    base = {"seat": 2, "round": 0, "at": 10, "phase": "A", "state": {"bakaze": "E", "kyoku": 1, "honba": 0, "kyotaku": 0, "oya": 0, "scores": [35000] * 3},
            "hand": sorted(hand), "melds": [[], [], []], "discards": [[], [], []], "discard_flags": [[], [], []], "riichi": [False] * 3, "nuki": [[], [], []],
            "dora_indicators": [], "remaining": 10, "kans": 0, "drawn": hand[13], "last_discard": None, "just_called": None, "just_called_tiles": None,
            "just_called_tile": None, "first_turn": False, "ended": False, "passed": [], "passed_riichi": []}
    no_last = variant(hana, nuki={"on_last_draw": False})
    grid = []
    for rs in (hana, no_last):
        for remaining in (0, 1, 2, 3):
            for kans in (0, 1, 4):
                for nn in (0, 4, 7, 8):
                    a = copy.deepcopy(base)
                    a.update(remaining=remaining, kans=kans, nuki=[[hand[13]] * nn, [], []])
                    c = copy.deepcopy(a)
                    c.update(phase="C", hand=sorted(hand[1:13]), drawn=None, last_discard={"who": 1, "tile": hand[0]})
                    for obs in (a, c):
                        grid.append({"rs": rs["name"] + ("" if rs is hana else "-no-last"), "obs": obs, "legal": O.legal_actions(rs, hana_ts, obs, obs["phase"])})
    assert len({json.dumps(g["legal"]) for g in grid}) >= 3
    # 4 枚使いの七対子の待ちが効く所：立直後の暗槓（待ちが変わるのでできない）、何にでも使える牌のツモ、槍槓
    quad = ids(["E"] * 3 + ["2p", "2p", "3p", "3p", "4p", "4p", "5s", "5s", "6s", "6s", "E", "P"])       # 13 枚＋東の 4 枚目＋白
    wild = copy.deepcopy(hana)
    wild["game_rules"]["mark_overrides"] = list(wild["game_rules"].get("mark_overrides") or []) + [{"tile_id": quad[14], "effects": ["almighty"], "when": {"how": "tsumo"}}]
    wild = R.finalize(wild)
    kan_obs = copy.deepcopy(base)
    kan_obs.update(hand=sorted(quad[:14]), drawn=quad[13], riichi=[False, False, True])
    wild_obs = copy.deepcopy(base)
    wild_obs.update(hand=sorted(quad[:11] + [quad[13], quad[12], quad[14]]), drawn=quad[14])      # 東 4・対子 4 つ・6s 1 枚＋白（何にでも使える）
    for key, rs, obs in (("zoo-3p-hana", hana, kan_obs), ("zoo-3p-hana-wild", wild, wild_obs), ("zoo-3p-hana", hana, wild_obs)):
        grid.append({"rs": key, "obs": obs, "legal": O.legal_actions(rs, hana_ts, obs, "A")})
    assert [[a["type"] for a in g["legal"]] for g in grid[-3:-2]] == [["tsumo", "pass"]] and \
        [any(a["type"] == "tsumo" for a in g["legal"]) for g in grid[-2:]] == [True, False], [g["legal"] for g in grid[-3:]]
    cases["legal"] = {"rules": {"zoo-3p-hana": hana, "zoo-3p-hana-no-last": no_last, "zoo-3p-hana-wild": wild}, "grid": grid}
    rob_obs = copy.deepcopy(base)
    rob_obs.update(phase="C", hand=sorted(quad[:13]), drawn=None)
    cases["rob"] = [{"rs": hana, "obs": rob_obs, "kind": kind, "tile": quad[i], "want": O.can_rob(R.normalize(hana), hana_ts, rob_obs, kind, quad[i])}
                    for kind in ("kakan", "nuki", "ankan") for i in (13, 14)]
    assert [c["want"] for c in cases["rob"]][:2] == [True, False]

    # 役と符：常に役牌の風牌（yaku.common_winds）の雀頭の符・刻子の役。和了の状況を手で作る
    cw = variant(t4, yaku={"common_winds": ["N", "W"]})
    ts4 = TS.find(id=t4["tileset"]["id"])
    plain = {}
    for i, t in enumerate(ts4["tiles"]):
        if t.get("mark") is None:
            plain.setdefault(t["kind"], []).append(i)

    def ctx_of(text, seat_wind, tsumo):
        used, h = {}, []
        for k in scripted.kinds(text):
            h.append(plain[k][used.get(k, 0)])
            used[k] = used.get(k, 0) + 1
        return {"who": 1, "from": 1 if tsumo else 0, "tile": h[-1], "tsumo": tsumo, "hand": h, "melds": [], "seat_wind": seat_wind, "round_wind": "E",
                "riichi": False, "double_riichi": False, "ippatsu": False, "open_riichi": False, "open_riichi_deal_in": False, "rinshan": False, "chankan": False,
                "haitei": False, "houtei": False, "tenhou": False, "chiihou": False, "renhou": False, "nuki": [], "honba": 0, "dora_indicators": [], "ura_indicators": []}
    jc = []
    for text in ("123m 456m 789p 23s NN 4s", "123m 456m 78p 22s NNN 9p", "123m 456m 789p 234s N N", "NNN SSS 123m 456m 9p 9p", "123m 456m 789p 23s WW 4s",
                 "NNN WWW 123m 456m 9p 9p", "NNN WWW SSS 123m 9p 9p", "NNN WW 123m 456m 78p 9p"):
        for seat_wind in ("S", "N"):
            for tsumo in (False, True):
                for key, rs in (("common", cw), ("plain", t4)):
                    ctx = ctx_of(text, seat_wind, tsumo)
                    jc.append({"rs": key, "ctx": ctx, "res": J.judge(rs, ts4, ctx)})
    assert any(y == {"name": "yakuhai_common", "han": 2} for c in jc for y in c["res"].get("yaku", []))        # 2 種類とも刻子なら 2 翻
    cases["judge"] = [{"rules": {"common": cw, "plain": t4}, "tso": ts4, "cases": jc}]
    # 抜かずに持っている抜く牌をドラに数えるか（nuki.dora_in_hand：none／hand／all）。北の暗刻・北のポン・北を抜いて表示牌が西
    t3 = b2["tenhou-3p"]
    ts3 = TS.find(id=t3["tileset"]["id"])
    dih = {"none": t3, "hand": variant(t3, nuki={"dora_in_hand": "hand"}), "all": variant(t3, nuki={"dora_in_hand": "all"})}
    pool3 = {}
    for i, t in enumerate(ts3["tiles"]):
        if t.get("mark") is None:
            pool3.setdefault(t["kind"], []).append(i)

    def ctx3(text, pon=(), nuki=(), ind=(), seat_wind="S", riichi=True):
        used = {}

        def take(k):
            used[k] = used.get(k, 0) + 1
            return pool3[k][used[k] - 1]
        melds = [{"kind": "pon", "tiles": [take(k) for k in pon], "from": 0}] if pon else []
        nk = [take(k) for k in nuki]
        di = [take(k) for k in ind]
        h = [take(k) for k in scripted.kinds(text)]
        return {"who": 1, "from": 1, "tile": h[-1], "tsumo": True, "hand": h, "melds": melds, "seat_wind": seat_wind, "round_wind": "E",
                "riichi": riichi, "double_riichi": False, "ippatsu": False, "open_riichi": False, "open_riichi_deal_in": False, "rinshan": False, "chankan": False,
                "haitei": False, "houtei": False, "tenhou": False, "chiihou": False, "renhou": False, "nuki": nk, "honba": 0, "dora_indicators": di, "ura_indicators": []}
    dc = []
    for key, rs in dih.items():
        for ctx in (ctx3("NNN 123p 456p 789s 55s"), ctx3("123p 456p 789s 55s", pon=("N", "N", "N"), seat_wind="N", riichi=False),
                    ctx3("123p 456p 789s 123s 55s", nuki=("N",), ind=("W",)), ctx3("NNN 123p 456p 789s 55s", nuki=("N",), ind=("W",))):
            dc.append({"rs": key, "ctx": ctx, "res": J.judge(rs, ts3, ctx)})
    nd = [sum(y.get("han", 0) for y in c["res"].get("yaku", []) if y["name"] == "nuki_dora") for c in dc]
    assert nd == [0, 0, 1, 1, 3, 0, 1, 4, 3, 3, 1, 4], nd
    cases["judge"].append({"rules": dih, "tso": ts3, "cases": dc})
    # 花牌のポン・暗槓のある和了（エクストラの牌の面子）と、固定の符（30）が判定の結果の fu に入ること
    ex = [i for i, t in enumerate(hana_ts["tiles"]) if t["kind"] == "ex"]
    hc = []
    for kinds_, meld in ((["1p", "2p", "3p", "4p", "5p", "6p", "7p", "8p", "9p", "1s", "1s"], {"kind": "pon", "tiles": ex[:3]}),
                         (["1p", "2p", "3p", "4p", "5p", "6p", "7p", "8p", "9p", "1s", "1s"], {"kind": "ankan", "tiles": ex[:4]}),
                         (["1p", "1p", "1p", "9p", "9p", "9p", "1s", "1s", "1s", "N", "N"], {"kind": "minkan", "tiles": ex[:4]})):
        for tsumo in (False, True):
            h = ids(kinds_)
            ctx = dict(ctx_of("1m", "S", tsumo), hand=h, tile=h[-1], melds=[meld])
            hc.append({"rs": "hana", "ctx": ctx, "res": J.judge(hana, hana_ts, ctx)})
    assert all(c["res"]["ok"] and c["res"]["fu"] == 30 for c in hc), hc
    cases["judge"].append({"rules": {"hana": hana}, "tso": hana_ts, "cases": hc})
    # 完全先付け＋4 枚使いの七対子：七対子でしか和了れない待ち（9p）に役が無いルールでは、役のある待ち（7p）でも和了れない
    ks = copy.deepcopy(b2["kansai-3p"])
    ks["game_rules"]["yaku"]["overrides"] = dict({k: v for k, v in (ks["game_rules"]["yaku"].get("overrides") or {}).items() if k not in ("daisharin", "shousharin")}, chiitoitsu=False)
    ks = R.finalize(ks)
    tsk = TS.find(id=ks["tileset"]["id"])
    plain = {}
    for i, t in enumerate(tsk["tiles"]):
        if t.get("mark") is None:
            plain.setdefault(t["kind"], []).append(i)
    kc = [{"rs": key, "ctx": ctx, "res": J.judge(rs, tsk, ctx)} for key, rs in (("no-chiitoi", ks), ("kansai", b2["kansai-3p"]))
          for ctx in (ctx_of("11223344p 8888p 9p 7p", "S", False), ctx_of("11223344p 8888p 9p 9p", "S", False))]
    assert "完全先付け" in kc[0]["res"].get("reason", "") and kc[2]["res"]["ok"], kc
    cases["judge"].append({"rules": {"no-chiitoi": ks, "kansai": b2["kansai-3p"]}, "tso": tsk, "cases": kc})
    n_judge = sum(len(g["cases"]) for g in cases["judge"])
    if fast:
        print("手で作る例は通った（対局は打っていない。ファイルは書いていない）", len(rounds), len(grid), n_judge)
        return

    sp = []
    plan2 = [(hana, hana_ts, b, i) for b in ("eager", "kanner", "caller", "collector", "simple") for i in range(2)] + \
            [(b2[nm], None, b, 0) for nm in ("tenhou-4p-hanchan-red", "zoo-3p", "kansai-3p", "mleague") for b in ("caller", "eager")]
    for rs, ts, bot, i in plan2:
        ts = ts or TS.find(id=rs["tileset"]["id"])
        seed = f"v2s-{rs['name']}-{bot}-{i}"
        rec, d = play(rs, ts, bot, seed, sim=(i == 1))
        sp.append({"rs": rs["name"], "bot": bot, "seed": seed, "id": rec["id"], "rounds": len(rec["rounds"]), "final": rec["final"], "end": d.log[-1]})
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"tilesets": [hana_ts], "rules": rules, "unsupported": unsup, "cases": cases, "rounds": rounds, "wall_checks": wall_checks, "selfplay": sp, "seen": dict(seen, features=feat)},
                  f, ensure_ascii=False, separators=(",", ":"))
    print(f"v2.json（ルール {len(rules)}、従わない設定 {len(unsup)}、点数 {len(cases['points'])}、待ち {len(cases['waits'])}、打てる手 {len(grid)}、役と符 {n_judge}、槍槓 {len(cases['rob'])}、牌山の照合 {len(wall_checks)}、"
          f"本場つきの局 {len(rounds)}、selfplay {len(sp)}）、"
          f"games2.jsonl（山を組んだ対局 {seen['scenarios']}、打ち手同士の対局 {seen['games']}（{seen['rounds']} 局）、和了 {seen['wins']}、判断点 {seen['points']}）")
    print("踏んだ設定：", json.dumps(feat, ensure_ascii=False))


if "--v2" in sys.argv:
    v2_data()
    sys.exit(0)


def games():
    for g in nm_games()[:20]:          # N 枚麻雀の対局（tests/data/corpus）の先頭 20：4 枚 14・1 枚 6
        yield g
    for g in sp_games():               # 13 枚麻雀の対局（四麻・三麻。チー・ポン・カン・抜きドラ・立直・流局あり）
        yield g
    yield rob_ankan_game("jantama-4p", True)      # 暗槓の牌へのロン（国士無双の槍槓）がある対局
    for name, *_ in SCENARIOS:                       # 山を組んだ対局（包、途中流局、ダブロン、槍槓、抜きのあとの九種 など）
        yield scenario_game(name)[:4]


n = 0
with open(os.path.join(OUT, "games.jsonl"), "w", encoding="utf-8") as f:
    for rec, walls, rs, ts in games():
        f.write(json.dumps(dump_game(rec, walls, rs, ts), ensure_ascii=False, separators=(",", ":")) + "\n")
        n += 1

# 同梱の打ち手同士の対局：Python の進行役が作った対局の id（JS の進行役が同じ種で同じ対局を作ることを確かめる）
sp = []
for name in ("nm-2p-1-mps", "nm-2p-4-mps", "nm-2p-7-mps", "nm-2p-10-mpsz", "nm-2p-13-mpsz", "tenhou-4p-tonpu-red", "tenhou-3p", "toutenkou-3p", "sakae-shibuya", "pocchi-house", "kansai-3p", "mleague", "wareme-de-pon"):
    rs = R.find(name=name)
    ts = TS.find(id=rs["tileset"]["id"])
    M = R.normalize(rs)["players"]
    for bot in ("simple", "tsumogiri", "mix", "caller", "collector", "noten"):
        if bot == "tsumogiri" and not name.startswith("nm-"):
            continue
        if bot == "collector" and name not in ("nm-2p-4-mps", "nm-2p-7-mps", "mleague"):
            continue
        if bot == "noten" and name not in ("mleague", "wareme-de-pon"):   # 聴牌・不聴を選ぶルールで、半分は不聴を宣言する
            continue
        if bot == "caller":
            pick = lambda s: B.make_caller(f"js-{name}/seat{s}")   # noqa: E731
        elif bot == "collector":
            pick = lambda s: B.make_collector(f"js-{name}/seat{s}")   # noqa: E731
        elif bot == "noten":
            pick = lambda s: B.make_caller(f"js-{name}/seat{s}", {"noten": 0.5})   # noqa: E731
        else:
            pick = lambda s: B.BOTS["simple" if (bot == "simple" or (bot == "mix" and s % 2 == 0)) else "tsumogiri"]   # noqa: E731
        d = D.Dealer(rs, ts, players={s: GW.FunctionPlayer(pick(s), wants_events=False) for s in range(M)})
        rec = d.play(lambda k, st: W.build(ts, f"js-{name}-{bot}-{k}"))
        sp.append({"rs": name, "bot": bot, "seed": f"js-{name}-{bot}", "id": rec["id"], "rounds": len(rec["rounds"]), "final": rec["final"], "end": d.log[-1]})
with open(os.path.join(OUT, "selfplay.json"), "w", encoding="utf-8") as f:
    json.dump(sp, f, ensure_ascii=False, indent=1)

# 対局の終わり方・聴牌の数え方：Python の進行役の答え（JS の進行役が同じ答えを出すことを確かめる）
cases = {"next_state": [], "tenpai_waits": []}
SC4 = [[29000, 29000, 29000, 13000], [31000, 29000, 29000, 11000], [25000, 25000, 25000, 25000], [40000, 20000, 20000, 20000],
       [20000, 20000, 20000, 40000], [25000, 40000, 20000, 15000], [0, 50000, 25000, 25000], [-100, 50100, 25000, 25000]]
SC3 = [[39000, 39000, 27000], [41000, 39000, 25000], [35000, 35000, 35000], [25000, 50000, 30000]]
INFOS = [{"kind": "win", "dealer_won": False}, {"kind": "win", "dealer_won": True},
         {"kind": "draw", "reason": "exhaustive", "dealer_tenpai": False, "any_tenpai": True, "nagashi": []},
         {"kind": "draw", "reason": "exhaustive", "dealer_tenpai": True, "any_tenpai": True, "nagashi": []},
         {"kind": "abort", "reason": "four_winds"}]
for name in ("tenhou-4p-hanchan-red", "tenhou-4p-tonpu-red", "tenhou-3p", "jantama-4p", "mleague", "nm-2p-4-mps"):
    rs = R.find(name=name)
    d = D.Dealer(rs, TS.find(id=rs["tileset"]["id"]), decide=lambda *a: None, allow_unsupported=True)
    d._sticks = []
    M = d.M
    start = d.norm["settlement"]["start_points"]
    scores = SC4 if M == 4 else SC3 if M == 3 else [[start, start], [start + 12000, start - 12000], [start - 12000, start + 12000], [-100, 2 * start + 100]]
    for bakaze in ("E", "S", "W"):
        for kyoku in (1, M):
            for sc in scores:
                for info in INFOS:
                    oya = kyoku - 1
                    inf = dict(info)
                    if inf["kind"] == "win":
                        inf["winners"] = [oya if inf["dealer_won"] else (oya + 1) % M]
                    st = {"bakaze": bakaze, "kyoku": kyoku, "honba": 0, "kyotaku": 0, "oya": oya, "scores": sc}
                    nxt, why = d.next_state(st, {"scores": sc}, inf, 0)
                    cases["next_state"].append({"rs": name, "state": st, "info": inf, "next": nxt, "why": why})
ts = TS.find(name="mpsz")
by = {}
for i, t in enumerate(ts["tiles"]):
    by.setdefault(t["kind"], []).append(i)
for text, melds in (("1p2p3p4p5p6p7p8p9p9m9m9m9m", 0), ("1m3m5p5p6s7s8s", 2), ("2m3m9p9p", 3), ("1m1m1m1m2m3m4m5m6m7m8m9m9m", 0), ("1m2m3m4m5m6m7m8m9m1p1p2p3p", 0)):
    kindsl = [text[i:i + 2] for i in range(0, len(text), 2)]
    cnt = {}
    hand = []
    for k in kindsl:
        hand.append(by[k][-1 - cnt.get(k, 0)])
        cnt[k] = cnt.get(k, 0) + 1
    cases["tenpai_waits"].append({"hand": hand, "melds": melds, "waits": sorted(O.waits(ts, hand, melds, 13)), "tenpai_waits": sorted(O.tenpai_waits(ts, hand, melds, 13))})

# ルールで選べる払い方・終わり方（tests/test_rule_options.py）：その試験が進めた局を全部写し取り、JS の進行役に同じ判断で進めさせる
import unittest  # noqa: E402
import scripted  # noqa: E402
import test_rule_options as OPT  # noqa: E402

cases["rounds"] = []
_play = scripted.Table.play


def _logged(self, wall, script, state=None, **kw):
    answers = []
    inner = self._decide

    def deciding(d, todo, seat, phase, at):
        a = inner(d, todo, seat, phase, at)
        answers.append(a)
        return a
    self._decide = deciding
    try:
        r, info, rnd, d = _play(self, wall, script, state, **kw)
    finally:
        del self._decide
    st = {"bakaze": "E", "kyoku": 1, "honba": 0, "kyotaku": 0, "oya": 0, "scores": [self.norm["settlement"]["start_points"]] * self.M}
    st.update(state or {})
    nxt, why = d.next_state(st, r, info, 0)
    cases["rounds"].append({"rso": self.rs, "wall": wall, "state": st, "answers": answers, "result": r, "info": info, "next": nxt, "why": why})
    return r, info, rnd, d


scripted.Table.play = _logged
res = unittest.TextTestRunner(stream=open(os.devnull, "w")).run(unittest.defaultTestLoader.loadTestsFromModule(OPT))
scripted.Table.play = _play
assert res.wasSuccessful() and len(cases["rounds"]) >= 20, (res.failures, res.errors, len(cases["rounds"]))

# 三人打ちのツモの払い・1000 点単位：点数の計算
cases["points"] = []
for mode in ("none", "loss", "add_1000", "marudori", "north_split"):
    for unit in (100, 1000):
        sc = OPT.sc3(mode, round_to=unit)
        for fu in (20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110):
            for han in range(1, 14):
                for dealer in (False, True):
                    for tsumo in (False, True):
                        cases["points"].append([mode, unit, fu, han, dealer, tsumo, list(S.total_points(fu, han, 0, dealer, tsumo, 3, sc))])
cases["sc3"] = OPT.sc3("loss")
# 子のツモの払いの表（関西の三人打ち）：表のある点・無い点、役満
cases["table_points"] = []
_sc_k = R.normalize(R.find(name="kansai-3p"))["game_rules"]["scoring"]
for _sc in (_sc_k, dict(_sc_k, round_to=100)):
    for fu in (20, 25, 30, 40, 50, 70):
        for han in range(1, 15):
            for ym in (0, 1):
                for dealer in (False, True):
                    for tsumo in (False, True):
                        cases["table_points"].append({"sc": _sc, "args": [fu, han, ym, dealer, tsumo], "want": list(S.total_points(fu, han, ym, dealer, tsumo, 3, _sc))})
# 足し算の点数：設定の組み合わせ × 翻・役満・親・本場・カラス
cases["additive"] = []
_sc_add = R.normalize(R.find(name="toutenkou-3p"))["game_rules"]["scoring"]
for _ad in ({}, {"honba_dealer_only": False}, {"base": 1, "dealer": 1, "multiplier": 4, "round_to": 10, "honba_dealer_only": False}, {"per_han": 2, "yakuman": 30, "karasu": {"menzen": 30, "open": 20}}):
    _sc = dict(_sc_add, additive=dict(_sc_add["additive"], **_ad))
    for han in (0, 1, 3, 8, 13):
        for ym in (0, 1, 2):
            for dealer in (False, True):
                for honba in (0, 2):
                    for karasu in (None, "menzen", "open"):
                        each, parts = S.additive_points(han, ym, dealer, honba, karasu, _sc)
                        cases["additive"].append({"sc": _sc, "args": [han, ym, dealer, honba, karasu], "want": [each, parts]})

# 和了止め・聴牌止めの選択
cases["choices"] = []
for name in ("jantama-4p", "marchao-4p", "sakae-shibuya", "tenhou-4p-hanchan-red"):
    rs = R.find(name=name)
    for sc in (OPT.TestStopOrContinue.TOP, OPT.TestStopOrContinue.SECOND, OPT.TestStopOrContinue.LAST):
        for kind in ("win", "draw"):
            for answer in (None, True, False):
                why = OPT.last_round(rs, sc, kind, None if answer is None else (lambda k, s, x, a=answer: a))
                cases["choices"].append({"rs": name, "scores": sc, "kind": kind, "answer": answer, "why": why})

with open(os.path.join(OUT, "cases.json"), "w", encoding="utf-8") as f:
    json.dump(cases, f, ensure_ascii=False, separators=(",", ":"))
print(f"cases.json（終わり方 {len(cases['next_state'])}、聴牌 {len(cases['tenpai_waits'])}）")
print(f"js/testdata/games.jsonl（対局 {n}、{os.path.getsize(os.path.join(OUT, 'games.jsonl'))} バイト）、selfplay.json（{len(sp)} 対局）")
v2_data()
