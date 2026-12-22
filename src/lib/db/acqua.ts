import type { Bevuta, NutriDB } from './db';

/** Un tocco su "Bevuto". */
export async function aggiungiAcqua(db: NutriDB, giorno: string, ml: number): Promise<number> {
  if (!(ml > 0 && ml <= 5000)) throw new Error('Quantità d\'acqua non valida');
  return db.acqua.add({ giorno, ml, creatoIl: new Date().toISOString() });
}

/** Toglie l'ultima aggiunta del giorno (si può ripetere finché ce ne sono). */
export async function annullaUltimaAcqua(db: NutriDB, giorno: string): Promise<Bevuta | null> {
  const ultima = (await db.acqua.where('giorno').equals(giorno).sortBy('id')).at(-1);
  if (!ultima?.id) return null;
  await db.acqua.delete(ultima.id);
  return ultima;
}

export function acquaDelGiorno(db: NutriDB, giorno: string): Promise<Bevuta[]> {
  return db.acqua.where('giorno').equals(giorno).sortBy('id');
}
