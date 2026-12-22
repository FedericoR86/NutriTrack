import { describe, expect, it } from 'vitest';
import { ALIMENTI, ARCHIVIO, normalize, searchFoods } from '../src/lib/foods';

const byId = (id: string) => {
  const a = ALIMENTI.find((x) => x.id === id);
  if (!a) throw new Error(`alimento ${id} assente`);
  return a;
};
const primi = (testo: string) => searchFoods(ALIMENTI, testo).map((r) => r.alimento.id);

describe('archivio alimenti', () => {
  it('contiene 305 alimenti USDA (due tabelle) e 17 pizze stimate da ricetta, con id unici', () => {
    expect(ALIMENTI).toHaveLength(322);
    expect(new Set(ALIMENTI.map((a) => a.id)).size).toBe(322);
    const usda = ALIMENTI.filter((a) => a.fonte.nome === 'USDA FoodData Central');
    expect(usda).toHaveLength(305);
    const dataset = new Set(usda.map((a) => (a.fonte.nome === 'USDA FoodData Central' ? a.fonte.dataset : '')));
    expect([...dataset].sort()).toEqual(['FNDDS, Survey Foods (ottobre 2024)', 'SR Legacy (aprile 2018)']);
    expect(ALIMENTI.filter((a) => a.fonte.nome === 'Stima da ricetta')).toHaveLength(17);
  });

  it('piatti pronti da FNDDS: valori come sulla scheda USDA', () => {
    // fdc 2708753 Lasagna with meat, home recipe
    expect(byId('lasagne').per100g).toMatchObject({ kcal: 206, proteine: 13.63 });
  });

  it('pizze italiane: somma degli ingredienti della ricetta, con i valori dell\'archivio', () => {
    const m = byId('pizza');
    if (m.fonte.nome !== 'Stima da ricetta') throw new Error('la margherita deve essere una stima da ricetta');
    // disciplinare STG, valori medi: panetto 215 g (farina 1800 : acqua 1000 : sale 52,5), pelati 70, mozzarella 90, olio 4,5
    const grammi = Object.fromEntries(m.fonte.ingredienti.map((i) => [i.id, i.grammi]));
    expect(grammi).toEqual({ farina: 135.7, acqua: 75.4, sale: 4, pelati: 70, mozzarella: 90, 'olio-oliva': 4.5 });
    // ricalcolo indipendente delle kcal della pizza intera
    const kcal = m.fonte.ingredienti.reduce((s, i) => s + (byId(i.id).per100g.kcal! * i.grammi) / 100, 0);
    const pezzo = m.porzioni[0]!;
    expect(pezzo).toMatchObject({ unita: 'pezzo', grammi: 380, stimato: true });
    expect((m.per100g.kcal! * pezzo.grammi) / 100).toBeCloseTo(kcal, -1);
    // una margherita intera fra 700 e 950 kcal: ordine di grandezza realistico
    expect(kcal).toBeGreaterThan(700);
    expect(kcal).toBeLessThan(950);
    // gusti classici presenti, con fonte dichiarata
    for (const id of ['pizza-marinara', 'pizza-napoletana', 'pizza-capricciosa', 'pizza-quattro-stagioni', 'pizza-quattro-formaggi', 'pizza-diavola', 'pizza-prosciutto-funghi', 'pizza-vegetariana', 'pizza-tonno-cipolla']) {
      const p = byId(id);
      expect(p.fonte.nome).toBe('Stima da ricetta');
      expect(p.porzioni[0]!.grammi).toBeGreaterThan(250);
    }
    // un ingrediente con valore sconosciuto rende sconosciuto il totale (wurstel: zuccheri assenti in USDA)
    expect(byId('pizza-wurstel').per100g.zuccheri).toBeNull();
  });

  it('densità dei liquidi ricavate dalle misure in volume USDA', () => {
    // latte: 1 cup = 244 g; 1 cup = 236,588 ml
    expect(byId('latte-parz-scremato').densita).toEqual({ gPerMl: 1.031, descrizioneFonte: 'cup = 244 g' });
    // olio: 1 cup = 216 g
    expect(byId('olio-oliva').densita?.gPerMl).toBe(0.913);
    // i solidi non hanno densità: non si possono indicare in ml
    expect(byId('petto-pollo-crudo').densita).toBeNull();
    for (const a of ALIMENTI.filter((x) => x.densita)) {
      expect(a.densita!.gPerMl).toBeGreaterThan(0.85);
      expect(a.densita!.gPerMl).toBeLessThan(1.15);
    }
  });

  it('ogni alimento ha fonte verificabile e kcal/proteine note', () => {
    for (const a of ALIMENTI) {
      expect(a.per100g.kcal).not.toBeNull();
      expect(a.per100g.proteine).not.toBeNull();
      if (a.fonte.nome === 'Stima da ricetta') {
        expect(a.fonte.url).toMatch(/^https:\/\//);
        expect(a.fonte.riferimenti.length).toBeGreaterThan(0);
        expect(a.fonte.ingredienti.length).toBeGreaterThan(2);
        continue;
      }
      expect(a.fonte.fdcId).toBeGreaterThan(0);
      expect(a.fonte.url).toBe(`https://fdc.nal.usda.gov/food-details/${a.fonte.fdcId}/nutrients`);
      expect(a.fonte.descrizione.length).toBeGreaterThan(0);
      expect(a.per100g.kcal).not.toBeNull();
      expect(a.per100g.proteine).not.toBeNull();
    }
    expect(ARCHIVIO.fonte).toContain('FoodData Central');
  });

  it('un valore assente in USDA resta sconosciuto (null), non zero', () => {
    expect(byId('gamberi').per100g.fibra).toBeNull();
    expect(byId('gamberi').per100g.zuccheri).toBeNull();
    // uno zero misurato da USDA resta zero
    expect(byId('petto-pollo-crudo').per100g.carboidrati).toBe(0);
  });

  it('i valori coincidono con la scheda USDA (controlli a campione)', () => {
    // fdc 173944 Bananas, raw
    expect(byId('banana').per100g).toMatchObject({ kcal: 89, proteine: 1.09, carboidrati: 22.84, grassi: 0.33 });
    // fdc 171077 Chicken breast, raw
    expect(byId('petto-pollo-crudo').per100g).toMatchObject({ kcal: 120, proteine: 22.5 });
    // fdc 169736 Pasta, dry, enriched
    expect(byId('pasta-cruda').per100g).toMatchObject({ kcal: 371, proteine: 13.04 });
  });

  it('pesi a pezzo presi da USDA e segnati come stimati', () => {
    expect(byId('banana').porzioni).toEqual([
      { unita: 'pezzo', grammi: 118, descrizioneFonte: 'medium (7" to 7-7/8" long)', stimato: true },
    ]);
    expect(byId('uovo').porzioni[0]?.grammi).toBe(50);
    for (const a of ALIMENTI) {
      for (const p of a.porzioni) {
        expect(Number.isFinite(p.grammi) && p.grammi > 0).toBe(true);
        expect(p.stimato).toBe(true);
      }
    }
  });

  it('cucchiaio di olio = 12 g e cucchiaino = 4 g (dal piano); il riso non ha cucchiaio', () => {
    expect(byId('olio-oliva').cucchiai).toMatchObject({ cucchiaio: 12, cucchiaino: 4 });
    expect(byId('riso-crudo').cucchiai).toBeNull();
  });

  it('alimenti con versione cruda e cotta condividono la stessa base', () => {
    expect(byId('patate-crude').base).toBe('patate');
    expect(byId('patate-lesse').base).toBe('patate');
    expect(byId('patate-crude').stato).toBe('crudo');
    expect(byId('patate-lesse').stato).toBe('cotto');
  });
});

describe('ricerca', () => {
  it('normalizza maiuscole, accenti e apostrofi', () => {
    expect(normalize("Tonno sott'olio")).toBe('tonno sott olio');
    expect(normalize('Baccalà')).toBe('baccala');
  });

  it('trova per nome italiano e mette prima il crudo', () => {
    expect(primi('patate').slice(0, 2)).toEqual(['patate-crude', 'patate-lesse']);
    expect(primi('pollo')[0]).toBe('petto-pollo-crudo');
  });

  it('trova per sinonimo', () => {
    expect(primi('olio evo')[0]).toBe('olio-oliva');
    expect(primi('parmigiano')[0]).toBe('grana');
    expect(primi('chicken')).toContain('petto-pollo-crudo');
    expect(primi('mele')[0]).toBe('mela');
  });

  it('a parità vince l\'alimento più comune (ordine dell\'elenco curato)', () => {
    expect(primi('latte')[0]).toBe('latte-parz-scremato');
    expect(primi('vino')[0]).toBe('vino-rosso');
    expect(primi('pomodoro')[0]).toBe('pomodori');
  });

  it('trova piatti e bevande nuovi', () => {
    expect(primi('pizza')[0]).toBe('pizza');
    expect(primi('capricciosa')[0]).toBe('pizza-capricciosa');
    expect(primi('pizza diavola')[0]).toBe('pizza-diavola');
    expect(primi('pizza romana')[0]).toBe('pizza-napoletana');
    expect(primi('prosciutto e funghi')[0]).toBe('pizza-prosciutto-funghi');
    expect(primi('4 formaggi')[0]).toBe('pizza-quattro-formaggi');
    expect(primi('pasta al pomodoro')[0]).toBe('pasta-pomodoro');
    expect(primi('cappuccino')[0]).toBe('cappuccino');
    expect(primi('caffè')[0]).toBe('caffe');
    expect(primi('latte macchiato')[0]).toBe('latte-macchiato');
    expect(primi('prosciutto crudo')[0]).toBe('prosciutto-crudo');
    expect(primi('fette biscottate')[0]).toBe('fette-biscottate');
  });

  it('trova con parole non consecutive e ignora gli accenti', () => {
    expect(primi('petto pollo')).toContain('petto-pollo-crudo');
    expect(primi('baccala')).toContain('merluzzo');
  });

  it('una ricerca vuota o senza risultati non restituisce niente', () => {
    expect(primi('')).toEqual([]);
    expect(primi('xyzqw')).toEqual([]);
  });
});
