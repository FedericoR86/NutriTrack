/**
 * Novità di ogni aggiornamento, mostrate una volta sola nell'avviso al centro,
 * la prima volta che si apre l'app dopo aver toccato "Aggiorna".
 *
 * Per un nuovo aggiornamento: aggiungi una voce IN CIMA con un id nuovo (la data va bene).
 * Frasi brevi e chiare, come le leggerebbe chi usa l'app.
 */
export interface Novita {
  /** cambia a ogni aggiornamento: l'app ricorda l'ultimo id già mostrato */
  id: string;
  voci: string[];
}

export const NOVITA: Novita[] = [
  {
    id: '2026-12-24',
    voci: [
      'Calcola: tieni premuto un prodotto di "I miei prodotti" e trascinalo sulla casella Alimento, senza scriverlo.',
      'Calcola: la ✕ in alto a destra chiude il risultato.',
      'Nuovo piatto: paella di pesce. Scrivi "paella" per una porzione, oppure i grammi.',
      'Temi: anche le spiegazioni ⓘ, il codice a barre, gli interruttori di Obiettivi e questo avviso hanno lo stile del tema.',
      'Il tema "Bosco" ora si chiama "Notturno".',
      'Quaderno: disegni dello sfondo più leggeri, con uva, grano e avocado.',
    ],
  },
];

export const CHIAVE_NOVITA = 'nutritrack-novita-vista';

/** Le novità più recenti, se non sono ancora state viste su questo telefono. */
export function novitaDaMostrare(vista: string | null, elenco: Novita[] = NOVITA): Novita | null {
  const ultima = elenco[0];
  return ultima && ultima.id !== vista ? ultima : null;
}
