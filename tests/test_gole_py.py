"""Checks python/gole.py against outputs written by the official gole-core package."""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
import gole

data = json.load(open(os.path.join(os.path.dirname(__file__), "data", "expected_from_gole_core.json")))
fails = []
for c in data["cases"]:
    v = c["input"]
    if gole.toGole(v) != c["toGole"]: fails.append(("toGole", v, gole.toGole(v), c["toGole"]))
    if gole.golePairs(v) != c["golePairs"]: fails.append(("golePairs", v))
    if gole.goleCount(v) != c["goleCount"]: fails.append(("goleCount", v))
n_from = 0
for c in data["fromGoleCases"]:
    got = gole.fromGole(c["input"])
    exp = c["fromGole"]
    if exp is None:  # gole-core returns NaN, which JSON stores as null
        ok = isinstance(got, float) and got != got
    else:
        ok = got == got and float(got) == float(exp)
    n_from += 1
    if not ok: fails.append(("fromGole", c["input"], got, exp))
print("python adapter: %d conversion cases, %d fromGole cases, %d failures" % (len(data["cases"]), n_from, len(fails)))
for f in fails[:10]: print("  FAIL", f)
sys.exit(1 if fails else 0)
