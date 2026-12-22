import assert from "node:assert/strict";
import { test } from "node:test";
import { renderPage, renderProjectPage } from "../scripts/page.js";
import { heightAt, toPeaks } from "../src/profile.js";

const config = { name: "Test", githubUser: "user", canonicalUrl: "https://example.com/" };
const stats = { score: 50, commits: 3, decisions: 4, files: 1, profile: [{ decisions: 4 }] };
const project = (extra) => ({ repo: "Mein_Repo", title: "A & B", description: "Text", stats, ...extra });
const home = (item) => renderPage({ config, projects: [item], builtAt: new Date(0) });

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
  const html = renderProjectPage({ config, projects: [item], project: item });
  assert.match(html, /<iframe src="https:\/\/example\.org\/" title="A &amp; B"/);
  const back = html.match(/href="\.\/#([^"]+)"/)[1];
  assert.match(home(item), new RegExp(`<li class="project" id="${back}"`));
});

test("Startseite liefert der 3D-Szene Profil und Ersatzbild", () => {
  const html = home(project({ stats: { ...stats, profile: [{ decisions: 4 }, { decisions: 0 }] } }));
  assert.match(html, /data-profile="4,0"/);
  assert.match(html, /<noscript><svg class="lines"/);
});

test("Höhenprofil: die Datei mit den meisten Verzweigungen ragt am höchsten", () => {
  const peaks = toPeaks([1, 100, 25], 100);
  assert.deepEqual(peaks, [0.1, 1, 0.5]);
  const [first, second, third] = [1, 3, 5].map((sixth) => heightAt(peaks, 0.12 + (0.76 * sixth) / 6));
  assert.ok(second > third && third > first);
  assert.ok(heightAt(peaks, 0) < 0.01);
});
