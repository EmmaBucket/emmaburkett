"use strict";
// The walking study: 1,139 people from NHANES 2013-2014. Counts and odds ratios are from the project's R report.
{
  const SVG = "http://www.w3.org/2000/svg", $ = id => document.getElementById(id);
  const put = (parent, tag, at, text) => { const e = document.createElementNS(SVG, tag); for (const k in at) e.setAttribute(k, at[k]); if (text !== undefined) e.textContent = text; parent.append(e); return e; };
  const GROUPS = {
    Sedentary: { hard: 155, all: 433, jobs: "office work, management, transportation, business and finance, engineering, arts and media, science, law and computing" },
    Mixed: { hard: 114, all: 301, jobs: "sales, education, healthcare, personal care and social services" },
    Active: { hard: 187, all: 405, jobs: "cleaning and grounds work, repair, farming, protective services, the military, construction, production and food service" }
  };
  const ODDS = [
    { name: "Mixed jobs", of: "Mixed", mid: 1.05, low: 0.75, high: 1.47 },
    { name: "Active jobs", of: "Active", mid: 1.23, low: 0.89, high: 1.70 },
    { name: "Each step up in income", mid: 0.81, low: 0.74, high: 0.90 }
  ];
  let picked = "Active";

  // one hundred people per group, filled from the bottom so the three can be compared by height
  const buttons = [...document.querySelectorAll("#groups button")];
  for (const b of buttons) {
    const g = GROUPS[b.dataset.g], n = Math.round(g.hard / g.all * 100), svg = put(b, "svg", { viewBox: "0 0 100 118", "aria-hidden": "true" });
    for (let i = 0; i < 100; i++) {
      const x = i % 10 * 10, y = 106 - Math.floor(i / 10) * 11.8;
      put(svg, "path", { class: i < n ? "person hard" : "person", d: `M${x + 5} ${y}a2.1 2.1 0 1 0 .01 0zM${x + 2.2} ${y + 7.4}a2.8 2.6 0 0 1 5.6 0v2.4a.8 .8 0 0 1 -.8 .8h-4a.8 .8 0 0 1 -.8 -.8z` });
    }
    b.onclick = () => { picked = b.dataset.g; show(); };
  }

  function show() {
    const g = GROUPS[picked];
    for (const b of buttons) b.setAttribute("aria-pressed", b.dataset.g === picked);
    $("jobs").textContent = `${picked}: ${g.hard} of ${g.all} people had trouble. This group is ${g.jobs}.`;
    draw();
  }
  function draw() {
    const svg = $("odds"), w = svg.clientWidth; if (!w) return;
    const left = 8, right = w - 8, x = v => left + (Math.log(v) - Math.log(0.65)) / (Math.log(1.9) - Math.log(0.65)) * (right - left), base = 212;
    svg.replaceChildren();
    ODDS.forEach((o, i) => { if (o.of === picked) put(svg, "rect", { class: "lit", x: 0, y: 24 + i * 62, width: w, height: 56, rx: 6 }); });
    for (const v of [0.75, 1.25, 1.5]) put(svg, "line", { class: "grid", x1: x(v), x2: x(v), y1: 24, y2: base });
    put(svg, "line", { class: "same", x1: x(1), x2: x(1), y1: 20, y2: base });
    put(svg, "text", { x: x(1), y: 13, "text-anchor": "middle", class: "name" }, "Same odds");
    for (const v of [0.75, 1, 1.25, 1.5]) put(svg, "text", { x: x(v), y: base + 17, "text-anchor": "middle" }, String(v));
    put(svg, "text", { x: left, y: base + 36 }, "← Less trouble"); put(svg, "text", { x: right, y: base + 36, "text-anchor": "end" }, "More trouble →");
    ODDS.forEach((o, i) => {
      const y = 24 + i * 62;
      put(svg, "text", { class: "name plate", x: left, y: y + 19 }, o.name);
      put(svg, "text", { class: "plate", x: right, y: y + 19, "text-anchor": "end" }, `${o.mid.toFixed(2)} (${o.low.toFixed(2)} to ${o.high.toFixed(2)})`);
      put(svg, "line", { class: "range", x1: x(o.low), x2: x(o.high), y1: y + 39, y2: y + 39 });
      put(svg, "circle", { class: "point", cx: x(o.mid), cy: y + 39, r: 7 });
    });
  }
  show();
  new ResizeObserver(draw).observe($("odds"));
}
