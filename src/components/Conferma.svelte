<script lang="ts">
  // Finestra di conferma dell'app (al posto di quella standard del browser).
  // Usa le classi della finestra "Vuoi uscire da NutriTrack?": i temi in app.css la vestono allo stesso modo.
  // Senza onConferma è un semplice messaggio con il solo pulsante "Ok" (es. un errore).
  let {
    titolo,
    testo,
    conferma = 'Elimina',
    onConferma,
    onAnnulla,
  }: {
    titolo: string;
    testo: string;
    conferma?: string;
    onConferma?: () => void;
    onAnnulla: () => void;
  } = $props();
</script>

<!-- un tocco fuori dalla finestra = Annulla -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="velo-uscita" onclick={(e) => e.target === e.currentTarget && onAnnulla()}>
  <div class="finestra-uscita conferma" role="alertdialog" aria-modal="true" aria-labelledby="titolo-conferma"
    aria-describedby="testo-conferma">
    <h3 id="titolo-conferma">{titolo}</h3>
    <p id="testo-conferma">{testo}</p>
    <div class="pulsanti">
      {#if onConferma}
        <button type="button" class="secondario" onclick={onAnnulla}>Annulla</button>
        <button type="button" class="annulla-uscita elimina" onclick={onConferma}>{conferma}</button>
      {:else}
        <button type="button" class="annulla-uscita ok" onclick={onAnnulla}>Ok</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .velo-uscita {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.55);
  }
  .finestra-uscita {
    width: min(22rem, calc(100% - 2rem));
    padding: 1.1rem 1.2rem 1rem;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    color: var(--text);
  }
  h3 {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
  }
  p {
    margin: 0 0 1rem;
    color: var(--muted);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .pulsanti {
    display: flex;
    gap: 0.6rem;
  }
  .pulsanti button {
    flex: 1;
    padding: 0.65rem;
    border-radius: 10px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .secondario {
    border: 1.5px solid var(--border);
    background: none;
    color: var(--text);
  }
  .elimina {
    border: none;
    background: var(--rosso);
    color: #fff;
  }
  .ok {
    border: none;
    background: var(--accent);
    color: #fff;
  }
</style>
