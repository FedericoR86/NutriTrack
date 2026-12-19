import { describe, expect, it } from 'vitest';
import { addDays, formatItalianDate, localDayKey, relativeDayLabel, shortItalianDate } from '../src/lib/date';

describe('navigazione tra i giorni', () => {
  it('addDays attraversa mesi e anni', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30'); // cambio ora legale
  });

  it('etichette Oggi / Ieri / Domani', () => {
    expect(relativeDayLabel('2026-12-19', '2026-12-19')).toBe('Oggi');
    expect(relativeDayLabel('2026-12-18', '2026-12-19')).toBe('Ieri');
    expect(relativeDayLabel('2026-12-20', '2026-12-19')).toBe('Domani');
    expect(relativeDayLabel('2026-12-15', '2026-12-19')).toBe('Martedì');
  });

  it('data breve', () => {
    expect(shortItalianDate('2026-12-18')).toBe('ven 18 dicembre');
  });
});

describe('localDayKey', () => {
  it('usa la data locale con zeri iniziali', () => {
    expect(localDayKey(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05');
  });

  it('subito dopo mezzanotte appartiene al nuovo giorno', () => {
    expect(localDayKey(new Date(2026, 11, 20, 0, 30))).toBe('2026-12-20');
  });

  it("alle 23:59 appartiene ancora al giorno stesso", () => {
    expect(localDayKey(new Date(2026, 11, 19, 23, 59))).toBe('2026-12-19');
  });
});

describe('formatItalianDate', () => {
  it('scrive la data in italiano', () => {
    expect(formatItalianDate(new Date(2026, 11, 19))).toBe('sabato 19 dicembre 2026');
  });
});
