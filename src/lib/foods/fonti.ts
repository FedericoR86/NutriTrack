import type { Alimento } from './types';

/** Citazione richiesta dal CREA (Prefazione delle Tabelle su alimentinutrizione.it). */
export const CITAZIONE_CREA =
  'Tabelle di composizione degli alimenti, Aggiornamento 2019 – Website a cura di L. Marletta e E. Camilli. CREA – Centro di ricerca Alimenti e Nutrizione.';
export const URL_CREA = 'https://www.alimentinutrizione.it/sezioni/tabelle-nutrizionali';

export const CITAZIONE_USDA =
  'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central: SR Legacy (aprile 2018) e FNDDS Survey Foods (ottobre 2024).';
export const URL_USDA = 'https://fdc.nal.usda.gov';

export const CITAZIONE_OFF =
  'Open Food Facts, database libero dei prodotti alimentari (openfoodfacts.org), dati con licenza Open Database License (ODbL), immagini CC-BY-SA.';
export const URL_OFF = 'https://world.openfoodfacts.org';

/** Nome breve della fonte dei valori per 100 g, da mostrare accanto a un alimento. */
export function fonteBreve(a: Alimento): string {
  switch (a.fonte.nome) {
    case 'CREA':
      return `CREA, ${a.fonte.descrizione} (cod. ${a.fonte.codice})`;
    case 'USDA FoodData Central':
      return 'USDA FoodData Central';
    case 'Stima da ricetta':
      return 'stima da ricetta (ingredienti CREA/USDA)';
    case 'Open Food Facts':
      return `etichetta, Open Food Facts (cod. ${a.fonte.codice})${a.fonte.modificato ? ', corretta da te' : ''}`;
  }
}

/** Testo salvato nella voce del diario: deve bastare a ritrovare il dato originale. */
export function fonteVoce(a: Alimento): string {
  const f = a.fonte;
  switch (f.nome) {
    case 'CREA':
      return `CREA ${f.codice} (${f.descrizione})`;
    case 'USDA FoodData Central':
      return `USDA FoodData Central ${f.fdcId}`;
    case 'Stima da ricetta':
      return `Stima da ricetta (${f.tipo}): ${f.ingredienti.map((i) => `${i.id} ${i.grammi} g`).join(', ')}; valori ingredienti dall'archivio`;
    case 'Open Food Facts':
      return `Open Food Facts ${f.codice}${f.modificato ? ' (valori corretti a mano)' : ''}`;
  }
}
