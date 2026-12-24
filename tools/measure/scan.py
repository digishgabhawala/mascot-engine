"""Print colour runs along rows or columns.  scan.py NAME y 100,200 [lo hi]  |  scan.py NAME x 512 [lo hi]"""
import sys
from common import load, labels, show_runs

name, axis, vals = sys.argv[1:4]
lo = int(sys.argv[4]) if len(sys.argv) > 4 else 0
hi = int(sys.argv[5]) if len(sys.argv) > 5 else None
lab = labels(load(name))
if ":" in vals:
    a, b, s = map(int, vals.split(":"))
    vals = range(a, b, s)
else:
    vals = map(int, vals.split(","))
for v in vals:
    print(f"{axis}={v:4d}", show_runs(lab, **{axis: v}, lo=lo, hi=hi))
