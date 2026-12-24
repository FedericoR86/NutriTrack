<script lang="ts">
  import { inVista } from '../lib/inVista';
  import CondividiPdf from './CondividiPdf.svelte';
  import SegnoEsito from './SegnoEsito.svelte';
  import { addDays, giornoEData, giorniDellaSettimana, intervalloSettimana, localDayKey } from '../lib/date';
  import { acquaDelGiorno } from '../lib/db/acqua';
  import { db, type Impostazioni, type Voce } from '../lib/db/db';
  import { vociDelGiorno } from '../lib/db/diario';
  import { tuttiAlimenti } from '../lib/foods/catalogo.svelte';
  import { NUTRIENTI_HOME, arrotonda, calcolaTotali, infoNutriente, type ChiaveHome } from '../lib/nutrients';
  import { DEL_NUTRIENTE, esitoObiettivo, nomeCorto, nomeEPeso, riepilogoPasti, segnoEsito, valoreVoce } from '../lib/resoconto';
  import { esitoConStime } from '../lib/stime';

  let { impostazioni }: { impostazioni: Impostazioni } = $props();

  const oggi = localDayKey();
  const SIGLE = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

  let riferimento = $state(oggi);
  const giorni = $derived(giorniDellaSettimana(riferimento));
  let dati = $state<{ giorno: string; voci: Voce[]; acquaMl: number }[]>([]);
  let errore = $state('');
  let scelto = $state<ChiaveHome | null>(null);
  let aperti = $state<string[]>([]);

  $effect(() => {
    const lista = giorni;
    Promise.all(
      lista.map(async (g) => ({
        giorno: g,
        voci: await vociDelGiorno(db, g),
        acquaMl: (await acquaDelGiorno(db, g)).reduce((s, b) => s + b.ml, 0),
      })),
    )
      .then((d) => {
        if (lista !== giorni) return;
        dati = d;
        errore = '';
      })
      .catch((e) => (errore = `Settimana non letta: ${e instanceof Error ? e.message : String(e)}`));
  });

  function spostaSettimana(n: number) {
    riferimento = addDays(riferimento, 7 * n);
    aperti = [];
  }

  const colonna = $derived(scelto ?? 'kcal');
  const infoColonna = $derived(infoNutriente(colonna));
  const colore = $derived(scelto ? infoColonna.colore : undefined);

  const righe = $derived(
    dati.map((d) => ({
      ...d,
      totali: calcolaTotali(d.voci),
      futuro: d.giorno > oggi,
      vuoto: d.voci.length === 0 && d.acquaMl === 0,
    })),
  );
  const totaleSettimana = $derived(righe.reduce((s, r) => s + r.totali[colonna].valore, 0));
  const conObiettivo = $derived(
    NUTRIENTI_HOME.filter((n) => esitoObiettivo(0, impostazioni.obiettivi[n.key], n.unita, true) !== null),
  );
  const settimanaVuota = $derived(righe.length > 0 && righe.every((r) => r.vuoto));

  /** ✓ / ↓ / ↑ / – per un nutriente (o l'acqua) in un giorno */
  function segno(r: (typeof righe)[number], k: ChiaveHome | 'acqua') {
    if (r.vuoto || r.futuro) return null;
    if (k === 'acqua') return esitoObiettivo(r.acquaMl, { tipo: 'min', valore: impostazioni.acqua.obiettivoMl }, 'ml', true);
    // giorno con solo acqua: il cibo non è segnato (non vuol dire "zero"), quindi "–" e non conta
    if (r.voci.length === 0) return null;
    const n = infoNutriente(k);
    return esitoConStime(r.voci, r.totali[k].valore, k, impostazioni.obiettivi[k], n.unita, true);
  }
  /** "~" quando l'esito dipende dalla stima del sushi */
  const incerto = (e: ReturnType<typeof segno>) => !!e && 'incerto' in e && e.incerto;
  const classeSegno = (e: ReturnType<typeof segno>) => (e ? (incerto(e) ? 'forse' : segnoEsito(e).classe) : 'neutro');
  const simbolo = (e: ReturnType<typeof segno>, futuro: boolean) =>
    e ? (incerto(e) ? '~' : segnoEsito(e).simbolo) : futuro ? '' : '–';
  function conto(k: ChiaveHome | 'acqua') {
    const esiti = righe.map((r) => segno(r, k)).filter((e) => e !== null);
    return `${esiti.filter((e) => e!.ok && !incerto(e)).length}/${esiti.length}`;
  }
  const conStime = $derived(righe.some((r) => r.voci.some((v) => v.stima)));

  const litri = (ml: number) => (ml / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 });
  const valore = (x: number | null) => (x === null ? '—' : `${arrotonda(x)} ${infoColonna.unita}`);
  /** nome corto, peso (colonna accanto al valore) e nota sotto il nome, come nella vista Giorno */
  function partiVoce(v: Voce): { nome: string; peso: string; nota: string } {
    if (v.stima) {
      return {
        nome: v.nome,
        peso: `${v.stima.pezzi[0]}–${v.stima.pezzi[1]} pz`,
        nota: `stima: ${arrotonda(v.stima.min[colonna])}–${arrotonda(v.stima.max[colonna])} ${infoColonna.unita}`,
      };
    }
    const alimenti = tuttiAlimenti();
    const { nome, primaDellaCottura } = nomeEPeso(v.nome, alimenti.find((a) => a.id === v.alimentoId), alimenti);
    return {
      nome: nomeCorto(nome),
      peso: v.ml != null ? `${arrotonda(v.ml)} ml` : `${arrotonda(v.grammi)} g`,
      nota: v.ml == null && primaDellaCottura ? 'peso prima della cottura' : '',
    };
  }
  function apri(g: string) {
    aperti = aperti.includes(g) ? aperti.filter((x) => x !== g) : [...aperti, g];
  }
</script>

<div class="testa">
  <div>
    <h1>Resoconto della settimana</h1>
    <p class="data">{intervalloSettimana(giorni)}{giorni.includes(oggi) ? ' · questa settimana' : ''}</p>
  </div>
  <span class="frecce">
    <button type="button" aria-label="Settimana prima" onclick={() => spostaSettimana(-1)}>‹</button>
    <button type="button" aria-label="Settimana dopo" disabled={giorni.includes(oggi)} onclick={() => spostaSettimana(1)}>›</button>
  </span>
</div>

{#if errore}<p class="errore">{errore}</p>{/if}

{#if settimanaVuota}
  <p class="vuoto-settimana">Niente segnato in questa settimana.</p>
{:else if righe.length}
  <section class="scheda">
    <h2>Cosa hai mangiato</h2>
    <div class="scelte">
      {#each NUTRIENTI_HOME.filter((n) => n.key !== 'kcal') as n (n.key)}
        <button type="button" aria-pressed={scelto === n.key} style:background={scelto === n.key ? n.colore : undefined}
          onclick={() => (scelto = scelto === n.key ? null : n.key)}>{n.label}</button>
      {/each}
    </div>
    <p class="spiega">Tocca un giorno per aprirlo. Tocca un nutriente per vederlo al posto delle kcal.</p>

    {#each righe as r (r.giorno)}
      {@const aperto = aperti.includes(r.giorno)}
      {@const quota = totaleSettimana > 0 ? Math.round((r.totali[colonna].valore / totaleSettimana) * 100) : 0}
      <div class="giorno" class:aperto>
        {#if r.vuoto}
          <div class="intestazione-giorno">
            <span></span><span class="nome-giorno">{giornoEData(r.giorno)}</span>
            <span class="niente">{r.futuro ? '' : 'niente segnato'}</span>
          </div>
        {:else}
          <button type="button" class="intestazione-giorno" aria-expanded={aperto} onclick={() => apri(r.giorno)}>
            <span class="freccia" aria-hidden="true">▸</span>
            <span class="nome-giorno">{giornoEData(r.giorno)}{r.giorno === oggi ? ' · oggi' : ''}</span>
            {#if r.voci.length}
              <span class="tot-giorno" style:color={colore}>{r.totali[colonna].parziale ? 'almeno ' : ''}{valore(r.totali[colonna].valore)}</span>
            {:else}
              <!-- giorno con solo acqua: si apre lo stesso per vederla -->
              <span class="niente">solo acqua</span>
            {/if}
          </button>
          {#if r.voci.length}
            <div class="riga-quota">
              <div class="quota" aria-hidden="true"><div style:width="{quota}%"></div></div>
              <small>{quota}% {DEL_NUTRIENTE[colonna]} della settimana</small>
            </div>
          {/if}
          {#if aperto}
            <div class="dentro" use:inVista={'.giorno'}>
              {#if r.voci.length === 0}<p class="vuoto">Nessun alimento segnato</p>{/if}
              {#each r.voci.length ? riepilogoPasti(r.voci, colonna) : [] as p (p.pasto)}
                <div class="pasto">
                  <div class="riga pasto-testa">
                    <span>{p.label}</span>
                    {#if p.voci.length}<span></span><span style:color={colore}>{p.parziale ? 'almeno ' : ''}{valore(p.totale)}</span>{/if}
                  </div>
                  {#if p.voci.length}
                    <ul>
                      {#each p.voci as v (v.id)}
                        {@const t = partiVoce(v)}
                        <li class="riga">
                          <span>{t.nome}{#if t.nota}<small class="nota">{t.nota}</small>{/if}</span>
                          <span class="peso">{t.peso}</span><span class="col" style:color={colore}>{v.stima ? '~' : ''}{valore(valoreVoce(v, colonna))}</span></li>
                      {/each}
                    </ul>
                  {:else}
                    <p class="vuoto">Niente segnato</p>
                  {/if}
                </div>
              {/each}
              <!-- l'acqua del giorno, sotto i pasti: nella tabella Obiettivi c'è solo il simbolo -->
              <div class="pasto">
                <div class="riga pasto-testa">
                  <span>Acqua</span><span></span><span>{litri(r.acquaMl)} L</span>
                </div>
                <p class="vuoto">Obiettivo: almeno {litri(impostazioni.acqua.obiettivoMl)} L</p>
              </div>
            </div>
          {/if}
        {/if}
      </div>
    {/each}
  </section>

  <section class="scheda">
    <h2>Obiettivi</h2>
    <table>
      <thead>
        <tr>
          <th></th>
          {#each righe as r, i (r.giorno)}
            <th class:oggi={r.giorno === oggi}>{SIGLE[i]}<br />{Number(r.giorno.slice(8))}</th>
          {/each}
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each conObiettivo as n (n.key)}
          {@const ob = impostazioni.obiettivi[n.key]}
          <tr>
            <td>{n.label}<small>{ob.tipo === 'min' ? 'almeno' : 'max'} {arrotonda(ob.valore ?? 0)} {n.unita}</small></td>
            {#each righe as r (r.giorno)}
              {@const e = segno(r, n.key)}
              <td class="segno {classeSegno(e)}"><SegnoEsito simbolo={simbolo(e, r.futuro)} /></td>
            {/each}
            <td class="conto">{conto(n.key)}</td>
          </tr>
        {/each}
        {#if impostazioni.acqua.inHome}
          <tr>
            <td>Acqua<small>almeno {litri(impostazioni.acqua.obiettivoMl)} L</small></td>
            {#each righe as r (r.giorno)}
              {@const e = segno(r, 'acqua')}
              <td class="segno {classeSegno(e)}"><SegnoEsito simbolo={simbolo(e, r.futuro)} /></td>
            {/each}
            <td class="conto">{conto('acqua')}</td>
          </tr>
        {/if}
      </tbody>
    </table>
    <p class="piccolo">
      <span class="ok"><SegnoEsito simbolo="✓" /></span> obiettivo raggiunto · <span class="sotto"><SegnoEsito simbolo="↓" /></span> minimo mancato ·
      <span class="sopra"><SegnoEsito simbolo="↑" /></span> limite superato · – niente segnato{#if conStime}{' '}· ~ dipende dalla stima del sushi{/if}
    </p>
  </section>

  <!-- l'elenco delle fonti per alimento è nel PDF; la citazione generale in Altro → Fonti dei dati -->
  <CondividiPdf giorni={dati} {impostazioni} />
{/if}

<style>
  .testa {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h1 {
    margin: 0;
    font-size: 1.25rem;
  }
  .data {
    margin: 0.2rem 0 1rem;
    color: var(--muted);
  }
  .frecce {
    display: flex;
    gap: 0.4rem;
  }
  .frecce button {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: none;
    color: var(--text);
    font-size: 1.1rem;
    cursor: pointer;
  }
  .frecce button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .errore {
    color: var(--rosso);
  }
  .vuoto-settimana {
    margin: 2rem 0;
    text-align: center;
    color: var(--muted);
  }
  .scheda {
    margin: 0 0 1rem;
    padding: 1rem;
    border-radius: 16px;
    background: var(--surface);
  }
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1rem;
  }
  .ok {
    color: #1f9e74;
  }
  /* ↓ minimo mancato: giallo · ↑ limite superato: rosso */
  .sotto {
    color: var(--giallo);
  }
  .sopra {
    color: var(--rosso);
  }
  .forse {
    color: #e8892b;
  }
  .neutro {
    color: var(--muted);
  }
  .piccolo {
    margin: 0.6rem 0 0;
    font-size: 0.75rem;
    color: var(--muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 0.45rem 0;
    text-align: center;
    border-bottom: 1px solid var(--border);
  }
  tbody tr:last-child td {
    border-bottom: none;
  }
  th {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--muted);
  }
  th.oggi {
    color: var(--accent);
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
  td:first-child {
    font-weight: 600;
    font-size: 0.9rem;
  }
  td:first-child small {
    display: block;
    font-weight: 400;
    font-size: 0.7rem;
    color: var(--muted);
  }
  td.segno {
    width: 2.1rem;
    font-size: 1.05rem;
    font-weight: 700;
  }
  td.conto {
    width: 2.4rem;
    text-align: right;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .scelte {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0 0 0.4rem;
  }
  .scelte button {
    padding: 0.35rem 0.7rem;
    border-radius: 99px;
    border: 1px solid var(--border);
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 0.82rem;
    cursor: pointer;
  }
  .scelte button[aria-pressed='true'] {
    color: #fff;
    border-color: transparent;
    font-weight: 600;
  }
  .spiega {
    margin: 0 0 0.4rem;
    font-size: 0.75rem;
    color: var(--muted);
  }
  .giorno {
    border-bottom: 1px solid var(--border);
  }
  .giorno:last-child {
    border-bottom: none;
  }
  .intestazione-giorno {
    width: 100%;
    display: grid;
    grid-template-columns: 1.2rem minmax(0, 1fr) auto;
    gap: 0.4rem;
    align-items: baseline;
    padding: 0.7rem 0 0.2rem;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  div.intestazione-giorno {
    padding-bottom: 0.7rem;
  }
  button.intestazione-giorno {
    cursor: pointer;
  }
  .freccia {
    display: inline-block;
    color: var(--muted);
    transition: transform 0.2s;
  }
  .aperto .freccia {
    transform: rotate(90deg);
  }
  .nome-giorno,
  .tot-giorno {
    font-weight: 600;
  }
  .tot-giorno {
    font-variant-numeric: tabular-nums;
  }
  .niente {
    color: var(--muted);
  }
  .riga-quota {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin: 0.25rem 0 0.6rem 1.6rem;
  }
  .quota {
    flex: 1;
    height: 5px;
    border-radius: 99px;
    background: var(--track);
    overflow: hidden;
  }
  .quota div {
    height: 100%;
    background: #e8892b;
    transition: width 0.3s;
  }
  .riga-quota small {
    font-size: 0.78rem;
    color: var(--muted);
    white-space: nowrap;
  }
  .dentro {
    margin: 0 0 0.8rem 1.6rem;
    padding: 0.2rem 0 0.2rem 0.8rem;
    border-left: 2px solid var(--border);
  }
  /* tre colonne: alimento | peso | valore, come nella vista Giorno */
  .riga {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 4rem 5.6rem;
    gap: 0.5rem;
    align-items: baseline;
    font-variant-numeric: tabular-nums;
  }
  .peso {
    color: var(--muted);
  }
  .nota {
    display: block;
    font-size: 0.72rem;
    color: var(--muted);
  }
  .riga > :not(:first-child) {
    text-align: right;
    white-space: nowrap;
  }
  .pasto {
    padding: 0.4rem 0;
  }
  .pasto-testa {
    font-weight: 600;
    font-size: 0.9rem;
  }
  ul {
    list-style: none;
    margin: 0.15rem 0 0;
    padding: 0;
  }
  li {
    padding: 0.1rem 0;
    font-size: 0.85rem;
  }
  li .col {
    color: var(--muted);
    font-weight: 600;
  }
  .vuoto {
    margin: 0.1rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
</style>
