import type { Alimento } from './types';

/** Minuscolo, senza accenti e apostrofi, spazi singoli: "Tonno sott'olio" → "tonno sott olio". */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

/** Punteggio di un testo (nome o sinonimo) rispetto alla ricerca. 0 = nessuna corrispondenza. */
function scoreText(text: string, query: string): number {
  const t = normalize(text);
  if (t === query) return 100;
  // la parola intera vale un po' di più: "mela" → prima "Mela Golden" e poi "Melanzane"
  if (t.startsWith(query + ' ')) return 80;
  if (t.startsWith(query)) return 75;
  const words = t.split(' ');
  const queryWords = query.split(' ');
  // tutte le parole cercate devono iniziare una parola del testo ("petto pollo" → "petto di pollo")
  if (queryWords.every((q) => words.some((w) => w.startsWith(q)))) return 60;
  if (t.includes(query)) return 40;
  return 0;
}

export interface Risultato {
  alimento: Alimento;
  punteggio: number;
}

/**
 * Cerca per nome italiano e sinonimi. A parità di punteggio vengono prima i "crudi"/"pronti"
 * (regola del piano: senza indicazione si assume crudo), poi l'ordine dell'archivio:
 * nell'elenco curato l'alimento più comune viene prima (es. "latte" → latte parzialmente scremato).
 */
export function searchFoods(alimenti: Alimento[], testo: string, limite = 10): Risultato[] {
  const query = normalize(testo);
  if (query.length === 0) return [];

  const ordineStato = { crudo: 0, pronto: 0, cotto: 1 } as const;

  return alimenti
    .map((alimento, indice) => ({
      alimento,
      indice,
      punteggio: Math.max(scoreText(alimento.nome, query), ...alimento.sinonimi.map((s) => scoreText(s, query))),
    }))
    .filter((r) => r.punteggio > 0)
    .sort(
      (a, b) =>
        b.punteggio - a.punteggio ||
        ordineStato[a.alimento.stato] - ordineStato[b.alimento.stato] ||
        a.indice - b.indice,
    )
    .slice(0, limite)
    .map(({ alimento, punteggio }) => ({ alimento, punteggio }));
}
