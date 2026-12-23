<script lang="ts">
  // Piccola "i" tonda da mettere accanto a un titolo: apre una finestra con la spiegazione.
  // Si chiude con "Ho capito" o toccando fuori. Usata in Obiettivi e Calcola.
  import type { Snippet } from 'svelte';

  let { titolo, children }: { titolo: string; children: Snippet } = $props();
  let finestra = $state<HTMLDialogElement>();
</script>

<button type="button" class="info" aria-label="Spiegazione: {titolo}" onclick={() => finestra?.showModal()}>i</button>

<dialog bind:this={finestra} class="finestra" onclick={(e) => e.target === finestra && finestra.close()}>
  <h3>{titolo}</h3>
  {@render children()}
  <form method="dialog"><button class="chiudi">Ho capito</button></form>
</dialog>

<style>
  /* piccola "i" tonda accanto al titolo */
  .info {
    width: 1.4rem;
    height: 1.4rem;
    flex: none;
    padding: 0;
    border: 1.5px solid var(--muted);
    border-radius: 50%;
    background: none;
    color: var(--muted);
    font: italic 700 0.8rem/1 Georgia, serif;
    cursor: pointer;
  }
  .finestra {
    width: min(22rem, calc(100% - 2rem));
    padding: 1.1rem 1.2rem 1rem;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    color: var(--text);
    font-size: 1rem;
    font-weight: 400;
    text-align: left;
  }
  .finestra::backdrop {
    background: rgba(0, 0, 0, 0.55);
  }
  .finestra h3 {
    margin: 0 0 0.6rem;
    font-size: 1.05rem;
  }
  .finestra :global(p),
  .finestra :global(ol),
  .finestra :global(ul) {
    margin: 0 0 0.6rem;
    line-height: 1.4;
  }
  .finestra :global(ol),
  .finestra :global(ul) {
    padding-left: 1.2rem;
  }
  .finestra :global(li) {
    margin-bottom: 0.3rem;
  }
  .finestra :global(.piccola) {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .finestra form {
    margin: 0.4rem 0 0;
  }
  .chiudi {
    width: 100%;
    padding: 0.65rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
