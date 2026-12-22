// 3D-Szene im Kopf der Startseite: jedes Projekt ein Gebirgszug entlang derselben Zeitachse,
// jeder Arbeitsschub ein Gipfel.
// Zeigt beim Überfahren den Titel links auf der Linie und scrollt beim Klick zum Projekt in der Liste.
// Gezeichnet wird nur, solange sich etwas bewegt.

import { createCharts } from "./charts.js";
import { FOCAL, MAX_TICKS, cameraMatrix, createPainter, readColor } from "./painter.js";
import { EDGE, createAxis, createCurve, monthTicks, strongestEffort } from "./timeline.js";

const DEPTH = 2.3; // Abstand zwischen hinterstem und vorderstem Projekt
const LIFT = 1.22; // so viel höher wird das gewählte Projekt
const PITCH = 0.42;
const CENTER = 0.25; // Höhe, auf die die Kamera schaut
const ZOOM = 0.97; // füllt den Rahmen aus, mit gerade genug Platz zum Anheben
const RAISE = 0.24; // hebt alles an, darunter stehen die Monate
const VANISH = 0.5; // Fluchtpunkt: Anteil der Wellenbreite von links
const REACH = 56; // so weit (px) darf der Zeiger von einer Linie weg sein

/** Liest die Verläufe aus der Seite. Alle Bilder teilen sich Zeitachse und Maßstab. */
function readTimeline(stage, items) {
  const { from, to } = stage.dataset;
  const axis = createAxis(from, to);
  const histories = items.map((item) =>
    item.dataset.history
      .split(",")
      .filter(Boolean)
      .map((entry) => entry.split(" "))
      .map(([day, effort, score]) => ({ day, effort: Number(effort), score: Number(score) })),
  );
  const strongest = Math.max(...histories.map((history) => strongestEffort(history, axis)));
  const months = monthTicks(from, to, axis)
    .slice(-MAX_TICKS)
    .map(({ date, position }) => ({ date, x: position * 2 - 1 }));
  const ticks = new Float32Array(MAX_TICKS).fill(-99);
  months.forEach(({ x }, index) => (ticks[index] = x));
  return { curves: histories.map((history) => createCurve(history, axis, strongest)), months, ticks };
}

function createScene(stage, list, timeline) {
  const link = stage.querySelector("a");
  const tip = stage.querySelector(".tip");
  const canvas = document.createElement("canvas");
  const painter = createPainter(canvas);
  const ground = readColor(stage, "backgroundColor");
  const light = readColor(stage, "color");

  const items = [...list.children];
  const { ticks } = timeline;
  const months = timeline.months.map(({ date, x }) => {
    const label = document.createElement("span");
    label.className = "month";
    const january = date.getUTCMonth() === 0;
    label.textContent = date.toLocaleDateString("de-AT", { timeZone: "UTC", ...(january ? { year: "numeric" } : { month: "short" }) });
    stage.append(label);
    return { label, x };
  });

  const rows = items.map((item, index) => {
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = item.querySelector("h2").textContent;
    stage.append(title);
    return { ...painter.createRidge(timeline.curves[index]), item, title, slot: index, glow: 0, lineY: 0 };
  });

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = DEPTH / Math.max(rows.length - 1, 1);
  const pointer = { x: 0, y: 0, inside: false };
  const view = { yaw: 0, pitch: 0, focus: 0, intro: 0 };
  const tag = { x: 0, y: 0, shown: false };
  let size = { width: 1, height: 1, ratio: 1 };
  let camera;
  let vanishX = 0;
  let halfWidth = 1; // halbe Breite der Wellen und ihr Abstand vom Fluchtpunkt
  let shift = 0;
  let margin = 0; // linker Rand, auf dem auch der Name in der Kopfleiste steht
  let active = null;
  let frame = 0;
  let last = 0;

  const rowZ = (row) => (row.slot - (rows.length - 1) / 2) * spacing;
  const rowScale = (row) => view.intro * (1 + (LIFT - 1) * row.glow);

  function project(position, y, z) {
    const m = camera;
    const x = position * halfWidth + shift;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [
      (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2) * size.width,
      ((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2) * size.height,
    ];
  }

  /** Punkt der Linie, der im Bild genau unter der Spalte px liegt. */
  function crestAt(row, px, scale) {
    const z = rowZ(row);
    let low = 0;
    let high = row.xs.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (project(row.xs[middle], row.heights[middle] * scale, z)[0] < px) low = middle;
      else high = middle;
    }
    const a = project(row.xs[low], row.heights[low] * scale, z);
    const b = project(row.xs[high], row.heights[high] * scale, z);
    return a[1] + (b[1] - a[1]) * Math.min(Math.max((px - a[0]) / (b[0] - a[0] || 1), 0), 1);
  }

  function onTitle({ title, lineY }) {
    const right = margin + title.offsetWidth;
    return pointer.x >= margin && pointer.x <= right && pointer.y <= lineY && pointer.y >= lineY - title.offsetHeight;
  }

  /** Nächste sichtbare Linie. Rechnet mit den Ruhehöhen, damit das Anheben die Auswahl nicht verschiebt. */
  function pick() {
    if (!pointer.inside) return null;
    if (active && onTitle(active)) return active;
    let horizon = Infinity;
    let best = null;
    let bestDistance = REACH;
    for (const row of [...rows].sort((a, b) => b.slot - a.slot)) {
      const y = crestAt(row, pointer.x, 1);
      if (y > horizon + 1) continue; // hinter einem Gipfel davor versteckt
      horizon = Math.min(horizon, y);
      const distance = Math.abs(y - pointer.y) - (row === active ? 3 : 0); // hält die Auswahl an der Grenze ruhig
      if (distance < bestDistance) [best, bestDistance] = [row, distance];
    }
    return best;
  }

  function select(row) {
    if (row === active) return;
    active = row;
    if (row) link.href = `#${row.item.id}`;
    else link.removeAttribute("href");
    tip.classList.toggle("shown", Boolean(row));
  }

  /** Titel stehen links auf ihrer Linie und blenden mit dem Leuchten ein und aus. */
  function placeTitles() {
    for (const row of rows) {
      row.lineY = crestAt(row, margin, rowScale(row));
      row.title.style.opacity = row.glow.toFixed(3);
      row.title.style.transform = `translate(${(margin - 10 * (1 - row.glow)).toFixed(2)}px, ${row.lineY.toFixed(2)}px) translateY(calc(-100% - 2px))`;
    }
  }

  function placeMonths() {
    for (const { label, x } of months) {
      const [left, top] = project(x, 0, DEPTH / 2 + spacing * 0.5);
      label.style.transform = `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px) translateX(-50%)`;
    }
  }

  function placeTip(follow) {
    if (!active) {
      tag.shown = false;
      return false;
    }
    const y = crestAt(active, pointer.x, rowScale(active));
    if (!tag.shown) Object.assign(tag, { x: pointer.x, y, shown: true });
    tag.x += (pointer.x - tag.x) * follow;
    // Der Punkt klebt an der Linie, nur beim Wechsel zu einer anderen gleitet er hinüber
    tag.y += (y - tag.y) * follow;
    tip.style.transform = `translate(${tag.x.toFixed(2)}px, ${tag.y.toFixed(2)}px)`;
    return Math.abs(pointer.x - tag.x) + Math.abs(y - tag.y) > 0.1;
  }

  function draw() {
    const rest = 0.8 - 0.42 * view.focus;
    const backToFront = [...rows]
      .sort((a, b) => a.slot - b.slot)
      .map((row) => ({
        meshArray: row.meshArray,
        lineArray: row.lineArray,
        z: rowZ(row),
        scale: rowScale(row),
        glow: row.glow,
        dim: view.focus * (1 - row.glow),
        strokes: [
          ...(row.glow > 0.01 ? [{ radius: 11, alpha: 0.4 * row.glow, soft: 1 }] : []),
          { radius: 1.25 + 0.9 * row.glow, alpha: rest + (1 - rest) * row.glow, soft: 0 },
        ],
      }));
    painter.draw({ camera, ratio: size.ratio, halfWidth, shift, halfDepth: spacing / 2, ticks, ground, light }, backToFront);
  }

  function tick(now) {
    frame = 0;
    const seconds = Math.min((now - (last || now - 16)) / 1000, 0.05);
    last = now;
    let moving = false;
    // Nähert sich dem Ziel unabhängig von der Bildrate gleich schnell
    const ease = (speed) => (calm.matches ? 1 : 1 - Math.exp(-speed * seconds));
    const approach = (object, key, target, speed) => {
      object[key] += (target - object[key]) * ease(speed);
      if (Math.abs(target - object[key]) < 0.0005) object[key] = target;
      else moving = true;
    };

    const tilt = pointer.inside && !calm.matches;
    approach(view, "yaw", tilt ? (pointer.x / size.width - 0.5) * -0.2 : 0, 4);
    approach(view, "pitch", tilt ? (pointer.y / size.height - 0.5) * 0.07 : 0, 4);
    approach(view, "intro", 1, 3.2);
    camera = cameraMatrix({
      aspect: size.width / size.height,
      vanishX,
      yaw: view.yaw,
      pitch: PITCH + view.pitch,
      center: CENTER,
      zoom: ZOOM,
      raise: RAISE,
    });

    select(pick());
    approach(view, "focus", active ? 1 : 0, 9);
    const order = [...list.children];
    for (const row of rows) {
      approach(row, "glow", row === active ? 1 : 0, row === active ? 13 : 8);
      approach(row, "slot", order.indexOf(row.item), 6);
    }
    placeTitles();
    placeMonths();
    if (placeTip(ease(24))) moving = true;
    draw();

    if (moving) request();
    else last = 0;
  }

  function request() {
    frame ||= requestAnimationFrame(tick);
  }

  function track(event) {
    const box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.inside = true;
    request();
  }

  link.addEventListener("pointermove", track);
  link.addEventListener("pointerdown", (event) => {
    track(event);
    select(pick()); // am Handy gibt es vor dem Tipp kein Überfahren
  });
  link.addEventListener("click", (event) => {
    if (!active || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    active.item.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
  });
  link.addEventListener("dragstart", (event) => event.preventDefault());
  const leave = () => {
    pointer.inside = false;
    request();
  };
  link.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && leave());
  document.addEventListener("pointerdown", (event) => !stage.contains(event.target) && leave());
  list.addEventListener("sorted", request);
  // Zurück aus dem Verlauf: nichts soll noch markiert sein
  addEventListener("pageshow", (event) => event.persisted && leave());

  /** Verteilt die Breite: links Platz für die Titel, rechts davon die Wellen. */
  function arrange() {
    margin = Math.max(20, (size.width - 1152) / 2);
    const widest = Math.max(...rows.map((row) => row.title.offsetWidth));
    const left = margin + Math.min(widest * 0.6, size.width * 0.16);
    const right = size.width - margin;
    // Vorne macht die Perspektive die Zeitachse am breitesten, auch dort muss der heutige Tag ins Bild
    const distance = (z) => FOCAL + CENTER * Math.sin(PITCH) - z * Math.cos(PITCH);
    const waves = ((right - left) * distance(DEPTH / 2)) / distance(0);
    vanishX = ((left + VANISH * (right - left)) / size.width) * 2 - 1;
    const unit = (2 * distance(0)) / (ZOOM * FOCAL * size.height);
    halfWidth = (waves / (1 - 2 * EDGE) / 2) * unit;
    shift = (1 - 2 * (EDGE + VANISH * (1 - 2 * EDGE))) * halfWidth;
  }

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2);
    size = { width: link.clientWidth, height: link.clientHeight, ratio };
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    arrange();
    if (calm.matches) view.intro = 1;
    request();
  }).observe(link);

  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    showStill(stage);
  });
  link.append(canvas);
}

/** Ohne WebGL: das Linienbild aus dem <noscript>. */
function showStill(stage) {
  stage.insertAdjacentHTML("beforeend", stage.querySelector("noscript").textContent);
  stage.querySelector("a").remove();
  stage.querySelectorAll(".tip, .title, .month").forEach((element) => element.remove());
}

const stage = document.querySelector(".stage");
const list = document.querySelector(".projects");
const timeline = readTimeline(stage, [...list.children]);
try {
  createScene(stage, list, timeline);
  createCharts([...list.children], timeline);
} catch (error) {
  console.warn("3D-Szene nicht verfügbar:", error.message);
  showStill(stage);
}
