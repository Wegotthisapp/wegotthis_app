// Draft privacy policy written for the EU (GDPR). Have it checked by a lawyer
// before launch. Keep it in step with what the app actually does.

import { LEGAL } from "../../config/brand";
import LegalPage, { fill, ContactLine } from "./LegalPage";

export default function PrivacyEn() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        Jagodoo connects people who need a hand with people nearby who can help. This page explains
        what information we keep about you, why, who else handles it, and what you can do about it.
      </p>

      <h2>Who is responsible</h2>
      <p>
        Jagodoo is run by {fill(LEGAL.operator)}, {fill(LEGAL.address)} ("we"). We are responsible
        for your personal data under the EU General Data Protection Regulation (GDPR). Contact:{" "}
        <ContactLine />.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your account:</strong> email address and password (stored only in encrypted
          form).
        </li>
        <li>
          <strong>Your profile:</strong> your name, photo link, short bio, what you can help with,
          your tools and traits, when you're available, and, if you set one, your helper area. The
          helper area is saved only approximately, to about 100 metres.
        </li>
        <li>
          <strong>Your requests:</strong> what you need, the price, and an approximate location
          (about 100 metres, never the exact address).
        </li>
        <li>
          <strong>Your chats:</strong> the messages you send and receive, and who accepted whom as a
          helper.
        </li>
        <li>
          <strong>Reviews, reports and blocks</strong> you give or receive.
        </li>
        <li>
          <strong>Your location:</strong> only if you allow it. Your device uses it to show how far
          missions are. It isn't stored unless you choose it as a mission location or your helper area.
        </li>
        <li>
          <strong>Technical data:</strong> login times and IP addresses in our providers' server
          logs, kept for security.
        </li>
      </ul>

      <h2>Why we use it, and on what legal basis</h2>
      <ul>
        <li>
          To run Jagodoo for you: your account, requests, matching, chats and reviews (performing
          our contract with you).
        </li>
        <li>
          To keep people safe: handling reports and blocks, and preventing fraud and misuse (our
          legitimate interest).
        </li>
        <li>
          Your device location and notifications, only with your permission (consent). You can
          withdraw it at any time in your device or browser settings.
        </li>
      </ul>
      <p>We don't sell your data, we don't show ads, and we don't use tracking cookies.</p>

      <h2>What other people see</h2>
      <p>
        Others see your public profile (name, photo, bio, what you help with, tools and reviews),
        your open requests with their approximate area, and the messages you send them. They don't
        see your email address, phone number or exact location.
      </p>

      <h2>Who else handles your data</h2>
      <ul>
        <li>
          <strong>Supabase</strong>: stores our database and handles logins and account emails.
        </li>
        <li>
          <strong>Vercel</strong>: hosts the website and the app's server functions.
        </li>
        <li>
          <strong>OpenAI</strong>: only when you press the AI buttons for a mission description or
          price suggestion. The mission text you entered is sent to OpenAI to write the suggestion.
        </li>
        <li>
          <strong>OpenStreetMap / Nominatim</strong>: show the maps and find addresses you search
          for. They see your IP address and what you searched.
        </li>
      </ul>
      <p>
        Some of these providers may process data outside the EU. Where they do, they are bound by
        the EU's standard contractual clauses or an equivalent safeguard.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your data while you have an account. When you delete your account, we delete your
        profile, your requests, your chats and the reviews about you right away. Backups are
        overwritten within 30 days. Reviews you wrote stay, without your name. Reports about safety
        are kept for up to 2 years so we can act on repeated problems.
      </p>

      <h2>Your rights</h2>
      <p>You can:</p>
      <ul>
        <li>see and correct your data (most of it in your Profile)</li>
        <li>
          delete your account and data at any time: Profile → <em>Delete my account</em>
        </li>
        <li>get a copy of your data, or object to how we use it, by emailing us</li>
        <li>
          complain to a data protection authority: in Italy, the Garante per la protezione dei dati
          personali (garanteprivacy.it)
        </li>
      </ul>
      <p>
        Write to <ContactLine /> and we'll answer within one month.
      </p>

      <h2>Age</h2>
      <p>Jagodoo is only for people aged 18 or over.</p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we'll update the date at the top. If the change is important,
        we'll tell you in the app.
      </p>
    </LegalPage>
  );
}
