<script lang="ts">
  import CondividiPdf from './CondividiPdf.svelte';
  import { addDays, localDayKey, relativeDayLabel, shortItalianDate } from '../lib/date';
  import { acquaDelGiorno } from '../lib/db/acqua';
  import { db, type Impostazioni, type Voce } from '../lib/db/db';
  import { vociDelGiorno } from '../lib/db/diario';
  import { NUTRIENTI_HOME, arrotonda, calcolaTotali, infoNutriente, type ChiaveHome } from '../lib/nutrients';
  import { tuttiAlimenti } from '../lib/foods/catalogo.svelte';
  import { DEL_NUTRIENTE, esitoObiettivo, nomeEPeso, riepilogoPasti, valoreVoce } from '../lib/resoconto';
  import { esitoConStime } from '../lib/stime';

  let { impostazioni }: { impostazioni: Impostazioni } = $props();

  const oggi = localDayKey();
  let giorno = $state(oggi);
  let voci = $state<Voce[]>([]);
  let acquaMl = $state(0);
  let errore = $state('');
  /** il nutriente mostrato al posto delle kcal in "Cosa hai mangiato"; null = kcal */
  let scelto = $state<ChiaveHome | null>(null);

  $effect(() => {
    const g = giorno;
    Promise.all([vociDelGiorno(db, g), acquaDelGiorno(db, g)])
      .then(([v, a]) => {
        if (g !== giorno) return;
        voci = v;
        acquaMl = a.reduce((s, b) => s + b.ml, 0);
        errore = '';
      })
      .catch((e) => (errore = `Giorno non letto: ${e instanceof Error ? e.message : String(e)}`));
  });

  const passato = $derived(giorno !== oggi);
  const totali = $derived(calcolaTotali(voci));
  const conObiettivo = $derived(
    NUTRIENTI_HOME.map((n) => ({ n, esito: esitoConStime(voci, totali[n.key].valore, n.key, impostazioni.obiettivi[n.key], n.unita, passato) })).filter(
      (x) => x.esito !== null,
    ),
  );
  const senzaObiettivo = $derived(NUTRIENTI_HOME.filter((n) => !conObiettivo.some((x) => x.n.key === n.key)));
  const acquaEsito = $derived(
    esitoObiettivo(acquaMl, { tipo: 'min', valore: impostazioni.acqua.obiettivoMl }, 'ml', passato),
  );

  const colonna = $derived(scelto ?? 'kcal');
  const infoColonna = $derived(infoNutriente(colonna));
  const pasti = $derived(riepilogoPasti(voci, colonna));
  const fonti = $derived([...new Set(voci.map((v) => v.fonte))]);

  const litri = (ml: number) => (ml / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 });
  /** nome corto, peso (colonna accanto al valore) e nota sotto il nome, senza "crudo" ambiguo (vedi nomeEPeso) */
  function partiVoce(v: Voce): { nome: string; peso: string; nota: string } {
    if (v.stima) {
      const u = infoColonna.unita;
      return {
        nome: v.nome,
        peso: `${v.stima.pezzi[0]}–${v.stima.pezzi[1]} pz`,
        nota: `stima: ${arrotonda(v.stima.min[colonna])}–${arrotonda(v.stima.max[colonna])} ${u}`,
      };
    }
    const alimenti = tuttiAlimenti();
    const { nome, primaDellaCottura } = nomeEPeso(v.nome, alimenti.find((a) => a.id === v.alimentoId), alimenti);
    return {
      nome: nome.split(' (')[0]!,
      peso: v.ml != null ? `${arrotonda(v.ml)} ml` : `${arrotonda(v.grammi)} g`,
      nota: v.ml == null && primaDellaCottura ? 'peso prima della cottura' : '',
    };
  }
  const valore = (x: number | null) => (x === null ? '—' : `${arrotonda(x)} ${infoColonna.unita}`);
  const titoloGiorno = $derived(
    ['Oggi', 'Ieri'].includes(relativeDayLabel(giorno)) ? relativeDayLabel(giorno) : shortItalianDate(giorno),
  );

  function scegli(k: ChiaveHome) {
    scelto = scelto === k ? null : k;
  }
</script>

<div class="testa">
  <div>
    <h1>Resoconto del giorno</h1>
    <p class="data">{titoloGiorno}{titoloGiorno !== shortItalianDate(giorno) ? ` · ${shortItalianDate(giorno)}` : ''}</p>
  </div>
  <span class="frecce">
    <button type="button" aria-label="Giorno prima" onclick={() => (giorno = addDays(giorno, -1))}>‹</button>
    <button type="button" aria-label="Giorno dopo" disabled={giorno >= oggi} onclick={() => (giorno = addDays(giorno, 1))}>›</button>
  </span>
</div>

{#if errore}<p class="errore">{errore}</p>{/if}

{#if voci.length === 0 && acquaMl === 0}
  <p class="vuoto-giorno">Niente segnato {passato ? 'in questo giorno' : 'oggi, per ora'}.</p>
{:else}
  <section class="scheda">
    <h2>Cosa hai mangiato</h2>
    <div class="scelte">
      {#each NUTRIENTI_HOME.filter((n) => n.key !== 'kcal') as n (n.key)}
        <button type="button" aria-pressed={scelto === n.key} style:background={scelto === n.key ? n.colore : undefined}
          onclick={() => scegli(n.key)}>{n.label}</button>
      {/each}
    </div>
    <p class="spiega">Tocca un nutriente per vederlo al posto delle kcal. Tocca di nuovo per tornare alle kcal.</p>
    <div class="riga intestazione">
      <span>Alimento</span>
      <span>Peso</span>
      <span style:color={scelto ? infoColonna.colore : undefined}>{infoColonna.label}</span>
    </div>

    {#each pasti as p (p.pasto)}
      <div class="pasto">
        <div class="riga pasto-testa">
          <span>{p.label}</span>
          {#if p.voci.length}
            <span></span>
            <span style:color={scelto ? infoColonna.colore : undefined}>{p.parziale ? 'almeno ' : ''}{valore(p.totale)}</span>
          {/if}
        </div>
        {#if p.voci.length}
          <ul>
            {#each p.voci as v (v.id)}
              {@const t = partiVoce(v)}
              <li class="riga">
                <span>{t.nome}{#if t.nota}<small class="nota">{t.nota}</small>{/if}</span>
                <span class="peso">{t.peso}</span>
                <span class="col" style:color={scelto ? infoColonna.colore : undefined}>{v.stima ? '~' : ''}{valore(valoreVoce(v, colonna))}</span>
              </li>
            {/each}
          </ul>
          <div class="riga-quota">
            <div class="quota" aria-hidden="true"><div style:width="{p.quota}%"></div></div>
            <small>{p.quota}% {DEL_NUTRIENTE[colonna]} del giorno</small>
          </div>
        {:else}
          <p class="vuoto">Niente segnato</p>
        {/if}
      </div>
    {/each}
  </section>

  <section class="scheda">
    <h2>Obiettivi</h2>
    {#each conObiettivo as { n, esito } (n.key)}
      {@const ob = impostazioni.obiettivi[n.key]}
      {@const classe = esito!.incerto ? 'forse' : esito!.ok ? 'ok' : 'no'}
      <div class="esito">
        <span class="nome"><span class={classe}>{esito!.incerto ? '~' : esito!.ok ? '✓' : '✗'}</span> {n.label}</span>
        <span class="num">{esito!.incerto ? '~' : ''}{arrotonda(totali[n.key].valore)} / {arrotonda(ob.valore ?? 0)} {n.unita}</span>
        <small>
          {ob.tipo === 'min' ? 'Almeno' : 'Al massimo'} {arrotonda(ob.valore ?? 0)} {n.unita} ·
          <span class={classe}>{esito!.testo}</span>
          {#if totali[n.key].parziale}· manca il dato per qualche alimento{/if}
        </small>
      </div>
    {/each}
    {#if impostazioni.acqua.inHome && acquaEsito}
      <div class="esito">
        <span class="nome"><span class={acquaEsito.ok ? 'ok' : 'no'}>{acquaEsito.ok ? '✓' : '✗'}</span> Acqua</span>
        <span class="num">{litri(acquaMl)} / {litri(impostazioni.acqua.obiettivoMl)} L</span>
        <small>Almeno {litri(impostazioni.acqua.obiettivoMl)} litri · <span class={acquaEsito.ok ? 'ok' : 'no'}>{acquaEsito.testo}</span></small>
      </div>
    {/if}
    {#if senzaObiettivo.length}
      <p class="piccolo">
        Senza obiettivo: {senzaObiettivo.map((n) => `${n.label} ${arrotonda(totali[n.key].valore)} ${n.unita}`).join(' · ')}
      </p>
    {/if}
  </section>

  <CondividiPdf giorni={[{ giorno, voci, acquaMl }]} {impostazioni} />

  {#if fonti.length}
    <p class="piccolo">Valori dall'archivio dell'app: {fonti.join(' · ')}.</p>
  {/if}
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
  .vuoto-giorno {
    margin: 2rem 0;
    text-align: center;
    color: var(--muted);
  }
  .errore {
    color: var(--rosso);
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
  .esito {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.1rem 0.5rem;
    padding: 0.55rem 0;
    border-bottom: 1px solid var(--border);
  }
  .esito .nome {
    font-weight: 600;
  }
  .esito .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .esito small {
    grid-column: 1 / -1;
    color: var(--muted);
  }
  .ok {
    color: #1f9e74;
  }
  .no {
    color: #d4547f;
  }
  .forse {
    color: #e8892b;
  }
  .piccolo {
    margin: 0.6rem 0 0;
    font-size: 0.75rem;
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
  /* tre colonne: alimento | peso | valore, così i grammi stanno in colonna vicino alle kcal */
  .riga {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 4.2rem 5.8rem;
    gap: 0.5rem;
    align-items: baseline;
    font-variant-numeric: tabular-nums;
  }
  .riga > :not(:first-child) {
    text-align: right;
    white-space: nowrap;
  }
  .intestazione {
    padding: 0.3rem 0;
    font-size: 0.72rem;
    color: var(--muted);
    border-bottom: 1px solid var(--border);
  }
  .pasto {
    padding: 0.7rem 0;
    border-bottom: 1px solid var(--border);
  }
  .pasto:last-child {
    border-bottom: none;
  }
  .pasto-testa {
    font-weight: 600;
  }
  ul {
    list-style: none;
    margin: 0.3rem 0 0;
    padding: 0;
  }
  li {
    padding: 0.15rem 0;
    font-size: 0.9rem;
  }
  li .col {
    color: var(--muted);
    font-weight: 600;
  }
  .peso {
    color: var(--muted);
  }
  .nota {
    display: block;
    font-size: 0.75rem;
    color: var(--muted);
  }
  .vuoto {
    margin: 0.3rem 0 0;
    font-size: 0.9rem;
    color: var(--muted);
  }
  .riga-quota {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-top: 0.45rem;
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
    font-size: 0.8rem;
    color: var(--muted);
    white-space: nowrap;
  }
</style>
