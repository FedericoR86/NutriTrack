/** Stato dell'alimento: crudo e cotto non vanno mai confusi; "pronto" = si mangia così com'è. */
export type Stato = 'crudo' | 'cotto' | 'pronto';

/** Valori per 100 g di parte edibile. null = dato assente nella fonte ("sconosciuto"), MAI zero. */
export interface Nutrienti {
  kcal: number | null;
  proteine: number | null;
  /** USDA "Carbohydrate, by difference": include la fibra (in Italia le etichette la escludono). */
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
  fonte: {
    nome: 'USDA FoodData Central';
    dataset: string;
    fdcId: number;
    descrizione: string;
    url: string;
  };
}

export interface ArchivioAlimenti {
  generatoIl: string;
  fonte: string;
  alimenti: Alimento[];
}
