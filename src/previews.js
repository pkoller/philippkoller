// Bewegte Vorschauen in der Projektliste.
// Wer im System weniger Bewegung eingestellt hat, sieht Standbilder.

// Videos laufen nur, solange man sie sieht. Wer Daten spart, sieht ebenfalls das Standbild.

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

// Websites: Die Höhe der Maus im Bild bestimmt, wie weit die Seite gescrollt ist.
// Ohne Maus scrollt nur die Vorschau, die gerade in der Mitte des Bildschirms steht.
const touch = matchMedia("(hover: none)");

for (const page of document.querySelectorAll(".shot .long")) {
  const shot = page.closest(".shot");
  let position = 0; // 0 = Anfang der Seite, 1 = Ende der Aufnahme
  let aim = 0;
  let frame = 0;
  let last = 0;

  function tick(time) {
    const seconds = last ? Math.min(0.05, (time - last) / 1000) : 0.016;
    last = time;
    const rest = aim - position;
    let step = rest * (1 - Math.exp(-8 * seconds));
    if (touch.matches) step = Math.max(-0.5 * seconds, Math.min(0.25 * seconds, step)); // gemächlich
    position = Math.abs(rest) < 0.001 ? aim : position + step;
    page.style.transform = `translateY(${-position * Math.max(0, page.offsetHeight - shot.clientHeight)}px)`;
    frame = position === aim ? 0 : requestAnimationFrame(tick);
    if (!frame) last = 0;
  }
  function scrollTo(value) {
    aim = calm.matches ? 0 : value;
    frame ||= requestAnimationFrame(tick);
  }

  shot.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = shot.getBoundingClientRect();
    const y = (event.clientY - box.top) / box.height;
    scrollTo(Math.max(0, Math.min(1, (y - 0.1) / 0.8))); // Anfang und Ende sind leicht zu treffen
  });
  shot.addEventListener("pointerleave", () => scrollTo(0));
  new IntersectionObserver(([entry]) => {
    if (touch.matches) scrollTo(entry.isIntersecting ? 1 : 0);
  }, { rootMargin: "-50% 0px -50% 0px" }).observe(shot.closest(".project"));
}
