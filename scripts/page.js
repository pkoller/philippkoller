// Erzeugt das HTML der Seite aus Konfiguration und Statistik.

import { COLORS, colorOf, createShape, freshness, spread } from "../src/mountains.js";
import { createAxis, createCurve, strongestEffort } from "../src/timeline.js";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (text) => String(text).replace(/[&<>"]/g, (char) => ESCAPES[char]);

const number = new Intl.NumberFormat("de-AT");
const day = new Intl.DateTimeFormat("de-AT", { dateStyle: "medium", timeZone: "Europe/Vienna" });

const monthName = new Intl.DateTimeFormat("de-AT", { month: "long", year: "numeric", timeZone: "UTC" });

/** Gemeinsame Zeitachse und gemeinsamer Maßstab für alle Linien der Seite. */
function createTimeline(projects, builtAt) {
  const to = builtAt.toISOString().slice(0, 10);
  const from = projects.flatMap(({ stats }) => stats.history.map(({ day }) => day)).sort()[0] ?? to;
  const axis = createAxis(from, to);
  const strongest = Math.max(...projects.map(({ stats }) => strongestEffort(stats.history, axis)));
  return { from, to, curve: (project) => createCurve(project.stats.history, axis, strongest) };
}

/** Verlauf eines Projekts als SVG-Pfad: Spitzen sind Arbeitsschübe, die Grundhöhe ist die Komplexität. */
function linePath(curve, { width, baseline, height }) {
  const steps = 320;
  const points = [];
  for (let step = 0; step <= steps; step++) {
    const x = step / steps;
    points.push(`${(x * width).toFixed(1)} ${(baseline - curve(x) * height).toFixed(1)}`);
  }
  return `M${points.join("L")}`;
}

const rgb = (color) => `rgb(${color.join(" ")})`;
const freshOf = ({ stats }, builtAt) => freshness(stats.updated, builtAt / 1000);

/** Alle Projekte als Bergkette: für die Kopfleiste und als Ersatz für die 3D-Landschaft. */
function mountainRange(projects, builtAt, className = "lines") {
  const [width, height, steps] = [1200, 240, 60];
  const places = spread(projects.map(({ stats }) => stats.commits));
  const paths = projects.map((project, index) => {
    const { center, share } = places[index];
    const shape = createShape(slug(project));
    const points = [];
    for (let step = 0; step <= steps; step++) {
      const u = (step / steps) * 2 - 1;
      const x = (center + u * share * 1.3) * width;
      points.push(`${x.toFixed(1)} ${(height - 2 - shape(u, 0) * (project.stats.score / 100) * (height - 8)).toFixed(1)}`);
    }
    return `<path d="M${points.join("L")}" style="--tint: ${rgb(colorOf(freshOf(project, builtAt)))}"/>`;
  });
  // Jeder zweite Berg steht weiter hinten
  const order = [...paths.filter((_, i) => i % 2 === 0), ...paths.filter((_, i) => i % 2 === 1)];
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${order.join("")}</svg>`;
}

/** Erklärt unter der Landschaft, was Höhe, Breite und Farbe bedeuten. */
function legend() {
  const stops = COLORS.map(({ at, rgb: color }) => `${rgb(color)} ${at * 100}%`).join(", ");
  return `<p class="legend wrap">
      <span>Höhe: Komplexität</span>
      <span>Breite: Commits</span>
      <span>lange ruhig <i style="background: linear-gradient(to right, ${stops})"></i> gerade aktiv</span>
    </p>`;
}

const byScore = (projects) => [...projects].sort((a, b) => b.stats.score - a.stats.score);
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

function projectItem(project, config, timeline, builtAt) {
  const { stats } = project;
  const code = `https://github.com/${config.githubUser}/${project.repo}`;
  const main = isEmbedded(project) ? slug(project) : (project.url ?? code);
  const line = linePath(timeline.curve(project), { width: 240, baseline: 45, height: 42 });
  const history = stats.history.map(({ day, effort, score }) => `${day} ${effort} ${score}`).join();

  const image = project.image
    ? `<img src="shots/${esc(project.image)}" width="960" height="600" alt="" loading="lazy">`
    : `<svg viewBox="0 0 240 150" aria-hidden="true"><path transform="translate(0 55)" d="${line}"/></svg>`;

  return `
      <li class="project" id="${esc(slug(project))}" data-complexity="${stats.score}" data-commits="${stats.commits}" data-updated="${stats.updated}" data-fresh="${freshOf(project, builtAt).toFixed(3)}" data-history="${history}">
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
              <svg viewBox="0 0 240 48" preserveAspectRatio="none" aria-hidden="true"><path d="${line}"/></svg>
              <span>Arbeitsschübe seit ${monthName.format(new Date(timeline.from))}</span>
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
  const timeline = createTimeline(projects, builtAt);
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
  <script src="landscape.js" type="module"></script>
  <script src="charts.js" type="module"></script>
</head>
<body class="pk-page">
  <header class="pk-header">
    <div class="name">
      <h1>${esc(config.name)}</h1>
      <p class="wide">Werkzeuge für den Browser und Websites</p>
    </div>
    <a href="https://github.com/${esc(config.githubUser)}">GitHub<span class="wide">-Profil</span></a>
  </header>

  <!-- 3D-Landschaft aus landscape.js. Für Tastatur und Screenreader führt die Liste darunter zu denselben Projekten. -->
  <div class="stage" aria-hidden="true">
    <a tabindex="-1"></a>
    <noscript>${mountainRange(sorted, builtAt)}</noscript>
    ${legend()}
  </div>

  <main class="wrap">
    <div class="pk-bar sort" role="group" aria-label="Projekte sortieren" hidden>
      <span aria-hidden="true">Sortieren nach</span>
      <button type="button" class="pk-button small" data-sort="complexity" aria-pressed="true">Komplexität</button>
      <button type="button" class="pk-button small" data-sort="commits" aria-pressed="false">Commits</button>
      <button type="button" class="pk-button small" data-sort="updated" aria-pressed="false">Zuletzt geändert</button>
    </div>
    <p class="sr-only" role="status" id="sort-status"></p>
    <ol class="projects" data-sorted="complexity" data-from="${timeline.from}" data-to="${timeline.to}">${sorted.map((project) => projectItem(project, config, timeline, builtAt)).join("")}
    </ol>
  </main>

  <footer class="wrap">
    <h2>So entsteht die Komplexität</h2>
    <p>Gezählt wird, wie oft sich der Code verzweigt, also jede Bedingung, jede Schleife und jede Fehlerbehandlung. Dazu kommen die Zahl der Dateien und der Sprachen. Fremde Bibliotheken zählen nicht mit. Die Skala ist logarithmisch und reicht bis 100.</p>
    <h2>Was die Berge und Linien zeigen</h2>
    <p>Oben ist jedes Projekt ein Berg. Je höher er ist, desto komplexer ist der Code, und je breiter, desto mehr Commits stecken darin. Gelbe Berge haben sich gerade erst verändert. Liegt die letzte Änderung länger zurück, werden sie grün und dann blass, bleiben aber gleich groß.</p>
    <p>Die Linie neben jedem Projekt ist sein Verlauf, alle mit derselben Zeitachse. Eine Spitze ist ein Arbeitsschub: Je mehr Commits und je mehr Verzweigungen dabei dazugekommen oder weggefallen sind, desto höher ist sie. Dazwischen liegt die Linie so hoch, wie das Projekt zu dieser Zeit komplex war.</p>
    <p>Zahlen vom <time datetime="${builtAt.toISOString()}">${day.format(builtAt)}</time>.</p>
  </footer>
</body>
</html>
`;
}

/** Seite eines Projekts: dieselbe Kopfleiste mit Portfolio-Button, darunter läuft das Projekt. */
export function renderProjectPage({ config, projects, project, builtAt }) {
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
    ${mountainRange(byScore(projects), builtAt, "lines wide")}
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
