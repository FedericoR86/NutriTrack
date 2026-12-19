<script lang="ts">
  import { relativeDayLabel, shortItalianDate } from '../lib/date';
  import type { Impostazioni, Voce } from '../lib/db/db';
  import { NUTRIENTI_HOME, calcolaTotali } from '../lib/nutrients';
  import Barra from './Barra.svelte';

  let { giorno, voci, impostazioni, onIndietro }: { giorno: string; voci: Voce[]; impostazioni: Impostazioni; onIndietro: () => void } =
    $props();

  const totali = $derived(calcolaTotali(voci));
</script>

<header class="barra-titolo">
  <button type="button" class="indietro" aria-label="Indietro" onclick={onIndietro}>←</button>
  <div>
    <h1>Tutti i nutrienti</h1>
    <p>{relativeDayLabel(giorno)} · {shortItalianDate(giorno)}</p>
  </div>
  <span></span>
</header>

{#each NUTRIENTI_HOME as info (info.key)}
  <Barra {info} totale={totali[info.key]} obiettivo={impostazioni.obiettivi[info.key]} />
{/each}

<p class="nota">
  Carboidrati: valori USDA con la fibra inclusa (le etichette italiane la escludono). Sale calcolato dal sodio × 2,5.
  {voci.length} {voci.length === 1 ? 'alimento' : 'alimenti'} nel giorno.
</p>

<style>
  .barra-titolo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    text-align: center;
    margin-bottom: 1rem;
  }
  h1 {
    margin: 0;
    font-size: 1.3rem;
  }
  .barra-titolo p {
    margin: 0;
    color: var(--muted);
  }
  .indietro {
    width: 44px;
    height: 44px;
    font-size: 1.4rem;
    background: none;
    border: none;
    color: var(--muted);
    cursor: pointer;
  }
  .nota {
    margin-top: 1.2rem;
    color: var(--muted);
    font-size: 0.85rem;
  }
</style>
