// Kleine Verläufe neben den Projekten, als Gebirgszug entlang der Zeit. Jeder Arbeitsschub ist ein Gipfel.
// Eine einzige WebGL-Leinwand zeichnet alle; jedes Projekt bekommt eine Kopie des Bildes.
// Neu gezeichnet wird nur bei anderer Größe, anderem Farbschema oder wenn die Maus das Bild kippt.

import { FOCAL, MAX_TICKS, cameraMatrix, createPainter, readColor } from "./painter.js";
import { createAxis, createCurve, monthTicks, strongestEffort } from "./timeline.js";

const PITCH = 0.5;
const CENTER = 0.2; // Höhe, auf die die Kamera schaut
const ZOOM = 2.05;
const HALF_DEPTH = 0.42; // vom Kamm bis zum Fuß des Gebirgszugs

/** Liest die Verläufe aus der Seite. Alle Bilder teilen sich Zeitachse und Maßstab. */
function readTimeline(list, items) {
  const { from, to } = list.dataset;
  const axis = createAxis(from, to);
  const histories = items.map((item) =>
    item.dataset.history
      .split(",")
      .filter(Boolean)
      .map((entry) => entry.split(" "))
      .map(([day, effort, score]) => ({ day, effort: Number(effort), score: Number(score) })),
  );
  const strongest = Math.max(...histories.map((history) => strongestEffort(history, axis)));
  const ticks = new Float32Array(MAX_TICKS).fill(-99);
  monthTicks(from, to, axis)
    .slice(-MAX_TICKS)
    .forEach(({ position }, index) => (ticks[index] = position * 2 - 1));
  return { curves: histories.map((history) => createCurve(history, axis, strongest)), ticks };
}

function createCharts(items, { curves, ticks }) {
  const source = document.createElement("canvas");
  const painter = createPainter(source);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const charts = items.map((item, index) => {
    const still = item.querySelector(".detail svg");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    still.after(canvas);
    still.classList.add("replaced");
    const chart = { canvas, still, ridge: painter.createRidge(curves[index]), yaw: 0, pitch: 0, aim: { yaw: 0, pitch: 0 } };
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || calm.matches) return;
      chart.aim = { yaw: (event.offsetX / canvas.clientWidth - 0.5) * -0.35, pitch: (event.offsetY / canvas.clientHeight - 0.5) * 0.3 };
      request();
    });
    canvas.addEventListener("pointerleave", () => {
      chart.aim = { yaw: 0, pitch: 0 };
      request();
    });
    return chart;
  });

  function draw({ canvas, ridge, yaw, pitch }) {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2);
    for (const target of [canvas, source]) {
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
      if (target.width !== w || target.height !== h) Object.assign(target, { width: w, height: h });
    }
    const unit = (2 * (FOCAL + CENTER * Math.sin(PITCH))) / (ZOOM * FOCAL * height);
    const row = { ...ridge, z: 0, scale: 1, glow: 0.5, dim: 0, strokes: [{ radius: 1.1, alpha: 1, soft: 0 }] };
    painter.draw(
      {
        camera: cameraMatrix({ aspect: width / height, yaw, pitch: PITCH + pitch, center: CENTER, zoom: ZOOM, raise: 0 }),
        ratio,
        halfWidth: (width / 2) * unit,
        shift: 0,
        halfDepth: HALF_DEPTH,
        ticks,
        ground: readColor(canvas, "backgroundColor"),
        light: readColor(canvas, "color"),
      },
      [row],
    );
    canvas.getContext("2d").drawImage(source, 0, 0);
  }

  let frame = 0;
  let last = 0;
  function tick(now) {
    frame = 0;
    const ease = 1 - Math.exp(-9 * Math.min((now - (last || now - 16)) / 1000, 0.05));
    last = now;
    let moving = false;
    for (const chart of charts) {
      const { yaw, pitch, aim } = chart;
      if (yaw === aim.yaw && pitch === aim.pitch) continue;
      for (const key of ["yaw", "pitch"]) {
        chart[key] += (aim[key] - chart[key]) * ease;
        if (Math.abs(aim[key] - chart[key]) < 0.0005) chart[key] = aim[key];
        else moving = true;
      }
      draw(chart);
    }
    if (moving) request();
    else last = 0;
  }
  function request() {
    frame ||= requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) draw(charts.find(({ canvas }) => canvas === target));
  });
  charts.forEach(({ canvas }) => observer.observe(canvas));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => charts.forEach(draw));

  source.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    for (const { canvas, still } of charts) {
      canvas.remove();
      still.classList.remove("replaced");
    }
  });
}

const list = document.querySelector(".projects");
const items = [...list.children];
try {
  createCharts(items, readTimeline(list, items));
} catch (error) {
  console.warn("3D-Verläufe nicht verfügbar:", error.message); // die flachen Linien bleiben stehen
}
