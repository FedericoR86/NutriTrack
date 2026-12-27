<script lang="ts">
  import { inVista } from '../lib/inVista';
  import { localDayKey } from '../lib/date';
  import { acquaDelGiorno, aggiungiAcqua, annullaUltimaAcqua } from '../lib/db/acqua';
  import { db, type Bevuta, type ImpostazioniAcqua } from '../lib/db/db';

  let { giorno, acqua }: { giorno: string; acqua: ImpostazioniAcqua } = $props();

  let bevute = $state<Bevuta[]>([]);
  let errore = $state('');
  let sceltaAperta = $state(false);
  /** ultimo bicchiere riempito: fa il piccolo salto */
  let animato = $state(-1);
  let gocce = $state<number[]>([]);
  let contaGocce = 0;

  // svelte-ignore state_referenced_locally
  let misura = $state(acqua.bicchiereMl);
  $effect(() => {
    misura = acqua.bicchiereMl;
  });

  const misure = $derived([
    { ml: 50, nome: 'Sorso' },
    { ml: acqua.bicchiereMl, nome: 'Bicchiere' },
    { ml: 500, nome: 'Bottiglietta' },
  ]);

  const totale = $derived(bevute.reduce((s, b) => s + b.ml, 0));
  /** al massimo 12 bicchieri disegnati: oltre, ogni bicchiere vale di più */
  const nBicchieri = $derived(Math.min(12, Math.max(1, Math.ceil(acqua.obiettivoMl / acqua.bicchiereMl))));
  const perBicchiere = $derived(acqua.obiettivoMl / nBicchieri);
  const riempimento = (i: number) => Math.max(0, Math.min(1, (totale - i * perBicchiere) / perBicchiere));
  const raggiunto = $derived(totale >= acqua.obiettivoMl);
  const ultima = $derived(bevute.at(-1));
  const litri = (ml: number) => (ml / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 });
  const ora = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  async function carica() {
    try {
      bevute = await acquaDelGiorno(db, giorno);
    } catch (e) {
      errore = `Acqua non letta: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  $effect(() => {
    // ricarica quando cambia il giorno
    void giorno;
    carica();
  });

  async function bevi() {
    errore = '';
    const prima = Math.floor(totale / perBicchiere);
    try {
      await aggiungiAcqua(db, giorno, misura);
    } catch (e) {
      errore = e instanceof Error ? e.message : String(e);
      return;
    }
    navigator.vibrate?.(30);
    const g = contaGocce++;
    gocce = [...gocce, g];
    setTimeout(() => (gocce = gocce.filter((x) => x !== g)), 800);
    await carica();
    animato = Math.min(nBicchieri - 1, Math.max(prima, Math.ceil(totale / perBicchiere) - 1));
    setTimeout(() => (animato = -1), 500);
  }

  async function annulla() {
    errore = '';
    try {
      await annullaUltimaAcqua(db, giorno);
    } catch (e) {
      errore = e instanceof Error ? e.message : String(e);
    }
    await carica();
  }

  function scegli(ml: number) {
    misura = ml;
    sceltaAperta = false;
  }
</script>

<section class="acqua" aria-label="Acqua">
  <h2><span aria-hidden="true">💧</span> Acqua</h2>
  <p class="totale">{litri(totale)} <small>/ {litri(acqua.obiettivoMl)} litri</small></p>
  <div class="barra" role="progressbar" aria-label="Acqua" aria-valuemin="0" aria-valuemax={acqua.obiettivoMl} aria-valuenow={totale}>
    <div style:width="{Math.min(100, (totale / acqua.obiettivoMl) * 100)}%"></div>
  </div>

  <div class="bicchieri" style:grid-template-columns="repeat({nBicchieri}, minmax(0, 30px))" aria-hidden="true">
    {#each { length: nBicchieri } as _, i (i)}
      <svg viewBox="0 0 30 40" class:salto={animato === i}>
        <defs><clipPath id="bicchiere-{i}"><path d="M4 3 L26 3 L23 37 L7 37 Z" /></clipPath></defs>
        <g clip-path="url(#bicchiere-{i})">
          <rect class="liquido" x="0" y="0" width="30" height="40" style:transform="scaleY({riempimento(i)})" />
        </g>
        <path class="vetro" d="M4 3 L26 3 L23 37 L7 37 Z" />
      </svg>
    {/each}
  </div>

  <div class="azioni">
    <button type="button" class="bevi" onclick={bevi}>
      + <span aria-hidden="true">💧</span> Bevuto
      {#each gocce as g (g)}<span class="goccia" aria-hidden="true">💧</span>{/each}
    </button>
    <button type="button" class="misura" aria-expanded={sceltaAperta} aria-label="Misura: {misura} ml"
      onclick={() => (sceltaAperta = !sceltaAperta)}>{misura} ml ▾</button>
    <button type="button" class="togli" aria-label="Annulla l'ultima aggiunta" disabled={bevute.length === 0} onclick={annulla}>
      ↶<small>Annulla</small>
    </button>
  </div>
  {#if sceltaAperta}
    <div class="scelte" use:inVista>
      {#each misure as m (m.nome)}
        <button type="button" class:scelta={m.ml === misura} onclick={() => scegli(m.ml)}>{m.nome}<br />{m.ml} ml</button>
      {/each}
    </div>
  {/if}

  <p class="riga" role="status">
    {#if ultima}
      Ultima: +{ultima.ml} ml alle {ora(ultima.creatoIl)} · {bevute.length === 1 ? '1 volta' : `${bevute.length} volte`}
    {:else}
      Ancora niente {giorno === localDayKey() ? 'oggi' : 'in questo giorno'}
    {/if}
  </p>
  {#if raggiunto}
    <!-- nei temi l'emoji si nasconde e al suo posto c'è il disegno del tema (app.css) -->
    <p class="festa"><span class="coriandoli" aria-hidden="true">🎉</span>Obiettivo acqua raggiunto!</p>
  {/if}
  {#if errore}<p class="errore">{errore}</p>{/if}
</section>

<style>
  .acqua {
    --acqua: #2a83c9;
    --acqua-chiara: #9fd0f3;
    margin: 0 0 1rem;
    padding: 1rem;
    border-radius: 16px;
    background: var(--surface);
  }
  @media (prefers-color-scheme: dark) {
    .acqua {
      --acqua: #3b9be0;
      --acqua-chiara: #6fb3e6;
    }
  }
  h2 {
    margin: 0;
    font-size: 1rem;
  }
  .totale {
    margin: 0.3rem 0 0.2rem;
    font-size: 1.6rem;
    font-weight: 700;
    color: var(--acqua);
  }
  .totale small {
    font-size: 0.95rem;
    font-weight: 400;
    color: var(--muted);
  }
  .barra {
    height: 8px;
    border-radius: 99px;
    background: var(--track);
    overflow: hidden;
  }
  .barra div {
    height: 100%;
    background: var(--acqua);
    border-radius: 99px;
    transition: width 0.5s ease;
  }
  .bicchieri {
    display: grid;
    gap: 0.3rem;
    margin: 0.9rem 0;
  }
  .bicchieri svg {
    width: 100%;
    aspect-ratio: 3 / 4;
    display: block;
  }
  .liquido {
    fill: var(--acqua);
    transform-origin: 0 37px;
    transition: transform 0.45s cubic-bezier(0.3, 1.4, 0.5, 1);
  }
  .vetro {
    fill: none;
    stroke: var(--acqua-chiara);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .salto {
    animation: salto 0.45s;
  }
  @keyframes salto {
    40% {
      transform: translateY(-6px);
    }
  }
  .azioni {
    display: flex;
    gap: 0.5rem;
    align-items: stretch;
  }
  .bevi {
    position: relative;
    flex: 1;
    min-height: 56px;
    border: none;
    border-radius: 14px;
    background: var(--acqua);
    color: #fff;
    font: inherit;
    font-size: 1.1rem;
    font-weight: 700;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
    touch-action: manipulation;
    transition: transform 0.1s;
  }
  .bevi:active {
    transform: scale(0.97);
  }
  .goccia {
    position: absolute;
    left: 50%;
    top: -10px;
    pointer-events: none;
    animation: cade 0.7s ease-in forwards;
  }
  @keyframes cade {
    from {
      opacity: 1;
      transform: translate(-50%, -20px) scale(1);
    }
    to {
      opacity: 0;
      transform: translate(-50%, 25px) scale(0.4);
    }
  }
  .misura,
  .togli {
    border: 1px solid var(--border);
    border-radius: 14px;
    background: none;
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
  .misura {
    min-width: 72px;
    font-size: 0.85rem;
  }
  .togli {
    min-width: 64px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 1.2rem;
    line-height: 1;
  }
  .togli small {
    font-size: 0.7rem;
    margin-top: 0.15rem;
  }
  .togli:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .scelte {
    display: flex;
    gap: 0.4rem;
    margin-top: 0.5rem;
  }
  .scelte button {
    flex: 1;
    padding: 0.5rem 0.2rem;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--text);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .scelte button.scelta {
    border-color: var(--acqua);
    color: var(--acqua);
    font-weight: 600;
  }
  .riga {
    margin: 0.5rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .festa {
    margin: 0.6rem 0 0;
    padding: 0.6rem 0.7rem;
    border-radius: 12px;
    text-align: center;
    font-weight: 600;
    background: color-mix(in srgb, var(--acqua) 18%, transparent);
    animation: compare 0.5s;
  }
  .coriandoli {
    margin-right: 0.4em;
  }
  @keyframes compare {
    from {
      transform: scale(0.9);
      opacity: 0;
    }
  }
  .errore {
    margin: 0.5rem 0 0;
    color: var(--rosso);
  }
</style>
