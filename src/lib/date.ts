// Il giorno del diario si calcola sull'ora LOCALE, mai UTC:
// uno spuntino alle 00:30 appartiene al nuovo giorno, non a quello prima.

/** Data locale nel formato AAAA-MM-GG, usata come chiave del giorno nel diario. */
export function localDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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
