// 3D-Szene im Kopf der Startseite: jedes Projekt ein Gebirgszug, jede Datei ein Gipfel.
// Zeigt beim Überfahren den Titel und führt beim Klick zum Projekt.
// Gezeichnet wird nur, solange sich etwas bewegt.

import { heightAt, toPeaks } from "./profile.js";

const SAMPLES = 640; // Punkte entlang einer Linie
const RIBS = 16; // Unterteilungen quer zum Gebirgszug
const DEPTH = 2.3; // Abstand zwischen hinterstem und vorderstem Projekt
const PEAK = 0.62; // Höhe des höchsten Gipfels
const LIFT = 1.3; // so viel höher wird das gewählte Projekt
const FOV = 0.46;
const PITCH = 0.42;
const REACH = 56; // so weit (px) darf der Zeiger von einer Linie weg sein

const SURFACE_VERTEX = `#version 300 es
layout(location = 0) in vec4 point; // x, quer, Höhe, Steigung
uniform mat4 camera;
uniform float z, scale, halfWidth, halfDepth;
out vec3 normal;
out float across, rise;
void main() {
  float bell = exp(-5.0 * point.y * point.y);
  rise = point.z * bell;
  across = point.y;
  normal = vec3(-point.w * bell * scale / halfWidth, 1.0, rise * scale * 10.0 * point.y / halfDepth);
  gl_Position = camera * vec4(point.x * halfWidth, rise * scale, z + point.y * halfDepth, 1.0);
}`;

const SURFACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 normal;
in float across, rise;
uniform vec3 ground, light;
uniform float glow, dim;
out vec4 color;
const vec3 SUN = normalize(vec3(-0.55, 0.62, 0.56));
void main() {
  float slope = dot(normalize(normal), SUN) - SUN.y; // 0 auf ebener Fläche
  float height = smoothstep(0.0, 0.9, rise);
  vec3 shade = ground * (1.0 + slope * 1.1);
  shade = mix(shade, light, max(slope, 0.0) * 0.55 + height * 0.16);
  shade = mix(shade, ground, dim * 0.45);
  shade = mix(shade, light, glow * (0.1 + 0.5 * height + 0.35 * max(slope, 0.0)) * smoothstep(0.0, 0.06, rise));
  // Feine Rippen auf den Hängen, in der Ebene unsichtbar
  float rib = abs(fract(across * 4.0) - 0.5) * 2.0;
  float line = smoothstep(1.0 - 2.4 * fwidth(across * 4.0) * 2.0, 1.0, rib);
  shade = mix(shade, light, line * smoothstep(0.03, 0.3, rise) * (0.28 - 0.16 * dim + 0.25 * glow));
  color = vec4(shade, 1.0);
}`;

const LINE_VERTEX = `#version 300 es
layout(location = 0) in vec3 before;
layout(location = 1) in vec3 point; // x, Höhe, Seite
layout(location = 2) in vec3 after;
uniform mat4 camera;
uniform vec2 resolution;
uniform float z, scale, halfWidth, radius;
out float offset;
vec4 place(vec3 p) { return camera * vec4(p.x * halfWidth, p.y * scale, z, 1.0); }
void main() {
  vec4 a = place(before), b = place(after);
  gl_Position = place(point);
  vec2 along = normalize((b.xy / b.w - a.xy / a.w) * resolution);
  offset = point.z * radius;
  gl_Position.xy += vec2(-along.y, along.x) * offset * 2.0 / resolution * gl_Position.w;
  gl_Position.z -= 0.004 * gl_Position.w; // knapp vor der eigenen Fläche
}`;

const LINE_FRAGMENT = `#version 300 es
precision highp float;
in float offset;
uniform vec3 light;
uniform float radius, alpha, soft;
out vec4 color;
void main() {
  float edge = abs(offset);
  float a = mix(clamp(radius - edge, 0.0, 1.0), pow(max(1.0 - edge / radius, 0.0), 2.0), soft);
  color = vec4(light, a * alpha);
}`;

function program(gl, vertex, fragment) {
  const result = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result) || "Shader");
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(result, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(result, i);
    uniforms[name] = gl.getUniformLocation(result, name);
  }
  return { result, uniforms };
}

/** Kamera als Spaltenmatrix: kreist um einen Punkt knapp über der Mitte der Landschaft. */
function cameraMatrix(aspect, yaw, pitch) {
  const f = 1 / Math.tan(FOV / 2);
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  const centerY = 0.25;
  const [near, far] = [0.5, 20];
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  // Zeilen der Ansicht: rechts, oben, nach hinten
  const right = [cy, 0, -sy, 0];
  const up = [-sy * sp, cp, -cy * sp, -centerY * cp];
  const back = [sy * cp, sp, cy * cp, -centerY * sp - f];
  const matrix = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    matrix[column * 4] = (f / aspect) * right[column];
    matrix[column * 4 + 1] = f * up[column];
    matrix[column * 4 + 2] = a * back[column] + (column === 3 ? b : 0);
    matrix[column * 4 + 3] = -back[column];
  }
  return matrix;
}

function readColor(element, name) {
  const hex = getComputedStyle(element).getPropertyValue(name).trim();
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
}

function createScene(stage, list) {
  const link = stage.querySelector("a");
  const tip = stage.querySelector(".tip");
  const tipText = tip.querySelector("span");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL 2 fehlt");

  const surface = program(gl, SURFACE_VERTEX, SURFACE_FRAGMENT);
  const line = program(gl, LINE_VERTEX, LINE_FRAGMENT);
  const ground = readColor(stage, "--pk-brand");
  const light = readColor(stage, "--pk-on-brand");

  // Ein Dreiecksnetz-Index für alle Gebirgszüge
  const columns = SAMPLES + 3; // dazu je ein Punkt weit links und rechts: dort läuft die Linie flach aus
  const triangles = [];
  for (let i = 0; i < columns - 1; i++) {
    for (let j = 0; j < RIBS; j++) {
      const corner = i * (RIBS + 1) + j;
      triangles.push(corner, corner + 1, corner + RIBS + 1, corner + 1, corner + RIBS + 2, corner + RIBS + 1);
    }
  }
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);

  const items = [...list.children];
  const profiles = items.map((item) => item.dataset.profile.split(",").map(Number));
  const highest = Math.max(1, ...profiles.flat());

  const rows = items.map((item, index) => {
    const peaks = toPeaks(profiles[index], highest);
    const xs = [-5];
    for (let i = 0; i <= SAMPLES; i++) xs.push((i / SAMPLES) * 2 - 1);
    xs.push(5);
    const heights = xs.map((x) => (Math.abs(x) > 1 ? 0 : heightAt(peaks, (x + 1) / 2) * PEAK));

    const mesh = [];
    const strip = [];
    xs.forEach((x, i) => {
      const [left, right] = [Math.max(i - 1, 0), Math.min(i + 1, xs.length - 1)];
      const slope = (heights[right] - heights[left]) / (xs[right] - xs[left]);
      for (let j = 0; j <= RIBS; j++) mesh.push(x, (j / RIBS) * 2 - 1, heights[i], slope);
      strip.push(x, heights[i], 1, x, heights[i], -1);
    });
    // Nachbarpunkte an den Enden, damit jeder Punkt eine Richtung hat
    const padded = [-6, 0, 1, -6, 0, -1, ...strip, 6, 0, 1, 6, 0, -1];

    const meshArray = gl.createVertexArray();
    gl.bindVertexArray(meshArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);

    const lineArray = gl.createVertexArray();
    gl.bindVertexArray(lineArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(padded), gl.STATIC_DRAW);
    for (let attribute = 0; attribute < 3; attribute++) {
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 12, attribute * 24);
    }
    gl.bindVertexArray(null);

    const anchor = item.querySelector("h2 a");
    return { item, xs, heights, meshArray, lineArray, title: anchor.textContent, href: anchor.href, slot: index, glow: 0 };
  });

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = DEPTH / Math.max(rows.length - 1, 1);
  const pointer = { x: 0, y: 0, inside: false };
  const view = { yaw: 0, pitch: 0, focus: 0, intro: 0 };
  const tag = { x: 0, y: 0, shown: false };
  let size = { width: 1, height: 1, ratio: 1 };
  let camera = cameraMatrix(1, 0, PITCH);
  let halfWidth = 1;
  let active = null;
  let frame = 0;
  let last = 0;

  const rowZ = (row) => (row.slot - (rows.length - 1) / 2) * spacing;
  const rowScale = (row) => view.intro * (1 + (LIFT - 1) * row.glow);

  function project(x, y, z) {
    const m = camera;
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
      if (project(row.xs[middle] * halfWidth, row.heights[middle] * scale, z)[0] < px) low = middle;
      else high = middle;
    }
    const a = project(row.xs[low] * halfWidth, row.heights[low] * scale, z);
    const b = project(row.xs[high] * halfWidth, row.heights[high] * scale, z);
    return a[1] + (b[1] - a[1]) * Math.min(Math.max((px - a[0]) / (b[0] - a[0] || 1), 0), 1);
  }

  /** Nächste sichtbare Linie. Rechnet mit den Ruhehöhen, damit das Anheben die Auswahl nicht verschiebt. */
  function pick() {
    if (!pointer.inside) return null;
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
    if (row) {
      link.href = row.href;
      tipText.textContent = row.title;
    } else {
      link.removeAttribute("href");
    }
    tip.classList.toggle("shown", Boolean(row));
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
    const half = tipText.offsetWidth / 2 + 12;
    const shift = Math.min(Math.max(tag.x, half), size.width - half) - tag.x;
    const drop = Math.max(tipText.offsetHeight + 22 - tag.y, 0);
    tip.style.transform = `translate(${tag.x.toFixed(2)}px, ${tag.y.toFixed(2)}px)`;
    tipText.style.transform = `translate(calc(-50% + ${shift.toFixed(2)}px), ${drop.toFixed(2)}px)`;
    return Math.abs(pointer.x - tag.x) + Math.abs(y - tag.y) > 0.1;
  }

  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...ground, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.useProgram(surface.result);
    let u = surface.uniforms;
    gl.uniformMatrix4fv(u.camera, false, camera);
    gl.uniform1f(u.halfWidth, halfWidth);
    gl.uniform1f(u.halfDepth, spacing / 2);
    gl.uniform3fv(u.ground, ground);
    gl.uniform3fv(u.light, light);
    for (const row of rows) {
      gl.uniform1f(u.z, rowZ(row));
      gl.uniform1f(u.scale, rowScale(row));
      gl.uniform1f(u.glow, row.glow);
      gl.uniform1f(u.dim, view.focus * (1 - row.glow));
      gl.bindVertexArray(row.meshArray);
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(line.result);
    u = line.uniforms;
    gl.uniformMatrix4fv(u.camera, false, camera);
    gl.uniform2f(u.resolution, canvas.width, canvas.height);
    gl.uniform1f(u.halfWidth, halfWidth);
    gl.uniform3fv(u.light, light);
    const stroke = (row, radius, alpha, soft) => {
      gl.uniform1f(u.radius, radius * size.ratio);
      gl.uniform1f(u.alpha, alpha);
      gl.uniform1f(u.soft, soft);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, columns * 2);
    };
    for (const row of [...rows].sort((a, b) => a.slot - b.slot)) {
      gl.uniform1f(u.z, rowZ(row));
      gl.uniform1f(u.scale, rowScale(row));
      gl.bindVertexArray(row.lineArray);
      if (row.glow > 0.01) stroke(row, 11, 0.4 * row.glow, 1);
      const rest = 0.8 - 0.42 * view.focus;
      stroke(row, 1.25 + 0.9 * row.glow, rest + (1 - rest) * row.glow, 0);
    }
    gl.bindVertexArray(null);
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
    camera = cameraMatrix(size.width / size.height, view.yaw, PITCH + view.pitch);

    select(pick());
    approach(view, "focus", active ? 1 : 0, 9);
    const order = [...list.children];
    for (const row of rows) {
      approach(row, "glow", row === active ? 1 : 0, row === active ? 13 : 8);
      approach(row, "slot", order.indexOf(row.item), 6);
    }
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

  // Ohne Maus gibt es kein Überfahren: Der erste Tipp zeigt den Titel, der zweite öffnet das Projekt.
  let opens = true;
  link.addEventListener("pointermove", track);
  link.addEventListener("pointerdown", (event) => {
    const before = active;
    track(event);
    const box = tipText.getBoundingClientRect();
    const onTip =
      before && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (event.pointerType === "mouse") {
      select(pick());
      opens = true;
    } else if (onTip) {
      pointer.y = tag.y; // Tipp auf den Titel gilt für das schon gewählte Projekt
      opens = true;
    } else {
      select(pick());
      opens = active === before;
    }
  });
  link.addEventListener("click", (event) => {
    if (!opens) event.preventDefault();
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

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2);
    size = { width: link.clientWidth, height: link.clientHeight, ratio };
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    halfWidth = Math.min((size.width / size.height) * 0.92, 4.2);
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
  stage.querySelector(".tip").remove();
}

const stage = document.querySelector(".stage");
try {
  createScene(stage, document.querySelector(".projects"));
} catch (error) {
  console.warn("3D-Szene nicht verfügbar:", error.message);
  showStill(stage);
}
