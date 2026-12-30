"use strict";
// Dark or light: the page starts dark, and the button switches it. Nothing is stored.
{
  const root = document.documentElement;
  const show = dark => {
    const b = document.getElementById("theme");
    root.dataset.theme = dark ? "dark" : "light";
    if (b) { b.textContent = dark ? "Light mode" : "Dark mode"; b.hidden = false; }
  };
  show(true);
  document.addEventListener("DOMContentLoaded", () => { show(true); document.getElementById("theme").onclick = () => show(root.dataset.theme !== "dark"); });
}
