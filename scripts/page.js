// Erzeugt das HTML der Seite aus Konfiguration und Statistik.

import { heightAt, toPeaks } from "../src/profile.js";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (text) => String(text).replace(/[&<>"]/g, (char) => ESCAPES[char]);

const number = new Intl.NumberFormat("de-AT");
const day = new Intl.DateTimeFormat("de-AT", { dateStyle: "medium", timeZone: "Europe/Vienna" });

/** Höhenprofil eines Projekts: jede Datei eine Spitze, je mehr Verzweigungen, desto höher. */
export function ridgePath(profile, { width, baseline, height, peak }) {
  const steps = 240;
  const peaks = toPeaks(profile.map((file) => file.decisions), peak);
  const points = [];
  for (let step = 0; step <= steps; step++) {
    const x = step / steps;
    points.push(`${(x * width).toFixed(1)} ${(baseline - heightAt(peaks, x) * height).toFixed(1)}`);
  }
  return `M${points.join("L")}`;
}

/** Alle Projekte als Linien übereinander, Schmuck für die Kopfleiste. */
function ridges(projects, peak, className = "lines") {
  const width = 1200;
  const height = 120;
  const gap = 44;
  const total = height * 1.15 + gap * (projects.length - 1) + 8;
  const lines = projects.map((project, index) => {
    const baseline = height * 1.15 + 4 + index * gap;
    return `<path d="${ridgePath(project.stats.profile, { width, baseline, height, peak })}"/>`;
  });
  return `<svg class="${className}" viewBox="0 0 ${width} ${total.toFixed(0)}" preserveAspectRatio="none" aria-hidden="true">${lines.join("")}</svg>`;
}

const byScore = (projects) => [...projects].sort((a, b) => b.stats.score - a.stats.score);
const highestPeak = (projects) =>
  Math.max(1, ...projects.flatMap(({ stats }) => stats.profile.map((file) => file.decisions)));

const slug = (project) => project.repo.toLowerCase();

/** Läuft das Projekt unter der Kopfleiste, oder verlinkt es direkt auf seine eigene Adresse? */
export const isEmbedded = (project) => Boolean(project.url) && project.embed !== false;

/** Dateiname der Projektseite. Cloudflare liefert sie ohne .html aus. */
export const projectFile = (project) => `${slug(project)}.html`;

function head({ title, extra }) {
  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
${extra}
  <link rel="icon" href="icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="pk-ui.css">
  <link rel="stylesheet" href="style.css">`;
}

function projectItem(project, config, peak) {
  const { stats } = project;
  const code = `https://github.com/${config.githubUser}/${project.repo}`;
  const main = isEmbedded(project) ? slug(project) : (project.url ?? code);
  const ridge = ridgePath(stats.profile, { width: 240, baseline: 45, height: 38, peak });

  const image = project.image
    ? `<img src="shots/${esc(project.image)}" width="960" height="600" alt="" loading="lazy">`
    : `<svg viewBox="0 0 240 150" aria-hidden="true"><path transform="translate(0 55)" d="${ridge}"/></svg>`;

  return `
      <li class="project" id="${esc(slug(project))}" data-complexity="${stats.score}" data-commits="${stats.commits}" data-profile="${stats.profile.map((file) => file.decisions).join()}">
        <a class="shot" href="${esc(main)}" tabindex="-1" aria-hidden="true">${image}</a>
        <div class="about">
          <h2><a href="${esc(main)}">${esc(project.title)}</a></h2>
          <p>${esc(project.description)}</p>
          <p class="links">${project.url ? `<a href="${esc(main)}">Seite öffnen</a> ` : ""}<a href="${esc(code)}">Code auf GitHub</a></p>
        </div>
        <dl class="stats">
          <div class="stat" data-stat="complexity">
            <dt>Komplexität</dt>
            <dd><strong>${stats.score}</strong> von 100</dd>
            <dd class="detail">
              <svg viewBox="0 0 240 48" preserveAspectRatio="none" aria-hidden="true"><path d="${ridge}"/></svg>
              <span>${number.format(stats.decisions)} Verzweigungen in ${stats.files} ${stats.files === 1 ? "Datei" : "Dateien"}</span>
            </dd>
          </div>
          <div class="stat" data-stat="commits">
            <dt>Commits</dt>
            <dd><strong>${number.format(stats.commits)}</strong></dd>
          </div>
        </dl>
      </li>`;
}

export function renderPage({ config, projects, builtAt }) {
  const sorted = byScore(projects);
  const peak = highestPeak(sorted);
  const description = `Projekte von ${config.name}: Werkzeuge für den Browser und Websites.`;

  return `<!doctype html>
<html lang="de">
${head({
    title: config.name,
    extra: `  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(config.canonicalUrl)}">
  <meta property="og:title" content="${esc(config.name)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(config.canonicalUrl)}">`,
  })}
  <script src="sort.js" type="module"></script>
  <script src="ridges.js" type="module"></script>
</head>
<body class="pk-page">
  <header class="pk-header">
    <div class="name">
      <h1>${esc(config.name)}</h1>
      <p class="wide">Werkzeuge für den Browser und Websites</p>
    </div>
    <a href="https://github.com/${esc(config.githubUser)}">GitHub<span class="wide">-Profil</span></a>
  </header>

  <!-- 3D-Szene aus ridges.js. Für Tastatur und Screenreader führt die Liste darunter zu denselben Projekten. -->
  <div class="stage" aria-hidden="true">
    <a tabindex="-1"></a>
    <span class="tip"></span>
    <noscript>${ridges(sorted, peak)}</noscript>
  </div>

  <main class="wrap">
    <div class="pk-bar sort" role="group" aria-label="Projekte sortieren" hidden>
      <span aria-hidden="true">Sortieren nach</span>
      <button type="button" class="pk-button small" data-sort="complexity" aria-pressed="true">Komplexität</button>
      <button type="button" class="pk-button small" data-sort="commits" aria-pressed="false">Commits</button>
    </div>
    <p class="sr-only" role="status" id="sort-status"></p>
    <ol class="projects" data-sorted="complexity">${sorted.map((project) => projectItem(project, config, peak)).join("")}
    </ol>
  </main>

  <footer class="wrap">
    <h2>So entsteht die Komplexität</h2>
    <p>Gezählt wird, wie oft sich der Code verzweigt, also jede Bedingung, jede Schleife und jede Fehlerbehandlung. Dazu kommen die Zahl der Dateien und der Sprachen. Fremde Bibliotheken zählen nicht mit. Die Skala ist logarithmisch und reicht bis 100.</p>
    <p>In den Linienbildern ist jede Spitze eine Datei. Je höher die Spitze, desto öfter verzweigt sich der Code.</p>
    <p>Zahlen vom <time datetime="${builtAt.toISOString()}">${day.format(builtAt)}</time>.</p>
  </footer>
</body>
</html>
`;
}

/** Seite eines Projekts: dieselbe Kopfleiste mit Portfolio-Button, darunter läuft das Projekt. */
export function renderProjectPage({ config, projects, project }) {
  const sorted = byScore(projects);
  return `<!doctype html>
<html lang="de">
${head({
    title: `${project.title} – ${config.name}`,
    // Suchmaschinen sollen das Projekt selbst finden, nicht diesen Rahmen
    extra: `  <meta name="description" content="${esc(project.description)}">
  <meta name="robots" content="noindex">`,
  })}
</head>
<body class="pk-page framed">
  <header class="pk-header">
    <a class="pk-button" href="./#${esc(slug(project))}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>
      Portfolio
    </a>
    <div class="name">
      <p class="wide">${esc(config.name)}</p>
      <h1>${esc(project.title)}</h1>
    </div>
    ${ridges(sorted, highestPeak(sorted), "lines wide")}
    <a class="pk-button icon" href="${esc(project.url)}" target="_blank" rel="noopener" aria-label="In neuem Tab öffnen" title="In neuem Tab öffnen">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>
    </a>
  </header>
  <main>
    <p>${esc(project.title)} wird geladen …</p>
    <iframe src="${esc(project.url)}" title="${esc(project.title)}" allow="clipboard-write; fullscreen" onload="this.classList.add('loaded')"></iframe>
  </main>
</body>
</html>
`;
}
