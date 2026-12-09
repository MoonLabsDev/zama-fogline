import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/CookieSettingsButton";
import { Box, LegalPage } from "@/components/LegalPage";
import { CONSENT_KEY } from "@/lib/consent";

export const metadata: Metadata = {
  title: "Datenschutzerklärung · Fogline",
  description: "Wie Fogline personenbezogene Daten verarbeitet.",
};

const RIGHTS: [string, string][] = [
  ["1. Auskunftsrecht (Art. 15 DSGVO)", "Sie haben das Recht auf Auskunft darüber, ob Sie betreffende personenbezogene Daten verarbeitet werden, und wenn ja, auf Auskunft über diese Daten und die in Art. 15 DSGVO genannten Informationen."],
  ["2. Recht auf Berichtigung und Löschung (Art. 16 und 17 DSGVO)", "Sie können die Berichtigung unrichtiger Daten und unter den Voraussetzungen des Art. 17 DSGVO die Löschung verlangen. Daten, die öffentlich in der Blockchain stehen, können technisch von niemandem geändert oder gelöscht werden; Kopien in unserer Datenbank löschen wir auf Anfrage, soweit der Betrieb des Spiels das zulässt."],
  ["3. Recht auf Einschränkung der Verarbeitung (Art. 18 DSGVO)", "Sie haben das Recht auf Einschränkung der Verarbeitung, wenn eine der in Art. 18 DSGVO genannten Voraussetzungen vorliegt."],
  ["4. Recht auf Datenübertragbarkeit (Art. 20 DSGVO)", "In den in Art. 20 DSGVO beschriebenen Fällen können Sie die Sie betreffenden Daten in einem strukturierten, gängigen und maschinenlesbaren Format erhalten."],
  ["5. Widerspruchsrecht (Art. 21 DSGVO)", "Werden Daten auf Grundlage von Art. 6 Abs. 1 S. 1 lit. f DSGVO verarbeitet, können Sie aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen."],
  ["6. Beschwerde bei einer Aufsichtsbehörde (Art. 77 DSGVO)", "Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren, insbesondere in dem Mitgliedstaat Ihres Wohnorts, Ihres Arbeitsplatzes oder des mutmaßlichen Verstoßes."],
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Datenschutzerklärung"
      lede="Nachfolgend informieren wir Sie gemäß Art. 13 der Datenschutz-Grundverordnung (DSGVO) darüber, welche personenbezogenen Daten verarbeitet werden, wenn Sie Fogline besuchen und spielen."
    >
      <h2>A. Verantwortlicher</h2>
      <Box>
        <b>Moon Labs UG (haftungsbeschränkt)</b>
        <br />
        Oesterleystr. 7, 37083 Göttingen
        <br />
        Tel.: <a href="tel:+491708366182">+49 170 8366182</a>
        <br />
        E-Mail: <a href="mailto:info@moon-labs.io">info@moon-labs.io</a>
      </Box>

      <h2>B. Hosting und Server-Logfiles</h2>
      <h3>I. Hosting</h3>
      <p>
        Fogline besteht aus einer Web-App und mehreren Hintergrunddiensten (Indexer, Resolver, Datenbank), die als
        Container auf einem Server in einem Rechenzentrum in der Europäischen Union laufen. Der Hosting-Anbieter
        verarbeitet die Daten in unserem Auftrag gemäß Art. 28 DSGVO:
      </p>
      <Box>
        <b>STRATO AG</b>
        <br />
        Otto-Ostrowski-Straße 7, 10249 Berlin
        <br />
        <a href="https://www.strato.de/" rel="noopener">https://www.strato.de</a>
      </Box>
      <h3>II. Zugriffsdaten</h3>
      <p>
        Beim Aufruf von Fogline verarbeitet unser Server vorübergehend technische Zugriffsdaten: IP-Adresse, Datum und
        Uhrzeit, aufgerufene Adresse, übertragene Datenmenge, Browser und Betriebssystem. Wir verarbeiten sie, um die
        Seite auszuliefern und Angriffe abzuwehren (Art. 6 Abs. 1 S. 1 lit. f DSGVO). Die Übertragung erfolgt
        verschlüsselt per TLS.
      </p>

      <h2>C. Wallet, Blockchain und Spieldaten</h2>
      <p>
        Fogline hat keine Konten, keine Passwörter und keine E-Mail-Adressen. Sie spielen mit einer Wallet (z. B.
        MetaMask), die Sie selbst verbinden. Dabei erfahren wir Ihre öffentliche Wallet-Adresse.
      </p>
      <p>
        Alle Spielzüge sind Transaktionen im öffentlichen Ethereum-Testnetz Sepolia: Wallet-Adressen, Duelle, Zeitpunkte,
        Ergebnisse und Punkte sind dort für jeden dauerhaft einsehbar. Ihre Aufstellung wird vor dem Absenden in Ihrem
        Browser mit vollhomomorpher Verschlüsselung (FHE) verschlüsselt und erst geöffnet, wenn beide Spieler versiegelt
        haben. Danach steht sie wie das Kampfergebnis im Klartext in der Blockchain. Einträge in der Blockchain kann
        niemand ändern oder löschen, auch wir nicht.
      </p>
      <p>
        Unser Indexer liest diese öffentlichen Daten aus der Blockchain und speichert eine Kopie (Duelle,
        Wallet-Adressen, Ergebnisse, Kampfverläufe) in einer MongoDB-Datenbank auf unserem Server, um Lobby, Replays
        und Rangliste anzuzeigen. Rechtsgrundlage ist Art. 6 Abs. 1 S. 1 lit. b DSGVO (Bereitstellung des Spiels, das
        Sie nutzen) und lit. f (berechtigtes Interesse an einer schnellen Anzeige).
      </p>

      <h2>D. Dienste, die Ihr Browser direkt aufruft</h2>
      <p>Damit das Spiel funktioniert, baut Ihr Browser Verbindungen zu folgenden Diensten auf. Dabei wird Ihre IP-Adresse übertragen:</p>
      <h3>I. Zama-Relayer</h3>
      <p>
        Zum Verschlüsseln Ihrer Aufstellung lädt Ihr Browser öffentliche Schlüssel vom Relayer der Zama SAS (Frankreich)
        und sendet die verschlüsselten Daten samt Nachweis dorthin. Ihre Aufstellung verlässt Ihr Gerät nur
        verschlüsselt. Mehr: <a href="https://www.zama.ai/" rel="noopener">zama.ai</a>.
      </p>
      <h3>II. Sepolia-RPC-Knoten</h3>
      <p>
        Zum Lesen der Blockchain fragt die Web-App einen öffentlichen RPC-Knoten für Sepolia ab (derzeit PublicNode).
        Transaktionen senden Sie über Ihre Wallet, die dafür ihren eigenen RPC-Anbieter nutzt.
      </p>
      <h3>III. Ihre Wallet</h3>
      <p>
        Die Wallet-Erweiterung in Ihrem Browser wird von ihrem jeweiligen Anbieter betrieben. Für deren Verarbeitung
        gilt dessen Datenschutzerklärung.
      </p>
      <p>
        Die Schriftarten liefern wir selbst aus; es wird keine Verbindung zu Google Fonts aufgebaut. Der Link zum
        Sepolia-Faucet führt auf eine Seite von Google; dafür gelten die Bestimmungen von Google.
      </p>

      <h2>E. Cookies und lokaler Speicher</h2>
      <p>
        Fogline setzt keine Cookies und verwendet keine Analyse-, Tracking- oder Werbedienste. Im lokalen Speicher Ihres
        Browsers liegen nur Einträge, die für das Spiel unbedingt erforderlich sind (§ 25 Abs. 2 Nr. 2 TDDDG):
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-6">
        <li>
          <code className="text-amber-100">wagmi.*</code>: die Verbindung zu Ihrer Wallet, bis Sie sie trennen
        </li>
        <li>
          <code className="text-amber-100">fogline:placement:…</code>: Ihre eigene Aufstellung, damit Sie sie nach dem
          Versiegeln wieder sehen; sie wird nirgendwohin gesendet
        </li>
        <li>
          <code className="text-amber-100">fogline:sound</code>: nur gesetzt, wenn Sie den Ton im Replay ausschalten
        </li>
        <li>
          <code className="text-amber-100">{CONSENT_KEY}</code>: dass Sie den Hinweis gesehen haben, 6 Monate
        </li>
      </ul>
      <p>
        Sie können diese Einträge jederzeit in Ihrem Browser löschen.{" "}
        <CookieSettingsButton className="text-amber-200 underline underline-offset-2">Speicher-Hinweis erneut öffnen</CookieSettingsButton>
      </p>

      <h2>F. Ihre Rechte</h2>
      <dl className="mt-3 grid gap-3">
        {RIGHTS.map(([t, d]) => (
          <div key={t}>
            <dt className="font-semibold text-slate-100">{t}</dt>
            <dd className="mt-1 leading-relaxed">{d}</dd>
          </div>
        ))}
      </dl>

      <h2>G. Kontakt zum Datenschutz</h2>
      <p>
        Für Fragen zum Datenschutz erreichen Sie uns unter <a href="mailto:info@moon-labs.io">info@moon-labs.io</a>.
      </p>
      <p className="text-sm text-slate-400">
        Stand: Dezember 2026 · Angaben zum Anbieter finden Sie im <Link href="/imprint">Impressum</Link>.
      </p>
    </LegalPage>
  );
}
