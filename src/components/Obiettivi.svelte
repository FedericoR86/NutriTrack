<script lang="ts">
  import { inVista } from '../lib/inVista';
  import { db, type Impostazioni, type TipoObiettivo } from '../lib/db/db';
  import { ALIMENTI, CITAZIONE_CREA, CITAZIONE_USDA, URL_CREA, URL_USDA } from '../lib/foods';
  import { eliminaProdotto, mieiProdotti } from '../lib/foods/catalogo.svelte';
  import { CITAZIONE_OFF, URL_OFF } from '../lib/foods/fonti';
  import { NUTRIENTI_HOME, descriviObiettivo, type ChiaveHome } from '../lib/nutrients';
  import { consiglioOms, haConsiglioOms, kcalObiettivo } from '../lib/oms';

  const quanti = (nome: string) => ALIMENTI.filter((a) => a.fonte.nome === nome).length;

  async function togli(id: string, nome: string) {
    if (!confirm(`Eliminare “${nome}” da I miei prodotti?`)) return;
    try {
      await eliminaProdotto(db, id);
    } catch (e) {
      alert(`Prodotto non eliminato: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  let {
    impostazioni,
    persistente,
    onCambia,
    onTuttiNutrienti,
    onEsporta,
    onImporta,
    messaggioDati,
  }: {
    impostazioni: Impostazioni;
    persistente: boolean | null;
    onCambia: (imp: Impostazioni) => void;
    onTuttiNutrienti: () => void;
    onEsporta: () => void;
    onImporta: (file: File) => void;
    messaggioDati: string;
  } = $props();

  let aperto = $state<ChiaveHome | null>(null);

  function aggiorna(fn: (imp: Impostazioni) => void) {
    const copia = $state.snapshot(impostazioni) as Impostazioni;
    fn(copia);
    onCambia(copia);
  }

  function cambiaTipo(k: ChiaveHome, tipo: TipoObiettivo) {
    aggiorna((imp) => {
      imp.obiettivi[k].tipo = tipo;
      if (tipo === 'nessuno') imp.obiettivi[k].valore = null;
      // max su sale, zuccheri, grassi e min su fibre: si parte dal valore consigliato dall'OMS
      const oms = consiglioOms(k, tipo, kcalObiettivo(imp));
      if (oms) imp.obiettivi[k].valore = oms.valore;
    });
  }

  function usaOms(k: ChiaveHome, valore: number) {
    aggiorna((imp) => (imp.obiettivi[k].valore = valore));
  }

  function cambiaValore(k: ChiaveHome, e: Event) {
    const n = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
    aggiorna((imp) => {
      imp.obiettivi[k].valore = n > 0 ? n : null;
    });
  }

  function cambiaObiettivoAcqua(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const litri = Number(input.value.replace(',', '.'));
    if (!(litri >= 0.1 && litri <= 6)) {
      input.value = String(impostazioni.acqua.obiettivoMl / 1000);
      return;
    }
    aggiorna((imp) => (imp.acqua.obiettivoMl = Math.round(litri * 1000)));
  }

  /** Invio sulla tastiera del telefono: salva e chiude la tastiera, senza saltare al campo dell'acqua. */
  function invioChiude(e: KeyboardEvent) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    (e.currentTarget as HTMLInputElement).blur();
  }

  function scegliFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) onImporta(file);
    input.value = '';
  }
</script>

<h1>Obiettivi</h1>

<label class="principale">
  <span>Nutriente in evidenza</span>
  <small>Il numero grande in cima alla home.</small>
  <select value={impostazioni.principale} onchange={(e) => aggiorna((imp) => (imp.principale = (e.currentTarget as HTMLSelectElement).value as ChiaveHome))}>
    {#each NUTRIENTI_HOME as n (n.key)}
      <option value={n.key}>{n.label}</option>
    {/each}
  </select>
</label>

<h2>Cosa vuoi vedere nella home</h2>
<p class="muted">Gli altri nutrienti restano disponibili nella pagina di dettaglio. Tocca un nutriente per cambiare l'obiettivo.</p>
<p class="muted nota">I valori iniziali sono solo esempi per la prova, non consigli: mettili tu.</p>

<ul class="lista">
  {#each NUTRIENTI_HOME as n (n.key)}
    {@const ob = impostazioni.obiettivi[n.key]}
    <li>
      <div class="riga">
        <button type="button" class="nome" aria-expanded={aperto === n.key} onclick={() => (aperto = aperto === n.key ? null : n.key)}>
          <strong>{n.label}</strong>
          <small>{descriviObiettivo(ob, n.unita)}</small>
        </button>
        {#if n.key === impostazioni.principale}
          <span class="sempre">in evidenza</span>
        {:else}
          <label class="interruttore">
            <input type="checkbox" role="switch" checked={ob.inHome} aria-label="Mostra {n.label} in home"
              onchange={(e) => aggiorna((imp) => (imp.obiettivi[n.key].inHome = (e.currentTarget as HTMLInputElement).checked))} />
            <span></span>
          </label>
        {/if}
      </div>

      {#if aperto === n.key}
        <div class="modifica" use:inVista={'li'}>
          <select aria-label="Tipo di obiettivo per {n.label}" value={ob.tipo} onchange={(e) => cambiaTipo(n.key, (e.currentTarget as HTMLSelectElement).value as TipoObiettivo)}>
            <option value="min">Almeno (minimo)</option>
            <option value="max">Al massimo (limite)</option>
            <option value="nessuno">Nessun obiettivo</option>
          </select>
          {#if ob.tipo !== 'nessuno'}
            <label class="valore">
              <input type="number" inputmode="decimal" min="1" value={ob.valore ?? ''} aria-label="Valore obiettivo {n.label}" enterkeyhint="done" onkeydown={invioChiude} onchange={(e) => cambiaValore(n.key, e)} />
              {n.unita}
            </label>
          {/if}
        </div>
        {#if haConsiglioOms(n.key, ob.tipo)}
          {@const oms = consiglioOms(n.key, ob.tipo, kcalObiettivo(impostazioni))}
          <div class="oms">
            {#if oms}
              <p>
                Valore consigliato dall'OMS per un adulto sano: <strong>{oms.valore} {n.unita}</strong>
                <small>({oms.spiegazione})</small>
              </p>
              {#if ob.valore !== oms.valore}
                <button type="button" onclick={() => usaOms(n.key, oms.valore)}>Usa {oms.valore} {n.unita}</button>
              {/if}
            {:else}
              <p>Il valore OMS dipende dalle calorie: metti prima un obiettivo per le Calorie.</p>
            {/if}
            {#if n.key === 'zuccheri'}
              <p><small>
                L'OMS parla di zuccheri "liberi" (aggiunti, miele, succhi). L'app conta tutti gli zuccheri, anche quelli
                di frutta e latte: con questo numero il limite è più severo di quello OMS.
              </small></p>
            {/if}
          </div>
        {/if}
      {/if}
    </li>
  {/each}
</ul>

<button type="button" class="riquadro" onclick={onTuttiNutrienti}>Vedi tutti i nutrienti <span>›</span></button>

<h2>Acqua</h2>
<ul class="lista">
  <li>
    <div class="riga">
      <span class="nome-fisso"><strong>💧 Acqua in home</strong><small>Un tocco su “Bevuto” ogni volta che bevi</small></span>
      <label class="interruttore">
        <input type="checkbox" role="switch" checked={impostazioni.acqua.inHome} aria-label="Mostra l'acqua in home"
          onchange={(e) => aggiorna((imp) => (imp.acqua.inHome = (e.currentTarget as HTMLInputElement).checked))} />
        <span></span>
      </label>
    </div>
    <div class="modifica acqua-campi">
      <label class="valore">
        Obiettivo
        <input type="number" inputmode="decimal" min="0.1" max="6" step="0.1" value={impostazioni.acqua.obiettivoMl / 1000}
          aria-label="Obiettivo acqua in litri" enterkeyhint="done" onkeydown={invioChiude} onchange={cambiaObiettivoAcqua} />
        litri al giorno
      </label>
      <label class="valore">
        Bicchiere
        <select aria-label="Misura del bicchiere" value={impostazioni.acqua.bicchiereMl}
          onchange={(e) => aggiorna((imp) => (imp.acqua.bicchiereMl = Number((e.currentTarget as HTMLSelectElement).value)))}>
          {#each [150, 200, 250, 300] as ml (ml)}<option value={ml}>{ml} ml</option>{/each}
        </select>
      </label>
    </div>
  </li>
</ul>
<p class="muted piccolo">
  2 litri è solo un valore di partenza. Come riferimento, l'EFSA (Autorità europea per la sicurezza alimentare, parere del
  2010) indica circa 2 litri al giorno di acqua totale per le donne e 2,5 per gli uomini adulti, contando anche l'acqua
  contenuta nel cibo: da bere ne servono circa 1,6 e 2 litri. Con caldo o sport ne serve di più.
</p>

<h2>I tuoi dati</h2>
<p class="muted">
  Il diario resta solo su questo telefono. Esporta un file per non perderlo o per mandarlo a chi ti aiuta a provare l'app.
  Importare un file <strong>sostituisce</strong> tutto il diario attuale.
</p>
<div class="dati">
  <button type="button" class="azione" onclick={onEsporta}>Esporta diario (.json)</button>
  <label class="azione">
    Importa da file
    <input type="file" accept="application/json,.json" onchange={scegliFile} />
  </label>
</div>
{#if messaggioDati}<p class="messaggio" role="status">{messaggioDati}</p>{/if}
{#if persistente !== null}
  <p class="muted piccolo">
    {persistente
      ? 'Archiviazione protetta: il browser non cancellerà il diario da solo.'
      : 'Il browser potrebbe cancellare i dati se lo spazio scarseggia: esporta ogni tanto.'}
  </p>
{/if}

<h2>I miei prodotti</h2>
{#if mieiProdotti().length === 0}
  <p class="muted">Nessun prodotto salvato. Aggiungili da un pasto con il pulsante del codice a barre.</p>
{:else}
  <ul class="prodotti">
    {#each mieiProdotti() as p (p.id)}
      <li>
        <span>{p.nome}<br /><small class="muted">cod. {p.fonte.codice}{p.fonte.modificato ? ' · valori corretti da te' : ''}</small></span>
        <button type="button" onclick={() => togli(p.id, p.nome)}>Elimina</button>
      </li>
    {/each}
  </ul>
  <p class="muted piccolo">Eliminare un prodotto non cambia le voci già salvate nel diario.</p>
{/if}

<h2>Fonti dei dati</h2>
<p class="muted">
  Ogni alimento indica da dove vengono i suoi valori. In ordine di precedenza:
</p>
<ol class="fonti">
  <li>
    <strong>CREA</strong> ({quanti('CREA')} alimenti). Fonte: {CITAZIONE_CREA}
    <a href={URL_CREA} target="_blank" rel="noopener">{URL_CREA}</a>.
    <small>Dati riutilizzabili citando la fonte (licenza CC-BY 3.0, note legali CREA).</small>
  </li>
  <li>
    <strong>USDA FoodData Central</strong> ({quanti('USDA FoodData Central')} alimenti non presenti nel CREA, più i pesi
    a pezzo e i grammi per millilitro). Fonte: {CITAZIONE_USDA}
    <a href={URL_USDA} target="_blank" rel="noopener">{URL_USDA}</a>.
  </li>
  <li>
    <strong>Open Food Facts</strong> ({mieiProdotti().length} prodotti salvati da te con il codice a barre): valori
    dell'etichetta inseriti dagli utenti di Open Food Facts e controllati da te prima del salvataggio. Fonte: {CITAZIONE_OFF}
    <a href={URL_OFF} target="_blank" rel="noopener">{URL_OFF}</a>.
  </li>
  <li>
    <strong>Stime da ricetta</strong> ({quanti('Stima da ricetta')} pizze): somma degli ingredienti con i valori qui
    sopra. Ricette dal disciplinare Pizza Napoletana STG (Reg. UE 97/2010) e dalle grammature delle mense della
    Regione Friuli Venezia Giulia (2016); le pizze "adattate" sono stimate da noi.
  </li>
</ol>
<p class="muted piccolo">
  Carboidrati senza fibra, come sulle etichette italiane. Un valore che la fonte non riporta resta "sconosciuto", mai zero.
  Lettura dei codici a barre con la fotocamera: barcode-detector e zxing-wasm (licenza MIT, © Ze-Zheng Wu),
  basati su ZXing-C++ (licenza Apache 2.0).
  Le “idee per arrivarci” in home sono cibi comuni ricchi di quel nutriente, con la porzione standard CREA: non sono
  consigli di dieta.
  Valori consigliati negli obiettivi: Organizzazione Mondiale della Sanità (OMS), scheda "Healthy diet" (sale meno di
  5 g, zuccheri liberi sotto il 10% delle calorie) e linee guida 2023 su grassi (al massimo 30% delle calorie) e
  carboidrati (almeno 25 g di fibra), per adulti sani.
  NutriTrack non è uno strumento medico: per una dieta rivolgiti a un professionista.
</p>

<style>
  h1 {
    margin: 0 0 1rem;
    font-size: 1.4rem;
    text-align: center;
  }
  h2 {
    margin: 1.5rem 0 0.3rem;
    font-size: 1.1rem;
  }
  .muted {
    color: var(--muted);
    margin: 0.2rem 0;
  }
  .nota,
  .piccolo {
    font-size: 0.85rem;
  }
  .principale {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  .principale small {
    color: var(--muted);
  }
  select,
  input[type='number'] {
    font: inherit;
    font-size: 16px;
    padding: 0.5rem;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .lista {
    list-style: none;
    margin: 0.5rem 0 1rem;
    padding: 0;
  }
  .lista li {
    border-bottom: 1px solid var(--border);
  }
  .riga {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  .nome {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 0.8rem 0;
    background: none;
    border: none;
    color: var(--text);
    text-align: left;
    font: inherit;
    cursor: pointer;
  }
  .nome small {
    color: var(--muted);
  }
  .sempre {
    color: var(--accent);
    font-size: 0.85rem;
  }
  .interruttore {
    position: relative;
    width: 52px;
    height: 30px;
    flex-shrink: 0;
  }
  .interruttore input {
    position: absolute;
    inset: 0;
    opacity: 0;
    margin: 0;
    cursor: pointer;
    z-index: 1;
  }
  .interruttore span {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: var(--track);
    transition: background 0.2s;
  }
  .interruttore span::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.2s;
  }
  .interruttore input:checked + span {
    background: var(--accent);
  }
  .interruttore input:checked + span::after {
    transform: translateX(22px);
  }
  .interruttore input:focus-visible + span {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .modifica {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    padding-bottom: 0.8rem;
  }
  .oms {
    margin: -0.3rem 0 0.8rem;
    padding: 0.6rem 0.7rem;
    border-radius: 10px;
    background: var(--surface-2);
    font-size: 0.9rem;
  }
  .oms p {
    margin: 0 0 0.3rem;
  }
  .oms small {
    color: var(--muted);
  }
  .oms button {
    margin-top: 0.2rem;
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--accent);
    border-radius: 999px;
    background: none;
    color: var(--accent);
    font: inherit;
    cursor: pointer;
  }
  .valore {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--muted);
  }
  .valore input {
    width: 6rem;
  }
  .nome-fisso {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 0.8rem 0;
  }
  .nome-fisso small {
    color: var(--muted);
  }
  .acqua-campi {
    flex-direction: column;
    align-items: flex-start;
  }
  .acqua-campi input {
    width: 4.5rem;
  }
  .riquadro {
    width: 100%;
    display: flex;
    justify-content: space-between;
    padding: 1rem;
    border: none;
    border-radius: 12px;
    background: var(--surface-2);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
  .dati {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  .azione {
    position: relative;
    padding: 0.7rem 1rem;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
  .azione input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .messaggio {
    margin-top: 0.6rem;
    white-space: pre-line;
  }
  .fonti {
    margin: 0.4rem 0;
    padding-left: 1.2rem;
    font-size: 0.9rem;
  }
  .fonti li {
    margin-bottom: 0.6rem;
  }
  .fonti small {
    display: block;
    color: var(--muted);
  }
  .fonti a {
    color: var(--accent);
    word-break: break-all;
  }
  .prodotti {
    list-style: none;
    margin: 0.4rem 0;
    padding: 0;
  }
  .prodotti li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border);
  }
  .prodotti button {
    padding: 0.35rem 0.7rem;
    background: none;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--rosso);
    font: inherit;
    cursor: pointer;
  }
</style>
