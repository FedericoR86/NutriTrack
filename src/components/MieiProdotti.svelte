<script lang="ts">
  import { db, type Prodotto } from '../lib/db/db';
  import { eliminaProdotto, mieiProdotti } from '../lib/foods/catalogo.svelte';
  import { trascina } from '../lib/trascina';
  import Conferma from './Conferma.svelte';
  import { filtraProdotti } from '../lib/cercaProdotti';
  /**
   * Se c'è, un prodotto si può tenere premuto e trascinare sulla casella "Alimento" di Calcola
   * (l'elemento con data-lascia-alimento): viene scelto senza doverlo scrivere.
   */
  let { onScegli }: { onScegli?: (p: Prodotto) => void } = $props();

  // "Elimina" apre la finestra di conferma dell'app; se qualcosa va storto, un messaggio nello stesso stile
  let aperta = $state(false);
  let cerca = $state('');
  const trovati = $derived(filtraProdotti(mieiProdotti(), cerca));
  let daTogliere = $state<{ id: string; nome: string } | null>(null);
  let errore = $state('');
  async function togli() {
    const p = daTogliere;
    daTogliere = null;
    if (!p) return;
    try {
      await eliminaProdotto(db, p.id);
    } catch (e) {
      errore = e instanceof Error ? e.message : String(e);
    }
  }
</script>

{#if daTogliere}
  <Conferma titolo="Eliminare da I miei prodotti?" testo={daTogliere.nome} onConferma={togli}
    onAnnulla={() => (daTogliere = null)} />
{:else if errore}
  <Conferma titolo="Prodotto non eliminato" testo={errore} onAnnulla={() => (errore = '')} />
{/if}

<!-- tendina: chiusa all'inizio, si apre toccando il titolo -->
<h2>
  <button type="button" class="tendina" aria-expanded={aperta} onclick={() => (aperta = !aperta)}>
    <span>I miei prodotti{#if mieiProdotti().length > 0}<span class="quanti">&nbsp;({mieiProdotti().length})</span>{/if}</span>
    <span class="freccia" aria-hidden="true">›</span>
  </button>
</h2>
{#if !aperta}
  <!-- chiusa: niente elenco -->
{:else if mieiProdotti().length === 0}
  <p class="muted">Nessun prodotto salvato. Aggiungili da un pasto con il pulsante del codice a barre.</p>
{:else}
  <input class="cerca" type="search" bind:value={cerca} placeholder="Cerca per nome o codice a barre"
    aria-label="Cerca in I miei prodotti" enterkeyhint="search"
    onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  {#if trovati.length === 0}
    <p class="muted">Nessun prodotto trovato per “{cerca.trim()}”.</p>
  {/if}
  <ul class="prodotti">
    {#each trovati as p (p.id)}
      {#if onScegli}
        <li class="trascinabile" use:trascina={{ nome: p.nome, attributo: 'lascia-alimento', onLascia: () => onScegli(p) }}>
          <span>{p.nome}<br /><small class="muted">cod. {p.fonte.codice}{p.fonte.modificato ? ' · valori corretti da te' : ''}</small></span>
          <button type="button" onclick={() => (daTogliere = { id: p.id, nome: p.nome })}>Elimina</button>
        </li>
      {:else}
        <li>
          <span>{p.nome}<br /><small class="muted">cod. {p.fonte.codice}{p.fonte.modificato ? ' · valori corretti da te' : ''}</small></span>
          <button type="button" onclick={() => (daTogliere = { id: p.id, nome: p.nome })}>Elimina</button>
        </li>
      {/if}
    {/each}
  </ul>
  {#if onScegli}
    <p class="muted piccolo">Tieni premuto un prodotto e trascinalo sulla casella <strong>Alimento</strong> per usarlo nel calcolo.</p>
  {/if}
  <p class="muted piccolo">Eliminare un prodotto non cambia le voci già salvate nel diario.</p>
{/if}

<style>
  h2 {
    margin: 1.8rem 0 0.3rem;
    font-size: 1.1rem;
  }
  .tendina {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  /* come la casella "Alimento" di Calcola; 16px evita lo zoom automatico dell'iPhone */
  .cerca {
    width: 100%;
    box-sizing: border-box;
    margin: 0.3rem 0 0.2rem;
    padding: 0.55rem 0.6rem;
    font: inherit;
    font-size: 16px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .quanti {
    color: var(--muted);
    font-weight: 400;
  }
  .freccia {
    font-size: 1.5rem;
    line-height: 1;
    color: var(--muted);
    transition: transform 0.15s;
  }
  .tendina[aria-expanded='true'] .freccia {
    transform: rotate(90deg);
  }
  .muted {
    color: var(--muted);
    margin: 0.2rem 0;
  }
  .piccolo {
    font-size: 0.85rem;
  }
  .prodotti {
    list-style: none;
    margin: 0.4rem 0;
    padding: 0;
  }
  .prodotti li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border);
  }
  /* tenere premuto non deve selezionare il testo o aprire il menu del telefono */
  .trascinabile {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .trascinabile:global(.trascinata) {
    opacity: 0.35;
  }
  .prodotti button {
    padding: 0.35rem 0.7rem;
    background: none;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--rosso);
    font: inherit;
    cursor: pointer;
  }
</style>
