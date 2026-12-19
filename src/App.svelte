<script lang="ts">
  import { formatItalianDate, localDayKey } from './lib/date';

  const today = new Date();

  // Solo per verificare che l'interfaccia reagisca ai tocchi sul telefono.
  // Non è una funzione dell'app: verrà tolta al passo successivo.
  let taps = $state(0);
</script>

<main>
  <header>
    <h1>NutriTrack</h1>
    <p class="date">{formatItalianDate(today)}</p>
  </header>

  <section class="card">
    <h2>Passo 1: progetto avviato</h2>
    <p>
      Se leggi questa pagina, TypeScript, Vite e Svelte funzionano. Il diario, gli alimenti e gli
      obiettivi non ci sono ancora: arrivano nei prossimi passi.
    </p>
    <p class="muted">Chiave del giorno (ora locale): <code>{localDayKey(today)}</code></p>
  </section>

  <section class="card">
    <h2>Prova del tocco</h2>
    <p>Tocca il pulsante: il numero deve aumentare.</p>
    <button type="button" onclick={() => taps++}>Tocchi: {taps}</button>
  </section>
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

  /* Solo la prima lettera maiuscola: "Sabato 19 dicembre 2026". */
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

  button {
    min-height: 44px;
    padding: 0.5rem 1.25rem;
    border: none;
    border-radius: 8px;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
  }
</style>
