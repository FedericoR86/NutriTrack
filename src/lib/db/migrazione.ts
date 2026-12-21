import type { Alimento } from '../foods/types';
import type { Voce } from './db';

/** Una quantità in millilitri scritta nella frase: "200 ml", "20cl", "0.5 l", "1 litro". */
const ML_NEL_TESTO = /\d\s*(ml|cl|l|litr[oi])\b/i;
/** Unità che danno un peso stimato anche ai liquidi (l'olio ha i cucchiai). */
const ALTRE_UNITA = /cucchia|fett|pezz/i;

/**
 * Nella versione 1 i millilitri venivano contati come grammi (200 ml di latte = 200 g, "stimato").
 * Riconosce quelle voci e le converte: i ml restano quelli scritti, i grammi si ricalcolano
 * con la densità dell'archivio. Le altre voci non cambiano. I nutrienti copiati restano quelli originali.
 *
 * Una voce viene convertita solo se è sicuro che nasce da dei ml:
 * - era segnata come stimata e i grammi non sono mai stati corretti a mano (la modifica toglie "stimato");
 * - l'alimento ha una densità nell'archivio attuale;
 * - la frase originale contiene dei ml, e l'alimento non ha pezzi/fette/cucchiai oppure la frase non li usa.
 */
export function convertiVoceVersione1(v: Voce, alimenti: Alimento[]): Voce {
  if (v.ml != null) return v; // già nel formato nuovo
  const base: Voce = { ...v, ml: null, gPerMl: null };
  if (!v.stimato) return base;
  const a = alimenti.find((x) => x.id === v.alimentoId);
  if (!a?.densita || !ML_NEL_TESTO.test(v.testoOriginale)) return base;
  const haAltreMisure = a.porzioni.length > 0 || a.cucchiai !== null;
  if (haAltreMisure && ALTRE_UNITA.test(v.testoOriginale)) return base;

  const ml = v.grammi;
  return {
    ...base,
    ml,
    gPerMl: a.densita.gPerMl,
    grammi: Math.round(ml * a.densita.gPerMl * 10) / 10,
    stimato: false,
  };
}
