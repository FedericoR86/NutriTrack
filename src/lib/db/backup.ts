import { IMPOSTAZIONI_INIZIALI, type Impostazioni, type NutriDB, type Voce } from './db';

export const FORMATO = 1;

export interface Backup {
  app: 'NutriTrack';
  formato: number;
  esportatoIl: string;
  voci: Voce[];
  impostazioni: Impostazioni | null;
}

export async function creaBackup(db: NutriDB): Promise<Backup> {
  return {
    app: 'NutriTrack',
    formato: FORMATO,
    esportatoIl: new Date().toISOString(),
    voci: await db.voci.orderBy('id').toArray(),
    impostazioni: (await db.impostazioni.get('utente')) ?? null,
  };
}

const PASTI = ['colazione', 'pranzo', 'cena', 'spuntini'];
const NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'zuccheri', 'grassi', 'fibra', 'sodio'];
const numOrNull = (x: unknown) => x === null || (typeof x === 'number' && Number.isFinite(x));

/** Controlla un file importato. Restituisce l'elenco dei problemi (vuoto = valido). */
export function validaBackup(dati: unknown): string[] {
  const errori: string[] = [];
  if (typeof dati !== 'object' || dati === null) return ['Il file non contiene un backup NutriTrack'];
  const b = dati as Partial<Backup>;
  if (b.app !== 'NutriTrack') errori.push('Il file non è un backup NutriTrack');
  if (b.formato !== FORMATO) errori.push(`Formato ${String(b.formato)} non supportato (atteso ${FORMATO})`);
  if (!Array.isArray(b.voci)) return [...errori, 'Elenco delle voci mancante'];

  b.voci.forEach((v, i) => {
    const r = `Voce ${i + 1}`;
    if (typeof v !== 'object' || v === null) return errori.push(`${r}: non valida`);
    if (typeof v.giorno !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.giorno)) errori.push(`${r}: giorno non valido`);
    if (!PASTI.includes(v.pasto)) errori.push(`${r}: pasto non valido`);
    if (typeof v.alimentoId !== 'string' || typeof v.nome !== 'string') errori.push(`${r}: alimento non valido`);
    if (typeof v.grammi !== 'number' || !(v.grammi > 0)) errori.push(`${r}: grammi non validi`);
    if (typeof v.per100g !== 'object' || v.per100g === null || !NUTRIENTI.every((k) => numOrNull((v.per100g as never)[k]))) {
      errori.push(`${r}: valori nutrizionali non validi`);
    }
  });
  return errori;
}

/** Sostituisce TUTTO il diario con il contenuto del backup (dopo la conferma dell'utente). */
export async function ripristinaBackup(db: NutriDB, backup: Backup): Promise<void> {
  const errori = validaBackup(backup);
  if (errori.length > 0) throw new Error(errori.join('\n'));
  await db.transaction('rw', db.voci, db.impostazioni, async () => {
    await db.voci.clear();
    await db.voci.bulkAdd(backup.voci);
    await db.impostazioni.clear();
    await db.impostazioni.put(backup.impostazioni ?? structuredClone(IMPOSTAZIONI_INIZIALI));
  });
}
