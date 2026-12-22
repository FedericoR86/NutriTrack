<script lang="ts">
  import { inVista } from '../lib/inVista';
  import type { Impostazioni } from '../lib/db/db';
  import { tuttiAlimenti } from '../lib/foods/catalogo.svelte';
  import { condividiFile, creaPdf, type GiornoPdf } from '../lib/pdf';

  let { giorni, impostazioni }: { giorni: GiornoPdf[]; impostazioni: Impostazioni } = $props();

  const CHIAVE_NOME = 'nutritrack-nome-pdf';
  let aperto = $state(false);
  let nome = $state(localStorage.getItem(CHIAVE_NOME) ?? '');
  let file = $state<File | null>(null);
  let lavoro = $state(false);
  let messaggio = $state('');

  // se cambia il giorno o la settimana, il PDF preparato non vale più
  $effect(() => {
    void giorni;
    file = null;
    messaggio = '';
  });

  const vuoto = $derived(giorni.every((g) => g.voci.length === 0 && g.acquaMl === 0));

  async function prepara() {
    lavoro = true;
    messaggio = '';
    try {
      localStorage.setItem(CHIAVE_NOME, nome.trim());
      file = await creaPdf({ giorni, impostazioni, alimenti: tuttiAlimenti(), nome });
    } catch (e) {
      messaggio = `PDF non creato: ${e instanceof Error ? e.message : String(e)}`;
    }
    lavoro = false;
  }

  // Safari apre la condivisione solo subito dopo un tocco: per questo "Invia" è un secondo tocco, a PDF già pronto
  async function invia() {
    if (!file) return;
    try {
      const esito = await condividiFile(file);
      messaggio = {
        condiviso: 'Inviato.',
        scaricato: 'Questo browser non sa condividere file: il PDF è stato scaricato.',
        annullato: 'Invio annullato.',
      }[esito];
    } catch (e) {
      messaggio = `Invio non riuscito: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
</script>

{#if !vuoto}
  {#if !aperto}
    <button type="button" class="apri" onclick={() => (aperto = true)}>📤 Condividi in PDF</button>
  {:else}
    <section class="box" use:inVista>
      <div class="testa">
        <strong>Condividi in PDF</strong>
        <button type="button" class="chiudi" aria-label="Chiudi" onclick={() => (aperto = false)}>✕</button>
      </div>
      <p class="spiega">
        {giorni.length > 1 ? 'Tutta la settimana' : 'Questo giorno'}: obiettivi, totali e cosa hai mangiato. Lo mandi tu, con
        WhatsApp, Mail o dove vuoi. L'app non lo invia a nessuno da sola.
      </p>
      <label class="nome">
        Nome da scrivere nel PDF <small>(facoltativo)</small>
        <input type="text" bind:value={nome} autocomplete="name" oninput={() => (file = null)} />
      </label>
      {#if !file}
        <button type="button" class="principale" disabled={lavoro} onclick={prepara}>
          {lavoro ? 'Preparo…' : '1. Prepara il PDF'}
        </button>
      {:else}
        <p class="pronto">✓ Pronto: {file.name}</p>
        <button type="button" class="principale" onclick={invia}>2. 📤 Invia</button>
      {/if}
      {#if messaggio}<p class="messaggio" role="status">{messaggio}</p>{/if}
    </section>
  {/if}
{/if}

<style>
  .apri {
    width: 100%;
    margin: 0 0 1rem;
    padding: 0.75rem;
    border: none;
    border-radius: 12px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .box {
    margin: 0 0 1rem;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: 16px;
    background: var(--surface);
  }
  .testa {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .chiudi {
    border: none;
    background: none;
    color: var(--muted);
    font-size: 1.1rem;
    cursor: pointer;
  }
  .spiega {
    margin: 0.4rem 0 0.8rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .nome {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.9rem;
  }
  .nome small {
    color: var(--muted);
  }
  .nome input {
    padding: 0.6rem;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  .principale {
    width: 100%;
    margin-top: 0.8rem;
    padding: 0.8rem;
    border: none;
    border-radius: 12px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .principale:disabled {
    opacity: 0.6;
  }
  .pronto {
    margin: 0.8rem 0 0;
    font-size: 0.85rem;
    color: var(--accent);
  }
  .messaggio {
    margin: 0.6rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
</style>
