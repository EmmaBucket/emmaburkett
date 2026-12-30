"use strict";
{
  const K = window.KELP, $ = id => document.getElementById(id);
  const SEASONS = ["Winter", "Spring", "Summer", "Fall"], SVG = "http://www.w3.org/2000/svg";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, lite = matchMedia("(max-width:600px)").matches ? "-small" : "";   // phones get smaller pictures
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const pos = new Uint16Array(bytes(K.pos).buffer), cells = K.nx * K.ny, Q = K.quarters;
  function unpack(text, size, zero) {       // the reverse of pack() in tools/build_data.py
    const out = new Int16Array(size); let i = 0, p = 0, was = 0;
    const next = () => { const c = text.charCodeAt(p++); return (c === 33 ? 92 : c) - 35; };
    while (i < size) {
      let v = next();
      if (v === -3) { for (let n = next() + 91 * next(); n > 0; n--) out[i++] = was; continue; }
      if (v === 91) v = next() + 91 * next();
      out[i++] = was = v - zero;
    }
    return out;
  }
  const sst = Uint8Array.from(unpack(K.sst, cells * Q.length, 44)), kelp = new Uint8Array(K.cells * Q.length);
  for (let q = 0, i = 0; q < Q.length; q++) for (let y = 0; y < K.ny; y++) for (let x = 0; x < K.nx; x++, i++) {   // each square is its neighbors plus a small step
    if (!x && !y) continue;
    const w = x ? sst[i - 1] : sst[i - K.nx], n = y ? sst[i - K.nx] : w, c = x && y ? sst[i - K.nx - 1] : x ? w : n;
    sst[i] += c >= Math.max(w, n) ? Math.min(w, n) : c <= Math.min(w, n) ? Math.max(w, n) : w + n - c;
  }
  unpack(K.kelp, kelp.length, 0).forEach((v, i) => { kelp[i % Q.length * K.cells + Math.floor(i / Q.length)] = v; });
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const norm = SEASONS.map((_, s) => ({ c: mean(Q.filter(q => q.s === s).map(q => q.c)), ha: mean(Q.filter(q => q.s === s).map(q => q.ha)) }));
  const name = q => SEASONS[q.s] + " " + q.y, ha = v => Math.round(v).toLocaleString("en-US");
  const degF = c => (c * 9 / 5 + 32).toFixed(1), both = c => `${c.toFixed(1)} °C / ${degF(c)} °F`;

  // water colours: blue below 16 °C, neutral at 16, red above
  const STOPS = [[11, 52, 104, 172], [13.5, 134, 174, 218], [16, 240, 230, 226], [18.5, 236, 146, 134], [21, 188, 44, 76]];
  const LUT = new Uint8Array(256 * 3);
  const mix = t => {
    t = Math.min(21, Math.max(11, t));
    let i = 1; while (t > STOPS[i][0]) i++;
    const a = STOPS[i - 1], b = STOPS[i], f = (t - a[0]) / (b[0] - a[0]);
    return [1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * f));
  };
  for (let i = 0; i < 256; i++) LUT.set(mix(10 + i * 0.05), i * 3);
  const rgb = t => `rgb(${mix(t).join(",")})`;

  // ---- state
  let order = "date", season = "all", list = [], at = 0, playing = false, clock = 0, last = 0, raf = 0, seen = false, first = !calm;
  const water = new Float32Array(cells), plant = new Float32Array(K.cells);

  // ---- map
  const map = $("map"), ctx = map.getContext("2d");
  const small = document.createElement("canvas"); small.width = K.nx; small.height = K.ny;
  const sctx = small.getContext("2d"), img = sctx.createImageData(K.nx, K.ny);
  const land = new Image(); land.onload = () => { shore(); wake(); }; land.src = `assets/land${lite}.webp`;
  const floor = new Image(); floor.onload = wake; floor.src = `assets/sea${lite}.webp`;
  let ashore = null;                        // which grid squares are land, read from the land picture
  function shore() {
    const c = document.createElement("canvas"); c.width = K.nx; c.height = K.ny; const x = c.getContext("2d"); x.drawImage(land, 0, 0, K.nx, K.ny);
    try { const d = x.getImageData(0, 0, K.nx, K.ny).data; ashore = Uint8Array.from({ length: cells }, (_, i) => d[i * 4 + 3] > 127); } catch { ashore = null; }
  }

  function blend(k) {                       // ease what is on screen towards the chosen season
    const f = list[at]; let gap = 0;
    for (let i = 0, o = f * cells; i < cells; i++) { const d = sst[o + i] - water[i]; water[i] += d * k; gap += Math.abs(d); }
    for (let i = 0, o = f * K.cells; i < K.cells; i++) { const d = kelp[o + i] - plant[i]; plant[i] += d * k; gap += Math.abs(d); }
    return gap / (cells + K.cells) > 0.15;
  }
  function paint() {
    const w = map.width, h = map.height;
    for (let i = 0; i < cells; i++) { const c = Math.round(water[i]) * 3; img.data[i * 4] = LUT[c]; img.data[i * 4 + 1] = LUT[c + 1]; img.data[i * 4 + 2] = LUT[c + 2]; img.data[i * 4 + 3] = 255; }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, w, h);
    if (floor.complete && floor.naturalWidth) { ctx.globalCompositeOperation = "hard-light"; ctx.drawImage(floor, 0, 0, w, h); ctx.globalCompositeOperation = "source-over"; }
    if (land.complete && land.naturalWidth) ctx.drawImage(land, 0, 0, w, h);
    const u = Math.max(w / 900, 0.75 * devicePixelRatio);
    ctx.beginPath();
    for (let i = 0; i < K.cells; i++) {
      const v = plant[i]; if (v < 3) continue;
      const x = pos[i * 2] / 65535 * w, y = pos[i * 2 + 1] / 65535 * h, r = (0.7 + v / 255 * 6.2) * u;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
    }
    ctx.strokeStyle = "rgba(255,246,236,.4)"; ctx.lineWidth = u; ctx.stroke();
    ctx.fillStyle = "#0f3d25"; ctx.fill();
  }
  function tick(now) {
    raf = 0; if (!seen) { last = 0; return; }        // nothing is drawn while the map is off the screen
    const dt = Math.min(100, now - (last || now)); last = now;
    if (playing) {
      clock += dt;
      const hold = order === "date" && season === "all" ? 620 : 1100;
      if (clock > hold) { clock = 0; if (at < list.length - 1) go(at + 1); else stop(); }
    }
    const moving = blend(calm ? 1 : 1 - Math.exp(-(dt || 16) / 170));
    paint();
    if (moving || playing) raf = requestAnimationFrame(tick); else last = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  // ---- numbers beside the map
  function tell() {
    const q = Q[list[at]], n = norm[q.s], d = q.c - n.c, p = Math.round((q.ha / n.ha - 1) * 100), s = SEASONS[q.s].toLowerCase();
    $("when").textContent = name(q);
    $("temp").textContent = both(q.c);
    $("tempNote").textContent = Math.abs(d) < 0.1 ? `Close to the average ${s}` : `${Math.abs(d).toFixed(1)} °C (${(Math.abs(d) * 9 / 5).toFixed(1)} °F) ${d > 0 ? "warmer" : "cooler"} than the average ${s}`;
    $("area").textContent = ha(q.ha) + " hectares";
    $("areaNote").textContent = (p === 0 ? `Same as the average ${s}` : `${Math.abs(p)}% ${p > 0 ? "more" : "less"} than the average ${s}`) + (q.seen < 0.9 ? `. Clouds or gaps hid ${Math.round((1 - q.seen) * 100)}% of the kelp area.` : "");
    $("heatDot").style.background = rgb(q.c);
    slider.value = at;
    slider.setAttribute("aria-valuetext", `${name(q)}: water ${q.c.toFixed(1)} degrees Celsius, ${degF(q.c)} Fahrenheit, kelp canopy ${ha(q.ha)} hectares`);
    map.setAttribute("aria-label", `Map of the Santa Barbara Channel in ${name(q)}. Water near the kelp ${both(q.c)}, kelp canopy ${ha(q.ha)} hectares.`);
    marks.forEach((m, i) => { m.bar.setAttribute("class", i === at ? "bar on" : "bar"); if (m.label) m.label.setAttribute("class", i === at ? "on" : ""); });
  }

  // ---- bars: height is kelp, the strip underneath is water temperature
  const svg = $("bars"), box = svg.parentNode, slider = $("slider"), tip = $("tip");
  let marks = [], slot = 1;
  const el = (tag, at, text) => { const e = document.createElementNS(SVG, tag); for (const k in at) e.setAttribute(k, at[k]); if (text !== undefined) e.textContent = text; svg.append(e); return e; };
  function draw() {
    const w = box.clientWidth, top = 18, base = 92, max = Math.max(...list.map(f => Q[f].ha)), n = list.length;
    if (!w) return;
    slot = w / n; svg.replaceChildren(); marks = [];
    const y = v => base - v / max * (base - top), full = order === "date" && season === "all";
    if (full) {
      const a = Q.findIndex(q => q.y === 2014), b = Q.findIndex(q => q.y === 2017);
      el("rect", { x: a * slot, y: 0, width: (b - a) * slot, height: base, class: "warm" });
      el("text", { x: (a + b) / 2 * slot, y: 13, "text-anchor": "middle" }, w < 1000 ? "Heatwave" : "2014–2016 marine heatwave");
    }
    const step = [100, 200, 500].find(s => max / s < 4);
    for (let v = step; v <= max; v += step) {
      el("line", { x1: 0, x2: w, y1: y(v), y2: y(v), class: "grid" });
      el("text", { x: w, y: y(v) - 4, "text-anchor": "end", class: "axis" }, ha(v) + (v + step > max ? " hectares" : ""));
    }
    list.forEach((f, i) => {
      const q = Q[f], bw = Math.min(30, Math.max(2, slot - 2)), x = i * slot + (slot - bw) / 2, h = Math.max(1, base - y(q.ha)), r = Math.min(4, bw / 2, h);
      const bar = el("path", { d: `M${x} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` });
      el("rect", { x: i * slot, y: base + 4, width: slot + 0.5, height: 14, fill: rgb(q.c) });
      const every = w < 560 ? 3 : 1;
      let label = null;
      if (!full) label = el("text", { x: (i + 0.5) * slot, y: 134, "text-anchor": "middle" }, slot < 38 ? "’" + String(q.y).slice(2) : q.y);
      else if (q.s === 0 && (q.y - 2008) % every === 0 && i * slot + 32 < w) el("text", { x: i * slot, y: 134 }, q.y);
      marks.push({ bar, label });
    });
    const edge = Math.max(0, slot / 2 - 13);
    slider.style.marginLeft = edge + "px"; slider.style.width = w - edge * 2 + "px";
  }

  // ---- choosing what to look at
  const inOrder = () => Q.map((_, i) => i).filter(i => season === "all" || Q[i].s === +season).sort((a, b) => order === "heat" ? Q[a].c - Q[b].c : a - b);
  function go(i) { at = i; mapTip.hidden = true; tell(); wake(); }
  function pick(o, s, start) {
    const keep = list[at];
    order = o; season = o === "heat" && s === "all" ? "3" : s;
    list = inOrder();
    document.querySelector(`input[name=order][value="${order}"]`).checked = true;
    document.querySelector(`input[name=season][value="${season}"]`).checked = true;
    document.querySelector("input[name=season][value=all]").disabled = order === "heat";
    slider.max = list.length - 1;
    $("trackTitle").textContent = "Kelp canopy each " + (season === "all" ? "season" : SEASONS[season].toLowerCase()) + (order === "heat" ? ", from the coolest water to the warmest" : ", 2008 to 2026");
    draw();
    const near = list.reduce((b, f, i) => Math.abs(f - keep) < Math.abs(list[b] - keep) ? i : b, 0);
    go(start !== undefined ? start : near);
  }
  function play() { if (at >= list.length - 1) go(0); playing = true; clock = 0; $("play").textContent = "Pause"; wake(); }
  function stop() { playing = false; $("play").textContent = "Play"; }

  $("play").onclick = () => playing ? stop() : play();
  slider.oninput = () => { stop(); go(+slider.value); };
  document.querySelectorAll("input[name=order]").forEach(r => r.onchange = () => { stop(); pick(r.value, season, r.value === "heat" ? 0 : undefined); });
  document.querySelectorAll("input[name=season]").forEach(r => r.onchange = () => { stop(); pick(order, r.value, order === "heat" ? 0 : undefined); });
  $("showFall").onclick = () => { stop(); pick("heat", "3", 0); $("kelp").scrollIntoView(); play(); };

  const under = e => Math.min(list.length - 1, Math.max(0, Math.floor((e.clientX - box.getBoundingClientRect().left) / slot)));
  let held = false;
  box.onpointerdown = e => { held = true; box.setPointerCapture(e.pointerId); stop(); go(under(e)); };
  box.onpointerup = box.onpointercancel = () => { held = false; };
  box.onpointermove = e => {
    const i = under(e), q = Q[list[i]];
    if (held) go(i);
    tip.hidden = e.pointerType === "touch";
    tip.textContent = `${name(q)}: ${ha(q.ha)} ha, ${both(q.c)}`;
    tip.style.left = Math.min(box.clientWidth - 110, Math.max(110, (i + 0.5) * slot)) + "px";
  };
  box.onpointerleave = () => { tip.hidden = true; };

  // ---- point at the water to read its temperature
  const mapTip = $("mapTip"), frame = map.parentNode;
  frame.onpointermove = frame.onpointerdown = e => {
    const b = map.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
    const i = Math.min(K.ny - 1, Math.max(0, Math.floor(y * K.ny))) * K.nx + Math.min(K.nx - 1, Math.max(0, Math.floor(x * K.nx)));
    mapTip.hidden = !ashore || !!ashore[i]; if (mapTip.hidden) return;
    mapTip.textContent = both(10 + sst[list[at] * cells + i] * 0.05);
    mapTip.classList.toggle("under", y < 0.15);
    mapTip.style.left = Math.min(b.width - 70, Math.max(70, x * b.width)) + "px"; mapTip.style.top = y * b.height + "px";
  };
  frame.onpointerleave = () => { mapTip.hidden = true; };

  // ---- start
  $("viewer").hidden = $("showFall").hidden = $("tableBox").hidden = false;
  const rc = $("ramp").getContext("2d");
  for (let x = 0; x < 200; x++) { rc.fillStyle = rgb(11 + x / 20); rc.fillRect(x, 0, 1, 10); }
  for (const q of Q) { const tr = $("rows").insertRow(); [name(q), q.c.toFixed(1), degF(q.c), ha(q.ha)].forEach(t => { tr.insertCell().textContent = t; }); }
  const fit = () => {
    const r = map.parentNode.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    map.width = Math.round(r.width * d); map.height = Math.round(r.height * d);
    draw(); tell(); wake();
  };
  pick("date", "all", 0);
  blend(1);
  new ResizeObserver(fit).observe(map.parentNode);
  new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; if (seen && first) { first = false; play(); } if (seen) wake(); }).observe($("viewer"));
}
