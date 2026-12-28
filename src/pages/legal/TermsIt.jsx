// Bozza dei termini di utilizzo, versione italiana di TermsEn.jsx.
// Da far verificare a un legale prima del lancio, e da aggiornare quando
// arrivano i pagamenti nell'app. Tenere allineate le due versioni.

import { LEGAL } from "../../config/brand";
import LegalPage, { fill, ContactLine } from "./LegalPage";

export default function TermsIt() {
  return (
    <LegalPage title="Termini di utilizzo">
      <p>
        Questi termini valgono quando usi Jagodoo, sul sito o nell'app. Creando un account li
        accetti. Jagodoo è gestito da {fill(LEGAL.operator)}, {fill(LEGAL.address)}.
      </p>

      <h2>1. Cos'è Jagodoo</h2>
      <p>
        Jagodoo è un luogo dove pubblicare ciò per cui ti serve aiuto e trovare persone vicine che
        possono darti una mano. Noi forniamo solo la piattaforma. L'accordo su un'attività è tra
        chi l'ha pubblicata e chi aiuta. Gli aiutanti non sono nostri dipendenti né collaboratori,
        e non svolgiamo noi le attività.
      </p>

      <h2>2. Il tuo account</h2>
      <ul>
        <li>Devi avere almeno 18 anni.</li>
        <li>Usa il tuo vero nome e tieni un solo account.</li>
        <li>Custodisci la tua password. Sei responsabile di ciò che accade nel tuo account.</li>
      </ul>

      <h2>3. Pubblicare richieste</h2>
      <p>Le richieste devono essere lecite, oneste e sicure. Non pubblicare richieste per:</p>
      <ul>
        <li>attività illegali, pericolose o che richiedono un'abilitazione che l'aiutante potrebbe non avere</li>
        <li>servizi sessuali, armi, droghe o farmaci che richiedono ricetta</li>
        <li>qualsiasi cosa che possa danneggiare o ingannare altre persone</li>
      </ul>
      <p>Possiamo rimuovere le richieste che non rispettano queste regole.</p>

      <h2>4. Aiutare</h2>
      <p>
        Se aiuti, sei responsabile di svolgere l'attività con cura, di avere le capacità e gli
        attrezzi che dichiari, e delle eventuali imposte su quanto guadagni. Se un'attività
        richiede un'abilitazione o un'assicurazione, spetta a te averla.
      </p>

      <h2>5. Accordo, completamento e pagamento</h2>
      <p>
        Chi pubblica sceglie un aiutante nella chat. Quando l'attività è finita, entrambi premono
        "Conferma fatto". Per ora prezzo e pagamento si concordano e si regolano direttamente tra
        voi due, e Jagodoo non gestisce il denaro. Quando i pagamenti nell'app saranno disponibili,
        si applicheranno condizioni aggiuntive, che ti mostreremo prima.
      </p>

      <h2>6. Sicurezza</h2>
      <ul>
        <li>Condividi l'indirizzo esatto solo quando ti senti a tuo agio, nella chat.</li>
        <li>Incontratevi in luoghi pubblici quando ha senso, e fidati del tuo istinto.</li>
        <li>Non pagare e non condividere dati bancari prima che l'attività sia concordata.</li>
        <li>
          Usa <em>Segnala</em> e <em>Blocca</em> se qualcosa non va. In caso di emergenza chiama
          il 112.
        </li>
      </ul>

      <h2>7. Recensioni</h2>
      <p>
        Le recensioni si possono lasciare solo dopo un'attività completata. Devono essere oneste e
        rispettose. Non offrire né chiedere nulla in cambio di una recensione.
      </p>

      <h2>8. I tuoi contenuti</h2>
      <p>
        I contenuti che pubblichi restano tuoi. Ci autorizzi a mostrarli in Jagodoo perché il
        servizio possa funzionare. Non pubblicare nulla che tu non abbia il diritto di condividere,
        o che sia offensivo o ingannevole.
      </p>

      <h2>9. Cosa non è consentito</h2>
      <ul>
        <li>molestie, minacce, discriminazioni o odio</li>
        <li>spam, truffe, o spostare le conversazioni altrove per evitare le funzioni di sicurezza</li>
        <li>profili falsi o recensioni false</li>
        <li>tentare di danneggiare, sovraccaricare o aggirare la sicurezza dell'app</li>
      </ul>

      <h2>10. Sospensione degli account</h2>
      <p>
        Se qualcuno viola questi termini o mette a rischio altre persone, possiamo rimuovere i suoi
        contenuti, oppure limitare, sospendere o chiudere il suo account. Puoi chiudere il tuo
        account in qualsiasi momento: Profilo → <em>Elimina il mio account</em>.
      </p>

      <h2>11. Responsabilità</h2>
      <p>
        Ci impegniamo a mantenere Jagodoo funzionante e sicuro, ma non possiamo garantire che ogni
        utente, richiesta o attività sia come descritto. Nei limiti consentiti dalla legge, non
        siamo responsabili delle attività in sé, né di perdite o danni causati da altri utenti.
        Nulla in questi termini limita i diritti che la legge ti riconosce come consumatore e che
        non possono essere limitati.
      </p>

      <h2>12. Modifiche e legge applicabile</h2>
      <p>
        Possiamo aggiornare questi termini. Se una modifica è importante, te lo diremo nell'app
        prima che entri in vigore. Questi termini sono regolati dalla legge italiana, ferma restando
        la tutela che la legge del tuo Paese ti garantisce come consumatore.
      </p>

      <h2>Contatti</h2>
      <p>
        <ContactLine />
      </p>
    </LegalPage>
  );
}
