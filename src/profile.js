// Höhenprofil eines Projekts. Verwendet vom Build (SVG) und vom Browser (3D-Szene).

/** Jede Datei wird eine Spitze. Die Wurzel hält kleine Dateien neben großen sichtbar. */
export function toPeaks(decisions, highest) {
  return decisions.map((count) => Math.sqrt(count / highest));
}

/** Höhe des Profils an der Stelle x (0 bis 1), ungefähr zwischen 0 und 1. */
export function heightAt(peaks, x) {
  const sigma = 0.24 / Math.max(peaks.length, 5);
  let height = 0;
  peaks.forEach((peak, index) => {
    const center = 0.12 + (0.76 * (index + 0.5)) / peaks.length;
    height += peak * Math.exp(-((x - center) ** 2) / (2 * sigma ** 2));
  });
  return Math.min(height, 1.15);
}
