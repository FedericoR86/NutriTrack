/**
 * Novità di ogni aggiornamento, mostrate una volta sola nell'avviso al centro,
 * la prima volta che si apre l'app dopo aver toccato "Aggiorna".
 *
 * A OGNI caricamento su GitHub: aggiungi una voce IN CIMA con un id nuovo (la data; "-2" se è il
 * secondo dello stesso giorno). Non aggiungere righe a una voce già pubblicata: i telefoni ricordano
 * l'id e non la mostrerebbero più.
 * Frasi brevi e semplici, per i tester: solo ciò che si vede nell'app, niente parole tecniche.
 */
export interface Novita {
  /** cambia a ogni aggiornamento: l'app ricorda l'ultimo id già mostrato */
  id: string;
  voci: string[];
}

export const NOVITA: Novita[] = [
  {
    id: '2026-12-27-5',
    voci: [
      'Nuova regola per scrivere cosa hai mangiato: separa gli alimenti con la quantità ("100 g pasta 50 g tonno"), una virgola, un punto o andando a capo.',
      'La "e" non separa più: "pasta e fagioli" e "pizza prosciutto e funghi" si trovano interi. Per due alimenti scrivi "pane, olio".',
      'Se scrivi più alimenti senza separarli, l\'app te lo dice. Lo schema con gli esempi è nel tasto (i) accanto a "Cosa hai mangiato".',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-27-4',
    voci: ['Pagina Aggiungi: il tasto (i) con gli esempi ora è accanto al titolo "Cosa hai mangiato", come nella pagina Obiettivi.'],
  },
  {
    // già pubblicata
    id: '2026-12-27-3',
    voci: ['Pagina Aggiungi: il pulsante ora si chiama "Analizza la frase" e, con il codice a barre e il tasto (i), sta a destra, più comodo da toccare.'],
  },
  {
    // già pubblicata
    id: '2026-12-27-2',
    voci: [
      'Toccando "+ Aggiungi" puoi scrivere subito: la casella "Cosa hai mangiato" è già pronta.',
      'Mele: scrivendo "mela" trovi tutte le mele, anche "mela senza buccia", golden, granny smith, annurca e le altre.',
      'Nuovi alimenti: brodo di carne, di pollo, vegetale e di dado (valori USDA). Si scrivono in ml.',
      'Scrivi "minestra in brodo": l\'app la divide in pasta e brodo. Scegli il tipo di pasta e di brodo e scrivi grammi e ml.',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-27',
    voci: [
      'La sezione "Andamento" ora si chiama "Calendario", con una nuova icona.',
      'Calendario → Settimana: tolta la barra con la percentuale sotto ogni giorno, e più spazio tra un giorno e l\'altro.',
      '"Obiettivo acqua raggiunto" ora ha lo stile del tema che hai scelto.',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-26-9',
    voci: [
      'Se scrivi "pomodoro mozzarella" l\'app trova i due alimenti e non più la pizza. Per la pizza scrivi "pizza…" o il suo nome (margherita, capricciosa…).',
      'Pizze con la "e" nel nome, come "pizza prosciutto e funghi": ora l\'app le riconosce intere.',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-26-8',
    voci: ['Pagina Aggiungi: premendo Invio dopo aver scritto i grammi, la tastiera si chiude e non passa più alla casella "Non è questo?".'],
  },
  {
    // già pubblicata
    id: '2026-12-26-7',
    voci: ['Tasto (i) della pagina Aggiungi: la ricetta di esempio è più corta e mostra anche come scrivere i cucchiai.'],
  },
  {
    // già pubblicata
    id: '2026-12-26-6',
    voci: ['Pagina Aggiungi: la casella "Cosa hai mangiato" è più alta, c\'è spazio per scrivere una ricetta riga per riga.'],
  },
  {
    // già pubblicata
    id: '2026-12-26-5',
    voci: [
      'Diario: dentro un pasto c\'è solo il pulsante "+ Aggiungi" (più il codice a barre). Toccalo e scrivi cosa hai mangiato nella pagina che si apre.',
      'Non serve più la virgola: scrivi "pasta tonno insalata" e l\'app trova i tre alimenti.',
      'Nella pagina Aggiungi, accanto al codice a barre, c\'è il tasto (i) con gli esempi di come scrivere.',
      'L\'app riconosce anche i "gamberoni".',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-26-4',
    voci: [
      'Calcola: "I miei prodotti" ora è una tendina. Tocca il titolo per aprirla o chiuderla.',
      'Dentro la tendina c\'è la casella Cerca: trovi un prodotto scrivendo il nome, la marca o il codice a barre.',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-26-3',
    voci: ['Paella: sotto il piatto c\'è il link "Vedi la ricetta", per vedere da dove vengono i valori.'],
  },
  {
    // già pubblicata
    id: '2026-12-26-2',
    voci: [
      'Le finestre di conferma ora hanno lo stile del tema: eliminare un alimento dal diario, eliminare un prodotto da "I miei prodotti", sostituire il diario con un backup.',
    ],
  },
  {
    // già pubblicata
    id: '2026-12-26',
    voci: [
      'Nuovo piatto: paella di pesce. Scrivi "paella" e i grammi che hai mangiato.',
      'L\'avviso "Nuova versione disponibile" torna in basso, sopra il menu.',
    ],
  },
  {
    // già mostrata sui telefoni: non cambiarla
    id: '2026-12-24',
    voci: [
      'Calcola: tieni premuto un prodotto di "I miei prodotti" e trascinalo sulla casella Alimento, senza scriverlo.',
      'Calcola: la ✕ in alto a destra chiude il risultato.',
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
