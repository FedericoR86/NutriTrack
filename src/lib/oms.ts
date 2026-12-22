// Valori consigliati dall'OMS (Organizzazione Mondiale della Sanità) per un adulto sano.
// Si propongono solo nei casi previsti dall'OMS: limite massimo per sale, zuccheri e grassi, minimo per le fibre.
// Fonti:
//  - Healthy diet, fact sheet OMS: sale < 5 g al giorno; zuccheri liberi < 10% dell'energia totale.
//    https://www.who.int/news-room/fact-sheets/detail/healthy-diet
//  - Total fat intake for the prevention of unhealthy weight gain in adults and children, linea guida OMS 2023:
//    grassi totali al massimo 30% dell'energia totale (adulti).
//  - Carbohydrate intake for adults and children, linea guida OMS 2023: almeno 25 g di fibra al giorno (adulti).
//    https://www.who.int/news/item/17-07-2023-who-updates-guidelines-on-fats-and-carbohydrates
import type { Impostazioni, TipoObiettivo } from './db/db';
import type { ChiaveHome } from './nutrients';

/** kcal per grammo (fattori di Atwater) per passare da % dell'energia a grammi */
const KCAL_G = { grassi: 9, zuccheri: 4 } as const;

export interface ConsiglioOms {
  valore: number;
  /** come si arriva al numero, da mostrare all'utente */
  spiegazione: string;
}

/** Le calorie dell'obiettivo, se l'utente ne ha messo uno. */
export function kcalObiettivo(imp: Impostazioni): number | null {
  const ob = imp.obiettivi.kcal;
  return ob.tipo !== 'nessuno' && ob.valore && ob.valore > 0 ? ob.valore : null;
}

/** true se per questo nutriente e questo tipo esiste un consiglio OMS (anche se mancano le calorie). */
export const haConsiglioOms = (k: ChiaveHome, tipo: TipoObiettivo) =>
  (tipo === 'max' && (k === 'sale' || k === 'zuccheri' || k === 'grassi')) || (tipo === 'min' && k === 'fibra');

/**
 * Il valore OMS per un nutriente, solo nei casi previsti (max su sale, zuccheri, grassi; min su fibre).
 * Grassi e zuccheri dipendono dalle calorie: senza un obiettivo di calorie non c'è un numero (null).
 */
export function consiglioOms(k: ChiaveHome, tipo: TipoObiettivo, kcal: number | null): ConsiglioOms | null {
  if (!haConsiglioOms(k, tipo)) return null;
  if (k === 'sale') return { valore: 5, spiegazione: 'meno di 5 g di sale al giorno' };
  if (k === 'fibra') return { valore: 25, spiegazione: 'almeno 25 g di fibra al giorno' };
  if (!kcal) return null;
  if (k === 'grassi') {
    return { valore: Math.round((kcal * 0.3) / KCAL_G.grassi), spiegazione: `grassi al massimo il 30% delle calorie: 30% di ${kcal} kcal` };
  }
  return {
    valore: Math.round((kcal * 0.1) / KCAL_G.zuccheri),
    spiegazione: `zuccheri liberi sotto il 10% delle calorie: 10% di ${kcal} kcal`,
  };
}
