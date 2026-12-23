<script lang="ts">
  import { inVista } from '../lib/inVista';
  import type { Impostazioni, TipoObiettivo } from '../lib/db/db';
  import { NUTRIENTI_HOME, descriviObiettivo, type ChiaveHome } from '../lib/nutrients';
  import { consiglioOms, haConsiglioOms, kcalObiettivo } from '../lib/oms';
  import { soloAlTocco } from '../lib/soloAlTocco';

  let {
    impostazioni,
    onCambia,
    onTuttiNutrienti,
  }: {
    impostazioni: Impostazioni;
    onCambia: (imp: Impostazioni) => void;
    onTuttiNutrienti: () => void;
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

  /** finestra con la spiegazione, aperta dalla "i" accanto al titolo */
  let finestraInfo = $state<HTMLDialogElement>();

  /** Invio dentro il modulo di una sola casella: niente invio della pagina, si chiude la tastiera. */
  function chiudi(e: SubmitEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Invio sulla tastiera del telefono: salva e chiude la tastiera, senza saltare al campo dell'acqua. */
  function invioChiude(e: KeyboardEvent) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    (e.currentTarget as HTMLInputElement).blur();
  }
</script>

<h1>Obiettivi</h1>

<label class="principale">
  <span class="titolo">Nutriente in evidenza</span>
  <small>Schermata home</small>
  <select value={impostazioni.principale} onchange={(e) => aggiorna((imp) => (imp.principale = (e.currentTarget as HTMLSelectElement).value as ChiaveHome))}>
    {#each NUTRIENTI_HOME as n (n.key)}
      <option value={n.key}>{n.label}</option>
    {/each}
  </select>
</label>

<h2 class="con-info">
  Nutrienti e obiettivi Home
  <button type="button" class="info" aria-label="Spiegazione" onclick={() => finestraInfo?.showModal()}>i</button>
</h2>

<!-- finestra che si apre dalla "i": un tocco fuori o su "Ho capito" la chiude -->
<dialog bind:this={finestraInfo} class="finestra" onclick={(e) => e.target === finestraInfo && finestraInfo.close()}>
  <h3>Nutrienti e obiettivi Home</h3>
  <p>Gli altri nutrienti restano disponibili nella pagina di dettaglio. Tocca un nutriente per cambiare l'obiettivo.</p>
  <p class="muted nota">I valori iniziali sono solo esempi per la prova, non consigli: mettili tu.</p>
  <form method="dialog"><button class="chiudi">Ho capito</button></form>
</dialog>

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
            <!-- ogni casella nel suo modulo: il tasto "Avanti" del telefono non trova altre caselle in cui saltare -->
            <form class="sola" onsubmit={chiudi}>
              <label class="valore">
                <input type="number" inputmode="decimal" min="1" value={ob.valore ?? ''} aria-label="Valore obiettivo {n.label}"
                  enterkeyhint="done" use:soloAlTocco onkeydown={invioChiude} onchange={(e) => cambiaValore(n.key, e)} />
                {n.unita}
              </label>
            </form>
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
      <form class="sola" onsubmit={chiudi}>
        <label class="valore">
          Obiettivo
          <input type="number" inputmode="decimal" min="0.1" max="6" step="0.1" value={impostazioni.acqua.obiettivoMl / 1000}
            aria-label="Obiettivo acqua in litri" enterkeyhint="done" use:soloAlTocco onkeydown={invioChiude}
            onchange={cambiaObiettivoAcqua} />
          litri al giorno
        </label>
      </form>
      <label class="valore">
        Bicchiere
        <select aria-label="Misura del bicchiere" value={impostazioni.acqua.bicchiereMl} use:soloAlTocco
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
  .con-info {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  /* piccola "i" tonda accanto al titolo */
  .info {
    width: 1.4rem;
    height: 1.4rem;
    flex: none;
    padding: 0;
    border: 1.5px solid var(--muted);
    border-radius: 50%;
    background: none;
    color: var(--muted);
    font: italic 700 0.8rem/1 Georgia, serif;
    cursor: pointer;
  }
  .finestra {
    width: min(22rem, calc(100% - 2rem));
    padding: 1.1rem 1.2rem 1rem;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    color: var(--text);
  }
  .finestra::backdrop {
    background: rgba(0, 0, 0, 0.55);
  }
  .finestra h3 {
    margin: 0 0 0.6rem;
    font-size: 1.05rem;
  }
  .finestra p {
    margin: 0 0 0.6rem;
    line-height: 1.4;
  }
  .finestra form {
    margin: 0.4rem 0 0;
  }
  .chiudi {
    width: 100%;
    padding: 0.65rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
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
  /* stesso stile del titolo "Nutrienti e obiettivi Home" (h2) */
  .principale .titolo {
    font-size: 1.1rem;
    font-weight: 700;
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
  /* il modulo serve solo a separare le caselle: non cambia l'aspetto */
  .sola {
    display: contents;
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
</style>
