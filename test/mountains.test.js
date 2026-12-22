import assert from "node:assert/strict";
import { test } from "node:test";
import { COLORS, colorOf, createShape, freshness, peaks, spread } from "../src/mountains.js";

const DAY = 86_400;
const now = 1_800_000_000;

test("Farbe: frisch gelb, danach stetig blasser, nach Jahren am Ende der Skala", () => {
  const ages = [0, 1, 30, 180, 365, 3 * 365, 6 * 365].map((days) => freshness(now - days * DAY, now));
  assert.equal(ages[0], 1);
  assert.deepEqual([...ages].sort((a, b) => b - a), ages);
  assert.equal(ages.at(-1), 0);
  assert.equal(freshness(now + DAY, now), 1); // Commit nach dem Build-Zeitpunkt
  for (const { at, rgb } of COLORS) assert.deepEqual(colorOf(at), rgb);
});

test("Höhe: mehr Commits geben höhere Gipfel, auch kleine Projekte bleiben Berge", () => {
  const [most, some, few] = peaks([200, 50, 1]);
  assert.equal(most, 1);
  assert.ok(some < most && few < some && few > 0.2);
});

test("Breite: mehr Commits brauchen mehr Platz, alle zusammen genau die ganze Breite", () => {
  const places = spread([200, 50, 1]);
  assert.ok(places[0].share > places[1].share && places[1].share > places[2].share);
  assert.ok(places[2].share > places[0].share / 4);
  assert.ok(Math.abs(places.reduce((sum, { share }) => sum + share, 0) - 1) < 1e-9);
  assert.ok(places[0].center < places[1].center && places[1].center < places[2].center);
});

test("Form: der Gipfel ist genau 1, höher wird es nirgends, am Rand ist Ebene", () => {
  for (const name of ["sudoku_helper", "gen_wallart", "a"]) {
    const shape = createShape(name);
    assert.equal(shape(0, 0), 1);
    for (let angle = 0; angle < 6.3; angle += 0.1) {
      assert.ok(shape(0.3 * Math.cos(angle), 0.3 * Math.sin(angle)) < 1);
      assert.equal(shape(Math.cos(angle), Math.sin(angle)), 0);
    }
  }
});
