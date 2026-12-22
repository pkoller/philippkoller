import assert from "node:assert/strict";
import { test } from "node:test";
import { renderPage, renderProjectPage } from "../scripts/page.js";

const config = { name: "Test", githubUser: "user", canonicalUrl: "https://example.com/" };
const stats = { score: 50, commits: 3, updated: 1781000000, decisions: 4, files: 1, history: [{ day: "2026-06-09", effort: 4.5, score: 50 }] };
const project = (extra) => ({ repo: "Mein_Repo", title: "A & B", description: "Text", stats, ...extra });
const home = (item) => renderPage({ config, projects: [item], builtAt: new Date("2026-12-22") });

test("Seite öffnen führt zur Projektseite im Portfolio", () => {
  const html = home(project({ url: "https://example.org/" }));
  assert.match(html, /<a href="mein_repo">Seite öffnen<\/a>/);
  assert.doesNotMatch(html, /href="https:\/\/example\.org\/"/);
});

test("embed: false verlinkt direkt", () => {
  assert.match(home(project({ url: "https://example.org/", embed: false })), /<a href="https:\/\/example\.org\/">Seite öffnen<\/a>/);
});

test("ohne url bleibt nur der Code", () => {
  const html = home(project());
  assert.doesNotMatch(html, /Seite öffnen/);
  assert.match(html, /<h2><a href="https:\/\/github\.com\/user\/Mein_Repo">/);
});

test("Projektseite lädt das Projekt und führt zum Eintrag zurück", () => {
  const item = project({ url: "https://example.org/" });
  const html = renderProjectPage({ config, projects: [item], project: item, builtAt: new Date("2026-12-22") });
  assert.match(html, /<iframe src="https:\/\/example\.org\/" title="A &amp; B"/);
  const back = html.match(/href="\.\/#([^"]+)"/)[1];
  assert.match(home(item), new RegExp(`<li class="project" id="${back}"`));
});

test("jeder Sortier-Button findet seinen Wert am Projekt", () => {
  const html = home(project());
  const keys = [...html.matchAll(/data-sort="(\w+)"/g)].map(([, key]) => key);
  assert.deepEqual(keys, ["complexity", "commits", "updated"]);
  for (const key of keys) assert.match(html, new RegExp(`<li class="project"[^>]* data-${key}="\\d+"`));
});

test("Startseite liefert Landschaft und Verlauf ihre Werte und ein Ersatzbild", () => {
  const html = home(project());
  assert.match(html, /data-from="2026-06-09" data-to="2026-12-22"/);
  assert.match(html, /data-history="2026-06-09 4.5 50"/);
  assert.match(html, /data-fresh="0\.\d{3}"/);
  assert.match(html, /<noscript><svg class="lines"/);
  assert.match(html, /Arbeitsschübe seit Juni 2026/);
});
