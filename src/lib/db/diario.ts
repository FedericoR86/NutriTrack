import type { Alimento } from '../foods/types';
import { IMPOSTAZIONI_INIZIALI, type Impostazioni, type NutriDB, type Pasto, type Voce } from './db';

/** Voci di un giorno, nell'ordine di inserimento. */
export function vociDelGiorno(db: NutriDB, giorno: string): Promise<Voce[]> {
  return db.voci.where('giorno').equals(giorno).sortBy('id');
}

/** Salva una nuova voce copiando i nutrienti dell'alimento. */
export async function aggiungiVoce(
  db: NutriDB,
  dati: { giorno: string; pasto: Pasto; alimento: Alimento; grammi: number; stimato: boolean; testoOriginale: string },
): Promise<number> {
  if (!(dati.grammi > 0)) throw new Error('I grammi devono essere maggiori di zero');
  return db.voci.add({
    giorno: dati.giorno,
    pasto: dati.pasto,
    alimentoId: dati.alimento.id,
    nome: dati.alimento.nome,
    grammi: dati.grammi,
    stimato: dati.stimato,
    per100g: { ...dati.alimento.per100g },
    fonte: `${dati.alimento.fonte.nome} ${dati.alimento.fonte.fdcId}`,
    testoOriginale: dati.testoOriginale,
    creatoIl: new Date().toISOString(),
  });
}

/** Cambia i grammi: un peso scritto dall'utente non è più una stima. */
export async function modificaGrammi(db: NutriDB, id: number, grammi: number): Promise<void> {
  if (!(grammi > 0)) throw new Error('I grammi devono essere maggiori di zero');
  const n = await db.voci.update(id, { grammi, stimato: false });
  if (n === 0) throw new Error(`Voce ${id} non trovata`);
}

export function eliminaVoce(db: NutriDB, id: number): Promise<void> {
  return db.voci.delete(id);
}

export async function leggiImpostazioni(db: NutriDB): Promise<Impostazioni> {
  const salvate = await db.impostazioni.get('utente');
  if (!salvate) return structuredClone(IMPOSTAZIONI_INIZIALI);
  // nuovi nutrienti aggiunti in futuro prendono il valore iniziale
  return { ...structuredClone(IMPOSTAZIONI_INIZIALI), ...salvate, obiettivi: { ...IMPOSTAZIONI_INIZIALI.obiettivi, ...salvate.obiettivi } };
}

export async function salvaImpostazioni(db: NutriDB, imp: Impostazioni): Promise<void> {
  await db.impostazioni.put(structuredClone({ ...imp, id: 'utente' }));
}

/** Pasto proposto in base all'ora: l'utente può sempre cambiarlo. */
export function pastoPerOra(ora: number): Pasto {
  if (ora >= 5 && ora < 11) return 'colazione';
  if (ora >= 11 && ora < 15) return 'pranzo';
  if (ora >= 15 && ora < 19) return 'spuntini';
  return 'cena';
}
