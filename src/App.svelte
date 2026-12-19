<script lang="ts">
  import { formatItalianDate } from './lib/date';
  import { ALIMENTI, searchFoods, type Alimento } from './lib/foods';
  import FoodDetail from './lib/foods/FoodDetail.svelte';

  const today = new Date();

  let testo = $state('');
  let scelto = $state<Alimento | null>(null);
  const risultati = $derived(searchFoods(ALIMENTI, testo));

  function scegli(a: Alimento) {
    scelto = a;
  }
</script>

<main>
  <header>
    <h1>NutriTrack</h1>
    <p class="date">{formatItalianDate(today)}</p>
  </header>

  <section class="card">
    <h2>Passo 2: archivio alimenti</h2>
    <p class="muted">
      {ALIMENTI.length} alimenti con valori USDA. Cerca un alimento e toccalo per vedere i valori. Il diario
      arriva nei prossimi passi.
    </p>

    <label for="cerca">Cerca un alimento</label>
    <input
      id="cerca"
      type="search"
      placeholder="es. pollo, patate, olio evo"
      autocomplete="off"
      bind:value={testo}
      oninput={() => (scelto = null)}
    />

    {#if testo.trim() && risultati.length === 0}
      <p class="muted">Nessun alimento trovato per “{testo}”.</p>
    {/if}

    {#if risultati.length > 0 && !scelto}
      <ul class="risultati">
        {#each risultati as r (r.alimento.id)}
          <li>
            <button type="button" onclick={() => scegli(r.alimento)}>
              <span>{r.alimento.nome}</span>
              <span class="muted">{r.alimento.per100g.proteine?.toLocaleString('it-IT')} g prot · {r.alimento.per100g.kcal} kcal</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    {#if scelto}
      <button type="button" class="link" onclick={() => (scelto = null)}>← torna ai risultati</button>
      <FoodDetail alimento={scelto} />
    {/if}
  </section>

  <footer class="muted">
    Dati: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central (fdc.nal.usda.gov).
  </footer>
</main>

<style>
  main {
    max-width: 32rem;
    margin: 0 auto;
    padding: max(1rem, env(safe-area-inset-top)) 1rem 2rem;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    color: var(--accent);
  }
  .date {
    margin: 0.25rem 0 1rem;
    color: var(--muted);
  }
  .date::first-letter {
    text-transform: uppercase;
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1rem;
    margin-bottom: 1rem;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.1rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.9rem;
  }
  label {
    display: block;
    margin-top: 0.75rem;
    font-weight: 600;
  }
  input {
    width: 100%;
    margin-top: 0.35rem;
    padding: 0.65rem 0.75rem;
    font: inherit;
    font-size: 16px; /* evita lo zoom automatico su iPhone */
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .risultati {
    list-style: none;
    margin: 0.5rem 0 0;
    padding: 0;
  }
  .risultati button {
    width: 100%;
    min-height: 44px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 0.5rem 0.25rem;
    background: none;
    border: none;
    border-bottom: 1px solid var(--border);
    color: var(--text);
    text-align: left;
    cursor: pointer;
  }
  .link {
    margin-top: 0.75rem;
    padding: 0.25rem 0;
    background: none;
    border: none;
    color: var(--accent);
    cursor: pointer;
  }
  footer {
    font-size: 0.8rem;
    text-align: center;
  }
</style>
