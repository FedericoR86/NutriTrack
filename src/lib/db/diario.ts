import type { Alimento } from '../foods/types';
import { IMPOSTAZIONI_INIZIALI, type Impostazioni, type NutriDB, type Pasto, type Voce } from './db';

/** Voci di un giorno, nell'ordine di inserimento. */
export function vociDelGiorno(db: NutriDB, giorno: string): Promise<Voce[]> {
  return db.voci.where('giorno').equals(giorno).sortBy('id');
}

const arrotonda1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Salva una nuova voce copiando i nutrienti (e la densità) dell'alimento.
 * Con `ml` la voce è in millilitri: i grammi si ricalcolano dalla densità della fonte.
 */
export async function aggiungiVoce(
  db: NutriDB,
  dati: {
    giorno: string;
    pasto: Pasto;
    alimento: Alimento;
    grammi: number;
    ml?: number | null;
    stimato: boolean;
    testoOriginale: string;
  },
): Promise<number> {
  let grammi = dati.grammi;
  let ml: number | null = null;
  let gPerMl: number | null = null;
  if (dati.ml != null) {
    if (!(dati.ml > 0)) throw new Error('I millilitri devono essere maggiori di zero');
    if (!dati.alimento.densita) throw new Error(`${dati.alimento.nome}: la fonte non dà una misura in ml`);
    ml = dati.ml;
    gPerMl = dati.alimento.densita.gPerMl;
    grammi = arrotonda1(ml * gPerMl);
  }
  if (!(grammi > 0)) throw new Error('I grammi devono essere maggiori di zero');
  return db.voci.add({
    giorno: dati.giorno,
    pasto: dati.pasto,
    alimentoId: dati.alimento.id,
    nome: dati.alimento.nome,
    grammi,
    ml,
    gPerMl,
    stimato: dati.stimato,
    per100g: { ...dati.alimento.per100g },
    fonte:
      dati.alimento.fonte.nome === 'Stima da ricetta'
        ? `Stima da ricetta (${dati.alimento.fonte.tipo}): ${dati.alimento.fonte.ingredienti.map((i) => `${i.id} ${i.grammi} g`).join(', ')}; valori ingredienti USDA`
        : `${dati.alimento.fonte.nome} ${dati.alimento.fonte.fdcId}`,
    testoOriginale: dati.testoOriginale,
    creatoIl: new Date().toISOString(),
  });
}

/**
 * Cambia la quantità nell'unità della voce: millilitri per le voci in ml, altrimenti grammi.
 * Una quantità scritta dall'utente non è più una stima.
 */
export async function modificaQuantita(db: NutriDB, id: number, valore: number): Promise<void> {
  if (!(valore > 0)) throw new Error('La quantità deve essere maggiore di zero');
  const voce = await db.voci.get(id);
  if (!voce) throw new Error(`Voce ${id} non trovata`);
  if (voce.ml != null && voce.gPerMl) {
    await db.voci.update(id, { ml: valore, grammi: arrotonda1(valore * voce.gPerMl), stimato: false });
  } else {
    await db.voci.update(id, { grammi: valore, stimato: false });
  }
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
