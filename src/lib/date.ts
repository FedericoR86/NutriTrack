// Il giorno del diario si calcola sull'ora LOCALE, mai UTC:
// uno spuntino alle 00:30 appartiene al nuovo giorno, non a quello prima.

/** Data locale nel formato AAAA-MM-GG, usata come chiave del giorno nel diario. */
export function localDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Da "AAAA-MM-GG" a Date (mezzogiorno locale, così i cambi d'ora non spostano il giorno). */
export function dayKeyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

/** Sposta un giorno avanti o indietro: addDays("2026-12-31", 1) = "2027-01-01". */
export function addDays(key: string, n: number): string {
  const d = dayKeyToDate(key);
  d.setDate(d.getDate() + n);
  return localDayKey(d);
}

/** "Oggi", "Ieri", "Domani" oppure il giorno della settimana. */
export function relativeDayLabel(key: string, today: string = localDayKey()): string {
  if (key === today) return 'Oggi';
  if (key === addDays(today, -1)) return 'Ieri';
  if (key === addDays(today, 1)) return 'Domani';
  const s = new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(dayKeyToDate(key));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "ven 18 dicembre" */
export function shortItalianDate(key: string): string {
  return new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'long' }).format(dayKeyToDate(key));
}

/** Data leggibile in italiano, es. "sabato 19 dicembre 2026". */
export function formatItalianDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
