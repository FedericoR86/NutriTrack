<script lang="ts">
  import type { Impostazioni } from '../lib/db/db';
  import ResocontoGiorno from './ResocontoGiorno.svelte';
  import ResocontoSettimana from './ResocontoSettimana.svelte';

  let { impostazioni }: { impostazioni: Impostazioni } = $props();
  let vista = $state<'giorno' | 'settimana'>('giorno');
</script>

<div class="interruttore" role="group" aria-label="Vista del resoconto">
  <button type="button" aria-pressed={vista === 'giorno'} onclick={() => (vista = 'giorno')}>Giorno</button>
  <button type="button" aria-pressed={vista === 'settimana'} onclick={() => (vista = 'settimana')}>Settimana</button>
</div>

{#if vista === 'giorno'}
  <ResocontoGiorno {impostazioni} />
{:else}
  <ResocontoSettimana {impostazioni} />
{/if}

<style>
  .interruttore {
    display: flex;
    padding: 3px;
    margin: 0 0 1rem;
    border-radius: 12px;
    background: var(--surface);
  }
  .interruttore button {
    flex: 1;
    padding: 0.5rem;
    border: none;
    border-radius: 9px;
    background: none;
    color: var(--muted);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .interruttore button[aria-pressed='true'] {
    background: var(--bg);
    color: var(--text);
  }
</style>
