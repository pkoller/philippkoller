# philippkoller

Portfolio-Seite für [philippkoller.at](https://philippkoller.at) und [philippkoller.com](https://philippkoller.com).

## Projekte auswählen

In [`portfolio.config.js`](portfolio.config.js) steht, welche GitHub-Repositories erscheinen. `show: true` zeigt ein Projekt, `show: false` blendet es aus.

Ein Projekt mit `url` lädt unter der Kopfleiste des Portfolios, mit Portfolio-Button. Mit `embed: false` führt der Link stattdessen direkt zur `url`. Das ist nötig, wenn das Projekt den Ordner-Dialog des Browsers braucht oder das Einbetten verbietet.

Nur öffentliche Repos funktionieren. Der Build lädt sie ohne Anmeldung, damit nichts Privates auf der Seite landet.

## 3D-Szene im Kopf der Startseite

[`src/ridges.js`](src/ridges.js) zeichnet jedes Projekt als Gebirgszug entlang einer gemeinsamen Zeitachse. Gipfel sind Arbeitsschübe (Commits und geänderte Verzweigungen, berechnet in [`scripts/history.js`](scripts/history.js)), die Grundhöhe ist die Komplexität zu dieser Zeit. Die Reihenfolge folgt der Sortierung der Liste. Ohne WebGL 2 erscheint dasselbe als einfaches Linienbild.

## Bauen und ansehen

```bash
npm install
npm run build        # holt die Repos, rechnet die Statistik, schreibt dist/
npx wrangler dev     # Vorschau
npm test
```

Commits und Komplexität haben den Stand des letzten Builds. Neue Commits in den anderen Repos erscheinen also erst nach dem nächsten Build.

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
4. **Repo verbinden:** unter Workers & Pages dieses Repository importieren. Build-Befehl `npm run build`, Deploy-Befehl `npx wrangler deploy`.

Danach veröffentlicht jeder Push auf `main` die Seite. [`wrangler.jsonc`](wrangler.jsonc) verbindet beide Domains, jeweils mit und ohne `www`.
