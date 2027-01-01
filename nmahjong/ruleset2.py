"""ruleset 2.0：形の検査・正規形・id・時間を除いた id・1.x からの変換（docs/spec/ruleset-2.0_JA.md）。

1.1.1 から引き継ぐ項目の検査は ruleset.py（1.x の検証器）を呼ぶ。対局を動かす部分（judge・dealer など）には、
engine_form() が「1.x の正規形に、2.0 で足した項目を重ねた形」を渡す。
"""
import json, copy, re, os, math
from . import ruleset as R
from .canon import canonical_json, sha256_id

ABSENT = object()


class Bad(Exception):
    pass


def cj(v):
    return canonical_json(v)


# ---------------------------------------------------------------- 形の部品
def E(*vals): return {"t": "enum", "v": list(vals)}
def I(lo=0): return {"t": "int", "lo": lo}
B = {"t": "bool"}
def U(*alts): return {"t": "union", "alts": list(alts)}
def A(node, mode, lo=0, uniq=None): return {"t": "arr", "node": node, "mode": mode, "lo": lo, "uniq": uniq}
def MAP(keys, node): return {"t": "map", "keys": keys, "node": node}          # 丸ごと 1 つの値。空は書けない（既定値が {} の時を除く）
def O(fields, cons=()): return {"t": "obj", "f": fields, "cons": list(cons)}  # fields: name -> (種別, 形, 既定値)
def T(tag, variants, common=None): return {"t": "tag", "tag": tag, "v": variants, "common": common or {}}
def D(node, default): return ("D", node, default)      # 既定値あり：書かない＝既定値。既定値と等しい値は正規形で取り除く
def M(node): return ("M", node, None)                  # 必須：親を書いたら必ず書く
def P(node): return ("P", node, None)                  # 部品：書かない＝その部品は無い
def X(node): return ("X", node, None)                  # 定めない：書かない＝このルールは決めていない


def is_int(v): return isinstance(v, int) and not isinstance(v, bool)
def NUM(lo=None): return {"t": "num", "lo": lo}
def STR(pat=None): return {"t": "str", "pat": pat}
NULL = {"t": "null"}
def CONST(v): return {"t": "const", "v": v}
def dec_ok(x): return math.isfinite(x) and abs(x) <= 2147483.648 and round(x * 1000) / 1000 == x


def norm(node, v, path):
    """正規形にする（集合を並べ、既定値と等しい値を取り除く）。形が合わなければ Bad。"""
    t = node["t"]
    if t == "enum":
        if not isinstance(v, str) or v not in node["v"]:
            raise Bad(f"{path}: 知らない値 {v!r}（{node['v']}）")
        return v
    if t == "int":
        if isinstance(v, float) and math.isfinite(v) and v == int(v): v = int(v)
        if not is_int(v) or v < node["lo"] or abs(v) > 2**53 - 1:
            raise Bad(f"{path}: {node['lo']} 以上の整数")
        return v
    if t == "bool":
        if not isinstance(v, bool): raise Bad(f"{path}: 真偽")
        return v
    if t == "num":
        if isinstance(v, bool) or not isinstance(v, (int, float)) or (isinstance(v, float) and not dec_ok(v)) or (node["lo"] is not None and v < node["lo"]):
            raise Bad(f"{path}: 数（小数は 3 桁まで）" + (f"、{node['lo']} 以上" if node["lo"] is not None else ""))
        return int(v) if v == int(v) else v
    if t == "str":
        if not isinstance(v, str) or v == "" or (node["pat"] and not re.fullmatch(node["pat"], v)): raise Bad(f"{path}: 文字列" + (f"（{node['pat']}）" if node["pat"] else ""))
        return v
    if t == "null":
        if v is not None: raise Bad(f"{path}: null")
        return v
    if t == "const":
        if type(v) is not type(node["v"]) or v != node["v"]: raise Bad(f"{path}: {node['v']!r} だけ")
        return v
    if t == "union":
        msgs = []
        for alt in node["alts"]:
            try: return norm(alt, v, path)
            except Bad as e: msgs.append(str(e))
        raise Bad(msgs[-1] if isinstance(v, dict) else f"{path}: 知らない値 {v!r}")
    if t == "arr":
        if not isinstance(v, list): raise Bad(f"{path}: 並び")
        out = [norm(node["node"], x, f"{path}/{i}") for i, x in enumerate(v)]
        if any(x == {} or x == [] for x in out): raise Bad(f"{path}: 空の要素は書いてはならない")
        if len(out) < node["lo"]: raise Bad(f"{path}: {node['lo']} 個以上")
        if node["mode"] == "set":
            out.sort(key=(lambda x: x) if all(isinstance(x, str) for x in out) else cj)
            keys = [cj(node["uniq"](x)) if node["uniq"] else cj(x) for x in out]
            if len(set(keys)) != len(keys): raise Bad(f"{path}: 同じ要素を 2 回書いてはならない")
        return out
    if t == "map":
        if not isinstance(v, dict): raise Bad(f"{path}: 入れ物")
        out = {}
        for k, x in v.items():
            if isinstance(node["keys"], list):
                if k not in node["keys"]: raise Bad(f"{path}/{k}: 知らない名前")
            elif not re.fullmatch(node["keys"], k): raise Bad(f"{path}/{k}: 名前に使えない文字")
            out[k] = norm(node["node"], x, f"{path}/{k}")
            if out[k] == {} or out[k] == []: raise Bad(f"{path}/{k}: 空は書いてはならない")
        return out
    if t == "tag":
        if not isinstance(v, dict) or not isinstance(v.get(node["tag"]), str) or v[node["tag"]] not in node["v"]:
            raise Bad(f"{path}: {node['tag']} は {list(node['v'])} のどれか")
        fields = dict(node["common"]); fields.update(node["v"][v[node["tag"]]])
        out = norm(O(fields), {k: x for k, x in v.items() if k != node["tag"]}, path)
        out[node["tag"]] = v[node["tag"]]
        return out
    if t == "obj":
        if not isinstance(v, dict): raise Bad(f"{path}: 入れ物")
        out = {}
        for k, x in v.items():
            if k not in node["f"]: raise Bad(f"{path}/{k}: 知らない項目")
            kind, child, default = node["f"][k]
            nv = norm(child, x, f"{path}/{k}")
            if kind == "D":
                if nv == norm(child, default, f"{path}/{k}"): continue
            elif nv == {} or nv == []:
                raise Bad(f"{path}/{k}: 空は書いてはならない")
            out[k] = nv
        return out
    raise AssertionError(t)


def get(node, v, k):
    """既定値を当てた値を返す（入れ物の時は中まで当てる）。無ければ ABSENT。"""
    kind, child, default = node["f"][k]
    if k in v:
        return fill(child, v[k]) if child["t"] == "obj" else v[k]
    if kind == "D":
        return fill(child, default) if child["t"] == "obj" else default
    return ABSENT


def fill(node, v):
    out = {}
    for k in node["f"]:
        x = get(node, v, k)
        if x is not ABSENT: out[k] = x
    return out


def check(node, v, path, errs, unknown):
    """正規形に対して、必須と制約を確かめる。"""
    t = node["t"]
    if t == "union":
        for alt in node["alts"]:
            try: norm(alt, v, path)
            except Bad: continue
            return check(alt, v, path, errs, unknown) if alt["t"] in ("obj", "arr", "map", "tag", "acts") else None
    elif t == "arr":
        for i, x in enumerate(v): check(node["node"], x, f"{path}/{i}", errs, unknown)
    elif t == "map":
        for k, x in v.items(): check(node["node"], x, f"{path}/{k}", errs, unknown)
    elif t == "tag":
        fields = dict(node["common"]); fields.update(node["v"][v[node["tag"]]])
        check(O(fields), {k: x for k, x in v.items() if k != node["tag"]}, path, errs, unknown)
    elif t == "obj":
        for k, (kind, child, default) in node["f"].items():
            if k in v: check(child, v[k], f"{path}/{k}", errs, unknown)
            elif kind == "M" and f"{path}/{k}" not in unknown: errs.append(f"{path}/{k}: 必須")
        for c in node["cons"]:
            m = c(v, lambda k, v=v, node=node: get(node, v, k), path, unknown)
            if m: errs.append(f"{path}: {m}")


# ---------------------------------------------------------------- §3.3 罰：結果の型
ENFORCE = E("at_exhaustive_draw", "at_hand_end", "at_own_win_or_exhaustive_draw", "at_own_win_or_wall_exhaustion", "at_wall_exhaustion")
COMMON = {"enforce": P(ENFORCE), "void_if": P(E("simultaneous_win"))}
RESULT = T("kind", {
    "none": {}, "correct": {}, "cancel": {}, "lose": {}, "disqualify": {},
    "kyotaku": {"value": M(I(1))},
    "pay_others": {"value": M(I(1)), "per": M(E("once", "tile"))},
    "agari_houki": {"scope": M(E("this_hand", "next_hand"))},
    "ron_restricted": {"tiles": M(E("involved_tile", "all"))},
    "chombo": {"name": M({"t": "name"})},
    "deduct": {"unit": M(E("pt", "points")), "value": M(I(1))},
    "warning": {"level": M(E("caution", "yellow", "red"))},
    "choice": {},     # options は下で足す（自分自身を含むため）
}, COMMON)


def _res_key(r):
    return [r["kind"], r.get("enforce"), r.get("name"), r.get("level"), r.get("unit")]


ENFORCE_OK = {"chombo": ["at_exhaustive_draw", "at_hand_end", "at_own_win_or_exhaustive_draw", "at_own_win_or_wall_exhaustion", "at_wall_exhaustion"],
              "kyotaku": ["at_exhaustive_draw", "at_hand_end", "at_wall_exhaustion"], "pay_others": ["at_exhaustive_draw", "at_hand_end", "at_wall_exhaustion"], "deduct": ["at_exhaustive_draw", "at_wall_exhaustion"]}


RESULTS = A(RESULT, "set", 1, _res_key)
RESULT["v"]["choice"]["options"] = M(A(RESULTS, "set", 2))
RESULT_NOCHOICE = RESULT


def _name_norm(node, v, path):
    if not isinstance(v, str) or not re.fullmatch(r"[a-z0-9_]+", v): raise Bad(f"{path}: 名前は [a-z0-9_]+")
    return v


_norm0 = norm
def norm(node, v, path):          # noqa: F811  「名前」型を足す
    if node["t"] == "name": return _name_norm(node, v, path)
    return _norm0(node, v, path)
_norm0.__globals__["norm"] = norm


def results_cons(rs, path):
    """結果の集合の制約。"""
    out = []
    kinds = [r["kind"] for r in rs]
    if "none" in kinds and (len(rs) > 1 or len(rs[0]) > 1): out.append("none は単独で書き、enforce・void_if を付けてはならない")
    if any(r["kind"] == "agari_houki" and r.get("scope") == "this_hand" for r in rs) and "ron_restricted" in kinds:
        out.append("和了放棄（this_hand）と ron_restricted を一緒に書いてはならない（和了放棄に含まれる）")
    enders = [r for r in rs if r["kind"] in ("lose", "disqualify") or (r["kind"] == "chombo" and "enforce" not in r)]
    if enders:
        if len(enders) > 1: out.append("局・対局をその場で終える結果（その場のチョンボ・lose・disqualify）は 1 つだけ")
        game_over = enders[0]["kind"] in ("lose", "disqualify")
        for r in rs:
            if r["kind"] in ("correct", "cancel", "ron_restricted") or (r["kind"] == "agari_houki" and (r.get("scope") == "this_hand" or game_over)) or "enforce" in r:
                out.append(f"局・対局をその場で終える結果と、{r['kind']}（効かない・その時機が来ない）を一緒に書いてはならない")
    for r in rs:
        if "enforce" in r and r["enforce"] not in ENFORCE_OK.get(r["kind"], []): out.append(f"{r['kind']} に enforce {r['enforce']} は付けられない")
        if "void_if" in r and (r["kind"] != "chombo" or "enforce" in r): out.append("void_if は、その場で執行するチョンボにだけ付けられる")
        if r["kind"] == "chombo" and any(x["kind"] in ("deduct", "kyotaku", "pay_others") and x.get("enforce") == r.get("enforce") for x in rs):
            out.append("チョンボと同じ時機の deduct・kyotaku・pay_others を一緒に書いてはならない（チョンボの定義の pay に書く）")
        elif r["kind"] == "chombo" and "enforce" in r and any(x["kind"] in ("deduct", "kyotaku", "pay_others") and x.get("enforce") in (("at_wall_exhaustion",) if r["enforce"].endswith("wall_exhaustion") else ("at_exhaustive_draw", "at_wall_exhaustion")) for x in rs):
            out.append("後で執行するチョンボと、そのチョンボが必ず執行される時機の deduct・kyotaku・pay_others を一緒に書いてはならない（行われない）")
        if r["kind"] == "choice":
            if len(rs) > 1: out.append("choice は単独で書く（どちらを選んでも付く結果は、選択肢それぞれの中に書く）")
            if "enforce" in r or "void_if" in r: out.append("choice に enforce・void_if を付けてはならない（選択肢の中に書く）")
            for o in r.get("options", []):
                out += results_cons(o, path)
                if any(x["kind"] == "choice" for x in o): out.append("choice の中に choice を書いてはならない")
    return out


PAY = T("kind", {
    "points": {"dealer_offender": M(O({"to_each": M(I(1))})),
               "non_dealer_offender": M(O({"to_dealer": M(I(1)), "to_non_dealer": M(I(1))}))},
    "rank_points": {"value": M(I(1))}, "kyotaku": {"value": M(I(1))}, "removed": {"value": M(I(1))},
})
DEALER = E("stays", "passes", "passes_except_last_round")
CHOMBO_DEF = O({"pay": M(PAY), "replay": M(B), "honba_increase": M(B), "dealer_on_own": M(DEALER),
                "dealer_on_other": M(DEALER), "riichi_sticks": M(E("returned", "kyotaku"))},
               [lambda v, g, p, u: "replay が true の時、honba_increase・dealer_on_own・dealer_on_other・riichi_sticks は false・stays・stays・returned でなければならない（やり直す局は、何も動かない）"
                if v.get("replay") is True and (v.get("honba_increase") or v.get("dealer_on_own", "stays") != "stays" or v.get("dealer_on_other", "stays") != "stays" or v.get("riichi_sticks", "returned") != "returned") else None,
                lambda v, g, p, u: "replay が false なのに、本場・親・立直棒が全部動かない形は書いてはならない（replay: true と同じになる）"
                if v.get("replay") is False and v.get("honba_increase") is False and v.get("dealer_on_own") == "stays" and v.get("dealer_on_other") == "stays" and v.get("riichi_sticks") == "returned" else None])
CHOMBO_STD = {"pay": {"kind": "rank_points", "value": 20}, "replay": True, "honba_increase": False,
              "dealer_on_own": "stays", "dealer_on_other": "stays", "riichi_sticks": "returned"}
WARN_DEF = O({"count": M(I(2)), "scope": M(E("hanchan", "day", "event")), "then": M(RESULT), "repeat": M(B)},
             [lambda v, g, p, u: "then に none・choice・warning・correct・cancel は書けない" if v.get("then", {}).get("kind") in ("none", "choice", "warning", "correct", "cancel") else None,
              lambda v, g, p, u: "; ".join(results_cons([v["then"]], p)) or None if "then" in v else None])

DECL = A(E("ron", "tsumo", "pon", "kan", "chi", "riichi"), "set", 1)
DEADLINE_NAMES = ["ron", "pon", "kan", "chi", "correct_declaration", "withdraw_noten_riichi", "correct_tahai", "correct_shouhai"]
WHEN = O({"intentional": X(B), "pointed_out": X(B), "in_riichi": X(B), "ippatsu_turn": X(B),
          "after_dealer_first_discard": X(B), "tiles_min": X(I(2)), "tiles_max": X(I(1)),
          "within_deadline": X(E(*DEADLINE_NAMES)), "declaration": X(DECL), "conduct": X({"t": "conduct"})},
         [lambda v, g, p, u: "tiles_min は tiles_max 以下" if "tiles_min" in v and "tiles_max" in v and v["tiles_min"] > v["tiles_max"] else None])
ROW = O({"when": P(WHEN), "results": M(RESULTS)},
        [lambda v, g, p, u: "; ".join(results_cons(v.get("results", []), p)) or None])


BOOLS = ("intentional", "pointed_out", "in_riichi", "ippatsu_turn", "after_dealer_first_discard")
BIG = 10**9


def _rng(w): return w.get("tiles_min", 1), w.get("tiles_max", BIG)


def _exclusive(a, b):
    """2 つの when が同時には成り立たないか。"""
    for k in BOOLS:
        if k in a and k in b and a[k] != b[k]: return True
    for k in ("declaration", "conduct"):
        if k in a and k in b and not set(a[k]) & set(b[k]): return True
    if ("within_deadline" in a) != ("within_deadline" in b): pass
    (lo1, hi1), (lo2, hi2) = _rng(a), _rng(b)
    return hi1 < lo2 or hi2 < lo1


def _contains(a, b):
    """when a が成り立つ場合は全部、when b も成り立つか（b の方が広い）。"""
    for k in BOOLS + ("within_deadline",):
        if k in b and a.get(k) != b[k]: return False
    for k in ("declaration", "conduct"):
        if k in b and not (k in a and set(a[k]) <= set(b[k])): return False
    (lo1, hi1), (lo2, hi2) = _rng(a), _rng(b)
    return lo2 <= lo1 and hi1 <= hi2


SETKEYS = ("declaration", "conduct")


def rows_cons(rows, dom=None, key="declaration", open_dom=False):
    """dom＝この行為・このルールで、条件 key に書ける種類の全部。"""
    m = []
    for i, r in enumerate(rows):
        if "when" not in r and i != len(rows) - 1: m.append("when の無い行は、最後に 1 つだけ")
    ws = [r.get("when", {}) for r in rows]
    if len(set(map(cj, ws))) != len(ws): m.append("同じ when の行を 2 つ書いてはならない")
    res = [cj(r.get("results")) for r in rows]
    rest = lambda w, *ks: {a: b for a, b in w.items() if a not in ks}
    for w in ws:
        for k in SETKEYS:
            if k in w:
                if k != key or dom is None: m.append(f"この行為に条件 {k} は使えない")
                elif not set(w[k]) <= set(dom): m.append(f"{k} に書けるのは {sorted(dom)}（このルールで起こりうる種類）")
                elif set(w[k]) == set(dom) and not open_dom: m.append(f"{k} に全部の種類を書いてはならない（条件を外す）")
    for k in BOOLS:
        if any(w.get(k) is True for w in ws) and any(w.get(k) is False for w in ws):
            m.append(f"{k} の true の行がある並びに、false の条件を書いてはならない（true の行を先に書き、後ろの行ではその条件を外す）")
    for i in range(len(rows) - 1):
        a, b = ws[i], ws[i + 1]
        if a and b and (_exclusive(a, b) or res[i] == res[i + 1]) and cj(a) > cj(b):
            m.append("入れ替えても意味が変わらない隣どうしの行（条件が重ならない、または結果が同じ）は、when の正規 JSON の昇順に書く")
        if not b and res[i] == res[i + 1]: m.append("無条件の行と結果が同じ行を、その直前に書いてはならない（効かない）")
        if a and b and res[i] == res[i + 1] and (_contains(a, b) or _contains(b, a)): m.append("結果が同じで、片方がもう片方に含まれる隣どうしの行は、広い方 1 行で書く")
        if a and b and res[i] == res[i + 1] and rest(a, "tiles_min", "tiles_max") == rest(b, "tiles_min", "tiles_max") and ("tiles_min" in a or "tiles_max" in a or "tiles_min" in b or "tiles_max" in b):
            (l1, h1), (l2, h2) = _rng(a), _rng(b)
            if h1 + 1 >= l2 and h2 + 1 >= l1: m.append("結果が同じで、枚数の範囲がつながる隣どうしの行は、1 行にまとめる")
    for j, wj in enumerate(ws):
        for i, wi in enumerate(ws[:j]):
            for k in SETKEYS:
                if res[i] == res[j] and k in wi and k in wj and rest(wi, k) == rest(wj, k): m.append(f"結果が同じで {k} だけが違う行は、1 行にまとめる")
                if dom and not open_dom and k == key and k in wi and k in wj and set(wi[k]) | set(wj[k]) == set(dom) and not set(wi[k]) & set(wj[k]) and rest(wi, k) == rest(wj, k):
                    m.append(f"前の行の {k} の残り全部だけの行は書いてはならない（{k} を外して書く）")
            if wj and wi and _contains(wj, wi): m.append("前の行に全部含まれていて、使われない行")
            for k in SETKEYS:
                if k in wi and k in wj and set(wi[k]) & set(wj[k]) and _contains(rest(wj, k), rest(wi, k)): m.append(f"前の行で尽くされた {k} の種類を、後ろの行に書いてはならない")
            if wi and wj and "tiles_max" in wi and "tiles_min" not in wi and "tiles_min" in wj and wj["tiles_min"] <= wi["tiles_max"] + 1 and _contains(rest(wj, "tiles_min", "tiles_max"), rest(wi, "tiles_max")):
                m.append("前の行が tiles_max: k（下限なし）で、ほかの条件が同じか、より広い時、後ろの行の tiles_min は k+1 以下にできない（k 以下は尽くされている。k+1 は書かなくても同じ）")
    if len(ws) == 2 and not ws[1] and len(ws[0]) == 1:
        w = ws[0]
        if list(w.values())[0] is False: m.append(f"{list(w)[0]} の false の行と無条件の行で尽くす形は書いてはならない（true の行と無条件の行で書く）")
        if "tiles_min" in w: m.append("「tiles_min の行＋無条件の行」の形は書いてはならない（tiles_max の行＋無条件の行で書く）")
        if dom and not open_dom and key in w:
            comp = sorted(set(dom) - set(w[key]))
            if comp and cj(comp) < cj(sorted(w[key])): m.append(f"「{key} の行＋無条件の行」は、{key} の正規 JSON が小さい方の組を条件にして書く")
    return "; ".join(dict.fromkeys(m)) or None


ROWS = A(ROW, "seq", 1)
ACT_STAGES = {
    "false_ron": ["declared", "revealed"], "false_tsumo": ["declared", "revealed"],
    "empty_call": ["declared"], "empty_riichi": ["declared"], "misworded_declaration": ["declared"],
    "wrong_call": ["exposed", "discarded"], "false_nine_terminals": ["revealed"],
}
for _a in ("houki_declaration late_declaration no_declaration call_order noten_riichi karaten_riichi furiten_riichi "
           "pass_after_riichi illegal_kan_after_riichi missed_kan hand_discard_after_riichi open_riichi_deal_in tahai shouhai "
           "kuikae sakizumo wrong_turn wrong_draw missed_nuki peek_ura wall_collapse_major wall_collapse_minor shown_tile koshi rough_play other_conduct").split():
    ACT_STAGES[_a] = ["found"]
# 行為ごとに使える条件・結果
_S = lambda s: set(s.split())
WHEN_OK = {
    "in_riichi": _S("false_ron false_tsumo empty_call wrong_call misworded_declaration tahai shouhai sakizumo wrong_turn wrong_draw shown_tile koshi rough_play other_conduct missed_nuki peek_ura call_order no_declaration late_declaration"),
    "ippatsu_turn": _S("empty_call wrong_call sakizumo shown_tile koshi"),
    "after_dealer_first_discard": _S("shown_tile wall_collapse_minor wall_collapse_major peek_ura sakizumo wrong_turn wrong_draw"),
    "tiles_min": _S("shown_tile tahai shouhai peek_ura wall_collapse_minor"),
    "tiles_max": _S("shown_tile tahai shouhai peek_ura wall_collapse_minor"),
}
DECL_DOMAIN = {"houki_declaration": ["chi", "kan", "pon", "riichi", "ron", "tsumo"], "empty_call": ["chi", "kan", "pon"], "call_order": ["chi", "kan", "pon"], "late_declaration": ["chi", "kan", "pon", "ron"],
               "misworded_declaration": ["chi", "kan", "pon", "riichi", "ron", "tsumo"], "no_declaration": ["chi", "kan", "pon", "riichi", "ron", "tsumo"]}
ACT_DEADLINE = {"noten_riichi": "withdraw_noten_riichi", "tahai": "correct_tahai", "shouhai": "correct_shouhai", "misworded_declaration": "correct_declaration"}
CORRECT_OK = _S("misworded_declaration tahai shouhai missed_nuki no_declaration call_order")
CANCEL_OK = _S("wrong_call kuikae sakizumo wrong_turn wrong_draw illegal_kan_after_riichi hand_discard_after_riichi")
NONE_NO = _S("misworded_declaration call_order no_declaration")        # 不問は correct で書く
NO_TILE = _S("houki_declaration rough_play other_conduct call_order no_declaration late_declaration empty_riichi karaten_riichi noten_riichi furiten_riichi wrong_turn missed_nuki wall_collapse_major wall_collapse_minor")
CONDUCT_DOMAIN = {"rough_play": ["gentle_discard", "hand_over_sticks"]}


def act_cons(act, rows):
    m = []
    def kinds(rs):
        for r in rs:
            yield r["kind"]
            if r["kind"] == "choice":
                for o in r.get("options", []): yield from kinds(o)
    for r in rows:
        w = r.get("when", {})
        for k in w:
            if k in WHEN_OK and act not in WHEN_OK[k]: m.append(f"この行為に条件 {k} は使えない")
        if "within_deadline" in w and ACT_DEADLINE.get(act) != w["within_deadline"]: m.append(f"この行為の within_deadline に書けるのは {ACT_DEADLINE.get(act)}")
        ks = set(kinds(r.get("results", []))); allr = list(_results_walk(r.get("results", [])))
        if "none" in ks and act in NONE_NO: m.append("この行為に結果 none は使えない（言い直し・やり直しで済ませる時は correct）")
        if act in NO_TILE and any(x["kind"] == "ron_restricted" and x.get("tiles") == "involved_tile" for x in allr): m.append("牌が関わらない行為に、ron_restricted（involved_tile）は使えない")
        if act not in WHEN_OK["tiles_min"] and any(x["kind"] == "pay_others" and x.get("per") == "tile" for x in allr): m.append("pay_others（per: tile）は、枚数の条件が使える行為（shown_tile・tahai・shouhai・peek_ura・wall_collapse_minor）にだけ書ける")
        if any(x["kind"] == "chombo" and x.get("name") == "intentional" for x in allr) and w.get("intentional") is not True: m.append("チョンボの定義 intentional は、when.intentional が true の行でだけ使える")
        if act == "houki_declaration" and any((x["kind"] == "agari_houki" and x.get("scope") == "this_hand") or x["kind"] == "ron_restricted" for x in allr): m.append("houki_declaration の結果に、この局の和了放棄・ron_restricted は書けない（本人は既に和了放棄）")
        if "correct" in ks and act not in CORRECT_OK: m.append("この行為に結果 correct は使えない")
        if "cancel" in ks and act not in CANCEL_OK: m.append("この行為に結果 cancel は使えない")
    return m


ACTS = {"t": "acts"}


def _acts_norm(v, path):
    if not isinstance(v, dict) or not v: raise Bad(f"{path}: 空は書いてはならない")
    out = {}
    for a, st in v.items():
        if a not in ACT_STAGES: raise Bad(f"{path}/{a}: 知らない行為")
        if not isinstance(st, dict) or not st: raise Bad(f"{path}/{a}: 空は書いてはならない")
        out[a] = {}
        for s, rows in st.items():
            if s not in ACT_STAGES[a]: raise Bad(f"{path}/{a}/{s}: この行為に使えない段階（{ACT_STAGES[a]}）")
            out[a][s] = _norm0(ROWS, rows, f"{path}/{a}/{s}")
    return out


_norm1 = norm
def norm(node, v, path):          # noqa: F811
    if node["t"] == "acts": return _acts_norm(v, path)
    if node["t"] == "conduct": return _norm0(A(E(*MANNER_ITEMS), "set", 1), v, path)
    return _norm1(node, v, path)
_norm0.__globals__["norm"] = norm

_check0 = check
def check(node, v, path, errs, unknown):      # noqa: F811
    if node["t"] == "acts":
        for a, st in v.items():
            for s, rows in st.items():
                _check0(ROWS, rows, f"{path}/{a}/{s}", errs, unknown)
                for x in dict.fromkeys(act_cons(a, rows)): errs.append(f"{path}/{a}/{s}: {x}")
        return
    if node["t"] in ("name", "conduct"): return
    return _check0(node, v, path, errs, unknown)
_check0.__globals__["check"] = check

PENALTIES = O({
    "results": D(O({
        "chombo": D(MAP(["standard", "minor", "major", "intentional"], CHOMBO_DEF), {"standard": CHOMBO_STD}),
        "agari_houki": D(O({"calls": D(B, False), "riichi": D(B, False), "tenpai_at_draw": D(B, False)}), {}),
        "warnings": D(MAP(["caution", "yellow", "red"], WARN_DEF), {}),
    }), {}),
    "acts": X(ACTS),
})

# ---------------------------------------------------------------- §3.1 フリテン、§3.2 重なり
def _furiten_cons(v, g, p, u):
    m = []
    if g("river") == "none" and ("river_counts" in v or "river" in v.get("tsumo", {})):
        m.append("river が none の時、river_counts・tsumo.river を書いてはならない")
    if g("same_turn") == "none":
        if "same_turn_scope" in v or "same_turn" in v.get("tsumo", {}):
            m.append("same_turn が none の時、same_turn_scope・tsumo.same_turn を書いてはならない")
        if "pass_counts" in v and g("riichi_pass")["effect"] == "none":
            m.append("見送りによるフリテンが 1 つも無い時、pass_counts を書いてはならない")
        if g("riichi_pass")["effect"] == "same_turn": m.append("same_turn が none の時、riichi_pass.effect に same_turn を書いてはならない")
    if g("riichi_pass")["effect"] == "none" and "riichi_pass" in v.get("tsumo", {}):
        m.append("riichi_pass.effect が none の時、tsumo.riichi_pass を書いてはならない")
    if g("river") == "none" and "riichi" in v:
        m.append("river が none の時、riichi を書いてはならない（フリテン立直は、立直の牌を切った後の河だけで決まる。河のフリテンが無ければ起こらない）")
    return "; ".join(m) or None


FURITEN = O({
    "river": D(E("all_waits", "discarded_only", "none"), "all_waits"),
    "river_counts": D(O({"kakan": D(B, False), "nuki": D(B, False), "called": D(B, True)}), {}),
    "same_turn": D(E("until_own_discard", "until_own_draw_discard", "none"), "until_own_discard"),
    "same_turn_scope": D(E("all_waits", "same_tile"), "all_waits"),
    "pass_counts": D(O({"yakuless": D(B, True), "chankan": D(B, True), "nuki": D(B, True)}), {}),
    "riichi_pass": D(O({"allowed": D(B, True), "effect": D(E("permanent", "same_turn", "none"), "permanent")}), {}),
    "tsumo": D(O({"river": D(B, True), "same_turn": D(B, True), "riichi_pass": D(B, True)}), {}),
    "riichi": D(E("allowed", "forbidden", "open_only"), "allowed"),
}, [_furiten_cons])

CLAIMS = O({
    "audible": D(E("not_required", "required"), "not_required"),
    "precedence": D(E("by_kind", "first_declared_calls", "first_declared_all"), "by_kind"),
    "simultaneous": D(U(E("unclear", "unless_markedly_late", "never"), O({"window_ms": M(I(1))})), "unclear"),
}, [lambda v, g, p, u: "precedence が by_kind の時、simultaneous を書いてはならない" if g("precedence") == "by_kind" and "simultaneous" in v else None])

DORA_NEW = O({
    "rule": D(O({k: D(E("next", "same", "same_and_next", "prev_and_next"), "next") for k in ("indicator", "ura", "kan", "kan_ura")}), {}),
    "cycle": D(E("tileset", "full"), "tileset"),
    "spread": D(E("none", "same_number", "honors_if_honor"), "none"),
    "no_next": D(E("none", "self"), "none"),
})

# ---------------------------------------------------------------- §3.6 参加費・場所代
def _fee_cons(v, g, p, u):
    m = []
    w, who = v.get("when"), v.get("who")
    if (who == "by_rank") != ("by_rank" in v) or (who == "by_rank") == ("value" in v): m.append("who が by_rank の時は by_rank を、それ以外は value を書く")
    if who == "by_rank" and w != "game": m.append("by_rank は when が game の時だけ")
    if who == "winner" and w != "win": m.append("winner は when が win の時だけ")
    if v.get("to") == "top" and w == "game": m.append("to が top は、when が game の時に書いてはならない")
    if v.get("unit") == "points" and w == "game": m.append("unit が points は、when が game の時に書いてはならない（順位が決まった後に点は動かせない）")
    if "by_rank" in v and len(set(v["by_rank"])) == 1: m.append("全員が同じ数の by_rank は書いてはならない（who: all で書く。0 なら行を書かない）")
    return "; ".join(m) or None


FEE = O({"when": M(E("game", "hand", "win", "exhaustive_draw", "wall_exhaustion")), "who": M(E("all", "by_rank", "winner")),
         "unit": M(E("reward", "points", "chips")), "value": P(I(1)), "by_rank": P(A(I(0), "seq", 1)),
         "to": M(E("venue", "top"))}, [_fee_cons])
CAP = U(E("none"), I(1))
SETTLEMENT_NEW = O({
    "fees": D(A(FEE, "set", 0, lambda x: [x.get("when"), x.get("unit"), x.get("to")]), []),
    "chips_cap": D(O({"per_win": D(CAP, "none"), "per_game": D(CAP, "none")},
                     [lambda v, g, p, u: "per_win は per_game より小さい（同じか大きいと効かない）" if is_int(v.get("per_win")) and is_int(v.get("per_game")) and v["per_win"] >= v["per_game"] else None]), {}),
})

# ---------------------------------------------------------------- §4 時間
EVENTS = ["next_draw", "next_discard", "lower_seat_discard", "own_next_discard", "call_started", "call_shown", "dealer_first_discard"]
DL_OBJ = O({"by": P(E("adjudicator")), "events": P(A(E(*EVENTS), "set", 1)), "within_ms": P(I(1)), "own_discards": P(I(1))},
           [lambda v, g, p, u: "by は単独で書く" if "by" in v and len(v) > 1 else ("部品を 1 つ以上書く" if not v else None)])
DEADLINE = U(E("not_allowed"), DL_OBJ)
# 名前ごとに使える形・部品
_CALL = {"not_allowed": False, "within_ms": False, "own_discards": False, "events": ["next_draw", "next_discard", "lower_seat_discard"]}
DL_OK = {"ron": dict(_CALL, events=["next_draw", "next_discard", "lower_seat_discard", "call_started", "call_shown"]), "pon": _CALL, "kan": _CALL, "chi": _CALL,
         "correct_declaration": {"not_allowed": True, "within_ms": True, "own_discards": False, "events": ["own_next_discard", "next_draw", "next_discard"]},
         "withdraw_noten_riichi": {"not_allowed": False, "within_ms": True, "own_discards": False, "events": ["lower_seat_discard", "next_discard", "next_draw"]},
         "correct_tahai": {"not_allowed": False, "within_ms": False, "own_discards": True, "events": ["dealer_first_discard"]},
         "correct_shouhai": {"not_allowed": False, "within_ms": False, "own_discards": True, "events": ["dealer_first_discard"]}}
EV_LATER = [("call_started", "call_shown"), ("next_discard", "lower_seat_discard"), ("next_discard", "own_next_discard")]


def deadline_cons(name, d):
    ok = DL_OK[name]; m = []
    if d == "not_allowed":
        return [] if ok["not_allowed"] else ["この期限に not_allowed は書けない（その行為ができないことは、対局のルールの側で書く）"]
    if "within_ms" in d and not ok["within_ms"]: m.append("この期限に within_ms は書けない（応答の秒数は clocks の scenes.response.cap_ms）")
    if "own_discards" in d and not ok["own_discards"]: m.append("この期限に own_discards は書けない")
    for e in d.get("events", []):
        if e not in ok["events"]: m.append(f"この期限に出来事 {e} は書けない")
    for a, b in EV_LATER:
        if a in d.get("events", []) and b in d.get("events", []): m.append(f"{a} より必ず後に起きる {b} を一緒に書いてはならない")
    ev = d.get("events", [])
    if "next_draw" in ev and ("call_started" in ev or "call_shown" in ev) and ("next_discard" in ev or "lower_seat_discard" in ev):
        m.append("next_draw と鳴きの出来事があれば、打牌の出来事は必ずその後に起きるので、一緒に書いてはならない")
    if name == "ron" and "lower_seat_discard" in ev and ("call_started" in ev or "call_shown" in ev):
        m.append("鳴きの出来事と lower_seat_discard を一緒に書いてはならない（鳴きが無ければ、次の打牌は必ず下家の打牌。next_discard と書く）")
    if "events" in d and "own_discards" in d: m.append("dealer_first_discard と own_discards を一緒に書いてはならない（親の第一打は、誰の打牌よりも先）")
    return m


INF = float("inf")


def _bmax(v, carried=False):
    """その段で bank がなりうる最大（分からない時は無限）。"""
    bk = v.get("bank"); inc = v.get("increment")
    if not bk or carried or "initial_ms" not in bk or "reset" in bk: return INF if bk or carried else 0
    if inc is None: return bk["initial_ms"]
    mx = inc.get("max")
    return bk["initial_ms"] if mx == "initial" else (max(bk["initial_ms"], mx) if is_int(mx) else INF)


def _reach(v, p, u, carried=False):
    """その段の 1 手で、cap_ms が無い時に使える最大の時間（分からない時は無限）。"""
    pe = v.get("periods")
    if pe and not (pe.get("moves") == 1 and all(is_int(pe.get(k)) for k in ("count", "ms"))): return INF
    if "bank" not in v and "free_ms" not in v and not pe: return INF
    if v.get("free_spend") == "all": return max(v.get("free_ms", 0), _bmax(v, carried))
    return v.get("free_ms", 0) + _bmax(v, carried) + (pe["count"] * pe["ms"] if pe else 0)


def _stage_cons(v, g, p, u):
    m = []
    has = lambda k: k in v
    if not any(has(k) for k in ("free_ms", "cap_ms", "bank", "periods")): m.append("free_ms・cap_ms・bank・periods のうち少なくとも 1 つを書く")
    if "free_ms" in v and not (has("bank") or has("periods")): m.append("free_ms は bank か periods がある段にだけ書ける（1 手 N 秒だけ、は cap_ms）")
    if "cap_ms" in v and "free_ms" in v and v["cap_ms"] <= v["free_ms"]: m.append("cap_ms は free_ms より大きい")
    pe = v.get("periods"); bk = v.get("bank", {}); inc = v.get("increment")
    if "free_spend" in v and not (has("free_ms") and has("bank") and not has("periods")): m.append("free_spend は、free_ms と bank があり、periods が無い段にだけ書ける")
    elif "free_spend" in v and is_int(bk.get("initial_ms")) and bk["initial_ms"] <= v["free_ms"]: m.append("free_spend のある段の bank.initial_ms は、free_ms より大きい（それ以下だと、猶予だけの段と同じ）")
    if pe and not has("bank"):
        if pe.get("count") == 1 and pe.get("moves") == 1 and pe.get("consume") == "on_exceed": m.append("count 1・moves 1・bank なしの periods は書いてはならない（cap_ms で書く）")
        if pe.get("consume") == "on_enter" and "free_ms" in v and "ms" in pe and v["free_ms"] >= pe["ms"]: m.append("bank の無い段の on_enter は、free_ms が periods.ms より小さい時だけ（それ以外は on_exceed で書ける）")
        if pe.get("consume") == "on_exceed" and pe.get("moves") == 1 and "cap_ms" in v and "ms" in pe and v["cap_ms"] <= v.get("free_ms", 0) + pe["ms"]: m.append("on_exceed で、cap_ms が「猶予＋区切り 1 つ」以下の時、periods は効かないので書いてはならない")
    if pe and pe.get("consume") == "on_enter":
        if pe.get("moves", 1) != 1: m.append("on_enter の periods の moves は 1")
        if not (has("free_ms") or has("bank")): m.append("on_enter の periods は、free_ms か bank がある段にだけ書ける")
    if "reset" in bk and bk.get("restore") != "never": m.append("reset は restore が never の時だけ")
    if inc and not has("bank"): m.append("increment は bank がある段にだけ書ける")
    if inc and is_int(inc.get("max")) and inc["max"] == bk.get("initial_ms"): m.append("increment.max が初期値と同じ数の時は initial と書く")
    if inc and is_int(inc.get("ms")):
        if inc.get("max") == "initial" and is_int(bk.get("initial_ms")) and inc["ms"] >= bk["initial_ms"]: m.append("max が initial の時、increment.ms は bank.initial_ms より小さい（それ以上だと、毎手 bank が満杯に戻り、bank を書く意味が無い）")
        if is_int(inc.get("max")) and inc["ms"] >= inc["max"]: m.append("increment.ms は increment.max より小さい（同じだと、毎手 max まで戻り、秒読みと同じになる）")
    if "moves" in v and bk.get("restore") == "hand": m.append("moves のある段の bank.restore は never")
    if "carry_over" in v and not (has("moves") and has("bank")): m.append("carry_over は、moves と bank がある段にだけ書く")
    if "moves" in v and "bank" in v and "carry_over" not in v and f"{p}/carry_over" not in u: m.append("moves と bank がある段には carry_over が必須")
    return "; ".join(m) or None


STAGE = O({
    "moves": P(I(1)), "carry_over": P(B), "free_ms": P(I(1)), "free_spend": P(E("all")), "cap_ms": P(I(1)),
    "bank": P(O({"initial_ms": M(I(1)), "restore": M(E("never", "hand")),
                 "reset": P(O({"value_ms": M(I(1)), "effective": M(E("next_hand")), "times": M(U(E("unlimited"), I(1)))}))})),
    "increment": P(O({"ms": M(I(1)), "max": M(U(E("none", "initial"), I(1))), "within_ms": P(I(1)), "on_auto_action": M(B)})),
    "periods": P(O({"count": M(I(1)), "ms": M(I(1)), "moves": M(I(1)), "consume": M(E("on_exceed", "on_enter"))})),
}, [_stage_cons])


def _resp_cons(v, g, p, u):
    c = v.get("clock")
    extra = [k for k in ("uses_bank", "increment", "free_ms", "cap_ms") if k in v]
    if c != "asked_seats": return "clock が asked_seats でない時、他の項目を書いてはならない" if extra else None
    m = []
    for k in ("uses_bank", "increment"):
        if k not in v and f"{p}/{k}" not in u: m.append(f"clock が asked_seats の時、{k} は必須")
    if v.get("uses_bank") is False:
        if "free_ms" in v: m.append("uses_bank が false の時、free_ms を書いてはならない（cap_ms だけで書く）")
        if v.get("increment") is True: m.append("uses_bank が false の時、increment は false")
        if "cap_ms" not in v and f"{p}/cap_ms" not in u: m.append("uses_bank が false の時、cap_ms は必須（上限が無いなら clock を none にする）")
    if "cap_ms" in v and "free_ms" in v and v["cap_ms"] <= v["free_ms"]: m.append("cap_ms は free_ms より大きい")
    return "; ".join(m) or None


def _first_cons(v, g, p, u):
    a, b = v.get("hand_first_move"), v.get("game_first_move")
    if a and b and a.get("cap_ms") == b.get("cap_ms"): return "hand_first_move と同じ値の game_first_move は書いてはならない"


def _wait_cons(v, g, p, u):
    if v.get("uses_bank") is False and "free_ms" in v: return "uses_bank が false の時、free_ms を書いてはならない"
    if v.get("uses_bank") is False and "cap_ms" not in v and f"{p}/cap_ms" not in u: return "uses_bank が false の時、cap_ms は必須"
    if "cap_ms" in v and "free_ms" in v and v["cap_ms"] <= v["free_ms"]: return "cap_ms は free_ms より大きい"


WAIT_SCENE = O({"uses_bank": M(B), "free_ms": P(I(1)), "cap_ms": P(I(1))}, [_wait_cons])
SCENES = O({
    "response": M(O({"clock": M(E("none", "asked_seats")), "uses_bank": P(B), "increment": P(B),
                     "free_ms": P(I(1)), "cap_ms": P(I(1))}, [_resp_cons])),
    "after_kan": M(O({"restart_free": M(B)})),
    "hand_first_move": P(O({"cap_ms": M(I(1))})),
    "game_first_move": P(O({"cap_ms": M(I(1))})),
    "tenpai_declaration": P(WAIT_SCENE),
    "result_confirm": P(WAIT_SCENE),
}, [_first_cons])


def _set_cons(v, g, p, u):
    m = []
    st = v.get("stages", [])
    def _abs(q):
        cur = v
        for k in q.split("/"):
            if isinstance(cur, list):
                if not k.isdigit() or int(k) >= len(cur): return True
                cur = cur[int(k)]
            elif not isinstance(cur, dict) or k not in cur: return True
            else: cur = cur[k]
        return False
    un = lambda q: (f"{p}/{q}" in u and _abs(q)) or (q.startswith("scenes/") and f"{p}/scenes" in u and "scenes" not in v) or (q.startswith("stages/") and f"{p}/stages" in u and "stages" not in v)
    for i, s in enumerate(st):
        if ("moves" in s) != (i != len(st) - 1) and not un(f"stages/{i}/moves"): m.append("moves は、最後でない段に必ず書き、最後の段には書いてはならない")
    sc = v.get("scenes", {})
    maybe = lambda k: any(k in s for s in st)
    r = sc.get("response", {})
    if sc.get("after_kan", {}).get("restart_free") is True and not maybe("free_ms"): m.append("猶予のある段が無い時、after_kan.restart_free は false")
    if r.get("increment") is True and not maybe("increment"): m.append("increment のある段が無い時、response.increment は false")
    for k in ("response", "tenpai_declaration", "result_confirm"):
        if sc.get(k, {}).get("uses_bank") is True and not (maybe("bank") or maybe("periods")): m.append(f"bank・periods のある段が無い時、{k}.uses_bank は false")
    reaches = []
    for i, x in enumerate(st):
        carried = i > 0 and st[i - 1].get("carry_over") is True
        rc = _reach(x, f"{p}/stages/{i}", u, carried); reaches.append(rc)
        if "cap_ms" in x and x["cap_ms"] >= rc: m.append(f"stages/{i}: 届かない cap_ms は書いてはならない（猶予＋持ち時間の最大より小さくする）")
        w = x.get("increment", {}).get("within_ms")
        if w is not None and w >= min(rc, x.get("cap_ms", INF)): m.append(f"stages/{i}: increment.within_ms は、1 手に使える最大の時間より小さい（それ以上なら条件にならない）")
    for i, x in enumerate(st[:-1]):
        y = st[i + 1]
        if {k: z for k, z in x.items() if k not in ("moves", "carry_over")} == {k: z for k, z in y.items() if k not in ("moves", "carry_over")} and not any(k in x for k in ("bank", "periods")): m.append("bank も periods も無い、隣と中身が同じ段は書いてはならない")
        if x.get("carry_over") is True and "bank" not in y: m.append("carry_over が true の次の段には bank が要る")
    allbank = max(reaches) if reaches else INF
    for k in ("response", "tenpai_declaration", "result_confirm"):
        e = sc.get(k, {})
        if e.get("uses_bank") is True and "cap_ms" in e and not (k == "response" and e.get("increment") is True) and st:
            top = max((_bmax(x, i > 0 and st[i - 1].get("carry_over") is True) if "periods" not in x else INF) for i, x in enumerate(st))
            if e["cap_ms"] >= e.get("free_ms", 0) + top: m.append(f"届かない {k}.cap_ms は書いてはならない")
    for k in ("hand_first_move", "game_first_move"):
        c = sc.get(k, {}).get("cap_ms")
        if c is not None and st:
            if c == st[0].get("cap_ms"): m.append(f"{k}.cap_ms が最初の段の cap_ms と同じ値の時は書いてはならない")
            if c >= reaches[0]: m.append(f"届かない {k}.cap_ms は書いてはならない")
    if "game_first_move" in sc and v.get("applies_to", {}).get("role") == "non_dealer": m.append("子の組に game_first_move は書けない（対局の最初の 1 打は親）")
    if v.get("applies_to", {}).get("role") in ("dealer", "non_dealer") and any(s.get("bank", {}).get("restore") == "never" or ("periods" in s and s.get("bank", {}).get("restore") != "hand") or "moves" in s for i, s in enumerate(st)):
        m.append("role で分ける組は、局をまたぐ持ち時間（restore が never の bank、局ごとに戻らない periods、moves）を持てない")
    return "; ".join(dict.fromkeys(m)) or None


SET = O({"applies_to": M(O({"seat_kind": M(E("any", "human", "ai")), "role": M(E("any", "dealer", "non_dealer"))})),
         "stages": M(A(STAGE, "seq", 1)), "scenes": M(SCENES)}, [_set_cons])


def _clocks_cons(v, g, p, u):
    m = []
    sets = v.get("sets", [])
    aps = [s.get("applies_to", {}) for s in sets]
    key = [(a.get("seat_kind"), a.get("role")) for a in aps]
    body = [cj({k: x for k, x in s.items() if k != "applies_to"}) for s in sets]
    def _nogfm(s_):
        d = {k: x for k, x in s_.items() if k != "applies_to"}
        if isinstance(d.get("scenes"), dict): d["scenes"] = {k: x for k, x in d["scenes"].items() if k != "game_first_move"}
        return cj(d)
    body2 = [_nogfm(s_) for s_ in sets]      # 対局の最初の 1 打は親だけなので、親と子を比べる時は除く
    SHAPES = {"1": [("any", "any")], "seat": [("ai", "any"), ("human", "any")], "role": [("any", "dealer"), ("any", "non_dealer")],
              "4": [("ai", "dealer"), ("ai", "non_dealer"), ("human", "dealer"), ("human", "non_dealer")]}
    shape = next((n for n, k in SHAPES.items() if key == k), None)
    if sets and all(len(x) == 2 and None not in x for x in key) and shape is None:
        m.append("組の分け方は 4 つの形のどれか（この順で書く）：全部の席で 1 つ／ai・human の 2 つ（role は any）／dealer・non_dealer の 2 つ（seat_kind は any）／ai-dealer・ai-non_dealer・human-dealer・human-non_dealer の 4 つ")
    if shape == "seat" and body[0] == body[1]: m.append("中身が同じ 2 つの組は、1 つの組（any・any）で書く")
    if shape == "role" and body2[0] == body2[1]: m.append("親と子で中身が同じ（game_first_move を除いて）2 つの組は、1 つの組（any・any）で書く")
    if shape == "4":
        if body2[0] == body2[1] and body2[2] == body2[3]: m.append("親と子で中身が同じ時は、ai・human の 2 つの組で書く")
        if body[0] == body[2] and body[1] == body[3]: m.append("ai と human で中身が同じ時は、dealer・non_dealer の 2 つの組で書く")
    r = v.get("rounding")
    banks = [s["bank"]["initial_ms"] for x in sets for s in x.get("stages", []) if is_int(s.get("bank", {}).get("initial_ms"))]
    banks += [s["bank"]["reset"]["value_ms"] for x in sets for s in x.get("stages", []) if is_int((s.get("bank", {}).get("reset") or {}).get("value_ms"))]
    anybank = any("bank" in s_ for x in sets for s_ in x.get("stages", []))
    if isinstance(r, dict) and v.get("min_spend_ms", 0) % r.get("unit_ms", 1): m.append("min_spend_ms は rounding.unit_ms の倍数")
    if isinstance(r, dict) and r.get("mode") == "ceil" and 0 < v.get("min_spend_ms", 0) <= r.get("unit_ms", 0): m.append("切り上げの時、unit_ms 以下の min_spend_ms は効かないので書いてはならない（0 と書く）")
    if not anybank:
        if r not in (None, "none") or v.get("min_spend_ms", 0) != 0: m.append("bank の無い時、rounding は none、min_spend_ms は 0（丸めと最少消費は、bank からの消費にだけ当たる）")
    if banks:
        if isinstance(r, dict) and r.get("unit_ms", 0) >= min(banks): m.append("rounding.unit_ms は、いちばん小さい bank.initial_ms より小さい")
        if v.get("min_spend_ms", 0) >= min(banks): m.append("min_spend_ms は、いちばん小さい bank.initial_ms より小さい")
    if v.get("unmeasured") != "none" and any("hand_first_move" in s.get("scenes", {}) or "game_first_move" in s.get("scenes", {}) for s in sets):
        m.append("第一打を測らない時、hand_first_move・game_first_move を書いてはならない")
    stg = [s_ for x in sets for s_ in x.get("stages", [])]
    if isinstance(r, dict) and r.get("mode") == "ceil" and is_int(r.get("unit_ms")) and v.get("min_spend_ms") == 0 and stg and all(len(x.get("stages", [])) == 1 for x in sets) and all(
            set(s_) <= {"free_ms", "bank", "cap_ms"} and isinstance(s_.get("bank"), dict) and s_["bank"].get("restore") == "never" and "reset" not in s_["bank"]
            and is_int(s_["bank"].get("initial_ms")) and s_["bank"]["initial_ms"] % r["unit_ms"] == 0 and "free_ms" in s_ for s_ in stg) and not any(
            (x.get("scenes") or {}).get(k, {}).get("uses_bank") is True for x in sets for k in ("response", "tenpai_declaration", "result_confirm")) and all(
            ((x.get("scenes") or {}).get("after_kan") or {}).get("restart_free") is False for x in sets):
        m.append("切り上げの丸めで、単位の倍数の bank（局をまたぐ）だけの段は書いてはならない（秒読み＝periods で書く。同じ動きになる）")
    pd = v.get("pause_on_declaration")
    if isinstance(pd, dict) and pd.get("riichi") == "none" and pd.get("call") == "none": m.append("どちらも止めない時は pause_on_declaration を none と書く")
    return "; ".join(dict.fromkeys(m)) or None


CLOCKS = O({
    "turn_start": M(E("draw", "previous_discard")),
    "rounding": M(U(E("none"), O({"unit_ms": M(I(2)), "mode": M(E("floor", "ceil"))}))),
    "min_spend_ms": M(I(0)),
    "sets": M(A(SET, "seq", 1)),
    "unmeasured": M(E("none", "first_go_around_unbroken", "own_first_discard")),
    "pause_on_declaration": M(U(E("none"), O({"riichi": M(E("until_next_draw", "none")), "call": M(E("until_exposed", "none"))}))),
}, [_clocks_cons])

ENDS = ("lose", "disqualify", "chombo")
EXP_NO = ("correct", "cancel", "ron_restricted", "choice")


def _exp_res(v):
    rs = v.get("results", []); m = results_cons(rs, "")
    for r in rs:
        if r["kind"] in EXP_NO: m.append(f"時間が原因の結果に {r['kind']} は書けない")
        if "enforce" in r or "void_if" in r: m.append("時間が原因の結果に enforce・void_if は付けられない")
    return m


def _move_cons(v, g, p, u):
    m = _exp_res(v)
    ends = any(r["kind"] in ENDS for r in v.get("results", []))
    plain = v.get("action") == "none" and v.get("rest_of_hand") == "normal"
    if v.get("action") == "continue":
        if v.get("rest_of_hand", "normal") != "normal": m.append("action が continue の時、rest_of_hand は normal と書く")
        if ends: m.append("action が continue の時、局か対局を終える結果は書けない")
        if "results" in v and all(r["kind"] == "none" for r in v["results"]): m.append("action が continue の時は、none でない結果が要る（何も科さずに待つなら、時計を書かない）")
        return "; ".join(m) or None
    if ends and (v.get("action", "none") != "none" or v.get("rest_of_hand", "normal") != "normal"): m.append("局か対局を終える結果（lose・disqualify・chombo）の時、action は none、rest_of_hand は normal と書く")
    if plain and not ends and "results" in v: m.append("action が none で rest_of_hand が normal の時は、局か対局を終える結果（lose・disqualify・chombo）が要る")
    return "; ".join(m) or None


_rc = lambda v, g, p, u: "; ".join(_exp_res(v)) or None
ADJ = O({"by": M(E("adjudicator"))})
MOVE_EXP = O({"action": M(E("auto_discard", "continue", "none")), "results": M(RESULTS), "rest_of_hand": M(E("normal", "unlimited"))}, [_move_cons])
EXPIRY = O({
    "move": X(MOVE_EXP),
    "move_cap": X(MOVE_EXP),
    "response": X(O({"action": M(E("auto_pass")), "results": M(RESULTS)}, [_rc])),
    "declaration": X(O({"tenpai": M(E("auto_tenpai", "auto_noten"))})),
    "idle": X(O({"after_ms": M(I(1)), "then": M(E("auto_discard_mode"))})),
    "slow_play": X(O({"limit": M(ADJ), "results": M(RESULTS)}, [_rc])),
})
GAME = O({"limit_ms": M(I(1)), "then": M(U(E("stop_now"), O({"during_hand": M(I(0)), "between_hands": M(I(0))})))})
TIMING = O({
    "clocks": X(U(E("none"), CLOCKS)),
    "game": X(U(E("none"), GAME)),
    "deadlines": X(MAP(DEADLINE_NAMES, DEADLINE)),
    "expiry": X(EXPIRY),
})

# ---------------------------------------------------------------- §5 マナー（id に入らない）
_OC = "other_conduct"
MANNER_ITEMS = {"call_sequence": "call_order", "chi_after_beat": _OC, "audible_declaration": "no_declaration", "reveal_both_hands": _OC,
                "drawn_tile_apart": _OC, "gentle_discard": "rough_play", "hand_over_sticks": "rough_play", "lower_rinshan": _OC,
                "score_call": _OC, "no_criticism": _OC, "no_sakizumo": "sakizumo", "no_shown_tile": "shown_tile", "no_koshi": "koshi",
                "announce_long_think": _OC, "six_per_row": _OC, "no_talk_about_hand": _OC, "no_kotegaeshi": _OC}
TEXTS = A(O({"lang": M({"t": "name2"}), "text": M({"t": "name2"})}), "seq", 1)

NEW_GR = {"furiten": FURITEN, "claims": CLAIMS, "penalties": PENALTIES}
TOP = ["format", "version", "name", "id", "tileset", "players", "hand_size", "length", "rounds_total", "winds", "wall_rules",
       "game_rules", "end", "settlement", "timing", "unknown", "extensions", "manners", "meta"]

# 引き継ぐ項目の入れ物の種別（付表 B）
MAPS = {"game_rules.marks", "game_rules.yaku.overrides", "game_rules.flow.renchan.by_bakaze"}
SETS = {"game_rules.flow.kan_kinds", "game_rules.pao.yakuman", "game_rules.nuki.tiles", "settlement.yakitori.revive"}
ATOM = {"settlement.uma", "settlement.payout", "settlement.chips", "settlement.external_points", "game_rules.mark_overrides"}
GONE = {"game_rules.flow.riichi.furiten_riichi", "end.time_limit_sec", "game_rules.penalties.chombo", "game_rules.penalties.false_call", "game_rules.penalties.noten_riichi"}
NULLABLE = {"end.cold_points", "end.max_honba", "game_rules.flow.max_kans_per_player", "game_rules.scoring.limits.kazoe_from",
            "game_rules.scoring.shibari.from_honba", "settlement.payout", "game_rules.scoring.tsumo_table"}
# ---- 引き継ぐ項目のうち、丸ごと 1 つの値と牌山の形（付表 D）。知らないキー・型の違い・null はここで落とす
VOC = R.VOCAB
NUKI_NEW = O({"on_last_draw": D(B, False), "breaks_first_turn": D(B, True), "rinshan_yaku": D(B, True), "dora_in_hand": D(E("all", "hand", "none"), "none")})
SCORING_NEW = O({"honba": P(O({"ron": M(I(0)), "tsumo_each": M(I(0))})), "fixed_fu": D(I(20), 20)})
YAKU_NEW = O({"common_winds": D(A(E("E", "N", "S", "W"), "set"), [])})
FLOW_NEW = O({"dealer_pass": P(O({"kind": M(E("forced", "optional")), "from_honba": M(I(1)), "honba": M(E("clear", "keep"))}))})     # 親流し：連荘になる所で、親を次へ移す
EXTRA = {"dora": DORA_NEW, "flow": FLOW_NEW, "nuki": NUKI_NEW, "scoring": SCORING_NEW, "yaku": YAKU_NEW}     # 1.1.1 から引き継ぐ節に、2.0 で足した項目
YAKU_TABLE = R.YAKU_TABLES["riichi-standard"]
OFFS = A(I(0), "seq"); OFFS_NEG = A({"t": "int", "lo": -10**6}, "seq")
WALL = O({"deal": M(E("N_each_then_1_to_dealer")), "dead_wall": M(I(0)), "dora_indicator": P(OFFS), "ura_indicator": P(OFFS),
          "kan_dora": P(OFFS_NEG), "kan_ura": P(OFFS_NEG), "rinshan": P(U(E("live"), OFFS_NEG)), "rinshan_reserved": P(CONST(True)), "kan_shrink": P(I(1)),
          "break": M(O({"by": M(E("dice", "fixed", "none"))}))})
MARK_WHEN_N = O({"state": P(E("riichi")), "how": P(E("tsumo", "ron")), "ippatsu_only": P(CONST(True)), "rinshan_ok": P(CONST(False)),
                 "haitei_ok": P(CONST(False)), "menzen_only": P(CONST(True))})
MARK_F = {"effects": M(A(E("dora", "yaku", "almighty", "reverse", "none", "visible"), "set", 1)), "when": P(MARK_WHEN_N), "forced_high": P(CONST(True)),
          "value": P(I(2)), "as_ura_indicator": P(E("choose_any")), "visible_where": P(A(E("hand", "draw", "wall", "dead_wall"), "set", 1))}
MARK_N = O(MARK_F)
MARK_OV_N = O(dict({k: v for k, v in MARK_F.items() if k != "visible_where"}, tile_kind=P(STR()), tile_id=P(I(0)), mark=P(STR())))
HAN = U(CONST(False), I(1), O({"closed": P(I(1)), "open": P(I(1))}), STR(r"yakuman(:[2-9]|:[1-9][0-9]+)?"))
BAKAZE = O({k: P(B) for k in ("dealer_win", "dealer_tenpai", "all_noten", "draw", "dealer_noten")})
NUMS = A(NUM(), "seq", 1)
UMA_N = U(NUMS, O({"by_floating": M(MAP(r"[1-9][0-9]*", NUMS)), "threshold": P(U(E("start"), I(0))), "includes_threshold": P(CONST(False))}))
CHIP_N = O({"on": M(E(*VOC["chips_on"])), "kind": P(E(*VOC["win_kinds"])), "mark": P(STR()), "tile_kind": P(STR()), "tile_id": P(I(0)),
            "when": P(E("menzen", "tsumo", "ron")), "per": M(E("tile", "event")), "count": M(I(1)), "payer": M(E(*VOC["chips_payer"])),
            "kan_kind": P(A(E(*VOC["kan_kinds"]), "set", 1)), "win_tile": P(CONST(True))})
EXT_N = O({"system": M(STR()), "kind": M(E("rank_only", "rank_plus_raw", "formula")), "raw_base": P({"t": "int", "lo": -10**12}), "raw_divisor": P(I(1)),
           "rank_points": P(U(NUMS, O({"by_player_rank": M(MAP(r"[^/~\x00-\x1f\x7f]+", NUMS))}))), "rounding": P(STR(r"[a-z0-9_.]+"))})
PAYOUT_N = U(NULL, O({"unit": M(O({"code": M(STR(r"[A-Z]{2,8}")), "name": P(STR())})), "per_pt": M(NUM(0.001)), "chip_value": P(NUM(0)), "rounding": P(E("round_100"))}))
YAKI_PEN = T("kind", {"chips": {"count": M(I(1))}, "points": {"value": M(I(1))}})
YAKI_REV = A(U(E("all_cleared", "feed_yakitori", "last_cleared_returns"), O({"time_limit_sec": M(I(1))})), "set")
TSUMO_T = U(NULL, MAP(r"0|[1-9][0-9]*", A(I(0), "seq", 2)))
# 書かない時と同じ値（付表 C）。正規形で取り除く
ELEM_DROP = {"value": 1, "forced_high": False, "as_ura_indicator": "normal", "win_tile": False, "includes_threshold": True}
WHEN_DROP = {"state": "any", "how": "any", "ippatsu_only": False, "rinshan_ok": True, "haitei_ok": True, "menzen_only": False}


def _ptr(path): return "/" + path.replace(".", "/")


def _same_type(given, default, path):
    """引き継ぐ項目（決まったキーの入れ物の中）：型を厳密に比べる。"""
    if given is None:
        if path in NULLABLE: return
        raise Bad(f"{_ptr(path)}: null は書けない")
    if default is None: return
    if isinstance(default, bool):
        if not isinstance(given, bool): raise Bad(f"{_ptr(path)}: 真偽")
    elif isinstance(default, (int, float)):
        if not is_int(given): raise Bad(f"{_ptr(path)}: 整数")
    elif isinstance(default, str):
        if not isinstance(given, str): raise Bad(f"{_ptr(path)}: 文字列")
    elif isinstance(default, dict):
        if not isinstance(given, dict) and path not in ATOM: raise Bad(f"{_ptr(path)}: 入れ物")
    elif isinstance(default, list):
        if not isinstance(given, (list, dict)) or (isinstance(given, dict) and path not in ATOM): raise Bad(f"{_ptr(path)}: 並び")


def _drop(d, table):
    return {k: v for k, v in d.items() if not (k in table and type(v) is type(table[k]) and v == table[k])}


def _mark_pre(v, path):
    if not isinstance(v, dict): raise Bad(f"{path}: 入れ物")
    v = _drop(v, ELEM_DROP)
    if "when" in v:
        if not isinstance(v["when"], dict): raise Bad(f"{path}/when: 入れ物")
        w = _drop(v["when"], WHEN_DROP)
        if w: v["when"] = w
        else: del v["when"]
    return v


def _mark_when_ok(m, path):
    w = m.get("when", {})
    if w.get("state") == "riichi" and w.get("menzen_only"): raise Bad(f"{path}/when: 立直の条件があれば、menzen_only は書いてはならない（含まれている）")
    if w.get("ippatsu_only") and w.get("state") == "riichi": raise Bad(f"{path}/when: ippatsu_only があれば、state: riichi は書いてはならない（含まれている）")
    if w.get("how") == "ron" and w.get("rinshan_ok") is False: raise Bad(f"{path}/when: how が ron の時、rinshan_ok は書いてはならない（嶺上はツモだけ）")


def _han_base(name, base):
    """役の表での値を、比べる形（False／{closed, open}／yakuman の文字列／None＝表に無い）にする。"""
    if base != "riichi-standard": return None
    if name in YAKU_TABLE["yakuman"]:
        n = YAKU_TABLE["yakuman"][name]
        return "yakuman" if n == 1 else f"yakuman:{n}"
    b = YAKU_TABLE["yaku"].get(name)
    if b is None: return None
    if b is False: return False
    return {"closed": v, "open": v} if is_int(b) and (v := b) else {"closed": b.get("closed"), "open": b.get("open")} if isinstance(b, dict) else b


def _han_same(name, v, base):
    b = _han_base(name, base)
    if b is None: return v is False            # 表に無い役の false は、書かないのと同じ
    cur = {"closed": v, "open": v} if is_int(v) else ({"closed": v.get("closed"), "open": v.get("open")} if isinstance(v, dict) else v)
    return type(cur) is type(b) and cur == b


def _han_canon(name, v, path, base):
    """役の上書き：同じ値を 2 通りに書けないようにする。"""
    if isinstance(v, dict):
        if not v: raise Bad(f"{path}: 空は書けない（役を使わない時は false）")
        if "closed" in v and v.get("closed") == v.get("open"): raise Bad(f"{path}: 門前と鳴きが同じ翻数の時は、数 1 つで書く")
    if _han_same(name, v, base): raise Bad(f"{path}: 役の表と同じ値（表に無い役の false を含む）の上書きは書いてはならない")


def _elem_norm(given, path, ctx=None):
    """丸ごと 1 つの値：形を確かめ（付表 D）、書かない時と同じ値を取り除く（付表 C）。"""
    ctx = ctx or {}
    pp = _ptr(path)
    if path == "game_rules.marks":
        if not isinstance(given, dict): raise Bad(f"{pp}: 入れ物")
        out = {}
        for k, v in given.items():
            if not isinstance(k, str) or not k or re.search(r"[/~\x00-\x1f\x7f]", k): raise Bad(f"{pp}: 印の名前に使えない文字")
            m = norm(MARK_N, _mark_pre(v, f"{pp}/{k}"), f"{pp}/{k}")
            if "effects" not in m: raise Bad(f"{pp}/{k}/effects: 必須")
            if "none" in m["effects"] and len(m["effects"]) > 1: raise Bad(f"{pp}/{k}/effects: none は単独")
            if "reverse" in m["effects"] and "almighty" not in m["effects"]: raise Bad(f"{pp}/{k}/effects: reverse は almighty と共に")
            if ("visible" in m["effects"]) != ("visible_where" in m): raise Bad(f"{pp}/{k}: visible_where は、effects に visible がある時だけ必ず書く")
            if "hand" in m.get("visible_where", []) and "draw" in m.get("visible_where", []): raise Bad(f"{pp}/{k}/visible_where: draw は hand と一緒に書いてはならない（hand に含まれる）")
            if m["effects"] == ["none"]: raise Bad(f"{pp}/{k}: 効果が none だけの印は書いてはならない（書かないのと同じ）")
            _mark_when_ok(m, f"{pp}/{k}")
            out[k] = m
        return out
    if path == "game_rules.mark_overrides":
        if not isinstance(given, list): raise Bad(f"{pp}: 並び")
        out = []
        for i, v in enumerate(given):
            m = norm(MARK_OV_N, _mark_pre(v, f"{pp}/{i}"), f"{pp}/{i}")
            if "effects" not in m: raise Bad(f"{pp}/{i}/effects: 必須")
            if "visible" in m["effects"]: raise Bad(f"{pp}/{i}: visible は印（marks）にだけ書ける")
            if "none" in m["effects"] and len(m["effects"]) > 1: raise Bad(f"{pp}/{i}/effects: none は単独")
            if "tile_kind" not in m and "tile_id" not in m: raise Bad(f"{pp}/{i}: tile_kind か tile_id が必要")
            _mark_when_ok(m, f"{pp}/{i}")
            out.append(m)
        tgt = [cj({k: m.get(k) for k in ("tile_kind", "tile_id", "mark")}) for m in out]
        if len(set(tgt)) != len(tgt): raise Bad(f"{pp}: 同じ牌・同じ印を指す要素を 2 つ書いてはならない（先の 1 つしか使われない）")
        return out
    if path == "game_rules.yaku.overrides":
        out = norm(MAP(r"[a-z0-9_]+", HAN), given, pp)
        for k, v in out.items(): _han_canon(k, v, f"{pp}/{k}", ctx.get("yaku_base", "riichi-standard"))
        return out
    if path == "game_rules.flow.renchan.by_bakaze":
        out = norm(MAP(["E", "S", "W", "N"], BAKAZE), given, pp)
        outer = dict(ctx.get("renchan") or {}, dealer_noten=False)
        for k, v in out.items():
            if not v: raise Bad(f"{pp}/{k}: 空は書いてはならない")
            for a, x in v.items():
                if outer.get(a) is x: raise Bad(f"{pp}/{k}/{a}: 場風を問わない設定（または書かない時）と同じ値は書いてはならない")
        return out
    if path == "settlement.uma":
        g = _drop(given, ELEM_DROP) if isinstance(given, dict) else given
        if isinstance(g, dict) and g.get("threshold") == "return": g = {k: v for k, v in g.items() if k != "threshold"}
        out = norm(UMA_N, g, pp)
        if isinstance(out, dict):
            th = out.get("threshold")
            if is_int(th) and th in (ctx.get("return_points"), ctx.get("start_points")): raise Bad(f"{pp}/threshold: 返し点・配給原点と同じ数は、return（書かない）か start と書く")
        return out
    if path == "settlement.payout":
        if isinstance(given, dict) and "fees" in given: raise Bad("/settlement/payout/fees: 2.0 には無い項目（settlement.fees に書く）")
        g = {k: v for k, v in given.items() if not (k == "rounding" and v == "none")} if isinstance(given, dict) else given
        return norm(PAYOUT_N, g, pp)
    if path == "settlement.chips":
        if not isinstance(given, list): raise Bad(f"{pp}: 並び")
        out = []
        for i, c in enumerate(given):
            if not isinstance(c, dict): raise Bad(f"{pp}/{i}: 入れ物")
            c = _drop({k: v for k, v in c.items() if not (k == "when" and v == "always")}, ELEM_DROP)
            c = norm(CHIP_N, c, f"{pp}/{i}")
            if c.get("kind") in ("tsumo", "ron") and c.get("when") == c.get("kind"): raise Bad(f"{pp}/{i}: kind と同じ when は書いてはならない（含まれている）")
            if "kan_kind" in c and len(c["kan_kind"]) == len(VOC["kan_kinds"]): raise Bad(f"{pp}/{i}/kan_kind: 全部の種類を書いてはならない（書かないのと同じ）")
            out.append(c)
        out.sort(key=cj)
        if len(set(map(cj, out))) != len(out): raise Bad(f"{pp}: 同じ要素を 2 回書いてはならない")
        for a in out:
            for b in out:
                if a.get("when") == "tsumo" and b.get("when") == "ron" and {k: v for k, v in a.items() if k != "when"} == {k: v for k, v in b.items() if k != "when"}:
                    raise Bad(f"{pp}: when だけが tsumo と ron で違う 2 行は、when を書かない 1 行で書く")
        return out
    if path == "settlement.external_points":
        if not isinstance(given, list): raise Bad(f"{pp}: 並び")
        out = [norm(EXT_N, {k: v for k, v in e.items() if not (k == "rounding" and v == "none")} if isinstance(e, dict) else e, f"{pp}/{i}") for i, e in enumerate(given)]
        for i, e in enumerate(out):
            if "system" not in e: raise Bad(f"{pp}/{i}/system: 必須")
        if len({e["system"] for e in out}) != len(out): raise Bad(f"{pp}: 同じ system を 2 回書いてはならない")
        if [e["system"] for e in out] != sorted(e["system"] for e in out): raise Bad(f"{pp}: system の昇順に書く")
        return out
    return copy.deepcopy(given)


def _strip(given, default, path):
    """引き継ぐ項目：既定値と等しい所を取り除く。全部取り除かれたら ABSENT。"""
    if path in GONE: raise Bad(f"{_ptr(path)}: 2.0 には無い項目")
    _same_type(given, default, path)
    if path == "settlement.yakitori.revive":
        given = norm(YAKI_REV, given, _ptr(path))
        return ABSENT if given == (sorted(default, key=cj) if isinstance(default, list) else default) else given
    if path == "settlement.yakitori.penalty":
        given = norm(YAKI_PEN, given, _ptr(path)); return ABSENT if cj(given) == cj(default) else given
    if path in SETS and isinstance(given, list):
        if any(not isinstance(x, str) or not x for x in given): raise Bad(f"{_ptr(path)}: 文字列の集合")
        g = sorted(given); d = sorted(default) if isinstance(default, list) else default
        if len(set(g)) != len(g): raise Bad(f"{_ptr(path)}: 同じ要素を 2 回書いてはならない")
        return ABSENT if g == d else g
    if path in MAPS or path in ATOM:
        g = _elem_norm(given, path, CTX); d = default
        return ABSENT if cj(g) == cj(d) else g
    if not isinstance(given, dict) or not isinstance(default, dict):
        return ABSENT if (type(given) is type(default) or (is_num(given) and is_num(default))) and given == default else copy.deepcopy(given)
    d = dict(default)
    if path in R.ENABLED_DEFAULTS and given.get("enabled") is True: d.update(R.ENABLED_DEFAULTS[path])
    if path == "game_rules.scoring" and given.get("table") == "additive": d["additive"] = R.ADDITIVE_DEFAULTS
    out = {}
    for k, v in given.items():
        p = f"{path}.{k}"
        if p in GONE: raise Bad(f"{_ptr(p)}: 2.0 には無い項目")
        if p == "game_rules.scoring.tsumo_table":
            x = norm(TSUMO_T, v, _ptr(p))
            if x is not None: out[k] = x
            continue
        if p in R.OPTIONAL_KEYS:
            dv = R.OPTIONAL_KEYS[p]
            if not isinstance(v, str): raise Bad(f"{_ptr(p)}: 文字列")
            if v != dv: out[k] = copy.deepcopy(v)
            continue
        if k not in d:
            if v is None and p not in NULLABLE: raise Bad(f"{_ptr(p)}: null は書けない")
            out[k] = copy.deepcopy(v); continue
        s = _strip(v, d[k], p)
        if s is not ABSENT: out[k] = s
    return out if out else ABSENT


def is_num(v): return isinstance(v, (int, float)) and not isinstance(v, bool)
CTX = {}


def _intify(v):
    """整数値の小数（4.0）を整数にする（JSON では 4 と区別できない）。"""
    if isinstance(v, float) and math.isfinite(v) and v == int(v): return int(v)
    if isinstance(v, dict): return {k: _intify(x) for k, x in v.items()}
    if isinstance(v, list): return [_intify(x) for x in v]
    return v


def _legacy_defaults(rs):
    gr = copy.deepcopy(R.DEFAULT_GAME_RULES); del gr["penalties"]; del gr["flow"]["riichi"]["furiten_riichi"]
    en = copy.deepcopy(R.DEFAULT_END); del en["time_limit_sec"]
    se = copy.deepcopy(R.DEFAULT_SETTLEMENT)
    if is_int(rs.get("players")) and rs["players"] != 4: se["uma"] = [0] * rs["players"]
    return gr, en, se


PTR_RE = re.compile(r"(/([^/~]|~[01])+)+")


def _numbers_ok(v, path="", depth=0):
    if depth > 40: raise Bad(f"{path[:60]}…: 入れ子が深すぎる")
    return _numbers_ok0(v, path, depth)


def _numbers_ok0(v, path, depth):
    if isinstance(v, float) and not math.isfinite(v): raise Bad(f"{path}: 数ではない値")
    if isinstance(v, float) and v != int(v) and not dec_ok(v): raise Bad(f"{path}: 数の範囲の外（整数でない数は、小数 3 桁まで、絶対値 2147483.648 以下）")
    if isinstance(v, float) and v == int(v) and abs(v) > 2**53 - 1: raise Bad(f"{path}: 整数の範囲の外")
    if is_int(v) and abs(v) > 2**53 - 1: raise Bad(f"{path}: 整数の範囲の外")
    if isinstance(v, str) and any(0xD800 <= ord(c) <= 0xDFFF for c in v): raise Bad(f"{path or '/'}: 文字列に孤立サロゲート文字がある")      # 拡張の中も見る（id を計算できない）
    if isinstance(v, dict):
        for k, x in v.items():
            if not isinstance(k, str) or k == "": raise Bad(f"{path}: 空のキー")
            if k == "__proto__": raise Bad(f"{path}: キー __proto__ は書けない")
            if any(0xD800 <= ord(c) <= 0xDFFF for c in k): raise Bad(f"{path}: キーに孤立サロゲート文字がある")
            _numbers_ok(x, f"{path}/{k}", depth + 1)
    if isinstance(v, list):
        for i, x in enumerate(v): _numbers_ok(x, f"{path}/{i}", depth + 1)


def _safe(fn):
    def wrapped(*a, **k):
        try: return fn(*a, **k)
        except Bad: raise
        except RecursionError: raise Bad("入れ子が深すぎる")
        except Exception as e: raise Bad(f"形が合わない（{type(e).__name__}: {e}）")
    wrapped.__doc__ = fn.__doc__
    return wrapped


@_safe
def normal_form(rs):
    """正規形（id・name・meta・manners を除く）。形が合わなければ必ず Bad。"""
    if not isinstance(rs, dict): raise Bad("入れ物ではない")
    if rs.get("version") == "1.0" and type(rs.get("version")) is str: raise Bad("/version: 1.x のファイル（2.0 に変換してから読む）")
    _numbers_ok(rs)
    rs = _intify(rs)
    for k in rs:
        if k not in TOP: raise Bad(f"/{k}: 知らない項目")
    for k in ("format", "version", "name", "tileset", "players", "hand_size", "length", "winds", "wall_rules"):
        if k not in rs: raise Bad(f"/{k}: 必須")
    ts = rs["tileset"]
    if not isinstance(ts, dict) or set(ts) != {"name", "id"} or not isinstance(ts["name"], str) or ts["name"] == "" or not isinstance(ts["id"], str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", ts["id"]): raise Bad("/tileset: {name, id} だけ（id は sha256:…）")
    if not is_int(rs["players"]) or rs["players"] < 1: raise Bad("/players: 1 以上の整数")
    if not is_int(rs["hand_size"]) or rs["hand_size"] < 1: raise Bad("/hand_size: 1 以上の整数")
    w = rs["winds"]
    if not isinstance(w, list) or any(not isinstance(x, str) or x not in ("E", "S", "W", "N") for x in w) or len(set(w)) != len(w) or len(w) != rs["players"]: raise Bad("/winds: 長さ players の、重複の無い E／S／W／N の並び")
    if not isinstance(rs["length"], str) or rs["length"] not in ("one", "east", "east_south", "full", "custom", "endless"): raise Bad("/length: 知らない値")
    if (rs["length"] == "custom") != ("rounds_total" in rs): raise Bad("/rounds_total: length が custom の時だけ必ず書く")
    if "rounds_total" in rs:
        if not is_int(rs["rounds_total"]) or rs["rounds_total"] < 1: raise Bad("/rounds_total: 1 以上の整数")
    for k in ("game_rules", "end", "settlement"):
        if k in rs and not isinstance(rs[k], dict): raise Bad(f"/{k}: 入れ物")
    g0 = rs.get("game_rules") or {}; s0 = rs.get("settlement") or {}
    CTX.clear()
    fl = g0.get("flow") if isinstance(g0.get("flow"), dict) else {}
    rc = fl.get("renchan") if isinstance(fl.get("renchan"), dict) else {}
    CTX["renchan"] = dict({k: v for k, v in R.DEFAULT_GAME_RULES["flow"]["renchan"].items() if isinstance(v, bool)}, **{k: v for k, v in rc.items() if isinstance(v, bool)})
    yk = g0.get("yaku") if isinstance(g0.get("yaku"), dict) else {}
    CTX["yaku_base"] = yk.get("base", "riichi-standard")
    CTX["return_points"] = s0.get("return_points", 30000); CTX["start_points"] = s0.get("start_points", 25000)
    out = {k: copy.deepcopy(v) for k, v in rs.items() if k not in ("id", "name", "meta", "manners", "game_rules", "end", "settlement", "timing", "unknown", "extensions")}
    if isinstance(out.get("tileset"), dict): out["tileset"] = {"id": out["tileset"].get("id")}       # id の計算には tileset.id だけを使う
    wr = rs["wall_rules"]
    if isinstance(wr, dict) and wr.get("rinshan_reserved") is False: wr = {k: v for k, v in wr.items() if k != "rinshan_reserved"}
    out["wall_rules"] = norm(WALL, wr, "/wall_rules")
    dgr, den, dse = _legacy_defaults(rs)
    gr = dict(rs.get("game_rules") or {}); ngr = {}
    for k, node in NEW_GR.items():
        if k in gr:
            v = norm(node, gr.pop(k), f"/game_rules/{k}")
            if k == "claims" and isinstance(v, dict) and v.get("simultaneous") == {}: raise Bad("/game_rules/claims/simultaneous: 空の入れ物は書いてはならない")
            if v: ngr[k] = v
    dns = {}
    for sec, nd in EXTRA.items():
        if sec in gr:
            if not isinstance(gr[sec], dict): raise Bad(f"/game_rules/{sec}: 入れ物")
            part = dict(gr[sec])
            dn = norm(nd, {k: part.pop(k) for k in list(part) if k in nd["f"]}, f"/game_rules/{sec}")
            gr[sec] = part
            if dn: dns[sec] = dn
    old = _strip(gr, dgr, "game_rules")
    old = {} if old is ABSENT else old
    for sec, dn in dns.items(): old.setdefault(sec, {}).update(dn)
    ngr.update(old)
    if ngr: out["game_rules"] = ngr
    en = _strip(dict(rs.get("end") or {}), den, "end")
    if en is not ABSENT: out["end"] = en
    se = dict(rs.get("settlement") or {})
    sn = norm(SETTLEMENT_NEW, {k: se.pop(k) for k in list(se) if k in SETTLEMENT_NEW["f"]}, "/settlement")
    so = _strip(se, dse, "settlement"); so = {} if so is ABSENT else so
    so.update(sn)
    for un_, pp_ in ((so.get("unit"), "/settlement/unit/name"), ((so.get("payout") or {}).get("unit") if isinstance(so.get("payout"), dict) else None, "/settlement/payout/unit/name")):
        if isinstance(un_, dict) and "name" in un_ and (not isinstance(un_["name"], str) or un_["name"] == ""): raise Bad(f"{pp_}: 空でない文字列")
    if isinstance(so.get("unit"), dict):                  # 単位の表示名は id に入れない
        so["unit"] = {k: v for k, v in so["unit"].items() if k != "name"}
        if not so["unit"]: del so["unit"]
    if isinstance(so.get("payout"), dict) and isinstance(so["payout"].get("unit"), dict): so["payout"] = dict(so["payout"], unit={k: v for k, v in so["payout"]["unit"].items() if k != "name"})
    if so: out["settlement"] = so
    if "timing" in rs:
        t = norm(TIMING, rs["timing"], "/timing")
        if not t: raise Bad("/timing: 空は書いてはならない")
        out["timing"] = t
    if "unknown" in rs:
        u = rs["unknown"]
        if not isinstance(u, list) or not u or any(not isinstance(x, str) or not PTR_RE.fullmatch(x) for x in u): raise Bad("/unknown: JSON Pointer（RFC 6901）の、空でない集合")
        u = sorted(u)
        if len(set(u)) != len(u): raise Bad("/unknown: 同じ道筋を 2 回書いてはならない")
        for a in u:
            for b in u:
                if a != b and b.startswith(a + "/"): raise Bad(f"/unknown: {a} と、その配下 {b} を同時に書いてはならない")
        out["unknown"] = u
    if "extensions" in rs:
        x = rs["extensions"]
        if not isinstance(x, dict) or not x: raise Bad("/extensions: 空は書いてはならない")
        for k, v in x.items():
            if not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", k) or not isinstance(v, dict) or not isinstance(v.get("required"), bool):
                raise Bad(f"/extensions/{k}: 逆ドメイン名のキーと、required（真偽）が要る")
        out["extensions"] = copy.deepcopy(x)
    return out


@_safe
def compute_id(rs): return sha256_id(normal_form(rs))

TIME_PARTS = ("clocks", "game", "expiry")


@_safe
def id_without_time(rs):
    """時間を除いた id：timing の clocks・game・expiry と、その配下を指す unknown を除く。deadlines は残す。"""
    n = normal_form(rs)
    t = {k: v for k, v in n.get("timing", {}).items() if k not in TIME_PARTS}
    if t: n["timing"] = t
    else: n.pop("timing", None)
    u = [p for p in n.get("unknown", []) if not any(p == f"/timing/{k}" or p.startswith(f"/timing/{k}/") for k in TIME_PARTS)]
    if u: n["unknown"] = u
    else: n.pop("unknown", None)
    return sha256_id(n)


def _unknown_check(p, n, rs, errs):
    """unknown の道筋 1 つを確かめる（§1.3）。"""
    if p in ("/settlement/unit/name", "/settlement/payout/unit/name"): return errs.append(f"/unknown: id に入らない表示名は指せない {p}")
    parts = p[1:].split("/")
    roots = {("game_rules", "furiten"): FURITEN, ("game_rules", "claims"): CLAIMS, ("game_rules", "penalties"): PENALTIES, ("timing",): TIMING}
    node = None
    for r, nd in roots.items():
        if tuple(parts[:len(r)]) == r: node, rest, kind, at = nd, parts[len(r):], ("X" if r == ("timing",) else "D"), list(r)
    if node is None and parts[0] == "game_rules" and len(parts) > 2 and parts[1] in EXTRA and parts[2] in EXTRA[parts[1]]["f"]: node, rest, kind, at = EXTRA[parts[1]], parts[2:], "D", parts[:2]
    if node is None and parts[0] == "settlement" and len(parts) > 1 and parts[1] in SETTLEMENT_NEW["f"]: node, rest, kind, at = SETTLEMENT_NEW, parts[1:], "D", parts[:1]
    if node is not None:
        cur = n
        for a in at: cur = cur.get(a, {}) if isinstance(cur, dict) else {}
        for i, q in enumerate(rest):
            while node["t"] == "union":
                alts = [a for a in node["alts"] if a["t"] in ("obj", "map")]
                if not alts: return errs.append(f"/unknown: 存在しない道筋 {p}")
                node = alts[0]
                if not isinstance(cur, dict): return errs.append(f"/unknown: 親を入れ物で書いていない {p}")
            if node["t"] == "obj":
                if q not in node["f"]: return errs.append(f"/unknown: 存在しない道筋 {p}")
                if kind != "D" and not isinstance(cur, dict): return errs.append(f"/unknown: 親を書いていない {p}")
                kind, node, _ = node["f"][q]
                cur = cur.get(q, ABSENT) if isinstance(cur, dict) else ABSENT
                if kind == "X" and cur is ABSENT: return errs.append(f"/unknown: 「書かない＝定めない」の項目は unknown に書けない（書かなければよい） {p}")
            elif node["t"] == "arr" and node["mode"] == "seq":
                if not re.fullmatch(r"0|[1-9][0-9]*", q) or not isinstance(cur, list) or int(q) >= len(cur): return errs.append(f"/unknown: 存在しない添字 {p}")
                node = node["node"]; cur = cur[int(q)]
            elif node["t"] == "map":
                if kind == "X" or at + rest[:i] == ["timing", "deadlines"]: return errs.append(f"/unknown: 期限（定めないの項目）の名前と中は指せない {p}")
                if not isinstance(cur, dict) or q not in cur: return errs.append(f"/unknown: 書いていない名前は指せない {p}")
                node = node["node"]; cur = cur[q]; kind = "M"
            else: return errs.append(f"/unknown: 集合の中・種類で形が変わる入れ物の中は指せない {p}")
        if kind == "X": errs.append(f"/unknown: 「書かない＝定めない」の項目は unknown に書けない {p}")
        elif node["t"] in ("obj",) and any(k == "X" for k, _, _ in node["f"].values()): errs.append(f"/unknown: 「定めない」の項目を含む入れ物は指せない {p}")
        return
    # 引き継ぐ項目
    if p == "/tileset": return
    dotted = ".".join(parts)
    if parts[0] not in ("game_rules", "end", "settlement") or len(parts) < 2: return errs.append(f"/unknown: 指せない道筋 {p}")
    if any(dotted == g or dotted.startswith(g + ".") for g in GONE): return errs.append(f"/unknown: 2.0 には無い項目 {p}")
    rsn = {k: v for k, v in rs.items() if k not in ("game_rules", "end", "settlement", "wall_rules")}
    rsn.update({k: copy.deepcopy(n[k]) for k in ("game_rules", "end", "settlement", "wall_rules") if k in n})
    try: cur = R.normalize(to_legacy(rsn))
    except Exception: return                  # 引き継ぐ項目が 1.x の形にならない時（その誤りは別に挙がる）は、道筋を確かめない（正しい道筋まで誤りと言わない）
    path = ""
    for q in parts:
        if path in SETS or path in ("settlement.chips", "game_rules.mark_overrides"): return errs.append(f"/unknown: 集合・並びの中は指せない {p}")
        if isinstance(cur, dict) and q in cur: cur = cur[q]
        elif (f"{path}.{q}" if path else q) in R.OPTIONAL_KEYS: cur = None
        elif isinstance(cur, list) and path == "settlement.external_points" and re.fullmatch(r"0|[1-9][0-9]*", q) and int(q) < len(cur): cur = cur[int(q)]
        else: return errs.append(f"/unknown: 存在しない道筋、または指せない所 {p}")
        path = q if not path else f"{path}.{q}"


def to_legacy(rs):
    """引き継ぐ項目だけの 1.x の形にして、公開版の検証器に渡す。"""
    o = {k: copy.deepcopy(v) for k, v in rs.items() if k in ("format", "name", "tileset", "players", "hand_size", "length", "rounds_total", "winds", "wall_rules", "game_rules", "end", "settlement")}
    o["version"] = "1.0"
    gr = o.get("game_rules") or {}
    for k in NEW_GR: gr.pop(k, None)
    for sec, nd in EXTRA.items():
        if isinstance(gr.get(sec), dict):
            for k in nd["f"]: gr[sec].pop(k, None)
            if not gr[sec]: del gr[sec]
    if isinstance(o.get("wall_rules"), dict): o["wall_rules"].pop("kan_shrink", None)
    fl_ = gr.get("flow")
    if isinstance(fl_, dict) and fl_.get("kan_kinds") == []: fl_["max_kans"] = 0     # カンの無いルール：嶺上牌の枚数の検査を、カン 0 回として受ける
    for m in (gr.get("marks") or {}).values() if isinstance(gr.get("marks"), dict) else []:
        if isinstance(m, dict) and isinstance(m.get("effects"), list) and "visible" in m["effects"]:
            m["effects"] = [e for e in m["effects"] if e != "visible"] or ["none"]; m.pop("visible_where", None)
    for k in SETTLEMENT_NEW["f"]: (o.get("settlement") or {}).pop(k, None)
    ch_ = (o.get("settlement") or {}).get("chips") if isinstance(o.get("settlement"), dict) else None
    for c_ in ch_ if isinstance(ch_, list) else []:
        if isinstance(c_, dict) and c_.get("win_tile") is False: del c_["win_tile"]
    g = (rs.get("timing") or {}).get("game") if isinstance(rs.get("timing"), dict) else None
    if isinstance(g, dict) and is_int(g.get("limit_ms")): o.setdefault("end", {})["time_limit_sec"] = max(1, g["limit_ms"] // 1000)
    try: o["id"] = R.compute_id(R.normalize(o))
    except Exception: pass
    return o


def loads(text):
    """JSON を読む。同じ入れ物の同じキー、NaN・Infinity はエラー。"""
    def pairs(ps):
        d = {}
        for k, v in ps:
            if k in d: raise Bad(f"同じキーを 2 回書いてはならない: {k}")
            d[k] = v
        return d
    def const(c): raise Bad(f"数ではない値: {c}")
    if isinstance(text, (bytes, bytearray)):
        try: text = bytes(text).decode("utf-8")
        except UnicodeDecodeError: raise Bad("UTF-8 として読めない")
    if not isinstance(text, str): raise Bad("文字列ではない")
    if len(text) > 4_000_000: raise Bad("大きすぎる（400 万字まで）")
    depth = mx = 0; instr = esc = False
    for ch in text:                                   # 入れ子の深さを、読む前に数える
        if instr:
            if esc: esc = False
            elif ch == "\\": esc = True
            elif ch == '"': instr = False
        elif ch == '"': instr = True
        elif ch in "[{": depth += 1; mx = max(mx, depth)
        elif ch in "]}": depth -= 1
    if mx > 40: raise Bad("入れ子が深すぎる（40 段まで）")
    def fl(x):
        v = float(x)
        if not math.isfinite(v): raise Bad(f"数の範囲の外: {x[:20]}")
        return v
    def it(x):
        if len(x) > 17: raise Bad(f"整数の範囲の外: {x[:20]}…")
        return int(x)
    try: return json.loads(text, object_pairs_hook=pairs, parse_constant=const, parse_float=fl, parse_int=it)
    except Bad: raise
    except (ValueError, RecursionError) as e: raise Bad(f"JSON として読めない: {e}")


def validate(rs, check_id=True):
    """(正規形, id, 警告) を返す。エラーは必ず Bad。"""
    try: return _validate(rs, check_id)
    except Bad: raise
    except RecursionError: raise Bad("入れ子が深すぎる")
    except Exception as e: raise Bad(f"形が合わない（{type(e).__name__}: {e}）")


def _results_walk(results):
    for r in results:
        yield r
        if r["kind"] == "choice":
            for o in r.get("options", []): yield from _results_walk(o)


def _strings_ok(v, path, errs):
    """文字列（キーも値も）：NFC でないもの、制御文字（U+0000〜U+001F、U+007F）、孤立サロゲートはエラー。拡張の中は見ない。"""
    import unicodedata
    def bad(t):
        if any(ord(c) < 0x20 or ord(c) == 0x7F for c in t): return "制御文字"
        if any(0xD800 <= ord(c) <= 0xDFFF for c in t): return "孤立サロゲート"
        if not unicodedata.is_normalized("NFC", t): return "NFC でない"
        return None
    if isinstance(v, str):
        b = bad(v)
        if b: errs.append(f"{path or '/'}: 文字列に{b}文字がある" if b != "NFC でない" else f"{path or '/'}: 文字列が NFC でない")
    elif isinstance(v, dict):
        for k, x in v.items():
            if isinstance(k, str) and bad(k): errs.append(f"{path}/{k!r}: キーの文字列が不正（{bad(k)}）")
            if path == "" and k == "extensions": continue
            _strings_ok(x, f"{path}/{k}", errs)
    elif isinstance(v, list):
        for i, x in enumerate(v): _strings_ok(x, f"{path}/{i}", errs)


def _validate(rs, check_id):
    if not isinstance(rs, dict): raise Bad("入れ物ではない")
    _numbers_ok(rs)
    rs = _intify(rs)
    n = normal_form(rs)
    errs, warns = [], []
    _strings_ok(rs, "", errs)
    if rs.get("format") != "nmahjong-ruleset": errs.append("/format: nmahjong-ruleset ではない")
    if rs.get("version") != "2": errs.append("/version: \"2\" ではない" + ("（1.x のファイル）" if rs.get("version") == "1.0" else ""))
    if not isinstance(rs.get("name"), str) or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", rs["name"]): errs.append("/name: [a-z0-9]+ をハイフンでつないだ名前")
    leg = to_legacy(rs)
    try: R.validate(leg, _v2_legacy=True)
    except R.ValidationError as e: errs.append("引き継ぐ項目: " + str(e))
    try: legn = R.normalize(leg)
    except R.ValidationError: legn = None
    unknown = set(n.get("unknown", []))
    gr = n.get("game_rules", {})
    for k, node in NEW_GR.items(): check(node, gr.get(k, {}), f"/game_rules/{k}", errs, unknown)
    for sec, nd in EXTRA.items(): check(nd, {k: v for k, v in gr.get(sec, {}).items() if k in nd["f"]}, f"/game_rules/{sec}", errs, unknown)
    se = n.get("settlement", {})
    check(SETTLEMENT_NEW, {k: v for k, v in se.items() if k in SETTLEMENT_NEW["f"]}, "/settlement", errs, unknown)
    tm = n.get("timing", {})
    if tm: check(TIMING, tm, "/timing", errs, unknown)
    flow = legn["game_rules"]["flow"] if legn else {}
    nuki_on = bool(legn and legn["game_rules"]["nuki"].get("enabled"))
    # 印
    for name, m in (gr.get("marks") or {}).items():
        vis = "visible" in (m.get("effects") or []); vw = m.get("visible_where")
        if vis != (vw is not None): errs.append(f"/game_rules/marks/{name}: visible_where は、effects に visible がある時だけ必ず書く")
        if vw is not None and (not vw or any(x not in ("hand", "draw", "wall", "dead_wall") for x in vw)): errs.append(f"/game_rules/marks/{name}/visible_where: hand・draw・wall・dead_wall の集合（1 つ以上）")
        if vw is not None and "hand" in vw and "draw" in vw: errs.append(f"/game_rules/marks/{name}/visible_where: draw は hand と一緒に書いてはならない（hand に含まれる）")
    for i, m in enumerate(gr.get("mark_overrides") or []):
        if "visible" in (m.get("effects") or []) or "visible_where" in m: errs.append(f"/game_rules/mark_overrides/{i}: visible は印（marks）にだけ書ける")
    # ---- 節をまたぐ制約（正規形に既定値を当てた値で見る）
    pen = fill(PENALTIES, gr.get("penalties", {})); fur = fill(FURITEN, gr.get("furiten", {})); clm = fill(CLAIMS, gr.get("claims", {}))
    acts = pen.get("acts", {}); dls = tm.get("deadlines", {}); exp = tm.get("expiry", {}); clocks = tm.get("clocks")
    chombos = pen["results"]["chombo"]; warnings = pen["results"]["warnings"]
    written_ch = gr.get("penalties", {}).get("results", {}).get("chombo")
    used_ch, used_lv = set(), set()
    places = [(f"/game_rules/penalties/acts/{a}/{s}/{i}", row.get("results", [])) for a, st in acts.items() for s, rows in st.items() for i, row in enumerate(rows)]
    places += [(f"/timing/expiry/{k}", e["results"]) for k, e in exp.items() if "results" in e]
    places += [(f"/game_rules/penalties/results/warnings/{lv}", [w["then"]]) for lv, w in warnings.items() if "then" in w]
    for where, results in places:
        for r in _results_walk(results):
            if r["kind"] == "chombo" and "name" in r:          # 名前の無いチョンボは、必須の抜け（check が「必須」と挙げる）
                used_ch.add(r["name"])
                if r["name"] not in chombos: errs.append(f"{where}: results.chombo に {r['name']} が無い")
            if r["kind"] == "warning" and "level" in r: used_lv.add(r["level"])
            if not where.startswith("/game_rules/penalties/acts/") and ((r["kind"] == "ron_restricted" and r.get("tiles") == "involved_tile") or (r["kind"] == "pay_others" and r.get("per") == "tile")):
                errs.append(f"{where}: 牌が関わらない所（警告の then・時間切れ）に、ron_restricted（involved_tile）・pay_others（per: tile）は使えない")
            if r["kind"] == "chombo" and r.get("name") == "intentional" and not where.startswith("/game_rules/penalties/acts/"): errs.append(f"{where}: チョンボの定義 intentional は、when.intentional が true の罰の行でだけ使える")
    for lv, w in warnings.items():
        if lv not in used_lv: errs.append(f"/game_rules/penalties/results/warnings/{lv}: どの結果からも使われていない段階は書いてはならない")
    if written_ch == {}: errs.append("/game_rules/penalties/results/chombo: 空は書いてはならない（定義を使わないなら、書かない）")
    _HD = "/game_rules/penalties/acts/houki_declaration"; _WP = "/game_rules/penalties/results/warnings/"
    _lv_out = {r.get("level") for pl_, results in places if not pl_.startswith(_HD) and not pl_.startswith(_WP) for r in _results_walk(results) if r["kind"] == "warning"}
    houki_used = any(r["kind"] == "agari_houki" for pl_, results in places if not pl_.startswith(_HD) and not (pl_.startswith(_WP) and pl_[len(_WP):] not in _lv_out) for r in _results_walk(results))
    if "agari_houki" in gr.get("penalties", {}).get("results", {}) and not houki_used:
        errs.append("/game_rules/penalties/results/agari_houki: 和了放棄の結果がどこにも無い時は書いてはならない")
    def weight(d):
        pay = d.get("pay", {})
        if pay.get("kind") == "points":
            nd = pay.get("non_dealer_offender") or {}
            return ("points", [(pay.get("dealer_offender") or {}).get("to_each"), nd.get("to_dealer"), nd.get("to_non_dealer")])
        return (pay.get("kind"), [pay.get("value")])
    if "standard" in chombos:
        k0, v0 = weight(chombos["standard"])
        for nm, sign in (("minor", -1), ("major", 1)):
            if nm in chombos:
                k1, v1 = weight(chombos[nm])
                if k1 != k0 and k0 is not None and k1 is not None: errs.append(f"/game_rules/penalties/results/chombo/{nm}: {nm} の払い方の種類（pay.kind）は standard と同じにする")
                if k1 == k0 and any(is_int(x) and is_int(y) and (y - x) * sign < 0 for x, y in zip(v0, v1)): errs.append(f"/game_rules/penalties/results/chombo/{nm}: {nm} は standard より{'軽い' if sign < 0 else '重い'}定義に使う")
    if written_ch is not None:
        for nm in written_ch:
            if nm not in used_ch: errs.append(f"/game_rules/penalties/results/chombo/{nm}: どの結果からも使われていない定義は書いてはならない")
        defs = [cj(d) for d in written_ch.values()]
        if len(set(defs)) != len(defs): errs.append("/game_rules/penalties/results/chombo: 中身が同じ定義を 2 つの名前で書いてはならない")
    if used_ch - {"standard"} and "standard" not in used_ch: errs.append("/game_rules/penalties/results/chombo: standard 以外の名前は、standard を使っているルールでだけ使える")
    for a, st in acts.items():
        for s, rows in st.items():
            for i, row in enumerate(rows):
                wd = row.get("when", {}).get("within_deadline")
                dn_ = {"misworded_declaration": "correct_declaration", "tahai": "correct_tahai", "shouhai": "correct_shouhai"}.get(a)
                if dn_ and not wd and isinstance(dls.get(dn_), dict) and any(r["kind"] == "correct" for r in _results_walk(row.get("results", []))):
                    errs.append(f"/game_rules/penalties/acts/{a}/{s}/{i}: timing.deadlines.{dn_} があるルールでは、結果 correct は when.within_deadline の行にだけ書ける")
                if wd and (wd not in dls or dls[wd] == "not_allowed"): errs.append(f"/game_rules/penalties/acts/{a}/{s}/{i}: timing.deadlines.{wd} が無い（または not_allowed）")
                if a == "no_declaration" and clm["audible"] == "required" and any(r["kind"] == "correct" for r in _results_walk(row.get("results", []))):
                    errs.append(f"/game_rules/penalties/acts/{a}/{s}/{i}: claims.audible が required（発声の無い行為は無効）の時、結果に correct は書けない")
                if a == "misworded_declaration" and dls.get("correct_declaration") == "not_allowed" and any(r["kind"] == "correct" for r in _results_walk(row.get("results", []))):
                    errs.append(f"/game_rules/penalties/acts/{a}/{s}/{i}: correct_declaration が not_allowed なのに、結果に correct がある")
    can = {"chi": flow.get("chi", True), "pon": flow.get("pon", True), "kan": "minkan" in flow.get("kan_kinds", ["minkan"])}
    any_kan = bool(flow.get("kan_kinds", ["ankan"])); any_call = can["chi"] or can["pon"] or can["kan"]
    possible = {"chi": can["chi"], "pon": can["pon"], "kan": any_kan, "ron": True, "tsumo": True, "riichi": True}
    for a, st in acts.items():
        if a in DECL_DOMAIN:
            dom = [x for x in DECL_DOMAIN[a] if possible[x] and (a != "late_declaration" or ((x != "kan" or can["kan"]) and x in dls))]; key = "declaration"
            if a == "houki_declaration":
                hk_ = n["game_rules"]["penalties"]["results"]["agari_houki"] if "agari_houki" in n.get("game_rules", {}).get("penalties", {}).get("results", {}) else {}
                dom = [x for x in DECL_DOMAIN[a] if possible[x] or (x == "kan" and nuki_on)]          # 抜きの発声は kan に含める
                dom = [x for x in dom if not ((x in ("chi", "pon", "kan") and hk_.get("calls") is True) or (x == "riichi" and hk_.get("riichi") is True))]
        elif a == "other_conduct": dom, key = [k for k, v in MANNER_ITEMS.items() if v == _OC], "conduct"
        elif a in CONDUCT_DOMAIN: dom, key = CONDUCT_DOMAIN[a], "conduct"
        else: dom, key = None, "declaration"
        for s_, rows in st.items():
            m_ = rows_cons(rows, dom, key, open_dom=(a == "other_conduct"))
            if m_: errs.append(f"/game_rules/penalties/acts/{a}/{s_}: {m_}")
    need = {"furiten_riichi": (fur["riichi"] != "allowed", "furiten.riichi が allowed でない"),
            "empty_call": (any_call or any_kan, "鳴きかカンがある"), "call_order": (any_call or any_kan, "鳴きかカンがある"), "wrong_call": (any_call or any_kan, "鳴きかカンがある"),
            "illegal_kan_after_riichi": (any_kan, "カンがある"), "missed_kan": (any_kan, "カンがある"), "pass_after_riichi": (fur["riichi_pass"]["allowed"] is False, "furiten.riichi_pass.allowed が false"),
            "false_nine_terminals": (bool((flow.get("ryukyoku") or {}).get("nine_terminals")), "flow.ryukyoku.nine_terminals が true"),
            "missed_nuki": (nuki_on, "nuki.enabled が true"),
            "houki_declaration": (houki_used, "和了放棄の結果がどこかにある"),
            "late_declaration": (any(k in dls for k in ("ron", "pon", "kan", "chi")), "timing.deadlines に ron・pon・kan・chi のどれかがある"),
            "kuikae": (flow.get("kuikae", "forbidden") != "allowed", "flow.kuikae が allowed でない"),
            "open_riichi_deal_in": (bool((flow.get("open_riichi") or {}).get("enabled")), "flow.open_riichi.enabled が true")}
    for a, (ok, what) in need.items():
        if a in acts and not ok: errs.append(f"/game_rules/penalties/acts/{a}: この行為が起こりえない設定（前提：{what}）")
    if fur["riichi"] == "open_only" and not (flow.get("open_riichi") or {}).get("enabled"): errs.append("/game_rules/furiten/riichi: open_only は、flow.open_riichi.enabled が true の時だけ")
    fw = gr.get("furiten", {})
    if not nuki_on and ("nuki" in fw.get("river_counts", {}) or "nuki" in fw.get("pass_counts", {})): errs.append("/game_rules/furiten: 抜きの無いルールで、river_counts.nuki・pass_counts.nuki を書いてはならない")
    if "kakan" not in flow.get("kan_kinds", ["kakan"]) and ("kakan" in fw.get("river_counts", {}) or "chankan" in fw.get("pass_counts", {})): errs.append("/game_rules/furiten: 加槓の無いルールで、river_counts.kakan・pass_counts.chankan を書いてはならない")
    if "called" in fw.get("river_counts", {}) and not any_call: errs.append("/game_rules/furiten/river_counts/called: 鳴きの無いルールで書いてはならない")
    if gr.get("claims", {}).get("simultaneous") == {}: errs.append("/game_rules/claims/simultaneous: 空の入れ物は書いてはならない（window_ms が不明なら、simultaneous そのものに印を付けて、書かない）")
    if "precedence" in gr.get("claims", {}) and not any_call: errs.append("/game_rules/claims/precedence: 鳴きの無いルールで書いてはならない（宣言はロンだけ）")
    if rs.get("length") == "one" and any(d.get(k) == "passes_except_last_round" for d in chombos.values() for k in ("dealer_on_own", "dealer_on_other")): errs.append("/game_rules/penalties/results/chombo: 1 局だけの対局で passes_except_last_round を書いてはならない（stays と同じ）")
    par = acts.get("pass_after_riichi", {}).get("found", [])
    if len(par) == 1 and "when" not in par[0] and any((r["kind"] == "agari_houki" and r.get("scope") == "this_hand") or (r["kind"] == "chombo" and "enforce" not in r) for r in par[0].get("results", [])):
        if "effect" in fw.get("riichi_pass", {}) or "riichi_pass" in fw.get("tsumo", {}): errs.append("/game_rules/furiten: 立直後の見送りが必ず和了放棄かその場のチョンボになるルールで、riichi_pass.effect・tsumo.riichi_pass を書いてはならない（効かない）")
    # 2.0 で足した項目（牌山・抜き・本場）
    wr_ = n.get("wall_rules", {}); reserved = wr_.get("rinshan_reserved") is True
    neg = [k for k in ("kan_dora", "kan_ura", "rinshan") if isinstance(wr_.get(k), list) and any(is_int(x) and x < 0 for x in wr_[k])]
    if "kan_shrink" in wr_ and not reserved: errs.append("/wall_rules/kan_shrink: rinshan_reserved が true の時だけ書ける（取り分けない時は、補充 1 枚ごとに山が 1 枚減る）")
    if reserved and neg and "kan_shrink" not in wr_:
        errs.append(f"/wall_rules/kan_shrink: rinshan_reserved が true で、{'・'.join(neg)} に負の位置がある時は必須（カンで山が減らないと、その位置の牌が山に残る）")
    ks = wr_.get("kan_shrink")
    if reserved and "rinshan" in neg: errs.append("/wall_rules/rinshan: rinshan_reserved が true の時、負の位置は書けない（取り分ける牌は、王牌の中の位置で書く）")
    if is_int(ks):
        if not any_kan: errs.append("/wall_rules/kan_shrink: カンの無いルールで書いてはならない（効かない）")
        if ks == 1 and not nuki_on: errs.append("/wall_rules/kan_shrink: 抜きの無いルールで 1 は書いてはならない（取り分けない書き方＝rinshan_reserved なし、と同じ動き）")
        for k in ("kan_dora", "kan_ura"):
            for i_, x in enumerate(wr_.get(k) or []):
                if is_int(x) and x < 0 and -x > ks * (i_ + 1): errs.append(f"/wall_rules/{k}/{i_}: {i_ + 1} 回目のカンまでに山から外れる枚数（kan_shrink × {i_ + 1}）より深い位置は書けない")
    for k_ in ("breaks_first_turn", "rinshan_yaku", "dora_in_hand"):
        if k_ in gr.get("nuki", {}) and not nuki_on: errs.append(f"/game_rules/nuki/{k_}: 抜きのあるルール（nuki.enabled が true）でだけ書ける")
    if "fixed_fu" in gr.get("scoring", {}):
        if legn and legn["game_rules"]["scoring"]["fu"]["enabled"] is not False: errs.append("/game_rules/scoring/fixed_fu: 符計算をしないルール（fu.enabled が false）でだけ書ける")
        if gr["scoring"]["fixed_fu"] not in (20, 30, 40): errs.append("/game_rules/scoring/fixed_fu: 20・30・40 のどれか")
        if legn and legn["game_rules"]["scoring"]["table"] != "standard": errs.append("/game_rules/scoring/fixed_fu: 符を使う点数表（table が standard）でだけ書ける")
    cw_ = gr.get("yaku", {}).get("common_winds") or []
    if cw_ and legn and legn["game_rules"]["nuki"].get("enabled") and legn["game_rules"]["nuki"].get("as_yakuhai") == "common" and set(cw_) & set(legn["game_rules"]["nuki"].get("tiles") or []):
        errs.append("/game_rules/yaku/common_winds: nuki.as_yakuhai が common の時、抜く牌（nuki.tiles）と同じ牌は書いてはならない（もう常に役牌）")
    if "on_last_draw" in gr.get("nuki", {}) and not (nuki_on and reserved): errs.append("/game_rules/nuki/on_last_draw: 抜きがあり、補充の牌を取り分けるルール（rinshan_reserved が true）でだけ書ける")
    hb = gr.get("scoring", {}).get("honba")
    if hb is not None:
        if "honba_points" in gr.get("scoring", {}): errs.append("/game_rules/scoring/honba_points: honba を書いた時は書いてはならない（効かない）")
        if legn and (legn["game_rules"]["scoring"].get("payment") != "standard" or legn["game_rules"]["scoring"].get("table") == "additive"): errs.append("/game_rules/scoring/honba: payment が standard で、加点方式（table: additive）でない時だけ書ける")
        if is_int(hb.get("ron")) and is_int(hb.get("tsumo_each")) and is_int(rs.get("players")) and hb["ron"] == hb["tsumo_each"] * (rs["players"] - 1):
            errs.append("/game_rules/scoring/honba: ロンの額が「ツモ 1 人分 ×（人数 − 1）」の時は、honba_points（＝ツモ 1 人分 × 3）で書く")
    # 引き継ぐ項目の「効かない値」
    if legn:
        G = legn["game_rules"]; ng = gr
        for k in ng.get("dora", {}).get("values", {}):
            if G["dora"].get(k) is False: errs.append(f"/game_rules/dora/values/{k}: 使わないドラの翻数を書いてはならない")
        if G["scoring"]["fu"]["enabled"] is False and set(ng.get("scoring", {}).get("fu", {})) - {"enabled"}: errs.append("/game_rules/scoring/fu: 符を使わないルールで、符の細目を書いてはならない")
        if G["scoring"]["shibari"]["from_honba"] is None and ng.get("scoring", {}).get("shibari"): errs.append("/game_rules/scoring/shibari: 縛りの無いルール（from_honba が null）で、縛りの細目を書いてはならない")
        if rs.get("players") != 3 and "tsumo_loss" in ng.get("scoring", {}): errs.append("/game_rules/scoring/tsumo_loss: 3 人のルールでだけ書ける")
        if "max_kans" in ng.get("flow", {}) and (ng["flow"]["max_kans"] == 0 or not any_kan): errs.append("/game_rules/flow/max_kans: カンの無いルールは kan_kinds を空にして書く（max_kans は書かない）")
    if "same_turn" in gr.get("furiten", {}) and fur["same_turn"] == "until_own_draw_discard" and not any_call: errs.append("/game_rules/furiten/same_turn: 鳴きの無いルールで until_own_draw_discard を書いてはならない（until_own_discard と同じ）")
    if "chips_cap" in se and not (legn and legn["settlement"]["chips"]): errs.append("/settlement/chips_cap: 祝儀（settlement.chips）の無いルールで書いてはならない")
    for k, ok in can.items():
        if not ok and k in dls: errs.append(f"/timing/deadlines/{k}: その宣言ができないルールで、期限を書いてはならない")
    if not (can["chi"] and (can["pon"] or can["kan"])) and "precedence" in gr.get("claims", {}) and clm["precedence"] == "first_declared_calls": errs.append("/game_rules/claims/precedence: チーと、ポンか大明槓の両方が無いルールで first_declared_calls を書いてはならない（by_kind と同じ）")
    if rs.get("players") == 2 and "claims" in gr and set(gr["claims"]) - {"audible"}: errs.append("/game_rules/claims: 2 人のルールで precedence・simultaneous を書いてはならない（宣言が重ならない）")
    for nm, d in dls.items():
        for x in deadline_cons(nm, d): errs.append(f"/timing/deadlines/{nm}: {x}")
        if isinstance(d, dict) and not any_call and any(e in ("call_started", "call_shown") for e in d.get("events", [])): errs.append(f"/timing/deadlines/{nm}: 鳴きの無いルールで、鳴きの出来事を書いてはならない")
    if "rule" in gr.get("dora", {}) and legn:
        for k in gr["dora"]["rule"]:
            if legn["game_rules"]["dora"].get(k) is False: errs.append(f"/game_rules/dora/rule/{k}: 使わないドラの決め方を書いてはならない")
    if any(f.get("unit") == "reward" for f in se.get("fees", [])) and not (rs.get("settlement") or {}).get("payout"): errs.append("/settlement/fees: unit が reward の行は、settlement.payout がある時だけ")
    for f in se.get("fees", []):
        if "by_rank" in f and len(f["by_rank"]) != rs.get("players"): errs.append("/settlement/fees: by_rank の長さは人数")
    # 時間
    if clocks == "none":
        for k in ("move", "move_cap", "response", "declaration", "idle"):
            if k in exp: errs.append(f"/timing/expiry/{k}: clocks が none の時は書いてはならない")
    if not isinstance(clocks, dict):
        for k in ("response", "declaration"):
            if k in exp: errs.append(f"/timing/expiry/{k}: 測る組のある clocks を書いた時だけ書ける")
    if "move_cap" in exp:
        if "move" not in exp: errs.append("/timing/expiry/move_cap: move を書いた時だけ書ける")
        elif exp["move_cap"] == exp["move"]: errs.append("/timing/expiry/move_cap: move と同じ中身は書いてはならない（書かない＝move と同じ）")
        def _capset(s_):
            st_ = s_.get("stages", []); sc_ = s_.get("scenes") or {}; hb = lambda x: "bank" in x or "periods" in x
            return (any(hb(x) and "cap_ms" in x for x in st_) or ("cap_ms" in sc_.get("hand_first_move", {}) and any(hb(x) for x in st_))
                    or ("cap_ms" in sc_.get("game_first_move", {}) and bool(st_) and hb(st_[0])))
        if not (isinstance(clocks, dict) and any(_capset(s_) for s_ in clocks.get("sets", []))):
            errs.append("/timing/expiry/move_cap: bank か periods のある段に cap_ms がある時、その段のある組に hand_first_move の cap_ms がある時、最初の段に bank か periods がある組に game_first_move の cap_ms がある時だけ書ける")
    if isinstance(clocks, dict):
        sets = clocks.get("sets", [])
        CP = "/timing/clocks"
        unk_sets = False
        def _absent(i, t):
            cur = sets[i]
            for k in t.split("/"):
                if not isinstance(cur, dict) or k not in cur: return True
                cur = cur[k]
            return False
        def maybe(i, *tails):       # 書いていない必須・部品を unknown に挙げた所は「あるかもしれない」
            return False
        has_asked = unk_sets or any(s.get("scenes", {}).get("response", {}).get("clock") == "asked_seats" or maybe(i, "scenes", "scenes/response", "scenes/response/clock") for i, s in enumerate(sets))
        has_tenpai = unk_sets or any("tenpai_declaration" in s.get("scenes", {}) or maybe(i, "scenes", "scenes/tenpai_declaration") for i, s in enumerate(sets))
        if "response" in exp and not has_asked: errs.append("/timing/expiry/response: 応答を席ごとに測る組（clock: asked_seats）が無い")
        if "declaration" in exp and not has_tenpai: errs.append("/timing/expiry/declaration: 聴牌の宣言を測る組（scenes.tenpai_declaration）が無い")
        pd = clocks.get("pause_on_declaration")
        if isinstance(pd, dict) and pd.get("call") not in (None, "none") and not any_call and not any_kan and not nuki_on: errs.append("/timing/clocks/pause_on_declaration/call: 鳴きもカンも抜きも無いルールで書いてはならない")
        own_kan = any(k in flow.get("kan_kinds", ["ankan", "kakan"]) for k in ("ankan", "kakan")) or nuki_on
        prev = clocks.get("turn_start") == "previous_discard"
        if isinstance(pd, dict) and pd.get("call") not in (None, "none") and "turn_start" in clocks and not (prev or own_kan): errs.append("/timing/clocks/pause_on_declaration/call: 発声の時に進んでいる手番の時計が無い（手番の起点が上家の打牌でなく、暗槓・加槓・抜きも無い）時は none（応答の時計は、発声で止まる）")
        for i, st_ in enumerate(sets):
            sc = st_.get("scenes", {})
            if sc.get("after_kan", {}).get("restart_free") is True and not any_kan and not nuki_on: errs.append(f"/timing/clocks/sets/{i}/scenes/after_kan: カンも抜きも無いルールで restart_free は false")
            if "tenpai_declaration" in sc and flow.get("tenpai_declaration", "auto") != "choice": errs.append(f"/timing/clocks/sets/{i}/scenes/tenpai_declaration: 聴牌を自分で宣言しないルール（flow.tenpai_declaration が auto）で書いてはならない")
    # unknown
    for p in sorted(unknown): _unknown_check(p, n, rs, errs)          # 並べてから確かめる（エラーの文の順が、毎回同じになる）
    # マナー（id に入らない。罰はここに書かない）
    if "manners" in rs:
        mn = rs["manners"]
        if not isinstance(mn, dict) or not mn or any(k not in ("items", "text") for k in mn): errs.append("/manners: items・text の入れ物（1 つ以上）")
        else:
            if "text" in mn:
                t = mn["text"]
                if not isinstance(t, list) or not t or any(not isinstance(x, dict) or set(x) != {"lang", "text"} or not all(isinstance(y, str) and y for y in x.values())
                                                           or not re.fullmatch(r"[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*", x["lang"]) for x in t):
                    errs.append("/manners/text: {lang, text} の並び（1 つ以上。lang は BCP 47）")
            if "items" in mn:
                it = mn["items"]
                if not isinstance(it, list) or not it or any(not isinstance(x, str) or x not in MANNER_ITEMS for x in it) or len(set(it)) != len(it):
                    errs.append("/manners/items: 所作の名前（語彙にあるもの）の、重複の無い並び（1 つ以上）")
    if "meta" in rs:
        meta = rs["meta"]; idre = r"sha256:[0-9a-f]{64}"
        if not isinstance(meta, dict) or not meta or any(k not in ("source", "note", "spec", "supersedes", "converted_from") for k in meta): errs.append("/meta: source・note・spec・supersedes・converted_from の入れ物（空は書いてはならない）")
        else:
            if "note" in meta and (not isinstance(meta["note"], str) or meta["note"] == ""): errs.append("/meta/note: 空でない文字列")
            so = meta.get("source")
            if "source" in meta and not ((isinstance(so, str) and so != "") or (isinstance(so, list) and so and all(isinstance(x, str) and x != "" for x in so))): errs.append("/meta/source: 文字列か、文字列の並び（1 つ以上）")
            sp = meta.get("spec")
            if "spec" in meta and (not isinstance(sp, dict) or not sp or any(k not in ("written", "requires") for k in sp) or any(not isinstance(x, str) or not re.fullmatch(r"2\.[0-9]+", x) for x in sp.values())): errs.append("/meta/spec: {written, requires}（値は 2.x の形の文字列）")
            if "converted_from" in meta and not (isinstance(meta["converted_from"], str) and re.fullmatch(idre, meta["converted_from"])): errs.append("/meta/converted_from: id の形の文字列")
            su = meta.get("supersedes")
            if "supersedes" in meta and (not isinstance(su, list) or not su or any(not isinstance(x, str) or not re.fullmatch(idre, x) for x in su) or sorted(set(su)) != su): errs.append("/meta/supersedes: id の、昇順で重複の無い並び（1 つ以上）")
    i = sha256_id(n)
    if check_id and rs.get("id") != i: errs.append(f"/id: 中身と合わない（計算した id は {i}）")
    if errs: raise Bad("; ".join(errs))
    return n, i, warns


# ---------------------------------------------------------------- §6 1.x → 2.0 の変換
UNK_MOVE = {"game_rules.flow.riichi.furiten_riichi": "/game_rules/furiten/riichi", "game_rules.penalties": "/game_rules/penalties/results/chombo",
            "game_rules.penalties.chombo": "/game_rules/penalties/results/chombo", "end.time_limit_sec": None,
            "game_rules.penalties.false_call": None, "game_rules.penalties.noten_riichi": None,
            "settlement.unit.name": None, "settlement.payout.unit.name": None}


def _convert(old):
    """1.x の正しいファイル → 2.0（機械変換。意味は 1.x の仕様書のとおり）。変換できないものは Bad。"""
    full = R.normalize(old)
    rs = copy.deepcopy(old); rs["version"] = "2"; rs.pop("id", None)
    gr = rs.setdefault("game_rules", {}); en = rs.setdefault("end", {}); se = rs.setdefault("settlement", {})
    # 同じ値の 2 通りの書き方を、決まった 1 つにそろえる（意味は変えない）
    rc = full["game_rules"]["flow"]["renchan"]
    bb = ((gr.get("flow") or {}).get("renchan") or {}).get("by_bakaze")
    if isinstance(bb, dict):
        outer = dict({k: v for k, v in rc.items() if isinstance(v, bool)}, dealer_noten=False)
        nb = {w: {k: v for k, v in d.items() if outer.get(k) is not v} for w, d in bb.items()}
        gr["flow"]["renchan"]["by_bakaze"] = {w: d for w, d in nb.items() if d}
    ov = (gr.get("yaku") or {}).get("overrides")
    if isinstance(ov, dict):
        base = full["game_rules"]["yaku"]["base"]; no = {}
        for k, v in ov.items():
            if isinstance(v, dict):
                v = {a: b for a, b in v.items() if b is not None}
                if "closed" in v and v.get("closed") == v.get("open"): v = v["closed"]
            if v == "yakuman:1": v = "yakuman"
            if v == {}: v = False
            if not _han_same(k, v, base): no[k] = v
        gr["yaku"]["overrides"] = no
    # 効かない値・書かないのと同じ値を落とす（意味は変えない）
    G = full["game_rules"]; sc = gr.get("scoring") if isinstance(gr.get("scoring"), dict) else {}
    dv = (gr.get("dora") or {}).get("values") if isinstance(gr.get("dora"), dict) else None
    if isinstance(dv, dict):
        for k in [k for k in dv if G["dora"].get(k) is False]: del dv[k]
    if G["scoring"]["fu"]["enabled"] is False and isinstance(sc.get("fu"), dict): sc["fu"] = {"enabled": False}
    if G["scoring"]["shibari"]["from_honba"] is None: sc.pop("shibari", None)
    if old.get("players") != 3: sc.pop("tsumo_loss", None)
    fl0 = gr.get("flow") if isinstance(gr.get("flow"), dict) else {}
    if G["flow"]["max_kans"] == 0 or not G["flow"]["kan_kinds"]:
        if "flow" in gr: fl0["kan_kinds"] = []; fl0.pop("max_kans", None)
        else: gr["flow"] = {"kan_kinds": []}
    if isinstance(gr.get("marks"), dict): gr["marks"] = {k: v for k, v in gr["marks"].items() if not (isinstance(v, dict) and v.get("effects") == ["none"])}
    for c in se.get("chips", []) if isinstance(se.get("chips"), list) else []:
        if isinstance(c, dict) and isinstance(c.get("kan_kind"), list) and (not c["kan_kind"] or len(set(c["kan_kind"])) == len(VOC["kan_kinds"])): del c["kan_kind"]
    um = se.get("uma")
    if isinstance(um, dict) and is_int(um.get("threshold")):
        if um["threshold"] == full["settlement"]["return_points"]: del um["threshold"]
        elif um["threshold"] == full["settlement"]["start_points"]: um["threshold"] = "start"
    ext_map = {}
    if isinstance(se.get("external_points"), list) and all(isinstance(e, dict) and isinstance(e.get("system"), str) for e in se["external_points"]):
        order = sorted(range(len(se["external_points"])), key=lambda i: se["external_points"][i]["system"])
        ext_map = {str(o): str(n) for n, o in enumerate(order)}
        se["external_points"] = [se["external_points"][i] for i in order]
    fr = (gr.get("flow") or {}).get("riichi") or {}
    if "furiten_riichi" in fr:
        if fr.pop("furiten_riichi") is False: gr.setdefault("furiten", {})["riichi"] = "forbidden"
    p = full["game_rules"]["penalties"]; gr.pop("penalties", None)
    ch = p["chombo"]; k, V = ch["kind"], ch["value"]
    for u in old.get("unknown", []):
        if u.startswith("game_rules.penalties.chombo."): raise Bad(f"変換できない：unknown {u}（チョンボの定義の中）")
    if V < 1: raise Bad("変換できない：チョンボの value が 0")
    if ch["replay"] and ch["honba_increase"]: raise Bad("変換できない：replay と honba_increase が両方 true")
    if k == "points":
        if V % 4: raise Bad("変換できない：points のチョンボの value が 4 で割り切れない")
        pay = {"kind": "points", "dealer_offender": {"to_each": V // 2}, "non_dealer_offender": {"to_dealer": V // 2, "to_non_dealer": V // 4}}
    else: pay = {"kind": k, "value": V}
    d = {"pay": pay, "replay": ch["replay"], "honba_increase": ch["honba_increase"]}
    ch_unknown = []
    CHP = "/game_rules/penalties/results/chombo"
    if ch["replay"]: d.update({"dealer_on_own": "stays", "dealer_on_other": "stays", "riichi_sticks": "returned"})
    else: ch_unknown = [f"/game_rules/penalties/results/chombo/standard/{x}" for x in ("dealer_on_own", "dealer_on_other", "riichi_sticks")]   # 1.x は決めていない
    pen = {"results": {"chombo": {"standard": d}}, "acts": {}}
    fc = p["false_call"]
    if fc["kind"] == "kyotaku" and not fc.get("value"): raise Bad("変換できない：false_call の供託の value が無い")
    fres = {"agari_houki": {"kind": "agari_houki", "scope": "this_hand"}, "chombo": {"kind": "chombo", "name": "standard"},
            "kyotaku": {"kind": "kyotaku", "value": fc.get("value")}}[fc["kind"]]
    Fl = full["game_rules"]["flow"]
    has_calls = bool(Fl["chi"] or Fl["pon"] or Fl["kan_kinds"]) and not (Fl["max_kans"] == 0 and not Fl["chi"] and not Fl["pon"])
    if has_calls: pen["acts"]["empty_call"] = {"declared": [{"results": [fres]}]}
    elif fc["kind"] == "chombo": fc = dict(fc, kind="agari_houki")      # 鳴きの無いルールでは、空鳴きの罰は起こりえない（行を書かない）
    nr = {"chombo": {"kind": "chombo", "name": "standard", "enforce": "at_exhaustive_draw"},
          "agari_houki": {"kind": "agari_houki", "scope": "this_hand"}}[p["noten_riichi"]]
    pen["acts"]["noten_riichi"] = {"found": [{"results": [nr]}]}
    if fc["kind"] != "chombo" and p["noten_riichi"] != "chombo":
        if d != CHOMBO_STD: raise Bad("変換できない：チョンボの定義が既定と違うのに、どの罰からも使われていない（2.0 では使わない定義を書けない）")
        del pen["results"]
    if old.get("length") == "endless" and "end.time_limit_sec" in old.get("unknown", []) and not ((full["end"]["tobi"] or {}).get("enabled") or full["end"]["cold_points"] is not None):
        raise Bad("変換できない：区切りなし（endless）で、終わり方が時間だけなのに、その時間が unknown")
    gr["penalties"] = pen
    tl = full["end"]["time_limit_sec"]; en.pop("time_limit_sec", None)
    unk = []
    for a_ in old.get("unknown", []) or []:
        for b_ in old.get("unknown", []):
            if isinstance(a_, str) and isinstance(b_, str) and b_.startswith(a_ + "."): raise Bad(f"変換できない：unknown に、ある道筋 {a_} とその配下 {b_} が両方ある")
    whole = any(u in ("game_rules.penalties", "game_rules.penalties.chombo") for u in old.get("unknown", []))
    if "results" in pen and d == CHOMBO_STD:
        if whole: unk.append(CHP)                       # 既定と同じ定義は正規形に残らないので、定義の表そのものに印を付ける
    elif "results" in pen:
        unk += [f"{CHP}/standard/{k}" for k in ("pay", "replay", "honba_increase", "dealer_on_own", "dealer_on_other", "riichi_sticks")] if whole else ch_unknown
    elif whole: unk.append(CHP)                         # 定義を書かない（既定のまま）時は、定義の表そのものに印を付ける
    for u in old.get("unknown", []):
        m_ = re.fullmatch(r"settlement\.external_points\.(\d+)(\..*)?", u)
        if m_ and m_.group(1) in ext_map: u = f"settlement.external_points.{ext_map[m_.group(1)]}{m_.group(2) or ''}"
        if u in UNK_MOVE:
            if u == "game_rules.flow.riichi.furiten_riichi": unk.append(UNK_MOVE[u])
        elif u == "tileset" or (u.split(".")[0] in ("game_rules", "end", "settlement") and "." in u): unk.append("/" + u.replace("~", "~0").replace("/", "~1").replace(".", "/"))
        else: raise Bad(f"変換できない：unknown {u}（2.0 では指せない）")
    ou = old.get("unknown", [])
    if "game_rules.flow.max_kans" in ou and G["flow"]["max_kans"] == 0 and gr.get("flow", {}).get("kan_kinds") == [] and "game_rules.flow" not in ou: unk.append("/game_rules/flow/kan_kinds")
    if any(x in ou for x in ("game_rules.flow.riichi", "game_rules.flow")): unk.append("/game_rules/furiten/riichi")
    if "settlement.payout" in ou: unk.append("/settlement/fees")
    if "end.time_limit_sec" not in old.get("unknown", []):
        rs["timing"] = {"game": "none" if tl is None else {"limit_ms": tl * 1000, "then": {"during_hand": 0, "between_hands": 0}}}
    po = se.get("payout")
    if isinstance(po, dict) and "fees" in po:
        f = po.pop("fees")
        if f:
            if "unit" in f: raise Bad("変換できない：payout.fees.unit（別の単位の参加費）")
            br = list(f["by_rank"])
            if any(not is_int(x) for x in br): raise Bad("変換できない：payout.fees.by_rank が整数でない")
            if f.get("collect") == "top_pays_all": br = [sum(br)] + [0] * (len(br) - 1)
            if len(set(br)) == 1:
                if br[0]: se["fees"] = [{"when": "game", "who": "all", "unit": "reward", "value": br[0], "to": "venue"}]
            else: se["fees"] = [{"when": "game", "who": "by_rank", "unit": "reward", "by_rank": br, "to": "venue"}]
    rs.pop("unknown", None)
    if unk: rs["unknown"] = sorted(set(unk))
    for k in ("end", "settlement", "game_rules"):
        if not rs[k]: del rs[k]
    meta = rs.get("meta") if isinstance(rs.get("meta"), dict) else {}
    if not isinstance(rs.get("meta", {}), dict) or any(k not in ("source", "note") for k in meta): raise Bad("変換できない：meta に source・note 以外がある")
    rs["meta"] = dict(meta, converted_from=old.get("id"))
    for un_ in ((rs.get("settlement") or {}).get("unit"), ((rs.get("settlement") or {}).get("payout") or {}).get("unit") if isinstance((rs.get("settlement") or {}).get("payout"), dict) else None):
        if isinstance(un_, dict) and un_.get("name") == "": del un_["name"]      # 空の表示名は落とす（id に入らない）
    if isinstance(rs.get("meta"), dict) and rs["meta"].get("note") == "": del rs["meta"]["note"]
    if rs.get("meta") == {}: del rs["meta"]
    rs["id"] = compute_id(rs)
    validate(rs)
    return rs


def convert(old):
    """1.x の正しいファイル → 2.0。変換できないものは必ず Bad（理由つき）。変換した結果は、必ず 2.0 の検査を通る。"""
    try:
        R.validate(old)
    except R.ValidationError as e: raise Bad(f"変換できない：1.x として正しくない（{e}）")
    except Exception as e: raise Bad(f"変換できない：1.x として正しくない（{type(e).__name__}）")
    try: return _convert(old)
    except Bad as e: raise Bad(str(e) if str(e).startswith("変換できない") else f"変換できない：{e}")
    except Exception as e: raise Bad(f"変換できない：{type(e).__name__}: {e}")


def bundled():
    """同梱の 1.x のルール（名前 → ファイル）。"""
    return {rs["name"]: rs for rs in R.bundled()}


_RS2_DIR = os.path.join(os.path.dirname(__file__), "data", "rulesets-2.0")


def bundled2():
    """同梱の 2.0 のルール（1.x の同梱を変換したものと、後継のルール）。"""
    out = []
    if os.path.isdir(_RS2_DIR):
        for fn in sorted(os.listdir(_RS2_DIR)):
            if fn.endswith(".ruleset.json"):
                with open(os.path.join(_RS2_DIR, fn), encoding="utf-8") as f:
                    out.append(json.load(f))
    return out


def is_v2(rs):
    return isinstance(rs, dict) and isinstance(rs.get("version"), str) and (rs["version"] == "2" or rs["version"].startswith("2."))


V2_SECTIONS = ("furiten", "claims", "penalties")


def engine_form(rs):
    """対局を動かす部分に渡す形：1.x の正規形（既定値を埋めたもの）に、2.0 で足した項目を重ねる。
    version はファイルのまま（"2"）、id は 2.0 の決まりで計算した id。2.0 だけにある節（フリテン・重なり・罰・時間・マナー・参加費）は、
    正規形のまま "v2" に入れる（審判の仕組みが読む。進行役は読まない）。"""
    if rs.get("version") != "2": raise Bad("/version: \"2\" でなければならない")
    rs = _intify(rs)                                # 整数値の小数（3.0）は、どの項目でも整数と同じに読む
    n = normal_form(rs)
    L = R.normalize(to_legacy(rs))
    L["version"] = rs["version"]; L["id"] = sha256_id(n)
    if "name" in rs: L["name"] = rs["name"]
    if "meta" in rs: L["meta"] = copy.deepcopy(rs["meta"])
    L.pop("unknown", None)
    if "unknown" in n: L["unknown"] = list(n["unknown"])
    x = n.get("game_rules", {}); g = L["game_rules"]
    sc = x.get("scoring", {}); g["scoring"]["fixed_fu"] = sc.get("fixed_fu", 20)
    if "honba" in sc: g["scoring"]["honba"] = dict(sc["honba"]); g["scoring"].pop("honba_points", None)      # 内訳のあるルールは、honba_points を出さない（使われない数字を並べない）
    nk = x.get("nuki", {})
    if g["nuki"].get("enabled"):
        g["nuki"].update({"on_last_draw": nk.get("on_last_draw", False), "breaks_first_turn": nk.get("breaks_first_turn", True), "rinshan_yaku": nk.get("rinshan_yaku", True), "dora_in_hand": nk.get("dora_in_hand", "none")})
    g["yaku"]["common_winds"] = list(x.get("yaku", {}).get("common_winds", []))
    dr = x.get("dora", {})
    g["dora"]["no_next"] = dr.get("no_next", "none")
    for k in ("rule", "cycle", "spread"):
        if k in dr: g["dora"][k] = copy.deepcopy(dr[k])
    if "dealer_pass" in x.get("flow", {}): g["flow"]["dealer_pass"] = dict(x["flow"]["dealer_pass"])
    fur = x.get("furiten", {})
    g["flow"]["riichi"]["furiten_riichi"] = fur.get("riichi", "allowed") != "forbidden"
    if "kan_shrink" in n.get("wall_rules", {}): L["wall_rules"]["kan_shrink"] = n["wall_rules"]["kan_shrink"]
    v2 = {k: copy.deepcopy(x[k]) for k in V2_SECTIONS if k in x}
    if "timing" in n: v2["timing"] = copy.deepcopy(n["timing"])
    if "manners" in rs: v2["manners"] = copy.deepcopy(rs["manners"])       # マナーは id に入らない（正規形に無い）ので、ファイルから取る
    for k in ("fees", "chips_cap"):
        if k in n.get("settlement", {}): v2[k] = copy.deepcopy(n["settlement"][k])
    vm = {m: copy.deepcopy(v) for m, v in (x.get("marks") or {}).items() if isinstance(v, dict) and "visible" in (v.get("effects") or [])}
    if vm: v2["marks"] = vm                          # 見える牌の印（visible）：1.x の形には入らないので、正規形のまま v2.marks に残す
    if isinstance(rs.get("extensions"), dict) and rs["extensions"]: v2["extensions"] = copy.deepcopy(rs["extensions"])
    L["v2"] = v2
    return L


def engine_validate(rs, ts=None, search_dirs=()):
    """ruleset.validate と同じ戻り値（対局を動かす形, 警告の列）。エラーは ValidationError。"""
    try:
        rs = _intify(rs)
        _, _, warns = validate(rs)
        if ts is not None or search_dirs:
            _, w1 = R.validate(to_legacy(rs), ts, search_dirs, _v2_legacy=True); warns = list(warns) + [w for w in w1 if w not in warns]
        return engine_form(rs), list(warns)
    except Bad as e:
        raise R.ValidationError(str(e))


def unsupported(rs):
    """2.0 の設定のうち、進行役（dealer）が従わないもの。罰・時間・マナーは審判の仕組みの側で、ここには挙げない。"""
    out = []
    if isinstance(rs, dict) and isinstance(rs.get("v2"), dict):       # 対局を動かす形（normalize の結果）でも、ファイルを渡した時と同じ答えを返す
        v2, g = rs["v2"], rs.get("game_rules", {})
        x = {"dora": {k: v for k, v in g.get("dora", {}).items() if k in ("rule", "cycle", "spread")}, "furiten": v2.get("furiten", {}), "marks": v2.get("marks", {}),
             "flow": {k: v for k, v in g.get("flow", {}).items() if k == "dealer_pass"}, "scoring": {k: v for k, v in g.get("scoring", {}).items() if k == "honba"}}
        if "claims" in v2: x["claims"] = v2["claims"]
        n = {"timing": v2.get("timing", {})}; rs = {"extensions": v2.get("extensions", {})}
    else:
        n = normal_form(rs); x = n.get("game_rules", {})
    for k in ("rule", "cycle", "spread"):
        if k in x.get("dora", {}): out.append(f"dora.{k}：ドラの決め方の変種は、進行役がまだ数えない（既定の決め方で進める）")
    if x.get("furiten", {}).get("riichi") == "open_only": out.append("furiten.riichi：open_only（オープン立直だけフリテン可）は、進行役がまだ従わない（ふつうの立直もフリテンで打てる）")
    gm_ = n.get("timing", {}).get("game")
    if isinstance(gm_, dict) and gm_.get("then", {"during_hand": 0, "between_hands": 0}) != {"during_hand": 0, "between_hands": 0}: out.append("timing.game.then：時間が来た後の局数の決め方は、進行役がまだ従わない（その局で終わる）")
    for k, v in (rs.get("extensions") or {}).items():
        if isinstance(v, dict) and v.get("required") is True: out.append(f"extensions.{k}：必須の拡張を、進行役は知らない")
    fur = {k: v for k, v in x.get("furiten", {}).items() if k != "riichi"}
    if fur: out.append("furiten（riichi 以外）：フリテンの範囲の変種は、進行役がまだ従わない（1.1.1 の決め方で進める）：" + "・".join(sorted(fur)))
    if "claims" in x: out.append("claims：重なった時の決め方の変種は、進行役がまだ従わない（ロン＞ポン・カン＞チーで進める）")
    for m, v in (x.get("marks") or {}).items():
        if isinstance(v, dict) and "visible" in (v.get("effects") or []): out.append(f"marks.{m}：見える牌（visible）は、進行役がまだ従わない")
    if "dealer_pass" in x.get("flow", {}): out.append("flow.dealer_pass：親流しは、進行役がまだ従わない（連荘のまま進める）")
    hb = x.get("scoring", {}).get("honba")
    if isinstance(hb, dict) and not ("ron" in hb and "tsumo_each" in hb): out.append("scoring.honba：1 本場の内訳の片方が書かれていない（不明）。進行役は進められない")
    return out


def merge(base, patch):
    """書き出し集の「足す分」を重ねる（入れ物は項目ごと、他は置き換え。null は項目を消す）。"""
    out = copy.deepcopy(base)
    for k, v in patch.items():
        if v is None: out.pop(k, None)
        elif isinstance(v, dict) and isinstance(out.get(k), dict) and k not in ("marks", "pay"): out[k] = merge(out[k], v)
        else: out[k] = copy.deepcopy(v)
    return out
