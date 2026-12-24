/**
 * Temi dell'app. Il tema è una preferenza di questo telefono: si salva nel browser
 * (localStorage), non nel diario, così si applica subito all'apertura senza "lampi" di colore.
 * I colori di ogni tema sono in app.css, sotto :root[data-tema='…'].
 */
export const TEMI = [
  { key: 'originale', label: 'Originale' },
  { key: 'bosco', label: 'Notturno (verde scuro)' },
  { key: 'quaderno', label: 'Quaderno (crema)' },
  { key: 'lavagna', label: 'Lavagna (gesso)' },
] as const;

export type Tema = (typeof TEMI)[number]['key'];

const CHIAVE = 'nutritrack-tema';
/** Colore della barra di stato del telefono per i temi a colore fisso. */
const BARRA_STATO: Partial<Record<Tema, string>> = { bosco: '#111613', quaderno: '#efe6d5', lavagna: '#232d2c' };

export function temaSalvato(): Tema {
  try {
    const t = localStorage.getItem(CHIAVE);
    if (TEMI.some((x) => x.key === t)) return t as Tema;
  } catch {
    /* localStorage non disponibile: si usa l'originale */
  }
  return 'originale';
}

export function applicaTema(tema: Tema): void {
  const root = document.documentElement;
  if (tema === 'originale') root.removeAttribute('data-tema');
  else root.setAttribute('data-tema', tema);

  // barra di stato: il tema originale usa i due <meta> di index.html (chiaro/scuro)
  document.querySelectorAll('meta[name="theme-color"][data-tema]').forEach((m) => m.remove());
  const colore = BARRA_STATO[tema];
  if (colore) {
    const m = document.createElement('meta');
    m.name = 'theme-color';
    m.content = colore;
    m.dataset.tema = tema;
    document.head.prepend(m); // prima degli altri: il browser usa il primo che vale
  }
}

export function scegliTema(tema: Tema): void {
  try {
    localStorage.setItem(CHIAVE, tema);
  } catch {
    /* non salvato: vale solo fino alla chiusura */
  }
  applicaTema(tema);
}
