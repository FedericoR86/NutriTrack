import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import { NutriDB } from '../src/lib/db/db';
import {
  aggiungiVoce,
  eliminaVoce,
  leggiImpostazioni,
  modificaQuantita,
  pastoPerOra,
  salvaImpostazioni,
  spostaVoce,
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
    expect(v!.per100g.proteine).toBe(pollo.per100g.proteine);
    expect(v!.per100g.proteine).not.toBe(999);
  });

  it('modifica i grammi (non più stimati) ed elimina', async () => {
    const id = await aggiungiVoce(db, { ...base, alimento: banana, grammi: 118, stimato: true });
    await modificaQuantita(db, id, 130);
    expect((await vociDelGiorno(db, base.giorno))[0]).toMatchObject({ grammi: 130, stimato: false });
    await eliminaVoce(db, id);
    expect(await vociDelGiorno(db, base.giorno)).toHaveLength(0);
  });

  it('rifiuta grammi zero o negativi', async () => {
    await expect(aggiungiVoce(db, { ...base, alimento: banana, grammi: 0 })).rejects.toThrow();
    const id = await aggiungiVoce(db, { ...base, alimento: banana, grammi: 10 });
    await expect(modificaQuantita(db, id, -5)).rejects.toThrow();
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

describe('grammi e millilitri', () => {
  const latte = ALIMENTI.find((a) => a.id === 'latte-parz-scremato')!;

  it('una voce in ml salva i ml, la densità e i grammi calcolati', async () => {
    const id = await aggiungiVoce(db, { ...base, alimento: latte, grammi: 0, ml: 200 });
    expect(await db.voci.get(id)).toMatchObject({ ml: 200, gPerMl: 1.031, grammi: 206.2 });
  });

  it('modificare una voce in ml cambia i ml e ricalcola i grammi', async () => {
    const id = await aggiungiVoce(db, { ...base, alimento: latte, grammi: 0, ml: 200 });
    await modificaQuantita(db, id, 300);
    expect(await db.voci.get(id)).toMatchObject({ ml: 300, grammi: 309.3, stimato: false });
  });

  it('le voci in grammi restano in grammi', async () => {
    const id = await aggiungiVoce(db, { ...base, alimento: latte, grammi: 250 });
    await modificaQuantita(db, id, 100);
    expect(await db.voci.get(id)).toMatchObject({ ml: null, grammi: 100 });
  });

  it('rifiuta i ml per un alimento senza misura in volume', async () => {
    await expect(aggiungiVoce(db, { ...base, alimento: pollo, grammi: 0, ml: 100 })).rejects.toThrow('ml');
  });
});

describe('dati della versione 1 (ml contati come grammi)', () => {
  const vecchie = [
    // "200 ml latte": salvata come 200 g stimati → va convertita
    { giorno: '2026-12-18', pasto: 'colazione', alimentoId: 'latte-parz-scremato', nome: 'Latte', grammi: 200, stimato: true, testoOriginale: '200 ml latte, 1 banana' },
    // banana a pezzo, stessa frase: non è un liquido, resta com'è
    { giorno: '2026-12-18', pasto: 'colazione', alimentoId: 'banana', nome: 'Banana', grammi: 118, stimato: true, testoOriginale: '200 ml latte, 1 banana' },
    // olio da cucchiaio: stimato ma non da ml, resta in grammi
    { giorno: '2026-12-18', pasto: 'pranzo', alimentoId: 'olio-oliva', nome: 'Olio', grammi: 12, stimato: true, testoOriginale: '1 cucchiaio olio, 200 ml latte' },
    // latte corretto a mano (non più stimato): i grammi sono dell'utente, resta com'è
    { giorno: '2026-12-18', pasto: 'cena', alimentoId: 'latte-parz-scremato', nome: 'Latte', grammi: 250, stimato: false, testoOriginale: '200 ml latte' },
  ].map((v) => ({ ...v, per100g: latteOBanana(v.alimentoId), fonte: 'USDA', creatoIl: '2026-12-18T08:00:00Z' }));

  function latteOBanana(id: string) {
    return { ...ALIMENTI.find((a) => a.id === id)!.per100g };
  }

  function controlla(voci: { ml?: number | null; grammi: number; stimato: boolean }[]) {
    expect(voci[0]).toMatchObject({ ml: 200, gPerMl: 1.031, grammi: 206.2, stimato: false });
    expect(voci[1]).toMatchObject({ ml: null, grammi: 118, stimato: true });
    expect(voci[2]).toMatchObject({ ml: null, grammi: 12, stimato: true });
    expect(voci[3]).toMatchObject({ ml: null, grammi: 250, stimato: false });
  }

  it('aprendo un diario della versione 1 le voci in ml vengono convertite', async () => {
    const nome = `test-${n++}`;
    const v1 = new Dexie(nome);
    v1.version(1).stores({ voci: '++id, giorno, [giorno+pasto]', impostazioni: 'id' });
    await v1.table('voci').bulkAdd(vecchie);
    v1.close();

    const nuovo = new NutriDB(nome);
    controlla(await nuovo.voci.orderBy('id').toArray());
    await nuovo.delete();
  });

  it('un file esportato con la versione 1 si importa e viene convertito', async () => {
    const file = { app: 'NutriTrack', formato: 1, esportatoIl: '2026-12-19T10:00:00Z', impostazioni: null, voci: vecchie };
    expect(validaBackup(file)).toEqual([]);
    await ripristinaBackup(db, file as never);
    controlla(await db.voci.orderBy('id').toArray());
  });
});

describe('spostare una voce', () => {
  it('cambia solo il pasto, i grammi e i valori restano', async () => {
    const id = await aggiungiVoce(db, { ...base, pasto: 'spuntini', alimento: banana, grammi: 118 });
    const prima = (await vociDelGiorno(db, base.giorno))[0]!;
    await spostaVoce(db, id, 'cena');
    const dopo = (await vociDelGiorno(db, base.giorno))[0]!;
    expect(dopo).toEqual({ ...prima, pasto: 'cena' });
    await expect(spostaVoce(db, 9999, 'cena')).rejects.toThrow();
  });
});

describe('esporta e importa', () => {
  it('un backup esportato e reimportato ridà lo stesso diario', async () => {
    await aggiungiVoce(db, { ...base, alimento: pollo, grammi: 150 });
    await aggiungiVoce(db, { ...base, alimento: banana, grammi: 118, stimato: true });
    await aggiungiVoce(db, { ...base, pasto: 'extra', alimento: banana, grammi: 30 });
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
