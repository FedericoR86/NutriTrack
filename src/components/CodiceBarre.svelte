<script lang="ts">
  import Scanner from './Scanner.svelte';
  import { db, type Prodotto } from '../lib/db/db';
  import { mieiProdotti, salvaProdotto } from '../lib/foods/catalogo.svelte';
  import {
    cercaCodice,
    creaProdotto,
    pulisciCodice,
    type ProdottoLetto,
  } from '../lib/foods/openfoodfacts';
  import type { Nutrienti } from '../lib/foods/types';

  let { onAggiungi, onChiudi }: { onAggiungi: (p: Prodotto) => void; onChiudi: () => void } = $props();

  type Campo = { k: keyof Nutrienti; label: string; unita: string };
  const CAMPI: Campo[] = [
    { k: 'kcal', label: 'Energia', unita: 'kcal' },
    { k: 'grassi', label: 'Grassi', unita: 'g' },
    { k: 'carboidrati', label: 'Carboidrati', unita: 'g' },
    { k: 'zuccheri', label: '  di cui zuccheri', unita: 'g' },
    { k: 'fibra', label: 'Fibre', unita: 'g' },
    { k: 'proteine', label: 'Proteine', unita: 'g' },
  ];

  let testo = $state('');
  let stato = $state<'inizio' | 'cerco' | 'trovato' | 'non-trovato' | 'errore'>('inizio');
  let messaggio = $state('');
  let letto = $state<ProdottoLetto | null>(null);
  /** valori nei campi, come testo: vuoto = sconosciuto */
  let valori = $state<Record<keyof Nutrienti, string>>({ kcal: '', proteine: '', carboidrati: '', zuccheri: '', grassi: '', fibra: '', sodio: '' });
  /** il sale si mostra in g come sull'etichetta; il sodio si ricava (sale / 2,5) */
  let sale = $state('');
  let salvataggio = $state(false);

  const testoNum = (x: number | null) => (x === null ? '' : String(x).replace('.', ','));
  const leggiNum = (s: string): number | null => {
    const t = s.trim().replace(',', '.');
    if (t === '') return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };

  let scansione = $state(false);

  function lettoDallaFotocamera(codice: string) {
    scansione = false;
    testo = codice;
    cercaCodiceScritto();
  }

  function cerca(e: SubmitEvent) {
    e.preventDefault();
    cercaCodiceScritto();
  }

  async function cercaCodiceScritto() {
    const codice = pulisciCodice(testo);
    if (!codice) {
      stato = 'errore';
      messaggio = 'Il codice a barre ha da 8 a 14 cifre (i numeri sotto le barre).';
      return;
    }
    // già salvato: si usa la copia sul telefono, anche senza internet
    const salvato = mieiProdotti().find((p) => p.fonte.codice === codice);
    if (salvato) {
      onAggiungi(salvato);
      return;
    }
    stato = 'cerco';
    const esito = await cercaCodice(codice);
    if (esito.tipo === 'non-trovato') {
      stato = 'non-trovato';
      return;
    }
    if (esito.tipo === 'errore') {
      stato = 'errore';
      messaggio = esito.messaggio;
      return;
    }
    letto = esito.prodotto;
    for (const c of CAMPI) valori[c.k] = testoNum(letto.per100g[c.k]);
    sale = letto.per100g.sodio === null ? '' : testoNum(Math.round((letto.per100g.sodio / 400) * 100) / 100);
    messaggio = esito.tipo === 'senza-valori' ? 'Su Open Food Facts mancano le calorie: copiale dall’etichetta.' : '';
    stato = 'trovato';
  }

  const numeri = $derived(Object.fromEntries(CAMPI.map((c) => [c.k, leggiNum(valori[c.k])])) as Record<keyof Nutrienti, number | null>);
  const saleNum = $derived(leggiNum(sale));
  const errori = $derived([
    ...CAMPI.filter((c) => Number.isNaN(numeri[c.k])).map((c) => `${c.label.trim()}: numero non valido`),
    ...(Number.isNaN(saleNum) ? ['Sale: numero non valido'] : []),
    ...(numeri.kcal === null ? ['Servono almeno le calorie'] : []),
    ...((numeri.zuccheri ?? 0) > (numeri.carboidrati ?? Infinity) ? ['Gli zuccheri non possono superare i carboidrati'] : []),
  ]);

  async function salva() {
    if (!letto || errori.length > 0 || salvataggio) return;
    salvataggio = true;
    const per100g: Nutrienti = {
      ...(numeri as Nutrienti),
      // stesso arrotondamento della lettura, per non segnare "corretto" un valore non toccato
      sodio: saleNum === null ? null : Math.round(saleNum * 400),
    };
    if (letto.per100g.sodio !== null && saleNum === Math.round((letto.per100g.sodio / 400) * 100) / 100) {
      per100g.sodio = letto.per100g.sodio;
    }
    try {
      const p = creaProdotto(letto, per100g);
      await salvaProdotto(db, p);
      onAggiungi(p);
    } catch (e) {
      stato = 'errore';
      messaggio = `Prodotto non salvato: ${e instanceof Error ? e.message : String(e)}`;
      salvataggio = false;
    }
  }
</script>

<section class="codice" aria-label="Codice a barre">
  <div class="testa">
    <h2>Codice a barre</h2>
    <button type="button" class="chiudi" aria-label="Chiudi codice a barre" onclick={onChiudi}>✕</button>
  </div>

  {#if scansione}
    <Scanner onCodice={lettoDallaFotocamera} onChiudi={() => (scansione = false)} />
  {:else}
    <button type="button" class="scansiona" onclick={() => (scansione = true)} disabled={stato === 'cerco'}>
      📷 Scansiona con la fotocamera
    </button>
  {/if}

  <form onsubmit={cerca}>
    <input type="text" inputmode="numeric" autocomplete="off" bind:value={testo} enterkeyhint="search"
      aria-label="Numero del codice a barre" placeholder="Numeri sotto le barre" />
    <button type="submit" disabled={stato === 'cerco' || !testo.trim()}>{stato === 'cerco' ? 'Cerco…' : 'Cerca'}</button>
  </form>

  {#if stato === 'non-trovato'}
    <p class="avviso">Prodotto non presente su Open Food Facts. Per ora puoi aggiungerlo scrivendo l’alimento simile più vicino.</p>
  {:else if stato === 'errore'}
    <p class="avviso">{messaggio}</p>
  {:else if stato === 'trovato' && letto}
    <div class="prodotto">
      {#if letto.immagine}<img src={letto.immagine} alt="" width="64" height="64" />{/if}
      <div>
        <strong>{letto.nome}</strong>
        {#if letto.marca}<br /><span class="muted">{letto.marca}{letto.quantita ? ` · ${letto.quantita}` : ''}</span>{/if}
      </div>
    </div>

    <p class="muted nota">
      Valori per {letto.per100ml ? '100 ml' : '100 g'} inseriti dagli utenti di Open Food Facts:
      <strong>controlla che siano uguali all’etichetta</strong> e correggili se serve. Campo vuoto = sconosciuto.
    </p>
    {#if messaggio}<p class="avviso">{messaggio}</p>{/if}

    <table>
      <tbody>
        {#each CAMPI as c (c.k)}
          <tr>
            <th scope="row">{c.label}</th>
            <td><input type="text" inputmode="decimal" bind:value={valori[c.k]} placeholder="?" aria-label="{c.label.trim()} per 100" /></td>
            <td class="muted">{c.unita}</td>
          </tr>
        {/each}
        <tr>
          <th scope="row">Sale</th>
          <td><input type="text" inputmode="decimal" bind:value={sale} placeholder="?" aria-label="Sale per 100" /></td>
          <td class="muted">g</td>
        </tr>
      </tbody>
    </table>

    {#each errori as e (e)}<p class="avviso">{e}</p>{/each}

    <button type="button" class="salva" disabled={errori.length > 0 || salvataggio} onclick={salva}>
      Salva in “I miei prodotti” e aggiungi
    </button>
    <p class="muted nota">
      Fonte: <a href={letto.url} target="_blank" rel="noopener noreferrer">Open Food Facts</a> (licenza ODbL).
      Il prodotto resta sul telefono: la prossima volta lo trovi anche senza internet, scrivendone il nome.
    </p>
  {:else}
    <p class="muted nota">Scansiona il codice, oppure scrivi il numero e tocca Cerca. Serve internet solo la prima volta per ogni prodotto.</p>
  {/if}
</section>

<style>
  .codice {
    margin: 0.8rem 0;
    padding: 0.75rem;
    border: 1px solid var(--accent);
    border-radius: 12px;
    background: var(--surface-2);
  }
  .testa {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .chiudi {
    width: 40px;
    height: 40px;
    background: none;
    border: none;
    color: var(--muted);
    font-size: 1.1rem;
    cursor: pointer;
  }
  .scansiona {
    width: 100%;
    min-height: 46px;
    margin-top: 0.5rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  form {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.4rem;
  }
  input {
    font: inherit;
    font-size: 16px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.5rem;
  }
  form input {
    flex: 1;
    min-width: 0;
    letter-spacing: 0.05em;
  }
  form button,
  .salva {
    padding: 0 1rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .salva {
    width: 100%;
    min-height: 46px;
    margin-top: 0.6rem;
  }
  .prodotto {
    display: flex;
    gap: 0.7rem;
    align-items: center;
    margin-top: 0.8rem;
  }
  .prodotto img {
    object-fit: contain;
    border-radius: 8px;
    background: #fff;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 0.4rem;
  }
  th {
    text-align: left;
    font-weight: 500;
    white-space: pre;
    padding: 0.2rem 0;
  }
  td input {
    width: 5.5rem;
    text-align: right;
    padding: 0.35rem 0.5rem;
  }
  td.muted {
    padding-left: 0.4rem;
    width: 2.5rem;
  }
  .nota {
    margin: 0.6rem 0 0;
    font-size: 0.82rem;
  }
  .avviso {
    margin: 0.6rem 0 0;
    padding: 0.4rem 0.6rem;
    border-radius: 8px;
    background: color-mix(in srgb, var(--giallo) 25%, transparent);
    font-size: 0.9rem;
  }
  .muted {
    color: var(--muted);
  }
  a {
    color: var(--accent);
  }
</style>
