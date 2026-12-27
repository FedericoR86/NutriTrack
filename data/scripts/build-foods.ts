/**
 * Genera src/lib/foods/foods.json. Fonti, in ordine di precedenza:
 *  - CREA, Tabelle di composizione degli alimenti 2019 (data/crea.json, citata in app);
 *  - USDA FoodData Central per ciò che il CREA non ha, e per pesi a pezzo e densità;
 *  - stime da ricetta per le pizze.
 * Due tabelle ufficiali USDA FoodData Central:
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
  /**
   * Righe porzione USDA in tbsp/tsp da cui ricavare il peso di cucchiaio e cucchiaino.
   * Se c'è una sola delle due, l'altra si ricava con 1 tbsp = 3 tsp (definizione delle misure USA).
   * "diviso": la riga vale più cucchiai, es. "serving 2 TBSP" → diviso 2.
   */
  cucchiaiUsda?: { cucchiaio?: string; cucchiaino?: string; diviso?: number };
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
function leggiTabella(tabella: Tabella, extra: number[] = []): DatiTabella {
  const scelti = selezione.filter((s) => (s.tabella ?? 'sr') === tabella);
  const wanted = new Set(scelti.map((s) => String(s.fdcId)));
  if (wanted.size !== scelti.length) errors.push(`${tabella}: lo stesso fdcId compare due volte`);
  for (const id of extra) wanted.add(String(id)); // righe lette solo per i piatti (es. il sodio del polpo)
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

// ---- Piatti stimati da ricetta (data/ricette-piatti.json): letti qui perché possono chiedere righe USDA in più ----
type QuantitaIngrediente = number | { lordo: number } | { pezzi: number; come?: string } | { cucchiai?: number; cucchiaini?: number };
interface RicettaPiatto {
  id: string;
  nome: string;
  sinonimi: string[];
  persone: number;
  nota: string;
  riferimento: string;
  url: string;
  trascurati: string;
  acquaDelRiso?: { crudo: string; cotto: string };
  sodioDa?: Record<string, { fdcId: number; usda: string }>;
  ingredienti: Record<string, QuantitaIngrediente>;
}
const ricettePiatti: RicettaPiatto[] = JSON.parse(readFileSync(join(root, 'data', 'ricette-piatti.json'), 'utf8')).piatti;
const sodioUsda = ricettePiatti.flatMap((r) => Object.values(r.sodioDa ?? {}).map((s) => s.fdcId));

const dati: Record<Tabella, DatiTabella> = { sr: leggiTabella('sr', sodioUsda), fndds: leggiTabella('fndds') };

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

/** Peso di cucchiaio e cucchiaino dalle righe porzione USDA (arrotondato a 0,1 g). */
function calcolaCucchiai(s: Selezione): Alimento['cucchiai'] {
  if (s.cucchiai && s.cucchiaiUsda) errors.push(`${s.id}: indicare cucchiai OPPURE cucchiaiUsda, non tutti e due`);
  if (s.cucchiai) return s.cucchiai;
  const c = s.cucchiaiUsda;
  if (!c) return null;
  const peso = (testo: string) => {
    const r = trovaPorzione(s, testo);
    if (!r) return null;
    return Number(r.gram_weight) / Number(r.amount || 1) / (c.diviso ?? 1);
  };
  const tbsp = c.cucchiaio ? peso(c.cucchiaio) : null;
  const tsp = c.cucchiaino ? peso(c.cucchiaino) : null;
  if (tbsp === null && tsp === null) {
    errors.push(`${s.id}: nessuna riga cucchiaio/cucchiaino trovata`);
    return null;
  }
  const t1 = (x: number) => Math.round(x * 10) / 10;
  const righe = [c.cucchiaio && `"${c.cucchiaio}"`, c.cucchiaino && `"${c.cucchiaino}"`].filter(Boolean).join(' e ');
  const derivato = tbsp === null || tsp === null ? '; l\'altra misura da 1 cucchiaio = 3 cucchiaini' : '';
  return {
    cucchiaio: t1(tbsp ?? tsp! * 3),
    cucchiaino: t1(tsp ?? tbsp! / 3),
    fonte: `USDA ${s.fdcId}, porzione ${righe}${derivato}`,
  };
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
  // Carboidrati come sulle etichette italiane e nel CREA: senza fibra. USDA "by difference" la include.
  if (per100g.carboidrati !== null && per100g.fibra !== null) {
    per100g.carboidrati = Math.max(0, Math.round((per100g.carboidrati - per100g.fibra) * 100) / 100);
  }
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
    cucchiai: calcolaCucchiai(s),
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

// ---- CREA: Tabelle di composizione degli alimenti (data/crea.json, da estrai-crea.ts) ----
// 1) Gli alimenti abbinati a mano (data/abbinamenti-crea.json) prendono i valori CREA;
//    pesi a pezzo, cucchiai e densità restano quelli USDA.
// 2) Tutti gli altri alimenti CREA vengono aggiunti in fondo all'archivio, col nome CREA.
interface SchedaCrea {
  codice: string;
  nome: string;
  categoria: string;
  porzione: number | null;
  /** percentuale di parte edibile (es. cozze 32 = il guscio è il 68%) */
  parteEdibile: number;
  per100g: Nutrienti;
  url: string;
}
const crea: { fonte: string; schede: SchedaCrea[] } = JSON.parse(readFileSync(join(root, 'data', 'crea.json'), 'utf8'));
const schedaCrea = new Map(crea.schede.map((s) => [s.codice, s]));
const abbinamenti: Record<string, string> = JSON.parse(
  readFileSync(join(root, 'data', 'abbinamenti-crea.json'), 'utf8'),
).abbinamenti;

const fonteCrea = (s: SchedaCrea, misureUsda: { fdcId: number; url: string } | null) => ({
  nome: 'CREA' as const,
  codice: s.codice,
  descrizione: s.nome,
  categoria: s.categoria,
  porzioneCrea: s.porzione,
  url: s.url,
  misureUsda,
});
const usati = new Set<string>();
for (const [id, codice] of Object.entries(abbinamenti)) {
  const a = alimenti.find((x) => x.id === id);
  const s = schedaCrea.get(codice);
  if (!a) errors.push(`abbinamenti CREA: alimento "${id}" non esiste`);
  if (!s) errors.push(`abbinamenti CREA: codice ${codice} (per ${id}) non è in data/crea.json`);
  if (!a || !s || a.fonte.nome !== 'USDA FoodData Central') continue;
  if (s.per100g.kcal === null || s.per100g.proteine === null) errors.push(`CREA ${codice}: mancano kcal o proteine`);
  usati.add(codice);
  const misure = a.porzioni.length > 0 || a.densita || a.cucchiai ? { fdcId: a.fonte.fdcId, url: a.fonte.url } : null;
  a.per100g = { ...s.per100g };
  a.fonte = fonteCrea(s, misure);
}

/** Stato dal nome CREA: "cotto, bollito", "fritte", "al forno"… = cotto; "crudo"/"fresco" = crudo. */
function statoCrea(nome: string, categoria: string): Stato {
  const n = nome.toLowerCase();
  if (/\b(cott[oaie]|bollit[oaie]|arrost[oaie]|arrostit[oaie]|fritt[oaie]|al forno|in padella|al microonde|al vapore|grigliat[oaie]|in camicia|alla coque|sodo)\b/.test(n)) return 'cotto';
  if (/\b(crud[oaie]|fresc[oaie]|fresch[ei])\b/.test(n)) return 'crudo';
  if (/frutta|verdure|ortaggi|carni fresche/i.test(categoria)) return 'crudo';
  return 'pronto';
}
const nuoviCrea: Alimento[] = crea.schede
  .filter((s) => !usati.has(s.codice))
  .filter((s) => {
    const ok = s.per100g.kcal !== null && s.per100g.proteine !== null;
    if (!ok) console.warn(`  CREA ${s.codice} ${s.nome}: senza kcal o proteine, non aggiunto`);
    return ok;
  })
  .map((s) => ({
    id: `crea-${s.codice.toLowerCase()}`,
    nome: s.nome.replace(/^"\|(.*)\|"$/, '$1').replace(/""/g, '"'),
    sinonimi: [],
    stato: statoCrea(s.nome, s.categoria),
    base: null,
    per100g: { ...s.per100g },
    porzioni: [],
    cucchiai: null,
    densita: null,
    fonte: fonteCrea(s, null),
  }));
// nomi più semplici per alcuni alimenti CREA (data/abbinamenti-crea.json → "nomi"); il nome CREA resta nella fonte
const nomiCrea: Record<string, { nome: string; sinonimi: string[]; pezzoCome?: string }> = JSON.parse(
  readFileSync(join(root, 'data', 'abbinamenti-crea.json'), 'utf8'),
).nomi ?? {};
for (const [codice, n] of Object.entries(nomiCrea)) {
  const a = nuoviCrea.find((x) => x.fonte.nome === 'CREA' && x.fonte.codice === codice);
  if (!a) errors.push(`nomi CREA: codice ${codice} non è tra gli alimenti CREA aggiunti`);
  else {
    a.nome = n.nome;
    a.sinonimi = n.sinonimi;
    // "1 mela golden": il CREA non dà il peso a pezzo, si usa quello (USDA) dell'alimento indicato
    if (n.pezzoCome) {
      const da = alimenti.find((x) => x.id === n.pezzoCome);
      const pezzo = da?.porzioni.find((p) => p.unita === 'pezzo');
      if (!da || !pezzo) errors.push(`nomi CREA: ${codice} pezzoCome "${n.pezzoCome}" non ha un peso a pezzo`);
      else a.porzioni = [{ ...pezzo, descrizioneFonte: `come ${da.nome}: ${pezzo.descrizioneFonte}`, stimato: true }];
    }
  }
}
for (const a of nuoviCrea) {
  if (ids.has(a.id)) errors.push(`id duplicato: ${a.id}`);
  ids.add(a.id);
}

// ---- Pizze italiane: stima da ricetta (data/ricette-pizze.json) ----
// Non esistono valori ufficiali per i gusti italiani: ogni pizza è la somma dei suoi ingredienti crudi,
// con i valori degli ingredienti presi dall'archivio qui sopra (nessun numero nutrizionale scritto a mano).
interface RicettePizze {
  fonti: Record<'stg' | 'fvg', { testo: string; url: string }>;
  impasto: { ingredienti: Record<string, number> };
  base: { nota: string; ingredienti: Record<string, number> };
  pizze: {
    id: string;
    nome: string;
    fonte: 'stg' | 'fvg' | 'adattata';
    nota?: string;
    sinonimi: string[];
    ingredienti: Record<string, number>;
  }[];
}
const ricette: RicettePizze = JSON.parse(readFileSync(join(root, 'data', 'ricette-pizze.json'), 'utf8'));
const perId = new Map(alimenti.map((a) => [a.id, a]));

/** Espande "impasto" e "base" negli ingredienti veri, in grammi. */
function espandi(ingr: Record<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  const aggiungi = (id: string, g: number) => out.set(id, (out.get(id) ?? 0) + g);
  for (const [id, g] of Object.entries(ingr)) {
    if (id === 'base') {
      for (const [bid, bg] of espandi(ricette.base.ingredienti)) aggiungi(bid, bg * g);
    } else if (id === 'impasto') {
      const tot = Object.values(ricette.impasto.ingredienti).reduce((s, x) => s + x, 0);
      for (const [iid, ig] of Object.entries(ricette.impasto.ingredienti)) aggiungi(iid, (ig / tot) * g);
    } else aggiungi(id, g);
  }
  return out;
}

const tondo = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
const pizze: Alimento[] = ricette.pizze.map((p) => {
  if (ids.has(p.id)) errors.push(`pizza ${p.id}: id già usato nell'archivio USDA`);
  ids.add(p.id);
  const ingr = espandi(p.ingredienti);
  for (const id of ingr.keys()) if (!perId.has(id)) errors.push(`pizza ${p.id}: ingrediente "${id}" non è nell'archivio`);
  const peso = [...ingr.values()].reduce((s, g) => s + g, 0);
  const per100g = Object.fromEntries(
    (Object.keys(NUTRIENTI) as (keyof Nutrienti)[]).map((k) => {
      let tot = 0;
      for (const [id, g] of ingr) {
        const v = perId.get(id)?.per100g[k];
        if (v === null || v === undefined) return [k, null]; // un ingrediente sconosciuto rende sconosciuto il totale
        tot += (v * g) / 100;
      }
      return [k, tondo((tot / peso) * 100, k === 'sodio' ? 0 : 2)];
    }),
  ) as unknown as Nutrienti;
  const pesoPizza = Math.round(peso);
  const fonti = p.fonte === 'adattata' ? ['stg', 'fvg'] : p.fonte === 'fvg' ? ['stg', 'fvg'] : ['stg'];
  return {
    id: p.id,
    nome: p.nome,
    sinonimi: p.sinonimi,
    stato: 'pronto',
    base: null,
    per100g,
    porzioni: [
      { unita: 'pezzo', grammi: pesoPizza, descrizioneFonte: `1 pizza intera = ${pesoPizza} g di ingredienti crudi`, stimato: true },
    ],
    cucchiai: null,
    densita: null,
    fonte: {
      nome: 'Stima da ricetta',
      tipo: p.fonte,
      nota: p.nota ?? ricette.base.nota,
      riferimenti: fonti.map((f) => ricette.fonti[f as 'stg' | 'fvg'].testo),
      url: ricette.fonti[p.fonte === 'stg' ? 'stg' : 'fvg'].url,
      ingredienti: [...ingr].map(([id, g]) => ({ id, nome: perId.get(id)?.nome ?? id, grammi: tondo(g, 1) })),
    },
  };
});
// ---- Piatti stimati da ricetta (paella...) ----
// Come le pizze: somma degli ingredienti con i valori dell'archivio. In più si dichiara come si
// arriva ai grammi (peso lordo → parte edibile CREA, pezzi, cucchiai) e l'acqua che assorbe il riso.
const piatti: Alimento[] = ricettePiatti.map((r) => {
  if (ids.has(r.id)) errors.push(`piatto ${r.id}: id già usato nell'archivio`);
  ids.add(r.id);
  const ingr = new Map<string, number>();
  const dettagli: string[] = [];
  for (const [id, q] of Object.entries(r.ingredienti)) {
    const a = perId.get(id);
    if (!a) {
      errors.push(`piatto ${r.id}: ingrediente "${id}" non è nell'archivio`);
      continue;
    }
    let g: number | null = null;
    if (typeof q === 'number') g = q;
    else if ('lordo' in q) {
      const scheda = a.fonte.nome === 'CREA' ? schedaCrea.get(a.fonte.codice) : undefined;
      if (!scheda) errors.push(`piatto ${r.id}: "${id}" ha il peso lordo ma non è un alimento CREA (manca la parte edibile)`);
      else {
        g = (q.lordo * scheda.parteEdibile) / 100;
        dettagli.push(`${id}: ${q.lordo} g lordi × ${scheda.parteEdibile}% parte edibile CREA`);
      }
    } else if ('pezzi' in q) {
      const pezzo = perId.get(q.come ?? id)?.porzioni.find((p) => p.unita === 'pezzo');
      if (!pezzo) errors.push(`piatto ${r.id}: "${q.come ?? id}" non ha un peso a pezzo`);
      else {
        g = q.pezzi * pezzo.grammi;
        dettagli.push(`${id}: ${q.pezzi} × ${pezzo.grammi} g (pezzo di ${q.come ?? id})`);
      }
    } else {
      if (!a.cucchiai) errors.push(`piatto ${r.id}: "${id}" non ha il peso a cucchiaio`);
      else {
        g = (q.cucchiai ?? 0) * a.cucchiai.cucchiaio + (q.cucchiaini ?? 0) * a.cucchiai.cucchiaino;
        dettagli.push(`${id}: ${q.cucchiai ?? 0} cucchiai × ${a.cucchiai.cucchiaio} g + ${q.cucchiaini ?? 0} cucchiaini × ${a.cucchiai.cucchiaino} g`);
      }
    }
    if (g !== null) ingr.set(id, (ingr.get(id) ?? 0) + g);
  }
  if (r.acquaDelRiso) {
    const crudo = perId.get(r.acquaDelRiso.crudo)?.per100g.kcal;
    const cotto = perId.get(r.acquaDelRiso.cotto)?.per100g.kcal;
    const riso = ingr.get(r.acquaDelRiso.crudo);
    if (!crudo || !cotto || !riso || !perId.has('acqua')) errors.push(`piatto ${r.id}: acqua del riso non calcolabile`);
    else {
      // stesse calorie: il riso cotto pesa crudo/cotto volte il crudo, la differenza è acqua
      const acqua = riso * (crudo / cotto - 1);
      ingr.set('acqua', (ingr.get('acqua') ?? 0) + acqua);
      dettagli.push(`acqua assorbita dal riso: ${riso} g × (${crudo}/${cotto} kcal CREA crudo/cotto − 1) = ${tondo(acqua, 1)} g`);
    }
  }
  // sodio USDA per gli ingredienti che nel CREA non ce l'hanno
  const sodio = new Map<string, number>();
  for (const [id, s] of Object.entries(r.sodioDa ?? {})) {
    const food = dati.sr.foods.get(String(s.fdcId));
    const v = dati.sr.nutrients.get(String(s.fdcId))?.get(NUTRIENTI.sodio.id);
    if (!food || !food.description?.includes(s.usda)) errors.push(`piatto ${r.id}: USDA ${s.fdcId} non è "${s.usda}"`);
    else if (v === undefined) errors.push(`piatto ${r.id}: USDA ${s.fdcId} non ha il sodio`);
    else if (perId.get(id)?.per100g.sodio !== null) errors.push(`piatto ${r.id}: "${id}" ha già il sodio, sodioDa non serve`);
    else {
      sodio.set(id, v);
      dettagli.push(`sodio di ${id}: ${v} mg/100 g da USDA SR Legacy ${s.fdcId} (${s.usda})`);
    }
  }
  const peso = [...ingr.values()].reduce((s, g) => s + g, 0);
  const per100g = Object.fromEntries(
    (Object.keys(NUTRIENTI) as (keyof Nutrienti)[]).map((k) => {
      let tot = 0;
      for (const [id, g] of ingr) {
        const v = k === 'sodio' && sodio.has(id) ? sodio.get(id) : perId.get(id)?.per100g[k];
        if (v === null || v === undefined) return [k, null]; // un ingrediente sconosciuto rende sconosciuto il totale
        tot += (v * g) / 100;
      }
      return [k, tondo((tot / peso) * 100, k === 'sodio' ? 0 : 2)];
    }),
  ) as unknown as Nutrienti;
  // nessun peso a porzione: le porzioni di un piatto sono troppo diverse, si scrivono i grammi
  dettagli.push(`ricetta intera per ${r.persone} persone: ${Math.round(peso)} g`);
  return {
    id: r.id,
    nome: r.nome,
    sinonimi: r.sinonimi,
    stato: 'pronto',
    base: null,
    per100g,
    porzioni: [],
    cucchiai: null,
    densita: null,
    fonte: {
      nome: 'Stima da ricetta',
      tipo: 'adattata',
      piatto: true,
      nota: r.nota,
      riferimenti: [r.riferimento, `Trascurati: ${r.trascurati}.`, ...dettagli],
      url: r.url,
      ingredienti: [...ingr].map(([id, g]) => ({ id, nome: perId.get(id)?.nome ?? id, grammi: tondo(g, 1) })),
    },
  };
});
alimenti.push(...piatti);
// Le pizze vanno subito prima del calzone, così "pizza" trova per prima la margherita.
const posCalzone = alimenti.findIndex((a) => a.id === 'calzone');
alimenti.splice(posCalzone < 0 ? alimenti.length : posCalzone, 0, ...pizze);
// Gli alimenti CREA non abbinati vanno in fondo: a parità di ricerca vince l'elenco curato.
alimenti.push(...nuoviCrea);

if (errors.length > 0) {
  console.error(`ERRORE: ${errors.length} problemi, foods.json NON aggiornato:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

const archivio: ArchivioAlimenti = {
  generatoIl: new Date().toISOString().slice(0, 10),
  fonte: `${crea.fonte} — U.S. Department of Agriculture, Agricultural Research Service. FoodData Central: ${TABELLE.sr.dataset}; ${TABELLE.fndds.dataset}. fdc.nal.usda.gov`,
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
const quanti = (n: string) => alimenti.filter((a) => a.fonte.nome === n).length;
console.log(`  valori CREA: ${quanti('CREA')} (${usati.size} abbinati + ${nuoviCrea.length} nuovi), USDA: ${quanti('USDA FoodData Central')}, ricette: ${quanti('Stima da ricetta')}`);
console.log(`  piatti da ricetta: ${piatti.map((p) => `${p.id} ${p.per100g.kcal} kcal e ${p.per100g.sodio} mg di sodio ogni 100 g`).join(', ')}`);
console.log(`  pizze da ricetta: ${pizze.map((p) => `${p.id} ${p.porzioni[0]!.grammi} g ${Math.round((p.per100g.kcal ?? 0) * p.porzioni[0]!.grammi / 100)} kcal`).join(', ')}`);
console.log(`  misurabili in ml: ${conMl.map((a) => `${a.id} ${a.densita!.gPerMl}`).join(', ')}`);
console.log(`Valori sconosciuti (assenti nella fonte, lasciati vuoti): ${unknown.length}`);
