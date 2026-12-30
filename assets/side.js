"use strict";
// Marks the part of the page you are looking at in the side menu. Nothing is stored.
{
  const links = [...document.querySelectorAll(".side nav a")], parts = links.map(a => document.querySelector(a.hash));
  let wait = 0, asked = null;
  const show = on => links.forEach((a, i) => { a.classList.toggle("here-now", i === on); if (i === on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  const mark = () => {
    let on = 0; parts.forEach((p, i) => { if (p.getBoundingClientRect().top < innerHeight * 0.4) on = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) on = links.length - 1;
    show(asked === null ? on : asked);
  };
  let calm = 0; links.forEach((a, i) => a.addEventListener("click", () => { asked = i; show(i); clearTimeout(calm); calm = setTimeout(() => { asked = null; }, 1200); }));   // keep the clicked link marked while the page glides there
  addEventListener("scroll", () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; mark(); }); }, { passive: true });
  mark();
}
