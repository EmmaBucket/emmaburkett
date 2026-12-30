"use strict";
// Replays 26 seconds of my own reading, recorded with my webcam tool. No camera here, no storage, nothing sent.
{
  const $ = id => document.getElementById(id), SVG = "http://www.w3.org/2000/svg";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // parts: headings and paragraphs; steps: [seconds, line on my page, word at that height, raw webcam line]; seen: how often a word appears in the GECO data
  const { parts: PARTS, steps: LOOKS, seen: SEEN, lines: LINES, secs: SECS } = window.READING;

  // the project's own formula: how likely a word is to hold the eyes, from its length and how common it is
  const score = k => 1 / (1 + Math.exp(-(-0.246 + 0.557 * (k.length - 5.334) / 2.684 - 0.287 * (Math.log1p(SEEN[k] || 0) - 6.049) / 2.276)));

  // ---- the passage on the page
  const page = $("page"), text = $("story"), words = [];
  for (const [kind, list] of PARTS) {
    const par = document.createElement(kind === "h" ? "h3" : "p"); let lead = kind === "p";
    list.forEach((raw, i) => {
      const e = document.createElement(raw[0] === "*" ? "em" : "span"), [w, up] = raw.replace(/[*]/g, "").split("^"), k = w.toLowerCase().replace(/[^a-z]/g, "");
      e.textContent = w; if (up) { const u = document.createElement("sup"); u.textContent = up; e.append(u); }
      if (lead) e.className = "lead"; if (/[.]”?$/.test(w)) lead = false;
      if (i) par.append(" ");
      par.append(e); words.push({ e, k, w: w.replace(/^[^A-Za-z0-9≈]+|[^A-Za-z0-9%≈]+$/g, ""), body: kind === "p", hard: score(k) });
    });
    text.append(par);
  }
  // mark the hardest 12% of the words, the top third of those more strongly
  const ranks = words.filter(w => w.body && w.k.length > 2).map(w => w.hard).sort((a, b) => a - b), cut = d => ranks[Math.floor((1 - d) * (ranks.length - 1))];
  for (const w of words) { w.mark = w.body && w.k.length > 2 && w.hard >= cut(0.12); if (w.mark) w.e.classList.add(w.hard >= cut(0.04) ? "h3" : "h2"); }

  // ---- the recording: one step every half second
  const steps = LOOKS.map(([t, line, i, raw]) => ({ t: t * 1000, line, i, raw, w: words[i] }));

  // ---- a small circle that moves along the lines at the pace I read (the page says the webcam cannot tell which word)
  const over = $("eyes"), put = (parent, tag, at) => { const e = document.createElementNS(SVG, tag); for (const k in at) e.setAttribute(k, at[k]); parent.append(e); return e; };
  const eye = put(over, "g", { class: "eye soft" }), glow = put(eye, "circle", { class: "glow" });
  function spot(s) {
    const b = page.getBoundingClientRect(), r = s.w.e.getBoundingClientRect();
    return [r.left - b.left + r.width / 2, r.top - b.top + r.height * 0.56];
  }

  // ---- numbers
  const NOTE = {
    plain: "Plain: the page as it came, with no help.",
    comfort: "Comfort: wider spacing, and the hardest words get more room and weight.",
    focus: "Focus: a calmer, tighter page with no marks.",
    skim: "Skim: the first sentence of each paragraph stands out and the rest fades."
  };
  let at = 0, mode = "comfort", playing = false, seen = false, clock = 0, last = 0, raf = 0, tapped = null, done = null, dot = null, X = () => 0, Y = () => 0;
  const slider = $("rSlider"), svg = $("rBars"), box = svg.parentNode, tip = $("rTip"), time = ms => "0:" + String(Math.floor(ms / 1000)).padStart(2, "0");
  const common = k => { const n = SEEN[k] || 0; return n < 30 ? "rare" : n < 300 ? "less common" : "common"; };
  function tell() {
    const s = steps[at], w = tapped || s.w;
    $("rWord").textContent = w.w;
    $("rFrom").textContent = tapped ? "The word you tapped" : "The word at the circle";
    $("rHard").textContent = w.k.length > 2 ? w.hard.toFixed(2) : "–";
    $("rHardNote").textContent = w.k.length > 2 ? `${w.k.length} letters, ${common(w.k)}${w.mark ? ", marked as hard" : ""}` : "Too short to score";
    $("rLine").textContent = Math.max(1, Math.round(s.line));
    $("rTime").textContent = time(s.t);
    $("rMode").textContent = NOTE[mode];
    const me = spot(s); eye.style.transform = `translate(${me[0]}px,${me[1]}px)`;
    glow.setAttribute("r", Math.round(0.55 * parseFloat(getComputedStyle(text).lineHeight)));
    for (const v of words) v.e.classList.toggle("tapped", v === tapped);
    slider.value = at;
    slider.setAttribute("aria-valuetext", `${time(s.t)}, around line ${Math.max(1, Math.round(s.line))} of ${LINES}`);
    if (done) { done.setAttribute("points", steps.slice(0, at + 1).map(q => X(q.t) + "," + Y(q.line)).join(" ")); dot.setAttribute("cx", X(s.t)); dot.setAttribute("cy", Y(s.line)); }
  }

  function draw() {                         // my path down the page: time across, line number downwards
    const w = box.clientWidth, left = 56, top = 12, low = 100; if (!w) return;
    X = t => left + t / (SECS * 1000) * (w - left - 10); Y = n => top + (n - 1) / (LINES - 1) * (low - top); svg.replaceChildren();
    for (const n of [1, 7, LINES]) { put(svg, "line", { x1: left, x2: w, y1: Y(n), y2: Y(n), class: "grid" }); put(svg, "text", { x: 0, y: Y(n) + 5 }).textContent = "Line " + n; }
    for (const q of steps) put(svg, "circle", { class: "raw", r: 2.5, cx: X(q.t), cy: Y(q.raw) });
    put(svg, "polyline", { class: "way", points: steps.map(q => X(q.t) + "," + Y(q.line)).join(" ") });
    done = put(svg, "polyline", { class: "way on" }); dot = put(svg, "circle", { class: "here", r: 6 });
    slider.style.marginLeft = left - 13 + "px"; slider.style.width = w - left - 10 + 26 + "px";
  }
  function fit() {                          // keep the page one height, so nothing jumps when the layout changes
    page.style.minHeight = ""; let h = 0;
    for (const m in NOTE) { page.dataset.mode = m; h = Math.max(h, page.offsetHeight); }
    page.dataset.mode = mode; page.style.minHeight = h + "px"; draw(); tell();
  }

  // ---- controls: the clock runs at the speed I really read
  function go(i) { at = Math.min(steps.length - 1, Math.max(0, i)); clock = steps[at].t; tell(); }
  function tick(now) {
    raf = 0; if (!playing || !seen) { last = 0; return; }
    clock += Math.min(100, now - (last || now)); last = now;
    let i = at; while (i < steps.length - 1 && steps[i + 1].t <= clock) i++;
    if (i !== at) { at = i; tell(); }
    if (clock > SECS * 1000) { stop(); return; }
    raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
  function play() { tapped = null; if (at >= steps.length - 1) go(0); playing = true; $("rPlay").textContent = "Pause"; wake(); }
  function stop() { playing = false; $("rPlay").textContent = "Play"; }
  $("rPlay").onclick = () => playing ? stop() : play();
  slider.max = steps.length - 1;
  slider.oninput = () => { stop(); tapped = null; go(+slider.value); };
  document.querySelectorAll("input[name=mode]").forEach(r => r.onchange = () => { mode = r.value; page.dataset.mode = mode; tell(); });
  words.forEach(w => { w.e.onclick = () => { stop(); tapped = w; tell(); }; });
  const under = e => { const t = (e.clientX - box.getBoundingClientRect().left - X(0)) / (X(1000) - X(0)) * 1000; let i = 0; while (i < steps.length - 1 && steps[i + 1].t <= t) i++; return i; };
  let held = false;
  box.onpointerdown = e => { held = true; box.setPointerCapture(e.pointerId); stop(); tapped = null; go(under(e)); };
  box.onpointerup = box.onpointercancel = () => { held = false; };
  box.onpointermove = e => {
    const i = under(e), s = steps[i]; if (held) go(i);
    tip.hidden = e.pointerType === "touch"; tip.textContent = `${time(s.t)}, around line ${Math.max(1, Math.round(s.line))}`;
    tip.style.left = Math.min(box.clientWidth - 80, Math.max(80, X(s.t))) + "px";
  };
  box.onpointerleave = () => { tip.hidden = true; };

  $("reader").hidden = false; page.dataset.mode = mode;
  let wide = 0; new ResizeObserver(() => { if (page.clientWidth !== wide) { wide = page.clientWidth; fit(); } }).observe(page);
  new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; if (seen && playing) wake(); }, { threshold: 0.2 }).observe(page);
  if (!calm) play();
}
