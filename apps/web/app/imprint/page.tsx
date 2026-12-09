import type { Metadata } from "next";
import Link from "next/link";
import { Box, LegalPage, Rows } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Impressum · Fogline",
  description: "Impressum von Fogline, einem Angebot der Moon Labs UG (haftungsbeschränkt).",
};

export default function ImprintPage() {
  return (
    <LegalPage title="Impressum" lede="Fogline ist ein Angebot der Moon Labs UG (haftungsbeschränkt).">
      <h2>Angaben gemäß § 5 DDG</h2>
      <Box>
        <b>Moon Labs UG (haftungsbeschränkt)</b>
        <br />
        Oesterleystr. 7
        <br />
        37083 Göttingen
      </Box>
      <h2>Vertreten durch</h2>
      <Rows rows={[["Geschäftsführer", "Nico Rindermann"]]} />
      <h2>Kontakt</h2>
      <Rows
        rows={[
          ["Telefon", <a key="t" href="tel:+491708366182">+49 170 8366182</a>],
          ["E-Mail", <a key="m" href="mailto:info@moon-labs.io">info@moon-labs.io</a>],
          ["Internet", <a key="w" href="https://moon-labs.io/">moon-labs.io</a>],
          ["Fogline", <a key="f" href="https://fogline.moon-labs.io/">fogline.moon-labs.io</a>],
        ]}
      />
      <h2>Registereintrag</h2>
      <Rows
        rows={[
          ["Registergericht", "Göttingen"],
          ["Registernummer", "HRB 207171"],
        ]}
      />
      <h2>Umsatzsteuer-Identifikationsnummer</h2>
      <p>Umsatzsteuer-Identifikationsnummer gemäß § 27&nbsp;a Umsatzsteuergesetz:</p>
      <Rows rows={[["USt-IdNr.", "DE 364514293"]]} />
      <h2>Testnetz-Hinweis</h2>
      <p>
        Fogline läuft auf dem Ethereum-Testnetz Sepolia. Es werden keine echten Werte eingesetzt, gehandelt oder
        ausgezahlt; Punkte auf der Rangliste haben keinen Geldwert. Transaktionen im Testnetz sind öffentlich und
        können von uns nicht geändert oder gelöscht werden.
      </p>
      <h2>Verbraucherstreitbeilegung</h2>
      <p>
        Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer
        Verbraucherschlichtungsstelle teilzunehmen.
      </p>
      <p className="text-sm text-slate-400">
        Informationen zur Verarbeitung personenbezogener Daten finden Sie in der{" "}
        <Link href="/privacy">Datenschutzerklärung</Link>.
      </p>
    </LegalPage>
  );
}
