import { PASTI, type Pasto, type Voce } from './db/db';
import type { Alimento } from './foods/types';
import { arrotonda, calcolaTotali, valore100g, type ChiaveHome, type ObiettivoNutriente } from './nutrients';

/** Esito di un obiettivo a fine giornata: ✓ / ↓ / ↑ e una frase chiara. */
export interface Esito {
  ok: boolean;
  testo: string;
  /** se non è ok: 'sotto' = minimo mancato (↓ giallo), 'sopra' = limite superato (↑ rosso) */
  verso: 'sotto' | 'sopra' | null;
}

/** Simbolo e classe di colore di un esito: ✓ raggiunto, ↓ mancato (giallo), ↑ superato (rosso). */
export function segnoEsito(e: Esito): { simbolo: string; classe: 'ok' | 'sotto' | 'sopra' } {
  if (e.ok || !e.verso) return { simbolo: '✓', classe: 'ok' };
  return e.verso === 'sotto' ? { simbolo: '↓', classe: 'sotto' } : { simbolo: '↑', classe: 'sopra' };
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
      ? { ok: true, testo: 'raggiunto', verso: null }
      : { ok: false, testo: `${passato ? 'mancavano' : 'mancano'} ${arrotonda(diff)} ${unita}`, verso: 'sotto' };
  }
  return diff >= 0
    ? { ok: true, testo: 'entro il limite', verso: null }
    : { ok: false, testo: `superato di ${arrotonda(-diff)} ${unita}`, verso: 'sopra' };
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

const CRUDO = /, crud[oaie]\b/;

/**
 * Nome e peso senza ambiguità tra crudo e cotto.
 * "Petto di pollo, crudo" → "Petto di pollo" + "prima della cottura": i valori sono del crudo, ma nessuno
 * deve leggerlo come "mangialo crudo". Le verdure invece spesso si mangiano crude: per loro si toglie solo
 * la parola, a meno che l'archivio abbia anche la versione cotta (patate, broccoli, spinaci…).
 */
export function nomeEPeso(
  nome: string,
  alimento: Pick<Alimento, 'base' | 'fonte'> | undefined,
  alimenti: Pick<Alimento, 'base' | 'stato'>[],
): { nome: string; primaDellaCottura: boolean } {
  if (!CRUDO.test(nome)) return { nome, primaDellaCottura: false };
  const pulito = nome.replace(CRUDO, '');
  const verdura = alimento?.fonte.nome === 'CREA' && alimento.fonte.categoria === 'Verdure e ortaggi';
  const haCotto = !!alimento?.base && alimenti.some((a) => a.base === alimento.base && a.stato === 'cotto');
  return { nome: pulito, primaDellaCottura: !verdura || haCotto };
}

/**
 * Nome corto per il Calendario: "Mozzarella vaccina (fior di latte)" → "Mozzarella vaccina".
 * "(a crudo)" invece resta, perché dice come è stato pesato: "Hamburger di pollo, solo carne (a crudo)".
 */
export function nomeCorto(nome: string): string {
  const corto = nome.split(' (')[0]!;
  return / \(a crudo\)$/.test(nome) ? `${corto} (a crudo)` : corto;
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
