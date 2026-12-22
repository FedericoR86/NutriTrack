import archivio from './foods.json';
import type { Alimento, ArchivioAlimenti } from './types';

/** Archivio alimenti generato da data/scripts/build-foods.ts (non modificare foods.json a mano). */
export const ARCHIVIO = archivio as ArchivioAlimenti;
export const ALIMENTI: Alimento[] = ARCHIVIO.alimenti;

export { searchFoods, normalize } from './search';
export { CITAZIONE_CREA, CITAZIONE_USDA, URL_CREA, URL_USDA, fonteBreve, fonteVoce } from './fonti';
export type { Alimento, Nutrienti, Porzione, Stato } from './types';
