// Baut die fertige Seite nach dist/. Aufruf: npm run build

import { existsSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import config from "../portfolio.config.js";
import { imprint, privacy } from "./legal.js";
import { isEmbedded, projectFile, renderLegalPage, renderPage, renderProjectPage } from "./page.js";
import { collectStats } from "./repos.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

function check(project) {
  for (const key of ["repo", "title", "description"]) {
    if (!project[key]) throw new Error(`portfolio.config.js: Bei "${project.repo ?? project.title}" fehlt "${key}".`);
  }
  if (!/^[\w.-]+$/.test(project.repo)) {
    throw new Error(`portfolio.config.js: "${project.repo}" ist kein gültiger Repo-Name.`);
  }
  if (["index", "impressum", "datenschutz"].includes(project.repo.toLowerCase())) {
    throw new Error(`portfolio.config.js: Ein Repo namens "${project.repo}" würde eine eigene Seite des Portfolios überschreiben.`);
  }
  if (project.url && !project.url.startsWith("https://")) {
    throw new Error(`portfolio.config.js: Die url von "${project.repo}" muss mit https:// beginnen.`);
  }
  if (project.image && !existsSync(join(root, "src/shots", project.image))) {
    throw new Error(`portfolio.config.js: Das Bild src/shots/${project.image} gibt es nicht.`);
  }
}

async function build() {
  const shown = config.projects.filter((project) => project.show);
  if (shown.length === 0) throw new Error("portfolio.config.js: Kein Projekt hat show: true.");
  shown.forEach(check);

  const projects = await Promise.all(
    shown.map(async (project) => ({
      ...project,
      stats: await collectStats({
        user: config.githubUser,
        repo: project.repo,
        ignore: project.ignore,
        cacheDir: join(root, ".cache/repos"),
      }),
    })),
  );

  const builtAt = new Date();
  await rm(dist, { recursive: true, force: true });
  await mkdir(join(dist, "shots"), { recursive: true });
  await Promise.all([
    ...["pk-ui.css", "style.css", "sort.js", "mountains.js", "webgl.js", "landscape.js", "icon.svg"].map((file) => cp(join(root, "src", file), join(dist, file))),
    ...shown
      .filter((project) => project.image)
      .map(({ image }) => cp(join(root, "src/shots", image), join(dist, "shots", image))),
    writeFile(join(dist, "index.html"), renderPage({ config, projects, builtAt })),
    writeFile(join(dist, "impressum.html"), renderLegalPage({ config, projects, title: "Impressum", content: imprint(config), builtAt })),
    writeFile(join(dist, "datenschutz.html"), renderLegalPage({ config, projects, title: "Datenschutz", content: privacy(config), builtAt })),
    ...projects
      .filter(isEmbedded)
      .map((project) => writeFile(join(dist, projectFile(project)), renderProjectPage({ config, projects, project, builtAt }))),
  ]);

  console.table(
    projects.map(({ repo, stats }) => ({
      Projekt: repo,
      Komplexität: stats.score,
      Commits: stats.commits,
    })),
  );
}

try {
  await build();
} catch (error) {
  console.error(`Build abgebrochen: ${error.message}`);
  process.exitCode = 1;
}
