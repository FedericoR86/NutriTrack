<script lang="ts">
  import CodiceBarre from './CodiceBarre.svelte';
  import Info from './Info.svelte';
  import { PASTI, type Pasto, type Prodotto } from '../lib/db/db';
  import { fonteBreve, searchFoods, type Alimento } from '../lib/foods';
  import { tuttiAlimenti } from '../lib/foods/catalogo.svelte';
  import { sopraTastiera } from '../lib/sopraTastiera';
  import { soloAlTocco } from '../lib/soloAlTocco';
  import { arrotonda, valore100g, type ChiaveHome } from '../lib/nutrients';
  import { AVVISO_NO_ML, analizza, calcolaGrammi, ePizza, grammiDaMl, type VoceRiconosciuta } from '../lib/parser/parse';

  interface Riga extends VoceRiconosciuta {
    chiave: number;
    cerca: string;
    /** grammi scritti dall'utente in questa schermata */
    manuale: boolean;
    /** unità del campo quantità: i liquidi senza quantità partono in ml */
    unita: 'g' | 'ml';
    /** voce aggiunta con il codice a barre (non nasce dalla frase) */
    codice?: string;
  }

  /** ml se la quantità è in ml, o se manca e l'alimento è un liquido con densità nota. */
  const unitaIniziale = (v: { ml: number | null; grammi: number | null; alimento: Alimento | null }) =>
    v.ml !== null || (v.grammi === null && v.alimento?.densita) ? ('ml' as const) : ('g' as const);

  let {
    testoIniziale,
    pastoIniziale,
    codiceAperto = false,
    principale,
    onSalva,
    onAnnulla,
  }: {
    testoIniziale: string;
    pastoIniziale: Pasto;
    /** apre subito il riquadro del codice a barre */
    codiceAperto?: boolean;
    principale: ChiaveHome;
    onSalva: (
      pasto: Pasto,
      righe: { alimento: Alimento; grammi: number; ml: number | null; stimato: boolean; testo: string }[],
    ) => Promise<void>;
    onAnnulla: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let testo = $state(testoIniziale);
  // svelte-ignore state_referenced_locally
  let pasto = $state<Pasto>(pastoIniziale);
  let righe = $state<Riga[]>([]);
  let salvataggio = $state(false);
  let errore = $state('');
  let contatore = 0;
  // svelte-ignore state_referenced_locally
  let mostraCodice = $state(codiceAperto);

  function rianalizza() {
    const daFrase = analizza(testo, tuttiAlimenti()).map((v) => ({
      ...v,
      chiave: contatore++,
      cerca: '',
      manuale: false,
      unita: unitaIniziale(v),
    }));
    // le voci aggiunte con il codice a barre non vengono dalla frase: restano
    righe = [...daFrase, ...righe.filter((r) => r.codice)];
  }
  rianalizza();

  /** Mette il cursore nella casella appena la pagina si apre (subito: su iPhone la tastiera si apre solo così). */
  function fuocoIniziale(el: HTMLTextAreaElement, attivo: boolean) {
    if (attivo) el.focus({ preventScroll: true });
  }

  /** Prodotto letto con il codice a barre: nuova voce, la quantità la scrive l'utente. */
  function aggiungiProdotto(p: Prodotto) {
    righe.push({
      testo: `codice a barre ${p.fonte.codice}`,
      alimento: p,
      alternative: [],
      grammi: null,
      ml: null,
      stimato: false,
      avvisi: [p.densita ? 'Indica i ml (o i grammi)' : 'Indica i grammi'],
      stato: 'manca-quantita',
      quantita: null,
      chiave: contatore++,
      cerca: '',
      manuale: false,
      unita: p.densita ? 'ml' : 'g',
      codice: p.fonte.codice,
    });
    mostraCodice = false;
  }

  /** Cambio di alimento: le quantità scritte a mano restano, quelle da pezzo/cucchiaio/ml si ricalcolano. */
  function scegli(r: Riga, a: Alimento) {
    const vecchio = r.alimento;
    r.alternative = [vecchio, ...r.alternative].filter((x): x is Alimento => !!x && x.id !== a.id);
    r.alimento = a;
    r.cerca = '';
    if (ePizza(a)) {
      // ogni gusto scelto parte sempre da pizza intera; poi uno cambia in Metà o scrive i grammi
      quantaPizza(r, 1);
      return;
    }
    if (r.manuale && r.ml !== null) {
      // millilitri scritti a mano: i grammi dipendono dalla densità del nuovo alimento
      const g = grammiDaMl(r.ml, a);
      r.grammi = g;
      if (g === null) r.ml = null;
      r.avvisi = g === null ? [AVVISO_NO_ML] : [];
    } else if (r.manuale) {
      r.avvisi = [];
    } else {
      const g = calcolaGrammi(r.quantita, a);
      r.grammi = g.grammi;
      r.ml = g.ml;
      r.stimato = g.stimato;
      r.avvisi = g.avvisi;
    }
    r.unita = r.manuale ? (r.ml !== null ? 'ml' : 'g') : unitaIniziale(r);
    aggiornaStato(r);
  }

  /** Pizza intera o metà: i grammi vengono dal peso della pizza intera del gusto scelto. */
  function quantaPizza(r: Riga, parte: number) {
    if (!r.alimento) return;
    r.quantita = { numero: parte, unita: 'pezzo', fattore: 1 };
    const g = calcolaGrammi(r.quantita, r.alimento);
    r.grammi = g.grammi;
    r.ml = null;
    r.unita = 'g';
    r.stimato = g.stimato;
    r.manuale = false;
    togliAvvisiQuantita(r);
    aggiornaStato(r);
  }
  const partePizza = (r: Riga) => (r.manuale ? null : r.quantita?.unita === 'pezzo' ? r.quantita.numero : null);

  function aggiornaStato(r: Riga) {
    r.stato = !r.alimento ? 'non-trovato' : r.grammi && r.grammi > 0 ? 'ok' : 'manca-quantita';
  }

  const togliAvvisiQuantita = (r: Riga) =>
    (r.avvisi = r.avvisi.filter(
      (a) => !a.startsWith('Indica') && !a.startsWith('Nessun peso') && !a.startsWith('Numero senza') && a !== AVVISO_NO_ML,
    ));

  /**
   * La quantità si aggiorna a ogni cifra, così il tasto verde si accende con la tastiera ancora aperta.
   * Intanto la casella mostra il testo com'è scritto ("0" di "0,5" non deve sparire).
   */
  let inScrittura = $state<{ chiave: number; testo: string } | null>(null);

  /** Il numero scritto è nell'unità mostrata accanto: ml o g. */
  function cambiaQuantita(r: Riga, e: Event) {
    const n = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
    const valido = n > 0 ? n : null;
    if (r.unita === 'ml' && r.alimento?.densita) {
      r.ml = valido;
      r.grammi = valido === null ? null : grammiDaMl(valido, r.alimento);
    } else {
      r.ml = null;
      r.grammi = valido;
    }
    r.stimato = false;
    r.manuale = r.grammi !== null;
    togliAvvisiQuantita(r);
    aggiornaStato(r);
  }

  /** Passa da grammi a millilitri (o viceversa) tenendo il numero scritto. */
  function cambiaUnita(r: Riga, unita: string) {
    if (!r.alimento) return;
    if (unita === 'ml' && r.unita === 'g') {
      const n = r.grammi;
      r.ml = n;
      r.grammi = n === null ? null : grammiDaMl(n, r.alimento);
      r.unita = 'ml';
    } else if (unita === 'g' && r.unita === 'ml') {
      r.grammi = r.ml;
      r.ml = null;
      r.unita = 'g';
    }
    r.stimato = false;
    r.manuale = r.grammi !== null;
    togliAvvisiQuantita(r);
    aggiornaStato(r);
  }

  const calcola = (r: Riga, k: ChiaveHome) => {
    if (!r.alimento || !r.grammi) return null;
    const x = valore100g(r.alimento.per100g, k);
    return x === null ? null : (x * r.grammi) / 100;
  };

  const pronte = $derived(righe.length > 0 && righe.every((r) => r.stato === 'ok'));
  const totKcal = $derived(righe.reduce((s, r) => s + (calcola(r, 'kcal') ?? 0), 0));
  const totPrincipale = $derived(righe.reduce((s, r) => s + (calcola(r, principale) ?? 0), 0));
  const labelPrincipale = $derived(principale === 'kcal' ? '' : principale === 'sale' ? 'g sale' : `g ${principale}`);

  async function salva() {
    if (!pronte || salvataggio) return;
    salvataggio = true;
    errore = '';
    try {
      await onSalva(
        pasto,
        righe.map((r) => ({
          alimento: r.alimento!,
          grammi: r.grammi!,
          ml: r.ml,
          stimato: r.stimato,
          testo: r.codice ? r.testo : testo,
        })),
      );
    } catch (e) {
      errore = e instanceof Error ? e.message : String(e);
      salvataggio = false;
    }
  }
</script>

<header class="barra-titolo">
  <button type="button" class="indietro" aria-label="Annulla" onclick={onAnnulla}>←</button>
  <h1>Aggiungi</h1>
  <span></span>
</header>

<div class="campo">
  <!-- la (i) accanto al titolo, come nelle pagine Obiettivi e Calcola (fuori dalla label: toccarla non sposta il cursore) -->
  <div class="con-info">
    <label for="cosa-hai-mangiato">Cosa hai mangiato</label>
    <Info titolo="Come scrivere cosa hai mangiato">
    <p>Separa gli alimenti con la <strong>quantità</strong>, una <strong>virgola</strong>, un <strong>punto</strong> o <strong>andando a capo</strong>. Poi tocca <strong>Analizza la frase</strong>.</p>
    <table class="schema">
      <thead><tr><th>Scrivi</th><th>L'app capisce</th></tr></thead>
      <tbody>
        <tr><td>pasta e fagioli</td><td>il piatto, intero</td></tr>
        <tr><td>pizza prosciutto e funghi</td><td>la pizza, intera</td></tr>
        <tr><td>pane, olio<br />oppure pane. olio</td><td>due alimenti</td></tr>
        <tr><td>100 g pasta 50 g tonno</td><td>due alimenti, con i grammi giusti</td></tr>
        <tr><td>pasta 100 g tonno 50 g</td><td>lo stesso</td></tr>
        <tr><td>una ricetta, un alimento per riga</td><td>ogni riga è un alimento</td></tr>
        <tr><td>1.5 kg cozze<br />o 1,5 kg cozze</td><td>1500 g, il punto nel numero non separa</td></tr>
      </tbody>
    </table>
    </Info>
  </div>
  <!-- 5 righe: c'è spazio per una ricetta scritta un alimento per riga -->
  <!-- aperta da "+ Aggiungi" (casella vuota): il cursore è già qui, si scrive subito -->
  <textarea id="cosa-hai-mangiato" bind:value={testo} rows="5" use:fuocoIniziale={!testoIniziale && !codiceAperto}></textarea>
</div>
<!-- a destra, più comodi da toccare col pollice: codice a barre e Analizza la frase -->
<div class="azioni">
  {#if !mostraCodice}
    <!-- stesso disegno del pulsante nel Diario (Home.svelte) -->
    <button type="button" class="secondario codice" aria-label="Aggiungi con il codice a barre" title="Codice a barre"
      onclick={() => (mostraCodice = true)}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
        <rect x="2" y="5" width="2" height="14" /><rect x="6" y="5" width="1" height="14" /><rect x="9" y="5" width="2" height="14" />
        <rect x="13" y="5" width="1" height="14" /><rect x="16" y="5" width="3" height="14" /><rect x="21" y="5" width="1" height="14" />
      </svg>
    </button>
  {/if}
  <button type="button" class="secondario" onclick={rianalizza}>Analizza la frase</button>
</div>

{#if mostraCodice}
  <CodiceBarre onAggiungi={aggiungiProdotto} onChiudi={() => (mostraCodice = false)} />
{/if}

<fieldset class="pasti">
  <legend>Pasto</legend>
  {#each PASTI as p (p.key)}
    <label class:scelto={pasto === p.key}>
      <input type="radio" name="pasto" value={p.key} bind:group={pasto} />
      {p.label}
    </label>
  {/each}
</fieldset>

{#if righe.length === 0 && testo.trim()}
  <p class="muted">Nessun alimento riconosciuto. Scrivi per esempio “100g pollo, 1 banana”.</p>
{/if}

<ul class="righe">
  {#each righe as r (r.chiave)}
    <li class:attenzione={r.stato !== 'ok'}>
      <p class="origine">“{r.testo}”</p>

      {#if r.alimento}
        <div class="scelta">
          <select aria-label="Alimento" value={r.alimento.id}
            onchange={(e) => scegli(r, tuttiAlimenti().find((a) => a.id === (e.currentTarget as HTMLSelectElement).value)!)}>
            <option value={r.alimento.id}>{r.alimento.nome}</option>
            {#each r.alternative as a (a.id)}
              <option value={a.id}>{a.nome}</option>
            {/each}
          </select>
          <span class="grammi">
            <input type="number" inputmode="decimal" min="1" use:sopraTastiera={'.salva'}
              value={inScrittura?.chiave === r.chiave ? inScrittura.testo : ((r.unita === 'ml' ? r.ml : r.grammi) ?? '')}
              aria-label={r.unita === 'ml' ? 'Millilitri' : 'Grammi'}
              oninput={(e) => {
                inScrittura = { chiave: r.chiave, testo: e.currentTarget.value };
                cambiaQuantita(r, e);
              }}
              enterkeyhint="done"
              onkeydown={(e) => {
                // Invio chiude la tastiera, senza passare alla casella "Cerca un altro alimento"
                if (e.key !== 'Enter') return;
                e.preventDefault();
                e.currentTarget.blur();
              }}
              onblur={() => (inScrittura = null)} />
            {#if r.alimento.densita}
              <select class="unita" aria-label="Unità" value={r.unita}
                onchange={(e) => cambiaUnita(r, (e.currentTarget as HTMLSelectElement).value)}>
                <option value="g">g</option>
                <option value="ml">ml</option>
              </select>
            {:else}
              g
            {/if}
          </span>
        </div>
        {#if ePizza(r.alimento)}
          <div class="parti-pizza" role="group" aria-label="Quanta pizza">
            <button type="button" aria-pressed={partePizza(r) === 1} onclick={() => quantaPizza(r, 1)}>Intera</button>
            <button type="button" aria-pressed={partePizza(r) === 0.5} onclick={() => quantaPizza(r, 0.5)}>Metà</button>
            <span class="muted">o scrivi i grammi</span>
          </div>
        {/if}
        {#if r.ml !== null && r.grammi}
          <p class="muted conversione">{arrotonda(r.ml)} ml = {arrotonda(r.grammi)} g ({r.alimento.densita?.descrizioneFonte}{r.alimento.fonte.nome === 'Open Food Facts' ? '' : ', fonte USDA'})</p>
        {/if}
      {/if}

      <!-- si apre solo toccandola: il tasto "avanti" della tastiera (Android, frecce dell'iPhone) non ci deve arrivare -->
      <input class="cerca" type="search" bind:value={r.cerca} use:soloAlTocco
        placeholder={r.alimento ? 'Non è questo? Cerca un altro alimento' : 'Alimento non trovato: cercalo qui'} />
      {#if r.cerca.trim()}
        <ul class="risultati">
          {#each searchFoods(tuttiAlimenti(), r.cerca, 6) as s (s.alimento.id)}
            <li><button type="button" onclick={() => scegli(r, s.alimento)}>{s.alimento.nome}</button></li>
          {:else}
            <li class="muted">Nessun risultato</li>
          {/each}
        </ul>
      {/if}

      {#if r.alimento?.fonte.nome === 'Stima da ricetta' && r.alimento.fonte.piatto}
        <p class="muted ricetta">
          Stima da ricetta adattata: {r.alimento.fonte.nota}.
          <a class="link" href={r.alimento.fonte.url} target="_blank" rel="noopener">Vedi la ricetta</a>
        </p>
      {:else if r.alimento?.fonte.nome === 'Stima da ricetta'}
        <p class="muted ricetta">
          {r.alimento.fonte.tipo === 'adattata' ? 'Stima da ricetta adattata' : 'Stima da ricetta italiana'}:
          {r.alimento.fonte.nota}. 1 pizza = ingredienti crudi; se pesi la pizza cotta il risultato è un po' basso.
        </p>
      {:else if r.alimento}
        <p class="muted ricetta">Valori: {fonteBreve(r.alimento)}</p>
      {/if}
      {#if r.stimato}<span class="tag stimato">peso stimato</span>{/if}
      <!-- "Indica i grammi" non si mostra: bastano la casella vuota, il bordo giallo e il tasto Salva spento -->
      {#each r.avvisi.filter((a) => !a.startsWith('Indica')) as a (a)}<span class="tag avviso">{a}</span>{/each}

      {#if r.stato === 'ok'}
        <p class="muted valori">
          {arrotonda(calcola(r, 'kcal') ?? 0)} kcal
          {#if principale !== 'kcal'}· {calcola(r, principale) === null ? 'sconosciuto' : `${arrotonda(calcola(r, principale)!)} ${labelPrincipale}`}{/if}
        </p>
      {/if}
      <button type="button" class="rimuovi" onclick={() => (righe = righe.filter((x) => x !== r))}>Togli</button>
    </li>
  {/each}
</ul>

{#if righe.length > 0}
  <p class="totale">Totale: <strong>{arrotonda(totKcal)} kcal</strong>{#if principale !== 'kcal'} · <strong>{arrotonda(totPrincipale)} {labelPrincipale}</strong>{/if}</p>
{/if}
{#if errore}<p class="errore">{errore}</p>{/if}

<button type="button" class="salva" disabled={!pronte || salvataggio} onclick={salva}>
  Salva
</button>

<style>
  .barra-titolo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
  }
  .barra-titolo h1 {
    margin: 0;
    font-size: 1.3rem;
  }
  .indietro {
    width: 44px;
    height: 44px;
    font-size: 1.4rem;
    background: none;
    border: none;
    color: var(--muted);
    cursor: pointer;
  }
  .campo label,
  legend {
    display: block;
    font-weight: 600;
    margin-bottom: 0.3rem;
  }
  .con-info {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.3rem;
  }
  .con-info label {
    margin-bottom: 0;
  }
  textarea,
  select,
  input {
    font: inherit;
    font-size: 16px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  textarea {
    width: 100%;
    padding: 0.6rem;
    resize: vertical;
  }
  .azioni {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .secondario {
    margin-top: 0.4rem;
    padding: 0.5rem 0.8rem;
    background: none;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    cursor: pointer;
  }
  .codice {
    display: flex;
    align-items: center;
  }
  /* schema "Scrivi / L'app capisce" nella finestra (i) */
  .schema {
    width: 100%;
    margin: 0 0 0.8rem;
    border-collapse: collapse;
    font-size: 0.85rem;
    line-height: 1.35;
  }
  .schema th {
    text-align: left;
    font-weight: 600;
    color: var(--muted);
    padding: 0 0.4rem 0.3rem 0;
    border-bottom: 1px solid var(--border);
  }
  .schema td {
    vertical-align: top;
    padding: 0.4rem 0.4rem 0.4rem 0;
    border-bottom: 1px solid var(--border);
  }
  /* quello che si scrive, come nelle caselle di esempio */
  .schema td:first-child {
    width: 52%;
    font-weight: 600;
  }
  .schema tr:last-child td {
    border-bottom: none;
  }
  .pasti {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    border: none;
    padding: 0;
    margin: 1rem 0;
  }
  .pasti label {
    padding: 0.4rem 0.8rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    cursor: pointer;
  }
  .pasti label.scelto {
    border-color: var(--accent);
    color: var(--accent);
    font-weight: 600;
  }
  .pasti input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .righe {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .righe > li {
    padding: 0.75rem;
    margin-bottom: 0.6rem;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-2);
  }
  .righe > li.attenzione {
    border-color: var(--giallo);
  }
  .origine {
    margin: 0 0 0.4rem;
    color: var(--muted);
    font-size: 0.85rem;
  }
  .parti-pizza {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .parti-pizza button {
    padding: 0.45rem 1rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: none;
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
  .parti-pizza button[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--accent);
    color: #fff;
    font-weight: 600;
  }
  .parti-pizza span {
    font-size: 0.85rem;
  }
  .scelta {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .scelta select {
    flex: 1;
    min-width: 0;
    padding: 0.5rem;
  }
  .grammi {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    color: var(--muted);
  }
  .grammi input {
    width: 4.5rem;
    padding: 0.5rem;
    text-align: right;
  }
  .scelta select.unita {
    flex: none;
    padding: 0.5rem 0.3rem;
  }
  /* link della ricetta: colore dell'app (nei temi Quaderno e Lavagna lo decide app.css, classe .link) */
  .ricetta a {
    color: var(--accent);
    font-weight: 600;
  }
  .conversione,
  .ricetta {
    margin: 0.35rem 0 0;
    font-size: 0.8rem;
  }
  .cerca {
    width: 100%;
    margin-top: 0.5rem;
    padding: 0.45rem 0.6rem;
    font-size: 16px;
  }
  .risultati {
    list-style: none;
    margin: 0.3rem 0;
    padding: 0;
  }
  .risultati button {
    width: 100%;
    padding: 0.5rem 0.25rem;
    text-align: left;
    background: none;
    border: none;
    border-bottom: 1px solid var(--border);
    color: var(--text);
    cursor: pointer;
  }
  .tag {
    display: inline-block;
    margin: 0.4rem 0.3rem 0 0;
    padding: 0.1rem 0.45rem;
    border-radius: 6px;
    font-size: 0.8rem;
  }
  .stimato {
    background: var(--stimato);
  }
  .avviso {
    background: color-mix(in srgb, var(--giallo) 25%, transparent);
  }
  .valori {
    margin: 0.4rem 0 0;
  }
  .rimuovi {
    display: block;
    margin-top: 0.5rem;
    padding: 0.45rem 1rem;
    background: color-mix(in srgb, var(--giallo) 25%, transparent);
    border: none;
    border-radius: 8px;
    color: var(--text);
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .totale {
    margin: 0.5rem 0;
  }
  .errore {
    color: var(--rosso);
  }
  .muted {
    color: var(--muted);
  }
  .salva {
    width: 100%;
    min-height: 48px;
    margin-top: 0.5rem;
    border: none;
    border-radius: 12px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .salva:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
