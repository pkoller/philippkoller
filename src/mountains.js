// Aus Projekten werden Berge: Höhe = Komplexität, Breite = Commits, Farbe = wie frisch.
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

/** Form eines Bergs: 1 am Gipfel (u = v = 0), 0 am Rand (Abstand 1). Der Name bestimmt Grate und Mulden. */
export function createShape(name) {
  let seed = 7;
  for (const char of name) seed = (seed * 31 + char.charCodeAt(0)) % 2147483647;
  const phase = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * Math.PI * 2;
  };
  const waves = [[3, 0.17, 1.2], [5, 0.11, -2.4], [9, 0.05, 5]].map(([count, size, twist]) => ({ count, size, twist, start: phase() }));
  const widest = 1 + waves.reduce((sum, { size }) => sum + size, 0);
  return (u, v) => {
    const distance = Math.hypot(u, v);
    const angle = Math.atan2(v, u);
    const bend = waves.reduce((sum, { count, size, twist, start }) => sum + size * Math.cos(count * angle + twist * distance + start), widest);
    return Math.max(0, 1 - distance * bend) ** 1.45;
  };
}
