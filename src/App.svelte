<script lang="ts">
  import Home from './components/Home.svelte';
  import Inserimento from './components/Inserimento.svelte';
  import Nutrienti from './components/Nutrienti.svelte';
  import Obiettivi from './components/Obiettivi.svelte';
  import { addDays, localDayKey } from './lib/date';
  import { creaBackup, ripristinaBackup, validaBackup } from './lib/db/backup';
  import { IMPOSTAZIONI_INIZIALI, db, type Impostazioni, type Pasto, type Voce } from './lib/db/db';
  import {
    aggiungiVoce,
    eliminaVoce,
    leggiImpostazioni,
    modificaQuantita,
    pastoPerOra,
    salvaImpostazioni,
    vociDelGiorno,
  } from './lib/db/diario';
  import type { Alimento } from './lib/foods';

  type Vista = 'diario' | 'inserimento' | 'nutrienti' | 'obiettivi';

  let vista = $state<Vista>('diario');
  let giorno = $state(localDayKey());
  let voci = $state<Voce[]>([]);
  let impostazioni = $state<Impostazioni>(structuredClone(IMPOSTAZIONI_INIZIALI));
  let testoDaAnalizzare = $state('');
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
      await carica();
      // Chiede al browser di non cancellare il diario quando serve spazio.
      if (navigator.storage?.persist) persistente = await navigator.storage.persist();
    } catch (e) {
      errore = `Impossibile aprire l'archivio: ${e instanceof Error ? e.message : String(e)}`;
    }
    pronto = true;
  }
  avvio();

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
    vista = 'diario';
  }

  async function azione(fn: () => Promise<unknown>) {
    try {
      await fn();
      await carica();
    } catch (e) {
      errore = e instanceof Error ? e.message : String(e);
    }
  }

  async function cambiaImpostazioni(nuove: Impostazioni) {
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
      if (!confirm(`Il file contiene ${dati.voci.length} voci. Sostituire tutto il diario attuale?`)) {
        messaggioDati = 'Importazione annullata.';
        return;
      }
      await ripristinaBackup(db, dati);
      impostazioni = await leggiImpostazioni(db);
      await carica();
      messaggioDati = `Importate ${dati.voci.length} voci.`;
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

  {#if !pronto}
    <p class="muted">Caricamento…</p>
  {:else if vista === 'diario'}
    <Home
      {giorno}
      {voci}
      {impostazioni}
      onGiorno={cambiaGiorno}
      onScrivi={(t) => {
        testoDaAnalizzare = t;
        vista = 'inserimento';
      }}
      onModificaQuantita={(id, q) => azione(() => modificaQuantita(db, id, q))}
      onElimina={(id) => azione(() => eliminaVoce(db, id))}
      onTuttiNutrienti={() => (vista = 'nutrienti')}
    />
  {:else if vista === 'inserimento'}
    <Inserimento
      testoIniziale={testoDaAnalizzare}
      pastoIniziale={pastoPerOra(new Date().getHours())}
      principale={impostazioni.principale}
      onSalva={salvaVoci}
      onAnnulla={() => (vista = 'diario')}
    />
  {:else if vista === 'nutrienti'}
    <Nutrienti {giorno} {voci} {impostazioni} onIndietro={() => (vista = 'diario')} />
  {:else if vista === 'obiettivi'}
    <Obiettivi
      {impostazioni}
      {persistente}
      {messaggioDati}
      onCambia={cambiaImpostazioni}
      onTuttiNutrienti={() => (vista = 'nutrienti')}
      onEsporta={esporta}
      onImporta={importa}
    />
  {/if}
</main>

{#if vista !== 'inserimento'}
  <nav class="schede" aria-label="Sezioni">
    <button type="button" class:attiva={vista === 'diario' || vista === 'nutrienti'} onclick={() => (vista = 'diario')}>
      <span aria-hidden="true">📖</span>Diario
    </button>
    <button type="button" disabled aria-label="Statistiche, in arrivo"><span aria-hidden="true">📊</span>Statistiche<small>presto</small></button>
    <button type="button" class:attiva={vista === 'obiettivi'} onclick={() => (vista = 'obiettivi')}>
      <span aria-hidden="true">🎯</span>Obiettivi
    </button>
    <button type="button" disabled aria-label="Integratori, in arrivo"><span aria-hidden="true">💊</span>Integratori<small>presto</small></button>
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
    font-size: 0.8rem;
    cursor: pointer;
  }
  .schede button span {
    font-size: 1.2rem;
    filter: grayscale(1);
  }
  .schede button.attiva {
    color: var(--accent);
  }
  .schede button.attiva span {
    filter: none;
  }
  .schede button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .schede small {
    font-size: 0.65rem;
  }
</style>
