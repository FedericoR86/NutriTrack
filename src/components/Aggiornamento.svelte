<script lang="ts">
  // Funzionamento senza internet: registra il service worker e avvisa quando c'è una versione nuova.
  import { registerSW } from 'virtual:pwa-register';
  import { CHIAVE_NOVITA, novitaDaMostrare } from '../lib/novita';

  // dopo un aggiornamento: le novità si mostrano una volta, finché non si tocca "Ok"
  const leggiVista = () => {
    try {
      return localStorage.getItem(CHIAVE_NOVITA);
    } catch {
      return null;
    }
  };
  let novita = $state(novitaDaMostrare(leggiVista()));
  function chiudiNovita() {
    if (novita) {
      try {
        localStorage.setItem(CHIAVE_NOVITA, novita.id);
      } catch {
        /* senza memoria del browser le novità torneranno alla prossima apertura */
      }
    }
    novita = null;
  }

  // solo sul computer (npm run dev): con ?prova=aggiorna nell'indirizzo l'avviso si vede subito
  let nuovaVersione = $state(import.meta.env.DEV && location.search.includes('prova=aggiorna'));
  let prontaOffline = $state(false);
  let aggiorna: ((ricarica?: boolean) => Promise<void>) | null = null;

  if ('serviceWorker' in navigator) {
    aggiorna = registerSW({
      onNeedRefresh: () => (nuovaVersione = true),
      onOfflineReady: () => {
        prontaOffline = true;
        setTimeout(() => (prontaOffline = false), 5000);
      },
      onRegisteredSW: (_url, reg) => {
        if (!reg) return;
        // l'app installata resta aperta a lungo: controlla le novità quando torna in primo piano e ogni ora
        const controlla = () => {
          if (navigator.onLine) reg.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') controlla();
        });
        setInterval(controlla, 60 * 60 * 1000);
      },
    });
  }
</script>

{#if nuovaVersione}
  <div class="avviso aggiornamento" role="status">
    <span>Nuova versione disponibile</span>
    <button type="button" class="si" onclick={() => aggiorna?.(true)}>Aggiorna</button>
    <button type="button" class="no" aria-label="Più tardi" onclick={() => (nuovaVersione = false)}>✕</button>
  </div>
{:else if novita}
  <div class="avviso aggiornamento novita" role="dialog" aria-label="Novità dell'aggiornamento">
    <strong>✓ App aggiornata: ecco le novità</strong>
    <ul>
      {#each novita.voci as v (v)}<li>{v}</li>{/each}
    </ul>
    <button type="button" class="si" onclick={chiudiNovita}>Ok</button>
  </div>
{:else if prontaOffline}
  <div class="avviso aggiornamento" role="status"><span>✓ NutriTrack ora funziona anche senza internet</span></div>
{/if}

<style>
  .avviso {
    position: fixed;
    /* in basso, sopra la barra del menu */
    left: 50%;
    bottom: calc(5rem + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: max-content;
    max-width: calc(100vw - 1.5rem);
    padding: 0.55rem 0.6rem 0.55rem 1rem;
    border-radius: 999px;
    background: var(--text);
    color: var(--bg);
    font-size: 0.9rem;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.25);
  }
  /* finestra delle novità: in colonna, testo a sinistra, "Ok" in fondo */
  .novita {
    /* la finestra delle novità, più grande, resta al centro dello schermo */
    top: 50%;
    bottom: auto;
    transform: translate(-50%, -50%);
    flex-direction: column;
    align-items: stretch;
    gap: 0.5rem;
    width: min(calc(100vw - 2rem), 360px);
    padding: 1rem 1.1rem;
    border-radius: 16px;
    line-height: 1.35;
  }
  .novita ul {
    margin: 0;
    padding-left: 1.1rem;
  }
  .novita li + li {
    margin-top: 0.35rem;
  }
  .novita .si {
    align-self: center;
    min-width: 7rem;
    margin-top: 0.3rem;
  }
  .si {
    padding: 0.4rem 0.9rem;
    border: none;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .no {
    border: none;
    background: none;
    color: inherit;
    font-size: 1rem;
    cursor: pointer;
    opacity: 0.7;
  }
</style>
