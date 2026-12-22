/**
 * Idee di cibi per arrivare a un obiettivo minimo (proteine, fibre, carboidrati, calorie).
 * Le liste sono scelte a mano tra cibi comuni; valori e porzioni vengono dall'archivio:
 * porzione standard CREA o, se manca, il peso a pezzo. Mai un valore inventato.
 * Non sono consigli di dieta: solo cibi ricchi di quel nutriente.
 * Sale, grassi e zuccheri non hanno suggerimenti (scelta dell'utente).
 */
import type { Alimento } from './foods/types';
import { valore100g, type ChiaveHome } from './nutrients';

export const LISTE_IDEE: Partial<Record<ChiaveHome, string[]>> = {
  proteine: [
    'petto-pollo-crudo', 'tonno-naturale', 'uovo', 'yogurt-greco-0', 'bresaola', 'merluzzo',
    'salmone', 'ricotta-intera', 'lenticchie-cotte', 'ceci-scatola', 'prosciutto-cotto', 'mozzarella',
  ],
  fibra: [
    'lenticchie-cotte', 'cannellini-cotti', 'ceci-scatola', 'piselli', 'carciofi', 'cavoletti',
    'broccoli-cotti', 'pera', 'lamponi', 'pane-integrale', 'pasta-integrale-cruda', 'mandorle', 'avena',
  ],
  carboidrati: [
    'pasta-cruda', 'riso-crudo', 'pane', 'patate-lesse', 'banana', 'fette-biscottate',
    'avena', 'couscous-crudo', 'farro-crudo', 'mela', 'datteri', 'crackers',
  ],
  kcal: [
    'pasta-cruda', 'riso-crudo', 'pane', 'avena', 'banana', 'mandorle',
    'noci', 'grana', 'uovo', 'salmone', 'fette-biscottate', 'datteri',
  ],
};

export interface Idea {
  alimento: Alimento;
  /** grammi proposti */
  grammi: number;
  /** quanto del nutriente danno quei grammi */
  apporto: number;
  /** true = porzione intera; false = meno di una porzione, basta per arrivare all'obiettivo */
  porzioneIntera: boolean;
}

/**
 * Testo dell'idea senza ambiguità tra crudo e cotto:
 *  - "Petto di pollo, crudo" → "100 g di petto di pollo (peso prima della cottura)": i valori sono del crudo,
 *    ma nessuno deve leggerlo come "mangialo crudo";
 *  - "Lenticchie, lessate" → "150 g di lenticchie lessate";
 *  - porzione uguale a un pezzo → "1 uovo intero (50 g)".
 */
export function testoIdea(i: Idea): string {
  const a = i.alimento;
  let nome = a.nome.charAt(0).toLowerCase() + a.nome.slice(1);
  let peso = '';
  if (/, crud[oaie]\b/.test(nome)) {
    nome = nome.replace(/, crud[oaie]\b/, '');
    peso = 'peso prima della cottura';
  } else if (/ crud[oaie]\b/.test(nome)) {
    nome = nome.replace(/ crud[oaie]\b/, '');
    peso = 'peso prima della cottura';
  }
  nome = nome.replace(/, (lessat|cott)/, ' $1');
  const pezzo = a.porzioni.find((p) => p.unita === 'pezzo' && p.grammi === i.grammi);
  if (pezzo && i.porzioneIntera) return `1 ${nome} (${i.grammi} g${peso ? `, ${peso}` : ''})`;
  const note = [peso, i.porzioneIntera ? '1 porzione' : ''].filter(Boolean).join(', ');
  if (!note) return `${i.grammi} g di ${nome}`;
  // "pane bianco (tipo italiano)" → "pane bianco (tipo italiano), 1 porzione": niente doppie parentesi
  return nome.endsWith(')') ? `${i.grammi} g di ${nome}, ${note}` : `${i.grammi} g di ${nome} (${note})`;
}

/** Porzione di riferimento: porzione standard CREA, altrimenti il peso di un pezzo. */
export function porzione(a: Alimento): number | null {
  if (a.fonte.nome === 'CREA' && a.fonte.porzioneCrea) return a.fonte.porzioneCrea;
  return a.porzioni[0]?.grammi ?? null;
}

/** Tutte le idee possibili per quel nutriente, con i grammi calcolati su quanto manca. */
export function ideePossibili(key: ChiaveHome, mancante: number, alimenti: Alimento[]): Idea[] {
  if (!(mancante > 0)) return [];
  const out: Idea[] = [];
  for (const id of LISTE_IDEE[key] ?? []) {
    const a = alimenti.find((x) => x.id === id);
    if (!a) continue;
    const per100 = valore100g(a.per100g, key);
    const p = porzione(a);
    if (!per100 || !p) continue;
    const daPorzione = (per100 * p) / 100;
    if (daPorzione < mancante) {
      out.push({ alimento: a, grammi: p, apporto: daPorzione, porzioneIntera: true });
    } else {
      // ne manca meno di una porzione: i grammi che bastano, arrotondati per eccesso a 5 g
      const g = Math.max(5, Math.ceil(((mancante / per100) * 100) / 5) * 5);
      out.push({ alimento: a, grammi: g, apporto: (per100 * g) / 100, porzioneIntera: false });
    }
  }
  return out;
}

/**
 * Idee "concrete": solo i cibi che con al massimo una porzione chiudono quello che manca.
 * A inizio giornata (mancano 90 g di proteine) non compare niente: 13 g di tonno non servono a molto.
 * Verso la fine (mancano 13 g) l'app dice cosa basta per arrivarci.
 */
export function ideeCheChiudono(key: ChiaveHome, mancante: number, alimenti: Alimento[]): Idea[] {
  return ideePossibili(key, mancante, alimenti).filter((i) => !i.porzioneIntera);
}

/**
 * Sceglie `n` idee a caso. Evita i cibi già mangiati oggi e quelli appena mostrati,
 * se ne restano abbastanza.
 */
export function scegliIdee(
  possibili: Idea[],
  { n = 3, gia = new Set<string>(), evita = new Set<string>(), caso = Math.random }: {
    n?: number;
    gia?: Set<string>;
    evita?: Set<string>;
    caso?: () => number;
  } = {},
): Idea[] {
  const mescola = <T>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(caso() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  };
  const nuove = possibili.filter((i) => !gia.has(i.alimento.id) && !evita.has(i.alimento.id));
  const nonMangiate = possibili.filter((i) => !gia.has(i.alimento.id) && evita.has(i.alimento.id));
  const resto = possibili.filter((i) => gia.has(i.alimento.id));
  return [...mescola(nuove), ...mescola(nonMangiate), ...mescola(resto)].slice(0, n);
}
