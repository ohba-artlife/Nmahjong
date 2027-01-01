"""ruleset 2.0：読み書き・検査・変換と、2.0 で足した設定項目どおりに対局が動くこと。"""
import copy, glob, json, os, unittest

from nmahjong import bots, dealer, gateway, observe, ruleset as R, ruleset2 as R2, scoring, tileset, wall, recorder

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def setp(doc, path, val):
    d = copy.deepcopy(doc); cur = d
    for k in path[:-1]:
        cur = cur.setdefault(k, {})
    cur[path[-1]] = val
    d.pop("id", None)
    return R.finalize(d)


class TestRuleset2(unittest.TestCase):
    def test_V2_1_bundled_convert(self):
        """同梱 46 本は全部 2.0 に変換でき、検査を通り、id は互いに別。"""
        ids = set()
        for rs in R.bundled():
            c = R2.convert(rs)
            n, _ = R.validate(c)
            self.assertEqual(n["id"], c["id"])
            self.assertEqual(R.compute_id(R.normalize(c)), c["id"])
            ids.add(c["id"])
        self.assertEqual(len(ids), len(R.bundled()))

    def test_V2_2_bundled2_files(self):
        """同梱の 2.0 のファイルは、変換の結果と同じで、find（id 指定）で引ける。名前だけの指定は 1.x を返す。"""
        by = {rs["name"]: rs for rs in R2.bundled2()}
        for rs in R.bundled():
            self.assertEqual(by[rs["name"]], R2.convert(rs), rs["name"])
            self.assertEqual(R.find(id=by[rs["name"]]["id"])["version"], "2")
            self.assertEqual(R.find(name=rs["name"])["version"], "1.0")

    def test_V2_3_bad_is_validation_error(self):
        c = R2.convert(R.find(name="tenhou-4p-hanchan-red"))
        c["game_rules"] = dict(c.get("game_rules", {}), nuki={"breaks_first_turn": False})      # 抜きの無いルール
        c.pop("id")
        with self.assertRaises(R.ValidationError):
            R.validate(c)

    def test_V2_4_fixed_fu(self):
        z = R2.convert(R.find(name="zoo-3p"))
        sc20 = R.normalize(z)["game_rules"]["scoring"]
        sc30 = R.normalize(setp(z, ["game_rules", "scoring", "fixed_fu"], 30))["game_rules"]["scoring"]
        self.assertEqual(scoring.base_points(0, 3, 0, sc20), 640)       # 20 符 3 翻（子のロン 2,600）
        self.assertEqual(scoring.base_points(0, 3, 0, sc30), 960)       # 30 符 3 翻（子のロン 3,900。1000 点単位なら 4,000）
        self.assertEqual(setp(z, ["game_rules", "scoring", "fixed_fu"], 20)["id"], z["id"])

    def test_V2_5_chiitoi_four(self):
        """4 枚使いの七対子：ルールが認める時だけ、和了形・待ちに数える（Issue #7）。"""
        ts = tileset.find(name="mpsz")
        ids = {}
        for i, t in enumerate(ts["tiles"]):
            ids.setdefault(t["kind"], []).append(i)
        hand = ids["1m"][:4] + ids["2m"][:2] + ids["3m"][:2] + ids["5p"][:2] + ids["7s"][:2] + ids["E"][:1]
        self.assertEqual(observe.waits(ts, hand, 0, 13), set())
        self.assertEqual(observe.waits(ts, hand, 0, 13, True), {"E"})
        self.assertFalse(observe.is_complete(ts, hand + ids["E"][1:2], 0, 13))
        self.assertTrue(observe.is_complete(ts, hand + ids["E"][1:2], 0, 13, True))

    def test_V2_6_hana_three_player(self):
        """花牌入りの三人打ち（本場の内訳・カンで山が減る・最後のツモで抜く・抜きで一発が消えない・30 符固定）が、
        ライブラリだけで最後まで進み、めくったカンドラ表示牌を誰もツモらない（Issue #9・#10・#11）。"""
        rs = json.load(open(os.path.join(ROOT, "internal", "v2", "zoo-3p-hana.ruleset.json"), encoding="utf-8")) if os.path.isdir(os.path.join(ROOT, "internal")) else None
        if rs is None:
            self.skipTest("internal/ が無い（公開版）")
        ts = tileset.find(id=rs["tileset"]["id"], search_dirs=(os.path.join(ROOT, "internal", "v2"),))
        n, _ = R.validate(rs, ts)
        self.assertEqual(dealer.unsupported(rs), [])
        self.assertEqual(n["wall_rules"]["kan_shrink"], 2)
        self.assertEqual(n["game_rules"]["scoring"]["honba"], {"ron": 1000, "tsumo_each": 1000})
        for seed, sim in ((1, False), (2, True)):
            ps = {s: gateway.FunctionPlayer(bots.make_caller(f"{seed}{s}", {"hora": 1.0, "reach": 1.0})) for s in range(3)}
            rec = dealer.Dealer(rs, ts, players=ps, simultaneous=sim).play(lambda k, st: wall.build(ts, f"v2-{seed}-{k}"))
            for rd in rec["rounds"]:
                turned = {e["tile"] for e in rd["events"] if e["t"] == "dora"}
                drawn = {e["tile"] for e in rd["events"] if e["t"] == "draw"}
                self.assertFalse(turned & drawn)

    def test_V2_8_entry_points(self):
        """2.0 の受け口：2 回通しても同じ、id は中身から計算、壊れた入力は ValidationError、整数値の小数は整数と同じ。"""
        c = R2.convert(R.find(name="zoo-3p"))
        n = R.normalize(c)
        self.assertEqual(R.normalize(n), n)
        self.assertEqual(R.compute_id(n), c["id"]); self.assertEqual(R.compute_id(c), c["id"])
        d = copy.deepcopy(c); d["game_rules"].setdefault("scoring", {})["fixed_fu"] = 30
        self.assertNotEqual(R.compute_id(d), c["id"])                      # ファイルの id は信じない
        d = copy.deepcopy(c); d["players"] = 3.0                       # 正規形は同じなので、id もそのまま
        self.assertEqual(R.validate(d)[0]["players"], 3); self.assertEqual(R.normalize(d)["players"], 3)
        for bad in ({"fixed_fu": None}, {"fixed_fu": 50}, {"fixed_fu": 25}):
            d = copy.deepcopy(c); d["game_rules"].setdefault("scoring", {}).update(bad); d.pop("id")
            with self.assertRaises(R.ValidationError):
                R.validate(d)
        d = copy.deepcopy(c); d["meta"] = dict(d.get("meta", {}), note="a\nb")     # 制御文字（改行）。meta は id に入らないので、落ちる理由は文字だけ
        with self.assertRaises(R.ValidationError):
            R.validate(d)
        old = copy.deepcopy(R.find(name="tenhou-3p")); old["game_rules"] = dict(old["game_rules"]); old["game_rules"]["yaku"] = dict(old["game_rules"].get("yaku", {}), overrides={"yakuhai_common": 2})
        with self.assertRaises(R.ValidationError):                          # 2.0 の役は、1.x のファイルに書けない
            R.validate(old)

    def test_V2_9_unsupported(self):
        """進行役が従わない 2.0 の設定は、黙って進めずに挙げる。"""
        c = R2.convert(R.find(name="tenhou-4p-hanchan-red"))
        self.assertEqual(dealer.unsupported(c), [])
        e = copy.deepcopy(c); e["extensions"] = {"com.example.x": {"required": True}}; e.pop("id"); e = R.finalize(e)
        self.assertTrue(any("extensions" in x for x in dealer.unsupported(e)))

    def test_V2_10_hana_records_validate(self):
        """花牌入りの三人打ち：花牌をポンする打ち手でも最後まで進み、記録の検査（牌山との照合を含む）を通る。"""
        from nmahjong import record
        path = os.path.join(ROOT, "internal", "v2", "zoo-3p-hana.ruleset.json")
        if not os.path.exists(path):
            self.skipTest("internal/ が無い（公開版）")
        rs = json.load(open(path, encoding="utf-8"))
        ts = tileset.find(id=rs["tileset"]["id"], search_dirs=(os.path.join(ROOT, "internal", "v2"),))
        for seed in (15, 16, 17):
            ps = {s: gateway.FunctionPlayer(bots.make_caller(f"a{seed}{s}", {"hora": 1.0, "reach": 1.0, "pon": 0.9, "nuki": 0.5})) for s in range(3)}
            walls = {}

            def mk(k, st, seed=seed):
                w = wall.build(ts, f"a21-{seed}-{k}"); walls[w["id"]] = w
                return w
            rec = dealer.Dealer(rs, ts, players=ps).play(mk)
            record.validate(rec, rs, ts, walls=walls)

    def test_V2_11_forbid_keep(self):
        """抜く牌は捨てられない（nuki.forbid_keep）：抜きたがらない打ち手でも、花牌は 1 枚も捨てられず、ポンも起きない。"""
        path = os.path.join(ROOT, "internal", "v2", "zoo-3p-hana.ruleset.json")
        if not os.path.exists(path):
            self.skipTest("internal/ が無い（公開版）")
        rs = json.load(open(path, encoding="utf-8"))
        ts = tileset.find(id=rs["tileset"]["id"], search_dirs=(os.path.join(ROOT, "internal", "v2"),))
        self.assertTrue(R.normalize(rs)["game_rules"]["nuki"]["forbid_keep"])
        self.assertEqual(dealer.unsupported(rs), [])
        ps = {s: gateway.FunctionPlayer(bots.make_caller(f"fk{s}", {"hora": 1.0, "reach": 1.0, "pon": 0.9, "nukidora": 0.0})) for s in range(3)}
        rec = dealer.Dealer(rs, ts, players=ps).play(lambda k, st: wall.build(ts, f"fk-{k}"))
        kind = lambda t: ts["tiles"][t]["kind"]
        nuki = 0
        for rd in rec["rounds"]:
            for e in rd["events"]:
                if e["t"] == "discard":
                    self.assertNotEqual(kind(e["tile"]), "ex")
                if e["t"] in ("pon", "kan", "chi"):
                    self.assertFalse(any(kind(t) == "ex" for t in e.get("tiles", [])))
                nuki += e["t"] == "nuki"
        self.assertGreater(nuki, 0)

    def _ctx(self, ts, hand_kinds, melds=(), nuki_kinds=(), dora_ind=(), tsumo=True):
        from nmahjong import judge as J  # noqa: F401
        pool = {}
        for i, t in enumerate(ts["tiles"]):
            pool.setdefault(t["kind"], []).append(i)
        take = lambda k: pool[k].pop(0)      # noqa: E731
        ms = [{"kind": kd, "tiles": [take(k) for k in ks], "from": 0} for kd, ks in melds]
        nk = [take(k) for k in nuki_kinds]
        ind = [take(k) for k in dora_ind]
        h = [take(k) for k in hand_kinds]
        return {"who": 1, "from": 1 if tsumo else 0, "tile": h[-1], "tsumo": tsumo, "hand": h, "melds": ms, "seat_wind": "S", "round_wind": "E",
                "riichi": True, "double_riichi": False, "ippatsu": False, "open_riichi": False, "open_riichi_deal_in": False, "rinshan": False, "chankan": False,
                "haitei": False, "houtei": False, "tenhou": False, "chiihou": False, "renhou": False, "nuki": nk, "honba": 0, "dora_indicators": ind, "ura_indicators": []}

    def test_V2_12_nuki_dora_in_hand(self):
        """抜かずに持っている抜く牌をドラに数えるか（nuki.dora_in_hand）。既定は、抜いた牌だけ。
        抜いた北が表ドラでもある時は、抜きドラとドラの両方に数える（1 枚で 2 翻）。"""
        from nmahjong import judge as J
        base = R2.convert(R.find(name="tenhou-3p")); ts = tileset.find(id=base["tileset"]["id"])
        han = lambda rs, ctx, name: sum(y.get("han", 0) for y in J.judge(rs, ts, ctx)["yaku"] if y["name"] == name)      # noqa: E731
        rules = {v: (base if v == "none" else setp(base, ["game_rules", "nuki", "dora_in_hand"], v)) for v in ("none", "hand", "all")}
        self.assertEqual(setp(base, ["game_rules", "nuki", "dora_in_hand"], "none")["id"], base["id"])
        self.assertEqual(len({r["id"] for r in rules.values()}), 3)
        closed = ["N", "N", "N", "1p", "2p", "3p", "4p", "5p", "6p", "7s", "8s", "9s", "5s", "5s"]          # 北の暗刻を手の中に持つ
        ponned = ["1p", "2p", "3p", "4p", "5p", "6p", "7s", "8s", "9s", "5s", "5s"]                         # 北をポンした
        want = {"none": (0, 0), "hand": (3, 0), "all": (3, 3)}
        for v, rs in rules.items():
            self.assertEqual(han(rs, self._ctx(ts, closed), "nuki_dora"), want[v][0], v)
            ctx = self._ctx(ts, ponned, melds=[("pon", ["N", "N", "N"])]); ctx["riichi"] = False; ctx["seat_wind"] = "N"      # 役は自風の北
            res = J.judge(rs, ts, ctx)
            self.assertEqual(sum(y.get("han", 0) for y in res.get("yaku", []) if y["name"] == "nuki_dora"), want[v][1], v)
        # 西が表示牌（北がドラ）で、北を 1 枚抜いた：抜きドラ 1 ＋ ドラ 1
        ctx = self._ctx(ts, ["1p", "2p", "3p", "4p", "5p", "6p", "7s", "8s", "9s", "1s", "2s", "3s", "5s", "5s"], nuki_kinds=["N"], dora_ind=["W"])
        self.assertEqual((han(base, ctx, "nuki_dora"), han(base, ctx, "dora")), (1, 1))
        d = R2.convert(R.find(name="tenhou-4p-hanchan-red")); d = copy.deepcopy(d); d["game_rules"]["nuki"] = {"dora_in_hand": "hand"}; d.pop("id")
        with self.assertRaises(R.ValidationError):                         # 抜きの無いルールには書けない
            R.validate(d)

    def test_V2_13_extra_tiles_cannot_be_called(self):
        """エクストラの牌（花牌など。数牌・字牌でない牌）は、ポン・カンできない。北のような字牌の抜く牌は、ポンできる。"""
        path = os.path.join(ROOT, "internal", "v2", "zoo-3p-hana.ruleset.json")
        if not os.path.exists(path):
            self.skipTest("internal/ が無い（公開版）")
        rs = json.load(open(path, encoding="utf-8"))
        rs["game_rules"]["nuki"]["forbid_keep"] = False; rs.pop("id"); rs = R.finalize(rs)      # 花牌を捨てられるルールにしても、ポンは起きない
        ts = tileset.find(id=rs["tileset"]["id"], search_dirs=(os.path.join(ROOT, "internal", "v2"),))
        kind = lambda t: ts["tiles"][t]["kind"]      # noqa: E731
        thrown = 0
        for seed in range(4):
            ps = {s: gateway.FunctionPlayer(bots.make_caller(f"x{seed}{s}", {"hora": 1.0, "reach": 0.5, "pon": 1.0, "daiminkan": 1.0, "ankan": 1.0, "nukidora": 0.0})) for s in range(3)}
            rec = dealer.Dealer(rs, ts, players=ps).play(lambda k, st: wall.build(ts, f"x-{seed}-{k}"))
            for rd in rec["rounds"]:
                for e in rd["events"]:
                    thrown += e["t"] == "discard" and kind(e["tile"]) == "ex"
                    if e["t"] in ("pon", "kan", "chi"):
                        self.assertFalse(any(kind(t) == "ex" for t in e.get("tiles", [])), e)
        self.assertGreater(thrown, 0)                                       # 花牌は捨てられている（それでも鳴かれない）

    def test_V2_14_akagi(self):
        """アカギの牌（透明牌）：各牌 4 枚のうち 3 枚に印 clear の牌表と、印に「全員に見える」（visible）と書いたルールが同梱にあり、検査を通る。
        見える牌は進行役が従わない設定なので、知らせが出る（黙って進めない）。"""
        rs = R.find(name="akagi")
        self.assertEqual(rs["version"], "2")
        ts = tileset.find(id=rs["tileset"]["id"])
        kinds = {t["kind"] for t in ts["tiles"]}
        self.assertEqual(len(ts["tiles"]), 136)
        for k in kinds:
            self.assertEqual(sorted(str(t.get("mark")) for t in ts["tiles"] if t["kind"] == k), ["None", "clear", "clear", "clear"], k)
        n, warns = R.validate(rs, ts)
        self.assertEqual(n["id"], rs["id"])
        self.assertEqual(warns, [])                                           # 牌表に無い印を書いていない
        self.assertEqual(R2.normal_form(rs)["game_rules"]["marks"], {"clear": {"effects": ["visible"], "visible_where": ["hand"]}})
        self.assertEqual(R2.normal_form(rs)["game_rules"]["marks"]["clear"], {"effects": ["visible"], "visible_where": ["hand"]})
        self.assertTrue(any("visible" in u for u in dealer.unsupported(rs)))
        for vw, ok in ((["hand"], True), (["draw"], True), (["draw", "wall"], True), (["dead_wall", "hand", "wall"], True), (["draw", "hand"], False), (["draw", "hand", "wall"], False)):
            v = copy.deepcopy(rs); v.pop("id"); v["game_rules"]["marks"]["clear"]["visible_where"] = vw          # ツモった牌（draw）は手牌（hand）に含まれるので、一緒には書けない
            if ok: R.validate(R.finalize(v))
            else:
                with self.assertRaises(Exception, msg=str(vw)): R.validate(R.finalize(v))
        self.assertEqual([r["name"] for r in R2.bundled2() if dealer.unsupported(r)], ["akagi"])

    def test_V2_15_dealer_pass(self):
        """親流し（flow.dealer_pass）：書ける・id に入る・対局用の形に出る・進行役は従わない設定として知らせる。形の違うものは、はじく。"""
        base = [r for r in R2.bundled2() if r["name"] == "jpml-wrc"][0]
        def mk(dp=None, unk=()):
            r = copy.deepcopy(base); r.pop("id"); r.pop("meta", None); r["name"] = "t-pass"
            if dp is not None: r["game_rules"].setdefault("flow", {})["dealer_pass"] = dp
            if unk: r["unknown"] = sorted(r.get("unknown", []) + list(unk))
            return r
        dp = {"kind": "optional", "from_honba": 5, "honba": "clear"}
        f = R.finalize(mk(dp))
        self.assertEqual(R.finalize(mk())["id"], base["id"])                 # 書かなければ、id は元のまま
        self.assertNotEqual(f["id"], base["id"])
        self.assertNotEqual(f["id"], R.finalize(mk(dict(dp, kind="forced")))["id"])
        self.assertEqual(R.normalize(f)["game_rules"]["flow"]["dealer_pass"], dp)
        self.assertEqual(dealer.unsupported(f), ["flow.dealer_pass：親流しは、進行役がまだ従わない（連荘のまま進める）"])
        for bad in ({}, dict(dp, kind="x"), dict(dp, from_honba=0), dict(dp, honba="x"), dict(dp, z=1), {"kind": "forced", "from_honba": 5}):
            with self.assertRaises(Exception, msg=str(bad)): R.validate(R.finalize(mk(bad)))
        R.validate(R.finalize(mk(None, ["/game_rules/flow/dealer_pass"])))               # 出典に書いていない時は、unknown で指せる
        R.validate(R.finalize(mk({"kind": "forced", "honba": "keep"}, ["/game_rules/flow/dealer_pass/from_honba"])))
        R.validate(f)

    def test_V2_16_successors(self):
        """後継のルール 4 本：同梱にあり、検査を通り、元（機械変換）の id を meta.supersedes に持ち、対応表の successor と合う。
        直した所だけが元と違う。進行役は全部従える。三人打ちの 3 本は、1 本場の払いが、ロン 1000・ツモ 1 人 1000 になる。"""
        by = {r["name"]: r for r in R2.bundled2()}
        with open(os.path.join(os.path.dirname(R2.__file__), "data", "rulesets-2.0", "id-map.json"), encoding="utf-8") as f:
            mp = {e["name"]: e for e in json.load(f)["map"]}
        self.assertEqual(sorted(n for n, e in mp.items() if "successor" in e), ["kansai-3p", "kenko", "marchao-3p", "zoo-3p"])
        for name in ("kansai-3p", "kenko", "marchao-3p", "zoo-3p"):
            old, new = by[name], by[name + "-2"]
            R.validate(new)
            self.assertEqual(R.find(name=name + "-2")["id"], new["id"])
            self.assertEqual(new["meta"]["supersedes"], [old["id"]])
            self.assertEqual(mp[name]["successor"], {"name": new["name"], "id": new["id"]})
            self.assertEqual(dealer.unsupported(new), [])
            a, b = R2.normal_form(old)["game_rules"], R2.normal_form(new)["game_rules"]
            for g in (a, b):
                g["scoring"] = {k: v for k, v in g.get("scoring", {}).items() if k not in ("honba", "honba_points")}
                g.get("penalties", {}).get("results", {}).get("chombo", {}).get("standard", {}).pop("pay", None)
            self.assertNotEqual(R2.normal_form(old), R2.normal_form(new))
            self.assertEqual(a, b, name)                                       # 本場とチョンボの払いのほかは、元と同じ
            sc = R.normalize(new)["game_rules"]["scoring"]
            if name == "kenko": self.assertNotIn("honba", sc)
            else: self.assertEqual(sc["honba"], {"ron": 1000, "tsumo_each": 1000})
        pay = lambda n: by[n]["game_rules"]["penalties"]["results"]["chombo"]["standard"]["pay"]
        self.assertEqual(pay("kenko-2"), {"kind": "points", "dealer_offender": {"to_each": 3000}, "non_dealer_offender": {"to_dealer": 3000, "to_non_dealer": 3000}})
        self.assertEqual(pay("marchao-3p-2"), {"kind": "points", "dealer_offender": {"to_each": 8000}, "non_dealer_offender": {"to_dealer": 8000, "to_non_dealer": 8000}})
        rs = by["zoo-3p-2"]; ts = tileset.find(id=rs["tileset"]["id"])         # 対局を通して、本場のある和了の払いを見る
        seen = set()
        for seed in range(2):
            ps = {s: gateway.FunctionPlayer(bots.make_caller(f"s{seed}{s}", {"hora": 1.0, "reach": 1.0, "pon": 0.5})) for s in range(3)}
            rec = dealer.Dealer(rs, ts, players=ps).play(lambda k, st, seed=seed: wall.build(ts, f"succ-{seed}-{k}"))
            for rd in rec["rounds"]:
                h, wins = rd["state"]["honba"], rd["result"]["wins"]
                if not h or len(wins) != 1: continue
                w = wins[0]; tsumo = w["from"] == w["who"]
                for seat, d in enumerate(w["deltas"]):
                    if seat != w["who"] and d:                                  # 払う人：1 本場につき 1000 点を引くと、100 点単位になる（元のルールは 333・666 で端数が出る）
                        self.assertEqual((-d - h * 1000) % 100, 0, (rd["index"], w["deltas"])); self.assertGreaterEqual(-d, h * 1000)
                seen.add("tsumo" if tsumo else "ron")
        self.assertEqual(seen, {"ron", "tsumo"})

    def test_V2_17_engine_form_notice_and_default(self):
        """対局を動かす形（normalize の結果）を渡しても、従わない設定の知らせはファイルを渡した時と同じ。見える牌の印は v2.marks に残る。
        見送れない手番（抜くか和了るしかない時）の既定の行動は、抜く。エクストラの牌は、加槓もできない。"""
        by = {r["name"]: r for r in R2.bundled2()}
        t4 = by["tenhou-4p-hanchan-red"]
        def var(**gr):
            v = copy.deepcopy(t4); v.pop("id")
            for k, x in gr.items(): v["game_rules"][k] = dict(v["game_rules"].get(k) or {}, **x)
            return R.finalize(v)
        ext = R.finalize(dict({k: v for k, v in t4.items() if k != "id"}, extensions={"org.example.must": {"required": True}}))
        cases = [by["akagi"], var(furiten={"same_turn": "none"}), var(claims={"precedence": "first_declared_all"}), var(dora={"spread": "same_number"}),
                 var(flow=dict(t4["game_rules"]["flow"], dealer_pass={"kind": "forced", "from_honba": 5, "honba": "clear"})), ext, by["kenko"], by["zoo-3p-2"], t4]
        for c in cases:
            self.assertEqual(dealer.unsupported(R.normalize(c)), dealer.unsupported(c), c["name"])
        self.assertEqual([len(dealer.unsupported(c)) for c in cases], [1, 1, 1, 1, 1, 1, 0, 0, 0])
        self.assertEqual(R.normalize(by["akagi"])["v2"]["marks"], {"clear": {"effects": ["visible"], "visible_where": ["hand"]}})
        self.assertEqual(gateway.default_action({}, [{"type": "tsumo"}, {"type": "nuki", "tile": 92}, {"type": "nuki", "tile": 93}], "A"), {"type": "nuki", "tile": 92})
        self.assertEqual(gateway.default_action({}, [{"type": "pass"}, {"type": "nuki", "tile": 92}], "A"), {"type": "pass"})
        self.assertEqual(gateway.default_action({}, [{"type": "tsumo"}, {"type": "kan"}], "A"), {"type": "tsumo"})     # 抜きも見送りも無い時は、候補の先頭（今は起きない）

    def test_V2_18_must_nuki_and_honba_form(self):
        """抜く牌を捨てられないルール：抜ける手番で抜かずに打牌した記録は、記録係の照合がエラーにする（正しく打った記録は通る）。
        内訳（scoring.honba）のあるルールの対局を動かす形には、使われない honba_points を出さない。"""
        t3 = R.find(name="tenhou-3p"); ts = tileset.find(id=t3["tileset"]["id"])
        s = copy.deepcopy(t3); s.pop("id"); s["name"] = "t3-fk"; s["game_rules"]["nuki"] = dict(s["game_rules"]["nuki"], forbid_keep=True)
        strict = R.finalize(s)
        def play(rs):
            ps = {i: gateway.FunctionPlayer(bots.make_caller(f"mn{i}", {"hora": 1.0, "reach": 0.5, "pon": 0.3, "nukidora": 0.0})) for i in range(3)}
            walls = {}
            def mk(k, st):
                w = wall.build(ts, f"mn-{k}"); walls[w["id"]] = w
                return w
            return dealer.Dealer(rs, ts, players=ps).play(mk), walls
        rec, walls = play(t3)                                               # 抜かない打ち手：元のルールでは、北を抜かずに捨てる
        self.assertEqual(sum(1 for rd in rec["rounds"] for e in rd["events"] if e["t"] == "nuki"), 0)
        recorder.replay_record(rec, t3, ts, walls)
        with self.assertRaises(R.ValidationError) as cm:
            recorder.replay_record(rec, strict, ts, walls)
        self.assertIn("抜ける手番では、抜くか和了るしかない", str(cm.exception))
        rec2, walls2 = play(strict)                                         # 同じ打ち手でも、捨てられないルールでは抜かされる
        self.assertGreater(sum(1 for rd in rec2["rounds"] for e in rd["events"] if e["t"] == "nuki"), 0)
        recorder.replay_record(rec2, strict, ts, walls2)
        by = {r["name"]: r for r in R2.bundled2()}
        for name in ("zoo-3p-2", "kansai-3p-2", "marchao-3p-2"):
            sc = R.normalize(by[name])["game_rules"]["scoring"]
            self.assertEqual((sc["honba"], "honba_points" in sc), ({"ron": 1000, "tsumo_each": 1000}, False), name)
        self.assertEqual(R.normalize(by["kenko-2"])["game_rules"]["scoring"]["honba_points"], 300)
        for keep in ("ron", "tsumo_each"):                                  # 内訳の片方を書かずに不明の印：検査は通るが、進行役は「進められない」と知らせる（黙って始めない）
            v = copy.deepcopy(by["zoo-3p-2"]); v.pop("id"); v["name"] = "t-honba-half"; v["meta"] = {"note": "試験"}
            v["game_rules"]["scoring"]["honba"] = {keep: 1000}
            v["unknown"] = sorted(set(v["unknown"]) | {"/game_rules/scoring/honba/ron", "/game_rules/scoring/honba/tsumo_each"} - {"/game_rules/scoring/honba/" + keep})
            f = R.finalize(v); R.validate(f)
            self.assertEqual([u for u in dealer.unsupported(f) if u.startswith("scoring.honba")], ["scoring.honba：1 本場の内訳の片方が書かれていない（不明）。進行役は進められない"])
            self.assertEqual(dealer.unsupported(R.normalize(f)), dealer.unsupported(f))
            with self.assertRaises(R.ValidationError): dealer.Dealer(f, ts, players={})
        self.assertEqual(gateway.default_action({}, [], "A"), {"type": "pass"})                     # 候補が空でも落ちない（JavaScript と同じ答え）
        self.assertEqual(gateway.default_action({"drawn": 5}, [{"type": "riichi", "tile": 3}, {"type": "discard", "tile": 4}], "B"), {"type": "discard", "tile": 4})

    def test_V2_19_cli_new_v2(self):
        """コマンドで形式 2 のルールを作る：2.0 の雛形から／1.x の雛形を変換して／雛形なしで。変換（convert）と一覧（list --v2）。値の誤りは、エラーで止まる。"""
        import subprocess, sys, tempfile
        def run(*a):
            return subprocess.run([sys.executable, "-m", "nmahjong", "ruleset", *a], cwd=ROOT, capture_output=True, text=True)
        with tempfile.TemporaryDirectory() as d:
            r = run("new", "--from", "zoo-3p-2", "--name", "t-cli-a", "--set", 'game_rules.flow.dealer_pass={"kind":"forced","from_honba":5,"honba":"clear"}', "--out", d)
            self.assertEqual(r.returncode, 0, r.stderr)
            r = run("new", "--from", "tenhou-4p-hanchan-red", "--v2", "--name", "t-cli-b", "--set", 'game_rules.claims.precedence="first_declared_all"', "--out", d)
            self.assertEqual(r.returncode, 0, r.stderr)
            r = run("new", "--v2", "--tileset", "mpsz", "--name", "t-cli-c", "--set", 'game_rules.furiten.riichi="forbidden"', "--out", d)
            self.assertEqual(r.returncode, 0, r.stderr)
            r = run("new", "--from", "zoo-3p-2", "--name", "t-cli-d", "--set", "game_rules.scoring.honba=null", "--out", d)      # null は「その項目を書かない」
            self.assertEqual(r.returncode, 0, r.stderr)
            got = {}
            for fn in sorted(os.listdir(d)):
                rs = json.load(open(os.path.join(d, fn), encoding="utf-8")); got[rs["name"]] = rs
                self.assertEqual(rs["version"], "2"); R.validate(rs)
                self.assertNotIn("converted_from", rs.get("meta", {})); self.assertNotIn("unknown", rs)
            self.assertEqual(sorted(got), ["t-cli-a", "t-cli-b", "t-cli-c", "t-cli-d"])
            self.assertEqual(got["t-cli-a"]["game_rules"]["flow"]["dealer_pass"]["kind"], "forced")
            self.assertNotIn("honba", got["t-cli-d"]["game_rules"].get("scoring", {}))
            r = run("new", "--from", "zoo-3p-2", "--name", "t-cli-e", "--set", 'game_rules.furiten.riichi="x"', "--out", d)
            self.assertNotEqual(r.returncode, 0); self.assertIn("知らない値", r.stderr)
            r = run("new", "--from", "tenhou-4p-hanchan-red", "--v2", "--name", "t-cli-f", "--set", 'meta.note="abc"')      # --set meta.… は残る。出典は、書いていなければ入る
            self.assertEqual(r.returncode, 0, r.stderr); m = json.loads(r.stdout)["meta"]
            self.assertEqual(m["note"], "abc"); self.assertIn("--from tenhou-4p-hanchan-red", m["source"])
            r = run("new", "--from", "tenhou-4p-hanchan-red", "--v2", "--name", "t-cli-g", "--set", 'meta.source="my"')
            self.assertEqual(json.loads(r.stdout)["meta"], {"source": "my"})
            r = run("new", "--from", "tenhou-4p-hanchan-red", "--v2", "--name", "t-cli-h", "--set", "game_rules.marks.red.effects.0=null")      # 並びの要素への null は、黙って通さない
            self.assertNotEqual(r.returncode, 0); self.assertIn("並びの要素", r.stderr)
            r = run("convert", "kenko")
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(json.loads(r.stdout)["id"], [x for x in R2.bundled2() if x["name"] == "kenko"][0]["id"])
            r = run("list", "--v2")
            self.assertEqual(sum(1 for ln in r.stdout.splitlines() if " 2   M=" in ln), len(R2.bundled2()))

    def test_V2_20_missing_required_messages(self):
        """必須の項目が抜けたルールは、「…: 必須」と言ってはじく（例外の名前の文にしない）。"""
        by = {r["name"]: r for r in R2.bundled2()}
        def bad(name, path, key):
            v = copy.deepcopy(by[name]); cur = v
            for k in path: cur = cur[k]
            cur.pop(key)
            with self.assertRaises(R.ValidationError) as cm: R.validate(v)
            return str(cm.exception)
        m = bad("tenhou-4p-hanchan-red", ["game_rules", "penalties", "acts", "noten_riichi", "found", 0, "results", 0], "name")
        self.assertIn("/game_rules/penalties/acts/noten_riichi/found/0/results/0/name: 必須", m); self.assertNotIn("KeyError", m)
        m = bad("tenhou-4p-hanchan-red", ["settlement", "external_points", 0], "system")
        self.assertIn("/settlement/external_points/0/system: 必須", m)
        m = bad("akagi", ["game_rules", "marks", "clear"], "effects")
        self.assertIn("/game_rules/marks/clear/effects: 必須", m)

    def test_V2_21_js_testdata_is_current(self):
        """JavaScript との突き合わせ用のデータ（js/testdata/rs2.json）の答えが、今の Python の答えと同じ（作り直し忘れを見つける）。"""
        path = os.path.join(ROOT, "js", "testdata", "rs2.json")
        if not os.path.exists(path):
            self.skipTest("js/testdata/rs2.json が無い")
        import importlib.util
        spec = importlib.util.spec_from_file_location("gen_rs2", os.path.join(ROOT, "tools", "gen_js_rs2_testdata.py")); gen = importlib.util.module_from_spec(spec); spec.loader.exec_module(gen)
        d = json.load(open(path, encoding="utf-8"))
        self.assertGreaterEqual(len(d["cases"]), 3000)
        for i, c in enumerate(d["cases"][:400] + d["cases"][-200:]):
            self.assertEqual(gen.answer(gen.apply(d["bases"][c["b"]], c["ops"])), c["a"], i)
        for c in d["texts"]:
            self.assertEqual(gen.text_answer(c["t"]), c["a"], c["t"][:40])
        import glob                                                       # まとめたファイルが、部品（js/src/rs2_*.js）と同梱のルールから作ったものと同じ（作り直し忘れを見つける）
        parts = "".join(open(f, encoding="utf-8").read() for f in sorted(glob.glob(os.path.join(ROOT, "js", "src", "rs2_*.js"))))
        self.assertEqual(open(os.path.join(ROOT, "js", "nmahjong-ruleset2.js"), encoding="utf-8").read(), parts)
        b2 = open(os.path.join(ROOT, "js", "bundled2.js"), encoding="utf-8").read()
        self.assertIn(json.dumps(sorted(R2.bundled2(), key=lambda r: r["name"]), ensure_ascii=False, separators=(",", ":")), b2)

    def test_V2_22_odd_keys_and_strings(self):
        """キー __proto__ と孤立サロゲートは、どこにあってもはじく（拡張の中も）。JavaScript が元から持つ名前のキーは、ほかの知らないキーと同じ扱い。
        引き継ぐ項目が形にならない時、正しい unknown の道筋まで誤りと言わない。"""
        base = [r for r in R2.bundled2() if r["name"] == "tenhou-4p-hanchan-red"][0]
        def err(f):
            v = copy.deepcopy(base); v.pop("id"); f(v)
            try: R.validate(R.finalize(v)); return None
            except R.ValidationError as e: return str(e)
        self.assertIn("キー __proto__ は書けない", err(lambda v: v["game_rules"]["penalties"]["acts"]["empty_call"]["declared"][0]["results"][0].update({"__proto__": {"zzz": 1}})))
        self.assertIn("キー __proto__ は書けない", err(lambda v: v["game_rules"]["marks"].update({"__proto__": {"effects": ["dora"]}})))
        for k in ("constructor", "toString", "valueOf", "hasOwnProperty"):
            self.assertIn(f"game_rules.flow.{k}: 未知の項目", err(lambda v, k=k: v["game_rules"]["flow"].update({k: 1})))
        self.assertIn("孤立サロゲート", err(lambda v: v.update(extensions={"org.example.x": {"required": False, "note": "\ud83d"}})))
        self.assertIsNone(err(lambda v: v.update(extensions={"org.example.x": {"required": False, "note": "\U0001f600"}})))
        e = err(lambda v: (v["game_rules"]["flow"].update({"nope": 1}), v.update(unknown=sorted(set(v.get("unknown", [])) | {"/settlement/uma"}))))
        self.assertIn("game_rules.flow.nope: 未知の項目", e); self.assertNotIn("/unknown: 存在しない道筋", e)

    def test_V2_7_simultaneous_same_result(self):
        """全員に同時に聞いても、1 人ずつ聞いた時と同じ対局になる（Issue #6。聞き方だけが違う）。"""
        rs = R.find(name="tenhou-4p-hanchan-red"); ts = tileset.find(id=rs["tileset"]["id"])
        out = []
        for sim in (False, True):
            ps = {s: gateway.FunctionPlayer(bots.make_caller(f"7{s}", {"hora": 1.0, "reach": 1.0})) for s in range(4)}
            rec = dealer.Dealer(rs, ts, players=ps, simultaneous=sim).play(lambda k, st: wall.build(ts, f"sim-{k}"))
            out.append([rd["events"] for rd in rec["rounds"]])
        self.assertEqual(out[0], out[1])

    def test_V2_23_ron_does_not_wait_for_callers(self):
        """全員に同時に聞く時：ロンが出たら、ポン・カン・チーしかできない人の答えを待たない。ロンできる人の答えは待つ（ダブロン）（Issue #6）。"""
        import threading, time
        rs = R.find(name="tenhou-4p-hanchan-red"); ts = tileset.find(id=rs["tileset"]["id"])
        hold = threading.Event(); cancelled = []

        class P:                                     # 打ち手の代わり：cancel を持つ
            def __init__(self, s): self.s = s
            def cancel(self, info): cancelled.append((self.s, info["phase"], info["at"]))
        d = dealer.Dealer(rs, ts, players={s: P(s) for s in range(4)}, simultaneous=True)
        d.rc.rec = {"rounds": [{"index": 0, "events": []}]}
        PON, RON, PASS = {"type": "pon", "tiles": [1, 2]}, {"type": "ron"}, {"type": "pass"}

        def run(legal, answer):
            d._legal = lambda s, ph, at: legal[s]
            def prep(s, ph, at, legal=None):
                def fin(started=None, abandoned=None):
                    if started is not None: started.set()
                    r = answer(s)
                    return PASS if abandoned is not None and abandoned() else r
                return fin
            d.gw.prepare = prep
            t0 = time.time(); out = d._ask_reactions(0, 7); return out, time.time() - t0
        # (1) 席 1 はポンだけ（考え続ける）、席 2 がすぐロン、席 3 は少し遅れてロン：席 1 を待たずに、ロン 2 人が返る
        def a1(s):
            if s == 1: hold.wait(20); return PON
            if s == 3: time.sleep(0.3)
            return RON
        out, dt = run({1: [PON, PASS], 2: [RON, PASS], 3: [RON, PASS]}, a1)
        self.assertEqual(out, [(2, RON), (3, RON)]); self.assertGreaterEqual(dt, 0.25); self.assertLess(dt, 5)
        self.assertEqual(cancelled, [(1, "C", 7)])               # 待たなかった席には、問いが無効になったと知らせる
        hold.set()
        # (2) ロンできる人が見送り、ポンの人が遅い：ロンは出ていないので、全員を待つ
        out, dt = run({1: [PON, PASS], 2: [RON, PASS], 3: [PASS]}, lambda s: (time.sleep(0.3), PON)[1] if s == 1 else PASS)
        self.assertEqual(out, [(1, PON)]); self.assertGreaterEqual(dt, 0.25)
        # (3) ロンの人が先に答え、もう 1 人のロンできる人は見送り（遅い）：その見送りを待ってから返る
        out, dt = run({1: [RON, PASS], 2: [RON, PASS], 3: [PON, PASS]}, lambda s: RON if s == 1 else (time.sleep(0.3), PASS)[1] if s == 2 else (time.sleep(0.05), PON)[1])
        self.assertEqual([x for x in out if x[1]["type"] == "ron"], [(1, RON)]); self.assertGreaterEqual(dt, 0.25)
        # (4) 打ち手のエラーは、元の糸で投げ直す
        def a4(s):
            if s == 2: raise ValueError("x")
            return PASS
        with self.assertRaises(ValueError): run({1: [PON, PASS], 2: [RON, PASS], 3: [PASS]}, a4)
        # (5) 知らせ（cancel）を受け取れない打ち手は、ロンが出ても待つ（別プログラムの打ち手は、前の問いの答えが後から届くと、次の問いの答えと取り違える）
        d.gw.players[1] = object(); del cancelled[:]
        out, dt = run({1: [PON, PASS], 2: [RON, PASS], 3: [PASS]}, lambda s: (time.sleep(0.3), PON)[1] if s == 1 else RON)
        self.assertEqual(out, [(1, PON), (2, RON)]); self.assertGreaterEqual(dt, 0.25); self.assertEqual(cancelled, [])

    def test_V2_25_simultaneous_with_players(self):
        """全員に同時に聞く：報告（Issue #6）の配牌で、ポンを考える席がいても、ロンの席はすぐ聞かれる。cancel を持つ打ち手なら、ロンで局がすぐ終わる。
        別プログラムの打ち手（cancel なし）でも止まらず、1 人ずつ聞いた時と同じ対局になる。問いの数は、聞き方によらず同じ。"""
        import sys, tempfile, time
        rs = R.find(name="zoo-3p"); ts = tileset.find(id=rs["tileset"]["id"])
        def order():
            pool = {}
            for t in ts["tiles"]: pool.setdefault(t["kind"], []).append(t["id"])
            take = lambda s: [pool[k].pop() for k in s.split()]
            hands = take("E E S S W W N N P P C C 1m") + take("F F 2p 4p 6p 8p 2s 4s 6s 8s 9m 1m 3p") + take("1p 1p 1p 9p 9p 9p 9s 9s 9s 1s 1s 1s F")
            return hands + take("7s 5p 3s F") + [x for v in pool.values() for x in v]
        def game(sim, think, cancel):
            t0 = time.time(); log = []; told = []
            def seat(n):
                def f(msg):
                    acts = msg["request"]["possible_actions"]; kinds = [a["type"] for a in acts]
                    if "hora" in kinds: log.append(("ron", n, time.time() - t0)); return next(a for a in acts if a["type"] == "hora")
                    if "pon" in kinds: log.append(("pon", n, time.time() - t0)); time.sleep(think)
                    cut = [a for a in acts if a["type"] == "dahai" and a["tile"] == msg["obs"]["drawn"]]
                    return cut[0] if cut else next(a for a in acts if a["type"] == "none")
                return f
            ps = {s: gateway.FunctionPlayer(seat(s), cancel=(lambda info: told.append(info["seat"])) if cancel else None) for s in range(3)}
            d = dealer.Dealer(rs, ts, players=ps, simultaneous=sim)
            class Stop(Exception): pass
            n = [0]
            def prov(k, st):
                n[0] += 1
                if n[0] > 1: log.append(("end", None, time.time() - t0)); raise Stop()
                return wall.build_observed(ts, order())
            try: d.play(prov)
            except Stop: pass
            return log, told, d.gw.requests, [e for e in d.rc.rec["rounds"][0]["events"]]
        seq = game(False, 0.0, False)
        a = game(True, 0.6, False)                    # cancel なし：ロンの席はすぐ聞かれる。局の終わりは、ポンの席の答えを待つ
        self.assertLess([t for k, n, t in a[0] if k == "ron"][0], 0.3); self.assertGreaterEqual([t for k, n, t in a[0] if k == "end"][0], 0.5); self.assertEqual(a[1], [])
        b = game(True, 0.6, True)                     # cancel あり：ロンで局がすぐ終わり、ポンの席に知らせが届く
        self.assertLess([t for k, n, t in b[0] if k == "end"][0], 0.3); self.assertEqual(b[1], [1])
        self.assertEqual([a[2], b[2]], [seq[2], seq[2]]); self.assertEqual(a[3], seq[3]); self.assertEqual(b[3], seq[3])      # 問いの数と、局の出来事は同じ
        time.sleep(0.7)                               # 待たなかった席の答えが後から届いても、何も起きない
        # 別プログラムの打ち手（ProcessPlayer。cancel なし）：同時に聞いても止まらず、1 人ずつ聞いた時と同じ記録になる
        child = os.path.join(tempfile.mkdtemp(), "child.py")
        with open(child, "w", encoding="utf-8") as f:
            f.write("import json, sys, time\nfor line in sys.stdin:\n    m = json.loads(line)\n    if 'possible_actions' not in m: continue\n    acts = m['possible_actions']; kinds = [a['type'] for a in acts]\n"
                    "    if 'hora' in kinds: a = next(x for x in acts if x['type'] == 'hora')\n    else:\n        if 'pon' in kinds: time.sleep(0.4)\n"
                    "        no = [x for x in acts if x['type'] == 'none']; cut = [x for x in acts if x['type'] == 'dahai']\n        a = no[0] if no else (cut[-1] if cut else acts[0])\n    print(json.dumps(a), flush=True)\n")
        recs = []
        for sim in (False, True):
            ps = {s: gateway.ProcessPlayer([sys.executable, child]) for s in range(3)}
            d = dealer.Dealer(rs, ts, players=ps, simultaneous=sim)
            walls = [order()]
            try:
                rec = d.play(lambda k, st: wall.build_observed(ts, walls[0]) if k == 0 else wall.build(ts, f"pp-{k}"))
            finally:
                for p in ps.values(): p.close()
            recs.append(([rd["events"] for rd in rec["rounds"]], d.gw.requests))
        self.assertEqual(recs[0], recs[1])

    def test_V2_24_reserved_negative_rejected_in_1x(self):
        """補充用の牌を取り分けるルールで、カンドラの位置を負の値で書いた 1.x のルールは、検査で断る。検査を通さずに渡しても、対局を始めない。2.0 は kan_shrink で書ける（Issue #10）。"""
        sets = {"wall_rules.dead_wall": 10, "wall_rules.dora_indicator": [0], "wall_rules.ura_indicator": [1], "wall_rules.rinshan": [8, 9, 6, 7, 4, 5, 2, 3],
                "wall_rules.rinshan_reserved": True, "wall_rules.kan_dora": [-2, -4, -6, -8], "wall_rules.kan_ura": [-1, -3, -5, -7]}
        rs = R.new_from(R.find(name="tenhou-3p"), "reserved-test", sets)
        with self.assertRaises(R.ValidationError) as c: R.validate(rs)
        self.assertIn("rinshan_reserved: true のとき、kan_dora・kan_ura に負の位置は書けない", str(c.exception))
        with self.assertRaises(R.ValidationError): recorder.Recorder(rs, tileset.find(id=rs["tileset"]["id"]))
        ok = R.new_from(R.find(name="tenhou-3p"), "reserved-ok", dict(sets, **{"wall_rules.kan_dora": [6, 4, 2, 0], "wall_rules.kan_ura": [7, 5, 3, 1], "wall_rules.rinshan": [8, 9]}))
        try: R.validate(ok)                           # 負の位置が無ければ、この決まりでは断らない（ほかの決まりで断られるのは構わない）
        except R.ValidationError as e: self.assertNotIn("負の位置は書けない", str(e))
        for r in R2.bundled2() + R.bundled(): R.validate(r)      # 同梱は 1 本も断らない
        v2 = R2.convert(R.find(name="tenhou-3p")); w = dict(v2["wall_rules"], dead_wall=10, dora_indicator=[0], ura_indicator=[1], rinshan=[8, 9, 6, 7, 4, 5, 2, 3], rinshan_reserved=True, kan_dora=[-2, -4, -6, -8], kan_ura=[-1, -3, -5, -7])
        mk = lambda extra: R.finalize(dict({k: v for k, v in v2.items() if k not in ("id", "unknown", "meta")}, name="reserved-v2", wall_rules=dict(w, **extra)))
        self.assertRaises(R.ValidationError, R.validate, mk({}))
        R.validate(mk({"kan_shrink": 2})); recorder.Recorder(mk({"kan_shrink": 2}), tileset.find(id=v2["tileset"]["id"]))


if __name__ == "__main__":
    unittest.main()
