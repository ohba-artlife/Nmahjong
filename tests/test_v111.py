"""1.1.1 で足したもの（試験 T17-1〜T17-6）：聴牌・不聴を打ち手に聞く（phase D）、不聴を宣言した対局の打ち直し、
コマンドの日本語（待ち・副露の名前）、同じ牌を集めて暗槓する打ち手 collector。Issue #1・#3・#5 の本文の手順に合わせてある。"""
import collections
import contextlib
import io
import unittest

from nmahjong import bots as B, cli, dealer as D, files as F, gateway as GW, record as REC, ruleset as R, tileset as TS, wall as W


def play(rs, seed, make, **kw):
    ts = TS.find(id=rs["tileset"]["id"])
    M = R.normalize(rs)["players"]
    d = D.Dealer(rs, ts, players={s: GW.FunctionPlayer(make(s), wants_events=False) for s in range(M)}, **kw)
    return d, d.play(lambda k, st: W.build(ts, f"{seed}-{k}")), ts


def asker(seed, asked, noten=()):
    """caller と同じに打ち、聴牌・不聴を聞かれたら記録して答える打ち手を席ごとに作る。"""
    def make(s):
        c = B.make_caller(f"{seed}/s{s}")

        def fn(msg):
            if msg["context"]["phase"] == "D":
                asked.append((msg["context"]["round"], s, [a["type"] for a in msg["request"]["possible_actions"]]))
                return {"type": "noten"} if s in noten else {"type": "tenpai"}
            return c(msg)
        return fn
    return make


class TestAskPlayers(unittest.TestCase):
    def test_T17_1_players_are_asked(self):
        """Issue #1 の手順：聴牌連荘のルール（mleague）の荒牌流局で、聴牌している席（立直者を除く）に、親から順に聴牌・不聴を聞く。"""
        rs = R.find(name="mleague")
        asked = []
        d, rec, ts = play(rs, "k5", asker("k5", asked))
        self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
        n = 0
        for i, r in enumerate(rec["rounds"]):
            dr = r["result"].get("draw")
            if not dr or dr["reason"] != "exhaustive":
                continue
            reach = {e["who"] for e in r["events"] if e["t"] == "riichi"}
            oya = r["state"]["oya"]
            want = [s for s in ((oya + k) % 4 for k in range(4)) if dr["tenpai"][s] and s not in reach]
            self.assertEqual([a[1] for a in asked if a[0] == i], want, i)
            n += len(want)
        self.assertGreater(n, 0)
        self.assertTrue(all(a[2] == ["tenpai", "noten"] for a in asked))

    def test_T17_2_dealer_declares_noten(self):
        """親が聴牌していても不聴と答えれば、聴牌の表から外れ、親が流れる（答えが聴牌なら連荘）。応答 none は聴牌の宣言として扱う。"""
        rs = R.find(name="mleague")
        base_asked = []
        _, base, _ = play(rs, "k5", asker("k5", base_asked))
        k = next(i for i, r in enumerate(base["rounds"]) if (r["result"].get("draw") or {}).get("reason") == "exhaustive"
                 and r["result"]["draw"]["tenpai"][r["state"]["oya"]] and (i, r["state"]["oya"]) in {(a[0], a[1]) for a in base_asked})
        oya = base["rounds"][k]["state"]["oya"]
        self.assertEqual(base["rounds"][k + 1]["state"]["oya"], oya)                     # 聴牌を宣言：連荘
        asked = []
        d, rec, ts = play(rs, "k5", asker("k5", asked, noten=(oya,)))
        self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
        self.assertEqual(rec["rounds"][k]["events"], base["rounds"][k]["events"])       # その局までは同じ進行
        self.assertFalse(rec["rounds"][k]["result"]["draw"]["tenpai"][oya])
        self.assertIsNone(rec["rounds"][k]["result"]["draw"]["hands"][oya])
        self.assertNotEqual(rec["rounds"][k + 1]["state"]["oya"], oya)                  # 不聴を宣言：親が流れる
        # 宣言を知らない打ち手（none を返す）と、同梱の打ち手は、必ず聴牌を宣言する
        _, rec2, _ = play(rs, "k5", lambda s: B.make_caller(f"k5/s{s}"))
        self.assertEqual(rec2["id"], base["id"])
        self.assertEqual({"tenpai", "noten"} <= set(R.VOCAB["action_types"]), True)
        self.assertEqual(B.CALLER_RATES["noten"], 0.0)

    def test_T17_3_replay_a_game_with_noten_declarations(self):
        """Issue #1：不聴を宣言した局を含む対局を、同じ山・同じ行動で進行役に打ち直させると、元と同じになる（直接／接続口ごし）。"""
        rs = R.find(name="mleague")
        said = []

        def make(s):
            c = B.make_caller(f"k2/s{s}", {"noten": 0.5})

            def fn(msg):
                a = c(msg)
                if a.get("type") == "noten":
                    said.append((msg["context"]["round"], s))
                return a
            return fn
        d, rec, ts = play(rs, "k2", make)
        self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
        self.assertGreater(len(said), 0)                                                 # 聴牌しているのに不聴と言った席がある
        for ri, seat in said:
            self.assertFalse(rec["rounds"][ri]["result"]["draw"]["tenpai"][seat])
        for through in (False, True):
            d2 = D.replay_with_dealer(rec, rs, ts, d.walls, through_gateway=through)
            self.assertIsNone(D.differences(rec, d2.rc.rec), through)
            self.assertEqual(d2.rc.rec["id"], rec["id"])


class TestJapaneseOutput(unittest.TestCase):
    def test_T17_4_judge_and_arena_lines(self):
        """Issue #3：judge の行の待ち・副露の名前、arena の表の見出しに英語を残さない。語彙表に日本語名がある。"""
        import tempfile
        self.assertEqual(sorted(R.VOCAB["wait_names"]), ["kanchan", "kokushi", "penchan", "ryanmen", "shanpon", "tanki"])
        self.assertEqual(sorted(R.VOCAB["meld_kind_names"]), sorted(R.VOCAB["meld_kinds"]))
        with tempfile.TemporaryDirectory() as tmp:
            def run(*argv):
                out, err = io.StringIO(), io.StringIO()
                with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                    cli.main(list(argv))
                return out.getvalue()
            run("play", "mleague", "--seed", "demo", "--bot", "caller", "--out", tmp)
            import glob
            rec = glob.glob(tmp + "/*.record.json")[0]
            text = run("--search", tmp, "judge", rec)
            self.assertIn("待ち ", text)
            for w in ("kanchan", "ryanmen", "shanpon", "tanki", "penchan", "chi(", "pon(", "ankan(", "minkan(", "kakan(", "seat", "round"):
                self.assertNotIn(w, text, w)
            self.assertRegex(text, r"(チー|ポン|暗槓|明槓|加槓)\(")
            table = run("arena", "nm-2p-4-mps", "--games", "2", "--entrant", "a=simple", "--entrant", "b=collector")
            self.assertIn("目安レート", table)
            self.assertNotIn("Rate", table)


class TestCollector(unittest.TestCase):
    def test_T17_5_collector_makes_concealed_kans_in_4_tile_mahjong(self):
        """Issue #5 の手順（nm-2p-4-mps を 30 対局）：collector どうしなら暗槓が起き、対局は検証を通る。simple・caller では 1 回も起きない。"""
        rs = R.find(name="nm-2p-4-mps")
        ts = TS.find(id=rs["tileset"]["id"])
        res = {}
        for which, make in (("simple", lambda seed: B.simple), ("caller", B.make_caller), ("collector", B.make_collector)):
            ev, asked = collections.Counter(), collections.Counter()

            def spy_of(seed):
                b = make(seed)

                def spy(msg):
                    for a in msg["request"]["possible_actions"]:
                        asked[a["type"]] += 1
                    return b(msg)
                return spy
            for g in range(30):
                d = D.Dealer(rs, ts, players={s: GW.FunctionPlayer(spy_of(f"k{g}/{s}")) for s in range(2)})
                rec = d.play(lambda k, st: W.build(ts, f"k{g}-{k}"))
                self.assertEqual(REC.validate(rec, rs, ts, d.walls), [])
                for r in rec["rounds"]:
                    ev.update(e["t"] for e in r["events"])
            res[which] = (asked["ankan"], ev["kan"])
        self.assertEqual(res["simple"], (0, 0))
        self.assertEqual(res["caller"], (0, 0))
        self.assertGreaterEqual(res["collector"][1], 5)
        self.assertEqual(res["collector"][0], res["collector"][1])                       # 選べたら必ずする

    def test_T17_6_collector_is_bundled(self):
        self.assertEqual(sorted(B.BOTS), ["caller", "collector", "simple", "tsumogiri"])
        self.assertEqual(B.COLLECTOR_RATES, {"reach": 0.0, "hora": 0.3, "ankan": 1.0})
        self.assertEqual(B.CALLER_RATES["hora"], 1.0)


if __name__ == "__main__":
    unittest.main()
