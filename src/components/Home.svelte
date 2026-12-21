<script lang="ts">
  import { relativeDayLabel, shortItalianDate } from '../lib/date';
  import { PASTI, type Impostazioni, type Pasto, type Voce } from '../lib/db/db';
  import { ALIMENTI } from '../lib/foods';
  import {
    NUTRIENTI_HOME,
    arrotonda,
    calcolaTotali,
    infoNutriente,
    statoObiettivo,
    suggerimento,
    valore100g,
  } from '../lib/nutrients';
  import Barra from './Barra.svelte';

  let {
    giorno,
    voci,
    impostazioni,
    onGiorno,
    onScrivi,
    onModificaQuantita,
    onElimina,
    onTuttiNutrienti,
  }: {
    giorno: string;
    voci: Voce[];
    impostazioni: Impostazioni;
    onGiorno: (delta: number) => void;
    /** pasto indicato solo quando si aggiunge dall'interno di un pasto */
    onScrivi: (testo: string, pasto?: Pasto) => void;
    /** valore nell'unità della voce: ml per le voci in millilitri, altrimenti grammi */
    onModificaQuantita: (id: number, valore: number) => void;
    onElimina: (id: number) => void;
    onTuttiNutrienti: () => void;
  } = $props();

  let testo = $state('');
  let testoPasto = $state('');
  let aperto = $state<Pasto | null>(null);

  const totali = $derived(calcolaTotali(voci));
  const principale = $derived(infoNutriente(impostazioni.principale));
  const obPrincipale = $derived(impostazioni.obiettivi[impostazioni.principale]);
  const totPrincipale = $derived(totali[impostazioni.principale]);
  const statoP = $derived(statoObiettivo(totPrincipale.valore, obPrincipale, principale.unita));
  const consiglio = $derived(
    obPrincipale.tipo === 'min' && obPrincipale.valore !== null
      ? suggerimento(impostazioni.principale, obPrincipale.valore - totPrincipale.valore, ALIMENTI)
      : null,
  );
  const barre = $derived(NUTRIENTI_HOME.filter((n) => n.key !== impostazioni.principale && impostazioni.obiettivi[n.key].inHome));
  const sigla = $derived(principale.key === 'kcal' ? 'kcal' : `${principale.unita} ${principale.label.charAt(0)}`);

  const vociPasto = (p: Pasto) => voci.filter((v) => v.pasto === p);
  const valoreVoce = (v: Voce, key: typeof impostazioni.principale) => {
    const x = valore100g(v.per100g, key);
    return x === null ? null : (x * v.grammi) / 100;
  };

  /** Senza pasto: campo in basso (pasto proposto dall'ora). Con pasto: campo dentro il pasto aperto. */
  function invia(e: SubmitEvent, pasto?: Pasto) {
    e.preventDefault();
    const t = (pasto ? testoPasto : testo).trim();
    if (!t) return;
    onScrivi(t, pasto);
    if (pasto) testoPasto = '';
    else testo = '';
  }

  /** Le voci in millilitri si leggono e si modificano in ml; le altre in grammi. */
  const inMl = (v: Voce) => v.ml != null;
  const quantita = (v: Voce) => (inMl(v) ? v.ml! : v.grammi);

  function cambiaQuantita(v: Voce, e: Event) {
    const n = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
    if (v.id !== undefined && n > 0 && n !== quantita(v)) onModificaQuantita(v.id, n);
  }

  function elimina(v: Voce) {
    const q = inMl(v) ? `${arrotonda(v.ml!)} ml` : `${arrotonda(v.grammi)} g`;
    if (v.id !== undefined && confirm(`Eliminare "${v.nome}" (${q})?`)) onElimina(v.id);
  }
</script>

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
    <p class="messaggio" class:rosso={statoP.superato}>{statoP.messaggio}</p>
  {/if}
  {#if consiglio}
    <p class="consiglio">{consiglio}</p>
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
    <div class="pasto">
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
        <ul class="voci">
          {#each lista as v (v.id)}
            {@const pv = valoreVoce(v, principale.key)}
            <li>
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
              <button type="button" class="elimina" aria-label="Elimina {v.nome}" onclick={() => elimina(v)}>✕</button>
            </li>
          {:else}
            <li class="vuoto">Nessun alimento in questo pasto.</li>
          {/each}
        </ul>
        <form class="aggiungi-pasto" onsubmit={(e) => invia(e, p.key)}>
          <input type="text" bind:value={testoPasto} enterkeyhint="send" placeholder="es. 10 ml olio"
            aria-label="Aggiungi alimenti a {p.label}" />
          <button type="submit" disabled={!testoPasto.trim()}>+ Aggiungi</button>
        </form>
      {/if}
    </div>
  {/each}
</section>

<form class="scrivi" onsubmit={invia}>
  <textarea bind:value={testo} rows="2" placeholder="✎ Scrivi cosa hai mangiato… es. 100g pollo, 1 banana" aria-label="Scrivi cosa hai mangiato"
    onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget as HTMLTextAreaElement).form?.requestSubmit(); } }}
  ></textarea>
  <button type="submit" disabled={!testo.trim()}>Aggiungi</button>
</form>

<style>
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
  .aggiungi-pasto button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  /* Il campo resta sempre visibile sopra la barra in basso, anche con la pagina lunga. */
  .scrivi {
    position: sticky;
    bottom: calc(4.2rem + env(safe-area-inset-bottom));
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
    padding: 0.5rem 0;
    align-items: stretch;
    background: var(--bg);
  }
  .scrivi textarea {
    flex: 1;
    padding: 0.75rem;
    font: inherit;
    font-size: 16px;
    color: var(--text);
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    resize: none;
  }
  .scrivi button {
    padding: 0 1rem;
    border: none;
    border-radius: 12px;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    cursor: pointer;
  }
  .scrivi button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
