import { describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import { analizza } from '../src/lib/parser/parse';

/** Riassunto leggibile di una voce: id alimento, grammi, stimato, stato. */
const voci = (frase: string) =>
  analizza(frase, ALIMENTI).map((v) => ({
    id: v.alimento?.id ?? null,
    grammi: v.grammi,
    stimato: v.stimato,
    stato: v.stato,
    avvisi: v.avvisi,
  }));

// ---- Frasi della sezione "Regole di inserimento" del piano: devono passare tutte ----
describe('regole di inserimento del piano', () => {
  it('"100g manzo, 130g patate lesse" → due voci; patate nella versione cotta', () => {
    expect(voci('100g manzo, 130g patate lesse')).toMatchObject([
      { id: 'manzo-magro-crudo', grammi: 100, stimato: false, stato: 'ok' },
      { id: 'patate-lesse', grammi: 130, stimato: false, stato: 'ok' },
    ]);
  });

  it('"100g manzo 130g patate lesse" (senza virgola) → due voci: ogni nuova quantità apre una voce', () => {
    expect(voci('100g manzo 130g patate lesse')).toMatchObject([
      { id: 'manzo-magro-crudo', grammi: 100 },
      { id: 'patate-lesse', grammi: 130 },
    ]);
  });

  it('"Olio EVO, 5 g" → quantità dopo il nome', () => {
    expect(voci('Olio EVO, 5 g')).toMatchObject([{ id: 'olio-oliva', grammi: 5, stimato: false, stato: 'ok' }]);
  });

  it('"1,5 kg di mele" → decimali con virgola, kg convertiti in g', () => {
    expect(voci('1,5 kg di mele')).toMatchObject([{ id: 'mela', grammi: 1500, stato: 'ok' }]);
  });

  it('"un cucchiaio di olio evo" → 12 g, segnato "peso stimato"', () => {
    expect(voci('un cucchiaio di olio evo')).toMatchObject([{ id: 'olio-oliva', grammi: 12, stimato: true, stato: 'ok' }]);
  });

  it('"1 banana" → peso medio a pezzo, segnato "peso stimato"', () => {
    expect(voci('1 banana')).toMatchObject([{ id: 'banana', grammi: 118, stimato: true, stato: 'ok' }]);
  });

  it('"patate" → crudo per default, con avviso "Assunto crudo"', () => {
    const [v] = voci('patate');
    expect(v).toMatchObject({ id: 'patate-crude' });
    expect(v!.avvisi).toContain('Assunto crudo');
  });

  it('"olio evo" (senza quantità) → nessun peso inventato: chiede la quantità in grammi', () => {
    const [v] = voci('olio evo');
    expect(v).toMatchObject({ id: 'olio-oliva', grammi: null, stato: 'manca-quantita' });
    expect(v!.avvisi).toContain('Indica la quantità in grammi');
  });

  it('"1 cucchiaio di riso" → nessun peso a cucchiaio noto: chiede i grammi', () => {
    const [v] = voci('1 cucchiaio di riso');
    expect(v).toMatchObject({ id: 'riso-crudo', grammi: null, stato: 'manca-quantita' });
    expect(v!.avvisi).toContain('Nessun peso a cucchiaio noto: indica i grammi');
  });
});

// ---- Bug trovati con la bozza: non devono tornare ----
describe('bug della bozza', () => {
  it('il cucchiaio non viene mai contato come 100 g', () => {
    const [olio] = voci('1 cucchiaio olio');
    expect(olio!.grammi).toBe(12);
    const [riso] = voci('1 cucchiaio di riso');
    expect(riso!.grammi).toBeNull();
  });

  it('virgola mancante tra tre alimenti', () => {
    expect(voci('50g pane 100g pollo 1 banana').map((v) => v.id)).toEqual(['pane', 'petto-pollo-crudo', 'banana']);
  });
});

// ---- Altri casi d'uso reali ----
describe('altri casi', () => {
  it('numeri a parole, uova a pezzo e mezzo etto', () => {
    expect(voci('due uova')).toMatchObject([{ id: 'uovo', grammi: 100, stimato: true }]);
    expect(voci('mezzo etto di parmigiano')).toMatchObject([{ id: 'grana', grammi: 50, stimato: false }]);
  });

  it('cucchiaino di olio = 4 g; "d\'olio" con apostrofo', () => {
    expect(voci('2 cucchiaini di olio')).toMatchObject([{ id: 'olio-oliva', grammi: 8, stimato: true }]);
    expect(voci("un cucchiaio d'olio")).toMatchObject([{ id: 'olio-oliva', grammi: 12 }]);
  });

  it('fette di pane dal peso USDA', () => {
    expect(voci('2 fette di pane')).toMatchObject([{ id: 'pane', grammi: 58, stimato: true }]);
  });

  it('ml contati come grammi, con avviso', () => {
    const [v] = voci('200 ml latte');
    expect(v).toMatchObject({ grammi: 200, stimato: true });
    expect(v!.avvisi).toContain('Millilitri contati come grammi');
  });

  it('numero senza unità e senza peso a pezzo: grammi se ≥ 20, altrimenti chiede', () => {
    const [manzo] = voci('150 manzo');
    expect(manzo).toMatchObject({ grammi: 150 });
    expect(manzo!.avvisi).toContain('Numero senza unità: interpretato come grammi');
    expect(voci('2 manzo')).toMatchObject([{ grammi: null, stato: 'manca-quantita' }]);
  });

  it('"cotto" sceglie la versione cotta, "crudo" quella cruda', () => {
    expect(voci('80g pasta cotta')).toMatchObject([{ id: 'pasta-cotta', grammi: 80 }]);
    expect(voci('80g pasta cruda')[0]!.avvisi).not.toContain('Assunto crudo');
    expect(voci('100 g riso bollito')).toMatchObject([{ id: 'riso-cotto' }]);
  });

  it('alimento sconosciuto: lo dice invece di indovinare', () => {
    expect(voci('100g zzzz')).toMatchObject([{ id: null, stato: 'non-trovato' }]);
  });

  it('"e" e a capo separano le voci', () => {
    expect(voci('100g pollo e 50g riso\n1 mela').map((v) => v.id)).toEqual(['petto-pollo-crudo', 'riso-crudo', 'mela']);
  });

  it('stessa frase, stesso risultato', () => {
    expect(voci('100g manzo 130g patate lesse')).toEqual(voci('100g manzo 130g patate lesse'));
  });

  it('frase vuota → nessuna voce', () => {
    expect(voci('   ')).toEqual([]);
  });
});
