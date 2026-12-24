<script lang="ts">
  // Funzionamento senza internet: registra il service worker e avvisa quando c'è una versione nuova.
  import { registerSW } from 'virtual:pwa-register';

  let nuovaVersione = $state(false);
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
{:else if prontaOffline}
  <div class="avviso aggiornamento" role="status"><span>✓ NutriTrack ora funziona anche senza internet</span></div>
{/if}

<style>
  .avviso {
    position: fixed;
    left: 50%;
    bottom: calc(4.8rem + env(safe-area-inset-bottom));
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
