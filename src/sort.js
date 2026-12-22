// Sortiert die Projekte. Ein zweiter Klick auf denselben Button dreht die Reihenfolge um.

const group = document.querySelector(".sort");
const list = document.querySelector(".projects");
const status = document.querySelector("#sort-status");
const buttons = [...group.querySelectorAll("button")];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const ORDER_TEXT = {
  complexity: ["komplexeste zuerst", "einfachste zuerst"],
  commits: ["meiste Commits zuerst", "wenigste Commits zuerst"],
  updated: ["zuletzt geänderte zuerst", "am längsten unveränderte zuerst"],
};

let current = { key: "complexity", ascending: false };

/** Lässt jedes Projekt von seinem alten an seinen neuen Platz gleiten. */
function slide(items, before) {
  if (reducedMotion.matches) return;
  for (const item of items) {
    item.getAnimations().forEach((animation) => animation.cancel());
    const distance = before.get(item) - item.getBoundingClientRect().top;
    if (distance === 0) continue;
    item.animate([{ transform: `translateY(${distance}px)` }, { transform: "none" }], {
      duration: 280,
      easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
    });
  }
}

function apply() {
  const { key, ascending } = current;
  const direction = ascending ? 1 : -1;
  const items = [...list.children].sort((a, b) => direction * (a.dataset[key] - b.dataset[key]));
  const before = new Map(items.map((item) => [item, item.getBoundingClientRect().top]));
  list.append(...items);
  slide(items, before);
  list.dispatchEvent(new Event("sorted"));
  list.dataset.sorted = key;
  for (const button of buttons) {
    const active = button.dataset.sort === key;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("ascending", active && ascending);
    button.title = active ? "Reihenfolge umdrehen" : "";
  }
}

group.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const key = button.dataset.sort;
  current = { key, ascending: key === current.key ? !current.ascending : false };
  apply();
  status.textContent = `Sortiert: ${ORDER_TEXT[key][Number(current.ascending)]}`;
});

group.hidden = false;
