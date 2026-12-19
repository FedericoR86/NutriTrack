import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import { NutriDB } from '../src/lib/db/db';
import {
  aggiungiVoce,
  eliminaVoce,
  leggiImpostazioni,
  modificaGrammi,
  pastoPerOra,
  salvaImpostazioni,
  vociDelGiorno,
} from '../src/lib/db/diario';
import { creaBackup, ripristinaBackup, validaBackup } from '../src/lib/db/backup';

const banana = ALIMENTI.find((a) => a.id === 'banana')!;
const pollo = ALIMENTI.find((a) => a.id === 'petto-pollo-crudo')!;

let db: NutriDB;
let n = 0;
beforeEach(() => {
  db = new NutriDB(`test-${n++}`);
});
afterEach(async () => {
  await db.delete();
});

const base = { giorno: '2026-12-19', pasto: 'pranzo' as const, stimato: false, testoOriginale: 'prova' };

describe('diario in IndexedDB', () => {
  it('aggiunge e rilegge le voci del giorno giusto', async () => {
    await aggiungiVoce(db, { ...base, alimento: pollo, grammi: 150 });
    await aggiungiVoce(db, { ...base, giorno: '2026-12-20', alimento: banana, grammi: 118 });
    const oggi = await vociDelGiorno(db, '2026-12-19');
    expect(oggi).toHaveLength(1);
    expect(oggi[0]).toMatchObject({ alimentoId: 'petto-pollo-crudo', grammi: 150, pasto: 'pranzo' });
  });

  it('copia i nutrienti: cambiare l\'oggetto alimento dopo non cambia la voce salvata', async () => {
    const copia = structuredClone(pollo);
    await aggiungiVoce(db, { ...base, alimento: copia, grammi: 100 });
    copia.per100g.proteine = 999;
    const [v] = await vociDelGiorno(db, '2026-12-19');
    expect(v!.per100g.proteine).toBe(22.5);
  });

  it('modifica i grammi (non più stimati) ed elimina', async () => {
    const id = await aggiungiVoce(db, { ...base, alimento: banana, grammi: 118, stimato: true });
    await modificaGrammi(db, id, 130);
    expect((await vociDelGiorno(db, base.giorno))[0]).toMatchObject({ grammi: 130, stimato: false });
    await eliminaVoce(db, id);
    expect(await vociDelGiorno(db, base.giorno)).toHaveLength(0);
  });

  it('rifiuta grammi zero o negativi', async () => {
    await expect(aggiungiVoce(db, { ...base, alimento: banana, grammi: 0 })).rejects.toThrow();
    const id = await aggiungiVoce(db, { ...base, alimento: banana, grammi: 10 });
    await expect(modificaGrammi(db, id, -5)).rejects.toThrow();
  });

  it('impostazioni: valori iniziali, poi quelle salvate', async () => {
    const imp = await leggiImpostazioni(db);
    expect(imp.principale).toBe('proteine');
    imp.principale = 'kcal';
    imp.obiettivi.fibra = { tipo: 'min', valore: 30, inHome: true };
    await salvaImpostazioni(db, imp);
    const di_nuovo = await leggiImpostazioni(db);
    expect(di_nuovo.principale).toBe('kcal');
    expect(di_nuovo.obiettivi.fibra).toEqual({ tipo: 'min', valore: 30, inHome: true });
  });
});

describe('esporta e importa', () => {
  it('un backup esportato e reimportato ridà lo stesso diario', async () => {
    await aggiungiVoce(db, { ...base, alimento: pollo, grammi: 150 });
    await aggiungiVoce(db, { ...base, alimento: banana, grammi: 118, stimato: true });
    const imp = await leggiImpostazioni(db);
    imp.principale = 'fibra';
    await salvaImpostazioni(db, imp);

    const backup = JSON.parse(JSON.stringify(await creaBackup(db)));
    expect(validaBackup(backup)).toEqual([]);

    const altro = new NutriDB(`test-${n++}`);
    await aggiungiVoce(altro, { ...base, alimento: banana, grammi: 1 }); // verrà sostituita
    await ripristinaBackup(altro, backup);
    expect(await vociDelGiorno(altro, base.giorno)).toEqual(await vociDelGiorno(db, base.giorno));
    expect((await leggiImpostazioni(altro)).principale).toBe('fibra');
    await altro.delete();
  });

  it('rifiuta file non validi senza toccare il diario', async () => {
    await aggiungiVoce(db, { ...base, alimento: pollo, grammi: 150 });
    expect(validaBackup({ ciao: 1 })).not.toEqual([]);
    const rotto = { app: 'NutriTrack', formato: 1, esportatoIl: '', impostazioni: null, voci: [{ giorno: 'ieri', grammi: -1 }] };
    expect(validaBackup(rotto).length).toBeGreaterThan(0);
    await expect(ripristinaBackup(db, rotto as never)).rejects.toThrow();
    expect(await vociDelGiorno(db, base.giorno)).toHaveLength(1);
  });
});

describe('pastoPerOra', () => {
  it('propone il pasto in base all\'ora', () => {
    expect(pastoPerOra(8)).toBe('colazione');
    expect(pastoPerOra(13)).toBe('pranzo');
    expect(pastoPerOra(17)).toBe('spuntini');
    expect(pastoPerOra(21)).toBe('cena');
    expect(pastoPerOra(2)).toBe('cena');
  });
});
