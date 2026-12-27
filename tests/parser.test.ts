import { describe, expect, it } from 'vitest';
import { ALIMENTI } from '../src/lib/foods';
import { AVVISO_SEPARA, analizza } from '../src/lib/parser/parse';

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

  it('cucchiai e cucchiaini con i pesi USDA (zucchero, miele, crema, parmigiano…)', () => {
    // zucchero: USDA 169655 "tsp" = 4,2 g; cucchiaio = 3 cucchiaini
    expect(voci('1 cucchiaino di zucchero')).toMatchObject([{ id: 'zucchero', grammi: 4.2, stimato: true, stato: 'ok' }]);
    expect(voci('1 cucchiaio di zucchero')).toMatchObject([{ id: 'zucchero', grammi: 12.6 }]);
    // miele: USDA 169640 "tbsp" = 21 g
    expect(voci('2 cucchiai di miele')).toMatchObject([{ id: 'miele', grammi: 42, stimato: true }]);
    // crema di nocciole: "serving 2 TBSP" = 37 g → 18,5 g a cucchiaio
    expect(voci('un cucchiaio di nutella')).toMatchObject([{ id: 'crema-nocciole', grammi: 18.5 }]);
    expect(voci('1 cucchiaio di olio di semi')).toMatchObject([{ id: 'olio-semi', grammi: 13.6 }]);
    expect(voci('1 cucchiaio di burro')).toMatchObject([{ id: 'burro', grammi: 14.2 }]);
    // l'olio d'oliva resta quello del piano: 12 g
    expect(voci('1 cucchiaio di olio')).toMatchObject([{ id: 'olio-oliva', grammi: 12 }]);
  });

  it('"1 cucchiaio di parmigiano" usa il formaggio grattugiato, che ha il peso a cucchiaio', () => {
    expect(voci('1 cucchiaio di parmigiano')).toMatchObject([{ id: 'grana-grattugiato', grammi: 5, stato: 'ok' }]);
  });

  it('cucchiaino di olio = 4 g; "d\'olio" con apostrofo', () => {
    expect(voci('2 cucchiaini di olio')).toMatchObject([{ id: 'olio-oliva', grammi: 8, stimato: true }]);
    expect(voci("un cucchiaio d'olio")).toMatchObject([{ id: 'olio-oliva', grammi: 12 }]);
  });

  it('fette di pane dal peso USDA', () => {
    expect(voci('2 fette di pane')).toMatchObject([{ id: 'pane', grammi: 58, stimato: true }]);
  });

  it('ml separati dai grammi: grammi dalla densità USDA (latte: 1 cup = 244 g)', () => {
    const [v] = analizza('200 ml latte', ALIMENTI);
    expect(v).toMatchObject({ ml: 200, stimato: false, stato: 'ok', avvisi: [] });
    // 200 × 244 / 236,588 = 206,26 → 206,2 (densità arrotondata a 1,031)
    expect(v!.grammi).toBe(206.2);
    expect(analizza('20 cl di latte', ALIMENTI)[0]).toMatchObject({ ml: 200, grammi: 206.2 });
    expect(analizza('1,5 l acqua', ALIMENTI)[0]).toMatchObject({ ml: 1500, grammi: 1521 });
  });

  it('olio in ml: più leggero dell\'acqua (1 cup = 216 g)', () => {
    expect(analizza('10 ml olio', ALIMENTI)[0]).toMatchObject({ ml: 10, grammi: 9.1 });
  });

  it('ml per un alimento senza misura in volume: chiede i grammi, nessun numero inventato', () => {
    const [v] = analizza('200 ml pollo', ALIMENTI);
    expect(v).toMatchObject({ grammi: null, ml: null, stato: 'manca-quantita' });
    expect(v!.avvisi).toContain('La fonte non dà una misura in ml per questo alimento: indica i grammi');
  });

  it('i grammi restano grammi anche per i liquidi', () => {
    expect(analizza('250 g latte', ALIMENTI)[0]).toMatchObject({ grammi: 250, ml: null });
  });

  it('numero senza unità per un liquido: millilitri', () => {
    const [v] = analizza('200 latte', ALIMENTI);
    expect(v).toMatchObject({ ml: 200, grammi: 206.2 });
    expect(v!.avvisi).toContain('Numero senza unità: interpretato come millilitri');
  });

  it('un caffè = 1 fl oz di espresso da USDA (29,6 g), stimato', () => {
    expect(analizza('1 caffè', ALIMENTI)[0]).toMatchObject({ grammi: 30, stimato: true, stato: 'ok' });
  });

  it('liquido senza peso a pezzo: chiede ml o grammi', () => {
    const [v] = analizza('1 cappuccino', ALIMENTI);
    expect(v).toMatchObject({ grammi: null, stato: 'manca-quantita' });
    expect(v!.avvisi).toContain('Nessun peso a pezzo noto: indica i ml o i grammi');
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

  it('quantità e a capo separano le voci', () => {
    expect(voci('100g pollo 50g riso\n1 mela').map((v) => v.id)).toEqual(['petto-pollo-crudo', 'riso-crudo', 'mela']);
  });

  it('stessa frase, stesso risultato', () => {
    expect(voci('100g manzo 130g patate lesse')).toEqual(voci('100g manzo 130g patate lesse'));
  });

  it('frase vuota → nessuna voce', () => {
    expect(voci('   ')).toEqual([]);
  });
});

// ---- Regola di scrittura: si separa solo con quantità, virgola, punto o a capo ----
describe('regola di scrittura', () => {
  const nomi = (frase: string) => analizza(frase, ALIMENTI).map((v) => [v.testo, v.alimento?.nome ?? null, v.grammi]);

  it('virgola, punto e a capo separano gli alimenti', () => {
    for (const frase of ['pasta, tonno, insalata', 'pasta. tonno. insalata', 'pasta\ntonno\ninsalata']) {
      const r = analizza(frase, ALIMENTI);
      expect(r.map((v) => v.testo)).toEqual(['pasta', 'tonno', 'insalata']);
      expect(r.every((v) => v.alimento !== null && v.stato === 'manca-quantita')).toBe(true);
    }
  });

  it('il punto dentro un numero non separa', () => {
    expect(voci('1.5 kg cozze')).toMatchObject([{ grammi: 1500 }]);
    expect(voci('1,5 kg cozze')).toMatchObject([{ grammi: 1500 }]);
  });

  it('senza separatori è un solo alimento: non indovina, e se non c\'è dice come separare', () => {
    const r = analizza('pasta tonno insalata', ALIMENTI);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ stato: 'non-trovato', avvisi: ['Alimento non trovato', AVVISO_SEPARA] });
  });

  it('la "e" non separa: i piatti col nome con la "e" si trovano interi', () => {
    expect(nomi('pasta e fagioli')).toMatchObject([['pasta e fagioli', 'Zuppa di fagioli / legumi', null]]);
    expect(analizza('pane e olio', ALIMENTI)).toHaveLength(1);
    expect(analizza('pane, olio', ALIMENTI)).toHaveLength(2);
  });

  it('i nomi di più parole restano insieme', () => {
    expect(nomi('pasta al pomodoro, insalata mista').map((x) => x[0])).toEqual(['pasta al pomodoro', 'insalata mista']);
    expect(analizza('caffè latte', ALIMENTI)).toHaveLength(1);
    expect(analizza('insalata mista', ALIMENTI)).toHaveLength(1);
  });

  it('quantità dopo il nome: "pasta 100 g tonno 50 g" → 100 g di pasta e 50 g di tonno', () => {
    expect(nomi('pasta 100 g tonno 50 g')).toMatchObject([
      ['pasta 100 g', expect.stringContaining('Pasta'), 100],
      ['tonno 50 g', expect.stringContaining('Tonno'), 50],
    ]);
  });

  it('la quantità separa: "2 uova 100 g pane" → 2 uova (pezzi) e 100 g di pane', () => {
    expect(nomi('2 uova 100 g pane')).toMatchObject([
      ['2 uova', expect.stringContaining('Uovo'), 100], // 2 × 50 g, peso a pezzo
      ['100 g pane', expect.stringContaining('Pane'), 100],
    ]);
    expect(nomi('riso, pollo, zucchine 200 g')).toMatchObject([
      ['riso', expect.any(String), null],
      ['pollo', expect.any(String), null],
      ['zucchine 200 g', expect.any(String), 200],
    ]);
  });

  it('se una parte non si riconosce non indovina: resta una voce sola da sistemare', () => {
    const r = analizza('pasta zzzz', ALIMENTI);
    expect(r).toHaveLength(1);
    expect(r[0]!.stato).toBe('non-trovato');
  });
});

// ---- Una ricetta scritta riga per riga (lo schema della finestra (i) della pagina Aggiungi) ----
describe('ricetta riga per riga', () => {
  it('ricetta con i grammi, una riga per alimento: tutti riconosciuti con la quantità', () => {
    const r = analizza(
      '280 g riso carnaroli\n250 g piselli\n2 peperoni\n1 kg cozze\n1 cucchiaio di olio evo\n100 ml vino bianco',
      ALIMENTI,
    );
    expect(r.map((v) => v.testo)).toEqual([
      '280 g riso carnaroli', '250 g piselli', '2 peperoni', '1 kg cozze', '1 cucchiaio di olio evo', '100 ml vino bianco',
    ]);
    expect(r.every((v) => v.stato === 'ok')).toBe(true);
    expect(r[3]!.grammi).toBe(1000); // kg
    expect(r[4]!.alimento!.id).toBe('olio-oliva'); // cucchiaio
  });
  it('"gamberoni" sono i gamberi', () => {
    expect(analizza('350 g gamberoni', ALIMENTI)[0]!.alimento!.id).toBe('gamberi');
  });
  it('senza grammi: riconosce gli alimenti e chiede la quantità', () => {
    const r = analizza('riso carnaroli, piselli, peperoni, cozze', ALIMENTI);
    expect(r).toHaveLength(4);
    expect(r.every((v) => v.alimento !== null && v.stato === 'manca-quantita')).toBe(true);
  });
});

// ---- Ingredienti scritti di fila non sono una pizza ----
describe('ingredienti o pizza', () => {
  const ids = (frase: string) => analizza(frase, ALIMENTI).map((v) => v.alimento?.nome ?? null);

  it('"pomodoro, mozzarella" sono due alimenti; senza virgola non diventa la pizza con pomodoro e mozzarella', () => {
    const r = ids('pomodoro, mozzarella');
    expect(r).toHaveLength(2);
    expect(r.some((n) => /pizza/i.test(n ?? ''))).toBe(false);
    for (const frase of ['pomodoro mozzarella', 'tonno cipolla', 'prosciutto funghi']) {
      expect(ids(frase).some((n) => /pizza/i.test(n ?? ''))).toBe(false);
    }
  });
  it('scrivendo il nome della pizza resta una pizza', () => {
    expect(ids('pizza margherita')).toEqual(['Pizza margherita']);
    expect(ids('pizza tonno e cipolla')).toEqual(['Pizza tonno e cipolla']);
    expect(ids('pizza tonno cipolla')).toEqual(['Pizza tonno e cipolla']);
  });
});

describe('la "e" nel nome della pizza', () => {
  const nomi = (frase: string) => analizza(frase, ALIMENTI).map((v) => v.alimento?.nome ?? null);
  it('"pizza prosciutto e funghi" è una pizza sola', () => {
    expect(nomi('pizza prosciutto e funghi')).toEqual(['Pizza prosciutto e funghi']);
    expect(nomi('pizza wurstel e patatine')).toEqual(['Pizza wurstel e patatine']);
  });
  it('dopo la pizza si aggiunge altro con la virgola', () => {
    expect(nomi('pizza margherita, birra')).toEqual(['Pizza margherita', 'Birra']);
  });
});

describe('minestra in brodo: pasta + brodo', () => {
  const ids = (frase: string) => voci(frase).map((v) => v.id);
  it('"minestra in/con brodo" diventa due voci', () => {
    expect(ids('minestra in brodo')).toEqual(['pasta-cruda', 'brodo-carne']);
    expect(ids('minestra con brodo')).toEqual(['pasta-cruda', 'brodo-carne']);
  });
  it('il tipo di brodo scritto viene riconosciuto', () => {
    expect(ids('minestrina in brodo di pollo')).toEqual(['pasta-cruda', 'brodo-pollo']);
    expect(ids('minestra in brodo vegetale')).toEqual(['pasta-cruda', 'brodo-vegetale']);
    expect(ids('minestra in brodo di dado')).toEqual(['pasta-cruda', 'brodo-dado']);
  });
  it('i grammi vanno alla pasta, i ml al brodo', () => {
    const [pasta, brodo] = analizza('80 g minestra in brodo vegetale 300 ml', ALIMENTI);
    expect(pasta).toMatchObject({ grammi: 80 });
    expect(brodo).toMatchObject({ ml: 300 });
  });
  it('nella tendina del brodo ci sono sempre tutti e 4 i brodi', () => {
    const brodo = analizza('minestra in brodo di pollo', ALIMENTI)[1]!;
    expect([brodo.alimento!.id, ...brodo.alternative.map((a) => a.id)].filter((id) => id.startsWith('brodo-')).sort()).toEqual(
      ['brodo-carne', 'brodo-dado', 'brodo-pollo', 'brodo-vegetale'],
    );
  });
  it('anche "tortellini in brodo"; "minestra di verdure" resta il minestrone', () => {
    expect(ids('tortellini in brodo')).toEqual(['tortellini', 'brodo-carne']);
    expect(ids('minestra di verdure')).toEqual(['minestrone']);
  });
});

describe('mele (nomi CREA al singolare)', () => {
  it('"mela senza buccia" trova la mela sbucciata del CREA', () => {
    expect(voci('150 g mela senza buccia')[0]).toMatchObject({ id: 'crea-007110', grammi: 150 });
    expect(voci('mela sbucciata')[0]?.id).toBe('crea-007110');
  });
  it('le varietà si trovano e hanno il peso a pezzo della mela', () => {
    expect(voci('1 mela golden')[0]).toMatchObject({ id: 'crea-007150', grammi: 182, stimato: true });
    expect(voci('mela verde')[0]?.id).toBe('crea-007160');
  });
  it('"mela" da sola resta la mela con buccia', () => {
    expect(voci('2 mele')[0]).toMatchObject({ id: 'mela', grammi: 364 });
  });
});
