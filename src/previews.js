// Vorschau-Videos in der Projektliste: laufen nur, solange man sie sieht.
// Wer im System weniger Bewegung eingestellt hat oder Daten spart, sieht das Standbild.

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const videos = document.querySelectorAll(".shot video");

const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) target.play().catch(() => {}); // im Energiesparmodus verboten: dann bleibt das Standbild
      else target.pause();
    }
  },
  { threshold: 0.25 },
);

function update() {
  const still = calm.matches || navigator.connection?.saveData;
  for (const video of videos) {
    if (still) {
      observer.unobserve(video);
      video.pause();
    } else observer.observe(video);
  }
}

calm.addEventListener("change", update);
update();
