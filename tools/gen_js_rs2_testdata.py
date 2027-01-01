"""ruleset 2.0 の検査の突き合わせ用データ js/testdata/rs2.json を作る（Python の答えを書き出す。js/test_ruleset2.js が JS の答えと比べる）。
元にするルール（同梱の 2.0 と、この道具の中で作る見本）に、種から決まる変異（項目を消す・値を替える・足す・unknown を足す）を当て、
1 件ごとに、Python の検査の結果（通る／通らない、id、正規形、時間を除いた id、エラーの文）を書く。
使い方：python3 tools/gen_js_rs2_testdata.py [件数（既定 4000）] [--extra DIR …（元にするルールを足す。書き出すファイルは --out で変える）] [--out FILE]"""
import copy, glob, hashlib, json, os, random, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from nmahjong import ruleset as R, ruleset2 as R2          # noqa: E402
from nmahjong.canon import canonical_json                  # noqa: E402


def samples():
    """罰・時間・マナー・参加費を広く使った見本（出典は無い。検査の枝を踏むためのもの）。"""
    by = {r["name"]: r for r in R2.bundled2()}
    out = []
    a = copy.deepcopy(by["tenhou-4p-hanchan-red"]); a.pop("id"); a["name"] = "sample-a"; a["meta"] = {"note": "見本"}
    g = a["game_rules"]
    g["furiten"] = {"riichi": "forbidden", "same_turn": "until_own_draw_discard", "riichi_pass": {"allowed": False}, "tsumo": {"river": False}}
    g["claims"] = {"audible": "required", "precedence": "first_declared_calls", "simultaneous": {"window_ms": 500}}
    g["penalties"] = {"results": {"chombo": {"standard": {"pay": {"kind": "points", "dealer_offender": {"to_each": 4000}, "non_dealer_offender": {"to_dealer": 4000, "to_non_dealer": 2000}},
                                                         "replay": False, "honba_increase": True, "dealer_on_own": "passes_except_last_round", "dealer_on_other": "stays", "riichi_sticks": "kyotaku"},
                                            "minor": {"pay": {"kind": "points", "dealer_offender": {"to_each": 2000}, "non_dealer_offender": {"to_dealer": 2000, "to_non_dealer": 1000}},
                                                      "replay": False, "honba_increase": False, "dealer_on_own": "stays", "dealer_on_other": "stays", "riichi_sticks": "kyotaku"}},
                                 "agari_houki": {"calls": True}, "warnings": {"yellow": {"count": 2, "scope": "day", "then": {"kind": "agari_houki", "scope": "next_hand"}, "repeat": True}}},
                     "acts": {"false_ron": {"declared": [{"results": [{"kind": "kyotaku", "value": 1000}, {"kind": "agari_houki", "scope": "this_hand"}]}], "revealed": [{"results": [{"kind": "chombo", "name": "standard"}]}]},
                              "empty_call": {"declared": [{"when": {"declaration": ["chi"]}, "results": [{"kind": "kyotaku", "value": 1000}]}, {"results": [{"kind": "agari_houki", "scope": "this_hand"}]}]},
                              "noten_riichi": {"found": [{"when": {"within_deadline": "withdraw_noten_riichi"}, "results": [{"kind": "kyotaku", "value": 1000}, {"kind": "agari_houki", "scope": "this_hand"}]},
                                                         {"results": [{"kind": "chombo", "name": "standard", "enforce": "at_exhaustive_draw"}]}]},
                              "furiten_riichi": {"found": [{"results": [{"kind": "chombo", "name": "minor", "enforce": "at_exhaustive_draw"}]}]},
                              "pass_after_riichi": {"found": [{"results": [{"kind": "chombo", "name": "standard"}]}]},
                              "shown_tile": {"found": [{"when": {"tiles_max": 1}, "results": [{"kind": "warning", "level": "yellow"}]}, {"when": {"intentional": True}, "results": [{"kind": "ron_restricted", "tiles": "involved_tile"}, {"kind": "pay_others", "value": 100, "per": "tile"}]},
                                                       {"results": [{"kind": "choice", "options": [[{"kind": "agari_houki", "scope": "this_hand"}], [{"kind": "deduct", "unit": "pt", "value": 10}]]}]}]},
                              "tahai": {"found": [{"when": {"within_deadline": "correct_tahai"}, "results": [{"kind": "correct"}]}, {"results": [{"kind": "agari_houki", "scope": "this_hand"}]}]},
                              "other_conduct": {"found": [{"when": {"conduct": ["no_criticism", "score_call"]}, "results": [{"kind": "warning", "level": "yellow"}]}]},
                              "houki_declaration": {"found": [{"when": {"declaration": ["riichi"]}, "results": [{"kind": "kyotaku", "value": 1000}]}]}}}
    a["settlement"]["fees"] = [{"when": "game", "who": "by_rank", "unit": "chips", "by_rank": [0, 1, 2, 3], "to": "venue"}, {"when": "win", "who": "winner", "unit": "points", "value": 300, "to": "top"}]
    a["timing"] = {"deadlines": {"ron": {"events": ["next_draw", "call_started"]}, "withdraw_noten_riichi": {"events": ["lower_seat_discard"], "within_ms": 5000}, "correct_tahai": {"own_discards": 1},
                                 "correct_declaration": "not_allowed"},
                   "game": {"limit_ms": 3600000, "then": {"during_hand": 1, "between_hands": 0}},
                   "clocks": {"turn_start": "draw", "rounding": {"unit_ms": 1000, "mode": "floor"}, "min_spend_ms": 1000, "unmeasured": "none", "pause_on_declaration": {"riichi": "until_next_draw", "call": "until_exposed"},
                              "sets": [{"applies_to": {"seat_kind": "ai", "role": "any"}, "stages": [{"cap_ms": 3000}],
                                        "scenes": {"response": {"clock": "asked_seats", "uses_bank": False, "increment": False, "cap_ms": 2000}, "after_kan": {"restart_free": False}}},
                                       {"applies_to": {"seat_kind": "human", "role": "any"},
                                        "stages": [{"moves": 20, "carry_over": True, "free_ms": 5000, "bank": {"initial_ms": 600000, "restore": "never"}, "increment": {"ms": 5000, "max": "none", "on_auto_action": False}},
                                                   {"free_ms": 5000, "bank": {"initial_ms": 300000, "restore": "never", "reset": {"value_ms": 20000, "effective": "next_hand", "times": 2}}, "periods": {"count": 3, "ms": 30000, "moves": 1, "consume": "on_exceed"}, "cap_ms": 120000}],
                                        "scenes": {"response": {"clock": "asked_seats", "uses_bank": True, "increment": True, "free_ms": 3000, "cap_ms": 30000}, "after_kan": {"restart_free": True},
                                                   "hand_first_move": {"cap_ms": 60000}, "result_confirm": {"uses_bank": False, "cap_ms": 15000}}}]},
                   "expiry": {"move": {"action": "auto_discard", "results": [{"kind": "warning", "level": "yellow"}], "rest_of_hand": "normal"},
                              "move_cap": {"action": "continue", "results": [{"kind": "deduct", "unit": "points", "value": 1000}], "rest_of_hand": "normal"},
                              "response": {"action": "auto_pass", "results": [{"kind": "none"}]}, "idle": {"after_ms": 60000, "then": "auto_discard_mode"},
                              "slow_play": {"limit": {"by": "adjudicator"}, "results": [{"kind": "warning", "level": "yellow"}]}}}
    a["manners"] = {"items": ["audible_declaration", "six_per_row"], "text": [{"lang": "ja", "text": "長考は一言断る"}]}
    a["extensions"] = {"org.example.room": {"required": False, "note": "x"}}
    a["unknown"] = sorted(set(a.get("unknown", [])) | {"/timing/expiry/idle/after_ms"}); del a["timing"]["expiry"]["idle"]["after_ms"]
    out.append(a)
    b = copy.deepcopy(by["zoo-3p-2"]); b.pop("id"); b["name"] = "sample-b"; b["meta"] = {"source": ["見本"], "spec": {"written": "2.0", "requires": "2.0"}}
    b["game_rules"].setdefault("flow", {})["dealer_pass"] = {"kind": "optional", "from_honba": 5, "honba": "keep"}
    b["game_rules"]["dora"] = dict(b["game_rules"].get("dora", {}), rule={"ura": "same"}, cycle="full", spread="same_number", no_next="self")
    b["game_rules"]["yaku"] = dict(b["game_rules"].get("yaku", {}), common_winds=["E"])
    b["game_rules"]["marks"] = dict(b["game_rules"].get("marks", {}), clear={"effects": ["visible"], "visible_where": ["draw", "wall"]})
    b["timing"] = {"clocks": "none", "game": "none"}
    if b["settlement"].get("chips"): b["settlement"]["chips_cap"] = {"per_win": 10, "per_game": 50}
    out.append(b)
    res = []
    for r in out:
        try:
            f = R.finalize(r); R.validate(f); res.append(f)
        except Exception as e:                                   # 見本が検査を通らない時も、元として使う（通らない形の突き合わせになる）
            r["id"] = "sha256:" + "0" * 64; res.append(r)
            print("見本が通らない:", r["name"], str(e)[:300], file=sys.stderr)
    return res


POOL = [0, 1, 2, -1, 3, 20, 30, 1000, 25000, 0.5, 1.5, True, False, None, "", "none", "x", "all", "E", "N", "allowed", "forbidden", "standard", "hand", "draw", "ron", "kan", "chi",
        [], {}, ["E"], ["N", "N"], {"x": 1}, [1, 2], ["hand", "draw"], {"kind": "none"}, {"enabled": True}, {"enabled": False}]


ODD_KEYS = ["__proto__", "constructor", "toString", "valueOf", "hasOwnProperty", "1", "10", "2"]      # JavaScript が元から持つ名前と、整数に見える名前


def paths(v, pre=()):
    out = [pre]
    if isinstance(v, dict):
        for k, x in v.items(): out += paths(x, pre + (k,))
    elif isinstance(v, list):
        for i, x in enumerate(v): out += paths(x, pre + (i,))
    return out


def get(v, p):
    for k in p: v = v[k]
    return v


def apply(base, ops):
    """変異を当てる（JS の test_ruleset2.js に、同じ決まりの写しがある）。当てられない op は飛ばす。"""
    v = copy.deepcopy(base)
    for op in ops:
        p = op["p"]
        try:
            par = get(v, p[:-1]) if p else None
            if op["op"] == "set":
                if not p: continue
                if isinstance(par, list):
                    if isinstance(p[-1], int) and 0 <= p[-1] < len(par): par[p[-1]] = copy.deepcopy(op["v"])
                elif isinstance(par, dict) and isinstance(p[-1], str): par[p[-1]] = copy.deepcopy(op["v"])
            elif op["op"] == "del":
                if isinstance(par, list):
                    if isinstance(p[-1], int) and 0 <= p[-1] < len(par): del par[p[-1]]
                elif isinstance(par, dict): par.pop(p[-1], None)
            elif op["op"] == "dup":
                if isinstance(par, list) and isinstance(p[-1], int) and 0 <= p[-1] < len(par): par.append(copy.deepcopy(par[p[-1]]))
            elif op["op"] == "rev":
                t = get(v, p)
                if isinstance(t, list): t.reverse()
            elif op["op"] == "unk":
                u = v.get("unknown") if isinstance(v.get("unknown"), list) else []
                v["unknown"] = u + [op["v"]]
        except (KeyError, IndexError, TypeError):
            continue
    return v


def answer(rs):
    a = {}
    try:
        n, i, _ = R2.validate(rs); a.update(ok=True, id=i)
    except R2.Bad as e:
        a.update(ok=False, err=str(e))
    try:
        n = R2.normal_form(rs); a["nf"] = hashlib.sha256(canonical_json(n)).hexdigest()[:16]; a["nft"] = R2.id_without_time(rs)[7:23]
    except R2.Bad as e:
        a["nferr"] = str(e)
    return a


TEXTS = ['{"a":1,"a":2}', '{"a":{"b":1,"b":1}}', '[NaN]', '[Infinity]', '[-Infinity]', '[1e999]', '[123456789012345678]', '[9007199254740991]', '[9007199254740993]', '[1.0, 2.50, -0, 1e2]',
         '[' * 41 + ']' * 41, '[' * 40 + ']' * 40, '{"a":[1,2,{"b":null,"c":true,"d":false}],"e":"\\u3042\\n"}', '{"a":1,}', '[1 2]', '', 'nul', ' {"x" : [ ] } ', '"x"', '01', '{"a":1}x', '["\t"]']


def text_answer(t):
    try: return {"ok": True, "v": canonical_json(R2._intify(R2.loads(t))).decode("utf-8")}
    except R2.Bad as e:
        m = str(e)          # JSON の書き方の誤りの文は、Python の版で変わるので、頭の決まった所だけを書く
        return {"ok": False, "err": "JSON として読めない" if m.startswith("JSON として読めない") else m}
    except Exception as e: return {"ok": False, "err": "（" + type(e).__name__ + "）"}


def main():
    args = sys.argv[1:]; n = 4000; extra = []; out = os.path.join(ROOT, "js", "testdata", "rs2.json")
    while args:
        x = args.pop(0)
        if x == "--extra": extra.append(args.pop(0))
        elif x == "--out": out = args.pop(0)
        else: n = int(x)
    bases = sorted(R2.bundled2(), key=lambda r: r["name"]) + samples()
    for d in extra:
        for f in sorted(glob.glob(os.path.join(d, "*.ruleset.json"))): bases.append(json.load(open(f, encoding="utf-8")))
    allvals = {}
    for b in bases:
        for p in paths(b):
            if p and isinstance(p[-1], str): allvals.setdefault(p[-1], []).append(get(b, p))
    rnd = random.Random(20270101)
    cases = [{"b": i, "ops": []} for i in range(len(bases))]
    while len(cases) < n:
        bi = rnd.randrange(len(bases)); b = bases[bi]; ps = paths(b); ops = []
        for _ in range(rnd.choice([1, 1, 1, 2, 2, 3])):
            p = list(rnd.choice(ps)); r = rnd.random()
            if r < 0.30 and p: ops.append({"op": "del", "p": p})
            elif r < 0.55 and p:
                k = p[-1]; cand = allvals.get(k) if isinstance(k, str) and rnd.random() < 0.6 else None
                ops.append({"op": "set", "p": p, "v": copy.deepcopy(rnd.choice(cand)) if cand else rnd.choice(POOL)})
            elif r < 0.70:
                k = rnd.choice(ODD_KEYS) if rnd.random() < 0.15 else rnd.choice(list(allvals)); ops.append({"op": "set", "p": p + [k], "v": copy.deepcopy(rnd.choice(allvals[k])) if k in allvals and rnd.random() < 0.7 else rnd.choice(POOL)})
            elif r < 0.78 and p: ops.append({"op": "dup", "p": p})
            elif r < 0.84: ops.append({"op": "rev", "p": p})
            else:
                q = list(rnd.choice(ps))
                if rnd.random() < 0.5 and q: ops.append({"op": "del", "p": q})
                tail = rnd.choice(["", "", "/x", "/0", "/when", "/value", "/results"])
                ops.append({"op": "unk", "p": [], "v": ("/" + "/".join(str(x) for x in q) if q else "/tileset") + tail})
        cases.append({"b": bi, "ops": ops})
    stat = {"ok": 0, "ng": 0, "nfng": 0}
    for c in cases:
        c["a"] = answer(apply(bases[c["b"]], c["ops"]))
        stat["ok" if c["a"]["ok"] else "ng"] += 1; stat["nfng"] += "nferr" in c["a"]
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"bases": bases, "cases": cases, "texts": [{"t": t, "a": text_answer(t)} for t in TEXTS]}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{os.path.relpath(out, ROOT)}（元 {len(bases)}、件数 {len(cases)}：通る {stat['ok']}、通らない {stat['ng']}、うち正規形にならない {stat['nfng']}）")


if __name__ == "__main__": main()
