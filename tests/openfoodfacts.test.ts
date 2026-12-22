import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FORMATO, creaBackup, ripristinaBackup, validaBackup } from '../src/lib/db/backup';
import { NutriDB } from '../src/lib/db/db';
import { aggiungiVoce } from '../src/lib/db/diario';
import { cercaCodice, creaProdotto, leggiRisposta, pulisciCodice } from '../src/lib/foods/openfoodfacts';
import { analizza } from '../src/lib/parser/parse';
import { ALIMENTI } from '../src/lib/foods';

// Risposta reale di Open Food Facts (prodotto 3017620422003), ridotta ai campi richiesti dall'app
const NUTELLA = {
  status: 1,
  product: {
    code: '3017620422003',
    product_name: 'Nutella',
    product_name_it: 'Nutella',
    brands: 'Ferrero, Nutella',
    quantity: '400 g e',
    product_quantity_unit: 'g',
    nutrition_data_per: '100g',
    image_front_small_url: 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_en.879.200.jpg',
    nutriments: {
      'energy-kcal_100g': 539,
      'energy-kj_100g': 2252,
      proteins_100g: 6.3,
      carbohydrates_100g: 57.5,
      sugars_100g: 56.3,
      fat_100g: 30.9,
      fiber_100g: 0,
      salt_100g: 0.107,
      sodium_100g: 0.0428,
    },
  },
};

describe('Open Food Facts', () => {
  it('pulisce il codice: solo da 8 a 14 cifre', () => {
    expect(pulisciCodice(' 3017 6204-22003 ')).toBe('3017620422003');
    expect(pulisciCodice('12345')).toBeNull();
    expect(pulisciCodice('30176204220ab')).toBeNull();
  });

  it('legge i valori per 100 g dell\'etichetta; sodio dal sale (sale / 2,5)', () => {
    const e = leggiRisposta(NUTELLA, '3017620422003');
    expect(e.tipo).toBe('trovato');
    if (e.tipo !== 'trovato') return;
    expect(e.prodotto.nome).toBe('Nutella');
    expect(e.prodotto.marca).toBe('Ferrero');
    expect(e.prodotto.per100ml).toBe(false);
    expect(e.prodotto.per100g).toEqual({ kcal: 539, proteine: 6.3, carboidrati: 57.5, zuccheri: 56.3, grassi: 30.9, fibra: 0, sodio: 43 });
  });

  it('un valore che manca resta sconosciuto, mai zero; senza kcal non si salva da solo', () => {
    const e = leggiRisposta({ status: 1, product: { product_name: 'X', nutriments: { proteins_100g: 3 } } }, '12345678');
    expect(e.tipo).toBe('senza-valori');
    if (e.tipo === 'senza-valori') expect(e.prodotto.per100g).toMatchObject({ kcal: null, fibra: null, sodio: null, proteine: 3 });
  });

  it('solo kJ: kcal = kJ / 4,184', () => {
    const e = leggiRisposta({ status: 1, product: { nutriments: { 'energy-kj_100g': 2252 } } }, '12345678');
    expect(e.tipo === 'trovato' && e.prodotto.per100g.kcal).toBe(538);
  });

  it('prodotto non trovato e assenza di internet', async () => {
    expect(leggiRisposta({ status: 0 }, '12345678').tipo).toBe('non-trovato');
    const senzaRete = (() => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch;
    expect(await cercaCodice('12345678', senzaRete)).toMatchObject({ tipo: 'errore' });
    const finto = (async () => new Response(JSON.stringify(NUTELLA), { status: 200 })) as unknown as typeof fetch;
    expect(await cercaCodice('3017620422003', finto)).toMatchObject({ tipo: 'trovato' });
  });

  it('bevanda per 100 ml: si può scrivere in ml, 1 ml = 1 g', () => {
    const e = leggiRisposta({ status: 1, product: { product_name: 'Succo', quantity: '1 l', nutriments: { 'energy-kcal_100g': 45 } } }, '80000001');
    if (e.tipo !== 'trovato') throw new Error(e.tipo);
    const p = creaProdotto(e.prodotto, e.prodotto.per100g);
    expect(p.densita?.gPerMl).toBe(1);
  });

  it('il prodotto salvato si trova scrivendone il nome, segna le correzioni e finisce nel backup', async () => {
    const e = leggiRisposta(NUTELLA, '3017620422003');
    if (e.tipo !== 'trovato') throw new Error(e.tipo);
    const p = creaProdotto(e.prodotto, e.prodotto.per100g);
    expect(p.id).toBe('off-3017620422003');
    expect(p.nome).toBe('Nutella (Ferrero)');
    expect(p.fonte.modificato).toBe(false);
    expect(creaProdotto(e.prodotto, { ...e.prodotto.per100g, kcal: 540 }).fonte.modificato).toBe(true);

    const [v] = analizza('20 g nutella', [p, ...ALIMENTI]);
    expect(v).toMatchObject({ grammi: 20, stato: 'ok' });
    expect(v!.alimento!.id).toBe('off-3017620422003');

    const db = new NutriDB(`off-${Math.random()}`);
    await db.prodotti.put(p);
    await aggiungiVoce(db, { giorno: '2026-12-22', pasto: 'colazione', alimento: p, grammi: 20, stimato: false, testoOriginale: 'codice a barre 3017620422003' });
    const voce = (await db.voci.toArray())[0]!;
    expect(voce.fonte).toBe('Open Food Facts 3017620422003');
    expect(voce.per100g.kcal).toBe(539);

    const backup = await creaBackup(db);
    expect(backup.formato).toBe(FORMATO);
    expect(backup.prodotti).toHaveLength(1);
    expect(validaBackup(JSON.parse(JSON.stringify(backup)))).toEqual([]);

    const altro = new NutriDB(`off2-${Math.random()}`);
    await ripristinaBackup(altro, JSON.parse(JSON.stringify(backup)));
    expect((await altro.prodotti.get('off-3017620422003'))?.nome).toBe('Nutella (Ferrero)');
    // un backup vecchio (senza prodotti) non cancella quelli sul telefono
    await ripristinaBackup(altro, { ...JSON.parse(JSON.stringify(backup)), formato: 2, prodotti: undefined });
    expect(await altro.prodotti.count()).toBe(1);
  });
});
