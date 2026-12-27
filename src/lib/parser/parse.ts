/**
 * Parser a regole: trasforma "100g manzo, 130g patate lesse" in voci del diario.
 * Deterministico, nessuna AI: stessa frase, stesso risultato. Quando non è sicuro, chiede.
 * Le regole sono quelle della sezione "Regole di inserimento" del piano (vedi tests/parser.test.ts).
 */
import { searchFoods } from '../foods/search';
import type { Alimento } from '../foods/types';

export type StatoVoce = 'ok' | 'manca-quantita' | 'non-trovato';

export interface VoceRiconosciuta {
  /** il pezzo di frase da cui nasce la voce */
  testo: string;
  alimento: Alimento | null;
  /** altre scelte possibili per il menu di correzione */
  alternative: Alimento[];
  grammi: number | null;
  /** millilitri scritti dall'utente (solo liquidi con densità nota); i grammi ne derivano */
  ml: number | null;
  stimato: boolean;
  avvisi: string[];
  stato: StatoVoce;
  /** la quantità scritta, per ricalcolare i grammi se l'utente sceglie un altro alimento */
  quantita: Quantita | null;
}

type Unita = 'g' | 'ml' | 'cucchiaio' | 'cucchiaino' | 'fetta' | 'pezzo';

export interface Quantita {
  numero: number;
  /** null = numero senza unità ("1 banana") */
  unita: Unita | null;
  /** fattore per arrivare a g/ml (kg = 1000, etto = 100) */
  fattore: number;
}

const UNITA: Record<string, { unita: Unita; fattore: number }> = {
  g: { unita: 'g', fattore: 1 },
  gr: { unita: 'g', fattore: 1 },
  grammo: { unita: 'g', fattore: 1 },
  grammi: { unita: 'g', fattore: 1 },
  kg: { unita: 'g', fattore: 1000 },
  chilo: { unita: 'g', fattore: 1000 },
  chili: { unita: 'g', fattore: 1000 },
  hg: { unita: 'g', fattore: 100 },
  etto: { unita: 'g', fattore: 100 },
  etti: { unita: 'g', fattore: 100 },
  ml: { unita: 'ml', fattore: 1 },
  cl: { unita: 'ml', fattore: 10 },
  l: { unita: 'ml', fattore: 1000 },
  litro: { unita: 'ml', fattore: 1000 },
  litri: { unita: 'ml', fattore: 1000 },
  cucchiaio: { unita: 'cucchiaio', fattore: 1 },
  cucchiai: { unita: 'cucchiaio', fattore: 1 },
  cucchiaino: { unita: 'cucchiaino', fattore: 1 },
  cucchiaini: { unita: 'cucchiaino', fattore: 1 },
  fetta: { unita: 'fetta', fattore: 1 },
  fette: { unita: 'fetta', fattore: 1 },
  pezzo: { unita: 'pezzo', fattore: 1 },
  pezzi: { unita: 'pezzo', fattore: 1 },
};

const NUMERI_A_PAROLE: Record<string, number> = {
  un: 1,
  "un'": 1,
  uno: 1,
  una: 1,
  mezzo: 0.5,
  mezza: 0.5,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
  dieci: 10,
};

const CONNETTORI = new Set(['di', "d'", 'de', 'del', 'della', 'dei', 'delle', 'paio']);
const COTTO = new Set([
  'cotto', 'cotta', 'cotti', 'cotte',
  'lesso', 'lessa', 'lessi', 'lesse', 'lessato', 'lessata', 'lessati', 'lessate',
  'bollito', 'bollita', 'bolliti', 'bollite',
  'arrosto', 'grigliato', 'grigliata', 'grigliati', 'grigliate', 'cucinato', 'cucinata', 'cucinati', 'cucinate',
]);
const CRUDO = new Set(['crudo', 'cruda', 'crudi', 'crude']);

/** Prova a leggere una quantità a partire dal token i. Restituisce anche quanti token ha usato. */
function leggiQuantita(tokens: string[], i: number): { q: Quantita; usati: number } | null {
  const t = tokens[i];
  if (t === undefined) return null;

  let numero: number | null = null;
  let unitaAttaccata: string | undefined;

  const m = /^(\d+(?:\.\d+)?|\d+\/\d+)([a-z]+)?$/.exec(t);
  if (m) {
    const [, num, suffisso] = m;
    if (num!.includes('/')) {
      const [a, b] = num!.split('/').map(Number);
      numero = b ? a! / b : null;
    } else {
      numero = Number(num);
    }
    unitaAttaccata = suffisso;
    if (unitaAttaccata && !UNITA[unitaAttaccata]) return null; // "0%" o "3x": non è una quantità
  } else if (t in NUMERI_A_PAROLE) {
    numero = NUMERI_A_PAROLE[t]!;
    if (tokens[i + 1] === 'paio') numero = 2; // "un paio di"
  }
  if (numero === null || !Number.isFinite(numero)) return null;

  if (unitaAttaccata) {
    const u = UNITA[unitaAttaccata]!;
    return { q: { numero, unita: u.unita, fattore: u.fattore }, usati: 1 };
  }
  // unità come parola separata, saltando "paio" ("un paio di uova")
  let j = i + 1;
  if (tokens[j] === 'paio') j++;
  const u = tokens[j] !== undefined ? UNITA[tokens[j]!] : undefined;
  if (u) return { q: { numero, unita: u.unita, fattore: u.fattore }, usati: j - i + 1 };
  return { q: { numero, unita: null, fattore: 1 }, usati: j - i };
}

interface Pezzo {
  parole: string[];
  quantita: Quantita | null;
  testo: string[];
  /** le parole della quantità ("100 g"), per ricostruire il testo se il pezzo si divide */
  testoQuantita: string[];
  /** true = quantità scritta dopo il nome ("pasta 100 g") */
  quantitaDopo: boolean;
}

/** Prepara il testo: minuscolo, virgola decimale → punto, separatori uniformati. */
function prepara(frase: string): string {
  return frase
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2') // "1,5 kg" → "1.5 kg"
    .replace(/[’`]/g, "'")
    .replace(/'/g, "' ") // "d'olio" → "d' olio"
    .replace(/[\n;+]/g, ',')
    // "minestra in brodo di pollo" → la pasta e il brodo, due voci ("tortellini in brodo" → tortellini e brodo)
    .replace(/\bminestr(?:a|ina)(?=\s+(?:in|con|col|nel)\s+(?:il\s+)?brodo\b)/g, 'pasta')
    .replace(/\s+(?:in|con|col|nel)\s+(?:il\s+)?(?=brodo\b)/g, ',')
    .split(',')
    // "pane e olio" → due voci; ma in "pizza tonno e cipolla" la "e" è nel nome della pizza
    .map((s) => (/^\s*(\S+\s+)?pizz/.test(s) ? s.replace(/\s+e\s+/g, ' ') : s.replace(/\s+e\s+/g, ',')))
    .join(',')
    .replace(/[.!?](?=\s|,|$)/g, ' ');
}

/** Divide la frase in pezzi "quantità + alimento". */
function dividi(frase: string): Pezzo[] {
  const pezzi: Pezzo[] = [];

  for (const segmento of prepara(frase).split(',')) {
    const tokens = segmento.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;

    const nuovo = (): Pezzo => ({ parole: [], quantita: null, testo: [], testoQuantita: [], quantitaDopo: false });
    let corrente = nuovo();
    const chiudi = () => {
      if (corrente.parole.length > 0 || corrente.quantita) pezzi.push(corrente);
      corrente = nuovo();
    };
    // Se il segmento comincia con un nome, le quantità vanno DOPO i nomi: "pasta 100 g tonno 50 g".
    const quantitaDopo = leggiQuantita(tokens, 0) === null;

    for (let i = 0; i < tokens.length; ) {
      const letta = leggiQuantita(tokens, i);
      if (letta) {
        const parole = tokens.slice(i, i + letta.usati);
        if (quantitaDopo && corrente.parole.length > 0 && !corrente.quantita) {
          // la quantità chiude l'alimento scritto prima
          corrente.quantita = letta.q;
          corrente.quantitaDopo = true;
          corrente.testo.push(...parole);
          corrente.testoQuantita = parole;
          i += letta.usati;
          chiudi();
          continue;
        }
        // Ogni nuova quantità apre una voce, salvo la quantità scritta dopo il nome ("olio evo 5 g").
        if (corrente.quantita || (corrente.parole.length > 0 && i + letta.usati < tokens.length)) chiudi();
        corrente.quantita = letta.q;
        corrente.testo.push(...parole);
        corrente.testoQuantita = parole;
        corrente.quantitaDopo = corrente.parole.length > 0;
        i += letta.usati;
        continue;
      }
      corrente.parole.push(tokens[i]!);
      corrente.testo.push(tokens[i]!);
      i++;
    }
    chiudi();
  }

  // "Olio EVO, 5 g": un pezzo con sola quantità si unisce al pezzo precedente senza quantità.
  const uniti: Pezzo[] = [];
  for (const p of pezzi) {
    const prec = uniti[uniti.length - 1];
    const soloQuantita = p.parole.every((w) => CONNETTORI.has(w));
    if (soloQuantita && p.quantita && prec && !prec.quantita) {
      prec.quantita = p.quantita;
      prec.testo.push(...p.testo);
      prec.testoQuantita = p.testoQuantita;
      prec.quantitaDopo = true;
    } else {
      uniti.push(p);
    }
  }
  return uniti;
}

/** Sceglie l'alimento e applica la regola crudo/cotto. */
function scegliAlimento(parole: string[], alimenti: Alimento[], aCucchiai = false) {
  const avvisi: string[] = [];
  let richiesto: 'crudo' | 'cotto' | null = null;
  const nome = parole.filter((w) => {
    if (COTTO.has(w)) richiesto = 'cotto';
    else if (CRUDO.has(w)) richiesto = 'crudo';
    else return !CONNETTORI.has(w);
    return false;
  });

  const trovati = searchFoods(alimenti, nome.join(' '), 6);
  const risultati = trovati.map((r) => r.alimento);
  let alimento = risultati[0] ?? null;
  if (!alimento) return { alimento: null, alternative: [], avvisi };
  // "1 cucchiaio di parmigiano": se il primo non ha il peso a cucchiaio, si preferisce un risultato
  // quasi equivalente (nome o sinonimo che inizia con le parole scritte) che ce l'ha: il grattugiato.
  if (aCucchiai && !alimento.cucchiai) {
    const conCucchiaio = trovati.find((r) => r.alimento.cucchiai && r.punteggio >= 75);
    if (conCucchiaio) alimento = conCucchiaio.alimento;
  }

  const varianti = alimento.base ? alimenti.filter((a) => a.base === alimento!.base) : [];
  if (richiesto) {
    const giusta = varianti.find((a) => a.stato === richiesto);
    if (giusta) alimento = giusta;
    else if (richiesto === 'cotto' && alimento.stato === 'crudo') {
      avvisi.push('Versione cotta non presente in archivio: valori del crudo');
    }
  } else if (alimento.stato === 'crudo' && varianti.some((a) => a.stato === 'cotto')) {
    avvisi.push('Assunto crudo');
  }

  const alternative = [...varianti, ...risultati].filter(
    (a, idx, arr) => a.id !== alimento!.id && arr.findIndex((b) => b.id === a.id) === idx,
  );
  return { alimento, alternative, avvisi };
}

/** Grammi corrispondenti a dei millilitri, con la densità della fonte (arrotondati a 0,1 g). */
export function grammiDaMl(ml: number, alimento: Alimento): number | null {
  if (!alimento.densita) return null;
  return Math.round(ml * alimento.densita.gPerMl * 10) / 10;
}

export const AVVISO_NO_ML = 'La fonte non dà una misura in ml per questo alimento: indica i grammi';

/** Calcola i grammi dalla quantità. Mai un peso inventato: se manca il dato, chiede. */
export function calcolaGrammi(
  q: Quantita | null,
  alimento: Alimento,
): { grammi: number | null; ml: number | null; stimato: boolean; avvisi: string[] } {
  const niente = { grammi: null, ml: null, stimato: false };
  if (!q) return { ...niente, avvisi: ['Indica la quantità in grammi'] };

  switch (q.unita) {
    case 'g':
      return { grammi: q.numero * q.fattore, ml: null, stimato: false, avvisi: [] };
    case 'ml': {
      const ml = q.numero * q.fattore;
      const grammi = grammiDaMl(ml, alimento);
      if (grammi === null) return { ...niente, avvisi: [AVVISO_NO_ML] };
      return { grammi, ml, stimato: false, avvisi: [] };
    }
    case 'cucchiaio':
    case 'cucchiaino': {
      const peso = alimento.cucchiai?.[q.unita];
      if (!peso) return { ...niente, avvisi: [`Nessun peso a ${q.unita} noto: indica i grammi`] };
      return { grammi: q.numero * peso, ml: null, stimato: true, avvisi: [] };
    }
    case 'fetta':
    case 'pezzo':
    case null: {
      const porzione =
        q.unita === null
          ? (alimento.porzioni.find((p) => p.unita === 'pezzo') ?? alimento.porzioni.find((p) => p.unita === 'fetta'))
          : alimento.porzioni.find((p) => p.unita === q.unita);
      if (porzione) return { grammi: Math.round(q.numero * porzione.grammi), ml: null, stimato: true, avvisi: [] };
      if (q.unita === null && q.numero >= 20) {
        // un liquido con densità nota si misura in ml: "200 latte" = 200 ml
        if (alimento.densita) {
          return { grammi: grammiDaMl(q.numero, alimento), ml: q.numero, stimato: false, avvisi: ['Numero senza unità: interpretato come millilitri'] };
        }
        return { grammi: q.numero, ml: null, stimato: false, avvisi: ['Numero senza unità: interpretato come grammi'] };
      }
      const cosa = q.unita ?? 'pezzo';
      const indica = alimento.densita ? 'indica i ml o i grammi' : 'indica i grammi';
      return { ...niente, avvisi: [`Nessun peso a ${cosa} noto: ${indica}`] };
    }
  }
}

/** Le pizze "stima da ricetta": hanno il peso della pizza intera e sono i gusti della tendina. */
export const ePizza = (a: Pick<Alimento, 'fonte'> | null | undefined) =>
  a?.fonte.nome === 'Stima da ricetta' && !a.fonte.piatto;
export const gustiPizza = (alimenti: Alimento[]) => alimenti.filter(ePizza);

/** "Pizza" senza quantità = una pizza intera: il peso indicativo viene dalla ricetta del gusto. */
export const PIZZA_INTERA: Quantita = { numero: 1, unita: 'pezzo', fattore: 1 };

/** Quanto bene delle parole corrispondono a un alimento (0 = per niente), come le cerca scegliAlimento. */
function punteggioNome(parole: string[], alimenti: Alimento[]): number {
  const nome = parole.filter((w) => !COTTO.has(w) && !CRUDO.has(w) && !CONNETTORI.has(w));
  if (nome.length === 0) return 0;
  // "pomodoro mozzarella" trova le due parole sparse in "Pizza con pomodoro e mozzarella" (punteggio 60):
  // sono ingredienti, non una pizza. Una pizza conta solo se si scrive il suo nome ("pizza…", "margherita").
  const pizza = (a: Alimento) => ePizza(a) || /^pizz/i.test(a.nome);
  const pizzaScritta = nome.some((w) => w.startsWith('pizz')); // "pizza tonno cipolla" resta una pizza
  const buono = searchFoods(alimenti, nome.join(' '), 6).find(
    (r) => pizzaScritta || !(r.punteggio <= 60 && pizza(r.alimento)),
  );
  return buono?.punteggio ?? 0;
}

/**
 * Senza virgole: "pasta tonno insalata" non è un alimento, ma sono tre alimenti di fila.
 * Si divide solo se la frase intera non corrisponde bene a nulla e OGNI parte trova un alimento
 * (scegliendo ogni volta il nome più lungo possibile: "insalata mista" resta insieme).
 * Altrimenti resta com'è e l'app chiede, come prima.
 */
/** parole che legano un nome al successivo ("pasta al pomodoro"): un alimento non comincia né finisce così */
const LEGAMI = new Set([
  ...CONNETTORI, 'al', 'alla', 'alle', 'allo', 'ai', 'agli', "all'", 'con', 'in', 'su', 'sul', 'sulla', 'senza', 'e',
]);

function separaSenzaVirgole(p: Pezzo, alimenti: Alimento[]): Pezzo[] {
  if (p.parole.length < 2 || punteggioNome(p.parole, alimenti) >= 60) return [p];
  const buono = (parole: string[]) =>
    !LEGAMI.has(parole[0]!) && !LEGAMI.has(parole[parole.length - 1]!) && punteggioNome(parole, alimenti) >= 60;
  const gruppi: string[][] = [];
  let i = 0;
  while (i < p.parole.length) {
    let fine = p.parole.length;
    while (fine > i && !buono(p.parole.slice(i, fine))) fine--;
    if (fine === i) return [p]; // una parte non si riconosce: meglio non indovinare
    gruppi.push(p.parole.slice(i, fine));
    i = fine;
  }
  if (gruppi.length < 2) return [p];
  // la quantità va all'alimento a cui è scritta accanto: il primo ("2 uova pane") o l'ultimo ("pane uova 2")
  const conQuantita = p.quantitaDopo ? gruppi.length - 1 : 0;
  return gruppi.map((parole, k) => {
    const q = p.quantita && k === conQuantita;
    const testo = q ? (p.quantitaDopo ? [...parole, ...p.testoQuantita] : [...p.testoQuantita, ...parole]) : [...parole];
    return {
      parole,
      quantita: q ? p.quantita : null,
      testo,
      testoQuantita: q ? p.testoQuantita : [],
      quantitaDopo: q ? p.quantitaDopo : false,
    };
  });
}

/** Analizza una frase e restituisce le voci riconosciute, nell'ordine in cui sono scritte. */
export function analizza(frase: string, alimenti: Alimento[]): VoceRiconosciuta[] {
  return dividi(frase).flatMap((p) => separaSenzaVirgole(p, alimenti)).map((p) => {
    const testo = p.testo.join(' ').replace(/' /g, "'");
    const u = p.quantita?.unita;
    const scelta = scegliAlimento(p.parole, alimenti, u === 'cucchiaio' || u === 'cucchiaino');
    if (ePizza(scelta.alimento)) {
      // tutti i gusti nella tendina, nell'ordine dell'archivio; senza quantità si parte dalla pizza intera
      scelta.alternative = gustiPizza(alimenti).filter((a) => a.id !== scelta.alimento!.id);
      if (!p.quantita) p.quantita = PIZZA_INTERA;
    }
    if (scelta.alimento?.id.startsWith('brodo-')) {
      // tutti e 4 i brodi nella tendina (carne, pollo, vegetale, dado), qualunque sia stato scritto
      const brodi = alimenti.filter((a) => a.id.startsWith('brodo-') && a.id !== scelta.alimento!.id);
      scelta.alternative = [...brodi, ...scelta.alternative.filter((a) => !a.id.startsWith('brodo-'))];
    }
    if (!scelta.alimento) {
      return {
        testo,
        alimento: null,
        alternative: [],
        grammi: null,
        ml: null,
        stimato: false,
        avvisi: ['Alimento non trovato'],
        stato: 'non-trovato' as const,
        quantita: p.quantita,
      };
    }
    const g = calcolaGrammi(p.quantita, scelta.alimento);
    return {
      testo,
      alimento: scelta.alimento,
      alternative: scelta.alternative,
      grammi: g.grammi,
      ml: g.ml,
      stimato: g.stimato,
      avvisi: [...scelta.avvisi, ...g.avvisi],
      stato: g.grammi === null ? ('manca-quantita' as const) : ('ok' as const),
      quantita: p.quantita,
    };
  });
}
