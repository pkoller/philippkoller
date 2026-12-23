import assert from "node:assert/strict";
import { test } from "node:test";
import { imprint, privacy } from "../scripts/legal.js";
import { renderLegalPage, renderPage, renderProjectPage } from "../scripts/page.js";

const config = { name: "Test", githubUser: "user", canonicalUrl: "https://example.com/" };
const stats = { commits: 3, updated: 1781000000 };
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
  assert.deepEqual(keys, ["commits", "updated"]);
  for (const key of keys) assert.match(html, new RegExp(`<li class="project"[^>]* data-${key}="\\d+"`));
});

test("Die Zahl der Commits bestimmt nur die Berge und steht nicht sichtbar am Projekt", () => {
  const html = home(project({ stats: { commits: 4711, updated: 1781000000 } }));
  assert.match(html, /data-commits="4711"/);
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ""), /4711/);
});

test("Startseite liefert der Landschaft ihre Werte und ein Ersatzbild", () => {
  const html = home(project());
  assert.match(html, /data-fresh="0\.\d{3}"/);
  assert.match(html, /<noscript><svg class="lines"/);
});

test("Impressum und Datenschutz sind verlinkt und nennen den Kontakt", () => {
  const html = home(project());
  for (const page of ["impressum", "datenschutz"]) assert.match(html, new RegExp(`<a href="${page}">`));
  const contact = { address: ["Weg 1", "1010 Wien"], email: "a@example.com", phone: "+43 1 234" };
  for (const text of [imprint, privacy]) {
    const legal = renderLegalPage({ config, projects: [project()], title: "Titel", content: text({ ...config, contact }), builtAt: new Date("2026-12-22") });
    assert.match(legal, /<svg class="lines wide"/);
    assert.match(legal, /Weg 1/);
    assert.match(legal, /href="mailto:a@example\.com"/);
    assert.doesNotMatch(legal, /undefined/);
  }
});

test("Vorschau ist live gezeichnet oder Bild", () => {
  const image = "a.jpg";
  assert.match(home(project({ image, live: "joy-division" })), /<img src="shots\/a\.jpg"[^>]*><canvas data-live="joy-division">/);
  assert.match(home(project({ image, live: "joy-division" })), /src="joy-division\.js"/);
  assert.doesNotMatch(home(project({ image })), /<canvas data-live|joy-division\.js/);
});

test("Website zum Scrollen zeigt die lange Aufnahme unter der festen Kopfleiste", () => {
  const html = home(project({ image: "a.jpg", page: { image: "a-seite.webp", top: 9 } }));
  assert.match(html, /<img class="long" src="shots\/a-seite\.webp"[^>]*><span class="fixed" style="--top: 9%; --left: 0%"><img src="shots\/a\.jpg"/);
});

test("Die 3D-Landschaft liegt als Vorschau über ihrem Standbild", () => {
  assert.match(home(project({ image: "a.jpg", live: "landscape" })), /<img src="shots\/a\.jpg"[^>]*><span class="mini" data-live="landscape"><\/span>/);
});

test("Drehbares Modell liegt als Canvas über seinem Standbild", () => {
  const html = home(project({ image: "a.jpg", live: "viewer", model: "a.bin" }));
  assert.match(html, /<img src="shots\/a\.jpg"[^>]*><canvas data-live="viewer" data-model="shots\/a\.bin"><\/canvas>/);
  assert.match(html, /src="models\.js"/);
});
