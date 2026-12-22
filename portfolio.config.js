// Hier legst du fest, welche GitHub-Projekte auf dem Portfolio erscheinen.
//
// Pro Projekt:
//   show         true = erscheint auf der Seite, false = ausgeblendet
//   repo         Name des Repositorys auf GitHub (muss öffentlich sein)
//   title        Titel auf der Seite
//   description  Ein bis zwei Sätze
//   url          Adresse der laufenden Seite. Weglassen, wenn es keine gibt:
//                dann verlinkt der Eintrag nur auf den Code.
//   embed        false = „Seite öffnen“ führt direkt zur url. Sonst lädt das
//                Projekt unter der Kopfleiste des Portfolios.
//   image        Vorschaubild aus src/shots (optional, 960 × 600)
//   page         lange Aufnahme einer Website, durch die man mit der Maus scrollt
//                (optional). image zeigt dann ihren Anfang. top und left sagen,
//                wie viel Prozent davon oben und links stehen bleiben, zum
//                Beispiel ein Menü.
//   live         Name einer Vorschau, die auf der Seite selbst läuft (optional).
//                Es gibt "joy-division" (src/joy-division.js) und "landscape",
//                die 3D-Landschaft aus dem Kopf der Seite (src/landscape.js).
//                "wall-art" und "viewer" (src/models.js) brauchen dazu ein
//                model: das 3D-Modell aus src/shots.
//   ignore       Pfade, die nicht zur Komplexität zählen (optional), z. B.
//                generierte Dateien. Fremdcode in vendor/, lib/ und
//                node_modules/ wird immer ausgelassen.

export default {
  name: "Philipp Koller",
  githubUser: "pkoller",

  // Beide Domains zeigen dieselbe Seite. Suchmaschinen bekommen diese als Hauptadresse:
  canonicalUrl: "https://philippkoller.at/",

  // Steht im Impressum und in der Datenschutzerklärung
  contact: {
    address: ["Blasius-Hueber-Straße 16", "6020 Innsbruck", "Österreich"],
    email: "info@knochenwerk.at",
    phone: "+43 664 1103661",
  },

  projects: [
    {
      show: true,
      repo: "sudoku_helper",
      title: "Willis Sudoku Helfer",
      description:
        "Sudoku fotografieren, Ziffern erkennen lassen und den nächsten logischen Schritt erklärt bekommen. Läuft offline und direkt am Handy.",
      url: "https://pkoller.github.io/sudoku_helper/",
      image: "sudoku-helper.svg",
    },
    {
      show: true,
      repo: "Viewer_of_things",
      title: "Viewer of Things",
      description:
        "Öffnet STL- und 3MF-Dateien für den 3D-Druck am Handy oder Computer. Teile lassen sich ausblenden, um in Baugruppen hineinzuschauen.",
      url: "https://pkoller.github.io/Viewer_of_things/",
      image: "viewer-of-things.jpg",
      live: "viewer",
      model: "viewer-of-things.bin",
    },
    {
      show: true,
      repo: "photo-Album-Editor",
      title: "Photo Album Editor",
      description:
        "Fotobuch im Style vom alten Google-Photos im Browser gestalten und als PDF für die Druckerei speichern. Die Fotos bleiben auf dem eigenen Computer.",
      url: "https://pkoller.github.io/photo-Album-Editor/",
      embed: false, // der Ordner-Dialog für die Fotos ist in eingebetteten Seiten gesperrt
      image: "photo-album-editor.jpg",
      ignore: ["index.html"], // wird von build.py aus src/ und lib/ erzeugt
    },
    {
      show: true,
      repo: "gen_wallArt",
      title: "Wall Art Generator",
      description:
        "Wandbilder für den 3D-Druck gestalten: Muster, Formen und Farben wählen, in 3D ansehen und als fertiges Druckpaket herunterladen.",
      url: "https://gen-wallart.pages.dev/",
      image: "wall-art-generator.jpg",
      live: "wall-art",
      model: "wall-art-generator.bin",
    },
    {
      show: true,
      repo: "Joy_division_generator",
      title: "Joy Division Generator",
      description:
        "Macht aus einer eigenen Form ein Linienbild im Stil des Joy-Division-Covers. Richtung, Neigung und Zahl der Linien lassen sich einstellen.",
      url: "https://pkoller.github.io/Joy_division_generator/",
      image: "joy-division-generator.jpg",
      live: "joy-division",
    },
    {
      show: true,
      repo: "physioAntoniaScheiber",
      title: "Physiotherapie Antonia Scheiber",
      description: "Website einer Physiotherapie-Praxis in Innsbruck mit Hausbesuchen.",
      url: "https://physioantoniascheiber.at/",
      image: "physio.jpg",
      page: { image: "physio-seite.webp", top: 8.7, left: 18.75 },
    },
    {
      show: true,
      repo: "psicoterapia_lidia",
      title: "Psicoterapia Lidia Simonetta Biacchi",
      description: "Zweisprachige Website (Italienisch und Englisch) einer Psychotherapeutin in Monza.",
      url: "https://lidiasimonettapsicoterapeuta.it/",
      image: "psicoterapia.jpg",
      page: { image: "psicoterapia-seite.webp", top: 11.8 },
    },
    {
      show: true,
      repo: "philippkoller", // diese Seite, deshalb ohne url: „Seite öffnen“ würde sie in sich selbst laden
      title: "Portfolio",
      description:
        "Diese Seite. Sie zeigt ausgewählte GitHub-Projekte und misst bei jedem Build, wie komplex ihr Code ist.",
      image: "portfolio.jpg",
      live: "landscape",
      ignore: ["src/pk-ui.css"], // Kopie aus dem Repo pk-ui
    },

    {
      show: true,
      repo: "KnochenWerk",
      title: "Knochenwerk",
      description:
        "Website für maßstabsgetreue 3D-Nachbildungen von Knochen, gedruckt nach den eigenen CT-Aufnahmen. Mit drehbaren 3D-Modellen, auf Deutsch und Englisch.",
      url: "https://knochenwerk.at/",
      image: "knochenwerk.jpg",
      page: { image: "knochenwerk-seite.webp", top: 8.7 },
    },

    // Öffentlich, aber ohne GitHub-Pages-Deployment. Zum Anzeigen show auf true setzen.
    {
      show: false,
      repo: "Rotax1992",
      title: "Rotaxis",
      description:
        "3D-Rätsel nach einem Turbo-Pascal-Original von 1992: die sichtbaren Kanten eines gedrehten Körpers nachzeichnen.",
    },
    {
      show: false,
      repo: "myGatricphone",
      title: "Doodle Relay",
      description: "Stille Post zum Zeichnen und Raten, für mehrere Leute im Browser.",
    },
  ],
};
