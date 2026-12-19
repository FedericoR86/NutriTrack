import Dexie, { type Table } from 'dexie';
import type { Nutrienti } from '../foods/types';
import type { ChiaveHome } from '../nutrients';

export type Pasto = 'colazione' | 'pranzo' | 'cena' | 'spuntini';
export const PASTI: { key: Pasto; label: string }[] = [
  { key: 'colazione', label: 'Colazione' },
  { key: 'pranzo', label: 'Pranzo' },
  { key: 'cena', label: 'Cena' },
  { key: 'spuntini', label: 'Spuntini' },
];

/** Una voce del diario. I nutrienti sono COPIATI al momento dell'inserimento (regola del piano). */
export interface Voce {
  id?: number;
  /** giorno locale AAAA-MM-GG */
  giorno: string;
  pasto: Pasto;
  alimentoId: string;
  nome: string;
  grammi: number;
  /** peso da pezzo/cucchiaio/ml: è una stima */
  stimato: boolean;
  per100g: Nutrienti;
  fonte: string;
  /** il testo scritto dall'utente, utile per capire gli errori del parser */
  testoOriginale: string;
  creatoIl: string;
}

export type TipoObiettivo = 'min' | 'max' | 'nessuno';

export interface Obiettivo {
  tipo: TipoObiettivo;
  valore: number | null;
  inHome: boolean;
}

export interface Impostazioni {
  id: 'utente';
  /** il nutriente mostrato in grande in cima alla home */
  principale: ChiaveHome;
  obiettivi: Record<ChiaveHome, Obiettivo>;
}

/**
 * Valori di partenza per la prova, presi dalle bozze del layout: NON sono consigli nutrizionali,
 * l'utente li cambia nella pagina Obiettivi.
 */
export const IMPOSTAZIONI_INIZIALI: Impostazioni = {
  id: 'utente',
  principale: 'proteine',
  obiettivi: {
    proteine: { tipo: 'min', valore: 100, inHome: true },
    kcal: { tipo: 'max', valore: 2200, inHome: true },
    carboidrati: { tipo: 'nessuno', valore: null, inHome: true },
    grassi: { tipo: 'nessuno', valore: null, inHome: false },
    fibra: { tipo: 'min', valore: 25, inHome: false },
    zuccheri: { tipo: 'max', valore: 50, inHome: false },
    sale: { tipo: 'nessuno', valore: null, inHome: false },
  },
};

export class NutriDB extends Dexie {
  voci!: Table<Voce, number>;
  impostazioni!: Table<Impostazioni, string>;

  constructor(nome = 'nutritrack') {
    super(nome);
    this.version(1).stores({
      voci: '++id, giorno, [giorno+pasto]',
      impostazioni: 'id',
    });
  }
}

export const db = new NutriDB();
