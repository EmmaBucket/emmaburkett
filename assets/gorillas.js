"use strict";
// Two gorilla clips: hand-drawn boxes from the dataset, one model's boxes, and the body poses, drawn on top.
{
  const $ = id => document.getElementById(id), pic = $("gorillaPic"), map = $("gorillaMap"), ctx = map.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, COLOR = { owl: "#8fd3ff", before: "#ffbd66", after: "#aee88b" }, MISSED = "#ff8fb1";
  // joints: nose, eyes, shoulders, elbows, wrists, hips, knees, ankles
  const BONES = [[0, 1], [0, 2], [3, 4], [3, 5], [5, 7], [4, 6], [6, 8], [3, 9], [4, 10], [9, 10], [9, 11], [11, 13], [10, 12], [12, 14]];
  let G = window.GORILLAS[0], at = 16, model = "owl", playing = false, seen = false, timer = 0;
  const pics = {}, lite = matchMedia("(max-width:600px)").matches ? "-small" : "";   // phones get smaller pictures
  const load = i => { const k = G.name + String(i).padStart(2, "0"); return pics[k] || (pics[k] = Object.assign(new Image(), { src: `assets/gorillas/${k}${lite}.webp` })); };
  function draw() {
    const w = map.width, h = map.height, u = w / map.clientWidth || 1, F = G.frames[at], small = map.clientWidth < 500, im = load(at);
    if (!im.complete) { im.onload = draw; return; }
    ctx.clearRect(0, 0, w, h); ctx.drawImage(im.naturalWidth ? im : pic, 0, 0, w, h);
    const box = b => [b[0] * w, b[1] * h, (b[2] - b[0]) * w, (b[3] - b[1]) * h];
    if ($("gHand").checked) { ctx.setLineDash([7 * u, 5 * u]); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * u; for (const b of F.truth) ctx.strokeRect(...box(b)); ctx.setLineDash([]); }
    ctx.font = `600 ${(small ? 12 : 15) * u}px "Portfolio Sans",sans-serif`; ctx.textBaseline = "middle";
    const high = (small ? 16 : 21) * u; let missed = false;
    for (const b of F[model].boxes) {
      const [x, y, bw, bh] = box(b), c = b[5] ? MISSED : COLOR[model], label = b[5] ? "missed by hand" : b[4]; missed = missed || !!b[5];
      ctx.lineWidth = (small ? 2 : 3) * u; ctx.strokeStyle = c; ctx.strokeRect(x, y, bw, bh);
      const t = ctx.measureText(label).width + 10 * u, lx = Math.max(0, Math.min(b[5] ? x + bw - t : x, w - t)), ly = y > high ? y - high : y;
      ctx.fillStyle = c; ctx.fillRect(lx, ly, t, high); ctx.fillStyle = "#2a1620"; ctx.fillText(label, lx + 5 * u, ly + high / 2);
    }
    if ($("gPose").checked) for (const J of F.pose) {
      ctx.lineCap = "round";
      for (const [a, b] of BONES) {
        const p = J[a], q = J[b]; if (!p[2] || !q[2]) continue;
        const sure = p[2] + q[2] === 4;
        for (const [color, wide] of [["#2a1620", 5], [sure ? "#fff" : "#d9c3c8", 2.5]]) { ctx.setLineDash(sure ? [] : [4 * u, 5 * u]); ctx.strokeStyle = color; ctx.lineWidth = (small ? .7 : 1) * wide * u; ctx.beginPath(); ctx.moveTo(p[0] * w, p[1] * h); ctx.lineTo(q[0] * w, q[1] * h); ctx.stroke(); }
      }
      ctx.setLineDash([]); ctx.lineCap = "butt";
      for (const p of J) if (p[2]) { ctx.beginPath(); ctx.arc(p[0] * w, p[1] * h, (small ? 2.5 : 4) * u, 0, 7); ctx.fillStyle = p[2] === 2 ? "#fff" : "#d9c3c8"; ctx.fill(); ctx.lineWidth = u; ctx.strokeStyle = "#2a1620"; ctx.stroke(); }
    }
    const n = F.truth.length, m = F[model];
    $("gSays").textContent = missed ? `${n} drawn by hand, ${m.hit} of them found, plus one gorilla nobody boxed.` : n ? `${n} drawn by hand, ${m.hit} of them found. Overlap ${m.same}%.` : "No gorillas drawn in this picture.";
  }
  function step() {
    timer = 0; if (!playing || !seen) return;
    const next = (at + 1) % G.frames.length;
    for (let i = 1; i < 6; i++) load((at + i) % G.frames.length);     // only the next few pictures, so nothing is downloaded that is not watched
    if (load(next).complete) { at = next; draw(); }
    timer = setTimeout(step, at === G.frames.length - 1 ? 1400 : 420);
  }
  const wake = () => { if (!timer) timer = setTimeout(step, 420); };
  const run = on => { playing = on; $("gPlay").textContent = on ? "Pause" : "Play"; if (on) wake(); };
  $("gPlay").onclick = () => run(!playing);
  $("gHand").onchange = $("gPose").onchange = draw;
  document.querySelectorAll("input[name=model]").forEach(r => r.onchange = () => { model = r.value; draw(); });
  // the second clip opens on a picture where the missed gorilla is marked
  document.querySelectorAll("input[name=clip]").forEach(r => r.onchange = () => { G = window.GORILLAS[+r.value]; at = +r.value ? 8 : 16; if (playing) run(true); draw(); });
  new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); map.width = Math.round(map.clientWidth * d); map.height = Math.round(map.clientHeight * d); if (map.width) draw(); }).observe(map);
  let first = true;
  new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; if (seen && first) { first = false; if (!calm) run(true); } if (seen && playing) wake(); }, { threshold: 0.2 }).observe(map);
  $("gorillaTools").hidden = false; load(at).onload = draw; document.fonts.ready.then(draw);
}
