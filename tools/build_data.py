"""Turn the raw kelp and sea-temperature downloads into the small file the web page uses.

Usage:  python build_data.py <datasets folder> <work folder> <site folder>

Reads  kelp_landsat.parquet, SST_MUR_*.csv, bathymetrics_ncei.tif
Writes assets/kelp-data.js, assets/land.webp, assets/sea.webp, assets/channel.webp, assets/kelp.gif
"""
import base64, json, sys
from pathlib import Path

import duckdb, numpy as np, rasterio
from matplotlib.colors import LightSource
from PIL import Image, ImageDraw, ImageFont
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from scipy import ndimage

DATA, WORK, SITE = (Path(p) for p in sys.argv[1:4])
OUT = SITE / "assets"
W, E, S, N = -120.52, -118.98, 33.86, 34.51      # map window
SST_STEP, KLAT, KLON = 0.01, 0.004, 0.0048       # grid sizes in degrees
SEASONS = ["Winter", "Spring", "Summer", "Fall"]

db = duckdb.connect()
sst_file = WORK / "sst_month.parquet"
if not sst_file.exists():                        # slow step, about a minute
    db.execute(f"""copy (
      select date_trunc('month', cast("time" as timestamp)) m,
             round(try_cast(latitude as double),2) lat, round(try_cast(longitude as double),2) lon,
             avg(try_cast(analysed_sst as double)) sst, count(*) n
      from read_csv('{DATA}/SST_MUR_*.csv', all_varchar=true, header=true, union_by_name=true)
      where try_cast(latitude as double) is not null and try_cast(mask as int)=1
        and try_cast(analysed_sst as double) is not null and not isnan(try_cast(analysed_sst as double))
      group by all) to '{sst_file}' (format parquet)""")

db.execute(f"""create table kelp as select date_trunc('quarter', date) q, pixel, lat, lon, area_m2
               from '{DATA}/kelp_landsat.parquet' where date >= '2008-01-01'""")
db.execute(f"create table sst as select date_trunc('quarter', m) q, lat, lon, sst from '{sst_file}'")

# --- one row per quarter: canopy area, and water temperature close to the kelp beds
db.execute("create table kc as select distinct round(lat/.02) a, round(lon/.02) b from kelp where area_m2>0")
db.execute("""create table near as select distinct s.a, s.b
  from (select distinct round(lat/.02) a, round(lon/.02) b from sst) s
  join kc on abs(s.a-kc.a)<=1 and abs(s.b-kc.b)<=1""")
rows = db.sql("""
  with t as (select q, avg(sst) c from sst semi join near on round(lat/.02)=near.a and round(lon/.02)=near.b group by q),
       k as (select q, sum(area_m2)/1e4 ha, count(area_m2)/count(*) seen from kelp group by q)
  select k.q, year(k.q), quarter(k.q), ha, seen, c from k join t using(q) order by 1""").fetchall()
quarters = [r[0] for r in rows]
qi = {q: i for i, q in enumerate(quarters)}

# --- temperature field per quarter, gaps under land filled from the nearest water
nx, ny = round((E - W) / SST_STEP), round((N - S) / SST_STEP)
field = np.full((len(rows), ny, nx), np.nan)
for q, y, x, v in db.sql(f"""select q, floor(({N}-lat)/{SST_STEP})::int y, floor((lon-({W}))/{SST_STEP})::int x, avg(sst)
      from sst group by all""").fetchall():
    if q in qi and 0 <= y < ny and 0 <= x < nx:
        field[qi[q], y, x] = v
for f in field:
    idx = ndimage.distance_transform_edt(np.isnan(f), return_distances=False, return_indices=True)
    f[:] = f[tuple(idx)]
sst8 = np.clip(np.round((field - 10) / 0.05), 0, 255).astype(np.uint8)

# --- kelp cells: position is the average position of the kelp pixels inside each cell
db.execute(f"""create table cell as select row_number() over (order by a,b)-1 id, * from (
  select round(lat/{KLAT}) a, round(lon/{KLON}) b, avg(lat) lat, avg(lon) lon from kelp where area_m2>0 group by 1,2)""")
cells = db.sql("select lon, lat from cell order by id").fetchall()
ha = np.zeros((len(rows), len(cells)))
for q, i, v in db.sql(f"""select q, id, sum(area_m2)/1e4 from kelp join cell
      on round(kelp.lat/{KLAT})=a and round(kelp.lon/{KLON})=b where area_m2>0 group by all""").fetchall():
    ha[qi[q], i] = v
kmax = float(ha.max())
kelp8 = np.ceil(np.sqrt(ha / kmax) * 255).astype(np.uint8)
pos = np.array([[(lo - W) / (E - W), (N - la) / (N - S)] for lo, la in cells])
pos16 = np.round(pos * 65535).astype("<u2")

# --- packing: every water value is stored as its step from the squares above and to the left, so most steps are 0 and zip away.
# One printable letter per number, "~" and two letters for a big number, a space and two letters for a run of repeats. Nothing is rounded.
def pack(a, zero=0):
    ch = lambda v: "!" if v == 57 else chr(35 + v)
    out, a, i = [], [int(v) + zero for v in a.ravel()], 0
    while i < len(a):
        v = a[i]; out.append(ch(v) if v < 91 else "~" + ch(v % 91) + ch(v // 91)); n = 1
        while i + n < len(a) and a[i + n] == v and n <= 8000: n += 1
        if n > 4: out.append(" " + ch((n - 1) % 91) + ch((n - 1) // 91)); i += n
        else: i += 1
    return "".join(out)
def steps(a):                                    # along the top and left edges the one neighbor there is stands in for all three
    a = a.astype(int); w, n, c = np.zeros_like(a), np.zeros_like(a), np.zeros_like(a)
    w[:, :, 1:] = a[:, :, :-1]; n[:, 1:] = a[:, :-1]; c[:, 1:, 1:] = a[:, :-1, :-1]
    w[:, 1:, 0] = c[:, 1:, 0] = n[:, 1:, 0]; n[:, 0, 1:] = c[:, 0, 1:] = w[:, 0, 1:]
    return a - np.where(c >= np.maximum(w, n), np.minimum(w, n), np.where(c <= np.minimum(w, n), np.maximum(w, n), w + n - c))
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
out = dict(
    aspect=round((E - W) * np.cos(np.radians((N + S) / 2)) / (N - S), 4),
    nx=nx, ny=ny, cells=len(cells), kmax=round(kmax, 3),
    quarters=[dict(y=r[1], s=r[2] - 1, ha=round(r[3], 1), c=round(r[5], 2), seen=round(r[4], 3)) for r in rows],
    sst=pack(steps(sst8.reshape(len(rows), ny, nx)), 44), kelp=pack(kelp8.reshape(len(rows), -1).T), pos=b64(pos16))
(OUT / "kelp-data.js").write_text("window.KELP=" + json.dumps(out, separators=(",", ":")) + ";\n")

# --- land and sea-floor pictures, both shaded from the same NOAA elevation grid
LW = 1900; LH = round(LW / out["aspect"])
def height(box, size):
    with rasterio.open(DATA / "bathymetrics_ncei.tif") as r:
        return r.read(1, window=from_bounds(box[0], box[2], box[1], box[3], r.transform), out_shape=size, resampling=Resampling.average).astype(float)
def tint(z, stops):
    return np.dstack([np.interp(z, [s[0] for s in stops], [s[1][k] for s in stops]) for k in range(3)])
def relief(z, metres, strength):                 # light from the north-west, from two sizes of slope so that both basins and gullies show
    sun = LightSource(315, 45); flat = np.sin(np.radians(45))
    fine = sun.hillshade(z, vert_exag=strength, dx=metres, dy=metres) - flat
    broad = sun.hillshade(ndimage.gaussian_filter(z, 7), vert_exag=strength * 2, dx=metres, dy=metres) - flat
    return .55 * fine + .6 * broad
def main_sea(z):
    lab, _ = ndimage.label(z <= 0); return lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1)
z = height((W, E, S, N), (LH, LW)); sea = main_sea(z); metres = (E - W) * 92000 / LW

rise = np.clip(relief(np.where(sea, 0, z), metres, 1.0), -.6, .5)[..., None]
ground = tint(z, [(0, (214, 178, 150)), (250, (226, 200, 164)), (700, (236, 222, 182)), (1500, (246, 242, 212))])
ground = np.where(rise > 0, ground + (255 - ground) * rise * .9, ground * (1 + rise * 1.05))
alpha = ndimage.gaussian_filter((~sea).astype(float), .7)
edge = np.clip(ndimage.gaussian_filter(sea.astype(float), 1.6) * 1.6, 0, 1)[..., None]
ground = ground * (1 - .5 * edge) + np.array([92, 58, 62]) * .5 * edge
land = Image.fromarray(np.dstack([ground, alpha * 255]).clip(0, 255).astype(np.uint8), "RGBA")
land.save(OUT / "land.webp", quality=82, method=6)
PHONE = (900, round(900 / out["aspect"])); land.resize(PHONE, Image.LANCZOS).save(OUT / "land-small.webp", quality=74, method=6)

# sea floor: middle grey leaves the temperature colour alone, darker and lighter greys shade it
deep = np.where(sea, z, 0); grey = .5 + relief(deep, metres, 4.0) * .62 + np.interp(deep, [-2000, -600, -100, 0], [-.09, -.06, 0, .05])
smooth = ndimage.gaussian_filter(z, 2.2)
for level, dark in ((-100, .10), (-200, .07), (-400, .07), (-600, .07), (-1000, .08), (-1500, .08)):   # depth contours, in metres
    line = np.abs(smooth - level) / (np.hypot(*np.gradient(smooth)) + .02); grey -= dark * np.clip(1.3 - line, 0, 1) * sea
bed = Image.fromarray((np.clip(grey, .26, .84) * 255).astype(np.uint8)).convert("RGB"); bed.save(OUT / "sea.webp", quality=80, method=6)
bed.resize(PHONE, Image.LANCZOS).save(OUT / "sea-small.webp", quality=70, method=6)

# page banner: the wider channel, in the colours of the elevation map from the kelp project
BW, BH = 2400, 1000; box = (-120.75, -118.45, 33.30, 34.62)
b = height(box, (BH, BW)); wet = main_sea(b); m = (box[1] - box[0]) * 92000 / BW
c = tint(b, [(-2000, (58, 30, 45)), (-1200, (92, 46, 64)), (-600, (142, 78, 92)), (-250, (178, 108, 112)), (-60, (204, 146, 132)), (-1, (218, 170, 148)), (0, (222, 184, 152)), (400, (230, 206, 164)), (1200, (240, 234, 190)), (2200, (250, 248, 224))])
h = np.clip(np.where(wet, relief(np.where(wet, b, 0), m, 3.0), relief(np.where(wet, 0, b), m, 1.0)), -.6, .5)[..., None]
c = np.where(h > 0, c + (np.array([255, 244, 232]) - c) * h * .8, c * (1 + h * .95))
banner = Image.fromarray(c.clip(0, 255).astype(np.uint8)); banner.save(OUT / "channel.webp", quality=78, method=6)
slice_ = lambda w: banner.crop((round(.46 * (BW - w)), 0, round(.46 * (BW - w)) + w, BH))     # .46 matches object-position in style.css
slice_(1600).resize((960, 600), Image.LANCZOS).save(OUT / "channel-small.webp", quality=60, method=6); slice_(800).save(OUT / "channel-side.webp", quality=70, method=6)

# --- animated GIF of the same frames, for the README or a post
STOPS = [(11, (52, 104, 172)), (13.5, (134, 174, 218)), (16, (240, 230, 226)), (18.5, (236, 146, 134)), (21, (188, 44, 76))]
def colour(t):
    xs = [s[0] for s in STOPS]
    return np.dstack([np.interp(t, xs, [s[1][k] for s in STOPS]) for k in range(3)]).astype(np.uint8)
GW, GH = 640, round(640 / out["aspect"]); BAR = 44
def font(size):
    for f in ("/System/Library/Fonts/Helvetica.ttc", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, size)
        except OSError: pass
    return ImageFont.load_default()
small = land.resize((GW, GH), Image.LANCZOS)
floor = np.round(np.asarray(Image.open(OUT / "sea.webp").convert("L").resize((GW, GH), Image.LANCZOS)) / 255 * 12)[..., None] / 12
def lit(c):                                      # the same hard-light mix the web page uses
    c = c / 255; return (np.where(floor < .5, 2 * c * floor, 1 - 2 * (1 - c) * (1 - floor)) * 255).astype(np.uint8)
frames = []
for i, r in enumerate(rows):
    smooth = np.asarray(Image.fromarray(field[i].astype(np.float32)).resize((GW, GH), Image.BICUBIC))
    im = Image.fromarray(lit(colour(np.round(smooth * 2) / 2))).convert("RGBA")  # half-degree bands keep the file small
    dots = Image.new("RGBA", (GW * 2, GH * 2)); d = ImageDraw.Draw(dots)
    for (x, y), v in zip(pos, kelp8[i]):
        if v:
            rad = 1.6 + v / 255 * 7
            d.ellipse([x * GW * 2 - rad, y * GH * 2 - rad, x * GW * 2 + rad, y * GH * 2 + rad], fill=(16, 58, 32, 235))
    im.alpha_composite(small); im.alpha_composite(dots.resize((GW, GH), Image.LANCZOS))
    page = Image.new("RGB", (GW, GH + BAR), "white"); page.paste(im.convert("RGB"), (0, 0))
    d = ImageDraw.Draw(page)
    d.text((14, GH + 12), f"{SEASONS[r[2]-1]} {r[1]}", fill=(18, 38, 28), font=font(20))
    d.text((158, GH + 13), f"{r[5]:.1f} °C / {r[5]*9/5+32:.0f} °F", fill=(18, 38, 28), font=font(18))
    d.text((300, GH + 13), f"Kelp canopy {r[3]:,.0f} ha", fill=(18, 38, 28), font=font(18))
    d.rectangle([486, GH + 16, 486 + 140 * r[3] / 1250, GH + 29], fill=(16, 58, 32))
    frames.append(page)
# one shared palette that is sure to contain every water band and the kelp green
swatch = Image.new("RGB", (GW, (GH + BAR) * 2), (16, 58, 32)); swatch.paste(frames[2], (0, 0))
sd = ImageDraw.Draw(swatch); bands = np.arange(11, 21.5, .5)
for k, t in enumerate(bands):
    sd.rectangle([k * GW / len(bands), GH + BAR, (k + 1) * GW / len(bands), GH + BAR + 240], fill=tuple(int(v) for v in colour(np.array([[t]]))[0, 0]))
palette = swatch.quantize(128, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE)
frames = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
frames[0].save(OUT / "kelp.gif", save_all=True, append_images=frames[1:], duration=420, loop=0, optimize=True)
print("cells", len(cells), "kmax ha", round(kmax, 2), "quarters", len(rows), "aspect", out["aspect"])
