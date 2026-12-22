<script lang="ts">
  import { creaLettore } from '../lib/scanner';

  let { onCodice, onChiudi }: { onCodice: (codice: string) => void; onChiudi: () => void } = $props();

  let video = $state<HTMLVideoElement>();
  let messaggio = $state('Avvio la fotocamera…');
  let errore = $state('');

  $effect(() => {
    let flusso: MediaStream | null = null;
    let fermo = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ultimo = '';

    async function avvia() {
      if (!navigator.mediaDevices?.getUserMedia) {
        errore = 'Questo browser non permette di usare la fotocamera. Scrivi il numero a mano.';
        return;
      }
      try {
        flusso = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        const nome = e instanceof DOMException ? e.name : '';
        errore =
          nome === 'NotAllowedError'
            ? 'Permesso per la fotocamera negato. Puoi riattivarlo nelle impostazioni del telefono (Safari o Chrome → Fotocamera), oppure scrivi il numero a mano.'
            : nome === 'NotFoundError'
              ? 'Nessuna fotocamera trovata. Scrivi il numero a mano.'
              : 'Fotocamera non disponibile. Scrivi il numero a mano.';
        return;
      }
      if (fermo) return ferma();
      video!.srcObject = flusso;
      await video!.play().catch(() => {});

      let lettore;
      try {
        messaggio = 'Preparo il lettore…';
        lettore = await creaLettore();
      } catch {
        errore = 'Lettore dei codici non disponibile. Scrivi il numero a mano.';
        return ferma();
      }
      if (fermo) return;
      messaggio = 'Inquadra il codice a barre dentro il riquadro';

      const giro = async () => {
        if (fermo) return;
        try {
          const c = await lettore.leggi(video!);
          // stesso codice letto due volte di fila: meno errori di lettura
          if (c && c === ultimo) {
            navigator.vibrate?.(60);
            ferma();
            onCodice(c);
            return;
          }
          ultimo = c ?? ultimo;
        } catch {
          /* immagine non leggibile: si riprova */
        }
        timer = setTimeout(giro, 150);
      };
      giro();
    }

    function ferma() {
      fermo = true;
      clearTimeout(timer);
      flusso?.getTracks().forEach((t) => t.stop());
      flusso = null;
    }

    avvia();
    return ferma;
  });
</script>

<div class="scanner" role="dialog" aria-label="Scansione del codice a barre">
  {#if errore}
    <p class="errore">{errore}</p>
  {:else}
    <div class="inquadra">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={video} playsinline muted autoplay></video>
      <div class="mirino" aria-hidden="true"></div>
    </div>
    <p class="messaggio" role="status">{messaggio}</p>
  {/if}
  <button type="button" class="annulla" onclick={onChiudi}>{errore ? 'Chiudi' : 'Annulla'}</button>
</div>

<style>
  .scanner {
    margin-top: 0.6rem;
  }
  .inquadra {
    position: relative;
    overflow: hidden;
    border-radius: 12px;
    background: #000;
    aspect-ratio: 4 / 3;
  }
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .mirino {
    position: absolute;
    left: 10%;
    right: 10%;
    top: 30%;
    bottom: 30%;
    border: 3px solid var(--accent);
    border-radius: 10px;
    box-shadow: 0 0 0 999px rgb(0 0 0 / 0.35);
  }
  .messaggio {
    margin: 0.5rem 0 0;
    text-align: center;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .errore {
    margin: 0;
    padding: 0.5rem 0.7rem;
    border-radius: 8px;
    background: color-mix(in srgb, var(--giallo) 25%, transparent);
  }
  .annulla {
    width: 100%;
    min-height: 44px;
    margin-top: 0.5rem;
    background: none;
    border: 1px solid var(--border);
    border-radius: 10px;
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
</style>
