// Bozza di informativa privacy (GDPR), versione italiana di PrivacyEn.jsx.
// Da far verificare a un legale prima del lancio. Tenere allineate le due versioni.

import { LEGAL } from "../../config/brand";
import LegalPage, { fill, ContactLine } from "./LegalPage";

export default function PrivacyIt() {
  return (
    <LegalPage title="Informativa privacy">
      <p>
        Jagodoo mette in contatto chi ha bisogno di una mano con persone vicine che possono aiutare.
        Questa pagina spiega quali dati conserviamo su di te, perché, chi altro li tratta e quali
        sono i tuoi diritti.
      </p>

      <h2>Titolare del trattamento</h2>
      <p>
        Jagodoo è gestito da {fill(LEGAL.operator)}, {fill(LEGAL.address)} ("noi"), titolare del
        trattamento dei tuoi dati personali ai sensi del Regolamento UE 2016/679 (GDPR). Contatto:{" "}
        <ContactLine />.
      </p>

      <h2>Quali dati conserviamo</h2>
      <ul>
        <li>
          <strong>Il tuo account:</strong> indirizzo email e password (conservata solo in forma
          cifrata).
        </li>
        <li>
          <strong>Il tuo profilo:</strong> nome, link alla foto, breve descrizione, in cosa puoi
          aiutare, i tuoi attrezzi e caratteristiche, quando sei disponibile e, se la imposti, la
          tua zona da aiutante. La zona è salvata solo in modo approssimativo, a circa 100 metri.
        </li>
        <li>
          <strong>Le tue richieste:</strong> di cosa hai bisogno, il prezzo e una posizione
          approssimativa (circa 100 metri, mai l'indirizzo esatto).
        </li>
        <li>
          <strong>Le tue chat:</strong> i messaggi che invii e ricevi, e chi ha scelto chi come
          aiutante.
        </li>
        <li>
          <strong>Recensioni, segnalazioni e blocchi</strong> che fai o ricevi.
        </li>
        <li>
          <strong>La tua posizione:</strong> solo se la consenti. Il tuo dispositivo la usa per
          mostrare quanto distano le richieste. Non viene salvata, a meno che tu non la scelga come
          posizione di una richiesta o come tua zona da aiutante.
        </li>
        <li>
          <strong>Dati tecnici:</strong> orari di accesso e indirizzi IP nei registri dei server
          dei nostri fornitori, conservati per motivi di sicurezza.
        </li>
      </ul>

      <h2>Perché li usiamo e su quale base giuridica</h2>
      <ul>
        <li>
          Per farti usare Jagodoo: account, richieste, abbinamenti, chat e recensioni (esecuzione
          del contratto con te).
        </li>
        <li>
          Per la sicurezza di tutti: gestione di segnalazioni e blocchi, prevenzione di frodi e
          abusi (nostro legittimo interesse).
        </li>
        <li>
          Posizione del dispositivo e notifiche, solo con il tuo permesso (consenso). Puoi
          revocarlo in qualsiasi momento dalle impostazioni del dispositivo o del browser.
        </li>
      </ul>
      <p>
        Non vendiamo i tuoi dati, non mostriamo pubblicità e non usiamo cookie di tracciamento.
      </p>

      <h2>Cosa vedono gli altri</h2>
      <p>
        Gli altri vedono il tuo profilo pubblico (nome, foto, descrizione, in cosa aiuti, attrezzi
        e recensioni), le tue richieste aperte con la zona approssimativa e i messaggi che invii
        loro. Non vedono il tuo indirizzo email, il tuo numero di telefono né la tua posizione
        esatta.
      </p>

      <h2>Chi altro tratta i tuoi dati</h2>
      <ul>
        <li>
          <strong>Supabase</strong>: ospita il nostro database e gestisce gli accessi e le email
          dell'account.
        </li>
        <li>
          <strong>Vercel</strong>: ospita il sito e le funzioni server dell'app.
        </li>
        <li>
          <strong>OpenAI</strong>: solo quando premi i pulsanti AI per la descrizione o il prezzo
          di una richiesta. Il testo della richiesta che hai inserito viene inviato a OpenAI per
          scrivere il suggerimento.
        </li>
        <li>
          <strong>OpenStreetMap / Nominatim</strong>: mostrano le mappe e trovano gli indirizzi che
          cerchi. Vedono il tuo indirizzo IP e cosa hai cercato.
        </li>
      </ul>
      <p>
        Alcuni di questi fornitori possono trattare dati fuori dall'Unione Europea. In tal caso sono
        vincolati dalle clausole contrattuali standard dell'UE o da una garanzia equivalente.
      </p>

      <h2>Per quanto tempo li conserviamo</h2>
      <p>
        Conserviamo i tuoi dati finché hai un account. Quando elimini l'account, cancelliamo subito
        il tuo profilo, le tue richieste, le tue chat e le recensioni su di te. Le copie di backup
        vengono sovrascritte entro 30 giorni. Le recensioni che hai scritto restano, senza il tuo
        nome. Le segnalazioni di sicurezza sono conservate fino a 2 anni, per poter intervenire in
        caso di problemi ripetuti.
      </p>

      <h2>I tuoi diritti</h2>
      <p>Puoi:</p>
      <ul>
        <li>vedere e correggere i tuoi dati (in gran parte dal tuo Profilo)</li>
        <li>
          eliminare il tuo account e i tuoi dati in qualsiasi momento: Profilo →{" "}
          <em>Elimina il mio account</em>
        </li>
        <li>ottenere una copia dei tuoi dati, oppure opporti al loro uso, scrivendoci</li>
        <li>
          proporre reclamo al Garante per la protezione dei dati personali (garanteprivacy.it)
        </li>
      </ul>
      <p>
        Scrivi a <ContactLine /> e ti risponderemo entro un mese.
      </p>

      <h2>Età</h2>
      <p>Jagodoo è riservato a persone che hanno compiuto 18 anni.</p>

      <h2>Modifiche</h2>
      <p>
        Se modifichiamo questa informativa, aggiorniamo la data in alto. Se la modifica è
        importante, te lo diremo nell'app.
      </p>
    </LegalPage>
  );
}
