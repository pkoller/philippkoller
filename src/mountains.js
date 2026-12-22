// Aus Projekten werden Berge: Höhe und Breite = Commits, Farbe = wie frisch.
// Verwendet vom Build (SVG) und vom Browser (3D-Landschaft).

const LONG_AGO = 3 * 365; // Tage ohne Commit, nach denen ein Berg ganz blass ist

// Von lange unverändert bis gerade bearbeitet
export const COLORS = [
  { at: 0, rgb: [150, 172, 162] },
  { at: 0.6, rgb: [98, 212, 160] },
  { at: 1, rgb: [255, 203, 82] },
];

/** 1 = gerade bearbeitet, 0 = lange her. Logarithmisch: Eine Woche zählt am Anfang mehr als nach einem Jahr. */
export function freshness(updated, now) {
  const days = Math.max(now - updated, 0) / 86_400;
  return Math.max(0, 1 - Math.log1p(days / 7) / Math.log1p(LONG_AGO / 7));
}

/** Farbe als [Rot, Grün, Blau] von 0 bis 255. */
export function colorOf(fresh) {
  const next = Math.max(1, COLORS.findIndex(({ at }) => at >= fresh));
  const [a, b] = [COLORS[next - 1], COLORS[next]];
  const mix = (fresh - a.at) / (b.at - a.at);
  return a.rgb.map((value, i) => Math.round(value + (b.rgb[i] - value) * mix));
}

/** Höhe der Gipfel, 1 = Projekt mit den meisten Commits. Gedämpft, damit auch kleine Projekte Berge sind. */
export function peaks(commits) {
  const most = Math.max(1, ...commits);
  return commits.map((count) => 0.22 + 0.78 * Math.sqrt(count / most));
}

/** Verteilt die Berge nebeneinander. Breite Berge bekommen mehr Platz, aber kein Projekt verschwindet. */
export function spread(commits) {
  const most = Math.max(1, ...commits);
  const widths = commits.map((count) => 0.35 + 0.65 * Math.sqrt(count / most));
  const total = widths.reduce((sum, width) => sum + width, 0);
  let left = 0;
  return widths.map((width) => {
    const center = (left + width / 2) / total;
    left += width;
    return { center, share: width / total };
  });
}

/** Zufällige, aber immer gleiche Werte auf einem Gitter, dazwischen weich verbunden. Ergebnis von 0 bis 1. */
function corner(x, y, seed) {
  let hash = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 69069);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}
/** wrap: nach so vielen Feldern wiederholt sich das Muster. */
export function noise(x, y, seed, wrap = 1 << 20) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  let fx = x - left;
  let fy = y - top;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  const [right, below] = [(left + 1) % wrap, (top + 1) % wrap];
  const upper = corner(left, top, seed) * (1 - fx) + corner(right, top, seed) * fx;
  const lower = corner(left, below, seed) * (1 - fx) + corner(right, below, seed) * fx;
  return upper + (lower - upper) * fy;
}

/** Grate in mehreren Größen, von 0 (Rinne) bis 1 (Grat). Die Kanten sind leicht gerundet, sonst zeigen sie Zacken. */
function crags(x, y, seed, octaves) {
  let [sum, size, scale, total] = [0, 0.5, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    const wave = 2 * noise(x * scale, y * scale, seed + octave) - 1;
    sum += size * (1 - Math.sqrt(wave * wave + 0.006));
    total += size;
    size /= 2;
    scale *= 2.1;
  }
  return sum / total;
}

/** Form eines Bergs: 1 am Gipfel (u = v = 0), 0 am Rand (Abstand 1). Der Name bestimmt Grate und Mulden. */
export function createShape(name) {
  let seed = 7;
  for (const char of name) seed = (seed * 31 + char.charCodeAt(0)) % 2147483647;
  const phase = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * Math.PI * 2;
  };
  const waves = [[3, 0.17, 1.2], [5, 0.11, -2.4], [9, 0.05, 5]].map(([count, size, twist]) => ({ count, size, twist, start: phase() }));
  const rock = seed % 10_000;
  const phases = phase();
  const widest = 1 + waves.reduce((sum, { size }) => sum + size, 0);
  return (u, v) => {
    const distance = Math.sqrt(u * u + v * v);
    if (distance >= 1) return 0;
    const angle = Math.atan2(v, u);
    let bend = widest;
    for (const { count, size, twist, start } of waves) bend += size * Math.cos(count * angle + twist * distance + start);
    if (distance * bend >= 1) return 0;
    const cone = (1 - distance * bend) ** 1.3;
    // Grate und Rinnen laufen vom Gipfel ins Tal, leicht gewunden. Dazu kommen kleinere Felsen.
    const turn = angle + 0.5 * Math.sin(distance * 5 + phases);
    const spine = crags(50 + Math.cos(turn) * 1.5 + distance * 0.5, 50 + Math.sin(turn) * 1.5, rock, 3);
    const rubble = crags(50 + u * 4, 50 + v * 4, rock + 9, 2);
    // Beides trägt nur ab: Der Gipfel bleibt genau so hoch, wie peaks() ihn vorgibt
    const carve = Math.min(1, distance / 0.4);
    return cone * (1 - carve * Math.min(0.65, 0.95 * (1 - spine) + 0.25 * (1 - rubble)));
  };
}
