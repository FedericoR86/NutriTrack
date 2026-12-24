<script lang="ts">
  import Info from './Info.svelte';
  import MieiProdotti from './MieiProdotti.svelte';
  import { relativeDayLabel } from '../lib/date';
  import { PASTI, type Impostazioni, type Pasto, type Voce } from '../lib/db/db';
  import { fonteBreve, searchFoods, type Alimento } from '../lib/foods';
  import { tuttiAlimenti } from '../lib/foods/catalogo.svelte';
  import { quantitaPer } from '../lib/inverso';
  import { NUTRIENTI_HOME, arrotonda, calcolaTotali, infoNutriente, type ChiaveHome } from '../lib/nutrients';

  let {
    giorno,
    voci,
    impostazioni,
    onAggiungi,
  }: {
    giorno: string;
    voci: Voce[];
    impostazioni: Impostazioni;
    /** mette nel diario il risultato del calcolo, nel pasto scelto */
    onAggiungi: (pasto: Pasto, riga: { alimento: Alimento; grammi: number; ml: number | null; testo: string }) => void;
  } = $props();

  const totali = $derived(calcolaTotali(voci));
  const giornoTesto = $derived(relativeDayLabel(giorno).toLowerCase());

  /** Quanto manca al minimo o resta fino al limite del giorno; null se non c'è obiettivo o non manca niente. */
  function rimanente(k: ChiaveHome): { valore: number; testo: string } | null {
    const ob = impostazioni.obiettivi[k];
    if (ob.tipo === 'nessuno' || ob.valore === null) return null;
    const diff = ob.valore - totali[k].valore;
    if (diff <= 0) return null;
    const u = infoNutriente(k).unita;
    return { valore: diff, testo: `${giornoTesto} ${ob.tipo === 'min' ? 'ne mancano' : 'ne restano'} ${arrotonda(diff)} ${u}` };
  }
  const valoreIniziale = (k: ChiaveHome) => {
    const r = rimanente(k);
    return r ? Math.round(r.valore) : null;
  };

  let cerca = $state('');
  let alimento = $state<Alimento | null>(null);
  let nutriente = $state<ChiaveHome>('kcal');
  // svelte-ignore state_referenced_locally
  let valore = $state<number | null>(valoreIniziale('kcal'));

  const info = $derived(infoNutriente(nutriente));
  const resto = $derived(rimanente(nutriente));
  const risultato = $derived(alimento && valore !== null && valore > 0 ? quantitaPer(alimento, nutriente, valore) : null);

  function scegli(a: Alimento) {
    alimento = a;
    cerca = '';
    sceltaPasto = false;
  }
  function cambiaNutriente(k: ChiaveHome) {
    nutriente = k;
    valore = valoreIniziale(k);
  }

  // ---- "Aggiungi al diario": prima si sceglie il pasto ----
  let sceltaPasto = $state(false);
  /** la stessa quantità che si legge a schermo (139 g, 4,5 g), così nel diario c'è quello che hai visto */
  const comeMostrato = (x: number) => (Math.abs(x) >= 10 ? Math.round(x) : Math.round(x * 10) / 10); // come arrotonda()
  function aggiungi(pasto: Pasto) {
    if (!alimento || risultato?.tipo !== 'ok') return;
    onAggiungi(pasto, {
      alimento,
      grammi: comeMostrato(risultato.grammi),
      ml: risultato.ml === null ? null : comeMostrato(risultato.ml),
      testo: `Calcola: ${arrotonda(valore!)} ${info.unita === 'kcal' ? 'kcal' : `g di ${info.label.toLowerCase()}`}`,
    });
  }
  const nomeMinuscolo = (a: Alimento) => a.nome.charAt(0).toLowerCase() + a.nome.slice(1);
  /** singolare/plurale sul numero come viene mostrato (0,95 → "1" → "pezzo") */
  const unitaPezzo = (u: 'pezzo' | 'fetta', n: number) => {
    const uno = arrotonda(n) === '1';
    return u === 'fetta' ? (uno ? 'fetta' : 'fette') : uno ? 'pezzo' : 'pezzi';
  };
</script>

<!-- "riquadro": nessuno stile nel tema originale; nel tema Quaderno diventa una scheda con cornice (app.css) -->
<div class="riquadro">
<h1 class="con-info">
  Calcola i grammi
  <Info titolo="Calcola i grammi">
    <p>Ti dice <strong>quanti grammi</strong> di un alimento puoi mangiare per avere le calorie (o i grammi di un nutriente) che vuoi.</p>
    <ol>
      <li><strong>Alimento:</strong> cercalo per nome. Ci sono anche i prodotti salvati con il codice a barre: puoi anche tenerne premuto uno in "I miei prodotti", più in basso, e trascinarlo sulla casella Alimento.</li>
      <li><strong>Quantità:</strong> scrivi quante kcal vuoi, oppure scegli un nutriente (per esempio "g di proteine").</li>
      <li>L'app mostra i <strong>grammi</strong> e, quando si può, anche i pezzi o le fette (peso stimato) o i ml per i liquidi. Sotto trovi gli altri nutrienti di quella quantità.</li>
    </ol>
    <p>Se hai un obiettivo, sotto la quantità vedi quanto ti manca o ti resta oggi secondo il diario: con <strong>"Usa questo valore"</strong> lo metti nel calcolo.</p>
    <p class="piccola">
      Esempio: oggi ti mancano 100 kcal e vuoi mangiare delle noci. Scegli "Noci (sgusciate)", scrivi 100 kcal:
      puoi mangiarne circa 14 g per arrivarci senza superarle.
    </p>
    <p class="piccola">Il calcolo da solo non salva niente. Se vuoi mangiarlo, tocca <strong>"Aggiungi al diario"</strong> e scegli il pasto.</p>
  </Info>
</h1>

<!-- data-lascia-alimento: qui si può lasciare un prodotto trascinato da "I miei prodotti" -->
<div class="campo" data-lascia-alimento="">
  <span>Alimento</span>
  {#if alimento}
    <span class="scelto">
      <strong>{alimento.nome}</strong>
      <button type="button" class="link" onclick={() => (alimento = null)}>cambia</button>
    </span>
  {:else}
    <input type="search" bind:value={cerca} aria-label="Cerca alimento" />
  {/if}
</div>
{#if !alimento && cerca.trim()}
  <ul class="risultati">
    {#each searchFoods(tuttiAlimenti(), cerca, 6) as s (s.alimento.id)}
      <li><button type="button" onclick={() => scegli(s.alimento)}>{s.alimento.nome}</button></li>
    {:else}
      <li class="muted">Nessun risultato</li>
    {/each}
  </ul>
{/if}

<div class="campo">
  <span>Quantità</span>
  <div class="riga">
    <input type="number" inputmode="decimal" min="1" bind:value={valore} aria-label="Valore da raggiungere" />
    <select aria-label="Nutriente" value={nutriente}
      onchange={(e) => cambiaNutriente((e.currentTarget as HTMLSelectElement).value as ChiaveHome)}>
      {#each NUTRIENTI_HOME as n (n.key)}
        <option value={n.key}>{n.unita === 'kcal' ? 'kcal' : `g di ${n.label.toLowerCase()}`}</option>
      {/each}
    </select>
  </div>
  {#if resto}
    <p class="muted nota">
      Dal diario: {resto.testo}.
      {#if valore !== Math.round(resto.valore)}
        <button type="button" class="link" onclick={() => (valore = Math.round(resto.valore))}>Usa questo valore</button>
      {/if}
    </p>
  {/if}
</div>

{#if alimento && risultato}
  <section class="risultato">
    <!-- chiude il risultato: l'alimento scelto viene tolto e si può cercarne un altro -->
    <button type="button" class="chiudi-risultato" aria-label="Chiudi il risultato"
      onclick={() => { alimento = null; sceltaPasto = false; }}>✕</button>
    {#if risultato.tipo === 'ok'}
      <p class="grande">≈ {arrotonda(risultato.grammi)} g</p>
      <p>
        di {nomeMinuscolo(alimento)}
        {#if risultato.ml !== null}<br />(≈ {arrotonda(risultato.ml)} ml){/if}
      </p>
      {#if risultato.pezzi}
        <p class="muted">
          ≈ {arrotonda(risultato.pezzi.quantita)} {unitaPezzo(risultato.pezzi.unita, risultato.pezzi.quantita)}
          (1 {risultato.pezzi.unita} ≈ {risultato.pezzi.grammiPezzo} g, peso stimato)
        </p>
      {/if}
      <ul class="valori">
        {#each NUTRIENTI_HOME.filter((n) => n.key !== 'sale') as n (n.key)}
          <li class:evidenza={n.key === nutriente}>
            <span>{n.label}</span>
            <span>{risultato.valori[n.key] === null ? 'sconosciuto' : `${arrotonda(risultato.valori[n.key]!)} ${n.unita}`}</span>
          </li>
        {/each}
      </ul>
      <p class="muted nota">
        Valori per 100 g: {fonteBreve(alimento)}. È un calcolo indicativo.
      </p>

      {#if !sceltaPasto}
        <button type="button" class="aggiungi" onclick={() => (sceltaPasto = true)}>+ Aggiungi al diario</button>
      {:else}
        <div class="pasti" role="group" aria-label="In quale pasto?">
          <p><strong>In quale pasto?</strong> <span class="muted">({giornoTesto})</span></p>
          <div class="scelte-pasto">
            {#each PASTI as p (p.key)}
              <button type="button" onclick={() => aggiungi(p.key)}>{p.label}</button>
            {/each}
          </div>
          <button type="button" class="link" onclick={() => (sceltaPasto = false)}>Annulla</button>
        </div>
      {/if}
    {:else if risultato.tipo === 'zero'}
      <p>{alimento.nome} non contiene {info.label.toLowerCase()}: nessuna quantità ti fa arrivare a {arrotonda(valore!)} {info.unita}.</p>
    {:else}
      <p>La fonte non indica {info.label.toLowerCase()} per {nomeMinuscolo(alimento)}: non posso fare il calcolo.</p>
    {/if}
  </section>
{:else if alimento}
  <p class="muted">Scrivi la quantità per vedere i grammi.</p>
{/if}
</div>

<div class="riquadro">
  <MieiProdotti onScegli={scegli} />
</div>

<style>
  h1 {
    margin: 0.3rem 0 1rem;
    font-size: 1.3rem;
  }
  .con-info {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .muted {
    color: var(--muted);
  }
  .campo {
    display: block;
    margin-bottom: 1rem;
  }
  /* casella Alimento mentre ci passa sopra un prodotto trascinato */
  .campo:global(.lascia-qui) {
    border-radius: 10px;
    outline: 2px dashed var(--accent);
    outline-offset: 4px;
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .campo > span:first-child {
    display: block;
    font-weight: 600;
    margin-bottom: 0.3rem;
  }
  input,
  select {
    font: inherit;
    font-size: 16px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.55rem 0.6rem;
  }
  input[type='search'] {
    width: 100%;
    box-sizing: border-box;
  }
  .riga {
    display: flex;
    gap: 0.5rem;
  }
  .riga input {
    width: 6.5rem;
  }
  .riga select {
    flex: 1;
    min-width: 0;
  }
  .scelto {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
  }
  .link {
    padding: 0;
    background: none;
    border: none;
    color: var(--accent);
    font: inherit;
    cursor: pointer;
  }
  .nota {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
  }
  .risultati {
    list-style: none;
    margin: -0.6rem 0 1rem;
    padding: 0;
  }
  .risultati button {
    width: 100%;
    padding: 0.55rem 0.25rem;
    text-align: left;
    background: none;
    border: none;
    border-bottom: 1px solid var(--border);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
  .risultato {
    position: relative;
    padding: 1rem;
    border-radius: 14px;
    background: var(--surface);
  }
  .risultato p {
    margin: 0 0 0.4rem;
  }
  .chiudi-risultato {
    position: absolute;
    top: 0.35rem;
    right: 0.35rem;
    width: 40px;
    height: 40px;
    padding: 0;
    background: none;
    border: none;
    color: var(--muted);
    font: inherit;
    font-size: 1.1rem;
    cursor: pointer;
  }
  .grande {
    font-size: 2.2rem;
    font-weight: 700;
    color: var(--accent);
  }
  .valori {
    list-style: none;
    margin: 0.8rem 0 0.4rem;
    padding: 0;
  }
  .valori li {
    display: flex;
    justify-content: space-between;
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--border);
  }
  .valori li.evidenza {
    font-weight: 700;
  }
  .aggiungi {
    width: 100%;
    margin-top: 0.8rem;
    padding: 0.7rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .pasti {
    margin-top: 0.8rem;
  }
  .scelte-pasto {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.2rem 0 0.6rem;
  }
  .scelte-pasto button {
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--accent);
    border-radius: 999px;
    background: none;
    color: var(--accent);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
