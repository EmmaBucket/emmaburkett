"""Makes the gorilla player's files: small pictures from two clips, the boxes and the body poses drawn on them.

usage: python build_gorillas.py <clips folder> <boxes folder> <pose files, without .csv/.npz> <site folder>
  clips folder   <clip>/img1/000001.jpg ... from Gorilla-SPAC-MoT
  boxes folder   boxBall.csv and boxCall.csv, columns panel,f,x,y,w,h,label; panel is owl, before, after or truth (hand-drawn)
  pose files     one row per gorilla (clip,f), with 17 joints (k) and the model's own scores (s)
Writes assets/gorillas/00.webp ..., assets/gorillas/m00.webp ... and assets/gorilla-boxes.js
"""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
from PIL import Image

SRC, BOXES, POSE, SITE = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4])
W, H = 820, 273
MODELS = ["owl", "before", "after"]
P, Z = pd.read_csv(POSE + ".csv"), np.load(POSE + ".npz")
JOINTS = [0, 1, 2] + list(range(5, 17))     # nose, eyes, shoulders, elbows, wrists, hips, knees, ankles
# crop = the part of the picture shown (x, y, width, height); leaves out the camera's printed strip
CLIPS = [
    dict(folder=sys.argv[5] if len(sys.argv) > 5 else "clip1", boxes="boxBall.csv", pose="B", crop=(0, 440, 1590, 530), first=1, last=991, step=30, name="", bright=.8),
    dict(folder=sys.argv[6] if len(sys.argv) > 6 else "clip2", boxes="boxCall.csv", pose="C", crop=(0, 285, 1920, 640), first=61, last=261, step=10, name="m", bright=.85),
]
# a gorilla lying behind the big male, checked by eye in every one of these pictures: no hand-drawn box, found by all three models
MISSED = {"C": (range(121, 162, 10), (297, 689, 147, 62))}

def overlap(a, b):
    w = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]); h = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    return 0 if w <= 0 or h <= 0 else w * h / (a[2] * a[3] + b[2] * b[3] - w * h)
def match(truth, found):                    # best pairs first, each box used once, at least half overlapping
    I, J, V = set(), set(), []
    for v, i, j in sorted(((overlap(t, q), i, j) for i, t in enumerate(truth) for j, q in enumerate(found)), reverse=True):
        if v >= .5 and i not in I and j not in J: I.add(i); J.add(j); V.append(v)
    return V

out = SITE / "assets/gorillas"; out.mkdir(exist_ok=True); result = []
for c in CLIPS:
    X0, Y0, CW, CH = c["crop"]; box = pd.read_csv(BOXES / c["boxes"]); data = []; total = {m: [0, 0, []] for m in MODELS}
    def shown(r):                           # share of the picture, cut at its edges; None when outside it
        a, t, b, u = (r.x - X0) / CW, (r.y - Y0) / CH, (r.x + r.w - X0) / CW, (r.y + r.h - Y0) / CH
        a, t, b, u = max(.002, a), max(.004, t), min(.998, b), min(.996, u)
        return [round(v, 4) for v in (a, t, b, u)] if b - a > .008 and u - t > .02 else None
    raw = lambda r: (r.x, r.y, r.w, r.h)
    for f in sorted(box.f.unique()):
        q = box[box.f == f]; truth = [r for r in q[q.panel == "truth"].itertuples() if shown(r)]; row = dict(truth=[shown(r) for r in truth])
        for m in MODELS:
            found = [r for r in q[q.panel == m].itertuples() if shown(r)]; V = match([raw(r) for r in truth], [raw(r) for r in found])
            total[m][0] += len(V); total[m][1] += len(truth); total[m][2] += V
            miss = lambda r: c["pose"] in MISSED and f in MISSED[c["pose"]][0] and overlap(raw(r), MISSED[c["pose"]][1]) > .5
            row[m] = dict(boxes=[shown(r) + [r.label, int(miss(r))] for r in found], hit=len(V), same=round(float(np.mean(V)) * 100) if V else 0)
        if not (c["first"] <= f <= c["last"] and (f - c["first"]) % c["step"] == 0): continue
        row["pose"] = []
        for i in P.index[(P["clip"] == c["pose"]) & (P.f == f)]:
            k, s = Z["k"][i][JOINTS], Z["s"][i][JOINTS]
            if (s >= .6).sum() < 3: continue        # too unsure: show the box only
            row["pose"].append([[round(float((x - X0) / CW), 4), round(float((y - Y0) / CH), 4), 2 if v >= .6 else 1 if v >= .3 else 0] for (x, y), v in zip(k, s)])
        cut = Image.open(SRC / c["folder"] / "img1" / f"{f:06d}.jpg").convert("RGB").crop((X0, Y0, X0 + CW, Y0 + CH))
        for size, end, q in (((W, H), "", 50), ((600, 200), "-small", 35)):        # the second is for phones
            im = Image.fromarray(((np.asarray(cut.resize(size, Image.LANCZOS)) / 255) ** c["bright"] * 255).astype("uint8"))
            im.save(out / f"{c['name']}{len(data):02d}{end}.webp", quality=q, method=6)
        data.append(row)
    done = {m: dict(found=a, of=b, same=round(float(np.mean(v)) * 100)) for m, (a, b, v) in total.items()}
    result.append(dict(name=c["name"], frames=data, clip=done)); print(c["pose"], len(data), "pictures", done, "| poses", sum(len(r["pose"]) for r in data), "| pictures with the missed gorilla", [sum(any(b[5] for b in r[m]["boxes"]) for r in data) for m in MODELS])
(SITE / "assets/gorilla-boxes.js").write_text("window.GORILLAS=" + json.dumps(result, separators=(",", ":")) + ";\n")
print(sum(p.stat().st_size for p in out.glob("*.webp")) // 1000, "KB of pictures,", (SITE / "assets/gorilla-boxes.js").stat().st_size // 1000, "KB of boxes")
