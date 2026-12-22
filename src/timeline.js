// Verlauf eines Projekts als Linie: Spitzen sind Arbeitsschübe, die Grundhöhe ist die Komplexität.
// Verwendet vom Build (SVG) und vom Browser (3D-Szene).

const DAY = 86_400_000;
const GROUND = 0.32; // Anteil der Höhe, den die Komplexität 100 einnimmt. Der Rest gehört den Spitzen.
export const EDGE = 0.04; // freier Rand links und rechts

const toDay = (date) => Date.parse(date) / DAY;

/** Gemeinsame Zeitachse aller Projekte, von 0 (links) bis 1 (rechts). */
export function createAxis(from, to) {
  const [first, last] = [toDay(from), toDay(to)];
  const span = Math.max(last - first, 14);
  return {
    span,
    blur: Math.max(2.2, span * 0.012), // Tage, über die ein Schub verschwimmt
    position: (date) => EDGE + ((toDay(date) - first) / span) * (1 - 2 * EDGE),
    dayAt: (x) => first + ((x - EDGE) / (1 - 2 * EDGE)) * span,
  };
}

/** Aufwand rund um einen Tag. Nahe Commits verschmelzen zu einem Schub. */
function effortAt(days, axis, day) {
  return days.reduce((sum, { at, effort }) => sum + effort * Math.exp(-((day - at) ** 2) / (2 * axis.blur ** 2)), 0);
}

/** Komplexität an einem Tag, mit weichem Übergang zwischen den Ständen. */
function scoreAt(days, axis, day) {
  let before = 0;
  let value = 0;
  for (const { at, score } of days) {
    value += (score - before) / (1 + Math.exp((at - day) / (axis.blur * 0.55)));
    before = score;
  }
  return value;
}

const located = (history) => history.map((entry) => ({ ...entry, at: toDay(entry.day) }));

/** Größter Schub eines Projekts, um alle Linien im selben Maßstab zu zeichnen. */
export function strongestEffort(history, axis) {
  const days = located(history);
  return Math.max(0, ...days.map(({ at }) => effortAt(days, axis, at)));
}

/** Liefert die Höhe der Linie (0 bis 1) an der Stelle x. Rechts der Achse bleibt der letzte Stand. */
export function createCurve(history, axis, strongest) {
  const days = located(history);
  return (x) => {
    const day = axis.dayAt(x);
    // Die Wurzel hält kleine Projekte neben großen sichtbar
    const burst = Math.sqrt(effortAt(days, axis, day) / (strongest || 1));
    return (scoreAt(days, axis, day) / 100) * GROUND + burst * (1 - GROUND);
  };
}

/** Monatsanfänge auf der Achse, bei langen Zeiträumen nur jeder zweite, dritte, … */
export function monthTicks(from, to, axis) {
  const [start, end] = [new Date(from), new Date(to)];
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const step = [1, 2, 3, 6, 12].find((size) => months / size <= 9) ?? Math.ceil(months / 108) * 12;
  const ticks = [];
  for (let i = 1; i <= months; i++) {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    if (date.getUTCMonth() % Math.min(step, 12) !== 0) continue;
    if (step > 12 && date.getUTCFullYear() % (step / 12) !== 0) continue;
    ticks.push({ date, position: axis.position(date.toISOString()) });
  }
  return ticks;
}
