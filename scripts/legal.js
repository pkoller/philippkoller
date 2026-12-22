// Texte für Impressum und Datenschutz. Name, Adresse und Kontakt kommen aus portfolio.config.js.
// Ändert sich, was die Seite speichert oder lädt, muss der Datenschutztext mitgeändert werden.

import { esc } from "./page.js";

const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
const mail = ({ email }) => link(`mailto:${email}`, email);

export function imprint({ name, contact }) {
  return `
    <h2>Betreiber und Medieninhaber</h2>
    <p>${[name, ...contact.address].map(esc).join("<br>")}</p>
    <p>E-Mail: ${mail(contact)}<br>Telefon: ${link(`tel:${contact.phone.replace(/\s/g, "")}`, contact.phone)}</p>
    <p>Unternehmensform: Einzelunternehmen</p>
    <p>Angaben gemäß § 5 E-Commerce-Gesetz (ECG) und Offenlegung gemäß § 25 Mediengesetz.</p>

    <h2>Grundlegende Richtung</h2>
    <p>Diese Website stellt Software-Projekte und Websites von ${esc(name)} vor.</p>

    <h2>Haftung für Inhalte und Links</h2>
    <p>Die Inhalte wurden sorgfältig erstellt. Für Richtigkeit, Vollständigkeit und Aktualität wird keine Gewähr übernommen. Für verlinkte und eingebettete Websites anderer Betreiber sind diese selbst verantwortlich.</p>`;
}

export function privacy({ name, contact }) {
  return `
    <h2>Verantwortlicher</h2>
    <p>${[name, ...contact.address].map(esc).join(", ")}<br>E-Mail: ${mail(contact)}</p>

    <h2>Kurz gesagt</h2>
    <p>Diese Website setzt keine Cookies, speichert nichts in Ihrem Browser und verwendet weder Statistik- noch Werbedienste. Schriften und Programmcode werden nicht von Dritten geladen.</p>

    <h2>Hosting durch Cloudflare</h2>
    <p>Die Website wird über Cloudflare ausgeliefert (Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA). Beim Aufruf verarbeitet Cloudflare technisch notwendige Verbindungsdaten wie IP-Adresse, Zeitpunkt, aufgerufene Adresse und Browserkennung, um die Seite auszuliefern und vor Angriffen zu schützen.</p>
    <p>Rechtsgrundlage ist das berechtigte Interesse an einer sicheren, funktionierenden Website (Art. 6 Abs. 1 lit. f DSGVO). Dabei können Daten in die USA übertragen werden. Cloudflare nimmt nach eigenen Angaben am EU-U.S. Data Privacy Framework teil. Mehr dazu steht in der ${link("https://www.cloudflare.com/privacypolicy/", "Datenschutzerklärung von Cloudflare")}.</p>

    <h2>Geöffnete Projekte</h2>
    <p>Wenn Sie bei einem Projekt auf „Seite öffnen“ klicken, lädt Ihr Browser die Website dieses Projekts, meist unter der Kopfleiste des Portfolios. Erst dann erhält deren Anbieter Ihre IP-Adresse, zum Beispiel GitHub Pages (GitHub, Inc., USA) oder Cloudflare. Was ein Projekt selbst speichert oder verarbeitet, steht in dessen eigener Datenschutzerklärung, sofern es eine hat.</p>
    <p>Rechtsgrundlage ist das berechtigte Interesse, die Projekte auf Ihren Wunsch hin zu zeigen (Art. 6 Abs. 1 lit. f DSGVO).</p>

    <h2>Kontakt per E-Mail oder Telefon</h2>
    <p>Wenn Sie sich melden, werden Ihre Angaben nur verwendet, um Ihre Anfrage zu beantworten (Art. 6 Abs. 1 lit. f DSGVO, bei Anfragen zu einem Auftrag lit. b). Sie werden gelöscht, sobald sie dafür nicht mehr nötig sind und keine gesetzlichen Aufbewahrungspflichten bestehen.</p>

    <h2>Ihre Rechte</h2>
    <p>Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO). Schreiben Sie dazu an ${mail(contact)}.</p>
    <p>Sie können sich außerdem bei der Österreichischen Datenschutzbehörde beschweren: Barichgasse 40–42, 1030 Wien, ${link("https://www.dsb.gv.at/", "www.dsb.gv.at")}.</p>

    <p>Stand: Dezember 2026</p>`;
}
