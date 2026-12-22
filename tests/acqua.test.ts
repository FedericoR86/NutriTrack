import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { acquaDelGiorno, aggiungiAcqua, annullaUltimaAcqua } from '../src/lib/db/acqua';
import { creaBackup, ripristinaBackup, validaBackup } from '../src/lib/db/backup';
import { IMPOSTAZIONI_INIZIALI, NutriDB } from '../src/lib/db/db';
import { leggiImpostazioni } from '../src/lib/db/diario';

const nuovoDb = () => new NutriDB(`acqua-${Math.random()}`);
const totale = async (db: NutriDB, g: string) => (await acquaDelGiorno(db, g)).reduce((s, b) => s + b.ml, 0);

describe('acqua', () => {
  it('un tocco aggiunge, Annulla toglie l\'ultima, poi la precedente', async () => {
    const db = nuovoDb();
    await aggiungiAcqua(db, '2026-12-22', 200);
    await aggiungiAcqua(db, '2026-12-22', 500);
    await aggiungiAcqua(db, '2026-12-21', 200);
    expect(await totale(db, '2026-12-22')).toBe(700);
    expect((await annullaUltimaAcqua(db, '2026-12-22'))?.ml).toBe(500);
    expect((await annullaUltimaAcqua(db, '2026-12-22'))?.ml).toBe(200);
    expect(await annullaUltimaAcqua(db, '2026-12-22')).toBeNull();
    // gli altri giorni non si toccano
    expect(await totale(db, '2026-12-21')).toBe(200);
  });

  it('rifiuta quantità senza senso', async () => {
    const db = nuovoDb();
    await expect(aggiungiAcqua(db, '2026-12-22', 0)).rejects.toThrow();
    await expect(aggiungiAcqua(db, '2026-12-22', -200)).rejects.toThrow();
  });

  it('impostazioni salvate prima dell\'acqua prendono i valori di partenza', async () => {
    const db = nuovoDb();
    const vecchie = structuredClone(IMPOSTAZIONI_INIZIALI) as Partial<typeof IMPOSTAZIONI_INIZIALI>;
    delete vecchie.acqua;
    await db.impostazioni.put(vecchie as typeof IMPOSTAZIONI_INIZIALI);
    expect((await leggiImpostazioni(db)).acqua).toEqual({ inHome: true, obiettivoMl: 2000, bicchiereMl: 200 });
  });

  it('l\'acqua finisce nel backup; un backup vecchio non la cancella', async () => {
    const db = nuovoDb();
    await aggiungiAcqua(db, '2026-12-22', 200);
    const backup = JSON.parse(JSON.stringify(await creaBackup(db)));
    expect(backup.formato).toBe(4);
    expect(backup.acqua).toHaveLength(1);
    expect(validaBackup(backup)).toEqual([]);
    expect(validaBackup({ ...backup, acqua: [{ giorno: 'ieri', ml: 200 }] })).toContain('Acqua 1: non valida');

    const altro = nuovoDb();
    await ripristinaBackup(altro, backup);
    expect(await totale(altro, '2026-12-22')).toBe(200);
    await ripristinaBackup(altro, { ...backup, formato: 3, acqua: undefined });
    expect(await totale(altro, '2026-12-22')).toBe(200);
  });
});
