<script lang="ts">
  import Info from './Info.svelte';
  import { ALIMENTI, CITAZIONE_CREA, CITAZIONE_USDA, URL_CREA, URL_USDA } from '../lib/foods';
  import { mieiProdotti } from '../lib/foods/catalogo.svelte';
  import { CITAZIONE_OFF, URL_OFF } from '../lib/foods/fonti';
  import { TEMI, scegliTema, temaSalvato, type Tema } from '../lib/tema';

  let tema = $state<Tema>(temaSalvato());

  let {
    persistente,
    onEsporta,
    onImporta,
    messaggioDati,
  }: {
    persistente: boolean | null;
    onEsporta: () => void;
    onImporta: (file: File) => void;
    messaggioDati: string;
  } = $props();

  const quanti = (nome: string) => ALIMENTI.filter((a) => a.fonte.nome === nome).length;

  function scegliFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) onImporta(file);
    input.value = '';
  }
</script>

<h1>Altro</h1>

<!-- "riquadro": nessuno stile nel tema originale; nel tema Quaderno diventa una scheda con cornice (app.css) -->
<div class="riquadro">
<h2 class="primo">Temi</h2>
<label class="riga-tema">
  <span class="muted">Aspetto dell'app</span>
  <select bind:value={tema} onchange={() => scegliTema(tema)}>
    {#each TEMI as t (t.key)}
      <option value={t.key}>{t.label}</option>
    {/each}
  </select>
</label>
</div>

<div class="riquadro">
<h2 class="con-info">
  I tuoi dati
  <Info titolo="Dove resta il diario">
    <p>
      Il diario è salvato <strong>dentro il browser</strong> del telefono, in uno spazio riservato all'app. I browser lo
      considerano "dati del sito", un po' come la cache.
    </p>
    <p>
      Se il telefono resta <strong>senza spazio</strong>, il browser può svuotare i dati dei siti per liberare memoria: con
      quelli sparirebbe anche il diario. Per questo conviene esportarlo ogni tanto.
    </p>
    {#if persistente !== null}
      <p class="piccola">
        {persistente
          ? 'Su questo telefono il browser ha accettato di proteggere il diario: non lo cancellerà da solo.'
          : 'Su questo telefono il browser non ha garantito di proteggere il diario.'}
      </p>
    {/if}
  </Info>
</h2>
<p class="muted">
  Il diario resta solo su questo telefono. Esporta un file per non perderlo o per passarlo su un altro telefono. Importare
  un file <strong>sostituisce</strong> tutto il diario attuale.
</p>
<div class="dati">
  <button type="button" class="azione" onclick={onEsporta}>Esporta diario</button>
  <label class="azione">
    Importa da file
    <input type="file" accept="application/json,.json" onchange={scegliFile} />
  </label>
</div>
{#if messaggioDati}<p class="messaggio" role="status">{messaggioDati}</p>{/if}
<p class="muted piccolo">I file sono in formato .json.</p>
</div>

<div class="riquadro">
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
    <strong>Stime da ricetta</strong> ({quanti('Stima da ricetta')} fra pizze e piatti): somma degli ingredienti con i
    valori qui sopra. Pizze dal disciplinare Pizza Napoletana STG (Reg. UE 97/2010) e dalle grammature delle mense della
    Regione Friuli Venezia Giulia (2016); le pizze "adattate" sono stimate da noi. Paella di pesce: dosi della
    <a href="https://www.melarossa.it/?p=154778" target="_blank" rel="noopener">ricetta di Melarossa</a> (M. Pistello, 2022) con i moscardini al posto dei calamari; sodio del polpo da USDA; il sale aggiunto
    in cottura non è compreso.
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
</div>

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
  h2.primo {
    margin-top: 0.5rem;
  }
  .riga-tema {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-top: 0.4rem;
  }
  .riga-tema select {
    flex: 0 1 13rem;
    min-width: 0;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--text);
    font: inherit;
  }
  .con-info {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .muted {
    color: var(--muted);
    margin: 0.2rem 0;
  }
  .piccolo {
    font-size: 0.85rem;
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
</style>
