import { PASTI, type Pasto, type Voce } from './db/db';
import { arrotonda, calcolaTotali, valore100g, type ChiaveHome, type ObiettivoNutriente } from './nutrients';

/** Esito di un obiettivo a fine giornata: ✓ / ✗ e una frase chiara. */
export interface Esito {
  ok: boolean;
  testo: string;
}

/**
 * Come è andato un obiettivo. `passato`: per i giorni finiti si scrive "mancavano", per oggi "mancano".
 * Restituisce null se il nutriente non ha un obiettivo.
 */
export function esitoObiettivo(valore: number, ob: ObiettivoNutriente,unita: string, passato: boolean): Esito | null {
  if (ob.tipo === 'nessuno' || ob.valore === null || ob.valore <= 0) return null;
  const diff = ob.valore - valore;
  if (ob.tipo === 'min') {
    return diff <= 0
      ? { ok: true, testo: 'raggiunto' }
      : { ok: false, testo: `${passato ? 'mancavano' : 'mancano'} ${arrotonda(diff)} ${unita}` };
  }
  return diff >= 0 ? { ok: true, testo: 'entro il limite' } : { ok: false, testo: `superato di ${arrotonda(-diff)} ${unita}` };
}

/** Valore di un nutriente in una voce; null se l'archivio non ha il dato. */
export function valoreVoce(v: Pick<Voce, 'grammi' | 'per100g'>, k: ChiaveHome): number | null {
  const x = valore100g(v.per100g, k);
  return x === null ? null : (x * v.grammi) / 100;
}

export interface RiepilogoPasto {
  pasto: Pasto;
  label: string;
  voci: Voce[];
  totale: number;
  /** almeno una voce senza il dato: il totale è un minimo */
  parziale: boolean;
  /** percentuale del totale del giorno (0 se il giorno è a zero) */
  quota: number;
}

/** I pasti del giorno con il totale e la quota di un nutriente (kcal o quello scelto). */
export function riepilogoPasti(voci: Voce[], k: ChiaveHome): RiepilogoPasto[] {
  const giorno = calcolaTotali(voci)[k].valore;
  return PASTI.map((p) => {
    const lista = voci.filter((v) => v.pasto === p.key);
    const t = calcolaTotali(lista)[k];
    return {
      pasto: p.key,
      label: p.label,
      voci: lista,
      totale: t.valore,
      parziale: t.parziale,
      quota: giorno > 0 ? Math.round((t.valore / giorno) * 100) : 0,
    };
  });
}

/** "delle kcal", "delle proteine", "dei carboidrati"… per la frase sotto la barra. */
export const DEL_NUTRIENTE: Record<ChiaveHome, string> = {
  kcal: 'delle kcal',
  proteine: 'delle proteine',
  carboidrati: 'dei carboidrati',
  grassi: 'dei grassi',
  fibra: 'delle fibre',
  zuccheri: 'degli zuccheri',
  sale: 'del sale',
};
