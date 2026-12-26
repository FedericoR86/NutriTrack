import { describe, expect, it } from 'vitest';
import abbinamentiJson from '../data/abbinamenti-crea.json';
import creaJson from '../data/crea.json';
import { ALIMENTI, ARCHIVIO, normalize, searchFoods, type Nutrienti } from '../src/lib/foods';

const abbinamenti: Record<string, string> = abbinamentiJson.abbinamenti;
const crea = creaJson as unknown as { schede: { codice: string; per100g: Nutrienti }[] };

const byId = (id: string) => {
  const a = ALIMENTI.find((x) => x.id === id);
  if (!a) throw new Error(`alimento ${id} assente`);
  return a;
};
const primi = (testo: string) => searchFoods(ALIMENTI, testo).map((r) => r.alimento.id);

describe('archivio alimenti', () => {
  it('CREA + USDA + 17 pizze da ricetta, con id unici; ogni scheda CREA usata una volta sola', () => {
    expect(new Set(ALIMENTI.map((a) => a.id)).size).toBe(ALIMENTI.length);
    const usda = ALIMENTI.filter((a) => a.fonte.nome === 'USDA FoodData Central');
    const conCrea = ALIMENTI.filter((a) => a.fonte.nome === 'CREA');
    // ogni alimento curato è CREA (se abbinato) oppure USDA: 310 in tutto (305 + 5 hamburger solo carne)
    const curati = new Set(Object.keys(abbinamenti));
    expect(usda.length + conCrea.filter((a) => curati.has(a.id)).length).toBe(310);
    // tutte le schede CREA con kcal e proteine sono nell'archivio
    const codiciUsati = new Set(conCrea.map((a) => (a.fonte.nome === 'CREA' ? a.fonte.codice : '')));
    const conValori = crea.schede.filter((s) => s.per100g.kcal !== null && s.per100g.proteine !== null);
    expect(codiciUsati.size).toBe(conValori.length);
    expect(conValori.length).toBeGreaterThan(850);
    expect(ALIMENTI.filter((a) => a.fonte.nome === 'Stima da ricetta')).toHaveLength(18); // 17 pizze + paella
  });

  it('i valori CREA coincidono con la scheda del sito (controlli a campione, letti sulle pagine)', () => {
    // alimentinutrizione.it/tabelle-nutrizionali/120020 Acciuga o alice, sott'olio
    expect(byId('acciughe-olio').per100g).toEqual({
      kcal: 206, proteine: 25.9, carboidrati: 0.2, zuccheri: 0.2, grassi: 11.3, fibra: 0, sodio: 480,
    });
    // 005000 Aglio: kcal 53, proteine 8,4, lipidi 0,8, carboidrati disponibili 1,0, fibra 4,3
    expect(byId('aglio').per100g).toMatchObject({ kcal: 53, proteine: 8.4, grassi: 0.8, carboidrati: 1, fibra: 4.3 });
    expect(byId('aglio').fonte).toMatchObject({
      nome: 'CREA', codice: '005000', url: 'https://www.alimentinutrizione.it/tabelle-nutrizionali/005000',
    });
    // ogni alimento CREA ha esattamente i valori della sua scheda in data/crea.json
    const perCodice = new Map(crea.schede.map((s) => [s.codice, s]));
    for (const a of ALIMENTI) {
      if (a.fonte.nome !== 'CREA') continue;
      expect(a.per100g).toEqual(perCodice.get(a.fonte.codice)!.per100g);
    }
  });

  it('un alimento abbinato al CREA tiene pesi a pezzo e densità USDA, dichiarandolo', () => {
    const banana = byId('banana');
    expect(banana.fonte).toMatchObject({ nome: 'CREA', codice: '007510' });
    expect(banana.fonte.nome === 'CREA' && banana.fonte.misureUsda?.fdcId).toBe(173944);
    expect(byId('latte-parz-scremato').fonte.nome).toBe('CREA');
    expect(byId('latte-parz-scremato').densita?.gPerMl).toBe(1.031);
  });

  it('gli alimenti CREA nuovi hanno il nome CREA e lo stato dedotto dal nome', () => {
    const cotto = ALIMENTI.find((a) => a.fonte.nome === 'CREA' && a.fonte.codice === '000025')!; // Farro perlato, cotto, bollito
    expect(cotto.id).toBe('farro-cotto'); // abbinato: tiene l'id dell'app
    const nuovo = byId('crea-005665'); // Rape, cotte, bollite
    expect(nuovo).toMatchObject({ nome: 'Rape, cotte, bollite', stato: 'cotto', porzioni: [], densita: null });
    expect(byId('crea-005660').stato).toBe('crudo'); // Rape, crude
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
  });

  it('paella di pesce: ricetta Melarossa adattata, con olio, acqua del riso e sodio del polpo da USDA', () => {
    const p = byId('paella');
    if (p.fonte.nome !== 'Stima da ricetta') throw new Error('la paella deve essere una stima da ricetta');
    expect(p.fonte).toMatchObject({ tipo: 'adattata', piatto: true, url: 'https://www.melarossa.it/?p=154778' });
    const grammi = Object.fromEntries(p.fonte.ingredienti.map((i) => [i.id, i.grammi]));
    expect(grammi).toEqual({
      'riso-crudo': 280, piselli: 250, 'peperone-rosso': 119, 'peperone-giallo': 119,
      cozze: 320, gamberi: 315, polpo: 540, // peso lordo × parte edibile CREA (32%, 45%, 90%)
      pomodori: 100, 'vino-bianco': 100, cipolla: 55, 'olio-oliva': 32, acqua: 655.2,
    });
    // ricalcolo indipendente: il sodio del polpo (assente nel CREA) è 230 mg/100 g, USDA 174218
    const tot = p.fonte.ingredienti.reduce((s, i) => s + i.grammi, 0);
    const sodio = p.fonte.ingredienti.reduce((s, i) => s + ((i.id === 'polpo' ? 230 : byId(i.id).per100g.sodio!) * i.grammi) / 100, 0);
    expect(p.per100g.sodio).toBe(Math.round((sodio / tot) * 100));
    expect(byId('polpo').per100g.sodio).toBeNull(); // il polpo da solo resta come nel CREA
    const kcal = p.fonte.ingredienti.reduce((s, i) => s + (byId(i.id).per100g.kcal! * i.grammi) / 100, 0);
    expect(p.per100g.kcal!).toBeCloseTo((kcal / tot) * 100, 1);
    // 1 porzione = un quarto della ricetta
    expect(p.porzioni[0]).toMatchObject({ unita: 'pezzo', grammi: Math.round(tot / 4), stimato: true });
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
      } else if (a.fonte.nome === 'CREA') {
        expect(a.fonte.url).toBe(`https://www.alimentinutrizione.it/tabelle-nutrizionali/${a.fonte.codice}`);
        expect(a.fonte.descrizione.length).toBeGreaterThan(0);
      } else if (a.fonte.nome === 'Open Food Facts') {
        throw new Error(`${a.id}: i prodotti Open Food Facts stanno sul telefono, non nell'archivio`);
      } else {
        expect(a.fonte.fdcId).toBeGreaterThan(0);
        expect(a.fonte.url).toBe(`https://fdc.nal.usda.gov/food-details/${a.fonte.fdcId}/nutrients`);
        expect(a.fonte.descrizione.length).toBeGreaterThan(0);
      }
    }
    expect(ARCHIVIO.fonte).toContain('FoodData Central');
    expect(ARCHIVIO.fonte).toContain('Marletta');
  });

  it('un valore assente nella fonte resta sconosciuto (null), non zero', () => {
    // USDA non riporta gli zuccheri della pasta fresca
    expect(byId('pasta-fresca-cruda').fonte.nome).toBe('USDA FoodData Central');
    expect(byId('pasta-fresca-cruda').per100g.zuccheri).toBeNull();
    // "tr" (tracce) nel CREA vale 0, uno zero misurato resta zero
    expect(byId('olio-oliva').per100g.proteine).toBe(0);
  });

  it('USDA: carboidrati senza fibra, come le etichette italiane e il CREA', () => {
    // il pesce spada non è nel CREA: resta USDA
    expect(byId('pesce-spada').fonte.nome).toBe('USDA FoodData Central');
    // la lasagna ora è il piatto CREA PC0048
    expect(byId('lasagne').fonte).toMatchObject({ nome: 'CREA', codice: 'PC0048' });
    // semi di chia (USDA 170554, verificato sul CSV): by difference 42,12 − fibra 34,4 = 7,72
    expect(byId('semi-chia').per100g).toMatchObject({ carboidrati: 7.72, fibra: 34.4 });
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

  it('trova anche gli alimenti CREA nuovi, senza scavalcare quelli curati', () => {
    // "rape" trova anche la barbabietola (sinonimo "rape rosse"); fra le rape CREA le crude vengono prima delle cotte
    const rape = primi('rape').filter((id) => id.startsWith('crea-'));
    expect(rape.slice(0, 2)).toEqual(['crea-005660', 'crea-005665']);
    expect(primi('speck')[0]).toBe('crea-110800');
    expect(primi('pane')[0]).toBe('pane');
    expect(primi('mozzarella')[0]).toBe('mozzarella');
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
