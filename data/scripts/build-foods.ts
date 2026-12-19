/**
 * Genera src/lib/foods/foods.json dalla tabella ufficiale USDA FoodData Central (SR Legacy, aprile 2018).
 *
 * Uso:  node data/scripts/build-foods.ts
 * Richiede i CSV SR Legacy scaricati da fdc.nal.usda.gov (vedi csvDir sotto; non vanno caricati su GitHub).
 *
 * Regole: nessun valore scritto a mano. Un nutriente assente resta null ("sconosciuto").
 * Lo script si ferma se un ID non esiste o se la descrizione USDA non coincide con quella attesa.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv, parseCsvLine } from './csv.ts';
import type { Alimento, ArchivioAlimenti, Nutrienti, Porzione, Stato } from '../../src/lib/foods/types.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// I CSV USDA (40 MB) stanno FUORI dal progetto, in Progetti/usda-raw, così non finiscono su GitHub.
// Si può indicare un'altra cartella come argomento: node data/scripts/build-foods.ts <cartella-csv>
const csvDir =
  process.argv[2] ?? join(root, '..', 'usda-raw', 'csv', 'FoodData_Central_sr_legacy_food_csv_2018-04');
const DATASET = 'SR Legacy (aprile 2018)';

/** ID dei nutrienti USDA (tabella nutrient.csv). */
const NUTRIENT_IDS: Record<keyof Nutrienti, string> = {
  kcal: '1008', // Energy, KCAL
  proteine: '1003', // Protein, G
  carboidrati: '1005', // Carbohydrate, by difference, G
  zuccheri: '2000', // Sugars, Total, G
  grassi: '1004', // Total lipid (fat), G
  fibra: '1079', // Fiber, total dietary, G
  sodio: '1093', // Sodium, Na, MG
};

interface Selezione {
  id: string;
  fdcId: number;
  usda: string;
  nome: string;
  sinonimi: string[];
  stato: Stato;
  base?: string;
  porzioni?: { unita: 'pezzo' | 'fetta'; modifier: string }[];
  cucchiai?: { cucchiaio: number; cucchiaino: number; fonte: string };
}

const read = (file: string) => readFileSync(join(csvDir, file), 'utf8');
const errors: string[] = [];

const selezione: Selezione[] = JSON.parse(readFileSync(join(root, 'data', 'selezione-usda.json'), 'utf8')).alimenti;
const wanted = new Set(selezione.map((s) => String(s.fdcId)));

// Controlli sull'elenco curato
const ids = new Set<string>();
for (const s of selezione) {
  if (ids.has(s.id)) errors.push(`id duplicato: ${s.id}`);
  ids.add(s.id);
}
if (wanted.size !== selezione.length) errors.push('lo stesso fdcId compare due volte');

// Descrizioni ufficiali
const foods = new Map(parseCsv(read('food.csv')).map((r) => [r.fdc_id, r]));

// Nutrienti: il file è grande (36 MB), si leggono solo le righe degli alimenti scelti.
const nutrients = new Map<string, Map<string, number>>();
const nutrientLines = read('food_nutrient.csv').split(/\r?\n/);
const nHeader = parseCsvLine(nutrientLines[0] ?? '');
const col = (name: string) => nHeader.indexOf(name);
const [cFdc, cNut, cAmount] = [col('fdc_id'), col('nutrient_id'), col('amount')];
for (const line of nutrientLines.slice(1)) {
  if (!line) continue;
  const quotedId = line.split(',', 3)[1]?.replaceAll('"', '');
  if (!quotedId || !wanted.has(quotedId)) continue;
  const v = parseCsvLine(line);
  const fdc = v[cFdc] as string;
  const amount = v[cAmount];
  if (amount === undefined || amount === '') continue; // vuoto = sconosciuto
  if (!nutrients.has(fdc)) nutrients.set(fdc, new Map());
  nutrients.get(fdc)!.set(v[cNut] as string, Number(amount));
}

// Porzioni
const portions = parseCsv(read('food_portion.csv')).filter((p) => wanted.has(p.fdc_id ?? ''));

const alimenti: Alimento[] = selezione.map((s) => {
  const fdc = String(s.fdcId);
  const food = foods.get(fdc);
  if (!food) {
    errors.push(`${s.id}: fdcId ${fdc} non esiste in SR Legacy`);
  } else if (food.description !== s.usda) {
    errors.push(`${s.id}: descrizione diversa.\n   attesa:  ${s.usda}\n   trovata: ${food.description}`);
  }

  const values = nutrients.get(fdc) ?? new Map<string, number>();
  const per100g = Object.fromEntries(
    Object.entries(NUTRIENT_IDS).map(([key, nid]) => [key, values.has(nid) ? values.get(nid)! : null]),
  ) as unknown as Nutrienti;
  if (per100g.kcal === null || per100g.proteine === null) {
    errors.push(`${s.id}: mancano kcal o proteine in USDA`);
  }

  const porzioni: Porzione[] = (s.porzioni ?? []).map((p) => {
    const matches = portions.filter((r) => r.fdc_id === fdc && r.modifier === p.modifier);
    if (matches.length !== 1) {
      errors.push(`${s.id}: porzione "${p.modifier}" trovata ${matches.length} volte (attesa 1)`);
      return { unita: p.unita, grammi: NaN, descrizioneFonte: p.modifier, stimato: true };
    }
    return { unita: p.unita, grammi: Number(matches[0]!.gram_weight), descrizioneFonte: p.modifier, stimato: true };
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
    fonte: {
      nome: 'USDA FoodData Central',
      dataset: DATASET,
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
  fonte: `U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, ${DATASET}. fdc.nal.usda.gov`,
  alimenti,
};
const out = join(root, 'src', 'lib', 'foods', 'foods.json');
writeFileSync(out, JSON.stringify(archivio, null, 2) + '\n', 'utf8');

const unknown = alimenti.flatMap((a) =>
  Object.entries(a.per100g)
    .filter(([, v]) => v === null)
    .map(([k]) => `${a.id}.${k}`),
);
console.log(`OK: ${alimenti.length} alimenti scritti in src/lib/foods/foods.json`);
console.log(`Valori sconosciuti (assenti in USDA, lasciati vuoti): ${unknown.length ? unknown.join(', ') : 'nessuno'}`);
