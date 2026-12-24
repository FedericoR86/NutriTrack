import Dexie, { type Table } from 'dexie';
import { ALIMENTI } from '../foods';
import type { Alimento, FonteOff, Nutrienti } from '../foods/types';

/** Prodotto confezionato salvato dall'utente con il codice a barre ("I miei prodotti"). */
export type Prodotto = Alimento & { fonte: FonteOff };
import type { ChiaveHome } from '../nutrients';
import type { StimaVoce } from '../stime';
import { convertiVoceVersione1 } from './migrazione';

// "extra": quello che non appartiene a un pasto preciso (proteine in polvere, integratori, sale aggiunto…).
// Non serve cambiare la versione del database: il pasto è solo un testo salvato in ogni voce.
export type Pasto = 'colazione' | 'pranzo' | 'cena' | 'spuntini' | 'extra';
export const PASTI: { key: Pasto; label: string }[] = [
  { key: 'colazione', label: 'Colazione' },
  { key: 'pranzo', label: 'Pranzo' },
  { key: 'cena', label: 'Cena' },
  { key: 'spuntini', label: 'Spuntini' },
  { key: 'extra', label: 'Extra' },
];

/** Una voce del diario. I nutrienti sono COPIATI al momento dell'inserimento (regola del piano). */
export interface Voce {
  id?: number;
  /** giorno locale AAAA-MM-GG */
  giorno: string;
  pasto: Pasto;
  alimentoId: string;
  nome: string;
  /** sempre presente: i nutrienti si calcolano sui grammi */
  grammi: number;
  /**
   * Millilitri scritti dall'utente (solo liquidi). Se presente, il diario mostra e modifica i ml
   * e i grammi ne derivano: grammi = ml × gPerMl. Assente nelle voci create prima della versione 2.
   */
  ml?: number | null;
  /** densità copiata dall'archivio al momento dell'inserimento, come i nutrienti */
  gPerMl?: number | null;
  /** peso da pezzo/cucchiaio: è una stima */
  stimato: boolean;
  per100g: Nutrienti;
  fonte: string;
  /** il testo scritto dall'utente, utile per capire gli errori del parser */
  testoOriginale: string;
  creatoIl: string;
  /**
   * Solo per i pasti a stima (sushi): la voce vale il punto di mezzo, qui ci sono minimo e massimo.
   * Assente nelle voci normali: non serve cambiare la versione dell'archivio.
   */
  stima?: StimaVoce | null;
}

export type TipoObiettivo = 'min' | 'max' | 'nessuno';

export interface Obiettivo {
  tipo: TipoObiettivo;
  valore: number | null;
  inHome: boolean;
}

/** Un tocco su "Bevuto": acqua bevuta, separata dal diario (non ha nutrienti). */
export interface Bevuta {
  id?: number;
  /** giorno locale AAAA-MM-GG */
  giorno: string;
  ml: number;
  creatoIl: string;
}

export interface ImpostazioniAcqua {
  inHome: boolean;
  /** millilitri al giorno */
  obiettivoMl: number;
  /** misura del tocco principale e dei bicchieri disegnati */
  bicchiereMl: number;
}

export interface Impostazioni {
  id: 'utente';
  /** il nutriente mostrato in grande in cima alla home */
  principale: ChiaveHome;
  obiettivi: Record<ChiaveHome, Obiettivo>;
  acqua: ImpostazioniAcqua;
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
  // 2 litri: valore di partenza. Riferimento EFSA 2010: acqua totale 2,0 L (donne) e 2,5 L (uomini) al giorno,
  // circa l'80% dalle bevande. L'utente lo cambia negli Obiettivi.
  acqua: { inHome: true, obiettivoMl: 2000, bicchiereMl: 200 },
};

export class NutriDB extends Dexie {
  voci!: Table<Voce, number>;
  impostazioni!: Table<Impostazioni, string>;
  prodotti!: Table<Prodotto, string>;
  acqua!: Table<Bevuta, number>;

  constructor(nome = 'nutritrack') {
    super(nome);
    this.version(1).stores({
      voci: '++id, giorno, [giorno+pasto]',
      impostazioni: 'id',
    });
    // Versione 2: grammi e millilitri separati. Le voci in ml salvate prima (1 ml = 1 g) vengono convertite.
    this.version(2)
      .stores({ voci: '++id, giorno, [giorno+pasto]', impostazioni: 'id' })
      .upgrade((tx) =>
        tx
          .table<Voce>('voci')
          .toCollection()
          .modify((v) => {
            Object.assign(v, convertiVoceVersione1(v, ALIMENTI));
          }),
      );
    // Versione 3: "I miei prodotti" (codice a barre). Le voci del diario non cambiano.
    this.version(3).stores({ voci: '++id, giorno, [giorno+pasto]', impostazioni: 'id', prodotti: 'id' });
    // Versione 4: acqua bevuta. Niente da convertire.
    this.version(4).stores({ voci: '++id, giorno, [giorno+pasto]', impostazioni: 'id', prodotti: 'id', acqua: '++id, giorno' });
  }
}

export const db = new NutriDB();
