// Der Joy Division Generator läuft live in der Projektliste: sein Bergmotiv, kippbar mit der Maus.
// Motiv und Rechnung stammen aus github.com/pkoller/Joy_division_generator, hier auf ein kleines Canvas gezeichnet.

const N = 160; // Auflösung der Maske (N x N)
const WIDTH = 940; // Feld, auf dem die Linien liegen
const HEIGHT = 980;
const VIEW = 1200; // so viel davon passt in die Höhe des Bilds
const LIFT = 62; // Höhe der Ausschläge
const ROUGH = 0.6;
const DEPTH = 2200;

// Asymmetrischer Berg mit Nebengipfel, in den eine Snowboard-Spur gefahren ist
const MOUNTAIN = [
  [0.02, 0.96], [0.17, 0.7], [0.25, 0.6], [0.32, 0.64], [0.45, 0.33],
  [0.56, 0.08], [0.63, 0.21], [0.68, 0.27], [0.76, 0.47], [0.83, 0.58], [0.98, 0.96],
];

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inside(x, y) {
  let result = false;
  MOUNTAIN.forEach(([xi, yi], i) => {
    const [xj, yj] = MOUNTAIN.at(i - 1);
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
  });
  return result;
}

function createMask() {
  let mask = new Float32Array(N * N);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const [x, y] = [c / (N - 1), r / (N - 1)];
      const t = (y - 0.24) / 0.72; // 0 = Start der Spur, 1 = Tal
      const trail = 0.56 - 0.03 * t + (0.02 + 0.13 * t) * Math.sin(t * Math.PI * 3.2);
      const cut = t > 0 && Math.abs(x - trail) < 0.016 + 0.024 * t;
      mask[r * N + c] = inside(x, y) && !cut ? 1 : 0;
    }
  }
  for (const step of [1, N, 1, N]) {
    mask = mask.map((value, i) => (value + (mask[i - step] ?? 0) + (mask[i + step] ?? 0)) / 3);
  }
  return (u, v) => {
    const x = Math.max(0, Math.min(N - 1.001, u * (N - 1)));
    const y = Math.max(0, Math.min(N - 1.001, v * (N - 1)));
    const [c, r] = [Math.floor(x), Math.floor(y)];
    const [fx, fy, k] = [x - c, y - r, r * N + c];
    return (mask[k] * (1 - fx) + mask[k + 1] * fx) * (1 - fy) + (mask[k + N] * (1 - fx) + mask[k + N + 1] * fx) * fy;
  };
}

/** Wert zwischen zwei Zufallszahlen, weich verbunden. */
function between(values, u) {
  const p = u * (values.length - 1);
  const k = Math.floor(p);
  const f = p - k;
  const at = (i) => values[((i % values.length) + values.length) % values.length];
  return at(k) + (at(k + 1) - at(k)) * f * f * (3 - 2 * f);
}

function start(canvas) {
  const context = canvas.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const touch = matchMedia("(hover: none)");
  const mask = createMask();
  const view = { tilt: 0, turn: 0 }; // Grad
  let aim = { tilt: 0, turn: 0 };
  let lines = [];
  let visible = false;
  let frame = 0;
  let last = 0;

  function draw() {
    const { width, height } = canvas;
    const scale = height / VIEW;
    const [tilt, turn] = [view.tilt, view.turn].map((degrees) => (degrees * Math.PI) / 180);
    const [st, ct] = [Math.sin(tilt), Math.cos(tilt)];
    const [ux, uy] = [Math.sin(turn), -Math.cos(turn)]; // dorthin erheben sich die Linien, sie laufen quer dazu
    const depth = (y) => DEPTH / (DEPTH - y * st);
    const far = -(HEIGHT / 2) * ct * depth(-HEIGHT / 2);
    const near = (HEIGHT / 2) * ct * depth(HEIGHT / 2);
    const boost = LIFT * (1 + 1.2 * st);
    const gap = HEIGHT / (lines.length - 1);
    const project = (x, y, lift) => {
      const k = depth(y);
      return [width / 2 + (x + ux * lift) * k * scale, height / 2 + ((y * ct + uy * lift) * k - (far + near) / 2) * scale];
    };

    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "#fff";
    context.lineWidth = Math.max(1, height * 0.0062);
    context.lineJoin = "round";
    const reach = Math.ceil((Math.abs(ux) * WIDTH + Math.abs(uy) * HEIGHT) / 2 / gap);
    const middle = (lines.length - 1) / 2;
    // Von hinten nach vorne: Jede Linie verdeckt, was hinter ihr liegt
    for (let i = Math.ceil(middle - reach); i <= middle + reach; i++) {
      const q = (i - middle) * gap;
      const [bx, by] = [-ux * q, -uy * q];
      let [from, to] = [-1e9, 1e9];
      for (const [p, d, half] of [[bx, -uy, WIDTH / 2], [by, ux, HEIGHT / 2]]) {
        if (Math.abs(d) < 1e-9) {
          if (Math.abs(p) > half + 1e-6) to = from;
          continue;
        }
        from = Math.max(from, Math.min((-half - p) / d, (half - p) / d));
        to = Math.min(to, Math.max((-half - p) / d, (half - p) / d));
      }
      if (to - from < gap) continue;
      const { knots, fine } = lines[((i % lines.length) + lines.length) % lines.length];
      const steps = Math.ceil((to - from) / 6);
      const line = new Path2D();
      for (let k = 0; k <= steps; k++) {
        const s = from + ((to - from) * k) / steps;
        const [x, y, u] = [bx - uy * s, by + ux * s, s / WIDTH + 0.5];
        const detail = between(fine, u);
        const jag = 1 - ROUGH + ROUGH * 1.5 * (between(knots, u) * 0.7 + detail * 0.3);
        line.lineTo(...project(x, y, boost * mask(x / WIDTH + 0.5, y / HEIGHT + 0.5) * jag + gap * 0.12 * detail));
      }
      const cover = new Path2D(line);
      for (const s of [to, from]) cover.lineTo(...project(bx - uy * s, by + ux * s, -gap * 0.5));
      context.fill(cover);
      context.stroke(line);
    }
  }

  function tick(time) {
    frame = 0;
    const seconds = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    // Ohne Maus wiegt sich das Bild von selbst
    const sways = touch.matches && !calm.matches;
    if (sways) aim = { tilt: 30 - 30 * Math.cos(time / 1600), turn: 22 * Math.sin(time / 2300) };
    let moving = sways;
    for (const key of ["tilt", "turn"]) {
      const rest = aim[key] - view[key];
      view[key] = Math.abs(rest) < 0.05 ? aim[key] : view[key] + rest * (1 - Math.exp(-7 * seconds));
      if (view[key] !== aim[key]) moving = true;
    }
    draw();
    if (moving && visible) request();
    else last = 0;
  }
  function request() {
    frame ||= requestAnimationFrame(tick);
  }

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || calm.matches) return;
    const box = canvas.getBoundingClientRect();
    const [x, y] = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
    aim = { tilt: 68 * (1 - y), turn: 80 * (x - 0.5) }; // nach oben kippt nach hinten, wie im Generator
    request();
  });
  canvas.addEventListener("pointerleave", () => {
    aim = { tilt: 0, turn: 0 };
    request();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
  }).observe(canvas);
  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 3);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    const count = Math.max(26, Math.min(72, Math.round(canvas.clientHeight / 3.4)));
    const next = random(7);
    const values = (length) => Array.from({ length }, next);
    lines = Array.from({ length: count }, () => ({ knots: values(64), fine: values(170) }));
    draw();
  }).observe(canvas);
}

document.querySelectorAll('canvas[data-live="joy-division"]').forEach(start);
