"""Makes the reading demo's data from one of my own webcam reading sessions.

usage: python build_reading.py <copy of reading.db> <geco_word_freq.csv> <site folder>
Takes 26 seconds of session 5, the steadiest stretch of my most accurate recording. Keeps only the text, the time, and where on the page the webcam placed my eyes.
Writes assets/reading-data.js
"""
import csv, json, re, sqlite3, sys
from pathlib import Path
import numpy as np

DB, FREQ, SITE = sys.argv[1], sys.argv[2], Path(sys.argv[3])
SESSION, START, END, STEP = 5, 175.0, 201.0, 0.5      # seconds
FIRST, LAST = 1031, 1161                              # the words of the passage
HEADS = [(1073, 1078)]                                # its heading
SKIP = {"###", "1.7", "---", "##", "2.", "(ISL", "3.1–3.2)"}   # section marks, left out on the site
SHOW = {"**KNN**": "KNN", "$K$": "K", "$K=1$": "K=1", "$K": "K", "n$": "n", "$0.1^{1/10}": "0.1^1/10", r"\approx": "≈", "0.80$": "0.80", "$p$": "p", '"nearest"': "“nearest”", '"the': "“the", 'week."': "week.”", "Don't": "Don’t", "semester's": "semester’s"}

c = sqlite3.connect(f"file:{DB}?mode=ro&immutable=1", uri=True)
W = c.execute("select word_index, word, left, top, right, bottom from words where session_id=? order by word_index", (SESSION,)).fetchall()
S = c.execute("select t_ms/1000.0, gaze_x, gaze_y, scroll_y, word_index from samples where session_id=? and gaze_y is not null order by t_ms", (SESSION,)).fetchall()
fps, error = c.execute("select camera_fps, calib_error from sessions where session_id=?", (SESSION,)).fetchone()
by = {w[0]: w for w in W}

# the browser's toolbar pushes the page down; the tool allowed for it, so its own word matches show by how much
bar = float(np.median([y + s - (by[i][3] + by[i][5]) / 2 for _, _, y, s, i in S if i is not None]))
lines = {}
for w in W: lines.setdefault(round(w[3]), []).append(w)
tops = sorted(lines); mids = np.array([(lines[t][0][3] + lines[t][0][5]) / 2 for t in tops])
mine = [n for n, t in enumerate(tops) if any(FIRST <= w[0] <= LAST for w in lines[t])]

shown, parts, last = {}, [], None
for i in range(FIRST, LAST + 1):
    w = by[i][1]; head = next((n for n, (a, b) in enumerate(HEADS) if a <= i <= b), None)
    if w in SKIP: continue
    kind = ("h", head) if head is not None else ("p", sum(i > b for _, b in HEADS))
    if kind != last: parts.append([kind[0], []]); last = kind
    shown[i] = len(shown); parts[-1][1].append(SHOW.get(w, w))
near = lambda i: shown[min(shown, key=lambda k: abs(k - i))]

# The webcam shows how far down the page I was, not which word: its left-right jumps fit any reading equally well.
# So the height is fitted with a path that only goes forward, and the word is where a reader at that height would be.
raw, used = [], 0
for t in np.arange(START, END, STEP):
    q = [s[2] + s[3] - bar for s in S if t <= s[0] < t + STEP]
    if len(q) < 5: continue
    used += len(q); raw.append((t, float(np.interp(np.median(q), mids, np.arange(len(mids)))) - mine[0]))
blocks = []                                              # the closest path that never goes back (isotonic fit)
for _, y in raw:
    blocks.append([y, 1])
    while len(blocks) > 1 and blocks[-2][0] > blocks[-1][0]:
        (y1, n1), (y2, n2) = blocks[-2], blocks[-1]; blocks[-2:] = [[(y1 * n1 + y2 * n2) / (n1 + n2), n1 + n2]]
fit = np.array([y for y, n in blocks for _ in range(n)])
wide = 3; pad = np.concatenate([np.full(wide, fit[0]), fit, np.full(wide, fit[-1])]); fit = np.array([pad[i:i + 2 * wide + 1].mean() for i in range(len(fit))])
firsts = [min(w[0] for w in lines[tops[n]] if w[0] >= FIRST) for n in mine] + [LAST + 1]
steps = []
for (t, y), f in zip(raw, fit):
    f = min(max(f, -0.5), len(mine) - 0.51); at = float(np.interp(f + 0.5, np.arange(len(firsts)), firsts))
    steps.append([round(t - START, 1), round(f + 1, 1), near(int(at)), round(min(max(y, 0), len(mine) - 1) + 1, 1)])
off = np.abs(np.array([y for _, y in raw]) - fit)
print("webcam points and fitted path differ by", round(float(np.median(off)), 1), "lines in the middle case,", round(float(off.max()), 1), "at most")

count = {r["WORD"]: int(float(r["count"])) for r in csv.DictReader(open(FREQ))}
key = lambda w: re.sub(r"[^a-z]", "", w.lower())
seen = {}
for _, ws in parts:
    for w in ws:
        if key(w) and count.get(key(w)): seen[key(w)] = count[key(w)]
gap = float(np.median(np.diff(mids[mine])))
out = dict(parts=parts, steps=steps, seen=seen, lines=len(mine), blur=round(error / gap, 1), secs=END - START)
(SITE / "assets/reading-data.js").write_text("window.READING=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(shown), "words,", len(steps), "steps,", used, "camera samples at", round(fps), "a second | toolbar", round(bar), "| calibration error", round(error), "px, lines", round(gap), "px apart =", out["blur"], "lines")
print("line and word by step:", [(s[1], s[2]) for s in steps])
