"""1.1.0 で足したもの（試験 T16-1〜T16-6）：聴牌・不聴の宣言、カンドラをめくる時、対局を閉じるときに決まる項目、鳴く打ち手、流局理由の日本語名。"""
import copy
import unittest

from nmahjong import bots as B, dealer as D, gateway as GW, record as REC, ruleset as R, tileset as TS, wall as W
from nmahjong.canon import ValidationError

TABLE = [rs for rs in R.bundled() if not rs["name"].startswith(("tenhou", "jantama", "nm-"))]
ONLINE = [rs for rs in R.bundled() if rs["name"].startswith(("tenhou", "jantama", "nm-"))]


def play(rs, seed, make, **kw):
    ts = TS.find(id=rs["tileset"]["id"])
    M = R.normalize(rs)["players"]
    top = kw.pop("top", {})
    d = D.Dealer(rs, ts, players={s: GW.FunctionPlayer(make(s), wants_events=False) for s in range(M)}, **kw)
    return d, d.play(lambda k, st: W.build(ts, f"{seed}-{k}"), **top), ts


def choice_rule():
    """4 枚麻雀（速い）に、聴牌・不聴を選ぶ決まりだけを足したルール。"""
    rs = copy.deepcopy(R.find(name="nm-2p-4-mps"))
    rs["name"] = "nm-2p-4-mps-choice"
    rs["game_rules"].setdefault("flow", {})["tenpai_declaration"] = "choice"
    rs["game_rules"].setdefault("scoring", {})["noten_penalty"] = 1000
    return R.finalize(rs)


class TestTenpaiDeclaration(unittest.TestCase):
    def test_T16_1_bundled_values(self):
        """卓で打つルールは choice、画面で打つルール（天鳳・雀魂・N 枚麻雀）は auto。auto は正規形に出ない（既にある id を変えない）。"""
        self.assertEqual(len(TABLE), 23)
        self.assertEqual(len(ONLINE), 23)
        for rs in TABLE:
            self.assertEqual(R.normalize(rs)["game_rules"]["flow"]["tenpai_declaration"], "choice", rs["name"])
        for rs in ONLINE:
            self.assertNotIn("tenpai_declaration", R.normalize(rs)["game_rules"]["flow"], rs["name"])
        for name in ("mleague", "saikouisen", "saikouisen-classic"):          # 規定の条文で確かめたもの
            self.assertNotIn("game_rules.flow.tenpai_declaration", R.find(name=name).get("unknown", []), name)
        bad = copy.deepcopy(R.find(name="mleague"))
        bad["game_rules"]["flow"]["tenpai_declaration"] = "sometimes"
        with self.assertRaisesRegex(ValidationError, "tenpai_declaration"):
            R.validate(bad)

    def test_T16_2_noten_declaration_changes_the_result(self):
        """聴牌していても不聴を宣言できる。宣言どおりに、聴牌の表・罰符・連荘が決まる。choose を渡さなければ全員が宣言する。"""
        rs = choice_rule()
        _, auto, ts = play(rs, "t3", lambda s: B.tsumogiri)
        asked = []

        def choose(kind, seat, scores):
            if kind == "tenpai":
                asked.append(seat)
                return False
            return True
        d, noten, _ = play(rs, "t3", lambda s: B.tsumogiri, choose=choose)
        self.assertEqual(REC.validate(noten, rs, ts, d.walls), [])
        was = [r["result"]["draw"]["tenpai"] for r in auto["rounds"]]
        now = [r["result"]["draw"]["tenpai"] for r in noten["rounds"]]
        self.assertTrue(any(any(t) for t in was))
        self.assertFalse(any(any(t) for t in now))
        self.assertGreater(len(asked), 0)
        k = next(i for i, t in enumerate(was) if any(t))                          # 最初に宣言が効いた局：罰符が動かない
        self.assertEqual(noten["rounds"][k]["result"]["draw"]["deltas"], [0, 0])
        self.assertNotEqual(auto["rounds"][k]["result"]["draw"]["deltas"], [0, 0])
        self.assertNotEqual(auto["id"], noten["id"])
        # 選ばないルールでは聞かれない
        asked2 = []
        play(R.find(name="nm-2p-4-mps"), "t3", lambda s: B.tsumogiri, choose=lambda k, s, sc: asked2.append(k) or True)
        self.assertNotIn("tenpai", asked2)

    def test_T16_3_riichi_players_are_not_asked(self):
        """立直者は必ず聴牌を宣言する（聞かれない）。ほかの人が全員不聴を宣言しても、立直者は聴牌のまま。"""
        rs = R.find(name="mleague")
        asked = []

        def choose(kind, seat, scores):
            if kind == "tenpai":
                asked.append(seat)
                return False
            return True
        n = 0
        for g in (5, 7):
            d, rec, ts = play(rs, f"k{g}", lambda s: B.make_caller(f"k{g}/s{s}"), choose=choose)
            self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
            for r in rec["rounds"]:
                dr = r["result"].get("draw")
                if dr and dr["reason"] == "exhaustive":
                    reached = {e["who"] for e in r["events"] if e["t"] == "riichi"}
                    self.assertEqual({s for s, t in enumerate(dr["tenpai"]) if t}, reached)
                    n += len(reached)
        self.assertGreater(n, 0)
        self.assertGreater(len(asked), 0)


class TestKanDoraTiming(unittest.TestCase):
    def test_T16_4_table_rules_reveal_at_once(self):
        """卓で打つルールは、どのカンでも成立した時にめくる。天鳳は、明槓・加槓は打牌の時（牌譜で確かめてある）。"""
        for rs in TABLE:
            self.assertEqual(R.normalize(rs)["game_rules"]["dora"]["kan_timing"], {"ankan": "immediate", "minkan": "immediate", "kakan": "immediate"}, rs["name"])
        for name in ("mleague", "saikouisen", "rmu-a"):
            self.assertNotIn("game_rules.dora.kan_timing", R.find(name=name).get("unknown", []), name)
        for name in ("jantama-4p", "jantama-4p-tonpu"):           # 雀魂：明槓・加槓は打牌の時（実際の対局で確認）
            kt = R.normalize(R.find(name=name))["game_rules"]["dora"]["kan_timing"]
            self.assertEqual((kt["ankan"], kt["minkan"], kt["kakan"]), ("immediate", "after_discard", "after_discard"), name)
            self.assertFalse([u for u in R.find(name=name)["unknown"] if "kan_timing" in u], name)
        seen = {}
        for name in ("mleague", "tenhou-4p-hanchan-red"):
            rs = R.find(name=name)
            for g in range(3):
                d, rec, ts = play(rs, f"k{g}", lambda s: B.make_caller(f"k{g}/s{s}"))
                self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
                for r in rec["rounds"]:
                    ev = r["events"]
                    for i, e in enumerate(ev):
                        if e["t"] == "kan" and i + 2 < len(ev):
                            seen.setdefault((name, e["kind"]), set()).add((ev[i + 1]["t"], ev[i + 2]["t"]))
        for kind in ("ankan", "minkan", "kakan"):
            self.assertEqual(seen[("mleague", kind)], {("dora", "draw")}, kind)
        self.assertEqual(seen[("tenhou-4p-hanchan-red", "ankan")], {("dora", "draw")})
        self.assertEqual(seen[("tenhou-4p-hanchan-red", "minkan")], {("draw", "dora")})
        self.assertEqual(seen[("tenhou-4p-hanchan-red", "kakan")], {("draw", "dora")})


class TestTopAtFinish(unittest.TestCase):
    def test_T16_5_values_decided_when_the_game_closes(self):
        """play の上の段の項目に関数を渡すと、対局を閉じるときに呼ばれる。ended_at を入れても id は正しい。"""
        rs = R.find(name="nm-2p-4-mps")
        calls = []

        def ended():
            calls.append(1)
            return "2026-11-29T12:34:56+09:00"
        d, rec, ts = play(rs, "top", lambda s: B.simple, top={"started_at": "2026-11-29T12:00:00+09:00", "ended_at": ended})
        self.assertEqual(calls, [1])
        self.assertEqual(rec["started_at"], "2026-11-29T12:00:00+09:00")
        self.assertEqual(rec["ended_at"], "2026-11-29T12:34:56+09:00")
        self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
        self.assertEqual(rec["id"], REC.compute_id(rec))


class TestCallerAndNames(unittest.TestCase):
    def test_T16_6_caller_calls_and_is_reproducible(self):
        """同梱の打ち手 caller は鳴き・カンをする。同じ種なら同じ対局。割合を 0 にすれば鳴かない。"""
        self.assertEqual(sorted(B.BOTS), ["caller", "collector", "simple", "tsumogiri"])
        rs = R.find(name="mleague")
        d, rec, ts = play(rs, "c", lambda s: B.make_caller(f"c/{s}"))
        self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
        kinds = {e["t"] for r in rec["rounds"] for e in r["events"]}
        self.assertTrue({"pon", "chi"} <= kinds, kinds)
        _, again, _ = play(rs, "c", lambda s: B.make_caller(f"c/{s}"))
        self.assertEqual(rec["id"], again["id"])
        zero = {k: 0.0 for k in B.CALLER_RATES}
        _, quiet, _ = play(rs, "c", lambda s: B.make_caller(f"c/{s}", zero))
        self.assertFalse({"pon", "chi", "kan", "riichi"} & {e["t"] for r in quiet["rounds"] for e in r["events"]})

    def test_T16_8_two_indicators_from_the_start(self):
        """はじめからドラ表示を 2 枚めくるルール（われめDEポン）：局の頭に 2 枚、カンで 3 枚目。裏ドラ表示も同じ数。検証を通る。"""
        rs = R.find(name="wareme-de-pon")
        self.assertEqual(len(R.normalize(rs)["wall_rules"]["dora_indicator"]), 2)
        seed = "all-wareme-de-pon-3"                               # 加槓のあとに立直者が和了る局がある
        d, rec, ts = play(rs, seed, lambda s: B.make_caller(f"{seed}/seat{s}"))
        self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
        for r in rec["rounds"]:
            ev = r["events"]
            self.assertEqual([e["t"] for e in ev[:3]], ["deal", "dora", "dora"])
            kans = sum(e["t"] == "kan" for e in ev)
            doras = sum(e["t"] == "dora" for e in ev)
            self.assertLessEqual(doras, 2 + kans)
            for w in r["result"]["wins"]:
                if "ura_indicators" in w:
                    self.assertEqual(len(w["ura_indicators"]), doras)
        r0 = rec["rounds"][0]
        self.assertEqual(sum(e["t"] == "dora" for e in r0["events"]), 3)
        self.assertEqual(len(r0["result"]["wins"][0]["ura_indicators"]), 3)

    def test_T16_7_draw_reasons_have_names(self):
        """流局の理由には、日本語の名前がある（画面に出すため）。理由の一覧（配列）はそのまま。"""
        self.assertIsInstance(R.VOCAB["draw_reasons"], list)
        self.assertEqual(sorted(R.VOCAB["draw_reason_names"]), sorted(R.VOCAB["draw_reasons"]))
        self.assertEqual(R.VOCAB["draw_reason_names"]["exhaustive"], "荒牌流局")


if __name__ == "__main__":
    unittest.main()
