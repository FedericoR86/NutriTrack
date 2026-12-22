import type { Alimento } from './foods/types';
import { NUTRIENTI_HOME, valore100g, type ChiaveHome } from './nutrients';

/** Risultato del calcolo inverso: quanto alimento serve per arrivare a un certo valore di un nutriente. */
export type Inverso =
  | {
      tipo: 'ok';
      grammi: number;
      /** solo per i liquidi con densità nota */
      ml: number | null;
      /** quanti pezzi/fette, se l'archivio ha un peso a pezzo (stimato) */
      pezzi: { unita: 'pezzo' | 'fetta'; quantita: number; grammiPezzo: number } | null;
      /** valori di quella quantità per tutti i nutrienti (null = sconosciuto) */
      valori: Record<ChiaveHome, number | null>;
    }
  /** l'alimento non contiene quel nutriente: nessuna quantità basta */
  | { tipo: 'zero' }
  /** la fonte non dà il valore di quel nutriente */
  | { tipo: 'sconosciuto' };

/**
 * Calcolo inverso: es. 100 kcal di fiocchi di latte → grammi = 100 / (kcal per 100 g) × 100.
 * Usa gli stessi valori per 100 g dell'archivio, senza arrotondare: l'arrotondamento è solo per la vista.
 */
export function quantitaPer(alimento: Alimento, key: ChiaveHome, valore: number): Inverso {
  const per100 = valore100g(alimento.per100g, key);
  if (per100 === null) return { tipo: 'sconosciuto' };
  if (per100 <= 0) return { tipo: 'zero' };
  const grammi = (valore / per100) * 100;
  const pezzo = alimento.porzioni[0];
  const valori = Object.fromEntries(
    NUTRIENTI_HOME.map((n) => {
      const x = valore100g(alimento.per100g, n.key);
      return [n.key, x === null ? null : (x * grammi) / 100];
    }),
  ) as Record<ChiaveHome, number | null>;
  return {
    tipo: 'ok',
    grammi,
    ml: alimento.densita ? grammi / alimento.densita.gPerMl : null,
    pezzi: pezzo ? { unita: pezzo.unita, quantita: grammi / pezzo.grammi, grammiPezzo: pezzo.grammi } : null,
    valori,
  };
}
