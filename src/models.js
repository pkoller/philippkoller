// Drehbare 3D-Modelle in der Projektliste: das Wandbild und die Wirbelsäule im Viewer.
// Die Maus dreht das Modell, ohne Maus bewegt es sich langsam von selbst.
// Die Modelldateien schreibt scripts/export-models.js. Gezeichnet wird nur, solange man sie sieht.

import { FOCAL, cameraMatrix, createShadowMap, program, readColor, sunMatrix } from "./webgl.js";

const SHADOW_SIZE = 1024;
const TURN = Math.PI * 2;

// center: Höhe, auf die die Kamera schaut
// size: halbe Breite, Höhe und halbe Tiefe des Kastens, in dem das Modell steht
// mouse: Blickwinkel zur Mausposition (0 bis 1), idle: Blickwinkel nach so vielen Sekunden ohne Maus
const SCENES = {
  "wall-art": {
    size: [1.3, 1.1, 0.3],
    sun: [-0.5, 0.57, 0.65],
    zoom: 1.24,
    center: 0.54,
    surface: 1, // Wand dahinter
    smooth: false,
    mouse: (x, y) => ({ yaw: (0.5 - x) * TURN, pitch: (y - 0.5) * 1.1 }), // in der Mitte von vorne, am Rand von hinten
    idle: (seconds) => ({ yaw: 0.72 * Math.sin(seconds / 1.3), pitch: -0.12 + 0.2 * Math.cos(seconds / 1.3) }),
    returns: true, // dreht sich ohne Maus zurück nach vorne
  },
  viewer: {
    size: [1.2, 1.5, 1.2],
    sun: [-0.45, 0.75, 0.6],
    zoom: 0.88,
    center: 0.64,
    surface: 2, // Raster darunter
    smooth: true,
    mouse: (x, y) => ({ yaw: (0.5 - x) * TURN, pitch: 0.05 + y * 0.9 }),
    idle: (seconds) => ({ yaw: (seconds / 9) * TURN, pitch: 0.38 }),
  },
};

const VERTEX = `#version 300 es
layout(location = 0) in vec3 point;
layout(location = 1) in float index;
layout(location = 2) in vec3 direction;
uniform mat4 camera, sunView;
uniform vec3 palette[8];
uniform float scale;
out vec3 world, shadowSpot, paint, normal;
void main() {
  world = point * scale;
  paint = palette[int(index)];
  normal = direction;
  shadowSpot = (sunView * vec4(world, 1.0)).xyz * 0.5 + 0.5;
  gl_Position = camera * vec4(world, 1.0);
}`;

const SHADOW_FRAGMENT = `#version 300 es
void main() {}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world, shadowSpot, paint, normal;
uniform sampler2DShadow shadows;
uniform vec3 sun, eye, ground;
uniform int surface; // 0 Modell, 1 Wand, 2 Raster
uniform bool smoothly;
uniform float facing; // 1 = Blick auf die Wand, 0 = an ihr entlang oder von hinten
out vec4 color;

void main() {
  float open = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 shift = vec2(i % 3 - 1, i / 3 - 1) / ${SHADOW_SIZE}.0;
    open += texture(shadows, vec3(shadowSpot.xy + shift, shadowSpot.z - 0.006)) / 9.0;
  }
  if (surface == 1) {
    color = vec4(ground * mix(1.0 - 0.22 * facing, 1.0, open), 1);
    return;
  }
  if (surface == 2) {
    vec2 cells = world.xz * 6.0;
    vec2 width = fwidth(cells);
    vec2 lines = 1.0 - smoothstep(width * 0.2, width * 1.2, abs(fract(cells - 0.5) - 0.5));
    float inside = step(max(abs(world.x), abs(world.z)), 1.51);
    color = vec4(ground * (1.0 - 0.15 * inside * max(lines.x, lines.y)) * mix(0.9, 1.0, open), 1);
    return;
  }
  vec3 view = normalize(eye - world);
  vec3 n = normalize(smoothly ? normal : cross(dFdx(world), dFdy(world)));
  if (dot(n, view) < 0.0) n = -n;
  float direct = max(dot(n, sun), 0.0) * open;
  float back = smoothly ? 0.0 : step(n.z, -0.5); // dorthin scheint keine Sonne
  float deep = smoothly || back > 0.0 ? 1.0 : mix(0.45, 1.0, smoothstep(0.0, 0.16, world.z)); // zwischen den Zacken kommt weniger Licht an
  float front = dot(n, view);
  float sky = smoothly ? 0.1 + 0.1 * n.y + 0.42 * front * front : (0.34 + 0.14 * n.y + 0.12 * front + 0.3 * back * front * front) * deep;
  float shine = pow(max(dot(n, normalize(sun + view)), 0.0), 24.0) * open;
  vec3 lit = pow(paint, vec3(2.2)) * (sky + (smoothly ? 0.75 : 1.15) * direct) + 0.05 * shine;
  color = vec4(pow(min(lit, 1.0), vec3(1.0 / 2.2)), 1);
}`;

/** Weiche Richtungen der Oberfläche, gemittelt aus den angrenzenden Dreiecken. */
function normalsOf(points, indices) {
  const normals = new Float32Array((points.length / 4) * 3);
  const at = (i, axis) => points[i * 4 + axis] / 10000;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.subarray(i, i + 3);
    const [u, v] = [b, c].map((corner) => [0, 1, 2].map((axis) => at(corner, axis) - at(a, axis)));
    const across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const corner of [a, b, c]) across.forEach((value, axis) => (normals[corner * 3 + axis] += value));
  }
  return normals;
}

function start(canvas, file) {
  const settings = SCENES[canvas.dataset.live];
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL 2 fehlt");
  const scene = program(gl, VERTEX, FRAGMENT);
  const casting = program(gl, VERTEX, SHADOW_FRAGMENT);
  const shadows = createShadowMap(gl, SHADOW_SIZE);

  const [colors, pointCount, indexCount] = new Uint32Array(file, 0, 3);
  const palette = new Float32Array(8 * 3);
  new Uint8Array(file, 12, colors * 4).forEach((value, i) => {
    if (i % 4 < 3) palette[Math.floor(i / 4) * 3 + (i % 4)] = value / 255;
  });
  const points = new Int16Array(file, 12 + colors * 4, pointCount * 4);
  const indices = new Uint16Array(file, 12 + colors * 4 + pointCount * 8, indexCount);

  function createMesh(points, indices, normals) {
    const mesh = gl.createVertexArray();
    const upload = (target, data) => {
      gl.bindBuffer(target, gl.createBuffer());
      gl.bufferData(target, data, gl.STATIC_DRAW);
    };
    gl.bindVertexArray(mesh);
    upload(gl.ARRAY_BUFFER, points);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.SHORT, false, 8, 6);
    if (normals) {
      upload(gl.ARRAY_BUFFER, normals);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
    }
    upload(gl.ELEMENT_ARRAY_BUFFER, indices);
    return () => {
      gl.bindVertexArray(mesh);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    };
  }
  const drawModel = createMesh(points, indices, settings.smooth && normalsOf(points, indices));
  const plane = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => (settings.surface === 1 ? [a, b, 0, 0] : [a, 0, b, 0]));
  const drawSurface = createMesh(new Int16Array(plane), new Uint16Array([0, 1, 2, 1, 3, 2]));

  const ground = readColor(canvas, "backgroundColor");
  const sun = settings.sun.map((part) => part / Math.hypot(...settings.sun));
  const sunView = sunMatrix(sun, settings.size);
  gl.enable(gl.DEPTH_TEST);
  // Modell und Sonne stehen still, nur der Blick wandert: Ein einziger Schatten reicht
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadows.target);
  gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(casting.result);
  gl.uniformMatrix4fv(casting.uniforms.camera, false, sunView);
  gl.uniform1f(casting.uniforms.scale, 0.0001);
  drawModel();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const shot = canvas.closest(".shot");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const { center } = settings;
  const view = settings.idle(0.8);
  let mouse = null;
  let seconds = 0.8; // Zeit ohne Maus
  let visible = false;
  let frame = 0;
  let last = 0;

  function draw() {
    const { yaw, pitch } = view;
    const u = scene.uniforms;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...ground, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(scene.result);
    gl.uniformMatrix4fv(u.camera, false, cameraMatrix({ aspect: canvas.width / canvas.height, yaw, pitch, center, zoom: settings.zoom, raise: 0 }));
    gl.uniformMatrix4fv(u.sunView, false, sunView);
    gl.uniform3fv(u["palette[0]"], palette);
    gl.uniform3fv(u.ground, ground);
    gl.uniform3fv(u.sun, sun);
    gl.uniform3f(u.eye, FOCAL * Math.sin(yaw) * Math.cos(pitch), center + FOCAL * Math.sin(pitch), FOCAL * Math.cos(yaw) * Math.cos(pitch));
    gl.uniform1i(u.shadows, shadows.unit);
    gl.uniform1i(u.smoothly, settings.smooth);
    gl.uniform1i(u.surface, settings.surface);
    gl.uniform1f(u.scale, settings.surface === 1 ? 12 : 1.52);
    const facing = Math.cos(yaw) * Math.cos(pitch);
    gl.uniform1f(u.facing, Math.max(0, Math.min(1, facing * 4)));
    if (settings.surface !== 1 || facing > 0) drawSurface(); // von hinten verdeckt die Wand nichts
    gl.uniform1i(u.surface, 0);
    gl.uniform1f(u.scale, 0.0001);
    drawModel();
  }

  function tick(now) {
    frame = 0;
    const passed = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!calm.matches) {
      if (!mouse) seconds += passed;
      const aim = mouse ?? settings.idle(seconds);
      const ease = 1 - Math.exp((mouse ? -8 : -4) * passed);
      // Auf dem kürzesten Weg, auch über eine volle Drehung hinweg
      const rest = aim.yaw - view.yaw;
      view.yaw += (rest - TURN * Math.round(rest / TURN)) * ease;
      view.pitch += (aim.pitch - view.pitch) * ease;
    }
    draw();
    if (visible && !calm.matches) request();
    else last = 0;
  }
  function request() {
    frame ||= requestAnimationFrame(tick);
  }

  shot.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = shot.getBoundingClientRect();
    mouse = settings.mouse((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  });
  shot.addEventListener("pointerleave", () => {
    mouse = null;
    if (settings.returns) seconds = 0;
  });
  calm.addEventListener("change", request);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
  }).observe(canvas);
  new ResizeObserver(() => {
    canvas.width = canvas.clientWidth * 2;
    canvas.height = canvas.clientHeight * 2;
    draw();
  }).observe(canvas);
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    canvas.remove(); // darunter liegt das Standbild
  });
}

// Lädt ein Modell erst, wenn man in seine Nähe scrollt
const observer = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    observer.unobserve(target);
    fetch(target.dataset.model)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status))))
      .then((file) => start(target, file))
      .catch((error) => {
        console.warn("3D-Modell nicht verfügbar:", error.message);
        target.remove();
      });
  }
}, { rootMargin: "200px" });
document.querySelectorAll("canvas[data-model]").forEach((canvas) => observer.observe(canvas));
