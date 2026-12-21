/**
 * Genera src/lib/foods/foods.json da due tabelle ufficiali USDA FoodData Central:
 *  - SR Legacy (aprile 2018): alimenti singoli (verdure, carne, formaggi...)
 *  - FNDDS (Survey Foods, ottobre 2024): piatti e bevande come vengono consumati (pizza, lasagne, cappuccino...)
 *
 * Uso:  node data/scripts/build-foods.ts
 * Richiede i CSV scaricati da fdc.nal.usda.gov (vedi le cartelle sotto; non vanno caricati su GitHub).
 *
 * Regole: nessun valore scritto a mano. Un nutriente assente resta null ("sconosciuto").
 * Lo script si ferma se un ID non esiste, se la descrizione USDA non contiene il testo atteso,
 * o se una porzione o una misura in volume non si trova.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv, parseCsvLine } from './csv.ts';
import type { Alimento, ArchivioAlimenti, Densita, Nutrienti, Porzione, Stato } from '../../src/lib/foods/types.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// I CSV USDA stanno FUORI dal progetto, in Progetti/usda-raw, così non finiscono su GitHub.
const raw = join(root, '..', 'usda-raw');

type Tabella = 'sr' | 'fndds';
const TABELLE: Record<Tabella, { cartella: string; dataset: string }> = {
  sr: { cartella: join(raw, 'csv', 'FoodData_Central_sr_legacy_food_csv_2018-04'), dataset: 'SR Legacy (aprile 2018)' },
  fndds: {
    cartella: join(raw, 'fndds', 'csv', 'FoodData_Central_survey_food_csv_2024-10-31'),
    dataset: 'FNDDS, Survey Foods (ottobre 2024)',
  },
};

/** Nutrienti USDA: id (nutrient.csv) e "nutrient_nbr", che FNDDS usa al posto dell'id. */
const NUTRIENTI: Record<keyof Nutrienti, { id: string; nbr: string }> = {
  kcal: { id: '1008', nbr: '208' }, // Energy, KCAL
  proteine: { id: '1003', nbr: '203' }, // Protein, G
  carboidrati: { id: '1005', nbr: '205' }, // Carbohydrate, by difference, G
  zuccheri: { id: '2000', nbr: '269' }, // Sugars, Total, G
  grassi: { id: '1004', nbr: '204' }, // Total lipid (fat), G
  fibra: { id: '1079', nbr: '291' }, // Fiber, total dietary, G
  sodio: { id: '1093', nbr: '307' }, // Sodium, Na, MG
};

/** Volumi delle misure americane in millilitri (definizioni di legge USA, non stime). */
const ML_PER_MISURA: Record<string, number> = {
  cup: 236.5882365,
  'fl oz': 29.5735296,
  tablespoon: 14.7867648,
  tbsp: 14.7867648,
  tsp: 4.92892159,
  teaspoon: 4.92892159,
};

interface Selezione {
  id: string;
  tabella?: Tabella;
  fdcId: number;
  /** testo che la descrizione USDA ufficiale deve contenere (controllo contro ID sbagliati) */
  usda: string;
  nome: string;
  sinonimi: string[];
  stato: Stato;
  base?: string;
  /** "modifier" (SR Legacy) o "portion_description" (FNDDS) della riga porzione USDA da usare */
  porzioni?: { unita: 'pezzo' | 'fetta'; modifier: string }[];
  cucchiai?: { cucchiaio: number; cucchiaino: number; fonte: string };
  /** riga porzione USDA in volume da cui ricavare i grammi per millilitro, es. "cup" o "1 fl oz" */
  ml?: string;
}

const errors: string[] = [];
const selezione: Selezione[] = JSON.parse(readFileSync(join(root, 'data', 'selezione-usda.json'), 'utf8')).alimenti;

const ids = new Set<string>();
for (const s of selezione) {
  if (ids.has(s.id)) errors.push(`id duplicato: ${s.id}`);
  ids.add(s.id);
}

interface DatiTabella {
  foods: Map<string, Record<string, string>>;
  nutrients: Map<string, Map<string, number>>;
  portions: Record<string, string>[];
}

/** Legge da una tabella USDA solo le righe degli alimenti scelti (food_nutrient.csv è molto grande). */
function leggiTabella(tabella: Tabella): DatiTabella {
  const scelti = selezione.filter((s) => (s.tabella ?? 'sr') === tabella);
  const wanted = new Set(scelti.map((s) => String(s.fdcId)));
  if (wanted.size !== scelti.length) errors.push(`${tabella}: lo stesso fdcId compare due volte`);
  const read = (file: string) => readFileSync(join(TABELLE[tabella].cartella, file), 'utf8');

  const foods = new Map(parseCsv(read('food.csv')).map((r) => [r.fdc_id!, r]));
  const nutrients = new Map<string, Map<string, number>>();
  const lines = read('food_nutrient.csv').split(/\r?\n/);
  const header = parseCsvLine(lines[0] ?? '');
  const [cFdc, cNut, cAmount] = ['fdc_id', 'nutrient_id', 'amount'].map((n) => header.indexOf(n));
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const quotedId = line.split(',', 3)[1]?.replaceAll('"', '');
    if (!quotedId || !wanted.has(quotedId)) continue;
    const v = parseCsvLine(line);
    const amount = v[cAmount!];
    if (amount === undefined || amount === '') continue; // vuoto = sconosciuto
    const fdc = v[cFdc!]!;
    if (!nutrients.has(fdc)) nutrients.set(fdc, new Map());
    nutrients.get(fdc)!.set(v[cNut!]!, Number(amount));
  }
  const portions = parseCsv(read('food_portion.csv')).filter((p) => wanted.has(p.fdc_id ?? ''));
  return { foods, nutrients, portions };
}

const dati: Record<Tabella, DatiTabella> = { sr: leggiTabella('sr'), fndds: leggiTabella('fndds') };

/** La riga porzione indicata: in SR Legacy si cerca nel campo "modifier", in FNDDS nella descrizione. */
function trovaPorzione(s: Selezione, testo: string): Record<string, string> | null {
  const d = dati[s.tabella ?? 'sr'];
  const fdc = String(s.fdcId);
  const matches = d.portions.filter(
    (r) => r.fdc_id === fdc && (s.tabella === 'fndds' ? r.portion_description === testo : r.modifier === testo),
  );
  if (matches.length !== 1) {
    errors.push(`${s.id}: porzione "${testo}" trovata ${matches.length} volte (attesa 1)`);
    return null;
  }
  return matches[0]!;
}

function calcolaDensita(s: Selezione): Densita | null {
  if (!s.ml) return null;
  const riga = trovaPorzione(s, s.ml);
  if (!riga) return null;
  // SR: amount=1, modifier="cup". FNDDS: amount vuoto, descrizione "1 cup" o "1 fl oz".
  const m = /^(\d+(?:\.\d+)?)?\s*(.+)$/.exec(s.tabella === 'fndds' ? riga.portion_description! : riga.modifier!);
  const quante = Number(riga.amount || m?.[1] || 1);
  // "cup (8 fl oz)" → "cup", "1 fl oz (NFS)" → "fl oz", "cup, fluid (yields 2 cups whipped)" → "cup"
  const misura = (m?.[2] ?? '').replace(/\(.*?\)/g, '').replace(/,.*$/, '').trim();
  const ml = ML_PER_MISURA[misura];
  if (!ml) {
    errors.push(`${s.id}: misura "${s.ml}" non è un volume conosciuto`);
    return null;
  }
  const gPerMl = Number(riga.gram_weight) / (quante * ml);
  if (!(gPerMl > 0.5 && gPerMl < 2)) errors.push(`${s.id}: densità ${gPerMl} g/ml fuori scala, controllare`);
  return { gPerMl: Math.round(gPerMl * 1000) / 1000, descrizioneFonte: `${s.ml} = ${riga.gram_weight} g` };
}

const alimenti: Alimento[] = selezione.map((s) => {
  const tabella = s.tabella ?? 'sr';
  const d = dati[tabella];
  const fdc = String(s.fdcId);
  const food = d.foods.get(fdc);
  if (!food) errors.push(`${s.id}: fdcId ${fdc} non esiste in ${TABELLE[tabella].dataset}`);
  else if (!food.description!.includes(s.usda)) {
    errors.push(`${s.id}: descrizione diversa.\n   attesa:  ${s.usda}\n   trovata: ${food.description}`);
  }

  const values = d.nutrients.get(fdc) ?? new Map<string, number>();
  const chiave = tabella === 'fndds' ? 'nbr' : 'id';
  const per100g = Object.fromEntries(
    Object.entries(NUTRIENTI).map(([k, n]) => [k, values.has(n[chiave]) ? values.get(n[chiave])! : null]),
  ) as unknown as Nutrienti;
  if (per100g.kcal === null || per100g.proteine === null) errors.push(`${s.id}: mancano kcal o proteine in USDA`);

  const porzioni: Porzione[] = (s.porzioni ?? []).map((p) => {
    const riga = trovaPorzione(s, p.modifier);
    return { unita: p.unita, grammi: riga ? Number(riga.gram_weight) : NaN, descrizioneFonte: p.modifier, stimato: true };
  });

  return {
    id: s.id,
    nome: s.nome,
    sinonimi: s.sinonimi,
    stato: s.stato,
    base: s.base ?? null,
    per100g,
    porzioni,
    cucchiai: s.cucchiai ?? null,
    densita: calcolaDensita(s),
    fonte: {
      nome: 'USDA FoodData Central',
      dataset: TABELLE[tabella].dataset,
      fdcId: s.fdcId,
      descrizione: food?.description ?? '',
      url: `https://fdc.nal.usda.gov/food-details/${s.fdcId}/nutrients`,
    },
  };
});

if (errors.length > 0) {
  console.error(`ERRORE: ${errors.length} problemi, foods.json NON aggiornato:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

const archivio: ArchivioAlimenti = {
  generatoIl: new Date().toISOString().slice(0, 10),
  fonte: `U.S. Department of Agriculture, Agricultural Research Service. FoodData Central: ${TABELLE.sr.dataset}; ${TABELLE.fndds.dataset}. fdc.nal.usda.gov`,
  alimenti,
};
writeFileSync(join(root, 'src', 'lib', 'foods', 'foods.json'), JSON.stringify(archivio, null, 2) + '\n', 'utf8');

const unknown = alimenti.flatMap((a) =>
  Object.entries(a.per100g)
    .filter(([, v]) => v === null)
    .map(([k]) => `${a.id}.${k}`),
);
const conMl = alimenti.filter((a) => a.densita);
console.log(`OK: ${alimenti.length} alimenti scritti in src/lib/foods/foods.json`);
console.log(`  da SR Legacy: ${selezione.filter((s) => (s.tabella ?? 'sr') === 'sr').length}, da FNDDS: ${selezione.filter((s) => s.tabella === 'fndds').length}`);
console.log(`  misurabili in ml: ${conMl.map((a) => `${a.id} ${a.densita!.gPerMl}`).join(', ')}`);
console.log(`Valori sconosciuti (assenti in USDA, lasciati vuoti): ${unknown.length ? unknown.join(', ') : 'nessuno'}`);
