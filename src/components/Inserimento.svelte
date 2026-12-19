<script lang="ts">
  import { PASTI, type Pasto } from '../lib/db/db';
  import { ALIMENTI, searchFoods, type Alimento } from '../lib/foods';
  import { arrotonda, valore100g, type ChiaveHome } from '../lib/nutrients';
  import { analizza, calcolaGrammi, type VoceRiconosciuta } from '../lib/parser/parse';

  interface Riga extends VoceRiconosciuta {
    chiave: number;
    cerca: string;
    /** grammi scritti dall'utente in questa schermata */
    manuale: boolean;
  }

  let {
    testoIniziale,
    pastoIniziale,
    principale,
    onSalva,
    onAnnulla,
  }: {
    testoIniziale: string;
    pastoIniziale: Pasto;
    principale: ChiaveHome;
    onSalva: (pasto: Pasto, righe: { alimento: Alimento; grammi: number; stimato: boolean; testo: string }[]) => Promise<void>;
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

  function rianalizza() {
    righe = analizza(testo, ALIMENTI).map((v) => ({ ...v, chiave: contatore++, cerca: '', manuale: false }));
  }
  rianalizza();

  /** Cambio di alimento: i grammi scritti a mano restano, quelli da pezzo/cucchiaio si ricalcolano. */
  function scegli(r: Riga, a: Alimento) {
    const vecchio = r.alimento;
    r.alternative = [vecchio, ...r.alternative].filter((x): x is Alimento => !!x && x.id !== a.id);
    r.alimento = a;
    r.cerca = '';
    if (r.manuale) {
      r.avvisi = [];
    } else {
      const g = calcolaGrammi(r.quantita, a);
      r.grammi = g.grammi;
      r.stimato = g.stimato;
      r.avvisi = g.avvisi;
    }
    aggiornaStato(r);
  }

  function aggiornaStato(r: Riga) {
    r.stato = !r.alimento ? 'non-trovato' : r.grammi && r.grammi > 0 ? 'ok' : 'manca-quantita';
  }

  function cambiaGrammi(r: Riga, e: Event) {
    const n = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
    r.grammi = n > 0 ? n : null;
    r.stimato = false;
    r.manuale = r.grammi !== null;
    r.avvisi = r.avvisi.filter((a) => !a.startsWith('Indica') && !a.startsWith('Nessun peso') && !a.startsWith('Numero senza'));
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
        righe.map((r) => ({ alimento: r.alimento!, grammi: r.grammi!, stimato: r.stimato, testo })),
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

<label class="campo">
  <span>Cosa hai mangiato</span>
  <textarea bind:value={testo} rows="2"></textarea>
</label>
<button type="button" class="secondario" onclick={rianalizza}>Rianalizza la frase</button>

<fieldset class="pasti">
  <legend>Pasto</legend>
  {#each PASTI as p (p.key)}
    <label class:scelto={pasto === p.key}>
      <input type="radio" name="pasto" value={p.key} bind:group={pasto} />
      {p.label}
    </label>
  {/each}
</fieldset>

{#if righe.length === 0}
  <p class="muted">Nessun alimento riconosciuto. Scrivi per esempio “100g pollo, 1 banana”.</p>
{/if}

<ul class="righe">
  {#each righe as r (r.chiave)}
    <li class:attenzione={r.stato !== 'ok'}>
      <p class="origine">“{r.testo}”</p>

      {#if r.alimento}
        <div class="scelta">
          <select aria-label="Alimento" value={r.alimento.id}
            onchange={(e) => scegli(r, ALIMENTI.find((a) => a.id === (e.currentTarget as HTMLSelectElement).value)!)}>
            <option value={r.alimento.id}>{r.alimento.nome}</option>
            {#each r.alternative as a (a.id)}
              <option value={a.id}>{a.nome}</option>
            {/each}
          </select>
          <label class="grammi">
            <input type="number" inputmode="decimal" min="1" value={r.grammi ?? ''} placeholder="?" aria-label="Grammi"
              onchange={(e) => cambiaGrammi(r, e)} />
            g
          </label>
        </div>
      {/if}

      <input class="cerca" type="search" bind:value={r.cerca}
        placeholder={r.alimento ? 'Non è questo? Cerca un altro alimento' : 'Alimento non trovato: cercalo qui'} />
      {#if r.cerca.trim()}
        <ul class="risultati">
          {#each searchFoods(ALIMENTI, r.cerca, 6) as s (s.alimento.id)}
            <li><button type="button" onclick={() => scegli(r, s.alimento)}>{s.alimento.nome}</button></li>
          {:else}
            <li class="muted">Nessun risultato</li>
          {/each}
        </ul>
      {/if}

      {#if r.stimato}<span class="tag stimato">peso stimato</span>{/if}
      {#each r.avvisi as a (a)}<span class="tag avviso">{a}</span>{/each}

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
  {pronte ? 'Salva nel diario' : 'Completa le voci evidenziate'}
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
  .campo span,
  legend {
    display: block;
    font-weight: 600;
    margin-bottom: 0.3rem;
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
  .secondario {
    margin-top: 0.4rem;
    padding: 0.5rem 0.8rem;
    background: none;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    cursor: pointer;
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
    margin-top: 0.4rem;
    padding: 0.25rem 0;
    background: none;
    border: none;
    color: var(--muted);
    text-decoration: underline;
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
