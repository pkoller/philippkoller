// Schreibt die 3D-Modelle für die drehbaren Vorschauen nach src/shots, klein genug für die Projektliste.
// Nur nötig, wenn sich die Vorlagen ändern: erst npm run build (holt die Repos), dann
//   node scripts/export-models.js
//
// Aufbau einer Datei: Anzahl Farben, Punkte und Indizes (Uint32), Farben (RGBA),
// Punkte (Int16: x, y, z, Nummer der Farbe), Indizes (Uint16).
// Boden bei y = 0, halbe Breite = 10000.

import { readFile, writeFile } from "node:fs/promises";

const repos = new URL("../.cache/repos/", import.meta.url);
const WIDTH = 10000;

async function save(name, colors, points, indices) {
  const count = points.length / 4;
  if (count > 65535) throw new Error(`${name}: zu viele Punkte für 16-Bit-Indizes`);
  const rgba = colors.flatMap((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(255));
  const parts = [new Uint32Array([colors.length, count, indices.length]), new Uint8Array(rgba), new Int16Array(points.map(Math.round)), new Uint16Array(indices)];
  const data = Buffer.concat(parts.map((part) => Buffer.from(part.buffer)));
  await writeFile(new URL(`../src/shots/${name}`, import.meta.url), data);
  console.log(`${name}: ${count} Punkte, ${indices.length / 3} Dreiecke, ${Math.round(data.length / 1000)} KB`);
}

/** Das Muster „Big Autumn Circles“, gerechnet mit dem Code des Wall Art Generators. */
async function wallArt() {
  const source = new URL("gen_wallArt/src/", repos);
  const { DEFAULTS, buildLayout } = await import(new URL("layout.js", source));
  const { PRESETS } = await import(new URL("presets.js", source));
  const { pieceMesh } = await import(new URL("geometry.js", source));
  const settings = { ...structuredClone(DEFAULTS), ...structuredClone(PRESETS["Big Autumn circle"]) };
  const pieces = buildLayout(settings, null, {}).pieces.map((piece) => ({ piece, ...pieceMesh(settings, piece) }));
  const all = pieces.flatMap(({ piece, verts }) => verts.map(([x, y]) => [Math.abs(x + piece.x), y + piece.y]));
  const scale = WIDTH / all.reduce((most, [x]) => Math.max(most, x), 0);
  const bottom = all.reduce((least, [, y]) => Math.min(least, y), Infinity);
  const points = [];
  const indices = [];
  for (const { piece, verts, tris } of pieces) {
    const first = points.length / 4;
    for (const [x, y, z] of verts) points.push((x + piece.x) * scale, (y + piece.y - bottom) * scale, z * scale, piece.color);
    // Die Rückseite an der Wand sieht niemand
    for (const triangle of tris) if (triangle.some((i) => verts[i][2] > 0.01)) indices.push(...triangle.map((i) => i + first));
  }
  await save("wall-art-generator.bin", settings.palette, points, indices);
}

/** Vereinfacht ein STL: Alle Punkte in einem Würfel des Rasters werden zu einem. */
async function spine(steps) {
  const file = await readFile(new URL("KnochenWerk/homepage/models/spine.stl", repos));
  const corners = [];
  for (let i = 0; i < file.readUInt32LE(80) * 3; i++) {
    const at = 84 + Math.floor(i / 3) * 50 + 12 + (i % 3) * 12;
    const [x, y, z] = [0, 4, 8].map((shift) => file.readFloatLE(at + shift));
    corners.push([x, z, -y]); // im STL zeigt z nach oben
  }
  const low = [0, 1, 2].map((axis) => corners.reduce((least, corner) => Math.min(least, corner[axis]), Infinity));
  const high = [0, 1, 2].map((axis) => corners.reduce((most, corner) => Math.max(most, corner[axis]), -Infinity));
  const origin = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];
  const half = Math.max(high[0] - low[0], high[2] - low[2]) / 2;
  const cell = (2 * half) / steps;

  const groups = new Map();
  const groupOf = corners.map((corner) => {
    const key = corner.map((value, axis) => Math.floor((value - low[axis]) / cell)).join();
    if (!groups.has(key)) groups.set(key, { index: groups.size, sum: [0, 0, 0], count: 0 });
    const group = groups.get(key);
    corner.forEach((value, axis) => (group.sum[axis] += value));
    group.count++;
    return group.index;
  });
  const points = [...groups.values()].flatMap(({ sum, count }) => [...sum.map((value, axis) => ((value / count - origin[axis]) / half) * WIDTH), 0]);
  const triangles = new Map();
  for (let i = 0; i < groupOf.length; i += 3) {
    const triangle = groupOf.slice(i, i + 3);
    if (new Set(triangle).size === 3) triangles.set([...triangle].sort().join(), triangle);
  }
  await save("viewer-of-things.bin", ["#e8590c"], points, [...triangles.values()].flat());
}

await Promise.all([wallArt(), spine(42)]);
