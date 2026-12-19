<script lang="ts">
  import type { Alimento, Nutrienti } from './types';

  let { alimento }: { alimento: Alimento } = $props();

  const righe: { key: keyof Nutrienti; label: string; unita: string }[] = [
    { key: 'kcal', label: 'Energia', unita: 'kcal' },
    { key: 'proteine', label: 'Proteine', unita: 'g' },
    { key: 'carboidrati', label: 'Carboidrati (fibra inclusa)', unita: 'g' },
    { key: 'zuccheri', label: 'di cui zuccheri', unita: 'g' },
    { key: 'grassi', label: 'Grassi', unita: 'g' },
    { key: 'fibra', label: 'Fibra', unita: 'g' },
    { key: 'sodio', label: 'Sodio', unita: 'mg' },
  ];

  const fmt = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 2 });
  const statoLabel = { crudo: 'crudo', cotto: 'cotto', pronto: 'pronto da mangiare' };
</script>

<article class="detail">
  <h3>{alimento.nome}</h3>
  <p class="badge">{statoLabel[alimento.stato]}</p>

  <table>
    <caption>Valori per 100 g di parte edibile</caption>
    <tbody>
      {#each righe as r (r.key)}
        {@const v = alimento.per100g[r.key]}
        <tr>
          <th scope="row">{r.label}</th>
          <td class:unknown={v === null}>{v === null ? 'sconosciuto' : `${fmt(v)} ${r.unita}`}</td>
        </tr>
      {/each}
    </tbody>
  </table>

  {#if alimento.porzioni.length > 0 || alimento.cucchiai}
    <h4>Misure</h4>
    <ul class="misure">
      {#each alimento.porzioni as p (p.unita)}
        <li>1 {p.unita} ≈ {fmt(p.grammi)} g <span class="stimato">stimato</span> <small>(USDA: {p.descrizioneFonte})</small></li>
      {/each}
      {#if alimento.cucchiai}
        <li>1 cucchiaio = {alimento.cucchiai.cucchiaio} g <span class="stimato">stimato</span> <small>({alimento.cucchiai.fonte})</small></li>
        <li>1 cucchiaino = {alimento.cucchiai.cucchiaino} g <span class="stimato">stimato</span></li>
      {/if}
    </ul>
  {/if}

  <p class="fonte">
    Fonte: {alimento.fonte.nome}, {alimento.fonte.dataset} —
    <a href={alimento.fonte.url} target="_blank" rel="noopener noreferrer">scheda {alimento.fonte.fdcId}</a>
    <br /><small>“{alimento.fonte.descrizione}”</small>
  </p>
</article>

<style>
  .detail {
    margin-top: 0.75rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--border);
  }
  h3 {
    margin: 0;
    font-size: 1.1rem;
  }
  h4 {
    margin: 1rem 0 0.25rem;
    font-size: 0.95rem;
  }
  .badge {
    display: inline-block;
    margin: 0.25rem 0 0.75rem;
    padding: 0 0.5rem;
    border-radius: 999px;
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.8rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  caption {
    text-align: left;
    color: var(--muted);
    font-size: 0.85rem;
    padding-bottom: 0.25rem;
  }
  th,
  td {
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--border);
    font-weight: normal;
    text-align: left;
  }
  td {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  td.unknown {
    color: var(--muted);
    font-style: italic;
  }
  .misure {
    margin: 0;
    padding-left: 1.1rem;
  }
  .stimato {
    font-size: 0.75rem;
    padding: 0 0.35rem;
    border-radius: 4px;
    background: color-mix(in srgb, #d99a00 20%, transparent);
  }
  small,
  .fonte {
    color: var(--muted);
  }
  .fonte {
    margin-top: 1rem;
    font-size: 0.85rem;
  }
  a {
    color: var(--accent);
  }
</style>
