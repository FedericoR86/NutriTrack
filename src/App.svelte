<script lang="ts">
  import Aggiornamento from './components/Aggiornamento.svelte';
  import Calcolo from './components/Calcolo.svelte';
  import Conferma from './components/Conferma.svelte';
  import Home from './components/Home.svelte';
  import Impostazioni from './components/Impostazioni.svelte';
  import Inserimento from './components/Inserimento.svelte';
  import Nutrienti from './components/Nutrienti.svelte';
  import Obiettivi from './components/Obiettivi.svelte';
  import Statistiche from './components/Statistiche.svelte';
  import { addDays, localDayKey } from './lib/date';
  import { creaBackup, ripristinaBackup, validaBackup } from './lib/db/backup';
  import { IMPOSTAZIONI_INIZIALI, db, type Impostazioni as DatiImpostazioni, type Pasto, type Voce } from './lib/db/db';
  import {
    aggiungiSushi,
    aggiungiVoce,
    eliminaVoce,
    leggiImpostazioni,
    modificaQuantita,
    pastoPerOra,
    salvaImpostazioni,
    spostaVoce,
    vociDelGiorno,
  } from './lib/db/diario';
  import type { Alimento } from './lib/foods';
  import { caricaProdotti } from './lib/foods/catalogo.svelte';

  type Vista = 'diario' | 'inserimento' | 'nutrienti' | 'statistiche' | 'obiettivi' | 'calcolo' | 'impostazioni';

  let vista = $state<Vista>('diario');
  let giorno = $state(localDayKey());
  let voci = $state<Voce[]>([]);
  let impostazioni = $state<DatiImpostazioni>(structuredClone(IMPOSTAZIONI_INIZIALI));
  let testoDaAnalizzare = $state('');
  let pastoScelto = $state<Pasto | null>(null);
  let apriCodice = $state(false);
  let errore = $state('');
  let messaggioDati = $state('');
  let persistente = $state<boolean | null>(null);
  let pronto = $state(false);

  async function carica() {
    try {
      voci = await vociDelGiorno(db, giorno);
    } catch (e) {
      errore = `Impossibile leggere il diario: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function avvio() {
    try {
      impostazioni = await leggiImpostazioni(db);
      await caricaProdotti(db);
      await carica();
      // Chiede al browser di non cancellare il diario quando serve spazio.
      if (navigator.storage?.persist) persistente = await navigator.storage.persist();
    } catch (e) {
      errore = `Impossibile aprire l'archivio: ${e instanceof Error ? e.message : String(e)}`;
    }
    pronto = true;
  }
  avvio();

  // ---- Tasto "indietro" (Android) ----
  // Cronologia: [uscita] [diario] [eventuale schermata aperta dal diario].
  // Indietro da una schermata torna al diario; indietro dal diario arriva a "uscita" e chiede conferma.
  // La voce "diario" si aggiunge al primo tocco: Chrome salta le voci create senza un'azione dell'utente.
  let livello = 0; // 1 = c'è una schermata aperta sopra il diario nella cronologia
  let guardia = false;

  history.replaceState({ nt: 'uscita' }, '');
  function armaGuardia() {
    if (guardia) return;
    // Sul telefono il dito che si appoggia (o che scorre) non conta ancora come "azione":
    // una voce aggiunta in quel momento verrebbe saltata e "indietro" uscirebbe senza chiedere.
    // Si aggiunge solo quando il tocco conta davvero (dito sollevato, tasto).
    const att = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    if (att && !att.isActive) return;
    guardia = true;
    history.pushState({ nt: 'diario' }, '');
  }
  addEventListener('pointerup', armaGuardia, { capture: true });
  addEventListener('click', armaGuardia, { capture: true });
  addEventListener('keydown', armaGuardia, { capture: true });

  function vai(nuova: Vista) {
    if (nuova === 'diario') return tornaAlDiario();
    armaGuardia();
    if (livello === 0) history.pushState({ nt: nuova }, '');
    else history.replaceState({ nt: nuova }, '');
    livello = 1;
    vista = nuova;
  }

  function tornaAlDiario() {
    if (livello === 1) {
      livello = 0;
      history.back();
    }
    vista = 'diario';
  }

  addEventListener('popstate', (e) => {
    const stato = (e.state as { nt?: string } | null)?.nt;
    if (stato === 'uscita') {
      vista = 'diario';
      livello = 0;
      // Finestra dell'app. Un'app web non può chiudersi da sola con un pulsante:
      // esce solo il tasto "indietro" del telefono, premuto di nuovo con la finestra aperta.
      uscitaAperta = true;
    } else if (
      stato === 'inserimento' ||
      stato === 'nutrienti' ||
      stato === 'statistiche' ||
      stato === 'obiettivi' ||
      stato === 'calcolo' ||
      stato === 'impostazioni'
    ) {
      vista = stato;
      livello = 1;
    } else {
      vista = 'diario';
      livello = 0;
    }
  });

  // Non è un <dialog> modale apposta: quello, con un altro "indietro", si chiuderebbe
  // invece di far uscire dall'app.
  let uscitaAperta = $state(false);
  function annullaUscita() {
    uscitaAperta = false;
    history.pushState({ nt: 'diario' }, '');
  }

  function cambiaGiorno(delta: number) {
    giorno = addDays(giorno, delta);
    carica();
  }

  async function salvaVoci(
    pasto: Pasto,
    righe: { alimento: Alimento; grammi: number; ml: number | null; stimato: boolean; testo: string }[],
  ) {
    for (const r of righe) {
      await aggiungiVoce(db, {
        giorno,
        pasto,
        alimento: r.alimento,
        grammi: r.grammi,
        ml: r.ml,
        stimato: r.stimato,
        testoOriginale: r.testo,
      });
    }
    await carica();
    tornaAlDiario();
  }

  async function azione(fn: () => Promise<unknown>) {
    try {
      await fn();
      await carica();
    } catch (e) {
      errore = e instanceof Error ? e.message : String(e);
    }
  }

  async function cambiaImpostazioni(nuove: DatiImpostazioni) {
    impostazioni = nuove;
    try {
      await salvaImpostazioni(db, nuove);
    } catch (e) {
      errore = `Impostazioni non salvate: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function esporta() {
    try {
      const backup = await creaBackup(db);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nutritrack-${localDayKey()}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      messaggioDati = `Esportate ${backup.voci.length} voci nel file ${a.download}.`;
    } catch (e) {
      messaggioDati = `Esportazione non riuscita: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function importa(file: File) {
    try {
      const dati = JSON.parse(await file.text());
      const problemi = validaBackup(dati);
      if (problemi.length > 0) {
        messaggioDati = `File non valido, il diario non è stato toccato:\n${problemi.slice(0, 5).join('\n')}`;
        return;
      }
      // prima di sostituire il diario chiede conferma con la finestra dell'app
      backupDaImportare = dati;
    } catch (e) {
      messaggioDati = `Importazione non riuscita: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  // .raw: il file resta un oggetto normale (Dexie non salva gli oggetti "osservati" di Svelte)
  let backupDaImportare = $state.raw<Parameters<typeof ripristinaBackup>[1] | null>(null);
  function annullaImportazione() {
    backupDaImportare = null;
    messaggioDati = 'Importazione annullata.';
  }
  async function confermaImportazione() {
    const dati = backupDaImportare;
    backupDaImportare = null;
    if (!dati) return;
    try {
      await ripristinaBackup(db, dati);
      impostazioni = await leggiImpostazioni(db);
      await caricaProdotti(db);
      await carica();
      messaggioDati = dati.voci.length === 1 ? 'Importata 1 voce.' : `Importate ${dati.voci.length} voci.`;
    } catch (e) {
      messaggioDati = `Importazione non riuscita: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
</script>

<main>
  {#if errore}
    <p class="errore" role="alert">
      {errore}
      <button type="button" onclick={() => (errore = '')}>Chiudi</button>
    </p>
  {/if}

  {#if uscitaAperta}
    <!-- un tocco fuori dalla finestra = Annulla -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="velo-uscita" onclick={(e) => e.target === e.currentTarget && annullaUscita()}>
      <div class="finestra-uscita" role="alertdialog" aria-modal="true" aria-labelledby="titolo-uscita"
        aria-describedby="testo-uscita">
        <h3 id="titolo-uscita">Vuoi uscire da NutriTrack?</h3>
        <p id="testo-uscita">Premi di nuovo <strong>indietro</strong> per uscire.<br />Il diario resta salvato sul telefono.</p>
        <button type="button" class="annulla-uscita" onclick={annullaUscita}>Annulla</button>
      </div>
    </div>
  {/if}

  {#if backupDaImportare}
    <Conferma
      titolo="Sostituire tutto il diario?"
      testo={`Il file contiene ${backupDaImportare.voci.length} ${backupDaImportare.voci.length === 1 ? 'voce' : 'voci'}. Il diario attuale verrà sostituito da quello del file.`}
      conferma="Sostituisci"
      onConferma={confermaImportazione}
      onAnnulla={annullaImportazione} />
  {/if}

  {#if !pronto}
    <p class="muted">Caricamento…</p>
  {:else if vista === 'diario'}
    <Home
      {giorno}
      {voci}
      {impostazioni}
      onGiorno={cambiaGiorno}
      onScrivi={(t, p) => {
        testoDaAnalizzare = t;
        pastoScelto = p;
        apriCodice = false;
        vai('inserimento');
      }}
      onSushi={(p, livello, soia, testo) =>
        azione(() => aggiungiSushi(db, { giorno, pasto: p, livello, soia, testoOriginale: testo }))}
      onCodice={(p) => {
        testoDaAnalizzare = '';
        pastoScelto = p;
        apriCodice = true;
        vai('inserimento');
      }}
      onModificaQuantita={(id, q) => azione(() => modificaQuantita(db, id, q))}
      onElimina={(id) => azione(() => eliminaVoce(db, id))}
      onSposta={(id, p) => azione(() => spostaVoce(db, id, p))}
      onTuttiNutrienti={() => vai('nutrienti')}
    />
  {:else if vista === 'inserimento'}
    <Inserimento
      testoIniziale={testoDaAnalizzare}
      pastoIniziale={pastoScelto ?? pastoPerOra(new Date().getHours())}
      codiceAperto={apriCodice}
      principale={impostazioni.principale}
      onSalva={salvaVoci}
      onAnnulla={tornaAlDiario}
    />
  {:else if vista === 'nutrienti'}
    <Nutrienti {giorno} {voci} {impostazioni} onIndietro={tornaAlDiario} />
  {:else if vista === 'statistiche'}
    <Statistiche {impostazioni} />
  {:else if vista === 'obiettivi'}
    <Obiettivi {impostazioni} onCambia={cambiaImpostazioni} onTuttiNutrienti={() => vai('nutrienti')} />
  {:else if vista === 'calcolo'}
    <Calcolo {giorno} {voci} {impostazioni}
      onAggiungi={(p, r) => salvaVoci(p, [{ ...r, stimato: false }])} />
  {:else if vista === 'impostazioni'}
    <Impostazioni {persistente} {messaggioDati} onEsporta={esporta} onImporta={importa} />
  {/if}
</main>

<Aggiornamento />

{#if vista !== 'inserimento'}
  <nav class="schede" aria-label="Sezioni">
    <button type="button" class:attiva={vista === 'diario' || vista === 'nutrienti'} onclick={tornaAlDiario}>
      <span aria-hidden="true" class="emoji">📖</span>
      <span aria-hidden="true" class="icona-svg linee"><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" /><path
            d="M5 7.5H3M5 12H3M5 16.5H3" /><path d="M9.5 7v3.5a1.5 1.5 0 0 0 3 0V7M11 12v5.5" /><path
            d="M16 7c-1.1 0-1.7 1.6-1.7 3.1 0 1.3.7 2.2 1.7 2.2v5.2" /></svg></span>Diario
    </button>
    <button type="button" class:attiva={vista === 'statistiche'} onclick={() => vai('statistiche')}>
      <span aria-hidden="true" class="emoji">📅</span>
      <span aria-hidden="true" class="icona-svg linee"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path
            d="M3.5 10h17M8 3v4M16 3v4" /><path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2" /></svg></span>Calendario
    </button>
    <button type="button" class:attiva={vista === 'obiettivi'} onclick={() => vai('obiettivi')}>
      <span aria-hidden="true" class="emoji">🎯</span>
      <span aria-hidden="true" class="icona-svg linee"><svg viewBox="0 0 24 24"><circle cx="11" cy="13" r="8.5" /><circle cx="11"
            cy="13" r="4.5" /><circle cx="11" cy="13" r="1" /><path d="M12 12l8-8M17 4h3v3" /></svg></span>Obiettivi
    </button>
    <button type="button" class:attiva={vista === 'calcolo'} onclick={() => vai('calcolo')}>
      <span aria-hidden="true" class="emoji">🧮</span>
      <span aria-hidden="true" class="icona-svg linee"><svg viewBox="0 0 24 24"><rect x="5" y="2.5" width="14" height="19" rx="2" /><rect
            x="8" y="5.5" width="8" height="3.5" rx=".5" /><path
            d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16h.01M12 16h.01M15.5 16h.01M8.5 19h.01M12 19h.01M15.5 19h.01" /></svg></span>Calcola
    </button>
    <button type="button" class:attiva={vista === 'impostazioni'} onclick={() => vai('impostazioni')}>
      <!-- icona "circle-ellipsis" di Lucide (lucide.dev, licenza ISC) -->
      <span aria-hidden="true" class="icona-svg"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="M17 12h.01" /><path
            d="M12 12h.01" /><path d="M7 12h.01" /></svg></span>Altro
    </button>
  </nav>
{/if}

<style>
  main {
    max-width: 34rem;
    margin: 0 auto;
    padding: max(1rem, env(safe-area-inset-top)) 1rem 6rem;
  }
  .errore {
    padding: 0.75rem;
    border-radius: 10px;
    background: color-mix(in srgb, var(--rosso) 20%, transparent);
  }
  .velo-uscita {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.55);
  }
  /* stessa finestra delle spiegazioni ⓘ (Info.svelte) */
  .finestra-uscita {
    width: min(22rem, calc(100% - 2rem));
    padding: 1.1rem 1.2rem 1rem;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    color: var(--text);
  }
  .finestra-uscita h3 {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
  }
  .finestra-uscita p {
    margin: 0 0 1rem;
    color: var(--muted);
    line-height: 1.45;
  }
  .finestra-uscita strong {
    color: var(--text);
  }
  .annulla-uscita {
    width: 100%;
    padding: 0.65rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .errore button {
    margin-left: 0.5rem;
  }
  .muted {
    color: var(--muted);
  }
  .schede {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    justify-content: center;
    padding: 0.3rem 0 max(0.3rem, env(safe-area-inset-bottom));
    background: var(--surface);
    border-top: 1px solid var(--border);
  }
  .schede button {
    flex: 1;
    max-width: 8.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    padding: 0.35rem 0;
    background: none;
    border: none;
    color: var(--muted);
    font: inherit;
    /* 5 pulsanti: scritta più piccola, così "Impostazioni" entra anche nei telefoni stretti */
    font-size: 0.72rem;
    min-width: 0;
    white-space: nowrap;
    cursor: pointer;
  }
  @media (max-width: 340px) {
    .schede button {
      font-size: 0.66rem;
    }
  }
  /* icona disegnata (SVG): stesso spazio delle emoji, così la scritta sotto resta alla stessa altezza */
  .schede button .icona-svg svg {
    width: 1.05em;
    height: 1.05em;
  }
  .schede button span {
    /* tutte le icone (emoji o disegnate) nello stesso spazio: le scritte restano allineate */
    display: flex;
    align-items: center;
    justify-content: center;
    height: 1.75rem;
    font-size: 1.2rem;
    filter: grayscale(1);
  }
  .schede button.attiva {
    color: var(--accent);
  }
  .schede button.attiva span {
    filter: none;
  }
  /* Icone a linee: si vedono solo nel tema Notturno (app.css); nel tema originale restano le emoji. */
  .schede button .linee {
    display: none;
  }
  .schede button .linee svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .schede button:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
