import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze, countDecisions, isOwnCode, score } from "../scripts/complexity.js";

test("zählt Verzweigungen in JavaScript", () => {
  assert.equal(countDecisions("if (a && b) { c = d ? 1 : 2 } for (;;) {}", "JavaScript"), 4);
  assert.equal(countDecisions("const x = a ?? b;", "JavaScript"), 1);
});

test("zählt optionale Zugriffe nicht als Verzweigung", () => {
  assert.equal(countDecisions("a?.b; function f(x?: string) {}", "TypeScript"), 0);
});

test("ignoriert Kommentare und Zeichenketten", () => {
  const code = `// if while\n/* for */ const s = "if (a && b)"; const t = 'https://x.y/if';`;
  assert.equal(countDecisions(code, "JavaScript"), 0);
});

test("zählt Code innerhalb von Template-Strings", () => {
  assert.equal(countDecisions("const s = `if ${a ? 1 : 2}`;", "JavaScript"), 1);
});

test("zählt in HTML nur die Skripte", () => {
  const html = `<p>if this && that</p><script type="application/ld+json">{"a":"if"}</script><script>if (a) b()</script>`;
  assert.equal(countDecisions(html, "HTML"), 1);
});

test("zählt Python ohne Kommentare und Docstrings", () => {
  assert.equal(countDecisions('"""if"""\nif a and b: # or\n  pass', "Python"), 2);
});

test("lässt Fremdcode und generierte Dateien aus", () => {
  assert.equal(isOwnCode("js/app.js"), true);
  assert.equal(isOwnCode("vendor/three/three.module.js"), false);
  assert.equal(isOwnCode("lib/libheif-bundle.js"), false);
  assert.equal(isOwnCode(".claude/skills/x.js"), false);
  assert.equal(isOwnCode("foto.jpg"), false);
  assert.equal(isOwnCode("index.html", ["index.html"]), false);
  assert.equal(isOwnCode("gen/a.js", ["gen"]), false);
  assert.equal(isOwnCode("generator.js", ["gen"]), true);
});

test("Punktzahl bleibt zwischen 0 und 100 und steigt mit den Entscheidungen", () => {
  assert.equal(score({ decisions: 0, files: 0, languages: 0 }), 0);
  assert.equal(score({ decisions: 1e6, files: 1e6, languages: 99 }), 100);
  assert.ok(
    score({ decisions: 500, files: 10, languages: 3 }) > score({ decisions: 50, files: 10, languages: 3 }),
  );
});

test("fasst ein Projekt zusammen", () => {
  const result = analyze([
    { path: "b.js", source: "if (a) {}" },
    { path: "a.css", source: "a{}" },
  ]);
  assert.equal(result.decisions, 1);
  assert.equal(result.files, 2);
  assert.deepEqual(result.languages, ["CSS", "JavaScript"]);
  assert.deepEqual(result.profile.map((file) => file.path), ["a.css", "b.js"]);
});
