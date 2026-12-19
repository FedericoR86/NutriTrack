import archivio from './foods.json';
import type { Alimento, ArchivioAlimenti } from './types';

/** Archivio alimenti generato da data/scripts/build-foods.ts (non modificare foods.json a mano). */
export const ARCHIVIO = archivio as ArchivioAlimenti;
export const ALIMENTI: Alimento[] = ARCHIVIO.alimenti;

export { searchFoods, normalize } from './search';
export type { Alimento, Nutrienti, Porzione, Stato } from './types';
