import assert from "node:assert/strict";
import { test } from "node:test";
import { effortOf, parseLog, summarize } from "../scripts/history.js";
import { createAxis, createCurve, monthTicks, strongestEffort } from "../src/timeline.js";

const NONE = "0".repeat(40);
const change = (before, after, from, to = from) => ({ before, after, from, to });
const counts = { a1: 10, a2: 25, b1: 5 };
const count = (blob) => counts[blob];

test("liest Commits, Änderungen und Umbenennungen aus git log", () => {
  const text = `@2026-06-09T10:00:00+02:00\n\n:000000 100644 ${NONE} a1 A\tapp.js\n@2026-06-10T10:00:00+02:00\n\n:100644 100644 a1 a1 R100\tapp.js\tsrc/app.js`;
  assert.deepEqual(parseLog(text), [
    { day: "2026-06-09", changes: [change(NONE, "a1", "app.js")] },
    { day: "2026-06-10", changes: [change("a1", "a1", "app.js", "src/app.js")] },
  ]);
});

test("Aufwand wächst mit Commits und geänderter Komplexität", () => {
  const work = [
    { day: "2026-06-09", changes: [change(NONE, "a1", "app.js")] },
    { day: "2026-06-10", changes: [change("a1", "a1", "app.js", "src/app.js")] },
    { day: "2026-06-10", changes: [change("a1", "a2", "src/app.js"), change(NONE, "b1", "vendor/x.js")] },
  ];
  const days = summarize({ work, states: work, count });
  assert.deepEqual(days.map(({ day }) => day), ["2026-06-09", "2026-06-10"]);
  assert.equal(days[0].effort, Math.round(effortOf(10) * 10) / 10);
  // Umbenennen ändert nichts, Fremdcode zählt nicht
  assert.equal(days[1].effort, Math.round((effortOf(0) + effortOf(15)) * 10) / 10);
  assert.ok(days[1].score > days[0].score);
});

test("Entfernter Code zählt als Aufwand und senkt die Komplexität", () => {
  const log = [
    { day: "2026-06-09", changes: [change(NONE, "a2", "app.js"), change(NONE, "b1", "old.js")] },
    { day: "2026-07-01", changes: [change("b1", NONE, "old.js")] },
  ];
  const [first, second] = summarize({ work: log, states: log, count });
  assert.ok(second.effort > 1);
  assert.ok(second.score < first.score);
});

test("Linie: vorher flach, Spitze beim Schub, danach auf Höhe der Komplexität", () => {
  const history = [{ day: "2026-08-15", effort: 40, score: 50 }];
  const axis = createAxis("2026-06-01", "2026-12-01");
  const curve = createCurve(history, axis, strongestEffort(history, axis));
  const peak = axis.position("2026-08-15");
  assert.ok(curve(0) < 0.001);
  assert.ok(curve(peak) > 0.7 && curve(peak) <= 1);
  assert.ok(Math.abs(curve(1) - 0.16) < 0.001);
  assert.ok(Math.abs(curve(9) - 0.16) < 0.001);
});

test("Monatslinien bleiben auch über Jahre überschaubar", () => {
  const ticks = (from, to) => monthTicks(from, to, createAxis(from, to));
  assert.equal(ticks("2026-06-09", "2026-12-22").length, 6);
  for (const to of ["2027-12-22", "2029-03-01", "2036-01-01", "2060-01-01"]) {
    const { length } = ticks("2026-06-09", to);
    assert.ok(length >= 3 && length <= 10, `${to}: ${length}`);
  }
});
