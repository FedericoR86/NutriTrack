<script lang="ts">
  import { db } from '../lib/db/db';
  import { eliminaProdotto, mieiProdotti } from '../lib/foods/catalogo.svelte';

  async function togli(id: string, nome: string) {
    if (!confirm(`Eliminare “${nome}” da I miei prodotti?`)) return;
    try {
      await eliminaProdotto(db, id);
    } catch (e) {
      alert(`Prodotto non eliminato: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
</script>

<h2>I miei prodotti</h2>
{#if mieiProdotti().length === 0}
  <p class="muted">Nessun prodotto salvato. Aggiungili da un pasto con il pulsante del codice a barre.</p>
{:else}
  <ul class="prodotti">
    {#each mieiProdotti() as p (p.id)}
      <li>
        <span>{p.nome}<br /><small class="muted">cod. {p.fonte.codice}{p.fonte.modificato ? ' · valori corretti da te' : ''}</small></span>
        <button type="button" onclick={() => togli(p.id, p.nome)}>Elimina</button>
      </li>
    {/each}
  </ul>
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
