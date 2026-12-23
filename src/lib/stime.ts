// Pasti "a stima": quando contare i pezzi non ha senso (sushi all you can eat).
// Si sceglie com'è andata e l'app dà un INTERVALLO (minimo – massimo), non un numero finto preciso.
import type { Nutrienti } from './foods/types';
import { NUTRIENTI_HOME, valore100g, type ChiaveHome, type ObiettivoNutriente } from './nutrients';
import { esitoObiettivo, type Esito } from './resoconto';

export type LivelloSushi = 'bravo' | 'fame' | 'perdere';

/**
 * Quanti pezzi per ogni scelta: è una REGOLA DELL'APP, non un dato nutrizionale.
 * Si dichiara così ovunque venga mostrata.
 */
export const LIVELLI_SUSHI: { key: LivelloSushi; faccia: string; nome: string; pezzi: [number, number] }[] = [
  { key: 'bravo', faccia: '😇', nome: 'Ho fatto il bravo', pezzi: [10, 15] },
  { key: 'fame', faccia: '😋', nome: 'Avevo fame', pezzi: [20, 30] },
  { key: 'perdere', faccia: '🙈', nome: 'Lasciamo perdere', pezzi: [35, 50] },
];

interface Pezzo {
  nome: string;
  fdcId: number;
  /** peso di un pezzo dichiarato dalla fonte */
  grammi: number;
  per100g: Nutrienti;
}

// Fonte: USDA FoodData Central, FNDDS Survey Foods (ottobre 2024), valori per 100 g e "1 piece".
/** il pezzo più leggero dei 17 tipi di sushi USDA */
export const SUSHI_LEGGERO: Pezzo = {
  nome: 'Sushi roll, vegetable', fdcId: 2708966, grammi: 22,
  per100g: { kcal: 93, proteine: 1.8, carboidrati: 17.65, zuccheri: 1.21, grassi: 1.47, fibra: 1.4, sodio: 361 },
};
/** il pezzo più pesante tra quelli comuni (nigiri di anguilla) */
export const SUSHI_PESANTE: Pezzo = {
  nome: 'Sushi, topped with eel', fdcId: 2708968, grammi: 35,
  per100g: { kcal: 126, proteine: 7.6, carboidrati: 13.39, zuccheri: 0.8, grassi: 4.16, fibra: 0.6, sodio: 308 },
};
/** salsa di soia: USDA indica "Guideline amount per piece of sushi = 2 g" */
export const SALSA_SOIA: Pezzo = {
  nome: 'Soy sauce', fdcId: 2707442, grammi: 2,
  per100g: { kcal: 53, proteine: 8.14, carboidrati: 4.93, zuccheri: 0.4, grassi: 0.57, fibra: 0.8, sodio: 5493 },
};

export const FONTE_SUSHI = `Stima a intervallo: pezzi = regola dell'app; valori USDA FoodData Central FNDDS 2024 (${SUSHI_LEGGERO.fdcId}, ${SUSHI_PESANTE.fdcId}, ${SALSA_SOIA.fdcId})`;

/** Ciò che resta salvato nella voce per mostrare l'intervallo. */
export interface StimaVoce {
  tipo: 'sushi';
  livello: LivelloSushi;
  soia: boolean;
  pezzi: [number, number];
  min: Record<ChiaveHome, number>;
  max: Record<ChiaveHome, number>;
}

const CHIAVI_NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'zuccheri', 'grassi', 'fibra', 'sodio'] as const;

/** Somma di n pezzi (più la soia, se usata) per ogni nutriente; anche i grammi. */
function somma(p: Pezzo, n: number, soia: boolean): { grammi: number; nutr: Record<(typeof CHIAVI_NUTRIENTI)[number], number> } {
  const s = soia ? SALSA_SOIA : null;
  const nutr = Object.fromEntries(
    CHIAVI_NUTRIENTI.map((k) => [k, n * (((p.per100g[k] ?? 0) * p.grammi) / 100 + (s ? ((s.per100g[k] ?? 0) * s.grammi) / 100 : 0))]),
  ) as Record<(typeof CHIAVI_NUTRIENTI)[number], number>;
  return { grammi: n * (p.grammi + (s ? s.grammi : 0)), nutr };
}

/**
 * Minimo = pochi pezzi, tutti leggeri; massimo = tanti pezzi, tutti pesanti.
 * La voce salvata vale il punto di mezzo (così totali, statistiche e PDF funzionano come sempre)
 * e porta con sé minimo e massimo.
 */
export function stimaSushi(livello: LivelloSushi, soia: boolean): { grammi: number; per100g: Nutrienti; stima: StimaVoce } {
  const l = LIVELLI_SUSHI.find((x) => x.key === livello)!;
  const a = somma(SUSHI_LEGGERO, l.pezzi[0], soia);
  const b = somma(SUSHI_PESANTE, l.pezzi[1], soia);
  const grammi = Math.round((a.grammi + b.grammi) / 2);
  const per100g = Object.fromEntries(
    CHIAVI_NUTRIENTI.map((k) => [k, (((a.nutr[k] + b.nutr[k]) / 2) * 100) / grammi]),
  ) as unknown as Nutrienti;
  const valore = (n: Record<string, number>, k: ChiaveHome) => valore100g(n as unknown as Nutrienti, k) ?? 0;
  const min = {} as Record<ChiaveHome, number>;
  const max = {} as Record<ChiaveHome, number>;
  for (const { key } of NUTRIENTI_HOME) {
    const x = valore(a.nutr, key), y = valore(b.nutr, key);
    min[key] = Math.min(x, y);
    max[key] = Math.max(x, y);
  }
  return { grammi, per100g, stima: { tipo: 'sushi', livello, soia, pezzi: l.pezzi, min, max } };
}

/** "Sushi · 😋 Avevo fame" */
export function nomeStima(s: StimaVoce): string {
  const l = LIVELLI_SUSHI.find((x) => x.key === s.livello)!;
  return `Sushi · ${l.faccia} ${l.nome}`;
}

/** "20–30 pezzi, con salsa di soia" */
export function dettaglioStima(s: StimaVoce): string {
  return `${s.pezzi[0]}–${s.pezzi[1]} pezzi, ${s.soia ? 'con' : 'senza'} salsa di soia`;
}

/** Il testo scritto è proprio "sushi" (anche "sushi all you can eat"): si propone la scelta a stima. */
export const eSushiAStima = (testo: string) => /^\s*(all you can eat\s+)?sushi(\s+all you can eat)?\s*$/i.test(testo);

type ConStima = { grammi: number; per100g: Nutrienti; stima?: StimaVoce | null };

/** Totale di un nutriente con tutte le stime al minimo e tutte al massimo. */
export function estremi(voci: ConStima[], k: ChiaveHome): { min: number; max: number } {
  let min = 0, max = 0;
  for (const v of voci) {
    if (v.stima) {
      min += v.stima.min[k];
      max += v.stima.max[k];
    } else {
      const x = valore100g(v.per100g, k);
      if (x !== null) {
        min += (x * v.grammi) / 100;
        max += (x * v.grammi) / 100;
      }
    }
  }
  return { min, max };
}

/**
 * Esito dell'obiettivo tenendo conto delle stime: se al minimo e al massimo l'esito cambia,
 * non si può dire ✓, ↓ o ↑ → `incerto`.
 */
export function esitoConStime(
  voci: ConStima[],
  valore: number,
  k: ChiaveHome,
  ob: ObiettivoNutriente,
  unita: string,
  passato: boolean,
): (Esito & { incerto: boolean }) | null {
  const e = esitoObiettivo(valore, ob, unita, passato);
  if (!e || !voci.some((v) => v.stima)) return e && { ...e, incerto: false };
  const { min, max } = estremi(voci, k);
  const a = esitoObiettivo(min, ob, unita, passato)!;
  const b = esitoObiettivo(max, ob, unita, passato)!;
  return a.ok === b.ok ? { ...e, incerto: false } : { ...e, incerto: true, testo: 'dipende dalla stima' };
}
