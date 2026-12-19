import { describe, expect, it } from 'vitest';
import { formatItalianDate, localDayKey } from '../src/lib/date';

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
