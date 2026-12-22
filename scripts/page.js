// Erzeugt das HTML der Seite aus Konfiguration und Statistik.

import { COLORS, colorOf, createShape, freshness, spread } from "../src/mountains.js";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export const esc = (text) => String(text).replace(/[&<>"]/g, (char) => ESCAPES[char]);

const ARROW = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`;

const number = new Intl.NumberFormat("de-AT");

const rgb = (color) => `rgb(${color.join(" ")})`;
const freshOf = ({ stats }, builtAt) => freshness(stats.updated, builtAt / 1000);

/** Umriss eines Bergs von vorne als SVG-Pfad. */
function outline(project, builtAt, { center, radius, baseline, height }) {
  const steps = 90;
  const shape = createShape(slug(project));
  const points = [];
  for (let step = 0; step <= steps; step++) {
    const u = (step / steps) * 2 - 1;
    points.push(`${(center + u * radius).toFixed(1)} ${(baseline - shape(u, 0) * (project.stats.score / 100) * height).toFixed(1)}`);
  }
  return `<path d="M${points.join("L")}" style="--tint: ${rgb(colorOf(freshOf(project, builtAt)))}"/>`;
}

/** Alle Projekte als Bergkette: für die Kopfleiste und als Ersatz für die 3D-Landschaft. */
function mountainRange(projects, builtAt, className = "lines") {
  const [width, height] = [1200, 240];
  const paths = spread(projects.map(({ stats }) => stats.commits)).map(({ center, share }, index) =>
    outline(projects[index], builtAt, { center: center * width, radius: share * 1.3 * width, baseline: height - 2, height: height - 8 }),
  );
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

/** Vorschau eines Projekts: Video, Website zum Scrollen, live gezeichnet, Bild oder sein Berg. */
function preview(project, builtAt) {
  if (!project.image) {
    return `<svg viewBox="0 0 240 150" aria-hidden="true">${outline(project, builtAt, { center: 120, radius: 130, baseline: 130, height: 110 })}</svg>`;
  }
  const image = `shots/${esc(project.image)}`;
  if (project.video) {
    return `<video src="shots/${esc(project.video)}" poster="${image}" width="640" height="400" muted loop playsinline disablepictureinpicture preload="none"></video>`;
  }
  const picture = `<img src="${image}" width="960" height="600" alt="" loading="lazy">`;
  if (project.page) {
    const { image: long, top = 0, left = 0 } = project.page;
    return `<img class="long" src="shots/${esc(long)}" alt="" loading="lazy"><span class="fixed" style="--top: ${top}%; --left: ${left}%">${picture}</span>`;
  }
  if (project.live === "landscape") return `${picture}<span class="mini" data-live="landscape"></span>`;
  return project.live ? `${picture}<canvas data-live="${esc(project.live)}"></canvas>` : picture;
}

function projectItem(project, config, builtAt) {
  const { stats } = project;
  const code = `https://github.com/${config.githubUser}/${project.repo}`;
  const main = isEmbedded(project) ? slug(project) : (project.url ?? code);

  return `
      <li class="project" id="${esc(slug(project))}" data-complexity="${stats.score}" data-commits="${stats.commits}" data-updated="${stats.updated}" data-fresh="${freshOf(project, builtAt).toFixed(3)}">
        <a class="shot" href="${esc(main)}" tabindex="-1" aria-hidden="true">${preview(project, builtAt)}</a>
        <div class="about">
          <h2><a href="${esc(main)}">${esc(project.title)}</a></h2>
          <p>${esc(project.description)}</p>
          <p class="links">${project.url ? `<a href="${esc(main)}">Seite öffnen</a> ` : ""}<a href="${esc(code)}">Code auf GitHub</a></p>
        </div>
        <dl class="stats">
          <div class="stat" data-stat="complexity">
            <dt>Komplexität</dt>
            <dd><strong>${stats.score}</strong> von 100</dd>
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
  <script src="previews.js" type="module"></script>${projects.some(({ live }) => live === "joy-division") ? '\n  <script src="joy-division.js" type="module"></script>' : ""}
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
    <ol class="projects" data-sorted="complexity">${sorted.map((project) => projectItem(project, config, builtAt)).join("")}
    </ol>
  </main>

  <footer class="wrap">
    <h2>Was die Berge zeigen</h2>
    <p>Jedes Projekt ist ein Berg. Je höher er ist, desto größer ist das Projekt. Je breiter er ist, desto mehr Commits stecken darin.</p>
    <p class="links"><a href="impressum">Impressum</a> <a href="datenschutz">Datenschutz</a></p>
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
      ${ARROW}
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

/** Impressum und Datenschutz: dieselbe Kopfleiste, darunter nur Text. */
export function renderLegalPage({ config, projects, title, content, builtAt }) {
  return `<!doctype html>
<html lang="de">
${head({
    title: `${title} – ${config.name}`,
    extra: `  <meta name="robots" content="noindex">`,
  })}
</head>
<body class="pk-page">
  <header class="pk-header">
    <a class="pk-button" href="./">
      ${ARROW}
      Portfolio
    </a>
    <div class="name">
      <p class="wide">${esc(config.name)}</p>
      <h1>${esc(title)}</h1>
    </div>
    ${mountainRange(byScore(projects), builtAt, "lines wide")}
  </header>
  <main class="wrap legal">${content}
  </main>
  <footer class="wrap">
    <p class="links"><a href="impressum">Impressum</a> <a href="datenschutz">Datenschutz</a></p>
  </footer>
</body>
</html>
`;
}
