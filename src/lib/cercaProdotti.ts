/** Ricerca dentro "I miei prodotti": per nome (anche marca) o per codice a barre. */

/** minuscole e senza accenti: "Caffè" e "caffe" sono la stessa cosa */
const semplice = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Tiene i prodotti che contengono tutte le parole scritte, nel nome o nel codice. Testo vuoto = tutti. */
export function filtraProdotti<T extends { nome: string; fonte: { codice: string } }>(prodotti: T[], testo: string): T[] {
  const parole = semplice(testo).split(/\s+/).filter(Boolean);
  if (parole.length === 0) return prodotti;
  return prodotti.filter((p) => {
    const dove = `${semplice(p.nome)} ${p.fonte.codice}`;
    return parole.every((w) => dove.includes(w));
  });
}
