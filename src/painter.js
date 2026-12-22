// WebGL 2: Kamera und Shader für die Landschaft im Kopf (landscape.js),
// dazu der Maler für die kleinen Verläufe in der Liste (charts.js).

export const PEAK = 0.62; // Höhe des höchsten Gipfels
export const FOV = 0.46;
export const FOCAL = 1 / Math.tan(FOV / 2);
export const MAX_TICKS = 12;

const SAMPLES = 640; // Punkte entlang einer Linie
const RIBS = 16; // Unterteilungen quer zum Gebirgszug

const SURFACE_VERTEX = `#version 300 es
layout(location = 0) in vec4 point; // x, quer, Höhe, Steigung
uniform mat4 camera;
uniform float z, scale, halfWidth, shift, halfDepth;
out vec3 normal;
out float across, rise, along;
void main() {
  along = point.x;
  float bell = exp(-5.0 * point.y * point.y);
  rise = point.z * bell;
  across = point.y;
  normal = vec3(-point.w * bell * scale / halfWidth, 1.0, rise * scale * 10.0 * point.y / halfDepth);
  gl_Position = camera * vec4(point.x * halfWidth + shift, rise * scale, z + point.y * halfDepth, 1.0);
}`;

const SURFACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 normal;
in float across, rise, along;
uniform float ticks[${MAX_TICKS}];
uniform vec3 ground, light;
uniform float glow, dim;
uniform bool paper;
out vec4 color;
const vec3 SUN = normalize(vec3(-0.55, 0.62, 0.56));
void main() {
  float slope = dot(normalize(normal), SUN) - SUN.y; // 0 auf ebener Fläche
  float height = smoothstep(0.0, 0.9, rise);
  vec3 shade = ground * (1.0 + slope * 1.1);
  shade = mix(shade, light, max(slope, 0.0) * 0.55 + height * 0.16);
  shade = mix(shade, ground, dim * 0.45);
  shade = mix(shade, light, glow * (0.1 + 0.5 * height + 0.35 * max(slope, 0.0)) * smoothstep(0.0, 0.06, rise));
  if (paper) {
    // Auf hellem Grund ist nichts heller als die Fläche: Farbe statt Licht, Schatten kräftiger
    float body = smoothstep(0.0, 0.12, rise) * 0.16 + height * 0.3;
    float shadow = max(-slope, 0.0) * 0.5 - max(slope, 0.0) * 0.12;
    shade = mix(ground, light, clamp(body + shadow, 0.0, 0.8) * smoothstep(-0.2, 0.0, across));
  }
  // Feine Rippen auf den Hängen, in der Ebene unsichtbar
  float rib = abs(fract(across * 4.0) - 0.5) * 2.0;
  float line = smoothstep(1.0 - 2.4 * fwidth(across * 4.0) * 2.0, 1.0, rib);
  shade = mix(shade, light, line * smoothstep(0.03, 0.3, rise) * (0.28 - 0.16 * dim + 0.25 * glow));
  // Monatsanfänge, laufen quer über Berg und Tal
  float width = fwidth(along);
  float month = 0.0;
  for (int i = 0; i < ${MAX_TICKS}; i++) month = max(month, 1.0 - smoothstep(0.4 * width, 1.3 * width, abs(along - ticks[i])));
  shade = mix(shade, light, month * 0.2);
  color = vec4(shade, 1.0);
}`;

const LINE_VERTEX = `#version 300 es
layout(location = 0) in vec3 before;
layout(location = 1) in vec3 point; // x, Höhe, Seite
layout(location = 2) in vec3 after;
uniform mat4 camera;
uniform vec2 resolution;
uniform float z, scale, halfWidth, shift, radius;
out float offset;
vec4 place(vec3 p) { return camera * vec4(p.x * halfWidth + shift, p.y * scale, z, 1.0); }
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

export function program(gl, vertex, fragment) {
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

/** Kamera als Spaltenmatrix. Der Punkt, um den sie kreist, liegt im Bild bei vanishX (-1 bis 1).
 * center: Höhe, auf die sie schaut. zoom: füllt den Rahmen aus. raise: hebt alles an. */
export function cameraMatrix({ aspect, vanishX = 0, yaw, pitch, center, zoom, raise }) {
  const f = FOCAL;
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  const [near, far] = [0.5, 20];
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  // Zeilen der Ansicht: rechts, oben, nach hinten
  const right = [cy, 0, -sy, 0];
  const up = [-sy * sp, cp, -cy * sp, -center * cp];
  const back = [sy * cp, sp, cy * cp, -center * sp - f];
  const matrix = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    matrix[column * 4] = ((zoom * f) / aspect) * right[column] - vanishX * back[column];
    matrix[column * 4 + 1] = zoom * f * up[column] - raise * back[column];
    matrix[column * 4 + 2] = a * back[column] + (column === 3 ? b : 0);
    matrix[column * 4 + 3] = -back[column];
  }
  return matrix;
}

export function createPainter(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL 2 fehlt");
  const surface = program(gl, SURFACE_VERTEX, SURFACE_FRAGMENT);
  const line = program(gl, LINE_VERTEX, LINE_FRAGMENT);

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

  /** Legt das Netz und die Kammlinie eines Verlaufs im Grafikspeicher an. */
  function createRidge(curve) {
    const xs = [-9];
    for (let i = 0; i <= SAMPLES; i++) xs.push((i / SAMPLES) * 2 - 1);
    xs.push(9);
    const heights = xs.map((x) => curve((x + 1) / 2) * PEAK);

    const mesh = [];
    const strip = [];
    xs.forEach((x, i) => {
      const [left, right] = [Math.max(i - 1, 0), Math.min(i + 1, xs.length - 1)];
      const slope = (heights[right] - heights[left]) / (xs[right] - xs[left]);
      for (let j = 0; j <= RIBS; j++) mesh.push(x, (j / RIBS) * 2 - 1, heights[i], slope);
      strip.push(x, heights[i], 1, x, heights[i], -1);
    });
    // Nachbarpunkte an den Enden, damit jeder Punkt eine Richtung hat
    const padded = [-10, 0, 1, -10, 0, -1, ...strip, 10, 0, 1, 10, 0, -1];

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
    return { xs, heights, meshArray, lineArray };
  }

  /**
   * rows von hinten nach vorne: { meshArray, lineArray, z, scale, glow, dim, strokes: [{ radius, alpha, soft }] }
   */
  function draw({ camera, ratio, halfWidth, shift, halfDepth, ticks, ground, light }, rows) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...ground, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.disable(gl.BLEND);
    gl.useProgram(surface.result);
    let u = surface.uniforms;
    gl.uniformMatrix4fv(u.camera, false, camera);
    gl.uniform1f(u.halfWidth, halfWidth);
    gl.uniform1f(u.shift, shift);
    gl.uniform1f(u.halfDepth, halfDepth);
    gl.uniform1fv(u["ticks[0]"], ticks);
    gl.uniform1i(u.paper, Number(ground[1] > light[1])); // Fläche heller als die Linie
    gl.uniform3fv(u.ground, ground);
    gl.uniform3fv(u.light, light);
    for (const row of rows) {
      gl.uniform1f(u.z, row.z);
      gl.uniform1f(u.scale, row.scale);
      gl.uniform1f(u.glow, row.glow);
      gl.uniform1f(u.dim, row.dim);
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
    gl.uniform1f(u.shift, shift);
    gl.uniform3fv(u.light, light);
    for (const row of rows) {
      gl.uniform1f(u.z, row.z);
      gl.uniform1f(u.scale, row.scale);
      gl.bindVertexArray(row.lineArray);
      for (const { radius, alpha, soft } of row.strokes) {
        gl.uniform1f(u.radius, radius * ratio);
        gl.uniform1f(u.alpha, alpha);
        gl.uniform1f(u.soft, soft);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, columns * 2);
      }
    }
    gl.depthMask(true); // sonst löscht das nächste Bild die Tiefe nicht
    gl.bindVertexArray(null);
  }

  return { createRidge, draw };
}

/** Aufgelöste Farbe einer CSS-Eigenschaft als Anteile von Rot, Grün und Blau. */
export function readColor(element, property) {
  return getComputedStyle(element)[property].match(/[\d.]+/g).slice(0, 3).map((value) => value / 255);
}
