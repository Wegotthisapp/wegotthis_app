// Draft terms of use. Have them checked by a lawyer before launch, and update
// the payments section when in-app payments go live.

import { LEGAL } from "../../config/brand";
import LegalPage, { fill, ContactLine } from "./LegalPage";

export default function TermsEn() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms apply when you use Jagodoo, on the website or in the app. By creating an
        account you agree to them. Jagodoo is run by {fill(LEGAL.operator)}, {fill(LEGAL.address)}.
      </p>

      <h2>1. What Jagodoo is</h2>
      <p>
        Jagodoo is a place to post what you need help with and to find people nearby who can help.
        We provide the platform only. The agreement about a mission is between the person who posted
        it and the helper. Helpers are not our employees or contractors, and we don't do the missions
        ourselves.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be 18 or older.</li>
        <li>Use your real name, and keep only one account.</li>
        <li>Keep your password safe. You're responsible for what happens in your account.</li>
      </ul>

      <h2>3. Posting requests</h2>
      <p>Requests must be legal, honest and safe. Don't post requests for:</p>
      <ul>
        <li>anything illegal, dangerous or requiring a licence the helper may not have</li>
        <li>sexual services, weapons, drugs, or medicines that need a prescription</li>
        <li>anything that would harm or deceive someone else</li>
      </ul>
      <p>We may remove requests that break these rules.</p>

      <h2>4. Helping</h2>
      <p>
        If you help, you're responsible for doing the mission with care, for having the skills and
        tools you say you have, and for any taxes on what you earn. If a mission needs a licence or
        insurance, it's up to you to have it.
      </p>

      <h2>5. Agreeing, completing and paying</h2>
      <p>
        The poster accepts one helper in the chat. When the mission is done, both press "Confirm
        done". For now, the price and payment are agreed and settled directly between the two of
        you, and Jagodoo doesn't handle the money. When payments inside the app become available,
        extra terms will apply, and we'll show them to you first.
      </p>

      <h2>6. Staying safe</h2>
      <ul>
        <li>Share your exact address only when you're comfortable, in the chat.</li>
        <li>Meet in public where it makes sense, and trust your instincts.</li>
        <li>Never pay or share bank details before the mission is agreed.</li>
        <li>
          Use <em>Report</em> and <em>Block</em> if something feels wrong. In an emergency, call
          112.
        </li>
      </ul>

      <h2>7. Reviews</h2>
      <p>
        Reviews can only be left after a completed mission. Keep them honest and respectful. Don't
        offer or ask for anything in exchange for a review.
      </p>

      <h2>8. What you post</h2>
      <p>
        You keep the rights to what you post. You allow us to show it in Jagodoo so the service can
        work. Don't post anything that you don't have the right to share, or that is offensive or
        misleading.
      </p>

      <h2>9. Not allowed</h2>
      <ul>
        <li>harassment, threats, discrimination or hate</li>
        <li>spam, scams, or taking conversations elsewhere to avoid safety features</li>
        <li>fake profiles or fake reviews</li>
        <li>trying to break, overload or get around the app's security</li>
      </ul>

      <h2>10. Suspending accounts</h2>
      <p>
        If someone breaks these terms or puts others at risk, we may remove their content, or limit,
        suspend or close their account. You can close your own account at any time: Profile →{" "}
        <em>Delete my account</em>.
      </p>

      <h2>11. Responsibility</h2>
      <p>
        We work to keep Jagodoo running and safe, but we can't guarantee that every user, request or
        mission is as described. To the extent the law allows, we aren't responsible for the missions
        themselves, or for loss or damage caused by other users. Nothing in these terms limits
        rights you have as a consumer that the law doesn't allow us to limit.
      </p>

      <h2>12. Changes and law</h2>
      <p>
        We may update these terms. If a change is important, we'll tell you in the app before it
        applies. These terms are governed by the law of {fill(LEGAL.country)}, without taking away
        the protection the law of your own country gives you as a consumer.
      </p>

      <h2>Contact</h2>
      <p>
        <ContactLine />
      </p>
    </LegalPage>
  );
}
