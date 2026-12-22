// Liest aus der Git-Historie, an welchen Tagen wie viel passiert ist und wie komplex das Projekt danach war.

import { spawn } from "node:child_process";
import { countDecisions, isOwnCode, languageOf, score } from "./complexity.js";

const EMPTY = /^0+$/;

/** Zerlegt die Ausgabe von git log --raw in Commits mit ihren Dateiänderungen. */
export function parseLog(text) {
  const commits = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("@")) {
      commits.push({ day: line.slice(1, 11), changes: [] });
    } else if (line.startsWith(":")) {
      const [info, ...paths] = line.split("\t");
      const [, , before, after] = info.split(" ");
      commits.at(-1).changes.push({ before, after, from: paths[0], to: paths.at(-1) });
    }
  }
  return commits;
}

/** Aufwand eines Commits: er selbst, dazu die hinzugekommenen und entfernten Verzweigungen, gedämpft. */
export const effortOf = (changed) => 1 + Math.sqrt(changed);

/**
 * @param work alle Commits ohne Merges: daraus entsteht der Aufwand
 * @param states Verlauf des Hauptzweigs: daraus entsteht der Stand der Komplexität
 * @param count (blob, path) => Verzweigungen in dieser Fassung der Datei
 * @returns nach Tag sortiert: { day, effort, score }
 */
export function summarize({ work, states, ignore, count }) {
  const days = new Map();
  const entry = (day) => {
    if (!days.has(day)) days.set(day, { day, effort: 0, score: null });
    return days.get(day);
  };
  const decisions = (blob, path) => (EMPTY.test(blob) || !isOwnCode(path, ignore) ? 0 : count(blob, path));

  for (const { day, changes } of work) {
    const changed = changes.reduce(
      (sum, { before, after, from, to }) => sum + Math.abs(decisions(after, to) - decisions(before, from)),
      0,
    );
    entry(day).effort += effortOf(changed);
  }

  const files = new Map();
  let latest = "";
  for (const { day, changes } of states) {
    for (const { after, from, to } of changes) {
      files.delete(from);
      if (!EMPTY.test(after) && isOwnCode(to, ignore)) files.set(to, count(after, to));
    }
    if (day > latest) latest = day; // Nach einem Rebase können Tage durcheinander sein
    entry(latest).score = score({
      decisions: [...files.values()].reduce((sum, value) => sum + value, 0),
      files: files.size,
      languages: new Set([...files.keys()].map(languageOf)).size,
    });
  }

  let current = 0;
  return [...days.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map(({ day, effort, score: value }) => {
      current = value ?? current;
      return { day, effort: Math.round(effort * 10) / 10, score: current };
    });
}

/** Lädt viele Dateifassungen in einem einzigen Git-Prozess. */
function readBlobs(dir, blobs) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["cat-file", "--batch"], { cwd: dir });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`git cat-file endete mit ${code}`));
      const output = Buffer.concat(chunks);
      const contents = new Map();
      let position = 0;
      while (position < output.length) {
        const end = output.indexOf(10, position);
        const [blob, , size] = output.toString("utf8", position, end).split(" ");
        const start = end + 1;
        contents.set(blob, output.toString("utf8", start, start + Number(size)));
        position = start + Number(size) + 1;
      }
      resolve(contents);
    });
    child.stdin.end(`${blobs.join("\n")}\n`);
  });
}

export async function collectHistory({ dir, git, ignore }) {
  const log = ["-c", "core.quotePath=false", "log", "--reverse", "--raw", "--no-abbrev", "--find-renames", "--format=@%aI"];
  const [work, states] = (
    await Promise.all([git([...log, "--no-merges"], dir), git([...log, "--first-parent", "-m"], dir)])
  ).map(parseLog);

  const wanted = new Set();
  for (const { changes } of [...work, ...states]) {
    for (const { before, after, from, to } of changes) {
      if (!EMPTY.test(before) && isOwnCode(from, ignore)) wanted.add(before);
      if (!EMPTY.test(after) && isOwnCode(to, ignore)) wanted.add(after);
    }
  }
  const contents = wanted.size ? await readBlobs(dir, [...wanted]) : new Map();

  const known = new Map();
  const count = (blob, path) => {
    const key = `${blob} ${languageOf(path)}`;
    if (!known.has(key)) known.set(key, countDecisions(contents.get(blob), languageOf(path)));
    return known.get(key);
  };
  return summarize({ work, states, ignore, count });
}
