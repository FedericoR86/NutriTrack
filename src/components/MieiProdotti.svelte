<script lang="ts">
  import { db, type Prodotto } from '../lib/db/db';
  import { eliminaProdotto, mieiProdotti } from '../lib/foods/catalogo.svelte';
  import { trascina } from '../lib/trascina';
  import Conferma from './Conferma.svelte';

  /**
   * Se c'è, un prodotto si può tenere premuto e trascinare sulla casella "Alimento" di Calcola
   * (l'elemento con data-lascia-alimento): viene scelto senza doverlo scrivere.
   */
  let { onScegli }: { onScegli?: (p: Prodotto) => void } = $props();

  // "Elimina" apre la finestra di conferma dell'app; se qualcosa va storto, un messaggio nello stesso stile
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

<h2>I miei prodotti</h2>
{#if mieiProdotti().length === 0}
  <p class="muted">Nessun prodotto salvato. Aggiungili da un pasto con il pulsante del codice a barre.</p>
{:else}
  <ul class="prodotti">
    {#each mieiProdotti() as p (p.id)}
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
