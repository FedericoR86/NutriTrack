/**
 * Lettura di un prodotto confezionato da Open Food Facts con il codice a barre.
 * Si invia SOLO il numero del codice; nessun dato dell'utente.
 * Regola del piano: un valore che manca resta null ("sconosciuto"), mai zero.
 */
import type { Alimento, FonteOff, Nutrienti } from './types';

export const API_OFF = 'https://world.openfoodfacts.org/api/v2/product/';
const CAMPI = 'code,product_name,product_name_it,brands,quantity,product_quantity_unit,nutrition_data_per,image_front_small_url,nutriments';

/** Dati letti da Open Food Facts, da far controllare all'utente prima del salvataggio. */
export interface ProdottoLetto {
  codice: string;
  nome: string;
  marca: string;
  quantita: string;
  immagine: string | null;
  url: string;
  per100ml: boolean;
  per100g: Nutrienti;
}

export type EsitoRicerca =
  | { tipo: 'trovato'; prodotto: ProdottoLetto }
  | { tipo: 'non-trovato' }
  | { tipo: 'senza-valori'; prodotto: ProdottoLetto }
  | { tipo: 'errore'; messaggio: string };

/** Toglie spazi e trattini; un codice a barre valido ha da 8 a 14 cifre. */
export function pulisciCodice(testo: string): string | null {
  const c = testo.replace(/[\s-]/g, '');
  return /^\d{8,14}$/.test(c) ? c : null;
}

const num = (x: unknown): number | null => {
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : x;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
};
const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);

/** Converte la risposta di Open Food Facts nei nostri campi. Esportata per i test. */
export function leggiRisposta(dati: unknown, codice: string): EsitoRicerca {
  const d = dati as { status?: number; product?: Record<string, unknown> } | null;
  if (!d || d.status !== 1 || !d.product) return { tipo: 'non-trovato' };
  const p = d.product;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;

  // kcal dell'etichetta; se c'è solo l'energia in kJ: 1 kcal = 4,184 kJ (Reg. UE 1169/2011)
  const kj = num(n['energy-kj_100g']);
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184);
  // sulle etichette europee c'è il sale: sodio (mg) = sale (g) / 2,5 × 1000
  const sale = num(n['salt_100g']);
  const sodioG = num(n['sodium_100g']);
  const sodio = sale !== null ? sale * 400 : sodioG === null ? null : sodioG * 1000;

  const per100g: Nutrienti = {
    kcal: kcal === null ? null : Math.round(kcal),
    proteine: r2(num(n['proteins_100g'])),
    // le etichette europee danno i carboidrati SENZA fibra, come il resto dell'app
    carboidrati: r2(num(n['carbohydrates_100g'])),
    zuccheri: r2(num(n['sugars_100g'])),
    grassi: r2(num(n['fat_100g'])),
    fibra: r2(num(n['fiber_100g'])),
    sodio: sodio === null ? null : Math.round(sodio),
  };

  const quantita = typeof p.quantity === 'string' ? p.quantity.trim() : '';
  const per100ml =
    p.nutrition_data_per === '100ml' ||
    p.product_quantity_unit === 'ml' ||
    /\d\s*(ml|cl|l)\b/i.test(quantita);
  const testo = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const prodotto: ProdottoLetto = {
    codice,
    nome: testo(p.product_name_it) || testo(p.product_name) || `Prodotto ${codice}`,
    marca: testo(p.brands).split(',')[0]!.trim(),
    quantita,
    immagine: testo(p.image_front_small_url).startsWith('https://') ? testo(p.image_front_small_url) : null,
    url: `https://world.openfoodfacts.org/product/${codice}`,
    per100ml,
    per100g,
  };
  return per100g.kcal === null ? { tipo: 'senza-valori', prodotto } : { tipo: 'trovato', prodotto };
}

/** Cerca il codice su Open Food Facts. Serve internet. */
export async function cercaCodice(codice: string, fetchFn: typeof fetch = fetch): Promise<EsitoRicerca> {
  let risposta: Response;
  try {
    risposta = await fetchFn(`${API_OFF}${codice}?fields=${CAMPI}&lc=it`, { headers: { Accept: 'application/json' } });
  } catch {
    return { tipo: 'errore', messaggio: 'Nessuna connessione: per cercare un prodotto nuovo serve internet.' };
  }
  if (risposta.status === 404) return { tipo: 'non-trovato' };
  if (!risposta.ok) return { tipo: 'errore', messaggio: `Open Food Facts non risponde (errore ${risposta.status}). Riprova più tardi.` };
  try {
    return leggiRisposta(await risposta.json(), codice);
  } catch {
    return { tipo: 'errore', messaggio: 'Risposta di Open Food Facts non leggibile. Riprova più tardi.' };
  }
}

/** Crea l'alimento da salvare in "I miei prodotti", con i valori controllati dall'utente. */
export function creaProdotto(letto: ProdottoLetto, per100g: Nutrienti, adesso = new Date()): Alimento & { fonte: FonteOff } {
  const modificato = (Object.keys(per100g) as (keyof Nutrienti)[]).some((k) => per100g[k] !== letto.per100g[k]);
  const nome = letto.marca ? `${letto.nome} (${letto.marca})` : letto.nome;
  return {
    id: `off-${letto.codice}`,
    nome,
    sinonimi: [letto.nome.toLowerCase(), ...(letto.marca ? [`${letto.marca} ${letto.nome}`.toLowerCase()] : [])],
    stato: 'pronto',
    base: null,
    per100g: { ...per100g },
    porzioni: [],
    cucchiai: null,
    // valori per 100 ml: con 1 ml = 1 g i ml scritti danno esattamente i valori dell'etichetta
    densita: letto.per100ml ? { gPerMl: 1, descrizioneFonte: 'valori di etichetta per 100 ml' } : null,
    fonte: {
      nome: 'Open Food Facts',
      codice: letto.codice,
      marca: letto.marca,
      url: letto.url,
      per100ml: letto.per100ml,
      modificato,
      salvatoIl: adesso.toISOString(),
    },
  };
}
