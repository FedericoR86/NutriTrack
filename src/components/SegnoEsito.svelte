<script lang="ts">
  // ✓ / ↓ / ↑ disegnati con lo stesso tratto (spesso e con punte arrotondate), così hanno lo stesso stile.
  // Gli altri segni (~ per il sushi a stima, – per i giorni vuoti) restano testo.
  let { simbolo }: { simbolo: string } = $props();
</script>

{#if simbolo === '✓' || simbolo === '↓' || simbolo === '↑'}
  <svg class="segno-svg" viewBox="0 0 24 24" aria-label={simbolo === '✓' ? 'raggiunto' : simbolo === '↓' ? 'mancato' : 'superato'} role="img">
    {#if simbolo === '✓'}
      <path d="M4.5 12.5l5 5L19.5 6.5" />
    {:else if simbolo === '↓'}
      <path d="M12 4.5v15M6 13.5l6 6 6-6" />
    {:else}
      <path d="M12 19.5v-15M6 10.5l6-6 6 6" />
    {/if}
  </svg>
{:else}
  {simbolo}
{/if}

<style>
  .segno-svg {
    width: 1em;
    height: 1em;
    vertical-align: -0.12em;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
