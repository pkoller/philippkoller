// Holt die Repositories und zählt ihre Commits.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Ohne Zugangsdaten: Private Repos schlagen fehl, statt auf der Seite zu landen.
const ANONYMOUS = ["-c", "credential.helper=", "-c", "core.askPass="];
const ENV = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };

async function git(args, cwd) {
  const { stdout } = await run("git", args, { cwd, env: ENV, maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

async function checkout(user, repo, cacheDir) {
  const dir = join(cacheDir, repo);
  const remote = `https://github.com/${user}/${repo}.git`;
  try {
    if (existsSync(join(dir, ".git"))) {
      await git([...ANONYMOUS, "fetch", "--quiet", "--prune", remote, "HEAD"], dir);
      await git(["reset", "--quiet", "--hard", "FETCH_HEAD"], dir);
    } else {
      await mkdir(cacheDir, { recursive: true });
      await git([...ANONYMOUS, "clone", "--quiet", remote, dir]);
    }
  } catch (error) {
    throw new Error(
      `${user}/${repo} konnte nicht geladen werden. Gibt es das Repo, und ist es öffentlich?\n${error.stderr || error.message}`,
    );
  }
  return dir;
}

export async function collectStats({ user, repo, cacheDir }) {
  const dir = await checkout(user, repo, cacheDir);
  const [commits, updated] = await Promise.all([
    git(["rev-list", "--count", "HEAD"], dir),
    git(["log", "-1", "--format=%ct"], dir), // Zeitpunkt des letzten Commits in Sekunden
  ]);
  return { commits: Number(commits), updated: Number(updated) };
}
