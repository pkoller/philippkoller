// Kleine Helfer für WebGL 2, verwendet von landscape.js und models.js.

const FOV = 0.46;
export const FOCAL = 1 / Math.tan(FOV / 2);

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

/** Blick der Sonne auf einen Kasten (halbe Breite, Höhe, halbe Tiefe), für die Schatten. */
export function sunMatrix(sun, [x, y, z]) {
  const length = (v) => Math.hypot(...v);
  const unit = (v) => v.map((part) => part / length(v));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const right = unit(cross([0, 1, 0], sun));
  const axes = [right, cross(sun, right), sun.map((part) => -part)];
  const corners = [-x, x].flatMap((a) => [0, y].flatMap((b) => [-z, z].map((c) => [a, b, c])));
  const matrix = new Float32Array(16);
  axes.forEach((axis, row) => {
    const values = corners.map((corner) => corner.reduce((sum, part, i) => sum + part * axis[i], 0));
    const [low, high] = [Math.min(...values), Math.max(...values)];
    axis.forEach((part, column) => (matrix[column * 4 + row] = (2 * part) / (high - low)));
    matrix[12 + row] = -(high + low) / (high - low);
  });
  matrix[15] = 1;
  return matrix;
}

/** Leere Schattenkarte in Textureinheit 1. Einheit 0 bleibt frei für eigene Texturen. */
export function createShadowMap(gl, size) {
  const unit = 1;
  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { target, unit };
}

/** Aufgelöste Farbe einer CSS-Eigenschaft als Anteile von Rot, Grün und Blau. */
export function readColor(element, property) {
  return getComputedStyle(element)[property].match(/[\d.]+/g).slice(0, 3).map((value) => value / 255);
}
