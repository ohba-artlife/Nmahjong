"""js/src/rs2_*.js をつないで js/nmahjong-ruleset2.js を作る（ruleset 2.0 の検査・正規形・id の JS 版）。直すのは src のほう。"""
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
parts = sorted(glob.glob(os.path.join(ROOT, "js", "src", "rs2_*.js")))
out = os.path.join(ROOT, "js", "nmahjong-ruleset2.js")
with open(out, "w", encoding="utf-8") as f:
    for p in parts:
        with open(p, encoding="utf-8") as src:
            f.write(src.read())
print(f"js/nmahjong-ruleset2.js（{len(parts)} 個の部品、{os.path.getsize(out)} バイト）")

# 同梱の 2.0 のルールを、ブラウザの画面（tools/rulegen2.html）が読める形で書き出す：js/bundled2.js
import json
import sys
sys.path.insert(0, ROOT)
from nmahjong import ruleset2 as R2          # noqa: E402
rules = sorted(R2.bundled2(), key=lambda r: r["name"])
out2 = os.path.join(ROOT, "js", "bundled2.js")
with open(out2, "w", encoding="utf-8") as f:
    f.write("/* 同梱の ruleset 2.0 のルール（nmahjong/data/rulesets-2.0/）。生成物：tools/gen_js_ruleset2.py。 */\n")
    f.write("(function (root, factory) {\n  if (typeof module !== \"undefined\" && module.exports) module.exports = factory();\n  else root.NMAHJONG_BUNDLE2 = factory();\n})(typeof globalThis !== \"undefined\" ? globalThis : this, function () {\n  return { rulesets: ")
    f.write(json.dumps(rules, ensure_ascii=False, separators=(",", ":")))
    f.write(" };\n});\n")
print(f"js/bundled2.js（ルール {len(rules)} 本、{os.path.getsize(out2)} バイト）")
