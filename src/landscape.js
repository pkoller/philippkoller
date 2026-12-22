// 3D-Landschaft im Kopf der Startseite: jedes Projekt ein Berg, in der Reihenfolge der Liste.
// Beim Überfahren erscheint der Name über dem Gipfel, ein Klick scrollt zum Projekt in der Liste.
// Gezeichnet wird nur, solange sich etwas bewegt.

import { colorOf, createShape, spread } from "./mountains.js";
import { FOCAL, cameraMatrix, program, readColor } from "./painter.js";

const GRID = 96; // Unterteilungen pro Berg und Richtung
const HEIGHT = 1.12; // Höhe bei Komplexität 100
const LIFT = 1.1; // so viel höher wird der gewählte Berg
const ROW_GAP = 0.8; // Abstand der Reihen in die Tiefe
const PITCH = 0.42;
const CENTER = 0.4; // Höhe, auf die die Kamera schaut
const ZOOM = 1;
const RAISE = -0.1; // rückt alles nach unten, damit über den Gipfeln Platz für die Namen ist
const REACH = 40; // so weit (px) darf der Zeiger über einem Berg sein

const VERTEX = `#version 300 es
layout(location = 0) in vec2 point; // -1 bis 1
layout(location = 1) in vec3 relief; // Höhe und Steigung in beide Richtungen
uniform mat4 camera;
uniform vec2 place, radius;
uniform float height;
out vec3 normal;
out float rise, depth;
void main() {
  rise = relief.x;
  depth = place.y + point.y * radius.y;
  normal = vec3(-relief.y * height / radius.x, 1.0, -relief.z * height / radius.y);
  gl_Position = camera * vec4(place.x + point.x * radius.x, rise * height, depth, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 normal;
in float rise, depth;
uniform vec3 ground, light, tint;
uniform float density, extent, ratio, glow, dim;
uniform bool plain;
out vec4 color;
const vec3 SUN = normalize(vec3(-0.6, 0.62, 0.5));
void main() {
  if (!plain && rise < 0.002) discard; // dort liegt die Ebene
  float body = smoothstep(0.0, 0.22, rise);
  float sun = max(dot(normalize(normal), SUN), 0.0);
  vec3 shade = mix(ground, tint, body * (0.08 + 0.42 * sun + 0.2 * rise + 0.16 * glow));
  // Höhenzüge: Linien quer durch die Landschaft, laufen über Berg und Ebene durch
  float across = depth * density;
  float width = fwidth(across);
  float line = 1.0 - smoothstep(0.35 * ratio, 1.05 * ratio, abs(fract(across - 0.5) - 0.5) / width);
  line *= 1.0 - smoothstep(0.35, 0.7, width);
  float fade = 1.0 - smoothstep(0.45, 1.0, abs(depth) / extent);
  vec3 bright = mix(tint, vec3(1.0), 0.18 + 0.4 * glow);
  shade = mix(shade, mix(light, bright, body), line * mix(0.2 * fade, 0.72 + 0.28 * glow, body));
  color = vec4(mix(shade, ground, dim * 0.5 * body), 1.0);
}`;

/** Höhen und Steigungen eines Bergs auf dem Gitter. */
function createRelief(name) {
  const shape = createShape(name);
  const size = GRID + 1;
  const heights = new Float32Array(size * size);
  const at = (i) => (i / GRID) * 2 - 1;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) heights[j * size + i] = shape(at(i), at(j));
  const data = new Float32Array(size * size * 3);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const [l, r, b, f] = [Math.max(i - 1, 0), Math.min(i + 1, GRID), Math.max(j - 1, 0), Math.min(j + 1, GRID)];
      const slopeX = ((heights[j * size + r] - heights[j * size + l]) / (r - l)) * (GRID / 2);
      const slopeZ = ((heights[f * size + i] - heights[b * size + i]) / (f - b)) * (GRID / 2);
      data.set([heights[j * size + i], slopeX, slopeZ], (j * size + i) * 3);
    }
  }
  return { data, heightAt: (u, v) => (Math.abs(u) > 1 || Math.abs(v) > 1 ? 0 : shape(u, v)) };
}

function createLandscape(stage, list) {
  const link = stage.querySelector("a");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL 2 fehlt", { cause: "missing" });
  const { result, uniforms: u } = program(gl, VERTEX, FRAGMENT);
  const ground = readColor(stage, "backgroundColor");
  const light = readColor(stage, "color");

  const points = [];
  const triangles = [];
  for (let j = 0; j <= GRID; j++) {
    for (let i = 0; i <= GRID; i++) {
      points.push((i / GRID) * 2 - 1, (j / GRID) * 2 - 1);
      if (i === GRID || j === GRID) continue;
      const corner = j * (GRID + 1) + i;
      triangles.push(corner, corner + 1, corner + GRID + 1, corner + 1, corner + GRID + 2, corner + GRID + 1);
    }
  }
  const upload = (target, data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buffer;
  };
  const pointBuffer = upload(gl.ARRAY_BUFFER, new Float32Array(points));
  const indexBuffer = upload(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles));
  function createMesh(relief) {
    const mesh = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    upload(gl.ARRAY_BUFFER, relief);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bindVertexArray(null);
    return mesh;
  }

  const plain = createMesh(new Float32Array((GRID + 1) ** 2 * 3));
  const mountains = [...list.children].map((item) => {
    const { complexity, commits, fresh } = item.dataset;
    const { data, heightAt } = createRelief(item.id);
    const label = document.createElement("span");
    label.className = "title";
    label.textContent = item.querySelector("h2").textContent;
    const facts = document.createElement("small");
    facts.textContent = `Komplexität ${complexity}, ${commits} ${commits === "1" ? "Commit" : "Commits"}`;
    label.append(facts);
    stage.append(label);
    return {
      item,
      label,
      heightAt,
      mesh: createMesh(data),
      commits: Number(commits),
      height: (complexity / 100) * HEIGHT,
      tint: colorOf(Number(fresh)).map((value) => value / 255),
      radius: 1,
      x: 0,
      z: 0,
      aim: { x: 0, z: 0 },
      glow: 0,
    };
  });

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = { x: 0, y: 0, inside: false };
  const view = { yaw: 0, pitch: 0, focus: 0, intro: 0 };
  let size = { width: 1, height: 1, ratio: 1 };
  let extent = 1; // so weit reicht die Ebene nach vorne und hinten
  let camera;
  let active = null;
  let frame = 0;
  let last = 0;

  const scaleOf = ({ height, glow }) => height * view.intro * (1 + (LIFT - 1) * glow);

  function project(x, y, z) {
    const m = camera;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [
      (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2) * size.width,
      ((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2) * size.height,
    ];
  }

  /** Oberste und unterste Bildzeile eines Bergs in der Spalte px. Rechnet mit der Ruhehöhe, damit nichts flackert. */
  function extentAt({ x, z, radius, height, heightAt }, px) {
    const m = camera;
    const column = (px / size.width) * 2 - 1;
    let [top, bottom] = [Infinity, -Infinity];
    for (let v = -1; v <= 1; v += 0.05) {
      const depth = z + v * radius;
      let y = 0;
      let across = 0;
      for (let step = 0; step < 3; step++) {
        const right = column * (m[7] * y + m[11] * depth + m[15]) - (m[4] * y + m[8] * depth + m[12]);
        across = right / (m[0] - column * m[3]);
        y = heightAt((across - x) / radius, v) * height;
      }
      if (y < 0.04 * height) continue;
      const row = project(across, y, depth)[1];
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
    }
    return { top, bottom };
  }

  /** Vorderster Berg unter dem Zeiger, sonst der nächste knapp darunter. */
  function pick() {
    if (!pointer.inside) return null;
    let near = null;
    let nearest = REACH;
    for (const mountain of [...mountains].sort((a, b) => b.z - a.z)) {
      const { top, bottom } = extentAt(mountain, pointer.x);
      if (pointer.y >= top && pointer.y <= bottom) return mountain;
      const distance = top - pointer.y - (mountain === active ? 6 : 0); // hält die Auswahl an der Grenze ruhig
      if (distance > -6 && distance < nearest) [near, nearest] = [mountain, distance];
    }
    return near;
  }

  function select(mountain) {
    if (mountain === active) return;
    active = mountain;
    if (mountain) link.href = `#${mountain.item.id}`;
    else link.removeAttribute("href");
  }

  function placeLabels() {
    for (const mountain of mountains) {
      const { label, x, z, glow } = mountain;
      const [left, top] = project(x, scaleOf(mountain), z);
      const half = label.offsetWidth / 2 + 12;
      const clampedLeft = Math.max(half, Math.min(size.width - half, left));
      const clampedTop = Math.max(label.offsetHeight + 4, top - 8);
      label.style.opacity = glow.toFixed(3);
      label.style.transform = `translate(${clampedLeft.toFixed(2)}px, ${(clampedTop + 8 * (1 - glow)).toFixed(2)}px) translate(-50%, -100%)`;
    }
  }

  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...ground, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(result);
    gl.uniformMatrix4fv(u.camera, false, camera);
    gl.uniform3fv(u.ground, ground);
    gl.uniform3fv(u.light, light);
    gl.uniform1f(u.extent, extent);
    gl.uniform1f(u.ratio, size.ratio);
    gl.uniform1f(u.density, Math.max(8, Math.min(14, size.height / 26)));

    const surface = (mesh, { x, z, radiusX, radiusZ, height, tint, glow, dim }) => {
      gl.uniform1i(u.plain, Number(mesh === plain));
      gl.uniform2f(u.place, x, z);
      gl.uniform2f(u.radius, radiusX, radiusZ);
      gl.uniform1f(u.height, height);
      gl.uniform3fv(u.tint, tint);
      gl.uniform1f(u.glow, glow);
      gl.uniform1f(u.dim, dim);
      gl.bindVertexArray(mesh);
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    };
    gl.depthMask(false); // Die Ebene liegt hinter allem und verdeckt keinen Fuß
    surface(plain, { x: 0, z: 0, radiusX: 30, radiusZ: extent, height: 0, tint: light, glow: 0, dim: 0 });
    gl.depthMask(true);
    for (const mountain of mountains) {
      const { mesh, x, z, radius, tint, glow } = mountain;
      surface(mesh, { x, z, radiusX: radius, radiusZ: radius, height: scaleOf(mountain), tint, glow, dim: view.focus * (1 - glow) });
    }
    gl.bindVertexArray(null);
  }

  function tick(now) {
    frame = 0;
    const seconds = Math.min((now - (last || now - 16)) / 1000, 0.05);
    last = now;
    let moving = false;
    // Nähert sich dem Ziel unabhängig von der Bildrate gleich schnell
    const approach = (object, key, target, speed) => {
      object[key] += (target - object[key]) * (calm.matches ? 1 : 1 - Math.exp(-speed * seconds));
      if (Math.abs(target - object[key]) < 0.0005) object[key] = target;
      else moving = true;
    };

    const tilt = pointer.inside && !calm.matches;
    approach(view, "yaw", tilt ? (pointer.x / size.width - 0.5) * -0.22 : 0, 4);
    approach(view, "pitch", tilt ? (pointer.y / size.height - 0.5) * 0.08 : 0, 4);
    approach(view, "intro", 1, 3.2);
    camera = cameraMatrix({
      aspect: size.width / size.height,
      yaw: view.yaw,
      pitch: PITCH + view.pitch,
      center: CENTER,
      zoom: ZOOM,
      raise: RAISE,
    });
    for (const mountain of mountains) {
      approach(mountain, "x", mountain.aim.x, 5);
      approach(mountain, "z", mountain.aim.z, 5);
    }

    select(pick());
    approach(view, "focus", active ? 1 : 0, 9);
    for (const mountain of mountains) approach(mountain, "glow", mountain === active ? 1 : 0, mountain === active ? 13 : 8);
    placeLabels();
    draw();

    if (moving) request();
    else last = 0;
  }

  function request() {
    frame ||= requestAnimationFrame(tick);
  }

  /** Von links nach rechts wie in der Liste, abwechselnd hinten und vorne, damit die Berge breit genug bleiben. */
  function arrange() {
    const order = [...list.children].map((item) => mountains.find((mountain) => mountain.item === item));
    const margin = Math.max(20, (size.width - 1152) / 2);
    const distance = (z) => FOCAL + CENTER * Math.sin(PITCH) - z * Math.cos(PITCH);
    const unit = (2 * distance(0)) / (ZOOM * FOCAL * size.height);
    const width = (size.width - 2 * margin) * unit;
    const rows = Math.max(1, Math.min(3, Math.ceil((1.1 * order.length) / width)));
    const front = ((rows - 1) / 2) * ROW_GAP;
    const usable = (width * distance(front)) / distance(0);
    let farthest = 0;
    spread(order.map(({ commits }) => commits)).forEach(({ center, share }, index) => {
      const mountain = order[index];
      mountain.radius = Math.min(share * usable * 0.72 * rows, 1.5);
      mountain.aim = { x: (center - 0.5) * usable, z: (index % rows) * ROW_GAP - front };
      farthest = Math.max(farthest, mountain.radius);
    });
    extent = front + farthest + 0.5;
  }

  function track(event) {
    const box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.inside = true;
    request();
  }
  const leave = () => {
    pointer.inside = false;
    request();
  };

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
  link.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && leave());
  document.addEventListener("pointerdown", (event) => !stage.contains(event.target) && leave());
  list.addEventListener("sorted", () => {
    arrange();
    request();
  });
  // Zurück aus dem Verlauf: nichts soll noch markiert sein
  addEventListener("pageshow", (event) => event.persisted && leave());

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2);
    size = { width: link.clientWidth, height: link.clientHeight, ratio };
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    arrange();
    for (const mountain of mountains) Object.assign(mountain, mountain.aim);
    request();
  }).observe(link);

  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    showStill(stage);
  });
  link.append(canvas);
}

/** Ohne WebGL: das Bild aus dem <noscript>. */
function showStill(stage) {
  stage.insertAdjacentHTML("afterbegin", stage.querySelector("noscript").textContent);
  stage.querySelector("a").remove();
  stage.querySelectorAll(".title").forEach((element) => element.remove());
}

/** Ist die Grafikkarte beim Laden gerade überlastet, scheitert der erste Versuch manchmal. */
function start(retries) {
  const stage = document.querySelector(".stage");
  try {
    createLandscape(stage, document.querySelector(".projects"));
  } catch (error) {
    if (retries > 0 && error.cause !== "missing") {
      setTimeout(start, 400, retries - 1);
      return;
    }
    console.warn("3D-Landschaft nicht verfügbar:", error.message);
    showStill(stage);
  }
}
start(2);
