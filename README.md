# philippkoller

Portfolio-Seite für [philippkoller.at](https://philippkoller.at) und [philippkoller.com](https://philippkoller.com).

## Projekte auswählen

In [`portfolio.config.js`](portfolio.config.js) steht, welche GitHub-Repositories erscheinen. `show: true` zeigt ein Projekt, `show: false` blendet es aus.

Ein Projekt mit `url` lädt unter der Kopfleiste des Portfolios, mit Portfolio-Button. Mit `embed: false` führt der Link stattdessen direkt zur `url`. Das ist nötig, wenn das Projekt den Ordner-Dialog des Browsers braucht oder das Einbetten verbietet.

Nur öffentliche Repos funktionieren. Der Build lädt sie ohne Anmeldung, damit nichts Privates auf der Seite landet.

## Vorschau in der Projektliste

Die Dateien liegen in `src/shots`, welche ein Projekt zeigt, steht in `portfolio.config.js`:

- `image`: ein Bild, 960 × 600. Auch ein animiertes SVG geht, zum Beispiel `sudoku-helper.svg`.
- `page`: eine lange Aufnahme einer Website, 960 breit ([`src/previews.js`](src/previews.js)). Mit der Maus scrollt man durch, am Handy scrollt nur die Vorschau in der Bildschirmmitte. `image` ist der Anfang der Seite, `top` und `left` halten Kopfleiste und Menü fest.
- `live`: läuft direkt auf der Seite. `joy-division` ([`src/joy-division.js`](src/joy-division.js)) lässt sich mit der Maus kippen, `landscape` ist die 3D-Landschaft von oben im Kleinen. `wall-art` und `viewer` ([`src/models.js`](src/models.js)) zeigen ein 3D-Modell, das man mit der Maus dreht. Die Modelldateien (`model`) schreibt `node scripts/export-models.js`.

Wer im System weniger Bewegung eingestellt hat, sieht Standbilder.

## 3D-Landschaft im Kopf der Startseite

[`src/landscape.js`](src/landscape.js) zeichnet jedes Projekt als Berg, von links nach rechts in der Reihenfolge der Liste. Ein Klick scrollt zum Projekt. Wie aus den Zahlen ein Berg wird, steht in [`src/mountains.js`](src/mountains.js):

| Am Berg | Bedeutung |
| --- | --- |
| Höhe | Komplexität, ab etwa 65 liegt oben Schnee |
| Breite | Commits, gedämpft, damit kleine Projekte sichtbar bleiben |
| Farbe | letzter Commit: gelb ist gerade aktiv, grün etwa sechs Wochen her, blass länger als ein Jahr |

Ohne WebGL 2 erscheint dieselbe Bergkette als einfaches Linienbild.

## Impressum und Datenschutz

Name, Adresse und Kontakt stehen in `portfolio.config.js`, die Texte in [`scripts/legal.js`](scripts/legal.js). Speichert die Seite künftig etwas im Browser oder lädt etwas von Dritten, muss der Datenschutztext angepasst werden.

## Bauen und ansehen

```bash
npm install
npm run build        # holt die Repos, rechnet die Statistik, schreibt dist/
npx wrangler dev     # Vorschau
npm test
```

Commits und Komplexität haben den Stand des letzten Builds. Neue Commits in den anderen Repos erscheinen also erst nach dem nächsten Build. Den startet eine GitHub Action jede Nacht (siehe unten).

## Komplexität

Eine Zahl von 0 bis 100, berechnet in [`scripts/complexity.js`](scripts/complexity.js):

| Anteil | Was zählt |
| --- | --- |
| 70 | Verzweigungen im Code (`if`, Schleifen, `case`, `catch`, `&&`, `\|\|`, `??`, `?:`) |
| 20 | Anzahl der Quelldateien |
| 10 | Anzahl der Sprachen |

Fremdcode (`vendor/`, `lib/`, `node_modules/`) zählt nicht. Weitere Pfade lassen sich pro Projekt mit `ignore` ausnehmen.

## Auf Cloudflare veröffentlichen

1. **Domains zu Cloudflare holen:** im Cloudflare-Dashboard `philippkoller.at` und `philippkoller.com` hinzufügen.
2. **Alte Einträge löschen:** in beiden Zonen den importierten `A`-Eintrag (`3.121.84.29`) und den `CNAME` für `www` entfernen. Den `TXT`-Eintrag von Google bei `philippkoller.com` behalten.
3. **Nameserver umstellen:** bei GoDaddy für beide Domains die Nameserver eintragen, die Cloudflare anzeigt, und warten, bis die Domains als aktiv gelten.
4. **Zugang für GitHub anlegen:** in Cloudflare unter „My Profile → API Tokens“ ein Token mit der Vorlage „Edit Cloudflare Workers“ erstellen, gültig für das eigene Konto und beide Domains.
5. **Zugang bei GitHub eintragen:** in diesem Repo unter „Settings → Secrets and variables → Actions“ zwei Secrets anlegen: `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID` (die Account-ID steht im Cloudflare-Dashboard).

Das Repo nicht zusätzlich in Cloudflare importieren, sonst wird jede Änderung doppelt veröffentlicht. [`wrangler.jsonc`](wrangler.jsonc) verbindet beide Domains, jeweils mit und ohne `www`.

## Automatisch aktuell bleiben

Die GitHub Action in [`.github/workflows/portfolio.yml`](.github/workflows/portfolio.yml) testet, baut und veröffentlicht die Seite: jede Nacht, bei jedem Push auf `main` und von Hand über „Actions → Portfolio bauen → Run workflow“. Solange die beiden Secrets fehlen, baut sie nur und zeigt eine Warnung.

GitHub schaltet nächtliche Läufe in öffentlichen Repos ab, wenn dort 60 Tage nichts passiert. Unter „Actions“ lassen sie sich wieder einschalten.
