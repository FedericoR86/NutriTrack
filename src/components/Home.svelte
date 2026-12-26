<script lang="ts">
  import { inVista } from '../lib/inVista';
  import { trascina } from '../lib/trascina';
  import { relativeDayLabel, shortItalianDate } from '../lib/date';
  import { PASTI, type Impostazioni, type Pasto, type Voce } from '../lib/db/db';
  import { ALIMENTI } from '../lib/foods';
  import {
    NUTRIENTI_HOME,
    arrotonda,
    calcolaTotali,
    infoNutriente,
    statoObiettivo,
    valore100g,
  } from '../lib/nutrients';
  import { ideeCheChiudono, scegliIdee, testoIdea } from '../lib/suggerimenti';
  import { LIVELLI_SUSHI, dettaglioStima, eSushiAStima, type LivelloSushi } from '../lib/stime';
  import { fade } from 'svelte/transition';
  import Acqua from './Acqua.svelte';
  import Barra from './Barra.svelte';
  import Conferma from './Conferma.svelte';

  let {
    giorno,
    voci,
    impostazioni,
    onGiorno,
    onScrivi,
    onSushi,
    onCodice,
    onModificaQuantita,
    onElimina,
    onSposta,
    onTuttiNutrienti,
  }: {
    giorno: string;
    voci: Voce[];
    impostazioni: Impostazioni;
    onGiorno: (delta: number) => void;
    /** testo scritto dentro un pasto aperto, con il pasto a cui aggiungerlo */
    onScrivi: (testo: string, pasto: Pasto) => void;
    /** sushi a stima: com'è andata e se c'era la salsa di soia */
    onSushi: (pasto: Pasto, livello: LivelloSushi, soia: boolean, testo: string) => void;
    /** aggiunta con il codice a barre al pasto */
    onCodice: (pasto: Pasto) => void;
    /** valore nell'unità della voce: ml per le voci in millilitri, altrimenti grammi */
    onModificaQuantita: (id: number, valore: number) => void;
    onElimina: (id: number) => void;
    /** la voce passa a un altro pasto dello stesso giorno */
    onSposta: (id: number, pasto: Pasto) => void;
    onTuttiNutrienti: () => void;
  } = $props();

  let testoPasto = $state('');
  let aperto = $state<Pasto | null>(null);

  const totali = $derived(calcolaTotali(voci));
  const principale = $derived(infoNutriente(impostazioni.principale));
  const obPrincipale = $derived(impostazioni.obiettivi[impostazioni.principale]);
  const totPrincipale = $derived(totali[impostazioni.principale]);
  const statoP = $derived(statoObiettivo(totPrincipale.valore, obPrincipale, principale.unita));
  // ---- Idee per arrivare a un obiettivo minimo (solo oggi) ----
  const possibili = $derived(
    obPrincipale.tipo === 'min' && obPrincipale.valore !== null && relativeDayLabel(giorno) === 'Oggi'
      ? ideeCheChiudono(impostazioni.principale, obPrincipale.valore - totPrincipale.valore, ALIMENTI)
      : [],
  );
  /**
   * Ordine casuale di tutte le idee (prima i cibi non ancora mangiati oggi), mostrate una alla volta.
   * Si tengono gli id: i grammi si ricalcolano da soli quando cambia quanto manca.
   */
  const OGNI_MS = 7000;
  let ordine = $state<string[]>([]);
  let indice = $state(0);
  const idee = $derived(ordine.map((id) => possibili.find((i) => i.alimento.id === id)).filter((i) => !!i));
  const idea = $derived(idee.length > 0 ? idee[indice % idee.length] : null);

  function mescolaIdee() {
    ordine = scegliIdee(possibili, { n: possibili.length, gia: new Set(voci.map((v) => v.alimentoId)) }).map((i) => i.alimento.id);
    indice = 0;
  }
  $effect(() => {
    // nuovo ordine quando cambia il nutriente principale o le idee non valgono più
    if (possibili.length > 0 && (ordine.length === 0 || ordine.some((id) => !possibili.some((i) => i.alimento.id === id)))) {
      mescolaIdee();
    }
  });

  /** in pausa l'idea resta ferma finché non si tocca di nuovo play */
  let inPausa = $state(false);
  $effect(() => {
    if (idee.length < 2 || inPausa) return;
    const timer = setInterval(() => {
      // a pagina nascosta non gira: si riprende da dove era
      if (document.visibilityState === 'visible') indice++;
    }, OGNI_MS);
    return () => clearInterval(timer);
  });
  const nomeNutriente = $derived(principale.key === 'kcal' ? 'kcal' : `g di ${principale.label.toLowerCase()}`);
  const barre = $derived(NUTRIENTI_HOME.filter((n) => n.key !== impostazioni.principale && impostazioni.obiettivi[n.key].inHome));
  const sigla = $derived(principale.key === 'kcal' ? 'kcal' : `${principale.unita} ${principale.label.charAt(0)}`);

  const vociPasto = (p: Pasto) => voci.filter((v) => v.pasto === p);
  const valoreVoce = (v: Voce, key: typeof impostazioni.principale) => {
    const x = valore100g(v.per100g, key);
    return x === null ? null : (x * v.grammi) / 100;
  };

  /** Si aggiunge solo dall'interno di un pasto aperto: il pasto è già scelto. */
  function invia(e: SubmitEvent, pasto: Pasto) {
    e.preventDefault();
    const t = testoPasto.trim();
    if (!t) return;
    // "sushi" da solo: invece di contare i pezzi si sceglie com'è andata
    if (eSushiAStima(t)) {
      sushi = { pasto, testo: t };
      return;
    }
    onScrivi(t, pasto);
    testoPasto = '';
  }

  // ---- Sushi a stima ----
  let sushi = $state<{ pasto: Pasto; testo: string } | null>(null);
  let soia = $state(true);
  function scegliSushi(livello: LivelloSushi) {
    if (!sushi) return;
    onSushi(sushi.pasto, livello, soia, sushi.testo);
    sushi = null;
    testoPasto = '';
  }
  function sushiPreciso() {
    if (!sushi) return;
    onScrivi(sushi.testo, sushi.pasto);
    sushi = null;
    testoPasto = '';
  }
  const intervallo = (v: Voce, k: typeof impostazioni.principale) =>
    `${arrotonda(v.stima!.min[k])}–${arrotonda(v.stima!.max[k])}`;

  /** Le voci in millilitri si leggono e si modificano in ml; le altre in grammi. */
  const inMl = (v: Voce) => v.ml != null;
  const quantita = (v: Voce) => (inMl(v) ? v.ml! : v.grammi);

  function cambiaQuantita(v: Voce, e: Event) {
    const n = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
    if (v.id !== undefined && n > 0 && n !== quantita(v)) onModificaQuantita(v.id, n);
  }

  // la ✕ di una voce apre la finestra di conferma dell'app
  let daEliminare = $state<Voce | null>(null);
  function elimina(v: Voce) {
    if (v.id !== undefined) daEliminare = v;
  }
  function confermaEliminazione() {
    if (daEliminare?.id !== undefined) onElimina(daEliminare.id);
    daEliminare = null;
  }
  const quantitaTesto = (v: Voce) => (inMl(v) ? `${arrotonda(v.ml!)} ml` : `${arrotonda(v.grammi)} g`);
</script>

{#if daEliminare}
  <Conferma
    titolo="Eliminare dal diario?"
    testo={`${daEliminare.nome} · ${quantitaTesto(daEliminare)}`}
    onConferma={confermaEliminazione}
    onAnnulla={() => (daEliminare = null)} />
{/if}

<header class="giorno">
  <button type="button" class="freccia" aria-label="Giorno precedente" onclick={() => onGiorno(-1)}>‹</button>
  <div>
    <h1>{relativeDayLabel(giorno)}</h1>
    <p>{shortItalianDate(giorno)}</p>
  </div>
  <button type="button" class="freccia" aria-label="Giorno successivo" onclick={() => onGiorno(1)}>›</button>
</header>

<section class="principale">
  <p class="etichetta">{principale.label} di {relativeDayLabel(giorno) === 'Oggi' ? 'oggi' : 'questo giorno'}</p>
  <p class="numero">
    <span style:color={statoP.superato ? 'var(--rosso)' : principale.colore}>{arrotonda(totPrincipale.valore)}</span>
    {#if obPrincipale.valore !== null && obPrincipale.tipo !== 'nessuno'}
      <span class="su">/ {arrotonda(obPrincipale.valore)} {principale.unita}</span>
    {:else}
      <span class="su">{principale.unita}</span>
    {/if}
  </p>
  {#if statoP.percentuale !== null}
    <div class="barra"><div style:width="{statoP.percentuale}%" style:background={statoP.superato ? 'var(--rosso)' : principale.colore}></div></div>
  {/if}
  {#if statoP.messaggio}
    <p class="messaggio" class:rosso={statoP.superato} class:raggiunto={statoP.raggiunto}>{statoP.messaggio}</p>
  {/if}
  {#if idea}
    <div class="idea">
      <p class="testo-idea">
        <span class="etichetta-idea">Per arrivarci:</span>
        {#key idea.alimento.id}
          <span class="contenuto" in:fade={{ duration: 400 }}>
            {testoIdea(idea)}
            <span class="apporto">→ dà {arrotonda(idea.apporto)} {nomeNutriente} e raggiungi l'obiettivo</span>
          </span>
        {/key}
      </p>
      {#if idee.length > 1}
        <button type="button" class="pausa" aria-pressed={inPausa}
          aria-label={inPausa ? 'Riprendi a scorrere le idee' : 'Ferma su questa idea'}
          title={inPausa ? 'Riprendi' : 'Pausa'} onclick={() => (inPausa = !inPausa)}>
          {#if inPausa}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          {/if}
        </button>
      {/if}
    </div>
  {/if}
  {#if totPrincipale.parziale}
    <p class="consiglio">Dato parziale: alcuni alimenti non hanno questo valore</p>
  {/if}
</section>

<section class="barre">
  {#each barre as info (info.key)}
    <Barra {info} totale={totali[info.key]} obiettivo={impostazioni.obiettivi[info.key]} />
  {/each}
  <button type="button" class="link" onclick={onTuttiNutrienti}>Vedi tutti i nutrienti ›</button>
</section>

<section class="pasti">
  {#each PASTI as p (p.key)}
    {@const lista = vociPasto(p.key)}
    {@const tot = calcolaTotali(lista)}
    <div class="pasto" data-pasto={p.key}>
      <button type="button" class="testa-pasto" aria-expanded={aperto === p.key} onclick={() => (aperto = aperto === p.key ? null : p.key)}>
        <span>
          <strong>{p.label}</strong>
          <small>{lista.length ? lista.map((v) => v.nome.split(',')[0]).join(', ') : 'Ancora vuota'}</small>
        </span>
        <span class="tot">
          <span>{arrotonda(tot.kcal.valore)} kcal</span>
          {#if principale.key !== 'kcal'}
            <small style:color={lista.length ? principale.colore : undefined}>{arrotonda(tot[principale.key].valore)} {sigla}</small>
          {/if}
        </span>
      </button>

      {#if aperto === p.key}
        <ul class="voci" use:inVista={'.pasto'}>
          {#each lista as v (v.id)}
            {@const pv = valoreVoce(v, principale.key)}
            <li class="voce" use:trascina={{ nome: v.nome.split(',')[0]!, da: p.key, onLascia: (dove) => onSposta(v.id!, dove as Pasto) }}>
              {#if v.stima}
                <div class="nome-voce">
                  <span>{v.nome} <span class="stimato">stima</span></span>
                  <small>{dettaglioStima(v.stima)}</small>
                  <small>
                    circa {arrotonda(valoreVoce(v, 'kcal') ?? 0)} kcal ({intervallo(v, 'kcal')}){#if principale.key !== 'kcal'}{` · ${principale.label.toLowerCase()} ${intervallo(v, principale.key)} ${principale.unita}`}{/if}
                  </small>
                </div>
              {:else}
              <div class="nome-voce">
                <span>{v.nome}</span>
                <small>
                  {arrotonda(valoreVoce(v, 'kcal') ?? 0)} kcal{#if principale.key !== 'kcal'} · {pv === null ? 'sconosciuto' : `${arrotonda(pv)} ${principale.unita}`}{/if}
                  {#if inMl(v)} · {arrotonda(v.grammi)} g{/if}
                  {#if v.stimato}<span class="stimato">peso stimato</span>{/if}
                </small>
              </div>
              <label class="grammi">
                <input type="number" inputmode="decimal" min="1" value={quantita(v)}
                  aria-label="{inMl(v) ? 'Millilitri' : 'Grammi'} di {v.nome}" onchange={(e) => cambiaQuantita(v, e)} />
                {inMl(v) ? 'ml' : 'g'}
              </label>
              {/if}
              <button type="button" class="elimina" aria-label="Elimina {v.nome}" onclick={() => elimina(v)}>✕</button>
            </li>
          {:else}
            <li class="vuoto">Nessun alimento in questo pasto.</li>
          {/each}
        </ul>
        <form class="aggiungi-pasto" onsubmit={(e) => invia(e, p.key)}>
          <input type="text" bind:value={testoPasto} enterkeyhint="send"
            aria-label="Aggiungi alimenti a {p.label}" />
          <button type="submit" disabled={!testoPasto.trim()}>+ Aggiungi</button>
          <button type="button" class="codice" aria-label="Aggiungi a {p.label} con il codice a barre" title="Codice a barre"
            onclick={() => onCodice(p.key)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
              <rect x="2" y="5" width="2" height="14" /><rect x="6" y="5" width="1" height="14" /><rect x="9" y="5" width="2" height="14" />
              <rect x="13" y="5" width="1" height="14" /><rect x="16" y="5" width="3" height="14" /><rect x="21" y="5" width="1" height="14" />
            </svg>
          </button>
        </form>
        {#if sushi?.pasto === p.key}
          <div class="sushi" use:inVista>
            <p class="domanda">🍣 Sushi: com'è andata?</p>
            {#each LIVELLI_SUSHI as l (l.key)}
              <button type="button" class="livello" onclick={() => scegliSushi(l.key)}>
                <span class="faccia" aria-hidden="true">{l.faccia}</span>
                <span><strong>{l.nome}</strong><small>circa {l.pezzi[0]}–{l.pezzi[1]} pezzi</small></span>
              </button>
            {/each}
            <label class="soia"><input type="checkbox" bind:checked={soia} /> Salsa di soia</label>
            <button type="button" class="preciso" onclick={sushiPreciso}>Voglio essere preciso: segno i pezzi</button>
            <button type="button" class="preciso" onclick={() => (sushi = null)}>Annulla</button>
          </div>
        {/if}
      {/if}
    </div>
  {/each}
</section>

{#if impostazioni.acqua.inHome}
  <div class="spazio-acqua">
    <Acqua {giorno} acqua={impostazioni.acqua} />
  </div>
{/if}

<style>
  .spazio-acqua {
    margin-top: 1rem;
  }
  .giorno {
    display: flex;
    align-items: center;
    justify-content: space-between;
    text-align: center;
    margin-bottom: 1rem;
  }
  .giorno h1 {
    margin: 0;
    font-size: 1.4rem;
  }
  .giorno p {
    margin: 0;
    color: var(--muted);
  }
  .freccia {
    width: 44px;
    height: 44px;
    font-size: 1.8rem;
    line-height: 1;
    background: none;
    border: none;
    color: var(--muted);
    cursor: pointer;
  }
  .principale {
    background: var(--surface-2);
    border-radius: 14px;
    padding: 1rem 1.1rem;
  }
  .etichetta {
    margin: 0;
    color: var(--muted);
  }
  .numero {
    margin: 0.2rem 0 0.6rem;
  }
  .numero span:first-child {
    font-size: 3rem;
    font-weight: 600;
    line-height: 1.1;
  }
  .su {
    color: var(--muted);
    font-size: 1.1rem;
  }
  .barra {
    height: 10px;
    border-radius: 999px;
    background: var(--track);
    overflow: hidden;
  }
  .barra div {
    height: 100%;
    border-radius: 999px;
    transition: width 0.3s ease;
  }
  .messaggio {
    margin: 0.7rem 0 0.15rem;
    font-weight: 600;
    font-size: 1.1rem;
  }
  .consiglio {
    margin: 0.15rem 0 0;
    color: var(--muted);
    font-size: 0.95rem;
  }
  .idea {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.5rem;
    text-align: left;
  }
  .testo-idea {
    flex: 1;
    margin: 0;
    /* altezza fissa di tre righe: la pagina non salta quando cambia l'idea */
    min-height: 3.9em;
    font-size: 0.92rem;
    line-height: 1.3;
  }
  .etichetta-idea {
    color: var(--muted);
  }
  .apporto {
    color: var(--muted);
    white-space: nowrap;
  }
  .pausa {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    background: none;
    border: 1px solid var(--border);
    border-radius: 999px;
    color: var(--text);
    cursor: pointer;
  }
  .pausa[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .rosso {
    color: var(--rosso);
  }
  .barre {
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--border);
  }
  .link {
    margin-top: 0.3rem;
    padding: 0.4rem 0;
    background: none;
    border: none;
    color: var(--accent);
    cursor: pointer;
  }
  .pasto {
    border-bottom: 1px solid var(--border);
  }
  .testa-pasto {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    background: none;
    border: none;
    color: var(--text);
    text-align: left;
    cursor: pointer;
  }
  .testa-pasto > span:first-child {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .testa-pasto small {
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tot {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .voci {
    list-style: none;
    margin: 0 0 0.75rem;
    padding: 0;
  }
  .voci li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0;
  }
  .nome-voce {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .nome-voce small {
    color: var(--muted);
  }
  .stimato {
    margin-left: 0.3rem;
    padding: 0 0.3rem;
    border-radius: 4px;
    background: var(--stimato);
    font-size: 0.75rem;
    color: var(--text);
  }
  .grammi {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    color: var(--muted);
  }
  .grammi input {
    width: 4.5rem;
    padding: 0.4rem;
    font: inherit;
    font-size: 16px;
    text-align: right;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .elimina {
    width: 36px;
    height: 36px;
    background: none;
    border: none;
    color: var(--muted);
    cursor: pointer;
  }
  /* ---- trascinamento (vedi lib/trascina.ts) ---- */
  .voce {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .voce:global(.trascinata) {
    opacity: 0.35;
  }
  .pasto:global(.lascia-qui) {
    border-radius: 10px;
    outline: 2px dashed var(--accent);
    outline-offset: 2px;
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  :global(body.trascinando) {
    -webkit-user-select: none;
    user-select: none;
  }
  :global(.fantasma-trascina) {
    position: fixed;
    left: 0;
    top: 0;
    z-index: 1000;
    max-width: 70vw;
    padding: 0.45rem 0.8rem;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
  }
  .vuoto {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .aggiungi-pasto {
    display: flex;
    gap: 0.5rem;
    margin: 0 0 0.9rem;
  }
  .aggiungi-pasto input {
    flex: 1;
    min-width: 0;
    padding: 0.6rem 0.75rem;
    font: inherit;
    font-size: 16px;
    color: var(--text);
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .aggiungi-pasto button {
    padding: 0 0.9rem;
    border: 1px solid var(--accent);
    border-radius: 10px;
    background: none;
    color: var(--accent);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .aggiungi-pasto .codice {
    display: flex;
    align-items: center;
    padding: 0 0.6rem;
  }
  .sushi {
    display: grid;
    gap: 0.5rem;
    margin: 0 0 0.9rem;
  }
  .domanda {
    margin: 0;
    font-weight: 600;
  }
  .livello {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-2);
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .livello small {
    display: block;
    color: var(--muted);
  }
  .faccia {
    font-size: 1.6rem;
  }
  .soia {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.6rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: 12px;
    font-weight: 600;
  }
  .soia input {
    width: 1.3rem;
    height: 1.3rem;
    accent-color: var(--accent);
  }
  .preciso {
    background: none;
    border: none;
    color: var(--muted);
    text-decoration: underline;
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .aggiungi-pasto button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
