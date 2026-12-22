// 3D-Landschaft im Kopf der Startseite: jedes Projekt ein Berg, in der Reihenfolge der Liste.
// Beim Überfahren erscheint der Name über dem Gipfel, ein Klick scrollt zum Projekt in der Liste.
// Gezeichnet wird nur, solange sich etwas bewegt.
// Dieselbe Landschaft läuft klein noch einmal als Vorschau des Portfolios in der Projektliste.

import { colorOf, createShape, noise, spread } from "./mountains.js";
import { FOCAL, cameraMatrix, program, readColor, sunMatrix } from "./webgl.js";

const CELLS = 128; // Unterteilungen pro Berg und Richtung, bei vielen Projekten weniger
const SMALL_CELLS = 64; // in der Vorschau
const HEIGHT = 1.12; // Höhe bei Komplexität 100
const LIFT = 1.1; // so viel höher wird der gewählte Berg
const ROW_GAP = 0.8; // Abstand der Reihen in die Tiefe
const PITCH = 0.42;
const CENTER = 0.4; // Höhe, auf die die Kamera schaut
const ZOOM = 1.13;
const RAISE = 0.02; // rückt alles nach oben, knapp unter die Kopfleiste
const SUN = [-0.62, 0.6, 0.5].map((part, _, all) => part / Math.hypot(...all));
const SHADOW_SIZE = 1024;
const GRAIN_SIZE = 256;
const REACH = 40; // so weit (px) darf der Zeiger über einem Berg sein

const VERTEX = `#version 300 es
layout(location = 0) in vec2 point; // -1 bis 1
layout(location = 1) in vec3 relief; // Höhe und Steigung in beide Richtungen
uniform mat4 camera, sunView;
uniform vec2 place, radius;
uniform float height;
out vec3 normal, world, shadowSpot;
out vec2 local;
out float rise;
void main() {
  rise = relief.x;
  local = point * radius;
  world = vec3(place.x + local.x, rise * height, place.y + local.y);
  normal = vec3(-relief.y * height / radius.x, 1.0, -relief.z * height / radius.y);
  shadowSpot = (sunView * vec4(world, 1.0)).xyz * 0.5 + 0.5;
  gl_Position = camera * vec4(world, 1.0);
}`;

const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
in float rise;
void main() {
  if (rise < 0.002) discard;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 normal, world, shadowSpot;
in vec2 local;
in float rise;
uniform sampler2DShadow shadows;
uniform sampler2D grain; // Körnung, dazu ihre Steigung in beide Richtungen
uniform vec3 ground, light, tint, sun;
uniform float density, extent, ratio, glow, dim, seed;
uniform bool plain;
out vec4 color;

float sunlit() {
  float bias = 0.004;
  vec2 pixel = vec2(1.3 / ${SHADOW_SIZE}.0);
  vec3 spot = vec3(shadowSpot.xy, shadowSpot.z - bias);
  return 0.25 * (texture(shadows, spot + vec3(-pixel.x, -0.4 * pixel.y, 0)) + texture(shadows, spot + vec3(0.4 * pixel.x, -pixel.y, 0))
    + texture(shadows, spot + vec3(pixel.x, 0.4 * pixel.y, 0)) + texture(shadows, spot + vec3(-0.4 * pixel.x, pixel.y, 0)));
}

void main() {
  if (!plain && rise < 0.002) discard; // dort liegt die Ebene
  float body = smoothstep(0.0, 0.16, rise);
  float fade = 1.0 - smoothstep(0.45, 1.0, abs(world.z) / extent);

  // Raues Gestein: feine Körnung verbiegt die Flächen
  vec3 rock = texture(grain, vec2(local.x, local.y - world.y * 0.8) + seed).rgb;
  float rough = rock.r;
  vec3 smoothly = normalize(normal);
  vec3 n = normalize(smoothly - vec3(rock.g - 0.5, 0.0, rock.b - 0.5) * 0.9 * body);
  float open = sunlit();
  float direct = max(dot(n, sun), 0.0) * open;

  // Steile Hänge zeigen grauen Fels, flache behalten die volle Farbe
  float steep = smoothstep(0.62, 0.3, smoothly.y);
  vec3 stone = mix(tint, vec3(dot(tint, vec3(0.3, 0.55, 0.15))), 0.45 * steep) * (0.5 + 0.62 * rough);
  // Schnee ab einer festen Höhe, auf schroffen Stellen weniger
  float snow = smoothstep(0.0, 0.07, world.y / ${HEIGHT.toFixed(2)} - 0.6 + (rough - 0.5) * 0.22 - 0.05 * steep);
  stone = mix(stone, vec3(0.95, 0.98, 1.0), snow);

  float bright = 0.1 + 0.14 * n.y + 1.05 * direct + 0.2 * glow;
  vec3 shade = mix(ground * 0.6, stone, min(bright, 1.05));
  shade = mix(ground * mix(0.74, 1.0, open), shade, body);

  // Höhenzüge: Linien quer durch die Landschaft, laufen über Berg und Ebene durch
  float across = world.z * density;
  float width = fwidth(across);
  float line = 1.0 - smoothstep(0.35 * ratio, 1.05 * ratio, abs(fract(across - 0.5) - 0.5) / width);
  line *= 1.0 - smoothstep(0.35, 0.7, width);
  vec3 stroke = mix(light, mix(tint, vec3(1.0), 0.25 + 0.4 * glow), body);
  shade = mix(shade, stroke, line * mix(0.17 * fade, (0.24 + 0.4 * glow) * (1.0 - 0.8 * snow), body));

  // Dunst sammelt sich in den Tälern, hinten wird die Luft dichter
  float mist = (1.0 - smoothstep(0.0, 0.34, world.y)) * smoothstep(0.3, 0.75, texture(grain, world.xz * 0.08 + 0.3).r) * fade;
  shade = mix(shade, mix(ground, light, 0.34), mist * 0.5);
  shade = mix(shade, mix(ground, light, 0.1), 0.22 * body * smoothstep(0.1, -1.0, world.z));
  color = vec4(mix(shade, ground, dim * 0.5 * body), 1.0);
}`;

/** Höhen und Steigungen eines Bergs auf dem Gitter. */
function createRelief(name, cells) {
  const shape = createShape(name);
  const size = cells + 1;
  const heights = new Float32Array(size * size);
  const at = (i) => (i / cells) * 2 - 1;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) heights[j * size + i] = shape(at(i), at(j));
  const data = new Float32Array(size * size * 3);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const l = Math.max(i - 1, 0);
      const r = Math.min(i + 1, cells);
      const b = Math.max(j - 1, 0);
      const f = Math.min(j + 1, cells);
      const spot = j * size + i;
      data[spot * 3] = heights[spot];
      data[spot * 3 + 1] = ((heights[j * size + r] - heights[j * size + l]) / (r - l)) * (cells / 2);
      data[spot * 3 + 2] = ((heights[f * size + i] - heights[b * size + i]) / (f - b)) * (cells / 2);
    }
  }
  const nearest = (value) => Math.round(((value + 1) / 2) * cells);
  return { data, heightAt: (u, v) => (Math.abs(u) > 1 || Math.abs(v) > 1 ? 0 : heights[nearest(v) * size + nearest(u)]) };
}

let grain;

/** Körnung des Gesteins als nahtlose Kachel. Einmal gerechnet statt für jeden Bildpunkt neu. */
function createGrain() {
  if (grain) return grain;
  const values = new Float32Array(GRAIN_SIZE * GRAIN_SIZE);
  for (const [fields, share] of [[16, 0.5], [32, 0.28], [64, 0.22]]) {
    for (let y = 0; y < GRAIN_SIZE; y++) {
      for (let x = 0; x < GRAIN_SIZE; x++) values[y * GRAIN_SIZE + x] += share * noise((x / GRAIN_SIZE) * fields, (y / GRAIN_SIZE) * fields, fields, fields);
    }
  }
  const pixels = new Uint8Array(GRAIN_SIZE * GRAIN_SIZE * 4);
  const at = (x, y) => values[((y + GRAIN_SIZE) % GRAIN_SIZE) * GRAIN_SIZE + ((x + GRAIN_SIZE) % GRAIN_SIZE)];
  for (let y = 0; y < GRAIN_SIZE; y++) {
    for (let x = 0; x < GRAIN_SIZE; x++) {
      const slopes = [at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1)];
      pixels.set([at(x, y) * 255, ...slopes.map((slope) => Math.max(0, Math.min(255, 127.5 + slope * 640))), 255], (y * GRAIN_SIZE + x) * 4);
    }
  }
  return (grain = pixels);
}

/** stage: Rahmen für die Namen. link: Fläche, auf der gezeichnet wird. small: Vorschau in der Liste, dort führt der Klick wie bei jedem Bild zum Projekt. */
function createLandscape(stage, link, { small = false } = {}) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL 2 fehlt", { cause: "missing" });
  const scene = program(gl, VERTEX, FRAGMENT);
  const casting = program(gl, VERTEX, SHADOW_FRAGMENT);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GRAIN_SIZE, GRAIN_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, createGrain());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE1);
  const shadowMap = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const ground = readColor(header, "backgroundColor");
  const light = readColor(header, "color");

  const cells = small ? SMALL_CELLS : list.children.length > 12 ? CELLS * 0.75 : CELLS;
  const points = [];
  const triangles = [];
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      points.push((i / cells) * 2 - 1, (j / cells) * 2 - 1);
      if (i === cells || j === cells) continue;
      const corner = j * (cells + 1) + i;
      triangles.push(corner, corner + 1, corner + cells + 1, corner + 1, corner + cells + 2, corner + cells + 1);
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

  const plain = createMesh(new Float32Array((cells + 1) ** 2 * 3));
  const mountains = [...list.children].map((item, index) => {
    const { complexity, commits, fresh } = item.dataset;
    const { data, heightAt } = createRelief(item.id, cells);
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
      seed: index * 0.37, // jeder Berg hat sein eigenes Gestein
      radius: 1,
      x: 0,
      z: 0,
      aim: { x: 0, z: 0 },
      glow: 0,
    };
  });

  const [zoom, raise] = small ? [1, 0.07] : [ZOOM, RAISE]; // in der Vorschau fehlt die Legende darunter, alles soll ins Bild passen
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const touch = matchMedia("(hover: none)");
  const pointer = { x: 0, y: 0, inside: false };
  const view = { yaw: 0, pitch: 0, focus: 0, intro: 0 };
  let size = { width: 1, height: 1, ratio: 1 };
  let extent = 1; // so weit reicht die Ebene nach vorne und hinten
  let halfWidth = 1; // so weit reichen die Berge zur Seite
  let sunView;
  let shadowsOf = ""; // Stand, für den die Schatten gerechnet sind
  let camera;
  let active = null;
  let visible = !small;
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
    let nearest = small ? REACH / 3 : REACH;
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
    if (small) return;
    if (mountain) link.href = `#${mountain.item.id}`;
    else link.removeAttribute("href");
  }

  function placeLabels() {
    for (const mountain of mountains) {
      const { label, x, z, glow } = mountain;
      const [summit, top] = project(x, scaleOf(mountain), z);
      const half = label.offsetWidth / 2 + 12;
      const clampedTop = Math.max(label.offsetHeight + 4, top - 8);
      // Reicht der Platz über dem Gipfel nicht, rückt der Name daneben. Gerechnet mit der vollen Höhe, damit er nicht wandert.
      const missing = label.offsetHeight + 4 - (project(x, mountain.height * LIFT, z)[1] - 8);
      const aside = missing > 0 ? half + 0.6 * missing : 0;
      const left = summit + aside + half > size.width ? summit - aside : summit + aside;
      const clampedLeft = Math.max(half, Math.min(size.width - half, left));
      label.style.opacity = glow.toFixed(3);
      label.style.transform = `translate(${clampedLeft.toFixed(2)}px, ${(clampedTop + 8 * (1 - glow)).toFixed(2)}px) translate(-50%, -100%)`;
    }
  }

  function draw() {
    const surface = (u, mesh, { x, z, radiusX, radiusZ, height }) => {
      gl.uniform2f(u.place, x, z);
      gl.uniform2f(u.radius, radiusX, radiusZ);
      gl.uniform1f(u.height, height);
      gl.bindVertexArray(mesh);
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    };
    const shapeOf = (mountain) => ({ ...mountain, radiusX: mountain.radius, radiusZ: mountain.radius, height: scaleOf(mountain) });
    gl.enable(gl.DEPTH_TEST);

    // Erst aus Sicht der Sonne: Was sie nicht sieht, liegt im Schatten.
    // Kippt nur die Kamera, bleiben die Schatten gleich.
    const state = [halfWidth, extent, view.intro, ...mountains.flatMap(({ x, z }) => [x, z])].join();
    if (state !== shadowsOf) {
      shadowsOf = state;
      sunView = sunMatrix(SUN, [halfWidth, HEIGHT, extent]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(casting.result);
      gl.uniformMatrix4fv(casting.uniforms.camera, false, sunView);
      for (const mountain of mountains) surface(casting.uniforms, mountain.mesh, { ...shapeOf(mountain), height: mountain.height * view.intro });
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...ground, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = scene.uniforms;
    gl.useProgram(scene.result);
    gl.uniformMatrix4fv(u.camera, false, camera);
    gl.uniformMatrix4fv(u.sunView, false, sunView);
    gl.uniform1i(u.grain, 0);
    gl.uniform1i(u.shadows, 1);
    gl.uniform3fv(u.sun, SUN);
    gl.uniform3fv(u.ground, ground);
    gl.uniform3fv(u.light, light);
    gl.uniform1f(u.extent, extent);
    gl.uniform1f(u.ratio, size.ratio);
    gl.uniform1f(u.density, Math.max(8, Math.min(14, size.height / 26)));
    const paint = ({ tint, seed, glow, dim }) => {
      gl.uniform3fv(u.tint, tint);
      gl.uniform1f(u.seed, seed);
      gl.uniform1f(u.glow, glow);
      gl.uniform1f(u.dim, dim);
    };
    gl.depthMask(false); // Die Ebene liegt hinter allem und verdeckt keinen Fuß
    gl.uniform1i(u.plain, 1);
    paint({ tint: light, seed: 0, glow: 0, dim: 0 });
    surface(u, plain, { x: 0, z: 0, radiusX: 30, radiusZ: extent, height: 0 });
    gl.depthMask(true);
    gl.uniform1i(u.plain, 0);
    for (const mountain of mountains) {
      paint({ ...mountain, dim: view.focus * (1 - mountain.glow) });
      surface(u, mountain.mesh, shapeOf(mountain));
    }
    gl.bindVertexArray(null);
  }

  function tick(now) {
    frame = 0;
    const seconds = Math.min((now - (last || now - 16)) / 1000, 0.05);
    last = now;
    // Die Vorschau zeigt am Handy von selbst, was sonst die Maus macht: hin über die Berge und zurück
    const tours = small && visible && touch.matches && !calm.matches;
    if (tours) Object.assign(pointer, { x: size.width * (0.5 - 0.42 * Math.cos(now / 2200)), y: size.height * 0.62, inside: true, hovers: true });
    let moving = tours;
    // Nähert sich dem Ziel unabhängig von der Bildrate gleich schnell
    const approach = (object, key, target, speed) => {
      object[key] += (target - object[key]) * (calm.matches ? 1 : 1 - Math.exp(-speed * seconds));
      if (Math.abs(target - object[key]) < 0.0005) object[key] = target;
      else moving = true;
    };

    // Nach einem Tipp kippt nichts, sonst läge der Finger plötzlich über dem Nachbarberg
    const tilt = pointer.inside && pointer.hovers && !calm.matches;
    approach(view, "yaw", tilt ? (pointer.x / size.width - 0.5) * -0.22 : 0, 4);
    approach(view, "pitch", tilt ? (pointer.y / size.height - 0.5) * 0.08 : 0, 4);
    approach(view, "intro", 1, 3.2);
    camera = cameraMatrix({
      aspect: size.width / size.height,
      yaw: view.yaw,
      pitch: PITCH + view.pitch,
      center: CENTER,
      zoom,
      raise,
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
    const margin = small ? 0.04 * size.width : Math.max(20, (size.width - 1152) / 2);
    const distance = (z) => FOCAL + CENTER * Math.sin(PITCH) - z * Math.cos(PITCH);
    const unit = (2 * distance(0)) / (zoom * FOCAL * size.height);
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
    halfWidth = usable / 2 + farthest;
  }

  function track(event) {
    const box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.inside = true;
    pointer.hovers = event.pointerType === "mouse";
    request();
  }
  const leave = () => {
    pointer.inside = false;
    request();
  };

  link.addEventListener("pointermove", track);
  if (small) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) request();
    }).observe(link);
  } else {
    link.addEventListener("pointerdown", (event) => {
      track(event);
      select(pick()); // am Handy gibt es vor dem Tipp kein Überfahren
    });
    link.addEventListener("click", (event) => {
      if (!active || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      active.item.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
    });
  }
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
    const ratio = small ? 2 : Math.min(devicePixelRatio, 2);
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
  link.prepend(canvas); // die Namen liegen darüber
}

/** Ohne WebGL: das Bild aus dem <noscript>, in der Vorschau das Bild darunter. */
function showStill(stage) {
  if (stage !== header) {
    stage.remove();
    return;
  }
  stage.insertAdjacentHTML("afterbegin", stage.querySelector("noscript").textContent);
  stage.querySelector("a").remove();
  stage.querySelectorAll(".title").forEach((element) => element.remove());
}

/** Ist die Grafikkarte beim Laden gerade überlastet, scheitert der erste Versuch manchmal. */
function start(retries, ...landscape) {
  try {
    createLandscape(...landscape);
  } catch (error) {
    if (retries > 0 && error.cause !== "missing") {
      setTimeout(start, 400, retries - 1, ...landscape);
      return;
    }
    console.warn("3D-Landschaft nicht verfügbar:", error.message);
    showStill(landscape[0]);
  }
}

const header = document.querySelector(".stage");
const list = document.querySelector(".projects");
start(2, header, header.querySelector("a"));

// Die Vorschau entsteht erst, wenn man in ihre Nähe scrollt
const preview = document.querySelector('[data-live="landscape"]');
if (preview) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    start(2, preview, preview, { small: true });
  }, { rootMargin: "150px" });
  observer.observe(preview);
}
