import { ALIMENTI } from '../foods';
import { IMPOSTAZIONI_INIZIALI, type Bevuta, type Impostazioni, type NutriDB, type Prodotto, type Voce } from './db';
import { convertiVoceVersione1 } from './migrazione';

/**
 * 2 = grammi e millilitri separati; 3 = anche "I miei prodotti" (codice a barre); 4 = anche l'acqua bevuta.
 * I file dei formati precedenti si importano ancora: prodotti e acqua già sul telefono restano.
 */
export const FORMATO = 4;
const FORMATI_LEGGIBILI = [1, 2, 3, 4];

export interface Backup {
  app: 'NutriTrack';
  formato: number;
  esportatoIl: string;
  voci: Voce[];
  impostazioni: Impostazioni | null;
  /** dal formato 3 */
  prodotti?: Prodotto[];
  /** dal formato 4 */
  acqua?: Bevuta[];
}

export async function creaBackup(db: NutriDB): Promise<Backup> {
  return {
    app: 'NutriTrack',
    formato: FORMATO,
    esportatoIl: new Date().toISOString(),
    voci: await db.voci.orderBy('id').toArray(),
    impostazioni: (await db.impostazioni.get('utente')) ?? null,
    prodotti: await db.prodotti.toArray(),
    acqua: await db.acqua.orderBy('id').toArray(),
  };
}

const PASTI = ['colazione', 'pranzo', 'cena', 'spuntini', 'extra'];
const NUTRIENTI = ['kcal', 'proteine', 'carboidrati', 'zuccheri', 'grassi', 'fibra', 'sodio'];
const numOrNull = (x: unknown) => x === null || (typeof x === 'number' && Number.isFinite(x));
const positivoOAssente = (x: unknown) => x === undefined || x === null || (typeof x === 'number' && x > 0);

/** Controlla un file importato. Restituisce l'elenco dei problemi (vuoto = valido). */
export function validaBackup(dati: unknown): string[] {
  const errori: string[] = [];
  if (typeof dati !== 'object' || dati === null) return ['Il file non contiene un backup NutriTrack'];
  const b = dati as Partial<Backup>;
  if (b.app !== 'NutriTrack') errori.push('Il file non è un backup NutriTrack');
  if (!FORMATI_LEGGIBILI.includes(b.formato as number)) {
    errori.push(`Formato ${String(b.formato)} non supportato (atteso ${FORMATI_LEGGIBILI.join(' o ')})`);
  }
  if (!Array.isArray(b.voci)) return [...errori, 'Elenco delle voci mancante'];

  b.voci.forEach((v, i) => {
    const r = `Voce ${i + 1}`;
    if (typeof v !== 'object' || v === null) return errori.push(`${r}: non valida`);
    if (typeof v.giorno !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.giorno)) errori.push(`${r}: giorno non valido`);
    if (!PASTI.includes(v.pasto)) errori.push(`${r}: pasto non valido`);
    if (typeof v.alimentoId !== 'string' || typeof v.nome !== 'string') errori.push(`${r}: alimento non valido`);
    if (typeof v.grammi !== 'number' || !(v.grammi > 0)) errori.push(`${r}: grammi non validi`);
    if (!positivoOAssente(v.ml) || !positivoOAssente(v.gPerMl) || (v.ml != null && !v.gPerMl)) {
      errori.push(`${r}: millilitri non validi`);
    }
    if (typeof v.per100g !== 'object' || v.per100g === null || !NUTRIENTI.every((k) => numOrNull((v.per100g as never)[k]))) {
      errori.push(`${r}: valori nutrizionali non validi`);
    }
    if (v.stima != null) {
      const s = v.stima as Partial<NonNullable<Voce['stima']>>;
      const valori = (o: unknown) => typeof o === 'object' && o !== null && Object.values(o).every((x) => typeof x === 'number' && x >= 0);
      if (s.tipo !== 'sushi' || !Array.isArray(s.pezzi) || typeof s.soia !== 'boolean' || !valori(s.min) || !valori(s.max)) {
        errori.push(`${r}: stima non valida`);
      }
    }
  });

  if (b.prodotti !== undefined) {
    if (!Array.isArray(b.prodotti)) errori.push('Elenco dei prodotti non valido');
    else
      b.prodotti.forEach((p, i) => {
        const r = `Prodotto ${i + 1}`;
        if (typeof p !== 'object' || p === null || typeof p.id !== 'string' || !p.id.startsWith('off-') || typeof p.nome !== 'string') {
          return errori.push(`${r}: non valido`);
        }
        if (p.fonte?.nome !== 'Open Food Facts') errori.push(`${r}: fonte non valida`);
        if (typeof p.per100g !== 'object' || p.per100g === null || !NUTRIENTI.every((k) => numOrNull((p.per100g as never)[k]))) {
          errori.push(`${r}: valori nutrizionali non validi`);
        }
      });
  }

  if (b.acqua !== undefined) {
    if (!Array.isArray(b.acqua)) errori.push("Elenco dell'acqua non valido");
    else
      b.acqua.forEach((a, i) => {
        if (
          typeof a !== 'object' || a === null ||
          typeof a.giorno !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.giorno) ||
          typeof a.ml !== 'number' || !(a.ml > 0)
        ) {
          errori.push(`Acqua ${i + 1}: non valida`);
        }
      });
  }
  return errori;
}

/** Sostituisce TUTTO il diario con il contenuto del backup (dopo la conferma dell'utente). */
export async function ripristinaBackup(db: NutriDB, backup: Backup): Promise<void> {
  const errori = validaBackup(backup);
  if (errori.length > 0) throw new Error(errori.join('\n'));
  const voci = backup.formato === 1 ? backup.voci.map((v) => convertiVoceVersione1(v, ALIMENTI)) : backup.voci;
  await db.transaction('rw', [db.voci, db.impostazioni, db.prodotti, db.acqua], async () => {
    await db.voci.clear();
    await db.voci.bulkAdd(voci);
    await db.impostazioni.clear();
    await db.impostazioni.put(backup.impostazioni ?? structuredClone(IMPOSTAZIONI_INIZIALI));
    // i backup vecchi non hanno i prodotti: quelli sul telefono restano
    if (backup.prodotti) {
      await db.prodotti.clear();
      await db.prodotti.bulkPut(backup.prodotti);
    }
    if (backup.acqua) {
      await db.acqua.clear();
      await db.acqua.bulkAdd(backup.acqua);
    }
  });
}
