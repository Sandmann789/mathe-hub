import { env } from "../config/env.js";
import { escapeHtml } from "../utils/html.js";
import {
  HOSTER_NAME,
  OPERATOR_EMAIL,
  OPERATOR_NAMES,
  OPERATOR_PHONE,
  PRIVACY_REQUESTS_HANDLED_BY,
  TARGET_AGE_DESCRIPTION,
} from "./operator.js";
import {
  CASINO_FEATURE,
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "./versions.js";

function section(title: string, blocks: string[]): string {
  return `
    <section class="legal-block">
      <h2>${escapeHtml(title)}</h2>
      ${blocks
        .filter(Boolean)
        .map((b) => (b.trimStart().startsWith("<") ? b : `<p>${b}</p>`))
        .join("\n")}
    </section>
  `;
}

function ul(items: string[]): string {
  return `<ul class="legal-list">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
}

function h3(title: string): string {
  return `<h3 class="legal-h3">${escapeHtml(title)}</h3>`;
}

export function impressumBody(): string {
  return `
    ${section("§ 1 Anbieterkennzeichnung gemäß § 5 Digitale-Dienste-Gesetz (DDG)", [
      `Diensteanbieter dieses digitalen Angebots „Mathe Hub“ sind:`,
      ul([
        `<strong>Elias Kaiser</strong>`,
        `<strong>Reto Sonnemann</strong>`,
      ]),
      h3("Abs. 1 – Elektronische Erreichbarkeit"),
      `E-Mail: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}"><strong>${escapeHtml(OPERATOR_EMAIL)}</strong></a>`,
      `Telefon: ${OPERATOR_PHONE == null ? "Es wird keine telefonische Erreichbarkeit vorgehalten." : escapeHtml(OPERATOR_PHONE)}`,
      h3("Abs. 2 – Anschrift"),
      `Eine Anschrift wird nicht veröffentlicht. Für rechtliche und organisatorische Anliegen ist die vorgenannte E-Mail-Adresse maßgeblich.`,
      h3("Abs. 3 – Weitere Angaben"),
      `Soweit weitere Pflichtangaben nach dem DDG oder ergänzenden Vorschriften erforderlich werden, werden sie an dieser Stelle nachgeführt.`,
    ])}
    ${section("§ 2 Verantwortlichkeit für Inhalte", [
      `Für die auf dieser Website bereitgestellten eigenen Inhalte sind die in §&nbsp;1 genannten Anbieter verantwortlich.`,
      `Für fremde Informationen gelten die gesetzlichen Haftungsprivilegien der §§&nbsp;7 bis 10 DDG, sofern deren Voraussetzungen vorliegen.`,
    ])}
    ${section("§ 3 Streitbeilegung", [
      `Die Europäische Kommission stellt eine Plattform zur Online-Streitbeilegung bereit: <a href="https://ec.europa.eu/consumers/odr/" rel="noopener noreferrer" target="_blank">https://ec.europa.eu/consumers/odr/</a>.`,
      `Die Anbieter sind nicht verpflichtet und derzeit nicht bereit, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.`,
    ])}
  `;
}

export function datenschutzBody(): string {
  const retention = env.ACTIVITY_RETENTION_DAYS;
  const loginDays = env.LOGIN_ATTEMPT_RETENTION_DAYS;
  const auditDays = env.AUDIT_RETENTION_DAYS;

  return `
    <section class="legal-block legal-kurz">
      <h2>A. Kurzfassung für Kinder und Jugendliche</h2>
      <p>Wir speichern deinen <strong>Benutzernamen</strong> und dein Passwort nur in einer geschützten Form (Hash), damit du dich anmelden kannst.</p>
      <p>Der Administrator kann über das <strong>Label am Registrierungsschlüssel</strong> erkennen, welche Person hinter dem Account steht.</p>
      <p>Während du online bist, merkt sich das System kurz, in welchem Bereich du dich befindest. Solche Aktivitätsdaten werden nach <strong>${retention} Tagen</strong> automatisch gelöscht.</p>
      <p><strong>Coins, Gems und Items</strong> sind nur Spielwerte. Es gibt keinen Kauf mit echtem Geld und keine Auszahlung.</p>
      <p><strong>Freunde:</strong> Andere finden dich nur über deinen Benutzernamen (das kannst du ausschalten). Ob du online bist, sehen nur deine Freunde – auch das kannst du verbergen. In der <strong>globalen Bestenliste</strong> erscheinst du nur, wenn du es selbst einschaltest. Meldungen über andere Spieler sieht nur der Administrator.</p>
      <p>Du kannst deine Daten herunterladen oder deinen Account löschen (Lobby → Konto). Fragen beantwortet ${PRIVACY_REQUESTS_HANDLED_BY}. Kontakt: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.</p>
    </section>

    ${section("B. Präambel und Geltungsbereich", [
      `Diese Datenschutzerklärung unterrichtet betroffene Personen gemäß Art.&nbsp;12&nbsp;ff. der Verordnung (EU) 2016/679 (DSGVO) über Art, Umfang und Zweck der Verarbeitung personenbezogener Daten im Zusammenhang mit dem Angebot „Mathe Hub“.`,
      `Sie gilt für die Nutzung der Website, der Registrierungs- und Login-Funktionen, der Lobby, der Moderations- und Verwaltungsfunktionen sowie der Zufalls- und Casino-Mechaniken mit ausschließlich virtueller Währung.`,
      `Ergänzend finden das Bundesdatenschutzgesetz (BDSG), das Digitale-Dienste-Gesetz (DDG) sowie das Telekommunikation-Digitale-Dienste-Datenschutz-Gesetz (TDDDG) Anwendung.`,
    ])}

    ${section("§ 1 Verantwortliche Stelle", [
      h3("Abs. 1 – Verantwortliche"),
      `Verantwortlich für die Verarbeitung personenbezogener Daten im Sinne von Art.&nbsp;4 Nr.&nbsp;7 DSGVO sind:`,
      ul([`<strong>${escapeHtml(OPERATOR_NAMES)}</strong>`]),
      `E-Mail: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.`,
      h3("Abs. 2 – Bearbeitung von Betroffenenanfragen"),
      `Anfragen nach den Art.&nbsp;15 bis 22 DSGVO bearbeitet ${PRIVACY_REQUESTS_HANDLED_BY}. Die Frist zur Beantwortung beträgt gemäß Art.&nbsp;12 Abs.&nbsp;3 DSGVO grundsätzlich einen Monat.`,
      h3("Abs. 3 – Datenschutzbeauftragter"),
      `Ein Datenschutzbeauftragter ist derzeit nicht bestellt. Anfragen sind an die unter Abs.&nbsp;1 genannte E-Mail-Adresse zu richten.`,
    ])}

    ${section("§ 2 Begriffsbestimmungen", [
      `Soweit in dieser Erklärung die Begriffe „personenbezogene Daten“, „Verarbeitung“, „Verantwortlicher“, „Auftragsverarbeiter“, „Empfänger“, „Einwilligung“ und verwandte Begriffe verwendet werden, gelten die Begriffsbestimmungen des Art.&nbsp;4 DSGVO.`,
    ])}

    ${section("§ 3 Kategorien verarbeiteter Daten", [
      h3("Abs. 1 – Account- und Stammdaten"),
      ul([
        `Benutzername und normalisierte Schreibweise`,
        `Passwort-Hash (Argon2id mit Pepper; kein Klartextpasswort)`,
        `Rolle, Status, Registrierungszeitpunkt`,
        `Zuordnung zum Registrierungsschlüssel`,
        `Versionsstände der akzeptierten Nutzungsbedingungen und Datenschutzerklärung sowie Zeitpunkt der Zustimmung`,
        `Bestätigung der Altersregelung (ohne Speicherung eines Geburtsdatums)`,
      ]),
      h3("Abs. 2 – Registrierungsschlüssel"),
      ul([
        `Hash des Schlüssels`,
        `vom Administrator vergebenes <strong>Label</strong> zur Personenidentifikation`,
        `Ersteller, Status, Ablauf- und Nutzungszeitpunkt`,
      ]),
      h3("Abs. 3 – Sitzungen und Sicherheit"),
      ul([
        `Session-Hash, CSRF-Token, Idle- und Absolutfristen`,
        `gehashte IP-Adresse (HMAC-SHA256), User-Agent`,
        `Login-Versuche (Erfolg/Misserfolg, Zeitpunkt)`,
      ]),
      h3("Abs. 4 – Presence und Aktivität"),
      ul([
        `letzte Sichtbarkeit, Bereich, Spiel, Tab-Status, Interaktionszeiten`,
        `Aktivitätsereignisse mit automatischer Löschung nach ${retention} Tagen`,
      ]),
      h3("Abs. 5 – Moderation und virtuelle Wirtschaft"),
      ul([
        `Verwarnungen, Mutes, Sperren/Banns, Admin-Notizen`,
        `Coins, Gems, Item-Besitz, Buchungsjournal ohne Echtgeldbezug`,
        `Audit-Protokoll ausgewählter Verwaltungs- und Authentifizierungsvorgänge`,
      ]),
      h3("Abs. 6 – Admin-2FA und Betroffenenanfragen"),
      ul([
        `versiegeltes TOTP-Geheimnis und Hash-Werte von Backup-Codes (nur Admin)`,
        `Typ, Nachricht, Status und Frist von Datenschutz- bzw. Meldeanfragen`,
      ]),
      h3("Abs. 7 – Freunde, Benachrichtigungen, Meldungen, Bestenlisten und Duelle"),
      ul([
        `Freundschaften und Freundschaftsanfragen (beteiligte Accounts, Status, Zeitpunkte, Sperrfrist nach Ablehnung)`,
        `Blockierungen (wer wen blockiert hat; die blockierte Person wird nicht informiert)`,
        `Benachrichtigungen (Art, beteiligte Account-ID, gelesen ja/nein, Zeitpunkt)`,
        `Meldungen über andere Spieler (meldender und gemeldeter Account, Grund, Freitext, Bearbeitungsstatus)`,
        `Bestenlisten-Werte je Spiel und Zeitraum, nur aus serverseitig berechneten Ergebnissen`,
        `Duell-Einladungen und Duell-Ergebnisse (Spiel, Teilnehmer, Ergebnis, Dauer, Belohnung)`,
        `Privatsphäre-Einstellungen: „Für die Suche sichtbar“ (Standard an), „Online-Status vor Freunden verbergen“ (Standard aus), „Coins/Gems/Items im Profil zeigen“ (Standard aus), „In der globalen Bestenliste anzeigen“ (Standard aus)`,
        `kurzlebige Zähler für Missbrauchsschutz (z. B. Anzahl der Suchanfragen pro Zeitfenster), ohne Inhalt der Suche`,
      ]),
      `Andere Spieler sehen niemals: Registrierungs-Label, IP-Daten, Aktivitätsverlauf, Notizen der Administratoren oder Sperrhistorie. Das Freundesprofil zeigt nur Benutzername, Mitglied seit, Online-Status (falls nicht verborgen) und Spielstatistiken; Coins, Gems und Items nur, wenn du das einschaltest.`,
      h3("Abs. 8 – Roulette-Rundendaten"),
      ul([
        `pro abgeschlossener Runde: JSON der platzierten Wetten (Typ, Zahlen, Einsatz), Würfelergebnis (0–36), Gesamteinsatz, Gesamtauszahlung, Zeitstempel`,
        `kurzlebiger Spielerzustand für Sperre und Mindestabstand zwischen Runden (ohne Inhalt der Wetten)`,
        `zugehörige Wallet-Buchungen mit Quelle „roulette“ im Buchungsjournal`,
      ]),
      `Diese Daten dienen der Abrechnung, dem Missbrauchsschutz und der Nachvollziehbarkeit. Sie haben keinen Echtgeldbezug.`,
      h3("Abs. 8a – Plinko-Einsätze"),
      ul([
        `pro Kugel: Einsatz, Risiko, Reihenzahl, serverseitiger Bit-Pfad, Fach, Multiplikator in Hundertsteln, geschuldete Auszahlung, Abrechnungszeitpunkt`,
        `zugehörige Wallet-Buchungen mit Quelle „plinko“ im Buchungsjournal`,
      ]),
      `Diese Daten dienen der Abrechnung, dem Missbrauchsschutz und der Nachvollziehbarkeit. Sie haben keinen Echtgeldbezug.`,
      h3("Abs. 9 – Nicht verarbeitete Daten"),
      `Nicht verarbeitet werden insbesondere: E-Mail-Adressen der Spieler, Telefonnummern und Anschriften der Spieler, Klartext-IP-Adressen, Zahlungs- oder Kontodaten sowie Tracking-Profile in localStorage oder sessionStorage zu Werbezwecken.`,
    ])}

    ${section("§ 4 Zwecke und Rechtsgrundlagen", [
      h3("Abs. 1 – Nutzungsverhältnis"),
      `Begründung, Durchführung und Beendigung des Nutzungsverhältnisses erfolgen auf Grundlage von Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;b DSGVO.`,
      h3("Abs. 2 – Sicherheit"),
      `Sitzungsmanagement, CSRF-Schutz, Rate-Limiting, Login-Sperren und Audit dienen dem Schutz der Systeme (Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;f DSGVO i.&nbsp;V.&nbsp;m. Art.&nbsp;32 DSGVO).`,
      h3("Abs. 3 – Moderation und Label"),
      `Die Zuordnung über Schlüssel-Label sowie Moderationsmaßnahmen erfolgen zur Durchsetzung der Nutzungsbedingungen (Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;b und lit.&nbsp;f DSGVO).`,
      h3("Abs. 4 – Dokumentation der Zustimmung"),
      `Die Speicherung von Textversion und Zustimmungszeitpunkt dient der Nachweisbarkeit (Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;c und lit.&nbsp;f DSGVO).`,
      h3("Abs. 5 – Zufalls- und Casino-Mechaniken"),
      `Die Verarbeitung im Zusammenhang mit Zufallsspielen erfolgt ausschließlich mit virtueller Währung ohne Echtgeldwert auf Grundlage von Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;b DSGVO.`,
      h3("Abs. 6 – Cookie-Einwilligung"),
      `Soweit über technisch notwendige Speicherung hinaus eine Einwilligung erteilt wird, ist Rechtsgrundlage Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;a DSGVO i.&nbsp;V.&nbsp;m. §&nbsp;25 TDDDG. Technisch notwendige Cookies sind nach §&nbsp;25 Abs.&nbsp;2 TDDDG auch ohne Einwilligung zulässig.`,
      h3("Abs. 7 – Freunde, Duelle und Bestenlisten"),
      `Freundesfunktionen, Benachrichtigungen, Duelle und die Bestenliste unter Freunden sind Teil des Nutzungsverhältnisses (Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;b DSGVO). Die Anzeige in der globalen Bestenliste erfolgt nur nach deiner ausdrücklichen Einschaltung (Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;a DSGVO) und kann jederzeit in den Einstellungen widerrufen werden. Meldungen, Blockierungen und Missbrauchszähler dienen dem Schutz der Spieler (Art.&nbsp;6 Abs.&nbsp;1 lit.&nbsp;f DSGVO).`,
    ])}

    ${section("§ 5 Registrierungsschlüssel und Label", [
      `Die Registrierung setzt einen vom Administrator ausgegebenen Schlüssel voraus. Zum Schlüssel wird ein Label gespeichert, das die reale Person dem Account zuordnet.`,
      `Dieses Label ist ausschließlich Administratoren zugänglich. Andere Spieler erhalten keinen Zugriff darauf.`,
    ])}

    ${section("§ 6 Presence, Protokolle und Speicherdauer", [
      h3("Abs. 1 – Presence"),
      `Die Lobby übermittelt in kurzen Abständen Heartbeats, um Online-Status und aktuellen Bereich darzustellen.`,
      h3("Abs. 2 – Fristen"),
      ul([
        `Aktivitätsereignisse: <strong>${retention} Tage</strong>`,
        `Login-Versuche: <strong>${loginDays} Tage</strong>`,
        `Audit-Protokoll: <strong>${auditDays} Tage</strong>`,
        `Sitzungen: Idle/Absolut Spieler ${env.USER_IDLE_DAYS}/${env.USER_ABSOLUTE_DAYS} Tage; Admin ${env.ADMIN_IDLE_MINUTES} Minuten / ${env.ADMIN_ABSOLUTE_HOURS} Stunden`,
        `Account- und Moderationsdaten: bis Löschung bzw. Anonymisierung oder Wegfall des Zwecks`,
        `Gelesene Benachrichtigungen: <strong>${env.NOTIFICATION_RETENTION_DAYS} Tage</strong>, ungelesene: ${env.NOTIFICATION_RETENTION_DAYS * 2} Tage`,
        `Offene Freundschaftsanfragen verfallen nach <strong>${env.FRIEND_REQUEST_EXPIRY_DAYS} Tagen</strong>; beendete Anfragen und Freundschaften werden nach spätestens 90 Tagen gelöscht`,
        `Erledigte Meldungen: <strong>${env.REPORT_RETENTION_DAYS} Tage</strong> nach Abschluss`,
        `Wochen- und Monats-Bestenlisten: <strong>${env.LEADERBOARD_PERIOD_RETENTION_DAYS} Tage</strong>; die Gesamt-Bestenliste bis zur Löschung des Accounts`,
        `Missbrauchszähler (Rate-Limits): bis zum Ende des jeweiligen Zeitfensters, höchstens 1 Tag`,
      ]),
      h3("Abs. 3 – IP-Adressen"),
      `IP-Adressen werden vor Speicherung mittels HMAC-SHA256 mit serverseitigem Geheimnis gehasht. Eine Klartext-IP wird in der Datenbank nicht vorgehalten.`,
      h3("Abs. 4 – Selbstlöschung"),
      `Bei Selbstlöschung werden der Account anonymisiert, Sitzungen beendet und sensible Felder entfernt. Audit- und Ledger-Einträge können in gekürzter Form fortbestehen, soweit dies zur Wahrung berechtigter Sicherheitsinteressen erforderlich ist.`,
      `Freundschaften, Anfragen, Blockierungen, Benachrichtigungen, Bestenlisten-Werte und Duell-Einladungen werden dabei gelöscht. Eigene Meldungen über andere bleiben bis zum Ablauf der Frist für die Moderation erhalten, aber ohne Verbindung zu deinem Account. Der Datenexport enthält alle genannten Daten.`,
    ])}

    ${section("§ 7 Cookies und Speicherung nach dem TDDDG", [
      `Gemäß §&nbsp;25 TDDDG ist die Speicherung von Informationen in der Endeinrichtung grundsätzlich nur mit Einwilligung zulässig, soweit nicht eine Ausnahme greift.`,
      `Beim ersten Besuch wird eine Cookie-Einwilligungsabfrage angezeigt (Akzeptieren, Ablehnen oder Einstellungen bearbeiten).`,
      `Technisch notwendige Cookies:`,
      ul([
        `Sitzungs-Cookie (<code>mathehub-session</code> bzw. <code>__Host-mathehub-session</code>) – HttpOnly, SameSite=Strict`,
        `CSRF-Cookie (<code>mathehub-csrf</code>) – SameSite=Strict`,
        `Cookie-Einwilligungsstatus (<code>mathehub-cookie-consent</code>) – Speicherung der Wahl`,
      ]),
      `Analyse-, Werbe- oder Social-Media-Tracking wird derzeit nicht eingesetzt. Optional können in den Einstellungen nur die notwendigen Kategorien aktiv bleiben.`,
    ])}

    ${section("§ 8 Empfänger und Auftragsverarbeitung", [
      h3("Abs. 1 – Hosting"),
      `Die Speicherung erfolgt unter Einsatz von <strong>${escapeHtml(HOSTER_NAME)}</strong> als Auftragsverarbeiter im Sinne von Art.&nbsp;28 DSGVO. Mit dem Auftragsverarbeiter besteht ein Vertrag zur Auftragsverarbeitung; Übermittlungen in Drittländer erfolgen auf Grundlage der einschlägigen Garantien nach Art.&nbsp;44&nbsp;ff. DSGVO.`,
      h3("Abs. 2 – Weitere Empfänger"),
      `Eine Übermittlung an Werbenetzwerke oder Zahlungsdienstleister findet nicht statt. Skripte und Schriftarten werden vom eigenen Origin geladen.`,
      h3("Abs. 3 – Spiel-Server für Online-Duelle"),
      `Online-Duelle sind derzeit nicht freigeschaltet. Werden sie freigeschaltet, läuft ein eigener Spiel-Server in einem Rechenzentrum in Frankfurt am Main. Er erhält nur Match-ID, Account-ID, Benutzername und die Spieleingaben, speichert nichts dauerhaft und vergisst alles nach Ende des Matches. Der Anbieter des Spiel-Servers wird vor der Freischaltung an dieser Stelle genannt.`,
    ])}

    ${section("§ 9 Sicherheit der Verarbeitung (Art. 32 DSGVO)", [
      ul([
        `Argon2id mit Pepper für Passwörter`,
        `HMAC-Hash für IP-Adressen`,
        `CSRF-Schutz und SameSite-Cookies`,
        `Content-Security-Policy`,
        `Rate-Limiting und Login-Sperren`,
        `getrennte Admin-/Spieler-Sitzungen`,
        `TOTP und Re-Authentifizierung für sensible Admin-Aktionen`,
      ]),
    ])}

    ${section("§ 10 Rechte der betroffenen Personen", [
      ul([
        `Auskunft (Art.&nbsp;15 DSGVO)`,
        `Berichtigung (Art.&nbsp;16 DSGVO)`,
        `Löschung (Art.&nbsp;17 DSGVO)`,
        `Einschränkung der Verarbeitung (Art.&nbsp;18 DSGVO)`,
        `Datenübertragbarkeit (Art.&nbsp;20 DSGVO)`,
        `Widerspruch (Art.&nbsp;21 DSGVO)`,
        `Widerruf einer Einwilligung (Art.&nbsp;7 Abs.&nbsp;3 DSGVO)`,
      ]),
      `Technisch bereitgestellt sind unter anderem JSON-Datenexport, Account-Selbstlöschung sowie ein Anfrageformular. Die Bearbeitung erfolgt durch ${PRIVACY_REQUESTS_HANDLED_BY}.`,
      `Es besteht ein Beschwerderecht bei einer Datenschutz-Aufsichtsbehörde (Art.&nbsp;77 DSGVO).`,
    ])}

    ${section("§ 11 Kinder und Jugendliche", [
      `Zielgruppe: <strong>${TARGET_AGE_DESCRIPTION}</strong>. Ein Mindestalter wird technisch nicht erzwungen.`,
      `Erziehungsberechtigte sollen die Nutzung begleiten. Bei der Registrierung wird kein Geburtsdatum gespeichert.`,
    ])}

    ${section("§ 12 Änderung dieser Datenschutzerklärung", [
      `Diese Datenschutzerklärung kann angepasst werden, wenn sich Funktionsumfang, Rechtslage oder tatsächliche Verarbeitungen ändern. Maßgeblich ist die akzeptierte Fassung (${escapeHtml(PRIVACY_VERSION)} und Nachfolger). Bei Versionswechsel ist vor Fortsetzung der Nutzung eine erneute Bestätigung erforderlich.`,
    ])}

    <p class="legal-meta">Datenschutzerklärung – Fassung ${escapeHtml(PRIVACY_VERSION)} · Verantwortliche: ${escapeHtml(OPERATOR_NAMES)} · Kontakt: ${escapeHtml(OPERATOR_EMAIL)}</p>
  `;
}

export function nutzungsbedingungenBody(): string {
  return `
    ${section("Präambel", [
      `Diese Nutzungsbedingungen regeln das Rechtsverhältnis zwischen den Anbietern ${escapeHtml(OPERATOR_NAMES)} einerseits und den Nutzerinnen und Nutzern der Plattform „Mathe Hub“ andererseits. Ergänzend gelten die Datenschutzerklärung, die Regelungen zur virtuellen Währung, die Jugendschutzhinweise sowie die Hinweise zur Schulnutzung.`,
    ])}
    ${section("§ 1 Vertragsgegenstand und Leistungsbeschreibung", [
      h3("Abs. 1"),
      `Gegenstand ist die Nutzung der Plattform „Mathe Hub“ mit Account-Funktionen, Lobby, Moderationsmechanismen und Spielangeboten einschließlich zufallsbasierter Mechaniken.`,
      h3("Abs. 2"),
      `Coins, Gems und Items sind virtuelle Spielelemente ohne Geldwert. Ein Umtausch in gesetzliche Zahlungsmittel findet nicht statt. Es gibt keine Echtgeldkäufe und keine Auszahlungen.`,
      h3("Abs. 3"),
      `Casino- und Zufallsangebote sind freigeschaltet (${CASINO_FEATURE.enabled ? "aktiviert" : "deaktiviert"}). Sie verwenden ausschließlich Spielgeld ohne Echtgeldwert. Dauerhafter Hinweis: <strong>„Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert.“</strong>`,
    ])}
    ${section("§ 2 Anbieter und Zugang", [
      `Anbieter sind ${escapeHtml(OPERATOR_NAMES)}. Kontakt: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.`,
      `Der Zugang erfolgt ausschließlich nach Ausgabe eines Registrierungsschlüssels durch den Administrator. Ein Anspruch auf Erteilung eines Schlüssels besteht nicht.`,
      `Über das Schlüssel-Label kann der Administrator die nutzende Person dem Account zuordnen.`,
    ])}
    ${section("§ 3 Altersregelung", [
      `Es gilt <strong>kein Mindestalter</strong>. Die Zielgruppe umfasst ${TARGET_AGE_DESCRIPTION}.`,
      `Erziehungsberechtigte haben die Nutzung zu beaufsichtigen. Die Plattform ersetzt keine elterliche oder schulische Aufsicht.`,
    ])}
    ${section("§ 4 Pflichten der Nutzerinnen und Nutzer", [
      ul([
        `Cheats, Exploits, Automatisierung und Manipulation von Spielständen oder Schnittstellen sind untersagt.`,
        `Mehrfachaccounts bedürfen der ausdrücklichen Gestattung durch den Administrator.`,
        `Accounts, Passwörter und Registrierungsschlüssel dürfen nicht an Dritte weitergegeben werden.`,
        `Der Handel mit Coins, Gems oder Items gegen Echtgeld oder geldwerte Vorteile ist untersagt.`,
        `Schul-, Haus- und Aufsichtsregeln sowie Unterrichtszeiten sind strikt zu beachten.`,
        `Bei Zufalls-/Casino-Spielen ist der Hinweis zu beachten, dass ausschließlich Spielgeld ohne Echtgeldwert im Umlauf ist.`,
      ]),
    ])}
    ${section("§ 5 Verwarnung, Sperre und Ausschluss", [
      `Bei Verstößen oder zur Gefahrenabwehr kann der Administrator Verwarnungen aussprechen, Mutes verhängen, den Account sperren oder ausschließen sowie Sitzungen unverzüglich beenden.`,
      `Maßnahmen werden systemseitig protokolliert.`,
    ])}
    ${section("§ 6 Laufzeit, Kündigung und Löschung", [
      `Das Nutzungsverhältnis beginnt mit erfolgreicher Registrierung und endet durch Selbstlöschung, administrative Löschung oder dauerhaften Ausschluss.`,
      `Nutzerinnen und Nutzer können den Account unter Passwortbestätigung selbst löschen.`,
    ])}
    ${section("§ 7 Verfügbarkeit und Zufall", [
      `Ein Anspruch auf jederzeitige, unterbrechungsfreie Verfügbarkeit besteht nicht.`,
      `Zufallsentscheidungen in Spielen werden serverseitig und kryptographisch erzeugt.`,
    ])}
    ${section("§ 8 Haftung", [
      `Die Anbieter haften unbeschränkt für Vorsatz und grobe Fahrlässigkeit sowie für Schäden aus der Verletzung des Lebens, des Körpers oder der Gesundheit.`,
      `Im Übrigen ist die Haftung für leichte Fahrlässigkeit ausgeschlossen, soweit nicht wesentliche Vertragspflichten verletzt werden. In diesem Fall ist die Haftung auf den vertragstypischen, vorhersehbaren Schaden begrenzt.`,
      `Zwingende gesetzliche Vorschriften zugunsten von Verbrauchern bleiben unberührt.`,
    ])}
    ${section("§ 9 Änderungen der Bedingungen", [
      `Diese Nutzungsbedingungen können geändert werden. Maßgeblich ist die jeweils akzeptierte Textversion (${escapeHtml(TERMS_VERSION)} und Nachfolger). Bei einer Versionsänderung ist vor Fortsetzung der Nutzung eine erneute Zustimmung erforderlich.`,
    ])}
    ${section("§ 10 Schlussbestimmungen", [
      `Sollten einzelne Bestimmungen unwirksam sein, bleibt die Wirksamkeit der übrigen Bestimmungen unberührt.`,
      `Es gilt das Recht der Bundesrepublik Deutschland unter Ausschluss des UN-Kaufrechts. Zwingende Verbraucherschutzvorschriften bleiben unberührt.`,
    ])}
    <p class="legal-meta">Nutzungsbedingungen – Fassung ${escapeHtml(TERMS_VERSION)} · Anbieter: ${escapeHtml(OPERATOR_NAMES)} · ${escapeHtml(OPERATOR_EMAIL)}</p>
  `;
}

export function jugendschutzBody(): string {
  return `
    ${section("§ 1 Zielgruppe", [
      `Das Angebot richtet sich an <strong>${TARGET_AGE_DESCRIPTION}</strong>. Ein technisches Mindestalter wird nicht erzwungen.`,
      `Erziehungsberechtigte sollen die Nutzung begleiten.`,
    ])}
    ${section("§ 2 Zufalls- und Casino-Mechaniken", [
      `Zufalls- und Casino-Spiele sind freigeschaltet. Sie verwenden ausschließlich virtuelle Währung ohne Echtgeldwert, ohne Kaufmöglichkeit und ohne Auszahlung.`,
      `Dauerhafter Spielhinweis: <strong>„Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert.“</strong>`,
      `Zufallsergebnisse werden serverseitig kryptographisch erzeugt.`,
    ])}
    ${section("§ 3 Pausen und Spielzeit", [
      `Es wird empfohlen, regelmäßige Pausen einzulegen. Ein optionaler Pausenhinweis kann nach ${CASINO_FEATURE.pauseHintAfterMinutes || "festgelegten"} Minuten Sitzung erscheinen.`,
      `Ein freiwilliges Tageslimit kann konfiguriert werden (aktuell: ${CASINO_FEATURE.voluntaryDailyLimitMinutes} Minuten${CASINO_FEATURE.voluntaryDailyLimitMinutes === 0 ? " – deaktiviert" : ""}).`,
    ])}
    ${section("§ 4 Anlaufstellen und Meldewege", [
      `Technische und Moderationsanliegen sowie Datenschutzanfragen bearbeitet ${PRIVACY_REQUESTS_HANDLED_BY}.`,
      `Kontakt: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>. Telefonische Erreichbarkeit besteht nicht.`,
      `Spieler können Meldungen über die Lobby einreichen; der Administrator führt eine Fristenliste.`,
    ])}
  `;
}

export function virtuelleWaehrungBody(): string {
  return `
    ${section("§ 1 Rechtsnatur", [
      `Coins, Gems und Items sind ausschließlich Spielelemente ohne Geldwert. Sie begründen weder Eigentum an einem körperlichen Gegenstand noch einen Anspruch auf Auszahlung, Umtausch oder Wertersatz.`,
      `Es handelt sich nicht um E-Geld und nicht um ein Finanzinstrument.`,
    ])}
    ${section("§ 2 Verbote und Einschränkungen", [
      ul([
        `Kein entgeltlicher Erwerb gegen gesetzliche Zahlungsmittel über die Plattform`,
        `Keine Auszahlung und keine Umwandlung in gesetzliche Zahlungsmittel`,
        `Kein Transfer gegen Echtgeld oder geldwerte Vorteile außerhalb der Plattform`,
        `Kein Rechtsanspruch auf bestimmte Bestände oder Wiederherstellung`,
        `Der Administrator darf Bestände ändern, korrigieren oder zurücksetzen; der Anlass wird protokolliert`,
      ]),
    ])}
    ${section("§ 3 Klarstellung zum Spielbetrieb", [
      `<strong>Spielgeld – keine Echtgeldspiele, keine Gewinnmöglichkeit mit echtem wirtschaftlichen Wert.</strong>`,
      `Im System bestehen keine Kauf-, Verkaufs- oder Zahlungswege für virtuelle Werte. Verdächtige Parameter mit Echtgeldbezug werden serverseitig abgewiesen.`,
      `Zufallsspiele können virtuelle Einsätze und Gewinne im Sinne des Spielregelwerks vorsehen; dies ändert nichts am fehlenden Echtgeldcharakter.`,
    ])}
    ${section("§ 4 Europäische Roulette (Spielgeld)", [
      `Europäisches Roulette nutzt ausschließlich Coins ohne Geldwert. Regeln und Auszahlungstabellen: <a href="/roulette-regeln">Roulette-Regeln</a>.`,
      `Der mathematische Hausvorteil beträgt etwa <strong>2,7&nbsp;%</strong> (einheitlich über alle Wetten bei korrektem europäischen Rad mit einer Null).`,
    ])}
    ${section("§ 5 Plinko (Spielgeld)", [
      `Plinko nutzt ausschließlich Coins ohne Geldwert. Regeln und Fachtabellen: <a href="/plinko-regeln">Plinko-Regeln</a>.`,
      `Die erwartete Rückzahlung liegt je nach Risiko etwa bei <strong>96–99&nbsp;%</strong> des Einsatzes.`,
    ])}
  `;
}

export function rouletteRegelnBody(): string {
  return `
    ${section("§ 1 Spielart", [
      `Es handelt sich um <strong>europäisches Roulette</strong> mit den Feldern 0–36 (eine Null).`,
      `Dauerhafter Hinweis: <strong>„Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert.“</strong>`,
      `Zufallsergebnisse werden ausschließlich serverseitig mit kryptographisch sicherem Zufall erzeugt.`,
    ])}
    ${section("§ 2 Auszahlungsquoten (Gewinn ohne Einsatzrückgabe)", [
      ul([
        `Plein (eine Zahl): <strong>35:1</strong>`,
        `Cheval / Split (zwei Zahlen): <strong>17:1</strong>`,
        `Transversale / Street (drei Zahlen): <strong>11:1</strong>`,
        `Trio (0-1-2 bzw. 0-2-3): <strong>11:1</strong>`,
        `Carré / Corner (vier Zahlen): <strong>8:1</strong>`,
        `Basket (0-1-2-3): <strong>8:1</strong>`,
        `Sixline (sechs Zahlen): <strong>5:1</strong>`,
        `Colonne / Douzaine: <strong>2:1</strong>`,
        `Rouge / Noir / Pair / Impair / Manque / Passe: <strong>1:1</strong>`,
      ]),
      `Bei Gewinn wird der Einsatz zurückgegeben und der Gewinn gutgeschrieben (Gutschrift = Einsatz × (Quote + 1)).`,
      `Bei Ergebnis <strong>0</strong> verlieren alle Einfachen Chancen vollständig (kein La Partage).`,
    ])}
    ${section("§ 3 Hausvorteil", [
      `Der Hausvorteil des europäischen Roulette beträgt rechnerisch etwa <strong>2,7&nbsp;%</strong> (Erwartungswert der Rückzahlung ≈ 97,3&nbsp;% des Einsatzes).`,
      `Es gibt keinen Echtgeldbezug und keine Auszahlung in gesetzliche Zahlungsmittel.`,
    ])}
    ${section("§ 4 Weitere Hinweise", [
      `Einsatzgrenzen und Chip-Hinweise liefert die Spiel-API; Manipulation von Ergebnis oder Auszahlung durch den Client ist wirkungslos.`,
      `Ergänzend gelten die <a href="/virtuelle-waehrung">Hinweise zur virtuellen Währung</a> und die <a href="/jugendschutz">Jugendschutzhinweise</a>.`,
    ])}
  `;
}

export function schulnutzungBody(): string {
  return `
    ${section("Präambel – Schutz der Schülerinnen und Schüler", [
      `Mathe Hub ist ein privates, schulisches Freizeit- und Übungsangebot der Anbieter ${escapeHtml(OPERATOR_NAMES)}. Es dient dem freiwilligen Lernen und Spielen und ist ausdrücklich <strong>nicht</strong> dazu bestimmt, schulische Pflichten zu begründen, Unterricht zu ersetzen oder Lehrkräfte in eine vertragliche oder aufsichtsrechtliche Mitverantwortung für die Plattform zu bringen.`,
      `Ziel dieser Hinweise ist es, Schülerinnen und Schüler vor ungerechtfertigten Konflikten mit Schule, Lehrkräften oder Aufsichtspersonen zu schützen und die Grenzen der Nutzung klar zu ziehen.`,
    ])}
    ${section("§ 1 Kein amtliches Lernmittel und keine schulische Pflicht", [
      h3("Abs. 1 – Kein Lernmittel"),
      `Mathe Hub ist kein amtliches Lernmittel, kein Schulbuch, kein genehmigtes Unterrichtswerk und kein Bestandteil eines öffentlichen Lehrplans.`,
      h3("Abs. 2 – Keine Pflichtaufgabe"),
      `Die Nutzung ist freiwillig. Lehrkräfte, Schulen oder Schulträger dürfen die Nutzung von Mathe Hub nicht als schulische Pflichtaufgabe, Hausaufgabe, Prüfung oder benotete Leistung verlangen, soweit nicht eine gesonderte, von der Schule selbst getragene Rechtsgrundlage besteht – die Anbieter stellen eine solche nicht bereit.`,
      h3("Abs. 3 – Keine Vertretung der Schule"),
      `Die Anbieter handeln nicht im Namen der Schule, des Schulträgers oder einzelner Lehrkräfte. Äußerungen auf der Plattform sind keine schulischen Anordnungen.`,
    ])}
    ${section("§ 2 Schule und Lehrkräfte sind nicht Vertragspartner", [
      `Vertragspartner der Nutzerinnen und Nutzer sind ausschließlich die Anbieter ${escapeHtml(OPERATOR_NAMES)}.`,
      `Schule, Schulleitung, Lehrkräfte, Schulsozialarbeit und Schulträger sind <strong>nicht</strong> Vertragspartner dieses Angebots und haften nicht für Inhalte, Verfügbarkeit oder Moderationsentscheidungen der Plattform, soweit gesetzlich nichts anderes gilt.`,
      `Kontakt zu den Anbietern: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.`,
    ])}
    ${section("§ 3 Strikte Trennung von Unterricht und Freizeitnutzung", [
      h3("Abs. 1 – Unterrichtszeit"),
      `Während des Unterrichts, in Prüfungen, bei Stillarbeit und in sonstigen von der Aufsicht angeordneten Lernphasen darf Mathe Hub nur genutzt werden, wenn die Aufsichtsperson dies ausdrücklich erlaubt.`,
      h3("Abs. 2 – Pausenzeiten und Freizeit"),
      `Außerhalb des Unterrichts richtet sich die Nutzung nach Hausordnung, Schulregeln und den Anweisungen der Aufsicht. Verbote der Schule gehen diesen Hinweisen vor.`,
      h3("Abs. 3 – Schulgeräte und Schulnetz"),
      `Die Nutzung auf Schulgeräten oder im Schulnetz ist nur zulässig, soweit die Schule dies gestattet. Filter, Sperren und Richtlinien der Schule sind zu beachten. Die Anbieter fordern niemanden auf, schulische Sperren zu umgehen.`,
    ])}
    ${section("§ 4 Schutz vor Ärger – klare Verhaltensregeln für Schülerinnen und Schüler", [
      ul([
        `Nutze Mathe Hub nicht heimlich im Unterricht, wenn es verboten ist.`,
        `Nutze die Plattform nicht, um den Unterricht zu stören, Mitschüler abzulenken oder Aufsichtspersonen zu täuschen.`,
        `Teile keine Registrierungsschlüssel, Passwörter oder Accounts mit Mitschülern ohne Erlaubnis des Administrators.`,
        `Poste, schreibe oder speichere keine Inhalte, die gegen Schulregeln, Persönlichkeitsrechte oder Gesetze verstoßen.`,
        `Missbrauche Casino-/Zufallsspiele nicht als Vorwand für Echtgeldwetten außerhalb der Plattform – Echtgeld ist untersagt und auf der Plattform technisch nicht vorgesehen.`,
        `Wenn eine Lehrkraft die Nutzung untersagt, ist dem Folge zu leisten; die Plattform ersetzt keine schulische Anordnung.`,
      ]),
      `Wer gegen Schulregeln verstößt, handelt auf eigenes Risiko gegenüber der Schule. Die Anbieter können Moderationsmaßnahmen ergreifen, ersetzen aber keine schulische Disziplinargewalt.`,
    ])}
    ${section("§ 5 Keine Noten, keine Anwesenheit, keine schulische Bewertung", [
      `Spielstände, Coins, Gems, Items, Online-Zeiten oder Moderationsvermerke sind <strong>keine</strong> schulischen Leistungsnachweise und dürfen von den Anbietern nicht als Notenersatz geführt werden.`,
      `Lehrkräfte sollen Plattformdaten nicht als alleinige Grundlage für Benotung, Versetzung oder Disziplinarmaßnahmen verwenden, soweit nicht eine eigene schulische Rechtsgrundlage und ein transparentes Verfahren bestehen – die Anbieter stellen dafür keine Schnittstelle bereit.`,
    ])}
    ${section("§ 6 Datenschutz im schulischen Umfeld", [
      `Die Plattform verarbeitet Spieleraccounts wie in der Datenschutzerklärung beschrieben. Schulen sollen keine zusätzlichen Schülerstammdaten in die Plattform einpflegen lassen, die über das vorgesehene Schlüssel-/Label-Verfahren hinausgehen.`,
      `Administratoren, die zugleich Schülerinnen oder Schüler sind, verpflichten sich, Moderations- und Label-Informationen vertraulich zu behandeln und nicht zum Bloßstellen von Mitschülerinnen und Mitschülern zu missbrauchen.`,
      `Anfragen Betroffener bearbeitet ${PRIVACY_REQUESTS_HANDLED_BY} unter <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.`,
    ])}
    ${section("§ 7 Aufsicht und Haftung im schulischen Kontext", [
      `Die schulische Aufsichtspflicht verbleibt bei der Schule und den Aufsichtspersonen. Mathe Hub übernimmt keine schulische Aufsicht.`,
      `Die Anbieter haften nach Maßgabe der Nutzungsbedingungen. Eine Haftung der Schule für die Plattform wird durch diese Hinweise weder begründet noch ausgeschlossen, soweit zwingendes Recht etwas anderes bestimmt.`,
    ])}
    ${section("§ 8 Hinweise an Lehrkräfte und Erziehungsberechtigte", [
      `Lehrkräfte werden gebeten, Mathe Hub nicht als Pflichttool einzusetzen und Konflikte mit Schülerinnen und Schülern nicht über informelle „Strafen“ mittels Plattformzugang zu führen, sofern keine schulische Grundlage besteht.`,
      `Erziehungsberechtigte können die Nutzung begleiten, Pausenregeln setzen und bei Bedarf die Anbieter unter der genannten E-Mail kontaktieren.`,
      `Bei Unsicherheiten zu Unterrichtsregeln gilt stets: Anweisung der Schule geht vor.`,
    ])}
    ${section("§ 9 Verbot der Umgehung schulischer Anordnungen", [
      `Es ist untersagt, Funktionen der Plattform so zu nutzen oder zu bewerben, dass schulische Filter, Aufsichtsregeln oder Verbote umgangen werden.`,
      `Verstöße können zur Sperrung des Accounts führen und ändern nichts an etwaigen schulischen Konsequenzen.`,
    ])}
    ${section("§ 10 Schlussbestimmung", [
      `Diese Hinweise zur Schulnutzung sind Bestandteil des Nutzungsverhältnisses. Bei Widersprüchen zwischen einer schulischen Anordnung und diesen Hinweisen ist im schulischen Alltag der schulischen Anordnung Folge zu leisten; gegenüber den Anbietern bleiben die Nutzungsbedingungen maßgeblich.`,
      `Kontakt: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.`,
    ])}
    <p class="legal-meta">Hinweise zur Schulnutzung · Anbieter: ${escapeHtml(OPERATOR_NAMES)}</p>
  `;
}

export function cookieInfoBody(): string {
  return `
    ${section("§ 1 Rechtsgrundlage", [
      `Diese Hinweise ergänzen die Datenschutzerklärung und dienen der Information nach dem TDDDG, insbesondere §&nbsp;25 TDDDG, sowie Art.&nbsp;13 DSGVO.`,
    ])}
    ${section("§ 2 Cookie-Einwilligung", [
      `Beim ersten Besuch erscheint ein Banner mit den Optionen <strong>Akzeptieren</strong>, <strong>Ablehnen</strong> und <strong>Einstellungen bearbeiten</strong>.`,
      `Technisch notwendige Cookies sind für Login und Sicherheit erforderlich und bleiben auch bei Ablehnen aktiver Zusatzkategorien aktiv.`,
      `Derzeit werden keine Analyse- oder Marketing-Cookies eingesetzt. In den Einstellungen können optionale Kategorien – sofern später eingeführt – einzeln gesteuert werden.`,
    ])}
    ${section("§ 3 Eingesetzte Speichervorgänge", [
      ul([
        `<strong>Session-Cookie</strong> (<code>mathehub-session</code> / <code>__Host-mathehub-session</code>): Authentifizierung; HttpOnly; SameSite=Strict.`,
        `<strong>CSRF-Cookie</strong> (<code>mathehub-csrf</code>): Absicherung schreibender Anfragen; SameSite=Strict.`,
        `<strong>Consent-Cookie</strong> (<code>mathehub-cookie-consent</code>): Speicherung Ihrer Cookie-Wahl.`,
      ]),
    ])}
    ${section("§ 4 Widerruf", [
      `Sie können Ihre Entscheidung jederzeit ändern, indem Sie die Cookie-Einstellungen erneut öffnen (Link „Cookie-Einstellungen“ im Footer) oder den Consent-Cookie löschen und die Seite neu laden.`,
      `Kontakt: <a href="mailto:${escapeHtml(OPERATOR_EMAIL)}">${escapeHtml(OPERATOR_EMAIL)}</a>.`,
    ])}
  `;
}

export type LegalSlug =
  | "impressum"
  | "datenschutz"
  | "nutzungsbedingungen"
  | "jugendschutz"
  | "virtuelle-waehrung"
  | "schulnutzung"
  | "cookies"
  | "roulette-regeln"
  | "plinko-regeln";

export function legalPageMeta(slug: LegalSlug): {
  title: string;
  heading: string;
  description: string;
  body: string;
} {
  switch (slug) {
    case "impressum":
      return {
        title: "Impressum",
        heading: "Impressum",
        description: "Anbieterkennzeichnung gemäß § 5 Digitale-Dienste-Gesetz (DDG).",
        body: impressumBody(),
      };
    case "datenschutz":
      return {
        title: "Datenschutzerklärung",
        heading: "Datenschutzerklärung",
        description: "Informationen zur Verarbeitung personenbezogener Daten.",
        body: datenschutzBody(),
      };
    case "nutzungsbedingungen":
      return {
        title: "Nutzungsbedingungen",
        heading: "Nutzungsbedingungen",
        description: "Allgemeine Vertragsbedingungen für die Nutzung von Mathe Hub.",
        body: nutzungsbedingungenBody(),
      };
    case "jugendschutz":
      return {
        title: "Jugendschutz",
        heading: "Jugendschutz",
        description: "Hinweise zu Alter, Zufallsspielen und Spielzeit.",
        body: jugendschutzBody(),
      };
    case "virtuelle-waehrung":
      return {
        title: "Virtuelle Währung",
        heading: "Virtuelle Währung",
        description: "Coins, Gems und Items ohne Echtgeldwert.",
        body: virtuelleWaehrungBody(),
      };
    case "schulnutzung":
      return {
        title: "Schulnutzung",
        heading: "Schulnutzung",
        description: "Schutz der Schülerinnen und Schüler · Abgrenzung zur Schule.",
        body: schulnutzungBody(),
      };
    case "cookies":
      return {
        title: "Cookie-Hinweise",
        heading: "Cookie- und Speicherhinweise",
        description: "Einwilligung und technisch notwendige Speicherung.",
        body: cookieInfoBody(),
      };
    case "roulette-regeln":
      return {
        title: "Roulette-Regeln",
        heading: "Europäische Roulette – Regeln",
        description: "Auszahlungen und Hausvorteil (Spielgeld).",
        body: rouletteRegelnBody(),
      };
    case "plinko-regeln":
      return {
        title: "Plinko-Regeln",
        heading: "Plinko – Regeln",
        description: "Reihen, Risiko und Auszahlung (Spielgeld).",
        body: plinkoRegelnBody(),
      };
  }
}

export function plinkoRegelnBody(): string {
  return `
    ${section("§ 1 Spielart", [
      `Plinko ist ein Nagelbrett mit <strong>8 bis 16 Reihen</strong>. Die Kugel fällt von oben und landet in einem von <strong>Reihen + 1</strong> Fächern.`,
      `Dauerhafter Hinweis: <strong>„Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert.“</strong>`,
      `Der Pfad wird ausschließlich serverseitig mit kryptographisch sicherem Zufall erzeugt. Jede Reihe würfelt links oder rechts.`,
    ])}
    ${section("§ 2 Risiko und Auszahlung", [
      `Es gibt die Risiken <strong>Niedrig</strong>, <strong>Mittel</strong> und <strong>Hoch</strong>. Die Mitte trifft am häufigsten und zahlt nah am Einsatz, der Rand zahlt mehr.`,
      `Die Gutschrift ist <strong>Einsatz × Fachzahl, auf den nächsten Coin gerundet</strong>. Ungültige Werte ergeben 0.`,
      `Beispiel: 12 Reihen, Risiko Mittel, äußerstes Fach <strong>3,07</strong>. 16 Reihen, Risiko Hoch, äußerstes Fach <strong>10,13</strong>. Einsatz 100 ergibt dann 1013 Coins.`,
    ])}
    ${section("§ 3 Ablauf", [
      `Beim Fallenlassen wird der Einsatz sofort abgebucht. Die Auszahlung wird serverseitig gespeichert und nach dem Landen gutgeschrieben.`,
      `Mehrere Kugeln dürfen gleichzeitig fallen. Höchstens 40 Einsätze bleiben gleichzeitig offen.`,
      `Manipulation von Fach oder Auszahlung durch den Client ist wirkungslos. Es gilt nur der gespeicherte Betrag.`,
    ])}
    ${section("§ 4 Weitere Hinweise", [
      `Einsatzgrenzen liefert die Spiel-API. Ergänzend gelten die <a href="/virtuelle-waehrung">Hinweise zur virtuellen Währung</a> und die <a href="/jugendschutz">Jugendschutzhinweise</a>.`,
    ])}
  `;
}
