<script lang="ts">
  import { arrotonda, statoObiettivo, type InfoNutriente, type ObiettivoNutriente, type Totale } from '../lib/nutrients';

  let { info, totale, obiettivo }: { info: InfoNutriente; totale: Totale; obiettivo: ObiettivoNutriente } = $props();

  const stato = $derived(statoObiettivo(totale.valore, obiettivo, info.unita));
  const suffisso = $derived(obiettivo.tipo === 'min' ? ' min' : obiettivo.tipo === 'max' ? ' max' : '');
</script>

<div class="riga">
  <div class="testa">
    <span class="nome">{info.label}</span>
    <span class="valori" class:rosso={stato.superato}>
      {arrotonda(totale.valore)}{#if obiettivo.valore !== null && obiettivo.tipo !== 'nessuno'}&nbsp;/ {arrotonda(obiettivo.valore)}{/if}
      {info.unita}{suffisso}
    </span>
  </div>
  {#if stato.percentuale !== null}
    <div class="barra" role="progressbar" aria-label={info.label} aria-valuenow={Math.round(stato.percentuale)} aria-valuemin={0} aria-valuemax={100}>
      <div class="pieno" style:width="{stato.percentuale}%" style:background={stato.superato ? 'var(--rosso)' : info.colore}></div>
    </div>
  {/if}
  {#if stato.superato}
    <p class="msg rosso">{stato.messaggio}</p>
  {/if}
  {#if totale.parziale}
    <p class="msg parziale">Dato parziale: alcuni alimenti non hanno questo valore</p>
  {/if}
</div>

<style>
  .riga {
    padding: 0.55rem 0;
  }
  .testa {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1rem;
  }
  .nome {
    font-weight: 600;
  }
  .valori {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .barra {
    margin-top: 0.4rem;
    height: 8px;
    border-radius: 999px;
    background: var(--track);
    overflow: hidden;
  }
  .pieno {
    height: 100%;
    border-radius: 999px;
    transition: width 0.3s ease;
  }
  .msg {
    margin: 0.3rem 0 0;
    font-size: 0.9rem;
  }
  .rosso {
    color: var(--rosso);
  }
  .parziale {
    color: var(--muted);
    font-size: 0.8rem;
  }
</style>
