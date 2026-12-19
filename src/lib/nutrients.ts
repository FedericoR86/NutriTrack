import type { Alimento, Nutrienti } from './foods/types';

/** Nutrienti che si possono mostrare in home. "sale" è derivato dal sodio. */
export type ChiaveHome = 'proteine' | 'kcal' | 'carboidrati' | 'grassi' | 'fibra' | 'zuccheri' | 'sale';

export interface InfoNutriente {
  key: ChiaveHome;
  label: string;
  unita: 'g' | 'kcal';
  colore: string;
}

export const NUTRIENTI_HOME: InfoNutriente[] = [
  { key: 'proteine', label: 'Proteine', unita: 'g', colore: '#1f9e74' },
  { key: 'kcal', label: 'Calorie', unita: 'kcal', colore: '#3b87d9' },
  { key: 'carboidrati', label: 'Carboidrati', unita: 'g', colore: '#c07a1a' },
  { key: 'grassi', label: 'Grassi', unita: 'g', colore: '#d4547f' },
  { key: 'fibra', label: 'Fibre', unita: 'g', colore: '#6a9e2a' },
  { key: 'zuccheri', label: 'Zuccheri', unita: 'g', colore: '#9a6bd1' },
  { key: 'sale', label: 'Sale', unita: 'g', colore: '#7d8a99' },
];

export const infoNutriente = (k: ChiaveHome): InfoNutriente => NUTRIENTI_HOME.find((n) => n.key === k)!;

/**
 * Sale = sodio × 2,5 (formula del Regolamento UE 1169/2011 per le etichette).
 * Il sodio USDA è in mg, il sale in g.
 */
export function valore100g(per100g: Nutrienti, key: ChiaveHome): number | null {
  if (key === 'sale') return per100g.sodio === null ? null : (per100g.sodio * 2.5) / 1000;
  return per100g[key];
}

export interface Totale {
  valore: number;
  /** true se almeno una voce non ha il dato: il totale è un minimo, non va letto come completo. */
  parziale: boolean;
}

export type Totali = Record<ChiaveHome, Totale>;

/** Somma i nutrienti di una lista di voci (grammi + valori per 100 g). Un dato assente non conta come zero. */
export function calcolaTotali(voci: { grammi: number; per100g: Nutrienti }[]): Totali {
  const out = Object.fromEntries(NUTRIENTI_HOME.map((n) => [n.key, { valore: 0, parziale: false }])) as Totali;
  for (const v of voci) {
    for (const n of NUTRIENTI_HOME) {
      const x = valore100g(v.per100g, n.key);
      if (x === null) out[n.key].parziale = true;
      else out[n.key].valore += (x * v.grammi) / 100;
    }
  }
  return out;
}

/** Arrotonda per la visualizzazione: kcal e grammi ≥ 10 senza decimali, sotto 10 con un decimale. */
export function arrotonda(n: number): string {
  const v = Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return v.toLocaleString('it-IT');
}

export interface ObiettivoNutriente {
  tipo: 'min' | 'max' | 'nessuno';
  valore: number | null;
}

/** Testo sotto il nome nella pagina Obiettivi. */
export function descriviObiettivo(ob: ObiettivoNutriente, unita: string): string {
  if (ob.tipo === 'nessuno' || ob.valore === null) return 'Nessun obiettivo';
  return ob.tipo === 'min' ? `Obiettivo: almeno ${arrotonda(ob.valore)} ${unita}` : `Limite: massimo ${arrotonda(ob.valore)} ${unita}`;
}

/** Riempimento della barra e messaggio ("Ne mancano 18 g", "Superato di 6 g"). */
export function statoObiettivo(
  valore: number,
  ob: ObiettivoNutriente,
  unita: string,
): { percentuale: number | null; messaggio: string | null; superato: boolean; raggiunto: boolean } {
  if (ob.tipo === 'nessuno' || ob.valore === null || ob.valore <= 0) {
    return { percentuale: null, messaggio: null, superato: false, raggiunto: false };
  }
  const percentuale = Math.min(100, (valore / ob.valore) * 100);
  const diff = ob.valore - valore;
  if (ob.tipo === 'min') {
    return diff > 0
      ? { percentuale, messaggio: `Ne mancano ${arrotonda(diff)} ${unita}`, superato: false, raggiunto: false }
      : { percentuale, messaggio: 'Obiettivo raggiunto', superato: false, raggiunto: true };
  }
  return diff >= 0
    ? { percentuale, messaggio: `Ne restano ${arrotonda(diff)} ${unita}`, superato: false, raggiunto: false }
    : { percentuale, messaggio: `Superato di ${arrotonda(-diff)} ${unita}`, superato: true, raggiunto: false };
}

/** Alimenti proposti per colmare un minimo. Solo nutrienti dove "mangiane di più" ha senso. */
const SUGGERIMENTI: Partial<Record<ChiaveHome, string[]>> = {
  proteine: ['petto-pollo-crudo', 'yogurt-greco-0'],
  fibra: ['lenticchie-cotte', 'mela'],
};

/**
 * "Circa 80 g di petto di pollo crudo, oppure 180 g di yogurt greco": grammi calcolati dai valori
 * dell'archivio, arrotondati per eccesso a 5 g. Nessun suggerimento se non manca niente.
 */
export function suggerimento(key: ChiaveHome, mancante: number, alimenti: Alimento[]): string | null {
  if (mancante <= 0) return null;
  const parti: string[] = [];
  for (const id of SUGGERIMENTI[key] ?? []) {
    const a = alimenti.find((x) => x.id === id);
    const per100 = a ? valore100g(a.per100g, key) : null;
    if (!a || !per100) continue;
    const grammi = Math.ceil(((mancante / per100) * 100) / 5) * 5;
    parti.push(`${grammi} g di ${a.nome.charAt(0).toLowerCase()}${a.nome.slice(1)}`);
  }
  if (parti.length === 0) return null;
  return `Circa ${parti.join(', oppure ')}`;
}
