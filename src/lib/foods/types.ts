/** Stato dell'alimento: crudo e cotto non vanno mai confusi; "pronto" = si mangia così com'è. */
export type Stato = 'crudo' | 'cotto' | 'pronto';

/** Valori per 100 g di parte edibile. null = dato assente nella fonte ("sconosciuto"), MAI zero. */
export interface Nutrienti {
  kcal: number | null;
  proteine: number | null;
  /**
   * Carboidrati disponibili, SENZA fibra, come sulle etichette italiane.
   * CREA: "Carboidrati disponibili". USDA: "by difference" meno la fibra (se la fibra è sconosciuta resta "by difference").
   */
  carboidrati: number | null;
  zuccheri: number | null;
  grassi: number | null;
  fibra: number | null;
  /** milligrammi */
  sodio: number | null;
}

export interface Porzione {
  unita: 'pezzo' | 'fetta';
  grammi: number;
  /** descrizione originale USDA, es. "medium (7\" to 7-7/8\" long)" */
  descrizioneFonte: string;
  /** I pesi a pezzo sono medie: sempre segnalati come stimati. */
  stimato: true;
}

export interface Cucchiai {
  cucchiaio: number;
  cucchiaino: number;
  fonte: string;
}

/** Grammi per millilitro, ricavati da una misura in volume USDA (es. 1 cup di latte = 244 g). */
export interface Densita {
  gPerMl: number;
  /** la riga USDA usata, es. "cup = 244 g" */
  descrizioneFonte: string;
}

export interface Alimento {
  id: string;
  nome: string;
  sinonimi: string[];
  stato: Stato;
  /** Alimenti con lo stesso "base" sono lo stesso cibo in stati diversi (patate crude / lesse). */
  base: string | null;
  per100g: Nutrienti;
  porzioni: Porzione[];
  cucchiai: Cucchiai | null;
  /** null = la fonte non dà una misura in volume: l'alimento non si può indicare in ml */
  densita: Densita | null;
  fonte: FonteCrea | FonteUsda | FonteRicetta | FonteOff;
}

/**
 * Prodotto confezionato letto da Open Food Facts con il codice a barre e salvato sul telefono
 * ("I miei prodotti"). I valori sono quelli dell'etichetta, inseriti dagli utenti di Open Food Facts
 * e controllati da chi usa l'app prima del salvataggio.
 */
export interface FonteOff {
  nome: 'Open Food Facts';
  /** codice a barre (EAN/UPC) */
  codice: string;
  marca: string;
  url: string;
  /** l'etichetta dà i valori per 100 ml: 1 ml si conta come 1 g */
  per100ml: boolean;
  /** true se l'utente ha cambiato qualche valore rispetto a Open Food Facts */
  modificato: boolean;
  salvatoIl: string;
}

/** Tabelle di composizione degli alimenti CREA (aggiornamento 2019). Si usano citando la fonte. */
export interface FonteCrea {
  nome: 'CREA';
  codice: string;
  /** nome dell'alimento nella tabella CREA */
  descrizione: string;
  categoria: string;
  /** porzione standard CREA in grammi (informativa, non è il peso di un pezzo) */
  porzioneCrea: number | null;
  url: string;
  /** se pesi a pezzo o densità vengono da USDA: da quale scheda */
  misureUsda: { fdcId: number; url: string } | null;
}

export interface FonteUsda {
  nome: 'USDA FoodData Central';
  dataset: string;
  fdcId: number;
  descrizione: string;
  url: string;
}

/** Piatto calcolato sommando gli ingredienti crudi di una ricetta (es. le pizze italiane). */
export interface FonteRicetta {
  nome: 'Stima da ricetta';
  /** 'adattata' = condimento stimato da noi sul modello delle ricette ufficiali */
  tipo: 'stg' | 'fvg' | 'adattata';
  /** true = un piatto (es. paella), non una pizza: niente tendina dei gusti, 1 pezzo = 1 porzione */
  piatto?: true;
  /** spiegazione breve della ricetta, mostrata nell'app */
  nota: string;
  /** citazione completa delle fonti della ricetta */
  riferimenti: string[];
  url: string;
  /** ingredienti crudi in grammi; i valori di ciascuno vengono dall'archivio (CREA o USDA) */
  ingredienti: { id: string; nome: string; grammi: number }[];
}

export interface ArchivioAlimenti {
  generatoIl: string;
  fonte: string;
  alimenti: Alimento[];
}
